import React, { useMemo, useState } from 'react';
import type { TimelineCard, SessionMessage } from '../types';
import {
  Sparkles,
  ExternalLink,
  Headphones,
  Volume2,
  Paperclip,
  FileSpreadsheet,
  Mail,
  Newspaper,
  Camera,
  FileText,
  ZoomIn,
  MessageSquare,
} from 'lucide-react';
import { ActorAvatar } from './ActorAvatar';
import { Highlight } from './Highlight';
import { filterDisplayTags, formatTagLabel, cleanEvidenceQuote } from '../utils/formatters';
import { resolveBlobUrl } from '../utils/blob';
import { PhotoZoomModal } from './PhotoZoomModal';

interface EvidenceCardProps {
  card: TimelineCard;
  onSelect: (card: TimelineCard) => void;
  selectedActors?: string[];
  onToggleActor?: (actor: string) => void;
  selectedTags?: string[];
  /** Clicking a tag pill toggles that topic filter. */
  onToggleTag?: (tag: string) => void;
  searchQuery?: string;
}

const NO_TAGS: string[] = [];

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

const EvidenceCardImpl: React.FC<EvidenceCardProps> = ({
  card,
  onSelect,
  selectedActors = [],
  onToggleActor,
  selectedTags = NO_TAGS,
  onToggleTag,
  searchQuery = '',
}) => {
  const isAudio = card.channel === 'audio';
  const isChat = card.channel === 'imessage';
  const isEmail = card.channel === 'email';
  const isDocument = card.channel === 'document';
  const isNews = card.channel === 'news';
  const isSkype = card.tags.includes('skype');
  const isPhoto = Boolean(card.image);
  const isAttachmentDoc = isDocument && Boolean(card.attachment);

  const isDeliberationReplay =
    isAudio &&
    (card.provenance.exhibit.startsWith('Trial Exh. 1348-') ||
      card.provenance.exhibit === 'Trial Exh. 1349-1');
  const quoteText = card.anchor_quote || (isAudio ? card.transcript : undefined);

  const isPublic = card.track === 'public_representation';
  const isRegulatory = card.track === 'regulatory';

  // Track border colors
  const trackBorderClass = isAudio
    ? 'hover:border-purple-500/60 dark:hover:border-purple-400/45'
    : isPublic
    ? 'hover:border-teal-500/60 dark:hover:border-teal-400/45'
    : isRegulatory
    ? 'hover:border-violet-500/60 dark:hover:border-violet-400/45'
    : 'hover:border-rose-500/60 dark:hover:border-rose-400/45';



  const isSpreadsheet =
    card.attachment?.type === 'xls' ||
    card.attachment?.type === 'xlsx' ||
    card.attachment?.type === 'xlsm';

  const resolvedImageUrl = card.image ? resolveBlobUrl(card.image) : '';

  // Audio clips show their free-text topics; everything else shows its tags, which double as filters.
  // Tags in the active topic filter go first so a card always shows why it matched.
  const pillItems = useMemo<Array<{ label: string; tag: string | null }>>(() => {
    if (card.topics && card.topics.length > 0) {
      return card.topics.slice(0, 3).map((label) => ({ label, tag: null }));
    }
    const tags = filterDisplayTags(card.tags);
    const ordered = [
      ...tags.filter((t) => selectedTags.includes(t.toLowerCase())),
      ...tags.filter((t) => !selectedTags.includes(t.toLowerCase())),
    ];
    return ordered.slice(0, 3).map((tag) => ({ label: formatTagLabel(tag), tag: tag.toLowerCase() }));
  }, [card.topics, card.tags, selectedTags]);

  const previewMessages = useMemo(() => {
    if (!isChat) return [];
    return getPreviewMessages(card);
  }, [isChat, card]);

  const [isZoomed, setIsZoomed] = useState(false);
  const uniqueParticipants = useMemo(() => {
    return Array.from(new Set(card.participants));
  }, [card.participants]);

  return (
    <div
      onClick={() => onSelect(card)}
      className={`glass-card rounded-2xl p-4 sm:p-5 cursor-pointer relative overflow-hidden ios-font group ${trackBorderClass}`}
    >
      {/* Top Header Row */}
      <div className="flex items-start sm:items-center justify-between text-xs mono text-slate-400 dark:text-zinc-400 mb-2 gap-2">
        <span className="truncate shrink-0 max-w-[40%] sm:max-w-none pt-0.5 sm:pt-0">
          {card.display_time}
        </span>
        <div className="flex items-center flex-wrap justify-end gap-1.5 min-w-0">
          {isAudio && (
            <span className="px-2 py-0.5 rounded-full bg-purple-50/90 border border-purple-200/80 text-purple-700 dark:bg-purple-400/10 dark:border-purple-400/20 dark:text-purple-300 font-semibold text-[10px] flex items-center gap-1">
              <Headphones className="w-2.5 h-2.5" />
              AUDIO
            </span>
          )}
          {isPhoto && (
            <span className="px-2 py-0.5 rounded-full bg-sky-50/90 border border-sky-200/80 text-sky-700 dark:bg-sky-400/10 dark:border-sky-400/20 dark:text-sky-300 font-semibold text-[10px] flex items-center gap-1">
              <Camera className="w-2.5 h-2.5" /> PHOTO
            </span>
          )}
          {isChat && (
            <span className="px-2 py-0.5 rounded-full bg-sky-50/90 border border-sky-200/80 text-sky-700 dark:bg-sky-400/10 dark:border-sky-400/20 dark:text-sky-300 font-semibold text-[10px] flex items-center gap-1">
              <MessageSquare className="w-2.5 h-2.5" />
              {card.is_session
                ? `${card.message_count} MSGS`
                : isSkype
                ? 'SKYPE'
                : 'IMESSAGE'}
            </span>
          )}
          {isEmail && (
            <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-700 dark:bg-white/[0.06] dark:border-white/[0.1] dark:text-zinc-300 font-semibold text-[10px] flex items-center gap-1">
              <Mail className="w-2.5 h-2.5" /> EMAIL
            </span>
          )}
          {isNews && (
            <span className="px-2 py-0.5 rounded-full bg-amber-50/90 border border-amber-200/80 text-amber-800 dark:bg-amber-400/10 dark:border-amber-400/20 dark:text-amber-300 font-semibold text-[10px] flex items-center gap-1">
              <Newspaper className="w-2.5 h-2.5" /> PRESS
            </span>
          )}
          {isAttachmentDoc && (
            <span className="px-2 py-0.5 rounded-full bg-emerald-50/90 border border-emerald-200/80 text-emerald-800 dark:bg-emerald-400/10 dark:border-emerald-400/20 dark:text-emerald-300 font-semibold text-[10px] flex items-center gap-1">
              {isSpreadsheet ? (
                <FileSpreadsheet className="w-2.5 h-2.5" />
              ) : (
                <Paperclip className="w-2.5 h-2.5" />
              )}
              {card.attachment?.type?.toUpperCase() || 'FILE'}
            </span>
          )}
          {isDocument && !isAttachmentDoc && !isPhoto && (
            <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-700 dark:bg-white/[0.06] dark:border-white/[0.1] dark:text-zinc-300 font-semibold text-[10px] flex items-center gap-1">
              <FileText className="w-2.5 h-2.5" /> DOC
            </span>
          )}
        </div>
      </div>

      {card.featured && (
        <div className="mb-3 -mx-1 px-3 py-1.5 rounded-xl bg-amber-50/80 border border-amber-200/70 dark:bg-amber-400/[0.08] dark:border-amber-400/20">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">
            <Sparkles className="w-3 h-3 flex-shrink-0" />
            <span className="truncate">
              {card.featured.reasons.length > 0
                ? card.featured.reasons.map((r) => r.label).join(' · ')
                : 'Notable record'}
            </span>
          </div>
        </div>
      )}

      {/* Main Title */}
      <h3 className="font-semibold text-slate-900 dark:text-zinc-100 text-sm leading-snug mb-2 line-clamp-2 group-hover:text-blue-600 dark:group-hover:text-sky-300 transition-colors">
        <Highlight text={card.title} query={searchQuery} />
      </h3>

      {/* Embedded Audio Snippet Card (for Audio Exhibits) */}
      {isAudio && (
        <div className="flex items-center gap-3 p-3 my-3 rounded-xl bg-purple-50/70 border border-purple-200/70 dark:bg-purple-400/[0.07] dark:border-purple-400/20">
          <div className="w-8 h-8 rounded-full bg-purple-600 dark:bg-purple-400/15 text-white dark:text-purple-300 dark:border dark:border-purple-400/25 flex items-center justify-center flex-shrink-0 shadow-sm dark:shadow-none">
            <Volume2 className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100 truncate">
              {card.audio_file || (isDeliberationReplay ? 'Investor Call Audio Clip' : 'Courtroom Audio Recording')}
            </div>
            <div className="text-[10px] text-purple-700 dark:text-purple-300/90 mono font-medium truncate">
              {isDeliberationReplay
                ? `Jury Deliberation Replay • ${card.provenance.bates || 'SEC-0000060'}`
                : `Court Audio Recording • ${card.provenance.bates || card.provenance.exhibit}`}
            </div>
          </div>
        </div>
      )}

      {/* Topics / Categorization Tags Pills */}
      {pillItems.length > 0 && (
        <div className="flex flex-wrap gap-1 mb-2.5">
          {pillItems.map((pill, i) => {
            const label = <Highlight text={pill.label} query={searchQuery} />;
            if (!pill.tag || !onToggleTag) {
              return (
                <span
                  key={i}
                  className="text-[9.5px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/[0.05] text-slate-600 dark:text-zinc-300 border border-slate-200/70 dark:border-white/[0.08] font-medium"
                >
                  {label}
                </span>
              );
            }
            const tag = pill.tag;
            const active = selectedTags.includes(tag);
            return (
              <button
                key={i}
                type="button"
                aria-pressed={active}
                title={active ? `Remove topic filter: ${pill.label}` : `Show all records tagged ${pill.label}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleTag(tag);
                }}
                className={`text-[9.5px] px-2 py-0.5 rounded-full border font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300/80 dark:bg-emerald-400/10 dark:text-emerald-200 dark:border-emerald-400/30'
                    : 'bg-slate-100 dark:bg-white/[0.05] text-slate-600 dark:text-zinc-300 border-slate-200/70 dark:border-white/[0.08] hover:bg-slate-200/80 hover:text-slate-900 dark:hover:bg-white/[0.1] dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}

      {/* Content Preview based on Evidence Type */}
      {isChat && previewMessages.length > 0 ? (
        /* Authentic iOS / Forensic Chat Bubbles (both single and multi-message) */
        <div className="space-y-2.5 my-3 p-3.5 rounded-2xl bg-white/80 border border-slate-200/60 dark:bg-[#0e1015]/80 dark:border-white/[0.08] text-xs shadow-inner overflow-x-hidden">
          <div className="flex items-center justify-between text-[10px] text-slate-400 dark:text-zinc-400 font-medium px-1 pb-1 border-b border-slate-100 dark:border-white/[0.07]">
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
            const isSenderSunny = Boolean(
              card.anchor_actor &&
                (card.anchor_actor.includes('Sunny') || card.anchor_actor.includes('Balwani'))
            );
            const isOutgoing = isSenderSunny ? isSunny : !isSunny;
            const timeShort =
              msg.display_time.split(/[•\u2022]/)[1]?.trim() || msg.display_time;
            const cleanedMsgText = cleanEvidenceQuote(msg.text, 'imessage') || msg.text;

            return (
              <div
                key={`${msg.timestamp_utc}_${idx}`}
                className={`flex flex-col relative max-w-[85%] ${
                  isOutgoing
                    ? 'items-end ml-auto'
                    : 'items-start'
                }`}
              >
                <span className="text-[10px] text-slate-400 dark:text-zinc-400 mb-0.5 px-1 font-medium flex items-center gap-1">
                  <span>{msg.from.split(' ')[0]}</span>
                  <span className="text-slate-300 dark:text-zinc-600">•</span>
                  <span>{timeShort}</span>
                </span>

                <div
                  className={`relative p-2.5 text-xs leading-relaxed shadow-[0_1px_1px_rgba(0,0,0,0.05)] break-words [overflow-wrap:anywhere] ${
                    isOutgoing
                      ? 'bubble-elizabeth text-white rounded-[16px] rounded-br-[3px]'
                      : 'bubble-sunny text-slate-900 dark:text-zinc-100 rounded-[16px] rounded-bl-[3px]'
                  }`}
                >
                  <Highlight text={cleanedMsgText} query={searchQuery} />

                  {/* Mini Apple Tail */}
                  {isOutgoing ? (
                    <svg
                      className="absolute -bottom-[0.5px] -right-[5px] w-[11px] h-[14px] pointer-events-none fill-[#007aff] dark:fill-[#1462cc]"
                      viewBox="0 0 14 17"
                    >
                      <path d="M0 0 C0 8 4 14 14 16 C7 16 1 14 0 17 Z" />
                    </svg>
                  ) : (
                    <svg
                      className="absolute -bottom-[0.5px] -left-[5px] w-[11px] h-[14px] pointer-events-none fill-[#e9e9eb] dark:fill-[#26272e]"
                      viewBox="0 0 14 17"
                    >
                      <path d="M14 0 C14 8 10 14 0 16 C7 16 13 14 14 17 Z" />
                    </svg>
                  )}
                </div>
              </div>
            );
          })}

          {(card.message_count > 2 || card.messages.length > 2) && (
            <div className="text-center pt-1 text-[11px] font-medium text-blue-600 hover:text-blue-800 dark:text-sky-400 dark:hover:text-sky-300">
              + View all {Math.max(card.message_count, card.messages.length)} messages in conversation ↗
            </div>
          )}
        </div>
      ) : isPhoto || isAttachmentDoc ? (
        /* Descriptive Caption / Data Summary (Non-Quote) for Photos & Spreadsheets */
        card.anchor_quote && (
          <p className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed mb-3.5 line-clamp-4">
            <Highlight text={card.anchor_quote} query={searchQuery} />
          </p>
        )
      ) : (
        /* Verbatim Direct Quote for Emails, Documents, Court Transcripts */
        quoteText && (
          <blockquote className="text-xs text-slate-600 dark:text-zinc-300 italic leading-relaxed mb-3.5 pl-3 border-l-2 border-slate-300 dark:border-zinc-700/80 line-clamp-4">
            "<Highlight text={quoteText} query={searchQuery} />"
          </blockquote>
        )
      )}

      {/* Photo Thumbnail Preview (Courtroom Evidence Photos) */}
      {isPhoto && (
        <div className="relative mb-3.5 rounded-xl overflow-hidden border border-slate-200/80 dark:border-white/[0.09] bg-slate-900/5 dark:bg-black/60 aspect-video flex items-center justify-center">
          <img
            src={resolvedImageUrl}
            alt={card.title}
            className="w-full h-full object-cover group-hover:scale-102 transition-transform duration-300"
            loading="lazy"
            decoding="async"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent opacity-60 pointer-events-none"></div>
          <span className="absolute bottom-2 left-2 text-[10px] mono font-medium text-white px-2 py-0.5 rounded-full bg-black/75 flex items-center gap-1 pointer-events-none">
            <Camera className="w-3 h-3" /> Court Photo Evidence
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsZoomed(true);
            }}
            className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/75 hover:bg-black/90 text-white transition-colors cursor-pointer shadow-xs"
            title="Zoom in photo"
            aria-label="Zoom in photo"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {isPhoto && isZoomed && (
        <PhotoZoomModal
          isOpen={isZoomed}
          onClose={() => setIsZoomed(false)}
          imageUrl={resolvedImageUrl}
          altText={card.title}
          title={card.title}
          caption={card.anchor_quote}
          exhibit={card.provenance.exhibit}
          page={card.provenance.page}
        />
      )}

      {/* Spreadsheets & Attachment File Previews */}
      {(isAttachmentDoc || isSpreadsheet || Boolean(card.attachment)) && card.attachment && (
        <div className="flex items-center gap-3 p-3 mb-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200/70 dark:bg-emerald-400/[0.07] dark:border-emerald-400/20">
          <div className="w-8 h-8 rounded-lg bg-emerald-600 dark:bg-emerald-400/15 text-white dark:text-emerald-300 dark:border dark:border-emerald-400/25 flex items-center justify-center shrink-0 shadow-xs dark:shadow-none">
            {isSpreadsheet ? (
              <FileSpreadsheet className="w-4 h-4" />
            ) : (
              <Paperclip className="w-4 h-4" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100 truncate">
              <Highlight text={card.attachment.filename} query={searchQuery} />
            </div>
            <div className="text-[10px] mono text-emerald-800 dark:text-emerald-300/90">
              {card.attachment.size ? `Size: ${card.attachment.size} • ` : ''}
              Admitted Financial Attachment
            </div>
          </div>
        </div>
      )}

      {/* Footer / Actors Row */}
      <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-white/[0.07] text-xs">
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
                  className="rounded-full transition-transform hover:scale-110 focus:outline-hidden shrink-0 inline-flex items-center justify-center w-6 h-6"
                  title={`Filter by ${person}`}
                >
                  <ActorAvatar name={person} size="xs" active={isSelected} />
                </button>
              );
            })}
          </div>
          <span className="truncate pr-1 text-slate-500 dark:text-zinc-400">
            <Highlight
              text={
                uniqueParticipants.length === 1
                  ? `${uniqueParticipants[0]} (Self-Note)`
                  : uniqueParticipants.slice(0, 2).join(isChat ? ' ↔ ' : ' → ')
              }
              query={searchQuery}
            />
            {uniqueParticipants.length > 2
              ? ` (+${uniqueParticipants.length - 2})`
              : ''}
          </span>
        </div>

        <span className="flex items-center gap-1 font-medium text-slate-600 dark:text-zinc-400 group-hover:text-slate-900 dark:group-hover:text-zinc-200 flex-shrink-0">
          <span>p. {card.provenance.page}</span>
          <ExternalLink className="w-3 h-3 ml-0.5" />
        </span>
      </div>
    </div>
  );
};

// Cards are re-rendered by the deck on every scroll-window change; skip the ones whose props are unchanged
export const EvidenceCard = React.memo(EvidenceCardImpl);
