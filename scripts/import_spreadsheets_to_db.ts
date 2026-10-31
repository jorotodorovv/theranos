import { Client } from 'pg';
import { createHash } from 'node:crypto';
import fs from 'node:fs';

const pgUrl = process.env.POSTGRES_URL;
if (!pgUrl) {
  console.error('Missing POSTGRES_URL');
  process.exit(1);
}

const manifest = JSON.parse(fs.readFileSync('data/cand_manifest.json', 'utf8'));
const spreadExts = new Set(['.xlsx', '.xls', '.xlsm', '.csv']);

interface SpreadsheetInfo {
  filename: string;
  type: string;
  size: string;
  size_bytes: number;
  exhibit_id: string;
  pdfs: string[];
}

const fileMap = new Map<string, SpreadsheetInfo>();
const exhibitSpreadsheets = new Map<string, string[]>();
const exhibitPdfs = new Map<string, string[]>();

for (const [key, exh] of Object.entries<any>(manifest.exhibits)) {
  const sFiles = (exh.files || []).filter((f: any) =>
    spreadExts.has(f.filename.slice(f.filename.lastIndexOf('.')).toLowerCase())
  );
  const pFiles = (exh.files || []).filter((f: any) =>
    f.filename.toLowerCase().endsWith('.pdf')
  );

  if (sFiles.length > 0) {
    exhibitSpreadsheets.set(exh.exhibit_id, sFiles.map((s: any) => s.filename));
    if (pFiles.length > 0) {
      exhibitPdfs.set(exh.exhibit_id, pFiles.map((p: any) => p.filename));
    }
    for (const sf of sFiles) {
      const ext = sf.filename.slice(sf.filename.lastIndexOf('.')).toLowerCase().replace('.', '');
      const sizeFormatted =
        sf.size >= 1024 * 1024
          ? `${(sf.size / (1024 * 1024)).toFixed(1)} MB`
          : `${Math.round(sf.size / 1024)} KB`;
      fileMap.set(sf.filename, {
        filename: sf.filename,
        type: ext,
        size: sizeFormatted,
        size_bytes: sf.size,
        exhibit_id: exh.exhibit_id,
        pdfs: pFiles.map((p: any) => p.filename),
      });
    }
  }
}

// Also map normalized / stripped whitespace names if any (e.g. Trial Exh. 0578  Email Attachment.xlsx)
for (const [fn, info] of fileMap.entries()) {
  const normalized = fn.replace(/\s+/g, ' ');
  if (normalized !== fn && !fileMap.has(normalized)) {
    fileMap.set(normalized, info);
  }
}

const client = new Client({ connectionString: pgUrl });
await client.connect();

