"""End-to-end exhibit synchronization pipeline for files.cand.uscourts.gov.

Synchronization sources of truth:
  - Cloudflare R2 Blob Storage: Raw trial exhibit files (PDFs, spreadsheets, audio, images)
  - Cloudflare D1 Database: Structured timeline raw_evidence and compiled timeline cards

Pipeline:
  1. Indexing/crawling court exhibits from California Northern District (CAND) server
  2. Querying R2 remote storage directly (via ListObjectsV2) for uploaded exhibit files
  3. Downloading exhibits in batches to staging (with optional immediate R2 upload)
  4. Uploading exhibit assets to R2 blob storage into designated folders:
     - root: stored at top-level (e.g. exhibit PDFs)
     - attachments: spreadsheets, documents, secondary exhibits
     - assets: images, photos, illustrations
     - audio: recorded testimony, phone calls, audio clips
     - custom: any new folder specified by caller/CLI
  5. Ingesting exhibits into the EvidencePipeline, syncing raw_evidence and compiled
     timeline cards directly to Cloudflare D1
"""

from __future__ import annotations

import argparse
import concurrent.futures
import hashlib
import html
import json
import os
import shutil
import re
import sqlite3
import subprocess
import sys
import tempfile
import time
import urllib.parse
import urllib.request
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional, Set, Tuple

DEFAULT_CAND_ROOT_URL = "https://files.cand.uscourts.gov/files/18-CR-258%20USA%20v.%20Holmes/"
DEFAULT_MANIFEST_PATH = Path("data/cand_manifest.json")
DEFAULT_STAGED_DIR = Path("staged_exhibits")
DEFAULT_D1_DATABASE_ID = os.getenv("D1_DATABASE_ID", "")
DEFAULT_D1_DATABASE_NAME = os.getenv("D1_DATABASE_NAME", "theranos-timeline")


def load_env_file(env_path: Path | str = ".env") -> None:
    """Loads key-value pairs from .env into os.environ if not already set."""
    p = Path(env_path)
    if not p.exists():
        p = Path(__file__).resolve().parent.parent / ".env"
    if p.exists():
        try:
            for line in p.read_text(encoding="utf-8").splitlines():
                line = line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                k, v = line.split("=", 1)
                k = k.strip()
                v = v.strip().strip('"').strip("'")
                if k not in os.environ:
                    os.environ[k] = v
        except Exception:
            pass


load_env_file()

USER_AGENT = "Mozilla/5.0 (compatible; TheranosEvidenceSync/1.0; +https://github.com/jorotodorovv/theranos)"

