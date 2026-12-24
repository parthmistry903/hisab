import { useRef } from 'preact/hooks';
import { group, type Paise, partsOf } from '../money/index.ts';

type Size = 'hero' | 'xl' | 'num' | 'sum';
/** The class for a size. Long amounts get smaller, so ₹1,23,456.50 still fits on the smallest phone. */
export const sizeOf = (size: Size, text: string): string => {
  if (size !== 'hero' && size !== 'xl') return size;
  return size + (text.length > 9 ? ' longer' : text.length > 7 ? ' long' : '');
};
/**
 * The font size that makes a wide amount fit into `width` px, at most `most`. It only counts digits, never looks at which ones,
 * so the size does not jump while a number changes.
 */
export const fitSize = (text: string, width: number, most: number): number => {
  const em = [...text].reduce((sum, c) => sum + (c === ',' || c === '.' ? 0.21 : 0.745), 0);
  return Math.min(most, Math.floor(width / em));
};
/** Money on the screen. Paise are smaller and lighter, and only there when there are some. */
export const Amount = ({ p, size = 'sum', plus }: { p: Paise; size?: Size; plus?: boolean }) => {
  const { sign, rupees, paise } = partsOf(p, plus);
  return (
    <span class={sizeOf(size, sign + rupees + paise)}>
      {sign}
      {rupees}
      {paise && <span style={{ fontSize: size === 'sum' ? '.86em' : '.56em', opacity: 0.6 }}>{paise}</span>}
    </span>
  );
};
/** What stands on the pad, exactly as he types it: ₹0 with nothing, ₹1,234. and ₹1,234.5 on the way. A new digit comes from below. */
export const Typed = ({ text, caret }: { text: string; caret?: boolean }) => {
  const before = useRef(text.length);
  const grew = text.length > before.current;
  before.current = text.length;
  const [rupees = '', paise] = text.split('.');
  const front = `₹${group(Number(rupees || 0))}`;
  const last = paise === undefined ? front.slice(-1) : '';
  return (
    <span class={`${sizeOf('xl', front + (paise === undefined ? '' : `.${paise}`))} typing${text ? '' : ' none'}`}>
      {paise === undefined ? front.slice(0, -1) : front}
      {last && (
        <span key={text} class={grew ? 'pop' : undefined}>
          {last}
        </span>
      )}
      {paise !== undefined && <span class="paise">.{paise}</span>}
      {caret && <i class="caret" />}
    </span>
  );
};
