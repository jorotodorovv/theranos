import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { X } from 'lucide-react';
import { ERA_MILESTONES } from '../utils/eras';
import { scrollToTop } from '../utils/scroll';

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

const START_YEAR = 2006;
const END_YEAR = 2016;
const YEARS = [2006, 2007, 2008, 2009, 2010, 2011, 2012, 2013, 2014, 2015, 2016];
const PRE_YEARS = [2000, 2001, 2002, 2003, 2004, 2005];
const PRE_2006_RANGE: [string, string] = ["2000-01", "2005-12"];
const TOTAL_MONTHS = (END_YEAR - START_YEAR + 1) * 12;

/** Histogram geometry relative to the histogram's left edge, cached so pointer moves don't force layout. */
interface ColLayout {
  cols: { year: number; left: number; right: number }[];
  monthCenters: Map<string, number>;
}
/** Stack order bottom -> top; colors match the three evidence columns below. */
const TRACK_SEGMENTS = [
  { key: 'private_reality', label: 'Private', bar: 'bg-rose-500 dark:bg-rose-400/80', dim: 'bg-rose-200' },
  { key: 'public_representation', label: 'Public', bar: 'bg-teal-500 dark:bg-teal-400/75', dim: 'bg-teal-200' },
  { key: 'regulatory', label: 'Regulatory', bar: 'bg-violet-500 dark:bg-violet-400/80', dim: 'bg-violet-200' },
] as const;

const MONTH_NAMES_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function monthKeyToIndex(key: string): number {
  const [y, m] = key.split('-').map(Number);
  const idx = (y - START_YEAR) * 12 + (m - 1);
  return Math.max(0, Math.min(TOTAL_MONTHS - 1, idx));
}

export function indexToMonthKey(index: number): string {
  const clamped = Math.max(0, Math.min(TOTAL_MONTHS - 1, index));
  const year = START_YEAR + Math.floor(clamped / 12);
  const month = (clamped % 12) + 1;
  return `${year}-${String(month).padStart(2, '0')}`;
}

function formatMonth(key: string): string {
  const [y, m] = key.split('-');
  return `${MONTH_NAMES_SHORT[parseInt(m, 10) - 1]} ${y}`;
}

