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

export interface ExhibitMetadataCardProps {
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
  defaultOpen?: boolean;
  className?: string;
  onToggle?: (isOpen: boolean) => void;
}

/**
 * Collapsible Exhibit Metadata card for forensic exhibit inspector.
 * Renders in a compact closed version by default, expandable to full metadata grid.
 */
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
  onToggle,
}) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  // Synchronize state when exhibit changes, ensuring it renders closed initially
  useEffect(() => {
    setIsOpen(defaultOpen);
  }, [exhibit, defaultOpen]);

  const toggle = () => {
    setIsOpen((prev) => {
      const next = !prev;
      onToggle?.(next);
      return next;
    });
  };

  const trackInfo = track ? TRACK_META[track] : null;
  const displayTags = (tags || []).filter(Boolean);
  const pageRefText = `Page ${page || 1}${isSession && messageCount && messageCount > 1 ? ` (${messageCount} messages in session)` : ''}`;
  const compactPageText = `Page ${page || 1}`;

  // CLOSED STATE VERSION
  if (!isOpen) {
    return (
      <div
        data-testid="exhibit-metadata-closed"
        onClick={toggle}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            toggle();
          }
        }}
        role="button"
        tabIndex={0}
        aria-expanded={false}
        aria-label="Expand Exhibit Metadata"
        className={`glass-card rounded-2xl border border-white/90 dark:border-white/[0.08] p-4 sm:p-4.5 mb-5 transition-all cursor-pointer hover:border-slate-300 dark:hover:border-white/[0.16] shadow-xs group select-none text-xs mono ${className}`}
      >
        {/* Header Row */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs mono text-slate-500 dark:text-zinc-400 uppercase tracking-wider font-bold truncate">
              EXHIBIT METADATA
            </span>
            {trackInfo && (
              <span
                className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold shrink-0 ${trackInfo.className}`}
              >
                {trackInfo.label}
              </span>
            )}
            <span className="font-semibold text-slate-900 dark:text-zinc-100 bg-slate-100/90 dark:bg-white/[0.06] px-2 py-0.5 rounded border border-slate-200/80 dark:border-white/[0.1] text-xs shrink-0">
              {exhibit}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[11px] mono text-slate-500 dark:text-zinc-400 group-hover:text-slate-800 dark:group-hover:text-zinc-200 flex items-center gap-1 font-semibold transition-colors">
              <span className="hidden sm:inline">EXPAND</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 group-hover:text-slate-700 dark:group-hover:text-zinc-300 transition-transform duration-200" />
            </span>
          </div>
        </div>

        {/* Compact Summary Row */}
        <div className="pt-2.5 mt-2.5 border-t border-slate-100 dark:border-white/[0.07] flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0 truncate text-slate-600 dark:text-zinc-400">
            <span className="font-semibold text-slate-800 dark:text-zinc-200 truncate uppercase">
              {formatLabel}
            </span>
            {bates && (
              <>
                <span className="text-slate-300 dark:text-zinc-600 shrink-0">•</span>
                <span className="text-slate-500 dark:text-zinc-400 shrink-0">{bates}</span>
              </>
            )}
            {!bates && (page || 1) && (
              <>
                <span className="text-slate-300 dark:text-zinc-600 shrink-0">•</span>
                <span className="text-slate-500 dark:text-zinc-400 shrink-0">{compactPageText}</span>
              </>
            )}
            {timestamp && (
              <>
                <span className="text-slate-300 dark:text-zinc-600 shrink-0">•</span>
                <span className="text-slate-500 dark:text-zinc-400 truncate">{timestamp}</span>
              </>
            )}
          </div>
          <span className="text-[11px] mono text-indigo-600 dark:text-sky-400 group-hover:text-indigo-800 dark:group-hover:text-sky-300 font-medium shrink-0">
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
      className={`glass-card rounded-2xl p-4 sm:p-5 mb-5 space-y-3 text-xs mono border border-white/90 dark:border-white/[0.08] shadow-xs transition-all ${className}`}
    >
      {/* Header Row with Collapse Button */}
      <button
        type="button"
        onClick={toggle}
        className="w-full flex items-center justify-between gap-3 text-left group cursor-pointer focus:outline-hidden pb-2.5 border-b border-slate-100 dark:border-white/[0.07]"
        aria-expanded={true}
        aria-label="Collapse Exhibit Metadata"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs mono text-slate-500 dark:text-zinc-400 uppercase tracking-wider font-bold truncate">
            EXHIBIT METADATA
          </span>
          {trackInfo && (
            <span
              className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold shrink-0 ${trackInfo.className}`}
            >
              {trackInfo.label}
            </span>
          )}
          <span className="font-semibold text-slate-900 dark:text-zinc-100 bg-slate-100/90 dark:bg-white/[0.06] px-2 py-0.5 rounded border border-slate-200/80 dark:border-white/[0.1] text-xs shrink-0">
            {exhibit}
          </span>
        </div>

        <span className="text-[11px] mono text-slate-500 dark:text-zinc-400 group-hover:text-slate-800 dark:group-hover:text-zinc-200 flex items-center gap-1 font-semibold shrink-0 transition-colors">
          <span className="hidden sm:inline">COLLAPSE</span>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 group-hover:text-slate-700 dark:group-hover:text-zinc-300 transition-transform duration-200 rotate-180" />
        </span>
      </button>

      {/* Grid Fields */}
      <div className="space-y-2.5">
        <div className="flex justify-between items-center text-slate-500 dark:text-zinc-400 gap-2">
          <span>EXHIBIT ID:</span>
          <div className="flex items-center gap-1.5">
            {trackInfo && (
              <span
                className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${trackInfo.className}`}
              >
                {trackInfo.label}
              </span>
            )}
            <span className="font-semibold text-slate-900 dark:text-zinc-100 bg-slate-100/90 dark:bg-white/[0.06] px-2 py-0.5 rounded border border-slate-200/80 dark:border-white/[0.1]">
              {exhibit}
            </span>
          </div>
        </div>

        <div className="flex justify-between items-center text-slate-500 dark:text-zinc-400">
          <span>EVIDENCE FORMAT:</span>
          <span className="font-semibold text-slate-900 dark:text-zinc-100 uppercase">
            {formatLabel}
          </span>
        </div>

        {bates && (
          <div className="flex justify-between items-center text-slate-500 dark:text-zinc-400">
            <span>BATES STAMP:</span>
            <span className="font-semibold text-slate-800 dark:text-zinc-200">{bates}</span>
          </div>
        )}

        {audioFile ? (
          <div className="flex justify-between items-center text-slate-500 dark:text-zinc-400">
            <span>AUDIO FILE:</span>
            <span className="font-semibold text-purple-700 dark:text-purple-300 truncate max-w-[160px] sm:max-w-[280px]">
              {audioFile}
              {audioDuration ? ` (${audioDuration})` : ''}
            </span>
          </div>
        ) : (
          <div className="flex justify-between items-center text-slate-500 dark:text-zinc-400">
            <span>PAGE REFERENCE:</span>
            <span className="font-semibold text-slate-900 dark:text-zinc-100">{pageRefText}</span>
          </div>
        )}

        {timestamp && (
          <div className="flex justify-between items-center text-slate-500 dark:text-zinc-400">
            <span>TIMESTAMP:</span>
            <span className="text-slate-700 dark:text-zinc-300">{timestamp}</span>
          </div>
        )}

        {displayTags.length > 0 && (
          <div className="pt-2 border-t border-slate-200/60 dark:border-white/[0.07] flex items-center justify-between gap-2 flex-wrap">
            <span className="text-slate-500 dark:text-zinc-400 text-[10px]">EVIDENCE TAGS:</span>
            <div className="flex flex-wrap gap-1 justify-end">
              {displayTags.slice(0, 6).map((tag, i) => (
                <span
                  key={i}
                  className="text-[10px] font-sans font-medium px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/[0.05] text-slate-700 dark:text-zinc-300 border border-slate-200/80 dark:border-white/[0.08]"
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
