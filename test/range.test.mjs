import test from 'node:test'
import assert from 'node:assert/strict'
import { range } from '../src/range.mjs'

test('range #21.1 returns [1, 2, 3, 4] for range(1, 4)', () => {
  assert.deepEqual(range(1, 4), [1, 2, 3, 4])
})

test('range #21.2 returns [3] for range(3, 3)', () => {
  assert.deepEqual(range(3, 3), [3])
})

test('range #21.3 returns [] for range(4, 1)', () => {
  assert.deepEqual(range(4, 1), [])
})
