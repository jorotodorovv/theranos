import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Serves /api/timeline in `vite` and `vite preview` by running the Cloudflare Pages Function
 * backed directly by Cloudflare D1.
 */
function edgeApiTimelinePlugin(envVars: Record<string, string | undefined>): Plugin {
  const handle = async (req: any, res: any, next: any) => {
    if (!req.url?.startsWith('/api/timeline')) return next();
    try {
      const { onRequestGet, onRequestOptions } = await import('./functions/api/timeline');
      const request = new Request(new URL(req.url, 'http://localhost:3000'), { method: 'GET' });
      const response =
        req.method === 'OPTIONS'
          ? await onRequestOptions()
          : await onRequestGet({
              request,
              env: {
                CLOUDFLARE_ACCOUNT_ID: envVars.CLOUDFLARE_ACCOUNT_ID || envVars.R2_ACCOUNT_ID,
                D1_DATABASE_ID: envVars.D1_DATABASE_ID,
                CLOUDFLARE_API_TOKEN: envVars.CLOUDFLARE_API_TOKEN,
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
