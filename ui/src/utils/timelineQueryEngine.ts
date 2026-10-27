import type {
  RawEvidenceItem,
  TimelineCard,
  DeckFilterOptions,
  ActorAccountSummary,
} from '../types';
import { getActorProfile } from './actorProfiles';
import {
  cleanActorName,
  cleanRecipientList,
  cleanEvidenceTitle,
  cleanEvidenceQuote,
} from './formatters';

export const PRIORITY_KEYWORDS = [
  'disaster', 'fucking', 'fuck', 'dilut', 'siemens', 'advia', 'normandy',
  'fake', 'faking', 'pray', 'prayer', 'destroy', 'delete', 'whistleblower',
  'inaccurate', 'fail', 'qc', 'void', '409a', 'valuation', 'fda', 'cms', 'clia',
  'deficienc', 'subpoena', 'carreyrou', 'wsj', 'cv', 'replicate',
];

export interface TimelineQueryParams extends DeckFilterOptions {
  offset?: number;
  cursor?: number | string | null;
  limit?: number;
  includeMetadata?: boolean;
}

export interface TimelineApiResponse {
  cards: TimelineCard[];
  items: TimelineCard[];
  nextCursor: number | null;
  hasMore: boolean;
  totalCards: number;
  totalRecords: number;
  offset: number;
  limit: number;
  yearDensity: Record<number, number>;
  monthDensity: Record<string, number>;
  totalMonthDensity: Record<string, number>;
  trackMonthDensity: Record<string, Record<string, number>>;
  actorsList: string[];
  actorProfiles: ActorAccountSummary[];
  metadata?: {
    totalCards: number;
    totalRecords: number;
    yearDensity: Record<number, number>;
    monthDensity: Record<string, number>;
    actorProfiles: ActorAccountSummary[];
  };
}

export function normalizeRawItem(item: RawEvidenceItem): RawEvidenceItem {
  const from = cleanActorName(item.actors?.from || '');
  const to = cleanRecipientList(item.actors?.to || []);
  const title = cleanEvidenceTitle(item.title || '', item.channel, item.provenance?.exhibit || '');
  const quote = cleanEvidenceQuote(item.quote, item.channel);

  let timestamp_utc = item.timestamp_utc || '';
  let display_time = item.display_time || '';
  if (
    item.provenance?.exhibit?.includes('5387') &&
    timestamp_utc.startsWith('2018-05-27')
  ) {
    timestamp_utc = timestamp_utc.replace(/^2018-/, '2015-');
    display_time = display_time.replace(/\b2018\b/, '2015');
  }

  return {
    ...item,
    timestamp_utc,
    display_time,
    actors: {
      ...item.actors,
      from,
      to: to.length > 0 ? to : (item.actors?.to || []).map(cleanActorName),
    },
    title,
    quote,
    tags: item.tags || [],
  };
}

export function matchesNonDateFilters(
  item: RawEvidenceItem,
  options: {
    selectedTrack: string;
    selectedTag: string | null;
    activeActors: Set<string>;
    query: string;
  }
): boolean {
  const { selectedTrack, selectedTag, activeActors, query } = options;

  if (selectedTrack !== 'all' && item.track !== selectedTrack) return false;
  if (selectedTag && !(item.tags || []).includes(selectedTag)) return false;

  if (activeActors.size > 0) {
    const fromLower = (item.actors?.from || '').toLowerCase();
    const matchFrom = fromLower ? activeActors.has(fromLower) : false;
    const toList = item.actors?.to || [];
    const matchTo = toList.some((t) => activeActors.has((t || '').toLowerCase()));
    if (!matchFrom && !matchTo) return false;
  }

  if (query) {
    const fromLower = (item.actors?.from || '').toLowerCase();
    const toList = item.actors?.to || [];
    const matchText =
      (item.quote && item.quote.toLowerCase().includes(query)) ||
      (item.title && item.title.toLowerCase().includes(query)) ||
      (fromLower && fromLower.includes(query)) ||
      toList.some((t) => (t || '').toLowerCase().includes(query)) ||
      (item.provenance?.exhibit && item.provenance.exhibit.toLowerCase().includes(query)) ||
      (item.provenance?.bates && item.provenance.bates.toLowerCase().includes(query)) ||
      (item.provenance?.filename && item.provenance.filename.toLowerCase().includes(query)) ||
      (item.attachment?.filename && item.attachment.filename.toLowerCase().includes(query)) ||
      (item.transcript && item.transcript.toLowerCase().includes(query)) ||
      (item.topics && item.topics.some((tp) => (tp || '').toLowerCase().includes(query))) ||
      (item.tags && item.tags.some((tg) => (tg || '').toLowerCase().includes(query)));
    if (!matchText) return false;
  }

  return true;
}

