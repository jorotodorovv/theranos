import React, { useState, useEffect } from 'react';
import { ChevronDown } from 'lucide-react';
import { TRACK_DEFINITIONS } from '../utils/exhibitTypes';

export const TRACK_META: Record<
  string,
  { label: string; className: string }
> = {
  public_representation: {
    get label() {
      return TRACK_DEFINITIONS.public_representation.label;
    },
    get className() {
      return TRACK_DEFINITIONS.public_representation.badgeClass;
    },
  },
  regulatory: {
    get label() {
      return TRACK_DEFINITIONS.regulatory.label;
    },
    get className() {
      return TRACK_DEFINITIONS.regulatory.badgeClass;
    },
  },
  private_reality: {
    get label() {
      return TRACK_DEFINITIONS.private_reality.label;
    },
    get className() {
      return TRACK_DEFINITIONS.private_reality.badgeClass;
    },
  },
};

export const ChevronDownIcon: React.FC<{ size?: number; color?: string; className?: string; style?: React.CSSProperties }> = ({
  size = 14,
  color = 'currentColor',
  className,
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
    className={className}
    style={{ flexShrink: 0, ...style }}
  >
    <path d="m6 9 6 6 6-6" />
  </svg>
);

export interface ExhibitMetadataViewProps {
  exhibit: string;
  track?: 'private_reality' | 'public_representation' | 'regulatory' | string;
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
  className = '',
  style = {},
  onToggle,
}) => {
  const trackInfo = track ? TRACK_META[track] : null;
  const displayTags = (tags || []).filter(Boolean);
  const pageRefText = `Page ${page || 1}${isSession && messageCount && messageCount > 1 ? ` (${messageCount} messages in session)` : ''}`;
  const compactPageText = `Page ${page || 1}`;

  // Common card container styling for OG and DOM
  const containerStyle: React.CSSProperties = {
    backgroundColor: '#18181b',
    border: '1px solid #27272a',
    borderRadius: '16px',
    padding: isOg ? '16px 20px' : '16px 20px',
    display: 'flex',
    flexDirection: 'column',
    boxSizing: 'border-box',
    color: '#f4f4f5',
    ...style,
  };

  const trackBadgeStyle: React.CSSProperties = {
    backgroundColor: '#ffffff',
    border: '1px solid #fecdd3',
    color: '#be123c',
    borderRadius: '9999px',
    padding: '2px 8px',
    fontSize: '10px',
    fontWeight: 700,
    display: 'flex',
    alignItems: 'center',
    flexShrink: 0,
  };

  const exhBadgeStyle: React.CSSProperties = {
    backgroundColor: '#27272a',
    border: '1px solid #3f3f46',
    color: '#f4f4f5',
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
        {/* Header Row */}
        <div
          className="flex items-center justify-between gap-3"
          style={isOg ? { display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' } : undefined}
        >
          <div
            className="flex items-center gap-2 min-w-0"
            style={isOg ? { display: 'flex', alignItems: 'center', gap: '8px' } : undefined}
          >
            <span
              className="text-xs mono text-slate-500 dark:text-zinc-400 uppercase tracking-wider font-bold truncate"
              style={isOg ? { fontSize: '11px', fontFamily: 'monospace', color: '#71717a', fontWeight: 700 } : undefined}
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
            className="flex items-center gap-1.5 shrink-0"
            style={isOg ? { display: 'flex', alignItems: 'center', gap: '4px' } : undefined}
          >
            <span
              className="text-[11px] mono text-slate-500 dark:text-zinc-400 group-hover:text-slate-800 dark:group-hover:text-zinc-200 flex items-center gap-1 font-semibold transition-colors"
              style={isOg ? { fontSize: '10px', fontFamily: 'monospace', color: '#71717a', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' } : undefined}
            >
              <span className={isOg ? '' : 'hidden sm:inline'}>EXPAND</span>
              {isOg ? (
                <ChevronDownIcon size={13} color="#71717a" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 group-hover:text-slate-700 dark:group-hover:text-zinc-300 transition-transform duration-200" />
              )}
            </span>
          </div>
        </div>

        {/* Compact Summary Row */}
        <div
          className="pt-2.5 mt-2.5 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between gap-2 text-xs"
          style={isOg ? { display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '8px', marginTop: '8px', borderTop: '1px solid #27272a', fontSize: '11px' } : undefined}
        >
          <div
            className="flex items-center gap-2 min-w-0 truncate text-slate-600 dark:text-zinc-400"
            style={isOg ? { display: 'flex', alignItems: 'center', gap: '8px' } : undefined}
          >
            <span
              className="font-semibold text-slate-800 dark:text-zinc-200 truncate uppercase"
              style={isOg ? { color: '#f4f4f5', fontWeight: 700 } : undefined}
            >
              {formatLabel}
            </span>
            {bates && (
              <>
                <span className="text-slate-300 dark:text-zinc-600 shrink-0">•</span>
                <span className="text-slate-500 dark:text-zinc-400 shrink-0" style={isOg ? { color: '#a1a1aa' } : undefined}>
                  {bates}
                </span>
              </>
            )}
            {!bates && (page || 1) && (
              <>
                <span className="text-slate-300 dark:text-zinc-600 shrink-0">•</span>
                <span className="text-slate-500 dark:text-zinc-400 shrink-0" style={isOg ? { color: '#a1a1aa' } : undefined}>
                  {compactPageText}
                </span>
              </>
            )}
            {timestamp && (
              <>
                <span className="text-slate-300 dark:text-zinc-600 shrink-0">•</span>
                <span className="text-slate-500 dark:text-zinc-400 truncate" style={isOg ? { color: '#a1a1aa' } : undefined}>
                  {timestamp}
                </span>
              </>
            )}
          </div>

          <span
            className="text-[11px] mono text-indigo-600 dark:text-indigo-400 group-hover:text-indigo-800 dark:group-hover:text-indigo-300 font-medium shrink-0"
            style={isOg ? { color: '#818cf8', fontSize: '10px', fontWeight: 600 } : undefined}
          >
            Show metadata &rarr;
          </span>
        </div>
      </div>
    );
  }

  // OPENED STATE VERSION (Matches reference exhibit metadata grid)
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
        style={isOg ? { display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '10px', borderBottom: '1px solid #27272a', width: '100%' } : undefined}
      >
        <div
          className="flex items-center gap-2 min-w-0"
          style={isOg ? { display: 'flex', alignItems: 'center', gap: '8px' } : undefined}
        >
          <span
            className="text-xs mono text-slate-500 dark:text-zinc-400 uppercase tracking-wider font-bold truncate"
            style={isOg ? { fontSize: '11px', fontFamily: 'monospace', color: '#71717a', fontWeight: 700 } : undefined}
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
          style={isOg ? { fontSize: '10px', fontFamily: 'monospace', color: '#71717a', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' } : undefined}
        >
          <span className={isOg ? '' : 'hidden sm:inline'}>COLLAPSE</span>
          {isOg ? (
            <ChevronDownIcon size={13} color="#71717a" style={{ transform: 'rotate(180deg)' }} />
          ) : (
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 group-hover:text-slate-700 dark:group-hover:text-zinc-300 transition-transform duration-200 rotate-180" />
          )}
        </span>
      </div>

      {/* Grid Fields */}
      <div
        className="space-y-2.5"
        style={isOg ? { display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '11px', fontFamily: 'monospace', width: '100%' } : undefined}
      >
        <div
          className="flex justify-between items-center text-slate-500 dark:text-zinc-400 gap-2"
          style={isOg ? { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } : undefined}
        >
          <span style={isOg ? { color: '#71717a' } : undefined}>EXHIBIT ID:</span>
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
          <span style={isOg ? { color: '#71717a' } : undefined}>EVIDENCE FORMAT:</span>
          <span
            className="font-semibold text-slate-900 dark:text-zinc-100 uppercase"
            style={isOg ? { color: '#f4f4f5', fontWeight: 700 } : undefined}
          >
            {formatLabel}
          </span>
        </div>

        {bates && (
          <div
            className="flex justify-between items-center text-slate-500 dark:text-zinc-400"
            style={isOg ? { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } : undefined}
          >
            <span style={isOg ? { color: '#71717a' } : undefined}>BATES STAMP:</span>
            <span
              className="font-semibold text-slate-800 dark:text-zinc-200"
              style={isOg ? { color: '#e4e4e7', fontWeight: 600 } : undefined}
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
            <span style={isOg ? { color: '#71717a' } : undefined}>AUDIO FILE:</span>
            <span
              className="font-semibold text-purple-700 dark:text-purple-300 truncate max-w-[160px] sm:max-w-[280px]"
              style={isOg ? { color: '#c084fc', fontWeight: 600 } : undefined}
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
            <span style={isOg ? { color: '#71717a' } : undefined}>PAGE REFERENCE:</span>
            <span
              className="font-semibold text-slate-900 dark:text-zinc-100"
              style={isOg ? { color: '#f4f4f5', fontWeight: 600 } : undefined}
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
            <span style={isOg ? { color: '#71717a' } : undefined}>TIMESTAMP:</span>
            <span
              className="text-slate-700 dark:text-zinc-300"
              style={isOg ? { color: '#d4d4d8' } : undefined}
            >
              {timestamp}
            </span>
          </div>
        )}

        {displayTags.length > 0 && (
          <div
            className="pt-2 border-t border-slate-200/60 dark:border-zinc-800 flex items-center justify-between gap-2 flex-wrap"
            style={isOg ? { display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '8px', borderTop: '1px solid #27272a' } : undefined}
          >
            <span
              className="text-slate-500 dark:text-zinc-400 text-[10px]"
              style={isOg ? { color: '#71717a', fontSize: '10px' } : undefined}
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
                    backgroundColor: '#27272a',
                    border: '1px solid #3f3f46',
                    color: '#d4d4d8',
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

export type ExhibitMetadataCardProps = Omit<ExhibitMetadataViewProps, 'isOpen' | 'onToggle'> & {
  onToggle?: (isOpen: boolean) => void;
  defaultOpen?: boolean;
};

/**
 * Collapsible Exhibit Metadata card for forensic exhibit inspector.
 * Renders in a compact closed version by default, expandable to full metadata grid.
 */
export const ExhibitMetadataCard: React.FC<ExhibitMetadataCardProps> = ({
  defaultOpen = false,
  onToggle,
  ...props
}) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  useEffect(() => {
    setIsOpen(defaultOpen);
  }, [props.exhibit, defaultOpen]);

  const handleToggle = () => {
    setIsOpen((prev) => {
      const next = !prev;
      onToggle?.(next);
      return next;
    });
  };

  return <ExhibitMetadataView {...props} isOpen={isOpen} onToggle={handleToggle} />;
};
