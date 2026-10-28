import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DbLike } from './src/server/timelineDb';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function openLocalSqlite(sqlitePath: string): Promise<DbLike | undefined> {
  if (!fs.existsSync(sqlitePath)) return undefined;
  try {
    if ('Bun' in globalThis) {
      const { Database } = await import('bun:sqlite');
      const sqlite = new Database(sqlitePath, { readonly: true });
      const stmt = (sql: string, values: unknown[] = []): any => ({
        bind: (...v: unknown[]) => stmt(sql, v),
        all: async () => ({ results: sqlite.query(sql).all(...(values as any[])) }),
        first: async () => sqlite.query(sql).get(...(values as any[])) ?? null,
      });
      return { prepare: (sql: string) => stmt(sql) };
    }
    const { DatabaseSync } = await import('node:sqlite' as any);
    const sqlite = new DatabaseSync(sqlitePath, { readOnly: true });
    const stmt = (sql: string, values: unknown[] = []): any => ({
      bind: (...v: unknown[]) => stmt(sql, v),
      all: async () => ({ results: sqlite.prepare(sql).all(...(values as any[])) }),
      first: async () => sqlite.prepare(sql).get(...(values as any[])) ?? null,
    });
    return { prepare: (sql: string) => stmt(sql) };
  } catch {
    return undefined;
  }
}

/**
 * Serves /api/timeline in `vite` and `vite preview` by running the Cloudflare Pages Function
 * backed by PostgreSQL (POSTGRES_URL / DATABASE_URL) or a local SQLite file for offline dev.
 */
function edgeApiTimelinePlugin(envVars: Record<string, string | undefined>): Plugin {
  const defaultLocalSqlite = fs.existsSync(path.resolve(__dirname, 'db/local.db'))
    ? path.resolve(__dirname, 'db/local.db')
    : path.resolve(__dirname, 'db/local-d1.db');
  let cachedLocalDb: DbLike | undefined;

  const getLocalDb = async () => {
    if (!cachedLocalDb) {
      cachedLocalDb = await openLocalSqlite(envVars.LOCAL_SQLITE || defaultLocalSqlite);
    }
    return cachedLocalDb;
  };

  const handle = async (req: any, res: any, next: any) => {
    if (!req.url?.startsWith('/api/timeline')) return next();
    try {
      const { onRequestGet, onRequestOptions } = await import('./functions/api/timeline');
      const request = new Request(new URL(req.url, 'http://localhost:3000'), { method: 'GET' });
      if (req.method === 'OPTIONS') {
        const response = await onRequestOptions();
        res.statusCode = response.status;
        response.headers.forEach((v, k) => res.setHeader(k, v));
        res.end();
        return;
      }

      const pgUrl = envVars.POSTGRES_URL || envVars.DATABASE_URL;
      const localDb = !pgUrl ? await getLocalDb() : undefined;

      const response = await onRequestGet({
        request,
        env: {
          db: localDb,
          POSTGRES_URL: pgUrl,
        },
        waitUntil: () => {},
      });

      res.statusCode = response.status;
      response.headers.forEach((v, k) => res.setHeader(k, v));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch (err: any) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: err?.message || 'Timeline API failed' }));
    }
  };

  return {
    name: 'vite-edge-api-timeline-plugin',
    configureServer(server) {
      server.middlewares.use(handle);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handle);
    },
  };
}

export default defineConfig(({ mode }) => {
  const rootEnv = loadEnv(mode, path.resolve(__dirname, '..'), '');
  const uiEnv = loadEnv(mode, process.cwd(), '');
  const mergedEnv = { ...rootEnv, ...uiEnv, ...process.env };

  const blobBaseUrl =
    mergedEnv.VITE_BLOB_BASE_URL ||
    'https://pub-8e9e0b2236b14f7d89bd3d3f3bf82873.r2.dev/';

  return {
    plugins: [react(), edgeApiTimelinePlugin(mergedEnv)],
    define: {
      'import.meta.env.VITE_BLOB_BASE_URL': JSON.stringify(blobBaseUrl),
    },
    server: {
      port: 3000,
      host: true,
    },
  };
});
