import { signal } from '@preact/signals';

/** True when it was opened from the Home Screen, without the bars of the browser. */
export const isSaved = (): boolean => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
export const isIPhone = (): boolean => /iPhone|iPod/.test(navigator.userAgent);
export const isAndroid = (): boolean => /Android/.test(navigator.userAgent);
/** Chrome on Android can put the app on the Home Screen with one tap. It offers that once, early, so the offer is kept. */
interface Offer extends Event {
  prompt: () => Promise<unknown>;
}
export const offer = signal<Offer | null>(null);
if (typeof addEventListener === 'function')
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    offer.value = e as Offer;
  });

/** Asks the phone never to clean up the data of the app. */
export const keepForGood = async (): Promise<boolean> => {
  try {
    return (await navigator.storage?.persisted?.()) || ((await navigator.storage?.persist?.()) ?? false);
  } catch {
    return false;
  }
};

export const newVersion = signal(false);
/** A screen can say that he is in the middle of something. Then a new version waits. */
export const busy = signal(false);
/** Also true by itself while a text field has the cursor, and while Add, a sheet or a page of questions is open. */
export const isBusy = (): boolean => busy.value || !!document.activeElement?.matches('input, textarea') || !!document.querySelector('.adding, .sheet, .flow, .with-act');
/** A new version takes over when the app is opened, never while he is typing. */
export const startWorker = async (): Promise<void> => {
  if (!('serviceWorker' in navigator)) return;
  const hadOne = navigator.serviceWorker.controller !== null;
  let fresh = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadOne && fresh) location.reload();
  });
  const reg = await navigator.serviceWorker.register('/sw.js').catch(() => null);
  if (!reg) return;
  const take = (): void => {
    newVersion.value = reg.waiting !== null;
    if (!reg.waiting || isBusy() || !hadOne) return;
    fresh = true;
    reg.waiting.postMessage('take over');
  };
  take();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    take();
    void reg.update().catch(() => {});
  });
};
export const forgetWorker = async (): Promise<void> => {
  const regs = (await navigator.serviceWorker?.getRegistrations?.()) ?? [];
  await Promise.all(regs.map((r) => r.unregister()));
  await Promise.all((await caches.keys()).map((k) => caches.delete(k)));
};
