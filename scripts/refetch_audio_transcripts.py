#!/usr/bin/env python3
"""
Generic Audio Exhibits Refetch and Transcribe CLI.

Dynamically discovers audio exhibit cards from the Neon PostgreSQL database,
downloads the master audio files from Cloudflare R2, transcribes speech using
multimodal Gemini AI to produce verbatim speaker-dialogue transcripts,
updates PostgreSQL (cards, card_details, card_search), and cleans up unofficial
transcript PDFs from R2.

Usage:
  uv run python scripts/refetch_audio_transcripts.py [--all] [--initial] [--filter <str>] [exhibits ...]
  uv run python scripts/refetch_audio_transcripts.py --dry-run
  uv run python scripts/refetch_audio_transcripts.py 1348-1 1657A
"""

import argparse
import json
import os
import re
import subprocess
import sys
import time
import urllib.parse
from pathlib import Path
from typing import Any, Dict, List, Optional, Set, Tuple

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

# Reliable Gemini models for audio transcription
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

INITIAL_JURY_EXHIBITS = {
    "Trial Exh. 1348-1",
    "Trial Exh. 1348-2",
    "Trial Exh. 1348-3",
    "Trial Exh. 1348-4",
    "Trial Exh. 1348-5",
    "Trial Exh. 1348-6",
    "Trial Exh. 1348-7",
    "Trial Exh. 1349-1",
}


def to_search_tokens(text: str) -> str:
    """Produces space-separated unique search tokens identical to client/indexer."""
    cleaned = re.sub(r"[^\w\s-]", " ", text.lower())
    tokens = [t for t in cleaned.split() if len(t) >= 2]
    return " ".join(dict.fromkeys(tokens))


def discover_audio_cards(conn: Any) -> List[Dict[str, Any]]:
    """Queries all audio cards from PostgreSQL and extracts exhibit metadata."""
    cur = conn.cursor()
    cur.execute(
        """
        SELECT id, exhibit, card_json, start_time_utc
        FROM cards
        WHERE channel = 'audio'
        ORDER BY start_time_utc ASC, id ASC;
        """
    )
    rows = cur.fetchall()
    cards: List[Dict[str, Any]] = []

    for row in rows:
        card_id = row[0]
        exhibit = row[1]
        card_json = row[2] if isinstance(row[2], dict) else json.loads(row[2])

        prov = card_json.get("provenance") or {}
        audio_file = card_json.get("audio_file") or prov.get("audio_file") or f"{exhibit}.wav"
        audio_url = card_json.get("audio_url") or prov.get("audio_url") or f"audio/{urllib.parse.quote(audio_file)}"
        prov_fn = prov.get("filename")

        cards.append({
            "id": card_id,
            "exhibit": exhibit,
            "card_json": card_json,
            "audio_file": audio_file,
            "audio_url": audio_url,
            "prov_filename": prov_fn,
            "start_time_utc": row[3],
        })

    cur.close()
    return cards


def resolve_r2_keys(
    audio_file: str,
    exhibit: str,
    prov_filename: Optional[str],
    remote_keys: Set[str],
) -> Tuple[Optional[str], List[str]]:
    """Resolves the audio object key and any matching unofficial transcript PDFs in R2."""
    clean_exh = exhibit.replace("Trial Exh. ", "")
    enc_audio = audio_file.replace(" ", "%20")

    audio_candidates = [
        f"audio/{audio_file}",
        audio_file,
        f"audio/{enc_audio}",
        f"audio/{clean_exh}.wav",
        f"audio/Trial Exh. {clean_exh}.wav",
        f"{clean_exh}.wav",
        f"Trial Exh. {clean_exh}.wav",
    ]
    r2_audio_key = next((k for k in audio_candidates if k in remote_keys), None)

    pdf_candidates = [
        f"{exhibit}.pdf",
        f"{clean_exh}.pdf",
        f"Trial Exh. {clean_exh}.pdf",
        f"trial-exh-{clean_exh.lower()}.pdf",
        prov_filename,
    ]
    r2_pdf_keys = [
        k for k in pdf_candidates
        if k and k.endswith(".pdf") and k in remote_keys
    ]

    return r2_audio_key, list(dict.fromkeys(r2_pdf_keys))


