#!/usr/bin/env python3
"""
Transcribes CAND courtroom audio exhibits (.wav, .m4a) using Gemini multimodal AI,
extracts speaker turns, anchor quotes, and forensic metadata, and syncs the resulting
audio cards into Cloudflare D1 (theranos-timeline).
"""

import base64
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

project_root = Path(__file__).resolve().parent.parent
if str(project_root) not in sys.path:
    sys.path.insert(0, str(project_root))

from theranos_parser.cand_pipeline import (
    CloudflareD1Storage,
    ExhibitIngestor,
    R2BlobStorage,
    load_env_file,
    normalize_exhibit_name,
)
from theranos_parser.time_utils import parse_and_normalize_timestamp

load_env_file()

CACHE_DIR = Path(".ai_cache") / "audio_transcripts"
CACHE_DIR.mkdir(parents=True, exist_ok=True)

USER_AGENT = "Mozilla/5.0 (compatible; TheranosEvidenceSync/1.0; +https://github.com/jorotodorovv/theranos)"

GEMINI_MODELS = [
    "gemini-3.5-flash",
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-3.8-flash",
    "gemini-3.7-flash",
    "gemini-3.6-flash",
    "gemini-3-flash-preview",
]


def get_audio_duration_str(file_path: Path) -> str:
    """Uses ffprobe to extract MM:SS duration from an audio file."""
    try:
        res = subprocess.run(
            [
                "ffprobe",
                "-v", "error",
                "-show_entries", "format=duration",
                "-of", "default=noprint_wrappers=1:nokey=1",
                str(file_path),
            ],
            capture_output=True,
            text=True,
            timeout=15,
        )
        sec = float(res.stdout.strip())
        m = int(sec // 60)
        s = int(sec % 60)
        return f"{m}:{s:02d}"
    except Exception:
        return ""


def upload_to_gemini_files_api(api_key: str, file_path: Path, mime_type: str) -> Tuple[str, str]:
    """Uploads large audio file to Gemini Files API and waits for ACTIVE state."""
    file_bytes = file_path.read_bytes()
    init_url = f"https://generativelanguage.googleapis.com/upload/v1beta/files?key={urllib.parse.quote(api_key)}"
    init_req = urllib.request.Request(
        init_url,
        data=json.dumps({"file": {"display_name": file_path.name}}).encode("utf-8"),
        headers={
            "X-Goog-Upload-Protocol": "resumable",
            "X-Goog-Upload-Command": "start",
            "X-Goog-Upload-Header-Content-Length": str(len(file_bytes)),
            "X-Goog-Upload-Header-Content-Type": mime_type,
            "Content-Type": "application/json",
        },
        method="POST",
    )
    with urllib.request.urlopen(init_req, timeout=60) as resp:
        upload_url = resp.headers.get("X-Goog-Upload-URL") or resp.headers.get("x-goog-upload-url")

    if not upload_url:
        raise RuntimeError("Gemini Files API did not return upload URL")

    up_req = urllib.request.Request(
        upload_url,
        data=file_bytes,
        headers={
            "Content-Length": str(len(file_bytes)),
            "X-Goog-Upload-Offset": "0",
            "X-Goog-Upload-Command": "upload, finalize",
        },
        method="POST",
    )
    with urllib.request.urlopen(up_req, timeout=300) as resp:
        file_info = json.loads(resp.read().decode("utf-8")).get("file", {})

    file_uri = file_info.get("uri")
    file_name = file_info.get("name")
    state = file_info.get("state", "ACTIVE")

    poll = 0
    while state == "PROCESSING" and poll < 15:
        time.sleep(2.0)
        poll += 1
        check_url = f"https://generativelanguage.googleapis.com/v1beta/{file_name}?key={urllib.parse.quote(api_key)}"
        with urllib.request.urlopen(check_url, timeout=30) as check_resp:
            check_data = json.loads(check_resp.read().decode("utf-8"))
            state = check_data.get("state", "ACTIVE")

    if not file_uri or not file_name:
        raise RuntimeError(f"Invalid Gemini Files API response: {file_info}")

    return file_uri, file_name


def delete_gemini_file(api_key: str, file_name: str) -> None:
    try:
        del_url = f"https://generativelanguage.googleapis.com/v1beta/{file_name}?key={urllib.parse.quote(api_key)}"
        req = urllib.request.Request(del_url, method="DELETE")
        with urllib.request.urlopen(req, timeout=15):
            pass
    except Exception:
        pass


SYSTEM_AUDIO_PROMPT = """You are an expert legal forensic analyst transcribing admitted trial exhibit audio in USA v. Elizabeth Holmes & Ramesh "Sunny" Balwani (18-CR-258, Northern District of California).

Given this courtroom audio recording, transcribe the speech verbatim, identify speakers accurately (e.g., Elizabeth Holmes, Sunny Balwani, Bryan Tolbert, Safeway executives, Walgreens executives, investor call participants), and extract key chronological evidence as JSON.

Format your response strictly as JSON with this schema:
{
  "title": "Descriptive title of the audio recording (e.g. Holmes Pitch: Claims of Military Deployment & Walgreens Rollout)",
  "timestamp_utc": "ISO-8601 UTC timestamp of when the recording was made (e.g. 2013-12-20T17:00:00Z or approximate year-month-01T12:00:00Z if only month/year is known)",
  "track": "public_representation" (for investor pitches, partner calls, media) or "private_reality" (for internal employee discussions),
  "from_actor": "Primary speaker (e.g. Elizabeth Holmes or Ramesh \"Sunny\" Balwani)",
  "to_actors": ["List of identified listeners/interlocutors, e.g. Theranos Investors, Safeway Executives, etc."],
  "anchor_quote": "The single most substantive, striking, or legally significant quote spoken in the recording",
  "transcript": "Verbatim full transcript with Speaker: dialogue formatting\\n\\nSpeaker 1: ...\\nSpeaker 2: ...",
  "topics": ["3 to 5 key topical tags discussed, e.g. Military contracts, Replacing phlebotomy, 60% lab variance, Retail rollout"],
  "tags": ["audio", "recording", "trial_exhibit", "investor_call", "jury_evidence"]
}
"""


def transcribe_audio_file(
    file_path: Path,
    exhibit_id: str,
    api_keys: List[str],
) -> Dict[str, Any]:
    """Transcribes an audio file using Gemini model rotation and returns parsed JSON."""
    cache_file = CACHE_DIR / f"{normalize_exhibit_name(exhibit_id).replace('/', '_')}.json"
    if cache_file.exists():
        try:
            return json.loads(cache_file.read_text(encoding="utf-8"))
        except Exception:
            pass

    size = file_path.stat().st_size
    ext = file_path.suffix.lower()
    mime_type = "audio/wav" if ext == ".wav" else "audio/mp4"

    model_idx = 0
    key_idx = 0
    attempts = 0
    max_attempts = len(GEMINI_MODELS) * 2

    while attempts < max_attempts:
        attempts += 1
        model = GEMINI_MODELS[model_idx % len(GEMINI_MODELS)]
        api_key = api_keys[key_idx % len(api_keys)]
        uploaded_file_name = None

        try:
            parts = []
            if size > 14 * 1024 * 1024:
                file_uri, uploaded_file_name = upload_to_gemini_files_api(api_key, file_path, mime_type)
                parts.append({"file_data": {"mime_type": mime_type, "file_uri": file_uri}})
            else:
                b64 = base64.b64encode(file_path.read_bytes()).decode("ascii")
                parts.append({"inline_data": {"mime_type": mime_type, "data": b64}})

            instruction = (
                f"{SYSTEM_AUDIO_PROMPT}\n\nExhibit ID: {exhibit_id}\nSource Filename: {file_path.name}\n"
            )
            parts.append({"text": instruction})

            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={urllib.parse.quote(api_key)}"
            payload = {
                "contents": [{"parts": parts}],
                "generationConfig": {
                    "temperature": 0.1,
                    "maxOutputTokens": 4096,
                    "responseMimeType": "application/json",
                },
            }
            req = urllib.request.Request(
                url,
                data=json.dumps(payload).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=120) as resp:
                resp_data = json.loads(resp.read().decode("utf-8"))

            cand = resp_data.get("candidates", [{}])[0].get("content", {}).get("parts", [{}])[0].get("text", "")
            if not cand:
                raise RuntimeError(f"Empty candidate response: {resp_data}")

            parsed = json.loads(cand)
            cache_file.write_text(json.dumps(parsed, indent=2, ensure_ascii=False), encoding="utf-8")
            return parsed

        except urllib.error.HTTPError as he:
            status = he.code
            err_body = he.read().decode("utf-8", errors="ignore")
            print(f"  [AI Router] HTTP {status} on {model}: {err_body[:160]}", file=sys.stderr)
            if status == 429 or status == 503:
                model_idx += 1
                time.sleep(2.0)
            else:
                key_idx += 1
                model_idx += 1
        except Exception as e:
            print(f"  [AI Router] Error on {model}: {e}", file=sys.stderr)
            model_idx += 1
            time.sleep(2.0)
        finally:
            if uploaded_file_name:
                delete_gemini_file(api_key, uploaded_file_name)

    raise RuntimeError(f"Failed to transcribe {file_path.name} after {attempts} attempts across models")


def main():
    print("=" * 60)
    print(" CAND Trial Exhibits Audio Transcription & Synchronization")
    print("=" * 60)

    api_keys = [k.strip() for k in os.getenv("GEMINI_API_KEY", "").split(",") if k.strip()]
    if not api_keys:
        print("Error: GEMINI_API_KEY environment variable not set.", file=sys.stderr)
        sys.exit(1)

    with open("data/cand_manifest.json", "r", encoding="utf-8") as f:
        manifest = json.load(f)["exhibits"]

    d1 = CloudflareD1Storage()
    existing_cards = d1.query("SELECT exhibit, card_json FROM cards WHERE channel = 'audio';")
    existing_exhibits = set()
    for r in existing_cards:
        c = json.loads(r["card_json"])
        exh = r["exhibit"]
        existing_exhibits.add(exh)
        prov_exh = (c.get("provenance") or {}).get("exhibit")
        if prov_exh:
            existing_exhibits.add(prov_exh)

    # Collect audio files to transcribe
    queue = []
    for exh_id, exh_data in sorted(manifest.items()):
        for f in exh_data.get("files", []):
            fn = f.get("filename", "")
            ext = fn.split(".")[-1].lower() if "." in fn else ""
            if ext in ("wav", "m4a"):
                if exh_id in existing_exhibits or fn.replace(".wav", "") in existing_exhibits:
                    continue
                queue.append({
                    "exhibit_id": exh_id,
                    "filename": fn,
                    "url": f.get("url"),
                    "size": f.get("size", 0),
                    "ext": ext,
                })

    print(f"Found {len(queue)} audio recording(s) to transcribe and ingest.")

    raw_items = []
    tmp_dir = Path(tempfile.mkdtemp(prefix="cand_audio_"))

    try:
        for idx, item in enumerate(queue, start=1):
            exh_id = item["exhibit_id"]
            fn = item["filename"]
            url = item["url"].replace("&amp;", "%26")
            ext = item["ext"]
            print(f"\n[{idx}/{len(queue)}] Processing {exh_id} ({fn})...")

            local_audio = tmp_dir / fn
            if not local_audio.exists():
                print(f"  -> Downloading audio from {url}...")
                req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
                with urllib.request.urlopen(req, timeout=60) as resp, open(local_audio, "wb") as out:
                    shutil.copyfileobj(resp, out)

            duration_str = get_audio_duration_str(local_audio)
            print(f"  -> Duration: {duration_str or 'Unknown'}, Size: {local_audio.stat().st_size / (1024*1024):.2f} MB")

            print(f"  -> Transcribing with Gemini...")
            ai_data = transcribe_audio_file(local_audio, exh_id, api_keys)

            raw_ts = ai_data.get("timestamp_utc") or "2013-12-20T17:00:00Z"
            norm_ts, display_time, _ = parse_and_normalize_timestamp(raw_ts)

            from_actor = ai_data.get("from_actor") or "Elizabeth Holmes"
            to_actors = ai_data.get("to_actors") or ["Theranos Investors"]
            anchor_quote = ai_data.get("anchor_quote") or ""
            transcript = ai_data.get("transcript") or ""
            title = ai_data.get("title") or f"Audio Recording: {exh_id}"
            track = ai_data.get("track") or "public_representation"
            topics = ai_data.get("topics") or []
            tags = ai_data.get("tags") or ["audio", "recording", "trial_exhibit"]

            raw_item = {
                "timestamp_utc": norm_ts,
                "display_time": display_time,
                "channel": "audio",
                "track": track,
                "actors": {
                    "from": from_actor,
                    "to": to_actors,
                },
                "title": title,
                "quote": anchor_quote,
                "provenance": {
                    "exhibit": exh_id,
                    "page": 1,
                    "filename": f"{exh_id}.pdf",
                    "audio_file": fn,
                    "audio_url": f"audio/{fn}",
                },
                "audio_file": fn,
                "audio_url": f"audio/{fn}",
                "audio_duration": duration_str,
                "transcript": transcript,
                "topics": topics,
                "tags": tags,
                "attachment": {
                    "filename": fn,
                    "url": f"audio/{fn}",
                    "type": ext,
                },
            }
            raw_items.append(raw_item)
            print(f"  -> Successfully transcribed: \"{title}\"")

        if not raw_items:
            print("\nNo new audio items to ingest.")
            return

        print(f"\nCompiling and syncing {len(raw_items)} audio records into Cloudflare D1 cards...")
        with tempfile.NamedTemporaryFile(mode="w", suffix=".json", delete=False, encoding="utf-8") as tmp:
            json.dump(raw_items, tmp, indent=2, ensure_ascii=False)
            tmp_json = Path(tmp.name)

        ingestor = ExhibitIngestor()
        success = ingestor.compile_cards(remote=True, import_json=tmp_json)
        if success:
            print("\nSuccessfully synced audio cards into Cloudflare D1!")
        else:
            print("\nWarning: Card compilation script returned non-zero exit code.", file=sys.stderr)

    finally:
        if tmp_dir.exists():
            shutil.rmtree(tmp_dir)
            print("Cleaned temporary audio files from disk.")


if __name__ == "__main__":
    main()