const TimelineScrubberImpl: React.FC<TimelineScrubberProps> = ({
  selectedDateRange,
  setSelectedDateRange,
  monthDensity,
  trackMonthDensity,
  yearDensity,
  totalRecords,
  selectedTrack = 'all',
  setSelectedTrack,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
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
  // The bubble follows the pointer, so it is updated straight on the DOM instead of through React state:
  // re-rendering ~140 bars on every pointer move is what made the scrubber janky.
  const bubbleRef = useRef<HTMLDivElement>(null);
  const bubbleLabelRef = useRef<HTMLSpanElement>(null);
  const bubbleCountRef = useRef<HTMLSpanElement>(null);
  const hoverKeyRef = useRef<string | null>(null);
  const isHoverVisibleRef = useRef(false);
  const pointerRafRef = useRef<number | null>(null);
  const lastDragIdxRef = useRef(-1);
  const colLayoutRef = useRef<ColLayout | null>(null);
  const hoverLeaveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hoverEnterTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Maximum density for scaling bar heights
  const maxDensity = useMemo(() => {
    const values = Object.values(monthDensity);
    return Math.max(...values, 1);
  }, [monthDensity]);

  // Column geometry is measured once per layout change (not per pointer move)
  const getColLayout = useCallback((): ColLayout | null => {
    if (colLayoutRef.current) return colLayoutRef.current;
    const host = histogramRef.current;
    if (!host) return null;
    const hostLeft = host.getBoundingClientRect().left;
    const cols = Array.from(host.querySelectorAll<HTMLElement>('[data-year-col]'))
      .map((el) => {
        const rect = el.getBoundingClientRect();
        return {
          year: parseInt(el.getAttribute('data-year-col') || '', 10),
          left: rect.left - hostLeft,
          right: rect.right - hostLeft,
        };
      })
      .filter((c) => !isNaN(c.year) && c.year >= START_YEAR && c.year <= END_YEAR);
    const monthCenters = new Map<string, number>();
    host.querySelectorAll<HTMLElement>('[data-month]').forEach((el) => {
      const rect = el.getBoundingClientRect();
      monthCenters.set(el.getAttribute('data-month') || '', rect.left - hostLeft + rect.width / 2);
    });
    colLayoutRef.current = { cols, monthCenters };
    return colLayoutRef.current;
  }, []);

  useEffect(() => {
    colLayoutRef.current = null;
    const host = histogramRef.current;
    if (!host) return;
    const invalidate = () => {
      colLayoutRef.current = null;
    };
    window.addEventListener('resize', invalidate);
    if (typeof ResizeObserver === 'undefined') {
      return () => window.removeEventListener('resize', invalidate);
    }
    const observer = new ResizeObserver(invalidate);
    observer.observe(host);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', invalidate);
    };
  }, []);

  // Convert clientX to month index 0..TOTAL_MONTHS-1 based strictly on histogram year columns
  const getMonthIndexFromClientX = useCallback((clientX: number): number => {
    const host = histogramRef.current;
    const layout = getColLayout();
    if (!host || !layout || !layout.cols.length) return 0;
    const { cols } = layout;
    const x = clientX - host.getBoundingClientRect().left;
    const first = cols[0];
    const last = cols[cols.length - 1];

    if (x <= first.left) return 0;
    if (x >= last.right) return TOTAL_MONTHS - 1;

    for (let k = 0; k < cols.length; k++) {
      const col = cols[k];
      const yearOffset = col.year - START_YEAR;
      if (x >= col.left && x <= col.right) {
        const monthFrac = Math.max(
          0,
          Math.min(11, Math.floor(((x - col.left) / (col.right - col.left)) * 12))
        );
        return yearOffset * 12 + monthFrac;
      }
      if (k < cols.length - 1) {
        const next = cols[k + 1];
        if (x > col.right && x < next.left) {
          const mid = (col.right + next.left) / 2;
          return x < mid ? yearOffset * 12 + 11 : (next.year - START_YEAR) * 12;
        }
      }
    }
    return 0;
  }, [getColLayout]);

  const showBubble = useCallback((x: number, label: string, count: number) => {
    const bubble = bubbleRef.current;
    if (!bubble) return;
    bubble.style.transform = `translate3d(${x}px, 0, 0) translate(-50%, 0)`;
    if (bubbleLabelRef.current) bubbleLabelRef.current.textContent = label;
    if (bubbleCountRef.current) {
      bubbleCountRef.current.textContent = `${count} ${count === 1 ? 'record' : 'records'}`;
      bubbleCountRef.current.className = count > 0 ? 'text-emerald-300 font-semibold' : 'text-slate-300';
    }
  }, []);

  const setBubbleVisible = useCallback((visible: boolean) => {
    isHoverVisibleRef.current = visible;
    if (bubbleRef.current) bubbleRef.current.style.opacity = visible ? '1' : '0';
  }, []);

  useEffect(
    () => () => {
      if (pointerRafRef.current !== null) cancelAnimationFrame(pointerRafRef.current);
      if (hoverEnterTimeoutRef.current) clearTimeout(hoverEnterTimeoutRef.current);
      if (hoverLeaveTimeoutRef.current) clearTimeout(hoverLeaveTimeoutRef.current);
    },
    []
  );

  // Determine current active range
  const activeRange = dragRange || selectedDateRange;

  // Single-click or two-click month range logic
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
    scrollToTop();
  };

  const isPre2006Active = Boolean(
    activeRange &&
    activeRange[0] <= "2005-12" &&
    activeRange[1] >= "2000-01" &&
    activeRange[1] <= "2005-12"
  );

  const handlePre2006Click = () => {
    setRangeAnchor(null);
    setDragRange(null);
    if (isPre2006Active) {
      setSelectedDateRange(null);
    } else {
      setSelectedDateRange(PRE_2006_RANGE);
    }
    scrollToTop();
  };

  // Click on a year button to toggle selection of all 12 months cleanly in 1 click
  const handleYearClick = (yr: number) => {
    setRangeAnchor(null);
    setDragRange(null);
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
    scrollToTop();
  };

  // Unified pointer move on histogram container for smooth surfing (at most one update per frame)
  const handleHistogramPointerMove = (e: React.PointerEvent) => {
    if (isDragging) return;

    if (hoverLeaveTimeoutRef.current) {
      clearTimeout(hoverLeaveTimeoutRef.current);
      hoverLeaveTimeoutRef.current = null;
    }

    if ((e.target as HTMLElement).closest('[data-col="pre2006"]')) {
      return;
    }

    const clientX = e.clientX;
    if (pointerRafRef.current !== null) return;
    pointerRafRef.current = requestAnimationFrame(() => {
      pointerRafRef.current = null;
      const monthKey = indexToMonthKey(getMonthIndexFromClientX(clientX));
      const x = getColLayout()?.monthCenters.get(monthKey);
      if (x === undefined) return;

      if (hoverKeyRef.current !== monthKey) {
        hoverKeyRef.current = monthKey;
        showBubble(x, formatMonth(monthKey), monthDensity[monthKey] || 0);
      }

      if (!isHoverVisibleRef.current && !hoverEnterTimeoutRef.current) {
        hoverEnterTimeoutRef.current = setTimeout(() => {
          setBubbleVisible(true);
          hoverEnterTimeoutRef.current = null;
        }, 40);
      }
    });
  };

  const handleHistogramPointerLeave = () => {
    if (isDragging) return;

    if (hoverEnterTimeoutRef.current) {
      clearTimeout(hoverEnterTimeoutRef.current);
      hoverEnterTimeoutRef.current = null;
    }

    // Graceful delayed exit to prevent flickering when moving between elements
    hoverLeaveTimeoutRef.current = setTimeout(() => {
      setBubbleVisible(false);
      hoverKeyRef.current = null;
      hoverLeaveTimeoutRef.current = null;
    }, 180);
  };

  const handlePreYearEnter = (e: React.MouseEvent<HTMLElement>, yr: number, count: number) => {
    const host = histogramRef.current;
    if (!host) return;
    const hostRect = host.getBoundingClientRect();
    const elRect = e.currentTarget.getBoundingClientRect();
    hoverKeyRef.current = null;
    showBubble(elRect.left - hostRect.left + elRect.width / 2, `${yr}`, count);
    setBubbleVisible(true);
  };

  // Pointer event handlers for drag-to-select range on month bars
  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const idx = getMonthIndexFromClientX(e.clientX);
    isPointerDownRef.current = true;
    startClientXRef.current = e.clientX;
    startMonthIdxRef.current = idx;
    lastDragIdxRef.current = -1;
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
          setBubbleVisible(false);
        }
        const currentIdx = getMonthIndexFromClientX(e.clientX);
        // Only re-render when the pointer crosses into another month
        if (currentIdx === lastDragIdxRef.current) return;
        lastDragIdxRef.current = currentIdx;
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
          scrollToTop();
        }
      } else {
        // Plain click on month bar
        const clickedKey = indexToMonthKey(startMonthIdxRef.current);
        handleMonthClick(clickedKey);
      }

      setIsDragging(false);
      setDragRange(null);
    };

    const handlePointerCancel = () => {
      isPointerDownRef.current = false;
      hasDraggedRef.current = false;
      setIsDragging(false);
      setDragRange(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
    };
  }, [
    dragRange,
    getMonthIndexFromClientX,
    setBubbleVisible,
    rangeAnchor,
    selectedDateRange,
    setSelectedDateRange,
  ]);

  const clearSelection = () => {
    setSelectedDateRange(null);
    setRangeAnchor(null);
    setDragRange(null);
    scrollToTop();
  };

  // Display label for active selection badge
  const displayLabel = useMemo(() => {
    if (!activeRange) return null;
    const [start, end] = activeRange;
    if (start <= "2005-12" && end <= "2005-12") {
      return "2000–2005";
    }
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

  // Per-track share of a month's bar, as percentages summing to 100 (empty when the month has no records)
  const getSegments = (monthKey: string) => {
    const tracks = trackMonthDensity?.[monthKey];
    const total = monthDensity[monthKey] || 0;
    if (!tracks || total <= 0) return [];
    const sum = TRACK_SEGMENTS.reduce((acc, t) => acc + (tracks[t.key] || 0), 0);
    if (sum <= 0) return [];
    return TRACK_SEGMENTS.map((t) => ({ ...t, count: tracks[t.key] || 0, pct: ((tracks[t.key] || 0) / sum) * 100 })).filter(
      (t) => t.count > 0
    );
  };

  const getComputedYearTotal = useCallback(
    (yr: number): number => {
      let count = 0;
      for (let m = 1; m <= 12; m++) {
        const ym = `${yr}-${String(m).padStart(2, "0")}`;
        count += monthDensity[ym] || 0;
      }
      return count;
    },
    [monthDensity]
  );

  const getYearSegments = useCallback(
    (yr: number) => {
      let privateCount = 0;
      let publicCount = 0;
      let regulatoryCount = 0;
      for (let m = 1; m <= 12; m++) {
        const ym = `${yr}-${String(m).padStart(2, "0")}`;
        if (trackMonthDensity?.[ym]) {
          privateCount += trackMonthDensity[ym].private_reality || 0;
          publicCount += trackMonthDensity[ym].public_representation || 0;
          regulatoryCount += trackMonthDensity[ym].regulatory || 0;
        }
      }
      const sum = privateCount + publicCount + regulatoryCount;
      if (sum <= 0) return [];
      const segments = [];
      if (privateCount > 0) {
        segments.push({ key: "private_reality", count: privateCount, pct: (privateCount / sum) * 100, bar: "bg-rose-500 dark:bg-rose-400/80" });
      }
      if (publicCount > 0) {
        segments.push({ key: "public_representation", count: publicCount, pct: (publicCount / sum) * 100, bar: "bg-teal-500 dark:bg-teal-400/75" });
      }
      if (regulatoryCount > 0) {
        segments.push({ key: "regulatory", count: regulatoryCount, pct: (regulatoryCount / sum) * 100, bar: "bg-violet-500 dark:bg-violet-400/80" });
      }
      return segments;
    },
    [trackMonthDensity]
  );

  const getPreYearCount = useCallback(
    (yr: number) => {
      let sum = 0;
      for (let m = 1; m <= 12; m++) {
        const ym = `${yr}-${String(m).padStart(2, "0")}`;
        sum += monthDensity[ym] || 0;
      }
      return Math.max(yearDensity?.[yr] || 0, sum);
    },
    [monthDensity, yearDensity]
  );

  const pre2006Stats = useMemo(() => {
    let privateCount = 0;
    let publicCount = 0;
    let regulatoryCount = 0;
    let monthSum = 0;
    let yearSum = 0;

    for (const yr of PRE_YEARS) {
      yearSum += yearDensity?.[yr] || 0;
      for (let m = 1; m <= 12; m++) {
        const ym = `${yr}-${String(m).padStart(2, "0")}`;
        monthSum += monthDensity[ym] || 0;
        if (trackMonthDensity?.[ym]) {
          privateCount += trackMonthDensity[ym].private_reality || 0;
          publicCount += trackMonthDensity[ym].public_representation || 0;
          regulatoryCount += trackMonthDensity[ym].regulatory || 0;
        }
      }
    }

    const trackSum = privateCount + publicCount + regulatoryCount;
    const total = Math.max(yearSum, monthSum, trackSum);

    const segments = [];
    if (trackSum > 0) {
      if (privateCount > 0) {
        segments.push({ key: "private_reality", count: privateCount, pct: (privateCount / trackSum) * 100, bar: "bg-rose-500 dark:bg-rose-400/80" });
      }
      if (publicCount > 0) {
        segments.push({ key: "public_representation", count: publicCount, pct: (publicCount / trackSum) * 100, bar: "bg-teal-500 dark:bg-teal-400/75" });
      }
      if (regulatoryCount > 0) {
        segments.push({ key: "regulatory", count: regulatoryCount, pct: (regulatoryCount / trackSum) * 100, bar: "bg-violet-500 dark:bg-violet-400/80" });
      }
    }

    return {
      total,
      privateCount,
      publicCount,
      regulatoryCount,
      segments,
    };
  }, [yearDensity, monthDensity, trackMonthDensity]);

  const maxYearDensity = useMemo(() => {
    let max = Math.max(pre2006Stats.total, 1);
    for (const yr of YEARS) {
      const count = yearDensity?.[yr] !== undefined ? yearDensity[yr] : getComputedYearTotal(yr);
      if (count > max) max = count;
    }
    return max;
  }, [yearDensity, getComputedYearTotal, pre2006Stats.total]);

  // Check if a month is within the active selection
  const isMonthSelected = (key: string): boolean => {
    if (!activeRange) return false;
    return key >= activeRange[0] && key <= activeRange[1];
  };

  return (
    <div
      ref={containerRef}
      className="relative mb-5 sm:mb-8"
    >
      <div
        ref={cardRef}
        className="w-full glass-panel rounded-2xl p-4 sm:p-6 border border-white/80 dark:border-white/[0.08] shadow-sm relative select-none"
      >
        {/* Top Controls Bar */}
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between text-xs mono text-slate-500 dark:text-zinc-400 mb-3 sm:mb-5 gap-2 sm:gap-3 min-h-[32px]">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-slate-800 dark:text-zinc-100 text-xs sm:text-sm tracking-tight shrink-0">
                        <span className="sm:hidden">EVENT DENSITY</span>
                        <span className="hidden sm:inline">CHRONOLOGICAL EVENT DENSITY</span>
                      </span>

                      {/* Smoothly Transitioning Range Badge */}
                      <div
                        className={`flex items-center gap-1.5 transition-all duration-200 ease-out ${
                          activeRange
                            ? 'opacity-100 translate-y-0 pointer-events-auto'
                            : 'opacity-0 -translate-y-1 pointer-events-none'
                        }`}
                      >
                        {activeRange && (
                          <>
                            <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-slate-900 dark:bg-white/[0.14] text-white border border-transparent dark:border-white/[0.2] font-medium shadow-sm flex items-center gap-1.5 tabular-nums transition-all duration-150">
                              <span>Showing {displayLabel}</span>
                              <span className="text-slate-400 dark:text-zinc-300 font-normal">
                                ({selectedExhibitsCount.toLocaleString()}{' '}
                                {selectedExhibitsCount === 1 ? 'record' : 'records'})
                              </span>
                              {rangeAnchor && (
                                <span className="text-sky-300 text-[10px] ml-0.5">
                                  • click end month
                                </span>
                              )}
                            </span>
                            <button
                              type="button"
                              onClick={clearSelection}
                              className="text-[11px] px-2 py-0.5 rounded-full bg-slate-200/80 dark:bg-white/[0.07] hover:bg-slate-300 dark:hover:bg-white/[0.13] text-slate-700 dark:text-zinc-200 border border-transparent dark:border-white/[0.1] transition-colors flex items-center gap-1 cursor-pointer shrink-0"
                              title="Reset date filter"
                            >
                              <span>Reset</span>
                              <X className="w-3 h-3 text-slate-500 dark:text-zinc-400" />
                            </button>
                          </>
                        )}
                      </div>

                      {!activeRange && (
                        <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-white/[0.05] text-slate-500 dark:text-zinc-400 border border-transparent dark:border-white/[0.07] transition-opacity duration-200">
                          <span className="hidden sm:inline">Drag across or click two months to select range</span>
                          <span className="sm:hidden">Drag or tap months · tap a year</span>
                        </span>
                      )}
                    </div>

                    <div className="hidden md:flex items-center gap-1.5 text-[10px] mono">
                      <span className="text-slate-400 dark:text-zinc-500 mr-1 font-semibold uppercase text-[9px] tracking-wider">Tracks:</span>
                      {TRACK_SEGMENTS.map((t) => {
                        const isCurrent = selectedTrack === t.key;
                        const isAnyTrackFiltered = selectedTrack !== 'all';
                        return (
                          <button
                            key={t.key}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedTrack?.(isCurrent ? 'all' : t.key);
                            }}
                            className={`flex items-center gap-1 px-2 py-0.5 rounded-md transition-all cursor-pointer ${
                              isCurrent
                                ? 'bg-slate-900 dark:bg-white/[0.14] text-white shadow-xs font-semibold ring-1 ring-slate-800 dark:ring-white/[0.22]'
                                : isAnyTrackFiltered
                                ? 'text-slate-400 dark:text-zinc-500 opacity-60 hover:opacity-100 hover:bg-slate-100 dark:hover:bg-white/[0.06]'
                                : 'text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06]'
                            }`}
                            title={isCurrent ? `Active: ${t.label} path (Click to show all)` : `Filter to ${t.label} path`}
                          >
                            <span className={`w-2 h-2 rounded-sm ${t.bar}`} />
                            <span>{t.label}</span>
                          </button>
                        );
                      })}
                      {selectedTrack !== 'all' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedTrack?.('all');
                          }}
                          className="text-[9px] font-semibold text-rose-600 hover:text-rose-700 dark:text-rose-400 dark:hover:text-rose-300 underline ml-1 cursor-pointer"
                        >
                          Show all
                        </button>
                      )}
                    </div>


                  </div>

                  {/* Main Scrubber Graphic & Month Pieces */}
                  <div className="relative pt-6">
                    {/* Single persistent gliding hover bubble (driven imperatively via refs) */}
                    <div
                      ref={bubbleRef}
                      style={{ opacity: 0, pointerEvents: 'none' }}
                      className="absolute -top-3 left-0 z-30 whitespace-nowrap px-2.5 py-0.5 rounded-full bg-slate-900 dark:bg-[#1a1c24] text-white text-[10px] mono font-medium shadow-md border border-transparent dark:border-white/[0.14] flex items-center gap-1.5 transition-[opacity,transform] duration-150 ease-out will-change-transform"
                    >
                      <span ref={bubbleLabelRef} />
                      <span className="text-slate-400 dark:text-zinc-500">•</span>
                      <span ref={bubbleCountRef} className="text-slate-300" />
                    </div>

                    {/* 1. Month Histogram (Dedicated drag & click surface) */}
                    <div
                      ref={histogramRef}
                      onPointerDown={handlePointerDown}
                      onPointerMove={handleHistogramPointerMove}
                      onPointerLeave={handleHistogramPointerLeave}
                      className="relative h-24 flex items-end gap-1 sm:gap-2 md:gap-4 lg:gap-5 px-0 sm:px-1 cursor-crosshair touch-pan-y select-none"
                    >
                      {/* 2000-2005 Column */}
                      <div
                        key="bars-col-pre2006"
                        data-col="pre2006"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          handlePre2006Click();
                        }}
                        className="flex-1 flex items-end gap-[0.5px] sm:gap-[2.5px] h-full cursor-pointer"
                        title={`2000-2005: ${pre2006Stats.total.toLocaleString()} records`}
                      >
                        {/* Mobile: 1 single aggregate year bar */}
                        <div
                          key="year-bar-pre2006"
                          className="sm:hidden flex-1 flex flex-col justify-end h-full relative cursor-pointer group/bar"
                        >
                          <div
                            style={{
                              height: `${
                                pre2006Stats.total > 0
                                  ? Math.max((pre2006Stats.total / maxYearDensity) * 100, 6)
                                  : 0
                              }%`,
                              minHeight: pre2006Stats.total > 0 ? "4px" : "2px",
                            }}
                            className={`w-full rounded-t-sm overflow-hidden flex flex-col-reverse transition-[opacity,filter,background-color] duration-150 ease-out ${
                              pre2006Stats.total > 0
                                ? `${
                                    activeRange && !isPre2006Active
                                      ? "opacity-30"
                                      : "opacity-100 group-hover/bar:brightness-90 dark:group-hover/bar:brightness-110"
                                  } ${
                                    isPre2006Active
                                      ? "shadow-md ring-2 ring-slate-400/40 dark:ring-white/45"
                                      : ""
                                  }`
                                : activeRange && !isPre2006Active
                                ? "bg-slate-200/30 dark:bg-white/[0.05] opacity-20"
                                : "bg-slate-300/60 dark:bg-white/[0.08] group-hover/bar:bg-slate-400 dark:group-hover/bar:bg-white/[0.2]"
                            }`}
                          >
                            {pre2006Stats.segments.map((seg) => (
                              <div
                                key={seg.key}
                                style={{ height: `${seg.pct}%` }}
                                className={seg.bar}
                              />
                            ))}
                          </div>
                        </div>

                        {/* Desktop / Tablet: 6 sub-bars for 2000..2005 */}
                        <div className="hidden sm:flex flex-1 items-end gap-[0.5px] sm:gap-[2.5px] h-full">
                          {PRE_YEARS.map((yr) => {
                            const yrCount = getPreYearCount(yr);
                            const yrHeightPercent =
                              yrCount > 0 ? Math.max((yrCount / maxDensity) * 100, 4) : 0;
                            const yrSegments = getYearSegments(yr);
                            const yrDimmed = Boolean(activeRange) && !isPre2006Active;

                            return (
                              <div
                                key={`year-bar-${yr}`}
                                data-pre-year={yr}
                                className="flex-1 flex flex-col justify-end h-full relative cursor-pointer group/bar"
                                onMouseEnter={(e) => handlePreYearEnter(e, yr, yrCount)}
                              >
                                <div
                                  style={{
                                    height: `${yrHeightPercent}%`,
                                    minHeight: '2px',
                                  }}
                                  className={`w-full rounded-t-sm overflow-hidden flex flex-col-reverse transition-[opacity,filter,background-color] duration-150 ease-out ${
                                    yrCount > 0
                                      ? `${
                                          yrDimmed
                                            ? "opacity-30"
                                            : "opacity-100 group-hover/bar:brightness-90 dark:group-hover/bar:brightness-110"
                                        } ${
                                          isPre2006Active
                                            ? "shadow-md ring-2 ring-slate-400/40 dark:ring-white/45"
                                            : ""
                                        }`
                                      : yrDimmed
                                      ? "bg-slate-200/30 dark:bg-white/[0.05] opacity-20"
                                      : "bg-slate-300/60 dark:bg-white/[0.08] group-hover/bar:bg-slate-400 dark:group-hover/bar:bg-white/[0.2]"
                                  }`}
                                >
                                  {yrSegments.map((seg) => (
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
                      </div>
                      {YEARS.map((yr) => {
                        const yearCount =
                          yearDensity?.[yr] !== undefined ? yearDensity[yr] : getComputedYearTotal(yr);
                        const isYearSelected =
                          activeRange &&
                          activeRange[0] <= `${yr}-12` &&
                          activeRange[1] >= `${yr}-01`;
                        const isAnySelected = !!activeRange;
                        const yearHeightPercent =
                          yearCount > 0 ? (yearCount / maxYearDensity) * 100 : 0;
                        const yearSegments = getYearSegments(yr);
                        const yearDimmed = isAnySelected && !isYearSelected;

                        return (
                          <div
                            key={`bars-col-${yr}`}
                            data-year-col={yr}
                            className="flex-1 flex items-end gap-[0.5px] sm:gap-[2.5px] h-full"
                          >
                            {/* Mobile: 1 single year bar (17 bars separated by year instead of 204 months) */}
                            <div
                              key={`year-bar-${yr}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleYearClick(yr);
                              }}
                              className="sm:hidden flex-1 flex flex-col justify-end h-full relative cursor-pointer group/bar"
                            >
                              <div
                                style={{
                                  height: `${yearHeightPercent}%`,
                                  minHeight: yearCount > 0 ? '4px' : '2px',
                                }}
                                className={`w-full rounded-t-sm overflow-hidden flex flex-col-reverse transition-[opacity,filter,background-color] duration-150 ease-out ${
                                  yearCount > 0
                                    ? `${yearDimmed ? 'opacity-30' : 'opacity-100 group-hover/bar:brightness-90 dark:group-hover/bar:brightness-110'} ${
                                        isYearSelected ? 'shadow-md ring-2 ring-slate-400/40 dark:ring-white/45' : ''
                                      }`
                                    : yearDimmed
                                    ? 'bg-slate-200/30 dark:bg-white/[0.05] opacity-20'
                                    : 'bg-slate-300/60 dark:bg-white/[0.08] group-hover/bar:bg-slate-400 dark:group-hover/bar:bg-white/[0.2]'
                                }`}
                              >
                                {yearSegments.map((seg) => (
                                  <div
                                    key={seg.key}
                                    style={{ height: `${seg.pct}%` }}
                                    className={seg.bar}
                                  />
                                ))}
                              </div>
                            </div>

                            {/* Desktop / Tablet: 12 month sub-bars */}
                            <div className="hidden sm:flex flex-1 items-end gap-[0.5px] sm:gap-[2.5px] h-full">
                              {Array.from({ length: 12 }, (_, monthIdx) => {
                                const monthNumber = monthIdx + 1;
                                const monthKey = `${yr}-${String(monthNumber).padStart(2, '0')}`;
                                const count = monthDensity[monthKey] || 0;
                                const inSelection = isMonthSelected(monthKey);

                                // Strictly proportional to the tallest month in the current view
                                const heightPercent = (count / maxDensity) * 100;

                                const segments = getSegments(monthKey);
                                const dimmed = isAnySelected && !inSelection;

                                return (
                                  <div
                                    key={monthKey}
                                    data-month={monthKey}
                                    className="flex-1 flex flex-col justify-end h-full relative cursor-pointer group/bar"
                                  >
                                    <div
                                      style={{ height: `${heightPercent}%`, minHeight: '2px' }}
                                      className={`w-full rounded-t-sm overflow-hidden flex flex-col-reverse transition-[opacity,filter,background-color] duration-150 ease-out ${
                                        count > 0
                                          ? `${dimmed ? 'opacity-30' : 'opacity-100 group-hover/bar:brightness-90 dark:group-hover/bar:brightness-110'} ${
                                              inSelection ? 'shadow-md ring-2 ring-slate-400/40 dark:ring-white/45' : ''
                                            }`
                                          : dimmed
                                          ? 'bg-slate-200/30 dark:bg-white/[0.05] opacity-20'
                                          : 'bg-slate-300/60 dark:bg-white/[0.08] group-hover/bar:bg-slate-400 dark:group-hover/bar:bg-white/[0.2]'
                                      }`}
                                    >
                                      {segments.map((seg) => (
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
                          </div>
                        );
                      })}
                    </div>

                    {/* 2. Year Selection Buttons (Independent Row - Never conflicts with month drag) */}
                    <div className="flex items-center gap-1 sm:gap-2 md:gap-4 lg:gap-5 px-0 sm:px-1 mt-3">
                      {/* 2000-2005 Button */}
                      <div key="year-btn-col-pre2006" data-year-btn="pre2006" className="flex-1 flex justify-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            e.preventDefault();
                            handlePre2006Click();
                          }}
                          className={`text-[10px] sm:text-xs mono font-semibold transition-[transform,background-color,color,box-shadow] cursor-pointer px-0 md:px-2.5 py-2 sm:py-1 rounded-md flex items-center justify-center gap-1.5 w-full hover:scale-105 active:scale-95 ${
                            isPre2006Active
                              ? "bg-slate-900 dark:bg-white/[0.14] text-white shadow-sm ring-1 ring-slate-800 dark:ring-white/[0.22]"
                              : "text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.05]"
                          }`}
                          title={`Click to filter to records from 2000-2005 (${pre2006Stats.total.toLocaleString()} records)`}
                        >
                          <span className="sm:hidden">&#39;00-&#39;05</span>
                          <span className="hidden sm:inline">2000-2005</span>
                        </button>
                      </div>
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
                            key={`year-btn-col-${yr}`}
                            className="flex-1 flex justify-center"
                          >
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                e.preventDefault();
                                handleYearClick(yr);
                              }}
                              className={`text-[10px] sm:text-xs mono font-semibold transition-[transform,background-color,color,box-shadow] cursor-pointer px-0 md:px-2.5 py-2 sm:py-1 rounded-md flex items-center justify-center gap-1.5 w-full hover:scale-105 active:scale-95 ${
                                isYearFullySelected
                                  ? 'bg-slate-900 dark:bg-white/[0.14] text-white shadow-sm ring-1 ring-slate-800 dark:ring-white/[0.22]'
                                  : isYearPartiallySelected
                                  ? 'bg-slate-200 dark:bg-white/[0.08] text-slate-900 dark:text-zinc-100 font-bold ring-1 ring-transparent dark:ring-white/[0.12]'
                                  : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.05]'
                              }`}
                              title={
                                ERA_MILESTONES[yr]
                                  ? `${yr} (${ERA_MILESTONES[yr]})`
                                  : `Click to filter to year ${yr}`
                              }
                            >
                              <span className="sm:hidden">{`’${String(yr).slice(2)}`}</span>
                              <span className="hidden sm:inline">{yr}</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
      </div>
    </div>
  );
};

export const TimelineScrubber = React.memo(TimelineScrubberImpl);
