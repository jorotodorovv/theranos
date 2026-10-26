export interface ReceiptMessage {
  from: string;
  to?: string[];
  text: string;
  timestamp?: string;
  display_time?: string;
}

export interface ReceiptPayload {
  exhibit: string;
  page?: number;
  title?: string;
  quote?: string;
  from?: string;
  to?: string;
  timestamp?: string;
  channel?: 'imessage' | 'email' | 'document' | 'news';
  track?: 'private_reality' | 'public_representation' | 'regulatory';
  messages?: ReceiptMessage[];
}

export type ReceiptStyle = 'ios' | 'docket' | 'dark';
export type ReceiptRatio = '16:9' | '1:1';

interface WrapResult {
  lines: string[];
  lineHeight: number;
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let currentLine = '';

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    const testWidth = ctx.measureText(testLine).width;

    if (testWidth > maxWidth && currentLine) {
      lines.push(currentLine);
      currentLine = word;
    } else {
      currentLine = testLine;
    }
  }

  if (currentLine) {
    lines.push(currentLine);
  }

  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number | { tl: number; tr: number; br: number; bl: number }
) {
  ctx.beginPath();
  if (typeof r === 'number') {
    ctx.roundRect(x, y, w, h, r);
  } else {
    ctx.roundRect(x, y, w, h, [r.tl, r.tr, r.br, r.bl]);
  }
}

/**
 * Render the receipt onto an HTML5 Canvas at 2x Retina resolution.
 */
export function renderReceiptToCanvas(
  canvas: HTMLCanvasElement,
  payload: ReceiptPayload,
  style: ReceiptStyle,
  ratio: ReceiptRatio
): void {
  // Logical dimensions
  const logicalWidth = ratio === '16:9' ? 1200 : 1080;
  const logicalHeight = ratio === '16:9' ? 675 : 1080;
  const dpr = 2;

  canvas.width = logicalWidth * dpr;
  canvas.height = logicalHeight * dpr;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.scale(dpr, dpr);

  if (style === 'ios') {
    renderIosStyle(ctx, payload, logicalWidth, logicalHeight);
  } else if (style === 'docket') {
    renderDocketStyle(ctx, payload, logicalWidth, logicalHeight);
  } else {
    renderDarkCleanroomStyle(ctx, payload, logicalWidth, logicalHeight);
  }

  ctx.restore();
}

/**
 * Style 1: iOS Cellebrite Extraction (Authentic iMessage look on glass backdrop)
 */
