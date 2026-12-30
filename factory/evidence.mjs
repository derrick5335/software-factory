// Judge: does this patch carry evidence for its kind of change?
// Runs from an untouched checkout of the base commit, so a patch can never relax its own rules.
// Usage: node factory/evidence.mjs <patch> <ticket.json>
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export const KINDS = ['fix', 'feature', 'refactor', 'test-refactor', 'chore']

/** The list items under "## 验收" (or "## Acceptance"), in order. Item k of ticket n is called #n.k. */
export function acceptance(body) {
  const section = body.split(/^#+\s*(?:验收|acceptance).*$/im)[1]?.split(/^#+\s/m)[0] ?? ''
  return [...section.matchAll(/^(?:[-*]|\d+[.)])\s+(.+)$/gm)].map(m => m[1].trim())
}

function git(cwd, ...args) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 1 << 28 })
  if (r.status !== 0) throw new Error(`git ${args[0]}: ${r.stderr || r.error}`)
  return r.stdout
}

// Net size of product code: lines and characters, without blank and comment lines.
const COMMENT = /^\s*(\/\/|\/\*|\*|#|$)/
const size = text => {
  const lines = text.split('\n').filter(l => !COMMENT.test(l))
  return { lines: lines.length, chars: lines.join('').replace(/\s/g, '').length }
}

/** Runs test files in a directory, the way evidence.json says. */
export function run(rules, dir, targets) {
  const env = { ...process.env, CI: '1' }
  delete env.NODE_TEST_CONTEXT
  for (const cmd of [rules.setup, [...rules.test, ...targets]]) {
    if (!cmd.length) continue
    const r = spawnSync(cmd[0], cmd.slice(1), { cwd: dir, env, encoding: 'utf8', maxBuffer: 1 << 28, timeout: 600_000 })
    const output = `${r.stdout ?? ''}${r.stderr ?? ''}${r.error ?? ''}`
    if (cmd === rules.setup && r.status !== 0) throw new Error(`setup failed: ${output.slice(-3000)}`)
    if (cmd !== rules.setup) return { pass: r.status === 0, output }
  }
}

/** ticket: { number, kind, body, contract, async }. async marks the factory's own refactoring runs, which must also reach a goal. */
export function check({ repo, patch, ticket }) {
  const { number, kind } = ticket
  const no = (reason, needsHuman = false) => ({ ok: false, needsHuman, reason })
  if (!KINDS.includes(kind)) return no(`unknown kind "${kind}"`, true)

  const rules = JSON.parse(readFileSync(join(repo, 'evidence.json'), 'utf8'))
  const matches = key => file => new RegExp(rules[key]).test(file)
  const isTest = matches('testFiles')
  const base = git(repo, 'rev-parse', 'HEAD').trim()
  const temp = mkdtempSync(join(tmpdir(), 'evidence-'))
  let count = 0

  // A clean directory holding one tree, optionally with some files taken from another tree.
  const checkout = (tree, files = [], from = tree) => {
    const dir = join(temp, String(count++))
    git(repo, 'worktree', 'add', '--quiet', '--detach', dir, base)
    git(dir, 'read-tree', '-u', '--reset', tree)
    for (const file of files) {
      if (git(dir, 'ls-tree', from, '--', `:(literal)${file}`)) git(dir, 'checkout', from, '--', `:(literal)${file}`)
      else git(dir, 'rm', '-fq', '--ignore-unmatch', '--', `:(literal)${file}`)
    }
    return dir
  }

  const read = (tree, file) => git(repo, 'ls-tree', tree, '--', `:(literal)${file}`) ? git(repo, 'show', `${tree}:${file}`) : ''
  // Mutants that no test notices, on one tree.
  const undetected = tree => {
    const dir = checkout(tree)
    for (const cmd of rules.mutation.run) {
      const r = spawnSync(cmd[0], cmd.slice(1), { cwd: dir, encoding: 'utf8', maxBuffer: 1 << 28, timeout: 900_000 })
      if (r.status !== 0) throw new Error(`mutation testing failed: ${`${r.stdout}${r.stderr}`.slice(-3000)}`)
    }
    const report = JSON.parse(readFileSync(join(dir, rules.mutation.report), 'utf8'))
    return Object.values(report.files).flatMap(f => f.mutants).filter(m => ['Survived', 'NoCoverage'].includes(m.status)).length
  }
  const tail = r => `\n${r.output.slice(-3000)}`

  try {
    if (!readFileSync(patch, 'utf8').trim()) return no('the patch is empty')
    const applied = checkout(base)
    git(applied, 'apply', '--index', '--whitespace=nowarn', resolve(patch))
    const next = git(applied, 'write-tree').trim()

    const changes = git(repo, 'diff', '--no-renames', '--name-status', '-z', base, next).split('\0')
    const files = []
    for (let i = 0; i + 1 < changes.length; i += 2) files.push({ status: changes[i], name: changes[i + 1] })
    const names = files.map(f => f.name)
    const tests = names.filter(isTest)
    const product = names.filter(n => !isTest(n))

    const forbidden = names.filter(matches('protected'))
    if (forbidden.length) return no(`protected files changed: ${forbidden.join(', ')}`)
    // Decisions are a record: new ones may be added, old ones stay as they are.
    for (const { status, name } of files.filter(f => matches('decisions')(f.name))) {
      if (status !== 'A') return no(`a recorded decision cannot be changed: ${name}. Add a new one that replaces it`)
      const missing = ['## 结论', '## 证据', '## 何时推翻'].filter(h => !read(next, name).includes(h))
      if (missing.length) return no(`${name} lacks ${missing.join(', ')}`)
    }
    const edited = files.filter(f => f.status !== 'A' && isTest(f.name)).map(f => f.name)
    if (kind === 'refactor' && edited.length) return no(`refactor may add tests but not change them: ${edited.join(', ')}`)
    if (kind === 'test-refactor' && product.length) return no(`test-refactor must not change product code: ${product.join(', ')}`)
    if (['fix', 'feature', 'refactor'].includes(kind) && !product.length) return no(`${kind} changes no product code`)

    // Every ticket leaves a test that names it.
    const namesTicket = text => new RegExp(`#${number}\\b`).test(text)
    const specs = files.filter(f => f.status !== 'D' && isTest(f.name) && matches('specFiles')(f.name)).map(f => f.name)
    const own = specs.filter(f => namesTicket(read(next, f)) && !namesTicket(read(base, f)))
    if (!own.length) return no(`add a test with "#${number}" in its name: every ticket leaves a test behind`)

    if (ticket.async) {
      const total = (tree, list, measure) => list.reduce((sum, f) => sum + measure(read(tree, f)), 0)
      if (kind === 'refactor') {
        const code = product.filter(matches('productFiles'))
        for (const unit of ['lines', 'chars']) {
          const [before, after] = [base, next].map(tree => total(tree, code, text => size(text)[unit]))
          if (after >= before) return no(`product code must shrink, but ${unit} went from ${before} to ${after} in the changed files`)
        }
      } else {
        const isUpper = matches('upperTests')
        const [before, after] = [base, next].map(tree => total(tree, tests.filter(isUpper), text => (text.match(/\b(test|it)\(/g) ?? []).length))
        if (after >= before) return no(`upper-layer tests must decrease, but went from ${before} to ${after}`)
        if (!own.some(f => !isUpper(f))) return no('the replacement test must be below the upper layers')
      }
    }

    const green = run(rules, checkout(next), rules.all)
    if (!green.pass) return no(`tests fail on the new code${tail(green)}`)

    // Every acceptance case has a test that names it and really ran: comments and skipped tests do not count.
    if (!ticket.async) {
      const cases = acceptance(ticket.body)
      if (!cases.length) return no('the ticket lists no acceptance cases', true)
      const passed = [...green.output.matchAll(new RegExp(rules.passed, 'gm'))].map(m => m[1].replace(/\\#/g, '#'))
      const missing = cases.map((text, i) => ({ id: `#${number}.${i + 1}`, text })).filter(({ id }) => !passed.some(name => new RegExp(`${id}(?!\\d)`).test(name)))
      if (missing.length) return no(`these acceptance cases have no passing test with their id in its name:\n${missing.map(c => `- ${c.id} ${c.text}`).join('\n')}`)
    }

    let evidence = 'green'
    if (kind === 'fix' || kind === 'feature') {
      // New tests on old code must be red.
      const red = run(rules, checkout(base, tests, next), specs)
      if (red.pass) return no('the new tests already pass on the old code, so they prove nothing')
      evidence = new RegExp(rules.assertion).test(red.output) ? 'strong' : 'weak'
      if (kind === 'fix' && evidence === 'weak') return no(`the new tests crash on the old code instead of failing an assertion${tail(red)}`)
    }
    if (kind === 'refactor') {
      // New tests on old code must be green: they pin down behaviour that already exists.
      const same = run(rules, checkout(base, tests, next), specs)
      if (!same.pass) return no(`the new tests fail on the old code, so behaviour changed. That is a fix or a feature${tail(same)}`)
    }

    // Old tests are the contract: they must still hold on the new code.
    if (kind !== 'test-refactor' && files.some(f => f.status !== 'A' && isTest(f.name))) {
      const contract = run(rules, checkout(next, tests, base), rules.all)
      if (!contract.pass) {
        if (!ticket.contract) return no(`the original tests fail on the new code, so existing behaviour changed${tail(contract)}`, true)
        evidence += ', contract change approved'
      }
    }

    // Refactoring must not weaken the net: no more unnoticed mutants than before.
    if (kind === 'refactor' || kind === 'test-refactor') {
      const [before, after] = [undetected(base), undetected(next)]
      if (after > before) return no(`the tests got weaker: undetected mutants went from ${before} to ${after}`)
      evidence += `, undetected mutants ${before} -> ${after}`
    }
    return { ok: true, evidence }
  } catch (error) {
    return no(error.message)
  } finally {
    rmSync(temp, { recursive: true, force: true })
    git(repo, 'worktree', 'prune')
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [patch, ticket] = process.argv.slice(2)
  const result = check({ repo: process.cwd(), patch, ticket: JSON.parse(readFileSync(ticket, 'utf8')) })
  console.log(result.ok ? `PASS (${result.evidence})` : `REJECTED: ${result.reason}`)
  process.exitCode = result.ok ? 0 : 1
}
