/**
 * Direct PostgreSQL (Neon / Hyperdrive) synchronization and ingestion script.
 * Operates purely on PostgreSQL with zero SQLite dependencies.
 *
 * Usage:
 *   bun scripts/pg-sync.ts [--postgres-url <url>] [--import-json <path>] [--export-json <path>] [--replace-exhibits <ex1,ex2>] [--clean] [--re-rank]
 */
import fs from 'node:fs';
import path from 'node:path';
import { Client, types } from 'pg';
import type { RawEvidenceItem, TimelineCard } from '../src/types';
import {
  buildCardRows,
  buildStaticMeta,
  cardsToRawItems,
  deduplicateRawItems,
  mergeCardDetail,
  normalizeExhibitName,
  type CardRow,
  type StaticMeta,
} from './lib/ingest';
import { EXHIBIT_TYPES, cardMatchesExhibitType } from '../src/utils/exhibitTypes';
import { rankFeatured, type ScorableCard } from '../src/utils/notability';
import type { ActorWikiEntry } from '../src/utils/actorWikiData';
import actorDossiersSeed from '../db/seeds/actor_dossiers.json';

// Parse int8 (bigint) as JS numbers
types.setTypeParser(20, (val) => parseInt(val, 10));

const root = path.resolve(import.meta.dir, '..');
const repoRoot = path.resolve(root, '..');

