import json
import os
import sys
import urllib.request
import urllib.parse
from pathlib import Path
from theranos_parser.cand_pipeline import R2BlobStorage

manifest_path = Path("data/cand_manifest.json")
if not manifest_path.exists():
    print(f"Error: {manifest_path} not found")
    sys.exit(1)

manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
spread_exts = {".xlsx", ".xls", ".xlsm", ".csv"}

cache_dir = Path("data/cand_spreadsheets_cache")
cache_dir.mkdir(parents=True, exist_ok=True)

r2 = R2BlobStorage()
if not r2.is_configured():
    print("Error: R2 credentials not configured")
    sys.exit(1)

s3 = r2._get_client()
bucket = r2.bucket_name
remote_objects = r2.list_remote_objects(force_refresh=True)

# 1. Gather all spreadsheets
spreadsheets_to_sync = []
pdfs_to_sync = []

for key, exh in manifest.get("exhibits", {}).items():
    s_files = [f for f in exh.get("files", []) if Path(f["filename"]).suffix.lower() in spread_exts]
    if s_files:
        for sf in s_files:
            spreadsheets_to_sync.append({
                "exhibit_id": exh["exhibit_id"],
                "filename": sf["filename"],
                "url": sf["url"],
                "size": sf.get("size", 0)
            })
        for pf in exh.get("files", []):
            if pf["filename"].lower().endswith(".pdf"):
                pdfs_to_sync.append({
                    "exhibit_id": exh["exhibit_id"],
                    "filename": pf["filename"],
                    "url": pf["url"],
                    "size": pf.get("size", 0)
                })

print(f"Spreadsheet files to verify in R2: {len(spreadsheets_to_sync)}")
print(f"Accompanying PDF files to verify in R2: {len(pdfs_to_sync)}")

# Ensure spreadsheets exist at attachments/<filename> and <filename>
for item in spreadsheets_to_sync:
    fn = item["filename"]
    att_key = f"attachments/{fn}"
    root_key = fn

    has_att = att_key in remote_objects
    has_root = root_key in remote_objects

    local_file = cache_dir / fn

    if not has_att:
        print(f"Downloading spreadsheet {fn} from CAND...")
        req = urllib.request.Request(item["url"], headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=30) as resp, open(local_file, "wb") as out:
            out.write(resp.read())
        print(f"Uploading {fn} to R2 attachments/{fn}...")
        r2.upload_file(local_file, folder="attachments")
        remote_objects[att_key] = {"key": att_key}
        has_att = True

    if not has_root:
        print(f"Copying {fn} to root in R2...")
        try:
            s3.copy_object(
                Bucket=bucket,
                CopySource={"Bucket": bucket, "Key": att_key},
                Key=root_key
            )
            remote_objects[root_key] = {"key": root_key}
            print(f"✓ Copied {fn} to R2 root")
        except Exception as e:
            print(f"Copy failed, uploading directly: {e}")
            if not local_file.exists():
                req = urllib.request.Request(item["url"], headers={"User-Agent": "Mozilla/5.0"})
                with urllib.request.urlopen(req, timeout=30) as resp, open(local_file, "wb") as out:
                    out.write(resp.read())
            r2.upload_file(local_file, folder="root")
            remote_objects[root_key] = {"key": root_key}

# Ensure PDFs exist in R2 under full CAND filename and canonical exhibit name
for item in pdfs_to_sync:
    fn = item["filename"]
    exh_id = item["exhibit_id"]
    std_pdf = f"{exh_id}.pdf"

    has_full_name = fn in remote_objects or f"attachments/{fn}" in remote_objects
    has_std_pdf = std_pdf in remote_objects

    if not has_full_name:
        local_file = cache_dir / fn
        if not local_file.exists():
            print(f"Downloading PDF {fn} ({item['size']/1024/1024:.2f} MB) from CAND...")
            req = urllib.request.Request(item["url"], headers={"User-Agent": "Mozilla/5.0"})
            with urllib.request.urlopen(req, timeout=60) as resp, open(local_file, "wb") as out:
                out.write(resp.read())
        print(f"Uploading {fn} to R2 root...")
        r2.upload_file(local_file, folder="root")
        remote_objects[fn] = {"key": fn}
        print(f"✓ Uploaded {fn} to R2")

        if not has_std_pdf:
            print(f"Also copying {fn} to {std_pdf} in R2...")
            s3.copy_object(
                Bucket=bucket,
                CopySource={"Bucket": bucket, "Key": fn},
                Key=std_pdf
            )
            remote_objects[std_pdf] = {"key": std_pdf}
            print(f"✓ Copied to {std_pdf}")
    else:
        print(f"PDF {fn} already in R2.")

print("✓ All spreadsheet and PDF assets verified and synced to Cloudflare R2!")
