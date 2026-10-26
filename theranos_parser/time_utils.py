"""Time utilities for normalizing California (PST/PDT) timestamps to ISO-8601 UTC."""

from __future__ import annotations

import re
from datetime import datetime, timezone, timedelta
from zoneinfo import ZoneInfo
from typing import Tuple, Optional
from dateutil import parser as date_parser

PACIFIC_TZ = ZoneInfo("America/Los_Angeles")
UTC_TZ = timezone.utc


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
    cleaned = raw_time_str.strip()

    # Explicit Cellebrite timezone offset handling e.g. '(UTC-7)' or '(UTC-8)'
    offset_match = re.search(r"\(UTC([+-]?\d+)\)", cleaned, re.IGNORECASE)
    if offset_match:
        offset_hours = int(offset_match.group(1))
        tz = timezone(timedelta(hours=offset_hours))
        cleaned_no_tz = re.sub(r"\(UTC[+-]?\d+\)", "", cleaned, flags=re.IGNORECASE).strip()
        parsed_dt = date_parser.parse(cleaned_no_tz, fuzzy=True).replace(tzinfo=tz)
    else:
        try:
            parsed_dt = date_parser.parse(cleaned, fuzzy=True)
        except Exception as e:
            raise ValueError(f"Unable to parse timestamp '{raw_time_str}': {e}") from e

        # If naive (no timezone attached), localize to Pacific timezone
        if parsed_dt.tzinfo is None:
            parsed_dt = parsed_dt.replace(tzinfo=default_tz)

    # Convert to UTC
    dt_utc = parsed_dt.astimezone(UTC_TZ)

    # Format ISO-8601 UTC string: YYYY-MM-DDTHH:MM:SSZ
    timestamp_utc = dt_utc.strftime("%Y-%m-%dT%H:%M:%SZ")

    # Format display time: MMM DD, YYYY • HH:MM AM/PM
    # Formatted in Pacific local context
    local_dt = dt_utc.astimezone(default_tz)
    display_time = local_dt.strftime("%b %d, %Y • %I:%M %p")

    return timestamp_utc, display_time, dt_utc
