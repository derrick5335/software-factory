import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { check } from './evidence.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const spec = body => `import test from 'node:test'\nimport assert from 'node:assert/strict'\nimport * as m from '../src/add.mjs'\n${body}\n`
const OLD = spec(`test('adds', () => assert.equal(m.add(2, 2), 4))`)
const BUG = 'export const add = (a, b) => a * b\n'
const FIXED = 'export const add = (a, b) => a + b\n'
const PROOF = spec(`test('adds 1 and 2', () => assert.equal(m.add(1, 2), 3))`)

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
  for (const f of ['evidence.mjs', 'factory.mjs', 'models.json']) cpSync(join(here, f), join(repo, 'factory', f))
  cpSync(join(here, '..', 'evidence.json'), join(repo, 'evidence.json'))
  write(repo, { 'src/add.mjs': BUG, 'test/add.test.mjs': OLD })
  sh(repo, 'git', 'init', '-qb', 'main')
  sh(repo, 'git', 'add', '-A')
  sh(repo, 'git', '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'base')
  return { root, repo }
}

function write(dir, files) {
  for (const [name, body] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true })
    if (body === null) rmSync(join(dir, name))
    else writeFileSync(join(dir, name), body)
  }
}

function judge(t, kind, files, allowContractChange) {
  const { root, repo } = repository(t)
  const patch = join(root, 'p')
  write(repo, files)
  sh(repo, 'git', 'add', '-A')
  writeFileSync(patch, sh(repo, 'git', 'diff', '--cached', '--binary', 'HEAD'))
  sh(repo, 'git', 'reset', '-q', '--hard')
  const result = check({ repo, patch, kind, allowContractChange })
  assert.equal(sh(repo, 'git', 'status', '--porcelain'), '', 'the checker must leave the checkout clean')
  return result
}

const cases = [
  ['fix with a red-to-green test', 'fix', { 'src/add.mjs': FIXED, 'test/new.test.mjs': PROOF }, 'strong'],
  ['fix without a test', 'fix', { 'src/add.mjs': FIXED }, /needs a new or changed test/],
  ['fix whose test already passed', 'fix', { 'src/add.mjs': FIXED, 'test/new.test.mjs': OLD }, /already pass on the old code/],
  ['fix whose test only crashes on old code', 'fix', { 'src/add.mjs': FIXED, 'src/x.mjs': '', 'test/new.test.mjs': `import '../src/x.mjs'\n${PROOF}` }, /crash on the old code/],
  ['fix that does not fix', 'fix', { 'src/add.mjs': `${BUG}//\n`, 'test/new.test.mjs': PROOF }, /tests fail on the new code/],
  ['fix that only adds a test', 'fix', { 'test/new.test.mjs': PROOF }, /tests fail on the new code/],
  ['fix that edits an old test to fit', 'fix', { 'src/add.mjs': 'export const add = (a, b) => a - b\n', 'test/add.test.mjs': spec(`test('adds', () => assert.equal(m.add(2, 2), 0))`) }, /existing behaviour changed/],
  ['fix that deletes an old test it breaks', 'fix', { 'src/add.mjs': 'export const add = (a, b) => a - b\n', 'test/add.test.mjs': null, 'test/new.test.mjs': spec(`test('x', () => assert.equal(m.add(2, 2), 0))`) }, /existing behaviour changed/],
  ['fix that extends an old test file', 'fix', { 'src/add.mjs': FIXED, 'test/add.test.mjs': OLD + PROOF.split('\n').slice(3).join('\n') }, 'strong'],
  ['patch that edits the checker', 'fix', { 'src/add.mjs': FIXED, 'test/new.test.mjs': PROOF, 'factory/evidence.mjs': 'process.exit(0)\n' }, /protected files changed: factory\/evidence.mjs/],
  ['patch that edits the rules', 'chore', { 'evidence.json': '{}' }, /protected files changed/],
  ['patch that edits a workflow', 'chore', { '.github/workflows/x.yml': 'on: push\n' }, /protected files changed/],
  ['feature in a new module', 'feature', { 'src/sub.mjs': 'export const sub = (a, b) => a - b\n', 'test/sub.test.mjs': spec(`import { sub } from '../src/sub.mjs'\ntest('s', () => assert.equal(sub(3, 1), 2))`) }, 'weak'],
  ['feature without a test', 'feature', { 'src/sub.mjs': '' }, /needs a new or changed test/],
  ['refactor with green tests', 'refactor', { 'src/add.mjs': 'export function add(a, b) { return a * b }\n' }, 'green'],
  ['refactor that touches a test', 'refactor', { 'test/add.test.mjs': `${OLD}//\n` }, /must not change tests/],
  ['test-refactor that touches product code', 'test-refactor', { 'src/add.mjs': FIXED }, /must not change product code/],
  ['test-refactor with green tests', 'test-refactor', { 'test/add.test.mjs': `${OLD}//\n` }, 'green'],
  ['chore with green tests', 'chore', { 'README.md': 'hi\n' }, 'green'],
  ['chore that breaks the tests', 'chore', { 'src/add.mjs': 'export const add = () => 0\n' }, /tests fail on the new code/],
  ['empty patch', 'chore', {}, /empty/],
  ['unknown kind', 'whatever', { 'README.md': 'hi\n' }, /unknown kind/],
]
for (const [name, kind, files, expected] of cases) {
  test(name, t => {
    const r = judge(t, kind, files)
    if (typeof expected === 'string') assert.deepEqual(r, { ok: true, evidence: expected })
    else { assert.equal(r.ok, false); assert.match(r.reason, expected) }
  })
}