export function deduplicateSessionItems(items: RawEvidenceItem[]): RawEvidenceItem[] {
  const byKey = new Map<string, RawEvidenceItem>();

  for (const item of items) {
    const key = `${item.timestamp_utc}|${item.actors?.from || ''}`;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, item);
    } else {
      const existingLen = (existing.quote || '').length;
      const candidateLen = (item.quote || '').length;
      if (candidateLen > existingLen) {
        byKey.set(key, item);
      }
    }
  }

  return Array.from(byKey.values());
}

export function formatSessionDisplayTime(first: RawEvidenceItem, last: RawEvidenceItem): string {
  if (first.display_time === last.display_time) {
    return first.display_time;
  }
  const firstParts = first.display_time.split(/[•\u2022]/).map((s) => s.trim());
  const lastParts = last.display_time.split(/[•\u2022]/).map((s) => s.trim());
  const firstDate = firstParts[0] || '';
  const lastDate = lastParts[0] || '';
  const lastTime = lastParts[1] || last.display_time;

  if (firstDate && lastDate && firstDate !== lastDate) {
    const lastDateShort = lastDate.replace(/,\s*\d{4}$/, '');
    return `${first.display_time} \u2013 ${lastDateShort}, ${lastTime}`;
  }

  return `${first.display_time} \u2013 ${lastTime}`;
}

