/**
 * useTimelineDeck.ts
 * 
 * Reusable frontend hook & data transformation utility for the Theranos Trial Deck.
 * Transforms raw atomic trial records (1,666 items) into grouped conversation sessions,
 * public vision cards, and regulatory audit notices.
 * 
 * Framework agnostic: Works in React (as a hook) or in Vue/Svelte/Vanilla JS (as a pure function).
 */

export interface Provenance {
  exhibit: string;
  page: number;
  filename?: string;
  bates?: string;
}

export interface Actors {
  from: string;
  to: string[];
}

export interface RawEvidenceItem {
  timestamp_utc: string;
  display_time: string;
  channel: 'imessage' | 'email' | 'document' | 'news' | 'audio';
  track: 'private_reality' | 'public_representation' | 'regulatory';
  actors: Actors;
  title: string;
  quote: string | null;
  provenance: Provenance;
  tags: string[];
}

export interface SessionMessage {
  from: string;
  to: string[];
  timestamp_utc: string;
  display_time: string;
  text: string;
  page: number;
}

export interface TimelineCard {
  id: string;
  track: 'private_reality' | 'public_representation' | 'regulatory';
  channel: 'imessage' | 'email' | 'document' | 'news' | 'audio';
  is_session: boolean;
  start_time_utc: string;
  end_time_utc: string;
  display_time: string;
  title: string;
  anchor_quote: string | null;
  anchor_actor: string;
  participants: string[];
  message_count: number;
  provenance: Provenance;
  tags: string[];
  messages: SessionMessage[]; // Full transcript available for slide-over drawer
}

export interface DeckFilterOptions {
  searchQuery?: string;
  selectedYear?: number | null;
  selectedActor?: string | null;
  selectedTrack?: 'all' | 'private_reality' | 'public_representation' | 'regulatory';
  selectedTag?: string | null;
  inactivityThresholdHours?: number; // Default 4 hours
}

const PRIORITY_KEYWORDS = [
  'disaster', 'fucking', 'fuck', 'dilut', 'siemens', 'advia', 'normandy',
  'fake', 'faking', 'pray', 'prayer', 'destroy', 'delete', 'whistleblower',
  'inaccurate', 'fail', 'qc', 'void', '409a', 'valuation', 'fda', 'cms', 'clia',
  'deficienc', 'subpoena', 'carreyrou', 'wsj', 'cv', 'replicate'
];

/**
 * Pure transformation function: Groups raw trial events into timeline cards.
 */
export function groupTimelineEvents(
  rawItems: RawEvidenceItem[],
  options: DeckFilterOptions = {}
): TimelineCard[] {
  const {
    searchQuery = '',
    selectedYear = null,
    selectedActor = null,
    selectedTrack = 'all',
    selectedTag = null,
    inactivityThresholdHours = 4,
  } = options;

  const thresholdMs = inactivityThresholdHours * 60 * 60 * 1000;

  // 1. Filter raw items based on active criteria
  const query = searchQuery.trim().toLowerCase();
  const filtered = rawItems.filter((item) => {
    if (selectedTrack !== 'all' && item.track !== selectedTrack) return false;
    if (selectedYear && !item.timestamp_utc.startsWith(String(selectedYear))) return false;
    if (selectedTag && !item.tags.includes(selectedTag)) return false;

    if (selectedActor) {
      const matchActor =
        item.actors.from.toLowerCase() === selectedActor.toLowerCase() ||
        item.actors.to.some((t) => t.toLowerCase() === selectedActor.toLowerCase());
      if (!matchActor) return false;
    }

    if (query) {
      const matchText =
        (item.quote && item.quote.toLowerCase().includes(query)) ||
        item.title.toLowerCase().includes(query) ||
        item.actors.from.toLowerCase().includes(query) ||
        item.actors.to.some((t) => t.toLowerCase().includes(query)) ||
        item.provenance.exhibit.toLowerCase().includes(query);
      if (!matchText) return false;
    }

    return true;
  });

  // 2. Separate items into chat streams (grouped) vs standalone documents/emails
  const cards: TimelineCard[] = [];
  const activeSessions = new Map<string, RawEvidenceItem[]>();

  const flushSession = (key: string) => {
    const sessionItems = activeSessions.get(key);
    if (!sessionItems || sessionItems.length === 0) return;

    const first = sessionItems[0];
    const last = sessionItems[sessionItems.length - 1];

    // Pick best anchor quote
    let anchorItem = sessionItems.find((it) =>
      it.quote && PRIORITY_KEYWORDS.some((kw) => it.quote!.toLowerCase().includes(kw))
    );
    if (!anchorItem) {
      // Fallback to longest quote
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
      // Standalone Emails, News, and Inspection Reports are individual cards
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

  // Flush remaining sessions
  for (const key of activeSessions.keys()) {
    flushSession(key);
  }

  // Sort chronologically
  cards.sort((a, b) => a.start_time_utc.localeCompare(b.start_time_utc));
  return cards;
}
