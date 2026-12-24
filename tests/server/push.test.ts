import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeKeys, vapid } from '../../server/push.ts';

const bytes = (s: string) => Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));

test('the token is signed for the right server and can be checked with the public key', async () => {
  const keys = await makeKeys();
  const now = Date.UTC(2026, 11, 24);
  const header = await vapid('https://web.push.apple.com/abc', 'https://example.com', keys, now);
  const [, token = '', k] = /^vapid t=([^,]+), k=(.+)$/.exec(header) ?? [];
  assert.equal(k, keys.publicKey);
  assert.equal(bytes(keys.publicKey).length, 65);
  const [head = '', body = '', signature = ''] = token.split('.');
  assert.deepEqual(JSON.parse(atob(body)), { aud: 'https://web.push.apple.com', exp: now / 1000 + 43_200, sub: 'https://example.com' });
  const key = await crypto.subtle.importKey('raw', bytes(keys.publicKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, bytes(signature), new TextEncoder().encode(`${head}.${body}`)));
});
