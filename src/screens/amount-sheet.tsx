import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { Typed } from '../kit/amount.tsx';
import { Act, Pad, Pill } from '../kit/kit.tsx';
import { Sheet } from '../kit/sheet.tsx';
import { money, type Paise, typed } from '../money/index.ts';

/** What stands on the pad for an amount. */
export const padText = (p?: Paise): string => (p ? String(p / 100) : '');

/** One amount on the pad, in a sheet. Every amount outside of Add is typed here. The first digit replaces what stood there. */
export const AmountSheet = ({
  title,
  start,
  line,
  hint,
  act = 'Done',
  zero,
  most,
  above,
  children,
  onDone,
  onClose,
}: {
  title: string;
  start?: Paise | undefined;
  /** The words under the amount, for what stands there now. */
  line?: (p: Paise) => ComponentChildren;
  /** An amount for one tap, with its words. */
  hint?: readonly [string, Paise] | undefined;
  act?: string | ((p: Paise) => string);
  /** Nothing is an answer too. */
  zero?: boolean;
  /** More than this cannot be saved. The words under the amount say why. */
  most?: Paise;
  /** Between the amount and the pad, for example the account. */
  above?: ComponentChildren;
  /** More buttons below the main one. */
  children?: ComponentChildren;
  onDone: (p: Paise) => void;
  onClose: () => void;
}) => {
  const [text, setText] = useState(padText(start));
  // What stands there at the start is replaced by the first key, like on a calculator
  const [fresh, setFresh] = useState(!!start);
  const p = typed(text);
  return (
    <Sheet title={title} onClose={onClose}>
      <div class="sheet-big">
        <Typed text={text} caret />
        {line && <span class="label">{line(p)}</span>}
      </div>
      {hint && (
        <div class="sheet-hint">
          <Pill
            inCard
            onClick={() => {
              setText(padText(hint[1]));
              setFresh(false);
            }}
          >
            {`${hint[0]} ${money(hint[1])}`}
          </Pill>
        </div>
      )}
      {above}
      <Pad
        value={text}
        onChange={(next) => {
          // The pad gives back the old text with one more sign, or one less
          setText(fresh && next.length > text.length ? next.slice(text.length).replace(/^\./, '0.') : next);
          setFresh(false);
        }}
      />
      <div class="sheet-acts">
        <Act disabled={(!p && !zero) || (most !== undefined && p > most)} onClick={() => onDone(p)}>
          {typeof act === 'string' ? act : act(p)}
        </Act>
        {children}
      </div>
    </Sheet>
  );
};
