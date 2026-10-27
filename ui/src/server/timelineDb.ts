import type { ActorAccountSummary, TimelineCard } from '../types';
import type { TimelineApiResponse, TimelineQueryParams } from '../utils/timelineApi';
import { cleanActorName } from '../utils/formatters';
import { createSqliteBufferD1, getRemoteBlobD1, parseSqliteDatabaseBuffer } from './sqliteBlobDb';

export { createSqliteBufferD1, getRemoteBlobD1, parseSqliteDatabaseBuffer };

/** Subset of the Cloudflare D1 binding API used here, so tests can back it with bun:sqlite or SqliteBlobD1. */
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

const MAX_SEARCH_TOKENS = 8;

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

  const actors = (
    params.selectedActors && params.selectedActors.length > 0
      ? params.selectedActors
      : params.selectedActor
      ? [params.selectedActor]
      : []
  ).map((a) => cleanActorName(a).toLowerCase());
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

async function loadStaticMeta(db: D1Like): Promise<StaticMeta | null> {
  const row = await db.prepare("SELECT value FROM meta WHERE key = 'static'").first<{ value: string }>();
  return row ? (JSON.parse(row.value) as StaticMeta) : null;
}

export async function queryTimelineDb(
  db?: D1Like | null,
  params: TimelineQueryParams = {},
  blobBaseUrl?: string
): Promise<TimelineApiResponse> {
  let activeDb: D1Like =
    db && typeof db.prepare === 'function' ? db : await getRemoteBlobD1(blobBaseUrl);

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
    const out = await activeDb
      .prepare(sql)
      .bind(...binds, limit + 1)
      .all<{ card_json: string; start_time_utc: string; id: string }>();
    results = out.results;
  } catch (err: any) {
    if (err?.message && /no such table/i.test(err.message)) {
      activeDb = await getRemoteBlobD1(blobBaseUrl);
      const out = await activeDb
        .prepare(sql)
        .bind(...binds, limit + 1)
        .all<{ card_json: string; start_time_utc: string; id: string }>();
      results = out.results;
    } else {
      throw err;
    }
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

  const meta = await loadStaticMeta(activeDb);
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
    const agg = await activeDb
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
