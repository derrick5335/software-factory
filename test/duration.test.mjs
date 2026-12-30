import test from 'node:test'
import assert from 'node:assert/strict'
import { formatDuration } from '../src/duration.mjs'

test('formats minutes and seconds', () => {
  assert.equal(formatDuration(90), '1:30')
})
