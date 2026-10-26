import React, { useMemo } from 'react';
import { Sparkles, X } from 'lucide-react';

interface TimelineScrubberProps {
  selectedDateRange: [string, string] | null;
  setSelectedDateRange: (range: [string, string] | null) => void;
  monthDensity: Record<string, number>;
  totalMonthDensity?: Record<string, number>;
  trackMonthDensity?: Record<string, Record<string, number>>;
  yearDensity?: Record<number, number>;
  selectedTrack?: 'all' | 'private_reality' | 'public_representation' | 'regulatory';
  setSelectedTrack?: (t: 'all' | 'private_reality' | 'public_representation' | 'regulatory') => void;
  selectedYear?: number | null;
  setSelectedYear?: (y: number | null) => void;
}

const YEARS = [2008, 2009, 2010, 2011, 2012, 2013, 2014, 2015, 2016];
const MONTH_NAMES_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const ERA_MILESTONES: Record<number, string> = {
  2008: 'Pharma Validations (GSK/Pfizer)',
  2010: 'Edison Early Development',
  2011: 'Safeway Partnership Deck',
  2013: 'Walgreens Store Rollout',
  2014: 'Tyler Shultz Revolt / Normandy Crisis',
  2015: 'FDA Audits / WSJ Front Page',
  2016: 'CMS Sanctions & Voided Tests',
};

function formatMonth(key: string): string {
  const [y, m] = key.split('-');
  return `${MONTH_NAMES_SHORT[parseInt(m, 10) - 1]} ${y}`;
}

