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
    "efizabeth holmes": "Elizabeth Holmes",
    "elizabeth halmes": "Elizabeth Holmes",
    "elizabeth helmes": "Elizabeth Holmes",
    "elizabeth hoimes": "Elizabeth Holmes",
    "elizabsth holmes": "Elizabeth Holmes",
    "eholmes@theranos.com": "Elizabeth Holmes",
    "eholmes@theranas.com": "Elizabeth Holmes",
    "ramesh balwani": "Sunny Balwani",
    "ramesh \"sunny\" balwani": "Sunny Balwani",
    "sunny balwani": "Sunny Balwani",
    "sunny": "Sunny Balwani",
    "sb": "Sunny Balwani",
    "sunnybalwani": "Sunny Balwani",
    "sunnybaiwani": "Sunny Balwani",
    "sunnybalwan|": "Sunny Balwani",
    "sunny balwan": "Sunny Balwani",
    "sonny balwan": "Sunny Balwani",
    "sanny balwani": "Sunny Balwani",
    "isunnybalwani": "Sunny Balwani",
    "sbalwani@theranos.com": "Sunny Balwani",
    "erika cheung": "Erika Cheung",
    "tyler shultz": "Tyler Shultz",
    "tyler shuitz": "Tyler Shultz",
    "adam rosendorff": "Dr. Adam Rosendorff",
    "arosendorff@theranos.com": "Dr. Adam Rosendorff",
    "daniel young": "Daniel Young",
    "danief young": "Daniel Young",
    "ed ku": "Ed Ku",
    "surekha gangakhedkar": "Surekha Gangakhedkar",
    "ian gibbons": "Ian Gibbons",
    "lan gibbons": "Ian Gibbons",
    "lan": "Ian Gibbons",
    "gary frenzel": "Gary Frenzel",
    "danise yam": "Danise Yam",
    "dvam@theranos.com": "Danise Yam",
    "dyam@theranos.com": "Danise Yam",
    "sharada sivaraman": "Sharada Sivaraman",
    "jared oleary": "Jared O'Leary",
    "jared o'leary": "Jared O'Leary",
    "daniel edlin": "Daniel Edlin",
    "daniel": "Daniel Edlin",
    "dedlin@theranos.com": "Daniel Edlin",
    "susan digiaimo": "Susan DiGiaimo",
    "susan digiaime": "Susan DiGiaimo",
    "kingshuk das": "Dr. Kingshuk Das",
    "donald tschirhart": "Dr. Donald Tschirhart",
    "patty haworth": "Patty Haworth",
    "mahesh raju": "Mahesh Raju",
    "joe ahdoot": "Joe Ahdoot",
    "loe ahdoot": "Joe Ahdoot",
    "loe ahdeot": "Joe Ahdoot",
    "mark roache": "Mark Roache",
    "channing robertson": "Channing Robertson",
    "david boies": "David Boies",
    "john carreyrou": "John Carreyrou",
    "joseph rago": "Joseph Rago",
    "steve burd": "Steve Burd",
    "steve burd - s": "Steve Burd",
    "steve burd . s": "Steve Burd",
    "steve.burd3@safeway.com": "Steve Burd",
    "liz.megowan@safeway.com": "Liz Megowan",
    "christian holmes": "Christian Holmes",
    "christian helmes": "Christian Holmes",
    "james mattis": "General James Mattis",
    "jim mattis": "General James Mattis",
    "george shultz": "George Shultz",
    "riley bechtel": "Riley Bechtel",
    "bechtel, riley rileyb@": "Riley Bechtel",
    "rileyb@": "Riley Bechtel",
    "groughead@": "Gary Roughead",
    "rouchead@": "Gary Roughead",
    "roughead@": "Gary Roughead",
    "wjperry@": "William J. Perry",
    "kovacedm@": "Dick M Kovacevich",
    "dick m kovacevich": "Dick M Kovacevich",
    "arun mantena": "Arun Mantena",
    "arun": "Arun Mantena",
    "arun.mantena@aranca.com": "Arun Mantena",
    "manish.goyal@aranca.com": "Manish Goyal",
    "manish.goval@aranca.com": "Manish Goyal",
    "bharat.ramnani@aranca.com": "Bharat Ramnani",
    "nelson.n.rhodes@gsk.com": "Nelson Rhodes",
    "derek.j.nunez@gsk.com": "Derek Nunez",
    "rebecca.j.hodge@gsk.com": "Rebecca Hodge",
    "robert.l.dobbins@gsk.com": "Robert Dobbins",
    "constance.cullen@spcorp.com": "Constance Cullen",
    "pr@theranos.com": "Theranos PR",
    "pr distribution@theranos.com": "Theranos PR",
    "ron shinkman . com": "Ron Shinkman",
    "ron shinkman": "Ron Shinkman",
    "darren crandali": "Darren Crandall",
    "aurelie sauppe": "Aurelie Souppe",
    "aurelie": "Aurelie Souppe",
    "hui": "Hui Wang",
    "hking@theranos.com": "Heather King",
    "theranos, inc.": "Theranos, Inc.",
    "theranos, inc": "Theranos, Inc.",
    "inc theranos": "Theranos, Inc.",
}

