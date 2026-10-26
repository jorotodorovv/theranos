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

/**
 * Splits text into lines for HTML5 canvas with word wrapping.
 */
function wrapCanvasText(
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
  r: number
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/**
 * Render a high-resolution, pixel-perfect Apple iMessage card.
 * Standard 16:9 ratio (1200x675 logical, 2400x1350 physical at DPR=2)
 * for optimal native display on X without feed-cropping.
 */
export function renderReceiptToCanvas(
  canvas: HTMLCanvasElement,
  payload: ReceiptPayload
): void {
  const logicalWidth = 1200;
  const logicalHeight = 675;
  const dpr = 2;

  canvas.width = logicalWidth * dpr;
  canvas.height = logicalHeight * dpr;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.scale(dpr, dpr);

  // 1. Dark Cleanroom Studio Stage Background
  const bgGrad = ctx.createLinearGradient(0, 0, logicalWidth, logicalHeight);
  bgGrad.addColorStop(0, '#0a0d14');
  bgGrad.addColorStop(0.5, '#111827');
  bgGrad.addColorStop(1, '#080b11');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, logicalWidth, logicalHeight);

  // Soft subtle ambient glow orbs behind card
  ctx.save();
  ctx.filter = 'blur(80px)';
  ctx.fillStyle = 'rgba(0, 122, 255, 0.12)';
  ctx.beginPath();
  ctx.arc(logicalWidth * 0.3, logicalHeight * 0.25, 200, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(244, 63, 94, 0.1)';
  ctx.beginPath();
  ctx.arc(logicalWidth * 0.75, logicalHeight * 0.75, 220, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 2. Centered Floating iOS Messages Window
  const cardWidth = 740;
  const cardHeight = 540;
  const cardX = (logicalWidth - cardWidth) / 2;
  const cardY = 48;

  // Multi-layered soft drop shadow
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 16;
  ctx.fillStyle = '#ffffff';
  drawRoundedRect(ctx, cardX, cardY, cardWidth, cardHeight, 28);
  ctx.fill();
  ctx.restore();

  // Clean border ring
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
  ctx.lineWidth = 1;
  drawRoundedRect(ctx, cardX, cardY, cardWidth, cardHeight, 28);
  ctx.stroke();

  // Clip content inside the card
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardWidth, cardHeight, 28);
  ctx.clip();

  // iOS App Header Background
  const headerHeight = 74;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(cardX, cardY, cardWidth, headerHeight);

  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cardX, cardY + headerHeight);
  ctx.lineTo(cardX + cardWidth, cardY + headerHeight);
  ctx.stroke();

  // Left: iOS Back Arrow + "Messages"
  ctx.fillStyle = '#007aff';
  ctx.font = '500 15px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
  ctx.textAlign = 'left';
  // Back chevron
  ctx.beginPath();
  ctx.moveTo(cardX + 32, cardY + 37);
  ctx.lineTo(cardX + 24, cardY + 44);
  ctx.lineTo(cardX + 32, cardY + 51);
  ctx.strokeStyle = '#007aff';
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.fillText('Messages', cardX + 38, cardY + 49);

  // Center: Contact Avatar & Name
  const centerX = cardX + cardWidth / 2;
  const avatarY = cardY + 28;
  const avatarRadius = 18;

  const avatarGrad = ctx.createLinearGradient(
    centerX - avatarRadius,
    avatarY - avatarRadius,
    centerX + avatarRadius,
    avatarY + avatarRadius
  );
  avatarGrad.addColorStop(0, '#64748b');
  avatarGrad.addColorStop(1, '#334155');

  ctx.fillStyle = avatarGrad;
  ctx.beginPath();
  ctx.arc(centerX, avatarY, avatarRadius, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = '600 13px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SB', centerX, avatarY + 5);

  const contactName = payload.from || 'Sunny Balwani';
  ctx.fillStyle = '#0f172a';
  ctx.font = '600 14px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
  ctx.fillText(contactName, centerX, avatarY + 32);

  ctx.fillStyle = '#8e8e93';
  ctx.font = '500 11px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
  ctx.fillText('iMessage', centerX, avatarY + 44);

  // Right: Video & Phone Icons placeholder (clean iOS dots)
  ctx.fillStyle = '#007aff';
  ctx.font = '600 13px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('Details', cardX + cardWidth - 26, cardY + 49);

  // 3. Date / Session Pill Header
  const dateStr = payload.timestamp || 'Admitted Court Exhibit';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8e8e93';
  ctx.font = '600 11px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
  ctx.fillText(dateStr, centerX, cardY + headerHeight + 32);

  // 4. Render Authentic iOS Message Bubbles
  let startY = cardY + headerHeight + 52;
  const maxBubbleWidth = 480;

  // Build message list
  const msgs: { from: string; text: string; isSunny: boolean }[] = [];
  if (payload.messages && payload.messages.length > 0) {
    const list = payload.messages.slice(0, 3);
    for (const m of list) {
      const isSunny = m.from.includes('Sunny') || m.from.includes('Balwani');
      msgs.push({ from: m.from, text: m.text, isSunny });
    }
  } else {
    const isSunny =
      (payload.from || '').includes('Sunny') ||
      (payload.from || '').includes('Balwani');
    msgs.push({
      from: payload.from || 'Sunny Balwani',
      text: payload.quote || payload.title || 'Official courtroom exhibit excerpt.',
      isSunny,
    });
  }

  for (let i = 0; i < msgs.length; i++) {
    const m = msgs[i];
    ctx.font = '400 15px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
    const lines = wrapCanvasText(ctx, m.text, maxBubbleWidth - 36);
    const bubbleHeight = Math.max(42, lines.length * 21 + 22);

    // Stop if exceeding bottom area
    if (startY + bubbleHeight > cardY + cardHeight - 65) break;

    const bubbleX = m.isSunny ? cardX + 32 : cardX + cardWidth - 32 - maxBubbleWidth;

    // Bubble Background
    ctx.fillStyle = m.isSunny ? '#e9e9eb' : '#007aff';
    drawRoundedRect(ctx, bubbleX, startY, maxBubbleWidth, bubbleHeight, 18);
    ctx.fill();

    // Curved Tail for last bubble
    if (i === msgs.length - 1) {
      ctx.beginPath();
      if (m.isSunny) {
        ctx.moveTo(bubbleX, startY + bubbleHeight - 12);
        ctx.lineTo(bubbleX - 7, startY + bubbleHeight);
        ctx.lineTo(bubbleX + 14, startY + bubbleHeight);
      } else {
        ctx.moveTo(bubbleX + maxBubbleWidth, startY + bubbleHeight - 12);
        ctx.lineTo(bubbleX + maxBubbleWidth + 7, startY + bubbleHeight);
        ctx.lineTo(bubbleX + maxBubbleWidth - 14, startY + bubbleHeight);
      }
      ctx.fill();
    }

    // Text inside bubble
    ctx.fillStyle = m.isSunny ? '#000000' : '#ffffff';
    ctx.textAlign = 'left';
    ctx.font = '400 15px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
    for (let l = 0; l < lines.length; l++) {
      ctx.fillText(lines[l], bubbleX + 18, startY + 24 + l * 21);
    }

    // Delivered indicator for outgoing message
    if (!m.isSunny && i === msgs.length - 1) {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#8e8e93';
      ctx.font = '500 11px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
      ctx.fillText('Delivered', cardX + cardWidth - 34, startY + bubbleHeight + 17);
    }

    startY += bubbleHeight + 18;
  }

  ctx.restore(); // end clip

  // 5. Aesthetic Provenance Footer Bar at the bottom
  const footerY = logicalHeight - 40;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
  ctx.font = '500 11.5px "JetBrains Mono", monospace';
  ctx.fillText(
    `THERANOS TRIAL ARCHIVE • EXHIBIT TX-${payload.exhibit} • U.S. v. HOLMES`,
    logicalWidth / 2,
    footerY
  );
}

