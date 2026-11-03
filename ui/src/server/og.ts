import "./polyfill";
import React from 'react';
import satori from 'satori';
import { initWasm, Resvg } from '@resvg/resvg-wasm';
import type { TimelineCard } from '../types';
import { hydrateCardWithDetail, type DbLike } from './timelineDb';
import { cleanEvidenceQuote } from '../utils/formatters';
import { extractCardShareInfo, formatActorsLine } from '../utils/xShare';
import { ExhibitDetailsCard } from '../components/ExhibitDetailsCard';
import { ExhibitMetadataView } from '../components/ExhibitMetadataCard';
import { InvolvedCustodiansView } from '../components/InvolvedCustodiansCard';
import { filterDisplayTags, formatTagLabel } from '../utils/formatters';

export interface OgEnv {
  db?: DbLike;
  DB?: DbLike;
  HYPERDRIVE?: { connectionString: string };
  POSTGRES_URL?: string;
  DATABASE_URL?: string;
  ASSETS?: { fetch(request: Request | string): Promise<Response> };
}

let cachedFont: ArrayBuffer | null = null;

/**
 * Loads font data for Satori SVG text layout with in-memory caching.
 * Resolves bundled local TTF if present, falling back to CDN fetch.
 */
export async function loadFont(): Promise<ArrayBuffer> {
  if (cachedFont) return cachedFont;

  // Try local candidates in Node/Bun/Vite environment
  try {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const cwd = typeof process !== 'undefined' && typeof process.cwd === 'function' ? process.cwd() : '';
    if (cwd && typeof fs.existsSync === 'function') {
      const localCandidates = [
        path.join(cwd, 'src/server/assets/Geist-Regular.ttf'),
        path.join(cwd, 'ui/src/server/assets/Geist-Regular.ttf'),
        path.join(cwd, 'node_modules/@vercel/og/dist/Geist-Regular.ttf'),
        path.join(cwd, 'ui/node_modules/@vercel/og/dist/Geist-Regular.ttf'),
      ];

      for (const candidate of localCandidates) {
        if (fs.existsSync(candidate)) {
          const buf = fs.readFileSync(candidate);
          cachedFont = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
          return cachedFont;
        }
      }
    }
  } catch {}

  // Network fallback for Edge / Cloudflare Workers
  try {
    const res = await fetch('https://cdn.jsdelivr.net/fontsource/fonts/inter@latest/latin-400-normal.ttf');
    if (res.ok) {
      cachedFont = await res.arrayBuffer();
      return cachedFont;
    }
  } catch {}

  throw new Error('Unable to load font for OpenGraph image rendering');
}

/**
 * Renders an SVG string to PNG Uint8Array.
 * Uses `@resvg/resvg-wasm` with custom embedded fonts.
 */
let wasmInitialized = false;
let wasmInitPromise: Promise<void> | null = null;

export async function ensureWasmInitialized(): Promise<void> {
  if (wasmInitialized) return;
  if (wasmInitPromise) return wasmInitPromise;

  wasmInitPromise = (async () => {
    // 0. If imported as precompiled WebAssembly.Module (Cloudflare Workers)
    try {
      // @ts-ignore
      const mod = await import("@resvg/resvg-wasm/index_bg.wasm");
      const wasm = mod?.default || mod;
      if (typeof WebAssembly !== "undefined" && wasm instanceof WebAssembly.Module) {
        await initWasm(wasm);
        wasmInitialized = true;
        return;
      }
    } catch {}

    // 1. Try local filesystem candidates (Node.js, Bun, Vite dev/preview)
    try {
      const fs = await import('node:fs');
      const path = await import('node:path');
      const cwd = typeof process !== 'undefined' && typeof process.cwd === 'function' ? process.cwd() : '';
      if (cwd && typeof fs.existsSync === 'function') {
        const localCandidates = [
          path.join(cwd, 'src/server/assets/resvg.wasm'),
          path.join(cwd, 'ui/src/server/assets/resvg.wasm'),
          path.join(cwd, 'node_modules/@resvg/resvg-wasm/index_bg.wasm'),
          path.join(cwd, 'ui/node_modules/@resvg/resvg-wasm/index_bg.wasm'),
        ];

        for (const candidate of localCandidates) {
          if (fs.existsSync(candidate)) {
            await initWasm(fs.readFileSync(candidate));
            wasmInitialized = true;
            return;
          }
        }
      }
    } catch {}

    // 2. Fetch from CDN (Cloudflare Workers / Edge when filesystem is not mounted)
    try {
      const res = await fetch('https://cdn.jsdelivr.net/npm/@resvg/resvg-wasm@2.6.2/index_bg.wasm');
      if (res.ok) {
        const wasmBuffer = await res.arrayBuffer();
        await initWasm(wasmBuffer);
        wasmInitialized = true;
        return;
      }
    } catch {}

    throw new Error('Failed to load resvg wasm module');
  })();

  return wasmInitPromise;
}

