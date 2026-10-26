import React, { useMemo } from 'react';
import type { TimelineCard, SessionMessage } from '../types';
import {
  ExternalLink,
  Headphones,
  Volume2,
  Paperclip,
  FileSpreadsheet,
  Mail,
  Newspaper,
  Camera,
  FileText,
  MessageSquare,
} from 'lucide-react';
import { ActorAvatar } from './ActorAvatar';
import { filterDisplayTags, formatTagLabel } from '../utils/formatters';
import { resolveBlobUrl } from '../utils/blob';

interface EvidenceCardProps {
  card: TimelineCard;
  onSelect: (card: TimelineCard) => void;
  selectedActors?: string[];
  onToggleActor?: (actor: string) => void;
}

/**
 * Selects up to 2 representative messages for a chat session card preview,
 * anchoring around the session's pivotal `anchor_quote` so the most important
 * exchange is always visible on the timeline card.
 */
function getPreviewMessages(card: TimelineCard): SessionMessage[] {
  const msgs = card.messages || [];
  if (msgs.length <= 2) return msgs;

  if (card.anchor_quote) {
    const anchorIdx = msgs.findIndex(
      (m) =>
        m.text === card.anchor_quote ||
        m.text.includes(card.anchor_quote!) ||
        card.anchor_quote!.includes(m.text)
    );
    if (anchorIdx > 0) {
      return [msgs[anchorIdx - 1], msgs[anchorIdx]];
    }
    if (anchorIdx === 0) {
      return [msgs[0], msgs[1]];
    }
  }

  return msgs.slice(0, 2);
}

