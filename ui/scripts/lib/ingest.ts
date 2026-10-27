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
  exhibit: string;
  start_time_utc: string;
  end_time_utc: string;
  track: string;
  channel: string;
  message_count: number;
  hash: string;
  search_text: string;
  card_json: string;
  actors: string[];
  tags: string[];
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

export function computeItemSignature(item: RawEvidenceItem): string {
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

export function deduplicateRawItems(items: RawEvidenceItem[]): RawEvidenceItem[] {
  const seen = new Set<string>();
  const unique: RawEvidenceItem[] = [];
  for (const item of items) {
    const sig = computeItemSignature(item);
    if (seen.has(sig)) continue;
    seen.add(sig);
    unique.push(item);
  }
  return unique.sort((a, b) => a.timestamp_utc.localeCompare(b.timestamp_utc));
}

/**
 * Expands stored TimelineCards back into their constituent RawEvidenceItems so cards
 * remain the single source of truth in D1 without needing a separate raw_evidence table.
 */
export function cardsToRawItems(cards: TimelineCard[]): RawEvidenceItem[] {
  const items: RawEvidenceItem[] = [];
  for (const card of cards) {
    if (card.is_session && card.messages && card.messages.length > 0) {
      for (const msg of card.messages) {
        items.push({
          timestamp_utc: msg.timestamp_utc,
          display_time: msg.display_time,
          channel: card.channel,
          track: card.track,
          actors: {
            from: msg.from,
            to: msg.to || [],
          },
          title: card.title,
          quote: msg.text,
          provenance: {
            exhibit: msg.exhibit || card.provenance.exhibit,
            page: msg.page || card.provenance.page,
            filename: card.filename || card.provenance.filename,
            bates: card.bates || card.provenance.bates,
          },
          tags: card.tags || [],
        });
      }
    } else {
      const item: RawEvidenceItem = {
        timestamp_utc: card.start_time_utc,
        display_time: card.display_time,
        channel: card.channel,
        track: card.track,
        actors: {
          from: card.anchor_actor,
          to: card.to_actors || [],
        },
        title: card.title,
        quote: card.anchor_quote,
        provenance: {
          exhibit: card.provenance.exhibit,
          page: card.provenance.page,
          filename: card.filename || card.provenance.filename,
          bates: card.bates || card.provenance.bates,
          audio_file: card.audio_file || card.provenance.audio_file,
          audio_url: card.audio_url || card.provenance.audio_url,
        },
        tags: card.tags || [],
      };
      if (card.audio_file) item.audio_file = card.audio_file;
      if (card.audio_url) item.audio_url = card.audio_url;
      if (card.audio_duration) item.audio_duration = card.audio_duration;
      if (card.transcript) item.transcript = card.transcript;
      if (card.topics) item.topics = card.topics;
      if (card.image) item.image = card.image;
      if (card.attachment) item.attachment = card.attachment;
      if (card.body) item.body = card.body;
      if (card.subject) item.subject = card.subject;
      if (card.attachments) item.attachments = card.attachments;
      items.push(item);
    }
  }
  return deduplicateRawItems(items);
}

export function actorKey(name: string): string {
  return cleanActorName(name).toLowerCase();
}

export function buildSearchText(card: TimelineCard): string {
  const parts: (string | undefined | null)[] = [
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
  return parts.filter(Boolean).join('\n').toLowerCase();
}

export function buildCardRows(raw: RawEvidenceItem[]): CardRow[] {
  return groupTimelineEvents(deduplicateRawItems(raw)).map((full) => {
    const card = toLightweightCard(full);
    const card_json = JSON.stringify(card);
    const search_text = buildSearchText(card);
    const exhibit = normalizeExhibitName(card.provenance?.exhibit || '');
    return {
      id: card.id,
      exhibit,
      start_time_utc: card.start_time_utc,
      end_time_utc: card.end_time_utc,
      track: card.track,
      channel: card.channel,
      message_count: card.message_count,
      hash: createHash('sha1').update(`${card_json}\n${search_text}\n${exhibit}`).digest('hex'),
      search_text,
      card_json,
      actors: Array.from(new Set(card.participants.map(actorKey))),
      tags: Array.from(new Set(card.tags)),
    };
  });
}

export function buildStaticMeta(raw: RawEvidenceItem[]): StaticMeta {
  const deduped = deduplicateRawItems(raw);
  const d = computeDensities(deduped);
  return {
    totalRecords: deduped.length,
    yearDensity: d.yearDensity,
    totalMonthDensity: d.totalMonthDensity,
    trackMonthDensity: d.trackMonthDensity,
    actorProfiles: d.actorProfiles,
    actorsList: d.actorsList,
  };
}

const q = (v: string | number | null): string =>
  v === null ? 'NULL' : typeof v === 'number' ? String(v) : `'${v.replace(/'/g, "''")}'`;

function deleteCardSql(id: string): string[] {
  return [
    `DELETE FROM card_actors WHERE card_id = ${q(id)};`,
    `DELETE FROM card_tags WHERE card_id = ${q(id)};`,
    `DELETE FROM cards WHERE id = ${q(id)};`,
  ];
}

function insertCardSql(row: CardRow): string[] {
  const sql = [
    `INSERT INTO cards (id, exhibit, start_time_utc, end_time_utc, track, channel, message_count, hash, search_text, card_json) VALUES (${[
      row.id,
      row.exhibit,
      row.start_time_utc,
      row.end_time_utc,
      row.track,
      row.channel,
      row.message_count,
      row.hash,
      row.search_text,
      row.card_json,
    ].map(q).join(', ')});`,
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

export function loadStoredCards(db: SqliteAdapter): TimelineCard[] {
  const rows = db.queryAll<{ card_json: string }>(
    'SELECT card_json FROM cards ORDER BY start_time_utc, id'
  );
  return rows.map((r) => JSON.parse(r.card_json) as TimelineCard);
}

/**
 * Syncs incoming RawEvidenceItems directly into `cards`, `card_actors`, `card_tags`, and `meta`.
 */
export function syncItemsToCards(
  db: SqliteAdapter,
  incomingItems: RawEvidenceItem[],
  options: { replaceExhibits?: string[] } = {}
): {
  raw: RawEvidenceItem[];
  rows: CardRow[];
  meta: StaticMeta;
  plan: SyncPlan;
} {
  const existingCards = loadStoredCards(db);
  let baseItems = cardsToRawItems(existingCards);

  if (options.replaceExhibits && options.replaceExhibits.length > 0) {
    const replaceSet = new Set(options.replaceExhibits.map((e) => normalizeExhibitName(e).toLowerCase()));
    baseItems = baseItems.filter(
      (it) => !replaceSet.has(normalizeExhibitName(it.provenance?.exhibit || '').toLowerCase())
    );
  }

  const merged = deduplicateRawItems([...baseItems, ...incomingItems]);
  const rows = buildCardRows(merged);
  const meta = buildStaticMeta(merged);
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

  return { raw: merged, rows, meta, plan };
}
