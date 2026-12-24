/** Saves the live database next to the repository, never inside it: `npm run backup`. */
import { mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stop, wrangler } from './cloud.ts';
import { needConfig, writeWrangler } from './config.ts';

const config = needConfig();
writeWrangler(config);
const folder = fileURLToPath(new URL('../../BACKUP/', import.meta.url));
const name = `${config.database}-${new Date().toISOString().slice(0, 16).replace(':', '')}.sql`;
mkdirSync(folder, { recursive: true });
const { ok, out } = await wrangler(['d1', 'export', 'DB', '--remote', '--skip-confirmation', '--output', join(folder, name)], { quiet: true });
if (!ok) stop('The backup did not work. Cloudflare says:', out);
console.log(`Backup: ${join(folder, name)}, ${Math.round(statSync(join(folder, name)).size / 1024)} KB`);
