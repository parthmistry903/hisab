import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sample } from '../../scripts/sample.ts';
import { asideKey, bookOf, type Choice, goalSums, type Kind, type Kinds, msOf, outcomeOf, paydayOf, type Rec, safeToSpend, type Write, writesOf } from '../../src/money/index.ts';

const rec = <K extends Kind>(kind: K, key: string, data: Kinds[K]): Rec => ({ id: `${kind}:${key}`, kind, key, data, at: 1 }) as Rec;
const FEB = '2027-02-01';
/** 1 February in the middle of the day, so the salary of the sample is there. */
const all = sample(FEB, 'calm', 12);
const after = (records: readonly Rec[], writes: readonly Write[]): Rec[] => {
  const map = new Map(records.map((r) => [r.id, r]));
  for (const w of writes) {
    if (w.data) map.set(`${w.kind}:${w.key}`, rec(w.kind, w.key, w.data as never));
    else map.delete(`${w.kind}:${w.key}`);
  }
  return [...map.values()];
};
const start = (records: readonly Rec[], today: string, part: Partial<Choice> = {}): Rec[] => {
  const book = bookOf(records);
  const p = paydayOf(book, today);
  return after(records, writesOf(book, today, p, { ...p.start, ...part }, msOf(today)));
};

test('payday starts with the amounts of last month and with what is left', () => {
  const p = paydayOf(bookOf(all), FEB);
  assert.equal(p.parts.whole, 38_000_00);
  assert.deepEqual(p.start.aside, { laptop: 6_000_00, goa: 1_500_00 });
  assert.equal(p.start.keep, 5_000_00);
  assert.equal(p.start.live, 14_000_00, 'what he usually lives on, because more is left');
  assert.equal(p.open.length, 0);
  assert.ok(!p.done);
  const o = outcomeOf(bookOf(all), FEB, p, p.start);
  assert.equal(o.left, 38_000_00 - p.parts.bills - 7_500_00);
  assert.equal(o.perDay, 500_00);
});
test('the number on the screen is the number of Today afterwards', () => {
  const book = bookOf(all);
  const p = paydayOf(book, FEB);
  for (const live of [3_000_00, 9_100_00, 14_000_00, 90_000_00]) {
    const c = { ...p.start, live, aside: { laptop: 8_000_00, goa: 0 }, keep: 20_000_00 };
    const today = safeToSpend(bookOf(after(all, writesOf(book, FEB, p, c, msOf(FEB)))), FEB).today;
    assert.equal(outcomeOf(book, FEB, p, c).perDay, today, String(live));
  }
});
test('done twice it changes, it never doubles', () => {
  const once = start(all, FEB);
  const saved = goalSums(bookOf(once)).get('laptop') ?? 0;
  assert.equal(saved, (goalSums(bookOf(all)).get('laptop') ?? 0) + 6_000_00);
  const twice = start(once, FEB);
  assert.equal(goalSums(bookOf(twice)).get('laptop'), saved);
  assert.equal(twice.filter((r) => r.kind === 'entry').length, once.filter((r) => r.kind === 'entry').length);
  // Later in the month, with ₹1,000 set aside by hand in between
  const hand = [...twice, rec('entry', 'hand', { type: 'save', paise: 1_000_00, goal: 'laptop', day: '2027-02-05', time: 1, from: 'hand' })];
  const p = paydayOf(bookOf(hand), '2027-02-10');
  assert.ok(p.done);
  assert.equal(p.start.aside.laptop, 7_000_00);
  assert.equal(goalSums(bookOf(start(hand, '2027-02-10'))).get('laptop'), saved + 1_000_00, 'saved again without a change, nothing moves');
  const less = start(hand, '2027-02-10', { aside: { laptop: 3_000_00, goa: 0 } });
  assert.equal(goalSums(bookOf(less)).get('laptop'), saved - 3_000_00);
  assert.equal(
    less.some((r) => r.key === asideKey(p.period, 'goa')),
    false,
    'nothing for Goa, so its entry is gone',
  );
  assert.equal((less.find((r) => r.key === asideKey(p.period, 'laptop'))?.data as Kinds['entry'] | undefined)?.day, FEB, 'it keeps its day');
});
const base = (payday: number, ...more: Rec[]): Rec[] => [
  rec('settings', 'me', { payday }),
  rec('acc', 'bank', { name: 'Bank', type: 'bank', start: 8_000_00, since: '2026-12-01', order: 1 }),
  ...more,
];
const income = (key: string, day: string, paise: number): Rec => rec('entry', key, { type: 'in', paise, day, time: msOf(day), cat: 'salary', acc: 'bank', from: 'hand' });
const salary = rec('bill', 'pay', { name: 'Salary', paise: 30_000_00, kind: 'in', cat: 'salary', acc: 'bank', every: { n: 1, unit: 'month' }, first: '2027-01-31' });

test('two incomes, none, and one that did not come yet', () => {
  const two = paydayOf(bookOf(base(5, income('a', '2027-01-05', 20_000_00), income('b', '2027-01-20', 4_000_00))), '2027-01-21');
  assert.equal(two.parts.whole, 24_000_00);
  assert.equal(two.start.live, 24_000_00);
  const none = paydayOf(bookOf(base(1)), '2027-01-01');
  assert.deepEqual([none.parts.from, none.parts.whole, none.start.live], ['had', 8_000_00, 8_000_00]);
  const book = bookOf(base(31, salary));
  const open = paydayOf(book, '2027-01-31');
  assert.equal(open.period.from, '2027-01-31');
  assert.equal(open.open.length, 1);
  assert.equal(open.parts.whole, 30_000_00);
  // 28 days until the last of February, and the ₹30,000 count although they are not there
  assert.equal(outcomeOf(book, '2027-01-31', open, open.start).perDay, Math.floor(30_000 / 28) * 100);
});
test('more than came in is possible, and it is said', () => {
  const book = bookOf(base(1, income('a', '2027-01-01', 10_000_00)));
  const p = paydayOf(book, '2027-01-01');
  const o = outcomeOf(book, '2027-01-01', p, { ...p.start, live: 12_500_00 });
  assert.equal(o.rest, -2_500_00);
});
test('the first month of a goal follows the day he chose', () => {
  const goal = rec('goal', 'g', { name: 'Phone', icon: 'phone', paise: 12_000_00, by: '2027-03-26', order: 1 });
  const p = paydayOf(bookOf(base(1, goal, income('a', '2027-01-01', 30_000_00))), '2027-01-01');
  // 12 weeks, ₹1,000 each, 31 days
  assert.equal(p.start.aside.g, 4_500_00);
});
