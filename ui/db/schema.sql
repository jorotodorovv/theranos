-- D1 / SQLite schema for the timeline edge API. Idempotent: safe to re-run.
-- Single-tier card architecture:
--   - cards: pre-grouped timeline cards with inline search_text and exhibit provenance
--   - card_actors / card_tags: indexed filter lookup tables
--   - meta: precomputed timeline densities and actor summaries

DROP TABLE IF EXISTS raw_evidence;
DROP TABLE IF EXISTS cards_fts;

CREATE TABLE IF NOT EXISTS cards (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT NOT NULL UNIQUE,
  exhibit TEXT NOT NULL DEFAULT '',
  start_time_utc TEXT NOT NULL,
  end_time_utc TEXT NOT NULL,
  track TEXT NOT NULL,
  channel TEXT NOT NULL,
  message_count INTEGER NOT NULL,
  hash TEXT NOT NULL,
  search_text TEXT NOT NULL DEFAULT '',
  card_json TEXT NOT NULL
);

-- Keyset pagination & exhibit lookup indexes
CREATE INDEX IF NOT EXISTS idx_cards_time ON cards (start_time_utc, id);
CREATE INDEX IF NOT EXISTS idx_cards_track_time ON cards (track, start_time_utc, id);
CREATE INDEX IF NOT EXISTS idx_cards_exhibit ON cards (exhibit);

CREATE TABLE IF NOT EXISTS card_actors (
  actor TEXT NOT NULL,
  card_id TEXT NOT NULL,
  PRIMARY KEY (actor, card_id)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS card_tags (
  tag TEXT NOT NULL,
  card_id TEXT NOT NULL,
  PRIMARY KEY (tag, card_id)
) WITHOUT ROWID;

-- Unfiltered aggregates (year/month/track density, actor profiles, record count), written by db-sync
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
