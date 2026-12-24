/** Plain JavaScript, because an old Node cannot even read the other scripts. */
import { existsSync } from 'node:fs';

const [major = 0] = process.versions.node.split('.').map(Number);
if (major < 24) {
  console.error(`\nHisab needs Node 24 or newer, and this is ${process.versions.node}. Get it from https://nodejs.org, then try again.\n`);
  process.exit(1);
}
if (!existsSync('node_modules/wrangler')) {
  console.error('\nSome packages are missing. Run this first: npm install\n');
  process.exit(1);
}
