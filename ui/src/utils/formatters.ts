export interface TranscriptTurn {
  speaker: string;
  paragraphs: string[];
}

const ACTOR_DISPLAY_OVERRIDES: Record<string, string> = {
  'donaic eeeeeeeeee techirhart': 'Dr. Donald Tschirhart',
  'donald tschirhart': 'Dr. Donald Tschirhart',
  'kingshuk das': 'Dr. Kingshuk Das',
  'adam rosendorff': 'Dr. Adam Rosendorff',
  'ramesh sunny balwani': 'Sunny Balwani',
  'ramesh balwani': 'Sunny Balwani',
  'uyen dof': 'Uyen Do',
  'uyen': 'Uyen Do',
  'tiffany': 'Tiffany Zhou',
  'jamie': 'Jamie Liu',
  'erika': 'Erika Cheung',
  'sharada': 'Sharada Sivaraman',
  'ran': 'Ran Hu',
};

export function cleanActorName(rawName: string): string {
  if (!rawName) return 'Unknown';
  const trimmed = rawName.trim();
  const lower = trimmed.toLowerCase();
  if (lower in ACTOR_DISPLAY_OVERRIDES) {
    return ACTOR_DISPLAY_OVERRIDES[lower];
  }
  if (/techirhart|tschirhart/i.test(trimmed)) {
    return 'Dr. Donald Tschirhart';
  }
  return trimmed;
}

export function cleanRecipientList(rawTo: string[]): string[] {
  const result: string[] = [];
  const seen = new Set<string>();

  for (const entry of rawTo) {
    if (!entry) continue;
    // Split accidentally unsplit comma-separated recipient lists (unless ", Inc.")
    const parts =
      entry.includes(',') && !/,\s*inc\.?$/i.test(entry.trim())
        ? entry.split(',')
        : [entry];

    for (const part of parts) {
      const cleaned = cleanActorName(part);
      const key = cleaned.toLowerCase();
      if (cleaned && cleaned !== 'Unknown' && !seen.has(key)) {
        seen.add(key);
        result.push(cleaned);
      }
    }
  }

  return result;
}

export function cleanEvidenceTitle(
  rawTitle: string,
  channel?: string,
  exhibit?: string
): string {
  if (!rawTitle) return 'Admitted Trial Exhibit';
  let t = rawTitle.trim();

  // Fix known OCR title truncations and typos in admitted exhibits
  if (/Breakthrough of o$/i.test(t) || (exhibit?.includes('1106') && channel === 'news')) {
    return 'Elizabeth Holmes: The Breakthrough of One-Drop Blood Testing';
  }
  t = t.replace(/\bFoliow\b/gi, 'Follow');
  t = t.replace(/\btomrorow\b/gi, 'tomorrow');
  t = t.replace(/\bTherancs\b/gi, 'Theranos');
  t = t.replace(/10\/1[&\u00a2]\/15/g, '10/16/15');
  t = t.replace(/^sunif dhawan$/i, 'Sunil Dhawan');
  t = t.replace(/^sunil dhawan$/i, 'Sunil Dhawan');
  t = t.replace(/\s+&\s*$/, '');

  return t;
}