export function groupTimelineEvents(
  rawItems: RawEvidenceItem[],
  options: DeckFilterOptions = {}
): TimelineCard[] {
  const {
    searchQuery = '',
    selectedYear = null,
    selectedDateRange = null,
    selectedActor = null,
    selectedActors = [],
    selectedTrack = 'all',
    selectedTag = null,
    inactivityThresholdHours = 4,
  } = options;

  const thresholdMs = inactivityThresholdHours * 60 * 60 * 1000;

  const activeActors = new Set<string>();
  if (selectedActors && selectedActors.length > 0) {
    selectedActors.forEach((a) => activeActors.add(cleanActorName(a).toLowerCase()));
  } else if (selectedActor) {
    activeActors.add(cleanActorName(selectedActor).toLowerCase());
  }

  const query = searchQuery.trim().toLowerCase();
  const normalizedItems = rawItems.map(normalizeRawItem);

  const filtered = normalizedItems.filter((item) => {
    if (selectedDateRange) {
      const [startMonth, endMonth] = selectedDateRange;
      const itemMonth = item.timestamp_utc.slice(0, 7);
      if (itemMonth < startMonth || itemMonth > endMonth) return false;
    } else if (selectedYear) {
      if (!item.timestamp_utc.startsWith(String(selectedYear))) return false;
    }

    return matchesNonDateFilters(item, {
      selectedTrack,
      selectedTag,
      activeActors,
      query,
    });
  });

  const cards: TimelineCard[] = [];
  const activeSessions = new Map<string, RawEvidenceItem[]>();
  const usedIds = new Map<string, number>();

  const makeUniqueId = (baseId: string): string => {
    const count = usedIds.get(baseId) || 0;
    usedIds.set(baseId, count + 1);
    return count === 0 ? baseId : `${baseId}_${count + 1}`;
  };

  const flushSession = (key: string) => {
    const rawSessionItems = activeSessions.get(key);
    if (!rawSessionItems || rawSessionItems.length === 0) return;

    const sessionItems = deduplicateSessionItems(rawSessionItems);
    const first = sessionItems[0];
    const last = sessionItems[sessionItems.length - 1];

    let anchorItem = sessionItems.find(
      (it) =>
        it.quote &&
        PRIORITY_KEYWORDS.some((kw) => it.quote!.toLowerCase().includes(kw))
    );
    if (!anchorItem) {
      anchorItem = sessionItems.reduce((prev, curr) =>
        (curr.quote?.length || 0) > (prev.quote?.length || 0) ? curr : prev
      );
    }

    const participants = Array.from(
      new Set(sessionItems.flatMap((it) => [it.actors.from, ...it.actors.to]))
    );
    const toActors = Array.from(
      new Set(sessionItems.flatMap((it) => it.actors.to))
    );
    const allTags = Array.from(new Set(sessionItems.flatMap((it) => it.tags)));

    const baseId = `session_${first.timestamp_utc}_${first.provenance.exhibit}_p${first.provenance.page}`;

    cards.push({
      id: makeUniqueId(baseId),
      track: first.track,
      channel: first.channel,
      is_session: sessionItems.length > 1,
      start_time_utc: first.timestamp_utc,
      end_time_utc: last.timestamp_utc,
      display_time:
        sessionItems.length > 1
          ? formatSessionDisplayTime(first, last)
          : first.display_time,
      title:
        sessionItems.length > 1
          ? participants.length >= 2
            ? `${participants[0]} & ${participants[1]}: Text Exchange`
            : `${participants[0] || first.actors.from}: Text Messages`
          : first.title,
      anchor_quote: anchorItem.quote,
      anchor_actor: anchorItem.actors.from,
      to_actors: toActors,
      participants,
      message_count: sessionItems.length,
      provenance: first.provenance,
      bates: first.provenance.bates,
      filename: first.provenance.filename,
      tags: allTags,
      image: first.image,
      attachment: first.attachment,
      messages: sessionItems.map((it) => ({
        from: it.actors.from,
        to: it.actors.to,
        timestamp_utc: it.timestamp_utc,
        display_time: it.display_time,
        text: it.quote || it.title,
        page: it.provenance.page,
        exhibit: it.provenance.exhibit,
      })),
    });

    activeSessions.delete(key);
  };

  for (const item of filtered) {
    if (item.channel === 'imessage') {
      const actorsKey = Array.from(new Set([item.actors.from, ...item.actors.to]))
        .sort()
        .join('::');
      const sessionList = activeSessions.get(actorsKey);

      if (!sessionList) {
        activeSessions.set(actorsKey, [item]);
      } else {
        const lastItem = sessionList[sessionList.length - 1];
        const lastTime = new Date(lastItem.timestamp_utc).getTime();
        const currTime = new Date(item.timestamp_utc).getTime();

        if (currTime - lastTime <= thresholdMs) {
          sessionList.push(item);
        } else {
          flushSession(actorsKey);
          activeSessions.set(actorsKey, [item]);
        }
      }
    } else {
      const participants = Array.from(
        new Set([item.actors.from, ...item.actors.to])
      );
      const baseId = `doc_${item.timestamp_utc}_${item.provenance.exhibit}_p${item.provenance.page}`;

      cards.push({
        id: makeUniqueId(baseId),
        track: item.track,
        channel: item.channel,
        is_session: false,
        start_time_utc: item.timestamp_utc,
        end_time_utc: item.timestamp_utc,
        display_time: item.display_time,
        title: item.title,
        anchor_quote: item.quote,
        anchor_actor: item.actors.from,
        to_actors: item.actors.to,
        participants,
        message_count: 1,
        provenance: item.provenance,
        bates: item.provenance.bates,
        filename: item.provenance.filename,
        tags: item.tags,
        audio_file: item.audio_file || item.provenance.audio_file,
        audio_url: item.audio_url || item.provenance.audio_url,
        audio_duration: item.audio_duration,
        transcript: item.transcript,
        topics: item.topics,
        image: item.image,
        attachment: item.attachment,
        body: item.body,
        subject: item.subject,
        attachments: item.attachments,
        messages: [
          {
            from: item.actors.from,
            to: item.actors.to,
            timestamp_utc: item.timestamp_utc,
            display_time: item.display_time,
            text: item.quote || item.title,
            page: item.provenance.page,
            exhibit: item.provenance.exhibit,
          },
        ],
      });
    }
  }

  for (const key of activeSessions.keys()) {
    flushSession(key);
  }

  cards.sort((a, b) => a.start_time_utc.localeCompare(b.start_time_utc));
  return cards;
}

