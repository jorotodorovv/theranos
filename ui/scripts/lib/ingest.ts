import { createHash } from 'node:crypto';
import type {
  ActorAccountSummary,
  RawEvidenceItem,
  SessionMessage,
  TimelineCard,
} from '../../src/types';
import {
  computeDensities,
  groupTimelineEvents,
  toLightweightCard,
} from '../../src/utils/timelineQueryEngine';
import {
  EXHIBIT_TYPES,
  TRACK_DEFINITIONS,
  cardMatchesExhibitType,
  classifyExhibitType,
  type ExhibitType,
} from '../../src/utils/exhibitTypes';
import {
  ACTOR_DISPLAY_OVERRIDES,
  HIDDEN_REDUNDANT_TAGS,
  TAG_LABELS,
  cleanActorName,
  formatTagLabel,
} from '../../src/utils/formatters';
import {
  KNOWN_ACTORS,
  getDefaultActorGradient,
  getInitials,
} from '../../src/utils/actorProfiles';
import { ERA_DETAILS } from '../../src/utils/eras';
import { rankFeatured, type ScorableCard } from '../../src/utils/notability';
import type { ActorWikiEntry } from '../../src/utils/actorWikiData';
import actorDossiersSeed from '../../db/seeds/actor_dossiers.json';

export interface CardDetailPayload {
  messages?: SessionMessage[];
  transcript?: string;
  body?: string;
  subject?: string;
  attachments?: string[];
}

export interface CardRow {
  id: string;
  exhibit: string;
  year_month: string;
  start_time_utc: string;
  end_time_utc: string;
  track: string;
  channel: string;
  exhibit_type: ExhibitType;
  message_count: number;
  hash: string;
  search_text: string;
  card_json: string;
  detail_json: string | null;
  filename: string | null;
  bates: string | null;
  actors: string[];
  tags: string[];
}

export interface StaticMeta {
  totalRecords: number;
  yearDensity: Record<number, number>;
  totalMonthDensity: Record<string, number>;
  trackMonthDensity: Record<string, Record<string, number>>;
  actorProfiles: ActorAccountSummary[];
  actorsList: string[];
  actorDossiers?: ActorWikiEntry[];
  corpusActorStats?: Record<
    string,
    {
      name: string;
      totalCount: number;
      sentCount: number;
      receivedCount: number;
      publicRepresentationCount: number;
      regulatoryCount: number;
      privateRealityCount: number;
    }
  >;
}

export interface FeaturedRow {
  card_id: string;
  rank: number;
  score: number;
  reasons: string[];
}

/** Ranks the corpus by notability. Pure function of the card rows, so every sync recomputes it. */
export function buildFeaturedRows(rows: CardRow[]): FeaturedRow[] {
  const cards = rows.map((r) => JSON.parse(r.card_json) as ScorableCard);
  return [...rankFeatured(cards)].map(([card_id, v]) => ({ card_id, rank: v.rank, score: v.score, reasons: v.reasons }));
}

