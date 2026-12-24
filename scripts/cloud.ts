/** The few things the scripts ask of Cloudflare, all through its own tool, wrangler. */
import { spawn } from 'node:child_process';
import type { Config } from './config.ts';

/** A test puts a stand-in here. */
const WRANGLER = process.env.HISAB_WRANGLER ?? 'node_modules/wrangler/bin/wrangler.js';

export interface Done {
  ok: boolean;
  out: string;
}
/** Runs a program of node. `quiet` keeps what it says and shows nothing. `secrets` go in through its input, never as an argument, where other programs could read them. */
export const run = (file: string, args: readonly string[], { quiet = false, secrets }: { quiet?: boolean; secrets?: object } = {}): Promise<Done> =>
  new Promise((done) => {
    const show = quiet ? 'pipe' : 'inherit';
    const env = { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' };
    const child = spawn(process.execPath, [file, ...args], { env, stdio: [secrets ? 'pipe' : 'inherit', show, show] });
    let out = '';
    child.stdout?.on('data', (d) => (out += d));
    child.stderr?.on('data', (d) => (out += d));
    child.stdin?.end(JSON.stringify(secrets));
    child.on('close', (code) => done({ ok: code === 0, out }));
  });
/** A list when a part of it can have spaces, like the name of a folder. */
export const wrangler = (args: string | readonly string[], options?: Parameters<typeof run>[2]): Promise<Done> =>
  run(WRANGLER, typeof args === 'string' ? args.split(' ') : args, options);

/** Ends the script with what went wrong. */
export const stop = (words: string, more = ''): never => {
  console.error(`\n${words}\n${more.trim() ? `\n${more.trim()}\n` : ''}`);
  process.exit(1);
};
/** Runs it, and stops everything when it fails. Cloudflare sometimes answers a good question with an error, so it is asked twice. */
export const must = async (words: string, args: string, secrets?: object): Promise<string> => {
  process.stdout.write(`${words} … `);
  for (let i = 0; ; i++) {
    const { ok, out } = await wrangler(args, { quiet: true, ...(secrets ? { secrets } : {}) });
    if (ok) {
      console.log('done');
      return out;
    }
    if (i) stop('That did not work. Cloudflare says:', out);
  }
};
const list = async <T>(args: string): Promise<T[]> => {
  const { ok, out } = await wrangler(args, { quiet: true });
  const from = out.indexOf('[');
  if (!ok || from < 0) stop('Cloudflare did not answer. It says:', out);
  return JSON.parse(out.slice(from, out.lastIndexOf(']') + 1)) as T[];
};

export const databaseId = async (name: string): Promise<string | undefined> => (await list<{ uuid: string; name: string }>('d1 list --json')).find((d) => d.name === name)?.uuid;
/** All addresses of a project, its own `pages.dev` first. Undefined when there is no such project. */
export const addresses = async (project: string): Promise<string[] | undefined> =>
  (await list<Record<string, string>>('pages project list --json'))
    .find((p) => p['Project Name'] === project)
    ?.['Project Domains']?.split(',')
    .map((d) => d.trim());

/** Everything that has to be there after a change: tables, the app, the bell. */
export const putOnline = async (config: Config, { bell = true } = {}): Promise<void> => {
  console.log(`\nThis goes to the project ${config.project}, https://${config.address}`);
  await must('Tables', 'd1 migrations apply DB --remote');
  if (bell) await must('Bell', 'deploy --config bell/wrangler.jsonc');
  await must('App', 'pages deploy --branch main --commit-dirty=true');
};