MIME_MAP: Dict[str, Tuple[str, str]] = {
    ".pdf": ("application/pdf", "inline"),
    ".png": ("image/png", "inline"),
    ".jpg": ("image/jpeg", "inline"),
    ".jpeg": ("image/jpeg", "inline"),
    ".svg": ("image/svg+xml", "inline"),
    ".webp": ("image/webp", "inline"),
    ".gif": ("image/gif", "inline"),
    ".txt": ("text/plain; charset=utf-8", "inline"),
    ".csv": ("text/csv; charset=utf-8", "attachment"),
    ".xls": ("application/vnd.ms-excel", "attachment"),
    ".xlsx": ("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "attachment"),
    ".xlsm": ("application/vnd.ms-excel.sheet.macroEnabled.12", "attachment"),
    ".doc": ("application/msword", "attachment"),
    ".docx": ("application/vnd.openxmlformats-officedocument.wordprocessingml.document", "attachment"),
    ".ppt": ("application/vnd.ms-powerpoint", "attachment"),
    ".pptx": ("application/vnd.openxmlformats-officedocument.presentationml.presentation", "attachment"),
    ".wav": ("audio/wav", "inline"),
    ".mp3": ("audio/mpeg", "inline"),
    ".m4a": ("audio/mp4", "inline"),
    ".mp4": ("video/mp4", "inline"),
    ".mov": ("video/quicktime", "inline"),
}

IGNORED_SERVER_FILES = {
    "dg1__ds_dir_hdr",
    "thumbs.db",
    ".ds_store",
    "desktop.ini",
}


@dataclass
class CandFileEntry:
    filename: str
    url: str
    size: int
    timestamp: str
    file_type: str
    recommended_folder: str


@dataclass
class CandExhibitEntry:
    exhibit_id: str
    raw_dir_name: str
    dir_url: str
    files: List[CandFileEntry] = field(default_factory=list)


def normalize_exhibit_name(raw_name: str) -> str:
    """Normalizes directory/file exhibit names (e.g., fixes 'Tiral Exh.' typos)."""
    cleaned = raw_name.strip().rstrip("/")
    cleaned = re.sub(r"^Tiral\s+Exh\.?", "Trial Exh.", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"^Trial\s+Exh([0-9])", r"Trial Exh. \1", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s+", " ", cleaned)
    return cleaned


def canonical_pdf_filename(exhibit_id: str, filename: str) -> str:
    """Returns canonical R2 root key for an exhibit PDF ('<exhibit_id>.pdf' or '<exhibit_id> Attachment.pdf')."""
    norm_exh = normalize_exhibit_name(exhibit_id)
    lower = filename.lower()
    is_combined_email = "email and " in lower or "email &" in lower or "email &amp;" in lower
    if not is_combined_email and ("attachment" in lower or "part 2" in lower):
        return f"{norm_exh} Attachment.pdf"
    return f"{norm_exh}.pdf"


def determine_blob_folder(filename: str | Path, explicit_folder: Optional[str] = None) -> str:
    """
    Determines the target folder inside the R2 bucket for an exhibit asset.

    Supported built-in conventions:
      - 'root' or '': placed directly at bucket root (default for primary trial exhibit PDFs)
      - 'attachments': spreadsheets (.xls, .xlsx, .csv), Word docs, or files with 'attachment' in name
      - 'assets': images (.png, .jpg, .jpeg, .svg, .webp, .gif)
      - 'audio': audio/video recordings (.wav, .mp3, .m4a, .mp4, .mov)
      - Any custom folder string (e.g. 'forensics/logs'): creates/uses that folder path in R2
    """
    if explicit_folder is not None:
        cleaned = explicit_folder.strip().strip("/")
        if cleaned.lower() in ("root", "", "."):
            return ""
        return cleaned

    p = Path(filename)
    ext = p.suffix.lower()
    name_lower = p.name.lower()

    if ext in (".wav", ".mp3", ".m4a", ".aac", ".ogg", ".flac", ".mp4", ".mov"):
        return "audio"

    if ext in (".png", ".jpg", ".jpeg", ".svg", ".webp", ".gif", ".bmp", ".tiff"):
        return "assets"

    if ext in (".xls", ".xlsx", ".xlsm", ".csv", ".doc", ".docx", ".ppt", ".pptx"):
        return "attachments"

    return ""


def parse_iis_directory_listing(
    html_text: str, base_url: str
) -> Tuple[List[Tuple[str, str]], List[Tuple[str, str, int, str]]]:
    """
    Parses the Microsoft-IIS/8.5 directory listing HTML from files.cand.uscourts.gov.

    Returns:
      - directories: List of (full_url, dir_display_name)
      - files: List of (full_url, filename, size_bytes, timestamp_str)
    """
    directories: List[Tuple[str, str]] = []
    files: List[Tuple[str, str, int, str]] = []

    pattern = re.compile(
        r"(\d{1,2}/\d{1,2}/\d{4}\s+\d{1,2}:\d{2}\s+(?:AM|PM))\s+"
        r"(&lt;dir&gt;|<dir>|\d+)\s+"
        r'<A\s+HREF="([^"]+)">([^<]+)</A>',
        re.IGNORECASE,
    )

    for match in pattern.finditer(html_text):
        ts_str = re.sub(r"\s+", " ", match.group(1).strip())
        size_or_dir = match.group(2).strip().lower()
        href = html.unescape(match.group(3).strip())
        display_name = html.unescape(match.group(4).strip())

        if display_name.lower() == "[to parent directory]":
            continue

        if display_name.lower() in IGNORED_SERVER_FILES:
            continue

        full_url = urllib.parse.urljoin(base_url, href)

        if "dir" in size_or_dir:
            directories.append((full_url, display_name))
        else:
            try:
                size_bytes = int(size_or_dir)
            except ValueError:
                size_bytes = 0
            files.append((full_url, display_name, size_bytes, ts_str))

    return directories, files


class CandCrawler:
    """Crawls the court IIS directory listing and builds the complete exhibits manifest."""

    def __init__(self, root_url: str = DEFAULT_CAND_ROOT_URL, timeout: int = 30):
        self.root_url = root_url
        self.timeout = timeout

    def _fetch_html(self, url: str) -> str:
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
        with urllib.request.urlopen(req, timeout=self.timeout) as resp:
            return resp.read().decode("utf-8", errors="replace")

    def _crawl_subdir(self, dir_url: str, raw_name: str) -> CandExhibitEntry:
        norm_id = normalize_exhibit_name(raw_name)
        entry = CandExhibitEntry(exhibit_id=norm_id, raw_dir_name=raw_name, dir_url=dir_url)
        try:
            sub_html = self._fetch_html(dir_url)
            _, sub_files = parse_iis_directory_listing(sub_html, dir_url)
            for f_url, f_name, f_size, f_ts in sub_files:
                ext = Path(f_name).suffix.lower().lstrip(".") or "unknown"
                rec_folder = determine_blob_folder(f_name) or "root"
                entry.files.append(
                    CandFileEntry(
                        filename=f_name,
                        url=f_url,
                        size=f_size,
                        timestamp=f_ts,
                        file_type=ext,
                        recommended_folder=rec_folder,
                    )
                )
        except Exception as e:
            print(f"Warning: Failed to crawl {dir_url}: {e}", file=sys.stderr)
        return entry

    def build_manifest(self, max_workers: int = 8, progress_callback=None) -> Dict[str, Any]:
        print(f"Fetching root directory: {self.root_url}")
        root_html = self._fetch_html(self.root_url)
        dirs, root_files = parse_iis_directory_listing(root_html, self.root_url)

        exhibits: Dict[str, Any] = {}

        for f_url, f_name, f_size, f_ts in root_files:
            ex_id = normalize_exhibit_name(Path(f_name).stem)
            ext = Path(f_name).suffix.lower().lstrip(".") or "unknown"
            rec_folder = determine_blob_folder(f_name) or "root"
            exhibits[ex_id] = {
                "exhibit_id": ex_id,
                "raw_dir_name": "",
                "dir_url": self.root_url,
                "files": [
                    asdict(
                        CandFileEntry(
                            filename=f_name,
                            url=f_url,
                            size=f_size,
                            timestamp=f_ts,
                            file_type=ext,
                            recommended_folder=rec_folder,
                        )
                    )
                ],
            }

        total_dirs = len(dirs)
        print(f"Found {total_dirs} exhibit directories and {len(root_files)} root files. Crawling subdirectories...")

        completed = 0
        with concurrent.futures.ThreadPoolExecutor(max_workers=max_workers) as executor:
            future_to_dir = {
                executor.submit(self._crawl_subdir, d_url, d_name): (d_url, d_name)
                for d_url, d_name in dirs
            }
            for future in concurrent.futures.as_completed(future_to_dir):
                entry = future.result()
                if entry.files:
                    exhibits[entry.exhibit_id] = {
                        "exhibit_id": entry.exhibit_id,
                        "raw_dir_name": entry.raw_dir_name,
                        "dir_url": entry.dir_url,
                        "files": [asdict(f) for f in entry.files],
                    }
                completed += 1
                if progress_callback:
                    progress_callback(completed, total_dirs)
                elif completed % 50 == 0 or completed == total_dirs:
                    print(f"Indexed {completed}/{total_dirs} directories ({completed * 100 // total_dirs}%)...")

        total_files = sum(len(e["files"]) for e in exhibits.values())
        manifest = {
            "generated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "root_url": self.root_url,
            "total_exhibits": len(exhibits),
            "total_files": total_files,
            "exhibits": dict(sorted(exhibits.items())),
        }
        return manifest


class R2BlobStorage:
    """Interacts directly with Cloudflare R2 / S3 Blob Storage for exhibit files and comparison."""

    def __init__(
        self,
        account_id: Optional[str] = None,
        access_key_id: Optional[str] = None,
        secret_access_key: Optional[str] = None,
        bucket_name: Optional[str] = None,
        prefix: str = "",
    ):
        self.account_id = account_id if account_id is not None else os.getenv("R2_ACCOUNT_ID")
        self.access_key_id = access_key_id if access_key_id is not None else os.getenv("R2_ACCESS_KEY_ID")
        self.secret_access_key = (
            secret_access_key if secret_access_key is not None else os.getenv("R2_SECRET_ACCESS_KEY")
        )
        self.bucket_name = (
            bucket_name if bucket_name is not None else os.getenv("R2_BUCKET_NAME", "theranos-exhibits")
        )
        self.prefix = prefix.strip("/")
        self._s3 = None
        self._remote_keys_cache: Optional[Dict[str, Dict[str, Any]]] = None

    def is_configured(self) -> bool:
        return bool(self.account_id and self.access_key_id and self.secret_access_key and self.bucket_name)

    def _get_client(self):
        if self._s3 is not None:
            return self._s3
        if not self.is_configured():
            raise ValueError(
                "Missing Cloudflare R2 credentials. Supply --account-id, --key-id, and --access-key or set R2_* env vars."
            )
        import boto3
        from botocore.config import Config

        endpoint_url = f"https://{self.account_id}.r2.cloudflarestorage.com"
        self._s3 = boto3.client(
            "s3",
            endpoint_url=endpoint_url,
            aws_access_key_id=self.access_key_id,
            aws_secret_access_key=self.secret_access_key,
            config=Config(signature_version="s3v4"),
            region_name="auto",
        )
        return self._s3

    def list_remote_objects(self, force_refresh: bool = False) -> Dict[str, Dict[str, Any]]:
        """
        Lists all exhibit objects in the R2 bucket (prefix filtered).
        Returns a mapping of relative basename/key -> metadata {size, etag, key}.
        """
        if self._remote_keys_cache is not None and not force_refresh:
            return self._remote_keys_cache

        s3 = self._get_client()
        remote_objects: Dict[str, Dict[str, Any]] = {}
        prefix_arg = f"{self.prefix}/" if self.prefix else ""

        paginator = s3.get_paginator("list_objects_v2")
        page_iterator = paginator.paginate(Bucket=self.bucket_name, Prefix=prefix_arg)

        for page in page_iterator:
            for obj in page.get("Contents", []):
                key = obj["Key"]
                filename = Path(key).name
                entry = {
                    "key": key,
                    "filename": filename,
                    "size": obj["Size"],
                    "etag": obj.get("ETag", "").strip('"'),
                    "last_modified": obj.get("LastModified"),
                }
                remote_objects[key] = entry
                remote_objects[filename] = entry

        self._remote_keys_cache = remote_objects
        return remote_objects

    def has_file(self, filename: str) -> bool:
        """Checks if a filename or key already exists in remote blob storage."""
        remote = self.list_remote_objects()
        return filename in remote

    def is_exhibit_uploaded(self, exhibit: Dict[str, Any]) -> bool:
        """Returns True if every file for this exhibit exists in blob storage (by raw or canonical name)."""
        if not self.is_configured():
            return False
        remote = self.list_remote_objects()
        files = exhibit.get("files", [])
        if not files:
            return False
        exh_id = normalize_exhibit_name(exhibit.get("exhibit_id", ""))
        for f in files:
            fname = f["filename"]
            if fname in remote:
                continue
            if fname.lower().endswith(".pdf"):
                canonical = canonical_pdf_filename(exh_id, fname)
                if canonical in remote:
                    continue
            return False
        return True

    def upload_file(
        self,
        file_path: Path | str,
        folder: Optional[str] = None,
        key: Optional[str] = None,
    ) -> str:
        """
        Uploads an exhibit file directly to Cloudflare R2 blob storage.

        Folder options:
          - 'root': placed at top-level
          - 'attachments': spreadsheets, attachments, ancillary files
          - 'assets': photographs, images, icons
          - 'audio': audio files (.wav, .mp3, .m4a)
          - Any custom / new folder (e.g. 'reports', 'transcripts', etc.)
          - None / omitted: auto-determined based on file type and filename
        """
        s3 = self._get_client()
        path = Path(file_path)
        if not path.exists():
            raise FileNotFoundError(f"File not found to upload: {path}")

        ext = path.suffix.lower()
        content_type, disposition = MIME_MAP.get(ext, ("application/octet-stream", "attachment"))

        if key is not None:
            final_key = key.strip("/")
        else:
            target_folder = determine_blob_folder(path, folder)
            clean_prefix = self.prefix
            if target_folder:
                rel_target = f"{target_folder}/{path.name}"
            else:
                rel_target = path.name

            if clean_prefix:
                final_key = f"{clean_prefix}/{rel_target}"
            else:
                final_key = rel_target

        extra_args = {
            "ContentType": content_type,
            "ContentDisposition": disposition,
        }

        s3.upload_file(str(path), self.bucket_name, final_key, ExtraArgs=extra_args)

        if self._remote_keys_cache is not None:
            entry = {"key": final_key, "filename": path.name, "size": path.stat().st_size}
            self._remote_keys_cache[final_key] = entry
            self._remote_keys_cache[path.name] = entry

        return final_key


class CloudflareD1Storage:
    """Interacts directly with Cloudflare D1 SQL database via the Cloudflare REST API."""

    def __init__(
        self,
        account_id: Optional[str] = None,
        database_id: Optional[str] = None,
        api_token: Optional[str] = None,
    ):
        self.account_id = (
            account_id
            if account_id is not None
            else (os.getenv("CLOUDFLARE_ACCOUNT_ID") or os.getenv("R2_ACCOUNT_ID"))
        )
        self.database_id = (
            database_id if database_id is not None else os.getenv("D1_DATABASE_ID", DEFAULT_D1_DATABASE_ID)
        )
        self.api_token = api_token if api_token is not None else os.getenv("CLOUDFLARE_API_TOKEN")

    def is_configured(self) -> bool:
        return bool(self.account_id and self.database_id and self.api_token)

    def query(self, sql: str, params: Optional[List[Any]] = None) -> List[Dict[str, Any]]:
        if not self.is_configured():
            raise ValueError(
                "Missing Cloudflare D1 credentials. Set CLOUDFLARE_API_TOKEN, D1_DATABASE_ID, and CLOUDFLARE_ACCOUNT_ID (or R2_ACCOUNT_ID)."
            )
        url = f"https://api.cloudflare.com/client/v4/accounts/{self.account_id}/d1/database/{self.database_id}/query"
        body = json.dumps({"sql": sql, "params": params or []}).encode("utf-8")
        req = urllib.request.Request(
            url,
            data=body,
            headers={
                "Authorization": f"Bearer {self.api_token}",
                "Content-Type": "application/json",
                "User-Agent": USER_AGENT,
            },
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=60) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
        if not payload.get("success"):
            errors = payload.get("errors") or []
            msg = errors[0].get("message") if errors else "Unknown Cloudflare D1 error"
            raise RuntimeError(f"Cloudflare D1 error: {msg}")
        result_list = payload.get("result") or []
        if not result_list:
            return []
        return result_list[0].get("results") or []


class BatchDownloader:
    """Downloads exhibits in managed batches with resume capability and optional direct blob upload."""

    def __init__(
        self,
        staged_dir: Path = DEFAULT_STAGED_DIR,
        blob_storage: Optional[R2BlobStorage] = None,
        timeout: int = 60,
    ):
        self.staged_dir = staged_dir
        self.blob_storage = blob_storage
        self.timeout = timeout

    def download_file(
        self,
        exhibit_id: str,
        file_info: Dict[str, Any],
        force: bool = False,
        upload_to_blob: bool = False,
        folder: Optional[str] = None,
    ) -> Path:
        filename = file_info["filename"]
        url = file_info["url"]
        expected_size = file_info.get("size", 0)

        target_dir = self.staged_dir / exhibit_id
        target_dir.mkdir(parents=True, exist_ok=True)
        target_file = target_dir / filename

        downloaded = False
        if not force and target_file.exists() and target_file.stat().st_size > 0:
            if expected_size == 0 or target_file.stat().st_size == expected_size:
                downloaded = True

        if not downloaded:
            clean_url = url.replace("&amp;", "%26")
            temp_file = target_file.with_suffix(f"{target_file.suffix}.tmp")
            used_fast_dl = False
            if shutil.which("aria2c") and expected_size > 5 * 1024 * 1024:
                try:
                    # Clean up any leftover aria2 control file before starting
                    ctrl_file = target_dir / f"{temp_file.name}.aria2"
                    if ctrl_file.exists():
                        ctrl_file.unlink()
                    aria_cmd = [
                        "aria2c",
                        "-s", "4",
                        "-x", "4",
                        "-k", "1M",
                        "--connect-timeout=15",
                        "--timeout=30",
                        "--max-tries=3",
                        "--header", f"User-Agent: {USER_AGENT}",
                        "-d", str(target_dir),
                        "-o", temp_file.name,
                        "--allow-overwrite=true",
                        "--auto-file-renaming=false",
                        "--quiet=true",
                        clean_url,
                    ]
                    res = subprocess.run(aria_cmd, timeout=max(self.timeout * 3, 180))
                    if res.returncode == 0 and temp_file.exists() and temp_file.stat().st_size > 0:
                        temp_file.replace(target_file)
                        used_fast_dl = True
                except Exception:
                    used_fast_dl = False

            if not used_fast_dl and not target_file.exists():
                req = urllib.request.Request(clean_url, headers={"User-Agent": USER_AGENT})
                try:
                    with urllib.request.urlopen(req, timeout=self.timeout) as resp, open(temp_file, "wb") as out:
                        chunk_size = 64 * 1024
                        while True:
                            chunk = resp.read(chunk_size)
                            if not chunk:
                                break
                            out.write(chunk)
                    temp_file.replace(target_file)
                except Exception as e:
                    if temp_file.exists():
                        temp_file.unlink()
                    raise RuntimeError(f"Failed to download {url}: {e}") from e

        if upload_to_blob and self.blob_storage and self.blob_storage.is_configured():
            try:
                if target_file.suffix.lower() == ".pdf" and not determine_blob_folder(target_file, folder):
                    canonical_key = canonical_pdf_filename(exhibit_id, target_file.name)
                    uploaded_key = self.blob_storage.upload_file(target_file, key=canonical_key)
                else:
                    uploaded_key = self.blob_storage.upload_file(target_file, folder=folder)
                print(f"    -> Uploaded to R2: {uploaded_key}")
            except Exception as e:
                print(f"    -> Warning: R2 upload failed for {target_file.name}: {e}", file=sys.stderr)

        return target_file

    def download_exhibit(
        self,
        exhibit: Dict[str, Any],
        force: bool = False,
        upload_to_blob: bool = False,
        folder: Optional[str] = None,
    ) -> List[Path]:
        exhibit_id = exhibit["exhibit_id"]
        results: List[Path] = []
        for f in exhibit.get("files", []):
            try:
                p = self.download_file(
                    exhibit_id,
                    f,
                    force=force,
                    upload_to_blob=upload_to_blob,
                    folder=folder,
                )
                results.append(p)
            except Exception as e:
                print(f"Error downloading {f['filename']} in {exhibit_id}: {e}", file=sys.stderr)
        return results


class ExhibitIngestor:
    """
    Parses downloaded files using EvidencePipeline and stores deduplicated timeline cards
    directly in Cloudflare D1 (`cards` + `card_actors`, `card_tags`, `meta`), or an optional
    local SQLite `db_path` for offline tests.
    """

    def __init__(
        self,
        db_path: Optional[Path] = None,
        timeline_path: Optional[Path] = None,
        d1_storage: Optional[CloudflareD1Storage] = None,
        enable_ocr: bool = True,
        pipeline: Optional[Any] = None,
    ):
        from theranos_parser.pipeline import EvidencePipeline

        resolved_path = timeline_path if timeline_path is not None else db_path
        self.db_path = Path(resolved_path) if resolved_path is not None else None
        self.timeline_path = self.db_path
        self.d1 = d1_storage or CloudflareD1Storage()
        self.enable_ocr = enable_ocr
        self.pipeline = pipeline or EvidencePipeline()

    def _ensure_local_schema(self) -> None:
        if self.db_path is None:
            return
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        with sqlite3.connect(self.db_path) as conn:
            conn.executescript(
                """
                DROP TABLE IF EXISTS raw_evidence;
                DROP TABLE IF EXISTS cards_fts;
                CREATE TABLE IF NOT EXISTS cards (
                  seq INTEGER PRIMARY KEY AUTOINCREMENT,
                  id TEXT NOT NULL UNIQUE,
                  exhibit TEXT NOT NULL DEFAULT '',
                  year_month TEXT NOT NULL DEFAULT '',
                  start_time_utc TEXT NOT NULL,
                  end_time_utc TEXT NOT NULL,
                  track TEXT NOT NULL,
                  channel TEXT NOT NULL,
                  exhibit_type TEXT NOT NULL DEFAULT 'document',
                  message_count INTEGER NOT NULL,
                  hash TEXT NOT NULL,
                  card_json TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_cards_time ON cards (start_time_utc, id, track, channel, exhibit_type, message_count, exhibit);
                CREATE INDEX IF NOT EXISTS idx_cards_exhibit ON cards (exhibit);
                CREATE TABLE IF NOT EXISTS featured_cards (
                  card_id TEXT PRIMARY KEY,
                  rank INTEGER NOT NULL,
                  score INTEGER NOT NULL,
                  reasons TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS card_details (
                  card_id TEXT PRIMARY KEY,
                  detail_json TEXT NOT NULL
                ) WITHOUT ROWID;
                CREATE TABLE IF NOT EXISTS card_search (
                  card_id TEXT PRIMARY KEY,
                  search_text TEXT NOT NULL
                ) WITHOUT ROWID;
                CREATE TABLE IF NOT EXISTS actors (
                  actor_key TEXT PRIMARY KEY,
                  name TEXT NOT NULL,
                  short_name TEXT NOT NULL,
                  initials TEXT NOT NULL,
                  role TEXT NOT NULL,
                  organization TEXT NOT NULL,
                  photo TEXT,
                  importance INTEGER NOT NULL DEFAULT 99,
                  gradient TEXT NOT NULL,
                  ring_color TEXT NOT NULL DEFAULT 'ring-slate-900',
                  accent_color TEXT NOT NULL DEFAULT '#0f172a',
                  is_featured INTEGER NOT NULL DEFAULT 0,
                  total_count INTEGER NOT NULL DEFAULT 0,
                  sent_count INTEGER NOT NULL DEFAULT 0,
                  received_count INTEGER NOT NULL DEFAULT 0,
                  public_representation_count INTEGER NOT NULL DEFAULT 0,
                  regulatory_count INTEGER NOT NULL DEFAULT 0,
                  private_reality_count INTEGER NOT NULL DEFAULT 0
                ) WITHOUT ROWID;
                CREATE TABLE IF NOT EXISTS actor_aliases (
                  alias_key TEXT PRIMARY KEY,
                  actor_key TEXT NOT NULL,
                  canonical_name TEXT NOT NULL
                ) WITHOUT ROWID;
                CREATE TABLE IF NOT EXISTS eras (
                  year INTEGER PRIMARY KEY,
                  name TEXT NOT NULL,
                  milestone TEXT NOT NULL,
                  color TEXT NOT NULL,
                  dot_color TEXT NOT NULL,
                  badge_bg TEXT NOT NULL,
                  badge_border TEXT NOT NULL,
                  badge_text TEXT NOT NULL,
                  summary TEXT NOT NULL,
                  record_count INTEGER NOT NULL DEFAULT 0
                );
                CREATE TABLE IF NOT EXISTS tags (
                  tag TEXT PRIMARY KEY,
                  label TEXT NOT NULL,
                  is_hidden INTEGER NOT NULL DEFAULT 0,
                  card_count INTEGER NOT NULL DEFAULT 0,
                  record_count INTEGER NOT NULL DEFAULT 0
                ) WITHOUT ROWID;
                CREATE TABLE IF NOT EXISTS tracks (
                  id TEXT PRIMARY KEY,
                  label TEXT NOT NULL,
                  short_label TEXT NOT NULL,
                  badge_class TEXT NOT NULL,
                  card_badge_class TEXT NOT NULL,
                  hover_border_class TEXT NOT NULL,
                  bar_color TEXT NOT NULL,
                  sort_order INTEGER NOT NULL DEFAULT 0,
                  card_count INTEGER NOT NULL DEFAULT 0,
                  record_count INTEGER NOT NULL DEFAULT 0,
                  exhibit_count INTEGER NOT NULL DEFAULT 0
                ) WITHOUT ROWID;
                CREATE TABLE IF NOT EXISTS exhibit_types (
                  id TEXT PRIMARY KEY,
                  label TEXT NOT NULL,
                  description TEXT NOT NULL,
                  sort_order INTEGER NOT NULL DEFAULT 0,
                  card_count INTEGER NOT NULL DEFAULT 0,
                  record_count INTEGER NOT NULL DEFAULT 0
                ) WITHOUT ROWID;
                CREATE TABLE IF NOT EXISTS month_density (
                  year_month TEXT PRIMARY KEY,
                  total_count INTEGER NOT NULL DEFAULT 0,
                  private_reality_count INTEGER NOT NULL DEFAULT 0,
                  public_representation_count INTEGER NOT NULL DEFAULT 0,
                  regulatory_count INTEGER NOT NULL DEFAULT 0
                ) WITHOUT ROWID;
                CREATE TABLE IF NOT EXISTS exhibits (
                  exhibit TEXT PRIMARY KEY,
                  filename TEXT,
                  pdf_filename TEXT,
                  audio_filename TEXT,
                  bates TEXT,
                  card_count INTEGER NOT NULL DEFAULT 0,
                  record_count INTEGER NOT NULL DEFAULT 0
                ) WITHOUT ROWID;
                """
            )

    @staticmethod
    def _item_signature(item: Dict[str, Any]) -> str:
        prov = item.get("provenance") or {}
        key = (
            item.get("timestamp_utc") or "",
            item.get("quote") or "",
            prov.get("exhibit") or "",
            str(prov.get("page") or ""),
            item.get("title") or "",
        )
        return hashlib.sha256(":".join(key).encode("utf-8")).hexdigest()

    @classmethod
    def _item_to_card_dict(cls, rec: Dict[str, Any]) -> Dict[str, Any]:
        prov = dict(rec.get("provenance") or {})
        raw_exh = prov.get("exhibit") or ""
        exhibit = normalize_exhibit_name(str(raw_exh)) if raw_exh else ""
        if exhibit:
            prov["exhibit"] = exhibit
        page = prov.get("page") or 1
        ts = rec.get("timestamp_utc") or "9999-99-99"
        actors = rec.get("actors") or {}
        from_actor = actors.get("from") or "Unknown"
        to_actors = list(actors.get("to") or [])
        participants = list(dict.fromkeys([from_actor, *to_actors]))
        sig = cls._item_signature(rec)[:10]
        card_id = f"doc_{ts}_{exhibit}_p{page}_{sig}"

        card = {
            "id": card_id,
            "track": rec.get("track") or "private_reality",
            "channel": rec.get("channel") or "document",
            "is_session": False,
            "start_time_utc": ts,
            "end_time_utc": ts,
            "display_time": rec.get("display_time") or ts,
            "title": rec.get("title") or "",
            "anchor_quote": rec.get("quote"),
            "anchor_actor": from_actor,
            "to_actors": to_actors,
            "participants": participants,
            "message_count": 1,
            "provenance": prov,
            "tags": list(rec.get("tags") or []),
            "raw_item": rec,
        }
        return card

    @staticmethod
    def _card_to_raw_items(card: Dict[str, Any]) -> List[Dict[str, Any]]:
        if "raw_item" in card and isinstance(card["raw_item"], dict):
            return [card["raw_item"]]
        if card.get("is_session") and isinstance(card.get("messages"), list) and card["messages"]:
            out = []
            for m in card["messages"]:
                out.append(
                    {
                        "timestamp_utc": m.get("timestamp_utc") or card.get("start_time_utc"),
                        "display_time": m.get("display_time") or card.get("display_time"),
                        "channel": card.get("channel") or "imessage",
                        "track": card.get("track") or "private_reality",
                        "actors": {"from": m.get("from") or card.get("anchor_actor"), "to": m.get("to") or []},
                        "title": card.get("title") or "",
                        "quote": m.get("text"),
                        "provenance": {
                            "exhibit": m.get("exhibit") or (card.get("provenance") or {}).get("exhibit"),
                            "page": m.get("page") or (card.get("provenance") or {}).get("page") or 1,
                        },
                        "tags": card.get("tags") or [],
                    }
                )
            return out
        prov = card.get("provenance") or {}
        item: Dict[str, Any] = {
            "timestamp_utc": card.get("start_time_utc"),
            "display_time": card.get("display_time"),
            "channel": card.get("channel"),
            "track": card.get("track"),
            "actors": {
                "from": card.get("anchor_actor"),
                "to": card.get("to_actors") or [],
            },
            "title": card.get("title"),
            "quote": card.get("anchor_quote"),
            "provenance": prov,
            "tags": card.get("tags") or [],
        }
        return [item]

    def insert_raw_items(self, items: List[Dict[str, Any]]) -> int:
        if not items:
            return 0

        if self.db_path is not None:
            self._ensure_local_schema()
            added_count = 0
            with sqlite3.connect(self.db_path) as conn:
                for rec in items:
                    sig = self._item_signature(rec)
                    card = self._item_to_card_dict(rec)
                    exhibit = card["provenance"].get("exhibit") or ""
                    ts = card["start_time_utc"]
                    search_text = f"{card["title"]} {card.get("anchor_quote") or ""} {exhibit}".lower()
                    card_json = json.dumps(card, ensure_ascii=False)
                    cur = conn.execute(
                        "INSERT OR IGNORE INTO cards (id, exhibit, year_month, start_time_utc, end_time_utc, track, channel, exhibit_type, message_count, hash, card_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                        (
                            sig,
                            exhibit,
                            ts[:7],
                            ts,
                            ts,
                            card["track"],
                            card["channel"],
                            "document",
                            1,
                            sig,
                            card_json,
                        ),
                    )
                    if cur.rowcount > 0:
                        conn.execute(
                            "INSERT OR REPLACE INTO card_search (card_id, search_text) VALUES (?, ?)",
                            (sig, search_text),
                        )
                        added_count += cur.rowcount
                conn.commit()
            return added_count

        with tempfile.NamedTemporaryFile(mode="w", suffix=".json", delete=False, encoding="utf-8") as tmp:
            json.dump(items, tmp, ensure_ascii=False)
            tmp_path = Path(tmp.name)
        try:
            self.compile_cards(remote=True, import_json=tmp_path)
            return len(items)
        finally:
            if tmp_path.exists():
                tmp_path.unlink()

    def load_raw_items(self) -> List[Dict[str, Any]]:
        if self.db_path is not None:
            if not self.db_path.exists():
                return []
            self._ensure_local_schema()
            with sqlite3.connect(self.db_path) as conn:
                rows = conn.execute(
                    "SELECT card_json FROM cards ORDER BY start_time_utc, id, seq"
                ).fetchall()
                items: List[Dict[str, Any]] = []
                for (c_json,) in rows:
                    items.extend(self._card_to_raw_items(json.loads(c_json)))
                return items

        rows = self.d1.query("SELECT card_json FROM cards ORDER BY start_time_utc, id, seq")
        items = []
        for r in rows:
            if r.get("card_json"):
                items.extend(self._card_to_raw_items(json.loads(r["card_json"])))
        return items

    def _load_timeline(self) -> List[Dict[str, Any]]:
        return self.load_raw_items()

    def _save_timeline(self, items: List[Dict[str, Any]]) -> None:
        self.insert_raw_items(items)

    def get_timeline_stats(self) -> Tuple[int, Set[str], int]:
        if self.db_path is not None:
            if not self.db_path.exists():
                return 0, set(), 0
            self._ensure_local_schema()
            with sqlite3.connect(self.db_path) as conn:
                row = conn.execute(
                    "SELECT COALESCE(SUM(message_count), 0), COUNT(*) FROM cards"
                ).fetchone()
                raw_count, cards_count = int(row[0]), int(row[1])
                exh_rows = conn.execute(
                    "SELECT DISTINCT exhibit FROM cards WHERE exhibit IS NOT NULL AND exhibit != ''"
                ).fetchall()
                exhibit_ids = {normalize_exhibit_name(r[0]) for r in exh_rows if r[0]}
                return raw_count, exhibit_ids, cards_count

        counts = self.d1.query(
            "SELECT COALESCE(SUM(message_count), 0) AS raw_count, COUNT(*) AS card_count FROM cards"
        )
        raw_count = int(counts[0].get("raw_count", 0)) if counts else 0
        cards_count = int(counts[0].get("card_count", 0)) if counts else 0
        exh_rows = self.d1.query(
            "SELECT DISTINCT exhibit FROM cards WHERE exhibit IS NOT NULL AND exhibit != ''"
        )
        exhibit_ids = {
            normalize_exhibit_name(str(r["exhibit"])) for r in exh_rows if r.get("exhibit")
        }
        return raw_count, exhibit_ids, cards_count

    def import_json_file(self, json_path: Path) -> int:
        with open(json_path, "r", encoding="utf-8") as f:
            items = json.load(f)
        if not isinstance(items, list):
            raise ValueError(f"Expected JSON array in {json_path}")
        return self.insert_raw_items(items)

    def export_json_file(self, json_path: Path) -> int:
        items = self.load_raw_items()
        json_path.parent.mkdir(parents=True, exist_ok=True)
        with open(json_path, "w", encoding="utf-8") as f:
            json.dump(items, f, indent=2, ensure_ascii=False)
        return len(items)

    def compile_cards(
        self,
        remote: bool = True,
        import_json: Optional[Path] = None,
        replace_exhibits: Optional[List[str]] = None,
    ) -> bool:
        ui_dir = Path(__file__).resolve().parent.parent / "ui"
        script_path = ui_dir / "scripts" / "db-sync.ts"
        if not script_path.exists():
            print(f"Warning: {script_path} not found, skipping card compilation.", file=sys.stderr)
            return False

        cmd = ["bun", "scripts/db-sync.ts", "--remote" if remote else "--local"]
        if import_json and import_json.exists():
            cmd.extend(["--import-json", str(import_json.resolve())])
        if replace_exhibits:
            cmd.extend(["--replace-exhibits", ",".join(replace_exhibits)])

        res = subprocess.run(cmd, cwd=str(ui_dir))
        return res.returncode == 0

    def extract_exhibit_items(self, exhibit_id: str, files: List[Path]) -> List[Dict[str, Any]]:
        extracted_items = []
        norm_exh = normalize_exhibit_name(exhibit_id)
        for p in files:
            ext = p.suffix.lower()
            try:
                if ext == ".pdf":
                    canonical_fname = canonical_pdf_filename(exhibit_id, p.name)
                    items = self.pipeline.parse_pdf(p, fallback_exhibit=exhibit_id)
                    for it in items:
                        it.provenance.filename = canonical_fname
                    extracted_items.extend(items)
                elif ext in [".xls", ".xlsx", ".xlsm"]:
                    items = self.pipeline.parse_spreadsheet(p, fallback_exhibit=exhibit_id)
                    extracted_items.extend(items)
            except Exception as e:
                print(f"Error parsing {p.name} for {exhibit_id}: {e}", file=sys.stderr)

        return [json.loads(item.model_dump_json(by_alias=True, exclude_none=False)) for item in extracted_items]

    def ingest_exhibit_files(
        self,
        exhibit_id: str,
        files: List[Path],
        replace_existing: bool = False,
    ) -> int:
        new_records = self.extract_exhibit_items(exhibit_id, files)
        if not new_records:
            return 0
        if self.db_path is not None:
            if replace_existing and self.db_path.exists():
                self._ensure_local_schema()
                norm_id = normalize_exhibit_name(exhibit_id)
                with sqlite3.connect(self.db_path) as conn:
                    conn.execute("DELETE FROM cards WHERE exhibit = ?", (norm_id,))
                    conn.commit()
            return self.insert_raw_items(new_records)

        with tempfile.NamedTemporaryFile(mode="w", suffix=".json", delete=False, encoding="utf-8") as tmp:
            json.dump(new_records, tmp, ensure_ascii=False)
            tmp_path = Path(tmp.name)
        try:
            self.compile_cards(
                remote=True,
                import_json=tmp_path,
                replace_exhibits=[exhibit_id] if replace_existing else None,
            )
            return len(new_records)
        finally:
            if tmp_path.exists():
                tmp_path.unlink()


# ---------------------------------------------------------------------------
# CLI Command Handlers
# ---------------------------------------------------------------------------

def handle_index(args: argparse.Namespace) -> None:
    manifest_path = Path(args.manifest)
    manifest_path.parent.mkdir(parents=True, exist_ok=True)

    crawler = CandCrawler(root_url=args.url)
    manifest = crawler.build_manifest(max_workers=args.workers)

    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)

    print(f"\nManifest successfully created at: {manifest_path}")
    print(f"Total exhibits indexed: {manifest['total_exhibits']}")
    print(f"Total files mapped: {manifest['total_files']}")


