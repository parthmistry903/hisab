/**
 * The page (Vite) and the server (Cloudflare Pages on this computer) together. Both end together.
 * The browser tests start a second pair with other ports and an empty database.
 */
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { writeWrangler } from './config.ts';
import { PORTS } from './ports.ts';

const { PAGE = String(PORTS.page), API = String(PORTS.api), DATA = '.wrangler/state' } = process.env;
const env = { ...process.env, CI: '1', PAGE, API, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' };
const bin = 'node_modules/.bin/';
mkdirSync('dist', { recursive: true });
writeWrangler();
execFileSync(`${bin}wrangler`, ['d1', 'migrations', 'apply', 'DB', '--local', '--persist-to', DATA], { env, stdio: ['ignore', 'ignore', 'inherit'] });
const both = [
  spawn(`${bin}vite`, ['--port', PAGE, '--strictPort', '--bypass-lock'], { env, stdio: 'inherit' }),
  spawn(`${bin}wrangler`, ['pages', 'dev', 'dist', '--port', API, '--inspector-port', String(Number(API) + 500), '--persist-to', DATA, '--binding', 'DEV=1'], {
    env,
    stdio: 'inherit',
  }),
];
const stop = (): void => {
  for (const p of both) p.kill('SIGINT');
};
for (const p of both) p.on('exit', stop);
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
