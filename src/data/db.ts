import type { Rec } from './records.ts';

/**
 * The phone's own database. Only `store.ts` and `sync.ts` use it, and everything else asks them.
 * `meta` holds small things of this phone only: `seq` (how far it is in sync), `nudges`, `seen`. Never a Blob, it can fail in Safari.
 */
let name = 'hisab';
let opened: Promise<IDBDatabase> | null = null;
export const useDatabase = (other: string): void => {
  name = other;
  opened = null;
};

const open = (): Promise<IDBDatabase> => {
  opened ??= new Promise<IDBDatabase>((done, fail) => {
    const ask = indexedDB.open(name, 1);
    ask.onupgradeneeded = () => {
      ask.result.createObjectStore('records', { keyPath: 'id' });
      for (const store of ['waiting', 'meta']) ask.result.createObjectStore(store);
    };
    ask.onsuccess = () => {
      const db = ask.result;
      // The iPhone can close the database while the app sleeps. The next call opens it again
      const forget = (): void => {
        opened = null;
      };
      db.onclose = forget;
      db.onversionchange = () => {
        db.close();
        forget();
      };
      done(db);
    };
    ask.onerror = () => fail(ask.error);
  }).catch((e: unknown) => {
    opened = null;
    throw e;
  });
  return opened;
};

export type Store = 'records' | 'waiting' | 'meta';
type Stores = (s: Store) => IDBObjectStore;
/** Runs one transaction. It is safe on disk when the promise is done. */
export const transact = async <T>(stores: Store[], mode: IDBTransactionMode, work: (get: Stores) => IDBRequest<T> | undefined): Promise<T> => {
  const once = async (): Promise<T> => {
    const db = await open();
    return new Promise<T>((done, fail) => {
      const t = db.transaction(stores, mode);
      const ask = work((s) => t.objectStore(s));
      t.oncomplete = () => done(ask?.result as T);
      t.onerror = () => fail(t.error);
      t.onabort = () => fail(t.error);
    });
  };
  return once().catch(() => {
    opened = null;
    return once();
  });
};

export const allRecords = (): Promise<Rec[]> => transact(['records'], 'readonly', (s) => s('records').getAll() as IDBRequest<Rec[]>);
export const waitingIds = (): Promise<string[]> => transact(['waiting'], 'readonly', (s) => s('waiting').getAllKeys() as IDBRequest<string[]>);
export const getMeta = <T>(key: string): Promise<T | undefined> => transact(['meta'], 'readonly', (s) => s('meta').get(key) as IDBRequest<T | undefined>);
export const setMeta = (key: string, value: unknown): Promise<unknown> =>
  transact(['meta'], 'readwrite', (s) => (value === undefined ? s('meta').delete(key) : s('meta').put(value, key)) as IDBRequest<unknown>);

/** A change made on this phone: saved, and noted down as not sent yet. */
export const saveMine = (list: readonly Rec[]): Promise<unknown> =>
  transact(['records', 'waiting'], 'readwrite', (s) => {
    for (const r of list) {
      s('records').put(r);
      s('waiting').put(r.at, r.id);
    }
    return undefined;
  });
/** What came from the server, the number it stands at, and what it has taken from us. A record that changed while it was on its way stays waiting. */
export const saveTheirs = (news: readonly Rec[], sent: readonly Rec[], seq: number): Promise<unknown> =>
  transact(['records', 'waiting', 'meta'], 'readwrite', (s) => {
    for (const r of news) s('records').put(r);
    for (const r of sent) {
      const ask = s('waiting').get(r.id);
      ask.onsuccess = () => {
        if (ask.result === r.at) s('waiting').delete(r.id);
      };
    }
    s('meta').put(seq, 'seq');
    return undefined;
  });
export const forgetPhone = async (): Promise<void> => {
  const db = await open();
  db.close();
  opened = null;
  await new Promise((done) => {
    const ask = indexedDB.deleteDatabase(name);
    ask.onsuccess = done;
    ask.onerror = done;
    ask.onblocked = done;
  });
};
