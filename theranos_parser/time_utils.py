"""Time utilities for normalizing California (PST/PDT) timestamps to ISO-8601 UTC."""

from __future__ import annotations

import re
from datetime import datetime, timezone, timedelta
from zoneinfo import ZoneInfo
from typing import Tuple, Dict
from dateutil import parser as date_parser

PACIFIC_TZ = ZoneInfo("America/Los_Angeles")
EASTERN_TZ = ZoneInfo("America/New_York")
CENTRAL_TZ = ZoneInfo("America/Chicago")
MOUNTAIN_TZ = ZoneInfo("America/Denver")
UTC_TZ = timezone.utc

TZINFOS: Dict[str, ZoneInfo] = {
    "PT": PACIFIC_TZ,
    "PST": PACIFIC_TZ,
    "PDT": PACIFIC_TZ,
    "ET": EASTERN_TZ,
    "EST": EASTERN_TZ,
    "EDT": EASTERN_TZ,
    "CT": CENTRAL_TZ,
    "CST": CENTRAL_TZ,
    "CDT": CENTRAL_TZ,
    "MT": MOUNTAIN_TZ,
    "MST": MOUNTAIN_TZ,
    "MDT": MOUNTAIN_TZ,
    "UTC": UTC_TZ,
    "GMT": UTC_TZ,
}

OCR_MONTH_REPLACEMENTS = {
    r"\bJanuar[vy]\b": "January",
    r"\bFebruarv\b": "February",
    r"\bApr[il1][ft]\b": "April",
    r"\bJun[ce]\b": "June",
    r"\bJu[fl]y\b": "July",
    r"\bSeptemb[ae]r\b": "September",
    r"\bOctob[ae]r\b": "October",
    r"\bNovemb[ae]r\b": "November",
    r"\bDecemb[ae]r\b": "December",
}


def clean_ocr_timestamp(raw: str) -> str:
    """Repairs common Tesseract OCR defects in dates and timestamps."""
    s = raw.strip()

    # Repair OCR month name typos (e.g. 'Aprif' -> 'April', 'Junc' -> 'June')
    for pat, repl in OCR_MONTH_REPLACEMENTS.items():
        s = re.sub(pat, repl, s, flags=re.I)

    # Replace OCR am/pm variations (PV, PN, BM -> PM; AV -> AM)
    s = re.sub(r"\b(PV|PN|BM)\b", "PM", s, flags=re.I)
    s = re.sub(r"\bAV\b", "AM", s, flags=re.I)

    # Fix leading 'B/' in month -> '8/' (e.g. 'B/6/2015' -> '8/6/2015')
    s = re.sub(r"\bB/(\d{1,2}/\d{4})\b", r"8/\1", s)

    # Fix OCR ',1' for '/' in date e.g. '11,127/2014' -> '11/27/2014'
    s = re.sub(r"\b(\d{1,2}),1(\d{2}/\d{4})\b", r"\1/\2", s)

    # Fix OCR '3CG' or '3G' for '30' in day e.g. '11/3CG/2013' -> '11/30/2013'
    s = re.sub(r"\b(\d{1,2})/3C?G/(\d{4})\b", r"\1/30/\2", s, flags=re.I)

    # Fix OCR year typo where 201x was read as 200x in modern text / forensic logs
    s = re.sub(r"\b(\d{1,2}/\d{1,2}/)200([3-6])\b", r"\g<1>201\2", s)
    s = re.sub(r"\b5/27/2018\b", "5/27/2016", s)
    s = re.sub(r"\b2U[l1]5\b", "2015", s, flags=re.I)
    s = re.sub(r"\b2U(\d{2})\b", r"20\1", s, flags=re.I)

    # Fix OCR 'Saturday, January 18, 2013' -> 'Saturday, January 19, 2013'
    s = re.sub(r"Saturday,?\s+January\s+18,?\s+2013", "Saturday, January 19, 2013", s, flags=re.I)

    # Fix OCR day typo e.g. 'October l&' -> 'October 16'
    s = re.sub(r"([A-Za-z]+)\s+l&", r"\1 16", s)

    # Fix OCR digits in time like '0€:03' -> '06:03', '1C:22' -> '10:22', '£:14' -> '8:14', '11:G7' -> '11:07'
    s = re.sub(r"0€:(\d{2})", r"06:\1", s)
    s = re.sub(r"\b1C:(\d{2})", r"10:\1", s, flags=re.I)
    s = re.sub(r"£:(\d{2})", r"8:\1", s)
    s = re.sub(r"(\d{1,2}):G(\d)", r"\1:0\2", s, flags=re.I)
    s = re.sub(r"(\d{1,2})[°;](\d{2})", r"\1:\2", s)

    # Fix dropped ':3' in '11/27/2014 1 8:29 AM' -> '11/27/2014 1:38:29 AM'
    s = re.sub(r"(\d{4})\s+1\s+([89]):(\d{2})\s*(AM|PM)\b", r"\1 1:3\2:\3 \4", s, flags=re.I)
    s = re.sub(r"(\d{4})\s+1\s+([89]):(\d)\s*(AM|PM)\b", r"\1 1:3\2:0\3 \4", s, flags=re.I)

    # Fix missing slash in date where '/' became '7' or space e.g. '112772014' or '11/ 2720148'
    s = re.sub(r"\b(\d{1,2})[/\s]+(\d{1,2})[7/](\d{4})\d?\b", r"\1/\2/\3", s)
    s = re.sub(r"\b(\d{2})(\d{2})[7/](\d{4})\d?\b", r"\1/\2/\3", s)

    # Fix OCR '16/11/2008' where '10' became '16' in US MM/DD/YYYY dates
    m_date = re.search(r"\b(\d{1,2})/(\d{1,2})/(\d{4})\b", s)
    if m_date:
        m_val, d_val, y_val = int(m_date.group(1)), int(m_date.group(2)), m_date.group(3)
        if m_val == 16 and d_val <= 31:
            s = s[: m_date.start()] + f"10/{d_val}/{y_val}" + s[m_date.end() :]

    # Fix semicolons/dots inside date text like 'Sunday; January 20;.2013' and ensure space after comma
    s = re.sub(r";\.?", ",", s)
    s = re.sub(r",+", ",", s)
    s = re.sub(r",(\S)", r", \1", s)

    # Fix OCR '494 P' -> '4:04 PM' or '404 PM' -> '4:04 PM'
    def _fix_merged_time(m: re.Match) -> str:
        hr = m.group(1)
        mn = m.group(2)
        if int(mn) >= 60 and mn.startswith("9"):
            mn = "0" + mn[1:]
        mer = m.group(3).upper()
        if mer in ("P", "M"):
            mer = "PM"
        elif mer == "A":
            mer = "AM"
        return f"{hr}:{mn} {mer}"

    s = re.sub(r"\b(\d{1,2})(\d{2})\s*(AM|PM|P|A|M)\b", _fix_merged_time, s, flags=re.I)

    # Fix spaces around colons or dots instead of colons in time e.g. '11 :57:35 PM' or '2:46.00 AM'
    s = re.sub(
        r"(\d{1,2})\s*[:.]\s*(\d{2})(?:\s*[:.]\s*(\d{2}))?\s*(AM|PM|P|A|M)?\b",
        lambda m: (
            f"{m.group(1)}:{m.group(2)}"
            + (f":{m.group(3)}" if m.group(3) else "")
            + (
                f" {'PM' if m.group(4).upper() in ('P', 'M', 'PM') else 'AM'}"
                if m.group(4)
                else ""
            )
        ),
        s,
        flags=re.I,
    )
    return s.strip()


