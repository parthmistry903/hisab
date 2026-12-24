import { bankMessage, hook } from './bank.ts';
import type { Env } from './env.ts';
import { headers } from './headers.ts';
import { isOwner, logIn, loginPage, logOut } from './login.ts';
import { remind } from './remind.ts';
import { LIMIT, readAsk, sync } from './sync.ts';

/** Files anybody may load, because the login page and the Home Screen icon need them. Everything else is private. */
const OPEN = /^\/(manifest\.webmanifest|login\.css|fonts\/anek(-rupee)?\.woff2|silk\/calm\.webp|icons\/[a-z0-9-]+\.(png|svg))$/;
/** Built files carry a hash in their name, so they never change. */
const HASHED = /^\/assets\//;

/** Pages have no dot in their name, files do. */
const isPage = (path: string): boolean => !path.startsWith('/api/') && !/\.[a-z0-9]+$/i.test(path);

const HEADERS = { ...headers(), 'x-robots-tag': 'noindex, nofollow' };

/** The form of the login: a name and a password of 200 characters, also when every one of them needs nine bytes. */
const LOGIN = 4_000;
/** no-transform: Cloudflare can put its own analytics script into a page on the way, and nothing of others belongs here. */
const PAGE = 'no-store, no-transform';
const HTML = { 'content-type': 'text/html; charset=utf-8', 'cache-control': PAGE } as const;
const empty = (status: number): Response => new Response(null, { status, headers: { 'cache-control': 'no-store' } });
const json = (data: unknown): Response => Response.json(data, { headers: { 'cache-control': 'no-store' } });
const page = (say: Parameters<typeof loginPage>[0], status: number): Response => new Response(loginPage(say), { status, headers: HTML });

const file = async (request: Request, env: Env, path: string, cache: string): Promise<Response> => {
  const found = await env.ASSETS.fetch(new Request(new URL(path, request.url), { headers: request.headers }));
  // Pages answers a file that does not exist with the app. A script that is suddenly a page would break the phone
  if (!isPage(path) && !path.endsWith('.html') && found.headers.get('content-type')?.startsWith('text/html')) return empty(404);
  const answer = new Response(found.body, found);
  answer.headers.set('cache-control', cache);
  return answer;
};
/** Reads at most `most` bytes, so nobody can send a huge body. It counts while reading, because a length in the header is only a promise. */
const body = async (request: Request, most: number): Promise<string | null> => {
  if (Number(request.headers.get('content-length') ?? 0) > most) return null;
  if (!request.body) return '';
  const words = new TextDecoder();
  let raw = '';
  let size = 0;
  for await (const part of request.body as unknown as AsyncIterable<Uint8Array>) {
    size += part.byteLength;
    if (size > most) return null;
    raw += words.decode(part, { stream: true });
  }
  return raw + words.decode();
};

const api = async (request: Request, env: Env, path: string): Promise<Response> => {
  if (path === '/api/sync') {
    if (request.method !== 'POST') return empty(405);
    const raw = await body(request, LIMIT.bytes);
    if (raw === null) return empty(413);
    const ask = readAsk(raw);
    return ask ? json(await sync(env.DB, ask)) : empty(400);
  }
  if (path === '/api/hook') return hook(request, env);
  if (/^\/api\/(push|push\/test|nudges)$/.test(path)) return remind(request, env, path, (most) => body(request, most));
  return empty(404);
};

const answer = async (request: Request, env: Env): Promise<Response> => {
  const url = new URL(request.url);
  const path = url.pathname;
  // What the phone keeps belongs to an address, so there must never be a second one with other data. Cloudflare gives every version one of its own
  if (env.ADDRESS && url.hostname !== env.ADDRESS && url.hostname.endsWith('.pages.dev')) {
    // Nothing is taken here, also no password and no bank message. A page leads to the right address
    if (request.method !== 'GET' && request.method !== 'HEAD') return empty(421);
    return Response.redirect(`https://${env.ADDRESS}${url.pathname}${url.search}`, 301);
  }
  // The password must never travel in the open. Only this computer may use plain http
  if (url.protocol === 'http:' && url.hostname !== 'localhost') {
    url.protocol = 'https:';
    return Response.redirect(url.href, 301);
  }
  const reads = request.method === 'GET' || request.method === 'HEAD';
  // The iPhone Shortcut comes with its own key and without a login. It can only add, never read
  if (path === '/api/in') return bankMessage(request, env, (most) => body(request, most));
  // Another website must never be able to change something here
  if (!reads && request.headers.get('origin') !== url.origin) return empty(403);
  if (reads && OPEN.test(path)) return file(request, env, path, 'public, max-age=86400');

  const here = env.DEV === '1' && url.hostname === 'localhost' && !env.PASSWORD;
  if (path === '/login' && request.method === 'POST') {
    const form = await body(request, LOGIN);
    if (form === null) return empty(413);
    const given = new URLSearchParams(form).get('password') ?? '';
    const ip = request.headers.get('cf-connecting-ip') ?? '';
    const result = await logIn(given.slice(0, 200), env, env.DEV === '1' ? (request.headers.get('x-ip') ?? ip) : ip);
    if (!result.ok) return page(result.why, result.why === 'wait' ? 429 : 401);
    return new Response(null, { status: 303, headers: { location: '/', 'set-cookie': result.cookie, 'cache-control': 'no-store' } });
  }
  if (path === '/logout' && request.method === 'POST') return new Response(null, { status: 204, headers: { 'set-cookie': await logOut(request, env) } });

  if (!here && !(await isOwner(request, env))) return reads && isPage(path) ? page('', path === '/login' ? 200 : 401) : empty(401);
  if (path === '/login') return Response.redirect(`${url.origin}/`, 303);
  if (path.startsWith('/api/')) return api(request, env, path);
  if (!reads) return empty(405);
  if (HASHED.test(path)) return file(request, env, path, 'private, max-age=31536000, immutable');
  if (!isPage(path)) return file(request, env, path, 'no-cache');
  // Every other address is a page of the app. The header tells the service worker that this really is the app
  const app = await file(request, env, '/', PAGE);
  app.headers.set('x-hisab', 'app');
  return app;
};

/** Everything that comes in goes through here, also every file, because the app itself is private. */
export const handle = async (request: Request, env: Env): Promise<Response> => {
  const made = await answer(request, env);
  const out = new Response(made.body, made);
  for (const [name, value] of Object.entries(HEADERS)) out.headers.set(name, value);
  return out;
};
