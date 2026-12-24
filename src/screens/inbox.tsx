import '../styles/inbox.css';
import { useMemo, useState } from 'preact/hooks';
import { dropInbox, joinInbox, takeInbox } from '../data/acts.ts';
import { book } from '../data/store.ts';
import { day } from '../device/clock.ts';
import { Amount } from '../kit/amount.tsx';
import { Disc, Item, Pill } from '../kit/kit.tsx';
import { Sheet } from '../kit/sheet.tsx';
import {
  accFor,
  addDays,
  type Book,
  catFor,
  clockAt,
  type Due,
  type Entry,
  fitsBill,
  friendFor,
  type Inbox,
  type Keyed,
  money,
  nearDay,
  openDues,
  rankCats,
  type Split,
  splitUp,
  twin,
} from '../money/index.ts';
import { AccPills, Place, ToSheet, WhoSheet } from './pick.tsx';
import { SplitSheet, splitWords } from './split.tsx';

type Take = Partial<Entry>;
/** The next one takes the place of the last one at once. A second tap of the same finger must not answer it too. */
let tapped = Number.NEGATIVE_INFINITY;
const once = (work: () => void) => (): void => {
  const t = performance.now();
  if (t - tapped < 450) return;
  tapped = t;
  work();
};
const named = (x: Inbox): string => x.who ?? (x.cash ? 'Cash machine' : x.dir === 'in' ? 'Money came in' : 'Payment');

/** What it most likely is, the best guess first. Each one is the word on the pill and what is saved. */
const guesses = (b: Book, x: Keyed<Inbox>, now: number): { word: string; icon: string; take: Take }[] => {
  const acc = accFor(b, x);
  const at = acc ? { acc } : {};
  const list: { word: string; icon: string; take: Take }[] = [];
  const cash = [...b.accs.values()].find((a) => a.type === 'cash' && !a.hidden);
  if (x.cash && cash) list.push({ word: `Moved to ${cash.name}`, icon: 'move', take: { type: 'move', to: cash.key, name: 'Cash machine', ...at } });
  const friend = friendFor(b, x);
  const person = friend && {
    word: `${x.dir === 'in' ? 'From' : 'To'} ${b.people.get(friend)?.name}`,
    icon: 'person',
    take: { type: x.dir === 'in' ? ('got' as const) : ('gave' as const), person: friend, ...at },
  };
  if (person) list.push(person);
  const bill = (d: Due): void =>
    void list.push({
      word: x.dir === 'in' ? d.bill.name : `This is ${d.bill.name}`,
      icon: 'repeat',
      take: { ...at, cat: d.bill.cat, bill: d.bill.key, due: d.day, name: d.bill.name },
    });
  if (x.dir === 'in') {
    const due = openDues(b, day.value, addDays(day.value, 7), ['in']).find((d) => Math.abs(d.bill.paise - x.paise) <= d.bill.paise * 0.25);
    if (due) bill(due);
    for (const c of b.cats.values()) if (c.for === 'in' && !c.hidden && c.key !== due?.bill.cat) list.push({ word: c.name, icon: c.icon, take: { ...at, cat: c.key } });
    return list;
  }
  const known = x.who ? catFor(b, x.who) : undefined;
  const due = fitsBill(b, day.value, x.paise, known);
  if (due) bill(due);
  const cats = rankCats(b, now, day.value, x.paise);
  for (const k of [...(known ? [known] : []), ...cats.filter((c) => c !== known)].slice(0, 5)) {
    const c = b.cats.get(k);
    if (c) list.push({ word: c.name, icon: c.icon, take: { ...at, cat: k } });
  }
  return list;
};

