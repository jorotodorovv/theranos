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
  selectedTrack: 'all' | 'private_reality' | 'public_representation' | 'regulatory';
  selectedActors?: string[];
  onToggleActor?: (actor: string) => void;
}

export const EvidenceDeck: React.FC<EvidenceDeckProps> = ({
  cards,
  onSelectCard,
  selectedTrack,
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
    if (typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver((entries) => {
      setCardHeights((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const entry of entries) {
          const target = entry.target as HTMLElement;
          const id = target.dataset.cardId;
          const h = target.offsetHeight;
          if (id && h > 0 && Math.abs((prev[id] ?? 0) - h) >= 1) {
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
  }, [cards, selectedTrack, measureAllCards]);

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

  const { sortedCards, positions, parsedById, totalHeight } = useMemo(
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

  if (selectedTrack !== 'all') {
    const singleTrackCards =
      selectedTrack === 'public_representation'
        ? publicCards
        : selectedTrack === 'regulatory'
        ? regulatoryCards
        : privateCards;

    const trackMeta =
      selectedTrack === 'public_representation'
        ? {
            label: 'Public Representation',
            dotClass: 'bg-teal-500 shadow-[0_0_8px_rgba(13,148,136,0.6)]',
            emptyText: 'No public exhibits in current view.',
          }
        : selectedTrack === 'regulatory'
        ? {
            label: 'Regulatory & Audits',
            dotClass: 'bg-amber-500 shadow-[0_0_8px_rgba(217,119,6,0.6)]',
            emptyText: 'No regulatory exhibits in current view.',
          }
        : {
            label: 'Private Reality',
            dotClass: 'bg-rose-500 shadow-[0_0_8px_rgba(225,29,72,0.6)]',
            emptyText: 'No private reality exhibits in current view.',
          };

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between pb-2.5 border-b border-slate-300/70">
          <div className="flex items-center gap-2">
            <span className={`w-2.5 h-2.5 rounded-full ${trackMeta.dotClass}`}></span>
            <h2 className="text-sm font-semibold tracking-wide text-slate-800 uppercase">
              {trackMeta.label}
            </h2>
          </div>
          <span className="text-xs mono text-slate-400 font-medium">
            {singleTrackCards.length} exhibits
          </span>
        </div>

        {singleTrackCards.length === 0 ? (
          <div className="glass-card rounded-2xl p-8 text-center text-xs text-slate-400 mono">
            {trackMeta.emptyText}
          </div>
        ) : (
          singleTrackCards.map((card) => (
            <EvidenceCard
              key={card.id}
              card={card}
              onSelect={onSelectCard}
              selectedActors={selectedActors}
              onToggleActor={onToggleActor}
            />
          ))
        )}
      </div>
    );
  }

  return (
    <div>
      {/* 3-Column Track Headers */}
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
                  data-timeline-date={parsedById[card.id]?.dateKey}
                  style={{
                    position: 'absolute',
                    top: `${y}px`,
                    left: 0,
                    right: 0,
                  }}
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
                  data-timeline-date={parsedById[card.id]?.dateKey}
                  style={{
                    position: 'absolute',
                    top: `${y}px`,
                    left: 0,
                    right: 0,
                  }}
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
                  data-timeline-date={parsedById[card.id]?.dateKey}
                  style={{
                    position: 'absolute',
                    top: `${y}px`,
                    left: 0,
                    right: 0,
                  }}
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

      {/* Mobile / Tablet Single-Column Chronological Stream */}
      <div className="lg:hidden space-y-4">
        {sortedCards.length === 0 ? (
          <div className="glass-card rounded-2xl p-8 text-center text-xs text-slate-400 mono">
            No exhibits in current view.
          </div>
        ) : (
          sortedCards.map((card) => (
            <EvidenceCard
              key={card.id}
              card={card}
              onSelect={onSelectCard}
              selectedActors={selectedActors}
              onToggleActor={onToggleActor}
            />
          ))
        )}
      </div>
    </div>
  );
};
