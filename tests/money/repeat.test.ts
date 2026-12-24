import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  type Bill,
  billGroups,
  bookOf,
  everyWords,
  goalWay,
  type Kind,
  type Kinds,
  loose,
  msOf,
  nextDues,
  periodOf,
  type Rec,
  remindWords,
  safeToSpend,
  timesLeft,
} from '../../src/money/index.ts';

const TODAY = '2027-01-19';
const rec = <K extends Kind>(kind: K, key: string, data: Kinds[K]): Rec => ({ id: `${kind}:${key}`, kind, key, data, at: 1 }) as Rec;
const bill = (more: Partial<Bill> = {}): Bill => ({
  name: 'x',
  paise: 100_00,
  kind: 'bill',
  cat: 'bills',
  acc: 'bank',
  every: { n: 1, unit: 'month' },
  first: '2027-01-31',
  ...more,
});
const base = (start: number): Rec[] => [rec('settings', 'me', { payday: 1 }), rec('acc', 'bank', { name: 'Bank', type: 'bank', start, since: '2026-06-01', order: 1 })];
const save = (n: number, day: string, paise: number): Rec => rec('entry', `s${n}`, { type: 'save', paise, day, time: msOf(day), goal: 'g', from: 'hand' });

test('the days shown for each kind of bill', () => {
  assert.deepEqual(nextDues(bill(), '2027-01-20'), ['2027-01-31', '2027-02-28', '2027-03-31']);
  assert.deepEqual(nextDues(bill({ first: '2027-01-04', every: { n: 2, unit: 'week' } }), TODAY), ['2027-02-01', '2027-02-15', '2027-03-01']);
  assert.deepEqual(nextDues(bill({ first: '2024-02-29', every: { n: 1, unit: 'year' } }), TODAY), ['2027-02-28', '2028-02-29', '2029-02-28']);
  const emi = bill({ first: '2026-10-10', until: '2027-03-10' });
  assert.deepEqual(nextDues(emi, TODAY), ['2027-02-10', '2027-03-10']);
  assert.equal(timesLeft(emi, TODAY), 2);
});
test('words for how often and when to remind', () => {
  assert.deepEqual([everyWords({ n: 1, unit: 'month' }), everyWords({ n: 3, unit: 'week' })], ['Every month', 'Every 3 weeks']);
  assert.deepEqual([undefined, 0, 1, 7].map(remindWords), ['None', 'On the day', '1 day before', '7 days before']);
});
test('bills in their groups, each one in the right place', () => {
  const book = bookOf([
    ...base(9_000_00),
    rec('bill', 'late', bill({ first: '2027-01-15' })),
    rec('bill', 'soon', bill({ first: '2027-01-24' })),
    rec('bill', 'paid', bill({ first: '2027-01-10' })),
    rec('entry', 'p', { type: 'out', paise: 100_00, day: '2027-01-11', time: 1, bill: 'paid', due: '2027-01-10', cat: 'bills', acc: 'bank', from: 'bill' }),
    rec('bill', 'skipped', bill({ first: '2027-01-20', skipped: ['2027-01-20'] })),
    rec('bill', 'pay', bill({ first: '2027-01-18', kind: 'in', cat: 'salary' })),
    rec('bill', 'ended', bill({ first: '2027-01-20', ended: true })),
    rec('bill', 'emi', bill({ first: '2026-01-02', until: '2026-12-02' })),
  ]);
  const g = billGroups(book, periodOf(TODAY, 1), TODAY);
  const keys = (l: { bill: { key: string }; day: string }[]) => l.map((d) => `${d.bill.key} ${d.day}`);
  assert.deepEqual(keys(g.late), ['late 2027-01-15']);
  assert.deepEqual(keys(g.month), ['soon 2027-01-24']);
  assert.deepEqual(keys(g.later), ['paid 2027-02-10', 'skipped 2027-02-20']);
  assert.deepEqual(keys(g.come), ['pay 2027-01-18']);
  assert.deepEqual(g.over.map((b) => b.key).toSorted(), ['emi', 'ended']);
  assert.equal(g.year, 4 * 12 * 100_00);
});
test('a goal: what is free for it, how fast it goes, and an honest day', () => {
  const goal = rec('goal', 'g', { name: 'Phone', icon: 'phone', paise: 12_000_00, by: '2027-03-01', order: 1 });
  const all = [...base(10_000_00), goal, save(1, '2026-10-20', 1_000_00), save(2, '2026-11-20', 2_000_00), save(3, '2026-12-20', 2_000_00), save(4, '2027-01-10', 2_000_00)];
  const book = bookOf(all);
  const g = book.goals[0];
  assert.ok(g);
  assert.equal(loose(book, TODAY), 3_000_00);
  // 6,000 in twelve weeks is 500 a week, 5,000 are missing, so ten weeks
  assert.deepEqual(goalWay(book, g, TODAY), { pace: 500_00, ready: '2027-03-30', late: true });
  assert.deepEqual(goalWay(bookOf([...base(0), goal]), g, TODAY), { pace: 0, late: false });
  assert.equal(goalWay(bookOf([...all, save(5, TODAY, 5_000_00)]), g, TODAY).pace, 0, 'reached');
  const big = bookOf([...base(9_000_00), goal, save(1, '2027-01-18', 2_000_00)]);
  assert.equal(goalWay(big, g, TODAY).pace, 500_00, 'one start is spread over four weeks');
});
test('setting ₹1,000 aside takes exactly ₹1,000 from the free money', () => {
  const goal = rec('goal', 'g', { name: 'Phone', icon: 'phone', paise: 12_000_00, order: 1 });
  const free = (...more: Rec[]): number => safeToSpend(bookOf([...base(10_000_00), goal, ...more]), TODAY).free;
  assert.equal(free() - free(save(1, TODAY, 1_000_00)), 1_000_00);
  assert.equal(free(), free(save(1, TODAY, 1_000_00), save(2, TODAY, -1_000_00)));
});