def refetch_audio_exhibits(
    exhibits_filter: Optional[List[str]] = None,
    filter_substring: Optional[str] = None,
    initial_only: bool = False,
    force: bool = False,
    delete_pdfs: bool = True,
    dry_run: bool = False,
    limit: Optional[int] = None,
) -> List[Dict[str, Any]]:
    """Executes generic discovery, transcription, and database sync for audio exhibits."""
    pg_url = os.getenv("POSTGRES_URL") or os.getenv("DATABASE_URL")
    if not pg_url:
        print("Error: POSTGRES_URL environment variable is required", file=sys.stderr)
        sys.exit(1)

    api_key = os.getenv("GEMINI_API_KEY", "").strip("\"'")
    if not dry_run and not api_key:
        print("Error: GEMINI_API_KEY environment variable is required", file=sys.stderr)
        sys.exit(1)

    import psycopg2

    conn = psycopg2.connect(pg_url)
    conn.autocommit = True

    try:
        cards = discover_audio_cards(conn)
        print(f"Discovered {len(cards)} audio cards in Neon PostgreSQL.")

        r2 = R2BlobStorage()
        s3_client = r2._get_client()
        remote_keys = set(r2.list_remote_objects().keys())

        # Filter items
        filtered: List[Dict[str, Any]] = []
        for c in cards:
            exh = c["exhibit"]
            exh_norm = normalize_exhibit_name(exh)

            if initial_only and exh not in INITIAL_JURY_EXHIBITS:
                continue

            if filter_substring and filter_substring.lower() not in exh.lower() and filter_substring.lower() not in c["id"].lower():
                continue

            if exhibits_filter:
                match = any(
                    ef.lower() in exh.lower() or ef.lower() in exh_norm.lower() or ef.lower() in c["id"].lower()
                    for ef in exhibits_filter
                )
                if not match:
                    continue

            r2_audio_key, r2_pdf_keys = resolve_r2_keys(
                c["audio_file"], exh, c["prov_filename"], remote_keys
            )
            filtered.append({
                **c,
                "r2_audio_key": r2_audio_key,
                "r2_pdf_keys": r2_pdf_keys,
            })

        if limit and limit > 0:
            filtered = filtered[:limit]

        print(f"Targeting {len(filtered)} audio exhibit(s) for refetch/sync.\n")

        if dry_run:
            print("=" * 65)
            print(" DRY RUN PREVIEW")
            print("=" * 65)
            for idx, item in enumerate(filtered, start=1):
                print(f"[{idx}/{len(filtered)}] {item['exhibit']} ({item['id']})")
                print(f"  Audio File:   {item['audio_file']}")
                print(f"  R2 Audio Key: {item['r2_audio_key']}")
                print(f"  R2 PDF Keys:  {item['r2_pdf_keys']}")
            return filtered

        results: List[Dict[str, Any]] = []
        cur = conn.cursor()

        for idx, item in enumerate(filtered, start=1):
            exh = item["exhibit"]
            card_id = item["id"]
            fn = item["audio_file"]
            r2_audio_key = item["r2_audio_key"]

            print(f"[{idx}/{len(filtered)}] Processing {exh} ({fn})...")

            if not r2_audio_key:
                print(f"  -> WARNING: Master audio key not found in R2 for {exh}! Skipping.")
                continue

            local_audio = AUDIO_DIR / fn
            if not local_audio.exists():
                print(f"  -> Downloading s3://{r2.bucket_name}/{r2_audio_key}...")
                s3_client.download_file(r2.bucket_name, r2_audio_key, str(local_audio))

            duration_str = tae.get_audio_duration_str(local_audio)
            size_mb = local_audio.stat().st_size / (1024 * 1024)
            print(f"  -> Audio ready: {size_mb:.2f} MB, duration {duration_str or 'unknown'}")

            # Transcribe with Gemini
            cache_file = CACHE_DIR / f"{normalize_exhibit_name(exh).replace('/', '_')}.json"
            if force and cache_file.exists():
                try:
                    cache_file.unlink()
                except Exception:
                    pass

            print("  -> Transcribing verbatim speech with Gemini AI...")
            ai_data = tae.transcribe_audio_file(local_audio, exh, [api_key])

            transcript = ai_data.get("transcript") or ""
            anchor_quote = ai_data.get("anchor_quote") or ""
            title = ai_data.get("title") or f"Audio Exhibit: {exh}"
            from_actor = ai_data.get("from_actor") or "Elizabeth Holmes"
            to_actors = ai_data.get("to_actors") or ["Theranos Investors"]
            topics = ai_data.get("topics") or []

            print(f"  -> Transcribed: '{title}' ({len(transcript)} chars, quote: '{anchor_quote[:60]}...')")

            # Update card_json
            card_json = item["card_json"]
            card_json["title"] = title
            card_json["anchor_quote"] = anchor_quote
            card_json["transcript"] = transcript
            card_json["actors"] = {
                "from": from_actor,
                "to": to_actors,
            }
            if duration_str:
                card_json["audio_duration"] = duration_str
            card_json["audio_file"] = fn
            card_json["audio_url"] = f"audio/{urllib.parse.quote(fn)}"
            if topics:
                card_json["topics"] = topics

            # Clean provenance (remove unofficial PDF filename)
            prov = card_json.get("provenance") or {}
            prov["exhibit"] = exh
            prov["audio_file"] = fn
            prov["audio_url"] = card_json["audio_url"]
            prov.pop("filename", None)
            card_json["provenance"] = prov

            participants = set(card_json.get("participants") or [])
            if from_actor:
                participants.add(from_actor)
            for a in to_actors:
                participants.add(a)
            card_json["participants"] = list(participants)

            # Fetch detail_json
            cur.execute("SELECT detail_json FROM card_details WHERE card_id = %s", (card_id,))
            detail_row = cur.fetchone()
            if detail_row:
                detail_json = detail_row[0] if isinstance(detail_row[0], dict) else json.loads(detail_row[0])
            else:
                detail_json = {}

            detail_json["title"] = title
            detail_json["anchor_quote"] = anchor_quote
            detail_json["transcript"] = transcript
            detail_json["actors"] = card_json["actors"]
            detail_json["audio_duration"] = card_json.get("audio_duration")
            detail_json["audio_file"] = fn
            detail_json["audio_url"] = card_json["audio_url"]
            detail_json["provenance"] = prov
            detail_json["participants"] = card_json["participants"]

            search_tokens = to_search_tokens(
                f"{exh} {title} {from_actor} {' '.join(to_actors)} {anchor_quote} {transcript}"
            )

            # Update PostgreSQL tables
            cur.execute(
                "UPDATE cards SET card_json = %s WHERE id = %s",
                (json.dumps(card_json, ensure_ascii=False), card_id),
            )
            cur.execute(
                """
                INSERT INTO card_details (card_id, detail_json)
                VALUES (%s, %s)
                ON CONFLICT (card_id) DO UPDATE SET detail_json = EXCLUDED.detail_json
                """,
                (card_id, json.dumps(detail_json, ensure_ascii=False)),
            )
            cur.execute(
                """
                INSERT INTO card_search (card_id, search_text)
                VALUES (%s, %s)
                ON CONFLICT (card_id) DO UPDATE SET search_text = EXCLUDED.search_text
                """,
                (card_id, search_tokens),
            )

            # Delete unofficial transcript PDFs from R2
            if delete_pdfs and item["r2_pdf_keys"]:
                for pdf_key in item["r2_pdf_keys"]:
                    try:
                        s3_client.delete_object(Bucket=r2.bucket_name, Key=pdf_key)
                        print(f"  -> Deleted unofficial transcript PDF s3://{r2.bucket_name}/{pdf_key}")
                    except Exception as e:
                        print(f"  -> Note deleting {pdf_key}: {e}")

            print(f"  -> Successfully updated Neon PostgreSQL for {card_id}\n")
            results.append({
                "id": card_id,
                "exhibit": exh,
                "title": title,
                "duration": duration_str,
                "transcript_length": len(transcript),
            })

        cur.close()
        return results

    finally:
        conn.close()


