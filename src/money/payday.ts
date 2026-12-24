import { goalSums, ownOf } from './balance.ts';
import { type Due, openDues } from './bills.ts';
import { type Period, shiftPeriod, within } from './days.ts';
import { type MonthParts, monthParts } from './month.ts';
import { perWeek, safeToSpend } from './safe.ts';
import type { Book, Day, Entry, Kinds, MonthPlan, Paise, Settings } from './types.ts';

/** What he decides on payday. Everything here can be changed on the screen, nothing is written before he taps the button. */
export interface Choice {
  /** Goal to what goes there in this month of his, all together. */
  aside: Record<string, Paise>;
  keep: Paise;
  live: Paise;
}
/** The entry that payday writes for a goal. It has a name of its own, so doing payday twice changes it and never doubles it. */
export const asideKey = (p: Period, goal: string): string => `payday-${p.from}-${goal}`;

const savedIn = (book: Book, goal: string, p: Period, without?: string): Paise =>
  book.entries.reduce((s, e) => s + (e.type === 'save' && e.goal === goal && e.key !== without && within(e.day, p) ? e.paise : 0), 0);
const hundreds = (p: Paise): Paise => Math.max(0, Math.floor(p / 100_00) * 100_00);
const sum = (o: Record<string, Paise>): Paise => Object.values(o).reduce((s, p) => s + p, 0);

export interface Payday {
  period: Period;
  parts: MonthParts;
  /** Unpaid bills until the next payday. */
  bills: Due[];
  /** Income of the plan that he has not confirmed. */
  open: Due[];
  /** He did this already this month. */
  done: boolean;
  start: Choice;
}
/** What stands on the screen before he changes anything: what he chose already, else the same as last month, else something sensible. */
export const paydayOf = (book: Book, today: Day): Payday => {
  const { period, bills } = safeToSpend(book, today);
  const parts = monthParts(book, period, today);
  const plan = book.plans.get(period.from);
  const last = shiftPeriod(period, -1, book.settings.payday);
  const sums = goalSums(book);
  const goals = book.goals.filter((g) => !g.done);
  // Without a plan, the first months of a goal follow the day he chose for it
  const aside = Object.fromEntries(
    goals.map((g) => {
      const here = savedIn(book, g.key, period);
      if (plan || here > 0) return [g.key, here];
      const missing = Math.max(0, g.paise - (sums.get(g.key) ?? 0));
      const before = savedIn(book, g.key, last);
      const first = g.by && g.by > today && !before ? Math.ceil((perWeek(missing, today, g.by) * period.days) / 7 / 100_00) * 100_00 : 0;
      return [g.key, Math.min(missing, Math.max(0, before || first))];
    }),
  );
  const rest = parts.whole - parts.bills - sum(aside) - (parts.from === 'had' ? (book.settings.keep ?? 0) : 0);
  const usual = book.plans.get(last.from)?.live ?? book.settings.limit;
  return {
    period,
    parts,
    bills,
    open: openDues(book, today, period.to, ['in']).filter((d) => within(d.day, period) || d.day <= today),
    done: !!plan,
    start: { aside, keep: book.settings.keep ?? 0, live: plan?.live ?? (usual === undefined ? hundreds(rest) : Math.min(usual, hundreds(rest))) },
  };
};

export interface Outcome {
  /** What the month has, minus bills, minus what goes to goals. */
  left: Paise;
  /** `left` minus what he wants to live on. Below 0: more than came in. */
  rest: Paise;
  /** What this makes for each day that is left, today included. */
  perDay: Paise;
}
/** What the choice means, while he changes it. */
export const outcomeOf = (book: Book, today: Day, p: Payday, c: Choice): Outcome => {
  const left = p.parts.whole - p.parts.bills - sum(c.aside);
  const after = { ...book, settings: { ...book.settings, keep: c.keep } } as Book;
  const plans = new Map(book.plans).set(p.period.from, { key: p.period.from, got: p.parts.whole, live: c.live, time: 0 });
  const entries = [
    ...asideEntries(book, today, p, c, 0).flatMap(([key, e]) => (e ? [{ ...e, key }] : [])),
    ...book.entries.filter((e) => !e.key.startsWith(`payday-${p.period.from}-`)),
  ];
  const safe = safeToSpend({ ...after, plans, entries }, today);
  // While his money is still on its way, the balance says nothing about the month
  const spent = book.entries.reduce((s, e) => s + (within(e.day, p.period) && !e.bill && e.from !== 'check' ? ownOf(e) : 0), 0);
  const plain = Math.max(0, Math.floor((c.live - spent) / safe.daysLeft / 100) * 100);
  return { left, rest: left - c.live, perDay: p.open.length ? plain : safe.today };
};

/** The save entries of this payday. Amounts he set aside by hand in this month stay, only the difference is written. */
const asideEntries = (book: Book, today: Day, p: Payday, c: Choice, now: number): [key: string, entry: Entry | null][] =>
  Object.entries(c.aside).map(([goal, want]) => {
    const key = asideKey(p.period, goal);
    const old = book.entries.find((e) => e.key === key);
    const paise = want - savedIn(book, goal, p.period, key);
    return [key, paise ? { type: 'save', paise, goal, day: old?.day ?? today, time: old?.time ?? now, from: 'hand' } : null];
  });

export type Write = { kind: 'plan'; key: string; data: MonthPlan } | { kind: 'settings'; key: 'me'; data: Settings } | { kind: 'entry'; key: string; data: Entry | null };
/** Everything the button writes. `null` takes an entry away again. */
export const writesOf = (book: Book, today: Day, p: Payday, c: Choice, now: number): Write[] => [
  { kind: 'plan', key: p.period.from, data: { got: p.parts.whole, live: c.live, time: now } },
  ...((book.settings.keep ?? 0) === c.keep ? [] : [{ kind: 'settings' as const, key: 'me' as const, data: { ...book.settings, keep: c.keep } satisfies Kinds['settings'] }]),
  ...asideEntries(book, today, p, c, now)
    .filter(([key, e]) => e || book.entries.some((x) => x.key === key))
    .map(([key, data]) => ({ kind: 'entry' as const, key, data })),
];