function loadDotEnv(envFile: string) {
  if (!fs.existsSync(envFile)) return;
  for (const rawLine of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#') || !line.includes('=')) continue;
    const idx = line.indexOf('=');
    const key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

loadDotEnv(path.join(repoRoot, '.env'));
loadDotEnv(path.join(root, '.env'));

const args = process.argv.slice(2);
function opt(name: string, fallback = ''): string {
  const idx = args.indexOf(name);
  if (idx >= 0 && idx + 1 < args.length) return args[idx + 1];
  return fallback;
}

const clean = args.includes('--clean') || args.includes('--truncate');
const syncDossiersOnly = args.includes('--sync-dossiers') || args.includes('--dossiers-only');
const reRankOnly = args.includes('--re-rank') || args.includes('--re-rank-only');
const importJsonArg = opt('--import-json', '');
const exportJsonArg = opt('--export-json', '');
const replaceExhibitsArg = opt('--replace-exhibits', '');

const pgUrl =
  opt('--postgres-url') ||
  process.env.POSTGRES_URL ||
  process.env.DATABASE_URL;

if (!pgUrl) {
  console.error('Error: POSTGRES_URL or DATABASE_URL environment variable is required.');
  process.exit(1);
}

const pg = new Client({ connectionString: pgUrl });
await pg.connect();

// Apply idempotent PostgreSQL schema
const schemaSql = fs.readFileSync(path.join(root, 'db/schema.postgres.sql'), 'utf-8');
await pg.query(schemaSql);

async function batchInsert(
  client: Client,
  table: string,
  columns: string[],
  rows: Record<string, unknown>[],
  conflictTarget?: string
) {
  if (rows.length === 0) return;
  const chunkSize = 200;
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const valuePlaceholders: string[] = [];
    const values: unknown[] = [];
    let pIdx = 1;

    for (const row of chunk) {
      const rowParams: string[] = [];
      for (const col of columns) {
        rowParams.push(`$${pIdx++}`);
        values.push(row[col]);
      }
      valuePlaceholders.push(`(${rowParams.join(', ')})`);
    }

    let onConflict = 'ON CONFLICT DO NOTHING';
    if (conflictTarget) {
      const conflictCols = conflictTarget.split(',').map((s) => s.trim());
      const updateCols = columns
        .filter((col) => !conflictCols.includes(col))
        .map((col) => `${col} = EXCLUDED.${col}`)
        .join(', ');

      onConflict = updateCols.length > 0
        ? `ON CONFLICT (${conflictTarget}) DO UPDATE SET ${updateCols}`
        : `ON CONFLICT (${conflictTarget}) DO NOTHING`;
    }

    const sql = `INSERT INTO ${table} (${columns.join(', ')}) VALUES ${valuePlaceholders.join(
      ', '
    )} ${onConflict};`;

    await client.query(sql, values);
  }
}

async function syncActorDossiers(client: Client): Promise<number> {
  const actorDossierRows = Object.values(actorDossiersSeed as Record<string, ActorWikiEntry>).map((entry) => ({
    actor_key: (entry.canonicalName || entry.name).trim().toLowerCase(),
    slug: entry.slug,
    name: entry.name,
    canonical_name: entry.canonicalName,
    aliases_json: JSON.stringify(entry.aliases || []),
    role: entry.role,
    organization: entry.organization,
    category: entry.category,
    photo: entry.photo ?? null,
    gradient: entry.gradient ?? null,
    initials: entry.initials,
    born: entry.born ?? null,
    died: entry.died ?? null,
    education: entry.education ?? null,
    tenure: entry.tenure ?? null,
    trial_status: entry.trialStatus ?? null,
    court_case: entry.courtCase ?? null,
    criminal_verdict: entry.criminalVerdict ?? null,
    sentence: entry.sentence ?? null,
    current_status: entry.currentStatus ?? null,
    summary: entry.summary,
    biography: entry.biography,
    theranos_history: entry.theranosHistory,
    downfall_and_scandal: entry.downfallAndScandal ?? null,
    trial_and_legal: entry.trialAndLegal ?? null,
    key_achievements_json: JSON.stringify(entry.keyAchievements || []),
    famous_quotes_json: JSON.stringify(entry.famousQuotes || []),
    key_exhibits_json: JSON.stringify(entry.keyExhibits || []),
    dossier_json: JSON.stringify(entry),
  }));
  await batchInsert(
    client,
    'actor_dossiers',
    [
      'actor_key', 'slug', 'name', 'canonical_name', 'aliases_json', 'role',
      'organization', 'category', 'photo', 'gradient', 'initials', 'born',
      'died', 'education', 'tenure', 'trial_status', 'court_case',
      'criminal_verdict', 'sentence', 'current_status', 'summary',
      'biography', 'theranos_history', 'downfall_and_scandal', 'trial_and_legal',
      'key_achievements_json', 'famous_quotes_json', 'key_exhibits_json', 'dossier_json'
    ],
    actorDossierRows,
    'actor_key'
  );
  return actorDossierRows.length;
}

async function syncFeaturedCards(client: Client, cards: ScorableCard[]): Promise<number> {
  const featured = [...rankFeatured(cards)];
  await client.query('DELETE FROM featured_cards');
  await batchInsert(
    client,
    'featured_cards',
    ['card_id', 'rank', 'score', 'reasons'],
    featured.map(([card_id, v]) => ({
      card_id,
      rank: v.rank,
      score: v.score,
      reasons: JSON.stringify(v.reasons),
    })),
    'card_id'
  );
  return featured.length;
}

async function loadExistingCardsFromPg(client: Client): Promise<TimelineCard[]> {
  const res = await client.query<{ card_json: string; detail_json: string | null }>(
    'SELECT c.card_json, cd.detail_json FROM cards c LEFT JOIN card_details cd ON cd.card_id = c.id ORDER BY c.start_time_utc, c.id'
  );
  return res.rows.map((r) => mergeCardDetail(JSON.parse(r.card_json) as TimelineCard, r.detail_json));
}

// 0. Sync dossiers only directly into PostgreSQL
if (syncDossiersOnly) {
  console.log("Syncing actor wiki dossiers directly into PostgreSQL...");
  const count = await syncActorDossiers(pg);
  console.log(`✓ actor_dossiers: synced ${count} historical dossiers.`);
  await pg.end();
  process.exit(0);
}

// 1. Re-rank only directly from PostgreSQL cards
if (reRankOnly) {
  console.log('Re-ranking notable cards directly from PostgreSQL...');
  const cardRows = (await pg.query<{ card_json: string }>('SELECT card_json FROM cards')).rows;
  if (cardRows.length === 0) {
    console.warn('No cards found in PostgreSQL to rank.');
    await pg.end();
    process.exit(0);
  }
  const count = await syncFeaturedCards(
    pg,
    cardRows.map((r) => JSON.parse(r.card_json) as ScorableCard)
  );
  console.log(`✓ featured_cards: ranked ${count} notable card(s) directly from PostgreSQL.`);
  await pg.end();
  process.exit(0);
}

// 2. Export JSON directly from PostgreSQL
if (exportJsonArg) {
  console.log(`Exporting timeline records directly from PostgreSQL...`);
  const cards = await loadExistingCardsFromPg(pg);
  const raw = cardsToRawItems(cards);
  const outPath = path.resolve(process.cwd(), exportJsonArg);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(raw, null, 2), 'utf8');
  console.log(`✓ Exported ${raw.length} items (${cards.length} cards) to ${outPath}`);
  await pg.end();
  process.exit(0);
}

