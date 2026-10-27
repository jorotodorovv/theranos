/**
 * Syncs and compiles timeline `cards` (+ `card_actors`, `card_tags`, `meta`) directly in
 * Cloudflare D1 (`theranos-timeline`) without any intermediate `raw_evidence` or `cards_fts` tables.
 *
 *   bun scripts/db-sync.ts                           # re-verify/sync cards & meta in remote D1
 *   bun scripts/db-sync.ts --remote                  # target remote D1
 *   bun scripts/db-sync.ts --local                   # target local D1
 *   bun scripts/db-sync.ts --import-json <file.json> # merge JSON items into D1 cards & meta
 *   bun scripts/db-sync.ts --export-json <file.json> # export items from D1 cards to a JSON file
 *   bun scripts/db-sync.ts --dry-run                 # print the D1 sync plan only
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
  deduplicateRawItems,
  normalizeExhibitName,
  planSync,
} from './lib/ingest';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = path.resolve(root, '..');

function loadDotEnv(envFile: string): void {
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
const d1Name = opt('--d1', opt('--db-name', 'theranos-timeline'));
const schemaPath = path.join(root, 'db/schema.sql');
const importJsonArg = opt('--import-json', '');
const exportJsonArg = opt('--export-json', '');
const replaceExhibitsArg = opt('--replace-exhibits', '');
const BATCH_BYTES = 700_000;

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

// Check if existing cards table lacks the `exhibit` or `search_text` columns and migrate cleanly if needed
const existingCols = new Set(
  execQuery<{ name: string }>('PRAGMA table_info(cards)').map((c) => c.name)
);

const preMigrationCards: TimelineCard[] =
  existingCols.size > 0
    ? execQuery<{ card_json: string }>('SELECT card_json FROM cards ORDER BY start_time_utc, id').map(
        (r) => JSON.parse(r.card_json) as TimelineCard
      )
    : [];

if (existingCols.size > 0 && (!existingCols.has('exhibit') || !existingCols.has('search_text'))) {
  execBatchedStatements([
    'DROP TABLE IF EXISTS card_actors;',
    'DROP TABLE IF EXISTS card_tags;',
    'DROP TABLE IF EXISTS cards;',
  ]);
}

execFile(schemaPath);

let currentItems = cardsToRawItems(preMigrationCards);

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

const d1Plan = planSync(rows, existing, meta);
console.log(
  `d1 (${target === '--remote' ? 'remote' : 'local'} "${d1Name}"): ${currentItems.length} items -> ${rows.length} cards | ` +
    `added ${d1Plan.added}, updated ${d1Plan.updated}, removed ${d1Plan.removed}, unchanged ${d1Plan.unchanged}`
);

if (flag('--dry-run')) process.exit(0);
if (d1Plan.added + d1Plan.updated + d1Plan.removed === 0) {
  execBatchedStatements([d1Plan.sql[d1Plan.sql.length - 1]]);
  console.log('d1: nothing to change');
  process.exit(0);
}

const n = execBatchedStatements(d1Plan.sql);
console.log(`d1: applied ${d1Plan.sql.length} SQL statements in ${n} batch(es)`);
