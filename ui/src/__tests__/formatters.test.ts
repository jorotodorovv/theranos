import { describe, expect, test } from "bun:test";
import {
  cleanActorName,
  cleanRecipientList,
  cleanEvidenceTitle,
  cleanEvidenceQuote,
  formatTagLabel,
  filterDisplayTags,
  parseTranscriptTurns,
  resolveBlobUrls,
  isExhibitPdfApplicable,
  EXHIBITS_WITHOUT_COURT_PDF,
} from "../utils/formatters";
import { DEFAULT_BLOB_BASE_URL } from "../utils/blob";

describe("cleanActorName", () => {
  test("normalizes known actor display overrides", () => {
    expect(cleanActorName("ramesh sunny balwani")).toBe("Sunny Balwani");
    expect(cleanActorName("adam rosendorff")).toBe("Dr. Adam Rosendorff");
    expect(cleanActorName("kingshuk das")).toBe("Dr. Kingshuk Das");
    expect(cleanActorName("donald tschirhart")).toBe("Dr. Donald Tschirhart");
    expect(cleanActorName("erika")).toBe("Erika Cheung");
  });

  test("handles unknown names and empty inputs", () => {
    expect(cleanActorName("")).toBe("Unknown");
    expect(cleanActorName("Elizabeth Holmes")).toBe("Elizabeth Holmes");
  });

  test("does not duplicate Attachment in PDF filename if exhibit name already has Attachment", () => {
    const res = resolveBlobUrls({
      exhibit: "Trial Exh. 0578 Email Attachment",
      filename: "Trial Exh. 0578  Email Attachment.xlsx",
    });
    expect(res.blobPdfUrl).not.toContain("Attachment%20Attachment");
    expect(res.blobPdfUrl).toContain("Trial%20Exh.%200578%20Email%20Attachment.pdf");
    expect(res.hasPdf).toBe(false);
  });

  test("correctly reports hasPdf as false for exhibits without court PDF", () => {
    for (const noPdf of EXHIBITS_WITHOUT_COURT_PDF) {
      expect(isExhibitPdfApplicable({ exhibit: noPdf })).toBe(false);
      const res = resolveBlobUrls({ exhibit: noPdf });
      expect(res.hasPdf).toBe(false);
    }
  });

  test("respects explicit has_pdf flag", () => {
    expect(isExhibitPdfApplicable({ exhibit: "Trial Exh. 9999", has_pdf: false })).toBe(false);
    expect(isExhibitPdfApplicable({ exhibit: "Trial Exh. 4093", has_pdf: true })).toBe(true);
    const resFalse = resolveBlobUrls({ exhibit: "Trial Exh. 7403", has_pdf: false });
    expect(resFalse.hasPdf).toBe(false);
  });

  test("reports hasPdf as true for standard exhibits with courtroom PDFs", () => {
    expect(isExhibitPdfApplicable({ exhibit: "Trial Exh. 4176", filename: "4176 Spreadsheet Cover Page.pdf" })).toBe(true);
    expect(isExhibitPdfApplicable({ exhibit: "Trial Exh. 7746", filename: "Trial Exh. 7746 Photo.pdf" })).toBe(true);
  });
});

describe("parseTranscriptTurns", () => {
  test("returns empty array for empty or whitespace transcript", () => {
    expect(parseTranscriptTurns("")).toEqual([]);
    expect(parseTranscriptTurns("   \n\n  ")).toEqual([]);
  });

  test("parses courtroom transcripts with dynamic speaker tags", () => {
    const raw = `
Roger Parloff: Good morning Ms. Holmes. Can you explain the Edison device?
Elizabeth Holmes: The Edison device is capable of running hundreds of tests.
Craig Hall: That matches what we discussed earlier.
`;
    const turns = parseTranscriptTurns(raw);
    expect(turns.length).toBe(3);
    expect(turns[0].speaker).toBe("Roger Parloff");
    expect(turns[0].paragraphs[0]).toContain("Good morning Ms. Holmes");
    expect(turns[1].speaker).toBe("Elizabeth Holmes");
    expect(turns[1].paragraphs[0]).toContain("The Edison device is capable");
    expect(turns[2].speaker).toBe("Craig Hall");
    expect(turns[2].paragraphs[0]).toContain("matches what we discussed");
  });

  test("maps numbered speakers (Speaker 1 / Speaker 2) to interviewer and Elizabeth", () => {
    const raw = `
Speaker 1: When did you start Theranos?
Speaker 2: I dropped out of Stanford when I was nineteen.
`;
    const turns = parseTranscriptTurns(raw);
    expect(turns.length).toBe(2);
    expect(turns[0].speaker).toBe("Investigative Journalist");
    expect(turns[1].speaker).toBe("Elizabeth Holmes");
  });

  test("falls back to Elizabeth Holmes if no colon speaker tags are present", () => {
    const text = "This is a recording without structured speaker colons.";
    const turns = parseTranscriptTurns(text);
    expect(turns.length).toBe(1);
    expect(turns[0].speaker).toBe("Elizabeth Holmes");
    expect(turns[0].paragraphs[0]).toBe(text);
  });
});

