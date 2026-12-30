// PRINCIPLES.md and GOALS.md must stay tied to the code that enforces them.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { measure, titles } from './goals.mjs'

const read = file => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')

test('every principle names a check that exists, or says that a person judges it', () => {
  const principles = read('PRINCIPLES.md').split(/^## /m).slice(1)
  assert.ok(principles.length > 0 && principles.length <= 10, 'at most 10 principles')
  for (const p of principles) {
    const [, checks] = p.match(/^检查：(.+)$/m) ?? assert.fail(`no check: ${p}`)
    const code = [...checks.matchAll(/`([^`]+)` → `([^`]+)`/g)]
    assert.ok(code.length || /人$/.test(checks), p)
    for (const [, file, text] of code) assert.ok(read(file).includes(text), `${file} no longer has "${text}"`)
  }
})
test('every goal is computed, and every computed number is a goal', () => {
  assert.deepEqual(Object.keys(titles(read('GOALS.md'))), Object.keys(measure('', [])))
})
test('goals are computed from what really happened', () => {
  const log = 'a\n\nKind: feature\nIssue: #1\nRun: x\n\nb\n\nKind: feature\nIssue: #2\n\nc\n\nKind: fix\nIssue: #3\n'
  const comments = [{ issue: 1, body: '## 开工前清单 #1' }, { issue: 2, body: 'Stopped, main' }, { issue: 9, body: 'hello' }]
  assert.deepEqual(measure(log, comments), { G1: [2, 3], G2: [2, 3], G3: [1, 2] })
})
