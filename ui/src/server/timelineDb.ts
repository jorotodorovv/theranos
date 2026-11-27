import type {
  ActorAccountSummary,
  SessionMessage,
  TagCatalogItem,
  TimelineCard,
  TrackCatalogItem,
} from '../types';
import type { TimelineApiResponse, TimelineQueryParams } from '../utils/timelineApi';
import {
  EXHIBIT_TYPES,
  hydrateExhibitTypesFromDb,
  hydrateTracksFromDb,
} from '../utils/exhibitTypes';
import { cleanActorName, hydrateFormattersFromDb } from '../utils/formatters';
import { hydrateActorProfilesFromDb } from '../utils/actorProfiles';
import { hydrateErasFromDb, type EraInfo } from '../utils/eras';
import { getActorWikiData, hydrateActorWikiFromDb, type ActorWikiEntry } from '../utils/actorWikiData';
import { resolveBlobUrl } from '../utils/blob';
import { toSearchTokens } from '../utils/search';
import { selectedTagKeys } from '../utils/tags';
import type { CountSummary } from '../utils/counts';
import { REASON_LABELS } from '../utils/notability';

/** Database interface for executing prepared SQL queries against PostgreSQL. */
export interface DbLike {
  prepare(sql: string): DbStatementLike;
}
export interface DbStatementLike {
  bind(...values: unknown[]): DbStatementLike;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
}

export type D1Like = DbLike;
export type D1StatementLike = DbStatementLike;

export interface PostgresQueryable {
  query(sql: string, params?: unknown[]): Promise<{ rows: any[] }>;
}

export interface CreatePostgresDbOptions {
  concurrent?: boolean;
}

export function createPostgresDb(
  queryable: PostgresQueryable,
  options?: CreatePostgresDbOptions
): DbLike {
  function toPgSql(sql: string): string {
    const parts = sql.split("?");
    let out = parts[0];
    for (let i = 1; i < parts.length; i++) {
      out += "$" + i + parts[i];
    }
    return out;
  }

  const concurrent = Boolean(options?.concurrent);
  let queue = Promise.resolve();

  async function safeQuery<T = Record<string, unknown>>(
    sql: string,
    params: unknown[] = []
  ): Promise<T[]> {
    if (concurrent) {
      const res = await queryable.query(toPgSql(sql), params);
      return res.rows as T[];
    }
    return new Promise((resolve, reject) => {
      queue = queue.then(async () => {
        try {
          const res = await queryable.query(toPgSql(sql), params);
          resolve(res.rows as T[]);
        } catch (err) {
          reject(err);
        }
      });
    });
  }

  const makeStmt = (sql: string, bound: unknown[] = []): DbStatementLike => ({
    bind: (...values: unknown[]) => makeStmt(sql, values),
    all: async <T = Record<string, unknown>>() => {
      const results = await safeQuery<T>(sql, bound);
      return { results };
    },
    first: async <T = Record<string, unknown>>() => {
      const results = await safeQuery<T>(sql, bound);
      return (results[0] as T) ?? null;
    },
  });

  return {
    prepare: (sql: string) => makeStmt(sql),
  };
}

export const createPostgresD1 = createPostgresDb;

interface StaticMeta {
  totalRecords: number;
  yearDensity: Record<number, number>;
  totalMonthDensity: Record<string, number>;
  trackMonthDensity: Record<string, Record<string, number>>;
  actorProfiles: ActorAccountSummary[];
  actorCatalog?: ActorAccountSummary[];
  actorAliases?: Record<string, string>;
  eras?: EraInfo[];
  tags?: TagCatalogItem[];
  tracks?: TrackCatalogItem[];
  exhibitTypes?: Array<{
    id: string;
    label: string;
    description: string;
    cardCount?: number;
    recordCount?: number;
  }>;
  actorsList: string[];
  actorDossiers?: ActorWikiEntry[];
}

interface StoredCardDetail {
  messages?: SessionMessage[];
  transcript?: string;
  body?: string;
  subject?: string;
  attachments?: string[];
}

export { toSearchTokens };

