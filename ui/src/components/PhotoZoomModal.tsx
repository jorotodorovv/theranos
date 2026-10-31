import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

export interface PhotoZoomModalProps {
  isOpen: boolean;
  onClose: () => void;
  imageUrl: string;
  altText: string;
  title?: string | null;
  caption?: string | null;
  exhibit?: string | null;
  page?: number | null;
}

export const PhotoZoomModal: React.FC<PhotoZoomModalProps> = ({
  isOpen,
  onClose,
  imageUrl,
  altText,
  title,
  caption,
  exhibit,
  page,
}) => {
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = originalOverflow;
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const content = (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 sm:p-6 transition-opacity animate-in fade-in duration-200"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Enlarged photo preview"
    >
      <div
        className="relative max-w-5xl max-h-[92vh] flex flex-col items-center justify-center"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute -top-11 right-0 sm:-right-2 p-2 rounded-full bg-black/60 hover:bg-black/90 text-white transition-colors cursor-pointer"
          title="Close enlarged photo"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>

        <img
          src={imageUrl}
          alt={altText}
          className="max-h-[80vh] max-w-[90vw] object-contain rounded-xl shadow-2xl border border-white/10 bg-black/40"
        />

        {(title || caption || exhibit) && (
          <div className="mt-3 text-center max-w-2xl px-3">
            {title && (
              <div className="text-xs sm:text-sm text-zinc-100 font-semibold leading-snug">
                {title}
              </div>
            )}
            {caption && (
              <p className="text-[11px] sm:text-xs text-zinc-300 font-normal leading-relaxed mt-0.5 line-clamp-2">
                {caption}
              </p>
            )}
            {exhibit && (
              <p className="text-[10px] mono text-zinc-400 mt-1">
                {exhibit} {page ? `• Page ${page}` : ''}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(content, document.body);
  }

  return content;
};
