/**
 * Compiles `raw_evidence` in `ui/db/theranos.db` into grouped timeline `cards` (plus FTS5 & lookup tables),
 * syncs the SQLite file with Cloudflare R2 blob storage (`db/theranos.db`), and optionally syncs
 * the minimal SQL delta into Cloudflare D1 (local or remote).
 *
 *   bun scripts/db-sync.ts --pull                    # download db/theranos.db from R2 blob storage
 *   bun scripts/db-sync.ts --push                    # compile theranos.db + upload to R2 (db/theranos.db)
 *   bun scripts/db-sync.ts --local                   # compile theranos.db + sync to local D1
 *   bun scripts/db-sync.ts --remote                  # compile theranos.db + sync to production D1
 *   bun scripts/db-sync.ts --sqlite-only             # compile raw_evidence -> cards in theranos.db only
 *   bun scripts/db-sync.ts --import-json <file.json> # import JSON items into raw_evidence and compile
 *   bun scripts/db-sync.ts --export-json <file.json> # export raw_evidence items to a JSON file
 *   bun scripts/db-sync.ts --remote --dry-run        # print the D1 sync plan only
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Database } from 'bun:sqlite';
import type { RawEvidenceItem } from '../src/types';
import {
  compileSqliteCards,
  insertRawEvidence,
  loadRawEvidence,
  planSync,
  type SqliteAdapter,
} from './lib/ingest';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = path.resolve(root, '..');
const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const opt = (name: string, fallback: string) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

const DEFAULT_BLOB_BASE_URL =
  process.env.VITE_BLOB_BASE_URL || 'https://pub-8e9e0b2236b14f7d89bd3d3f3bf82873.r2.dev/';
const DEFAULT_DB_BLOB_KEY = 'db/theranos.db';

const target = flag('--remote') ? '--remote' : '--local';
const d1Name = opt('--d1', opt('--db-name', 'theranos-timeline'));
const defaultSqlitePath = path.resolve(root, 'db/theranos.db');
const sqlitePath = path.resolve(root, opt('--sqlite', 'db/theranos.db'));
const schemaPath = path.join(root, 'db/schema.sql');
const importJsonArg = opt('--import-json', '');
const exportJsonArg = opt('--export-json', '');
const blobKey = opt('--blob-key', DEFAULT_DB_BLOB_KEY).replace(/^\/+/, '');
const blobBaseUrl = opt('--blob-url', DEFAULT_BLOB_BASE_URL).replace(/\/+$/, '');
const BATCH_BYTES = 800_000;

async function pullDbFromBlob(destPath: string): Promise<boolean> {
  const url = `${blobBaseUrl}/${blobKey}`;
  try {
    const res = await fetch(url);
    if (!res.ok) return false;
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.byteLength < 100) return false;
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    const tmpPath = `${destPath}.tmp`;
    fs.writeFileSync(tmpPath, bytes);
    fs.renameSync(tmpPath, destPath);
    console.log(`r2 -> sqlite: pulled ${url} (${bytes.byteLength.toLocaleString()} bytes) -> ${path.relative(root, destPath)}`);
    return true;
  } catch {
    return false;
  }
}

function pushDbToBlob(dbPath: string): void {
  const res = spawnSync(
    'uv',
    ['run', 'python', 'scripts/cand_sync.py', '--db', dbPath, 'db-push', '--key', blobKey],
    { cwd: repoRoot, stdio: 'inherit' }
  );
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
}

if (flag('--pull')) {
  const ok = await pullDbFromBlob(sqlitePath);
  if (!ok) {
    console.error(`Failed to pull ${blobKey} from ${blobBaseUrl}`);
    process.exit(1);
  }
  if (!flag('--compile') && !flag('--local') && !flag('--remote') && !flag('--push')) {
    process.exit(0);
  }
}

if (!fs.existsSync(sqlitePath) && sqlitePath === defaultSqlitePath) {
  await pullDbFromBlob(sqlitePath);
}

function wrapBunSqlite(db: Database): SqliteAdapter {
  return {
    exec: (sql: string) => db.exec(sql),
    queryAll: <T>(sql: string, params: unknown[] = []) => db.query(sql).all(...(params as any[])) as T[],
    run: (sql: string, params: unknown[] = []) => {
      const res = db.query(sql).run(...(params as any[]));
      return { changes: res.changes };
    },
  };
}

fs.mkdirSync(path.dirname(sqlitePath), { recursive: true });
const sqliteDb = new Database(sqlitePath);
const adapter = wrapBunSqlite(sqliteDb);
adapter.exec(fs.readFileSync(schemaPath, 'utf8'));

if (exportJsonArg) {
  const outPath = path.resolve(process.cwd(), exportJsonArg);
  const rawItems = loadRawEvidence(adapter);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(rawItems, null, 2));
  sqliteDb.close();
  console.log(`raw_evidence: exported ${rawItems.length} item(s) to ${outPath}`);
  process.exit(0);
}

const rawCount =
  adapter.queryAll<{ n: number }>('SELECT COUNT(*) AS n FROM raw_evidence')[0]?.n ?? 0;
const legacyJsonPath = path.join(root, 'public/all_exhibits_timeline.json');
const jsonToImport = importJsonArg
  ? path.resolve(process.cwd(), importJsonArg)
  : rawCount === 0 && fs.existsSync(legacyJsonPath)
  ? legacyJsonPath
  : null;

if (jsonToImport && fs.existsSync(jsonToImport)) {
  const rawItems: RawEvidenceItem[] = JSON.parse(fs.readFileSync(jsonToImport, 'utf8'));
  const imported = insertRawEvidence(adapter, rawItems);
  console.log(`raw_evidence: imported ${imported} new item(s) from ${path.relative(root, jsonToImport)}`);
}

const { raw, rows, meta, plan: localPlan } = compileSqliteCards(adapter);
sqliteDb.exec('PRAGMA wal_checkpoint(TRUNCATE);');
sqliteDb.close();

console.log(
  `sqlite (${path.relative(root, sqlitePath)}): ${raw.length} raw items -> ${rows.length} cards ` +
    `(added ${localPlan.added}, updated ${localPlan.updated}, removed ${localPlan.removed}, unchanged ${localPlan.unchanged})`
);

if (flag('--push')) {
  pushDbToBlob(sqlitePath);
  if (!flag('--local') && !flag('--remote')) {
    process.exit(0);
  }
}

if (flag('--sqlite-only')) {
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

execFile(schemaPath);
const existing = new Map(
  execQuery<{ id: string; hash: string }>('SELECT id, hash FROM cards').map((r) => [r.id, r.hash])
);

const d1Plan = planSync(rows, existing, meta);
console.log(
  `d1 (${target === '--remote' ? 'remote' : 'local'} "${d1Name}"): ${rows.length} cards | ` +
    `added ${d1Plan.added}, updated ${d1Plan.updated}, removed ${d1Plan.removed}, unchanged ${d1Plan.unchanged}`
);

if (flag('--dry-run')) process.exit(0);
if (d1Plan.added + d1Plan.updated + d1Plan.removed === 0) {
  execFile(writeTmp([d1Plan.sql[d1Plan.sql.length - 1]], 0));
  console.log('d1: nothing to change');
  process.exit(0);
}

function writeTmp(statements: string[], n: number): string {
  const f = path.join(fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'd1sync-')), `batch-${n}.sql`);
  fs.writeFileSync(f, statements.join('\n'));
  return f;
}

let batch: string[] = [];
let size = 0;
let n = 0;
const flush = () => {
  if (batch.length === 0) return;
  const f = writeTmp(batch, n++);
  execFile(f);
  fs.rmSync(path.dirname(f), { recursive: true, force: true });
  batch = [];
  size = 0;
};
for (const stmt of d1Plan.sql) {
  batch.push(stmt);
  size += Buffer.byteLength(stmt, 'utf8') + 1;
  if (size >= BATCH_BYTES) flush();
}
flush();
console.log(`d1: applied ${d1Plan.sql.length} SQL statements in ${n} batch(es)`);
