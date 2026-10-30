import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Serves /api/timeline and /api/blob in `vite` and `vite preview` by running Cloudflare Pages Functions
 * backed by PostgreSQL (POSTGRES_URL / DATABASE_URL) and upstream R2 / blob storage for media assets.
 */
function edgeApiPlugin(envVars: Record<string, string | undefined>): Plugin {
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

        const pgUrl = envVars.POSTGRES_URL || envVars.DATABASE_URL;
        if (!pgUrl) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: 'Database connection required: set POSTGRES_URL or DATABASE_URL in .env' }));
          return;
        }

        const response = await onRequestGet({
          request,
          env: {
            POSTGRES_URL: pgUrl,
          },
          waitUntil: () => {},
        });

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
            : "https://pub-8e9e0b2236b14f7d89bd3d3f3bf82873.r2.dev/");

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
