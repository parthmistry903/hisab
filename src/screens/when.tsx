import { type Day, shortDay } from '../money/index.ts';

/** The day a bill is due, as a small calendar leaf. */
export const When = ({ d }: { d: Day }) => (
  <span class="when">
    <b>{Number(d.slice(8))}</b>
    <small>{shortDay(d).split(' ')[1]}</small>
  </span>
);
