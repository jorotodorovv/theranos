import { describe, it, expect, beforeEach, mock } from 'bun:test';
import React from 'react';
import { renderToString } from 'react-dom/server';
import type { TimelineCard, SelectedInspectorData } from '../types';
import {
  buildOgCardJsx,
  renderOgCardPng,
  renderFallbackOgPng,
  generateExhibitMetadata,
  injectMetaTagsIntoHtml,
  resolveExhibitRecord,
  OG_CDN_CACHE_HEADERS,
} from '../server/og';
import { onRequestGet as ogOnRequestGet, onRequestOptions as ogOnRequestOptions, onRequestPost as ogOnRequestPost } from '../../functions/api/og';
import { onRequest as middlewareOnRequest } from '../../functions/_middleware';
import { copyCardImage } from '../utils/xShare';
import { ForensicInspectorDrawer } from '../components/ForensicInspectorDrawer';

describe('Dynamic OpenGraph Image Pipeline (/api/og)', () => {
  const sampleCard: TimelineCard = {
    id: 'px-1003',
    track: 'private_reality',
    channel: 'imessage',
    is_session: true,
    start_time_utc: '2014-11-24T18:14:00Z',
    end_time_utc: '2014-11-24T18:14:00Z',
    display_time: 'Nov 24, 2014 • 10:14 AM',
    title: 'iMessage between Elizabeth Holmes and Sunny Balwani',
    anchor_quote: 'The chemistry is performed on our proprietary analyzer, not on commercial machines.',
    anchor_actor: 'Elizabeth Holmes',
    to_actors: ['Sunny Balwani'],
    participants: ['Elizabeth Holmes', 'Sunny Balwani'],
    message_count: 2,
    provenance: {
      exhibit: 'Trial Exh. 5387A',
      page: 1,
      bates: 'PTX-1003.001',
      filename: 'Trial Exh. 5387A.pdf',
    },
    tags: ['whistleblower', 'qc-failure'],
    messages: [
      {
        from: 'Elizabeth Holmes',
        to: ['Sunny Balwani'],
        timestamp_utc: '2014-11-24T18:14:00Z',
        display_time: '10:14 AM',
        text: 'The chemistry is performed on our proprietary analyzer, not on commercial machines.',
        page: 1,
      },
    ],
  };

  const createMockDb = (cards: TimelineCard[]) => ({
    prepare: (sql: string) => ({
      bind: (...args: unknown[]) => ({
        first: async () => {
          const id = args[0] as string;
          const card = cards.find((c) => c.id === id || c.provenance?.exhibit === id);
          if (!card) return null;
          return {
            card_json: JSON.stringify(card),
            detail_json: JSON.stringify({ messages: card.messages }),
          };
        },
      }),
    }),
  });

  it('renders a dark-mode 1200x630 PNG dossier card with track badge, court exhibit ID, actors, timestamp, and quote', async () => {
    const png = await renderOgCardPng(sampleCard);
    expect(png).toBeInstanceOf(Uint8Array);
    expect(png.byteLength).toBeGreaterThan(10000);

    // PNG signature validation (89 50 4E 47 0D 0A 1A 0A)
    expect(png[0]).toBe(0x89);
    expect(png[1]).toBe(0x50);
    expect(png[2]).toBe(0x4e);
    expect(png[3]).toBe(0x47);

    // Verify JSX structure
    const jsx = buildOgCardJsx(sampleCard);
    expect(jsx.props.style.width).toBe('1200px');
    expect(jsx.props.style.height).toBe('630px');
    expect(jsx.props.style.backgroundColor).toBe('#09090b');
  });

  it('renders a light-mode 1200x630 PNG dossier card when theme=light', async () => {
    const png = await renderOgCardPng(sampleCard, 'light');
    expect(png).toBeInstanceOf(Uint8Array);
    expect(png.byteLength).toBeGreaterThan(10000);
    expect(png[0]).toBe(0x89);

    const jsx = buildOgCardJsx(sampleCard, 'light');
    expect(jsx.props.style.backgroundColor).toBe('#f8fafc');
  });

  it('renders email, audio, and photo exhibit cards without crashing', async () => {
    const emailCard: TimelineCard = {
      ...sampleCard,
      id: 'email-1',
      channel: 'email',
      anchor_actor: 'Elizabeth Holmes',
      to_actors: ['Sunny Balwani', 'Christian Holmes'],
      title: 'Email Regarding Lab Inspection',
      anchor_quote: 'We need to make sure the lab looks completely standard.',
      provenance: { exhibit: 'Trial Exh. 0042', page: 2 },
    };
    const emailPng = await renderOgCardPng(emailCard);
    expect(emailPng).toBeInstanceOf(Uint8Array);
    expect(emailPng[0]).toBe(0x89);

    const audioCard: TimelineCard = {
      ...sampleCard,
      id: 'audio-1',
      channel: 'audio',
      audio_file: 'deliberations_tape.mp3',
      anchor_actor: 'Elizabeth Holmes',
      title: 'Secret Recording of Investor Call',
      anchor_quote: 'Our partnerships with Walgreens and Safeway are comprehensive.',
      tags: ['audio', 'recording'],
      provenance: { exhibit: 'Trial Exh. 1348', page: 1 },
    };
    const audioPng = await renderOgCardPng(audioCard);
    expect(audioPng).toBeInstanceOf(Uint8Array);
    expect(audioPng[0]).toBe(0x89);

    const photoCard: TimelineCard = {
      ...sampleCard,
      id: 'photo-1',
      channel: 'photo',
      image: '/photos/minilab_render.png',
      anchor_actor: 'Theranos Design Team',
      title: 'MiniLab Prototype Model 1.0',
      anchor_quote: 'Archival photographic evidence admitted into court record.',
      tags: ['photo'],
      provenance: { exhibit: 'Trial Exh. 2011', page: 1 },
    };
    const photoPng = await renderOgCardPng(photoCard);
    expect(photoPng).toBeInstanceOf(Uint8Array);
    expect(photoPng[0]).toBe(0x89);
  });


  it('renders fallback 1200x630 PNG when record is not found', async () => {
    const fallbackPng = await renderFallbackOgPng('missing-id');
    expect(fallbackPng).toBeInstanceOf(Uint8Array);
    expect(fallbackPng.byteLength).toBeGreaterThan(5000);
    expect(fallbackPng[0]).toBe(0x89);
  });

  it('responds with 400 if exhibit "id" parameter is missing', async () => {
    const req = new Request('https://theranos.deck/api/og');
    const res = await ogOnRequestGet({ request: req });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toContain('Missing exhibit "id"');
  });

  it('responds with 404 when exhibit is not found in database', async () => {
    const mockDb = createMockDb([]);
    const req = new Request('https://theranos.deck/api/og?id=unknown-id');
    const res = await ogOnRequestGet({
      request: req,
      env: { db: mockDb as any },
    });
    expect(res.status).toBe(404);
    expect(res.headers.get('Content-Type')).toBe('image/png');
  });

  it('queries exhibit by id and serves 200 PNG with immutable CDN cache headers', async () => {
    const mockDb = createMockDb([sampleCard]);
    const req = new Request('https://theranos.deck/api/og?id=px-1003');
    const res = await ogOnRequestGet({
      request: req,
      env: { db: mockDb as any },
    });

    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('image/png');
    expect(res.headers.get('Cache-Control')).toBe(OG_CDN_CACHE_HEADERS['Cache-Control']);
    expect(res.headers.get('CDN-Cache-Control')).toBe('public, max-age=31536000, immutable');
    expect(res.headers.get('Cloudflare-CDN-Cache-Control')).toBe('public, max-age=31536000, immutable');

    const png = new Uint8Array(await res.arrayBuffer());
    expect(png.byteLength).toBeGreaterThan(10000);
    expect(png[0]).toBe(0x89);
  });

  it('serves cached image on subsequent cache hits', async () => {
    const cachedResponse = new Response(new Uint8Array([1, 2, 3]), {
      headers: { 'Content-Type': 'image/png' },
    });
    const cacheMap = new Map<string, Response>();
    cacheMap.set('https://theranos.deck/api/og?id=px-1003&theme=dark', cachedResponse);

    (globalThis as any).caches = {
      default: {
        match: async (r: Request) => cacheMap.get(r.url),
        put: async () => {},
      },
    };

    const req = new Request('https://theranos.deck/api/og?id=px-1003');
    const res = await ogOnRequestGet({ request: req });
    expect(res).toBe(cachedResponse);

    delete (globalThis as any).caches;
  });

  it('answers OPTIONS preflight with 204 and CORS headers', async () => {
    const res = await ogOnRequestOptions();
    expect(res.status).toBe(204);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
  });

  it('renders and serves 200 PNG from POST /api/og with card payload', async () => {
    const req = new Request('https://theranos.deck/api/og', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ card: sampleCard }),
    });
    const res = await ogOnRequestPost({ request: req });
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('image/png');
    const png = new Uint8Array(await res.arrayBuffer());
    expect(png.byteLength).toBeGreaterThan(10000);
    expect(png[0]).toBe(0x89);
  });
});

