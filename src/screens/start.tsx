import '../styles/settings.css';
import '../styles/start.css';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { addBackup, type Found, foundWords, readBackup } from '../data/backup.ts';
import { putAll } from '../data/store.ts';
import { day, now } from '../device/clock.ts';
import { isAndroid, isIPhone, isSaved, offer } from '../device/install.ts';
import { LOCAL } from '../device/local.ts';
import { Amount, Typed } from '../kit/amount.tsx';
import { Icon } from '../kit/icon.tsx';
import { Act, Disc, Item, Pad, Pill, Round } from '../kit/kit.tsx';
import { Sheet } from '../kit/sheet.tsx';
import { say } from '../kit/toast.tsx';
import {
  type Answers,
  beginWith,
  bookFrom,
  CATS,
  dayAt,
  FIRST_BILLS,
  type FirstBill,
  longDay,
  money,
  type Paise,
  press,
  safeToSpend,
  suggestLive,
  typed,
  whole,
} from '../money/index.ts';
import { SilkCard } from './silk-card.tsx';

const text = (p: Paise | undefined): string => (p ? String(p / 100) : '');
/** 1st, 2nd, 3rd, 21st. */
const nth = (n: number): string => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;

/** The days of any month, as in Settings. The last day is 31 and has its own button. */
const MonthDays = ({ value, onPick }: { value?: number | undefined; onPick: (n: number) => void }) => (
  <div class="month-days">
    {Array.from({ length: 30 }, (_, i) => i + 1).map((n) => (
      <button type="button" key={n} aria-pressed={n === value} aria-label={`The ${nth(n)}`} onClick={() => onPick(n)}>
        {n}
      </button>
    ))}
  </div>
);
/** Two amounts and one pad. The tile with the ring is the one he types into. */
const TwoAmounts = ({ names, values, onType }: { names: readonly [string, string]; values: readonly [string, string]; onType: (i: 0 | 1, t: string) => void }) => {
  const [at, setAt] = useState<0 | 1>(0);
  // What stands there already is replaced by the first digit
  const fresh = useRef(true);
  return (
    <>
      <div class="two-amounts">
        {([0, 1] as const).map((i) => (
          <button
            type="button"
            key={i}
            class="card"
            aria-pressed={at === i}
            onClick={() => {
              fresh.current = true;
              setAt(i);
            }}
          >
            <span class="label">{names[i]}</span>
            <Typed text={values[i]} caret={at === i} />
          </button>
        ))}
      </div>
      <Pad
        quick
        value={values[at]}
        onChange={(t) => {
          onType(at, fresh.current && t.length > values[at].length ? press('', t.slice(-1)) : t);
          fresh.current = false;
        }}
      />
    </>
  );
};

