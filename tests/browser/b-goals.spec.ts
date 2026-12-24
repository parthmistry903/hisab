import { expect, type Page, test } from '@playwright/test';
import type { Entry, Goal } from '../../src/money/index.ts';
import { open, records } from './help.ts';

const free = (p: Page): Promise<number> => p.evaluate(async () => ((await import('/src/data/safe.ts' as string)) as { safe: { value: { free: number } } }).safe.value.free);
const noLimit = (p: Page): Promise<unknown> =>
  p.evaluate(async () => ((await import('/src/data/store.ts' as string)) as { patch: (...a: unknown[]) => Promise<unknown> }).patch('settings', 'me', { limit: undefined }));
const type = async (p: Page, digits: string): Promise<void> => {
  for (const k of digits) await p.getByRole('dialog').getByRole('button', { name: k, exact: true }).click();
};

test('₹1,000 set aside is ₹1,000 less to spend, and taken back it is there again', async ({ page }) => {
  await open(page, '/goals/laptop');
  await noLimit(page);
  const before = await free(page);
  await page.getByRole('button', { name: 'Set aside' }).click();
  await type(page, '1000');
  await page.getByRole('dialog').getByRole('button', { name: 'Set aside' }).click();
  await expect.poll(() => free(page)).toBe(before - 1_000_00);
  await expect(page.locator('.goal .num')).toHaveText('₹37,000');
  await page.getByRole('button', { name: 'Take back' }).click();
  await type(page, '1000');
  await page.getByRole('dialog').getByRole('button', { name: 'Take back' }).click();
  await expect.poll(() => free(page)).toBe(before);
});
test('never more than there is, in both directions', async ({ page }) => {
  await open(page, '/goals/laptop');
  await page.getByRole('button', { name: 'Set aside' }).click();
  await type(page, '9999999');
  await expect(page.getByRole('dialog')).toContainText('There is only');
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Set aside' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Take back' }).click();
  await type(page, '36001');
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Take back' })).toBeDisabled();
});
test('reached and bought: the money is free, the spend is spread, and Undo brings all of it back', async ({ page }) => {
  await open(page, '/goals/goa');
  await noLimit(page);
  await page.evaluate(async () => ((await import('/src/data/store.ts' as string)) as { patch: (...a: unknown[]) => Promise<unknown> }).patch('goal', 'goa', { paise: 9_000_00 }));
  const before = await free(page);
  await page.getByRole('button', { name: 'Bought it' }).click();
  await page.getByRole('button', { name: 'Add it and finish' }).click();
  await expect(page).toHaveURL(/\/goals$/);
  // The money was not free before, so buying it with this money changes nothing
  expect(await free(page)).toBe(before);
  const spent = (await records(page, 'entry')).map((r) => r.data as Entry).find((e) => e.name === 'Goa trip');
  expect(spent).toMatchObject({ type: 'out', paise: 9_000_00, spread: true });
  await expect(page.getByRole('heading', { name: 'Finished' })).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('heading', { name: 'Finished' })).toHaveCount(0);
  expect((await records(page, 'goal')).map((r) => r.data as Goal).some((g) => g.done)).toBe(false);
});