describe('Edge Middleware for /?record=<id>', () => {
  const sampleCard: TimelineCard = {
    id: 'px-1003',
    track: 'private_reality',
    channel: 'imessage',
    is_session: true,
    start_time_utc: '2014-11-24T18:14:00Z',
    end_time_utc: '2014-11-24T18:14:00Z',
    display_time: 'Nov 24, 2014 • 10:14 AM',
    title: 'iMessage: Elizabeth Holmes & Sunny Balwani',
    anchor_quote: 'The chemistry is performed on our proprietary analyzer.',
    anchor_actor: 'Elizabeth Holmes',
    to_actors: ['Sunny Balwani'],
    participants: ['Elizabeth Holmes', 'Sunny Balwani'],
    message_count: 2,
    provenance: { exhibit: 'Trial Exh. 5387A', page: 1 },
    tags: ['regulatory'],
    messages: [],
  };

  const createMockDb = (cards: TimelineCard[]) => ({
    prepare: () => ({
      bind: (...args: unknown[]) => ({
        first: async () => {
          const id = args[0] as string;
          const card = cards.find((c) => c.id === id || c.provenance?.exhibit === id);
          if (!card) return null;
          return {
            card_json: JSON.stringify(card),
            detail_json: null,
          };
        },
      }),
    }),
  });

  const baseHtml = `<!DOCTYPE html>
<html>
  <head>
    <meta charset="UTF-8" />
    <title>Theranos Trial Evidence Deck</title>
  </head>
  <body><div id="root"></div></body>
</html>`;

  it('passes through directly when no record id query parameter is present', async () => {
    let nextCalled = false;
    const req = new Request('https://theranos.deck/');
    const res = await middlewareOnRequest({
      request: req,
      next: async () => {
        nextCalled = true;
        return new Response(baseHtml, { headers: { 'Content-Type': 'text/html' } });
      },
    });

    expect(nextCalled).toBe(true);
    expect(await res.text()).toBe(baseHtml);
  });

  it('passes through for API routes and static asset requests', async () => {
    let nextCalled = false;
    const req = new Request('https://theranos.deck/api/timeline?record=px-1003');
    await middlewareOnRequest({
      request: req,
      next: async () => {
        nextCalled = true;
        return new Response('{"ok":true}', { headers: { 'Content-Type': 'application/json' } });
      },
    });
    expect(nextCalled).toBe(true);
  });

  it('intercepts /?record=<id>, fetches exhibit from Neon/DB, and injects dynamic og:* and twitter:* tags into index.html', async () => {
    const mockDb = createMockDb([sampleCard]);
    const req = new Request('https://theranos.deck/?record=px-1003');
    const res = await middlewareOnRequest({
      request: req,
      env: { db: mockDb as any },
      next: async () => new Response(baseHtml, { headers: { 'Content-Type': 'text/html' } }),
    });

    expect(res.status).toBe(200);
    const html = await res.text();

    // Verify injected metadata pointing to /api/og?id=px-1003
    expect(html).toContain('<meta property="og:title"');
    expect(html).toContain('Trial Exh. 5387A');
    expect(html).toContain('<meta property="og:image" content="https://theranos.deck/api/og?id=px-1003"');
    expect(html).toContain('<meta property="og:url" content="https://theranos.deck/?record=px-1003"');
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image"');
    expect(html).toContain('<meta name="twitter:image" content="https://theranos.deck/api/og?id=px-1003"');
    expect(html).toContain('The chemistry is performed on our proprietary analyzer.');
  });
});

