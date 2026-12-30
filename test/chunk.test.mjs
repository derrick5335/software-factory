import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chunk } from '../src/chunk.mjs';

test('chunk #18 splits [1,2,3] by 2', () => {
  assert.deepEqual(chunk([1, 2, 3], 2), [[1, 2], [3]]);
});

test('chunk #18 returns empty array for empty input', () => {
  assert.deepEqual(chunk([], 2), []);
});

test('chunk #18 splits [1,2,3,4] by 2 into equal pairs', () => {
  assert.deepEqual(chunk([1, 2, 3, 4], 2), [[1, 2], [3, 4]]);
});

test('chunk #18 does not mutate the input array', () => {
  const array = [1, 2, 3];
  chunk(array, 2);
  assert.deepEqual(array, [1, 2, 3]);
});

test('chunk #18 throws RangeError for size < 1', () => {
  assert.throws(() => chunk([1, 2], 0), RangeError);
});
