/// <reference lib="webworker" />
/**
 * Keeps all files of one version on the phone, so the app starts without internet.
 * No imports here: the build puts the list of files and the version in.
 */
declare const __FILES__: string[];
declare const __VERSION__: string;
const phone = self as unknown as ServiceWorkerGlobalScope;
const CACHE = `hisab-${__VERSION__}`;

const keep = async (): Promise<void> => {
  const cache = await caches.open(CACHE);
  const old = await caches.keys().then((names) => names.filter((n) => n !== CACHE));
  await Promise.all(
    __FILES__.map(async (path) => {
      // Files with a hash in the name never change, so the copy of the version before is good
      const same = path.startsWith('/assets/') ? await caches.match(path) : undefined;
      if (same && old.length) return cache.put(path, same);
      const answer = await fetch(path, { cache: 'no-cache' });
      // Without the login the server sends the login page. That must never be kept as the app
      if (!answer.ok || (path === '/' && answer.headers.get('x-hisab') !== 'app')) throw new Error(`${path} ${answer.status}`);
      return cache.put(path, answer);
    }),
  );
};
phone.addEventListener('install', (e) => e.waitUntil(keep()));
phone.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name);
      await phone.clients.claim();
    })(),
  ),
);
phone.addEventListener('message', (e) => {
  if (e.data === 'take over') void phone.skipWaiting();
});

const NEVER = /^\/(api\/|login|logout)/;
phone.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== phone.location.origin || NEVER.test(url.pathname)) return;
  const path = e.request.mode === 'navigate' ? '/' : url.pathname;
  e.respondWith(
    caches
      .open(CACHE)
      .then((c) => c.match(path))
      .then((found) => found ?? fetch(e.request)),
  );
});

/** The words of the reminders are on the phone, written by the app. The push itself carries nothing. */
interface Nudge {
  at: number;
  title: string;
  body: string;
  to: string;
}
const FRESH = 45 * 60_000;
/** Reads one small thing of the app, or writes it when `value` is given. Without the app's database there is nothing. */
const meta = <T>(key: string, value?: unknown): Promise<T | undefined> =>
  new Promise((done) => {
    const ask = indexedDB.open('hisab');
    // An empty database must not be left behind
    ask.onupgradeneeded = () => ask.transaction?.abort();
    ask.onerror = () => done(undefined);
    ask.onsuccess = () => {
      const db = ask.result;
      try {
        const t = db.transaction('meta', value === undefined ? 'readonly' : 'readwrite');
        const get = value === undefined ? t.objectStore('meta').get(key) : t.objectStore('meta').put(value, key);
        t.oncomplete = () => done(get.result as T | undefined);
        t.onabort = () => done(undefined);
      } catch {
        done(undefined);
      }
      db.close();
    };
  });
/** The iPhone ends the subscription when a push shows nothing, so there are always words. */
const wordsFor = async (now: number): Promise<Omit<Nudge, 'at'>> => {
  const shown = (await meta<number>('nudgeShown')) ?? 0;
  const due = ((await meta<Nudge[]>('nudges')) ?? []).filter((n) => n.at <= now + 60_000 && n.at > now - FRESH && n.at > shown).sort((a, b) => b.at - a.at)[0];
  if (due) {
    await meta('nudgeShown', due.at);
    return due;
  }
  // The server was still told about a reminder that he has finished in the meantime
  const told = JSON.parse((await meta<string>('nudgesSent')) ?? '[]') as number[];
  if (told.some((t) => t <= now + 60_000 && t > now - FRESH && t > shown)) return { title: 'Hisab', body: 'Open to see today.', to: '/' };
  return { title: 'A payment to sort', body: 'Tap to say what it was for.', to: '/bank' };
};
phone.addEventListener('push', (e) =>
  e.waitUntil(
    (async () => {
      const { title, body, to } = await wordsFor(Date.now());
      await phone.registration.showNotification(title, { body, tag: 'hisab', icon: '/icons/icon-192.png', data: { to } });
    })(),
  ),
);
phone.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const to = (e.notification.data as { to?: string } | null)?.to ?? '/';
  e.waitUntil(
    (async () => {
      const [open] = await phone.clients.matchAll({ type: 'window', includeUncontrolled: true });
      if (!open) return phone.clients.openWindow(to);
      open.postMessage({ go: to });
      return open.focus();
    })(),
  );
});
