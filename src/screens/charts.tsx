import { computed, signal } from '@preact/signals';
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { book, settings } from '../data/store.ts';
import { day } from '../device/clock.ts';
import { inside } from '../device/look.ts';
import { Amount } from '../kit/amount.tsx';
import { AsList, columnOf, pathOf, useDraw, useHold } from '../kit/chart.tsx';
import { EntryRow } from '../kit/entry-row.tsx';
import { Icon } from '../kit/icon.tsx';
import { Disc, Top } from '../kit/kit.tsx';
import {
  addDays,
  between,
  byCat,
  byMonth,
  byWeekday,
  type Day,
  dayName,
  daysOf,
  find,
  heat,
  limits,
  longDay,
  money,
  type Paise,
  type Period,
  periodName,
  periodOf,
  running,
  scaleOf,
  shiftPeriod,
  short,
  shortDay,
  smallSpends,
  weekday,
  weekdayName,
  whole,
} from '../money/index.ts';
import { go } from '../router.tsx';
import { showEntries } from '../ui.ts';
import { LimitRow } from './limit-row.tsx';

/** How many of his months he went back. It stays while he looks at entries and comes back. */
const ago = signal(0);
const payday = computed(() => settings.value.payday);
const current = computed(() => periodOf(day.value, payday.value));
const first = computed<Day>(() => book.value.entries.at(-1)?.day ?? day.value);
const month = computed(() => shiftPeriod(current.value, -ago.value, payday.value));
const last = computed(() => shiftPeriod(month.value, -1, payday.value));
/** Before this day the charts have nothing honest to say. */
const FEW = 5;
const ready = computed(() => addDays(first.value, FEW - 1));
const young = computed(() => day.value < ready.value || !book.value.entries.length);
const full = computed(() => month.value.to < day.value);

const run = computed(() => running(book.value, month.value, day.value, payday.value));
const cats = computed(() => byCat(book.value, month.value, day.value, payday.value));
const cells = computed(() => heat(book.value, month.value, day.value));
/** His last six months with this one, or six that end with an older one. */
const months = computed(() => byMonth(book.value, ago.value < 6 ? current.value : month.value, payday.value));
const small = computed(() => smallSpends(book.value, month.value, day.value));

/** 1,238.60 is drawn as 1,239: a chart is for looking, the list has the exact number. */
const round = (p: Paise): Paise => Math.round(p / 100) * 100;
/** January, and January 2026 when it is long ago. */
const named = (p: Period): string => (p.from.slice(0, 4) !== current.value.from.slice(0, 4) && ago.value > 10 ? `${periodName(p)} ${p.from.slice(0, 4)}` : periodName(p));
const catOf = (k: string) => book.value.cats.get(k) ?? { name: 'Other', icon: 'dots', hue: 'grey' as const };
const inMonth = () => ({ from: month.value.from, to: month.value.to, noChecks: true as const });

const Card = ({ title, side, children }: { title: string; side?: ComponentChildren; children: ComponentChildren }) => (
  <section class="card chart-card" aria-label={title} ref={useDraw(title)}>
    <div class="between">
      <h2 class="head">{title}</h2>
      {side}
    </div>
    {children}
  </section>
);
/** Says what will be here, instead of a drawing that pretends to know. */
const Later = ({ what }: { what: string }) => (
  <p class="body ink-2">{book.value.entries.length ? `From ${longDay(ready.value)}: ${what}` : `After ${FEW} days with entries: ${what}`}</p>
);

const Switcher = () => (
  <div class="month">
    <button type="button" aria-label="Month before" disabled={first.value >= month.value.from} onClick={() => ago.value++}>
      <Icon name="back" size={19} />
    </button>
    <span aria-live="polite">{named(month.value)}</span>
    <button type="button" aria-label="Next month" disabled={ago.value === 0} onClick={() => ago.value--}>
      <Icon name="next" size={19} />
    </button>
  </div>
);

