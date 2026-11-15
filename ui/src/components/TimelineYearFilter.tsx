import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Calendar, ChevronDown, X } from 'lucide-react';
import { ERA_MILESTONES } from '../utils/eras';

const YEARS = [2006, 2007, 2008, 2009, 2010, 2011, 2012, 2013, 2014, 2015, 2016];
const PRE_2006_RANGE: [string, string] = ['2000-01', '2005-12'];

export interface YearStats {
  id: string;
  year?: number;
  label: string;
  shortLabel: string;
  isPre: boolean;
  total: number;
  privateCount: number;
  publicCount: number;
  regulatoryCount: number;
  milestone: string;
  segments: Array<{
    key: 'private_reality' | 'public_representation' | 'regulatory';
    label: string;
    count: number;
    pct: number;
    bar: string;
  }>;
}

export interface TimelineYearFilterProps {
  selectedDateRange: [string, string] | null;
  onSelectDateRange: (range: [string, string] | null) => void;
  yearDensity?: Record<number, number>;
  monthDensity?: Record<string, number>;
  trackMonthDensity?: Record<string, Record<string, number>>;
  className?: string;
  defaultOpen?: boolean;
}

/**
 * Mobile-friendly year filter pill and popover displaying 12 bars (<2006, then 2006–2016).
 * Pre-2006 replaces individual 2000–2005 columns to keep graph bars sufficiently wide.
 */
