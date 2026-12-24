import { computed, signal } from '@preact/signals';
import { now } from '../device/clock.ts';
import { bookOf, type Kind, type Kinds, type Rec } from '../money/index.ts';
import { allRecords, saveMine, waitingIds } from './db.ts';
import { fromWire, idOf, type Wire } from './records.ts';

/** Every record on this phone, deleted ones too. Screens read from here or from `book`. */
export const records = signal<ReadonlyMap<string, Rec>>(new Map());
export const book = computed(() => bookOf(records.value.values()));
export const settings = computed(() => book.value.settings);
/** Changes the server does not have yet. */
export const waiting = signal<ReadonlySet<string>>(new Set());

export const load = async (): Promise<void> => {
  const [all, ids] = await Promise.all([allRecords(), waitingIds()]);
  records.value = new Map(all.map((r) => [r.id, r]));
  waiting.value = new Set(ids);
};

/** Called after every change, so `sync.ts` can send it. */
let changed: () => void = () => {};
export const onChange = (tell: () => void): void => {
  changed = tell;
};

/** Called when the phone could not save. The change is still in the app and goes to the server. */
let trouble: () => void = () => {};
export const onTrouble = (tell: () => void): void => {
  trouble = tell;
};

const write = (list: Rec[]): Promise<unknown> => {
  records.value = new Map([...records.value, ...list.map((r) => [r.id, r] as const)]);
  waiting.value = new Set([...waiting.value, ...list.map((r) => r.id)]);
  const saved = saveMine(list);
  saved.then(changed, () => {
    trouble();
    changed();
  });
  return saved;
};
/** Always later than the edit before, even if the phone's clock was turned back. */
const stamp = (id: string): number => Math.max(now(), (records.value.get(id)?.at ?? 0) + 1);

export const put = <K extends Kind>(kind: K, key: string, data: Kinds[K]): Promise<unknown> => {
  const id = idOf(kind, key);
  return write([{ id, kind, key, data, at: stamp(id) } as Rec]);
};
/** One record, or nothing when it does not exist or was deleted. */
export const get = <K extends Kind>(kind: K, key: string): Kinds[K] | undefined => {
  const r = records.value.get(idOf(kind, key));
  return r && !r.gone ? (r.data as Kinds[K]) : undefined;
};
/** Many records in one step. All of them are saved, or none. */
export const putAll = (list: readonly { [K in Kind]: readonly [kind: K, key: string, data: Kinds[K]] }[Kind][]): Promise<unknown> =>
  write(list.map(([kind, key, data]) => ({ id: idOf(kind, key), kind, key, data, at: stamp(idOf(kind, key)) }) as Rec));
/** Changes some fields. A field that is `undefined` is taken out. */
export const patch = <K extends Kind>(kind: K, key: string, part: Partial<Kinds[K]>): Promise<unknown> => {
  const data = { ...(get(kind, key) ?? {}), ...part } as Record<string, unknown>;
  for (const [k, v] of Object.entries(data)) if (v === undefined) delete data[k];
  return put(kind, key, data as unknown as Kinds[K]);
};
/** Deleted records stay as a note, or the other phone would bring them back. */
export const remove = (...list: [kind: Kind, key: string][]): Promise<unknown> =>
  write(
    list.flatMap(([kind, key]) => {
      const old = records.value.get(idOf(kind, key));
      return old && !old.gone ? [{ ...old, at: stamp(old.id), gone: true } as Rec] : [];
    }),
  );

/**
 * News from the server. Gives back everything that is not older than ours, also what we have already:
 * if the phone could not save it the last time, it is saved now.
 */
export const takeNews = (news: readonly Wire[]): Rec[] => {
  const mine = (id: string): number => records.value.get(id)?.at ?? -1;
  const good = news.map(fromWire).filter((r): r is Rec => r !== null && r.at >= mine(r.id));
  const fresh = good.filter((r) => r.at > mine(r.id));
  if (fresh.length) records.value = new Map([...records.value, ...fresh.map((r) => [r.id, r] as const)]);
  return good;
};
