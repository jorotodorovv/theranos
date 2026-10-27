import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Serves /api/timeline in `vite` and `vite preview` by running the same Pages Function
 * that ships to Cloudflare, backed by `ui/db/theranos.db` (auto-pulled from R2 if missing).
 */
function edgeApiTimelinePlugin(blobBaseUrl: string): Plugin {
  let cachedEnv: Promise<any> | null = null;

  const getEnv = async () => {
    const sqlitePath = path.resolve(__dirname, 'db/theranos.db');
    if (!fs.existsSync(sqlitePath)) {
      try {
        const dbUrl = `${blobBaseUrl.replace(/\/+$/, '')}/db/theranos.db`;
        const res = await fetch(dbUrl);
        if (res.ok) {
          const bytes = new Uint8Array(await res.arrayBuffer());
          if (bytes.byteLength > 100) {
            fs.mkdirSync(path.dirname(sqlitePath), { recursive: true });
            fs.writeFileSync(sqlitePath, bytes);
          }
        }
      } catch {
        // Will fall back to remote R2 blob D1 in queryTimelineDb
      }
    }

    if (fs.existsSync(sqlitePath)) {
      cachedEnv ??= import('node:sqlite').then(({ DatabaseSync }: any) => {
        const sqlite = new DatabaseSync(sqlitePath);
        const makeStmt = (sql: string, values: unknown[] = []): any => ({
          bind: (...v: unknown[]) => makeStmt(sql, v),
          all: async () => ({ results: sqlite.prepare(sql).all(...(values as any[])) }),
          first: async () => sqlite.prepare(sql).get(...(values as any[])) ?? null,
        });
        return { DB: { prepare: (sql: string) => makeStmt(sql) }, BLOB_BASE_URL: blobBaseUrl };
      });
      return cachedEnv;
    }

    return { BLOB_BASE_URL: blobBaseUrl };
  };

  const handle = async (req: any, res: any, next: any) => {
    if (!req.url?.startsWith('/api/timeline')) return next();
    try {
      const { onRequestGet, onRequestOptions } = await import('./functions/api/timeline');
      const request = new Request(new URL(req.url, 'http://localhost:3000'), { method: 'GET' });
      const response =
        req.method === 'OPTIONS'
          ? await onRequestOptions()
          : await onRequestGet({ request, env: await getEnv(), waitUntil: () => {} });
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
  const env = loadEnv(mode, process.cwd(), '');
  const blobBaseUrl =
    process.env.VITE_BLOB_BASE_URL ||
    env.VITE_BLOB_BASE_URL ||
    'https://pub-8e9e0b2236b14f7d89bd3d3f3bf82873.r2.dev/';

  return {
    plugins: [react(), edgeApiTimelinePlugin(blobBaseUrl)],
    define: {
      'import.meta.env.VITE_BLOB_BASE_URL': JSON.stringify(blobBaseUrl),
    },
    server: {
      port: 3000,
      host: true,
    },
  };
});
