import "./polyfill";
import React from 'react';
import satori from 'satori';
import { initWasm, Resvg } from '@resvg/resvg-wasm';
import type { TimelineCard } from '../types';
import { hydrateCardWithDetail, type DbLike } from './timelineDb';
import { cleanEvidenceQuote } from '../utils/formatters';
import { extractCardShareInfo, formatActorsLine, extractCleanDate } from '../utils/xShare';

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
 * Uses `@resvg/resvg-js` if available, falling back to `@resvg/resvg-wasm`.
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
 * Queries an exhibit card from Neon or PostgreSQL by card id or exhibit identifier.
 */
export async function queryExhibitFromNeon(
  pgConnStr: string,
  id: string
): Promise<TimelineCard | null> {
  if (!pgConnStr || !id) return null;

  if (pgConnStr.includes('neon.tech')) {
    const { neon } = await import('@neondatabase/serverless');
    const sql = neon(pgConnStr);
    const rows = await sql.query(
      'SELECT c.card_json, cd.detail_json FROM cards c LEFT JOIN card_details cd ON cd.card_id = c.id WHERE c.id = $1 OR c.exhibit = $1 ORDER BY (c.id = $1) DESC LIMIT 1',
      [id]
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
      'SELECT c.card_json, cd.detail_json FROM cards c LEFT JOIN card_details cd ON cd.card_id = c.id WHERE c.id = $1 OR c.exhibit = $1 ORDER BY (c.id = $1) DESC LIMIT 1',
      [id]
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
    const row = await activeDb
      .prepare(
        'SELECT c.card_json, cd.detail_json FROM cards c LEFT JOIN card_details cd ON cd.card_id = c.id WHERE c.id = ? OR c.exhibit = ? ORDER BY (c.id = ?) DESC'
      )
      .bind(id, id, id)
      .first<{ card_json: string; detail_json: string | null }>();
    if (!row || !row.card_json) return null;
    return hydrateCardWithDetail(row.card_json, row.detail_json);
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

interface TrackMeta {
  label: string;
  color: string;
  bg: string;
  border: string;
}

function getTrackMeta(track: string | undefined): TrackMeta {
  switch (track) {
    case 'private_reality':
      return {
        label: 'Private Reality',
        color: '#fb7185',
        bg: 'rgba(244, 63, 94, 0.15)',
        border: 'rgba(244, 63, 94, 0.45)',
      };
    case 'regulatory':
      return {
        label: 'Regulatory & Audits',
        color: '#c084fc',
        bg: 'rgba(168, 85, 247, 0.15)',
        border: 'rgba(168, 85, 247, 0.45)',
      };
    case 'public_representation':
      return {
        label: 'Public Representation',
        color: '#2dd4bf',
        bg: 'rgba(20, 184, 166, 0.15)',
        border: 'rgba(20, 184, 166, 0.45)',
      };
    default:
      return {
        label: 'Court Exhibit',
        color: '#38bdf8',
        bg: 'rgba(56, 189, 248, 0.15)',
        border: 'rgba(56, 189, 248, 0.45)',
      };
  }
}

/**
 * Builds the JSX tree for the dark-mode 1200x630 PNG dossier card.
 */
export function buildOgCardJsx(card: TimelineCard): React.ReactElement {
  const info = extractCardShareInfo(card);
  const track = getTrackMeta(card.track);
  const exhibitId = info.exhibit || card.id || 'EXHIBIT';
  const cleanDate = extractCleanDate(info.displayTime) || card.display_time || '';
  const isChat = card.channel === 'imessage';

  const cleanedQuote = info.quote ? cleanEvidenceQuote(info.quote) : null;
  const quoteText = cleanedQuote || info.title || 'Trial Evidence Exhibit';

  // Responsive typography scaling for the quote
  const quoteFontSize =
    quoteText.length < 80
      ? '34px'
      : quoteText.length < 180
      ? '28px'
      : quoteText.length < 300
      ? '24px'
      : '20px';

  const truncatedQuote =
    quoteText.length > 420
      ? `${quoteText.slice(0, 420).trim()}…`
      : quoteText;

  const sender = info.from || 'Elizabeth Holmes';
  const primaryRecipient = info.toList[0] || (info.toList.length > 0 ? info.toList[0] : null);
  const recipientCount = info.toList.length;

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
        backgroundImage: 'linear-gradient(135deg, #0f172a 0%, #090d16 55%, #030712 100%)',
        color: '#f8fafc',
        padding: '48px 56px',
        boxSizing: 'border-box',
        fontFamily: 'Inter, sans-serif',
      },
    },
    [
      // Top Row: Track Badge, Court Exhibit ID, and Timestamp
      React.createElement(
        'div',
        {
          key: 'top-row',
          style: {
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            width: '100%',
          },
        },
        [
          React.createElement(
            'div',
            {
              key: 'badges-group',
              style: { display: 'flex', alignItems: 'center', gap: '12px' },
            },
            [
              // Track Badge
              React.createElement(
                'div',
                {
                  key: 'track-badge',
                  style: {
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '7px 16px',
                    borderRadius: '9999px',
                    backgroundColor: track.bg,
                    border: `1px solid ${track.border}`,
                    color: track.color,
                    fontSize: '13px',
                    fontWeight: 700,
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                  },
                },
                [
                  React.createElement('div', {
                    key: 'dot',
                    style: {
                      width: '8px',
                      height: '8px',
                      borderRadius: '50%',
                      backgroundColor: track.color,
                    },
                  }),
                  track.label,
                ]
              ),
              // Court Exhibit ID Badge
              React.createElement(
                'div',
                {
                  key: 'exhibit-badge',
                  style: {
                    padding: '7px 16px',
                    borderRadius: '8px',
                    backgroundColor: 'rgba(30, 41, 59, 0.85)',
                    border: '1px solid rgba(51, 65, 85, 0.85)',
                    color: '#e2e8f0',
                    fontSize: '13px',
                    fontWeight: 700,
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                  },
                },
                exhibitId
              ),
            ]
          ),
          // Timestamp
          React.createElement(
            'div',
            {
              key: 'timestamp',
              style: {
                fontSize: '14px',
                color: '#94a3b8',
                fontWeight: 600,
                letterSpacing: '0.03em',
              },
            },
            cleanDate
          ),
        ]
      ),

      // Sender -> Recipient Row
      React.createElement(
        'div',
        {
          key: 'actors-row',
          style: {
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
            marginTop: '16px',
          },
        },
        [
          React.createElement(
            'div',
            {
              key: 'actors-attribution',
              style: {
                fontSize: '25px',
                fontWeight: 700,
                color: '#f8fafc',
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
              },
            },
            [
              React.createElement('span', { key: 'sender' }, sender),
              primaryRecipient
                ? React.createElement(
                    'svg',
                    {
                      key: 'direction-icon',
                      width: 24,
                      height: 24,
                      viewBox: '0 0 24 24',
                      fill: 'none',
                      stroke: track.color,
                      strokeWidth: 2.5,
                      strokeLinecap: 'round',
                      strokeLinejoin: 'round',
                    },
                    isChat
                      ? [
                          React.createElement('line', { key: 'l1', x1: 5, y1: 12, x2: 19, y2: 12 }),
                          React.createElement('polyline', { key: 'p1', points: '12 5 19 12 12 19' }),
                          React.createElement('polyline', { key: 'p2', points: '12 19 5 12 12 5' }),
                        ]
                      : [
                          React.createElement('line', { key: 'l', x1: 5, y1: 12, x2: 19, y2: 12 }),
                          React.createElement('polyline', { key: 'p', points: '12 5 19 12 12 19' }),
                        ]
                  )
                : null,
              primaryRecipient
                ? React.createElement(
                    'span',
                    { key: 'recipient' },
                    recipientCount > 1
                      ? `${primaryRecipient} (+${recipientCount - 1})`
                      : primaryRecipient
                  )
                : null,
            ]
          ),
          // Channel pill
          card.channel
            ? React.createElement(
                'div',
                {
                  key: 'channel-pill',
                  style: {
                    fontSize: '11px',
                    color: '#94a3b8',
                    textTransform: 'uppercase',
                    letterSpacing: '0.08em',
                    padding: '4px 10px',
                    borderRadius: '6px',
                    backgroundColor: 'rgba(15, 23, 42, 0.7)',
                    border: '1px solid rgba(51, 65, 85, 0.5)',
                    fontWeight: 600,
                  },
                },
                card.channel === 'imessage' ? 'iMessage' : card.channel
              )
            : null,
        ]
      ),

      // Center Quote Dossier Box
      React.createElement(
        'div',
        {
          key: 'quote-dossier-box',
          style: {
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            backgroundColor: 'rgba(15, 23, 42, 0.82)',
            border: '1px solid rgba(51, 65, 85, 0.7)',
            borderLeft: `6px solid ${track.color}`,
            borderRadius: '16px',
            padding: '36px 42px',
            margin: '18px 0',
            flex: 1,
            boxShadow: '0 10px 30px -10px rgba(0, 0, 0, 0.5)',
          },
        },
        [
          React.createElement(
            'div',
            {
              key: 'quote-text',
              style: {
                fontSize: quoteFontSize,
                fontWeight: 500,
                lineHeight: 1.45,
                color: '#ffffff',
                fontStyle: cleanedQuote ? 'italic' : 'normal',
              },
            },
            cleanedQuote ? `"${truncatedQuote}"` : truncatedQuote
          ),
        ]
      ),

      // Bottom Row: Bates & Dossier Classification
      React.createElement(
        'div',
        {
          key: 'bottom-row',
          style: {
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderTop: '1px solid rgba(30, 41, 59, 0.85)',
            paddingTop: '18px',
            fontSize: '12px',
            color: '#64748b',
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
          },
        },
        [
          React.createElement(
            'div',
            { key: 'bates-info', style: { fontWeight: 600 } },
            card.provenance?.bates
              ? `BATES: ${card.provenance.bates} • ADMITTED COURT EVIDENCE`
              : 'OFFICIAL TRIAL EVIDENCE RECORD • U.S. DISTRICT COURT'
          ),
          React.createElement(
            'div',
            {
              key: 'archive-branding',
              style: {
                fontWeight: 700,
                color: '#94a3b8',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              },
            },
            [
              React.createElement('div', {
                key: 'indicator-dot',
                style: {
                  width: '6px',
                  height: '6px',
                  borderRadius: '50%',
                  backgroundColor: '#10b981',
                },
              }),
              'THERANOS TRIAL EVIDENCE ARCHIVE • 18-CR-258'
            ]
          ),
        ]
      ),
    ]
  );
}

