"""Heuristic classification and enrichment for Theranos trial evidence."""

from __future__ import annotations

import re
from typing import List, Optional
from theranos_parser.models import ChannelType, TrackType

# Known key figures in the Theranos trials and OCR variations
ACTOR_CANONICAL_MAP = {
    "elizabeth holmes": "Elizabeth Holmes",
    "elizabeth": "Elizabeth Holmes",
    "eh": "Elizabeth Holmes",
    "eholmes": "Elizabeth Holmes",
    "eah2003": "Elizabeth Holmes",
    "eah 2003": "Elizabeth Holmes",
    "eah2002": "Elizabeth Holmes",
    "€ah2003": "Elizabeth Holmes",
    "€ah 2003": "Elizabeth Holmes",
    "€2h2003": "Elizabeth Holmes",
    "sean2003": "Elizabeth Holmes",
    "blizabeth holmes": "Elizabeth Holmes",
    "bizabeth holmes": "Elizabeth Holmes",
    "eiizabeth holmes": "Elizabeth Holmes",
    "eilzabeth holmes": "Elizabeth Holmes",
    "efizabeth holmes": "Elizabeth Holmes",
    "eizabeth holmes": "Elizabeth Holmes",
    "eizabeth helmes": "Elizabeth Holmes",
    "hizabeth holmes": "Elizabeth Holmes",
    "hlizabeth holmes": "Elizabeth Holmes",
    "felizabeth holmes": "Elizabeth Holmes",
    "e/izabeth holmes": "Elizabeth Holmes",
    "elizabeth halmes": "Elizabeth Holmes",
    "elizabeth helmes": "Elizabeth Holmes",
    "elizabeth hoimes": "Elizabeth Holmes",
    "elizabeth holrmes": "Elizabeth Holmes",
    "elizabeth hcimes": "Elizabeth Holmes",
    "elizabeth molmes": "Elizabeth Holmes",
    "elizabsth holmes": "Elizabeth Holmes",
    "eholmes@theranos.com": "Elizabeth Holmes",
    "eholmes@theranas.com": "Elizabeth Holmes",
    "ehoimes@theranos.com": "Elizabeth Holmes",
    "ramesh balwani": "Sunny Balwani",
    'ramesh "sunny" balwani': "Sunny Balwani",
    "sunny balwani": "Sunny Balwani",
    "sunny": "Sunny Balwani",
    "sb": "Sunny Balwani",
    "sunnybalwani": "Sunny Balwani",
    "sunnybaiwani": "Sunny Balwani",
    "sunnybalwan|": "Sunny Balwani",
    "sunnybabwani": "Sunny Balwani",
    "suntybalwani": "Sunny Balwani",
    "sunnybatwani": "Sunny Balwani",
    "sunnybahwani": "Sunny Balwani",
    "sunmybalwani": "Sunny Balwani",
    "sunhybalwani": "Sunny Balwani",
    "sunny balwan": "Sunny Balwani",
    "sonny balwan": "Sunny Balwani",
    "sanny balwani": "Sunny Balwani",
    "sunny bahwani": "Sunny Balwani",
    "sunny babwani": "Sunny Balwani",
    "sunny bakwani": "Sunny Balwani",
    "sunny batwani": "Sunny Balwani",
    "sunny bahlwani": "Sunny Balwani",
    "sunny bahvani": "Sunny Balwani",
    "sunny baiwant": "Sunny Balwani",
    "sunry balwani": "Sunny Balwani",
    "sunry balwari": "Sunny Balwani",
    "sunrry balwani": "Sunny Balwani",
    "sunrry balwarni": "Sunny Balwani",
    "suniny balwani": "Sunny Balwani",
    "sunnhy balwani": "Sunny Balwani",
    "sunhy balwani": "Sunny Balwani",
    "surery balwani": "Sunny Balwani",
    "sunny balwari": "Sunny Balwani",
    "isunnybalwani": "Sunny Balwani",
    "sbalwani@theranos.com": "Sunny Balwani",
    "shalwani@theranos.com": "Sunny Balwani",
    "sbalwani@iheranos.com": "Sunny Balwani",
    "erika cheung": "Erika Cheung",
    "erika": "Erika Cheung",
    "echeung@theranos.com": "Erika Cheung",
    "tyler shultz": "Tyler Shultz",
    "tyler shuitz": "Tyler Shultz",
    "adam rosendorff": "Dr. Adam Rosendorff",
    "arosendorff@theranos.com": "Dr. Adam Rosendorff",
    "daniel young": "Daniel Young",
    "danief young": "Daniel Young",
    "dyoung@theranos.com": "Daniel Young",
    "ed ku": "Ed Ku",
    "surekha gangakhedkar": "Surekha Gangakhedkar",
    "surekhag@theranos.com": "Surekha Gangakhedkar",
    "ian gibbons": "Ian Gibbons",
    "lan gibbons": "Ian Gibbons",
    "lan": "Ian Gibbons",
    "igibbons@theranos.com": "Ian Gibbons",
    "gary frenzel": "Gary Frenzel",
    "gfrenzel@theranos.com": "Gary Frenzel",
    "danise yam": "Danise Yam",
    "danisc yam": "Danise Yam",
    "dvam@theranos.com": "Danise Yam",
    "dyam@theranos.com": "Danise Yam",
    "sharada sivaraman": "Sharada Sivaraman",
    "sharada": "Sharada Sivaraman",
    "ssivaraman@theranos.com": "Sharada Sivaraman",
    "jared oleary": "Jared O'Leary",
    "jared o'leary": "Jared O'Leary",
    "daniel edlin": "Daniel Edlin",
    "daniel": "Daniel Edlin",
    "dedlin@theranos.com": "Daniel Edlin",
    "susan digiaimo": "Susan DiGiaimo",
    "susan digiaime": "Susan DiGiaimo",
    "kingshuk das": "Dr. Kingshuk Das",
    "donald tschirhart": "Dr. Donald Tschirhart",
    "donaic eeeeeeeeee techirhart": "Dr. Donald Tschirhart",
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
    "arun.mantena@arénca.com": "Arun Mantena",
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
    "rshinkman@azintelligence.com": "Ron Shinkman",
    "darren crandali": "Darren Crandall",
    "darren crandall": "Darren Crandall",
    "dcrandall@theranos.com": "Darren Crandall",
    "aurelie sauppe": "Aurelie Souppe",
    "aurelie souppe": "Aurelie Souppe",
    "aurelie": "Aurelie Souppe",
    "asouppe@theranos.com": "Aurelie Souppe",
    "andrew kim": "Andrew Kim",
    "akim@theranos.com": "Andrew Kim",
    "emma liu": "Emma Liu",
    "emma": "Emma Liu",
    "eliu@theranos.com": "Emma Liu",
    "jamie liu": "Jamie Liu",
    "jamie": "Jamie Liu",
    "jliu@theranos.com": "Jamie Liu",
    "michelle johnson": "Michelle Johnson",
    "mjohnson@theranos.com": "Michelle Johnson",
    "nahal gharaati": "Nahal Gharaati",
    "nahal": "Nahal Gharaati",
    "ngharaati@theranos.com": "Nahal Gharaati",
    "nili naik": "Nili Naik",
    "nnaik@theranos.com": "Nili Naik",
    "ran hu": "Ran Hu",
    "ran": "Ran Hu",
    "rhu@theranos.com": "Ran Hu",
    "romina riener": "Romina Riener",
    "rriener@theranos.com": "Romina Riener",
    "salina abusali": "Salina Abusali",
    "sabusali@theranos.com": "Salina Abusali",
    "samantha zamora": "Samantha Zamora",
    "szamora@theranos.com": "Samantha Zamora",
    "sebastian guelman": "Sebastian Guelman",
    "sguelman@theranos.com": "Sebastian Guelman",
    "tiffany zhou": "Tiffany Zhou",
    "tiffany": "Tiffany Zhou",
    "tzhou@theranos.com": "Tiffany Zhou",
    "uyen do": "Uyen Do",
    "uyen dof": "Uyen Do",
    "uyen": "Uyen Do",
    "udo@theranos.com": "Uyen Do",
    "alphonso nguyen": "Alphonso Nguyen",
    "hui": "Hui Wang",
    "hking@theranos.com": "Heather King",
    "mramamurthy@theranos.com": "Mona Ramamurthy",
    "enorth@bsfllp.com": "Evan North",
    "theranos, inc.": "Theranos, Inc.",
    "theranos, inc": "Theranos, Inc.",
    "inc theranos": "Theranos, Inc.",
}

