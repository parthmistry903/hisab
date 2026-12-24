/** A stand-in for wrangler with an account of its own in a file. It writes down everything it is asked. */
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';

const FILE = process.env.HISAB_ACCOUNT;
const before = readFileSync(FILE, 'utf8');
const account = JSON.parse(before);
const args = process.argv.slice(2);
const said = args.join(' ');
const input = said.includes('secret bulk') ? readFileSync(0, 'utf8') : '';
const after = (flag) => args[args.indexOf(flag) + 1];
const end = (out = '', code = 0) => {
  // Several can run at the same moment, so one that only reads must not write
  appendFileSync(`${FILE}.asked`, `${said}\n`);
  if (JSON.stringify(account) !== before) writeFileSync(FILE, JSON.stringify(account));
  console.log(out);
  process.exit(code);
};
if (account.failOnce && said.startsWith(account.failOnce)) {
  account.failOnce = '';
  end('An unknown error happened. [code: 8000000]', 1);
}
if (said === 'whoami --json') end('{}', account.loggedIn ? 0 : 1);
if (said === 'login') {
  account.loggedIn = true;
  end();
}
if (said === 'd1 list --json') end(JSON.stringify(account.databases));
if (said.startsWith('d1 create')) {
  if (account.databases.some((d) => d.name === args[2])) end('already exists', 1);
  account.databases.push({ name: args[2], uuid: `id-of-${args[2]}` });
}
if (said === 'pages project list --json') end(JSON.stringify(account.projects));
if (said.startsWith('pages project create')) account.projects.push({ 'Project Name': args[3], 'Project Domains': `${args[3]}${account.taken ? '-x7k' : ''}.pages.dev` });
if (said.startsWith('pages secret bulk')) {
  if (!account.projects.some((p) => p['Project Name'] === after('--project-name'))) end('no such project', 1);
  Object.assign(account.app, JSON.parse(input));
}
if (said.startsWith('pages secret list')) end(Object.keys(account.app).join('\n'));
if (said.startsWith('secret bulk')) Object.assign(account.bell, JSON.parse(input));
if (said.startsWith('secret list')) end(JSON.stringify(Object.keys(account.bell).map((name) => ({ name }))));
if (said.startsWith('d1 export')) writeFileSync(after('--output'), 'CREATE TABLE records;');
end();
