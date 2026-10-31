import { Client } from 'pg';
import { createHash } from 'node:crypto';

const pgUrl = process.env.POSTGRES_URL;
if (!pgUrl) {
  console.error('Missing POSTGRES_URL');
  process.exit(1);
}

const client = new Client({ connectionString: pgUrl });
await client.connect();

const photoUpdates = [
  {
    exhibit: 'Trial Exh. 5388',
    image: 'assets/exhibits/exhibit_5388_edison.png',
    filename: 'Trial Exh. 5388 Photo of Edison.pdf',
    pdfFilename: 'Trial Exh. 5388 Photo of Edison.pdf',
    bates: 'US-REPORTS-0035936'
  },
  {
    exhibit: 'Trial Exh. 5389',
    image: 'assets/exhibits/exhibit_5389_siemens_advia.png',
    filename: 'Trial Exh. 5389 Photo Siemens ADVIA.pdf',
    pdfFilename: 'Trial Exh. 5389 Photo Siemens ADVIA.pdf',
    bates: 'US-REPORTS-0035935'
  },
  {
    exhibit: 'Trial Exh. 7746',
    image: 'assets/exhibits/exhibit_7746_edison_internal.png',
    filename: 'Trial Exh. 7746 Photo.pdf',
    pdfFilename: 'Trial Exh. 7746 Photo.pdf',
    bates: 'ONEILL-000019440'
  },
  {
    exhibit: 'Trial Exh. 7747',
    image: 'assets/exhibits/exhibit_7747_edison_device.png',
    filename: 'Trial Exh. 7747 Device Photo.pdf',
    pdfFilename: 'Trial Exh. 7747 Device Photo.pdf',
    bates: 'ONEILL-000019431'
  },
  {
    exhibit: 'Trial Exh. 9790',
    image: 'assets/exhibits/exhibit_9790_theranos_devices.png',
    filename: 'Trial Exh. 9790 Device Photo.pdf',
    pdfFilename: 'Trial Exh. 9790 Device Photo.pdf',
    bates: 'HOLMES001002'
  },
  {
    exhibit: 'Trial Exh. 10677',
    image: 'assets/exhibits/exhibit_10677_aacc_presentation.png',
    filename: 'Trial Exh. 10677 Photo.pdf',
    pdfFilename: 'Trial Exh. 10677 Photo.pdf',
    bates: 'HOLMES0018865'
  },
  {
    exhibit: 'Trial Exh. 13982',
    image: 'assets/exhibits/exhibit_13982_hardware_7a.png',
    filename: 'Trial Exh. 13982 Device Photo.pdf',
    pdfFilename: 'Trial Exh. 13982 Device Photo.pdf',
    bates: 'HOLMES0018599'
  },
  {
    exhibit: 'Trial Exh. 15010',
    image: 'assets/exhibits/exhibit_15010_tecan_robot.png',
    filename: 'Trial Exh. 15010 Tecan Photo.pdf',
    pdfFilename: 'Trial Exh. 15010 Tecan Photo.pdf',
    bates: 'HOLMES0018928'
  },
  {
    exhibit: 'Trial Exh. 15011',
    image: 'assets/exhibits/exhibit_15011_edison_3.0_hardware.png',
    filename: 'Trial Exh. 15011 3.0 Photo.pdf',
    pdfFilename: 'Trial Exh. 15011 3.0 Photo.pdf',
    bates: 'HOLMES0018927'
  },
  {
    exhibit: 'Trial Exh. 15024',
    image: 'assets/exhibits/exhibit_15024_edison_cartridge_lancet.png',
    filename: 'Trial Exh. 15024 Photo.pdf',
    pdfFilename: 'Trial Exh. 15024 Photo.pdf',
    bates: 'HOLMES0019127'
  },
  {
    exhibit: 'Trial Exh. 15026',
    image: 'assets/exhibits/exhibit_15026_prototype_circuitry.png',
    filename: 'Trial Exh. 15026 Photo.pdf',
    pdfFilename: 'Trial Exh. 15026 Photo.pdf',
    bates: 'HOLMES0019224'
  },
  {
    exhibit: 'Trial Exh. 5512',
    image: 'assets/exhibits/exhibit_5512_holmes_residence.png',
    filename: 'Trial Exh. 5512 Photos.pdf',
    pdfFilename: 'Trial Exh. 5512 Photos.pdf',
    bates: 'EH_TRIAL-000001'
  }
];

