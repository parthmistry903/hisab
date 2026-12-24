import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type Browser, type BrowserContext, expect, type Page, test } from '@playwright/test';
import { PORTS } from '../../scripts/ports.ts';
import { start, stop } from '../server/start.ts';

/** The finished app with a password, from the first login to a second phone. In Chrome, because Safari's engine refuses secure cookies on localhost. */
const PASSWORD = 'a test password';
const iphone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, timezoneId: 'Asia/Kolkata', locale: 'en-IN' } as const;

const button = (p: Page, name: string | RegExp) => p.getByRole('button', { name, exact: typeof name === 'string' });
const pad = async (p: Page, where: string, text: string): Promise<void> => {
  for (const k of text) await p.locator(`${where} .pad`).getByRole('button', { name: k, exact: true }).click();
};
const spend = async (p: Page, amount: string, cat: string): Promise<void> => {
  await button(p, 'Add').click();
  await pad(p, '.adding', amount);
  await p.locator('.adding .where').getByRole('button', { name: cat, exact: true }).click();
  await expect(p.locator('.adding')).toHaveCount(0);
};
const number = (p: Page): Promise<string> => p.locator('.silk .hero').evaluate((e) => e.getAttribute('aria-label') ?? e.textContent ?? '');
const rupees = async (p: Page): Promise<number> => Number((await number(p)).replace(/[^\d.]/g, '')) * ((await p.getByText('Over for today').count()) ? -1 : 1);
const saved = (p: Page) => expect(p.getByText('Saved online')).toBeVisible({ timeout: 15_000 });
const tab = (p: Page, name: string) => p.locator('.tabs').getByRole('link', { name }).click();
/** An entry is on the disk 17 ms after the tap (measured). This test leaves a page faster than any finger, so it waits a moment. */
const visit = async (p: Page, to: string): Promise<void> => {
  await p.waitForTimeout(150);
  await p.goto(to);
};
const logIn = async (p: Page, url: string): Promise<void> => {
  await p.goto(url);
  await p.fill('#password', PASSWORD);
  await button(p, 'Open').click();
  await p.locator('main').waitFor();
};

