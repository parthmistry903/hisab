/**
 * Pictures of every screen into .shots/, at three phone sizes, light and dark, with the invented sample. It also measures what eyes miss.
 * `npm run shots` for all, `npm run shots today charts` for some. The screens are in shots-a.ts and shots-b.ts.
 */
import { mkdirSync, rmSync } from 'node:fs';
import { webkit } from '@playwright/test';
import { createServer } from 'vite';
import { PORTS } from './ports.ts';
import { SHOTS_A } from './shots-a.ts';
import { SHOTS_B } from './shots-b.ts';

const SHOTS = { ...SHOTS_A, ...SHOTS_B };

const SIZES = [
  [390, 844],
  [375, 667],
  [440, 956],
] as const;
const AT = '2027-01-19T18:20';

/** Runs in the page. Gives back everything that is wrong on it. */
const measure = ([still, long]: readonly [boolean, boolean]): string[] => {
  const bad: string[] = [];
  const doc = document.documentElement;
  if (doc.scrollWidth > innerWidth) bad.push(`scrolls sideways by ${doc.scrollWidth - innerWidth}`);
  const layer = document.querySelector('.sheet') ?? document.querySelector('.adding') ?? document.querySelector('main') ?? document.body;
  if (still && layer.scrollHeight > layer.clientHeight + 1) bad.push(`does not fit, ${layer.scrollHeight - layer.clientHeight} px too high`);
  // The amount lies in the space that is left. When there is none it runs into its neighbours
  const big = layer.querySelector('.big');
  if (big && big.scrollHeight > big.clientHeight + 1) bad.push(`the amount has no room, ${big.scrollHeight - big.clientHeight} px`);
  const name = (e: Element): string =>
    `${e.tagName.toLowerCase()}.${String((e as HTMLElement).className?.toString?.() ?? '').split(' ')[0]} "${(e.textContent ?? '').trim().slice(0, 24)}"`;
  for (const e of layer.querySelectorAll<HTMLElement>('*')) {
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height || e.closest('.sr, [aria-hidden="true"]')) continue;
    const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim());
    const css = getComputedStyle(e);
    if (own && Number.parseFloat(css.fontSize) < 14) bad.push(`text of ${css.fontSize}: ${name(e)}`);
    if (!long && own && e.scrollWidth > e.clientWidth + 1 && css.overflow === 'hidden' && !e.closest('.may-cut')) bad.push(`cut: ${name(e)}`);
    if (e.matches('button, a, input, [role="button"]')) {
      const label = e.getAttribute('aria-label') ?? e.textContent?.trim();
      if (!label && !e.matches('input')) bad.push(`no name: ${name(e)}`);
      // A switch can be tapped 6 px around it
      if (!e.matches('.switch') && (r.height < 38 || r.width < 38)) bad.push(`small to tap, ${Math.round(r.width)} × ${Math.round(r.height)}: ${name(e)}`);
    }
    const card = e.closest('.card, .sheet, .silk, .tile');
    if (own && card && !e.closest('.shelf')) {
      const c = card.getBoundingClientRect();
      if (r.right > c.right - 6 || r.left < c.left + 6) bad.push(`touches the edge of its card: ${name(e)}`);
    }
  }
  return [...new Set(bad)].slice(0, 12);
};

const asked = process.argv.slice(2);
const names = Object.keys(SHOTS).filter((n) => !asked.length || asked.some((a) => n.startsWith(a)));
if (!asked.length) rmSync('.shots', { recursive: true, force: true });
mkdirSync('.shots', { recursive: true });
const server = await createServer({ server: { port: PORTS.shots, strictPort: true }, logLevel: 'error' });
await server.listen();
const browser = await webkit.launch();
let wrong = 0;
const work = async (list: string[]): Promise<void> => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, timezoneId: 'Asia/Kolkata', locale: 'en-IN' });
  // There is no server behind the pictures. A picture that needs an answer gives it itself
  await context.route('**/api/**', (r) => r.abort());
  const p = await context.newPage();
  p.setDefaultTimeout(8_000);
  p.on('pageerror', (e) => {
    wrong++;
    console.log(`✗ error: ${e.message}`);
  });
  for (const n of list) {
    const s = SHOTS[n];
    if (!s) continue;
    await p.setViewportSize({ width: 390, height: 844 });
    await p.goto(`http://localhost:${PORTS.shots}${s.path}?at=${s.at ?? AT}${s.empty ? '' : `&sample&mood=${s.mood ?? 'calm'}`}`);
    await p.waitForSelector('main');
    await p.evaluate(() => document.fonts.ready);
    await s.act?.(p);
    for (const [width, height] of SIZES) {
      await p.setViewportSize({ width, height });
      for (const look of width === 390 ? ['light', 'dark'] : ['light']) {
        await p.emulateMedia({ colorScheme: look as 'light' | 'dark', reducedMotion: 'reduce' });
        await p.waitForTimeout(60);
        // Sheets fade in also with less motion
        await p.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Number.POSITIVE_INFINITY));
        await p.screenshot({ path: `.shots/${n}-${width}${look === 'dark' ? '-dark' : ''}.png`, fullPage: !s.still });
      }
      const bad = await p.evaluate(measure, [s.still ?? false, s.long ?? false] as const);
      wrong += bad.length;
      console.log(`${bad.length ? '✗' : '✓'} ${n} ${width} × ${height}${bad.map((b) => `\n    ${b}`).join('')}`);
    }
  }
  await context.close();
};
// The first page warms up the server, the rest is shared
await work(names.slice(0, 1));
const rest = names.slice(1);
const PAGES = 4;
await Promise.all(Array.from({ length: PAGES }, (_, n) => work(rest.filter((_, i) => i % PAGES === n))));
await browser.close();
await server.close();
console.log(wrong ? `${wrong} things to look at` : 'All clean. Now look at the pictures yourself.');
process.exit(wrong ? 1 : 0);
