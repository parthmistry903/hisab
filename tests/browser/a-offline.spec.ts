import { type BrowserContext, expect, type Page, test } from '@playwright/test';
import { PORTS } from '../../scripts/ports.ts';
import { finished } from './finished.ts';

const APP = `http://localhost:${PORTS.testApi}`;
const STARTED = [{ id: 'settings:me', data: { payday: 1, startedAt: 1 }, at: 5, gone: 0 }];
const controlled = (page: Page) => expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
const kept = (page: Page) =>
  page.evaluate(async () =>
    (await Promise.all((await caches.keys()).map(async (k) => (await (await caches.open(k)).keys()).map((r) => `${k} ${new URL(r.url).pathname}`)))).flat(),
  );
const visit = async (context: BrowserContext, url: string): Promise<Page> => {
  const page = await context.newPage();
  await page.goto(url);
  await page.locator('main').waitFor();
  return page;
};
/** What the phone does when he comes back to the app. */
const comeBack = (page: Page) => page.evaluate(() => void document.dispatchEvent(new Event('visibilitychange')));

/** Both engines: open once, then the server is out of reach and the app must start anyway. */
test('the finished app starts without internet, an unknown address too', async ({ context, browserName }) => {
  const page = await visit(context, APP);
  await controlled(page);
  await page.close();
  await context.setOffline(true);
  for (const path of ['/', '/entries/nothing-here', '/what/ever']) {
    const again = await context.newPage();
    const start = Date.now();
    await again.goto(APP + path);
    await again.locator('main').waitFor();
    expect(Date.now() - start, path).toBeLessThan(1_500);
    await again.close();
  }
  const last = await visit(context, APP);
  const reached = await last.evaluate(() =>
    fetch('/api/nothing').then(
      () => true,
      () => false,
    ),
  );
  expect(reached, `${browserName} is really offline`).toBe(false);
  const files = await kept(last);
  expect(files.some((f) => f.endsWith(' /'))).toBe(true);
  expect(files.filter((f) => /\/api|\/login|\/logout/.test(f))).toEqual([]);
});
test('the login page is never kept as the app', async ({ context }) => {
  const site = await finished(STARTED);
  try {
    // A new version comes while the login has ended: the old one has to stay
    const page = await visit(context, site.url);
    await controlled(page);
    const before = await kept(page);
    site.state.version = 'two';
    site.state.loggedOut = true;
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r?.update().catch(() => {})));
    await page.waitForTimeout(500);
    expect((await kept(page)).toSorted()).toEqual(before.toSorted());
    await page.goto(`${site.url}/plan`);
    await expect(page.locator('main')).toBeVisible();
    await expect(page.locator('input[type=password]')).toHaveCount(0);
    // And the server itself is always asked for these
    for (const path of ['/api/sync', '/login']) expect(await page.evaluate((p) => fetch(p).then((r) => r.status), path)).toBe(401);
  } finally {
    await site.close();
  }
});
test('a new version waits while he is adding, and takes over when he comes back', async ({ context }) => {
  const site = await finished(STARTED);
  try {
    const page = await visit(context, site.url);
    await controlled(page);
    // The first visit has no old version to replace, so it is opened a second time like on a normal day
    await page.reload();
    await page.locator('main').waitFor();
    const version = async () => [...new Set((await kept(page)).map((f) => f.split(' ')[0]))].toSorted();
    expect(await version()).toEqual(['hisab-one']);
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    site.state.version = 'two';
    await page.evaluate(() => Object.assign(window, { same: true }));
    await comeBack(page);
    await expect.poll(version).toEqual(['hisab-one', 'hisab-two']);
    await comeBack(page);
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => 'same' in window), 'nothing was reloaded under his finger').toBe(true);
    await page.locator('.adding').getByRole('button', { name: 'Close' }).click();
    await expect(page.locator('.adding')).toHaveCount(0);
    await comeBack(page);
    await expect.poll(() => page.evaluate(() => 'same' in window).catch(() => true)).toBe(false);
    await page.locator('main').waitFor();
    await expect.poll(version).toEqual(['hisab-two']);
  } finally {
    await site.close();
  }
});
