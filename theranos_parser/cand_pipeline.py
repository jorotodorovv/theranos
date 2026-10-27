"""End-to-end exhibit synchronization pipeline for files.cand.uscourts.gov.

The sole source of truth for synchronization status is Cloudflare R2 / S3 Blob Storage.
No local tracking state files are used.

Pipeline:
  1. Indexing/crawling court exhibits from California Northern District (CAND) server
  2. Querying R2 remote storage directly (via ListObjectsV2) for uploaded assets
  3. Downloading exhibits in batches to staging (with optional immediate blob upload)
  4. Uploading assets to blob storage into designated folders:
     - root: stored at top-level (e.g. exhibit PDFs)
     - attachments: spreadsheets, documents, secondary exhibits
     - assets: images, photos, illustrations
     - audio: recorded testimony, phone calls, audio clips
     - custom: any new folder specified by caller/CLI
  5. Ingesting exhibits into the EvidencePipeline and storing raw records in SQLite (ui/db/theranos.db),
     then compiling grouped timeline cards and syncing to Cloudflare D1.
"""

from __future__ import annotations

import argparse
import concurrent.futures
import hashlib
import json
import os
import re
import sqlite3
import subprocess
import sys
import time
import urllib.parse
import urllib.request
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional, Set, Tuple

DEFAULT_CAND_ROOT_URL = "https://files.cand.uscourts.gov/files/18-CR-258%20USA%20v.%20Holmes/"
DEFAULT_MANIFEST_PATH = Path("data/cand_manifest.json")
DEFAULT_STAGED_DIR = Path("staged_exhibits")
DEFAULT_DB_PATH = Path("ui/db/theranos.db")
DEFAULT_TIMELINE_PATH = DEFAULT_DB_PATH
DEFAULT_SCHEMA_PATH = Path("ui/db/schema.sql")
DEFAULT_DB_BLOB_KEY = "db/theranos.db"
DEFAULT_BLOB_PUBLIC_URL = os.getenv("VITE_BLOB_BASE_URL", "https://pub-8e9e0b2236b14f7d89bd3d3f3bf82873.r2.dev/")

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
    ".gif": ("image/gif", "inline"),
    ".svg": ("image/svg+xml", "inline"),
    ".webp": ("image/webp", "inline"),
    ".wav": ("audio/wav", "inline"),
    ".mp3": ("audio/mpeg", "inline"),
    ".m4a": ("audio/mp4", "inline"),
    ".ogg": ("audio/ogg", "inline"),
    ".flac": ("audio/flac", "inline"),
    ".xls": ("application/vnd.ms-excel", "attachment"),
    ".xlsx": ("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "attachment"),
    ".xlsm": ("application/vnd.ms-excel.sheet.macroEnabled.12", "attachment"),
    ".csv": ("text/csv", "inline"),
    ".tsv": ("text/tab-separated-values", "inline"),
    ".txt": ("text/plain", "inline"),
    ".doc": ("application/msword", "attachment"),
    ".docx": ("application/vnd.openxmlformats-officedocument.wordprocessingml.document", "attachment"),
    ".ppt": ("application/vnd.ms-powerpoint", "attachment"),
    ".pptx": ("application/vnd.openxmlformats-officedocument.presentationml.presentation", "attachment"),
    ".zip": ("application/zip", "attachment"),
    ".db": ("application/vnd.sqlite3", "attachment"),
    ".sqlite": ("application/vnd.sqlite3", "attachment"),
    ".sqlite3": ("application/vnd.sqlite3", "attachment"),
}

IGNORE_FILENAMES = {
    "dg1__ds_dir_hdr",
    "thumbs.db",
    ".ds_store",
}


