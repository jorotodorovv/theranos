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

export function estimateCardHeight(card: TimelineCard): number {
  return estimateBaseCardHeight(card) + (card.featured ? 110 : 0);
}

function estimateBaseCardHeight(card: TimelineCard): number {
  if (card.channel === 'audio') {
    return 310;
  }
  if (card.channel === 'imessage') {
    return card.messages.length > 1 ? 290 : 230;
  }
  if (card.anchor_quote) {
    return 210;
  }
  return 160;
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

export const SAME_COLUMN_GAP = 16; // Matches Tailwind space-y-4 (1rem)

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

  const parsedById: Record<string, ParsedCardDateTime> = {};
  for (const card of cards) {
    parsedById[card.id] = parseCardDateTime(card);
  }

  const sortedCards = [...cards].sort((a, b) => {
    const pa = parsedById[a.id];
    const pb = parsedById[b.id];
    if (pa.timestampMs !== pb.timestampMs) {
      return pa.timestampMs - pb.timestampMs;
    }
    const utcCmp = a.start_time_utc.localeCompare(b.start_time_utc);
    if (utcCmp !== 0) return utcCmp;
    return a.id.localeCompare(b.id);
  });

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
    sortedCards,
    positions,
    parsedById,
    totalHeight: overallMaxBottom + 40,
    eraMarkers,
  };
}
