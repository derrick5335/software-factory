import { test } from 'node:test'
import assert from 'node:assert/strict'
import { report } from '../src/report.mjs'

test('#19.4 report(["1:00","2:01"]) returns min/max/mean table with mean rounded to seconds', () => {
  assert.equal(report(['1:00', '2:01']), 'min   1:00\nmax   2:01\nmean  1:31')
})
