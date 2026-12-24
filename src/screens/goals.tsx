import { useRef, useState } from 'preact/hooks';
import { addEntry } from '../data/acts.ts';
import { newKey } from '../data/records.ts';
import { safe } from '../data/safe.ts';
import { book, patch, put, remove, settings } from '../data/store.ts';
import { day, now } from '../device/clock.ts';
import { Amount } from '../kit/amount.tsx';
import { Calendar } from '../kit/calendar.tsx';
import { EntryRow } from '../kit/entry-row.tsx';
import { Act, Disc, Empty, Field, Item, Meter, Round, Section, Top } from '../kit/kit.tsx';
import { Sheet } from '../kit/sheet.tsx';
import { say } from '../kit/toast.tsx';
import { addDays, catFor, type Goal, goalSums, goalWay, type Keyed, longDay, loose, money, perWeek, safeWith, shortDay, whole } from '../money/index.ts';
import { back, go } from '../router.tsx';
import { AmountSheet } from './amount-sheet.tsx';
import { BigAmount } from './form.tsx';
import { GoalCard, goalHue } from './goal-card.tsx';
import { IconSheet, Picture } from './icon-sheet.tsx';
import { Line } from './pick.tsx';

type Part = { [K in keyof Goal]?: Goal[K] | undefined };
const bare = (g: Part): Goal => Object.fromEntries(Object.entries(g).filter(([, v]) => v !== undefined)) as unknown as Goal;

export const Goals = () => {
  const b = book.value;
  const sums = goalSums(b);
  const [open, done] = [b.goals.filter((g) => !g.done), b.goals.filter((g) => g.done)];
  return (
    <main class="screen">
      <Top title="Goals" home="/plan">
        <Round icon="plus" label="New goal" onClick={() => go('/goals/new')} />
      </Top>
      {open.length ? (
        <div class="stack">
          {open.map((g) => (
            <GoalCard key={g.key} g={g} has={sums.get(g.key) ?? 0} />
          ))}
        </div>
      ) : (
        <Empty icon="flag" title="No goal yet">
          <p class="body ink-2">Something you save for. The money stays in the bank, only the daily number stops counting it.</p>
          <Act short onClick={() => go('/goals/new')}>
            Add a goal
          </Act>
        </Empty>
      )}
      {done.length > 0 && (
        <>
          <Section title="Finished" />
          <section class="card list">
            {done.map((g) => (
              <Item key={g.key} lead={<Disc icon={g.icon} />} title={g.name} sub="Finished" end={<Amount p={g.paise} />} onClick={() => go(`/goals/${g.key}`)} />
            ))}
          </section>
        </>
      )}
    </main>
  );
};

/** The fields of a goal, for a new one and an old one. */
const Fields = ({ g, onChange }: { g: Goal; onChange: (part: Part) => void }) => {
  const [ask, setAsk] = useState<'amount' | 'by' | 'icon' | null>(null);
  const [naming, setNaming] = useState(false);
  const name = useRef<HTMLInputElement>(null);
  const done = (): void => setAsk(null);
  const set = (part: Part): void => {
    onChange(part);
    done();
  };
  return (
    <>
      <section class="card fields">
        <Field
          label="Name"
          value={g.name}
          hint="Laptop, trip, phone"
          onClick={() => {
            name.current?.focus({ preventScroll: true });
            setNaming(true);
          }}
        />
        <Field label="Amount" value={g.paise > 0 && money(g.paise)} hint="How much it costs" onClick={() => setAsk('amount')} />
        <Field label="Until" value={g.by && shortDay(g.by, day.value)} hint="No day" onClick={() => setAsk('by')} />
        <Field label="Picture" value={<Picture icon={g.icon} />} onClick={() => setAsk('icon')} />
      </section>
      <Line
        on={naming}
        input={name}
        label="Name of the goal"
        hint="Laptop, trip, phone"
        value={g.name}
        onDone={(text) => {
          setNaming(false);
          if (text) onChange({ name: text });
        }}
      />
      {ask === 'amount' && (
        <AmountSheet title="How much does it cost?" start={g.paise} line={() => g.name || 'All of it'} act="Done" onDone={(paise) => set({ paise })} onClose={done} />
      )}
      {ask === 'icon' && <IconSheet value={g.icon} onPick={(icon) => set({ icon })} onClose={done} />}
      {ask === 'by' && (
        <Sheet title="Until when?" onClose={done}>
          <Calendar value={g.by} today={day.value} min={addDays(day.value, 1)} onPick={(by) => set({ by })} />
          <div class="sheet-acts">
            <Act kind="soft" onClick={() => set({ by: undefined })}>
              No day
            </Act>
          </div>
        </Sheet>
      )}
    </>
  );
};

