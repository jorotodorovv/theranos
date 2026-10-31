/**
 * Cloudflare Pages Function: /api/blob/*
 *
 * Encapsulates and acts as a secure reverse proxy/wrapper around trial exhibit blob storage
 * (Cloudflare R2), hiding the real storage origin URL from clients.
 *
 * Supports:
 * - Direct Cloudflare R2 bucket binding (env.R2_BUCKET or env.BUCKET)
 * - Upstream R2/blob URL fetch (env.BLOB_BASE_URL or env.R2_BASE_URL or env.R2_PUBLIC_URL)
 * - Byte-range requests (RFC 7233) for audio scrubber seeking and PDF page viewers
 * - Path traversal protection and legacy attachment path aliases
 * - Content-Type / MIME type detection and immutable edge caching
 * - HEAD, GET, and OPTIONS CORS preflight requests
 */

export interface R2ObjectBodyLike {
  body: ReadableStream;
  httpEtag: string;
  size: number;
  writeHttpMetadata(headers: Headers): void;
}

export interface R2BucketLike {
  get(key: string, options?: any): Promise<R2ObjectBodyLike | null>;
  head(key: string): Promise<any | null>;
}

export interface BlobFunctionEnv {
  R2_BUCKET?: R2BucketLike;
  BUCKET?: R2BucketLike;
  BLOB_BASE_URL?: string;
  R2_BASE_URL?: string;
  R2_PUBLIC_URL?: string;
  R2_PREFIX?: string;
  [key: string]: any;
}

export interface BlobFunctionContext {
  request: Request;
  params?: {
    path?: string | string[];
    [key: string]: any;
  };
  env?: BlobFunctionEnv;
  waitUntil?(promise: Promise<unknown>): void;
}

export const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers':
    'Content-Type, Range, If-Match, If-None-Match, If-Modified-Since, If-Unmodified-Since',
  'Access-Control-Expose-Headers':
    'Content-Length, Content-Range, Accept-Ranges, ETag, Last-Modified, Content-Type',
};

export const MIME_MAP: Record<string, string> = {
  pdf: 'application/pdf',
  wav: 'audio/wav',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  aac: 'audio/aac',
  ogg: 'audio/ogg',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  webp: 'image/webp',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xlsm: 'application/vnd.ms-excel.sheet.macroEnabled.12',
  csv: 'text/csv; charset=utf-8',
  txt: 'text/plain; charset=utf-8',
  json: 'application/json; charset=utf-8',
};

export const LEGACY_ATTACHMENT_PATHS: Record<string, string> = {
  'attachments/trial_exh_0143_attachment.xls': 'attachments/Trial Exh. 0143 Attachment.xls',
  'attachments/trial_exh_5206_attachment.xlsm': 'attachments/Trial Exh. 5206 Email Attachment.xlsm',
  'attachments/trial_exh_5172_cash_balance.xlsx': 'attachments/Trial Exh. 5172 Theranos Cash Balance.xlsx',
};

export function getMimeType(filePath: string): string {
  const ext = filePath.split('.').pop()?.toLowerCase() || '';
  return MIME_MAP[ext] || 'application/octet-stream';
}

export function extractPathFromRequest(request: Request, params?: { path?: string | string[] }): string {
  let raw = '';
  if (Array.isArray(params?.path)) {
    raw = params.path.join('/');
  } else if (typeof params?.path === 'string') {
    raw = params.path;
  }

  if (!raw) {
    const url = new URL(request.url);
    const queryTarget = url.searchParams.get('file') || url.searchParams.get('path');
    if (queryTarget) {
      raw = queryTarget;
    } else {
      const match = url.pathname.match(/^\/api\/blob(?:\/(.*))?$/);
      raw = match?.[1] || '';
    }
  }

  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    // preserve raw if malformed
  }

  return decoded.replace(/^\/+|\/+$/g, '').trim();
}

