import test from 'node:test'
import assert from 'node:assert/strict'

import { table } from '../src/table.mjs'
import { range } from '../src/range.mjs'
import { groupBy } from '../src/group-by.mjs'
import { toposort } from '../src/toposort.mjs'

test('#29 pins table last-column padding is trimmed', () => {
  assert.equal(table([['a', 'bb', 'c'], ['longer', 'x', 'd']]), 'a       bb  c\nlonger  x   d')
  assert.equal(table([['a', ''], ['b', 'c']]), 'a\nb  c')
})

test('#29 pins range boundaries', () => {
  assert.deepEqual(range(1, 5), [1, 2, 3, 4, 5])
  assert.deepEqual(range(3, 1), [])
  assert.deepEqual(range(2, 2), [2])
  assert.deepEqual(range(-2, 1), [-2, -1, 0, 1])
})

test('#29 pins groupBy callback arguments and numeric key coercion', () => {
  assert.deepEqual(groupBy(['a', 'bb', 'c'], (s, i) => i % 2), { 0: ['a', 'c'], 1: ['bb'] })
  assert.deepEqual(groupBy([1, 2], (n) => n), { 1: [1], 2: [2] })
})

test('#29 pins toposort when a node is only referenced as a dependency', () => {
  assert.deepEqual(toposort({ a: ['b'], b: [] }), ['b', 'a'])
})