export async function renderSvgToPng(svg: string): Promise<Uint8Array> {
  await ensureWasmInitialized();
  let fontBuffers: Uint8Array[] = [];
  try {
    const font = await loadFont();
    if (font) {
      fontBuffers = [new Uint8Array(font)];
    }
  } catch {}

  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: 1200 },
    font: fontBuffers.length > 0
      ? {
          fontBuffers,
          defaultFontFamily: 'Geist',
          loadSystemFonts: false,
        }
      : undefined,
  });
  const rendered = resvg.render();
  return rendered.asPng();
}

/**
 * Generates candidate search variations for flexible exhibit lookup.
 * e.g., '0939' -> ['0939', 'Trial Exh. 0939', 'px-0939', 'PX-0939', '939']
 */
export function normalizeExhibitSearchTerms(id: string): string[] {
  if (!id) return [];
  const trimmed = id.trim();
  const set = new Set<string>([trimmed, trimmed.toLowerCase(), trimmed.toUpperCase()]);

  // Strip prefixes like "Trial Exh. ", "PX-", "px-", "Exhibit "
  const bare = trimmed.replace(/^(trial\s*exh\.?\s*|px-?|exhibit-?)/i, '').trim();
  if (bare) {
    set.add(bare);
    set.add(`Trial Exh. ${bare}`);
    set.add(`px-${bare.toLowerCase()}`);
    set.add(`PX-${bare.toUpperCase()}`);

    if (/^\d+$/.test(bare)) {
      const padded4 = bare.padStart(4, '0');
      set.add(padded4);
      set.add(`Trial Exh. ${padded4}`);
      set.add(`px-${padded4}`);
      set.add(`PX-${padded4}`);

      const unpadded = String(parseInt(bare, 10));
      set.add(unpadded);
      set.add(`Trial Exh. ${unpadded}`);
      set.add(`px-${unpadded}`);
    }
  }

  return Array.from(set);
}

/**
 * Queries an exhibit card from Neon or PostgreSQL by card id or exhibit identifier.
 */
export async function queryExhibitFromNeon(
  pgConnStr: string,
  id: string
): Promise<TimelineCard | null> {
  if (!pgConnStr || !id) return null;

  const terms = normalizeExhibitSearchTerms(id);

  if (pgConnStr.includes('neon.tech')) {
    const { neon } = await import('@neondatabase/serverless');
    const sql = neon(pgConnStr);
    const rows = await sql.query(
      'SELECT c.card_json, cd.detail_json FROM cards c LEFT JOIN card_details cd ON cd.card_id = c.id WHERE c.id = ANY($1) OR c.exhibit = ANY($1) ORDER BY (c.id = $2) DESC, (c.exhibit = $2) DESC LIMIT 1',
      [terms, id]
    );
    if (!rows || rows.length === 0) return null;
    const r = rows[0] as { card_json: string; detail_json: string | null };
    return hydrateCardWithDetail(r.card_json, r.detail_json);
  }

  const { Client } = await import('pg');
  const client = new Client({ connectionString: pgConnStr });
  await client.connect();
  try {
    const res = await client.query(
      'SELECT c.card_json, cd.detail_json FROM cards c LEFT JOIN card_details cd ON cd.card_id = c.id WHERE c.id = ANY($1) OR c.exhibit = ANY($1) ORDER BY (c.id = $2) DESC, (c.exhibit = $2) DESC LIMIT 1',
      [terms, id]
    );
    if (!res.rows || res.rows.length === 0) return null;
    const r = res.rows[0];
    return hydrateCardWithDetail(r.card_json, r.detail_json);
  } finally {
    await client.end();
  }
}

