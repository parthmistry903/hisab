import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { PORTS } from '../../scripts/ports.ts';
import { start, stop } from '../server/start.ts';
import { finished } from './finished.ts';

/** The version without a server, as it is put online: the finished files of .public/dist. */
const SITE = '.public/dist';
const button = (p: Page, name: string | RegExp) => p.getByRole('button', { name, exact: typeof name === 'string' });
const hero = (p: Page) => p.locator('.silk .hero');
/** While the digits roll the old ones are still on the page. The name always is the new amount. */
const number = async (p: Page): Promise<string> => (await hero(p).getAttribute('aria-label')) ?? (await hero(p).textContent()) ?? '';
const type = async (p: Page, where: string, text: string): Promise<void> => {
  for (const k of text) await p.locator(`${where} .pad`).getByRole('button', { name: k, exact: true }).click();
};
const next = (p: Page) => p.locator('.foot .act').last().click();
/** Everything the page asks for besides its own files. */
const strangers = (p: Page): string[] => {
  const asked: string[] = [];
  p.on('request', (r) => {
    const { origin, pathname, protocol } = new URL(r.url());
    if (protocol.startsWith('http') && (origin !== new URL(p.url() === 'about:blank' ? r.url() : p.url()).origin || /^\/(api|login|logout|v)\b/.test(pathname)))
      asked.push(r.url());
  });
  return asked;
};
const noShare = (p: Page): Promise<unknown> => p.addInitScript(() => Object.defineProperty(navigator, 'canShare', { value: () => false }));
const backup = async (p: Page): Promise<string> => {
  const [file] = await Promise.all([p.waitForEvent('download'), button(p, /^Backup (One|The)/).click()]);
  return readFileSync(await file.path(), 'utf8');
};
/** From the sample to a month of his own: ₹24,000 in the bank, the rest skipped. */
const begin = async (p: Page, url: string): Promise<void> => {
  await p.goto(url);
  await button(p, 'Start your own').click();
  await button(p, 'The 1st').click();
  await next(p);
  await type(p, '.start', '24000');
  await next(p);
  await next(p);
  await next(p);
  await next(p);
  await expect(p.locator('.tabs')).toBeVisible();
  // It is on the disk 17 ms after the tap (measured), and this test leaves the page faster than any finger
  await p.waitForTimeout(150);
};
const spend = async (p: Page, amount: string, cat: string): Promise<void> => {
  await button(p, 'Add').click();
  await type(p, '.adding', amount);
  await p.locator('.adding .where').getByRole('button', { name: cat, exact: true }).click();
  await expect(p.locator('.adding')).toHaveCount(0);
};

