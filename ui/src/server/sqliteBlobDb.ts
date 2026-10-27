import type { D1Like, D1StatementLike } from './timelineDb';

export const DEFAULT_BLOB_BASE_URL =
  'https://pub-8e9e0b2236b14f7d89bd3d3f3bf82873.r2.dev/';
export const DEFAULT_DB_BLOB_KEY = 'db/theranos.db';

interface ParsedCardRow {
  seq: number;
  id: string;
  start_time_utc: string;
  end_time_utc: string;
  track: string;
  channel: string;
  message_count: number;
  hash: string;
  card_json: string;
}

interface ParsedSqliteDatabase {
  cardsSorted: ParsedCardRow[];
  actorsIndex: Map<string, Set<string>>;
  tagsIndex: Map<string, Set<string>>;
  ftsTokensBySeq: Map<number, string[]>;
  meta: Map<string, string>;
}

const decoder = new TextDecoder();

/**
 * Strips combining diacritical marks so FTS5 `unicode61 remove_diacritics 2` matches identically.
 */
function normalizeFtsTokens(text: string): string[] {
  const folded = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return Array.from(new Set(folded.match(/[\p{L}\p{N}]+/gu) ?? []));
}

function readVarint(arr: Uint8Array, offset: number): [number, number] {
  let v = 0;
  for (let i = 0; i < 8; i++) {
    const b = arr[offset + i];
    v = v * 128 + (b & 0x7f);
    if ((b & 0x80) === 0) return [v, i + 1];
  }
  return [v * 256 + arr[offset + 8], 9];
}

function decodeSqliteRecord(payload: Uint8Array): unknown[] {
  const pdv = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
  let [headerSize, pos] = readVarint(payload, 0);
  const serialTypes: number[] = [];
  while (pos < headerSize) {
    const [st, len] = readVarint(payload, pos);
    serialTypes.push(st);
    pos += len;
  }
  let bodyPos = headerSize;
  const values: unknown[] = [];
  for (const st of serialTypes) {
    if (st === 0) {
      values.push(null);
    } else if (st === 1) {
      values.push(pdv.getInt8(bodyPos));
      bodyPos += 1;
    } else if (st === 2) {
      values.push(pdv.getInt16(bodyPos));
      bodyPos += 2;
    } else if (st === 3) {
      let v = (payload[bodyPos] << 16) | (payload[bodyPos + 1] << 8) | payload[bodyPos + 2];
      if (v & 0x800000) v |= 0xff000000;
      values.push(v);
      bodyPos += 3;
    } else if (st === 4) {
      values.push(pdv.getInt32(bodyPos));
      bodyPos += 4;
    } else if (st === 5) {
      const hi = pdv.getInt16(bodyPos);
      const lo = pdv.getUint32(bodyPos + 2);
      values.push(hi * 4294967296 + lo);
      bodyPos += 6;
    } else if (st === 6) {
      values.push(Number(pdv.getBigInt64(bodyPos)));
      bodyPos += 8;
    } else if (st === 7) {
      values.push(pdv.getFloat64(bodyPos));
      bodyPos += 8;
    } else if (st === 8) {
      values.push(0);
    } else if (st === 9) {
      values.push(1);
    } else if (st >= 12 && st % 2 === 0) {
      const len = (st - 12) / 2;
      values.push(payload.slice(bodyPos, bodyPos + len));
      bodyPos += len;
    } else if (st >= 13 && st % 2 === 1) {
      const len = (st - 13) / 2;
      values.push(decoder.decode(payload.subarray(bodyPos, bodyPos + len)));
      bodyPos += len;
    }
  }
  return values;
}

/**
 * Parses a raw SQLite3 binary database file (`theranos.db`) directly from an ArrayBuffer/Uint8Array,
 * reading B-tree table pages and overflow chains without native modules or dynamic WASM compilation.
 */
