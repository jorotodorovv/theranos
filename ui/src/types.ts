export interface Provenance {
  exhibit: string;
  page: number;
  filename?: string | null;
  bates?: string | null;
  audio_file?: string | null;
  audio_url?: string | null;
}

export interface Actors {
  from: string;
  to: string[];
  cc?: string[];
}

export interface EvidenceAttachment {
  filename: string;
  url: string;
  type?: string | null;
  size?: string | null;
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
  audio_file?: string | null;
  audio_url?: string | null;
  audio_duration?: string | null;
  transcript?: string | null;
  topics?: string[];
  image?: string | null;
  attachment?: EvidenceAttachment | null;
  body?: string | null;
  subject?: string | null;
  attachments?: string[];
  has_pdf?: boolean;
  pdf_filename?: string | null;
}

export interface SessionMessage {
  from: string;
  to: string[];
  timestamp_utc: string;
  display_time: string;
  text: string;
  page: number;
  exhibit?: string;
}

/** Why a record was picked for the front page (ranked from the data, see `utils/notability.ts`). */
export interface FeaturedInfo {
  /** 1-based chronological position among the featured records. */
  rank: number;
  reasons: Array<{ id: string; label: string }>;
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
  to_actors?: string[];
  participants: string[];
  message_count: number;
  provenance: Provenance;
  bates?: string | null;
  filename?: string | null;
  tags: string[];
  messages: SessionMessage[];
  /** Present only on cards served through the curated front-page view. */
  featured?: FeaturedInfo;
  audio_file?: string | null;
  audio_url?: string | null;
  audio_duration?: string | null;
  transcript?: string | null;
  topics?: string[];
  image?: string | null;
  attachment?: EvidenceAttachment | null;
  body?: string | null;
  subject?: string | null;
  attachments?: string[];
  has_pdf?: boolean;
  pdf_filename?: string | null;
}

export interface SelectedInspectorData {
  id?: string;
  exhibit: string;
  page: number;
  title: string;
  text: string;
  from: string;
  to: string;
  toList?: string[];
  participants?: string[];
  messages?: SessionMessage[];
  timestamp?: string;
  blobBaseUrl?: string;
  channel?: 'imessage' | 'email' | 'document' | 'news' | 'audio' | string;
  track?: 'private_reality' | 'public_representation' | 'regulatory';
  tags?: string[];
  bates?: string | null;
  filename?: string | null;
  is_session?: boolean;
  message_count?: number;
  audio_file?: string | null;
  audio_url?: string | null;
  audio_duration?: string | null;
  transcript?: string | null;
  topics?: string[];
  image?: string | null;
  attachment?: EvidenceAttachment | null;
  body?: string | null;
  has_pdf?: boolean;
  pdf_filename?: string | null;
}

export interface ActorAccountSummary {
  actorKey?: string;
  name: string;
  shortName?: string;
  initials?: string;
  role?: string;
  organization?: string;
  photo?: string;
  gradient?: string;
  ringColor?: string;
  accentColor?: string;
  totalCount: number;
  sentCount: number;
  receivedCount: number;
  hasPhoto?: boolean;
  importance?: number;
  tracks: {
    public_representation: number;
    regulatory: number;
    private_reality: number;
  };
}

export interface TagCatalogItem {
  tag: string;
  label: string;
  isHidden: boolean;
  cardCount?: number;
  recordCount?: number;
}

export interface TrackCatalogItem {
  id: 'private_reality' | 'public_representation' | 'regulatory' | string;
  label: string;
  shortLabel: string;
  badgeClass: string;
  cardBadgeClass: string;
  hoverBorderClass: string;
  barColor: string;
  sortOrder: number;
  cardCount?: number;
  recordCount?: number;
  exhibitCount?: number;
}

export interface DeckFilterOptions {
  searchQuery?: string;
  selectedYear?: number | null;
  selectedDateRange?: [string, string] | null;
  selectedActor?: string | null; // Backward compatibility
  selectedActors?: string[]; // Multiple selection
  selectedTrack?: 'all' | 'private_reality' | 'public_representation' | 'regulatory';
  selectedTag?: string | null; // Backward compatibility
  /** Topic tags; a card matches when it carries any of them. */
  selectedTags?: string[];
  selectedExhibitTypes?: string[];
  inactivityThresholdHours?: number;
  /** Request the curated front-page shortlist instead of the filtered timeline. */
  featured?: boolean;
}
