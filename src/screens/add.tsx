import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { addAndSay } from '../data/acts.ts';
import { keepDraft } from '../data/draft.ts';
import { safe } from '../data/safe.ts';
import { book } from '../data/store.ts';
import { day, now } from '../device/clock.ts';
import { calmMotion } from '../device/look.ts';
import { Typed } from '../kit/amount.tsx';
import { Icon } from '../kit/icon.tsx';
import { Act, Disc, Face, Pad, Pill, Round, Segment } from '../kit/kit.tsx';
import { Sheet } from '../kit/sheet.tsx';
import {
  addDays,
  type Book,
  balances,
  catFor,
  clockAt,
  type Day,
  dayName,
  debts,
  type Entry,
  fitsBill,
  goalSums,
  isBig,
  money,
  msOf,
  openDues,
  press,
  rankCats,
  type Split,
  safeWith,
  shortDay,
  splitUp,
  typed,
  whole,
} from '../money/index.ts';
import { type AddStart, adding } from '../ui.ts';
import { AccSheet, accIcon, CatSheet, DaySheet, debtWords, Line, Place, ToSheet, WhoSheet } from './pick.tsx';
import { SplitSheet, splitWords } from './split.tsx';

/** Everything he has told the screen so far. A missing field means the usual: his account, today. */
interface Draft {
  type: 'out' | 'in' | 'move';
  text: string;
  acc?: string;
  day?: Day;
  name?: string;
  cat?: string;
  spread?: true;
  /** "This is Wi-Fi": the bill and the day it was due. */
  bill?: string;
  due?: Day;
  split?: Split;
  /** `acc:cash`, `goal:laptop` or `person:ravi`. */
  to?: string;
}
type Open = 'split' | 'acc' | 'day' | 'cats' | 'spread' | 'friend' | 'refund' | 'from' | 'to' | null;
type New = Parameters<typeof addAndSay>[0];

const begin = ({ draft, paise, type = 'out', ...rest }: AddStart): Draft => ({ type, text: paise ? String(paise / 100) : '', ...rest, ...(draft as Partial<Draft> | undefined) });
/** The account he uses for this name, else his usual one. */
const usualAcc = (b: Book, name?: string): string | undefined => {
  const open = (k?: string): string | undefined => (k && b.accs.get(k) && !b.accs.get(k)?.hidden ? k : undefined);
  const same = name ? b.entries.find((e) => e.type === 'out' && e.name === name && e.acc)?.acc : undefined;
  return open(same) ?? open(b.settings.acc) ?? [...b.accs.values()].find((a) => !a.hidden && a.type !== 'save')?.key;
};
/** From the bank it is mostly cash from a machine, from anywhere else the last place it went to. */
const usualTo = (b: Book, from?: string): string | undefined => {
  const cash = [...b.accs.values()].find((a) => a.type === 'cash' && !a.hidden);
  if (b.accs.get(from ?? '')?.type === 'bank' && cash) return `acc:${cash.key}`;
  const last = b.entries.find((e) => e.type === 'move' && e.acc === from && e.to && !b.accs.get(e.to)?.hidden)?.to;
  const other = last ?? [...b.accs.values()].find((a) => !a.hidden && a.key !== from)?.key;
  return other && `acc:${other}`;
};
const PLACES = 8;

