import { readFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';
import type { Cat, Settings } from '../../src/money/index.ts';
import { open, records } from './help.ts';

const settings = async (p: Page): Promise<Settings> => (await records(p, 'settings'))[0]?.data as Settings;
const meta = <T>(p: Page, key: string): Promise<T> =>
  p.evaluate(async (k) => ((await import('/src/data/db.ts' as string)) as { getMeta: (k: string) => Promise<unknown> }).getMeta(k), key) as Promise<T>;

test('another payday, another number, another look, and all of it stays', async ({ page }) => {
  await open(page, '/settings');
  await page.getByRole('button', { name: /^Payday/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: '25', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Payday.*25th/ })).toBeVisible();
  await page.getByRole('button', { name: /^To live on/ }).click();
  await page.getByRole('button', { name: 'Whatever is there' }).click();
  await expect(page.getByRole('button', { name: /^To live on.*What is there/ })).toBeVisible();
  await page.getByRole('radio', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-look', 'dark');
  expect(await settings(page)).toMatchObject({ payday: 25, look: 'dark' });
  await page.waitForTimeout(150);
  // The right look is there before the app has read anything
  await page.route('**/src/data/store.ts*', async (r) => {
    await new Promise((d) => setTimeout(d, 400));
    await r.continue();
  });
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-look', 'dark');
  await page.waitForSelector('main');
  await expect(page.locator('html')).toHaveAttribute('data-look', 'dark');
});
test('a new category, moved and hidden, while the past stays in the charts', async ({ page }) => {
  await open(page, '/settings/categories');
  await page.getByRole('button', { name: 'New category' }).click();
  await page.getByRole('button', { name: /^Name/ }).click();
  await expect(page.locator('.line-over')).toHaveCSS('opacity', '1');
  await page.getByRole('textbox', { name: 'Name of the category' }).fill('Pets');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Change the picture' }).click();
  await page.getByRole('button', { name: 'Pet', exact: true }).click();
  await page.getByRole('radio', { name: 'Lime' }).click();
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('button', { name: 'Pets' }).click();
  await page.getByRole('button', { name: 'Less: place' }).click();
  await expect(page.getByText('8 of 9')).toBeVisible();
  const pets = (await records(page, 'cat')).map((r) => r.data as Cat).find((c) => c.name === 'Pets');
  expect(pets).toMatchObject({ icon: 'paw', hue: 'lime', for: 'out', order: 8 });
  await open(page, '/settings/categories/food');
  await page.getByRole('switch', { name: 'Hide it' }).click();
  await page.evaluate(async () => ((await import('/src/router.tsx' as string)) as { go: (to: string) => void }).go('/charts'));
  await expect(page.getByRole('region', { name: 'Where it went' })).toContainText('Food');
});
/** Without a share sheet the file is downloaded, and a test can read it. */
const noShare = (p: Page): Promise<unknown> => p.addInitScript(() => Object.defineProperty(navigator, 'canShare', { value: () => false }));
test('a backup is a file, and read in again it brings back what was deleted only when he says so', async ({ page }) => {
  await noShare(page);
  await open(page, '/settings');
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /^Backup One/ }).click()]);
  expect(file.suggestedFilename()).toBe('hisab-backup-2027-01-19.json');
  const text = await readFile(await file.path(), 'utf8');
  const before = (await records(page, 'entry')).length;
  const input = page.getByLabel('Backup file');
  const give = (body: string): Promise<void> => input.setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(body) });
  await give(text);
  await expect(page.getByRole('dialog', { name: 'Backup of 19 January' })).toContainText('All of it is here already.');
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).last().click();
  await page.evaluate(async () => {
    const store = (await import('/src/data/store.ts' as string)) as { remove: (...l: [string, string][]) => Promise<unknown>; book: { value: { entries: { key: string }[] } } };
    await store.remove(['entry', store.book.value.entries[0]?.key ?? '']);
  });
  await give(text);
  await page.getByRole('button', { name: 'Also bring back the deleted one' }).click();
  await expect.poll(async () => (await records(page, 'entry')).length).toBe(before);
  await give(text.slice(0, -100));
  await expect(page.getByRole('dialog', { name: 'This is no backup' })).toBeVisible();
  expect((await records(page, 'entry')).length).toBe(before);
});
test('the export is a table that Excel can read', async ({ page }) => {
  await noShare(page);
  await open(page, '/settings');
  await page.evaluate(async () => {
    const { addEntry } = (await import('/src/data/acts.ts' as string)) as { addEntry: (e: object) => void };
    addEntry({ type: 'out', paise: 12_050, cat: 'food', acc: 'bank', name: '=ચા, "special"' });
  });
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /^Export/ }).click()]);
  const text = await readFile(await file.path(), 'utf8');
  expect(text.charCodeAt(0)).toBe(0xfeff);
  expect(text.split('\r\n')[1]).toBe(`2027-01-19,out,"'=ચા, ""special""",Food,120.5,120.5,Bank,,,`);
});

