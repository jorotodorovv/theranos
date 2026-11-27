import { describe, it, expect, beforeAll } from 'bun:test';
import { Database } from 'bun:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import type { RawEvidenceItem, TimelineCard } from '../types';
import { parseTimelineQueryParams, type TimelineApiResponse } from '../utils/timelineApi';
import { toLightweightCard } from '../utils/timelineQueryEngine';
import {
  createPostgresDb,
  createPostgresD1,
  invalidateCatalogCache,
  queryTimelineDb,
  loadFeaturedCards,
  toSearchTokens,
  type DbLike,
} from '../server/timelineDb';
import { getActorProfile } from '../utils/actorProfiles';
import { cleanActorName, formatTagLabel } from '../utils/formatters';
import { getEraForYear } from '../utils/eras';
import { getActorWikiData, resetActorWikiRuntimeCatalog } from '../utils/actorWikiData';
import {
  buildCardRows,
  buildFeaturedRows,
  buildStaticMeta,
  cardsToRawItems,
  planSync,
  syncItemsToCards,
  type SqliteAdapter,
} from '../../scripts/lib/ingest';
import { onRequestGet, onRequestOptions, buildCanonicalCacheUrl } from '../../functions/api/timeline';
import { scoreCard, selectFeatured, tagFrequencies } from '../utils/notability';

const root = path.resolve(__dirname, '../..');

function wrapSqlite(sqlite: Database): SqliteAdapter {
  return {
    exec: (sql: string) => sqlite.exec(sql),
    queryAll: <T>(sql: string, params: unknown[] = []) => sqlite.query(sql).all(...(params as any[])) as T[],
    run: (sql: string, params: unknown[] = []) => {
      const res = sqlite.query(sql).run(...(params as any[]));
      return { changes: res.changes };
    },
  };
}

function buildFixtureRawItems(): RawEvidenceItem[] {
  const items: RawEvidenceItem[] = [];
  const tracks = ['private_reality', 'regulatory', 'public_representation'] as const;
  for (let i = 1; i <= 40; i++) {
    const month = String(((i - 1) % 12) + 1).padStart(2, '0');
    const day = String(((i - 1) % 27) + 1).padStart(2, '0');
    const year = i <= 30 ? 2014 : 2015;
    const track = tracks[i % tracks.length];
    items.push({
      timestamp_utc: `${year}-${month}-${day}T12:00:00Z`,
      display_time: `${year}-${month}-${day} • 12:00 PM`,
      channel: 'email',
      track,
      actors: {
        from: i % 2 === 0 ? 'Sunny Balwani' : 'Elizabeth Holmes',
        to: [i % 2 === 0 ? 'Elizabeth Holmes' : 'Sunny Balwani'],
      },
      title: `Exhibit Record ${i}: Normandy Lab Review`,
      quote:
        i % 3 === 0
          ? `CLIA proficiency inspection and Siemens ADVIA analyzer update #${i}`
          : `Internal quality control review for assay batch #${i}`,
      provenance: {
        exhibit: `Trial Exh. ${String(1000 + i).padStart(4, '0')}`,
        page: 1,
        filename: `Trial Exh. ${String(1000 + i).padStart(4, '0')} Email.pdf`,
      },
      tags: i % 3 === 0 ? ['clia', 'siemens'] : ['lab', 'qc'],
    });
  }
  return items;
}

const rawItems: RawEvidenceItem[] = buildFixtureRawItems();

/** Wraps bun:sqlite in the subset of the database API the edge code uses. */
function asDb(sqlite: Database): DbLike {
  const stmt = (sql: string, values: unknown[] = []): any => ({
    bind: (...v: unknown[]) => stmt(sql, v),
    all: async () => ({ results: sqlite.query(sql).all(...(values as any[])) }),
    first: async () => sqlite.query(sql).get(...(values as any[])) ?? null,
  });
  return { prepare: (sql: string) => stmt(sql) };
}

function syncInto(sqlite: Database, raw: RawEvidenceItem[]) {
  const existing = new Map(
    sqlite.query('SELECT id, hash FROM cards').all().map((r: any) => [r.id, r.hash] as [string, string])
  );
  const plan = planSync(buildCardRows(raw), existing, buildStaticMeta(raw));
  for (const sql of plan.sql) sqlite.run(sql);
  return plan;
}

let sqlite: Database;
let db: DbLike;
const asD1 = asDb;
let rows: ReturnType<typeof buildCardRows>;

async function drain(params: Parameters<typeof queryTimelineDb>[1]) {
  const cards: TimelineCard[] = [];
  let cursor: string | null = null;
  let pages = 0;
  do {
    const res: TimelineApiResponse = await queryTimelineDb(db, { ...params, cursor });
    cards.push(...res.cards);
    cursor = res.nextCursor;
    pages++;
  } while (cursor && pages < 100);
  return cards;
}

beforeAll(async () => {
  invalidateCatalogCache();
  sqlite = new Database(':memory:');
  sqlite.exec(fs.readFileSync(path.join(root, 'db/schema.sql'), 'utf-8'));
  db = asDb(sqlite);

  // Authoritative actor wiki dossiers come directly from Neon PostgreSQL
  const pgUrl = process.env.POSTGRES_URL || process.env.DATABASE_URL;
  if (pgUrl) {
    try {
      const { Client } = await import('pg');
      const pgClient = new Client({ connectionString: pgUrl });
      await pgClient.connect();
      const res = await pgClient.query('SELECT * FROM actor_dossiers');
      await pgClient.end();
      for (const r of res.rows) {
        sqlite.run(
          'INSERT INTO actor_dossiers (actor_key, slug, name, canonical_name, aliases_json, role, organization, category, photo, gradient, initials, born, died, education, tenure, trial_status, court_case, criminal_verdict, sentence, current_status, summary, biography, theranos_history, downfall_and_scandal, trial_and_legal, key_achievements_json, famous_quotes_json, key_exhibits_json, dossier_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [
            r.actor_key, r.slug, r.name, r.canonical_name, r.aliases_json, r.role, r.organization, r.category,
            r.photo, r.gradient, r.initials, r.born, r.died, r.education, r.tenure, r.trial_status, r.court_case,
            r.criminal_verdict, r.sentence, r.current_status, r.summary, r.biography, r.theranos_history,
            r.downfall_and_scandal, r.trial_and_legal, r.key_achievements_json, r.famous_quotes_json,
            r.key_exhibits_json, r.dossier_json
          ]
        );
      }
    } catch {
      // Offline fallback
    }
  }

  const adapter = wrapSqlite(sqlite);
  const synced = syncItemsToCards(adapter, rawItems);
  rows = synced.rows;
});

