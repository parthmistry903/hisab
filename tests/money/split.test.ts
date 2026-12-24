import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sample } from '../../scripts/sample.ts';
import {
  betweenUs,
  bookOf,
  debts,
  type Entry,
  equalParts,
  historyWith,
  type Kind,
  type Kinds,
  msOf,
  type Rec,
  reminder,
  settledOn,
  settledWords,
  splitOf,
  splitUp,
} from '../../src/money/index.ts';

let n = 0;
const rec = <K extends Kind>(kind: K, key: string, data: Kinds[K]): Rec => ({ id: `${kind}:${key}`, kind, key, data, at: 1 }) as Rec;
const e = (day: string, paise: number, more: Partial<Entry>): Rec => rec('entry', `e${n++}`, { type: 'out', paise, day, time: msOf(day), acc: 'bank', from: 'hand', ...more });
const ravi = rec('person', 'ravi', { name: 'Ravi' });

test('₹100.01 for three: the parts always add up', () => {
  const parts = [...equalParts(100_01, ['a', 'b']).values()];
  assert.deepEqual(parts, [33_34, 33_34, 33_33]);
  for (const paise of [1, 7, 99, 100, 101, 12_345, 100_000, 1_23_456_78])
    for (let people = 1; people < 8; people++) {
      const who = Array.from({ length: people }, (_, i) => `p${i}`);
      const all = [...equalParts(paise, who).values()];
      assert.equal(
        all.reduce((s, p) => s + p, 0),
        paise,
        `${paise} for ${people + 1}`,
      );
      assert.ok(Math.max(...all) - Math.min(...all) <= 100);
      const up = splitUp(paise, { how: 'equal', who });
      assert.ok(up && Object.values(up.shares ?? {}).reduce((s, p) => s + p, 0) <= paise);
    }
});
test('friends can never owe more than the whole', () => {
  assert.equal(splitUp(100_00, { how: 'own', own: { ravi: 60_00, dev: 40_01 } }), null);
  assert.deepEqual(splitUp(100_00, { how: 'own', own: { ravi: 60_00, dev: 40_00 } }), { paise: 100_00, shares: { ravi: 60_00, dev: 40_00 } });
  assert.deepEqual(splitUp(100_00, { how: 'own', own: { ravi: 60_00, dev: 0 } }), { paise: 100_00, shares: { ravi: 60_00 } });
  assert.deepEqual(splitUp(100_00, { how: 'equal', who: [] }), { paise: 100_00 });
  assert.deepEqual(splitUp(900_00, { how: 'they', by: 'dev', mine: 260_00 }), { paise: 260_00, paidBy: 'dev' });
  assert.equal(splitUp(900_00, { how: 'they', by: 'dev', mine: 0 }), null);
});
test('the choice comes back from the entry', () => {
  const base = { type: 'out', day: '2027-01-01', time: 1, from: 'hand' } as const;
  for (const s of [
    { how: 'equal', who: ['ravi', 'dev'] },
    { how: 'own', own: { ravi: 60_00, dev: 10_00 } },
    { how: 'they', by: 'dev', mine: 260_00 },
  ] as const) {
    const up = splitUp(100_01, s);
    assert.ok(up);
    assert.deepEqual(splitOf({ ...base, ...up }), s);
  }
  assert.equal(splitOf({ ...base, paise: 5 }), undefined);
});
test('the oldest is paid first', () => {
  const list = [
    e('2027-01-02', 100_00, { shares: { ravi: 50_00 } }),
    e('2027-01-05', 200_00, { shares: { ravi: 100_00 } }),
    e('2027-01-07', 50_00, { type: 'got', person: 'ravi' }),
    e('2027-01-09', 90_00, { type: 'got', person: 'ravi' }),
  ];
  const book = bookOf([ravi, ...list]);
  const at = (i: number) => settledOn(book, book.entries.find((x) => x.key === list[i]?.key) as (typeof book.entries)[number], 'ravi');
  assert.equal(at(0), '2027-01-07');
  assert.equal(at(1), null, '₹10 is still missing');
  assert.equal(debts(book).get('ravi'), 10_00);
  assert.equal(
    historyWith(book, 'ravi').reduce((s, x) => s + betweenUs(x, 'ravi'), 0),
    10_00,
  );
  assert.equal(settledWords('2027-01-07', '2027-01-08'), 'Paid back yesterday');
  assert.equal(settledWords('2027-01-07', '2027-01-10'), 'Paid back on Thursday');
});
test('the reminder', () => {
  const book = bookOf(sample('2027-01-19'));
  assert.equal(reminder(book, 'ravi'), 'Hi Ravi, ₹300 for Dinner with friends on 16 January.');
  assert.equal(reminder(book, 'dev'), 'Hi Dev, ₹40 is still open, for Dinner with friends.');
});
