import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bookOf, type Entry, fitsBill, isBig, type Kind, type Kinds, monthName, msOf, type Rec, safeToSpend, safeWith } from '../../src/money/index.ts';

const DAY = '2027-01-20';
const rec = <K extends Kind>(kind: K, key: string, data: Kinds[K]): Rec => ({ id: `${kind}:${key}`, kind, key, data, at: 1 }) as Rec;
const spend = (paise: number, more: Partial<Entry> = {}): Entry => ({ type: 'out', paise, day: DAY, time: msOf(DAY), acc: 'bank', cat: 'food', from: 'hand', ...more });
const wifi = { name: 'Wi-Fi', paise: 589_00, kind: 'bill', cat: 'bills', acc: 'bank', every: { n: 1, unit: 'month' }, first: '2027-01-24' } as const;
const music = { name: 'Music', paise: 119_00, kind: 'sub', cat: 'fun', acc: 'bank', every: { n: 1, unit: 'month' }, first: '2027-01-30' } as const;
const book = bookOf([
  rec('settings', 'me', { payday: 1 }),
  rec('acc', 'bank', { name: 'Bank', type: 'bank', start: 3_108_00, since: '2027-01-01', order: 1 }),
  rec('bill', 'wifi', wifi),
  rec('bill', 'music', music),
]);

test('what an amount would leave, before it is saved', () => {
  const before = safeToSpend(book, DAY);
  assert.equal(before.now, 200_00);
  assert.equal(safeWith(book, DAY, spend(120_00)).now, 80_00);
  assert.equal(safeWith(book, DAY, spend(280_00)).now, -80_00);
  assert.equal(safeWith(book, DAY, spend(1_200_00, { shares: { ravi: 1_100_00 } })).now, 8_00, 'his share today, and the rest is not in the bank until it comes back');
  assert.equal(safeWith(book, DAY, spend(1_200_00, { spread: true })).now, 100_00);
  assert.equal(safeWith(book, DAY, spend(589_00, { bill: 'wifi', due: '2027-01-24' })).now, before.now, 'a bill was already taken off');
  assert.equal(book.entries.length, 0);
});
test('big is more than three even days', () => {
  const safe = safeToSpend(book, DAY);
  assert.equal(isBig(3 * safe.even, safe), false);
  assert.equal(isBig(3 * safe.even + 1, safe), true);
  assert.equal(isBig(400_00, { ...safe, even: 0 }), false);
});
test('an amount that fits an open bill', () => {
  assert.equal(fitsBill(book, DAY, 589_00)?.bill.key, 'wifi');
  assert.equal(fitsBill(book, DAY, 600_00, 'bills')?.day, '2027-01-24', 'up to 5% away');
  assert.equal(fitsBill(book, DAY, 600_00, 'food'), undefined);
  assert.equal(fitsBill(book, DAY, 640_00, 'bills'), undefined);
  assert.equal(fitsBill(book, DAY, 119_00), undefined, 'due in ten days, and lunch can cost that');
  assert.equal(fitsBill(book, DAY, 120_00, 'fun')?.bill.key, 'music', 'but not when it is for Fun');
  const paid = bookOf([...[rec('settings', 'me', { payday: 1 }), rec('bill', 'wifi', wifi)], rec('entry', 'x', spend(589_00, { bill: 'wifi', due: '2027-01-24' }))]);
  assert.equal(fitsBill(paid, DAY, 589_00), undefined);
});
test('months in words', () => {
  assert.equal(monthName('2027-01-01', DAY), 'January');
  assert.equal(monthName('2026-12-01', DAY), 'December 2026');
});
