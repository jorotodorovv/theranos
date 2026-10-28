import { cleanActorName } from './formatters';
import { resolveBlobUrl } from './blob';
import type { ActorAccountSummary } from '../types';

export interface ActorProfileMeta {
  name: string;
  shortName: string;
  initials: string;
  role: string;
  organization: string;
  photo?: string;
  importance: number; // 1 = highest trial importance
  gradient: string;
  ringColor: string;
  accentColor: string;
}

export const KNOWN_ACTORS: Record<
  string,
  {
    role: string;
    org: string;
    short: string;
    photo?: string;
    gradient: string;
    importance: number;
  }
> = {
  'Elizabeth Holmes': {
    role: 'Founder & CEO',
    org: 'Theranos',
    short: 'Elizabeth Holmes',
    photo: 'avatars/elizabeth_holmes.jpg',
    gradient: 'from-slate-800 to-slate-950',
    importance: 1,
  },
  'Sunny Balwani': {
    role: 'President & COO',
    org: 'Theranos',
    short: 'Sunny Balwani',
    photo: 'avatars/sunny_balwani.png',
    gradient: 'from-slate-700 to-slate-900',
    importance: 2,
  },
  'Ramesh Sunny Balwani': {
    role: 'President & COO',
    org: 'Theranos',
    short: 'Sunny Balwani',
    photo: 'avatars/sunny_balwani.png',
    gradient: 'from-slate-700 to-slate-900',
    importance: 2,
  },
  'Tyler Shultz': {
    role: 'Assay R&D • Whistleblower',
    org: 'Key Trial Witness',
    short: 'Tyler Shultz',
    photo: 'avatars/tyler_shultz.jpg',
    gradient: 'from-sky-700 to-blue-900',
    importance: 3,
  },
  'Erika Cheung': {
    role: 'Associate CLS • Whistleblower',
    org: 'Key Trial Witness',
    short: 'Erika Cheung',
    photo: 'avatars/erika_cheung.jpg',
    gradient: 'from-cyan-700 to-teal-900',
    importance: 4,
  },
  'Steve Burd': {
    role: 'Safeway CEO',
    org: 'Retail Partner',
    short: 'Steve Burd',
    photo: 'avatars/steve_burd.jpg',
    gradient: 'from-emerald-700 to-teal-900',
    importance: 5,
  },
  'Dick M Kovacevich': {
    role: 'Board Member • Former Wells Fargo CEO',
    org: 'Theranos Board',
    short: 'Dick Kovacevich',
    photo: 'avatars/dick_kovacevich.jpg',
    gradient: 'from-slate-800 to-indigo-950',
    importance: 6,
  },
  'Richard Kovacevich': {
    role: 'Board Member • Former Wells Fargo CEO',
    org: 'Theranos Board',
    short: 'Dick Kovacevich',
    photo: 'avatars/dick_kovacevich.jpg',
    gradient: 'from-slate-800 to-indigo-950',
    importance: 6,
  },
  'Gary Roughead': {
    role: 'Board Member • Ret. US Navy Admiral',
    org: 'Theranos Board',
    short: 'Adm. Gary Roughead',
    photo: 'avatars/gary_roughead.jpg',
    gradient: 'from-blue-800 to-slate-900',
    importance: 7,
  },
  'James Mattis': {
    role: 'Board Member • Gen. USMC',
    org: 'Theranos Board',
    short: 'Gen. James Mattis',
    photo: 'avatars/james_mattis.jpg',
    gradient: 'from-slate-700 to-slate-900',
    importance: 8,
  },
  'General James Mattis': {
    role: 'Board Member • Gen. USMC',
    org: 'Theranos Board',
    short: 'Gen. James Mattis',
    photo: 'avatars/james_mattis.jpg',
    gradient: 'from-slate-700 to-slate-900',
    importance: 8,
  },
  'Gen. James Mattis': {
    role: 'Board Member • Gen. USMC',
    org: 'Theranos Board',
    short: 'Gen. James Mattis',
    photo: 'avatars/james_mattis.jpg',
    gradient: 'from-slate-700 to-slate-900',
    importance: 8,
  },
  'David Boies': {
    role: 'Special Counsel & Board Member',
    org: 'Boies Schiller Flexner',
    short: 'David Boies',
    photo: 'avatars/david_boies.jpg',
    gradient: 'from-slate-800 to-indigo-950',
    importance: 9,
  },
  'George Shultz': {
    role: 'Board Member • Former SecState',
    org: 'Theranos Board',
    short: 'George Shultz',
    photo: 'avatars/george_shultz.jpg',
    gradient: 'from-slate-800 to-slate-950',
    importance: 10,
  },
  'William J. Perry': {
    role: 'Board Member • Former SecDefense',
    org: 'Theranos Board',
    short: 'William J. Perry',
    photo: 'avatars/william_perry.jpg',
    gradient: 'from-slate-800 to-blue-950',
    importance: 11,
  },
  'Henry Kissinger': {
    role: 'Board Member • Former SecState',
    org: 'Theranos Board',
    short: 'Henry Kissinger',
    photo: 'avatars/henry_kissinger.jpg',
    gradient: 'from-slate-800 to-amber-950',
    importance: 12,
  },
  'Sam Nunn': {
    role: 'Board Member • Former US Senator',
    org: 'Theranos Board',
    short: 'Sam Nunn',
    photo: 'avatars/sam_nunn.jpg',
    gradient: 'from-slate-800 to-indigo-900',
    importance: 13,
  },
  'William Foege': {
    role: 'Board Member • Former CDC Director',
    org: 'Theranos Board',
    short: 'Dr. William Foege',
    photo: 'avatars/william_foege.jpg',
    gradient: 'from-teal-800 to-slate-900',
    importance: 14,
  },
  'Channing Robertson': {
    role: 'Board Member • Stanford ChE Prof.',
    org: 'Theranos Board & Technical Advisor',
    short: 'Prof. Channing Robertson',
    photo: 'avatars/channing_robertson.png',
    gradient: 'from-red-800 to-slate-900',
    importance: 15,
  },
  'Riley Bechtel': {
    role: 'Board Member • Bechtel Chairman',
    org: 'Theranos Board',
    short: 'Riley Bechtel',
    photo: 'avatars/riley_bechtel.jpg',
    gradient: 'from-slate-700 to-slate-900',
    importance: 15,
  },
  'John Carreyrou': {
    role: 'Investigative Reporter',
    org: 'Wall Street Journal',
    short: 'John Carreyrou',
    photo: 'avatars/john_carreyrou.jpg',
    gradient: 'from-slate-700 to-slate-900',
    importance: 16,
  },
  'Joseph Rago / The Wall Street Journal': {
    role: 'Editorial Board Member & Journalist',
    org: 'The Wall Street Journal',
    short: 'Joseph Rago (WSJ)',
    photo: 'avatars/joseph_rago.jpg',
    gradient: 'from-amber-700 to-slate-900',
    importance: 16,
  },
  'Joseph Rago': {
    role: 'Editorial Board Member & Journalist',
    org: 'The Wall Street Journal',
    short: 'Joseph Rago (WSJ)',
    photo: 'avatars/joseph_rago.jpg',
    gradient: 'from-amber-700 to-slate-900',
    importance: 16,
  },
  'Ian Gibbons': {
    role: 'Chief Scientist',
    org: 'Theranos R&D',
    short: 'Dr. Ian Gibbons',
    photo: 'avatars/ian_gibbons.jpg',
    gradient: 'from-teal-800 to-slate-900',
    importance: 17,
  },
  'Dr. Adam Rosendorff': {
    role: 'CLIA Laboratory Director (2013–2014)',
    org: 'Normandy CLIA Lab',
    short: 'Dr. Adam Rosendorff',
    photo: 'avatars/adam_rosendorff.jpg',
    gradient: 'from-teal-700 to-slate-900',
    importance: 17,
  },
  'Dr. Kingshuk Das': {
    role: 'CLIA Laboratory Director (2016)',
    org: 'Normandy CLIA Lab',
    short: 'Dr. Kingshuk Das',
    photo: 'avatars/kingshuk_das.jpg',
    gradient: 'from-teal-700 to-slate-900',
    importance: 17,
  },
  'Danise Yam': {
    role: 'Corporate Controller & VP Finance',
    org: 'Theranos Finance',
    short: 'Danise Yam',
    photo: 'avatars/danise_yam.jpg',
    gradient: 'from-indigo-700 to-slate-900',
    importance: 18,
  },
  'Daniel Edlin': {
    role: 'Project Manager • Office of CEO',
    org: 'CEO Office',
    short: 'Daniel Edlin',
    photo: 'avatars/daniel_edlin.jpg',
    gradient: 'from-sky-700 to-slate-900',
    importance: 19,
  },
  'Daniel Young': {
    role: 'VP • Assay Systems & R&D',
    org: 'Assay Systems',
    short: 'Dr. Daniel Young',
    photo: 'avatars/daniel_young.jpg',
    gradient: 'from-violet-700 to-slate-900',
    importance: 20,
  },
  'Bryan Tolbert': {
    role: 'VP • Finance & Investor Relations',
    org: 'Theranos Finance',
    short: 'Bryan Tolbert',
    photo: 'avatars/bryan_tolbert.jpg',
    gradient: 'from-blue-700 to-slate-900',
    importance: 20,
  },
  'Sandhya Kaippa': {
    role: 'Clinical Laboratory Scientist',
    org: 'Normandy CLIA Lab',
    short: 'Sandhya Kaippa',
    gradient: 'from-fuchsia-700 to-slate-900',
    importance: 21,
  },
  'Heather King': {
    role: 'General Counsel',
    org: 'Theranos Legal',
    short: 'Heather King',
    photo: 'avatars/heather_king.jpg',
    gradient: 'from-amber-700 to-slate-900',
    importance: 22,
  },
  'Gary Frenzel': {
    role: 'VP • Assay Systems',
    org: 'Theranos R&D',
    short: 'Gary Frenzel',
    gradient: 'from-emerald-700 to-slate-900',
    importance: 22,
  },
  'Christian Holmes': {
    role: 'Commercial Operations Director',
    org: 'Theranos Operations',
    short: 'Christian Holmes',
    photo: 'avatars/christian_holmes.jpg',
    gradient: 'from-blue-700 to-slate-900',
    importance: 23,
  },
  'Sukhdev Bainiwal': {
    role: 'Lead Software Engineer (LIS)',
    org: 'Software Systems',
    short: 'Sukhdev Bainiwal',
    photo: 'avatars/sukhdev_bainiwal.jpg',
    gradient: 'from-cyan-700 to-slate-900',
    importance: 24,
  },
  'Dr. Donald Tschirhart': {
    role: 'Interim CLIA Laboratory Director',
    org: 'Normandy Lab Oversight',
    short: 'Dr. Donald Tschirhart',
    gradient: 'from-orange-700 to-slate-900',
    importance: 25,
  },
  'Patty Haworth': {
    role: 'Director • Retail Clinical Operations',
    org: 'Walgreens Partnership Ops',
    short: 'Patty Haworth',
    gradient: 'from-teal-700 to-slate-900',
    importance: 25,
  },
  'Surekha Gangakhedkar': {
    role: 'VP • Assay Systems Manager',
    org: 'Assay Operations',
    short: 'Surekha Gangakhedkar',
    photo: 'avatars/surekha_gangakhedkar.jpg',
    gradient: 'from-purple-700 to-slate-900',
    importance: 26,
  },
  'Laura Fogelman': {
    role: 'VP • Communications & Media Relations',
    org: 'Theranos PR',
    short: 'Laura Fogelman',
    photo: 'avatars/laura_fogelman.jpg',
    gradient: 'from-rose-700 to-slate-900',
    importance: 26,
  },
  'Sharada Sivaraman': {
    role: 'Clinical Assay Scientist',
    org: 'Validation Team',
    short: 'Sharada Sivaraman',
    gradient: 'from-rose-700 to-slate-900',
    importance: 27,
  },
  'Jeffrey Blickman': {
    role: 'Outside Regulatory Counsel',
    org: 'Reed Smith LLP',
    short: 'Jeffrey Blickman',
    photo: 'avatars/jeffrey_blickman.jpg',
    gradient: 'from-indigo-700 to-slate-900',
    importance: 27,
  },
  'Arun Mantena': {
    role: '409A Valuation Manager',
    org: 'Aranca Valuation Services',
    short: 'Arun Mantena',
    photo: 'avatars/arun_mantena.jpg',
    gradient: 'from-emerald-700 to-slate-900',
    importance: 28,
  },
  'Scott Marmer': {
    role: 'Corporate Counsel',
    org: 'Theranos Legal',
    short: 'Scott Marmer',
    photo: 'avatars/scott_marmer.jpg',
    gradient: 'from-slate-700 to-slate-900',
    importance: 28,
  },
  'Craig Lipset': {
    role: 'Head of Clinical Innovation',
    org: 'Pfizer',
    short: 'Craig Lipset',
    photo: 'avatars/craig_lipset.jpg',
    gradient: 'from-blue-700 to-slate-900',
    importance: 21,
  },
  'Theranos Investors': {
    role: 'Series C & Partner Shareholders',
    org: 'Investor Syndicate',
    short: 'Theranos Investors',
    gradient: 'from-purple-700 to-slate-900',
    importance: 29,
  },
  'Roger Parloff': {
    role: 'Journalist & Legal Editor',
    org: 'Fortune Magazine',
    short: 'Roger Parloff',
    gradient: 'from-blue-700 to-slate-900',
    importance: 20,
  },
  'Investigative Journalist': {
    role: 'Audio Interviewer',
    org: 'Press Interview',
    short: 'Interviewer',
    gradient: 'from-slate-700 to-slate-900',
    importance: 30,
  },
  'Craig Hall': {
    role: 'Partner & Audio Participant',
    org: 'Hall Financial Group',
    short: 'Craig Hall',
    gradient: 'from-indigo-700 to-slate-900',
    importance: 28,
  },
  'Unidentified Speaker': {
    role: 'Participant',
    org: 'Trial Audio Exhibit',
    short: 'Participant',
    gradient: 'from-slate-700 to-slate-900',
    importance: 30,
  },
  'Investor Questioner': {
    role: 'Prospective Institutional Investor',
    org: 'Dec 2013 Investor Call',
    short: 'Investor Questioner',
    gradient: 'from-purple-700 to-slate-900',
    importance: 30,
  },
  'Larry Gertis': {
    role: 'Call Participant • Investor',
    org: 'Dec 2013 Investor Call',
    short: 'Larry Gertis',
    gradient: 'from-purple-700 to-slate-900',
    importance: 30,
  },
  'Investor / Operator': {
    role: 'Call Moderator & Investor Q&A',
    org: 'Dec 2013 Investor Call',
    short: 'Call Moderator',
    gradient: 'from-purple-700 to-slate-900',
    importance: 30,
  },
  'Aranca Valuation Services': {
    role: 'Independent 409A Valuation Firm',
    org: 'Financial Appraiser',
    short: 'Aranca Valuation',
    gradient: 'from-emerald-700 to-slate-900',
    importance: 30,
  },
  'Theranos Assay Systems': {
    role: 'Assay R&D Division',
    org: 'Theranos, Inc.',
    short: 'Theranos Assay Systems',
    gradient: 'from-teal-700 to-slate-900',
    importance: 30,
  },
  'Theranos, Inc.': {
    role: 'Corporate Entity',
    org: 'Palo Alto Headquarters',
    short: 'Theranos, Inc.',
    gradient: 'from-slate-800 to-slate-950',
    importance: 30,
  },
};

