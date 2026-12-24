import { expect, type Page, test } from '@playwright/test';
import { open, records } from './help.ts';

const button = (p: Page, name: string | RegExp) => p.getByRole('button', { name });
const sheet = (p: Page) => p.locator('.sheet');
const face = (p: Page, name: string) => sheet(p).locator('.split-who button', { hasText: name });
const type = async (p: Page, where: string, amount: string): Promise<void> => {
  for (const k of amount)
    await p
      .locator(`${where} .pad`)
      .getByRole('button', { name: k === '.' ? 'Point' : k, exact: true })
      .click();
};
const startSplit = async (p: Page, amount: string): Promise<void> => {
  await button(p, 'Add').click();
  await type(p, '.adding', amount);
  await p.locator('.adding .details').getByRole('button', { name: 'Split' }).click();
};
const place = async (p: Page, name: string): Promise<Record<string, unknown>> => {
  await p.locator('.adding .where').getByRole('button', { name, exact: true }).click();
  await expect(p.locator('.adding')).toHaveCount(0);
  return (await records(p, 'entry')).toSorted((a, b) => b.at - a.at)[0]?.data as unknown as Record<string, unknown>;
};
/** The number of today and what everybody owes, in paise. */
const state = (p: Page) =>
  p.evaluate(async () => {
    const { book } = await import('/src/data/store.ts' as string);
    const m = await import('/src/money/index.ts' as string);
    const s = m.safeToSpend(book.value, '2027-01-19');
    return { now: s.now, spent: s.spentToday, bank: m.balances(book.value).get('bank'), owed: Object.fromEntries(m.debts(book.value)) };
  });

