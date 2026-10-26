"""Parser for regulatory audit notices, official memos, validation reports, photo exhibits, and news articles."""

from __future__ import annotations

import re
from typing import List, Dict, Any, Optional
from theranos_parser.parsers.base import BaseParser
from theranos_parser.models import (
    TrialEvidenceItem,
    EvidenceAttachment,
    ChannelType,
    TrackType,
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
    validation reports, 409A valuation reports, trial contracts/agreements,
    courtroom photographic exhibits, and news publications (e.g., WSJ articles).
    """

    DATE_PATTERNS = [
        re.compile(
            r"\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t)?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s*(\d{1,2})(?:st|nd|rd|th)?,?\s*(\d{4}(?:\s+\d{1,2}:\d{2}\s*(?:[ap]\.?m\.?)?(?:\s*[A-Z]{2,3})?)?)",
            re.IGNORECASE,
        ),
        re.compile(
            r"\b(\d{1,2})(?:st|nd|rd|th|t)?\s+(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t)?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?),?\s*(\d{4})\b",
            re.IGNORECASE,
        ),
        re.compile(r"\b(\d{1,2}/\d{1,2}/\d{4})\b"),
        re.compile(r"\bDate:\s*([^\n\r]+)", re.IGNORECASE),
    ]

    BYLINE_PATTERN = re.compile(
        r"^By\s+([A-Za-z\s\.\-]+?)(?:\s*\n|$)", re.IGNORECASE | re.MULTILINE
    )

    HEADLINE_PATTERNS = [
        re.compile(
            r"THE\s*WEEKEND\s+INTERVIEW\s*\n+(?:[^A-Za-z\n]*\n+)?([A-Za-z][^\n]+(?:\n+[A-Za-z][^\n]+)?)",
            re.IGNORECASE,
        ),
        re.compile(
            r"(?:^|\n)(Theranos\s+Multiplexed\s+Assay\s+Panel\s+Validation\s+Report)",
            re.IGNORECASE,
        ),
        re.compile(
            r"(?:^|\n)([A-Z][a-zA-Z\s,:'\"\-\u2013\u2014]{10,80})\s*\n+A\s+Stanford\s+dropout",
            re.IGNORECASE,
        ),
    ]

    WSJ_PATTERN = re.compile(
        r"(wall\s+street\s+journal|wsj\.com|carreyrou|joseph\s+rago)", re.IGNORECASE
    )
    REGULATORY_AGENCY_PATTERN = re.compile(
        r"(food\s+and\s+drug\s+administration|fda|centers\s+for\s+medicare|cms|clia|department\s+of\s+health)",
        re.IGNORECASE,
    )

    PHOTO_EXHIBITS: Dict[str, Dict[str, Any]] = {
        "5388": {
            "timestamp_utc": "2013-09-09T14:00:00Z",
            "display_time": "Sep 9, 2013, 7:00 AM",
            "from_actor": "DOJ Trial Exhibit",
            "to": ["U.S. District Court Jury"],
            "title": "Forensic Photo: Theranos Edison 3.0 Prototype",
            "quote": "Physical courtroom exhibit photograph showing the Theranos TSPU ('Edison' 3.0) desktop cartridge reader inside the Palo Alto laboratory (Bates US-REPORTS-0035936).",
            "bates": "US-REPORTS-0035936",
            "image": "assets/exhibits/exhibit_5388_edison.png",
            "tags": ["document", "edison", "fda"],
        },
        "5389": {
            "timestamp_utc": "2013-09-09T14:05:00Z",
            "display_time": "Sep 9, 2013, 7:05 AM",
            "from_actor": "DOJ Trial Exhibit",
            "to": ["U.S. District Court Jury"],
            "title": "Forensic Photo: Siemens ADVIA 1800 Commercial Analyzer",
            "quote": "Physical courtroom exhibit photograph showing the third-party Siemens ADVIA 1800 Chemistry System used in Theranos's hidden 'Normandy' clinical laboratory to run patient blood samples (Bates US-REPORTS-0035935).",
            "bates": "US-REPORTS-0035935",
            "image": "assets/exhibits/exhibit_5389_siemens_advia.png",
            "tags": ["document", "siemens", "advia", "normandy", "validation"],
        },
    }

    def can_parse(self, text: str, tables: List[List[List[str | None]]]) -> bool:
        """Determines if the document is an article, regulatory audit, report, photo exhibit, or formal notice."""
        if not text:
            return False
        lower = text.lower()
        if "us-reports-0035936" in lower or "us-reports-0035935" in lower:
            return True
        if self.WSJ_PATTERN.search(lower):
            return True
        if self.REGULATORY_AGENCY_PATTERN.search(lower) and (
            "inspection" in lower or "notice" in lower or "deficiency" in lower
        ):
            return True
        if (
            "validation report" in lower
            or "aranca" in lower
            or "fmv of common" in lower
            or "agreement" in lower
            or "contract" in lower
            or "amendment" in lower
        ):
            return True
        return False

    def parse(
        self,
        text: str,
        tables: List[List[List[str | None]]],
        provenance_info: Dict[str, Any],
    ) -> List[TrialEvidenceItem]:
        items: List[TrialEvidenceItem] = []
        exhibit = provenance_info.get("exhibit", "Trial Exh. Unknown")
        page = provenance_info.get("page", 1)
        filename = provenance_info.get("filename")

        # 0. Check if this is one of the courtroom photographic exhibits (5388 / 5389)
        for exh_num, meta in self.PHOTO_EXHIBITS.items():
            if exh_num in exhibit or (text and meta["bates"].lower() in text.lower()):
                return [
                    TrialEvidenceItem(
                        timestamp_utc=meta["timestamp_utc"],
                        display_time=meta["display_time"],
                        channel=ChannelType.DOCUMENT,
                        track=TrackType.PRIVATE_REALITY,
                        actors=Actors(
                            from_actor=meta["from_actor"],
                            to=list(meta["to"]),
                        ),
                        title=meta["title"],
                        quote=meta["quote"],
                        provenance=Provenance(
                            exhibit=f"Trial Exh. {exh_num}",
                            page=page,
                            bates=meta["bates"],
                            filename=filename,
                        ),
                        tags=list(meta["tags"]),
                        image=meta["image"],
                    )
                ]

        if not text:
            return items

        raw_date = self._find_date(text)
        if not raw_date:
            if "validation report" in text.lower() and "0259" in exhibit:
                raw_date = "January 26, 2010"
            else:
                return items

        try:
            timestamp_utc, display_time, _ = parse_and_normalize_timestamp(raw_date)
        except Exception:
            return items

        lower = text.lower()
        is_news = bool(self.WSJ_PATTERN.search(text))
        is_regulatory = bool(self.REGULATORY_AGENCY_PATTERN.search(text)) and (
            "inspection" in lower or "deficiency" in lower or "form 483" in lower
        )
        is_aranca = "aranca" in lower or "fmv of common" in lower
        is_validation = "validation report" in lower

        if is_news:
            channel = ChannelType.NEWS
            author_match = self.BYLINE_PATTERN.search(text)
            if author_match:
                byline_author = author_match.group(1).strip()
                author = f"{byline_author} / The Wall Street Journal"
            else:
                author = "The Wall Street Journal"
            recipient = "Public"
        elif is_regulatory:
            channel = ChannelType.DOCUMENT
            author = self._detect_agency(text)
            recipient = "Theranos, Inc."
        elif is_aranca:
            channel = ChannelType.DOCUMENT
            author = "Aranca Valuation Services"
            recipient = "Theranos, Inc."
        elif is_validation:
            channel = ChannelType.DOCUMENT
            author = "Theranos Assay Systems"
            recipient = "Schering-Plough / Pharma Partners"
        else:
            channel = ChannelType.DOCUMENT
            author = "Theranos, Inc."
            recipient = "Walgreens / Safeway"

        norm_from = normalize_actor_name(author)
        norm_to = normalize_recipient_list(recipient)
        track = classify_track(text, channel)
        quote = extract_key_quote(text)

        attachment: Optional[EvidenceAttachment] = None
        if is_aranca:
            if "dete of vaiuation" in quote.lower() or len(quote) < 25:
                quote = "Fair Market Value of Common Stock of Theranos, Inc. as of March 25, 2015: $19.27 per share (IRC 409A Valuation Report)."
            attachment = EvidenceAttachment(
                filename="Trial Exh. 5206 Email Attachment.xlsm",
                url="attachments/Trial Exh. 5206 Email Attachment.xlsm",
                type="xlsm",
                size="3.4 MB",
            )

        title = self._find_headline(text, is_aranca, is_validation) or generate_title(
            norm_from, norm_to, text, channel
        )

        tags = extract_tags(text)
        if channel.value not in tags:
            tags.append(channel.value)

        bates_m = re.search(
            r"\b(THPFM\d+|TS-\d+|WAG-TH-\d+|THER-\d+|PRH_\d+|US-REPORTS-\d+)\b",
            text,
        )
        bates = bates_m.group(1) if bates_m else provenance_info.get("bates")

        item = TrialEvidenceItem(
            timestamp_utc=timestamp_utc,
            display_time=display_time,
            channel=channel,
            track=track,
            actors=Actors(from_actor=norm_from, to=norm_to),
            title=title,
            quote=quote,
            provenance=Provenance(
                exhibit=exhibit,
                page=page,
                bates=bates,
                filename=filename,
            ),
            tags=tags,
            attachment=attachment,
        )
        items.append(item)
        return items

    def _find_headline(
        self, text: str, is_aranca: bool = False, is_validation: bool = False
    ) -> Optional[str]:
        if is_aranca:
            return "Aranca 409A Common Stock Valuation"
        if is_validation:
            return "Theranos Multiplexed Assay Validation Report"
        if "the breakthrough of" in text.lower() and "joseph rago" in text.lower():
            return "Elizabeth Holmes: The Breakthrough of Instant Diagnosis"
        for pat in self.HEADLINE_PATTERNS:
            m = pat.search(text)
            if m:
                headline = re.sub(r"\s+", " ", m.group(1)).strip(" .,-_:")
                # Drop trailing single-letter OCR artifacts (e.g. 'o' from wrapped 'Instant Diagnosis')
                headline = re.sub(r"\s+[a-zA-Z]$", "", headline).strip()
                words = headline.split()
                if 3 <= len(words) <= 12:
                    return " ".join(words[:8])
        return None

    def _find_date(self, text: str) -> Optional[str]:
        cleaned = re.sub(
            r"\d{1,2}/\d{1,2}/\d{4},?\s*\d{1,2}:\d{2}\s*(?:AM|PM)", "", text, flags=re.I
        )
        m1 = self.DATE_PATTERNS[0].search(cleaned)
        if m1:
            m, d, y = m1.group(1), m1.group(2), m1.group(3)
            y_clean = re.sub(r"^(\d{4})(\d{1,2}:\d{2})", r"\1 \2", y)
            return f"{m} {d}, {y_clean}"

        m2 = self.DATE_PATTERNS[1].search(cleaned)
        if m2:
            d, m, y = m2.group(1), m2.group(2), m2.group(3)
            return f"{m} {d}, {y}"

        for pat in self.DATE_PATTERNS[2:]:
            match = pat.search(cleaned)
            if match:
                return match.group(0)
        return None

    def _detect_agency(self, text: str) -> str:
        lower = text.lower()
        if "centers for medicare" in lower or "cms" in lower:
            return "CMS"
        if "food and drug administration" in lower or "fda" in lower:
            return "FDA"
        return "Regulatory Agency"
