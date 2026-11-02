import { cleanActorName } from './formatters';
import { getActorProfile, type ActorProfileMeta } from './actorProfiles';

export interface ActorQuote {
  quote: string;
  context: string;
  date?: string;
  source?: string;
}

export interface ActorWikiEntry {
  slug: string;
  name: string;
  canonicalName: string;
  aliases: string[];
  role: string;
  organization: string;
  category:
    | 'Executive'
    | 'Board Member'
    | 'Whistleblower'
    | 'Key Witness'
    | 'Legal & Regulatory'
    | 'Journalist'
    | 'Partner'
    | 'Scientist & Staff';
  photo?: string;
  gradient?: string;
  initials: string;
  born?: string;
  died?: string;
  education?: string;
  tenure?: string;
  trialStatus?: string;
  criminalVerdict?: string;
  sentence?: string;
  currentStatus?: string;
  courtCase?: string;
  summary: string;
  biography: string;
  keyAchievements: string[];
  theranosHistory: string;
  downfallAndScandal?: string;
  trialAndLegal?: string;
  famousQuotes?: ActorQuote[];
  keyExhibits?: string[];
}

const runtimeWikiCatalog = new Map<string, ActorWikiEntry>();

/**
 * Hydrates runtime wiki catalog from database rows.
 * Database entries are the authoritative source of truth.
 */
export function hydrateActorWikiFromDb(entries: ActorWikiEntry[]): void {
  for (const entry of entries) {
    if (!entry || !entry.slug) continue;
    runtimeWikiCatalog.set(entry.slug.toLowerCase(), entry);
    if (entry.name) runtimeWikiCatalog.set(entry.name.toLowerCase(), entry);
    if (entry.canonicalName) runtimeWikiCatalog.set(entry.canonicalName.toLowerCase(), entry);
    for (const alias of entry.aliases || []) {
      runtimeWikiCatalog.set(alias.toLowerCase(), entry);
    }
  }
}

export function resetActorWikiRuntimeCatalog(): void {
  runtimeWikiCatalog.clear();
}

/**
 * Finds a matching entry in the runtime catalog (hydrated from the database).
 */
function findCatalogEntry(rawName: string): ActorWikiEntry | null {
  if (!rawName || !rawName.trim()) return null;
  const clean = cleanActorName(rawName).trim();
  const lower = clean.toLowerCase();

  // 1. Direct key match (by lowercase name, canonical name, slug, or registered alias)
  if (runtimeWikiCatalog.has(lower)) {
    return runtimeWikiCatalog.get(lower)!;
  }

  // 2. Exact match against entry fields
  for (const entry of runtimeWikiCatalog.values()) {
    if (
      entry.slug.toLowerCase() === lower ||
      entry.canonicalName.toLowerCase() === lower ||
      entry.name.toLowerCase() === lower ||
      (entry.aliases && entry.aliases.some((a) => a.toLowerCase() === lower))
    ) {
      return entry;
    }
  }

  // 3. Multi-token match against entry canonical name and aliases
  const lowerTokens = lower.split(/[^a-z0-9]+/).filter(Boolean);
  if (lowerTokens.length > 0) {
    for (const entry of runtimeWikiCatalog.values()) {
      const canonTokens = entry.canonicalName.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
      const nameMatches = canonTokens.filter((t) => lowerTokens.includes(t));
      if (nameMatches.length >= 2 || (nameMatches.length === 1 && canonTokens.length === 1)) {
        return entry;
      }
      for (const alias of entry.aliases || []) {
        const aliasTokens = alias.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
        const aliasMatches = aliasTokens.filter((t) => lowerTokens.includes(t));
        if (
          aliasMatches.length >= 2 ||
          (aliasMatches.length === 1 && aliasTokens.length === 1 && aliasTokens[0].length > 4)
        ) {
          return entry;
        }
      }
    }
  }

  return null;
}

/**
 * Returns true only if there is a specific historical dossier entry for this actor
 * in the database-hydrated runtime catalog, rather than a generic fallback.
 */
export function hasSpecificActorWiki(rawName: string): boolean {
  return findCatalogEntry(rawName) !== null;
}

export const hasActorWikiData = hasSpecificActorWiki;

/**
 * Finds the matching wiki entry from the database catalog,
 * or builds a graceful generic fallback entry if not present in the database.
 */
export function getActorWikiData(rawName: string): ActorWikiEntry {
  const match = findCatalogEntry(rawName);
  if (match) {
    return match;
  }

  const clean = cleanActorName(rawName).trim();
  const profile: ActorProfileMeta = getActorProfile(clean);
  const slug = clean
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

  return {
    slug,
    name: profile.name,
    canonicalName: profile.name,
    aliases: [clean, profile.shortName],
    role: profile.role || 'Trial Custodian / Witness',
    organization: profile.organization || 'Theranos Admitted Exhibit Record',
    category: 'Scientist & Staff',
    photo: profile.photo,
    gradient: profile.gradient,
    initials: profile.initials,
    summary: `${profile.name} is documented as an involved custodian, recipient, or participant in the official courtroom exhibits admitted during the Theranos federal trials (*U.S. v. Holmes* and *U.S. v. Balwani*).`,
    biography: `${profile.name} participated in operational communications, laboratory testing, clinical oversight, or commercial initiatives at Theranos, Inc. Evidence bearing their name was admitted into the public record under Bates-numbered exhibits by the United States Department of Justice.`,
    keyAchievements: [
      `Key correspondent in official U.S. District Court admitted evidentiary records.`,
      `Affiliated with ${profile.organization} as ${profile.role}.`,
    ],
    theranosHistory: `Appears across multiple internal emails, memoranda, assay records, or trial chat logs admitted into federal evidence during courtroom proceedings.`,
    downfallAndScandal: `Following federal regulatory sanctions and criminal indictments in 2018, historical internal correspondence from ${profile.name} was produced pursuant to federal subpoenas and admitted into the public trial record.`,
    trialAndLegal: `Appears in trial records associated with United States v. Elizabeth A. Holmes (Case No. 5:18-cr-00258-EJD) in the Northern District of California.`,
    famousQuotes: [],
  };
}
