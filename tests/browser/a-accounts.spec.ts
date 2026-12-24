import { expect, type Page, test } from '@playwright/test';
import { open, records } from './help.ts';

const button = (p: Page, name: string | RegExp) => p.getByRole('button', { name });
const sheet = (p: Page) => p.locator('.sheet');
const type = async (p: Page, amount: string): Promise<void> => {
  for (const k of amount) await sheet(p).locator('.pad').getByRole('button', { name: k, exact: true }).click();
};
const state = (p: Page) =>
  p.evaluate(async () => {
    const { book } = await import('/src/data/store.ts' as string);
    const m = await import('/src/money/index.ts' as string);
    const period = m.periodOf('2027-01-19', 1);
    return {
      sums: Object.fromEntries(m.balances(book.value)),
      spent: m.safeToSpend(book.value, '2027-01-19').spentToday,
      cats: JSON.stringify(m.byCat(book.value, period, '2027-01-19', 1)),
      n: book.value.entries.length,
    };
  });

test('a balance that does not fit is repaired with one entry, charts and spending stay', async ({ page }) => {
  await open(page, '/accounts/bank');
  const a = await state(page);
  await button(page, 'Check the balance').click();
  await type(page, String((a.sums.bank - 142_00) / 100));
  await expect(page.getByText('₹142 is missing')).toBeVisible();
  await button(page, 'Add ₹142 as Other').click();
  const b = await state(page);
  expect(b).toEqual({ ...a, sums: { ...a.sums, bank: a.sums.bank - 142_00 }, n: a.n + 1 });
  await expect(page.locator('.item').first()).toContainText('Not written down');
  // The next look fits with one tap
  await button(page, 'Check the balance').click();
  await button(page, /^It shows/).click();
  await expect(page.getByText('It fits')).toBeVisible();
  expect((await state(page)).n).toBe(a.n + 1);
});
test('too much, undo, and looking for it', async ({ page }) => {
  await open(page, '/accounts/cash');
  const a = await state(page);
  await button(page, 'Check the balance').click();
  await type(page, String(a.sums.cash / 100 + 50));
  await expect(page.getByText('₹50 too much')).toBeVisible();
  await button(page, 'Add ₹50 as Extra').click();
  expect((await state(page)).sums.cash).toBe(a.sums.cash + 50_00);
  await button(page, 'Undo').click();
  await expect.poll(() => state(page)).toEqual(a);
  await button(page, 'Check the balance').click();
  await type(page, '1');
  await button(page, 'I will look for it').click();
  await expect(page).toHaveURL(/\/entries$/);
  await expect(button(page, /Cash, since 7 Jan/)).toBeVisible();
});
test('a credit card says what is to pay', async ({ page }) => {
  await open(page, '/accounts');
  await expect(button(page, /^Credit card/)).toContainText('₹1,528 to pay');
  await button(page, /^Credit card/).click();
  await button(page, 'Check the balance').click();
  await type(page, '1600');
  await expect(page.getByText('₹72 is missing')).toBeVisible();
  await button(page, 'Add ₹72 as Other').click();
  await expect(page.locator('.one-big .xl')).toHaveText('₹1,600');
});
test('a new account, changed, used first and hidden', async ({ page }) => {
  await open(page, '/accounts/new');
  await button(page, /tap to change/).click();
  await type(page, '750');
  await button(page, 'Done').click();
  await button(page, /^Kind/).click();
  await button(page, /^Wallet/).click();
  await button(page, /^Name/).click();
  await page.keyboard.type('UPI Lite');
  await page.keyboard.press('Enter');
  await button(page, /^Last digits/).click();
  await page.keyboard.type('XX-554821');
  await page.keyboard.press('Enter');
  await button(page, 'Add UPI Lite').click();
  await expect(page).toHaveURL(/\/accounts$/);
  const made = (await records(page, 'acc')).find((r) => (r.data as { name: string }).name === 'UPI Lite');
  expect(made?.data).toMatchObject({ type: 'wallet', start: 750_00, since: '2027-01-19', last4: '4821', order: 5 });
  await button(page, /^UPI Lite/).click();
  await button(page, 'Hide UPI Lite').click();
  await expect(page.getByText('Move the ₹750 first. Then you can hide it.')).toBeVisible();
  await page.getByRole('switch', { name: 'Use this one first' }).click();
  await expect(button(page, 'Hide UPI Lite')).toHaveCount(0);
  await page.evaluate(async () => (await import('/src/router.tsx' as string)).go('/'));
  await button(page, 'Add').click();
  await expect(page.locator('.adding .details')).toContainText('UPI Lite');
});
test('the card on Sunday: Not now is enough for the week, a check too', async ({ page }) => {
  await open(page, '/', { at: '2027-01-10T09:59' });
  await expect(page.getByText('Does your balance still fit?')).toHaveCount(0);
  await open(page, '/', { at: '2027-01-10T11:00' });
  await expect(page.getByText('Does your balance still fit?')).toBeVisible();
  await button(page, 'Not now').click();
  await expect(page.getByText('Does your balance still fit?')).toHaveCount(0);
  await page.reload();
  await page.waitForSelector('main');
  await page.waitForTimeout(300);
  await expect(page.getByText('Does your balance still fit?')).toHaveCount(0);
  await open(page, '/', { at: '2027-01-10T11:00' });
  await button(page, 'Check, one minute').click();
  await button(page, /^It shows/).click();
  await expect(page.getByText('Does your balance still fit?')).toHaveCount(0);
});
