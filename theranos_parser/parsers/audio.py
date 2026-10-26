"""Parser for official trial audio exhibit transcripts."""

from __future__ import annotations

import os
import re
import urllib.parse
from typing import List, Dict, Any

from theranos_parser.parsers.base import BaseParser
from theranos_parser.models import (
    TrialEvidenceItem,
    ChannelType,
    TrackType,
    Actors,
    Provenance,
)

DEFAULT_BLOB_BASE_URL = "https://blob.yourdomain.com"

# Known canonical exhibits and their specific trial significance & soundbites
EXHIBIT_METADATA = {
    "1348-1": {
        "title": "Holmes Pitch: Micro-sampling & Pharma/Military Contracts",
        "time_offset_min": 0,
        "duration": "02:48",
        "quote": (
            "when I started the company we knew that it would take us a long time to be able to "
            "establish an infrastructure that could uh do any lab test that is run in a traditional "
            "lab from a micro sample or these tiny droplets that we take uh now from the finger."
        ),
        "tags": ["audio", "investor_call", "microsampling", "pharma", "military", "jury_requested"],
    },
    "1348-2": {
        "title": "Holmes Pitch: 60% Lab Variance vs <5% Theranos Accuracy Claim",
        "time_offset_min": 5,
        "duration": "03:34",
        "quote": (
            "centralized lab variance is about 60%... and so by reducing the variance we've built the "
            "capability to catch the beginning of the disease... in our framework our variance is less than 5%"
        ),
        "tags": ["audio", "investor_call", "lab_variance", "accuracy", "early_detection", "jury_requested"],
    },
    "1348-3": {
        "title": "Holmes Pitch: Retail Rollout & $75 Share Price History",
        "time_offset_min": 10,
        "duration": "04:15",
        "quote": (
            "We have launched our retail infrastructure. We are operating now in California and in Arizona... "
            "when we started the company we set the share price at 82 cents a share and we had executed "
            "our share price at $75 a share."
        ),
        "tags": ["audio", "investor_call", "retail", "walgreens", "valuation", "share_price", "jury_requested"],
    },
    "1348-4": {
        "title": "Holmes Pitch: $7B Valuation & Series B Capitalization",
        "time_offset_min": 15,
        "duration": "02:40",
        "quote": (
            "The pre-money valuation was a little over $7 billion. Our share price is $75... "
            "we'll be rolling out in Walgreens stores through California and Arizona throughout 2014."
        ),
        "tags": ["audio", "investor_call", "valuation", "7_billion", "walgreens", "series_b", "jury_requested"],
    },
    "1348-5": {
        "title": "Holmes Pitch: $100M+ Equity Raise & Partner Valuations",
        "time_offset_min": 20,
        "duration": "02:48",
        "quote": (
            "We're in the middle of a transaction now where we're raising in the $100 million range... "
            "we've had valuations that are north of $75 a share."
        ),
        "tags": ["audio", "investor_call", "equity_raise", "valuation", "liquidity", "partners", "jury_requested"],
    },
    "1348-6": {
        "title": "Holmes Pitch: Claimed Military Medevac & Special Ops Deployment",
        "time_offset_min": 25,
        "duration": "06:09",
        "quote": (
            "work in the Middle East and specifically in Afghanistan... the ability to take a technology like this "
            "and put it in flight specifically on a medevac has the potential to change survival rates... "
            "we've also been doing a lot of work for special operations command in the context of missions in remote areas."
        ),
        "tags": ["audio", "investor_call", "military", "afghanistan", "medevac", "special_ops", "jury_requested"],
    },
    "1348-7": {
        "title": "Holmes Pitch: Stealth Strategy & Market Share Preservation",
        "time_offset_min": 35,
        "duration": "00:26",
        "quote": (
            "exactly the reason that we were so aggressive about being in stealth mode was to uh "
            "preserve the window for capturing as much market share as possible without direct competition."
        ),
        "tags": ["audio", "investor_call", "stealth_mode", "competition", "market_share", "jury_requested"],
    },
    "1349-1": {
        "title": "Holmes Pitch: $30 Pricing, Boies IP Defense & $160B Medicare Savings Claim",
        "time_offset_min": 40,
        "duration": "08:30",
        "quote": (
            "We have a great lawyer, David Boies, who joins us at all of our board meetings who also does "
            "our IP litigation... We're taking the same tests and making them available for $30... savings to Medicare "
            "and Medicaid are significant. It's projected to be at least $160 billion in direct out-of-pocket savings "
            "over the course of the next 10 years."
        ),
        "tags": ["audio", "investor_call", "david_boies", "patents", "medicare", "pricing", "jury_requested"],
    },
}


