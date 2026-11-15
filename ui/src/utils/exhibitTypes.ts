import type { TimelineCard, TrackCatalogItem } from '../types';

export type ExhibitType = 'email' | 'message' | 'photo' | 'audio' | 'spreadsheet' | 'document' | 'news';

export interface ExhibitTypeInfo {
  id: ExhibitType;
  label: string;
  description: string;
  /** SQL predicate over `cards c` selecting cards of this type. */
  sql: string;
}

export const EXHIBIT_TYPES: ExhibitTypeInfo[] = [
  { id: 'email', label: 'Emails', description: 'Email threads', sql: "c.channel = 'email'" },
  { id: 'message', label: 'Messages', description: 'iMessage & chat sessions', sql: "c.channel = 'imessage'" },
  { id: 'photo', label: 'Photos', description: 'Image exhibits', sql: "c.exhibit_type = 'photo'" },
  { id: 'audio', label: 'Audio', description: 'Recordings & transcripts', sql: "c.channel = 'audio'" },
  { id: 'spreadsheet', label: 'Spreadsheets', description: 'Excel attachments', sql: "c.exhibit_type = 'spreadsheet'" },
  {
    id: 'document',
    label: 'Documents',
    description: 'PDFs & other documents',
    sql: "c.exhibit_type = 'document'",
  },
  { id: 'news', label: 'News', description: 'Press & public statements', sql: "c.channel = 'news'" },
];

export const EXHIBIT_TYPE_IDS = EXHIBIT_TYPES.map((t) => t.id);

export const TRACK_DEFINITIONS: Record<string, TrackCatalogItem> = {
  public_representation: {
    id: 'public_representation',
    label: 'Public Representation',
    shortLabel: 'Public',
    badgeClass: 'bg-teal-50 border-teal-200 text-teal-800 dark:bg-teal-400/10 dark:border-teal-400/25 dark:text-teal-300',
    cardBadgeClass: 'bg-teal-50/80 border-teal-200/70 text-teal-700 dark:bg-teal-400/10 dark:border-teal-400/20 dark:text-teal-300',
    hoverBorderClass: 'hover:border-teal-500/60 dark:hover:border-teal-400/45',
    barColor: '#14b8a6',
    sortOrder: 1,
  },
  regulatory: {
    id: 'regulatory',
    label: 'Regulatory & Audits',
    shortLabel: 'Regulatory',
    badgeClass: 'bg-amber-50 border-amber-200 text-amber-800 dark:bg-violet-400/10 dark:border-violet-400/25 dark:text-violet-300',
    cardBadgeClass: 'bg-violet-50/80 border-violet-200/70 text-violet-700 dark:bg-violet-400/10 dark:border-violet-400/20 dark:text-violet-300',
    hoverBorderClass: 'hover:border-violet-500/60 dark:hover:border-violet-400/45',
    barColor: '#f59e0b',
    sortOrder: 2,
  },
  private_reality: {
    id: 'private_reality',
    label: 'Private Reality',
    shortLabel: 'Private',
    badgeClass: 'bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-400/10 dark:border-rose-400/25 dark:text-rose-300',
    cardBadgeClass: 'bg-rose-50/80 border-rose-200/70 text-rose-700 dark:bg-rose-400/10 dark:border-rose-400/20 dark:text-rose-300',
    hoverBorderClass: 'hover:border-rose-500/60 dark:hover:border-rose-400/45',
    barColor: '#f43f5e',
    sortOrder: 3,
  },
};

function mergeDarkClasses(incoming: string | undefined, fallback: string | undefined): string {
  const base = incoming || fallback || '';
  if (!fallback || /\bdark:/.test(base)) return base;
  const darkTokens = fallback
    .split(/\s+/)
    .filter((token) => token.startsWith('dark:'));
  return darkTokens.length > 0 ? `${base} ${darkTokens.join(' ')}`.trim() : base;
}

export function hydrateTracksFromDb(tracks: TrackCatalogItem[] | undefined): void {
  if (!tracks || tracks.length === 0) return;
  for (const t of tracks) {
    if (t.id) {
      const defaults = TRACK_DEFINITIONS[t.id];
      TRACK_DEFINITIONS[t.id] = {
        ...(defaults || {}),
        ...t,
        badgeClass: mergeDarkClasses(t.badgeClass, defaults?.badgeClass),
        cardBadgeClass: mergeDarkClasses(t.cardBadgeClass, defaults?.cardBadgeClass),
        hoverBorderClass: mergeDarkClasses(t.hoverBorderClass, defaults?.hoverBorderClass),
      };
    }
  }
}

export function hydrateExhibitTypesFromDb(
  types: Array<{ id: string; label: string; description: string }> | undefined
): void {
  if (!types || types.length === 0) return;
  for (const incoming of types) {
    const target = EXHIBIT_TYPES.find((t) => t.id === incoming.id);
    if (target) {
      if (incoming.label) target.label = incoming.label;
      if (incoming.description) target.description = incoming.description;
    }
  }
}

export function isExhibitType(value: string): value is ExhibitType {
  return (EXHIBIT_TYPE_IDS as string[]).includes(value);
}

export function getExhibitTypeInfo(id: string): ExhibitTypeInfo | undefined {
  return EXHIBIT_TYPES.find((t) => t.id === id);
}

/** Computes the primary materialized `exhibit_type` column stored on `cards`. */
export function classifyExhibitType(
  card: Pick<TimelineCard, 'channel' | 'image' | 'attachment'>
): ExhibitType {
  if (card.image) return 'photo';
  if (['xls', 'xlsx', 'xlsm'].includes(card.attachment?.type ?? '')) return 'spreadsheet';
  switch (card.channel) {
    case 'email':
      return 'email';
    case 'imessage':
      return 'message';
    case 'audio':
      return 'audio';
    case 'news':
      return 'news';
    case 'document':
    default:
      return 'document';
  }
}

/** Client-side mirror of the SQL predicates, for labelling and local checks. */
export function cardMatchesExhibitType(card: TimelineCard, type: ExhibitType): boolean {
  const isPhoto = Boolean(card.image);
  const isSheet = ['xls', 'xlsx', 'xlsm'].includes(card.attachment?.type ?? '');
  switch (type) {
    case 'email': return card.channel === 'email';
    case 'message': return card.channel === 'imessage';
    case 'photo': return isPhoto;
    case 'audio': return card.channel === 'audio';
    case 'spreadsheet': return isSheet;
    case 'document': return card.channel === 'document' && !isPhoto && !isSheet;
    case 'news': return card.channel === 'news';
  }
}
