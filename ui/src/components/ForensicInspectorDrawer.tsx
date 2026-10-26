import React, { useEffect } from 'react';
import type { SessionMessage } from '../types';
import { X, ExternalLink, ShieldCheck, Video, Phone, ChevronRight } from 'lucide-react';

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
}

interface ForensicInspectorDrawerProps {
  data: SelectedInspectorData | null;
  onClose: () => void;
  onShareReceipt?: (data: SelectedInspectorData) => void;
  blobBaseUrl?: string;
}

const XIcon: React.FC<{ className?: string }> = ({ className = 'w-3.5 h-3.5' }) => (
  <svg className={`${className} fill-current`} viewBox="0 0 24 24">
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 22.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
  </svg>
);

export const ForensicInspectorDrawer: React.FC<ForensicInspectorDrawerProps> = ({
  data,
  onClose,
  onShareReceipt,
  blobBaseUrl = 'https://blob.yourdomain.com/exhibits/',
}) => {
  // ESC key to close drawer
  useEffect(() => {
    if (!data) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [data, onClose]);

  if (!data) return null;

  const blobUrl = `${blobBaseUrl}${encodeURIComponent(data.exhibit)}.pdf#page=${data.page}`;
  const isCellebriteChat =
    data.exhibit.includes('5387') ||
    (data.from && data.from.includes('Sunny') && data.to && data.to.includes('Elizabeth')) ||
    (data.from && data.from.includes('Elizabeth') && data.to && data.to.includes('Sunny')) ||
    (data.messages && data.messages.length > 0);

  return (
    <div className="fixed inset-0 z-40 overflow-hidden ios-font">
      {/* Backdrop */}
      <div
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        className="fixed inset-0 bg-slate-900/35 backdrop-blur-xs transition-opacity cursor-pointer"
      />

      {/* Slide-over Aside Panel */}
      <aside className="fixed inset-y-0 right-0 w-full max-w-xl bg-white border-l border-slate-200 p-6 sm:p-7 flex flex-col justify-between shadow-2xl overflow-y-auto z-10 animate-in slide-in-from-right duration-200">
        <div>
          {/* Top Header */}
          <div className="flex items-center justify-between pb-4 border-b border-slate-200 mb-5">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-blue-600 shadow-xs"></span>
              <h3 className="font-semibold text-slate-900 text-sm mono">
                FORENSIC EVIDENCE INSPECTOR
              </h3>
            </div>
            <div className="flex items-center gap-2">
              {onShareReceipt && (
                <button
                  type="button"
                  onClick={() => onShareReceipt(data)}
                  title="Share on X"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black text-white hover:bg-slate-800 transition-colors text-xs font-semibold shadow-xs cursor-pointer"
                >
                  <XIcon />
                  <span>Share</span>
                </button>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onClose();
                }}
                className="text-slate-400 hover:text-slate-700 p-1.5 rounded-full hover:bg-slate-100 transition-colors cursor-pointer"
                aria-label="Close Drawer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Exhibit Metadata Grid */}
          <div className="rounded-2xl bg-slate-50 p-4 sm:p-5 mb-5 space-y-2 text-xs mono border border-slate-200">
            <div className="flex justify-between items-center text-slate-500">
              <span>EXHIBIT ID:</span>
              <span className="font-semibold text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200">
                {data.exhibit}
              </span>
            </div>
            <div className="flex justify-between items-center text-slate-500">
              <span>PAGE REFERENCE:</span>
              <span className="font-semibold text-slate-900">Page {data.page}</span>
            </div>
            <div className="flex justify-between items-center text-slate-500">
              <span>ACTORS:</span>
              <span className="font-semibold text-slate-900 text-right truncate max-w-[280px]">
                {data.from} → {data.to}
              </span>
            </div>
            {data.timestamp && (
              <div className="flex justify-between items-center text-slate-500">
                <span>TIMESTAMP:</span>
                <span className="text-slate-700">{data.timestamp}</span>
              </div>
            )}
          </div>

          {/* Transcript / Document Body */}
          {isCellebriteChat ? (
            /* Authentic iOS Chat Transcript View */
            <div className="bg-white rounded-3xl p-5 mb-5 border border-slate-200 shadow-sm flex flex-col space-y-4">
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
                      msg.from && (msg.from.includes('Sunny') || msg.from.includes('Balwani'));
                    const isLast = idx === data.messages!.length - 1;

                    return (
                      <div
                        key={idx}
                        className={`flex flex-col relative ${
                          isSunny ? 'items-start max-w-[88%]' : 'items-end max-w-[88%] ml-auto'
                        }`}
                      >
                        <span className="text-[10px] mono text-slate-400 mb-0.5 px-1">
                          {msg.from.split(' ')[0]} • {msg.display_time?.split('•')[1] || msg.display_time}
                        </span>

                        {/* Authentic Bubble with Tail */}
                        <div
                          className={`relative p-3 text-[13.5px] leading-relaxed shadow-2xs ${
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
                      {data.from} • {data.timestamp || 'Admitted Record'}
                    </span>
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
            <div className="rounded-2xl bg-white p-6 mb-5 border border-slate-200 shadow-sm space-y-4">
              <div className="flex justify-between items-center text-[10px] mono text-slate-400 pb-3 border-b border-slate-100">
                <span className="flex items-center gap-1 font-medium text-slate-600">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  OFFICIAL COURT ADMISSION
                </span>
                <span>U.S. v. HOLMES</span>
              </div>

              <h4 className="font-semibold text-slate-900 text-sm">{data.title}</h4>

              <p className="text-xs sm:text-sm text-slate-800 italic leading-relaxed pl-3 border-l-2 border-slate-300 my-2">
                "{data.text}"
              </p>

              <div className="text-[11px] text-slate-500 pt-3 border-t border-slate-100 leading-normal">
                Direct evidence extracted from official trial exhibit. Verified against primary courtroom records.
              </div>
            </div>
          )}
        </div>

        {/* Bottom Actions */}
        <div className="pt-4 border-t border-slate-200 space-y-2">
          {onShareReceipt && (
            <button
              type="button"
              onClick={() => onShareReceipt(data)}
              className="w-full py-3 px-4 rounded-xl bg-black hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-all shadow-sm cursor-pointer"
            >
              <XIcon />
              <span>Share Quote & iMessage Card to X</span>
            </button>
          )}

          <a
            href={blobUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs mono font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <span>Open Raw Exhibit PDF</span>
            <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
          </a>
        </div>
      </aside>
    </div>
  );
};
