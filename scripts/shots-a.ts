import type { Page } from '@playwright/test';
import { type Shot, tap } from './shot.ts';

/** Types an amount on the pad and then taps more. */
const add =
  (amount: string, ...then: (string | RegExp)[]) =>
  async (p: Page): Promise<void> => {
    await tap('Add')(p);
    for (const k of amount)
      await p
        .locator('.pad')
        .getByRole('button', { name: k === '.' ? 'Point' : k, exact: true })
        .click();
    for (const name of then)
      await p
        .locator('.adding, .sheet, .line-over')
        .getByRole(typeof name === 'string' && ['Got', 'Moved'].includes(name) ? 'radio' : 'button', { name })
        .last()
        .click();
  };

const all =
  (...steps: ((p: Page) => Promise<unknown>)[]) =>
  async (p: Page): Promise<void> => {
    for (const step of steps) await step(p);
  };
/** A phone that has answered the questions and has no entries yet. */
const begin = (to: string) => (p: Page) =>
  p.evaluate(async (to) => {
    const { putAll } = await import('/src/data/store.ts' as string);
    await putAll([
      ['settings', 'me', { payday: 1, startedAt: 1, acc: 'bank' }],
      ['acc', 'bank', { name: 'Bank', type: 'bank', start: 24_000_00, since: '2027-01-19', order: 1 }],
      ['acc', 'cash', { name: 'Cash', type: 'cash', start: 500_00, since: '2027-01-19', order: 2 }],
    ]);
    (await import('/src/router.tsx' as string)).go(to);
  }, to);
const face = (name: string) => (p: Page) => p.locator('.split-who button', { hasText: name }).click();
const radio = (name: string) => (p: Page) => p.locator('.sheet').getByRole('radio', { name }).click();
/** Long names, big amounts and as many categories as he may have. */
const hard = (to: string) => (p: Page) =>
  p.evaluate(async (to) => {
    const day = '2027-01-19';
    const time = Date.parse('2027-01-19T18:16:00+05:30');
    const long = 'Pav bhaji and pulao at the corner';
    const { putAll } = await import('/src/data/store.ts' as string);
    await putAll([
      ...['Pets', 'Gifts for the family', 'Motorbike', 'Hostel', 'Festivals'].map((name, i) => [
        'cat',
        `h${i}`,
        { name, icon: ['paw', 'gift', 'bike', 'house', 'flower'][i], hue: 'teal', order: 20 + i, for: 'out' },
      ]),
      ...['Freelance work', 'Interest', 'Sold something'].map((name, i) => ['cat', `g${i}`, { name, icon: 'spark', hue: 'teal', order: 20 + i, for: 'in' }]),
      ['acc', 'bank', { name: 'State Bank of India, Rajkot', type: 'bank', start: 12_34_567_50, since: '2026-08-01', last4: '4821', order: 1 }],
      ['acc', 'card', { name: 'A credit card with a long name', type: 'card', start: -12_34_567_50, since: '2026-08-01', last4: '9034', order: 3 }],
      ['person', 'h', { name: 'Venkatanarasimharajuvaripeta' }],
      [
        'entry',
        'h1',
        {
          type: 'out',
          paise: 12_34_567_50,
          day,
          time,
          cat: 'h1',
          acc: 'bank',
          name: long,
          note: 'With everybody from the hostel, after the exams were over',
          shares: { h: 10_00_000_50 },
          from: 'bank',
          ref: '1',
        },
      ],
      ['entry', 'h2', { type: 'in', paise: 12_34_567_50, day, time, cat: 'g0', acc: 'card', name: long, from: 'hand' }],
      ['inbox', 'h3', { paise: 12_34_567_50, dir: 'in', day, time, who: 'TATA CONSULTANCY SERVICES LIMITED PAYROLL', via: 'sms' }],
    ]);
    (await import('/src/router.tsx' as string)).go(to);
  }, to);
const locked = (p: Page) =>
  p.evaluate(async () => {
    (await import('/src/device/lock.ts' as string)).isLocked.value = true;
  });