function renderIosStyle(
  ctx: CanvasRenderingContext2D,
  payload: ReceiptPayload,
  width: number,
  height: number
) {
  // Outer ambient backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, '#0f172a');
  bgGrad.addColorStop(0.5, '#1e293b');
  bgGrad.addColorStop(1, '#090d16');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle cleanroom glow accents in background
  ctx.save();
  ctx.filter = 'blur(60px)';
  ctx.fillStyle = 'rgba(13, 148, 136, 0.15)'; // Teal glow
  ctx.beginPath();
  ctx.arc(width * 0.2, height * 0.2, 180, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(225, 29, 72, 0.12)'; // Rose glow
  ctx.beginPath();
  ctx.arc(width * 0.8, height * 0.8, 200, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Determine phone card container dimensions
  const cardWidth = Math.min(width - 80, 780);
  const cardHeight = height - 100;
  const cardX = (width - cardWidth) / 2;
  const cardY = 50;

  // Outer phone / modal shadow
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 35;
  ctx.shadowOffsetY = 15;

  // Phone body (white iOS frame)
  ctx.fillStyle = '#ffffff';
  drawRoundedRect(ctx, cardX, cardY, cardWidth, cardHeight, 36);
  ctx.fill();
  ctx.restore();

  // Subtle border around phone
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
  ctx.lineWidth = 1;
  drawRoundedRect(ctx, cardX, cardY, cardWidth, cardHeight, 36);
  ctx.stroke();

  // iOS Status Bar
  ctx.fillStyle = '#0f172a';
  ctx.font = '600 13px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
  ctx.fillText('9:41', cardX + 32, cardY + 28);

  // Dynamic Island
  const pillW = 100;
  const pillH = 22;
  ctx.fillStyle = '#000000';
  drawRoundedRect(ctx, cardX + (cardWidth - pillW) / 2, cardY + 14, pillW, pillH, 11);
  ctx.fill();

  // 5G & Battery icon on status bar
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 11px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
  ctx.fillText('5G', cardX + cardWidth - 62, cardY + 28);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(cardX + cardWidth - 42, cardY + 18, 18, 10);
  ctx.fillRect(cardX + cardWidth - 40, cardY + 20, 11, 6);

  // iOS Navigation Header inside Phone
  const navY = cardY + 44;
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cardX, navY + 54);
  ctx.lineTo(cardX + cardWidth, navY + 54);
  ctx.stroke();

  // Contact Avatar (Sunny Balwani or primary actor)
  const avatarX = cardX + cardWidth / 2;
  const avatarY = navY + 20;
  const avatarGrad = ctx.createLinearGradient(avatarX - 18, avatarY - 18, avatarX + 18, avatarY + 18);
  avatarGrad.addColorStop(0, '#64748b');
  avatarGrad.addColorStop(1, '#334155');
  ctx.fillStyle = avatarGrad;
  ctx.beginPath();
  ctx.arc(avatarX, avatarY, 18, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = '600 13px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SB', avatarX, avatarY + 5);

  // Contact Name & Subtitle
  ctx.fillStyle = '#0f172a';
  ctx.font = '600 14px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
  ctx.fillText(payload.from || 'Sunny Balwani', avatarX, avatarY + 28);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 11px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
  ctx.fillText('iMessage • Admitted Court Record', avatarX, avatarY + 42);

  // Cellebrite Extraction Banner
  const bannerY = navY + 66;
  ctx.fillStyle = '#f8fafc';
  drawRoundedRect(ctx, cardX + 16, bannerY, cardWidth - 32, 28, 8);
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.stroke();

  ctx.fillStyle = '#64748b';
  ctx.font = '500 10.5px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(
    `CELLEBRITE EXTRACTION • TRIAL EXHIBIT ${payload.exhibit} • U.S. v. HOLMES`,
    cardX + cardWidth / 2,
    bannerY + 18
  );

  // Date Separator Pill
  const dateStr = payload.timestamp || 'Admitted Trial Evidence';
  ctx.font = '600 11px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
  ctx.fillStyle = '#94a3b8';
  ctx.fillText(dateStr, cardX + cardWidth / 2, bannerY + 52);

  // Render Messages / Bubbles
  let currentY = bannerY + 70;
  ctx.textAlign = 'left';

  // Gather messages to render: if payload has multiple, pick up to 3-4, otherwise craft from quote
  const msgsToRender: { from: string; text: string; isSunny: boolean }[] = [];
  if (payload.messages && payload.messages.length > 0) {
    const slice = payload.messages.slice(0, 4);
    for (const m of slice) {
      const isSunny = m.from.includes('Sunny') || m.from.includes('Balwani');
      msgsToRender.push({ from: m.from, text: m.text, isSunny });
    }
  } else {
    const isSunny = (payload.from || '').includes('Sunny') || (payload.from || '').includes('Balwani');
    msgsToRender.push({
      from: payload.from || 'Sunny Balwani',
      text: payload.quote || payload.title || 'Official courtroom exhibit excerpt.',
      isSunny,
    });
  }

  const maxBubbleWidth = cardWidth * 0.72;

  for (let idx = 0; idx < msgsToRender.length; idx++) {
    const m = msgsToRender[idx];
    ctx.font = '400 14.5px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
    const lines = wrapText(ctx, m.text, maxBubbleWidth - 28);
    const bubbleHeight = Math.max(38, lines.length * 20 + 18);

    // Stop if exceeding phone card area
    if (currentY + bubbleHeight > cardY + cardHeight - 70) break;

    const bubbleX = m.isSunny ? cardX + 24 : cardX + cardWidth - 24 - maxBubbleWidth;

    // Sender label
    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 10.5px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
    ctx.fillText(m.from.split(' ')[0], m.isSunny ? bubbleX + 4 : cardX + cardWidth - 28, currentY - 3, maxBubbleWidth);

    // Bubble background
    ctx.save();
    if (m.isSunny) {
      ctx.fillStyle = '#e9e9eb'; // iOS incoming bubble
    } else {
      ctx.fillStyle = '#007aff'; // iOS outgoing blue
    }

    drawRoundedRect(ctx, bubbleX, currentY, maxBubbleWidth, bubbleHeight, 18);
    ctx.fill();

    // Draw speech bubble tail on last item
    if (idx === msgsToRender.length - 1) {
      ctx.beginPath();
      if (m.isSunny) {
        ctx.moveTo(bubbleX, currentY + bubbleHeight - 12);
        ctx.lineTo(bubbleX - 6, currentY + bubbleHeight);
        ctx.lineTo(bubbleX + 12, currentY + bubbleHeight);
      } else {
        ctx.moveTo(bubbleX + maxBubbleWidth, currentY + bubbleHeight - 12);
        ctx.lineTo(bubbleX + maxBubbleWidth + 6, currentY + bubbleHeight);
        ctx.lineTo(bubbleX + maxBubbleWidth - 12, currentY + bubbleHeight);
      }
      ctx.fill();
    }
    ctx.restore();

    // Bubble Text
    ctx.fillStyle = m.isSunny ? '#0f172a' : '#ffffff';
    ctx.font = '400 14.5px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
    for (let l = 0; l < lines.length; l++) {
      ctx.fillText(lines[l], bubbleX + 14, currentY + 22 + l * 20);
    }

    currentY += bubbleHeight + 14;
  }

  // Footer inside card: Watermark & Verified Admission
  const footerY = cardY + cardHeight - 24;
  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 11px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('THERANOS TRIAL EVIDENCE DECK', cardX + 24, footerY);

  ctx.textAlign = 'right';
  ctx.fillText('VERIFIED EXHIBIT', cardX + cardWidth - 24, footerY);
}

