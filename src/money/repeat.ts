import { balances, goalSums } from './balance.ts';
import { duesOf, openDues, yearly } from './bills.ts';
import { addDays, between, type Period } from './days.ts';
import type { Bill, Book, Day, Goal, Keyed, Paise } from './types.ts';

const UNIT = { week: ['week', 'weeks'], month: ['month', 'months'], year: ['year', 'years'] } as const;
/** Every month, every 3 months */
export const everyWords = (e: Bill['every']): string => (e.n === 1 ? `Every ${UNIT[e.unit][0]}` : `Every ${e.n} ${UNIT[e.unit][1]}`);
export const remindWords = (days?: number): string => (days === undefined ? 'None' : days === 0 ? 'On the day' : days === 1 ? '1 day before' : `${days} days before`);

export const isOver = (b: Bill, today: Day): boolean => !!b.ended || (!!b.until && b.until < today);
/** The next days it is due, from `from` on. */
export const nextDues = (b: Bill, from: Day, most = 3): Day[] => duesOf(b, from, addDays(from, 366 * 12)).slice(0, most);
/** How often it still comes, for an EMI. */
export const timesLeft = (b: Bill, today: Day): number => (b.until ? duesOf(b, today, b.until).length : 0);

export interface BillGroups {
  /** Money that should have come and is not confirmed. */
  come: { bill: Keyed<Bill>; day: Day }[];
  late: { bill: Keyed<Bill>; day: Day }[];
  month: { bill: Keyed<Bill>; day: Day }[];
  /** One line for each bill that has nothing open this month. */
  later: { bill: Keyed<Bill>; day: Day }[];
  over: Keyed<Bill>[];
  /** What all running bills cost in a year, without money that comes in. */
  year: Paise;
}
export const billGroups = (book: Book, p: Period, today: Day): BillGroups => {
  const open = openDues(book, today, p.to);
  const come = openDues(book, today, today, ['in']);
  const seen = new Set([...open, ...come].map((d) => d.bill.key));
  const running = book.bills.filter((b) => !isOver(b, today));
  // Not the 20 days that openDues looks back: what is paid or skipped there is done
  const later = running
    .filter((b) => !seen.has(b.key))
    .flatMap((bill) => {
      const day = openDues({ ...book, bills: [bill] }, today, addDays(today, 366 * 12), [bill.kind]).find((d) => d.day >= today)?.day;
      return day ? [{ bill, day }] : [];
    })
    .toSorted((a, b) => (a.day < b.day ? -1 : 1));
  return {
    come,
    late: open.filter((d) => d.day < today),
    month: open.filter((d) => d.day >= today),
    later,
    over: book.bills.filter((b) => isOver(b, today) && !seen.has(b.key)),
    year: running.reduce((s, b) => s + (b.kind === 'in' ? 0 : yearly(b)), 0),
  };
};

/** Money in his accounts that is not set aside yet. More than this can never go to a goal. */
export const loose = (book: Book, today: Day): Paise => {
  const have = [...balances(book, today)].reduce((s, [k, p]) => s + (book.accs.get(k)?.type === 'save' ? 0 : p), 0);
  const saved = goalSums(book);
  return Math.max(0, have - book.goals.reduce((s, g) => s + (g.done ? 0 : (saved.get(g.key) ?? 0)), 0));
};
export interface GoalWay {
  /** What he really set aside each week lately, 0 when nothing. */
  pace: Paise;
  /** When it is reached at that speed. */
  ready?: Day;
  /** The day he chose cannot be kept at that speed. */
  late: boolean;
}
const WINDOW = 84;
/** How a goal is going, from the last twelve weeks or since he began. */
export const goalWay = (book: Book, g: Keyed<Goal>, today: Day): GoalWay => {
  const list = book.entries.filter((e) => e.type === 'save' && e.goal === g.key);
  const missing = g.paise - list.reduce((s, e) => s + e.paise, 0);
  const first = list.at(-1)?.day;
  if (!first || missing <= 0) return { pace: 0, late: false };
  const from = addDays(today, -WINDOW);
  // The first weeks count as four, or one big start would look like a speed
  const weeks = Math.max(4, Math.min(WINDOW, between(first, today)) / 7);
  const pace = Math.max(0, Math.round(list.filter((e) => e.day > from).reduce((s, e) => s + e.paise, 0) / weeks / 100) * 100);
  if (!pace) return { pace: 0, late: !!g.by };
  const ready = addDays(today, Math.ceil((missing / pace) * 7));
  return { pace, ready, late: !!g.by && ready > g.by };
};
