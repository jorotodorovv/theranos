import React, { useState, useEffect } from 'react';
import { ArrowUp } from 'lucide-react';
import { scrollToTop } from '../utils/scroll';

export const BackToTop: React.FC = () => {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      const scrollY = window.pageYOffset || document.documentElement.scrollTop;
      setIsVisible(scrollY > 280);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();

    const lenis = (window as unknown as {
      __lenis?: { on: (ev: string, cb: () => void) => void; off: (ev: string, cb: () => void) => void };
    }).__lenis;
    if (lenis) {
      lenis.on('scroll', handleScroll);
    }

    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (lenis) {
        lenis.off('scroll', handleScroll);
      }
    };
  }, []);

  return (
    <button
      type="button"
      onClick={() => scrollToTop()}
      aria-label="Back to top"
      title="Back to top of timeline"
      className={`fixed bottom-4 right-4 sm:bottom-7 sm:right-7 z-40 group flex items-center gap-2 px-3.5 py-2 rounded-full bg-white/95 dark:bg-[#13151b]/95 hover:bg-white dark:hover:bg-[#1a1d26] border border-slate-200/90 dark:border-white/[0.1] shadow-lg dark:shadow-[0_8px_28px_rgba(0,0,0,0.55)] hover:shadow-xl hover:border-slate-300 dark:hover:border-white/[0.18] text-slate-700 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white backdrop-blur-xl transition-all duration-300 cursor-pointer active:scale-95 ${
        isVisible
          ? 'opacity-100 translate-y-0 pointer-events-auto'
          : 'opacity-0 translate-y-4 pointer-events-none'
      }`}
    >
      <div className="w-5 h-5 rounded-full bg-slate-100 dark:bg-white/[0.08] group-hover:bg-slate-900 dark:group-hover:bg-white/[0.18] group-hover:text-white dark:group-hover:text-zinc-100 flex items-center justify-center transition-colors">
        <ArrowUp className="w-3.5 h-3.5 transition-transform duration-200 group-hover:-translate-y-0.5" />
      </div>
      <span className="mono text-[11px] font-semibold text-slate-800 dark:text-zinc-200 tracking-tight">
        Top
      </span>
    </button>
  );
};