export const TimelineYearFilter: React.FC<TimelineYearFilterProps> = ({
  selectedDateRange,
  onSelectDateRange,
  yearDensity,
  monthDensity = {},
  trackMonthDensity = {},
  className = '',
  defaultOpen = false,
}) => {
  const [open, setOpen] = useState(defaultOpen);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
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

  // Pre-2006 aggregated bucket (2000–2005)
  const pre2006Stats = useMemo(() => {
    let privateCount = 0;
    let publicCount = 0;
    let regulatoryCount = 0;
    let monthSum = 0;
    let yearSum = 0;

    for (let yr = 2000; yr <= 2005; yr++) {
      yearSum += yearDensity?.[yr] || 0;
      for (let m = 1; m <= 12; m++) {
        const ym = `${yr}-${String(m).padStart(2, '0')}`;
        monthSum += monthDensity[ym] || 0;
        if (trackMonthDensity[ym]) {
          privateCount += trackMonthDensity[ym].private_reality || 0;
          publicCount += trackMonthDensity[ym].public_representation || 0;
          regulatoryCount += trackMonthDensity[ym].regulatory || 0;
        }
      }
    }

    const trackSum = privateCount + publicCount + regulatoryCount;
    const total = Math.max(yearSum, monthSum, trackSum);

    const segments: YearStats['segments'] = [];
    if (trackSum > 0) {
      if (privateCount > 0) {
        segments.push({
          key: 'private_reality',
          label: 'Private',
          count: privateCount,
          pct: (privateCount / trackSum) * 100,
          bar: 'bg-rose-500 dark:bg-rose-400/80',
        });
      }
      if (publicCount > 0) {
        segments.push({
          key: 'public_representation',
          label: 'Public',
          count: publicCount,
          pct: (publicCount / trackSum) * 100,
          bar: 'bg-teal-500 dark:bg-teal-400/75',
        });
      }
      if (regulatoryCount > 0) {
        segments.push({
          key: 'regulatory',
          label: 'Regulatory',
          count: regulatoryCount,
          pct: (regulatoryCount / trackSum) * 100,
          bar: 'bg-violet-500 dark:bg-violet-400/80',
        });
      }
    }

    return {
      id: 'pre2006',
      label: '2000–2005',
      shortLabel: "'00-'05",
      isPre: true,
      total,
      privateCount,
      publicCount,
      regulatoryCount,
      milestone: 'Early Historical & Pre-Trial Records (2000–2005)',
      segments,
    };
  }, [yearDensity, monthDensity, trackMonthDensity]);

  // 2006–2016 yearly summaries with track distribution
  const eraStatsList: YearStats[] = useMemo(() => {
    const list: YearStats[] = [pre2006Stats];

    for (const yr of YEARS) {
      let privateCount = 0;
      let publicCount = 0;
      let regulatoryCount = 0;
      let computedTotal = 0;

      for (let m = 1; m <= 12; m++) {
        const ym = `${yr}-${String(m).padStart(2, '0')}`;
        computedTotal += monthDensity[ym] || 0;
        if (trackMonthDensity[ym]) {
          privateCount += trackMonthDensity[ym].private_reality || 0;
          publicCount += trackMonthDensity[ym].public_representation || 0;
          regulatoryCount += trackMonthDensity[ym].regulatory || 0;
        }
      }

      const total =
        yearDensity?.[yr] !== undefined ? yearDensity[yr] : computedTotal;
      const trackSum = privateCount + publicCount + regulatoryCount;

      const segments: YearStats['segments'] = [];
      if (trackSum > 0) {
        if (privateCount > 0) {
          segments.push({
            key: 'private_reality',
            label: 'Private',
            count: privateCount,
            pct: (privateCount / trackSum) * 100,
            bar: 'bg-rose-500 dark:bg-rose-400/80',
          });
        }
        if (publicCount > 0) {
          segments.push({
            key: 'public_representation',
            label: 'Public',
            count: publicCount,
            pct: (publicCount / trackSum) * 100,
            bar: 'bg-teal-500 dark:bg-teal-400/75',
          });
        }
        if (regulatoryCount > 0) {
          segments.push({
            key: 'regulatory',
            label: 'Regulatory',
            count: regulatoryCount,
            pct: (regulatoryCount / trackSum) * 100,
            bar: 'bg-violet-500 dark:bg-violet-400/80',
          });
        }
      }

      list.push({
        id: String(yr),
        year: yr,
        label: String(yr),
        shortLabel: `’${String(yr).slice(2)}`,
        isPre: false,
        total,
        privateCount,
        publicCount,
        regulatoryCount,
        milestone: ERA_MILESTONES[yr] || `${yr} Era`,
        segments,
      });
    }

    return list;
  }, [pre2006Stats, yearDensity, monthDensity, trackMonthDensity]);

  const maxTotal = useMemo(() => {
    return Math.max(...eraStatsList.map((d) => d.total), 1);
  }, [eraStatsList]);

  const isPre2006Active = useMemo(() => {
    if (!selectedDateRange) return false;
    const [start, end] = selectedDateRange;
    return start <= '2005-12' && end <= '2005-12';
  }, [selectedDateRange]);

  const isItemActive = (item: YearStats): boolean => {
    if (!selectedDateRange) return false;
    if (item.isPre) {
      return isPre2006Active;
    }
    const [start, end] = selectedDateRange;
    return start <= `${item.year}-12` && end >= `${item.year}-01`;
  };

  const handleToggleItem = (item: YearStats) => {
    if (item.isPre) {
      if (isPre2006Active) {
        onSelectDateRange(null);
      } else {
        onSelectDateRange(PRE_2006_RANGE);
      }
      return;
    }

    const startKey = `${item.year}-01`;
    const endKey = `${item.year}-12`;
    if (
      selectedDateRange &&
      selectedDateRange[0] === startKey &&
      selectedDateRange[1] === endKey
    ) {
      onSelectDateRange(null);
    } else {
      onSelectDateRange([startKey, endKey]);
    }
  };

  const isActive = Boolean(selectedDateRange);

  const triggerLabel = useMemo(() => {
    if (!selectedDateRange) return 'Years';
    const [start, end] = selectedDateRange;
    if (start <= '2005-12' && end <= '2005-12') {
      return '2000–2005';
    }
    const startYr = parseInt(start.slice(0, 4), 10);
    const endYr = parseInt(end.slice(0, 4), 10);
    if (startYr === endYr && start.endsWith('-01') && end.endsWith('-12')) {
      return `${startYr}`;
    }
    if (startYr === endYr) {
      return `${startYr} (${start.slice(5)}–${end.slice(5)})`;
    }
    return `${startYr}–${endYr}`;
  }, [selectedDateRange]);

  // Focused item for detail preview in modal
  const activeItemId = useMemo(() => {
    if (!selectedDateRange) return null;
    if (isPre2006Active) return 'pre2006';
    const [start, end] = selectedDateRange;
    const startYr = parseInt(start.slice(0, 4), 10);
    const endYr = parseInt(end.slice(0, 4), 10);
    if (startYr === endYr) return String(startYr);
    return null;
  }, [selectedDateRange, isPre2006Active]);

  const [previewItemId, setPreviewItemId] = useState<string | null>(null);
  const displayedId = previewItemId ?? activeItemId;
  const displayedStats = displayedId
    ? eraStatsList.find((y) => y.id === displayedId)
    : null;

  return (
    <div ref={ref} className={`xl:relative ${className}`}>
      {/* Pill Trigger */}
      <button
        type="button"
        aria-label="Filter by timeline years"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`flex items-center gap-2 pl-3 pr-3.5 py-1.5 rounded-full transition-all border shadow-sm cursor-pointer select-none ${
          isActive
            ? 'bg-slate-900 dark:bg-white/[0.14] text-white border-slate-900 dark:border-white/[0.22] ring-2 ring-slate-900/15 dark:ring-white/[0.08]'
            : 'glass-card text-slate-800 dark:text-zinc-200 border-white/90 dark:border-white/[0.09] hover:bg-white dark:hover:bg-white/[0.08] hover:border-slate-300 dark:hover:border-white/[0.16]'
        }`}
      >
        {isActive ? (
          <span className="relative flex h-2 w-2 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-40" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500 dark:bg-emerald-400" />
          </span>
        ) : (
          <Calendar className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
        )}
        <span className="text-xs font-semibold tracking-tight whitespace-nowrap">
          {triggerLabel}
        </span>
        {isActive ? (
          <span
            onClick={(e) => {
              e.stopPropagation();
              onSelectDateRange(null);
            }}
            title="Clear year filter"
            className="p-0.5 rounded-full hover:bg-white/20 dark:hover:bg-white/[0.16] text-slate-300 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </span>
        ) : (
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 transition-transform duration-150 ${
              open ? 'rotate-180' : ''
            }`}
          />
        )}
      </button>

      {/* Popover */}
      {open && (
        <div className="absolute right-0 mt-2.5 w-[380px] max-w-[92vw] max-xl:left-3 max-xl:right-3 sm:max-xl:left-6 sm:max-xl:right-6 max-xl:w-auto max-xl:max-w-none max-xl:top-full max-xl:mt-1 rounded-2xl bg-white dark:bg-[#13151b] border border-slate-200 dark:border-white/[0.1] shadow-2xl z-50 overflow-hidden ring-1 ring-slate-900/10 dark:ring-white/[0.06] animate-in fade-in zoom-in-95 duration-150">
          {/* Header */}
          <div className="p-3.5 bg-slate-50 dark:bg-[#0d0e13] border-b border-slate-200 dark:border-white/[0.08] flex items-center justify-between">
            <div>
              <h4 className="text-xs font-bold text-slate-900 dark:text-zinc-100 tracking-tight">Timeline Filter</h4>
              <p className="text-[10px] mono text-slate-500 dark:text-zinc-400 font-medium">&lt;2006 to 2016 (12 bars)</p>
            </div>
            {isActive && (
              <button
                type="button"
                onClick={() => {
                  onSelectDateRange(null);
                  setPreviewItemId(null);
                }}
                className="text-[11px] mono font-semibold text-rose-600 hover:text-rose-700 dark:text-rose-300 dark:hover:text-rose-200 px-2 py-0.5 rounded-lg bg-rose-50 dark:bg-rose-400/10 hover:bg-rose-100 dark:hover:bg-rose-400/20 border border-transparent dark:border-rose-400/20 transition-colors cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>

          <div className="p-4 space-y-3.5">
            {/* 12 Bars (<2006 + 2006..2016) */}
            <div className="relative h-28 flex items-end gap-1 px-0.5 select-none">
              {eraStatsList.map((d) => {
                const isSelected = isItemActive(d);
                const heightPercent =
                  d.total > 0
                    ? Math.max((d.total / maxTotal) * 100, 6)
                    : 0;
                const dimmed = isActive && !isSelected;

                return (
                  <div
                    key={`year-bar-${d.id}`}
                    data-year={d.id}
                    onClick={() => handleToggleItem(d)}
                    onMouseEnter={() => setPreviewItemId(d.id)}
                    onMouseLeave={() => setPreviewItemId(null)}
                    className="flex-1 flex flex-col justify-end h-full relative cursor-pointer group/yearbar"
                    title={`${d.label}: ${d.total.toLocaleString()} records`}
                  >
                    <div
                      style={{
                        height: `${heightPercent}%`,
                        minHeight: d.total > 0 ? '4px' : '2px',
                      }}
                      className={`w-full rounded-t-sm overflow-hidden flex flex-col-reverse transition-all duration-150 ease-out ${
                        d.total > 0
                          ? `${
                              dimmed
                                ? 'opacity-30'
                                : 'opacity-100 group-hover/yearbar:brightness-95 dark:group-hover/yearbar:brightness-110'
                            } ${
                              isSelected
                                ? 'ring-2 ring-slate-900 dark:ring-white/80 shadow-md ring-offset-1 dark:ring-offset-[#13151b]'
                                : ''
                            }`
                          : dimmed
                          ? 'bg-slate-200/30 dark:bg-white/[0.05] opacity-20'
                          : 'bg-slate-300/60 dark:bg-white/[0.09] group-hover/yearbar:bg-slate-400 dark:group-hover/yearbar:bg-white/[0.2]'
                      }`}
                    >
                      {d.segments.map((seg) => (
                        <div
                          key={seg.key}
                          style={{ height: `${seg.pct}%` }}
                          className={seg.bar}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Labels Row (<'06, '06 ... '16) */}
            <div className="flex items-center gap-1 px-0.5">
              {eraStatsList.map((d) => {
                const isSelected = isItemActive(d);
                return (
                  <button
                    key={`year-btn-${d.id}`}
                    type="button"
                    onClick={() => handleToggleItem(d)}
                    onMouseEnter={() => setPreviewItemId(d.id)}
                    onMouseLeave={() => setPreviewItemId(null)}
                    className={`flex-1 py-1 rounded text-[9px] sm:text-[10px] mono font-bold text-center transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-slate-900 dark:bg-white/[0.14] text-white shadow-sm ring-1 ring-slate-800 dark:ring-white/[0.22]'
                        : isActive
                        ? 'text-slate-400 dark:text-zinc-500 hover:text-slate-800 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/[0.07]'
                        : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-slate-100 dark:hover:bg-white/[0.07]'
                    }`}
                  >
                    {d.shortLabel}
                  </button>
                );
              })}
            </div>

            {/* Active / Preview Detail Box */}
            <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#0d0e13] border border-slate-200/80 dark:border-white/[0.08] text-xs">
              {displayedStats ? (
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-1.5">
                      <span className="mono font-bold text-slate-900 dark:text-zinc-100 text-sm">
                        {displayedStats.label}
                      </span>
                      <span className="text-[10px] mono px-1.5 py-0.5 rounded-full bg-slate-200 dark:bg-white/[0.08] text-slate-700 dark:text-zinc-300 font-semibold">
                        {displayedStats.total.toLocaleString()}{' '}
                        {displayedStats.total === 1 ? 'record' : 'records'}
                      </span>
                    </div>
                    {isItemActive(displayedStats) && (
                      <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 mono">
                        Active Filter
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-zinc-300 font-medium mb-2 line-clamp-1">
                    {displayedStats.milestone}
                  </p>
                  <div className="flex items-center gap-3 text-[10px] mono text-slate-600 dark:text-zinc-400">
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-rose-500 dark:bg-rose-400" />
                      <span>{displayedStats.privateCount} Private</span>
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-teal-500 dark:bg-teal-400" />
                      <span>{displayedStats.publicCount} Public</span>
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-violet-500 dark:bg-violet-400" />
                      <span>{displayedStats.regulatoryCount} Regulatory</span>
                    </span>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 dark:text-zinc-400 text-[11px]">
                    Tap any year or 2000–2005 to filter
                  </span>
                  <div className="flex items-center gap-2 text-[10px] mono text-slate-400 dark:text-zinc-400">
                    <span className="flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500 dark:bg-rose-400" />
                      <span>Priv</span>
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-teal-500 dark:bg-teal-400" />
                      <span>Pub</span>
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-violet-500 dark:bg-violet-400" />
                      <span>Reg</span>
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
