import type { TimelineCard } from '../types';

/**
 * Data-driven "most notable record" ranking.
 *
 * Nothing here names a specific record, exhibit or card id. Every card is scored from what the
 * pipeline already stores about it, and the best-scoring, most varied cards are flagged. The result is
 * persisted in the `featured_cards` table at ingest/sync time (see `scripts/lib/ingest.ts` and `scripts/pg-sync.ts`),
 * so re-extracting or refetching the exhibits simply re-ranks the corpus with no list to maintain.
 *
 * Signals:
 *  1. What the record's own quote says (admissions, instructions to conceal, regulator findings).
 *     At least one is required: the extractor's tags alone are too noisy to qualify a record.
 *  2. Topic tags the extractor assigned that mark conflict (`whistleblower`, `qc-failure`, ...).
 *  3. Tag rarity: a tag carried by few cards says more than `lab-operations` (1,500 cards). Computed
 *     from the corpus itself, so it adapts as exhibits are added.
 *  4. Who is speaking and how it was said (principals, long private chats, recordings).
 */

export type ScorableCard = Pick<
  TimelineCard,
  'id' | 'track' | 'channel' | 'title' | 'anchor_quote' | 'anchor_actor' | 'tags' | 'start_time_utc' | 'message_count'
> & { provenance: { exhibit: string } };

/** Tags that mark conflict, concern or consequence. Weight is how much each adds. */
export const CONFLICT_TAGS: Record<string, number> = {
  whistleblower: 5,
  'qc-failure': 6,
  'accuracy-issues': 6,
  'fingerstick-claims': 5,
  // The jury asked to hear these again; being a trial exhibit alone says little, so it only nudges.
  jury_requested: 2,
  jury_evidence: 1,
};

/** Tags whose cards are only notable on the regulatory track (enforcement, not routine filings). */
const REGULATORY_TAGS = new Set(['cms', 'fda', 'clia', 'regulatory']);

interface Phrase {
  id: string;
  label: string;
  weight: number;
  pattern: RegExp;
  tracks?: ScorableCard['track'][];
  /** Match the quote only; titles are editorial and can name a document without saying what it found. */
  quoteOnly?: boolean;
}

/** What a record says, matched against its own quote or title only (never the surrounding thread). */
export const PHRASES: Phrase[] = [
  {
    id: 'admission',
    label: 'Internal admission',
    weight: 7,
    tracks: ['private_reality'],
    pattern:
      /\b(we are in violation|not compliant|non-?compliance|qcs? (are |is )?still fail\w*|still failed|failed (mpv|all \d)|lab failed|significant negative bias|concerns about (our )?(launch|readiness)|do(es)? not trust our|bad (3\.0|3\.5) readers|readers to avoid|violations?)\b/i,
  },
  {
    id: 'concealment',
    label: 'Concealment',
    weight: 9,
    pattern:
      /\b(nothing proprietary|do not put any comment|path for walking the auditors|avoid areas that cannot|secretly deploys?|hide (the |any )?(voided )?results?|off-?record)\b/i,
  },
  {
    id: 'altered-results',
    label: 'Altering results',
    weight: 9,
    pattern: /\b(delete (the )?(point|data point)|repeat and delete|exclude the data point|outliers?\b.*\bqc\b|qc\b.*\boutliers?|voided (co2|results?))\b/i,
  },
  {
    id: 'regulator',
    label: 'Regulator action',
    weight: 9,
    tracks: ['regulatory'],
    quoteOnly: true,
    pattern: /\b(immediate jeopardy|imposition of sanctions|not in compliance with all|revocation|cease and desist)\b/i,
  },
  {
    id: 'misleading',
    label: 'Claim at odds with the data',
    weight: 8,
    pattern: /\b(unrivaled (in )?accuracy|misleadingly|could mislead|less than 5% variance|60% (lab )?variance|10 to 30 times less)\b/i,
  },
  {
    id: 'press',
    label: 'Press & reputation',
    weight: 6,
    pattern: /\b(carreyrou|defamatory|threatens? whistleblower)\b/i,
  },
  {
    id: 'control',
    label: 'Control of the company',
    weight: 7,
    pattern: /\b(golden share|high-vote shares?)\b/i,
  },
  {
    id: 'money',
    label: 'Investor money',
    weight: 5,
    pattern: /\$\s?\d[\d.,]*\s?(m|b|million|billion)\b/i,
  },
];

