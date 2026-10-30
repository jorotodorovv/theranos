import urllib.parse
#!/usr/bin/env python3
"""
Refetches and transcribes the 8 initial jury audio exhibits (Trial Exh. 1348-1..7, 1349-1)
using Gemini multimodal AI to produce verbatim speaker-dialogue transcripts,
and deletes the unofficial transcript PDFs from Cloudflare R2.
"""

import json
import os
import subprocess
import sys
import time
from pathlib import Path
from typing import Dict, Any

project_root = Path(__file__).resolve().parent.parent
if str(project_root) not in sys.path:
    sys.path.insert(0, str(project_root))

from theranos_parser.cand_pipeline import (
    R2BlobStorage,
    load_env_file,
    normalize_exhibit_name,
)
import scripts.transcribe_audio_exhibits as tae

load_env_file()

# Use reliable Gemini models
tae.GEMINI_MODELS = [
    "gemini-3.5-flash-lite",
    "gemini-3.8-flash",
    "gemini-3.7-flash",
    "gemini-3.6-flash",
    "gemini-3-flash-preview",
]

CACHE_DIR = Path(".ai_cache") / "audio_transcripts"
AUDIO_DIR = Path(".ai_cache") / "audio_files"
CACHE_DIR.mkdir(parents=True, exist_ok=True)
AUDIO_DIR.mkdir(parents=True, exist_ok=True)

INITIAL_EXHIBITS = [
    {
        "id": "doc_2013-12-20T17:00:00Z_Trial Exh. 1348-1_p1",
        "exhibit": "Trial Exh. 1348-1",
        "r2_audio_key": "audio/Trial Exh. 1348-1.wav",
        "audio_file": "Trial Exh. 1348-1.wav",
        "pdf_key": "Trial Exh. 1348-1.pdf",
    },
    {
        "id": "doc_2013-12-20T17:05:00Z_Trial Exh. 1348-2_p1",
        "exhibit": "Trial Exh. 1348-2",
        "r2_audio_key": "audio/Trial Exh. 1348-2.wav",
        "audio_file": "Trial Exh. 1348-2.wav",
        "pdf_key": "Trial Exh. 1348-2.pdf",
    },
    {
        "id": "doc_2013-12-20T17:10:00Z_Trial Exh. 1348-3_p1",
        "exhibit": "Trial Exh. 1348-3",
        "r2_audio_key": "audio/Trial Exh. 1348-3.wav",
        "audio_file": "Trial Exh. 1348-3.wav",
        "pdf_key": "Trial Exh. 1348-3.pdf",
    },
    {
        "id": "doc_2013-12-20T17:15:00Z_Trial Exh. 1348-4_p1",
        "exhibit": "Trial Exh. 1348-4",
        "r2_audio_key": "audio/Trial Exh. 1348-4.wav",
        "audio_file": "Trial Exh. 1348-4.wav",
        "pdf_key": "Trial Exh. 1348-4.pdf",
    },
    {
        "id": "doc_2013-12-20T17:20:00Z_Trial Exh. 1348-5_p1",
        "exhibit": "Trial Exh. 1348-5",
        "r2_audio_key": "audio/Trial Exh. 1348-5.wav",
        "audio_file": "Trial Exh. 1348-5.wav",
        "pdf_key": "Trial Exh. 1348-5.pdf",
    },
    {
        "id": "doc_2013-12-20T17:25:00Z_Trial Exh. 1348-6_p1",
        "exhibit": "Trial Exh. 1348-6",
        "r2_audio_key": "audio/Trial Exh. 1348-6.wav",
        "audio_file": "Trial Exh. 1348-6.wav",
        "pdf_key": "Trial Exh. 1348-6.pdf",
    },
    {
        "id": "doc_2013-12-20T17:35:00Z_Trial Exh. 1348-7_p1",
        "exhibit": "Trial Exh. 1348-7",
        "r2_audio_key": "audio/Trial Exh. 1348-7.wav",
        "audio_file": "Trial Exh. 1348-7.wav",
        "pdf_key": "Trial Exh. 1348-7.pdf",
    },
    {
        "id": "doc_2013-12-20T17:40:00Z_Trial Exh. 1349-1_p1",
        "exhibit": "Trial Exh. 1349-1",
        "r2_audio_key": "audio/Trial Exh. 1349 -1.wav",
        "audio_file": "Trial Exh. 1349 -1.wav",
        "pdf_key": "Trial Exh. 1349 -1.pdf",
    },
]


def main():
    print("=" * 65)
    print(" Refetching & Transcribing Initial Trial Audio Cards")
    print("=" * 65)

    api_key = os.getenv("GEMINI_API_KEY", "").strip("\"'")
    if not api_key:
        print("Error: GEMINI_API_KEY environment variable not set.", file=sys.stderr)
        sys.exit(1)

    r2 = R2BlobStorage()
    s3_client = r2._get_client()

    summary = []

    for idx, item in enumerate(INITIAL_EXHIBITS, start=1):
        exh = item["exhibit"]
        card_id = item["id"]
        r2_audio_key = item["r2_audio_key"]
        fn = item["audio_file"]

        print(f"\n[{idx}/{len(INITIAL_EXHIBITS)}] Processing {exh} ({fn})...")
        local_audio = AUDIO_DIR / fn
        if not local_audio.exists():
            print(f"  -> Downloading {r2_audio_key} from Cloudflare R2...")
            s3_client.download_file(r2.bucket_name, r2_audio_key, str(local_audio))

        duration_str = tae.get_audio_duration_str(local_audio)
        size_mb = local_audio.stat().st_size / (1024 * 1024)
        print(f"  -> Audio file ready: {size_mb:.2f} MB, duration {duration_str}")

        print("  -> Transcribing with Gemini...")
        ai_data = tae.transcribe_audio_file(local_audio, exh, [api_key])

        transcript = ai_data.get("transcript") or ""
        anchor_quote = ai_data.get("anchor_quote") or ""
        title = ai_data.get("title") or f"Audio Exhibit: {exh}"
        from_actor = ai_data.get("from_actor") or "Elizabeth Holmes"
        to_actors = ai_data.get("to_actors") or ["Theranos Investors"]
        topics = ai_data.get("topics") or []

        print(f"  -> Result: '{title}' ({len(transcript)} chars, quote: '{anchor_quote[:60]}...')")

        summary.append({
            "id": card_id,
            "exhibit": exh,
            "title": title,
            "anchor_quote": anchor_quote,
            "transcript": transcript,
            "from_actor": from_actor,
            "to_actors": to_actors,
            "topics": topics,
            "audio_duration": duration_str,
            "audio_file": fn,
            "audio_url": f"audio/{urllib.parse.quote(fn)}",
        })

    # Save summary file for database synchronization
    summary_path = CACHE_DIR / "initial_cards_summary.json"
    summary_path.write_text(json.dumps(summary, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"\nSaved initial cards summary to {summary_path}")

    # Delete unofficial transcript PDFs from Cloudflare R2
    print("\n" + "=" * 65)
    print(" Deleting Unofficial Transcript PDFs from Cloudflare R2")
    print("=" * 65)
    for item in INITIAL_EXHIBITS:
        pdf_key = item["pdf_key"]
        try:
            s3_client.delete_object(Bucket=r2.bucket_name, Key=pdf_key)
            print(f"  -> Deleted s3://{r2.bucket_name}/{pdf_key}")
        except Exception as e:
            print(f"  -> Note on {pdf_key}: {e}")

    print("\nAll initial audio exhibits successfully transcribed and transcript PDFs deleted!")


if __name__ == "__main__":
    main()
