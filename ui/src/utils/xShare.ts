import type { TimelineCard, SelectedInspectorData } from '../types';
import { cleanActorName, cleanEvidenceQuote } from './formatters';

export const X_POST_MAX_LENGTH = 280;
export const X_URL_LENGTH = 23;
// Leave room for 23-char t.co URL and whitespace
export const X_TEXT_MAX_SAFE_LENGTH = 250;

const TRACK_DISPLAY_NAMES: Record<string, string> = {
  private_reality: 'Private Reality',
  regulatory: 'Regulatory & Audits',
  public_representation: 'Public Representation',
};

export interface ExtractedCardInfo {
  id: string;
  from: string;
  toList: string[];
  exhibit: string;
  title: string;
  quote: string | null;
  displayTime: string;
  track: string;
  channel: string;
}

/**
 * Extracts normalized metadata from either a TimelineCard or SelectedInspectorData.
 */
export function extractCardShareInfo(
  card: TimelineCard | SelectedInspectorData
): ExtractedCardInfo {
  const isTimelineCard = 'provenance' in card;

  const id = ('id' in card && card.id) ? card.id : '';
  const from = isTimelineCard ? (card as TimelineCard).anchor_actor : (card as SelectedInspectorData).from || '';

  let toList: string[] = [];
  if (isTimelineCard) {
    const tc = card as TimelineCard;
    if (tc.to_actors && tc.to_actors.length > 0) {
      toList = tc.to_actors;
    } else if (tc.participants && tc.participants.length > 0) {
      toList = tc.participants.filter((p) => p !== tc.anchor_actor);
    }
  } else {
    const sd = card as SelectedInspectorData;
    if (sd.toList && sd.toList.length > 0) {
      toList = sd.toList;
    } else if (sd.to) {
      toList = sd.to.split(',').map((s) => s.trim()).filter((s) => s.length > 0 && s !== sd.from);
    } else if (sd.participants && sd.participants.length > 0) {
      toList = sd.participants.filter((p) => p !== sd.from);
    }
  }

  const exhibit = isTimelineCard
    ? (card as TimelineCard).provenance.exhibit
    : (card as SelectedInspectorData).exhibit || '';

  const title = card.title || '';

  let quote: string | null = null;
  if (isTimelineCard) {
    quote = (card as TimelineCard).anchor_quote || null;
  } else {
    const text = (card as SelectedInspectorData).text;
    quote = text && text !== title ? text : null;
  }

  const displayTime = isTimelineCard
    ? (card as TimelineCard).display_time
    : (card as SelectedInspectorData).timestamp || '';

  const track = card.track || '';
  const channel = card.channel || '';

  return {
    id,
    from,
    toList,
    exhibit,
    title,
    quote,
    displayTime,
    track,
    channel,
  };
}

/**
 * Generates the deep link to a specific card details view on the timeline.
 */
export function getCardShareUrl(cardId: string, origin?: string): string {
  const base =
    origin ??
    (typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : '');
  if (!cardId) return base;
  const separator = base.includes('?') ? '&' : '?';
  return `${base}${separator}card=${encodeURIComponent(cardId)}`;
}

/**
 * Builds standard actors attribution line: e.g. "Elizabeth Holmes → Sunny Balwani"
 */
export function formatActorsLine(from: string, toList: string[], channel: string): string {
  const cleanFrom = cleanActorName(from);
  if (!cleanFrom) return '';

  if (toList.length === 0) {
    return cleanFrom;
  }

  const separator = channel === 'imessage' ? ' ↔ ' : ' → ';
  const primaryRecipient = cleanActorName(toList[0]);

  if (toList.length === 1) {
    return `${cleanFrom}${separator}${primaryRecipient}`;
  }

  return `${cleanFrom}${separator}${primaryRecipient} (+${toList.length - 1})`;
}

/**
 * Extracts a concise date label from display_time (e.g. "Nov 24, 2014 • 10:14 AM" -> "Nov 24, 2014")
 */
export function extractCleanDate(displayTime: string): string {
  if (!displayTime) return '';
  if (displayTime.includes('•')) {
    return displayTime.split('•')[0].trim();
  }
  if (displayTime.includes(',')) {
    const parts = displayTime.split(',');
    if (parts.length >= 2) {
      return `${parts[0].trim()}, ${parts[1].trim()}`;
    }
  }
  return displayTime.trim();
}

