import assert from 'node:assert/strict';
import { test } from 'node:test';
import './idb.ts';

const { agoWords, savedWords } = await import('../../src/data/saved.ts');
const MIN = 60_000;
test('when it was saved, in words', () => {
  assert.deepEqual([10_000, MIN, 5 * MIN, 61 * MIN, 5 * 60 * MIN, 30 * 60 * MIN, 72 * 60 * MIN].map(agoWords), [
    'just now',
    'a minute ago',
    '5 minutes ago',
    'an hour ago',
    '5 hours ago',
    'yesterday',
    '3 days ago',
  ]);
});
test('where his data is, and why not', () => {
  assert.deepEqual(savedWords('saved', 0, 0, 2 * MIN), ['Saved online', '2 minutes ago']);
  assert.deepEqual(savedWords('saved', 0, undefined, 1), ['Saved online', 'Everything is there.']);
  assert.deepEqual(savedWords('saved', 2, 0, 1), ['Saving online', 'One moment.']);
  assert.deepEqual(savedWords('offline', 1, 0, 1), ['No internet', '1 change waits on this phone. It goes on by itself.']);
  assert.deepEqual(savedWords('offline', 0, 0, 1), ['No internet', 'Nothing waits. It goes on by itself.']);
  assert.deepEqual(savedWords('login', 3, 0, 1), ['Not saved online', '3 changes wait on this phone. Log in again to go on.']);
});
