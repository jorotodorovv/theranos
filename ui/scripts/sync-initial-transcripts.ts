import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import { toSearchTokens } from '../src/utils/search';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const summaryPath = path.resolve(__dirname, '../../.ai_cache/audio_transcripts/initial_cards_summary.json');

interface CardSummary {
  id: string;
  exhibit: string;
  title: string;
  anchor_quote: string;
  transcript: string;
  from_actor: string;
  to_actors: string[];
  topics: string[];
  audio_duration: string;
  audio_file: string;
  audio_url: string;
}

async function main() {
  const pgUrl = process.env.POSTGRES_URL || process.env.DATABASE_URL;
  if (!pgUrl) {
    console.error('Error: POSTGRES_URL environment variable is required');
    process.exit(1);
  }

  if (!fs.existsSync(summaryPath)) {
    console.error(`Error: summary file not found at ${summaryPath}`);
    process.exit(1);
  }

  const items: CardSummary[] = JSON.parse(fs.readFileSync(summaryPath, 'utf-8'));
  console.log(`Loaded ${items.length} initial audio card updates from summary`);

  const pool = new Pool({ connectionString: pgUrl });

  try {
    for (const item of items) {
      console.log(`Updating card ${item.id} (${item.exhibit})...`);

      const res = await pool.query('SELECT card_json FROM cards WHERE id = $1', [item.id]);
      if (res.rows.length === 0) {
        console.warn(`  -> Card ${item.id} not found in database!`);
        continue;
      }

      const card = typeof res.rows[0].card_json === 'string'
        ? JSON.parse(res.rows[0].card_json)
        : res.rows[0].card_json;

      // Update card payload
      card.title = item.title;
      card.anchor_quote = item.anchor_quote;
      card.transcript = item.transcript;
      card.actors = {
        from: item.from_actor,
        to: item.to_actors,
      };
      card.audio_duration = item.audio_duration;
      card.audio_file = item.audio_file;
      card.audio_url = item.audio_url;
      if (item.topics && item.topics.length > 0) {
        card.topics = item.topics;
      }

      // Clean provenance: remove unofficial PDF filename
      card.provenance = card.provenance || {};
      card.provenance.exhibit = item.exhibit;
      card.provenance.audio_file = item.audio_file;
      card.provenance.audio_url = item.audio_url;
      delete card.provenance.filename;

      // Also ensure participants array includes actors
      const participants = new Set<string>(card.participants || []);
      if (item.from_actor) participants.add(item.from_actor);
      for (const a of item.to_actors || []) participants.add(a);
      card.participants = Array.from(participants);

      // Detail JSON
      const detailRes = await pool.query('SELECT detail_json FROM card_details WHERE card_id = $1', [item.id]);
      const detail = detailRes.rows.length > 0
        ? (typeof detailRes.rows[0].detail_json === 'string' ? JSON.parse(detailRes.rows[0].detail_json) : detailRes.rows[0].detail_json)
        : {};

      detail.title = item.title;
      detail.anchor_quote = item.anchor_quote;
      detail.transcript = item.transcript;
      detail.actors = card.actors;
      detail.audio_duration = item.audio_duration;
      detail.audio_file = item.audio_file;
      detail.audio_url = item.audio_url;
      detail.provenance = card.provenance;
      detail.participants = card.participants;

      // Search tokens
      const searchTokens = toSearchTokens(
        `${item.exhibit} ${item.title} ${item.from_actor} ${item.to_actors.join(' ')} ${item.anchor_quote} ${item.transcript}`
      );

      // Write to PostgreSQL
      await pool.query('UPDATE cards SET card_json = $1 WHERE id = $2', [JSON.stringify(card), item.id]);
      await pool.query(
        'INSERT INTO card_details (card_id, detail_json) VALUES ($1, $2) ON CONFLICT (card_id) DO UPDATE SET detail_json = EXCLUDED.detail_json',
        [item.id, JSON.stringify(detail)]
      );
      await pool.query(
        'INSERT INTO card_search (card_id, search_text) VALUES ($1, $2) ON CONFLICT (card_id) DO UPDATE SET search_text = EXCLUDED.search_text',
        [item.id, searchTokens.join(' ')]
      );

      console.log(`  -> Successfully updated Neon PostgreSQL for ${item.id}`);
    }

    console.log('\nAll 8 initial cards successfully updated in Neon PostgreSQL!');
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Fatal error syncing cards:', err);
  process.exit(1);
});
