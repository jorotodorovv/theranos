import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { X } from 'lucide-react';
import { ERA_MILESTONES } from '../utils/eras';

interface TimelineScrubberProps {
  selectedDateRange: [string, string] | null;
  setSelectedDateRange: (range: [string, string] | null) => void;
  monthDensity: Record<string, number>;
  totalMonthDensity?: Record<string, number>;
  trackMonthDensity?: Record<string, Record<string, number>>;
  yearDensity?: Record<number, number>;
  totalRecords?: number;
  selectedTrack?: 'all' | 'private_reality' | 'public_representation' | 'regulatory';
  setSelectedTrack?: (t: 'all' | 'private_reality' | 'public_representation' | 'regulatory') => void;
  selectedYear?: number | null;
  setSelectedYear?: (y: number | null) => void;
}

const YEARS = [2008, 2009, 2010, 2011, 2012, 2013, 2014, 2015, 2016];
const MONTH_NAMES_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function monthKeyToIndex(key: string): number {
  const [y, m] = key.split('-').map(Number);
  return (y - 2008) * 12 + (m - 1);
}

function indexToMonthKey(index: number): string {
  const clamped = Math.max(0, Math.min(107, index));
  const year = 2008 + Math.floor(clamped / 12);
  const month = (clamped % 12) + 1;
  return `${year}-${String(month).padStart(2, '0')}`;
}

function formatMonth(key: string): string {
  const [y, m] = key.split('-');
  return `${MONTH_NAMES_SHORT[parseInt(m, 10) - 1]} ${y}`;
}