describe("resolveBlobUrls", () => {
  test("resolves audio target against R2 blob storage", () => {
    const res = resolveBlobUrls({
      exhibit: "Trial Exh. 1348-1",
      audioFile: "audio/Trial Exh. 1348-1.wav",
    });
    expect(res.blobAudioUrl).toContain("audio/Trial%20Exh.%201348-1.wav");
    expect(res.blobPdfUrl).toContain("Trial%20Exh.%201348-1.pdf");
  });

  test("handles Trial Exh. 1349-1 special audio and pdf naming", () => {
    const res = resolveBlobUrls({
      exhibit: "Trial Exh. 1349-1",
    });
    expect(res.blobAudioUrl).toContain("audio/Trial%20Exh.%201349%20-1.wav");
    expect(res.blobPdfUrl).toContain("Trial%20Exh.%201349%20-1.pdf");
  });

  test("prepends audio/ prefix if missing on audioFile", () => {
    const res = resolveBlobUrls({
      exhibit: "Trial Exh. 0112",
      audioFile: "exhibit_112.wav",
    });
    expect(res.blobAudioUrl).toContain("audio/exhibit_112.wav");
  });

  test("falls back cleanly to DEFAULT_BLOB_BASE_URL", () => {
    expect(DEFAULT_BLOB_BASE_URL).toBe("/api/blob/");
    const res = resolveBlobUrls({
      exhibit: "Trial Exh. 0112",
    });
    expect(res.normalizedBase).toBe("/api/blob/");
  });
  test("resolves canonical exhibit PDF when filename has descriptive email or text suffix", () => {
    const res = resolveBlobUrls({
      exhibit: "Trial Exh. 7272",
      filename: "Trial Exh. 7272 Email.pdf",
    });
    expect(res.blobPdfUrl).toBe("/api/blob/Trial%20Exh.%207272.pdf#page=1");
  });

  test("resolves attachment exhibit PDF when filename is an attachment", () => {
    const res = resolveBlobUrls({
      exhibit: "Trial Exh. 0143",
      filename: "Trial Exh. 0143 Attachment.pdf",
    });
    expect(res.blobPdfUrl).toBe("/api/blob/Trial%20Exh.%200143%20Attachment.pdf#page=1");
  });
});


describe("cleanRecipientList", () => {
  test("splits comma-separated recipients and cleans actor names", () => {
    const recipients = cleanRecipientList([
      "ramesh sunny balwani, adam rosendorff",
      "erika",
    ]);
    expect(recipients).toEqual([
      "Sunny Balwani",
      "Dr. Adam Rosendorff",
      "Erika Cheung",
    ]);
  });

  test("deduplicates recipients case-insensitively", () => {
    const recipients = cleanRecipientList([
      "Sunny Balwani",
      "sunny balwani",
      "ramesh sunny balwani",
    ]);
    expect(recipients).toEqual(["Sunny Balwani"]);
  });

  test("does not split company names ending with Inc", () => {
    const recipients = cleanRecipientList(["Theranos, Inc."]);
    expect(recipients).toEqual(["Theranos, Inc."]);
  });

  test("ignores empty entries and unknown values", () => {
    const recipients = cleanRecipientList(["", "   "]);
    expect(recipients).toEqual([]);
  });
});

describe("cleanEvidenceTitle", () => {
  test("defaults to Admitted Trial Exhibit when raw title is empty", () => {
    expect(cleanEvidenceTitle("")).toBe("Admitted Trial Exhibit");
  });

  test("trims trailing ampersands from exhibit titles", () => {
    expect(cleanEvidenceTitle("Email Thread - Lab Operations & ")).toBe(
      "Email Thread - Lab Operations"
    );
    expect(cleanEvidenceTitle("Project Overview &")).toBe("Project Overview");
  });
});

describe("cleanEvidenceQuote", () => {
  test("returns null for null, undefined, or empty quotes", () => {
    expect(cleanEvidenceQuote(null)).toBeNull();
    expect(cleanEvidenceQuote(undefined)).toBeNull();
    expect(cleanEvidenceQuote("")).toBeNull();
    expect(cleanEvidenceQuote("   ")).toBeNull();
  });

  test("converts smile tags to smile emoji and normalizes whitespace", () => {
    const raw = 'Thanks for your help <ss type="smile">:-)</ss>   much appreciated!';
    expect(cleanEvidenceQuote(raw)).toBe(
      "Thanks for your help \ud83d\ude42 much appreciated!"
    );
  });
});

describe("formatTagLabel and filterDisplayTags", () => {
  test("formats recognized acronyms and proper tag labels", () => {
    expect(formatTagLabel("fda")).toBe("FDA");
    expect(formatTagLabel("cms")).toBe("CMS");
    expect(formatTagLabel("qc-failure")).toBe("QC Failure");
    expect(formatTagLabel("accuracy-issues")).toBe("Accuracy Issues");
    expect(formatTagLabel("edison")).toBe("Edison Device");
  });

  test("capitalizes custom tags by converting separators", () => {
    expect(formatTagLabel("lab_director")).toBe("Lab Director");
    expect(formatTagLabel("internal-audit")).toBe("Internal Audit");
  });

  test("filters out redundant category tags", () => {
    const tags = ["fda", "email", "qc-failure", "document", "recording"];
    expect(filterDisplayTags(tags)).toEqual(["fda", "qc-failure"]);
  });

  test("returns empty array for empty tag lists", () => {
    expect(filterDisplayTags([])).toEqual([]);
    expect(filterDisplayTags(undefined)).toEqual([]);
  });
});
