export interface Provenance {
  exhibit: string;
  page: number;
  filename?: string;
  bates?: string;
  audio_file?: string;
  audio_url?: string;
}

export interface Actors {
  from: string;
  to: string[];
}

export interface EvidenceAttachment {
  filename: string;
  url: string;
  type?: string;
  size?: string;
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
  audio_file?: string;
  audio_url?: string;
  transcript?: string;
  topics?: string[];
  image?: string;
  attachment?: EvidenceAttachment;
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
  messages: SessionMessage[];
  audio_file?: string;
  audio_url?: string;
  transcript?: string;
  topics?: string[];
  image?: string;
  attachment?: EvidenceAttachment;
}

export interface ActorAccountSummary {
  name: string;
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

export interface DeckFilterOptions {
  searchQuery?: string;
  selectedYear?: number | null;
  selectedDateRange?: [string, string] | null;
  selectedActor?: string | null; // Backward compatibility
  selectedActors?: string[]; // Multiple selection
  selectedTrack?: 'all' | 'private_reality' | 'public_representation' | 'regulatory';
  selectedTag?: string | null;
  inactivityThresholdHours?: number;
}
