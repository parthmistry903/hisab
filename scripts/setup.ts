/**
 * Puts Hisab on your own Cloudflare account: `npm run setup`. It can be run again at any time. What is there already stays, what is
 * missing is made. Passwords and keys go straight to Cloudflare, never into a file.
 * `npm run password` changes only the password, which logs every browser out.
 * `npm run setup -- --domain money.example.com` moves the app to an address of your own.
 */
import { makeKeys } from '../server/push.ts';
import { ask, askPassword } from './ask.ts';
import { addresses, databaseId, must, putOnline, run, stop, wrangler } from './cloud.ts';
import { type Config, needConfig, readConfig, saveConfig, writeWrangler } from './config.ts';

const build = async (): Promise<void> => {
  const { ok, out } = await run('node_modules/vite/bin/vite.js', ['build', '--logLevel', 'warn'], { quiet: true });
  if (!ok) stop('The app could not be built:', out);
};
const backup = async (): Promise<void> => {
  if (!(await run('scripts/backup.ts', [])).ok) stop('Without a backup nothing is changed.');
};
/** A new address needs a moment until the whole internet knows it. */
const isThere = async (address: string): Promise<boolean> => {
  if (process.env.HISAB_WRANGLER) return true;
  process.stdout.write('Waiting for the address … ');
  for (let i = 0; i < 40; i++) {
    const good = await fetch(`https://${address}/login`).then(
      (r) => r.ok,
      () => false,
    );
    if (good) {
      console.log('done');
      return true;
    }
    await new Promise((r) => setTimeout(r, 3_000));
  }
  console.log('not yet');
  return false;
};
const signedIn = async (): Promise<void> => {
  if ((await wrangler('whoami --json', { quiet: true })).ok) return;
  console.log('\nCloudflare opens in your browser now. Log in there, or make a free account, and allow access.\n');
  if (!(await wrangler('login')).ok) stop('Without the login nothing can be made. Try again: npm run setup');
};

const NAME = /^[a-z][a-z0-9-]{1,40}[a-z0-9]$/;
/** A name that is free, or one that surely is Hisab already. Another project of yours must never be overwritten. */
const chooseName = async (): Promise<Config> => {
  console.log('\nChoose a name. It becomes the address, for example asha-money.pages.dev.\nSmall letters, numbers and - are fine.\n');
  for (;;) {
    const project = await ask('Name: ');
    if (!NAME.test(project)) {
      console.log('That does not work as an address. Use 3 to 42 small letters, numbers or -, and begin with a letter.\n');
      continue;
    }
    const [there, id] = await Promise.all([addresses(project), databaseId(project)]);
    if (there && !id) {
      console.log(`Your account has another project with the name ${project}. Choose a different one.\n`);
      continue;
    }
    if (id) {
      const yes = await ask(`Your account already has a Hisab with the name ${project}. Use it and keep its data? (y/n): `);
      if (!/^y/i.test(yes)) continue;
    }
    return { project, address: there?.[0] ?? '', database: project, databaseId: id ?? '', bell: `${project}-bell` };
  }
};

const setup = async (): Promise<void> => {
  await signedIn();
  const config = readConfig() ?? (await chooseName());
  const there = await addresses(config.project);
  const has = async (args: string, ...names: string[]): Promise<boolean> => {
    const { ok, out } = await wrangler(args, { quiet: true });
    return ok && names.every((n) => out.includes(n));
  };
  const password = there && (await has(`pages secret list --project-name ${config.project}`, 'PASSWORD')) ? null : await askPassword();
  if (!password) console.log('\nThe password stays as it is. To change it: npm run password');
  console.log('');

  config.databaseId = (await databaseId(config.database)) ?? '';
  if (!config.databaseId) {
    await must('Database', `d1 create ${config.database}`);
    config.databaseId = (await databaseId(config.database)) ?? stop('The database is not there. Try again: npm run setup');
  }
  if (!there) await must('Project', `pages project create ${config.project} --production-branch main`);
  // Somebody else can have the name already, then Cloudflare adds a few letters to the address
  config.address ||= (await addresses(config.project))?.[0] ?? stop('The project is not there. Try again: npm run setup');
  saveConfig(config);

  // New keys would end the reminders of every phone. They are only made when one is missing
  await must('Bell', 'deploy --config bell/wrangler.jsonc');
  const keysThere = await Promise.all([
    has(`pages secret list --project-name ${config.project}`, 'VAPID_PUBLIC', 'VAPID_PRIVATE'),
    has('secret list --config bell/wrangler.jsonc', 'VAPID_PUBLIC', 'VAPID_PRIVATE'),
  ]);
  const keys = keysThere.every(Boolean) ? null : await makeKeys().then((k) => ({ VAPID_PUBLIC: k.publicKey, VAPID_PRIVATE: k.privateKey }));
  if (keys) await must('Keys for reminders', 'secret bulk --config bell/wrangler.jsonc', keys);
  if (keys || password) await must('Password and keys', `pages secret bulk --project-name ${config.project}`, { ...(password ? { PASSWORD: password } : {}), ...keys });
  await build();
  await putOnline(config, { bell: false });
  const ready = await isThere(config.address);
  console.log(`\nDone. Your Hisab is on https://${config.address}${ready ? '' : '\nThe address is new and can need a few minutes.'}`);
  console.log('On your phone, open it in the browser, save it to the Home Screen, open it from there and log in.\n');
};

const changePassword = async (): Promise<void> => {
  const config = needConfig();
  writeWrangler(config);
  const password = await askPassword();
  await backup();
  await must('Password', `pages secret bulk --project-name ${config.project}`, { PASSWORD: password });
  // Pages gives a new secret only to a new deployment for sure. Without it an old password could still open the app
  await build();
  await putOnline(config);
  console.log(`\nDone. Every browser is logged out. Log in again on https://${config.address}\n`);
};

const moveTo = async (domain: string): Promise<void> => {
  const config = needConfig();
  if (!/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(domain)) stop('Write the domain without https, for example: npm run setup -- --domain money.example.com');
  if (!(await addresses(config.project))?.includes(domain))
    stop(`${domain} does not belong to the project yet.`, `Open dash.cloudflare.com, Workers & Pages, ${config.project}, Custom domains, and add it there. Then run this again.`);
  await backup();
  saveConfig({ ...config, address: domain });
  await build();
  await putOnline({ ...config, address: domain });
  console.log(`\nDone. Your Hisab is on https://${domain}, and the old address leads there.\nSave it to the Home Screen once more from the new address and log in.\n`);
};

const at = process.argv.indexOf('--domain');
if (process.argv.includes('--password')) await changePassword();
else if (at > 0) await moveTo(process.argv[at + 1] ?? '');
else await setup();
process.exit(0);
