import React from 'react';
import {
  Headphones,
  FileText,
  FileSpreadsheet,
  Mail,
  MessageSquare,
  Camera,
  Newspaper,
  type LucideIcon,
} from 'lucide-react';

export type ExhibitTypeId =
  | 'audio'
  | 'pdf'
  | 'spreadsheet'
  | 'email'
  | 'chat'
  | 'photo'
  | 'news';

export interface ExhibitTypeMeta {
  id: ExhibitTypeId;
  label: string;
  shortLabel: string;
  extension: string;
  extensionsList: string[];
  description: string;
  subDescription: string;
  icon: LucideIcon;
  theme: {
    bgLight: string;
    borderLight: string;
    textColor: string;
    badgeBg: string;
    badgeText: string;
    badgeBorder: string;
    activeBg: string;
    activeText: string;
    activeBorder: string;
    accentRing: string;
    gradient: string;
    iconBg: string;
    iconText: string;
    dotColor: string;
    glowColor: string;
  };
}

export const EXHIBIT_TYPES: ExhibitTypeMeta[] = [
  {
    id: 'audio',
    label: 'Audio Tapes',
    shortLabel: 'Audio',
    extension: '.MP3',
    extensionsList: ['.MP3', '.WAV'],
    description: 'Secret investor pitch recordings & Holmes trial wiretaps',
    subDescription: 'Voice recordings with synchronized transcripts & timestamps',
    icon: Headphones,
    theme: {
      bgLight: 'bg-purple-50/80',
      borderLight: 'border-purple-200/70',
      textColor: 'text-purple-700',
      badgeBg: 'bg-purple-50/90',
      badgeText: 'text-purple-700',
      badgeBorder: 'border-purple-200/80',
      activeBg: 'bg-purple-600',
      activeText: 'text-white',
      activeBorder: 'border-purple-600',
      accentRing: 'ring-purple-400/40',
      gradient: 'from-purple-500 to-indigo-600',
      iconBg: 'bg-purple-100 text-purple-700',
      iconText: 'text-purple-600',
      dotColor: 'bg-purple-500',
      glowColor: 'rgba(168,85,247,0.4)',
    },
  },
  {
    id: 'pdf',
    label: 'PDF Documents',
    shortLabel: 'PDF',
    extension: '.PDF',
    extensionsList: ['.PDF'],
    description: 'Official trial filings, validation reports & court admissions',
    subDescription: 'Admitted laboratory studies, audit documents & primary PDFs',
    icon: FileText,
    theme: {
      bgLight: 'bg-rose-50/80',
      borderLight: 'border-rose-200/70',
      textColor: 'text-rose-700',
      badgeBg: 'bg-rose-50/90',
      badgeText: 'text-rose-700',
      badgeBorder: 'border-rose-200/80',
      activeBg: 'bg-rose-600',
      activeText: 'text-white',
      activeBorder: 'border-rose-600',
      accentRing: 'ring-rose-400/40',
      gradient: 'from-rose-500 to-red-600',
      iconBg: 'bg-rose-100 text-rose-700',
      iconText: 'text-rose-600',
      dotColor: 'bg-rose-500',
      glowColor: 'rgba(244,63,94,0.4)',
    },
  },
  {
    id: 'spreadsheet',
    label: 'Spreadsheets',
    shortLabel: 'Sheet',
    extension: '.XLSX',
    extensionsList: ['.XLSX', '.XLS', '.XLSM'],
    description: 'Financial models, burn-rate ledgers & study workbooks',
    subDescription: 'Admitted Excel attachments, valuation files & financial ledgers',
    icon: FileSpreadsheet,
    theme: {
      bgLight: 'bg-emerald-50/80',
      borderLight: 'border-emerald-200/70',
      textColor: 'text-emerald-700',
      badgeBg: 'bg-emerald-50/90',
      badgeText: 'text-emerald-800',
      badgeBorder: 'border-emerald-200/80',
      activeBg: 'bg-emerald-600',
      activeText: 'text-white',
      activeBorder: 'border-emerald-600',
      accentRing: 'ring-emerald-400/40',
      gradient: 'from-emerald-500 to-teal-600',
      iconBg: 'bg-emerald-100 text-emerald-800',
      iconText: 'text-emerald-600',
      dotColor: 'bg-emerald-500',
      glowColor: 'rgba(16,185,129,0.4)',
    },
  },
  {
    id: 'email',
    label: 'Emails',
    shortLabel: 'Email',
    extension: '.EML',
    extensionsList: ['.EML', '.MSG'],
    description: 'Corporate email communications, board memos & warnings',
    subDescription: 'Internal correspondence from Safeway, Walgreens, Pfizer & executives',
    icon: Mail,
    theme: {
      bgLight: 'bg-amber-50/80',
      borderLight: 'border-amber-200/70',
      textColor: 'text-amber-800',
      badgeBg: 'bg-amber-50/90',
      badgeText: 'text-amber-800',
      badgeBorder: 'border-amber-200/80',
      activeBg: 'bg-amber-600',
      activeText: 'text-white',
      activeBorder: 'border-amber-600',
      accentRing: 'ring-amber-400/40',
      gradient: 'from-amber-500 to-orange-600',
      iconBg: 'bg-amber-100 text-amber-800',
      iconText: 'text-amber-600',
      dotColor: 'bg-amber-500',
      glowColor: 'rgba(245,158,11,0.4)',
    },
  },
  {
    id: 'chat',
    label: 'Chat / SMS',
    shortLabel: 'Chat',
    extension: '.CHAT',
    extensionsList: ['.CHAT', '.SMS'],
    description: 'Cellebrite phone extractions & encrypted Skype messages',
    subDescription: 'Decrypted iMessage & Skype logs between Holmes & Balwani',
    icon: MessageSquare,
    theme: {
      bgLight: 'bg-sky-50/80',
      borderLight: 'border-sky-200/70',
      textColor: 'text-sky-700',
      badgeBg: 'bg-sky-50/90',
      badgeText: 'text-sky-700',
      badgeBorder: 'border-sky-200/80',
      activeBg: 'bg-sky-600',
      activeText: 'text-white',
      activeBorder: 'border-sky-600',
      accentRing: 'ring-sky-400/40',
      gradient: 'from-sky-500 to-blue-600',
      iconBg: 'bg-sky-100 text-sky-700',
      iconText: 'text-sky-600',
      dotColor: 'bg-sky-500',
      glowColor: 'rgba(14,165,233,0.4)',
    },
  },
  {
    id: 'photo',
    label: 'Photographs',
    shortLabel: 'Photo',
    extension: '.JPG',
    extensionsList: ['.JPG', '.PNG'],
    description: 'Admitted physical evidence & laboratory floor photographs',
    subDescription: 'High-res photos of Edison analyzer & secret Siemens ADVIA 1800 units',
    icon: Camera,
    theme: {
      bgLight: 'bg-cyan-50/80',
      borderLight: 'border-cyan-200/70',
      textColor: 'text-cyan-700',
      badgeBg: 'bg-cyan-50/90',
      badgeText: 'text-cyan-700',
      badgeBorder: 'border-cyan-200/80',
      activeBg: 'bg-cyan-600',
      activeText: 'text-white',
      activeBorder: 'border-cyan-600',
      accentRing: 'ring-cyan-400/40',
      gradient: 'from-cyan-500 to-teal-600',
      iconBg: 'bg-cyan-100 text-cyan-700',
      iconText: 'text-cyan-600',
      dotColor: 'bg-cyan-500',
      glowColor: 'rgba(6,182,212,0.4)',
    },
  },
  {
    id: 'news',
    label: 'Press & Media',
    shortLabel: 'Press',
    extension: '.NEWS',
    extensionsList: ['.NEWS', '.PRESS'],
    description: 'Investigative features, magazine profiles & press coverage',
    subDescription: 'Ken Auletta New Yorker profile & national media publications',
    icon: Newspaper,
    theme: {
      bgLight: 'bg-indigo-50/80',
      borderLight: 'border-indigo-200/70',
      textColor: 'text-indigo-700',
      badgeBg: 'bg-indigo-50/90',
      badgeText: 'text-indigo-700',
      badgeBorder: 'border-indigo-200/80',
      activeBg: 'bg-indigo-600',
      activeText: 'text-white',
      activeBorder: 'border-indigo-600',
      accentRing: 'ring-indigo-400/40',
      gradient: 'from-indigo-500 to-violet-600',
      iconBg: 'bg-indigo-100 text-indigo-700',
      iconText: 'text-indigo-600',
      dotColor: 'bg-indigo-500',
      glowColor: 'rgba(99,102,241,0.4)',
    },
  },
];

