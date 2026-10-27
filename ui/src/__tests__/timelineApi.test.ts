import { describe, it, expect, beforeAll } from 'bun:test';
import { Database } from 'bun:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import type { RawEvidenceItem, TimelineCard } from '../types';
import { parseTimelineQueryParams, type TimelineApiResponse } from '../utils/timelineApi';
import { toLightweightCard } from '../utils/timelineQueryEngine';
import { createSqliteBufferD1, queryTimelineDb, toFtsQuery, type D1Like } from '../server/timelineDb';
import { DEFAULT_BLOB_BASE_URL, DEFAULT_DB_BLOB_KEY } from '../server/sqliteBlobDb';
import {
  buildCardRows,
  buildStaticMeta,
  compileSqliteCards,
  insertRawEvidence,
  loadRawEvidence,
  planSync,
  type SqliteAdapter,
} from '../../scripts/lib/ingest';
import { onRequestGet, onRequestOptions } from '../../functions/api/timeline';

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

let rawItems: RawEvidenceItem[] = [];

/** Wraps bun:sqlite in the subset of the D1 API the edge code uses. */
function asD1(sqlite: Database): D1Like {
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
let db: D1Like;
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
  const dbPath = path.join(root, 'db/theranos.db');
  if (!fs.existsSync(dbPath)) {
    const res = await fetch(`${DEFAULT_BLOB_BASE_URL.replace(/\/+$/, '')}/${DEFAULT_DB_BLOB_KEY}`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    fs.writeFileSync(dbPath, bytes);
  }
  const canonicalDb = new Database(dbPath, { readonly: true });
  rawItems = loadRawEvidence(wrapSqlite(canonicalDb));
  canonicalDb.close();

  sqlite = new Database(':memory:');
  sqlite.exec(fs.readFileSync(path.join(root, 'db/schema.sql'), 'utf-8'));
  db = asD1(sqlite);
  const adapter = wrapSqlite(sqlite);
  insertRawEvidence(adapter, rawItems);
  const compiled = compileSqliteCards(adapter);
  rows = compiled.rows;
});

describe('timeline D1 edge API', () => {
  it('stores raw_evidence and compiles every grouped card into SQLite/D1 with unique ids', () => {
    const rawCount = sqlite.query('SELECT COUNT(*) AS n FROM raw_evidence').get() as { n: number };
    expect(rawCount.n).toBe(rawItems.length);
    // Re-inserting identical raw items is idempotent
    expect(insertRawEvidence(wrapSqlite(sqlite), rawItems.slice(0, 10))).toBe(0);

    const count = sqlite.query('SELECT COUNT(*) AS n FROM cards').get() as { n: number };
    expect(count.n).toBe(rows.length);
    expect(new Set(rows.map((r) => r.id)).size).toBe(rows.length);
    const fts = sqlite.query('SELECT COUNT(*) AS n FROM cards_fts').get() as { n: number };
    expect(fts.n).toBe(rows.length);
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
    expect(toFtsQuery('!!!')).toBeNull();
    expect(toFtsQuery('Foo-Bar baz')).toBe('"foo"* AND "bar"* AND "baz"*');
    const count = sqlite.query('SELECT COUNT(*) AS n FROM cards').get() as { n: number };
    expect(count.n).toBe(rows.length);
  });

  it('reports first-page metadata and filter-aware month density', async () => {
    const all = await queryTimelineDb(db, { limit: 1 });
    expect(all.yearDensity![2014]).toBeGreaterThan(0);
    expect(all.actorProfiles!.length).toBeGreaterThan(0);
    expect(all.actorsList!.length).toBe(all.actorProfiles!.length);
    expect(Object.keys(all.monthDensity!).length).toBe(9 * 12);

    const reg = await queryTimelineDb(db, { limit: 1, selectedTrack: 'regulatory' });
    const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
    expect(sum(reg.monthDensity!)).toBeGreaterThan(0);
    expect(sum(reg.monthDensity!)).toBeLessThan(sum(all.monthDensity!));
    // Date filter must not narrow the density (the scrubber needs the full range)
    const yr = await queryTimelineDb(db, { limit: 1, selectedTrack: 'regulatory', selectedYear: 2014 });
    expect(yr.monthDensity).toEqual(reg.monthDensity);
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

  it('returns 500 JSON when D1 fails', async () => {
    const broken: D1Like = { prepare: () => { throw new Error('boom'); } };
    const res = await onRequestGet({
      request: new Request('http://localhost:3000/api/timeline'),
      env: { DB: broken },
      waitUntil: () => {},
    });
    expect(res.status).toBe(500);
    expect(((await res.json()) as any).error).toBe('boom');
  });

  it('executes D1 queries directly against binary SQLite buffer (createSqliteBufferD1)', async () => {
    const dbBytes = fs.readFileSync(path.join(root, 'db/theranos.db'));
    const blobD1 = createSqliteBufferD1(dbBytes);
    const query = {
      limit: 15,
      selectedYear: 2014,
      selectedTrack: 'regulatory' as const,
      searchQuery: 'clia',
      includeMetadata: true,
    };
    const fromBlobBuf = await queryTimelineDb(blobD1, query);
    const fromSqlite = await queryTimelineDb(db, query);
    expect(fromBlobBuf).toEqual(fromSqlite);
  });

  it('fetches db/theranos.db from R2 blob when D1 binding is not configured', async () => {
    const res = await onRequestGet({
      request: new Request('http://localhost:3000/api/timeline?limit=15&year=2014&track=regulatory&search=clia'),
      env: {},
      waitUntil: () => {},
    });
    expect(res.status).toBe(200);
    const snapBody = (await res.json()) as TimelineApiResponse;
    const d1Body = await queryTimelineDb(db, {
      limit: 15,
      selectedYear: 2014,
      selectedTrack: 'regulatory',
      searchQuery: 'clia',
      includeMetadata: true,
    });
    expect(snapBody).toEqual(d1Body);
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
});
