import test from 'node:test'
import assert from 'node:assert/strict'
import { formatPercent } from '../src/percent.mjs'

test('formatPercent #11 converts 0.256 to 25.6%', () => {
  assert.equal(formatPercent(0.256), '25.6%')
})

test('formatPercent #11 converts 1 to 100%', () => {
  assert.equal(formatPercent(1), '100%')
})

test('formatPercent #11 converts 0.5 to 50%', () => {
  assert.equal(formatPercent(0.5), '50%')
})

test('formatPercent #11 rounds 0.1234 to one decimal place', () => {
  assert.equal(formatPercent(0.1234), '12.3%')
})

test('formatPercent #11 converts 0 to 0%', () => {
  assert.equal(formatPercent(0), '0%')
})
