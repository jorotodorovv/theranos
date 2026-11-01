-- SQLite schema for the timeline test suite and local migration. Idempotent: safe to re-run.
-- Multi-table normalized architecture:
--   - cards: lean hot table with materialized filter columns and lightweight summary preview JSON
--   - card_details: cold inspector-only payload (full transcripts, email bodies, full message logs)
--   - card_search: isolated full-text search strings kept off the hot cards B-tree
--   - actors: normalized custodian/witness profiles, visual metadata, and corpus statistics
--   - actor_aliases: normalized alias -> canonical actor mappings
--   - eras: normalized annual timeline eras, milestones, badge styles, and annual record counts
--   - tags: normalized tag display labels, visibility flags, and corpus counts
--   - tracks: normalized narrative track metadata, badge styles, and corpus counts
--   - exhibit_types: normalized exhibit type definitions and corpus counts
--   - month_density: pre-aggregated monthly record counts per track
--   - exhibits: normalized exhibit provenance, asset filenames, and pre-aggregated card/record counts
--   - card_actors / card_tags: bi-directionally indexed relation tables
--   - meta: lightweight sync metadata

DROP TABLE IF EXISTS raw_evidence;
DROP TABLE IF EXISTS cards_fts;

CREATE TABLE IF NOT EXISTS cards (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT NOT NULL UNIQUE,
  exhibit TEXT NOT NULL DEFAULT '',
  year_month TEXT NOT NULL DEFAULT '',
  start_time_utc TEXT NOT NULL,
  end_time_utc TEXT NOT NULL,
  track TEXT NOT NULL,
  channel TEXT NOT NULL,
  exhibit_type TEXT NOT NULL DEFAULT 'document',
  message_count INTEGER NOT NULL,
  hash TEXT NOT NULL,
  card_json TEXT NOT NULL
);

-- Covering indexes for keyset pagination, date-range/track/type filtering, and live aggregations
CREATE INDEX IF NOT EXISTS idx_cards_time ON cards (start_time_utc, id, track, channel, exhibit_type, message_count, exhibit);
CREATE INDEX IF NOT EXISTS idx_cards_track_time ON cards (track, start_time_utc, id, channel, exhibit_type, message_count, exhibit);
CREATE INDEX IF NOT EXISTS idx_cards_ym_track ON cards (year_month, track, channel, exhibit_type, message_count);
CREATE INDEX IF NOT EXISTS idx_cards_exhibit ON cards (exhibit);

-- Cold inspector payload (loaded on-demand when a card is opened in ForensicInspectorDrawer)
CREATE TABLE IF NOT EXISTS card_details (
  card_id TEXT PRIMARY KEY,
  detail_json TEXT NOT NULL
) WITHOUT ROWID;

-- Isolated search text table so non-search queries never scan multi-KB text blobs
CREATE TABLE IF NOT EXISTS card_search (
  card_id TEXT PRIMARY KEY,
  search_text TEXT NOT NULL
) WITHOUT ROWID;

-- Normalized actor profiles & corpus counts
CREATE TABLE IF NOT EXISTS actors (
  actor_key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  short_name TEXT NOT NULL,
  initials TEXT NOT NULL,
  role TEXT NOT NULL,
  organization TEXT NOT NULL,
  photo TEXT,
  importance INTEGER NOT NULL DEFAULT 99,
  gradient TEXT NOT NULL,
  ring_color TEXT NOT NULL DEFAULT 'ring-slate-900',
  accent_color TEXT NOT NULL DEFAULT '#0f172a',
  is_featured INTEGER NOT NULL DEFAULT 0,
  total_count INTEGER NOT NULL DEFAULT 0,
  sent_count INTEGER NOT NULL DEFAULT 0,
  received_count INTEGER NOT NULL DEFAULT 0,
  public_representation_count INTEGER NOT NULL DEFAULT 0,
  regulatory_count INTEGER NOT NULL DEFAULT 0,
  private_reality_count INTEGER NOT NULL DEFAULT 0
) WITHOUT ROWID;

CREATE INDEX IF NOT EXISTS idx_actors_featured ON actors (is_featured, importance, total_count DESC);

-- Normalized actor alias & display override mappings
CREATE TABLE IF NOT EXISTS actor_aliases (
  alias_key TEXT PRIMARY KEY,
  actor_key TEXT NOT NULL,
  canonical_name TEXT NOT NULL
) WITHOUT ROWID;

CREATE INDEX IF NOT EXISTS idx_actor_aliases_actor ON actor_aliases (actor_key);

