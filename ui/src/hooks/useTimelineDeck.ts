import { useState, useEffect, useMemo } from 'react';
import type { RawEvidenceItem, TimelineCard, DeckFilterOptions, ActorAccountSummary } from '../types';
import { getActorProfile } from '../components/ActorAvatar';

const PRIORITY_KEYWORDS = [
  'disaster', 'fucking', 'fuck', 'dilut', 'siemens', 'advia', 'normandy',
  'fake', 'faking', 'pray', 'prayer', 'destroy', 'delete', 'whistleblower',
  'inaccurate', 'fail', 'qc', 'void', '409a', 'valuation', 'fda', 'cms', 'clia',
  'deficienc', 'subpoena', 'carreyrou', 'wsj', 'cv', 'replicate'
];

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

  // Active actors set: either multi-select list or single selection
  const activeActors = new Set<string>();
  if (selectedActors && selectedActors.length > 0) {
    selectedActors.forEach((a) => activeActors.add(a.toLowerCase()));
  } else if (selectedActor) {
    activeActors.add(selectedActor.toLowerCase());
  }

  const query = searchQuery.trim().toLowerCase();
  const filtered = rawItems.filter((item) => {
    if (selectedTrack !== 'all' && item.track !== selectedTrack) return false;

    if (selectedDateRange) {
      const [startMonth, endMonth] = selectedDateRange;
      const itemMonth = item.timestamp_utc.slice(0, 7);
      if (itemMonth < startMonth || itemMonth > endMonth) return false;
    } else if (selectedYear) {
      if (!item.timestamp_utc.startsWith(String(selectedYear))) return false;
    }

    if (selectedTag && !item.tags.includes(selectedTag)) return false;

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
        item.actors.to.some((t) => t.toLowerCase() === query) ||
        item.provenance.exhibit.toLowerCase().includes(query);
      if (!matchText) return false;
    }

    return true;
  });

  const cards: TimelineCard[] = [];
  const activeSessions = new Map<string, RawEvidenceItem[]>();

  const flushSession = (key: string) => {
    const sessionItems = activeSessions.get(key);
    if (!sessionItems || sessionItems.length === 0) return;

    const first = sessionItems[0];
    const last = sessionItems[sessionItems.length - 1];

    let anchorItem = sessionItems.find((it) =>
      it.quote && PRIORITY_KEYWORDS.some((kw) => it.quote!.toLowerCase().includes(kw))
    );
    if (!anchorItem) {
      anchorItem = sessionItems.reduce((prev, curr) =>
        (curr.quote?.length || 0) > (prev.quote?.length || 0) ? curr : prev
      );
    }

    const participants = Array.from(
      new Set(sessionItems.flatMap((it) => [it.actors.from, ...it.actors.to]))
    );

    const allTags = Array.from(new Set(sessionItems.flatMap((it) => it.tags)));

    cards.push({
      id: `session_${first.timestamp_utc}_${first.provenance.exhibit}_p${first.provenance.page}`,
      track: first.track,
      channel: first.channel,
      is_session: sessionItems.length > 1,
      start_time_utc: first.timestamp_utc,
      end_time_utc: last.timestamp_utc,
      display_time:
        sessionItems.length > 1
          ? `${first.display_time} – ${last.display_time.split('•')[1] || last.display_time}`
          : first.display_time,
      title:
        sessionItems.length > 1
          ? participants.length >= 2
            ? `${participants[0]} & ${participants[1]}: Text Exchange`
            : `${participants[0] || first.actors.from}: Text Messages`
          : first.title,
      anchor_quote: anchorItem.quote,
      anchor_actor: anchorItem.actors.from,
      participants,
      message_count: sessionItems.length,
      provenance: first.provenance,
      tags: allTags,
      messages: sessionItems.map((it) => ({
        from: it.actors.from,
        to: it.actors.to,
        timestamp_utc: it.timestamp_utc,
        display_time: it.display_time,
        text: it.quote || it.title,
        page: it.provenance.page,
      })),
    });

    activeSessions.delete(key);
  };

  for (const item of filtered) {
    if (item.channel === 'imessage') {
      const actorsKey = [item.actors.from, ...item.actors.to].sort().join('::');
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
      cards.push({
        id: `doc_${item.timestamp_utc}_${item.provenance.exhibit}_p${item.provenance.page}`,
        track: item.track,
        channel: item.channel,
        is_session: false,
        start_time_utc: item.timestamp_utc,
        end_time_utc: item.timestamp_utc,
        display_time: item.display_time,
        title: item.title,
        anchor_quote: item.quote,
        anchor_actor: item.actors.from,
        participants: [item.actors.from, ...item.actors.to],
        message_count: 1,
        provenance: item.provenance,
        tags: item.tags,
        image: item.image,
        attachment: item.attachment,
        audio_file: item.audio_file,
        audio_url: item.audio_url,
        transcript: item.transcript,
        topics: item.topics,
        messages: [
          {
            from: item.actors.from,
            to: item.actors.to,
            timestamp_utc: item.timestamp_utc,
            display_time: item.display_time,
            text: item.quote || item.title,
            page: item.provenance.page,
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
      .catch((err) => {
        setError(err.message || 'Failed to load timeline data');
        setLoading(false);
      });
  }, []);

  const cards = useMemo(() => {
    if (!rawItems.length) return [];
    return groupTimelineEvents(rawItems, options);
  }, [rawItems, options]);

  // Aggregate year counts for timeline scrubber
  const yearDensity = useMemo(() => {
    const counts: Record<number, number> = {
      2008: 0, 2009: 0, 2010: 0, 2011: 0, 2012: 0, 2013: 0, 2014: 0, 2015: 0, 2016: 0
    };
    for (const item of rawItems) {
      const yr = parseInt(item.timestamp_utc.slice(0, 4), 10);
      if (counts[yr] !== undefined) {
        counts[yr]++;
      }
    }
    return counts;
  }, [rawItems]);

  // Aggregate month counts for timeline scrubber (respecting track filter)
  const monthDensity = useMemo(() => {
    const counts: Record<string, number> = {};
    for (let yr = 2008; yr <= 2016; yr++) {
      for (let m = 1; m <= 12; m++) {
        const key = `${yr}-${String(m).padStart(2, '0')}`;
        counts[key] = 0;
      }
    }
    const track = options.selectedTrack || 'all';
    for (const item of rawItems) {
      if (track !== 'all' && item.track !== track) continue;
      const key = item.timestamp_utc.slice(0, 7);
      if (counts[key] !== undefined) {
        counts[key]++;
      }
    }
    return counts;
  }, [rawItems, options.selectedTrack]);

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

  // Rich actor profiles sorted by:
  // 1. Availability of real image (hasPhoto)
  // 2. Importance hierarchy (Holmes -> Balwani -> Shultz -> Carreyrou -> Burd -> Board -> Execs)
  // 3. Total record count
  const actorProfiles = useMemo<ActorAccountSummary[]>(() => {
    const map = new Map<string, ActorAccountSummary>();

    const ensure = (name: string): ActorAccountSummary => {
      let entry = map.get(name);
      if (!entry) {
        const meta = getActorProfile(name);
        entry = {
          name,
          totalCount: 0,
          sentCount: 0,
          receivedCount: 0,
          hasPhoto: !!meta.photo,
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

      const uniqueParticipants = new Set<string>([item.actors.from, ...item.actors.to]);
      for (const actor of uniqueParticipants) {
        const entry = ensure(actor);
        entry.totalCount++;
        entry.tracks[item.track] = (entry.tracks[item.track] || 0) + 1;
      }
    }

    return Array.from(map.values())
      .filter((a) => a.totalCount >= 2)
      .sort((a, b) => {
        // Priority 1: Has photo first
        const aPhoto = a.hasPhoto ? 1 : 0;
        const bPhoto = b.hasPhoto ? 1 : 0;
        if (aPhoto !== bPhoto) return bPhoto - aPhoto;

        // Priority 2: Importance index
        const aImp = a.importance || 99;
        const bImp = b.importance || 99;
        if (aImp !== bImp) return aImp - bImp;

        // Priority 3: Total record frequency
        return b.totalCount - a.totalCount;
      });
  }, [rawItems]);

  const actorsList = useMemo(() => actorProfiles.map((a) => a.name), [actorProfiles]);

  return {
    rawItems,
    cards,
    loading,
    error,
    yearDensity,
    monthDensity,
    totalMonthDensity,
    trackMonthDensity,
    actorsList,
    actorProfiles,
    totalRecords: rawItems.length,
    visibleCards: cards.length,
  };
}