export const EXHIBIT_TYPE_MAP: Record<ExhibitTypeId, ExhibitTypeMeta> =
  EXHIBIT_TYPES.reduce(
    (acc, meta) => {
      acc[meta.id] = meta;
      return acc;
    },
    {} as Record<ExhibitTypeId, ExhibitTypeMeta>
  );

export interface ExhibitItemLike {
  channel?: string;
  image?: string | null;
  attachment?: { filename?: string; type?: string | null; url?: string } | null;
  audio_file?: string | null;
  audio_url?: string | null;
  tags?: string[];
  filename?: string | null;
  provenance?: {
    filename?: string | null;
    audio_file?: string | null;
    audio_url?: string | null;
    exhibit?: string;
  };
}

/**
 * Resolves the primary ExhibitTypeId for an evidence item.
 */
export function getExhibitType(item: ExhibitItemLike): ExhibitTypeId {
  const channel = item.channel;
  const prov = item.provenance || {};
  const provExhibit = prov.exhibit || '';
  const provFilename = (prov.filename || item.filename || '').toLowerCase();
  const att = item.attachment;
  const attFilename = (att?.filename || '').toLowerCase();
  const attType = (att?.type || '').toLowerCase();
  const tags = item.tags || [];

  // 1. Audio exhibits
  if (
    channel === 'audio' ||
    Boolean(item.audio_file) ||
    Boolean(item.audio_url) ||
    Boolean(prov.audio_file) ||
    Boolean(prov.audio_url) ||
    tags.includes('audio') ||
    provExhibit.includes('1348') ||
    provExhibit.includes('1349')
  ) {
    return 'audio';
  }

  // 2. Spreadsheets
  if (
    attType === 'xls' ||
    attType === 'xlsx' ||
    attType === 'xlsm' ||
    /\.(xlsx?|xlsm|csv)$/i.test(attFilename) ||
    /\.(xlsx?|xlsm|csv)$/i.test(provFilename) ||
    (channel === 'document' && att)
  ) {
    return 'spreadsheet';
  }

  // 3. Courtroom Photographs
  if (
    Boolean(item.image) ||
    /\.(jpe?g|png|gif|webp)$/i.test(provFilename)
  ) {
    return 'photo';
  }

  // 4. Standalone PDF Document / Study
  if (
    channel === 'document' ||
    provExhibit.includes('0259') ||
    /\.pdf$/i.test(provFilename)
  ) {
    return 'pdf';
  }

  // 5. Email Communications
  if (channel === 'email') {
    return 'email';
  }

  // 6. News & Investigative Articles
  if (channel === 'news') {
    return 'news';
  }

  // 7. Cellebrite Chat Forensics / SMS / Skype
  if (
    channel === 'imessage' ||
    tags.includes('imessage') ||
    tags.includes('skype') ||
    provExhibit.includes('5387')
  ) {
    return 'chat';
  }

  return 'pdf';
}

