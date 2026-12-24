import type { Wire } from '../src/data/records.ts';
import { NEXT, NOW, SAVE, SINCE } from './sync-sql.ts';

export const LIMIT = { bytes: 1_000_000, records: 2_000 } as const;
interface Ask {
  since: number;
  records: Wire[];
}
const isWire = (r: unknown): r is Wire => {
  const w = r as Partial<Wire> | null;
  return (
    typeof w?.id === 'string' &&
    /^[a-z]+:[\w:.-]{1,60}$/.test(w.id) &&
    typeof w.at === 'number' &&
    Number.isFinite(w.at) &&
    (w.gone === 0 || w.gone === 1) &&
    typeof w.data === 'object' &&
    w.data !== null
  );
};
export const readAsk = (raw: string): Ask | null => {
  try {
    const ask = JSON.parse(raw) as Partial<Ask>;
    const good = Number.isSafeInteger(ask.since) && (ask.since as number) >= 0 && Array.isArray(ask.records) && ask.records.length <= LIMIT.records && ask.records.every(isWire);
    return good ? (ask as Ask) : null;
  } catch {
    return null;
  }
};

/** Takes the phone's news and gives back everything newer than what it has seen. */
export const sync = async (db: D1Database, { since, records }: Ask): Promise<{ seq: number; records: Wire[] }> => {
  if (records.length) await db.batch([db.prepare(NEXT), db.prepare(SAVE).bind(JSON.stringify(records))]);
  const [news, now] = await db.batch<Omit<Wire, 'data'> & { data: string; seq: number }>([db.prepare(SINCE).bind(since), db.prepare(NOW)]);
  return { seq: now?.results[0]?.seq ?? since, records: (news?.results ?? []).map(({ id, data, at, gone }) => ({ id, data: JSON.parse(data) as unknown, at, gone })) };
};
