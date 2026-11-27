import { isExhibitType } from './exhibitTypes';
import { normalizeTags } from './tags';

export type UrlTrack = 'all' | 'private_reality' | 'public_representation' | 'regulatory';

/** The filter state mirrored into the page URL so a filtered view can be shared as a link. */
export interface UrlFilters {
  search: string;
  track: UrlTrack;
  exhibitTypes: string[];
  tags: string[];
  actors: string[];
  dateRange: [string, string] | null;
}

/** Query keys owned by the filter state. Anything else in the URL (e.g. `card`) is left untouched. */
const FILTER_KEYS = ['q', 'track', 'type', 'tag', 'actor', 'from', 'to'] as const;

const TRACKS: readonly UrlTrack[] = ['private_reality', 'public_representation', 'regulatory'];
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const MAX_ACTORS = 20;
const MAX_SEARCH_LENGTH = 200;

export const EMPTY_URL_FILTERS: UrlFilters = {
  search: '',
  track: 'all',
  exhibitTypes: [],
  tags: [],
  actors: [],
  dateRange: null,
};

function uniq(values: string[]): string[] {
  return Array.from(new Set(values));
}

/** Reads filters from a query string (defaults to the current page). Invalid values are dropped. */
export function readFiltersFromUrl(search?: string): UrlFilters {
  if (search === undefined) {
    if (typeof window === 'undefined') return EMPTY_URL_FILTERS;
    search = window.location.search;
  }
  const params = new URLSearchParams(search);

  const track = params.get('track') as UrlTrack | null;
  const from = params.get('from');
  const to = params.get('to');
  let dateRange: [string, string] | null = null;
  if (from && to && MONTH_RE.test(from) && MONTH_RE.test(to)) {
    dateRange = from <= to ? [from, to] : [to, from];
  }

  return {
    search: (params.get('q') ?? '').slice(0, MAX_SEARCH_LENGTH),
    track: track && TRACKS.includes(track) ? track : 'all',
    exhibitTypes: uniq(params.getAll('type').map((t) => t.trim().toLowerCase()).filter(isExhibitType)),
    tags: normalizeTags(params.getAll('tag')),
    actors: uniq(params.getAll('actor').map((a) => a.trim()).filter(Boolean)).slice(0, MAX_ACTORS),
    dateRange,
  };
}

/** Returns `search` with the filter keys replaced by `filters`; other params keep their order and value. */
export function buildFilterSearch(filters: UrlFilters, search = ''): string {
  const params = new URLSearchParams(search);
  for (const key of FILTER_KEYS) params.delete(key);

  const q = filters.search.trim();
  if (q) params.set('q', q);
  if (filters.track !== 'all') params.set('track', filters.track);
  for (const t of [...filters.exhibitTypes].sort()) params.append('type', t);
  for (const t of [...filters.tags].sort()) params.append('tag', t);
  for (const a of filters.actors) params.append('actor', a);
  if (filters.dateRange) {
    params.set('from', filters.dateRange[0]);
    params.set('to', filters.dateRange[1]);
  }

  const out = params.toString();
  return out ? `?${out}` : '';
}

/**
 * Mirrors `filters` into the address bar with `history.replaceState` (filter tweaks should not flood
 * the Back button). No-op when the URL already matches.
 */
export function writeFiltersToUrl(filters: UrlFilters): void {
  if (typeof window === 'undefined') return;
  try {
    const { pathname, search, hash } = window.location;
    const next = buildFilterSearch(filters, search);
    if (next === search) return;
    window.history.replaceState(window.history.state, '', pathname + next + hash);
  } catch {
    // History API unavailable (sandboxed iframe, etc.)
  }
}
