/** Puts this version online: `npm run deploy`. Checks and builds first. Make a backup before: `npm run backup`. */
import { putOnline, run, stop } from './cloud.ts';
import { needConfig, writeWrangler } from './config.ts';

const config = needConfig();
writeWrangler(config);
const [checked, built] = await Promise.all([run('scripts/check.ts', []), run('node_modules/vite/bin/vite.js', ['build', '--logLevel', 'warn'])]);
if (!checked.ok || !built.ok) stop('Nothing went online.');
await putOnline(config);
console.log('');
