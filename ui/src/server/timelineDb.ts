import type { ActorAccountSummary, TimelineCard } from '../types';
import type { TimelineApiResponse, TimelineQueryParams } from '../utils/timelineApi';
import { cleanActorName } from '../utils/formatters';
import compiledSnapshot from './compiledSnapshot.json';

/** Subset of the Cloudflare D1 binding API used here, so tests can back it with bun:sqlite. */
export interface D1Like {
  prepare(sql: string): D1StatementLike;
}
export interface D1StatementLike {
  bind(...values: unknown[]): D1StatementLike;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
}

interface StaticMeta {
  totalRecords: number;
  yearDensity: Record<number, number>;
  totalMonthDensity: Record<string, number>;
  trackMonthDensity: Record<string, Record<string, number>>;
  actorProfiles: ActorAccountSummary[];
  actorsList: string[];
}

interface CompiledSnapshot {
  meta: StaticMeta;
  cards: TimelineCard[];
}

interface IndexedSnapshotCard {
  card: TimelineCard;
  actorSet: Set<string>;
  tagSet: Set<string>;
  words: string[];
}

const MAX_SEARCH_TOKENS = 8;

let cachedSnapshotIndex: { meta: StaticMeta; items: IndexedSnapshotCard[] } | null = null;

function buildCardSearchText(card: TimelineCard): string {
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

function getSnapshotIndex(): { meta: StaticMeta; items: IndexedSnapshotCard[] } {
  if (!cachedSnapshotIndex) {
    const raw = compiledSnapshot as unknown as CompiledSnapshot;
    const items: IndexedSnapshotCard[] = raw.cards.map((card) => ({
      card,
      actorSet: new Set(card.participants.map((p) => cleanActorName(p).toLowerCase())),
      tagSet: new Set(card.tags),
      words: Array.from(
        new Set(buildCardSearchText(card).toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
      ),
    }));
    cachedSnapshotIndex = { meta: raw.meta, items };
  }
  return cachedSnapshotIndex;
}

/** Turns free text into a safe FTS5 query: every token is quoted, prefix-matched and AND-ed. */
export function toFtsQuery(search: string): string | null {
  const tokens = search.toLowerCase().match(/[\p{L}\p{N}]+/gu);
  if (!tokens) return null;
  return tokens
    .slice(0, MAX_SEARCH_TOKENS)
    .map((t) => `"${t}"*`)
    .join(' AND ');
}

function parseCursor(cursor: string | null | undefined): [string, string] | null {
  if (!cursor) return null;
  const i = cursor.indexOf('|');
  if (i <= 0) return null;
  return [cursor.slice(0, i), cursor.slice(i + 1)];
}

function normalizeFilterActors(params: TimelineQueryParams): string[] {
  return (
    params.selectedActors && params.selectedActors.length > 0
      ? params.selectedActors
      : params.selectedActor
      ? [params.selectedActor]
      : []
  ).map((a) => cleanActorName(a).toLowerCase());
}

function parseSearchTokens(search: string | undefined): string[] | null {
  const trimmed = search?.trim();
  if (!trimmed) return null;
  const tokens = trimmed.toLowerCase().match(/[\p{L}\p{N}]+/gu);
  return tokens ? tokens.slice(0, MAX_SEARCH_TOKENS) : [];
}

function buildFilters(params: TimelineQueryParams, includeDate: boolean) {
  const where: string[] = [];
  const binds: unknown[] = [];

  if (includeDate) {
    if (params.selectedDateRange) {
      where.push('c.start_time_utc >= ? AND c.start_time_utc < ?');
      binds.push(params.selectedDateRange[0], `${params.selectedDateRange[1]}-32`);
    } else if (params.selectedYear) {
      where.push('c.start_time_utc >= ? AND c.start_time_utc < ?');
      binds.push(`${params.selectedYear}-01`, `${params.selectedYear}-13`);
    }
  }

  if (params.selectedTrack && params.selectedTrack !== 'all') {
    where.push('c.track = ?');
    binds.push(params.selectedTrack);
  }

  if (params.selectedTag) {
    where.push('c.id IN (SELECT card_id FROM card_tags WHERE tag = ?)');
    binds.push(params.selectedTag);
  }

  const actors = normalizeFilterActors(params);
  if (actors.length > 0) {
    where.push(
      `c.id IN (SELECT card_id FROM card_actors WHERE actor IN (${actors.map(() => '?').join(', ')}))`
    );
    binds.push(...actors);
  }

  const search = params.searchQuery?.trim();
  if (search) {
    const fts = toFtsQuery(search);
    if (fts) {
      where.push('c.seq IN (SELECT rowid FROM cards_fts WHERE cards_fts MATCH ?)');
      binds.push(fts);
    } else {
      where.push('0');
    }
  }

  return { where, binds };
}

function zeroMonths(): Record<string, number> {
  const out: Record<string, number> = {};
  for (let yr = 2008; yr <= 2016; yr++) {
    for (let m = 1; m <= 12; m++) out[`${yr}-${String(m).padStart(2, '0')}`] = 0;
  }
  return out;
}

function matchesSnapshotCard(
  item: IndexedSnapshotCard,
  params: TimelineQueryParams,
  actors: string[],
  searchTokens: string[] | null,
  includeDate: boolean
): boolean {
  const { card } = item;
  if (includeDate) {
    if (params.selectedDateRange) {
      if (
        !(
          card.start_time_utc >= params.selectedDateRange[0] &&
          card.start_time_utc < `${params.selectedDateRange[1]}-32`
        )
      ) {
        return false;
      }
    } else if (params.selectedYear) {
      if (
        !(
          card.start_time_utc >= `${params.selectedYear}-01` &&
          card.start_time_utc < `${params.selectedYear}-13`
        )
      ) {
        return false;
      }
    }
  }

  if (params.selectedTrack && params.selectedTrack !== 'all') {
    if (card.track !== params.selectedTrack) return false;
  }

  if (params.selectedTag) {
    if (!item.tagSet.has(params.selectedTag)) return false;
  }

  if (actors.length > 0) {
    if (!actors.some((a) => item.actorSet.has(a))) return false;
  }

  if (searchTokens !== null) {
    if (searchTokens.length === 0) return false;
    if (!searchTokens.every((t) => item.words.some((w) => w.startsWith(t)))) return false;
  }

  return true;
}

export function queryTimelineSnapshot(params: TimelineQueryParams = {}): TimelineApiResponse {
  const { meta, items } = getSnapshotIndex();
  const limit = Math.min(Math.max(params.limit ?? 30, 1), 100);
  const actors = normalizeFilterActors(params);
  const searchTokens = parseSearchTokens(params.searchQuery);
  const cursor = parseCursor(params.cursor);

  const matched: TimelineCard[] = [];
  for (const item of items) {
    if (cursor) {
      const { start_time_utc, id } = item.card;
      if (start_time_utc < cursor[0] || (start_time_utc === cursor[0] && id <= cursor[1])) {
        continue;
      }
    }
    if (matchesSnapshotCard(item, params, actors, searchTokens, true)) {
      matched.push(item.card);
      if (matched.length > limit) break;
    }
  }

  const hasMore = matched.length > limit;
  const pageCards = hasMore ? matched.slice(0, limit) : matched;
  const last = pageCards[pageCards.length - 1];

  const response: TimelineApiResponse = {
    cards: pageCards,
    nextCursor: hasMore && last ? `${last.start_time_utc}|${last.id}` : null,
    hasMore,
    totalRecords: 0,
  };

  const includeMetadata = params.includeMetadata ?? !params.cursor;
  if (!includeMetadata) return response;

  response.totalRecords = meta.totalRecords;
  response.yearDensity = meta.yearDensity;
  response.totalMonthDensity = meta.totalMonthDensity;
  response.trackMonthDensity = meta.trackMonthDensity;
  response.actorProfiles = meta.actorProfiles;
  response.actorsList = meta.actorsList;

  const hasNonDateFilter =
    Boolean(params.selectedTrack && params.selectedTrack !== 'all') ||
    Boolean(params.selectedTag) ||
    actors.length > 0 ||
    searchTokens !== null;

  if (!hasNonDateFilter) {
    response.monthDensity = meta.totalMonthDensity;
  } else {
    const density = zeroMonths();
    for (const item of items) {
      if (matchesSnapshotCard(item, params, actors, searchTokens, false)) {
        const month = item.card.start_time_utc.slice(0, 7);
        if (month in density) density[month] += item.card.message_count;
      }
    }
    response.monthDensity = density;
  }

  return response;
}

async function loadStaticMeta(db: D1Like): Promise<StaticMeta | null> {
  const row = await db.prepare("SELECT value FROM meta WHERE key = 'static'").first<{ value: string }>();
  return row ? (JSON.parse(row.value) as StaticMeta) : null;
}

export async function queryTimelineDb(
  db?: D1Like | null,
  params: TimelineQueryParams = {}
): Promise<TimelineApiResponse> {
  if (!db || typeof db.prepare !== 'function') {
    return queryTimelineSnapshot(params);
  }
  const limit = Math.min(Math.max(params.limit ?? 30, 1), 100);
  const { where, binds } = buildFilters(params, true);

  const cursor = parseCursor(params.cursor);
  if (cursor) {
    where.push('(c.start_time_utc, c.id) > (?, ?)');
    binds.push(cursor[0], cursor[1]);
  }

  const sql =
    'SELECT c.card_json, c.start_time_utc, c.id FROM cards c' +
    (where.length ? ` WHERE ${where.join(' AND ')}` : '') +
    ' ORDER BY c.start_time_utc, c.id LIMIT ?';

  let results: Array<{ card_json: string; start_time_utc: string; id: string }>;
  try {
    const out = await db
      .prepare(sql)
      .bind(...binds, limit + 1)
      .all<{ card_json: string; start_time_utc: string; id: string }>();
    results = out.results;
  } catch (err: any) {
    if (err?.message && /no such table/i.test(err.message)) {
      return queryTimelineSnapshot(params);
    }
    throw err;
  }

  const hasMore = results.length > limit;
  const pageRows = hasMore ? results.slice(0, limit) : results;
  const last = pageRows[pageRows.length - 1];

  const response: TimelineApiResponse = {
    cards: pageRows.map((r) => JSON.parse(r.card_json) as TimelineCard),
    nextCursor: hasMore && last ? `${last.start_time_utc}|${last.id}` : null,
    hasMore,
    totalRecords: 0,
  };

  const includeMetadata = params.includeMetadata ?? !params.cursor;
  if (!includeMetadata) return response;

  const meta = await loadStaticMeta(db);
  if (meta) {
    response.totalRecords = meta.totalRecords;
    response.yearDensity = meta.yearDensity;
    response.totalMonthDensity = meta.totalMonthDensity;
    response.trackMonthDensity = meta.trackMonthDensity;
    response.actorProfiles = meta.actorProfiles;
    response.actorsList = meta.actorsList;
  }

  // Month density reflects every active filter except the date filter itself. When nothing
  // else is filtered it equals the precomputed totals, so skip the aggregate scan entirely.
  const nonDate = buildFilters(params, false);
  if (nonDate.where.length === 0 && meta) {
    response.monthDensity = meta.totalMonthDensity;
  } else {
    const agg = await db
      .prepare(
        'SELECT substr(c.start_time_utc, 1, 7) AS month, SUM(c.message_count) AS n FROM cards c' +
          (nonDate.where.length ? ` WHERE ${nonDate.where.join(' AND ')}` : '') +
          ' GROUP BY month'
      )
      .bind(...nonDate.binds)
      .all<{ month: string; n: number }>();
    const density = zeroMonths();
    for (const r of agg.results) if (r.month in density) density[r.month] = r.n;
    response.monthDensity = density;
  }

  return response;
}