/** The screen that decides if he keeps using the app: type the amount, tap what it was for. That saves and closes. */
export const Add = ({ start }: { start: AddStart }) => {
  const b = book.value;
  const today = day.value;
  const [d, setD] = useState<Draft>(() => begin(start));
  const [open, setOpen] = useState<Open>(null);
  const [naming, setNaming] = useState(false);
  const [shake, setShake] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const box = useRef<HTMLElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  const set = (part: Partial<Draft>): void => setD((old) => ({ ...old, ...part }));
  /** Closes a sheet and changes something. */
  const pick = (part: Partial<Draft>): void => {
    set(part);
    setOpen(null);
  };

  const named = (name: string | undefined): void => {
    set({ name } as Partial<Draft>);
    setNaming(false);
  };

  const paise = typed(d.text);
  const acc = d.acc ?? usualAcc(b, d.type === 'out' ? d.name : undefined);
  const to = d.to ?? usualTo(b, acc);
  const when = d.day && d.day !== today ? { day: d.day, time: msOf(d.day, clockAt(now())) } : {};
  const bill = d.bill ? b.bills.find((x) => x.key === d.bill) : undefined;

  // Sorted once when the screen opens, so nothing moves under his finger. Only the soft background moves
  const order = useMemo(() => rankCats(book.peek(), now(), day.peek()), []);
  const guess = useMemo(() => (paise ? rankCats(b, now(), today, paise)[0] : order[0]), [paise]);
  const likely = bill?.cat ?? (d.name ? catFor(b, d.name) : undefined) ?? d.cat ?? guess;
  const incomes = [...b.cats.values()].filter((c) => c.for === 'in' && !c.hidden);
  // ₹300 is not the salary. About the right amount, or none yet, is
  const expected = d.type === 'in' ? openDues(b, today, addDays(today, 5), ['in']).find((x) => !paise || Math.abs(x.bill.paise - paise) <= x.bill.paise / 2) : undefined;

  const common = { paise, ...(acc ? { acc } : {}), ...(d.name ? { name: d.name } : {}), ...when };
  const shared = d.type === 'out' && d.split ? splitUp(paise, d.split) : undefined;
  const { acc: _, ...without } = common;
  const spending = (cat?: string): New => ({
    type: 'out',
    // A friend paid, so none of his accounts changes
    ...(shared?.paidBy ? without : common),
    ...shared,
    ...(cat ? { cat } : {}),
    ...(d.spread ? { spread: true as const } : {}),
    ...(bill && d.due ? { bill: bill.key, due: d.due, name: d.name ?? bill.name, from: 'bill' as const } : {}),
  });
  const [toKind, toKey = ''] = (to ?? '').split(':');
  const moving = (): New => {
    if (toKind === 'goal') return { type: 'save', paise, goal: toKey, ...(d.name ? { note: d.name } : {}), ...when };
    if (toKind === 'person') return { type: 'gave', ...common, person: toKey };
    return { type: 'move', ...common, to: toKey };
  };

  const close = (): void => {
    keepDraft(null);
    setLeaving(true);
    const end = (): void => {
      if (adding.peek() === start) adding.value = null;
    };
    if (calmMotion()) end();
    else setTimeout(end, 200);
  };
  const refuse = (): void => setShake((n) => n + 1);
  /** Once, also when he taps twice. */
  const save = (e: New, words: string): void => {
    if (!e.paise) refuse();
    else if (!done.current) {
      done.current = true;
      addAndSay(e, words);
      close();
    }
  };
  const spend = (cat: string): void => {
    // He made the amount smaller, and now friends would owe more than all of it
    if (paise && shared === null) setOpen('split');
    else save(spending(cat), `for ${b.cats.get(cat)?.name ?? 'Other'}`);
  };
  const earn = (cat: string): void => save({ type: 'in', ...common, cat }, `from ${b.cats.get(cat)?.name ?? 'Extra'}`);
  const move = (): void => {
    const name = toKind === 'goal' ? b.goals.find((g) => g.key === toKey)?.name : toKind === 'person' ? b.people.get(toKey)?.name : b.accs.get(toKey)?.name;
    if (paise && !name) setOpen('to');
    else save(moving(), `${toKind === 'goal' ? 'set aside for' : 'to'} ${name}`);
  };
  const arrive = (): void => {
    if (!expected) return;
    const { bill: x, day: due } = expected;
    save({ type: 'in', ...common, paise: paise || x.paise, acc: d.acc ?? x.acc, cat: x.cat, name: d.name ?? x.name, bill: x.key, due, from: 'bill' }, `from ${x.name}`);
  };
  /** Enter on a laptop does what is most likely. */
  const enter = (): void => {
    if (d.type === 'move') move();
    else if (d.type === 'out') spend(likely ?? 'other');
    else if (expected) arrive();
    else if (incomes[0]) earn(incomes[0].key);
  };

  // Before the first picture of the screen, or the first digit of a fast typist is lost
  useLayoutEffect(() => {
    box.current?.focus({ preventScroll: true });
  }, []);
  // At once: he may close the app right after the last digit
  useLayoutEffect(() => {
    if (!done.current) keepDraft(d.text || d.name ? d : null);
  }, [d]);
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    if (open || naming || leaving || e.metaKey || e.ctrlKey || e.altKey) return;
    const key = e.key === ',' ? '.' : e.key === 'Backspace' ? '⌫' : e.key;
    if (/^[\d.⌫]$/.test(key)) set({ text: press(d.text, key) });
    else if (e.key === 'Escape') close();
    // A button that was reached with Tab does its own thing
    else if (e.key === 'Enter' && !(e.target as Element).matches?.('button:focus-visible')) enter();
    else return;
    e.preventDefault();
  };
  useLayoutEffect(() => {
    const press = (e: KeyboardEvent): void => keys.current(e);
    addEventListener('keydown', press);
    return () => removeEventListener('keydown', press);
  }, []);

  const fits = d.type === 'out' && paise && !d.bill ? fitsBill(b, today, paise, likely) : undefined;
  const billName = bill?.name ?? fits?.bill.name;
  const big = d.type === 'out' && !bill && safe.value.daysLeft > 1 && (d.spread || isBig(paise, safe.value));
  const places = order.length > PLACES ? order.slice(0, PLACES - 1) : [...order];
  // He just said which bill it is, so its category has to be one tap away
  if (bill && !places.includes(bill.cat) && b.cats.has(bill.cat)) places[places.length - 1] = bill.cat;
  const words = sentence(b, today, d.type === 'move' ? moving() : d.type === 'in' ? { type: 'in', ...common, cat: 'extra' } : spending(likely), shake > 0);
  const step = (what: Exclude<Open, null>) => () => (paise ? setOpen(what) : refuse());

  return (
    <>
      <main class={`adding${leaving ? ' leaving' : ''}`} ref={box} tabIndex={-1} aria-label="Add">
        <header class="top">
          <Round icon="x" label="Close" plain onClick={close} />
          <div class="kind">
            <Segment
              label="Kind"
              value={d.type}
              options={[
                ['out', 'Spent'],
                ['in', 'Got'],
                ['move', 'Moved'],
              ]}
              onChange={(type) => set({ type })}
            />
          </div>
          <span class="beside" />
        </header>
        <div class="big">
          <div key={shake} class={shake ? 'shake' : undefined}>
            <Typed text={d.text} caret />
          </div>
          <span class="label" role="status">
            {words}
          </span>
        </div>
        <div class="details shelf">
          {billName && (
            <Pill
              inCard
              icon="repeat"
              on={!!bill}
              onClick={() => set(bill ? { bill: undefined, due: undefined } : ({ bill: fits?.bill.key, due: fits?.day, spread: undefined } as Partial<Draft>))}
            >
              This is {billName}
            </Pill>
          )}
          {big && (
            <Pill inCard icon="spread" on={!!d.spread} onClick={() => setOpen('spread')}>
              Spread
            </Pill>
          )}
          {d.type !== 'move' && acc && !shared?.paidBy && (
            <Pill inCard icon={accIcon(b.accs.get(acc)?.type)} onClick={() => setOpen('acc')}>
              {b.accs.get(acc)?.name}
            </Pill>
          )}
          <Pill inCard icon="calendar" onClick={() => setOpen('day')}>
            {!d.day || d.day >= addDays(today, -1) ? dayName(d.day ?? today, today) : shortDay(d.day, today)}
          </Pill>
          <Pill
            inCard
            icon="note"
            onClick={() => {
              input.current?.focus({ preventScroll: true });
              setNaming(true);
            }}
          >
            <span class="cut name">{d.name ?? 'Name'}</span>
          </Pill>
          {d.type === 'out' && (
            <Pill inCard icon="people" on={!!d.split} onClick={step('split')}>
              {d.split ? splitWords(d.split) : 'Split'}
            </Pill>
          )}
        </div>
        {d.type === 'out' && (
          <div class="where" data-off={!paise}>
            {places.map((k) => {
              const c = b.cats.get(k);
              return c && <Place key={k} cat={c} likely={k === likely && paise > 0} onClick={() => spend(k)} />;
            })}
            {places.length < order.length && (
              <Place cat={{ name: 'More', icon: 'more', hue: 'grey' }} likely={paise > 0 && !!likely && !places.includes(likely)} onClick={step('cats')} />
            )}
          </div>
        )}
        {d.type === 'in' && (
          <>
            {expected && (
              <button type="button" class="offer" onClick={arrive}>
                <Disc icon={b.cats.get(expected.bill.cat)?.icon ?? 'work'} hue={b.cats.get(expected.bill.cat)?.hue ?? 'green'} small />
                <span class="row grow cut">{expected.bill.name}</span>
                <span class="sum in">{money(paise || expected.bill.paise, true)}</span>
              </button>
            )}
            <div class="where" data-off={!paise} data-one-line={incomes.length < 4}>
              {incomes.slice(0, PLACES - 2).map((c) => (
                <Place key={c.key} cat={c} onClick={() => earn(c.key)} />
              ))}
              <Place cat={{ name: 'From a friend', icon: 'people', hue: 'blue' }} onClick={step('friend')} />
              <Place cat={{ name: 'Refund', icon: 'undo', hue: 'grey' }} onClick={step('refund')} />
            </div>
          </>
        )}
        {d.type === 'move' && (
          <Moving
            b={b}
            from={acc}
            to={to}
            paise={paise}
            onFrom={() => setOpen('from')}
            onTo={() => setOpen('to')}
            onSwap={() => set({ acc: toKey, to: `acc:${acc}` })}
            onMove={move}
          />
        )}
        <Pad quick value={d.text} onChange={(text) => set({ text })} />
      </main>
      <Line on={naming} input={input} label="Name" hint="Shop, person or thing" value={d.name} names onDone={named} />
      {open === 'split' && (
        <SplitSheet
          paise={paise}
          value={shared === null ? undefined : d.split}
          // When a friend paid, only his own share is his amount
          onDone={(split) => pick({ split, ...(split?.how === 'they' ? { text: String(split.mine / 100) } : {}) } as Partial<Draft>)}
          onClose={() => setOpen(null)}
        />
      )}
      {open === 'acc' && <AccSheet title={d.type === 'in' ? 'Where did it go?' : 'Paid from'} value={acc} onPick={(k) => pick({ acc: k })} onClose={() => setOpen(null)} />}
      {open === 'from' && (
        <AccSheet title="Where from?" value={acc} onPick={(k) => pick(to === `acc:${k}` ? { acc: k, to: `acc:${acc}` } : { acc: k })} onClose={() => setOpen(null)} />
      )}
      {open === 'to' && <ToSheet value={to} from={acc} onPick={(k) => pick({ to: k })} onClose={() => setOpen(null)} />}
      {open === 'day' && <DaySheet value={d.day ?? today} onPick={(k) => pick({ day: k })} onClose={() => setOpen(null)} />}
      {open === 'cats' && <CatSheet title={`${money(paise)} for what?`} value={likely} order={order} onPick={spend} onClose={() => setOpen(null)} />}
      {open === 'refund' && (
        <CatSheet
          title="What was it for?"
          order={order}
          onPick={(cat) => save({ type: 'in', ...common, cat, refund: true }, `back for ${b.cats.get(cat)?.name}`)}
          onClose={() => setOpen(null)}
        />
      )}
      {open === 'friend' && (
        <WhoSheet title="From whom?" onPick={(person) => save({ type: 'got', ...common, person }, `from ${book.peek().people.get(person)?.name}`)} onClose={() => setOpen(null)} />
      )}
      {open === 'spread' && (
        <SpreadSheet b={b} today={today} e={spending(likely)} on={!!d.spread} onPick={(on) => pick({ spread: on || undefined })} onClose={() => setOpen(null)} />
      )}
    </>
  );
};

