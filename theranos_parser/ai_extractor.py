"""Multi-provider AI extraction engine for Theranos trial exhibits.

Replaces legacy Tesseract OCR and regex heuristics with multimodal LLM and
Document AI providers (Google Gemini model family with automatic model switching,
LlamaParse for dense tabular layouts, ExtendHQ, and OpenAI-compatible fallbacks).
"""

from __future__ import annotations

import base64
import hashlib
import json
import mimetypes
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Tuple

from theranos_parser.classifier import (
    classify_track,
    extract_tags,
    normalize_actor_name,
    normalize_recipient_list,
)
from theranos_parser.models import (
    Actors,
    ChannelType,
    EvidenceAttachment,
    Provenance,
    TrackType,
    TrialEvidenceItem,
)
from theranos_parser.time_utils import parse_and_normalize_timestamp

# Default Gemini model rotation chain (each model has its own independent RPM/RPD quota bucket)
DEFAULT_GEMINI_MODELS: List[str] = [
    "gemini-3.5-flash-lite",
    "gemini-3.5-flash",
    "gemini-3.1-flash-lite",
    "gemini-3.8-flash",
    "gemini-3.7-flash",
    "gemini-3.6-flash",
    "gemini-3-flash-preview",
]

EXTRACTION_SYSTEM_PROMPT = """You are an expert legal forensic analyst extracting structured chronological timeline records from admitted federal trial exhibits in USA v. Elizabeth Holmes & Ramesh "Sunny" Balwani (18-CR-258, Northern District of California).

Given a trial exhibit file (PDF document, scanned email thread, Cellebrite iMessage/SMS forensic report, laboratory validation report, investor presentation, regulatory inspection record, news article, or audio transcript), extract the substantive chronological evidence records as JSON.

RULES FOR EXTRACTION:
1. ACCURACY & ZERO OCR ARTIFACTS:
   - Read visual scans carefully. Never output garbled OCR text, Bates numbers, or page footer stamps inside quotes or titles.
   - Ignore trivial conversational filler ("Ok", "Thanks", "Call me", empty acknowledgments, confidentiality footers).

2. GRANULARITY BY EXHIBIT TYPE:
   - EMAIL THREADS (`channel`: "email"):
     Extract each substantive email message in the chain as a separate chronological item. Identify the exact sender (`from_actor`), recipients (`to_actors` including To and Cc), sent date/time (`timestamp`), 1-indexed `page` number where that message starts, Bates stamp (`bates`), a sharp 3-6 word `title`, and the single most revealing verbatim `quote` (1-2 sentences) from the body.
   - CELLEBRITE / IMESSAGE / TEXT LOGS (`channel`: "imessage"):
     Extract substantive text messages or cohesive exchanges. Map handles like "eah2003" to "Elizabeth Holmes" and "Sunny" to "Sunny Balwani". Preserve exact timestamps and verbatim quotes.
   - CORPORATE DOCUMENTS, REPORTS, PRESENTATIONS, LAB LOGS, REGULATORY FILINGS (`channel`: "document"):
     Extract the primary dated document event and any distinct dated sub-events (such as dated clinical validation milestones, board meeting resolutions, CMS/FDA inspection findings, or financial ledger dates).
   - NEWS ARTICLES (`channel`: "news") & AUDIO TRANSCRIPTS (`channel`: "audio"):
     Extract the publication or recording timestamp, speaker/author, audience, verbatim quote, and full transcript/topics if audio.

3. CANONICAL ACTORS:
   Use canonical full names whenever known:
   - "Elizabeth Holmes", "Sunny Balwani", "Tyler Shultz", "Erika Cheung", "Dr. Adam Rosendorff",
     "Daniel Young", "Channing Robertson", "George Shultz", "General James Mattis", "Gary Roughead",
     "Dick M Kovacevich", "Steve Burd", "David Boies", "John Carreyrou", "Christian Holmes",
     "Danise Yam", "Ian Gibbons", "Sukhdev Bainiwal", "Dr. Donald Tschirhart", "CMS / FDA Regulators",
     "Walgreens Executive Team", "Safeway Executive Team", "Theranos Board of Directors", "Theranos Investors".

4. TIMESTAMPS:
   - Provide `timestamp` in ISO-8601 UTC ("YYYY-MM-DDTHH:MM:SSZ") or clear local date/time string (e.g. "2014-11-15 14:30:00 PST").
   - If only a calendar date is known on a document (e.g., "September 2014" or "Oct 15, 2015"), use "12:00:00" Pacific time on that date.
   - Never invent dates outside 1995-2022. If a document is completely undated, infer the best contextual date from headers, footers, copyright years, or reply chains.

5. NARRATIVE TRACK (`track`):
   - "private_reality": Internal emails, text messages, internal lab failures, cash crunches, whistleblower warnings, executive directives.
   - "public_representation": Investor pitch decks, board presentations, press releases, partner demos (Walgreens/Safeway), financial projections, media interviews.
   - "regulatory": FDA, CMS, CLIA, CDPH inspections, Form 483s, warning letters, proficiency testing, lab regulatory filings.

6. TAGS:
   - Include 2-5 concise lowercase tags from domains like: `["edison", "validation", "walgreens", "safeway", "finances", "investors", "whistleblower", "fda", "cms", "clia", "board", "imessage", "email", "siemens", "proficiency-testing", "lab-operations", "media", "litigation"]`.
"""

