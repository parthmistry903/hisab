import { signal } from '@preact/signals';
import { getMeta, setMeta } from '../data/db.ts';
import { now } from './clock.ts';

/**
 * Face ID before the app is shown. It hides the app from somebody who holds the open phone. It does not encrypt anything.
 * It belongs to this phone only, so it is kept in `meta` and never sent.
 */
const AWAY = 2 * 60_000;
interface Kept {
  /** The key that the phone made for it, as text. */
  id: string;
}
/** The switch in Settings. */
export const lockIsOn = signal(false);
/** Nothing of the app may be on the page while this is true. */
export const isLocked = signal(false);

const toText = (b: ArrayBuffer): string => btoa(String.fromCharCode(...new Uint8Array(b)));
const toBytes = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const random = (): Uint8Array<ArrayBuffer> => crypto.getRandomValues(new Uint8Array(32));

/** True when this device has Face ID, Touch ID or something like it. */
export const canLock = async (): Promise<boolean> => {
  try {
    return (await window.PublicKeyCredential?.isUserVerifyingPlatformAuthenticatorAvailable?.()) ?? false;
  } catch {
    return false;
  }
};
/** Only after a tap. False when he said no, or Face ID did not work. Then nothing changes. */
export const lockOn = async (): Promise<boolean> => {
  try {
    const made = (await navigator.credentials.create({
      publicKey: {
        challenge: random(),
        rp: { name: 'Hisab' },
        user: { id: random(), name: 'Hisab', displayName: 'Hisab' },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
        timeout: 60_000,
      },
    })) as PublicKeyCredential | null;
    if (!made) return false;
    await setMeta('lock', { id: toText(made.rawId) } satisfies Kept);
    lockIsOn.value = true;
    return true;
  } catch {
    return false;
  }
};
export const lockOff = async (): Promise<void> => {
  await setMeta('lock', undefined);
  lockIsOn.value = false;
  isLocked.value = false;
};
/** Asks for Face ID. Only after a tap, some iPhones refuse it otherwise. */
export const unlock = async (): Promise<boolean> => {
  const kept = await getMeta<Kept>('lock');
  if (!kept) {
    await lockOff();
    return true;
  }
  try {
    const seen = await navigator.credentials.get({
      publicKey: { challenge: random(), allowCredentials: [{ type: 'public-key', id: toBytes(kept.id), transports: ['internal'] }], userVerification: 'required', timeout: 60_000 },
    });
    if (!seen) return false;
    isLocked.value = false;
    return true;
  } catch {
    return false;
  }
};

/** Called once before anything is drawn. */
export const startLock = async (): Promise<void> => {
  lockIsOn.value = !!(await getMeta<Kept>('lock').catch(() => undefined));
  isLocked.value = lockIsOn.value;
  let left = 0;
  const cover = (on: boolean): void => {
    // At once and without waiting for a new picture of the app: the phone takes its photo for the app switcher right now
    if (on) document.documentElement.dataset.covered = '';
    else delete document.documentElement.dataset.covered;
  };
  document.addEventListener('visibilitychange', () => {
    if (!lockIsOn.value) return;
    if (document.visibilityState === 'hidden') {
      left = now();
      cover(true);
      return;
    }
    if (left && now() - left >= AWAY) isLocked.value = true;
    cover(false);
  });
};
