import { useMemo, useState } from 'preact/hooks';
import { addRegular } from '../data/acts.ts';
import { safe } from '../data/safe.ts';
import { book } from '../data/store.ts';
import { day, time } from '../device/clock.ts';
import { mode } from '../device/local.ts';
import { Amount } from '../kit/amount.tsx';
import { EntryRow } from '../kit/entry-row.tsx';
import { Icon } from '../kit/icon.tsx';
import { Disc, Empty, Item, Pill, Round, Section } from '../kit/kit.tsx';
import { addDays, between, type Due, earnedOf, find, hourAt, inDays, longDay, money, openDues, ownOf, regulars, wantsPlan, weekday, weekdayName, within } from '../money/index.ts';
import { go } from '../router.tsx';
import { showEntries } from '../ui.ts';
import { BillSheet } from './bill-sheet.tsx';
import { BackupCard, CheckCard, InboxCard } from './cards.tsx';
import { SilkCard } from './silk-card.tsx';
import { TryCard } from './try-card.tsx';

/** Up to four things he often buys at this time. They stay in their places while he taps, and are sorted anew every hour. */
const Again = () => {
  const b = book.value;
  const hour = hourAt(time.value);
  const some = b.entries.length > 0;
  const list = useMemo(() => regulars(book.peek(), time.peek(), day.peek()), [hour, day.value, some]);
  if (!list.length) return null;
  return (
    <div class="shelf quick">
      {list.map((r) => {
        const c = b.cats.get(r.cat);
        return (
          <Pill key={r.name + r.paise} onClick={() => addRegular(r, b.settings.acc ?? 'bank')}>
            <Disc icon={c?.icon ?? 'dots'} hue={c?.hue} small />
            {r.name}
            <Amount p={r.paise} />
          </Pill>
        );
      })}
    </div>
  );
};

const PlanCard = () => {
  const s = safe.value;
  if (!wantsPlan(book.value, day.value, s)) return null;
  const got = book.value.entries.filter((e) => within(e.day, s.period) && e.day <= day.value).reduce((sum, e) => sum + earnedOf(e), 0);
  return (
    <button type="button" class="plan-card" data-mood="payday" onClick={() => go('/payday')}>
      <span class="grow">
        <span class="head">New month. Decide once.</span>
        <span class="label">{got > 0 ? `${money(got)} came in` : 'Two minutes, then every day has its number'}</span>
      </span>
      <Icon name="next" />
    </button>
  );
};

/** Red with the word when it is late, orange from two days on. */
export const DueTag = ({ d }: { d: Due }) => {
  const n = between(day.value, d.day);
  return <span class={`tag${n < 0 ? ' over' : n < 3 ? ' careful' : ''}`}>{inDays(n)}</span>;
};
const SOON = 10;
const ComingUp = () => {
  const [open, setOpen] = useState<Due | null>(null);
  const b = book.value;
  const list = openDues(b, day.value, addDays(day.value, SOON)).slice(0, 2);
  const [one] = list;
  const disc = (d: Due) => <Disc icon={b.cats.get(d.bill.cat)?.icon ?? 'bolt'} hue={b.cats.get(d.bill.cat)?.hue} small />;
  return (
    <>
      {one && <Section title="Coming up" more="All bills" to="/bills" />}
      {one && list.length === 1 && (
        <section class="card list">
          <Item lead={disc(one)} title={one.bill.name} sub={<DueTag d={one} />} end={<Amount p={one.bill.paise} />} onClick={() => setOpen(one)} />
        </section>
      )}
      {list.length > 1 && (
        <div class="two">
          {list.map((d) => (
            <button type="button" class="tile" key={d.bill.key + d.day} onClick={() => setOpen(d)}>
              <span class="between">
                {disc(d)}
                <DueTag d={d} />
              </span>
              <span class="tile-words">
                <span class="label cut">{d.bill.name}</span>
                <Amount p={d.bill.paise} />
              </span>
            </button>
          ))}
        </div>
      )}
      {open && <BillSheet due={open} onClose={() => setOpen(null)} />}
    </>
  );
};

/** What he wrote down today, or yesterday, or the very first card. */
const Latest = () => {
  const b = book.value;
  const today = day.value;
  if (!b.entries.length)
    return (
      <section class="card first">
        <Empty icon="plus" title="Add your first spend">
          <p class="body ink-2">Tap + and type the amount.</p>
        </Empty>
      </section>
    );
  const here = find(b, { from: today, to: today });
  const d = here.length ? today : addDays(today, -1);
  const list = here.length ? here : find(b, { from: d, to: d });
  const spent = here.length ? safe.value.spentToday : list.reduce((s, e) => s + ownOf(e), 0);
  return (
    <>
      {!here.length && <p class="body ink-2 nothing">Nothing written down today.</p>}
      {list.length > 0 && (
        <>
          <Section title={here.length ? 'Today' : 'Yesterday'} more={`${money(spent)} spent`} onMore={() => showEntries({ from: d, to: d })} />
          <section class="card list">
            {list.map((e) => (
              <EntryRow key={e.key} e={e} />
            ))}
          </section>
        </>
      )}
    </>
  );
};

export const Today = () => (
  <main class="screen with-tabs">
    <header class="top">
      <div class="hello">
        <span class="label">{weekdayName(weekday(day.value))}</span>
        <h1 class="head">{longDay(day.value)}</h1>
      </div>
      <div class="line">
        {/* A text, even an empty one, means the cursor goes into the search field */}
        <Round icon="search" label="Search" onClick={() => showEntries({ text: '' })} />
        <Round icon="gear" label="Settings" onClick={() => go('/settings')} />
      </div>
    </header>
    <SilkCard onDay={(d) => showEntries({ from: d, to: d })} />
    {__LOCAL__ && mode.value === 'try' && <TryCard />}
    <Again />
    <InboxCard />
    <PlanCard />
    {__LOCAL__ && mode.value === 'own' && <BackupCard />}
    <CheckCard />
    <ComingUp />
    <Latest />
  </main>
);
