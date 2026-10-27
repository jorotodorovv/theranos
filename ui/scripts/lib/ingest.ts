import { createHash } from 'node:crypto';
import type { RawEvidenceItem, TimelineCard } from '../../src/types';
import {
  computeDensities,
  groupTimelineEvents,
  toLightweightCard,
} from '../../src/utils/timelineQueryEngine';
import { cleanActorName } from '../../src/utils/formatters';

export interface CardRow {
  id: string;
  start_time_utc: string;
  end_time_utc: string;
  track: string;
  channel: string;
  message_count: number;
  hash: string;
  card_json: string;
  actors: string[];
  tags: string[];
  search_text: string;
}

export interface StaticMeta {
  totalRecords: number;
  yearDensity: Record<number, number>;
  totalMonthDensity: Record<string, number>;
  trackMonthDensity: Record<string, Record<string, number>>;
  actorProfiles: unknown[];
  actorsList: string[];
}

export interface SqliteAdapter {
  exec(sql: string): void;
  queryAll<T = Record<string, unknown>>(sql: string, params?: unknown[]): T[];
  run(sql: string, params?: unknown[]): { changes: number };
}

export function normalizeExhibitName(name: string): string {
  return name
    .trim()
    .replace(/\/+$/, '')
    .replace(/^Tiral\s+Exh\.?/i, 'Trial Exh.')
    .replace(/^Trial\s+Exh([0-9])/i, 'Trial Exh. $1')
    .replace(/\s+/g, ' ');
}

export function computeRawSignature(item: RawEvidenceItem): string {
  const prov = item.provenance || ({} as any);
  const key = [
    item.timestamp_utc || '',
    item.quote || '',
    prov.exhibit || '',
    prov.page ? String(prov.page) : '',
    item.title || '',
  ].join(':');
  return createHash('sha256').update(key, 'utf8').digest('hex');
}