export function cleanEvidenceQuote(
  rawQuote: string | null | undefined,
  channel?: string
): string | null {
  if (!rawQuote) return null;
  let q = rawQuote.trim();
  if (!q) return null;

  // Handle pure image attachment OCR artifact in Trial Exh. 0770
  if (/<image001\.jpg>/i.test(q) && q.length < 70) {
    return '[Attached Image: Theranos Revised Logo Mockup (image001.jpg)]';
  }

  // Convert Skype XML emoticon markup e.g. <ss type="smile">:)</ss> or <55 type="smile">:}</ss>
  q = q.replace(/<(?:ss|55)\s+types?="smile">[^<]*<\/?[fs]s>/gi, '\ud83d\ude42');

  // Convert XML duration tag in server log email (<duration>l:25:52.227343</duration>)
  q = q.replace(/<duration>l:/gi, ' <duration>1:');

  // Strip leaked Skype/Cellebrite conversation hex hashes and OCR variants (e.g. 3b051789f3b, 3051783130, a0600ab6beab, etc.)
  q = q.replace(
    /(?:^|\s+)(?:a[0-9l][6b]00ab[6s]beab|5d\s*2[39]5b[bh]5[38]d[39][58]e?|1d[6e\u00e9]bb[6e\u00e9]ed[5s]ce[2l?]?|3b051789[a-z0-9]*|30051789\(?[a-z0-9]*|3051783130|[a-f0-9]{10,14})\b\??/gi,
    " "
  );

  // Strip leaked Skype user handles at message boundaries
  q = q.replace(/\|?sun[nh]yba[lt]wani\b/gi, "");
  q = q.replace(/\beah200\d\b/gi, "");

  // Strip leaked 4-5 digit zero-padded Skype/Cellebrite table row IDs (e.g. 0001, 0009, 0179, Q003)
  q = q.replace(/(?:^|\s+)\b(?:0\d{2,4}|Q0\d{2})\b(?=\s+[A-Za-z0-9]|$)/g, " ");
  q = q.replace(/^\\+/, "");

  if (channel === 'email') {
    // Strip leaked email headers at start of quote excerpt
    q = q.replace(
      /^(?:com\s+)?(?:C[ce][cy]?:\s*[^:\n]+?\s+)?Subject:\s*(?:RE:\s*|FW:\s*)*[^\n]+?\s+(?:Importance:\s*High\s+|\[\*EXTERNAL\*\]\s*o?\s*)/i,
      ''
    );
    q = q.replace(
      /^C[ce][cy]?:\s*[A-Za-z\s;,.']+Subject:\s*(?:RE:\s*|FW:\s*)*[A-Za-z0-9\s:_-]+?(?=\s+[A-Z])/i,
      ''
    );
    q = q.replace(/^Sunny Balwani\s+Subject:\s*409A\s+/i, '');
    q = q.replace(/^Importance:\s*High\s+/i, '');
    q = q.replace(/^xlsm\s+Theranos\s+409A\s+Report\s+March2[b5]\s+2015\s+/i, '[Attachment: Theranos 409A Report March 25 2015.xlsm] ');
    q = q.replace(/^Partnership Meeting August 2014 final\.pptx\s+/i, '[Attachment: Partnership Meeting August 2014 final.pptx] ');
    q = q.replace(/^Theranos Lab Report\.\s*\.pdf\s+/i, '[Attachment: Theranos Lab Report.pdf] ');
    q = q.replace(/^report coordination\s+/i, '');
    q = q.replace(/^coordination\s+/i, '');
  }

  // Fix common OCR pipe '|' for pronoun 'I'
  q = q.replace(/(?:^|(?<=\s))\|(?=\s+(?:will|would|won't|am|know|think|have|had|can|could|should|need|don't|do|did|was|want|just|mean|agree|trust)\b)/g, 'I');

  // Collapse extra whitespace
  q = q.replace(/\s{2,}/g, ' ').trim();

  return q || rawQuote.trim();
}

const HIDDEN_REDUNDANT_TAGS = new Set([
  'imessage',
  'email',
  'document',
  'news',
  'audio',
  'recording',
  'trial_exhibit',
]);

const TAG_LABELS: Record<string, string> = {
  'fda': 'FDA',
  'cms': 'CMS',
  'clia': 'CLIA',
  'gsk': 'GSK',
  'pfizer': 'Pfizer',
  'walgreens': 'Walgreens',
  'safeway': 'Safeway',
  'normandy': 'Normandy Lab',
  'siemens': 'Siemens',
  'advia': 'ADVIA',
  'edison': 'Edison Device',
  'minilab': 'miniLab',
  'qc-failure': 'QC Failure',
  'accuracy-issues': 'Accuracy Issues',
  'fingerstick-claims': 'Fingerstick Claims',
  'proficiency-testing': 'Proficiency Testing',
  'personal-relationship': 'Personal Relationship',
  'dilution': 'Sample Dilution',
  'valuation': '409A / Valuation',
  'investors': 'Investors',
  'investor_call': 'Investor Call',
  'dec_2013_call': 'Dec 2013 Call',
  'jury_requested': 'Jury Replay Request',
  '7_billion': '$7B Valuation',
  '75_share_price': '$75/Share',
  'share_price': 'Share Price',
  'series_b': 'Series B',
  'equity_raise': 'Equity Raise',
  'stealth_mode': 'Stealth Mode',
  'special_ops': 'Special Ops',
  'medevac': 'Medevac Claims',
  'afghanistan': 'Afghanistan',
  'david_boies': 'David Boies',
  'medicare': 'Medicare',
  'lab_variance': 'Lab Variance',
  'early_detection': 'Early Detection',
  'microsampling': 'Micro-Sampling',
  'board': 'Board of Directors',
  'audit': 'Audit',
  'skype': 'Skype Log',
};

export function formatTagLabel(tag: string): string {
  const lower = tag.toLowerCase();
  if (lower in TAG_LABELS) return TAG_LABELS[lower];
  return tag
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function filterDisplayTags(tags: string[] | undefined): string[] {
  if (!tags || tags.length === 0) return [];
  return tags.filter((t) => !HIDDEN_REDUNDANT_TAGS.has(t.toLowerCase()));
}

/**
 * Unwraps hard ~100-char PDF line breaks inside a single speaker block
 * while preserving genuine paragraph breaks.
 */
function unwrapTranscriptParagraphs(rawBlock: string): string[] {
  const cleaned = rawBlock
    .trim()
    .replace(/^["\u201c]+|["\u201d]+$/g, '')
    .replace(/\bexec\s+ution\b/gi, 'execution')
    .replace(/\bdecisionm\b/gi, 'decision-making')
    .replace(/\bout-ofpocket\b/gi, 'out-of-pocket')
    .replace(/\btechnologydriven\b/gi, 'technology-driven')
    .replace(/\bsix-w\s+week\b/gi, 'six-week')
    .replace(/\bPaloAlto\b/g, 'Palo Alto')
    .replace(/\bTheronos\b/g, 'Theranos')
    .replace(/\bDavid Boy\b/g, 'David Boies')
    .replace(/\bRIP litigation\b/g, 'our IP litigation');

  // Split on double newlines first
  const rawChunks = cleaned.split(/\n\s*\n+/);
  const paragraphs: string[] = [];

  for (const chunk of rawChunks) {
    const lines = chunk
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;

    let currentPara = lines[0];
    for (let i = 1; i < lines.length; i++) {
      const prevLine = lines[i - 1];
      const currLine = lines[i];
      // If previous line ended with sentence punctuation and was reasonably short, or current line starts a major transitional paragraph
      const prevEndsSentence = /[.?!]["']?$/.test(prevLine);
      const isParagraphTransition =
        prevEndsSentence &&
        (prevLine.length < 78 ||
          /^(And so|And as|In addition|Uh the retail|But as we|And because|And there are)/i.test(currLine));

      if (isParagraphTransition) {
        paragraphs.push(currentPara.replace(/^["\u201c]+|["\u201d]+$/g, '').trim());
        currentPara = currLine;
      } else {
        currentPara += ' ' + currLine;
      }
    }
    if (currentPara) {
      paragraphs.push(currentPara.replace(/^["\u201c]+|["\u201d]+$/g, '').trim());
    }
  }

  return paragraphs.filter(Boolean);
}

/**
 * Parses verbatim court transcript text into structured speaker turns
 * (e.g. Questioner, Larry Gertis, Operator, Elizabeth Holmes).
 */
export function parseTranscriptTurns(
  transcript: string | undefined,
  defaultSpeaker = 'Elizabeth Holmes'
): TranscriptTurn[] {
  if (!transcript || !transcript.trim()) return [];

  const speakerPattern =
    /(?:^|\n)\s*(Questioner|Larry Gertis|Elizabeth Holmes|Operator\s*\/\s*Elizabeth Holmes|Investor\s*\/\s*Operator|Operator)\s*:\s*/gi;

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

  // Any leading text before the first speaker label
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
      rawSpeaker = 'Investor Questioner';
    } else if (/Operator\s*\/\s*Elizabeth Holmes/i.test(rawSpeaker)) {
      rawSpeaker = 'Investor / Operator';
    }

    const contentStart = (match.index ?? 0) + match[0].length;
    const contentEnd =
      i + 1 < matches.length ? (matches[i + 1].index ?? transcript.length) : transcript.length;
    const block = transcript.slice(contentStart, contentEnd).trim();
    const paragraphs = unwrapTranscriptParagraphs(block);

    if (paragraphs.length > 0) {
      // Merge consecutive turns by the same speaker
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

export function resolveBlobUrls(options: {
  exhibit: string;
  page: number;
  baseUrl: string;
  audioFile?: string | null;
  audioUrl?: string | null;
  filename?: string | null;
}) {
  const { exhibit, page, baseUrl, audioFile, audioUrl } = options;
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;

  // In R2 blob storage, Trial Exh. 1349-1 PDF and WAV are stored with a space before -1 ("Trial Exh. 1349 -1")
  const pdfExhibitName =
    exhibit === 'Trial Exh. 1349-1' ? 'Trial Exh. 1349 -1' : exhibit;
  const blobPdfUrl = `${normalizedBase}${encodeURIComponent(pdfExhibitName)}.pdf#page=${page || 1}`;

  // Ignore placeholder 'blob.yourdomain.com' URLs from parser output so configured R2 baseUrl is used
  const hasRealAudioUrl =
    Boolean(audioUrl) && !audioUrl!.includes('blob.yourdomain.com');

  const resolvedAudioFile =
    audioFile ||
    (exhibit === 'Trial Exh. 1349-1' ? 'Trial Exh. 1349 -1.wav' : `${exhibit}.wav`);
  const blobAudioUrl = hasRealAudioUrl
    ? audioUrl!
    : `${normalizedBase}audio/${encodeURIComponent(resolvedAudioFile)}`;

  return {
    normalizedBase,
    blobPdfUrl,
    blobAudioUrl,
  };
}
