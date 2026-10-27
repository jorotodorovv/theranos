"""Unit tests for the California Northern District (CAND) trial exhibits pipeline."""

import json
import tempfile
from pathlib import Path
from theranos_parser.cand_pipeline import (
    normalize_exhibit_name,
    determine_blob_folder,
    parse_iis_directory_listing,
    filter_exhibits,
    ExhibitIngestor,
    R2BlobStorage,
    BatchDownloader,
    MIME_MAP,
)


def test_normalize_exhibit_name():
    assert normalize_exhibit_name("Tiral Exh. 5141") == "Trial Exh. 5141"
    assert normalize_exhibit_name("Tiral Exh. 5141/") == "Trial Exh. 5141"
    assert normalize_exhibit_name("Trial Exh0112") == "Trial Exh. 0112"
    assert normalize_exhibit_name("  Trial Exh.   0143  ") == "Trial Exh. 0143"
    assert normalize_exhibit_name("07753 Attachment 1.xlsx") == "07753 Attachment 1.xlsx"


def test_determine_blob_folder():
    # Audio files
    assert determine_blob_folder("Trial Exh. 1348-1.wav") == "audio"
    assert determine_blob_folder("/path/to/interview.mp3") == "audio"
    assert determine_blob_folder("clip.m4a") == "audio"

    # Images & graphics
    assert determine_blob_folder("exhibit_5388_edison.png") == "assets"
    assert determine_blob_folder("siemens_advia.jpg") == "assets"
    assert determine_blob_folder("diagram.svg") == "assets"

    # Attachments & spreadsheets
    assert determine_blob_folder("Trial Exh. 0143 Attachment.xls") == "attachments"
    assert determine_blob_folder("Cash Balance.xlsx") == "attachments"
    assert determine_blob_folder("Financials.xlsm") == "attachments"
    assert determine_blob_folder("metrics.csv") == "attachments"
    assert determine_blob_folder("memo.docx") == "attachments"

    # PDF with attachment in name -> attachments
    assert determine_blob_folder("Trial Exh. 5141Email Attachment.pdf") == "attachments"

    # Standard trial exhibit PDF -> root
    assert determine_blob_folder("Trial Exh. 0112 Email.pdf") == ""

    # Explicit folder overrides
    assert determine_blob_folder("anything.pdf", explicit_folder="root") == ""
    assert determine_blob_folder("anything.pdf", explicit_folder="/") == ""
    assert determine_blob_folder("anything.pdf", explicit_folder="attachments") == "attachments"
    assert determine_blob_folder("anything.pdf", explicit_folder="assets") == "assets"
    assert determine_blob_folder("anything.pdf", explicit_folder="audio") == "audio"

    # A brand new / custom folder entirely
    assert determine_blob_folder("file.dat", explicit_folder="forensics/lab_logs") == "forensics/lab_logs"
    assert determine_blob_folder("doc.pdf", explicit_folder="transcripts_2026") == "transcripts_2026"


def test_parse_iis_directory_listing():
    sample_html = """<html><body><pre>
<A HREF="/files/18-CR-258%20USA%20v.%20Holmes/">[To Parent Directory]</A><br><br>
 10/5/2021  9:34 AM        12121 <A HREF="/files/18-CR-258%20USA%20v.%20Holmes/07753%20Attachment%201.xlsx">07753 Attachment 1.xlsx</A><br>
 12/7/2021  5:26 PM        <dir> <A HREF="/files/18-CR-258%20USA%20v.%20Holmes/Trial%20Exh.%200112/">Trial Exh. 0112</A><br>
 12/7/2021  5:26 PM        <dir> <A HREF="/files/18-CR-258%20USA%20v.%20Holmes/Tiral%20Exh.%205141/">Tiral Exh. 5141</A><br>
 12/7/2021  5:26 PM         3072 <A HREF="/files/18-CR-258%20USA%20v.%20Holmes/DG1__DS_DIR_HDR">DG1__DS_DIR_HDR</A><br>
</pre></body></html>"""

    dirs, files = parse_iis_directory_listing(sample_html, "https://files.cand.uscourts.gov/files/")
    
    assert len(dirs) == 2
    assert dirs[0][1] == "Trial Exh. 0112"
    assert dirs[1][1] == "Tiral Exh. 5141"
    
    assert len(files) == 1
    assert files[0][1] == "07753 Attachment 1.xlsx"
    assert files[0][2] == 12121


