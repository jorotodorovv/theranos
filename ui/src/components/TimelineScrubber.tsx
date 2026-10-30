import React, { useState, useRef, useEffect, useLayoutEffect, useCallback, useMemo } from 'react';
import { X, ChevronDown } from 'lucide-react';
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
/** Shared easing/duration so the collapse, expand and settle motions all feel like one gesture. */
const SMOOTH = 'duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]';
const SETTLE_MS = 520;
const SETTLE_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

const TOTAL_MONTHS = (END_YEAR - START_YEAR + 1) * 12;

/** Histogram geometry relative to the histogram's left edge, cached so pointer moves don't force layout. */
interface ColLayout {
  cols: { year: number; left: number; right: number }[];
  monthCenters: Map<string, number>;
}
/** Stack order bottom -> top; colors match the three evidence columns below. */
const TRACK_SEGMENTS = [
  { key: 'private_reality', label: 'Private', bar: 'bg-rose-500', dim: 'bg-rose-200' },
  { key: 'public_representation', label: 'Public', bar: 'bg-teal-500', dim: 'bg-teal-200' },
  { key: 'regulatory', label: 'Regulatory', bar: 'bg-violet-500', dim: 'bg-violet-200' },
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

export const TimelineScrubber: React.FC<TimelineScrubberProps> = ({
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
  const dockRef = useRef<HTMLDivElement>(null);
  const expandedContentRef = useRef<HTMLDivElement>(null);
  const wasStickyRef = useRef(false);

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

  // Expanded when in normal page flow OR when hovered/dragging while sticky
  const isExpanded = !isSticky || isHovered || isDragging;

  // Track the expanded card's natural height (content + card padding/border) so the sticky placeholder
  // reserves exactly the space the card grows back into. Observing the unclipped inner content keeps
  // this correct even while the card is mid-transition.
  useLayoutEffect(() => {
    const el = expandedContentRef.current;
    if (!el) return;
    const measure = () => {
      // Card padding is responsive (p-4 / p-6), so read it instead of hard-coding it
      const card = cardRef.current;
      const cs = card ? getComputedStyle(card) : null;
      const chrome = cs
        ? parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) + parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth)
        : 50;
      const h = el.offsetHeight + chrome;
      if (h > 80) setNaturalHeight(h);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  // When the scrubber lands back in the page flow it jumps from its fixed dock position to its slot.
  // Replay that offset as a short glide so arriving at the top feels continuous.
  useLayoutEffect(() => {
    const dock = dockRef.current;
    const wasSticky = wasStickyRef.current;
    wasStickyRef.current = isSticky;
    if (isSticky || !wasSticky || !dock || typeof dock.animate !== 'function') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const slotTop = dock.getBoundingClientRect().top;
    const delta = navOffset - slotTop;
    if (Math.abs(delta) < 1) return;
    dock.animate(
      [{ transform: `translateY(${delta}px)` }, { transform: 'translateY(0)' }],
      { duration: SETTLE_MS, easing: SETTLE_EASING }
    );
  }, [isSticky, navOffset]);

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
    const navEl = document.querySelector('header');
    let frame: number | null = null;

    const check = () => {
      frame = null;
      if (!containerRef.current) return;
      const navBottom = navEl ? navEl.getBoundingClientRect().bottom : 70;
      const rect = containerRef.current.getBoundingClientRect();

      // Hysteresis threshold:
      // When scrolling down, become sticky only when the container has scrolled past the navbar viewbox
      // When scrolling up, unstick and cleanly expand back inside the section when container top re-enters below navbar
      setIsSticky((prevSticky) => {
        if (!prevSticky) {
          return rect.bottom <= navBottom + 10;
        } else {
          return rect.top < navBottom + 20;
        }
      });
    };

    // Window and Lenis both emit per scroll tick; coalesce them into one measurement per frame
    const handleScroll = () => {
      if (frame === null) frame = requestAnimationFrame(check);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleScroll, { passive: true });
    check();

    const lenis = (window as unknown as {
      __lenis?: { on: (ev: string, cb: () => void) => void; off: (ev: string, cb: () => void) => void };
    }).__lenis;
    if (lenis) {
      lenis.on('scroll', handleScroll);
    }

    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
      if (lenis) {
        lenis.off('scroll', handleScroll);
      }
    };
  }, []);

  useEffect(() => {
    if (!isSticky || !isHovered) return;
    const handleOutside = (e: PointerEvent) => {
      if (dockRef.current && !dockRef.current.contains(e.target as Node)) {
        setIsHovered(false);
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, [isSticky, isHovered]);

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
  }, [isSticky]);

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
      if (leaveCardTimeoutRef.current) clearTimeout(leaveCardTimeoutRef.current);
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
        segments.push({ key: "private_reality", count: privateCount, pct: (privateCount / sum) * 100, bar: "bg-rose-500" });
      }
      if (publicCount > 0) {
        segments.push({ key: "public_representation", count: publicCount, pct: (publicCount / sum) * 100, bar: "bg-teal-500" });
      }
      if (regulatoryCount > 0) {
        segments.push({ key: "regulatory", count: regulatoryCount, pct: (regulatoryCount / sum) * 100, bar: "bg-violet-500" });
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
        segments.push({ key: "private_reality", count: privateCount, pct: (privateCount / trackSum) * 100, bar: "bg-rose-500" });
      }
      if (publicCount > 0) {
        segments.push({ key: "public_representation", count: publicCount, pct: (publicCount / trackSum) * 100, bar: "bg-teal-500" });
      }
      if (regulatoryCount > 0) {
        segments.push({ key: "regulatory", count: regulatoryCount, pct: (regulatoryCount / trackSum) * 100, bar: "bg-violet-500" });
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
      style={{ minHeight: isSticky ? `${naturalHeight}px` : undefined }}
      className="relative mb-5 sm:mb-8"
    >
      <div
        ref={dockRef}
        className={
          isSticky
            ? 'fixed left-0 right-0 z-30 pointer-events-none'
            : 'relative'
        }
        style={isSticky ? { top: `${navOffset}px` } : undefined}
      >
        <div
          className={isSticky ? 'max-w-[1700px] mx-auto px-3 sm:px-6 lg:px-10 pointer-events-auto' : ''}
          onMouseEnter={handleCardMouseEnter}
          onMouseLeave={handleCardMouseLeave}
        >
          {/* The Scrubber Card (compact capsule when sticky, expands on hover) */}
          <div
            ref={cardRef}
            onClick={() => {
              if (isSticky && !isExpanded) {
                setIsHovered(true);
              }
            }}
            className={`w-full transition-[padding,background-color,border-color,box-shadow] ${SMOOTH} select-none ${
              isSticky
                ? isExpanded
                  ? 'glass-panel rounded-2xl p-4 sm:p-6 border border-slate-300/90 dark:border-zinc-700/90 shadow-xl backdrop-blur-md bg-white/95 dark:bg-zinc-900/95 relative'
                  : 'glass-panel rounded-2xl px-3 sm:px-5 py-2.5 border border-white/90 dark:border-white/10 shadow-lg backdrop-blur-md bg-white/90 dark:bg-zinc-900/90 hover:bg-white dark:hover:bg-zinc-900 hover:shadow-xl cursor-pointer'
                : 'glass-panel rounded-2xl p-4 sm:p-6 border border-white/80 dark:border-white/10 shadow-sm relative'
            }`}
          >
            {/* Shrunk Semi-Revealed View: collapses to zero height instead of unmounting so the card morphs */}
            <div
              aria-hidden={isExpanded}
              className={`grid transition-[grid-template-rows,opacity,visibility] ${SMOOTH} ${
                isExpanded
                  ? 'grid-rows-[0fr] opacity-0 invisible pointer-events-none'
                  : 'grid-rows-[1fr] opacity-100 visible'
              }`}
            >
              <div className="min-h-0 overflow-hidden">
                <div className="flex items-center justify-between gap-2 sm:gap-4 min-h-[36px]">
                  {/* Left: Title & Active Range Badge */}
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-slate-900 dark:bg-zinc-100 animate-pulse" />
                      <span className="font-semibold text-slate-800 dark:text-zinc-200 text-xs mono tracking-tight hidden sm:inline">
                        EVENT DENSITY
                      </span>
                    </div>

                    {activeRange ? (
                      <div className="flex items-center gap-1.5 ml-1">
                        <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-slate-900 dark:bg-zinc-800 text-white font-medium shadow-xs flex items-center gap-1.5 tabular-nums whitespace-nowrap">
                          <span>{displayLabel}</span>
                          <span className="text-slate-400 font-normal">
                            ({selectedExhibitsCount.toLocaleString()}<span className="hidden sm:inline">{' '}
                            {selectedExhibitsCount === 1 ? 'record' : 'records'}</span>)
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            clearSelection();
                          }}
                          className="text-[11px] px-1.5 py-0.5 rounded-full bg-slate-200/80 dark:bg-zinc-800 hover:bg-slate-300 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300 transition-colors flex items-center gap-0.5 cursor-pointer shrink-0"
                          title="Reset date filter"
                        >
                          <X className="w-3 h-3 text-slate-500 dark:text-zinc-400" />
                        </button>
                      </div>
                    ) : (
                      <span className="text-[11px] mono text-slate-400 dark:text-zinc-500 hidden sm:inline">
                        ({(totalRecords ?? 0).toLocaleString()} records)
                      </span>
                    )}
                  </div>

                  {/* Center: Mini Density Sparkline (2000-2005 bar + 132 month bars) */}
                  <div className="flex-1 flex items-end gap-[1px] h-7 max-w-2xl px-0 sm:px-2 opacity-85">
                    {/* Pre-2006 (2000-2005) mini bar */}
                    <div
                      key="mini-pre2006"
                      onClick={(e) => {
                        e.stopPropagation();
                        handlePre2006Click();
                      }}
                      className="flex-1 flex items-end gap-[1px] h-full cursor-pointer"
                    >
                      {/* Mobile mini: 1 bar */}
                      <div
                        style={{
                          height: `${
                            pre2006Stats.total > 0
                              ? Math.max((pre2006Stats.total / maxYearDensity) * 100, 6)
                              : 0
                          }%`,
                          minHeight: "2px",
                        }}
                        className={`sm:hidden flex-1 rounded-[1px] overflow-hidden flex flex-col-reverse ${
                          pre2006Stats.total > 0
                            ? ""
                            : Boolean(activeRange) && !isPre2006Active
                            ? "bg-slate-200/30 dark:bg-zinc-800/40"
                            : "bg-slate-300/60 dark:bg-zinc-700/60"
                        } ${Boolean(activeRange) && !isPre2006Active ? "opacity-30" : ""}`}
                        title={`2000-2005: ${pre2006Stats.total} records`}
                      >
                        {pre2006Stats.segments.map((seg) => (
                          <div key={`mini-pre-${seg.key}`} style={{ height: `${seg.pct}%` }} className={seg.bar} />
                        ))}
                      </div>

                      {/* Desktop mini: 6 year bars */}
                      <div className="hidden sm:flex flex-1 items-end gap-[1px] h-full">
                        {PRE_YEARS.map((yr) => {
                          const yrCount = getPreYearCount(yr);
                          const yrHeightPercent =
                            yrCount > 0 ? Math.max((yrCount / maxDensity) * 100, 6) : 0;
                          const yrSegments = getYearSegments(yr);
                          const yrDimmed = Boolean(activeRange) && !isPre2006Active;
                          return (
                            <div
                              key={`mini-bar-${yr}`}
                              style={{ height: `${yrHeightPercent}%`, minHeight: '2px' }}
                              className={`flex-1 rounded-[1px] overflow-hidden flex flex-col-reverse ${
                                yrCount > 0
                                  ? ""
                                  : yrDimmed
                                  ? "bg-slate-200/30 dark:bg-zinc-800/40"
                                  : "bg-slate-300/60 dark:bg-zinc-700/60"
                              } ${yrDimmed ? "opacity-30" : ""}`}
                              title={`${yr}: ${yrCount} records`}
                            >
                              {yrSegments.map((seg) => (
                                <div
                                  key={`mini-yseg-${seg.key}`}
                                  style={{ height: `${seg.pct}%` }}
                                  className={seg.bar}
                                />
                              ))}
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
                      const yearHeightPercent = (yearCount / maxYearDensity) * 100;
                      const yearSegments = getYearSegments(yr);
                      const yearDimmed = Boolean(activeRange) && !isYearSelected;

                      return (
                        <div key={`mini-${yr}`} className="flex-1 flex items-end gap-[1px] h-full">
                          {/* Mobile mini: 1 year bar */}
                          <div
                            key={`mini-year-${yr}`}
                            style={{ height: `${yearHeightPercent}%`, minHeight: '2px' }}
                            className={`sm:hidden flex-1 rounded-[1px] overflow-hidden flex flex-col-reverse ${
                              yearCount > 0 ? '' : yearDimmed ? 'bg-slate-200/30 dark:bg-zinc-800/40' : 'bg-slate-300/60 dark:bg-zinc-700/60'
                            } ${yearDimmed ? 'opacity-30' : ''}`}
                          >
                            {yearSegments.map((seg) => (
                              <div key={`mini-yseg-${seg.key}`} style={{ height: `${seg.pct}%` }} className={seg.bar} />
                            ))}
                          </div>

                          {/* Desktop mini: 12 month bars */}
                          <div className="hidden sm:flex flex-1 items-end gap-[1px] h-full">
                            {Array.from({ length: 12 }, (_, monthIdx) => {
                              const monthNumber = monthIdx + 1;
                              const monthKey = `${yr}-${String(monthNumber).padStart(2, '0')}`;
                              const count = monthDensity[monthKey] || 0;
                              const inSelection = isMonthSelected(monthKey);
                              const heightPercent = (count / maxDensity) * 100;

                              const segments = getSegments(monthKey);
                              const dimmed = Boolean(activeRange) && !inSelection;

                              return (
                                <div
                                  key={`mini-bar-${monthKey}`}
                                  style={{ height: `${heightPercent}%`, minHeight: '2px' }}
                                  className={`flex-1 rounded-[1px] overflow-hidden flex flex-col-reverse ${
                                    count > 0 ? '' : dimmed ? 'bg-slate-200/30 dark:bg-zinc-800/40' : 'bg-slate-300/60 dark:bg-zinc-700/60'
                                  } ${dimmed ? 'opacity-30' : ''}`}
                                >
                                  {segments.map((seg) => (
                                    <div key={seg.key} style={{ height: `${seg.pct}%` }} className={seg.bar} />
                                  ))}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Right: Expand Prompt */}
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[10px] mono text-slate-600 dark:text-zinc-300 bg-slate-100/90 dark:bg-zinc-800 hover:bg-slate-200/90 dark:hover:bg-zinc-700 px-2.5 py-1 rounded-full flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs">
                      <span className="hidden sm:inline">Hover to filter</span>
                      <span className="sm:hidden">Filter</span>
                      <ChevronDown className="w-3 h-3 text-slate-400" />
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Full Interactive Graph View */}
            <div
              aria-hidden={!isExpanded}
              className={`grid transition-[grid-template-rows,opacity,visibility] ${SMOOTH} ${
                isExpanded
                  ? 'grid-rows-[1fr] opacity-100 visible'
                  : 'grid-rows-[0fr] opacity-0 invisible pointer-events-none'
              }`}
            >
              <div className="min-h-0 overflow-hidden">
                <div ref={expandedContentRef}>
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
                            <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-slate-900 dark:bg-zinc-800 text-white font-medium shadow-sm flex items-center gap-1.5 tabular-nums transition-all duration-150">
                              <span>Showing {displayLabel}</span>
                              <span className="text-slate-400 font-normal">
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
                              className="text-[11px] px-2 py-0.5 rounded-full bg-slate-200/80 dark:bg-zinc-800 hover:bg-slate-300 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300 transition-colors flex items-center gap-1 cursor-pointer shrink-0"
                              title="Reset date filter"
                            >
                              <span>Reset</span>
                              <X className="w-3 h-3 text-slate-500 dark:text-zinc-400" />
                            </button>
                          </>
                        )}
                      </div>

                      {!activeRange && (
                        <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400 transition-opacity duration-200">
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
                                ? 'bg-slate-900 dark:bg-zinc-800 text-white shadow-xs font-semibold ring-1 ring-slate-800 dark:ring-zinc-700'
                                : isAnyTrackFiltered
                                ? 'text-slate-400 opacity-60 hover:opacity-100 hover:bg-slate-100 dark:hover:bg-zinc-800'
                                : 'text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-800'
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
                          className="text-[9px] font-semibold text-rose-600 hover:text-rose-700 underline ml-1 cursor-pointer"
                        >
                          Show all
                        </button>
                      )}
                    </div>

                    {isSticky && (
                      <>
                        <span className="text-[10px] text-slate-400 dark:text-zinc-500 mono hidden sm:inline-block">
                          Move mouse out to collapse
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setIsHovered(false);
                          }}
                          className="sm:hidden text-[11px] px-2.5 py-1 rounded-full bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 flex items-center gap-1 cursor-pointer"
                        >
                          <ChevronDown className="w-3 h-3 rotate-180" />
                          <span>Collapse</span>
                        </button>
                      </>
                    )}
                  </div>

                  {/* Main Scrubber Graphic & Month Pieces */}
                  <div className="relative pt-6">
                    {/* Single persistent gliding hover bubble (driven imperatively via refs) */}
                    <div
                      ref={bubbleRef}
                      style={{ opacity: 0, pointerEvents: 'none' }}
                      className="absolute -top-3 left-0 z-30 whitespace-nowrap px-2.5 py-0.5 rounded-full bg-slate-900 dark:bg-zinc-800 text-white text-[10px] mono font-medium shadow-md border border-transparent dark:border-zinc-700 flex items-center gap-1.5 transition-[opacity,transform] duration-150 ease-out will-change-transform"
                    >
                      <span ref={bubbleLabelRef} />
                      <span className="text-slate-400">•</span>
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
                                      : "opacity-100 group-hover/bar:brightness-90"
                                  } ${
                                    isPre2006Active
                                      ? "shadow-md ring-2 ring-slate-400/40"
                                      : ""
                                  }`
                                : activeRange && !isPre2006Active
                                ? "bg-slate-200/30 dark:bg-zinc-800/40 opacity-20"
                                : "bg-slate-300/60 dark:bg-zinc-700/60 group-hover/bar:bg-slate-400"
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
                                            : "opacity-100 group-hover/bar:brightness-90"
                                        } ${
                                          isPre2006Active
                                            ? "shadow-md ring-2 ring-slate-400/40"
                                            : ""
                                        }`
                                      : yrDimmed
                                      ? "bg-slate-200/30 dark:bg-zinc-800/40 opacity-20"
                                      : "bg-slate-300/60 dark:bg-zinc-700/60 group-hover/bar:bg-slate-400"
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
                                    ? `${yearDimmed ? 'opacity-30' : 'opacity-100 group-hover/bar:brightness-90'} ${
                                        isYearSelected ? 'shadow-md ring-2 ring-slate-400/40' : ''
                                      }`
                                    : yearDimmed
                                    ? 'bg-slate-200/30 dark:bg-zinc-800/40 opacity-20'
                                    : 'bg-slate-300/60 dark:bg-zinc-700/60 group-hover/bar:bg-slate-400'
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
                                          ? `${dimmed ? 'opacity-30' : 'opacity-100 group-hover/bar:brightness-90'} ${
                                              inSelection ? 'shadow-md ring-2 ring-slate-400/40' : ''
                                            }`
                                          : dimmed
                                          ? 'bg-slate-200/30 dark:bg-zinc-800/40 opacity-20'
                                          : 'bg-slate-300/60 dark:bg-zinc-700/60 group-hover/bar:bg-slate-400'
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
                              ? "bg-slate-900 dark:bg-zinc-800 text-white shadow-sm ring-1 ring-slate-800 dark:ring-zinc-700"
                              : "text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-800"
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
                                  ? 'bg-slate-900 dark:bg-zinc-800 text-white shadow-sm ring-1 ring-slate-800 dark:ring-zinc-700'
                                  : isYearPartiallySelected
                                  ? 'bg-slate-200 dark:bg-zinc-800 text-slate-900 dark:text-white font-bold'
                                  : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-800'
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
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
