import { useState, useEffect, useMemo } from 'react';
import type {
  RawEvidenceItem,
  TimelineCard,
  DeckFilterOptions,
  ActorAccountSummary,
  ExhibitTypeId,
} from '../types';
import { getActorProfile } from '../components/ActorAvatar';
import {
  cleanActorName,
  cleanRecipientList,
  cleanEvidenceTitle,
  cleanEvidenceQuote,
} from '../utils/formatters';
import {
  getExhibitType,
  getAllExhibitTypesForItem,
  matchesExhibitTypes,
} from '../utils/exhibitTypes';

const PRIORITY_KEYWORDS = [
  'disaster', 'fucking', 'fuck', 'dilut', 'siemens', 'advia', 'normandy',
  'fake', 'faking', 'pray', 'prayer', 'destroy', 'delete', 'whistleblower',
  'inaccurate', 'fail', 'qc', 'void', '409a', 'valuation', 'fda', 'cms', 'clia',
  'deficienc', 'subpoena', 'carreyrou', 'wsj', 'cv', 'replicate',
];

function normalizeRawItem(item: RawEvidenceItem): RawEvidenceItem {
  const from = cleanActorName(item.actors.from);
  const to = cleanRecipientList(item.actors.to);
  const title = cleanEvidenceTitle(item.title, item.channel, item.provenance.exhibit);
  const quote = cleanEvidenceQuote(item.quote, item.channel);

  // Fix known OCR year typo in Trial Exh. 5387F (2018-05-27 -> 2015-05-27)
  let timestamp_utc = item.timestamp_utc;
  let display_time = item.display_time;
  if (
    item.provenance.exhibit.includes('5387') &&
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
      to: to.length > 0 ? to : item.actors.to.map(cleanActorName),
    },
    title,
    quote,
  };
}

function matchesNonDateFilters(
  item: RawEvidenceItem,
  options: {
    selectedTrack: string;
    selectedTag: string | null;
    activeActors: Set<string>;
    query: string;
    selectedExhibitTypes?: ExhibitTypeId[];
  }
): boolean {
  const { selectedTrack, selectedTag, activeActors, query, selectedExhibitTypes } = options;

  if (selectedTrack !== 'all' && item.track !== selectedTrack) return false;
  if (selectedTag && !item.tags.includes(selectedTag)) return false;

  if (selectedExhibitTypes && selectedExhibitTypes.length > 0) {
    if (!matchesExhibitTypes(item, selectedExhibitTypes)) {
      return false;
    }
  }

  if (activeActors.size > 0) {
    const fromLower = item.actors.from.toLowerCase();
    const matchFrom = activeActors.has(fromLower);
    const matchTo = item.actors.to.some((t) => activeActors.has(t.toLowerCase()));
    if (!matchFrom && !matchTo) return false;
  }

  if (query) {
    const matchText =
      (item.quote && item.quote.toLowerCase().includes(query)) ||
      item.title.toLowerCase().includes(query) ||
      item.actors.from.toLowerCase().includes(query) ||
      item.actors.to.some((t) => t.toLowerCase().includes(query)) ||
      item.provenance.exhibit.toLowerCase().includes(query) ||
      (item.provenance.bates && item.provenance.bates.toLowerCase().includes(query)) ||
      (item.provenance.filename && item.provenance.filename.toLowerCase().includes(query)) ||
      (item.attachment?.filename && item.attachment.filename.toLowerCase().includes(query)) ||
      (item.transcript && item.transcript.toLowerCase().includes(query)) ||
      (item.topics && item.topics.some((tp) => tp.toLowerCase().includes(query))) ||
      item.tags.some((tg) => tg.toLowerCase().includes(query));
    if (!matchText) return false;
  }

  return true;
}

/**
 * Deduplicates overlapping Cellebrite/Skype messages within a session that share
 * the exact same UTC timestamp and sender across overlapping 5387 exhibits,
 * preferring the cleaner / longer text.
 */
