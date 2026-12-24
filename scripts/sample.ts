/**
 * An invented person with a first job, never anybody's own numbers. For development, tests and pictures.
 * The same day and mood always give the same data.
 */
import { addDays, type Bill, type Day, duesOf, type Entry, type Kind, type Kinds, msOf, periodOf, type Rec, shiftPeriod, weekday } from '../src/money/index.ts';

const dice = (seed: number) => (): number => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export type SampleMood = 'calm' | 'careful' | 'over';
const PAYDAY = 1;
const SALARY = 38_000_00;

/** `until` is today. Today's own entries are in it up to `hour`. */
export const sample = (until: Day, mood: SampleMood = 'calm', hour = 19): Rec[] => {
  const roll = dice(7);
  const list: Rec[] = [];
  const rec = <K extends Kind>(kind: K, key: string, data: Kinds[K], at = 1): void => void list.push({ id: `${kind}:${key}`, kind, key, data, at } as Rec);
  const from = shiftPeriod(periodOf(until, PAYDAY), -5, PAYDAY).from;
  const here = periodOf(until, PAYDAY);
  let n = 0;
  const add = (day: Day, clock: string, e: Omit<Entry, 'day' | 'time' | 'from'> & { from?: Entry['from'] }): void => {
    const time = msOf(day, clock);
    if (day > until || (day === until && Number(clock.slice(0, 2)) >= hour)) return;
    rec('entry', `s${String(n++).padStart(5, '0')}`, { from: 'hand', ...e, day, time }, time);
  };

  rec('settings', 'me', { name: 'Asha', payday: PAYDAY, keep: 5_000_00, limit: 14_000_00, startedAt: 1, small: 100_00, acc: 'bank' });
  rec('acc', 'bank', { name: 'Bank', type: 'bank', start: 21_400_00, since: from, last4: '4821', order: 1 });
  rec('acc', 'cash', { name: 'Cash', type: 'cash', start: 1_200_00, since: from, order: 2 });
  rec('acc', 'card', { name: 'Credit card', type: 'card', start: 0, since: from, last4: '9034', order: 3 });
  rec('acc', 'fd', { name: 'Fixed deposit', type: 'save', start: 50_000_00, since: from, order: 4 });
  rec('cat', 'food', { name: 'Food', icon: 'bowl', hue: 'coral', order: 1, for: 'out', limit: 5_500_00 });
  rec('cat', 'travel', { name: 'Travel', icon: 'route', hue: 'blue', order: 2, for: 'out', limit: 2_500_00 });
  rec('cat', 'shopping', { name: 'Shopping', icon: 'bag', hue: 'violet', order: 4, for: 'out', limit: 3_000_00 });
  rec('cat', 'fun', { name: 'Fun', icon: 'ticket', hue: 'pink', order: 6, for: 'out', limit: 2_000_00 });
  for (const [k, name] of [
    ['ravi', 'Ravi'],
    ['meera', 'Meera'],
    ['dev', 'Dev'],
  ] as const)
    rec('person', k, { name });

  const bills: [string, Bill][] = [
    ['salary', { name: 'Salary', paise: SALARY, kind: 'in', cat: 'salary', acc: 'bank', every: { n: 1, unit: 'month' }, first: from }],
    ['rent', { name: 'Room rent', paise: 9_500_00, kind: 'bill', cat: 'home', acc: 'bank', every: { n: 1, unit: 'month' }, first: addDays(from, 4), remind: 1 }],
    ['wifi', { name: 'Wi-Fi', paise: 589_00, kind: 'bill', cat: 'bills', acc: 'bank', every: { n: 1, unit: 'month' }, first: addDays(from, 23), remind: 2 }],
    ['phone', { name: 'Phone recharge', paise: 859_00, kind: 'bill', cat: 'bills', acc: 'bank', every: { n: 3, unit: 'month' }, first: addDays(from, 27), remind: 2 }],
    ['spotify', { name: 'Music', paise: 119_00, kind: 'sub', cat: 'fun', acc: 'card', every: { n: 1, unit: 'month' }, first: addDays(from, 20), remind: 2 }],
    ['cloud', { name: 'Cloud storage', paise: 75_00, kind: 'sub', cat: 'bills', acc: 'card', every: { n: 1, unit: 'month' }, first: addDays(from, 9) }],
    ['gym', { name: 'Gym', paise: 1_200_00, kind: 'bill', cat: 'health', acc: 'bank', every: { n: 1, unit: 'month' }, first: addDays(from, 11), remind: 1 }],
  ];
  for (const [k, b] of bills) {
    rec('bill', k, b);
    for (const due of duesOf(b, from, until))
      add(due, '10:05', { type: b.kind === 'in' ? 'in' : 'out', paise: b.paise, cat: b.cat, acc: b.acc, name: b.name, bill: k, due, from: 'bill' });
  }
  rec('goal', 'laptop', { name: 'Laptop', icon: 'laptop', paise: 70_000_00, by: addDays(until, 160), order: 1 });
  rec('goal', 'goa', { name: 'Goa trip', icon: 'route', paise: 15_000_00, by: addDays(until, 75), order: 2 });

  const pick = <T>(x: readonly T[]): T => x[Math.floor(roll() * x.length)] as T;
  for (let day = from; day <= until; day = addDays(day, 1)) {
    const off = weekday(day) > 4;
    const now = day >= here.from;
    const much = now && mood !== 'calm' ? (mood === 'careful' ? 1.7 : 2.8) : 1;
    if (!off) {
      add(day, '09:10', { type: 'out', paise: 30_00, cat: 'travel', acc: 'bank', name: 'Metro' });
      if (roll() < 0.86) add(day, '11:20', { type: 'out', paise: 20_00, cat: 'food', acc: 'cash', name: 'Chai' });
      if (roll() < 0.7) add(day, '13:15', { type: 'out', paise: pick([80_00, 90_00, 120_00]), cat: 'food', acc: 'bank', name: 'Lunch' });
      if (roll() < 0.6) add(day, '16:45', { type: 'out', paise: 20_00, cat: 'food', acc: 'cash', name: 'Chai' });
      add(day, '18:35', { type: 'out', paise: 30_00, cat: 'travel', acc: 'bank', name: 'Metro' });
    } else {
      if (roll() < 0.6 * much)
        add(day, '13:40', {
          type: 'out',
          paise: Math.round(pick([240_00, 310_00, 420_00, 560_00]) * much),
          cat: 'food',
          acc: 'bank',
          name: pick(['Biryani', 'Dosa and coffee', 'Pav bhaji']),
        });
      if (roll() < 0.3) add(day, '18:20', { type: 'out', paise: pick([250_00, 320_00, 450_00]), cat: 'fun', acc: 'card', name: pick(['Movie', 'Bowling']) });
    }
    if (roll() < 0.16)
      add(day, '17:30', { type: 'out', paise: pick([145_00, 210_00, 385_00]), cat: 'home', acc: 'bank', name: pick(['Vegetables', 'Kirana store', 'Milk and bread']) });
    if (roll() < 0.1) add(day, '18:50', { type: 'out', paise: pick([95_00, 140_00, 180_00]), cat: 'travel', acc: 'bank', name: 'Bike taxi' });
    if (roll() < 0.045 * much)
      add(day, '15:05', {
        type: 'out',
        paise: Math.round(pick([499_00, 799_00, 1_299_00]) * much),
        cat: 'shopping',
        acc: 'card',
        name: pick(['Shirt', 'Headphones', 'Running shoes']),
      });
    if (roll() < 0.03) add(day, '12:10', { type: 'out', paise: pick([120_00, 260_00]), cat: 'health', acc: 'bank', name: 'Medicines' });
    if (roll() < 0.025) add(day, '16:00', { type: 'out', paise: pick([60_00, 350_00]), cat: 'study', acc: 'bank', name: 'Book store' });
    if (day.endsWith('-02')) {
      add(day, '10:30', { type: 'save', paise: 6_000_00, goal: 'laptop' });
      add(day, '10:31', { type: 'save', paise: 1_500_00, goal: 'goa' });
      add(day, '10:40', { type: 'move', paise: 2_000_00, acc: 'bank', to: 'cash' });
      add(day, '10:45', { type: 'move', paise: 1_800_00, acc: 'bank', to: 'card' });
    }
    if (day.endsWith('-03')) add(day, '11:00', { type: 'move', paise: 3_000_00, acc: 'bank', to: 'fd' });
  }
  const back = (d: number): Day => addDays(until, -d);
  add(back(3), '18:05', { type: 'out', paise: 1_200_00, cat: 'food', acc: 'bank', name: 'Dinner with friends', shares: { ravi: 300_00, meera: 300_00, dev: 300_00 } });
  add(back(2), '09:30', { type: 'got', paise: 300_00, acc: 'bank', person: 'meera' });
  add(back(6), '17:45', { type: 'out', paise: 260_00, cat: 'fun', name: 'Movie tickets', paidBy: 'dev' });
  add(back(9), '12:30', { type: 'in', paise: 1_500_00, cat: 'extra', acc: 'bank', name: 'Logo work' });
  rec('inbox', 'b1', { paise: 645_00, dir: 'out', day: until, time: msOf(until, '18:12'), who: 'Supermarket', last4: '4821', ref: '702918273645', via: 'sms' });
  rec('check', `${back(5)}:bank`, { real: 0, app: 0, time: msOf(back(5), '20:00') });
  rec('check', `${back(12)}:cash`, { real: 0, app: 0, time: msOf(back(12), '20:00') });
  return list;
};
