import test from 'node:test';
import assert from 'node:assert/strict';
import { uniq } from '../src/uniq.mjs';

test('uniq #18 removes duplicate values keeping first occurrences', () => {
  assert.deepEqual(uniq([1, 1, 2]), [1, 2]);
});

test('uniq #18 returns empty array for empty input', () => {
  assert.deepEqual(uniq([]), []);
});

test('uniq #18 dedupes strings', () => {
  assert.deepEqual(uniq(['a', 'a', 'b']), ['a', 'b']);
});

test('uniq #18 uses SameValueZero so NaN dedupes to one element', () => {
  assert.deepEqual(uniq([NaN, NaN]), [NaN]);
});

test('uniq #18 does not mutate the input array', () => {
  const array = [1, 1, 2];
  uniq(array);
  assert.deepEqual(array, [1, 1, 2]);
});
