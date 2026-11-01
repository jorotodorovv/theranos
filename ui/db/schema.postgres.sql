-- PostgreSQL schema for Theranos Timeline (Hyperdrive / Neon). Idempotent: safe to re-run.

CREATE OR REPLACE FUNCTION instr(str text, substr text) RETURNS integer AS $$
BEGIN
  RETURN POSITION(substr IN str);
END;
$$ LANGUAGE plpgsql IMMUTABLE;

CREATE TABLE IF NOT EXISTS cards (
  seq BIGSERIAL PRIMARY KEY,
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

CREATE INDEX IF NOT EXISTS idx_cards_time ON cards (start_time_utc, id, track, channel, exhibit_type, message_count, exhibit);
CREATE INDEX IF NOT EXISTS idx_cards_track_time ON cards (track, start_time_utc, id, channel, exhibit_type, message_count, exhibit);
CREATE INDEX IF NOT EXISTS idx_cards_ym_track ON cards (year_month, track, channel, exhibit_type, message_count);
CREATE INDEX IF NOT EXISTS idx_cards_exhibit ON cards (exhibit);

CREATE TABLE IF NOT EXISTS card_details (
  card_id TEXT PRIMARY KEY,
  detail_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS card_search (
  card_id TEXT PRIMARY KEY,
  search_text TEXT NOT NULL
);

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
);

CREATE INDEX IF NOT EXISTS idx_actors_featured ON actors (is_featured, importance, total_count DESC);

CREATE TABLE IF NOT EXISTS actor_aliases (
  alias_key TEXT PRIMARY KEY,
  actor_key TEXT NOT NULL,
  canonical_name TEXT NOT NULL
);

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
);

CREATE INDEX IF NOT EXISTS idx_actor_dossiers_slug ON actor_dossiers (slug);
CREATE INDEX IF NOT EXISTS idx_actor_dossiers_category ON actor_dossiers (category);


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

CREATE TABLE IF NOT EXISTS tags (
  tag TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  is_hidden INTEGER NOT NULL DEFAULT 0,
  card_count INTEGER NOT NULL DEFAULT 0,
  record_count INTEGER NOT NULL DEFAULT 0
);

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
);

CREATE TABLE IF NOT EXISTS exhibit_types (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  description TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  card_count INTEGER NOT NULL DEFAULT 0,
  record_count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS month_density (
  year_month TEXT PRIMARY KEY,
  total_count INTEGER NOT NULL DEFAULT 0,
  private_reality_count INTEGER NOT NULL DEFAULT 0,
  public_representation_count INTEGER NOT NULL DEFAULT 0,
  regulatory_count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS exhibits (
  exhibit TEXT PRIMARY KEY,
  filename TEXT,
  pdf_filename TEXT,
  audio_filename TEXT,
  bates TEXT,
  card_count INTEGER NOT NULL DEFAULT 0,
  record_count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS card_actors (
  actor TEXT NOT NULL,
  card_id TEXT NOT NULL,
  message_count INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (actor, card_id)
);

CREATE INDEX IF NOT EXISTS idx_card_actors_card ON card_actors (card_id, actor);

CREATE TABLE IF NOT EXISTS card_tags (
  tag TEXT NOT NULL,
  card_id TEXT NOT NULL,
  PRIMARY KEY (tag, card_id)
);

CREATE INDEX IF NOT EXISTS idx_card_tags_card ON card_tags (card_id, tag);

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
