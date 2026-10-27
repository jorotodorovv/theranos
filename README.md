<img src="assets/icon.svg" width="64" height="64" alt="">

# theranos

Created in [T3 Code](https://t3.codes).

## Timeline Database & Edge API (SQLite + Cloudflare D1)

The project uses a two-tier SQLite architecture (`ui/db/theranos.db` locally, synced to **Cloudflare D1** in production via `ui/db/schema.sql`):

1. **`raw_evidence`**: Archival raw extracted exhibit records written directly by `scripts/cand_sync.py` (`theranos_parser/cand_pipeline.py`), deduplicated by SHA-256 signature.
2. **`cards` (+ `cards_fts`, `card_actors`, `card_tags`, `meta`)**: Pre-grouped lightweight timeline cards and FTS5 search indexes compiled from `raw_evidence`.

The UI streams paginated cards from `/api/timeline` (`ui/functions/api/timeline.ts`) via TanStack Query `useInfiniteQuery` using keyset pagination (`cursor=<start_time_utc>|<id>`, `limit`, `search`, `year`, `startMonth/endMonth`, `track`, `tag`, `actor`). Edge responses are cached at the Cloudflare colo (`s-maxage=1d`), and D1 syncs only write cards whose SHA-1 content hash changed.

### Workflows

- **Local dev** (from `ui/`):
  ```bash
  bun run dev                  # queries ui/db/theranos.db directly
  ```
- **Ingesting new CAND trial exhibits**:
  ```bash
  ./scripts/cand_sync.py ingest --batch 1
  # Parses PDFs/spreadsheets into raw_evidence in ui/db/theranos.db,
  # compiles grouped cards, and syncs the delta to local D1.
  ```
- **Production Cloudflare D1 setup & sync** (from `ui/`):
  ```bash
  bunx wrangler d1 create theranos-timeline   # bind DB to Pages project or add database_id to wrangler.toml
  bun run db:sync:remote                      # push compiled card deltas to production D1
  ```
