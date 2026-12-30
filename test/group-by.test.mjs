import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupBy } from '../src/group-by.mjs';

test('#18 groups numbers by parity', () => {
  assert.deepEqual(
    groupBy([1, 2, 3], n => (n % 2 ? 'odd' : 'even')),
    { odd: [1, 3], even: [2] },
  );
});

test('#18 returns empty object for empty array', () => {
  assert.deepEqual(groupBy([], () => 'x'), {});
});

test('#18 groups strings by length', () => {
  assert.deepEqual(groupBy(['a', 'bb', 'cc'], s => s.length), {
    1: ['a'],
    2: ['bb', 'cc'],
  });
});

test('#18 does not mutate the input array', () => {
  const input = [1, 2, 3];
  const copy = [...input];
  groupBy(input, n => (n % 2 ? 'odd' : 'even'));
  assert.deepEqual(input, copy);
});

test('#18 preserves original order within groups', () => {
  assert.deepEqual(groupBy([3, 1, 2], n => (n % 2 ? 'odd' : 'even')), {
    odd: [3, 1],
    even: [2],
  });
});

test('#18 callback receives item, index, and array', () => {
  const seen = [];
  groupBy(['a', 'b'], (item, index, array) => {
    seen.push([item, index, array]);
    return item;
  });
  assert.deepEqual(seen, [
    ['a', 0, ['a', 'b']],
    ['b', 1, ['a', 'b']],
  ]);
});

test('#18 avoids collisions with Object.prototype keys', () => {
  const result = groupBy([1, 2], x => (x === 1 ? 'constructor' : 'toString'));
  assert.deepEqual(result, { constructor: [1], toString: [2] });
  assert.equal(Object.getPrototypeOf(result), Object.prototype);
  assert.equal(result.slice, undefined);
});