const whole = async (browser: Browser, port: number, offline: boolean): Promise<void> => {
  const dir = mkdtempSync(join(tmpdir(), 'hisab-whole-'));
  const url = `http://localhost:${port}`;
  const server = await start(port, dir, [`PASSWORD=${PASSWORD}`], 'dist');
  const phones: BrowserContext[] = [];
  const broken: string[] = [];
  const phone = async (): Promise<Page> => {
    const c = await browser.newContext(iphone);
    phones.push(c);
    const p = await c.newPage();
    p.on('pageerror', (e) => broken.push(e.message));
    p.on('console', (m) => /Content Security Policy/i.test(m.text()) && broken.push(m.text()));
    await logIn(p, url);
    return p;
  };
  try {
    const p = await phone();
    // Start
    await button(p, 'The 1st').click();
    await button(p, 'Next').click();
    await pad(p, '.start', '24000');
    await button(p, 'Next').click();
    await button(p, 'Nothing').click();
    await pad(p, '.start', '9300');
    await button(p, 'Next').click();
    const first = await rupees(p);
    expect(first).toBeGreaterThan(200);
    await button(p, 'Start').click();
    await expect(p.locator('.tabs')).toBeVisible();
    await expect.poll(() => rupees(p)).toBe(first);
    // The key for the bank has to be made online
    await visit(p, `${url}/bank`);
    await button(p, 'Make a key').click();
    const key = (await p.locator('.key-is').innerText()).trim();
    await button(p, 'Back').click();
    await visit(p, url);

    if (offline) {
      await expect.poll(() => p.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
      await p.context().setOffline(true);
      await visit(p, url);
      await expect.poll(() => rupees(p)).toBe(first);
    }
    // Five spends
    let left = first;
    for (const [amount, cat] of [
      ['20', 'Food'],
      ['30', 'Travel'],
      ['45', 'Food'],
      ['60', 'Fun'],
      ['15', 'Home'],
    ] as const) {
      await spend(p, amount, cat);
      left -= Number(amount);
      await expect.poll(() => rupees(p), `after ₹${amount}`).toBe(left);
    }
    // Shared with a new friend: only his half counts
    await button(p, 'Add').click();
    await pad(p, '.adding', '80');
    await p.locator('.adding .details').getByRole('button', { name: 'Split' }).click();
    await p.getByLabel('Name of your friend').fill('Ravi');
    await p.getByLabel('Name of your friend').press('Enter');
    await button(p, 'Done').click();
    await p.locator('.adding .where').getByRole('button', { name: 'Food', exact: true }).click();
    left -= 40;
    await expect.poll(() => rupees(p)).toBe(left);
    if (offline) {
      // Closed without internet, opened without internet, and nothing is missing
      await visit(p, url);
      await expect.poll(() => rupees(p)).toBe(left);
      await p.context().setOffline(false);
    }
    // The bank tells about a payment, one tap sorts it
    const text = 'Sent Rs.35.00\nFrom HDFC Bank A/C *4821\nTo CHAI POINT\nRef 702918273645';
    const answer = await fetch(`${url}/api/in`, { method: 'POST', headers: { authorization: key, 'content-type': 'application/json' }, body: JSON.stringify({ text }) });
    expect((await answer.text()).trim()).toBe('Saved: ₹35 Chai Point');
    await visit(p, url);
    await expect(p.locator('.waits')).toContainText('Chai Point');
    await p.locator('.waits .pill').first().click();
    left -= 35;
    await expect.poll(() => rupees(p)).toBe(left);
    // The check: ₹50 are missing in the bank. That is a repair, not spending
    await visit(p, `${url}/accounts/bank`);
    const bank = 24_000 - 20 - 30 - 45 - 60 - 15 - 80 - 35;
    await expect(p.locator('.one-big .xl')).toHaveText(`₹${bank.toLocaleString('en-IN')}`);
    await button(p, 'Check the balance').click();
    await pad(p, '.sheet', String(bank - 50));
    await button(p, 'Add ₹50 as Other').click();
    await visit(p, `${url}/settings`);
    await saved(p);
    await visit(p, url);
    await expect.poll(() => rupees(p)).toBe(left);

    // A second, empty phone
    const other = await phone();
    await expect(other).toHaveURL(`${url}/`);
    await expect.poll(() => rupees(other)).toBe(left);
    await tab(other, 'Entries');
    await expect(other.locator('.item')).toHaveCount(8);
    await expect(other.locator('.item', { hasText: 'Chai Point' })).toHaveCount(1);
    expect(broken).toEqual([]);
  } finally {
    for (const c of phones) await c.close();
    await stop(server);
    rmSync(dir, { recursive: true, force: true });
  }
};

test('the whole way: log in, start, spend, share, bank, check, second phone', async ({ browser }) => {
  await whole(browser, PORTS.server + 300, false);
});
test('the whole way with the network off in the middle', async ({ browser }) => {
  await whole(browser, PORTS.server + 301, true);
});
test('in the finished app the pad takes a digit within 150 ms, also the very first time', async ({ page }) => {
  await page.route('**/api/sync', (r) => r.fulfill({ json: { seq: 1, records: [{ id: 'settings:me', data: { payday: 1, startedAt: 1, acc: 'bank' }, at: 5, gone: 0 }] } }));
  await page.goto(`http://localhost:${PORTS.testApi}`);
  await page.locator('.tabs').waitFor();
  const cdp = await page.context().newCDPSession(page);
  // About the speed of an older phone
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 3 });
  const times = await page.evaluate(async () => {
    const frame = () => new Promise((r) => requestAnimationFrame(r));
    const list: number[] = [];
    for (let i = 0; i < 4; i++) {
      const t = performance.now();
      (document.querySelector('.tabs .add') as HTMLElement).click();
      while (!document.querySelector('.adding .pad button')) await frame();
      document.querySelector('.adding .pad button')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
      while (!document.querySelector('.adding .typing')?.textContent?.includes('1')) await frame();
      list.push(performance.now() - t);
      (document.querySelector('.adding [aria-label="Close"]') as HTMLElement).click();
      while (document.querySelector('.adding')) await frame();
    }
    return list;
  });
  console.log('finished app, processor three times slower:', times.map(Math.round).join(', '), 'ms');
  expect(Math.max(...times)).toBeLessThan(150);
});
