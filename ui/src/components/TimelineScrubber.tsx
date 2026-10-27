import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { X, ChevronDown } from 'lucide-react';
import { ERA_MILESTONES, type EraInfo } from '../utils/eras';
import { scrollToTop, scrollToElement } from '../utils/scroll';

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
  activeEra?: EraInfo | null;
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
  activeEra,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const histogramRef = useRef<HTMLDivElement>(null);

  // Sticky viewport state & smooth hover expansion
  const [isSticky, setIsSticky] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [naturalHeight, setNaturalHeight] = useState<number>(200);
  const [navOffset, setNavOffset] = useState<number>(72);
  const leaveCardTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  // Expanded when in normal page flow OR when hovered/dragging while sticky
  const isExpanded = !isSticky || isHovered || isDragging;

  // Measure natural card height when in normal page flow so sticky transition has zero layout jump
  useEffect(() => {
    if (!isSticky && cardRef.current) {
      const h = cardRef.current.offsetHeight;
      if (h > 80) {
        setNaturalHeight(h);
      }
    }
  }, [isSticky]);

  // Measure sticky navbar bottom offset dynamically
  useEffect(() => {
    const updateNav = () => {
      const navEl = document.querySelector('header');
      if (navEl) {
        setNavOffset(navEl.offsetHeight + 8);
      }
    };
    updateNav();
    window.addEventListener('resize', updateNav);
    return () => window.removeEventListener('resize', updateNav);
  }, []);

  // Check whether scrubber is passed by viewbox (scroll position past sticky navbar)
  useEffect(() => {
    const handleScroll = () => {
      if (!containerRef.current) return;
      const navEl = document.querySelector('header');
      const navBottom = navEl ? navEl.getBoundingClientRect().bottom : 70;
      const rect = containerRef.current.getBoundingClientRect();

      // Hysteresis threshold:
      // When scrolling down, become sticky only when the container has scrolled past the navbar
      // When scrolling up, unstick when container re-enters viewport with generous buffer
      setIsSticky((prevSticky) => {
        if (!prevSticky) {
          return rect.bottom <= navBottom + 10;
        } else {
          return rect.bottom <= navBottom + 90;
        }
      });
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleScroll, { passive: true });
    handleScroll();

    const lenis = (window as unknown as {
      __lenis?: { on: (ev: string, cb: () => void) => void; off: (ev: string, cb: () => void) => void };
    }).__lenis;
    if (lenis) {
      lenis.on('scroll', handleScroll);
    }

    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
      if (lenis) {
        lenis.off('scroll', handleScroll);
      }
    };
  }, []);

  const handleCardMouseEnter = () => {
    if (leaveCardTimeoutRef.current) {
      clearTimeout(leaveCardTimeoutRef.current);
      leaveCardTimeoutRef.current = null;
    }
    setIsHovered(true);
  };

  const handleCardMouseLeave = () => {
    if (isDragging) return;
    leaveCardTimeoutRef.current = setTimeout(() => {
      setIsHovered(false);
      leaveCardTimeoutRef.current = null;
    }, 240);
  };

  // Convert clientX to month index 0..107 based strictly on histogram columns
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

  // Pointer event handlers for drag-to-select range on month bars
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
    scrollToTop();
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

  return (
    <div
      ref={containerRef}
      style={{ minHeight: isSticky ? `${naturalHeight}px` : undefined }}
      className="relative mb-8"
    >
      <div
        className={
          isSticky
            ? 'fixed left-0 right-0 z-30 pointer-events-none transition-all duration-200'
            : 'relative'
        }
        style={isSticky ? { top: `${navOffset}px` } : undefined}
      >
        <div
          className={isSticky ? 'max-w-[1700px] mx-auto px-6 lg:px-10 pointer-events-auto' : ''}
          onMouseEnter={handleCardMouseEnter}
          onMouseLeave={handleCardMouseLeave}
        >
          <div className="flex flex-col items-center">
            {/* The Scrubber Card (compact capsule when sticky, expands on hover) */}
            <div
              ref={cardRef}
              onClick={() => {
                if (isSticky && !isExpanded) {
                  setIsHovered(true);
                }
              }}
              className={`w-full transition-all duration-200 select-none ${
                isSticky
                  ? isExpanded
                    ? 'glass-panel rounded-2xl p-6 border border-slate-300/90 shadow-2xl backdrop-blur-2xl bg-white/95 relative animate-in fade-in zoom-in-95'
                    : 'glass-panel rounded-2xl px-5 py-2.5 border border-white/90 shadow-lg backdrop-blur-xl bg-white/90 hover:bg-white hover:shadow-xl cursor-pointer'
                  : 'glass-panel rounded-2xl p-6 border border-white/80 shadow-sm relative'
              }`}
            >
              {!isExpanded ? (
                /* Shrunk Semi-Revealed View */
                <div className="flex items-center justify-between gap-4 min-h-[36px]">
                  {/* Left: Title & Active Range Badge */}
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-slate-900 animate-pulse" />
                      <span className="font-semibold text-slate-800 text-xs mono tracking-tight">
                        EVENT DENSITY
                      </span>
                    </div>

                    {activeRange ? (
                      <div className="flex items-center gap-1.5 ml-1">
                        <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-slate-900 text-white font-medium shadow-xs flex items-center gap-1.5 tabular-nums">
                          <span>{displayLabel}</span>
                          <span className="text-slate-400 font-normal">
                            ({selectedExhibitsCount.toLocaleString()}{' '}
                            {selectedExhibitsCount === 1 ? 'record' : 'records'})
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            clearSelection();
                          }}
                          className="text-[11px] px-1.5 py-0.5 rounded-full bg-slate-200/80 hover:bg-slate-300 text-slate-700 transition-colors flex items-center gap-0.5 cursor-pointer shrink-0"
                          title="Reset date filter"
                        >
                          <X className="w-3 h-3 text-slate-500" />
                        </button>
                      </div>
                    ) : (
                      <span className="text-[11px] mono text-slate-400 hidden sm:inline">
                        ({totalRecords?.toLocaleString() || '1,552'} records)
                      </span>
                    )}
                  </div>

                  {/* Center: Mini Density Sparkline (108 months) */}
                  <div className="flex-1 flex items-end gap-[1px] h-7 max-w-2xl px-2 opacity-85">
                    {YEARS.map((yr) => (
                      <div key={`mini-${yr}`} className="flex-1 flex items-end gap-[1px] h-full">
                        {Array.from({ length: 12 }, (_, monthIdx) => {
                          const monthNumber = monthIdx + 1;
                          const monthKey = `${yr}-${String(monthNumber).padStart(2, '0')}`;
                          const count = monthDensity[monthKey] || 0;
                          const inSelection = isMonthSelected(monthKey);
                          const heightPercent =
                            count > 0 ? Math.max(22, Math.round((count / maxDensity) * 100)) : 10;
                          const isPeak = count >= 5 || (count > 0 && count === maxDensity);

                          let barColor = '';
                          if (activeRange) {
                            if (inSelection) {
                              barColor = isPeak ? 'bg-rose-500' : count > 0 ? 'bg-slate-800' : 'bg-slate-400';
                            } else {
                              barColor = count > 0 ? 'bg-slate-300/40' : 'bg-slate-200/30';
                            }
                          } else {
                            barColor = isPeak ? 'bg-rose-500/85' : count > 0 ? 'bg-slate-700/70' : 'bg-slate-300/60';
                          }

                          return (
                            <div
                              key={`mini-bar-${monthKey}`}
                              style={{ height: `${heightPercent}%` }}
                              className={`flex-1 rounded-[1px] ${barColor}`}
                            />
                          );
                        })}
                      </div>
                    ))}
                  </div>

                  {/* Right: Expand Prompt */}
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] mono text-slate-600 bg-slate-100/90 hover:bg-slate-200/90 px-2.5 py-1 rounded-full flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs">
                      <span>Hover to filter</span>
                      <ChevronDown className="w-3 h-3 text-slate-400" />
                    </span>
                  </div>
                </div>
              ) : (
                /* Full Interactive Graph View */
                <>
                  {/* Top Controls Bar */}
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between text-xs mono text-slate-500 mb-5 gap-3 min-h-[32px]">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-slate-800 text-sm tracking-tight shrink-0">
                        CHRONOLOGICAL EVENT DENSITY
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
                              type="button"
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

                    {isSticky && (
                      <span className="text-[10px] text-slate-400 mono hidden sm:inline-block">
                        Move mouse out to collapse
                      </span>
                    )}
                  </div>

                  {/* Main Scrubber Graphic & Month Pieces */}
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

                    {/* 1. Month Histogram (Dedicated drag & click surface) */}
                    <div
                      ref={histogramRef}
                      onPointerDown={handlePointerDown}
                      onPointerMove={handleHistogramPointerMove}
                      onPointerLeave={handleHistogramPointerLeave}
                      className="relative h-24 flex items-end gap-3 sm:gap-4 md:gap-5 px-1 cursor-crosshair touch-none select-none"
                    >
                      {YEARS.map((yr) => (
                        <div
                          key={`bars-col-${yr}`}
                          data-year-col={yr}
                          className="flex-1 flex items-end gap-[1.5px] sm:gap-[2.5px] h-full"
                        >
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
                      ))}
                    </div>

                    {/* 2. Year Selection Buttons (Independent Row - Never conflicts with month drag) */}
                    <div className="flex items-center gap-3 sm:gap-4 md:gap-5 px-1 mt-3">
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
                                handleYearClick(yr);
                              }}
                              className={`text-xs mono font-semibold transition-all cursor-pointer px-2.5 py-1 rounded-md flex items-center justify-center gap-1.5 w-full hover:scale-105 active:scale-95 ${
                                isYearFullySelected
                                  ? 'bg-slate-900 text-white shadow-sm ring-1 ring-slate-800'
                                  : isYearPartiallySelected
                                  ? 'bg-slate-200 text-slate-900 font-bold'
                                  : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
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
                </>
              )}
            </div>

            {/* Sliding Era Badge just under the fixed timeline component */}
            <div
              className={`transition-all duration-300 ease-out transform pointer-events-auto ${
                isSticky && activeEra
                  ? 'opacity-100 translate-y-0 mt-2.5'
                  : 'opacity-0 -translate-y-3 mt-0 pointer-events-none h-0 overflow-hidden'
              }`}
            >
              {activeEra && (
                <button
                  type="button"
                  onClick={() =>
                    scrollToElement(`[data-era-year="${activeEra.year}"]`, -130)
                  }
                  title={`Jump to ${activeEra.name} (${activeEra.milestone}) in exhibits`}
                  className="group flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-slate-900/95 hover:bg-slate-950 text-white shadow-lg border border-slate-700/80 backdrop-blur-md transition-all duration-200 hover:scale-[1.02] cursor-pointer"
                >
                  {/* Glowing Era Dot matching era color */}
                  <span className="relative flex h-2 w-2 shrink-0">
                    <span
                      className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-70"
                      style={{ backgroundColor: activeEra.color }}
                    />
                    <span
                      className="relative inline-flex rounded-full h-2 w-2"
                      style={{
                        backgroundColor: activeEra.color,
                        boxShadow: `0 0 8px ${activeEra.color}`,
                      }}
                    />
                  </span>

                  <span className="text-[10px] mono font-bold tracking-wider text-slate-400 uppercase">
                    TIMELINE ERA:
                  </span>
                  <span className="text-xs font-bold text-slate-100 mono">
                    {activeEra.name}
                  </span>
                  <span className="text-slate-600 text-xs">•</span>
                  <span
                    className="text-xs font-semibold"
                    style={{ color: activeEra.color || '#fbbf24' }}
                  >
                    {activeEra.milestone}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
