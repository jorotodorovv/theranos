-- D1 / SQLite schema for the timeline edge API. Idempotent: safe to re-run.
-- Two-tier architecture:
--   1. raw_evidence: archival raw extracted evidence items written by cand_sync.py
--   2. cards (+ FTS5 & lookup tables): pre-grouped timeline cards compiled from raw_evidence

CREATE TABLE IF NOT EXISTS raw_evidence (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  signature TEXT NOT NULL UNIQUE,
  exhibit TEXT,
  timestamp_utc TEXT NOT NULL,
  title TEXT NOT NULL,
  item_json TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_raw_evidence_time ON raw_evidence (timestamp_utc, title, seq);
CREATE INDEX IF NOT EXISTS idx_raw_evidence_exhibit ON raw_evidence (exhibit);

CREATE TABLE IF NOT EXISTS cards (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT NOT NULL UNIQUE,
  start_time_utc TEXT NOT NULL,
  end_time_utc TEXT NOT NULL,
  track TEXT NOT NULL,
  channel TEXT NOT NULL,
  message_count INTEGER NOT NULL,
  hash TEXT NOT NULL,
  card_json TEXT NOT NULL
);

-- Keyset pagination: ORDER BY start_time_utc, id with (start_time_utc, id) > (?, ?)
CREATE INDEX IF NOT EXISTS idx_cards_time ON cards (start_time_utc, id);
CREATE INDEX IF NOT EXISTS idx_cards_track_time ON cards (track, start_time_utc, id);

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

-- rowid = cards.seq
CREATE VIRTUAL TABLE IF NOT EXISTS cards_fts USING fts5(
  body,
  tokenize = 'unicode61 remove_diacritics 2',
  prefix = '2 3'
);

-- Unfiltered aggregates (year/month/track density, actor profiles, record count), written by db-sync
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
