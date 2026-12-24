import { expect, type Page, test } from '@playwright/test';
import { finished } from './finished.ts';

/** Writes small things where the app writes them. */
const write = (page: Page, things: Record<string, unknown>) =>
  page.evaluate(
    (all) =>
      new Promise<void>((done, fail) => {
        const ask = indexedDB.open('hisab');
        ask.onerror = () => fail(ask.error);
        ask.onsuccess = () => {
          const t = ask.result.transaction('meta', 'readwrite');
          for (const [key, value] of Object.entries(all)) t.objectStore('meta').put(value, key);
          t.oncomplete = () => {
            ask.result.close();
            done();
          };
        };
      }),
    things,
  );

test('a push shows the reminder that is due once, a finished one stays quiet, and anything else is a bank message', async ({ context }) => {
  const settings = { id: 'settings:me', data: { payday: 1, startedAt: 1 }, at: 1, gone: 0 };
  const app = await finished([settings]);
  const page = await context.newPage();
  await page.goto(app.url);
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
  const [worker] = context.serviceWorkers();
  if (!worker) throw new Error('no service worker');
  // This browser has no window, so it has no notifications either. The real worker runs, only its last call is written down
  await worker.evaluate(() => {
    const phone = self as unknown as ServiceWorkerGlobalScope & { shown: object[] };
    phone.shown = [];
    phone.registration.showNotification = (title, o) => {
      phone.shown.push({ title, body: o?.body, ...(o?.data as object) });
      return Promise.resolve();
    };
  });
  const push = () =>
    worker.evaluate(async () => {
      const phone = self as unknown as ServiceWorkerGlobalScope & { shown: object[] };
      phone.shown.length = 0;
      phone.dispatchEvent(new PushEvent('push'));
      for (let i = 0; i < 80 && !phone.shown.length; i++) await new Promise((r) => setTimeout(r, 25));
      return [...phone.shown];
    });
  const now = Date.now();
  const min = 60_000;
  await write(page, {
    nudges: [
      { at: now - 50 * min, title: 'Too old', body: '', to: '/' },
      { at: now - 2 * min, title: 'Music tomorrow, ₹119', body: 'Tap when it is paid.', to: '/bills' },
      { at: now + 30 * min, title: 'Later', body: '', to: '/' },
    ],
    nudgesSent: JSON.stringify([now - 50 * min, now - 2 * min, now + 30 * min]),
  });
  expect(await push()).toEqual([{ title: 'Music tomorrow, ₹119', body: 'Tap when it is paid.', to: '/bills' }]);
  expect(await push()).toEqual([{ title: 'A payment to sort', body: 'Tap to say what it was for.', to: '/bank' }]);
  // He finished it, and the server did not hear about it in time
  await write(page, { nudges: [], nudgesSent: JSON.stringify([now - min]) });
  expect(await push()).toEqual([{ title: 'Hisab', body: 'Open to see today.', to: '/' }]);
  // What the worker sends to an open app when a reminder is tapped
  await worker.evaluate(async () => {
    const phone = self as unknown as ServiceWorkerGlobalScope;
    for (const c of await phone.clients.matchAll({ type: 'window' })) c.postMessage({ go: '/bills' });
  });
  await expect(page.getByRole('heading', { name: 'Bills', exact: true })).toBeVisible();
  await app.close();
});