export function getCandidateBlobPaths(targetPath: string): string[] {
  const candidates: string[] = [targetPath];
  const seen = new Set<string>([targetPath]);

  const add = (candidate: string) => {
    const clean = candidate.replace(/^\/+/, "");
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      candidates.push(clean);
    }
  };

  const lower = targetPath.toLowerCase();

  // 1. PDF exhibits: check canonical exhibit naming if non-canonical or decorated filename requested
  if (lower.endsWith(".pdf")) {
    if (/attachment\s+attachment/i.test(targetPath)) {
      add(targetPath.replace(/(?:\s+attachment)+/gi, " Attachment"));
    }
    const match = targetPath.match(/^(Trial\s+Exh\.?\s*[\dA-Za-z]+(?:[ -]\d+)?)(.*)\.pdf$/i);
    if (match) {
      const rawExh = match[1].trim();
      const normExh = rawExh
        .replace(/^Tiral\s+Exh\.?/i, "Trial Exh.")
        .replace(/^Trial\s+Exh([0-9])/i, "Trial Exh. $1")
        .replace(/\s+/g, " ");

      const r2ExhName = normExh === "Trial Exh. 1349-1" ? "Trial Exh. 1349 -1" : normExh;
      const rest = match[2].toLowerCase();
      const isCombinedEmail = rest.includes("email and") || rest.includes("email &");
      const isAttachment = !isCombinedEmail && (rest.includes("attachment") || rest.includes("part 2"));

      if (isAttachment) {
        add(`${r2ExhName} Attachment.pdf`);
        add(`${normExh} Attachment.pdf`);
        add(`${r2ExhName}.pdf`);
      } else {
        add(`${r2ExhName}.pdf`);
        add(`${normExh}.pdf`);
        add(`${r2ExhName} Attachment.pdf`);
      }
    }
  }

  // 2. Audio exhibits: handle Trial Exh. 1349-1 vs Trial Exh. 1349 -1 spacing
  if (lower.includes("1349-1")) {
    add(targetPath.replace("1349-1", "1349 -1"));
  } else if (lower.includes("1349 -1")) {
    add(targetPath.replace("1349 -1", "1349-1"));
  }

  return candidates;
}

export function sanitizeBlobPath(rawPath: string): string | null {
  if (!rawPath) return null;
  // Disallow directory traversal, Windows backslashes, and null characters
  if (
    rawPath.includes('..') ||
    /(^|\/)\.\.(\/|$)/.test(rawPath) ||
    rawPath.includes('\\') ||
    rawPath.includes('\0')
  ) {
    return null;
  }

  const clean = rawPath.replace(/^\/+/, '').replace(/^(?:api\/blob\/)+/i, '');
  const lower = clean.toLowerCase();
  if (LEGACY_ATTACHMENT_PATHS[lower]) {
    return LEGACY_ATTACHMENT_PATHS[lower];
  }
  if (LEGACY_ATTACHMENT_PATHS[clean]) {
    return LEGACY_ATTACHMENT_PATHS[clean];
  }

  return clean;
}

