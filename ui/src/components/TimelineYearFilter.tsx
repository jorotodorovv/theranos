import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Calendar, ChevronDown, X } from 'lucide-react';
import { ERA_MILESTONES } from '../utils/eras';

const YEARS = [
  2000, 2001, 2002, 2003, 2004, 2005, 2006, 2007,
  2008, 2009, 2010, 2011, 2012, 2013, 2014, 2015, 2016,
];

export interface YearStats {
  year: number;
  total: number;
  privateCount: number;
  publicCount: number;
  regulatoryCount: number;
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
 * Mobile-friendly year filter pill and popover displaying 17 vertical bars (2000–2016).
 * Stacked track segments represent Private Reality, Public Representation, and Regulatory.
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

  // Aggregate monthly data into 17 yearly summaries with track distribution
  const yearStatsList: YearStats[] = useMemo(() => {
    return YEARS.map((yr) => {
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
            bar: 'bg-rose-500',
          });
        }
        if (publicCount > 0) {
          segments.push({
            key: 'public_representation',
            label: 'Public',
            count: publicCount,
            pct: (publicCount / trackSum) * 100,
            bar: 'bg-teal-500',
          });
        }
        if (regulatoryCount > 0) {
          segments.push({
            key: 'regulatory',
            label: 'Regulatory',
            count: regulatoryCount,
            pct: (regulatoryCount / trackSum) * 100,
            bar: 'bg-violet-500',
          });
        }
      }

