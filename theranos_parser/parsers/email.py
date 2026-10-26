"""Parser for unstructured email threads and memo communications."""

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
from theranos_parser.noise_filter import is_conversational_noise
from theranos_parser.classifier import (
    normalize_actor_name,
    normalize_recipient_list,
    classify_track,
    extract_key_quote,
    generate_title,
    extract_tags,
)


class EmailParser(BaseParser):
    """
    Parses unstructured email threads and executive memos from PDFs or extracted text.
    Extracts Date, From, To, Cc, Subject, and Body across multi-turn thread segments.
    """

    # Email header patterns (allowing optional OCR prefixes/bullets/indentation)
    FROM_PATTERN = re.compile(
        r"^(?:[^\w\s]*|\w?\s+)?From:\s*(.+)$", re.IGNORECASE | re.MULTILINE
    )
    SENT_PATTERN = re.compile(
        r"^(?:[^\w\s]*|\w?\s+)?(?:Sent|Date):\s*([A-Za-z]+,?\s+[A-Za-z]+\s+\d{1,2},?\s+\d{4}.*|\d{1,2}/\d{1,2}/\d{2,4}.*)$",
        re.IGNORECASE | re.MULTILINE,
    )
    TO_PATTERN = re.compile(
        r"^(?:[^\w\s]*|\w?\s+)?To:\s*(.+)$", re.IGNORECASE | re.MULTILINE
    )
    CC_PATTERN = re.compile(
        r"^(?:[^\w\s]*|\w?\s+)?Cc:\s*(.+)$", re.IGNORECASE | re.MULTILINE
    )
    SUBJECT_PATTERN = re.compile(
        r"^(?:[^\w\s]*|\w?\s+)?Subject:\s*(.+)$", re.IGNORECASE | re.MULTILINE
    )

    # Thread divider pattern (handling OCR en-dashes, em-dashes, zeros, hyphens)
    DIVIDER_PATTERN = re.compile(
        r"[-—–_0-]{2,}\s*Original Message\s*[-—–_0-]{2,}", re.IGNORECASE
    )

    # Footer / disclaimer patterns to strip
    FOOTER_PATTERNS = [
        re.compile(r'["\']?Email Firewall["\']? made the following annotations.*', re.IGNORECASE | re.DOTALL),
        re.compile(r'CONFIDENTIAL\s+[A-Z0-9_]+.*', re.IGNORECASE | re.DOTALL),
        re.compile(r'Trial Exh\.\s*[\w\d\s]+', re.IGNORECASE),
        re.compile(r'This message contains confidential information.*', re.IGNORECASE | re.DOTALL),
    ]

    def can_parse(self, text: str, tables: List[List[List[str | None]]]) -> bool:
        """Determines if the text contains email headers."""
        if not text:
            return False
        has_from = bool(self.FROM_PATTERN.search(text))
        has_sent = bool(self.SENT_PATTERN.search(text))
        has_subject = bool(self.SUBJECT_PATTERN.search(text))
        return (has_from and has_sent) or (has_from and has_subject)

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

        # Split text into potential email thread segments
        segments = self._split_thread_segments(text)

        for segment in segments:
            item = self._parse_single_email(segment, exhibit, page)
            if item:
                items.append(item)

        return items

    def _split_thread_segments(self, text: str) -> List[str]:
        """Splits an email chain into individual messages."""
        # Split first by explicit divider comments
        raw_chunks = self.DIVIDER_PATTERN.split(text)
        segments: List[str] = []

        for chunk in raw_chunks:
            # Further check if chunk contains nested From: headers
            lines = chunk.splitlines()
            current: List[str] = []
            for line in lines:
                trimmed = line.strip()
                if self.FROM_PATTERN.match(trimmed) and current:
                    # If current segment already has a From:, start a new segment
                    if any(self.FROM_PATTERN.match(l.strip()) for l in current):
                        segments.append("\n".join(current))
                        current = []
                current.append(line)
            if current:
                segments.append("\n".join(current))

        return [seg for seg in segments if any(l.strip() for l in seg.splitlines())]

    def _clean_actor_str(self, raw: str) -> str:
        """Strip mailto annotations and raw email brackets."""
        cleaned = re.sub(r"\[mailto:[^\]]+\]", "", raw, flags=re.IGNORECASE)
        cleaned = re.sub(r"<[^>]+>", "", cleaned)
        return cleaned.strip()

    def _parse_single_email(
        self,
        email_text: str,
        exhibit: str,
        page: int,
    ) -> Optional[TrialEvidenceItem]:
        from_match = self.FROM_PATTERN.search(email_text)
        sent_match = self.SENT_PATTERN.search(email_text)
        to_match = self.TO_PATTERN.search(email_text)
        subj_match = self.SUBJECT_PATTERN.search(email_text)

        raw_from = from_match.group(1).strip() if from_match else "Unknown"
        raw_sent = sent_match.group(1).strip() if sent_match else None
        raw_to = to_match.group(1).strip() if to_match else "Unknown"
        raw_subj = subj_match.group(1).strip() if subj_match else ""

        if not raw_sent:
            return None

        # Extract body: everything after the header block
        body = self._extract_body(email_text)
        if not body or is_conversational_noise(body):
            return None

        # Clean body footers
        for foot_pat in self.FOOTER_PATTERNS:
            body = foot_pat.sub("", body).strip()

        if not body or is_conversational_noise(body):
            return None

        try:
            timestamp_utc, display_time, _ = parse_and_normalize_timestamp(raw_sent)
        except Exception:
            return None

        clean_from = self._clean_actor_str(raw_from)
        clean_to = self._clean_actor_str(raw_to)

        norm_from = normalize_actor_name(clean_from)
        norm_to = normalize_recipient_list(clean_to)
        channel = ChannelType.EMAIL
        track = classify_track(f"{raw_subj}\n{body}", channel)
        quote = extract_key_quote(body)
        title = generate_title(norm_from, norm_to, f"Subject: {raw_subj}\n{body}", channel)
        tags = extract_tags(f"{raw_subj}\n{body}")
        if "email" not in tags:
            tags.append("email")

        return TrialEvidenceItem(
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

    def _extract_body(self, email_text: str) -> str:
        """Removes From/To/Sent/Subject headers and returns body text."""
        lines = email_text.splitlines()
        header_keys = ("from:", "sent:", "date:", "to:", "cc:", "subject:", "attachments:")
        body_lines: List[str] = []
        in_header = True

        for line in lines:
            sline = line.strip().lower()
            if in_header:
                if any(k in sline for k in header_keys) or not sline:
                    continue
                else:
                    in_header = False
                    body_lines.append(line)
            else:
                body_lines.append(line)

        return "\n".join(body_lines).strip()
