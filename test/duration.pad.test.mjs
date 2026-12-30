import test from 'node:test'
import assert from 'node:assert/strict'
import { formatDuration } from '../src/duration.mjs'

test('pads seconds to two digits', () => {
  assert.equal(formatDuration(65), '1:05')
})