def normalize_exhibit_name(name: str) -> str:
    """Standardizes exhibit titles, fixing court typos like 'Tiral Exh.' -> 'Trial Exh.'."""
    cleaned = name.strip().rstrip("/")
    cleaned = re.sub(r"^Tiral\s+Exh\.?", "Trial Exh.", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"^Trial\s+Exh([0-9])", r"Trial Exh. \1", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s+", " ", cleaned)
    return cleaned


def determine_blob_folder(
    file_path: str | Path,
    explicit_folder: Optional[str] = None,
    default_pdf_folder: str = "root",
) -> str:
    """
    Determines the blob storage target folder:
      - 'root': placed at the root of the bucket / prefix (returns '')
      - 'attachments': spreadsheets, document attachments, ancillary files
      - 'assets': photographs, images, mockups, diagrams
      - 'audio': audio testimony, interviews, recordings
      - Any custom / new folder specified by explicit_folder (e.g. 'reports', 'transcripts', etc.)
    """
    if explicit_folder is not None:
        folder_clean = explicit_folder.strip().strip("/")
        if folder_clean.lower() in ("root", "/", "", "none", "."):
            return ""
        return folder_clean

    p = Path(file_path)
    ext = p.suffix.lower()
    name_lower = p.name.lower()

    # SQLite databases -> db
    if ext in (".db", ".sqlite", ".sqlite3"):
        return "db"

    # Audio files -> audio
    if ext in (".wav", ".mp3", ".m4a", ".ogg", ".flac", ".aac"):
        return "audio"

    # Images & graphics -> assets
    if ext in (".png", ".jpg", ".jpeg", ".gif", ".svg", ".webp", ".tiff", ".bmp"):
        return "assets"

    # Spreadsheets and office docs -> attachments
    if ext in (".xls", ".xlsx", ".xlsm", ".csv", ".tsv", ".doc", ".docx", ".ppt", ".pptx", ".zip"):
        return "attachments"

    # If filename explicitly indicates attachment -> attachments
    if "attachment" in name_lower or "attach" in name_lower:
        return "attachments"

    # PDFs: default exhibit PDFs go to root (or default_pdf_folder)
    if ext == ".pdf":
        clean_def = default_pdf_folder.strip().strip("/")
        return "" if clean_def.lower() in ("root", "/", "", "none") else clean_def

    return ""


@dataclass
class ExhibitFile:
    filename: str
    url: str
    size: int
    file_type: str
    relative_path: str


@dataclass
class ExhibitEntry:
    exhibit_id: str
    court_dir_url: str
    files: List[ExhibitFile] = field(default_factory=list)


def parse_iis_directory_listing(html_text: str, parent_url: str) -> Tuple[List[Tuple[str, str]], List[Tuple[str, str, int]]]:
    """
    Parses an IIS pre-formatted directory listing HTML page.
    Returns:
      dirs: list of (relative_or_full_url, name)
      files: list of (relative_or_full_url, name, size_in_bytes)
    """
    dirs: List[Tuple[str, str]] = []
    files: List[Tuple[str, str, int]] = []

    lines = re.split(r"(?:<br\s*/?>|\r?\n)", html_text, flags=re.IGNORECASE)
    file_regex = re.compile(
        r"[0-9/:\sAPMapm]+\s+([0-9]+)\s+<A\s+HREF=[\"']([^\"']+)[\"']>([^<]+)</A>",
        re.IGNORECASE,
    )
    dir_regex = re.compile(
        r"[0-9/:\sAPMapm]+\s+(?:&lt;dir&gt;|<dir>)\s+<A\s+HREF=[\"']([^\"']+)[\"']>([^<]+)</A>",
        re.IGNORECASE,
    )
    generic_link_regex = re.compile(r"<A\s+HREF=[\"']([^\"']+)[\"']>([^<]+)</A>", re.IGNORECASE)

    matched_any = False
    for line in lines:
        line_clean = line.strip()
        if not line_clean:
            continue

        dir_match = dir_regex.search(line_clean)
        if dir_match:
            matched_any = True
            href, text = dir_match.groups()
            text_clean = text.strip()
            if text_clean and not text_clean.startswith("[To Parent"):
                dirs.append((href, text_clean))
            continue

        file_match = file_regex.search(line_clean)
        if file_match:
            matched_any = True
            size_str, href, text = file_match.groups()
            text_clean = text.strip()
            if text_clean.lower() not in IGNORE_FILENAMES:
                files.append((href, text_clean, int(size_str)))
            continue

    if not matched_any:
        for href, text in generic_link_regex.findall(html_text):
            text_clean = text.strip()
            if not text_clean or text_clean.startswith("[To Parent"):
                continue
            if href.endswith("/"):
                dirs.append((href, text_clean))
            elif text_clean.lower() not in IGNORE_FILENAMES:
                files.append((href, text_clean, 0))

    return dirs, files


class CandCrawler:
    """Crawls and indexes all trial exhibits from the CAND server."""

    def __init__(self, root_url: str = DEFAULT_CAND_ROOT_URL, timeout: int = 20):
        self.root_url = root_url.rstrip("/") + "/"
        self.timeout = timeout

    def _fetch_url(self, url: str) -> str:
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
        with urllib.request.urlopen(req, timeout=self.timeout) as response:
            return response.read().decode("utf-8", errors="replace")

    def crawl_root(self) -> Tuple[List[Tuple[str, str]], List[Tuple[str, str, int]]]:
        """Fetches and parses the root court directory."""
        html = self._fetch_url(self.root_url)
        return parse_iis_directory_listing(html, self.root_url)

    def crawl_directory(self, dir_href: str, dir_name: str) -> ExhibitEntry:
        """Fetches the contents of an exhibit directory and returns its ExhibitEntry."""
        full_dir_url = urllib.parse.urljoin(self.root_url, dir_href)
        if not full_dir_url.endswith("/"):
            full_dir_url += "/"

        norm_id = normalize_exhibit_name(dir_name)
        entry = ExhibitEntry(exhibit_id=norm_id, court_dir_url=full_dir_url)

        try:
            html = self._fetch_url(full_dir_url)
            _, files = parse_iis_directory_listing(html, full_dir_url)
            for file_href, file_name, file_size in files:
                if file_name.lower() in IGNORE_FILENAMES:
                    continue
                file_url = urllib.parse.urljoin(full_dir_url, file_href)
                ext = Path(file_name).suffix.lower()
                rel_path = f"{norm_id}/{file_name}"
                entry.files.append(
                    ExhibitFile(
                        filename=file_name,
                        url=file_url,
                        size=file_size,
                        file_type=ext.lstrip("."),
                        relative_path=rel_path,
                    )
                )
        except Exception as err:
            print(f"Warning: Failed to crawl {full_dir_url}: {err}", file=sys.stderr)

        return entry

    def build_manifest(self, max_workers: int = 8, progress_callback: Optional[Any] = None) -> Dict[str, Any]:
        """Crawls root and all exhibit subdirectories concurrently."""
        print(f"Connecting to court directory: {self.root_url}...")
        subdirs, root_files = self.crawl_root()
        print(f"Found {len(subdirs)} exhibit directories and {len(root_files)} root files.")

        exhibits: Dict[str, Any] = {}

        for file_href, file_name, file_size in root_files:
            if file_name.lower() in IGNORE_FILENAMES:
                continue
            ext = Path(file_name).suffix.lower()
            exhibit_name = normalize_exhibit_name(Path(file_name).stem)
            file_url = urllib.parse.urljoin(self.root_url, file_href)
            entry = exhibits.setdefault(
                exhibit_name,
                {
                    "exhibit_id": exhibit_name,
                    "court_dir_url": self.root_url,
                    "files": [],
                },
            )
            entry["files"].append(
                {
                    "filename": file_name,
                    "url": file_url,
                    "size": file_size,
                    "file_type": ext.lstrip("."),
                    "relative_path": f"{exhibit_name}/{file_name}",
                }
            )

        total_dirs = len(subdirs)
        completed = 0

        with concurrent.futures.ThreadPoolExecutor(max_workers=max_workers) as executor:
            future_to_dir = {
                executor.submit(self.crawl_directory, href, name): (href, name)
                for href, name in subdirs
            }
            for future in concurrent.futures.as_completed(future_to_dir):
                entry = future.result()
                if entry.files:
                    exhibits[entry.exhibit_id] = {
                        "exhibit_id": entry.exhibit_id,
                        "court_dir_url": entry.court_dir_url,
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
    """Interacts directly with Cloudflare R2 / S3 Blob Storage as the single source of truth."""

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
        self.secret_access_key = secret_access_key if secret_access_key is not None else os.getenv("R2_SECRET_ACCESS_KEY")
        self.bucket_name = bucket_name if bucket_name is not None else os.getenv("R2_BUCKET_NAME", "theranos-exhibits")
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
        Lists all objects in the bucket (prefix filtered).
        Returns a mapping of relative basename/key -> metadata {size, etag, key}.
        This provides the single source of truth for what has been uploaded.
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
        """Returns True if every file for this exhibit exists in blob storage."""
        if not self.is_configured():
            return False
        remote = self.list_remote_objects()
        files = exhibit.get("files", [])
        if not files:
            return False
        return all(f["filename"] in remote for f in files)

    def upload_file(
        self,
        file_path: Path | str,
        folder: Optional[str] = None,
        key: Optional[str] = None,
    ) -> str:
        """
        Uploads a file directly to Cloudflare R2 blob storage.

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

    def resolve_key(self, key: str = DEFAULT_DB_BLOB_KEY) -> str:
        clean_key = key.strip("/")
        return f"{self.prefix}/{clean_key}" if self.prefix else clean_key

    def upload_db(
        self,
        db_path: Path | str = DEFAULT_DB_PATH,
        key: str = DEFAULT_DB_BLOB_KEY,
    ) -> str:
        """Uploads the SQLite database file to Cloudflare R2 (default key: db/theranos.db)."""
        path = Path(db_path)
        if not path.exists():
            raise FileNotFoundError(f"SQLite database not found: {path}")
        # Ensure WAL changes are checkpointed into the main .db file before uploading
        try:
            with sqlite3.connect(path) as conn:
                conn.execute("PRAGMA wal_checkpoint(TRUNCATE);")
        except Exception:
            pass
        return self.upload_file(path, folder="db", key=self.resolve_key(key))

    def download_db(
        self,
        dest_path: Path | str = DEFAULT_DB_PATH,
        key: str = DEFAULT_DB_BLOB_KEY,
        public_base_url: Optional[str] = None,
    ) -> bool:
        """Downloads the SQLite database from Cloudflare R2 (via S3 API or public R2 URL)."""
        target = Path(dest_path)
        target.parent.mkdir(parents=True, exist_ok=True)
        final_key = self.resolve_key(key)
        tmp_path = target.with_suffix(f"{target.suffix}.tmp")

        if self.is_configured():
            try:
                s3 = self._get_client()
                s3.download_file(self.bucket_name, final_key, str(tmp_path))
                if tmp_path.exists() and tmp_path.stat().st_size > 0:
                    tmp_path.replace(target)
                    return True
            except Exception:
                if tmp_path.exists():
                    tmp_path.unlink(missing_ok=True)

        base_url = (public_base_url or DEFAULT_BLOB_PUBLIC_URL).rstrip("/")
        url = f"{base_url}/{final_key}"
        try:
            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=60) as resp, open(tmp_path, "wb") as out:
                while True:
                    chunk = resp.read(65536)
                    if not chunk:
                        break
                    out.write(chunk)
            if tmp_path.exists() and tmp_path.stat().st_size > 0:
                tmp_path.replace(target)
                return True
        except Exception:
            if tmp_path.exists():
                tmp_path.unlink(missing_ok=True)
        return False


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

        # Skip if already downloaded and size matches
        downloaded = False
        if not force and target_file.exists() and target_file.stat().st_size > 0:
            if expected_size == 0 or target_file.stat().st_size == expected_size:
                downloaded = True

        if not downloaded:
            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            temp_file = target_file.with_suffix(f"{target_file.suffix}.tmp")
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
                raise RuntimeError(f"Failed to download {url}: {e}")

        # If requested, upload the downloaded file itself directly to blob
        if upload_to_blob and self.blob_storage and self.blob_storage.is_configured():
            try:
                uploaded_key = self.blob_storage.upload_file(target_file, folder=folder)
                print(f"    Uploaded to blob -> {uploaded_key}")
            except Exception as e:
                print(f"    Blob upload failed for {target_file.name}: {e}", file=sys.stderr)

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


RAW_EVIDENCE_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS raw_evidence (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  signature TEXT NOT NULL UNIQUE,
  exhibit TEXT,
  timestamp_utc TEXT NOT NULL,
  title TEXT NOT NULL,
  item_json TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_raw_evidence_time ON raw_evidence (timestamp_utc, title, seq);
CREATE INDEX IF NOT EXISTS idx_raw_evidence_exhibit ON raw_evidence (exhibit);
"""


class ExhibitIngestor:
    """Parses downloaded files using EvidencePipeline and stores raw items in SQLite (ui/db/theranos.db)."""

    def __init__(
        self,
        db_path: Optional[Path] = None,
        timeline_path: Optional[Path] = None,
        enable_ocr: bool = True,
    ):
        resolved = Path(db_path or timeline_path or DEFAULT_DB_PATH)
        self.db_path = resolved
        self.timeline_path = resolved
        self.enable_ocr = enable_ocr
        self._ensure_schema()

    def _ensure_schema(self) -> None:
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        schema_sql = RAW_EVIDENCE_SCHEMA_SQL
        repo_schema = Path(__file__).resolve().parent.parent / DEFAULT_SCHEMA_PATH
        if repo_schema.exists():
            schema_sql = repo_schema.read_text(encoding="utf-8") + "\n" + RAW_EVIDENCE_SCHEMA_SQL
        with sqlite3.connect(self.db_path) as conn:
            conn.executescript(schema_sql)

    def insert_raw_items(self, items: List[Dict[str, Any]]) -> int:
        self._ensure_schema()
        added_count = 0
        with sqlite3.connect(self.db_path) as conn:
            cur = conn.cursor()
            for rec in items:
                sig = self._item_signature(rec)
                prov = rec.get("provenance") or {}
                raw_exh = prov.get("exhibit")
                exhibit = normalize_exhibit_name(str(raw_exh)) if raw_exh else None
                ts = rec.get("timestamp_utc") or "9999-99-99"
                title = rec.get("title") or ""
                item_json = json.dumps(rec, ensure_ascii=False)
                cur.execute(
                    """
                    INSERT OR IGNORE INTO raw_evidence (signature, exhibit, timestamp_utc, title, item_json)
                    VALUES (?, ?, ?, ?, ?)
                    """,
                    (sig, exhibit, ts, title, item_json),
                )
                if cur.rowcount and cur.rowcount > 0:
                    added_count += cur.rowcount
            conn.commit()
        return added_count

    def load_raw_items(self) -> List[Dict[str, Any]]:
        if not self.db_path.exists():
            return []
        self._ensure_schema()
        with sqlite3.connect(self.db_path) as conn:
            rows = conn.execute(
                "SELECT item_json FROM raw_evidence ORDER BY timestamp_utc, title, seq"
            ).fetchall()
            return [json.loads(r[0]) for r in rows]

    def _load_timeline(self) -> List[Dict[str, Any]]:
        return self.load_raw_items()

    def _save_timeline(self, items: List[Dict[str, Any]]) -> None:
        self.insert_raw_items(items)

    def get_timeline_stats(self) -> Tuple[int, Set[str], int]:
        if not self.db_path.exists():
            return 0, set(), 0
        self._ensure_schema()
        with sqlite3.connect(self.db_path) as conn:
            raw_count = conn.execute("SELECT COUNT(*) FROM raw_evidence").fetchone()[0]
            exh_rows = conn.execute(
                "SELECT DISTINCT exhibit FROM raw_evidence WHERE exhibit IS NOT NULL AND exhibit != ''"
            ).fetchall()
            exhibit_ids = {normalize_exhibit_name(r[0]) for r in exh_rows if r[0]}
            try:
                cards_count = conn.execute("SELECT COUNT(*) FROM cards").fetchone()[0]
            except sqlite3.OperationalError:
                cards_count = 0
            return int(raw_count), exhibit_ids, int(cards_count)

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
        sync_d1: bool = True,
        remote: bool = False,
        import_json: Optional[Path] = None,
        upload_blob: bool = False,
        blob_storage: Optional[R2BlobStorage] = None,
    ) -> bool:
        if not self.db_path.exists() and blob_storage is not None:
            if blob_storage.download_db(self.db_path):
                print(f"Pulled latest database from R2 into {self.db_path}")

        if import_json and import_json.exists():
            imported = self.import_json_file(import_json)
            print(f"Imported {imported} raw item(s) from {import_json} into {self.db_path}")

        ui_dir = Path(__file__).resolve().parent.parent / "ui"
        script_path = ui_dir / "scripts" / "db-sync.ts"
        if not script_path.exists():
            print(f"Warning: {script_path} not found, skipping card compilation.", file=sys.stderr)
            return False

        cmd = ["bun", "scripts/db-sync.ts", "--sqlite", str(self.db_path.resolve())]
        if not sync_d1:
            cmd.append("--sqlite-only")
        elif remote:
            cmd.append("--remote")
        else:
            cmd.append("--local")

        res = subprocess.run(cmd, cwd=str(ui_dir))
        if res.returncode != 0:
            return False

        if upload_blob and blob_storage is not None and blob_storage.is_configured():
            uploaded_key = blob_storage.upload_db(self.db_path)
            print(f"Uploaded compiled SQLite database {self.db_path} -> R2 ({uploaded_key})")

        return True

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

    def ingest_exhibit_files(self, exhibit_id: str, files: List[Path]) -> int:
        from theranos_parser.pipeline import EvidencePipeline

        pipeline = EvidencePipeline(enable_ocr=self.enable_ocr)
        extracted_items = []

        for p in files:
            ext = p.suffix.lower()
            try:
                if ext == ".pdf":
                    items = pipeline.parse_pdf(p, fallback_exhibit=exhibit_id)
                    extracted_items.extend(items)
                elif ext in [".xls", ".xlsx", ".xlsm"]:
                    items = pipeline.parse_spreadsheet(p, fallback_exhibit=exhibit_id)
                    extracted_items.extend(items)
            except Exception as e:
                print(f"Error parsing {p.name} for {exhibit_id}: {e}", file=sys.stderr)

        if not extracted_items:
            return 0

        new_records = [json.loads(item.model_dump_json(exclude_none=False)) for item in extracted_items]
        return self.insert_raw_items(new_records)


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
    db_path = Path(getattr(args, "db", None) or args.timeline)

    existing_timeline_count = 0
    compiled_cards_count = 0
    timeline_exhibit_ids: Set[str] = set()
    if not db_path.exists():
        blob.download_db(db_path)
    if db_path.exists():
        try:
            ingestor = ExhibitIngestor(db_path=db_path, enable_ocr=False)
            existing_timeline_count, timeline_exhibit_ids, compiled_cards_count = ingestor.get_timeline_stats()
        except Exception:
            pass

    print("=" * 60)
    print(" CAND Trial Exhibits Synchronization Status")
    print("=" * 60)
    print(f"Total Exhibits in Manifest:   {total_manifest}")
    print(f"Total Files in Manifest:      {manifest.get('total_files', 0)}")
    print(f"Exhibits in Active Timeline:  {len(timeline_exhibit_ids)}")
    print(f"Total Timeline Record Items:  {existing_timeline_count}")
    print(f"Compiled Timeline Cards:      {compiled_cards_count}")

    if blob.is_configured():
        try:
            remote_objs = blob.list_remote_objects()
            uploaded_count = sum(1 for e in all_exhibits.values() if blob.is_exhibit_uploaded(e))
            print(f"Blob Storage Bucket:          {blob.bucket_name} (Connected)")
            print(f"Total Objects in Bucket:      {len(remote_objs)}")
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

    # 1. Direct file upload path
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

    # 2. Batch exhibit upload from staged directory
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
    """Direct upload command for a single file to a specified or auto-detected folder."""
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
    db_path = Path(getattr(args, "db", None) or args.timeline)
    blob = get_blob_storage_from_args(args)
    if not db_path.exists():
        if blob.download_db(db_path):
            print(f"Pulled existing SQLite database from R2 into {db_path}")

    ingestor = ExhibitIngestor(
        db_path=db_path,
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
        only_unuploaded=False,
        blob_storage=blob,
    )

    staged_dir = Path(args.dest)
    print(f"Ingesting {len(batch)} exhibits into SQLite raw_evidence ({db_path})...")
    total_added = 0

    for idx, ex in enumerate(batch, 1):
        ex_id = ex["exhibit_id"]
        files = [staged_dir / ex_id / f["filename"] for f in ex.get("files", [])]
        existing_files = [p for p in files if p.exists()]
        if not existing_files:
            print(f"[{idx}/{len(batch)}] {ex_id}: No staged files found. Run 'cand-sync download' first.")
            continue

        added = ingestor.ingest_exhibit_files(ex_id, existing_files)
        print(f"[{idx}/{len(batch)}] {ex_id}: Extracted and added {added} new raw evidence records.")
        total_added += added

    print(f"\nIngest batch complete: Added {total_added} raw records to {db_path}.")
    if not getattr(args, "no_compile", False) and (total_added > 0 or getattr(args, "compile", False)):
        print("Compiling raw_evidence into timeline cards and syncing...")
        ingestor.compile_cards(
            sync_d1=not getattr(args, "sqlite_only", False),
            remote=getattr(args, "remote_d1", False),
            upload_blob=not getattr(args, "no_blob_db", False),
            blob_storage=blob,
        )


def handle_compile(args: argparse.Namespace) -> None:
    db_path = Path(getattr(args, "db", None) or args.timeline)
    blob = get_blob_storage_from_args(args)
    ingestor = ExhibitIngestor(db_path=db_path, enable_ocr=False)
    import_json = Path(args.import_json) if getattr(args, "import_json", None) else None
    ok = ingestor.compile_cards(
        sync_d1=not getattr(args, "sqlite_only", False),
        remote=getattr(args, "remote", False),
        import_json=import_json,
        upload_blob=not getattr(args, "no_blob_db", False),
        blob_storage=blob,
    )
    if not ok:
        sys.exit(1)


def handle_db_push(args: argparse.Namespace) -> None:
    db_path = Path(getattr(args, "db", None) or args.timeline)
    blob = get_blob_storage_from_args(args)
    if not blob.is_configured():
        print("Error: Cloudflare R2 credentials not configured.", file=sys.stderr)
        sys.exit(1)
    if not db_path.exists():
        print(f"Error: SQLite database not found at {db_path}", file=sys.stderr)
        sys.exit(1)
    key = blob.upload_db(db_path, key=getattr(args, "key", DEFAULT_DB_BLOB_KEY))
    print(f"Successfully pushed {db_path} ({db_path.stat().st_size:,} B) -> R2 '{blob.bucket_name}/{key}'")


def handle_db_pull(args: argparse.Namespace) -> None:
    db_path = Path(getattr(args, "db", None) or args.timeline)
    blob = get_blob_storage_from_args(args)
    key = getattr(args, "key", DEFAULT_DB_BLOB_KEY)
    ok = blob.download_db(db_path, key=key, public_base_url=getattr(args, "blob_url", None))
    if not ok:
        print(f"Error: Failed to pull {key} from R2 into {db_path}", file=sys.stderr)
        sys.exit(1)
    print(f"Successfully pulled R2 '{key}' -> {db_path} ({db_path.stat().st_size:,} B)")


def handle_export_json(args: argparse.Namespace) -> None:
    db_path = Path(getattr(args, "db", None) or args.timeline)
    blob = get_blob_storage_from_args(args)
    if not db_path.exists():
        blob.download_db(db_path)
    if not db_path.exists():
        print(f"Error: SQLite database not found at {db_path}", file=sys.stderr)
        sys.exit(1)
    ingestor = ExhibitIngestor(db_path=db_path, enable_ocr=False)
    out_path = Path(args.file)
    count = ingestor.export_json_file(out_path)
    print(f"Exported {count} raw evidence item(s) from {db_path} -> {out_path}")


def handle_import_json(args: argparse.Namespace) -> None:
    db_path = Path(getattr(args, "db", None) or args.timeline)
    blob = get_blob_storage_from_args(args)
    if not db_path.exists():
        blob.download_db(db_path)
    in_path = Path(args.file)
    if not in_path.exists():
        print(f"Error: JSON file not found: {in_path}", file=sys.stderr)
        sys.exit(1)
    ingestor = ExhibitIngestor(db_path=db_path, enable_ocr=False)
    ok = ingestor.compile_cards(
        sync_d1=not getattr(args, "sqlite_only", False),
        remote=getattr(args, "remote", False),
        import_json=in_path,
        upload_blob=not getattr(args, "no_blob_db", False),
        blob_storage=blob,
    )
    if not ok:
        sys.exit(1)


def handle_run(args: argparse.Namespace) -> None:
    """End-to-end execution: download -> (upload if configured) -> ingest."""
    manifest_path = Path(args.manifest)
    if not manifest_path.exists():
        print(f"Manifest not found. Indexing court directory first...")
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

    print("\n--- Step 3: Ingesting Batch into Timeline ---")
    handle_ingest(args)

    print("\nBatch sync completed successfully!")


def main() -> None:
    parser = argparse.ArgumentParser(
        prog="cand-sync",
        description="Theranos California Northern District (CAND) trial exhibits synchronization pipeline.",
    )
    parser.add_argument("--manifest", default=str(DEFAULT_MANIFEST_PATH), help="Path to cand_manifest.json")
    parser.add_argument("--dest", default=str(DEFAULT_STAGED_DIR), help="Staging folder for exhibits")
    parser.add_argument("--db", default=str(DEFAULT_DB_PATH), help="Path to SQLite database (ui/db/theranos.db)")
    parser.add_argument("--timeline", default=str(DEFAULT_TIMELINE_PATH), help="Alias for --db (path to SQLite database)")

    # Cloudflare R2 blob storage credentials
    parser.add_argument("--account-id", default=os.getenv("R2_ACCOUNT_ID"), help="Cloudflare Account ID")
    parser.add_argument("--key-id", default=os.getenv("R2_ACCESS_KEY_ID"), help="Cloudflare R2 Access Key ID")
    parser.add_argument("--access-key", default=os.getenv("R2_SECRET_ACCESS_KEY"), help="Cloudflare R2 Secret Access Key")
    parser.add_argument("--bucket", default=os.getenv("R2_BUCKET_NAME", "theranos-exhibits"), help="Cloudflare R2 Bucket name")
    parser.add_argument("--prefix", default=os.getenv("R2_PREFIX", ""), help="Bucket prefix")

    subparsers = parser.add_subparsers(dest="subcommand", required=True)

    # 1. index
    p_index = subparsers.add_parser("index", help="Crawl court server and build exhibits manifest")
    p_index.add_argument("--url", default=DEFAULT_CAND_ROOT_URL, help="Court root directory URL")
    p_index.add_argument("--workers", type=int, default=8, help="Concurrent workers for directory indexing")
    p_index.set_defaults(func=handle_index)

    # 2. status
    p_status = subparsers.add_parser("status", help="Show current sync and remote blob storage status")
    p_status.set_defaults(func=handle_status)

    # 3. find
    p_find = subparsers.add_parser("find", help="Search and inspect exhibits by keyword, title, or file type")
    p_find.add_argument("query", nargs="?", default="", help="Search query (e.g. 'agreement', 'Danise', 'PowerPoint', 'xlsx')")
    p_find.add_argument("--type", default=None, help="File type filter (e.g. 'xlsx', 'pdf', 'wav')")
    p_find.add_argument("--limit", type=int, default=50, help="Maximum number of results to display")
    p_find.add_argument("--only-unuploaded", action="store_true", help="Only select exhibits not yet in remote blob storage")
    p_find.set_defaults(func=handle_find)

    # Common batch arguments helper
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

    # 6. upload-file (dedicated single file upload)
    p_up_file = subparsers.add_parser("upload-file", help="Upload an individual file directly to blob")
    p_up_file.add_argument("file", help="Path to file to upload")
    p_up_file.add_argument("--folder", default=None, help="Target folder: root, attachments, assets, audio, or a new custom folder")
    p_up_file.add_argument("--key", default=None, help="Explicit S3 key destination")
    p_up_file.set_defaults(func=handle_upload_file)

    # 7. ingest
    p_ing = subparsers.add_parser("ingest", help="Parse downloaded files into SQLite raw_evidence and compile cards")
    add_batch_args(p_ing)
    p_ing.add_argument("--no-ocr", action="store_true", help="Disable OCR fallback")
    p_ing.add_argument("--no-compile", action="store_true", help="Skip card compilation after ingest")
    p_ing.add_argument("--sqlite-only", action="store_true", help="Compile cards in theranos.db without syncing Wrangler D1")
    p_ing.add_argument("--remote-d1", action="store_true", help="Sync compiled cards to remote production Cloudflare D1")
    p_ing.set_defaults(func=handle_ingest)

    # 8. compile
    p_comp = subparsers.add_parser("compile", help="Compile raw_evidence into timeline cards in SQLite and sync D1/R2")
    p_comp.add_argument("--import-json", default=None, help="Optional JSON file of raw items to import into raw_evidence first")
    p_comp.add_argument("--sqlite-only", action="store_true", help="Update theranos.db only without running wrangler d1")
    p_comp.add_argument("--remote", action="store_true", help="Sync compiled cards to remote production Cloudflare D1")
    p_comp.add_argument("--no-blob-db", action="store_true", help="Skip uploading compiled theranos.db to R2 blob storage")
    p_comp.set_defaults(func=handle_compile)

    # 10. db-push
    p_db_push = subparsers.add_parser("db-push", help="Upload local theranos.db SQLite database to Cloudflare R2 (db/theranos.db)")
    p_db_push.add_argument("--key", default=DEFAULT_DB_BLOB_KEY, help="R2 object key (default: db/theranos.db)")
    p_db_push.set_defaults(func=handle_db_push)

    # 11. db-pull
    p_db_pull = subparsers.add_parser("db-pull", help="Download theranos.db SQLite database from Cloudflare R2 to local ui/db/theranos.db")
    p_db_pull.add_argument("--key", default=DEFAULT_DB_BLOB_KEY, help="R2 object key (default: db/theranos.db)")
    p_db_pull.add_argument("--blob-url", default=None, help="Public R2 base URL fallback")
    p_db_pull.set_defaults(func=handle_db_pull)

    # 12. export-json
    p_exp = subparsers.add_parser("export-json", help="Export raw_evidence from SQLite database to a JSON file")
    p_exp.add_argument("file", help="Destination JSON file path")
    p_exp.set_defaults(func=handle_export_json)

    # 13. import-json
    p_imp = subparsers.add_parser("import-json", help="Import raw evidence items from JSON into SQLite, compile cards, and sync to R2")
    p_imp.add_argument("file", help="Source JSON file path")
    p_imp.add_argument("--sqlite-only", action="store_true", help="Skip Wrangler D1 sync")
    p_imp.add_argument("--remote", action="store_true", help="Sync compiled cards to remote production Cloudflare D1")
    p_imp.add_argument("--no-blob-db", action="store_true", help="Skip uploading compiled theranos.db to R2 blob storage")
    p_imp.set_defaults(func=handle_import_json)

    # 9. run
    p_run = subparsers.add_parser("run", help="Run full pipeline (download -> upload -> ingest) for a batch")
    p_run.add_argument("--url", default=DEFAULT_CAND_ROOT_URL, help="Court root directory URL")
    p_run.add_argument("--workers", type=int, default=8, help="Concurrent workers for directory indexing")
    add_batch_args(p_run)
    p_run.add_argument("--force", action="store_true", help="Re-download files even if they already exist")
    p_run.add_argument("--folder", default=None, help="Target folder in blob: root, attachments, assets, audio, or custom")
    p_run.add_argument("--no-ocr", action="store_true", help="Disable OCR fallback")
    p_run.add_argument("--no-compile", action="store_true", help="Skip card compilation after ingest")
    p_run.add_argument("--sqlite-only", action="store_true", help="Compile cards in theranos.db without syncing Wrangler D1")
    p_run.add_argument("--remote-d1", action="store_true", help="Sync compiled cards to remote production Cloudflare D1")
    p_run.set_defaults(func=handle_run)

    args = parser.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