const sheetTap = (name: string) => (p: Page) => p.locator('.sheet').getByRole('button', { name, exact: true }).click();
/** The first questions, answered up to a page. */
const start =
  (page: number) =>
  async (p: Page): Promise<void> => {
    const pad = async (text: string): Promise<void> => {
      for (const k of text) await p.locator('.start > .pad').getByRole('button', { name: k, exact: true }).click();
    };
    const next = (): Promise<void> => p.locator('.foot .act').click();
    if (page > 1) await next();
    if (page > 2) {
      await pad('24500');
      await p.getByRole('button', { name: /^Cash/ }).click();
      await pad('800');
      await next();
    }
    if (page > 2)
      for (const [name, amount, day] of [
        ['Rent', '6500', 'The 5th'],
        ['Phone', '299', 'The 28th'],
      ] as const) {
        await p.getByRole('button', { name }).click();
        await digits(amount)(p);
        await sheetTap('Next')(p);
        await sheetTap(day)(p);
      }
    if (page > 3) await next();
    if (page > 4) await next();
  };
/** The server's answer about the key, because the pictures have no server. */
const hook =
  (state: object) =>
  async (p: Page): Promise<void> => {
    await p.route('**/api/hook', (r) => r.fulfill({ json: r.request().method() === 'POST' ? { key: 'q7Xn2vKc0RzT9mYbLw4HsJpE8dGfUa1iNoVx5CtQ3ZA', made: 1800275400000 } : state }));
    await tap('Try again')(p);
    await p.waitForTimeout(150);
  };
/** Another message, on top of the one of the sample. */
const inbox = (x: object) => (p: Page) =>
  p.evaluate(async (x) => {
    const time = Date.parse('2027-01-19T18:15:00+05:30');
    await (await import('/src/data/store.ts' as string)).put('inbox', 'b2', { day: '2027-01-19', time, via: 'sms', ...x });
  }, x);
const digits =
  (text: string) =>
  async (p: Page): Promise<void> => {
    for (const k of text) await p.locator('.sheet .pad').getByRole('button', { name: k, exact: true }).click();
  };
const search = (text: string) => (p: Page) => p.getByRole('textbox', { name: 'Search' }).fill(text);
const entry =
  (name: string) =>
  async (p: Page): Promise<void> => {
    await p.locator('.item', { hasText: name }).first().click();
    await p.locator('.one-big').waitFor();
  };
