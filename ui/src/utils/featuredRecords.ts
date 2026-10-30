import type { FeaturedInfo } from '../types';

/**
 * Editorial shortlist of the most notable records in the corpus, shown by default on the front page.
 *
 * Entries are deliberately NOT keyed by `cards.id`: those ids embed the extracted timestamp and page,
 * which change whenever an exhibit is re-extracted or re-synced. Instead each entry names the source
 * `exhibit` plus a short, distinctive `match` phrase taken from the record's own text (lowercase, plain
 * ASCII punctuation, compared against the card's search text). Whatever card currently carries that
 * phrase in that exhibit is the one featured, so the list survives a refetch with no edits.
 *
 * Titles, quotes and dates always come from the database; only the framing below lives here.
 * `why` must stay faithful to what the record itself says: it explains context, it adds no claims.
 *
 * After a refetch, `bun run featured:check` (also run at the end of `bun run db:sync`) reports any
 * entry that no longer resolves so its `match` can be updated.
 */
export interface FeaturedRecordDef {
  /** Normalized exhibit name, e.g. `Trial Exh. 1049`. */
  exhibit: string;
  /** Lowercase phrase that appears in the target record's text within that exhibit. */
  match: string;
  headline: string;
  why: string;
}

export const FEATURED_RECORDS: readonly FeaturedRecordDef[] = [
  {
    exhibit: 'Trial Exh. 0939',
    match: 'siemens assays were programmed before the open channel',
    headline: 'Keeping Theranos assays out of the Siemens rep’s sight',
    why: 'Holmes and the lab director agree to program the Siemens assays first so the Siemens technical rep sees nothing proprietary, and to monitor the rep’s access.',
  },
  {
    exhibit: 'Trial Exh. 1049',
    match: 'significant negative bias exists for glucose',
    headline: 'Lab director warns the launch is not ready',
    why: 'Days before the Walgreens launch, the lab director flags a significant negative glucose bias and operational concerns. Management’s reply is to use Siemens chemistry and cap daily samples.',
  },
  {
    exhibit: 'Trial Exh. 5438',
    match: 'should not use the word unrivaled in accuracy',
    headline: '“Unrivaled in accuracy”, edited out of the website',
    why: 'Holmes tells the team not to use the phrase, days before launch. The public marketing copy and the private data point in different directions.',
  },
  {
    exhibit: 'Trial Exh. 3981',
    match: 'claim about proficiency testing could misleadingly imply',
    headline: 'Lawyers flag misleading website claims the night before launch',
    why: 'Outside counsel warns that the proficiency-testing and CLIA claims could mislead readers. The comments are then forwarded around internally.',
  },
  {
    exhibit: 'Trial Exh. 1106',
    match: 'when someone you care about gets really sick',
    headline: 'The Wall Street Journal profile that made the myth',
    why: 'The glowing launch-week profile. It is the public story the private records on this page keep contradicting.',
  },
  {
    exhibit: 'Trial Exh. 4005',
    match: 'golden share',
    headline: 'Board hands Holmes a “golden share”',
    why: 'High-vote shares plus a Holmes/Balwani executive committee with delegated board authority. This is how control of the company was locked in.',
  },
  {
    exhibit: 'Trial Exh. 1240',
    match: 'areas in which we are currently not compliant in terms of clia law',
    headline: 'Lab director lists where the lab breaks CLIA law',
    why: 'Missing specificity studies and no upper reportable range. Balwani’s reply asks why nobody raised it sooner, and then pushes to finish the paperwork.',
  },
  {
    exhibit: 'Trial Exh. 1240',
    match: 'we have not established the upper end',
    headline: '“As of today, we are in violation of this standard”',
    why: 'An internal admission, mid-thread, that a federal lab requirement has not been met while patient testing is running.',
  },
  {
    exhibit: 'Trial Exh. 4047',
    match: 'path for walking the auditors',
    headline: 'Planning the auditors’ walking path',
    why: 'Holmes asks that the route used to walk auditors through the lab avoid areas that cannot be accessed, modeled on how the NY inspector was handled.',
  },
  {
    exhibit: 'Trial Exh. 1323',
    match: 'qcs are still failing',
    headline: 'QC keeps failing, even with the “corrected” range',
    why: 'Quality-control checks fail again after a bias-corrected range is applied. The employee suspects a spreadsheet error rather than the instrument.',
  },
  {
    exhibit: 'Trial Exh. 1348-2',
    match: 'less than 5% variance on our test',
    headline: '“Less than 5% variance”, pitched to investors',
    why: 'Investor-call audio with Holmes touting Theranos variance against a claimed 60% for conventional labs. Compare with the QC failures from the same weeks.',
  },
  {
    exhibit: 'Trial Exh. 1525',
    match: 'possibly considered outliers',
    headline: 'Deleting data points to make QC pass',
    why: 'When a rerun still fails, the lab director notes that dropping possible outliers would let the QC pass. The reply allows deleting up to 2 of 6 points.',
  },
  {
    exhibit: 'Trial Exh. 7421',
    match: 'questions about our elisa validations',
    headline: 'Tyler Shultz questions the validation reports',
    why: 'A junior employee asks how the validation numbers were calculated and whether the assays are truly better than predicate methods. Balwani’s replies shape the messaging.',
  },
  {
    exhibit: 'Trial Exh. 1587',
    match: '3.5 readers to avoid this week include',
    headline: 'The list of bad readers to avoid',
    why: 'An internal email names the bad 3.0 readers and the 3.5 readers to avoid that week. A colleague pushes to have failing readers announced to the whole team.',
  },
  {
    exhibit: 'Trial Exh. 4127',
    match: 'values are frequently above 5.2 mm',
    headline: 'About 20% of potassium results flag high',
    why: 'The lab director estimates around 20% of nanotainer potassium values flag above the reference range, after a physician said he does not trust the test.',
  },
  {
    exhibit: 'Trial Exh. 4189',
    match: 'please do not put any comment/note on the result report',
    headline: 'No note on the report when results are voided',
    why: 'Per Holmes’s request, reports must not mention voided CO2 values. Customer service gets scripted wording for doctors who call.',
  },
  {
    exhibit: 'Trial Exh. 3527',
    match: '$100m, $200m, $300m and $500m',
    headline: '$500M revenue projected for 2018',
    why: 'The 409A valuation inputs: roughly $100M to $500M a year for 2015 to 2018. Compare with the revenue reality in the other tracks.',
  },
  {
    exhibit: 'Trial Exh. 2327',
    match: 'any blood results',
    headline: 'Rupert Murdoch: “Any blood results?”',
    why: 'Invited to invest after a visit, Murdoch asks whether his blood results are in.',
  },
  {
    exhibit: 'Trial Exh. 5387D',
    match: 'phenomenal cramer story',
    headline: 'Holmes and Balwani on the fingerstick “key point”',
    why: 'Private texts the night after a TV appearance: “Got to get more assays on fingerstick.”',
  },
  {
    exhibit: 'Trial Exh. 5387H',
    match: 'open and receptive - tried to make point',
    headline: 'Texts on the FDA inspection',
    why: 'Holmes debriefs Balwani on how an FDA meeting went and how the company’s FDA position was presented.',
  },
  {
    exhibit: 'Trial Exh. 5408',
    match: 'john carreyrou has been contacting members of the board',
    headline: 'Board told to stay away from John Carreyrou',
    why: 'Company counsel warns directors about a Wall Street Journal reporter and calls his story defamatory.',
  },
  {
    exhibit: 'Trial Exh. 5387D',
    match: 'our clia lab failed mpv pt all 5 levels',
    headline: '“Our CLIA lab failed”, right after the WSJ exposé',
    why: 'Balwani texts Holmes that the lab failed a proficiency test on all 5 levels and that partners have gone quiet. “It is going to be a very difficult 12 months.”',
  },
  {
    exhibit: 'Trial Exh. 4621a',
    match: 'immediate jeopardy to patient health and safety',
    headline: 'CMS: immediate jeopardy to patient safety',
    why: 'The regulator’s notice that the lab fails CLIA conditions and poses immediate jeopardy to patient health and safety.',
  },
];