def load_manifest_or_exit(manifest_path: Path) -> Dict[str, Any]:
    if not manifest_path.exists():
        print(
            f"Error: Manifest file {manifest_path} not found. Run 'cand-sync index' first.",
            file=sys.stderr,
        )
        sys.exit(1)
    with open(manifest_path, "r", encoding="utf-8") as f:
        return json.load(f)


def get_blob_storage_from_args(args: argparse.Namespace) -> R2BlobStorage:
    return R2BlobStorage(
        account_id=getattr(args, "account_id", None),
        access_key_id=getattr(args, "key_id", None),
        secret_access_key=getattr(args, "access_key", None),
        bucket_name=getattr(args, "bucket", None),
        prefix=getattr(args, "prefix", ""),
    )


def get_d1_storage_from_args(args: argparse.Namespace) -> CloudflareD1Storage:
    return CloudflareD1Storage(
        account_id=getattr(args, "account_id", None),
        database_id=getattr(args, "d1_id", None),
        api_token=getattr(args, "api_token", None),
    )


def filter_exhibits(
    all_exhibits: Dict[str, Any],
    batch_size: int,
    batch_num: Optional[int] = None,
    range_str: Optional[str] = None,
    exhibits_filter: Optional[List[str]] = None,
    search_query: Optional[str] = None,
    file_type: Optional[str] = None,
    only_unuploaded: bool = False,
    blob_storage: Optional[R2BlobStorage] = None,
) -> List[Dict[str, Any]]:
    """Selects a batch of exhibits based on criteria."""
    items = list(all_exhibits.values())

    if exhibits_filter:
        norm_filter = {normalize_exhibit_name(e).lower() for e in exhibits_filter}
        items = [e for e in items if normalize_exhibit_name(e["exhibit_id"]).lower() in norm_filter]

    if search_query:
        terms = [t.lower() for t in search_query.split()]
        matched = []
        for e in items:
            searchable_text = (e["exhibit_id"] + " " + " ".join(f["filename"] for f in e.get("files", []))).lower()
            if all(t in searchable_text for t in terms):
                matched.append(e)
        items = matched

    if file_type:
        ft_clean = file_type.lower().lstrip(".")
        items = [
            e
            for e in items
            if any(
                f.get("file_type", "").lower() == ft_clean or f["filename"].lower().endswith(f".{ft_clean}")
                for f in e.get("files", [])
            )
        ]

    if only_unuploaded and blob_storage and blob_storage.is_configured():
        items = [e for e in items if not blob_storage.is_exhibit_uploaded(e)]

    if range_str:
        parts = range_str.split("-")
        start = int(parts[0])
        end = int(parts[1]) if len(parts) > 1 else start + batch_size
        return items[start:end]

    if batch_num is not None:
        start = (batch_num - 1) * batch_size
        end = start + batch_size
        return items[start:end]

    return items[:batch_size]


