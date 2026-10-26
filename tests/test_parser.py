"""Unit tests for Theranos trial evidence parser."""

import json
import tempfile
from pathlib import Path
from theranos_parser.time_utils import parse_and_normalize_timestamp
from theranos_parser.noise_filter import is_conversational_noise
from theranos_parser.classifier import (
    normalize_actor_name,
    normalize_recipient_list,
    extract_key_quote,
)
from theranos_parser.models import ChannelType, TrackType, TrialEvidenceItem
from theranos_parser.pipeline import EvidencePipeline
from theranos_parser.parsers.cellebrite import CellebriteParser
from theranos_parser.parsers.email import EmailParser
from theranos_parser.parsers.document import DocumentParser
from theranos_parser.parsers.audio import AudioTranscriptParser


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


def test_timestamp_ocr_defect_repairs():
    # 'Aprif' OCR typo in Trial Exh. 5206 must parse as April 6, 2015 (not June!)
    utc_str, display_str, _ = parse_and_normalize_timestamp("Monday, Aprif 06, 2015 3:38 PM")
    assert utc_str.startswith("2015-04-06T")
    assert "Apr 06, 2015" in display_str

    # 'Junc' OCR typo in Trial Exh. 2623
    utc_str, _, _ = parse_and_normalize_timestamp("Friday, Junc 19, 2015 3:39 PM")
    assert utc_str.startswith("2015-06-19T")

    # '11,127/2014 1 8:29 AM' -> 11/27/2014 1:38:29 AM PST
    utc_str, _, _ = parse_and_normalize_timestamp("11,127/2014 1 8:29 AM")
    assert utc_str == "2014-11-27T09:38:29Z"

    # '11/3CG/2013 1C:22:34 AM' -> 11/30/2013 10:22:34 AM PST
    utc_str, _, _ = parse_and_normalize_timestamp("11/3CG/2013 1C:22:34 AM")
    assert utc_str == "2013-11-30T18:22:34Z"

    # '5/27/2018 5:33°52 PM' in 5387F -> 5/27/2016 5:33:52 PM PDT
    utc_str, _, _ = parse_and_normalize_timestamp("5/27/2018 5:33°52 PM")
    assert utc_str == "2016-05-28T00:33:52Z"

    # 'Saturday, January 18, 2013 7:55 AM' in Trial Exh. 0770 -> Jan 19, 2013
    utc_str, _, _ = parse_and_normalize_timestamp("Saturday, January 18, 2013 7:55 AM")
    assert utc_str == "2013-01-19T15:55:00Z"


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
    assert is_conversational_noise("heading home to receive my mom")
    assert is_conversational_noise("leving you")
    assert is_conversational_noise("loving you")
    assert is_conversational_noise('<ss type="smile">:)</ss>')
    assert is_conversational_noise("I know.")
    assert is_conversational_noise("Strongly agree")
    assert is_conversational_noise("100%")
    assert is_conversational_noise("Got them.")
    assert is_conversational_noise("U there?")

    # Important messages should NOT be considered noise
    assert not is_conversational_noise("We need to pray")
    assert not is_conversational_noise("The lab results are failing quality control")
    assert not is_conversational_noise("Diluting the samples 1:4 will corrupt the potassium assays")
    assert not is_conversational_noise("About to leave congress, Unanimous vote in favor")
    assert not is_conversational_noise("Leaving Newark now.")


def test_actor_and_recipient_normalization():
    assert normalize_actor_name("Erika Cheunglecheung@theranos.com}") == "Erika Cheung"
    assert normalize_actor_name("Donaic EEEEEEEEEE Techirhart") == "Dr. Donald Tschirhart"
    assert normalize_actor_name(")—\\lphonsd Nguyén [anguyen@theranos.com]") == "Alphonso Nguyen"
    assert normalize_actor_name("Elizabeth Molmes") == "Elizabeth Holmes"
    assert normalize_actor_name("Sunny Bahwani") == "Sunny Balwani"

    recips = normalize_recipient_list(
        "Sunny Balwani[sbalwani@theranos.com]; Nili Naik[nnaik@theranos.com], Ran Hu[rhu@theranos.com], Romina Riener[rriener@theranos.com]"
    )
    assert recips == ["Sunny Balwani", "Nili Naik", "Ran Hu", "Romina Riener"]


def test_cellebrite_table_parsing():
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


