import { signal } from '@preact/signals';
import { getMeta, saveTheirs } from './db.ts';
import { type Rec, toWire, type Wire } from './records.ts';
import { onChange, records, takeNews, waiting } from './store.ts';

/** `login`: the server does not know this phone any more. The app goes on, only the copy waits. */
export type State = 'saved' | 'busy' | 'offline' | 'login';
export const state = signal<State>('saved');

const SOON = 2_000;
const RETRY = [5_000, 20_000, 60_000, 300_000] as const;
/** The server takes 1 MB and 2,000 records at once. */
const MOST = { records: 1_000, bytes: 700_000 } as const;

const part = (): Rec[] => {
  const list: Rec[] = [];
  let bytes = 0;
  for (const id of waiting.value) {
    const r = records.value.get(id);
    if (!r) continue;
    bytes += JSON.stringify(r).length;
    if (list.length >= MOST.records || (list.length && bytes > MOST.bytes)) break;
    list.push(r);
  }
  return list;
};

/** Called after every good sync: reminders have their own way to the server. */
const after = new Set<() => void>();
export const onSynced = (tell: () => void): void => void after.add(tell);
/** With sample data nothing may ever be sent. */
export const maySend = (): boolean => enabled;

let running: Promise<void> | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let failed = 0;
let enabled = false;

const once = async (): Promise<void> => {
  state.value = 'busy';
  for (;;) {
    const mine = part();
    const since = (await getMeta<number>('seq')) ?? 0;
    const answer = await fetch('/api/sync', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ since, records: mine.map(toWire) }) });
    if (answer.status === 401) {
      state.value = 'login';
      return;
    }
    if (!answer.ok) throw new Error(`sync ${answer.status}`);
    const news = (await answer.json()) as { seq: number; records: Wire[] };
    await saveTheirs(takeNews(news.records), mine, news.seq);
    // A record that was changed again on the way is still waiting
    const done = new Set<string>(mine.filter((r) => records.value.get(r.id)?.at === r.at).map((r) => r.id));
    waiting.value = new Set([...waiting.value].filter((id) => !done.has(id)));
    failed = 0;
    if (!part().length) break;
  }
  state.value = 'saved';
  for (const tell of after) tell();
};
/** One at a time. Whoever calls while it runs gets the same promise. */
export const sync = (): Promise<void> => {
  if (!enabled) return Promise.resolve();
  clearTimeout(timer);
  running ??= once()
    .catch(() => {
      state.value = 'offline';
      timer = setTimeout(sync, RETRY[Math.min(failed++, RETRY.length - 1)]);
    })
    .finally(() => {
      running = null;
    });
  return running;
};
const soon = (): void => {
  if (!enabled) return;
  clearTimeout(timer);
  timer = setTimeout(sync, SOON);
};

export const startSync = (): void => {
  enabled = true;
  onChange(soon);
  addEventListener('online', () => sync());
  document.addEventListener('visibilitychange', () => {
    // Leaving the app: send what is there, the phone may close it
    if (document.visibilityState === 'visible' || waiting.value.size) void sync();
  });
  void sync();
};