# Damning or pivotal phrases in Theranos trial transcripts
DAMNING_PHRASE_PATTERNS = [
    re.compile(r"([^.?!;]*\b(dilut(ed?|ion)|siemens|normandy|advia|fake|faking|pray|prayer|bullshit|hide|hiding|destroy|deleted?|whistleblower|inaccurat(e|y)|fail(ed|ing)?\s+qc|void(ed)?\s+results?|deteriorat(e|ing)|malfunction|pissing\s+me\s+off)\b[^.?!;]*)", re.IGNORECASE),
    re.compile(r"([^.?!;]*\b(fda|cms|clia|inspection|audit|deficienc(y|ies)|form\s+483|warning\s+letter|subpoena)\b[^.?!;]*)", re.IGNORECASE),
    re.compile(r"([^.?!;]*\b(not\s+ready|don't\s+have|never\s+tested|cannot\s+do|impossible|fabricat(ed?|ion)|fingerstick|missed\s+deadlines?|daunting|obstacles?|surprises?|409a|valuation|eval(uation)?|cv|replicates|discrepancy)\b[^.?!;]*)", re.IGNORECASE),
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
    "board meeting", "presentation", "public", "pfizer", "gsk",
]

TAG_KEYWORDS = {
    "walgreens": "walgreens",
    "wag": "walgreens",
    "safeway": "safeway",
    "pfizer": "pfizer",
    "gsk": "gsk",
    "siemens": "siemens",
    "advia": "advia",
    "edison": "edison",
    "minilab": "minilab",
    "normandy": "normandy",
    "dilution": "dilution",
    "qc": "qc-failure",
    "dailyqc": "qc-failure",
    "quality control": "qc-failure",
    "cms": "cms",
    "fda": "fda",
    "clia": "clia",
    "audit": "audit",
    "carreyrou": "carreyrou",
    "investor": "investors",
    "walton": "investors",
    "rupert": "investors",
    "409a": "valuation",
    "valuation": "valuation",
    "board": "board",
    "whistleblower": "whistleblower",
    "accuracy": "accuracy-issues",
    "proficiency": "proficiency-testing",
    "fingerstick": "fingerstick-claims",
    "skype": "skype",
    "relationship": "personal-relationship",
}


