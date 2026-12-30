import test from 'node:test'
import assert from 'node:assert/strict'
import { Lru } from '../src/lru.mjs'

test('Lru #16 evicts least recently used entry at capacity', () => {
  const lru = new Lru(2)
  lru.set('a', 1)
  lru.set('b', 2)
  assert.equal(lru.get('a'), 1)
  lru.set('c', 3)
  assert.equal(lru.get('b'), undefined)
  assert.equal(lru.get('a'), 1)
  assert.equal(lru.get('c'), 3)
})

test('Lru #16 does not increase size on repeated set of same key', () => {
  const lru = new Lru(2)
  lru.set('a', 1)
  lru.set('a', 2)
  assert.equal(lru.size, 1)
  assert.equal(lru.get('a'), 2)
})

test('Lru #16 get marks entry as recently used', () => {
  const lru = new Lru(2)
  lru.set('a', 1)
  lru.set('b', 2)
  lru.get('b')
  lru.set('c', 3)
  assert.equal(lru.get('a'), undefined)
  assert.equal(lru.get('b'), 2)
})
