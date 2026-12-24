/** Everything he can do with his money, in one place. Screens call these and never build a record themselves. */
import { now, today } from '../device/clock.ts';
import { tick } from '../device/tick.ts';
import { say } from '../kit/toast.tsx';
import { type Bill, balances, type Cat, type Day, type Entry, type Inbox, type Keyed, money, type Paise, type Person, plain, type Regular, type Write } from '../money/index.ts';
import { idOf, newKey } from './records.ts';
import { book, get, patch, put, putAll, records, remove } from './store.ts';

const bare = <T extends object>({ key: _, ...rest }: Keyed<T>): T => rest as unknown as T;

/** Saves and gives back the key. `time` and `day` are now, if they are not given. */
export const addEntry = (e: Omit<Entry, 'day' | 'time' | 'from'> & Partial<Pick<Entry, 'day' | 'time' | 'from'>>): string => {
  const key = newKey(now());
  void put('entry', key, { day: today(), time: now(), from: 'hand', ...e });
  tick();
  return key;
};
/** The usual way: saves, says so, and offers a way back. */
export const addAndSay = (e: Parameters<typeof addEntry>[0], what: string): string => {
  const key = addEntry(e);
  say(`${money(e.paise)} ${what}`, () => void remove(['entry', key]));
  return key;
};
export const addRegular = (r: Regular, acc: string): string =>
  addAndSay({ type: 'out', paise: r.paise, cat: r.cat, name: r.name, acc: r.acc ?? acc, from: 'regular' }, `for ${r.name}`);
/** `undefined` takes a field out. */
export const changeEntry = (key: string, part: Partial<Entry>): void => {
  const old = get('entry', key);
  if (!old) return;
  const next = { ...old, ...part } as Record<string, unknown>;
  for (const [k, v] of Object.entries(next)) if (v === undefined) delete next[k];
  void put('entry', key, next as unknown as Entry);
};
export const deleteEntry = (key: string): void => {
  const old = get('entry', key);
  if (!old) return;
  void remove(['entry', key]);
  say(`${money(old.paise)} deleted`, () => void put('entry', key, old));
};

/** The same name twice is the same friend. One that was hidden comes back. */
export const addPerson = (name: string): string => {
  const clean = name.trim().replace(/\s+/g, ' ');
  const old = [...book.value.people.values()].find((p) => plain(p.name) === plain(clean));
  if (old?.hidden) void patch('person', old.key, { hidden: undefined } as Partial<Person>);
  if (old) return old.key;
  const key = newKey(now());
  void put('person', key, { name: clean });
  return key;
};

/**
 * He looked at an account and it shows `real`. With `fix` the difference becomes one entry, so the balance is right again.
 * That entry is a repair: not in the charts and not in the daily spending.
 */
export const checkBalance = (acc: string, real: Paise, fix: boolean): void => {
  const app = balances(book.value).get(acc) ?? 0;
  const off = real - app;
  const [check, entry] = [`${today()}:${acc}`, newKey(now())];
  const before = get('check', check);
  void putAll([
    ['check', check, { real, app, time: now() }],
    ...(fix && off
      ? [
          [
            'entry',
            entry,
            { type: off < 0 ? 'out' : 'in', paise: Math.abs(off), cat: off < 0 ? 'other' : 'extra', acc, name: 'Not written down', day: today(), time: now(), from: 'check' },
          ] as const,
        ]
      : []),
  ]);
  tick();
  if (!fix || !off) say('It fits');
  else
    say(`${money(Math.abs(off))} added, now it fits`, () => {
      void remove(['entry', entry]);
      if (before) void put('check', check, before);
      else void remove(['check', check]);
    });
};

/** Marks one due day as paid, or a salary as arrived. The amount can be another one than planned. */
export const payBill = (bill: Keyed<Bill>, due: Day, paise = bill.paise): string => {
  const income = bill.kind === 'in';
  return addAndSay(
    { type: income ? 'in' : 'out', paise, cat: bill.cat, acc: bill.acc, name: bill.name, bill: bill.key, due, from: 'bill' },
    income ? 'came in' : `for ${bill.name}`,
  );
};
export const skipBill = (bill: Keyed<Bill>, due: Day): void => {
  void put('bill', bill.key, { ...bare(bill), skipped: [...(bill.skipped ?? []), due] });
  say(`${bill.name} skipped once`, () => void put('bill', bill.key, bare(bill)));
};

/** A bank message becomes an entry. The bank's number is the key, so the same payment can never be there twice. */
export const takeInbox = (x: Keyed<Inbox>, e: Pick<Entry, 'cat' | 'acc'> & Partial<Entry>): void => {
  const key = x.ref ?? newKey(now());
  void putAll([['entry', key, { type: x.dir, paise: x.paise, day: x.day, time: x.time, from: 'bank', ...(x.who ? { name: x.who } : {}), ...(x.ref ? { ref: x.ref } : {}), ...e }]]);
  void remove(['inbox', x.key]);
  tick();
  say(`${money(x.paise)} ${x.who ? `${x.dir === 'in' ? 'from' : 'for'} ${x.who}` : 'added'}`, () => {
    void remove(['entry', key]);
    void put('inbox', x.key, bare(x));
  });
};
/** He wrote this payment down himself. The entry gets the number of the bank, so it is there once and stays once. */
export const joinInbox = (x: Keyed<Inbox>, old: Keyed<Entry>): void => {
  void putAll([['entry', old.key, { ...bare(old), ...(x.ref ? { ref: x.ref } : {}), ...(old.name || !x.who ? {} : { name: x.who }) }]]);
  void remove(['inbox', x.key]);
  tick();
  say('Counted once', () => {
    void put('entry', old.key, bare(old));
    void put('inbox', x.key, bare(x));
  });
};
export const dropInbox = (x: Keyed<Inbox>): void => {
  void remove(['inbox', x.key]);
  say('Ignored', () => void put('inbox', x.key, bare(x)));
};
/** True when he already wrote this payment down himself. */
export const known = (ref: string): boolean => {
  const r = records.value.get(idOf('entry', ref));
  return !!r && !r.gone;
};

/** Changes a category. The ones the app starts with have no record until then, so the whole category is written. `undefined` takes a field out. */
export const changeCat = (key: string, part: { [K in keyof Cat]?: Cat[K] | undefined }): void => {
  const old = book.value.cats.get(key);
  if (!old) return;
  const next = { ...bare(old), ...part } as Record<string, unknown>;
  for (const [k, v] of Object.entries(next)) if (v === undefined) delete next[k];
  void put('cat', key, next as unknown as Cat);
};

/** Writes what he decided on payday, all of it or nothing, and gives back a way to undo it. */
export const writePayday = (writes: readonly Write[]): (() => void) => {
  const before = writes.map((w) => [w.kind, w.key, records.value.get(idOf(w.kind, w.key))] as const);
  void putAll(writes.flatMap((w) => (w.data ? [[w.kind, w.key, w.data] as never] : [])));
  void remove(...writes.flatMap((w) => (w.data ? [] : [[w.kind, w.key] as [typeof w.kind, string]])));
  tick();
  return () => {
    for (const [kind, key, old] of before) {
      if (old && !old.gone) void put(kind, key, old.data as never);
      else void remove([kind, key]);
    }
  };
};
