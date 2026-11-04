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
          monospaceFamily: 'monospace',
          sansSerifFamily: 'Geist',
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
 * Also parses composite IDs like 'doc_2013-12-20T17:00:00Z_Trial Exh. 1348-1_p1'.
 */
export function normalizeExhibitSearchTerms(id: string): string[] {
  if (!id) return [];
  const trimmed = id.trim();
  const set = new Set<string>([trimmed, trimmed.toLowerCase(), trimmed.toUpperCase()]);

  // If id is a composite timeline ID (e.g. doc_<timestamp>_<exhibit>_p<page>)
  const compositeMatch = trimmed.match(/^(?:doc|chat)_[^_]+_(.+?)(?:_p\d+)?$/i);
  if (compositeMatch && compositeMatch[1]) {
    const middle = compositeMatch[1].trim();
    set.add(middle);
    set.add(middle.toLowerCase());
    set.add(middle.toUpperCase());
    for (const term of normalizeExhibitSearchTerms(middle)) {
      set.add(term);
    }
  }

  // Strip prefixes like "Trial Exh. ", "PX-", "px-", "Exhibit "
  let bare = trimmed.replace(/^(trial\s*exh\.?\s*|px-?|exhibit-?)/i, '').trim();
  // Strip trailing " Photo", " (p. 1)", etc.
  bare = bare.replace(/\s+(?:photo|\(p\.\s*\d+\))$/i, '').trim();

  if (bare) {
    set.add(bare);
    set.add(`Trial Exh. ${bare}`);
    set.add(`px-${bare.toLowerCase()}`);
    set.add(`PX-${bare.toUpperCase()}`);

    // If sub-exhibit like 1348-1, also add base exhibit 1348
    const subMatch = bare.match(/^(\d+)(?:-\d+)?$/);
    if (subMatch && subMatch[1]) {
      const baseNum = subMatch[1];
      set.add(baseNum);
      set.add(`Trial Exh. ${baseNum}`);
      set.add(`px-${baseNum}`);
      set.add(`PX-${baseNum}`);

      const padded4 = baseNum.padStart(4, '0');
      set.add(padded4);
      set.add(`Trial Exh. ${padded4}`);
      set.add(`px-${padded4}`);
      set.add(`PX-${padded4}`);
      set.add(`${padded4}-1`);
      set.add(`Trial Exh. ${padded4}-1`);

      const unpadded = String(parseInt(baseNum, 10));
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

  try {
    if (pgConnStr.includes('neon.tech')) {
      const { neon } = await import('@neondatabase/serverless');
      const sql = neon(pgConnStr);
      const placeholders = terms.map((_, i) => `$${i + 1}`).join(', ');
      const queryText = `SELECT c.card_json, cd.detail_json FROM cards c LEFT JOIN card_details cd ON cd.card_id = c.id WHERE c.id IN (${placeholders}) OR c.exhibit IN (${placeholders}) ORDER BY (c.id = $1) DESC LIMIT 1`;
      const rows = await sql.query(queryText, terms as any[]);
      if (!rows || rows.length === 0) return null;
      const r = rows[0] as { card_json: string; detail_json: string | null };
      return hydrateCardWithDetail(r.card_json, r.detail_json);
    }
  } catch (neonErr) {
    console.warn('Neon query in queryExhibitFromNeon failed:', neonErr);
  }

  try {
    const { Client } = await import('pg');
    const client = new Client({ connectionString: pgConnStr });
    await client.connect();
    try {
      const placeholders = terms.map((_, i) => `$${i + 1}`).join(', ');
      const queryText = `SELECT c.card_json, cd.detail_json FROM cards c LEFT JOIN card_details cd ON cd.card_id = c.id WHERE c.id IN (${placeholders}) OR c.exhibit IN (${placeholders}) ORDER BY (c.id = $1) DESC LIMIT 1`;
      const res = await client.query(queryText, terms);
      if (!res.rows || res.rows.length === 0) return null;
      const r = res.rows[0];
      return hydrateCardWithDetail(r.card_json, r.detail_json);
    } finally {
      await client.end();
    }
  } catch (pgErr) {
    console.warn('pg query in queryExhibitFromNeon failed:', pgErr);
  }

  return null;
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
    try {
      return await queryExhibitFromNeon(pgConnStr, id);
    } catch (err) {
      console.warn('queryExhibitFromNeon error in resolveExhibitRecord:', err);
    }
  }

  return null;
}

/**
 * Determines exhibit format label matching the forensic inspector view.
 */
function extractSafeString(val: unknown, fallback: string = ''): string {
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'number') return String(val);
  if (val && typeof val === 'object') {
    return ((val as any).name || (val as any).actor || (val as any).title || (val as any).text || '').trim() || fallback;
  }
  return fallback;
}

/**
 * Determines exhibit format label matching the forensic inspector view.
 */
