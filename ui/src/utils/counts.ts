/**
 * Vocabulary used across the UI and API (see README "Glossary"):
 *
 * - **Record**  - one extracted evidence item (`RawEvidenceItem`): one email, one text message, one
 *                 page of a document. This is the unit every headline number counts.
 * - **Card**    - what the timeline renders (`TimelineCard`). Usually 1 record = 1 card, but chat
 *                 messages close in time are grouped into one session card (`message_count` records).
 * - **Exhibit** - the source trial document (`provenance.exhibit`, e.g. "Trial Exh. 5387A"). One exhibit
 *                 yields many records and therefore many cards.
 */
export interface CountSummary {
  records: number;
  cards: number;
  exhibits: number;
}

export const EMPTY_COUNTS: CountSummary = { records: 0, cards: 0, exhibits: 0 };

export function pluralize(n: number, singular: string, plural = `${singular}s`): string {
  return n === 1 ? singular : plural;
}

/** "3,044 cards from 210 exhibits" - the breakdown shown in tooltips next to a record total. */
export function describeCounts(c: CountSummary): string {
  return `${c.cards.toLocaleString()} ${pluralize(c.cards, 'card')} from ${c.exhibits.toLocaleString()} ${pluralize(
    c.exhibits,
    'exhibit'
  )}`;
}
