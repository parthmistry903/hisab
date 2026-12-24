import { useRef, useState } from 'preact/hooks';
import { addAndSay, changeEntry, deleteEntry } from '../data/acts.ts';
import { book } from '../data/store.ts';
import { day } from '../device/clock.ts';
import { Amount } from '../kit/amount.tsx';
import { Act, Disc, Empty, Face, Field, Item, Round, Section, Switch, Top } from '../kit/kit.tsx';
import { Sheet } from '../kit/sheet.tsx';
import { say } from '../kit/toast.tsx';
import {
  type Book,
  clockAt,
  type Entry,
  goalSums,
  type Keyed,
  money,
  msOf,
  nearDay,
  ownOf,
  type Paise,
  type Split,
  settledOn,
  settledWords,
  shortDay,
  splitOf,
  splitUp,
} from '../money/index.ts';
import { back, go } from '../router.tsx';
import { AmountSheet } from './amount-sheet.tsx';
import { AccSheet, CatSheet, Chosen, DaySheet, Line, WhoSheet } from './pick.tsx';
import { SplitSheet, splitWords } from './split.tsx';

type Open = 'split' | 'amount' | 'cat' | 'acc' | 'to' | 'day' | 'who' | 'goal' | null;

export const OneEntry = ({ id }: { id: string }) => {
  const b = book.value;
  const now = b.entries.find((e) => e.key === id);
  // While he leaves after a delete the page keeps what it showed
  const last = useRef(now);
  const leaving = useRef(false);
  const e = now ?? (leaving.current ? last.current : undefined);
  if (!e)
    return (
      <main class="screen">
        <Top title="" home="/entries" />
        <Empty icon="list" title="This entry is not here">
          <p class="body ink-2">It was deleted, or it is not on this phone yet.</p>
          <Act short onClick={() => go('/entries', true)}>
            All entries
          </Act>
        </Empty>
      </main>
    );
  last.current = e;
  return (
    <Page
      b={b}
      e={e}
      onDelete={() => {
        leaving.current = true;
        deleteEntry(e.key);
        back('/entries');
      }}
    />
  );
};

/** Where it came from, in one small line. Nothing for what he typed himself. */
const origin = (b: Book, e: Entry): string | undefined => {
  const bill = e.bill && b.bills.find((x) => x.key === e.bill);
  if (bill) return `${bill.kind === 'in' ? 'Expected' : 'Paid for the bill of'} ${e.due ? shortDay(e.due, day.value) : bill.name}`;
  if (e.from === 'bank') return 'From a message of your bank';
  if (e.from === 'check') return 'Added so your balance fits. Not in the charts';
  return undefined;
};

