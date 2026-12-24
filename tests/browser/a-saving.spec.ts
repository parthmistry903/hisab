import { type BrowserContext, expect, type Page, test } from '@playwright/test';

/** The development build serves every module by its path, so a test can use the store like a screen does. It talks to the real server. */
const store = '/src/data/store.ts';
const syncing = '/src/data/sync.ts';
const add = (page: Page, key: string, paise: number) =>
  page.evaluate(
    async ([path, key, paise]) => {
      const { put } = await import(path as string);
      const t = performance.now();
      await put('entry', key, { type: 'out', paise, day: '2027-01-19', time: 1, cat: 'food', acc: 'bank', from: 'hand' });
      return performance.now() - t;
    },
    [store, key, paise] as const,
  );
const paise = (page: Page, key: string) => page.evaluate(async ([path, key]) => (await import(path as string)).get('entry', key)?.paise, [store, key] as const);
const send = (page: Page) => page.evaluate(async (path) => (await import(path)).sync(), syncing);
const waiting = (page: Page) => page.evaluate(async (path) => (await import(path)).waiting.value.size, store);
const open = async (c: BrowserContext): Promise<Page> => {
  const page = await c.newPage();
  await page.goto('/');
  await page.waitForSelector('main');
  return page;
};
const key = (name: string): string => `${name}${test.info().project.name}${test.info().workerIndex}${Date.now()}`;

test('an entry is on the phone at once and still there after closing, without internet', async ({ context }) => {
  await context.route('**/api/**', (r) => r.abort());
  const id = key('a');
  const page = await open(context);
  await add(page, `${id}0`, 100);
  const times = [];
  for (let i = 1; i <= 5; i++) times.push(await add(page, `${id}${i}`, i * 100));
  expect(times.toSorted((a, b) => a - b)[2]).toBeLessThan(50);
  await page.close();
  const again = await open(context);
  expect(await paise(again, `${id}5`)).toBe(500);
  expect(await waiting(again)).toBe(6);
});
test('a day of entries in airplane mode arrives on a second browser, each one once', async ({ context, browser }) => {
  const id = key('b');
  await context.route('**/api/**', (r) => r.abort());
  const page = await open(context);
  for (let i = 0; i < 10; i++) await add(page, `${id}-${i}`, 1_000 + i);
  await page.reload();
  await page.waitForSelector('main');
  await context.unroute('**/api/**');
  await send(page);
  await send(page);
  expect(await waiting(page)).toBe(0);
  const other = await browser.newContext();
  const second = await open(other);
  const mine = () =>
    second.evaluate(
      async ([path, id]) => {
        const { book } = await import(path as string);
        return (book.value.entries as { key: string; paise: number }[]).filter((e) => e.key.startsWith(id as string)).map((e) => e.paise);
      },
      [store, id] as const,
    );
  await expect.poll(async () => (await mine()).toSorted()).toEqual(Array.from({ length: 10 }, (_, i) => 1_000 + i));
  await other.close();
});
test('two browsers change the same entry and the newer one wins on both', async ({ context, browser }) => {
  const id = key('c');
  const other = await browser.newContext();
  const [a, b] = await Promise.all([open(context), open(other)]);
  await add(a, id, 600);
  await send(a);
  await send(b);
  await Promise.all([context.route('**/api/**', (r) => r.abort()), other.route('**/api/**', (r) => r.abort())]);
  await add(a, id, 700);
  await a.waitForTimeout(20);
  await add(b, id, 800);
  await Promise.all([context.unroute('**/api/**'), other.unroute('**/api/**')]);
  // The newer one arrives first, then the older one must not replace it
  for (const p of [b, a, b, a]) await send(p);
  expect([await paise(a, id), await paise(b, id)]).toEqual([800, 800]);
  await other.close();
});
test('without the login the app goes on and keeps everything', async ({ context }) => {
  await context.route('**/api/**', (r) => r.fulfill({ status: 401 }));
  const page = await open(context);
  await add(page, key('d'), 500);
  await send(page);
  expect(await page.evaluate(async (path) => (await import(path)).state.value, syncing)).toBe('login');
  expect(await waiting(page)).toBe(1);
});
test('his data arrives while the questions of a new phone are open: they disappear', async ({ context }) => {
  let ready = false;
  const settings = { id: 'settings:me', data: { payday: 1, startedAt: 1 }, at: 5, gone: 0 };
  await context.route('**/api/sync', (r) => (ready ? r.fulfill({ json: { seq: 1, records: [settings] } }) : r.fulfill({ status: 500 })));
  const page = await open(context);
  await expect(page).toHaveURL(/\/start$/);
  ready = true;
  await send(page);
  await send(page);
  await expect(page).toHaveURL(/:\d+\/$/);
});
test('the phone is asked once to keep the data for good', async ({ context }) => {
  await context.addInitScript(() => {
    // On the prototype: Safari's engine throws `navigator.storage` away between two uses, with everything that was put on it
    StorageManager.prototype.persisted = () => Promise.resolve(false);
    StorageManager.prototype.persist = () => {
      sessionStorage.setItem('asked', String(Number(sessionStorage.getItem('asked')) + 1));
      return Promise.resolve(true);
    };
  });
  const page = await open(context);
  const asked = () => page.evaluate(() => Number(sessionStorage.getItem('asked')));
  await expect.poll(asked).toBe(1);
  await page.reload();
  await page.waitForSelector('main');
  await send(page);
  expect(await asked()).toBe(1);
});