// 3. Import JSON / Sync directly into PostgreSQL
if (importJsonArg || clean) {
  const inPath = importJsonArg ? path.resolve(process.cwd(), importJsonArg) : '';
  const incomingItems: RawEvidenceItem[] = inPath && fs.existsSync(inPath)
    ? JSON.parse(fs.readFileSync(inPath, 'utf8'))
    : [];

  const replaceExhibits = replaceExhibitsArg
    ? replaceExhibitsArg.split(',').map((s) => s.trim()).filter(Boolean)
    : [];

  await pg.query('BEGIN');
  try {
    if (clean) {
      console.log('Truncating PostgreSQL tables for clean sync...');
      const tableNames = [
        'cards', 'card_details', 'card_search', 'actors', 'actor_aliases', 'actor_dossiers', 'eras',
        'tags', 'tracks', 'exhibit_types', 'month_density', 'exhibits', 'card_actors',
        'card_tags', 'featured_cards', 'meta'
      ];
      for (const tbl of tableNames) {
        await pg.query(`TRUNCATE TABLE ${tbl} RESTART IDENTITY CASCADE`);
      }
    } else if (replaceExhibits.length > 0) {
      console.log(`Replacing exhibits in PostgreSQL: ${replaceExhibits.join(', ')}...`);
      await pg.query('DELETE FROM cards WHERE exhibit = ANY($1)', [replaceExhibits]);
      await pg.query('DELETE FROM card_details WHERE card_id NOT IN (SELECT id FROM cards)');
      await pg.query('DELETE FROM card_search WHERE card_id NOT IN (SELECT id FROM cards)');
      await pg.query('DELETE FROM card_actors WHERE card_id NOT IN (SELECT id FROM cards)');
      await pg.query('DELETE FROM card_tags WHERE card_id NOT IN (SELECT id FROM cards)');
    }

    const existingCards = clean ? [] : await loadExistingCardsFromPg(pg);
    let baseItems = cardsToRawItems(existingCards);

    if (replaceExhibits.length > 0) {
      const replaceSet = new Set(replaceExhibits.map((e) => normalizeExhibitName(e).toLowerCase()));
      baseItems = baseItems.filter(
        (it) => !replaceSet.has(normalizeExhibitName(it.provenance?.exhibit || '').toLowerCase())
      );
    }

    const merged = deduplicateRawItems([...baseItems, ...incomingItems]);
    const cardRows = buildCardRows(merged);
    const meta = buildStaticMeta(merged);

    console.log(`Inserting/updating ${cardRows.length} cards directly in PostgreSQL...`);

    // cards
    await batchInsert(
      pg,
      'cards',
      ['id', 'exhibit', 'year_month', 'start_time_utc', 'end_time_utc', 'track', 'channel', 'exhibit_type', 'message_count', 'hash', 'card_json'],
      cardRows.map((r) => ({
        id: r.id,
        exhibit: r.exhibit,
        year_month: r.year_month,
        start_time_utc: r.start_time_utc,
        end_time_utc: r.end_time_utc,
        track: r.track,
        channel: r.channel,
        exhibit_type: r.exhibit_type,
        message_count: r.message_count,
        hash: r.hash,
        card_json: r.card_json,
      })),
      'id'
    );

    // card_details
    const detailRows = cardRows
      .filter((r) => r.detail_json !== null)
      .map((r) => ({ card_id: r.id, detail_json: r.detail_json! }));
    await batchInsert(pg, 'card_details', ['card_id', 'detail_json'], detailRows, 'card_id');

    // card_search
    await batchInsert(
      pg,
      'card_search',
      ['card_id', 'search_text'],
      cardRows.map((r) => ({ card_id: r.id, search_text: r.search_text })),
      'card_id'
    );

    // card_actors
    const cardActorRows = cardRows.flatMap((r) =>
      r.actors.map((actor) => ({ actor, card_id: r.id, message_count: r.message_count }))
    );
    await batchInsert(pg, 'card_actors', ['actor', 'card_id', 'message_count'], cardActorRows, 'actor, card_id');

    // card_tags
    const cardTagRows = cardRows.flatMap((r) =>
      r.tags.map((tag) => ({ tag, card_id: r.id }))
    );
    await batchInsert(pg, 'card_tags', ['tag', 'card_id'], cardTagRows, 'tag, card_id');

    // exhibits
    const exhMap = new Map<string, { exhibit: string; filename: string | null; bates: string | null; card_count: number; record_count: number }>();
    for (const r of cardRows) {
      const e = r.exhibit;
      if (!e) continue;
      const cur = exhMap.get(e) || { exhibit: e, filename: r.filename, bates: r.bates, card_count: 0, record_count: 0 };
      cur.card_count += 1;
      cur.record_count += r.message_count;
      if (!cur.filename && r.filename) cur.filename = r.filename;
      if (!cur.bates && r.bates) cur.bates = r.bates;
      exhMap.set(e, cur);
    }
    await batchInsert(
      pg,
      'exhibits',
      ['exhibit', 'filename', 'bates', 'card_count', 'record_count'],
      Array.from(exhMap.values()),
      'exhibit'
    );

    // month_density
    const monthRows = Object.entries(meta.totalMonthDensity).map(([ym, totalCount]) => {
      const tr = meta.trackMonthDensity[ym] || {
        private_reality: 0,
        public_representation: 0,
        regulatory: 0,
      };
      return {
        year_month: ym,
        total_count: totalCount,
        private_reality_count: tr.private_reality ?? 0,
        public_representation_count: tr.public_representation ?? 0,
        regulatory_count: tr.regulatory ?? 0,
      };
    });
    await batchInsert(
      pg,
      'month_density',
      ['year_month', 'total_count', 'private_reality_count', 'public_representation_count', 'regulatory_count'],
      monthRows,
      'year_month'
    );

    // exhibit_types
    const parsedCards = cardRows.map((r) => ({ row: r, card: JSON.parse(r.card_json) as TimelineCard }));
    const exhibitTypeRows = EXHIBIT_TYPES.map((et, idx) => {
      let cardCount = 0;
      let recordCount = 0;
      for (const { row, card } of parsedCards) {
        if (cardMatchesExhibitType(card, et.id)) {
          cardCount += 1;
          recordCount += row.message_count;
        }
      }
      return {
        id: et.id,
        label: et.label,
        description: et.description,
        sort_order: idx + 1,
        card_count: cardCount,
        record_count: recordCount,
      };
    });
    await batchInsert(
      pg,
      'exhibit_types',
      ['id', 'label', 'description', 'sort_order', 'card_count', 'record_count'],
      exhibitTypeRows,
      'id'
    );

    // actor_dossiers
    await syncActorDossiers(pg);

    // meta static snapshot
    await pg.query(
      "INSERT INTO meta (key, value) VALUES ('static', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value",
      [JSON.stringify(meta)]
    );

    // Notability is derived from the whole corpus, so it is rebuilt from scratch on every sync.
    const featuredCount = await syncFeaturedCards(
      pg,
      cardRows.map((r) => JSON.parse(r.card_json) as ScorableCard)
    );
    console.log(`  ✓ featured_cards: ranked ${featuredCount} notable card(s)`);

    await pg.query('COMMIT');
    console.log(`✓ PostgreSQL sync successful: ${cardRows.length} cards, ${detailRows.length} details, ${exhMap.size} exhibits, ${featuredCount} featured.`);
  } catch (err) {
    await pg.query('ROLLBACK');
    console.error('PostgreSQL sync failed, rolled back:', err);
    throw err;
  } finally {
    await pg.end();
  }
  process.exit(0);
}

