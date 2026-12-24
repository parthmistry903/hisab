import { expect, type Page, test } from '@playwright/test';
import { open, records } from './help.ts';

type E = { data: Record<string, unknown> };
const add = (p: Page) => p.getByRole('button', { name: 'Add', exact: true });
const pad = (p: Page, k: string) => p.locator('.adding .pad').getByRole('button', { name: k === '.' ? 'Point' : k === '⌫' ? 'Delete' : k, exact: true });
const type = async (p: Page, amount: string): Promise<void> => {
  for (const k of amount) await pad(p, k).click();
};
const place = (p: Page, name: string) => p.locator('.adding .where').getByRole('button', { name, exact: true });
const pill = (p: Page, name: string | RegExp) => p.locator('.adding .details').getByRole('button', { name });
const sheet = (p: Page, name: string | RegExp) => p.locator('.sheet').getByRole('button', { name });
const kind = (p: Page, name: string) => p.getByRole('radio', { name }).click();
/** The entry that was not there before. */
const newest = async (p: Page): Promise<Record<string, unknown>> => {
  await expect(p.locator('.adding')).toHaveCount(0);
  const all = (await records(p, 'entry')) as unknown as (E & { at: number })[];
  return all.toSorted((a, b) => b.at - a.at)[0]?.data ?? {};
};
const count = async (p: Page): Promise<number> => (await records(p, 'entry')).length;

