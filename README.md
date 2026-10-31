<img src="assets/icon.svg" width="64" height="64" alt="">

# theranos

Created in [T3 Code](https://t3.codes).

## Timeline Database & Multi-Provider AI Pipeline (PostgreSQL + R2 Exhibits)

The project extracts trial exhibits via a multi-provider AI pipeline (`theranos_parser/ai_extractor.py`) and stores all timeline records canonically in a normalized **PostgreSQL** schema (schema in `ui/db/schema.postgres.sql`), while using **Cloudflare R2** (`theranos-exhibits`) for exhibit asset files (`.pdf`, `.xlsx`, `.wav`, `.png`):

1. **Multi-Provider AI Extraction (`theranos_parser/ai_extractor.py`)**:
   - Native PDF multimodal extraction via the Google Gemini model family (`gemini-3.5-flash-lite` -> `gemini-3.5-flash` -> `gemini-3.1-flash-lite` -> `gemini-3.8-flash` -> `gemini-3.7-flash` -> `gemini-3.6-flash` -> `gemini-3-flash-preview`) with automatic rotation on rate limits (`429`/`503`) and resumable Files API uploads for large PDFs.
   - Optional LlamaParse (`LLAMA_CLOUD_API_KEY`) for dense tabular reports and OpenAI/Groq/OpenRouter fallbacks.
   - Local SHA-256 content cache in `.ai_cache/`.
2. **Single-Tier `cards` Schema (`cards`, `card_actors`, `card_tags`, `meta`)**:
   - Lightweight timeline cards stored directly in `cards` with indexed `exhibit` and lowercase `search_text` columns (eliminating duplicate `raw_evidence` and `cards_fts` shadow tables).

The UI streams paginated cards from `/api/timeline` (`ui/functions/api/timeline.ts`) via TanStack Query `useInfiniteQuery` using keyset pagination (`cursor=<start_time_utc>|<id>`, `limit`, `search`, `year`, `startMonth/endMonth`, `track`, `tag`, `actor`) backed by PostgreSQL (Hyperdrive / Neon) and short-lived edge caching (`s-maxage=300`). Counts and densities are computed live from `cards` on every first-page request, so they always match the active filters.

### Featured records (front page)

First-time visitors land on a notable-records view instead of the raw chronological firehose. Rather than maintaining a hardcoded list of exhibits or quotes, the pipeline ranks the corpus directly from the data at ingest/sync time (`ui/src/utils/notability.ts`) and stores the result in `featured_cards` (`card_id`, `rank`, `score`, `reasons`).

Each card is scored from what the record itself says (internal admissions, instructions to conceal or alter results, regulator enforcement findings, claims at odds with data, press/whistleblower threats, governance control, and investor sums), amplified by conflict tags (`whistleblower`, `qc-failure`, `accuracy-issues`, `fingerstick-claims`, `jury_requested`), corpus-wide tag rarity (information content in bits), and principal/channel signals, while filtering out boilerplate and selecting at most one card per exhibit spread across months and tracks.

The API serves the ranking with `GET /api/timeline?featured=true` and attaches `{ rank, reasons }` to each card as `card.featured`. Searching, filtering or clicking "Browse all records" switches to the normal timeline. Re-extracting or re-syncing (`bun run db:sync`) automatically recomputes `featured_cards` with no static list to maintain.

### Glossary: record vs. card vs. exhibit

| Term | Code | What it is |
|---|---|---|
| **Record** | `RawEvidenceItem` | One extracted evidence item: one email, one text message, one page of a document. Every headline number (navbar total, scrubber bars, per-person counts, column badges) counts records. |
| **Card** | `TimelineCard` / `cards` row | What the timeline renders. Usually 1 record = 1 card, but iMessage records within 4h of each other are grouped into one session card (`message_count` records). |
| **Exhibit** | `provenance.exhibit` / `cards.exhibit` | The source trial document (e.g. `Trial Exh. 5387A`). One exhibit produces many records and therefore many cards. |

`records >= cards >= exhibits` always holds. The API returns all three (`totals`, `trackTotals`); the UI shows records and puts the cards / exhibits breakdown in the tooltip.

### Workflows

- **Check CAND Exhibit Sync Status**:
  ```bash
  uv run python ./scripts/cand_sync.py status
  ```
- **Ingest CAND Trial Exhibits (AI Extraction + R2 Upload + D1 Card Sync)**:
  ```bash
  uv run python ./scripts/cand_sync.py ingest --batch 1
  ```
- **Sync Cards to PostgreSQL**:
  ```bash
  cd ui && POSTGRES_URL="postgresql://..." bun run db:sync
  ```
- **Local Dev**:
  ```bash
  cd ui && bun run dev
  ```
