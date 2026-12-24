import type { Env } from './env.ts';
import { push, type Sent, vapid } from './push.ts';
import { ADD_NUDGES, CLEAR_NUDGES, DUE } from './sync-sql.ts';

/** Later than this a reminder is of no use. */
export const LATE = 30 * 60_000;
export const MOST = { nudges: 60, phones: 8 } as const;
/** The push servers of the browsers. Nothing else is ever called, whatever a phone sends. */
const HOSTS = /^([a-z0-9-]+\.)*(push\.apple\.com|googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;
export const isEndpoint = (text: unknown): text is string => {
  if (typeof text !== 'string' || text.length > 1000) return false;
  try {
    const url = new URL(text);
    return url.protocol === 'https:' && !url.port && HOSTS.test(url.hostname);
  } catch {
    return false;
  }
};
export const readTimes = (raw: string): number[] | null => {
  try {
    const list = JSON.parse(raw) as unknown;
    return Array.isArray(list) && list.length <= MOST.nudges && list.every((n) => Number.isSafeInteger(n) && n > 0) ? (list as number[]) : null;
  } catch {
    return null;
  }
};
const read = (raw: string | null): { endpoint?: unknown } | null => {
  try {
    return JSON.parse(raw ?? '') as { endpoint?: unknown };
  } catch {
    return null;
  }
};
const none = (status: number): Response => new Response(null, { status, headers: { 'cache-control': 'no-store' } });

export const remind = async (request: Request, env: Env, path: string, body: (most: number) => Promise<string | null>): Promise<Response> => {
  if (path === '/api/nudges') {
    if (request.method !== 'PUT') return none(405);
    const times = readTimes((await body(4_000)) ?? '');
    if (!times) return none(400);
    await env.DB.batch([env.DB.prepare(CLEAR_NUDGES), env.DB.prepare(ADD_NUDGES).bind(JSON.stringify(times))]);
    return none(204);
  }
  // Without the keys of `npm run setup` nothing can be sent
  if (!env.VAPID_PUBLIC || !env.VAPID_PRIVATE) return none(501);
  if (path === '/api/push/test') {
    if (request.method !== 'POST') return none(405);
    const sent = await toAll(env);
    return none(sent.includes('ok') ? 204 : 502);
  }
  if (request.method === 'GET') return Response.json({ key: env.VAPID_PUBLIC }, { headers: { 'cache-control': 'no-store' } });
  const endpoint = read(await body(2_000))?.endpoint;
  if (!isEndpoint(endpoint)) return none(400);
  if (request.method === 'PUT') {
    await env.DB.batch([
      env.DB.prepare('INSERT INTO subs (endpoint, at) VALUES (?1, ?2) ON CONFLICT (endpoint) DO UPDATE SET at = excluded.at').bind(endpoint, Date.now()),
      env.DB.prepare('DELETE FROM subs WHERE endpoint NOT IN (SELECT endpoint FROM subs ORDER BY at DESC LIMIT ?)').bind(MOST.phones),
    ]);
    return none(204);
  }
  if (request.method === 'DELETE') {
    await env.DB.prepare('DELETE FROM subs WHERE endpoint = ?').bind(endpoint).run();
    return none(204);
  }
  return none(405);
};

type Send = (endpoint: string) => Promise<Sent>;
const sender =
  (env: Env): Send =>
  async (endpoint) =>
    push(endpoint, await vapid(endpoint, `https://${env.ADDRESS || 'example.com'}`, { publicKey: env.VAPID_PUBLIC ?? '', privateKey: env.VAPID_PRIVATE ?? '' }), 'hisab');
/** Wakes every phone. One that ended its subscription is forgotten. */
export const toAll = async (env: Env, send: Send = sender(env)): Promise<Sent[]> => {
  const { results } = await env.DB.prepare('SELECT endpoint FROM subs').all<{ endpoint: string }>();
  return Promise.all(
    results.map(async ({ endpoint }) => {
      const sent = await send(endpoint).catch((): Sent => 'failed');
      if (sent === 'gone') await env.DB.prepare('DELETE FROM subs WHERE endpoint = ?').bind(endpoint).run();
      return sent;
    }),
  );
};
/** After a bank message arrived. Only when he wants it: the setting is one of his records. The phone knows the words. */
export const wakeForBank = async (env: Env, send?: Send): Promise<number> => {
  if (!env.VAPID_PRIVATE && !send) return 0;
  const row = await env.DB.prepare("SELECT data ->> '$.remind.on' AS a, data ->> '$.remind.bank' AS b FROM records WHERE id = 'settings:me' AND gone = 0").first<{
    a: number | null;
    b: number | null;
  }>();
  return row?.a && row.b ? (await toAll(env, send)).length : 0;
};
/** Every 15 minutes. Marks what is due first, so nothing is ever sent twice. */
export const onTimer = async (env: Env, at: number, send?: Send): Promise<number> => {
  const { results } = await env.DB.prepare(DUE).bind(at).all<{ at: number }>();
  if (!env.VAPID_PRIVATE || !results.some((n) => n.at > at - LATE)) return 0;
  return (await toAll(env, send)).length;
};