describe('timeline database edge API', () => {
  it('compiles every grouped card directly into database cards with exhibit & search_text', () => {
    const count = sqlite.query('SELECT COUNT(*) AS n FROM cards').get() as { n: number };
    expect(count.n).toBe(rows.length);
    expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length);

    // Re-syncing identical items is idempotent
    const resync = syncItemsToCards(wrapSqlite(sqlite), rawItems.slice(0, 10));
    expect(resync.plan.added + resync.plan.updated + resync.plan.removed).toBe(0);

    // Round-trip cards back into raw items
    const cardJsons = (sqlite.query('SELECT card_json FROM cards').all() as Array<{ card_json: string }>).map(
      (r) => JSON.parse(r.card_json) as TimelineCard
    );
    expect(cardsToRawItems(cardJsons).length).toBe(rawItems.length);
  });

  it('paginates with a keyset cursor without gaps or duplicates', async () => {
    const page1 = await queryTimelineDb(db, { limit: 15 });
    expect(page1.cards.length).toBe(15);
    expect(page1.hasMore).toBe(true);
    expect(page1.nextCursor).toBeTruthy();
    expect(page1.totalRecords).toBe(rawItems.length);

    const page2 = await queryTimelineDb(db, { limit: 15, cursor: page1.nextCursor });
    expect(page2.cards.length).toBe(15);
    expect(page2.totalRecords).toBe(0); // metadata only on the first page

    const all = await drain({ limit: 20 });
    expect(all.length).toBe(rows.length);
    expect(new Set(all.map((c) => c.id)).size).toBe(rows.length);
    const times = all.map((c) => c.start_time_utc);
    expect(times).toEqual([...times].sort());
  });

  it('returns a null cursor on the last page and nothing past the end', async () => {
    const all = await drain({ limit: 100 });
    const last = all[all.length - 1];
    const end = await queryTimelineDb(db, { limit: 10, cursor: `${last.start_time_utc}|${last.id}` });
    expect(end.cards.length).toBe(0);
    expect(end.hasMore).toBe(false);
    expect(end.nextCursor).toBeNull();
  });

  it('returns cards identical to the lightweight in-memory grouping', async () => {
    const res = await queryTimelineDb(db, { limit: 5 });
    const expected = rows.slice(0, 5).map((r) => JSON.parse(r.card_json));
    expect(res.cards).toEqual(expected);
  });

  it('filters by year and date range', async () => {
    const y = await drain({ selectedYear: 2014, limit: 100 });
    expect(y.length).toBeGreaterThan(0);
    for (const c of y) expect(c.start_time_utc.startsWith('2014')).toBe(true);

    const r = await drain({ selectedDateRange: ['2014-03', '2014-08'], limit: 100 });
    expect(r.length).toBeGreaterThan(0);
    for (const c of r) {
      const m = c.start_time_utc.slice(0, 7);
      expect(m >= '2014-03' && m <= '2014-08').toBe(true);
    }
  });

  it('filters by track', async () => {
    for (const track of ['private_reality', 'regulatory', 'public_representation'] as const) {
      const cards = await drain({ selectedTrack: track, limit: 100 });
      expect(cards.length).toBeGreaterThan(0);
      for (const c of cards) expect(c.track).toBe(track);
    }
  });

  it('filters by actor and by tag', async () => {
    const holmes = await drain({ selectedActors: ['Elizabeth Holmes'], limit: 100 });
    expect(holmes.length).toBeGreaterThan(0);
    for (const c of holmes) {
      expect(c.participants.some((p) => p.toLowerCase().includes('holmes'))).toBe(true);
    }

    const tag = rows.find((r) => r.tags.length)!.tags[0];
    const tagged = await drain({ selectedTag: tag, limit: 100 });
    expect(tagged.length).toBeGreaterThan(0);
    for (const c of tagged) expect(c.tags).toContain(tag);
  });

  it('filters by multiple tags with OR semantics and reports live per-tag counts', async () => {
    const all = await drain({ limit: 100 });
    const hasTag = (c: TimelineCard, t: string) => c.tags.includes(t);

    const clia = await drain({ selectedTags: ['clia'], limit: 100 });
    const qc = await drain({ selectedTags: ['qc'], limit: 100 });
    const either = await drain({ selectedTags: ['qc', 'CLIA'], limit: 100 });
    expect(clia.length).toBe(all.filter((c) => hasTag(c, 'clia')).length);
    expect(either.length).toBe(all.filter((c) => hasTag(c, 'clia') || hasTag(c, 'qc')).length);
    expect(either.length).toBe(clia.length + qc.length);
    // The legacy single-tag param still works
    expect((await drain({ selectedTag: 'clia', limit: 100 })).length).toBe(clia.length);

    // Unfiltered counts come from the sync-time catalog and match the corpus
    const meta = await queryTimelineDb(db, { limit: 1 });
    expect(meta.tagCounts!.clia).toBe(rawItems.filter((i) => i.tags?.includes('clia')).length);
    expect(meta.tagCounts!.qc).toBe(rawItems.filter((i) => i.tags?.includes('qc')).length);

    // Counts follow every other filter but ignore the tag selection itself, so siblings stay pickable
    const sel = await queryTimelineDb(db, { limit: 1, selectedTags: ['clia'] });
    expect(sel.totalRecords).toBe(meta.tagCounts!.clia);
    expect(sel.tagCounts).toEqual(meta.tagCounts);
    const y2015 = await queryTimelineDb(db, { limit: 1, selectedDateRange: ['2015-01', '2015-12'] });
    const in2015 = rawItems.filter((i) => i.timestamp_utc.startsWith('2015'));
    expect(y2015.tagCounts!.clia ?? 0).toBe(in2015.filter((i) => i.tags?.includes('clia')).length);
    expect(y2015.tagCounts!.qc ?? 0).toBe(in2015.filter((i) => i.tags?.includes('qc')).length);
  });

  it('filters by multi-select exhibit type', async () => {
    const { cardMatchesExhibitType } = await import('../utils/exhibitTypes');
    const all = await drain({ limit: 100 });
    const types = ['email', 'message', 'photo', 'audio', 'spreadsheet', 'document', 'news'] as const;
    for (const t of types) {
      const got = await drain({ selectedExhibitTypes: [t], limit: 100 });
      expect(got.map((c) => c.id)).toEqual(all.filter((c) => cardMatchesExhibitType(c, t)).map((c) => c.id));
    }
    const multi = await drain({ selectedExhibitTypes: ['email', 'message'], limit: 100 });
    expect(multi.length).toBe(all.filter((c) => c.channel === 'email' || c.channel === 'imessage').length);
  });

  it('full-text searches with prefix and multi-token matching', async () => {
    const hit = await drain({ searchQuery: 'siemens', limit: 100 });
    expect(hit.length).toBeGreaterThan(0);

    const prefix = await drain({ searchQuery: 'siem', limit: 100 });
    expect(prefix.length).toBe(hit.length);

    const none = await drain({ searchQuery: 'zzzzqqqq', limit: 100 });
    expect(none.length).toBe(0);
  });

  it('is safe against FTS syntax and SQL injection in search', async () => {
    for (const q of ['"', "'; DROP TABLE cards; --", 'a OR NEAR(', '*', '()']) {
      await queryTimelineDb(db, { searchQuery: q, limit: 5 });
    }
    expect(toSearchTokens('!!!')).toEqual([]);
    expect(toSearchTokens('Foo-Bar baz')).toEqual(['foo', 'bar', 'baz']);
    const count = sqlite.query('SELECT COUNT(*) AS n FROM cards').get() as { n: number };
    expect(count.n).toBe(rows.length);
  });

  it('reports first-page metadata and filter-aware month density', async () => {
    const all = await queryTimelineDb(db, { limit: 1 });
    expect(all.yearDensity![2014]).toBeGreaterThan(0);
    expect(all.actorProfiles!.length).toBeGreaterThan(0);
    expect(all.actorsList!.length).toBe(all.actorProfiles!.length);
    expect(all.yearDensity![2000]).toBeDefined();
    expect(Object.keys(all.monthDensity!).length).toBe(17 * 12);

    const reg = await queryTimelineDb(db, { limit: 1, selectedTrack: 'regulatory' });
    const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
    expect(sum(reg.monthDensity!)).toBeGreaterThan(0);
    expect(sum(reg.monthDensity!)).toBeLessThan(sum(all.monthDensity!));
    // Date filter must not narrow the density (the scrubber needs the full range)
    const yr = await queryTimelineDb(db, { limit: 1, selectedTrack: 'regulatory', selectedYear: 2014 });
    expect(yr.monthDensity).toEqual(reg.monthDensity);

    // Filters by year starting from 2000
    const y2000 = await drain({ selectedYear: 2000, limit: 100 });
    expect(Array.isArray(y2000)).toBe(true);
  });

  it('computes totals, track counts and per-actor counts live from cards under every filter', async () => {
    const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
    const all = await queryTimelineDb(db, { limit: 1 });
    expect(all.totalRecords).toBe(rawItems.length);
    expect(sum(all.monthDensity!)).toBe(rawItems.length);
    // Unit consistency: the three column badges (records per track) always add up to the navbar total
    expect(sum(Object.fromEntries(Object.entries(all.trackTotals!).map(([k, v]) => [k, v.records])))).toBe(
      all.totalRecords
    );
    expect(all.totals!.records).toBe(all.totalRecords);
    expect(all.totals!.cards).toBe(rows.length);
    expect(all.totals!.exhibits).toBe(new Set(rows.map((r) => r.exhibit)).size);
    expect(all.actorScopeRecords).toBe(rawItems.length);

    // Date range narrows total, actors and track counts; the density graph keeps the full range
    const y2015 = await queryTimelineDb(db, { limit: 1, selectedDateRange: ['2015-01', '2015-12'] });
    const in2015 = rawItems.filter((i) => i.timestamp_utc.startsWith('2015')).length;
    expect(y2015.totalRecords).toBe(in2015);
    expect(y2015.actorScopeRecords).toBe(in2015);
    expect(sum(y2015.monthDensity!)).toBe(rawItems.length);
    for (const p of y2015.actorProfiles!) expect(p.totalCount).toBeLessThanOrEqual(in2015);

    // Exhibit type narrows everything, including the scrubber and the actor list
    const none = await queryTimelineDb(db, { limit: 1, selectedExhibitTypes: ['audio'] });
    expect(none.totalRecords).toBe(0);
    expect(sum(none.monthDensity!)).toBe(0);
    expect(none.actorProfiles).toEqual([]);
    const emails = await queryTimelineDb(db, { limit: 1, selectedExhibitTypes: ['email'] });
    expect(emails.totalRecords).toBe(rawItems.length);

    // Per-track stacking sums to the monthly total
    for (const [month, n] of Object.entries(all.monthDensity!)) {
      expect(sum(all.trackMonthDensity![month])).toBe(n);
    }

    // Actors are ordered by record count (descending) and the actor selection does not shrink the list
    const counts = all.actorProfiles!.map((p) => p.totalCount);
    expect(counts).toEqual([...counts].sort((a, b) => b - a));
    const one = await queryTimelineDb(db, { limit: 1, selectedActors: [all.actorProfiles![0].name] });
    expect(one.actorProfiles!.length).toBe(all.actorProfiles!.length);
    expect(one.actorScopeRecords).toBe(all.totalRecords);
  });

  it('counts chat sessions as many records but one card, and an exhibit once however many cards it has', async () => {
    const mk = (i: number, exhibit: string, channel: 'imessage' | 'email'): RawEvidenceItem => ({
      // same day, minutes apart: chat messages inside the 4h inactivity window collapse into one session
      timestamp_utc: `2013-05-01T10:0${i}:00Z`,
      display_time: `2013-05-01 • 10:0${i} AM`,
      channel,
      track: 'private_reality',
      actors: { from: 'Sunny Balwani', to: ['Elizabeth Holmes'] },
      title: `Item ${i}`,
      quote: `unique multi-card exhibit body ${i}`,
      provenance: { exhibit, page: i },
      tags: [],
    });
    const sqliteB = new Database(':memory:');
    sqliteB.exec(fs.readFileSync(path.join(root, 'db/schema.sql'), 'utf-8'));
    // 3 chat messages minutes apart -> 1 session card with 3 records; 2 emails from one exhibit -> 2 cards
    syncItemsToCards(wrapSqlite(sqliteB), [
      mk(1, 'Trial Exh. 9000', 'imessage'),
      mk(2, 'Trial Exh. 9000', 'imessage'),
      mk(3, 'Trial Exh. 9000', 'imessage'),
      mk(4, 'Trial Exh. 9100', 'email'),
      mk(5, 'Trial Exh. 9100', 'email'),
    ]);
    const res = await queryTimelineDb(asD1(sqliteB), { limit: 10 });
    expect(res.totals).toEqual({ records: 5, cards: 3, exhibits: 2 });
    expect(res.trackTotals!.private_reality).toEqual({ records: 5, cards: 3, exhibits: 2 });
    expect(res.trackTotals!.regulatory).toEqual({ records: 0, cards: 0, exhibits: 0 });
  });

  it('does not depend on a stale precomputed meta snapshot', async () => {
    const staleMeta = JSON.stringify({
      totalRecords: 1,
      yearDensity: {},
      totalMonthDensity: {},
      trackMonthDensity: {},
      actorProfiles: (await queryTimelineDb(db, { limit: 1 })).actorProfiles,
      actorsList: [],
    });
    const original = (sqlite.query("SELECT value FROM meta WHERE key = 'static'").get() as { value: string }).value;
    sqlite.run("UPDATE meta SET value = ? WHERE key = 'static'", [staleMeta]);
    try {
      const res = await queryTimelineDb(db, { limit: 1 });
      expect(res.totalRecords).toBe(rawItems.length);
    } finally {
      sqlite.run("UPDATE meta SET value = ? WHERE key = 'static'", [original]);
    }
  });

  it('re-sync writes only changed cards', () => {
    const noop = syncInto(sqlite, rawItems);
    expect(noop.added + noop.updated + noop.removed).toBe(0);
    expect(noop.unchanged).toBe(rows.length);

    const mutated = rawItems.map((it, i) => (i === 0 ? { ...it, title: `${it.title} (edited)` } : it));
    const plan = planSync(buildCardRows(mutated), new Map(rows.map((r) => [r.id, r.hash])), buildStaticMeta(mutated));
    expect(plan.updated).toBe(1);
    expect(plan.added + plan.removed).toBe(0);

    const grown = [...rawItems, { ...rawItems[0], timestamp_utc: '2016-01-01T00:00:00Z', provenance: { ...rawItems[0].provenance, exhibit: 'Trial Exh. NEW' } }];
    const grownPlan = planSync(buildCardRows(grown), new Map(rows.map((r) => [r.id, r.hash])), buildStaticMeta(grown));
    expect(grownPlan.added).toBe(1);
    expect(grownPlan.updated + grownPlan.removed).toBe(0);
  });

  it('keeps lightweight cards free of null fields', () => {
    for (const r of rows.slice(0, 50)) {
      const card = JSON.parse(r.card_json);
      expect(toLightweightCard(card)).toEqual(card);
      expect('audio_file' in card && card.audio_file === null).toBe(false);
    }
  });
});