/**
 * Unified resolver for fetching a card from either `env.db`, `env.HYPERDRIVE`, or `POSTGRES_URL`.
 */
export async function resolveExhibitRecord(
  env: OgEnv | undefined,
  id: string
): Promise<TimelineCard | null> {
  if (!id) return null;

  const activeDb = env?.db || env?.DB;
  if (activeDb && typeof activeDb.prepare === 'function') {
    const terms = normalizeExhibitSearchTerms(id);
    for (const term of terms) {
      const row = await activeDb
        .prepare(
          'SELECT c.card_json, cd.detail_json FROM cards c LEFT JOIN card_details cd ON cd.card_id = c.id WHERE c.id = ? OR c.exhibit = ? ORDER BY (c.id = ?) DESC LIMIT 1'
        )
        .bind(term, term, term)
        .first<{ card_json: string; detail_json: string | null }>();
      if (row && row.card_json) {
        return hydrateCardWithDetail(row.card_json, row.detail_json);
      }
    }
  }

  const procEnv = typeof process !== "undefined" && process ? process.env : undefined;
  const pgConnStr =
    env?.HYPERDRIVE?.connectionString ||
    env?.POSTGRES_URL ||
    env?.DATABASE_URL ||
    procEnv?.POSTGRES_URL ||
    procEnv?.DATABASE_URL;

  if (pgConnStr) {
    return await queryExhibitFromNeon(pgConnStr, id);
  }

  return null;
}

/**
 * Builds the JSX tree for the dark-mode 1200x630 PNG dossier card.
 * Uses `ExhibitDetailsCard` directly so changes in UI components automatically reflect in OG images.
 */
export function getExhibitFormatLabel(card: TimelineCard): string {
  const channel = card.channel;
  const isAudio = channel === 'audio' || Boolean(card.audio_file) || Boolean(card.audio_url);
  const isPhoto = Boolean(card.image);
  const isAttachment = Boolean(card.attachment);
  const isEmail = channel === 'email';
  const isArticle = channel === 'news';
  const isChat = channel === 'imessage' || Boolean(card.is_session);

  if (isAudio) return 'AUDIO RECORDING (.WAV)';
  if (isPhoto) return 'COURT PHOTOGRAPH (PDF W/ IMAGE)';
  if (isAttachment) {
    const ext = card.attachment?.type?.toUpperCase() || 'XLS';
    return `SPREADSHEET (${ext})`;
  }
  if (isEmail) return 'EMAIL COMMUNICATION';
  if (isArticle) return 'PUBLISHED MEDIA ARTICLE';
  if (isChat) return 'CELLEBRITE CHAT EXTRACTION';
  const page = card.provenance?.page ?? (card as any).page ?? 1;
  return `COURT DOCUMENT (PAGE ${page})`;
}

/**
 * Builds the JSX tree for the dark-mode 1200x630 PNG dossier card.
 * Composes ExhibitMetadataView, InvolvedCustodiansView, and ExhibitDetailsCard
 * to mirror the authentic full card details view 1:1.
 */
