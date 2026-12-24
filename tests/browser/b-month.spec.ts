import { expect, type Page, test } from '@playwright/test';

/** One whole month as he lives it, only with taps: Start, salary, plan, spends, a split, a bill, a check, and the last day. */
const button = (p: Page, name: string | RegExp) => p.getByRole('button', { name, exact: typeof name === 'string' });
const pad = async (p: Page, where: string, text: string): Promise<void> => {
  for (const k of text) await p.locator(`${where} .pad`).getByRole('button', { name: k, exact: true }).click();
};
const number = async (p: Page): Promise<number> => {
  const text = (await p.locator('.silk .hero').getAttribute('aria-label')) ?? '';
  return Number(text.replace(/[^\d.]/g, '')) * ((await p.locator('.silk').getByText('Over for today').count()) ? -1 : 1);
};
const spend = async (p: Page, amount: string, cat: string): Promise<void> => {
  await button(p, 'Add').click();
  await pad(p, '.adding', amount);
  await p.locator('.adding .where').getByRole('button', { name: cat, exact: true }).click();
  await expect(p.locator('.adding')).toHaveCount(0);
};
const at = (p: Page, to: string): Promise<void> =>
  p.evaluate(async (t) => ((await import('/src/device/clock.ts' as string)) as { moveClock: (to: number) => void }).moveClock(Date.parse(`${t}:00+05:30`)), to);
const tab = (p: Page, name: string): Promise<void> => p.locator('.tabs').getByRole('link', { name }).click();
const picture = (p: Page, name: string): Promise<unknown> => (process.env.MONTH ? p.screenshot({ path: `${process.env.MONTH}/month-${name}.png` }) : Promise.resolve());