const Page = ({ b, e, onDelete }: { b: Book; e: Keyed<Entry>; onDelete: () => void }) => {
  const [open, setOpen] = useState<Open>(null);
  const [writing, setWriting] = useState<'name' | 'note' | null>(null);
  const [line, setLine] = useState<'name' | 'note'>('name');
  const input = useRef<HTMLInputElement>(null);
  const change = (part: Partial<Entry>): void => {
    changeEntry(e.key, part);
    setOpen(null);
  };
  const write = (what: 'name' | 'note') => (): void => {
    input.current?.focus({ preventScroll: true });
    setLine(what);
    setWriting(what);
  };
  const close = (): void => setOpen(null);
  const split = splitOf(e);
  const share = (s: Split | undefined): void => {
    const up = s ? splitUp(e.paise, s) : { paise: e.paise };
    if (!up) return;
    const acc = up.paidBy ? undefined : (e.acc ?? b.settings.acc ?? [...b.accs.keys()][0]);
    change({ shares: undefined, paidBy: undefined, ...up, acc } as Partial<Entry>);
  };
  /** Equal parts follow the new amount. Own amounts stay, as long as they are not more than the whole. */
  const amount = (p: Paise): void => {
    const up = split && split.how !== 'they' ? splitUp(p, split) : undefined;
    if (up === undefined) change({ paise: e.paise < 0 ? -p : p });
    else if (up) change({ shares: undefined, ...up } as Partial<Entry>);
    else {
      close();
      say(`Friends owe ${money(e.paise - own)} of it. Change the split first.`);
    }
  };
  const cat = b.cats.get(e.cat ?? '') ?? b.cats.get('other');
  const acc = b.accs.get(e.acc ?? '')?.name;
  const person = e.person ? (b.people.get(e.person)?.name ?? 'Friend') : undefined;
  const goal = b.goals.find((g) => g.key === e.goal);
  const buys = e.type === 'out' || e.type === 'in';
  const own = ownOf(e);
  const under = [
    e.shares
      ? `Your share is ${money(own)}`
      : e.refund
        ? 'A refund'
        : e.type === 'got'
          ? `From ${person}`
          : e.type === 'gave'
            ? `To ${person}`
            : e.type === 'save'
              ? e.paise < 0
                ? 'Taken back'
                : 'Set aside'
              : undefined,
    origin(b, e),
  ].filter(Boolean);
  const again = (): void => {
    const { key: _, day: _d, time: _t, from: _f, bill: _b, due: _u, ref: _r, ...same } = e;
    addAndSay(same, `for ${e.name ?? cat?.name}`);
  };
  const time = clockAt(e.time);
  return (
    <main class="screen">
      <Top title="" home="/entries">
        <Round icon="trash" label="Delete" onClick={onDelete} />
      </Top>
      <div class="one-big">
        {person ? <Face name={person} /> : buys ? <Disc icon={cat?.icon ?? 'dots'} hue={cat?.hue} /> : <Disc icon={e.type === 'move' ? 'move' : (goal?.icon ?? 'save')} />}
        <button type="button" aria-label={`Change the amount, ${money(e.paise)}`} onClick={() => setOpen('amount')}>
          <Amount p={e.paise} size="xl" />
        </button>
        {under.map((t) => (
          <span class="label" key={t}>
            {t}
          </span>
        ))}
      </div>
      <section class="card fields">
        {(e.type === 'gave' || e.type === 'got') && <Field label="Friend" value={person} onClick={() => setOpen('who')} />}
        {e.type === 'save' && <Field label="Goal" value={goal?.name} hint="A goal that is gone" onClick={() => setOpen('goal')} />}
        <Field label="Name" value={e.name} hint="Add a name" onClick={write('name')} />
        {buys && <Field label="Category" value={cat?.name} onClick={() => setOpen('cat')} />}
        {e.type !== 'save' && !e.paidBy && (
          <Field label={e.type === 'move' ? 'From' : e.type === 'in' || e.type === 'got' ? 'Into' : 'Paid from'} value={acc} hint="Choose" onClick={() => setOpen('acc')} />
        )}
        {e.type === 'move' && <Field label="To" value={b.accs.get(e.to ?? '')?.name} hint="Choose" onClick={() => setOpen('to')} />}
        <Field label="When" value={`${nearDay(e.day, day.value)}, ${time}`} onClick={() => setOpen('day')} />
        {e.type === 'out' && e.from !== 'check' && !split && <Field label="Split" hint="With friends" onClick={() => setOpen('split')} />}
        <Field label="Note" value={e.note} hint="Add a note" onClick={write('note')} />
        {e.type === 'out' && !e.bill && e.from !== 'check' && (
          <div class="field">
            <span class="grow two-lines">
              <span class="row">Spread over the month</span>
              <span class="label">For something big</span>
            </span>
            <Switch on={!!e.spread} label="Spread over the month" onChange={(on) => change({ spread: on || undefined } as Partial<Entry>)} />
          </div>
        )}
      </section>
      {split && (
        <>
          <Section title={split.how === 'they' ? splitWords(split) : 'Split'} more="Change" onMore={() => setOpen('split')} />
          <section class="card list">
            {Object.entries(e.shares ?? { [e.paidBy ?? '']: e.paise }).map(([k, p]) => {
              const name = b.people.get(k)?.name ?? 'Friend';
              const settled = settledOn(b, e, k);
              return (
                <Item
                  key={k}
                  lead={<Face name={name} />}
                  title={name}
                  sub={settled ? settledWords(settled, day.value) : e.paidBy ? 'you owe' : 'owes you'}
                  end={<Amount p={p} />}
                  onClick={() => go(`/friends/${k}`)}
                />
              );
            })}
          </section>
        </>
      )}
      {e.from !== 'check' && (
        <div class="one-act">
          <Act kind="soft" icon="repeat" onClick={again}>
            Same again today
          </Act>
        </div>
      )}
      <Line
        on={writing !== null}
        input={input}
        label={line === 'name' ? 'Name' : 'Note'}
        hint={line === 'name' ? 'Shop, person or thing' : 'Anything you want to remember'}
        value={e[line]}
        names={line === 'name'}
        onDone={(text) => {
          if (writing) changeEntry(e.key, { [writing]: text });
          setWriting(null);
        }}
      />
      {open === 'split' && <SplitSheet paise={e.paise} value={split} onDone={share} onClose={close} />}
      {open === 'amount' && <AmountSheet title="How much was it?" start={Math.abs(e.paise)} onDone={amount} onClose={close} />}
      {open === 'cat' && <CatSheet title="What was it for?" kind={e.type === 'in' && !e.refund ? 'in' : 'out'} value={e.cat} onPick={(k) => change({ cat: k })} onClose={close} />}
      {open === 'acc' && (
        <AccSheet
          title="Which account?"
          value={e.acc}
          // From and to can never be the same, so they are turned around
          onPick={(k) => change({ acc: k, ...(k === e.to ? { to: e.acc } : {}) } as Partial<Entry>)}
          onClose={close}
        />
      )}
      {open === 'to' && <AccSheet title="Where to?" value={e.to} onPick={(k) => change({ to: k, ...(k === e.acc ? { acc: e.to } : {}) } as Partial<Entry>)} onClose={close} />}
      {open === 'who' && <WhoSheet title="Which friend?" value={e.person} onPick={(k) => change({ person: k })} onClose={close} />}
      {open === 'goal' && (
        <Sheet title="Which goal?" onClose={close}>
          {b.goals.map((g) => (
            <Item
              key={g.key}
              lead={<Disc icon={g.icon} hue="violet" />}
              title={g.name}
              sub={`${money(goalSums(b).get(g.key) ?? 0)} of ${money(g.paise)}`}
              end={<Chosen on={g.key === e.goal} />}
              onClick={() => change({ goal: g.key })}
            />
          ))}
        </Sheet>
      )}
      {open === 'day' && (
        <DaySheet
          value={e.day}
          clock={time}
          onPick={(d) => change({ day: d, time: msOf(d, time) })}
          onClock={(clock) => changeEntry(e.key, { time: msOf(e.day, clock) })}
          onClose={close}
        />
      )}
    </main>
  );
};
