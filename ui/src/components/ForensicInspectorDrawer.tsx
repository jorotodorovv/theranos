import React, { useState, useEffect, useMemo } from 'react';
import type { SelectedInspectorData, SessionMessage } from '../types';
import {
  X,
  ExternalLink,
  ShieldCheck,
  Video,
  Phone,
  ChevronRight,
  Headphones,
  Volume2,
  Sparkles,
  FileText,
  Download,
  FileSpreadsheet,
  Paperclip,
  Mail,
  Newspaper,
  Camera,
  MessageSquare,
  Info,
} from 'lucide-react';
import { ActorAvatar, getActorProfile } from './ActorAvatar';
import {
  parseTranscriptTurns,
  resolveBlobUrls,
  filterDisplayTags,
  formatTagLabel,
  cleanEvidenceQuote,
} from '../utils/formatters';
import { DEFAULT_BLOB_BASE_URL, resolveBlobUrl } from '../utils/blob';
import { FileExtensionBadge } from './FileExtensionBadge';
import { getExhibitType } from '../utils/exhibitTypes';

export type { SelectedInspectorData };

interface ForensicInspectorDrawerProps {
  data: SelectedInspectorData | null;
  onClose: () => void;
  blobBaseUrl?: string;
}

const TRACK_META: Record<
  string,
  { label: string; className: string }
> = {
  public_representation: {
    label: 'Public Representation',
    className: 'bg-teal-50 border-teal-200 text-teal-800',
  },
  regulatory: {
    label: 'Regulatory & Audits',
    className: 'bg-amber-50 border-amber-200 text-amber-800',
  },
  private_reality: {
    label: 'Private Reality',
    className: 'bg-rose-50 border-rose-200 text-rose-800',
  },
};

function parseMessageTime(displayTime: string): { date: string; time: string } {
  if (!displayTime) return { date: '', time: '' };
  if (displayTime.includes('•') || displayTime.includes('\u2022')) {
    const parts = displayTime.split(/[•\u2022]/).map((s) => s.trim());
    return { date: parts[0] || '', time: parts[1] || '' };
  }
  if (displayTime.includes(',')) {
    const lastComma = displayTime.lastIndexOf(',');
    return {
      date: displayTime.slice(0, lastComma).trim(),
      time: displayTime.slice(lastComma + 1).trim(),
    };
  }
  return { date: displayTime, time: '' };
}