test('₹120 for food is five taps, and undo takes it back', async ({ page }) => {
  await open(page);
  const before = await count(page);
  let taps = 0;
  await page.exposeFunction('tapped', () => taps++);
  await page.evaluate(() => addEventListener('pointerdown', () => (window as unknown as { tapped: () => void }).tapped(), true));
  await add(page).click();
  await type(page, '120');
  await expect(page.getByText('Leaves ₹109 for today')).toBeVisible();
  await place(page, 'Food').click();
  expect(await newest(page)).toMatchObject({ type: 'out', paise: 120_00, cat: 'food', acc: 'bank', day: '2027-01-19', from: 'hand' });
  expect(taps).toBe(5);
  await expect(page.getByText('₹120 for Food')).toBeVisible();
  expect(await count(page)).toBe(before + 1);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(() => count(page)).toBe(before);
});
test('the pad takes a digit within 150 ms after the tap on the plus', async ({ page }) => {
  await open(page);
  const times = await page.evaluate(async () => {
    const list: number[] = [];
    const frame = () => new Promise((r) => requestAnimationFrame(r));
    for (let i = 0; i < 5; i++) {
      const start = performance.now();
      (document.querySelector('.tabs .add') as HTMLElement).click();
      while (!document.querySelector('.adding .pad button')) await Promise.resolve().then(frame);
      document.querySelector('.adding .pad button')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
      while (!document.querySelector('.adding .typing')?.textContent?.includes('1')) await frame();
      list.push(performance.now() - start);
      (document.querySelector('.adding [aria-label="Close"]') as HTMLElement).click();
      while (document.querySelector('.adding')) await frame();
    }
    return list;
  });
  console.log('plus to digit', times.map(Math.round).join(', '), 'ms');
  expect(times.toSorted((a, b) => a - b)[2]).toBeLessThan(150);
  expect(Math.max(...times.slice(1))).toBeLessThan(150);
});
test('without an amount nothing is saved, and a double tap saves once', async ({ page }) => {
  await open(page);
  const before = await count(page);
  await add(page).click();
  await place(page, 'Food').click();
  await expect(page.getByText('Type the amount first')).toBeVisible();
  await expect(page.locator('.adding .shake')).toBeVisible();
  expect(await count(page)).toBe(before);
  await type(page, '50');
  await place(page, 'Food').dblclick();
  await expect(page.locator('.adding')).toHaveCount(0);
  expect(await count(page)).toBe(before + 1);
});
test('account, yesterday and a name. The name moves the soft background and nothing else moves', async ({ page }) => {
  await open(page);
  await add(page).click();
  await type(page, '85.5');
  const order = await page.locator('.adding .where').innerText();
  await pill(page, 'Bank').click();
  await sheet(page, /^Cash/).click();
  await pill(page, 'Today').click();
  await sheet(page, 'Yesterday').click();
  await pill(page, 'Name').click();
  await expect(page.getByRole('textbox', { name: 'Name' })).toBeFocused();
  await page.keyboard.type('medi');
  await page.getByRole('button', { name: /^Medicines/ }).click();
  await expect(pill(page, 'Medicines')).toBeVisible();
  await expect(page.locator('.adding .likely')).toHaveText('Health');
  expect(await page.locator('.adding .where').innerText()).toBe(order);
  await place(page, 'Health').click();
  expect(await newest(page)).toMatchObject({ paise: 85_50, cat: 'health', acc: 'cash', day: '2027-01-18', name: 'Medicines' });
});
test('a new name with the keyboard: Enter is done, Escape keeps the old one', async ({ page }) => {
  await open(page);
  await add(page).click();
  await pill(page, 'Name').click();
  await page.keyboard.type('  Uber   home ');
  await page.keyboard.press('Enter');
  await expect(pill(page, 'Uber home')).toBeVisible();
  await pill(page, 'Uber home').click();
  await page.keyboard.type('x');
  await page.keyboard.press('Escape');
  await expect(pill(page, 'Uber home')).toBeVisible();
  await type(page, '90');
  await expect(page.locator('.adding .likely')).toHaveText('Travel');
});
test('a big amount can be spread, a small one is not asked about', async ({ page }) => {
  await open(page);
  await add(page).click();
  await type(page, '400');
  await expect(pill(page, 'Spread')).toHaveCount(0);
  await type(page, '0');
  await expect(page.getByText('over for today')).toBeVisible();
  await pill(page, 'Spread').click();
  await sheet(page, 'Spread it').click();
  await expect(pill(page, 'Spread')).toHaveAttribute('aria-pressed', 'true');
  await place(page, 'Shopping').click();
  expect(await newest(page)).toMatchObject({ paise: 4_000_00, spread: true, cat: 'shopping' });
});
test('an amount that fits an open bill pays it, and today does not change', async ({ page }) => {
  await open(page);
  const number = page.locator('.silk .hero');
  const before = await number.innerText();
  await add(page).click();
  await type(page, '589');
  await pill(page, 'This is Wi-Fi').click();
  await expect(page.getByText('Already taken off')).toBeVisible();
  await place(page, 'Bills').click();
  expect(await newest(page)).toMatchObject({ bill: 'wifi', due: '2027-01-24', name: 'Wi-Fi', cat: 'bills', from: 'bill' });
  await expect(number).toHaveText(before);
});
test('got: the salary that is expected, from a friend, a refund', async ({ page }) => {
  await open(page, '/', { at: '2027-01-30T18:20' });
  await add(page).click();
  await kind(page, 'Got');
  await page.getByRole('button', { name: /^Salary \+₹38,000/ }).click();
  expect(await newest(page)).toMatchObject({ type: 'in', paise: 38_000_00, bill: 'salary', due: '2027-02-01', cat: 'salary', from: 'bill' });
  await add(page).click();
  await kind(page, 'Got');
  await type(page, '300');
  await place(page, 'From a friend').click();
  await sheet(page, /^Ravi/).click();
  expect(await newest(page)).toMatchObject({ type: 'got', paise: 300_00, person: 'ravi', acc: 'bank' });
  await add(page).click();
  await kind(page, 'Got');
  await type(page, '799');
  await place(page, 'Refund').click();
  await sheet(page, 'Shopping').click();
  expect(await newest(page)).toMatchObject({ type: 'in', paise: 799_00, refund: true, cat: 'shopping' });
});
test('moved: turned around, to a goal, to a new friend, never to the same account', async ({ page }) => {
  await open(page);
  const start = async (amount: string): Promise<void> => {
    await add(page).click();
    await kind(page, 'Moved');
    await type(page, amount);
  };
  await start('500');
  await page.getByRole('button', { name: 'Turn around' }).click();
  await page.getByRole('button', { name: 'Move ₹500' }).click();
  expect(await newest(page)).toMatchObject({ type: 'move', acc: 'cash', to: 'bank' });
  await start('500');
  await page.locator('.from-to .end').first().click();
  await sheet(page, /^Cash/).click();
  await expect(page.locator('.from-to .end').last()).toContainText('Bank');
  await page.locator('.from-to .end').last().click();
  await expect(sheet(page, /^Cash/)).toHaveCount(0);
  await sheet(page, /^Laptop/).click();
  await page.getByRole('button', { name: 'Set aside ₹500' }).click();
  const saved = await newest(page);
  expect(saved).toMatchObject({ type: 'save', goal: 'laptop', paise: 500_00 });
  expect(saved.acc).toBeUndefined();
  await start('200');
  await page.locator('.from-to .end').last().click();
  await sheet(page, 'New friend').click();
  await page.keyboard.type('Isha');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Give ₹200' }).click();
  const gave = await newest(page);
  expect(gave).toMatchObject({ type: 'gave', acc: 'bank', paise: 200_00 });
  expect((await records(page, 'person')).some((r) => r.key === gave.person && (r.data as { name: string }).name === 'Isha')).toBe(true);
});
test('a half-typed amount survives closing the app for ten minutes, not longer', async ({ page }) => {
  await open(page);
  await add(page).click();
  await type(page, '345');
  await expect(page.locator('.adding .typing')).toHaveText('₹345');
  await page.waitForTimeout(200);
  await page.reload();
  await expect(page.locator('.adding .typing')).toHaveText('₹345');
  await page.evaluate(async () => {
    const { getMeta, setMeta } = await import('/src/data/db.ts' as string);
    const old = await getMeta('draft');
    await setMeta('draft', { ...old, at: old.at - 11 * 60_000 });
  });
  await page.reload();
  await page.waitForSelector('main');
  await expect(page.locator('.adding')).toHaveCount(0);
  // Closing it himself forgets it at once
  await add(page).click();
  await type(page, '9');
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page.locator('.adding')).toHaveCount(0);
  await page.reload();
  await page.waitForSelector('main');
  await expect(page.locator('.adding')).toHaveCount(0);
});
test('a laptop: digits, comma, backspace, Escape and Enter', async ({ page }) => {
  await open(page);
  await add(page).click();
  await page.keyboard.type('129');
  await page.keyboard.press('Backspace');
  await page.keyboard.type(',5');
  await expect(page.locator('.adding .typing')).toHaveText('₹12.5');
  await page.keyboard.press('Escape');
  await expect(page.locator('.adding')).toHaveCount(0);
  await add(page).click();
  await page.keyboard.type('30');
  const likely = await page.locator('.adding .likely').innerText();
  await page.keyboard.press('Enter');
  await expect(page.getByText(`₹30 for ${likely}`)).toBeVisible();
});
test('what another screen gives is used', async ({ page }) => {
  await open(page);
  await page.evaluate(async () => (await import('/src/ui.ts' as string)).openAdd({ paise: 70_050, cat: 'fun', name: 'Bowling', day: '2027-01-17', acc: 'card', spread: true }));
  await expect(page.locator('.adding .typing')).toHaveText('₹700.5');
  await expect(page.locator('.adding .likely')).toHaveText('Fun');
  await page.keyboard.press('Enter');
  expect(await newest(page)).toMatchObject({ paise: 700_50, cat: 'fun', name: 'Bowling', day: '2027-01-17', acc: 'card', spread: true });
});
test('ten different spends in a row', async ({ page }) => {
  await open(page);
  const before = await count(page);
  const start = Date.now();
  for (const [amount, cat] of [
    ['20', 'Food'],
    ['30', 'Travel'],
    ['145', 'Home'],
    ['320', 'Fun'],
    ['799', 'Shopping'],
    ['60', 'Study'],
    ['120', 'Health'],
    ['90', 'Food'],
    ['45.50', 'Travel'],
    ['210', 'Home'],
  ] as const) {
    await add(page).click();
    await type(page, amount);
    await place(page, cat).click();
    await expect(page.locator('.adding')).toHaveCount(0);
  }
  console.log('ten spends', Date.now() - start, 'ms');
  expect(await count(page)).toBe(before + 10);
});