function hydrateCardWithDetail(
  summaryJson: string,
  detailJson: string | null | undefined
): TimelineCard {
  const card = JSON.parse(summaryJson) as TimelineCard;
  if (!detailJson) return card;
  const detail = JSON.parse(detailJson) as StoredCardDetail;
  return {
    ...card,
    ...(detail.messages ? { messages: detail.messages } : {}),
    ...(detail.transcript ? { transcript: detail.transcript } : {}),
    ...(detail.body ? { body: detail.body } : {}),
    ...(detail.subject ? { subject: detail.subject } : {}),
    ...(detail.attachments ? { attachments: detail.attachments } : {}),
  };
}

function parseCursor(cursor: string | null | undefined): [string, string] | null {
  if (!cursor) return null;
  const i = cursor.indexOf('|');
  if (i <= 0) return null;
  return [cursor.slice(0, i), cursor.slice(i + 1)];
}

interface FilterScope {
  /** Apply the selected date range / year. */
  date: boolean;
  /** Apply the selected actors. */
  actors: boolean;
  /** Apply the selected tags (defaults to true). */
  tags?: boolean;
}

function selectedActorKeys(params: TimelineQueryParams): string[] {
  const list =
    params.selectedActors && params.selectedActors.length > 0
      ? params.selectedActors
      : params.selectedActor
      ? [params.selectedActor]
      : [];
  return list.map((a) => cleanActorName(a).toLowerCase());
}

function buildFilters(params: TimelineQueryParams, scope: FilterScope) {
  const where: string[] = [];
  const binds: unknown[] = [];

  if (scope.date) {
    if (params.selectedDateRange) {
      where.push('c.start_time_utc >= ? AND c.start_time_utc < ?');
      binds.push(params.selectedDateRange[0], `${params.selectedDateRange[1]}-32`);
    } else if (params.selectedYear) {
      where.push('c.start_time_utc >= ? AND c.start_time_utc < ?');
      binds.push(`${params.selectedYear}-01`, `${params.selectedYear}-13`);
    }
  }

  if (params.selectedTrack && params.selectedTrack !== 'all') {
    where.push('c.track = ?');
    binds.push(params.selectedTrack);
  }

  const tags = scope.tags === false ? [] : selectedTagKeys(params);
  if (tags.length > 0) {
    where.push(`c.id IN (SELECT card_id FROM card_tags WHERE tag IN (${tags.map(() => '?').join(', ')}))`);
    binds.push(...tags);
  }

  const typeClauses = EXHIBIT_TYPES.filter((t) =>
    params.selectedExhibitTypes?.includes(t.id)
  ).map((t) => t.sql);
  if (typeClauses.length > 0) {
    where.push(`(${typeClauses.join(' OR ')})`);
  }

  const actors = scope.actors ? selectedActorKeys(params) : [];
  if (actors.length > 0) {
    where.push(
      `c.id IN (SELECT card_id FROM card_actors WHERE actor IN (${actors.map(() => '?').join(', ')}))`
    );
    binds.push(...actors);
  }

  if (params.searchQuery && params.searchQuery.trim()) {
    const tokens = toSearchTokens(params.searchQuery);
    if (tokens.length === 0) {
      where.push('0');
    } else {
      const tokenClauses = tokens.map(() => 'instr(cs.search_text, ?) > 0').join(' AND ');
      where.push(`EXISTS (SELECT 1 FROM card_search cs WHERE cs.card_id = c.id AND ${tokenClauses})`);
      binds.push(...tokens);
    }
  }

  return { where, binds };
}

interface SharedStaticMetaCache {
  data: StaticMeta;
  expiresAt: number;
}

let sharedStaticMeta: SharedStaticMetaCache | null = null;
const STATIC_META_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes cache across requests

const catalogCache = new WeakMap<DbLike, Promise<StaticMeta | null>>();

export function invalidateCatalogCache(db?: DbLike): void {
  if (db) {
    catalogCache.delete(db);
  }
  sharedStaticMeta = null;
}

