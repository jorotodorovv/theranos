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
    Extracts Date, From, To, Cc, Subject, and Body.
    """

    # Email header patterns (allowing optional leading indentation)
    FROM_PATTERN = re.compile(r"^\s*From:\s*(.+)$", re.IGNORECASE | re.MULTILINE)
    SENT_PATTERN = re.compile(
        r"^\s*(?:Sent|Date):\s*([A-Za-z]+,?\s+[A-Za-z]+\s+\d{1,2},?\s+\d{4}.*|\d{1,2}/\d{1,2}/\d{2,4}.*)$",
        re.IGNORECASE | re.MULTILINE,
    )
    TO_PATTERN = re.compile(r"^\s*To:\s*(.+)$", re.IGNORECASE | re.MULTILINE)
    CC_PATTERN = re.compile(r"^\s*Cc:\s*(.+)$", re.IGNORECASE | re.MULTILINE)
    SUBJECT_PATTERN = re.compile(r"^\s*Subject:\s*(.+)$", re.IGNORECASE | re.MULTILINE)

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
        lines = text.splitlines()
        segments: List[List[str]] = []
        current: List[str] = []

        for line in lines:
            trimmed = line.strip()
            if re.match(r"^-{3,}\s*Original Message\s*-{3,}$", trimmed, re.IGNORECASE):
                if current:
                    segments.append(current)
                    current = []
            elif re.match(r"^From:\s*", trimmed, re.IGNORECASE) and current:
                # Potential start of earlier chained message
                current_has_from = any(l.strip().lower().startswith("from:") for l in current)
                if current_has_from:
                    segments.append(current)
                    current = []
                current.append(line)
            else:
                current.append(line)

        if current:
            segments.append(current)

        return ["\n".join(seg) for seg in segments if any(l.strip() for l in seg)]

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

        try:
            timestamp_utc, display_time, _ = parse_and_normalize_timestamp(raw_sent)
        except Exception:
            return None

        norm_from = normalize_actor_name(raw_from)
        norm_to = normalize_recipient_list(raw_to)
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
                if any(sline.startswith(k) for k in header_keys) or not sline:
                    continue
                else:
                    in_header = False
                    body_lines.append(line)
            else:
                body_lines.append(line)

        return "\n".join(body_lines).strip()
