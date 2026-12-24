import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Answers, beginWith, bookFrom, nextOn, safeToSpend, suggestLive } from '../../src/money/index.ts';

const DAY = '2027-01-19';
const NOW = Date.parse('2027-01-19T10:00:00+05:30');
const answers = (more: Partial<Answers> = {}): Answers => ({ payday: 1, bank: 24_000_00, cash: 500_00, bills: [], ...more });
const first = (a: Answers, day = DAY) => safeToSpend(bookFrom(beginWith(a, day, NOW)), day);

test('the next time a day comes', () => {
  assert.equal(nextOn(24, DAY), '2027-01-24');
  assert.equal(nextOn(19, DAY), DAY, 'today is not over yet');
  assert.equal(nextOn(5, DAY), '2027-02-05');
  assert.equal(nextOn(31, '2027-02-10'), '2027-02-28');
  assert.equal(nextOn(31, '2027-01-31'), '2027-01-31');
  assert.equal(nextOn(30, '2027-01-31'), '2027-02-28');
  assert.equal(nextOn(1, '2026-12-24'), '2027-01-01');
});
test('the suggestion is sensible for little and for much', () => {
  assert.equal(suggestLive(2_000_00), 2_000_00);
  assert.equal(suggestLive(2_050_00), 2_000_00);
  assert.equal(suggestLive(9_100_00), 9_000_00);
  assert.equal(suggestLive(80_000_00), 27_500_00);
  assert.equal(suggestLive(0), 0);
  assert.equal(suggestLive(-500_00), 0);
  for (let p = 0; p < 2_00_000_00; p += 777_00) assert.ok(suggestLive(p) <= p && suggestLive(p + 1_000_00) >= suggestLive(p));
});
test('the first number: what is there, without the bills that still come', () => {
  assert.equal(first(answers()).now, 1_884_00, '₹24,500 for 13 days');
  const rent = { key: 'rent', name: 'Rent', paise: 9_500_00, on: 25 };
  assert.equal(first(answers({ bills: [rent] })).free, 15_000_00);
  assert.equal(first(answers({ bills: [{ ...rent, on: 5 }] })).free, 24_500_00, 'the rent of this month is paid');
  assert.equal(first(answers({ keep: 10_000_00 })).free, 14_500_00);
});
test('with an amount to live on, a part of a month gets a part of it', () => {
  const s = first(answers({ live: 9_300_00 }));
  assert.equal(s.now, 300_00, '₹9,300 for 31 days');
  assert.equal(s.by, 'limit');
  const whole = first(answers({ live: 9_300_00, payday: 19 }));
  assert.equal(whole.period.from, DAY);
  assert.equal(whole.now, 300_00);
  assert.ok(!beginWith(answers({ live: 9_300_00, payday: 19 }), DAY, NOW).some(([kind]) => kind === 'plan'));
});
test('the records are complete, and nothing at all is an answer too', () => {
  const lines = beginWith(answers({ bank: 0, cash: 0, bills: [{ key: 'subs', name: 'Subscriptions', paise: 318_00, on: 12 }] }), DAY, NOW);
  const book = bookFrom(lines);
  assert.deepEqual(book.settings, { payday: 1, acc: 'bank', startedAt: NOW });
  assert.deepEqual([...book.accs.keys()], ['bank', 'cash']);
  assert.equal(book.accs.get('bank')?.since, DAY);
  assert.deepEqual(book.bills[0], { key: 'subs', name: 'Subscriptions', paise: 318_00, kind: 'sub', cat: 'fun', acc: 'bank', every: { n: 1, unit: 'month' }, first: '2027-02-12' });
  assert.equal(first(answers({ bank: 0, cash: 0 })).now, 0);
});