export const ForensicInspectorDrawer: React.FC<ForensicInspectorDrawerProps> = ({
  data,
  onClose,
  blobBaseUrl = DEFAULT_BLOB_BASE_URL,
}) => {
  const [audioError, setAudioError] = useState(false);

  useEffect(() => {
    setAudioError(false);
  }, [data?.exhibit, data?.audio_file, data?.audio_url]);

  useEffect(() => {
    if (!data) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [data, onClose]);

  const transcriptTurns = useMemo(
    () => parseTranscriptTurns(data?.transcript || undefined, data?.from || 'Elizabeth Holmes'),
    [data?.transcript, data?.from]
  );

  const displayTags = useMemo(
    () => filterDisplayTags(data?.tags).map(formatTagLabel),
    [data?.tags]
  );

  if (!data) return null;

  const base = data.blobBaseUrl || blobBaseUrl;

  // Determine exact evidence category
  const isAudioExhibit =
    data.channel === 'audio' ||
    Boolean(data.audio_file) ||
    data.exhibit.includes('1348') ||
    data.exhibit.includes('1349');

  const isPhotoExhibit = Boolean(data.image);
  const isCellebriteChat =
    !isAudioExhibit &&
    !isPhotoExhibit &&
    (data.channel === 'imessage' ||
      (!data.channel && data.exhibit.includes('5387')));
  const isEmailExhibit =
    !isAudioExhibit && !isPhotoExhibit && !isCellebriteChat && data.channel === 'email';
  const isArticleExhibit =
    !isAudioExhibit && !isPhotoExhibit && !isCellebriteChat && data.channel === 'news';
  const isAttachmentExhibit =
    !isAudioExhibit &&
    !isPhotoExhibit &&
    !isCellebriteChat &&
    data.channel === 'document' &&
    Boolean(data.attachment);

  const isSkypeChat = Boolean(data.tags?.includes('skype'));

  const { blobPdfUrl, blobAudioUrl } = resolveBlobUrls({
    exhibit: data.exhibit,
    page: data.page,
    baseUrl: base,
    audioFile: data.audio_file,
    audioUrl: data.audio_url,
    filename: data.filename,
  });

  const attachmentBlobUrl = data.attachment?.filename
    ? resolveBlobUrl(`attachments/${data.attachment.filename}`, base)
    : data.attachment?.url
    ? resolveBlobUrl(data.attachment.url, base)
    : '';
  const imageBlobUrl = data.image ? resolveBlobUrl(data.image, base) : '';

  const senderProfile = getActorProfile(data.from);
  const recipients =
    data.toList && data.toList.length > 0
      ? data.toList
      : data.to
      ? data.to
          .split(',')
          .map((s) => s.trim())
          .filter((s) => Boolean(s) && s !== 'All')
      : [];

  const chatMessages: SessionMessage[] =
    data.messages && data.messages.length > 0
      ? data.messages
      : [
          {
            from: data.from,
            to: recipients,
            timestamp_utc: '',
            display_time: data.timestamp || 'Admitted Record',
            text: data.text,
            page: data.page,
            exhibit: data.exhibit,
          },
        ];

  const chatCounterpart =
    recipients.find((r) => r !== data.from) ||
    (data.from.includes('Holmes') ? 'Sunny Balwani' : 'Elizabeth Holmes');

  const trackInfo = data.track ? TRACK_META[data.track] : null;

  const isSpreadsheet =
    data.attachment?.type === 'xls' ||
    data.attachment?.type === 'xlsx' ||
    data.attachment?.type === 'xlsm';

  return (
    <div className="fixed inset-0 z-50 overflow-hidden ios-font">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-slate-900/25 backdrop-blur-sm transition-opacity"
      />

      <aside data-lenis-prevent className="fixed inset-y-0 right-0 w-full max-w-xl glass-panel border-l border-white/80 p-6 sm:p-7 flex flex-col justify-between shadow-2xl overflow-y-auto animate-in slide-in-from-right duration-200">
        <div>
          {/* Top Header */}
          <div className="flex items-center justify-between pb-4 border-b border-slate-200/70 mb-5">
            <div className="flex items-center gap-2">
              <span
                className={`w-2.5 h-2.5 rounded-full shadow-xs ${
                  isAudioExhibit
                    ? 'bg-purple-600'
                    : isPhotoExhibit || isCellebriteChat
                    ? 'bg-sky-600'
                    : isEmailExhibit
                    ? 'bg-indigo-600'
                    : isArticleExhibit
                    ? 'bg-amber-600'
                    : 'bg-emerald-600'
                }`}
              />
              <h3 className="font-semibold text-slate-900 text-sm mono">
                {isAudioExhibit
                  ? 'AUDIO EVIDENCE INSPECTOR'
                  : isPhotoExhibit
                  ? 'PHOTO EXHIBIT INSPECTOR'
                  : isAttachmentExhibit
                  ? 'SPREADSHEET EVIDENCE INSPECTOR'
                  : isCellebriteChat
                  ? 'FORENSIC CHAT INSPECTOR'
                  : isEmailExhibit
                  ? 'FORENSIC EMAIL INSPECTOR'
                  : isArticleExhibit
                  ? 'PRESS EXHIBIT INSPECTOR'
                  : 'DOCUMENT EVIDENCE INSPECTOR'}
              </h3>
            </div>
            <button
              onClick={onClose}
              title="Close Inspector (Esc)"
              className="text-slate-400 hover:text-slate-700 p-1.5 rounded-full glass-card border border-white/90 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Exhibit Metadata Grid */}
          <div className="glass-card rounded-2xl p-4 sm:p-5 mb-5 space-y-2.5 text-xs mono border border-white/90">
            <div className="flex justify-between items-center text-slate-500 gap-2">
              <span>EXHIBIT ID:</span>
              <div className="flex items-center gap-1.5">
                {trackInfo && (
                  <span
                    className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${trackInfo.className}`}
                  >
                    {trackInfo.label}
                  </span>
                )}
                <span className="font-semibold text-slate-900 bg-slate-100/90 px-2 py-0.5 rounded border border-slate-200/80">
                  {data.exhibit}
                </span>
              </div>
            </div>

            <div className="flex justify-between items-center text-slate-500">
              <span>EVIDENCE FORMAT:</span>
              <div className="flex items-center gap-2">
                <FileExtensionBadge type={getExhibitType(data)} size="xs" />
                <span className="font-semibold text-slate-900 uppercase">
                  {isAudioExhibit
                    ? 'Audio Recording (.MP3 / .WAV)'
                    : isPhotoExhibit
                    ? 'Court Photograph (.JPG / .PNG)'
                    : isAttachmentExhibit
                    ? `Spreadsheet (.${data.attachment?.type?.toUpperCase() || 'XLS'})`
                    : isEmailExhibit
                    ? 'Email Communication (.EML)'
                    : isArticleExhibit
                    ? 'Published Media Article (.NEWS)'
                    : isCellebriteChat
                    ? isSkypeChat
                      ? 'Skype Forensic Extraction (.CHAT)'
                      : 'Cellebrite iMessage Extraction (.CHAT)'
                    : `Court Document (Page ${data.page})`}
                </span>
              </div>
            </div>

            {data.bates && (
              <div className="flex justify-between items-center text-slate-500">
                <span>BATES STAMP:</span>
                <span className="font-semibold text-slate-800">{data.bates}</span>
              </div>
            )}

            {data.audio_file ? (
              <div className="flex justify-between items-center text-slate-500">
                <span>AUDIO FILE:</span>
                <span className="font-semibold text-purple-700 truncate max-w-[280px]">
                  {data.audio_file}
                  {data.audio_duration ? ` (${data.audio_duration})` : ''}
                </span>
              </div>
            ) : (
              <div className="flex justify-between items-center text-slate-500">
                <span>PAGE REFERENCE:</span>
                <span className="font-semibold text-slate-900">
                  Page {data.page}
                  {data.is_session && data.message_count && data.message_count > 1
                    ? ` (${data.message_count} messages in session)`
                    : ''}
                </span>
              </div>
            )}

            {data.timestamp && (
              <div className="flex justify-between items-center text-slate-500">
                <span>TIMESTAMP:</span>
                <span className="text-slate-700">{data.timestamp}</span>
              </div>
            )}

            {displayTags.length > 0 && (
              <div className="pt-2 border-t border-slate-200/60 flex items-center justify-between gap-2 flex-wrap">
                <span className="text-slate-500 text-[10px]">EVIDENCE TAGS:</span>
                <div className="flex flex-wrap gap-1 justify-end">
                  {displayTags.slice(0, 6).map((tag, i) => (
                    <span
                      key={i}
                      className="text-[10px] font-sans font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200/80"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Involved Custodians Profile Cards */}
          <div className="glass-card rounded-2xl p-5 mb-5 space-y-4 border border-white/90">
            <div className="text-xs mono text-slate-500 uppercase tracking-wider font-bold">
              INVOLVED CUSTODIANS & WITNESSES
            </div>

            {/* Sender / Primary Author Card */}
            <div className="space-y-1.5">
              <span className="text-[11px] mono text-slate-500 font-semibold">
                FROM / PRIMARY:
              </span>
              <div className="flex items-center gap-4 p-4 rounded-2xl bg-white border border-slate-200/90 shadow-sm">
                <ActorAvatar name={data.from} size="lg" />
                <div className="min-w-0 flex-1">
                  <div className="text-sm sm:text-base font-bold text-slate-900 leading-tight">
                    {senderProfile.name}
                  </div>
                  <div className="text-xs font-medium text-slate-700 leading-snug mt-0.5">
                    {senderProfile.role}
                  </div>
                  <div className="text-[11px] mono text-slate-500 leading-none mt-1">
                    {senderProfile.organization}
                  </div>
                </div>
              </div>
            </div>

            {/* Recipients Profile Cards */}
            {recipients.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <span className="text-[11px] mono text-slate-500 font-semibold">
                  TO / PARTICIPANTS ({recipients.length}):
                </span>
                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {recipients.map((rec, idx) => {
                    const prof = getActorProfile(rec);
                    return (
                      <div
                        key={`${rec}_${idx}`}
                        className="flex items-center gap-3.5 p-3 sm:p-3.5 rounded-2xl bg-white border border-slate-200/80 shadow-sm hover:border-slate-300 transition-colors"
                      >
                        <ActorAvatar name={rec} size="md" />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-bold text-slate-900 leading-tight">
                            {prof.name}
                          </div>
                          <div className="text-xs font-medium text-slate-600 leading-snug mt-0.5">
                            {prof.role}
                          </div>
                          <div className="text-[11px] mono text-slate-400 leading-none mt-1">
                            {prof.organization}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* =========================================================
              EVIDENCE TYPE-SPECIFIC BODY RENDERERS
             ========================================================= */}

          {/* 1. AUDIO EXHIBIT VIEW */}
          {isAudioExhibit ? (
            <div className="glass-card rounded-2xl p-5 mb-5 border border-purple-200/80 space-y-4">
              <div className="flex justify-between items-center text-[10px] mono text-purple-700 pb-3 border-b border-purple-100">
                <span className="flex items-center gap-1.5 font-medium">
                  <Headphones className="w-3.5 h-3.5 text-purple-600" />
                  OFFICIAL AUDIO RECORDING (JURY EXHIBIT)
                </span>
                <span>U.S. v. HOLMES</span>
              </div>

              <h4 className="font-semibold text-slate-900 text-sm">{data.title}</h4>

              <div className="p-3 rounded-xl bg-amber-50/90 border border-amber-200/80 text-amber-900 text-xs flex items-start gap-2.5">
                <Sparkles className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                <div className="leading-snug">
                  <span className="font-semibold">Jury Deliberation Replay:</span> On Dec 23, 2021, the jury sent a note specifically requesting replay of Trial Exhibits 1348 and 1349 (Dec 20, 2013 Investor Update Call).
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-purple-50/80 border border-purple-200/70 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-purple-950 flex items-center gap-1.5">
                    <Volume2 className="w-4 h-4 text-purple-700" />
                    Audio Track Player
                  </span>
                  <span className="mono text-[10px] text-purple-700 bg-white/80 px-2 py-0.5 rounded border border-purple-200 truncate max-w-[200px]">
                    {data.audio_file || 'Recording.wav'}
                  </span>
                </div>

                <audio
                  controls
                  onError={() => setAudioError(true)}
                  className="w-full h-10 rounded-lg outline-none"
                  src={blobAudioUrl}
                >
                  Your browser does not support audio element.
                </audio>

                {audioError && (
                  <div className="flex items-start gap-2 text-[11px] text-purple-900 bg-white/90 p-2.5 rounded-xl border border-purple-200/80 leading-snug">
                    <Info className="w-3.5 h-3.5 text-purple-600 shrink-0 mt-0.5" />
                    <span>
                      Raw WAV audio file (<span className="mono font-medium">{data.audio_file}</span>) is not mounted in the public R2 bucket. Full official court verbatim transcript is rendered below.
                    </span>
                  </div>
                )}

                <div className="text-[10px] mono text-slate-500 bg-white/80 p-2 rounded-xl border border-purple-100 truncate">
                  <span className="text-slate-400">Blob target: </span>
                  <span className="text-purple-900">{blobAudioUrl}</span>
                </div>
              </div>

              {data.topics && data.topics.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <span className="text-[10px] mono uppercase text-slate-400 font-semibold">
                    Key Topics Discussed
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {data.topics.map((t, idx) => (
                      <span
                        key={idx}
                        className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200/70 font-medium"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1.5 pt-1">
                <span className="text-[10px] mono uppercase text-slate-400 font-semibold">
                  Key Representation Excerpt
                </span>
                <p className="text-xs sm:text-sm text-slate-800 italic leading-relaxed pl-3.5 border-l-2 border-purple-500 bg-purple-50/40 p-2.5 rounded-r-xl">
                  "{data.text}"
                </p>
              </div>

              {/* Structured Verbatim Transcript with Speaker Turns */}
              {transcriptTurns.length > 0 && (
                <div className="space-y-2.5 pt-1">
                  <div className="flex items-center justify-between text-xs font-semibold mono text-slate-700 pb-1.5 border-b border-slate-200/70">
                    <span className="flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-slate-500" />
                      VERBATIM COURT TRANSCRIPT
                    </span>
                    <span className="text-[10px] text-slate-400 font-normal">
                      {transcriptTurns.length}{' '}
                      {transcriptTurns.length === 1 ? 'Speaker Segment' : 'Speaker Turns'}
                    </span>
                  </div>
                  <div data-lenis-prevent className="max-h-96 overflow-y-auto p-4 rounded-2xl bg-white border border-slate-200/80 space-y-4 shadow-inner">
                    {transcriptTurns.map((turn, tIdx) => {
                      const spProf = getActorProfile(turn.speaker);
                      return (
                        <div
                          key={tIdx}
                          className="space-y-2 pb-3 last:pb-0 border-b last:border-b-0 border-slate-100"
                        >
                          <div className="flex items-center gap-2">
                            <ActorAvatar name={turn.speaker} size="xs" />
                            <span className="text-xs font-bold text-slate-900">
                              {spProf.shortName}
                            </span>
                            <span className="text-[10px] mono text-slate-400">
                              • {spProf.role}
                            </span>
                          </div>
                          <div className="space-y-2 pl-8">
                            {turn.paragraphs.map((para, pIdx) => (
                              <p
                                key={pIdx}
                                className="text-xs sm:text-[13px] leading-relaxed text-slate-800 font-sans"
                              >
                                {para}
                              </p>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : isPhotoExhibit ? (
            /* 2. COURTROOM PHOTOGRAPH / PDF WITH IMAGE VIEW */
            <div className="glass-card rounded-2xl p-5 mb-5 border border-white/90 space-y-4">
              <div className="flex justify-between items-center text-[10px] mono text-slate-500 pb-3 border-b border-slate-200/70">
                <span className="flex items-center gap-1.5 font-semibold text-sky-700">
                  <Camera className="w-3.5 h-3.5 text-sky-600" />
                  ADMITTED COURT PHOTOGRAPH
                </span>
                <span>{data.exhibit} • U.S. v. HOLMES</span>
              </div>

              <h4 className="font-semibold text-slate-900 text-sm sm:text-base">{data.title}</h4>

              <div className="rounded-2xl overflow-hidden border border-slate-200/90 bg-white shadow-inner">
                <img
                  src={imageBlobUrl}
                  alt={data.title}
                  className="w-full max-h-96 object-contain p-3 bg-slate-900/5"
                />
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50/90 border border-slate-200/70 text-xs sm:text-sm text-slate-700 leading-relaxed">
                {data.text}
              </div>

              <div className="text-[10px] mono text-slate-400 flex items-center justify-between pt-2 border-t border-slate-200/60">
                <span>Source: Blob Storage Asset</span>
                <span className="truncate max-w-[260px]">{imageBlobUrl}</span>
              </div>
            </div>
          ) : isAttachmentExhibit && data.attachment ? (
            /* 3. SPREADSHEET / FILE ATTACHMENT VIEW */
            <div className="glass-card rounded-2xl p-5 mb-5 border border-emerald-200/80 space-y-4">
              <div className="flex justify-between items-center text-[10px] mono text-emerald-800 pb-3 border-b border-emerald-100">
                <span className="flex items-center gap-1.5 font-semibold">
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                  ADMITTED SPREADSHEET / DATA EXHIBIT
                </span>
                <span className="uppercase font-bold">
                  {data.attachment.type || 'FILE'} • U.S. v. HOLMES
                </span>
              </div>

              <h4 className="font-semibold text-slate-900 text-sm sm:text-base">{data.title}</h4>

              {/* Forensic Summary Box */}
              <div className="p-4 rounded-xl bg-white border border-slate-200/90 space-y-1.5 shadow-xs">
                <div className="text-[10px] mono uppercase font-semibold text-slate-400">
                  Forensic Data Summary
                </div>
                <p className="text-xs sm:text-sm text-slate-800 leading-relaxed">
                  {data.text}
                </p>
              </div>

              {/* File Download Card */}
              <div className="flex items-center justify-between p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200/80 shadow-xs">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                    {isSpreadsheet ? (
                      <FileSpreadsheet className="w-5 h-5" />
                    ) : (
                      <Paperclip className="w-5 h-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                      {data.attachment.filename}
                    </div>
                    <div className="text-[11px] mono text-emerald-800">
                      {data.attachment.size ? `Size: ${data.attachment.size} • ` : ''}
                      Excel Workbook
                    </div>
                  </div>
                </div>

                <a
                  href={attachmentBlobUrl}
                  download={data.attachment.filename}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-mono font-medium transition-colors ml-3 shrink-0 shadow-xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </a>
              </div>
            </div>
          ) : isEmailExhibit ? (
            /* 4. EMAIL COMMUNICATION VIEW */
            <div className="bg-white rounded-2xl p-5 sm:p-6 mb-5 border border-slate-200/90 shadow-sm space-y-4">
              <div className="flex justify-between items-center text-[10px] mono text-slate-400 pb-3 border-b border-slate-100">
                <span className="flex items-center gap-1.5 font-semibold text-blue-700">
                  <Mail className="w-3.5 h-3.5 text-blue-600" />
                  ADMITTED EMAIL COMMUNICATION
                </span>
                <span>{data.exhibit} (p. {data.page})</span>
              </div>

              {/* Email Envelope Header */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/70 space-y-1.5 text-xs">
                <div className="flex items-baseline gap-2">
                  <span className="text-[10px] mono uppercase font-semibold text-slate-400 w-14 shrink-0">
                    Subject:
                  </span>
                  <span className="font-bold text-slate-900">{data.title}</span>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-[10px] mono uppercase font-semibold text-slate-400 w-14 shrink-0">
                    From:
                  </span>
                  <span className="font-medium text-slate-800">{data.from}</span>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-[10px] mono uppercase font-semibold text-slate-400 w-14 shrink-0">
                    To:
                  </span>
                  <span className="text-slate-700">
                    {recipients.length > 0 ? recipients.join('; ') : data.to}
                  </span>
                </div>
                {data.timestamp && (
                  <div className="flex items-baseline gap-2">
                    <span className="text-[10px] mono uppercase font-semibold text-slate-400 w-14 shrink-0">
                      Date:
                    </span>
                    <span className="mono text-[11px] text-slate-500">{data.timestamp}</span>
                  </div>
                )}
              </div>

              {/* Email Body / Excerpt */}
              <div className="space-y-1.5 pt-1">
                <span className="text-[10px] mono uppercase text-slate-400 font-semibold">
                  Key Admitted Email Excerpt (Page {data.page})
                </span>
                <div className="p-4 rounded-xl bg-white border border-slate-200/80 text-xs sm:text-sm text-slate-800 leading-relaxed border-l-4 border-l-indigo-500 shadow-sm whitespace-pre-wrap font-sans">
                  {data.body || data.text}
                </div>
              </div>

              {/* Linked Email Attachment if present (e.g. Trial Exh. 0143 email -> .xls attachment) */}
              {data.attachment && (
                <div className="pt-2">
                  <div className="text-[10px] mono uppercase text-slate-400 font-semibold mb-1.5">
                    Attached File in Email
                  </div>
                  <div className="flex items-center justify-between p-3 rounded-xl bg-emerald-50/60 border border-emerald-200/80">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 truncate">
                          {data.attachment.filename}
                        </div>
                        {data.attachment.size && (
                          <div className="text-[10px] mono text-slate-500">
                            {data.attachment.size}
                          </div>
                        )}
                      </div>
                    </div>
                    <a
                      href={attachmentBlobUrl}
                      download={data.attachment.filename}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-mono font-medium transition-colors ml-3 shrink-0"
                    >
                      <Download className="w-3 h-3" />
                      <span>Download</span>
                    </a>
                  </div>
                </div>
              )}

              <div className="text-[11px] text-slate-500 pt-3 border-t border-slate-200/60 leading-normal">
                Extracted from official trial email exhibit ({data.exhibit}, Page {data.page}). Open the raw PDF exhibit below to inspect the complete multi-page email chain and attachments.
              </div>
            </div>
          ) : isArticleExhibit ? (
            /* 5. PUBLISHED NEWS / PRESS ARTICLE VIEW */
            <div className="bg-white rounded-2xl p-6 mb-5 border border-amber-200/80 shadow-sm space-y-4">
              <div className="flex justify-between items-center text-[10px] mono text-amber-800 pb-3 border-b border-amber-100">
                <span className="flex items-center gap-1.5 font-semibold">
                  <Newspaper className="w-3.5 h-3.5 text-amber-600" />
                  PUBLISHED PRESS / MEDIA ARTICLE
                </span>
                <span>PUBLIC RECORD • {data.exhibit}</span>
              </div>

              <div>
                <h4 className="font-bold text-slate-900 text-base sm:text-lg leading-snug">
                  {data.title}
                </h4>
                <div className="text-[11px] mono text-slate-500 mt-1">
                  By {data.from} {data.timestamp ? `• ${data.timestamp}` : ''}
                </div>
              </div>

              <blockquote className="text-xs sm:text-sm text-slate-800 italic leading-relaxed p-4 rounded-xl bg-amber-50/50 border border-amber-200/70 border-l-4 border-l-amber-600">
                "{data.text}"
              </blockquote>

              <div className="text-[11px] text-slate-500 pt-2 border-t border-slate-100">
                Admitted media publication exhibit ({data.exhibit}) demonstrating public representations made regarding fingerstick blood testing technology.
              </div>
            </div>
          ) : isCellebriteChat ? (
            /* 6. AUTHENTIC iOS / SKYPE FORENSIC CHAT TRANSCRIPT VIEW */
            <div className="bg-white rounded-3xl p-5 mb-5 border border-slate-200/80 shadow-md flex flex-col space-y-4">
              {/* Mini iOS / Chat Nav Header */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <ActorAvatar name={chatCounterpart} size="sm" />
                  <div>
                    <div className="flex items-center gap-1 text-xs font-semibold text-slate-900">
                      <span>{getActorProfile(chatCounterpart).shortName}</span>
                      <ChevronRight className="w-3 h-3 text-slate-400" />
                    </div>
                    <span className="text-[10px] text-slate-400 font-medium">
                      {isSkypeChat
                        ? 'Skype • Forensic Extraction'
                        : 'iMessage • Cellebrite Extraction'}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-blue-600">
                  <Video className="w-4 h-4" />
                  <Phone className="w-3.5 h-3.5" />
                </div>
              </div>

              {/* Pivotal Quote Callout when viewing a multi-message session */}
              {chatMessages.length > 2 && data.text && (
                <div className="p-3 rounded-2xl bg-rose-50/70 border border-rose-200/70 text-xs space-y-1">
                  <div className="text-[10px] mono font-semibold text-rose-700 uppercase flex items-center gap-1">
                    <MessageSquare className="w-3 h-3" />
                    Anchor Exhibit Quote ({data.from})
                  </div>
                  <p className="text-slate-800 italic leading-snug">
                    "{cleanEvidenceQuote(data.text, 'imessage') || data.text}"
                  </p>
                </div>
              )}

              {/* Chat Messages Stream */}
              <div className="space-y-3 pt-1 max-h-[460px] overflow-y-auto px-1">
                {chatMessages.map((msg, idx) => {
                  const isSunny =
                    msg.from.includes('Sunny') || msg.from.includes('Balwani');
                  const isLast = idx === chatMessages.length - 1;
                  const isAnchorMsg =
                    chatMessages.length > 1 &&
                    Boolean(data.text) &&
                    msg.text === data.text;
                  const { date: msgDate, time: msgTime } = parseMessageTime(msg.display_time);
                  const prevMsg = idx > 0 ? chatMessages[idx - 1] : null;
                  const prevDate = prevMsg ? parseMessageTime(prevMsg.display_time).date : null;
                  const showDateHeader = Boolean(msgDate && (idx === 0 || msgDate !== prevDate));
                  const cleanedMsgText = cleanEvidenceQuote(msg.text, 'imessage') || msg.text;

                  return (
                    <React.Fragment key={`${msg.timestamp_utc}_${idx}`}>
                      {showDateHeader && (
                        <div className="flex justify-center my-2">
                          <span className="text-[11px] font-medium text-slate-500 bg-slate-100 border border-slate-200/60 px-3 py-0.5 rounded-full shadow-2xs">
                            {msgDate}
                          </span>
                        </div>
                      )}
                      <div
                        className={`flex flex-col relative ${
                          isSunny
                            ? 'items-start max-w-[88%]'
                            : 'items-end max-w-[88%] ml-auto'
                        }`}
                      >
                        <span className="text-[10px] mono text-slate-400 mb-0.5 px-1 flex items-center gap-1.5">
                          <span className="font-semibold text-slate-600">{msg.from.split(' ')[0]}</span>
                          <span className="text-slate-300">•</span>
                          <span>{msgTime || msgDate}</span>
                        </span>

                        {/* Authentic Bubble with Tail */}
                        <div
                          className={`relative p-3 text-[13.5px] leading-relaxed shadow-[0_1px_1px_rgba(0,0,0,0.05)] ${
                            isSunny
                              ? 'bubble-sunny text-slate-900 rounded-[18px] rounded-bl-[4px]'
                              : 'bubble-elizabeth text-white rounded-[18px] rounded-br-[4px]'
                          } ${
                            isAnchorMsg
                              ? 'ring-2 ring-amber-400 ring-offset-2'
                              : ''
                          }`}
                        >
                          {cleanedMsgText}

                          {/* Authentic Tail */}
                          {isSunny ? (
                            <svg
                              className="absolute -bottom-[0.5px] -left-[6px] w-[13px] h-[16px] pointer-events-none fill-[#e9e9eb]"
                              viewBox="0 0 14 17"
                            >
                              <path d="M14 0 C14 8 10 14 0 16 C7 16 13 14 14 17 Z" />
                            </svg>
                          ) : (
                            <svg
                              className="absolute -bottom-[0.5px] -right-[6px] w-[13px] h-[16px] pointer-events-none fill-[#007aff]"
                              viewBox="0 0 14 17"
                            >
                              <path d="M0 0 C0 8 4 14 14 16 C7 16 1 14 0 17 Z" />
                            </svg>
                          )}
                        </div>

                        {!isSunny && isLast && (
                          <span className="text-[10px] text-slate-400 pr-1 pt-0.5">
                            Delivered
                          </span>
                        )}
                      </div>
                    </React.Fragment>
                  );
                })}
              </div>

              <div className="text-[11px] text-slate-400 pt-3 border-t border-slate-100 flex items-center justify-between mono">
                <span>
                  {isSkypeChat
                    ? 'Skype Forensic Database Extract'
                    : 'Cellebrite Physical Extraction'}
                </span>
                <span>U.S. v. HOLMES</span>
              </div>
            </div>
          ) : (
            /* 7. STANDALONE COURT DOCUMENT / REPORT VIEW */
            <div className="glass-card rounded-2xl p-6 mb-5 border border-white/90 space-y-4">
              <div className="flex justify-between items-center text-[10px] mono text-slate-400 pb-3 border-b border-slate-200/70">
                <span className="flex items-center gap-1.5 font-semibold text-emerald-700">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  OFFICIAL COURT DOCUMENT ADMISSION
                </span>
                <span>U.S. v. HOLMES</span>
              </div>

              <h4 className="font-semibold text-slate-900 text-sm sm:text-base">
                {data.title}
              </h4>

              <div className="p-4 rounded-xl bg-white border border-slate-200/80 border-l-4 border-l-emerald-500 text-xs sm:text-sm text-slate-800 italic leading-relaxed shadow-sm">
                "{data.text}"
              </div>

              <div className="text-[11px] text-slate-500 pt-3 border-t border-slate-200/60 leading-normal">
                Direct documentary evidence extracted from {data.exhibit} (Page {data.page}). Verified against primary courtroom records.
              </div>
            </div>
          )}
        </div>

        {/* Bottom Action Footer (Contextual to Evidence Type) */}
        {!isPhotoExhibit && (
          <div className="pt-4 border-t border-slate-200/70 space-y-2">
            {isAudioExhibit ? (
              <>
                <a
                  href={blobAudioUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-3 px-4 rounded-xl bg-purple-700 text-white text-xs mono font-medium flex items-center justify-center gap-2 hover:bg-purple-800 transition-colors shadow-sm"
                >
                  <span>OPEN RAW AUDIO IN BLOB STORAGE</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <a
                  href={blobPdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 px-4 rounded-xl bg-slate-100 text-slate-700 text-xs mono font-medium flex items-center justify-center gap-2 hover:bg-slate-200 transition-colors border border-slate-200"
                >
                  <span>OPEN TRANSCRIPT PDF</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                <p className="text-[10px] text-slate-400 mono text-center mt-2 truncate">
                  Target blob URL: {blobAudioUrl}
                </p>
              </>
            ) : isAttachmentExhibit && data.attachment ? (
              <>
                <a
                  href={attachmentBlobUrl}
                  download={data.attachment.filename}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-3.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs mono font-medium flex items-center justify-center gap-2 transition-colors shadow-sm"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>DOWNLOAD RAW ATTACHMENT ({data.attachment.filename})</span>
                </a>
                <p className="text-[10px] text-slate-400 mono text-center mt-2 truncate">
                  Target blob URL: {attachmentBlobUrl}
                </p>
              </>
            ) : (
              <>
                {data.attachment && (
                  <a
                    href={attachmentBlobUrl}
                    download={data.attachment.filename}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-3 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs mono font-medium flex items-center justify-center gap-2 transition-colors shadow-sm"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>DOWNLOAD EMAIL ATTACHMENT ({data.attachment.filename})</span>
                  </a>
                )}
                <a
                  href={blobPdfUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-3.5 px-4 rounded-xl bg-slate-900 text-white text-xs mono font-medium flex items-center justify-center gap-2 hover:bg-slate-800 transition-colors shadow-sm"
                >
                  <span>OPEN RAW EXHIBIT PDF (PAGE {data.page})</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <p className="text-[10px] text-slate-400 mono text-center mt-2 truncate">
                  Target blob URL: {blobPdfUrl}
                </p>
              </>
            )}
          </div>
        )}
      </aside>
    </div>
  );
};
