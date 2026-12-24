import { type CDPSession, expect, type Page, test } from '@playwright/test';
import { finished } from './finished.ts';

/** In Chrome, because only there a stand-in for Face ID exists. The finished app, so nothing of the development build helps. */
const DAY = new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
const RECORDS = [
  { id: 'settings:me', data: { payday: 1, startedAt: 1, acc: 'bank' }, at: 5, gone: 0 },
  { id: 'acc:bank', data: { name: 'Bank', type: 'bank', start: 9_000_00, since: DAY, order: 1 }, at: 5, gone: 0 },
  { id: 'entry:a', data: { type: 'out', paise: 123_00, day: DAY, time: Date.now(), cat: 'food', acc: 'bank', name: 'Secret Chai', from: 'hand' }, at: 5, gone: 0 },
];
const faceId = async (page: Page): Promise<{ cdp: CDPSession; works: (yes: boolean) => Promise<unknown> }> => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: { protocol: 'ctap2', transport: 'internal', hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  });
  return { cdp, works: (yes) => cdp.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified: yes }) };
};
/** The app goes to the back and comes again. The clock of the page jumps in between. */
const away = async (page: Page, ms: number): Promise<void> => {
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  expect(await page.evaluate(() => [getComputedStyle(document.getElementById('app') as Element).visibility, getComputedStyle(document.body, '::after').position])).toEqual([
    'hidden',
    'fixed',
  ]);
  await page.clock.fastForward(ms);
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
};

test('Face ID: nothing is on the page before it, two minutes away lock it again, and there is a way out', async ({ page }) => {
  const site = await finished(RECORDS);
  try {
    await page.clock.install();
    const { works } = await faceId(page);
    await page.goto(site.url);
    await expect(page.getByText('Secret Chai')).toBeVisible();
    await page.goto(`${site.url}/settings`);
    const toggle = page.getByRole('switch', { name: 'Lock with Face ID' });
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'true');

    await page.goto(site.url);
    await expect(page.getByRole('button', { name: 'Open', exact: true })).toBeVisible();
    const all = await page.evaluate(() => document.documentElement.outerHTML);
    expect(all).not.toMatch(/Secret|₹\d|Safe to spend|tabs/);

    await works(false);
    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Open', exact: true }).click();
    await expect(page.getByText('Face ID did not work three times.')).toBeVisible();
    await expect(page.getByText('Secret Chai')).toHaveCount(0);
    await works(true);
    await page.getByRole('button', { name: 'Open', exact: true }).click();
    await expect(page.getByText('Secret Chai')).toBeVisible();

    await away(page, 60_000);
    await expect(page.getByText('Secret Chai')).toBeVisible();
    // Half typed when it locks, there again when it opens
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await page.locator('.adding .pad').getByRole('button', { name: '7', exact: true }).click();
    await away(page, 121_000);
    await expect(page.locator('.adding')).toHaveCount(0);
    await page.getByRole('button', { name: 'Open', exact: true }).click();
    await expect(page.locator('.adding .typing')).toHaveText('₹7');
    await page.getByRole('button', { name: 'Close' }).click();

    await away(page, 121_000);
    await page.getByRole('button', { name: 'Log in with the password instead' }).click();
    await page.getByRole('button', { name: 'Go to the login' }).click();
    // This small server cannot log out, so nothing may be lost
    await expect(page.getByText('This needs internet. Nothing was changed.')).toBeVisible();
    expect(await page.evaluate(async () => (await indexedDB.databases()).length)).toBe(1);
    site.state.logout = true;
    await page.getByRole('button', { name: 'Go to the login' }).click();
    await expect.poll(() => page.evaluate(async () => (await caches.keys()).length + (await navigator.serviceWorker.getRegistrations()).length).catch(() => 9)).toBeLessThan(3);
    await expect(page.getByRole('button', { name: 'Open', exact: true })).toHaveCount(0);
  } finally {
    await site.close();
  }
});