/**
 * Formats full X post content ensuring text length fits within the 280-char limit
 * alongside the standard 23-char link.
 */
export function formatCardForXPost(
  card: TimelineCard | SelectedInspectorData,
  shareUrl?: string
): {
  text: string;
  url: string;
  fullShareText: string;
  intentUrl: string;
} {
  const info = extractCardShareInfo(card);
  const resolvedUrl = shareUrl ?? (info.id ? getCardShareUrl(info.id) : '');

  const actorLine = formatActorsLine(info.from, info.toList, info.channel);
  const cleanDate = extractCleanDate(info.displayTime);
  const trackLabel = TRACK_DISPLAY_NAMES[info.track] || '';

  const metaParts: string[] = [];
  if (info.exhibit) metaParts.push(info.exhibit);
  if (cleanDate) metaParts.push(cleanDate);
  const exhibitDate = metaParts.join(' • ');
  const exhibitLine = exhibitDate
    ? trackLabel
      ? `${exhibitDate} [${trackLabel}]`
      : exhibitDate
    : trackLabel ? `[${trackLabel}]` : '';

  // Construct attribution footer
  const footerLines: string[] = [];
  if (actorLine) footerLines.push(`— ${actorLine}`);
  if (exhibitLine) footerLines.push(exhibitLine);
  footerLines.push('#Theranos');

  const metaSuffix = `\n\n${footerLines.join('\n')}`;
  const budgetForBody = Math.max(40, X_TEXT_MAX_SAFE_LENGTH - metaSuffix.length);

  const cleanedQuote = info.quote ? cleanEvidenceQuote(info.quote) : null;
  const rawBody = cleanedQuote || info.title || '';
  const isQuote = Boolean(cleanedQuote);

  let formattedBody = rawBody;
  const quotesOverhead = isQuote ? 2 : 0; // for surrounding ""

  if (formattedBody.length + quotesOverhead > budgetForBody) {
    const maxChars = budgetForBody - quotesOverhead - 1; // 1 for ellipsis
    let truncated = formattedBody.slice(0, maxChars).trim();
    // Trim back to last word boundary if possible
    const lastSpace = truncated.lastIndexOf(' ');
    if (lastSpace > maxChars * 0.6) {
      truncated = truncated.slice(0, lastSpace);
    }
    truncated = truncated.replace(/[\s,;:.-]+$/, '');
    formattedBody = `${truncated}…`;
  }

  const bodyLine = isQuote ? `"${formattedBody}"` : formattedBody;
  const text = `${bodyLine}${metaSuffix}`;

  const intentUrl = buildXIntentUrl(text, resolvedUrl);
  const fullShareText = resolvedUrl ? `${text}\n\n${resolvedUrl}` : text;

  return {
    text,
    url: resolvedUrl,
    fullShareText,
    intentUrl,
  };
}

/**
 * Builds the official X Web Intent URL
 */
export function buildXIntentUrl(text: string, url?: string): string {
  const params = new URLSearchParams();
  if (text) params.set('text', text);
  if (url) params.set('url', url);
  return `https://x.com/intent/post?${params.toString()}`;
}

/**
 * Programmatically opens the X Web Intent dialog
 */
export function openXShare(
  card: TimelineCard | SelectedInspectorData,
  customUrl?: string
): void {
  const { intentUrl } = formatCardForXPost(card, customUrl);
  if (typeof window !== 'undefined') {
    window.open(intentUrl, '_blank', 'noopener,noreferrer,width=550,height=450');
  }
}

/**
 * Reads card identifier from query string supporting 'card', 'cardId', or 'record'.
 */
export function getCardIdFromUrl(
  searchOrParams?: string | URLSearchParams | Location
): string | null {
  if (typeof searchOrParams === 'undefined') {
    if (typeof window === 'undefined') return null;
    searchOrParams = window.location.search;
  }
  const params =
    typeof searchOrParams === 'string'
      ? new URLSearchParams(searchOrParams)
      : searchOrParams instanceof URLSearchParams
      ? searchOrParams
      : new URLSearchParams((searchOrParams as Location).search);

  return (
    params.get('card')?.trim() ||
    params.get('cardId')?.trim() ||
    params.get('record')?.trim() ||
    null
  );
}

