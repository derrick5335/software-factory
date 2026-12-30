import { test } from 'node:test';
import assert from 'node:assert/strict';
import { zip } from '../src/zip.mjs';

test('zip #18 pairs elements at each index', () => {
  assert.deepEqual(zip([1, 2], ['a', 'b']), [[1, 'a'], [2, 'b']]);
});

test('zip #18 truncates to the shortest input array', () => {
  assert.deepEqual(zip([1, 2, 3], ['a', 'b']), [[1, 'a'], [2, 'b']]);
});

test('zip #18 returns [] when called with no arguments', () => {
  assert.deepEqual(zip(), []);
});

test('zip #18 returns [] when any input is empty', () => {
  assert.deepEqual(zip([1, 2], []), []);
  assert.deepEqual(zip([]), []);
});

test('zip #18 does not mutate input arrays', () => {
  const a = [1, 2, 3];
  const b = ['a', 'b'];
  const copyA = [...a];
  const copyB = [...b];
  zip(a, b);
  assert.deepEqual(a, copyA);
  assert.deepEqual(b, copyB);
});

test('zip #18 works with three arrays', () => {
  assert.deepEqual(zip([1, 2], ['a', 'b'], [true, false]), [
    [1, 'a', true],
    [2, 'b', false],
  ]);
});