export function parseSqliteDatabaseBuffer(input: ArrayBuffer | Uint8Array): ParsedSqliteDatabase {
  const u8 =
    input instanceof Uint8Array
      ? input
      : new Uint8Array(input, 0, input.byteLength);
  const magic = decoder.decode(u8.subarray(0, 15));
  if (magic !== 'SQLite format 3') {
    throw new Error('Invalid SQLite3 file header');
  }

  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let pageSize = dv.getUint16(16);
  if (pageSize === 1) pageSize = 65536;
  const reserved = u8[20];
  const usableSize = pageSize - reserved;

  function readCellPayload(cellOffset: number, payloadSize: number, isIndexBTree: boolean): Uint8Array {
    const maxLocal = isIndexBTree
      ? (((usableSize - 12) * 64 / 255) | 0) - 23
      : usableSize - 35;
    const minLocal = (((usableSize - 12) * 32 / 255) | 0) - 23;
    let localSize = payloadSize;
    if (payloadSize > maxLocal) {
      const k = minLocal + ((payloadSize - minLocal) % (usableSize - 4));
      localSize = k <= maxLocal ? k : minLocal;
    }
    if (localSize === payloadSize) {
      return u8.subarray(cellOffset, cellOffset + payloadSize);
    }
    const out = new Uint8Array(payloadSize);
    out.set(u8.subarray(cellOffset, cellOffset + localSize), 0);
    let written = localSize;
    let overflowPage = dv.getUint32(cellOffset + localSize);
    while (overflowPage !== 0 && written < payloadSize) {
      const pOff = (overflowPage - 1) * pageSize;
      const nextOverflow = dv.getUint32(pOff);
      const chunk = Math.min(usableSize - 4, payloadSize - written);
      out.set(u8.subarray(pOff + 4, pOff + 4 + chunk), written);
      written += chunk;
      overflowPage = nextOverflow;
    }
    return out;
  }

  function scanBTree(pageNum: number, out: Array<{ rowid: number; values: unknown[] }>) {
    if (!pageNum || pageNum < 1) return;
    const pageStart = (pageNum - 1) * pageSize;
    if (pageStart >= u8.byteLength) return;
    const hdrOffset = pageNum === 1 ? 100 : pageStart;
    const pageType = u8[hdrOffset];
    const cellCount = dv.getUint16(hdrOffset + 3);

    if (pageType === 0x05) {
      const ptrStart = hdrOffset + 12;
      for (let i = 0; i < cellCount; i++) {
        const cellPtr = pageStart + dv.getUint16(ptrStart + i * 2);
        scanBTree(dv.getUint32(cellPtr), out);
      }
      scanBTree(dv.getUint32(hdrOffset + 8), out);
    } else if (pageType === 0x0d) {
      const ptrStart = hdrOffset + 8;
      for (let i = 0; i < cellCount; i++) {
        const cellPtr = pageStart + dv.getUint16(ptrStart + i * 2);
        const [payloadSize, l1] = readVarint(u8, cellPtr);
        const [rowid, l2] = readVarint(u8, cellPtr + l1);
        const payload = readCellPayload(cellPtr + l1 + l2, payloadSize, false);
        out.push({ rowid, values: decodeSqliteRecord(payload) });
      }
    } else if (pageType === 0x02) {
      const ptrStart = hdrOffset + 12;
      for (let i = 0; i < cellCount; i++) {
        const cellPtr = pageStart + dv.getUint16(ptrStart + i * 2);
        scanBTree(dv.getUint32(cellPtr), out);
        const [payloadSize, l1] = readVarint(u8, cellPtr + 4);
        const payload = readCellPayload(cellPtr + 4 + l1, payloadSize, true);
        out.push({ rowid: 0, values: decodeSqliteRecord(payload) });
      }
      scanBTree(dv.getUint32(hdrOffset + 8), out);
    } else if (pageType === 0x0a) {
      const ptrStart = hdrOffset + 8;
      for (let i = 0; i < cellCount; i++) {
        const cellPtr = pageStart + dv.getUint16(ptrStart + i * 2);
        const [payloadSize, l1] = readVarint(u8, cellPtr);
        const payload = readCellPayload(cellPtr + l1, payloadSize, true);
        out.push({ rowid: 0, values: decodeSqliteRecord(payload) });
      }
    }
  }

  const schemaRows: Array<{ rowid: number; values: unknown[] }> = [];
  scanBTree(1, schemaRows);
  const tableRoots = new Map<string, number>();
  for (const r of schemaRows) {
    if (r.values[0] === 'table') {
      tableRoots.set(String(r.values[1]), Number(r.values[3]));
    }
  }

  const rawCards: Array<{ rowid: number; values: unknown[] }> = [];
  if (tableRoots.has('cards')) scanBTree(tableRoots.get('cards')!, rawCards);

  const cardsSorted: ParsedCardRow[] = rawCards
    .map((r) => ({
      seq: r.rowid,
      id: String(r.values[1] ?? ''),
      start_time_utc: String(r.values[2] ?? ''),
      end_time_utc: String(r.values[3] ?? ''),
      track: String(r.values[4] ?? ''),
      channel: String(r.values[5] ?? ''),
      message_count: Number(r.values[6] ?? 0),
      hash: String(r.values[7] ?? ''),
      card_json: String(r.values[8] ?? ''),
    }))
    .sort((a, b) =>
      a.start_time_utc < b.start_time_utc
        ? -1
        : a.start_time_utc > b.start_time_utc
        ? 1
        : a.id < b.id
        ? -1
        : a.id > b.id
        ? 1
        : 0
    );

  const actorsIndex = new Map<string, Set<string>>();
  if (tableRoots.has('card_actors')) {
    const rows: Array<{ rowid: number; values: unknown[] }> = [];
    scanBTree(tableRoots.get('card_actors')!, rows);
    for (const r of rows) {
      const actor = String(r.values[0] ?? '');
      const cardId = String(r.values[1] ?? '');
      let set = actorsIndex.get(actor);
      if (!set) {
        set = new Set();
        actorsIndex.set(actor, set);
      }
      set.add(cardId);
    }
  }

  const tagsIndex = new Map<string, Set<string>>();
  if (tableRoots.has('card_tags')) {
    const rows: Array<{ rowid: number; values: unknown[] }> = [];
    scanBTree(tableRoots.get('card_tags')!, rows);
    for (const r of rows) {
      const tag = String(r.values[0] ?? '');
      const cardId = String(r.values[1] ?? '');
      let set = tagsIndex.get(tag);
      if (!set) {
        set = new Set();
        tagsIndex.set(tag, set);
      }
      set.add(cardId);
    }
  }

  const ftsTokensBySeq = new Map<number, string[]>();
  if (tableRoots.has('cards_fts_content')) {
    const rows: Array<{ rowid: number; values: unknown[] }> = [];
    scanBTree(tableRoots.get('cards_fts_content')!, rows);
    for (const r of rows) {
      ftsTokensBySeq.set(r.rowid, normalizeFtsTokens(String(r.values[1] ?? '')));
    }
  }

  const meta = new Map<string, string>();
  if (tableRoots.has('meta')) {
    const rows: Array<{ rowid: number; values: unknown[] }> = [];
    scanBTree(tableRoots.get('meta')!, rows);
    for (const r of rows) {
      meta.set(String(r.values[0] ?? ''), String(r.values[1] ?? ''));
    }
  }

  return { cardsSorted, actorsIndex, tagsIndex, ftsTokensBySeq, meta };
}