const NewGoal = () => {
  const [g, setG] = useState<Goal>({ name: '', icon: 'flag', paise: 0, order: Math.max(0, ...book.value.goals.map((x) => x.order)) + 1 });
  const [asking, setAsking] = useState(false);
  const week = g.by ? perWeek(g.paise, day.value, g.by) : 0;
  return (
    <main class="screen with-act">
      <Top title="New goal" home="/goals" />
      <BigAmount
        p={g.paise}
        note={g.paise && week ? `${whole(week)} a week until ${shortDay(g.by ?? day.value, day.value)}` : 'How much does it cost?'}
        onClick={() => setAsking(true)}
      />
      <Fields g={g} onChange={(part) => setG((old) => bare({ ...old, ...part }))} />
      <p class="label after">The money you set aside stays in the bank. Only the daily number stops counting it.</p>
      <div class="act-foot">
        <Act
          disabled={!g.paise || !g.name}
          onClick={() => {
            const key = newKey(now());
            void put('goal', key, g);
            say(`${g.name} added`, () => void remove(['goal', key]));
            back('/goals');
          }}
        >
          {!g.paise ? 'Type the amount first' : !g.name ? 'Give it a name' : 'Add'}
        </Act>
      </div>
      {asking && (
        <AmountSheet
          title="How much does it cost?"
          start={g.paise}
          line={() => g.name || 'All of it'}
          act="Done"
          onDone={(paise) => {
            setG({ ...g, paise });
            setAsking(false);
          }}
          onClose={() => setAsking(false)}
        />
      )}
    </main>
  );
};

/** One sentence about how it goes, never nicer than it is. */
const Way = ({ g, has }: { g: Keyed<Goal>; has: number }) => {
  const today = day.value;
  const missing = g.paise - has;
  if (missing <= 0) return <p class="body">Reached. The money is there.</p>;
  const way = goalWay(book.value, g, today);
  const need = g.by && g.by > today ? `${whole(perWeek(missing, today, g.by))} a week until ${longDay(g.by)}.` : g.by ? `${longDay(g.by)} is over.` : '';
  const speed = way.ready
    ? `At ${whole(way.pace)} a week it is ready on ${longDay(way.ready)}${way.ready.slice(0, 4) === today.slice(0, 4) ? '' : ` ${way.ready.slice(0, 4)}`}.`
    : '';
  return (
    <div class="goal-way">
      <p class="body">{need || `${money(missing)} to go.`}</p>
      {speed && <p class={`label${way.late ? ' careful' : ''}`}>{speed}</p>}
    </div>
  );
};

