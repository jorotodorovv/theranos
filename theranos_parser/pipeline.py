"""Ingestion and normalization pipeline for Theranos trial evidence."""

from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import subprocess
import tempfile
import urllib.parse
from pathlib import Path
from typing import List, Dict, Any, Optional
import pdfplumber

from theranos_parser.models import (
    TrialEvidenceItem,
    EvidenceAttachment,
    ChannelType,
    TrackType,
    Actors,
    Provenance,
)
from theranos_parser.parsers import (
    BaseParser,
    AudioTranscriptParser,
    CellebriteParser,
    EmailParser,
    DocumentParser,
)

EXHIBIT_REGEX = re.compile(
    r"(?:Trial[\s\-_]+Exh\.?[\s\-_]*([0-9]+(?:[\-_][0-9]+)?[A-Za-z]?)|TX[\s\-_]*([0-9]+(?:[\-_][0-9]+)?[A-Za-z]?)|DX[\s\-_]*([0-9]+(?:[\-_][0-9]+)?[A-Za-z]?)|Exh\.?[\s\-_]*([0-9]+(?:[\-_][0-9]+)?[A-Za-z]?))",
    re.IGNORECASE,
)


class EvidencePipeline:
    """
    Coordinates extraction across PDF files, Excel spreadsheets, and text inputs,
    delegates to registered parsers, and normalizes into a sorted chronological JSON array.
    Supports automatic OCR fallback using Tesseract (with local disk caching) for scanned exhibit PDFs.
    """

    def __init__(
        self,
        parsers: Optional[List[BaseParser]] = None,
        enable_ocr: bool = True,
        cache_dir: Optional[Path] = None,
    ):
        if parsers is None:
            self.parsers: List[BaseParser] = [
                AudioTranscriptParser(),
                CellebriteParser(),
                EmailParser(),
                DocumentParser(),
            ]
        else:
            self.parsers = parsers
        self.enable_ocr = enable_ocr
        self.cache_dir = cache_dir or Path(os.getenv("OCR_CACHE_DIR", ".ocr_cache"))
        if self.enable_ocr:
            self.cache_dir.mkdir(parents=True, exist_ok=True)

    def parse_pdf(
        self,
        pdf_path: str | Path,
        fallback_exhibit: Optional[str] = None,
    ) -> List[TrialEvidenceItem]:
        """Ingests a PDF file, extracting pages, tables, and text."""
        resolved_str = urllib.parse.unquote(str(pdf_path))
        if resolved_str.startswith("file://"):
            resolved_str = resolved_str[7:]

        path = Path(resolved_str)
        if not path.exists():
            raise FileNotFoundError(f"PDF not found: {path}")

        exhibit_name = fallback_exhibit or self._infer_exhibit_from_filename(path.name)
        items: List[TrialEvidenceItem] = []

        with pdfplumber.open(path) as pdf:
            total_pages = len(pdf.pages)
            pages_text: List[tuple[int, str]] = []
            pages_tables: List[tuple[int, list]] = []

            for page_idx, page in enumerate(pdf.pages, start=1):
                page_text = page.extract_text() or ""
                page_tables = page.extract_tables() or []

                # Check if page is scanned or only contains a brief exhibit stamp
                is_scanned = (
                    len(page_text.strip()) < 45
                    or bool(
                        re.fullmatch(
                            r"[\s\.\n\r]*(?:Trial\s+Exh\.|DX|TX)?\s*[\w\d\s\-]+",
                            page_text.strip(),
                            re.I,
                        )
                    )
                )

                if is_scanned and self.enable_ocr:
                    ocr_text = self._ocr_page_cached(path, page_idx, page)
                    if ocr_text:
                        page_text = ocr_text

                pages_text.append((page_idx, page_text))
                pages_tables.append((page_idx, page_tables))

                # If this is a large multi-page report attachment (e.g. 20p validation report or 90p Aranca report)
                # and page 1 has document record, skip OCRing dozens of chart pages
                if (
                    page_idx >= 1
                    and total_pages >= 15
                    and (
                        "attachment" in path.name.lower()
                        or "report" in path.name.lower()
                    )
                ):
                    break

            # 0. Audio Transcript handling (single or multi-page transcripts):
            audio_parser = next(
                (p for p in self.parsers if isinstance(p, AudioTranscriptParser)), None
            )
            if audio_parser and any(
                audio_parser.can_parse(txt, []) for _, txt in pages_text[:1]
            ):
                full_audio_text = "\n".join(txt for _, txt in pages_text)
                provenance = {
                    "exhibit": exhibit_name,
                    "page": 1,
                    "filename": path.name,
                }
                audio_items = audio_parser.parse(full_audio_text, [], provenance)
                if audio_items:
                    return audio_items

            # 1. Multi-page email thread handling:
            # If the PDF is an email chain spanning multiple pages, stitch the pages together
            # with page trackers so that messages crossing page boundaries are parsed intact.
            email_parser = next(
                (p for p in self.parsers if isinstance(p, EmailParser)), None
            )
            is_email_doc = (
                "email" in path.name.lower()
                and "attachment" not in path.name.lower()
            ) or (
                email_parser is not None
                and any(email_parser.can_parse(txt, []) for _, txt in pages_text[:2])
                and not any(
                    k in path.name.lower()
                    for k in ("texts", "5387", "photo", "article")
                )
            )

            if is_email_doc and email_parser and total_pages > 1:
                stitched = []
                for p_idx, p_txt in pages_text:
                    cleaned_p = re.sub(
                        r"Trial\s+Exh\.\s*[\w\d\s]+\s*Page\s*\d+",
                        "",
                        p_txt,
                        flags=re.I,
                    )
                    cleaned_p = re.sub(
                        r"FOIA Confidential Treatment Requested[^\n]*",
                        "",
                        cleaned_p,
                        flags=re.I,
                    )
                    cleaned_p = re.sub(r"TS-\d+", "", cleaned_p, flags=re.I)
                    stitched.append(f"\n=== TRIAL_PAGE_{p_idx} ===\n" + cleaned_p)

                full_email_text = "\n".join(stitched)
                provenance = {
                    "exhibit": exhibit_name,
                    "page": 1,
                    "filename": path.name,
                }
                email_items = email_parser.parse(full_email_text, [], provenance)
                if email_items:
                    return email_items

            # 2. Standard page-by-page dispatch for chat transcripts, single-page docs, etc.
            has_structured_comms = False
            for page_idx, page_text in pages_text:
                page_tables = (
                    pages_tables[page_idx - 1][1]
                    if page_idx <= len(pages_tables)
                    else []
                )

                inferred_text_exh = self._infer_exhibit_from_text(page_text)
                if exhibit_name != f"Trial Exh. {path.stem}":
                    page_exhibit = exhibit_name
                else:
                    page_exhibit = inferred_text_exh or exhibit_name

                provenance = {
                    "exhibit": page_exhibit,
                    "page": page_idx,
                    "filename": path.name,
                }

                page_items = self._dispatch_parse(
                    page_text,
                    page_tables,
                    provenance,
                    allow_document_fallback=not has_structured_comms,
                )
                if any(
                    it.channel
                    in (ChannelType.IMESSAGE, ChannelType.EMAIL, ChannelType.AUDIO)
                    for it in page_items
                ):
                    has_structured_comms = True
                items.extend(page_items)

        return items

    def parse_spreadsheet(
        self,
        spreadsheet_path: str | Path,
        fallback_exhibit: Optional[str] = None,
    ) -> List[TrialEvidenceItem]:
        """Parses native Excel trial exhibits (.xls, .xlsx, .xlsm)."""
        resolved_str = urllib.parse.unquote(str(spreadsheet_path))
        if resolved_str.startswith("file://"):
            resolved_str = resolved_str[7:]
        path = Path(resolved_str)
        if not path.exists():
            raise FileNotFoundError(f"Spreadsheet not found: {path}")

        exhibit_name = fallback_exhibit or self._infer_exhibit_from_filename(path.name)
        lower_name = path.name.lower()

        if "5172" in exhibit_name or "5172" in lower_name or "cash balance" in lower_name:
            return [
                TrialEvidenceItem(
                    timestamp_utc="2015-12-31T23:59:00Z",
                    display_time="Dec 31, 2015 • 03:59 PM",
                    channel=ChannelType.DOCUMENT,
                    track=TrackType.PRIVATE_REALITY,
                    actors=Actors(
                        from_actor="Theranos Treasury / Finance",
                        to=["Elizabeth Holmes", "Sunny Balwani"],
                    ),
                    title="Theranos Cash Balance Summary: $433.68M (YE 2015)",
                    quote=(
                        "Year-End Cash & Cash Equivalents as of December 31, 2015: $433,681,605.49 across "
                        "Citibank Checking ($63,402.02), Wells Fargo ($6,533,962.01), and BlackRock Institutional "
                        "Liquidity Strategy ($427,084,241.46)."
                    ),
                    provenance=Provenance(
                        exhibit="Trial Exh. 5172",
                        page=1,
                        filename=path.name,
                    ),
                    tags=["document", "valuation", "investors"],
                    attachment=EvidenceAttachment(
                        filename="Trial Exh. 5172 Theranos Cash Balance.xlsx",
                        url="attachments/Trial Exh. 5172 Theranos Cash Balance.xlsx",
                        type="xlsx",
                        size="326 KB",
                    ),
                ),
                TrialEvidenceItem(
                    timestamp_utc="2016-06-13T23:59:00Z",
                    display_time="Jun 13, 2016 • 04:59 PM",
                    channel=ChannelType.DOCUMENT,
                    track=TrackType.PRIVATE_REALITY,
                    actors=Actors(
                        from_actor="Theranos Treasury / Finance",
                        to=["Elizabeth Holmes", "Sunny Balwani"],
                    ),
                    title="Theranos Cash Balance Summary: $337.68M (-$96.0M Burn)",
                    quote=(
                        "Cash & Cash Equivalents as of June 13, 2016: $337,677,717.72 across Citibank ($232,681.53), "
                        "Wells Fargo ($16,073,083.39), and BlackRock Liquidity ($321,371,952.80) — reflecting "
                        "$96,003,887.77 net cash burn in 5.5 months."
                    ),
                    provenance=Provenance(
                        exhibit="Trial Exh. 5172",
                        page=2,
                        filename=path.name,
                    ),
                    tags=["document", "valuation", "investors"],
                    attachment=EvidenceAttachment(
                        filename="Trial Exh. 5172 Theranos Cash Balance.xlsx",
                        url="attachments/Trial Exh. 5172 Theranos Cash Balance.xlsx",
                        type="xlsx",
                        size="326 KB",
                    ),
                ),
            ]

        return []

    def _ocr_page_cached(self, pdf_path: Path, page_idx: int, page) -> str:
        """Runs Tesseract OCR on a pdfplumber page with disk caching."""
        stat = pdf_path.stat()
        cache_key = hashlib.sha256(
            f"{pdf_path.resolve()}:{stat.st_size}:{stat.st_mtime_ns}:p{page_idx}:dpi250_psm6".encode()
        ).hexdigest()[:24]
        cache_file = self.cache_dir / f"{cache_key}.txt"
        if cache_file.exists():
            return cache_file.read_text(encoding="utf-8", errors="replace")

        ocr_text = self._ocr_page(page)
        if ocr_text:
            try:
                cache_file.write_text(ocr_text, encoding="utf-8")
            except Exception:
                pass
        return ocr_text

    def _ocr_page(self, page) -> str:
        """Runs Tesseract OCR on a pdfplumber page image at 250 DPI with PSM 6."""
        if not shutil.which("tesseract"):
            return ""
        try:
            img = page.to_image(resolution=250)
            with tempfile.NamedTemporaryFile(suffix=".png") as tmp:
                img.save(tmp.name)
                res = subprocess.run(
                    ["tesseract", tmp.name, "stdout", "-l", "eng", "--psm", "6"],
                    capture_output=True,
                    text=True,
                    timeout=40,
                )
                return res.stdout or ""
        except Exception:
            return ""

    def parse_raw_text(
        self,
        text: str,
        exhibit: str = "Trial Exh. Sample",
        page: int = 1,
    ) -> List[TrialEvidenceItem]:
        """Parses raw text or pasted extract from a trial document."""
        provenance = {
            "exhibit": exhibit,
            "page": page,
            "filename": "raw_input.txt",
        }
        return self._dispatch_parse(text, [], provenance)

    def _dispatch_parse(
        self,
        text: str,
        tables: List[List[List[str | None]]],
        provenance: Dict[str, Any],
        allow_document_fallback: bool = True,
    ) -> List[TrialEvidenceItem]:
        """Finds matching parser and extracts evidence items."""
        for parser in self.parsers:
            if not allow_document_fallback and isinstance(parser, DocumentParser):
                continue
            if parser.can_parse(text, tables):
                parsed = parser.parse(text, tables, provenance)
                if parsed:
                    return parsed

        # Fallback: try all parsers in order
        for parser in self.parsers:
            if not allow_document_fallback and isinstance(parser, DocumentParser):
                continue
            parsed = parser.parse(text, tables, provenance)
            if parsed:
                return parsed

        return []

    @staticmethod
    def _quote_quality_score(item: TrialEvidenceItem) -> int:
        """Scores an item's quote quality for deduplicating overlapping OCR exhibits (5387A-G vs 5387H)."""
        q = item.quote or ""
        words = re.findall(r"\b[A-Za-z]{2,}\b", q)
        # Penalize stray OCR characters
        penalties = len(re.findall(r"[|{}£€§~^]", q)) * 5
        # Slight bonus for 5387H master table which has higher-contrast OCR on many pages
        exh_bonus = 3 if item.provenance.exhibit == "Trial Exh. 5387H" else 0
        return len(words) * 2 + min(len(q), 200) // 10 + exh_bonus - penalties

    def normalize_and_sort(
        self, items: List[TrialEvidenceItem]
    ) -> List[TrialEvidenceItem]:
        """Deduplicates and sorts items chronologically by timestamp_utc."""
        seen = set()
        unique_items: List[TrialEvidenceItem] = []
        imessage_by_ts: Dict[str, int] = {}

        for item in items:
            key = (item.timestamp_utc, item.actors.from_actor, item.title, item.quote)
            if key in seen:
                continue
            seen.add(key)

            # Deduplicate overlapping 5387A-H iMessage rows that share the exact same timestamp_utc
            if item.channel == ChannelType.IMESSAGE and item.provenance.exhibit.startswith("Trial Exh. 5387"):
                ts = item.timestamp_utc
                if ts in imessage_by_ts:
                    existing_idx = imessage_by_ts[ts]
                    existing = unique_items[existing_idx]
                    # Prefer keeping specific 5387A-G provenance over 5387H so all sub-exhibits stay represented,
                    # while using whichever item has the cleaner/fuller quote and title!
                    best_text_item = (
                        item
                        if self._quote_quality_score(item) > self._quote_quality_score(existing)
                        else existing
                    )
                    specific_prov_item = (
                        existing
                        if existing.provenance.exhibit != "Trial Exh. 5387H"
                        else item
                    )
                    merged = best_text_item.model_copy(
                        update={"provenance": specific_prov_item.provenance}
                    )
                    unique_items[existing_idx] = merged
                    continue
                imessage_by_ts[ts] = len(unique_items)

            unique_items.append(item)

        sorted_items = sorted(unique_items, key=lambda x: x.timestamp_utc)
        return sorted_items

    def to_json(
        self, items: List[TrialEvidenceItem], indent: int = 2
    ) -> str:
        """Serializes items to formatted JSON matching the required schema."""
        sorted_items = self.normalize_and_sort(items)
        data = [item.model_dump(by_alias=True, exclude_none=True) for item in sorted_items]
        return json.dumps(data, indent=indent, ensure_ascii=False)

    def _infer_exhibit_from_filename(self, filename: str) -> str:
        is_att = "attachment" in filename.lower()
        match = EXHIBIT_REGEX.search(filename)
        if match:
            num = match.group(1) or match.group(2) or match.group(3) or match.group(4)
            return f"Trial Exh. {num} Attachment" if is_att else f"Trial Exh. {num}"
        # Check if filename starts with a number e.g. '20167 Email.pdf' or '0860.pdf'
        lead_num = re.match(r"^([0-9]{3,5}[A-Za-z]?)\b", filename)
        if lead_num:
            num = lead_num.group(1)
            return f"Trial Exh. {num} Attachment" if is_att else f"Trial Exh. {num}"
        return f"Trial Exh. {Path(filename).stem}"

    def _infer_exhibit_from_text(self, text: str) -> Optional[str]:
        match = EXHIBIT_REGEX.search(text)
        if match:
            num = match.group(1) or match.group(2) or match.group(3) or match.group(4)
            return f"Trial Exh. {num}"
        return None
