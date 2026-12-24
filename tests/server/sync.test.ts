import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readAsk } from '../../server/sync.ts';

const good = { id: 'set:2027-01-28:1A:0', data: { reps: 8 }, at: 5, gone: 0 };
test('only well-formed news gets in', () => {
  assert.ok(readAsk(JSON.stringify({ since: 0, records: [good] })));
  assert.ok(readAsk(JSON.stringify({ since: 3, records: [] })));
  const bad = [{ ...good, id: 'x' }, { ...good, id: "set:'; DROP" }, { ...good, at: 'now' }, { ...good, gone: 2 }, { ...good, data: null }, null];
  for (const r of bad) assert.equal(readAsk(JSON.stringify({ since: 0, records: [r] })), null, JSON.stringify(r));
  assert.equal(readAsk(JSON.stringify({ since: -1, records: [] })), null);
  assert.equal(readAsk('{'), null);
});
