import { money } from './amount.ts';
import { earnedOf, ownOf } from './balance.ts';
import { dayName, monthName, periodName, periodOf, shortDay } from './days.ts';
import { plain } from './habits.ts';
import type { Book, Day, Entry, EntryType, Keyed, Paise } from './types.ts';

/** The pills above the list. A shared dinner is spent and has friends in it, so one entry can be in two of them. */
export type AskKind = 'spent' | 'got' | 'bills' | 'friends' | 'moved';
const IS: Record<AskKind, (e: Entry) => boolean> = {
  spent: (e) => e.type === 'out',
  got: (e) => e.type === 'in',
  bills: (e) => !!e.bill,
  friends: (e) => e.type === 'gave' || e.type === 'got' || !!e.paidBy || !!e.shares,
  moved: (e) => e.type === 'move' || e.type === 'save',
};

export interface Ask {
  text?: string;
  cats?: readonly string[];
  accs?: readonly string[];
  types?: readonly EntryType[];
  kind?: AskKind;
  person?: string;
  from?: Day;
  to?: Day;
  /** Only spends whose own share is at most this. */
  most?: Paise;
  /** Without repairs of the balance, as in the charts. */
  noChecks?: true;
}
/** The words of an entry, worked out once. A change makes new entries, so an old text is never used. */
const texts = new WeakMap<Keyed<Entry>, string>();
const textOf = (book: Book, e: Keyed<Entry>): string => {
  const known = texts.get(e);
  if (known !== undefined) return known;
  const people = [e.person, e.paidBy, ...Object.keys(e.shares ?? {})].map((p) => (p ? (book.people.get(p)?.name ?? '') : ''));
  const text = plain([e.name, e.note, book.cats.get(e.cat ?? '')?.name, book.accs.get(e.acc ?? '')?.name, ...people].filter(Boolean).join(' '));
  texts.set(e, text);
  return text;
};
/** Search in names, notes, categories, people and amounts. "20" finds ₹20, "chai" finds Chai. */
export const find = (book: Book, ask: Ask): Keyed<Entry>[] => {
  // "1,200" and "₹85.50" are amounts too
  const words = (ask.text ?? '')
    .replace(/(\d),(?=\d)/g, '$1')
    .split(/\s+/)
    .flatMap((w) => (/^₹?\d+(\.\d+)?$/.test(w) ? [w.replace('₹', '')] : plain(w).split(' ')))
    .filter(Boolean);
  return book.entries.filter((e) => {
    if (ask.kind && !IS[ask.kind](e)) return false;
    if (ask.types?.length && !ask.types.includes(e.type)) return false;
    if (ask.cats?.length && !ask.cats.includes(e.cat ?? '')) return false;
    if (ask.accs?.length && !ask.accs.some((a) => a === e.acc || a === e.to)) return false;
    if (ask.person && e.person !== ask.person && e.paidBy !== ask.person && !e.shares?.[ask.person]) return false;
    if ((ask.from && e.day < ask.from) || (ask.to && e.day > ask.to)) return false;
    if (ask.most !== undefined && (ownOf(e) <= 0 || ownOf(e) > ask.most || e.bill)) return false;
    if (ask.noChecks && e.from === 'check') return false;
    if (!words.length) return true;
    const text = textOf(book, e);
    return words.every((w) => text.includes(w) || Math.round(Number(w) * 100) === e.paise);
  });
};
/** True when something is chosen besides the pill and the text. */
export const isFiltered = (ask: Ask): boolean => !!(ask.cats?.length || ask.accs?.length || ask.types?.length || ask.person || ask.from || ask.to || ask.most !== undefined);
/** The chosen things in words: "Food, January". */
export const askWords = (book: Book, ask: Ask, today: Day): string => {
  const some = (keys: readonly string[] | undefined, name: (k: string) => string | undefined, many: string): string =>
    !keys?.length ? '' : keys.length > 2 ? `${keys.length} ${many}` : keys.map((k) => name(k) ?? '').join(' and ');
  const { from, to } = ask;
  const time = (): string => {
    if (from && from === to) return dayName(from, today);
    const month = from ? periodOf(from, book.settings.payday) : undefined;
    if (month && from === month.from && to === month.to) return from.endsWith('-01') ? monthName(from, today) : periodName(month);
    if (from && to) return `${shortDay(from, today)} to ${shortDay(to, today)}`;
    return from ? `since ${shortDay(from, today)}` : to ? `until ${shortDay(to, today)}` : '';
  };
  return [
    some(ask.cats, (k) => book.cats.get(k)?.name, 'categories'),
    some(ask.accs, (k) => book.accs.get(k)?.name, 'accounts'),
    ask.person && book.people.get(ask.person)?.name,
    ask.most !== undefined && `up to ${money(ask.most)}`,
    time(),
  ]
    .filter(Boolean)
    .join(', ');
};
/** "42 entries, ₹3,240". The sum is his own spending, else what came in, else what was moved. */
export const foundWords = (list: readonly Entry[]): string => {
  const own = list.reduce((s, e) => s + ownOf(e), 0);
  const got = list.reduce((s, e) => s + earnedOf(e), 0);
  const sum = own ? money(own) : got ? money(got, true) : money(list.reduce((s, e) => s + e.paise, 0));
  return `${list.length} ${list.length === 1 ? 'entry' : 'entries'}${list.length ? `, ${sum}` : ''}`;
};

const cell = (v: string | number): string => {
  const s = String(v);
  // A spreadsheet runs a cell that starts like a formula
  const safe = /^[=+\-@\t\r]/.test(s) && Number.isNaN(Number(s)) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
};
/** For Excel and Google Sheets. The mark at the start tells Excel that it is UTF-8. */
export const toCsv = (book: Book, entries: readonly Keyed<Entry>[] = book.entries): string => {
  const head = ['Date', 'Type', 'Name', 'Category', 'Amount', 'My share', 'Account', 'To account', 'Person', 'Note'];
  const acc = (k?: string): string => (k ? (book.accs.get(k)?.name ?? k) : '');
  const rows = entries.map((e) => {
    const own = Object.values(e.shares ?? {}).reduce((s, x) => s - x, e.paise);
    return [
      e.day,
      e.type,
      e.name ?? '',
      book.cats.get(e.cat ?? '')?.name ?? '',
      e.paise / 100,
      own / 100,
      acc(e.acc),
      acc(e.to),
      book.people.get(e.person ?? e.paidBy ?? '')?.name ?? '',
      e.note ?? '',
    ];
  });
  return `﻿${[head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;
};
