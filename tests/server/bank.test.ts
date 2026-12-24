import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { PORTS } from '../../scripts/ports.ts';
import { bankMessage, hook } from '../../server/bank.ts';
import type { Env } from '../../server/env.ts';
import { memory } from './d1.ts';
import { start, stop } from './start.ts';

/** First the rules, with a database in memory and any clock. */
const NOW = Date.parse('2027-01-28T18:00:00+05:30');
const envOf = (): Env => ({ DB: memory(), ASSETS: {} as Fetcher });
const make = async (env: Env): Promise<string> => ((await (await hook(new Request('https://x.test/api/hook', { method: 'POST' }), env, NOW)).json()) as { key: string }).key;
const tell = async (env: Env, key: string, text: string, now = NOW, as: 'json' | 'text' = 'json'): Promise<[number, string]> => {
  const body = as === 'json' ? JSON.stringify({ text }) : text;
  const r = await bankMessage(
    new Request('https://x.test/api/in', { method: 'POST', headers: { authorization: `Bearer ${key}` } }),
    env,
    (most) => Promise.resolve(body.length > most ? null : body),
    now,
  );
  return [r.status, (await r.text()).trim()];
};
const saved = async (env: Env): Promise<{ id: string; data: { paise: number; who?: string; time: number } }[]> =>
  (await env.DB.prepare('SELECT id, data FROM records ORDER BY id').all<{ id: string; data: string }>()).results.map((r) => ({ id: r.id, data: JSON.parse(r.data) }));
const UPI = 'Sent Rs.645.00\nFrom HDFC Bank A/C *4821\nTo RELIANCE SMART\nOn 28/01/27\nRef 702918273645';
const CARD = 'Spent Rs.1299 On HDFC Bank Card 9034 At MYNTRA On 2027-01-28:15:04:11.';

test('a payment is saved once, with the number of the bank as its key', async () => {
  const env = envOf();
  const key = await make(env);
  assert.deepEqual(await tell(env, key, UPI), [200, 'Saved: ₹645 Reliance Smart']);
  assert.deepEqual(await tell(env, key, UPI, NOW + 60_000, 'text'), [200, 'Already there.']);
  const [one, two] = await saved(env);
  assert.equal(two, undefined);
  assert.equal(one?.id, 'inbox:702918273645');
  assert.equal(one?.data.paise, 645_00);
});
test('one he handled already does not come back, also when he only ignored it', async () => {
  const env = envOf();
  const key = await make(env);
  await tell(env, key, UPI);
  await env.DB.prepare("UPDATE records SET gone = 1 WHERE id = 'inbox:702918273645'").run();
  assert.equal((await tell(env, key, UPI, NOW + 86_400_000))[1], 'Already there.');
  const other = envOf();
  const k = await make(other);
  await other.DB.prepare("INSERT INTO records (id, data, at, gone, seq) VALUES ('entry:702918273645', '{}', 1, 0, 1)").run();
  assert.equal((await tell(other, k, UPI))[1], 'Already there.');
});
test('without a number: the same amount and shop within ten minutes is the same', async () => {
  const env = envOf();
  const key = await make(env);
  await tell(env, key, CARD);
  assert.equal((await tell(env, key, CARD, NOW + 9 * 60_000))[1], 'Already there.');
  assert.match((await tell(env, key, CARD.replace('MYNTRA', 'AMAZON'), NOW + 9 * 60_000))[1], /^Saved/);
  assert.match((await tell(env, key, CARD, NOW + 11 * 60_000))[1], /^Saved/);
  assert.equal((await saved(env)).length, 3);
  // The bank tells by SMS with a number and by e-mail without one
  await tell(env, key, UPI, NOW + 60 * 60_000);
  assert.equal((await tell(env, key, 'Rs.645.00 debited from A/c 4821 at RELIANCE SMART', NOW + 61 * 60_000))[1], 'Already there.');
  assert.match((await tell(env, key, UPI.replace('702918273645', '702918270000'), NOW + 62 * 60_000))[1], /^Saved/, 'two numbers are two payments');
});
test('what is no payment is not saved, and nothing is written into a log', async () => {
  const env = envOf();
  const key = await make(env);
  const lines: unknown[] = [];
  const old = { log: console.log, error: console.error, warn: console.warn, info: console.info };
  for (const k of Object.keys(old) as (keyof typeof old)[]) console[k] = (...a: unknown[]) => void lines.push(a);
  const [status, words] = await tell(env, key, '482913 is your OTP for Rs 1,299.00 at MYNTRA. Do not share it.');
  await tell(env, key, UPI);
  Object.assign(console, old);
  assert.deepEqual([status, words], [200, 'Not a payment. Nothing was saved.']);
  assert.equal((await saved(env)).length, 1);
  assert.deepEqual(lines, []);
});
test('sixty in an hour are enough, the next hour starts again', async () => {
  const env = envOf();
  const key = await make(env);
  for (let i = 0; i < 60; i++) assert.equal((await tell(env, key, 'See you at 8'))[0], 200);
  assert.deepEqual(await tell(env, key, UPI), [429, 'Too many messages this hour.']);
  assert.equal((await tell(env, key, UPI, NOW + 3_600_000))[0], 200);
  const state = (await (await hook(new Request('https://x.test/api/hook'), env, NOW)).json()) as { used: number };
  assert.equal(state.used, Math.floor((NOW + 3_600_000) / 3_600_000) * 3_600_000);
});
test('strange bodies', async () => {
  const env = envOf();
  const key = await make(env);
  const send = (body: string | null) =>
    bankMessage(new Request('https://x.test/api/in', { method: 'POST', headers: { authorization: `Bearer ${key}` } }), env, () => Promise.resolve(body), NOW).then((r) => r.status);
  assert.equal(await send(null), 413);
  assert.equal(await send('{"text":5}'), 400);
  assert.equal(await send(`${UPI}${' '.repeat(4_000)}`), 413);
  assert.equal(await send('{broken'), 200);
  assert.equal((await saved(env)).length, 0);
});

