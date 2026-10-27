<img src="assets/icon.svg" width="64" height="64" alt="">

# theranos

Created in [T3 Code](https://t3.codes).

## Timeline Database & Edge API (SQLite on R2 + Cloudflare D1)

The project uses a two-tier SQLite architecture (`ui/db/theranos.db` locally, stored canonically in **Cloudflare R2** at `db/theranos.db` and optionally synced to **Cloudflare D1** via `ui/db/schema.sql`):

1. **`raw_evidence`**: Archival raw extracted exhibit records written directly by `scripts/cand_sync.py` (`theranos_parser/cand_pipeline.py`), deduplicated by SHA-256 signature.
2. **`cards` (+ `cards_fts`, `card_actors`, `card_tags`, `meta`)**: Pre-grouped lightweight timeline cards and FTS5 search indexes compiled from `raw_evidence`.

The UI streams paginated cards from `/api/timeline` (`ui/functions/api/timeline.ts`) via TanStack Query `useInfiniteQuery` using keyset pagination (`cursor=<start_time_utc>|<id>`, `limit`, `search`, `year`, `startMonth/endMonth`, `track`, `tag`, `actor`). When `env.DB` (Cloudflare D1) is not bound, the Edge Function reads `db/theranos.db` directly from R2 via a `D1Like` SQLite B-tree driver (`ui/src/server/sqliteBlobDb.ts`) and caches both the parsed database in the Worker isolate and responses at the Cloudflare colo (`s-maxage=1d`).

### Workflows

- **Pull / Push SQLite DB with R2** (from `ui/` or via Python CLI):
  ```bash
  bun run db:pull              # downloads db/theranos.db from R2 into ui/db/theranos.db
  bun run db:push              # compiles cards in ui/db/theranos.db and uploads to R2
  ./scripts/cand_sync.py db-pull
  ./scripts/cand_sync.py db-push
  ```
- **Import / Export JSON**:
  ```bash
  bun run db:export out.json   # exports raw_evidence from SQLite to JSON
  bun run db:import in.json    # imports JSON into raw_evidence and compiles cards
  ./scripts/cand_sync.py export-json out.json
  ./scripts/cand_sync.py import-json in.json
  ```
- **Local dev** (from `ui/`):
  ```bash
  bun run dev                  # queries ui/db/theranos.db (auto-pulls from R2 if missing)
  ```
- **Ingesting new CAND trial exhibits**:
  ```bash
  ./scripts/cand_sync.py ingest --batch 1
  # Pulls db/theranos.db from R2 if missing, parses PDFs/spreadsheets into raw_evidence,
  # compiles grouped cards, and uploads the updated theranos.db back to R2.
  ```