def handle_find(args: argparse.Namespace) -> None:
    manifest = load_manifest_or_exit(Path(args.manifest))
    blob = get_blob_storage_from_args(args)
    matched = filter_exhibits(
        manifest.get("exhibits", {}),
        batch_size=args.limit,
        search_query=args.query,
        file_type=args.type,
        only_unuploaded=args.only_unuploaded,
        blob_storage=blob,
    )
    print("=" * 70)
    print(f" CAND Exhibit Search: '{args.query or '*'}' ({len(matched)} matches, limit {args.limit})")
    print("=" * 70)
    for idx, e in enumerate(matched, 1):
        files_desc = ", ".join(f"{f['filename']} ({f['size']:,} B)" for f in e.get("files", []))
        print(f"[{idx:2d}] {e['exhibit_id']}: {files_desc}")
    print("=" * 70)


def handle_status(args: argparse.Namespace) -> None:
    manifest_path = Path(args.manifest)
    manifest = load_manifest_or_exit(manifest_path)
    all_exhibits = manifest.get("exhibits", {})
    total_manifest = len(all_exhibits)

    blob = get_blob_storage_from_args(args)
    d1 = get_d1_storage_from_args(args)
    db_arg = getattr(args, "db", None)
    db_path = Path(db_arg) if db_arg else None

    existing_timeline_count = 0
    compiled_cards_count = 0
    timeline_exhibit_ids: Set[str] = set()
    d1_connected = False

    if db_path is not None or d1.is_configured():
        try:
            ingestor = ExhibitIngestor(db_path=db_path, d1_storage=d1, enable_ocr=False)
            existing_timeline_count, timeline_exhibit_ids, compiled_cards_count = ingestor.get_timeline_stats()
            d1_connected = True
        except Exception as e:
            print(f"Warning: Could not query D1 database: {e}", file=sys.stderr)

    print("=" * 60)
    print(" CAND Trial Exhibits Synchronization Status")
    print("=" * 60)
    print(f"Total Exhibits in Manifest:   {total_manifest}")
    print(f"Total Files in Manifest:      {manifest.get('total_files', 0)}")
    if d1_connected:
        print(f"Cloudflare D1 Database:       {DEFAULT_D1_DATABASE_NAME} ({d1.database_id}) [Connected]")
    else:
        print("Cloudflare D1 Database:       Not configured (Set CLOUDFLARE_API_TOKEN)")
    print(f"Exhibits in Active Timeline:  {len(timeline_exhibit_ids)}")
    print(f"Total Timeline Record Items:  {existing_timeline_count}")
    print(f"Compiled Timeline Cards:      {compiled_cards_count}")

    if blob.is_configured():
        try:
            remote_objs = blob.list_remote_objects()
            unique_keys = {v["key"] for v in remote_objs.values()}
            uploaded_count = sum(1 for e in all_exhibits.values() if blob.is_exhibit_uploaded(e))
            print(f"Blob Storage Bucket:          {blob.bucket_name} (Connected)")
            print(f"Total Objects in Bucket:      {len(unique_keys)}")
            print(f"Exhibits in Remote Storage:   {uploaded_count}/{total_manifest}")

            unuploaded = [e for e in all_exhibits.values() if not blob.is_exhibit_uploaded(e)]
            print(f"\nRemaining Unuploaded Exhibits:{len(unuploaded)}")
            if unuploaded:
                next_batch = [e["exhibit_id"] for e in unuploaded[:10]]
                print(f"Next 10 in queue:             {', '.join(next_batch)}")
        except Exception as e:
            print(f"Blob Storage Connection:     Error ({e})")
    else:
        print("Blob Storage:                 Not configured (Set R2_* env vars to query bucket directly)")

    print("=" * 60)


