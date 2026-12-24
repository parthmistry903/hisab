import { expect, type Page, test } from '@playwright/test';
import { sample } from '../../scripts/sample.ts';
import { open, records } from './help.ts';

const button = (p: Page, name: string | RegExp) => p.getByRole('button', { name });
const type = async (p: Page, where: string, text: string): Promise<void> => {
  for (const k of text) await p.locator(`${where} .pad`).getByRole('button', { name: k, exact: true }).click();
};
/** A phone that is new and alone. The tests share one server, and what another test saved there would arrive here. */
const empty = async (p: Page): Promise<void> => {
  await p.route('**/api/**', (r) => r.abort());
  await open(p, '/', { sample: false });
};
const next = (p: Page) => p.locator('.foot .act').click();

test('from an empty phone to the first number in under 25 taps', async ({ page }) => {
  await empty(page);
  let taps = 0;
  await page.exposeFunction('tapped', () => taps++);
  await page.evaluate(() => addEventListener('pointerdown', () => (window as unknown as { tapped: () => void }).tapped(), true));
  await button(page, 'The 1st').click();
  await next(page);
  await type(page, '.start', '24500');
  await next(page);
  await button(page, /^Rent/).click();
  await type(page, '.sheet', '6500');
  await page.locator('.sheet').getByRole('button', { name: 'Next' }).click();
  await page.locator('.sheet').getByRole('button', { name: 'The 25th' }).click();
  await expect(button(page, /^Rent/)).toContainText('on the 25th');
  await next(page);
  await expect(page.locator('.two-amounts')).toContainText('₹12,000');
  await expect(page.getByText('₹387 a day')).toBeVisible();
  await next(page);
  await expect(page.locator('.silk .hero')).toHaveText('₹387');
  await next(page);
  await expect(page).toHaveURL(/:\d+\/$/);
  await expect(page.locator('.silk .hero')).toHaveText('₹387');
  console.log('taps from an empty phone', taps);
  expect(taps).toBeLessThan(25);
  const [settings] = await records(page, 'settings');
  expect(settings?.data).toMatchObject({ payday: 1, acc: 'bank', limit: 12_000_00 });
  expect(settings?.data).toHaveProperty('startedAt');
  expect((await records(page, 'acc')).map((r) => r.key)).toEqual(['bank', 'cash']);
  expect((await records(page, 'bill'))[0]?.data).toMatchObject({ name: 'Rent', first: '2027-01-25', cat: 'home', every: { n: 1, unit: 'month' } });
  await page.reload();
  await expect(page.locator('.silk .hero')).toHaveText('₹387');
});
test('every answer can be skipped, taken back and changed', async ({ page }) => {
  await empty(page);
  await button(page, 'No fixed day').click();
  await next(page);
  await expect(page.locator('.foot .act')).toHaveText('Skip');
  await type(page, '.start', '900');
  await button(page, /^Cash/).click();
  await type(page, '.start', '200');
  await next(page);
  await button(page, /^Phone/).click();
  await type(page, '.sheet', '300');
  await page.locator('.sheet').getByRole('button', { name: 'Next' }).click();
  await page.locator('.sheet').getByRole('button', { name: 'Last day of the month' }).click();
  await button(page, /^Phone/).click();
  await page.locator('.sheet').getByRole('button', { name: 'Take it out' }).click();
  await expect(page.locator('.foot .act')).toHaveText('Nothing');
  await next(page);
  await expect(page.locator('.two-amounts')).toContainText('₹1,100');
  // Back to the money: the suggestion follows, until he types his own
  await button(page, 'Back').click();
  await button(page, 'Back').click();
  await expect(page.locator('.two-amounts')).toContainText('₹200');
  await type(page, '.start', '5000');
  await next(page);
  await next(page);
  await expect(page.locator('.two-amounts')).toContainText('₹5,000');
  await type(page, '.start', '3100');
  await button(page, /^Do not touch/).click();
  await type(page, '.start', '500');
  await expect(page.getByText('₹100 a day')).toBeVisible();
  await next(page);
  await next(page);
  await expect(page.locator('.silk .hero')).toHaveText('₹100');
  const [settings] = await records(page, 'settings');
  expect(settings?.data).toMatchObject({ payday: 1, limit: 3_100_00, keep: 500_00 });
});
test('a backup file instead of the questions, and a wrong file says so', async ({ page }) => {
  await empty(page);
  const file = page.locator('input[type=file]');
  await file.setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"app":"other"}') });
  await expect(page.getByText('This file is not a backup of Hisab')).toBeVisible();
  const backup = { app: 'hisab', version: 1, at: Date.parse('2027-01-18T10:00:00Z'), records: sample('2027-01-18').map((r) => ({ id: r.id, data: r.data, at: r.at, gone: 0 })) };
  await file.setInputFiles({ name: 'hisab.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(backup)) });
  await button(page, 'Read it in').click();
  await expect(page).toHaveURL(/:\d+\/$/);
  expect((await records(page, 'entry')).length).toBeGreaterThan(400);
});
test('in a tab of Safari on an iPhone it first says how to put it on the Home Screen', async ({ browser }) => {
  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.0 Mobile/15E148 Safari/604.1',
  });
  const page = await context.newPage();
  await empty(page);
  await expect(page.getByText('Add to Home Screen')).toBeVisible();
  await button(page, 'Go on here').click();
  await expect(page.getByText('When does your money come?')).toBeVisible();
  await context.close();
});