def test_filter_exhibits():
    exhibits = {
        f"Trial Exh. {i:04d}": {
            "exhibit_id": f"Trial Exh. {i:04d}",
            "files": [{"filename": f"exh_{i}.pdf"}],
        }
        for i in range(1, 101)
    }

    # Batch 1 of size 25
    b1 = filter_exhibits(exhibits, batch_size=25, batch_num=1)
    assert len(b1) == 25
    assert b1[0]["exhibit_id"] == "Trial Exh. 0001"
    assert b1[-1]["exhibit_id"] == "Trial Exh. 0025"

    # Batch 2 of size 25
    b2 = filter_exhibits(exhibits, batch_size=25, batch_num=2)
    assert len(b2) == 25
    assert b2[0]["exhibit_id"] == "Trial Exh. 0026"
    assert b2[-1]["exhibit_id"] == "Trial Exh. 0050"

    # Range
    br = filter_exhibits(exhibits, batch_size=25, range_str="10-15")
    assert len(br) == 5
    assert br[0]["exhibit_id"] == "Trial Exh. 0011"

    # Explicit filter
    be = filter_exhibits(exhibits, batch_size=25, exhibits_filter=["Trial Exh. 0042", "trial exh. 0099"])
    assert len(be) == 2
    assert {e["exhibit_id"] for e in be} == {"Trial Exh. 0042", "Trial Exh. 0099"}


