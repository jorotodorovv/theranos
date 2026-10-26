import React, { useMemo } from 'react';
import type { TimelineCard } from '../types';
import { EvidenceCard } from './EvidenceCard';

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
  const publicCards = useMemo(
    () => cards.filter((c) => c.track === 'public_representation'),
    [cards]
  );
  const regulatoryCards = useMemo(
    () => cards.filter((c) => c.track === 'regulatory'),
    [cards]
  );
  const privateCards = useMemo(
    () => cards.filter((c) => c.track === 'private_reality'),
    [cards]
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
      {/* Column 1: Public Representation */}
      {(selectedTrack === 'all' || selectedTrack === 'public_representation') && (
        <div className="space-y-4">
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

          {publicCards.length === 0 ? (
            <div className="glass-card rounded-2xl p-8 text-center text-xs text-slate-400 mono">
              No public exhibits in current view.
            </div>
          ) : (
            publicCards.map((card) => (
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
      )}

      {/* Column 2: Regulatory & Audits */}
      {(selectedTrack === 'all' || selectedTrack === 'regulatory') && (
        <div className="space-y-4">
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

          {regulatoryCards.length === 0 ? (
            <div className="glass-card rounded-2xl p-8 text-center text-xs text-slate-400 mono">
              No regulatory exhibits in current view.
            </div>
          ) : (
            regulatoryCards.map((card) => (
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
      )}

      {/* Column 3: Private Reality */}
      {(selectedTrack === 'all' || selectedTrack === 'private_reality') && (
        <div className="space-y-4">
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

          {privateCards.length === 0 ? (
            <div className="glass-card rounded-2xl p-8 text-center text-xs text-slate-400 mono">
              No private reality exhibits in current view.
            </div>
          ) : (
            privateCards.map((card) => (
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
      )}
    </div>
  );
};
