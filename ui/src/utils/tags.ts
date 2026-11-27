import type { DeckFilterOptions } from '../types';

/** Upper bound on tags in one filter so a hand-crafted URL can't build an unbounded `IN (...)` list. */
export const MAX_SELECTED_TAGS = 12;

/**
 * Lab and science topics pinned at the top of the Topics filter, in display order. These cover the
 * technical record (QC data, validation reports, proficiency testing, inspection findings, devices).
 * Tags absent from the live corpus are skipped when the list renders.
 */
export const LAB_SCIENCE_TAGS: readonly string[] = [
  'qc-failure',
  'accuracy-issues',
  'validation',
  'proficiency-testing',
  'lab-operations',
  'lab_variance',
  'dilution',
  'microsampling',
  'edison',
  'minilab',
  'siemens',
  'clia',
  'cms',
  'fda',
];

/** Lowercases, trims, dedupes and caps a list of raw tag values. */
export function normalizeTags(values: Iterable<string | null | undefined>): string[] {
  const out: string[] = [];
  for (const v of values) {
    const t = (v ?? '').trim().toLowerCase();
    if (t && !out.includes(t)) out.push(t);
    if (out.length >= MAX_SELECTED_TAGS) break;
  }
  return out;
}

/** The selected tags of a filter set, accepting both `selectedTags` and the legacy single `selectedTag`, sorted. */
export function selectedTagKeys(options: Pick<DeckFilterOptions, 'selectedTags' | 'selectedTag'>): string[] {
  const list =
    options.selectedTags && options.selectedTags.length > 0
      ? options.selectedTags
      : options.selectedTag
      ? [options.selectedTag]
      : [];
  return normalizeTags(list).sort();
}