export const Start = () => {
  // In a tab of Safari the app cannot send reminders, and its data is another one than on the Home Screen
  const [step, setStep] = useState((isIPhone() || isAndroid()) && !isSaved() ? 0 : 1);
  const [payday, setPayday] = useState<number | 'none'>(1);
  const [have, setHave] = useState<[string, string]>(['', '']);
  const [bills, setBills] = useState<readonly FirstBill[]>([]);
  /** `null` until he sees the page: then the suggestion stands there. */
  const [live, setLive] = useState<string | null>(null);
  const [keep, setKeep] = useState('');
  const [asking, setAsking] = useState<(typeof FIRST_BILLS)[number] | null>(null);
  const [found, setFound] = useState<Found | null>(null);
  const today = day.value;

  const answers: Answers = {
    payday: payday === 'none' ? 1 : payday,
    bank: typed(have[0]),
    cash: typed(have[1]),
    bills,
    live: typed(live ?? '') || undefined,
    keep: typed(keep) || undefined,
  };
  const suggestion = suggestLive(safeToSpend(bookFrom(beginWith({ ...answers, live: undefined }, today, now())), today).free);
  const lines = beginWith(answers, today, now());
  const book = bookFrom(lines);
  const next = (): void => {
    if (step === 3 && live === null) setLive(text(suggestion));
    setStep(step + 1);
  };
  useEffect(() => scrollTo(0, 0), [step]);
  // Going back and changing the money changes the suggestion, as long as he did not type his own
  const mine = useRef(false);
  useEffect(() => {
    if (step === 4 && !mine.current) setLive(text(suggestion));
  }, [step]);

  const page = (title: string, words: string | null, body: ComponentChildren, act: string, onAct = next) => (
    <main class="flow start">
      <header class="top">
        {step > 1 ? <Round icon="back" label="Back" onClick={() => setStep(step - 1)} /> : <span class="beside" />}
        <span class="dots" role="img" aria-label={`Step ${step} of 5`}>
          {[1, 2, 3, 4, 5].map((n) => (
            <i key={n} class={n === step ? 'on' : ''} />
          ))}
        </span>
        <span class="beside" />
      </header>
      <div class="question">
        <h1 class="title">{title}</h1>
        {words && <p class="body ink-2">{words}</p>}
      </div>
      {body}
      <div class="foot">
        {step === 1 && <ReadIn onFound={setFound} />}
        <Act onClick={onAct}>{act}</Act>
      </div>
      {asking && (
        <BillSheet
          bill={asking}
          old={bills.find((b) => b.key === asking.key)}
          onDone={(b) => {
            setBills([...bills.filter((x) => x.key !== asking.key), ...(b ? [b] : [])]);
            setAsking(null);
          }}
          onClose={() => setAsking(null)}
        />
      )}
      {found && (
        <Sheet title={`Backup of ${longDay(dayAt(found.at))}`} onClose={() => setFound(null)}>
          <p class="body ink-2">{foundWords(found)}</p>
          <div class="sheet-acts">
            <Act
              onClick={() =>
                void addBackup(found).then(
                  () => setFound(null),
                  () => say('Not saved on this phone. Is it full?'),
                )
              }
            >
              Read it in
            </Act>
          </div>
        </Sheet>
      )}
    </main>
  );

  if (step === 0) return <Install onNext={() => setStep(1)} />;
  if (step === 1)
    return page(
      'When does your money come?',
      'Salary or pocket money. Your month goes from this day to the next.',
      <>
        <section class="card days-card">
          <MonthDays value={payday === 'none' ? undefined : payday} onPick={setPayday} />
        </section>
        <div class="line center">
          <Pill on={payday === 31} onClick={() => setPayday(31)}>
            Last day of the month
          </Pill>
          <Pill on={payday === 'none'} onClick={() => setPayday('none')}>
            No fixed day
          </Pill>
        </div>
      </>,
      'Next',
    );
  if (step === 2)
    return page(
      'How much do you have now?',
      'About right is good enough. More accounts can come later.',
      <TwoAmounts names={['Bank', 'Cash']} values={have} onType={(i, t) => setHave(i ? [have[0], t] : [t, have[1]])} />,
      typed(have[0]) + typed(have[1]) ? 'Next' : 'Skip',
    );
  if (step === 3)
    return page(
      'What do you pay every month?',
      null,
      <section class="card list first-bills">
        {FIRST_BILLS.map((f) => {
          const b = bills.find((x) => x.key === f.key);
          return (
            <Item
              key={f.key}
              lead={<Disc icon={f.icon} hue={CATS[f.cat]?.hue} />}
              title={b?.name ?? f.name}
              sub={b ? `on the ${b.on === 31 ? 'last day' : nth(b.on)}` : undefined}
              end={b ? <Amount p={b.paise} /> : <Icon name="plus" size={20} />}
              onClick={() => setAsking(f)}
            />
          );
        })}
      </section>,
      bills.length ? 'Next' : 'Nothing',
    );
  if (step === 4)
    return page(
      'How much do you want to live on?',
      'For a month, without bills.',
      <>
        <TwoAmounts
          names={['To live on', 'Do not touch']}
          values={[live ?? '', keep]}
          onType={(i, t) => {
            if (i) setKeep(t);
            else {
              mine.current = true;
              setLive(t);
            }
          }}
        />
        <p class="row makes" role="status">
          {perDay(safeToSpend(book, today).now)}
        </p>
      </>,
      'Next',
    );
  return page(
    'This is your number',
    'Every rupee you spend lowers it by a rupee. Every morning it is worked out again.',
    <SilkCard from={book} />,
    'Start',
    () => void putAll(lines),
  );
};
const perDay = (p: Paise): string => (p > 0 ? `${whole(p)} a day` : 'Nothing is left for a day');

