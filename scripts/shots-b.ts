import type { Page } from '@playwright/test';
import type { Kind, Kinds } from '../src/money/index.ts';
import { type Shot, tap } from './shot.ts';

/** Writes records into the sample before the picture, the same way a screen does. `undefined` takes a field out. */
const change =
  (list: { [K in Kind]: readonly [K, string, Partial<Kinds[K]>] }[Kind][], to?: string) =>
  async (p: Page): Promise<void> => {
    await p.evaluate(
      async ([all, path]) => {
        const { patch, load } = (await import('/src/data/store.ts' as string)) as {
          patch: (kind: string, key: string, part: object) => Promise<unknown>;
          load: () => Promise<void>;
        };
        // A new phone: what the picture before has written must not be in it
        if (path) {
          await ((await import('/src/data/db.ts' as string)) as { forgetPhone: () => Promise<void> }).forgetPhone();
          await load();
        }
        for (const [kind, key, part] of all) await patch(kind, key, Object.fromEntries(Object.entries(part).map(([k, v]) => [k, v === null ? undefined : v])));
        if (path) ((await import('/src/router.tsx' as string)) as { go: (to: string) => void }).go(path);
      },
      [list, to] as const,
    );
    await p.waitForTimeout(150);
  };
const bank = (start: number, since = '2027-01-01'): Kinds['acc'] => ({ name: 'Bank', type: 'bank', start, since, order: 1 });

const spend = (day: string, paise: number): Kinds['entry'] => ({ type: 'out', paise, day, time: Date.parse(`${day}T13:00:00+05:30`), cat: 'food', acc: 'bank', from: 'hand' });
/** The first day after Start. */
const fresh: Parameters<typeof change>[0] = [
  ['acc', 'bank', bank(12_400_00, '2027-01-18')],
  ['settings', 'me', { payday: 1, startedAt: 1_800_000_000_000 }],
];

const someBill = (more: Partial<Kinds['bill']>): Kinds['bill'] => ({
  name: 'Bill',
  paise: 500_00,
  kind: 'bill',
  cat: 'bills',
  acc: 'bank',
  every: { n: 1, unit: 'month' },
  first: '2027-01-20',
  ...more,
});
/** Three payments a month apart that nobody wrote down as a bill. */
const hidden: Parameters<typeof change>[0] = ['2026-11-22', '2026-12-22', '2027-01-21'].map(
  (d, i) => ['entry', `h${i}`, { ...spend(d, 299_00), name: 'Prime Video', cat: 'fun' }] as const,
);

