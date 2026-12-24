import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, test } from 'node:test';

/**
 * `npm run setup` from an empty folder, with a stand-in for Cloudflare. It runs in a copy, so a test can never write into the
 * config of the owner who runs it.
 */
interface Account {
  loggedIn: boolean;
  taken: boolean;
  failOnce: string;
  databases: { name: string; uuid: string }[];
  projects: Record<string, string>[];
  app: Record<string, string>;
  bell: Record<string, string>;
}
const made: string[] = [];
after(() => {
  for (const dir of made) rmSync(dir, { recursive: true, force: true });
});
const PASSWORD = 'only for this test';
const fresh = (start: Partial<Account> = {}) => {
  const top = mkdtempSync(join(tmpdir(), 'hisab setup-'));
  made.push(top);
  const dir = join(top, 'hisab');
  const skip = /^(node_modules|dist|\.git|\.shots|\.wrangler|\.public|test-results|hisab\.config\.json|wrangler\.jsonc)$/;
  for (const f of readdirSync('.')) if (!skip.test(f)) cpSync(f, join(dir, f), { recursive: true, filter: (s) => !s.endsWith('bell/wrangler.jsonc') });
  symlinkSync(resolve('node_modules'), join(dir, 'node_modules'));
  const file = join(top, 'account.json');
  writeFileSync(file, JSON.stringify({ loggedIn: true, taken: false, failOnce: '', databases: [], projects: [], app: {}, bell: {}, ...start } satisfies Account));
  return {
    dir,
    top,
    account: () => ({ ...(JSON.parse(readFileSync(file, 'utf8')) as Account), asked: readFileSync(`${file}.asked`, 'utf8').trim().split('\n') }),
    change: (part: Partial<Account>) => writeFileSync(file, JSON.stringify({ ...(JSON.parse(readFileSync(file, 'utf8')) as Account), ...part })),
    config: () => JSON.parse(readFileSync(join(dir, 'hisab.config.json'), 'utf8')) as Record<string, string>,
    run: (args: string[], typed: string[] = []) =>
      new Promise<{ code: number | null; out: string }>((done) => {
        const env = { ...process.env, HISAB_WRANGLER: join(dir, 'tests/setup/wrangler.js'), HISAB_ACCOUNT: file };
        const child = spawn('node', ['scripts/setup.ts', ...args], { cwd: dir, env });
        let out = '';
        child.stdout.on('data', (d) => (out += d));
        child.stderr.on('data', (d) => (out += d));
        child.stdin.end(typed.map((t) => `${t}\n`).join(''));
        child.on('close', (code) => done({ code, out }));
      }),
  };
};
const count = (a: { asked: string[] }, start: string): number => a.asked.filter((x) => x.startsWith(start)).length;