const PHRASE_IDS = new Set(PHRASES.map((p) => p.id));

export const REASON_LABELS: Record<string, string> = {
  ...Object.fromEntries(PHRASES.map((p) => [p.id, p.label])),
  conflict: 'Flagged as conflict',
  rare: 'Rare topic',
  enforcement: 'Regulatory enforcement',
};

/** Boilerplate that is never notable however alarming its words are. */
const NOISE =
  /\b(curriculum vitae|confidentiality (reminder|notice)|any disclosure, retransmission|custodian of records|certificate of (compliance|accreditation)|out of office|unsubscribe)\b/i;
const FORWARD = /^\s*(fwd?|fw|re):/i;
const PROCEDURAL = /\b(in case of|please (also )?include|please remember|reminder)\b/i;

export interface Notability {
  score: number;
  /** Reason ids that fired, strongest first. */
  reasons: string[];
  /** True when at least one real signal fired (tags/phrases), not just boosts. */
  eligible: boolean;
}

/** Document frequency of every tag across the corpus, used to weight rarity. */
export function tagFrequencies(cards: readonly Pick<ScorableCard, 'tags'>[]): { df: Map<string, number>; total: number } {
  const df = new Map<string, number>();
  for (const c of cards) for (const t of new Set(c.tags)) df.set(t, (df.get(t) ?? 0) + 1);
  return { df, total: Math.max(1, cards.length) };
}

export function scoreCard(card: ScorableCard, freq: { df: Map<string, number>; total: number }): Notability {
  const quote = card.anchor_quote ?? '';
  if (NOISE.test(card.title) || NOISE.test(quote)) return { score: 0, reasons: [], eligible: false };

  const fired: Array<{ id: string; weight: number }> = [];

  // 1. Conflict tags.
  let conflict = 0;
  for (const t of new Set(card.tags)) conflict += CONFLICT_TAGS[t] ?? 0;
  if (conflict > 0) fired.push({ id: 'conflict', weight: Math.min(conflict, 10) });

  // 2. Regulatory enforcement: regulator tags only count on the regulatory track.
  if (card.track === 'regulatory' && card.tags.some((t) => REGULATORY_TAGS.has(t))) {
    fired.push({ id: 'enforcement', weight: 2 });
  }

  // 3. What the record itself says.
  for (const p of PHRASES) {
    if (p.tracks && !p.tracks.includes(card.track)) continue;
    if (p.pattern.test(quote) || (!p.quoteOnly && p.pattern.test(card.title))) fired.push({ id: p.id, weight: p.weight });
  }

  // The extractor's tags are noisy (a routine QC schedule can carry `qc-failure`), so tags only amplify:
  // a record is eligible only when its own words trip a phrase signal.
  const eligible = fired.some((f) => PHRASE_IDS.has(f.id));
  let score = fired.reduce((sum, f) => sum + f.weight, 0);
  if (fired.length > 1) score += 2 * (fired.length - 1);

  if (eligible) {
    // 4. Rarity: mean information content of the card's tags, in bits relative to the corpus.
    const tags = [...new Set(card.tags)];
    if (tags.length > 0) {
      const bits = tags.map((t) => Math.log2(freq.total / (freq.df.get(t) ?? 1)));
      const rare = bits.reduce((a, b) => a + b, 0) / tags.length;
      if (rare >= 5) {
        score += Math.min(3, Math.round(rare / 3));
        fired.push({ id: 'rare', weight: 1 });
      }
    }
    if (/holmes|balwani/i.test(card.anchor_actor || '')) score += 2;
    if (card.channel === 'imessage' && card.message_count >= 15) score += 2;
    if (card.channel === 'audio') score += 2;
    if (quote.length >= 80) score += 1;
  }

  if (FORWARD.test(card.title)) score -= 3;
  if (PROCEDURAL.test(quote) && !fired.some((f) => ['concealment', 'altered-results', 'regulator'].includes(f.id))) score -= 4;
  if (quote.trim().length < 40) score -= 3;

  fired.sort((a, b) => b.weight - a.weight);
  return { score: Math.max(0, score), reasons: fired.map((f) => f.id), eligible };
}