/**
 * Strips null and undefined fields from a TimelineCard to ensure
 * lightweight payloads over the wire and fast transfer times.
 */
export function toLightweightCard(card: TimelineCard): TimelineCard {
  const result: any = {
    id: card.id,
    track: card.track,
    channel: card.channel,
    is_session: card.is_session,
    start_time_utc: card.start_time_utc,
    end_time_utc: card.end_time_utc,
    display_time: card.display_time,
    title: card.title,
    anchor_quote: card.anchor_quote,
    anchor_actor: card.anchor_actor,
    participants: card.participants,
    message_count: card.message_count,
    provenance: {
      exhibit: card.provenance.exhibit,
      page: card.provenance.page,
    },
    tags: card.tags,
  };

  if (card.provenance.filename) result.provenance.filename = card.provenance.filename;
  if (card.provenance.bates) result.provenance.bates = card.provenance.bates;
  if (card.provenance.audio_file) result.provenance.audio_file = card.provenance.audio_file;
  if (card.provenance.audio_url) result.provenance.audio_url = card.provenance.audio_url;

  if (card.to_actors && card.to_actors.length > 0) result.to_actors = card.to_actors;
  if (card.bates) result.bates = card.bates;
  if (card.filename) result.filename = card.filename;
  if (card.messages && card.messages.length > 0) result.messages = card.messages;
  if (card.audio_file) result.audio_file = card.audio_file;
  if (card.audio_url) result.audio_url = card.audio_url;
  if (card.audio_duration) result.audio_duration = card.audio_duration;
  if (card.transcript) result.transcript = card.transcript;
  if (card.topics && card.topics.length > 0) result.topics = card.topics;
  if (card.image) result.image = card.image;
  if (card.attachment) result.attachment = card.attachment;
  if (card.body) result.body = card.body;
  if (card.subject) result.subject = card.subject;
  if (card.attachments && card.attachments.length > 0) result.attachments = card.attachments;

  return result as TimelineCard;
}