test('one command makes everything, and a second time it repairs', async () => {
  const s = fresh({ loggedIn: false, taken: true, failOnce: 'pages project create' });
  const first = await s.run([], ['No Good!', 'asha-money', 'short', PASSWORD, 'another one', PASSWORD, PASSWORD]);
  assert.equal(first.code, 0, first.out);
  assert.match(first.out, /does not work as an address/);
  assert.match(first.out, /That has 5 characters/);
  assert.match(first.out, /They were not the same/);
  assert.match(first.out, /https:\/\/asha-money-x7k\.pages\.dev/, 'the real address, also when the name was taken');
  assert.ok(!first.out.includes(PASSWORD), 'the password is never shown');
  assert.deepEqual(s.config(), { project: 'asha-money', address: 'asha-money-x7k.pages.dev', database: 'asha-money', databaseId: 'id-of-asha-money', bell: 'asha-money-bell' });
  for (const f of ['wrangler.jsonc', 'bell/wrangler.jsonc']) {
    const text = readFileSync(join(s.dir, f), 'utf8');
    assert.match(text, /id-of-asha-money/, f);
    assert.match(text, /asha-money-x7k\.pages\.dev/, f);
    assert.ok(!text.includes(PASSWORD), f);
  }
  const a = s.account();
  assert.equal(a.app.PASSWORD, PASSWORD);
  assert.ok(a.app.VAPID_PRIVATE && a.app.VAPID_PRIVATE === a.bell.VAPID_PRIVATE && a.app.VAPID_PUBLIC === a.bell.VAPID_PUBLIC, 'both parts have the same keys');
  assert.ok(!a.asked.some((x) => x.includes(PASSWORD)), 'never an argument');
  assert.ok(a.asked.at(-1)?.startsWith('pages deploy'), 'the app goes online after its secrets');

  const again = await s.run([]);
  assert.equal(again.code, 0, again.out);
  assert.match(again.out, /The password stays as it is/);
  const b = s.account();
  assert.equal(b.databases.length, 1);
  assert.equal(b.projects.length, 1);
  assert.deepEqual([b.app, b.bell], [a.app, a.bell], 'new keys would end every reminder');

  // The bell lost its keys: both get new ones, the password stays
  s.change({ bell: {} });
  assert.equal((await s.run([])).code, 0);
  const c = s.account();
  assert.equal(c.app.VAPID_PRIVATE, c.bell.VAPID_PRIVATE);
  assert.notEqual(c.app.VAPID_PRIVATE, a.app.VAPID_PRIVATE);
  assert.equal(c.app.PASSWORD, PASSWORD);

  // Only the password. A backup comes first, next to the folder and not in it
  const other = 'another for the test';
  assert.equal((await s.run(['--password'], [other, other])).code, 0);
  assert.equal(s.account().app.PASSWORD, other);
  assert.equal(readdirSync(join(s.top, 'BACKUP')).length, 1);

  // An address of his own, only when it belongs to the project
  const no = await s.run(['--domain', 'money.example.com']);
  assert.equal(no.code, 1);
  assert.match(no.out, /Custom domains/);
  assert.equal(s.config().address, 'asha-money-x7k.pages.dev');
  s.change({ projects: [{ 'Project Name': 'asha-money', 'Project Domains': 'asha-money-x7k.pages.dev, money.example.com' }] });
  assert.equal((await s.run(['--domain', 'money.example.com'])).code, 0);
  assert.equal(s.config().address, 'money.example.com');
  assert.match(readFileSync(join(s.dir, 'wrangler.jsonc'), 'utf8'), /"ADDRESS": "money\.example\.com"/);
});
test('another project is never overwritten, and a Hisab from another computer is found again', async () => {
  const s = fresh({
    projects: [
      { 'Project Name': 'my-shop', 'Project Domains': 'my-shop.pages.dev' },
      { 'Project Name': 'asha-money', 'Project Domains': 'asha-money.pages.dev, money.example.com' },
    ],
    databases: [{ name: 'asha-money', uuid: 'old-id' }],
    app: { PASSWORD: 'old one', VAPID_PUBLIC: 'a', VAPID_PRIVATE: 'b' },
    bell: { VAPID_PUBLIC: 'a', VAPID_PRIVATE: 'b' },
  });
  const r = await s.run([], ['my-shop', 'asha-money', 'y']);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /another project with the name my-shop/);
  assert.equal(s.config().databaseId, 'old-id');
  const a = s.account();
  assert.equal(a.app.PASSWORD, 'old one');
  assert.equal(count(a, 'd1 create') + count(a, 'pages project create'), 0);
  assert.ok(!a.asked.some((x) => x.includes('my-shop')));
});
test('when Cloudflare says no twice it stops and says why', async () => {
  const s = fresh();
  s.change({ databases: [], projects: [{ 'Project Name': 'x', 'Project Domains': 'x.pages.dev' }] });
  writeFileSync(
    join(s.dir, 'tests/setup/wrangler.js'),
    "if (process.argv[2] === 'whoami') process.exit(0);\nconsole.log('[]');\nif (process.argv[3] === 'create') { console.log('No room for a new database'); process.exit(1); }\n",
  );
  const r = await s.run([], ['asha-money', PASSWORD, PASSWORD]);
  assert.equal(r.code, 1);
  assert.match(r.out, /No room for a new database/);
  assert.ok(!existsSync(join(s.dir, 'hisab.config.json')));
});