/** What stands on the phone, in the order of the taps. */
const LAST = ['face', 'Open it from there', LOCAL ? 'Your month starts there' : 'And log in once more'] as const;
const IPHONE = [['share', 'Tap Share', 'At the bottom, or behind the three dots'], ['plus', 'Add to Home Screen', 'Scroll down a little to find it'], LAST] as const;
const ANDROID = [['dots', 'Tap the three dots', 'At the top of Chrome'], ['plus', 'Add to Home screen', 'Then tap Install'], LAST] as const;
const Install = ({ onNext }: { onNext: () => void }) => (
  <main class="flow start">
    <div class="question first">
      <h1 class="title">Put Hisab on your Home Screen</h1>
      <p class="body ink-2">
        {LOCAL
          ? 'There it opens like an app, works without internet, and your phone keeps what you write down.'
          : 'There it opens like an app, works without internet and can remind you.'}
      </p>
    </div>
    <section class="card list">
      {(isAndroid() ? ANDROID : IPHONE).map(([icon, title, sub]) => (
        <Item
          key={title}
          lead={
            <span class="disc big-icon">
              <Icon name={icon} size={24} />
            </span>
          }
          title={title}
          sub={sub}
        />
      ))}
    </section>
    <div class="foot">
      {offer.value && <Act onClick={() => void offer.value?.prompt()}>Install</Act>}
      <Act kind="soft" onClick={onNext}>
        Go on here
      </Act>
    </div>
  </main>
);

/** First how much, then on which day. */
const BillSheet = ({
  bill,
  old,
  onDone,
  onClose,
}: {
  bill: (typeof FIRST_BILLS)[number];
  old: FirstBill | undefined;
  onDone: (b: FirstBill | null) => void;
  onClose: () => void;
}) => {
  const [t, setT] = useState(text(old?.paise));
  const [when, setWhen] = useState(false);
  const fresh = useRef(!!old);
  const p = typed(t);
  const pick = (on: number): void => onDone({ key: bill.key, name: bill.name, paise: p, on });
  if (when)
    return (
      <Sheet title={`${bill.name}, ${money(p)}. On which day?`} onClose={onClose}>
        <MonthDays value={old?.on} onPick={pick} />
        <div class="sheet-acts">
          <Act kind="soft" onClick={() => pick(31)}>
            Last day of the month
          </Act>
        </div>
      </Sheet>
    );
  return (
    <Sheet title={bill.key === 'subs' ? 'Subscriptions, all together' : bill.key === 'more' ? 'Something else' : bill.name} onClose={onClose}>
      <div class="sheet-big">
        <Typed text={t} caret />
        <span class="label">every month</span>
      </div>
      <Pad
        value={t}
        onChange={(x) => {
          setT(fresh.current && x.length > t.length ? press('', x.slice(-1)) : x);
          fresh.current = false;
        }}
      />
      <div class="sheet-acts">
        <Act disabled={!p} onClick={() => setWhen(true)}>
          Next
        </Act>
        {old && (
          <Act kind="soft" onClick={() => onDone(null)}>
            Take it out
          </Act>
        )}
      </div>
    </Sheet>
  );
};

/** A phone that is new, but his data is in a file. */
const ReadIn = ({ onFound }: { onFound: (f: Found) => void }) => {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" class="more backup" onClick={() => input.current?.click()}>
        I have a backup
      </button>
      <input
        ref={input}
        hidden
        type="file"
        accept=".json,application/json"
        aria-label="Backup file"
        onChange={async (e) => {
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = '';
          const f = file && readBackup(await file.text().catch(() => ''));
          if (f) onFound(f);
          else if (file) say('This file is not a backup of Hisab');
        }}
      />
    </>
  );
};
