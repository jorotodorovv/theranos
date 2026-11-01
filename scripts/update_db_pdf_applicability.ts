import { Client } from 'pg';
import { createHash } from 'node:crypto';

const pgUrl = process.env.POSTGRES_URL;
if (!pgUrl) {
  console.error('Missing POSTGRES_URL');
  process.exit(1);
}

const client = new Client({ connectionString: pgUrl });
await client.connect();

const noPdfExhibits = [
  '07753 Attachment 1',
  '07753 Attachment 2',
  'Trial Exh. 0578 Email Attachment',
  'Trial Exh. 4093',
  'Trial Exh. 5172'
];

try {
  await client.query('BEGIN');

  // 1. Update exhibits table
  const updExh = await client.query(
    'UPDATE exhibits SET pdf_filename = NULL WHERE exhibit = ANY($1::text[])',
    [noPdfExhibits]
  );
  console.log('Updated exhibits table rows set to NULL pdf_filename:', updExh.rowCount);

  // 2. Update cards table for exhibits without PDF
  const noPdfCards = await client.query(
    'SELECT c.*, cd.detail_json, cs.search_text FROM cards c LEFT JOIN card_details cd ON cd.card_id = c.id LEFT JOIN card_search cs ON cs.card_id = c.id WHERE c.exhibit = ANY($1::text[])',
    [noPdfExhibits]
  );
  console.log('Cards without PDF to update:', noPdfCards.rows.length);

  for (const row of noPdfCards.rows) {
    const cardJson = JSON.parse(row.card_json);
    cardJson.has_pdf = false;
    const newCardJsonStr = JSON.stringify(cardJson);
    const detailJson = row.detail_json;
    const searchText = row.search_text || '';
    const newHash = createHash('sha1')
      .update(`${newCardJsonStr}\n${detailJson ?? ''}\n${searchText}\n${row.exhibit}\n${row.exhibit_type}`)
      .digest('hex');

    await client.query(
      'UPDATE cards SET card_json = $1, hash = $2 WHERE id = $3',
      [newCardJsonStr, newHash, row.id]
    );
  }

  // 3. For all other spreadsheet cards, ensure has_pdf = true
  const withPdfSpreadsheets = await client.query(
    'SELECT c.*, cd.detail_json, cs.search_text FROM cards c LEFT JOIN card_details cd ON cd.card_id = c.id LEFT JOIN card_search cs ON cs.card_id = c.id WHERE c.exhibit_type = $1 AND NOT (c.exhibit = ANY($2::text[]))',
    ['spreadsheet', noPdfExhibits]
  );
  console.log('Spreadsheet cards WITH PDF to update:', withPdfSpreadsheets.rows.length);

  for (const row of withPdfSpreadsheets.rows) {
    const cardJson = JSON.parse(row.card_json);
    cardJson.has_pdf = true;
    const newCardJsonStr = JSON.stringify(cardJson);
    const detailJson = row.detail_json;
    const searchText = row.search_text || '';
    const newHash = createHash('sha1')
      .update(`${newCardJsonStr}\n${detailJson ?? ''}\n${searchText}\n${row.exhibit}\n${row.exhibit_type}`)
      .digest('hex');

    await client.query(
      'UPDATE cards SET card_json = $1, hash = $2 WHERE id = $3',
      [newCardJsonStr, newHash, row.id]
    );
  }

  // 4. For photo cards, ensure has_pdf = true
  const photoCards = await client.query(
    'SELECT c.*, cd.detail_json, cs.search_text FROM cards c LEFT JOIN card_details cd ON cd.card_id = c.id LEFT JOIN card_search cs ON cs.card_id = c.id WHERE c.exhibit_type = $1',
    ['photo']
  );
  console.log('Photo cards WITH PDF to update:', photoCards.rows.length);

  for (const row of photoCards.rows) {
    const cardJson = JSON.parse(row.card_json);
    cardJson.has_pdf = true;
    const newCardJsonStr = JSON.stringify(cardJson);
    const detailJson = row.detail_json;
    const searchText = row.search_text || '';
    const newHash = createHash('sha1')
      .update(`${newCardJsonStr}\n${detailJson ?? ''}\n${searchText}\n${row.exhibit}\n${row.exhibit_type}`)
      .digest('hex');

    await client.query(
      'UPDATE cards SET card_json = $1, hash = $2 WHERE id = $3',
      [newCardJsonStr, newHash, row.id]
    );
  }

  await client.query('COMMIT');
  console.log('✓ Successfully updated Neon database with has_pdf and nullified pdf_filename!');
} catch (e) {
  await client.query('ROLLBACK');
  console.error('Error during DB update:', e);
  process.exit(1);
} finally {
  await client.end();
}
