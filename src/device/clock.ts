import { computed, signal } from '@preact/signals';
import { type Day, dayAt } from '../money/index.ts';

/** The only place that asks for the time. While developing, `dev.ts` moves it, so every day can be looked at. */
let shift = 0;
export const now = (): number => Date.now() + shift;
export const today = (): Day => dayAt(now());

/** Renewed every half minute and when the app comes back to the front. */
export const time = signal(now());
/** Today as a signal. Screens use this one, so they change at midnight by themselves. */
export const day = computed<Day>(() => dayAt(time.value));
const renew = (): void => {
  time.value = now();
};
export const moveClock = (to: number): void => {
  shift = to - Date.now();
  renew();
};
export const startClock = (): void => {
  setInterval(renew, 30_000);
  document.addEventListener('visibilitychange', renew);
};
