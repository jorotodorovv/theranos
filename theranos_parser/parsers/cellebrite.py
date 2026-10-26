"""Parser for Cellebrite forensic text message tables (iMessage / SMS / Skype)."""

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


class CellebriteParser(BaseParser):
    """
    Parses Cellebrite forensic report tables and text dumps.
    Handles columns: Date/Time, Type, Direction/Sender, Recipient, Message/Text.
    Handles Skype forensic table logs (e.g. Holmes MacBook Pro chat logs).
    Handles iPhone iMessage forensic table logs (e.g. Holmes iPhone iMessage logs).
    """

    # Require actual MM/DD/YYYY or MM/DD/YY date before time
    TIMESTAMP_PATTERN = re.compile(
        r"(\d{1,2}[/\s]\d{1,2}[/7](?:201\d|200\d|\d{2})\d?\s+\d{1,2}[:.]\d{2}(?:[:.]\d{2})?\s*(?:AM|PM|PV|PN|AV|P|M)?(?:\(UTC[-+]?\d+\))?|"
        r"\d{2}\d{2}[7/](?:201\d|200\d)\d?\s+\d{1,2}[:.]\d{2}(?:[:.]\d{2})?\s*(?:AM|PM|PV|PN|AV|P|M)?)",
        re.IGNORECASE,
    )

    LINE_MSG_PATTERN = re.compile(
        r"^(?:\[?(\d{1,2}/\d{1,2}/\d{2,4}\s+\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM|PV|PN)?(?:\(UTC[-+]?\d+\))?)\]?)\s*"
        r"(?:[-–]\s*)?"
        r"(?:([A-Za-z0-9\s._'-]+?):\s*)?"
        r"(.+)$",
        re.IGNORECASE,
    )

    # Actor regexes for forensic table row detection
    HOLMES_RE = re.compile(
        r"(?:\b|€)(?:[EB]l*i*z[a-z]*\s+H[a-z]+|eah2003|2h2003)\b", re.IGNORECASE
    )
    SUNNY_RE = re.compile(
        r"\b(?:S[a-z]+\s+[EB]al[a-z|!\\]+|sunnybal[a-z|!]+|sunnybai[a-z|!]+|isunnybal[a-z|!]+)\b",
        re.IGNORECASE,
    )

    def can_parse(self, text: str, tables: List[List[List[str | None]]]) -> bool:
        """Check for Cellebrite table headers or forensic text characteristics."""
        lower_text = text.lower()

        # If text clearly has Email headers (From:, To:, Subject:) and no forensic indicators, decline
        has_email_headers = bool(
            re.search(r"^\s*(?:From|Subject)\s*[:;]", text, re.I | re.M)
            and re.search(r"^\s*(?:To|Sent)\s*[:;]", text, re.I | re.M)
        )
        has_forensic_markers = any(
            k in lower_text
            for k in (
                "cellebrite",
                "imessage",
                "imesage",
                "imemage",
                "mms-sms",
                "mms swis",
                "macbookpro",
                "eah2003",
                "record type",
                "racord type",
            )
        )
        if has_email_headers and not has_forensic_markers:
            return False

        if has_forensic_markers:
            return True

        # Check table headers if tables exist
        for table in tables:
            for row in table[:3]:
                row_str = " ".join([str(c).lower() for c in row if c])
                if ("date" in row_str or "time" in row_str) and (
                    "text" in row_str or "message" in row_str or "body" in row_str
                ):
                    return True

        # Check if text lines start with forensic timestamps (e.g. '9/23/2014 3:42:15 PM Sunny Balwani: ...')
        ts_line_matches = re.findall(
            r"^\s*\[?\d{1,2}/\d{1,2}/\d{2,4}\s+\d{1,2}:\d{2}", text, re.M
        )
        if len(ts_line_matches) >= 2:
            return True

        return False

    def parse(
        self,
        text: str,
        tables: List[List[List[str | None]]],
        provenance_info: Dict[str, Any],
    ) -> List[TrialEvidenceItem]:
        items: List[TrialEvidenceItem] = []

        # 1. Try parsing extracted tables first
        table_items = self._parse_from_tables(tables, provenance_info)
        if table_items:
            items.extend(table_items)

        # 2. Check for forensic iPhone iMessage or MacBook Pro Skype text lines
        if not items and text:
            forensic_items = self._parse_forensic_ocr_lines(text, provenance_info)
            if forensic_items:
                items.extend(forensic_items)

        # 3. Fallback to standard regex line parsing
        if not items and text:
            text_items = self._parse_from_text(text, provenance_info)
            items.extend(text_items)

        return items

    def _parse_forensic_ocr_lines(
        self,
        text: str,
        provenance_info: Dict[str, Any],
    ) -> List[TrialEvidenceItem]:
        """
        Parses OCR lines from forensic tables (both iPhone iMessage and MacBook Pro Skype),
        reconstructing multi-line wrapped messages and identifying Sender & Recipient.
        """
        items: List[TrialEvidenceItem] = []
        exhibit = provenance_info.get("exhibit", "Trial Exh. Unknown")
        page = provenance_info.get("page", 1)

        lines = text.splitlines()
        pending_record = None

        for line in lines:
            line_str = line.strip()
            if not line_str:
                continue

            # Skip table headers and footers
            if re.search(
                r"(Record\s+Type|Racord\s+Type|Message\s+Sent\s+Date|FOIA\s+Confidential|Fed\.\s*R\.\s*Crim|Trial\s+Exh\.|PRH_\d+|Page\s+\d+\s+of\s+\d+)",
                line_str,
                re.I,
            ):
                continue

            ts_match = self.TIMESTAMP_PATTERN.search(line_str)
            if ts_match and ts_match.start() < 55:
                if pending_record:
                    full_msg = " ".join(pending_record["msg_parts"]).strip()
                    if not is_conversational_noise(full_msg):
                        it = self._build_item(
                            raw_time=pending_record["raw_time"],
                            text=full_msg,
                            sender=pending_record["sender"],
                            recipient=pending_record["recipient"],
                            msg_type="iMessage",
                            exhibit=exhibit,
                            page=page,
                        )
                        if it:
                            items.append(it)
                    pending_record = None

                raw_time = ts_match.group(1).strip()
                rest = line_str[ts_match.end() :].strip()

                hm = list(self.HOLMES_RE.finditer(rest))
                sm = list(self.SUNNY_RE.finditer(rest))
                actor_positions = []
                if hm:
                    actor_positions.append((hm[0].start(), "Elizabeth Holmes"))
                if sm:
                    actor_positions.append((sm[0].start(), "Sunny Balwani"))
                actor_positions.sort()

                if actor_positions:
                    first_actor_idx, sender = actor_positions[0]
                    msg_part = rest[:first_actor_idx].strip(" |[](){}-_")
                    recipient = (
                        "Sunny Balwani"
                        if sender == "Elizabeth Holmes"
                        else "Elizabeth Holmes"
                    )
                else:
                    msg_part = rest.strip(" |[](){}-_")
                    sender = "Elizabeth Holmes"
                    recipient = "Sunny Balwani"

                pending_record = {
                    "raw_time": raw_time,
                    "sender": sender,
                    "recipient": recipient,
                    "msg_parts": [msg_part] if msg_part else [],
                }
            elif pending_record is not None:
                cont = re.sub(
                    r"^(?:MMS[-_\s]*S[MI1V]*S[-_\s]*\d+|\d{5}\s+[0-9a-f]{8,})\s*",
                    "",
                    line_str,
                    flags=re.I,
                ).strip()
                if (
                    cont
                    and len(cont) > 3
                    and not re.fullmatch(r"[elilIRsANoM\s\[\]\(\)\|_\-]+", cont)
                    and not self.HOLMES_RE.search(cont)
                    and not self.SUNNY_RE.search(cont)
                ):
                    pending_record["msg_parts"].append(cont.strip(" |[](){}-_"))

        if pending_record:
            full_msg = " ".join(pending_record["msg_parts"]).strip()
            if not is_conversational_noise(full_msg):
                it = self._build_item(
                    raw_time=pending_record["raw_time"],
                    text=full_msg,
                    sender=pending_record["sender"],
                    recipient=pending_record["recipient"],
                    msg_type="iMessage",
                    exhibit=exhibit,
                    page=page,
                )
                if it:
                    items.append(it)

        return items

    def _parse_from_tables(
        self,
        tables: List[List[List[str | None]]],
        provenance_info: Dict[str, Any],
    ) -> List[TrialEvidenceItem]:
        items: List[TrialEvidenceItem] = []
        exhibit = provenance_info.get("exhibit", "Trial Exh. Unknown")
        page = provenance_info.get("page", 1)

        for table in tables:
            if not table or len(table) < 2:
                continue

            col_map = self._map_columns(table[0])
            if "date" not in col_map or "text" not in col_map:
                if len(table) > 2:
                    col_map = self._map_columns(table[1])
                    start_row = 2
                else:
                    continue
            else:
                start_row = 1

            for row in table[start_row:]:
                if not row or all(c is None or str(c).strip() == "" for c in row):
                    continue

                date_val = self._get_col_val(row, col_map.get("date"))
                text_val = self._get_col_val(row, col_map.get("text"))
                type_val = self._get_col_val(row, col_map.get("type"), default="iMessage")
                sender_val = self._get_col_val(row, col_map.get("from"), default="")
                recip_val = self._get_col_val(row, col_map.get("to"), default="")

                if not date_val or not text_val:
                    continue

                if is_conversational_noise(text_val):
                    continue

                item = self._build_item(
                    raw_time=date_val,
                    text=text_val,
                    sender=sender_val,
                    recipient=recip_val,
                    msg_type=type_val,
                    exhibit=exhibit,
                    page=page,
                )
                if item:
                    items.append(item)

        return items

    def _parse_from_text(
        self,
        text: str,
        provenance_info: Dict[str, Any],
    ) -> List[TrialEvidenceItem]:
        items: List[TrialEvidenceItem] = []
        exhibit = provenance_info.get("exhibit", "Trial Exh. Unknown")
        page = provenance_info.get("page", 1)

        lines = text.splitlines()
        current_time = None
        current_sender = "Elizabeth Holmes"
        current_recipient = "Sunny Balwani"
        current_text_lines: List[str] = []

        for line in lines:
            line_str = line.strip()
            if not line_str:
                continue

            match = self.LINE_MSG_PATTERN.match(line_str)
            if match:
                if current_time and current_text_lines:
                    full_text = " ".join(current_text_lines).strip()
                    if not is_conversational_noise(full_text):
                        item = self._build_item(
                            raw_time=current_time,
                            text=full_text,
                            sender=current_sender,
                            recipient=current_recipient,
                            msg_type="iMessage",
                            exhibit=exhibit,
                            page=page,
                        )
                        if item:
                            items.append(item)
                    current_text_lines = []

                current_time = match.group(1).strip()
                sender_cand = match.group(2)
                if sender_cand:
                    current_sender = sender_cand.strip()
                    norm_s = normalize_actor_name(current_sender)
                    current_recipient = (
                        "Sunny Balwani"
                        if "holmes" in norm_s.lower()
                        else "Elizabeth Holmes"
                    )

                current_text_lines.append(match.group(3).strip())
            else:
                ts_match = self.TIMESTAMP_PATTERN.match(line_str)
                if ts_match:
                    if current_time and current_text_lines:
                        full_text = " ".join(current_text_lines).strip()
                        if not is_conversational_noise(full_text):
                            item = self._build_item(
                                raw_time=current_time,
                                text=full_text,
                                sender=current_sender,
                                recipient=current_recipient,
                                msg_type="iMessage",
                                exhibit=exhibit,
                                page=page,
                            )
                            if item:
                                items.append(item)
                        current_text_lines = []
                    current_time = ts_match.group(1).strip()
                    remainder = line_str[ts_match.end() :].strip()
                    if remainder:
                        current_text_lines.append(remainder)
                elif current_time:
                    current_text_lines.append(line_str)

        if current_time and current_text_lines:
            full_text = " ".join(current_text_lines).strip()
            if not is_conversational_noise(full_text):
                item = self._build_item(
                    raw_time=current_time,
                    text=full_text,
                    sender=current_sender,
                    recipient=current_recipient,
                    msg_type="iMessage",
                    exhibit=exhibit,
                    page=page,
                )
                if item:
                    items.append(item)

        return items

    def _map_columns(self, header_row: List[str | None]) -> Dict[str, int]:
        col_map: Dict[str, int] = {}
        for idx, col in enumerate(header_row):
            if not col:
                continue
            name = str(col).lower().strip()
            if "date" in name or "time" in name or "timestamp" in name:
                col_map["date"] = idx
            elif "type" in name or "service" in name:
                col_map["type"] = idx
            elif "from" in name or "sender" in name or "source" in name:
                col_map["from"] = idx
            elif "to" in name or "recipient" in name or "destination" in name:
                col_map["to"] = idx
            elif "text" in name or "message" in name or "body" in name or "content" in name:
                col_map["text"] = idx
            elif "parties" in name or "direction" in name:
                col_map["direction"] = idx
        return col_map

    def _get_col_val(
        self, row: List[str | None], idx: Optional[int], default: str = ""
    ) -> str:
        if idx is not None and 0 <= idx < len(row) and row[idx] is not None:
            return str(row[idx]).strip()
        return default

    def _build_item(
        self,
        raw_time: str,
        text: str,
        sender: str,
        recipient: str,
        msg_type: str,
        exhibit: str,
        page: int,
    ) -> Optional[TrialEvidenceItem]:
        try:
            timestamp_utc, display_time, _ = parse_and_normalize_timestamp(raw_time)
        except Exception:
            return None

        norm_sender = normalize_actor_name(sender or "Elizabeth Holmes")
        if recipient:
            norm_recipients = normalize_recipient_list(recipient)
        else:
            norm_recipients = [
                "Sunny Balwani"
                if "holmes" in norm_sender.lower()
                else "Elizabeth Holmes"
            ]

        channel = ChannelType.IMESSAGE
        track = classify_track(text, channel)
        quote = extract_key_quote(text)
        title = generate_title(norm_sender, norm_recipients, text, channel)
        tags = extract_tags(text)
        if "imessage" not in tags:
            tags.append("imessage")

        return TrialEvidenceItem(
            timestamp_utc=timestamp_utc,
            display_time=display_time,
            channel=channel,
            track=track,
            actors=Actors(from_actor=norm_sender, to=norm_recipients),
            title=title,
            quote=quote,
            provenance=Provenance(exhibit=exhibit, page=page),
            tags=tags,
        )
