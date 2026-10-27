"""Unit tests for the AI-powered Theranos trial evidence parser."""

import io
import json
import tempfile
import urllib.error
from pathlib import Path
from typing import Any, Dict, List

from theranos_parser.ai_extractor import (
    DEFAULT_GEMINI_MODELS,
    MultiProviderAIExtractor,
)
from theranos_parser.classifier import (
    classify_track,
    extract_tags,
    normalize_actor_name,
    normalize_recipient_list,
)
from theranos_parser.models import ChannelType, TrackType, TrialEvidenceItem
from theranos_parser.pipeline import EvidencePipeline
from theranos_parser.time_utils import parse_and_normalize_timestamp


def test_timestamp_normalization_pst():
    raw = "11/15/2014 2:30:00 PM"
    utc_str, display_str, _ = parse_and_normalize_timestamp(raw)
    assert utc_str == "2014-11-15T22:30:00Z"
    assert display_str == "Nov 15, 2014 • 02:30 PM"


def test_timestamp_normalization_pdt():
    raw = "07/20/2014 9:15:00 AM"
    utc_str, display_str, _ = parse_and_normalize_timestamp(raw)
    assert utc_str == "2014-07-20T16:15:00Z"
    assert display_str == "Jul 20, 2014 • 09:15 AM"


def test_timestamp_with_explicit_utc_offset():
    raw = "9/23/2014 3:42:15 PM(UTC-7)"
    utc_str, display_str, _ = parse_and_normalize_timestamp(raw)
    assert utc_str == "2014-09-23T22:42:15Z"
    assert display_str == "Sep 23, 2014 • 03:42 PM"


def test_actor_canonicalization():
    assert normalize_actor_name("eah2003") == "Elizabeth Holmes"
    assert normalize_actor_name("Holmes, Elizabeth <eholmes@theranos.com>") == "Elizabeth Holmes"
    assert normalize_actor_name('Ramesh "Sunny" Balwani') == "Sunny Balwani"
    assert normalize_actor_name("sbalwani@theranos.com") == "Sunny Balwani"
    assert normalize_actor_name("Rosendorff, Adam") == "Dr. Adam Rosendorff"

    recips = normalize_recipient_list("eholmes@theranos.com; Balwani, Sunny; Cheung, Erika")
    assert recips == ["Elizabeth Holmes", "Sunny Balwani", "Erika Cheung"]


def test_ai_extractor_pdf_and_disk_cache():
    calls: List[Dict[str, Any]] = []

    def mock_http_handler(**kwargs) -> Dict[str, Any]:
        calls.append(kwargs)
        return {
            "candidates": [
                {
                    "content": {
                        "parts": [
                            {
                                "text": json.dumps(
                                    {
                                        "items": [
                                            {
                                                "timestamp": "2014-11-15T22:30:00Z",
                                                "channel": "email",
                                                "track": "private_reality",
                                                "from_actor": "sbalwani@theranos.com",
                                                "to_actors": ["eholmes@theranos.com"],
                                                "title": "Normandy Lab Proficiency Testing Failures",
                                                "quote": "We need to stop running patient samples on Edison immediately until QC passes.",
                                                "page": 2,
                                                "bates": "TS-00926698",
                                                "tags": ["edison", "validation", "email"],
                                            }
                                        ]
                                    }
                                )
                            }
                        ]
                    }
                }
            ]
        }

    with tempfile.TemporaryDirectory() as tmpdir:
        tmp_path = Path(tmpdir)
        pdf_file = tmp_path / "Trial Exh. 0112 Email.pdf"
        pdf_file.write_bytes(b"%PDF-1.4 sample exhibit bytes")

        extractor = MultiProviderAIExtractor(
            gemini_api_keys=["test-gemini-key"],
            cache_dir=tmp_path / "cache",
            http_handler=mock_http_handler,
        )
        pipeline = EvidencePipeline(extractor=extractor, cache_dir=tmp_path / "cache")

        items = pipeline.parse_pdf(pdf_file)
        assert len(items) == 1
        assert len(calls) == 1
        assert calls[0]["model"] == DEFAULT_GEMINI_MODELS[0]

        item = items[0]
        assert item.timestamp_utc == "2014-11-15T22:30:00Z"
        assert item.display_time == "Nov 15, 2014 • 02:30 PM"
        assert item.channel == ChannelType.EMAIL
        assert item.track == TrackType.PRIVATE_REALITY
        assert item.actors.from_actor == "Sunny Balwani"
        assert item.actors.to == ["Elizabeth Holmes"]
        assert item.provenance.exhibit == "Trial Exh. 0112"
        assert item.provenance.page == 2
        assert item.provenance.bates == "TS-00926698"

        # Second call should be served from SHA-256 disk cache without hitting the API
        cached_items = pipeline.parse_pdf(pdf_file)
        assert len(cached_items) == 1
        assert len(calls) == 1


