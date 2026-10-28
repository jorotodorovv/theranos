import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { Database } from 'bun:sqlite';
import fs from 'node:fs';
import { syncItemsToCards } from './scripts/lib/ingest';
import { onRequestGet } from './functions/api/timeline';

const sqlite = new Database(':memory:');
sqlite.exec(fs.readFileSync('./db/schema.sql', 'utf8'));
const counts: Record<string, number> = { '2008-03': 40, '2010-04': 60, '2012-05': 80, '2013-06': 50, '2014-03': 200, '2014-04': 53, '2015-02': 120 };
const raw: any[] = [];
let n = 0;
for (const [ym, c] of Object.entries(counts)) {
  for (let i = 0; i < c; i++) {
    const day = String((i % 27) + 1).padStart(2, '0');
    const track = (['private_reality', 'public_representation', 'regulatory'] as const)[i % 3];
    raw.push({
      timestamp_utc: `${ym}-${day}T${String(i % 24).padStart(2, '0')}:00:00Z`, display_time: `${ym}-${day}`,
      channel: 'email', track, actors: { from: 'Elizabeth Holmes', to: ['Sunny Balwani'] },
      title: `Record ${n++}`, quote: `A reasonably long verbatim quote for exhibit number ${i} so the card has body text to render and wrap across a couple of lines.`, provenance: { exhibit: `Trial Exh. ${n}`, page: 1 }, tags: [],
    });
  }
}
syncItemsToCards({
  exec: (s: string) => sqlite.exec(s),
  queryAll: (s: string, p: any[] = []) => sqlite.query(s).all(...p) as any,
  run: (s: string, p: any[] = []) => ({ changes: sqlite.query(s).run(...p).changes }),
} as any, raw);
const db = {
  prepare: (sql: string) => {
    const mk = (v: unknown[] = []): any => ({
      bind: (...x: unknown[]) => mk(x),
      all: async () => ({ results: sqlite.query(sql).all(...(v as any[])) }),
      first: async () => sqlite.query(sql).get(...(v as any[])) ?? null,
    });
    return mk();
  },
};
const mock = (): Plugin => ({
  name: 'mock-api',
  configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      if (!req.url?.startsWith('/api/timeline')) return next();
      const r = await onRequestGet({ request: new Request(new URL(req.url, 'http://x')), env: { DB: db as any } });
      res.setHeader('Content-Type', 'application/json');
      res.end(await r.text());
    });
  },
});
export default defineConfig({ plugins: [react(), mock()], server: { port: 3111, host: '127.0.0.1' } });
