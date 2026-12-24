import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sample } from '../../scripts/sample.ts';
import { askWords, bookOf, find, foundWords, isFiltered } from '../../src/money/index.ts';

const DAY = '2027-01-19';
const book = bookOf(sample(DAY));

test('amounts are found the way he types them', () => {
  const all = find(book, { text: '1200' });
  assert.ok(all.length > 5);
  for (const text of ['1,200', '₹1,200', '₹1200', '1200.00']) assert.equal(find(book, { text }).length, all.length, text);
  assert.ok(all.every((e) => e.paise === 1_200_00));
  assert.equal(find(book, { text: 'chai 20' }).length, find(book, { text: 'Chai' }).length);
  assert.equal(find(book, { text: '12' }).length, 0, 'a part of an amount is not the amount');
});
test('names with signs, friends, and nothing', () => {
  assert.equal(find(book, { text: 'wi-fi' }).length, find(book, { text: 'Wi Fi' }).length);
  assert.ok(find(book, { text: 'meera' }).length === 2);
  assert.equal(find(book, { text: '  ' }).length, book.entries.length);
});
test('the pills', () => {
  const n = (kind: Parameters<typeof find>[1]['kind']) => find(book, kind ? { kind } : {}).length;
  assert.equal(n('spent') + n('got') + n('moved') + find(book, { types: ['gave', 'got'] }).length, book.entries.length);
  assert.ok(find(book, { kind: 'bills' }).every((e) => e.bill));
  assert.deepEqual(
    find(book, { kind: 'friends' }).map((e) => e.name ?? e.person),
    ['meera', 'Dinner with friends', 'Movie tickets'],
  );
});
test('a filter in words', () => {
  const words = (ask: Parameters<typeof find>[1]) => askWords(book, ask, DAY);
  assert.equal(words({ cats: ['food'], from: '2027-01-01', to: '2027-01-31' }), 'Food, January');
  assert.equal(words({ from: '2026-12-01', to: '2026-12-31' }), 'December 2026');
  assert.equal(words({ from: DAY, to: DAY }), 'Today');
  assert.equal(words({ from: '2027-01-16', to: '2027-01-16', cats: ['food', 'fun'] }), 'Food and Fun, Saturday 16 January');
  assert.equal(words({ cats: ['food', 'fun', 'home'], accs: ['cash'], from: '2027-01-09' }), '3 categories, Cash, since 9 Jan');
  assert.equal(words({ person: 'ravi' }), 'Ravi');
  assert.equal(isFiltered({ text: 'x', kind: 'got' }), false);
  assert.equal(isFiltered({ from: DAY }), true);
});
test('how many and how much', () => {
  assert.equal(foundWords([]), '0 entries');
  assert.equal(foundWords(find(book, { text: 'Dinner with friends' })), '1 entry, ₹300');
  assert.equal(foundWords(find(book, { text: 'Logo work' })), '1 entry, +₹1,500');
});