/** One payment that waits, with one tap for what it was. */
export const Waiting = ({ x, more, onMore }: { x: Keyed<Inbox>; more?: number; onMore?: () => void }) => {
  const b = book.value;
  const [open, setOpen] = useState(false);
  const [other, setOther] = useState(false);
  // The order stays while he looks at it
  const list = useMemo(() => guesses(book.peek(), x, x.time), [x.key]);
  const old = other ? undefined : twin(b, x);
  const asks = old
    ? `You added it at ${clockAt(old.time)}. The same?`
    : x.cash
      ? 'Taken out. Where is it now?'
      : x.dir === 'in'
        ? 'Came in. What is it?'
        : 'Bank message. For what?';
  return (
    <>
      <section class="card ask waits">
        <Item
          lead={<Disc icon={x.cash ? 'cash' : 'message'} />}
          title={named(x)}
          sub={asks}
          end={<span class={x.dir === 'in' ? 'in' : ''}>{<Amount p={x.paise} plus={x.dir === 'in'} />}</span>}
        />
        <div class="shelf in-ask">
          {old ? (
            <>
              <Pill inCard icon="check" onClick={once(() => joinInbox(x, old))}>
                Yes, the same
              </Pill>
              <Pill inCard onClick={() => setOther(true)}>
                No, another one
              </Pill>
            </>
          ) : (
            <>
              {list.map((g) => (
                <Pill key={g.word} inCard icon={g.icon} onClick={once(() => takeInbox(x, g.take))}>
                  {g.word}
                </Pill>
              ))}
              <Pill inCard icon="more" onClick={() => setOpen(true)}>
                Other
              </Pill>
            </>
          )}
        </div>
        {!!more && (
          <button type="button" class="more-waiting" onClick={onMore}>
            {more} more waiting
          </button>
        )}
      </section>
      {open && <InboxSheet x={x} onClose={() => setOpen(false)} />}
    </>
  );
};

/** Everything else it can be: another account, shared, a bill, moved, a friend, already there, or not his. */
export const InboxSheet = ({ x, onClose }: { x: Keyed<Inbox>; onClose: () => void }) => {
  const b = book.value;
  const [acc, setAcc] = useState(() => accFor(b, x));
  const [split, setSplit] = useState<Split>();
  const [open, setOpen] = useState<'split' | 'to' | 'who' | null>(null);
  const spent = x.dir === 'out';
  const up = split ? splitUp(x.paise, split) : undefined;
  const take = (t: Take): void => {
    takeInbox(x, { ...(acc && !up?.paidBy ? { acc } : {}), ...t });
    onClose();
  };
  const cats = [...b.cats.values()].filter((c) => c.for === x.dir && !c.hidden);
  const dues = openDues(b, day.value, addDays(day.value, 10), spent ? ['bill', 'sub'] : ['in']).slice(0, 3);
  if (open === 'split')
    return (
      <SplitSheet
        paise={x.paise}
        value={split}
        onDone={(s) => {
          setSplit(s);
          setOpen(null);
        }}
        onClose={() => setOpen(null)}
      />
    );
  if (open === 'to')
    return (
      <ToSheet
        from={acc}
        // Money for a goal stays in the account, so the bank never tells about it
        noGoals
        onClose={() => setOpen(null)}
        onPick={(to) => {
          const [kind, key = ''] = to.split(':');
          if (kind === 'acc') take({ type: 'move', to: key });
          else take({ type: 'gave', person: key });
        }}
      />
    );
  if (open === 'who') return <WhoSheet title="From whom?" onPick={(person) => take({ type: 'got', person })} onClose={() => setOpen(null)} />;
  return (
    <Sheet title={`${named(x)}, ${money(x.paise)}`} onClose={onClose}>
      <p class="label in-when">{`${nearDay(x.day, day.value)}${x.last4 ? `, account ending ${x.last4}` : ''}`}</p>
      {x.text && <p class="in-text">{x.text}</p>}
      <AccPills value={acc} onPick={setAcc} />
      <div class="where">
        {cats.map((c) => (
          <Place key={c.key} cat={c} onClick={() => take({ cat: c.key, ...up })} />
        ))}
      </div>
      <div class="choices">
        {spent && (
          <Item
            lead={<Disc icon="people" />}
            title={split ? splitWords(split) : 'Split it with friends'}
            sub={split ? 'Now tap what it was for' : undefined}
            onClick={() => setOpen('split')}
          />
        )}
        {dues.map((d) => (
          <Item
            key={d.bill.key + d.day}
            lead={<Disc icon="repeat" />}
            title={`This is ${d.bill.name}`}
            sub={`${nearDay(d.day, day.value)}, ${money(d.bill.paise)}`}
            onClick={() => take({ cat: d.bill.cat, bill: d.bill.key, due: d.day, name: d.bill.name })}
          />
        ))}
        {spent ? (
          <Item lead={<Disc icon="move" />} title="Moved, or given to a friend" onClick={() => setOpen('to')} />
        ) : (
          <Item lead={<Disc icon="people" />} title="From a friend" onClick={() => setOpen('who')} />
        )}
        <Item
          lead={<Disc icon="check" />}
          title="I added it already"
          onClick={() => {
            dropInbox(x);
            onClose();
          }}
        />
        <Item
          lead={<Disc icon="x" />}
          title="Not mine"
          onClick={() => {
            dropInbox(x);
            onClose();
          }}
        />
      </div>
    </Sheet>
  );
};
