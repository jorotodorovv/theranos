import type { TimelineCard } from '../types';
import { getEraForYear, type EraInfo } from './eras';

export interface ParsedCardDateTime {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  minutesOfDay: number;
  dateKey: string;
  timestampMs: number;
}

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

/**
 * Extracts calendar year, month, day, and time of day from a card's display_time
 * (with fallback to start_time_utc) so vertical timeline alignment matches the
 * displayed date and chronological timestamp.
 */
export function parseCardDateTime(card: TimelineCard): ParsedCardDateTime {
  const match = card.display_time.match(
    /^([A-Za-z]{3})\s+(\d{1,2}),\s+(\d{4})\s*•\s*(\d{1,2}):(\d{2})\s*(AM|PM)/i
  );

  const utcDate = new Date(card.start_time_utc);
  const second = Number.isNaN(utcDate.getUTCSeconds()) ? 0 : utcDate.getUTCSeconds();

  if (match) {
    const month = MONTH_MAP[match[1].toLowerCase()] ?? 1;
    const day = parseInt(match[2], 10);
    const year = parseInt(match[3], 10);
    let hour = parseInt(match[4], 10);
    const minute = parseInt(match[5], 10);
    const meridiem = match[6].toUpperCase();

    if (meridiem === 'PM' && hour < 12) hour += 12;
    if (meridiem === 'AM' && hour === 12) hour = 0;

    const dateKey = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const timestampMs = Date.UTC(year, month - 1, day, hour, minute, second);

    return {
      year,
      month,
      day,
      hour,
      minute,
      second,
      minutesOfDay: hour * 60 + minute,
      dateKey,
      timestampMs,
    };
  }

  const year = utcDate.getUTCFullYear();
  const month = utcDate.getUTCMonth() + 1;
  const day = utcDate.getUTCDate();
  const hour = utcDate.getUTCHours();
  const minute = utcDate.getUTCMinutes();
  const dateKey = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    minutesOfDay: hour * 60 + minute,
    dateKey,
    timestampMs: utcDate.getTime(),
  };
}

const parsedDateTimeCache = new WeakMap<TimelineCard, ParsedCardDateTime>();

function parseCardDateTimeCached(card: TimelineCard): ParsedCardDateTime {
  let cached = parsedDateTimeCache.get(card);
  if (!cached) {
    cached = parseCardDateTime(card);
    parsedDateTimeCache.set(card, cached);
  }
  return cached;
}

export function estimateCardHeight(card: TimelineCard): number {
  let height = 108; // Card vertical padding + header + footer
  if (card.featured) height += 42;
  height += (card.title?.length ?? 0) > 48 ? 40 : 22;

  if ((card.topics && card.topics.length > 0) || (card.tags && card.tags.length > 0)) {
    height += 26;
  }

  if (card.channel === 'audio') {
    height += 76;
    const quoteText = card.anchor_quote || card.transcript;
    if (quoteText) {
      height += Math.min(4, Math.max(1, Math.ceil(quoteText.length / 55))) * 19 + 14;
    }
  } else if (card.channel === 'imessage' && card.messages && card.messages.length > 0) {
    height += card.messages.length > 1 ? 195 : 120;
    if (card.message_count > 2 || card.messages.length > 2) {
      height += 26;
    }
  } else if (card.anchor_quote) {
    height += Math.min(4, Math.max(1, Math.ceil(card.anchor_quote.length / 55))) * 19 + 14;
  }

  if (card.image) {
    // 16:9 aspect-video thumbnail box + bottom margin
    height += 260;
  }

  if (card.attachment) {
    height += 74;
  }

  return height;
}

export interface EraMarkerLayout {
  year: number;
  era: EraInfo;
  y: number;
}

export interface TimelineLayoutResult {
  sortedCards: TimelineCard[];
  positions: Record<string, number>;
  parsedById: Record<string, ParsedCardDateTime>;
  totalHeight: number;
  eraMarkers: EraMarkerLayout[];
}

export interface PreparedTimelineSort {
  sortedCards: TimelineCard[];
  parsedById: Record<string, ParsedCardDateTime>;
}

export interface DesktopTrackLayoutResult {
  positions: Record<string, number>;
  totalHeight: number;
  eraMarkers: EraMarkerLayout[];
}

export interface MobileStackItem {
  card: TimelineCard;
  y: number;
  height: number;
  era: EraInfo | null;
  isNewYear: boolean;
}

export const SAME_COLUMN_GAP = 16; // Matches Tailwind space-y-4 (1rem)
const MOBILE_ERA_MARKER_STEP = 44; // Sticky banner height + vertical gap

/**
 * Parses and chronologically sorts cards independently of card pixel heights so
 * ResizeObserver height updates never re-parse dates or re-sort the full array.
 */
export function prepareTimelineSort(cards: TimelineCard[]): PreparedTimelineSort {
  if (cards.length === 0) {
    return { sortedCards: [], parsedById: {} };
  }

  const parsedById: Record<string, ParsedCardDateTime> = {};
  for (let i = 0; i < cards.length; i++) {
    const card = cards[i];
    parsedById[card.id] = parseCardDateTimeCached(card);
  }

  const sortedCards = [...cards].sort((a, b) => {
    const pa = parsedById[a.id];
    const pb = parsedById[b.id];
    if (pa.timestampMs !== pb.timestampMs) {
      return pa.timestampMs - pb.timestampMs;
    }
    if (a.start_time_utc !== b.start_time_utc) {
      return a.start_time_utc < b.start_time_utc ? -1 : 1;
    }
    if (a.id !== b.id) {
      return a.id < b.id ? -1 : 1;
    }
    return 0;
  });

  return { sortedCards, parsedById };
}

/**
 * Computes desktop 3-column positions from pre-sorted cards and known card heights.
 */