export function computeDensities(
  rawItems: RawEvidenceItem[],
  options: DeckFilterOptions = {}
) {
  const normalizedItems = rawItems.map(normalizeRawItem);
  const yearDensity: Record<number, number> = {
    2008: 0, 2009: 0, 2010: 0, 2011: 0, 2012: 0, 2013: 0, 2014: 0, 2015: 0, 2016: 0,
  };
  const totalMonthDensity: Record<string, number> = {};
  const trackMonthDensity: Record<string, Record<string, number>> = {};
  const monthDensity: Record<string, number> = {};

  for (let yr = 2008; yr <= 2016; yr++) {
    for (let m = 1; m <= 12; m++) {
      const key = `${yr}-${String(m).padStart(2, '0')}`;
      totalMonthDensity[key] = 0;
      monthDensity[key] = 0;
      trackMonthDensity[key] = {
        private_reality: 0,
        public_representation: 0,
        regulatory: 0,
      };
    }
  }

  const activeActors = new Set<string>();
  if (options.selectedActors && options.selectedActors.length > 0) {
    options.selectedActors.forEach((a) =>
      activeActors.add(cleanActorName(a).toLowerCase())
    );
  } else if (options.selectedActor) {
    activeActors.add(cleanActorName(options.selectedActor).toLowerCase());
  }
  const query = (options.searchQuery || '').trim().toLowerCase();
  const selectedTrack = options.selectedTrack || 'all';
  const selectedTag = options.selectedTag || null;

  const actorMap = new Map<string, ActorAccountSummary>();
  const ensureActor = (rawName: string): ActorAccountSummary => {
    const name = cleanActorName(rawName);
    let entry = actorMap.get(name);
    if (!entry) {
      const meta = getActorProfile(name);
      entry = {
        name,
        totalCount: 0,
        sentCount: 0,
        receivedCount: 0,
        hasPhoto: Boolean(meta.photo),
        importance: meta.importance,
        tracks: {
          public_representation: 0,
          regulatory: 0,
          private_reality: 0,
        },
      };
      actorMap.set(name, entry);
    }
    return entry;
  };

  for (const item of normalizedItems) {
    const yr = parseInt(item.timestamp_utc.slice(0, 4), 10);
    if (yearDensity[yr] !== undefined) {
      yearDensity[yr]++;
    }

    const monthKey = item.timestamp_utc.slice(0, 7);
    if (totalMonthDensity[monthKey] !== undefined) {
      totalMonthDensity[monthKey]++;
    }
    if (
      trackMonthDensity[monthKey] &&
      trackMonthDensity[monthKey][item.track] !== undefined
    ) {
      trackMonthDensity[monthKey][item.track]++;
    }

    if (
      matchesNonDateFilters(item, {
        selectedTrack,
        selectedTag,
        activeActors,
        query,
      })
    ) {
      if (monthDensity[monthKey] !== undefined) {
        monthDensity[monthKey]++;
      }
    }

    const sender = ensureActor(item.actors.from);
    sender.sentCount++;

    for (const to of item.actors.to) {
      if (to !== item.actors.from) {
        ensureActor(to).receivedCount++;
      }
    }

    const uniqueParticipants = new Set<string>([
      cleanActorName(item.actors.from),
      ...item.actors.to.map(cleanActorName),
    ]);
    for (const actor of uniqueParticipants) {
      const entry = ensureActor(actor);
      entry.totalCount++;
      entry.tracks[item.track] = (entry.tracks[item.track] || 0) + 1;
    }
  }

  const actorProfiles = Array.from(actorMap.values())
    .filter(
      (a) =>
        a.totalCount >= 2 ||
        a.hasPhoto ||
        (a.importance !== undefined && a.importance <= 25)
    )
    .sort((a, b) => {
      const aPhoto = a.hasPhoto ? 1 : 0;
      const bPhoto = b.hasPhoto ? 1 : 0;
      if (aPhoto !== bPhoto) return bPhoto - aPhoto;

      const aImp = a.importance || 99;
      const bImp = b.importance || 99;
      if (aImp !== bImp) return aImp - bImp;

      return b.totalCount - a.totalCount;
    });

  const actorsList = actorProfiles.map((a) => a.name);

  return {
    yearDensity,
    monthDensity,
    totalMonthDensity,
    trackMonthDensity,
    actorProfiles,
    actorsList,
  };
}

