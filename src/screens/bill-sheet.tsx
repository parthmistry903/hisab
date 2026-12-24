import { useState } from 'preact/hooks';
import { payBill, skipBill } from '../data/acts.ts';
import { book, patch } from '../data/store.ts';
import { day } from '../device/clock.ts';
import { Amount } from '../kit/amount.tsx';
import { Act } from '../kit/kit.tsx';
import { Sheet } from '../kit/sheet.tsx';
import { between, type Due, dayName, inDays, money, type Paise } from '../money/index.ts';
import { AmountSheet } from './amount-sheet.tsx';

/** `in 2 days`, and red when it is late. */
export const dueWords = (d: Due) => {
  const n = between(day.value, d.day);
  return n < 0 ? <span class="over">{inDays(n)}</span> : inDays(n);
};
/** One day a bill is due: paid, paid with another amount, or skipped. For money that comes in it asks if it came. */
export const BillSheet = ({ due, onClose }: { due: Due; onClose: () => void }) => {
  const { bill } = due;
  const income = bill.kind === 'in';
  const [step, setStep] = useState<'ask' | 'other' | 'keep'>('ask');
  const [p, setP] = useState<Paise>(0);
  const acc = book.value.accs.get(bill.acc)?.name;
  const pay = (paise: Paise): void => {
    payBill(bill, due.day, paise);
    onClose();
  };
  // Asked before it is saved, because the message about it would lie over the buttons. Closing it is an answer too: only this time
  if (step === 'keep')
    return (
      <Sheet title={`Use ${money(p)} from now on?`} onClose={() => pay(p)}>
        <p class="body ink-2">
          {bill.name} was {money(bill.paise)} until now.
        </p>
        <div class="sheet-acts">
          <Act
            onClick={() => {
              void patch('bill', bill.key, { paise: p });
              pay(p);
            }}
          >
            Use {money(p)}
          </Act>
          <Act kind="soft" onClick={() => pay(p)}>
            Only this time
          </Act>
        </div>
      </Sheet>
    );
  if (step === 'other')
    return (
      <AmountSheet
        title={income ? 'How much came?' : 'How much was it?'}
        line={() => `${bill.name}, usually ${money(bill.paise)}`}
        act={income ? 'It came' : 'Paid'}
        onDone={(paise) => {
          if (paise === bill.paise) return pay(paise);
          setP(paise);
          setStep('keep');
        }}
        onClose={onClose}
      />
    );
  return (
    <Sheet title={bill.name} onClose={onClose}>
      <div class="sheet-big">
        <Amount p={bill.paise} size="xl" />
        <span class="label">{[`Due ${dayName(due.day, day.value).replace(/^Today|^Yesterday/, (w) => w.toLowerCase())}`, acc].filter(Boolean).join(' · ')}</span>
      </div>
      <div class="sheet-acts">
        <Act onClick={() => pay(bill.paise)}>{income ? 'It came' : 'Paid'}</Act>
        <Act kind="soft" onClick={() => setStep('other')}>
          Other amount
        </Act>
        <Act
          kind="soft"
          onClick={() => {
            skipBill(bill, due.day);
            onClose();
          }}
        >
          Skip once
        </Act>
      </div>
    </Sheet>
  );
};
