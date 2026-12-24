/**
 * The version without a server, that anybody can use: only files, and what somebody types stays on their phone.
 * `npm run public` builds it into .public/dist. `npm run public -- --online` also puts it on the project named under "public" in hisab.config.json.
 */
import { cpSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { addresses, run, stop, wrangler } from './cloud.ts';
import { needConfig, readConfig } from './config.ts';

const online = process.argv.includes('--online');
const site = (online ? needConfig() : readConfig())?.public;
process.env.LOCAL = '1';
// Without the config file, as when Cloudflare builds it from GitHub, both can come from the settings of the project there
if (site) {
  process.env.HOME_ADDRESS = site.address;
  process.env.COUNTED_HOST = site.counted ? site.address : '';
}
// Cloudflare puts functions/ in front of the files by itself. That is the server of the private app, and this version has none
if (process.env.CF_PAGES === '1') rmSync('functions', { recursive: true, force: true });
rmSync('.public', { recursive: true, force: true });
if (!(await run('node_modules/vite/bin/vite.js', ['build', '--logLevel', 'warn'])).ok) stop('It could not be built.');
// Only this version has a file with its rules. Without it something else was built
if (!existsSync('.public/dist/_headers')) stop('That was not the version without a server. Nothing went online.');
console.log('Built into .public/dist');
if (online) {
  const config = needConfig();
  if (!site) stop('hisab.config.json has no "public": { "project": …, "address": … }.');
  else {
    // The private app and this one must never meet
    if (site.project === config.project || site.address === config.address) stop('That is your private project. Nothing went online.');
    if (!(await addresses(site.project))) stop(`There is no project ${site.project} yet.`, `npx wrangler pages project create ${site.project} --production-branch main`);
    // From a folder of its own: next to wrangler.jsonc and functions/ it would get the server and the database of the private app
    const folder = mkdtempSync(join(tmpdir(), 'hisab-public-'));
    cpSync('.public/dist', join(folder, 'dist'), { recursive: true });
    const { ok } = await wrangler(['pages', 'deploy', join(folder, 'dist'), '--cwd', folder, '--project-name', site.project, '--branch', 'main', '--commit-dirty=true']);
    rmSync(folder, { recursive: true, force: true });
    if (!ok) stop('That did not work. The message above says why.');
    console.log(`\nOnline: https://${site.address}\n`);
  }
}
process.exit(0);
