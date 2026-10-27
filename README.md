<img src="assets/icon.svg" width="64" height="64" alt="">

# theranos

Created in [T3 Code](https://t3.codes).

## Timeline Database & Edge API (Cloudflare D1 + R2 Exhibits)

The project stores all timeline records canonically in **Cloudflare D1** (`theranos-timeline`, schema in `ui/db/schema.sql`) and uses **Cloudflare R2** (`theranos-exhibits`) exclusively for exhibit asset files (`.pdf`, `.xlsx`, `.wav`, `.png`):

1. **`raw_evidence`**: Archival raw extracted exhibit records written directly to Cloudflare D1 by `scripts/cand_sync.py` (`theranos_parser/cand_pipeline.py`), deduplicated by SHA-256 signature.
2. **`cards` (+ `cards_fts`, `card_actors`, `card_tags`, `meta`)**: Pre-grouped lightweight timeline cards and FTS5 search indexes compiled from `raw_evidence` inside Cloudflare D1.

The UI streams paginated cards from `/api/timeline` (`ui/functions/api/timeline.ts`) via TanStack Query `useInfiniteQuery` using keyset pagination (`cursor=<start_time_utc>|<id>`, `limit`, `search`, `year`, `startMonth/endMonth`, `track`, `tag`, `actor`) backed by Cloudflare D1 (`env.DB` in Workers/Pages or the Cloudflare D1 HTTP API during local dev) and edge caching (`s-maxage=1d`).

### Workflows

- **Compile / Sync Cards in Cloudflare D1** (from `ui/` or via Python CLI):
  ```bash
  bun run db:sync              # reads raw_evidence from D1 and compiles cards/FTS5 in D1
  ./scripts/cand_sync.py db-sync
  ```
- **Import / Export JSON**:
  ```bash
  bun run db:export out.json   # exports raw_evidence from Cloudflare D1 to JSON
  bun run db:import in.json    # imports JSON into raw_evidence and compiles cards in D1
  ./scripts/cand_sync.py export-json out.json
  ./scripts/cand_sync.py import-json in.json
  ```
- **Local dev** (from `ui/`):
  ```bash
  bun run dev                  # queries Cloudflare D1 directly
  ```
- **Ingesting new CAND trial exhibits**:
  ```bash
  ./scripts/cand_sync.py ingest --batch 1
  # Compares exhibits against R2/D1, uploads exhibit files to R2, writes raw_evidence to D1,
  # and compiles grouped cards in D1.
  ```
