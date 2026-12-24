import { money } from './amount.ts';
import { debts, splitEqually } from './balance.ts';
import { between, longDay, nearDay } from './days.ts';
import type { Book, Day, Entry, Keyed, Paise } from './types.ts';

/**
 * How a bill is shared, as he chooses it on the sheet.
 * equal  everybody the same, he is one of them
 * own    he typed what each friend owes, the rest is his
 * they   one friend paid everything, `mine` is his own share
 */
export type Split = { how: 'equal'; who: readonly string[] } | { how: 'own'; own: Readonly<Record<string, Paise>> } | { how: 'they'; by: string; mine: Paise };

/** What each one has to pay, he himself under `''`. The odd rupee is his. */
export const equalParts = (paise: Paise, who: readonly string[]): Map<string, Paise> => {
  const parts = splitEqually(paise, who.length + 1);
  return new Map(['', ...who].map((k, i) => [k, parts[i] ?? 0]));
};
/** The fields of the entry. Null when the friends would owe more than the whole. */
export const splitUp = (paise: Paise, s: Split): Pick<Entry, 'paise' | 'shares' | 'paidBy'> | null => {
  if (s.how === 'they') return s.mine > 0 ? { paise: s.mine, paidBy: s.by } : null;
  const parts = s.how === 'equal' ? [...equalParts(paise, s.who)].slice(1) : Object.entries(s.own);
  const shares = Object.fromEntries(parts.filter(([, p]) => p > 0));
  const sum = Object.values(shares).reduce((a, p) => a + p, 0);
  if (sum > paise) return null;
  return sum ? { paise, shares } : { paise };
};
/** Back from an entry to the choice he made, so he can change it. */
export const splitOf = (e: Entry): Split | undefined => {
  if (e.paidBy) return { how: 'they', by: e.paidBy, mine: e.paise };
  if (!e.shares) return undefined;
  const who = Object.keys(e.shares);
  const parts = [...equalParts(e.paise, who)].slice(1).map(([, p]) => p);
  const same =
    parts.toSorted((a, b) => a - b).join() ===
    Object.values(e.shares)
      .toSorted((a, b) => a - b)
      .join();
  return same ? { how: 'equal', who } : { how: 'own', own: e.shares };
};
/** Who was there most often comes first. */
export const rankPeople = (book: Book): string[] => {
  const score = new Map<string, number>();
  for (const [i, e] of book.entries.entries()) {
    for (const k of [e.person, e.paidBy, ...Object.keys(e.shares ?? {})]) if (k) score.set(k, (score.get(k) ?? 0) + 1 / (1 + i / 200));
  }
  return [...book.people.values()]
    .filter((p) => !p.hidden)
    .toSorted((a, b) => (score.get(b.key) ?? 0) - (score.get(a.key) ?? 0) || a.name.localeCompare(b.name))
    .map((p) => p.key);
};

/** What one entry changes between him and a friend. Above 0: the friend owes him more. */
export const betweenUs = (e: Entry, who: string): Paise =>
  (e.shares?.[who] ?? 0) - (e.paidBy === who ? e.paise : 0) + (e.person !== who ? 0 : e.type === 'gave' ? e.paise : e.type === 'got' ? -e.paise : 0);
export const historyWith = (book: Book, who: string): Keyed<Entry>[] => book.entries.filter((e) => betweenUs(e, who) !== 0);
/** The day this entry was settled with a friend, or null while it is open. The oldest is always paid first. */
export const settledOn = (book: Book, e: Keyed<Entry>, who: string): Day | null => {
  const sign = Math.sign(betweenUs(e, who));
  const list = historyWith(book, who).toReversed();
  let owed = 0;
  for (const x of list) {
    if (Math.sign(betweenUs(x, who)) === sign) owed += Math.abs(betweenUs(x, who));
    if (x.key === e.key) break;
  }
  let paid = 0;
  for (const x of list) {
    if (Math.sign(betweenUs(x, who)) === sign) continue;
    paid += Math.abs(betweenUs(x, who));
    if (paid >= owed) return x.day > e.day ? x.day : e.day;
  }
  return null;
};
export const settledWords = (d: Day, today: Day): string => {
  const name = nearDay(d, today);
  return `Paid back ${between(d, today) < 2 ? name.toLowerCase() : `on ${name}`}`;
};
/** A friendly text for a friend who still owes him something. He can change it before he sends it. */
export const reminder = (book: Book, who: string): string => {
  const sum = debts(book).get(who) ?? 0;
  const open = historyWith(book, who).filter((e) => betweenUs(e, who) > 0 && !settledOn(book, e, who));
  const [one] = open;
  const hi = `Hi ${book.people.get(who)?.name ?? ''}, ${money(sum)}`;
  if (open.length === 1 && one && betweenUs(one, who) === sum) return `${hi} for ${one.name ?? book.cats.get(one.cat ?? '')?.name ?? 'what I lent you'} on ${longDay(one.day)}.`;
  const names = [...new Set(open.map((e) => e.name).filter(Boolean))].slice(0, 3);
  return `${hi} is still open${names.length ? `, for ${names.join(', ')}` : ''}.`;
};
