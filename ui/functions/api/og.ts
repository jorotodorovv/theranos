import "../../src/server/polyfill";
import {
  resolveExhibitRecord,
  renderOgCardPng,
  renderFallbackOgPng,
  OG_CDN_CACHE_HEADERS,
  type OgEnv,
} from '../../src/server/og';

interface Ctx {
  request: Request;
  env?: OgEnv;
  waitUntil?(promise: Promise<unknown>): void;
}

interface EdgeCache {
  match(request: Request): Promise<Response | undefined>;
  put(request: Request, response: Response): Promise<void>;
}

export const onRequestOptions = async (): Promise<Response> =>
  new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  });

export const onRequestGet = async ({ request, env, waitUntil }: Ctx): Promise<Response> => {
  const url = new URL(request.url);
  const id = url.searchParams.get('id')?.trim();
  const themeParam = url.searchParams.get('theme')?.toLowerCase().trim();
  const theme: 'light' | 'dark' = themeParam === 'light' ? 'light' : 'dark';

  if (!id) {
    return new Response(JSON.stringify({ error: 'Missing exhibit "id" query parameter' }), {
      status: 400,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
    });
  }

  // Canonicalize cache URL so query parameters hit deterministically per exhibit and theme
  const canonicalUrl = new URL(url.origin + url.pathname);
  canonicalUrl.searchParams.set('id', id);
  canonicalUrl.searchParams.set('theme', theme);
  const cacheKey = new Request(canonicalUrl.toString(), { method: 'GET' });

  const cache = (globalThis as any).caches?.default as EdgeCache | undefined;
  const hit = await cache?.match(cacheKey);
  if (hit) return hit;

  try {
    const card = await resolveExhibitRecord(env, id);

    if (!card) {
      const fallbackPng = await renderFallbackOgPng(id, theme);
      return new Response(fallbackPng as any, {
        status: 404,
        headers: {
          'Content-Type': 'image/png',
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'public, max-age=60, s-maxage=60',
        },
      });
    }

    const png = await renderOgCardPng(card, theme);
    const response = new Response(png as any, {
      status: 200,
      headers: OG_CDN_CACHE_HEADERS,
    });

    if (cache && typeof waitUntil === 'function') {
      waitUntil(cache.put(cacheKey, response.clone()));
    }

    return response;
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err?.message || 'Failed to render OpenGraph image' }), {
      status: 500,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
    });
  }
};

export const onRequestPost = async ({ request }: Ctx): Promise<Response> => {
  try {
    const body = (await request.json()) as any;
    const card = body?.card || body;
    const theme: 'light' | 'dark' = body?.theme === 'light' ? 'light' : 'dark';

    if (!card || (!card.id && !card.exhibit)) {
      return new Response(JSON.stringify({ error: 'Missing card payload in POST body' }), {
        status: 400,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
      });
    }

    const png = await renderOgCardPng(card, theme);
    return new Response(png as any, {
      status: 200,
      headers: OG_CDN_CACHE_HEADERS,
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err?.message || 'Failed to render OpenGraph image from card payload' }), {
      status: 500,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
      },
    });
  }
};

export const onRequest = onRequestGet;
