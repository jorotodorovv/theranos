/**
 * Compiles and synchronizes timeline cards directly into the local SQLite database
 * (ui/db/local-d1.db) and relational catalogs (card_details, card_search, exhibits, etc.).
 *
 * Usage:
 *   bun scripts/db-sync.ts [--local | --remote] [--sqlite <path>] [--import-json <path>] [--export-json <path>] [--replace-exhibits <ex1,ex2>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { Database } from 'bun:sqlite';
import { fileURLToPath } from 'node:url';
import type { RawEvidenceItem } from '../src/types';
import {
  cardsToRawItems,
  loadStoredCards,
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
const opt = (name: string, fallback = '') => {
  const i = args.indexOf(name);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : fallback;
};

const defaultSqlitePath = fs.existsSync(path.join(root, 'db/local.db'))
  ? path.join(root, 'db/local.db')
  : path.join(root, 'db/local-d1.db');

const sqlitePathArg = opt('--sqlite', defaultSqlitePath);
const importJsonArg = opt('--import-json', '');
const exportJsonArg = opt('--export-json', '');
const replaceExhibitsArg = opt('--replace-exhibits', '');

const resolvedSqlite = path.resolve(process.cwd(), sqlitePathArg);
const schemaPath = path.join(root, 'db/schema.sql');

if (!fs.existsSync(resolvedSqlite)) {
  fs.mkdirSync(path.dirname(resolvedSqlite), { recursive: true });
}

const sqlite = new Database(resolvedSqlite);
const schemaSql = fs.readFileSync(schemaPath, 'utf8');
sqlite.exec(schemaSql);

const adapter: SqliteAdapter = {
  exec: (sql: string) => sqlite.exec(sql),
  queryAll: <T>(sql: string, params: unknown[] = []) => sqlite.query(sql).all(...(params as any[])) as T[],
  run: (sql: string, params: unknown[] = []) => {
    const res = sqlite.query(sql).run(...(params as any[]));
    return { changes: res.changes };
  },
};

if (exportJsonArg) {
  const existingCards = loadStoredCards(adapter);
  const raw = cardsToRawItems(existingCards);
  const outPath = path.resolve(process.cwd(), exportJsonArg);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(raw, null, 2), 'utf8');
  console.log(`Exported ${raw.length} items from ${resolvedSqlite} to ${outPath}`);
  sqlite.close();
  process.exit(0);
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
