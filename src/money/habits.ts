import { addDays, between, hourAt, weekday } from './days.ts';
import type { Book, CatId, Day, Entry, Keyed, Paise } from './types.ts';

/** Words that say where money went, for a shop he never used before. The first hit wins. */
const WORDS: readonly [CatId, RegExp][] = [
  [
    'food',
    /zomato|swiggy|domino|pizza|burger|kfc|mcdonald|subway|starbucks|cafe|coffee|\bchai\b|\btea\b|restaurant|bakery|canteen|mess|dhaba|juice|snack|eatclub|faasos|haldiram/i,
  ],
  [
    'home',
    /blinkit|zepto|instamart|bigbasket|dmart|d-mart|grocer|kirana|supermarket|jiomart|provision|reliance (?:smart|fresh)|star bazaar|general store|milk|dairy|amul|vegetable|laundry|rent\b/i,
  ],
  ['travel', /uber|\bola\b|rapido|irctc|railway|metro|petrol|\bfuel\b|hpcl|bpcl|iocl|indian ?oil|redbus|gsrtc|makemytrip|indigo|fastag|parking|\bauto\b|\bbus\b|namma yatri/i],
  ['fun', /netflix|spotify|prime video|hotstar|youtube|bookmyshow|pvr|inox|steam|playstation|cinema|\bgame/i],
  [
    'bills',
    /airtel|\bjio\b|vodafone|\bvi\b|bsnl|recharge|broadband|electricity|torrent power|\bgas\b|insurance|\blic\b|google one|icloud|apple\.com|openai|claude|anthropic|\bemi\b/i,
  ],
  ['shopping', /amazon|flipkart|myntra|ajio|meesho|nykaa|zara|h&m|decathlon|croma|reliance digital|lenskart|zudio|tata cliq/i],
  ['health', /pharm|medical|apollo|1mg|netmeds|hospital|clinic|doctor|\bgym\b|cult\.?fit|dentist|protein|\blab\b/i],
  ['study', /udemy|coursera|book ?store|stationery|xerox|college|university|exam|tuition|leetcode|kindle|print/i],
];
export const plain = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9ऀ-૿]+/g, ' ')
    .trim();

/** The category for a name: what he chose for it last time, else a known word, else nothing. */
export const catFor = (book: Book, name: string): CatId | undefined => {
  const n = plain(name);
  if (!n) return undefined;
  const own = book.entries.find((e) => e.type === 'out' && e.cat && e.name && plain(e.name) === n);
  if (own?.cat && book.cats.has(own.cat)) return own.cat;
  const word = WORDS.find(([k, w]) => w.test(name) && book.cats.has(k) && !book.cats.get(k)?.hidden);
  return word?.[0];
};

/** How close two times of the day are, 1 is the same hour. */
const near = (a: number, b: number): number => {
  const d = Math.abs(a - b);
  return Math.max(0, 1 - Math.min(d, 24 - d) / 4);
};
/** Categories in the order he most likely needs them now. All of them come back, so nothing is ever missing. */
export const rankCats = (book: Book, now: number, today: Day, paise: Paise = 0): CatId[] => {
  const score = new Map<string, number>();
  const hour = hourAt(now);
  const off = weekday(today) > 4;
  for (const e of book.entries) {
    const age = between(e.day, today);
    if (age > 90) break;
    if (e.type !== 'out' || !e.cat || e.bill) continue;
    const size = paise ? Math.max(0, 1 - Math.abs(Math.log2(e.paise / paise)) / 2.5) : 0.5;
    const s = (0.25 + near(hourAt(e.time), hour)) * (0.35 + size) * (weekday(e.day) > 4 === off ? 1.2 : 1) * 0.985 ** age;
    score.set(e.cat, (score.get(e.cat) ?? 0) + s);
  }
  return [...book.cats.values()]
    .filter((c) => c.for === 'out' && !c.hidden)
    .toSorted((a, b) => (score.get(b.key) ?? 0) - (score.get(a.key) ?? 0) || a.order - b.order)
    .map((c) => c.key);
};

export interface Regular {
  name: string;
  cat: CatId;
  paise: Paise;
  acc?: string;
  times: number;
}
/** Things he buys again and again at about this time, for one tap: "Chai ₹20". At least three times in 45 days. */
export const regulars = (book: Book, now: number, today: Day, most = 4): Regular[] => {
  const found = new Map<string, Regular & { score: number }>();
  for (const e of book.entries) {
    const age = between(e.day, today);
    if (age > 45) break;
    if (e.type !== 'out' || !e.cat || !e.name || e.bill || e.shares || e.paidBy) continue;
    const id = `${plain(e.name)} ${e.paise}`;
    const r = found.get(id) ?? { name: e.name, cat: e.cat, paise: e.paise, ...(e.acc ? { acc: e.acc } : {}), times: 0, score: 0 };
    r.times++;
    r.score += (0.3 + near(hourAt(e.time), hourAt(now))) * 0.98 ** age;
    found.set(id, r);
  }
  return [...found.values()]
    .filter((r) => r.times >= 3)
    .toSorted((a, b) => b.score - a.score)
    .slice(0, most)
    .map(({ score: _, ...r }) => r);
};

/** Names he used before that start with, or contain, what he types. */
export const namesLike = (book: Book, text: string, most = 5): string[] => {
  const t = plain(text);
  if (!t) return [];
  const seen = new Map<string, { name: string; n: number }>();
  for (const e of book.entries) {
    if (!e.name) continue;
    const k = plain(e.name);
    if (k.includes(t)) seen.set(k, { name: seen.get(k)?.name ?? e.name, n: (seen.get(k)?.n ?? 0) + (k.startsWith(t) ? 100 : 1) });
  }
  return [...seen.values()]
    .toSorted((a, b) => b.n - a.n)
    .slice(0, most)
    .map((x) => x.name);
};

export interface Repeat {
  name: string;
  paise: Paise;
  cat?: CatId;
  acc?: string;
  /** The day it is expected next. */
  next: Day;
}
/** The same name and about the same amount, about a month apart, at least three times: probably a subscription he did not write down. */
export const hiddenSubs = (book: Book, today: Day): Repeat[] => {
  const known = new Set(book.bills.map((b) => plain(b.name)));
  const by = new Map<string, Keyed<Entry>[]>();
  for (const e of book.entries) if (e.type === 'out' && e.name && !e.bill && !known.has(plain(e.name))) by.set(plain(e.name), [...(by.get(plain(e.name)) ?? []), e]);
  return [...by.values()].flatMap((list) => {
    const [a, b, c] = list;
    if (!a || !b || !c || between(a.day, today) > 35) return [];
    const monthly = [between(b.day, a.day), between(c.day, b.day)].every((d) => d >= 26 && d <= 35);
    const same = [b, c].every((x) => Math.abs(x.paise - a.paise) <= a.paise * 0.1);
    // Something he buys more often than once a month is a habit, not a subscription
    const often = list.filter((x) => between(x.day, a.day) < 24).length > 1;
    return monthly && same && !often
      ? [{ name: a.name as string, paise: a.paise, ...(a.cat ? { cat: a.cat } : {}), ...(a.acc ? { acc: a.acc } : {}), next: addDays(a.day, 30) }]
      : [];
  });
};
