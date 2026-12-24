import { signal } from '@preact/signals';
import type { Ask, EntryType } from './money/index.ts';
import { go } from './router.tsx';

/** What the add screen starts with. Any field can be missing. */
export interface AddStart {
  type?: Extract<EntryType, 'out' | 'in' | 'move'>;
  paise?: number;
  cat?: string;
  name?: string;
  day?: string;
  acc?: string;
  /** Spread is already on, for something big. */
  spread?: true;
  /** What he had typed when the app was closed. Only `add.tsx` makes it. */
  draft?: object;
}
/** The add screen lies over everything. Any screen may open it. */
export const adding = signal<AddStart | null>(null);
export const openAdd = (start: AddStart = {}): void => {
  adding.value = start;
};

/** What the Entries page shows. Charts and Today set it before they go there. */
export const asked = signal<Ask>({});
/** True while Entries shows what another screen asked for. Then it has a way back. */
export const sent = signal(false);
export const showEntries = (ask: Ask = {}): void => {
  asked.value = ask;
  sent.value = Object.keys(ask).some((k) => k !== 'text');
  go('/entries');
};
