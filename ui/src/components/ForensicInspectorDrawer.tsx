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
  Info,
} from 'lucide-react';
import { ActorAvatar, getActorProfile } from './ActorAvatar';
import { InvolvedCustodiansCard } from './InvolvedCustodiansCard';
export { InvolvedCustodiansCard } from './InvolvedCustodiansCard';
import { ExhibitMetadataCard } from './ExhibitMetadataCard';
export { ExhibitMetadataCard } from './ExhibitMetadataCard';
import {
  parseTranscriptTurns,
  resolveBlobUrls,
  filterDisplayTags,
  formatTagLabel,
  cleanEvidenceQuote,
} from '../utils/formatters';
import { DEFAULT_BLOB_BASE_URL, resolveBlobUrl } from '../utils/blob';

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
  const hasTranscriptPdf = isAudioExhibit && Boolean(data.exhibit.includes('1348') || data.exhibit.includes('1349'));
  const isDeliberationReplay = isAudioExhibit && (data.exhibit.startsWith('Trial Exh. 1348-') || data.exhibit === 'Trial Exh. 1349-1');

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

  const primaryDownloadUrl =
    isAttachmentExhibit && data.attachment && attachmentBlobUrl
      ? attachmentBlobUrl
      : isAudioExhibit && blobAudioUrl
      ? blobAudioUrl
      : isPhotoExhibit && imageBlobUrl
      ? imageBlobUrl
      : blobPdfUrl;

  const primaryDownloadFilename =
    isAttachmentExhibit && data.attachment?.filename
      ? data.attachment.filename
      : isAudioExhibit
      ? data.audio_file || `${data.exhibit}.wav`
      : isPhotoExhibit && imageBlobUrl
      ? imageBlobUrl.split('/').pop() || `${data.exhibit}.pdf`
      : `${data.exhibit}.pdf`;

  const primaryDownloadLabel =
    isAttachmentExhibit
      ? `DOWNLOAD ATTACHMENT (${data.attachment?.filename || data.exhibit})`
      : isAudioExhibit
      ? `DOWNLOAD RAW AUDIO (${data.exhibit})`
      : isPhotoExhibit
      ? `DOWNLOAD PHOTO EVIDENCE (${data.exhibit})`
      : `DOWNLOAD EXHIBIT (${data.exhibit})`;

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

  const isSenderSunny = Boolean(
    data.from && (data.from.includes('Sunny') || data.from.includes('Balwani'))
  );

  const chatCounterpart =
    recipients.find((r) => {
      const isR = r.includes('Sunny') || r.includes('Balwani');
      return isSenderSunny ? !isR : isR;
    }) ||
    recipients.find((r) => r !== data.from) ||
    (isSenderSunny ? 'Elizabeth Holmes' : 'Sunny Balwani');

  const trackInfo = data.track ? TRACK_META[data.track] : null;

  const isSpreadsheet =
    data.attachment?.type === 'xls' ||
    data.attachment?.type === 'xlsx' ||
    data.attachment?.type === 'xlsm';

  const formatLabel = isAudioExhibit
    ? 'Audio Recording (.WAV)'
    : isPhotoExhibit
    ? 'Court Photograph (PDF w/ Image)'
    : isAttachmentExhibit
    ? `Spreadsheet (${data.attachment?.type?.toUpperCase() || 'XLS'})`
    : isEmailExhibit
    ? 'Email Communication'
    : isArticleExhibit
    ? 'Published Media Article'
    : isCellebriteChat
    ? isSkypeChat
      ? 'Skype Forensic Extraction'
      : 'Cellebrite iMessage Extraction'
    : `Court Document (Page ${data.page})`;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden ios-font">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-slate-900/25 dark:bg-black/60 backdrop-blur-sm transition-opacity"
      />

      <aside data-lenis-prevent className="fixed inset-y-0 right-0 w-full max-w-xl glass-panel border-l border-white/80 dark:border-zinc-800 p-4 sm:p-7 flex flex-col justify-between shadow-2xl overflow-y-auto overscroll-contain animate-in slide-in-from-right duration-200">
        <div>
          {/* Top Header */}
          <div className="flex items-center justify-between pb-4 border-b border-slate-200/70 dark:border-zinc-800 mb-5">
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
              <h3 className="font-semibold text-slate-900 dark:text-zinc-100 text-sm mono">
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
              className="text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 p-1.5 rounded-full glass-card border border-white/90 dark:border-zinc-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Top Download Action Bar (positioned at top left of details) */}
          <div className="flex items-center justify-between gap-3 mb-5">
            <a
              href={primaryDownloadUrl}
              download={primaryDownloadFilename}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Download exhibit ${data.exhibit}`}
              title={`Download exhibit (${data.exhibit})`}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs mono font-semibold shadow-xs hover:shadow-md transition-all cursor-pointer group"
            >
              <Download className="w-4 h-4 text-emerald-400 group-hover:scale-110 transition-transform shrink-0" />
              <span>{primaryDownloadLabel}</span>
            </a>
            {data.page ? (
              <span className="text-xs mono text-slate-500 font-medium hidden sm:inline">
                Page {data.page}
              </span>
            ) : null}
          </div>

          {/* Exhibit Metadata Grid (Collapsible, renders closed initially) */}
          <ExhibitMetadataCard
            key={data.exhibit || data.title}
            exhibit={data.exhibit}
            track={data.track}
            formatLabel={formatLabel}
            bates={data.bates}
            page={data.page}
            isSession={data.is_session}
            messageCount={data.message_count}
            audioFile={data.audio_file}
            audioDuration={data.audio_duration}
            timestamp={data.timestamp}
            tags={displayTags}
            defaultOpen={false}
          />

          {/* Involved Custodians Profile Cards (Collapsible, renders closed initially) */}
          <InvolvedCustodiansCard
            key={data.exhibit || data.title}
            from={data.from}
            recipients={recipients}
            defaultOpen={false}
          />

          {/* =========================================================
              EVIDENCE TYPE-SPECIFIC BODY RENDERERS
             ========================================================= */}

          {/* 1. AUDIO EXHIBIT VIEW */}
          {isAudioExhibit ? (
            <div className="glass-card rounded-2xl p-5 mb-5 border border-purple-200/80 dark:border-purple-900/60 space-y-4">
              <div className="flex justify-between items-center text-[10px] mono text-purple-700 dark:text-purple-300 pb-3 border-b border-purple-100 dark:border-purple-900/60 gap-2">
                <a
                  href={blobAudioUrl}
                  download={data.audio_file || `${data.exhibit}.wav`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Download raw audio ${data.exhibit}`}
                  title={`Download raw audio (${data.exhibit})`}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-purple-100/80 hover:bg-purple-200/80 text-purple-900 border border-purple-200 dark:bg-purple-950/80 dark:hover:bg-purple-900/80 dark:text-purple-200 dark:border-purple-800 font-bold transition-all shadow-2xs group cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-purple-700 dark:text-purple-300 group-hover:scale-110 transition-transform shrink-0" />
                  <span>{`DOWNLOAD AUDIO (${data.exhibit})`}</span>
                </a>
                <span>U.S. v. HOLMES</span>
              </div>

              <h4 className="font-semibold text-slate-900 dark:text-zinc-100 text-sm">{data.title}</h4>

              {isDeliberationReplay && (
                <div className="p-3 rounded-xl bg-amber-50/90 dark:bg-amber-950/60 border border-amber-200/80 dark:border-amber-900/60 text-amber-900 dark:text-amber-200 text-xs flex items-start gap-2.5">
                  <Sparkles className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                  <div className="leading-snug">
                    <span className="font-semibold">Jury Deliberation Replay:</span> On Dec 23, 2021, the jury sent a note specifically requesting replay of Trial Exhibits 1348 and 1349 (Dec 20, 2013 Investor Update Call).
                  </div>
                </div>
              )}

              <div className="p-4 rounded-2xl bg-purple-50/80 dark:bg-purple-950/50 border border-purple-200/70 dark:border-purple-900/50 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-purple-950 dark:text-purple-200 flex items-center gap-1.5">
                    <Volume2 className="w-4 h-4 text-purple-700" />
                    Audio Track Player
                  </span>
                  <span className="mono text-[10px] text-purple-700 dark:text-purple-200 bg-white/80 dark:bg-purple-900/60 px-2 py-0.5 rounded border border-purple-200 dark:border-purple-800 truncate max-w-[140px] sm:max-w-[200px]">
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
                  <div className="flex items-start gap-2 text-[11px] text-purple-900 dark:text-purple-200 bg-white/90 dark:bg-purple-950/80 p-2.5 rounded-xl border border-purple-200/80 dark:border-purple-900 leading-snug">
                    <Info className="w-3.5 h-3.5 text-purple-600 shrink-0 mt-0.5" />
                    <span>
                      Audio stream could not be decoded in this browser or is currently buffering. You can open the raw audio directly from storage, or review the complete verbatim transcript below.
                    </span>
                  </div>
                )}

                <div className="text-[10px] mono text-slate-500 dark:text-zinc-400 bg-white/80 dark:bg-purple-950/60 p-2 rounded-xl border border-purple-100 dark:border-purple-900 truncate">
                  <span className="text-slate-400">Blob target: </span>
                  <span className="text-purple-900 dark:text-purple-300">{blobAudioUrl}</span>
                </div>
              </div>

              {data.topics && data.topics.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <span className="text-[10px] mono uppercase text-slate-400 dark:text-zinc-500 font-semibold">
                    Key Topics Discussed
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {data.topics.map((t, idx) => (
                      <span
                        key={idx}
                        className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 border border-slate-200/70 dark:border-zinc-700 font-medium"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-1.5 pt-1">
                <span className="text-[10px] mono uppercase text-slate-400 dark:text-zinc-500 font-semibold">
                  Key Representation Excerpt
                </span>
                <p className="text-xs sm:text-sm text-slate-800 dark:text-zinc-200 italic leading-relaxed pl-3.5 border-l-2 border-purple-500 bg-purple-50/40 dark:bg-purple-950/30 p-2.5 rounded-r-xl">
                  "{data.text}"
                </p>
              </div>

              {/* Structured Verbatim Transcript with Speaker Turns */}
              {transcriptTurns.length > 0 && (
                <div className="space-y-2.5 pt-1">
                  <div className="flex items-center justify-between text-xs font-semibold mono text-slate-700 dark:text-zinc-300 pb-1.5 border-b border-slate-200/70 dark:border-zinc-800">
                    <span className="flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-slate-500" />
                      VERBATIM COURT TRANSCRIPT
                    </span>
                    <span className="text-[10px] text-slate-400 dark:text-zinc-500 font-normal">
                      {transcriptTurns.length}{' '}
                      {transcriptTurns.length === 1 ? 'Speaker Segment' : 'Speaker Turns'}
                    </span>
                  </div>
                  <div data-lenis-prevent className="max-h-96 overflow-y-auto overflow-x-hidden p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 space-y-4 shadow-inner">
                    {transcriptTurns.map((turn, tIdx) => {
                      const spProf = getActorProfile(turn.speaker);
                      return (
                        <div
                          key={tIdx}
                          className="space-y-2 pb-3 last:pb-0 border-b last:border-b-0 border-slate-100 dark:border-zinc-800"
                        >
                          <div className="flex items-center gap-2">
                            <ActorAvatar name={turn.speaker} size="xs" />
                            <span className="text-xs font-bold text-slate-900 dark:text-zinc-100">
                              {spProf.shortName}
                            </span>
                            <span className="text-[10px] mono text-slate-400 dark:text-zinc-500">
                              • {spProf.role}
                            </span>
                          </div>
                          <div className="space-y-2 pl-8">
                            {turn.paragraphs.map((para, pIdx) => (
                              <p
                                key={pIdx}
                                className="text-xs sm:text-[13px] leading-relaxed text-slate-800 dark:text-zinc-200 font-sans"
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
            <div className="glass-card rounded-2xl p-5 mb-5 border border-white/90 dark:border-zinc-800 space-y-4">
              <div className="flex justify-between items-center text-[10px] mono text-slate-500 dark:text-zinc-400 pb-3 border-b border-slate-200/70 dark:border-zinc-800 gap-2">
                <a
                  href={imageBlobUrl || blobPdfUrl}
                  download={imageBlobUrl ? imageBlobUrl.split('/').pop() : `${data.exhibit}.pdf`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Download photo exhibit ${data.exhibit}`}
                  title={`Download photo exhibit (${data.exhibit})`}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100/80 text-sky-800 border border-sky-200/80 dark:bg-sky-950/70 dark:hover:bg-sky-900/80 dark:text-sky-300 dark:border-sky-800/80 font-bold transition-all shadow-2xs group cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 group-hover:scale-110 transition-transform shrink-0" />
                  <span>{`DOWNLOAD PHOTO (${data.exhibit})`}</span>
                </a>
                <span>{data.exhibit} • U.S. v. HOLMES</span>
              </div>

              <h4 className="font-semibold text-slate-900 dark:text-zinc-100 text-sm sm:text-base">{data.title}</h4>

              <div className="rounded-2xl overflow-hidden border border-slate-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-inner">
                <img
                  src={imageBlobUrl}
                  alt={data.title}
                  className="w-full max-h-96 object-contain p-3 bg-slate-900/5"
                />
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50/90 dark:bg-zinc-900/90 border border-slate-200/70 dark:border-zinc-800 text-xs sm:text-sm text-slate-700 dark:text-zinc-300 leading-relaxed">
                {data.text}
              </div>

              <div className="text-[10px] mono text-slate-400 dark:text-zinc-500 flex items-center justify-between pt-2 border-t border-slate-200/60 dark:border-zinc-800">
                <span>Source: Blob Storage Asset</span>
                <span className="truncate max-w-[180px] sm:max-w-[260px]">{imageBlobUrl}</span>
              </div>
            </div>
          ) : isAttachmentExhibit && data.attachment ? (
            /* 3. SPREADSHEET / FILE ATTACHMENT VIEW */
            <div className="glass-card rounded-2xl p-5 mb-5 border border-emerald-200/80 dark:border-emerald-900/60 space-y-4">
              <div className="flex justify-between items-center text-[10px] mono text-emerald-800 dark:text-emerald-300 pb-3 border-b border-emerald-100 dark:border-emerald-900/60 gap-2">
                <a
                  href={attachmentBlobUrl}
                  download={data.attachment.filename}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Download spreadsheet ${data.attachment.filename}`}
                  title={`Download spreadsheet (${data.attachment.filename})`}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-100/80 hover:bg-emerald-200/80 text-emerald-950 border border-emerald-300 dark:bg-emerald-950/70 dark:hover:bg-emerald-900/80 dark:text-emerald-200 dark:border-emerald-800 font-bold transition-all shadow-2xs group cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300 group-hover:scale-110 transition-transform shrink-0" />
                  <span>{`DOWNLOAD SPREADSHEET (${data.attachment.filename})`}</span>
                </a>
                <span className="uppercase font-bold">
                  {data.attachment.type || 'FILE'} • U.S. v. HOLMES
                </span>
              </div>

              <h4 className="font-semibold text-slate-900 dark:text-zinc-100 text-sm sm:text-base">{data.title}</h4>

              {/* Forensic Summary Box */}
              <div className="p-4 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200/90 dark:border-zinc-800 space-y-1.5 shadow-xs">
                <div className="text-[10px] mono uppercase font-semibold text-slate-400">
                  Forensic Data Summary
                </div>
                <p className="text-xs sm:text-sm text-slate-800 dark:text-zinc-200 leading-relaxed">
                  {data.text}
                </p>
              </div>

              {/* File Download Card */}
              <div className="flex items-center justify-between p-4 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-900/60 shadow-xs">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                    {isSpreadsheet ? (
                      <FileSpreadsheet className="w-5 h-5" />
                    ) : (
                      <Paperclip className="w-5 h-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-zinc-100 truncate">
                      {data.attachment.filename}
                    </div>
                    <div className="text-[11px] mono text-emerald-800 dark:text-emerald-300">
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
            <div className="bg-white dark:bg-zinc-900 rounded-2xl p-5 sm:p-6 mb-5 border border-slate-200/90 dark:border-zinc-800 shadow-sm space-y-4">
              <div className="flex justify-between items-center text-[10px] mono text-slate-400 dark:text-zinc-500 pb-3 border-b border-slate-100 dark:border-zinc-800 gap-2">
                <a
                  href={blobPdfUrl}
                  download={`${data.exhibit}.pdf`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Download email exhibit ${data.exhibit}`}
                  title={`Download email exhibit PDF (${data.exhibit})`}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100/80 text-blue-900 border border-blue-200 dark:bg-blue-950/70 dark:hover:bg-blue-900/80 dark:text-blue-200 dark:border-blue-800 font-bold transition-all shadow-2xs group cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 group-hover:scale-110 transition-transform shrink-0" />
                  <span>{`DOWNLOAD EMAIL EXHIBIT (${data.exhibit})`}</span>
                </a>
                <span>{data.exhibit} (p. {data.page})</span>
              </div>

              {/* Email Envelope Header */}
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200/70 dark:border-zinc-800 space-y-1.5 text-xs">
                <div className="flex items-baseline gap-2">
                  <span className="text-[10px] mono uppercase font-semibold text-slate-400 w-14 shrink-0">
                    Subject:
                  </span>
                  <span className="font-bold text-slate-900 dark:text-zinc-100">{data.title}</span>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-[10px] mono uppercase font-semibold text-slate-400 w-14 shrink-0">
                    From:
                  </span>
                  <span className="font-medium text-slate-800 dark:text-zinc-200">{data.from}</span>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-[10px] mono uppercase font-semibold text-slate-400 w-14 shrink-0">
                    To:
                  </span>
                  <span className="text-slate-700 dark:text-zinc-300">
                    {recipients.length > 0 ? recipients.join('; ') : data.to}
                  </span>
                </div>
                {data.timestamp && (
                  <div className="flex items-baseline gap-2">
                    <span className="text-[10px] mono uppercase font-semibold text-slate-400 w-14 shrink-0">
                      Date:
                    </span>
                    <span className="mono text-[11px] text-slate-500 dark:text-zinc-400">{data.timestamp}</span>
                  </div>
                )}
              </div>

              {/* Email Body / Excerpt */}
              <div className="space-y-1.5 pt-1">
                <span className="text-[10px] mono uppercase text-slate-400 dark:text-zinc-500 font-semibold">
                  Key Admitted Email Excerpt (Page {data.page})
                </span>
                <div className="p-4 rounded-xl bg-white dark:bg-zinc-950 border border-slate-200/80 dark:border-zinc-800 text-xs sm:text-sm text-slate-800 dark:text-zinc-200 leading-relaxed border-l-4 border-l-indigo-500 shadow-sm whitespace-pre-wrap font-sans">
                  {data.body || data.text}
                </div>
              </div>

              {/* Linked Email Attachment if present (e.g. Trial Exh. 0143 email -> .xls attachment) */}
              {data.attachment && (
                <div className="pt-2">
                  <div className="text-[10px] mono uppercase text-slate-400 font-semibold mb-1.5">
                    Attached File in Email
                  </div>
                  <div className="flex items-center justify-between p-3 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-900/60">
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

              <div className="text-[11px] text-slate-500 dark:text-zinc-400 pt-3 border-t border-slate-200/60 dark:border-zinc-800 leading-normal">
                Extracted from official trial email exhibit ({data.exhibit}, Page {data.page}). Open the raw PDF exhibit below to inspect the complete multi-page email chain and attachments.
              </div>
            </div>
          ) : isArticleExhibit ? (
            /* 5. PUBLISHED NEWS / PRESS ARTICLE VIEW */
            <div className="bg-white dark:bg-zinc-900 rounded-2xl p-6 mb-5 border border-amber-200/80 dark:border-amber-900/60 shadow-sm space-y-4">
              <div className="flex justify-between items-center text-[10px] mono text-amber-800 dark:text-amber-300 pb-3 border-b border-amber-100 dark:border-amber-900/60 gap-2">
                <a
                  href={blobPdfUrl}
                  download={`${data.exhibit}.pdf`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Download press article exhibit ${data.exhibit}`}
                  title={`Download press exhibit PDF (${data.exhibit})`}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-100/80 hover:bg-amber-200/80 text-amber-950 border border-amber-300 dark:bg-amber-950/70 dark:hover:bg-amber-900/80 dark:text-amber-200 dark:border-amber-800 font-bold transition-all shadow-2xs group cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300 group-hover:scale-110 transition-transform shrink-0" />
                  <span>{`DOWNLOAD PRESS EXHIBIT (${data.exhibit})`}</span>
                </a>
                <span>PUBLIC RECORD • {data.exhibit}</span>
              </div>

              <div>
                <h4 className="font-bold text-slate-900 dark:text-zinc-100 text-base sm:text-lg leading-snug">
                  {data.title}
                </h4>
                <div className="text-[11px] mono text-slate-500 dark:text-zinc-400 mt-1">
                  By {data.from} {data.timestamp ? `• ${data.timestamp}` : ''}
                </div>
              </div>

              <blockquote className="text-xs sm:text-sm text-slate-800 dark:text-zinc-200 italic leading-relaxed p-4 rounded-xl bg-amber-50/50 dark:bg-amber-950/40 border border-amber-200/70 dark:border-amber-900/60 border-l-4 border-l-amber-600">
                "{data.text}"
              </blockquote>

              <div className="text-[11px] text-slate-500 dark:text-zinc-400 pt-2 border-t border-slate-100 dark:border-zinc-800">
                Admitted media publication exhibit ({data.exhibit}) demonstrating public representations made regarding fingerstick blood testing technology.
              </div>
            </div>
          ) : isCellebriteChat ? (
            /* 6. AUTHENTIC iOS / SKYPE FORENSIC CHAT TRANSCRIPT VIEW */
            <div className="bg-white dark:bg-zinc-900 rounded-3xl p-5 mb-5 border border-slate-200/80 dark:border-zinc-800 shadow-md flex flex-col space-y-4 overflow-hidden">
              {/* Mini iOS / Chat Nav Header */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-zinc-800">
                <div className="flex items-center gap-2.5">
                  <ActorAvatar name={chatCounterpart} size="sm" />
                  <div>
                    <div className="flex items-center gap-1 text-xs font-semibold text-slate-900 dark:text-zinc-100">
                      <span>{getActorProfile(chatCounterpart).shortName}</span>
                      <ChevronRight className="w-3 h-3 text-slate-400" />
                    </div>
                    <span className="text-[10px] text-slate-400 dark:text-zinc-500 font-medium">
                      {isSkypeChat
                        ? 'Skype • Forensic Extraction'
                        : 'iMessage • Cellebrite Extraction'}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-blue-600">
                  <a
                    href={blobPdfUrl}
                    download={`${data.exhibit}.pdf`}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Download chat exhibit ${data.exhibit}`}
                    title={`Download exhibit ${data.exhibit} (PDF)`}
                    className="p-1 hover:bg-slate-100 rounded-full text-slate-500 hover:text-slate-800 transition-colors"
                  >
                    <Download className="w-4 h-4" />
                  </a>
                  <Video className="w-4 h-4" />
                  <Phone className="w-3.5 h-3.5" />
                </div>
              </div>

              {/* Chat Messages Stream (no horizontal side scroll) */}
              <div className="space-y-3 pt-1 max-h-[60vh] sm:max-h-[460px] overflow-y-auto overflow-x-hidden px-2 overscroll-x-contain">
                {chatMessages.map((msg, idx) => {
                  const isMsgSunny =
                    msg.from.includes('Sunny') || msg.from.includes('Balwani');
                  const isOutgoing = isSenderSunny ? isMsgSunny : !isMsgSunny;
                  const isLast = idx === chatMessages.length - 1;
                  const { date: msgDate, time: msgTime } = parseMessageTime(msg.display_time);
                  const prevMsg = idx > 0 ? chatMessages[idx - 1] : null;
                  const prevDate = prevMsg ? parseMessageTime(prevMsg.display_time).date : null;
                  const showDateHeader = Boolean(msgDate && (idx === 0 || msgDate !== prevDate));
                  const cleanedMsgText = cleanEvidenceQuote(msg.text, 'imessage') || msg.text;

                  return (
                    <React.Fragment key={`${msg.timestamp_utc}_${idx}`}>
                      {showDateHeader && (
                        <div className="flex justify-center my-2">
                          <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 bg-slate-100 dark:bg-zinc-800 border border-slate-200/60 dark:border-zinc-700 px-3 py-0.5 rounded-full shadow-2xs">
                            {msgDate}
                          </span>
                        </div>
                      )}
                      <div
                        className={`flex flex-col relative max-w-[85%] ${
                          isOutgoing
                            ? 'items-end ml-auto'
                            : 'items-start'
                        }`}
                      >
                        <span className="text-[10px] mono text-slate-400 dark:text-zinc-500 mb-0.5 px-1 flex items-center gap-1.5">
                          <span className="font-semibold text-slate-600 dark:text-zinc-300">{msg.from.split(' ')[0]}</span>
                          <span className="text-slate-300">•</span>
                          <span>{msgTime || msgDate}</span>
                        </span>

                        {/* Authentic Bubble with Tail */}
                        <div
                          className={`relative p-3 text-[13.5px] leading-relaxed shadow-[0_1px_1px_rgba(0,0,0,0.05)] break-words [overflow-wrap:anywhere] ${
                            isOutgoing
                              ? 'bubble-elizabeth text-white rounded-[18px] rounded-br-[4px]'
                              : 'bubble-sunny text-slate-900 rounded-[18px] rounded-bl-[4px]'
                          }`}
                        >
                          {cleanedMsgText}

                          {/* Authentic Tail */}
                          {isOutgoing ? (
                            <svg
                              className="absolute -bottom-[0.5px] -right-[5px] w-[13px] h-[16px] pointer-events-none fill-[#007aff]"
                              viewBox="0 0 14 17"
                            >
                              <path d="M0 0 C0 8 4 14 14 16 C7 16 1 14 0 17 Z" />
                            </svg>
                          ) : (
                            <svg
                              className="absolute -bottom-[0.5px] -left-[5px] w-[13px] h-[16px] pointer-events-none fill-[#e9e9eb] dark:fill-[#334155]"
                              viewBox="0 0 14 17"
                            >
                              <path d="M14 0 C14 8 10 14 0 16 C7 16 13 14 14 17 Z" />
                            </svg>
                          )}
                        </div>

                        {isOutgoing && isLast && (
                          <span className="text-[10px] text-slate-400 dark:text-zinc-500 pr-1 pt-0.5">
                            Delivered
                          </span>
                        )}
                      </div>
                    </React.Fragment>
                  );
                })}
              </div>

              <div className="text-[11px] text-slate-400 dark:text-zinc-500 pt-3 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between mono">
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
              <div className="flex justify-between items-center text-[10px] mono text-slate-400 pb-3 border-b border-slate-200/70 gap-2">
                <a
                  href={blobPdfUrl}
                  download={`${data.exhibit}.pdf`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Download official court exhibit ${data.exhibit}`}
                  title={`Download exhibit ${data.exhibit} (PDF)`}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100/90 text-emerald-800 border border-emerald-200/80 font-bold transition-all shadow-2xs group cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-600 group-hover:scale-110 transition-transform shrink-0" />
                  <span>{`DOWNLOAD EXHIBIT (${data.exhibit})`}</span>
                </a>
                <span>U.S. v. HOLMES</span>
              </div>

              <h4 className="font-semibold text-slate-900 text-sm sm:text-base">
                {data.title}
              </h4>

              <div className="p-4 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 border-l-4 border-l-emerald-500 text-xs sm:text-sm text-slate-800 dark:text-zinc-200 italic leading-relaxed shadow-sm">
                "{data.text}"
              </div>

              <div className="text-[11px] text-slate-500 dark:text-zinc-400 pt-3 border-t border-slate-200/60 dark:border-zinc-800 leading-normal">
                Direct documentary evidence extracted from {data.exhibit} (Page {data.page}). Verified against primary courtroom records.
              </div>
            </div>
          )}
        </div>

        {/* Bottom Action Footer (Contextual to Evidence Type) */}
        {!isPhotoExhibit && (
          <div className="pt-4 border-t border-slate-200/70 dark:border-zinc-800 space-y-2">
            {isAudioExhibit ? (
              <>
                <a
                  href={blobAudioUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-3 px-4 rounded-xl bg-purple-700 text-white text-xs mono font-medium flex items-center justify-center gap-2 hover:bg-purple-800 transition-colors shadow-sm"
                >
                  <span>OPEN RAW AUDIO</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                {hasTranscriptPdf && (
                  <a
                    href={blobPdfUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 dark:text-zinc-200 dark:border-zinc-700 text-xs mono font-medium flex items-center justify-center gap-2 transition-colors border"
                  >
                    <span>OPEN TRANSCRIPT PDF</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                <p className="text-[10px] text-slate-400 dark:text-zinc-500 mono text-center mt-2 truncate">
                  Exhibit URL: {blobAudioUrl}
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
                <p className="text-[10px] text-slate-400 dark:text-zinc-500 mono text-center mt-2 truncate">
                  Exhibit URL: {attachmentBlobUrl}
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
                  className="w-full py-3.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white dark:bg-zinc-100 dark:hover:bg-zinc-200 dark:text-zinc-900 text-xs mono font-medium flex items-center justify-center gap-2 transition-colors shadow-sm"
                >
                  <span>OPEN RAW EXHIBIT PDF (PAGE {data.page})</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <p className="text-[10px] text-slate-400 dark:text-zinc-500 mono text-center mt-2 truncate">
                  Exhibit URL: {blobPdfUrl}
                </p>
              </>
            )}
          </div>
        )}
      </aside>
    </div>
  );
};
