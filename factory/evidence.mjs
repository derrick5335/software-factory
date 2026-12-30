// Judge: does this patch carry evidence for its kind of change?
// Runs from an untouched checkout of the base commit, so a patch can never relax its own rules.
// Usage: node factory/evidence.mjs <patch> <kind> [--allow-contract-change]
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export const KINDS = ['fix', 'feature', 'refactor', 'test-refactor', 'chore']

function git(cwd, ...args) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 1 << 28 })
  if (r.status !== 0) throw new Error(`git ${args[0]}: ${r.stderr || r.error}`)
  return r.stdout
}

export function check({ repo, patch, kind, allowContractChange = false }) {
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

  const run = (dir, targets) => {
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
    if (kind === 'refactor' && tests.length) return no(`refactor must not change tests: ${tests.join(', ')}`)
    if (kind === 'test-refactor' && product.length) return no(`test-refactor must not change product code: ${product.join(', ')}`)

    const green = run(checkout(next), rules.all)
    if (!green.pass) return no(`tests fail on the new code${tail(green)}`)

    let evidence = 'green'
    if (kind === 'fix' || kind === 'feature') {
      const specs = files.filter(f => f.status !== 'D' && isTest(f.name) && matches('specFiles')(f.name)).map(f => f.name)
      if (!specs.length) return no(`${kind} needs a new or changed test`)
      if (!product.length) return no(`${kind} changes no product code`)
      // New tests on old code must be red.
      const red = run(checkout(base, tests, next), specs)
      if (red.pass) return no('the new tests already pass on the old code, so they prove nothing')
      evidence = new RegExp(rules.assertion).test(red.output) ? 'strong' : 'weak'
      if (kind === 'fix' && evidence === 'weak') return no(`the new tests crash on the old code instead of failing an assertion${tail(red)}`)
    }

    // Old tests are the contract: they must still hold on the new code.
    if (kind !== 'test-refactor' && files.some(f => f.status !== 'A' && isTest(f.name))) {
      const contract = run(checkout(next, tests, base), rules.all)
      if (!contract.pass) {
        if (!allowContractChange) return no(`the original tests fail on the new code, so existing behaviour changed${tail(contract)}`, true)
        evidence += ', contract change approved'
      }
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
  const [patch, kind, flag] = process.argv.slice(2)
  const result = check({ repo: process.cwd(), patch, kind, allowContractChange: flag === '--allow-contract-change' })
  console.log(result.ok ? `PASS (${result.evidence})` : `REJECTED: ${result.reason}`)
  process.exitCode = result.ok ? 0 : 1
}
