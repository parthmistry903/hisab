/** The few things of IndexedDB that `db.ts` uses, in memory. A transaction is saved completely or not at all, like on the phone. */
type Rows = Map<string, unknown>;
const disks = new Map<string, Map<string, Rows>>();
/** The next `times` transactions fail, like on a full phone. */
export const breakNext = (times: number): void => {
  broken = times;
};
let broken = 0;

const request = <T>(work: () => T) => {
  const ask = { result: undefined as T | undefined, onsuccess: null as (() => void) | null };
  queueMicrotask(() => {
    ask.result = work();
    ask.onsuccess?.();
  });
  return ask;
};
const connect = (disk: Map<string, Rows>, keyPath: Map<string, string>) => ({
  close: () => {},
  createObjectStore: (name: string, options?: { keyPath: string }) => {
    disk.set(name, new Map());
    if (options) keyPath.set(name, options.keyPath);
  },
  transaction: () => {
    const bad = broken > 0;
    if (bad) broken--;
    const draft = new Map([...disk].map(([n, rows]) => [n, new Map(rows)]));
    const t = {
      oncomplete: null as (() => void) | null,
      onabort: null as (() => void) | null,
      onerror: null,
      error: new Error('full'),
      objectStore: (n: string) => {
        const rows = draft.get(n) as Rows;
        return {
          getAll: () => request(() => [...rows.values()].map((r) => structuredClone(r))),
          getAllKeys: () => request(() => [...rows.keys()]),
          get: (k: string) => request(() => rows.get(k)),
          delete: (k: string) => request(() => void rows.delete(k)),
          put: (v: Record<string, unknown>, k?: string) => request(() => void rows.set(k ?? String(v[keyPath.get(n) ?? '']), structuredClone(v))),
        };
      },
    };
    setTimeout(() => {
      if (bad) return t.onabort?.();
      for (const [n, rows] of draft) disk.set(n, rows);
      t.oncomplete?.();
    });
    return t;
  },
});
globalThis.indexedDB = {
  open: (name: string) => {
    const old = disks.get(name);
    const disk = old ?? new Map<string, Rows>();
    disks.set(name, disk);
    const ask = { result: connect(disk, new Map([['records', 'id']])), onupgradeneeded: null as (() => void) | null, onsuccess: null as (() => void) | null };
    queueMicrotask(() => {
      if (!old) ask.onupgradeneeded?.();
      ask.onsuccess?.();
    });
    return ask;
  },
} as unknown as IDBFactory;
