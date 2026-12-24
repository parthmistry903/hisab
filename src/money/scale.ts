import type { Paise } from './types.ts';

/** Steps that are quick to read. In rupees, times ten as often as needed. */
const CLEAN = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10] as const;
export interface Scale {
  from: Paise;
  to: Paise;
  /** Where the lines go, from the lowest to the highest. */
  lines: Paise[];
}
/** Two clean steps above zero that hold the highest value, and as many below as the lowest one needs. */
export const scaleOf = (values: readonly Paise[]): Scale => {
  const high = Math.max(0, ...values);
  const low = Math.min(0, ...values);
  const need = Math.max(high / 2, -low / 2, 50_00) / 100;
  const ten = 10 ** Math.floor(Math.log10(need));
  const step = (CLEAN.find((c) => c * ten >= need - 1e-9) ?? 10) * ten * 100;
  const below = Math.ceil(-low / step);
  const above = Math.max(1, Math.ceil(high / step));
  return { from: 0 - below * step, to: above * step, lines: Array.from({ length: above + below + 1 }, (_, i) => (i - below) * step) };
};