function deduplicateSessionItems(items: RawEvidenceItem[]): RawEvidenceItem[] {
  const byKey = new Map<string, RawEvidenceItem>();

  for (const item of items) {
    const key = `${item.timestamp_utc}|${item.actors.from}`;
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

function formatSessionDisplayTime(first: RawEvidenceItem, last: RawEvidenceItem): string {
  if (first.display_time === last.display_time) {
    return first.display_time;
  }
  const firstParts = first.display_time.split(/[•\u2022]/).map((s) => s.trim());
  const lastParts = last.display_time.split(/[•\u2022]/).map((s) => s.trim());
  const firstDate = firstParts[0] || '';
  const lastDate = lastParts[0] || '';
  const lastTime = lastParts[1] || last.display_time;

  if (firstDate && lastDate && firstDate !== lastDate) {
    // Strip year from second date if same year for compact display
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
    selectedExhibitTypes = [],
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
      selectedExhibitTypes,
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
      exhibitType: getExhibitType(first),
      exhibitTypes: getAllExhibitTypesForItem(first),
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
        exhibitType: getExhibitType(item),
        exhibitTypes: getAllExhibitTypesForItem(item),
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

export function useTimelineDeck(options: DeckFilterOptions = {}) {
  const [rawItems, setRawItems] = useState<RawEvidenceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/all_exhibits_timeline.json')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP error ${res.status}`);
        return res.json();
      })
      .then((data: RawEvidenceItem[]) => {
        setRawItems(data);
        setLoading(false);
      })
      .catch((err: Error) => {
        setError(err.message);
        setLoading(false);
      });
  }, []);

  const cards = useMemo(
    () => groupTimelineEvents(rawItems, options),
    [
      rawItems,
      options.searchQuery,
      options.selectedYear,
      options.selectedDateRange,
      options.selectedActor,
      options.selectedActors,
      options.selectedTrack,
      options.selectedTag,
      options.selectedExhibitTypes,
      options.inactivityThresholdHours,
    ]
  );

  // Year density breakdown (respecting active filters)
  const yearDensity = useMemo(() => {
    const counts: Record<number, number> = {};
    for (let yr = 2008; yr <= 2016; yr++) counts[yr] = 0;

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
    const selectedExhibitTypes = options.selectedExhibitTypes;

    for (const item of rawItems) {
      if (
        !matchesNonDateFilters(item, {
          selectedTrack,
          selectedTag,
          activeActors,
          query,
          selectedExhibitTypes,
        })
      ) {
        continue;
      }
      const yr = parseInt(item.timestamp_utc.slice(0, 4), 10);
      if (counts[yr] !== undefined) {
        counts[yr]++;
      }
    }
    return counts;
  }, [
    rawItems,
    options.selectedTrack,
    options.selectedActors,
    options.selectedActor,
    options.selectedTag,
    options.searchQuery,
    options.selectedExhibitTypes,
  ]);

  // Dynamic month density for scrubber (respecting active track, actor, tag, exhibit type, and search filters)
  const monthDensity = useMemo(() => {
    const counts: Record<string, number> = {};
    for (let yr = 2008; yr <= 2016; yr++) {
      for (let m = 1; m <= 12; m++) {
        const key = `${yr}-${String(m).padStart(2, '0')}`;
        counts[key] = 0;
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
    const selectedExhibitTypes = options.selectedExhibitTypes;

    for (const item of rawItems) {
      if (
        !matchesNonDateFilters(item, {
          selectedTrack,
          selectedTag,
          activeActors,
          query,
          selectedExhibitTypes,
        })
      ) {
        continue;
      }
      const key = item.timestamp_utc.slice(0, 7);
      if (counts[key] !== undefined) {
        counts[key]++;
      }
    }
    return counts;
  }, [
    rawItems,
    options.selectedTrack,
    options.selectedActors,
    options.selectedActor,
    options.selectedTag,
    options.searchQuery,
    options.selectedExhibitTypes,
  ]);

  // Total month counts across all tracks (for tooltip context)
  const totalMonthDensity = useMemo(() => {
    const counts: Record<string, number> = {};
    for (let yr = 2008; yr <= 2016; yr++) {
      for (let m = 1; m <= 12; m++) {
        const key = `${yr}-${String(m).padStart(2, '0')}`;
        counts[key] = 0;
      }
    }
    for (const item of rawItems) {
      const key = item.timestamp_utc.slice(0, 7);
      if (counts[key] !== undefined) {
        counts[key]++;
      }
    }
    return counts;
  }, [rawItems]);

  // Track breakdown per month
  const trackMonthDensity = useMemo(() => {
    const map: Record<string, Record<string, number>> = {};
    for (let yr = 2008; yr <= 2016; yr++) {
      for (let m = 1; m <= 12; m++) {
        const key = `${yr}-${String(m).padStart(2, '0')}`;
        map[key] = {
          private_reality: 0,
          public_representation: 0,
          regulatory: 0,
        };
      }
    }
    for (const item of rawItems) {
      const key = item.timestamp_utc.slice(0, 7);
      if (map[key] && map[key][item.track] !== undefined) {
        map[key][item.track]++;
      }
    }
    return map;
  }, [rawItems]);

  // Total count per exhibit type across the entire raw dataset
  const totalTypeCounts = useMemo<Record<ExhibitTypeId, number>>(() => {
    const counts: Record<ExhibitTypeId, number> = {
      audio: 0,
      pdf: 0,
      spreadsheet: 0,
      email: 0,
      chat: 0,
      photo: 0,
      news: 0,
    };
    for (const item of rawItems) {
      const types = getAllExhibitTypesForItem(item);
      for (const t of types) {
        counts[t]++;
      }
    }
    return counts;
  }, [rawItems]);

  // Filtered count per exhibit type respecting other active filters (actors, search, date range)
  const filteredTypeCounts = useMemo<Record<ExhibitTypeId, number>>(() => {
    const counts: Record<ExhibitTypeId, number> = {
      audio: 0,
      pdf: 0,
      spreadsheet: 0,
      email: 0,
      chat: 0,
      photo: 0,
      news: 0,
    };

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

    for (const item of rawItems) {
      if (options.selectedDateRange) {
        const [startMonth, endMonth] = options.selectedDateRange;
        const itemMonth = item.timestamp_utc.slice(0, 7);
        if (itemMonth < startMonth || itemMonth > endMonth) continue;
      } else if (options.selectedYear) {
        if (!item.timestamp_utc.startsWith(String(options.selectedYear))) continue;
      }

      if (
        !matchesNonDateFilters(item, {
          selectedTrack,
          selectedTag,
          activeActors,
          query,
          // note: omit selectedExhibitTypes so counts reflect available items in current context
        })
      ) {
        continue;
      }

      const types = getAllExhibitTypesForItem(item);
      for (const t of types) {
        counts[t]++;
      }
    }
    return counts;
  }, [
    rawItems,
    options.selectedDateRange,
    options.selectedYear,
    options.selectedTrack,
    options.selectedActors,
    options.selectedActor,
    options.selectedTag,
    options.searchQuery,
  ]);

  // Rich actor profiles sorted by photo, importance, total records
  const actorProfiles = useMemo<ActorAccountSummary[]>(() => {
    const map = new Map<string, ActorAccountSummary>();

    const ensure = (rawName: string): ActorAccountSummary => {
      const name = cleanActorName(rawName);
      let entry = map.get(name);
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
        map.set(name, entry);
      }
      return entry;
    };

    for (const item of rawItems) {
      const sender = ensure(item.actors.from);
      sender.sentCount++;

      for (const to of item.actors.to) {
        if (to !== item.actors.from) {
          ensure(to).receivedCount++;
        }
      }

      const uniqueParticipants = new Set<string>([
        cleanActorName(item.actors.from),
        ...item.actors.to.map(cleanActorName),
      ]);
      for (const actor of uniqueParticipants) {
        const entry = ensure(actor);
        entry.totalCount++;
        entry.tracks[item.track] = (entry.tracks[item.track] || 0) + 1;
      }
    }

    return Array.from(map.values())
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
  }, [rawItems]);

  const actorsList = useMemo(
    () => actorProfiles.map((a) => a.name),
    [actorProfiles]
  );

  return {
    rawItems,
    cards,
    loading,
    error,
    yearDensity,
    monthDensity,
    totalMonthDensity,
    trackMonthDensity,
    totalTypeCounts,
    filteredTypeCounts,
    actorsList,
    actorProfiles,
    totalRecords: rawItems.length,
    visibleCards: cards.length,
  };
}
