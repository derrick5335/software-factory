import test from 'node:test';
import assert from 'node:assert/strict';
import { ordinal } from '../src/ordinal.mjs';

test('ordinal #11: ordinal(1) returns "1st" (n % 10 === 1 branch)', () => {
  assert.equal(ordinal(1), '1st');
});

test('ordinal #11: ordinal(22) returns "22nd" (n % 10 === 2 branch)', () => {
  assert.equal(ordinal(22), '22nd');
});

test('ordinal #11: ordinal(3) returns "3rd" (n % 10 === 3 branch)', () => {
  assert.equal(ordinal(3), '3rd');
});

test('ordinal #11: ordinal(4) returns "4th" (n % 10 default branch)', () => {
  assert.equal(ordinal(4), '4th');
});

test('ordinal #11: ordinal(11) returns "11th" (n % 100 === 11 exception)', () => {
  assert.equal(ordinal(11), '11th');
});

test('ordinal #11: ordinal(112) returns "112th" (n % 100 === 12 exception overrides n % 10 === 2)', () => {
  assert.equal(ordinal(112), '112th');
});

test('ordinal #11: ordinal(113) returns "113th" (n % 100 === 13 exception overrides n % 10 === 3)', () => {
  assert.equal(ordinal(113), '113th');
});

test('ordinal #11: ordinal(111) returns "111th" (n % 100 === 11 exception overrides n % 10 === 1)', () => {
  assert.equal(ordinal(111), '111th');
});
