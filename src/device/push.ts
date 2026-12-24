import { getMeta, setMeta } from '../data/db.ts';
import { type Nudge, renew } from '../data/nudges.ts';
import { patch, settings } from '../data/store.ts';
import { now } from './clock.ts';
import { isIPhone, isSaved } from './install.ts';

/** `tab`: the iPhone only allows reminders for an app on the Home Screen. */
export type Answer = 'on' | 'tab' | 'refused' | 'offline' | 'keys' | 'old';

const bytesOf = (key: string): Uint8Array<ArrayBuffer> => {
  const raw = atob(key.replaceAll('-', '+').replaceAll('_', '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};
const tell = (method: 'PUT' | 'DELETE', endpoint: string): Promise<Response> =>
  fetch('/api/push', { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ endpoint }) });
const worker = async (): Promise<ServiceWorkerRegistration | undefined> => navigator.serviceWorker?.getRegistration();

/** Only after a tap, or the iPhone refuses it without asking. */
export const turnOn = async (): Promise<Answer> => {
  if (isIPhone() && !isSaved()) return 'tab';
  const reg = await worker();
  if (!reg || !('PushManager' in window) || !('Notification' in window)) return 'old';
  if ((await Notification.requestPermission()) !== 'granted') return 'refused';
  try {
    const answer = await fetch('/api/push');
    if (answer.status === 501) return 'keys';
    if (!answer.ok) return 'offline';
    const { key } = (await answer.json()) as { key: string };
    const sub = await subscribe(reg, bytesOf(key));
    if (!(await tell('PUT', sub.endpoint)).ok) return 'offline';
  } catch {
    return 'offline';
  }
  // The first time three quiet ones are on. Everything else he turns on himself
  await patch('settings', 'me', { remind: { ...(settings.value.remind ?? { bills: true, bank: true, payday: true }), on: true } });
  await renew();
  return 'on';
};
/** New keys end an old subscription, so it is made again. */
const subscribe = async (reg: ServiceWorkerRegistration, key: Uint8Array<ArrayBuffer>): Promise<PushSubscription> => {
  const ask = { userVisibleOnly: true, applicationServerKey: key };
  try {
    return await reg.pushManager.subscribe(ask);
  } catch (e) {
    const old = await reg.pushManager.getSubscription();
    if (!old) throw e;
    await old.unsubscribe();
    return reg.pushManager.subscribe(ask);
  }
};
export const turnOff = async (): Promise<void> => {
  await patch('settings', 'me', { remind: { ...settings.value.remind, on: false } });
  await renew();
  await leave();
};
/** Only this phone, for logging out. The setting stays for the next time. */
export const leave = async (): Promise<void> => {
  const sub = await (await worker())?.pushManager?.getSubscription().catch(() => null);
  if (!sub) return;
  await tell('DELETE', sub.endpoint).catch(() => {});
  await sub.unsubscribe().catch(() => {});
};
/** This phone, not the setting: a new phone has to be allowed again. */
export const isHere = async (): Promise<boolean> => {
  const sub = await (await worker())?.pushManager?.getSubscription().catch(() => null);
  return !!sub && Notification.permission === 'granted';
};
/** The phone can change the address of a subscription. Told again when the app opens, so the server never has an old one. */
export const refresh = async (): Promise<void> => {
  const sub = await (await worker())?.pushManager?.getSubscription().catch(() => null);
  if (sub) await tell('PUT', sub.endpoint).catch(() => {});
};
/** A real push over the real way, with its own words. */
export const test = async (): Promise<boolean> => {
  const nudge: Nudge = { at: now(), title: 'It works', body: 'This is how a reminder looks.', to: '/settings' };
  await setMeta('nudges', [...((await getMeta<Nudge[]>('nudges')) ?? []).filter((n) => n.title !== nudge.title), nudge]);
  return fetch('/api/push/test', { method: 'POST' }).then(
    (r) => r.ok,
    () => false,
  );
};
