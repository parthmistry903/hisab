import { effect } from '@preact/signals';
import { now, today } from '../device/clock.ts';
import { type Nudge, nudgesFor } from '../money/index.ts';
import { getMeta, setMeta } from './db.ts';
import { book } from './store.ts';
import { maySend, onSynced } from './sync.ts';

export type { Nudge } from '../money/index.ts';

/** The server gets the times and nothing else. The same list is not sent twice. */
const send = async (times: number[]): Promise<void> => {
  const text = JSON.stringify(times);
  if ((await getMeta<string>('nudgesSent')) === text || !maySend()) return;
  const answer = await fetch('/api/nudges', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: text });
  if (answer.ok) await setMeta('nudgesSent', text);
};
const HOUR = 3_600_000;
/** Writes the words down for the service worker and tells the server the times. */
export const renew = async (): Promise<void> => {
  const b = book.value;
  // He never turned them on, so there is nothing to take back either
  if (b.settings.remind?.on === undefined) return;
  const list = nudgesFor(b, now(), today());
  const still = (n: Nudge): boolean => nudgesFor(b, n.at - 1, today()).some((x) => x.at === n.at && x.title === n.title);
  // One that was due a moment ago stays, the push for it may still be on its way
  const old = ((await getMeta<Nudge[]>('nudges')) ?? []).filter((n) => n.at <= now() && n.at > now() - HOUR && still(n));
  await setMeta('nudges', [...old, ...list]);
  await send(list.map((n) => n.at)).catch(() => {});
};

const SOON = 3_000;
/** After every change, after every sync, and when the app comes back to the front. */
export const startNudges = (): void => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const soon = (): void => {
    clearTimeout(timer);
    timer = setTimeout(() => void renew(), SOON);
  };
  effect(() => {
    void book.value;
    soon();
  });
  onSynced(soon);
  document.addEventListener('visibilitychange', () => {
    // Leaving counts too: he adds something at 20:59 and closes the app, and the one at 21:00 must go
    clearTimeout(timer);
    void renew();
  });
};