/**
 * Style 2: Official Courtroom Admitted Evidence Docket
 */
function renderDocketStyle(
  ctx: CanvasRenderingContext2D,
  payload: ReceiptPayload,
  width: number,
  height: number
) {
  // Parchment court paper background
  ctx.fillStyle = '#fcfaf5';
  ctx.fillRect(0, 0, width, height);

  // Outer border with classic courtroom legal double line
  const pad = 36;
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2);

  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1;
  ctx.strokeRect(pad + 6, pad + 6, width - (pad + 6) * 2, height - (pad + 6) * 2);

  // Court Header
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 18px "Times New Roman", Times, Georgia, serif';
  ctx.fillText('UNITED STATES DISTRICT COURT', width / 2, pad + 38);

  ctx.font = '500 13px "Times New Roman", Times, Georgia, serif';
  ctx.fillText('NORTHERN DISTRICT OF CALIFORNIA • SAN JOSE DIVISION', width / 2, pad + 56);

  ctx.font = '600 12px "JetBrains Mono", monospace';
  ctx.fillStyle = '#475569';
  ctx.fillText('CASE NO. 5:18-CR-00258-EJD • U.S. v. ELIZABETH A. HOLMES', width / 2, pad + 74);

  // Double divider line under court header
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(pad + 20, pad + 86);
  ctx.lineTo(width - pad - 20, pad + 86);
  ctx.stroke();

  // Red Court Admission Rubber Stamp (tilted)
  ctx.save();
  const stampX = width - pad - 190;
  const stampY = pad + 105;
  ctx.translate(stampX + 80, stampY + 40);
  ctx.rotate((-4 * Math.PI) / 180);

  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 2;
  ctx.strokeRect(-80, -40, 160, 80);

  ctx.strokeStyle = 'rgba(220, 38, 38, 0.4)';
  ctx.lineWidth = 1;
  ctx.strokeRect(-76, -36, 152, 72);

  ctx.fillStyle = '#dc2626';
  ctx.font = '800 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('U.S. DISTRICT COURT', 0, -22);
  ctx.font = '900 12px "JetBrains Mono", monospace';
  ctx.fillText('ADMITTED', 0, -6);
  ctx.fillText('IN EVIDENCE', 0, 10);
  ctx.font = '700 11px "JetBrains Mono", monospace';
  ctx.fillText(`EXHIBIT TX-${payload.exhibit}`, 0, 26);
  ctx.restore();

  // Exhibit Record Title & Meta
  ctx.textAlign = 'left';
  ctx.fillStyle = '#64748b';
  ctx.font = '600 12px "JetBrains Mono", monospace';
  ctx.fillText(`OFFICIAL TRIAL EXHIBIT: ${payload.exhibit}`, pad + 32, pad + 120);

  if (payload.page) {
    ctx.fillText(`PAGE REFERENCE: Page ${payload.page}`, pad + 32, pad + 138);
  }

  const actorsLine = payload.from
    ? `${payload.from} ${payload.to ? `→ ${payload.to}` : ''}`
    : 'Admitted Evidence';
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 14px "JetBrains Mono", monospace';
  ctx.fillText(`RECORD: ${actorsLine}`, pad + 32, pad + 158);

  // Large Quote
  const quoteText = payload.quote || payload.title || 'Official trial exhibit testimony.';
  const quoteBoxWidth = width - pad * 2 - 64;
  const quoteStartY = pad + 205;

  ctx.font = 'italic 700 24px "Times New Roman", Times, Georgia, serif';
  const quoteLines = wrapText(ctx, `“${quoteText}”`, quoteBoxWidth);

  ctx.fillStyle = '#0f172a';
  const maxLines = height > 700 ? 12 : 7;
  const linesToDraw = quoteLines.slice(0, maxLines);

  for (let l = 0; l < linesToDraw.length; l++) {
    ctx.fillText(linesToDraw[l], pad + 32, quoteStartY + l * 34);
  }

  // Attribution & Citation Box
  const citationY = quoteStartY + linesToDraw.length * 34 + 25;
  ctx.fillStyle = '#f1f5f9';
  drawRoundedRect(ctx, pad + 32, citationY, quoteBoxWidth, 54, 8);
  ctx.fill();
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#334155';
  ctx.font = '500 12px "JetBrains Mono", monospace';
  ctx.fillText(
    `TIMESTAMP: ${payload.timestamp || 'Admitted at trial'} • ADMITTED UNDER FRE 801(d)(2)`,
    pad + 44,
    citationY + 24
  );
  ctx.fillStyle = '#64748b';
  ctx.font = '400 11px "JetBrains Mono", monospace';
  ctx.fillText(
    'Theranos Trial Evidence Deck • Primary source court documentation',
    pad + 44,
    citationY + 42
  );

  // Bottom Security Bar
  const bottomY = height - pad - 16;
  ctx.fillStyle = '#475569';
  ctx.font = '600 11px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`DOCKET ID: NDCA-18-CR-258-${payload.exhibit}`, pad + 20, bottomY);

  ctx.textAlign = 'right';
  ctx.fillText('PRIMARY COURT RECORD ARCHIVE', width - pad - 20, bottomY);
}

