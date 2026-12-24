import { CATS } from './start.ts';
import type { Book, Keyed, Kind, Kinds, Settings } from './types.ts';

/** A record as the phone keeps it. `gone` is a deleted one, it stays as a note for the other devices. */
export interface Rec<K extends Kind = Kind> {
  id: string;
  kind: K;
  key: string;
  data: Kinds[K];
  /** When it was changed, in ms. */
  at: number;
  gone?: true;
}
export const START_SETTINGS: Settings = { payday: 1 };

/** Turns records into the book that every rule and every screen reads. */
export const bookOf = (records: Iterable<Rec>): Book => {
  const lists = new Map<Kind, Keyed<unknown>[]>();
  let settings = START_SETTINGS;
  for (const r of records) {
    if (r.gone) continue;
    if (r.kind === 'settings') settings = { ...START_SETTINGS, ...(r.data as Settings) };
    else {
      const list = lists.get(r.kind);
      const item = { ...r.data, key: r.key };
      if (list) list.push(item);
      else lists.set(r.kind, [item]);
    }
  }
  const all = <K extends Kind>(kind: K): Keyed<Kinds[K]>[] => (lists.get(kind) ?? []) as Keyed<Kinds[K]>[];
  const mapOf = <T>(list: readonly Keyed<T>[]): ReadonlyMap<string, Keyed<T>> => new Map(list.map((x) => [x.key, x]));
  const byOrder = <T extends { order: number }>(a: T, b: T): number => a.order - b.order;
  const cats = new Map(Object.entries(CATS).map(([key, c]) => [key, { ...c, key }]));
  for (const c of all('cat')) cats.set(c.key, c);
  return {
    entries: all('entry').toSorted((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : b.time - a.time || (a.key < b.key ? 1 : -1))),
    cats: new Map([...cats].toSorted((a, b) => byOrder(a[1], b[1]))),
    accs: mapOf(all('acc').toSorted(byOrder)),
    bills: all('bill'),
    goals: all('goal').toSorted(byOrder),
    people: mapOf(all('person').toSorted((a, b) => a.name.localeCompare(b.name))),
    inbox: all('inbox').toSorted((a, b) => b.time - a.time),
    checks: all('check').toSorted((a, b) => b.time - a.time),
    plans: mapOf(all('plan')),
    settings,
  };
};
