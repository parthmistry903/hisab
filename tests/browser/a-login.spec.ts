import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { PORTS } from '../../scripts/ports.ts';
import { start, stop } from '../server/start.ts';

/** The finished app behind a password. In Chrome, because Safari's engine refuses secure cookies on localhost. */
test('log in, and nothing on the page breaks the safety header', async ({ page }) => {
  const dir = mkdtempSync(join(tmpdir(), 'hisab-login-'));
  const port = PORTS.server + 200;
  const url = `http://localhost:${port}`;
  const server = await start(port, dir, ['PASSWORD=a test password'], 'dist');
  const broken: string[] = [];
  page.on('console', (m) => /Content Security Policy/i.test(m.text()) && broken.push(m.text()));
  mkdirSync('.shots', { recursive: true });
  const look = async (name: string): Promise<void> => {
    for (const [width, height] of [
      [390, 844],
      [375, 667],
      [440, 956],
    ] as const) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: `.shots/login${name}-${width}.png` });
      const size = await page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight]);
      expect(size, `${name} ${width}: nothing to scroll`).toEqual([0, 0]);
    }
  };
  const tryIt = async (password: string): Promise<void> => {
    await page.fill('#password', password);
    await page.getByRole('button', { name: 'Open' }).click();
  };
  try {
    await page.goto(url);
    await expect(page.locator('#app')).toHaveCount(0);
    await look('');
    await tryIt('wrong one');
    await expect(page.getByText('That password is wrong.')).toBeVisible();
    await look('-wrong');
    await tryIt('a test password');
    await expect(page.locator('main')).toBeVisible();
    await expect(page).toHaveURL(/\/start$/);
    await page.context().clearCookies();
    await page.evaluate(async () => {
      for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
    });
    for (let i = 0; i < 6; i++) {
      await page.goto(url);
      await tryIt(`guess ${i}`);
    }
    await expect(page.getByText('Too many wrong tries. Wait an hour.')).toBeVisible();
    await look('-wait');
    expect(broken).toEqual([]);
  } finally {
    await stop(server);
    rmSync(dir, { recursive: true, force: true });
  }
});
