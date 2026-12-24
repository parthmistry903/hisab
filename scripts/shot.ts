import type { Page } from '@playwright/test';

export interface Shot {
  path: string;
  mood?: 'careful' | 'over';
  /** `2027-01-19T18:20` when it is missing. */
  at?: string;
  /** Without the sample, to see the first day. */
  empty?: true;
  /** What to tap or type before the picture. */
  act?: (p: Page) => Promise<void>;
  /** Names that are meant to be too long, so they may end with "…". */
  long?: true;
  /** This screen must fit without scrolling. */
  still?: true;
}
export const tap = (name: string | RegExp) => (p: Page) => p.getByRole('button', { name }).first().click();
