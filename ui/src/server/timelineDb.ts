import type { ActorAccountSummary, TimelineCard } from '../types';
import type { TimelineApiResponse, TimelineQueryParams } from '../utils/timelineApi';
import { EXHIBIT_TYPES } from '../utils/exhibitTypes';
import { cleanActorName } from '../utils/formatters';

/** Subset of the Cloudflare D1 binding API used here, so tests can back it with bun:sqlite or HTTP D1. */
export interface D1Like {
  prepare(sql: string): D1StatementLike;
}
export interface D1StatementLike {
  bind(...values: unknown[]): D1StatementLike;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
}

export interface CloudflareHttpD1Config {
  accountId?: string;
  databaseId?: string;
  apiToken?: string;
}

export const DEFAULT_CLOUDFLARE_ACCOUNT_ID = 'e96cc6d9d91f994a72f496941b6bfbbd';
export const DEFAULT_D1_DATABASE_ID = '1e653892-caa7-4709-894d-4450058cdef2';

/**
 * Creates a D1Like client backed by the Cloudflare D1 HTTP REST API.
 * Used in local development (`vite dev`) or environments where `CLOUDFLARE_API_TOKEN` is supplied
 * instead of a Worker `env.DB` binding.
 */
export function createCloudflareHttpD1(config: CloudflareHttpD1Config = {}): D1Like {
  const accountId = config.accountId || DEFAULT_CLOUDFLARE_ACCOUNT_ID;
  const databaseId = config.databaseId || DEFAULT_D1_DATABASE_ID;
  const apiToken = config.apiToken || '';
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database/${databaseId}/query`;

  async function runQuery<T>(sql: string, params: unknown[]): Promise<T[]> {
    if (!apiToken) {
      throw new Error('Cloudflare D1 binding (env.DB) or CLOUDFLARE_API_TOKEN is required');
    }
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ sql, params }),
    });
    if (!res.ok) {
      throw new Error(`Cloudflare D1 HTTP error (${res.status}): ${await res.text()}`);
    }
    const payload = (await res.json()) as {
      success: boolean;
      errors?: Array<{ message: string }>;
      result?: Array<{ results?: T[] }>;
    };
    if (!payload.success) {
      throw new Error(payload.errors?.[0]?.message || 'Cloudflare D1 query failed');
    }
    return payload.result?.[0]?.results ?? [];
  }

  const makeStmt = (sql: string, bound: unknown[] = []): D1StatementLike => ({
    bind: (...values: unknown[]) => makeStmt(sql, values),
    all: async <T = Record<string, unknown>>() => ({
      results: await runQuery<T>(sql, bound),
    }),
    first: async <T = Record<string, unknown>>() => {
      const rows = await runQuery<T>(sql, bound);
      return rows[0] ?? null;
    },
  });

  return {
    prepare: (sql: string) => makeStmt(sql),
  };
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

/** Extracts normalized lowercase alphanumeric search tokens from a free-text query. */
export function toSearchTokens(search: string): string[] {
  const tokens = search.toLowerCase().match(/[\p{L}\p{N}]+/gu);
  if (!tokens) return [];
  return tokens.slice(0, MAX_SEARCH_TOKENS);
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

  const typeClauses = EXHIBIT_TYPES.filter((t) =>
    params.selectedExhibitTypes?.includes(t.id)
  ).map((t) => t.sql);
  if (typeClauses.length > 0) {
    where.push(`(${typeClauses.join(' OR ')})`);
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

  if (params.searchQuery && params.searchQuery.trim()) {
    const tokens = toSearchTokens(params.searchQuery);
    if (tokens.length === 0) {
      where.push('0');
    } else {
      for (const token of tokens) {
        where.push('instr(c.search_text, ?) > 0');
        binds.push(token);
      }
    }
  }

  return { where, binds };
}

async function loadStaticMeta(db: D1Like): Promise<StaticMeta | null> {
  const row = await db
    .prepare("SELECT value FROM meta WHERE key = 'static'")
    .first<{ value: string }>();
  return row ? (JSON.parse(row.value) as StaticMeta) : null;
}

export async function queryTimelineDb(
  db: D1Like | null | undefined,
  params: TimelineQueryParams,
  httpFallbackConfig?: CloudflareHttpD1Config
): Promise<TimelineApiResponse> {
  const limit = Math.max(1, Math.min(100, params.limit ?? 30));
  const activeDb: D1Like =
    db && typeof db.prepare === 'function' ? db : createCloudflareHttpD1(httpFallbackConfig);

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

  const { results } = await activeDb
    .prepare(sql)
    .bind(...binds, limit + 1)
    .all<{ card_json: string; start_time_utc: string; id: string }>();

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

  const nonDate = buildFilters(params, false);
  if (nonDate.where.length === 0 && meta) {
    response.monthDensity = meta.totalMonthDensity;
    return response;
  }

  const densitySql =
    'SELECT substr(c.start_time_utc, 1, 7) AS ym, SUM(c.message_count) AS n FROM cards c' +
    (nonDate.where.length ? ` WHERE ${nonDate.where.join(' AND ')}` : '') +
    ' GROUP BY ym';
  const { results: densityRows } = await activeDb
    .prepare(densitySql)
    .bind(...binds.slice(0, 0), ...nonDate.binds)
    .all<{ ym: string; n: number }>();

  const monthDensity: Record<string, number> = {};
  for (const r of densityRows) {
    if (/^\d{4}-\d{2}$/.test(r.ym)) monthDensity[r.ym] = Number(r.n);
  }
  response.monthDensity = monthDensity;
  return response;
}
