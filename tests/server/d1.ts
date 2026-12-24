import { readFileSync } from 'node:fs';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

/** The few things of D1 that the Worker uses, on top of SQLite in memory, with the real tables. */
export const memory = (): D1Database => {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync('migrations/0001_init.sql', 'utf8'));
  const statement = (sql: string, values: SQLInputValue[] = []): object => ({
    bind: (...v: SQLInputValue[]) => statement(sql, v),
    all: () => Promise.resolve({ results: db.prepare(sql).all(...values) }),
    first: () => Promise.resolve(db.prepare(sql).get(...values) ?? null),
    run: () => Promise.resolve(db.prepare(sql).run(...values)),
    now: () => db.prepare(sql).all(...values),
  });
  return {
    prepare: (sql: string) => statement(sql),
    batch: (list: { now: () => unknown[] }[]) => Promise.resolve(list.map((s) => ({ results: s.now() }))),
  } as unknown as D1Database;
};
