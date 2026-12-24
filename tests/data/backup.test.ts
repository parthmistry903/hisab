import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { sample } from '../../scripts/sample.ts';
import type { Rec } from '../../src/money/index.ts';
import { breakNext } from './idb.ts';

const { addBackup, bringBack, foundWords, makeBackup, readBackup, wantsBackup } = await import('../../src/data/backup.ts');
const { allRecords, useDatabase, waitingIds } = await import('../../src/data/db.ts');
const { get, load, patch, put, records, remove, waiting } = await import('../../src/data/store.ts');

const AT = Date.parse('2027-01-19T18:20:00+05:30');
const all = sample('2027-01-19');
const byId = (list: Iterable<Rec>): Rec[] => [...list].toSorted((a, b) => (a.id < b.id ? -1 : 1));
let phone = 0;
beforeEach(async () => {
  useDatabase(`backup-${phone++}`);
  await load();
});

test('a round trip: everything is back on a new phone, exactly as it was', async () => {
  const text = makeBackup(AT, all);
  const found = readBackup(text);
  assert.ok(found);
  assert.equal(found.at, AT);
  assert.equal(found.counts.entry, all.filter((r) => r.kind === 'entry').length);
  assert.match(foundWords(found), /^\d+ entries, 7 bills, 2 goals, 3 friends, 4 accounts$/);
  assert.equal(found.to, '2027-01-19');
  await addBackup(found);
  assert.deepEqual(byId(records.value.values()), byId(all));
  assert.deepEqual(byId(await allRecords()), byId(all), 'also on the disk');
  assert.equal((await waitingIds()).length, all.length, 'and the server will hear about it');
  assert.equal(readBackup(text)?.news.length, 0, 'the same file twice does nothing');
  assert.equal(makeBackup(AT).length, text.length);
});
test('only what is missing or newer is added, and nothing is taken away', async () => {
  await put('person', 'ravi', { name: 'Ravi' });
  await put('person', 'dev', { name: 'Dev' });
  const old = makeBackup(AT);
  await patch('person', 'ravi', { name: 'Ravi Shah' });
  await put('person', 'isha', { name: 'Isha' });
  await remove(['person', 'dev']);
  const found = readBackup(old);
  assert.ok(found);
  assert.equal(found.news.length, 0);
  assert.deepEqual(
    found.deleted.map((r) => r.key),
    ['dev'],
  );
  await addBackup(found);
  assert.deepEqual([get('person', 'ravi')?.name, get('person', 'isha')?.name, get('person', 'dev')], ['Ravi Shah', 'Isha', undefined]);
  await bringBack(found);
  assert.equal(get('person', 'dev')?.name, 'Dev');
  // A deletion in the file does not delete here, even when it is newer
  const gone = readBackup(makeBackup(AT, [{ ...(records.value.get('person:isha') as Rec), at: AT * 2, gone: true }]));
  assert.equal(gone?.news.length, 0);
});
test('a damaged file, or another one, changes nothing', () => {
  const text = makeBackup(AT, all);
  /** The same file with one field in one record changed. */
  const broken = (id: string, field: string, value: unknown): string => {
    const f = JSON.parse(text) as { records: { id: string; data: Record<string, unknown> }[] };
    const r = f.records.find((x) => x.id.startsWith(id));
    assert.ok(r);
    r.data[field] = value;
    return JSON.stringify(f);
  };
  const file = JSON.parse(text) as { records: object[] };
  const bad = [
    '',
    'hello',
    '[]',
    '{"app":"hisab"}',
    text.slice(0, -40),
    JSON.stringify({ ...file, app: 'ghost' }),
    JSON.stringify({ ...file, at: 'yesterday' }),
    JSON.stringify({ ...file, records: [...file.records, null] }),
    JSON.stringify({ ...file, records: [...file.records, { id: 'entry:x', data: {}, gone: 0 }] }),
    broken('entry:', 'paise', 12.5),
    broken('entry:', 'day', 'soon'),
    broken('settings:me', 'payday', 44),
    broken('bill:', 'every', { n: 0, unit: 'month' }),
  ];
  for (const [i, t] of bad.entries()) assert.equal(readBackup(t), null, `file ${i}`);
  assert.equal(records.value.size, 0);
  // What a newer version of the app wrote is not known here, the rest is good
  assert.ok(readBackup(JSON.stringify({ ...file, records: [...file.records, { id: 'later:x', data: {}, at: 5, gone: 0 }] })));
});
test('a phone that is full keeps what it had', async () => {
  const found = readBackup(makeBackup(AT, all));
  assert.ok(found);
  breakNext(2);
  await assert.rejects(addBackup(found));
  assert.equal(records.value.size, 0);
  assert.equal(waiting.value.size, 0);
});
test('without a server a file is asked for after two weeks, then every month, and "Not now" waits three days', () => {
  const day = 86_400_000;
  const start = AT;
  const asks = (d: number, last = 0, later = 0): boolean => wantsBackup(start + d * day, start, last && start + last * day, later && start + later * day);
  assert.deepEqual(
    [1, 14, 15].map((d) => asks(d)),
    [false, false, true],
  );
  assert.deepEqual(
    [16, 18.5].map((d) => asks(d, 0, 15)),
    [false, true],
  );
  assert.deepEqual(
    [44, 46].map((d) => asks(d, 15)),
    [false, true],
  );
  assert.equal(wantsBackup(start, undefined, 0, 0), false, 'nothing is started yet');
});
