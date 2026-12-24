import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { sync as answer, readAsk } from '../../server/sync.ts';
import type { Entry } from '../../src/money/index.ts';
import { memory } from '../server/d1.ts';
import { breakNext } from './idb.ts';

Object.assign(globalThis, { addEventListener: () => {}, document: { addEventListener: () => {}, visibilityState: 'visible' } });
const { allRecords, getMeta, useDatabase, waitingIds } = await import('../../src/data/db.ts');
const { get, load, put, remove, waiting } = await import('../../src/data/store.ts');
const { startSync, state, sync } = await import('../../src/data/sync.ts');

let db = memory();
/** Runs after the server has saved, before the phone hears about it. */
let onTheWay: (() => unknown) | null = null;
let status = 200;
globalThis.fetch = (async (_: string, init: RequestInit) => {
  if (status === 0) throw new TypeError('no internet');
  if (status !== 200) return new Response(null, { status });
  const ask = readAsk(String(init.body));
  assert.ok(ask);
  const news = await answer(db, ask);
  await onTheWay?.();
  onTheWay = null;
  return Response.json(news);
}) as typeof fetch;

const entry = (paise: number): Entry => ({ type: 'out', paise, day: '2027-01-19', time: 1, cat: 'food', acc: 'bank', from: 'hand' });
let n = 0;
const phone = async (name: string): Promise<void> => {
  useDatabase(name);
  await load();
};
beforeEach(async () => {
  db = memory();
  status = 200;
  await phone(`sync-${n++}`);
  startSync();
  await sync();
});

test('a whole day without internet arrives once on another phone', async () => {
  status = 0;
  for (let i = 0; i < 12; i++) await put('entry', `e${i}`, entry(i * 100 + 100));
  await sync();
  assert.equal(state.value, 'offline');
  assert.equal(waiting.value.size, 12);
  status = 200;
  await sync();
  await sync();
  assert.deepEqual([state.value, waiting.value.size, (await waitingIds()).length], ['saved', 0, 0]);
  await phone(`second-${n}`);
  await sync();
  assert.equal((await allRecords()).length, 12);
});
test('changed again while it was on its way: the newer one is sent too', async () => {
  await put('entry', 'a', entry(20_00));
  onTheWay = () => put('entry', 'a', entry(30_00));
  await sync();
  await sync();
  assert.equal(waiting.value.size, 0);
  await phone(`third-${n}`);
  await sync();
  assert.equal(get('entry', 'a')?.paise, 30_00);
});
test('deleted on one phone is deleted on the other', async () => {
  await put('entry', 'a', entry(20_00));
  await sync();
  await phone(`fourth-${n}`);
  await sync();
  await remove(['entry', 'a']);
  await sync();
  await phone(`sync-${n - 1}`);
  assert.equal(get('entry', 'a')?.paise, 20_00);
  await sync();
  assert.equal(get('entry', 'a'), undefined);
});
test('news that could not be saved on the phone is saved the next time', async () => {
  await answer(db, { since: 0, records: [{ id: 'entry:x', data: entry(5_00), at: 5, gone: 0 }] });
  onTheWay = () => breakNext(2);
  await sync();
  assert.equal(state.value, 'offline');
  assert.equal((await allRecords()).length, 0);
  await sync();
  assert.equal(state.value, 'saved');
  assert.equal((await allRecords()).length, 1);
  assert.equal(await getMeta('seq'), 1);
});
test('logged out: the app goes on and everything waits', async () => {
  status = 401;
  await put('entry', 'a', entry(20_00));
  await sync();
  assert.equal(state.value, 'login');
  assert.equal(waiting.value.size, 1);
  assert.equal(get('entry', 'a')?.paise, 20_00);
});
test('thousands of records go in parts', async () => {
  const { putAll } = await import('../../src/data/store.ts');
  await putAll(Array.from({ length: 2_500 }, (_, i) => ['entry', `m${i}`, entry(100)] as const));
  await sync();
  assert.equal(waiting.value.size, 0);
  assert.equal((await answer(db, { since: 0, records: [] })).records.length, 2_500);
});
