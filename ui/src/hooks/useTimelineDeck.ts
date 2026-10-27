import { useMemo, useCallback } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import type {
  RawEvidenceItem,
  TimelineCard,
  DeckFilterOptions,
  ActorAccountSummary,
} from '../types';
import {
  groupTimelineEvents,
  queryTimeline,
  type TimelineApiResponse,
} from '../utils/timelineQueryEngine';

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
  totalRecords: number;
  visibleCards: number;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => Promise<any>;
  isFetching: boolean;
  status: 'pending' | 'error' | 'success';
  prefetchNextPage: () => void;
}

const DEFAULT_YEAR_DENSITY: Record<number, number> = {
  2008: 0, 2009: 0, 2010: 0, 2011: 0, 2012: 0, 2013: 0, 2014: 0, 2015: 0, 2016: 0,
};

const DEFAULT_MONTH_DENSITY: Record<string, number> = (() => {
  const counts: Record<string, number> = {};
  for (let yr = 2008; yr <= 2016; yr++) {
    for (let m = 1; m <= 12; m++) {
      counts[`${yr}-${String(m).padStart(2, '0')}`] = 0;
    }
  }
  return counts;
})();

async function fetchTimelinePage(
  options: DeckFilterOptions,
  pageParam: number,
  pageSize: number
): Promise<TimelineApiResponse> {
  const params = new URLSearchParams();
  params.set('offset', String(pageParam));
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
  if (options.selectedTag) {
    params.set('tag', options.selectedTag);
  }

  const actors =
    options.selectedActors && options.selectedActors.length > 0
      ? options.selectedActors
      : options.selectedActor
      ? [options.selectedActor]
      : [];
  for (const a of actors) {
    params.append('actor', a);
  }

  if (pageParam !== 0) {
    params.set('includeMetadata', 'false');
  }

  try {
    const res = await fetch(`/api/timeline?${params.toString()}`);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: ${res.statusText}`);
    }
    return (await res.json()) as TimelineApiResponse;
  } catch (apiErr) {
    // Graceful fallback to static JSON if edge API endpoint is unavailable
    console.warn('/api/timeline endpoint unavailable, falling back to static json:', apiErr);
    const fallbackRes = await fetch('/all_exhibits_timeline.json');
    if (!fallbackRes.ok) {
      throw new Error(`Failed to load exhibits data: ${fallbackRes.statusText}`);
    }
    const rawData = await fallbackRes.json();
    return queryTimeline(rawData, {
      ...options,
      offset: pageParam,
      limit: pageSize,
    });
  }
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
          selectedTag: selectedTag || null,
          pageSize,
        },
      ] as const,
    [
      searchQuery,
      selectedYear,
      selectedDateRange,
      normalizedActors,
      selectedTrack,
      selectedTag,
      pageSize,
    ]
  );

  const query = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam = 0 }) =>
      fetchTimelinePage(options, pageParam as number, pageSize),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => {
      return lastPage.hasMore && lastPage.nextCursor !== null
        ? lastPage.nextCursor
        : undefined;
    },
    staleTime: 1000 * 60 * 5, // 5 minutes cache
    gcTime: 1000 * 60 * 30, // 30 minutes garbage collection
  });

  const cards = useMemo(() => {
    if (!query.data?.pages) return [];
    return query.data.pages.flatMap((page) => page.cards || page.items || []);
  }, [query.data?.pages]);

  const firstPage = query.data?.pages?.[0];
  const yearDensity = firstPage?.yearDensity || DEFAULT_YEAR_DENSITY;
  const monthDensity = firstPage?.monthDensity || DEFAULT_MONTH_DENSITY;
  const totalMonthDensity = firstPage?.totalMonthDensity || DEFAULT_MONTH_DENSITY;
  const trackMonthDensity = firstPage?.trackMonthDensity || {};
  const actorProfiles = firstPage?.actorProfiles || [];
  const actorsList = firstPage?.actorsList || [];
  const totalRecords = firstPage?.totalRecords ?? cards.length;
  const totalCards = firstPage?.totalCards ?? cards.length;

  const prefetchNextPage = useCallback(() => {
    if (query.hasNextPage && !query.isFetchingNextPage) {
      query.fetchNextPage();
    }
  }, [query.hasNextPage, query.isFetchingNextPage, query.fetchNextPage]);

  return {
    rawItems: [],
    cards,
    loading: query.isLoading,
    error: query.error ? (query.error as Error).message : null,
    yearDensity,
    monthDensity,
    totalMonthDensity,
    trackMonthDensity,
    actorsList,
    actorProfiles,
    totalRecords,
    visibleCards: cards.length,
    hasNextPage: Boolean(query.hasNextPage),
    isFetchingNextPage: query.isFetchingNextPage,
    fetchNextPage: query.fetchNextPage,
    isFetching: query.isFetching,
    status: query.status,
    prefetchNextPage,
  };
}