      return {
        year: yr,
        total,
        privateCount,
        publicCount,
        regulatoryCount,
        segments,
      };
    });
  }, [yearDensity, monthDensity, trackMonthDensity]);

  const maxYearTotal = useMemo(() => {
    return Math.max(...yearStatsList.map((d) => d.total), 1);
  }, [yearStatsList]);

  const isYearActive = (yr: number): boolean => {
    if (!selectedDateRange) return false;
    const [start, end] = selectedDateRange;
    return start <= `${yr}-12` && end >= `${yr}-01`;
  };

  const handleToggleYear = (yr: number) => {
    const startKey = `${yr}-01`;
    const endKey = `${yr}-12`;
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

  // Focused year for detail preview in modal (defaults to selected year or latest active)
  const activeSingleYear = useMemo(() => {
    if (!selectedDateRange) return null;
    const [start, end] = selectedDateRange;
    const startYr = parseInt(start.slice(0, 4), 10);
    const endYr = parseInt(end.slice(0, 4), 10);
    if (startYr === endYr) return startYr;
    return null;
  }, [selectedDateRange]);

  const [previewYear, setPreviewYear] = useState<number | null>(null);
  const displayedYear = previewYear ?? activeSingleYear;
  const displayedStats = displayedYear
    ? yearStatsList.find((y) => y.year === displayedYear)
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
            ? 'bg-slate-900 text-white border-slate-900 ring-2 ring-slate-900/15'
            : 'glass-card text-slate-800 border-white/90 hover:bg-white hover:border-slate-300'
        }`}
      >
        {isActive ? (
          <span className="relative flex h-2 w-2 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-40" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
          </span>
        ) : (
          <Calendar className="w-3.5 h-3.5 text-slate-500" />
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
            className="p-0.5 rounded-full hover:bg-white/20 text-slate-300 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </span>
        ) : (
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
              open ? 'rotate-180' : ''
            }`}
          />
        )}
      </button>

      {/* Popover */}
      {open && (
        <div className="absolute right-0 mt-2.5 w-[380px] max-w-[92vw] max-xl:left-3 max-xl:right-3 sm:max-xl:left-6 sm:max-xl:right-6 max-xl:w-auto max-xl:max-w-none max-xl:top-full max-xl:mt-1 rounded-2xl bg-white border border-slate-200 shadow-2xl z-50 overflow-hidden ring-1 ring-slate-900/10 animate-in fade-in zoom-in-95 duration-150">
          {/* Header */}
          <div className="p-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h4 className="text-xs font-bold text-slate-900 tracking-tight">Timeline Filter</h4>
              <p className="text-[10px] mono text-slate-500 font-medium">17 years (2000–2016)</p>
            </div>
            {isActive && (
              <button
                type="button"
                onClick={() => {
                  onSelectDateRange(null);
                  setPreviewYear(null);
                }}
                className="text-[11px] mono font-semibold text-rose-600 hover:text-rose-700 px-2 py-0.5 rounded-lg bg-rose-50 hover:bg-rose-100 transition-colors cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>

          <div className="p-4 space-y-3.5">
            {/* 17 Year Bars (Proportional Density & Track Distribution) */}
            <div className="relative h-28 flex items-end gap-1 px-0.5 select-none">
              {yearStatsList.map((d) => {
                const isSelected = isYearActive(d.year);
                const heightPercent =
                  d.total > 0
                    ? Math.max((d.total / maxYearTotal) * 100, 6)
                    : 0;
                const dimmed = isActive && !isSelected;

                return (
                  <div
                    key={`year-bar-${d.year}`}
                    data-year={d.year}
                    onClick={() => handleToggleYear(d.year)}
                    onMouseEnter={() => setPreviewYear(d.year)}
                    onMouseLeave={() => setPreviewYear(null)}
                    className="flex-1 flex flex-col justify-end h-full relative cursor-pointer group/yearbar"
                    title={`${d.year}: ${d.total.toLocaleString()} records`}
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
                                : 'opacity-100 group-hover/yearbar:brightness-95'
                            } ${
                              isSelected
                                ? 'ring-2 ring-slate-900 shadow-md ring-offset-1'
                                : ''
                            }`
                          : dimmed
                          ? 'bg-slate-200/30 opacity-20'
                          : 'bg-slate-300/60 group-hover/yearbar:bg-slate-400'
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

            {/* Year Labels Row ('00 ... '16) */}
            <div className="flex items-center gap-1 px-0.5">
              {yearStatsList.map((d) => {
                const isSelected = isYearActive(d.year);
                return (
                  <button
                    key={`year-btn-${d.year}`}
                    type="button"
                    onClick={() => handleToggleYear(d.year)}
                    onMouseEnter={() => setPreviewYear(d.year)}
                    onMouseLeave={() => setPreviewYear(null)}
                    className={`flex-1 py-1 rounded text-[9px] sm:text-[10px] mono font-bold text-center transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-slate-900 text-white shadow-sm ring-1 ring-slate-800'
                        : isActive
                        ? 'text-slate-400 hover:text-slate-800 hover:bg-slate-100'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    {`’${String(d.year).slice(2)}`}
                  </button>
                );
              })}
            </div>

            {/* Active / Preview Year Detail Box */}
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs">
              {displayedStats ? (
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-1.5">
                      <span className="mono font-bold text-slate-900 text-sm">
                        {displayedStats.year}
                      </span>
                      <span className="text-[10px] mono px-1.5 py-0.5 rounded-full bg-slate-200 text-slate-700 font-semibold">
                        {displayedStats.total.toLocaleString()}{' '}
                        {displayedStats.total === 1 ? 'record' : 'records'}
                      </span>
                    </div>
                    {isYearActive(displayedStats.year) && (
                      <span className="text-[10px] font-semibold text-emerald-600 mono">
                        Active Filter
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-600 font-medium mb-2 line-clamp-1">
                    {ERA_MILESTONES[displayedStats.year] || 'Historical Records'}
                  </p>
                  <div className="flex items-center gap-3 text-[10px] mono text-slate-600">
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-rose-500" />
                      <span>{displayedStats.privateCount} Private</span>
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-teal-500" />
                      <span>{displayedStats.publicCount} Public</span>
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-violet-500" />
                      <span>{displayedStats.regulatoryCount} Regulatory</span>
                    </span>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 text-[11px]">
                    Tap any year bar to filter (2000–2016)
                  </span>
                  <div className="flex items-center gap-2 text-[10px] mono text-slate-400">
                    <span className="flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                      <span>Priv</span>
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-teal-500" />
                      <span>Pub</span>
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-violet-500" />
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
