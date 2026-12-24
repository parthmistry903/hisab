import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Env } from '../../server/env.ts';
import type { Sent } from '../../server/push.ts';
import { isEndpoint, onTimer, readTimes, remind, wakeForBank } from '../../server/remind.ts';
import { memory } from './d1.ts';

const APPLE = 'https://web.push.apple.com/QOne';
const envOf = (): Env => ({ DB: memory(), ASSETS: {} as Fetcher, VAPID_PUBLIC: 'pub', VAPID_PRIVATE: 'priv' });
const ask = (env: Env, method: string, path: string, body?: object): Promise<Response> =>
  remind(new Request(`https://ghost.test${path}`, { method }), env, path, () => Promise.resolve(body ? JSON.stringify(body) : null));
const subscribe = (env: Env, endpoint: string) => ask(env, 'PUT', '/api/push', { endpoint });

test('only the push servers of the browsers are ever called', () => {
  for (const good of [APPLE, 'https://fcm.googleapis.com/fcm/send/x', 'https://updates.push.services.mozilla.com/wpush/v2/x']) assert.ok(isEndpoint(good), good);
  for (const bad of [
    'http://web.push.apple.com/x',
    'https://evil.example/push.apple.com',
    'https://evilpush.apple.com.example/x',
    'https://notpush.apple.com:8443/x',
    'x',
    5,
    null,
  ])
    assert.ok(!isEndpoint(bad), String(bad));
});
test('times are checked', () => {
  assert.deepEqual(readTimes('[1,2]'), [1, 2]);
  for (const bad of ['{', '{}', '["1"]', '[-1]', '[1.5]', JSON.stringify(Array(61).fill(1))]) assert.equal(readTimes(bad), null, bad);
});
test('what is due wakes every phone once, what is late is dropped, and a phone that is gone is forgotten', async () => {
  const env = envOf();
  const min = 60_000;
  const now = Date.now();
  assert.equal((await subscribe(env, APPLE)).status, 204);
  assert.equal((await subscribe(env, 'https://web.push.apple.com/QTwo')).status, 204);
  assert.equal((await subscribe(env, 'https://evil.example/x')).status, 400);
  assert.equal((await ask(env, 'PUT', '/api/nudges', [now - 45 * min, now + 15 * min, now + 60 * min])).status, 204);
  const woken: string[] = [];
  const send = (e: string): Promise<Sent> => {
    woken.push(e);
    return Promise.resolve(e.endsWith('QTwo') ? 'gone' : 'ok');
  };
  assert.equal(await onTimer(env, now, send), 0, '45 minutes late is too late');
  assert.equal(await onTimer(env, now + 16 * min, send), 2);
  assert.equal(await onTimer(env, now + 17 * min, send), 0, 'never twice');
  // The phone sends its list again: what was sent stays sent
  await ask(env, 'PUT', '/api/nudges', [now + 15 * min, now + 60 * min]);
  assert.equal(await onTimer(env, now + 18 * min, send), 0);
  assert.equal(await onTimer(env, now + 61 * min, send), 1, 'the ended one is gone');
  assert.equal(woken.length, 3);
  await ask(env, 'PUT', '/api/nudges', [now + 90 * min]);
  await ask(env, 'PUT', '/api/nudges', []);
  assert.equal(await onTimer(env, now + 91 * min, send), 0, 'turned off');
});
test('eight phones are enough, the oldest one is dropped, and without keys there is an answer', async () => {
  const env = envOf();
  for (let i = 0; i < 10; i++) await subscribe(env, `${APPLE}${i}`);
  const { results } = await env.DB.prepare('SELECT endpoint FROM subs').all();
  assert.equal(results.length, 8);
  assert.equal((await ask(env, 'DELETE', '/api/push', { endpoint: `${APPLE}9` })).status, 204);
  assert.deepEqual(await (await ask(env, 'GET', '/api/push')).json(), { key: 'pub' });
  const { VAPID_PRIVATE: _, ...without } = env;
  assert.equal((await ask(without, 'GET', '/api/push')).status, 501);
});
test('a bank message wakes the phone only when he wants it', async () => {
  const env = envOf();
  await subscribe(env, APPLE);
  const send = (): Promise<Sent> => Promise.resolve('ok');
  const setting = (data: object) => env.DB.prepare("INSERT OR REPLACE INTO records (id, data, at, gone, seq) VALUES ('settings:me', ?, 1, 0, 1)").bind(JSON.stringify(data)).run();
  assert.equal(await wakeForBank(env, send), 0, 'no settings yet');
  await setting({ payday: 1, remind: { on: true, bills: true } });
  assert.equal(await wakeForBank(env, send), 0);
  await setting({ payday: 1, remind: { on: false, bank: true } });
  assert.equal(await wakeForBank(env, send), 0);
  await setting({ payday: 1, remind: { on: true, bank: true } });
  assert.equal(await wakeForBank(env, send), 1);
});
