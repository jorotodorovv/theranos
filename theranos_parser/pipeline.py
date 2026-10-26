"""Ingestion and normalization pipeline for Theranos trial evidence."""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import List, Dict, Any, Optional
import pdfplumber

from theranos_parser.models import TrialEvidenceItem
from theranos_parser.parsers import (
    BaseParser,
    CellebriteParser,
    EmailParser,
    DocumentParser,
)

EXHIBIT_REGEX = re.compile(
    r"(?:Trial\s+Exh\.?\s*([0-9]+[A-Za-z]?)|TX\s*([0-9]+[A-Za-z]?)|Exh\.?\s*([0-9]+[A-Za-z]?))",
    re.IGNORECASE,
)


class EvidencePipeline:
    """
    Coordinates extraction across PDF files and text inputs,
    delegates to registered parsers, and normalizes into a sorted chronological JSON array.
    """

    def __init__(self, parsers: Optional[List[BaseParser]] = None):
        if parsers is None:
            self.parsers: List[BaseParser] = [
                CellebriteParser(),
                EmailParser(),
                DocumentParser(),
            ]
        else:
            self.parsers = parsers

    def parse_pdf(
        self,
        pdf_path: str | Path,
        fallback_exhibit: Optional[str] = None,
    ) -> List[TrialEvidenceItem]:
        """Ingests a PDF file, extracting pages, tables, and text."""
        path = Path(pdf_path)
        if not path.exists():
            raise FileNotFoundError(f"PDF not found: {path}")

        exhibit_name = fallback_exhibit or self._infer_exhibit_from_filename(path.name)
        items: List[TrialEvidenceItem] = []

        with pdfplumber.open(path) as pdf:
            for page_idx, page in enumerate(pdf.pages, start=1):
                page_text = page.extract_text() or ""
                page_tables = page.extract_tables() or []

                # Try to detect exhibit stamp on page if not found in filename
                page_exhibit = self._infer_exhibit_from_text(page_text) or exhibit_name

                provenance = {
                    "exhibit": page_exhibit,
                    "page": page_idx,
                    "filename": path.name,
                }

                page_items = self._dispatch_parse(page_text, page_tables, provenance)
                items.extend(page_items)

        return items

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
    ) -> List[TrialEvidenceItem]:
        """Finds matching parser and extracts evidence items."""
        for parser in self.parsers:
            if parser.can_parse(text, tables):
                parsed = parser.parse(text, tables, provenance)
                if parsed:
                    return parsed

        # Fallback: if no parser explicitly declared match, try cellebrite then email
        for parser in self.parsers:
            parsed = parser.parse(text, tables, provenance)
            if parsed:
                return parsed

        return []

    def normalize_and_sort(
        self, items: List[TrialEvidenceItem]
    ) -> List[TrialEvidenceItem]:
        """Deduplicates and sorts items chronologically by timestamp_utc."""
        seen = set()
        unique_items: List[TrialEvidenceItem] = []

        for item in items:
            # Deduplicate by key attributes: timestamp, sender, quote or title
            key = (item.timestamp_utc, item.actors.from_actor, item.title, item.quote)
            if key not in seen:
                seen.add(key)
                unique_items.append(item)

        # Sort chronologically
        unique_items.sort(key=lambda x: x.timestamp_utc)
        return unique_items

    def to_json(
        self, items: List[TrialEvidenceItem], indent: int = 2
    ) -> str:
        """Serializes items to formatted JSON matching the required schema."""
        sorted_items = self.normalize_and_sort(items)
        data = [item.model_dump(by_alias=True) for item in sorted_items]
        return json.dumps(data, indent=indent, ensure_ascii=False)

    def _infer_exhibit_from_filename(self, filename: str) -> str:
        match = EXHIBIT_REGEX.search(filename)
        if match:
            num = match.group(1) or match.group(2) or match.group(3)
            return f"Trial Exh. {num}"
        # Fallback to base filename without extension
        return f"Trial Exh. {Path(filename).stem}"

    def _infer_exhibit_from_text(self, text: str) -> Optional[str]:
        match = EXHIBIT_REGEX.search(text)
        if match:
            num = match.group(1) or match.group(2) or match.group(3)
            return f"Trial Exh. {num}"
        return None
