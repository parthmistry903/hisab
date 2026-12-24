import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sample } from '../../scripts/sample.ts';
import {
  balances,
  bookOf,
  byCat,
  byMonth,
  checkDue,
  type Entry,
  type Kind,
  type Kinds,
  lastCheck,
  msOf,
  offBy,
  openSince,
  periodOf,
  type Rec,
  running,
  safeToSpend,
} from '../../src/money/index.ts';

const rec = <K extends Kind>(kind: K, key: string, data: Kinds[K]): Rec => ({ id: `${kind}:${key}`, kind, key, data, at: 1 }) as Rec;
const bank = rec('acc', 'bank', { name: 'Bank', type: 'bank', start: 1_000_00, since: '2027-01-01', order: 1 });
const cash = rec('acc', 'cash', { name: 'Cash', type: 'cash', start: 0, since: '2027-01-01', order: 2 });
const checked = (acc: string, day: string, clock = '12:00') => rec('check', `${day}:${acc}`, { real: 0, app: 0, time: msOf(day, clock) });
const due = (day: string, clock: string, recs: Rec[], later = {}) => checkDue(bookOf(recs), msOf(day, clock), later);

test('the bank wants a look on Sunday from 10:00, and once is enough for the week', () => {
  const book = [bank, checked('bank', '2027-01-10')];
  assert.equal(due('2027-01-17', '09:59', book), undefined);
  assert.equal(due('2027-01-17', '10:00', book), 'bank');
  assert.equal(due('2027-01-16', '20:00', book), undefined);
  assert.equal(due('2027-01-17', '18:00', [...book, checked('bank', '2027-01-17', '11:00')]), undefined);
  assert.equal(due('2027-01-17', '18:00', book, { bank: msOf('2027-01-17', '10:30') }), undefined, 'Not now');
  assert.equal(due('2027-01-18', '12:00', book), 'bank', 'he forgot Sunday, 8 days are over');
  assert.equal(due('2027-01-17', '11:00', [bank, checked('bank', '2027-01-15')]), undefined, 'he looked on Friday');
});
test('a new account is left alone at first, cash once a month', () => {
  assert.equal(due('2027-01-03', '11:00', [bank]), undefined);
  assert.equal(due('2027-01-10', '11:00', [bank, cash]), 'bank');
  const looked = [bank, cash, checked('bank', '2027-02-01')];
  assert.equal(due('2027-02-02', '11:00', looked), 'cash');
  assert.equal(due('2027-01-30', '11:00', [bank, cash, checked('bank', '2027-01-29')]), undefined);
  assert.equal(due('2027-02-20', '11:00', []), undefined);
});
test('what is missing, also for a card', () => {
  const card = rec('acc', 'card', { name: 'Card', type: 'card', start: -500_00, since: '2027-01-01', order: 3 });
  const book = bookOf([bank, card, checked('bank', '2027-01-10')]);
  assert.equal(offBy(book, 'bank', 858_00), -142_00);
  assert.equal(offBy(book, 'bank', 1_000_00), 0);
  assert.equal(offBy(book, 'card', 700_00), -200_00, '₹700 to pay instead of ₹500');
  assert.equal(openSince(book, 'bank'), '2027-01-10');
  assert.equal(openSince(book, 'card'), '2027-01-01');
  assert.equal(lastCheck(book, 'card'), undefined);
});
test('a repair makes the balance right and leaves charts and spending alone', () => {
  const [DAY, all] = ['2027-01-19', sample('2027-01-19')];
  const [book, p] = [bookOf(all), periodOf('2027-01-19', 1)];
  const fix = (type: 'out' | 'in', paise: number): Rec =>
    rec('entry', 'fix', { type, paise, day: DAY, time: msOf(DAY), cat: type === 'out' ? 'other' : 'extra', acc: 'bank', from: 'check' } satisfies Entry);
  for (const r of [fix('out', 142_00), fix('in', 90_00)]) {
    const after = bookOf([...all, r]);
    const e = r.data as Entry;
    assert.equal((balances(after).get('bank') ?? 0) - (balances(book).get('bank') ?? 0), e.type === 'out' ? -e.paise : e.paise);
    assert.deepEqual(byCat(after, p, DAY, 1), byCat(book, p, DAY, 1));
    assert.deepEqual(running(after, p, DAY, 1), running(book, p, DAY, 1));
    assert.deepEqual(byMonth(after, p, 1), byMonth(book, p, 1));
    assert.equal(safeToSpend(after, DAY).spentToday, safeToSpend(book, DAY).spentToday);
  }
});
