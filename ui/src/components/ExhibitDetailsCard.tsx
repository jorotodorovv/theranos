import React from 'react';
import type { TimelineCard, SelectedInspectorData, SessionMessage, EvidenceAttachment } from '../types';
import { cleanEvidenceQuote } from '../utils/formatters';

// Pure SVG Icons compatible with both React DOM and Satori (no React hooks / context)
export const MailIcon: React.FC<{ size?: number; color?: string; className?: string }> = ({
  size = 15,
  color = 'currentColor',
  className,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    style={{ flexShrink: 0 }}
  >
    <rect width={20} height={16} x={2} y={4} rx={2} />
    <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
  </svg>
);

export const HeadphonesIcon: React.FC<{ size?: number; color?: string; className?: string }> = ({
  size = 15,
  color = 'currentColor',
  className,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    style={{ flexShrink: 0 }}
  >
    <path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3" />
  </svg>
);

export const CameraIcon: React.FC<{ size?: number; color?: string; className?: string }> = ({
  size = 15,
  color = 'currentColor',
  className,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    style={{ flexShrink: 0 }}
  >
    <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
    <circle cx={12} cy={13} r={3} />
  </svg>
);

export const FileSpreadsheetIcon: React.FC<{ size?: number; color?: string; className?: string }> = ({
  size = 15,
  color = 'currentColor',
  className,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    style={{ flexShrink: 0 }}
  >
    <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
    <path d="M14 2v4a2 2 0 0 0 2 2h4" />
    <path d="M8 13h2" />
    <path d="M14 13h2" />
    <path d="M8 17h2" />
    <path d="M14 17h2" />
  </svg>
);

export const NewspaperIcon: React.FC<{ size?: number; color?: string; className?: string }> = ({
  size = 15,
  color = 'currentColor',
  className,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    style={{ flexShrink: 0 }}
  >
    <path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2" />
    <path d="M18 14h-8" />
    <path d="M15 18h-5" />
    <path d="M10 6h8v4h-8V6Z" />
  </svg>
);

export const ShieldCheckIcon: React.FC<{ size?: number; color?: string; className?: string }> = ({
  size = 15,
  color = 'currentColor',
  className,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    style={{ flexShrink: 0 }}
  >
    <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
    <path d="m9 12 2 2 4-4" />
  </svg>
);

export const Volume2Icon: React.FC<{ size?: number; color?: string; className?: string }> = ({
  size = 15,
  color = 'currentColor',
  className,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    style={{ flexShrink: 0 }}
  >
    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
    <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
    <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
  </svg>
);

export const VideoIcon: React.FC<{ size?: number; color?: string; className?: string }> = ({
  size = 15,
  color = 'currentColor',
  className,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    style={{ flexShrink: 0 }}
  >
    <path d="m22 8-6 4 6 4V8Z" />
    <rect width={14} height={12} x={2} y={6} rx={2} />
  </svg>
);

export const PhoneIcon: React.FC<{ size?: number; color?: string; className?: string }> = ({
  size = 14,
  color = 'currentColor',
  className,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    style={{ flexShrink: 0 }}
  >
    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
  </svg>
);

export interface ExhibitDetailsCardProps {
  data: SelectedInspectorData | TimelineCard;
  isOg?: boolean;
  theme?: 'light' | 'dark';
  className?: string;
  style?: React.CSSProperties;
  interactiveSlot?: React.ReactNode;
}

export const ExhibitDetailsCard: React.FC<ExhibitDetailsCardProps> = ({
  data,
  isOg = false,
  theme = 'dark',
  className = '',
  style = {},
  interactiveSlot,
}) => {
  const isDark = theme !== 'light';

  const extractSafeText = (val: unknown, fallback: string = ''): string => {
    if (typeof val === 'string') return val.trim();
    if (typeof val === 'number') return String(val);
    if (val && typeof val === 'object') {
      return ((val as any).name || (val as any).actor || (val as any).title || (val as any).text || '').trim() || fallback;
    }
    return fallback;
  };

  const exhibit =
    extractSafeText((data as any).provenance?.exhibit) ||
    extractSafeText((data as any).exhibit) ||
    extractSafeText((data as any).id?.toUpperCase()) ||
    'EXHIBIT';

  const page = typeof (data as any).provenance?.page === 'number'
    ? (data as any).provenance.page
    : typeof (data as any).page === 'number'
    ? (data as any).page
    : parseInt(String((data as any).page || '1'), 10) || 1;

  const title = extractSafeText((data as any).title) || 'Admitted Court Evidence Exhibit';
  const from = extractSafeText((data as any).from) || extractSafeText((data as any).anchor_actor) || 'Elizabeth Holmes';

  // Safe recipient resolution
  const rawRecipients: unknown[] = Array.isArray((data as any).toList)
    ? (data as any).toList
    : Array.isArray((data as any).to_actors)
    ? (data as any).to_actors
    : Array.isArray((data as any).to)
    ? (data as any).to
    : typeof (data as any).to === 'string'
    ? (data as any).to.split(/[;,]/)
    : [];

  const recipients = rawRecipients
    .map((r) => extractSafeText(r))
    .filter((r) => Boolean(r) && r !== from);

  const toDisplay = recipients.length > 0
    ? recipients.join('; ')
    : extractSafeText((data as any).to) || 'Sunny Balwani';

  const timestamp = extractSafeText((data as any).timestamp) || extractSafeText((data as any).display_time) || '';

  // Determine exhibit format reliably
  const channel = (data as any).channel;
  const isAudio =
    channel === 'audio' ||
    Boolean((data as any).audio_file) ||
    Boolean((data as any).audio_url) ||
    Boolean((data as any).provenance?.audio_file) ||
    Boolean(Array.isArray((data as any).tags) && ((data as any).tags.includes('audio') || (data as any).tags.includes('recording') || (data as any).tags.includes('deliberation'))) ||
    Boolean(typeof exhibit === 'string' && (exhibit.includes('1348') || exhibit.includes('1349')));

  const isPhoto =
    channel === 'photo' ||
    Boolean((data as any).image) ||
    (data as any).exhibit_type === 'photo' ||
    Boolean((data as any).filename && /photo/i.test((data as any).filename)) ||
    Boolean((data as any).provenance?.filename && /photo/i.test((data as any).provenance.filename)) ||
    (Array.isArray((data as any).tags) && (data as any).tags.includes('photo'));

  const isSpreadsheet =
    Boolean((data as any).attachment) ||
    (data as any).exhibit_type === 'spreadsheet' ||
    (Array.isArray((data as any).tags) && (data as any).tags.includes('spreadsheet'));

  const isEmail =
    !isAudio &&
    !isPhoto &&
    !isSpreadsheet &&
    (channel === 'email' ||
      Boolean((data as any).body) ||
      Boolean((data as any).filename && /email/i.test((data as any).filename)) ||
      Boolean((data as any).provenance?.filename && /email/i.test((data as any).provenance.filename)) ||
      Boolean((data as any).title && /email/i.test((data as any).title)) ||
      Boolean(Array.isArray((data as any).tags) && (data as any).tags.includes('email')) ||
      (data as any).exhibit_type === 'email');

  const isChat =
    !isAudio &&
    !isPhoto &&
    !isSpreadsheet &&
    !isEmail &&
    (channel === 'imessage' ||
      channel === 'chat' ||
      channel === 'skype' ||
      Boolean((data as any).is_session) ||
      Boolean(typeof exhibit === 'string' && exhibit.includes('5387')) ||
      (Array.isArray((data as any).tags) && ((data as any).tags.includes('imessage') || (data as any).tags.includes('skype'))));

  const isArticle = !isAudio && !isPhoto && !isSpreadsheet && !isEmail && !isChat && channel === 'news';

  // Extract body/excerpt with fallbacks
  const rawBodyText =
    (data as any).body ||
    (data as any).text ||
    (data as any).anchor_quote ||
    ((data as any).transcript ? String((data as any).transcript).split(/\r?\n/).filter(Boolean)[0] : '') ||
    (data as any).title ||
    'Admitted trial exhibit record.';
  const safeBodyString = extractSafeText(rawBodyText, 'Admitted trial exhibit record.');
  const cleanedExcerpt = cleanEvidenceQuote(safeBodyString) || safeBodyString;

  // Safe truncation for OG cards to prevent layout explosion
  const maxExcerptLen = isOg ? 380 : 2000;
  const displayExcerpt =
    cleanedExcerpt.length > maxExcerptLen
      ? `${cleanedExcerpt.slice(0, maxExcerptLen).trim()}…`
      : cleanedExcerpt;

  // Common card outer container styling
  const containerStyle: React.CSSProperties = {
    backgroundColor: isDark ? '#18181b' : '#ffffff',
    border: isDark ? '1px solid #27272a' : '1px solid #e2e8f0',
    borderRadius: isOg ? '20px' : '16px',
    padding: isOg ? '26px 30px' : '20px 24px',
    display: 'flex',
    flexDirection: 'column',
    gap: '16px',
    color: isDark ? '#f4f4f5' : '#0f172a',
    boxSizing: 'border-box',
    width: '100%',
    ...style,
  };

  const dividerStyle = {
    borderBottom: isDark ? '1px solid #27272a' : '1px solid #e2e8f0',
    paddingBottom: '14px',
  };

  // 1. EMAIL VIEW (Matches Image 2 exactly)
  if (isEmail) {
    return (
      <div
        className={`bg-white dark:bg-zinc-900 rounded-2xl p-5 sm:p-6 mb-5 border border-slate-200/90 dark:border-zinc-800 shadow-sm space-y-4 ${className}`}
        style={containerStyle}
      >
        {/* Header Bar */}
        <div
          className="flex justify-between items-center text-[10px] mono text-slate-400 dark:text-zinc-500 pb-3 border-b border-slate-100 dark:border-zinc-800"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            ...dividerStyle,
          }}
        >
          <div
            className="flex items-center gap-1.5 font-semibold text-blue-700 dark:text-blue-300"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              color: isDark ? '#60a5fa' : '#2563eb',
              fontFamily: 'monospace',
              fontWeight: 600,
              fontSize: '12px',
              letterSpacing: '0.04em',
            }}
          >
            <MailIcon size={15} color={isDark ? '#60a5fa' : '#2563eb'} />
            <span>ADMITTED EMAIL COMMUNICATION</span>
          </div>
          <span
            className="text-slate-400 dark:text-zinc-500 mono"
            style={{
              color: isDark ? '#71717a' : '#64748b',
              fontFamily: 'monospace',
              fontSize: '12px',
            }}
          >
            {exhibit} (p. {page})
          </span>
        </div>

        {/* Envelope Metadata Box */}
        <div
          className="p-3.5 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200/70 dark:border-zinc-800 space-y-1.5 text-xs"
          style={{
            backgroundColor: isDark ? '#09090b' : '#f8fafc',
            border: isDark ? '1px solid #27272a' : '1px solid #e2e8f0',
            borderRadius: '12px',
            padding: '14px 18px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            fontSize: '13px',
          }}
        >
          <div
            className="flex items-baseline gap-2"
            style={{ display: 'flex', alignItems: 'baseline', gap: '12px' }}
          >
            <span
              className="text-[10px] mono uppercase font-semibold text-slate-400 w-14 shrink-0"
              style={{
                width: '70px',
                color: isDark ? '#71717a' : '#64748b',
                fontFamily: 'monospace',
                fontWeight: 600,
                fontSize: '11px',
                flexShrink: 0,
              }}
            >
              SUBJECT:
            </span>
            <span
              className="font-bold text-slate-900 dark:text-zinc-100"
              style={{ color: isDark ? '#f4f4f5' : '#0f172a', fontWeight: 700, fontSize: '13.5px' }}
            >
              {title}
            </span>
          </div>

          <div
            className="flex items-baseline gap-2"
            style={{ display: 'flex', alignItems: 'baseline', gap: '12px' }}
          >
            <span
              className="text-[10px] mono uppercase font-semibold text-slate-400 w-14 shrink-0"
              style={{
                width: '70px',
                color: isDark ? '#71717a' : '#64748b',
                fontFamily: 'monospace',
                fontWeight: 600,
                fontSize: '11px',
                flexShrink: 0,
              }}
            >
              FROM:
            </span>
            <span
              className="font-medium text-slate-800 dark:text-zinc-200"
              style={{ color: isDark ? '#e4e4e7' : '#1e293b', fontWeight: 500 }}
            >
              {from}
            </span>
          </div>

          <div
            className="flex items-baseline gap-2"
            style={{ display: 'flex', alignItems: 'baseline', gap: '12px' }}
          >
            <span
              className="text-[10px] mono uppercase font-semibold text-slate-400 w-14 shrink-0"
              style={{
                width: '70px',
                color: isDark ? '#71717a' : '#64748b',
                fontFamily: 'monospace',
                fontWeight: 600,
                fontSize: '11px',
                flexShrink: 0,
              }}
            >
              TO:
            </span>
            <span
              className="text-slate-700 dark:text-zinc-300"
              style={{ color: isDark ? '#d4d4d8' : '#334155' }}
            >
              {toDisplay}
            </span>
          </div>

          {timestamp && (
            <div
              className="flex items-baseline gap-2"
              style={{ display: 'flex', alignItems: 'baseline', gap: '12px' }}
            >
              <span
                className="text-[10px] mono uppercase font-semibold text-slate-400 w-14 shrink-0"
                style={{
                  width: '70px',
                  color: isDark ? '#71717a' : '#64748b',
                  fontFamily: 'monospace',
                  fontWeight: 600,
                  fontSize: '11px',
                  flexShrink: 0,
                }}
              >
                DATE:
              </span>
              <span
                className="mono text-[11px] text-slate-500 dark:text-zinc-400"
                style={{ color: isDark ? '#a1a1aa' : '#64748b', fontFamily: 'monospace', fontSize: '12px' }}
              >
                {timestamp}
              </span>
            </div>
          )}
        </div>

        {/* Excerpt Section */}
        <div
          className="space-y-1.5 pt-1"
          style={{ display: 'flex', flexDirection: 'column', gap: '6px', paddingTop: '2px' }}
        >
          <span
            className="text-[10px] mono uppercase text-slate-400 dark:text-zinc-500 font-semibold"
            style={{
              color: isDark ? '#71717a' : '#64748b',
              fontFamily: 'monospace',
              fontWeight: 600,
              fontSize: '11px',
              letterSpacing: '0.04em',
            }}
          >
            KEY ADMITTED EMAIL EXCERPT (PAGE {page})
          </span>
          <div
            className="p-4 rounded-xl bg-white dark:bg-zinc-950 border border-slate-200/80 dark:border-zinc-800 text-xs sm:text-sm text-slate-800 dark:text-zinc-200 leading-relaxed border-l-4 border-l-indigo-500 shadow-sm whitespace-pre-wrap font-sans"
            style={{
              backgroundColor: isDark ? '#09090b' : '#f8fafc',
              border: isDark ? '1px solid #27272a' : '1px solid #e2e8f0',
              borderLeft: '4px solid #6366f1',
              borderRadius: '12px',
              padding: isOg ? '16px 20px' : '16px',
              color: isDark ? '#e4e4e7' : '#1e293b',
              fontSize: isOg ? '14px' : '13.5px',
              lineHeight: '1.6',
              whiteSpace: isOg ? 'normal' : 'pre-wrap',
            }}
          >
            {displayExcerpt}
          </div>
        </div>

        {interactiveSlot}

        {/* Footer Disclaimer */}
        <div
          className="text-[11px] text-slate-500 dark:text-zinc-400 pt-3 border-t border-slate-200/60 dark:border-zinc-800 leading-normal"
          style={{
            borderTop: isDark ? '1px solid #27272a' : '1px solid #e2e8f0',
            paddingTop: '12px',
            color: isDark ? '#71717a' : '#64748b',
            fontSize: '11.5px',
            lineHeight: '1.5',
          }}
        >
          Extracted from official trial email exhibit ({exhibit}, Page {page}). Open the raw PDF exhibit below to inspect the complete multi-page email chain and attachments.
        </div>
      </div>
    );
  }

  // 2. CHAT / iMESSAGE VIEW
  if (isChat) {
    const messages: SessionMessage[] = (data as any).messages || [];
    const previewMsgs = messages.length > 0 ? messages.slice(0, 2) : [];
    const counterpart = from.includes('Sunny') || from.includes('Balwani') ? 'Elizabeth Holmes' : from;

    return (
      <div
        className={`bg-white dark:bg-zinc-900 rounded-3xl p-5 mb-5 border border-slate-200/80 dark:border-zinc-800 shadow-md flex flex-col space-y-4 overflow-hidden ${className}`}
        style={containerStyle}
      >
        {/* Chat Nav Header */}
        <div
          className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-zinc-800"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            ...dividerStyle,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                backgroundColor: '#007aff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#ffffff',
                fontWeight: 700,
                fontSize: '12px',
              }}
            >
              {counterpart.charAt(0) || 'E'}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: '13px', fontWeight: 600, color: isDark ? '#f4f4f5' : '#0f172a' }}>{counterpart}</span>
              <span style={{ fontSize: '10px', color: isDark ? '#71717a' : '#64748b' }}>iMessage • Cellebrite Extraction</span>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: isDark ? '#60a5fa' : '#2563eb' }}>
            <VideoIcon size={15} color={isDark ? '#60a5fa' : '#2563eb'} />
            <PhoneIcon size={14} color={isDark ? '#60a5fa' : '#2563eb'} />
            <span style={{ color: isDark ? '#71717a' : '#64748b', fontFamily: 'monospace', fontSize: '11px', marginLeft: '6px' }}>
              {exhibit}
            </span>
          </div>
        </div>

        {/* Date pill */}
        {timestamp && (
          <div style={{ display: 'flex', justifyContent: 'center', margin: '4px 0' }}>
            <span
              style={{
                fontSize: '10px',
                color: isDark ? '#a1a1aa' : '#64748b',
                backgroundColor: isDark ? '#27272a' : '#e2e8f0',
                padding: '3px 10px',
                borderRadius: '9999px',
                fontFamily: 'monospace',
              }}
            >
              {timestamp}
            </span>
          </div>
        )}

        {/* Message Bubbles */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', padding: '4px 0' }}>
          {previewMsgs.length > 0 ? (
            previewMsgs.map((m, idx) => {
              const isOutgoing = m.from ? m.from.includes('Elizabeth') : true;
              const senderFirstName = (m.from || from || 'Elizabeth').split(' ')[0];
              const displayTime = m.display_time
                ? m.display_time.includes('•')
                  ? m.display_time.split('•')[1]?.trim()
                  : m.display_time
                : '';

              return (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: isOutgoing ? 'flex-end' : 'flex-start',
                    width: '100%',
                    justifyContent: isOg ? 'space-between' : 'flex-start',
                  }}
                >
                  <span
                    style={{
                      fontSize: '10px',
                      color: isDark ? '#71717a' : '#64748b',
                      marginBottom: '3px',
                      padding: '0 4px',
                      fontFamily: 'monospace',
                    }}
                  >
                    {senderFirstName} {displayTime ? `• ${displayTime}` : ''}
                  </span>
                  <div
                    style={{
                      maxWidth: '82%',
                      backgroundColor: isOutgoing ? '#007aff' : (isDark ? '#27272a' : '#e2e8f0'),
                      color: isOutgoing ? '#ffffff' : (isDark ? '#f4f4f5' : '#0f172a'),
                      padding: '10px 14px',
                      borderRadius: isOutgoing ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
                      fontSize: '13.5px',
                      lineHeight: '1.45',
                    }}
                  >
                    {cleanEvidenceQuote(m.text, 'imessage') || m.text}
                  </div>
                </div>
              );
            })
          ) : (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-end',
                width: '100%',
                justifyContent: isOg ? 'space-between' : 'flex-start',
              }}
            >
              <span style={{ fontSize: '10px', color: isDark ? '#71717a' : '#64748b', marginBottom: '3px', padding: '0 4px', fontFamily: 'monospace' }}>
                {(from || 'Elizabeth').split(' ')[0]}
              </span>
              <div
                style={{
                  maxWidth: '85%',
                  backgroundColor: '#007aff',
                  color: '#ffffff',
                  padding: '12px 16px',
                  borderRadius: '16px 16px 4px 16px',
                  fontSize: '14px',
                  lineHeight: '1.5',
                }}
              >
                {displayExcerpt}
              </div>
            </div>
          )}
        </div>

        {interactiveSlot}

        {/* Footer */}
        <div
          style={{
            borderTop: isDark ? '1px solid #27272a' : '1px solid #e2e8f0',
            paddingTop: '12px',
            color: isDark ? '#71717a' : '#64748b',
            fontSize: '11px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontFamily: 'monospace',
          }}
        >
          <span>Cellebrite Physical Extraction</span>
          <span>{exhibit} • U.S. v. HOLMES</span>
        </div>
      </div>
    );
  }

  // 3. AUDIO EXHIBIT VIEW
  if (isAudio) {
    const audioName = (data as any).audio_file || `${exhibit}.wav`;
    const audioDuration = (data as any).audio_duration || (data as any).duration || '04:12';
    const audioQuote =
      (data as any).text ||
      (data as any).anchor_quote ||
      (data as any).body ||
      ((data as any).transcript ? String((data as any).transcript).split('\n')[0] : '') ||
      (data as any).title ||
      'Official trial audio recording exhibit.';
    const cleanedAudioExcerpt = cleanEvidenceQuote(audioQuote) || audioQuote;

    return (
      <div
        className={`glass-card rounded-2xl p-5 mb-5 border border-purple-200/80 dark:border-purple-900/60 space-y-4 ${className}`}
        style={containerStyle}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            ...dividerStyle,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              color: isDark ? '#c084fc' : '#7c3aed',
              fontFamily: 'monospace',
              fontWeight: 600,
              fontSize: '12px',
              letterSpacing: '0.04em',
            }}
          >
            <HeadphonesIcon size={15} color={isDark ? '#c084fc' : '#7c3aed'} />
            <span>OFFICIAL AUDIO RECORDING (JURY EXHIBIT)</span>
          </div>
          <span style={{ color: isDark ? '#71717a' : '#64748b', fontFamily: 'monospace', fontSize: '12px' }}>
            {exhibit} • U.S. v. HOLMES
          </span>
        </div>

        <div style={{ fontSize: '14px', fontWeight: 600, color: isDark ? '#f4f4f5' : '#0f172a' }}>{title}</div>

        {/* Audio Track Box */}
        <div
          style={{
            backgroundColor: isDark ? '#1f132e' : '#faf5ff',
            border: isDark ? '1px solid #4c1d95' : '1px solid #e9d5ff',
            borderRadius: '12px',
            padding: '14px 18px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px' }}>
            <span style={{ fontWeight: 600, color: isDark ? '#e9d5ff' : '#581c87', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Volume2Icon size={14} color={isDark ? '#c084fc' : '#7c3aed'} />
              Audio Track Player
            </span>
            <span
              style={{
                fontFamily: 'monospace',
                fontSize: '10px',
                color: isDark ? '#c084fc' : '#7c3aed',
                backgroundColor: isDark ? '#3b0764' : '#f3e8ff',
                padding: '2px 8px',
                borderRadius: '6px',
                border: isDark ? '1px solid #6b21a8' : '1px solid #d8b4fe',
              }}
            >
              {audioName}
            </span>
          </div>

          <div
            style={{
              height: '24px',
              backgroundColor: isDark ? '#2e1065' : '#ede9fe',
              borderRadius: '6px',
              display: 'flex',
              alignItems: 'center',
              padding: '0 8px',
              gap: '6px',
            }}
          >
            <div style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: isDark ? '#a855f7' : '#7c3aed' }} />
            <div style={{ flex: 1, height: '4px', backgroundColor: isDark ? '#581c87' : '#ddd6fe', borderRadius: '2px', position: 'relative' }}>
              <div style={{ width: '35%', height: '4px', backgroundColor: isDark ? '#c084fc' : '#9333ea', borderRadius: '2px' }} />
            </div>
            <span style={{ fontSize: '10px', color: isDark ? '#c084fc' : '#7c3aed', fontFamily: 'monospace' }}>01:24 / {audioDuration}</span>
          </div>
        </div>

        {/* Excerpt */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <span style={{ color: isDark ? '#71717a' : '#64748b', fontFamily: 'monospace', fontWeight: 600, fontSize: '11px' }}>
            KEY REPRESENTATION EXCERPT
          </span>
          <div
            style={{
              backgroundColor: isDark ? '#09090b' : '#f8fafc',
              border: isDark ? '1px solid #27272a' : '1px solid #e2e8f0',
              borderLeft: '4px solid #a855f7',
              borderRadius: '12px',
              padding: '14px 18px',
              color: isDark ? '#f3e8ff' : '#3b0764',
              fontSize: '13.5px',
              fontStyle: 'italic',
              lineHeight: '1.5',
            }}
          >
            "{cleanedAudioExcerpt}"
          </div>
        </div>

        {interactiveSlot}

        <div
          style={{
            borderTop: isDark ? '1px solid #27272a' : '1px solid #e2e8f0',
            paddingTop: '12px',
            color: isDark ? '#71717a' : '#64748b',
            fontSize: '11.5px',
            lineHeight: '1.5',
          }}
        >
          Extracted from official trial audio recording exhibit ({exhibit}). Admitted courtroom jury exhibit in U.S. v. Holmes.
        </div>
      </div>
    );
  }

  // 4. SPREADSHEET / FILE ATTACHMENT VIEW
  if (isSpreadsheet) {
    const attachment = (data as any).attachment as EvidenceAttachment | undefined;
    const filename = attachment?.filename || 'Financial_Assay_Report.xlsx';
    const size = attachment?.size ? `Size: ${attachment.size} • ` : '';

    return (
      <div
        className={`glass-card rounded-2xl p-5 mb-5 border border-emerald-200/80 dark:border-emerald-900/60 space-y-4 ${className}`}
        style={containerStyle}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            ...dividerStyle,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              color: isDark ? '#34d399' : '#059669',
              fontFamily: 'monospace',
              fontWeight: 600,
              fontSize: '12px',
              letterSpacing: '0.04em',
            }}
          >
            <FileSpreadsheetIcon size={15} color={isDark ? '#34d399' : '#059669'} />
            <span>ADMITTED SPREADSHEET / DATA EXHIBIT</span>
          </div>
          <span style={{ color: isDark ? '#71717a' : '#64748b', fontFamily: 'monospace', fontSize: '12px' }}>
            {exhibit} • U.S. v. HOLMES
          </span>
        </div>

        <div style={{ fontSize: '14px', fontWeight: 600, color: isDark ? '#f4f4f5' : '#0f172a' }}>{title}</div>

        {/* Attachment Card */}
        <div
          style={{
            backgroundColor: isDark ? '#052e16' : '#f0fdf4',
            border: isDark ? '1px solid #065f46' : '1px solid #bbf7d0',
            borderRadius: '12px',
            padding: '14px 18px',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <FileSpreadsheetIcon size={24} color={isDark ? '#10b981' : '#059669'} />
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: '13px', fontWeight: 600, color: isDark ? '#ecfdf5' : '#14532d' }}>{filename}</span>
            <span style={{ fontSize: '11px', color: isDark ? '#6ee7b7' : '#15803d', fontFamily: 'monospace' }}>
              {size}Excel Workbook Attachment
            </span>
          </div>
        </div>

        {/* Excerpt */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <span style={{ color: isDark ? '#71717a' : '#64748b', fontFamily: 'monospace', fontWeight: 600, fontSize: '11px' }}>
            DATA EXHIBIT SUMMARY &amp; REPRESENTATION
          </span>
          <div
            style={{
              backgroundColor: isDark ? '#09090b' : '#f8fafc',
              border: isDark ? '1px solid #27272a' : '1px solid #e2e8f0',
              borderLeft: '4px solid #10b981',
              borderRadius: '12px',
              padding: '14px 18px',
              color: isDark ? '#e4e4e7' : '#1e293b',
              fontSize: '13.5px',
              lineHeight: '1.6',
            }}
          >
            {displayExcerpt}
          </div>
        </div>

        {interactiveSlot}

        <div
          style={{
            borderTop: isDark ? '1px solid #27272a' : '1px solid #e2e8f0',
            paddingTop: '12px',
            color: isDark ? '#71717a' : '#64748b',
            fontSize: '11.5px',
            lineHeight: '1.5',
          }}
        >
          Extracted from official trial data exhibit ({exhibit}). Admitted evidence record in U.S. v. Holmes.
        </div>
      </div>
    );
  }

  // 5. PHOTOGRAPH VIEW (100% crash-proof Satori-compatible photographic evidence card)
  if (isPhoto) {
    const photoFilename =
      (data as any).image ? String((data as any).image).split('/').pop() : `${exhibit}_photo.png`;

    return (
      <div
        className={`glass-card rounded-2xl p-5 mb-5 border border-white/90 dark:border-zinc-800 space-y-4 ${className}`}
        style={containerStyle}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            ...dividerStyle,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              color: isDark ? '#38bdf8' : '#0284c7',
              fontFamily: 'monospace',
              fontWeight: 600,
              fontSize: '12px',
              letterSpacing: '0.04em',
            }}
          >
            <CameraIcon size={15} color={isDark ? '#38bdf8' : '#0284c7'} />
            <span>ADMITTED COURT PHOTOGRAPH</span>
          </div>
          <span style={{ color: isDark ? '#71717a' : '#64748b', fontFamily: 'monospace', fontSize: '12px' }}>
            {exhibit} • U.S. v. HOLMES
          </span>
        </div>

        <div style={{ fontSize: '14px', fontWeight: 600, color: isDark ? '#f4f4f5' : '#0f172a' }}>{title}</div>

        {/* Photo Viewport Representation */}
        <div
          style={{
            backgroundColor: isDark ? '#09090b' : '#f1f5f9',
            border: isDark ? '1px solid #27272a' : '1px solid #cbd5e1',
            borderRadius: '12px',
            padding: '24px 20px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
          }}
        >
          <CameraIcon size={32} color={isDark ? '#38bdf8' : '#0284c7'} />
          <span style={{ fontSize: '13px', fontWeight: 600, color: isDark ? '#e4e4e7' : '#1e293b' }}>
            {photoFilename}
          </span>
          <span style={{ fontSize: '10.5px', fontFamily: 'monospace', color: isDark ? '#71717a' : '#64748b' }}>
            HIGH-RESOLUTION PHOTOGRAPHIC FORENSIC EXTRACTION
          </span>
        </div>

        {/* Excerpt / Caption */}
        <div
          style={{
            backgroundColor: isDark ? '#09090b' : '#f8fafc',
            border: isDark ? '1px solid #27272a' : '1px solid #e2e8f0',
            borderLeft: '4px solid #38bdf8',
            borderRadius: '12px',
            padding: '14px 18px',
            color: isDark ? '#e4e4e7' : '#1e293b',
            fontSize: '13.5px',
            lineHeight: '1.6',
          }}
        >
          {displayExcerpt}
        </div>

        {interactiveSlot}

        <div
          style={{
            borderTop: isDark ? '1px solid #27272a' : '1px solid #e2e8f0',
            paddingTop: '12px',
            color: isDark ? '#71717a' : '#64748b',
            fontSize: '11.5px',
            lineHeight: '1.5',
          }}
        >
          Admitted trial photograph exhibit ({exhibit}). Official photographic evidence record in U.S. v. Holmes.
        </div>
      </div>
    );
  }

  // 6. PUBLISHED PRESS / MEDIA ARTICLE VIEW
  if (isArticle) {
    return (
      <div
        className={`bg-white dark:bg-zinc-900 rounded-2xl p-6 mb-5 border border-amber-200/80 dark:border-amber-900/60 shadow-sm space-y-4 ${className}`}
        style={containerStyle}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            ...dividerStyle,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              color: isDark ? '#fbbf24' : '#d97706',
              fontFamily: 'monospace',
              fontWeight: 600,
              fontSize: '12px',
              letterSpacing: '0.04em',
            }}
          >
            <NewspaperIcon size={15} color={isDark ? '#fbbf24' : '#d97706'} />
            <span>PUBLISHED PRESS / MEDIA ARTICLE</span>
          </div>
          <span style={{ color: isDark ? '#71717a' : '#64748b', fontFamily: 'monospace', fontSize: '12px' }}>
            PUBLIC RECORD • {exhibit}
          </span>
        </div>

        <div style={{ fontSize: '15px', fontWeight: 700, color: isDark ? '#f4f4f5' : '#0f172a' }}>{title}</div>
        <div style={{ fontSize: '11px', color: isDark ? '#a1a1aa' : '#64748b', fontFamily: 'monospace', marginTop: '-8px' }}>
          By {from} {timestamp ? `• ${timestamp}` : ''}
        </div>

        <div
          style={{
            backgroundColor: isDark ? '#09090b' : '#f8fafc',
            border: isDark ? '1px solid #27272a' : '1px solid #e2e8f0',
            borderLeft: '4px solid #f59e0b',
            borderRadius: '12px',
            padding: '16px 20px',
            color: isDark ? '#fef3c7' : '#78350f',
            fontSize: '14px',
            fontStyle: 'italic',
            lineHeight: '1.6',
          }}
        >
          "{displayExcerpt}"
        </div>

        {interactiveSlot}

        <div
          style={{
            borderTop: isDark ? '1px solid #27272a' : '1px solid #e2e8f0',
            paddingTop: '12px',
            color: isDark ? '#71717a' : '#64748b',
            fontSize: '11.5px',
            lineHeight: '1.5',
          }}
        >
          Admitted media publication exhibit ({exhibit}) demonstrating public representations made regarding fingerstick blood testing technology.
        </div>
      </div>
    );
  }

  // 7. DEFAULT COURT DOCUMENT VIEW
  return (
    <div
      className={`glass-card rounded-2xl p-6 mb-5 border border-white/90 dark:border-zinc-800 space-y-4 ${className}`}
      style={containerStyle}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          ...dividerStyle,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            color: isDark ? '#34d399' : '#059669',
            fontFamily: 'monospace',
            fontWeight: 600,
            fontSize: '12px',
            letterSpacing: '0.04em',
          }}
        >
          <ShieldCheckIcon size={15} color={isDark ? '#34d399' : '#059669'} />
          <span>OFFICIAL COURT DOCUMENT ADMISSION</span>
        </div>
        <span style={{ color: isDark ? '#71717a' : '#64748b', fontFamily: 'monospace', fontSize: '12px' }}>
          {exhibit} (p. {page})
        </span>
      </div>

      <div style={{ fontSize: '15px', fontWeight: 700, color: isDark ? '#f4f4f5' : '#0f172a' }}>{title}</div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <span style={{ color: isDark ? '#71717a' : '#64748b', fontFamily: 'monospace', fontWeight: 600, fontSize: '11px' }}>
          KEY ADMITTED EVIDENCE EXCERPT (PAGE {page})
        </span>
        <div
          style={{
            backgroundColor: isDark ? '#09090b' : '#f8fafc',
            border: isDark ? '1px solid #27272a' : '1px solid #e2e8f0',
            borderLeft: '4px solid #10b981',
            borderRadius: '12px',
            padding: '16px 20px',
            color: isDark ? '#e4e4e7' : '#1e293b',
            fontSize: '14px',
            lineHeight: '1.6',
          }}
        >
          {displayExcerpt}
        </div>
      </div>

      {interactiveSlot}

      <div
        style={{
          borderTop: isDark ? '1px solid #27272a' : '1px solid #e2e8f0',
          paddingTop: '12px',
          color: isDark ? '#71717a' : '#64748b',
          fontSize: '11.5px',
          lineHeight: '1.5',
        }}
      >
        Extracted from official trial record ({exhibit}, Page {page}). Admitted courtroom evidence in U.S. v. Holmes.
      </div>
    </div>
  );
};