export const TimelineScrubber: React.FC<TimelineScrubberProps> = ({
  selectedDateRange,
  setSelectedDateRange,
  monthDensity,
  totalRecords,
}) => {
  const histogramRef = useRef<HTMLDivElement>(null);

  // Drag selection state
  const [dragRange, setDragRange] = useState<[string, string] | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const isPointerDownRef = useRef(false);
  const startClientXRef = useRef(0);
  const startMonthIdxRef = useRef(0);
  const hasDraggedRef = useRef(false);

  // Two-click range selection anchor
  const [rangeAnchor, setRangeAnchor] = useState<string | null>(null);

  // Single unified hover bubble tracking
  const [hoverMonthKey, setHoverMonthKey] = useState<string | null>(null);
  const [hoverX, setHoverX] = useState<number>(0);
  const [isHoverVisible, setIsHoverVisible] = useState(false);
  const hoverLeaveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hoverEnterTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Maximum density for scaling bar heights
  const maxDensity = useMemo(() => {
    const values = Object.values(monthDensity);
    return Math.max(...values, 1);
  }, [monthDensity]);

  const totalDensityCount = useMemo(() => {
    const sum = Object.values(monthDensity).reduce((acc, v) => acc + v, 0);
    return sum || totalRecords || 1552;
  }, [monthDensity, totalRecords]);

  // Convert clientX to month index 0..107
  const getMonthIndexFromClientX = useCallback((clientX: number): number => {
    if (!histogramRef.current) return 0;
    const yearCols = histogramRef.current.querySelectorAll<HTMLElement>('[data-year-col]');
    if (!yearCols.length) return 0;

    const firstRect = yearCols[0].getBoundingClientRect();
    const lastRect = yearCols[yearCols.length - 1].getBoundingClientRect();

    if (clientX <= firstRect.left) return 0;
    if (clientX >= lastRect.right) return 107;

    for (let k = 0; k < yearCols.length; k++) {
      const rect = yearCols[k].getBoundingClientRect();
      if (clientX >= rect.left && clientX <= rect.right) {
        const monthFrac = Math.max(
          0,
          Math.min(11, Math.floor(((clientX - rect.left) / rect.width) * 12))
        );
        return k * 12 + monthFrac;
      }
      if (k < yearCols.length - 1) {
        const nextRect = yearCols[k + 1].getBoundingClientRect();
        if (clientX > rect.right && clientX < nextRect.left) {
          const mid = (rect.right + nextRect.left) / 2;
          return clientX < mid ? k * 12 + 11 : (k + 1) * 12;
        }
      }
    }
    return 0;
  }, []);

  // Compute the actively highlighted range
  const activeRange: [string, string] | null = useMemo(() => {
    if (dragRange) return dragRange;
    if (rangeAnchor && hoverMonthKey) {
      const a = monthKeyToIndex(rangeAnchor);
      const b = monthKeyToIndex(hoverMonthKey);
      return [indexToMonthKey(Math.min(a, b)), indexToMonthKey(Math.max(a, b))];
    }
    return selectedDateRange;
  }, [dragRange, rangeAnchor, hoverMonthKey, selectedDateRange]);

  // Handle month click (two-click range or single month selection)
  const handleMonthClick = (clickedKey: string) => {
    if (!rangeAnchor) {
      if (
        selectedDateRange &&
        selectedDateRange[0] === clickedKey &&
        selectedDateRange[1] === clickedKey
      ) {
        // Toggle off if already selected
        setSelectedDateRange(null);
        setRangeAnchor(null);
      } else {
        // Set anchor for potential second click range
        setRangeAnchor(clickedKey);
        setSelectedDateRange([clickedKey, clickedKey]);
      }
    } else {
      // Second click: select range from rangeAnchor to clickedKey
      const a = monthKeyToIndex(rangeAnchor);
      const b = monthKeyToIndex(clickedKey);
      const minKey = indexToMonthKey(Math.min(a, b));
      const maxKey = indexToMonthKey(Math.max(a, b));
      setSelectedDateRange([minKey, maxKey]);
      setRangeAnchor(null);
    }
  };

  // Click on a year button to toggle selection of all 12 months
  const handleYearClick = (yr: number) => {
    setRangeAnchor(null);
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

  // Unified pointer move on histogram container for smooth surfing
  const handleHistogramPointerMove = (e: React.PointerEvent) => {
    if (isDragging) return;

    if (hoverLeaveTimeoutRef.current) {
      clearTimeout(hoverLeaveTimeoutRef.current);
      hoverLeaveTimeoutRef.current = null;
    }

    const currentIdx = getMonthIndexFromClientX(e.clientX);
    const monthKey = indexToMonthKey(currentIdx);

    const el = histogramRef.current?.querySelector<HTMLElement>(
      `[data-month="${monthKey}"]`
    );
    if (el && histogramRef.current) {
      const hostRect = histogramRef.current.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      const x = elRect.left - hostRect.left + elRect.width / 2;

      setHoverX(x);
      setHoverMonthKey(monthKey);

      if (!isHoverVisible && !hoverEnterTimeoutRef.current) {
        hoverEnterTimeoutRef.current = setTimeout(() => {
          setIsHoverVisible(true);
          hoverEnterTimeoutRef.current = null;
        }, 40);
      }
    }
  };

  const handleHistogramPointerLeave = () => {
    if (isDragging) return;

    if (hoverEnterTimeoutRef.current) {
      clearTimeout(hoverEnterTimeoutRef.current);
      hoverEnterTimeoutRef.current = null;
    }

    // Graceful delayed exit to prevent flickering when moving between elements
    hoverLeaveTimeoutRef.current = setTimeout(() => {
      setIsHoverVisible(false);
      hoverLeaveTimeoutRef.current = null;
    }, 180);
  };

  // Pointer event handlers for drag-to-select range
  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const idx = getMonthIndexFromClientX(e.clientX);
    isPointerDownRef.current = true;
    startClientXRef.current = e.clientX;
    startMonthIdxRef.current = idx;
    hasDraggedRef.current = false;
  };

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (!isPointerDownRef.current) return;
      const dist = Math.abs(e.clientX - startClientXRef.current);
      if (dist >= 5) {
        if (!hasDraggedRef.current) {
          hasDraggedRef.current = true;
          setIsDragging(true);
          setIsHoverVisible(false);
        }
        const currentIdx = getMonthIndexFromClientX(e.clientX);
        const minIdx = Math.min(startMonthIdxRef.current, currentIdx);
        const maxIdx = Math.max(startMonthIdxRef.current, currentIdx);
        setDragRange([indexToMonthKey(minIdx), indexToMonthKey(maxIdx)]);
      }
    };

    const handlePointerUp = () => {
      if (!isPointerDownRef.current) return;
      isPointerDownRef.current = false;

      if (hasDraggedRef.current) {
        if (dragRange) {
          setSelectedDateRange(dragRange);
          setDragRange(null);
          setRangeAnchor(null);
        }
      } else {
        // Plain click
        const clickedKey = indexToMonthKey(startMonthIdxRef.current);
        handleMonthClick(clickedKey);
      }

      setIsDragging(false);
      setDragRange(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [
    dragRange,
    getMonthIndexFromClientX,
    rangeAnchor,
    selectedDateRange,
    setSelectedDateRange,
  ]);

  const clearSelection = () => {
    setSelectedDateRange(null);
    setRangeAnchor(null);
    setDragRange(null);
  };

  // Display label for active selection badge
  const displayLabel = useMemo(() => {
    if (!activeRange) return null;
    const [start, end] = activeRange;
    if (start === end) {
      return formatMonth(start);
    }
    const startYr = start.slice(0, 4);
    const endYr = end.slice(0, 4);
    if (startYr === endYr && start.endsWith('-01') && end.endsWith('-12')) {
      return `${startYr}`;
    }
    return `${formatMonth(start)} – ${formatMonth(end)}`;
  }, [activeRange]);

  // Count exhibits in active range
  const selectedExhibitsCount = useMemo(() => {
    if (!activeRange) return 0;
    const [start, end] = activeRange;
    let sum = 0;
    for (const [key, count] of Object.entries(monthDensity)) {
      if (key >= start && key <= end) {
        sum += count;
      }
    }
    return sum;
  }, [activeRange, monthDensity]);

  // Check if a month is within the active selection
  const isMonthSelected = (key: string): boolean => {
    if (!activeRange) return false;
    return key >= activeRange[0] && key <= activeRange[1];
  };

  // Determine relevant era milestone
  const relevantEraCaption = useMemo(() => {
    if (!activeRange) return null;
    const startYr = parseInt(activeRange[0].slice(0, 4), 10);
    const endYr = parseInt(activeRange[1].slice(0, 4), 10);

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
      milestone: matchedYears
        .map((y) => `${y}: ${ERA_MILESTONES[y]}`)
        .join(' • '),
    };
  }, [activeRange]);

  return (
    <div className="glass-panel rounded-2xl p-6 mb-8 border border-white/80 shadow-sm relative select-none">
      {/* Top Controls Bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between text-xs mono text-slate-500 mb-5 gap-3 min-h-[32px]">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-semibold text-slate-800 text-sm tracking-tight shrink-0">
            CHRONOLOGICAL EVENT DENSITY
          </span>

          {/* Smoothly Transitioning Range Badge (Flicker-free) */}
          <div
            className={`flex items-center gap-1.5 transition-all duration-200 ease-out ${
              activeRange
                ? 'opacity-100 translate-y-0 pointer-events-auto'
                : 'opacity-0 -translate-y-1 pointer-events-none'
            }`}
          >
            {activeRange && (
              <>
                <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-slate-900 text-white font-medium shadow-sm flex items-center gap-1.5 tabular-nums transition-all duration-150">
                  <span>Showing {displayLabel}</span>
                  <span className="text-slate-400 font-normal">
                    ({selectedExhibitsCount.toLocaleString()}{' '}
                    {selectedExhibitsCount === 1 ? 'record' : 'records'})
                  </span>
                  {rangeAnchor && (
                    <span className="text-amber-300 text-[10px] ml-0.5">
                      • click end month
                    </span>
                  )}
                </span>
                <button
                  onClick={clearSelection}
                  className="text-[11px] px-2 py-0.5 rounded-full bg-slate-200/80 hover:bg-slate-300 text-slate-700 transition-colors flex items-center gap-1 cursor-pointer shrink-0"
                  title="Reset date filter"
                >
                  <span>Reset</span>
                  <X className="w-3 h-3 text-slate-500" />
                </button>
              </>
            )}
          </div>

          {!activeRange && (
            <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-500 hidden sm:inline-block transition-opacity duration-200">
              Drag across or click two months to select range
            </span>
          )}
        </div>
      </div>

      {/* Main Larger Scrubber Graphic & Month Pieces */}
      <div className="relative pt-6">
        {/* Single Persistent Smooth Gliding Hover Bubble */}
        <div
          style={{
            transform: `translate3d(${hoverX}px, 0, 0) translate(-50%, 0)`,
            pointerEvents: 'none',
          }}
          className={`absolute -top-3 left-0 z-30 whitespace-nowrap px-2.5 py-0.5 rounded-full bg-slate-900 text-white text-[10px] mono font-medium shadow-md flex items-center gap-1.5 transition-all duration-150 ease-out ${
            isHoverVisible && hoverMonthKey && !isDragging
              ? 'opacity-100 scale-100'
              : 'opacity-0 scale-95 pointer-events-none'
          }`}
        >
          <span>{hoverMonthKey ? formatMonth(hoverMonthKey) : ''}</span>
          <span className="text-slate-400">•</span>
          <span
            className={
              (hoverMonthKey ? monthDensity[hoverMonthKey] || 0 : 0) > 0
                ? 'text-amber-300 font-semibold'
                : 'text-slate-300'
            }
          >
            {hoverMonthKey ? monthDensity[hoverMonthKey] || 0 : 0}{' '}
            {(hoverMonthKey ? monthDensity[hoverMonthKey] || 0 : 0) === 1
              ? 'record'
              : 'records'}
          </span>
        </div>

        <div
          ref={histogramRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handleHistogramPointerMove}
          onPointerLeave={handleHistogramPointerLeave}
          className="relative h-32 flex items-end gap-3 sm:gap-4 md:gap-5 px-1 cursor-crosshair touch-none"
        >
          {YEARS.map((yr) => {
            const isYearFullySelected =
              activeRange &&
              activeRange[0] <= `${yr}-01` &&
              activeRange[1] >= `${yr}-12`;
            const isYearPartiallySelected =
              activeRange &&
              activeRange[0] <= `${yr}-12` &&
              activeRange[1] >= `${yr}-01`;

            return (
              <div
                key={yr}
                data-year-col={yr}
                className="flex-1 flex flex-col justify-end items-center h-full group/year"
              >
                {/* 12 Month Bar Pieces */}
                <div className="w-full flex items-end gap-[1.5px] sm:gap-[2.5px] h-24">
                  {Array.from({ length: 12 }, (_, monthIdx) => {
                    const monthNumber = monthIdx + 1;
                    const monthKey = `${yr}-${String(monthNumber).padStart(2, '0')}`;
                    const count = monthDensity[monthKey] || 0;
                    const inSelection = isMonthSelected(monthKey);
                    const isAnySelected = !!activeRange;

                    let heightPercent = 9;
                    if (count > 0) {
                      heightPercent = Math.max(
                        24,
                        Math.round((count / maxDensity) * 100)
                      );
                    }

                    const isPeak =
                      count >= 5 || (count > 0 && count === maxDensity);

                    let barColorClass = '';
                    if (isAnySelected) {
                      if (inSelection) {
                        if (isPeak) {
                          barColorClass =
                            'bg-rose-500 shadow-md ring-2 ring-rose-400/40';
                        } else if (count > 0) {
                          barColorClass =
                            'bg-slate-900 shadow-md ring-2 ring-slate-400/40';
                        } else {
                          barColorClass = 'bg-slate-400/80';
                        }
                      } else {
                        barColorClass =
                          count > 0
                            ? 'bg-slate-300/40 opacity-30'
                            : 'bg-slate-200/30 opacity-20';
                      }
                    } else {
                      if (isPeak) {
                        barColorClass =
                          'bg-rose-500/85 hover:bg-rose-600 shadow-sm';
                      } else if (count > 0) {
                        barColorClass =
                          'bg-slate-700/80 hover:bg-slate-900 shadow-sm';
                      } else {
                        barColorClass = 'bg-slate-300/60 hover:bg-slate-400';
                      }
                    }

                    return (
                      <div
                        key={monthKey}
                        data-month={monthKey}
                        className="flex-1 flex flex-col justify-end h-full relative cursor-pointer"
                      >
                        <div
                          style={{ height: `${heightPercent}%` }}
                          className={`w-full rounded-t-sm transition-all duration-150 ease-out ${barColorClass}`}
                        />
                      </div>
                    );
                  })}
                </div>

                {/* Year Button with Visible Obvious Era Milestone Dot */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleYearClick(yr);
                  }}
                  className={`text-xs mono mt-3 font-semibold transition-all cursor-pointer px-2 py-0.5 rounded flex items-center gap-1.5 ${
                    isYearFullySelected
                      ? 'bg-slate-900 text-white shadow-sm scale-105'
                      : isYearPartiallySelected
                      ? 'bg-slate-200 text-slate-900'
                      : 'text-slate-400 hover:text-slate-800 hover:bg-slate-200/60'
                  }`}
                  title={
                    ERA_MILESTONES[yr]
                      ? `${yr} (${ERA_MILESTONES[yr]})`
                      : `Click to filter to year ${yr}`
                  }
                >
                  {ERA_MILESTONES[yr] && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full transition-all shrink-0 ${
                        isYearFullySelected || isYearPartiallySelected
                          ? 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)] ring-2 ring-amber-400/50'
                          : 'bg-amber-500/75'
                      }`}
                    />
                  )}
                  <span>{yr}</span>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Selected Era Milestone Caption with Visible Obvious Dot */}
      <div className="mt-4 pt-3 border-t border-slate-200/60 flex flex-col sm:flex-row items-start sm:items-center justify-between text-xs text-slate-600 gap-2">
        {relevantEraCaption ? (
          <div className="flex items-center gap-2.5">
            <span className="relative flex h-3 w-3 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-80" />
              <span className="relative inline-flex rounded-full h-3 w-3 bg-amber-500 shadow-[0_0_10px_rgba(245,158,11,0.9)] ring-2 ring-amber-200" />
            </span>
            <span className="font-bold text-slate-800 mono tracking-wide">
              {relevantEraCaption.title.toUpperCase()}:
            </span>
            <span className="text-slate-700 font-medium truncate max-w-xl">
              {relevantEraCaption.milestone}
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-2.5 text-slate-500">
            <span className="relative flex h-3 w-3 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.9)] ring-2 ring-emerald-200" />
            </span>
            <span className="font-semibold text-slate-700 mono">
              2008–2016 TRIAL RECORD:
            </span>
            <span>Theranos Criminal & Civil Evidence Stream</span>
          </div>
        )}

        <div className="mono text-[11px] text-slate-400 self-end sm:self-auto shrink-0">
          {activeRange ? (
            <span>
              <strong className="text-slate-700">
                {selectedExhibitsCount.toLocaleString()}
              </strong>{' '}
              records in selected range
            </span>
          ) : (
            <span>
              {totalDensityCount.toLocaleString()} records cataloged
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