function filterParsedCards(
  db: ParsedSqliteDatabase,
  sql: string,
  binds: unknown[]
): { rows: ParsedCardRow[]; nextBindIndex: number } {
  let bIdx = 0;
  let minTime: string | null = null;
  let maxTime: string | null = null;
  let track: string | null = null;
  let tagCardIds: Set<string> | null = null;
  let actorCardIds: Set<string> | null = null;
  let ftsTerms: string[] | null = null;
  let cursorTime: string | null = null;
  let cursorId: string | null = null;
  let alwaysFalse = false;

  const whereMatch = sql.match(/WHERE\s+(.+?)\s+(?:ORDER BY|GROUP BY)/i);
  if (whereMatch) {
    const clauses = whereMatch[1];
    if (clauses.includes('c.start_time_utc >= ? AND c.start_time_utc < ?')) {
      minTime = String(binds[bIdx++]);
      maxTime = String(binds[bIdx++]);
    }
    if (clauses.includes('c.track = ?')) {
      track = String(binds[bIdx++]);
    }
    if (clauses.includes('SELECT card_id FROM card_tags WHERE tag = ?')) {
      const tag = String(binds[bIdx++]);
      tagCardIds = db.tagsIndex.get(tag) ?? new Set();
    }
    const actorInMatch = clauses.match(
      /SELECT card_id FROM card_actors WHERE actor IN \(([^)]+)\)/
    );
    if (actorInMatch) {
      const count = actorInMatch[1].split(',').length;
      actorCardIds = new Set<string>();
      for (let i = 0; i < count; i++) {
        const actor = String(binds[bIdx++]);
        const set = db.actorsIndex.get(actor);
        if (set) for (const id of set) actorCardIds.add(id);
      }
    }
    if (clauses.includes('SELECT rowid FROM cards_fts WHERE cards_fts MATCH ?')) {
      const ftsExpr = String(binds[bIdx++]);
      ftsTerms = Array.from(ftsExpr.matchAll(/"([^"]+)"\*/g)).map((m) =>
        m[1].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      );
    }
    if (/\b0\b/.test(clauses) && !clauses.includes('cards_fts')) {
      alwaysFalse = true;
    }
    if (clauses.includes('(c.start_time_utc, c.id) > (?, ?)')) {
      cursorTime = String(binds[bIdx++]);
      cursorId = String(binds[bIdx++]);
    }
  }

  if (alwaysFalse) {
    return { rows: [], nextBindIndex: bIdx };
  }

  const rows: ParsedCardRow[] = [];
  for (const c of db.cardsSorted) {
    if (cursorTime !== null && cursorId !== null) {
      if (
        c.start_time_utc < cursorTime ||
        (c.start_time_utc === cursorTime && c.id <= cursorId)
      ) {
        continue;
      }
    }
    if (minTime !== null && maxTime !== null) {
      if (!(c.start_time_utc >= minTime && c.start_time_utc < maxTime)) continue;
    }
    if (track !== null && c.track !== track) continue;
    if (tagCardIds !== null && !tagCardIds.has(c.id)) continue;
    if (actorCardIds !== null && !actorCardIds.has(c.id)) continue;
    if (ftsTerms !== null) {
      const words = db.ftsTokensBySeq.get(c.seq) ?? [];
      if (!ftsTerms.every((t) => words.some((w) => w.startsWith(t)))) continue;
    }
    rows.push(c);
  }

  return { rows, nextBindIndex: bIdx };
}

