import { type Inbox, readMessage, toInbox } from '../src/money/index.ts';
import type { Env } from './env.ts';
import { wakeForBank } from './remind.ts';
import { NEXT, SAVE } from './sync-sql.ts';

/** The key of the iPhone Shortcut opens only this one door: it can add a bank message and read nothing. */
export const MOST = { signs: 4_000, perHour: 60 } as const;
const HOUR = 3_600_000;
/** The same amount and shop within this time is the same payment, told twice. */
const TWICE = 10 * 60_000;

const text = new TextEncoder();
const scramble = async (key: string): Promise<string> =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', text.encode(key)))].map((b) => b.toString(16).padStart(2, '0')).join('');
const none = (status: number): Response => new Response(null, { status, headers: { 'cache-control': 'no-store' } });
const json = (data: unknown): Response => Response.json(data, { headers: { 'cache-control': 'no-store' } });
/** One line that the Shortcut can show. It never repeats the message. */
const say = (words: string, status = 200): Response =>
  new Response(`${words}\n`, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });

/** `/api/hook`, only with the login: is there a key, make one, delete it. There is one key at a time, and it is shown once. */
export const hook = async (request: Request, env: Env, now = Date.now()): Promise<Response> => {
  if (request.method === 'GET') {
    const row = await env.DB.prepare('SELECT made, used FROM hooks').first<{ made: number; used: number | null }>();
    // Only the hour of the last message is known, that is enough to see that it works
    return json({ made: row?.made ?? null, used: row?.used ? Math.floor(row.used / 100) * HOUR : null });
  }
  if (request.method === 'POST') {
    const key = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
      .replaceAll('+', '-')
      .replaceAll('/', '_')
      .replace(/=+$/, '');
    await env.DB.batch([env.DB.prepare('DELETE FROM hooks'), env.DB.prepare('INSERT INTO hooks (token, made) VALUES (?, ?)').bind(await scramble(key), now)]);
    return json({ key, made: now });
  }
  if (request.method === 'DELETE') {
    await env.DB.prepare('DELETE FROM hooks').run();
    return none(204);
  }
  return none(405);
};

/** `{ "text": … }` as the Shortcut sends it, `"via": "mail"` for an e-mail. Plain text works too. */
const partsOf = (raw: string): { words: string; via: Inbox['via'] } | null => {
  if (!raw.trimStart().startsWith('{')) return { words: raw, via: 'sms' };
  try {
    const { text: words, via } = JSON.parse(raw) as { text?: unknown; via?: unknown };
    return typeof words === 'string' ? { words, via: via === 'mail' ? 'mail' : 'sms' } : null;
  } catch {
    return { words: raw, via: 'sms' };
  }
};
const clean = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, '');

/** `POST /api/in` with one message of the bank. Nothing of it is ever written into a log. */
export const bankMessage = async (request: Request, env: Env, body: (most: number) => Promise<string | null>, now = Date.now()): Promise<Response> => {
  if (request.method !== 'POST') return none(405);
  const key = /^Bearer\s+([\w-]{20,100})$/i.exec(request.headers.get('authorization') ?? '')?.[1];
  if (!key) return say('The key is missing.', 401);
  // Counts and checks in one step. `used` holds the hour and how often: 60 in one hour is far more than any day brings
  const row = await env.DB.prepare(
    `UPDATE hooks SET used = CASE WHEN used / 100 = ?2 THEN used + 1 ELSE ?2 * 100 + 1 END
     WHERE token = ?1 AND (used IS NULL OR used / 100 <> ?2 OR used % 100 < ${MOST.perHour}) RETURNING used`,
  )
    .bind(await scramble(key), Math.floor(now / HOUR))
    .first();
  if (!row) {
    const known = await env.DB.prepare('SELECT 1 ok FROM hooks WHERE token = ?')
      .bind(await scramble(key))
      .first();
    return known ? say('Too many messages this hour.', 429) : say('This key does not work.', 401);
  }
  // In bytes: a sign of Hindi or Gujarati takes three, and the JSON around the words a little more
  const raw = await body(MOST.signs * 4);
  if (raw === null) return say('This message is too long.', 413);
  const given = partsOf(raw);
  if (!given) return say('The message is missing.', 400);
  const { words, via } = given;
  if (words.length > MOST.signs) return say('This message is too long.', 413);
  const m = readMessage(words, now);
  if (!m) return say('Not a payment. Nothing was saved.');

  const x: Inbox = toInbox(m, words, now, via);
  // With the number of the bank the same payment has the same key, also when he has handled it already
  const id = m.ref ?? `${now.toString(36)}${clean(m.who ?? '').slice(0, 12)}`;
  const { results } = await env.DB.prepare("SELECT id, data FROM records WHERE id = ?1 OR id = ?2 OR (id LIKE 'inbox:%' AND data ->> '$.time' > ?3)")
    .bind(`inbox:${id}`, `entry:${id}`, now - TWICE)
    .all<{ id: string; data: string }>();
  const twice = results.some((r) => {
    if (r.id === `inbox:${id}` || r.id === `entry:${id}`) return true;
    const y = JSON.parse(r.data) as Inbox;
    // Two different numbers are two payments, even of the same amount
    if (x.ref && y.ref) return false;
    return y.paise === x.paise && y.dir === x.dir && (!x.who || !y.who || clean(x.who) === clean(y.who));
  });
  if (twice) return say('Already there.');
  await env.DB.batch([env.DB.prepare(NEXT), env.DB.prepare(SAVE).bind(JSON.stringify([{ id: `inbox:${id}`, data: x, at: now, gone: 0 }]))]);
  // The reminder is extra. If it cannot be sent, the payment is saved anyway
  await wakeForBank(env).catch(() => 0);
  return say(`Saved: ₹${x.paise / 100}${x.who ? ` ${x.who}` : ''}`);
};