# Damning or pivotal phrases in Theranos trial transcripts
DAMNING_PHRASE_PATTERNS = [
    re.compile(
        r"([^.?!;\n]*\b(dilut(ed?|es|ing|ion)|siemens|normandy|advia|fake|faking|pray|prayer|bullshit|hide|hiding|destroy|deleted?|whistleblower|inaccurat(e|y)|fail(ed|ing)?\s+qc|void(ed)?\s+results?|deteriorat(e|ing)|malfunction|pissing\s+me\s+off|disaster\s+zone|repeat\s+and\s+delete|arrogant\s+and\s+patronizing|ripped\s+from\s+my\s+hands|disappointed\s+[I|1l]\s+am)\b[^.?!;\n]*)",
        re.IGNORECASE,
    ),
    re.compile(
        r"([^.?!;\n]*\b(fda|cms|clia|inspection|audit|deficienc(y|ies)|form\s+483|warning\s+letter|subpoena)\b[^.?!;\n]*)",
        re.IGNORECASE,
    ),
    re.compile(
        r"([^.?!;\n]*\b(not\s+ready|don't\s+have|never\s+tested|cannot\s+do|impossible|fabricat(ed?|ion)|fingerstick|missed\s+deadlines?|daunting|obstacles?|surprises?|409a|valuation|eval(uation)?|cv|replicates|discrepancy)\b[^.?!;\n]*)",
        re.IGNORECASE,
    ),
]

