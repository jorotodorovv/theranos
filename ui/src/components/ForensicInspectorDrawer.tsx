import React from 'react';
import type { SessionMessage, EvidenceAttachment } from '../types';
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
} from 'lucide-react';
import { ActorAvatar, getActorProfile } from './ActorAvatar';
import { DEFAULT_BLOB_BASE_URL, resolveBlobUrl } from '../utils/blob';

export interface SelectedInspectorData {
  exhibit: string;
  page: number;
  title: string;
  text: string;
  from: string;
  to: string;
  messages?: SessionMessage[];
  timestamp?: string;
  blobBaseUrl?: string;
  channel?: string;
  audio_file?: string;
  audio_url?: string;
  transcript?: string;
  topics?: string[];
  image?: string;
  attachment?: EvidenceAttachment;
}

interface ForensicInspectorDrawerProps {
  data: SelectedInspectorData | null;
  onClose: () => void;
  blobBaseUrl?: string;
}

export const ForensicInspectorDrawer: React.FC<ForensicInspectorDrawerProps> = ({
  data,
  onClose,
  blobBaseUrl = DEFAULT_BLOB_BASE_URL,
}) => {
  if (!data) return null;

  const base = data.blobBaseUrl || blobBaseUrl;

  // Determine exact evidence category
  const isAudioExhibit =
    data.channel === 'audio' ||
    Boolean(data.audio_file) ||
    data.exhibit.includes('1348') ||
    data.exhibit.includes('1349');

  const isPhotoExhibit = Boolean(data.image);
  const isCellebriteChat = !isAudioExhibit && !isPhotoExhibit && data.channel === 'imessage';
  const isEmailExhibit = !isAudioExhibit && !isPhotoExhibit && data.channel === 'email';
  const isArticleExhibit = !isAudioExhibit && !isPhotoExhibit && data.channel === 'news';
  const isAttachmentExhibit =
    !isAudioExhibit && !isPhotoExhibit && data.channel === 'document' && Boolean(data.attachment);

  // Resolve Blob URLs
  const blobPdfUrl = resolveBlobUrl(
    `${encodeURIComponent(data.exhibit)}.pdf#page=${data.page}`,
    base
  );
  const blobAudioUrl = data.audio_file
    ? resolveBlobUrl(`audio/${encodeURIComponent(data.audio_file)}`, base)
    : data.audio_url
    ? resolveBlobUrl(data.audio_url, base)
    : '';
  const attachmentBlobUrl = data.attachment?.url
    ? resolveBlobUrl(data.attachment.url, base)
    : '';
  const imageBlobUrl = data.image ? resolveBlobUrl(data.image, base) : '';

  const senderProfile = getActorProfile(data.from);
  const recipients = data.to ? data.to.split(',').map((s) => s.trim()).filter(Boolean) : [];

  const isSpreadsheet =
    data.attachment?.type === 'xls' ||
    data.attachment?.type === 'xlsx' ||
    data.attachment?.type === 'xlsm';

  // Ensure chat messages array always has at least one entry for imessage items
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
          },
        ];

  return (
    <div className="fixed inset-0 z-50 overflow-hidden ios-font">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-slate-900/25 backdrop-blur-xs transition-opacity"
      />

      <aside data-lenis-prevent className="fixed inset-y-0 right-0 w-full max-w-xl glass-panel border-l border-white/80 p-6 sm:p-7 flex flex-col justify-between shadow-2xl overflow-y-auto animate-in slide-in-from-right duration-200">
        <div>
          {/* Top Header */}
          <div className="flex items-center justify-between pb-4 border-b border-slate-200/70 mb-5">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-600 shadow-xs"></span>
              <h3 className="font-semibold text-slate-900 text-sm mono">
                FORENSIC EVIDENCE INSPECTOR
              </h3>
            </div>
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-slate-700 p-1.5 rounded-full glass-card border border-white/90 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Exhibit Metadata Grid */}
          <div className="glass-card rounded-2xl p-4 sm:p-5 mb-5 space-y-2 text-xs mono border border-white/90">
            <div className="flex justify-between items-center text-slate-500">
              <span>EXHIBIT ID:</span>
              <span className="font-semibold text-slate-900 bg-slate-100/90 px-2 py-0.5 rounded">
                {data.exhibit}
              </span>
            </div>
            <div className="flex justify-between items-center text-slate-500">
              <span>EVIDENCE FORMAT:</span>
              <span className="font-semibold text-slate-900 uppercase">
                {isAudioExhibit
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
                  ? 'Cellebrite iMessage Extraction'
                  : `Court Document (Page ${data.page})`}
              </span>
            </div>
            {data.timestamp && (
              <div className="flex justify-between items-center text-slate-500">
                <span>TIMESTAMP:</span>
                <span className="text-slate-700">{data.timestamp}</span>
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
              <span className="text-[11px] mono text-slate-500 font-semibold">FROM / PRIMARY:</span>
              <div className="flex items-center gap-4 p-4 rounded-2xl bg-white border border-slate-200/90 shadow-xs">
                <ActorAvatar name={data.from} size="lg" />
                <div className="min-w-0 flex-1">
                  <div className="text-sm sm:text-base font-bold text-slate-900 leading-tight">
                    {data.from}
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
            {recipients.length > 0 && recipients[0] !== 'All' && (
              <div className="space-y-1.5 pt-1">
                <span className="text-[11px] mono text-slate-500 font-semibold">TO / PARTICIPANTS:</span>
                <div className="space-y-2">
                  {recipients.map((rec) => {
                    const prof = getActorProfile(rec);
                    return (
                      <div
                        key={rec}
                        className="flex items-center gap-3.5 p-3 sm:p-3.5 rounded-2xl bg-white border border-slate-200/80 shadow-2xs hover:border-slate-300 transition-colors"
                      >
                        <ActorAvatar name={rec} size="md" />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-bold text-slate-900 leading-tight">
                            {rec}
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
                  <span className="font-semibold">Jury Deliberation Replay:</span> On Dec 23, 2021, the jury sent a note specifically requesting replay of Trial Exhibits 1348 and 1349.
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
                  className="w-full h-10 rounded-lg outline-none"
                  src={blobAudioUrl}
                >
                  Your browser does not support audio element.
                </audio>

                <div className="text-[10px] mono text-slate-500 bg-white/80 p-2 rounded-xl border border-purple-100 truncate">
                  <span className="text-slate-400">Blob target: </span>
                  <span className="text-purple-900">{blobAudioUrl}</span>
                </div>
              </div>

              {data.topics && data.topics.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <span className="text-[10px] mono uppercase text-slate-400 font-semibold">Key Topics Discussed</span>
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
                <span className="text-[10px] mono uppercase text-slate-400 font-semibold">Key Representation Excerpt</span>
                <p className="text-xs sm:text-sm text-slate-800 italic leading-relaxed pl-3.5 border-l-2 border-purple-500 bg-purple-50/40 p-2.5 rounded-r-xl">
                  "{data.text}"
                </p>
              </div>

              {data.transcript && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between text-xs font-semibold mono text-slate-700 pb-1 border-b border-slate-200/70">
                    <span className="flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-slate-500" />
                      VERBATIM TRANSCRIPT
                    </span>
                    <span className="text-[10px] text-slate-400 font-normal">Official Court Record</span>
                  </div>
                  <div data-lenis-prevent className="max-h-64 overflow-y-auto p-4 rounded-2xl bg-white border border-slate-200/80 text-xs leading-relaxed text-slate-800 whitespace-pre-wrap font-sans shadow-inner">
                    {data.transcript}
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
              <div className="p-4 rounded-xl bg-white border border-slate-200/90 space-y-1.5 shadow-2xs">
                <div className="text-[10px] mono uppercase font-semibold text-slate-400">
                  Forensic Data Summary
                </div>
                <p className="text-xs sm:text-sm text-slate-800 leading-relaxed">
                  {data.text}
                </p>
              </div>

              {/* File Download Card */}
              <div className="flex items-center justify-between p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200/80 shadow-2xs">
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
                  <span className="text-slate-700">{data.to}</span>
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

              {/* Email Body */}
              <div className="p-4 rounded-xl bg-white border border-slate-100 text-xs sm:text-sm text-slate-800 leading-relaxed whitespace-pre-wrap font-sans">
                {data.text}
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

              <blockquote className="text-xs sm:text-sm text-slate-800 italic leading-relaxed pl-4 border-l-3 border-amber-500 bg-amber-50/40 p-3.5 rounded-r-xl">
                "{data.text}"
              </blockquote>

              <div className="text-[11px] text-slate-500 pt-2 border-t border-slate-100">
                Admitted trial exhibit documenting public media representations.
              </div>
            </div>
          ) : isCellebriteChat ? (
            /* 6. AUTHENTIC iOS iMESSAGE CHAT TRANSCRIPT VIEW */
            <div className="bg-white rounded-3xl p-5 mb-5 border border-slate-200/80 shadow-md flex flex-col space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-slate-700 to-slate-500 text-white font-semibold text-xs flex items-center justify-center shadow-xs">
                    SB
                  </div>
                  <div>
                    <div className="flex items-center gap-1 text-xs font-semibold text-slate-900">
                      <span>Elizabeth Holmes & Sunny Balwani</span>
                      <ChevronRight className="w-3 h-3 text-slate-400" />
                    </div>
                    <span className="text-[10px] text-slate-400 font-medium">iMessage</span>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-blue-600">
                  <Video className="w-4 h-4" />
                  <Phone className="w-3.5 h-3.5" />
                </div>
              </div>

              <div className="space-y-3 pt-1">
                {chatMessages.map((msg, idx) => {
                  const isSunny =
                    msg.from.includes('Sunny') || msg.from.includes('Balwani');
                  const isLast = idx === chatMessages.length - 1;

                  return (
                    <div
                      key={idx}
                      className={`flex flex-col relative ${
                        isSunny ? 'items-start max-w-[88%]' : 'items-end max-w-[88%] ml-auto'
                      }`}
                    >
                      <span className="text-[10px] mono text-slate-400 mb-0.5 px-1">
                        {msg.from.split(' ')[0]} • {msg.display_time.split('•')[1] || msg.display_time}
                      </span>

                      <div
                        className={`relative p-3 text-[13.5px] leading-relaxed shadow-[0_1px_1px_rgba(0,0,0,0.05)] ${
                          isSunny
                            ? 'bubble-sunny text-slate-900 rounded-[18px] rounded-bl-[4px]'
                            : 'bubble-elizabeth text-white rounded-[18px] rounded-br-[4px]'
                        }`}
                      >
                        {msg.text}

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
                        <span className="text-[10px] text-slate-400 pr-1 pt-0.5">Delivered</span>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="text-[11px] text-slate-400 pt-3 border-t border-slate-100 flex items-center justify-between mono">
                <span>Cellebrite Physical Extraction</span>
                <span>U.S. v. HOLMES</span>
              </div>
            </div>
          ) : (
            /* 7. STANDALONE COURT DOCUMENT / REPORT VIEW */
            <div className="glass-card rounded-2xl p-6 mb-5 border border-white/90 space-y-4">
              <div className="flex justify-between items-center text-[10px] mono text-slate-400 pb-3 border-b border-slate-200/70">
                <span className="flex items-center gap-1 font-medium text-slate-600">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  OFFICIAL COURT DOCUMENT / REPORT
                </span>
                <span>U.S. v. HOLMES</span>
              </div>

              <h4 className="font-semibold text-slate-900 text-sm">{data.title}</h4>

              <p className="text-xs sm:text-sm text-slate-800 italic leading-relaxed pl-3 border-l-2 border-slate-400 my-2">
                "{data.text}"
              </p>

              <div className="text-[11px] text-slate-500 pt-3 border-t border-slate-200/60 leading-normal">
                Direct evidence extracted from official trial exhibit. Verified against primary courtroom records.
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
                  <span>OPEN RAW EXHIBIT PDF IN BLOB STORAGE</span>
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
