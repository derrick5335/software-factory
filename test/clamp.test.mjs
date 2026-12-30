import test from 'node:test'
import assert from 'node:assert/strict'
import { clamp } from '../src/clamp.mjs'

test('clamp #20.1 returns value unchanged when inside range', () => {
  assert.equal(clamp(5, 1, 10), 5)
})

test('clamp #20.2 clamps below min and above max', () => {
  assert.equal(clamp(-3, 1, 10), 1)
  assert.equal(clamp(99, 1, 10), 10)
})

test('clamp #20.3 throws RangeError when min is greater than max', () => {
  assert.throws(() => clamp(5, 10, 1), RangeError)
})
