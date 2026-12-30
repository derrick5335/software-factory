import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { acceptance, check } from './evidence.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const spec = body => `import test from 'node:test'\nimport assert from 'node:assert/strict'\nimport * as m from '../src/add.mjs'\n${body}\n`
const OLD = spec(`test('adds', () => assert.equal(m.add(2, 2), 4))`)
const BUG = 'export const add = (a, b) => a * b\n'
const FIXED = 'export const add = (a, b) => a + b\n'
const PROOF = spec(`test('adds 1 and 2 (#7.1)', () => assert.equal(m.add(1, 2), 3))`)

const sh = (cwd, cmd, ...args) => {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  return r.stdout
}

function repository(t) {
  const root = mkdtempSync(join(tmpdir(), 'repo-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const repo = join(root, 'repo')
  mkdirSync(join(repo, 'factory'), { recursive: true })
  for (const f of ['checklist.mjs', 'evidence.mjs', 'factory.mjs', 'models.json', 'plan.mjs']) cpSync(join(here, f), join(repo, 'factory', f))
  cpSync(join(here, '..', 'evidence.json'), join(repo, 'evidence.json'))
  // A stand-in for Stryker: every UNDETECTED in the tree counts as a mutant no test notices.
  const rules = JSON.parse(readFileSync(join(repo, 'evidence.json'), 'utf8'))
  rules.mutation = { run: [['node', 'mutate.mjs']], report: 'report.json' }
  write(repo, {
    'src/add.mjs': BUG, 'test/add.test.mjs': OLD, 'PRINCIPLES.md': 'keep it simple\n', 'GOALS.md': 'few repairs\n', 'docs/adr/1.md': 'never use floats\n', 'evidence.json': JSON.stringify(rules),
    'mutate.mjs': `import { spawnSync } from 'node:child_process'; import { writeFileSync } from 'node:fs'
const n = Number(spawnSync('git', ['grep', '-c', 'UNDETECTED', '--', 'test'], { encoding: 'utf8' }).stdout.split(':').pop() || 0)
writeFileSync('report.json', JSON.stringify({ files: { a: { mutants: Array(n).fill({ status: 'Survived' }) } } }))`,
  })
  sh(repo, 'git', 'init', '-qb', 'main')
  sh(repo, 'git', 'add', '-A')
  sh(repo, 'git', '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'commit base')
  return { root, repo }
}

function write(dir, files) {
  for (const [name, body] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true })
    if (body === null) rmSync(join(dir, name))
    else writeFileSync(join(dir, name), body)
  }
}

function judge(t, kind, files, extra = {}, before = {}) {
  const { root, repo } = repository(t)
  write(repo, before)
  sh(repo, 'git', 'add', '-A')
  sh(repo, 'git', '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'before', '--allow-empty')
  const patch = join(root, 'p')
  write(repo, files)
  sh(repo, 'git', 'add', '-A')
  writeFileSync(patch, sh(repo, 'git', 'diff', '--cached', '--binary', 'HEAD'))
  sh(repo, 'git', 'reset', '-q', '--hard')
  const result = check({ repo, patch, ticket: { number: 7, kind, body: '## 验收\n- it works', contract: false, async: false, ...extra } })
  assert.equal(sh(repo, 'git', 'status', '--porcelain'), '', 'the checker must leave the checkout clean')
  return result
}

const SAME = spec(`test('2 and 2 (#7.1)', () => assert.equal(m.add(2, 2), 4))`)
const MINUS = 'export const add = (a, b) => a - b\n'
const ZERO = spec(`test('adds (#7.1)', () => assert.equal(m.add(2, 2), 0))`)
const SLIM = 'export const add=(a,b)=>a*b\n'
const FAT = 'export function add(a, b) {\n  const result = a * b\n  return result\n}\n'
const E2E = { 'test/e2e/add.test.mjs': spec(`test('a', () => {})`).replace('../src', '../../src') }
const cases = [
  ['fix with a red-to-green test', 'fix', { 'src/add.mjs': FIXED, 'test/new.test.mjs': PROOF }, 'strong'],
  ['fix without a test', 'fix', { 'src/add.mjs': FIXED }, /every ticket leaves a test/],
  ['fix whose test does not name the ticket', 'fix', { 'src/add.mjs': FIXED, 'test/new.test.mjs': PROOF.replace('#7', '#70') }, /every ticket leaves a test/],
  ['fix whose test already passed', 'fix', { 'src/add.mjs': FIXED, 'test/new.test.mjs': SAME }, /already pass on the old code/],
  ['fix whose test only crashes on old code', 'fix', { 'src/add.mjs': FIXED, 'src/x.mjs': '', 'test/new.test.mjs': `import '../src/x.mjs'\n${PROOF}` }, /crash on the old code/],
  ['fix that does not fix', 'fix', { 'src/add.mjs': `${BUG}//\n`, 'test/new.test.mjs': PROOF }, /tests fail on the new code/],
  ['fix that only adds a test', 'fix', { 'test/new.test.mjs': PROOF }, /changes no product code/],
  ['fix that edits an old test to fit', 'fix', { 'src/add.mjs': MINUS, 'test/add.test.mjs': ZERO }, /existing behaviour changed/],
  ['fix that deletes an old test it breaks', 'fix', { 'src/add.mjs': MINUS, 'test/add.test.mjs': null, 'test/new.test.mjs': ZERO }, /existing behaviour changed/],
  ['fix that extends an old test file', 'fix', { 'src/add.mjs': FIXED, 'test/add.test.mjs': OLD + PROOF.split('\n').slice(3).join('\n') }, 'strong'],
  ['patch that edits the checker', 'fix', { 'src/add.mjs': FIXED, 'test/new.test.mjs': PROOF, 'factory/evidence.mjs': 'process.exit(0)\n' }, /protected files changed: factory\/evidence.mjs/],
  ['patch that edits the rules', 'chore', { 'evidence.json': '{}' }, /protected files changed/],
  ['patch that edits the principles', 'chore', { 'PRINCIPLES.md': 'x' }, /protected files changed: PRINCIPLES.md/],
  ['patch that edits the goals', 'chore', { 'GOALS.md': 'x' }, /protected files changed: GOALS.md/],
  ['patch that adds a decision', 'chore', { 'docs/adr/2.md': '## 结论\n## 证据\n## 何时推翻\n', 'test/new.test.mjs': SAME }, 'green'],
  ['patch that adds a decision without evidence', 'chore', { 'docs/adr/2.md': '## 结论\n' }, /lacks ## 证据, ## 何时推翻/],
  ['patch that rewrites a decision', 'chore', { 'docs/adr/1.md': 'x' }, /recorded decision cannot be changed/],
  ['patch that deletes a decision', 'chore', { 'docs/adr/1.md': null }, /recorded decision cannot be changed/],
  ['patch that edits a workflow', 'chore', { '.github/workflows/x.yml': 'on: push\n' }, /protected files changed/],
  ['patch that edits the dependencies', 'chore', { 'package.json': '{}' }, /protected files changed/],
  ['feature in a new module', 'feature', { 'src/sub.mjs': 'export const sub = (a, b) => a - b\n', 'test/sub.test.mjs': spec(`import { sub } from '../src/sub.mjs'\ntest('s (#7.1)', () => assert.equal(sub(3, 1), 2))`) }, 'weak'],
  ['feature without a test', 'feature', { 'src/sub.mjs': '' }, /every ticket leaves a test/],
  ['refactor that pins behaviour', 'refactor', { 'src/add.mjs': FAT, 'test/new.test.mjs': SAME }, 'green, undetected mutants 0 -> 0'],
  ['refactor without a test', 'refactor', { 'src/add.mjs': FAT }, /every ticket leaves a test/],
  ['refactor that edits an old test', 'refactor', { 'src/add.mjs': FAT, 'test/add.test.mjs': SAME }, /not change them/],
  ['behaviour change disguised as refactor', 'refactor', { 'src/add.mjs': FIXED, 'test/new.test.mjs': PROOF }, /behaviour changed/],
  ['refactor that weakens the net', 'refactor', { 'src/add.mjs': FAT, 'test/new.test.mjs': `${SAME}// UNDETECTED\n` }, /tests got weaker/],
  ['test-refactor that touches product code', 'test-refactor', { 'src/add.mjs': FIXED }, /must not change product code/],
  ['test-refactor that keeps the net', 'test-refactor', { 'test/add.test.mjs': SAME }, 'green, undetected mutants 0 -> 0'],
  ['test-refactor that weakens the net', 'test-refactor', { 'test/add.test.mjs': `${SAME}// UNDETECTED\n` }, /tests got weaker/],
  ['chore with a test', 'chore', { 'README.md': 'hi\n', 'test/new.test.mjs': SAME }, 'green'],
  ['chore without a test', 'chore', { 'README.md': 'hi\n' }, /every ticket leaves a test/],
  ['chore that breaks the tests', 'chore', { 'src/add.mjs': 'export const add = () => 0\n', 'test/new.test.mjs': SAME }, /tests fail on the new code/],
  ['empty patch', 'chore', {}, /empty/],
  ['unknown kind', 'whatever', { 'README.md': 'hi\n' }, /unknown kind/],
  ['async refactor that shrinks code', 'refactor', { 'src/add.mjs': BUG, 'test/new.test.mjs': SAME }, 'green, undetected mutants 0 -> 0', { 'src/add.mjs': FAT }],
  ['async refactor that grows code', 'refactor', { 'src/add.mjs': FAT, 'test/new.test.mjs': SAME }, /must shrink, but lines went from 1 to 4/, {}],
  ['async refactor that only squeezes the format', 'refactor', { 'src/add.mjs': SLIM, 'test/new.test.mjs': SAME }, /must shrink/, {}],
  ['async test-refactor that moves a test down', 'test-refactor', { 'test/e2e/add.test.mjs': null, 'test/new.test.mjs': SAME }, 'green, undetected mutants 0 -> 0', E2E],
  ['async test-refactor that moves nothing', 'test-refactor', { 'test/new.test.mjs': SAME }, /upper-layer tests must decrease/, E2E],
  ['async test-refactor that only deletes', 'test-refactor', { 'test/e2e/add.test.mjs': null }, /every ticket leaves a test/, E2E],
]
for (const [name, kind, files, expected, before] of cases) {
  test(name, t => {
    const r = judge(t, kind, files, { async: before !== undefined }, before)
    if (typeof expected === 'string') assert.deepEqual(r, { ok: true, evidence: expected })
    else { assert.equal(r.ok, false); assert.match(r.reason, expected) }
  })
}

const TWO = { body: '## 验收\n- 1 + 2 = 3\n- 2 + 2 = 4' }
const second = (call, id = '#7.2') => `${PROOF}${call}('second (${id})', () => assert.equal(m.add(2, 2), 4))\n`
for (const [name, source, ok] of [
  ['every case has a test', second('test'), true],
  ['a case has no test', PROOF, false],
  ['a case is only named in a comment', `${PROOF}// #7.2\n`, false],
  ['the test of a case is skipped', second('test.skip'), false],
  ['the test of a case is a todo', second('test.todo'), false],
  ['another case has a similar id', second('test', '#7.20'), false],
]) test(`acceptance: ${name}`, t => {
  const r = judge(t, 'fix', { 'src/add.mjs': FIXED, 'test/new.test.mjs': source }, TWO)
  assert.equal(r.ok, ok, r.reason)
  if (!ok) assert.match(r.reason, /no passing test[^]*#7\.2 2 \+ 2 = 4/)
})
test('acceptance: reads only the list under its heading', () => {
  assert.deepEqual(acceptance('- no\n## 验收\ntext\n- a\n  - nested\n2. b\n\n## 其他\n- no'), ['a', 'b'])
  assert.deepEqual(acceptance('## Acceptance\r\n* a\r\n'), ['a'])
  assert.deepEqual(acceptance('nothing'), [])
})

test('a person can approve a contract change', t => {
  const r = judge(t, 'fix', { 'src/add.mjs': MINUS, 'test/add.test.mjs': ZERO }, { contract: true })
  assert.deepEqual(r, { ok: true, evidence: 'strong, contract change approved' })
})

// The whole line, with a scripted stand-in for Pi: { po: [reply per call], dev: { 'attempt-task': files } }
function line(t, script, { contract = false, body = '## 验收\n- 1 + 2 = 3', checklist = false, approved } = {}) {
  const { root, repo } = repository(t)
  const bin = join(root, 'pi')
  const log = join(root, 'log')
  mkdirSync(log)
  writeFileSync(bin, `#!/usr/bin/env node
const fs = require('fs'), path = require('path')
const args = process.argv.slice(2)
const name = path.basename(args[args.indexOf('--session-dir') + 1])
const n = fs.readdirSync(${JSON.stringify(log)}).filter(f => f.startsWith(name + '@')).length
fs.writeFileSync(path.join(${JSON.stringify(log)}, name + '@' + n), JSON.stringify({ name, args, env: Object.keys(process.env), at: Date.now() }))
const script = ${JSON.stringify(script)}
if (name === 'po') console.log(typeof script.po[n] === 'string' ? script.po[n] : JSON.stringify({ tasks: script.po[n] }))
else {
  const files = script.dev[name.slice(4)] ?? {}
  if (files.exit) process.exit(files.exit)
  for (const [f, b] of Object.entries(files)) fs.writeFileSync(f, b)
}
`)
  chmodSync(bin, 0o755)
  const ticket = join(root, 'ticket.json')
  writeFileSync(ticket, JSON.stringify({ number: 7, title: 'add is wrong', body, kind: 'fix', contract, async: false }))
  const patch = join(root, 'out.patch')
  const env = { ...process.env, PI_BIN: bin, PO_MODEL: 'x/po', DEV_MODEL: 'x/dev', PI_API_KEY: 'k', GITHUB_TOKEN: 'secret', GITHUB_OUTPUT: join(root, 'output') }
  const extra = approved || checklist ? [join(root, 'approved.md'), join(root, 'tasks.json')] : []
  const lessons = join(root, 'lessons.txt')
  writeFileSync(lessons, '#3 Stopped: rounding was wrong')
  if (approved) { writeFileSync(extra[0], 'use addition'); writeFileSync(extra[1], JSON.stringify(approved)) }
  const r = spawnSync('node', ['factory/factory.mjs', ...(checklist ? ['--checklist'] : []), ticket, patch, ...(checklist ? [extra[1], lessons] : extra)], { cwd: repo, env, encoding: 'utf8' })
  const calls = readdirSync(log).map(f => JSON.parse(readFileSync(join(log, f), 'utf8'))).sort((a, b) => a.at - b.at)
  const reason = existsSync(env.GITHUB_OUTPUT) ? JSON.parse(readFileSync(env.GITHUB_OUTPUT, 'utf8').match(/^reason=(.*)\n$/)[1]) : ''
  return { status: r.status, reason, output: r.stdout + r.stderr, calls, devs: calls.filter(c => c.name !== 'po'), patch: () => readFileSync(patch, 'utf8') }
}
const task = (...files) => ({ title: files.join(), files, instructions: 'do it' })
const SRC = { 'src/add.mjs': FIXED }
const TEST = { 'test/new.test.mjs': PROOF }

test('line: two Devs work in parallel and their edits are merged', t => {
  const r = line(t, { po: [[task('src/add.mjs'), task('test/new.test.mjs')]], dev: { '1-1': SRC, '1-2': TEST } })
  assert.equal(r.status, 0, r.output)
  assert.equal(r.devs.length, 2)
  assert.match(r.patch(), /src\/add\.mjs[^]*new\.test\.mjs/)
  assert.ok(r.calls[0].args.includes('read,grep,find,ls'), 'the PO is read-only')
  assert.ok(r.calls[0].args.includes('x/po') && r.devs[0].args.includes('x/dev'))
  for (const c of r.calls) assert.ok(!c.env.includes('GITHUB_TOKEN'), 'models must not see the GitHub token')
})
test('line: an overlapping plan goes back to the PO', t => {
  const r = line(t, { po: [[task('src/add.mjs'), task('src/add.mjs')], [task('src/add.mjs', 'test/new.test.mjs')]], dev: { '1-1': { ...SRC, ...TEST } } })
  assert.equal(r.status, 0, r.output)
  assert.match(r.calls[1].args.at(-1), /exactly one owner/)
  assert.equal(r.devs.length, 1)
})
test('line: edits outside the plan are thrown away and reported', t => {
  const all = [task('src/add.mjs', 'test/new.test.mjs')]
  const r = line(t, { po: [[task('src/add.mjs')], all], dev: { '1-1': { ...SRC, ...TEST }, '2-1': TEST } })
  assert.equal(r.status, 0, r.output)
  assert.match(r.calls[2].args.at(-1), /thrown away: test\/new\.test\.mjs/)
})
test('line: a rejected attempt is planned again, on top of the earlier edits', t => {
  const r = line(t, { po: [[task('src/add.mjs')], [task('test/new.test.mjs')]], dev: { '1-1': SRC, '2-1': TEST } })
  assert.equal(r.status, 0, r.output)
  assert.match(r.calls[2].args.at(-1), /every ticket leaves a test/)
})
test('line: stops after three attempts', t => {
  const r = line(t, { po: Array(3).fill([task('src/add.mjs')]), dev: { '1-1': SRC } })
  assert.equal(r.status, 1)
  assert.equal(r.devs.length, 3)
  assert.match(r.reason, /no evidence after 3 attempts[^]*every ticket leaves a test/, 'the reason is handed on')
})
test('line: stops after three invalid plans', t => {
  const r = line(t, { po: ['no', 'no', 'no'], dev: {} })
  assert.equal(r.status, 1)
  assert.equal(r.devs.length, 0)
})
test('line: a contract change goes to a person at once', t => {
  const script = { po: [[task('src/add.mjs', 'test/add.test.mjs')]], dev: { '1-1': { 'src/add.mjs': MINUS, 'test/add.test.mjs': ZERO } } }
  const r = line(t, script)
  assert.equal(r.status, 1)
  assert.equal(r.devs.length, 1)
  assert.match(r.output, /a person must decide/)
  assert.equal(line(t, script, { contract: true }).status, 0)
})
test('line: a failing Pi stops the line', t => {
  const r = line(t, { po: [[task('src/add.mjs')]], dev: { '1-1': { exit: 7 } } })
  assert.equal(r.status, 1)
  assert.equal(r.devs.length, 1)
})
test('line: a ticket without acceptance criteria never reaches a model', t => {
  const r = line(t, { po: [], dev: {} }, { body: 'please fix' })
  assert.equal(r.status, 1)
  assert.equal(r.calls.length, 0)
})

const quote = (source, text) => ({ claim: 'c', evidence: [{ source, quote: text }] })
const code = quote('src/add.mjs', '(a, b) => a * b')
const checklist = JSON.stringify({ tasks: [{ title: 't', files: ['src/add.mjs'], instructions: 'i' }], repro: { file: 'test/new.test.mjs', code: PROOF }, items: { cause: code, why: code, impact: code, rules: { claim: 'c', evidence: [['PRINCIPLES.md', 'keep it simple'], ['GOALS.md', 'few repairs'], ['docs/adr/1.md', 'never use floats']].map(([source, text]) => ({ source, quote: text })) }, lessons: quote('lessons', 'rounding was wrong') } })
test('line: the PO redoes a rejected checklist, and no Dev starts', t => {
  const r = line(t, { po: ['{}', checklist], dev: {} }, { checklist: true })
  assert.equal(r.status, 0, r.output)
  assert.match(r.calls[1].args.at(-1), /checklist was rejected:\n[^]*repro: file and code/)
  assert.equal(r.devs.length, 0)
  assert.match(r.patch(), /已复现/)
  for (const text of ['keep it simple', 'few repairs', 'never use floats', 'rounding was wrong']) assert.ok(r.calls[0].args.at(-1).includes(text), 'code puts it in the prompt')
})
test('line: no valid checklist after three tries stops the line', t => {
  const r = line(t, { po: [JSON.stringify({ tasks: [task('PRINCIPLES.md')] }), '{}', '{}'], dev: {} }, { checklist: true })
  assert.match(r.reason, /PRINCIPLES\.md is off limits/, 'the first reason is kept')
  assert.equal(r.status, 1)
  assert.match(r.reason, /no valid checklist[^]*rules: claim and evidence are required/)
})
test('line: the approved tasks go straight to the Devs, and the PO returns only after a rejection', t => {
  const r = line(t, { po: [[task('test/new.test.mjs')]], dev: { '1-1': SRC, '2-1': TEST } }, { approved: [task('src/add.mjs')] })
  assert.equal(r.status, 0, r.output)
  assert.deepEqual(r.calls.map(c => c.name), ['dev-1-1', 'po', 'dev-2-1'])
  for (const c of r.calls) assert.match(c.args.at(-1), /Approved by a person[^]*use addition/)
  assert.match(r.calls[1].args.at(-1), /Reply with JSON only[^]*every ticket leaves a test/)
})
