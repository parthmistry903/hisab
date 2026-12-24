import { now } from '../device/clock.ts';
import { getMeta, setMeta } from './db.ts';

/** What he was typing in Add. It survives closing the app for ten minutes, then nobody remembers what it was for. */
const FRESH = 10 * 60_000;
interface Kept<T> {
  at: number;
  what: T;
}
export const keepDraft = <T extends object>(what: T | null): void => void setMeta('draft', what ? { at: now(), what } : undefined).catch(() => {});
export const oldDraft = async (): Promise<object | null> => {
  const kept = await getMeta<Kept<object>>('draft');
  if (!kept) return null;
  if (now() - kept.at < FRESH && now() >= kept.at) return kept.what;
  keepDraft(null);
  return null;
};