test('one whole month by hand', async ({ page }) => {
  test.setTimeout(60_000);
  await page.route('**/api/**', (r) => r.abort());
  await page.goto('/?at=2027-02-01T09:00');
  // Start: ₹4,000 in the bank, rent ₹6,500 on the 5th, ₹11,200 to live on
  await button(page, 'The 1st').click();
  await button(page, 'Next').click();
  await pad(page, '.start', '4000');
  await button(page, 'Next').click();
  await button(page, /^Rent/).click();
  await pad(page, '.sheet', '6500');
  await page.locator('.sheet').getByRole('button', { name: 'Next' }).click();
  await page.locator('.sheet').getByRole('button', { name: 'The 5th' }).click();
  await button(page, 'Next').click();
  await pad(page, '.start', '11200');
  await picture(page, '1-live');
  await button(page, 'Next').click();
  await button(page, 'Start').click();
  await expect(page.locator('.tabs')).toBeVisible();
  // Without the salary the month is short, and it says so
  await expect(page.locator('.silk')).toContainText('The month is ₹2,500 short.');
  await picture(page, '2-short');

  // The salary comes, written down in Add
  await button(page, 'Add').click();
  await page.getByRole('radio', { name: 'Got' }).click();
  await pad(page, '.adding', '30000');
  await page.locator('.adding').getByRole('button', { name: 'Salary', exact: true }).click();
  await expect(page.locator('.adding')).toHaveCount(0);
  await expect.poll(() => number(page)).toBe(400);

  // Payday: a goal first, then the plan
  await tab(page, 'Plan');
  await button(page, 'Add a goal').click();
  await button(page, 'Change the amount').click();
  await pad(page, '.sheet', '12000');
  await button(page, 'Done').click();
  await button(page, /^Name/).click();
  await expect(page.locator('.line-over[data-on="true"]')).toHaveCSS('opacity', '1');
  await page.getByRole('textbox', { name: 'Name of the goal' }).fill('Phone');
  await page.keyboard.press('Enter');
  await page.locator('.act-foot').getByRole('button', { name: 'Add' }).click();
  await expect(page.locator('.tabs')).toBeVisible();
  await page.getByRole('region', { name: 'This month' }).getByRole('button', { name: 'Change' }).click();
  await button(page, /^Set aside/).click();
  for (let i = 0; i < 4; i++) await button(page, 'More: Phone').click();
  await button(page, 'Done').click();
  await picture(page, '3-payday');
  await button(page, 'Start the month').click();
  await expect(page.locator('.tabs')).toBeVisible();
  await tab(page, 'Today');
  await expect.poll(() => number(page)).toBe(400);

  // Three quiet days, then rent
  await spend(page, '120', 'Food');
  await expect.poll(() => number(page)).toBe(280);
  await at(page, '2027-02-02T13:00');
  await spend(page, '30', 'Travel');
  await at(page, '2027-02-05T10:00');
  const before = await number(page);
  await button(page, /Rent/).click();
  await button(page, 'Paid').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await number(page), 'rent was taken off before').toBe(before);
  await picture(page, '4-rent');

  // Dinner for ₹900 with two friends: his share is ₹300
  await at(page, '2027-02-06T21:00');
  const dinner = await number(page);
  await button(page, 'Add').click();
  await pad(page, '.adding', '900');
  await page.locator('.adding .details').getByRole('button', { name: 'Split' }).click();
  await page.getByLabel('Name of your friend').fill('Ravi');
  await page.getByLabel('Name of your friend').press('Enter');
  await page.locator('.sheet').getByRole('button', { name: 'Friend' }).click();
  await page.getByLabel('Name of your friend').fill('Meera');
  await page.getByLabel('Name of your friend').press('Enter');
  await expect(page.locator('.sheet')).toContainText('₹300 counts as your spending. ₹600 is coming back.');
  await picture(page, '5-split');
  await button(page, 'Done').click();
  await page.locator('.adding .where').getByRole('button', { name: 'Food', exact: true }).click();
  await expect(page.locator('.adding')).toHaveCount(0);
  await expect.poll(() => number(page)).toBe(dinner - 300);

  // Sunday: the bank shows ₹50 less than Hisab
  await at(page, '2027-02-14T11:00');
  await button(page, 'Check, one minute').click();
  const bank = 4_000 + 30_000 - 120 - 30 - 6_500 - 900;
  await pad(page, '.sheet', String(bank - 50));
  await expect(page.locator('.sheet')).toContainText('₹50 is missing');
  await picture(page, '6-check');
  await button(page, 'Add ₹50 as Other').click();
  await expect(button(page, 'Check, one minute')).toHaveCount(0);

  // Something big, and the colour of the month follows
  await at(page, '2027-02-20T18:00');
  await expect(page.locator('.silk')).toHaveAttribute('data-mood', 'calm');
  await spend(page, '9000', 'Shopping');
  await expect(page.locator('.silk')).toHaveAttribute('data-mood', 'careful');
  await expect(page.locator('.silk')).toContainText('Over for today');
  await picture(page, '7-careful');

  // The charts know all of it, and the repair is in none of them
  await tab(page, 'Charts');
  await expect(page.getByRole('region', { name: 'Spent, without bills' }).locator('.num')).toHaveText('₹9,450');
  await expect(page.getByRole('region', { name: 'Where it went' })).toContainText('Home₹6,500');
  await picture(page, '8-charts');
  await tab(page, 'Entries');
  await picture(page, '9-entries');
  await tab(page, 'Plan');
  await expect(page.getByRole('region', { name: 'This month' })).toContainText('Came in this month₹30,000');
  await picture(page, '10-plan');

  // The last day, and the first of the next month
  await tab(page, 'Today');
  await at(page, '2027-02-28T20:00');
  await expect(page.locator('.silk')).toContainText('Last day. ₹1,750 is still free.');
  await expect(page.locator('.silk')).toContainText('Payday tomorrow');
  await picture(page, '11-last');
  await at(page, '2027-03-01T08:00');
  await expect(page.locator('.silk')).toContainText('Payday today');
  await expect(button(page, /New month/)).toBeVisible();
  await picture(page, '12-march');
});