try {
  await client.query('BEGIN');

  // Fetch all cards
  const cardsRes = await client.query(
    'SELECT c.id, c.exhibit, c.exhibit_type, c.card_json, cd.detail_json, cs.search_text FROM cards c LEFT JOIN card_details cd ON cd.card_id = c.id LEFT JOIN card_search cs ON cs.card_id = c.id'
  );

  console.log(`Auditing ${cardsRes.rows.length} cards in DB...`);

  let updatedCardsCount = 0;

  for (const row of cardsRes.rows) {
    const cardJson = JSON.parse(row.card_json);
    const rawFn = cardJson.filename || cardJson.provenance?.filename || cardJson.attachment?.filename;
    const normalizedRawFn = rawFn ? rawFn.replace(/\s+/g, ' ') : '';

    let matchedSpreadsheet: SpreadsheetInfo | undefined =
      fileMap.get(rawFn) || fileMap.get(normalizedRawFn);

    // Contextual match for known emails that transmit attachments
    if (!matchedSpreadsheet && row.id === 'doc_2010-01-22T21:51:23Z_Trial Exh. 0256_p1') {
      matchedSpreadsheet = fileMap.get('Trial Exh. 0256 Email Attachment.xls');
    }
    if (!matchedSpreadsheet && row.id === 'doc_2013-08-23T19:35:00Z_Trial Exh. 5106_p1') {
      matchedSpreadsheet = fileMap.get('Trial Exh. 5106 Email Attachment (excel).xlsx');
    }

    if (matchedSpreadsheet) {
      // Attach metadata
      const att = {
        filename: matchedSpreadsheet.filename,
        url: `attachments/${matchedSpreadsheet.filename}`,
        type: matchedSpreadsheet.type,
        size: matchedSpreadsheet.size,
      };
      cardJson.attachment = att;

      // Ensure filename and provenance
      if (!cardJson.filename) {
        cardJson.filename = matchedSpreadsheet.filename;
      }
      if (!cardJson.provenance) cardJson.provenance = {};
      if (!cardJson.provenance.filename) {
        cardJson.provenance.filename = matchedSpreadsheet.filename;
      }

      // Add 'spreadsheet' tag if not present
      if (!cardJson.tags) cardJson.tags = [];
      if (!cardJson.tags.includes('spreadsheet')) {
        cardJson.tags.push('spreadsheet');
      }

      const newCardJsonStr = JSON.stringify(cardJson);
      const detailJson = row.detail_json;
      let searchText = row.search_text || '';
      if (!searchText.includes(matchedSpreadsheet.filename.toLowerCase())) {
        searchText = `${searchText}\n${matchedSpreadsheet.filename.toLowerCase()}`;
      }
      if (!searchText.includes('spreadsheet')) {
        searchText = `${searchText}\nspreadsheet`;
      }

      const newHash = createHash('sha1')
        .update(`${newCardJsonStr}\n${detailJson ?? ''}\n${searchText}\n${row.exhibit}\nspreadsheet`)
        .digest('hex');

      await client.query(
        'UPDATE cards SET exhibit_type = $1, card_json = $2, hash = $3 WHERE id = $4',
        ['spreadsheet', newCardJsonStr, newHash, row.id]
      );

      await client.query(
        'UPDATE card_search SET search_text = $1 WHERE card_id = $2',
        [searchText, row.id]
      );

      await client.query(
        'INSERT INTO card_tags (tag, card_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        ['spreadsheet', row.id]
      );

      updatedCardsCount++;
    }
  }

  console.log(`✓ Updated ${updatedCardsCount} cards to spreadsheet exhibit_type and attached metadata.`);

  // Update exhibits table
  const dbExhibitsRes = await client.query('SELECT exhibit, filename, pdf_filename FROM exhibits');
  for (const exhRow of dbExhibitsRes.rows) {
    const exhName: string = exhRow.exhibit;
    let sFiles = exhibitSpreadsheets.get(exhName);
    let pFiles = exhibitPdfs.get(exhName);

    // Check alias like "07753 Attachment 1" or "Trial Exh. 7753"
    if (!sFiles) {
      if (exhName === 'Trial Exh. 0143 Attachment') sFiles = ['Trial Exh. 0143 Attachment.xls'];
      if (exhName === 'Trial Exh. 5206 Attachment') sFiles = ['Trial Exh. 5206 Email Attachment.xlsm'];
    }

    if (sFiles && sFiles.length > 0) {
      const primarySpreadsheet = sFiles[0];
      let primaryPdf = exhRow.pdf_filename;

      if (!primaryPdf || primaryPdf.endsWith('.pdf') === false) {
        if (pFiles && pFiles.length > 0) {
          primaryPdf = pFiles[0];
        } else {
          primaryPdf = `${exhName}.pdf`;
        }
      }

      await client.query(
        'UPDATE exhibits SET filename = COALESCE($1, filename), pdf_filename = COALESCE(pdf_filename, $2), card_count = (SELECT COUNT(*) FROM cards WHERE exhibit = $3), record_count = (SELECT COALESCE(SUM(message_count), 0) FROM cards WHERE exhibit = $3) WHERE exhibit = $3',
        [primarySpreadsheet, primaryPdf, exhName]
      );
    }
  }

  // Ensure 'spreadsheet' tag exists in tags table
  await client.query(
    "INSERT INTO tags (tag, label, is_hidden, card_count, record_count) VALUES ('spreadsheet', 'Spreadsheets', 0, 0, 0) ON CONFLICT (tag) DO NOTHING"
  );
  await client.query(
    "UPDATE tags SET card_count = (SELECT COUNT(*) FROM card_tags WHERE tag = 'spreadsheet'), record_count = (SELECT COUNT(*) FROM card_tags WHERE tag = 'spreadsheet') WHERE tag = 'spreadsheet'"
  );
  await client.query(
    "UPDATE tags SET card_count = (SELECT COUNT(*) FROM card_tags WHERE tag = 'photo'), record_count = (SELECT COUNT(*) FROM card_tags WHERE tag = 'photo') WHERE tag = 'photo'"
  );

  // Update exhibit_types counts
  await client.query(
    "UPDATE exhibit_types SET card_count = (SELECT COUNT(*) FROM cards WHERE exhibit_type = 'spreadsheet'), record_count = (SELECT COALESCE(SUM(message_count), 0) FROM cards WHERE exhibit_type = 'spreadsheet') WHERE id = 'spreadsheet'"
  );
  await client.query(
    "UPDATE exhibit_types SET card_count = (SELECT COUNT(*) FROM cards WHERE exhibit_type = 'document'), record_count = (SELECT COALESCE(SUM(message_count), 0) FROM cards WHERE exhibit_type = 'document') WHERE id = 'document'"
  );
  await client.query(
    "UPDATE exhibit_types SET card_count = (SELECT COUNT(*) FROM cards WHERE exhibit_type = 'email'), record_count = (SELECT COALESCE(SUM(message_count), 0) FROM cards WHERE exhibit_type = 'email') WHERE id = 'email'"
  );

  // Update static meta snapshot if present
  const metaRes = await client.query("SELECT value FROM meta WHERE key = 'static'");
  if (metaRes.rows.length > 0) {
    const meta = JSON.parse(metaRes.rows[0].value);
    const spreadCountRes = await client.query("SELECT COUNT(*) as c FROM cards WHERE exhibit_type = 'spreadsheet'");
    const docCountRes = await client.query("SELECT COUNT(*) as c FROM cards WHERE exhibit_type = 'document'");
    const emailCountRes = await client.query("SELECT COUNT(*) as c FROM cards WHERE exhibit_type = 'email'");

    if (meta.exhibitTypeDensity) {
      meta.exhibitTypeDensity['spreadsheet'] = parseInt(spreadCountRes.rows[0].c, 10);
      meta.exhibitTypeDensity['document'] = parseInt(docCountRes.rows[0].c, 10);
      meta.exhibitTypeDensity['email'] = parseInt(emailCountRes.rows[0].c, 10);
      await client.query("UPDATE meta SET value = $1 WHERE key = 'static'", [JSON.stringify(meta)]);
    }
  }

  await client.query('COMMIT');

  const finalCounts = await client.query("SELECT exhibit_type, count(*) FROM cards GROUP BY exhibit_type ORDER BY count(*) DESC");
  console.log('✓ Successfully refreshed all spreadsheet data in Neon database!');
  console.log('Final cards by exhibit_type:');
  console.log(finalCounts.rows);

  const finalExhibitTypes = await client.query("SELECT * FROM exhibit_types ORDER BY sort_order ASC");
  console.log('\nFinal exhibit_types table:');
  console.log(finalExhibitTypes.rows);

} catch (err) {
  await client.query('ROLLBACK');
  console.error('Failed to update DB, transaction rolled back:', err);
  throw err;
} finally {
  await client.end();
}