/**
 * Format tweet text adhering strictly to X's free tier 280-character limit.
 * Any URL counts as 23 characters on X.
 */
export function formatXShareText(
  quote: string,
  author: string,
  exhibit: string,
  url: string
): string {
  const URL_CHAR_COUNT = 23;
  const cleanAuthor = author ? author.split(' ')[0] : 'Holmes';
  const suffix = `\n— ${cleanAuthor} (Theranos Ex. ${exhibit})\n`;

  // Max characters allowed for quote = 280 - 23 (url) - suffix.length - 4 (quotes & buffer)
  const maxQuoteLength = 280 - URL_CHAR_COUNT - suffix.length - 4;

  let cleanQuote = quote.trim().replace(/\s+/g, ' ');
  if (cleanQuote.length > maxQuoteLength) {
    cleanQuote = cleanQuote.slice(0, Math.max(30, maxQuoteLength - 3)).trim() + '...';
  }

  return `“${cleanQuote}”${suffix}${url}`;
}

/**
 * Open Twitter / X web intent in a new tab.
 */
export function openXShare(
  quote: string,
  author: string,
  exhibit: string,
  targetUrl: string
): void {
  const tweetText = formatXShareText(quote, author, exhibit, targetUrl);
  const shareUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(
    tweetText
  )}`;

  window.open(shareUrl, '_blank', 'noopener,noreferrer');
}

/**
 * Copy rendered canvas image directly to system clipboard as image/png.
 */
export async function copyReceiptImageToClipboard(
  canvas: HTMLCanvasElement
): Promise<boolean> {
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
export function downloadReceiptImage(
  canvas: HTMLCanvasElement,
  filename: string
): void {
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
