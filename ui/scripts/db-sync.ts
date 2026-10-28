/**
 * Compiles timeline cards directly into Cloudflare D1 (local or remote), or a local SQLite file.
 *
 * Single-source-of-truth workflow:
 *   1. Reads existing compiled cards from D1 `cards` (+ `card_details`) and expands them to raw items
 *   2. Optionally merges incoming raw items from `--import-json <path>` (and/or replaces exhibits via `--replace-exhibits`)
 *   3. Deduplicates, groups chat sessions, and incrementally writes changed `cards`, `card_details`,
 *      `card_search`, `exhibits`, `card_actors`, `card_tags`, and `meta`.
 *
 * Usage:
 *   bun scripts/db-sync.ts [--remote | --local] [--sqlite <path>] [--import-json <path>] [--export-json <path>] [--replace-exhibits <ex1,ex2>] [--dry-run]
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import type { RawEvidenceItem, TimelineCard } from '../src/types';
import {
  buildCardRows,
  buildStaticMeta,
  cardsToRawItems,
  mergeCardDetail,
  normalizeExhibitName,
  planSync,
  syncItemsToCards,
  type SqliteAdapter,
} from './lib/ingest';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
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
const flag = (name: string) => args.includes(name);
const opt = (name: string, fallback: string) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

const target = flag('--local') ? '--local' : '--remote';
const sqlitePathArg = opt('--sqlite', '');
const d1Name = opt('--d1', opt('--db-name', 'theranos-timeline'));
const schemaPath = path.join(root, 'db/schema.sql');
const fromSqliteArg = opt('--from-sqlite', '');
const importJsonArg = opt('--import-json', '');
const exportJsonArg = opt('--export-json', '');
const replaceExhibitsArg = opt('--replace-exhibits', '');
const BATCH_BYTES = 700_000;

if (sqlitePathArg) {
  const { Database } = await import('bun:sqlite');
  const resolvedSqlite = path.resolve(process.cwd(), sqlitePathArg);
  fs.mkdirSync(path.dirname(resolvedSqlite), { recursive: true });
  const sqlite = new Database(resolvedSqlite);
  const adapter: SqliteAdapter = {
    exec: (sql: string) => sqlite.exec(sql),
    queryAll: <T>(sql: string, params: unknown[] = []) =>
      sqlite.query(sql).all(...(params as any[])) as T[],
    run: (sql: string, params: unknown[] = []) => {
      const res = sqlite.query(sql).run(...(params as any[]));
      return { changes: res.changes };
    },
  };

  if (exportJsonArg) {
    const { loadStoredCards } = await import('./lib/ingest');
    const storedCards = loadStoredCards(adapter);
    const rawItems = cardsToRawItems(storedCards);
    const outPath = path.resolve(process.cwd(), exportJsonArg);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(rawItems, null, 2));
    console.log(
      `sqlite (${resolvedSqlite}): exported ${rawItems.length} item(s) from ${storedCards.length} card(s) to ${outPath}`
    );
    sqlite.close();
    process.exit(0);
  }

  const existingCols = new Set(
    adapter.queryAll<{ name: string }>('PRAGMA table_info(cards)').map((c) => c.name)
  );
  const exhibitCols = new Set(
    adapter.queryAll<{ name: string }>('PRAGMA table_info(exhibits)').map((c) => c.name)
  );
  if (exhibitCols.size > 0 && !exhibitCols.has('pdf_filename')) {
    sqlite.exec('DROP TABLE IF EXISTS exhibits;');
  }
  if (
    existingCols.size > 0 &&
    (!existingCols.has('exhibit_type') || !existingCols.has('year_month') || existingCols.has('search_text'))
  ) {
    const existingCards = adapter
      .queryAll<{ card_json: string }>('SELECT card_json FROM cards ORDER BY start_time_utc, id')
      .map((r) => JSON.parse(r.card_json) as TimelineCard);
    sqlite.exec(`
      DROP TABLE IF EXISTS card_actors;
      DROP TABLE IF EXISTS card_tags;
      DROP TABLE IF EXISTS card_details;
      DROP TABLE IF EXISTS card_search;
      DROP TABLE IF EXISTS exhibits;
      DROP TABLE IF EXISTS cards;
    `);
    sqlite.exec(fs.readFileSync(schemaPath, 'utf8'));
    syncItemsToCards(adapter, cardsToRawItems(existingCards));
  } else {
    sqlite.exec(fs.readFileSync(schemaPath, 'utf8'));
  }

  const incomingItems: RawEvidenceItem[] = importJsonArg
    ? JSON.parse(fs.readFileSync(path.resolve(process.cwd(), importJsonArg), 'utf8'))
    : [];
  const replaceExhibits = replaceExhibitsArg
    ? replaceExhibitsArg.split(',').map((s) => s.trim()).filter(Boolean)
    : undefined;
  const res = syncItemsToCards(adapter, incomingItems, { replaceExhibits });
  console.log(
    `sqlite (${resolvedSqlite}): ${res.raw.length} items -> ${res.rows.length} cards | ` +
      `added ${res.plan.added}, updated ${res.plan.updated}, removed ${res.plan.removed}, unchanged ${res.plan.unchanged}`
  );
  sqlite.close();
  process.exit(0);
}

function wrangler(extra: string[]): string {
  const res = spawnSync(
    'bunx',
    ['wrangler', 'd1', 'execute', d1Name, target, '--json', ...extra],
    { cwd: root, encoding: 'utf8', maxBuffer: 512 * 1024 * 1024 }
  );
  if (res.status !== 0) {
    console.error(res.stdout, res.stderr);
    process.exit(res.status ?? 1);
  }
  return res.stdout;
}

function execFile(file: string) {
  wrangler(['--file', file]);
}

function execQuery<T>(sql: string): T[] {
  const out = JSON.parse(wrangler(['--command', sql]));
  return (out[0]?.results ?? []) as T[];
}

function execBatchedStatements(statements: string[]): number {
  let batch: string[] = [];
  let size = 0;
  let n = 0;

  const flush = () => {
    if (batch.length === 0) return;
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'd1sync-'));
    const f = path.join(tmpDir, `batch-${n++}.sql`);
    fs.writeFileSync(f, batch.join('\n'));
    execFile(f);
    fs.rmSync(tmpDir, { recursive: true, force: true });
    batch = [];
    size = 0;
  };

  for (const stmt of statements) {
    batch.push(stmt);
    size += Buffer.byteLength(stmt, 'utf8') + 1;
    if (size >= BATCH_BYTES) flush();
  }
  flush();
  return n;
}

const existingCols = new Set(
  execQuery<{ name: string }>('PRAGMA table_info(cards)').map((c) => c.name)
);
const existingExhibitCols = new Set(
  execQuery<{ name: string }>('PRAGMA table_info(exhibits)').map((c) => c.name)
);
if (existingExhibitCols.size > 0 && !existingExhibitCols.has('pdf_filename')) {
  execBatchedStatements(['DROP TABLE IF EXISTS exhibits;']);
}
const hasDetailsTable =
  execQuery<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type='table' AND name='card_details'"
  ).length > 0;

const preMigrationCards: TimelineCard[] =
  existingCols.size > 0
    ? hasDetailsTable
      ? execQuery<{ card_json: string; detail_json: string | null }>(
          'SELECT c.card_json, cd.detail_json FROM cards c LEFT JOIN card_details cd ON cd.card_id = c.id ORDER BY c.start_time_utc, c.id'
        ).map((r) => mergeCardDetail(JSON.parse(r.card_json) as TimelineCard, r.detail_json))
      : execQuery<{ card_json: string }>('SELECT card_json FROM cards ORDER BY start_time_utc, id').map(
          (r) => JSON.parse(r.card_json) as TimelineCard
        )
    : [];

if (
  existingCols.size > 0 &&
  (!existingCols.has('exhibit_type') ||
    !existingCols.has('year_month') ||
    existingCols.has('search_text') ||
    !hasDetailsTable)
) {
  execBatchedStatements([
    'DROP TABLE IF EXISTS card_actors;',
    'DROP TABLE IF EXISTS card_tags;',
    'DROP TABLE IF EXISTS card_details;',
    'DROP TABLE IF EXISTS card_search;',
    'DROP TABLE IF EXISTS exhibits;',
    'DROP TABLE IF EXISTS cards;',
  ]);
}

execFile(schemaPath);

let currentItems = cardsToRawItems(preMigrationCards);

if (fromSqliteArg) {
  const { Database } = await import('bun:sqlite');
  const { loadStoredCards } = await import('./lib/ingest');
  const srcPath = path.resolve(process.cwd(), fromSqliteArg);
  if (!fs.existsSync(srcPath)) {
    console.error(`Error: SQLite file not found: ${srcPath}`);
    process.exit(1);
  }
  const srcSqlite = new Database(srcPath, { readonly: true });
  const srcAdapter: SqliteAdapter = {
    exec: (sql: string) => srcSqlite.exec(sql),
    queryAll: <T>(sql: string, params: unknown[] = []) =>
      srcSqlite.query(sql).all(...(params as any[])) as T[],
    run: (sql: string, params: unknown[] = []) => {
      const res = srcSqlite.query(sql).run(...(params as any[]));
      return { changes: res.changes };
    },
  };
  const srcCards = loadStoredCards(srcAdapter);
  const srcItems = cardsToRawItems(srcCards);
  currentItems = deduplicateRawItems([...currentItems, ...srcItems]);
  srcSqlite.close();
  console.log(`Loaded ${srcItems.length} items (${srcCards.length} cards) from SQLite source: ${srcPath}`);
}

if (exportJsonArg) {
  const outPath = path.resolve(process.cwd(), exportJsonArg);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(currentItems, null, 2));
  console.log(
    `d1 (${target === '--remote' ? 'remote' : 'local'} "${d1Name}"): exported ${currentItems.length} item(s) from ${preMigrationCards.length} card(s) to ${outPath}`
  );
  process.exit(0);
}

if (replaceExhibitsArg) {
  const replaceSet = new Set(
    replaceExhibitsArg
      .split(',')
      .map((s) => normalizeExhibitName(s).toLowerCase())
      .filter(Boolean)
  );
  if (replaceSet.size > 0) {
    currentItems = currentItems.filter(
      (it) => !replaceSet.has(normalizeExhibitName(it.provenance?.exhibit || '').toLowerCase())
    );
  }
}

if (importJsonArg) {
  const inPath = path.resolve(process.cwd(), importJsonArg);
  if (!fs.existsSync(inPath)) {
    console.error(`Error: JSON file not found: ${inPath}`);
    process.exit(1);
  }
  const incomingItems: RawEvidenceItem[] = JSON.parse(fs.readFileSync(inPath, 'utf8'));
  currentItems = deduplicateRawItems([...currentItems, ...incomingItems]);
}

const rows = buildCardRows(currentItems);
const meta = buildStaticMeta(currentItems);

const existing = new Map(
  execQuery<{ id: string; hash: string }>('SELECT id, hash FROM cards').map((r) => [r.id, r.hash])
);
const actorRowsCount = execQuery<{ n: number }>('SELECT COUNT(*) AS n FROM actors')[0]?.n ?? 0;
const forceCatalogSync = Number(actorRowsCount) === 0;

const d1Plan = planSync(rows, existing, meta, { forceCatalogSync });
console.log(
  `d1 (${target === '--remote' ? 'remote' : 'local'} "${d1Name}"): ${currentItems.length} items -> ${rows.length} cards | ` +
    `added ${d1Plan.added}, updated ${d1Plan.updated}, removed ${d1Plan.removed}, unchanged ${d1Plan.unchanged}`
);

if (flag('--dry-run')) process.exit(0);
if (d1Plan.added + d1Plan.updated + d1Plan.removed === 0 && !forceCatalogSync) {
  execBatchedStatements([d1Plan.sql[d1Plan.sql.length - 1]]);
  console.log('d1: nothing to change');
  process.exit(0);
}

const n = execBatchedStatements(d1Plan.sql);
console.log(`d1: applied ${d1Plan.sql.length} SQL statements in ${n} batch(es)`);
