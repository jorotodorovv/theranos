import React, { useMemo, useRef, useState, useLayoutEffect, useCallback } from 'react';
import type { TimelineCard } from '../types';
import { EvidenceCard } from './EvidenceCard';
import {
  calculateTimelineLayout,
  type ParsedCardDateTime,
  type TimelineLayoutResult,
  parseCardDateTime,
  estimateCardHeight,
  SAME_COLUMN_GAP,
} from '../utils/timelineLayout';

export type { ParsedCardDateTime, TimelineLayoutResult };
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

  const { sortedCards, positions, totalHeight } = useMemo(
    () => calculateTimelineLayout(cards, cardHeights),
    [cards, cardHeights]
  );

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

  return (
    <div>
      {/* 3-Column Track Headers (Always shown) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start mb-4">
        <div className="flex items-center justify-between pb-2.5 border-b border-slate-300/70">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-teal-500 shadow-[0_0_8px_rgba(13,148,136,0.6)]"></span>
            <h2 className="text-sm font-semibold tracking-wide text-slate-800 uppercase">
              Public Representation
            </h2>
          </div>
          <span className="text-xs mono text-slate-400 font-medium">
            {publicCards.length} exhibits
          </span>
        </div>

        <div className="flex items-center justify-between pb-2.5 border-b border-slate-300/70">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shadow-[0_0_8px_rgba(217,119,6,0.6)]"></span>
            <h2 className="text-sm font-semibold tracking-wide text-slate-800 uppercase">
              Regulatory & Audits
            </h2>
          </div>
          <span className="text-xs mono text-slate-400 font-medium">
            {regulatoryCards.length} exhibits
          </span>
        </div>

        <div className="flex items-center justify-between pb-2.5 border-b border-slate-300/70">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shadow-[0_0_8px_rgba(225,29,72,0.6)]"></span>
            <h2 className="text-sm font-semibold tracking-wide text-slate-800 uppercase">
              Private Reality
            </h2>
          </div>
          <span className="text-xs mono text-slate-400 font-medium">
            {privateCards.length} exhibits
          </span>
        </div>
      </div>

      {/* Desktop 3-Column Chronologically Aligned Vertical Timeline */}
      <div
        className="hidden lg:grid lg:grid-cols-3 gap-6 items-start relative"
        style={{ minHeight: totalHeight > 0 ? `${totalHeight}px` : undefined }}
      >
        {/* Column 1: Public Representation */}
        <div
          className="relative w-full"
          style={{ height: totalHeight > 0 ? `${totalHeight}px` : undefined }}
        >
          {publicCards.length === 0 ? (
            <div className="glass-card rounded-2xl p-8 text-center text-xs text-slate-400 mono">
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
                    left: 0,
                    right: 0,
                  }}
                  className="transition-[top] duration-200"
                >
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
          {regulatoryCards.length === 0 ? (
            <div className="glass-card rounded-2xl p-8 text-center text-xs text-slate-400 mono">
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
                    left: 0,
                    right: 0,
                  }}
                  className="transition-[top] duration-200"
                >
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
          {privateCards.length === 0 ? (
            <div className="glass-card rounded-2xl p-8 text-center text-xs text-slate-400 mono">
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
                    left: 0,
                    right: 0,
                  }}
                  className="transition-[top] duration-200"
                >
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
      <div className="lg:hidden space-y-4">
        {sortedCards.length === 0 ? (
          <div className="glass-card rounded-2xl p-8 text-center text-xs text-slate-400 mono">
            No exhibits match the current filter.
          </div>
        ) : (
          sortedCards.map((card) => (
            <div key={card.id} className="relative">
              <EvidenceCard
                card={card}
                onSelect={onSelectCard}
                selectedActors={selectedActors}
                onToggleActor={onToggleActor}
              />
            </div>
          ))
        )}
      </div>
    </div>
  );
};
