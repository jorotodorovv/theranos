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
import { filterDisplayTags, formatTagLabel, cleanEvidenceQuote } from '../utils/formatters';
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

  const previewMessages = useMemo(() => {
    if (!isChat) return [];
    return getPreviewMessages(card);
  }, [isChat, card]);

  const uniqueParticipants = useMemo(() => {
    return Array.from(new Set(card.participants));
  }, [card.participants]);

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
            <span className="px-2 py-0.5 rounded-full bg-purple-50/90 border border-purple-200/80 text-purple-700 font-semibold text-[10px] flex items-center gap-1.5 shadow-2xs">
              <Headphones className="w-2.5 h-2.5" />
              <span className="mono font-bold text-[9px] px-1 py-0.2 rounded bg-purple-200/70 text-purple-900 leading-none">.MP3</span>
              <span>{card.audio_duration ? `AUDIO • ${card.audio_duration}` : 'AUDIO'}</span>
            </span>
          )}
          {isPhoto && (
            <span className="px-2 py-0.5 rounded-full bg-cyan-50/90 border border-cyan-200/80 text-cyan-700 font-semibold text-[10px] flex items-center gap-1.5 shadow-2xs">
              <Camera className="w-2.5 h-2.5" />
              <span className="mono font-bold text-[9px] px-1 py-0.2 rounded bg-cyan-200/70 text-cyan-900 leading-none">.JPG</span>
              <span>PHOTO</span>
            </span>
          )}
          {isChat && (
            <span className="px-2 py-0.5 rounded-full bg-sky-50/90 border border-sky-200/80 text-sky-700 font-semibold text-[10px] flex items-center gap-1.5 shadow-2xs">
              <MessageSquare className="w-2.5 h-2.5" />
              <span className="mono font-bold text-[9px] px-1 py-0.2 rounded bg-sky-200/70 text-sky-900 leading-none">.CHAT</span>
              <span>
                {card.is_session
                  ? `${card.message_count} MSGS`
                  : isSkype
                  ? 'SKYPE'
                  : 'IMESSAGE'}
              </span>
            </span>
          )}
          {isEmail && (
            <span className="px-2 py-0.5 rounded-full bg-amber-50/90 border border-amber-200/80 text-amber-800 font-semibold text-[10px] flex items-center gap-1.5 shadow-2xs">
              <Mail className="w-2.5 h-2.5" />
              <span className="mono font-bold text-[9px] px-1 py-0.2 rounded bg-amber-200/70 text-amber-900 leading-none">.EML</span>
              <span>EMAIL</span>
            </span>
          )}
          {isNews && (
            <span className="px-2 py-0.5 rounded-full bg-indigo-50/90 border border-indigo-200/80 text-indigo-700 font-semibold text-[10px] flex items-center gap-1.5 shadow-2xs">
              <Newspaper className="w-2.5 h-2.5" />
              <span className="mono font-bold text-[9px] px-1 py-0.2 rounded bg-indigo-200/70 text-indigo-900 leading-none">.NEWS</span>
              <span>PRESS</span>
            </span>
          )}
          {isAttachmentDoc && (
            <span className="px-2 py-0.5 rounded-full bg-emerald-50/90 border border-emerald-200/80 text-emerald-800 font-semibold text-[10px] flex items-center gap-1.5 shadow-2xs">
              {isSpreadsheet ? (
                <FileSpreadsheet className="w-2.5 h-2.5" />
              ) : (
                <Paperclip className="w-2.5 h-2.5" />
              )}
              <span className="mono font-bold text-[9px] px-1 py-0.2 rounded bg-emerald-200/70 text-emerald-900 leading-none">
                .{card.attachment?.type?.toUpperCase() || 'FILE'}
              </span>
              <span>{isSpreadsheet ? 'SPREADSHEET' : 'ATTACHMENT'}</span>
            </span>
          )}
          {isDocument && !isAttachmentDoc && !isPhoto && (
            <span className="px-2 py-0.5 rounded-full bg-rose-50/90 border border-rose-200/80 text-rose-700 font-semibold text-[10px] flex items-center gap-1.5 shadow-2xs">
              <FileText className="w-2.5 h-2.5" />
              <span className="mono font-bold text-[9px] px-1 py-0.2 rounded bg-rose-200/70 text-rose-900 leading-none">.PDF</span>
              <span>DOCUMENT</span>
            </span>
          )}
          {isEmail && card.attachment && (
            <span className="px-2 py-0.5 rounded-full bg-emerald-50/90 border border-emerald-200/80 text-emerald-800 font-semibold text-[10px] flex items-center gap-1.5 shadow-2xs" title={`Attached: ${card.attachment.filename}`}>
              <FileSpreadsheet className="w-2.5 h-2.5" />
              <span className="mono font-bold text-[9px] px-1 py-0.2 rounded bg-emerald-200/70 text-emerald-900 leading-none">
                .{card.attachment?.type?.toUpperCase() || 'XLS'}
              </span>
            </span>
          )}
          <span
            className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold uppercase tracking-wider ${badgeBgClass}`}
          >
            {card.provenance.exhibit}
          </span>
        </div>
      </div>

      {/* Main Title */}
      <h3 className="font-semibold text-slate-900 text-sm leading-snug mb-2 line-clamp-2 group-hover:text-blue-600 transition-colors">
        {card.title}
      </h3>

      {/* Embedded Audio Snippet Card (for Audio Exhibits) */}
      {isAudio && (
        <div className="flex items-center gap-3 p-3 my-3 rounded-xl bg-purple-50/70 border border-purple-200/70">
          <div className="w-8 h-8 rounded-full bg-purple-600 text-white flex items-center justify-center flex-shrink-0 shadow-sm">
            <Volume2 className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-slate-900 truncate">
              {card.audio_file || 'Investor Call Audio Clip'}
            </div>
            <div className="text-[10px] text-purple-700 mono font-medium truncate">
              Jury Deliberation Replay • {card.provenance.bates || 'SEC-0000060'}
              {card.audio_duration ? ` • ${card.audio_duration}` : ''}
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
              {card.provenance.bates || card.provenance.exhibit}
            </span>
          </div>

          {previewMessages.map((msg, idx) => {
            const isSunny =
              msg.from.includes('Sunny') || msg.from.includes('Balwani');
            const timeShort =
              msg.display_time.split(/[•\u2022]/)[1]?.trim() || msg.display_time;
            const cleanedMsgText = cleanEvidenceQuote(msg.text, 'imessage') || msg.text;

            return (
              <div
                key={`${msg.timestamp_utc}_${idx}`}
                className={`flex flex-col relative ${
                  isSunny
                    ? 'items-start max-w-[88%]'
                    : 'items-end max-w-[88%] ml-auto'
                }`}
              >
                <span className="text-[10px] text-slate-400 mb-0.5 px-1 font-medium flex items-center gap-1">
                  <span>{msg.from.split(' ')[0]}</span>
                  <span className="text-slate-300">•</span>
                  <span>{timeShort}</span>
                </span>

                <div
                  className={`relative p-2.5 text-xs leading-relaxed shadow-[0_1px_1px_rgba(0,0,0,0.05)] ${
                    isSunny
                      ? 'bubble-sunny text-slate-900 rounded-[16px] rounded-bl-[3px]'
                      : 'bubble-elizabeth text-white rounded-[16px] rounded-br-[3px]'
                  }`}
                >
                  {cleanedMsgText}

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
      ) : isPhoto || isAttachmentDoc ? (
        /* Descriptive Caption / Data Summary (Non-Quote) for Photos & Spreadsheets */
        card.anchor_quote && (
          <p className="text-xs text-slate-600 leading-relaxed mb-3.5 line-clamp-4">
            {card.anchor_quote}
          </p>
        )
      ) : (
        /* Verbatim Direct Quote for Emails, Documents, Court Transcripts */
        card.anchor_quote && (
          <blockquote className="text-xs text-slate-600 italic leading-relaxed mb-3.5 pl-3 border-l-2 border-slate-300 line-clamp-4">
            "{card.anchor_quote}"
          </blockquote>
        )
      )}

      {/* Photo Thumbnail Preview (Courtroom Evidence Photos) */}
      {isPhoto && (
        <div className="relative mb-3.5 rounded-xl overflow-hidden border border-slate-200/80 bg-slate-900/5 aspect-video flex items-center justify-center">
          <img
            src={resolvedImageUrl}
            alt={card.title}
            className="w-full h-full object-cover group-hover:scale-102 transition-transform duration-300"
            loading="lazy"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent opacity-60"></div>
          <span className="absolute bottom-2 left-2 text-[10px] mono font-medium text-white px-2 py-0.5 rounded-full bg-black/60 backdrop-blur-xs flex items-center gap-1">
            <Camera className="w-3 h-3" /> Court Photo Evidence
          </span>
        </div>
      )}

      {/* Spreadsheets & Attachment File Previews */}
      {isAttachmentDoc && card.attachment && (
        <div className="flex items-center gap-3 p-3 mb-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200/70">
          <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            {isSpreadsheet ? (
              <FileSpreadsheet className="w-4 h-4" />
            ) : (
              <Paperclip className="w-4 h-4" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-slate-900 truncate">
              {card.attachment.filename}
            </div>
            <div className="text-[10px] mono text-emerald-800">
              {card.attachment.size ? `Size: ${card.attachment.size} • ` : ''}
              Admitted Financial Attachment
            </div>
          </div>
        </div>
      )}

      {/* Footer / Actors Row */}
      <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs">
        <div className="flex items-center gap-2 min-w-0 pr-2">
          <div className="flex -space-x-1.5 flex-shrink-0">
            {uniqueParticipants.slice(0, 3).map((person, i) => {
              const isSelected = selectedActors.includes(person);
              return (
                <button
                  type="button"
                  key={i}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (onToggleActor) onToggleActor(person);
                  }}
                  className="rounded-full transition-transform hover:scale-110 focus:outline-hidden"
                  title={`Filter by ${person}`}
                >
                  <ActorAvatar name={person} size="xs" active={isSelected} />
                </button>
              );
            })}
          </div>
          <span className="truncate pr-1 text-slate-500">
            {uniqueParticipants.length === 1
              ? `${uniqueParticipants[0]} (Self-Note)`
              : uniqueParticipants.slice(0, 2).join(isChat ? ' ↔ ' : ' → ')}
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