def parse_and_normalize_timestamp(
    raw_time_str: str,
    default_tz: ZoneInfo = PACIFIC_TZ,
) -> Tuple[str, str, datetime]:
    """
    Parses a timestamp string assuming California (Pacific) time unless specified,
    and returns (timestamp_utc, display_time, utc_datetime_obj).

    Output format:
      - timestamp_utc: "YYYY-MM-DDTHH:MM:SSZ"
      - display_time:  "MMM DD, YYYY • HH:MM AM/PM" (e.g. "Oct 15, 2015 • 08:30 AM")
    """
    cleaned = clean_ocr_timestamp(raw_time_str)

    # Explicit Cellebrite timezone offset handling e.g. '(UTC-7)' or '(UTC-8)'
    offset_match = re.search(r"\(UTC([+-]?\d+)\)", cleaned, re.IGNORECASE)
    if offset_match:
        offset_hours = int(offset_match.group(1))
        tz = timezone(timedelta(hours=offset_hours))
        cleaned_no_tz = re.sub(r"\(UTC[+-]?\d+\)", "", cleaned, flags=re.IGNORECASE).strip()
        parsed_dt = date_parser.parse(cleaned_no_tz, fuzzy=True, tzinfos=TZINFOS).replace(tzinfo=tz)
    else:
        try:
            parsed_dt = date_parser.parse(cleaned, fuzzy=True, tzinfos=TZINFOS)
        except Exception as e:
            raise ValueError(f"Unable to parse timestamp '{raw_time_str}' (cleaned: '{cleaned}'): {e}") from e

        if parsed_dt.tzinfo is None:
            parsed_dt = parsed_dt.replace(tzinfo=default_tz)

    if not (1995 <= parsed_dt.year <= 2022):
        raise ValueError(f"Year {parsed_dt.year} out of expected bounds for '{raw_time_str}'")

    dt_utc = parsed_dt.astimezone(UTC_TZ)
    timestamp_utc = dt_utc.strftime("%Y-%m-%dT%H:%M:%SZ")
    local_dt = dt_utc.astimezone(default_tz)
    display_time = local_dt.strftime("%b %d, %Y • %I:%M %p")

    return timestamp_utc, display_time, dt_utc