export interface FeaturedCandidate {
  /** Index into `FEATURED_RECORDS` this candidate matched. */
  k: number;
  id: string;
  start_time_utc: string;
  title: string;
  anchor_quote: string | null;
}

/**
 * Picks one card per featured entry from the cards that matched it. A card whose own title or quote
 * contains the phrase beats one that merely quotes it (e.g. a forward); remaining ties go to the
 * earliest card, then the lowest id, so the choice is deterministic across syncs.
 */
export function pickFeaturedCards(candidates: readonly FeaturedCandidate[]): Map<number, FeaturedCandidate> {
  const best = new Map<number, { c: FeaturedCandidate; score: number }>();
  for (const c of candidates) {
    const phrase = FEATURED_RECORDS[c.k]?.match.toLowerCase();
    if (!phrase) continue;
    const own = `${c.title}\n${c.anchor_quote ?? ''}`.toLowerCase().includes(phrase);
    const score = own ? 0 : 1;
    const cur = best.get(c.k);
    const better =
      !cur ||
      score < cur.score ||
      (score === cur.score &&
        (c.start_time_utc < cur.c.start_time_utc ||
          (c.start_time_utc === cur.c.start_time_utc && c.id < cur.c.id)));
    if (better) best.set(c.k, { c, score });
  }
  return new Map([...best].map(([k, v]) => [k, v.c]));
}

export function toFeaturedInfo(k: number): FeaturedInfo {
  const r = FEATURED_RECORDS[k];
  return { headline: r.headline, why: r.why, rank: k + 1 };
}
