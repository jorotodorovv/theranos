import { DEFAULT_BLOB_BASE_URL, resolveBlobUrl } from "./blob";
import type { TagCatalogItem } from "../types";

export interface TranscriptTurn {
  speaker: string;
  paragraphs: string[];
}

export const ACTOR_DISPLAY_OVERRIDES: Record<string, string> = {
  "donald tschirhart": "Dr. Donald Tschirhart",
  "kingshuk das": "Dr. Kingshuk Das",
  "adam rosendorff": "Dr. Adam Rosendorff",
  "ramesh sunny balwani": "Sunny Balwani",
  "ramesh balwani": "Sunny Balwani",
  "uyen": "Uyen Do",
  "tiffany": "Tiffany Zhou",
  "jamie": "Jamie Liu",
  "erika": "Erika Cheung",
  "sharada": "Sharada Sivaraman",
  "ran": "Ran Hu",
};

const runtimeActorOverrides: Record<string, string> = { ...ACTOR_DISPLAY_OVERRIDES };

export function cleanActorName(rawName: string): string {
  if (!rawName) return "Unknown";
  const trimmed = rawName.trim();
  const lower = trimmed.toLowerCase();
  if (lower in runtimeActorOverrides) {
    return runtimeActorOverrides[lower];
  }
  if (/tschirhart/i.test(trimmed)) {
    return "Dr. Donald Tschirhart";
  }
  return trimmed;
}

export function cleanRecipientList(rawTo: string[]): string[] {
  const result: string[] = [];
  const seen = new Set<string>();

  for (const entry of rawTo) {
    if (!entry) continue;
    const parts =
      entry.includes(",") && !/,\s*inc\.?$/i.test(entry.trim())
        ? entry.split(",")
        : [entry];

    for (const part of parts) {
      const cleaned = cleanActorName(part);
      const key = cleaned.toLowerCase();
      if (cleaned && cleaned !== "Unknown" && !seen.has(key)) {
        seen.add(key);
        result.push(cleaned);
      }
    }
  }

  return result;
}

export function cleanEvidenceTitle(
  rawTitle: string,
  _channel?: string,
  _exhibit?: string
): string {
  if (!rawTitle) return "Admitted Trial Exhibit";
  return rawTitle.trim().replace(/\s+&\s*$/, "");
}

export function cleanEvidenceQuote(
  rawQuote: string | null | undefined,
  _channel?: string
): string | null {
  if (!rawQuote) return null;
  const q = rawQuote
    .trim()
    .replace(/<ss\s+type="smile">[^<]*<\/ss>/gi, "\ud83d\ude42")
    .replace(/\s{2,}/g, " ")
    .trim();
  return q || null;
}

export const HIDDEN_REDUNDANT_TAGS = new Set([
  "imessage",
  "email",
  "document",
  "news",
  "audio",
  "recording",
  "trial_exhibit",
]);

export const TAG_LABELS: Record<string, string> = {
  "fda": "FDA",
  "cms": "CMS",
  "clia": "CLIA",
  "gsk": "GSK",
  "pfizer": "Pfizer",
  "walgreens": "Walgreens",
  "safeway": "Safeway",
  "normandy": "Normandy Lab",
  "siemens": "Siemens",
  "advia": "ADVIA",
  "edison": "Edison Device",
  "minilab": "miniLab",
  "qc-failure": "QC Failure",
  "accuracy-issues": "Accuracy Issues",
  "fingerstick-claims": "Fingerstick Claims",
  "proficiency-testing": "Proficiency Testing",
  "personal-relationship": "Personal Relationship",
  "dilution": "Sample Dilution",
  "valuation": "409A / Valuation",
  "investors": "Investors",
  "investor_call": "Investor Call",
  "dec_2013_call": "Dec 2013 Call",
  "jury_requested": "Jury Replay Request",
  "7_billion": "$7B Valuation",
  "75_share_price": "$75/Share",
  "share_price": "Share Price",
  "series_b": "Series B",
  "equity_raise": "Equity Raise",
  "stealth_mode": "Stealth Mode",
  "special_ops": "Special Ops",
  "medevac": "Medevac Claims",
  "afghanistan": "Afghanistan",
  "david_boies": "David Boies",
  "medicare": "Medicare",
  "lab_variance": "Lab Variance",
  "early_detection": "Early Detection",
  "microsampling": "Micro-Sampling",
  "board": "Board of Directors",
  "audit": "Audit",
  "skype": "Skype Log",
};

const runtimeTagLabels: Record<string, string> = { ...TAG_LABELS };
const runtimeHiddenTags = new Set<string>(HIDDEN_REDUNDANT_TAGS);