export const TimelineScrubber: React.FC<TimelineScrubberProps> = ({
  selectedDateRange,
  setSelectedDateRange,
  monthDensity,
}) => {
  // Maximum density for scaling bar heights
  const maxDensity = useMemo(() => {
    const values = Object.values(monthDensity);
    return Math.max(...values, 1);
  }, [monthDensity]);

  // Click on a single month to toggle selection
  const handleMonthClick = (monthKey: string) => {
    if (
      selectedDateRange &&
      selectedDateRange[0] === monthKey &&
      selectedDateRange[1] === monthKey
    ) {
      setSelectedDateRange(null);
    } else {
      setSelectedDateRange([monthKey, monthKey]);
    }
  };

  // Click on a year button to toggle selection of all 12 months
  const handleYearClick = (yr: number) => {
    const startKey = `${yr}-01`;
    const endKey = `${yr}-12`;
    if (
      selectedDateRange &&
      selectedDateRange[0] === startKey &&
      selectedDateRange[1] === endKey
    ) {
      setSelectedDateRange(null);
    } else {
      setSelectedDateRange([startKey, endKey]);
    }
  };

  // Display label for active selection badge
  const displayLabel = useMemo(() => {
    if (!selectedDateRange) return null;
    const [start, end] = selectedDateRange;
    if (start === end) {
      return formatMonth(start);
    }
    const startYr = start.slice(0, 4);
    const endYr = end.slice(0, 4);
    if (startYr === endYr && start.endsWith('-01') && end.endsWith('-12')) {
      return `${startYr}`;
    }
    return `${formatMonth(start)} – ${formatMonth(end)}`;
  }, [selectedDateRange]);

  // Count exhibits in active range
  const selectedExhibitsCount = useMemo(() => {
    if (!selectedDateRange) return 0;
    const [start, end] = selectedDateRange;
    let sum = 0;
    for (const [key, count] of Object.entries(monthDensity)) {
      if (key >= start && key <= end) {
        sum += count;
      }
    }
    return sum;
  }, [selectedDateRange, monthDensity]);

  // Check if a month is within the active selection
  const isMonthSelected = (key: string): boolean => {
    if (!selectedDateRange) return false;
    return key >= selectedDateRange[0] && key <= selectedDateRange[1];
  };

  // Determine relevant era milestone
  const relevantEraCaption = useMemo(() => {
    if (!selectedDateRange) return null;
    const startYr = parseInt(selectedDateRange[0].slice(0, 4), 10);
    const endYr = parseInt(selectedDateRange[1].slice(0, 4), 10);

    const matchedYears = Object.keys(ERA_MILESTONES)
      .map(Number)
      .filter((y) => y >= startYr && y <= endYr);

    if (matchedYears.length === 0) return null;

    if (matchedYears.length === 1) {
      const y = matchedYears[0];
      return {
        title: `${y} Era`,
        milestone: ERA_MILESTONES[y],
      };
    }

    return {
      title: `${startYr}–${endYr} Era`,
      milestone: matchedYears.map((y) => `${y}: ${ERA_MILESTONES[y]}`).join(' • '),
    };
  }, [selectedDateRange]);

  return (
    <div className="glass-panel rounded-2xl p-6 mb-8 border border-white/80 shadow-sm relative select-none">
      {/* Top Controls Bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between text-xs mono text-slate-500 mb-5 gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-semibold text-slate-800 text-sm tracking-tight">
            CHRONOLOGICAL EVENT DENSITY
          </span>

          {selectedDateRange ? (
            <div className="flex items-center gap-1.5 animate-fadeIn">
              <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-slate-900 text-white font-medium shadow-xs flex items-center gap-1.5">
                <span>Showing {displayLabel}</span>
                <span className="text-slate-400 font-normal">
                  ({selectedExhibitsCount} {selectedExhibitsCount === 1 ? 'exhibit' : 'exhibits'})
                </span>
              </span>
              <button
                onClick={() => setSelectedDateRange(null)}
                className="text-[11px] px-2 py-0.5 rounded-full bg-slate-200/80 hover:bg-slate-300 text-slate-700 transition-colors flex items-center gap-1 cursor-pointer"
                title="Reset date filter"
              >
                <span>Reset</span>
                <X className="w-3 h-3 text-slate-500" />
              </button>
            </div>
          ) : (
            <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-500 hidden sm:inline-block">
              Click any month or year to filter
            </span>
          )}
        </div>

        {/* Read-only Track Legend (All 3 columns always active) */}
        <div className="flex items-center gap-4 text-xs mono text-slate-600">
          <span className="flex items-center gap-1.5 font-medium">
            <span className="w-2.5 h-2.5 rounded-full bg-teal-500 shadow-[0_0_8px_rgba(13,148,136,0.6)]"></span>
            <span>Public Vision</span>
          </span>
          <span className="flex items-center gap-1.5 font-medium">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shadow-[0_0_8px_rgba(217,119,6,0.6)]"></span>
            <span>Regulatory</span>
          </span>
          <span className="flex items-center gap-1.5 font-medium">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shadow-[0_0_8px_rgba(225,29,72,0.6)]"></span>
            <span>Private Reality</span>
          </span>
        </div>
      </div>

      {/* Main Larger Scrubber Graphic & Month Pieces */}
      <div className="relative pt-6">
        <div className="relative h-32 flex items-end gap-3 sm:gap-4 md:gap-5 px-1">
          {YEARS.map((yr) => {
            const isYearFullySelected =
              selectedDateRange &&
              selectedDateRange[0] <= `${yr}-01` &&
              selectedDateRange[1] >= `${yr}-12`;
            const isYearPartiallySelected =
              selectedDateRange &&
              selectedDateRange[0] <= `${yr}-12` &&
              selectedDateRange[1] >= `${yr}-01`;

            return (
              <div
                key={yr}
                className="flex-1 flex flex-col justify-end items-center h-full group/year"
              >
                {/* 12 Month Bar Pieces */}
                <div className="w-full flex items-end gap-[1.5px] sm:gap-[2.5px] h-24">
                  {Array.from({ length: 12 }, (_, monthIdx) => {
                    const monthNumber = monthIdx + 1;
                    const monthKey = `${yr}-${String(monthNumber).padStart(2, '0')}`;
                    const count = monthDensity[monthKey] || 0;
                    const inSelection = isMonthSelected(monthKey);
                    const isAnySelected = !!selectedDateRange;

                    // Bar Height calculation (larger and prominent)
                    let heightPercent = 9; // baseline height for 0 exhibits (~9px)
                    if (count > 0) {
                      heightPercent = Math.max(24, Math.round((count / maxDensity) * 100));
                    }

                    // Peak check (top density months, e.g. 5+ exhibits)
                    const isPeak = count >= 5 || (count > 0 && count === maxDensity);

                    // Month Bar Color
                    let barColorClass = '';
                    if (isAnySelected) {
                      if (inSelection) {
                        if (isPeak) {
                          barColorClass = 'bg-rose-500 shadow-md ring-2 ring-rose-400/40';
                        } else if (count > 0) {
                          barColorClass = 'bg-slate-900 shadow-md ring-2 ring-slate-400/40';
                        } else {
                          barColorClass = 'bg-slate-400/80';
                        }
                      } else {
                        // Dimmed when not in active selection
                        barColorClass = count > 0 ? 'bg-slate-300/40 opacity-30' : 'bg-slate-200/30 opacity-20';
                      }
                    } else {
                      // Default unselected state
                      if (isPeak) {
                        barColorClass = 'bg-rose-500/85 hover:bg-rose-600 shadow-xs';
                      } else if (count > 0) {
                        barColorClass = 'bg-slate-700/80 hover:bg-slate-900 shadow-xs';
                      } else {
                        barColorClass = 'bg-slate-300/60 hover:bg-slate-400';
                      }
                    }

                    return (
                      <div
                        key={monthKey}
                        onClick={() => handleMonthClick(monthKey)}
                        className="flex-1 flex flex-col justify-end h-full relative group cursor-pointer"
                      >
                        {/* Small Hover Bubble: month year + exhibit count */}
                        <div className="absolute -top-7 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity duration-150 pointer-events-none z-30 whitespace-nowrap px-2 py-0.5 rounded-full bg-slate-900 text-white text-[10px] mono font-medium shadow-md flex items-center gap-1.5">
                          <span>{formatMonth(monthKey)}</span>
                          <span className="text-slate-400">•</span>
                          <span className={count > 0 ? 'text-amber-300 font-semibold' : 'text-slate-300'}>
                            {count} {count === 1 ? 'exhibit' : 'exhibits'}
                          </span>
                        </div>

                        {/* Month Bar Piece */}
                        <div
                          style={{ height: `${heightPercent}%` }}
                          className={`w-full rounded-t-sm transition-all duration-150 ${barColorClass}`}
                        />
                      </div>
                    );
                  })}
                </div>

                {/* Year Button */}
                <button
                  type="button"
                  onClick={() => handleYearClick(yr)}
                  className={`text-xs mono mt-3 font-semibold transition-all cursor-pointer px-2 py-0.5 rounded ${
                    isYearFullySelected
                      ? 'bg-slate-900 text-white shadow-sm scale-105'
                      : isYearPartiallySelected
                      ? 'bg-slate-200 text-slate-900'
                      : 'text-slate-400 hover:text-slate-800 hover:bg-slate-200/60'
                  }`}
                  title={`Click to filter to year ${yr}`}
                >
                  {yr}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Selected Era Milestone Caption / Overview */}
      <div className="mt-4 pt-3 border-t border-slate-200/60 flex flex-col sm:flex-row items-start sm:items-center justify-between text-xs text-slate-600 gap-2">
        {relevantEraCaption ? (
          <div className="flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span className="font-semibold text-slate-800">{relevantEraCaption.title}:</span>
            <span className="text-slate-600 truncate max-w-xl">{relevantEraCaption.milestone}</span>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-slate-500">
            <Sparkles className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            <span className="font-medium text-slate-700">2008–2016 Trial Record:</span>
            <span>Theranos Criminal & Civil Evidence Stream</span>
          </div>
        )}

        <div className="mono text-[11px] text-slate-400 self-end sm:self-auto shrink-0">
          {selectedDateRange ? (
            <span>
              <strong className="text-slate-700">{selectedExhibitsCount}</strong> exhibits in selected range
            </span>
          ) : (
            <span>1,666 exhibits cataloged</span>
          )}
        </div>
      </div>
    </div>
  );
};