def handle_download(args: argparse.Namespace) -> None:
    manifest = load_manifest_or_exit(Path(args.manifest))
    blob = get_blob_storage_from_args(args)
    downloader = BatchDownloader(staged_dir=Path(args.dest), blob_storage=blob)

    batch = filter_exhibits(
        manifest.get("exhibits", {}),
        batch_size=args.batch_size,
        batch_num=args.batch,
        range_str=args.range,
        exhibits_filter=args.exhibits,
        search_query=getattr(args, "search", None),
        file_type=getattr(args, "type", None),
        only_unuploaded=args.only_unuploaded,
        blob_storage=blob,
    )

    if not batch:
        print("No exhibits matched the download criteria.")
        return

    upload_to_blob = getattr(args, "upload", False)
    folder_override = getattr(args, "folder", None)
    print(f"Starting download for {len(batch)} exhibits into '{args.dest}' (upload to blob: {upload_to_blob})...")
    total_files = sum(len(e["files"]) for e in batch)
    downloaded_files = 0

    for idx, ex in enumerate(batch, 1):
        ex_id = ex["exhibit_id"]
        print(f"[{idx}/{len(batch)}] Downloading {ex_id} ({len(ex['files'])} files)...")
        paths = downloader.download_exhibit(
            ex,
            force=args.force,
            upload_to_blob=upload_to_blob,
            folder=folder_override,
        )
        downloaded_files += len(paths)

    print(f"\nDownload batch complete: {downloaded_files}/{total_files} files staged successfully.")