export function buildOgCardJsx(card: TimelineCard): React.ReactElement {
  const formatLabel = getExhibitFormatLabel(card);
  const from = card.anchor_actor || (card as any).from || 'Elizabeth Holmes';
  const rawRecipients: string[] =
    card.to_actors ||
    (card as any).toList ||
    ((card as any).to ? [(card as any).to] : []);
  const recipients = rawRecipients.filter((r) => r !== from);
  const track = card.track || 'private_reality';
  const exhibit = card.provenance?.exhibit || (card as any).exhibit || card.id || 'EXHIBIT';
  const bates = card.provenance?.bates || card.bates || null;
  const page = card.provenance?.page ?? (card as any).page ?? 1;
  const timestamp = card.display_time || (card as any).timestamp || '';
  const tags = filterDisplayTags(card.tags).map(formatTagLabel);

  return React.createElement(
    'div',
    {
      style: {
        width: '1200px',
        height: '630px',
        backgroundColor: '#09090b',
        display: 'flex',
        flexDirection: 'row',
        padding: '24px 28px',
        gap: '20px',
        fontFamily: 'Geist, sans-serif',
        boxSizing: 'border-box',
        color: '#f4f4f5',
      },
    },
    [
      // Left Column: Metadata Card + Involved Custodians Card
      React.createElement(
        'div',
        {
          key: 'left-col',
          style: {
            width: '440px',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
            height: '100%',
          },
        },
        [
          React.createElement(ExhibitMetadataView, {
            key: 'metadata-view',
            exhibit,
            track,
            formatLabel,
            bates,
            page,
            isSession: card.is_session,
            messageCount: card.message_count,
            audioFile: card.audio_file,
            audioDuration: card.audio_duration,
            timestamp,
            tags,
            isOpen: true,
            isOg: true,
            style: { flex: 1 },
          }),
          React.createElement(InvolvedCustodiansView, {
            key: 'custodians-view',
            from,
            recipients,
            isOpen: false,
            isOg: true,
          }),
        ]
      ),
      // Right Column: Authentic Details Card
      React.createElement(
        'div',
        {
          key: 'right-col',
          style: {
            width: '684px',
            height: '100%',
            display: 'flex',
          },
        },
        React.createElement(ExhibitDetailsCard, {
          data: card,
          isOg: true,
          style: { width: '100%', height: '100%' },
        })
      ),
    ]
  );
}

/**
 * Builds the fallback JSX card when a requested exhibit id is not found.
 */
export function buildFallbackCardJsx(requestedId: string): React.ReactElement {
  return React.createElement(
    'div',
    {
      style: {
        width: '1200px',
        height: '630px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        backgroundColor: '#09090b',
        color: '#f4f4f5',
        padding: '48px 56px',
        boxSizing: 'border-box',
        fontFamily: 'Geist, sans-serif',
      },
    },
    [
      React.createElement(
        'div',
        {
          key: 'top',
          style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
        },
        [
          React.createElement(
            'div',
            {
              key: 'logo',
              style: {
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                fontSize: '13px',
                fontFamily: 'monospace',
                letterSpacing: '0.08em',
                color: '#71717a',
              },
            },
            'UNITED STATES DISTRICT COURT • NORTHERN DISTRICT OF CALIFORNIA'
          ),
          React.createElement(
            'div',
            {
              key: 'case',
              style: {
                fontSize: '12px',
                fontFamily: 'monospace',
                color: '#71717a',
              },
            },
            'CASE NO. 5:18-CR-00258-EJD'
          ),
        ]
      ),
      React.createElement(
        'div',
        {
          key: 'card',
          style: {
            backgroundColor: '#18181b',
            border: '1px solid #27272a',
            borderRadius: '20px',
            padding: '36px 44px',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
          },
        },
        [
          React.createElement(
            'div',
            {
              key: 'status',
              style: {
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                color: '#f43f5e',
                fontSize: '12px',
                fontFamily: 'monospace',
                fontWeight: 700,
                letterSpacing: '0.06em',
              },
            },
            'EXHIBIT NOT FOUND IN ARCHIVE'
          ),
          React.createElement(
            'div',
            {
              key: 'title',
              style: {
                fontSize: '28px',
                fontWeight: 700,
                color: '#f4f4f5',
                lineHeight: 1.25,
              },
            },
            `No admitted evidence matching "${requestedId}"`
          ),
          React.createElement(
            'div',
            {
              key: 'desc',
              style: {
                fontSize: '15px',
                color: '#a1a1aa',
                lineHeight: 1.5,
              },
            },
            'The requested court exhibit ID does not exist or has not been indexed into the Theranos trial evidence database.'
          ),
        ]
      ),
      React.createElement(
        'div',
        {
          key: 'footer',
          style: {
            borderTop: '1px solid #27272a',
            paddingTop: '18px',
            fontSize: '12px',
            color: '#71717a',
            fontFamily: 'monospace',
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
          },
        },
        'THERANOS TRIAL EVIDENCE ARCHIVE • U.S. v. HOLMES'
      ),
    ]
  );
}

export async function buildOgCardSvg(card: TimelineCard): Promise<string> {
  const jsx = buildOgCardJsx(card);
  const font = await loadFont();
  return await satori(jsx, {
    width: 1200,
    height: 630,
    fonts: [{ name: 'Geist', data: font, weight: 400, style: 'normal' }],
  });
}