/**
 * Updates or removes the card parameter in the browser URL query string.
 */
export function updateUrlCardParam(
  cardId: string | null,
  push = true
): string {
  if (typeof window === 'undefined') return '';
  try {
    const url = new URL(window.location.href);
    const current = getCardIdFromUrl(url.searchParams);

    if (cardId) {
      if (current === cardId) {
        return url.pathname + url.search + url.hash;
      }
      url.searchParams.set('card', cardId);
      url.searchParams.delete('cardId');
      url.searchParams.delete('record');
    } else {
      if (
        !current &&
        !url.searchParams.has('card') &&
        !url.searchParams.has('cardId') &&
        !url.searchParams.has('record')
      ) {
        return url.pathname + url.search + url.hash;
      }
      url.searchParams.delete('card');
      url.searchParams.delete('cardId');
      url.searchParams.delete('record');
    }

    const newSearch = url.searchParams.toString();
    const relativeUrl = url.pathname + (newSearch ? `?${newSearch}` : '') + url.hash;

    if (push) {
      window.history.pushState({ cardId: cardId || null }, '', relativeUrl);
    } else {
      window.history.replaceState({ cardId: cardId || null }, '', relativeUrl);
    }
    return relativeUrl;
  } catch {
    return '';
  }
}

/**
 * Copies the full X post text (including quote, attribution, and deep link) to the clipboard.
 * Returns true if successful.
 */
export async function copyCardShareText(
  card: TimelineCard | SelectedInspectorData,
  customUrl?: string
): Promise<boolean> {
  const { fullShareText } = formatCardForXPost(card, customUrl);
  if (!fullShareText) return false;

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(fullShareText);
      return true;
    } catch {
      // Fall through to legacy copy
    }
  }

  if (typeof document !== 'undefined') {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = fullShareText;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const success = document.execCommand('copy');
      document.body.removeChild(textarea);
      return success;
    } catch {
      return false;
    }
  }

  return false;
}

