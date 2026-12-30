import test from 'node:test'
import assert from 'node:assert/strict'
import { stats } from '../src/stats.mjs'

test('#19.1 stats([1,2,6]) returns {min:1,max:6,mean:3}', () => {
  assert.deepEqual(stats([1, 2, 6]), { min: 1, max: 6, mean: 3 })
})
