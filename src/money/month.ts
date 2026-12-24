import { whole } from './amount.ts';
import { balances, earnedOf, ownOf } from './balance.ts';
import { openDues, sumOf } from './bills.ts';
import { addDays, between, dayAt, inDays, longDay, type Period, shiftPeriod, within } from './days.ts';
import { endsOn, type Mood, type Safe, safeToSpend } from './safe.ts';
import type { AccId, Book, CatId, Day, Paise } from './types.ts';

/** The words around the daily number. They are here and not on the screen, so every case can be tested. */
export const MOOD_WORD: Record<Mood, string> = { calm: 'On track', careful: 'Go slower', over: 'Too fast' };
export const numberLabel = (s: Safe): string => (s.now < 0 ? 'Over for today' : 'Safe to spend today');

const days = (n: number): string => (n === 1 ? '1 day' : `${n} days`);
/** The one sentence under the number: the most important thing that is true. */
export const monthLine = (book: Book, today: Day, s: Safe = safeToSpend(book, today)): string => {
  if (whole(s.free) === whole(0)) return s.daysLeft === 1 ? 'Last day. Nothing is left.' : `Nothing is left for ${days(s.daysLeft)}.`;
  if (s.free < 0) return `The month is ${whole(-s.free)} short.`;
  const end = endsOn(book, today, s);
  if (end) return end === today ? 'At this speed it ends today.' : `At this speed it ends on ${longDay(end)}.`;
  if (s.daysLeft === 1) return `Last day. ${whole(s.free)} is still free.`;
  return `${whole(s.free)} for ${days(s.daysLeft)}. Tomorrow ${whole(s.tomorrow)}.`;
};
/** The first day of his month is payday, the last day is the one before it. */
export const paydayLine = (s: Safe): string => `Payday ${s.daysLeft === s.period.days ? 'today' : inDays(s.daysLeft)}`;

/** How long the card on Today asks him to plan a month that has begun. */
const ASK = 7;
/** True when he should decide about his month: it is new, or his money just came, and nothing is planned yet. */
export const wantsPlan = (book: Book, today: Day, s: Safe = safeToSpend(book, today)): boolean => {
  if (book.plans.has(s.period.from)) return false;
  const paid = book.entries.some(
    (e) => within(e.day, s.period) && between(e.day, today) >= 0 && between(e.day, today) < 3 && earnedOf(e) > 0 && (e.bill || e.cat === 'salary' || e.cat === 'pocket'),
  );
  if (paid) return true;
  // Whoever started the app this month has just answered the same questions
  const started = book.settings.startedAt;
  return between(s.period.from, today) < ASK && !(started && within(dayAt(started), s.period));
};

export interface MonthParts {
  /** What the month has to give: money that came, money that is still expected, or what was there when nothing comes in. */
  whole: Paise;
  from: 'came' | 'coming' | 'had';
  /** Paid and open. */
  bills: Paise;
  /** For goals, and moved to accounts that are put away. */
  aside: Paise;
  live: Paise;
  /** Below 0 when more is planned than there is. */
  rest: Paise;
}
/** One of his months as one whole. For a month that is over, `today` is its last day. */
export const monthParts = (book: Book, p: Period, today: Day): MonthParts => {
  const here = book.entries.filter((e) => within(e.day, p) && e.from !== 'check');
  const sum = (of: (e: (typeof here)[number]) => Paise): Paise => here.reduce((s, e) => s + of(e), 0);
  const away = (acc?: AccId): boolean => book.accs.get(acc ?? '')?.type === 'save';
  const came = sum(earnedOf);
  const coming = sumOf(openDues(book, today, p.to, ['in']).filter((d) => within(d.day, p)));
  const had = [...balances(book, addDays(p.from, -1))].reduce((s, [k, x]) => s + (away(k) ? 0 : x), 0);
  const plan = book.plans.get(p.from);
  const got = Math.max(came + coming, plan?.got ?? 0);
  const whole = got || Math.max(0, had);
  const bills = sum((e) => (e.bill ? ownOf(e) : 0)) + sumOf(openDues(book, today, p.to));
  const aside = sum((e) => (e.type === 'save' ? e.paise : e.type === 'move' ? (away(e.to) ? e.paise : 0) - (away(e.acc) ? e.paise : 0) : 0));
  const free = whole - bills - aside;
  // Without a limit of his own he lives on whatever is there
  const live = plan?.live ?? book.settings.limit ?? Math.max(0, free);
  return { whole, from: !got ? 'had' : coming > 0 && came === 0 ? 'coming' : 'came', bills, aside, live, rest: free - live };
};

/** What went to one category in a month of his. */
export const spentOn = (book: Book, cat: CatId, p: Period): Paise => book.entries.reduce((s, e) => s + (e.cat === cat && e.from !== 'check' && within(e.day, p) ? ownOf(e) : 0), 0);
/** What he usually spends on a category in a month: the average of up to three finished months, in steps of ₹50. Null when there is none yet. */
export const usualFor = (book: Book, cat: CatId, p: Period, payday: number): Paise | null => {
  const first = book.entries.at(-1)?.day;
  const months = [1, 2, 3].map((n) => shiftPeriod(p, -n, payday)).filter((q) => first && q.from >= first);
  if (!months.length) return null;
  const spent = months.reduce((s, q) => s + spentOn(book, cat, q), 0);
  return Math.max(0, Math.round(spent / months.length / 50_00) * 50_00);
};
