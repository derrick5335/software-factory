import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formatDuration } from '../src/duration.mjs'

test('formatDuration #13 pins zero-padded minutes and seconds', () => {
  assert.equal(formatDuration(3600), '1:00:00')
  assert.equal(formatDuration(600), '10:00')
  assert.equal(formatDuration(59), '0:59')
  assert.equal(formatDuration(3661), '1:01:01')
})
