import React from 'react';
import type { TimelineCard } from '../types';
import { ExternalLink } from 'lucide-react';
import { ActorAvatar } from './ActorAvatar';

interface EvidenceCardProps {
  card: TimelineCard;
  onSelect: (card: TimelineCard) => void;
  selectedActors?: string[];
  onToggleActor?: (actor: string) => void;
}

export const EvidenceCard: React.FC<EvidenceCardProps> = ({
  card,
  onSelect,
  selectedActors = [],
  onToggleActor,
}) => {
  const isPublic = card.track === 'public_representation';
  const isRegulatory = card.track === 'regulatory';

  // Track badge colors
  const trackBorderClass = isPublic
    ? 'hover:border-teal-500/60'
    : isRegulatory
    ? 'hover:border-amber-500/60'
    : 'hover:border-rose-500/60';

  const badgeBgClass = isPublic
    ? 'bg-teal-50/80 border-teal-200/70 text-teal-700'
    : isRegulatory
    ? 'bg-amber-50/80 border-amber-200/70 text-amber-700'
    : 'bg-rose-50/80 border-rose-200/70 text-rose-700';

  return (
    <div
      onClick={() => onSelect(card)}
      className={`glass-card rounded-2xl p-5 cursor-pointer relative overflow-hidden transition-all ${trackBorderClass}`}
    >
      {/* Top Header Row */}
      <div className="flex items-center justify-between text-xs mono text-slate-400 mb-2 gap-2">
        <span className="truncate">{card.display_time}</span>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {card.is_session && (
            <span className="px-2 py-0.5 rounded-full bg-slate-900 text-white font-medium text-[10px]">
              {card.message_count} MSGS
            </span>
          )}
          <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold uppercase ${badgeBgClass}`}>
            {card.provenance.exhibit}
          </span>
        </div>
      </div>

      {/* Title */}
      <h3 className="font-semibold text-slate-900 text-sm md:text-base mb-2.5 line-clamp-2">
        {card.title}
      </h3>

      {/* Session Preview: Chat Bubbles */}
      {card.is_session && card.messages.length > 1 ? (
        <div className="space-y-2 my-3 p-3 rounded-xl bg-slate-50/60 border border-slate-200/60 text-xs">
          {card.messages.slice(0, 2).map((msg, idx) => {
            const isSunny = msg.from.includes('Sunny') || msg.from.includes('Balwani');
            return (
              <div
                key={idx}
                className={`flex flex-col ${isSunny ? 'items-start max-w-[88%]' : 'items-end max-w-[88%] ml-auto'}`}
              >
                <span className="text-[10px] mono text-slate-400 mb-0.5">
                  {msg.from.split(' ')[0]} • {msg.display_time.split('•')[1] || msg.display_time}
                </span>
                <div
                  className={`p-2.5 text-xs rounded-xl shadow-2xs leading-relaxed ${
                    isSunny ? 'bubble-sunny text-slate-800' : 'bubble-elizabeth text-slate-900'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            );
          })}
          {card.messages.length > 2 && (
            <div className="text-center pt-1 text-[11px] mono text-slate-400 hover:text-slate-600">
              +{card.messages.length - 2} more messages in exchange...
            </div>
          )}
        </div>
      ) : (
        /* Standalone Document / Email Quote */
        card.anchor_quote && (
          <p className="text-xs text-slate-700 leading-relaxed italic mb-4 line-clamp-4 pl-3 border-l-2 border-slate-300">
            "{card.anchor_quote}"
          </p>
        )
      )}

      {/* Footer Metadata Row with Perfectly Matched Avatar Circles */}
      <div className="flex items-center justify-between pt-3 border-t border-slate-200/60 text-[11px] mono text-slate-400 mt-2 gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex items-center -space-x-1.5 flex-shrink-0 h-6">
            {card.participants.slice(0, 3).map((person, idx) => {
              const isSelected = selectedActors.includes(person);
              return (
                <button
                  key={person}
                  type="button"
                  style={{ zIndex: 10 - idx }}
                  onClick={(e) => {
                    if (onToggleActor) {
                      e.stopPropagation();
                      onToggleActor(person);
                    }
                  }}
                  title={`Filter by ${person}`}
                  className="w-6 h-6 min-w-[24px] min-h-[24px] rounded-full transition-transform hover:scale-110 hover:!z-20 cursor-pointer flex items-center justify-center p-0 border-0 bg-transparent flex-shrink-0 overflow-visible leading-none"
                >
                  <ActorAvatar
                    name={person}
                    size="xs"
                    active={isSelected}
                  />
                </button>
              );
            })}
          </div>
          <span className="truncate pr-1 text-slate-500">
            {card.participants.slice(0, 2).join(' ↔ ')}
            {card.participants.length > 2 ? ` (+${card.participants.length - 2})` : ''}
          </span>
        </div>

        <span className="flex items-center gap-1 font-medium text-slate-600 group-hover:text-slate-900 flex-shrink-0">
          <span>p. {card.provenance.page}</span>
          <ExternalLink className="w-3 h-3 ml-0.5" />
        </span>
      </div>
    </div>
  );
};
