import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  balances,
  bookOf,
  debts,
  duesOf,
  endsOn,
  goalSums,
  type Kind,
  type Kinds,
  limits,
  msOf,
  openDues,
  payday,
  periodOf,
  perWeek,
  type Rec,
  safeToSpend,
  shiftPeriod,
  splitEqually,
  yearly,
} from '../../src/money/index.ts';

let n = 0;
const rec = <K extends Kind>(kind: K, key: string, data: Kinds[K]): Rec => ({ id: `${kind}:${key}`, kind, key, data, at: 1 }) as Rec;
const out = (day: string, paise: number, more: Partial<Kinds['entry']> = {}): Rec =>
  rec('entry', `e${n++}`, { type: 'out', paise, day, time: msOf(day), acc: 'bank', cat: 'food', from: 'hand', ...more });
const base = (start = 3_000_00): Rec[] => [rec('settings', 'me', { payday: 1 }), rec('acc', 'bank', { name: 'Bank', type: 'bank', start, since: '2027-01-01', order: 1 })];

test('the first example: ₹3,000 left, ₹600 bills, 12 days make ₹200 a day', () => {
  const bill = rec('bill', 'wifi', { name: 'Wi-Fi', paise: 600_00, kind: 'bill', cat: 'bills', acc: 'bank', every: { n: 1, unit: 'month' }, first: '2027-01-28' });
  const s = safeToSpend(bookOf([...base(), bill]), '2027-01-20');
  assert.equal(s.daysLeft, 12);
  assert.equal(s.now, 200_00);
});
test('every rupee spent today lowers the number of today by a rupee', () => {
  const s = safeToSpend(bookOf([...base(2_400_00), out('2027-01-20', 50_00)]), '2027-01-20');
  assert.equal(s.today, 200_00);
  assert.equal(s.now, 150_00);
  const over = safeToSpend(bookOf([...base(2_400_00), out('2027-01-20', 260_00)]), '2027-01-20');
  assert.equal(over.now, -60_00);
  assert.equal(over.tomorrow, 194_00);
});
test('paying a bill changes nothing, because it was already taken off', () => {
  const bill = rec('bill', 'rent', { name: 'Rent', paise: 1_000_00, kind: 'bill', cat: 'home', acc: 'bank', every: { n: 1, unit: 'month' }, first: '2027-01-20' });
  const before = safeToSpend(bookOf([...base(), bill]), '2027-01-20');
  const after = safeToSpend(bookOf([...base(), bill, out('2027-01-20', 1_000_00, { bill: 'rent', due: '2027-01-20' })]), '2027-01-20');
  assert.equal(before.now, after.now);
  assert.equal(after.bills.length, 0);
});
test('a big thing is spread over the days that are left', () => {
  const s = safeToSpend(bookOf([...base(2_400_00), out('2027-01-20', 1_200_00, { spread: true })]), '2027-01-20');
  assert.equal(s.now, 100_00);
  assert.equal(s.spentToday, 0);
});
test('savings, goals and "do not touch" are never free', () => {
  const book = bookOf([
    ...base(10_000_00),
    rec('settings', 'me', { payday: 1, keep: 1_000_00 }),
    rec('acc', 'fd', { name: 'FD', type: 'save', start: 90_000_00, since: '2027-01-01', order: 2 }),
    rec('goal', 'g', { name: 'Phone', icon: 'x', paise: 20_000_00, order: 1 }),
    rec('entry', 'g1', { type: 'save', paise: 3_000_00, goal: 'g', day: '2027-01-02', time: 1, from: 'hand' }),
  ]);
  assert.equal(safeToSpend(book, '2027-01-31').free, 6_000_00);
  assert.equal(goalSums(book).get('g'), 3_000_00);
});
test('his own limit wins when it is lower', () => {
  const s = safeToSpend(bookOf([...base(50_000_00), rec('settings', 'me', { payday: 1, limit: 6_200_00 }), out('2027-01-10', 200_00)]), '2027-01-12');
  assert.equal(s.by, 'limit');
  assert.equal(s.now, 300_00);
});
test('the mood follows the month', () => {
  const with_ = (spent: number) => safeToSpend(bookOf([...base(9_300_00), out('2027-01-15', spent)]), '2027-01-20').mood;
  assert.equal(with_(5_000_00), 'calm');
  assert.equal(with_(6_900_00), 'careful');
  assert.equal(with_(8_600_00), 'over');
  assert.equal(with_(9_900_00), 'over');
});
test('it says when the money ends, but not from too few days', () => {
  const daily = Array.from({ length: 10 }, (_, i) => out(`2027-01-${String(i + 1).padStart(2, '0')}`, 200_00));
  assert.equal(endsOn(bookOf([...base(3_000_00), ...daily]), '2027-01-10'), '2027-01-15');
  assert.equal(endsOn(bookOf([...base(30_000_00), ...daily]), '2027-01-10'), null);
  assert.equal(endsOn(bookOf([...base(3_000_00), ...daily.slice(0, 3)]), '2027-01-03'), null);
});
test('friends: shares, paid by a friend, paid back', () => {
  const book = bookOf([
    ...base(5_000_00),
    ...['ravi', 'dev'].map((k) => rec('person', k, { name: k })),
    out('2027-01-05', 800_00, { shares: { ravi: 200_00, dev: 200_00 } }),
    out('2027-01-06', 150_00, { paidBy: 'dev', acc: undefined }),
    rec('entry', 'x', { type: 'got', paise: 200_00, person: 'ravi', acc: 'bank', day: '2027-01-07', time: 1, from: 'hand' }),
  ]);
  assert.deepEqual(
    [...debts(book)],
    [
      ['dev', 50_00],
      ['ravi', 0],
    ],
  );
  assert.equal(balances(book).get('bank'), 4_400_00);
  assert.deepEqual(splitEqually(100_00, 3), [34_00, 33_00, 33_00]);
  assert.equal(
    splitEqually(100_01, 3).reduce((a, b) => a + b),
    100_01,
  );
});
test('moves do not change the total, and entries before an account existed do not count', () => {
  const book = bookOf([
    ...base(1_000_00),
    rec('acc', 'cash', { name: 'Cash', type: 'cash', start: 0, since: '2027-01-01', order: 2 }),
    rec('entry', 'm', { type: 'move', paise: 400_00, acc: 'bank', to: 'cash', day: '2027-01-03', time: 1, from: 'hand' }),
    out('2026-12-20', 500_00),
  ]);
  assert.deepEqual([...balances(book).values()], [600_00, 400_00]);
});
test('his month starts on his payday, also in short months', () => {
  assert.deepEqual(periodOf('2027-01-28', 1), { from: '2027-01-01', to: '2027-01-31', days: 31 });
  assert.deepEqual(periodOf('2027-01-03', 5), { from: '2026-12-05', to: '2027-01-04', days: 31 });
  assert.deepEqual(periodOf('2027-02-28', 31), { from: '2027-02-28', to: '2027-03-30', days: 31 });
  assert.deepEqual(periodOf('2027-02-27', 31), { from: '2027-01-31', to: '2027-02-27', days: 28 });
  assert.equal(shiftPeriod(periodOf('2027-03-31', 31), -1, 31).from, '2027-02-28');
  // Every day of four years belongs to exactly one month, for every payday
  for (let p = 1; p <= 31; p++) {
    let at = periodOf('2026-01-15', p);
    for (let i = 0; i < 48; i++) {
      const next = shiftPeriod(at, 1, p);
      assert.equal(new Date(Date.parse(at.to) + 86_400_000).toISOString().slice(0, 10), next.from);
      at = next;
    }
  }
});
test('dues: end of month, skipped, ended, late', () => {
  const b = { name: 'x', paise: 100, kind: 'bill', cat: 'bills', acc: 'bank', every: { n: 1, unit: 'month' }, first: '2027-01-31' } as const;
  assert.deepEqual(duesOf(b, '2027-01-01', '2027-04-30'), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
  assert.deepEqual(duesOf({ ...b, until: '2027-03-01' }, '2027-01-01', '2027-04-30'), ['2027-01-31', '2027-02-28']);
  const book = bookOf([...base(), rec('bill', 'b', { ...b, first: '2027-01-15', skipped: ['2027-02-15'] })]);
  assert.deepEqual(
    openDues(book, '2027-01-18', '2027-03-20').map((d) => d.day),
    ['2027-01-15', '2027-03-15'],
  );
  assert.equal(yearly({ ...b, paise: 149_00 }), 1_788_00);
});
test('limits warn at 80 percent', () => {
  const book = bookOf([...base(), rec('cat', 'food', { name: 'Food', icon: 'x', hue: 'coral', order: 1, for: 'out', limit: 1_000_00 }), out('2027-01-05', 800_00)]);
  assert.equal(limits(book, periodOf('2027-01-05', 1))[0]?.state, 'near');
});
test('payday and goals', () => {
  const book = bookOf([...base(0), rec('entry', 's', { type: 'in', paise: 31_000_00, acc: 'bank', cat: 'salary', day: '2027-01-01', time: 1, from: 'hand' })]);
  assert.deepEqual([payday(book, '2027-01-01').got, payday(book, '2027-01-01').perDay], [31_000_00, 1_000_00]);
  assert.equal(perWeek(6_000_00, '2027-01-01', '2027-03-26'), 500_00);
});