interface DbActorRow {
  actor_key: string;
  name: string;
  short_name: string;
  initials: string;
  role: string;
  organization: string;
  photo: string | null;
  importance: number;
  gradient: string;
  ring_color: string;
  accent_color: string;
  is_featured: number;
  total_count: number;
  sent_count: number;
  received_count: number;
  public_representation_count: number;
  regulatory_count: number;
  private_reality_count: number;
}

function mapDbActorRow(r: DbActorRow): ActorAccountSummary {
  const resolvedPhoto = r.photo ? resolveBlobUrl(r.photo) : undefined;
  return {
    actorKey: r.actor_key,
    name: r.name,
    shortName: r.short_name,
    initials: r.initials,
    role: r.role,
    organization: r.organization,
    photo: resolvedPhoto,
    gradient: r.gradient,
    ringColor: r.ring_color,
    accentColor: r.accent_color,
    totalCount: Number(r.total_count),
    sentCount: Number(r.sent_count),
    receivedCount: Number(r.received_count),
    hasPhoto: Boolean(r.photo),
    importance: Number(r.importance),
    tracks: {
      public_representation: Number(r.public_representation_count),
      regulatory: Number(r.regulatory_count),
      private_reality: Number(r.private_reality_count),
    },
  };
}

function mapDbDossierRow(row: any): ActorWikiEntry {
  let base: Partial<ActorWikiEntry> = {};
  if (row.dossier_json) {
    try {
      base = JSON.parse(row.dossier_json);
    } catch {
      base = {};
    }
  }
  return {
    ...base,
    slug: row.slug || base.slug || '',
    name: row.name || base.name || '',
    canonicalName: row.canonical_name || base.canonicalName || row.name || '',
    aliases: row.aliases_json ? JSON.parse(row.aliases_json) : base.aliases || [],
    role: row.role || base.role || '',
    organization: row.organization || base.organization || '',
    category: row.category || base.category || 'Executive',
    photo: row.photo !== undefined ? (row.photo || undefined) : base.photo,
    gradient: row.gradient !== undefined ? (row.gradient || undefined) : base.gradient,
    initials: row.initials || base.initials || '',
    born: row.born !== undefined ? (row.born || undefined) : base.born,
    died: row.died !== undefined ? (row.died || undefined) : base.died,
    education: row.education !== undefined ? (row.education || undefined) : base.education,
    tenure: row.tenure !== undefined ? (row.tenure || undefined) : base.tenure,
    trialStatus: row.trial_status !== undefined ? (row.trial_status || undefined) : base.trialStatus,
    courtCase: row.court_case !== undefined ? (row.court_case || undefined) : base.courtCase,
    criminalVerdict: row.criminal_verdict !== undefined ? (row.criminal_verdict || undefined) : base.criminalVerdict,
    sentence: row.sentence !== undefined ? (row.sentence || undefined) : base.sentence,
    currentStatus: row.current_status !== undefined ? (row.current_status || undefined) : base.currentStatus,
    summary: row.summary || base.summary || '',
    biography: row.biography || base.biography || '',
    theranosHistory: row.theranos_history || base.theranosHistory || '',
    downfallAndScandal: row.downfall_and_scandal !== undefined ? (row.downfall_and_scandal || undefined) : base.downfallAndScandal,
    trialAndLegal: row.trial_and_legal !== undefined ? (row.trial_and_legal || undefined) : base.trialAndLegal,
    keyAchievements: row.key_achievements_json ? JSON.parse(row.key_achievements_json) : base.keyAchievements || [],
    famousQuotes: row.famous_quotes_json ? JSON.parse(row.famous_quotes_json) : base.famousQuotes || [],
    keyExhibits: row.key_exhibits_json ? JSON.parse(row.key_exhibits_json) : base.keyExhibits || [],
  };
}

