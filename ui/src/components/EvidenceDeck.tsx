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
import { Loader2 } from 'lucide-react';

export type { ParsedCardDateTime, TimelineLayoutResult, EraMarkerLayout };
export { calculateTimelineLayout, parseCardDateTime, estimateCardHeight, SAME_COLUMN_GAP };

interface EvidenceDeckProps {
  cards: TimelineCard[];
  onSelectCard: (card: TimelineCard) => void;
  selectedTrack?: 'all' | 'private_reality' | 'public_representation' | 'regulatory';
  selectedActors?: string[];
  onToggleActor?: (actor: string) => void;
  hasNextPage?: boolean;
  isFetchingNextPage?: boolean;
  onLoadMore?: () => void;
}

export const EvidenceDeck: React.FC<EvidenceDeckProps> = ({
  cards,
  onSelectCard,
  selectedActors = [],
  onToggleActor,
  hasNextPage = false,
  isFetchingNextPage = false,
  onLoadMore,
}) => {
  const [cardHeights, setCardHeights] = useState<Record<string, number>>({});
  const [scrolledYear, setScrolledYear] = useState<number | null>(null);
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

  useLayoutEffect(() => {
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

  useLayoutEffect(() => {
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

  // Track which Era marker is currently active in viewport during scroll
  useEffect(() => {
    if (eraMarkers.length <= 1) {
      setScrolledYear(null);
      return;
    }

    const handleScroll = () => {
      if (!deckContainerRef.current) return;
      const rect = deckContainerRef.current.getBoundingClientRect();
      const relativeScrollY = -rect.top + 180;
      if (relativeScrollY <= 60) {
        setScrolledYear(null);
        return;
      }
      let activeYr = eraMarkers[0].year;
      for (const m of eraMarkers) {
        if (relativeScrollY >= m.y) {
          activeYr = m.year;
        } else {
          break;
        }
      }
      setScrolledYear(activeYr);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [eraMarkers]);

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

  // Determine current active era from the visible/sorted exhibits or scroll position
  const currentEra: EraInfo | null = useMemo(() => {
    if (sortedCards.length === 0) return null;
    if (scrolledYear !== null) {
      return getEraForYear(scrolledYear);
    }
    const firstParsed = parsedById[sortedCards[0].id];
    if (!firstParsed) return null;
    return getEraForYear(firstParsed.year);
  }, [sortedCards, parsedById, scrolledYear]);

  const eraSpanLabel = useMemo(() => {
    if (eraMarkers.length <= 1 || scrolledYear !== null) return null;
    const firstYr = eraMarkers[0].year;
    const lastYr = eraMarkers[eraMarkers.length - 1].year;
    return firstYr !== lastYr ? `${firstYr}–${lastYr}` : null;
  }, [eraMarkers, scrolledYear]);

  // Helper to render segmented vertical timeline tracks for a column
  const renderColumnLineSegments = (
    colCards: TimelineCard[],
    track: TimelineCard['track']
  ) => {
    if (colCards.length === 0) return null;

    const groups: Record<number, TimelineCard[]> = {};
    for (const card of colCards) {
      const yr = parsedById[card.id]?.year ?? 2008;
      if (!groups[yr]) groups[yr] = [];
      groups[yr].push(card);
    }

    const trackColorClasses = {
      public_representation: 'via-teal-400/50',
      regulatory: 'via-amber-400/50',
      private_reality: 'via-rose-400/50',
    }[track];

    return Object.entries(groups).map(([yrStr, yrCards]) => {
      const sorted = [...yrCards].sort(
        (a, b) => (positions[a.id] ?? 0) - (positions[b.id] ?? 0)
      );
      const firstY = (positions[sorted[0].id] ?? 0) + 24;
      const lastY = (positions[sorted[sorted.length - 1].id] ?? 0) + 24;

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
    <div ref={deckContainerRef}>
      {/* Dynamic Active Era Pinpoint Bar with Visible Obvious Dot */}
      {currentEra && (
        <div className="mb-5 px-4 py-2.5 rounded-xl bg-white/90 border border-slate-200/80 shadow-sm flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {/* Steady Glow Dot */}
            <span className="relative flex h-2.5 w-2.5 shrink-0">
              <span
                className="relative inline-flex rounded-full h-2.5 w-2.5"
                style={{
                  backgroundColor: currentEra.color || '#f59e0b',
                  boxShadow: `0 0 8px ${currentEra.color || '#f59e0b'}`,
                }}
              />
            </span>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold mono text-slate-800 tracking-wide">
                TIMELINE ERA:
              </span>
              <span className="text-xs font-bold text-slate-900">
                {eraSpanLabel ? `${eraSpanLabel} (${currentEra.name} Start)` : currentEra.name}
              </span>
              <span className="text-slate-300 text-xs hidden sm:inline">•</span>
              <span className="text-xs font-semibold text-amber-700 truncate">
                {currentEra.milestone}
              </span>
            </div>
          </div>
          <span className="text-[11px] mono text-slate-500 shrink-0">
            {sortedCards.length} {sortedCards.length === 1 ? 'exhibit' : 'exhibits'} chronologically aligned
          </span>
        </div>
      )}

      {/* 3-Column Track Headers (Always shown) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start mb-4">
        <div className="flex items-center justify-between pb-2.5 border-b border-slate-300/70">
          <div className="flex items-center gap-2">
            <span className="w-3.5 h-3.5 rounded-full bg-teal-500 shadow-[0_0_8px_rgba(13,148,136,0.6)] ring-2 ring-teal-200"></span>
            <h2 className="text-sm font-semibold tracking-wide text-slate-800 uppercase">
              Public Representation
            </h2>
          </div>
          <span className="text-xs mono text-slate-400 font-medium">
            {publicCards.length} {publicCards.length === 1 ? 'exhibit' : 'exhibits'}
          </span>
        </div>

        <div className="flex items-center justify-between pb-2.5 border-b border-slate-300/70">
          <div className="flex items-center gap-2">
            <span className="w-3.5 h-3.5 rounded-full bg-amber-500 shadow-[0_0_8px_rgba(217,119,6,0.6)] ring-2 ring-amber-200"></span>
            <h2 className="text-sm font-semibold tracking-wide text-slate-800 uppercase">
              Regulatory & Audits
            </h2>
          </div>
          <span className="text-xs mono text-slate-400 font-medium">
            {regulatoryCards.length} {regulatoryCards.length === 1 ? 'exhibit' : 'exhibits'}
          </span>
        </div>

        <div className="flex items-center justify-between pb-2.5 border-b border-slate-300/70">
          <div className="flex items-center gap-2">
            <span className="w-3.5 h-3.5 rounded-full bg-rose-500 shadow-[0_0_8px_rgba(225,29,72,0.6)] ring-2 ring-rose-200"></span>
            <h2 className="text-sm font-semibold tracking-wide text-slate-800 uppercase">
              Private Reality
            </h2>
          </div>
          <span className="text-xs mono text-slate-400 font-medium">
            {privateCards.length} {privateCards.length === 1 ? 'exhibit' : 'exhibits'}
          </span>
        </div>
      </div>

      {/* Desktop 3-Column Chronologically Aligned Vertical Timeline */}
      <div
        className="hidden lg:grid lg:grid-cols-3 gap-6 items-start relative"
        style={{ minHeight: totalHeight > 0 ? `${totalHeight}px` : undefined }}
      >
        {/* Full-width Era Milestone Dividers Spanning Across Columns */}
        {eraMarkers.map((marker) => (
          <div
            key={`era-divider-${marker.year}`}
            style={{
              position: 'absolute',
              top: `${marker.y}px`,
              left: 0,
              right: 0,
              zIndex: 20,
            }}
            className="flex items-center justify-center pointer-events-none px-4 select-none"
          >
            {/* Left Horizontal Era Guide Line */}
            <div className="flex-1 h-[1px] bg-gradient-to-r from-transparent via-slate-300/70 to-slate-300/90" />

            {/* Era Milestone Badge */}
            <div className="relative pointer-events-auto mx-4 flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-slate-900/95 text-white shadow-md border border-slate-700/80 backdrop-blur-md transition-all hover:scale-[1.02]">
              {/* Refined Steady Glow Dot matching era color */}
              <span className="relative flex h-2.5 w-2.5 shrink-0">
                <span
                  className="relative inline-flex rounded-full h-2.5 w-2.5"
                  style={{
                    backgroundColor: marker.era.color || '#f59e0b',
                    boxShadow: `0 0 6px ${marker.era.color || '#f59e0b'}`,
                  }}
                />
              </span>
              <span className="text-xs font-bold tracking-wider">{marker.era.year}</span>
              <span className="text-slate-400 text-xs">•</span>
              <span className="text-xs font-semibold">{marker.era.name}:</span>
              <span className="text-xs text-amber-300/90 font-medium">{marker.era.milestone}</span>
            </div>

            {/* Right Horizontal Era Guide Line */}
            <div className="flex-1 h-[1px] bg-gradient-to-l from-transparent via-slate-300/70 to-slate-300/90" />
          </div>
        ))}

        {/* Column 1: Public Representation */}
        <div
          className="relative w-full"
          style={{ height: totalHeight > 0 ? `${totalHeight}px` : undefined }}
        >
          {/* Segmented Vertical Timeline Tracks */}
          {renderColumnLineSegments(publicCards, 'public_representation')}

          {publicCards.length === 0 ? (
            <div className="glass-card rounded-2xl p-8 text-center text-xs text-slate-400 mono ml-8 mt-12">
              No public exhibits in current view.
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
                    className="absolute left-0 top-6 flex items-center pointer-events-none"
                    style={{ zIndex: 2 }}
                  >
                    <div
                      style={{ left: '-26px' }}
                      className="absolute w-3 h-3 rounded-full ring-4 ring-[#f8fafc] bg-teal-500 shadow-xs transition-all duration-200 group-hover/lineage:scale-125 group-hover/lineage:shadow-[0_0_8px_rgba(13,148,136,0.6)]"
                    />
                    <div
                      style={{ left: '-15px', width: '16px' }}
                      className="absolute h-[1.5px] bg-slate-300 transition-colors duration-200 group-hover/lineage:bg-teal-400"
                    />
                  </div>

                  {buffered ? (
                    <EvidenceCard
                      card={card}
                      onSelect={onSelectCard}
                      selectedActors={selectedActors}
                      onToggleActor={onToggleActor}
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

          {regulatoryCards.length === 0 ? (
            <div className="glass-card rounded-2xl p-8 text-center text-xs text-slate-400 mono ml-8 mt-12">
              No regulatory exhibits in current view.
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
                    className="absolute left-0 top-6 flex items-center pointer-events-none"
                    style={{ zIndex: 2 }}
                  >
                    <div
                      style={{ left: '-26px' }}
                      className="absolute w-3 h-3 rounded-full ring-4 ring-[#f8fafc] bg-amber-500 shadow-xs transition-all duration-200 group-hover/lineage:scale-125 group-hover/lineage:shadow-[0_0_8px_rgba(217,119,6,0.6)]"
                    />
                    <div
                      style={{ left: '-15px', width: '16px' }}
                      className="absolute h-[1.5px] bg-slate-300 transition-colors duration-200 group-hover/lineage:bg-amber-400"
                    />
                  </div>

                  {buffered ? (
                    <EvidenceCard
                      card={card}
                      onSelect={onSelectCard}
                      selectedActors={selectedActors}
                      onToggleActor={onToggleActor}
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

          {privateCards.length === 0 ? (
            <div className="glass-card rounded-2xl p-8 text-center text-xs text-slate-400 mono ml-8 mt-12">
              No private reality exhibits in current view.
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
                    className="absolute left-0 top-6 flex items-center pointer-events-none"
                    style={{ zIndex: 2 }}
                  >
                    <div
                      style={{ left: '-26px' }}
                      className="absolute w-3 h-3 rounded-full ring-4 ring-[#f8fafc] bg-rose-500 shadow-xs transition-all duration-200 group-hover/lineage:scale-125 group-hover/lineage:shadow-[0_0_8px_rgba(225,29,72,0.6)]"
                    />
                    <div
                      style={{ left: '-15px', width: '16px' }}
                      className="absolute h-[1.5px] bg-slate-300 transition-colors duration-200 group-hover/lineage:bg-rose-400"
                    />
                  </div>

                  {buffered ? (
                    <EvidenceCard
                      card={card}
                      onSelect={onSelectCard}
                      selectedActors={selectedActors}
                      onToggleActor={onToggleActor}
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
      <div className="lg:hidden relative pl-8 space-y-4">
        {/* Mobile Vertical Lineage Spine */}
        <div
          className="absolute left-3 top-0 bottom-0 w-[1.5px] bg-slate-200/90 pointer-events-none rounded-full"
          style={{ zIndex: 1 }}
        />

        {sortedCards.length === 0 ? (
          <div className="glass-card rounded-2xl p-8 text-center text-xs text-slate-400 mono">
            No exhibits match the current filter.
          </div>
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
                  <div className="py-3 -ml-8 flex items-center justify-center gap-3">
                    <div className="flex-1 h-[1px] bg-gradient-to-r from-transparent to-slate-300/80" />
                    <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900 text-white text-[11px] font-semibold shadow-xs">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{
                          backgroundColor: era.color || '#f59e0b',
                          boxShadow: `0 0 6px ${era.color || '#f59e0b'}`,
                        }}
                      />
                      <span>{era.name}: {era.milestone}</span>
                    </div>
                    <div className="flex-1 h-[1px] bg-gradient-to-l from-transparent to-slate-300/80" />
                  </div>
                )}

                <div className="relative group/mlineage">
                  {/* Mobile Lineage Dot */}
                  <div className="absolute -left-[27px] top-5 flex items-center pointer-events-none">
                    <div
                      className={`w-3 h-3 rounded-full ring-3 ring-[#f8fafc] shadow-xs ${
                        isPublic
                          ? 'bg-teal-500'
                          : isRegulatory
                          ? 'bg-amber-500'
                          : 'bg-rose-500'
                      }`}
                    />
                    <div className="w-[8px] h-[1.5px] bg-slate-200" />
                  </div>

                  {buffered ? (
                    <EvidenceCard
                      card={card}
                      onSelect={onSelectCard}
                      selectedActors={selectedActors}
                      onToggleActor={onToggleActor}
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
            Buffering incoming chronological exhibits ahead of scroll...
          </span>
        </div>
      )}

      {/* End of Timeline Indicator */}
      {!hasNextPage && sortedCards.length > 0 && (
        <div className="flex items-center justify-center py-12 text-slate-400">
          <div className="h-[1px] w-24 bg-gradient-to-r from-transparent to-slate-300/80" />
          <span className="px-4 text-[11px] mono text-slate-400 tracking-wider uppercase">
            Timeline Chronicle Complete • {sortedCards.length} exhibits loaded
          </span>
          <div className="h-[1px] w-24 bg-gradient-to-l from-transparent to-slate-300/80" />
        </div>
      )}
    </div>
  );
};
