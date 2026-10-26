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
    "but ok",
    "butok",
    "a ok",
    "a ok love",
    "on my way",
    "omw",
    "heading over",
    "heading home",
    "leaving now",
    "leaving you",
    "in the car",
    "arrived",
    "outside",
    "here",
    "at my desk",
    "phone off soon",
    "phene off soon",
    "onboard taking off",
    "landed loving you too",
    "sounds good",
    "great",
    "good",
    "awesome",
    "amazing",
    "wow",
    "17 am wow",
    "thx",
    "thanks",
    "thank you",
    "thank god",
    "cool",
    "sure",
    "for sure",
    "forsure",
    "100",
    "100%",
    "will do",
    "got it",
    "got them",
    "just read it",
    "saw that",
    "i saw that",
    "yes",
    "no",
    "yep",
    "yop",
    "nope",
    "yeah",
    "veah",
    "feah",
    "nah",
    "true",
    "thats true",
    "that's true",
    "thats nice",
    "that's nice",
    "that sucks",
    "correct",
    "exactly",
    "absolutely",
    "completely",
    "literally",
    "agree",
    "i agree",
    "agreed",
    "strongly agree",
    "agree with above",
    "i know",
    "yes i know",
    "know",
    "knowr",
    "knew",
    "i think",
    "call me",
    "can you talk",
    "can you talk?",
    "are you there",
    "are you there?",
    "u there",
    "u there?",
    "where are you",
    "where are you?",
    "how did it go",
    "how's it going",
    "hows it going",
    "how's it hoing",
    "hows it hoing",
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
    "hmm",
    "hmfr",
    "hrrfr",
    "hrvfr",
    "hrvfr tiger",
    "sys",
    "yrs",
    "perfect",
    "perfect:",
    "did you see it?",
    "how did people react?",
    "love",
    "love you",
    "love u",
    "love u too",
    "love you too",
    "loving you",
    "leving you",
    "me more",
    "miss you",
    "miss u",
    "taking off",
}

# Regex patterns for system indicators, automated reactions, or short logistics
SYSTEM_REACTION_PATTERNS = [
    re.compile(r"^loved\s+(an\s+)?(image|attachment|message)", re.IGNORECASE),
    re.compile(r"^liked\s+(an\s+)?(image|attachment|message)", re.IGNORECASE),
    re.compile(r"^disliked\s+(an\s+)?(image|attachment|message)", re.IGNORECASE),
    re.compile(r"^emphasized\s+(an\s+)?(image|attachment|message)", re.IGNORECASE),
    re.compile(r"^questioned\s+(an\s+)?(image|attachment|message)", re.IGNORECASE),
    re.compile(r"^read\s+\d{1,2}:\d{2}\s*(am|pm)?", re.IGNORECASE),
    re.compile(r"^delivered", re.IGNORECASE),
    re.compile(
        r"^(?:heading|going|leaving|taking off|driving|walking)\s+(?:home|now|to|back|horne|homel)\b",
        re.IGNORECASE,
    ),
    re.compile(r"^(?:ok,?\s*)?will\s+see\s+u\s+(?:home|horne|soon|there|now)\b", re.IGNORECASE),
    re.compile(r"^\d{1,2}\s*(?:am|pm)\s*[a-z]?$", re.IGNORECASE),
    re.compile(r"^<ss\s+type", re.IGNORECASE),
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

    # Strip Skype XML emoticons e.g. <ss type="smile">:)</ss>
    cleaned_no_xml = re.sub(r"</?f?ss[^>]*>", "", cleaned, flags=re.I).strip()
    if not cleaned_no_xml:
        return True

    # Punctuation / whitespace check (e.g. "?", "...", "!", ":)")
    stripped_punct = re.sub(r"[\s\.,!?:;\-_'\"~>\|{}\(\)\[\]]+", "", cleaned_no_xml)
    if len(stripped_punct) <= 2 or stripped_punct.isdigit():
        return True

    lower_text = cleaned_no_xml.lower()

    # Exact noise check (checking both raw and stripped punctuation)
    clean_words = re.sub(r"[^\w\s]", "", lower_text).strip()
    clean_words = re.sub(r"\s+", " ", clean_words)
    if lower_text in EXACT_NOISE_PHRASES or clean_words in EXACT_NOISE_PHRASES:
        return True

    # Check for system/tapback reaction patterns or logistics updates
    for pat in SYSTEM_REACTION_PATTERNS:
        if pat.search(cleaned):
            return True

    return False