def normalize_actor_name(raw_name: str) -> str:
    """Normalize names, Exchange LDAP paths, and email handles to canonical trial names."""
    if not raw_name:
        return "Unknown"
    s = raw_name.strip()

    # Check if raw string contains a known email address first
    email_match = re.search(r"([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})", s)
    if email_match:
        email_lower = email_match.group(1).lower()
        if email_lower in ACTOR_CANONICAL_MAP:
            return ACTOR_CANONICAL_MAP[email_lower]

    # Strip inline Cc/Cec suffixes merged on the same line
    s = re.sub(r"\bC[ce]c?\s*:\s*.*$", "", s, flags=re.I).strip()

    # Strip Exchange LDAP paths [/O=THERANOS... or {/o=theranos...
    s = re.sub(r"[\[\{]/o=[^\]\}]+[\]\}]?", "", s, flags=re.I)
    s = re.sub(r"[\[\{]f?o=theranos.*", "", s, flags=re.I)
    s = re.sub(r"/o=theranos.*", "", s, flags=re.I)

    # Strip mailto annotations
    s = re.sub(r"\[mailto:[^\]]+\]?", "", s, flags=re.I)

    # Strip bracketed email addresses e.g. [eholmes@theranos.com} or <...> when a name is also present
    s_no_brackets = re.sub(r"[\[\{<\(][a-zA-Z0-9._%+-]+\s*@\s*[a-zA-Z0-9.\s-]+[\]\}>j\)]*", "", s).strip()
    if s_no_brackets:
        s = s_no_brackets

    # If there is still an @ sign preceded by a name and space, strip merged email handle
    if "@" in s and " " in s:
        s_stripped = re.sub(r"[filj\{\[\(]?[a-zA-Z0-9._%+-]+\s*@\s*[a-zA-Z0-9.\s-]+[\]\}>j\)]*", "", s).strip()
        if s_stripped:
            s = s_stripped

    # Strip quotes, brackets, and extraneous OCR noise
    s = re.sub(r"[\[\]\{\}<>\"'‘’|_]+", " ", s).strip(" ,;:-_.")
    s = re.sub(r"\s*\.\s*com\b", "", s, flags=re.I).strip(" ,;:-_.")

    lower_check = s.lower()
    if lower_check in ACTOR_CANONICAL_MAP:
        return ACTOR_CANONICAL_MAP[lower_check]

    # Check fuzzy match for Balwani or Holmes
    if re.search(r"balwan|baiwan", s, re.I):
        return "Sunny Balwani"
    if re.search(
        r"elizabeth\s+h|elizabsth\s+h|eholmes|bizabeth\s+h|eiizabeth\s+h|efizabeth\s+h|elizabeth\s+oimes|eizabeth\s+h|eah2003|2h2003",
        s,
        re.I,
    ):
        return "Elizabeth Holmes"

    # Strip trailing single-letter OCR noise like 'Steve Burd - S' or 'Steve Burd . S'
    s = re.sub(r"\s+[-.]\s+[A-Za-z]$", "", s)

    # Handle Last, First format like "Tschirhart, Donald" or "Haworth, Patty" (skip Inc/LLC/Corp)
    m_lf = re.match(r"^([A-Za-z'\-]+),\s*([A-Za-z\s\.]+)$", s)
    if m_lf and m_lf.group(2).strip().lower().rstrip(".") not in ("inc", "llc", "corp", "ltd", "md", "phd"):
        s = f"{m_lf.group(2).strip()} {m_lf.group(1).strip()}"

    s = re.sub(r"\s+", " ", s).strip()
    if not s:
        return "Unknown"

    lower = s.lower()
    if lower in ACTOR_CANONICAL_MAP:
        return ACTOR_CANONICAL_MAP[lower]

    # Convert bare email like 'first.m.last@domain.com' into 'First Last'
    m_email = re.match(r"^([a-zA-Z]+(?:\.[a-zA-Z]+)+)@[a-zA-Z0-9.-]+$", s)
    if m_email:
        parts = [p.capitalize() for p in m_email.group(1).split(".") if len(p) > 1]
        if parts:
            return " ".join(parts)

    return s


def normalize_recipient_list(raw_recipients: List[str] | str) -> List[str]:
    """Normalize a list of recipient names or emails."""
    if isinstance(raw_recipients, str):
        if raw_recipients.strip() in ("Theranos, Inc.", "Theranos, Inc"):
            return ["Theranos, Inc."]

        cleaned_str = re.sub(r"\bC[ce]c?\s*:\s*", "; ", raw_recipients, flags=re.I)
        cleaned_str = re.sub(r"[\[\{]/?o=theranos[^\]\};]*[\]\}]?", "", cleaned_str, flags=re.I)
        if ";" in cleaned_str:
            parts = cleaned_str.split(";")
        else:
            if re.search(r"[A-Za-z]+,\s*[A-Za-z]+\s*[\[<]", cleaned_str):
                parts = re.split(r"(?<=[\]>\}])\s*[,;]\s*", cleaned_str)
            elif re.search(r"^[A-Za-z'\-]+,\s*[A-Za-z]+$", cleaned_str.strip()):
                parts = [cleaned_str.strip()]
            else:
                parts = re.split(r"[,;]+", cleaned_str)
    else:
        parts = raw_recipients

    normalized = []
    for p in parts:
        item = p.strip()
        if not item:
            continue
        # Handle garbled board email list like 'roughead@ wjperry@ Bill.Foege...'
        if "roughead@" in item.lower() and "wjperry@" in item.lower():
            for board_member in ["Gary Roughead", "William J. Perry", "William Foege", "Rich Schendel"]:
                if board_member not in normalized:
                    normalized.append(board_member)
            continue
        if item in ("Theranos, Inc.", "Theranos, Inc"):
            norm = "Theranos, Inc."
        else:
            norm = normalize_actor_name(item)
        if norm and norm != "Unknown" and norm not in normalized:
            normalized.append(norm)
    return normalized or ["Unknown"]


