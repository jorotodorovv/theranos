import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { queryTimeline, parseTimelineQueryParams } from './src/utils/timelineQueryEngine';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function edgeApiTimelinePlugin(): Plugin {
  let cachedData: any[] | null = null;

  const loadData = () => {
    if (cachedData) return cachedData;
    const jsonPath = path.resolve(__dirname, 'public/all_exhibits_timeline.json');
    if (fs.existsSync(jsonPath)) {
      cachedData = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
    } else {
      cachedData = [];
    }
    return cachedData;
  };

  const handleTimelineApi = (req: any, res: any, next: any) => {
    const rawUrl = req.url || '';
    if (rawUrl.startsWith('/api/timeline')) {
      try {
        const fullUrl = new URL(rawUrl, 'http://localhost:3000');
        const params = parseTimelineQueryParams(fullUrl.searchParams);
        const data = loadData();
        const result = queryTimeline(data, params);

        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=3600');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.end();
          return;
        }

        res.statusCode = 200;
        res.end(JSON.stringify(result));
        return;
      } catch (err: any) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.end(JSON.stringify({ error: err?.message || 'Failed to query timeline data' }));
        return;
      }
    }
    next();
  };

  return {
    name: 'vite-edge-api-timeline-plugin',
    configureServer(server) {
      server.middlewares.use(handleTimelineApi);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handleTimelineApi);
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
    plugins: [react(), edgeApiTimelinePlugin()],
    define: {
      'import.meta.env.VITE_BLOB_BASE_URL': JSON.stringify(blobBaseUrl),
    },
    server: {
      port: 3000,
      host: true,
    },
  };
});
