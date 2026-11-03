import "./polyfill";
import React from 'react';
import satori from 'satori';
import { initWasm, Resvg } from '@resvg/resvg-wasm';
import type { TimelineCard, SessionMessage } from '../types';
import { hydrateCardWithDetail, type DbLike } from './timelineDb';
import { cleanEvidenceQuote, formatTagLabel } from '../utils/formatters';
import { extractCardShareInfo, formatActorsLine, extractCleanDate } from '../utils/xShare';
import { classifyExhibitType } from '../utils/exhibitTypes';
import {
  getCardTrackMeta,
  getPreviewMessages,
  getCardPillItems,
  getCardUniqueParticipants,
  isOutgoingChatMessage,
  getActorAvatarMeta,
  type ActorAvatarSvgMeta,
} from '../utils/cardPreview';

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
 * Builds a self-contained 1200x630 dark-mode SVG dossier card that authentically
 * mirrors the markup, elements, badges, and layout of EvidenceCard and ForensicInspectorDrawer.
 */
export function buildOgCardSvg(card: TimelineCard): string {
  const track = getCardTrackMeta(card.track);
  const shareInfo = extractCardShareInfo(card);
  const exhibitId = card.provenance?.exhibit || card.id.toUpperCase();
  const pageNum = card.provenance?.page || 1;
  const exhibitType = classifyExhibitType(card);
  const isChat = exhibitType === "message" || card.channel === "imessage";
  const isAudio = exhibitType === "audio" || card.channel === "audio";
  const isEmail = exhibitType === "email" || card.channel === "email";
  const isPhoto = exhibitType === "photo" || Boolean(card.image);
  const isSheet = exhibitType === "spreadsheet";

  // Channel badge label and color
  let channelLabel = "DOCUMENT";
  let channelColor = "#94a3b8";
  let channelBg = "#1e293b";
  let channelBorder = "#334155";

  if (isAudio) {
    channelLabel = "AUDIO";
    channelColor = "#d8b4fe";
    channelBg = "#3b0764";
    channelBorder = "#7e22ce";
  } else if (isPhoto) {
    channelLabel = "PHOTO";
    channelColor = "#7dd3fc";
    channelBg = "#082f49";
    channelBorder = "#0284c7";
  } else if (isChat) {
    channelLabel = card.is_session && card.message_count ? `${card.message_count} MSGS` : "IMESSAGE";
    channelColor = "#7dd3fc";
    channelBg = "#082f49";
    channelBorder = "#0284c7";
  } else if (isEmail) {
    channelLabel = "EMAIL";
    channelColor = "#93c5fd";
    channelBg = "#1e293b";
    channelBorder = "#3b82f6";
  } else if (isSheet) {
    channelLabel = (card.attachment?.type || "SPREADSHEET").toUpperCase();
    channelColor = "#6ee7b7";
    channelBg = "#064e3b";
    channelBorder = "#059669";
  } else if (card.channel === "news") {
    channelLabel = "PRESS";
    channelColor = "#fcd34d";
    channelBg = "#451a03";
    channelBorder = "#d97706";
  }

  // Sender and recipients resolution
  const fromActor = (card as any).from || card.anchor_actor || shareInfo.from || "Elizabeth Holmes";
  const participants = getCardUniqueParticipants(card);
  const rawToList = (card.to_actors && card.to_actors.length > 0)
    ? card.to_actors
    : (shareInfo.toList && shareInfo.toList.length > 0)
    ? shareInfo.toList
    : (card as any).to ? [(card as any).to] : participants.filter(p => p !== fromActor);
  const toList = rawToList.filter(p => p !== fromActor);

  const displayActors = participants.length > 0
    ? participants
    : [fromActor, ...(toList.length > 0 ? toList : [])];

  let actorsFooterText = "";
  if (displayActors.length === 1) {
    actorsFooterText = `${displayActors[0]} (Self-Note)`;
  } else if (displayActors.length >= 2) {
    actorsFooterText = displayActors.slice(0, 2).join(isChat ? " ↔ " : " → ");
    if (displayActors.length > 2) {
      actorsFooterText += ` (+${displayActors.length - 2})`;
    }
  }

  const actorProfiles = displayActors.slice(0, 3).map((a) => getActorAvatarMeta(a));
  const primaryRole = actorProfiles.map((p) => p.role).filter(Boolean).slice(0, 2).join(" • ");

  // Topics and pills
  const pillItems = getCardPillItems(card, 3);

  // Clean title
  const rawTitle = card.title || "Admitted Court Evidence Exhibit";
  const displayTitle = rawTitle.length > 85 ? `${rawTitle.slice(0, 82).trim()}...` : rawTitle;
  const dateLine = extractCleanDate(shareInfo.displayTime || card.display_time || "") || card.display_time || "";

  // Badge widths and layout
  const trackPillWidth = Math.max(160, track.label.length * 8.5 + 40);
  const channelPillWidth = Math.max(90, channelLabel.length * 8.5 + 30);
  const exhibitPillWidth = Math.max(120, exhibitId.length * 8.5 + 30);

  const trackPillX = 60;
  const channelPillX = trackPillX + trackPillWidth + 12;
  const exhibitPillX = channelPillX + channelPillWidth + 12;

  // Evidence body elements
  let bodyContentSvg = "";

  if (isChat) {
    const previewMsgs = getPreviewMessages(card);
    if (previewMsgs.length >= 2) {
      const m1 = previewMsgs[0];
      const m2 = previewMsgs[1];
      const isM1Out = isOutgoingChatMessage(m1, card);
      const isM2Out = isOutgoingChatMessage(m2, card);
      const m1Text = cleanEvidenceQuote(m1.text, "imessage") || m1.text;
      const m2Text = cleanEvidenceQuote(m2.text, "imessage") || m2.text;
      const m1Lines = wrapSvgText(m1Text, 48, 3);
      const m2Lines = wrapSvgText(m2Text, 48, 3);

      const maxLen1 = Math.max(...m1Lines.map(l => l.length));
      const maxLen2 = Math.max(...m2Lines.map(l => l.length));
      const bWidth1 = Math.max(340, Math.min(620, maxLen1 * 10 + 44));
      const bWidth2 = Math.max(340, Math.min(620, maxLen2 * 10 + 44));
      const bHeight1 = m1Lines.length * 26 + 22;
      const bHeight2 = m2Lines.length * 26 + 22;

      const x1 = isM1Out ? 1120 - bWidth1 : 84;
      const x2 = isM2Out ? 1120 - bWidth2 : 84;

      bodyContentSvg = `
      <!-- Authentic iOS Chat Preview (2 turns) -->
      <g>
        <rect x="60" y="180" width="1080" height="305" rx="16" fill="#070c18" stroke="#1e293b" stroke-width="1.5"/>
        <line x1="60" y1="216" x2="1140" y2="216" stroke="#1e293b" stroke-width="1"/>
        <circle cx="84" cy="198" r="10" fill="#38bdf8" fill-opacity="0.2"/>
        <text x="84" y="202" text-anchor="middle" fill="#38bdf8" font-family="Geist, Inter, sans-serif" font-size="9" font-weight="700">iOS</text>
        <text x="104" y="202" fill="#94a3b8" font-family="Geist, Inter, sans-serif" font-size="12" font-weight="600">iMessage • Cellebrite Forensic Extraction • ${escapeXml(exhibitId)}</text>
        <text x="1120" y="202" text-anchor="end" fill="#64748b" font-family="Geist, Inter, sans-serif" font-size="11" font-weight="500">Admitted Court Evidence</text>

        <!-- Message 1 -->
        <g transform="translate(${x1}, 232)">
          <text x="${isM1Out ? bWidth1 - 10 : 12}" y="-6" text-anchor="${isM1Out ? "end" : "start"}" fill="#64748b" font-family="Geist, Inter, sans-serif" font-size="11" font-weight="500">${escapeXml(m1.from.split(" ")[0])} • ${escapeXml(m1.display_time.split(" ")[1] || "")}</text>
          <rect width="${bWidth1}" height="${bHeight1}" rx="18" fill="${isM1Out ? "#007aff" : "#242b3d"}" stroke="${isM1Out ? "#007aff" : "#334155"}" stroke-width="1"/>
          <!-- Tail -->
          ${isM1Out 
            ? `<path d="M ${bWidth1 - 12} ${bHeight1} C ${bWidth1 - 6} ${bHeight1} ${bWidth1 + 6} ${bHeight1 + 6} ${bWidth1 + 4} ${bHeight1 - 8} C ${bWidth1 + 2} ${bHeight1} ${bWidth1 - 4} ${bHeight1} ${bWidth1 - 12} ${bHeight1} Z" fill="#007aff"/>`
            : `<path d="M 12 ${bHeight1} C 6 ${bHeight1} -6 ${bHeight1 + 6} -4 ${bHeight1 - 8} C -2 ${bHeight1} 4 ${bHeight1} 12 ${bHeight1} Z" fill="#242b3d"/>`
          }
          <text x="18" y="24" fill="${isM1Out ? "#ffffff" : "#f1f5f9"}" font-family="Geist, Inter, sans-serif" font-size="15.5" font-weight="500">
            ${m1Lines.map((line, i) => `<tspan x="18" dy="${i === 0 ? 0 : 25}">${escapeXml(line)}</tspan>`).join("")}
          </text>
        </g>

        <!-- Message 2 -->
        <g transform="translate(${x2}, 350)">
          <text x="${isM2Out ? bWidth2 - 10 : 12}" y="-6" text-anchor="${isM2Out ? "end" : "start"}" fill="#64748b" font-family="Geist, Inter, sans-serif" font-size="11" font-weight="500">${escapeXml(m2.from.split(" ")[0])} • ${escapeXml(m2.display_time.split(" ")[1] || "")}</text>
          <rect width="${bWidth2}" height="${bHeight2}" rx="18" fill="${isM2Out ? "#007aff" : "#242b3d"}" stroke="${isM2Out ? "#007aff" : "#334155"}" stroke-width="1"/>
          <!-- Tail -->
          ${isM2Out 
            ? `<path d="M ${bWidth2 - 12} ${bHeight2} C ${bWidth2 - 6} ${bHeight2} ${bWidth2 + 6} ${bHeight2 + 6} ${bWidth2 + 4} ${bHeight2 - 8} C ${bWidth2 + 2} ${bHeight2} ${bWidth2 - 4} ${bHeight2} ${bWidth2 - 12} ${bHeight2} Z" fill="#007aff"/>`
            : `<path d="M 12 ${bHeight2} C 6 ${bHeight2} -6 ${bHeight2 + 6} -4 ${bHeight2 - 8} C -2 ${bHeight2} 4 ${bHeight2} 12 ${bHeight2} Z" fill="#242b3d"/>`
          }
          <text x="18" y="24" fill="${isM2Out ? "#ffffff" : "#f1f5f9"}" font-family="Geist, Inter, sans-serif" font-size="15.5" font-weight="500">
            ${m2Lines.map((line, i) => `<tspan x="18" dy="${i === 0 ? 0 : 25}">${escapeXml(line)}</tspan>`).join("")}
          </text>
        </g>
      </g>`;
    } else {
      const rawQuote = cleanEvidenceQuote(card.anchor_quote || card.title || "", "imessage") || card.anchor_quote || card.title || "";
      const quoteLines = wrapSvgText(rawQuote, 52, 4);
      bodyContentSvg = `
      <!-- Single Chat Bubble View -->
      <g>
        <rect x="60" y="180" width="1080" height="305" rx="16" fill="#070c18" stroke="#1e293b" stroke-width="1.5"/>
        <line x1="60" y1="216" x2="1140" y2="216" stroke="#1e293b" stroke-width="1"/>
        <circle cx="84" cy="198" r="10" fill="#38bdf8" fill-opacity="0.2"/>
        <text x="84" y="202" text-anchor="middle" fill="#38bdf8" font-family="Geist, Inter, sans-serif" font-size="9" font-weight="700">iOS</text>
        <text x="104" y="202" fill="#94a3b8" font-family="Geist, Inter, sans-serif" font-size="12" font-weight="600">iMessage Session • Cellebrite Forensic Extraction</text>

        <g transform="translate(84, 240)">
          <text x="12" y="-6" fill="#64748b" font-family="Geist, Inter, sans-serif" font-size="12" font-weight="500">${escapeXml(fromActor)}</text>
          <rect width="900" height="180" rx="18" fill="#007aff"/>
          <text x="24" y="38" fill="#ffffff" font-family="Geist, Inter, sans-serif" font-size="22" font-weight="500">
            ${quoteLines.map((l, i) => `<tspan x="24" dy="${i === 0 ? 0 : 34}">${i === 0 ? "&#8220;" : ""}${escapeXml(l)}${i === quoteLines.length - 1 ? "&#8221;" : ""}</tspan>`).join("")}
          </text>
        </g>
      </g>`;
    }
  } else if (isAudio) {
    const rawQuote = cleanEvidenceQuote(card.anchor_quote || card.transcript || card.title || "") || card.anchor_quote || card.title || "";
    const quoteLines = wrapSvgText(rawQuote, 52, 3);
    const audioName = card.audio_file || "Official Court Audio Recording";

    bodyContentSvg = `
    <!-- Audio Exhibit View -->
    <g>
      <rect x="60" y="180" width="1080" height="305" rx="16" fill="#140924" stroke="#4c1d95" stroke-width="1.5"/>
      <!-- Audio Bar Header -->
      <rect x="84" y="202" width="1032" height="60" rx="12" fill="#240c42" stroke="#6b21a8" stroke-width="1"/>
      <circle cx="114" cy="232" r="18" fill="#9333ea"/>
      <!-- Volume waveform symbol -->
      <path d="M 108 227 L 112 227 L 116 223 L 116 241 L 112 237 L 108 237 Z" fill="#ffffff"/>
      <path d="M 119 226 C 122 229 122 235 119 238" stroke="#ffffff" stroke-width="2" fill="none" stroke-linecap="round"/>
      <text x="144" y="228" fill="#ffffff" font-family="Geist, Inter, sans-serif" font-size="14" font-weight="700">${escapeXml(audioName)}</text>
      <text x="144" y="246" fill="#c084fc" font-family="Geist, Inter, sans-serif" font-size="11" font-weight="500">JURY EXHIBIT • ADMITTED COURT AUDIO RECORDING • ${escapeXml(card.provenance?.bates || exhibitId)}</text>

      <!-- Verbatim Quote -->
      <rect x="84" y="280" width="1032" height="175" rx="12" fill="#0d041a" stroke="#2e1065" stroke-width="1"/>
      <rect x="84" y="280" width="6" height="175" rx="3" fill="#a855f7"/>
      <text x="110" y="310" fill="#c084fc" font-family="Geist, Inter, sans-serif" font-size="11" font-weight="700" letter-spacing="1">VERBATIM COURTROOM TRANSCRIPT EXCERPT</text>
      <text x="110" y="348" fill="#f3e8ff" font-family="Geist, Inter, sans-serif" font-size="22" font-style="italic" font-weight="500">
        ${quoteLines.map((l, i) => `<tspan x="110" dy="${i === 0 ? 0 : 34}">${i === 0 ? "&#8220;" : ""}${escapeXml(l)}${i === quoteLines.length - 1 ? "&#8221;" : ""}</tspan>`).join("")}
      </text>
    </g>`;
  } else if (isEmail) {
    const rawQuote = cleanEvidenceQuote(card.anchor_quote || card.body || card.title || "") || card.anchor_quote || card.title || "";
    const quoteLines = wrapSvgText(rawQuote, 52, 3);
    const emailRecipients = toList.length > 0 ? toList.join("; ") : "Sunny Balwani";

    bodyContentSvg = `
    <!-- Email View -->
    <g>
      <rect x="60" y="180" width="1080" height="305" rx="16" fill="#080d1a" stroke="#1e293b" stroke-width="1.5"/>
      <!-- Envelope Header -->
      <rect x="84" y="200" width="1032" height="85" rx="10" fill="#0f172a" stroke="#1e293b" stroke-width="1"/>
      <text x="100" y="224" fill="#64748b" font-family="Geist, Inter, sans-serif" font-size="11" font-weight="700">SUBJECT:</text>
      <text x="170" y="224" fill="#f8fafc" font-family="Geist, Inter, sans-serif" font-size="13" font-weight="700">${escapeXml(displayTitle)}</text>
      <text x="100" y="248" fill="#64748b" font-family="Geist, Inter, sans-serif" font-size="11" font-weight="700">FROM:</text>
      <text x="170" y="248" fill="#cbd5e1" font-family="Geist, Inter, sans-serif" font-size="12" font-weight="500">${escapeXml(fromActor)}</text>
      <text x="100" y="270" fill="#64748b" font-family="Geist, Inter, sans-serif" font-size="11" font-weight="700">TO:</text>
      <text x="170" y="270" fill="#94a3b8" font-family="Geist, Inter, sans-serif" font-size="12" font-weight="500">${escapeXml(emailRecipients)}</text>

      <!-- Email Body Excerpt -->
      <rect x="84" y="298" width="1032" height="160" rx="10" fill="#0b1120" stroke="#1e293b" stroke-width="1"/>
      <rect x="84" y="298" width="5" height="160" rx="2.5" fill="#6366f1"/>
      <text x="110" y="340" fill="#f1f5f9" font-family="Geist, Inter, sans-serif" font-size="22" font-weight="500">
        ${quoteLines.map((l, i) => `<tspan x="110" dy="${i === 0 ? 0 : 34}">${i === 0 ? "&#8220;" : ""}${escapeXml(l)}${i === quoteLines.length - 1 ? "&#8221;" : ""}</tspan>`).join("")}
      </text>
    </g>`;
  } else {
    // Document, Photo, Press, or General Court Exhibit
    const rawQuote = cleanEvidenceQuote(card.anchor_quote || card.title || "Official Trial Record") || card.anchor_quote || card.title || "Official Trial Record";
    const quoteLines = wrapSvgText(rawQuote, 52, 4);

    bodyContentSvg = `
    <!-- Admitted Document & Record Excerpt -->
    <g>
      <rect x="60" y="180" width="1080" height="305" rx="16" fill="#080d1a" stroke="#1e293b" stroke-width="1.5"/>
      <rect x="60" y="180" width="6" height="305" rx="3" fill="${track.barColor}"/>
      <text x="96" y="218" fill="${track.color}" font-family="Geist, Inter, sans-serif" font-size="11.5" font-weight="700" letter-spacing="1">OFFICIAL ADMITTED EVIDENCE EXCERPT</text>
      <text x="96" y="268" fill="#f8fafc" font-family="Geist, Inter, sans-serif" font-size="24" font-style="italic" font-weight="500">
        ${quoteLines.map((l, i) => `<tspan x="96" dy="${i === 0 ? 0 : 36}">${i === 0 ? "&#8220;" : ""}${escapeXml(l)}${i === quoteLines.length - 1 ? "&#8221;" : ""}</tspan>`).join("")}
      </text>
    </g>`;
  }

  // Topic pills SVG
  let pillsSvg = "";
  let pillX = 60;
  for (const pill of pillItems) {
    const pillWidth = Math.min(220, pill.length * 8 + 20);
    pillsSvg += `
    <rect x="${pillX}" y="146" width="${pillWidth}" height="22" rx="6" fill="#1e293b" stroke="#334155" stroke-width="1"/>
    <text x="${pillX + 10}" y="161" fill="#94a3b8" font-family="Geist, Inter, sans-serif" font-size="11" font-weight="500">#${escapeXml(pill)}</text>
    `;
    pillX += pillWidth + 8;
  }

  // Actor Avatars definitions & circles
  let actorGradientsDefs = "";
  let avatarCirclesSvg = "";
  actorProfiles.forEach((prof, i) => {
    const gradId = `actGrad${i}`;
    actorGradientsDefs += `
    <linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${prof.gradientColors[0]}"/>
      <stop offset="100%" stop-color="${prof.gradientColors[1]}"/>
    </linearGradient>`;

    const cx = 86 + i * 26;
    avatarCirclesSvg += `
    <circle cx="${cx}" cy="542" r="16" fill="url(#${gradId})" stroke="#0b1120" stroke-width="2.5"/>
    <text x="${cx}" y="546" text-anchor="middle" fill="#ffffff" font-family="Geist, Inter, sans-serif" font-size="10" font-weight="700 mono">${escapeXml(prof.initials)}</text>`;
  });

  const actorsTextX = 86 + actorProfiles.length * 26 + 10;
  const batesText = card.provenance?.bates
    ? `BATES: ${escapeXml(card.provenance.bates)}`
    : `EXHIBIT: ${escapeXml(exhibitId)}`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#060913"/>
      <stop offset="100%" stop-color="#0b1222"/>
    </linearGradient>
    <linearGradient id="cardGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#0e172a" stop-opacity="0.98"/>
      <stop offset="100%" stop-color="#090f1d" stop-opacity="0.99"/>
    </linearGradient>
    ${actorGradientsDefs}
  </defs>

  <!-- Background -->
  <rect width="1200" height="630" fill="url(#bgGrad)"/>

  <!-- Card Container -->
  <rect x="36" y="26" width="1128" height="578" rx="20" fill="url(#cardGrad)" stroke="#1e293b" stroke-width="1.8"/>
  <!-- Track Top Highlight -->
  <path d="M 56 26 L 1144 26" stroke="${track.barColor}" stroke-width="3.5" stroke-linecap="round"/>

  <!-- Header Row: Track Badge, Channel Badge, Exhibit ID, Timestamp -->
  <!-- Track Badge -->
  <rect x="${trackPillX}" y="48" width="${trackPillWidth}" height="28" rx="8" fill="${track.color}" fill-opacity="0.15" stroke="${track.color}" stroke-opacity="0.5" stroke-width="1.2"/>
  <circle cx="${trackPillX + 14}" cy="62" r="3.5" fill="${track.color}"/>
  <text x="${trackPillX + 26}" y="66" fill="${track.color}" font-family="Geist, Inter, sans-serif" font-size="11.5" font-weight="700" letter-spacing="1.2">${escapeXml(track.label.toUpperCase())}</text>

  <!-- Channel Badge -->
  <rect x="${channelPillX}" y="48" width="${channelPillWidth}" height="28" rx="8" fill="${channelBg}" stroke="${channelBorder}" stroke-width="1.2"/>
  <text x="${channelPillX + channelPillWidth / 2}" y="66" text-anchor="middle" fill="${channelColor}" font-family="Geist, Inter, sans-serif" font-size="11.5" font-weight="700" letter-spacing="1">${escapeXml(channelLabel)}</text>

  <!-- Exhibit ID Badge -->
  <rect x="${exhibitPillX}" y="48" width="${exhibitPillWidth}" height="28" rx="8" fill="#1e293b" stroke="#334155" stroke-width="1.2"/>
  <text x="${exhibitPillX + exhibitPillWidth / 2}" y="66" text-anchor="middle" fill="#f1f5f9" font-family="Geist, Inter, sans-serif" font-size="11.5" font-weight="700" letter-spacing="0.8">${escapeXml(exhibitId)}</text>

  <!-- Timestamp -->
  <text x="1140" y="66" text-anchor="end" fill="#94a3b8" font-family="Geist, Inter, sans-serif" font-size="13" font-weight="500">${escapeXml(dateLine)}</text>

  <!-- Title -->
  <text x="60" y="116" fill="#f8fafc" font-family="Geist, Inter, sans-serif" font-size="25" font-weight="700" letter-spacing="-0.3">${escapeXml(displayTitle)}</text>

  <!-- Topics / Pills -->
  ${pillsSvg}

  <!-- Evidence Body Component Area -->
  ${bodyContentSvg}

  <!-- Footer / Custodians & Provenance Row -->
  <line x1="60" y1="506" x2="1140" y2="506" stroke="#1e293b" stroke-width="1.2"/>

  <!-- Left: Custodians Avatars & Names -->
  ${avatarCirclesSvg}
  <text x="${actorsTextX}" y="538" fill="#f1f5f9" font-family="Geist, Inter, sans-serif" font-size="15" font-weight="700">${escapeXml(actorsFooterText)}</text>
  <text x="${actorsTextX}" y="556" fill="#64748b" font-family="Geist, Inter, sans-serif" font-size="11" font-weight="500">${escapeXml(primaryRole)}</text>

  <!-- Right: Court Provenance -->
  <text x="1140" y="538" text-anchor="end" fill="#94a3b8" font-family="Geist, Inter, sans-serif" font-size="13" font-weight="600" letter-spacing="0.5">PAGE ${pageNum} • ${batesText}</text>
  <text x="1140" y="556" text-anchor="end" fill="#64748b" font-family="Geist, Inter, sans-serif" font-size="11" font-weight="600" letter-spacing="1">THERANOS TRIAL EVIDENCE ARCHIVE • U.S. v. HOLMES</text>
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
