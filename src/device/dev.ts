/**
 * Only in the development build. `?at=2027-01-19T18:20` moves the clock, `?sample` fills a separate database with an invented person,
 * `&mood=careful` or `&mood=over` makes the month go badly. It stays after a reload. `?at=` ends it. Nothing of this is ever sent anywhere.
 */
import { type SampleMood, sample } from '../../scripts/sample.ts';
import { forgetPhone, saveMine, useDatabase } from '../data/db.ts';
import { hourAt } from '../money/index.ts';
import { moveClock, now, today } from './clock.ts';

const KEY = 'hisab-dev';
interface Kept {
  shift: number;
  sample: boolean;
}
export const develop = async (): Promise<Kept | null> => {
  const asked = new URLSearchParams(location.search);
  if (asked.has('at') || asked.has('sample')) {
    const at = asked.get('at');
    const kept: Kept = { shift: at ? Date.parse(`${at.length > 10 ? at : `${at}T18:20`}:00+05:30`) - Date.now() : 0, sample: asked.has('sample') };
    if (asked.get('at') === '') sessionStorage.removeItem(KEY);
    else sessionStorage.setItem(KEY, JSON.stringify(kept));
    if (kept.sample) {
      moveClock(Date.now() + kept.shift);
      useDatabase('hisab-sample');
      await forgetPhone();
      await saveMine(sample(today(), (asked.get('mood') ?? 'calm') as SampleMood, hourAt(now())));
    }
    history.replaceState(null, '', location.pathname);
  }
  const kept = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Kept | null;
  if (!kept) return null;
  if (kept.shift) moveClock(Date.now() + kept.shift);
  if (kept.sample) useDatabase('hisab-sample');
  return kept;
};