-- Normalized actor wiki dossiers and historical records
CREATE TABLE IF NOT EXISTS actor_dossiers (
  actor_key TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  canonical_name TEXT NOT NULL,
  aliases_json TEXT NOT NULL DEFAULT '[]',
  role TEXT NOT NULL,
  organization TEXT NOT NULL,
  category TEXT NOT NULL,
  photo TEXT,
  gradient TEXT,
  initials TEXT NOT NULL,
  born TEXT,
  died TEXT,
  education TEXT,
  tenure TEXT,
  trial_status TEXT,
  court_case TEXT,
  criminal_verdict TEXT,
  sentence TEXT,
  current_status TEXT,
  summary TEXT NOT NULL,
  biography TEXT NOT NULL,
  theranos_history TEXT NOT NULL,
  downfall_and_scandal TEXT,
  trial_and_legal TEXT,
  key_achievements_json TEXT NOT NULL DEFAULT '[]',
  famous_quotes_json TEXT NOT NULL DEFAULT '[]',
  key_exhibits_json TEXT NOT NULL DEFAULT '[]',
  dossier_json TEXT NOT NULL
) WITHOUT ROWID;

CREATE INDEX IF NOT EXISTS idx_actor_dossiers_slug ON actor_dossiers (slug);
CREATE INDEX IF NOT EXISTS idx_actor_dossiers_category ON actor_dossiers (category);


-- Normalized annual eras & milestones
CREATE TABLE IF NOT EXISTS eras (
  year INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  milestone TEXT NOT NULL,
  color TEXT NOT NULL,
  dot_color TEXT NOT NULL,
  badge_bg TEXT NOT NULL,
  badge_border TEXT NOT NULL,
  badge_text TEXT NOT NULL,
  summary TEXT NOT NULL,
  record_count INTEGER NOT NULL DEFAULT 0
);

-- Normalized tag labels & visibility flags
CREATE TABLE IF NOT EXISTS tags (
  tag TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  is_hidden INTEGER NOT NULL DEFAULT 0,
  card_count INTEGER NOT NULL DEFAULT 0,
  record_count INTEGER NOT NULL DEFAULT 0
) WITHOUT ROWID;

-- Normalized narrative tracks metadata
CREATE TABLE IF NOT EXISTS tracks (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  short_label TEXT NOT NULL,
  badge_class TEXT NOT NULL,
  card_badge_class TEXT NOT NULL,
  hover_border_class TEXT NOT NULL,
  bar_color TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  card_count INTEGER NOT NULL DEFAULT 0,
  record_count INTEGER NOT NULL DEFAULT 0,
  exhibit_count INTEGER NOT NULL DEFAULT 0
) WITHOUT ROWID;

-- Normalized exhibit type metadata
CREATE TABLE IF NOT EXISTS exhibit_types (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  description TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  card_count INTEGER NOT NULL DEFAULT 0,
  record_count INTEGER NOT NULL DEFAULT 0
) WITHOUT ROWID;

-- Pre-aggregated unfiltered monthly record counts per track
CREATE TABLE IF NOT EXISTS month_density (
  year_month TEXT PRIMARY KEY,
  total_count INTEGER NOT NULL DEFAULT 0,
  private_reality_count INTEGER NOT NULL DEFAULT 0,
  public_representation_count INTEGER NOT NULL DEFAULT 0,
  regulatory_count INTEGER NOT NULL DEFAULT 0
) WITHOUT ROWID;

-- Normalized exhibit metadata table with resolved asset filenames
CREATE TABLE IF NOT EXISTS exhibits (
  exhibit TEXT PRIMARY KEY,
  filename TEXT,
  pdf_filename TEXT,
  audio_filename TEXT,
  bates TEXT,
  card_count INTEGER NOT NULL DEFAULT 0,
  record_count INTEGER NOT NULL DEFAULT 0
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS card_actors (
  actor TEXT NOT NULL,
  card_id TEXT NOT NULL,
  message_count INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (actor, card_id)
) WITHOUT ROWID;

CREATE INDEX IF NOT EXISTS idx_card_actors_card ON card_actors (card_id, actor);

CREATE TABLE IF NOT EXISTS card_tags (
  tag TEXT NOT NULL,
  card_id TEXT NOT NULL,
  PRIMARY KEY (tag, card_id)
) WITHOUT ROWID;

CREATE INDEX IF NOT EXISTS idx_card_tags_card ON card_tags (card_id, tag);

-- Unfiltered aggregates (year/month/track density, actor profiles, record count), written by database sync
-- Derived ranking of the most notable cards (see src/utils/notability.ts). Rebuilt on every sync.
CREATE TABLE IF NOT EXISTS featured_cards (
  card_id TEXT PRIMARY KEY,
  rank INTEGER NOT NULL,
  score INTEGER NOT NULL,
  reasons TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