export function getExhibitFormatLabel(card: TimelineCard): string {
  const channel = ((card as any).channel as string) || '';
  const exhibit = card.provenance?.exhibit || (card as any).exhibit || '';
  const isAudio =
    channel === 'audio' ||
    Boolean(card.audio_file) ||
    Boolean((card as any).audio_url) ||
    Boolean(card.provenance?.audio_file) ||
    Boolean(Array.isArray(card.tags) && (card.tags.includes('audio') || card.tags.includes('recording') || card.tags.includes('deliberation'))) ||
    Boolean(typeof exhibit === 'string' && (exhibit.includes('1348') || exhibit.includes('1349')));

  const isPhoto =
    channel === 'photo' ||
    Boolean(card.image) ||
    (card as any).exhibit_type === 'photo' ||
    Boolean(card.filename && /photo/i.test(card.filename)) ||
    Boolean(card.provenance?.filename && /photo/i.test(card.provenance.filename)) ||
    (Array.isArray(card.tags) && card.tags.includes('photo'));

  const isAttachment =
    Boolean(card.attachment) ||
    (card as any).exhibit_type === 'spreadsheet' ||
    (Array.isArray(card.tags) && card.tags.includes('spreadsheet'));

  const isEmail =
    !isAudio &&
    !isPhoto &&
    !isAttachment &&
    (channel === 'email' ||
      Boolean((card as any).body) ||
      Boolean(card.filename && /email/i.test(card.filename)) ||
      Boolean(card.provenance?.filename && /email/i.test(card.provenance.filename)) ||
      Boolean(card.title && /email/i.test(card.title)) ||
      Boolean(Array.isArray(card.tags) && card.tags.includes('email')) ||
      (card as any).exhibit_type === 'email');

  const isChat =
    !isAudio &&
    !isPhoto &&
    !isAttachment &&
    !isEmail &&
    (channel === 'imessage' ||
      channel === 'chat' ||
      channel === 'skype' ||
      Boolean(card.is_session) ||
      Boolean(typeof exhibit === 'string' && exhibit.includes('5387')) ||
      (Array.isArray(card.tags) && (card.tags.includes('imessage') || card.tags.includes('skype'))));

  const isArticle = !isAudio && !isPhoto && !isAttachment && !isEmail && !isChat && channel === 'news';

  if (isAudio) return 'AUDIO RECORDING (.WAV)';
  if (isPhoto) return 'COURT PHOTOGRAPH (PDF W/ IMAGE)';
  if (isAttachment) {
    const ext = card.attachment?.type?.toUpperCase() || 'XLS';
    return `SPREADSHEET (${ext})`;
  }
  if (isChat) return 'CELLEBRITE CHAT EXTRACTION';
  if (isEmail) return 'EMAIL COMMUNICATION';
  if (isArticle) return 'PUBLISHED MEDIA ARTICLE';
  const page = card.provenance?.page ?? (card as any).page ?? 1;
  return `COURT DOCUMENT (PAGE ${page})`;
}

/**
 * Builds the JSX tree for the 1200x630 PNG dossier card.
 * Supports both 'dark' and 'light' modes matching the user's active theme.
 * Composes ExhibitMetadataView, InvolvedCustodiansView, and ExhibitDetailsCard.
 */
export function buildOgCardJsx(card: TimelineCard, theme: 'light' | 'dark' = 'dark'): React.ReactElement {
  const isDark = theme !== 'light';
  const formatLabel = getExhibitFormatLabel(card);
  const from = extractSafeString(card.anchor_actor) || extractSafeString((card as any).from) || 'Elizabeth Holmes';

  const rawRecipients: unknown[] = Array.isArray(card.to_actors)
    ? card.to_actors
    : Array.isArray((card as any).toList)
    ? (card as any).toList
    : Array.isArray((card as any).to)
    ? (card as any).to
    : typeof (card as any).to === 'string'
    ? (card as any).to.split(/[;,]/)
    : [];
  const recipients = rawRecipients
    .map((r) => extractSafeString(r))
    .filter((r) => Boolean(r) && r !== from);

  const track = card.track || 'private_reality';
  const exhibit = extractSafeString(card.provenance?.exhibit) || extractSafeString((card as any).exhibit) || extractSafeString(card.id) || 'EXHIBIT';
  const bates = extractSafeString(card.provenance?.bates) || extractSafeString(card.bates) || null;
  const page = typeof card.provenance?.page === 'number'
    ? card.provenance.page
    : typeof (card as any).page === 'number'
    ? (card as any).page
    : parseInt(String((card as any).page || '1'), 10) || 1;
  const timestamp = extractSafeString(card.display_time) || extractSafeString((card as any).timestamp) || '';
  const rawTags = Array.isArray(card.tags) ? card.tags : [];
  const tags = filterDisplayTags(rawTags.map((t) => extractSafeString(t)).filter(Boolean)).map(formatTagLabel);
  const audioFile =
    extractSafeString(card.audio_file) ||
    extractSafeString(card.provenance?.audio_file) ||
    extractSafeString((card as any).audio_url) ||
    null;
  const audioDuration = extractSafeString(card.audio_duration) || extractSafeString((card as any).audio_duration) || null;

  return React.createElement(
    'div',
    {
      style: {
        width: '1200px',
        height: '630px',
        backgroundColor: isDark ? '#09090b' : '#f8fafc',
        display: 'flex',
        flexDirection: 'row',
        padding: '24px 28px',
        gap: '20px',
        fontFamily: 'Geist, sans-serif',
        boxSizing: 'border-box',
        color: isDark ? '#f4f4f5' : '#0f172a',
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
            audioFile: audioFile,
            audioDuration: audioDuration,
            timestamp,
            tags,
            isOpen: true,
            isOg: true,
            theme,
            style: { flex: 1 },
          }),
          React.createElement(InvolvedCustodiansView, {
            key: 'custodians-view',
            from,
            recipients,
            isOpen: false,
            isOg: true,
            theme,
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
          theme,
          style: { width: '100%', height: '100%' },
        })
      ),
    ]
  );
}

