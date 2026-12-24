/** Ends a step: takes the newest main, checks everything together, and only then pushes. `npm run land`. */
import { execFileSync } from 'node:child_process';

const git = (...args: string[]): string => execFileSync('git', args, { encoding: 'utf8' }).trim();
const show = (command: string, ...args: string[]): unknown => execFileSync(command, args, { stdio: 'inherit' });
if (git('status', '--porcelain')) {
  console.error('There are changes without a commit. Commit them first.');
  process.exit(1);
}
for (let i = 0; i < 3; i++) {
  const before = git('rev-parse', 'HEAD:package-lock.json');
  show('git', 'pull', '--rebase', '--quiet', 'origin', 'main');
  if (git('rev-parse', 'HEAD:package-lock.json') !== before) show('npm', 'install', '--no-audit', '--no-fund');
  show('npm', 'run', '--silent', 'check');
  try {
    show('git', 'push', '--quiet', 'origin', 'HEAD:main');
    console.log(`Landed ${git('log', '-1', '--format=%h %s')}`);
    process.exit(0);
  } catch {
    console.log('Somebody pushed in the meantime. Once more.');
  }
}
process.exit(1);
