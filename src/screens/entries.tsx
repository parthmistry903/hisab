import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { book } from '../data/store.ts';
import { day } from '../device/clock.ts';
import { giveFile } from '../device/share.ts';
import { EntryRow } from '../kit/entry-row.tsx';
import { Icon } from '../kit/icon.tsx';
import { Act, Empty, Pill, Round, Top } from '../kit/kit.tsx';
import { Sheet } from '../kit/sheet.tsx';
import {
  type Ask,
  type AskKind,
  askWords,
  type Day,
  dayName,
  type Entry,
  find,
  foundWords,
  isFiltered,
  type Keyed,
  money,
  monthName,
  ownOf,
  type Period,
  periodName,
  periodOf,
  shiftPeriod,
  toCsv,
} from '../money/index.ts';
import { path } from '../router.tsx';
import { asked, openAdd, sent } from '../ui.ts';

const KINDS: readonly (readonly [AskKind | undefined, string])[] = [
  [undefined, 'All'],
  ['spent', 'Spent'],
  ['got', 'Got'],
  ['bills', 'Bills'],
  ['friends', 'Friends'],
  ['moved', 'Moved'],
];
/** So many days at once, and as many more when he reaches the end. */
const DAYS = 60;
/** Where he was when he opened an entry. Coming back looks the same. */
const left = { y: 0, days: DAYS };

interface DayList {
  day: Day;
  list: Keyed<Entry>[];
}
const byDay = (entries: readonly Keyed<Entry>[], most: number): { days: DayList[]; more: boolean } => {
  const days: DayList[] = [];
  for (const e of entries) {
    const last = days.at(-1);
    if (last?.day === e.day) last.list.push(e);
    else if (days.length === most) return { days, more: true };
    else days.push({ day: e.day, list: [e] });
  }
  return { days, more: false };
};

export const Entries = () => {
  const b = book.value;
  const ask = asked.value;
  const [most, setMost] = useState(left.days);
  const [filtering, setFiltering] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const found = useMemo(() => find(b, ask), [b, ask]);
  const { days, more } = useMemo(() => byDay(found, most), [found, most]);
  left.days = most;

  const change = (part: Partial<Ask>): void => {
    asked.value = { ...ask, ...part };
    setMost(DAYS);
  };
  /** Takes the filter off, but not what he typed himself and not the pill. What another screen asked for goes away as a whole. */
  const clear = (): void => {
    const { text, kind } = sent.value ? {} : ask;
    asked.value = { ...(text ? { text } : {}), ...(kind ? { kind } : {}) };
    sent.value = false;
    setMost(DAYS);
  };

  useLayoutEffect(() => {
    // From the search button of Today: an empty text means that he wants to type
    if (asked.peek().text === '') input.current?.focus({ preventScroll: true });
    else if (left.y) scrollTo(0, left.y);
    const scrolled = (): void => {
      left.y = scrollY;
    };
    addEventListener('scroll', scrolled, { passive: true });
    return () => {
      removeEventListener('scroll', scrolled);
      if (path.peek().startsWith('/entries')) return;
      Object.assign(left, { y: 0, days: DAYS });
      asked.value = {};
      sent.value = false;
    };
  }, []);
  useEffect(() => {
    if (!more || !end.current) return;
    const watch = new IntersectionObserver(([e]) => e?.isIntersecting && setMost((n) => n + DAYS), { rootMargin: '900px' });
    watch.observe(end.current);
    return () => watch.disconnect();
  }, [more, most]);

  const filtered = isFiltered(ask);
  const searching = !!ask.text?.trim();
  return (
    <main class="screen with-tabs">
      <Top title="Entries" {...(sent.value ? { home: '/' } : {})}>
        <Round icon="filter" label={filtered ? 'Filter, something is chosen' : 'Filter'} dot={filtered} onClick={() => setFiltering(true)} />
      </Top>
      <label class="find">
        <Icon name="search" size={19} />
        <input
          ref={input}
          placeholder="Name, note or amount"
          aria-label="Search"
          autocomplete="off"
          autocorrect="off"
          enterkeyhint="search"
          value={ask.text ?? ''}
          onInput={(e) => change({ text: e.currentTarget.value })}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
        {searching && (
          <button type="button" class="clear" aria-label="Clear the search" onClick={() => change({ text: undefined } as Partial<Ask>)}>
            <Icon name="x" size={18} />
          </button>
        )}
      </label>
      <div class="shelf">
        {filtered && (
          <Pill on end="x" onClick={clear}>
            <span class="sr">Take off the filter: </span>
            {askWords(b, ask, day.value)}
          </Pill>
        )}
        {KINDS.map(([k, name]) => (
          <Pill key={name} on={ask.kind === k && !(filtered && !k)} onClick={() => change({ kind: k } as Partial<Ask>)}>
            {name}
          </Pill>
        ))}
      </div>
      {(searching || filtered || ask.kind) && found.length > 0 && (
        <div class="found">
          <span class="label" role="status">
            {foundWords(found)}
          </span>
          <button type="button" class="more" onClick={() => giveFile(new File([toCsv(b, found)], `hisab-${day.value}.csv`, { type: 'text/csv' }))}>
            Share as CSV
          </button>
        </div>
      )}
      {days.map((d) => {
        const own = d.list.reduce((s, e) => s + ownOf(e), 0);
        return (
          <section key={d.day}>
            <div class="day-head">
              <h2 class="row">{dayName(d.day, day.value) + (d.day.slice(0, 4) === day.value.slice(0, 4) ? '' : ` ${d.day.slice(0, 4)}`)}</h2>
              {own !== 0 && <span class="sum">{money(own)}</span>}
            </div>
            <div class="card list">
              {d.list.map((e) => (
                <EntryRow key={e.key} e={e} />
              ))}
            </div>
          </section>
        );
      })}
      {more && <div ref={end} class="end" />}
      {!found.length &&
        (b.entries.length ? (
          <Empty icon="search" title={searching ? 'Nothing with that name' : 'Nothing here'}>
            <Act
              short
              onClick={() => {
                asked.value = {};
                sent.value = false;
              }}
            >
              Show all entries
            </Act>
          </Empty>
        ) : (
          <Empty icon="list" title="Nothing written down yet">
            <Act short onClick={() => openAdd()}>
              Add the first spend
            </Act>
          </Empty>
        ))}
      {filtering && (
        <FilterSheet
          ask={ask}
          count={found.length}
          onChange={change}
          onClear={() => {
            clear();
            setFiltering(false);
          }}
          onClose={() => setFiltering(false)}
        />
      )}
    </main>
  );
};

