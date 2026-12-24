import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { PORTS } from '../../scripts/ports.ts';
import { start, stop } from './start.ts';

const PORT = PORTS.server;
const BASE = `http://localhost:${PORT}`;
const PASSWORD = 'only for this test & nothing else';
const dir = mkdtempSync(join(tmpdir(), 'hisab-'));
let server: Awaited<ReturnType<typeof start>>;
before(async () => {
  server = await start(PORT, dir, [`PASSWORD=${PASSWORD}`]);
});
after(async () => {
  await stop(server);
  rmSync(dir, { recursive: true, force: true });
});

const logIn = (password: string, ip: string, origin = BASE) =>
  fetch(`${BASE}/login`, { method: 'POST', redirect: 'manual', headers: { origin, 'x-ip': ip }, body: new URLSearchParams({ username: 'hisab', password }) });
const get = (path: string, cookie = '') => fetch(BASE + path, { headers: cookie ? { cookie } : {}, redirect: 'manual' });
const open = async (ip: string): Promise<string> => (await logIn(PASSWORD, ip)).headers.get('set-cookie')?.split(';')[0] ?? '';
const send = (cookie: string, body: string, origin = BASE) => fetch(`${BASE}/api/sync`, { method: 'POST', headers: { origin, cookie }, body });

