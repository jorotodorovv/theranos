import React from 'react';
import { ChevronDown } from 'lucide-react';
import { TRACK_DEFINITIONS } from '../utils/exhibitTypes';

export const TRACK_META: Record<
  string,
  { label: string; className: string }
> = {
  public_representation: {
    get label() {
      return TRACK_DEFINITIONS.public_representation?.label || 'Public Representation';
    },
    get className() {
      return TRACK_DEFINITIONS.public_representation?.badgeClass || 'bg-teal-50 border-teal-200 text-teal-800';
    },
  },
  regulatory: {
    get label() {
      return TRACK_DEFINITIONS.regulatory?.label || 'Regulatory & Audits';
    },
    get className() {
      return TRACK_DEFINITIONS.regulatory?.badgeClass || 'bg-amber-50 border-amber-200 text-amber-800';
    },
  },
  private_reality: {
    get label() {
      return TRACK_DEFINITIONS.private_reality?.label || 'Private Reality';
    },
    get className() {
      return TRACK_DEFINITIONS.private_reality?.badgeClass || 'bg-rose-50 border-rose-200 text-rose-800';
    },
  },
};

// Pure SVG Icon compatible with both React DOM and Satori (no React hooks / context)
export const ChevronDownIcon: React.FC<{ size?: number; color?: string; style?: React.CSSProperties }> = ({
  size = 14,
  color = 'currentColor',
  style,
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
    style={{ flexShrink: 0, ...style }}
  >
    <path d="m6 9 6 6 6-6" />
  </svg>
);

export interface ExhibitMetadataCardProps {
  exhibit: string;
  track?: string;
  formatLabel: string;
  bates?: string | null;
  page?: number;
  isSession?: boolean;
  messageCount?: number;
  audioFile?: string | null;
  audioDuration?: string | null;
  timestamp?: string;
  tags?: string[];
  defaultOpen?: boolean;
  className?: string;
}

export interface ExhibitMetadataViewProps {
  exhibit: string;
  track?: string;
  formatLabel: string;
  bates?: string | null;
  page?: number;
  isSession?: boolean;
  messageCount?: number;
  audioFile?: string | null;
  audioDuration?: string | null;
  timestamp?: string;
  tags?: string[];
  isOpen?: boolean;
  isOg?: boolean;
  theme?: 'light' | 'dark';
  className?: string;
  style?: React.CSSProperties;
  onToggle?: () => void;
}

export const ExhibitMetadataView: React.FC<ExhibitMetadataViewProps> = ({
  exhibit,
  track,
  formatLabel,
  bates,
  page,
  isSession,
  messageCount,
  audioFile,
  audioDuration,
  timestamp,
  tags = [],
  isOpen = false,
  isOg = false,
  theme = 'dark',
  className = '',
  style = {},
  onToggle,
}) => {
  const isDark = theme !== 'light';
  const trackInfo = track ? TRACK_META[track] : null;
  const displayTags = (tags || []).filter(Boolean);
  const pageRefText = `Page ${page || 1}${isSession && messageCount && messageCount > 1 ? ` (${messageCount} messages in session)` : ''}`;
  const compactPageText = `Page ${page || 1}`;

  // Common card container styling for OG and DOM
  const containerStyle: React.CSSProperties = {
    backgroundColor: isDark ? '#18181b' : '#ffffff',
    border: isDark ? '1px solid #27272a' : '1px solid #e2e8f0',
    borderRadius: '16px',
    padding: '16px 20px',
    display: 'flex',
    flexDirection: 'column',
    boxSizing: 'border-box',
    color: isDark ? '#f4f4f5' : '#0f172a',
    ...style,
  };

  const trackBadgeStyle: React.CSSProperties = {
    backgroundColor: isDark ? '#ffffff' : (track === 'private_reality' ? '#fff1f2' : track === 'regulatory' ? '#fffbeb' : '#f0f9ff'),
    border: isDark ? '1px solid #fecdd3' : (track === 'private_reality' ? '1px solid #fecdd3' : track === 'regulatory' ? '1px solid #fde68a' : '1px solid #bae6fd'),
    color: isDark ? '#be123c' : (track === 'private_reality' ? '#e11d48' : track === 'regulatory' ? '#d97706' : '#0284c7'),
    borderRadius: '9999px',
    padding: '2px 8px',
    fontSize: '10px',
    fontWeight: 700,
    display: 'flex',
    alignItems: 'center',
    flexShrink: 0,
  };

  const exhBadgeStyle: React.CSSProperties = {
    backgroundColor: isDark ? '#27272a' : '#f1f5f9',
    border: isDark ? '1px solid #3f3f46' : '1px solid #cbd5e1',
    color: isDark ? '#f4f4f5' : '#0f172a',
    borderRadius: '4px',
    padding: '2px 8px',
    fontSize: '11px',
    fontWeight: 600,
    display: 'flex',
    alignItems: 'center',
    flexShrink: 0,
  };

  // CLOSED STATE VERSION
  if (!isOpen) {
    return (
      <div
        data-testid="exhibit-metadata-closed"
        onClick={() => onToggle?.()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onToggle?.();
          }
        }}
        role="button"
        tabIndex={0}
        aria-expanded={false}
        aria-label="Expand Exhibit Metadata"
        className={`glass-card rounded-2xl border border-white/90 dark:border-zinc-800 p-4 sm:p-4.5 mb-5 transition-all cursor-pointer hover:border-slate-300 dark:hover:border-zinc-700 shadow-xs group select-none text-xs mono ${className}`}
        style={isOg ? containerStyle : undefined}
      >
        <div
          className="flex items-center justify-between gap-2"
          style={isOg ? { display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' } : undefined}
        >
          <div
            className="flex items-center gap-2 min-w-0"
            style={isOg ? { display: 'flex', alignItems: 'center', gap: '8px' } : undefined}
          >
            <span
              className="text-xs mono text-slate-500 dark:text-zinc-400 uppercase tracking-wider font-bold truncate"
              style={isOg ? { fontSize: '11px', fontFamily: 'monospace', color: isDark ? '#71717a' : '#64748b', fontWeight: 700 } : undefined}
            >
              EXHIBIT METADATA
            </span>
            {trackInfo && (
              <span
                className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold shrink-0 ${trackInfo.className}`}
                style={isOg ? trackBadgeStyle : undefined}
              >
                {trackInfo.label}
              </span>
            )}
            <span
              className="font-semibold text-slate-900 dark:text-zinc-100 bg-slate-100/90 dark:bg-zinc-800 px-2 py-0.5 rounded border border-slate-200/80 dark:border-zinc-700 text-xs shrink-0"
              style={isOg ? exhBadgeStyle : undefined}
            >
              {exhibit}
            </span>
          </div>

          <div
            className="flex items-center gap-1 shrink-0"
            style={isOg ? { display: 'flex', alignItems: 'center', gap: '4px' } : undefined}
          >
            <span
              className="text-[11px] mono text-slate-500 group-hover:text-slate-800 dark:group-hover:text-zinc-300 flex items-center gap-1 font-semibold transition-colors"
              style={isOg ? { fontSize: '10px', fontFamily: 'monospace', color: isDark ? '#71717a' : '#64748b', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' } : undefined}
            >
              <span className={isOg ? '' : 'hidden sm:inline'}>EXPAND</span>
              {isOg ? (
                <ChevronDownIcon size={13} color={isDark ? '#71717a' : '#64748b'} />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-600 dark:text-zinc-500 dark:group-hover:text-zinc-300 transition-transform group-hover:translate-y-0.5 shrink-0" />
              )}
            </span>
          </div>
        </div>

        {/* Compact Summary Row */}
        <div
          className="pt-2.5 mt-2.5 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between gap-2 text-xs"
          style={isOg ? { display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '8px', marginTop: '8px', borderTop: isDark ? '1px solid #27272a' : '1px solid #e2e8f0', fontSize: '11px' } : undefined}
        >
          <div
            className="flex items-center gap-2 min-w-0 truncate"
            style={isOg ? { display: 'flex', alignItems: 'center', gap: '8px' } : undefined}
          >
            <span
              className="text-slate-800 dark:text-zinc-200 truncate uppercase font-semibold"
              style={isOg ? { color: isDark ? '#f4f4f5' : '#0f172a', fontWeight: 700 } : undefined}
            >
              {formatLabel}
            </span>
            {bates && (
              <>
                <span className="text-slate-300 dark:text-zinc-600 shrink-0" style={isOg ? { color: isDark ? '#71717a' : '#94a3b8' } : undefined}>•</span>
                <span className="text-slate-500 dark:text-zinc-400 shrink-0" style={isOg ? { color: isDark ? '#a1a1aa' : '#64748b' } : undefined}>
                  {bates}
                </span>
              </>
            )}
            {page && !audioFile && (
              <>
                <span className="text-slate-300 dark:text-zinc-600 shrink-0" style={isOg ? { color: isDark ? '#71717a' : '#94a3b8' } : undefined}>•</span>
                <span className="text-slate-500 dark:text-zinc-400 shrink-0" style={isOg ? { color: isDark ? '#a1a1aa' : '#64748b' } : undefined}>
                  {compactPageText}
                </span>
              </>
            )}
            {timestamp && (
              <>
                <span className="text-slate-300 dark:text-zinc-600 shrink-0" style={isOg ? { color: isDark ? '#71717a' : '#94a3b8' } : undefined}>•</span>
                <span className="text-slate-500 dark:text-zinc-400 truncate" style={isOg ? { color: isDark ? '#a1a1aa' : '#64748b' } : undefined}>
                  {timestamp}
                </span>
              </>
            )}
          </div>

          <span
            className="text-[11px] mono text-indigo-600 dark:text-indigo-400 group-hover:text-indigo-700 dark:group-hover:text-indigo-300 font-semibold shrink-0"
            style={isOg ? { color: isDark ? '#818cf8' : '#4f46e5', fontSize: '10px', fontWeight: 600 } : undefined}
          >
            Show metadata &rarr;
          </span>
        </div>
      </div>
    );
  }

  // OPENED STATE VERSION (Default for OG Card)
  return (
    <div
      data-testid="exhibit-metadata-opened"
      role="region"
      aria-label="Exhibit Metadata"
      className={`glass-card rounded-2xl p-4 sm:p-5 mb-5 space-y-3 text-xs mono border border-white/90 dark:border-zinc-800 shadow-xs transition-all ${className}`}
      style={isOg ? containerStyle : undefined}
    >
      {/* Header Row with Collapse Button */}
      <div
        onClick={() => onToggle?.()}
        className="w-full flex items-center justify-between gap-3 text-left group cursor-pointer focus:outline-hidden pb-2.5 border-b border-slate-100 dark:border-zinc-800"
        role={isOg ? undefined : 'button'}
        tabIndex={isOg ? undefined : 0}
        aria-expanded={true}
        aria-label="Collapse Exhibit Metadata"
        style={isOg ? { display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '10px', borderBottom: isDark ? '1px solid #27272a' : '1px solid #e2e8f0', width: '100%' } : undefined}
      >
        <div
          className="flex items-center gap-2 min-w-0"
          style={isOg ? { display: 'flex', alignItems: 'center', gap: '8px' } : undefined}
        >
          <span
            className="text-xs mono text-slate-500 dark:text-zinc-400 uppercase tracking-wider font-bold truncate"
            style={isOg ? { fontSize: '11px', fontFamily: 'monospace', color: isDark ? '#71717a' : '#64748b', fontWeight: 700 } : undefined}
          >
            EXHIBIT METADATA
          </span>
          {trackInfo && (
            <span
              className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold shrink-0 ${trackInfo.className}`}
              style={isOg ? trackBadgeStyle : undefined}
            >
              {trackInfo.label}
            </span>
          )}
          <span
            className="font-semibold text-slate-900 dark:text-zinc-100 bg-slate-100/90 dark:bg-zinc-800 px-2 py-0.5 rounded border border-slate-200/80 dark:border-zinc-700 text-xs shrink-0"
            style={isOg ? exhBadgeStyle : undefined}
          >
            {exhibit}
          </span>
        </div>

        <span
          className="text-[11px] mono text-slate-500 group-hover:text-slate-800 flex items-center gap-1 font-semibold shrink-0 transition-colors"
          style={isOg ? { fontSize: '10px', fontFamily: 'monospace', color: isDark ? '#71717a' : '#64748b', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' } : undefined}
        >
          <span className={isOg ? '' : 'hidden sm:inline'}>COLLAPSE</span>
          {isOg ? (
            <ChevronDownIcon size={13} color={isDark ? '#71717a' : '#64748b'} style={{ transform: 'rotate(180deg)' }} />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-600 dark:text-zinc-500 dark:group-hover:text-zinc-300 transition-transform rotate-180 shrink-0" />
          )}
        </span>
      </div>

      {/* Structured 2-column key-value grid */}
      <div
        className="space-y-2 pt-1"
        style={isOg ? { display: 'flex', flexDirection: 'column', gap: '10px', paddingTop: '4px' } : undefined}
      >
        <div
          className="flex justify-between items-center text-slate-500 dark:text-zinc-400 gap-2"
          style={isOg ? { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } : undefined}
        >
          <span style={isOg ? { color: isDark ? '#71717a' : '#64748b' } : undefined}>EXHIBIT ID:</span>
          <div
            className="flex items-center gap-1.5"
            style={isOg ? { display: 'flex', alignItems: 'center', gap: '6px' } : undefined}
          >
            {trackInfo && (
              <span
                className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${trackInfo.className}`}
                style={isOg ? trackBadgeStyle : undefined}
              >
                {trackInfo.label}
              </span>
            )}
            <span
              className="font-semibold text-slate-900 dark:text-zinc-100 bg-slate-100/90 dark:bg-zinc-800 px-2 py-0.5 rounded border border-slate-200/80 dark:border-zinc-700"
              style={isOg ? exhBadgeStyle : undefined}
            >
              {exhibit}
            </span>
          </div>
        </div>

        <div
          className="flex justify-between items-center text-slate-500 dark:text-zinc-400"
          style={isOg ? { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } : undefined}
        >
          <span style={isOg ? { color: isDark ? '#71717a' : '#64748b' } : undefined}>EVIDENCE FORMAT:</span>
          <span
            className="font-semibold text-slate-900 dark:text-zinc-100 uppercase"
            style={isOg ? { color: isDark ? '#f4f4f5' : '#0f172a', fontWeight: 700 } : undefined}
          >
            {formatLabel}
          </span>
        </div>

        {bates && (
          <div
            className="flex justify-between items-center text-slate-500 dark:text-zinc-400"
            style={isOg ? { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } : undefined}
          >
            <span style={isOg ? { color: isDark ? '#71717a' : '#64748b' } : undefined}>BATES STAMP:</span>
            <span
              className="font-semibold text-slate-800 dark:text-zinc-200"
              style={isOg ? { color: isDark ? '#e4e4e7' : '#1e293b', fontWeight: 600 } : undefined}
            >
              {bates}
            </span>
          </div>
        )}

        {audioFile ? (
          <div
            className="flex justify-between items-center text-slate-500 dark:text-zinc-400"
            style={isOg ? { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } : undefined}
          >
            <span style={isOg ? { color: isDark ? '#71717a' : '#64748b' } : undefined}>AUDIO FILE:</span>
            <span
              className="font-semibold text-purple-700 dark:text-purple-300 truncate max-w-[160px] sm:max-w-[280px]"
              style={isOg ? { color: isDark ? '#c084fc' : '#7c3aed', fontWeight: 600 } : undefined}
            >
              {audioFile}
              {audioDuration ? ` (${audioDuration})` : ''}
            </span>
          </div>
        ) : (
          <div
            className="flex justify-between items-center text-slate-500 dark:text-zinc-400"
            style={isOg ? { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } : undefined}
          >
            <span style={isOg ? { color: isDark ? '#71717a' : '#64748b' } : undefined}>PAGE REFERENCE:</span>
            <span
              className="font-semibold text-slate-900 dark:text-zinc-100"
              style={isOg ? { color: isDark ? '#f4f4f5' : '#0f172a', fontWeight: 600 } : undefined}
            >
              {pageRefText}
            </span>
          </div>
        )}

        {timestamp && (
          <div
            className="flex justify-between items-center text-slate-500 dark:text-zinc-400"
            style={isOg ? { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } : undefined}
          >
            <span style={isOg ? { color: isDark ? '#71717a' : '#64748b' } : undefined}>TIMESTAMP:</span>
            <span
              className="text-slate-700 dark:text-zinc-300"
              style={isOg ? { color: isDark ? '#d4d4d8' : '#334155' } : undefined}
            >
              {timestamp}
            </span>
          </div>
        )}

        {displayTags.length > 0 && (
          <div
            className="pt-2 border-t border-slate-200/60 dark:border-zinc-800 flex items-center justify-between gap-2 flex-wrap"
            style={isOg ? { display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '8px', borderTop: isDark ? '1px solid #27272a' : '1px solid #e2e8f0' } : undefined}
          >
            <span
              className="text-slate-500 dark:text-zinc-400 text-[10px]"
              style={isOg ? { color: isDark ? '#71717a' : '#64748b', fontSize: '10px' } : undefined}
            >
              EVIDENCE TAGS:
            </span>
            <div
              className="flex flex-wrap gap-1 justify-end"
              style={isOg ? { display: 'flex', gap: '6px' } : undefined}
            >
              {displayTags.slice(0, 6).map((tag, i) => (
                <span
                  key={i}
                  className="text-[10px] font-sans font-medium px-2 py-0.5 rounded-full bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 border border-slate-200/80 dark:border-zinc-700"
                  style={isOg ? {
                    backgroundColor: isDark ? '#27272a' : '#f1f5f9',
                    border: isDark ? '1px solid #3f3f46' : '1px solid #cbd5e1',
                    color: isDark ? '#d4d4d8' : '#334155',
                    borderRadius: '9999px',
                    padding: '2px 8px',
                    fontSize: '10px',
                    fontFamily: 'sans-serif',
                  } : undefined}
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const ExhibitMetadataCard: React.FC<ExhibitMetadataCardProps> = ({
  exhibit,
  track,
  formatLabel,
  bates,
  page,
  isSession,
  messageCount,
  audioFile,
  audioDuration,
  timestamp,
  tags = [],
  defaultOpen = false,
  className = '',
}) => {
  const [isOpen, setIsOpen] = React.useState(defaultOpen);

  return (
    <ExhibitMetadataView
      exhibit={exhibit}
      track={track}
      formatLabel={formatLabel}
      bates={bates}
      page={page}
      isSession={isSession}
      messageCount={messageCount}
      audioFile={audioFile}
      audioDuration={audioDuration}
      timestamp={timestamp}
      tags={tags}
      isOpen={isOpen}
      isOg={false}
      className={className}
      onToggle={() => setIsOpen((prev) => !prev)}
    />
  );
};
