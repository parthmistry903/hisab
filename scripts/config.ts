/**
 * What belongs to one owner and never to the code: the names on Cloudflare and the address. It is in `hisab.config.json`, which is
 * not in git, and `npm run setup` writes it. Cloudflare wants its own files, so they are written from it before every use.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export interface Config {
  /** The Pages project. */
  project: string;
  /** The one address of the app, without https. Every other address leads to it. */
  address: string;
  database: string;
  databaseId: string;
  /** The tiny Worker with the timer. */
  bell: string;
  /** Only for somebody who also puts the version without a server online. */
  public?: {
    project: string;
    address: string;
    /** True when `/v/v.js` on that address counts visits to the sample. */
    counted?: boolean;
  };
}
const at = (file: string): string => fileURLToPath(new URL(`../${file}`, import.meta.url));
const FILE = at('hisab.config.json');
const read = (file: string): Config => JSON.parse(readFileSync(file, 'utf8')) as Config;

export const readConfig = (): Config | null => (existsSync(FILE) ? read(FILE) : null);
/** For everything that only makes sense with a project of your own. */
export const needConfig = (): Config => {
  const config = readConfig();
  if (config) return config;
  console.error('There is no hisab.config.json yet. Run this first: npm run setup');
  process.exit(1);
};

const DATE = '2026-12-01';
/** Written only when something is different, because many tests start at the same moment. */
const write = (file: string, data: object): void => {
  const text = `// Written by scripts/config.ts from hisab.config.json. Changes here are lost\n${JSON.stringify(data, null, 2)}\n`;
  if (!existsSync(file) || readFileSync(file, 'utf8') !== text) writeFileSync(file, text);
};
export const writeWrangler = (config: Config = readConfig() ?? read(at('hisab.config.example.json'))): void => {
  const database = { binding: 'DB', database_name: config.database, database_id: config.databaseId };
  const vars = { ADDRESS: config.address };
  // The files in dist, and functions/ in front of all of them
  write(at('wrangler.jsonc'), {
    name: config.project,
    pages_build_output_dir: './dist',
    compatibility_date: DATE,
    vars,
    d1_databases: [{ ...database, migrations_dir: 'migrations' }],
  });
  // Pages has no timer. This Worker is only the bell: it looks every 15 minutes if a reminder is due
  write(at('bell/wrangler.jsonc'), {
    name: config.bell,
    main: 'index.ts',
    compatibility_date: DATE,
    workers_dev: false,
    preview_urls: false,
    vars,
    d1_databases: [database],
    triggers: { crons: ['*/15 * * * *'] },
  });
};
export const saveConfig = (config: Config): void => {
  writeFileSync(FILE, `${JSON.stringify(config, null, 2)}\n`);
  writeWrangler(config);
};
if (import.meta.main) writeWrangler();