export function layoutSortedTimeline(
  sortedCards: TimelineCard[],
  parsedById: Record<string, ParsedCardDateTime>,
  cardHeights: Record<string, number>
): DesktopTrackLayoutResult {
  if (sortedCards.length === 0) {
    return {
      positions: {},
      totalHeight: 0,
      eraMarkers: [],
    };
  }

  const eraMarkers: EraMarkerLayout[] = [];
  const seenEraYears = new Set<number>();

  const positions: Record<string, number> = {};
  const colBottom: Record<TimelineCard['track'], number> = {
    public_representation: 0,
    regulatory: 0,
    private_reality: 0,
  };

  let overallMaxBottom = 0;
  let maxBottomBeforeCurrentDate = 0;
  let currentDateGap = 0;
  let prevParsed: ParsedCardDateTime | null = null;
  let prevY = 0;
  let prevTrack: TimelineCard['track'] | null = null;
  let prevStartUtc = '';

  for (let i = 0; i < sortedCards.length; i++) {
    const card = sortedCards[i];
    const parsed = parsedById[card.id];
    const height = cardHeights[card.id] ?? estimateCardHeight(card);

    let y = 0;

    if (i === 0 || !prevParsed) {
      // First card: place the initial era marker with generous breathing room
      const initialEra = getEraForYear(parsed.year);
      seenEraYears.add(initialEra.year);
      const eraY = 16;
      eraMarkers.push({
        year: initialEra.year,
        era: initialEra,
        y: eraY,
      });

      const initialCardTop = 76;
      y = initialCardTop;
      colBottom.public_representation = initialCardTop;
      colBottom.regulatory = initialCardTop;
      colBottom.private_reality = initialCardTop;
    } else if (parsed.dateKey === prevParsed.dateKey) {
      // Same calendar day, month, and year
      if (card.track === prevTrack) {
        y = colBottom[card.track];
      } else {
        const deltaMinutes = Math.max(0, parsed.minutesOfDay - prevParsed.minutesOfDay);
        const timeOffset =
          deltaMinutes === 0 && card.start_time_utc === prevStartUtc
            ? 0
            : Math.round(20 + Math.min(1, deltaMinutes / 720) * 68);
        const minFromPrevDate =
          maxBottomBeforeCurrentDate > 0 ? maxBottomBeforeCurrentDate + currentDateGap : 76;
        y = Math.max(colBottom[card.track], minFromPrevDate, prevY + timeOffset);
      }
    } else {
      // New date, month, or year: advance below all cards from earlier dates
      maxBottomBeforeCurrentDate = overallMaxBottom;
      const cardEra = getEraForYear(parsed.year);
      const prevEra = getEraForYear(prevParsed.year);

      if (cardEra.year !== prevEra.year) {
        const eraY = maxBottomBeforeCurrentDate + 36;
        if (!seenEraYears.has(cardEra.year)) {
          seenEraYears.add(cardEra.year);
          eraMarkers.push({
            year: cardEra.year,
            era: cardEra,
            y: eraY,
          });
          currentDateGap = 96; // Generous spacing for era marker banner and margins
        } else {
          currentDateGap = 24;
        }
      } else if (parsed.month !== prevParsed.month) {
        currentDateGap = 24;
      } else {
        currentDateGap = 16;
      }
      y = Math.max(colBottom[card.track], maxBottomBeforeCurrentDate + currentDateGap);
    }

    positions[card.id] = y;
    colBottom[card.track] = y + height + SAME_COLUMN_GAP;
    overallMaxBottom = Math.max(overallMaxBottom, y + height);

    prevParsed = parsed;
    prevY = y;
    prevTrack = card.track;
    prevStartUtc = card.start_time_utc;
  }

  return {
    positions,
    totalHeight: overallMaxBottom + 40,
    eraMarkers,
  };
}

/**
 * Computes single-column cumulative vertical positions for mobile/tablet buffering.
 */
export function calculateMobileStackLayout(
  sortedCards: TimelineCard[],
  parsedById: Record<string, ParsedCardDateTime>,
  cardHeights: Record<string, number>
): MobileStackItem[] {
  if (sortedCards.length === 0) return [];

  const items: MobileStackItem[] = new Array(sortedCards.length);
  let y = 0;
  let prevEraYear: number | null = null;

  for (let i = 0; i < sortedCards.length; i++) {
    const card = sortedCards[i];
    const parsed = parsedById[card.id];
    const era = parsed ? getEraForYear(parsed.year) : null;
    const isNewYear = Boolean(era && (prevEraYear === null || era.year !== prevEraYear));
    if (era) prevEraYear = era.year;

    if (isNewYear) {
      y += MOBILE_ERA_MARKER_STEP;
    }

    const height = cardHeights[card.id] ?? estimateCardHeight(card);
    items[i] = { card, y, height, era, isNewYear };
    y += height + SAME_COLUMN_GAP;
  }

  return items;
}

/**
 * Calculates vertical y positions for all cards across the 3 timeline columns
 * based on time, date, month, and year so cards are chronologically aligned
 * across columns without overlapping within any column.
 */
export function calculateTimelineLayout(
  cards: TimelineCard[],
  cardHeights: Record<string, number>
): TimelineLayoutResult {
  if (cards.length === 0) {
    return {
      sortedCards: [],
      positions: {},
      parsedById: {},
      totalHeight: 0,
      eraMarkers: [],
    };
  }

  const { sortedCards, parsedById } = prepareTimelineSort(cards);
  const { positions, totalHeight, eraMarkers } = layoutSortedTimeline(
    sortedCards,
    parsedById,
    cardHeights
  );

  return {
    sortedCards,
    positions,
    parsedById,
    totalHeight,
    eraMarkers,
  };
}
