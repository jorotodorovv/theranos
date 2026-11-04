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

/**
 * Copies the dynamic OpenGraph dossier card image (/api/og?id=<id>) directly
 * to the system clipboard using navigator.clipboard.write and ClipboardItem.
 * Supports Safari/WebKit (Promise<Blob>), Chromium/Firefox, and file download fallback.
 */
export async function copyCardImage(
  cardId: string,
  cardData?: TimelineCard | SelectedInspectorData,
  theme: 'light' | 'dark' = 'dark'
): Promise<boolean> {
  if (!cardId && !cardData) return false;
  const id = cardId || (cardData as any)?.id || (cardData as any)?.exhibit;

  const fetchBlob = async (): Promise<Blob> => {
    // 1. Try GET /api/og?id=<id>&theme=<theme> with credentials for auth-protected previews
    if (id) {
      try {
        const res = await fetch(`/api/og?id=${encodeURIComponent(id)}&theme=${encodeURIComponent(theme)}`, {
          credentials: 'same-origin',
        });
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
        const res = await fetch('/api/og', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ card: cardData, theme }),
          credentials: 'same-origin',
        });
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
    const blobPromise = fetchBlob();

    if (
      typeof navigator !== "undefined" &&
      navigator.clipboard &&
      typeof navigator.clipboard.write === "function" &&
      typeof ClipboardItem !== "undefined"
    ) {
      let written = false;
      try {
        // 1. Safari / WebKit (and Chrome 124+): pass Promise<Blob> directly to preserve user gesture
        const item = new ClipboardItem({
          "image/png": blobPromise,
        });
        await navigator.clipboard.write([item]);
        written = true;
        return true;
      } catch {
        // If passing Promise<Blob> failed, await the in-flight blobPromise
      }

      if (!written) {
        try {
          const pngBlob = await blobPromise;
          const item = new ClipboardItem({ "image/png": pngBlob });
          await navigator.clipboard.write([item]);
          return true;
        } catch (innerErr) {
          console.warn("Clipboard write failed, falling back to download:", innerErr);
        }
      }
    }

    // 2. Download fallback if clipboard is unavailable or rejected
    const pngBlob = await blobPromise;
    downloadBlobFallback(pngBlob, `${cardId.replace(/[^a-zA-Z0-9_-]/g, "_")}-dossier.png`);
    return true;
  } catch (err) {
    console.error("Failed to copy card image to clipboard:", err);
    return false;
  }
}