export interface SelectOptions {
  count?: number;
  perMonth?: number;
  maxTrackShare?: number;
  minScore?: number;
}

export const DEFAULT_SELECT: Required<SelectOptions> = {
  count: 24,
  perMonth: 3,
  maxTrackShare: 0.75,
  minScore: 11,
};

export interface Scored extends Notability {
  id: string;
  exhibit: string;
  track: string;
  start_time_utc: string;
  /** Normalized title + opening of the quote; equal fingerprints are the same record. */
  fingerprint?: string;
  /** Normalized opening of the quote; guards against identical messages filed under different exhibits. */
  quoteFingerprint?: string;
}

/**
 * Picks the featured set: highest score first, subject to one card per source exhibit (a long thread
 * cannot take over), a per-month cap, and a cap on any one track, so the list spans the whole story.
 * Deterministic: ties break on earlier date, then id. Returns id -> 1-based chronological rank.
 */
export function selectFeatured(scored: readonly Scored[], options: SelectOptions = {}): Map<string, number> {
  const o = { ...DEFAULT_SELECT, ...options };
  const ranked = scored
    .filter((s) => s.eligible && s.score >= o.minScore)
    .sort((a, b) => b.score - a.score || a.start_time_utc.localeCompare(b.start_time_utc) || a.id.localeCompare(b.id));

  const chosen: Scored[] = [];
  const exhibits = new Set<string>();
  const seen = new Set<string>();
  const seenQuotes = new Set<string>();
  const months = new Map<string, number>();
  const tracks = new Map<string, number>();
  const trackCap = Math.max(1, Math.floor(o.count * o.maxTrackShare));

  for (const s of ranked) {
    if (chosen.length >= o.count) break;
    const month = s.start_time_utc.slice(0, 7);
    if (s.exhibit && exhibits.has(s.exhibit)) continue;
    // Same message filed under several exhibits, or the same title repeated across a chat series.
    if (s.fingerprint && seen.has(s.fingerprint)) continue;
    if (s.quoteFingerprint && seenQuotes.has(s.quoteFingerprint)) continue;
    if ((months.get(month) ?? 0) >= o.perMonth) continue;
    if ((tracks.get(s.track) ?? 0) >= trackCap) continue;
    chosen.push(s);
    if (s.exhibit) exhibits.add(s.exhibit);
    if (s.fingerprint) seen.add(s.fingerprint);
    if (s.quoteFingerprint) seenQuotes.add(s.quoteFingerprint);
    months.set(month, (months.get(month) ?? 0) + 1);
    tracks.set(s.track, (tracks.get(s.track) ?? 0) + 1);
  }

  chosen.sort((a, b) => a.start_time_utc.localeCompare(b.start_time_utc) || a.id.localeCompare(b.id));
  return new Map(chosen.map((s, i) => [s.id, i + 1]));
}

const fingerprint = (c: ScorableCard): string =>
  `${c.title}|${(c.anchor_quote ?? '').slice(0, 60)}`.toLowerCase().replace(/[^a-z0-9|]+/g, ' ').trim();

const quoteFingerprint = (c: ScorableCard): string | undefined => {
  const q = (c.anchor_quote ?? '').slice(0, 70).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  return q.length >= 30 ? q : undefined;
};

/** Scores a whole corpus; returns, for each featured card id, its chronological rank and reasons. */
export function rankFeatured(
  cards: readonly ScorableCard[],
  options: SelectOptions = {}
): Map<string, { rank: number; reasons: string[]; score: number }> {
  const freq = tagFrequencies(cards);
  const scored: Scored[] = cards.map((c) => ({
    ...scoreCard(c, freq),
    id: c.id,
    exhibit: c.provenance.exhibit,
    track: c.track,
    start_time_utc: c.start_time_utc,
    fingerprint: fingerprint(c),
    quoteFingerprint: quoteFingerprint(c),
  }));
  const ranks = selectFeatured(scored, options);
  const byId = new Map(scored.map((s) => [s.id, s]));
  return new Map(
    [...ranks].map(([id, rank]) => [id, { rank, reasons: byId.get(id)!.reasons, score: byId.get(id)!.score }])
  );
}
