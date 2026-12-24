/**
 * One statement for any number of records. The free plan allows 50 queries in one request,
 * so records are sent as one JSON list instead of one query each.
 */
export const NEXT = 'UPDATE counter SET seq = seq + 1';
/** ?1 is a JSON list of `{ id, data, at, gone }`. An older edit never replaces a newer one. */
export const SAVE = `INSERT INTO records (id, data, at, gone, seq)
  SELECT value ->> 'id', value -> 'data', value ->> 'at', value ->> 'gone', (SELECT seq FROM counter) FROM json_each(?1) WHERE true
  ON CONFLICT (id) DO UPDATE SET data = excluded.data, at = excluded.at, gone = excluded.gone, seq = excluded.seq WHERE excluded.at > records.at`;
/** ?1 is the last number the phone has seen. `data` comes back as text. */
export const SINCE = 'SELECT id, data, at, gone FROM records WHERE seq > ?1 ORDER BY seq, id';
export const NOW = 'SELECT seq FROM counter';
/** ?1 is a JSON list of times in ms. Replaces every reminder that was not sent yet. */
export const CLEAR_NUDGES = 'DELETE FROM nudges WHERE sent = 0';
export const ADD_NUDGES = 'INSERT OR IGNORE INTO nudges (at) SELECT value FROM json_each(?1)';
/** ?1 is now. Marks what is due and tells how many there were. Older than 30 minutes is too late to be useful. */
export const DUE = 'UPDATE nudges SET sent = 1 WHERE sent = 0 AND at <= ?1 RETURNING at';
