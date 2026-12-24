import { expect, type Page, test } from '@playwright/test';
import { open } from './help.ts';

const silk = (p: Page) => p.locator('.silk');
const number = async (p: Page): Promise<number> => {
  const text = (await silk(p).locator('.hero').innerText()).replace(/[^\d.]/g, '');
  return (await silk(p).getByText('Over for today').count()) ? -Number(text) : Number(text);
};
const act = (p: Page, name: string, ...args: unknown[]): Promise<void> =>
  p.evaluate(
    async ([n, list]) => {
      const acts = (await import('/src/data/acts.ts' as string)) as Record<string, (...a: unknown[]) => unknown>;
      acts[n]?.(...list);
    },
    [name, args] as const,
  );

test('a spend of ₹50 lowers the number by exactly ₹50, and Undo brings it back', async ({ page }) => {
  await open(page);
  const before = await number(page);
  await act(page, 'addAndSay', { type: 'out', paise: 5_000, cat: 'food', acc: 'bank' }, 'for Food');
  await expect.poll(() => number(page)).toBe(before - 50);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(() => number(page)).toBe(before);
});
test('one tap adds what he often buys', async ({ page }) => {
  await open(page);
  const before = await number(page);
  await page.getByRole('button', { name: /^Chai ₹20/ }).click();
  await expect.poll(() => number(page)).toBe(before - 20);
  await expect(page.getByRole('status')).toContainText('₹20 for Chai');
});
test('paying a bill does not change the number, not even with another amount in the bill', async ({ page }) => {
  await open(page);
  const before = await number(page);
  await page.getByRole('button', { name: /Music/ }).click();
  await page.getByRole('button', { name: 'Paid', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Music.*in 2 days|in 2 days.*Music/ })).toHaveCount(0);
  expect(await number(page)).toBe(before);
});
test('a bill that cost more can be changed from now on', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: /Wi-Fi/ }).click();
  await page.getByRole('button', { name: 'Other amount' }).click();
  for (const k of ['6', '4', '9']) await page.getByRole('dialog').getByRole('button', { name: k, exact: true }).click();
  await page.getByRole('button', { name: 'Paid', exact: true }).click();
  await page.getByRole('button', { name: 'Use ₹649' }).click();
  const bill = await page.evaluate(async () => ((await import('/src/data/store.ts' as string)) as { get: (k: string, id: string) => { paise: number } }).get('bill', 'wifi'));
  expect(bill.paise).toBe(64_900);
});
test('midnight changes the day while the app is open', async ({ page }) => {
  await open(page, '/', { at: '2027-01-19T23:58' });
  await expect(page.getByRole('heading', { name: '19 January' })).toBeVisible();
  await page.evaluate(async () => ((await import('/src/device/clock.ts' as string)) as { moveClock: (to: number) => void }).moveClock(Date.parse('2027-01-20T00:01:00+05:30')));
  await expect(page.getByRole('heading', { name: '20 January' })).toBeVisible();
  await expect(silk(page)).toContainText('Payday in 12 days');
  await expect(page.getByText('Nothing written down today.')).toBeVisible();
});
test('the strip shows a day while the finger is on it, and a tap opens the day', async ({ page }) => {
  await open(page);
  const box = await page.locator('.strip').boundingBox();
  if (!box) throw new Error('no strip');
  const at = (d: number): number => box.x + (box.width / 31) * (d - 0.5);
  await page.mouse.move(at(3), box.y + 40);
  await page.mouse.down();
  await page.mouse.move(at(16), box.y + 40, { steps: 5 });
  await expect(page.locator('.strip-foot')).toHaveText(/^Sat 16 Jan · ₹[\d,]+$/);
  await page.mouse.move(at(21), box.y + 40);
  await expect(page.locator('.strip-foot')).toHaveText('Thu 21 Jan · Music ₹119');
  await page.mouse.up();
  await expect(page.locator('.strip-foot')).toContainText('Payday in 13 days');
  await expect(page).toHaveURL(/\/$/);
  await page.mouse.click(at(16), box.y + 40);
  await expect(page).toHaveURL(/\/entries$/);
});
for (const width of [375, 390, 440])
  test(`every number fits on the silk at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await open(page);
    for (const start of [12_345_00, 88_888_00, 8_88_888_00, 12_34_567_00]) {
      await page.evaluate(async (paise) => {
        const { patch } = (await import('/src/data/store.ts' as string)) as { patch: (...a: unknown[]) => Promise<unknown> };
        // Without limit and "do not touch" the last day has everything
        await patch('settings', 'me', { payday: 20, limit: undefined, keep: undefined });
        await patch('acc', 'bank', { start: paise, since: '2027-01-19' });
      }, start);
      // The digits roll first
      await expect(page.locator('.leaving-sign')).toHaveCount(0);
      const over = await page.locator('.silk .hero').evaluate((e) => {
        const range = document.createRange();
        range.selectNodeContents(e);
        return range.getBoundingClientRect().right - (e.parentElement?.getBoundingClientRect().right ?? 0);
      });
      expect(over, `₹${start / 100}`).toBeLessThan(-14);
    }
  });
test('the digits that change roll, the others stand still, and with less motion nothing rolls', async ({ page }) => {
  await open(page);
  const moving = (paise: number): Promise<{ rolled: string[]; text: string | null }> =>
    page.evaluate(async (p) => {
      const { addEntry } = (await import('/src/data/acts.ts' as string)) as { addEntry: (e: object) => void };
      addEntry({ type: 'out', paise: p, cat: 'food', acc: 'bank' });
      await new Promise((r) => setTimeout(r, 60));
      return { rolled: [...document.querySelectorAll('.leaving-sign')].map((e) => e.textContent ?? ''), text: document.querySelector('.hero')?.getAttribute('aria-label') ?? null };
    }, paise);
  // ₹229 becomes ₹219
  expect(await moving(1_000)).toEqual({ rolled: ['2'], text: '₹219' });
  await expect(page.locator('.silk .hero')).toHaveText('₹219');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await moving(1_000)).toEqual({ rolled: [], text: '₹209' });
});