async function loadStaticMeta(db: DbLike): Promise<StaticMeta | null> {
  const now = Date.now();
  if (sharedStaticMeta && sharedStaticMeta.expiresAt > now) {
    return sharedStaticMeta.data;
  }

  const cached = catalogCache.get(db);
  if (cached) return cached;

  const promise = (async (): Promise<StaticMeta | null> => {
    try {
      const [actorRes, aliasRes, eraRes, tagRes, trackRes, typeRes, monthRes, dossierRes] = await Promise.all([
        db
          .prepare(
            'SELECT actor_key, name, short_name, initials, role, organization, photo, importance, gradient, ring_color, accent_color, is_featured, total_count, sent_count, received_count, public_representation_count, regulatory_count, private_reality_count FROM actors ORDER BY is_featured DESC, (photo IS NOT NULL) DESC, importance ASC, total_count DESC'
          )
          .all<DbActorRow>(),
        db
          .prepare('SELECT alias_key, canonical_name FROM actor_aliases')
          .all<{ alias_key: string; canonical_name: string }>(),
        db
          .prepare(
            'SELECT year, name, milestone, color, dot_color, badge_bg, badge_border, badge_text, summary, record_count FROM eras ORDER BY year ASC'
          )
          .all<{
            year: number;
            name: string;
            milestone: string;
            color: string;
            dot_color: string;
            badge_bg: string;
            badge_border: string;
            badge_text: string;
            summary: string;
            record_count: number;
          }>(),
        db
          .prepare('SELECT tag, label, is_hidden, card_count, record_count FROM tags')
          .all<{
            tag: string;
            label: string;
            is_hidden: number;
            card_count: number;
            record_count: number;
          }>(),
        db
          .prepare(
            'SELECT id, label, short_label, badge_class, card_badge_class, hover_border_class, bar_color, sort_order, card_count, record_count, exhibit_count FROM tracks ORDER BY sort_order ASC'
          )
          .all<{
            id: string;
            label: string;
            short_label: string;
            badge_class: string;
            card_badge_class: string;
            hover_border_class: string;
            bar_color: string;
            sort_order: number;
            card_count: number;
            record_count: number;
            exhibit_count: number;
          }>(),
        db
          .prepare(
            'SELECT id, label, description, sort_order, card_count, record_count FROM exhibit_types ORDER BY sort_order ASC'
          )
          .all<{
            id: string;
            label: string;
            description: string;
            sort_order: number;
            card_count: number;
            record_count: number;
          }>(),
        db
          .prepare(
            'SELECT year_month, total_count, private_reality_count, public_representation_count, regulatory_count FROM month_density ORDER BY year_month ASC'
          )
          .all<{
            year_month: string;
            total_count: number;
            private_reality_count: number;
            public_representation_count: number;
            regulatory_count: number;
          }>(),
        db
          .prepare('SELECT * FROM actor_dossiers ORDER BY name ASC')
          .all<Record<string, any>>()
          .catch(() => ({ results: [] })),
      ]);

      if (actorRes.results.length > 0 && eraRes.results.length > 0) {
        const actorCatalog = actorRes.results.map(mapDbActorRow);
        const actorProfiles = actorRes.results
          .filter((r) => Number(r.is_featured) === 1)
          .map(mapDbActorRow);

        const actorAliases: Record<string, string> = {};
        for (const a of aliasRes.results) {
          actorAliases[a.alias_key] = a.canonical_name;
        }

        const yearDensity: Record<number, number> = {};
        for (let yr = 2000; yr <= 2016; yr++) {
          yearDensity[yr] = 0;
        }
        const eras: EraInfo[] = eraRes.results.map((e) => {
          const yr = Number(e.year);
          const rc = Number(e.record_count);
          yearDensity[yr] = rc;
          return {
            year: yr,
            name: e.name,
            milestone: e.milestone,
            color: e.color,
            dotColor: e.dot_color,
            badgeBg: e.badge_bg,
            badgeBorder: e.badge_border,
            badgeText: e.badge_text,
            summary: e.summary,
            recordCount: rc,
          };
        });

        const tags: TagCatalogItem[] = tagRes.results.map((t) => ({
          tag: t.tag,
          label: t.label,
          isHidden: Number(t.is_hidden) === 1,
          cardCount: Number(t.card_count),
          recordCount: Number(t.record_count),
        }));

        const tracks: TrackCatalogItem[] = trackRes.results.map((tr) => ({
          id: tr.id,
          label: tr.label,
          shortLabel: tr.short_label,
          badgeClass: tr.badge_class,
          cardBadgeClass: tr.card_badge_class,
          hoverBorderClass: tr.hover_border_class,
          barColor: tr.bar_color,
          sortOrder: Number(tr.sort_order),
          cardCount: Number(tr.card_count),
          recordCount: Number(tr.record_count),
          exhibitCount: Number(tr.exhibit_count),
        }));

        const exhibitTypes = typeRes.results.map((et) => ({
          id: et.id,
          label: et.label,
          description: et.description,
          cardCount: Number(et.card_count),
          recordCount: Number(et.record_count),
        }));

        const totalMonthDensity: Record<string, number> = {};
        const trackMonthDensity: Record<string, Record<string, number>> = {};
        let totalRecords = 0;
        for (const m of monthRes.results) {
          const tot = Number(m.total_count);
          totalMonthDensity[m.year_month] = tot;
          totalRecords += tot;
          trackMonthDensity[m.year_month] = {
            private_reality: Number(m.private_reality_count),
            public_representation: Number(m.public_representation_count),
            regulatory: Number(m.regulatory_count),
          };
          const yr = parseInt(m.year_month.slice(0, 4), 10);
          if (yearDensity[yr] === 0 || yearDensity[yr] === undefined) {
            yearDensity[yr] = (yearDensity[yr] || 0) + tot;
          }
        }

        const actorDossiers: ActorWikiEntry[] = (dossierRes?.results || []).map(mapDbDossierRow);

        hydrateFormattersFromDb({ aliases: actorAliases, tags });
        hydrateActorProfilesFromDb(actorCatalog);
        hydrateErasFromDb(eras);
        hydrateTracksFromDb(tracks);
        hydrateExhibitTypesFromDb(exhibitTypes);
        if (actorDossiers.length > 0) {
          hydrateActorWikiFromDb(actorDossiers);
        }

        const result: StaticMeta = {
          totalRecords,
          yearDensity,
          totalMonthDensity,
          trackMonthDensity,
          actorProfiles,
          actorCatalog,
          actorAliases,
          eras,
          tags,
          tracks,
          exhibitTypes,
          actorsList: actorProfiles.map((p) => p.name),
          ...(actorDossiers.length > 0 ? { actorDossiers } : {}),
        };
        sharedStaticMeta = {
          data: result,
          expiresAt: Date.now() + STATIC_META_CACHE_TTL_MS,
        };
        return result;
      }
    } catch {
      // Fall back to `meta` table if normalized catalog tables are not yet initialized
    }

  const row = await db
    .prepare("SELECT value FROM meta WHERE key = 'static'")
    .first<{ value: string }>();
  const fallback = row ? (JSON.parse(row.value) as StaticMeta) : null;
  if (fallback) {
    if (fallback.actorDossiers && fallback.actorDossiers.length > 0) {
      hydrateActorWikiFromDb(fallback.actorDossiers);
    }
    sharedStaticMeta = {
      data: fallback,
      expiresAt: Date.now() + STATIC_META_CACHE_TTL_MS,
    };
  }
  return fallback;
  })();

  catalogCache.set(db, promise);
  return promise;
}

