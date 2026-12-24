import { balances, earnedOf, goalSums, ownOf } from './balance.ts';
import { type Due, openDues, sumOf } from './bills.ts';
import { addDays, between, type Period, periodOf, within } from './days.ts';
import type { Book, Day, Entry, Paise } from './types.ts';

/** Spending that the daily number is about: not a bill, not a big thing that is spread, not a repair of the balance. */
export const isDaily = (e: Entry): boolean => ownOf(e) !== 0 && !e.bill && !e.spread && e.from !== 'check';

export type Mood = 'calm' | 'careful' | 'over';
export interface Safe {
  period: Period;
  /** With today. */
  daysLeft: number;
  /** What he can still spend until the end of his month, after today's spending. */
  free: Paise;
  /** What the day started with. */
  today: Paise;
  /** What is left of it. Below 0 when he is over for today. */
  now: Paise;
  spentToday: Paise;
  /** What each day after today would have if he spends nothing more today. */
  tomorrow: Paise;
  /** Money that would be there for every day if it was spread evenly over the whole month. */
  even: Paise;
  /** Bills until the end of his month that are not paid. */
  bills: Due[];
  billsSum: Paise;
  saved: Paise;
  mood: Mood;
  /** `limit` when his own limit is lower than what he has. */
  by: 'balance' | 'limit';
}

/**
 * The heart of the app. Money in his accounts, minus bills that come, minus what is set aside, divided by the days left.
 * The number of the day is fixed in the morning and goes down with every spend. So spending ₹50 lowers it by ₹50.
 */
export const safeToSpend = (book: Book, today: Day): Safe => {
  const period = periodOf(today, book.settings.payday);
  const daysLeft = between(today, period.to) + 1;
  const have = [...balances(book, today)].reduce((s, [k, p]) => s + (book.accs.get(k)?.type === 'save' ? 0 : p), 0);
  const running = new Set(book.goals.filter((g) => !g.done).map((g) => g.key));
  const saved = [...goalSums(book)].reduce((s, [k, p]) => s + (running.has(k) ? p : 0), 0);
  const bills = openDues(book, today, period.to);
  const billsSum = sumOf(bills);

  const here = book.entries.filter((e) => within(e.day, period) && e.day <= today);
  const spent = here.filter((e) => !e.bill && e.from !== 'check').reduce((s, e) => s + ownOf(e), 0);
  const spentToday = here.filter((e) => e.day === today && isDaily(e)).reduce((s, e) => s + ownOf(e), 0);

  const byBalance = have - saved - billsSum - (book.settings.keep ?? 0);
  const limit = book.plans.get(period.from)?.live ?? book.settings.limit;
  const byLimit = limit === undefined ? Number.POSITIVE_INFINITY : limit - spent;
  const free = Math.min(byBalance, byLimit);

  const start = Math.floor(Math.max(0, free + spentToday) / daysLeft / 100) * 100;
  const tomorrow = daysLeft > 1 ? Math.floor(Math.max(0, free) / (daysLeft - 1) / 100) * 100 : 0;
  const even = Math.floor(Math.max(0, free + spent) / period.days / 100) * 100;
  const ratio = even > 0 ? (daysLeft > 1 ? tomorrow : Math.max(0, free)) / even : 0;
  return {
    period,
    daysLeft,
    free,
    today: start,
    now: start - spentToday,
    spentToday,
    tomorrow,
    even,
    bills,
    billsSum,
    saved,
    mood: free <= 0 || ratio < 0.4 ? 'over' : ratio < 0.8 ? 'careful' : 'calm',
    by: byLimit < byBalance ? 'limit' : 'balance',
  };
};

/** The same, as if this entry was already there. For the sentence below an amount that he is typing. */
export const safeWith = (book: Book, today: Day, e: Entry): Safe => safeToSpend({ ...book, entries: [{ ...e, key: '' }, ...book.entries] }, today);
/** More than three even days: something he may want to spread over the days that are left. */
export const isBig = (paise: Paise, safe: Safe): boolean => paise > (safe.even > 0 ? 3 * safe.even : 500_00);

/** The day his money ends at the speed of the last days, or null when it lasts. Needs five days of his month. */
export const endsOn = (book: Book, today: Day, safe = safeToSpend(book, today)): Day | null => {
  const seen = between(safe.period.from, today) + 1;
  if (seen < 5) return null;
  const days = Math.min(seen, 14);
  const from = addDays(today, 1 - days);
  const spent = book.entries.filter((e) => e.day >= from && e.day <= today && isDaily(e)).reduce((s, e) => s + ownOf(e), 0);
  if (safe.free <= 0) return today;
  if (spent <= 0) return null;
  const end = addDays(today, Math.floor(safe.free / (spent / days)));
  return end < safe.period.to ? end : null;
};

export interface LimitState {
  cat: string;
  limit: Paise;
  spent: Paise;
  left: Paise;
  /** 0 to 1 and more. */
  used: number;
  /** `near` from 80% on. */
  state: 'fine' | 'near' | 'over';
}
export const limits = (book: Book, period: Period): LimitState[] =>
  [...book.cats.values()]
    .filter((c) => c.limit && !c.hidden)
    .map((c) => {
      const limit = c.limit as Paise;
      const spent = book.entries.filter((e) => e.cat === c.key && within(e.day, period)).reduce((s, e) => s + ownOf(e), 0);
      const used = spent / limit;
      return { cat: c.key, limit, spent, left: limit - spent, used, state: used > 1 ? ('over' as const) : used >= 0.8 ? ('near' as const) : ('fine' as const) };
    })
    .toSorted((a, b) => b.used - a.used);

/** Payday: what is there, what is already taken, what stays for living. */
export const payday = (book: Book, today: Day): { got: Paise; bills: Paise; goals: Paise; live: Paise; perDay: Paise; safe: Safe } => {
  const safe = safeToSpend(book, today);
  const got = book.entries.filter((e) => within(e.day, safe.period)).reduce((s, e) => s + earnedOf(e), 0);
  const goals = book.entries.filter((e) => e.type === 'save' && within(e.day, safe.period)).reduce((s, e) => s + e.paise, 0);
  return { got, bills: safe.billsSum, goals, live: safe.free, perDay: safe.today, safe };
};
/** For a goal with a date: what to set aside each week from now on. */
export const perWeek = (missing: Paise, today: Day, by: Day): Paise => {
  const weeks = Math.max(1, Math.ceil(between(today, by) / 7));
  return missing <= 0 ? 0 : Math.ceil(missing / weeks / 100) * 100;
};
