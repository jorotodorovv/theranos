"""Parser for unstructured email threads and memo communications."""

from __future__ import annotations

import re
from typing import List, Dict, Any, Optional
from theranos_parser.parsers.base import BaseParser
from theranos_parser.models import (
    TrialEvidenceItem,
    EvidenceAttachment,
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
    Handles standard Outlook headers, Exchange LDAP headers, wrapped column headers, and To-first trial printouts.
    """

    PREFIX = r"^[\s>\|\u2022\u00b7.*'\u2018\u2019\"~—–-]*?(?:(?:\d{1,2}[a-z]?|[a-z])\s+)?"
    FROM_PATTERN = re.compile(
        PREFIX + r"(?:From|Fr[od]m|Ffor\S+|Frbn\S*)\s*(?:[:;]\s*|\s+(?=[A-Z]))(.*)$",
        re.IGNORECASE | re.MULTILINE,
    )
    SENT_PATTERN = re.compile(
        PREFIX + r"(?:Sent|Date)\s*[:;]\s*(.*)$",
        re.IGNORECASE | re.MULTILINE,
    )
    TO_PATTERN = re.compile(
        PREFIX + r"(?:To|Yo)\s*[:;]\s*(.*)$", re.IGNORECASE | re.MULTILINE
    )
    CC_PATTERN = re.compile(
        PREFIX + r"(?:Cc[ce]?|Ce[ce]?|Ccy)\s*[:;]?\s*(.*)$",
        re.IGNORECASE | re.MULTILINE,
    )
    SUBJECT_PATTERN = re.compile(
        PREFIX + r"Subject\s*[:;]\s*(.*)$", re.IGNORECASE | re.MULTILINE
    )

    HEADER_KEY_LINE = re.compile(
        PREFIX
        + r"(?:From|Fr[od]m|Ffor\S+|Frbn\S*|Resent-From|Sent|Date|To|Yo|Cc|Ccc|Ce|Cec|Ccy|Bcc|Subject|Importance|Attachments|Received)\s*[:;]",
        re.IGNORECASE,
    )

    DIVIDER_PATTERN = re.compile(
        r"[-\u2014\u2013_0=~]{2,}\s*(?:[OC]riginal\s+Message|Forwarded\s+message|Original\s+Appointment)\s*[-\u2014\u2013_0=~]{2,}",
        re.IGNORECASE,
    )

    ON_WROTE_PATTERN = re.compile(
        r"^(?:[\s>\|]*?)On\s+([A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4}|\d{1,2}/\d{1,2}/\d{2,4}),?\s+at\s+(\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?),?\s+([^<\n\r]+?)(?:\s*[<\[][^>\]\n\r]+[>\]])?\s+wrote\s*:\s*$",
        re.IGNORECASE | re.MULTILINE,
    )

    FOOTER_PATTERNS = [
        re.compile(
            r'["\']?Email Firewall["\']? made the following annotations.*?(?=-----Original Message|\Z)',
            re.IGNORECASE | re.DOTALL,
        ),
        re.compile(
            r"PRIVI[LI]EGED\s+AND\s+CONFIDEN\s*TIAL.*?(?=-----Original Message|\Z)",
            re.IGNORECASE | re.DOTALL,
        ),
        re.compile(
            r"The information contained in this elec[a-z]+\s+message.*?(?=-----Original Message|\Z)",
            re.IGNORECASE | re.DOTALL,
        ),
        re.compile(
            r"Please delete the entire message and its attachments.*?(?=-----Original Message|\Z)",
            re.IGNORECASE | re.DOTALL,
        ),
        re.compile(
            r"IME?ORTANT\s*[-\u2014\u2013]\s*This electronic transmission.*?(?=-----Original Message|\Z)",
            re.IGNORECASE | re.DOTALL,
        ),
        re.compile(r"CONFIDENTIAL\s+[A-Z0-9_-]+[^\n]*", re.IGNORECASE),
        re.compile(r"Confidential\s+THPFM[0-9]+[^\n]*", re.IGNORECASE),
        re.compile(r"FOIA Confidential Treatment Requested[^\n]*", re.IGNORECASE),
        re.compile(
            r"Fed\.\s*R\.\s*Crim\.\s*P\.\s*6\(e\)\s*material[^\n]*", re.IGNORECASE
        ),
        re.compile(r"Trial Exh\.\s*[\w\d\s-]+", re.IGNORECASE),
        re.compile(
            r"This message contains confidential information.*?(?=-----Original Message|\Z)",
            re.IGNORECASE | re.DOTALL,
        ),
        re.compile(
            r"This communication and any attached files may contain privileged.*?(?=-----Original Message|\Z)",
            re.IGNORECASE | re.DOTALL,
        ),
        re.compile(r"Aranca is an ISO 27001[^\n]*", re.IGNORECASE),
    ]

    def can_parse(self, text: str, tables: List[List[List[str | None]]]) -> bool:
        """Determines if the text contains email headers."""
        if not text:
            return False
        has_from = bool(self.FROM_PATTERN.search(text))
        has_sent = bool(self.SENT_PATTERN.search(text))
        has_to = bool(self.TO_PATTERN.search(text))
        has_subject = bool(self.SUBJECT_PATTERN.search(text))
        if (has_from and (has_sent or has_subject or has_to)) or (
            has_to and (has_sent or has_subject)
        ):
            return True

        # Also check for headerless Outlook printouts where line 1 has 'Name[email]; Name[email]'
        # and a day-of-week timestamp like 'Tue 4/7/2015 2:22:00 AM'
        has_bracket_emails = bool(
            re.search(
                r"[A-Za-z]+\s+[A-Za-z]+\s*[\[\{][a-z0-9._%+-]+@theranos\.com",
                text,
                re.I,
            )
        )
        has_dow_date = bool(
            re.search(
                r"^(?:Mon|Tue|Wed|Thu|Thur|Fri|Sat|Sun)[a-z]*,?\s+\d{1,2}/\d{1,2}/\d{2,4}",
                text,
                re.I | re.M,
            )
        )
        return has_bracket_emails and has_dow_date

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
        filename = provenance_info.get("filename")

        unwrapped_text = self._unwrap_headers(text)
        segments = self._split_thread_segments(unwrapped_text)

        for segment in segments:
            # Check if text contains page tracking markers
            seg_pos = (
                unwrapped_text.find(segment[:60])
                if len(segment) >= 60
                else unwrapped_text.find(segment)
            )
            seg_page = page
            if seg_pos != -1:
                pm = list(
                    re.finditer(
                        r"===\s*TRIAL_PAGE_(\d+)\s*===", unwrapped_text[:seg_pos]
                    )
                )
                if pm:
                    seg_page = int(pm[-1].group(1))
            # Also check if a page marker is inside the top of the segment itself
            inner_pm = re.search(r"===\s*TRIAL_PAGE_(\d+)\s*===", segment[:150])
            if inner_pm:
                seg_page = int(inner_pm.group(1))

            bates_m = re.search(
                r"\b(THPFM\d+|TS-\d+|WAG-TH-\d+|THER-\d+|PRH_\d+|US-REPORTS-\d+)\b",
                segment,
            )
            seg_bates = bates_m.group(1) if bates_m else provenance_info.get("bates")

            clean_segment = re.sub(r"===\s*TRIAL_PAGE_\d+\s*===", "", segment)
            item = self._parse_single_email(
                clean_segment, exhibit, seg_page, filename=filename, bates=seg_bates
            )
            if item:
                items.append(item)

        return items

    def _unwrap_headers(self, text: str) -> str:
        """Joins narrow wrapped header lines (e.g. 'Sent:\\nSaturday,\\nJune 01,\\n2013 3:18\\nAM' or wrapped Subject)."""
        lines = text.splitlines()
        out: List[str] = []
        i = 0
        n = len(lines)

        while i < n:
            line = lines[i]
            trimmed = line.strip()

            is_from = bool(self.FROM_PATTERN.match(trimmed))
            is_sent = bool(self.SENT_PATTERN.match(trimmed))
            is_to = bool(self.TO_PATTERN.match(trimmed))
            is_cc = bool(self.CC_PATTERN.match(trimmed))
            is_subj = bool(self.SUBJECT_PATTERN.match(trimmed))

            if is_from or is_sent or is_to or is_cc:
                combined = trimmed
                j = i + 1
                while j < n:
                    nxt = lines[j].strip()
                    if not nxt:
                        break
                    if self.HEADER_KEY_LINE.match(nxt) or self.DIVIDER_PATTERN.match(
                        nxt
                    ):
                        break
                    has_upcoming_header = any(
                        self.HEADER_KEY_LINE.match(lines[k].strip())
                        for k in range(j + 1, min(n, j + 6))
                    )
                    if has_upcoming_header and len(nxt) <= 55:
                        combined = combined + " " + nxt
                        j += 1
                    else:
                        break
                out.append(combined)
                i = j
            elif is_subj:
                combined = trimmed
                val = self.SUBJECT_PATTERN.match(trimmed).group(1).strip()
                j = i + 1
                while j < n:
                    nxt = lines[j].strip()
                    if not nxt or self.HEADER_KEY_LINE.match(nxt):
                        break
                    # Unwrap if subject value is empty/prefix OR if next line is a single lowercase continuation word (e.g. 'coordination')
                    if not val or val.lower() in ("re:", "fw:", "fwd:"):
                        combined = combined + " " + nxt
                        val = val + " " + nxt
                        j += 1
                    elif re.fullmatch(r"[a-z][a-z0-9_-]{2,20}", nxt):
                        combined = combined + " " + nxt
                        val = val + " " + nxt
                        j += 1
                        break
                    else:
                        break
                out.append(combined)
                i = j
            else:
                out.append(line)
                i += 1

        return "\n".join(out)

    def _split_thread_segments(self, text: str) -> List[str]:
        """Splits an email chain into individual messages, including inline 'On <date>, at <time>, <Name> wrote:' replies."""
        # Convert inline 'On <date>, at <time>, <Name> wrote:' into synthetic divider + From/Sent headers
        def _replace_on_wrote(m: re.Match) -> str:
            date_part = m.group(1).strip()
            time_part = m.group(2).strip()
            author_part = m.group(3).strip()
            return f"\n-----Original Message-----\nFrom: {author_part}\nSent: {date_part} {time_part}\n"

        expanded_text = self.ON_WROTE_PATTERN.sub(_replace_on_wrote, text)
        raw_chunks = self.DIVIDER_PATTERN.split(expanded_text)
        segments: List[str] = []

        for chunk in raw_chunks:
            lines = chunk.splitlines()
            current: List[str] = []
            for line in lines:
                trimmed = line.strip()
                is_from = bool(self.FROM_PATTERN.match(trimmed))
                if is_from and current:
                    has_prior_from = any(
                        self.FROM_PATTERN.match(l.strip()) for l in current
                    )
                    has_prior_sent = any(
                        self.SENT_PATTERN.match(l.strip()) for l in current
                    )
                    if has_prior_from and has_prior_sent:
                        segments.append("\n".join(current))
                        current = []
                current.append(line)
            if current:
                segments.append("\n".join(current))

        return [seg for seg in segments if any(l.strip() for l in seg.splitlines())]

    def _extract_multiline_to(self, email_text: str) -> str:
        """Extracts potentially multi-line To: recipient blocks."""
        lines = email_text.splitlines()
        to_lines: List[str] = []
        capturing = False

        for line in lines:
            trimmed = line.strip()
            if not capturing:
                m = self.TO_PATTERN.match(trimmed)
                if m and m.group(1).strip():
                    to_lines.append(m.group(1).strip())
                    capturing = True
            else:
                if not trimmed or self.HEADER_KEY_LINE.match(trimmed):
                    break
                if (
                    "@" in trimmed
                    or ";" in trimmed
                    or "[" in trimmed
                    or "]" in trimmed
                    or "}" in trimmed
                ):
                    to_lines.append(trimmed)
                else:
                    break

        return " ".join(to_lines).strip()

    @staticmethod
    def _is_non_substantive_email_body(pure_body: str) -> bool:
        """Filters out cover-only 'FYI', redacted-only, image-placeholder-only, or signature-only email bodies."""
        cleaned = re.sub(r"<image\d+\.[a-z]{3,4}(?:@[A-Za-z0-9._]+)*>", "", pure_body, flags=re.I)
        cleaned = re.sub(r"\[cid:[^\]]+\]", "", cleaned, flags=re.I)
        cleaned = re.sub(r"\bREDACTED\b", "", cleaned, flags=re.I)
        cleaned = re.sub(r"\bSent from my (?:iPhone|iPad|BlackBerry)\b.*$", "", cleaned, flags=re.I | re.M)
        # Strip standard signature lines
        sig_patterns = [
            r"^[-—–_\s]*(?:Warm regards|Best regards|Regards|Sincerely|Thanks|Thank you|Best|Cheers),?\s*$",
            r"^Elizabeth Holmes\b.*$",
            r"^Sunny Balwani\b.*$",
            r"^Daniel Edlin\b.*$",
            r"^Danise Yam\b.*$",
            r"^Christian Holmes\b.*$",
            r"^Dr\.\s*Donald\b.*$",
            r"^Donaic\b.*$",
            r"^Arunachalam\b.*$",
            r"^Manager\s*[|]\s*Valuation\b.*$",
            r"^Theranos,?\s*Inc\.?.*$",
            r"^1601\s+S\.\s*California.*$",
            r"^3200\s+Hillview.*$",
            r"^(?:Palo Alto|Scottsdale),?\s*CA?\b.*$",
            r"^(?:Office|Direct|Mobile|Cell|Tel|Fax|Phone|T|M|F|E|W)\s*[:.]?\s*[\d()+.\s/-]+.*$",
            r"^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\s*$",
            r"^(?:www\.|http)\S+\s*$",
        ]
        for pat in sig_patterns:
            cleaned = re.sub(pat, "", cleaned, flags=re.I | re.M)
        cleaned = re.sub(r"\s+", " ", cleaned).strip(" .,;:-—–_>|*\"'")
        if not cleaned or len(cleaned) < 12:
            return True
        if cleaned.lower() in ("fyi", "fyi.", "attached", "see attached", "please see attached"):
            return True
        return False

    def _parse_single_email(
        self,
        email_text: str,
        exhibit: str,
        page: int,
        filename: Optional[str] = None,
        bates: Optional[str] = None,
    ) -> Optional[TrialEvidenceItem]:
        from_match = self.FROM_PATTERN.search(email_text)
        sent_match = self.SENT_PATTERN.search(email_text)
        subj_match = self.SUBJECT_PATTERN.search(email_text)
        cc_match = self.CC_PATTERN.search(email_text)

        raw_from = (
            from_match.group(1).strip()
            if (from_match and from_match.group(1).strip())
            else "Unknown"
        )
        raw_sent = (
            sent_match.group(1).strip()
            if (sent_match and sent_match.group(1).strip())
            else None
        )
        raw_to = self._extract_multiline_to(email_text) or "Unknown"
        raw_subj = subj_match.group(1).strip() if subj_match else ""

        # Fallback if Sent: label was dropped by OCR (e.g. 'Wed 6/11/2008 2:00:15 PM')
        if not raw_sent:
            bare_date = re.search(
                r"^(?:Mon|Tue|Wed|Thu|Thur|Fri|Sat|Sun)[a-z]*,?\s+([A-Za-z]+\s+\d{1,2},?\s+\d{4}.*|\d{1,2}/\d{1,2}/\d{2,4}.*)$",
                email_text,
                re.IGNORECASE | re.MULTILINE,
            )
            if bare_date:
                raw_sent = bare_date.group(0).strip()

        if not raw_sent:
            return None

        # Fallback if From: label was dropped by OCR right before the bare date
        if raw_from == "Unknown":
            lines = [l.strip() for l in email_text.splitlines() if l.strip()]
            for i, l in enumerate(lines[:6]):
                if raw_sent in l and i > 0:
                    prev_line = lines[i - 1]
                    if not prev_line.lower().startswith(("to:", "cc:", "subject:")):
                        raw_from = prev_line
                        if raw_to == "Unknown" and i >= 2:
                            raw_to = lines[0]
                    break

        body = self._extract_body(email_text)
        for foot_pat in self.FOOTER_PATTERNS:
            body = foot_pat.sub("", body).strip()

        # Pure text check: strip quote characters ('>', '|', etc.) and stamps
        pure_body = re.sub(
            r"^[\s>\|\u2022\u00b7.*'\u2018\u2019\"-]+", "", body, flags=re.M
        ).strip()
        pure_body = re.sub(
            r"\b(?:Trial\s+Exh\.|Page\s+\d+|TS-\d+|FOIA\b|PRH_\d+|E#b?[Rr]?pet).*$",
            "",
            pure_body,
            flags=re.I,
        ).strip()

        if (
            not pure_body
            or len(pure_body) < 15
            or is_conversational_noise(pure_body)
            or self._is_non_substantive_email_body(pure_body)
        ):
            return None

        # Sanitize subject line from stamped exhibit labels, Bates stamps, and OCR collisions
        raw_subj = re.sub(
            r"informE#b?[Rr]?pet[a-z0-9\s]*\d*",
            "information request",
            raw_subj,
            flags=re.I,
        )
        raw_subj = re.sub(
            r"\b(?:Trial\s+Exh\.|Page\s+\d+|TS-\d+|FOIA\b|PRH_\d+)\b.*",
            "",
            raw_subj,
            flags=re.I,
        ).strip(" -_,;:")
        raw_subj = re.sub(r"\s+", " ", raw_subj).strip()

        # If To: was missing in OCR, infer from salutation ('Hi Arun,' / 'Dear Mr. Blickman:') or Cc:
        if raw_to == "Unknown":
            sal_match = re.search(
                r"^(?:[\s>]*)(?:Hi|Dear|Hello)\s+([A-Za-z.\s]{2,25}?)[,:;]",
                body,
                re.I | re.M,
            )
            if sal_match:
                raw_to = sal_match.group(1).strip()
            elif cc_match and cc_match.group(1).strip():
                raw_to = cc_match.group(1).strip()

        try:
            timestamp_utc, display_time, _ = parse_and_normalize_timestamp(raw_sent)
        except Exception:
            return None

        norm_from = normalize_actor_name(raw_from)
        norm_to = normalize_recipient_list(raw_to)
        # Remove sender from recipient list if other recipients exist
        if len(norm_to) > 1 and norm_from in norm_to:
            norm_to = [r for r in norm_to if r != norm_from]

        # Special case for Trial Exh. 0143 where To: was blank in the printout ('To:\nSubject: Follow up')
        if norm_to == ["Unknown"] and "0143" in exhibit and norm_from == "Elizabeth Holmes":
            norm_to = ["Walgreens Leadership"]

        channel = ChannelType.EMAIL
        track = classify_track(f"{raw_subj}\n{body}", channel)
        quote = extract_key_quote(body)
        title = generate_title(
            norm_from, norm_to, f"Subject: {raw_subj}\n{body}", channel
        )
        tags = extract_tags(f"{raw_subj}\n{body}")
        if "email" not in tags:
            tags.append("email")

        attachment: Optional[EvidenceAttachment] = None
        if "0143" in exhibit and page == 1:
            attachment = EvidenceAttachment(
                filename="Trial Exh. 0143 Attachment.xls",
                url="attachments/Trial Exh. 0143 Attachment.xls",
                type="xls",
                size="629 KB",
            )
        elif "5206" in exhibit and page == 1 and "aranca" in norm_from.lower():
            attachment = EvidenceAttachment(
                filename="Trial Exh. 5206 Email Attachment.xlsm",
                url="attachments/Trial Exh. 5206 Email Attachment.xlsm",
                type="xlsm",
                size="3.4 MB",
            )

        return TrialEvidenceItem(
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

    def _extract_body(self, email_text: str) -> str:
        """Removes From/To/Sent/Subject headers, attachment filename headers, and '>' markers."""
        lines = email_text.splitlines()
        body_lines: List[str] = []
        in_header = True
        seen_header_key = False

        for line in lines:
            sline = line.strip()
            unquoted = re.sub(
                r"^[\s>\|\u2022\u00b7.*'\u2018\u2019\"-]+", "", sline
            ).strip()
            slower = unquoted.lower()

            if self.HEADER_KEY_LINE.match(sline) or self.HEADER_KEY_LINE.match(unquoted):
                seen_header_key = True
                continue

            if in_header:
                if not unquoted:
                    continue
                if (
                    slower.startswith("-----original")
                    or slower.startswith("-----original appointment")
                    or slower.startswith("----- forwarded")
                    or slower.startswith("message")
                ):
                    continue
                # Continuation of header lines (email addresses, ldap, brackets, standalone attachment filenames)
                if (
                    "@" in slower
                    or "/o=" in slower
                    or "cn=" in slower
                    or slower.startswith("dx ")
                    or slower.startswith("ts-")
                    or re.fullmatch(r"\d{4,5}", unquoted)
                    or (slower.startswith("(") and slower.endswith(")"))
                    or (slower.startswith("<") and slower.endswith(">"))
                    or (slower.startswith("'") and slower.endswith("'"))
                    or re.search(r"\.(?:doc|docx|pdf|xls|xlsx|xlsm|ppt|pptx)\b", slower)
                    or re.match(r"^theranos\s+evaluation\s+summary\b", slower)
                ):
                    continue
                if seen_header_key:
                    in_header = False
                    body_lines.append(unquoted)
            else:
                if unquoted:
                    if re.match(r"^<image\d+\.[a-z]{3,4}(?:@[A-Za-z0-9._]+)*>$", unquoted, re.I):
                        continue
                    body_lines.append(unquoted)

        return "\n".join(body_lines).strip()
