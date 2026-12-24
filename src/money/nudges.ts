import { money } from './amount.ts';
import { type Due, openDues, sumOf } from './bills.ts';
import { addDays, between, inDays, msOf, periodOf, weekday } from './days.ts';
import type { Book, Day } from './types.ts';

/** One reminder. The words stay on the phone, the server only gets `at`. */
export interface Nudge {
  at: number;
  title: string;
  body: string;
  /** The page a tap opens. */
  to: string;
}
/** So many days are planned ahead. He can leave the app closed that long and still gets them. */
export const AHEAD = 14;
export const MOST_A_DAY = 2;
export const EVENING = '21:00';

/** Spotify tomorrow, ₹119. Or, when there are more: 3 bills, ₹10,208. */
const billWords = (dues: readonly Due[], day: Day): Pick<Nudge, 'title' | 'body' | 'to'> => {
  const line = (d: Due): string => `${d.bill.name} ${inDays(between(day, d.day))}`;
  const [one] = dues;
  if (one && dues.length === 1)
    return { title: `${line(one)}, ${money(one.bill.paise)}`, body: one.bill.kind === 'in' ? 'Tap when it came.' : 'Tap when it is paid.', to: '/bills' };
  return { title: `${dues.length} bills, ${money(sumOf(dues))}`, body: dues.map(line).join(', '), to: '/bills' };
};
/** What is worth a reminder on one day, the important one first. What is done is not in it. */
const ofDay = (b: Book, day: Day, today: Day, dues: readonly Due[]): Nudge[] => {
  const ask = b.settings.remind ?? {};
  const out: Nudge[] = [];
  const bills = ask.bills ? dues.filter((d) => d.bill.remind !== undefined && addDays(d.day, -d.bill.remind) === day) : [];
  if (bills.length) out.push({ at: msOf(day, '09:30'), ...billWords(bills, day) });
  if (ask.payday && periodOf(day, b.settings.payday).from === day && !b.plans.has(day))
    out.push({ at: msOf(day, '09:00'), title: 'Payday', body: 'Plan your month.', to: '/payday' });
  if (ask.check && weekday(day) === 6 && !b.checks.some((c) => c.key.startsWith(day)))
    out.push({ at: msOf(day, '11:00'), title: 'One minute', body: 'Does your balance fit?', to: '/' });
  if (ask.evening && !(day === today && b.entries.some((e) => e.day === today)))
    out.push({ at: msOf(day, ask.evening), title: 'Anything to add today?', body: 'It takes a few seconds.', to: '/' });
  return out.slice(0, MOST_A_DAY).toSorted((x, y) => x.at - y.at);
};
/** All reminders of the next two weeks, from now on. */
export const nudgesFor = (b: Book, at: number, today: Day): Nudge[] => {
  if (!b.settings.remind?.on) return [];
  const dues = openDues(b, today, addDays(today, AHEAD + 7), ['bill', 'sub', 'in']);
  return Array.from({ length: AHEAD }, (_, i) => addDays(today, i))
    .flatMap((d) => ofDay(b, d, today, dues))
    .filter((n) => n.at > at);
};