def handle_upload(args: argparse.Namespace) -> None:
    blob = get_blob_storage_from_args(args)

    if not blob.is_configured():
        print(
            "Cloudflare R2 credentials not configured. Skipping upload.\n"
            "Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, and R2_BUCKET_NAME "
            "or pass them via CLI args.",
            file=sys.stderr,
        )
        sys.exit(1)

    folder_override = getattr(args, "folder", None)
    direct_files = getattr(args, "files", None)

    if direct_files:
        print(f"Uploading {len(direct_files)} explicit file(s) to Cloudflare R2 bucket '{blob.bucket_name}'...")
        uploaded_count = 0
        for file_arg in direct_files:
            file_path = Path(file_arg)
            if not file_path.exists():
                print(f"  Warning: File not found: {file_path}", file=sys.stderr)
                continue
            try:
                key = blob.upload_file(file_path, folder=folder_override)
                print(f"  Uploaded {file_path} -> {key}")
                uploaded_count += 1
            except Exception as e:
                print(f"  Failed {file_path}: {e}", file=sys.stderr)
        print(f"\nUpload complete: {uploaded_count}/{len(direct_files)} files uploaded.")
        return

    manifest = load_manifest_or_exit(Path(args.manifest))
    batch = filter_exhibits(
        manifest.get("exhibits", {}),
        batch_size=args.batch_size,
        batch_num=args.batch,
        range_str=args.range,
        exhibits_filter=args.exhibits,
        search_query=getattr(args, "search", None),
        file_type=getattr(args, "type", None),
        only_unuploaded=False,
        blob_storage=blob,
    )

    staged_dir = Path(args.dest)
    print(f"Uploading files for {len(batch)} exhibits to Cloudflare R2 bucket '{blob.bucket_name}'...")
    uploaded_count = 0

    for ex in batch:
        ex_id = ex["exhibit_id"]
        for f in ex.get("files", []):
            filename = f["filename"]
            local_path = staged_dir / ex_id / filename
            if not local_path.exists():
                continue
            try:
                key = blob.upload_file(local_path, folder=folder_override)
                print(f"  Uploaded {ex_id}/{filename} -> {key}")
                uploaded_count += 1
            except Exception as e:
                print(f"  Failed {ex_id}/{filename}: {e}", file=sys.stderr)

    print(f"\nUpload batch complete: {uploaded_count} files uploaded.")


