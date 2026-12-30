import test from 'node:test'
import assert from 'node:assert/strict'
import { formatDuration } from '../src/duration.mjs'

test('shows hours once the duration reaches one hour', () => {
  assert.equal(formatDuration(3661), '1:01:01')
  assert.equal(formatDuration(3599), '59:59')
  assert.equal(formatDuration(90), '1:30')
})