describe('Frontend "Copy Image" button and clipboard API', () => {
  it('fetches /api/og?id=<id> as a PNG blob and writes it to navigator.clipboard using ClipboardItem', async () => {
    const sampleBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
    let writtenItems: any[] = [];

    // Mock global fetch
    const originalFetch = globalThis.fetch;
    globalThis.fetch = mock(async (url: string | URL | Request) => {
      const urlStr = typeof url === 'string' ? url : url.toString();
      expect(urlStr).toContain('/api/og?id=px-1003');
      return new Response(sampleBytes, {
        status: 200,
        headers: { 'Content-Type': 'image/png' },
      });
    }) as any;

    // Mock ClipboardItem and navigator.clipboard
    class MockClipboardItem {
      types: string[];
      items: Record<string, Blob>;
      constructor(items: Record<string, Blob>) {
        this.items = items;
        this.types = Object.keys(items);
      }
      getType(type: string) {
        return Promise.resolve(this.items[type]);
      }
    }
    (globalThis as any).ClipboardItem = MockClipboardItem;

    const mockClipboard = {
      write: mock(async (items: any[]) => {
        writtenItems = items;
      }),
      writeText: mock(async () => {}),
    };
    const origNav = globalThis.navigator;
    (globalThis as any).navigator = { ...(origNav || {}), clipboard: mockClipboard };

    const success = await copyCardImage('px-1003');
    expect(success).toBe(true);
    expect(mockClipboard.write).toHaveBeenCalledTimes(1);
    expect(writtenItems.length).toBe(1);
    expect(writtenItems[0].types).toContain('image/png');

    // Restore fetch & navigator
    globalThis.fetch = originalFetch;
    (globalThis as any).navigator = origNav;
  });

  it('renders "COPY IMAGE" button in ForensicInspectorDrawer header', () => {
    const inspectorData: SelectedInspectorData = {
      id: 'px-1003',
      exhibit: 'Trial Exh. 5387A',
      page: 1,
      title: 'iMessage between Elizabeth and Sunny',
      text: 'The chemistry is performed on our proprietary analyzer.',
      from: 'Elizabeth Holmes',
      to: 'Sunny Balwani',
      channel: 'imessage',
      track: 'private_reality',
    };

    const html = renderToString(
      <ForensicInspectorDrawer data={inspectorData} onClose={() => {}} />
    );

    expect(html).toContain('COPY IMAGE');
    expect(html).toContain('aria-label="Copy exhibit dossier image to clipboard"');
    expect(html).toContain('SHARE ON X');
  });

  it('renders authentic email layout and not a message log for email exhibits in details drawer', () => {
    const emailData: SelectedInspectorData = {
      id: 'email-42',
      exhibit: 'Trial Exh. 0042',
      page: 2,
      title: 'Email Regarding Lab Inspection',
      text: 'We need to make sure the lab looks completely standard.',
      from: 'Elizabeth Holmes',
      to: 'Sunny Balwani',
      channel: 'email',
      track: 'regulatory',
    };

    const html = renderToString(
      <ForensicInspectorDrawer data={emailData} onClose={() => {}} />
    );

    expect(html).toContain('ADMITTED EMAIL COMMUNICATION');
    expect(html).toContain('SUBJECT:');
    expect(html).toContain('KEY ADMITTED EMAIL EXCERPT');
    expect(html).not.toContain('Cellebrite Physical Extraction');
    expect(html).not.toContain('iMessage • Cellebrite Extraction');
  });
});
