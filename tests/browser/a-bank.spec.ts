import { expect, type Page, test } from '@playwright/test';
import { open, records } from './help.ts';

const button = (p: Page, name: string | RegExp) => p.getByRole('button', { name });
const card = (p: Page) => p.locator('.waits').first();
const arrive = (p: Page, x: object, key = 'b2') =>
  p.evaluate(
    async ([x, key]) => {
      const time = Date.parse('2027-01-19T18:15:00+05:30');
      await (await import('/src/data/store.ts' as string)).put('inbox', key, { day: '2027-01-19', time, via: 'sms', dir: 'out', ...(x as object) });
    },
    [x, key] as const,
  );
const newest = async (p: Page): Promise<{ key: string; data: Record<string, unknown> }> =>
  (await records(p, 'entry')).toSorted((a, b) => b.at - a.at)[0] as unknown as { key: string; data: Record<string, unknown> };
const count = async (p: Page): Promise<number> => (await records(p, 'entry')).length;

test('one tap saves a bank message, and undo lets it wait again', async ({ page }) => {
  await open(page);
  const before = await count(page);
  await expect(card(page)).toContainText('Supermarket');
  await expect(card(page).locator('.pill').first()).toHaveText('Home');
  await card(page).getByRole('button', { name: 'Home' }).click();
  await expect(page.locator('.waits')).toHaveCount(0);
  const e = await newest(page);
  expect(e.key, 'the number of the bank is the key').toBe('702918273645');
  expect(e.data).toMatchObject({ type: 'out', paise: 645_00, cat: 'home', acc: 'bank', name: 'Supermarket', from: 'bank', ref: '702918273645' });
  await button(page, 'Undo').click();
  await expect(card(page)).toContainText('Supermarket');
  expect(await count(page)).toBe(before);
});
test('two wait: a double tap answers only the first one', async ({ page }) => {
  await open(page);
  await arrive(page, { paise: 90_00, who: 'Chai Point', last4: '9034' });
  await expect(card(page)).toContainText('1 more waiting');
  await card(page).locator('.pill', { hasText: 'Food' }).dblclick();
  await expect(card(page)).toContainText('Supermarket');
  expect((await records(page, 'inbox')).length).toBe(1);
  expect((await newest(page)).data).toMatchObject({ cat: 'food', acc: 'card', paise: 90_00 });
});
test('the same amount written down by hand is counted once', async ({ page }) => {
  await open(page);
  const before = await count(page);
  await arrive(page, { paise: 145_00, who: 'Vegetables Shop', ref: '702900000001' });
  await expect(card(page)).toContainText('You added it at 17:30. The same?');
  await button(page, 'Yes, the same').click();
  expect(await count(page)).toBe(before);
  expect((await newest(page)).data).toMatchObject({ name: 'Vegetables', ref: '702900000001', from: 'hand' });
  await button(page, 'Undo').click();
  await expect(card(page)).toContainText('The same?');
  await button(page, 'No, another one').click();
  await card(page).locator('.pill', { hasText: 'Home' }).click();
  expect(await count(page)).toBe(before + 1);
});
test('the salary, money of a friend, and cash from a machine', async ({ page }) => {
  await open(page, '/', { at: '2027-01-31T19:00' });
  const at = { day: '2027-01-31', time: Date.parse('2027-01-31T18:59:00+05:30') };
  await arrive(page, { ...at, dir: 'in', paise: 38_500_00, who: 'ACME Labs' }, 'x1');
  await card(page).locator('.pill').first().click();
  expect((await newest(page)).data).toMatchObject({ type: 'in', bill: 'salary', due: '2027-02-01', cat: 'salary', paise: 38_500_00 });
  await page.waitForTimeout(500);
  await arrive(page, { ...at, dir: 'in', paise: 300_00, who: 'Ravi Kumar' }, 'x2');
  await expect(card(page).locator('.pill').first()).toHaveText('From Ravi');
  await card(page).locator('.pill').first().click();
  expect((await newest(page)).data).toMatchObject({ type: 'got', person: 'ravi', acc: 'bank' });
  await page.waitForTimeout(500);
  await arrive(page, { ...at, paise: 2_000_00, cash: true, last4: '4821' }, 'x3');
  await button(page, 'Moved to Cash').click();
  expect((await newest(page)).data).toMatchObject({ type: 'move', acc: 'bank', to: 'cash', paise: 2_000_00 });
});
test('everything else: another account and shared, a bill, not mine', async ({ page }) => {
  await open(page);
  const sheet = page.locator('.sheet');
  await card(page).getByRole('button', { name: 'Other' }).click();
  await sheet.getByRole('button', { name: 'Credit card' }).click();
  await sheet.getByRole('button', { name: 'Split it with friends' }).click();
  await sheet.locator('.split-who button', { hasText: 'Dev' }).click();
  await sheet.getByRole('button', { name: 'Done' }).click();
  await sheet.locator('.where').getByRole('button', { name: 'Fun' }).click();
  expect((await newest(page)).data).toMatchObject({ paise: 645_00, shares: { dev: 322_00 }, acc: 'card', cat: 'fun', from: 'bank' });
  await arrive(page, { paise: 599_00, who: 'Jio' }, 'y1');
  await card(page).getByRole('button', { name: 'Other' }).click();
  await sheet.getByRole('button', { name: /^This is Wi-Fi/ }).click();
  expect((await newest(page)).data).toMatchObject({ paise: 599_00, bill: 'wifi', due: '2027-01-24', cat: 'bills' });
  const before = await count(page);
  await arrive(page, { paise: 10_00, who: 'Somebody' }, 'y2');
  await card(page).getByRole('button', { name: 'Other' }).click();
  await sheet.getByRole('button', { name: 'Not mine' }).click();
  await expect(page.locator('.waits')).toHaveCount(0);
  expect(await count(page)).toBe(before);
});
test('the key: made on the real server, the steps with it, a message comes in, the key ends', async ({ page, request }) => {
  await open(page, '/bank', { sample: false, at: '2027-01-19T18:20' });
  // No settings are written: this test talks to the server that all tests share, and another one needs an empty phone
  const visit = () => page.evaluate(async () => (await import('/src/router.tsx' as string)).go('/bank'));
  await visit();
  await button(page, /^Make a/).click();
  const key = (await page.locator('.key-is').innerText()).replace('Bearer ', '').trim();
  expect(key.length).toBeGreaterThanOrEqual(43);
  await expect(page.getByText('Confirm Before Run')).toBeVisible();
  await page.getByRole('radio', { name: 'iOS 26' }).click();
  await expect(page.getByText('Run Immediately')).toBeVisible();
  const ref = String(Date.now()).slice(0, 12);
  const text = `Sent Rs.77.00\nFrom HDFC Bank A/C *4821\nTo CHAI POINT\nRef ${ref}`;
  const answer = await request.post('/api/in', { headers: { authorization: `Bearer ${key}` }, data: { text } });
  expect((await answer.text()).trim()).toBe('Saved: ₹77 Chai Point');
  await page.evaluate(async () => (await import('/src/data/sync.ts' as string)).sync());
  await expect(page.locator('.waits').first()).toContainText('Chai Point');
  // Leaving the page forgets the key for good
  await page.reload();
  await page.waitForSelector('main');
  await visit();
  await expect(page.getByText('A key is in use')).toBeVisible();
  await expect(page.locator('.key-is')).toHaveCount(0);
  await button(page, 'Delete the key').click();
  await button(page, 'Delete it').click();
  await expect(page.getByText('First make a key')).toBeVisible();
  expect((await request.post('/api/in', { headers: { authorization: `Bearer ${key}` }, data: { text } })).status()).toBe(401);
});
test('try it reads a message, sends nothing, and says when it is none', async ({ page }) => {
  await open(page, '/bank');
  const asked: string[] = [];
  page.on('request', (r) => r.url().includes('/api/') && asked.push(r.url()));
  await page.getByLabel('A message of your bank').fill('Rs.2000 withdrawn from A/c XX4821 at HDFC ATM RAJKOT on 19-01-27. Avl bal Rs.16,220');
  await expect(page.locator('.try')).toContainText('₹2,000');
  await page.getByLabel('A message of your bank').fill('482913 is your OTP for Rs 1,299.00 at MYNTRA');
  await expect(page.getByText('This is not a payment, so nothing would be saved.')).toBeVisible();
  expect(asked).toEqual([]);
});
