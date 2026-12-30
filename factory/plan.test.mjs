import test from 'node:test'
import assert from 'node:assert/strict'
import { mapLimit, MAX_TASKS, parsePlan } from './plan.mjs'

const isProtected = f => f.startsWith('factory/')
const plan = (...lists) => parsePlan(JSON.stringify({ tasks: lists.map(files => ({ title: 't', instructions: 'i', files })) }), isProtected)

test('accepts disjoint tasks', () => assert.equal(plan(['src/a.mjs'], ['test/a.test.mjs']).length, 2))
for (const [name, ...lists] of [
  ['one file in two tasks', ['a'], ['a']],
  ['the same file spelled differently', ['a'], ['./a']],
  ['a protected file', ['factory/evidence.mjs']],
  ['a path outside the repository', ['../a']],
  ['an absolute path', ['/etc/passwd']],
  ['a directory', ['src/']],
  ['no files', []],
  ['no tasks'],
  ['too many tasks', ...Array.from({ length: MAX_TASKS + 1 }, (_, i) => [`f${i}`])],
]) test(`rejects ${name}`, () => assert.throws(() => plan(...lists)))

test('mapLimit never runs more than the limit, and keeps the order', async () => {
  let running = 0, peak = 0
  const results = await mapLimit([30, 5, 20, 1, 10], 2, async ms => {
    peak = Math.max(peak, ++running)
    await new Promise(resolve => setTimeout(resolve, ms))
    running--
    return ms
  })
  assert.equal(peak, 2)
  assert.deepEqual(results, [30, 5, 20, 1, 10])
})
