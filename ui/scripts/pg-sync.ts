import fs from 'node:fs';
import path from 'node:path';
import { Database } from 'bun:sqlite';
import { Client, types } from 'pg';
import { rankFeatured, type ScorableCard } from '../src/utils/notability';

// Parse int8 (bigint) as JS numbers
types.setTypeParser(20, (val) => parseInt(val, 10));

const root = path.resolve(import.meta.dir, '..');
const defaultSqlitePath = fs.existsSync(path.join(root, 'db/local.db'))
  ? path.join(root, 'db/local.db')
  : path.join(root, 'db/local-d1.db');

const args = process.argv.slice(2);
function opt(name: string, fallback = ''): string {
  const idx = args.indexOf(name);
  if (idx >= 0 && idx + 1 < args.length) return args[idx + 1];
  return fallback;
}

const pgUrl =
  opt('--postgres-url') ||
  process.env.POSTGRES_URL ||
  process.env.DATABASE_URL;

if (!pgUrl) {
  console.error("Error: POSTGRES_URL or DATABASE_URL environment variable is required.");
  process.exit(1);
}

console.log(`Connecting to PostgreSQL...`);
const pg = new Client({ connectionString: pgUrl });
await pg.connect();

console.log(`Applying PostgreSQL schema from db/schema.postgres.sql...`);
const schemaSql = fs.readFileSync(path.join(root, 'db/schema.postgres.sql'), 'utf-8');
await pg.query(schemaSql);

const reRankOnly = args.includes('--re-rank') || args.includes('--re-rank-only');
const sqlitePath = opt('--sqlite', defaultSqlitePath);
const hasSqlite = fs.existsSync(sqlitePath);

if (!hasSqlite && !reRankOnly) {
  const pgCardCount = Number((await pg.query('SELECT COUNT(*)::int AS n FROM cards')).rows[0]?.n ?? 0);
  if (pgCardCount > 0) {
    console.log(`No local SQLite file found at ${sqlitePath}, but PostgreSQL has ${pgCardCount} cards.`);
    console.log(`Running notable-records ranking directly on PostgreSQL cards...`);
  } else {
    console.error(`SQLite file not found at ${sqlitePath} and PostgreSQL has no cards to sync.`);
    await pg.end();
    process.exit(1);
  }
}

const sqlite = (hasSqlite && !reRankOnly) ? new Database(sqlitePath, { readonly: true }) : null;

async function batchInsert(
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

    const onConflict = conflictTarget
      ? `ON CONFLICT (${conflictTarget}) DO NOTHING`
      : 'ON CONFLICT DO NOTHING';

    const sql = `INSERT INTO ${table} (${columns.join(', ')}) VALUES ${valuePlaceholders.join(
      ', '
    )} ${onConflict};`;

    await pg.query(sql, values);
  }
}

const tables = [
  { name: 'cards', cols: ['id', 'exhibit', 'year_month', 'start_time_utc', 'end_time_utc', 'track', 'channel', 'exhibit_type', 'message_count', 'hash', 'card_json'], conflict: 'id' },
  { name: 'card_details', cols: ['card_id', 'detail_json'], conflict: 'card_id' },
  { name: 'card_search', cols: ['card_id', 'search_text'], conflict: 'card_id' },
  { name: 'actors', cols: ['actor_key', 'name', 'short_name', 'initials', 'role', 'organization', 'photo', 'importance', 'gradient', 'ring_color', 'accent_color', 'is_featured', 'total_count', 'sent_count', 'received_count', 'public_representation_count', 'regulatory_count', 'private_reality_count'], conflict: 'actor_key' },
  { name: 'actor_aliases', cols: ['alias_key', 'actor_key', 'canonical_name'], conflict: 'alias_key' },
  { name: 'eras', cols: ['year', 'name', 'milestone', 'color', 'dot_color', 'badge_bg', 'badge_border', 'badge_text', 'summary', 'record_count'], conflict: 'year' },
  { name: 'tags', cols: ['tag', 'label', 'is_hidden', 'card_count', 'record_count'], conflict: 'tag' },
  { name: 'tracks', cols: ['id', 'label', 'short_label', 'badge_class', 'card_badge_class', 'hover_border_class', 'bar_color', 'sort_order', 'card_count', 'record_count', 'exhibit_count'], conflict: 'id' },
  { name: 'exhibit_types', cols: ['id', 'label', 'description', 'sort_order', 'card_count', 'record_count'], conflict: 'id' },
  { name: 'month_density', cols: ['year_month', 'total_count', 'private_reality_count', 'public_representation_count', 'regulatory_count'], conflict: 'year_month' },
  { name: 'exhibits', cols: ['exhibit', 'filename', 'pdf_filename', 'audio_filename', 'bates', 'card_count', 'record_count'], conflict: 'exhibit' },
  { name: 'card_actors', cols: ['actor', 'card_id', 'message_count'], conflict: 'actor, card_id' },
  { name: 'card_tags', cols: ['tag', 'card_id'], conflict: 'tag, card_id' },
  { name: 'meta', cols: ['key', 'value'], conflict: 'key' },
];

console.log('Starting sync...');
await pg.query('BEGIN');
try {
  if (sqlite) {
    for (const t of tables) {
      const rows = sqlite.query(`SELECT ${t.cols.join(', ')} FROM ${t.name}`).all() as Record<string, unknown>[];
      await batchInsert(t.name, t.cols, rows, t.conflict);
      console.log(`  ✓ ${t.name}: synced ${rows.length} row(s)`);
    }
  }

  // Notability is derived from the whole corpus, so it is rebuilt from scratch on every sync.
  const cardRows = sqlite
    ? (sqlite.query('SELECT card_json FROM cards').all() as Array<{ card_json: string }>)
    : ((await pg.query('SELECT card_json FROM cards')).rows as Array<{ card_json: string }>);

  const featured = [...rankFeatured(cardRows.map((r) => JSON.parse(r.card_json) as ScorableCard))];
  await pg.query('DELETE FROM featured_cards');
  await batchInsert(
    'featured_cards',
    ['card_id', 'rank', 'score', 'reasons'],
    featured.map(([card_id, v]) => ({ card_id, rank: v.rank, score: v.score, reasons: JSON.stringify(v.reasons) })),
    'card_id'
  );
  console.log(`  ✓ featured_cards: ranked ${featured.length} notable card(s)`);
  await pg.query('COMMIT');
  console.log('Sync committed successfully!');
} catch (err) {
  await pg.query('ROLLBACK');
  console.error('Sync failed, rolled back:', err);
  throw err;
} finally {
  if (sqlite) sqlite.close();
  await pg.end();
}