export async function handleBlobRequest(ctx: BlobFunctionContext): Promise<Response> {
  const { request, params, env } = ctx;

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
    });
  }

  const isHead = request.method === 'HEAD';
  const extracted = extractPathFromRequest(request, params);
  const targetPath = sanitizeBlobPath(extracted);

  if (!targetPath) {
    return new Response(JSON.stringify({ error: 'Invalid or missing exhibit file path' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
    });
  }

  const candidatePaths = getCandidateBlobPaths(targetPath);

  // 1. Direct Cloudflare R2 bucket binding (if bound in Pages / Workers)
  const r2Bucket = env?.R2_BUCKET || env?.BUCKET;
  if (r2Bucket && typeof r2Bucket.get === 'function') {
    try {
      const rangeHeader = request.headers.get('range');
      const getOptions: any = {};
      if (rangeHeader) {
        getOptions.range = request.headers;
      }
      getOptions.onlyIf = request.headers;

      let r2Object: any = null;
      let matchedPath = targetPath;
      for (const candidate of candidatePaths) {
        r2Object = await r2Bucket.get(candidate, getOptions);
        if (!r2Object && env?.R2_PREFIX) {
          const prefixed = `${env.R2_PREFIX.replace(/\/+$/, '')}/${candidate}`;
          r2Object = await r2Bucket.get(prefixed, getOptions);
        }
        if (r2Object) {
          matchedPath = candidate;
          break;
        }
      }

      if (!r2Object) {
        return new Response(JSON.stringify({ error: `Exhibit not found: ${targetPath}` }), {
          status: 404,
          headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
        });
      }

      const headers = new Headers(CORS_HEADERS);
      r2Object.writeHttpMetadata(headers);
      headers.set('etag', r2Object.httpEtag);
      headers.set('accept-ranges', 'bytes');
      if (!headers.has('content-type') || headers.get('content-type') === 'application/octet-stream') {
        headers.set('content-type', getMimeType(matchedPath));
      }
      headers.set(
        'cache-control',
        'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400'
      );

      const status = rangeHeader ? 206 : 200;
      return new Response(isHead ? null : r2Object.body, { status, headers });
    } catch (err: any) {
      return new Response(JSON.stringify({ error: err?.message || 'R2 retrieval failed' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
      });
    }
  }

  // 2. Upstream R2 dev / custom domain fetch (encapsulating origin URL)
  const proc = (globalThis as any).process;
  const upstreamBase =
    env?.BLOB_BASE_URL ||
    env?.R2_BASE_URL ||
    env?.R2_PUBLIC_URL ||
    proc?.env?.BLOB_BASE_URL ||
    proc?.env?.R2_BASE_URL ||
    proc?.env?.R2_PUBLIC_URL;

  if (!upstreamBase) {
    return new Response(
      JSON.stringify({
        error:
          'Blob storage is not configured. Set BLOB_BASE_URL in Cloudflare environment variables or bind an R2_BUCKET.',
      }),
      {
        status: 500,
        headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
      }
    );
  }

  try {
    const normalizedBase = upstreamBase.endsWith('/') ? upstreamBase : `${upstreamBase}/`;

    const forwardRequestHeaders = new Headers();
    const headersToForward = [
      'range',
      'if-match',
      'if-none-match',
      'if-modified-since',
      'if-unmodified-since',
      'accept',
    ];
    for (const h of headersToForward) {
      const val = request.headers.get(h);
      if (val) forwardRequestHeaders.set(h, val);
    }

    let upstreamRes: Response | null = null;
    let matchedPath = targetPath;

    for (const candidate of candidatePaths) {
      const encodedSegments = candidate
        .split('/')
        .map((segment) => encodeURIComponent(segment))
        .join('/');
      const targetUrl = new URL(encodedSegments, normalizedBase).toString();

      const res = await fetch(targetUrl, {
        method: isHead ? 'HEAD' : 'GET',
        headers: forwardRequestHeaders,
      });

      if (res.ok || res.status === 304 || res.status === 206) {
        upstreamRes = res;
        matchedPath = candidate;
        break;
      }

      if (res.status !== 404) {
        upstreamRes = res;
        break;
      }
    }

    if (!upstreamRes || (!upstreamRes.ok && upstreamRes.status !== 304 && upstreamRes.status !== 206)) {
      if (!upstreamRes || upstreamRes.status === 404) {
        return new Response(JSON.stringify({ error: `Exhibit not found: ${targetPath}` }), {
          status: 404,
          headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
        });
      }
      return new Response(upstreamRes.body, {
        status: upstreamRes.status,
        headers: {
          ...CORS_HEADERS,
          'Content-Type': upstreamRes.headers.get('content-type') || 'text/plain',
        },
      });
    }

    const responseHeaders = new Headers(CORS_HEADERS);
    const forwardHeaders = [
      'content-type',
      'content-length',
      'content-range',
      'accept-ranges',
      'etag',
      'last-modified',
    ];
    for (const h of forwardHeaders) {
      const val = upstreamRes.headers.get(h);
      if (val) responseHeaders.set(h, val);
    }

    if (!responseHeaders.has('accept-ranges')) {
      responseHeaders.set('accept-ranges', 'bytes');
    }
    if (
      !responseHeaders.has('content-type') ||
      responseHeaders.get('content-type') === 'application/octet-stream'
    ) {
      responseHeaders.set('content-type', getMimeType(matchedPath));
    }
    responseHeaders.set(
      'cache-control',
      upstreamRes.headers.get('cache-control') ||
        'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400'
    );

    return new Response(isHead ? null : upstreamRes.body, {
      status: upstreamRes.status,
      headers: responseHeaders,
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err?.message || 'Upstream exhibit fetch failed' }), {
      status: 502,
      headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
    });
  }
}
