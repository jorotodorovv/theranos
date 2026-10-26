import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { Sparkles, GripVertical, Calendar, RotateCcw } from 'lucide-react';

interface TimelineScrubberProps {
  selectedYear?: number | null;
  setSelectedYear?: (y: number | null) => void;
  selectedDateRange: [string, string] | null;
  setSelectedDateRange: (range: [string, string] | null) => void;
  monthDensity: Record<string, number>;
  totalMonthDensity?: Record<string, number>;
  trackMonthDensity?: Record<string, Record<string, number>>;
  yearDensity: Record<number, number>;
  selectedTrack: 'all' | 'private_reality' | 'public_representation' | 'regulatory';
  setSelectedTrack: (t: 'all' | 'private_reality' | 'public_representation' | 'regulatory') => void;
}

const YEARS = [2008, 2009, 2010, 2011, 2012, 2013, 2014, 2015, 2016];
const MONTH_NAMES_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_NAMES_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const ERA_MILESTONES: Record<number, string> = {
  2008: 'Pharma Validations (GSK/Pfizer)',
  2010: 'Edison Early Development',
  2011: 'Safeway Partnership Deck',
  2013: 'Walgreens Store Rollout',
  2014: 'Tyler Shultz Revolt / Normandy Crisis',
  2015: 'FDA Audits / WSJ Front Page',
  2016: 'CMS Sanctions & Voided Tests',
};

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

type DragMode = 'brush' | 'handle-left' | 'handle-right' | 'window';

interface DragState {
  mode: DragMode;
  anchorIndex: number;
  initialStartIdx: number;
  initialEndIdx: number;
  startX: number;
}

