/**
 * The contract of the app. Everything the owner writes down is one record with an id, on the phone and in the database.
 * The newest edit of a record wins. A field may be added later, but never renamed, removed or given another meaning,
 * because his real money is stored in this form.
 *
 * Money is always a whole number of paise: ₹120.50 is 12050. Never a decimal number of rupees.
 */

/** `2027-01-28`, always in India time. */
export type Day = string;
export type Paise = number;

export type CatId = string;
export type AccId = string;

/**
 * out   he spent it                     acc goes down
 * in    he earned or got it             acc goes up
 * move  between two of his own accounts acc goes down, `to` goes up. Never spending
 * save  set aside for a goal            stays in the account, but is not free any more. Below 0 = taken back out
 * gave  to a friend: lent or paid back  acc goes down. Never spending
 * got   from a friend: paid back or lent acc goes up. Never income
 */
export type EntryType = 'out' | 'in' | 'move' | 'save' | 'gave' | 'got';
export type Source = 'hand' | 'regular' | 'bank' | 'bill' | 'check';

export interface Entry {
  type: EntryType;
  /** The whole amount that was paid. Always above 0, only `save` may be below. */
  paise: Paise;
  day: Day;
  /** When it happened, in ms. Orders the entries of a day. */
  time: number;
  /** For `out` and `in`. */
  cat?: CatId;
  /** Missing only when a friend paid (`paidBy`), or for `save`. */
  acc?: AccId;
  /** For `move`. */
  to?: AccId;
  /** Shop, person or thing: "Chai", "Vegetables", "Salary". */
  name?: string;
  note?: string;
  /** What friends owe him from this, person to paise. His own spending is `paise` minus these. */
  shares?: Record<string, Paise>;
  /** A friend paid the whole amount. `paise` is then only his own share, and he owes it. */
  paidBy?: string;
  /** For `gave` and `got`. */
  person?: string;
  /** For `save`. */
  goal?: string;
  /** Paid for a bill of the plan, `bill` and the day it was due. Not counted in the daily number. */
  bill?: string;
  due?: Day;
  /** A big one-time thing. It lowers every day that is left a little, not only today. */
  spread?: true;
  /** Money that came back for something bought. Counts as less spending, not as income. Only with `in`. */
  refund?: true;
  from: Source;
  /** The bank's own number of the payment, so the same one is never added twice. */
  ref?: string;
}

export interface Cat {
  name: string;
  icon: string;
  hue: Hue;
  order: number;
  for: 'out' | 'in';
  /** The most he wants to spend on it in one of his months. */
  limit?: Paise;
  hidden?: true;
}
export type Hue = 'coral' | 'amber' | 'lime' | 'green' | 'teal' | 'blue' | 'violet' | 'pink' | 'grey';

/** `save` accounts (FD, savings, PF) never count as money to spend. `card` starts at 0 and goes below. */
export type AccType = 'bank' | 'cash' | 'wallet' | 'card' | 'save';
export interface Acc {
  name: string;
  type: AccType;
  /** What was in it when he added it, and on which day. Entries before that day do not change it. */
  start: Paise;
  since: Day;
  /** Last digits in the bank's messages, to find the account. */
  last4?: string;
  order: number;
  hidden?: true;
}

export interface Bill {
  name: string;
  paise: Paise;
  /** `in` is money that comes regularly: salary, pocket money. */
  kind: 'bill' | 'sub' | 'in';
  cat: CatId;
  acc: AccId;
  every: { n: number; unit: 'week' | 'month' | 'year' };
  /** The first time it is due. All others are counted from here. */
  first: Day;
  /** The last time, for an EMI. */
  until?: Day;
  /** Dues he skipped. A paid due is an entry with `bill` and `due`. */
  skipped?: Day[];
  /** Days before, 0 to 7. Missing means no reminder. */
  remind?: number;
  ended?: true;
}
export interface Goal {
  name: string;
  icon: string;
  paise: Paise;
  by?: Day;
  order: number;
  /** Reached and used. It no longer holds money back. */
  done?: true;
}
export interface Person {
  name: string;
  hidden?: true;
}
/** A payment the bank told us about that waits for one tap. The server writes it. */
export interface Inbox {
  paise: Paise;
  dir: 'out' | 'in';
  day: Day;
  time: number;
  who?: string;
  last4?: string;
  ref?: string;
  /** Taken out of a machine: it moved from the bank to his pocket. */
  cash?: true;
  /** The message itself, only if we could not read it completely. Goes away with the record. */
  text?: string;
  via: 'sms' | 'mail';
}
/** The balance the bank showed, and what the app thought. */
export interface Check {
  real: Paise;
  app: Paise;
  time: number;
}
/** What he decided on payday, under the first day of that month of his. */
export interface MonthPlan {
  got: Paise;
  /** The most he wants to spend outside of bills. */
  live?: Paise;
  time: number;
}
export interface Settings {
  name?: string;
  /** The day of the month his money comes, 1 to 31. 31 is always the last day. */
  payday: number;
  /** The most he wants to spend in one of his months outside of bills. Missing means whatever is there. */
  limit?: Paise;
  /** Never counted as free, "do not touch". */
  keep?: Paise;
  look?: 'light' | 'dark';
  /** Used first when he adds something. */
  acc?: AccId;
  /** Up to this amount something is a small spend. */
  small?: Paise;
  remind?: { on?: boolean; bills?: true; evening?: string; check?: true; bank?: true; payday?: true };
  startedAt?: number;
}

/** Every kind of record, and what its id looks like. */
export interface Kinds {
  /** `entry:m5x2k9ab7q`, made by `newKey()`. From the bank: `entry:<ref>` */
  entry: Entry;
  /** `cat:food` */
  cat: Cat;
  /** `acc:bank` */
  acc: Acc;
  /** `bill:…` */
  bill: Bill;
  /** `goal:…` */
  goal: Goal;
  /** `person:…` */
  person: Person;
  /** `inbox:…` */
  inbox: Inbox;
  /** `check:2027-01-17:bank` */
  check: Check;
  /** `plan:2027-01-01`, the first day of his month */
  plan: MonthPlan;
  /** `settings:me` */
  settings: Settings;
}
export type Kind = keyof Kinds;
/** A record with its key: `{ key: 'food', name: 'Food', … }` */
export type Keyed<T> = T & { key: string };

/** All money rules read from this, never from the store. So they can be tested without a phone. */
export interface Book {
  /** Newest first. */
  entries: readonly Keyed<Entry>[];
  cats: ReadonlyMap<string, Keyed<Cat>>;
  accs: ReadonlyMap<string, Keyed<Acc>>;
  bills: readonly Keyed<Bill>[];
  goals: readonly Keyed<Goal>[];
  people: ReadonlyMap<string, Keyed<Person>>;
  inbox: readonly Keyed<Inbox>[];
  checks: readonly Keyed<Check>[];
  plans: ReadonlyMap<Day, Keyed<MonthPlan>>;
  settings: Settings;
}