// 4. Status check and auto-sync dossiers when run without arguments
await syncActorDossiers(pg);

const cardsCount = (await pg.query<{ c: number }>('SELECT count(*) as c FROM cards')).rows[0].c;
const audioCount = (await pg.query<{ c: number }>("SELECT count(*) as c FROM cards WHERE channel = 'audio'")).rows[0].c;
const detailsCount = (await pg.query<{ c: number }>('SELECT count(*) as c FROM card_details')).rows[0].c;
const exhibitsCount = (await pg.query<{ c: number }>('SELECT count(*) as c FROM exhibits')).rows[0].c;
const featuredCount = (await pg.query<{ c: number }>('SELECT count(*) as c FROM featured_cards')).rows[0].c;
const dossiersCount = (await pg.query<{ c: number }>('SELECT count(*) as c FROM actor_dossiers')).rows[0].c;

console.log('=== PostgreSQL (Neon) Status ===');
console.log(`Total Cards:        ${cardsCount}`);
console.log(`Audio Cards:        ${audioCount}`);
console.log(`Cold Details:       ${detailsCount}`);
console.log(`Tracked Exhibits:   ${exhibitsCount}`);
console.log(`Featured Cards:     ${featuredCount}`);
console.log(`Actor Dossiers:     ${dossiersCount}`);
console.log('PostgreSQL database is connected and schema is verified.');

await pg.end();