const Running = () => {
  const card = useDraw('running');
  const [w, h] = [inside.value, 176];
  const { now, before, ahead } = run.value;
  const has = before.some((p) => p !== 0);
  const most = Math.max(month.value.days, has ? before.length : 0) - 1;
  const lines = has ? [...now, ...before] : now;
  const scale = scaleOf(lines);
  const x = (i: number): number => (i / most) * (w - 8) + 2;
  const y = (p: number): number => h - 26 - ((p - scale.from) / (scale.to - scale.from)) * (h - 44);
  const { at, hold } = useHold((px) => Math.min(most, Math.max(0, Math.round(((px - 2) / (w - 8)) * most))));
  const line = (a: readonly number[]): string => pathOf(a.map((p, i) => [x(i), y(p)] as const));
  const end = now.length - 1;
  const total = now.at(-1) ?? 0;
  const [name, old] = [periodName(month.value), periodName(last.value)];
  const dayAt = (i: number, p: Period): Day => addDays(p.from, i);
  // The first and the last day, and two between them. As dates, when his month does not start on the 1st
  const ticks = [0, 9, 19, month.value.days - 1];
  const tick = (i: number): string =>
    month.value.from.endsWith('-01') || (i !== 0 && i !== month.value.days - 1) ? String(Number(dayAt(i, month.value).slice(8))) : shortDay(dayAt(i, month.value));

  if (young.value)
    return (
      <Card title="Spent, without bills">
        <Later what="how fast you spend, next to the month before." />
      </Card>
    );
  const held = at === null ? undefined : { now: now[at], before: has ? before[at] : undefined };
  const past = held && held.now === undefined;
  // The end of last month is named above its dot, or below when the line of this month is just over it
  const [endOld, endNow] = [y(before.at(-1) ?? 0), y(total)];
  const under = x(before.length - 1) - x(end) < 40 && endNow <= endOld && endOld - endNow < 48;
  return (
    <section class="card chart-card" aria-label="Spent, without bills" ref={card}>
      <div>
        <span class="label">{held ? `By ${longDay(dayAt(at ?? 0, past ? last.value : month.value))}` : 'Spent, without bills'}</span>
        <div class="between">
          <Amount p={round((past ? held?.before : (held?.now ?? total)) ?? 0)} size="num" />
          {held ? (
            !past && held.before !== undefined && <span class="tag">{`${whole(round(held.before))} in ${old}`}</span>
          ) : has ? (
            <span class={`tag ${ahead < 0 ? 'careful' : 'calm'}`}>{Math.abs(ahead) < 100 ? 'The same' : `${whole(Math.abs(ahead))} ${ahead < 0 ? 'more' : 'less'}`}</span>
          ) : null}
        </div>
      </div>
      <svg
        class="chart hold"
        width={w}
        height={h}
        role="img"
        aria-label={`${name}: ${money(round(total))} so far.${has ? ` That is ${whole(Math.abs(ahead))} ${ahead < 0 ? 'more' : 'less'} than on the same day of ${old}.` : ''}`}
        {...hold}
      >
        <rect width={w} height={h} fill="transparent" />
        {scale.lines.map((p) => (
          <g key={p}>
            <line class="grid" x1={0} x2={w} y1={y(p)} y2={y(p)} />
            {p !== 0 && (
              <text x={0} y={y(p) - 6}>
                {short(p)}
              </text>
            )}
          </g>
        ))}
        {has && <path class="old" pathLength={1} d={line(before)} />}
        <path class="wash" d={`${line(now)}L${x(end)} ${y(0)}L${x(0)} ${y(0)}Z`} />
        <path class="now" pathLength={1} d={line(now)} />
        {at !== null && <line class="at" x1={x(at)} x2={x(at)} y1={14} y2={h - 26} />}
        {has && at === null && (
          <>
            <circle class="end-old" cx={x(before.length - 1)} cy={endOld} r={4.5} />
            <text class="halo" x={x(before.length - 1) + 4} y={under ? endOld + 21 : endOld - 11} text-anchor="end">
              {short(before.at(-1) ?? 0)}
            </text>
          </>
        )}
        {at === null && <circle class="end" cx={x(end)} cy={y(total)} r={6} />}
        {held?.before !== undefined && <circle class="end-old" cx={x(at ?? 0)} cy={y(held.before)} r={4.5} />}
        {held?.now !== undefined && <circle class="end" cx={x(at ?? 0)} cy={y(held.now)} r={6} />}
        {ticks.map((i, n) => (
          <text key={i} x={n === 0 ? 0 : n === 3 ? w : x(i)} y={h - 4} text-anchor={n === 0 ? 'start' : n === 3 ? 'end' : 'middle'}>
            {tick(i)}
          </text>
        ))}
      </svg>
      <div class="key">
        <span>
          <i />
          {name}
        </span>
        {has && (
          <span>
            <i class="old" />
            {old}
          </span>
        )}
      </div>
      <AsList
        name="Spent, without bills"
        head={has ? ['Day', name, old] : ['Day', name]}
        rows={Array.from({ length: most + 1 }, (_, i) => {
          const cell = (a: readonly number[]): string => (a[i] === undefined ? '' : money(a[i]));
          return [String(i + 1), cell(now), ...(has ? [cell(before)] : [])] as const;
        })}
      />
    </section>
  );
};