/**
 * Returns all exhibit types that an item satisfies.
 * E.g., an email that has a spreadsheet attachment satisfies both 'email' and 'spreadsheet'.
 */
export function getAllExhibitTypesForItem(item: ExhibitItemLike): ExhibitTypeId[] {
  const types = new Set<ExhibitTypeId>();
  const primary = getExhibitType(item);
  types.add(primary);

  // Check if item also contains an attached spreadsheet
  const att = item.attachment;
  const attType = (att?.type || '').toLowerCase();
  const attFilename = (att?.filename || '').toLowerCase();
  if (
    attType === 'xls' ||
    attType === 'xlsx' ||
    attType === 'xlsm' ||
    /\.(xlsx?|xlsm|csv)$/i.test(attFilename)
  ) {
    types.add('spreadsheet');
  }

  // Check if item also has photo
  if (item.image) {
    types.add('photo');
  }

  // Check if item is audio or has audio file
  if (item.audio_file || item.audio_url || item.provenance?.audio_file || item.provenance?.audio_url) {
    types.add('audio');
  }

  return Array.from(types);
}

/**
 * Checks if an item matches the active selected exhibit types.
 * If selectedTypes is empty, all items match.
 */
export function matchesExhibitTypes(
  item: ExhibitItemLike,
  selectedTypes?: ExhibitTypeId[] | null
): boolean {
  if (!selectedTypes || selectedTypes.length === 0) return true;
  const itemTypes = getAllExhibitTypesForItem(item);
  return selectedTypes.some((selected) => itemTypes.includes(selected));
}