/**
 * Builds the fallback JSX card when a requested exhibit id is not found.
 */
export function buildFallbackCardJsx(requestedId: string, theme: 'light' | 'dark' = 'dark'): React.ReactElement {
  const isDark = theme !== 'light';

  return React.createElement(
    'div',
    {
      style: {
        width: '1200px',
        height: '630px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        backgroundColor: isDark ? '#09090b' : '#f8fafc',
        color: isDark ? '#f4f4f5' : '#0f172a',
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
                color: isDark ? '#71717a' : '#64748b',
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
                color: isDark ? '#71717a' : '#64748b',
              },
            },
            'CASE NO. 5:18-CR-00258-EJD'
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
            gap: '16px',
            backgroundColor: isDark ? '#18181b' : '#ffffff',
            border: isDark ? '1px solid #27272a' : '1px solid #e2e8f0',
            borderRadius: '16px',
            padding: '36px 40px',
          },
        },
        [
          React.createElement(
            'div',
            {
              key: 'badge',
              style: {
                display: 'inline-flex',
                alignSelf: 'flex-start',
                backgroundColor: isDark ? 'rgba(239, 68, 68, 0.15)' : '#fee2e2',
                border: isDark ? '1px solid rgba(239, 68, 68, 0.4)' : '#fca5a5',
                color: isDark ? '#f87171' : '#b91c1c',
                fontSize: '11px',
                fontFamily: 'monospace',
                fontWeight: 700,
                padding: '4px 10px',
                borderRadius: '9999px',
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
              },
            },
            'EXHIBIT NOT FOUND'
          ),
          React.createElement(
            'div',
            {
              key: 'heading',
              style: {
                fontSize: '32px',
                fontWeight: 700,
                color: isDark ? '#f4f4f5' : '#0f172a',
                letterSpacing: '-0.02em',
              },
            },
            `Exhibit "${requestedId}" could not be located.`
          ),
          React.createElement(
            'div',
            {
              key: 'desc',
              style: {
                fontSize: '16px',
                color: isDark ? '#a1a1aa' : '#475569',
                lineHeight: '1.5',
              },
            },
            'The requested court exhibit identifier does not match any admitted evidence in the archive database.'
          ),
        ]
      ),
      React.createElement(
        'div',
        {
          key: 'footer',
          style: {
            borderTop: isDark ? '1px solid #27272a' : '1px solid #e2e8f0',
            paddingTop: '18px',
            fontSize: '12px',
            color: isDark ? '#71717a' : '#64748b',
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

export async function buildOgCardSvg(card: TimelineCard, theme: 'light' | 'dark' = 'dark'): Promise<string> {
  const jsx = buildOgCardJsx(card, theme);
  const font = await loadFont();
  return await satori(jsx, {
    width: 1200,
    height: 630,
    fonts: [{ name: 'Geist', data: font, weight: 400, style: 'normal' }],
  });
}

/**
 * Builds a fallback 1200x630 SVG for missing exhibits using Satori.
 */
export async function buildFallbackCardSvg(requestedId: string, theme: 'light' | 'dark' = 'dark'): Promise<string> {
  const jsx = buildFallbackCardJsx(requestedId, theme);
  const font = await loadFont();
  return await satori(jsx, {
    width: 1200,
    height: 630,
    fonts: [{ name: 'Geist', data: font, weight: 400, style: 'normal' }],
  });
}

export async function renderOgCardPng(card: TimelineCard, theme: 'light' | 'dark' = 'dark'): Promise<Uint8Array> {
  const svg = await buildOgCardSvg(card, theme);
  return await renderSvgToPng(svg);
}

/**
 * Renders a fallback 1200x630 PNG buffer when an exhibit is not found.
 */
export async function renderFallbackOgPng(requestedId: string, theme: 'light' | 'dark' = 'dark'): Promise<Uint8Array> {
  const svg = await buildFallbackCardSvg(requestedId, theme);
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
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
