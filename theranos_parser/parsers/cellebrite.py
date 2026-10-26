"""Parser for Cellebrite mobile forensics extracts and chat logs."""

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

    # Require actual MM/DD/YYYY or MM/DD/YY date before time, allowing OCR artifacts like $ for 9, B for 8, C for 0, etc.
    TIMESTAMP_PATTERN = re.compile(
        r"([B\d]{1,2}[/,\s][\dCG]{1,3}[/7](?:201\d|200\d|\d{2})\d?\s*(?:[$0-9£]{1,2}\s+[0-9]{1,2}[:.;°][$0-9]{2}|[$0-9£]{1,2}[:.;°][$0-9CG]{2}(?:[:.;°][$0-9]{2})?)\s*(?:AM|PM|PV|PN|AV|AW|P|M)?(?:\(UTC[-+]?\d+\))?|"
        r"\d{2}\d{2}[7/](?:201\d|200\d)\d?\s*[$0-9]{1,2}[:.;°][$0-9]{2}(?:[:.;°][$0-9]{2})?\s*(?:AM|PM|PV|PN|AV|AW|P|M)?)",
        re.IGNORECASE,
    )

    LINE_MSG_PATTERN = re.compile(
        r"^(?:\[?(\d{1,2}/\d{1,2}/\d{2,4}\s+\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM|PV|PN)?(?:\(UTC[-+]?\d+\))?)\]?)\s*"
        r"(?:[–—]\s*)?"
        r"(?:([A-Za-z0-9\s._'-]+?):\s*)?"
        r"(.+)$",
        re.IGNORECASE,
    )

    # Actor regexes for forensic table row detection (handling OCR variants across 5387A-H)
    HOLMES_RE = re.compile(
        r"(?:\b|€|£)(?:[fEHB]l*i*z[a-z]*\s+[HA][a-z]+|E/izabeth\s+H[a-z]+|zabeth\s+[HA][a-z]+|eah\s*200[23]|2h2003|Sean2003)\b",
        re.IGNORECASE,
    )
    SUNNY_RE = re.compile(
        r"(?:\b|\|)(?:S[a-z0-9|]{2,6}\s+[EBR][a-z|!\\]{3,8}|5ur\|ny\s+[EBR][a-z|!\\]+|SN\s+RAIWAN|sunnyba[a-z|!]+|sun[ntmh]yba[a-z|!]+|isunnyba[a-z|!]+|unnvh:l\\uani)\b",
        re.IGNORECASE,
    )
    CHRISTIAN_RE = re.compile(
        r"\bChristian\s+H[a-z]+\b",
        re.IGNORECASE,
    )

    RECORD_ID_CONTINUATION_RE = re.compile(
        r"(?:\b(?:MMS|MME|MMSE|MMS5|MM3|MMs|MAS|MiMS|MIVS|MVS|VMS|WMS|NIMS|SMS|SIMS|5MS|S0S|SAAS|3hS|3IVS|M5)[-_ \t]*[A-Z0-9]*[-_ \t]*\d+\b|^[|!\s]*[Q0]\d{3,4}\b|\b[0-9a-f]{10,14}\s*$)",
        re.IGNORECASE,
    )

    GRID_NOISE_WORDS = {
        "el",
        "il",
        "kl",
        "ml",
        "al",
        "sr",
        "pr",
        "et",
        "frosar",
        "frostari",
        "rrsam",
        "enedmereaiy",
        "pweeens",
        "patmeemieveeny",
        "nereteeeenn",
        "sereemmnan",
    }

    @classmethod
    def _strip_RightColumn_actors(cls, s: str) -> str:
        """Truncates a continuation line at the first right-hand sender/recipient column match."""
        positions = []
        for pat in (cls.HOLMES_RE, cls.SUNNY_RE, cls.CHRISTIAN_RE):
            m = pat.search(s)
            if m:
                positions.append(m.start())
        if positions:
            return s[: min(positions)]
        return s

    @staticmethod
    def _clean_cellebrite_text(text: str) -> str:
        """Strips record IDs, Skype chat hashes, XML emoticons, table borders, OCR noise words, and exhibit stamps."""
        # Strip XML emoticon tags e.g. <ss type="smile">:)</ss>
        t = re.sub(r"<ss\b[^>]*>.*?</ss>", "", text, flags=re.I)
        t = re.sub(r"</?ss\b[^>]*>", "", t, flags=re.I)

        # Strip forensic record IDs (e.g. MMS-SMS_027412, MME-5MS 027424, MMSE-5MS_027435, etc.)
        t = re.sub(
            r"\b(?:Holmes_iPhone_iMessage[-_ \t]*)?(?:MMS|MME|MMSE|MMS5|MM3|MMs|MAS|MiMS|MIVS|MVS|VMS|WMS|NIMS|SMS|SIMS|5MS|S0S|SAAS|3hS|3IVS|M5)[-_ \t]*[A-Z0-9]*[-_ \t]*\d+\b",
            "",
            t,
            flags=re.I,
        )
        t = re.sub(
            r"\b(?:Holmes|Hoimes|Helmes)[-_ ]*(?:iPhone|iPhene|MacBookPro)[-_ ]*[A-Za-z0-9_-]*",
            "",
            t,
            flags=re.I,
        )

        # Strip leading 4-5 digit Skype record numbers (e.g. 0009, 0179, 0203, 00165, Q206)
        t = re.sub(r"^[|!\s~—–-]*[Q0]\d{3,4}\b", "", t)

        # Strip Skype chat ID metadata (#sunnybalwani/$eah2003;..., chat52, trailing 10-14 char hex hashes)
        t = re.sub(r"#?[a-z0-9_]+/\$[a-z0-9_]+;[0-9a-f]+", "", t, flags=re.I)
        t = re.sub(r"\bchat\d+\b.*$", "", t, flags=re.I)
        t = re.sub(
            r"(?:^|\s+)(?:a[0-9l][6b]00ab[6s]beab|5d\s*2[39]5b[bh]5[38]d[39][58]e?|1d[6eé]bb[6eé]ed[5s]ce[2l?]?|3b051789[a-z0-9]*|30051789\(?[a-z0-9]*|3051783130|[a-f0-9]{10,14})\b\??",
            " ",
            t,
            flags=re.I,
        )
        t = re.sub(r"(?:^|\s+)\b(?:0\d{2,4}|Q0\d{2})\b(?=\s+[A-Za-z0-9]|$)", " ", t)
        t = re.sub(r"\b[0-9a-f]{10,14}\b.*$", "", t, flags=re.I)

        # Strip exhibit stamps / Bates numbers / page numbers
        t = re.sub(
            r"\b(?:T[rn]ial\s+Exh\.|T[rn]al\s+Exh\.|DX|TX|Exh\.|Page\s+\d+|TS-\d+|FOIA\b|PRH_\d+|Fed\.\s*R\.).*$",
            "",
            t,
            flags=re.I,
        )
        # Strip trailing actor / phone number fragment artifacts from column 5-6 bleed
        t = re.sub(
            r"(?:\(\+\d[\d\s()-]*|\{\+\d[\d\s()-]*|\b8515\)|\b£515\b|\b55515\b|\b1\s*-5-15\b|-:li-lS|-Sié).*$",
            "",
            t,
            flags=re.I,
        )
        # Strip table bracket noise
        t = re.sub(r"\[[A-Za-z\s|~_]+\]", "", t)
        # Strip table cell noise words
        t = re.sub(
            r"\b(?:el|il|Kl|Ml|Al|SR|PR|FROSAR|FROSTARI|RRSAm|enedmereaiy|pweeens|patmeemieveeny|nereteeeenn|sereemmnan)\b",
            "",
            t,
            flags=re.I,
        )
        # Replace OCR pipe used as 'I' before space, and strip remaining table pipes/brackets
        t = re.sub(r"(?:^|(?<=\s))\|(?=\s+[a-zA-Z])", "I", t)
        t = re.sub(r"[|\[\]{}]", " ", t)
        # Clean extra whitespace and surrounding punctuation/table marks
        t = re.sub(r"\s+", " ", t).strip(" |[](){}-_~+=#.,;:")
        return t

    @classmethod
    def _is_valid_continuation(cls, line_str: str) -> bool:
        """
        Determines if an OCR line is a valid continuation of an SMS/iMessage/Skype body.
        Crucially cleans record IDs (e.g. 'MMS-SMS_009669' or '0179 ... 1d6bb6ed5ce2')
        and right-hand column actor handles (e.g. '{sunnybalwanii') first, because in
        Cellebrite PDF tables Column 1 wraps 'MMS-SMS_xxxxx' on the left and Column 6 wraps
        'sunnybalwani'/'eah2003' on the right of the second line of the same row!
        """
        s = line_str.strip()
        if not s or len(s) < 3:
            return False
        # Reject OCR table border noise lines containing multiple pipes or known grid noise tokens
        if s.count("|") >= 2:
            return False
        raw_words = [w.lower() for w in re.findall(r"\b[A-Za-z]{2,}\b", s)]
        if any(w in cls.GRID_NOISE_WORDS for w in raw_words):
            return False
        # Cannot be a new row header with device type or full dates
        if re.search(
            r"(?:Holmes_iPhone|Holmes_MacBook|Hoimes_iPhone|Helmes_iPhene|MacBookPro|Message\s+Sent|Record\s+Type)",
            s,
            re.I,
        ):
            return False
        if re.search(r"\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}", s):
            return False

        # Truncate any right-hand actor column bleed (e.g. '{sunnybalwanii' at end of line)
        s_before_actors = cls._strip_RightColumn_actors(s)
        cleaned = cls._clean_cellebrite_text(s_before_actors)
        if not cleaned or len(cleaned) < 2:
            return False

        has_rec_id = bool(cls.RECORD_ID_CONTINUATION_RE.search(s))
        words = re.findall(r"\b[A-Za-z]{2,}\b", cleaned)
        min_words = 1 if has_rec_id else 2
        if len(words) < min_words:
            return False
        return True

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
                "eah2002",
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

        # Extract Bates number from page text if not already in provenance_info
        if text and not provenance_info.get("bates"):
            bates_m = re.search(r"\b(PRH_\d+|THPFM\d+|US-REPORTS-\d+)\b", text)
            if bates_m:
                provenance_info = dict(provenance_info, bates=bates_m.group(1))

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
        filename = provenance_info.get("filename")
        bates = provenance_info.get("bates")

        lines = text.splitlines()
        pending_record = None

        def flush_pending(rec: Optional[Dict[str, Any]]) -> None:
            if not rec:
                return
            full_msg = self._clean_cellebrite_text(" ".join(rec["msg_parts"]))
            if full_msg and not is_conversational_noise(full_msg):
                it = self._build_item(
                    raw_time=rec["raw_time"],
                    text=full_msg,
                    sender=rec["sender"],
                    recipient=rec["recipient"],
                    msg_type="iMessage",
                    exhibit=exhibit,
                    page=page,
                    filename=filename,
                    bates=bates,
                )
                if it:
                    items.append(it)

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
                if pending_record:
                    pending_record["closed"] = True
                continue

            ts_match = self.TIMESTAMP_PATTERN.search(line_str)
            if ts_match and ts_match.start() < 55:
                flush_pending(pending_record)
                pending_record = None

                raw_time = ts_match.group(1).strip()
                raw_time = raw_time.replace("$", "9")
                raw_time = re.sub(r"(\d{4})(\d{1,2}:)", r"\1 \2", raw_time)

                rest = line_str[ts_match.end() :].strip()

                hm = list(self.HOLMES_RE.finditer(rest))
                sm = list(self.SUNNY_RE.finditer(rest))
                cm = list(self.CHRISTIAN_RE.finditer(rest))
                actor_positions = []
                for m in hm:
                    actor_positions.append((m.start(), "Elizabeth Holmes"))
                for m in sm:
                    actor_positions.append((m.start(), "Sunny Balwani"))
                for m in cm:
                    actor_positions.append((m.start(), "Christian Holmes"))
                actor_positions.sort(key=lambda x: x[0])

                if actor_positions:
                    first_actor_idx, sender = actor_positions[0]
                    msg_part = rest[:first_actor_idx].strip(" |[](){}-_")
                    # Check if a second distinct actor appears after sender on the same line
                    second_actors = [a for _, a in actor_positions[1:] if a != sender]
                    if second_actors:
                        recipient = second_actors[0]
                    else:
                        recipient = (
                            "Sunny Balwani"
                            if sender == "Elizabeth Holmes"
                            else "Elizabeth Holmes"
                        )
                else:
                    msg_part = rest.strip(" |[](){}-_")
                    sender = "Elizabeth Holmes"
                    recipient = "Sunny Balwani"

                clean_part = self._clean_cellebrite_text(msg_part)
                pending_record = {
                    "raw_time": raw_time,
                    "sender": sender,
                    "recipient": recipient,
                    "msg_parts": [clean_part] if clean_part else [],
                    "seen_record_id": False,
                    "closed": False,
                }
            elif pending_record is not None and not pending_record["closed"]:
                has_rec_id = bool(self.RECORD_ID_CONTINUATION_RE.search(line_str))
                if has_rec_id and pending_record["seen_record_id"]:
                    # A second record ID without a recognized timestamp means a new row whose timestamp failed OCR;
                    # close the current record so the new row's text never bleeds into the previous record!
                    pending_record["closed"] = True
                    continue

                if self._is_valid_continuation(line_str):
                    s_before_actors = self._strip_RightColumn_actors(line_str)
                    clean_cont = self._clean_cellebrite_text(s_before_actors)
                    if clean_cont:
                        pending_record["msg_parts"].append(clean_cont)
                    if has_rec_id:
                        pending_record["seen_record_id"] = True
                else:
                    if has_rec_id:
                        pending_record["seen_record_id"] = True
                    else:
                        pending_record["closed"] = True

        flush_pending(pending_record)
        return items

    def _parse_from_tables(
        self,
        tables: List[List[List[str | None]]],
        provenance_info: Dict[str, Any],
    ) -> List[TrialEvidenceItem]:
        items: List[TrialEvidenceItem] = []
        exhibit = provenance_info.get("exhibit", "Trial Exh. Unknown")
        page = provenance_info.get("page", 1)
        filename = provenance_info.get("filename")
        bates = provenance_info.get("bates")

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

                clean_text = self._clean_cellebrite_text(text_val)
                if not clean_text or is_conversational_noise(clean_text):
                    continue

                item = self._build_item(
                    raw_time=date_val,
                    text=clean_text,
                    sender=sender_val,
                    recipient=recip_val,
                    msg_type=type_val,
                    exhibit=exhibit,
                    page=page,
                    filename=filename,
                    bates=bates,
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
        filename = provenance_info.get("filename")
        bates = provenance_info.get("bates")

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
                    full_text = self._clean_cellebrite_text(" ".join(current_text_lines))
                    if full_text and not is_conversational_noise(full_text):
                        item = self._build_item(
                            raw_time=current_time,
                            text=full_text,
                            sender=current_sender,
                            recipient=current_recipient,
                            msg_type="iMessage",
                            exhibit=exhibit,
                            page=page,
                            filename=filename,
                            bates=bates,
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

                clean_text = self._clean_cellebrite_text(match.group(3))
                if clean_text:
                    current_text_lines.append(clean_text)
            else:
                ts_match = self.TIMESTAMP_PATTERN.match(line_str)
                if ts_match:
                    if current_time and current_text_lines:
                        full_text = self._clean_cellebrite_text(" ".join(current_text_lines))
                        if full_text and not is_conversational_noise(full_text):
                            item = self._build_item(
                                raw_time=current_time,
                                text=full_text,
                                sender=current_sender,
                                recipient=current_recipient,
                                msg_type="iMessage",
                                exhibit=exhibit,
                                page=page,
                                filename=filename,
                                bates=bates,
                            )
                            if item:
                                items.append(item)
                        current_text_lines = []
                    current_time = ts_match.group(1).strip()
                    remainder = line_str[ts_match.end() :].strip()
                    clean_rem = self._clean_cellebrite_text(remainder)
                    if clean_rem:
                        current_text_lines.append(clean_rem)
                elif current_time:
                    if self._is_valid_continuation(line_str):
                        s_before_actors = self._strip_RightColumn_actors(line_str)
                        clean_line = self._clean_cellebrite_text(s_before_actors)
                        if clean_line:
                            current_text_lines.append(clean_line)

        if current_time and current_text_lines:
            full_text = self._clean_cellebrite_text(" ".join(current_text_lines))
            if full_text and not is_conversational_noise(full_text):
                item = self._build_item(
                    raw_time=current_time,
                    text=full_text,
                    sender=current_sender,
                    recipient=current_recipient,
                    msg_type="iMessage",
                    exhibit=exhibit,
                    page=page,
                    filename=filename,
                    bates=bates,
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
        filename: Optional[str] = None,
        bates: Optional[str] = None,
    ) -> Optional[TrialEvidenceItem]:
        clean_text = self._clean_cellebrite_text(text)
        if not clean_text or is_conversational_noise(clean_text):
            return None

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
        track = classify_track(clean_text, channel)
        quote = extract_key_quote(clean_text)
        title = generate_title(norm_sender, norm_recipients, clean_text, channel)
        tags = extract_tags(clean_text)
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
            provenance=Provenance(
                exhibit=exhibit,
                page=page,
                bates=bates,
                filename=filename,
            ),
            tags=tags,
        )
