import React from 'react';
import type { TimelineCard } from '../types';
import { ExternalLink, Headphones, Volume2, Paperclip, FileSpreadsheet } from 'lucide-react';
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
  const isAudio = card.channel === 'audio';
  const isPublic = card.track === 'public_representation';
  const isRegulatory = card.track === 'regulatory';

  // Track border colors
  const trackBorderClass = isAudio
    ? 'hover:border-purple-500/60'
    : isPublic
    ? 'hover:border-teal-500/60'
    : isRegulatory
    ? 'hover:border-amber-500/60'
    : 'hover:border-rose-500/60';

  const badgeBgClass = isPublic
    ? 'bg-teal-50/80 border-teal-200/70 text-teal-700'
    : isRegulatory
    ? 'bg-amber-50/80 border-amber-200/70 text-amber-700'
    : 'bg-rose-50/80 border-rose-200/70 text-rose-700';

  const isSpreadsheet =
    card.attachment?.type === 'xls' ||
    card.attachment?.type === 'xlsx' ||
    card.attachment?.type === 'xlsm';

  return (
    <div
      onClick={() => onSelect(card)}
      className={`glass-card rounded-2xl p-5 cursor-pointer relative overflow-hidden transition-all ios-font ${trackBorderClass}`}
    >
      {/* Top Header Row */}
      <div className="flex items-center justify-between text-xs mono text-slate-400 mb-2 gap-2">
        <span className="truncate">{card.display_time}</span>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {isAudio && (
            <span className="px-2 py-0.5 rounded-full bg-purple-50/90 border border-purple-200/80 text-purple-700 font-semibold text-[10px] flex items-center gap-1">
              <Headphones className="w-2.5 h-2.5" /> AUDIO
            </span>
          )}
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

      {/* Exhibit Photo Thumbnail Preview if present */}
      {card.image && (
        <div className="my-3 rounded-xl overflow-hidden border border-slate-200/80 bg-slate-950/5 relative group">
          <img
            src={card.image}
            alt={card.title}
            className="w-full h-44 object-contain bg-white/70 group-hover:scale-102 transition-transform duration-300"
          />
          <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-slate-900/80 text-white text-[10px] font-mono">
            {card.provenance.exhibit}
          </div>
        </div>
      )}

      {/* Audio Clip Preview Banner */}
      {isAudio && (
        <div className="my-2.5 p-3 rounded-2xl bg-purple-50/70 border border-purple-200/60 flex items-center gap-3 shadow-inner">
          <div className="w-8 h-8 rounded-full bg-purple-600 text-white flex items-center justify-center flex-shrink-0 shadow-xs">
            <Volume2 className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-slate-900 truncate">
              {card.audio_file || 'Investor Call Audio Clip'}
            </div>
            <div className="text-[10px] text-purple-700 mono font-medium">
              Jury Deliberation Replay Exhibit • Dec 20, 2013
            </div>
          </div>
        </div>
      )}

      {/* Topics pills */}
      {card.topics && card.topics.length > 0 && (
        <div className="flex flex-wrap gap-1 mb-2.5">
          {card.topics.slice(0, 3).map((topic, i) => (
            <span
              key={i}
              className="text-[9.5px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200/70 font-medium"
            >
              {topic}
            </span>
          ))}
        </div>
      )}

      {/* Session Preview: Authentic iOS Chat Bubbles */}
      {card.is_session && card.messages.length > 1 ? (
        <div className="space-y-2.5 my-3 p-3.5 rounded-2xl bg-white/80 border border-slate-200/60 text-xs shadow-inner">
          <div className="flex items-center justify-between text-[10px] text-slate-400 font-medium px-1 pb-1 border-b border-slate-100">
            <span>iMessage Session</span>
            <span className="mono">PRH_0000076</span>
          </div>

          {card.messages.slice(0, 2).map((msg, idx) => {
            const isSunny = msg.from.includes('Sunny') || msg.from.includes('Balwani');
            return (
              <div
                key={idx}
                className={`flex flex-col relative ${
                  isSunny ? 'items-start max-w-[88%]' : 'items-end max-w-[88%] ml-auto'
                }`}
              >
                <span className="text-[10px] text-slate-400 mb-0.5 px-1 font-medium">
                  {msg.from.split(' ')[0]} • {msg.display_time.split('•')[1] || msg.display_time}
                </span>

                <div
                  className={`relative p-2.5 text-xs leading-relaxed shadow-[0_1px_1px_rgba(0,0,0,0.05)] ${
                    isSunny
                      ? 'bubble-sunny text-slate-900 rounded-[16px] rounded-bl-[3px]'
                      : 'bubble-elizabeth text-white rounded-[16px] rounded-br-[3px]'
                  }`}
                >
                  {msg.text}

                  {/* Mini Apple Tail */}
                  {isSunny ? (
                    <svg
                      className="absolute -bottom-[0.5px] -left-[5px] w-[11px] h-[14px] pointer-events-none fill-[#e9e9eb]"
                      viewBox="0 0 14 17"
                    >
                      <path d="M14 0 C14 8 10 14 0 16 C7 16 13 14 14 17 Z" />
                    </svg>
                  ) : (
                    <svg
                      className="absolute -bottom-[0.5px] -right-[5px] w-[11px] h-[14px] pointer-events-none fill-[#007aff]"
                      viewBox="0 0 14 17"
                    >
                      <path d="M0 0 C0 8 4 14 14 16 C7 16 1 14 0 17 Z" />
                    </svg>
                  )}
                </div>
              </div>
            );
          })}

          {card.messages.length > 2 && (
            <div className="text-center pt-1 text-[11px] font-medium text-blue-600 hover:text-blue-800">
              + View all {card.messages.length} messages in conversation ↗
            </div>
          )}
        </div>
      ) : (
        /* Standalone Document / Email / Audio Quote */
        card.anchor_quote && (
          <p className="text-xs text-slate-700 leading-relaxed italic mb-4 line-clamp-4 pl-3 border-l-2 border-slate-300">
            "{card.anchor_quote}"
          </p>
        )
      )}

      {/* File Attachment Badge if present */}
      {card.attachment && (
        <div className="my-2.5 flex items-center justify-between p-2.5 rounded-xl bg-slate-100/90 border border-slate-200/80 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            {isSpreadsheet ? (
              <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <Paperclip className="w-4 h-4 text-blue-600 shrink-0" />
            )}
            <span className="text-slate-800 font-medium truncate text-[11px]">
              {card.attachment.filename}
            </span>
          </div>
          {card.attachment.size && (
            <span className="text-[10px] mono text-slate-400 ml-2 shrink-0">
              {card.attachment.size}
            </span>
          )}
        </div>
      )}

      {/* Footer Metadata Row with Matched Avatar Circles */}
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