def test_automatic_model_switching_on_rate_limit():
    models_called: List[str] = []
    status_messages: List[str] = []

    def mock_http_handler(**kwargs) -> Dict[str, Any]:
        model = kwargs["model"]
        models_called.append(model)
        if model == "gemini-2.5-flash":
            err_fp = io.BytesIO(b'{"error": {"message": "Quota exceeded for quota metric PerDay"}}')
            raise urllib.error.HTTPError(
                url="https://generativelanguage.googleapis.com",
                code=429,
                msg="Too Many Requests",
                hdrs={},
                fp=err_fp,
            )
        return {
            "candidates": [
                {
                    "content": {
                        "parts": [
                            {
                                "text": json.dumps(
                                    {
                                        "items": [
                                            {
                                                "timestamp": "2015-05-19 09:15:00 PDT",
                                                "channel": "imessage",
                                                "track": "private_reality",
                                                "from_actor": "eah2003",
                                                "to_actors": ["Sunny Balwani"],
                                                "title": "Text Exchange on Lab Turnaround",
                                                "quote": "Everything in Normandy lab needs to be audited today.",
                                                "page": 1,
                                                "bates": "",
                                                "tags": ["imessage", "lab-operations"],
                                            }
                                        ]
                                    }
                                )
                            }
                        ]
                    }
                }
            ]
        }

    with tempfile.TemporaryDirectory() as tmpdir:
        tmp_path = Path(tmpdir)
        pdf_file = tmp_path / "Trial Exh. 5387A - Texts.pdf"
        pdf_file.write_bytes(b"%PDF-1.4 imessage forensic dump")

        extractor = MultiProviderAIExtractor(
            gemini_api_keys=["test-key"],
            gemini_models=["gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash"],
            cache_dir=tmp_path / "cache",
            status_callback=status_messages.append,
            http_handler=mock_http_handler,
        )

        items = extractor.extract_pdf(pdf_file, exhibit_name="Trial Exh. 5387A", use_cache=False)
        assert len(items) == 1
        assert models_called == ["gemini-2.5-flash", "gemini-2.0-flash"]
        assert items[0].actors.from_actor == "Elizabeth Holmes"
        assert items[0].channel == ChannelType.IMESSAGE
        assert any("switching to gemini:gemini-2.0-flash" in msg for msg in status_messages)


def test_llamaparse_routing_for_tabular_reports():
    providers_called: List[str] = []

    def mock_http_handler(**kwargs) -> Dict[str, Any]:
        provider = kwargs["provider"]
        providers_called.append(provider)
        if provider == "llamaparse":
            return {"markdown": "| Assay | Bias |\n|---|---|\n| Vitamin D | +42% |"}
        return {
            "candidates": [
                {
                    "content": {
                        "parts": [
                            {
                                "text": json.dumps(
                                    {
                                        "items": [
                                            {
                                                "timestamp": "2014-08-12T18:00:00Z",
                                                "channel": "document",
                                                "track": "private_reality",
                                                "from_actor": "Daniel Young",
                                                "to_actors": ["Elizabeth Holmes"],
                                                "title": "Vitamin D Assay Validation Report",
                                                "quote": "Vitamin D assay exhibited +42% positive bias on Edison 3.0.",
                                                "page": 1,
                                                "tags": ["validation", "edison"],
                                            }
                                        ]
                                    }
                                )
                            }
                        ]
                    }
                }
            ]
        }

    with tempfile.TemporaryDirectory() as tmpdir:
        tmp_path = Path(tmpdir)
        report_pdf = tmp_path / "Trial Exh. 4621 Validation Report.pdf"
        report_pdf.write_bytes(b"%PDF-1.4 validation report")

        extractor = MultiProviderAIExtractor(
            gemini_api_keys=["test-key"],
            llama_cloud_api_key="llx-test-key",
            cache_dir=tmp_path / "cache",
            http_handler=mock_http_handler,
        )

        items = extractor.extract_pdf(report_pdf, exhibit_name="Trial Exh. 4621", use_cache=False)
        assert len(items) == 1
        assert providers_called == ["llamaparse", "gemini"]
        assert items[0].title == "Vitamin D Assay Validation Report"
