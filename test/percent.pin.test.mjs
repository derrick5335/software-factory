import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formatPercent } from '../src/percent.mjs'

test('formatPercent #13 pins integer and rounded percentage output', () => {
  assert.equal(formatPercent(2), '200%')
  assert.equal(formatPercent(0.256), '25.6%')
  assert.equal(formatPercent(0.1234), '12.3%')
  assert.equal(formatPercent(0), '0%')
})
