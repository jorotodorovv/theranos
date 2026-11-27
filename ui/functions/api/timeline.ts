import { queryTimelineDb, createPostgresDb, type DbLike } from '../../src/server/timelineDb';
import { parseTimelineQueryParams } from '../../src/utils/timelineApi';
import { selectedTagKeys } from '../../src/utils/tags';

interface Ctx {
  request: Request;
  env?: {
    db?: DbLike;
    DB?: DbLike;
    HYPERDRIVE?: { connectionString: string };
    POSTGRES_URL?: string;
    DATABASE_URL?: string;
  };
  waitUntil?(promise: Promise<unknown>): void;
}

interface EdgeCache {
  match(request: Request): Promise<Response | undefined>;
  put(request: Request, response: Response): Promise<void>;
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

/**
 * Builds a deterministic canonical cache URL by sorting multi-value parameters and
 * omitting redundant default values so cache keys hit consistently.
 */
export function buildCanonicalCacheUrl(requestUrl: string): URL {
  const url = new URL(requestUrl);
  const searchParams = url.searchParams;

  const cardId = searchParams.get('cardId')?.trim();
  if (cardId) {
    const canonical = new URL(url.origin + url.pathname);
    canonical.searchParams.set('cardId', cardId);
    return canonical;
  }

  const actorWiki = searchParams.get('actorWiki')?.trim() || searchParams.get('actor_wiki')?.trim() || searchParams.get('dossier')?.trim();
  if (actorWiki) {
    const canonical = new URL(url.origin + url.pathname);
    canonical.searchParams.set('actorWiki', actorWiki.toLowerCase());
    return canonical;
  }

  const params = parseTimelineQueryParams(searchParams);
  const canonical = new URL(url.origin + url.pathname);

  if (params.cursor) canonical.searchParams.set('cursor', params.cursor);
  if (params.limit && params.limit !== 30) canonical.searchParams.set('limit', String(params.limit));
  if (params.searchQuery) canonical.searchParams.set('search', params.searchQuery.toLowerCase());
  if (params.selectedYear) canonical.searchParams.set('year', String(params.selectedYear));
  if (params.selectedDateRange) {
    canonical.searchParams.set('startMonth', params.selectedDateRange[0]);
    canonical.searchParams.set('endMonth', params.selectedDateRange[1]);
  }
  if (params.selectedTrack && params.selectedTrack !== 'all') {
    canonical.searchParams.set('track', params.selectedTrack);
  }
  for (const t of selectedTagKeys(params)) {
    canonical.searchParams.append('tag', t);
  }
  for (const t of [...(params.selectedExhibitTypes || [])].sort()) {
    canonical.searchParams.append('type', t);
  }
  const actors =
    params.selectedActors && params.selectedActors.length > 0
      ? params.selectedActors
      : params.selectedActor
      ? [params.selectedActor]
      : [];
  for (const a of [...actors].sort()) {
    canonical.searchParams.append('actor', a);
  }
  if (params.featured) canonical.searchParams.set('featured', 'true');
  if (searchParams.has('includeMetadata')) {
    canonical.searchParams.set('includeMetadata', String(params.includeMetadata));
  }

  return canonical;
}

export const onRequestOptions = async (): Promise<Response> =>
  new Response(null, { status: 204, headers: CORS });

export const onRequestGet = async ({ request, env, waitUntil }: Ctx): Promise<Response> => {
  // Identical page requests are answered from Cloudflare's edge cache so database queries stay low.
  const cache = (globalThis as any).caches?.default as EdgeCache | undefined;
  const canonicalUrl = buildCanonicalCacheUrl(request.url);
  const cacheKey = new Request(canonicalUrl.toString(), { method: 'GET' });
  const hit = await cache?.match(cacheKey);
  if (hit) return hit;

  try {
    const params = parseTimelineQueryParams(new URL(request.url).searchParams);
    const pgConnStr =
      env?.HYPERDRIVE?.connectionString || env?.POSTGRES_URL || env?.DATABASE_URL;

    let activeDb: DbLike | undefined = env?.db || env?.DB;

    if (!activeDb && pgConnStr) {
      if (pgConnStr.includes('neon.tech')) {
        const { neon } = await import('@neondatabase/serverless');
        const sql = neon(pgConnStr);
        activeDb = createPostgresDb(
          {
            query: async (queryText: string, params: unknown[] = []) => {
              const rows = await sql.query(queryText, params as any[]);
              return { rows: rows as any[] };
            },
          },
          { concurrent: true }
        );
      } else {
        const { Client, types } = await import('pg');
        types.setTypeParser(20, (val) => parseInt(val, 10));
        const client = new Client({ connectionString: pgConnStr });
        await client.connect();
        if (typeof waitUntil === 'function') {
          waitUntil(client.end());
        }
        activeDb = createPostgresDb(client);
      }
    }

    if (!activeDb) {
      throw new Error('Database connection required: set POSTGRES_URL, DATABASE_URL, or HYPERDRIVE');
    }

    const body = await queryTimelineDb(activeDb, params);
    const isSingleCard = Boolean(params.cardId);
    const cacheControl = isSingleCard
      ? 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400, immutable'
      : 'public, max-age=60, s-maxage=300, stale-while-revalidate=60';

    const response = new Response(JSON.stringify(body), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': cacheControl,
        ...CORS,
      },
    });
    if (cache && typeof waitUntil === 'function') waitUntil(cache.put(cacheKey, response.clone()));
    return response;
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err?.message || 'Timeline query failed' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', ...CORS },
    });
  }
};

export const onRequest = onRequestGet;
