import test from 'node:test'
import assert from 'node:assert/strict'
import { pageNumbers } from '../src/page-numbers.mjs'

test('pageNumbers #22.1 returns [4, 5, 6] for pageNumbers(5, 10, 3)', () => {
  assert.deepEqual(pageNumbers(5, 10, 3), [4, 5, 6])
})

test('pageNumbers #22.2 returns [1, 2, 3] for pageNumbers(1, 10, 3)', () => {
  assert.deepEqual(pageNumbers(1, 10, 3), [1, 2, 3])
})

test('pageNumbers #22.3 returns [8, 9, 10] for pageNumbers(10, 10, 3)', () => {
  assert.deepEqual(pageNumbers(10, 10, 3), [8, 9, 10])
})

test('pageNumbers #22.4 returns [1, 2] for pageNumbers(1, 2, 5)', () => {
  assert.deepEqual(pageNumbers(1, 2, 5), [1, 2])
})
