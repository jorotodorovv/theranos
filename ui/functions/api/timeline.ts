import { queryTimelineDb, type D1Like } from '../../src/server/timelineDb';
import { parseTimelineQueryParams } from '../../src/utils/timelineApi';

interface Ctx {
  request: Request;
  env?: {
    DB?: D1Like;
    BLOB_BASE_URL?: string;
    VITE_BLOB_BASE_URL?: string;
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
  // The corpus only changes on db-sync, so identical page requests are answered from the
  // colo cache and never reach D1/R2 (keeps reads far below the free-tier quota).
  const cache = (globalThis as any).caches?.default as EdgeCache | undefined;
  const cacheKey = new Request(request.url, { method: 'GET' });
  const hit = await cache?.match(cacheKey);
  if (hit) return hit;

  try {
    const params = parseTimelineQueryParams(new URL(request.url).searchParams);
    const blobBaseUrl = env?.BLOB_BASE_URL || env?.VITE_BLOB_BASE_URL;
    const body = await queryTimelineDb(env?.DB, params, blobBaseUrl);
    const response = new Response(JSON.stringify(body), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=300, s-maxage=86400, stale-while-revalidate=604800',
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