const full = (e: New, today: Day): Entry => ({ day: today, time: now(), from: 'hand', ...e }) as Entry;
/** What the amount does to today, in one line. */
const sentence = (b: Book, today: Day, e: New, asked: boolean): string => {
  if (!e.paise) return asked ? 'Type the amount first' : 'How much?';
  const before = safe.value.now;
  const after = safeWith(b, today, full(e, today)).now;
  if (e.bill) return `Already taken off. ${after < 0 ? `${whole(-after)} over` : `${whole(after)} left`} for today`;
  if (e.type !== 'out') return after === before ? 'Today stays the same' : after < 0 ? `Then ${whole(-after)} over for today` : `Then ${whole(after)} for today`;
  return after < 0 ? `${whole(-after)} over for today` : `Leaves ${whole(after)} for today`;
};

export const SpreadSheet = ({ b, today, e, on, onPick, onClose }: { b: Book; today: Day; e: New; on: boolean; onPick: (on: boolean) => void; onClose: () => void }) => {
  const { spread: _, ...once } = e;
  const less = safe.value.now - safeWith(b, today, full({ ...once, spread: true }, today)).now;
  return (
    <Sheet title={`Spread ${money(e.paise)}?`} onClose={onClose}>
      <p class="body ink-2">
        For something big. It lowers each of the {safe.value.daysLeft} days that are left by {less > 0 ? `about ${whole(less)}` : 'a little'}, not only today.
      </p>
      <div class="sheet-acts">
        <Act onClick={() => onPick(!on)}>{on ? 'Count it all today' : 'Spread it'}</Act>
        <Act kind="soft" onClick={onClose}>
          {on ? 'Keep it spread' : 'No, all of it today'}
        </Act>
      </div>
    </Sheet>
  );
};