GEMINI_RESPONSE_SCHEMA: Dict[str, Any] = {
    "type": "OBJECT",
    "properties": {
        "items": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {
                    "timestamp": {
                        "type": "STRING",
                        "description": "Date/time of the event or message, ideally ISO-8601 UTC (YYYY-MM-DDTHH:MM:SSZ) or Pacific time string",
                    },
                    "channel": {
                        "type": "STRING",
                        "enum": ["imessage", "email", "document", "news", "audio"],
                    },
                    "track": {
                        "type": "STRING",
                        "enum": ["private_reality", "public_representation", "regulatory"],
                    },
                    "from_actor": {
                        "type": "STRING",
                        "description": "Canonical name of the sender, author, or issuing entity",
                    },
                    "to_actors": {
                        "type": "ARRAY",
                        "items": {"type": "STRING"},
                        "description": "Canonical names of recipients or target audience",
                    },
                    "title": {
                        "type": "STRING",
                        "description": "Concise 3-6 word headline summarizing the record",
                    },
                    "quote": {
                        "type": "STRING",
                        "description": "Key verbatim quote or factual excerpt from the exhibit (1-3 sentences, clean of OCR artifacts)",
                    },
                    "page": {
                        "type": "INTEGER",
                        "description": "1-indexed page number in the PDF where this record appears",
                    },
                    "bates": {
                        "type": "STRING",
                        "description": "Bates stamp if visible on the page (e.g. TS-00926698), or empty string",
                    },
                    "tags": {
                        "type": "ARRAY",
                        "items": {"type": "STRING"},
                    },
                    "transcript": {
                        "type": "STRING",
                        "description": "Full transcript text if this is an audio transcript exhibit, else empty string",
                    },
                    "topics": {
                        "type": "ARRAY",
                        "items": {"type": "STRING"},
                        "description": "Key topics if audio transcript, else empty array",
                    },
                },
                "required": [
                    "timestamp",
                    "channel",
                    "track",
                    "from_actor",
                    "to_actors",
                    "title",
                    "quote",
                    "page",
                    "tags",
                ],
            },
        }
    },
    "required": ["items"],
}


class AllProvidersExhaustedError(RuntimeError):
    """Raised when all configured AI models and fallback providers are rate-limited or unavailable."""


@dataclass
class ModelQuotaState:
    """Tracks rate limits, cooldowns, and usage per model."""

    model_name: str
    provider: str
    rpm_limit: int = 14
    request_timestamps: List[float] = field(default_factory=list)
    cooldown_until: float = 0.0
    exhausted_for_day: bool = False
    total_requests: int = 0
    total_failures: int = 0

    def is_available(self, now: Optional[float] = None) -> bool:
        now = now if now is not None else time.time()
        if self.exhausted_for_day:
            return False
        return now >= self.cooldown_until

    def wait_seconds_for_rpm(self, now: Optional[float] = None) -> float:
        now = now if now is not None else time.time()
        if self.cooldown_until > now:
            return self.cooldown_until - now
        # Prune requests older than 60s
        self.request_timestamps = [t for t in self.request_timestamps if now - t < 60.0]
        if len(self.request_timestamps) < self.rpm_limit:
            return 0.0
        oldest = self.request_timestamps[0]
        return max(0.0, 60.2 - (now - oldest))

    def record_request(self, now: Optional[float] = None) -> None:
        now = now if now is not None else time.time()
        self.request_timestamps.append(now)
        self.total_requests += 1

    def mark_rate_limited(self, cooldown_seconds: float = 65.0, daily_exhausted: bool = False) -> None:
        self.total_failures += 1
        if daily_exhausted:
            self.exhausted_for_day = True
        else:
            self.cooldown_until = time.time() + cooldown_seconds


def _sample_pdf_bytes_if_long(pdf_bytes: bytes, max_pages: int = 20) -> bytes:
    """Limits large scanned PDFs (>20 pages) to first 16 and last 4 pages to prevent AI read timeouts."""
    try:
        import pypdfium2 as pdfium
        import io
        src = pdfium.PdfDocument(pdf_bytes)
        total = len(src)
        if total <= max_pages:
            return pdf_bytes
        dest = pdfium.PdfDocument.new()
        head = min(16, total)
        indices = list(range(head))
        if total > head:
            tail = min(4, total - head)
            indices.extend(range(total - tail, total))
        dest.import_pages(src, indices)
        buf = io.BytesIO()
        dest.save(buf)
        return buf.getvalue()
    except Exception:
        return pdf_bytes