# Boilerplate/noisy patterns that should never be selected as a damning quote
QUOTE_EXCLUSION_PATTERNS = [
    re.compile(r"delete\s+(?:all\s+copies|the\s+entire\s+message|this\s+electronic\s+message)", re.I),
    re.compile(r"received\s+this\s+(?:e-?mail|communication|message)\s+in\s+error", re.I),
    re.compile(r"privileged\s+and\s+confidential", re.I),
    re.compile(r"intended\s+solely\s+for\s+the\s+use", re.I),
    re.compile(r"summary\s+of\s+(?:the\s+)?valuation\s+is\s+(?:as\s+follows|shown\s+below)", re.I),
    re.compile(r"Dete\s+of\s+Vaiuation|Lile\s+of\s+Valua", re.I),
    re.compile(r"^Theranos\s+Evaluation\s+Summary\s+\d+", re.I),
    re.compile(r"Contents\s+I[,.]\s*Introduction", re.I),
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
    "dilute": "dilution",
    "diluted": "dilution",
    "dilutes": "dilution",
    "diluting": "dilution",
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

    # Check if raw string contains a known email address (including merged OCR where '[' became l/f/j)
    for known_email, canonical in ACTOR_CANONICAL_MAP.items():
        if "@" in known_email and known_email in s.lower():
            return canonical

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

    # Repair OCR where '[' before email was read as l/f/j/1 e.g. 'Erika Cheunglecheung@theranos.com}'
    s = re.sub(
        r"\b([A-Z][a-z]+)[lfj1iI][a-z]\1\s*@\s*[a-zA-Z0-9.\s-]+[\]\}>j\)]*",
        r"\1",
        s,
        flags=re.I,
    )

    # Strip bracketed email addresses e.g. [eholmes@theranos.com} or <...> when a name is also present
    s_no_brackets = re.sub(
        r"[\[\{<\(][a-zA-Z0-9._%+-]+\s*@\s*[a-zA-Z0-9.\s-]+[\]\}>j\)]*", "", s
    ).strip()
    if s_no_brackets:
        s = s_no_brackets

    # If there is still an @ sign preceded by a name and space, strip merged email handle
    if "@" in s and " " in s:
        s_stripped = re.sub(
            r"[filj\{\[\(]?[a-zA-Z0-9._%+-]+\s*@\s*[a-zA-Z0-9.\s-]+[\]\}>j\)]*", "", s
        ).strip()
        if s_stripped:
            s = s_stripped

    # Strip quotes, brackets, and extraneous OCR noise
    s = re.sub(r"[\[\]\{\}<>\"'‘’|_]+", " ", s).strip(" ,;:-_.")
    s = re.sub(r"\s*\.\s*com\b", "", s, flags=re.I).strip(" ,;:-_.")

    lower_check = s.lower()
    if lower_check in ACTOR_CANONICAL_MAP:
        return ACTOR_CANONICAL_MAP[lower_check]

    # Check fuzzy match for Balwani, Holmes, Tschirhart, Nguyen
    if re.search(r"balwan|baiwan|bahwan|babwan|bakwan|batwan|bahlwan|bahvan|balwar", s, re.I):
        return "Sunny Balwani"
    if re.search(
        r"elizabeth\s+[hm]|elizabsth\s+h|eholmes|bizabeth\s+h|eiizabeth\s+h|eilzabeth\s+h|efizabeth\s+h|elizabeth\s+oimes|eizabeth\s+h|hizabeth\s+h|hlizabeth\s+h|eah\s*200[23]|2h2003",
        s,
        re.I,
    ):
        return "Elizabeth Holmes"
    if re.search(r"tschirhart|techirhart", s, re.I):
        return "Dr. Donald Tschirhart"
    if re.search(r"lphons[do]\s+nguy", s, re.I):
        return "Alphonso Nguyen"

    # Strip trailing single-letter OCR noise like 'Steve Burd - S' or 'Steve Burd . S'
    s = re.sub(r"\s+[-.]\s+[A-Za-z]$", "", s)

    # Handle Last, First format like "Tschirhart, Donald" or "Haworth, Patty" (skip Inc/LLC/Corp)
    m_lf = re.match(r"^([A-Za-z'\-]+),\s*([A-Za-z\s\.]+)$", s)
    if m_lf and m_lf.group(2).strip().lower().rstrip(".") not in (
        "inc",
        "llc",
        "corp",
        "ltd",
        "md",
        "phd",
    ):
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
            semi_parts = cleaned_str.split(";")
            parts: List[str] = []
            for sp in semi_parts:
                sp_str = sp.strip()
                if not sp_str:
                    continue
                if sp_str in ("Theranos, Inc.", "Theranos, Inc") or re.match(
                    r"^[A-Za-z'\-]+,\s*[A-Za-z.\s]+$", sp_str
                ):
                    parts.append(sp_str)
                elif "," in sp_str:
                    parts.extend(sp_str.split(","))
                else:
                    parts.append(sp_str)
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
            for board_member in [
                "Gary Roughead",
                "William J. Perry",
                "William Foege",
                "Rich Schendel",
            ]:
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


def _clean_ocr_quote(text: str) -> str:
    """Repairs common OCR defects in extracted quote strings (e.g. '|' for 'I')."""
    s = re.sub(r"^[\s\"'_|(\[]+|[\s\"'_|)\]]+$", "", text).strip()
    # Replace standalone '|' used as pronoun 'I' before words
    s = re.sub(r"(?:^|(?<=\s))\|(?=\s+[a-zA-Z])", "I", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def extract_key_quote(text: str) -> Optional[str]:
    """Extract a single damning or pivotal quote sentence from the message."""
    if not text or not text.strip():
        return None

    for pat in DAMNING_PHRASE_PATTERNS:
        for match in pat.finditer(text):
            candidate = _clean_ocr_quote(match.group(1))
            if any(ex.search(candidate) for ex in QUOTE_EXCLUSION_PATTERNS):
                continue
            if len(candidate) > 10 and len(candidate.split()) >= 3:
                return candidate[:280]

    cleaned = _clean_ocr_quote(text)
    words = cleaned.split()
    if len(words) <= 35:
        return cleaned if cleaned else None

    # For longer messages without a specific keyword trigger, pick the most substantive sentence
    sentences = [
        s.strip()
        for s in re.split(r"(?<=[.?!])\s+", cleaned)
        if len(s.strip().split()) >= 5
        and not re.match(
            r"^(?:hi|dear|hello|thanks|thank you|best|regards|sincerely|we saw your email)\b",
            s.strip(),
            re.I,
        )
        and not any(ex.search(s) for ex in QUOTE_EXCLUSION_PATTERNS)
    ]
    if sentences:
        return sentences[0][:280]
    return " ".join(words[:35])


def _clean_subject_typos(subj: str) -> str:
    """Repairs common OCR typos in email Subject lines."""
    s = subj
    s = re.sub(r"\bFoliow\b", "Follow", s, flags=re.I)
    s = re.sub(r"\btomrorow\b", "tomorrow", s, flags=re.I)
    s = re.sub(r"\bTherancs\b", "Theranos", s, flags=re.I)
    s = re.sub(r"10/1[&¢]/15", "10/16/15", s)
    s = re.sub(r"\bsunif\s+dhawan\b", "Sunil Dhawan", s, flags=re.I)
    s = re.sub(r"\bsunil\s+dhawan\b", "Sunil Dhawan", s, flags=re.I)
    s = re.sub(r"\s+[&\-]+$", "", s).strip()
    return s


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
        while re.match(r"^(?:re|fw|fwd|fwv|f\\w)\s*[:;/]\s*", subj, flags=re.IGNORECASE):
            subj = re.sub(
                r"^(?:re|fw|fwd|fwv|f\\w)\s*[:;/]\s*", "", subj, flags=re.IGNORECASE
            ).strip()
        subj = re.sub(r"\[\*EXTERNAL\*\]", "", subj, flags=re.IGNORECASE).strip()
        subj = re.sub(r"^REDACTED$", "", subj, flags=re.IGNORECASE).strip()
        subj = _clean_subject_typos(subj)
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
