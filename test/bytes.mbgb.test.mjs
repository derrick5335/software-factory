import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formatBytes } from '../src/bytes.mjs'

test('formatBytes #24.1 returns 1 MB for one mebibyte', () => {
  assert.equal(formatBytes(1048576), '1 MB')
})

test('formatBytes #24.2 returns 1.5 GB for 1610612736 bytes', () => {
  assert.equal(formatBytes(1610612736), '1.5 GB')
})

test('formatBytes #24.3 still returns 1.5 KB for 1536 bytes', () => {
  assert.equal(formatBytes(1536), '1.5 KB')
})
