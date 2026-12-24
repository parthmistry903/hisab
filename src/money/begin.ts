import { bookOf, type Rec } from './book.ts';
import { addMonths, between, periodOf } from './days.ts';
import { ACCS } from './start.ts';
import type { Bill, Book, Day, Kind, Kinds, Paise } from './types.ts';

/** What he answers in the first two minutes. Everything can be left out and changed later. */
export interface Answers {
  /** 1 to 31, 31 is always the last day. */
  payday: number;
  bank: Paise;
  cash: Paise;
  bills: readonly FirstBill[];
  /** For a whole month, without bills. */
  live?: Paise | undefined;
  keep?: Paise | undefined;
}
export interface FirstBill {
  key: string;
  name: string;
  paise: Paise;
  /** The day of the month. */
  on: number;
}
/** The rows he can tap. `icon` is only for the row, the bill takes its look from the category. */
export const FIRST_BILLS: readonly { key: string; name: string; icon: string; cat: string; kind: Bill['kind'] }[] = [
  { key: 'rent', name: 'Rent', icon: 'house', cat: 'home', kind: 'bill' },
  { key: 'wifi', name: 'Wi-Fi', icon: 'wifi', cat: 'bills', kind: 'bill' },
  { key: 'phone', name: 'Phone', icon: 'phone', cat: 'bills', kind: 'bill' },
  { key: 'subs', name: 'Subscriptions', icon: 'tv', cat: 'fun', kind: 'sub' },
  { key: 'emi', name: 'EMI', icon: 'card', cat: 'bills', kind: 'bill' },
  { key: 'more', name: 'Other', icon: 'dots', cat: 'other', kind: 'bill' },
];
/** The next time this day of the month comes, today included. The 31st is the last day in short months. */
export const nextOn = (on: number, today: Day): Day => {
  const first = `${today.slice(0, 7)}-01`;
  const make = (month: Day): Day => {
    const last = Number(addMonths(`${month.slice(0, 7)}-31`, 0).slice(8));
    return `${month.slice(0, 7)}-${String(Math.min(on, last)).padStart(2, '0')}`;
  };
  const here = make(first);
  return here >= today ? here : make(addMonths(first, 1));
};
/**
 * A sensible amount to live on for a month. Little money: all of it. A lot of money is not only for this month, so above
 * ₹10,000 only a quarter of the rest is offered. ₹2,000 stays ₹2,000, ₹80,000 becomes ₹27,500.
 */
export const suggestLive = (free: Paise): Paise => {
  const all = Math.max(0, free);
  const calm = all <= 10_000_00 ? all : 10_000_00 + (all - 10_000_00) / 4;
  const step = calm < 5_000_00 ? 100_00 : 500_00;
  return Math.floor(calm / step) * step;
};

type Line = { [K in Kind]: readonly [kind: K, key: string, data: Kinds[K]] }[Kind];
/** Everything that is written when he taps Start, in one step. */
export const beginWith = (a: Answers, today: Day, now: number): Line[] => {
  const p = periodOf(today, a.payday);
  const left = between(today, p.to) + 1;
  const list: Line[] = [
    ['settings', 'me', { payday: a.payday, acc: 'bank', startedAt: now, ...(a.live ? { limit: a.live } : {}), ...(a.keep ? { keep: a.keep } : {}) }],
    ...Object.entries(ACCS).map(([key, acc]) => ['acc', key, { ...acc, start: key === 'cash' ? a.cash : a.bank, since: today }] as const),
    ...a.bills.map(({ key, name, paise, on }) => {
      const kind = FIRST_BILLS.find((b) => b.key === key);
      const bill: Bill = { name, paise, kind: kind?.kind ?? 'bill', cat: kind?.cat ?? 'bills', acc: 'bank', every: { n: 1, unit: 'month' }, first: nextOn(on, today) };
      return ['bill', key, bill] as const;
    }),
  ];
  // Only a part of this month is left, so only a part of the money to live on is for it
  if (a.live && left < p.days) list.push(['plan', p.from, { got: 0, live: Math.floor((a.live * left) / p.days), time: now }]);
  return list;
};
/** The same as a book, to show him the first number before anything is saved. */
export const bookFrom = (lines: readonly Line[]): Book => bookOf(lines.map(([kind, key, data]) => ({ id: `${kind}:${key}`, kind, key, data, at: 1 }) as Rec));
