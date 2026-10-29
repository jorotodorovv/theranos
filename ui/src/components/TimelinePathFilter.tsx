import React, { useState, useRef, useEffect } from 'react';
import { Check, ChevronDown, X, GitFork } from 'lucide-react';
import type { CountSummary } from '../utils/counts';

export type TimelineTrack = 'all' | 'private_reality' | 'public_representation' | 'regulatory';

export interface TrackOption {
  id: TimelineTrack;
  label: string;
  shortLabel: string;
  description: string;
  dotColor: string;
}

export const TIMELINE_TRACKS: TrackOption[] = [
  {
    id: 'all',
    label: 'All Paths',
    shortLabel: 'All Paths',
    description: 'Public, Regulatory & Private tracks',
    dotColor: 'bg-slate-400',
  },
  {
    id: 'public_representation',
    label: 'Public Representation',
    shortLabel: 'Public',
    description: 'Media, press & public claims',
    dotColor: 'bg-teal-500',
  },
  {
    id: 'regulatory',
    label: 'Regulatory & Audits',
    shortLabel: 'Regulatory',
    description: 'FDA, CMS & inspection audits',
    dotColor: 'bg-violet-500',
  },
  {
    id: 'private_reality',
    label: 'Private Reality',
    shortLabel: 'Private',
    description: 'Internal comms & lab truth',
    dotColor: 'bg-rose-500',
  },
];

interface TimelinePathFilterProps {
  selectedTrack?: TimelineTrack;
  onSelectTrack: (track: TimelineTrack) => void;
  trackTotals?: Record<string, CountSummary> | null;
  totalRecords?: number;
}

/**
 * Dropdown filter pill allowing users to switch between All Paths,
 * Public Representation, Regulatory & Audits, or Private Reality.
 */
export const TimelinePathFilter: React.FC<TimelinePathFilterProps> = ({
  selectedTrack = 'all',
  onSelectTrack,
  trackTotals,
  totalRecords,
}) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const isActive = selectedTrack !== 'all' && Boolean(selectedTrack);
  const currentTrackInfo = TIMELINE_TRACKS.find((t) => t.id === selectedTrack);

  return (
    <div ref={ref} className="xl:relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`flex items-center gap-2 pl-3 pr-3.5 py-1.5 rounded-full transition-all border shadow-sm cursor-pointer select-none ${
          isActive
            ? 'bg-slate-900 dark:bg-slate-800 text-white border-slate-900 dark:border-slate-700 ring-2 ring-slate-900/15 dark:ring-white/10'
            : 'glass-card text-slate-800 dark:text-slate-200 border-white/90 dark:border-white/10 hover:bg-white dark:hover:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
        }`}
      >
        {isActive ? (
          <span className="relative flex h-2 w-2 shrink-0">
            <span
              className={`animate-ping absolute inline-flex h-full w-full rounded-full ${currentTrackInfo?.dotColor} opacity-40`}
            />
            <span
              className={`relative inline-flex rounded-full h-2 w-2 ${currentTrackInfo?.dotColor}`}
            />
          </span>
        ) : (
          <GitFork className="w-3.5 h-3.5 text-slate-500" />
        )}
        <span className="text-xs font-semibold tracking-tight whitespace-nowrap">
          {!isActive ? 'Timeline Path' : currentTrackInfo?.shortLabel ?? 'Timeline Path'}
        </span>
        {isActive ? (
          <span
            onClick={(e) => {
              e.stopPropagation();
              onSelectTrack('all');
            }}
            title="Clear timeline path filter"
            className="p-0.5 rounded-full hover:bg-white/20 text-slate-300 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </span>
        ) : (
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 dark:text-slate-500 transition-transform duration-150 ${
              open ? 'rotate-180' : ''
            }`}
          />
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2.5 w-[300px] max-w-[92vw] max-xl:left-3 max-xl:right-3 sm:max-xl:left-6 sm:max-xl:right-6 max-xl:w-auto max-xl:max-w-none max-xl:top-full max-xl:mt-1 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl z-50 overflow-hidden ring-1 ring-slate-900/10 dark:ring-white/10 animate-in fade-in zoom-in-95 duration-150">
          <div className="p-3.5 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 tracking-tight">Timeline Path</h4>
              <p className="text-[10px] mono text-slate-500 dark:text-slate-400 font-medium">Filter by narrative track</p>
            </div>
            {isActive && (
              <button
                type="button"
                onClick={() => {
                  onSelectTrack('all');
                  setOpen(false);
                }}
                className="text-[11px] mono font-semibold text-rose-600 hover:text-rose-700 dark:text-rose-400 dark:hover:text-rose-300 px-2 py-0.5 rounded-lg bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/60 transition-colors cursor-pointer"
              >
                Reset All
              </button>
            )}
          </div>
          <div className="p-2 space-y-1">
            {TIMELINE_TRACKS.map((track) => {
              const selected = selectedTrack === track.id || (!selectedTrack && track.id === 'all');
              const count =
                track.id === 'all'
                  ? totalRecords
                  : trackTotals?.[track.id]?.records;

              return (
                <button
                  key={track.id}
                  type="button"
                  onClick={() => {
                    onSelectTrack(track.id);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between p-2.5 rounded-xl text-left transition-all cursor-pointer ${
                    selected
                      ? 'bg-slate-900 dark:bg-slate-800 text-white border border-slate-800 dark:border-slate-700'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-900 dark:text-slate-100 border border-transparent hover:border-slate-200 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {track.id === 'all' ? (
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                          selected ? 'bg-slate-800 ring-1 ring-white/20' : 'bg-slate-100 dark:bg-slate-800'
                        }`}
                      >
                        <div className="flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-teal-500" />
                          <span className="w-1.5 h-1.5 rounded-full bg-violet-500" />
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                        </div>
                      </div>
                    ) : (
                      <span
                        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                          selected ? 'bg-slate-800 ring-1 ring-white/20' : 'bg-slate-100 dark:bg-slate-800'
                        }`}
                      >
                        <span className={`w-2.5 h-2.5 rounded-full ${track.dotColor}`} />
                      </span>
                    )}
                    <div className="min-w-0">
                      <div className="text-sm font-bold leading-tight">{track.label}</div>
                      <div
                        className={`text-[11px] font-medium truncate ${
                          selected ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {track.description}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 ml-2">
                    {typeof count === 'number' && (
                      <span
                        className={`text-[10px] mono font-semibold px-2 py-0.5 rounded-full border ${
                          selected
                            ? 'bg-slate-800 text-slate-300 border-slate-700'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {count.toLocaleString()}
                      </span>
                    )}
                    {selected && <Check className="w-4 h-4 text-emerald-400 stroke-[2.5]" />}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
