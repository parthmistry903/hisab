import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import type { Entry } from '../../src/money/index.ts';
import { breakNext } from './idb.ts';

const { allRecords, useDatabase, waitingIds } = await import('../../src/data/db.ts');
const { book, get, load, onChange, onTrouble, patch, put, putAll, records, remove, takeNews, waiting } = await import('../../src/data/store.ts');

const entry = (paise: number, more: Partial<Entry> = {}): Entry => ({ type: 'out', paise, day: '2027-01-19', time: 1, cat: 'food', acc: 'bank', from: 'hand', ...more });
let n = 0;
beforeEach(async () => {
  useDatabase(`test-${n++}`);
  await load();
});

test('put saves at once, on the phone and as waiting, and it is still there after opening again', async () => {
  const saved = put('entry', 'a', entry(20_00));
  assert.equal(get('entry', 'a')?.paise, 20_00, 'the screen does not wait for the disk');
  await saved;
  records.value = new Map();
  await load();
  assert.equal(get('entry', 'a')?.paise, 20_00);
  assert.deepEqual([...waiting.value], ['entry:a']);
});
test('patch changes some fields and takes out what is undefined', async () => {
  await put('entry', 'a', entry(20_00, { name: 'Chai', note: 'cutting' }));
  await patch('entry', 'a', { paise: 30_00, note: undefined } as Partial<Entry>);
  assert.deepEqual(get('entry', 'a'), entry(30_00, { name: 'Chai' }));
  assert.ok(!('note' in (get('entry', 'a') as object)));
});
test('putAll saves all of them or none', async () => {
  await putAll([
    ['entry', 'a', entry(1_00)],
    ['settings', 'me', { payday: 5 }],
  ]);
  assert.equal(book.value.settings.payday, 5);
  assert.equal((await allRecords()).length, 2);
  breakNext(2);
  await assert.rejects(
    putAll([
      ['entry', 'b', entry(2_00)],
      ['entry', 'c', entry(3_00)],
    ]),
  );
  assert.equal((await allRecords()).length, 2);
});
test('a deleted record stays as a note, is not in the book, and older news does not bring it back', async () => {
  await put('entry', 'a', entry(20_00));
  const before = records.value.get('entry:a')?.at ?? 0;
  await remove(['entry', 'a']);
  assert.equal(get('entry', 'a'), undefined);
  assert.equal(book.value.entries.length, 0);
  assert.equal(records.value.get('entry:a')?.gone, true);
  takeNews([{ id: 'entry:a', data: entry(20_00), at: before, gone: 0 }]);
  assert.equal(get('entry', 'a'), undefined);
  await remove(['entry', 'a'], ['entry', 'never there']);
  assert.equal((await waitingIds()).length, 1);
});
test('undo after a delete brings it back, and it is the newest edit', async () => {
  await put('entry', 'a', entry(20_00));
  await remove(['entry', 'a']);
  const gone = records.value.get('entry:a')?.at ?? 0;
  await put('entry', 'a', entry(20_00));
  assert.ok((records.value.get('entry:a')?.at ?? 0) > gone);
  assert.equal(get('entry', 'a')?.paise, 20_00);
});
test('two devices change the same record: the newer one wins, whatever arrives first', async () => {
  await put('entry', 'a', entry(20_00));
  const mine = records.value.get('entry:a')?.at ?? 0;
  assert.equal(takeNews([{ id: 'entry:a', data: entry(10_00), at: mine - 1, gone: 0 }]).length, 0);
  assert.equal(get('entry', 'a')?.paise, 20_00);
  assert.equal(takeNews([{ id: 'entry:a', data: entry(50_00), at: mine + 60_000, gone: 0 }]).length, 1);
  assert.equal(get('entry', 'a')?.paise, 50_00);
  await put('entry', 'a', entry(60_00));
  assert.ok((records.value.get('entry:a')?.at ?? 0) > mine + 60_000, 'later than theirs, even if the clock of this phone is behind');
});
test('a phone that cannot save says so, keeps the entry in the app and still sends it', async () => {
  let [told, sent] = [0, 0];
  onTrouble(() => told++);
  onChange(() => sent++);
  breakNext(2);
  await assert.rejects(put('entry', 'a', entry(20_00)));
  assert.deepEqual([told, sent, get('entry', 'a')?.paise], [1, 1, 20_00]);
  assert.ok(waiting.value.has('entry:a'));
  onChange(() => {});
});
test('one short hiccup of the database is not even noticed', async () => {
  breakNext(1);
  await put('entry', 'a', entry(20_00));
  assert.equal((await allRecords()).length, 1);
});
test('a kind of a newer version is left alone', () => {
  assert.equal(takeNews([{ id: 'photo:1', data: {}, at: 5, gone: 0 }]).length, 0);
});
