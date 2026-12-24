import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Env } from '../../server/env.ts';
import { handle } from '../../server/index.ts';
import { memory } from './d1.ts';

/** `DEV` is not set, as on Cloudflare. A file is answered with its own path. */
const env = (ADDRESS: string): Env => ({
  ADDRESS,
  DB: memory(),
  ASSETS: { fetch: (r: Request) => Promise.resolve(new Response(`FILE ${new URL(r.url).pathname}`)) } as unknown as Fetcher,
  PASSWORD: 'for this test',
});
const ask = (url: string, init: RequestInit = {}, address = 'money.example.com') => handle(new Request(url, init), env(address));

test('any address of pages.dev leads to the real one and takes nothing', async () => {
  for (const host of ['asha-money.pages.dev', '3f2a1b.asha-money.pages.dev', 'main.asha-money.pages.dev'])
    for (const path of ['/', '/entries?x=1', '/sw.js', '/assets/app.js', '/login', '/api/hook']) {
      const r = await ask(`https://${host}${path}`);
      assert.equal(r.status, 301, host + path);
      assert.equal(r.headers.get('location'), `https://money.example.com${path}`);
      assert.equal(await r.text(), '');
    }
  for (const path of ['/login', '/api/in', '/api/sync']) {
    const r = await ask(`https://asha-money.pages.dev${path}`, { method: 'POST', body: 'password=for+this+test', headers: { origin: 'https://asha-money.pages.dev' } });
    assert.equal(r.status, 421, path);
    assert.equal(r.headers.get('set-cookie'), null);
  }
});
test('without a domain the address of pages.dev is the real one, and only the others lead to it', async () => {
  const own = 'asha-money.pages.dev';
  assert.equal((await ask(`https://${own}/`, {}, own)).status, 401);
  assert.equal((await ask(`https://${own}/login`, {}, own)).status, 200);
  assert.equal((await ask(`https://3f2a1b.${own}/plan`, {}, own)).headers.get('location'), `https://${own}/plan`);
  // Before anything is set there is no address to lead to
  assert.equal((await ask(`https://${own}/login`, {}, '')).status, 200);
});
test('http leads to https, and the real address shows only the login to a stranger', async () => {
  const http = await ask('http://money.example.com/plan');
  assert.deepEqual([http.status, http.headers.get('location')], [301, 'https://money.example.com/plan']);
  const page = await ask('https://money.example.com/');
  assert.equal(page.status, 401);
  assert.match(await page.text(), /type="password"/);
  assert.equal((await ask('https://money.example.com/sw.js')).status, 401);
  assert.equal((await ask('https://money.example.com/api/in', { method: 'POST' })).status, 401);
  // A host that only looks like it is no other address of ours
  assert.equal((await ask('https://pages.dev.example/')).status, 401);
});
