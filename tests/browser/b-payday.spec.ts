import { expect, type Page, test } from '@playwright/test';
import type { Entry, MonthPlan } from '../../src/money/index.ts';
import { open, records } from './help.ts';

const saves = async (p: Page): Promise<number[]> =>
  (await records(p, 'entry'))
    .map((r) => r.data as Entry)
    .filter((e) => e.type === 'save' && e.day >= '2027-02-01')
    .map((e) => e.paise)
    .toSorted((a, b) => b - a);

test('payday: the salary comes, one amount changes, and Today has the same number', async ({ page }) => {
  await open(page, '/', { at: '2027-02-01T09:00' });
  await page.getByRole('button', { name: /New month/ }).click();
  await page.getByRole('button', { name: 'Yes, it came' }).click();
  await expect(page.getByText('Salary came in')).toBeVisible();
  await page.getByRole('button', { name: /^Set aside/ }).click();
  await page.getByRole('button', { name: 'More: Goa trip' }).click();
  await page.getByRole('button', { name: 'Done' }).click();
  await page.locator('.flow').getByRole('button', { name: 'Change' }).click();
  for (const k of '11200') await page.getByRole('dialog').getByRole('button', { name: k, exact: true }).click();
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('₹400 a day')).toBeVisible();
  await page.getByRole('button', { name: 'Start the month' }).click();
  await expect(page.locator('.silk .hero')).toHaveText('₹400');
  await expect(page.getByRole('button', { name: /New month/ })).toHaveCount(0);
  expect(await saves(page)).toEqual([6_000_00, 2_000_00]);
  const [plan] = (await records(page, 'plan')).map((r) => r.data as MonthPlan);
  expect(plan).toMatchObject({ got: 38_000_00, live: 11_200_00 });
});
test('opened again it changes the month and doubles nothing, and Undo takes it back', async ({ page }) => {
  await open(page, '/payday', { at: '2027-02-01T10:30' });
  await page.getByRole('button', { name: 'Start the month' }).click();
  await expect(page.locator('.silk .hero')).toBeVisible();
  await page.evaluate(async () => ((await import('/src/router.tsx' as string)) as { go: (to: string) => void }).go('/payday'));
  await page.getByRole('button', { name: /^Set aside/ }).click();
  await page.getByRole('button', { name: 'Less: Laptop' }).click();
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Save the changes' }).click();
  await expect.poll(() => saves(page)).toEqual([5_500_00, 1_500_00]);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(() => saves(page)).toEqual([6_000_00, 1_500_00]);
  expect(await records(page, 'plan')).toHaveLength(1);
});
