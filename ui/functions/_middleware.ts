import '../src/server/polyfill';
import {
  resolveExhibitRecord,
  generateExhibitMetadata,
  injectMetaTagsIntoHtml,
  type OgEnv,
} from '../src/server/og';

interface PagesContext {
  request: Request;
  env?: OgEnv;
  next(input?: Request | string, init?: RequestInit): Promise<Response>;
  waitUntil?(promise: Promise<unknown>): void;
}

export const onRequest = async (context: PagesContext): Promise<Response> => {
  const { request, env, next } = context;
  const url = new URL(request.url);

  const recordId =
    url.searchParams.get('record')?.trim() ||
    url.searchParams.get('card')?.trim() ||
    url.searchParams.get('cardId')?.trim();

  // If no record id is present, or if it is an API route or static asset file, pass through
  if (!recordId || url.pathname.startsWith('/api/') || /\.[a-zA-Z0-9]+$/.test(url.pathname)) {
    return next();
  }

  // Retrieve the base response (e.g. index.html)
  const response = await next();

  const contentType = response.headers.get('content-type') || '';
  // Only rewrite HTML documents
  if (!contentType.includes('text/html')) {
    return response;
  }

  try {
    const card = await resolveExhibitRecord(env, recordId);
    if (!card) {
      return response;
    }

    const meta = generateExhibitMetadata(card, url.origin);
    const html = await response.text();
    const rewrittenHtml = injectMetaTagsIntoHtml(html, meta);

    const headers = new Headers(response.headers);
    headers.set('Content-Type', 'text/html; charset=utf-8');

    return new Response(rewrittenHtml, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  } catch {
    return response;
  }
};
