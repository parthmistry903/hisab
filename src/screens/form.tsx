import type { ComponentChildren } from 'preact';
import { Amount } from '../kit/amount.tsx';
import type { Paise } from '../money/index.ts';

/** The amount on top of a form. A tap opens the pad. */
export const BigAmount = ({ p, note, onClick }: { p: Paise; note?: ComponentChildren; onClick: () => void }) => (
  <button type="button" class="form-big" aria-label="Change the amount" onClick={onClick}>
    <span class={p ? '' : 'none'}>
      <Amount p={p} size="xl" />
    </span>
    <span class="label">{note}</span>
  </button>
);
