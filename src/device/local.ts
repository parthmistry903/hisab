import { signal } from '@preact/signals';
import { isSaved } from './install.ts';

/**
 * True in the build that has no server: no login, no sync, no reminders, no bank messages. Everything stays on the phone.
 * `npm run public` makes it. The build decides, so nothing of it is in the version with a server.
 */
export const LOCAL: boolean = typeof __LOCAL__ !== 'undefined' && __LOCAL__;
export const REPO = 'https://github.com/parthmistry903/hisab';

/** `try` shows invented money and forgets everything. `own` is for real. */
export const mode = signal<'try' | 'own'>('own');
const OWN = 'hisab-own';
/** Somebody who opens the address sees the sample at once. From the Home Screen, or after "Start your own", it is his. `?try` shows the sample again. */
export const chooseMode = (): void => {
  const wants = new URLSearchParams(location.search).has('try');
  let own = false;
  try {
    own = localStorage.getItem(OWN) === '1';
  } catch {
    // Then it is only a look
  }
  mode.value = !wants && (own || isSaved()) ? 'own' : 'try';
};
export const useOwn = (): void => {
  // The last thing that is counted
  (window.top ?? window).document.dispatchEvent(new CustomEvent('visit', { detail: 'hisab-start' }));
  try {
    localStorage.setItem(OWN, '1');
  } catch {
    // A browser that keeps nothing cannot keep money either. It stays with the sample
  }
  // Also from the phone on a laptop, which is only a frame
  (window.top ?? window).location.href = '/';
};
/** Visits to the sample are counted, without a cookie and without anything about the visitor. His own month never is: the script is not even loaded there. */
const isCounted = (): boolean => __COUNTED__ !== '' && location.hostname === __COUNTED__ && mode.value === 'try' && !isFramed();
export const countVisit = (): void => {
  if (!isCounted()) return;
  const script = document.createElement('script');
  script.src = '/v/v.js';
  document.head.appendChild(script);
};
/** On a laptop the sample stands in a phone, in a frame of this same page. */
export const isFramed = (): boolean => window.top !== window.self;
