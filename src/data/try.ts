import { batch, signal } from '@preact/signals';
import { type SampleMood, sample } from '../../scripts/sample.ts';
import { moveClock } from '../device/clock.ts';
import { forgetPhone, saveMine, useDatabase } from './db.ts';
import { records, waiting } from './store.ts';

/** The sample that everybody can try. A fixed day, so the month always tells the same story. */
export type Month = SampleMood | 'payday';
const NORMAL = { day: '2027-01-19', clock: '18:20' } as const;
const PAYDAY = { day: '2027-02-01', clock: '11:00' } as const;
export const month = signal<Month>('calm');

/** Puts another month in place. What he tried before is gone. */
export const showMonth = async (m: Month): Promise<void> => {
  const { day, clock } = m === 'payday' ? PAYDAY : NORMAL;
  // This version has no bank messages, so none may wait here either
  const list = sample(day, m === 'payday' ? 'calm' : m, Number(clock.slice(0, 2))).filter((r) => r.kind !== 'inbox');
  await forgetPhone();
  await saveMine(list);
  batch(() => {
    moveClock(Date.parse(`${day}T${clock}:00+05:30`));
    records.value = new Map(list.map((r) => [r.id, r]));
    waiting.value = new Set();
    month.value = m;
  });
};
/** A database of its own. His real one is never opened here. */
export const startTry = async (): Promise<void> => {
  useDatabase('hisab-try');
  await showMonth('calm');
};