def main():
    parser = argparse.ArgumentParser(
        description="Generic audio exhibit refetch and transcription CLI for Theranos timeline."
    )
    parser.add_argument(
        "exhibits",
        nargs="*",
        help="Optional exhibit IDs or numbers to refetch (e.g. '1348-1', '1657A', 'Trial Exh. 5474AB2')",
    )
    parser.add_argument(
        "--filter",
        "-f",
        help="Filter audio exhibits by substring (e.g. '1348', 'jury')",
    )
    parser.add_argument(
        "--all",
        "-a",
        action="store_true",
        help="Refetch all audio exhibits found in the database",
    )
    parser.add_argument(
        "--initial",
        action="store_true",
        help="Refetch the 8 initial jury audio exhibits (Trial Exh. 1348-1..7, 1349-1)",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Bypass AI cache and re-transcribe from scratch",
    )
    parser.add_argument(
        "--no-delete-pdfs",
        action="store_true",
        help="Do not delete unofficial transcript PDFs from R2",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Preview matching audio exhibits and planned operations without downloading or mutating",
    )
    parser.add_argument(
        "--limit",
        "-l",
        type=int,
        default=None,
        help="Limit number of exhibits to process",
    )

    args = parser.parse_args()

    # Determine filter behavior
    initial_only = args.initial
    exhibits_filter = args.exhibits if args.exhibits else None
    filter_substring = args.filter

    # If invoked via refetch_initial_audio_transcripts without targeting flags, default to initial exhibits
    if (
        Path(sys.argv[0]).stem == "refetch_initial_audio_transcripts"
        and not args.all
        and not exhibits_filter
        and not filter_substring
    ):
        initial_only = True

    print("=" * 65)
    print(" Theranos Trial Exhibits - Generic Audio Refetch CLI")
    print("=" * 65)

    refetch_audio_exhibits(
        exhibits_filter=exhibits_filter,
        filter_substring=filter_substring,
        initial_only=initial_only,
        force=args.force,
        delete_pdfs=not args.no_delete_pdfs,
        dry_run=args.dry_run,
        limit=args.limit,
    )


if __name__ == "__main__":
    main()
