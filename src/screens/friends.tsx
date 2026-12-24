import '../styles/friends.css';
import { useRef, useState } from 'preact/hooks';
import { addAndSay, addPerson } from '../data/acts.ts';
import { book, patch } from '../data/store.ts';
import { day } from '../device/clock.ts';
import { giveText } from '../device/text.ts';
import { Amount } from '../kit/amount.tsx';
import { Act, Disc, Empty, Face, Item, Round, Section, Top } from '../kit/kit.tsx';
import { say } from '../kit/toast.tsx';
import { betweenUs, debts, type Entry, historyWith, type Keyed, money, nearDay, type Person, reminder, settledOn } from '../money/index.ts';
import { back, go } from '../router.tsx';
import { AmountSheet } from './amount-sheet.tsx';
import { AccPills, Line } from './pick.tsx';

export const Friends = () => {
  const b = book.value;
  const sums = debts(b);
  const all = [...b.people.values()].filter((p) => !p.hidden || sums.get(p.key));
  const open = all.filter((p) => sums.get(p.key)).toSorted((x, y) => Math.abs(sums.get(y.key) ?? 0) - Math.abs(sums.get(x.key) ?? 0));
  const even = all.filter((p) => !sums.get(p.key));
  const sum = (sign: 1 | -1): number => open.reduce((s, p) => s + Math.max(0, sign * (sums.get(p.key) ?? 0)), 0);
  const [naming, setNaming] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const start = (): void => {
    input.current?.focus({ preventScroll: true });
    setNaming(true);
  };
  const row = (p: Keyed<Person>) => {
    const s = sums.get(p.key) ?? 0;
    return (
      <Item
        key={p.key}
        lead={<Face name={p.name} />}
        title={p.name}
        sub={s > 0 ? 'owes you' : s < 0 ? 'you owe' : undefined}
        end={s ? <Amount p={Math.abs(s)} /> : undefined}
        onClick={() => go(`/friends/${p.key}`)}
      />
    );
  };
  return (
    <main class="screen">
      <Top title="Friends" home="/plan">
        <Round icon="plus" label="New friend" onClick={start} />
      </Top>
      {!all.length && (
        <Empty icon="people" title="Nobody here yet">
          <p class="body ink-2">Split something while you add it, or start with a name.</p>
          <Act short onClick={start}>
            Add a friend
          </Act>
        </Empty>
      )}
      {all.length > 0 && (
        <section class="card two both">
          <div>
            <span class="label">Comes back to you</span>
            <Amount p={sum(1)} size="num" />
          </div>
          <div>
            <span class="label">You owe</span>
            <Amount p={sum(-1)} size="num" />
          </div>
        </section>
      )}
      {open.length > 0 && <section class="card list below">{open.map(row)}</section>}
      {even.length > 0 && (
        <>
          <Section title={open.length ? 'Even' : 'Friends'} />
          <section class="card list">{even.map(row)}</section>
        </>
      )}
      <Line
        on={naming}
        input={input}
        label="Name of your friend"
        hint="Name"
        onDone={(name) => {
          setNaming(false);
          if (name) go(`/friends/${addPerson(name)}`);
        }}
      />
    </main>
  );
};

export const OneFriend = ({ id }: { id: string }) => {
  const b = book.value;
  const p = b.people.get(id);
  const [settling, setSettling] = useState(false);
  const [naming, setNaming] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  if (!p)
    return (
      <main class="screen">
        <Top title="" home="/friends" />
        <Empty icon="people" title="This friend is not here">
          <Act short onClick={() => go('/friends', true)}>
            All friends
          </Act>
        </Empty>
      </main>
    );
  const sum = debts(b).get(id) ?? 0;
  const list = historyWith(b, id);
  const hide = (): void => {
    void patch('person', id, { hidden: true });
    say(`${p.name} hidden`, () => void patch('person', id, { hidden: undefined } as Partial<Person>));
    back('/friends');
  };
  return (
    <main class="screen">
      <Top title="" home="/friends">
        <Round
          icon="note"
          label="Change the name"
          onClick={() => {
            input.current?.focus({ preventScroll: true });
            setNaming(true);
          }}
        />
      </Top>
      <div class="one-big">
        <Face name={p.name} />
        <h1 class="head cut">{p.name}</h1>
        <Amount p={Math.abs(sum)} size="xl" />
        <span class="label">{sum > 0 ? 'owes you' : sum < 0 ? 'you owe' : 'You are even'}</span>
      </div>
      {sum !== 0 && (
        <div class="friend-acts" data-two={sum > 0}>
          <Act onClick={() => setSettling(true)}>Settle</Act>
          {sum > 0 && (
            <Act kind="soft" icon="share" onClick={() => giveText(reminder(b, id))}>
              Remind
            </Act>
          )}
        </div>
      )}
      {list.length > 0 && (
        <section class="card list">
          {list.map((e) => (
            <Move key={e.key} e={e} who={id} />
          ))}
        </section>
      )}
      {sum === 0 && (
        <div class="one-act">
          <Act kind="soft" onClick={hide}>
            Hide {p.name}
          </Act>
        </div>
      )}
      <Line
        on={naming}
        input={input}
        label="Name of your friend"
        hint="Name"
        value={p.name}
        onDone={(name) => {
          setNaming(false);
          if (name) void patch('person', id, { name });
        }}
      />
      {settling && <SettleSheet who={id} name={p.name} sum={sum} onClose={() => setSettling(false)} />}
    </main>
  );
};

/** What one entry changed between the two, not the whole amount. */
const Move = ({ e, who }: { e: Keyed<Entry>; who: string }) => {
  const b = book.value;
  const p = betweenUs(e, who);
  const cat = b.cats.get(e.cat ?? '');
  const settled = e.type === 'out' ? settledOn(b, e, who) : null;
  const title = e.name ?? (e.type === 'got' ? 'Came back' : e.type === 'gave' ? 'You gave' : cat?.name);
  return (
    <Item
      lead={e.type === 'out' ? <Disc icon={cat?.icon ?? 'dots'} hue={cat?.hue} /> : <Disc icon={e.type === 'got' ? 'in' : 'out'} />}
      title={title}
      sub={`${nearDay(e.day, day.value)}${settled ? ' · settled' : ''}`}
      end={<Amount p={p} plus />}
      onClick={() => go(`/entries/${e.key}`)}
    />
  );
};

/** The whole amount is already there. Less leaves the rest open, more turns it around. */
const SettleSheet = ({ who, name, sum, onClose }: { who: string; name: string; sum: number; onClose: () => void }) => {
  const b = book.value;
  const [acc, setAcc] = useState(b.settings.acc ?? [...b.accs.keys()][0]);
  const comes = sum > 0;
  const words = (p: number): string => {
    const rest = Math.abs(sum) - p;
    if (!rest) return 'Then you are even';
    if (rest > 0) return `${money(rest)} stays open`;
    return comes ? `Then you owe ${name} ${money(-rest)}` : `Then ${name} owes you ${money(-rest)}`;
  };
  return (
    <AmountSheet
      title={comes ? `What did ${name} pay back?` : `What do you pay ${name}?`}
      start={Math.abs(sum)}
      line={words}
      above={<AccPills value={acc} onPick={setAcc} />}
      act={(p) => (comes ? `${money(p)} came back` : `Paid ${money(p)}`)}
      onClose={onClose}
      onDone={(paise) => {
        addAndSay({ type: comes ? 'got' : 'gave', paise, person: who, ...(acc ? { acc } : {}) }, `${comes ? 'from' : 'to'} ${name}`);
        onClose();
      }}
    />
  );
};
