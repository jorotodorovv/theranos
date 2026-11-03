import "./polyfill";
import React from 'react';
import satori from 'satori';
import { initWasm, Resvg } from '@resvg/resvg-wasm';
import type { TimelineCard } from '../types';
import { hydrateCardWithDetail, type DbLike } from './timelineDb';
import { cleanEvidenceQuote } from '../utils/formatters';
import { extractCardShareInfo, formatActorsLine } from '../utils/xShare';
import { ExhibitDetailsCard } from '../components/ExhibitDetailsCard';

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
export function buildOgCardJsx(card: TimelineCard): React.ReactElement {
  return React.createElement(
    'div',
    {
      style: {
        width: '1200px',
        height: '630px',
        backgroundColor: '#090d16',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        padding: '36px 48px',
        fontFamily: 'Geist, sans-serif',
        boxSizing: 'border-box',
      },
    },
    React.createElement(ExhibitDetailsCard, { data: card, isOg: true })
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
        backgroundColor: '#090d16',
        backgroundImage: 'linear-gradient(135deg, #0f172a 0%, #090d16 60%, #020617 100%)',
        color: '#f8fafc',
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
              key: 'badge',
              style: {
                padding: '7px 16px',
                borderRadius: '9999px',
                backgroundColor: 'rgba(239, 68, 68, 0.15)',
                border: '1px solid rgba(239, 68, 68, 0.4)',
                color: '#f87171',
                fontSize: '13px',
                fontWeight: 700,
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
              },
            },
            'Record Not Found'
          ),
          React.createElement(
            'div',
            {
              key: 'docket',
              style: { fontSize: '14px', color: '#94a3b8', fontWeight: 600 },
            },
            'U.S. v. Elizabeth Holmes'
          ),
        ]
      ),
      React.createElement(
        'div',
        {
          key: 'center',
          style: {
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            backgroundColor: 'rgba(15, 23, 42, 0.8)',
            border: '1px solid rgba(51, 65, 85, 0.7)',
            borderLeft: '6px solid #ef4444',
            borderRadius: '16px',
            padding: '36px 42px',
          },
        },
        [
          React.createElement(
            'div',
            {
              key: 'title',
              style: { fontSize: '28px', fontWeight: 700, color: '#ffffff', marginBottom: '12px' },
            },
            `Exhibit Record "${requestedId}" Not Found`
          ),
          React.createElement(
            'div',
            {
              key: 'desc',
              style: { fontSize: '18px', color: '#94a3b8', lineHeight: 1.5 },
            },
            'The requested exhibit or card id could not be located in the Theranos public trial archive.'
          ),
        ]
      ),
      React.createElement(
        'div',
        {
          key: 'footer',
          style: {
            borderTop: '1px solid rgba(30, 41, 59, 0.85)',
            paddingTop: '18px',
            fontSize: '12px',
            color: '#64748b',
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
          },
        },
        'THERANOS TRIAL EVIDENCE ARCHIVE • 18-CR-258 (N.D. CAL.)'
      ),
    ]
  );
}

/**
 * Builds an authentic dark-mode SVG dossier card using Satori.
 */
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
