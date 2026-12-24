import { expect, test } from '@playwright/test';
import { open, records } from './help.ts';

test('the sample is there, and what is saved stays after a reload', async ({ page }) => {
  await open(page);
  const before = (await records(page, 'entry')).length;
  expect(before).toBeGreaterThan(400);
  await page.evaluate(async () => {
    const { addEntry } = await import('/src/data/acts.ts' as string);
    addEntry({ type: 'out', paise: 12_000, cat: 'food', acc: 'bank' });
  });
  await expect.poll(async () => (await records(page, 'entry')).length).toBe(before + 1);
  await page.waitForTimeout(200);
  await page.reload();
  await page.waitForSelector('main');
  expect((await records(page, 'entry')).length).toBe(before + 1);
});
test('a new phone starts with Start', async ({ page }) => {
  await open(page, '/', { sample: false });
  await expect(page).toHaveURL(/\/start$/);
});
