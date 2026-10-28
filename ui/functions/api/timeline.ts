import { queryTimelineDb, type D1Like } from '../../src/server/timelineDb';
import { parseTimelineQueryParams } from '../../src/utils/timelineApi';

interface Ctx {
  request: Request;
  env?: {
    DB?: D1Like;
    CLOUDFLARE_ACCOUNT_ID?: string;
    R2_ACCOUNT_ID?: string;
    D1_DATABASE_ID?: string;
    CLOUDFLARE_API_TOKEN?: string;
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
    const body = await queryTimelineDb(env?.DB, params, {
      accountId: env?.CLOUDFLARE_ACCOUNT_ID || env?.R2_ACCOUNT_ID,
      databaseId: env?.D1_DATABASE_ID,
      apiToken: env?.CLOUDFLARE_API_TOKEN,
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