/**
 * Style 3: Dark Cleanroom Lab (Silicon Valley Hype vs Reality Aesthetic)
 */
function renderDarkCleanroomStyle(
  ctx: CanvasRenderingContext2D,
  payload: ReceiptPayload,
  width: number,
  height: number
) {
  // Deep obsidian background
  ctx.fillStyle = '#090d16';
  ctx.fillRect(0, 0, width, height);

  // Ambient glowing orbs
  ctx.save();
  ctx.filter = 'blur(70px)';
  ctx.fillStyle = 'rgba(244, 63, 94, 0.18)'; // Rose glow
  ctx.beginPath();
  ctx.arc(width * 0.85, height * 0.15, 200, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(13, 148, 136, 0.16)'; // Teal glow
  ctx.beginPath();
  ctx.arc(width * 0.15, height * 0.85, 220, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Glass card panel inside
  const pad = 44;
  const panelW = width - pad * 2;
  const panelH = height - pad * 2;
  ctx.save();
  ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, pad, pad, panelW, panelH, 24);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Top Bar inside panel
  const topY = pad + 34;

  // Track Badge
  const isPrivate = payload.track !== 'public_representation';
  const trackColor = isPrivate ? '#f43f5e' : '#14b8a6';
  const trackLabel = isPrivate ? 'PRIVATE REALITY • LEAKED EVIDENCE' : 'PUBLIC REPRESENTATION • PRESS CLAIM';

  ctx.fillStyle = isPrivate ? 'rgba(244, 63, 94, 0.15)' : 'rgba(20, 184, 166, 0.15)';
  drawRoundedRect(ctx, pad + 28, topY - 14, 250, 26, 13);
  ctx.fill();

  ctx.fillStyle = trackColor;
  ctx.font = '700 10.5px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText(trackLabel, pad + 40, topY + 3);

  // Exhibit Pill Badge (top right)
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 13px "JetBrains Mono", monospace';
  ctx.fillText(`EXHIBIT ${payload.exhibit}`, pad + panelW - 28, topY + 4);

  // Title / Context line
  ctx.textAlign = 'left';
  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 13px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
  const contextText = payload.title || `${payload.from || 'Elizabeth Holmes'} Trial Exhibit`;
  ctx.fillText(contextText, pad + 28, topY + 36);

  // Horizontal divider
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad + 28, topY + 48);
  ctx.lineTo(pad + panelW - 28, topY + 48);
  ctx.stroke();

  // Quote Area
  const quoteText = payload.quote || payload.title || 'Theranos trial evidentiary record.';
  const quoteBoxWidth = panelW - 56;
  const quoteStartY = topY + 95;

  ctx.font = '600 24px -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif';
  const quoteLines = wrapText(ctx, `"${quoteText}"`, quoteBoxWidth);

  ctx.fillStyle = '#f8fafc';
  const maxLines = height > 700 ? 14 : 7;
  const linesToDraw = quoteLines.slice(0, maxLines);

  for (let l = 0; l < linesToDraw.length; l++) {
    ctx.fillText(linesToDraw[l], pad + 28, quoteStartY + l * 34);
  }

  // Footer section inside panel
  const footerY = pad + panelH - 32;

  // Actors pill
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 12px "JetBrains Mono", monospace';
  const actorsStr = payload.from
    ? `${payload.from} ${payload.to ? `→ ${payload.to}` : ''}`
    : 'U.S. v. Elizabeth A. Holmes';
  ctx.fillText(`ACTORS: ${actorsStr}`, pad + 28, footerY - 18);

  ctx.fillStyle = '#64748b';
  ctx.font = '400 11px "JetBrains Mono", monospace';
  ctx.fillText(`TIMESTAMP: ${payload.timestamp || 'Trial Record'} • BATES REF: ${payload.exhibit}`, pad + 28, footerY);

  // Watermark
  ctx.textAlign = 'right';
  ctx.fillStyle = '#38bdf8';
  ctx.font = '600 12px "JetBrains Mono", monospace';
  ctx.fillText('THERANOS TRIAL EVIDENCE DECK', pad + panelW - 28, footerY - 18);

  ctx.fillStyle = '#64748b';
  ctx.font = '400 11px "JetBrains Mono", monospace';
  ctx.fillText('Verified Primary Court Record', pad + panelW - 28, footerY);
}

