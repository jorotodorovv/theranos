"""Unit tests for Theranos trial evidence parser."""

import json
from datetime import datetime
from theranos_parser.time_utils import parse_and_normalize_timestamp
from theranos_parser.noise_filter import is_conversational_noise
from theranos_parser.models import ChannelType, TrackType, TrialEvidenceItem
from theranos_parser.pipeline import EvidencePipeline
from theranos_parser.parsers.cellebrite import CellebriteParser
from theranos_parser.parsers.email import EmailParser
from theranos_parser.parsers.document import DocumentParser


def test_timestamp_normalization_pst():
    # Winter date in California (PST = UTC-8)
    raw = "11/15/2014 2:30:00 PM"
    utc_str, display_str, dt = parse_and_normalize_timestamp(raw)
    assert utc_str == "2014-11-15T22:30:00Z"
    assert display_str == "Nov 15, 2014 • 02:30 PM"


def test_timestamp_normalization_pdt():
    # Summer date in California (PDT = UTC-7)
    raw = "07/20/2014 9:15:00 AM"
    utc_str, display_str, dt = parse_and_normalize_timestamp(raw)
    assert utc_str == "2014-07-20T16:15:00Z"
    assert display_str == "Jul 20, 2014 • 09:15 AM"


def test_timestamp_with_explicit_utc_offset():
    raw = "9/23/2014 3:42:15 PM(UTC-7)"
    utc_str, display_str, dt = parse_and_normalize_timestamp(raw)
    assert utc_str == "2014-09-23T22:42:15Z"


def test_conversational_noise_filtering():
    assert is_conversational_noise("ok")
    assert is_conversational_noise("OK")
    assert is_conversational_noise("k")
    assert is_conversational_noise("on my way")
    assert is_conversational_noise("omw")
    assert is_conversational_noise("sounds good")
    assert is_conversational_noise("thanks!")
    assert is_conversational_noise("   ")
    assert is_conversational_noise("???")
    assert is_conversational_noise("Loved an image")

    # Important messages should NOT be considered noise
    assert not is_conversational_noise("We need to pray")
    assert not is_conversational_noise("The lab results are failing quality control")
    assert not is_conversational_noise("Diluting the samples 1:4 will corrupt the potassium assays")


def test_cellebrite_table_parsing():
    pipeline = EvidencePipeline()
    sample_table = [
        ["Date/Time", "Type", "From", "To", "Text"],
        ["9/23/2014 3:42:15 PM", "iMessage", "Sunny Balwani", "Elizabeth Holmes", "ok"],
        [
            "9/23/2014 3:45:00 PM",
            "iMessage",
            "Sunny Balwani",
            "Elizabeth Holmes",
            "We are not ready to launch Walgreens in Arizona. The lab is a disaster.",
        ],
    ]
    parser = CellebriteParser()
    items = parser._parse_from_tables(
        [sample_table], {"exhibit": "Trial Exh. 5387A", "page": 1}
    )

    # "ok" must be filtered out
    assert len(items) == 1
    item = items[0]
    assert item.channel == ChannelType.IMESSAGE
    assert item.actors.from_actor == "Sunny Balwani"
    assert item.actors.to == ["Elizabeth Holmes"]
    assert "Walgreens" in item.quote or "ready" in item.quote
    assert item.provenance.exhibit == "Trial Exh. 5387A"
    assert item.provenance.page == 1


def test_cellebrite_fallback_text_parsing():
    raw_text = """
    9/23/2014 3:42:15 PM Sunny Balwani: ok
    9/23/2014 3:45:00 PM Sunny Balwani: The FDA audit will uncover the Siemens modifications if we don't fix this.
    """
    pipeline = EvidencePipeline()
    items = pipeline.parse_raw_text(raw_text, exhibit="Trial Exh. 5387F", page=2)
    assert len(items) == 1
    assert items[0].actors.from_actor == "Sunny Balwani"
    assert items[0].track == TrackType.REGULATORY
    assert "fda" in items[0].tags


def test_email_parsing():
    raw_email = """
    From: Adam Rosendorff <arosendorff@theranos.com>
    Sent: Monday, October 20, 2014 11:15 AM
    To: Elizabeth Holmes <eholmes@theranos.com>
    Subject: Accuracy and proficiency testing concerns

    Elizabeth,
    I cannot stand behind the lab proficiency testing results. We are using commercial Siemens analyzers to re-test patient samples because the Edison devices are failing QC.
    """
    pipeline = EvidencePipeline()
    items = pipeline.parse_raw_text(raw_email, exhibit="Trial Exh. 20167", page=3)
    assert len(items) == 1
    item = items[0]
    assert item.channel == ChannelType.EMAIL
    assert item.actors.from_actor == "Dr. Adam Rosendorff"
    assert "Elizabeth Holmes" in item.actors.to
    assert item.track == TrackType.REGULATORY or item.track == TrackType.PRIVATE_REALITY
    assert item.quote is not None
    assert "proficiency" in item.tags or "siemens" in item.tags


def test_output_json_schema():
    pipeline = EvidencePipeline()
    sample_text = """
    From: Elizabeth Holmes <eholmes@theranos.com>
    Sent: Wednesday, November 05, 2014 4:00 PM
    To: Sunny Balwani <sbalwani@theranos.com>
    Subject: Board meeting update

    We presented the 100+ test menu to the board today.
    """
    items = pipeline.parse_raw_text(sample_text, exhibit="Trial Exh. 1234", page=1)
    json_str = pipeline.to_json(items)
    data = json.loads(json_str)

    assert isinstance(data, list)
    assert len(data) == 1
    record = data[0]

    # Required schema checks
    required_keys = {
        "timestamp_utc",
        "display_time",
        "channel",
        "track",
        "actors",
        "title",
        "quote",
        "provenance",
        "tags",
    }
    assert required_keys.issubset(record.keys())
    assert isinstance(record["actors"], dict)
    assert "from" in record["actors"]
    assert isinstance(record["actors"]["to"], list)
    assert isinstance(record["provenance"], dict)
    assert "exhibit" in record["provenance"]
    assert "page" in record["provenance"]
    assert isinstance(record["tags"], list)


if __name__ == "__main__":
    test_timestamp_normalization_pst()
    test_timestamp_normalization_pdt()
    test_timestamp_with_explicit_utc_offset()
    test_conversational_noise_filtering()
    test_cellebrite_table_parsing()
    test_cellebrite_fallback_text_parsing()
    test_email_parsing()
    test_output_json_schema()
    print("All tests passed successfully!")
