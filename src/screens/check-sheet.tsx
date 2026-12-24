import { useState } from 'preact/hooks';
import { checkBalance } from '../data/acts.ts';
import { book } from '../data/store.ts';
import { Typed } from '../kit/amount.tsx';
import { Act, Pad } from '../kit/kit.tsx';
import { Sheet } from '../kit/sheet.tsx';
import { type Acc, balances, type Keyed, money, offBy, openSince, shownAs, typed } from '../money/index.ts';
import { showEntries } from '../ui.ts';

const QUESTION: Record<Acc['type'], (a: Keyed<Acc>) => string> = {
  bank: (a) => (/bank/i.test(a.name) ? 'What does your bank show?' : `What does ${a.name} show?`),
  cash: () => 'How much cash do you have?',
  wallet: (a) => `What does ${a.name} show?`,
  card: () => 'How much is to pay on it?',
  save: (a) => `How much is in ${a.name}?`,
};
/** He types what the account really shows, the app says if it fits. This keeps it true after a lazy week, without any blame. */
export const CheckSheet = ({ acc, onClose }: { acc: string; onClose: () => void }) => {
  const b = book.value;
  const a = b.accs.get(acc);
  const app = balances(b).get(acc) ?? 0;
  const thinks = a ? shownAs(a, app) : 0;
  const [text, setText] = useState('');
  if (!a) return null;
  const p = typed(text);
  const off = text ? offBy(b, acc, p) : 0;
  const amount = money(Math.abs(off));
  const save = (shown: number, fix: boolean): void => {
    checkBalance(acc, shownAs(a, shown), fix);
    onClose();
  };
  return (
    <Sheet title={QUESTION[a.type](a)} onClose={onClose}>
      <div class="sheet-big">
        <Typed text={text} caret />
        <span class="label">Hisab thinks {money(thinks)}</span>
        <span class={`tag${!text ? ' ghost' : off ? ' careful' : ' calm'}`} role="status">
          {!text ? ' ' : off ? `${amount} ${off < 0 ? 'is missing' : 'too much'}` : 'It fits'}
        </span>
      </div>
      <Pad value={text} onChange={setText} />
      <div class="sheet-acts">
        {!text ? (
          <Act onClick={() => save(thinks, false)}>It shows {money(thinks)}</Act>
        ) : off ? (
          <>
            <Act onClick={() => save(p, true)}>
              Add {amount} as {off < 0 ? 'Other' : 'Extra'}
            </Act>
            <Act
              kind="soft"
              onClick={() => {
                onClose();
                showEntries({ accs: [acc], from: openSince(b, acc) });
              }}
            >
              I will look for it
            </Act>
          </>
        ) : (
          <Act onClick={() => save(p, false)}>Done</Act>
        )}
      </div>
    </Sheet>
  );
};
