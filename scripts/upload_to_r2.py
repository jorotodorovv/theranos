#!/usr/bin/env python3
"""
Uploads staged Theranos trial exhibits, attachments, audio clips, and photos to a Cloudflare R2 bucket.

Supported file types:
  - PDFs (.pdf)
  - Spreadsheets (.xls, .xlsx, .xlsm)
  - Photographs & Images (.png, .jpg, .jpeg)
  - Audio Recordings (.wav, .mp3, .m4a)

Usage:
  # Via Cloudflare R2 S3 API:
  export R2_ACCOUNT_ID="your_account_id"
  export R2_ACCESS_KEY_ID="your_access_key_id"
  export R2_SECRET_ACCESS_KEY="your_secret_access_key"
  export R2_BUCKET_NAME="theranos-exhibits"
  python3 scripts/upload_to_r2.py --dir /path/to/staged_exhibits

Or with all parameters:
  python3 scripts/upload_to_r2.py --dir /path/to/staged_exhibits --bucket theranos-exhibits --account-id <id> --key-id <key> --access-key <secret>
"""

import os
import sys
import argparse
from pathlib import Path

MIME_MAP = {
    ".pdf": ("application/pdf", "inline"),
    ".png": ("image/png", "inline"),
    ".jpg": ("image/jpeg", "inline"),
    ".jpeg": ("image/jpeg", "inline"),
    ".wav": ("audio/wav", "inline"),
    ".mp3": ("audio/mpeg", "inline"),
    ".m4a": ("audio/mp4", "inline"),
    ".xls": ("application/vnd.ms-excel", "attachment"),
    ".xlsx": ("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "attachment"),
    ".xlsm": ("application/vnd.ms-excel.sheet.macroEnabled.12", "attachment"),
}

def upload_via_boto3(staged_dir: Path, account_id: str, access_key_id: str, secret_access_key: str, bucket_name: str, prefix: str = "", recursive: bool = True):
    try:
        import boto3
        from botocore.config import Config
    except ImportError:
        print("boto3 is not installed. Installing with uv / pip...")
        os.system(f"{sys.executable} -m pip install boto3")
        import boto3
        from botocore.config import Config

    endpoint_url = f"https://{account_id}.r2.cloudflarestorage.com"
    print(f"Connecting to Cloudflare R2 endpoint: {endpoint_url}")

    s3 = boto3.client(
        "s3",
        endpoint_url=endpoint_url,
        aws_access_key_id=access_key_id,
        aws_secret_access_key=secret_access_key,
        config=Config(signature_version="s3v4"),
        region_name="auto"
    )

    if not staged_dir.exists():
        print(f"Error: Exhibits directory not found: {staged_dir}")
        sys.exit(1)

    # Gather matching files
    files = []
    scan_iter = staged_dir.rglob("*") if recursive else staged_dir.glob("*")
    for p in scan_iter:
        if p.is_file() and p.suffix.lower() in MIME_MAP:
            files.append(p)

    files = sorted(files)
    print(f"Found {len(files)} exhibit/attachment files in '{staged_dir}' to upload into bucket '{bucket_name}'.")

    if not files:
        print("No supported files found to upload.")
        sys.exit(1)

    prefix = prefix.strip("/")
    if prefix:
        prefix = f"{prefix}/"

    success_count = 0
    for file_path in files:
        rel_path = file_path.relative_to(staged_dir).as_posix()
        key = f"{prefix}{rel_path}"
        size = file_path.stat().st_size
        ext = file_path.suffix.lower()
        content_type, disposition = MIME_MAP.get(ext, ("application/octet-stream", "attachment"))

        print(f"Uploading {rel_path} ({size:,} bytes, {content_type}) -> {key} ...", end=" ", flush=True)

        extra_args = {
            "ContentType": content_type,
            "ContentDisposition": disposition,
        }

        try:
            s3.upload_file(
                str(file_path),
                bucket_name,
                key,
                ExtraArgs=extra_args
            )
            print("DONE")
            success_count += 1
        except Exception as e:
            print(f"FAILED: {e}")

    print(f"\nUpload finished: {success_count}/{len(files)} files uploaded successfully.")
    print("\nNext steps:")
    print("1. In Cloudflare R2 dashboard, ensure Public Access is enabled or map a custom domain.")
    print("2. Set your bucket public base URL in ui/.env.local (or your production env):")
    print(f"   VITE_BLOB_BASE_URL=https://pub-<bucket-id>.r2.dev/{prefix}")

def main():
    parser = argparse.ArgumentParser(description="Upload staged Theranos exhibits, attachments, and audio to Cloudflare R2.")
    parser.add_argument("--dir", default=os.getenv("EXHIBITS_DIR", "staged_exhibits"), help="Path to directory containing exhibit files (default: staged_exhibits or $EXHIBITS_DIR)")
    parser.add_argument("--account-id", default=os.getenv("R2_ACCOUNT_ID"), help="Cloudflare Account ID")
    parser.add_argument("--key-id", default=os.getenv("R2_ACCESS_KEY_ID"), help="Cloudflare R2 Access Key ID")
    parser.add_argument("--access-key", default=os.getenv("R2_SECRET_ACCESS_KEY"), help="Cloudflare R2 Secret Access Key")
    parser.add_argument("--bucket", default=os.getenv("R2_BUCKET_NAME", "theranos-exhibits"), help="Cloudflare R2 Bucket name")
    parser.add_argument("--prefix", default=os.getenv("R2_PREFIX", ""), help="Optional key prefix / folder inside bucket")
    parser.add_argument("--no-recursive", action="store_true", help="Do not recursively traverse subdirectories")

    args = parser.parse_args()
    staged_dir = Path(args.dir)

    if not args.account_id or not args.key_id or not args.access_key:
        print("Missing Cloudflare R2 credentials.")
        print("Please supply --account-id, --key-id, and --access-key or set environment variables:")
        print("  export R2_ACCOUNT_ID='...'")
        print("  export R2_ACCESS_KEY_ID='...'")
        print("  export R2_SECRET_ACCESS_KEY='...'")
        print("  export R2_BUCKET_NAME='theranos-exhibits'")
        print(f"\nAlternatively, you can manually upload the files from '{staged_dir}' directly via the Cloudflare Web Dashboard.")
        sys.exit(1)

    upload_via_boto3(staged_dir, args.account_id, args.key_id, args.access_key, args.bucket, args.prefix, recursive=not args.no_recursive)

if __name__ == "__main__":
    main()