test('dinner for four, one pays back: everything is right after each step', async ({ page }) => {
  await open(page);
  const a = await state(page);
  await startSplit(page, '800');
  for (const n of ['Ravi', 'Meera', 'Dev']) await face(page, n).click();
  await expect(page.getByText('₹200 counts as your spending. ₹600 is coming back.')).toBeVisible();
  await sheet(page).getByRole('button', { name: 'Done' }).click();
  await expect(page.locator('.adding .details').getByRole('button', { name: 'With 3' })).toBeVisible();
  expect(await place(page, 'Food')).toMatchObject({ paise: 800_00, shares: { ravi: 200_00, meera: 200_00, dev: 200_00 }, acc: 'bank' });
  const b = await state(page);
  expect(b.spent - a.spent).toBe(200_00);
  expect(a.now - b.now, 'his limit counts here, so only his share lowers today').toBe(200_00);
  expect(b.bank).toBe(a.bank - 800_00);
  expect(b.owed).toEqual({ ravi: 500_00, meera: 200_00, dev: 240_00 });

  await page.getByRole('link', { name: 'Plan' }).click();
  await page.evaluate(async () => (await import('/src/router.tsx' as string)).go('/friends'));
  await expect(page.locator('.both')).toContainText('₹940');
  await button(page, /^Meera/).click();
  await page.getByRole('button', { name: 'Settle', exact: true }).click();
  await expect(page.getByText('Then you are even')).toBeVisible();
  await button(page, '₹200 came back').click();
  await expect(page.getByText('You are even')).toBeVisible();
  const c = await state(page);
  expect(c.now, 'money that comes back is not income').toBe(b.now);
  expect(c.bank).toBe(b.bank + 200_00);
  expect(c.owed.meera).toBe(0);
});
test('a part of it, then too much: he owes the rest', async ({ page }) => {
  await open(page, '/friends/ravi');
  const pay = async (amount: string): Promise<void> => {
    await page.getByRole('button', { name: 'Settle', exact: true }).click();
    await type(page, '.sheet', amount);
  };
  await pay('100');
  await expect(page.getByText('₹200 stays open')).toBeVisible();
  await sheet(page).getByRole('button', { name: 'Cash' }).click();
  await button(page, '₹100 came back').click();
  await expect(page.locator('.one-big .xl')).toHaveText('₹200');
  await pay('250');
  await expect(page.getByText('Then you owe Ravi ₹50')).toBeVisible();
  await button(page, '₹250 came back').click();
  await expect(page.locator('.one-big')).toContainText('you owe');
  await page.getByRole('button', { name: 'Settle', exact: true }).click();
  await button(page, 'Paid ₹50').click();
  await expect(page.getByText('You are even')).toBeVisible();
});
test('own amounts can never be more than the whole', async ({ page }) => {
  await open(page);
  await startSplit(page, '100.01');
  await sheet(page).getByRole('radio', { name: 'Own amounts' }).click();
  await face(page, 'Ravi').click();
  await type(page, '.sheet', '60');
  await face(page, 'Dev').click();
  await type(page, '.sheet', '45');
  await expect(face(page, 'Dev')).toContainText('₹4');
  await expect(page.getByText('₹36.01 counts as your spending. ₹64 is coming back.')).toBeVisible();
  await sheet(page).getByRole('button', { name: 'Done' }).click();
  expect(await place(page, 'Fun')).toMatchObject({ paise: 100_01, shares: { ravi: 60_00, dev: 4_00 } });
});
test('they paid: only his share is saved, and no account changes', async ({ page }) => {
  await open(page);
  const before = await state(page);
  await startSplit(page, '900');
  await sheet(page).getByRole('radio', { name: 'They paid' }).click();
  await face(page, 'Dev').click();
  await type(page, '.sheet', '300');
  await sheet(page).getByRole('button', { name: 'Done' }).click();
  await expect(page.locator('.adding .typing')).toHaveText('₹300');
  await expect(page.locator('.adding .details').getByRole('button', { name: 'Bank' })).toHaveCount(0);
  const e = await place(page, 'Food');
  expect(e).toMatchObject({ paise: 300_00, paidBy: 'dev' });
  expect(e.acc).toBeUndefined();
  const after = await state(page);
  expect(after.bank).toBe(before.bank);
  expect(after.owed.dev).toBe(40_00 - 300_00);
  expect(after.spent - before.spent).toBe(300_00);
});
test('a new friend from inside the sheet, and the same name is the same friend', async ({ page }) => {
  await open(page);
  await startSplit(page, '90');
  const add = async (name: string): Promise<void> => {
    await sheet(page).locator('.pill', { hasText: 'Friend' }).click();
    await page.keyboard.type(name);
    await page.keyboard.press('Enter');
  };
  await add('Isha');
  await expect(face(page, 'Isha')).toHaveAttribute('aria-pressed', 'true');
  await add(' RAVI ');
  await expect(face(page, 'Ravi')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('₹30 counts as your spending. ₹60 is coming back.')).toBeVisible();
  expect(await records(page, 'person')).toHaveLength(4);
});
test('changing it later: from One entry, with a new amount, and taking it off', async ({ page }) => {
  await open(page, '/entries');
  await page.locator('.item', { hasText: 'Dinner with friends' }).click();
  await button(page, /^Change the amount/).click();
  await type(page, '.sheet', '1000');
  await sheet(page).getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('Your share is ₹250')).toBeVisible();
  await button(page, 'Change').last().click();
  await face(page, 'Dev').click();
  await sheet(page).getByRole('radio', { name: 'Own amounts' }).click();
  await face(page, 'Ravi').click();
  await type(page, '.sheet', '500');
  await sheet(page).getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('Your share is ₹167')).toBeVisible();
  await button(page, /^Change the amount/).click();
  await type(page, '.sheet', '600');
  await sheet(page).getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('Friends owe ₹833 of it. Change the split first.')).toBeVisible();
  await expect(page.locator('.one-big .xl')).toHaveText('₹1,000');
  await button(page, 'Change').last().click();
  await sheet(page).getByRole('radio', { name: 'Equally' }).click();
  await face(page, 'Ravi').click();
  await face(page, 'Meera').click();
  await sheet(page).getByRole('button', { name: 'Not shared' }).click();
  await expect(button(page, /^Split With friends/)).toBeVisible();
});
test('remind: the share sheet of the phone, or copied on a laptop', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'share', { configurable: true, value: (d: { text: string }) => Promise.resolve(Object.assign(window, { shared: d.text })) });
  });
  await open(page, '/friends/ravi');
  await button(page, 'Remind').click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { shared: string }).shared)).toBe('Hi Ravi, ₹300 for Dinner with friends on 16 January.');
});
test('rename, hide only when even, and undo', async ({ page }) => {
  await open(page, '/friends/meera');
  await button(page, 'Change the name').click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type('Meera S');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Meera S' })).toBeVisible();
  await button(page, 'Hide Meera S').click();
  await expect(page).toHaveURL(/\/friends$/);
  await expect(button(page, /^Meera S/)).toHaveCount(0);
  await button(page, 'Undo').click();
  await expect(button(page, /^M Meera S|^Meera S/)).toBeVisible();
  await button(page, /Ravi/).click();
  await expect(button(page, /^Hide/)).toHaveCount(0);
});