/** Two tiles, a way to turn them around, and the one button. */
const Moving = ({
  b,
  from,
  to,
  paise,
  onFrom,
  onTo,
  onSwap,
  onMove,
}: {
  b: Book;
  from: string | undefined;
  to: string | undefined;
  paise: number;
  onFrom: () => void;
  onTo: () => void;
  onSwap: () => void;
  onMove: () => void;
}) => {
  const [kind, key = ''] = (to ?? '').split(':');
  const sums = balances(b);
  const a = b.accs.get(from ?? '');
  const goal = kind === 'goal' ? b.goals.find((g) => g.key === key) : undefined;
  const person = kind === 'person' ? b.people.get(key) : undefined;
  const there = kind === 'acc' ? b.accs.get(key) : undefined;
  const act = goal ? 'Set aside' : person ? 'Give' : 'Move';
  return (
    <div class="moving">
      <div class="from-to">
        <button type="button" class="end" onClick={onFrom}>
          <span class="label">From</span>
          <Disc icon={accIcon(a?.type)} small />
          <span class="row cut">{a?.name ?? 'Choose'}</span>
          <span class="tiny cut">{goal ? 'stays in it' : money(sums.get(from ?? '') ?? 0)}</span>
        </button>
        <button type="button" class="round swap" aria-label="Turn around" disabled={!there} onClick={onSwap}>
          <Icon name="move" size={20} />
        </button>
        <button type="button" class="end" onClick={onTo}>
          <span class="label">To</span>
          {goal ? <Disc icon={goal.icon} hue="violet" small /> : person ? <Face name={person.name} small /> : <Disc icon={accIcon(there?.type)} small />}
          <span class="row cut">{goal?.name ?? person?.name ?? there?.name ?? 'Choose'}</span>
          <span class="tiny cut">
            {goal
              ? `${money(goalSums(b).get(key) ?? 0)} of ${money(goal.paise)}`
              : person
                ? debtWords(debts(b).get(key) ?? 0)
                : there
                  ? money(sums.get(key) ?? 0)
                  : 'account, goal, friend'}
          </span>
        </button>
      </div>
      <Act onClick={onMove}>{paise ? `${act} ${money(paise)}` : act}</Act>
    </div>
  );
};
