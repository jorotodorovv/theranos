import { queryTimelineDb, createPostgresD1, type D1Like } from '../../src/server/timelineDb';
import { parseTimelineQueryParams } from '../../src/utils/timelineApi';

interface Ctx {
  request: Request;
  env?: {
    DB?: D1Like;
    HYPERDRIVE?: { connectionString: string };
    POSTGRES_URL?: string;
    DATABASE_URL?: string;
    CLOUDFLARE_ACCOUNT_ID?: string;
    R2_ACCOUNT_ID?: string;
    D1_DATABASE_ID?: string;
    CLOUDFLARE_API_TOKEN?: string;
    USE_HTTP_D1?: string;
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

export const onRequestOptions = async (): Promise<Response> =>
  new Response(null, { status: 204, headers: CORS });

export const onRequestGet = async ({ request, env, waitUntil }: Ctx): Promise<Response> => {
  // Identical page requests are answered from Cloudflare's colo cache so D1 reads stay far below
  // the free-tier quota (5M reads/day). The TTL is short so freshly synced data shows up quickly.
  const cache = (globalThis as any).caches?.default as EdgeCache | undefined;
  const cacheKey = new Request(request.url, { method: 'GET' });
  const hit = await cache?.match(cacheKey);
  if (hit) return hit;

  try {
    const params = parseTimelineQueryParams(new URL(request.url).searchParams);
    const pgConnStr =
      env?.HYPERDRIVE?.connectionString || env?.POSTGRES_URL || env?.DATABASE_URL;

    let activeDb: D1Like | undefined = env?.DB;

    if (pgConnStr) {
      if (pgConnStr.includes('neon.tech')) {
        const { neon } = await import('@neondatabase/serverless');
        const sql = neon(pgConnStr);
        activeDb = createPostgresD1({
          query: async (queryText: string, params: unknown[] = []) => {
            const rows = await sql.query(queryText, params as any[]);
            return { rows: rows as any[] };
          },
        });
      } else {
        const { Client, types } = await import('pg');
        types.setTypeParser(20, (val) => parseInt(val, 10));
        const client = new Client({ connectionString: pgConnStr });
        await client.connect();
        if (typeof waitUntil === 'function') {
          waitUntil(client.end());
        }
        activeDb = createPostgresD1(client);
      }
    }

    const body = await queryTimelineDb(activeDb, params, {
      accountId: env?.CLOUDFLARE_ACCOUNT_ID || env?.R2_ACCOUNT_ID,
      databaseId: env?.D1_DATABASE_ID,
      apiToken: env?.CLOUDFLARE_API_TOKEN,
      preferHttp: env?.USE_HTTP_D1 === 'true',
    });
    const response = new Response(JSON.stringify(body), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=60',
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
