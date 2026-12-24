/** Brings your own Hisab to the newest version: `npm run update`. A backup first, and nothing goes online when a check fails. */
import { execFileSync, execSync } from 'node:child_process';
import { run, stop } from './cloud.ts';
import { needConfig } from './config.ts';

const git = (...args: string[]): string => execFileSync('git', args, { encoding: 'utf8' }).trim();
needConfig();
if (git('status', '--porcelain')) stop('You changed files here. Commit them first, or take them back, so an update cannot mix with them.');
if (!(await run('scripts/backup.ts', [])).ok) stop('Without a backup nothing is changed.');
const before = git('rev-parse', 'HEAD');
try {
  execSync('git pull --rebase --quiet', { stdio: 'inherit' });
} catch {
  stop('Your own changes and the new version do not fit together.', 'git rebase --abort brings everything back as it was.');
}
if (before === git('rev-parse', 'HEAD')) console.log('This is the newest version already. It is put online once more.');
else {
  console.log(git('log', '--format=  %s', `${before}..HEAD`));
  execSync('npm install --no-audit --no-fund --silent', { stdio: 'inherit' });
}
// A new process, because the scripts themselves may be new
if (!(await run('scripts/deploy.ts', [])).ok) stop('The update is on this computer but not online. Your app runs the old version.');