/**
 * Builds a fallback card when a requested exhibit id is not found.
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
        fontFamily: 'Inter, sans-serif',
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
 * Renders an exhibit card into a 1200x630 PNG buffer.
 */

function escapeXml(unsafe: string | null | undefined): string {
  return String(unsafe || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function wrapSvgText(text: string, maxCharsPerLine = 54, maxLines = 4): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let currentLine = "";

  for (const word of words) {
    if ((currentLine + " " + word).trim().length <= maxCharsPerLine) {
      currentLine = (currentLine + " " + word).trim();
    } else {
      if (currentLine) lines.push(currentLine);
      currentLine = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (currentLine && lines.length < maxLines) {
    lines.push(currentLine);
  }
  if (lines.length === maxLines && words.length > 0) {
    const last = lines[lines.length - 1];
    if (!last.endsWith("...")) {
      lines[lines.length - 1] = last.replace(/[\s\.,;:]+$/, "") + "...";
    }
  }
  return lines;
}

/**
 * Builds a self-contained 1200x630 dark-mode SVG dossier card.
 */
export function buildOgCardSvg(card: TimelineCard): string {
  const track = getTrackMeta(card.track) || {
    label: "Court Exhibit",
    color: "#38bdf8",
  };
  const shareInfo = extractCardShareInfo(card);
  const actorsLine = formatActorsLine(shareInfo.from, shareInfo.toList, shareInfo.channel);
  const dateLine = extractCleanDate(shareInfo.displayTime || card.display_time || "") || card.display_time || "";
  const exhibitId = card.provenance?.exhibit || card.id.toUpperCase();
  const rawQuote = cleanEvidenceQuote(card.anchor_quote || card.title || "");
  const quoteLines = wrapSvgText(rawQuote || "Official Trial Record", 54, 4);

  const quoteTspans = quoteLines
    .map((line, i) => `<tspan x="120" dy="${i === 0 ? 0 : 38}">${escapeXml(line)}</tspan>`)
    .join("");

  const channelLabel = card.channel === "imessage" ? "IMESSAGE" : (card.channel || "DOCUMENT").toUpperCase();
  const batesText = card.provenance?.bates
    ? `BATES: ${escapeXml(card.provenance.bates)} • ADMITTED COURT EVIDENCE`
    : "OFFICIAL TRIAL EVIDENCE RECORD • U.S. DISTRICT COURT";

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#070a12"/>
      <stop offset="100%" stop-color="#0d1424"/>
    </linearGradient>
    <linearGradient id="cardGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#0f172a" stop-opacity="0.96"/>
      <stop offset="100%" stop-color="#0b1120" stop-opacity="0.98"/>
    </linearGradient>
  </defs>

  <!-- Background -->
  <rect width="1200" height="630" fill="url(#bgGrad)"/>

  <!-- Card Container -->
  <rect x="44" y="44" width="1112" height="542" rx="20" fill="url(#cardGrad)" stroke="#1e293b" stroke-width="2"/>

  <!-- Track Badge Pill -->
  <rect x="80" y="80" width="220" height="30" rx="6" fill="${track.color}" fill-opacity="0.15" stroke="${track.color}" stroke-opacity="0.5" stroke-width="1.5"/>
  <text x="94" y="100" fill="${track.color}" font-family="Geist, Inter, sans-serif" font-size="12" font-weight="700" letter-spacing="1.5">${escapeXml(track.label.toUpperCase())}</text>

  <!-- Channel Badge Pill -->
  <rect x="312" y="80" width="110" height="30" rx="6" fill="#1e293b" stroke="#334155" stroke-width="1"/>
  <text x="326" y="100" fill="#94a3b8" font-family="Geist, Inter, sans-serif" font-size="12" font-weight="600" letter-spacing="1">${escapeXml(channelLabel)}</text>

  <!-- Court Exhibit ID Title -->
  <text x="80" y="165" fill="#f8fafc" font-family="Geist, Inter, sans-serif" font-size="44" font-weight="800" letter-spacing="-0.5">${escapeXml(exhibitId)}</text>

  <!-- Actors & Timestamp -->
  <text x="80" y="210" fill="#94a3b8" font-family="Geist, Inter, sans-serif" font-size="20" font-weight="500">${escapeXml(actorsLine)}</text>
  <text x="80" y="240" fill="#64748b" font-family="Geist, Inter, sans-serif" font-size="15">${escapeXml(dateLine)}</text>

  <!-- Quote Box with Accent Border -->
  <rect x="80" y="275" width="1040" height="210" rx="14" fill="#0b1329" stroke="#1e293b" stroke-width="1.5"/>
  <rect x="80" y="275" width="6" height="210" rx="3" fill="${track.color}"/>

  <text x="120" y="340" fill="#f1f5f9" font-family="Geist, Inter, sans-serif" font-size="25" font-style="italic" font-weight="500">
    ${quoteTspans}
  </text>

  <!-- Bottom Divider & Footer -->
  <line x1="80" y1="525" x2="1120" y2="525" stroke="#1e293b" stroke-width="1"/>
  <text x="80" y="555" fill="#64748b" font-family="Geist, Inter, sans-serif" font-size="12" font-weight="600" letter-spacing="1">${batesText}</text>
  <text x="1120" y="555" text-anchor="end" fill="#64748b" font-family="Geist, Inter, sans-serif" font-size="12" font-weight="600" letter-spacing="1">THERANOS FORENSIC ARCHIVE</text>
</svg>`;
}

/**
 * Builds a fallback 1200x630 dark-mode SVG for missing exhibits.
 */
export function buildFallbackCardSvg(requestedId: string): string {
  const escapedId = escapeXml(requestedId);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#070a12"/>
      <stop offset="100%" stop-color="#0d1424"/>
    </linearGradient>
    <linearGradient id="cardGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#0f172a" stop-opacity="0.96"/>
      <stop offset="100%" stop-color="#0b1120" stop-opacity="0.98"/>
    </linearGradient>
  </defs>

  <rect width="1200" height="630" fill="url(#bgGrad)"/>
  <rect x="44" y="44" width="1112" height="542" rx="20" fill="url(#cardGrad)" stroke="#1e293b" stroke-width="2"/>

  <!-- Badge -->
  <rect x="80" y="80" width="220" height="30" rx="6" fill="#ef4444" fill-opacity="0.15" stroke="#ef4444" stroke-opacity="0.5" stroke-width="1.5"/>
  <text x="94" y="100" fill="#f87171" font-family="Geist, Inter, sans-serif" font-size="12" font-weight="700" letter-spacing="1.5">RECORD NOT FOUND</text>

  <!-- Title -->
  <text x="80" y="165" fill="#f8fafc" font-family="Geist, Inter, sans-serif" font-size="44" font-weight="800" letter-spacing="-0.5">Exhibit ${escapedId}</text>
  <text x="80" y="210" fill="#94a3b8" font-family="Geist, Inter, sans-serif" font-size="20">Official Trial Record Unverified</text>

  <!-- Message Box -->
  <rect x="80" y="260" width="1040" height="225" rx="14" fill="#0b1329" stroke="#1e293b" stroke-width="1.5"/>
  <rect x="80" y="260" width="6" height="225" rx="3" fill="#ef4444"/>
  <text x="120" y="340" fill="#f8fafc" font-family="Geist, Inter, sans-serif" font-size="26" font-weight="600">
    <tspan x="120" dy="0">This court exhibit record could not be found or verified in the active dataset.</tspan>
    <tspan x="120" dy="44" fill="#94a3b8" font-size="20" font-weight="400">Please verify the record ID or check the timeline catalog for admitted exhibits.</tspan>
  </text>

  <!-- Footer -->
  <line x1="80" y1="525" x2="1120" y2="525" stroke="#1e293b" stroke-width="1"/>
  <text x="80" y="555" fill="#64748b" font-family="Geist, Inter, sans-serif" font-size="12" font-weight="600" letter-spacing="1">THERANOS TRIAL EVIDENCE ARCHIVE • 18-CR-258 (N.D. CAL.)</text>
</svg>`;
}

export async function renderOgCardPng(card: TimelineCard): Promise<Uint8Array> {
  const svg = buildOgCardSvg(card);
  return await renderSvgToPng(svg);
}

/**
 * Renders a fallback 1200x630 PNG buffer when an exhibit is not found.
 */
export async function renderFallbackOgPng(requestedId: string): Promise<Uint8Array> {
  const svg = buildFallbackCardSvg(requestedId);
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
 * Injects OpenGraph and Twitter card meta tags into an HTML string.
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
    // OpenGraph
    `<meta property="og:title" content="${escapeHtml(meta.title)}" />`,
    `<meta property="og:description" content="${escapeHtml(meta.description)}" />`,
    `<meta property="og:type" content="article" />`,
    `<meta property="og:url" content="${escapeHtml(meta.ogUrl)}" />`,
    `<meta property="og:image" content="${escapeHtml(meta.ogImage)}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:type" content="image/png" />`,
    // Twitter Card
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

/**
 * Immutable CDN cache headers for generated OpenGraph images.
 */
export const OG_CDN_CACHE_HEADERS: Record<string, string> = {
  'Content-Type': 'image/png',
  'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable',
  'CDN-Cache-Control': 'public, max-age=31536000, immutable',
  'Cloudflare-CDN-Cache-Control': 'public, max-age=31536000, immutable',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
};