const Where = () => {
  const list = cats.value;
  const some = list.some((c) => c.before > 0);
  const most = Math.max(1, ...list.map((c) => Math.max(c.paise, c.before)));
  if (!list.length)
    return (
      <Card title="Where it went">
        <p class="body ink-2">{book.value.entries.length ? `Nothing spent in ${periodName(month.value)}.` : 'Your first spend will stand here.'}</p>
      </Card>
    );
  // The mark is last month up to the same day, and all of it when this month is over
  const upTo = addDays(last.value.from, Math.min(between(month.value.from, day.value), last.value.days - 1));
  return (
    <Card
      title="Where it went"
      side={
        some && (
          <span class="tiny line">
            <i class="tick" />
            {full.value ? periodName(last.value) : `by ${longDay(upTo)}`}
          </span>
        )
      }
    >
      <div class="rank">
        {list.map((c) => (
          <button type="button" key={c.cat} onClick={() => showEntries({ cats: [c.cat], ...inMonth() })}>
            <Disc icon={catOf(c.cat).icon} hue={catOf(c.cat).hue} small />
            <span class="between">
              <span class="row cut">{catOf(c.cat).name}</span>
              <Amount p={round(c.paise)} />
            </span>
            <span class="bar">
              <i style={{ width: `${(c.paise / most) * 100}%` }} />
              {c.before > 0 && <b style={{ left: `min(${(c.before / most) * 100}%, 100% - 2px)` }} />}
            </span>
          </button>
        ))}
      </div>
      <AsList
        name="Where it went"
        head={['Category', 'Times', periodName(month.value), full.value ? periodName(last.value) : `By ${shortDay(upTo)}`]}
        rows={list.map((c) => [catOf(c.cat).name, c.times, money(c.paise), money(c.before)] as const)}
      />
    </Card>
  );
};

const Limits = () => {
  const card = useDraw('limits');
  const list = limits(book.value, month.value).slice(0, 3);
  if (!list.length) return null;
  return (
    <section class="card chart-card limits-card" aria-label="Limits" ref={card}>
      <h2 class="head">Limits</h2>
      <div>
        {list.map((l) => (
          <LimitRow key={l.cat} l={l} p={month.value} onClick={() => go('/limits')} />
        ))}
      </div>
    </section>
  );
};

const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
/** Four weeks, so every weekday was there at least four times. */
const WEEKS = 28;
const Days = () => {
  const [open, setOpen] = useState<Day | null>(null);
  const until = full.value ? month.value.to : day.value;
  const week = byWeekday(book.value, until);
  const most = week.indexOf(Math.max(...week));
  const sure = between(first.value, until) >= WEEKS && (week[most] ?? 0) > 0;
  const shown = cells.value.find((c) => c.day === open);
  const list = shown ? find(book.value, { from: shown.day, to: shown.day }) : [];
  return (
    <Card title="Day by day" side={sure && <span class="tiny">{weekdayName(most)}s cost most</span>}>
      <div class="heat">
        {WEEK.map((d, i) => (
          <span key={weekdayName(i)} aria-hidden="true">
            {d}
          </span>
        ))}
        {Array.from({ length: weekday(month.value.from) }, (_, i) => (
          <span key={`gap${weekdayName(i)}`} />
        ))}
        {cells.value.map((c) => (
          <button
            type="button"
            key={c.day}
            data-level={c.future || c.level === 0 ? undefined : c.level}
            class={`${c.future ? 'future' : c.day === day.value ? 'today' : ''}${c.day === open ? ' chosen' : ''}`}
            aria-label={`${dayName(c.day, day.value)}${c.future ? '' : `, ${money(c.paise)}`}`}
            aria-pressed={c.future ? undefined : c.day === open}
            aria-disabled={c.future || undefined}
            onClick={() => !c.future && setOpen(c.day === open ? null : c.day)}
          >
            {Number(c.day.slice(8))}
          </button>
        ))}
      </div>
      {shown && (
        <div class="one-day">
          <div class="between">
            <h3 class="row">{dayName(shown.day, day.value)}</h3>
            <Amount p={shown.paise} />
          </div>
          {list.length ? list.map((e) => <EntryRow key={e.key} e={e} />) : <p class="body ink-2">Nothing written down.</p>}
        </div>
      )}
      <AsList
        name="Day by day"
        head={['Day', 'Spent, without bills']}
        rows={cells.value.filter((c) => !c.future).map((c) => [`${weekdayName(weekday(c.day)).slice(0, 3)} ${shortDay(c.day)}`, money(c.paise)] as const)}
      />
    </Card>
  );
};

