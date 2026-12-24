import { expect, type Page, test } from '@playwright/test';
import type { Bill, Entry } from '../../src/money/index.ts';
import { open, records } from './help.ts';

const free = (p: Page): Promise<number> => p.evaluate(async () => ((await import('/src/data/safe.ts' as string)) as { safe: { value: { free: number } } }).safe.value.free);
const type = async (p: Page, digits: string): Promise<void> => {
  for (const k of digits) await p.getByRole('dialog').getByRole('button', { name: k, exact: true }).click();
};
const bill = async (p: Page, name: string): Promise<Bill | undefined> => (await records(p, 'bill')).map((r) => r.data as Bill).find((b) => b.name === name);

test('a new subscription, from the amount to the list', async ({ page }) => {
  await open(page, '/bills');
  await page.getByRole('button', { name: 'New bill' }).click();
  await page.getByRole('button', { name: 'Change the amount' }).click();
  await type(page, '649');
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('radio', { name: 'Subscription' }).click();
  await page.getByRole('button', { name: /^Name/ }).click();
  await expect(page.locator('.line-over')).toHaveCSS('opacity', '1');
  await page.getByRole('textbox', { name: 'Name of the bill' }).fill('Netflix');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: /^Repeats/ }).click();
  await page.getByRole('button', { name: 'More: how many' }).click();
  await expect(page.getByRole('dialog')).toContainText('Every 2 months');
  await page.getByRole('dialog').getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: /^Next time/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: '25 Jan' }).click();
  await expect(page.getByText('Due 25 Jan, 25 Mar, 25 May.')).toBeVisible();
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page).toHaveURL(/\/bills$/);
  await expect(page.getByRole('button', { name: /Netflix ?₹3,894 a year/ })).toBeVisible();
  expect(await bill(page, 'Netflix')).toMatchObject({ paise: 649_00, kind: 'sub', cat: 'fun', first: '2027-01-25', every: { n: 2, unit: 'month' }, remind: 1 });
});
test('paid with one tap, and taken back', async ({ page }) => {
  await open(page, '/bills');
  const before = await free(page);
  await page.getByRole('button', { name: 'Wi-Fi is paid' }).click();
  await expect(page.getByRole('button', { name: 'Wi-Fi is paid' })).toHaveCount(0);
  expect(await free(page)).toBe(before);
  await page.getByRole('button', { name: /^24.*Feb.*Wi-Fi/ }).click();
  await page.getByRole('button', { name: /^24.*Jan.*Paid/ }).click();
  await page.getByRole('button', { name: 'It is not paid' }).click();
  await expect(page.getByRole('button', { name: 'Pay or skip 24 Jan' })).toBeVisible();
  expect(await free(page)).toBe(before);
});
test('skipped once: the money is free, the next one stays', async ({ page }) => {
  await open(page, '/bills/spotify');
  const before = await free(page);
  await page.getByRole('button', { name: 'Pay or skip 21 Jan' }).click();
  await page.getByRole('button', { name: 'Skip once' }).click();
  await expect(page.getByRole('button', { name: 'Pay or skip 21 Feb' })).toBeVisible();
  expect((await bill(page, 'Music'))?.skipped).toEqual(['2027-01-21']);
  // His own limit is lower than the balance in the sample, so take it away to see the balance
  await page.evaluate(async () =>
    ((await import('/src/data/store.ts' as string)) as { patch: (...a: unknown[]) => Promise<unknown> }).patch('settings', 'me', { limit: undefined }),
  );
  const skipped = await free(page);
  await page.getByRole('button', { name: /Skipped/ }).click();
  await page.getByRole('button', { name: 'Do not skip it' }).click();
  await expect(page.getByRole('button', { name: 'Pay or skip 21 Jan' })).toBeVisible();
  expect(skipped - (await free(page))).toBe(119_00);
  expect(before).toBeGreaterThan(0);
});
test('a changed price is asked about once, a new day does not make old ones late', async ({ page }) => {
  await open(page, '/bills/wifi');
  await page.getByRole('button', { name: 'Pay or skip 24 Jan' }).click();
  await page.getByRole('button', { name: 'Other amount' }).click();
  await type(page, '649');
  await page.getByRole('dialog').getByRole('button', { name: 'Paid', exact: true }).click();
  await page.getByRole('button', { name: 'Use ₹649' }).click();
  expect((await bill(page, 'Wi-Fi'))?.paise).toBe(649_00);
  const paid = (await records(page, 'entry')).map((r) => r.data as Entry).filter((e) => e.bill === 'wifi' && e.due === '2027-01-24');
  expect(paid.map((e) => e.paise)).toEqual([649_00]);
  await page.getByRole('button', { name: /^Next time/ }).click();
  await page.getByRole('button', { name: 'Month before' }).click();
  await page.getByRole('dialog').getByRole('button', { name: '28 Jan' }).click();
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByRole('heading', { name: 'Later' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Late', exact: true })).toHaveCount(0);
});
test('what looks like a subscription is offered, and never again if he does not want it', async ({ page }) => {
  await open(page, '/bills');
  await page.evaluate(async () => {
    const { addEntry } = (await import('/src/data/acts.ts' as string)) as { addEntry: (e: object) => void };
    for (const day of ['2026-11-12', '2026-12-12', '2027-01-11'])
      for (const [name, paise] of [
        ['Prime Video', 29_900],
        ['Cloud', 13_000],
      ])
        addEntry({ type: 'out', name, paise, day, time: Date.parse(day), cat: 'fun', acc: 'card' });
  });
  await expect(page.getByText('Looks like a subscription')).toHaveCount(2);
  await page.locator('.maybe-sub', { hasText: 'Cloud' }).getByRole('button', { name: 'Never ask again' }).click();
  await page.locator('.maybe-sub', { hasText: 'Prime Video' }).getByRole('button', { name: 'Add it' }).click();
  await expect(page.getByText('Looks like a subscription')).toHaveCount(0);
  expect(await bill(page, 'Prime Video')).toMatchObject({ kind: 'sub', first: '2027-02-10', acc: 'card' });
  await page.waitForTimeout(200);
  await page.reload();
  await page.waitForSelector('main');
  await expect(page.getByRole('button', { name: /Prime Video/ })).toBeVisible();
  await expect(page.getByText('Looks like a subscription')).toHaveCount(0);
});
test('salary is asked for and comes in with one tap', async ({ page }) => {
  await open(page, '/bills', { at: '2027-02-01T09:00' });
  await expect(page.getByRole('heading', { name: 'Did it come?' })).toBeVisible();
  await page.getByRole('button', { name: 'Salary came' }).click();
  await expect(page.getByRole('status')).toContainText('₹38,000 came in');
  await expect(page.getByRole('heading', { name: 'Did it come?' })).toHaveCount(0);
});
