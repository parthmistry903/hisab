import { expect, type Page, test } from '@playwright/test';
import { open } from './help.ts';

const rupees = (text: string): number => Number(text.replace('−', '-').replace(/[^\d.-]/g, ''));
/** The own spending of all entries that the last tap has asked for. */
const askedSum = (p: Page): Promise<number> =>
  p.evaluate(async () => {
    const load = <T>(path: string): Promise<T> => import(path) as Promise<T>;
    const { asked } = await load<{ asked: { value: object } }>('/src/ui.ts');
    const { book } = await load<{ book: { value: object } }>('/src/data/store.ts');
    const { find, ownOf } = await load<{ find: (b: object, a: object) => object[]; ownOf: (e: object) => number }>('/src/money/index.ts');
    return Math.round(find(book.value, asked.value).reduce((s, e) => s + ownOf(e), 0) / 100);
  });
const card = (p: Page, name: string) => p.getByRole('region', { name });

for (const mood of ['calm', 'over'])
  test(`every bar of "Where it went" is the sum of the entries it opens (${mood})`, async ({ page }) => {
    await open(page, '/charts', { mood });
    // A repair of the balance is in the list of entries, but never in a chart
    await page.evaluate(async () => {
      const { addEntry } = (await import('/src/data/acts.ts' as string)) as { addEntry: (e: object) => void };
      addEntry({ type: 'out', paise: 14_200, cat: 'food', acc: 'bank', from: 'check' });
    });
    const bars = card(page, 'Where it went').locator('.rank button');
    const n = await bars.count();
    expect(n).toBeGreaterThan(4);
    for (let i = 0; i < n; i++) {
      const shown = rupees(await bars.nth(i).locator('.sum').innerText());
      await bars.nth(i).click();
      await expect(page).toHaveURL(/\/entries$/);
      expect(await askedSum(page)).toBe(shown);
      await page.goBack();
      await page.waitForSelector('.rank');
    }
  });
test('small spends open exactly the small ones', async ({ page }) => {
  await open(page, '/charts');
  const row = card(page, 'Small spends').getByRole('button', { name: /Lunch/ });
  const shown = rupees(await row.locator('.sum').innerText());
  await row.click();
  await expect(page).toHaveURL(/\/entries$/);
  expect(await askedSum(page)).toBe(shown);
});
test('dragging over the running total reads both months, and lets go again', async ({ page }) => {
  await open(page, '/charts');
  const run = card(page, 'Spent, without bills');
  const box = await run.locator('svg').boundingBox();
  if (!box) throw new Error('no chart');
  const at = (d: number): number => box.x + 2 + ((d - 1) / 30) * (box.width - 8);
  await page.mouse.move(at(3), box.y + 60);
  await page.mouse.down();
  await page.mouse.move(at(10), box.y + 60, { steps: 4 });
  await expect(run).toContainText('By 10 January');
  await expect(run.locator('.tag')).toHaveText(/^₹[\d,]+ in December$/);
  await page.mouse.move(at(25), box.y + 60);
  await expect(run).toContainText('By 25 December');
  await page.mouse.up();
  await page.mouse.move(2, 2);
  await expect(run.locator('.tag')).toHaveText(/more$/);
});
test('months: back to the first one, never into the future, and a tap on a month goes there', async ({ page }) => {
  await open(page, '/charts');
  const next = page.getByRole('button', { name: 'Next month' });
  const back = page.getByRole('button', { name: 'Month before' });
  await expect(next).toBeDisabled();
  for (const m of ['December', 'November', 'October', 'September', 'August']) {
    await back.click();
    await expect(page.locator('.month')).toContainText(m);
  }
  await expect(back).toBeDisabled();
  await page.getByRole('button', { name: /^November: .* Show this month/ }).click();
  await expect(page.locator('.month')).toContainText('November');
});
test('a day opens below the calendar, and the list has the numbers of the chart', async ({ page }) => {
  await open(page, '/charts');
  const days = card(page, 'Day by day');
  await days.getByRole('button', { name: /^Saturday 16 January/ }).click();
  await expect(days.getByRole('heading', { name: 'Saturday 16 January' })).toBeVisible();
  await expect(days).toContainText('Dinner with friends');
  await page.getByRole('button', { name: 'Show Kept each month as list' }).click();
  await expect(page.getByRole('table', { name: 'Kept each month' }).getByRole('row')).toHaveCount(7);
});
