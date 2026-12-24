import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';
import { PORTS } from './scripts/ports.ts';

/** `testPage` is the development build, where `?at=` and `?sample` work. `testApi` is the finished app on the real server. Both start empty. */
process.env.HISAB_TMP ??= mkdtempSync(join(tmpdir(), 'hisab-e2e-'));
const iphone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, timezoneId: 'Asia/Kolkata', locale: 'en-IN' } as const;
/** The free machines of GitHub are several times slower than a laptop. */
const SLOW = !!process.env.GITHUB_ACTIONS;
export default defineConfig({
  testDir: 'tests/browser',
  fullyParallel: true,
  // `turn.ts` lets only one copy test at a time. Measured with 8 GB: five leave 32% of the memory free, also with `npm run check` beside them
  workers: SLOW ? 2 : 5,
  timeout: SLOW ? 120_000 : 30_000,
  expect: { timeout: SLOW ? 20_000 : 5_000 },
  // These two measure how fast the app is, and that says something only on a computer that is known
  ...(SLOW ? { grepInvert: /within 150 ms/ } : {}),
  reporter: [['list']],
  use: { baseURL: `http://localhost:${PORTS.testPage}`, actionTimeout: SLOW ? 20_000 : 5_000, trace: process.env.TRACE ? 'retain-on-failure' : 'off' },
  projects: [
    { name: 'safari', use: { ...iphone, browserName: 'webkit' }, testIgnore: /(login|push|whole)/ },
    { name: 'chrome', use: { ...iphone, browserName: 'chromium' }, testMatch: /(login|offline|push|saving|whole|local)/ },
  ],
  webServer: {
    command: 'node_modules/.bin/vite build --logLevel warn && LOCAL=1 COUNTED_HOST=counted.example node_modules/.bin/vite build --logLevel warn && node scripts/dev.ts',
    url: `http://localhost:${PORTS.testApi}/login`,
    env: { PAGE: String(PORTS.testPage), API: String(PORTS.testApi), DATA: process.env.HISAB_TMP },
    stdout: 'ignore',
    timeout: 120_000,
  },
});
