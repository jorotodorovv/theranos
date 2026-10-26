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

export type { ParsedCardDateTime, TimelineLayoutResult, EraMarkerLayout };
export { calculateTimelineLayout, parseCardDateTime, estimateCardHeight, SAME_COLUMN_GAP };

interface EvidenceDeckProps {
  cards: TimelineCard[];
  onSelectCard: (card: TimelineCard) => void;
  selectedTrack?: 'all' | 'private_reality' | 'public_representation' | 'regulatory';
  selectedActors?: string[];
  onToggleActor?: (actor: string) => void;
}

export const EvidenceDeck: React.FC<EvidenceDeckProps> = ({
  cards,
  onSelectCard,
  selectedActors = [],
  onToggleActor,
}) => {
  const [cardHeights, setCardHeights] = useState<Record<string, number>>({});
  const [scrolledYear, setScrolledYear] = useState<number | null>(null);
  const deckContainerRef = useRef<HTMLDivElement>(null);
  const cardNodesRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const resizeObserverRef = useRef<ResizeObserver | null>(null);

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

  return (
    <div ref={deckContainerRef}>
      {/* Dynamic Active Era Pinpoint Bar with Visible Obvious Dot */}
      {currentEra && (
        <div className="mb-5 px-4 py-2.5 rounded-xl bg-white/90 border border-slate-200/80 shadow-sm flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {/* Visible Obvious Dot */}
            <span className="relative flex h-3.5 w-3.5 shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-80" />
              <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-amber-500 shadow-[0_0_12px_rgba(245,158,11,0.9)] ring-2 ring-amber-200" />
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
            className="flex items-center justify-center pointer-events-none py-1"
          >
            {/* Horizontal Lineage Spine Guide Line */}
            <div className="absolute left-0 right-0 h-[1.5px] bg-gradient-to-r from-teal-300/60 via-amber-400/80 to-rose-300/60" />

            {/* Era Milestone Badge with VISIBLE OBVIOUS DOT */}
            <div className="relative pointer-events-auto flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-slate-900/95 text-white shadow-lg border border-slate-700/80 backdrop-blur-md transition-all hover:scale-105">
              {/* Visible Obvious Dot */}
              <span className="relative flex h-3.5 w-3.5 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-80" />
                <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.95)] ring-2 ring-white/50" />
              </span>
              <span className="text-[11px] font-bold tracking-wider mono text-white uppercase">
                {marker.era.name}
              </span>
              <span className="text-slate-500 text-xs">•</span>
              <span className="text-xs font-semibold text-amber-300">
                {marker.era.milestone}
              </span>
            </div>
          </div>
        ))}

        {/* Column 1: Public Representation */}
        <div
          className="relative w-full"
          style={{ height: totalHeight > 0 ? `${totalHeight}px` : undefined }}
        >
          {/* Vertical Lineage Line */}
          <div
            className="absolute left-[13px] top-0 bottom-0 w-[2px] bg-gradient-to-b from-teal-400/60 via-teal-300/40 to-teal-400/60 pointer-events-none rounded-full"
            style={{ zIndex: 1 }}
          />

          {publicCards.length === 0 ? (
            <div className="glass-card rounded-2xl p-8 text-center text-xs text-slate-400 mono ml-8 mt-12">
              No public exhibits in current view.
            </div>
          ) : (
            publicCards.map((card) => {
              const y = positions[card.id] ?? 0;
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
                    className="absolute -left-[32px] top-5 flex items-center pointer-events-none"
                    style={{ zIndex: 2 }}
                  >
                    {/* Lineage Dot centered on the vertical line at 14px */}
                    <div className="relative flex items-center justify-center w-[28px] h-[14px]">
                      <div className="w-3.5 h-3.5 rounded-full ring-4 ring-white shadow-sm bg-teal-500 shadow-[0_0_8px_rgba(13,148,136,0.6)] transition-all duration-200 group-hover/lineage:scale-125" />
                      <div className="w-[14px] h-[2px] bg-teal-400/80" />
                    </div>
                  </div>

                  <EvidenceCard
                    card={card}
                    onSelect={onSelectCard}
                    selectedActors={selectedActors}
                    onToggleActor={onToggleActor}
                  />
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
          {/* Vertical Lineage Line */}
          <div
            className="absolute left-[13px] top-0 bottom-0 w-[2px] bg-gradient-to-b from-amber-400/60 via-amber-300/40 to-amber-400/60 pointer-events-none rounded-full"
            style={{ zIndex: 1 }}
          />

          {regulatoryCards.length === 0 ? (
            <div className="glass-card rounded-2xl p-8 text-center text-xs text-slate-400 mono ml-8 mt-12">
              No regulatory exhibits in current view.
            </div>
          ) : (
            regulatoryCards.map((card) => {
              const y = positions[card.id] ?? 0;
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
                    className="absolute -left-[32px] top-5 flex items-center pointer-events-none"
                    style={{ zIndex: 2 }}
                  >
                    <div className="relative flex items-center justify-center w-[28px] h-[14px]">
                      <div className="w-3.5 h-3.5 rounded-full ring-4 ring-white shadow-sm bg-amber-500 shadow-[0_0_8px_rgba(217,119,6,0.6)] transition-all duration-200 group-hover/lineage:scale-125" />
                      <div className="w-[14px] h-[2px] bg-amber-400/80" />
                    </div>
                  </div>

                  <EvidenceCard
                    card={card}
                    onSelect={onSelectCard}
                    selectedActors={selectedActors}
                    onToggleActor={onToggleActor}
                  />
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
          {/* Vertical Lineage Line */}
          <div
            className="absolute left-[13px] top-0 bottom-0 w-[2px] bg-gradient-to-b from-rose-400/60 via-rose-300/40 to-rose-400/60 pointer-events-none rounded-full"
            style={{ zIndex: 1 }}
          />

          {privateCards.length === 0 ? (
            <div className="glass-card rounded-2xl p-8 text-center text-xs text-slate-400 mono ml-8 mt-12">
              No private reality exhibits in current view.
            </div>
          ) : (
            privateCards.map((card) => {
              const y = positions[card.id] ?? 0;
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
                    className="absolute -left-[32px] top-5 flex items-center pointer-events-none"
                    style={{ zIndex: 2 }}
                  >
                    <div className="relative flex items-center justify-center w-[28px] h-[14px]">
                      <div className="w-3.5 h-3.5 rounded-full ring-4 ring-white shadow-sm bg-rose-500 shadow-[0_0_8px_rgba(225,29,72,0.6)] transition-all duration-200 group-hover/lineage:scale-125" />
                      <div className="w-[14px] h-[2px] bg-rose-400/80" />
                    </div>
                  </div>

                  <EvidenceCard
                    card={card}
                    onSelect={onSelectCard}
                    selectedActors={selectedActors}
                    onToggleActor={onToggleActor}
                  />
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
          className="absolute left-3 top-0 bottom-0 w-[2px] bg-slate-300 pointer-events-none rounded-full"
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

            return (
              <React.Fragment key={card.id}>
                {isNewYear && era && (
                  <div className="py-2 -ml-8 flex items-center justify-center">
                    <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900 text-white text-[11px] font-semibold shadow-sm">
                      <span className="relative flex h-2.5 w-2.5">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-80" />
                        <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-400" />
                      </span>
                      <span>
                        {era.name}: {era.milestone}
                      </span>
                    </div>
                  </div>
                )}

                <div className="relative group/mlineage">
                  {/* Mobile Lineage Dot */}
                  <div className="absolute -left-[27px] top-5 flex items-center pointer-events-none">
                    <div
                      className={`w-3 h-3 rounded-full ring-2 ring-white shadow-sm ${
                        isPublic
                          ? 'bg-teal-500'
                          : isRegulatory
                          ? 'bg-amber-500'
                          : 'bg-rose-500'
                      }`}
                    />
                    <div className="w-[8px] h-[1.5px] bg-slate-300" />
                  </div>

                  <EvidenceCard
                    card={card}
                    onSelect={onSelectCard}
                    selectedActors={selectedActors}
                    onToggleActor={onToggleActor}
                  />
                </div>
              </React.Fragment>
            );
          })
        )}
      </div>
    </div>
  );
};
