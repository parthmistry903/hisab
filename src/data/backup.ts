import { signal } from '@preact/signals';
import { now, today } from '../device/clock.ts';
import { giveFile } from '../device/share.ts';
import type { Kind, Rec } from '../money/index.ts';
import { getMeta, saveMine, setMeta } from './db.ts';
import { fromWire, KINDS, toWire, type Wire } from './records.ts';
import { putAll, records, waiting } from './store.ts';
import { sync } from './sync.ts';

/** One file with every record, deleted ones too, so an old phone can never bring them back. Plain JSON, readable without this app. */
export interface Backup {
  app: 'hisab';
  version: 1;
  /** When it was made, in ms. */
  at: number;
  records: Wire[];
}
export const makeBackup = (at: number, all: Iterable<Rec> = records.value.values()): string =>
  `${JSON.stringify({ app: 'hisab', version: 1, at, records: [...all].map(toWire) } satisfies Backup)}\n`;

/** When he saved the last file on this phone. `undefined` until it is read, `0` when there was none. */
export const backupAt = signal<number | undefined>(undefined);
export const readBackupAt = async (): Promise<void> => {
  backupAt.value ??= (await getMeta<number>('backupAt')) ?? 0;
};
export const saveBackup = async (): Promise<void> => {
  const at = now();
  if (!(await giveFile(new File([makeBackup(at)], `hisab-backup-${today()}.json`, { type: 'application/json' })))) return;
  backupAt.value = at;
  await setMeta('backupAt', at);
};
const DAY_MS = 86_400_000;
/** Without a server the file is the only second copy: the first one after two weeks, then one every month. "Not now" waits three days. */
export const wantsBackup = (at: number, started: number | undefined, last: number, later: number): boolean =>
  started !== undefined && at - later > 3 * DAY_MS && (last ? at - last > 30 * DAY_MS : at - started > 14 * DAY_MS);

export interface Found {
  /** When the file was made. */
  at: number;
  /** What is in it, without deleted ones. */
  counts: Partial<Record<Kind, number>>;
  /** Missing here, or newer than here. Only these are added. A deletion in the file never takes something away here. */
  news: Rec[];
  /** In the file, but he deleted them here later. They only come back when he says so. */
  deleted: Rec[];
  /** The first and the last day with an entry. */
  from?: string;
  to?: string;
}
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
/** The parts of a record that the money rules trust without looking. A file that is damaged must not reach them. */
const NEEDS: Partial<Record<Kind, (d: Record<string, unknown>) => boolean>> = {
  entry: (d) => Number.isSafeInteger(d.paise) && DAY.test(String(d.day)) && Number.isFinite(d.time) && ['out', 'in', 'move', 'save', 'gave', 'got'].includes(String(d.type)),
  acc: (d) => Number.isSafeInteger(d.start) && DAY.test(String(d.since)) && typeof d.name === 'string',
  bill: (d) => Number.isSafeInteger(d.paise) && DAY.test(String(d.first)) && isObject(d.every) && Number.isSafeInteger(d.every.n) && (d.every.n as number) > 0,
  goal: (d) => Number.isSafeInteger(d.paise) && typeof d.name === 'string',
  cat: (d) => typeof d.name === 'string' && typeof d.icon === 'string',
  person: (d) => typeof d.name === 'string',
  settings: (d) => Number.isSafeInteger(d.payday) && (d.payday as number) >= 1 && (d.payday as number) <= 31,
};
const isWire = (x: unknown): x is Wire =>
  isObject(x) && typeof x.id === 'string' && isObject(x.data) && Number.isSafeInteger(x.at) && (x.at as number) > 0 && (x.gone === 0 || x.gone === 1);

/**
 * Says what is in a file. It changes nothing. Null when the file is no backup, or damaged: one bad record and all of it is refused,
 * because half a backup looks like a whole one.
 */
export const readBackup = (text: string, here: ReadonlyMap<string, Rec> = records.value): Found | null => {
  let file: unknown;
  try {
    file = JSON.parse(text.replace(/^﻿/, ''));
  } catch {
    return null;
  }
  if (!isObject(file) || file.app !== 'hisab' || !Number.isSafeInteger(file.at) || !Array.isArray(file.records)) return null;
  const list: Rec[] = [];
  for (const w of file.records) {
    if (!isWire(w)) return null;
    const r = fromWire(w);
    // A kind that a newer version of the app wrote
    if (!r) continue;
    if (!r.gone && NEEDS[r.kind] && !NEEDS[r.kind]?.(w.data as Record<string, unknown>)) return null;
    list.push(r);
  }
  const alive = list.filter((r) => !r.gone);
  const days = alive.flatMap((r) => (r.kind === 'entry' ? [(r as Rec<'entry'>).data.day] : [])).toSorted();
  const counts: Found['counts'] = {};
  for (const k of KINDS) {
    const n = alive.filter((r) => r.kind === k).length;
    if (n) counts[k] = n;
  }
  const [from, to] = [days[0], days.at(-1)];
  const mine = (r: Rec): Rec | undefined => here.get(r.id);
  return {
    at: file.at as number,
    counts,
    news: list.filter((r) => r.at > (mine(r)?.at ?? -1) && !(r.gone && mine(r) && !mine(r)?.gone)),
    deleted: alive.filter((r) => mine(r)?.gone && (mine(r)?.at ?? 0) >= r.at),
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
  };
};
/**
 * Adds what is missing or newer, and never takes anything away. All of it is saved, or nothing. The records keep the time of their
 * last edit, so reading the same file twice does nothing.
 */
export const addBackup = async (found: Found): Promise<void> => {
  if (!found.news.length) return;
  await saveMine(found.news);
  records.value = new Map([...records.value, ...found.news.map((r) => [r.id, r] as const)]);
  waiting.value = new Set([...waiting.value, ...found.news.map((r) => r.id)]);
  // Whoever reads a file in has a file
  const last = Math.max((await getMeta<number>('backupAt')) ?? 0, Math.min(found.at, now()));
  backupAt.value = last;
  await setMeta('backupAt', last);
  void sync();
};
export const bringBack = (found: Found): Promise<unknown> => putAll(found.deleted.map((r) => [r.kind, r.key, r.data] as never));

/** 412 entries, 7 bills, 2 goals */
export const foundWords = (f: Found): string => {
  const names: [Kind, string, string][] = [
    ['entry', 'entry', 'entries'],
    ['bill', 'bill', 'bills'],
    ['goal', 'goal', 'goals'],
    ['person', 'friend', 'friends'],
    ['acc', 'account', 'accounts'],
  ];
  return names.flatMap(([k, one, many]) => (f.counts[k] ? [`${f.counts[k]} ${f.counts[k] === 1 ? one : many}`] : [])).join(', ') || 'Nothing';
};
