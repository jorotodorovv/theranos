import { useMemo, useCallback, useRef } from 'react';
import { useInfiniteQuery, keepPreviousData } from '@tanstack/react-query';
import type {
  RawEvidenceItem,
  TimelineCard,
  DeckFilterOptions,
  ActorAccountSummary,
  TagCatalogItem,
} from '../types';
import { groupTimelineEvents } from '../utils/timelineQueryEngine';
import type { TimelineApiResponse } from '../utils/timelineApi';
import { EMPTY_COUNTS, type CountSummary } from '../utils/counts';
import { hydrateActorProfilesFromDb } from '../utils/actorProfiles';
import { hydrateFormattersFromDb } from '../utils/formatters';
import { hydrateErasFromDb } from '../utils/eras';
import { hydrateActorWikiFromDb } from '../utils/actorWikiData';
import { hydrateExhibitTypesFromDb, hydrateTracksFromDb } from '../utils/exhibitTypes';
import { selectedTagKeys } from '../utils/tags';

export { groupTimelineEvents };

export interface TimelineDeckResult {
  rawItems: RawEvidenceItem[];
  cards: TimelineCard[];
  loading: boolean;
  error: string | null;
  yearDensity: Record<number, number>;
  monthDensity: Record<string, number>;
  totalMonthDensity: Record<string, number>;
  trackMonthDensity: Record<string, Record<string, number>>;
  actorsList: string[];
  actorProfiles: ActorAccountSummary[];
  totals: CountSummary;
  trackTotals: Record<string, CountSummary> | null;
  totalRecords: number;
  actorScopeRecords: number;
  /** Tag catalog (labels, visibility) from the server. */
  tagCatalog: TagCatalogItem[];
  /** Records per tag under every active filter except the tag selection. */
  tagCounts: Record<string, number>;
  /** True when `cards` is the curated shortlist rather than a page of the full timeline. */
  isFeatured: boolean;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => Promise<any>;
  isFetching: boolean;
  status: 'pending' | 'error' | 'success';
  prefetchNextPage: () => void;
}

const DEFAULT_YEAR_DENSITY: Record<number, number> = {
  2006: 0, 2007: 0, 2008: 0, 2009: 0, 2010: 0, 2011: 0, 2012: 0, 2013: 0, 2014: 0, 2015: 0, 2016: 0,
};

const DEFAULT_MONTH_DENSITY: Record<string, number> = (() => {
  const counts: Record<string, number> = {};
  for (let yr = 2000; yr <= 2016; yr++) {
    for (let m = 1; m <= 12; m++) {
      counts[`${yr}-${String(m).padStart(2, '0')}`] = 0;
    }
  }
  return counts;
})();

const EMPTY_TRACK_MONTH_DENSITY: Record<string, Record<string, number>> = {};
const EMPTY_ACTOR_PROFILES: ActorAccountSummary[] = [];
const EMPTY_ACTORS_LIST: string[] = [];
const EMPTY_TAG_CATALOG: TagCatalogItem[] = [];
const EMPTY_TAG_COUNTS: Record<string, number> = {};

async function fetchTimelinePage(
  options: DeckFilterOptions,
  cursor: string | null,
  pageSize: number,
  signal?: AbortSignal
): Promise<TimelineApiResponse> {
  const params = new URLSearchParams();
  if (options.featured) params.set('featured', 'true');
  if (cursor) params.set('cursor', cursor);
  params.set('limit', String(pageSize));

  if (options.searchQuery?.trim()) {
    params.set('search', options.searchQuery.trim());
  }
  if (options.selectedYear) {
    params.set('year', String(options.selectedYear));
  }
  if (options.selectedDateRange) {
    params.set('startMonth', options.selectedDateRange[0]);
    params.set('endMonth', options.selectedDateRange[1]);
  }
  if (options.selectedTrack && options.selectedTrack !== 'all') {
    params.set('track', options.selectedTrack);
  }
  for (const t of selectedTagKeys(options)) {
    params.append('tag', t);
  }
  for (const t of [...(options.selectedExhibitTypes ?? [])].sort()) {
    params.append('type', t);
  }

  const actors =
    options.selectedActors && options.selectedActors.length > 0
      ? options.selectedActors
      : options.selectedActor
      ? [options.selectedActor]
      : [];
  for (const a of [...actors].sort()) {
    params.append('actor', a);
  }

  const res = await fetch(`/api/timeline?${params.toString()}`, { signal });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const errBody = await res.json();
      if (errBody && typeof errBody.error === "string" && errBody.error) {
        detail = errBody.error;
      }
    } catch {
      // Ignore non-JSON error body
    }
    throw new Error(detail ? `HTTP ${res.status}: ${detail}` : `HTTP ${res.status}`);
  }
  const data = (await res.json()) as TimelineApiResponse;
  if (data.actorAliases || data.tags) {
    hydrateFormattersFromDb({ aliases: data.actorAliases, tags: data.tags });
  }
  if (data.actorCatalog || data.actorProfiles) {
    hydrateActorProfilesFromDb(data.actorCatalog ?? data.actorProfiles);
  }
  if (data.eras) {
    hydrateErasFromDb(data.eras);
  }
  if (data.tracks) {
    hydrateTracksFromDb(data.tracks);
  }
  if (data.exhibitTypes) {
    hydrateExhibitTypesFromDb(data.exhibitTypes);
  }
  if (data.actorDossiers) {
    hydrateActorWikiFromDb(data.actorDossiers);
  }
  return data;
}

