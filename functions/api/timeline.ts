import type { RawEvidenceItem } from '../../ui/src/types';
import { queryTimeline, parseTimelineQueryParams } from '../../ui/src/utils/timelineQueryEngine';
import rawTimelineData from '../../ui/public/all_exhibits_timeline.json';

let cachedData: RawEvidenceItem[] | null = null;

async function getTimelineData(context: any): Promise<RawEvidenceItem[]> {
  if (cachedData && cachedData.length > 0) return cachedData;

  if (Array.isArray(rawTimelineData) && rawTimelineData.length > 0) {
    cachedData = rawTimelineData as RawEvidenceItem[];
    return cachedData;
  }

  // Fallback for Cloudflare Pages assets binding
  if (context?.env?.ASSETS?.fetch) {
    try {
      const res = await context.env.ASSETS.fetch(new URL('/all_exhibits_timeline.json', context.request.url));
      if (res.ok) {
        cachedData = await res.json();
        return cachedData!;
      }
    } catch {
      // ignore
    }
  }

  // Fallback to fetch on origin URL
  if (context?.request?.url) {
    try {
      const res = await fetch(new URL('/all_exhibits_timeline.json', context.request.url));
      if (res.ok) {
        cachedData = await res.json();
        return cachedData!;
      }
    } catch {
      // ignore
    }
  }

  return [];
}

export async function onRequestGet(context: any): Promise<Response> {
  return handleRequest(context);
}

export async function onRequest(context: any): Promise<Response> {
  return handleRequest(context);
}

export async function onRequestOptions(): Promise<Response> {
  return new Response(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    },
  });
}

async function handleRequest(context: any): Promise<Response> {
  try {
    const url = new URL(context.request.url);
    const params = parseTimelineQueryParams(url.searchParams);
    const data = await getTimelineData(context);
    const result = queryTimeline(data, params);

    return new Response(JSON.stringify(result), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'public, max-age=60, s-maxage=3600, stale-while-revalidate=86400',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
    });
  } catch (err: any) {
    return new Response(
      JSON.stringify({
        error: err?.message || 'Internal server error processing timeline query',
      }),
      {
        status: 500,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
      }
    );
  }
}