def classify_track(text: str, channel: ChannelType) -> TrackType:
    """Classify into regulatory, public_representation, or private_reality."""
    lower = text.lower()

    if channel == ChannelType.NEWS:
        if "warning letter" in lower or "form 483" in lower:
            return TrackType.REGULATORY
        return TrackType.PUBLIC_REPRESENTATION

    for k in REGULATORY_KEYWORDS:
        if re.search(r"\b" + re.escape(k) + r"\b", lower):
            return TrackType.REGULATORY

    for k in PUBLIC_KEYWORDS:
        if re.search(r"\b" + re.escape(k) + r"\b", lower):
            return TrackType.PUBLIC_REPRESENTATION

    return TrackType.PRIVATE_REALITY


def extract_key_quote(text: str) -> Optional[str]:
    """Extract a single damning or pivotal quote sentence from the message."""
    if not text or not text.strip():
        return None

    for pat in DAMNING_PHRASE_PATTERNS:
        match = pat.search(text)
        if match:
            candidate = match.group(1).strip()
            candidate = re.sub(r'^[\s"\'_|(\[]+|[\s"\'_|)\]]+$', '', candidate).strip()
            candidate = re.sub(r"\s+", " ", candidate)
            if len(candidate) > 10 and len(candidate.split()) >= 3:
                return candidate[:280]

    cleaned = re.sub(r'^[\s"\'_|(\[]+|[\s"\'_|)\]]+$', '', text).strip()
    cleaned = re.sub(r"\s+", " ", cleaned)
    words = cleaned.split()
    if len(words) <= 35:
        return cleaned if cleaned else None

    # For longer messages without a specific keyword trigger, pick the most substantive sentence
    sentences = [
        s.strip()
        for s in re.split(r"(?<=[.?!])\s+", cleaned)
        if len(s.strip().split()) >= 5
        and not re.match(r"^(?:hi|dear|hello|thanks|thank you|best|regards|sincerely)\b", s.strip(), re.I)
    ]
    if sentences:
        return sentences[0][:280]
    return " ".join(words[:35])


def generate_title(
    from_actor: str,
    to_actors: List[str],
    text: str,
    channel: ChannelType,
) -> str:
    """Generate a concise 3-6 word summary title."""
    sender_parts = [p for p in from_actor.split() if re.search(r"[A-Za-z]{2,}", p)]
    sender_first = sender_parts[-1] if sender_parts else "Sender"

    subj_match = re.search(r"Subject:\s*(.+)", text, re.IGNORECASE)
    if subj_match:
        subj = subj_match.group(1).strip()
        while re.match(r"^(?:re|fw|fwd|fwv)\s*[:;/]\s*", subj, flags=re.IGNORECASE):
            subj = re.sub(r"^(?:re|fw|fwd|fwv)\s*[:;/]\s*", "", subj, flags=re.IGNORECASE).strip()
        subj = re.sub(r"\[\*EXTERNAL\*\]", "", subj, flags=re.IGNORECASE).strip()
        words = subj.split()
        if 2 <= len(words) <= 6:
            return " ".join(words)
        elif len(words) > 6:
            return " ".join(words[:6])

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
    if "walgreens" in lower or "wag" in lower:
        return f"{sender_first} Coordinates Walgreens Store Rollout"
    if "carreyrou" in lower or "wsj" in lower:
        return f"{sender_first} Responds to WSJ Inquiry"
    if "pray" in lower:
        return f"{sender_first} Expresses Desperation Over Lab"
    if "qc" in lower or "quality control" in lower or "dailyqc" in lower:
        return f"{sender_first} Confronts Quality Control Failure"
    if "409a" in lower or "valuation" in lower:
        return f"{sender_first} Reviews 409A Valuation Report"
    if channel == ChannelType.IMESSAGE:
        return f"{sender_first} Sends Internal Text Update"
    if channel == ChannelType.EMAIL:
        return f"{sender_first} Sends Internal Email Thread"
    if channel == ChannelType.NEWS:
        return "Media Report on Theranos Technology"

    words = [w for w in text.split() if re.match(r"^[A-Za-z0-9\-]{3,}$", w)]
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
