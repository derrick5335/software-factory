import test from 'node:test'
import assert from 'node:assert/strict'
import { formatBytes } from '../src/bytes.mjs'

test('formats bytes below 1 KB', () => {
  assert.equal(formatBytes(512), '512 B')
})

test('formats kilobytes with one decimal', () => {
  assert.equal(formatBytes(1536), '1.5 KB')
})