/** Then the same doors on the real server. */
const PORT = PORTS.server + 100;
const BASE = `http://localhost:${PORT}`;
const dir = mkdtempSync(join(tmpdir(), 'hisab-bank-'));
let server: Awaited<ReturnType<typeof start>>;
let cookie = '';
before(async () => {
  server = await start(PORT, dir, ['PASSWORD=only for this test']);
  const r = await fetch(`${BASE}/login`, { method: 'POST', redirect: 'manual', headers: { origin: BASE }, body: new URLSearchParams({ password: 'only for this test' }) });
  cookie = r.headers.get('set-cookie')?.split(';')[0] ?? '';
});
after(async () => {
  await stop(server);
  rmSync(dir, { recursive: true, force: true });
});
const door = (method: string, headers: Record<string, string> = {}) => fetch(`${BASE}/api/hook`, { method, headers: { origin: BASE, cookie, ...headers } });
const put = (key: string | null, body: string, headers: Record<string, string> = {}) =>
  fetch(`${BASE}/api/in`, { method: 'POST', headers: { 'content-type': 'application/json', ...(key ? { authorization: `Bearer ${key}` } : {}), ...headers }, body });

test('the real server: only the login makes a key, and only the newest key works', async () => {
  assert.equal((await door('POST', { cookie: '' })).status, 401);
  assert.equal((await door('POST', { origin: 'https://evil.example' })).status, 403);
  assert.deepEqual(await (await door('GET')).json(), { made: null, used: null });
  const first = ((await (await door('POST')).json()) as { key: string }).key;
  assert.ok(first.length >= 43, '32 random bytes');
  const { key } = (await (await door('POST')).json()) as { key: string };
  const body = JSON.stringify({ text: UPI });
  assert.equal((await put(null, body)).status, 401);
  assert.equal((await put(first, body)).status, 401, 'an old key is dead');
  assert.equal((await put('x'.repeat(43), body)).status, 401);
  // The Shortcut has no login and comes from nowhere, and another website cannot do more than he can
  const good = await put(key, body);
  assert.deepEqual([good.status, (await good.text()).trim()], [200, 'Saved: ₹645 Reliance Smart']);
  assert.equal((await put(key, JSON.stringify({ text: 'x'.repeat(17_000) }))).status, 413);
  assert.equal((await fetch(`${BASE}/api/in`, { headers: { authorization: `Bearer ${key}` } })).status, 405, 'it can never read');
  assert.equal((await fetch(`${BASE}/api/sync`, { method: 'POST', headers: { authorization: `Bearer ${key}`, origin: BASE }, body: '{"since":0,"records":[]}' })).status, 401);
  const state = (await (await door('GET')).json()) as { made: number; used: number; key?: string };
  assert.ok(state.made > 0 && state.used > 0 && !state.key, 'the key itself is never shown again');
  const all = (await (await fetch(`${BASE}/api/sync`, { method: 'POST', headers: { cookie, origin: BASE }, body: '{"since":0,"records":[]}' })).json()) as {
    records: { id: string }[];
  };
  assert.deepEqual(
    all.records.map((r) => r.id),
    ['inbox:702918273645'],
  );
  assert.equal((await door('DELETE')).status, 204);
  assert.equal((await put(key, body)).status, 401);
});
