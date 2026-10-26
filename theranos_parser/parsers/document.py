"""Parser for regulatory audit notices, official memos, and news articles."""

from __future__ import annotations

import re
from typing import List, Dict, Any, Optional
from theranos_parser.parsers.base import BaseParser
from theranos_parser.models import (
    TrialEvidenceItem,
    ChannelType,
    Actors,
    Provenance,
)
from theranos_parser.time_utils import parse_and_normalize_timestamp
from theranos_parser.classifier import (
    normalize_actor_name,
    normalize_recipient_list,
    classify_track,
    extract_key_quote,
    generate_title,
    extract_tags,
)


class DocumentParser(BaseParser):
    """
    Parses formal regulatory notices (FDA 483, CMS inspection findings),
    trial contracts/agreements, and news publications (e.g., WSJ articles).
    """

    DATE_PATTERNS = [
        re.compile(r"\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},?\s+\d{4}\b", re.IGNORECASE),
        re.compile(r"\b(\d{1,2}/\d{1,2}/\d{4})\b"),
        re.compile(r"\b(Date:\s*([^\n\r]+))", re.IGNORECASE),
    ]

    WSJ_PATTERN = re.compile(r"(wall\s+street\s+journal|wsj\.com|carreyrou)", re.IGNORECASE)
    REGULATORY_AGENCY_PATTERN = re.compile(r"(food\s+and\s+drug\s+administration|fda|centers\s+for\s+medicare|cms|clia|department\s+of\s+health)", re.IGNORECASE)

    def can_parse(self, text: str, tables: List[List[List[str | None]]]) -> bool:
        """Determines if the document is an article, regulatory audit, or formal notice."""
        if not text:
            return False
        lower = text.lower()
        if self.WSJ_PATTERN.search(lower):
            return True
        if self.REGULATORY_AGENCY_PATTERN.search(lower) and ("inspection" in lower or "notice" in lower or "deficiency" in lower):
            return True
        if "agreement" in lower or "contract" in lower or "amendment" in lower:
            return True
        return False

    def parse(
        self,
        text: str,
        tables: List[List[List[str | None]]],
        provenance_info: Dict[str, Any],
    ) -> List[TrialEvidenceItem]:
        items: List[TrialEvidenceItem] = []
        if not text:
            return items

        exhibit = provenance_info.get("exhibit", "Trial Exh. Unknown")
        page = provenance_info.get("page", 1)

        # Detect date
        raw_date = self._find_date(text)
        if not raw_date:
            return items

        try:
            timestamp_utc, display_time, _ = parse_and_normalize_timestamp(raw_date)
        except Exception:
            return items

        # Determine channel & author
        is_news = bool(self.WSJ_PATTERN.search(text))
        is_regulatory = bool(self.REGULATORY_AGENCY_PATTERN.search(text))

        if is_news:
            channel = ChannelType.NEWS
            author = "John Carreyrou / The Wall Street Journal"
            recipient = "Public"
        elif is_regulatory:
            channel = ChannelType.DOCUMENT
            author = self._detect_agency(text)
            recipient = "Theranos, Inc."
        else:
            channel = ChannelType.DOCUMENT
            author = "Theranos, Inc."
            recipient = "Walgreens / Safeway"

        norm_from = normalize_actor_name(author)
        norm_to = normalize_recipient_list(recipient)
        track = classify_track(text, channel)
        quote = extract_key_quote(text)
        title = generate_title(norm_from, norm_to, text, channel)
        tags = extract_tags(text)
        if channel.value not in tags:
            tags.append(channel.value)

        item = TrialEvidenceItem(
            timestamp_utc=timestamp_utc,
            display_time=display_time,
            channel=channel,
            track=track,
            actors=Actors(from_actor=norm_from, to=norm_to),
            title=title,
            quote=quote,
            provenance=Provenance(exhibit=exhibit, page=page),
            tags=tags,
        )
        items.append(item)
        return items

    def _find_date(self, text: str) -> Optional[str]:
        for pat in self.DATE_PATTERNS:
            match = pat.search(text)
            if match:
                # If matched group 2 (e.g. from Date:\s*...) use it, else group 0
                return match.group(2) if match.lastindex and match.lastindex >= 2 else match.group(0)
        return None

    def _detect_agency(self, text: str) -> str:
        lower = text.lower()
        if "centers for medicare" in lower or "cms" in lower:
            return "CMS"
        if "food and drug administration" in lower or "fda" in lower:
            return "FDA"
        return "Regulatory Agency"
