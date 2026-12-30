import test from 'node:test'
import assert from 'node:assert/strict'
import { parseDuration } from '../src/parse-duration.mjs'

test('parses minutes and seconds', () => {
  assert.equal(parseDuration('1:05'), 65)
})

test('parses single digit seconds', () => {
  assert.equal(parseDuration('0:09'), 9)
})

test('parses plain seconds', () => {
  assert.equal(parseDuration('42'), 42)
})

test('parses hours, minutes and seconds', () => {
  assert.equal(parseDuration('1:00:00'), 3600)
  assert.equal(parseDuration('1:01:05'), 3665)
})