export function parseTimelineQueryParams(
  query: URLSearchParams | Record<string, any>
): TimelineQueryParams {
  const getParam = (key: string): string | null => {
    if (query instanceof URLSearchParams) {
      return query.get(key);
    }
    const val = query[key];
    return val !== undefined && val !== null ? String(val) : null;
  };

  const getAllParams = (key: string): string[] => {
    if (query instanceof URLSearchParams) {
      return query.getAll(key);
    }
    const val = query[key];
    if (Array.isArray(val)) return val.map(String);
    if (val !== undefined && val !== null) return [String(val)];
    return [];
  };

  const offsetStr = getParam('cursor') ?? getParam('offset');
  const offset = offsetStr !== null ? parseInt(offsetStr, 10) : 0;

  const limitStr = getParam('limit');
  let limit = 30;
  if (limitStr !== null) {
    const parsedVal = parseInt(limitStr, 10);
    if (!isNaN(parsedVal)) {
      if (parsedVal <= 0) {
        limit = 30;
      } else {
        limit = Math.min(Math.max(parsedVal, 1), 100);
      }
    }
  }

  const searchQuery = (getParam('search') ?? getParam('q') ?? getParam('searchQuery') ?? '').trim();

  const yearStr = getParam('year') ?? getParam('selectedYear');
  const selectedYear = yearStr ? parseInt(yearStr, 10) : null;

  const startMonth = getParam('startMonth') ?? getParam('startDate');
  const endMonth = getParam('endMonth') ?? getParam('endDate');
  const selectedDateRange: [string, string] | null =
    startMonth && endMonth ? [startMonth, endMonth] : null;

  const trackParam = (getParam('track') ?? getParam('selectedTrack') ?? 'all') as any;
  const selectedTrack = ['all', 'private_reality', 'public_representation', 'regulatory'].includes(trackParam)
    ? trackParam
    : 'all';

  const selectedTag = getParam('tag') ?? getParam('selectedTag') ?? null;

  // Actor filtering (single or multiple)
  const singleActor = getParam('actor') ?? getParam('selectedActor');
  const multiActorsParam = getParam('actors') ?? getParam('selectedActors');
  const allActorParams = getAllParams('actor');

  let selectedActors: string[] = [];
  if (allActorParams.length > 1) {
    selectedActors = allActorParams;
  } else if (multiActorsParam) {
    selectedActors = multiActorsParam.split(',').map((s) => s.trim()).filter(Boolean);
  } else if (singleActor) {
    selectedActors = [singleActor];
  }

  const includeMetadataParam = getParam('includeMetadata');
  const includeMetadata = includeMetadataParam !== null ? includeMetadataParam === 'true' : offset === 0;

  return {
    offset: isNaN(offset) || offset < 0 ? 0 : offset,
    limit,
    searchQuery,
    selectedYear: selectedYear && !isNaN(selectedYear) ? selectedYear : null,
    selectedDateRange,
    selectedTrack,
    selectedTag,
    selectedActor: selectedActors[0] || null,
    selectedActors,
    includeMetadata,
  };
}

export function queryTimeline(
  rawItems: RawEvidenceItem[],
  params: TimelineQueryParams = {}
): TimelineApiResponse {
  const {
    offset = 0,
    limit = 30,
    includeMetadata = true,
  } = params;

  const allFilteredCards = groupTimelineEvents(rawItems, params);
  const totalCards = allFilteredCards.length;

  const paginatedCards = allFilteredCards
    .slice(offset, offset + limit)
    .map(toLightweightCard);

  const nextCursor = offset + limit < totalCards ? offset + limit : null;
  const hasMore = nextCursor !== null;

  const densities = computeDensities(rawItems, params);

  return {
    cards: paginatedCards,
    items: paginatedCards,
    nextCursor,
    hasMore,
    totalCards,
    totalRecords: rawItems.length,
    offset,
    limit,
    yearDensity: densities.yearDensity,
    monthDensity: densities.monthDensity,
    totalMonthDensity: densities.totalMonthDensity,
    trackMonthDensity: densities.trackMonthDensity,
    actorsList: densities.actorsList,
    actorProfiles: densities.actorProfiles,
    metadata: {
      totalCards,
      totalRecords: rawItems.length,
      yearDensity: densities.yearDensity,
      monthDensity: densities.monthDensity,
      actorProfiles: densities.actorProfiles,
    },
  };
}
