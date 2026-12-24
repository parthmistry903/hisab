import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { ADD_NUDGES, CLEAR_NUDGES, DUE, NEXT, NOW, SAVE, SINCE } from '../../server/sync-sql.ts';

const open = () => {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../../migrations/0001_init.sql', import.meta.url), 'utf8'));
  const save = (list: object[]) => {
    db.exec(NEXT);
    db.prepare(SAVE).run(JSON.stringify(list));
  };
  const since = (seq: number) =>
    db
      .prepare(SINCE)
      .all(seq)
      .map((r) => ({ ...r, data: JSON.parse(r.data as string) as unknown }));
  return { db, save, since };
};

test('records are saved, the newest edit wins, and only news comes back', () => {
  const { db, save, since } = open();
  save([
    { id: 'day:1', data: { kg: 62.9, note: "it's “fine”" }, at: 10, gone: 0 },
    { id: 'set:1', data: { reps: 8 }, at: 10, gone: 0 },
  ]);
  assert.deepEqual(since(0), [
    { id: 'day:1', data: { kg: 62.9, note: "it's “fine”" }, at: 10, gone: 0 },
    { id: 'set:1', data: { reps: 8 }, at: 10, gone: 0 },
  ]);
  save([
    { id: 'set:1', data: { reps: 9 }, at: 20, gone: 0 },
    { id: 'day:1', data: { kg: 1 }, at: 5, gone: 0 },
  ]);
  assert.deepEqual(since(1), [{ id: 'set:1', data: { reps: 9 }, at: 20, gone: 0 }]);
  save([{ id: 'set:1', data: {}, at: 30, gone: 1 }]);
  assert.deepEqual(
    since(2).map((r) => ('gone' in r ? r.gone : null)),
    [1],
  );
  assert.equal(db.prepare(NOW).get()?.seq, 3);
});
test('ten years of entries fit in one query', () => {
  const { save, since } = open();
  const many = Array.from({ length: 15000 }, (_, i) => ({ id: `set:${i}`, data: { ex: 'bench', kg: 50, reps: 8, doneAt: i }, at: i, gone: 0 }));
  save(many);
  assert.equal(since(0).length, 15000);
});
test('reminders are replaced, and each one is due once', () => {
  const { db } = open();
  const set = (list: number[]) => {
    db.exec(CLEAR_NUDGES);
    db.prepare(ADD_NUDGES).run(JSON.stringify(list));
  };
  set([100, 200, 300]);
  assert.deepEqual(
    db
      .prepare(DUE)
      .all(150)
      .map((r) => r.at),
    [100],
  );
  assert.deepEqual(db.prepare(DUE).all(150), []);
  set([250]);
  assert.deepEqual(
    db
      .prepare(DUE)
      .all(400)
      .map((r) => r.at),
    [250],
  );
});
