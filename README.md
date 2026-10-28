<img src="assets/icon.svg" width="64" height="64" alt="">

# theranos

Created in [T3 Code](https://t3.codes).

## Timeline Database & Multi-Provider AI Pipeline (Cloudflare D1 + R2 Exhibits)

The project extracts trial exhibits via a multi-provider AI pipeline (`theranos_parser/ai_extractor.py`) and stores all timeline records canonically in a single-tier **Cloudflare D1** schema (`theranos-timeline`, schema in `ui/db/schema.sql`), while using **Cloudflare R2** (`theranos-exhibits`) for exhibit asset files (`.pdf`, `.xlsx`, `.wav`, `.png`):

1. **Multi-Provider AI Extraction (`theranos_parser/ai_extractor.py`)**:
   - Native PDF multimodal extraction via the Google Gemini model family (`gemini-3.5-flash-lite` -> `gemini-3.5-flash` -> `gemini-3.1-flash-lite` -> `gemini-3.8-flash` -> `gemini-3.7-flash` -> `gemini-3.6-flash` -> `gemini-3-flash-preview`) with automatic rotation on rate limits (`429`/`503`) and resumable Files API uploads for large PDFs.
   - Optional LlamaParse (`LLAMA_CLOUD_API_KEY`) for dense tabular reports and OpenAI/Groq/OpenRouter fallbacks.
   - Local SHA-256 content cache in `.ai_cache/`.
2. **Single-Tier `cards` Schema (`cards`, `card_actors`, `card_tags`, `meta`)**:
   - Lightweight timeline cards stored directly in `cards` with indexed `exhibit` and lowercase `search_text` columns (eliminating duplicate `raw_evidence` and `cards_fts` shadow tables).

The UI streams paginated cards from `/api/timeline` (`ui/functions/api/timeline.ts`) via TanStack Query `useInfiniteQuery` using keyset pagination (`cursor=<start_time_utc>|<id>`, `limit`, `search`, `year`, `startMonth/endMonth`, `track`, `tag`, `actor`) backed by Cloudflare D1 and short-lived edge caching (`s-maxage=300`). Counts and densities are computed live from `cards` on every first-page request, so they always match the active filters.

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
- **Re-compile / Sync Cards in Cloudflare D1**:
  ```bash
  cd ui && bun run db:sync
  ```
- **Import / Export JSON**:
  ```bash
  cd ui && bun run db:export out.json
  cd ui && bun run db:import in.json
  ```
- **Local Dev**:
  ```bash
  cd ui && bun run dev
  ```