/**
 * Wraps a SQLite3 binary buffer (`theranos.db`) in a Cloudflare D1-compatible `D1Like` interface.
 */
export function createSqliteBufferD1(buffer: ArrayBuffer | Uint8Array): D1Like {
  const parsed = parseSqliteDatabaseBuffer(buffer);

  const makeStmt = (sql: string, boundValues: unknown[] = []): D1StatementLike => ({
    bind: (...values: unknown[]) => makeStmt(sql, values),
    first: async <T = Record<string, unknown>>(): Promise<T | null> => {
      if (sql.includes('FROM meta')) {
        const val = parsed.meta.get('static');
        return val !== undefined ? ({ value: val } as unknown as T) : null;
      }
      const { results } = await makeStmt(sql, boundValues).all<T>();
      return results[0] ?? null;
    },
    all: async <T = Record<string, unknown>>(): Promise<{ results: T[] }> => {
      if (sql.includes('GROUP BY month')) {
        const { rows } = filterParsedCards(parsed, sql, boundValues);
        const byMonth = new Map<string, number>();
        for (const r of rows) {
          const month = r.start_time_utc.slice(0, 7);
          byMonth.set(month, (byMonth.get(month) ?? 0) + r.message_count);
        }
        const results = Array.from(byMonth.entries()).map(([month, n]) => ({ month, n })) as unknown as T[];
        return { results };
      }

      if (sql.includes('FROM cards c')) {
        const { rows, nextBindIndex } = filterParsedCards(parsed, sql, boundValues);
        const limit = Number(boundValues[nextBindIndex] ?? rows.length);
        const results = rows.slice(0, limit).map((r) => ({
          card_json: r.card_json,
          start_time_utc: r.start_time_utc,
          id: r.id,
        })) as unknown as T[];
        return { results };
      }

      throw new Error(`Unsupported query in SqliteBlobD1: ${sql}`);
    },
  });

  return {
    prepare: (sql: string) => makeStmt(sql),
  };
}

let cachedRemoteD1: { url: string; expiresAt: number; promise: Promise<D1Like> } | null = null;
const ISOLATE_CACHE_TTL_MS = 5 * 60 * 1000;

/**
 * Fetches `db/theranos.db` from Cloudflare R2 blob storage, parses its SQLite3 B-tree tables,
 * and caches the `D1Like` instance in the Edge Worker isolate.
 */
export function getRemoteBlobD1(
  blobBaseUrl: string = DEFAULT_BLOB_BASE_URL,
  blobKey: string = DEFAULT_DB_BLOB_KEY
): Promise<D1Like> {
  const url = `${blobBaseUrl.replace(/\/+$/, '')}/${blobKey.replace(/^\/+/, '')}`;
  const now = Date.now();
  if (cachedRemoteD1 && cachedRemoteD1.url === url && cachedRemoteD1.expiresAt > now) {
    return cachedRemoteD1.promise;
  }

  const promise = (async () => {
    const res = await fetch(url, {
      cf: { cacheTtl: 300, cacheEverything: true },
    } as RequestInit);
    if (!res.ok) {
      throw new Error(`Failed to fetch SQLite database from R2 (${url}): HTTP ${res.status}`);
    }
    const buf = await res.arrayBuffer();
    return createSqliteBufferD1(buf);
  })().catch((err) => {
    if (cachedRemoteD1?.url === url) cachedRemoteD1 = null;
    throw err;
  });

  cachedRemoteD1 = { url, expiresAt: now + ISOLATE_CACHE_TTL_MS, promise };
  return promise;
}
