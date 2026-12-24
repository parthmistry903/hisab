import { addDays, addMonths } from './days.ts';
import type { Bill, Book, Day, Keyed, Paise } from './types.ts';

/** The n-th time a bill is due. Counted from the first one, so 31 January, 28 February, 31 March stays right. */
const dueAt = (b: Bill, n: number): Day => (b.every.unit === 'week' ? addDays(b.first, 7 * b.every.n * n) : addMonths(b.first, (b.every.unit === 'year' ? 12 : 1) * b.every.n * n));
/** All days a bill is due from one day to another, both included. */
export const duesOf = (b: Bill, from: Day, to: Day): Day[] => {
  const list: Day[] = [];
  const end = b.until && b.until < to ? b.until : to;
  for (let n = 0; n < 2_000; n++) {
    const d = dueAt(b, n);
    if (d > end) break;
    if (d >= from) list.push(d);
  }
  return list;
};

export interface Due {
  bill: Keyed<Bill>;
  day: Day;
}
/** How long an unpaid bill is still waited for after its day. */
const LATE = 20;
/** Unpaid and not skipped, from a little before `today` up to and with `to`. Oldest first. Money that comes in is not in it. */
export const openDues = (book: Book, today: Day, to: Day, kinds: readonly Bill['kind'][] = ['bill', 'sub']): Due[] => {
  const paid = new Set(book.entries.filter((e) => e.bill && e.due).map((e) => `${e.bill} ${e.due}`));
  return book.bills
    .filter((b) => !b.ended && kinds.includes(b.kind))
    .flatMap((bill) =>
      duesOf(bill, addDays(today, -LATE), to)
        .filter((day) => !paid.has(`${bill.key} ${day}`) && !bill.skipped?.includes(day))
        .map((day) => ({ bill, day })),
    )
    .toSorted((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : b.bill.paise - a.bill.paise));
};
/** The open bill that this amount probably pays: at most 5% away and of the same category, or exactly the amount and soon due. */
export const fitsBill = (book: Book, today: Day, paise: Paise, cat?: string): Due | undefined => {
  const near = openDues(book, today, addDays(today, 31)).filter((d) => Math.abs(d.bill.paise - paise) <= d.bill.paise * 0.05);
  return near.find((d) => d.bill.cat === cat) ?? near.find((d) => d.bill.paise === paise && d.day <= addDays(today, 5));
};
export const sumOf = (dues: readonly Due[]): Paise => dues.reduce((s, d) => s + d.bill.paise, 0);
/** What it costs in a year. */
export const yearly = (b: Bill): Paise => Math.round((b.paise * (b.every.unit === 'week' ? 52 : b.every.unit === 'month' ? 12 : 1)) / b.every.n);