try {
  await client.query('BEGIN');

  for (const item of photoUpdates) {
    const cardRes = await client.query(
      'SELECT c.*, cd.detail_json, cs.search_text FROM cards c LEFT JOIN card_details cd ON cd.card_id = c.id LEFT JOIN card_search cs ON cs.card_id = c.id WHERE c.exhibit = $1',
      [item.exhibit]
    );

    if (cardRes.rows.length === 0) {
      console.warn('No card found for exhibit:', item.exhibit);
      continue;
    }

    for (const row of cardRes.rows) {
      const cardJson = JSON.parse(row.card_json);
      cardJson.image = item.image;
      cardJson.filename = item.filename;
      if (!cardJson.provenance) cardJson.provenance = {};
      cardJson.provenance.filename = item.filename;
      if (item.bates) {
        cardJson.provenance.bates = item.bates;
        cardJson.bates = item.bates;
      }
      if (!cardJson.tags) cardJson.tags = [];
      if (!cardJson.tags.includes('photo')) {
        cardJson.tags.push('photo');
      }

      const newCardJsonStr = JSON.stringify(cardJson);
      const detailJson = row.detail_json;
      let searchText = row.search_text || '';
      if (!searchText.includes(item.filename.toLowerCase())) {
        searchText = `${searchText}\n${item.filename.toLowerCase()}`;
      }
      if (!searchText.includes('photo')) {
        searchText = `${searchText}\nphoto`;
      }

      const newHash = createHash('sha1')
        .update(`${newCardJsonStr}\n${detailJson ?? ''}\n${searchText}\n${item.exhibit}\nphoto`)
        .digest('hex');

      await client.query(
        'UPDATE cards SET exhibit_type = $1, card_json = $2, hash = $3 WHERE id = $4',
        ['photo', newCardJsonStr, newHash, row.id]
      );

      await client.query(
        'UPDATE card_search SET search_text = $1 WHERE card_id = $2',
        [searchText, row.id]
      );

      await client.query(
        'INSERT INTO card_tags (tag, card_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        ['photo', row.id]
      );
    }

    // Update exhibits table
    await client.query(
      'UPDATE exhibits SET filename = $1, pdf_filename = $2, bates = COALESCE(bates, $3) WHERE exhibit = $4',
      [item.filename, item.pdfFilename, item.bates, item.exhibit]
    );

    console.log(`Updated ${item.exhibit} -> photo type, image: ${item.image}, pdf: ${item.filename}`);
  }

  // Update exhibit_types counts
  await client.query(
    "UPDATE exhibit_types SET card_count = (SELECT COUNT(*) FROM cards WHERE exhibit_type = 'photo'), record_count = (SELECT COALESCE(SUM(message_count), 0) FROM cards WHERE exhibit_type = 'photo') WHERE id = 'photo'"
  );

  await client.query(
    "UPDATE exhibit_types SET card_count = (SELECT COUNT(*) FROM cards WHERE exhibit_type = 'document'), record_count = (SELECT COALESCE(SUM(message_count), 0) FROM cards WHERE exhibit_type = 'document') WHERE id = 'document'"
  );

  // Update static meta snapshot if present
  const metaRes = await client.query("SELECT value FROM meta WHERE key = 'static'");
  if (metaRes.rows.length > 0) {
    const meta = JSON.parse(metaRes.rows[0].value);
    const photoCountRes = await client.query("SELECT COUNT(*) as c FROM cards WHERE exhibit_type = 'photo'");
    const docCountRes = await client.query("SELECT COUNT(*) as c FROM cards WHERE exhibit_type = 'document'");
    if (meta.exhibitTypeDensity) {
      meta.exhibitTypeDensity['photo'] = parseInt(photoCountRes.rows[0].c, 10);
      meta.exhibitTypeDensity['document'] = parseInt(docCountRes.rows[0].c, 10);
      await client.query("UPDATE meta SET value = $1 WHERE key = 'static'", [JSON.stringify(meta)]);
    }
  }

  await client.query('COMMIT');
  console.log('✓ Successfully imported all 12 photo exhibits into PostgreSQL database!');
} catch (err) {
  await client.query('ROLLBACK');
  console.error('Failed to update DB, rolled back:', err);
  throw err;
} finally {
  await client.end();
}