export function useTimelineDeck(
  options: DeckFilterOptions & { pageSize?: number } = {}
): TimelineDeckResult {
  const {
    searchQuery = '',
    selectedYear = null,
    selectedDateRange = null,
    selectedActor = null,
    selectedActors = [],
    selectedTrack = 'all',
    selectedTag = null,
    selectedTags = [],
    selectedExhibitTypes = [],
    featured = false,
    pageSize = 30,
  } = options;

  const normalizedActors = useMemo(() => {
    const list =
      selectedActors && selectedActors.length > 0
        ? selectedActors
        : selectedActor
        ? [selectedActor]
        : [];
    return [...list].sort();
  }, [selectedActors, selectedActor]);

  const normalizedTags = useMemo(
    () => selectedTagKeys({ selectedTags, selectedTag }),
    [selectedTags, selectedTag]
  );

  const normalizedTypes = useMemo(() => [...selectedExhibitTypes].sort(), [selectedExhibitTypes]);

  const queryKey = useMemo(
    () =>
      [
        'timelineDeck',
        {
          searchQuery: searchQuery.trim().toLowerCase(),
          selectedYear: selectedYear ?? null,
          selectedDateRange: selectedDateRange
            ? [selectedDateRange[0], selectedDateRange[1]]
            : null,
          actors: normalizedActors,
          selectedTrack: selectedTrack || 'all',
          tags: normalizedTags,
          exhibitTypes: normalizedTypes,
          featured,
          pageSize,
        },
      ] as const,
    [
      searchQuery,
      selectedYear,
      selectedDateRange,
      normalizedActors,
      selectedTrack,
      normalizedTags,
      normalizedTypes,
      featured,
      pageSize,
    ]
  );

  const query = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam, signal }) => fetchTimelinePage(options, pageParam, pageSize, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => (lastPage.hasMore ? lastPage.nextCursor : undefined),
    staleTime: 1000 * 60 * 5, // 5 minutes cache
    gcTime: 1000 * 60 * 30, // 30 minutes garbage collection
    placeholderData: keepPreviousData,
  });

  const cards = useMemo(() => {
    if (!query.data?.pages) return [];
    return query.data.pages.flatMap((page) => page.cards);
  }, [query.data?.pages]);

  const firstPage = query.data?.pages?.[0];

  // `keepPreviousData` keeps the previous response on screen while a new filter set loads, so every
  // count below is always the server's live answer for the filters that are active.
  const yearDensity = firstPage?.yearDensity ?? DEFAULT_YEAR_DENSITY;
  const monthDensity = firstPage?.monthDensity ?? DEFAULT_MONTH_DENSITY;
  const totalMonthDensity = firstPage?.totalMonthDensity ?? DEFAULT_MONTH_DENSITY;
  const trackMonthDensity = firstPage?.trackMonthDensity ?? EMPTY_TRACK_MONTH_DENSITY;
  const totals = firstPage?.totals ?? EMPTY_COUNTS;
  const trackTotals = firstPage?.trackTotals ?? null;
  const actorProfiles = firstPage?.actorProfiles ?? EMPTY_ACTOR_PROFILES;
  const actorsList = firstPage?.actorsList ?? EMPTY_ACTORS_LIST;
  const totalRecords = firstPage?.totalRecords ?? 0;
  const actorScopeRecords = firstPage?.actorScopeRecords ?? totalRecords;
  const tagCounts = firstPage?.tagCounts ?? EMPTY_TAG_COUNTS;

  // The catalog is static; keep the last one seen so the Topics list never blanks between filter sets.
  const tagCatalogRef = useRef<TagCatalogItem[]>(EMPTY_TAG_CATALOG);
  if (firstPage?.tags && firstPage.tags.length > 0) tagCatalogRef.current = firstPage.tags;
  const tagCatalog = tagCatalogRef.current;

  const prefetchNextPage = useCallback(() => {
    if (query.hasNextPage && !query.isFetchingNextPage) {
      query.fetchNextPage();
    }
  }, [query.hasNextPage, query.isFetchingNextPage, query.fetchNextPage]);

  return {
    rawItems: [],
    cards,
    loading: query.isLoading && cards.length === 0,
    error: query.error ? (query.error as Error).message : null,
    yearDensity,
    monthDensity,
    totalMonthDensity,
    trackMonthDensity,
    actorsList,
    actorProfiles,
    totals,
    trackTotals,
    totalRecords,
    actorScopeRecords,
    tagCatalog,
    tagCounts,
    isFeatured: Boolean(firstPage?.isFeatured),
    hasNextPage: Boolean(query.hasNextPage),
    isFetchingNextPage: query.isFetchingNextPage,
    fetchNextPage: query.fetchNextPage,
    isFetching: query.isFetching,
    status: query.status,
    prefetchNextPage,
  };
}
