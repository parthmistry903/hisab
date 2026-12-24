import { earnedOf, ownOf } from './balance.ts';
import { addDays, between, daysOf, type Period, shiftPeriod, weekday, within } from './days.ts';
import { plain } from './habits.ts';
import type { Book, Day, Entry, Keyed, Paise } from './types.ts';

/** Everything the charts draw. Bills are in all of them, unless a chart says something else. */
const spent = (list: readonly Entry[]): Paise => list.reduce((s, e) => s + ownOf(e), 0);
export const spentIn = (book: Book, p: Period): Paise => spent(book.entries.filter((e) => within(e.day, p) && e.from !== 'check'));

/** Chart 1. The sum day by day. This month stops today, last month goes to its end. Bills are left out: rent on day 1 would hide the rest. */
export const running = (book: Book, p: Period, today: Day, payday: number): { now: Paise[]; before: Paise[]; ahead: Paise } => {
  const sums = (q: Period, end: Day): Paise[] => {
    const byDay = new Map<Day, Paise>();
    for (const e of book.entries) if (within(e.day, q) && !e.bill && e.from !== 'check') byDay.set(e.day, (byDay.get(e.day) ?? 0) + ownOf(e));
    let sum = 0;
    return daysOf(q)
      .filter((d) => d <= end)
      .map((d) => {
        sum += byDay.get(d) ?? 0;
        return sum;
      });
  };
  const now = sums(p, today);
  const last = shiftPeriod(p, -1, payday);
  const before = sums(last, last.to);
  const same = before[Math.min(now.length, before.length) - 1] ?? 0;
  /** Above 0: less spent than on the same day last month. */
  return { now, before, ahead: same - (now.at(-1) ?? 0) };
};

export interface CatSum {
  cat: string;
  paise: Paise;
  /** The same number of days of his last month. */
  before: Paise;
  times: number;
}
/** Chart 2. Biggest first. */
export const byCat = (book: Book, p: Period, today: Day, payday: number): CatSum[] => {
  const last = shiftPeriod(p, -1, payday);
  const day = Math.min(between(p.from, today < p.to ? today : p.to), last.days - 1);
  const upTo = today >= p.to ? last.to : addDays(last.from, day);
  const sums = new Map<string, CatSum>();
  for (const e of book.entries) {
    if (!ownOf(e) || e.from === 'check') continue;
    const cat = e.cat && book.cats.has(e.cat) ? e.cat : 'other';
    const s = sums.get(cat) ?? { cat, paise: 0, before: 0, times: 0 };
    if (within(e.day, p)) {
      s.paise += ownOf(e);
      s.times++;
    } else if (within(e.day, last) && e.day <= upTo) s.before += ownOf(e);
    else continue;
    sums.set(cat, s);
  }
  return [...sums.values()].filter((s) => s.paise > 0).toSorted((a, b) => b.paise - a.paise);
};

/** Chart 4. Every day with its sum without bills, and a level from 0 (nothing) to 4 (among his most expensive days). */
export const heat = (book: Book, p: Period, today: Day): { day: Day; paise: Paise; level: 0 | 1 | 2 | 3 | 4; future: boolean }[] => {
  const byDay = new Map<Day, Paise>();
  const from = addDays(p.from, -90);
  for (const e of book.entries) if (e.day >= from && e.day <= p.to && !e.bill && e.from !== 'check' && ownOf(e)) byDay.set(e.day, (byDay.get(e.day) ?? 0) + ownOf(e));
  const sorted = [...byDay.values()].filter((x) => x > 0).toSorted((a, b) => a - b);
  const cut = [0.35, 0.65, 0.88].map((q) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] ?? 0);
  return daysOf(p).map((day) => {
    const paise = byDay.get(day) ?? 0;
    const level = paise <= 0 ? 0 : paise < (cut[0] ?? 0) ? 1 : paise < (cut[1] ?? 0) ? 2 : paise < (cut[2] ?? 0) ? 3 : 4;
    return { day, paise, level, future: day > today };
  });
};
/** Average of each weekday over the last eight weeks, Monday first, without bills and big spread things. */
export const byWeekday = (book: Book, today: Day): Paise[] => {
  const sum = [0, 0, 0, 0, 0, 0, 0];
  const from = addDays(today, -55);
  for (const e of book.entries) if (e.day >= from && e.day <= today && !e.bill && !e.spread && e.from !== 'check') sum[weekday(e.day)] = (sum[weekday(e.day)] ?? 0) + ownOf(e);
  return sum.map((x) => Math.round(x / 8));
};

export interface MonthSum {
  period: Period;
  in: Paise;
  out: Paise;
}
/** Chart 5. His last months, oldest first, the running one last. Months before his first entry are left out. */
export const byMonth = (book: Book, p: Period, payday: number, most = 6): MonthSum[] => {
  const first = book.entries.at(-1)?.day ?? p.from;
  return Array.from({ length: most }, (_, i) => shiftPeriod(p, i - most + 1, payday))
    .filter((q) => q.to >= first)
    .map((period) => {
      const list = book.entries.filter((e) => within(e.day, period) && e.from !== 'check');
      return { period, in: list.reduce((s, e) => s + earnedOf(e), 0), out: spent(list) };
    });
};

export interface Small {
  name: string;
  times: number;
  paise: Paise;
}
/** Small spends that nobody notices, added up. Up to ₹100 unless he set something else. A running month counts only its days until `today` for the year. */
export const smallSpends = (book: Book, p: Period, today: Day = p.to): { times: number; paise: Paise; names: Small[]; year: Paise } => {
  const most = book.settings.small ?? 100_00;
  const list = book.entries.filter((e): e is Keyed<Entry> => within(e.day, p) && ownOf(e) > 0 && ownOf(e) <= most && !e.bill && e.from !== 'check');
  const by = new Map<string, Small>();
  for (const e of list) {
    const name = e.name ?? book.cats.get(e.cat ?? '')?.name ?? 'Other';
    const s = by.get(plain(name)) ?? { name, times: 0, paise: 0 };
    s.times++;
    s.paise += ownOf(e);
    by.set(plain(name), s);
  }
  const paise = spent(list);
  const passed = between(p.from, today < p.to ? today : p.to) + 1;
  return { times: list.length, paise, names: [...by.values()].toSorted((a, b) => b.paise - a.paise), year: Math.round((paise / passed) * 365) };
};

/** Names with the most money in one of his months. */
export const topNames = (book: Book, p: Period, most = 5): Small[] => {
  const by = new Map<string, Small>();
  for (const e of book.entries) {
    if (!within(e.day, p) || !e.name || ownOf(e) <= 0 || e.bill) continue;
    const s = by.get(plain(e.name)) ?? { name: e.name, times: 0, paise: 0 };
    s.times++;
    s.paise += ownOf(e);
    by.set(plain(e.name), s);
  }
  return [...by.values()].toSorted((a, b) => b.paise - a.paise).slice(0, most);
};