/** Screens of Chat B. */
export const SHOTS_B: Record<string, Shot> = {
  today: { path: '/' },
  'today-careful': { path: '/', mood: 'careful' },
  'today-over': { path: '/', mood: 'over' },
  'today-payday': { path: '/', at: '2027-02-01T09:00' },
  'today-last': { path: '/', at: '2027-01-31T20:30' },
  'today-feb': { path: '/', at: '2027-02-28T10:05' },
  'today-first': {
    path: '/',
    empty: true,
    act: change(
      [
        ['acc', 'bank', bank(12_400_00, '2027-01-19')],
        ['settings', 'me', { payday: 1, startedAt: 1_800_000_000_000 }],
      ],
      '/',
    ),
  },
  'today-zero': {
    path: '/',
    empty: true,
    act: change(
      [
        ['acc', 'bank', bank(0, '2027-01-19')],
        ['settings', 'me', { payday: 5, startedAt: 1_800_000_000_000 }],
      ],
      '/',
    ),
  },
  'today-huge': {
    path: '/',
    at: '2027-01-31T18:20',
    empty: true,
    act: change(
      [
        ['acc', 'bank', bank(12_34_567_00)],
        ['settings', 'me', { payday: 1, startedAt: 1 }],
        ['entry', 'x', { type: 'out', paise: 2_40_000_00, day: '2027-01-12', time: 1, cat: 'shopping', name: 'Pav bhaji and pulao at the corner', acc: 'bank', from: 'hand' }],
      ],
      '/',
    ),
  },
  'today-bill': { path: '/', act: tap(/Music/) },
  charts: { path: '/charts' },
  'charts-over': { path: '/charts', mood: 'over', at: '2027-01-24T12:00' },
  'charts-held': {
    path: '/charts',
    act: async (p) => {
      await p.getByRole('button', { name: /^Saturday 16 January/ }).click();
      await p.getByRole('button', { name: 'Show Kept each month as list' }).click();
      await p.locator('.chart.hold').hover({ position: { x: 130, y: 60 } });
    },
  },
  'charts-first': { path: '/charts', at: '2027-02-01T09:00' },
  'charts-before': { path: '/charts', act: tap('Month before') },
  'charts-payday5': { path: '/charts', act: change([['settings', 'me', { payday: 5 }]]) },
  'charts-new': { path: '/charts', empty: true, act: change([...fresh, ['entry', 'x', spend('2027-01-18', 120_00)]], '/charts') },
  'charts-none': { path: '/charts', empty: true, act: change(fresh, '/charts') },
  // Only bills, a refund bigger than the spending, a month that ended with a minus
  'charts-odd': {
    path: '/charts',
    empty: true,
    act: change(
      [
        ['acc', 'bank', bank(20_000_00, '2026-11-01')],
        ['settings', 'me', { payday: 1, startedAt: 1 }],
        ['entry', 'a', { ...spend('2026-11-03', 9_500_00), cat: 'home', bill: 'rent', due: '2026-11-03' }],
        ['entry', 'b', { ...spend('2026-12-05', 2_400_00), cat: 'shopping' }],
        ['entry', 'c', { ...spend('2027-01-04', 900_00), cat: 'food' }],
        ['entry', 'd', { ...spend('2027-01-10', 2_400_00), type: 'in', cat: 'shopping', refund: true }],
        ['entry', 'e', { ...spend('2026-12-01', 1_500_00), type: 'in', cat: 'pocket' }],
      ],
      '/charts',
    ),
  },
  plan: { path: '/plan' },
  'plan-over': { path: '/plan', mood: 'over', act: change([['settings', 'me', { limit: 20_000_00 }]]) },
  'plan-before': { path: '/plan', at: '2027-02-01T09:00' },
  'plan-none': { path: '/plan', empty: true, act: change(fresh, '/plan') },
  'plan-months': { path: '/plan', act: tap('January') },
  limits: { path: '/limits' },
  bills: {
    path: '/bills',
    at: '2027-01-29T10:00',
    act: change([
      ['bill', 'dentist', someBill({ name: 'Honest Broadband and Television', paise: 1_249_50, first: '2027-01-26' })],
      ['bill', 'pocket', someBill({ name: 'Pocket money', kind: 'in', cat: 'pocket', paise: 2_000_00, first: '2027-01-28' })],
      ['bill', 'old', someBill({ name: 'Netflix', kind: 'sub', cat: 'fun', ended: true })],
      ...hidden,
    ]),
  },
  'bills-none': { path: '/bills', empty: true, act: change(fresh, '/bills') },
  'bill-new': { path: '/bills/new' },
  'bill-one': { path: '/bills/spotify' },
  'bill-every': { path: '/bills/new', act: tap(/^Repeats/) },
  'bill-remind': { path: '/bills/new', act: tap(/^Reminder/) },
  'limits-none': { path: '/limits', empty: true, act: change(fresh, '/limits') },
  'limits-pad': { path: '/limits', act: tap(/^Food/) },
  goals: {
    path: '/goals',
    act: change([
      ['goal', 'phone', { name: 'New phone for my mother', icon: 'phone', paise: 24_999_00, order: 3 }],
      ['goal', 'bike', { name: 'Bike', icon: 'bike', paise: 9_000_00, order: 4, done: true }],
    ]),
  },
  'goals-none': { path: '/goals', empty: true, act: change(fresh, '/goals') },
  'goal-new': { path: '/goals/new' },
  'goal-one': { path: '/goals/laptop' },
  'goal-late': { path: '/goals/goa', act: change([['goal', 'goa', { by: '2027-01-30' }]]) },
  'goal-reached': { path: '/goals/goa', act: change([['goal', 'goa', { paise: 9_000_00 }]]) },
  'goal-aside': { path: '/goals/laptop', act: tap('Set aside') },
  'goal-icon': { path: '/goals/laptop', act: tap(/^Picture/) },
  payday: { path: '/payday', at: '2027-02-01T12:00' },
  'payday-open': { path: '/payday', at: '2027-02-01T09:00' },
  'payday-again': {
    path: '/payday',
    at: '2027-02-09T10:30',
    act: change([
      ['plan', '2027-02-01', { got: 38_000_00, live: 22_000_00, time: 1 }],
      ['entry', 'more', { ...spend('2027-02-05', 4_000_00), type: 'in', cat: 'extra', name: 'Logo work' }],
    ]),
  },
  'payday-none': { path: '/payday', empty: true, act: change(fresh, '/payday') },
  'payday-aside': { path: '/payday', at: '2027-02-01T10:30', act: tap(/^Set aside/) },
  'payday-bills': { path: '/payday', at: '2027-02-01T10:30', act: tap(/^Bills/) },
  'payday-live': { path: '/payday', at: '2027-02-01T10:30', act: tap('Change') },
  settings: { path: '/settings' },
  'settings-payday': { path: '/settings', act: tap(/^Payday/) },
  'settings-out': { path: '/settings', act: tap('Log out') },
  categories: {
    path: '/settings/categories',
    act: change([
      ['cat', 'pets', { name: 'Pets and their doctor bills', icon: 'paw', hue: 'lime', order: 9, for: 'out' }],
      ['cat', 'gone', { name: 'Hostel', icon: 'house', hue: 'grey', order: 10, for: 'out', hidden: true }],
    ]),
  },
  category: { path: '/settings/categories/food' },
  'category-new': { path: '/settings/categories/new' },
  reminders: { path: '/settings/reminders', act: change([['settings', 'me', { remind: { on: false, bills: true, evening: '21:00' } }]]) },
};
