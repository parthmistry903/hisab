import type { Env } from './env.ts';

const COOKIE = '__Host-session';
/** Browsers keep a cookie for 400 days at most. So he logs in about once a year. */
const YEAR = 400 * 86_400;
const HOUR = 3_600_000;
/** Wrong passwords allowed in one hour: from one place, and from everybody together. */
export const TRIES = { own: 5, all: 40 } as const;

const text = new TextEncoder();
const hex = (b: ArrayBuffer | Uint8Array): string => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const sign = async (key: string | Uint8Array<ArrayBuffer>, message: string): Promise<string> => {
  const k = await crypto.subtle.importKey('raw', typeof key === 'string' ? text.encode(key) : key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', k, text.encode(message)));
};
/** Compares scrambled copies, so the time it takes says nothing about the password. */
const same = async (a: string, b: string): Promise<boolean> => {
  const key = crypto.getRandomValues(new Uint8Array(32));
  return (await sign(key, a)) === (await sign(key, b));
};
/** An IPv6 home has endless addresses, so the first half counts as one place. */
const placeOf = (ip: string): string => (ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip);

const tokenOf = (request: Request): string => /(?:^|;\s*)__Host-session=([0-9a-f]{64})(?:;|$)/.exec(request.headers.get('cookie') ?? '')?.[1] ?? '';
const cookie = (token: string, age: number): string => `${COOKIE}=${token}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;

export const isOwner = async (request: Request, env: Env, now = Date.now()): Promise<boolean> => {
  const token = tokenOf(request);
  if (!env.PASSWORD || !token) return false;
  const row = await env.DB.prepare('SELECT 1 ok FROM sessions WHERE token = ? AND expires > ?')
    .bind(await sign(env.PASSWORD, token), now)
    .first();
  return row !== null;
};

export type Answer = { ok: true; cookie: string } | { ok: false; why: 'wrong' | 'wait' };

export const logIn = async (given: string, env: Env, ip: string, now = Date.now()): Promise<Answer> => {
  if (!env.PASSWORD) return { ok: false, why: 'wrong' };
  // Scrambled with the password, so the database never holds an address
  const who = (await sign(env.PASSWORD, `place:${placeOf(ip)}`)).slice(0, 24);
  const id = hex(crypto.getRandomValues(new Uint8Array(16)));
  // Written down before it is checked, so many guesses at the same moment are all counted
  const [, , counted] = await env.DB.batch<{ own: number; everyone: number }>([
    env.DB.prepare('DELETE FROM attempts WHERE ts < ?').bind(now - HOUR),
    env.DB.prepare('INSERT INTO attempts (id, ts, who) SELECT ?1, ?2, ?3 WHERE (SELECT count(*) FROM attempts) < 500').bind(id, now, who),
    env.DB.prepare('SELECT count(*) FILTER (WHERE who = ?) own, count(*) everyone FROM attempts').bind(who),
  ]);
  const { own = Infinity, everyone = Infinity } = counted?.results[0] ?? {};
  if (own > TRIES.own || everyone > TRIES.all) return { ok: false, why: 'wait' };
  if (!(await same(given, env.PASSWORD))) return { ok: false, why: 'wrong' };

  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  await env.DB.batch([
    env.DB.prepare('DELETE FROM attempts WHERE who = ?').bind(who),
    env.DB.prepare('DELETE FROM sessions WHERE expires < ?').bind(now),
    env.DB.prepare('INSERT INTO sessions (token, expires) VALUES (?, ?)').bind(await sign(env.PASSWORD, token), now + YEAR * 1000),
  ]);
  return { ok: true, cookie: cookie(token, YEAR) };
};

export const logOut = async (request: Request, env: Env): Promise<string> => {
  const token = tokenOf(request);
  if (token && env.PASSWORD)
    await env.DB.prepare('DELETE FROM sessions WHERE token = ?')
      .bind(await sign(env.PASSWORD, token))
      .run();
  return cookie('', 0);
};

const SAY = { '': '', wrong: 'That password is wrong.', wait: 'Too many wrong tries. Wait an hour.' } as const;
/** Says nothing about what is behind it. It has the icon and the manifest, because he saves the app to the Home Screen from here. */
export const loginPage = (say: keyof typeof SAY): string => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="#eff0f4">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="Hisab">
<title>Hisab</title>
<link rel="manifest" href="/manifest.webmanifest">
<link rel="icon" href="/icons/mark.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/icons/icon-180.png">
<link rel="stylesheet" href="/login.css">
</head>
<body>
<form method="post" action="/login">
<img src="/icons/mark.svg" alt="Hisab" width="76" height="76">
<input class="hide" type="text" name="username" value="hisab" autocomplete="username" tabindex="-1" aria-hidden="true" readonly>
<label for="password">Password</label>
<input id="password" name="password" type="password" autocomplete="current-password" maxlength="200" required${say ? ' aria-describedby="say" aria-invalid="true"' : ''}>
<p id="say" role="alert">${SAY[say]}</p>
<button type="submit">Open</button>
<p class="tab">On an iPhone: tap Share, then Add to Home Screen, and log in there.</p>
</form>
</body>
</html>
`;