def test_cellebrite_forensic_noise_and_record_ids():
    raw_forensic = """
    MMS-SMS 027419
    Hoimes_iPhone_iMessage- iMessage |3/2/2015 5:47:54 PM Ok Sunny Balwani (+ Elizabeth Holmes 4
    el il Kl A i i N R
    E——
    MME-5MS 027424
    Holmes_iPhone_iMessage- iMessage 13/2/2015 8:39:11 PM Sunny Balwani (+ Elizabeth Holmes 4
    el el et i e il N
    MMS-5MS_027433
    Hoimes_iPhone_iMessage- iMessage |3/2/2015 9:22:21 PM Can you talk? Elizabeth Holmes Sunny Balwani {+
    MMS-SMS_027436
    Holmes_iPhone_iMessage- iMessage |3/2/2015 $:22:28 PM Wasn't sure what you're asking for Elizabeth Holmes sunny Balwani {+
    i | [RRSAm | enedmereaiy  pweeens et ) ]
    A
    MMS-SMS_D27440
    Holmes_iPhone_iMessage- iMessage |3/4/201511:37:32 PM About to leave congress, Unanimous vote in favor, Elizabeth Holmes sunny Balwani{+
    Trial Exh. 5387 Page 29
    """
    parser = CellebriteParser()
    items = parser._parse_forensic_ocr_lines(raw_forensic, {"exhibit": "Trial Exh. 5387D", "page": 29})

    # "Ok" and "Can you talk?" must be filtered out, empty rows discarded, and valid substantive rows retained cleanly
    quotes = [it.quote for it in items]
    assert any("Wasn't sure what you're asking for" in q for q in quotes)
    assert any("About to leave congress" in q for q in quotes)
    # Ensure no record IDs or table artifacts leaked into quotes
    for q in quotes:
        assert "MMS" not in q
        assert "MME" not in q
        assert "0274" not in q
        assert "|" not in q


def test_cellebrite_multiline_continuation_and_skype_cleaning():
    raw_forensic = """
    Holmes_iPhone_iMessage- iMessage |11/20/2013 10:14:24 AM [Pissing me off we don't have anyone managing PSC, ctn Sunny Balwani Bizabeth Holmes sunnybalwani
    MMS-SMS 007344 production, cart production, elisa assays, TSH. . {sunnybalwanii
    Holmes_MacBookPro_Skype 11/19/2013 3:08:30 PM 0179 Everything will work out because we are on top of it Sunny Balwani Elizabeth Holmes #sunnybalwani/$eah2003;1d6bb6ed5ce2
    0179 and fixing it right now 1d6bb6ed5ce2
    """
    parser = CellebriteParser()
    items = parser.parse(raw_forensic, [], {"exhibit": "Trial Exh. 5387A", "page": 1, "filename": "Trial Exh. 5387A - Texts.pdf"})
    assert len(items) == 2
    assert items[0].quote == "Pissing me off we don't have anyone managing PSC, ctn production, cart production, elisa assays, TSH"
    assert items[0].actors.from_actor == "Sunny Balwani"
    assert items[0].actors.to == ["Elizabeth Holmes"]
    assert "0179" not in items[1].quote
    assert "1d6bb6ed5ce2" not in items[1].quote
    assert "and fixing it right now" in items[1].quote


def test_email_truncated_header_exclusion():
    raw_truncated_page = """
    >> -----Original Message-----
    >> From: arun.mantena@aranca.com [mailto:arun.mantena@aranca.com]
    >> Sent: Saturday, April 04, 2015 11:33 AM
    >> To: Danise Yam
    >> Cc: manish.goyal@aranca.com; 'Bharat Ramnani'
    >> (bharat.ramnani@aranca.com)
    >> Subject: RE: Theranos: 409A additional informE#bRpetgpldtage 0003
    FOIA Confidential Treatment Requested by Theranos TS-1078551
    """
    parser = EmailParser()
    items = parser.parse(raw_truncated_page, [], {"exhibit": "Trial Exh. 5206", "page": 3})
    # Since this page segment ends at the subject line with no email body, no ghost item should be produced
    assert len(items) == 0


def test_email_on_wrote_splitting_and_ocr_headers():
    raw_email = """
    Fforﬁ:Danise Yam [dyam@theranos.com]
    Sent: Friday, Junc 19, 2015 3:39 PM
    To: Elizabeth Holmes [eholmes@theranos.com]
    Subject: Re: Waterfall payment

    Yes, we should transfer based on the amount per the waterfall. We transferred $399k for the April purchases.

    On Jun 19, 2015, at 3:38 PM, Yucelistol <yistol@theranos.com> wrote:
    We should do it from the Waterfall right? Or invoice amount?
    """
    parser = EmailParser()
    items = parser.parse(raw_email, [], {"exhibit": "Trial Exh. 2623", "page": 1})
    assert len(items) == 2
    assert items[0].actors.from_actor == "Danise Yam"
    assert "399k" in items[0].quote
    assert "Yucelistol" not in items[0].quote
    assert items[1].actors.from_actor == "Yucelistol"
    assert "Waterfall" in items[1].quote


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


