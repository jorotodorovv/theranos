"""Heuristic classification and enrichment for Theranos trial evidence."""

from __future__ import annotations

import re
from typing import List, Optional, Tuple
from theranos_parser.models import ChannelType, TrackType

# Known key figures in the Theranos trials and OCR variations
ACTOR_CANONICAL_MAP = {
    "elizabeth holmes": "Elizabeth Holmes",
    "elizabeth": "Elizabeth Holmes",
    "eh": "Elizabeth Holmes",
    "eholmes": "Elizabeth Holmes",
    "eah2003": "Elizabeth Holmes",
    "€ah2003": "Elizabeth Holmes",
    "€2h2003": "Elizabeth Holmes",
    "blizabeth holmes": "Elizabeth Holmes",
    "bizabeth holmes": "Elizabeth Holmes",
    "eiizabeth holmes": "Elizabeth Holmes",
    "elizabeth halmes": "Elizabeth Holmes",
    "eholmes@theranos.com": "Elizabeth Holmes",
    "ramesh balwani": "Sunny Balwani",
    "ramesh \"sunny\" balwani": "Sunny Balwani",
    "sunny balwani": "Sunny Balwani",
    "sunny": "Sunny Balwani",
    "sb": "Sunny Balwani",
    "sunnybalwani": "Sunny Balwani",
    "sunnybaiwani": "Sunny Balwani",
    "sunnybalwan|": "Sunny Balwani",
    "sunny balwan": "Sunny Balwani",
    "isunnybalwani": "Sunny Balwani",
    "sbalwani@theranos.com": "Sunny Balwani",
    "erika cheung": "Erika Cheung",
    "tyler shultz": "Tyler Shultz",
    "adam rosendorff": "Dr. Adam Rosendorff",
    "arosendorff@theranos.com": "Dr. Adam Rosendorff",
    "daniel young": "Daniel Young",
    "ed ku": "Ed Ku",
    "surekha gangakhedkar": "Surekha Gangakhedkar",
    "mark roache": "Mark Roache",
    "channing robertson": "Channing Robertson",
    "david boies": "David Boies",
    "john carreyrou": "John Carreyrou",
    "joseph rago": "Joseph Rago",
    "steve burd": "Steve Burd",
    "christian holmes": "Christian Holmes",
    "james mattis": "General James Mattis",
    "george shultz": "George Shultz",
}

# Damning or pivotal phrases in Theranos trial transcripts
DAMNING_PHRASE_PATTERNS = [
    re.compile(r"([^.?!;]*\b(dilut(ed?|ion)|siemens|normandy|advia|fake|faking|pray|prayer|bullshit|hide|hiding|destroy|deleted?|whistleblower|inaccurat(e|y)|fail(ed|ing)?\s+qc|void(ed)?\s+results?)\b[^.?!;]*)", re.IGNORECASE),
    re.compile(r"([^.?!;]*\b(fda|cms|clia|inspection|audit|deficienc(y|ies)|form\s+483|warning\s+letter|subpoena)\b[^.?!;]*)", re.IGNORECASE),
    re.compile(r"([^.?!;]*\b(not\s+ready|don't\s+have|never\s+tested|cannot\s+do|impossible|fabricat(ed?|ion)|fingerstick|missed\s+deadlines?|daunting|obstacles?|surprises?)\b[^.?!;]*)", re.IGNORECASE),
]

REGULATORY_KEYWORDS = [
    "cms", "fda", "clia", "audit", "inspection", "inspector", "deficiency",
    "deficiencies", "form 483", "warning letter", "proficiency",
    "sanctions", "compliance", "regulatory", "validation report",
]

PUBLIC_KEYWORDS = [
    "wsj", "wall street journal", "press", "carreyrou", "article",
    "fortune", "walgreens launch", "safeway", "announcement",
    "interview", "tedmed", "investor", "valuation", "shares", "pitch",
    "board meeting", "presentation", "public",
]

TAG_KEYWORDS = {
    "walgreens": "walgreens",
    "safeway": "safeway",
    "siemens": "siemens",
    "advia": "advia",
    "edison": "edison",
    "minilab": "minilab",
    "normandy": "normandy",
    "dilution": "dilution",
    "qc": "qc-failure",
    "quality control": "qc-failure",
    "cms": "cms",
    "fda": "fda",
    "clia": "clia",
    "audit": "audit",
    "carreyrou": "carreyrou",
    "investor": "investors",
    "board": "board",
    "whistleblower": "whistleblower",
    "accuracy": "accuracy-issues",
    "proficiency": "proficiency-testing",
    "fingerstick": "fingerstick-claims",
    "skype": "skype",
    "relationship": "personal-relationship",
}


def normalize_actor_name(raw_name: str) -> str:
    """Normalize names and email handles to canonical trial names."""
    if not raw_name:
        return "Unknown"
    cleaned = raw_name.strip()

    # Extract bracketed email if present e.g. "Dr. Adam Rosendorff <arosendorff@theranos.com>"
    email_bracket = re.search(r"<([^>]+)>", cleaned)
    if email_bracket:
        email = email_bracket.group(1).strip().lower()
        if email in ACTOR_CANONICAL_MAP:
            return ACTOR_CANONICAL_MAP[email]
        cleaned = re.sub(r"<[^>]+>", "", cleaned).strip()

    # Strip mailto annotations
    cleaned = re.sub(r"\[mailto:[^\]]+\]", "", cleaned, flags=re.IGNORECASE)

    # Strip quotes, brackets, and extraneous OCR noise
    cleaned = re.sub(r'["\'<>|]', '', cleaned).strip()
    lower = cleaned.lower()
    return ACTOR_CANONICAL_MAP.get(lower, cleaned)


