import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sample } from '../../scripts/sample.ts';
import {
  bookOf,
  type Kind,
  type Kinds,
  monthLine,
  monthParts,
  msOf,
  numberLabel,
  paydayLine,
  periodOf,
  type Rec,
  safeToSpend,
  usualFor,
  wantsPlan,
} from '../../src/money/index.ts';

let n = 0;
const rec = <K extends Kind>(kind: K, key: string, data: Kinds[K]): Rec => ({ id: `${kind}:${key}`, kind, key, data, at: 1 }) as Rec;
const out = (day: string, paise: number): Rec => rec('entry', `e${n++}`, { type: 'out', paise, day, time: msOf(day), acc: 'bank', cat: 'food', from: 'hand' });
const base = (start: number, more: Partial<Kinds['settings']> = {}): Rec[] => [
  rec('settings', 'me', { payday: 1, ...more }),
  rec('acc', 'bank', { name: 'Bank', type: 'bank', start, since: '2027-01-01', order: 1 }),
];
const line = (day: string, ...recs: Rec[]): string => monthLine(bookOf(recs), day);

test('one sentence under the number, the most important one first', () => {
  const daily = Array.from({ length: 10 }, (_, i) => out(`2027-01-${String(i + 1).padStart(2, '0')}`, 200_00));
  assert.equal(line('2027-01-19', ...base(1_000_00), out('2027-01-18', 3_848_00)), 'The month is ₹2,848 short.');
  assert.equal(line('2027-01-19', ...base(1_000_00), out('2027-01-18', 1_000_00)), 'Nothing is left for 13 days.');
  assert.equal(line('2027-01-31', ...base(0)), 'Last day. Nothing is left.');
  assert.equal(line('2027-01-10', ...base(3_000_00), ...daily), 'At this speed it ends on 15 January.');
  assert.equal(line('2027-01-10', ...base(2_100_00), ...daily), 'At this speed it ends today.');
  assert.equal(line('2027-01-31', ...base(310_00)), 'Last day. ₹310 is still free.');
  assert.equal(line('2027-01-19', ...base(5_562_00)), '₹5,562 for 13 days. Tomorrow ₹463.');
  assert.equal(line('2027-01-30', ...base(400_00)), '₹400 for 2 days. Tomorrow ₹400.');
});
test('the words around the number', () => {
  const at = (day: string, ...recs: Rec[]) => safeToSpend(bookOf([...base(3_100_00), ...recs]), day);
  assert.equal(numberLabel(at('2027-01-01')), 'Safe to spend today');
  assert.equal(numberLabel(at('2027-01-01', out('2027-01-01', 500_00))), 'Over for today');
  assert.equal(paydayLine(at('2027-01-01')), 'Payday today');
  assert.equal(paydayLine(at('2027-01-02')), 'Payday in 30 days');
  assert.equal(paydayLine(at('2027-01-31')), 'Payday tomorrow');
  assert.equal(paydayLine(at('2027-02-28')), 'Payday tomorrow');
});
test('he is asked to plan when a month is new or his money came, and only until he did', () => {
  const ask = (day: string, ...recs: Rec[]) => wantsPlan(bookOf(recs), day);
  const old = base(9_000_00, { startedAt: msOf('2026-11-02') });
  const salary = rec('entry', 's', { type: 'in', paise: 38_000_00, day: '2027-01-20', time: msOf('2027-01-20'), acc: 'bank', cat: 'salary', from: 'hand' });
  assert.ok(ask('2027-01-01', ...old));
  assert.ok(ask('2027-01-07', ...old));
  assert.ok(!ask('2027-01-08', ...old));
  assert.ok(!ask('2027-01-02', ...old, rec('plan', '2027-01-01', { got: 0, time: 1 })));
  assert.ok(ask('2027-01-21', ...old, salary), 'the salary came late');
  assert.ok(!ask('2027-01-24', ...old, salary));
  assert.ok(!ask('2027-01-03', ...base(9_000_00, { startedAt: msOf('2027-01-02') })), 'he answered it all in Start yesterday');
  assert.ok(!wantsPlan(bookOf(sample('2027-01-19')), '2027-01-19'));
  assert.ok(wantsPlan(bookOf(sample('2027-02-01')), '2027-02-01'));
});

test('one month in its parts, they always add up', () => {
  const book = bookOf(sample('2027-01-19'));
  const parts = monthParts(book, periodOf('2027-01-19', 1), '2027-01-19');
  assert.equal(parts.whole, 39_500_00);
  assert.equal(parts.aside, 10_500_00, 'two goals and the fixed deposit');
  assert.equal(parts.live, 14_000_00);
  assert.equal(parts.from, 'came');
  assert.equal(parts.bills + parts.aside + parts.live + parts.rest, parts.whole);
});
test('before the salary came, without any income, and with too much planned', () => {
  const jan = periodOf('2027-01-01', 1);
  const salary = rec('bill', 'salary', { name: 'Salary', paise: 30_000_00, kind: 'in', cat: 'salary', acc: 'bank', every: { n: 1, unit: 'month' }, first: '2027-01-03' });
  const before = monthParts(bookOf([...base(500_00), salary]), jan, '2027-01-01');
  assert.deepEqual([before.whole, before.from], [30_000_00, 'coming']);
  const had = monthParts(bookOf(base(8_000_00)), jan, '2027-01-10');
  assert.deepEqual(had, { whole: 8_000_00, from: 'had', bills: 0, aside: 0, live: 8_000_00, rest: 0 });
  const much = monthParts(bookOf([...base(500_00, { limit: 33_983_00 }), salary]), jan, '2027-01-01');
  assert.equal(much.rest, -3_983_00);
});
test('what he usually spends comes from finished months only', () => {
  const book = bookOf([...base(0), out('2026-11-01', 10_00), out('2026-11-20', 1_990_00), out('2026-12-20', 3_100_00), out('2027-01-05', 99_000_00)]);
  const jan = periodOf('2027-01-19', 1);
  assert.equal(usualFor(book, 'food', jan, 1), 2_550_00);
  assert.equal(usualFor(book, 'fun', jan, 1), 0);
  assert.equal(usualFor(bookOf([...base(0), out('2027-01-05', 100_00)]), 'food', jan, 1), null);
});