export const TimelineScrubber: React.FC<TimelineScrubberProps> = ({
  selectedDateRange,
  setSelectedDateRange,
  selectedYear,
  setSelectedYear,
  monthDensity,
  totalMonthDensity = monthDensity,
  trackMonthDensity,
  yearDensity,
  selectedTrack,
  setSelectedTrack,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const histogramRef = useRef<HTMLDivElement>(null);

  // Hover state for tooltip
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number } | null>(null);

  // Active drag state
  const [dragRange, setDragRange] = useState<[string, string] | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const dragStateRef = useRef<DragState | null>(null);

  // Selection overlay pixel bounds (left, width)
  const [selectionBounds, setSelectionBounds] = useState<{ left: number; width: number } | null>(null);

  const activeRange = dragRange || selectedDateRange;

  // Maximum density calculation
  const maxDensity = useMemo(() => {
    const values = Object.values(monthDensity);
    return Math.max(...values, 1);
  }, [monthDensity]);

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
        const monthFrac = Math.max(0, Math.min(11, Math.floor(((clientX - rect.left) / rect.width) * 12)));
        return k * 12 + monthFrac;
      }
      // Check gap between this column and next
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

  // Update selection overlay bounds
  const updateSelectionBounds = useCallback(() => {
    if (!activeRange || !histogramRef.current) {
      setSelectionBounds(null);
      return;
    }
    const [startKey, endKey] = activeRange;
    const startEl = histogramRef.current.querySelector<HTMLElement>(`[data-month="${startKey}"]`);
    const endEl = histogramRef.current.querySelector<HTMLElement>(`[data-month="${endKey}"]`);

    if (!startEl || !endEl) {
      setSelectionBounds(null);
      return;
    }

    const hostRect = histogramRef.current.getBoundingClientRect();
    const startRect = startEl.getBoundingClientRect();
    const endRect = endEl.getBoundingClientRect();

    const left = Math.max(0, startRect.left - hostRect.left);
    const right = Math.min(hostRect.width, endRect.right - hostRect.left);
    const width = Math.max(endRect.width, right - left);

    setSelectionBounds({ left, width });
  }, [activeRange]);

  useEffect(() => {
    updateSelectionBounds();
  }, [updateSelectionBounds, monthDensity]);

  useEffect(() => {
    const handleResize = () => updateSelectionBounds();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [updateSelectionBounds]);

  // Global pointer move and pointer up for drag operations
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const ds = dragStateRef.current;
      if (!ds) return;

      const currentIdx = getMonthIndexFromClientX(e.clientX);

      if (ds.mode === 'brush') {
        const minIdx = Math.min(ds.anchorIndex, currentIdx);
        const maxIdx = Math.max(ds.anchorIndex, currentIdx);
        setDragRange([indexToMonthKey(minIdx), indexToMonthKey(maxIdx)]);
      } else if (ds.mode === 'handle-left') {
        const newStart = Math.min(ds.initialEndIdx, Math.max(0, currentIdx));
        setDragRange([indexToMonthKey(newStart), indexToMonthKey(ds.initialEndIdx)]);
      } else if (ds.mode === 'handle-right') {
        const newEnd = Math.max(ds.initialStartIdx, Math.min(107, currentIdx));
        setDragRange([indexToMonthKey(ds.initialStartIdx), indexToMonthKey(newEnd)]);
      } else if (ds.mode === 'window') {
        const anchorIdx = getMonthIndexFromClientX(ds.startX);
        const delta = currentIdx - anchorIdx;
        const span = ds.initialEndIdx - ds.initialStartIdx;
        const newStart = Math.max(0, Math.min(107 - span, ds.initialStartIdx + delta));
        const newEnd = newStart + span;
        setDragRange([indexToMonthKey(newStart), indexToMonthKey(newEnd)]);
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      const ds = dragStateRef.current;
      if (!ds) return;

      const movedDist = Math.abs(e.clientX - ds.startX);

      if (ds.mode === 'brush' && movedDist < 4) {
        // Plain click on a month segment
        const clickedKey = indexToMonthKey(ds.anchorIndex);
        if (selectedDateRange && selectedDateRange[0] === clickedKey && selectedDateRange[1] === clickedKey) {
          // Deselect if already selected
          setSelectedDateRange(null);
          setSelectedYear?.(null);
        } else {
          setSelectedDateRange([clickedKey, clickedKey]);
          const yr = parseInt(clickedKey.slice(0, 4), 10);
          setSelectedYear?.(yr);
        }
      } else {
        // Range dragged
        if (dragRange) {
          setSelectedDateRange(dragRange);
          const [s, end] = dragRange;
          if (s.slice(0, 4) === end.slice(0, 4) && s.endsWith('-01') && end.endsWith('-12')) {
            setSelectedYear?.(parseInt(s.slice(0, 4), 10));
          } else {
            setSelectedYear?.(null);
          }
        }
      }

      dragStateRef.current = null;
      setIsDragging(false);
      setDragRange(null);
    };

    if (isDragging) {
      window.addEventListener('pointermove', handlePointerMove);
      window.addEventListener('pointerup', handlePointerUp);
    }

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [isDragging, dragRange, selectedDateRange, setSelectedDateRange, setSelectedYear, getMonthIndexFromClientX]);

  // Pointer down on background histogram (Brush drag-to-select)
  const handleHistogramPointerDown = (e: React.PointerEvent) => {
    // Only handle primary button
    if (e.button !== 0) return;
    const idx = getMonthIndexFromClientX(e.clientX);
    dragStateRef.current = {
      mode: 'brush',
      anchorIndex: idx,
      initialStartIdx: idx,
      initialEndIdx: idx,
      startX: e.clientX,
    };
    setIsDragging(true);
    setDragRange([indexToMonthKey(idx), indexToMonthKey(idx)]);
  };

  // Pointer down on left handle
  const handleLeftHandlePointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!activeRange) return;
    const startIdx = monthKeyToIndex(activeRange[0]);
    const endIdx = monthKeyToIndex(activeRange[1]);
    dragStateRef.current = {
      mode: 'handle-left',
      anchorIndex: startIdx,
      initialStartIdx: startIdx,
      initialEndIdx: endIdx,
      startX: e.clientX,
    };
    setIsDragging(true);
  };

  // Pointer down on right handle
  const handleRightHandlePointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!activeRange) return;
    const startIdx = monthKeyToIndex(activeRange[0]);
    const endIdx = monthKeyToIndex(activeRange[1]);
    dragStateRef.current = {
      mode: 'handle-right',
      anchorIndex: endIdx,
      initialStartIdx: startIdx,
      initialEndIdx: endIdx,
      startX: e.clientX,
    };
    setIsDragging(true);
  };

  // Pointer down on central scrubber window (slide entire margin)
  const handleWindowPointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!activeRange) return;
    const startIdx = monthKeyToIndex(activeRange[0]);
    const endIdx = monthKeyToIndex(activeRange[1]);
    dragStateRef.current = {
      mode: 'window',
      anchorIndex: startIdx,
      initialStartIdx: startIdx,
      initialEndIdx: endIdx,
      startX: e.clientX,
    };
    setIsDragging(true);
  };

  // Clicking a year label selects that entire year
  const handleYearClick = (year: number) => {
    const startKey = `${year}-01`;
    const endKey = `${year}-12`;
    if (selectedDateRange && selectedDateRange[0] === startKey && selectedDateRange[1] === endKey) {
      // Toggle off
      setSelectedDateRange(null);
      setSelectedYear?.(null);
    } else {
      setSelectedDateRange([startKey, endKey]);
      setSelectedYear?.(year);
    }
  };

  // Preset margin widths
  const applyPresetMargin = (monthsCount: number) => {
    // If range is active, adjust around its start; otherwise center on 2014-2015
    let startIdx = 72; // default around 2014
    if (selectedDateRange) {
      startIdx = monthKeyToIndex(selectedDateRange[0]);
    }
    const endIdx = Math.min(107, startIdx + monthsCount - 1);
    setSelectedDateRange([indexToMonthKey(startIdx), indexToMonthKey(endIdx)]);
    setSelectedYear?.(null);
  };

  const clearSelection = () => {
    setSelectedDateRange(null);
    setSelectedYear?.(null);
  };

  // Display label for active selection badge
  const displayRangeLabel = useMemo(() => {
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

  // Determine relevant era milestones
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
      milestone: matchedYears.map((y) => `${y}: ${ERA_MILESTONES[y]}`).join(' • '),
    };
  }, [activeRange]);

  // Check if a month is within the active range
  const isMonthSelected = (key: string): boolean => {
    if (!activeRange) return false;
    return key >= activeRange[0] && key <= activeRange[1];
  };

  const activeStartIndex = activeRange ? monthKeyToIndex(activeRange[0]) : null;
  const activeEndIndex = activeRange ? monthKeyToIndex(activeRange[1]) : null;

  return (
    <div
      ref={containerRef}
      className="glass-panel rounded-2xl p-5 mb-8 border border-white/80 shadow-sm relative select-none"
    >
      {/* Top Controls Bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between text-xs mono text-slate-500 mb-4 gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-semibold text-slate-800">CHRONOLOGICAL EVENT DENSITY</span>

          {activeRange ? (
            <div className="flex items-center gap-1.5 animate-fadeIn">
              <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-slate-900 text-white font-medium shadow-xs flex items-center gap-1.5">
                <span>Showing {displayRangeLabel}</span>
                <span className="text-slate-400 font-normal">({selectedExhibitsCount} exhibits)</span>
              </span>
              <button
                onClick={clearSelection}
                className="text-[11px] px-2 py-0.5 rounded-full bg-slate-200/80 hover:bg-slate-300 text-slate-700 transition-colors flex items-center gap-1 cursor-pointer"
                title="Reset date filter to all exhibits"
              >
                <span>Reset</span>
                <span className="text-slate-500">✕</span>
              </button>
            </div>
          ) : (
            <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-500 hidden md:inline-block">
              Click month or drag margin handles to select range
            </span>
          )}

          {/* Quick Margin Span Presets */}
          <div className="hidden lg:flex items-center gap-1 ml-2 border-l border-slate-200 pl-2 text-[10px]">
            <span className="text-slate-400">Margin:</span>
            <button
              onClick={() => applyPresetMargin(1)}
              className="px-1.5 py-0.5 rounded hover:bg-slate-200 text-slate-600 transition-colors"
              title="1 Month margin"
            >
              1M
            </button>
            <button
              onClick={() => applyPresetMargin(3)}
              className="px-1.5 py-0.5 rounded hover:bg-slate-200 text-slate-600 transition-colors"
              title="3 Months margin"
            >
              3M
            </button>
            <button
              onClick={() => applyPresetMargin(6)}
              className="px-1.5 py-0.5 rounded hover:bg-slate-200 text-slate-600 transition-colors"
              title="6 Months margin"
            >
              6M
            </button>
            <button
              onClick={() => applyPresetMargin(12)}
              className="px-1.5 py-0.5 rounded hover:bg-slate-200 text-slate-600 transition-colors"
              title="1 Year margin"
            >
              1Y
            </button>
          </div>
        </div>

        {/* Track Filter Toggles */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setSelectedTrack('all')}
            className={`px-2.5 py-1 rounded-full text-[11px] transition-all cursor-pointer ${
              selectedTrack === 'all'
                ? 'bg-slate-900 text-white font-medium shadow-xs'
                : 'glass-card text-slate-600 hover:text-slate-900'
            }`}
          >
            All Tracks
          </button>
          <button
            onClick={() => setSelectedTrack('public_representation')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] transition-all cursor-pointer ${
              selectedTrack === 'public_representation'
                ? 'bg-teal-600 text-white font-medium shadow-sm'
                : 'glass-card text-slate-600 hover:text-teal-700'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-teal-500"></span>
            Public Vision
          </button>
          <button
            onClick={() => setSelectedTrack('regulatory')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] transition-all cursor-pointer ${
              selectedTrack === 'regulatory'
                ? 'bg-amber-600 text-white font-medium shadow-sm'
                : 'glass-card text-slate-600 hover:text-amber-700'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
            Regulatory
          </button>
          <button
            onClick={() => setSelectedTrack('private_reality')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] transition-all cursor-pointer ${
              selectedTrack === 'private_reality'
                ? 'bg-rose-600 text-white font-medium shadow-sm'
                : 'glass-card text-slate-600 hover:text-rose-700'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
            Private Reality
          </button>
        </div>
      </div>

      {/* Main Scrubber Graphic & Month Pieces */}
      <div className="relative">
        <div
          ref={histogramRef}
          onPointerDown={handleHistogramPointerDown}
          className="relative h-16 flex items-end gap-1.5 sm:gap-2 px-1 cursor-crosshair touch-none"
        >
          {YEARS.map((yr, yearIdx) => {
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
                <div className="w-full flex items-end gap-[1.5px] sm:gap-[2px] h-12">
                  {Array.from({ length: 12 }, (_, monthIdx) => {
                    const monthNumber = monthIdx + 1;
                    const monthKey = `${yr}-${String(monthNumber).padStart(2, '0')}`;
                    const count = monthDensity[monthKey] || 0;
                    const totalCount = totalMonthDensity[monthKey] || 0;
                    const inRange = isMonthSelected(monthKey);
                    const isAnyRangeActive = !!activeRange;

                    // Bar Height calculation
                    let heightPercent = 10; // baseline height for 0 exhibits
                    if (count > 0) {
                      heightPercent = Math.max(22, Math.round((count / maxDensity) * 100));
                    }

                    // Peak check (e.g. 5+ exhibits or top 30% density)
                    const isPeak = count >= 5 || (count > 0 && count === maxDensity);

                    // Month Bar Color
                    let barColorClass = '';
                    if (isAnyRangeActive) {
                      if (inRange) {
                        if (isPeak) {
                          barColorClass = 'bg-rose-500 shadow-sm';
                        } else if (selectedTrack === 'public_representation') {
                          barColorClass = count > 0 ? 'bg-teal-500 shadow-sm' : 'bg-teal-300/40';
                        } else if (selectedTrack === 'regulatory') {
                          barColorClass = count > 0 ? 'bg-amber-500 shadow-sm' : 'bg-amber-300/40';
                        } else if (selectedTrack === 'private_reality') {
                          barColorClass = count > 0 ? 'bg-rose-500 shadow-sm' : 'bg-rose-300/40';
                        } else {
                          // All tracks
                          barColorClass = count > 0 ? 'bg-slate-900 shadow-sm ring-1 ring-slate-800' : 'bg-slate-400/60';
                        }
                      } else {
                        // Dimmed outside selected margin
                        barColorClass = count > 0 ? 'bg-slate-300/40 opacity-40' : 'bg-slate-200/25 opacity-30';
                      }
                    } else {
                      // No range active: graphic default silhouette
                      if (isPeak) {
                        barColorClass = 'bg-rose-500/80 hover:bg-rose-600 transition-colors';
                      } else if (selectedTrack === 'public_representation') {
                        barColorClass = count > 0 ? 'bg-teal-500/80 hover:bg-teal-600' : 'bg-slate-200/40 hover:bg-teal-300/40';
                      } else if (selectedTrack === 'regulatory') {
                        barColorClass = count > 0 ? 'bg-amber-500/80 hover:bg-amber-600' : 'bg-slate-200/40 hover:bg-amber-300/40';
                      } else if (selectedTrack === 'private_reality') {
                        barColorClass = count > 0 ? 'bg-rose-500/80 hover:bg-rose-600' : 'bg-slate-200/40 hover:bg-rose-300/40';
                      } else {
                        // All tracks
                        barColorClass = count > 0 ? 'bg-slate-400/80 hover:bg-slate-700' : 'bg-slate-200/50 hover:bg-slate-300';
                      }
                    }

                    return (
                      <div
                        key={monthKey}
                        data-month={monthKey}
                        data-month-index={yearIdx * 12 + monthIdx}
                        onMouseEnter={(e) => {
                          if (isDragging) return;
                          setHoveredMonth(monthKey);
                          const rect = e.currentTarget.getBoundingClientRect();
                          const hostRect = containerRef.current?.getBoundingClientRect();
                          if (hostRect) {
                            setTooltipPos({
                              x: rect.left - hostRect.left + rect.width / 2,
                              y: rect.top - hostRect.top - 8,
                            });
                          }
                        }}
                        onMouseLeave={() => {
                          if (isDragging) return;
                          setHoveredMonth(null);
                        }}
                        className="flex-1 flex flex-col justify-end h-full relative group cursor-pointer"
                      >
                        {/* Month Bar Piece */}
                        <div
                          style={{ height: `${heightPercent}%` }}
                          className={`w-full rounded-t-xs transition-all duration-150 ${barColorClass}`}
                        />
                      </div>
                    );
                  })}
                </div>

                {/* Year Label */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleYearClick(yr);
                  }}
                  className={`text-[11px] mono mt-2 font-medium transition-colors cursor-pointer px-1 rounded hover:bg-slate-200/60 ${
                    isYearFullySelected
                      ? 'text-slate-900 font-bold scale-105'
                      : isYearPartiallySelected
                      ? 'text-slate-800 font-semibold'
                      : 'text-slate-400 hover:text-slate-700'
                  }`}
                  title={`Select full year ${yr}`}
                >
                  {yr}
                </button>
              </div>
            );
          })}

          {/* Draggable Selection Margin Overlay & Handles */}
          {selectionBounds && activeRange && (
            <div
              style={{
                left: `${selectionBounds.left}px`,
                width: `${selectionBounds.width}px`,
              }}
              className="absolute top-0 bottom-6 pointer-events-auto z-10"
            >
              {/* Central Window Drag Scrub Zone */}
              <div
                onPointerDown={handleWindowPointerDown}
                className="w-full h-full bg-slate-900/5 border-t-2 border-b-2 border-slate-900/30 rounded-xs cursor-grab active:cursor-grabbing hover:bg-slate-900/10 transition-colors relative"
                title="Drag window to scrub margin across timeline"
              >
                {/* Subtle top indicator bar */}
                <div className="absolute top-0 left-0 right-0 h-0.5 bg-slate-900/60"></div>
              </div>

              {/* Left Margin Handle */}
              <div
                onPointerDown={handleLeftHandlePointerDown}
                style={{ left: 0 }}
                className="absolute top-0 bottom-0 w-3 -translate-x-1/2 flex items-center justify-center cursor-ew-resize group/handle z-20"
                title={`Drag to adjust start margin (${formatMonth(activeRange[0])})`}
              >
                {/* Vertical guide line */}
                <div className="absolute top-0 bottom-0 w-[2px] bg-slate-800/80 group-hover/handle:bg-slate-950 transition-colors shadow-xs"></div>
                {/* Grab Pill */}
                <div className="w-3.5 h-6 rounded-full bg-slate-900 text-white shadow-md border border-white flex items-center justify-center group-hover/handle:scale-110 active:scale-95 transition-transform">
                  <div className="flex flex-col gap-0.5 items-center">
                    <span className="w-0.5 h-0.5 rounded-full bg-white"></span>
                    <span className="w-0.5 h-0.5 rounded-full bg-white"></span>
                    <span className="w-0.5 h-0.5 rounded-full bg-white"></span>
                  </div>
                </div>
              </div>

              {/* Right Margin Handle */}
              <div
                onPointerDown={handleRightHandlePointerDown}
                style={{ left: '100%' }}
                className="absolute top-0 bottom-0 w-3 -translate-x-1/2 flex items-center justify-center cursor-ew-resize group/handle z-20"
                title={`Drag to adjust end margin (${formatMonth(activeRange[1])})`}
              >
                {/* Vertical guide line */}
                <div className="absolute top-0 bottom-0 w-[2px] bg-slate-800/80 group-hover/handle:bg-slate-950 transition-colors shadow-xs"></div>
                {/* Grab Pill */}
                <div className="w-3.5 h-6 rounded-full bg-slate-900 text-white shadow-md border border-white flex items-center justify-center group-hover/handle:scale-110 active:scale-95 transition-transform">
                  <div className="flex flex-col gap-0.5 items-center">
                    <span className="w-0.5 h-0.5 rounded-full bg-white"></span>
                    <span className="w-0.5 h-0.5 rounded-full bg-white"></span>
                    <span className="w-0.5 h-0.5 rounded-full bg-white"></span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Floating Tooltip for Hovered Month */}
        {hoveredMonth && tooltipPos && !isDragging && (
          <div
            style={{
              left: `${tooltipPos.x}px`,
              top: `${tooltipPos.y}px`,
              transform: 'translate(-50%, -100%)',
            }}
            className="absolute pointer-events-none z-30 whitespace-nowrap px-2.5 py-1.5 rounded-lg glass-panel text-[11px] mono text-slate-800 shadow-xl border border-white animate-fadeIn"
          >
            <div className="flex items-center gap-1.5 font-semibold text-slate-900">
              <Calendar className="w-3 h-3 text-slate-500" />
              <span>{formatMonth(hoveredMonth)}</span>
            </div>
            <div className="text-[10px] text-slate-600 mt-0.5">
              <span className="font-medium text-slate-900">{monthDensity[hoveredMonth] || 0}</span> exhibits recorded
              {trackMonthDensity && trackMonthDensity[hoveredMonth] && (
                <div className="flex items-center gap-2 mt-1 pt-1 border-t border-slate-200/50 text-[9px]">
                  {trackMonthDensity[hoveredMonth].public_representation > 0 && (
                    <span className="text-teal-700">Public: {trackMonthDensity[hoveredMonth].public_representation}</span>
                  )}
                  {trackMonthDensity[hoveredMonth].regulatory > 0 && (
                    <span className="text-amber-700">Reg: {trackMonthDensity[hoveredMonth].regulatory}</span>
                  )}
                  {trackMonthDensity[hoveredMonth].private_reality > 0 && (
                    <span className="text-rose-700">Private: {trackMonthDensity[hoveredMonth].private_reality}</span>
                  )}
                </div>
              )}
            </div>
            <div className="text-[9px] text-slate-400 mt-1">
              Click to select • Drag margin to filter
            </div>
          </div>
        )}
      </div>

      {/* Selected Era Milestone Caption / Overview */}
      <div className="mt-3 pt-2.5 border-t border-slate-200/50 flex flex-col sm:flex-row items-start sm:items-center justify-between text-xs text-slate-600 gap-2">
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
          {activeRange ? (
            <span>
              <strong className="text-slate-700">{selectedExhibitsCount}</strong> exhibits in selected margin
            </span>
          ) : (
            <span>1,666 exhibits cataloged</span>
          )}
        </div>
      </div>
    </div>
  );
};