/** His months, the newest first, back to his first entry. */
const months = (first: Day, today: Day, payday: number): Period[] => {
  const list: Period[] = [];
  for (let p = periodOf(today, payday); p.to >= first && list.length < 36; p = shiftPeriod(p, -1, payday)) list.push(p);
  return list;
};
const FilterSheet = ({ ask, count, onChange, onClear, onClose }: { ask: Ask; count: number; onChange: (part: Partial<Ask>) => void; onClear: () => void; onClose: () => void }) => {
  const b = book.value;
  const turn = (list: readonly string[] | undefined, key: string): readonly string[] => (list?.includes(key) ? list.filter((k) => k !== key) : [...(list ?? []), key]);
  const used = new Set(b.entries.map((e) => e.cat));
  return (
    <Sheet title="Filter" onClose={onClose}>
      <p class="label group">Categories</p>
      <div class="wrap">
        {[...b.cats.values()]
          .filter((c) => !c.hidden || used.has(c.key))
          .toSorted((x, y) => y.for.localeCompare(x.for))
          .map((c) => (
            <Pill key={c.key} inCard icon={c.icon} on={!!ask.cats?.includes(c.key)} onClick={() => onChange({ cats: turn(ask.cats, c.key) })}>
              {c.name}
            </Pill>
          ))}
      </div>
      <p class="label group">Accounts</p>
      <div class="wrap">
        {[...b.accs.values()].map((a) => (
          <Pill key={a.key} inCard icon={a.type} on={!!ask.accs?.includes(a.key)} onClick={() => onChange({ accs: turn(ask.accs, a.key) })}>
            {a.name}
          </Pill>
        ))}
      </div>
      <p class="label group">Month</p>
      <div class="shelf months">
        {months(b.entries.at(-1)?.day ?? day.value, day.value, b.settings.payday).map((p) => {
          const on = ask.from === p.from && ask.to === p.to;
          return (
            <Pill key={p.from} inCard on={on} onClick={() => onChange((on ? { from: undefined, to: undefined } : { from: p.from, to: p.to }) as Partial<Ask>)}>
              {p.from.endsWith('-01') ? monthName(p.from, day.value) : periodName(p)}
            </Pill>
          );
        })}
      </div>
      <div class="sheet-acts">
        <Act onClick={onClose}>{count === 1 ? 'Show 1 entry' : `Show ${count} entries`}</Act>
        {isFiltered(ask) && (
          <Act kind="soft" onClick={onClear}>
            Clear
          </Act>
        )}
      </div>
    </Sheet>
  );
};