const Months = () => {
  const card = useDraw('months');
  const [w, h] = [inside.value, 168];
  const list = months.value;
  if (young.value || !list.length)
    return (
      <Card title="Kept each month">
        <Later what="what came in, what went out, and what you kept." />
      </Card>
    );
  const scale = scaleOf(list.flatMap((m) => [m.in, m.out]));
  // Few months stand together on the left instead of far apart
  const slot = w / Math.max(4, list.length);
  const y = (p: number): number => h - 44 - ((p - scale.from) / (scale.to - scale.from)) * (h - 54);
  const over = list.filter((m) => m.period.to < day.value);
  const kept = over.length ? over.reduce((s, m) => s + m.in - m.out, 0) / over.length : (list.at(-1)?.in ?? 0) - (list.at(-1)?.out ?? 0);
  const label = (p: Period): string => (p.from.endsWith('-01') ? periodName(p) : shortDay(p.from)).slice(0, p.from.endsWith('-01') ? 3 : 6);
  return (
    <section class="card chart-card" aria-label="Kept each month" ref={card}>
      <div>
        <h2 class="label">Kept each month</h2>
        <div>
          {/* Whole hundreds, it is an average */}
          <Amount p={over.length ? Math.round(kept / 100_00) * 100_00 : round(kept)} size="num" />
          <span class="label"> {over.length > 1 ? 'on average' : over.length ? `in ${periodName(over[0]?.period ?? current.value)}` : 'so far'}</span>
        </div>
      </div>
      <div class="cols">
        <svg class="chart" width={w} height={h} aria-hidden="true">
          {scale.lines.map((p) => (
            <line key={p} class="grid" x1={0} x2={w} y1={y(p)} y2={y(p)} />
          ))}
          {list.map((m, i) => {
            const x = i * slot + slot / 2;
            const here = m.period.from === month.value.from;
            const left = m.in - m.out;
            return (
              <g key={m.period.from}>
                <path class="col-old" d={columnOf(x - 16, 15, y(0), y(m.in))} />
                <path class="col" d={columnOf(x + 1, 15, y(0), y(m.out))} />
                <text class={here ? 'here' : ''} x={x} y={h - 24} text-anchor="middle">
                  {label(m.period)}
                </text>
                <text class={left < 0 ? 'minus' : 'kept'} x={x} y={h - 5} text-anchor="middle">
                  {short(left)}
                </text>
              </g>
            );
          })}
        </svg>
        <div class="cols-tap">
          {list.map((m) => (
            <button
              type="button"
              key={m.period.from}
              style={{ width: `${slot}px` }}
              aria-label={`${periodName(m.period)}: ${whole(m.in)} came in, ${whole(m.out)} went out. Show this month`}
              onClick={() => {
                ago.value = Math.max(0, list.length - 1 - list.indexOf(m) + (ago.value < 6 ? 0 : ago.value));
                scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          ))}
        </div>
      </div>
      <div class="key">
        <span>
          <i class="old" />
          Came in
        </span>
        <span>
          <i />
          Went out
        </span>
        <span class="right">Below: kept</span>
      </div>
      <AsList
        name="Kept each month"
        head={['Month', 'Came in', 'Went out', 'Kept']}
        rows={list.map((m) => [label(m.period), whole(m.in), whole(m.out), whole(m.in - m.out)] as const)}
      />
    </section>
  );
};

const Small = () => {
  const s = small.value;
  const most = settings.value.small ?? 100_00;
  const title = `Small spends, up to ${money(most)} each`;
  if (young.value || !s.times)
    return (
      <Card title="Small spends">
        {young.value ? <Later what="what little things add up to." /> : <p class="body ink-2">{`Nothing up to ${money(most)} in ${periodName(month.value)}.`}</p>}
      </Card>
    );
  const passed = daysOf(month.value).filter((d) => d <= day.value).length;
  return (
    <section class="card chart-card" aria-label="Small spends">
      <div>
        <h2 class="label">{title}</h2>
        <div class="between">
          <Amount p={round(s.paise)} size="num" />
          <span class="tag">{s.times === 1 ? 'once' : `${s.times} times`}</span>
        </div>
        {passed >= FEW && <p class="label year">At this speed {short(s.year)} in a year.</p>}
      </div>
      <div class="names">
        {s.names.slice(0, 3).map((n) => (
          <button type="button" class="field" key={n.name} onClick={() => showEntries({ text: n.name, most, ...inMonth() })}>
            <span class="row grow cut">{n.name}</span>
            <span class="label times">{n.times} ×</span>
            <Amount p={round(n.paise)} />
          </button>
        ))}
      </div>
    </section>
  );
};

export const Charts = () => (
  <main class="screen with-tabs">
    <Top title="Charts">
      <Switcher />
    </Top>
    <Running />
    <Where />
    <Limits />
    <Days />
    <Months />
    <Small />
  </main>
);
