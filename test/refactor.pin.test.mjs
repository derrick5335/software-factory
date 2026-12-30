import test from 'node:test'
import assert from 'node:assert/strict'

import { toposort } from '../src/toposort.mjs'
import { table } from '../src/table.mjs'
import { groupBy } from '../src/group-by.mjs'
import { ordinal } from '../src/ordinal.mjs'
import { Lru } from '../src/lru.mjs'

test('#28 pins toposort ordering with dependency-only nodes and shared deps', () => {
  assert.deepEqual(toposort({ c: ['a', 'b'], d: ['b'], b: ['a'] }), ['a', 'b', 'c', 'd'])
})

test('#28 pins toposort duplicate dependency entries and self-cycle', () => {
  assert.throws(() => toposort({ a: ['x', 'x'] }), /cycle/)
  assert.throws(() => toposort({ a: ['a'] }), /cycle/)
})

test('#28 pins table padding, alignment and trailing-space trimming', () => {
  assert.equal(table([['name', 'val'], ['a', '1'], ['longer', '']]), 'name    val\na       1\nlonger')
})

test('#28 pins table edge rows', () => {
  assert.equal(table([[]]), '')
  assert.equal(table([[' x ']]), ' x')
})

test('#28 pins ordinal edge cases', () => {
  assert.equal(ordinal(0), '0th')
  assert.equal(ordinal(10), '10th')
  assert.equal(ordinal(21), '21st')
  assert.equal(ordinal(100), '100th')
  assert.equal(ordinal(101), '101st')
  assert.equal(ordinal(-1), '-1th')
})

test('#28 pins Lru set of existing key at capacity does not evict', () => {
  const lru = new Lru(2)
  lru.set('a', 1)
  lru.set('b', 2)
  lru.set('a', 9)
  assert.equal(lru.get('a'), 9)
  assert.equal(lru.get('b'), 2)
  assert.equal(lru.size, 2)
})