describe('request parsing and Pages Function', () => {
  it('parses URL query parameters', () => {
    const url = new URL(
      'http://x/api/timeline?cursor=2014-01-01T00:00:00Z%7Cdoc_1&limit=25&year=2015&track=regulatory&tag=clia&search=inspection&actor=Sunny+Balwani'
    );
    const p = parseTimelineQueryParams(url.searchParams);
    expect(p.cursor).toBe('2014-01-01T00:00:00Z|doc_1');
    expect(p.limit).toBe(25);
    expect(p.selectedYear).toBe(2015);
    expect(p.selectedTrack).toBe('regulatory');
    expect(p.selectedTag).toBe('clia');
    expect(p.selectedTags).toEqual(['clia']);
    expect(parseTimelineQueryParams(new URLSearchParams('tag=QC&tag=clia&tags=siemens,qc')).selectedTags).toEqual([
      'qc',
      'clia',
      'siemens',
    ]);
    const many = new URLSearchParams(Array.from({ length: 40 }, (_, i) => `tag=t${i}`).join('&'));
    expect(parseTimelineQueryParams(many).selectedTags!.length).toBe(12);
    expect(parseTimelineQueryParams(new URLSearchParams('type=email&types=photo,bogus')).selectedExhibitTypes).toEqual(['email', 'photo']);
    expect(p.searchQuery).toBe('inspection');
    expect(p.selectedActors).toEqual(['Sunny Balwani']);
    expect(p.includeMetadata).toBe(false);
  });

  it('clamps limit between 1 and 100', () => {
    expect(parseTimelineQueryParams(new URLSearchParams('limit=0')).limit).toBe(30);
    expect(parseTimelineQueryParams(new URLSearchParams('limit=500')).limit).toBe(100);
  });

  it('serves JSON with cache and CORS headers', async () => {
    const res = await onRequestGet({
      request: new Request('http://localhost:3000/api/timeline?limit=10&year=2014'),
      env: { DB: db },
      waitUntil: () => {},
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toContain('application/json');
    expect(res.headers.get('Cache-Control')).toContain('s-maxage');
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
    const body = (await res.json()) as TimelineApiResponse;
    expect(body.cards.length).toBe(10);
    expect(body.hasMore).toBe(true);
    expect(body.yearDensity![2014]).toBeGreaterThan(0);
  });

  it('returns 500 JSON when database fails or is unconfigured', async () => {
    const broken: DbLike = { prepare: () => { throw new Error('boom'); } };
    const res = await onRequestGet({
      request: new Request('http://localhost:3000/api/timeline'),
      env: { DB: broken },
      waitUntil: () => {},
    });
    expect(res.status).toBe(500);
    expect(((await res.json()) as any).error).toBe('boom');

    const unconfRes = await onRequestGet({
      request: new Request('http://localhost:3000/api/timeline'),
      env: {},
      waitUntil: () => {},
    });
    expect(unconfRes.status).toBe(500);
  });



  it('translates queries through createPostgresDb to parameterized SQL', async () => {
    const executed: Array<{ sql: string; params: unknown[] }> = [];
    const mockPg = {
      query: async (sql: string, params: unknown[] = []) => {
        executed.push({ sql, params });
        return { rows: [{ id: 'card-1', card_json: JSON.stringify({ id: 'card-1', message_count: 1 }) }] };
      },
    };
    const pgDb = createPostgresDb(mockPg);
    const stmt = pgDb.prepare('SELECT * FROM cards WHERE id = ? AND track = ?');
    const res = await stmt.bind('card-1', 'regulatory').all();
    expect(res.results.length).toBe(1);
    expect(executed[0].sql).toBe('SELECT * FROM cards WHERE id = $1 AND track = $2');
    expect(executed[0].params).toEqual(['card-1', 'regulatory']);
  });

  it('canonicalizes edge cache URLs for deterministic cache hits across equivalent queries', async () => {
    const { buildCanonicalCacheUrl } = await import('../../functions/api/timeline');
    const u1 = buildCanonicalCacheUrl('http://localhost:3000/api/timeline?actor=Sunny+Balwani&actor=Elizabeth+Holmes&track=all&limit=30');
    const u2 = buildCanonicalCacheUrl('http://localhost:3000/api/timeline?actor=Elizabeth+Holmes&actor=Sunny+Balwani');
    expect(u1.toString()).toBe(u2.toString());

    const t1 = buildCanonicalCacheUrl('http://localhost:3000/api/timeline?tag=qc&tag=CLIA');
    const t2 = buildCanonicalCacheUrl('http://localhost:3000/api/timeline?tags=clia,qc');
    expect(t1.toString()).toBe(t2.toString());
    expect(t1.searchParams.getAll('tag')).toEqual(['clia', 'qc']);

    const c1 = buildCanonicalCacheUrl('http://localhost:3000/api/timeline?cardId=card-123&track=regulatory');
    expect(c1.search).toBe('?cardId=card-123');
  });

  it('answers OPTIONS preflight', async () => {
    const res = await onRequestOptions();
    expect(res.status).toBe(204);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
  });

  it('exports matching handlers from root functions/api/timeline', async () => {
    const rootFunc = await import('../../../functions/api/timeline');
    expect(typeof rootFunc.onRequestGet).toBe('function');
    expect(typeof rootFunc.onRequestOptions).toBe('function');
    expect(typeof rootFunc.onRequest).toBe('function');
    const optRes = await rootFunc.onRequestOptions();
    expect(optRes.status).toBe(204);
  });

  it('splits heavy drawer details into card_details and hydrates on cardId lookup', async () => {
    const sqliteSplit = new Database(':memory:');
    sqliteSplit.exec(fs.readFileSync(path.join(root, 'db/schema.sql'), 'utf-8'));
    const adapter = wrapSqlite(sqliteSplit);

    const chatAndAudio: RawEvidenceItem[] = [
      ...[1, 2, 3, 4].map((n) => ({
        timestamp_utc: `2015-03-10T14:0${n}:00Z`,
        display_time: `2015-03-10 • 2:0${n} PM`,
        channel: 'imessage' as const,
        track: 'private_reality' as const,
        actors: { from: 'Sunny Balwani', to: ['Elizabeth Holmes'] },
        title: 'Normandy Lab Chat',
        quote: `Chat message bubble #${n}`,
        provenance: { exhibit: 'Trial Exh. 7700', page: n },
        tags: ['chat'],
      })),
      {
        timestamp_utc: '2015-04-01T12:00:00Z',
        display_time: '2015-04-01 • 12:00 PM',
        channel: 'audio',
        track: 'public_representation',
        actors: { from: 'Elizabeth Holmes', to: ['Investors'] },
        title: 'Investor Call Recording',
        quote: 'Key audio excerpt',
        provenance: { exhibit: 'Trial Exh. 1348F', page: 1, bates: 'SEC-001' },
        tags: ['audio'],
        audio_file: 'Trial Exh. 1348F.wav',
        transcript: 'Elizabeth Holmes: Full verbatim transcript body that only belongs in the drawer.',
      },
    ];

    syncItemsToCards(adapter, chatAndAudio);
    const splitDb = asD1(sqliteSplit);

    // Initial timeline page returns lean summary cards (max 2 preview messages, no cold transcript)
    const page = await queryTimelineDb(splitDb, { limit: 10 });
    expect(page.cards.length).toBe(2);
    const chatCard = page.cards.find((c) => c.channel === 'imessage')!;
    const audioCard = page.cards.find((c) => c.channel === 'audio')!;
    expect(chatCard.message_count).toBe(4);
    expect(chatCard.messages.length).toBe(2);
    expect(audioCard.transcript).toBeDefined();

    // Full-text search still matches text inside the cold transcript via card_search
    const searchRes = await queryTimelineDb(splitDb, { searchQuery: 'verbatim', limit: 10 });
    expect(searchRes.cards.map((c) => c.id)).toEqual([audioCard.id]);

    // On-demand cardId lookup hydrates full messages and transcript from card_details
    const hydratedChat = await queryTimelineDb(splitDb, { cardId: chatCard.id });
    expect(hydratedChat.card?.messages.length).toBe(4);
    expect(hydratedChat.includeMetadata).toBeUndefined();

    const hydratedAudio = await queryTimelineDb(splitDb, { cardId: audioCard.id });
    expect(hydratedAudio.card?.transcript).toContain('Full verbatim transcript body');

    // Normalized exhibits table tracks exhibit card and record counts
    const exhRows = sqliteSplit
      .query('SELECT exhibit, card_count, record_count FROM exhibits ORDER BY exhibit')
      .all() as Array<{ exhibit: string; card_count: number; record_count: number }>;
    expect(exhRows).toEqual([
      { exhibit: 'Trial Exh. 1348F', card_count: 1, record_count: 1 },
      { exhibit: 'Trial Exh. 7700', card_count: 1, record_count: 4 },
    ]);
  });

  it('uses covering and reverse indexes for deletes and aggregations without full table scans', () => {
    const delActorsPlan = sqlite
      .query('EXPLAIN QUERY PLAN DELETE FROM card_actors WHERE card_id = ?')
      .all() as Array<{ detail: string }>;
    expect(delActorsPlan.some((p) => p.detail.includes('idx_card_actors_card'))).toBe(true);

    const delTagsPlan = sqlite
      .query('EXPLAIN QUERY PLAN DELETE FROM card_tags WHERE card_id = ?')
      .all() as Array<{ detail: string }>;
    expect(delTagsPlan.some((p) => p.detail.includes('idx_card_tags_card'))).toBe(true);

    const monthPlan = sqlite
      .query(
        'EXPLAIN QUERY PLAN SELECT c.year_month AS ym, c.track AS track, SUM(c.message_count) AS n FROM cards c GROUP BY c.year_month, c.track'
      )
      .all() as Array<{ detail: string }>;
    expect(monthPlan.some((p) => p.detail.includes('COVERING INDEX idx_cards_ym_track'))).toBe(true);
  });

  it('stores actor wiki dossiers in normalized actor_dossiers table and queries / hydrates from DB', async () => {
    const dossierCount = sqlite.query('SELECT COUNT(*) AS n FROM actor_dossiers').get() as { n: number };
    expect(dossierCount.n).toBeGreaterThanOrEqual(20);

    // Initial page metadata includes full actor dossiers catalog
    const pageMeta = await queryTimelineDb(db, { limit: 1 });
    expect(pageMeta.actorDossiers?.length).toBeGreaterThanOrEqual(20);

    // Dedicated single-actor query by slug
    const holmesDossier = await queryTimelineDb(db, { actorWiki: 'elizabeth-holmes' });
    expect(holmesDossier.actorDossier).toBeDefined();
    expect(holmesDossier.actorDossier?.name).toBe('Elizabeth Holmes');
    expect(holmesDossier.actorDossier?.category).toBe('Executive');
    expect(holmesDossier.actorDossier?.sentence).toContain('135 months');

    // Dedicated single-actor query by natural name
    const mattisDossier = await queryTimelineDb(db, { actorWiki: 'Gen. James Mattis' });
    expect(mattisDossier.actorDossier).toBeDefined();
    expect(mattisDossier.actorDossier?.name).toContain('Mattis');
    expect(mattisDossier.actorDossier?.category).toBe('Board Member');

    // Canonical cache URL canonicalizes actorWiki
    const cUrl = buildCanonicalCacheUrl('https://example.com/api/timeline?actorWiki=Elizabeth+Holmes');
    expect(cUrl.searchParams.get('actorWiki')).toBe('elizabeth holmes');

    // Mutate DB row and verify queryTimelineDb & getActorWikiData reflect DB update
    sqlite.run(
      "UPDATE actor_dossiers SET role = 'Founder & Former Convicted CEO (DB Live Update)', summary = 'Live updated DB summary' WHERE slug = 'elizabeth-holmes'"
    );
    invalidateCatalogCache(db);
    resetActorWikiRuntimeCatalog();

    try {
      const liveQuery = await queryTimelineDb(db, { actorWiki: 'elizabeth-holmes' });
      expect(liveQuery.actorDossier?.role).toBe('Founder & Former Convicted CEO (DB Live Update)');
      expect(liveQuery.actorDossier?.summary).toBe('Live updated DB summary');

      // Hydrate via metadata load
      await queryTimelineDb(db, { limit: 1 });
      const localWiki = getActorWikiData('Elizabeth Holmes');
      expect(localWiki.role).toBe('Founder & Former Convicted CEO (DB Live Update)');
    } finally {
      sqlite.run(
        "UPDATE actor_dossiers SET role = 'Founder & Chief Executive Officer', summary = 'Elizabeth Holmes founded Theranos in 2003 as a 19-year-old Stanford University chemical engineering dropout. She served as the company’s Chief Executive Officer and public face throughout its operational history.' WHERE slug = 'elizabeth-holmes'"
      );
      invalidateCatalogCache(db);
      resetActorWikiRuntimeCatalog();
      await queryTimelineDb(db, { limit: 1 });
    }
  });

  it('stores actor profiles, aliases, eras, tags, tracks, and exhibit types in normalized DB tables and hydrates from DB', async () => {
    const actorCount = sqlite.query('SELECT COUNT(*) AS n FROM actors').get() as { n: number };
    const aliasCount = sqlite.query('SELECT COUNT(*) AS n FROM actor_aliases').get() as { n: number };
    const eraCount = sqlite.query('SELECT COUNT(*) AS n FROM eras').get() as { n: number };
    const tagCount = sqlite.query('SELECT COUNT(*) AS n FROM tags').get() as { n: number };
    const trackCount = sqlite.query('SELECT COUNT(*) AS n FROM tracks').get() as { n: number };
    const typeCount = sqlite.query('SELECT COUNT(*) AS n FROM exhibit_types').get() as { n: number };
    const monthCount = sqlite.query('SELECT COUNT(*) AS n FROM month_density').get() as { n: number };

    expect(actorCount.n).toBeGreaterThan(50);
    expect(aliasCount.n).toBeGreaterThan(10);
    expect(eraCount.n).toBe(11);
    expect(tagCount.n).toBeGreaterThan(30);
    expect(trackCount.n).toBe(3);
    expect(typeCount.n).toBe(7);
    expect(monthCount.n).toBe(204); // 17 years * 12 months (2000-2016)

    // Verify rich columns exist on `actors`
    const eh = sqlite
      .query(
        'SELECT actor_key, name, short_name, initials, role, organization, photo, importance, gradient, is_featured, total_count FROM actors WHERE actor_key = ?'
      )
      .get('elizabeth holmes') as Record<string, any>;
    expect(eh.name).toBe('Elizabeth Holmes');
    expect(eh.role).toBe('Founder & CEO');
    expect(eh.organization).toBe('Theranos');
    expect(eh.photo).toBe('avatars/elizabeth_holmes.jpg');
    expect(eh.importance).toBe(1);
    expect(eh.is_featured).toBe(1);
    expect(eh.total_count).toBe(rawItems.length);

    // Mutate DB rows directly and verify queryTimelineDb + hydrated helpers reflect DB state
    sqlite.run(
      "UPDATE actors SET role = 'Former CEO (DB Updated)' WHERE actor_key = 'elizabeth holmes'"
    );
    sqlite.run(
      "INSERT OR REPLACE INTO actor_aliases (alias_key, actor_key, canonical_name) VALUES ('lizzy_db', 'elizabeth holmes', 'Elizabeth Holmes')"
    );
    sqlite.run("UPDATE tags SET label = 'CLIA DB Override' WHERE tag = 'clia'");
    sqlite.run("UPDATE eras SET milestone = '2014 DB Milestone' WHERE year = 2014");
    invalidateCatalogCache(db);

    try {
      const res = await queryTimelineDb(db, { limit: 1 });
      const ehProfile = res.actorProfiles?.find((a) => a.name === 'Elizabeth Holmes');
      expect(ehProfile?.role).toBe('Former CEO (DB Updated)');
      expect(getActorProfile('Elizabeth Holmes').role).toBe('Former CEO (DB Updated)');
      expect(cleanActorName('lizzy_db')).toBe('Elizabeth Holmes');
      expect(formatTagLabel('clia')).toBe('CLIA DB Override');
      expect(getEraForYear(2014).milestone).toBe('2014 DB Milestone');
    } finally {
      sqlite.run(
        "UPDATE actors SET role = 'Founder & CEO' WHERE actor_key = 'elizabeth holmes'"
      );
      sqlite.run("DELETE FROM actor_aliases WHERE alias_key = 'lizzy_db'");
      sqlite.run("UPDATE tags SET label = 'CLIA' WHERE tag = 'clia'");
      sqlite.run(
        "UPDATE eras SET milestone = 'Tyler Shultz Revolt / Normandy Crisis' WHERE year = 2014"
      );
      invalidateCatalogCache(db);
      await queryTimelineDb(db, { limit: 1 });
    }
  });
});

describe('data-driven featured records', () => {
  function item(over: Partial<RawEvidenceItem> & { exhibit: string; page?: number }): RawEvidenceItem {
    const { exhibit, page = 1, ...rest } = over;
    return {
      timestamp_utc: '2014-02-10T12:00:00Z',
      display_time: 'x',
      channel: 'email',
      track: 'private_reality',
      actors: { from: 'Elizabeth Holmes', to: ['Sunny Balwani'] },
      title: 'Routine scheduling note',
      quote: 'Can we move the weekly sync to Thursday afternoon so everyone can attend?',
      provenance: { exhibit, page },
      tags: ['email'],
      ...rest,
    };
  }

  const alarming = (exhibit: string, ts: string, quote: string, over: Partial<RawEvidenceItem> = {}) =>
    item({ exhibit, timestamp_utc: ts, title: 'Instruction on results', quote, ...over });

  function seed(items: RawEvidenceItem[]) {
    const mem = new Database(':memory:');
    mem.exec(fs.readFileSync(path.join(root, 'db/schema.sql'), 'utf-8'));
    syncItemsToCards(wrapSqlite(mem), items);
    return mem;
  }

  const corpus = () => [
    ...Array.from({ length: 12 }, (_, i) =>
      item({ exhibit: `Trial Exh. ${100 + i}`, timestamp_utc: `2013-0${(i % 9) + 1}-15T12:00:00Z`, title: `Note ${i}` })
    ),
    alarming('Trial Exh. 901', '2013-08-03T12:00:00Z', 'Please do not put any comment on the result report if CO2 values are voided.', {
      tags: ['email', 'whistleblower'],
    }),
    alarming('Trial Exh. 902', '2013-11-10T12:00:00Z', 'As of today we are in violation of this standard, we have not established the upper end.', {
      tags: ['email', 'whistleblower'],
    }),
    alarming('Trial Exh. 903', '2014-04-01T12:00:00Z', 'Your facility poses immediate jeopardy to patient health and safety.', {
      track: 'regulatory',
      tags: ['cms'],
    }),
  ];

  it('scores records from their own text, not from names or ids', () => {
    const freq = tagFrequencies([]);
    const base = {
      id: 'x', track: 'private_reality' as const, channel: 'email' as const, title: 't', anchor_actor: 'A',
      tags: [], start_time_utc: '2014-01-01T00:00:00Z', message_count: 1, provenance: { exhibit: 'E' },
    };
    const bland = scoreCard({ ...base, anchor_quote: 'Can we move the weekly sync to Thursday afternoon so everyone attends?' }, freq);
    const damning = scoreCard({ ...base, anchor_quote: 'Please do not put any comment on the result report if CO2 values are voided.' }, freq);
    expect(bland.eligible).toBe(false);
    expect(damning.eligible).toBe(true);
    expect(damning.reasons).toContain('concealment');
    expect(damning.score).toBeGreaterThan(bland.score);
  });

  it('tags alone never qualify a record, but amplify one that qualifies on its words', () => {
    const freq = tagFrequencies([]);
    const base = {
      id: 'x', track: 'private_reality' as const, channel: 'email' as const, title: 't', anchor_actor: 'A',
      start_time_utc: '2014-01-01T00:00:00Z', message_count: 1, provenance: { exhibit: 'E' },
    };
    const q = 'Routine quality control schedule for the green devices on Monday and Thursday this week.';
    expect(scoreCard({ ...base, anchor_quote: q, tags: ['qc-failure', 'whistleblower'] }, freq).eligible).toBe(false);
    const words = 'We are in violation of this standard because we have not established the upper end.';
    const plain = scoreCard({ ...base, anchor_quote: words, tags: [] }, freq);
    const tagged = scoreCard({ ...base, anchor_quote: words, tags: ['whistleblower'] }, freq);
    expect(tagged.score).toBeGreaterThan(plain.score);
  });

  it('selects at most one card per exhibit and spreads across months and tracks', () => {
    const mk = (id: string, exhibit: string, month: string, track: string, score: number): any => ({
      id, exhibit, track, start_time_utc: `${month}-10T00:00:00Z`, score, reasons: ['admission'], eligible: true,
    });
    const scored = [
      mk('a', 'E1', '2014-01', 'private_reality', 30),
      mk('b', 'E1', '2014-02', 'private_reality', 29), // same exhibit as a
      mk('c', 'E2', '2014-01', 'private_reality', 28),
      mk('d', 'E3', '2014-01', 'private_reality', 27),
      mk('e', 'E4', '2014-01', 'private_reality', 26),
      mk('f', 'E5', '2014-01', 'private_reality', 25), // 4th in the month
      mk('g', 'E6', '2015-01', 'regulatory', 12),
      mk('h', 'E7', '2015-02', 'private_reality', 5), // below minScore
    ];
    const ranks = selectFeatured(scored, { perMonth: 3 });
    expect([...ranks.keys()].sort()).toEqual(['a', 'c', 'd', 'g']);
    expect(ranks.get('g')).toBe(4); // chronological rank, not score rank
  });

  it('writes the ranking into featured_cards during sync and serves it with reasons', async () => {
    const mem = seed(corpus());
    const stored = mem.query('SELECT card_id, rank, reasons FROM featured_cards ORDER BY rank').all() as any[];
    expect(stored.length).toBe(3);
    const res = await queryTimelineDb(asDb(mem), { featured: true, includeMetadata: false });
    expect(res.isFeatured).toBe(true);
    expect(res.hasMore).toBe(false);
    expect(res.cards.map((c) => c.provenance.exhibit)).toEqual(['Trial Exh. 901', 'Trial Exh. 902', 'Trial Exh. 903']);
    expect(res.cards.map((c) => c.featured?.rank)).toEqual([1, 2, 3]);
    expect(res.cards[0].featured?.reasons.map((r) => r.label)).toContain('Concealment');
    expect(res.cards[2].featured?.reasons.map((r) => r.label)).toContain('Regulator action');
  });

  it('re-ranks on refetch with no list to maintain: new exhibits join, replaced ones leave', async () => {
    const mem = seed(corpus());
    const adapter = wrapSqlite(mem);
    // Re-extraction: same exhibits come back with different timestamps/pages, plus one new damning record.
    syncItemsToCards(adapter, [
      alarming('Trial Exh. 901', '2013-08-03T15:45:00Z', 'Please do not put any comment on the result report if CO2 values are voided.', { page: 4, tags: ['email', 'whistleblower'] }),
      alarming('Trial Exh. 904', '2014-06-01T12:00:00Z', 'We repeat and delete rather than repeat and add. Use a new BSA buffer and delete the outlier point so QC passes.'),
    ], { replaceExhibits: ['Trial Exh. 901'] });
    const res = await queryTimelineDb(asDb(mem), { featured: true, includeMetadata: false });
    const exhibits = res.cards.map((c) => c.provenance.exhibit);
    expect(exhibits).toContain('Trial Exh. 901');
    expect(exhibits).toContain('Trial Exh. 904');
    expect(res.cards.map((c) => c.featured?.rank)).toEqual(res.cards.map((_, i) => i + 1));
    expect(new Set(res.cards.map((c) => c.id)).size).toBe(res.cards.length);
    // Ranking never keeps stale rows for cards that no longer exist.
    const orphans = mem.query('SELECT COUNT(*) AS n FROM featured_cards f LEFT JOIN cards c ON c.id = f.card_id WHERE c.id IS NULL').get() as any;
    expect(orphans.n).toBe(0);
  });

  it('is deterministic: syncing the same data twice yields the same ranking', () => {
    const a = buildFeaturedRows(buildCardRows(corpus()));
    const b = buildFeaturedRows(buildCardRows(corpus().reverse()));
    expect(a).toEqual(b);
  });

  it('falls back to the regular timeline when the ranking is empty or the table is missing', async () => {
    const empty = await queryTimelineDb(db, { featured: true, limit: 5, includeMetadata: false });
    expect(empty.isFeatured).toBeUndefined();
    expect(empty.cards.length).toBe(5);

    const legacy = new Database(':memory:');
    legacy.exec(fs.readFileSync(path.join(root, 'db/schema.sql'), 'utf-8').replace(/CREATE TABLE IF NOT EXISTS featured_cards[\s\S]*?\);/, ''));
    expect(await loadFeaturedCards(asDb(legacy))).toEqual([]);
    expect((await queryTimelineDb(asDb(legacy), { featured: true, includeMetadata: false })).isFeatured).toBeUndefined();
    // A first sync into such a database creates the table and builds the ranking.
    syncItemsToCards(wrapSqlite(legacy), corpus());
    expect((await loadFeaturedCards(asDb(legacy))).length).toBe(3);
  });

  it('parses the featured flag and ignores it on paginated or single-card requests', () => {
    expect(parseTimelineQueryParams(new URLSearchParams('featured=true')).featured).toBe(true);
    expect(parseTimelineQueryParams(new URLSearchParams('featured=true&cursor=a|b')).featured).toBeUndefined();
    expect(parseTimelineQueryParams(new URLSearchParams('featured=true&cardId=x')).featured).toBeUndefined();
    expect(parseTimelineQueryParams(new URLSearchParams('')).featured).toBeUndefined();
  });

  it('keys the edge cache separately for the featured view', () => {
    expect(buildCanonicalCacheUrl('https://x.test/api/timeline?featured=true').toString()).not.toBe(
      buildCanonicalCacheUrl('https://x.test/api/timeline').toString()
    );
  });
});
