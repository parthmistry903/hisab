-- Every record of the app, exactly as the phone has it. The newest edit wins.
CREATE TABLE records (
  id TEXT PRIMARY KEY,
  data TEXT NOT NULL,             -- JSON
  at INTEGER NOT NULL,            -- when it was edited on the phone, ms
  gone INTEGER NOT NULL DEFAULT 0,
  seq INTEGER NOT NULL            -- order of arrival here
) WITHOUT ROWID;
CREATE INDEX records_seq ON records (seq);
CREATE TABLE counter (one INTEGER PRIMARY KEY CHECK (one = 1), seq INTEGER NOT NULL);
INSERT INTO counter VALUES (1, 0);

-- Browsers that are logged in. The token is scrambled with the password, so a new password logs everyone out.
CREATE TABLE sessions (token TEXT PRIMARY KEY, expires INTEGER NOT NULL) WITHOUT ROWID;
-- Wrong passwords of the last hour. `who` is a scrambled code, not an address.
CREATE TABLE attempts (id TEXT PRIMARY KEY, ts INTEGER NOT NULL, who TEXT NOT NULL) WITHOUT ROWID;

-- The key of the iPhone Shortcut. It can only add bank messages, never read anything. Only its scrambled copy is kept.
-- `used` is the hour of the last message times 100 plus how many came in it, so 60 in one hour can be the most.
CREATE TABLE hooks (token TEXT PRIMARY KEY, made INTEGER NOT NULL, used INTEGER) WITHOUT ROWID;

-- Reminders. Only the time is stored here, the words are on the phone.
CREATE TABLE subs (endpoint TEXT PRIMARY KEY, at INTEGER NOT NULL) WITHOUT ROWID;
CREATE TABLE nudges (at INTEGER PRIMARY KEY, sent INTEGER NOT NULL DEFAULT 0);
