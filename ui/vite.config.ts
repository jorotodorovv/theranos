import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { D1Like } from './src/server/timelineDb';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function openLocalSqliteD1(sqlitePath: string): Promise<D1Like | undefined> {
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
 * Serves /api/timeline and /api/blob in `vite` and `vite preview` by running Cloudflare Pages Functions
 * backed by local SQLite (`ui/db/local-d1.db`) or Cloudflare D1 and R2 / blob storage.
 */
function edgeApiPlugin(envVars: Record<string, string | undefined>): Plugin {
  const defaultLocalSqlite = path.resolve(__dirname, 'db/local-d1.db');
  let cachedLocalDb: D1Like | undefined;

  const getLocalDb = async () => {
    if (!cachedLocalDb) {
      cachedLocalDb = await openLocalSqliteD1(envVars.LOCAL_D1_SQLITE || defaultLocalSqlite);
    }
    return cachedLocalDb;
  };

  const handle = async (req: any, res: any, next: any) => {
    if (req.url?.startsWith('/api/timeline')) {
      try {
        const { onRequestGet, onRequestOptions } = await import('./functions/api/timeline');
        const request = new Request(new URL(req.url, 'http://localhost:3000'), { method: req.method || 'GET' });
        if (req.method === 'OPTIONS') {
          const response = await onRequestOptions();
          res.statusCode = response.status;
          response.headers.forEach((v, k) => res.setHeader(k, v));
          res.end();
          return;
        }

        const preferLocal =
          envVars.USE_LOCAL_D1 === '1' ||
          envVars.USE_LOCAL_D1 === 'true' ||
          !envVars.CLOUDFLARE_API_TOKEN;
        const localDb = await getLocalDb();

        let response = await onRequestGet({
          request,
          env: {
            DB: preferLocal && localDb ? localDb : undefined,
            CLOUDFLARE_ACCOUNT_ID: envVars.CLOUDFLARE_ACCOUNT_ID || envVars.R2_ACCOUNT_ID,
            D1_DATABASE_ID: envVars.D1_DATABASE_ID,
            CLOUDFLARE_API_TOKEN: envVars.CLOUDFLARE_API_TOKEN,
          },
          waitUntil: () => {},
        });

        // Automatic fallback to local SQLite if remote D1 returns an error (e.g. 5M daily read cap)
        if (!response.ok && localDb && !preferLocal) {
          response = await onRequestGet({
            request: new Request(new URL(req.url, 'http://localhost:3000'), { method: req.method || 'GET' }),
            env: { DB: localDb },
            waitUntil: () => {},
          });
        }

        res.statusCode = response.status;
        response.headers.forEach((v, k) => res.setHeader(k, v));
        res.end(Buffer.from(await response.arrayBuffer()));
        return;
      } catch (err: any) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: err?.message || 'Timeline API failed' }));
        return;
      }
    }

    if (req.url?.startsWith('/api/blob')) {
      try {
        const { handleBlobRequest } = await import('./src/server/blob');
        const url = new URL(req.url, 'http://localhost:3000');
        const headers = new Headers();
        for (const [k, v] of Object.entries(req.headers)) {
          if (typeof v === 'string') headers.set(k, v);
          else if (Array.isArray(v)) headers.set(k, v.join(', '));
        }
        const request = new Request(url, {
          method: req.method || 'GET',
          headers,
        });

        const upstreamBase =
          envVars.BLOB_BASE_URL ||
          envVars.R2_BASE_URL ||
          envVars.R2_PUBLIC_URL ||
          (envVars.VITE_BLOB_BASE_URL && !envVars.VITE_BLOB_BASE_URL.startsWith('/api/')
            ? envVars.VITE_BLOB_BASE_URL
            : undefined);

        const response = await handleBlobRequest({
          request,
          env: {
            BLOB_BASE_URL: upstreamBase,
            R2_PREFIX: envVars.R2_PREFIX,
          },
          waitUntil: () => {},
        });

        res.statusCode = response.status;
        response.headers.forEach((v, k) => res.setHeader(k, v));
        if (req.method === 'HEAD') {
          res.end();
        } else {
          res.end(Buffer.from(await response.arrayBuffer()));
        }
        return;
      } catch (err: any) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ error: err?.message || 'Blob API failed' }));
        return;
      }
    }

    return next();
  };

  return {
    name: 'vite-edge-api-plugin',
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

  const blobBaseUrl = mergedEnv.VITE_BLOB_BASE_URL || '/api/blob/';

  return {
    plugins: [react(), edgeApiPlugin(mergedEnv)],
    define: {
      'import.meta.env.VITE_BLOB_BASE_URL': JSON.stringify(blobBaseUrl),
    },
    server: {
      port: 3000,
      host: true,
    },
  };
});
