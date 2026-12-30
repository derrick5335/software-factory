import test from 'node:test'
import assert from 'node:assert/strict'
import { parseCsv, toCsv } from '../src/csv.mjs'

test('#15 parses plain rows', () => {
  const text = 'a,b\n1,2'
  assert.deepEqual(parseCsv(text), [
    ['a', 'b'],
    ['1', '2'],
  ])

  // A single trailing newline must not add an empty row.
  assert.deepEqual(parseCsv(text + '\n'), [
    ['a', 'b'],
    ['1', '2'],
  ])
})

test('#15 parses quoted fields', () => {
  // Quoted field containing a comma.
  assert.deepEqual(parseCsv('"x,y",b'), [['x,y', 'b']])

  // Doubled quotes inside a quoted field are one literal quote.
  assert.deepEqual(parseCsv('"say ""hi"""'), [['say "hi"']])

  // Newline inside a quoted field does not end the row.
  assert.deepEqual(parseCsv('"line1\nline2",after'), [
    ['line1\nline2', 'after'],
  ])
})

test('#15 round-trips through toCsv', () => {
  const plain = [
    ['a', 'b'],
    ['1', '2'],
  ]
  assert.deepEqual(parseCsv(toCsv(plain)), plain)
  assert.equal(toCsv(plain), 'a,b\n1,2')
  assert.equal(toCsv([]), '')

  const tricky = [['x,', 'say "hi", ok'], ['multi\nline']]
  const serialized = toCsv(tricky)
  assert.deepEqual(parseCsv(serialized), tricky)
})