export function hydrateFormattersFromDb(options: {
  aliases?: Record<string, string>;
  tags?: TagCatalogItem[];
}): void {
  if (options.aliases) {
    for (const [aliasKey, canonicalName] of Object.entries(options.aliases)) {
      if (aliasKey && canonicalName) {
        runtimeActorOverrides[aliasKey.toLowerCase()] = canonicalName;
      }
    }
  }
  if (options.tags && options.tags.length > 0) {
    for (const t of options.tags) {
      const key = t.tag.toLowerCase();
      if (t.label) {
        runtimeTagLabels[key] = t.label;
      }
      if (t.isHidden) {
        runtimeHiddenTags.add(key);
      } else {
        runtimeHiddenTags.delete(key);
      }
    }
  }
}

export function formatTagLabel(tag: string): string {
  const lower = tag.toLowerCase();
  if (lower in runtimeTagLabels) return runtimeTagLabels[lower];
  return tag
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function filterDisplayTags(tags: string[] | undefined): string[] {
  if (!tags || tags.length === 0) return [];
  return tags.filter((t) => !runtimeHiddenTags.has(t.toLowerCase()));
}

function unwrapTranscriptParagraphs(rawBlock: string): string[] {
  const cleaned = rawBlock.trim().replace(/^["\u201c]+|["\u201d]+$/g, "");
  const rawChunks = cleaned.split(/\n\s*\n+/);
  const paragraphs: string[] = [];

  for (const chunk of rawChunks) {
    const lines = chunk
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;

    let currentPara = lines[0];
    for (let i = 1; i < lines.length; i++) {
      const prevLine = lines[i - 1];
      const currLine = lines[i];
      const prevEndsSentence = /[.?!]["']?$/.test(prevLine);
      const isParagraphTransition =
        prevEndsSentence &&
        (prevLine.length < 78 ||
          /^(And so|And as|In addition|Uh the retail|But as we|And because|And there are)/i.test(currLine));

      if (isParagraphTransition) {
        paragraphs.push(currentPara.replace(/^["\u201c]+|["\u201d]+$/g, "").trim());
        currentPara = currLine;
      } else {
        currentPara += " " + currLine;
      }
    }
    if (currentPara) {
      paragraphs.push(currentPara.replace(/^["\u201c]+|["\u201d]+$/g, "").trim());
    }
  }

  return paragraphs.filter(Boolean);
}

export function parseTranscriptTurns(
  transcript: string | undefined,
  defaultSpeaker = "Elizabeth Holmes"
): TranscriptTurn[] {
  if (!transcript || !transcript.trim()) return [];

  // Match standard courtroom transcript speaker tags e.g. "Elizabeth Holmes:", "Roger Parloff:", "Speaker 1:", "Questioner:"
  const speakerPattern =
    /(?:^|\n)\s*([A-Z][A-Za-z0-9\s./\u2013\u2014'-]{1,40}?)\s*:\s*/g;

  const matches = Array.from(transcript.matchAll(speakerPattern));
  if (matches.length === 0) {
    return [
      {
        speaker: defaultSpeaker,
        paragraphs: unwrapTranscriptParagraphs(transcript),
      },
    ];
  }

  const turns: TranscriptTurn[] = [];
  const firstIdx = matches[0].index ?? 0;
  if (firstIdx > 0) {
    const leadingText = transcript.slice(0, firstIdx).trim();
    if (leadingText) {
      turns.push({
        speaker: defaultSpeaker,
        paragraphs: unwrapTranscriptParagraphs(leadingText),
      });
    }
  }

  for (let i = 0; i < matches.length; i++) {
    const match = matches[i];
    let rawSpeaker = match[1].trim();
    if (/^Questioner$/i.test(rawSpeaker)) {
      rawSpeaker = "Investor Questioner";
    } else if (/Operator\s*\/\s*Elizabeth Holmes/i.test(rawSpeaker)) {
      rawSpeaker = "Investor / Operator";
    } else if (/^Speaker 1$/i.test(rawSpeaker)) {
      rawSpeaker = "Investigative Journalist";
    } else if (/^Speaker 2$/i.test(rawSpeaker)) {
      rawSpeaker = "Elizabeth Holmes";
    }

    const contentStart = (match.index ?? 0) + match[0].length;
    const contentEnd =
      i + 1 < matches.length ? (matches[i + 1].index ?? transcript.length) : transcript.length;
    const block = transcript.slice(contentStart, contentEnd).trim();
    const paragraphs = unwrapTranscriptParagraphs(block);

    if (paragraphs.length > 0) {
      const prevTurn = turns[turns.length - 1];
      if (prevTurn && prevTurn.speaker === rawSpeaker) {
        prevTurn.paragraphs.push(...paragraphs);
      } else {
        turns.push({
          speaker: rawSpeaker,
          paragraphs,
        });
      }
    }
  }

  return turns;
}

export const EXHIBITS_WITHOUT_COURT_PDF = new Set([
  '07753 Attachment 1',
  '07753 Attachment 2',
  'Trial Exh. 0578 Email Attachment',
  'Trial Exh. 4093',
  'Trial Exh. 5172',
]);

/**
 * Determines whether an official courtroom exhibit PDF is available and applicable.
 * Exhibits without court PDFs (such as raw native spreadsheets with no PDF filing)
 * return false so the UI omits broken PDF inspection buttons.
 */
export function isExhibitPdfApplicable(options: {
  exhibit?: string | null;
  filename?: string | null;
  has_pdf?: boolean;
  hasPdf?: boolean;
  pdf_filename?: string | null;
  attachment?: { filename?: string; type?: string | null } | null;
  channel?: string | null;
}): boolean {
  if (options.has_pdf === false || options.hasPdf === false) return false;
  if (options.has_pdf === true || options.hasPdf === true) return true;

  if (options.pdf_filename === null && options.filename && !options.filename.toLowerCase().endsWith('.pdf')) {
    return false;
  }

  const rawExhibit = (options.exhibit || '').trim();
  if (EXHIBITS_WITHOUT_COURT_PDF.has(rawExhibit)) {
    return false;
  }

  const norm = rawExhibit.replace(/\s+/g, ' ').toLowerCase();
  for (const noPdf of EXHIBITS_WITHOUT_COURT_PDF) {
    if (norm === noPdf.toLowerCase()) {
      return false;
    }
  }

  return true;
}

export function resolveBlobUrls(options: {
  exhibit: string;
  page?: number | null;
  baseUrl?: string;
  audioFile?: string | null;
  audioUrl?: string | null;
  filename?: string | null;
  hasPdf?: boolean;
  has_pdf?: boolean;
  pdf_filename?: string | null;
}) {
  const {
    exhibit,
    page,
    baseUrl,
    audioFile,
    audioUrl,
    filename,
    hasPdf: optHasPdf,
    has_pdf: optHasPdfSnake,
    pdf_filename,
  } = options;
  const rawBase = baseUrl || DEFAULT_BLOB_BASE_URL;
  const normalizedBase = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;

  const pdfExhibitName =
    exhibit === 'Trial Exh. 1349-1' ? 'Trial Exh. 1349 -1' : exhibit;

  const isAttachment =
    Boolean(filename) &&
    /attachment|part\s*2/i.test(filename!) &&
    !/email\s+(?:and|&)/i.test(filename!);

  let pdfFilename: string;
  if (isAttachment && pdfExhibitName) {
    // Avoid double-appending 'Attachment' if the exhibit name already includes it
    if (/attachment/i.test(pdfExhibitName)) {
      pdfFilename = `${pdfExhibitName}.pdf`;
    } else {
      pdfFilename = `${pdfExhibitName} Attachment.pdf`;
    }
  } else if (pdfExhibitName) {
    pdfFilename = `${pdfExhibitName}.pdf`;
  } else if (filename && filename.toLowerCase().endsWith('.pdf')) {
    pdfFilename = filename;
  } else {
    pdfFilename = `${pdfExhibitName}.pdf`;
  }

  const pdfPath = encodeURIComponent(pdfFilename);

  const blobPdfUrl = `${normalizedBase}${pdfPath}#page=${page || 1}`;

  let resolvedAudioTarget = '';
  if (audioUrl) {
    resolvedAudioTarget = audioUrl;
  } else if (audioFile) {
    const clean = audioFile.replace(/^\/+/, '');
    resolvedAudioTarget = clean.startsWith('audio/') ? clean : `audio/${clean}`;
  } else {
    const defaultName = exhibit === 'Trial Exh. 1349-1' ? 'Trial Exh. 1349 -1.wav' : `${exhibit}.wav`;
    resolvedAudioTarget = `audio/${defaultName}`;
  }

  const blobAudioUrl = resolveBlobUrl(resolvedAudioTarget, normalizedBase);

  const hasPdf = isExhibitPdfApplicable({
    exhibit,
    filename,
    has_pdf: optHasPdf ?? optHasPdfSnake,
    pdf_filename,
  });

  return {
    normalizedBase,
    blobPdfUrl,
    blobAudioUrl,
    hasPdf,
  };
}
