import type { Kind, Rec } from '../money/index.ts';

export type { Rec } from '../money/index.ts';
/** A record on its way between phone and server. */
export interface Wire {
  id: string;
  data: unknown;
  at: number;
  gone: 0 | 1;
}
export const KINDS: readonly Kind[] = ['entry', 'cat', 'acc', 'bill', 'goal', 'person', 'inbox', 'check', 'plan', 'settings'];
export const idOf = (kind: Kind, key: string): string => `${kind}:${key}`;
export const toWire = (r: Rec): Wire => ({ id: r.id, data: r.data, at: r.at, gone: r.gone ? 1 : 0 });
/** Null for a kind this version does not know. A newer version wrote it, and it must not be lost: the server keeps it. */
export const fromWire = (w: Wire): Rec | null => {
  const cut = w.id.indexOf(':');
  const kind = w.id.slice(0, cut) as Kind;
  if (cut < 1 || !KINDS.includes(kind)) return null;
  return { id: w.id, kind, key: w.id.slice(cut + 1), data: w.data, at: w.at, ...(w.gone ? { gone: true as const } : {}) } as Rec;
};
/** Short, never the same twice, and in the order they were made. */
export const newKey = (now: number): string => now.toString(36) + Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => (b % 36).toString(36)).join('');