/** Distinct source documents; cards without an exhibit don't count as one. */
const EXHIBITS_SQL = "COUNT(DISTINCT NULLIF(c.exhibit, ''))";

const TRACKS = ['private_reality', 'public_representation', 'regulatory'] as const;

function emptyMonthMaps() {
  const monthDensity: Record<string, number> = {};
  const trackMonthDensity: Record<string, Record<string, number>> = {};
  for (let yr = 2000; yr <= 2016; yr++) {
    for (let m = 1; m <= 12; m++) {
      const key = `${yr}-${String(m).padStart(2, '0')}`;
      monthDensity[key] = 0;
      trackMonthDensity[key] = { private_reality: 0, public_representation: 0, regulatory: 0 };
    }
  }
  return { monthDensity, trackMonthDensity };
}

const whereSql = (where: string[]) => (where.length ? ` WHERE ${where.join(' AND ')}` : '');

/**
 * Loads the notable-record ranking built at sync time (`featured_cards`, see `utils/notability.ts`),
 * in timeline order with the reasons each card was picked. Returns nothing if the table is missing or
 * empty (e.g. a database synced before this feature), so callers can fall back to the regular timeline.
 */
export async function loadFeaturedCards(db: DbLike): Promise<TimelineCard[]> {
  let results: Array<{ card_json: string; rank: number; reasons: string }> = [];
  try {
    ({ results } = await db
      .prepare(
        'SELECT c.card_json AS card_json, f.rank AS rank, f.reasons AS reasons FROM featured_cards f JOIN cards c ON c.id = f.card_id ORDER BY f.rank'
      )
      .all<{ card_json: string; rank: number; reasons: string }>());
  } catch {
    return [];
  }
  return results.map((r) => {
    const ids = JSON.parse(r.reasons) as string[];
    return {
      ...(JSON.parse(r.card_json) as TimelineCard),
      featured: {
        rank: Number(r.rank),
        reasons: ids.map((id) => ({ id, label: REASON_LABELS[id] ?? id })),
      },
    };
  });
}

