"""Canonical actor normalization and classification helpers for Theranos trial evidence."""

from __future__ import annotations

import re
from typing import List
from theranos_parser.models import ChannelType, TrackType

ACTOR_CANONICAL_MAP = {
    "elizabeth holmes": "Elizabeth Holmes",
    "elizabeth": "Elizabeth Holmes",
    "eh": "Elizabeth Holmes",
    "eholmes": "Elizabeth Holmes",
    "eah2003": "Elizabeth Holmes",
    "eah 2003": "Elizabeth Holmes",
    "eah2002": "Elizabeth Holmes",
    "eholmes@theranos.com": "Elizabeth Holmes",
    "ramesh balwani": "Sunny Balwani",
    'ramesh "sunny" balwani': "Sunny Balwani",
    "ramesh sunny balwani": "Sunny Balwani",
    "sunny balwani": "Sunny Balwani",
    "sunny": "Sunny Balwani",
    "sb": "Sunny Balwani",
    "sunnybalwani": "Sunny Balwani",
    "sbalwani@theranos.com": "Sunny Balwani",
    "erika cheung": "Erika Cheung",
    "echeung@theranos.com": "Erika Cheung",
    "tyler shultz": "Tyler Shultz",
    "adam rosendorff": "Dr. Adam Rosendorff",
    "dr. adam rosendorff": "Dr. Adam Rosendorff",
    "arosendorff@theranos.com": "Dr. Adam Rosendorff",
    "daniel young": "Daniel Young",
    "dyoung@theranos.com": "Daniel Young",
    "ed ku": "Ed Ku",
    "eku@theranos.com": "Ed Ku",
    "christian holmes": "Christian Holmes",
    "cholmes@theranos.com": "Christian Holmes",
    "sukhdev bainiwal": "Sukhdev Bainiwal",
    "sbainiwal@theranos.com": "Sukhdev Bainiwal",
    "channing robertson": "Channing Robertson",
    "george shultz": "George Shultz",
    "henry kissinger": "Henry Kissinger",
    "james mattis": "General James Mattis",
    "general james mattis": "General James Mattis",
    "gen. james mattis": "General James Mattis",
    "gary roughead": "Gary Roughead",
    "dick kovacevich": "Dick M Kovacevich",
    "dick m kovacevich": "Dick M Kovacevich",
    "richard kovacevich": "Dick M Kovacevich",
    "william perry": "William J. Perry",
    "william j. perry": "William J. Perry",
    "william foege": "William Foege",
    "sam nunn": "Sam Nunn",
    "david boies": "David Boies",
    "john carreyrou": "John Carreyrou",
    "steve burd": "Steve Burd",
    "ian gibbons": "Ian Gibbons",
    "danise yam": "Danise Yam",
    "dyam@theranos.com": "Danise Yam",
    "donald tschirhart": "Dr. Donald Tschirhart",
    "dr. donald tschirhart": "Dr. Donald Tschirhart",
    "patty haworth": "Patty Haworth",
    "surekha gangakhedkar": "Surekha Gangakhedkar",
    "laura fogelman": "Laura Fogelman",
    "sharada sivaraman": "Sharada Sivaraman",
    "jeffrey blickman": "Jeffrey Blickman",
    "arun mantena": "Arun Mantena",
    "scott marmer": "Scott Marmer",
    "cms": "CMS / FDA Regulators",
    "fda": "CMS / FDA Regulators",
    "walgreens": "Walgreens Executive Team",
    "safeway": "Safeway Executive Team",
    "board of directors": "Theranos Board of Directors",
}


def normalize_actor_name(raw_name: str) -> str:
    """Normalizes actor names, handles, and email addresses into canonical identities."""
    if not raw_name:
        return "Unknown"

    s = re.sub(r"<[^>]+>", "", raw_name)
    s = re.sub(r"\([^)]+\)", "", s)
    s = re.sub(r"\[[^\]]+\]", "", s)
    s = re.sub(r"['\"“”‘’]", "", s)
    s = re.sub(r"\s+", " ", s).strip(" ,;:-/\\|")

    lower = s.lower()
    if lower in ACTOR_CANONICAL_MAP:
        return ACTOR_CANONICAL_MAP[lower]

    for key, canonical in ACTOR_CANONICAL_MAP.items():
        if len(key) > 3 and key in lower:
            return canonical

    if "@" in s:
        local = s.split("@")[0].replace(".", " ").replace("_", " ")
        if local.lower() in ACTOR_CANONICAL_MAP:
            return ACTOR_CANONICAL_MAP[local.lower()]
        return local.title()

    if "," in s:
        parts = [p.strip() for p in s.split(",") if p.strip()]
        if len(parts) == 2 and all(len(p.split()) <= 2 for p in parts):
            reordered = f"{parts[1]} {parts[0]}"
            if reordered.lower() in ACTOR_CANONICAL_MAP:
                return ACTOR_CANONICAL_MAP[reordered.lower()]
            return reordered

    return s if s else "Unknown"


def normalize_recipient_list(raw_recipients: str | List[str]) -> List[str]:
    """Splits and normalizes a list or semicolon/comma-separated string of recipients."""
    if isinstance(raw_recipients, list):
        parts = raw_recipients
    else:
        cleaned = re.sub(r"([A-Za-z]+),\s*([A-Za-z]+)(?=\s*[;<]|$)", r"\2 \1", raw_recipients)
        parts = re.split(r"[;,\n]+", cleaned)

    seen = set()
    normalized = []
    for p in parts:
        p_clean = p.strip()
        if not p_clean:
            continue
        norm = normalize_actor_name(p_clean)
        if norm and norm != "Unknown" and norm not in seen:
            seen.add(norm)
            normalized.append(norm)
    return normalized


def classify_track(
    text: str,
    channel: ChannelType,
    from_actor: str = "",
    to_actors: List[str] | None = None,
) -> TrackType:
    """Fallback track classification when not explicitly provided."""
    combined = f"{text} {from_actor} {' '.join(to_actors or [])}".lower()
    if any(k in combined for k in ("fda", "cms", "clia", "483", "inspection", "proficiency")):
        return TrackType.REGULATORY
    if channel == ChannelType.NEWS or any(
        k in combined for k in ("board of directors", "investor", "walgreens", "safeway", "press release")
    ):
        return TrackType.PUBLIC_REPRESENTATION
    return TrackType.PRIVATE_REALITY


def extract_tags(text: str, channel: ChannelType) -> List[str]:
    """Extracts standard categorization tags based on exhibit content."""
    tags = {channel.value}
    lower = text.lower()
    keyword_tags = {
        "edison": "edison",
        "minilab": "minilab",
        "siemens": "siemens",
        "advia": "siemens",
        "validation": "validation",
        "walgreens": "walgreens",
        "safeway": "safeway",
        "fda": "fda",
        "cms": "cms",
        "clia": "clia",
        "cash": "finances",
        "revenue": "finances",
        "investor": "investors",
        "valuation": "valuation",
        "board": "board",
        "carreyrou": "media",
        "wsj": "media",
    }
    for kw, tag in keyword_tags.items():
        if kw in lower:
            tags.add(tag)
    return sorted(tags)
