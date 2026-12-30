import test from 'node:test';
import assert from 'node:assert/strict';
import { slugify } from '../src/slug.mjs';

test('slugify #11: lowercases and replaces non-alphanumerics with a single dash', () => {
	assert.equal(slugify('Hello, World!'), 'hello-world');
});

test('slugify #11: collapses runs of whitespace into one dash', () => {
	assert.equal(slugify('Foo  Bar'), 'foo-bar');
});

test('slugify #11: replaces underscore and dot runs with a single dash', () => {
	assert.equal(slugify('a_b.c'), 'a-b-c');
});

test('slugify #11: trims leading and trailing dashes', () => {
	assert.equal(slugify('--Hi--'), 'hi');
});