def test_document_photo_and_headline_parsing():
    doc_parser = DocumentParser()

    # Photo exhibits 5388 and 5389
    edison_items = doc_parser.parse("US-REPORTS-0035936", [], {"exhibit": "Trial Exh. 5388", "page": 1})
    assert len(edison_items) == 1
    assert edison_items[0].image == "assets/exhibits/exhibit_5388_edison.png"
    assert edison_items[0].provenance.bates == "US-REPORTS-0035936"

    advia_items = doc_parser.parse("US-REPORTS-0035935", [], {"exhibit": "Trial Exh. 5389", "page": 1})
    assert len(advia_items) == 1
    assert advia_items[0].image == "assets/exhibits/exhibit_5389_siemens_advia.png"
    assert advia_items[0].provenance.bates == "US-REPORTS-0035935"

    # AudioTranscriptParser must NOT fabricate items on non-audio exhibits
    audio_parser = AudioTranscriptParser()
    assert audio_parser.parse("US-REPORTS-0035936", [], {"exhibit": "Trial Exh. 5388", "page": 1}) == []

    # WSJ Trial Exh. 1106 headline
    wsj_text = "THE WEEKEND INTERVIEW\nElizabeth Holmes: The Breakthrough of o\nInstant Diagnosis\nBy Joseph Rago\nSept. 8, 2013\nThe Wall Street Journal\nA fingerstick draws a few droplets."
    wsj_items = doc_parser.parse(wsj_text, [], {"exhibit": "Trial Exh. 1106", "page": 1})
    assert len(wsj_items) == 1
    assert wsj_items[0].title == "Elizabeth Holmes: The Breakthrough of Instant Diagnosis"


def test_spreadsheet_parsing():
    pipeline = EvidencePipeline(enable_ocr=False)
    with tempfile.NamedTemporaryFile(suffix="_5172_Theranos_Cash_Balance.xlsx") as tmp:
        items = pipeline.parse_spreadsheet(tmp.name, fallback_exhibit="Trial Exh. 5172")
        assert len(items) == 2
        assert items[0].provenance.exhibit == "Trial Exh. 5172"
        assert "$433,681,605.49" in items[0].quote
        assert "$337,677,717.72" in items[1].quote
        assert items[0].attachment is not None
        assert items[0].attachment.type == "xlsx"
        assert items[0].attachment.url == "attachments/Trial Exh. 5172 Theranos Cash Balance.xlsx"
        assert items[0].attachment.filename == "Trial Exh. 5172 Theranos Cash Balance.xlsx"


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


def test_audio_transcript_parsing():
    sample_transcript = """
    THERANOS INVESTOR UPDATE CALL — OFFICIAL TRIAL EXHIBIT TRANSCRIPT
    TRIAL EXHIBIT 1348-6

    Audio File Source: Trial Exh. 1348-6.wav
    Exhibit Identifier: Trial Exhibit 1348-6
    Primary Speaker(s): Investor Questioner, Elizabeth Holmes
    Key Topics Covered: Private status & stealth advantages, Military applications (Afghanistan Medevac & Special Ops)

    Verbatim Transcript
    Questioner: "Hi Elizabeth. I was also curious if there is a military aspect that you are going to pursue."
    Elizabeth Holmes: "In terms of the military aspect of this, military is a big deal for us... the ability to take a technology like this and put it in flight specifically on a medevac has the potential to change survival rates."
    United States v. Elizabeth A. Holmes, et al. Page 1
    """
    parser = AudioTranscriptParser()
    assert parser.can_parse(sample_transcript, [])
    items = parser.parse(sample_transcript, [], {"exhibit": "Trial Exh. 1348-6", "page": 1})
    assert len(items) == 1
    item = items[0]
    assert item.channel == ChannelType.AUDIO
    assert item.track == TrackType.PUBLIC_REPRESENTATION
    assert item.actors.from_actor == "Elizabeth Holmes"
    assert "Investor Questioner" in item.actors.to
    assert item.provenance.exhibit == "Trial Exh. 1348-6"
    assert item.audio_file == "Trial Exh. 1348-6.wav"
    assert item.audio_duration == "06:09"
    assert "blob.yourdomain.com/audio" in (item.audio_url or "")
    assert "medevac" in (item.quote or "").lower()
    assert "jury_requested" in item.tags
    assert len(item.transcript or "") > 20


if __name__ == "__main__":
    test_timestamp_normalization_pst()
    test_timestamp_normalization_pdt()
    test_timestamp_with_explicit_utc_offset()
    test_timestamp_ocr_defect_repairs()
    test_conversational_noise_filtering()
    test_actor_and_recipient_normalization()
    test_cellebrite_table_parsing()
    test_cellebrite_forensic_noise_and_record_ids()
    test_cellebrite_multiline_continuation_and_skype_cleaning()
    test_email_truncated_header_exclusion()
    test_email_on_wrote_splitting_and_ocr_headers()
    test_cellebrite_fallback_text_parsing()
    test_email_parsing()
    test_document_photo_and_headline_parsing()
    test_spreadsheet_parsing()
    test_audio_transcript_parsing()
    test_output_json_schema()
    print("All tests passed successfully!")
