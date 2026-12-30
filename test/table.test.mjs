import { test } from 'node:test';
import assert from 'node:assert/strict';
import { table } from '../src/table.mjs';

test('#19.2 table(["a","1"],["bbb","2"]) returns "a    1\nbbb  2"', () => {
  assert.equal(table([['a', '1'], ['bbb', '2']]), 'a    1\nbbb  2');
});

test('#19.3 table leaves no trailing spaces on any line, including rows with empty trailing cells', () => {
  const result = table([['x', '', ''], ['yyyy', '']]);
  for (const line of result.split('\n')) {
    assert.equal(line, line.trimEnd());
  }
  assert.equal(table([['x', '', ''], ['yyyy', '']]), 'x\nyyyy');
});
