import { balances } from './balance.ts';
import { dayAt, hourAt, weekday } from './days.ts';
import type { Acc, Book, Check, Day, Keyed, Paise } from './types.ts';

const DAY = 86_400_000;
/** The newest look at one account. The key of a check is `<day>:<account>`. */
export const lastCheck = (book: Book, acc: string): Keyed<Check> | undefined => book.checks.find((c) => c.key.slice(11) === acc);
/** The day from which something can be missing: the last check, else the day the account began. */
export const openSince = (book: Book, acc: string): Day => {
  const last = lastCheck(book, acc);
  return last ? dayAt(last.time) : (book.accs.get(acc)?.since ?? '2000-01-01');
};
/**
 * The account that wants a look now. His bank on Sunday from 10:00, or when the last look is 8 days old. Cash once a month.
 * `later` holds the time he said "Not now" for an account, which counts like a check.
 */
export const checkDue = (book: Book, now: number, later: Readonly<Record<string, number>> = {}): string | undefined => {
  const open = [...book.accs.values()].filter((a) => !a.hidden);
  const age = (a: Keyed<Acc>): number => (now - Math.max(lastCheck(book, a.key)?.time ?? 0, later[a.key] ?? 0, Date.parse(`${a.since}T00:00:00+05:30`))) / DAY;
  const bank = open.find((a) => a.key === book.settings.acc && a.type === 'bank') ?? open.find((a) => a.type === 'bank');
  const sunday = weekday(dayAt(now)) === 6 && hourAt(now) >= 10;
  if (bank && (age(bank) >= 8 || (sunday && age(bank) >= 3))) return bank.key;
  return open.find((a) => a.type === 'cash' && age(a) >= 30)?.key;
};
/** What stands in the account, as he would read it. A credit card shows what is to pay, so its sign is turned. */
export const shownAs = (a: Acc, balance: Paise): Paise => (a.type === 'card' ? -balance : balance);
/** Above 0: more money is there than the app knows. Below 0: something is missing. */
export const offBy = (book: Book, acc: string, shown: Paise): Paise => {
  const a = book.accs.get(acc);
  return a ? shownAs(a, shown) - (balances(book).get(acc) ?? 0) : 0;
};
