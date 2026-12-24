import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join } from 'node:path';

const TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
};
/**
 * The finished app from `dist` on a server that a test can control: another version, logged out, or its own records.
 * Everything that the real server does is tested with the real one.
 */
export const finished = async (records: object[] = [], folder = 'dist') => {
  const state = { version: 'one', loggedOut: false, logout: false, asked: [] as string[] };
  const server = createServer((request, response) => {
    const path = new URL(request.url ?? '/', 'http://localhost').pathname;
    state.asked.push(path);
    const say = (status: number, type: string, body: string | Buffer, more: Record<string, string> = {}): void => {
      response.writeHead(status, { 'content-type': type, 'cache-control': 'no-store', ...more });
      response.end(body);
    };
    if (state.loggedOut) return say(401, 'text/html', '<!doctype html><form><input type="password"></form>');
    if (path === '/logout') return say(state.logout ? 200 : 500, 'text/plain', '');
    if (path === '/api/sync') return say(200, 'application/json', JSON.stringify({ seq: 1, records }));
    if (path.startsWith('/api/')) return say(404, 'text/plain', '');
    if (path === '/sw.js')
      return say(
        200,
        'text/javascript',
        readFileSync(join(folder, 'sw.js'), 'utf8').replace(/hisab-[0-9a-f]{10}|(["'`])[0-9a-f]{10}\1/, (m) => m.replace(/[0-9a-f]{10}/, state.version)),
      );
    const page = !extname(path);
    try {
      return say(200, TYPES[extname(path) || '.html'] ?? 'text/plain', readFileSync(join(folder, page ? 'index.html' : path)), page ? { 'x-hisab': 'app' } : {});
    } catch {
      return say(404, 'text/plain', '');
    }
  });
  await new Promise<void>((done) => server.listen(0, 'localhost', done));
  return {
    state,
    url: `http://localhost:${(server.address() as AddressInfo).port}`,
    close: () =>
      new Promise((done) => {
        server.close(done);
        server.closeAllConnections();
      }),
  };
};