def test_mime_map_and_r2_blob_storage_config():
    assert MIME_MAP[".pdf"] == ("application/pdf", "inline")
    assert MIME_MAP[".xlsx"] == ("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "attachment")
    assert MIME_MAP[".mp3"] == ("audio/mpeg", "inline")

    storage = R2BlobStorage(
        account_id="acc123",
        access_key_id="key123",
        secret_access_key="sec123",
        bucket_name="bucket123",
    )
    assert storage.is_configured() is True

    unconf = R2BlobStorage(account_id="", access_key_id="", secret_access_key="", bucket_name="")
    assert unconf.is_configured() is False


def test_r2_blob_storage_matching():
    storage = R2BlobStorage(
        account_id="acc123",
        access_key_id="key123",
        secret_access_key="sec123",
        bucket_name="bucket123",
    )
    # Pre-populate remote keys cache
    storage._remote_keys_cache = {
        "Trial Exh. 0112 Email.pdf": {"key": "Trial Exh. 0112 Email.pdf", "size": 100},
        "attachments/spreadsheet.xlsx": {"key": "attachments/spreadsheet.xlsx", "size": 200},
        "audio/clip.wav": {"key": "audio/clip.wav", "size": 300},
    }

    assert storage.has_file("Trial Exh. 0112 Email.pdf") is True
    assert storage.has_file("attachments/spreadsheet.xlsx") is True
    assert storage.has_file("nonexistent.pdf") is False

    exhibit_uploaded = {
        "exhibit_id": "Trial Exh. 0112",
        "files": [{"filename": "Trial Exh. 0112 Email.pdf"}],
    }
    assert storage.is_exhibit_uploaded(exhibit_uploaded) is True

    exhibit_not_uploaded = {
        "exhibit_id": "Trial Exh. 0143",
        "files": [{"filename": "Trial Exh. 0143 Email.pdf"}],
    }
    assert storage.is_exhibit_uploaded(exhibit_not_uploaded) is False


def test_r2_blob_storage_upload_mock():
    storage = R2BlobStorage(
        account_id="acc123",
        access_key_id="key123",
        secret_access_key="sec123",
        bucket_name="bucket123",
        prefix="dev",
    )

    class MockS3:
        def __init__(self):
            self.uploaded = []

        def upload_file(self, filename, bucket, key, ExtraArgs=None):
            self.uploaded.append((filename, bucket, key, ExtraArgs))

    mock_s3 = MockS3()
    storage._s3 = mock_s3

    with tempfile.TemporaryDirectory() as tmpdir:
        # 1. PDF with root folder
        pdf_file = Path(tmpdir) / "Trial Exh. 0112.pdf"
        pdf_file.write_bytes(b"%PDF-1.4 sample content")
        k1 = storage.upload_file(pdf_file, folder="root")
        assert k1 == "dev/Trial Exh. 0112.pdf"
        assert mock_s3.uploaded[-1][3]["ContentType"] == "application/pdf"
        assert mock_s3.uploaded[-1][3]["ContentDisposition"] == "inline"

        # 2. Spreadsheet with attachments folder
        xls_file = Path(tmpdir) / "balance.xlsx"
        xls_file.write_bytes(b"PK spreadsheet content")
        k2 = storage.upload_file(xls_file, folder="attachments")
        assert k2 == "dev/attachments/balance.xlsx"
        assert mock_s3.uploaded[-1][3]["ContentDisposition"] == "attachment"

        # 3. Audio with audio folder
        audio_file = Path(tmpdir) / "call.wav"
        audio_file.write_bytes(b"RIFF wave content")
        k3 = storage.upload_file(audio_file, folder="audio")
        assert k3 == "dev/audio/call.wav"

        # 4. Image with assets folder
        img_file = Path(tmpdir) / "device.png"
        img_file.write_bytes(b"\x89PNG image content")
        k4 = storage.upload_file(img_file, folder="assets")
        assert k4 == "dev/assets/device.png"

        # 5. Custom / new folder entirely
        log_file = Path(tmpdir) / "dump.txt"
        log_file.write_bytes(b"log data")
        k5 = storage.upload_file(log_file, folder="forensics/lab_logs")
        assert k5 == "dev/forensics/lab_logs/dump.txt"


def test_exhibit_ingestor_deduplication():
    with tempfile.TemporaryDirectory() as tmpdir:
        db_path = Path(tmpdir) / "theranos.db"
        items = [
            {
                "timestamp_utc": "2014-11-15T22:30:00Z",
                "display_time": "Nov 15, 2014 • 02:30 PM",
                "channel": "email",
                "track": "private_reality",
                "actors": {"from": "Sunny Balwani", "to": ["Elizabeth Holmes"]},
                "title": "Email about lab tests",
                "quote": "Key quote from exhibit",
                "provenance": {"exhibit": "Tiral Exh. 0112", "page": 1},
                "tags": ["lab"],
            },
            {
                "timestamp_utc": "2013-05-01T10:00:00Z",
                "display_time": "May 1, 2013 • 03:00 AM",
                "channel": "email",
                "track": "regulatory",
                "actors": {"from": "Elizabeth Holmes", "to": ["Sunny Balwani"]},
                "title": "Earlier regulatory note",
                "quote": "Inspection update",
                "provenance": {"exhibit": "Trial Exh. 0143", "page": 2},
                "tags": ["clia"],
            },
        ]

        ingestor = ExhibitIngestor(db_path=db_path, enable_ocr=False)
        sig = ingestor._item_signature(items[0])
        assert isinstance(sig, str) and len(sig) == 64

        added1 = ingestor.insert_raw_items(items)
        assert added1 == 2

        # Duplicate insert should be ignored
        added2 = ingestor.insert_raw_items(items)
        assert added2 == 0

        loaded = ingestor.load_raw_items()
        assert len(loaded) == 2
        # Sorted chronologically
        assert loaded[0]["timestamp_utc"] == "2013-05-01T10:00:00Z"
        assert loaded[1]["timestamp_utc"] == "2014-11-15T22:30:00Z"

        raw_count, exhibits_set, cards_count = ingestor.get_timeline_stats()
        assert raw_count == 2
        assert exhibits_set == {"Trial Exh. 0112", "Trial Exh. 0143"}
        assert cards_count == 0

        # Compile raw_evidence -> cards inside the SQLite database
        assert ingestor.compile_cards(sync_d1=False) is True
        raw_count_after, _, cards_count_after = ingestor.get_timeline_stats()
        assert raw_count_after == 2
        assert cards_count_after == 2


def test_sqlite_blob_folder_and_export_import():
    assert determine_blob_folder("ui/db/theranos.db") == "db"
    assert determine_blob_folder("backup.sqlite3") == "db"
    assert MIME_MAP[".db"] == ("application/vnd.sqlite3", "attachment")

    with tempfile.TemporaryDirectory() as tmpdir:
        db_path = Path(tmpdir) / "theranos.db"
        json_path = Path(tmpdir) / "exported.json"
        items = [
            {
                "timestamp_utc": "2014-11-15T22:30:00Z",
                "display_time": "Nov 15, 2014 • 02:30 PM",
                "channel": "email",
                "track": "private_reality",
                "actors": {"from": "Sunny Balwani", "to": ["Elizabeth Holmes"]},
                "title": "Email about lab tests",
                "quote": "Key quote from exhibit",
                "provenance": {"exhibit": "Trial Exh. 0112", "page": 1},
                "tags": ["lab"],
            }
        ]
        ingestor = ExhibitIngestor(db_path=db_path, enable_ocr=False)
        assert ingestor.insert_raw_items(items) == 1
        assert ingestor.export_json_file(json_path) == 1
        assert json_path.exists()

        db_path_2 = Path(tmpdir) / "theranos_restored.db"
        ingestor_2 = ExhibitIngestor(db_path=db_path_2, enable_ocr=False)
        assert ingestor_2.import_json_file(json_path) == 1
        assert ingestor_2.load_raw_items() == items
