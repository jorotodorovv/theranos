"""Noise filtering for conversational text messages and acknowledgements."""

from __future__ import annotations

import re
from typing import Set

# Normalized lower-case exact phrases that constitute conversational noise
EXACT_NOISE_PHRASES: Set[str] = {
    "ok",
    "0k",
    "k",
    "kk",
    "okay",
    "okie",
    "okey",
    "on my way",
    "omw",
    "heading over",
    "leaving now",
    "in the car",
    "arrived",
    "outside",
    "here",
    "sounds good",
    "great",
    "thx",
    "thanks",
    "thank you",
    "cool",
    "sure",
    "will do",
    "got it",
    "yes",
    "no",
    "yep",
    "nope",
    "yeah",
    "nah",
    "call me",
    "can you talk",
    "can you talk?",
    "are you there",
    "are you there?",
    "where are you",
    "where are you?",
    "call when free",
    "call when you can",
    "good morning",
    "good night",
    "gn",
    "gm",
    "see you soon",
    "see you",
    "talk soon",
    "boo",
    "hrrfr",
    "hrvfr",
    "hrvfr tiger",
    "perfect",
    "perfect:",
    "did you see it?",
    "how did people react?",
}

# Regex patterns for system indicators or automated reactions
SYSTEM_REACTION_PATTERNS = [
    re.compile(r"^loved\s+(an\s+)?(image|attachment|message)", re.IGNORECASE),
    re.compile(r"^liked\s+(an\s+)?(image|attachment|message)", re.IGNORECASE),
    re.compile(r"^disliked\s+(an\s+)?(image|attachment|message)", re.IGNORECASE),
    re.compile(r"^emphasized\s+(an\s+)?(image|attachment|message)", re.IGNORECASE),
    re.compile(r"^questioned\s+(an\s+)?(image|attachment|message)", re.IGNORECASE),
    re.compile(r"^read\s+\d{1,2}:\d{2}\s*(am|pm)?", re.IGNORECASE),
    re.compile(r"^delivered", re.IGNORECASE),
]


def is_conversational_noise(text: str | None) -> bool:
    """
    Returns True if the message text is empty, punctuation-only, bare numbers/page numbers,
    or matches known conversational noise (e.g. 'ok', 'on my way', tapback reactions).
    """
    if not text:
        return True

    cleaned = text.strip()
    if not cleaned:
        return True

    # Punctuation / whitespace check (e.g. "?", "...", "!")
    stripped_punct = re.sub(r"[\s\.,!?:;\-_'\"~>\|]+", "", cleaned)
    if len(stripped_punct) <= 2 or stripped_punct.isdigit():
        return True

    lower_text = cleaned.lower()

    # Exact noise check (checking both raw and stripped punctuation)
    clean_words = re.sub(r"[^\w\s]", "", lower_text).strip()
    if lower_text in EXACT_NOISE_PHRASES or clean_words in EXACT_NOISE_PHRASES:
        return True

    # Check for system/tapback reaction patterns
    for pat in SYSTEM_REACTION_PATTERNS:
        if pat.search(cleaned):
            return True

    return False