/**
 * Generate viral tweet text for X sharing.
 */
export function getReceiptShareText(payload: ReceiptPayload): string {
  const quote = payload.quote || payload.title || 'Theranos trial exhibit.';
  const snippet = quote.length > 140 ? quote.slice(0, 137) + '...' : quote;
  const actor = payload.from || 'Elizabeth Holmes';
  const exhibit = payload.exhibit;

  return `“${snippet}”\n\n— ${actor} (Theranos Trial Ex. ${exhibit})\nPrimary court exhibit admitted in U.S. v. Holmes:\n`;
}

/**
 * Open Twitter / X web intent in a new tab.
 */
export function openXShare(payload: ReceiptPayload, targetUrl: string): void {
  const text = getReceiptShareText(payload);
  const shareUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(
    text
  )}&url=${encodeURIComponent(targetUrl)}&hashtags=Theranos,ElizabethHolmes`;

  window.open(shareUrl, '_blank', 'noopener,noreferrer');
}

/**
 * Copy rendered canvas image directly to system clipboard as image/png.
 */
export async function copyReceiptImageToClipboard(canvas: HTMLCanvasElement): Promise<boolean> {
  return new Promise((resolve) => {
    canvas.toBlob(async (blob) => {
      if (!blob) {
        resolve(false);
        return;
      }
      try {
        await navigator.clipboard.write([
          new ClipboardItem({
            'image/png': blob,
          }),
        ]);
        resolve(true);
      } catch (err) {
        console.error('Clipboard write failed:', err);
        resolve(false);
      }
    }, 'image/png');
  });
}

/**
 * Trigger download of the canvas as a PNG file.
 */
export function downloadReceiptImage(canvas: HTMLCanvasElement, filename: string): void {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, 'image/png');
}
