import { signal } from '@preact/signals';
import { now } from '../device/clock.ts';
import { getMeta, setMeta } from './db.ts';
import { onSynced, type State } from './sync.ts';

/** When everything was on the server for the last time. */
export const savedAt = signal<number | undefined>(undefined);
onSynced(() => {
  savedAt.value = now();
  void setMeta('savedAt', savedAt.value);
});
export const readSavedAt = async (): Promise<void> => {
  savedAt.value ??= await getMeta<number>('savedAt');
};
const MINUTE = 60_000;
/** just now, 5 minutes ago, 3 hours ago, 2 days ago */
export const agoWords = (ms: number): string => {
  const [m, h, d] = [Math.floor(ms / MINUTE), Math.floor(ms / (60 * MINUTE)), Math.floor(ms / (24 * 60 * MINUTE))];
  if (m < 1) return 'just now';
  if (h < 1) return m === 1 ? 'a minute ago' : `${m} minutes ago`;
  if (d < 1) return h === 1 ? 'an hour ago' : `${h} hours ago`;
  return d === 1 ? 'yesterday' : `${d} days ago`;
};
const changes = (n: number): string => (n === 1 ? '1 change waits' : `${n} changes wait`);
/** What Settings says about the copy on the server: a title and one line. */
export const savedWords = (state: State, waiting: number, last: number | undefined, at: number): readonly [title: string, line: string] => {
  if (state === 'login') return ['Not saved online', `${waiting ? `${changes(waiting)} on this phone. ` : ''}Log in again to go on.`];
  if (state === 'offline') return ['No internet', `${waiting ? `${changes(waiting)} on this phone` : 'Nothing waits'}. It goes on by itself.`];
  if (state === 'busy' || waiting > 0) return ['Saving online', 'One moment.'];
  return ['Saved online', last === undefined ? 'Everything is there.' : `${agoWords(at - last)[0]?.toUpperCase()}${agoWords(at - last).slice(1)}`];
};