function downloadBlobFallback(blob: Blob, filename: string): void {
  if (typeof document === "undefined" || typeof window === "undefined") return;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let currentLine = '';

  for (const word of words) {
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    const metrics = ctx.measureText(testLine);
    if (metrics.width <= maxWidth) {
      currentLine = testLine;
    } else {
      if (currentLine) lines.push(currentLine);
      currentLine = word;
      if (lines.length >= maxLines) break;
    }
  }
  if (currentLine && lines.length < maxLines) {
    lines.push(currentLine);
  }
  if (lines.length === maxLines && words.length > 0) {
    const last = lines[lines.length - 1];
    if (!last.endsWith('…') && !last.endsWith('...')) {
      lines[lines.length - 1] = last.replace(/[\s\.,;:]+$/, '') + '…';
    }
  }
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * High-speed 1200x630 client-side canvas renderer for zero-network exhibit dossier card generation.
 * Guarantees instantaneous copy image availability even behind auth barriers or server downtime.
 */
export async function renderCardImageClientSide(
  cardInput: TimelineCard | SelectedInspectorData | string,
  theme: 'light' | 'dark' = 'dark'
): Promise<Blob> {
  if (typeof document === 'undefined') {
    throw new Error('Canvas rendering only available in browser environment');
  }

  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not get 2D canvas context');

  const isDark = theme !== 'light';
  const card = typeof cardInput === 'string' ? ({ id: cardInput, exhibit: cardInput } as any) : cardInput;

  const exhibit =
    (card as any).provenance?.exhibit ||
    (card as any).exhibit ||
    (card as any).id?.toUpperCase() ||
    'EXHIBIT';

  const page = (card as any).provenance?.page ?? (card as any).page ?? 1;
  const title = (card as any).title || 'Admitted Court Evidence Exhibit';
  const from = (card as any).from || (card as any).anchor_actor || 'Elizabeth Holmes';
  const rawRecipients: string[] =
    (card as any).toList ||
    (card as any).to_actors ||
    ((card as any).to ? (typeof (card as any).to === 'string' ? (card as any).to.split(/[;,]/) : [(card as any).to]) : []);
  const recipients = rawRecipients.map((r) => String(r).trim()).filter((r) => r && r !== from);
  const toDisplay = recipients.length > 0 ? recipients.join('; ') : (card as any).to || 'Sunny Balwani';
  const timestamp = (card as any).timestamp || (card as any).display_time || '';
  const rawExcerpt =
    (card as any).body ||
    (card as any).text ||
    (card as any).anchor_quote ||
    (card as any).title ||
    'Admitted trial exhibit record.';
  const cleanedExcerpt = cleanEvidenceQuote(rawExcerpt) || rawExcerpt;

  // Determine exhibit format reliably
  const channel = (card as any).channel;
  const isAudio =
    channel === 'audio' ||
    Boolean((card as any).audio_file) ||
    Boolean((card as any).provenance?.audio_file) ||
    Boolean(typeof exhibit === 'string' && (exhibit.includes('1348') || exhibit.includes('1349')));
  const isPhoto = channel === 'photo' || Boolean((card as any).image);
  const isEmail =
    !isAudio &&
    !isPhoto &&
    (channel === 'email' ||
      Boolean((card as any).body) ||
      Boolean((card as any).filename && /email/i.test((card as any).filename)) ||
      Boolean((card as any).provenance?.filename && /email/i.test((card as any).provenance.filename)) ||
      Boolean((card as any).title && /email/i.test((card as any).title)) ||
      Boolean(Array.isArray((card as any).tags) && (card as any).tags.includes('email')) ||
      (card as any).exhibit_type === 'email');
  const isChat =
    !isAudio &&
    !isPhoto &&
    !isEmail &&
    (channel === 'imessage' ||
      channel === 'chat' ||
      channel === 'skype' ||
      Boolean((card as any).is_session) ||
      Boolean(typeof exhibit === 'string' && exhibit.includes('5387')));

  // 1. Outer Background
  ctx.fillStyle = isDark ? '#09090b' : '#f8fafc';
  ctx.fillRect(0, 0, 1200, 630);

  // 2. Court Header
  ctx.font = '12px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.fillStyle = isDark ? '#71717a' : '#64748b';
  ctx.fillText('UNITED STATES DISTRICT COURT • NORTHERN DISTRICT OF CALIFORNIA', 56, 48);
  ctx.textAlign = 'right';
  ctx.fillText('CASE NO. 5:18-CR-00258-EJD', 1144, 48);
  ctx.textAlign = 'left';

  // 3. Center Card Box (1088 x 500)
  const cardX = 56;
  const cardY = 66;
  const cardW = 1088;
  const cardH = 500;

  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 20);
  ctx.fillStyle = isDark ? '#18181b' : '#ffffff';
  ctx.fill();
  ctx.strokeStyle = isDark ? '#27272a' : '#e2e8f0';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // 4. Format badge & header row
  let formatLabel = 'OFFICIAL COURT DOCUMENT ADMISSION';
  let badgeColor = isDark ? '#34d399' : '#059669';
  let stripeColor = '#10b981';

  if (isEmail) {
    formatLabel = 'ADMITTED EMAIL COMMUNICATION';
    badgeColor = isDark ? '#60a5fa' : '#2563eb';
    stripeColor = '#6366f1';
  } else if (isChat) {
    formatLabel = 'CELLEBRITE EXTRACTION • iMESSAGE';
    badgeColor = isDark ? '#60a5fa' : '#007aff';
    stripeColor = '#007aff';
  } else if (isAudio) {
    formatLabel = 'OFFICIAL AUDIO RECORDING (JURY EXHIBIT)';
    badgeColor = isDark ? '#c084fc' : '#9333ea';
    stripeColor = '#a855f7';
  } else if (isPhoto) {
    formatLabel = 'ADMITTED COURT PHOTOGRAPH';
    badgeColor = isDark ? '#38bdf8' : '#0284c7';
    stripeColor = '#38bdf8';
  }

  ctx.font = '600 13px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.fillStyle = badgeColor;
  ctx.fillText(formatLabel, cardX + 28, cardY + 36);

  ctx.textAlign = 'right';
  ctx.fillStyle = isDark ? '#71717a' : '#64748b';
  ctx.font = '13px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.fillText(`${exhibit} (p. ${page})`, cardX + cardW - 28, cardY + 36);
  ctx.textAlign = 'left';

  // Divider
  ctx.strokeStyle = isDark ? '#27272a' : '#e2e8f0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cardX + 28, cardY + 50);
  ctx.lineTo(cardX + cardW - 28, cardY + 50);
  ctx.stroke();

  if (isEmail) {
    // Subject
    ctx.font = 'bold 17px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = isDark ? '#f4f4f5' : '#0f172a';
    ctx.fillText(title, cardX + 28, cardY + 80);

    // Envelope Box (From, To, Date)
    const envY = cardY + 98;
    const envH = 88;
    drawRoundedRect(ctx, cardX + 28, envY, cardW - 56, envH, 12);
    ctx.fillStyle = isDark ? '#09090b' : '#f8fafc';
    ctx.fill();
    ctx.strokeStyle = isDark ? '#27272a' : '#e2e8f0';
    ctx.stroke();

    ctx.font = '600 11px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = isDark ? '#71717a' : '#64748b';
    ctx.fillText('FROM:', cardX + 46, envY + 28);
    ctx.fillText('TO:', cardX + 46, envY + 52);
    if (timestamp) ctx.fillText('DATE:', cardX + 46, envY + 74);

    ctx.font = '500 13px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = isDark ? '#e4e4e7' : '#1e293b';
    ctx.fillText(from, cardX + 105, envY + 28);
    ctx.fillStyle = isDark ? '#d4d4d8' : '#334155';
    ctx.fillText(toDisplay, cardX + 105, envY + 52);
    if (timestamp) {
      ctx.font = '12px ui-monospace, SFMono-Regular, monospace';
      ctx.fillStyle = isDark ? '#a1a1aa' : '#64748b';
      ctx.fillText(timestamp, cardX + 105, envY + 74);
    }

    // Excerpt Box Label
    ctx.font = '600 11px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = isDark ? '#71717a' : '#64748b';
    ctx.fillText(`KEY ADMITTED EMAIL EXCERPT (PAGE ${page})`, cardX + 28, envY + 116);

    // Excerpt Box
    const excY = envY + 128;
    const excH = 195;
    drawRoundedRect(ctx, cardX + 28, excY, cardW - 56, excH, 12);
    ctx.fillStyle = isDark ? '#09090b' : '#f8fafc';
    ctx.fill();
    ctx.strokeStyle = isDark ? '#27272a' : '#e2e8f0';
    ctx.stroke();

    // Colored left border
    ctx.fillStyle = stripeColor;
    ctx.fillRect(cardX + 28, excY, 5, excH);

    // Excerpt Text
    ctx.font = '14.5px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = isDark ? '#e4e4e7' : '#1e293b';
    const lines = wrapCanvasText(ctx, cleanedExcerpt, cardW - 110, 5);
    lines.forEach((line, lIdx) => {
      ctx.fillText(line, cardX + 50, excY + 38 + lIdx * 28);
    });

    // Disclaimer footer
    ctx.font = '11.5px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = isDark ? '#71717a' : '#64748b';
    ctx.fillText(`Extracted from official trial email exhibit (${exhibit}, Page ${page}).`, cardX + 28, cardY + cardH - 18);
  } else {
    // Title
    ctx.font = 'bold 17px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = isDark ? '#f4f4f5' : '#0f172a';
    ctx.fillText(title, cardX + 28, cardY + 86);

    // Subtitle / Author
    ctx.font = '12px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = isDark ? '#a1a1aa' : '#64748b';
    ctx.fillText(`${from}${timestamp ? ` • ${timestamp}` : ''}`, cardX + 28, cardY + 112);

    // Excerpt Box Label
    ctx.font = '600 11px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = isDark ? '#71717a' : '#64748b';
    ctx.fillText(`KEY ADMITTED EVIDENCE EXCERPT (PAGE ${page})`, cardX + 28, cardY + 148);

    // Excerpt Box
    const excY = cardY + 160;
    const excH = 240;
    drawRoundedRect(ctx, cardX + 28, excY, cardW - 56, excH, 12);
    ctx.fillStyle = isDark ? '#09090b' : '#f8fafc';
    ctx.fill();
    ctx.strokeStyle = isDark ? '#27272a' : '#e2e8f0';
    ctx.stroke();

    // Colored left border
    ctx.fillStyle = stripeColor;
    ctx.fillRect(cardX + 28, excY, 5, excH);

    // Excerpt Text
    ctx.font = '15px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = isDark ? '#e4e4e7' : '#1e293b';
    const lines = wrapCanvasText(ctx, `"${cleanedExcerpt}"`, cardW - 110, 6);
    lines.forEach((line, lIdx) => {
      ctx.fillText(line, cardX + 50, excY + 42 + lIdx * 30);
    });

    // Disclaimer footer
    ctx.font = '11.5px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = isDark ? '#71717a' : '#64748b';
    ctx.fillText(`Official trial evidence exhibit (${exhibit}). U.S. v. Holmes trial record.`, cardX + 28, cardY + cardH - 18);
  }

  // 5. Bottom Archive Footer
  ctx.font = '11px ui-monospace, SFMono-Regular, monospace';
  ctx.fillStyle = isDark ? '#71717a' : '#64748b';
  ctx.fillText('THERANOS TRIAL EVIDENCE ARCHIVE • U.S. v. HOLMES', 56, 595);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Canvas toBlob returned null'));
    }, 'image/png');
  });
}