/** Screens of Chat A. */
export const SHOTS_A: Record<string, Shot> = {
  add: { path: '/', act: add('120'), still: true },
  'add-empty': { path: '/', act: add(''), still: true },
  'add-long': { path: '/', act: add('123456.50'), still: true },
  'add-wifi': { path: '/', act: add('589', /This is/), still: true },
  'add-got': { path: '/', at: '2027-01-30T18:20', act: add('38000', 'Got'), still: true },
  'add-refund': { path: '/', act: add('300', 'Got', 'Refund') },
  'add-moved': { path: '/', act: add('500', 'Moved'), still: true },
  'add-to': { path: '/', act: add('500', 'Moved', /^To/) },
  'add-day': { path: '/', act: add('120', 'Today') },
  'add-acc': { path: '/', act: add('120', 'Bank') },
  'add-more': { path: '/', act: add('120', 'More') },
  'add-spread': { path: '/', act: add('4000', 'Spread') },
  'add-friend': { path: '/', act: add('300', 'Got', 'From a friend') },
  'add-name': { path: '/', act: add('120', 'Name'), still: true },
  'hard-entries': { path: '/entries', long: true, act: hard('/entries') },
  'hard-one': { path: '/entries', long: true, act: hard('/entries/h1') },
  'hard-add': { path: '/', long: true, act: all(hard('/'), add('1234567.50')), still: true },
  'hard-more': { path: '/', long: true, act: all(hard('/'), add('1234567.50', 'More')) },
  'hard-moved': { path: '/', long: true, act: all(hard('/'), add('1234567.50', 'Moved')), still: true },
  'hard-got': { path: '/', long: true, act: all(hard('/'), add('300', 'Got')), still: true },
  'hard-accounts': { path: '/accounts', long: true, act: hard('/accounts') },
  'hard-friends': { path: '/friends', long: true, act: hard('/friends') },
  'hard-friend': { path: '/friends', long: true, act: hard('/friends/h') },
  'hard-inbox': { path: '/bank', long: true, act: hard('/bank') },
  lock: { path: '/', act: locked, still: true },
  'lock-out': { path: '/', act: all(locked, tap(/^Log in with/)) },
  start: { path: '/start', empty: true, still: true },
  'start-have': { path: '/start', empty: true, act: start(2), still: true },
  'start-bills': { path: '/start', empty: true, act: start(3), still: true },
  'start-bill': { path: '/start', empty: true, act: all(start(3), tap('Wi-Fi')) },
  'start-day': { path: '/start', empty: true, act: all(start(3), tap('Wi-Fi'), digits('589'), sheetTap('Next')) },
  'start-live': { path: '/start', empty: true, act: start(4), still: true },
  'start-number': { path: '/start', empty: true, act: start(5), still: true },
  bank: { path: '/bank', act: hook({ made: null, used: null }) },
  'bank-steps': { path: '/bank', act: all(hook({ made: null, used: null }), tap('Make a key'), (p) => p.getByText('The message', { exact: true }).waitFor()) },
  'bank-used': {
    path: '/bank',
    act: all(hook({ made: 1799692200000, used: 1800275400000 }), (p) =>
      p.getByLabel('A message of your bank').fill('Sent Rs.90.00 From HDFC Bank A/C *4821 To CHAI POINT On 19/01/27 Ref 701918273645'),
    ),
  },
  'inbox-twin': { path: '/', act: inbox({ paise: 145_00, dir: 'out', who: 'ZEPTO' }) },
  'inbox-in': { path: '/', act: inbox({ paise: 38_000_00, dir: 'in', who: 'ACME Labs' }) },
  'inbox-cash': { path: '/', act: inbox({ paise: 2_000_00, dir: 'out', cash: true, last4: '4821' }) },
  'inbox-more': { path: '/', act: all(inbox({ paise: 589_00, dir: 'out', who: 'Jio Fiber' }), tap('Other')) },
  accounts: { path: '/accounts' },
  'accounts-new': { path: '/accounts/new', still: true },
  account: { path: '/accounts/bank' },
  'account-card': { path: '/accounts/card' },
  'account-kind': { path: '/accounts/card', act: tap(/^Kind/) },
  'check-card': { path: '/', at: '2027-01-10T11:00' },
  check: { path: '/accounts/bank', act: all(tap('Check the balance'), digits('105750')) },
  'check-empty': { path: '/accounts/cash', act: tap('Check the balance') },
  split: { path: '/', act: all(add('1200', 'Split'), face('Ravi'), face('Meera'), face('Dev')) },
  'split-own': { path: '/', act: all(add('1200', 'Split'), face('Ravi'), face('Meera'), radio('Own amounts'), face('Dev')) },
  'split-they': { path: '/', act: all(add('1200', 'Split'), radio('They paid'), face('Dev')) },
  'split-new': { path: '/', act: all(add('1200', 'Split'), (p) => p.locator('.sheet .pill', { hasText: 'Friend' }).click()) },
  'add-split': { path: '/', act: all(add('1200', 'Split'), face('Ravi'), face('Meera'), tap('Done')), still: true },
  friends: { path: '/friends' },
  'friends-empty': { path: '/friends', empty: true, act: begin('/friends') },
  friend: { path: '/friends/dev' },
  'friend-even': { path: '/friends/meera' },
  'friend-settle': { path: '/friends/ravi', act: tap('Settle') },
  entries: { path: '/entries' },
  'entries-find': { path: '/entries', act: search('chai') },
  'entries-none': { path: '/entries', act: search('nothing like this') },
  'entries-empty': { path: '/entries', empty: true, act: begin('/entries') },
  'entries-filter': { path: '/entries', act: all(tap('Filter'), (p) => p.locator('.sheet').getByRole('button', { name: 'Food' }).click()) },
  'entries-asked': {
    path: '/charts',
    act: (p) => p.evaluate(async () => (await import('/src/ui.ts' as string)).showEntries({ cats: ['food'], from: '2027-01-01', to: '2027-01-31' })),
  },
  one: { path: '/entries', act: entry('Dinner with friends') },
  'one-bill': { path: '/entries', act: entry('Cloud storage') },
  'one-move': { path: '/entries', act: entry('To Fixed deposit') },
  'one-friend': { path: '/entries', act: entry('From Meera') },
  'one-amount': { path: '/entries', act: all(entry('Vegetables'), tap(/Change the amount/)) },
  'one-day': { path: '/entries', act: all(entry('Vegetables'), tap(/^When/)) },
  'one-gone': { path: '/entries/nothing' },
};
