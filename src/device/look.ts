import { signal } from '@preact/signals';

const night = matchMedia('(prefers-color-scheme: dark)');
export const dark = signal(night.matches);
const COLOUR = { light: '#eff0f4', dark: '#090a0d' } as const;
/** A copy of the choice that can be read at once. The settings come from the database, and until then the wrong colour would flash. */
const COPY = 'hisab-look';
const copy = (): 'light' | 'dark' | undefined => {
  try {
    const look = localStorage.getItem(COPY);
    return look === 'light' || look === 'dark' ? look : undefined;
  } catch {
    return undefined;
  }
};
let chosen = copy();
const paint = (): void => {
  const look = chosen ?? (night.matches ? 'dark' : 'light');
  dark.value = look === 'dark';
  document.documentElement.dataset.look = look;
  // The strip behind the clock follows this or the background of the page, depending on the iOS version. Both are the same colour
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', COLOUR[look]);
};
night.addEventListener('change', paint);
// Before anything is drawn
paint();
/** Without a choice it follows the phone. */
export const startLook = (look?: 'light' | 'dark'): void => {
  chosen = look;
  paint();
  try {
    if (look) localStorage.setItem(COPY, look);
    else localStorage.removeItem(COPY);
  } catch {
    // Only the first moment after opening is different then
  }
};
/** The width of a drawing inside a card, in px. */
export const inside = signal(0);
const measure = (): void => {
  inside.value = Math.min(innerWidth, innerWidth > 480 ? 430 : 480) - 2 * 16 - 2 * 20;
};
addEventListener('resize', measure);
measure();
export const calmMotion = (): boolean => matchMedia('(prefers-reduced-motion: reduce)').matches;