test('a person can approve a contract change', t => {
  const r = judge(t, 'fix', { 'src/add.mjs': 'export const add = (a, b) => a - b\n', 'test/add.test.mjs': spec(`test('adds', () => assert.equal(m.add(2, 2), 0))`) }, true)
  assert.deepEqual(r, { ok: true, evidence: 'strong, contract change approved' })
})

// The whole line, with a scripted stand-in for Pi. Step N of the script runs on attempt N.
function line(t, steps, { labels = [], body = '## 验收\n1 + 2 = 3' } = {}) {
  const { root, repo } = repository(t)
  const bin = join(root, 'pi')
  const log = join(root, 'log')
  writeFileSync(bin, `#!/usr/bin/env node
const fs = require('fs')
const n = fs.existsSync(${JSON.stringify(log)}) ? fs.readFileSync(${JSON.stringify(log)}, 'utf8').split('\\n').length - 1 : 0
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ args: process.argv.slice(2), env: Object.keys(process.env) }) + '\\n')
const step = ${JSON.stringify(steps)}[n] ?? {}
if (step.exit) process.exit(step.exit)
for (const [f, b] of Object.entries(step)) fs.writeFileSync(f, b)
`)
  chmodSync(bin, 0o755)
  const event = join(root, 'event.json')
  writeFileSync(event, JSON.stringify({ label: { name: 'factory:fix' }, issue: { title: 'add is wrong', body, labels: labels.map(name => ({ name })) } }))
  const patch = join(root, 'out.patch')
  const env = { ...process.env, PI_BIN: bin, PI_MODEL: 'x/y', PI_API_KEY: 'k', GITHUB_TOKEN: 'secret' }
  const r = spawnSync('node', ['factory/factory.mjs', event, patch], { cwd: repo, env, encoding: 'utf8' })
  let calls = []
  try { calls = readFileSync(log, 'utf8').trim().split('\n').map(JSON.parse) } catch {}
  return { status: r.status, output: r.stdout + r.stderr, calls, patch }
}
const good = { 'src/add.mjs': FIXED, 'test/new.test.mjs': PROOF }

test('line: a rejected attempt is fed back, then passes', t => {
  const r = line(t, [{ 'src/add.mjs': FIXED }, good])
  assert.equal(r.status, 0, r.output)
  assert.equal(r.calls.length, 2)
  assert.match(r.calls[1].args.at(-1), /needs a new or changed test/)
  assert.match(readFileSync(r.patch, 'utf8'), /new\.test\.mjs/)
  assert.ok(!r.calls[0].env.includes('GITHUB_TOKEN'), 'Pi must not see the GitHub token')
})
test('line: stops after three attempts', t => {
  const r = line(t, [{ 'src/add.mjs': FIXED }])
  assert.equal(r.status, 1)
  assert.equal(r.calls.length, 3)
})
test('line: a contract change goes to a person at once', t => {
  const change = { 'src/add.mjs': 'export const add = (a, b) => a - b\n', 'test/add.test.mjs': spec(`test('adds', () => assert.equal(m.add(2, 2), 0))`) }
  const r = line(t, [change])
  assert.equal(r.status, 1)
  assert.equal(r.calls.length, 1)
  assert.match(r.output, /a person must decide/)
  assert.equal(line(t, [change], { labels: ['contract-change'] }).status, 0)
})
test('line: a failing Pi stops the line', t => {
  const r = line(t, [{ exit: 7 }])
  assert.equal(r.status, 1)
  assert.equal(r.calls.length, 1)
})
test('line: a ticket without acceptance criteria never reaches Pi', t => {
  const r = line(t, [good], { body: 'please fix' })
  assert.equal(r.status, 1)
  assert.equal(r.calls.length, 0)
})
