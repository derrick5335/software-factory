import test from 'node:test'
import assert from 'node:assert/strict'
import { formatDuration } from '../src/duration.mjs'

test('pads zero seconds', () => {
  assert.equal(formatDuration(60), '1:00')
})