const OldGoal = ({ g }: { g: Keyed<Goal> }) => {
  const [ask, setAsk] = useState<'aside' | 'back' | 'bought' | null>(null);
  const b = book.value;
  const today = day.value;
  const has = goalSums(b).get(g.key) ?? 0;
  const there = loose(b, today);
  const list = b.entries.filter((e) => e.type === 'save' && e.goal === g.key);
  const close = (): void => setAsk(null);
  const save = (paise: number): void => {
    const key = addEntry({ type: 'save', paise, goal: g.key });
    say(paise > 0 ? `${money(paise)} set aside` : `${money(-paise)} is free again`, () => void remove(['entry', key]));
    close();
  };
  const finish = (paise?: number): void => {
    const key = paise ? addEntry({ type: 'out', paise, name: g.name, cat: catFor(b, g.name) ?? 'shopping', acc: settings.value.acc ?? 'bank', spread: true }) : undefined;
    void patch('goal', g.key, { done: true });
    say(paise ? `${money(paise)} for ${g.name}` : `${g.name} is finished`, () => {
      if (key) void remove(['entry', key]);
      void patch('goal', g.key, { done: undefined } as unknown as Partial<Goal>);
    });
    close();
    back('/goals');
  };
  const reached = has >= g.paise;
  return (
    <main class="screen">
      <Top title={g.name} home="/goals">
        {g.done && <span class="tag">Finished</span>}
      </Top>
      <section class="card goal">
        <div class="between">
          <div>
            <span class="label">Set aside</span>
            <div>
              <Amount p={has} size="num" />
            </div>
          </div>
          <Disc icon={g.icon} hue={goalHue(g)} />
        </div>
        <Meter used={has / g.paise} label={`${money(has)} of ${money(g.paise)}`} />
        <div class="between label">
          <span>{Math.floor((has / g.paise) * 100)}%</span>
          <span>of {money(g.paise)}</span>
        </div>
        {!g.done && <Way g={g} has={has} />}
      </section>
      {!g.done && (
        <div class="stack goal-acts">
          {reached ? <Act onClick={() => setAsk('bought')}>Bought it</Act> : <Act onClick={() => setAsk('aside')}>Set aside</Act>}
          {has > 0 && (
            <Act kind="soft" onClick={() => setAsk('back')}>
              Take back
            </Act>
          )}
        </div>
      )}
      <Fields g={g} onChange={(part) => void patch('goal', g.key, part as Partial<Goal>)} />
      {list.length > 0 && (
        <>
          <Section title="So far" />
          <section class="card list">
            {list.slice(0, 40).map((e) => (
              <EntryRow key={e.key} e={{ ...e, name: `${e.paise > 0 ? '' : 'Back, '}${e.day === today ? 'Today' : longDay(e.day)}` }} />
            ))}
          </section>
        </>
      )}
      <div class="stack last-acts">
        {!list.length ? (
          <Act
            kind="danger"
            onClick={() => {
              const { key, ...data } = g;
              void remove(['goal', key]);
              say(`${g.name} deleted`, () => void put('goal', key, data));
              back('/goals');
            }}
          >
            Delete
          </Act>
        ) : g.done ? (
          <Act kind="soft" onClick={() => void patch('goal', g.key, { done: undefined } as unknown as Partial<Goal>)}>
            Go on saving
          </Act>
        ) : (
          <Act kind="soft" onClick={() => finish()}>
            Stop this goal
          </Act>
        )}
        {!g.done && list.length > 0 && <p class="label">{has > 0 ? `${money(has)} is free again then.` : 'Its past stays.'}</p>}
      </div>
      {ask === 'aside' && (
        <AmountSheet
          title="Set aside"
          act="Set aside"
          most={there}
          hint={g.by && g.by > today && perWeek(g.paise - has, today, g.by) <= there ? ['This week', perWeek(g.paise - has, today, g.by)] : undefined}
          line={(p) => {
            if (p > there) return <span class="careful">There is only {money(there)}</span>;
            const after = safeWith(b, today, { type: 'save', paise: p, goal: g.key, day: today, time: 0, from: 'hand' });
            if (!p) return `${money(there)} is there`;
            return after.now < 0 ? <span class="careful">{`${whole(-after.now)} over for today`}</span> : `Leaves ${whole(after.now)} for today, it was ${whole(safe.value.now)}`;
          }}
          onDone={save}
          onClose={close}
        />
      )}
      {ask === 'back' && (
        <AmountSheet
          title="Take back"
          act="Take back"
          most={has}
          hint={['All of it,', has]}
          line={(p) => (p > has ? <span class="careful">There is only {money(has)}</span> : `${money(has - p)} stays for ${g.name}`)}
          onDone={(p) => save(-p)}
          onClose={close}
        />
      )}
      {ask === 'bought' && (
        <AmountSheet
          title="What did it cost?"
          start={g.paise}
          act="Add it and finish"
          line={() => 'Spread over the month, so today is not hit alone'}
          onDone={(p) => finish(p)}
          onClose={close}
        >
          <Act kind="soft" onClick={() => finish()}>
            I added it already
          </Act>
        </AmountSheet>
      )}
    </main>
  );
};
export const OneGoal = ({ id }: { id: string }) => {
  if (id === 'new') return <NewGoal />;
  const g = book.value.goals.find((x) => x.key === id);
  return g ? (
    <OldGoal g={g} />
  ) : (
    <main class="screen">
      <Top title="" home="/goals" />
      <Empty icon="flag" title="This goal is not here" />
    </main>
  );
};