class AudioTranscriptParser(BaseParser):
    """
    Parses official trial exhibit audio transcript PDFs from the Elizabeth Holmes
    criminal trial (United States v. Elizabeth Holmes, Case No. 5:18-cr-00258).
    Extracts audio file sources, primary speakers, topics, and verbatim transcripts.
    """

    CALL_BASE_DATE = "2013-12-20"  # Investor call date: Dec 20, 2013 (Bates SEC-0000060)

    def can_parse(self, text: str, tables: List[List[List[str | None]]]) -> bool:
        """Determines if this text represents an audio transcript trial exhibit."""
        if not text:
            return False
        has_transcript_header = (
            "OFFICIAL TRIAL EXHIBIT TRANSCRIPT" in text
            or "THERANOS INVESTOR UPDATE CALL" in text
            or ("Audio File Source:" in text and "Verbatim Transcript" in text)
        )
        return bool(has_transcript_header)

    @staticmethod
    def _format_transcript(raw_transcript: str) -> str:
        """
        Cleans page headers/footers across page boundaries, unwraps hard PDF line breaks
        within paragraphs, normalizes speaker turn labels, and repairs split-word artifacts.
        """
        t = raw_transcript.replace("\x0c", "\n")

        # Join mid-sentence page breaks seamlessly where footer + next page header appear consecutively
        t = re.sub(
            r"\n?\s*United\s+States\s+v\.\s+Elizabeth\s+A\.\s+Holmes,\s+et\s+al\.\s+Page\s+\d+\s*"
            r"(?:THERANOS\s+INVESTOR\s+UPDATE\s+CALL\s*—\s*OFFICIAL\s+TRIAL\s+EXHIBIT\s+TRANSCRIPT[^\n]*\s*)?"
            r"(?:TRIAL\s+EXHIBIT\s+[0-9]+-[0-9]+\s*)?",
            "\n",
            t,
            flags=re.IGNORECASE,
        )

        # Strip any remaining standalone headers/footers
        t = re.sub(
            r"THERANOS\s+INVESTOR\s+UPDATE\s+CALL\s*—\s*OFFICIAL\s+TRIAL\s+EXHIBIT\s+TRANSCRIPT[^\n]*",
            "",
            t,
            flags=re.IGNORECASE,
        )
        t = re.sub(r"TRIAL\s+EXHIBIT\s+[0-9]+-[0-9]+", "", t, flags=re.IGNORECASE)
        t = re.sub(
            r"United\s+States\s+v\.\s+Elizabeth\s+A\.\s+Holmes,\s+et\s+al\.\s+Page\s+\d+",
            "",
            t,
            flags=re.IGNORECASE,
        )

        # Repair transcription/OCR split words and typos
        repairs = [
            (r"\bexec\s+ution\b", "execution"),
            (r"\bmarket\s+owner\s+ship\b", "market ownership"),
            (r"\bexecute\s+ing\b", "executing"),
            (r"\btechnologydriven\b", "technology-driven"),
            (r"\bout-ofpocket\b", "out-of-pocket"),
            (r"\bPaloAlto\b", "Palo Alto"),
            (r"\bsix-w\s+week\b", "six-week"),
            (r"\bclinical\s+decisionm\b", "clinical decisions"),
            (r"\bceue\s+up\b", "queue up"),
            (r"\bDavid\s+Boy\b", "David Boies"),
            (r"\bdoes\s+um\s+RIP\s+litigation\b", "does um our IP litigation"),
            (r"\bTheronos\b", "Theranos"),
        ]
        for pat, repl in repairs:
            t = re.sub(pat, repl, t)

        # Group lines into speaker turns / paragraphs while unwrapping PDF hard line wraps
        speaker_re = re.compile(
            r"^(Questioner|Larry\s+Gertis|Operator\s*/\s*Elizabeth\s+Holmes|Elizabeth\s+Holmes|Operator)\s*:\s*",
            re.IGNORECASE,
        )
        paragraphs: List[str] = []
        current_lines: List[str] = []

        for raw_line in t.splitlines():
            line = raw_line.strip()
            if not line:
                if current_lines:
                    paragraphs.append(" ".join(current_lines))
                    current_lines = []
                continue

            if speaker_re.match(line):
                if current_lines:
                    paragraphs.append(" ".join(current_lines))
                    current_lines = []
                current_lines.append(line)
            elif re.match(r"^(?:We\s+do\s+have\s+offers|Uh\s+in\s+so\s+far|Uh\s+the\s+potential|In\s+terms\s+of\s+the\s+military|But\s+as\s+we\s+get|And\s+there\s+are\s+additional|And\s+because\s+we've\s+made)", line):
                # Natural paragraph break inside a long monologue
                if current_lines:
                    paragraphs.append(" ".join(current_lines))
                    current_lines = []
                current_lines.append(line)
            else:
                current_lines.append(line)

        if current_lines:
            paragraphs.append(" ".join(current_lines))

        cleaned_paragraphs = [re.sub(r"\s+", " ", p).strip() for p in paragraphs if p.strip()]
        if not cleaned_paragraphs:
            return ""

        # Ensure the opening turn has an explicit speaker label if it starts directly with a quote/monologue
        if not speaker_re.match(cleaned_paragraphs[0]):
            first_p = cleaned_paragraphs[0]
            if not first_p.startswith('"'):
                first_p = f'"{first_p}"'
            cleaned_paragraphs[0] = f"Elizabeth Holmes: {first_p}"

        return "\n\n".join(cleaned_paragraphs)

    def parse(
        self,
        text: str,
        tables: List[List[List[str | None]]],
        provenance_info: Dict[str, Any],
    ) -> List[TrialEvidenceItem]:
        """Parses audio transcript text into normalized TrialEvidenceItem records."""
        if not text or not self.can_parse(text, tables):
            return []

        # Extract Audio File Source
        audio_file_match = re.search(r"Audio\s+File\s+Source:\s*([^\n\r]+)", text, re.IGNORECASE)
        audio_file = audio_file_match.group(1).strip() if audio_file_match else None

        # Extract Exhibit Identifier
        exhibit_match = re.search(r"Exhibit\s+Identifier:\s*([^\n\r]+)", text, re.IGNORECASE)
        if exhibit_match:
            exhibit_raw = exhibit_match.group(1).strip()
        else:
            header_exhibit = re.search(r"TRIAL\s+EXHIBIT\s+([0-9]+-[0-9]+)", text, re.IGNORECASE)
            if header_exhibit:
                exhibit_raw = f"Trial Exhibit {header_exhibit.group(1).strip()}"
            else:
                exhibit_raw = provenance_info.get("exhibit", "Trial Exhibit Audio")

        # Standardize exhibit format to "Trial Exh. XXXX-X"
        exhibit_norm = re.sub(r"^Trial\s+Exhibit\s*", "Trial Exh. ", exhibit_raw, flags=re.IGNORECASE)

        # Extract Primary Speaker(s)
        speakers_match = re.search(r"Primary\s+Speaker\(s\):\s*([^\n\r]+)", text, re.IGNORECASE)
        primary_speakers_raw = speakers_match.group(1).strip() if speakers_match else "Elizabeth Holmes"
        primary_speakers = [s.strip() for s in primary_speakers_raw.split(",") if s.strip()]

        # Extract Key Topics Covered
        topics_match = re.search(
            r"Key\s+Topics\s+Covered:\s*([\s\S]+?)(?=\n\s*Verbatim\s+Transcript|\Z)",
            text,
            re.IGNORECASE,
        )
        topics: List[str] = []
        if topics_match:
            raw_topics_str = " ".join(topics_match.group(1).strip().split())
            topics = [t.strip() for t in raw_topics_str.split(",") if t.strip()]

        # Extract Verbatim Transcript
        transcript_match = re.search(
            r"Verbatim\s+Transcript\s*([\s\S]+)",
            text,
            re.IGNORECASE,
        )
        raw_transcript = transcript_match.group(1) if transcript_match else text
        cleaned_transcript = self._format_transcript(raw_transcript)

        # Identify clip key (e.g. "1348-6")
        clip_key_match = re.search(r"(1348-[1-7]|1349-1)", exhibit_norm)
        clip_key = clip_key_match.group(1) if clip_key_match else ""

        clip_meta = EXHIBIT_METADATA.get(clip_key, {})

        # Compute timestamp
        offset_min = clip_meta.get("time_offset_min", 0)
        hour = 17 + (offset_min // 60)
        minute = offset_min % 60
        timestamp_utc = f"{self.CALL_BASE_DATE}T{hour:02d}:{minute:02d}:00Z"
        # 17:00 UTC = 09:00 AM PST
        pst_hour = 9 + (offset_min // 60)
        display_time = f"Dec 20, 2013 • {pst_hour:02d}:{minute:02d} AM"

        # Actors: Elizabeth Holmes is always the primary speaker making the representations on the call
        has_holmes = any("holmes" in s.lower() for s in primary_speakers)
        if has_holmes or not primary_speakers:
            from_actor = "Elizabeth Holmes"
            to_actors = [s for s in primary_speakers if "holmes" not in s.lower()]
        else:
            from_actor = primary_speakers[0]
            to_actors = [s for s in primary_speakers[1:] if s]

        to_actors.extend(["Theranos Investors", "Bryan Tolbert"])
        seen = set()
        dedup_to = []
        for a in to_actors:
            if a.lower() not in seen and a.lower() != from_actor.lower():
                seen.add(a.lower())
                dedup_to.append(a)

        # Title
        title = clip_meta.get("title") or (
            f"Holmes Investor Call: {topics[0]}" if topics else f"Holmes Investor Call {clip_key}".strip()
        )

        # Key Quote
        quote = clip_meta.get("quote")
        if not quote:
            sentences = [s.strip() for s in re.split(r"[.!?]\s+", cleaned_transcript) if len(s.strip()) > 30]
            quote = sentences[0] if sentences else cleaned_transcript[:180]

        # Tags
        base_tags = ["audio", "investor_call", "recording", "trial_exhibit", "dec_2013_call"]
        if clip_meta.get("tags"):
            base_tags.extend(clip_meta["tags"])
        for topic in topics:
            topic_tag = re.sub(r"[^\w]+", "_", topic.lower()).strip("_")
            if topic_tag and topic_tag not in base_tags:
                base_tags.append(topic_tag)

        # Audio URL and duration
        audio_name = audio_file or (f"Trial Exh. {clip_key}.wav" if clip_key else "audio_recording.wav")
        blob_base = os.getenv("THERANOS_AUDIO_BASE_URL", DEFAULT_BLOB_BASE_URL).rstrip("/")
        if not blob_base.endswith("/audio"):
            audio_url = f"{blob_base}/audio/{urllib.parse.quote(audio_name)}"
        else:
            audio_url = f"{blob_base}/{urllib.parse.quote(audio_name)}"
        audio_duration = clip_meta.get("duration")

        provenance = Provenance(
            exhibit=exhibit_norm,
            page=provenance_info.get("page", 1),
            filename=provenance_info.get("filename", f"trial-exh-{clip_key}.pdf"),
            bates="SEC-0000060",
            audio_file=audio_name,
            audio_url=audio_url,
        )

        item = TrialEvidenceItem(
            timestamp_utc=timestamp_utc,
            display_time=display_time,
            channel=ChannelType.AUDIO,
            track=TrackType.PUBLIC_REPRESENTATION,
            actors=Actors(from_actor=from_actor, to=dedup_to),
            title=title,
            quote=quote,
            provenance=provenance,
            tags=list(dict.fromkeys(base_tags)),
            audio_file=audio_name,
            audio_url=audio_url,
            audio_duration=audio_duration,
            transcript=cleaned_transcript,
            topics=topics,
        )

        return [item]
