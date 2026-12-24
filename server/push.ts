/**
 * Web push without content. The message only wakes the phone, and the service worker writes the text
 * from what is saved there. So nothing about the owner passes through Apple, and nothing needs encrypting.
 */
const text = new TextEncoder();
const b64 = (b: ArrayBuffer | Uint8Array): string =>
  btoa(String.fromCharCode(...new Uint8Array(b)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
const json = (o: object): string => b64(text.encode(JSON.stringify(o)));

export interface Keys {
  /** Uncompressed P-256 point, base64url. The page needs it to subscribe. */
  publicKey: string;
  /** The private key as a JWK string. A Cloudflare secret. */
  privateKey: string;
}
const EC = { name: 'ECDSA', namedCurve: 'P-256' } as const;

/** Made once by `npm run setup`. New keys end every subscription. */
export const makeKeys = async (): Promise<Keys> => {
  const pair = (await crypto.subtle.generateKey(EC, true, ['sign', 'verify'])) as CryptoKeyPair;
  return {
    publicKey: b64((await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer),
    privateKey: JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey)),
  };
};

/** Apple wants the token kept for at least an hour, and it may live for a day at most. */
const HOURS = 12;
export const vapid = async (endpoint: string, subject: string, keys: Keys, now = Date.now()): Promise<string> => {
  const head = json({ typ: 'JWT', alg: 'ES256' });
  const body = json({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + HOURS * 3600, sub: subject });
  const key = await crypto.subtle.importKey('jwk', JSON.parse(keys.privateKey) as JsonWebKey, EC, false, ['sign']);
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, text.encode(`${head}.${body}`));
  return `vapid t=${head}.${body}.${b64(signature)}, k=${keys.publicKey}`;
};

/** `gone` means the phone ended the subscription, so it can be deleted. */
export type Sent = 'ok' | 'gone' | 'failed';
export const push = async (endpoint: string, authorization: string, topic: string, ttl = 1800): Promise<Sent> => {
  const answer = await fetch(endpoint, { method: 'POST', headers: { authorization, ttl: String(ttl), urgency: 'high', topic } });
  if (answer.ok) return 'ok';
  console.error('push', answer.status, await answer.text());
  return answer.status === 404 || answer.status === 410 ? 'gone' : 'failed';
};