async function executeTimelineQuery(
  activeDb: DbLike,
  params: TimelineQueryParams
): Promise<TimelineApiResponse> {
  // Fast single-actor wiki dossier lookup
  if (params.actorWiki) {
    const queryStr = params.actorWiki.trim().toLowerCase();
    const slugQuery = queryStr.replace(/\s+/g, '-');
    const aliasPattern = `%"${queryStr}"%`;
    let row: Record<string, any> | null = null;
    try {
      row = await activeDb
        .prepare(
          'SELECT * FROM actor_dossiers WHERE slug = ? OR actor_key = ? OR lower(name) = ? OR lower(canonical_name) = ? OR lower(aliases_json) LIKE ?'
        )
        .bind(slugQuery, queryStr, queryStr, queryStr, aliasPattern)
        .first<Record<string, any>>();

      if (!row) {
        const fallbackSlug = getActorWikiData(params.actorWiki)?.slug;
        if (fallbackSlug) {
          row = await activeDb
            .prepare('SELECT * FROM actor_dossiers WHERE slug = ?')
            .bind(fallbackSlug)
            .first<Record<string, any>>();
        }
      }
    } catch {
      row = null;
    }
    const fullDossier = row ? mapDbDossierRow(row) : null;
    return {
      cards: [],
      actorDossier: fullDossier,
      nextCursor: null,
      hasMore: false,
      totalRecords: fullDossier ? 1 : 0,
    };
  }

  // Fast single-card detail lookup for ForensicInspectorDrawer (1 primary-key lookup)
  if (params.cardId) {
    const row = await activeDb
      .prepare(
        'SELECT c.card_json, cd.detail_json FROM cards c LEFT JOIN card_details cd ON cd.card_id = c.id WHERE c.id = ?'
      )
      .bind(params.cardId)
      .first<{ card_json: string; detail_json: string | null }>();
    const fullCard = row ? hydrateCardWithDetail(row.card_json, row.detail_json) : null;
    return {
      cards: fullCard ? [fullCard] : [],
      card: fullCard,
      nextCursor: null,
      hasMore: false,
      totalRecords: fullCard ? fullCard.message_count : 0,
    };
  }

  const limit = Math.max(1, Math.min(100, params.limit ?? 30));
  const { where, binds } = buildFilters(params, { date: true, actors: true });

  // Curated front page: the whole shortlist in one chronological page. If none of the listed cards
  // exist in this database, fall through to the regular timeline so the site is never empty.
  const featuredCards = params.featured ? await loadFeaturedCards(activeDb) : [];

  const cursor = parseCursor(params.cursor);
  if (cursor) {
    where.push('(c.start_time_utc, c.id) > (?, ?)');
    binds.push(cursor[0], cursor[1]);
  }

  const sql =
    'SELECT c.card_json, c.start_time_utc, c.id FROM cards c' +
    whereSql(where) +
    ' ORDER BY c.start_time_utc, c.id LIMIT ?';

  let response: TimelineApiResponse;
  if (featuredCards.length > 0) {
    response = { cards: featuredCards, nextCursor: null, hasMore: false, isFeatured: true, totalRecords: 0 };
  } else {
    const { results } = await activeDb
      .prepare(sql)
      .bind(...binds, limit + 1)
      .all<{ card_json: string; start_time_utc: string; id: string }>();

    const hasMore = results.length > limit;
    const pageRows = hasMore ? results.slice(0, limit) : results;
    const last = pageRows[pageRows.length - 1];

    response = {
      cards: pageRows.map((r) => JSON.parse(r.card_json) as TimelineCard),
      nextCursor: hasMore && last ? `${last.start_time_utc}|${last.id}` : null,
      hasMore,
      totalRecords: 0,
    };
  }

  const includeMetadata = params.includeMetadata ?? !params.cursor;
  if (!includeMetadata) return response;

  // Every count below is computed live from covering indexes on `cards` and `card_actors`.
  const full = buildFilters(params, { date: true, actors: true });
  const noDate = buildFilters(params, { date: false, actors: true });
  const noActor = buildFilters(params, { date: true, actors: false });
  const noTag = buildFilters(params, { date: true, actors: true, tags: false });
  const hasActorFilter = selectedActorKeys(params).length > 0;

  // Unfiltered tag counts come from the catalog written at sync time; otherwise count live.
  const tagQueryPromise =
    noTag.where.length === 0
      ? Promise.resolve(null)
      : activeDb
          .prepare(
            'SELECT ct.tag AS tag, SUM(c.message_count) AS n FROM cards c JOIN card_tags ct ON ct.card_id = c.id' +
              whereSql(noTag.where) +
              ' GROUP BY ct.tag'
          )
          .bind(...noTag.binds)
          .all<{ tag: string; n: number }>();

  const actorQueryPromise =
    noActor.where.length === 0
      ? activeDb
          .prepare('SELECT ca.actor AS actor, SUM(ca.message_count) AS n FROM card_actors ca GROUP BY ca.actor')
          .all<{ actor: string; n: number }>()
      : activeDb
          .prepare(
            'SELECT ca.actor AS actor, SUM(c.message_count) AS n FROM cards c JOIN card_actors ca ON ca.card_id = c.id' +
              whereSql(noActor.where) +
              ' GROUP BY ca.actor'
          )
          .bind(...noActor.binds)
          .all<{ actor: string; n: number }>();

  const scopeRowPromise = hasActorFilter
    ? activeDb
        .prepare(
          'SELECT COALESCE(SUM(c.message_count), 0) AS n FROM cards c' + whereSql(noActor.where)
        )
        .bind(...noActor.binds)
        .first<{ n: number }>()
    : Promise.resolve(null);

  const [meta, monthRows, trackRows, actorRows, scopeRow, tagRows] = await Promise.all([
    loadStaticMeta(activeDb),
    activeDb
      .prepare(
        'SELECT c.year_month AS ym, c.track AS track, SUM(c.message_count) AS n FROM cards c' +
          whereSql(noDate.where) +
          ' GROUP BY c.year_month, c.track'
      )
      .bind(...noDate.binds)
      .all<{ ym: string; track: string; n: number }>(),
    activeDb
      .prepare(
        `SELECT c.track AS track, COUNT(*) AS cards, SUM(c.message_count) AS records, ${EXHIBITS_SQL} AS exhibits FROM cards c` +
          whereSql(full.where) +
          ' GROUP BY c.track UNION ALL ' +
          `SELECT '__total__' AS track, COUNT(*) AS cards, SUM(c.message_count) AS records, ${EXHIBITS_SQL} AS exhibits FROM cards c` +
          whereSql(full.where)
      )
      .bind(...full.binds, ...full.binds)
      .all<{ track: string; cards: number; records: number; exhibits: number }>(),
    actorQueryPromise,
    scopeRowPromise,
    tagQueryPromise,
  ]);

  const tagCounts: Record<string, number> = {};
  if (tagRows) {
    for (const r of tagRows.results) {
      const key = String(r.tag).toLowerCase();
      tagCounts[key] = (tagCounts[key] ?? 0) + Number(r.n);
    }
  } else {
    for (const t of meta?.tags ?? []) {
      if (t.recordCount) tagCounts[t.tag.toLowerCase()] = t.recordCount;
    }
  }
  response.tagCounts = tagCounts;

  const { monthDensity, trackMonthDensity } = emptyMonthMaps();
  for (const r of monthRows.results) {
    if (!/^\d{4}-\d{2}$/.test(r.ym) || monthDensity[r.ym] === undefined) continue;
    const n = Number(r.n);
    monthDensity[r.ym] += n;
    if (trackMonthDensity[r.ym][r.track] !== undefined) trackMonthDensity[r.ym][r.track] += n;
  }
  response.monthDensity = monthDensity;
  response.trackMonthDensity = trackMonthDensity;

  if (meta) {
    const computedYearDensity: Record<number, number> = { ...(meta.yearDensity || {}) };
    for (let yr = 2000; yr <= 2016; yr++) {
      let yrSum = 0;
      for (let m = 1; m <= 12; m++) {
        const ym = `${yr}-${String(m).padStart(2, '0')}`;
        yrSum += monthDensity[ym] || 0;
      }
      if (!computedYearDensity[yr] || yr < 2006) {
        computedYearDensity[yr] = yrSum;
      }
    }
    response.yearDensity = computedYearDensity;
    response.totalMonthDensity = meta.totalMonthDensity;
    if (meta.actorCatalog) response.actorCatalog = meta.actorCatalog;
    if (meta.actorAliases) response.actorAliases = meta.actorAliases;
    if (meta.eras) response.eras = meta.eras;
    if (meta.tags) response.tags = meta.tags;
    if (meta.tracks) response.tracks = meta.tracks;
    if (meta.exhibitTypes) response.exhibitTypes = meta.exhibitTypes;
    if (meta.actorDossiers) response.actorDossiers = meta.actorDossiers;
  }

  const trackTotals: Record<string, CountSummary> = {};
  for (const t of TRACKS) trackTotals[t] = { records: 0, cards: 0, exhibits: 0 };
  let overallExhibits = 0;
  const totals: CountSummary = { records: 0, cards: 0, exhibits: 0 };
  for (const r of trackRows.results) {
    if (r.track === '__total__') {
      overallExhibits = Number(r.exhibits ?? 0);
      continue;
    }
    trackTotals[r.track] = { records: Number(r.records), cards: Number(r.cards), exhibits: Number(r.exhibits) };
    totals.records += Number(r.records);
    totals.cards += Number(r.cards);
  }
  totals.exhibits = overallExhibits;
  response.totals = totals;
  response.trackTotals = trackTotals;
  response.totalRecords = totals.records;
  response.actorScopeRecords = hasActorFilter ? Number(scopeRow?.n ?? 0) : totals.records;

  const actorCounts = new Map(actorRows.results.map((r) => [r.actor, Number(r.n)]));
  const selected = new Set(selectedActorKeys(params));
  const actorProfiles = (meta?.actorProfiles ?? [])
    .map((p) => ({ ...p, totalCount: actorCounts.get(cleanActorName(p.name).toLowerCase()) ?? 0 }))
    .filter((p) => p.totalCount > 0 || selected.has(cleanActorName(p.name).toLowerCase()))
    .sort((a, b) => b.totalCount - a.totalCount || a.name.localeCompare(b.name));
  response.actorProfiles = actorProfiles;
  response.actorsList = actorProfiles.map((p) => p.name);

  return response;
}


export async function queryTimelineDb(
  db: DbLike | null | undefined,
  params: TimelineQueryParams
): Promise<TimelineApiResponse> {
  if (!db || typeof db.prepare !== 'function') {
    throw new Error('Database client is required');
  }
  return await executeTimelineQuery(db, params);
}