/**
 * Builds a fallback 1200x630 dark-mode SVG for missing exhibits using Satori.
 */
export async function buildFallbackCardSvg(requestedId: string): Promise<string> {
  const jsx = buildFallbackCardJsx(requestedId);
  const font = await loadFont();
  return await satori(jsx, {
    width: 1200,
    height: 630,
    fonts: [{ name: 'Geist', data: font, weight: 400, style: 'normal' }],
  });
}

export async function renderOgCardPng(card: TimelineCard): Promise<Uint8Array> {
  const svg = await buildOgCardSvg(card);
  return await renderSvgToPng(svg);
}

/**
 * Renders a fallback 1200x630 PNG buffer when an exhibit is not found.
 */
export async function renderFallbackOgPng(requestedId: string): Promise<Uint8Array> {
  const svg = await buildFallbackCardSvg(requestedId);
  return await renderSvgToPng(svg);
}

/**
 * Generates OpenGraph and Twitter card metadata for an exhibit record.
 */
export function generateExhibitMetadata(
  card: TimelineCard,
  origin: string
): {
  title: string;
  description: string;
  ogImage: string;
  ogUrl: string;
} {
  const info = extractCardShareInfo(card);
  const actorsLine = formatActorsLine(info.from, info.toList, info.channel);
  const exhibitId = info.exhibit || card.id;

  const title = exhibitId
    ? actorsLine
      ? `${exhibitId}: ${actorsLine} | Theranos Trial Evidence`
      : `${exhibitId} | Theranos Trial Evidence`
    : card.title || 'Theranos Trial Evidence Deck';

  const cleanedQuote = info.quote ? cleanEvidenceQuote(info.quote) : null;
  const rawDesc = cleanedQuote || card.title || 'Admitted trial exhibit from USA v. Elizabeth Holmes.';
  const description =
    rawDesc.length > 200 ? `${rawDesc.slice(0, 197).trim()}…` : rawDesc;

  const cardId = card.id || exhibitId;
  const ogUrl = `${origin}/?record=${encodeURIComponent(cardId)}`;
  const ogImage = `${origin}/api/og?id=${encodeURIComponent(cardId)}`;

  return {
    title,
    description,
    ogImage,
    ogUrl,
  };
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Injects OpenGraph and Twitter card meta tags into raw HTML string.
 */
export function injectMetaTagsIntoHtml(
  html: string,
  meta: {
    title: string;
    description: string;
    ogImage: string;
    ogUrl: string;
  }
): string {
  const tags = [
    `<title>${escapeHtml(meta.title)}</title>`,
    `<meta name="description" content="${escapeHtml(meta.description)}" />`,
    `<meta property="og:title" content="${escapeHtml(meta.title)}" />`,
    `<meta property="og:description" content="${escapeHtml(meta.description)}" />`,
    `<meta property="og:type" content="article" />`,
    `<meta property="og:url" content="${escapeHtml(meta.ogUrl)}" />`,
    `<meta property="og:image" content="${escapeHtml(meta.ogImage)}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:type" content="image/png" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtml(meta.title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(meta.description)}" />`,
    `<meta name="twitter:image" content="${escapeHtml(meta.ogImage)}" />`,
  ].join('\n    ');

  const cleanHtml = html
    .replace(/<title>[\s\S]*?<\/title>/gi, "")
    .replace(/<meta\s+property=['"]og:[^'"]*['"][^>]*>/gi, "")
    .replace(/<meta\s+name=['"]twitter:[^'"]*['"][^>]*>/gi, "");

  if (cleanHtml.includes('</head>')) {
    return cleanHtml.replace('</head>', `    ${tags}\n  </head>`);
  }
  return `${tags}\n${cleanHtml}`;
}

export const OG_CDN_CACHE_HEADERS: Record<string, string> = {
  'Content-Type': 'image/png',
  'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable',
  'CDN-Cache-Control': 'public, max-age=31536000, immutable',
  'Cloudflare-CDN-Control': 'public, max-age=31536000, immutable',
  'Cloudflare-CDN-Cache-Control': 'public, max-age=31536000, immutable',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};
