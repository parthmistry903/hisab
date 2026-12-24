import { execFileSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { writeWrangler } from '../../scripts/config.ts';

const wrangler = 'node_modules/.bin/wrangler';
const env = { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' };

/** Starts the real server of Cloudflare Pages with an empty database. Without `site` it serves a small stand-in for the app. */
export const start = async (port: number, dir: string, vars: string[], site = join(dir, 'site')) => {
  // Two tests on one port would talk to one server, and fail somewhere else much later
  const taken = await fetch(`http://localhost:${port}/`).then(
    () => true,
    () => false,
  );
  if (taken) throw new Error(`port ${port} is used by another test`);
  mkdirSync(join(dir, 'site/assets'), { recursive: true });
  cpSync('public', join(dir, 'site'), { recursive: true });
  writeFileSync(join(dir, 'site/index.html'), '<!doctype html><title>Hisab</title>THE APP');
  writeFileSync(join(dir, 'site/assets/app-1234.js'), 'let secret');
  writeFileSync(join(dir, 'site/sw.js'), 'let files');
  writeWrangler();
  execFileSync(wrangler, ['d1', 'migrations', 'apply', 'DB', '--local', '--persist-to', join(dir, 'db')], { stdio: 'ignore', env });
  const args = ['pages', 'dev', site, '--port', String(port), '--inspector-port', String(port + 500), '--persist-to', join(dir, 'db')];
  // DEV lets a test say which address it comes from. A test can switch it off again
  const all = { DEV: '1', ...Object.fromEntries(vars.map((v) => [v.slice(0, v.indexOf('=')), v.slice(v.indexOf('=') + 1)])) };
  const server = spawn(wrangler, [...args, ...Object.entries(all).flatMap(([k, v]) => ['--binding', `${k}=${v}`])], { stdio: 'ignore', env });
  for (let i = 0; i < 150; i++) {
    if (
      await fetch(`http://localhost:${port}/login`).then(
        (r) => r.ok,
        () => false,
      )
    )
      return server;
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('the Worker did not start');
};
export const stop = async (server: Awaited<ReturnType<typeof start>>): Promise<void> => {
  const gone = new Promise((r) => server.once('exit', r));
  server.kill('SIGINT');
  await gone;
};
