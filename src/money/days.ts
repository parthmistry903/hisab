import type { Day } from './types.ts';

/** Days are plain text in India time, so they can be compared and sorted as they are. */
const INDIA = 5.5 * 3_600_000;
const DAY = 86_400_000;
export const dayAt = (ms: number): Day => new Date(ms + INDIA).toISOString().slice(0, 10);
const utc = (d: Day): number => Date.parse(`${d}T00:00:00Z`);
export const addDays = (d: Day, n: number): Day => new Date(utc(d) + n * DAY).toISOString().slice(0, 10);
/** From a to b, 0 for the same day. */
export const between = (a: Day, b: Day): number => Math.round((utc(b) - utc(a)) / DAY);
/** 0 is Monday. */
export const weekday = (d: Day): number => (new Date(utc(d)).getUTCDay() + 6) % 7;
/** The ms of a time on a day in India. */
export const msOf = (d: Day, clock = '12:00'): number => Date.parse(`${d}T${clock}:00+05:30`);
export const hourAt = (ms: number): number => Math.floor(((ms + INDIA) % DAY) / 3_600_000);
export const clockAt = (ms: number): string => new Date(ms + INDIA).toISOString().slice(11, 16);

const lastOf = (y: number, m: number): number => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
const make = (y: number, m: number, d: number): Day => {
  const first = new Date(Date.UTC(y, m, 1));
  return new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(d, lastOf(first.getUTCFullYear(), first.getUTCMonth())))).toISOString().slice(0, 10);
};
/** Months later on the same date. 31 January plus one month is the last day of February. */
export const addMonths = (d: Day, n: number): Day => make(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1 + n, Number(d.slice(8)));

/** One of his months: from payday to the day before the next one. */
export interface Period {
  from: Day;
  /** The last day of it. */
  to: Day;
  days: number;
}
export const periodOf = (d: Day, payday: number): Period => {
  const [y, m] = [Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1];
  const here = make(y, m, payday);
  const from = d >= here ? here : make(y, m - 1, payday);
  const [fy, fm] = [Number(from.slice(0, 4)), Number(from.slice(5, 7)) - 1];
  const to = addDays(make(fy, fm + 1, payday), -1);
  return { from, to, days: between(from, to) + 1 };
};
/** `n` of his months earlier (below 0) or later. */
export const shiftPeriod = (p: Period, n: number, payday: number): Period => {
  const [y, m] = [Number(p.from.slice(0, 4)), Number(p.from.slice(5, 7)) - 1];
  return periodOf(make(y, m + n, payday), payday);
};
export const within = (d: Day, p: Period): boolean => d >= p.from && d <= p.to;
export const daysOf = (p: Period): Day[] => Array.from({ length: p.days }, (_, i) => addDays(p.from, i));

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
/** 28 Jan, and 28 Jan 2026 in another year. */
export const shortDay = (d: Day, today?: Day): string => {
  const year = today && today.slice(0, 4) !== d.slice(0, 4) ? ` ${d.slice(0, 4)}` : '';
  return `${Number(d.slice(8))} ${(MONTHS[Number(d.slice(5, 7)) - 1] ?? '').slice(0, 3)}${year}`;
};
/** 24 January */
export const longDay = (d: Day): string => `${Number(d.slice(8))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`;
/** Today, Yesterday, Tuesday 26 January. */
export const dayName = (d: Day, today: Day): string => {
  if (d === today) return 'Today';
  if (d === addDays(today, -1)) return 'Yesterday';
  return `${WEEK[weekday(d)]} ${Number(d.slice(8))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`;
};
/** The shortest name that is clear: Today, Yesterday, Saturday, 9 Jan. */
export const nearDay = (d: Day, today: Day): string => {
  const n = between(d, today);
  return n >= 0 && n < 2 ? dayName(d, today) : n > 0 && n < 7 ? (WEEK[weekday(d)] ?? '') : shortDay(d, today);
};
/** January when his month starts on the 1st, else 5 Jan to 4 Feb. */
export const periodName = (p: Period): string => (p.from.endsWith('-01') ? (MONTHS[Number(p.from.slice(5, 7)) - 1] ?? '') : `${shortDay(p.from)} to ${shortDay(p.to)}`);
/** January, and January 2026 in another year. */
export const monthName = (d: Day, today?: Day): string => (MONTHS[Number(d.slice(5, 7)) - 1] ?? '') + (today && today.slice(0, 4) !== d.slice(0, 4) ? ` ${d.slice(0, 4)}` : '');
export const weekdayName = (i: number): string => WEEK[i] ?? '';
/** in 3 days, tomorrow, today, 2 days late */
export const inDays = (n: number): string => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : n > 1 ? `in ${n} days` : n === -1 ? '1 day late' : `${-n} days late`);
