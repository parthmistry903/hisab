import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sample } from '../../scripts/sample.ts';
import { type Bill, bookOf, clockAt, dayAt, type Kind, type Kinds, MOST_A_DAY, msOf, nudgesFor, type Rec } from '../../src/money/index.ts';

const TODAY = '2027-01-19';
const rec = <K extends Kind>(kind: K, key: string, data: Kinds[K]): Rec => ({ id: `${kind}:${key}`, kind, key, data, at: 1 }) as Rec;
const bill = (key: string, more: Partial<Bill>): Rec =>
  rec('bill', key, { name: key, paise: 100_00, kind: 'bill', cat: 'bills', acc: 'bank', every: { n: 1, unit: 'month' }, first: '2027-01-21', remind: 1, ...more });
const all = (remind: Kinds['settings']['remind'], ...more: Rec[]): Rec[] => [rec('settings', 'me', { payday: 1, remind }), ...more];
const list = (records: Rec[], clock = '08:00', day = TODAY) => nudgesFor(bookOf(records), msOf(day, clock), day).map((n) => `${dayAt(n.at).slice(5)} ${clockAt(n.at)} ${n.title}`);

test('bills come as many days before as he chose, in one reminder, and never when paid', () => {
  const spotify = bill('Music', { paise: 119_00 });
  assert.deepEqual(list(all({ on: true, bills: true }, spotify)), ['01-20 09:30 Music tomorrow, ₹119']);
  const three = [spotify, bill('Rent', { first: '2027-01-20', remind: 0, paise: 9_500_00 }), bill('Wi-Fi', { first: '2027-01-22', remind: 2, paise: 589_00 })];
  assert.deepEqual(list(all({ on: true, bills: true }, ...three)), ['01-20 09:30 3 bills, ₹10,208']);
  assert.equal(nudgesFor(bookOf(all({ on: true, bills: true }, ...three)), msOf(TODAY), TODAY)[0]?.body, 'Rent today, Music tomorrow, Wi-Fi in 2 days');
  const paid = rec('entry', 'p', { type: 'out', paise: 119_00, day: TODAY, time: 1, bill: 'Music', due: '2027-01-21', from: 'bill' });
  assert.deepEqual(list(all({ on: true, bills: true }, spotify, paid)), []);
  assert.deepEqual(list(all({ on: true, bills: true }, bill('x', { remind: undefined } as Partial<Bill>))), [], 'no reminder chosen');
});
test('the evening one goes away when he added something today', () => {
  const evening = { on: true, evening: '21:00' } as const;
  assert.equal(list(all(evening)).length, 14);
  assert.equal(list(all(evening))[0], '01-19 21:00 Anything to add today?');
  const chai = rec('entry', 'c', { type: 'out', paise: 20_00, day: TODAY, time: msOf(TODAY), cat: 'food', acc: 'bank', from: 'hand' });
  assert.equal(list(all(evening, chai))[0], '01-20 21:00 Anything to add today?');
  assert.equal(list(all(evening), '21:01')[0], '01-20 21:00 Anything to add today?');
});
test('Sunday and payday, until they are done', () => {
  const both = { on: true, check: true, payday: true } as const;
  assert.deepEqual(list(all(both)), ['01-24 11:00 One minute', '01-31 11:00 One minute', '02-01 09:00 Payday']);
  const done = [rec('check', '2027-01-24:bank', { real: 0, app: 0, time: 1 }), rec('plan', '2027-02-01', { got: 0, time: 1 })];
  assert.deepEqual(list(all(both, ...done)), ['01-31 11:00 One minute']);
});
test('never more than two on one day, bills first, and nothing when they are off', () => {
  const everything = { on: true, bills: true, evening: '20:30', check: true, payday: true } as const;
  // 31 January is a Sunday, and rent is due the day after
  const rent = bill('Rent', { first: '2027-02-01' });
  const days = list(all(everything, rent)).filter((n) => n.startsWith('01-31'));
  assert.deepEqual(days, ['01-31 09:30 Rent tomorrow, ₹100', '01-31 11:00 One minute']);
  const book = bookOf([...sample('2027-02-01').filter((r) => r.kind !== 'settings'), ...all(everything)]);
  const per = new Map<string, number>();
  const times = nudgesFor(book, msOf('2027-02-01', '06:00'), '2027-02-01').map((n) => n.at);
  for (const t of times) per.set(dayAt(t), (per.get(dayAt(t)) ?? 0) + 1);
  assert.ok(Math.max(...per.values()) <= MOST_A_DAY);
  assert.ok(times.length <= 60);
  assert.equal(new Set(times).size, times.length, 'the server keeps one row for each time');
  assert.deepEqual(list(all({ ...everything, on: false }, rent)), []);
  assert.deepEqual(list(all(undefined, rent)), []);
});