export const EvidenceCard: React.FC<EvidenceCardProps> = ({
  card,
  onSelect,
  selectedActors = [],
  onToggleActor,
}) => {
  const isAudio = card.channel === 'audio';
  const isChat = card.channel === 'imessage';
  const isEmail = card.channel === 'email';
  const isDocument = card.channel === 'document';
  const isNews = card.channel === 'news';
  const isSkype = card.tags.includes('skype');
  const isPhoto = Boolean(card.image);
  const isAttachmentDoc = isDocument && Boolean(card.attachment);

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

  const resolvedImageUrl = card.image ? resolveBlobUrl(card.image) : '';

  const pillItems = useMemo(() => {
    if (card.topics && card.topics.length > 0) {
      return card.topics.slice(0, 3);
    }
    return filterDisplayTags(card.tags)
      .slice(0, 3)
      .map(formatTagLabel);
  }, [card.topics, card.tags]);

  const previewMessages = useMemo(() => getPreviewMessages(card), [card]);
  const uniqueParticipants = useMemo(
    () => Array.from(new Set(card.participants)),
    [card.participants]
  );

  return (
    <div
      onClick={() => onSelect(card)}
      className={`glass-card rounded-2xl p-5 cursor-pointer relative overflow-hidden transition-all ios-font group ${trackBorderClass}`}
    >
      {/* Top Header Row */}
      <div className="flex items-center justify-between text-xs mono text-slate-400 mb-2 gap-2">
        <span className="truncate" title={card.display_time}>
          {card.display_time}
        </span>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          {isAudio && (
            <span className="px-2 py-0.5 rounded-full bg-purple-50/90 border border-purple-200/80 text-purple-700 font-semibold text-[10px] flex items-center gap-1">
              <Headphones className="w-2.5 h-2.5" />
              {card.audio_duration ? `AUDIO \u2022 ${card.audio_duration}` : 'AUDIO'}
            </span>
          )}
          {isPhoto && (
            <span className="px-2 py-0.5 rounded-full bg-sky-50/90 border border-sky-200/80 text-sky-700 font-semibold text-[10px] flex items-center gap-1">
              <Camera className="w-2.5 h-2.5" /> PHOTO
            </span>
          )}
          {isChat && (
            <span className="px-2 py-0.5 rounded-full bg-sky-50/90 border border-sky-200/80 text-sky-700 font-semibold text-[10px] flex items-center gap-1">
              <MessageSquare className="w-2.5 h-2.5" />
              {card.is_session
                ? `${card.message_count} MSGS`
                : isSkype
                ? 'SKYPE'
                : 'TEXT'}
            </span>
          )}
          {isEmail && (
            <span className="px-2 py-0.5 rounded-full bg-blue-50/90 border border-blue-200/80 text-blue-700 font-semibold text-[10px] flex items-center gap-1">
              <Mail className="w-2.5 h-2.5" /> EMAIL
            </span>
          )}
          {isAttachmentDoc && (
            <span className="px-2 py-0.5 rounded-full bg-emerald-50/90 border border-emerald-200/80 text-emerald-700 font-semibold text-[10px] flex items-center gap-1">
              <FileSpreadsheet className="w-2.5 h-2.5" /> ATTACHMENT
            </span>
          )}
          {isDocument && !isPhoto && !isAttachmentDoc && (
            <span className="px-2 py-0.5 rounded-full bg-emerald-50/90 border border-emerald-200/80 text-emerald-700 font-semibold text-[10px] flex items-center gap-1">
              <FileText className="w-2.5 h-2.5" /> REPORT
            </span>
          )}
          {isNews && (
            <span className="px-2 py-0.5 rounded-full bg-amber-50/90 border border-amber-200/80 text-amber-800 font-semibold text-[10px] flex items-center gap-1">
              <Newspaper className="w-2.5 h-2.5" /> WSJ PRESS
            </span>
          )}
          <span
            className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold uppercase ${badgeBgClass}`}
          >
            {card.provenance.exhibit}
          </span>
        </div>
      </div>

      {/* Title */}
      <h3 className="font-semibold text-slate-900 text-sm md:text-base mb-2.5 line-clamp-2">
        {card.title}
      </h3>

      {/* Exhibit Photo Thumbnail Preview if present (loaded from Blob) */}
      {isPhoto && resolvedImageUrl && (
        <div className="my-3 rounded-xl overflow-hidden border border-slate-200/80 bg-slate-950/5 relative group">
          <img
            src={resolvedImageUrl}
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
          <div className="w-8 h-8 rounded-full bg-purple-600 text-white flex items-center justify-center flex-shrink-0 shadow-sm">
            <Volume2 className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-slate-900 truncate">
              {card.audio_file || 'Investor Call Audio Clip'}
            </div>
            <div className="text-[10px] text-purple-700 mono font-medium truncate">
              Jury Deliberation Replay \u2022 {card.provenance.bates || 'SEC-0000060'}
              {card.audio_duration ? ` \u2022 ${card.audio_duration}` : ''}
            </div>
          </div>
        </div>
      )}

      {/* Topics / Categorization Tags Pills */}
      {pillItems.length > 0 && (
        <div className="flex flex-wrap gap-1 mb-2.5">
          {pillItems.map((pill, i) => (
            <span
              key={i}
              className="text-[9.5px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200/70 font-medium"
            >
              {pill}
            </span>
          ))}
        </div>
      )}

      {/* Content Preview based on Evidence Type */}
      {isChat && previewMessages.length > 0 ? (
        /* Authentic iOS / Forensic Chat Bubbles (both single and multi-message) */
        <div className="space-y-2.5 my-3 p-3.5 rounded-2xl bg-white/80 border border-slate-200/60 text-xs shadow-inner">
          <div className="flex items-center justify-between text-[10px] text-slate-400 font-medium px-1 pb-1 border-b border-slate-100">
            <span>
              {isSkype
                ? 'Skype Forensic Log'
                : card.is_session
                ? 'iMessage Session'
                : 'iMessage Extract'}
            </span>
            <span className="mono">
              {card.provenance.bates || `${card.provenance.exhibit} \u2022 p.${card.provenance.page}`}
            </span>
          </div>

          {previewMessages.map((msg, idx) => {
            const isSunny =
              msg.from.includes('Sunny') || msg.from.includes('Balwani');
            const timeShort =
              msg.display_time.split('\u2022')[1]?.trim() || msg.display_time;

            return (
              <div
                key={`${msg.timestamp_utc}_${idx}`}
                className={`flex flex-col relative ${
                  isSunny
                    ? 'items-start max-w-[88%]'
                    : 'items-end max-w-[88%] ml-auto'
                }`}
              >
                <span className="text-[10px] text-slate-400 mb-0.5 px-1 font-medium">
                  {msg.from.split(' ')[0]} \u2022 {timeShort}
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
              + View all {card.messages.length} messages in conversation \u2197
            </div>
          )}
        </div>
      ) : isPhoto || isAttachmentDoc ? (
        /* Descriptive Caption / Data Summary (Non-Quote) for Photos & Spreadsheets */
        card.anchor_quote && (
          <p className="text-xs text-slate-600 leading-relaxed mb-3.5 line-clamp-4">
            {card.anchor_quote}
          </p>
        )
      ) : isEmail ? (
        /* Email Preview Box */
        card.anchor_quote && (
          <div className="my-2.5 p-3 rounded-xl bg-white/75 border border-slate-200/70 text-xs space-y-1.5">
            <div className="flex items-center justify-between text-[10px] mono text-slate-400 border-b border-slate-100 pb-1">
              <span className="truncate">From: {card.anchor_actor}</span>
              <span>Email</span>
            </div>
            <p className="text-slate-700 leading-relaxed line-clamp-3">
              {card.anchor_quote}
            </p>
          </div>
        )
      ) : (
        /* News Article / Audio / Standalone Report Quote */
        card.anchor_quote && (
          <p className="text-xs text-slate-700 leading-relaxed italic mb-4 line-clamp-4 pl-3 border-l-2 border-slate-300">
            "{card.anchor_quote}"
          </p>
        )
      )}

      {/* File Attachment Badge if present (e.g. spreadsheets on 0143, 5206, 5172) */}
      {card.attachment && (
        <div className="my-2.5 flex items-center justify-between p-2.5 rounded-xl bg-emerald-50/60 border border-emerald-200/80 text-xs">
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
            <span className="text-[10px] mono text-emerald-700 font-semibold ml-2 shrink-0">
              {card.attachment.size}
            </span>
          )}
        </div>
      )}

      {/* Footer Metadata Row with Matched Avatar Circles */}
      <div className="flex items-center justify-between pt-3 border-t border-slate-200/60 text-[11px] mono text-slate-400 mt-2 gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex items-center -space-x-1.5 flex-shrink-0 h-6">
            {uniqueParticipants.slice(0, 3).map((person, idx) => {
              const isSelected = selectedActors.includes(person);
              return (
                <button
                  key={`${person}_${idx}`}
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
                  <ActorAvatar name={person} size="xs" active={isSelected} />
                </button>
              );
            })}
          </div>
          <span className="truncate pr-1 text-slate-500">
            {uniqueParticipants.length === 1
              ? `${uniqueParticipants[0]} (Self-Note)`
              : uniqueParticipants.slice(0, 2).join(isChat ? ' \u2194 ' : ' \u2192 ')}
            {uniqueParticipants.length > 2
              ? ` (+${uniqueParticipants.length - 2})`
              : ''}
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
