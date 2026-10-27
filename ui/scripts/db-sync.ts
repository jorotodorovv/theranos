/**
 * Compiles `raw_evidence` stored in Cloudflare D1 (`theranos-timeline`) into grouped timeline
 * `cards` (plus FTS5 & lookup tables) and applies the minimal SQL delta directly to D1.
 *
 *   bun scripts/db-sync.ts                           # compile raw_evidence -> cards in remote D1
 *   bun scripts/db-sync.ts --remote                  # compile raw_evidence -> cards in remote D1
 *   bun scripts/db-sync.ts --local                   # compile raw_evidence -> cards in local D1
 *   bun scripts/db-sync.ts --import-json <file.json> # import JSON items into D1 raw_evidence and compile
 *   bun scripts/db-sync.ts --export-json <file.json> # export raw_evidence items from D1 to a JSON file
 *   bun scripts/db-sync.ts --dry-run                 # print the D1 sync plan only
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import type { RawEvidenceItem } from '../src/types';
import {
  buildCardRows,
  buildStaticMeta,
  planRawEvidenceSync,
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

execFile(schemaPath);

if (exportJsonArg) {
  const outPath = path.resolve(process.cwd(), exportJsonArg);
  const rawRows = execQuery<{ item_json: string }>(
    'SELECT item_json FROM raw_evidence ORDER BY timestamp_utc, title, seq'
  );
  const rawItems = rawRows.map((r) => JSON.parse(r.item_json) as RawEvidenceItem);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(rawItems, null, 2));
  console.log(`d1 (${target === '--remote' ? 'remote' : 'local'} "${d1Name}"): exported ${rawItems.length} raw_evidence item(s) to ${outPath}`);
  process.exit(0);
}

if (importJsonArg) {
  const inPath = path.resolve(process.cwd(), importJsonArg);
  if (!fs.existsSync(inPath)) {
    console.error(`Error: JSON file not found: ${inPath}`);
    process.exit(1);
  }
  const incomingItems: RawEvidenceItem[] = JSON.parse(fs.readFileSync(inPath, 'utf8'));
  const existingSigs = new Set(
    execQuery<{ signature: string }>('SELECT signature FROM raw_evidence').map((r) => r.signature)
  );
  const rawPlan = planRawEvidenceSync(incomingItems, existingSigs);
  if (rawPlan.sql.length > 0 && !flag('--dry-run')) {
    const batches = execBatchedStatements(rawPlan.sql);
    console.log(
      `d1 (${target === '--remote' ? 'remote' : 'local'} "${d1Name}"): imported ${rawPlan.added} new raw_evidence item(s) (${rawPlan.unchanged} unchanged) in ${batches} batch(es)`
    );
  } else {
    console.log(
      `d1 (${target === '--remote' ? 'remote' : 'local'} "${d1Name}"): raw_evidence ${rawPlan.added} new, ${rawPlan.unchanged} unchanged`
    );
  }
}

const rawRows = execQuery<{ item_json: string }>(
  'SELECT item_json FROM raw_evidence ORDER BY timestamp_utc, title, seq'
);
const raw = rawRows.map((r) => JSON.parse(r.item_json) as RawEvidenceItem);
const rows = buildCardRows(raw);
const meta = buildStaticMeta(raw);

const existing = new Map(
  execQuery<{ id: string; hash: string }>('SELECT id, hash FROM cards').map((r) => [r.id, r.hash])
);

const d1Plan = planSync(rows, existing, meta);
console.log(
  `d1 (${target === '--remote' ? 'remote' : 'local'} "${d1Name}"): ${raw.length} raw items -> ${rows.length} cards | ` +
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
