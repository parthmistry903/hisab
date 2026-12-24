import type { Book, Day, Entry, Paise } from './types.ts';

/** What he spent himself. Shares of friends, moves, saving and lending are not spending. A refund is negative. */
export const ownOf = (e: Entry): Paise => {
  if (e.type === 'in' && e.refund) return -e.paise;
  if (e.type !== 'out') return 0;
  return e.paise - Object.values(e.shares ?? {}).reduce((s, x) => s + x, 0);
};
/** Real income, without refunds, money from friends and repairs of the balance. */
export const earnedOf = (e: Entry): Paise => (e.type === 'in' && !e.refund && e.from !== 'check' ? e.paise : 0);

/** What is in every account at the end of `until`, or now. */
export const balances = (book: Book, until?: Day): Map<string, Paise> => {
  const sum = new Map([...book.accs.values()].map((a) => [a.key, a.start]));
  const add = (acc: string | undefined, day: Day, p: Paise): void => {
    const a = acc ? book.accs.get(acc) : undefined;
    if (a && day >= a.since) sum.set(a.key, (sum.get(a.key) ?? 0) + p);
  };
  for (const e of book.entries) {
    if (until && e.day > until) continue;
    if (e.type === 'out' || e.type === 'gave') add(e.acc, e.day, -e.paise);
    else if (e.type === 'in' || e.type === 'got') add(e.acc, e.day, e.paise);
    else if (e.type === 'move') {
      add(e.acc, e.day, -e.paise);
      add(e.to, e.day, e.paise);
    }
  }
  return sum;
};
/** Set aside for each goal. */
export const goalSums = (book: Book): Map<string, Paise> => {
  const sum = new Map(book.goals.map((g) => [g.key, 0]));
  for (const e of book.entries) if (e.type === 'save' && e.goal) sum.set(e.goal, (sum.get(e.goal) ?? 0) + e.paise);
  return sum;
};
/** Person to paise. Above 0: they owe him. Below 0: he owes them. */
export const debts = (book: Book): Map<string, Paise> => {
  const sum = new Map([...book.people.keys()].map((k) => [k, 0]));
  const add = (who: string, p: Paise): void => void sum.set(who, (sum.get(who) ?? 0) + p);
  for (const e of book.entries) {
    if (e.type === 'out') {
      for (const [who, p] of Object.entries(e.shares ?? {})) add(who, p);
      if (e.paidBy) add(e.paidBy, -e.paise);
    } else if (e.type === 'gave' && e.person) add(e.person, e.paise);
    else if (e.type === 'got' && e.person) add(e.person, -e.paise);
  }
  return sum;
};
/** Splits so that the parts are whole rupees where possible and always add up. The first ones get the rest. */
export const splitEqually = (paise: Paise, people: number): Paise[] => {
  const unit = paise % 100 === 0 && paise / 100 >= people ? 100 : 1;
  const base = Math.floor(paise / unit / people);
  const rest = paise / unit - base * people;
  return Array.from({ length: people }, (_, i) => (base + (i < rest ? 1 : 0)) * unit);
};
