import type { ActorAccountSummary, TimelineCard } from '../types';
import type { TimelineApiResponse, TimelineQueryParams } from '../utils/timelineApi';
import { EXHIBIT_TYPES } from '../utils/exhibitTypes';
import { cleanActorName } from '../utils/formatters';
import { toSearchTokens } from '../utils/search';
import type { CountSummary } from '../utils/counts';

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

export const DEFAULT_CLOUDFLARE_ACCOUNT_ID =
  (typeof process !== 'undefined' && process.env?.CLOUDFLARE_ACCOUNT_ID) || '';
export const DEFAULT_D1_DATABASE_ID =
  (typeof process !== 'undefined' && process.env?.D1_DATABASE_ID) || '';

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
    if (!accountId || !databaseId) {
      throw new Error('CLOUDFLARE_ACCOUNT_ID and D1_DATABASE_ID are required when using CLOUDFLARE_API_TOKEN');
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

export { toSearchTokens };

function parseCursor(cursor: string | null | undefined): [string, string] | null {
  if (!cursor) return null;
  const i = cursor.indexOf('|');
  if (i <= 0) return null;
  return [cursor.slice(0, i), cursor.slice(i + 1)];
}

interface FilterScope {
  /** Apply the selected date range / year. */
  date: boolean;
  /** Apply the selected actors. */
  actors: boolean;
}

function selectedActorKeys(params: TimelineQueryParams): string[] {
  const list =
    params.selectedActors && params.selectedActors.length > 0
      ? params.selectedActors
      : params.selectedActor
      ? [params.selectedActor]
      : [];
  return list.map((a) => cleanActorName(a).toLowerCase());
}

function buildFilters(params: TimelineQueryParams, scope: FilterScope) {
  const where: string[] = [];
  const binds: unknown[] = [];

  if (scope.date) {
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

  const actors = scope.actors ? selectedActorKeys(params) : [];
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

/** Distinct source documents; cards without an exhibit don't count as one. */
const EXHIBITS_SQL = "COUNT(DISTINCT NULLIF(c.exhibit, ''))";

const TRACKS = ['private_reality', 'public_representation', 'regulatory'] as const;

function emptyMonthMaps() {
  const monthDensity: Record<string, number> = {};
  const trackMonthDensity: Record<string, Record<string, number>> = {};
  for (let yr = 2006; yr <= 2016; yr++) {
    for (let m = 1; m <= 12; m++) {
      const key = `${yr}-${String(m).padStart(2, '0')}`;
      monthDensity[key] = 0;
      trackMonthDensity[key] = { private_reality: 0, public_representation: 0, regulatory: 0 };
    }
  }
  return { monthDensity, trackMonthDensity };
}

const whereSql = (where: string[]) => (where.length ? ` WHERE ${where.join(' AND ')}` : '');

export async function queryTimelineDb(
  db: D1Like | null | undefined,
  params: TimelineQueryParams,
  httpFallbackConfig?: CloudflareHttpD1Config
): Promise<TimelineApiResponse> {
  const limit = Math.max(1, Math.min(100, params.limit ?? 30));
  const activeDb: D1Like =
    db && typeof db.prepare === 'function' ? db : createCloudflareHttpD1(httpFallbackConfig);

  const { where, binds } = buildFilters(params, { date: true, actors: true });

  const cursor = parseCursor(params.cursor);
  if (cursor) {
    where.push('(c.start_time_utc, c.id) > (?, ?)');
    binds.push(cursor[0], cursor[1]);
  }

  const sql =
    'SELECT c.card_json, c.start_time_utc, c.id FROM cards c' +
    whereSql(where) +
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

  // Every count below is computed live from `cards`, so it always reflects the imported data and
  // the active filters (date range, exhibit types, search, actors, ...). Only the identity of
  // actors (photo / importance) and the unfiltered year / month aggregates come from `meta`.
  const full = buildFilters(params, { date: true, actors: true });
  const noDate = buildFilters(params, { date: false, actors: true });
  const noActor = buildFilters(params, { date: true, actors: false });

  const [meta, monthRows, trackRows, totalRow, actorRows, scopeRow] = await Promise.all([
    loadStaticMeta(activeDb),
    activeDb
      .prepare(
        'SELECT substr(c.start_time_utc, 1, 7) AS ym, c.track AS track, SUM(c.message_count) AS n FROM cards c' +
          whereSql(noDate.where) +
          ' GROUP BY ym, track'
      )
      .bind(...noDate.binds)
      .all<{ ym: string; track: string; n: number }>(),
    activeDb
      .prepare(
        `SELECT c.track AS track, COUNT(*) AS cards, SUM(c.message_count) AS records, ${EXHIBITS_SQL} AS exhibits FROM cards c` +
          whereSql(full.where) +
          ' GROUP BY c.track'
      )
      .bind(...full.binds)
      .all<{ track: string; cards: number; records: number; exhibits: number }>(),
    // Distinct exhibits can't be summed across tracks (one exhibit may span several), so count them overall too
    activeDb
      .prepare(`SELECT ${EXHIBITS_SQL} AS exhibits FROM cards c` + whereSql(full.where))
      .bind(...full.binds)
      .first<{ exhibits: number }>(),
    activeDb
      .prepare(
        'SELECT ca.actor AS actor, SUM(c.message_count) AS n FROM cards c JOIN card_actors ca ON ca.card_id = c.id' +
          whereSql(noActor.where) +
          ' GROUP BY ca.actor'
      )
      .bind(...noActor.binds)
      .all<{ actor: string; n: number }>(),
    activeDb
      .prepare(
        'SELECT COALESCE(SUM(c.message_count), 0) AS n FROM cards c' + whereSql(noActor.where)
      )
      .bind(...noActor.binds)
      .first<{ n: number }>(),
  ]);

  if (meta) {
    response.yearDensity = meta.yearDensity;
    response.totalMonthDensity = meta.totalMonthDensity;
  }

  const { monthDensity, trackMonthDensity } = emptyMonthMaps();
  for (const r of monthRows.results) {
    if (!/^\d{4}-\d{2}$/.test(r.ym) || monthDensity[r.ym] === undefined) continue;
    const n = Number(r.n);
    monthDensity[r.ym] += n;
    if (trackMonthDensity[r.ym][r.track] !== undefined) trackMonthDensity[r.ym][r.track] += n;
  }
  response.monthDensity = monthDensity;
  response.trackMonthDensity = trackMonthDensity;

  const trackTotals: Record<string, CountSummary> = {};
  for (const t of TRACKS) trackTotals[t] = { records: 0, cards: 0, exhibits: 0 };
  const totals: CountSummary = { records: 0, cards: 0, exhibits: Number(totalRow?.exhibits ?? 0) };
  for (const r of trackRows.results) {
    trackTotals[r.track] = { records: Number(r.records), cards: Number(r.cards), exhibits: Number(r.exhibits) };
    totals.records += Number(r.records);
    totals.cards += Number(r.cards);
  }
  response.totals = totals;
  response.trackTotals = trackTotals;
  response.totalRecords = totals.records;
  response.actorScopeRecords = Number(scopeRow?.n ?? 0);

  const actorCounts = new Map(actorRows.results.map((r) => [r.actor, Number(r.n)]));
  const selected = new Set(selectedActorKeys(params));
  const actorProfiles = (meta?.actorProfiles ?? [])
    .map((p) => ({ ...p, totalCount: actorCounts.get(cleanActorName(p.name).toLowerCase()) ?? 0 }))
    .filter((p) => p.totalCount > 0 || selected.has(cleanActorName(p.name).toLowerCase()))
    .sort((a, b) => b.totalCount - a.totalCount || a.name.localeCompare(b.name));
  response.actorProfiles = actorProfiles;
  response.actorsList = actorProfiles.map((p) => p.name);

  return response;
}
