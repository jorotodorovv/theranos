import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Smartphone,
  FileText,
  Sparkles,
  Download,
  Copy,
  Check,
  Link as LinkIcon,
  ExternalLink,
} from 'lucide-react';
import {
  type ReceiptPayload,
  type ReceiptStyle,
  type ReceiptRatio,
  renderReceiptToCanvas,
  openXShare,
  copyReceiptImageToClipboard,
  downloadReceiptImage,
  getReceiptShareText,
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
  const [style, setStyle] = useState<ReceiptStyle>('ios');
  const [ratio, setRatio] = useState<ReceiptRatio>('16:9');
  const [copiedImage, setCopiedImage] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [notification, setNotification] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Auto-select iOS style if payload contains iMessage or messages
  useEffect(() => {
    if (payload) {
      if (
        payload.channel === 'imessage' ||
        (payload.messages && payload.messages.length > 0) ||
        (payload.from && payload.from.includes('Sunny')) ||
        (payload.from && payload.from.includes('Elizabeth'))
      ) {
        setStyle('ios');
      } else {
        setStyle('docket');
      }
      setCopiedImage(false);
      setCopiedLink(false);
      setNotification(null);
    }
  }, [payload]);

  // Re-render canvas whenever payload, style, or ratio changes
  useEffect(() => {
    if (!payload || !canvasRef.current) return;
    renderReceiptToCanvas(canvasRef.current, payload, style, ratio);
  }, [payload, style, ratio]);

  // Handle ESC key to close
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  if (!payload) return null;

  // Build permanent URL for this exhibit
  const baseUrl = window.location.origin + window.location.pathname;
  const exhibitUrl = `${baseUrl}?exhibit=${encodeURIComponent(payload.exhibit)}`;

  const handleCopyImage = async () => {
    if (!canvasRef.current) return;
    const ok = await copyReceiptImageToClipboard(canvasRef.current);
    if (ok) {
      setCopiedImage(true);
      setNotification('Image copied to clipboard! Ready to paste into X / Twitter.');
      setTimeout(() => setCopiedImage(false), 3000);
      setTimeout(() => setNotification(null), 4000);
    } else {
      setNotification('Failed to copy image. Please use Download PNG instead.');
      setTimeout(() => setNotification(null), 4000);
    }
  };

  const handleDownload = () => {
    if (!canvasRef.current) return;
    const cleanExhibit = payload.exhibit.replace(/[^a-zA-Z0-9_-]/g, '_');
    downloadReceiptImage(canvasRef.current, `theranos-receipt-${cleanExhibit}.png`);
    setNotification('Downloading high-res receipt PNG...');
    setTimeout(() => setNotification(null), 3000);
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(exhibitUrl);
      setCopiedLink(true);
      setNotification('Exhibit link copied to clipboard!');
      setTimeout(() => setCopiedLink(false), 3000);
      setTimeout(() => setNotification(null), 4000);
    } catch {
      setNotification('Unable to copy link.');
      setTimeout(() => setNotification(null), 3000);
    }
  };

  const handlePostToX = async () => {
    // Attempt to copy image to clipboard so the user can immediately paste it into X
    if (canvasRef.current) {
      await copyReceiptImageToClipboard(canvasRef.current);
    }
    setNotification('Opening X! Receipt image copied—paste it with Ctrl+V into your tweet.');
    setTimeout(() => setNotification(null), 5000);
    openXShare(payload, exhibitUrl);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4 sm:p-6 ios-font">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm transition-opacity"
      />

      {/* Modal Dialog Card */}
      <div className="relative w-full max-w-3xl glass-panel bg-white/95 rounded-3xl shadow-2xl border border-white/90 p-5 sm:p-7 z-10 animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-200/80 mb-5">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-slate-900 text-white flex items-center justify-center shadow-xs">
              <XIcon className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-semibold text-slate-900 text-sm sm:text-base">
                Export Trial Receipt & Post to X
              </h3>
              <p className="text-[11px] mono text-slate-500">
                Official court-stamped social graphic for Exhibit {payload.exhibit}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1.5 rounded-full glass-card border border-slate-200/60 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Style & Aspect Ratio Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4 text-xs font-medium">
          {/* 3 Styles */}
          <div className="flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200/70">
            <button
              onClick={() => setStyle('ios')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all ${
                style === 'ios'
                  ? 'bg-white text-blue-600 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>iMessage Leak</span>
            </button>
            <button
              onClick={() => setStyle('docket')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all ${
                style === 'docket'
                  ? 'bg-white text-rose-700 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Court Docket</span>
            </button>
            <button
              onClick={() => setStyle('dark')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all ${
                style === 'dark'
                  ? 'bg-slate-900 text-white shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Cleanroom Dark</span>
            </button>
          </div>

          {/* Aspect Ratio Toggle */}
          <div className="flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200/70">
            <button
              onClick={() => setRatio('16:9')}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                ratio === '16:9'
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              16:9 (X Feed)
            </button>
            <button
              onClick={() => setRatio('1:1')}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                ratio === '1:1'
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              1:1 (Square)
            </button>
          </div>
        </div>

        {/* Live Canvas Preview */}
        <div className="relative bg-slate-900/5 rounded-2xl p-2.5 sm:p-4 mb-5 flex items-center justify-center border border-slate-200/70 overflow-hidden">
          <canvas
            ref={canvasRef}
            className={`w-full object-contain rounded-xl shadow-md border border-slate-200/80 max-h-[340px] sm:max-h-[390px] ${
              ratio === '1:1' ? 'max-w-[390px] aspect-square' : 'aspect-video'
            }`}
          />

          {notification && (
            <div className="absolute bottom-4 inset-x-6 mx-auto max-w-md bg-slate-900 text-white text-xs px-4 py-2.5 rounded-xl shadow-xl flex items-center justify-between border border-slate-700 animate-in fade-in slide-in-from-bottom-2">
              <span>{notification}</span>
              <button
                onClick={() => setNotification(null)}
                className="text-slate-400 hover:text-white ml-2"
              >
                ✕
              </button>
            </div>
          )}
        </div>

        {/* Action Buttons Row */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-slate-200/80">
          {/* Post to X Main CTA */}
          <button
            onClick={handlePostToX}
            className="w-full sm:w-auto flex-1 py-3 px-5 rounded-xl bg-black hover:bg-slate-800 text-white font-semibold text-xs flex items-center justify-center gap-2 shadow-md transition-all active:scale-[0.98]"
          >
            <XIcon className="w-4 h-4" />
            <span>Post Receipt on X (Twitter)</span>
            <ExternalLink className="w-3.5 h-3.5 text-slate-400 ml-0.5" />
          </button>

          {/* Secondary Actions */}
          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <button
              onClick={handleCopyImage}
              className="flex-1 sm:flex-initial py-3 px-3.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200/80 font-medium text-xs flex items-center justify-center gap-1.5 transition-colors shadow-2xs"
              title="Copy Image to Clipboard"
            >
              {copiedImage ? (
                <>
                  <Check className="w-4 h-4 text-emerald-600" />
                  <span className="text-emerald-700 font-semibold">Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-slate-500" />
                  <span>Copy Image</span>
                </>
              )}
            </button>

            <button
              onClick={handleDownload}
              className="flex-1 sm:flex-initial py-3 px-3.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200/80 font-medium text-xs flex items-center justify-center gap-1.5 transition-colors shadow-2xs"
              title="Download PNG"
            >
              <Download className="w-4 h-4 text-slate-500" />
              <span>PNG</span>
            </button>

            <button
              onClick={handleCopyLink}
              className="p-3 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200/80 font-medium text-xs flex items-center justify-center transition-colors shadow-2xs"
              title="Copy Exhibit Deep Link"
            >
              {copiedLink ? (
                <Check className="w-4 h-4 text-emerald-600" />
              ) : (
                <LinkIcon className="w-4 h-4 text-slate-500" />
              )}
            </button>
          </div>
        </div>

        {/* Tip footer */}
        <p className="text-[11px] text-slate-400 text-center mt-3 select-none">
          Clicking <strong>Post Receipt on X</strong> copies the graphic so you can paste it (Ctrl+V) directly into your tweet alongside the link.
        </p>
      </div>
    </div>
  );
};