export const DEFAULT_GRADIENTS = [
  'from-slate-700 to-slate-900',
  'from-teal-700 to-slate-900',
  'from-indigo-700 to-slate-900',
  'from-rose-700 to-slate-900',
  'from-amber-700 to-slate-900',
];

export function getInitials(name: string): string {
  const clean = name
    .replace(/^(?:Dr\.|Adm\.|Gen\.|General|Prof\.)\s+/i, '')
    .replace(/\s*\/.*$/, '')
    .trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '??';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function getDefaultActorGradient(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return DEFAULT_GRADIENTS[Math.abs(hash) % DEFAULT_GRADIENTS.length];
}

const runtimeActorCatalog = new Map<string, ActorProfileMeta>();

function seedRuntimeCatalog(): void {
  for (const [rawKey, known] of Object.entries(KNOWN_ACTORS)) {
    const name = rawKey.trim();
    const meta: ActorProfileMeta = {
      name,
      shortName: known.short,
      initials: getInitials(name),
      role: known.role,
      organization: known.org,
      photo: known.photo ? resolveBlobUrl(known.photo) : undefined,
      importance: known.importance,
      gradient: known.gradient,
      ringColor: 'ring-slate-900',
      accentColor: '#0f172a',
    };
    runtimeActorCatalog.set(name.toLowerCase(), meta);
  }
}

seedRuntimeCatalog();

/**
 * Hydrates the in-memory actor profile lookup table from rows returned by the `actors` DB table.
 */
export function hydrateActorProfilesFromDb(
  rows: Array<Partial<ActorProfileMeta> & Partial<ActorAccountSummary> & { name: string }> | undefined
): void {
  if (!rows || rows.length === 0) return;
  for (const row of rows) {
    if (!row.name) continue;
    const name = cleanActorName(row.name);
    const key = (row.actorKey || name).toLowerCase();
    const existing = runtimeActorCatalog.get(key) || runtimeActorCatalog.get(name.toLowerCase());
    const rawPhoto = row.photo ?? existing?.photo;
    const resolvedPhoto = rawPhoto
      ? rawPhoto.startsWith('http://') || rawPhoto.startsWith('https://')
        ? rawPhoto
        : resolveBlobUrl(rawPhoto)
      : undefined;
    const meta: ActorProfileMeta = {
      name,
      shortName: row.shortName || existing?.shortName || name,
      initials: row.initials || existing?.initials || getInitials(name),
      role: row.role || existing?.role || 'Trial Custodian / Witness',
      organization: row.organization || existing?.organization || 'Theranos Admitted Exhibit',
      photo: resolvedPhoto,
      importance: row.importance ?? existing?.importance ?? 99,
      gradient: row.gradient || existing?.gradient || getDefaultActorGradient(name),
      ringColor: row.ringColor || existing?.ringColor || 'ring-slate-900',
      accentColor: row.accentColor || existing?.accentColor || '#0f172a',
    };
    runtimeActorCatalog.set(key, meta);
    runtimeActorCatalog.set(name.toLowerCase(), meta);
  }
}

export function getActorProfile(rawName: string): ActorProfileMeta {
  const name = cleanActorName(rawName);
  const fromCatalog = runtimeActorCatalog.get(name.toLowerCase());
  if (fromCatalog) {
    return {
      ...fromCatalog,
      name,
    };
  }

  const initials = getInitials(name);
  const grad = getDefaultActorGradient(name);

  return {
    name,
    shortName: name,
    initials,
    role: 'Trial Custodian / Witness',
    organization: 'Theranos Admitted Exhibit',
    importance: 99,
    gradient: grad,
    ringColor: 'ring-slate-900',
    accentColor: '#0f172a',
  };
}

