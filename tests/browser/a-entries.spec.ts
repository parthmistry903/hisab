import { expect, type Page, test } from '@playwright/test';
import { open, records } from './help.ts';

const find = (p: Page) => p.getByRole('textbox', { name: 'Search' });
const row = (p: Page, text: string) => p.locator('.card.list .item', { hasText: text });
const button = (p: Page, name: string | RegExp) => p.getByRole('button', { name });
const sheet = (p: Page, name: string | RegExp) => p.locator('.sheet').getByRole('button', { name });
const one = async (p: Page, key: string): Promise<Record<string, unknown> | undefined> =>
  (await records(p, 'entry')).find((r) => r.key === key)?.data as unknown as Record<string, unknown> | undefined;
const keyOf = (p: Page): string => new URL(p.url()).pathname.split('/')[2] ?? '';

test('find by name, by amount, nothing, and back to all', async ({ page }) => {
  await open(page, '/entries');
  await expect(row(page, 'Vegetables').first()).toBeVisible();
  await find(page).fill('pav bhaji');
  await expect(page.locator('.item .row').first()).toHaveText('Pav bhaji');
  await find(page).fill('1,200');
  await expect(page.getByText(/^\d+ entries, ₹/)).toBeVisible();
  for (const t of await page.locator('.item').allInnerTexts()) expect(t).toMatch(/Gym|Dinner with friends/);
  await find(page).fill('zzz');
  await expect(page.getByText('Nothing with that name')).toBeVisible();
  await button(page, 'Show all entries').click();
  await expect(row(page, 'Vegetables').first()).toBeVisible();
  await expect(find(page)).toHaveValue('');
});
test('the pills show only their kind, and the sum fits', async ({ page }) => {
  await open(page, '/entries');
  await button(page, 'Got').click();
  await expect(page.getByText(/^\d+ entries, \+₹/)).toBeVisible();
  await expect(row(page, 'Logo work')).toBeVisible();
  await expect(row(page, 'Chai')).toHaveCount(0);
  await button(page, 'Friends').click();
  await expect(page.getByText('3 entries, ₹560')).toBeVisible();
});
test('a filter from a chart: words, off again, and back to the chart', async ({ page }) => {
  await open(page, '/charts');
  await page.evaluate(async () => (await import('/src/ui.ts' as string)).showEntries({ cats: ['food'], from: '2027-01-01', to: '2027-01-31' }));
  const pill = button(page, /Food, January/);
  await expect(pill).toBeVisible();
  const sum = await page.evaluate(async () => {
    const { book } = await import('/src/data/store.ts' as string);
    const { byCat, money, periodOf } = await import('/src/money/index.ts' as string);
    return money(byCat(book.value, periodOf('2027-01-19', 1), '2027-01-19', 1).find((c: { cat: string }) => c.cat === 'food').paise);
  });
  await expect(page.getByText(`35 entries, ${sum}`)).toBeVisible();
  await page.locator('.item').first().click();
  await expect(page.locator('.one-big')).toBeVisible();
  await button(page, 'Back').click();
  await expect(pill).toBeVisible();
  await button(page, 'Back').click();
  await expect(page).toHaveURL(/\/charts$/);
  // The next time nothing of it is left
  await page.getByRole('link', { name: 'Entries' }).click();
  await expect(row(page, 'Vegetables').first()).toBeVisible();
  await expect(pill).toHaveCount(0);
});
test('small spends of a chart: the × takes everything off, the text too, and the keyboard stays closed', async ({ page }) => {
  await open(page, '/charts');
  await page.evaluate(async () => (await import('/src/ui.ts' as string)).showEntries({ text: 'Chai', from: '2027-01-01', to: '2027-01-31', most: 10_000, noChecks: true }));
  await expect(find(page)).toHaveValue('Chai');
  await expect(find(page)).not.toBeFocused();
  await button(page, /up to ₹100, January/).click();
  await expect(find(page)).toHaveValue('');
  await expect(row(page, 'Vegetables').first()).toBeVisible();
});
test('the × takes the filter off, the sheet puts one on', async ({ page }) => {
  await open(page, '/entries');
  await button(page, 'Filter').click();
  await sheet(page, 'Fun').click();
  await sheet(page, 'Credit card').click();
  await sheet(page, 'December 2026').click();
  await sheet(page, /^Show \d+ entr/).click();
  const pill = button(page, /Fun, Credit card, December 2026/);
  await expect(pill).toBeVisible();
  await expect(button(page, 'Filter, something is chosen')).toBeVisible();
  await pill.click();
  await expect(pill).toHaveCount(0);
  await expect(row(page, 'Vegetables').first()).toBeVisible();
});
test('one entry: every change is saved at once', async ({ page }) => {
  await open(page, '/entries');
  await row(page, 'Vegetables').first().click();
  await expect(page.locator('.one-big')).toBeVisible();
  const key = keyOf(page);
  await button(page, /^Change the amount/).click();
  for (const k of ['1', '6', '0']) await page.locator('.sheet .pad').getByRole('button', { name: k, exact: true }).click();
  await sheet(page, 'Done').click();
  await expect(page.locator('.one-big .xl')).toHaveText('₹160');
  await button(page, /^Name/).click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('Milk');
  await page.keyboard.press('Enter');
  await button(page, /^Note/).click();
  await page.keyboard.type('for the week');
  await page.locator('.line-over').getByRole('button', { name: 'Done' }).click();
  await button(page, /^Category/).click();
  await sheet(page, 'Food').click();
  await button(page, /^Paid from/).click();
  await sheet(page, /^Cash/).click();
  await button(page, /^When/).click();
  await page.locator('.sheet input[type=time]').fill('08:15');
  await sheet(page, 'Yesterday').click();
  await page.getByRole('switch', { name: 'Spread over the month' }).click();
  await expect
    .poll(() => one(page, key))
    .toMatchObject({ paise: 160_00, name: 'Milk', note: 'for the week', cat: 'food', acc: 'cash', day: '2027-01-18', time: Date.parse('2027-01-18T08:15:00+05:30'), spread: true });
  await page.waitForTimeout(150);
  await page.reload();
  await expect(page.locator('.one-big .xl')).toHaveText('₹160');
  await expect(button(page, /^When/)).toContainText('Yesterday, 08:15');
});
test('all six kinds open, and from and to can never be the same', async ({ page }) => {
  await open(page, '/entries');
  const keys = await page.evaluate(async () => {
    const { book } = await import('/src/data/store.ts' as string);
    const { addEntry } = await import('/src/data/acts.ts' as string);
    addEntry({ type: 'gave', paise: 5_000, person: 'ravi', acc: 'bank' });
    return ['out', 'in', 'move', 'save', 'gave', 'got'].map((t) => (book.value.entries as { key: string; type: string }[]).find((e) => e.type === t)?.key);
  });
  for (const [i, label] of ['Paid from', 'Into', 'From', 'Goal', 'Friend', 'Friend'].entries()) {
    await page.evaluate(async (k) => (await import('/src/router.tsx' as string)).go(`/entries/${k}`), keys[i]);
    await expect(button(page, new RegExp(`^${label}`)), label).toBeVisible();
  }
  await page.evaluate(async (k) => (await import('/src/router.tsx' as string)).go(`/entries/${k}`), keys[2]);
  const before = await one(page, keys[2] ?? '');
  await button(page, /^To/).click();
  await sheet(page, /^Bank/).click();
  expect(await one(page, keys[2] ?? '')).toMatchObject({ acc: before?.to, to: 'bank' });
});
test('delete goes back to the list, undo brings it back, same again adds it for today', async ({ page }) => {
  await open(page, '/entries');
  const before = (await records(page, 'entry')).length;
  await row(page, 'Vegetables').first().click();
  await button(page, 'Delete').click();
  await expect(page).toHaveURL(/\/entries$/);
  await expect(page.getByText('₹145 deleted')).toBeVisible();
  expect((await records(page, 'entry')).length).toBe(before - 1);
  await button(page, 'Undo').click();
  await expect(row(page, 'Vegetables').first()).toBeVisible();
  await row(page, 'Cloud storage').first().click();
  await expect(page.getByText('Paid for the bill of 10 Jan')).toBeVisible();
  await button(page, 'Same again today').click();
  await expect(page.getByText('₹75 for Cloud storage')).toBeVisible();
  const copy = (await records(page, 'entry')).toSorted((a, b) => b.at - a.at)[0]?.data as unknown as Record<string, unknown>;
  expect(copy).toMatchObject({ day: '2027-01-19', from: 'hand', name: 'Cloud storage' });
  expect(copy.bill).toBeUndefined();
});
test('an entry that does not exist: a calm page and a way back', async ({ page }) => {
  await open(page, '/entries/not-there');
  await expect(page.getByText('This entry is not here')).toBeVisible();
  await button(page, 'All entries').click();
  await expect(page).toHaveURL(/\/entries$/);
});
test('ten years: the list grows without a jump, and searching stays quick', async ({ page }) => {
  await open(page, '/');
  await page.evaluate(async () => {
    const { putAll } = await import('/src/data/store.ts' as string);
    const { addDays, msOf } = await import('/src/money/index.ts' as string);
    const names = ['Chai', 'Metro', 'Lunch', 'Vegetables', 'Bike taxi', 'Book store', 'Medicines'];
    const list = [];
    for (let i = 0; i < 15_000; i++) {
      const day = addDays('2026-07-31', -Math.floor(i / 4));
      list.push([
        'entry',
        `t${i}`,
        { type: 'out', paise: 1_000 + (i % 300) * 100, day, time: msOf(day, `1${i % 9}:00`), cat: 'food', acc: 'bank', name: names[i % 7], from: 'hand' },
      ]);
    }
    await putAll(list);
  });
  await page.getByRole('link', { name: 'Entries' }).click();
  await expect(row(page, 'Vegetables').first()).toBeVisible();
  const { typing, days, jump } = await page.evaluate(async () => {
    const frame = () => new Promise((r) => requestAnimationFrame(r));
    const count = () => document.querySelectorAll('.day-head').length;
    const start = count();
    // The end comes near: more days are added below, and what he looks at stays where it is
    scrollTo(0, document.body.scrollHeight - innerHeight * 2);
    await frame();
    const seen = document.elementsFromPoint(190, 400).find((e) => e.matches('.item')) as HTMLElement;
    const top = seen.getBoundingClientRect().top;
    for (let i = 0; i < 60 && count() === start; i++) await frame();
    const jump = Math.abs(seen.getBoundingClientRect().top - top);
    const days = [start, count()];
    scrollTo(0, 0);
    const input = document.querySelector('.find input') as HTMLInputElement;
    const typing: number[] = [];
    for (const text of ['r', 'ra', 'rap', 'rapi', 'rapid']) {
      const t = performance.now();
      input.value = text;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await Promise.resolve();
      document.body.getBoundingClientRect();
      typing.push(performance.now() - t);
      await frame();
    }
    return { typing, days, jump };
  });
  console.log('typing in 15,000 entries', typing.map(Math.round).join(', '), 'ms, days', days.join(' then '));
  expect(days).toEqual([60, 120]);
  expect(jump).toBeLessThan(1);
  expect(typing.toSorted((a, b) => a - b)[2]).toBeLessThan(100);
});
