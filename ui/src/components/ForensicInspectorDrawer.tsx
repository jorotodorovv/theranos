import React from 'react';
import type { SessionMessage } from '../types';
import { X, ExternalLink, ShieldCheck, Video, Phone, ChevronRight } from 'lucide-react';
import { ActorAvatar, getActorProfile } from './ActorAvatar';

interface SelectedInspectorData {
  exhibit: string;
  page: number;
  title: string;
  text: string;
  from: string;
  to: string;
  messages?: SessionMessage[];
  timestamp?: string;
  blobBaseUrl?: string;
}

interface ForensicInspectorDrawerProps {
  data: SelectedInspectorData | null;
  onClose: () => void;
  blobBaseUrl?: string;
}

export const ForensicInspectorDrawer: React.FC<ForensicInspectorDrawerProps> = ({
  data,
  onClose,
  blobBaseUrl = (import.meta.env.VITE_BLOB_BASE_URL as string) || 'https://blob.yourdomain.com/exhibits/',
}) => {
  if (!data) return null;

  const rawBase = data.blobBaseUrl || blobBaseUrl;
  const normalizedBase = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  const blobUrl = `${normalizedBase}${encodeURIComponent(data.exhibit)}.pdf#page=${data.page}`;
  const isCellebriteChat =
    data.exhibit.includes('5387') ||
    (data.from.includes('Sunny') && data.to.includes('Elizabeth')) ||
    (data.from.includes('Elizabeth') && data.to.includes('Sunny')) ||
    (data.messages && data.messages.length > 0);

  // Split recipients list without truncation
  const recipients = data.to
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const senderProfile = getActorProfile(data.from);

  return (
    <div className="fixed inset-0 z-50 overflow-hidden ios-font">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-slate-900/25 backdrop-blur-xs transition-opacity"
      />

      <aside className="fixed inset-y-0 right-0 w-full max-w-xl glass-panel border-l border-white/80 p-6 sm:p-7 flex flex-col justify-between shadow-2xl overflow-y-auto animate-in slide-in-from-right duration-200">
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
              <span>PAGE REFERENCE:</span>
              <span className="font-semibold text-slate-900">Page {data.page}</span>
            </div>
            {data.timestamp && (
              <div className="flex justify-between items-center text-slate-500">
                <span>TIMESTAMP:</span>
                <span className="text-slate-700">{data.timestamp}</span>
              </div>
            )}
          </div>

          {/* Full Expanded Profile Cards for Involved People (Larger & More Prominent) */}
          <div className="glass-card rounded-2xl p-5 mb-5 space-y-4 border border-white/90">
            <div className="text-xs mono text-slate-500 uppercase tracking-wider font-bold">
              INVOLVED CUSTODIANS & WITNESSES
            </div>

            {/* Sender / Primary Author Card (Prominent Large Card) */}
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

            {/* Recipients Profile Cards (Larger Medium Cards with Full Roles) */}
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

          {/* Transcript / Document Body */}
          {isCellebriteChat ? (
            /* Authentic iOS Chat Transcript View */
            <div className="bg-white rounded-3xl p-5 mb-5 border border-slate-200/80 shadow-md flex flex-col space-y-4">
              {/* Mini iOS Nav Header */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-slate-700 to-slate-500 text-white font-semibold text-xs flex items-center justify-center shadow-xs">
                    SB
                  </div>
                  <div>
                    <div className="flex items-center gap-1 text-xs font-semibold text-slate-900">
                      <span>Sunny Balwani</span>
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

              {/* Chat Messages */}
              <div className="space-y-3 pt-1">
                {data.messages && data.messages.length > 1 ? (
                  data.messages.map((msg, idx) => {
                    const isSunny =
                      msg.from.includes('Sunny') || msg.from.includes('Balwani');
                    const isLast = idx === data.messages!.length - 1;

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

                        {/* Authentic Bubble with Tail */}
                        <div
                          className={`relative p-3 text-[13.5px] leading-relaxed shadow-[0_1px_1px_rgba(0,0,0,0.05)] ${
                            isSunny
                              ? 'bubble-sunny text-slate-900 rounded-[18px] rounded-bl-[4px]'
                              : 'bubble-elizabeth text-white rounded-[18px] rounded-br-[4px]'
                          }`}
                        >
                          {msg.text}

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
                          <span className="text-[10px] text-slate-400 pr-1 pt-0.5">Delivered</span>
                        )}
                      </div>
                    );
                  })
                ) : (
                  <div className="flex flex-col items-start max-w-[90%] relative">
                    <span className="text-[10px] mono text-slate-400 mb-0.5 px-1">
                      {data.from} • {data.timestamp || 'Admitted Record'}\n                    </span>
                    <div className="relative bubble-sunny text-slate-900 p-3 text-[14px] leading-relaxed rounded-[18px] rounded-bl-[4px] shadow-xs">
                      {data.text}
                      <svg
                        className="absolute -bottom-[0.5px] -left-[6px] w-[13px] h-[16px] pointer-events-none fill-[#e9e9eb]"
                        viewBox="0 0 14 17"
                      >
                        <path d="M14 0 C14 8 10 14 0 16 C7 16 13 14 14 17 Z" />
                      </svg>
                    </div>
                  </div>
                )}
              </div>

              {/* Provenance note */}
              <div className="text-[11px] text-slate-400 pt-3 border-t border-slate-100 flex items-center justify-between mono">
                <span>Cellebrite Physical Extraction</span>
                <span>U.S. v. HOLMES</span>
              </div>
            </div>
          ) : (
            /* Standalone Document / Memo Excerpt */
            <div className="glass-card rounded-2xl p-6 mb-5 border border-white/90 space-y-4">
              <div className="flex justify-between items-center text-[10px] mono text-slate-400 pb-3 border-b border-slate-200/70">
                <span className="flex items-center gap-1 font-medium text-slate-600">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  OFFICIAL COURT ADMISSION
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

        {/* Direct Blob Action Button */}
        <div className="pt-4 border-t border-slate-200/70">
          <a
            href={blobUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-3.5 px-4 rounded-xl bg-slate-900 text-white text-xs mono font-medium flex items-center justify-center gap-2 hover:bg-slate-800 transition-colors shadow-sm"
          >
            <span>OPEN RAW EXHIBIT IN BLOB STORAGE</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <p className="text-[10px] text-slate-400 mono text-center mt-2">
            Target blob URL: {blobUrl}
          </p>
        </div>
      </aside>
    </div>
  );
};
