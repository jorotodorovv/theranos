import { describe, expect, it } from 'bun:test';
import {
  handleBlobRequest,
  sanitizeBlobPath,
  getMimeType,
  extractPathFromRequest,
  getCandidateBlobPaths,
  CORS_HEADERS,
} from '../server/blob';
import {
  onRequestGet,
  onRequestHead,
  onRequestOptions,
} from '../../functions/api/blob/[[path]]';
import { DEFAULT_BLOB_BASE_URL, resolveBlobUrl } from '../utils/blob';
import { resolveBlobUrls } from '../utils/formatters';

describe('Blob Wrapper API', () => {
  it('answers OPTIONS preflight requests with CORS headers', async () => {
    const res = await onRequestOptions({
      request: new Request('http://localhost:3000/api/blob/test.pdf', { method: 'OPTIONS' }),
    });
    expect(res.status).toBe(204);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(res.headers.get('Access-Control-Allow-Methods')).toContain('GET');
    expect(res.headers.get('Access-Control-Allow-Headers')).toContain('Range');
  });

  it('rejects unsupported HTTP methods with 405', async () => {
    const res = await handleBlobRequest({
      request: new Request('http://localhost:3000/api/blob/test.pdf', { method: 'POST' }),
    });
    expect(res.status).toBe(405);
    const body = await res.json();
    expect(body.error).toBe('Method not allowed');
  });

  it('sanitizes paths and blocks directory traversal attacks', () => {
    expect(sanitizeBlobPath('../../../etc/passwd')).toBeNull();
    expect(sanitizeBlobPath('folder/../../secret.txt')).toBeNull();
    expect(sanitizeBlobPath('..\\test.pdf')).toBeNull();
    expect(sanitizeBlobPath('test\0.pdf')).toBeNull();
    expect(sanitizeBlobPath('')).toBeNull();
    expect(sanitizeBlobPath('Trial Exh. 5387A.pdf')).toBe('Trial Exh. 5387A.pdf');
    expect(sanitizeBlobPath('/audio/clip.wav')).toBe('audio/clip.wav');
  });

  it('maps legacy attachment file paths', () => {
    expect(sanitizeBlobPath('attachments/trial_exh_0143_attachment.xls')).toBe(
      'attachments/Trial Exh. 0143 Attachment.xls'
    );
    expect(sanitizeBlobPath('attachments/trial_exh_5206_attachment.xlsm')).toBe(
      'attachments/Trial Exh. 5206 Email Attachment.xlsm'
    );
    expect(sanitizeBlobPath('attachments/trial_exh_5172_cash_balance.xlsx')).toBe(
      'attachments/Trial Exh. 5172 Theranos Cash Balance.xlsx'
    );
  });

  it('extracts file path from path params, query params, or URL pathname', () => {
    const req1 = new Request('http://localhost:3000/api/blob');
    expect(extractPathFromRequest(req1, { path: ['audio', 'clip.wav'] })).toBe('audio/clip.wav');

    const req2 = new Request('http://localhost:3000/api/blob?file=attachments/doc.pdf');
    expect(extractPathFromRequest(req2)).toBe('attachments/doc.pdf');

    const req3 = new Request('http://localhost:3000/api/blob/Trial%20Exh.%205387A.pdf');
    expect(extractPathFromRequest(req3)).toBe('Trial Exh. 5387A.pdf');
  });

  it('detects correct MIME types for exhibit assets', () => {
    expect(getMimeType('document.pdf')).toBe('application/pdf');
    expect(getMimeType('audio.wav')).toBe('audio/wav');
    expect(getMimeType('interview.mp3')).toBe('audio/mpeg');
    expect(getMimeType('spreadsheet.xlsx')).toBe(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    expect(getMimeType('legacy.xls')).toBe('application/vnd.ms-excel');
    expect(getMimeType('photo.png')).toBe('image/png');
    expect(getMimeType('unknown.xyz')).toBe('application/octet-stream');
  });

  it('returns 500 when blob storage is completely unconfigured', async () => {
    const res = await onRequestGet({
      request: new Request('http://localhost:3000/api/blob/test.pdf'),
      env: {},
    });
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).toContain('Blob storage is not configured');
  });

  it('proxies upstream blob storage without exposing real URL to client', async () => {
    const origFetch = globalThis.fetch;
    let fetchedUrl = '';
    let fetchedHeaders: Headers | null = null;

    globalThis.fetch = (async (url: any, init: any) => {
      fetchedUrl = String(url);
      fetchedHeaders = new Headers(init?.headers);
      return new Response(new Uint8Array([1, 2, 3, 4]), {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Length': '4',
          ETag: '"pdf123"',
        },
      });
    }) as any;

    try {
      const res = await onRequestGet({
        request: new Request('http://localhost:3000/api/blob/Trial%20Exh.%205387A.pdf', {
          headers: { Range: 'bytes=0-3' },
        }),
        env: {
          BLOB_BASE_URL: 'https://private-r2.internal.storage.com/bucket/',
        },
      });

      // Verification: the client receives a 200/direct stream, never a 301/302 redirect
      expect(res.status).toBe(200);
      expect(fetchedUrl).toBe(
        'https://private-r2.internal.storage.com/bucket/Trial%20Exh.%205387A.pdf'
      );
      expect(fetchedHeaders?.get('range')).toBe('bytes=0-3');
      expect(res.headers.get('Content-Type')).toBe('application/pdf');
      expect(res.headers.get('ETag')).toBe('"pdf123"');
      expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');

      const data = await res.arrayBuffer();
      expect(new Uint8Array(data)).toEqual(new Uint8Array([1, 2, 3, 4]));
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('forwards Range header and handles 206 Partial Content for audio seeking', async () => {
    const origFetch = globalThis.fetch;

    globalThis.fetch = (async (_url: any, _init: any) => {
      return new Response(new Uint8Array([10, 20]), {
        status: 206,
        headers: {
          'Content-Type': 'audio/wav',
          'Content-Range': 'bytes 0-1/100',
          'Content-Length': '2',
        },
      });
    }) as any;

    try {
      const res = await onRequestGet({
        request: new Request('http://localhost:3000/api/blob/audio/clip.wav', {
          headers: { Range: 'bytes=0-1' },
        }),
        env: {
          BLOB_BASE_URL: 'https://storage.internal.test/',
        },
      });

      expect(res.status).toBe(206);
      expect(res.headers.get('Content-Range')).toBe('bytes 0-1/100');
      expect(res.headers.get('Content-Type')).toBe('audio/wav');
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('streams directly from bound R2_BUCKET when available', async () => {
    const mockR2Bucket = {
      async get(key: string, options: any) {
        expect(key).toBe('audio/Trial Exh. 1348-1.wav');
        return {
          body: new ReadableStream({
            start(controller) {
              controller.enqueue(new Uint8Array([42]));
              controller.close();
            },
          }),
          httpEtag: '"r2-hash"',
          size: 1,
          writeHttpMetadata(headers: Headers) {
            headers.set('content-type', 'audio/wav');
          },
        };
      },
      async head(_key: string) {
        return null;
      },
    };

    const res = await onRequestGet({
      request: new Request('http://localhost:3000/api/blob/audio/Trial%20Exh.%201348-1.wav'),
      env: {
        R2_BUCKET: mockR2Bucket as any,
      },
    });

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('audio/wav');
    expect(res.headers.get('etag')).toBe('"r2-hash"');
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect(bytes).toEqual(new Uint8Array([42]));
  });

  it('exports matching handlers from root functions/api/blob/[[path]]', async () => {
    const rootBlobFunc = await import('../../../functions/api/blob/[[path]]');
    expect(typeof rootBlobFunc.onRequestGet).toBe('function');
    expect(typeof rootBlobFunc.onRequestHead).toBe('function');
    expect(typeof rootBlobFunc.onRequestOptions).toBe('function');
    expect(typeof rootBlobFunc.onRequest).toBe('function');

    const optRes = await rootBlobFunc.onRequestOptions({
      request: new Request('http://localhost:3000/api/blob', { method: 'OPTIONS' }),
    });
    expect(optRes.status).toBe(204);
  });
  it("generates fallback candidate paths for exhibit PDFs and audio", () => {
    expect(getCandidateBlobPaths("Trial Exh. 7272 Email.pdf")).toEqual([
      "Trial Exh. 7272 Email.pdf",
      "Trial Exh. 7272.pdf",
      "Trial Exh. 7272 Attachment.pdf",
    ]);
    expect(getCandidateBlobPaths("Trial Exh. 1349-1.pdf")).toEqual([
      "Trial Exh. 1349-1.pdf",
      "Trial Exh. 1349 -1.pdf",
      "Trial Exh. 1349 -1 Attachment.pdf",
    ]);
    expect(getCandidateBlobPaths("audio/Trial Exh. 1349-1.wav")).toEqual([
      "audio/Trial Exh. 1349-1.wav",
      "audio/Trial Exh. 1349 -1.wav",
    ]);
  });

  it("transparently falls back to canonical exhibit PDF when decorated name returns 404", async () => {
    const origFetch = globalThis.fetch;
    const requestedUrls: string[] = [];

    globalThis.fetch = (async (url: any) => {
      const urlStr = String(url);
      requestedUrls.push(urlStr);
      if (urlStr.includes("Trial%20Exh.%207272%20Email.pdf")) {
        return new Response("Not found", { status: 404 });
      }
      if (urlStr.includes("Trial%20Exh.%207272.pdf")) {
        return new Response(new Uint8Array([37, 80, 68, 70]), {
          status: 200,
          headers: {
            "Content-Type": "application/pdf",
            "Content-Length": "4",
            ETag: "\"canonical-7272\"",
          },
        });
      }
      return new Response("Not found", { status: 404 });
    }) as any;

    try {
      const res = await onRequestGet({
        request: new Request("http://localhost:3000/api/blob/Trial%20Exh.%207272%20Email.pdf"),
        env: {
          BLOB_BASE_URL: "https://r2.storage.test/",
        },
      });

      expect(res.status).toBe(200);
      expect(res.headers.get("Content-Type")).toBe("application/pdf");
      expect(res.headers.get("ETag")).toBe("\"canonical-7272\"");
      expect(requestedUrls).toEqual([
        "https://r2.storage.test/Trial%20Exh.%207272%20Email.pdf",
        "https://r2.storage.test/Trial%20Exh.%207272.pdf",
      ]);
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});

describe('Frontend Blob URL Resolution', () => {
  it('defaults to /api/blob/ instead of hardcoded external R2 dev URL', () => {
    expect(DEFAULT_BLOB_BASE_URL).toBe('/api/blob/');
  });

  it('resolves relative paths to /api/blob/...', () => {
    const pdfUrl = resolveBlobUrl('Trial Exh. 5387A.pdf');
    expect(pdfUrl).toBe('/api/blob/Trial%20Exh.%205387A.pdf');

    const audioUrl = resolveBlobUrl('audio/Trial Exh. 1348-1.wav');
    expect(audioUrl).toBe('/api/blob/audio/Trial%20Exh.%201348-1.wav');

    const attachUrl = resolveBlobUrl('attachments/trial_exh_0143_attachment.xls');
    expect(attachUrl).toBe('/api/blob/attachments/Trial%20Exh.%200143%20Attachment.xls');
  });

  it('rewrites legacy .r2.dev or placeholder domain URLs to /api/blob/...', () => {
    const oldR2Url =
      'https://pub-8e9e0b2236b14f7d89bd3d3f3bf82873.r2.dev/audio/Trial%20Exh.%201348-1.wav';
    expect(resolveBlobUrl(oldR2Url)).toBe('/api/blob/audio/Trial%20Exh.%201348-1.wav');

    const placeholderUrl = 'https://blob.yourdomain.com/exhibits/Trial%20Exh.%205387A.pdf';
    expect(resolveBlobUrl(placeholderUrl)).toBe('/api/blob/Trial%20Exh.%205387A.pdf');
  });

  it('resolves exhibit PDF and audio URLs via resolveBlobUrls', () => {
    const urls = resolveBlobUrls({
      exhibit: 'Trial Exh. 5387A',
      page: 3,
      baseUrl: '/api/blob/',
    });
    expect(urls.blobPdfUrl).toBe('/api/blob/Trial%20Exh.%205387A.pdf#page=3');
    expect(urls.blobAudioUrl).toBe('/api/blob/audio/Trial%20Exh.%205387A.wav');
  });

  it('rewrites .r2.dev audioUrl via resolveBlobUrls', () => {
    const urls = resolveBlobUrls({
      exhibit: 'Trial Exh. 1348-1',
      page: 1,
      baseUrl: '/api/blob/',
      audioUrl: 'https://pub-8e9e0b2236b14f7d89bd3d3f3bf82873.r2.dev/audio/Trial%20Exh.%201348-1.wav',
    });
    expect(urls.blobAudioUrl).toBe('/api/blob/audio/Trial%20Exh.%201348-1.wav');
  });

  it('resolves actor portraits idempotently and strips redundant /api/blob/ prefixes', () => {
    expect(resolveBlobUrl('avatars/elizabeth_holmes.jpg')).toBe('/api/blob/avatars/elizabeth_holmes.jpg');
    expect(resolveBlobUrl('/api/blob/avatars/elizabeth_holmes.jpg')).toBe('/api/blob/avatars/elizabeth_holmes.jpg');
    expect(resolveBlobUrl('/api/blob/api/blob/avatars/elizabeth_holmes.jpg')).toBe('/api/blob/avatars/elizabeth_holmes.jpg');
    expect(
      resolveBlobUrl('https://pub-8e9e0b2236b14f7d89bd3d3f3bf82873.r2.dev/avatars/elizabeth_holmes.jpg')
    ).toBe('/api/blob/avatars/elizabeth_holmes.jpg');
    expect(
      resolveBlobUrl('http://localhost:3000/api/blob/avatars/elizabeth_holmes.jpg')
    ).toBe('/api/blob/avatars/elizabeth_holmes.jpg');
  });

  it('keeps actor photo URLs stable across multiple hydration cycles without duplicate prefixing', async () => {
    const { getActorProfile, hydrateActorProfilesFromDb } = await import('../utils/actorProfiles');

    // Initial seeded profile
    const initial = getActorProfile('Elizabeth Holmes');
    expect(initial.photo).toBe('/api/blob/avatars/elizabeth_holmes.jpg');

    // Hydration pass 1 (e.g. from server response with /api/blob/... or bare path)
    hydrateActorProfilesFromDb([
      { name: 'Elizabeth Holmes', photo: '/api/blob/avatars/elizabeth_holmes.jpg' },
      { name: 'Sunny Balwani', photo: 'avatars/sunny_balwani.png' },
    ]);
    expect(getActorProfile('Elizabeth Holmes').photo).toBe('/api/blob/avatars/elizabeth_holmes.jpg');
    expect(getActorProfile('Sunny Balwani').photo).toBe('/api/blob/avatars/sunny_balwani.png');

    // Hydration pass 2 (e.g. re-fetching deck on filter change where row.photo is undefined or already set)
    hydrateActorProfilesFromDb([
      { name: 'Elizabeth Holmes', photo: undefined },
      { name: 'Sunny Balwani', photo: '/api/blob/avatars/sunny_balwani.png' },
    ]);
    expect(getActorProfile('Elizabeth Holmes').photo).toBe('/api/blob/avatars/elizabeth_holmes.jpg');
    expect(getActorProfile('Sunny Balwani').photo).toBe('/api/blob/avatars/sunny_balwani.png');

    // Third cycle
    hydrateActorProfilesFromDb([
      { name: 'Elizabeth Holmes', photo: '/api/blob/avatars/elizabeth_holmes.jpg' },
    ]);
    expect(getActorProfile('Elizabeth Holmes').photo).toBe('/api/blob/avatars/elizabeth_holmes.jpg');
  });
});
