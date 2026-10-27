import type { TimelineCard } from '../types';

export type ExhibitType = 'email' | 'message' | 'photo' | 'audio' | 'spreadsheet' | 'document' | 'news';

export interface ExhibitTypeInfo {
  id: ExhibitType;
  label: string;
  description: string;
  /** SQL predicate over `cards c` selecting cards of this type. */
  sql: string;
}

const IMAGE_SQL = "COALESCE(json_extract(c.card_json, '$.image'), '') != ''";
const SPREADSHEET_SQL =
  "json_extract(c.card_json, '$.attachment.type') IN ('xls', 'xlsx', 'xlsm')";

export const EXHIBIT_TYPES: ExhibitTypeInfo[] = [
  { id: 'email', label: 'Emails', description: 'Email threads', sql: "c.channel = 'email'" },
  { id: 'message', label: 'Messages', description: 'iMessage & chat sessions', sql: "c.channel = 'imessage'" },
  { id: 'photo', label: 'Photos', description: 'Image exhibits', sql: IMAGE_SQL },
  { id: 'audio', label: 'Audio', description: 'Recordings & transcripts', sql: "c.channel = 'audio'" },
  { id: 'spreadsheet', label: 'Spreadsheets', description: 'Excel attachments', sql: SPREADSHEET_SQL },
  {
    id: 'document',
    label: 'Documents',
    description: 'PDFs & other documents',
    sql: `(c.channel = 'document' AND NOT ${IMAGE_SQL} AND COALESCE(${SPREADSHEET_SQL}, 0) = 0)`,
  },
  { id: 'news', label: 'News', description: 'Press & public statements', sql: "c.channel = 'news'" },
];

export const EXHIBIT_TYPE_IDS = EXHIBIT_TYPES.map((t) => t.id);

export function isExhibitType(value: string): value is ExhibitType {
  return (EXHIBIT_TYPE_IDS as string[]).includes(value);
}

export function getExhibitTypeInfo(id: string): ExhibitTypeInfo | undefined {
  return EXHIBIT_TYPES.find((t) => t.id === id);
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
