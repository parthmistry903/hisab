import type { Page } from '@playwright/test';
import type { Rec } from '../../src/money/index.ts';

/** Opens the development build on a day. With `sample` the invented person is in it, else it is a new phone. */
export const open = async (
  p: Page,
  path = '/',
  { at = '2027-01-19T18:20', sample = true, mood = 'calm' }: { at?: string; sample?: boolean; mood?: string } = {},
): Promise<void> => {
  await p.goto(`${path}?at=${at}${sample ? `&sample&mood=${mood}` : ''}`);
  await p.waitForSelector('main');
};
/** What the store of the app holds of one kind, without deleted ones. */
export const records = (p: Page, kind: string): Promise<Rec[]> =>
  p.evaluate(async (k) => {
    const store = (await import('/src/data/store.ts' as string)) as { records: { value: Map<string, Rec> } };
    return [...store.records.value.values()].filter((r) => r.kind === k && !r.gone);
  }, kind);
