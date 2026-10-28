import React, { useMemo, useRef, useState, useLayoutEffect, useEffect, useCallback } from 'react';
import type { TimelineCard } from '../types';
import { EvidenceCard } from './EvidenceCard';
import {
  calculateTimelineLayout,
  type ParsedCardDateTime,
  type TimelineLayoutResult,
  type EraMarkerLayout,
  parseCardDateTime,
  estimateCardHeight,
  SAME_COLUMN_GAP,
} from '../utils/timelineLayout';
import { getEraForYear, type EraInfo } from '../utils/eras';
import { describeCounts, pluralize, type CountSummary } from '../utils/counts';
import { Loader2, ArrowDown } from 'lucide-react';
import { scrollToTimeline } from '../utils/scroll';

export type { ParsedCardDateTime, TimelineLayoutResult, EraMarkerLayout };
export { calculateTimelineLayout, parseCardDateTime, estimateCardHeight, SAME_COLUMN_GAP };

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

interface EvidenceDeckProps {
  cards: TimelineCard[];
  searchQuery?: string;
  /** Server-side records / cards / exhibits per track under all active filters (not just the loaded pages). */
  trackTotals?: Record<string, CountSummary> | null;
  onSelectCard: (card: TimelineCard) => void;
  selectedTrack?: 'all' | 'private_reality' | 'public_representation' | 'regulatory';
  onSelectTrack?: (track: 'all' | 'private_reality' | 'public_representation' | 'regulatory') => void;
  selectedActors?: string[];
  onToggleActor?: (actor: string) => void;
  hasNextPage?: boolean;
  isFetchingNextPage?: boolean;
  onLoadMore?: () => void;
  onActiveEraChange?: (era: EraInfo | null) => void;
}