/**
 * Copies the dynamic OpenGraph dossier card image (/api/og?id=<id>) directly
 * to the system clipboard using navigator.clipboard.write and ClipboardItem.
 * Robust against network latency, auth barriers, and browser clipboard edge-cases.
 */
export async function copyCardImage(
  cardId: string,
  cardData?: TimelineCard | SelectedInspectorData,
  theme: 'light' | 'dark' = 'dark'
): Promise<boolean> {
  if (!cardId && !cardData) return false;
  const id = cardId || (cardData as any)?.id || (cardData as any)?.exhibit;

  const fetchBlob = async (): Promise<Blob> => {
    // 1. Try GET /api/og?id=<id>&theme=<theme> with a 3.5s timeout
    if (id) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 3500);
        const res = await fetch(`/api/og?id=${encodeURIComponent(id)}&theme=${encodeURIComponent(theme)}`, {
          credentials: 'same-origin',
          signal: controller.signal,
        });
        clearTimeout(timeoutId);
        if (res.ok) {
          const contentType = res.headers.get('content-type') || '';
          if (contentType.includes('image/png')) {
            const blob = await res.blob();
            return blob.type === 'image/png' ? blob : new Blob([blob], { type: 'image/png' });
          }
        }
      } catch (getErr) {
        console.warn('GET /api/og failed, attempting POST fallback:', getErr);
      }
    }

    // 2. Fallback to POST /api/og with cardData if Neon is unreachable in preview
    if (cardData) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 3500);
        const res = await fetch('/api/og', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ card: cardData, theme }),
          credentials: 'same-origin',
          signal: controller.signal,
        });
        clearTimeout(timeoutId);
        if (res.ok) {
          const contentType = res.headers.get('content-type') || '';
          if (contentType.includes('image/png')) {
            const blob = await res.blob();
            return blob.type === 'image/png' ? blob : new Blob([blob], { type: 'image/png' });
          }
        }
      } catch (postErr) {
        console.warn('POST /api/og fallback failed:', postErr);
      }
    }

    throw new Error(`Failed to fetch card image for ${id}`);
  };

  try {
    let pngBlob: Blob | null = null;
    try {
      pngBlob = await fetchBlob();
    } catch (fetchErr) {
      console.warn('Network fetch for card image failed, falling back to client canvas render:', fetchErr);
      if (typeof document !== 'undefined') {
        pngBlob = await renderCardImageClientSide(cardData || cardId, theme);
      }
    }

    if (!pngBlob) {
      throw new Error(`Failed to generate card image for ${id}`);
    }

    // Direct clipboard write with resolved Blob (prevents hanging promises in ClipboardItem)
    if (
      typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      typeof navigator.clipboard.write === 'function' &&
      typeof ClipboardItem !== 'undefined'
    ) {
      try {
        const item = new ClipboardItem({ 'image/png': pngBlob });
        await Promise.race([
          navigator.clipboard.write([item]),
          new Promise<void>((_, reject) => setTimeout(() => reject(new Error('Clipboard write timeout')), 2500)),
        ]);
        return true;
      } catch (clipErr) {
        console.warn('ClipboardItem write failed, falling back to download:', clipErr);
      }
    }

    // Download fallback if clipboard is unavailable or rejected
    downloadBlobFallback(pngBlob, `${String(id).replace(/[^a-zA-Z0-9_-]/g, '_')}-dossier.png`);
    return true;
  } catch (err) {
    console.error('Failed to copy card image to clipboard:', err);
    return false;
  }
}
