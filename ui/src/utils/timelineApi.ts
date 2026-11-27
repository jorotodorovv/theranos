import { isExhibitType } from './exhibitTypes';
import { normalizeTags } from './tags';
import type { CountSummary } from './counts';
import type {
  ActorAccountSummary,
  DeckFilterOptions,
  TagCatalogItem,
  TimelineCard,
  TrackCatalogItem,
} from '../types';
import type { EraInfo } from './eras';
import type { ActorWikiEntry } from './actorWikiData';

export interface TimelineQueryParams extends DeckFilterOptions {
  /** Opaque keyset cursor (`<start_time_utc>|<card id>`) of the last card already received. */
  cursor?: string | null;
  limit?: number;
  includeMetadata?: boolean;
  /** Serve the curated front-page shortlist instead of the filtered, paginated timeline. */
  featured?: boolean;
  /** Optional single card ID to fetch with full cold inspector details (`card_details`). */
  cardId?: string | null;
  /** Optional actor name or slug to fetch their wiki dossier record. */
  actorWiki?: string | null;
}

export interface TimelineApiResponse {
  cards: TimelineCard[];
  /** Present when `cardId` was requested: the full hydrated card with cold inspector fields. */
  card?: TimelineCard | null;
  /** Present when `actorWiki` was requested: the full actor wiki dossier record. */
  actorDossier?: ActorWikiEntry | null;
  /** Normalized actor wiki dossiers catalogue present on initial metadata. */
  actorDossiers?: ActorWikiEntry[];
  nextCursor: string | null;
  hasMore: boolean;
  /** True when `cards` is the curated shortlist (all of it, in one page) rather than a filtered page. */
  isFeatured?: boolean;
  /** Records (not cards) matching the active filters. */
  totalRecords: number;
  /** Metadata below is only present on the first page (`includeMetadata`). */
  yearDensity?: Record<number, number>;
  monthDensity?: Record<string, number>;
  totalMonthDensity?: Record<string, number>;
  trackMonthDensity?: Record<string, Record<string, number>>;
  actorsList?: string[];
  actorProfiles?: ActorAccountSummary[];
  actorCatalog?: ActorAccountSummary[];
  actorAliases?: Record<string, string>;
  eras?: EraInfo[];
  tags?: TagCatalogItem[];
  /** Records per tag under every active filter except the tag selection. */
  tagCounts?: Record<string, number>;
  tracks?: TrackCatalogItem[];
  exhibitTypes?: Array<{
    id: string;
    label: string;
    description: string;
    cardCount?: number;
    recordCount?: number;
  }>;
  /** Records / cards / distinct exhibits under all active filters. `totals.records === totalRecords`. */
  totals?: CountSummary;
  /** The same breakdown per track; the per-track records always sum to `totals.records`. */
  trackTotals?: Record<string, CountSummary>;
  /** Records matching every filter except the actor selection (the "All People" scope). */
  actorScopeRecords?: number;
}

export function parseTimelineQueryParams(
  query: URLSearchParams | Record<string, any>
): TimelineQueryParams {
  const getParam = (key: string): string | null => {
    if (query instanceof URLSearchParams) {
      return query.get(key);
    }
    const val = query[key];
    return val !== undefined && val !== null ? String(val) : null;
  };

  const getAllParams = (key: string): string[] => {
    if (query instanceof URLSearchParams) {
      return query.getAll(key);
    }
    const val = query[key];
    if (Array.isArray(val)) return val.map(String);
    if (val !== undefined && val !== null) return [String(val)];
    return [];
  };

  const cursor = getParam('cursor')?.trim() || null;
  const cardId = getParam('cardId')?.trim() || null;
  const actorWiki = (getParam('actorWiki') ?? getParam('actor_wiki') ?? getParam('dossier'))?.trim() || null;

  const limitStr = getParam('limit');
  let limit = 30;
  if (limitStr !== null) {
    const parsedVal = parseInt(limitStr, 10);
    if (!isNaN(parsedVal)) {
      if (parsedVal <= 0) {
        limit = 30;
      } else {
        limit = Math.min(Math.max(parsedVal, 1), 100);
      }
    }
  }

  const searchQuery = (getParam('search') ?? getParam('q') ?? getParam('searchQuery') ?? '').trim();

  const yearStr = getParam('year') ?? getParam('selectedYear');
  const selectedYear = yearStr ? parseInt(yearStr, 10) : null;

  const startMonth = getParam('startMonth') ?? getParam('startDate');
  const endMonth = getParam('endMonth') ?? getParam('endDate');
  const selectedDateRange: [string, string] | null =
    startMonth && endMonth ? [startMonth, endMonth] : null;

  const trackParam = (getParam('track') ?? getParam('selectedTrack') ?? 'all') as any;
  const selectedTrack = ['all', 'private_reality', 'public_representation', 'regulatory'].includes(trackParam)
    ? trackParam
    : 'all';

  // Tag filtering: repeated `tag` params and/or comma-separated `tags`
  const selectedTags = normalizeTags(
    [...getAllParams('tag'), ...getAllParams('selectedTag'), ...(getParam('tags') ?? '').split(',')].flatMap((s) =>
      s.split(',')
    )
  );
  const selectedTag = selectedTags[0] ?? null;

  // Actor filtering (single or multiple)
  const singleActor = getParam('actor') ?? getParam('selectedActor');
  const multiActorsParam = getParam('actors') ?? getParam('selectedActors');
  const allActorParams = getAllParams('actor');

  let selectedActors: string[] = [];
  if (allActorParams.length > 1) {
    selectedActors = allActorParams;
  } else if (multiActorsParam) {
    selectedActors = multiActorsParam.split(',').map((s) => s.trim()).filter(Boolean);
  } else if (singleActor) {
    selectedActors = [singleActor];
  }

  // Exhibit type filtering: repeated `type` params and/or comma-separated `types`
  const selectedExhibitTypes = Array.from(
    new Set(
      [...getAllParams('type'), ...(getParam('types') ?? '').split(',')]
        .flatMap((s) => s.split(','))
        .map((s) => s.trim().toLowerCase())
        .filter(isExhibitType)
    )
  );

  const featured = getParam('featured') === 'true' && !cursor && !cardId && !actorWiki;

  const includeMetadataParam = getParam('includeMetadata');
  const includeMetadata =
    includeMetadataParam !== null ? includeMetadataParam === 'true' : cursor === null && !cardId && !actorWiki;

  return {
    cursor,
    limit,
    searchQuery,
    selectedYear: selectedYear && !isNaN(selectedYear) ? selectedYear : null,
    selectedDateRange,
    selectedTrack,
    selectedTag,
    selectedTags,
    selectedActor: selectedActors[0] || null,
    selectedActors,
    selectedExhibitTypes,
    includeMetadata,
    ...(featured ? { featured } : {}),
    ...(cardId ? { cardId } : {}),
    ...(actorWiki ? { actorWiki } : {}),
  };
}