test('the address opens the sample at once, every month has its silk, and nothing is kept', async ({ page }) => {
  const site = await finished([], SITE);
  try {
    const asked = strangers(page);
    await page.goto(site.url);
    await expect(hero(page)).toHaveText('₹229');
    await expect(page.locator('.silk')).toHaveAttribute('data-mood', 'calm');
    for (const [name, mood] of [
      ['Slower', 'careful'],
      ['Too fast', 'over'],
    ] as const) {
      await button(page, name).click();
      await expect(page.locator('.silk')).toHaveAttribute('data-mood', mood);
    }
    await button(page, 'Payday').click();
    await expect(page.locator('[data-mood=payday]').first()).toBeVisible();
    await expect(page.getByText('₹38,000').first()).toBeVisible();
    await page.goto(site.url);
    await expect(hero(page)).toHaveText('₹229');
    await spend(page, '29', 'Food');
    await expect(hero(page)).toHaveText('₹200');
    await page.reload();
    await expect(hero(page), 'what somebody tries is gone').toHaveText('₹229');
    // Screens that need a server are not there
    await page.goto(`${site.url}/settings`);
    await expect(page.getByText('Only on this phone')).toBeVisible();
    for (const gone of ['Reminders', 'Bank messages', 'Log out', 'Delete everything']) await expect(button(page, new RegExp(`^${gone}`)), gone).toHaveCount(0);
    expect(asked).toEqual([]);
  } finally {
    await site.close();
  }
});
test('his own month: it stays on the phone, without internet too, and no server is ever asked', async ({ page, context }) => {
  const site = await finished([], SITE);
  try {
    const asked = strangers(page);
    await begin(page, site.url);
    const before = Number((await number(page)).replace(/\D/g, ''));
    await spend(page, '20', 'Food');
    await expect(hero(page)).toHaveText(`₹${(before - 20).toLocaleString('en-IN')}`);
    await expect(page.getByText('Invented money')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
    await page.waitForTimeout(150);
    await context.setOffline(true);
    await page.goto(site.url);
    await expect(hero(page)).toHaveText(`₹${(before - 20).toLocaleString('en-IN')}`);
    await context.setOffline(false);
    expect(asked).toEqual([]);
    // The sample can still be looked at, and his own money is untouched by it
    await page.goto(`${site.url}/?try`);
    await expect(hero(page)).toHaveText('₹229');
    await page.goto(site.url);
    await expect(hero(page)).toHaveText(`₹${(before - 20).toLocaleString('en-IN')}`);
  } finally {
    await site.close();
  }
});
test('it asks for a backup after two weeks, and deleting everything really does', async ({ page }) => {
  const site = await finished([], SITE);
  try {
    await noShare(page);
    await page.clock.install({ time: new Date('2027-01-05T10:00:00+05:30') });
    await begin(page, site.url);
    await expect(page.getByText('Save a backup')).toHaveCount(0);
    await page.clock.setFixedTime(new Date('2027-01-20T10:00:00+05:30'));
    await page.goto(site.url);
    await expect(page.getByText('Save a backup')).toBeVisible();
    const [file] = await Promise.all([page.waitForEvent('download'), button(page, 'Save the file').click()]);
    expect(file.suggestedFilename()).toBe('hisab-backup-2027-01-20.json');
    await expect(page.getByText('Save a backup')).toHaveCount(0);
    await page.goto(`${site.url}/settings`);
    await button(page, 'Delete everything').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete everything', exact: true }).click();
    await expect(page.getByText('Invented money')).toBeVisible();
    expect((await page.evaluate(() => indexedDB.databases())).map((d) => d.name)).not.toContain('hisab');
  } finally {
    await site.close();
  }
});
test('on a laptop the app is in a phone, and Use it leaves the frame', async ({ browser }) => {
  const site = await finished([], SITE);
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    const page = await context.newPage();
    await page.goto(site.url);
    const app = page.frameLocator('iframe');
    await expect(app.locator('.silk .hero')).toHaveText('₹229');
    await app.getByRole('button', { name: 'Too fast' }).click();
    await expect(app.locator('.silk')).toHaveAttribute('data-mood', 'over');
    expect(await page.locator('.stage-acts > *').allTextContents()).toEqual(['Use it', 'Own it', 'Code']);
    await button(page, 'Use it').click();
    await expect(page.getByText('When does your money come?')).toBeVisible();
    await expect(page.locator('iframe')).toHaveCount(0);
  } finally {
    await context.close();
    await site.close();
  }
});
test('on Android it says how to put it on the Home screen, in the words of Chrome', async ({ browser }) => {
  const site = await finished([], SITE);
  const context = await browser.newContext({
    viewport: { width: 412, height: 915 },
    userAgent: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36',
  });
  try {
    const page = await context.newPage();
    await page.goto(site.url);
    await button(page, 'Start your own').click();
    await expect(page.getByText('Tap the three dots')).toBeVisible();
    await expect(page.getByText('Your month starts there')).toBeVisible();
    await button(page, 'Go on here').click();
    await expect(page.getByText('When does your money come?')).toBeVisible();
  } finally {
    await context.close();
    await site.close();
  }
});
/** The way from "only my phone" to an own server, and back. With the real server and its real database. */
test('a backup moves everything to an own server, and from there back to a phone alone', async ({ page, browser, browserName }) => {
  const dir = mkdtempSync(join(tmpdir(), 'hisab-move-'));
  const site = await finished([], SITE);
  const port = PORTS.server + (browserName === 'webkit' ? 320 : 340);
  const server = await start(port, dir, ['DEV=1'], 'dist');
  const other = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const third = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    await noShare(page);
    await begin(page, site.url);
    await spend(page, '120', 'Food');
    await spend(page, '45', 'Travel');
    const amount = await number(page);
    await page.waitForTimeout(150);
    await page.goto(`${site.url}/settings`);
    const file = { name: 'hisab.json', mimeType: 'application/json', buffer: Buffer.from(await backup(page)) };

    const own = await other.newPage();
    await noShare(own);
    const url = `http://localhost:${port}`;
    await own.goto(url);
    await own.locator('input[type=file]').setInputFiles(file);
    await button(own, 'Read it in').click();
    await expect(hero(own)).toHaveText(amount);
    await spend(own, '30', 'Food');
    const later = await number(own);
    expect(later).not.toBe(amount);
    await expect
      .poll(async () => {
        const r = await own.evaluate(() => fetch('/api/sync', { method: 'POST', body: '{"since":0,"records":[]}' }).then((x) => x.json()));
        return (r as { records: { id: string }[] }).records.filter((x) => x.id.startsWith('entry:')).length;
      })
      .toBe(3);

    await own.goto(`${url}/settings`);
    const back = { ...file, buffer: Buffer.from(await backup(own)) };
    const alone = await third.newPage();
    await alone.goto(site.url);
    await button(alone, 'Start your own').click();
    await alone.locator('input[type=file]').setInputFiles(back);
    await button(alone, 'Read it in').click();
    await expect(hero(alone)).toHaveText(later);
  } finally {
    await Promise.all([other.close(), third.close(), site.close()]);
    await stop(server);
    rmSync(dir, { recursive: true, force: true });
  }
});
/** The one address with a counter, played by the finished files. */
test('visits to the sample are counted once, his own month never', async ({ browser }) => {
  const site = await finished([], SITE);
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const asked: string[] = [];
  await context.route('https://counted.example/**', async (r) => {
    const { pathname, search } = new URL(r.request().url());
    if (pathname.startsWith('/v/')) {
      asked.push(pathname);
      return r.fulfill({
        contentType: 'text/javascript',
        body: 'addEventListener("x", () => {});document.addEventListener("visit", (e) => sessionStorage.setItem("seen", e.detail));',
      });
    }
    const answer = await fetch(site.url + pathname + search);
    return r.fulfill({ status: answer.status, headers: { 'content-type': answer.headers.get('content-type') ?? '' }, body: Buffer.from(await answer.arrayBuffer()) });
  });
  try {
    const page = await context.newPage();
    await page.goto('https://counted.example/');
    await expect(hero(page)).toHaveText('₹229');
    await expect.poll(() => asked).toEqual(['/v/v.js']);
    await page.goto('https://counted.example/settings');
    await expect(page.getByText('Only on this phone')).toBeVisible();
    await page.goto('https://counted.example/');
    await expect(hero(page)).toHaveText('₹229');
    await expect.poll(() => asked.length).toBe(3);
    await button(page, 'Start your own').click();
    await expect(page.getByText('When does your money come?')).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.getItem('seen'))).toBe('hisab-start');
    await page.goto('https://counted.example/settings');
    await expect(page.getByText('When does your money come?')).toBeVisible();
    expect(asked.length, 'nothing is loaded in his own month').toBe(3);
    await context.unrouteAll({ behavior: 'ignoreErrors' });
  } finally {
    await context.close();
    await site.close();
  }
});
