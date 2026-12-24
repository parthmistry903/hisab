import { expect, test } from '@playwright/test';
import { open } from './help.ts';

test('a limit is typed, suggested and taken away again', async ({ page }) => {
  await open(page, '/limits');
  await page.getByRole('button', { name: /^Home/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Limit for Home' });
  await sheet.getByRole('button', { name: /^Usually ₹10,/ }).click();
  await sheet.getByRole('button', { name: 'Delete' }).click();
  await sheet.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('button', { name: /^Home.*₹1,0\d\d$/ })).toBeVisible();
  // The first key replaces what stood there
  await page.getByRole('button', { name: /^Food/ }).click();
  for (const k of ['4', '0', '0', '0']) await page.getByRole('dialog').getByRole('button', { name: k, exact: true }).click();
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('button', { name: /^Food.*₹4,000$/ })).toBeVisible();
  await page.getByRole('button', { name: /^Food/ }).click();
  await page.getByRole('button', { name: 'Remove the limit' }).click();
  await expect(page.getByRole('button', { name: /^Food.*Set$/ })).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('button', { name: /^Food.*₹4,000$/ })).toBeVisible();
});
test('Plan looks back to an older month', async ({ page }) => {
  await open(page, '/plan');
  await expect(page.getByRole('region', { name: 'This month' })).toContainText('Came in this month₹39,500');
  await page.getByRole('button', { name: 'January' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'December' }).click();
  await expect(page.getByRole('region', { name: 'This month' })).toContainText('December₹38,000');
});