def normalize_recipient_list(raw_recipients: List[str] | str) -> List[str]:
    """Normalize a list of recipient names or emails."""
    if isinstance(raw_recipients, str):
        parts = re.split(r"[,;]+", raw_recipients)
    else:
        parts = raw_recipients

    normalized = []
    for p in parts:
        item = p.strip()
        if item:
            normalized.append(normalize_actor_name(item))
    return normalized or ["Unknown"]


def classify_track(text: str, channel: ChannelType) -> TrackType:
    """Classify into regulatory, public_representation, or private_reality."""
    lower = text.lower()

    if channel == ChannelType.NEWS:
        # News articles are public representation by definition unless strictly reproducing a regulatory notice
        if "warning letter" in lower or "form 483" in lower:
            return TrackType.REGULATORY
        return TrackType.PUBLIC_REPRESENTATION

    # Regulatory signals with word boundary checks
    for k in REGULATORY_KEYWORDS:
        if re.search(r"\b" + re.escape(k) + r"\b", lower):
            return TrackType.REGULATORY

    # Public statements, press, or public outreach
    for k in PUBLIC_KEYWORDS:
        if re.search(r"\b" + re.escape(k) + r"\b", lower):
            return TrackType.PUBLIC_REPRESENTATION

    # Internal communications (iMessage, Skype, internal email threads) default to private reality
    return TrackType.PRIVATE_REALITY


def extract_key_quote(text: str) -> Optional[str]:
    """Extract a single damning or pivotal quote sentence, or None."""
    if not text:
        return None

    # Search for patterns
    for pat in DAMNING_PHRASE_PATTERNS:
        match = pat.search(text)
        if match:
            candidate = match.group(1).strip()
            # Clean up leading/trailing quotes, pipes, underscores
            candidate = re.sub(r'^[\s"\'_|\(\[]+|[\s"\'_|\)\]]+$', '', candidate).strip()
            if len(candidate) > 10 and len(candidate.split()) >= 3:
                return candidate

    # If short and punchy overall message (e.g. 5 to 25 words)
    words = text.split()
    if 4 <= len(words) <= 30:
        cleaned = re.sub(r'^[\s"\'_|\(\[]+|[\s"\'_|\)\]]+$', '', text).strip()
        return cleaned

    return None


def generate_title(
    from_actor: str,
    to_actors: List[str],
    text: str,
    channel: ChannelType,
) -> str:
    """Generate a concise 3-6 word summary title."""
    sender_first = from_actor.split()[-1] if from_actor else "Sender"

    # Specific subject extraction if text starts with Subject:
    subj_match = re.search(r"Subject:\s*(.+)", text, re.IGNORECASE)
    if subj_match:
        subj = subj_match.group(1).strip()
        clean_subj = re.sub(r"^(re|fwd):\s*", "", subj, flags=re.IGNORECASE).strip()
        words = clean_subj.split()
        if 3 <= len(words) <= 6:
            return " ".join(words)
        elif len(words) > 6:
            return " ".join(words[:5])

    lower = text.lower()
    if "fingerstick" in lower:
        return f"{sender_first} Questions Public Fingerstick Claims"
    if "dilut" in lower:
        return f"{sender_first} Details Sample Dilution Protocol"
    if "siemens" in lower:
        return f"{sender_first} Discusses Siemens Analyzer Modifications"
    if "fda" in lower or "form 483" in lower:
        return f"{sender_first} Addresses FDA Inspection Concerns"
    if "cms" in lower:
        return f"{sender_first} Reviews CMS Lab Deficiencies"
    if "walgreens" in lower:
        return f"{sender_first} Coordinates Walgreens Store Rollout"
    if "carreyrou" in lower or "wsj" in lower:
        return f"{sender_first} Responds to WSJ Inquiry"
    if "pray" in lower:
        return f"{sender_first} Expresses Desperation Over Lab"
    if "qc" in lower or "quality control" in lower:
        return f"{sender_first} Confronts Quality Control Failure"
    if channel == ChannelType.IMESSAGE:
        return f"{sender_first} Sends Internal Text Update"
    if channel == ChannelType.EMAIL:
        return f"{sender_first} Sends Internal Email Thread"
    if channel == ChannelType.NEWS:
        return "Media Report on Theranos Technology"

    # Default fallback: 3-5 words
    words = [w for w in text.split() if len(w) > 2]
    if len(words) >= 4:
        return f"{sender_first}: " + " ".join(words[:4])
    return f"{sender_first} Communication on Operations"


def extract_tags(text: str) -> List[str]:
    """Extract relevant categorization tags."""
    lower = text.lower()
    tags = []
    for kw, tag in TAG_KEYWORDS.items():
        if re.search(r"\b" + re.escape(kw) + r"\b", lower) and tag not in tags:
            tags.append(tag)
    return tags
