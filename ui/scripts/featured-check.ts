import fs from 'node:fs';
import path from 'node:path';
import { Client, types } from 'pg';
import { createPostgresDb, resolveFeaturedCards } from '../src/server/timelineDb';
import { FEATURED_RECORDS } from '../src/utils/featuredRecords';

types.setTypeParser(20, (val) => parseInt(val, 10));

/**
 * Verifies that every entry in `src/utils/featuredRecords.ts` still resolves to a card. Run it after
 * re-syncing the database (`db:sync` calls it automatically). Exits non-zero if any entry is missing.
 */
export async function checkFeatured(client: Client): Promise<number> {
  const { cards, missing } = await resolveFeaturedCards(createPostgresDb(client));
  console.log(`Featured records: ${cards.length}/${FEATURED_RECORDS.length} resolved`);
  for (const k of missing) {
    const r = FEATURED_RECORDS[k];
    console.error(`  ✗ no card in ${r.exhibit} contains "${r.match}" (${r.headline})`);
  }
  return missing.length;
}

if (import.meta.main) {
  const flag = process.argv.indexOf('--postgres-url');
  const url =
    (flag >= 0 ? process.argv[flag + 1] : '') || process.env.POSTGRES_URL || process.env.DATABASE_URL;
  if (!url) {
    console.error('Error: POSTGRES_URL or DATABASE_URL environment variable is required.');
    process.exit(1);
  }
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    process.exitCode = (await checkFeatured(client)) > 0 ? 1 : 0;
  } finally {
    await client.end();
  }
}