test('strangers see a password box and nothing else', async () => {
  for (const path of ['/', '/plan', '/anything']) {
    const r = await get(path);
    const html = await r.text();
    assert.equal(r.status, 401, path);
    assert.match(html, /type="password"/);
    assert.ok(!/THE APP|owner|assets|bank|money|₹/.test(html), path);
    assert.equal(r.headers.get('x-hisab'), null);
  }
  for (const path of ['/assets/app-1234.js', '/index.html', '/sw.js', '/src/money/safe.ts', '/api/sync', '/api/hook', '/fonts/LICENSE.txt', '/icons/../index.html']) {
    const r = await get(path);
    assert.equal(r.status, 401, path);
    assert.ok(!/THE APP|secret|files/.test(await r.text()), path);
  }
  for (const fake of ['__Host-session=', `__Host-session=${'0'.repeat(64)}`, "__Host-session=' OR 1=1 --"]) assert.equal((await get('/sw.js', fake)).status, 401, fake);
  assert.equal((await send('', '{"since":0,"records":[]}')).status, 401);
});
test('what the login page and the Home Screen need is open', async () => {
  for (const path of ['/login', '/manifest.webmanifest', '/icons/icon-180.png', '/icons/mark.svg', '/fonts/anek.woff2', '/login.css'])
    assert.equal((await get(path)).status, 200, path);
});
test('the password opens it, logging out closes it for good', async () => {
  const r = await logIn(PASSWORD, '10.0.0.1');
  assert.equal(r.status, 303);
  const set = r.headers.get('set-cookie') ?? '';
  for (const part of ['HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/', 'Max-Age=34560000']) assert.ok(set.includes(part), part);
  const cookie = set.split(';')[0] as string;
  for (const path of ['/', '/plan', '/entries/abc']) {
    const app = await get(path, cookie);
    assert.equal(app.headers.get('x-hisab'), 'app', path);
    assert.equal(app.headers.get('cache-control'), 'no-store, no-transform');
    assert.match(await app.text(), /THE APP/);
  }
  const script = await get('/assets/app-1234.js', cookie);
  assert.match(script.headers.get('cache-control') ?? '', /private.*immutable/);
  assert.equal((await get('/sw.js', cookie)).headers.get('cache-control'), 'no-cache');
  assert.equal((await get('/api/nothing', cookie)).status, 404);
  assert.equal((await get('/assets/none.js', cookie)).status, 404);
  assert.equal((await get('/api/push', cookie)).status, 501, 'without keys nothing can be sent');
  assert.equal((await fetch(`${BASE}/logout`, { method: 'POST', headers: { cookie, origin: 'https://evil.example' } })).status, 403);
  assert.equal((await fetch(`${BASE}/logout`, { method: 'POST', headers: { cookie, origin: BASE } })).status, 204);
  assert.equal((await get('/sw.js', cookie)).status, 401, 'a copied cookie is dead after logging out');
});
test('every answer carries the safety headers', async () => {
  for (const path of ['/', '/login.css', '/api/sync']) {
    const { headers } = await get(path);
    assert.match(headers.get('content-security-policy') ?? '', /default-src 'none'.*frame-ancestors 'none'/, path);
    assert.equal(headers.get('x-robots-tag'), 'noindex, nofollow');
    assert.equal(headers.get('x-content-type-options'), 'nosniff');
  }
});
test('records are saved and come back, but not from another website', async () => {
  const cookie = await open('10.0.0.5');
  const record = { id: 'entry:abc', data: { paise: 2000 }, at: 5, gone: 0 };
  assert.equal((await send(cookie, JSON.stringify({ since: 0, records: [record] }), 'https://evil.example')).status, 403);
  assert.deepEqual(await (await send(cookie, JSON.stringify({ since: 0, records: [record] }))).json(), { seq: 1, records: [record] });
  assert.deepEqual(await (await send(cookie, '{"since":1,"records":[]}')).json(), { seq: 1, records: [] });
  assert.equal((await send(cookie, 'nonsense')).status, 400);
  assert.equal((await send(cookie, `"${'x'.repeat(1_000_001)}"`)).status, 413);
});
test('a huge body is refused, also when it does not say how long it is', async () => {
  const cookie = await open('10.0.0.6');
  // In parts, so there is no content-length
  const flood = (path: string, bytes: number) => {
    let left = bytes;
    const stream = new ReadableStream({
      pull(c) {
        if (left <= 0) return c.close();
        c.enqueue(new TextEncoder().encode('x'.repeat(Math.min(left, 50_000))));
        left -= 50_000;
      },
    });
    return fetch(BASE + path, { method: 'POST', redirect: 'manual', headers: { origin: BASE, cookie, 'x-ip': '10.0.0.6' }, body: stream, duplex: 'half' } as RequestInit);
  };
  assert.equal((await flood('/api/sync', 1_200_000)).status, 413);
  assert.equal((await flood('/login', 100_000)).status, 413);
  assert.equal((await logIn('x'.repeat(5_000), '10.0.0.6')).status, 413);
});
test('another website cannot send the form', async () => {
  assert.equal((await logIn(PASSWORD, '10.0.0.2', 'https://evil.example')).status, 403);
});
test('guessing is stopped, also many at once, and the right password waits too', async () => {
  const all = await Promise.all(Array.from({ length: 12 }, (_, i) => logIn(`guess ${i}`, '10.0.0.3')));
  assert.equal(all.filter((r) => r.status === 401).length, 5);
  assert.equal(all.filter((r) => r.status === 429).length, 7);
  assert.equal((await logIn(PASSWORD, '10.0.0.3')).status, 429);
  assert.equal((await logIn(PASSWORD, '10.0.0.4')).status, 303, 'somebody else is not locked out');
  const codes: number[] = [];
  for (let n = 0; n < 45; n += 15) codes.push(...(await Promise.all(Array.from({ length: 15 }, (_, i) => logIn('guess', `10.0.1.${n + i}`)))).map((r) => r.status));
  assert.ok(codes.filter((c) => c === 401).length <= 40);
  assert.equal(codes.at(-1), 429, 'guessing from many places is stopped too');
});
test('a new password logs everybody out, and without one nobody gets in', async () => {
  const [other, none] = [mkdtempSync(join(tmpdir(), 'hisab-')), mkdtempSync(join(tmpdir(), 'hisab-'))];
  const cookieOf = async (port: number, password: string): Promise<Response> =>
    fetch(`http://localhost:${port}/login`, {
      method: 'POST',
      redirect: 'manual',
      headers: { origin: `http://localhost:${port}`, 'x-ip': '10.0.0.9' },
      body: new URLSearchParams({ password }),
    });
  const sw = (port: number, cookie: string) => fetch(`http://localhost:${port}/sw.js`, { headers: { cookie } }).then((r) => r.status);
  try {
    const first = await start(PORT + 1, other, ['PASSWORD=first password']);
    const cookie = (await cookieOf(PORT + 1, 'first password')).headers.get('set-cookie')?.split(';')[0] ?? '';
    assert.equal(await sw(PORT + 1, cookie), 200);
    await stop(first);
    const [second, open] = await Promise.all([start(PORT + 1, other, ['PASSWORD=second password']), start(PORT + 2, none, ['PASSWORD=', 'DEV=0'])]);
    assert.equal(await sw(PORT + 1, cookie), 401);
    assert.equal((await cookieOf(PORT + 2, '')).status, 401);
    assert.equal(await sw(PORT + 2, cookie), 401);
    await Promise.all([stop(second), stop(open)]);
  } finally {
    for (const d of [other, none]) rmSync(d, { recursive: true, force: true });
  }
});
