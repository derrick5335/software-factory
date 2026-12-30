import test from 'node:test';
import assert from 'node:assert/strict';
import { toposort } from '../src/toposort.mjs';

test('toposort #17: orders dependencies before dependents', () => {
	assert.deepEqual(toposort({ a: ['b'], b: [] }), ['b', 'a']);
});

test('toposort #17: includes tasks that only appear as dependencies', () => {
	assert.deepEqual(toposort({ a: ['x'] }), ['x', 'a']);
});

test('toposort #17: returns empty array for empty graph', () => {
	assert.deepEqual(toposort({}), []);
});

test('toposort #17: handles diamond dependencies', () => {
	assert.deepEqual(toposort({ d: ['b', 'c'], b: ['a'], c: ['a'], a: [] }), [
		'a',
		'b',
		'c',
		'd',
	]);
});

test('toposort #17: throws on cycle', () => {
	assert.throws(() => toposort({ a: ['b'], b: ['a'] }), /cycle/);
});
