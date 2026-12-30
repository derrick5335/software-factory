import test from 'node:test'
import assert from 'node:assert/strict'
import { parseCsv, toCsv } from '../src/csv.mjs'

test('#25.1 toCsv quotes a field containing a bare carriage return', () => {
  assert.equal(toCsv([['a\rb', 'c']]), '"a\rb",c')
})

test('#25.2 parseCsv round-trips a field containing a bare carriage return', () => {
  assert.deepEqual(parseCsv(toCsv([['a\rb', 'c']])), [['a\rb', 'c']])
})
