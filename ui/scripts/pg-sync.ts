import fs from 'node:fs';
import path from 'node:path';
import { Database } from 'bun:sqlite';
import { Client, types } from 'pg';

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

const defaultSqlitePath = fs.existsSync(path.join(root, 'db/local.db'))
  ? path.join(root, 'db/local.db')
  : path.join(root, 'db/local-d1.db');

const args = process.argv.slice(2);
function opt(name: string, fallback = ''): string {
  const idx = args.indexOf(name);
  if (idx >= 0 && idx + 1 < args.length) return args[idx + 1];
  return fallback;
}

const clean = args.includes('--clean') || args.includes('--truncate');

const pgUrl =
  opt('--postgres-url') ||
  process.env.POSTGRES_URL ||
  process.env.DATABASE_URL;

if (!pgUrl) {
  console.error("Error: POSTGRES_URL or DATABASE_URL environment variable is required.");
  process.exit(1);
}

const sqlitePath = opt('--sqlite', defaultSqlitePath);

if (!fs.existsSync(sqlitePath)) {
  console.error(`SQLite file not found at ${sqlitePath}`);
  process.exit(1);
}

console.log(`Connecting to PostgreSQL...`);
const pg = new Client({ connectionString: pgUrl });
await pg.connect();

console.log(`Applying PostgreSQL schema from db/schema.postgres.sql...`);
const schemaSql = fs.readFileSync(path.join(root, 'db/schema.postgres.sql'), 'utf-8');
await pg.query(schemaSql);

console.log(`Reading source SQLite database: ${sqlitePath}`);
const sqlite = new Database(sqlitePath, { readonly: true });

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

console.log(`Starting sync (clean=${clean})...`);
await pg.query('BEGIN');
try {
  if (clean) {
    console.log('Truncating tables for clean sync...');
    for (const t of tables) {
      await pg.query(`TRUNCATE TABLE ${t.name} RESTART IDENTITY CASCADE`);
    }
  }

  for (const t of tables) {
    const rows = sqlite.query(`SELECT ${t.cols.join(', ')} FROM ${t.name}`).all() as Record<string, unknown>[];
    await batchInsert(t.name, t.cols, rows, t.conflict);
    console.log(`  ✓ ${t.name}: synced ${rows.length} row(s)`);
  }
  await pg.query('COMMIT');
  console.log('Sync committed successfully!');
} catch (err) {
  await pg.query('ROLLBACK');
  console.error('Sync failed, rolled back:', err);
  throw err;
} finally {
  sqlite.close();
  await pg.end();
}
