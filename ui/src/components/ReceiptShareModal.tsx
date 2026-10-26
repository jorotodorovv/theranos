import React, { useState, useEffect, useRef } from 'react';
import { X, Copy, Check, Download, ExternalLink } from 'lucide-react';
import {
  type ReceiptPayload,
  renderReceiptToCanvas,
  openXShare,
  copyReceiptImageToClipboard,
  downloadReceiptImage,
  formatXShareText,
} from '../utils/receiptCanvas';

interface ReceiptShareModalProps {
  payload: ReceiptPayload | null;
  onClose: () => void;
}

const XIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg className={`${className} fill-current`} viewBox="0 0 24 24">
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 22.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
  </svg>
);

export const ReceiptShareModal: React.FC<ReceiptShareModalProps> = ({
  payload,
  onClose,
}) => {
  const [copiedImage, setCopiedImage] = useState(false);
  const [copiedText, setCopiedText] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Render canvas whenever payload changes
  useEffect(() => {
    if (!payload || !canvasRef.current) return;
    renderReceiptToCanvas(canvasRef.current, payload);
    setCopiedImage(false);
    setCopiedText(false);
    setStatusMsg(null);
  }, [payload]);

  // Handle ESC key to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  if (!payload) return null;

  const quote = payload.quote || payload.title || 'Theranos trial evidentiary record.';
  const author = payload.from || 'Elizabeth Holmes';
  const exhibit = payload.exhibit;
  const baseUrl = window.location.origin + window.location.pathname;
  const exhibitUrl = `${baseUrl}?exhibit=${encodeURIComponent(exhibit)}`;
  const tweetText = formatXShareText(quote, author, exhibit, exhibitUrl);

  const handlePostToX = () => {
    openXShare(quote, author, exhibit, exhibitUrl);
  };

  const handleCopyImage = async () => {
    if (!canvasRef.current) return;
    const ok = await copyReceiptImageToClipboard(canvasRef.current);
    if (ok) {
      setCopiedImage(true);
      setStatusMsg('iMessage graphic copied to clipboard! Paste with Ctrl+V / Cmd+V');
      setTimeout(() => setCopiedImage(false), 3000);
      setTimeout(() => setStatusMsg(null), 4000);
    } else {
      setStatusMsg('Clipboard image access denied. Please click Download PNG.');
      setTimeout(() => setStatusMsg(null), 4000);
    }
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(tweetText);
      setCopiedText(true);
      setStatusMsg('Quote & link copied to clipboard!');
      setTimeout(() => setCopiedText(false), 3000);
      setTimeout(() => setStatusMsg(null), 4000);
    } catch {
      setStatusMsg('Unable to copy to clipboard.');
      setTimeout(() => setStatusMsg(null), 3000);
    }
  };

  const handleDownload = () => {
    if (!canvasRef.current) return;
    const cleanId = exhibit.replace(/[^a-zA-Z0-9_-]/g, '_');
    downloadReceiptImage(canvasRef.current, `theranos-exhibit-${cleanId}.png`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 ios-font">
      {/* Backdrop */}
      <div
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm transition-opacity cursor-pointer"
      />

      {/* Modal Card */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-xl bg-white rounded-3xl shadow-2xl border border-slate-200 p-5 sm:p-6 z-10 animate-in fade-in zoom-in-95 duration-150"
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-3.5 border-b border-slate-100 mb-4">
          <div>
            <h3 className="font-semibold text-slate-900 text-sm sm:text-base">
              Share Evidence to X
            </h3>
            <p className="text-[11px] mono text-slate-500">
              Exhibit TX-{exhibit} • U.S. v. Holmes
            </p>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            className="text-slate-400 hover:text-slate-700 p-1.5 rounded-full hover:bg-slate-100 transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Crisp iMessage Card Preview */}
        <div className="relative rounded-2xl bg-slate-950 p-2 sm:p-3 mb-4 flex items-center justify-center overflow-hidden border border-slate-800">
          <canvas
            ref={canvasRef}
            className="w-full h-auto aspect-video object-contain rounded-xl shadow-lg"
          />

          {statusMsg && (
            <div className="absolute bottom-3 inset-x-4 mx-auto max-w-sm bg-slate-900/95 text-white text-xs px-3.5 py-2 rounded-xl shadow-xl flex items-center justify-between border border-slate-700 animate-in fade-in">
              <span>{statusMsg}</span>
              <button
                type="button"
                onClick={() => setStatusMsg(null)}
                className="text-slate-400 hover:text-white ml-2"
              >
                ✕
              </button>
            </div>
          )}
        </div>

        {/* Text Preview Box (Formatted for Free Tier 280-char limit) */}
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 mb-4 text-xs text-slate-700 leading-relaxed font-sans">
          <div className="flex items-center justify-between text-[10px] mono text-slate-400 mb-1.5">
            <span>DIRECT POST PREVIEW (FREE TIER X SAFE)</span>
            <span>{tweetText.length}/280 chars</span>
          </div>
          <p className="line-clamp-3 italic text-slate-800">
            "{quote.length > 120 ? quote.slice(0, 117) + '...' : quote}"
          </p>
          <span className="text-[11px] text-slate-500 mt-1 block">
            — {author} (Theranos Ex. {exhibit})
          </span>
        </div>

        {/* Primary Action Buttons */}
        <div className="space-y-2">
          {/* 1. Share on X */}
          <button
            type="button"
            onClick={handlePostToX}
            className="w-full py-3 px-4 rounded-xl bg-black hover:bg-slate-800 text-white font-semibold text-xs flex items-center justify-center gap-2 shadow-md transition-all active:scale-[0.99] cursor-pointer"
          >
            <XIcon className="w-4 h-4" />
            <span>Post Quote & Link to 𝕏</span>
            <ExternalLink className="w-3.5 h-3.5 text-slate-400 ml-0.5" />
          </button>

          {/* 2. Secondary Row: Copy Image & Copy Text */}
          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={handleCopyImage}
              className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-medium text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              {copiedImage ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700 font-semibold">Image Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-600" />
                  <span>Copy Image</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleCopyText}
              className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-medium text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              {copiedText ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700 font-semibold">Text Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-600" />
                  <span>Copy Quote & Link</span>
                </>
              )}
            </button>
          </div>

          <div className="text-center pt-1">
            <button
              type="button"
              onClick={handleDownload}
              className="text-[11px] mono text-slate-400 hover:text-slate-700 underline cursor-pointer"
            >
              Download PNG
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