class MultiProviderAIExtractor:
    """
    Coordinates PDF and document extraction across multiple AI models and platforms:
      1. Google Gemini multimodal model rotation (gemini-2.5-flash -> gemini-2.0-flash ->
         gemini-2.0-flash-lite -> gemini-1.5-flash -> gemini-1.5-flash-8b -> gemini-2.5-pro)
      2. LlamaParse (for dense multi-page tabular PDFs or fallback markdown conversion)
      3. OpenAI / Groq / Mistral / OpenRouter fallback
    Caches extracted records by file SHA-256 so repeated runs consume zero quota.
    """

    def __init__(
        self,
        gemini_api_keys: Optional[List[str]] = None,
        gemini_models: Optional[List[str]] = None,
        llama_cloud_api_key: Optional[str] = None,
        openai_api_key: Optional[str] = None,
        openai_base_url: Optional[str] = None,
        openai_model: Optional[str] = None,
        cache_dir: Optional[Path] = None,
        rpm_per_model: int = 13,
        status_callback: Optional[Callable[[str], None]] = None,
        http_handler: Optional[Callable[..., Dict[str, Any]]] = None,
    ):
        self.gemini_api_keys = self._resolve_gemini_keys(gemini_api_keys)
        self.gemini_models = gemini_models or self._resolve_gemini_models()
        self.llama_cloud_api_key = (
            llama_cloud_api_key
            if llama_cloud_api_key is not None
            else os.getenv("LLAMA_CLOUD_API_KEY", "").strip()
        )
        self.openai_api_key = (
            openai_api_key
            if openai_api_key is not None
            else (
                os.getenv("OPENAI_API_KEY", "").strip()
                or os.getenv("OPENROUTER_API_KEY", "").strip()
                or os.getenv("GROQ_API_KEY", "").strip()
            )
        )
        self.openai_base_url = (
            openai_base_url
            or os.getenv("OPENAI_BASE_URL")
            or (
                "https://openrouter.ai/api/v1"
                if os.getenv("OPENROUTER_API_KEY")
                else (
                    "https://api.groq.com/openai/v1"
                    if os.getenv("GROQ_API_KEY") and not os.getenv("OPENAI_API_KEY")
                    else "https://api.openai.com/v1"
                )
            )
        )
        self.openai_model = (
            openai_model
            or os.getenv("OPENAI_MODEL")
            or (
                "llama-3.3-70b-versatile"
                if "groq.com" in self.openai_base_url
                else "gpt-4o-mini"
            )
        )

        self.cache_dir = cache_dir or Path(os.getenv("AI_CACHE_DIR", ".ai_cache"))
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        self.rpm_per_model = rpm_per_model
        self.status_callback = status_callback
        self._http_handler = http_handler

        # Build model slot states across all keys x models
        self.model_slots: List[Tuple[str, ModelQuotaState]] = []
        for key_idx, api_key in enumerate(self.gemini_api_keys):
            for model in self.gemini_models:
                slot_label = f"{model}" if len(self.gemini_api_keys) == 1 else f"{model}#key{key_idx + 1}"
                self.model_slots.append(
                    (
                        api_key,
                        ModelQuotaState(
                            model_name=model,
                            provider=f"gemini:{slot_label}",
                            rpm_limit=self.rpm_per_model,
                        ),
                    )
                )

        self._active_slot_idx: int = 0
        self.llama_pages_used_today: int = 0
        self.llama_daily_page_budget: int = int(os.getenv("LLAMA_DAILY_PAGE_LIMIT", "950"))

    @staticmethod
    def _resolve_gemini_keys(explicit_keys: Optional[List[str]]) -> List[str]:
        if explicit_keys:
            return [k.strip() for k in explicit_keys if k and k.strip()]
        raw = (
            os.getenv("GEMINI_API_KEYS")
            or os.getenv("GEMINI_API_KEY")
            or os.getenv("GOOGLE_API_KEY")
            or ""
        )
        keys = [k.strip() for k in re.split(r"[,;\s]+", raw) if k.strip()]
        return keys

    @staticmethod
    def _resolve_gemini_models() -> List[str]:
        env_models = os.getenv("GEMINI_MODELS", "").strip()
        if env_models:
            return [m.strip() for m in env_models.split(",") if m.strip()]
        return list(DEFAULT_GEMINI_MODELS)

    def _log(self, msg: str) -> None:
        if self.status_callback:
            self.status_callback(msg)
        else:
            print(msg, file=sys.stderr)

    def is_configured(self) -> bool:
        return bool(self.gemini_api_keys or self.openai_api_key or self.llama_cloud_api_key)

    def get_usage_summary(self) -> Dict[str, Any]:
        return {
            "active_slot": (
                self.model_slots[self._active_slot_idx][1].provider
                if self.model_slots
                else ("openai" if self.openai_api_key else "unconfigured")
            ),
            "models": [
                {
                    "provider": state.provider,
                    "requests": state.total_requests,
                    "failures": state.total_failures,
                    "exhausted_for_day": state.exhausted_for_day,
                    "available": state.is_available(),
                }
                for _, state in self.model_slots
            ],
            "llama_pages_used": self.llama_pages_used_today,
        }

    # ------------------------------------------------------------------
    # Cache Management
    # ------------------------------------------------------------------

    def _cache_path_for_bytes(self, data: bytes, exhibit_name: str) -> Path:
        digest = hashlib.sha256(data).hexdigest()
        safe_exh = re.sub(r"[^A-Za-z0-9_\-]+", "_", exhibit_name).strip("_")
        return self.cache_dir / f"{safe_exh}_{digest[:16]}.json"

    def _load_cached_items(self, cache_path: Path) -> Optional[List[TrialEvidenceItem]]:
        if not cache_path.exists():
            return None
        try:
            raw_list = json.loads(cache_path.read_text(encoding="utf-8"))
            if not isinstance(raw_list, list):
                return None
            return [TrialEvidenceItem.model_validate(item) for item in raw_list]
        except Exception:
            return None

    def _save_cached_items(self, cache_path: Path, items: List[TrialEvidenceItem]) -> None:
        try:
            serialized = [json.loads(it.model_dump_json(by_alias=True, exclude_none=True)) for it in items]
            cache_path.write_text(
                json.dumps(serialized, indent=2, ensure_ascii=False),
                encoding="utf-8",
            )
        except Exception as e:
            self._log(f"Warning: Failed to write AI cache {cache_path}: {e}")

    # ------------------------------------------------------------------
    # Public Extraction Entrypoints
    # ------------------------------------------------------------------

    def extract_pdf(
        self,
        pdf_path: Path,
        exhibit_name: str,
        use_cache: bool = True,
    ) -> List[TrialEvidenceItem]:
        """Extracts structured TrialEvidenceItem records from a PDF exhibit."""
        pdf_bytes = pdf_path.read_bytes()
        cache_path = self._cache_path_for_bytes(pdf_bytes, exhibit_name)

        if use_cache:
            cached = self._load_cached_items(cache_path)
            if cached is not None:
                return cached

        if not self.is_configured():
            raise AllProvidersExhaustedError(
                "No AI extraction API keys configured. Set GEMINI_API_KEY (or LLAMA_CLOUD_API_KEY / OPENAI_API_KEY)."
            )

        raw_records: Optional[List[Dict[str, Any]]] = None

        # Strategy 1: If LlamaParse is configured and file looks like a complex table/report,
        # or if Gemini is not configured, parse layout with LlamaParse first.
        should_prefer_llamaparse = bool(
            self.llama_cloud_api_key
            and self.llama_pages_used_today < self.llama_daily_page_budget
            and any(
                kw in pdf_path.name.lower()
                for kw in ("financial", "balance", "validation", "report", "spreadsheet", "table", "aranca", "clia")
            )
        )

        if should_prefer_llamaparse:
            try:
                md_text = self._extract_markdown_with_llamaparse(pdf_path)
                if md_text and md_text.strip():
                    raw_records = self._extract_records_from_text(
                        md_text, exhibit_name=exhibit_name, filename=pdf_path.name
                    )
            except Exception as e:
                self._log(f"[AI Router] LlamaParse pre-extraction failed for {pdf_path.name}: {e}; falling back to multimodal PDF.")

        # Strategy 2: Direct Multimodal PDF Extraction via Gemini Model Rotation
        if raw_records is None and self.model_slots:
            try:
                sampled_pdf_bytes = _sample_pdf_bytes_if_long(pdf_bytes, max_pages=20)
                raw_records = self._extract_with_gemini_rotation(
                    content_bytes=sampled_pdf_bytes,
                    mime_type="application/pdf",
                    exhibit_name=exhibit_name,
                    filename=pdf_path.name,
                )
            except AllProvidersExhaustedError:
                if not (self.llama_cloud_api_key or self.openai_api_key):
                    raise

        # Strategy 3: Fallback to LlamaParse -> OpenAI/Gemini Text if direct PDF failed
        if raw_records is None and self.llama_cloud_api_key:
            md_text = self._extract_markdown_with_llamaparse(pdf_path)
            if md_text and md_text.strip():
                raw_records = self._extract_records_from_text(
                    md_text, exhibit_name=exhibit_name, filename=pdf_path.name
                )

        if raw_records is None:
            raise AllProvidersExhaustedError(
                f"Failed to extract {pdf_path.name} ({exhibit_name}) across all configured AI models."
            )

        items = self._normalize_raw_records(
            raw_records, exhibit_name=exhibit_name, filename=pdf_path.name
        )

        if use_cache and items:
            self._save_cached_items(cache_path, items)

        return items

    def extract_text(
        self,
        text: str,
        exhibit_name: str,
        filename: str = "raw_input.txt",
        page: int = 1,
        use_cache: bool = True,
    ) -> List[TrialEvidenceItem]:
        """Extracts structured TrialEvidenceItem records from raw text or Markdown."""
        if not text or not text.strip():
            return []

        text_bytes = text.encode("utf-8")
        cache_path = self._cache_path_for_bytes(text_bytes, exhibit_name)
        if use_cache:
            cached = self._load_cached_items(cache_path)
            if cached is not None:
                return cached

        if not self.is_configured():
            raise AllProvidersExhaustedError(
                "No AI extraction API keys configured. Set GEMINI_API_KEY (or OPENAI_API_KEY)."
            )

        raw_records = self._extract_records_from_text(
            text, exhibit_name=exhibit_name, filename=filename
        )
        items = self._normalize_raw_records(
            raw_records,
            exhibit_name=exhibit_name,
            filename=filename,
            default_page=page,
        )

        if use_cache and items:
            self._save_cached_items(cache_path, items)

        return items

    # ------------------------------------------------------------------
    # Gemini Multimodal & Text Rotation Engine
    # ------------------------------------------------------------------

    def _select_next_available_slot(self) -> Tuple[int, str, ModelQuotaState]:
        """Finds the next available Gemini model slot, rotating automatically if rate-limited."""
        if not self.model_slots:
            raise AllProvidersExhaustedError("No Gemini model slots configured.")

        num_slots = len(self.model_slots)
        now = time.time()

        # First pass: look for a model slot that is immediately ready (0s wait)
        for offset in range(num_slots):
            idx = (self._active_slot_idx + offset) % num_slots
            api_key, state = self.model_slots[idx]
            if state.is_available(now) and state.wait_seconds_for_rpm(now) == 0:
                if idx != self._active_slot_idx:
                    self._log(f"[AI Router] Switched active model to {state.provider}")
                self._active_slot_idx = idx
                return idx, api_key, state

        # Second pass: pick the non-exhausted slot with the shortest wait time
        best_idx = None
        best_wait = float("inf")
        for offset in range(num_slots):
            idx = (self._active_slot_idx + offset) % num_slots
            api_key, state = self.model_slots[idx]
            if state.exhausted_for_day:
                continue
            wait_s = state.wait_seconds_for_rpm(now)
            if wait_s < best_wait:
                best_wait = wait_s
                best_idx = idx

        if best_idx is None:
            raise AllProvidersExhaustedError(
                "All configured Gemini models have exhausted their daily quota."
            )

        if best_idx != self._active_slot_idx:
            self._log(
                f"[AI Router] Rotating to {self.model_slots[best_idx][1].provider} (wait {best_wait:.1f}s)"
            )
        self._active_slot_idx = best_idx
        if best_wait > 0:
            time.sleep(min(best_wait, 65.0))
        api_key, state = self.model_slots[best_idx]
        return best_idx, api_key, state

    def _extract_with_gemini_rotation(
        self,
        content_bytes: Optional[bytes],
        mime_type: str,
        exhibit_name: str,
        filename: str,
        text_prompt_body: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        """Attempts extraction across the Gemini model chain, switching models on 429/503/quota errors."""
        attempts = 0
        max_attempts = max(len(self.model_slots) * 2, 4)
        last_error: Optional[Exception] = None

        while attempts < max_attempts:
            attempts += 1
            slot_idx, api_key, state = self._select_next_available_slot()
            state.record_request()

            try:
                return self._call_gemini_generate_content(
                    api_key=api_key,
                    model=state.model_name,
                    content_bytes=content_bytes,
                    mime_type=mime_type,
                    exhibit_name=exhibit_name,
                    filename=filename,
                    text_prompt_body=text_prompt_body,
                )
            except urllib.error.HTTPError as http_err:
                err_body = ""
                try:
                    err_body = http_err.read().decode("utf-8", errors="ignore")
                except Exception:
                    pass
                status = http_err.code
                last_error = RuntimeError(f"Gemini HTTP {status} on {state.provider}: {err_body[:300]}")

                if status == 429:
                    is_daily = any(
                        tok in err_body.lower()
                        for tok in ("perday", "per_day", "daily", "quota exceeded for quota metric")
                    )
                    state.mark_rate_limited(cooldown_seconds=65.0, daily_exhausted=is_daily)
                    self._active_slot_idx = (slot_idx + 1) % len(self.model_slots)
                    next_model = self.model_slots[self._active_slot_idx][1].provider
                    self._log(
                        f"[AI Router] {state.provider} hit 429 limit ({'daily quota' if is_daily else 'RPM'}) -> switching to {next_model}"
                    )
                    continue
                elif status in (404, 400):
                    state.mark_rate_limited(daily_exhausted=True)
                    self._active_slot_idx = (slot_idx + 1) % len(self.model_slots)
                    self._log(
                        f"[AI Router] Model {state.provider} unavailable (HTTP {status}) -> switching to {self.model_slots[self._active_slot_idx][1].provider}"
                    )
                    continue
                elif status in (500, 502, 503, 504):
                    state.mark_rate_limited(cooldown_seconds=20.0)
                    self._active_slot_idx = (slot_idx + 1) % len(self.model_slots)
                    self._log(
                        f"[AI Router] Server error {status} on {state.provider} -> switching to {self.model_slots[self._active_slot_idx][1].provider}"
                    )
                    continue
                else:
                    raise last_error from http_err
            except Exception as e:
                last_error = e
                state.mark_rate_limited(cooldown_seconds=15.0)
                self._active_slot_idx = (slot_idx + 1) % len(self.model_slots)
                self._log(f"[AI Router] Error on {state.provider}: {e} -> rotating model")

        raise AllProvidersExhaustedError(
            f"All Gemini models failed after {attempts} attempts. Last error: {last_error}"
        )

    def _call_gemini_generate_content(
        self,
        api_key: str,
        model: str,
        content_bytes: Optional[bytes],
        mime_type: str,
        exhibit_name: str,
        filename: str,
        text_prompt_body: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        user_instruction = (
            f"Extract all chronological trial evidence records from this exhibit.\n"
            f"Exhibit ID: {exhibit_name}\n"
            f"Source Filename: {filename}\n"
        )
        parts: List[Dict[str, Any]] = []

        uploaded_file_uri: Optional[str] = None
        uploaded_file_name: Optional[str] = None

        try:
            if content_bytes is not None:
                # Use Gemini Files API for large PDFs (> 14 MB), inline_data for standard PDFs
                if len(content_bytes) > 14 * 1024 * 1024 and not self._http_handler:
                    uploaded_file_uri, uploaded_file_name = self._upload_to_gemini_files_api(
                        api_key=api_key,
                        content_bytes=content_bytes,
                        mime_type=mime_type,
                        display_name=filename,
                    )
                    parts.append(
                        {
                            "file_data": {
                                "mime_type": mime_type,
                                "file_uri": uploaded_file_uri,
                            }
                        }
                    )
                else:
                    b64_data = base64.b64encode(content_bytes).decode("ascii")
                    parts.append(
                        {
                            "inline_data": {
                                "mime_type": mime_type,
                                "data": b64_data,
                            }
                        }
                    )

            if text_prompt_body:
                user_instruction += f"\n--- BEGIN EXHIBIT CONTENT ---\n{text_prompt_body}\n--- END EXHIBIT CONTENT ---\n"

            parts.append({"text": user_instruction})

            payload = {
                "system_instruction": {
                    "parts": [{"text": EXTRACTION_SYSTEM_PROMPT}],
                },
                "contents": [
                    {
                        "role": "user",
                        "parts": parts,
                    }
                ],
                "generationConfig": {
                    "temperature": 0.0,
                    "responseMimeType": "application/json",
                    "responseSchema": GEMINI_RESPONSE_SCHEMA,
                },
            }

            if self._http_handler is not None:
                resp_data = self._http_handler(
                    provider="gemini",
                    model=model,
                    api_key=api_key,
                    payload=payload,
                    exhibit_name=exhibit_name,
                    filename=filename,
                )
            else:
                url = (
                    f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
                    f"?key={urllib.parse.quote(api_key)}"
                )
                req = urllib.request.Request(
                    url,
                    data=json.dumps(payload).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                    method="POST",
                )
                with urllib.request.urlopen(req, timeout=180) as resp:
                    resp_data = json.loads(resp.read().decode("utf-8"))

            return self._parse_gemini_response(resp_data)
        finally:
            if uploaded_file_name and not self._http_handler:
                self._delete_gemini_file(api_key, uploaded_file_name)

    def _upload_to_gemini_files_api(
        self,
        api_key: str,
        content_bytes: bytes,
        mime_type: str,
        display_name: str,
    ) -> Tuple[str, str]:
        """Uploads a large PDF via the Gemini resumable/multipart Files API."""
        init_url = (
            f"https://generativelanguage.googleapis.com/upload/v1beta/files"
            f"?key={urllib.parse.quote(api_key)}"
        )
        meta = json.dumps({"file": {"display_name": display_name}}).encode("utf-8")
        init_req = urllib.request.Request(
            init_url,
            data=meta,
            headers={
                "X-Goog-Upload-Protocol": "resumable",
                "X-Goog-Upload-Command": "start",
                "X-Goog-Upload-Header-Content-Length": str(len(content_bytes)),
                "X-Goog-Upload-Header-Content-Type": mime_type,
                "Content-Type": "application/json",
            },
            method="POST",
        )
        with urllib.request.urlopen(init_req, timeout=60) as resp:
            upload_url = resp.headers.get("X-Goog-Upload-URL") or resp.headers.get("x-goog-upload-url")
        if not upload_url:
            raise RuntimeError("Gemini Files API did not return X-Goog-Upload-URL")

        up_req = urllib.request.Request(
            upload_url,
            data=content_bytes,
            headers={
                "Content-Length": str(len(content_bytes)),
                "X-Goog-Upload-Offset": "0",
                "X-Goog-Upload-Command": "upload, finalize",
            },
            method="POST",
        )
        with urllib.request.urlopen(up_req, timeout=300) as resp:
            file_info = json.loads(resp.read().decode("utf-8")).get("file", {})

        file_uri = file_info.get("uri")
        file_name = file_info.get("name")
        state = file_info.get("state", "ACTIVE")

        # Poll briefly if file state is PROCESSING
        poll_count = 0
        while state == "PROCESSING" and poll_count < 15:
            time.sleep(2.0)
            poll_count += 1
            check_url = f"https://generativelanguage.googleapis.com/v1beta/{file_name}?key={urllib.parse.quote(api_key)}"
            with urllib.request.urlopen(check_url, timeout=30) as check_resp:
                check_data = json.loads(check_resp.read().decode("utf-8"))
                state = check_data.get("state", "ACTIVE")

        if not file_uri or not file_name:
            raise RuntimeError(f"Invalid Gemini Files API response: {file_info}")
        return file_uri, file_name

    def _delete_gemini_file(self, api_key: str, file_name: str) -> None:
        try:
            del_url = f"https://generativelanguage.googleapis.com/v1beta/{file_name}?key={urllib.parse.quote(api_key)}"
            req = urllib.request.Request(del_url, method="DELETE")
            with urllib.request.urlopen(req, timeout=15):
                pass
        except Exception:
            pass

    @staticmethod
    def _parse_gemini_response(resp_data: Dict[str, Any]) -> List[Dict[str, Any]]:
        candidates = resp_data.get("candidates") or []
        if not candidates:
            return []
        content = candidates[0].get("content") or {}
        parts = content.get("parts") or []
        for part in parts:
            text = part.get("text")
            if text:
                cleaned = text.strip()
                if cleaned.startswith("```"):
                    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
                    cleaned = re.sub(r"\s*```$", "", cleaned)
                parsed = json.loads(cleaned)
                if isinstance(parsed, dict) and isinstance(parsed.get("items"), list):
                    return parsed["items"]
                if isinstance(parsed, list):
                    return parsed
        return []

    # ------------------------------------------------------------------
    # LlamaParse + Text LLM Fallback Engine
    # ------------------------------------------------------------------

    def _extract_markdown_with_llamaparse(self, pdf_path: Path) -> str:
        """Uploads a PDF to LlamaParse REST API and returns clean Markdown."""
        if not self.llama_cloud_api_key:
            raise RuntimeError("LLAMA_CLOUD_API_KEY is not set.")

        if self._http_handler is not None:
            res = self._http_handler(
                provider="llamaparse",
                model="llamaparse",
                api_key=self.llama_cloud_api_key,
                payload={"file": str(pdf_path)},
                exhibit_name=pdf_path.stem,
                filename=pdf_path.name,
            )
            return res.get("markdown", "")

        boundary = f"----TheranosBoundary{uuid.uuid4().hex}"
        pdf_bytes = pdf_path.read_bytes()
        body = (
            f"--{boundary}\r\n"
            f'Content-Disposition: form-data; name="file"; filename="{pdf_path.name}"\r\n'
            f"Content-Type: application/pdf\r\n\r\n"
        ).encode("utf-8") + pdf_bytes + f"\r\n--{boundary}--\r\n".encode("utf-8")

        upload_req = urllib.request.Request(
            "https://api.cloud.llamaindex.ai/api/v1/parsing/upload",
            data=body,
            headers={
                "Authorization": f"Bearer {self.llama_cloud_api_key}",
                "Content-Type": f"multipart/form-data; boundary={boundary}",
                "Accept": "application/json",
            },
            method="POST",
        )
        with urllib.request.urlopen(upload_req, timeout=120) as resp:
            job_info = json.loads(resp.read().decode("utf-8"))

        job_id = job_info.get("id")
        if not job_id:
            raise RuntimeError(f"LlamaParse did not return a job ID: {job_info}")

        # Poll job completion
        status_url = f"https://api.cloud.llamaindex.ai/api/v1/parsing/job/{job_id}"
        for _ in range(90):
            time.sleep(2.0)
            st_req = urllib.request.Request(
                status_url,
                headers={
                    "Authorization": f"Bearer {self.llama_cloud_api_key}",
                    "Accept": "application/json",
                },
            )
            with urllib.request.urlopen(st_req, timeout=30) as resp:
                st_data = json.loads(resp.read().decode("utf-8"))
            status = st_data.get("status", "").upper()
            if status == "SUCCESS":
                break
            if status in ("ERROR", "FAILED", "CANCELLED"):
                raise RuntimeError(f"LlamaParse job {job_id} failed: {st_data}")
        else:
            raise TimeoutError(f"LlamaParse job {job_id} timed out.")

        md_url = f"https://api.cloud.llamaindex.ai/api/v1/parsing/job/{job_id}/result/markdown"
        md_req = urllib.request.Request(
            md_url,
            headers={
                "Authorization": f"Bearer {self.llama_cloud_api_key}",
                "Accept": "application/json",
            },
        )
        with urllib.request.urlopen(md_req, timeout=60) as resp:
            md_data = json.loads(resp.read().decode("utf-8"))

        markdown = md_data.get("markdown", "")
        approx_pages = max(1, markdown.count("\n---\n") + 1)
        self.llama_pages_used_today += approx_pages
        return markdown

    def _extract_records_from_text(
        self,
        text: str,
        exhibit_name: str,
        filename: str,
    ) -> List[Dict[str, Any]]:
        """Structures raw text or LlamaParse Markdown into records via Gemini or OpenAI-compatible LLM."""
        if self.model_slots:
            try:
                return self._extract_with_gemini_rotation(
                    content_bytes=None,
                    mime_type="text/plain",
                    exhibit_name=exhibit_name,
                    filename=filename,
                    text_prompt_body=text,
                )
            except AllProvidersExhaustedError:
                if not self.openai_api_key:
                    raise

        if self.openai_api_key:
            return self._call_openai_compatible(
                text=text, exhibit_name=exhibit_name, filename=filename
            )

        raise AllProvidersExhaustedError("No LLM available to structure text content.")

    def _call_openai_compatible(
        self,
        text: str,
        exhibit_name: str,
        filename: str,
    ) -> List[Dict[str, Any]]:
        user_msg = (
            f"Extract all chronological trial evidence records as JSON with top-level key 'items'.\n"
            f"Exhibit ID: {exhibit_name}\n"
            f"Filename: {filename}\n\n"
            f"--- BEGIN CONTENT ---\n{text[:120000]}\n--- END CONTENT ---"
        )
        payload = {
            "model": self.openai_model,
            "temperature": 0.0,
            "response_format": {"type": "json_object"},
            "messages": [
                {"role": "system", "content": EXTRACTION_SYSTEM_PROMPT},
                {"role": "user", "content": user_msg},
            ],
        }

        if self._http_handler is not None:
            resp_data = self._http_handler(
                provider="openai",
                model=self.openai_model,
                api_key=self.openai_api_key,
                payload=payload,
                exhibit_name=exhibit_name,
                filename=filename,
            )
        else:
            url = f"{self.openai_base_url.rstrip('/')}/chat/completions"
            req = urllib.request.Request(
                url,
                data=json.dumps(payload).encode("utf-8"),
                headers={
                    "Authorization": f"Bearer {self.openai_api_key}",
                    "Content-Type": "application/json",
                },
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=120) as resp:
                resp_data = json.loads(resp.read().decode("utf-8"))

        choices = resp_data.get("choices") or []
        if not choices:
            return []
        content = choices[0].get("message", {}).get("content", "{}")
        parsed = json.loads(content)
        if isinstance(parsed, dict) and isinstance(parsed.get("items"), list):
            return parsed["items"]
        if isinstance(parsed, list):
            return parsed
        return []

    # ------------------------------------------------------------------
    # Record Normalization -> TrialEvidenceItem
    # ------------------------------------------------------------------

    def _normalize_raw_records(
        self,
        raw_records: List[Dict[str, Any]],
        exhibit_name: str,
        filename: str,
        default_page: int = 1,
    ) -> List[TrialEvidenceItem]:
        items: List[TrialEvidenceItem] = []

        for raw in raw_records:
            if not isinstance(raw, dict):
                continue

            raw_ts = str(raw.get("timestamp") or raw.get("timestamp_utc") or "").strip()
            if not raw_ts:
                continue

            try:
                ts_utc, display_time, _ = parse_and_normalize_timestamp(raw_ts)
            except Exception:
                continue

            raw_channel = str(raw.get("channel") or "document").lower().strip()
            try:
                channel = ChannelType(raw_channel)
            except ValueError:
                channel = ChannelType.DOCUMENT

            from_actor = normalize_actor_name(str(raw.get("from_actor") or "Theranos, Inc."))
            raw_to = raw.get("to_actors") or []
            if isinstance(raw_to, str):
                to_actors = normalize_recipient_list(raw_to)
            elif isinstance(raw_to, list):
                to_actors = [normalize_actor_name(str(a)) for a in raw_to if str(a).strip()]
            else:
                to_actors = []

            quote = str(raw.get("quote") or "").strip() or None
            title = str(raw.get("title") or "").strip()
            if not title:
                title = f"{exhibit_name} Record"

            raw_track = str(raw.get("track") or "").lower().strip()
            try:
                track = TrackType(raw_track)
            except ValueError:
                track = classify_track(
                    text=f"{title} {quote or ''}",
                    channel=channel,
                    from_actor=from_actor,
                    to_actors=to_actors,
                )

            try:
                page_num = max(1, int(raw.get("page") or default_page))
            except (ValueError, TypeError):
                page_num = default_page

            bates = str(raw.get("bates") or "").strip() or None

            raw_tags = raw.get("tags") or []
            tags: List[str] = []
            if isinstance(raw_tags, list):
                tags = [re.sub(r"[^a-z0-9\-]+", "", str(t).lower()) for t in raw_tags if str(t).strip()]
            tags = [t for t in tags if t]
            if not tags:
                tags = extract_tags(f"{title} {quote or ''}", channel)

            transcript = str(raw.get("transcript") or "").strip() or None
            topics = [str(t).strip() for t in (raw.get("topics") or []) if str(t).strip()]

            item = TrialEvidenceItem(
                timestamp_utc=ts_utc,
                display_time=display_time,
                channel=channel,
                track=track,
                actors=Actors.model_validate({"from": from_actor, "to": to_actors}),
                title=title,
                quote=quote,
                provenance=Provenance(
                    exhibit=exhibit_name,
                    page=page_num,
                    filename=filename,
                    bates=bates,
                ),
                tags=sorted(set(tags)),
                transcript=transcript,
                topics=topics,
            )
            items.append(item)

        return items