/** Stands in for the push service of the phone. `window.asked` counts how often he was asked. */
const phone = (permission: 'granted' | 'denied'): void => {
  const w = window as unknown as { asked: number; sub: object | null };
  w.asked = 0;
  w.sub = null;
  const sub = {
    endpoint: 'https://web.push.apple.com/QTest',
    unsubscribe: () => {
      w.sub = null;
      return Promise.resolve(true);
    },
  };
  const pushManager = {
    getSubscription: () => Promise.resolve(w.sub),
    subscribe: () => {
      w.sub = sub;
      return Promise.resolve(sub);
    },
  };
  const registration = { pushManager, unregister: () => Promise.resolve(true) };
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: { getRegistration: () => Promise.resolve(registration), getRegistrations: () => Promise.resolve([registration]), addEventListener: () => {} },
  });
  Object.assign(window, {
    PushManager: class {},
    Notification: Object.assign(class {}, {
      permission: 'default',
      requestPermission() {
        w.asked++;
        this.permission = permission;
        return Promise.resolve(permission);
      },
    }),
  });
};
test('reminders: asked only after a tap, the server gets no words, a test goes out, and off means off', async ({ page }) => {
  await page.addInitScript(phone, 'granted' as const);
  const sent: { method: string; path: string; body: string | null }[] = [];
  await page.route('**/api/**', (r) => {
    const q = r.request();
    sent.push({ method: q.method(), path: new URL(q.url()).pathname, body: q.postData() });
    return q.method() === 'GET' ? r.fulfill({ json: { key: 'BAAA' } }) : r.fulfill({ status: 204 });
  });
  await open(page, '/settings/reminders');
  expect(await page.evaluate(() => (window as unknown as { asked: number }).asked)).toBe(0);
  const all = page.getByRole('switch', { name: 'Reminders on this phone' });
  await all.click();
  await expect(all).toBeChecked();
  expect(sent.map((s) => `${s.method} ${s.path}`)).toEqual(['GET /api/push', 'PUT /api/push']);
  expect(sent[1]?.body).toBe('{"endpoint":"https://web.push.apple.com/QTest"}');
  expect((await settings(page)).remind).toEqual({ on: true, bills: true, bank: true, payday: true });
  expect((await meta<{ title: string }[]>(page, 'nudges'))[0]?.title).toBe('Wi-Fi in 2 days, ₹589');
  await page.getByRole('switch', { name: 'Evening' }).click();
  await page.getByRole('button', { name: 'More: time' }).click();
  expect((await settings(page)).remind?.evening).toBe('21:30');
  await page.getByRole('button', { name: 'Send a test' }).click();
  await expect(page.getByText('Sent. It comes in a few seconds.')).toBeVisible();
  expect((await meta<{ title: string }[]>(page, 'nudges')).at(-1)?.title).toBe('It works');
  await all.click();
  await expect(all).not.toBeChecked();
  await expect.poll(() => sent.at(-1)).toMatchObject({ method: 'DELETE', path: '/api/push' });
  expect(await meta(page, 'nudges')).toEqual([]);
});
for (const [name, answer, words] of [
  ['refused', 'denied', 'This phone does not allow it.'],
  ['no keys', 'granted', 'The server has no keys'],
  ['offline', 'granted', 'This needs internet once.'],
] as const)
  test(`reminders that cannot be turned on say why: ${name}`, async ({ page }) => {
    await page.addInitScript(phone, answer);
    await page.route('**/api/**', (r) => (name === 'no keys' ? r.fulfill({ status: 501 }) : r.abort()));
    await open(page, '/settings/reminders');
    const all = page.getByRole('switch', { name: 'Reminders on this phone' });
    await all.click();
    await expect(page.getByRole('alert')).toContainText(words);
    await expect(all).not.toBeChecked();
    expect((await settings(page)).remind).toBeUndefined();
  });
test('logging out warns about what is not saved, does nothing without internet, and then empties the phone', async ({ page }) => {
  await page.addInitScript(phone, 'granted' as const);
  let online = false;
  await page.route('**/logout', (r) => (online ? r.fulfill({ status: 204 }) : r.abort()));
  await open(page, '/settings');
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('dialog')).toContainText('changes are not saved online');
  await page.getByRole('button', { name: 'Log out and lose them' }).click();
  await expect(page.getByRole('dialog')).toContainText('This needs internet. Nothing was changed.');
  expect((await records(page, 'entry')).length).toBeGreaterThan(400);
  online = true;
  // The sample stays after a reload while developing, so the clock of the test is forgotten too
  await page.evaluate(() => sessionStorage.clear());
  await page.getByRole('button', { name: 'Log out and lose them' }).click();
  await expect(page).toHaveURL(/\/start$/);
  expect(await page.evaluate(async () => (await indexedDB.databases()).some((d) => d.name === 'hisab-sample'))).toBe(false);
});
