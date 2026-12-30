import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formatBytes } from '../src/bytes.mjs'

test('formatBytes #13 pins integer-KB and sub-KB output', () => {
  assert.equal(formatBytes(2048), '2 KB')
  assert.equal(formatBytes(1536), '1.5 KB')
  assert.equal(formatBytes(512), '512 B')
  assert.equal(formatBytes(1024), '1 KB')
})