export function insertRawEvidence(db: SqliteAdapter, items: RawEvidenceItem[]): number {
  let added = 0;
  db.exec('BEGIN');
  try {
    for (const item of items) {
      const sig = computeRawSignature(item);
      const rawExh = item.provenance?.exhibit;
      const exhibit = rawExh ? normalizeExhibitName(String(rawExh)) : null;
      const ts = item.timestamp_utc || '9999-99-99';
      const title = item.title || '';
      const itemJson = JSON.stringify(item);
      const res = db.run(
        'INSERT OR IGNORE INTO raw_evidence (signature, exhibit, timestamp_utc, title, item_json) VALUES (?, ?, ?, ?, ?)',
        [sig, exhibit, ts, title, itemJson]
      );
      if (res.changes > 0) added += res.changes;
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return added;
}

export function loadRawEvidence(db: SqliteAdapter): RawEvidenceItem[] {
  const rows = db.queryAll<{ item_json: string }>(
    'SELECT item_json FROM raw_evidence ORDER BY timestamp_utc, title, seq'
  );
  return rows.map((r) => JSON.parse(r.item_json) as RawEvidenceItem);
}

export function actorKey(name: string): string {
  return cleanActorName(name).toLowerCase();
}

export function buildSearchText(card: TimelineCard): string {
  const parts: Array<string | null | undefined> = [
    card.title,
    card.anchor_quote,
    card.subject,
    card.body,
    card.transcript,
    card.provenance.exhibit,
    card.provenance.bates,
    card.provenance.filename,
    card.attachment?.filename,
    ...card.participants,
    ...(card.topics || []),
    ...card.tags,
    ...(card.attachments || []),
    ...(card.messages || []).map((m) => m.text),
  ];
  return parts.filter(Boolean).join('\n');
}

export function buildCardRows(raw: RawEvidenceItem[]): CardRow[] {
  return groupTimelineEvents(raw).map((full) => {
    const card = toLightweightCard(full);
    const card_json = JSON.stringify(card);
    return {
      id: card.id,
      start_time_utc: card.start_time_utc,
      end_time_utc: card.end_time_utc,
      track: card.track,
      channel: card.channel,
      message_count: card.message_count,
      hash: createHash('sha1').update(card_json).digest('hex'),
      card_json,
      actors: Array.from(new Set(card.participants.map(actorKey))),
      tags: Array.from(new Set(card.tags)),
      search_text: buildSearchText(card),
    };
  });
}

export function buildStaticMeta(raw: RawEvidenceItem[]): StaticMeta {
  const d = computeDensities(raw);
  return {
    totalRecords: raw.length,
    yearDensity: d.yearDensity,
    totalMonthDensity: d.totalMonthDensity,
    trackMonthDensity: d.trackMonthDensity,
    actorProfiles: d.actorProfiles,
    actorsList: d.actorsList,
  };
}

const q = (v: string | number | null): string =>
  v === null ? 'NULL' : typeof v === 'number' ? String(v) : `'${v.replace(/'/g, "''")}'`;

export function planRawEvidenceSync(
  items: RawEvidenceItem[],
  existingSignatures: Set<string>
): { sql: string[]; added: number; unchanged: number } {
  const sql: string[] = [];
  let added = 0;
  let unchanged = 0;
  const seen = new Set(existingSignatures);

  for (const item of items) {
    const sig = computeRawSignature(item);
    if (seen.has(sig)) {
      unchanged++;
      continue;
    }
    seen.add(sig);
    const rawExh = item.provenance?.exhibit;
    const exhibit = rawExh ? normalizeExhibitName(String(rawExh)) : null;
    const ts = item.timestamp_utc || '9999-99-99';
    const title = item.title || '';
    const itemJson = JSON.stringify(item);
    sql.push(
      `INSERT OR IGNORE INTO raw_evidence (signature, exhibit, timestamp_utc, title, item_json) VALUES (${q(sig)}, ${q(exhibit)}, ${q(ts)}, ${q(title)}, ${q(itemJson)});`
    );
    added++;
  }

  return { sql, added, unchanged };
}

function deleteCardSql(id: string): string[] {
  return [
    `DELETE FROM cards_fts WHERE rowid = (SELECT seq FROM cards WHERE id = ${q(id)});`,
    `DELETE FROM card_actors WHERE card_id = ${q(id)};`,
    `DELETE FROM card_tags WHERE card_id = ${q(id)};`,
    `DELETE FROM cards WHERE id = ${q(id)};`,
  ];
}

function insertCardSql(row: CardRow): string[] {
  const sql = [
    `INSERT INTO cards (id, start_time_utc, end_time_utc, track, channel, message_count, hash, card_json) VALUES (${[
      row.id,
      row.start_time_utc,
      row.end_time_utc,
      row.track,
      row.channel,
      row.message_count,
      row.hash,
      row.card_json,
    ].map(q).join(', ')});`,
    `INSERT INTO cards_fts (rowid, body) VALUES ((SELECT seq FROM cards WHERE id = ${q(row.id)}), ${q(row.search_text)});`,
  ];
  for (const a of row.actors) sql.push(`INSERT INTO card_actors (actor, card_id) VALUES (${q(a)}, ${q(row.id)});`);
  for (const t of row.tags) sql.push(`INSERT INTO card_tags (tag, card_id) VALUES (${q(t)}, ${q(row.id)});`);
  return sql;
}

export interface SyncPlan {
  sql: string[];
  added: number;
  updated: number;
  removed: number;
  unchanged: number;
}

/**
 * Builds the minimal SQL to bring D1/SQLite in line with `rows`. `existing` maps card id -> hash
 * as currently stored. Unchanged cards cost zero row writes, which keeps D1 inside the
 * free-tier write quota when re-syncing a large, mostly-static corpus.
 */
export function planSync(rows: CardRow[], existing: Map<string, string>, meta: StaticMeta): SyncPlan {
  const sql: string[] = [];
  let added = 0, updated = 0, unchanged = 0;
  const seen = new Set<string>();

  for (const row of rows) {
    seen.add(row.id);
    const prev = existing.get(row.id);
    if (prev === row.hash) {
      unchanged++;
      continue;
    }
    if (prev !== undefined) {
      sql.push(...deleteCardSql(row.id));
      updated++;
    } else {
      added++;
    }
    sql.push(...insertCardSql(row));
  }

  let removed = 0;
  for (const id of existing.keys()) {
    if (!seen.has(id)) {
      sql.push(...deleteCardSql(id));
      removed++;
    }
  }

  sql.push(
    `INSERT INTO meta (key, value) VALUES ('static', ${q(JSON.stringify(meta))}) ON CONFLICT(key) DO UPDATE SET value = excluded.value;`
  );
  return { sql, added, updated, removed, unchanged };
}

/**
 * Reads `raw_evidence` from an SQLite/D1 adapter, compiles grouped `cards`, FTS5, lookup tables,
 * and `meta`, and writes any changed cards back into the database.
 */
export function compileSqliteCards(db: SqliteAdapter): {
  raw: RawEvidenceItem[];
  rows: CardRow[];
  meta: StaticMeta;
  plan: SyncPlan;
} {
  const raw = loadRawEvidence(db);
  const rows = buildCardRows(raw);
  const meta = buildStaticMeta(raw);
  const existing = new Map(
    db.queryAll<{ id: string; hash: string }>('SELECT id, hash FROM cards').map((r) => [r.id, r.hash])
  );
  const plan = planSync(rows, existing, meta);

  db.exec('BEGIN');
  try {
    for (const stmt of plan.sql) {
      db.exec(stmt);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return { raw, rows, meta, plan };
}