def handle_upload_file(args: argparse.Namespace) -> None:
    """Direct upload command for a single exhibit file to a specified or auto-detected R2 folder."""
    blob = get_blob_storage_from_args(args)
    if not blob.is_configured():
        print(
            "Cloudflare R2 credentials not configured. Skipping upload.\n"
            "Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, and R2_BUCKET_NAME.",
            file=sys.stderr,
        )
        sys.exit(1)

    file_path = Path(args.file)
    if not file_path.exists():
        print(f"Error: File not found: {file_path}", file=sys.stderr)
        sys.exit(1)

    key = blob.upload_file(file_path, folder=args.folder, key=args.key)
    print(f"Successfully uploaded {file_path} -> {key} (Bucket: {blob.bucket_name})")


def handle_ingest(args: argparse.Namespace) -> None:
    db_arg = getattr(args, "db", None)
    db_path = Path(db_arg) if db_arg else None
    d1 = get_d1_storage_from_args(args)
    blob = get_blob_storage_from_args(args)

    ingestor = ExhibitIngestor(
        db_path=db_path,
        d1_storage=d1,
        enable_ocr=not args.no_ocr,
    )

    manifest = load_manifest_or_exit(Path(args.manifest))
    batch = filter_exhibits(
        manifest.get("exhibits", {}),
        batch_size=args.batch_size,
        batch_num=args.batch,
        range_str=args.range,
        exhibits_filter=args.exhibits,
        search_query=getattr(args, "search", None),
        file_type=getattr(args, "type", None),
        only_unuploaded=args.only_unuploaded,
        blob_storage=blob,
    )

    staged_dir = Path(args.dest)
    downloader = BatchDownloader(staged_dir=staged_dir, blob_storage=blob)
    should_upload_blob = db_path is None and blob.is_configured()
    target_desc = str(db_path) if db_path else f"Cloudflare D1 ({d1.database_id})"
    print(f"Ingesting {len(batch)} exhibits into timeline cards ({target_desc})...")
    batch_records: List[Dict[str, Any]] = []
    replaced_exhibits: List[str] = []

    for idx, ex in enumerate(batch, 1):
        ex_id = ex["exhibit_id"]
        files = [staged_dir / ex_id / f["filename"] for f in ex.get("files", [])]
        existing_files = [p for p in files if p.exists()]
        if len(existing_files) < len(files) or (should_upload_blob and not blob.is_exhibit_uploaded(ex)):
            print(f"[{idx}/{len(batch)}] Downloading & uploading {ex_id} ({len(ex.get('files', []))} files)...")
            downloader.download_exhibit(
                ex,
                force=False,
                upload_to_blob=should_upload_blob,
            )
            existing_files = [p for p in files if p.exists()]
        if not existing_files:
            print(f"[{idx}/{len(batch)}] {ex_id}: No staged files found. Run 'cand-sync download' first.")
            continue

        records = ingestor.extract_exhibit_items(ex_id, existing_files)
        active_model = ingestor.pipeline.extractor.get_usage_summary().get("active_slot", "ai")
        print(f"[{idx}/{len(batch)}] {ex_id} ({active_model}): Extracted", flush=True); # {len(records)} evidence records.")
        if records:
            batch_records.extend(records)
            if getattr(args, "replace_existing", False):
                replaced_exhibits.append(ex_id)

    if db_path is not None:
        total_added = ingestor.insert_raw_items(batch_records)
        print(f"\nIngest batch complete: Added {total_added} records to {target_desc}.")
    elif batch_records:
        with tempfile.NamedTemporaryFile(mode="w", suffix=".json", delete=False, encoding="utf-8") as tmp:
            json.dump(batch_records, tmp, ensure_ascii=False)
            tmp_path = Path(tmp.name)
        try:
            print(f"\nSyncing {len(batch_records)} extracted records into Cloudflare D1 cards...")
            ingestor.compile_cards(
                remote=not getattr(args, "local_d1", False),
                import_json=tmp_path,
                replace_exhibits=replaced_exhibits if replaced_exhibits else None,
            )
        finally:
            if tmp_path.exists():
                tmp_path.unlink()
    else:
        print("\nNo records extracted in batch.")


def handle_compile(args: argparse.Namespace) -> None:
    db_arg = getattr(args, "db", None)
    db_path = Path(db_arg) if db_arg else None
    d1 = get_d1_storage_from_args(args)
    ingestor = ExhibitIngestor(db_path=db_path, d1_storage=d1, enable_ocr=False)
    import_json = Path(args.import_json) if getattr(args, "import_json", None) else None
    ok = ingestor.compile_cards(
        remote=not getattr(args, "local_d1", False),
        import_json=import_json,
    )
    if not ok:
        sys.exit(1)


def handle_export_json(args: argparse.Namespace) -> None:
    db_arg = getattr(args, "db", None)
    db_path = Path(db_arg) if db_arg else None
    d1 = get_d1_storage_from_args(args)
    ingestor = ExhibitIngestor(db_path=db_path, d1_storage=d1, enable_ocr=False)
    out_path = Path(args.file)
    count = ingestor.export_json_file(out_path)
    print(f"Exported {count} raw evidence item(s) -> {out_path}")


def handle_import_json(args: argparse.Namespace) -> None:
    in_path = Path(args.file)
    if not in_path.exists():
        print(f"Error: JSON file not found: {in_path}", file=sys.stderr)
        sys.exit(1)
    db_arg = getattr(args, "db", None)
    db_path = Path(db_arg) if db_arg else None
    d1 = get_d1_storage_from_args(args)
    ingestor = ExhibitIngestor(db_path=db_path, d1_storage=d1, enable_ocr=False)
    ok = ingestor.compile_cards(
        remote=not getattr(args, "local_d1", False),
        import_json=in_path,
    )
    if not ok:
        sys.exit(1)