export const EvidenceDeck: React.FC<EvidenceDeckProps> = ({
  cards,
  searchQuery = '',
  trackTotals = null,
  onSelectCard,
  selectedTrack = 'all',
  onSelectTrack,
  selectedActors = [],
  onToggleActor,
  hasNextPage = false,
  isFetchingNextPage = false,
  onLoadMore,
  onActiveEraChange,
}) => {
  const [cardHeights, setCardHeights] = useState<Record<string, number>>({});
  const deckContainerRef = useRef<HTMLDivElement>(null);
  const cardNodesRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const resizeObserverRef = useRef<ResizeObserver | null>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

  // Viewport scroll window with generous pre-buffering (2000px above, 2500px below)
  const [viewportWindow, setViewportWindow] = useState<{ top: number; bottom: number }>({
    top: -2000,
    bottom: 5000,
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;

    let rafId: number | null = null;
    const updateViewport = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        if (!deckContainerRef.current) return;
        const rect = deckContainerRef.current.getBoundingClientRect();
        const deckTop = window.scrollY + rect.top;
        const scrollY = window.scrollY;
        const viewH = window.innerHeight;
        const relativeTop = scrollY - deckTop;
        const relativeBottom = relativeTop + viewH;

        setViewportWindow({
          top: relativeTop - 2000,
          bottom: relativeBottom + 2500,
        });
      });
    };

    window.addEventListener('scroll', updateViewport, { passive: true });
    window.addEventListener('resize', updateViewport, { passive: true });
    updateViewport();

    return () => {
      window.removeEventListener('scroll', updateViewport);
      window.removeEventListener('resize', updateViewport);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, []);

  // IntersectionObserver on sentinel to preload next page ahead of scroll
  useEffect(() => {
    if (!hasNextPage || isFetchingNextPage || !onLoadMore) return;
    const sentinel = sentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          onLoadMore();
        }
      },
      {
        root: null,
        rootMargin: '2400px 0px',
        threshold: 0,
      }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, onLoadMore]);

  const measureAllCards = useCallback(() => {
    setCardHeights((prev) => {
      let changed = false;
      const next = { ...prev };
      cardNodesRef.current.forEach((node, id) => {
        const h = node.offsetHeight;
        if (h > 0 && Math.abs((prev[id] ?? 0) - h) >= 1) {
          next[id] = h;
          changed = true;
        }
      });
      return changed ? next : prev;
    });
  }, []);

  useIsomorphicLayoutEffect(() => {
    if (typeof window === 'undefined' || !('ResizeObserver' in window)) return;

    const observer = new ResizeObserver((entries) => {
      let changed = false;
      setCardHeights((prev) => {
        const next = { ...prev };
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).dataset.cardId;
          if (!id) continue;
          const h = (entry.target as HTMLElement).offsetHeight;
          if (h > 0 && Math.abs((prev[id] ?? 0) - h) >= 1) {
            next[id] = h;
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    });

    resizeObserverRef.current = observer;
    cardNodesRef.current.forEach((node) => observer.observe(node));

    return () => {
      observer.disconnect();
      resizeObserverRef.current = null;
    };
  }, []);

  useIsomorphicLayoutEffect(() => {
    measureAllCards();
  }, [cards, measureAllCards]);

  const setCardRef = useCallback((id: string, node: HTMLDivElement | null) => {
    const prevNode = cardNodesRef.current.get(id);
    if (prevNode && resizeObserverRef.current) {
      resizeObserverRef.current.unobserve(prevNode);
    }

    if (node) {
      cardNodesRef.current.set(id, node);
      if (resizeObserverRef.current) {
        resizeObserverRef.current.observe(node);
      }
    } else {
      cardNodesRef.current.delete(id);
    }
  }, []);

  const { sortedCards, positions, totalHeight, eraMarkers, parsedById } = useMemo(
    () => calculateTimelineLayout(cards, cardHeights),
    [cards, cardHeights]
  );

  const isCardBuffered = useCallback(
    (y: number, h: number) => {
      return y + h >= viewportWindow.top && y <= viewportWindow.bottom;
    },
    [viewportWindow]
  );

  // Dynamic dock top position for sticky era markers (just under sticky navbar + scrubber)
  const [stickyDockTop, setStickyDockTop] = useState(130);

  useEffect(() => {
    const updateStickyDockTop = () => {
      const navEl = document.querySelector('header');
      const navHeight = navEl ? navEl.offsetHeight : 64;
      // Scrubber capsule is fixed at navHeight + 8 (~72px) and is ~46px tall.
      // Docking just under the scrubber with 8px margin gives ~128-132px.
      setStickyDockTop(navHeight + 8 + 48 + 8);
    };

    updateStickyDockTop();
    window.addEventListener('resize', updateStickyDockTop);
    return () => {
      window.removeEventListener('resize', updateStickyDockTop);
    };
  }, []);

  const publicCards = useMemo(
    () => sortedCards.filter((c) => c.track === 'public_representation'),
    [sortedCards]
  );
  const regulatoryCards = useMemo(
    () => sortedCards.filter((c) => c.track === 'regulatory'),
    [sortedCards]
  );
  const privateCards = useMemo(
    () => sortedCards.filter((c) => c.track === 'private_reality'),
    [sortedCards]
  );

  // Column badges count records (the same unit as the navbar total, so the three always add up to it);
  // the tooltip breaks that down into cards and distinct exhibits. Until the server answers, fall back
  // to what has been loaded so far.
  const trackBadge = (track: TimelineCard['track'], loaded: TimelineCard[]) => {
    const t = trackTotals?.[track];
    const records = t?.records ?? loaded.reduce((n, c) => n + c.message_count, 0);
    return {
      records,
      label: `${records.toLocaleString()} ${pluralize(records, 'record')}`,
      shortLabel: `${records.toLocaleString()} ${records === 1 ? 'rec' : 'recs'}`,
      title: t ? describeCounts(t) : undefined,
    };
  };

  // Determine if all matching records across the chronicle under active filters is 0
  const isChronicleEmpty = useMemo(() => {
    if (trackTotals) {
      if (selectedTrack === 'all') {
        return Object.values(trackTotals).reduce((sum, t) => sum + t.records, 0) === 0;
      }
      return (trackTotals[selectedTrack]?.records ?? 0) === 0;
    }
    return !hasNextPage && !isFetchingNextPage;
  }, [trackTotals, selectedTrack, hasNextPage, isFetchingNextPage]);

  // Determine if a track genuinely has 0 records across the entire chronicle under active filters
  const isTrackEmpty = (track: TimelineCard['track'], loaded: TimelineCard[]) => {
    if (trackTotals) {
      return (trackTotals[track]?.records ?? 0) === 0;
    }
    return !hasNextPage && !isFetchingNextPage && loaded.length === 0;
  };

  // Helper to render segmented vertical timeline tracks for a column
  const renderColumnLineSegments = (
    colCards: TimelineCard[],
    track: TimelineCard['track']
  ) => {
    if (colCards.length === 0) return null;

    const groups: Record<number, TimelineCard[]> = {};
    for (const card of colCards) {
      const yr = parsedById[card.id]?.year ?? 2000;
      if (!groups[yr]) groups[yr] = [];
      groups[yr].push(card);
    }

    const trackColorClasses = {
      public_representation: 'via-teal-400/50',
      regulatory: 'via-violet-400/50',
      private_reality: 'via-rose-400/50',
    }[track];

    return Object.entries(groups).map(([yrStr, yrCards]) => {
      const sorted = [...yrCards].sort(
        (a, b) => (positions[a.id] ?? 0) - (positions[b.id] ?? 0)
      );
      const firstY = (positions[sorted[0].id] ?? 0) + 28;
      const lastY = (positions[sorted[sorted.length - 1].id] ?? 0) + 28;

      if (sorted.length === 1) {
        return (
          <div
            key={`line-seg-${track}-${yrStr}`}
            style={{
              position: 'absolute',
              top: `${firstY - 14}px`,
              height: '28px',
              left: '12px',
              zIndex: 1,
            }}
            className={`w-[1.5px] bg-gradient-to-b from-transparent ${trackColorClasses} to-transparent pointer-events-none rounded-full`}
          />
        );
      }

      return (
        <div
          key={`line-seg-${track}-${yrStr}`}
          style={{
            position: 'absolute',
            top: `${firstY - 10}px`,
            height: `${lastY - firstY + 20}px`,
            left: '12px',
            zIndex: 1,
          }}
          className={`w-[1.5px] bg-gradient-to-b from-transparent ${trackColorClasses} to-transparent pointer-events-none rounded-full`}
        />
      );
    });
  };

  return (
    <div ref={deckContainerRef} id="timeline-start">
      {/* 3-Column Track Headers (Always shown) */}
      <div className="grid grid-cols-3 gap-2 sm:gap-4 lg:gap-6 items-stretch lg:items-start mb-4 lg:mb-6">
        {/* Track 1: Public Representation */}
        <div
          onClick={() => onSelectTrack?.(selectedTrack === 'public_representation' ? 'all' : 'public_representation')}
          className={`glass-card relative overflow-hidden rounded-2xl p-2 sm:p-3 lg:px-4 lg:py-3.5 border shadow-sm transition-all cursor-pointer ${
            selectedTrack === 'public_representation'
              ? 'bg-white border-teal-300 ring-2 ring-teal-500/60 shadow-md'
              : selectedTrack !== 'all'
              ? 'opacity-55 hover:opacity-100 hover:border-teal-300/70 border-white/80 bg-white/50'
              : 'border-white/80 bg-white/70 backdrop-blur-md hover:border-teal-300/70 hover:shadow-md'
          }`}
          title={selectedTrack === 'public_representation' ? 'Click to show all paths' : 'Click to filter to Public Representation'}
        >
          <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-teal-500 via-teal-400 to-transparent" />
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-1.5 lg:gap-3 h-full">
            <div className="flex items-start lg:items-center gap-1.5 lg:gap-2.5 min-w-0 w-full lg:w-auto">
              <span className="relative flex h-2.5 w-2.5 shrink-0 mt-[3px] lg:mt-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-teal-400 opacity-30"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-teal-500 shadow-[0_0_8px_rgba(20,184,166,0.7)]"></span>
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h2 className="text-[10px] sm:text-[11px] lg:text-xs font-bold tracking-wide lg:tracking-wider leading-tight text-slate-800 uppercase mono lg:truncate break-words">
                    Public Representation
                  </h2>
                  {selectedTrack === 'public_representation' && (
                    <span className="hidden sm:inline text-[9px] mono px-1.5 py-0.2 rounded bg-teal-100 text-teal-800 font-semibold shrink-0">
                      ACTIVE
                    </span>
                  )}
                </div>
                <p className="hidden md:block text-[10px] text-slate-400 font-normal truncate">Media, press & public claims</p>
              </div>
            </div>
            <span className="shrink-0 text-[10px] lg:text-[11px] mono font-semibold px-1.5 sm:px-2 lg:px-2.5 py-0.5 rounded-full whitespace-nowrap bg-teal-50 text-teal-700 border border-teal-200/60 shadow-2xs" title={trackBadge('public_representation', publicCards).title}>
              <span className="hidden sm:inline">{trackBadge('public_representation', publicCards).label}</span>
              <span className="sm:hidden">{trackBadge('public_representation', publicCards).shortLabel}</span>
            </span>
          </div>
        </div>

        {/* Track 2: Regulatory & Audits */}
        <div
          onClick={() => onSelectTrack?.(selectedTrack === 'regulatory' ? 'all' : 'regulatory')}
          className={`glass-card relative overflow-hidden rounded-2xl p-2 sm:p-3 lg:px-4 lg:py-3.5 border shadow-sm transition-all cursor-pointer ${
            selectedTrack === 'regulatory'
              ? 'bg-white border-violet-300 ring-2 ring-violet-500/60 shadow-md'
              : selectedTrack !== 'all'
              ? 'opacity-55 hover:opacity-100 hover:border-violet-300/70 border-white/80 bg-white/50'
              : 'border-white/80 bg-white/70 backdrop-blur-md hover:border-violet-300/70 hover:shadow-md'
          }`}
          title={selectedTrack === 'regulatory' ? 'Click to show all paths' : 'Click to filter to Regulatory & Audits'}
        >
          <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-violet-500 via-violet-400 to-transparent" />
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-1.5 lg:gap-3 h-full">
            <div className="flex items-start lg:items-center gap-1.5 lg:gap-2.5 min-w-0 w-full lg:w-auto">
              <span className="relative flex h-2.5 w-2.5 shrink-0 mt-[3px] lg:mt-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-violet-400 opacity-30"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-violet-500 shadow-[0_0_8px_rgba(139,92,246,0.7)]"></span>
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h2 className="text-[10px] sm:text-[11px] lg:text-xs font-bold tracking-wide lg:tracking-wider leading-tight text-slate-800 uppercase mono lg:truncate break-words">
                    Regulatory & Audits
                  </h2>
                  {selectedTrack === 'regulatory' && (
                    <span className="hidden sm:inline text-[9px] mono px-1.5 py-0.2 rounded bg-violet-100 text-violet-800 font-semibold shrink-0">
                      ACTIVE
                    </span>
                  )}
                </div>
                <p className="hidden md:block text-[10px] text-slate-400 font-normal truncate">FDA, CMS & inspection audits</p>
              </div>
            </div>
            <span className="shrink-0 text-[10px] lg:text-[11px] mono font-semibold px-1.5 sm:px-2 lg:px-2.5 py-0.5 rounded-full whitespace-nowrap bg-violet-50 text-violet-700 border border-violet-200/60 shadow-2xs" title={trackBadge('regulatory', regulatoryCards).title}>
              <span className="hidden sm:inline">{trackBadge('regulatory', regulatoryCards).label}</span>
              <span className="sm:hidden">{trackBadge('regulatory', regulatoryCards).shortLabel}</span>
            </span>
          </div>
        </div>

        {/* Track 3: Private Reality */}
        <div
          onClick={() => onSelectTrack?.(selectedTrack === 'private_reality' ? 'all' : 'private_reality')}
          className={`glass-card relative overflow-hidden rounded-2xl p-2 sm:p-3 lg:px-4 lg:py-3.5 border shadow-sm transition-all cursor-pointer ${
            selectedTrack === 'private_reality'
              ? 'bg-white border-rose-300 ring-2 ring-rose-500/60 shadow-md'
              : selectedTrack !== 'all'
              ? 'opacity-55 hover:opacity-100 hover:border-rose-300/70 border-white/80 bg-white/50'
              : 'border-white/80 bg-white/70 backdrop-blur-md hover:border-rose-300/70 hover:shadow-md'
          }`}
          title={selectedTrack === 'private_reality' ? 'Click to show all paths' : 'Click to filter to Private Reality'}
        >
          <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-rose-500 via-rose-400 to-transparent" />
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-1.5 lg:gap-3 h-full">
            <div className="flex items-start lg:items-center gap-1.5 lg:gap-2.5 min-w-0 w-full lg:w-auto">
              <span className="relative flex h-2.5 w-2.5 shrink-0 mt-[3px] lg:mt-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-30"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.7)]"></span>
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <h2 className="text-[10px] sm:text-[11px] lg:text-xs font-bold tracking-wide lg:tracking-wider leading-tight text-slate-800 uppercase mono lg:truncate break-words">
                    Private Reality
                  </h2>
                  {selectedTrack === 'private_reality' && (
                    <span className="hidden sm:inline text-[9px] mono px-1.5 py-0.2 rounded bg-rose-100 text-rose-800 font-semibold shrink-0">
                      ACTIVE
                    </span>
                  )}
                </div>
                <p className="hidden md:block text-[10px] text-slate-400 font-normal truncate">Internal comms & lab truth</p>
              </div>
            </div>
            <span className="shrink-0 text-[10px] lg:text-[11px] mono font-semibold px-1.5 sm:px-2 lg:px-2.5 py-0.5 rounded-full whitespace-nowrap bg-rose-50 text-rose-700 border border-rose-200/60 shadow-2xs" title={trackBadge('private_reality', privateCards).title}>
              <span className="hidden sm:inline">{trackBadge('private_reality', privateCards).label}</span>
              <span className="sm:hidden">{trackBadge('private_reality', privateCards).shortLabel}</span>
            </span>
          </div>
        </div>
      </div>

      {/* Desktop 3-Column Chronologically Aligned Vertical Timeline */}
      <div
        className="hidden lg:grid lg:grid-cols-3 gap-6 items-start relative"
        style={{ minHeight: totalHeight > 0 ? `${totalHeight}px` : undefined }}
      >
        {/* Full-width Era Milestone Sections: clips and slides each era badge till the next one */}
        {eraMarkers.map((marker, idx) => {
          const nextMarker = idx < eraMarkers.length - 1 ? eraMarkers[idx + 1] : null;
          const eraHeight = nextMarker
            ? nextMarker.y - marker.y
            : Math.max(300, totalHeight - marker.y);

          return (
            <div
              key={`era-section-${marker.year}`}
              id={`era-marker-${marker.year}`}
              data-era-year={marker.year}
              style={{
                position: 'absolute',
                top: `${marker.y}px`,
                height: `${eraHeight}px`,
                left: 0,
                right: 0,
                zIndex: 20,
                pointerEvents: 'none',
              }}
              className="select-none scroll-mt-40"
            >
              {/* Horizontal Era Guide Lines that scroll with timeline canvas */}
              <div className="absolute top-[17px] left-0 right-0 flex items-center pointer-events-none px-6">
                <div className="flex-1 h-[1px] bg-gradient-to-r from-transparent via-slate-200 to-slate-300/70" />
                <div className="w-[420px] max-w-[50%] shrink-0" />
                <div className="flex-1 h-[1px] bg-gradient-to-l from-transparent via-slate-200 to-slate-300/70" />
              </div>

              {/* Sticky Era Milestone Badge: slides just under the timeline fixed scrubber */}
              <div
                style={{ position: 'sticky', top: `${stickyDockTop}px` }}
                className="flex items-center justify-center pointer-events-none px-4"
              >
                <div
                  className="relative pointer-events-auto mx-4 mt-2 flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-white/95 text-slate-800 shadow-[0_2px_12px_rgba(15,23,42,0.06),0_1px_2px_rgba(15,23,42,0.04)] border border-slate-200/90 backdrop-blur-xl transition-all duration-200 hover:shadow-[0_4px_16px_rgba(15,23,42,0.1)] hover:border-slate-300 hover:scale-[1.01]"
                  title={marker.era.summary}
                >
                  {/* Steady Glow Dot matching era color */}
                  <span className="relative flex h-2 w-2 shrink-0">
                    <span
                      className="relative inline-flex rounded-full h-2 w-2"
                      style={{
                        backgroundColor: marker.era.color || '#f59e0b',
                        boxShadow: `0 0 6px ${marker.era.color || '#f59e0b'}80`,
                      }}
                    />
                  </span>
                  <span className="text-[11px] font-bold tracking-wider mono text-slate-900 uppercase">
                    {marker.era.name}
                  </span>
                  <span className="text-slate-300 text-xs">•</span>
                  <span className="text-xs font-medium text-slate-600">
                    {marker.era.milestone}
                  </span>
                </div>
              </div>
            </div>
          );
        })}

        {/* Column 1: Public Representation */}
        <div
          className="relative w-full"
          style={{ height: totalHeight > 0 ? `${totalHeight}px` : undefined }}
        >
          {/* Segmented Vertical Timeline Tracks */}
          {renderColumnLineSegments(publicCards, 'public_representation')}

          {selectedTrack !== 'all' && selectedTrack !== 'public_representation' ? (
            <div className="glass-card rounded-2xl p-6 text-center text-xs text-slate-400 mono ml-8 mt-12 border border-dashed border-slate-200">
              <div className="font-semibold text-slate-600 mb-1">Public path filtered</div>
              <p className="text-[11px] text-slate-400 mb-3">Public representation records hidden</p>
              <button
                type="button"
                onClick={() => onSelectTrack?.('public_representation')}
                className="px-3 py-1 rounded-full bg-teal-50 text-teal-700 hover:bg-teal-100 border border-teal-200/60 font-semibold text-xs cursor-pointer transition-colors"
              >
                Switch to Public
              </button>
            </div>
          ) : isTrackEmpty('public_representation', publicCards) ? (
            <div className="glass-card rounded-2xl p-8 text-center text-xs text-slate-400 mono ml-8 mt-12">
              No public representation records in current view.
            </div>
          ) : publicCards.length === 0 ? (
            <div className="glass-card rounded-2xl p-6 text-center text-xs text-slate-400 mono ml-8 mt-12 border border-dashed border-slate-200">
              <div className="font-semibold text-slate-600 mb-1">
                {trackBadge('public_representation', publicCards).label} in chronicle
              </div>
              <p className="text-[11px] text-slate-400 mb-3">
                Records appear further down the chronological timeline
              </p>
              <button
                type="button"
                onClick={() => scrollToTimeline()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-teal-50 text-teal-700 hover:bg-teal-100 border border-teal-200/60 font-semibold text-xs cursor-pointer transition-colors"
              >
                <span>Scroll down to explore</span>
                <ArrowDown className="w-3 h-3 animate-bounce" />
              </button>
            </div>
          ) : (
            publicCards.map((card) => {
              const y = positions[card.id] ?? 0;
              const h = cardHeights[card.id] ?? estimateCardHeight(card);
              const buffered = isCardBuffered(y, h);

              return (
                <div
                  key={card.id}
                  ref={(node) => setCardRef(card.id, node)}
                  data-card-id={card.id}
                  data-timeline-y={y}
                  style={{
                    position: 'absolute',
                    top: `${y}px`,
                    left: '32px',
                    right: 0,
                  }}
                  className="transition-[top] duration-200 group/lineage"
                >
                  {/* Lineage Node on the Vertical Line */}
                  <div
                    className="absolute left-0 top-7 flex items-center pointer-events-none"
                    style={{ zIndex: 2 }}
                  >
                    <div
                      style={{ left: '-27px' }}
                      className="absolute w-3.5 h-3.5 rounded-full bg-white border border-slate-300/80 shadow-xs flex items-center justify-center transition-all duration-200 group-hover/lineage:border-teal-400 group-hover/lineage:ring-4 group-hover/lineage:ring-teal-100/70 group-hover/lineage:scale-110"
                    >
                      <div className="w-1.5 h-1.5 rounded-full bg-teal-500 transition-all duration-200 group-hover/lineage:bg-teal-600 group-hover/lineage:shadow-[0_0_6px_rgba(20,184,166,0.8)]" />
                    </div>
                    <div
                      style={{ left: '-13px', width: '14px' }}
                      className="absolute h-[1.5px] bg-gradient-to-r from-teal-400/60 to-slate-200 rounded-full transition-all duration-200 group-hover/lineage:from-teal-500 group-hover/lineage:to-teal-300"
                    />
                  </div>

                  {buffered ? (
                    <EvidenceCard
                      card={card}
                      onSelect={onSelectCard}
                      selectedActors={selectedActors}
                      onToggleActor={onToggleActor}
                      searchQuery={searchQuery}
                    />
                  ) : (
                    <div
                      style={{ minHeight: `${h}px` }}
                      className="w-full rounded-2xl border border-slate-200/50 bg-white/50 p-5 opacity-40 select-none pointer-events-none"
                    />
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Column 2: Regulatory & Audits */}
        <div
          className="relative w-full"
          style={{ height: totalHeight > 0 ? `${totalHeight}px` : undefined }}
        >
          {/* Segmented Vertical Timeline Tracks */}
          {renderColumnLineSegments(regulatoryCards, 'regulatory')}

          {selectedTrack !== 'all' && selectedTrack !== 'regulatory' ? (
            <div className="glass-card rounded-2xl p-6 text-center text-xs text-slate-400 mono ml-8 mt-12 border border-dashed border-slate-200">
              <div className="font-semibold text-slate-600 mb-1">Regulatory path filtered</div>
              <p className="text-[11px] text-slate-400 mb-3">Regulatory inspection records hidden</p>
              <button
                type="button"
                onClick={() => onSelectTrack?.('regulatory')}
                className="px-3 py-1 rounded-full bg-violet-50 text-violet-700 hover:bg-violet-100 border border-violet-200/60 font-semibold text-xs cursor-pointer transition-colors"
              >
                Switch to Regulatory
              </button>
            </div>
          ) : isTrackEmpty('regulatory', regulatoryCards) ? (
            <div className="glass-card rounded-2xl p-8 text-center text-xs text-slate-400 mono ml-8 mt-12">
              No regulatory records in current view.
            </div>
          ) : regulatoryCards.length === 0 ? (
            <div className="glass-card rounded-2xl p-6 text-center text-xs text-slate-400 mono ml-8 mt-12 border border-dashed border-slate-200">
              <div className="font-semibold text-slate-600 mb-1">
                {trackBadge('regulatory', regulatoryCards).label} in chronicle
              </div>
              <p className="text-[11px] text-slate-400 mb-3">
                Records appear further down the chronological timeline
              </p>
              <button
                type="button"
                onClick={() => scrollToTimeline()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-violet-50 text-violet-700 hover:bg-violet-100 border border-violet-200/60 font-semibold text-xs cursor-pointer transition-colors"
              >
                <span>Scroll down to explore</span>
                <ArrowDown className="w-3 h-3 animate-bounce" />
              </button>
            </div>
          ) : (
            regulatoryCards.map((card) => {
              const y = positions[card.id] ?? 0;
              const h = cardHeights[card.id] ?? estimateCardHeight(card);
              const buffered = isCardBuffered(y, h);

              return (
                <div
                  key={card.id}
                  ref={(node) => setCardRef(card.id, node)}
                  data-card-id={card.id}
                  data-timeline-y={y}
                  style={{
                    position: 'absolute',
                    top: `${y}px`,
                    left: '32px',
                    right: 0,
                  }}
                  className="transition-[top] duration-200 group/lineage"
                >
                  {/* Lineage Node on the Vertical Line */}
                  <div
                    className="absolute left-0 top-7 flex items-center pointer-events-none"
                    style={{ zIndex: 2 }}
                  >
                    <div
                      style={{ left: '-27px' }}
                      className="absolute w-3.5 h-3.5 rounded-full bg-white border border-slate-300/80 shadow-xs flex items-center justify-center transition-all duration-200 group-hover/lineage:border-violet-400 group-hover/lineage:ring-4 group-hover/lineage:ring-violet-100/70 group-hover/lineage:scale-110"
                    >
                      <div className="w-1.5 h-1.5 rounded-full bg-violet-500 transition-all duration-200 group-hover/lineage:bg-violet-600 group-hover/lineage:shadow-[0_0_6px_rgba(139,92,246,0.8)]" />
                    </div>
                    <div
                      style={{ left: '-13px', width: '14px' }}
                      className="absolute h-[1.5px] bg-gradient-to-r from-violet-400/60 to-slate-200 rounded-full transition-all duration-200 group-hover/lineage:from-violet-500 group-hover/lineage:to-violet-300"
                    />
                  </div>

                  {buffered ? (
                    <EvidenceCard
                      card={card}
                      onSelect={onSelectCard}
                      selectedActors={selectedActors}
                      onToggleActor={onToggleActor}
                      searchQuery={searchQuery}
                    />
                  ) : (
                    <div
                      style={{ minHeight: `${h}px` }}
                      className="w-full rounded-2xl border border-slate-200/50 bg-white/50 p-5 opacity-40 select-none pointer-events-none"
                    />
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Column 3: Private Reality */}
        <div
          className="relative w-full"
          style={{ height: totalHeight > 0 ? `${totalHeight}px` : undefined }}
        >
          {/* Segmented Vertical Timeline Tracks */}
          {renderColumnLineSegments(privateCards, 'private_reality')}

          {selectedTrack !== 'all' && selectedTrack !== 'private_reality' ? (
            <div className="glass-card rounded-2xl p-6 text-center text-xs text-slate-400 mono ml-8 mt-12 border border-dashed border-slate-200">
              <div className="font-semibold text-slate-600 mb-1">Private path filtered</div>
              <p className="text-[11px] text-slate-400 mb-3">Private reality internal comms hidden</p>
              <button
                type="button"
                onClick={() => onSelectTrack?.('private_reality')}
                className="px-3 py-1 rounded-full bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200/60 font-semibold text-xs cursor-pointer transition-colors"
              >
                Switch to Private
              </button>
            </div>
          ) : isTrackEmpty('private_reality', privateCards) ? (
            <div className="glass-card rounded-2xl p-8 text-center text-xs text-slate-400 mono ml-8 mt-12">
              No private reality records in current view.
            </div>
          ) : privateCards.length === 0 ? (
            <div className="glass-card rounded-2xl p-6 text-center text-xs text-slate-400 mono ml-8 mt-12 border border-dashed border-slate-200">
              <div className="font-semibold text-slate-600 mb-1">
                {trackBadge('private_reality', privateCards).label} in chronicle
              </div>
              <p className="text-[11px] text-slate-400 mb-3">
                Records appear further down the chronological timeline
              </p>
              <button
                type="button"
                onClick={() => scrollToTimeline()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200/60 font-semibold text-xs cursor-pointer transition-colors"
              >
                <span>Scroll down to explore</span>
                <ArrowDown className="w-3 h-3 animate-bounce" />
              </button>
            </div>
          ) : (
            privateCards.map((card) => {
              const y = positions[card.id] ?? 0;
              const h = cardHeights[card.id] ?? estimateCardHeight(card);
              const buffered = isCardBuffered(y, h);

              return (
                <div
                  key={card.id}
                  ref={(node) => setCardRef(card.id, node)}
                  data-card-id={card.id}
                  data-timeline-y={y}
                  style={{
                    position: 'absolute',
                    top: `${y}px`,
                    left: '32px',
                    right: 0,
                  }}
                  className="transition-[top] duration-200 group/lineage"
                >
                  {/* Lineage Node on the Vertical Line */}
                  <div
                    className="absolute left-0 top-7 flex items-center pointer-events-none"
                    style={{ zIndex: 2 }}
                  >
                    <div
                      style={{ left: '-27px' }}
                      className="absolute w-3.5 h-3.5 rounded-full bg-white border border-slate-300/80 shadow-xs flex items-center justify-center transition-all duration-200 group-hover/lineage:border-rose-400 group-hover/lineage:ring-4 group-hover/lineage:ring-rose-100/70 group-hover/lineage:scale-110"
                    >
                      <div className="w-1.5 h-1.5 rounded-full bg-rose-500 transition-all duration-200 group-hover/lineage:bg-rose-600 group-hover/lineage:shadow-[0_0_6px_rgba(244,63,94,0.8)]" />
                    </div>
                    <div
                      style={{ left: '-13px', width: '14px' }}
                      className="absolute h-[1.5px] bg-gradient-to-r from-rose-400/60 to-slate-200 rounded-full transition-all duration-200 group-hover/lineage:from-rose-500 group-hover/lineage:to-rose-300"
                    />
                  </div>

                  {buffered ? (
                    <EvidenceCard
                      card={card}
                      onSelect={onSelectCard}
                      selectedActors={selectedActors}
                      onToggleActor={onToggleActor}
                      searchQuery={searchQuery}
                    />
                  ) : (
                    <div
                      style={{ minHeight: `${h}px` }}
                      className="w-full rounded-2xl border border-slate-200/50 bg-white/50 p-5 opacity-40 select-none pointer-events-none"
                    />
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Mobile / Tablet Stacked Chronological Feed */}
      <div className="lg:hidden relative pl-7 sm:pl-8 space-y-4">
        {/* Mobile Vertical Lineage Spine */}
        <div
          className="absolute left-2.5 sm:left-3 top-0 bottom-0 w-[1.5px] bg-slate-200/90 pointer-events-none rounded-full"
          style={{ zIndex: 1 }}
        />

        {sortedCards.length === 0 ? (
          isChronicleEmpty ? (
            <div className="glass-card rounded-2xl p-8 text-center text-xs text-slate-400 mono">
              No records match the current filter.
            </div>
          ) : (
            <div className="glass-card rounded-2xl p-8 text-center text-xs text-slate-400 mono flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-slate-400" />
              <span>Loading chronological records...</span>
            </div>
          )
        ) : (
          sortedCards.map((card, idx) => {
            const parsed = parsedById[card.id];
            const prevCard = idx > 0 ? sortedCards[idx - 1] : null;
            const prevParsed = prevCard ? parsedById[prevCard.id] : null;
            const era = parsed ? getEraForYear(parsed.year) : null;
            const prevEra = prevParsed ? getEraForYear(prevParsed.year) : null;
            const isNewYear = !prevEra || (era && era.year !== prevEra.year);

            const isPublic = card.track === 'public_representation';
            const isRegulatory = card.track === 'regulatory';
            const y = positions[card.id] ?? idx * 300;
            const h = cardHeights[card.id] ?? estimateCardHeight(card);
            const buffered = isCardBuffered(y, h);

            return (
              <React.Fragment key={card.id}>
                {isNewYear && era && (
                  <div
                    id={`era-marker-mobile-${era.year}`}
                    data-era-year={era.year}
                    style={{ top: `${stickyDockTop}px` }}
                    className="py-3 -ml-7 sm:-ml-8 flex items-center justify-center gap-3 scroll-mt-36 sticky z-20 pointer-events-none"
                  >
                    <div className="flex-1 h-[1px] bg-gradient-to-r from-transparent to-slate-200" />
                    <div className="flex items-center gap-2 px-3 sm:px-3.5 py-1.5 rounded-full bg-white/95 backdrop-blur-xl text-slate-800 text-[11px] max-w-[88%] min-w-0 shadow-[0_2px_10px_rgba(15,23,42,0.06)] pointer-events-auto border border-slate-200/90">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{
                          backgroundColor: era.color || '#f59e0b',
                          boxShadow: `0 0 6px ${era.color || '#f59e0b'}80`,
                        }}
                      />
                      <span className="mono font-bold uppercase tracking-wider text-slate-900 shrink-0">{era.name}</span>
                      <span className="text-slate-300">•</span>
                      <span className="font-medium text-slate-600 truncate">
                        {era.milestone}
                      </span>
                    </div>
                    <div className="flex-1 h-[1px] bg-gradient-to-l from-transparent to-slate-200" />
                  </div>
                )}

                <div className="relative group/mlineage">
                  {/* Mobile Lineage Dot */}
                  <div className="absolute -left-[22px] sm:-left-[27px] top-[26px] flex items-center pointer-events-none">
                    <div className="w-3.5 h-3.5 rounded-full bg-white border border-slate-300/80 shadow-xs flex items-center justify-center">
                      <div
                        className={`w-1.5 h-1.5 rounded-full ${
                          isPublic
                            ? 'bg-teal-500 shadow-[0_0_4px_rgba(20,184,166,0.6)]'
                            : isRegulatory
                            ? 'bg-violet-500 shadow-[0_0_4px_rgba(139,92,246,0.6)]'
                            : 'bg-rose-500 shadow-[0_0_4px_rgba(244,63,94,0.6)]'
                        }`}
                      />
                    </div>
                    <div className="w-[10px] h-[1.5px] bg-slate-200" />
                  </div>

                  {buffered ? (
                    <EvidenceCard
                      card={card}
                      onSelect={onSelectCard}
                      selectedActors={selectedActors}
                      onToggleActor={onToggleActor}
                      searchQuery={searchQuery}
                    />
                  ) : (
                    <div
                      style={{ minHeight: `${h}px` }}
                      className="w-full rounded-2xl border border-slate-200/50 bg-white/50 p-5 opacity-40 select-none pointer-events-none"
                    />
                  )}
                </div>
              </React.Fragment>
            );
          })
        )}
      </div>

      {/* Sentinel Element for Preloading Next Page Ahead of Viewport */}
      <div ref={sentinelRef} className="h-1 w-full pointer-events-none opacity-0 my-4" />

      {/* Infinite Scroll Buffering / Loading State */}
      {isFetchingNextPage && (
        <div className="flex items-center justify-center py-10 gap-3 text-slate-500 animate-pulse">
          <Loader2 className="w-5 h-5 animate-spin text-teal-600" />
          <span className="text-xs mono tracking-wide">
            Buffering incoming chronological cards ahead of scroll...
          </span>
        </div>
      )}

      {/* End of Timeline Indicator */}
      {!hasNextPage && sortedCards.length > 0 && (
        <div className="flex items-center justify-center py-12 text-slate-400 text-center">
          <div className="h-[1px] w-8 sm:w-24 shrink-0 bg-gradient-to-r from-transparent to-slate-300/80" />
          <span className="px-3 sm:px-4 text-[10px] sm:text-[11px] mono text-slate-400 tracking-wider uppercase">
            Timeline Chronicle Complete • {sortedCards.length} {pluralize(sortedCards.length, 'card')} loaded
          </span>
          <div className="h-[1px] w-8 sm:w-24 shrink-0 bg-gradient-to-l from-transparent to-slate-300/80" />
        </div>
      )}
    </div>
  );
};