/** Replaces the whole featured set. The ranking is global, so it is never patched row by row. */
export function buildFeaturedSyncSql(rows: CardRow[]): string[] {
  // Created here too: local databases made by the Python pipeline's inline schema predate this table.
  const sql = [
    'CREATE TABLE IF NOT EXISTS featured_cards (card_id TEXT PRIMARY KEY, rank INTEGER NOT NULL, score INTEGER NOT NULL, reasons TEXT NOT NULL);',
    'DELETE FROM featured_cards;',
  ];
  for (const f of buildFeaturedRows(rows)) {
    sql.push(
      `INSERT INTO featured_cards (card_id, rank, score, reasons) VALUES (${[
        f.card_id,
        f.rank,
        f.score,
        JSON.stringify(f.reasons),
      ].map(q).join(', ')});`
    );
  }
  return sql;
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
 * Selects up to 2 representative preview messages for a chat session card on the timeline,
 * keeping the rest of the conversation in `card_details` until inspected.
 */
export function selectPreviewMessages(card: TimelineCard): SessionMessage[] {
  const msgs = card.messages || [];
  if (msgs.length <= 2) return msgs;

  if (card.anchor_quote) {
    const anchorIdx = msgs.findIndex(
      (m) =>
        m.text === card.anchor_quote ||
        m.text.includes(card.anchor_quote!) ||
        card.anchor_quote!.includes(m.text)
    );
    if (anchorIdx > 0) {
      return [msgs[anchorIdx - 1], msgs[anchorIdx]];
    }
    if (anchorIdx === 0) {
      return [msgs[0], msgs[1]];
    }
  }

  return msgs.slice(0, 2);
}

/**
 * Splits a full `TimelineCard` into its hot timeline summary (`summaryCard`) and optional cold
 * inspector payload (`detailPayload`) stored in `card_details`.
 */
export function splitCardPayload(card: TimelineCard): {
  summaryCard: TimelineCard;
  detailPayload: CardDetailPayload | null;
} {
  const summaryCard: TimelineCard = { ...card };
  const detail: CardDetailPayload = {};
  let hasDetail = false;

  if (card.messages && card.messages.length > 2) {
    detail.messages = card.messages;
    summaryCard.messages = selectPreviewMessages(card);
    hasDetail = true;
  }
  if (card.transcript) {
    detail.transcript = card.transcript;
    // Keep verbatim transcript on audio cards so it is always present in card_json
    if (card.channel !== 'audio') {
      delete summaryCard.transcript;
    }
    hasDetail = true;
  }
  if (card.body) {
    detail.body = card.body;
    delete summaryCard.body;
    hasDetail = true;
  }
  if (card.subject) {
    detail.subject = card.subject;
    delete summaryCard.subject;
    hasDetail = true;
  }
  if (card.attachments && card.attachments.length > 0) {
    detail.attachments = card.attachments;
    delete summaryCard.attachments;
    hasDetail = true;
  }

  return {
    summaryCard,
    detailPayload: hasDetail ? detail : null,
  };
}

/** Merges a summary `TimelineCard` with its cold `CardDetailPayload` from `card_details`. */
export function mergeCardDetail(
  summaryCard: TimelineCard,
  detailJson: string | CardDetailPayload | null | undefined
): TimelineCard {
  if (!detailJson) return summaryCard;
  const detail: CardDetailPayload =
    typeof detailJson === 'string' ? (JSON.parse(detailJson) as CardDetailPayload) : detailJson;
  return {
    ...summaryCard,
    ...(detail.messages ? { messages: detail.messages } : {}),
    ...(detail.transcript ? { transcript: detail.transcript } : {}),
    ...(detail.body ? { body: detail.body } : {}),
    ...(detail.subject ? { subject: detail.subject } : {}),
    ...(detail.attachments ? { attachments: detail.attachments } : {}),
  };
}

/**
 * Expands stored TimelineCards back into their constituent RawEvidenceItems so cards
 * remain the single source of truth in the database without needing a separate raw_evidence table.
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
        quote: card.anchor_quote || (card.channel === 'audio' && card.transcript ? card.transcript.trim().slice(0, 300) : card.anchor_quote),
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
    const { summaryCard, detailPayload } = splitCardPayload(card);
    const card_json = JSON.stringify(summaryCard);
    const detail_json = detailPayload ? JSON.stringify(detailPayload) : null;
    const search_text = buildSearchText(card);
    const exhibit = normalizeExhibitName(card.provenance?.exhibit || '');
    const year_month = card.start_time_utc.slice(0, 7);
    const exhibit_type = classifyExhibitType(card);
    return {
      id: card.id,
      exhibit,
      year_month,
      start_time_utc: card.start_time_utc,
      end_time_utc: card.end_time_utc,
      track: card.track,
      channel: card.channel,
      exhibit_type,
      message_count: card.message_count,
      hash: createHash('sha1')
        .update(`${card_json}\n${detail_json ?? ''}\n${search_text}\n${exhibit}\n${exhibit_type}`)
        .digest('hex'),
      search_text,
      card_json,
      detail_json,
      filename: card.filename || card.provenance?.filename || null,
      bates: card.bates || card.provenance?.bates || null,
      actors: Array.from(new Set(card.participants.map(actorKey))),
      tags: Array.from(new Set(card.tags)),
    };
  });
}

export function buildStaticMeta(raw: RawEvidenceItem[]): StaticMeta {
  const deduped = deduplicateRawItems(raw);
  const d = computeDensities(deduped);
  const corpusActorStats: NonNullable<StaticMeta['corpusActorStats']> = {};

  const ensureStat = (rawName: string) => {
    const name = cleanActorName(rawName);
    const key = name.toLowerCase();
    let entry = corpusActorStats[key];
    if (!entry) {
      entry = {
        name,
        totalCount: 0,
        sentCount: 0,
        receivedCount: 0,
        publicRepresentationCount: 0,
        regulatoryCount: 0,
        privateRealityCount: 0,
      };
      corpusActorStats[key] = entry;
    }
    return entry;
  };

  for (const item of deduped) {
    const fromClean = cleanActorName(item.actors.from);
    if (fromClean && fromClean !== 'Unknown') {
      ensureStat(fromClean).sentCount++;
    }
    const toCleanList = (item.actors.to || []).map(cleanActorName).filter((n) => n && n !== 'Unknown');
    for (const toName of toCleanList) {
      if (toName !== fromClean) {
        ensureStat(toName).receivedCount++;
      }
    }
    const participants = new Set<string>([
      ...(fromClean && fromClean !== 'Unknown' ? [fromClean] : []),
      ...toCleanList,
    ]);
    for (const actorName of participants) {
      const st = ensureStat(actorName);
      st.totalCount++;
      if (item.track === 'public_representation') st.publicRepresentationCount++;
      else if (item.track === 'regulatory') st.regulatoryCount++;
      else if (item.track === 'private_reality') st.privateRealityCount++;
    }
  }

  return {
    totalRecords: deduped.length,
    yearDensity: d.yearDensity,
    totalMonthDensity: d.totalMonthDensity,
    trackMonthDensity: d.trackMonthDensity,
    actorProfiles: d.actorProfiles,
    actorsList: d.actorsList,
    corpusActorStats,
    actorDossiers: Object.values(actorDossiersSeed as Record<string, ActorWikiEntry>),
  };
}

const q = (v: string | number | null): string =>
  v === null ? 'NULL' : typeof v === 'number' ? String(v) : `'${v.replace(/'/g, "''")}'`;

function deleteCardSql(id: string): string[] {
  return [
    `DELETE FROM card_actors WHERE card_id = ${q(id)};`,
    `DELETE FROM card_tags WHERE card_id = ${q(id)};`,
    `DELETE FROM card_details WHERE card_id = ${q(id)};`,
    `DELETE FROM card_search WHERE card_id = ${q(id)};`,
    `DELETE FROM cards WHERE id = ${q(id)};`,
  ];
}

function insertCardSql(row: CardRow): string[] {
  const sql = [
    `INSERT INTO cards (id, exhibit, year_month, start_time_utc, end_time_utc, track, channel, exhibit_type, message_count, hash, card_json) VALUES (${[
      row.id,
      row.exhibit,
      row.year_month,
      row.start_time_utc,
      row.end_time_utc,
      row.track,
      row.channel,
      row.exhibit_type,
      row.message_count,
      row.hash,
      row.card_json,
    ].map(q).join(', ')});`,
    `INSERT INTO card_search (card_id, search_text) VALUES (${q(row.id)}, ${q(row.search_text)});`,
  ];
  if (row.detail_json !== null) {
    sql.push(
      `INSERT INTO card_details (card_id, detail_json) VALUES (${q(row.id)}, ${q(row.detail_json)});`
    );
  }
  for (const a of row.actors) {
    sql.push(
      `INSERT INTO card_actors (actor, card_id, message_count) VALUES (${q(a)}, ${q(row.id)}, ${q(row.message_count)});`
    );
  }
  for (const t of row.tags) {
    sql.push(`INSERT INTO card_tags (tag, card_id) VALUES (${q(t)}, ${q(row.id)});`);
  }
  return sql;
}

function buildExhibitSyncSql(rows: CardRow[]): string[] {
  const byExhibit = new Map<
    string,
    {
      filename: string | null;
      pdfFilename: string;
      audioFilename: string;
      bates: string | null;
      cardCount: number;
      recordCount: number;
    }
  >();
  for (const row of rows) {
    if (!row.exhibit) continue;
    let entry = byExhibit.get(row.exhibit);
    if (!entry) {
      const specialExh = row.exhibit === 'Trial Exh. 1349-1' ? 'Trial Exh. 1349 -1' : row.exhibit;
      const hasRealPdf =
        Boolean(row.filename) &&
        row.filename!.toLowerCase().endsWith('.pdf') &&
        !row.filename!.toLowerCase().startsWith('trial-exh-');
      const pdfFilename = hasRealPdf ? row.filename! : `${specialExh}.pdf`;
      const audioFilename = `audio/${specialExh}.wav`;
      entry = {
        filename: row.filename,
        pdfFilename,
        audioFilename,
        bates: row.bates,
        cardCount: 0,
        recordCount: 0,
      };
      byExhibit.set(row.exhibit, entry);
    }
    if (!entry.filename && row.filename) entry.filename = row.filename;
    if (!entry.bates && row.bates) entry.bates = row.bates;
    entry.cardCount += 1;
    entry.recordCount += row.message_count;
  }

  const sql: string[] = ['DELETE FROM exhibits;'];
  for (const [exhibit, info] of byExhibit.entries()) {
    sql.push(
      `INSERT INTO exhibits (exhibit, filename, pdf_filename, audio_filename, bates, card_count, record_count) VALUES (${[
        exhibit,
        info.filename,
        info.pdfFilename,
        info.audioFilename,
        info.bates,
        info.cardCount,
        info.recordCount,
      ].map(q).join(', ')});`
    );
  }
  return sql;
}

function buildCatalogSyncSql(rows: CardRow[], meta: StaticMeta): string[] {
  const sql: string[] = [];

  // 1. actors & actor_aliases
  sql.push('DELETE FROM actors;');
  sql.push('DELETE FROM actor_aliases;');

  const statsByKey = meta.corpusActorStats ?? {};
  const actorRowsMap = new Map<
    string,
    {
      actorKey: string;
      name: string;
      shortName: string;
      initials: string;
      role: string;
      organization: string;
      photo: string | null;
      importance: number;
      gradient: string;
      ringColor: string;
      accentColor: string;
      isFeatured: number;
      totalCount: number;
      sentCount: number;
      receivedCount: number;
      publicRepresentationCount: number;
      regulatoryCount: number;
      privateRealityCount: number;
    }
  >();

  for (const [rawName, known] of Object.entries(KNOWN_ACTORS)) {
    const actorKey = rawName.trim().toLowerCase();
    const st = statsByKey[actorKey];
    const totalCount = st?.totalCount ?? 0;
    const photo = known.photo ?? null;
    const importance = known.importance ?? 99;
    const isFeatured =
      totalCount > 0 && (totalCount >= 2 || Boolean(photo) || importance <= 25) ? 1 : 0;

    actorRowsMap.set(actorKey, {
      actorKey,
      name: rawName.trim(),
      shortName: known.short,
      initials: getInitials(rawName.trim()),
      role: known.role,
      organization: known.org,
      photo,
      importance,
      gradient: known.gradient,
      ringColor: 'ring-slate-900',
      accentColor: '#0f172a',
      isFeatured,
      totalCount,
      sentCount: st?.sentCount ?? 0,
      receivedCount: st?.receivedCount ?? 0,
      publicRepresentationCount: st?.publicRepresentationCount ?? 0,
      regulatoryCount: st?.regulatoryCount ?? 0,
      privateRealityCount: st?.privateRealityCount ?? 0,
    });
  }

  for (const [actorKey, st] of Object.entries(statsByKey)) {
    if (actorRowsMap.has(actorKey)) continue;
    const known =
      KNOWN_ACTORS[st.name] ||
      Object.entries(KNOWN_ACTORS).find(([k]) => k.toLowerCase() === actorKey)?.[1];
    const photo = known?.photo ?? null;
    const importance = known?.importance ?? 99;
    const isFeatured =
      st.totalCount > 0 && (st.totalCount >= 2 || Boolean(photo) || importance <= 25) ? 1 : 0;

    actorRowsMap.set(actorKey, {
      actorKey,
      name: st.name,
      shortName: known?.short || st.name,
      initials: getInitials(st.name),
      role: known?.role || 'Trial Custodian / Witness',
      organization: known?.org || 'Theranos Admitted Exhibit',
      photo,
      importance,
      gradient: known?.gradient || getDefaultActorGradient(st.name),
      ringColor: 'ring-slate-900',
      accentColor: '#0f172a',
      isFeatured,
      totalCount: st.totalCount,
      sentCount: st.sentCount,
      receivedCount: st.receivedCount,
      publicRepresentationCount: st.publicRepresentationCount,
      regulatoryCount: st.regulatoryCount,
      privateRealityCount: st.privateRealityCount,
    });
  }

  for (const a of actorRowsMap.values()) {
    sql.push(
      `INSERT INTO actors (actor_key, name, short_name, initials, role, organization, photo, importance, gradient, ring_color, accent_color, is_featured, total_count, sent_count, received_count, public_representation_count, regulatory_count, private_reality_count) VALUES (${[
        a.actorKey,
        a.name,
        a.shortName,
        a.initials,
        a.role,
        a.organization,
        a.photo,
        a.importance,
        a.gradient,
        a.ringColor,
        a.accentColor,
        a.isFeatured,
        a.totalCount,
        a.sentCount,
        a.receivedCount,
        a.publicRepresentationCount,
        a.regulatoryCount,
        a.privateRealityCount,
      ].map(q).join(', ')});`
    );
  }

  for (const [aliasKey, canonicalName] of Object.entries(ACTOR_DISPLAY_OVERRIDES)) {
    const cleanKey = aliasKey.trim().toLowerCase();
    const targetKey = canonicalName.trim().toLowerCase();
    sql.push(
      `INSERT INTO actor_aliases (alias_key, actor_key, canonical_name) VALUES (${[
        cleanKey,
        targetKey,
        canonicalName.trim(),
      ].map(q).join(', ')});`
    );
  }

  // 2. eras
  sql.push('DELETE FROM eras;');
  for (const era of Object.values(ERA_DETAILS)) {
    const recordCount = meta.yearDensity[era.year] ?? 0;
    sql.push(
      `INSERT INTO eras (year, name, milestone, color, dot_color, badge_bg, badge_border, badge_text, summary, record_count) VALUES (${[
        era.year,
        era.name,
        era.milestone,
        era.color,
        era.dotColor,
        era.badgeBg,
        era.badgeBorder,
        era.badgeText,
        era.summary,
        recordCount,
      ].map(q).join(', ')});`
    );
  }

  // 3. tags
  sql.push('DELETE FROM tags;');
  const tagStats = new Map<string, { cardCount: number; recordCount: number }>();
  for (const row of rows) {
    for (const rawTag of row.tags) {
      const tag = rawTag.toLowerCase();
      let st = tagStats.get(tag);
      if (!st) {
        st = { cardCount: 0, recordCount: 0 };
        tagStats.set(tag, st);
      }
      st.cardCount += 1;
      st.recordCount += row.message_count;
    }
  }
  const allTagKeys = new Set<string>([
    ...Object.keys(TAG_LABELS),
    ...Array.from(HIDDEN_REDUNDANT_TAGS),
    ...Array.from(tagStats.keys()),
  ]);
  for (const tag of allTagKeys) {
    const st = tagStats.get(tag);
    const label = TAG_LABELS[tag] || formatTagLabel(tag);
    const isHidden = HIDDEN_REDUNDANT_TAGS.has(tag) ? 1 : 0;
    sql.push(
      `INSERT INTO tags (tag, label, is_hidden, card_count, record_count) VALUES (${[
        tag,
        label,
        isHidden,
        st?.cardCount ?? 0,
        st?.recordCount ?? 0,
      ].map(q).join(', ')});`
    );
  }

  // 4. tracks
  sql.push('DELETE FROM tracks;');
  for (const tr of Object.values(TRACK_DEFINITIONS)) {
    let cardCount = 0;
    let recordCount = 0;
    const exhibits = new Set<string>();
    for (const row of rows) {
      if (row.track === tr.id) {
        cardCount += 1;
        recordCount += row.message_count;
        if (row.exhibit) exhibits.add(row.exhibit);
      }
    }
    sql.push(
      `INSERT INTO tracks (id, label, short_label, badge_class, card_badge_class, hover_border_class, bar_color, sort_order, card_count, record_count, exhibit_count) VALUES (${[
        tr.id,
        tr.label,
        tr.shortLabel,
        tr.badgeClass,
        tr.cardBadgeClass,
        tr.hoverBorderClass,
        tr.barColor,
        tr.sortOrder,
        cardCount,
        recordCount,
        exhibits.size,
      ].map(q).join(', ')});`
    );
  }

  // 5. exhibit_types
  sql.push('DELETE FROM exhibit_types;');
  const parsedCards = rows.map((r) => ({
    row: r,
    card: JSON.parse(r.card_json) as TimelineCard,
  }));
  EXHIBIT_TYPES.forEach((et, idx) => {
    let cardCount = 0;
    let recordCount = 0;
    for (const { row, card } of parsedCards) {
      if (cardMatchesExhibitType(card, et.id)) {
        cardCount += 1;
        recordCount += row.message_count;
      }
    }
    sql.push(
      `INSERT INTO exhibit_types (id, label, description, sort_order, card_count, record_count) VALUES (${[
        et.id,
        et.label,
        et.description,
        idx + 1,
        cardCount,
        recordCount,
      ].map(q).join(', ')});`
    );
  });

  // 6. month_density
  sql.push('DELETE FROM month_density;');
  for (const [ym, totalCount] of Object.entries(meta.totalMonthDensity)) {
    const tr = meta.trackMonthDensity[ym] || {
      private_reality: 0,
      public_representation: 0,
      regulatory: 0,
    };
    sql.push(
      `INSERT INTO month_density (year_month, total_count, private_reality_count, public_representation_count, regulatory_count) VALUES (${[
        ym,
        totalCount,
        tr.private_reality ?? 0,
        tr.public_representation ?? 0,
        tr.regulatory ?? 0,
      ].map(q).join(', ')});`
    );
  }

  // 7. actor_dossiers
  sql.push('DELETE FROM actor_dossiers;');
  for (const entry of Object.values(actorDossiersSeed as Record<string, ActorWikiEntry>)) {
    const actorKey = (entry.canonicalName || entry.name).trim().toLowerCase();
    sql.push(
      `INSERT INTO actor_dossiers (actor_key, slug, name, canonical_name, aliases_json, role, organization, category, photo, gradient, initials, born, died, education, tenure, trial_status, court_case, criminal_verdict, sentence, current_status, summary, biography, theranos_history, downfall_and_scandal, trial_and_legal, key_achievements_json, famous_quotes_json, key_exhibits_json, dossier_json) VALUES (${[
        actorKey,
        entry.slug,
        entry.name,
        entry.canonicalName,
        JSON.stringify(entry.aliases || []),
        entry.role,
        entry.organization,
        entry.category,
        entry.photo ?? null,
        entry.gradient ?? null,
        entry.initials,
        entry.born ?? null,
        entry.died ?? null,
        entry.education ?? null,
        entry.tenure ?? null,
        entry.trialStatus ?? null,
        entry.courtCase ?? null,
        entry.criminalVerdict ?? null,
        entry.sentence ?? null,
        entry.currentStatus ?? null,
        entry.summary,
        entry.biography,
        entry.theranosHistory,
        entry.downfallAndScandal ?? null,
        entry.trialAndLegal ?? null,
        JSON.stringify(entry.keyAchievements || []),
        JSON.stringify(entry.famousQuotes || []),
        JSON.stringify(entry.keyExhibits || []),
        JSON.stringify(entry),
      ].map(q).join(', ')});`
    );
  }

  return sql;
}

export interface SyncPlan {
  sql: string[];
  added: number;
  updated: number;
  removed: number;
  unchanged: number;
}

export function planSync(
  rows: CardRow[],
  existing: Map<string, string>,
  meta: StaticMeta,
  options: { forceCatalogSync?: boolean; hadFeatured?: boolean } = {}
): SyncPlan {
  const sql: string[] = [];
  let added = 0, updated = 0, unchanged = 0;
  const hadFeatured = options.hadFeatured ?? true;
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

  if (added + updated + removed > 0 || existing.size === 0 || options.forceCatalogSync) {
    sql.push(...buildExhibitSyncSql(rows));
    sql.push(...buildCatalogSyncSql(rows, meta));
  }

  // Notability is relative to the whole corpus, so refresh it whenever any card changed (or it was never built).
  if (added + updated + removed > 0 || existing.size === 0 || options.forceCatalogSync || !hadFeatured) {
    sql.push(...buildFeaturedSyncSql(rows));
  }

  sql.push(
    `INSERT INTO meta (key, value) VALUES ('static', ${q(JSON.stringify(meta))}) ON CONFLICT(key) DO UPDATE SET value = excluded.value;`
  );
  return { sql, added, updated, removed, unchanged };
}

export function loadStoredCards(db: SqliteAdapter): TimelineCard[] {
  const hasDetails = db
    .queryAll<{ name: string }>("SELECT name FROM sqlite_master WHERE type='table' AND name='card_details'")
    .length > 0;

  if (hasDetails) {
    const rows = db.queryAll<{ card_json: string; detail_json: string | null }>(
      'SELECT c.card_json, cd.detail_json FROM cards c LEFT JOIN card_details cd ON cd.card_id = c.id ORDER BY c.start_time_utc, c.id'
    );
    return rows.map((r) => mergeCardDetail(JSON.parse(r.card_json) as TimelineCard, r.detail_json));
  }

  const rows = db.queryAll<{ card_json: string }>(
    'SELECT card_json FROM cards ORDER BY start_time_utc, id'
  );
  return rows.map((r) => JSON.parse(r.card_json) as TimelineCard);
}

/**
 * Syncs incoming RawEvidenceItems directly into `cards`, `card_details`, `card_search`,
 * `exhibits`, `card_actors`, `card_tags`, and `meta`.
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
  const actorCountRow = db.queryAll<{ n: number }>('SELECT COUNT(*) AS n FROM actors')[0];
  const forceCatalogSync = !actorCountRow || Number(actorCountRow.n) === 0;
  const hasFeaturedTable =
    db.queryAll<{ name: string }>("SELECT name FROM sqlite_master WHERE type='table' AND name='featured_cards'").length > 0;
  const hadFeatured =
    hasFeaturedTable && Number(db.queryAll<{ n: number }>('SELECT COUNT(*) AS n FROM featured_cards')[0]?.n ?? 0) > 0;
  const plan = planSync(rows, existing, meta, { forceCatalogSync, hadFeatured });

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