def handle_run(args: argparse.Namespace) -> None:
    """End-to-end execution: download -> (upload to R2 if configured) -> ingest & compile to D1."""
    manifest_path = Path(args.manifest)
    if not manifest_path.exists():
        print("Manifest not found. Indexing court directory first...")
        handle_index(args)

    print("\n--- Step 1: Downloading Batch ---")
    handle_download(args)

    blob = get_blob_storage_from_args(args)
    if blob.is_configured():
        print("\n--- Step 2: Uploading Batch to R2 ---")
        try:
            handle_upload(args)
        except Exception as e:
            print(f"Upload error: {e}. Continuing with ingest...", file=sys.stderr)
    else:
        print("\n--- Step 2: Skipping R2 Upload (credentials not set) ---")

    print("\n--- Step 3: Ingesting Batch into Cloudflare D1 Timeline ---")
    handle_ingest(args)

    print("\nBatch sync completed successfully!")


def main() -> None:
    parser = argparse.ArgumentParser(
        prog="cand-sync",
        description="Theranos California Northern District (CAND) trial exhibits synchronization pipeline.",
    )
    parser.add_argument("--manifest", default=str(DEFAULT_MANIFEST_PATH), help="Path to cand_manifest.json")
    parser.add_argument("--dest", default=str(DEFAULT_STAGED_DIR), help="Staging folder for exhibits")
    parser.add_argument("--db", default=None, help="Optional local SQLite database path override (for offline tests)")

    # Cloudflare R2 & D1 credentials
    parser.add_argument(
        "--account-id",
        default=os.getenv("CLOUDFLARE_ACCOUNT_ID") or os.getenv("R2_ACCOUNT_ID"),
        help="Cloudflare Account ID",
    )
    parser.add_argument("--key-id", default=os.getenv("R2_ACCESS_KEY_ID"), help="Cloudflare R2 Access Key ID")
    parser.add_argument("--access-key", default=os.getenv("R2_SECRET_ACCESS_KEY"), help="Cloudflare R2 Secret Access Key")
    parser.add_argument("--bucket", default=os.getenv("R2_BUCKET_NAME", "theranos-exhibits"), help="Cloudflare R2 Bucket name")
    parser.add_argument("--prefix", default=os.getenv("R2_PREFIX", ""), help="Bucket prefix")
    parser.add_argument("--d1-id", default=os.getenv("D1_DATABASE_ID", DEFAULT_D1_DATABASE_ID), help="Cloudflare D1 Database ID")
    parser.add_argument("--api-token", default=os.getenv("CLOUDFLARE_API_TOKEN"), help="Cloudflare API Token for D1")

    subparsers = parser.add_subparsers(dest="subcommand", required=True)

    # 1. index
    p_index = subparsers.add_parser("index", help="Crawl court server and build exhibits manifest")
    p_index.add_argument("--url", default=DEFAULT_CAND_ROOT_URL, help="Court root directory URL")
    p_index.add_argument("--workers", type=int, default=8, help="Concurrent workers for directory indexing")
    p_index.set_defaults(func=handle_index)

    # 2. status
    p_status = subparsers.add_parser("status", help="Show current Cloudflare D1 and R2 blob storage status")
    p_status.set_defaults(func=handle_status)

    # 3. find
    p_find = subparsers.add_parser("find", help="Search and inspect exhibits by keyword, title, or file type")
    p_find.add_argument("query", nargs="?", default="", help="Search query (e.g. 'agreement', 'Danise', 'PowerPoint', 'xlsx')")
    p_find.add_argument("--type", default=None, help="File type filter (e.g. 'xlsx', 'pdf', 'wav')")
    p_find.add_argument("--limit", type=int, default=50, help="Maximum number of results to display")
    p_find.add_argument("--only-unuploaded", action="store_true", help="Only select exhibits not yet in remote blob storage")
    p_find.set_defaults(func=handle_find)

    def add_batch_args(p):
        p.add_argument("--batch-size", type=int, default=25, help="Number of exhibits per batch (default: 25)")
        p.add_argument("--batch", type=int, default=None, help="Specific 1-indexed batch number to run")
        p.add_argument("--range", type=str, default=None, help="Index range e.g. '0-25'")
        p.add_argument("--exhibits", nargs="*", default=None, help="Explicit exhibit IDs to process")
        p.add_argument("--search", type=str, default=None, help="Filter exhibits by search terms (e.g. 'PowerPoint', 'Agreement')")
        p.add_argument("--type", type=str, default=None, help="Filter exhibits by file extension (e.g. 'xlsx', 'pdf', 'wav')")
        p.add_argument("--only-unuploaded", action="store_true", help="Only select exhibits not yet in remote blob storage")

    # 4. download
    p_dl = subparsers.add_parser("download", help="Download a batch of exhibits to staged_exhibits/")
    add_batch_args(p_dl)
    p_dl.add_argument("--force", action="store_true", help="Re-download files even if they already exist")
    p_dl.add_argument("--upload", action="store_true", help="Immediately upload each file itself to blob upon download")
    p_dl.add_argument("--folder", default=None, help="Folder in blob: root, attachments, assets, audio, or custom folder")
    p_dl.set_defaults(func=handle_download)

    # 5. upload
    p_up = subparsers.add_parser("upload", help="Upload files or staged exhibits to Cloudflare R2")
    p_up.add_argument("files", nargs="*", default=None, help="Explicit file(s) to upload directly")
    add_batch_args(p_up)
    p_up.add_argument("--folder", default=None, help="Target folder in blob: root, attachments, assets, audio, or a new custom folder")
    p_up.set_defaults(func=handle_upload)

    # 6. upload-file
    p_up_file = subparsers.add_parser("upload-file", help="Upload an individual file directly to blob")
    p_up_file.add_argument("file", help="Path to file to upload")
    p_up_file.add_argument("--folder", default=None, help="Target folder: root, attachments, assets, audio, or a new custom folder")
    p_up_file.add_argument("--key", default=None, help="Explicit S3 key destination")
    p_up_file.set_defaults(func=handle_upload_file)

    # 7. ingest
    p_ing = subparsers.add_parser("ingest", help="Parse downloaded files into Cloudflare D1 raw_evidence and compile cards")
    add_batch_args(p_ing)
    p_ing.add_argument("--no-ocr", action="store_true", help="Legacy flag (no-op)")
    p_ing.add_argument("--replace-existing", action="store_true", help="Replace existing records for each ingested exhibit")
    p_ing.add_argument("--no-compile", action="store_true", help="Skip card compilation after ingest")
    p_ing.add_argument("--local-d1", action="store_true", help="Target local Wrangler D1 instead of remote production D1")
    p_ing.set_defaults(func=handle_ingest)

    # 8. compile
    p_comp = subparsers.add_parser("compile", help="Compile raw_evidence into timeline cards in Cloudflare D1")
    p_comp.add_argument("--import-json", default=None, help="Optional JSON file of raw items to import into raw_evidence first")
    p_comp.add_argument("--local-d1", action="store_true", help="Target local Wrangler D1 instead of remote production D1")
    p_comp.set_defaults(func=handle_compile)

    # 9. export-json
    p_exp = subparsers.add_parser("export-json", help="Export raw_evidence from Cloudflare D1 to a JSON file")
    p_exp.add_argument("file", help="Destination JSON file path")
    p_exp.set_defaults(func=handle_export_json)

    # 10. import-json
    p_imp = subparsers.add_parser("import-json", help="Import raw evidence items from JSON into Cloudflare D1 and compile cards")
    p_imp.add_argument("file", help="Source JSON file path")
    p_imp.add_argument("--local-d1", action="store_true", help="Target local Wrangler D1 instead of remote production D1")
    p_imp.set_defaults(func=handle_import_json)

    # 11. run
    p_run = subparsers.add_parser("run", help="Run full pipeline (download -> R2 upload -> D1 ingest) for a batch")
    add_batch_args(p_run)
    p_run.add_argument("--force", action="store_true", help="Force re-download of files")
    p_run.add_argument("--upload", action="store_true", default=True, help="Upload downloaded files to R2")
    p_run.add_argument("--folder", default=None, help="Target folder in blob: root, attachments, assets, audio, or a new custom folder")
    p_run.add_argument("--no-ocr", action="store_true", help="Legacy flag (no-op)")
    p_run.add_argument("--replace-existing", action="store_true", help="Replace existing records for each ingested exhibit")
    p_run.add_argument("--no-compile", action="store_true", help="Skip card compilation after ingest")
    p_run.add_argument("--local-d1", action="store_true", help="Target local Wrangler D1 instead of remote production D1")
    p_run.set_defaults(func=handle_run)

    args = parser.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
