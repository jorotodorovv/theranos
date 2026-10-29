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
      className={`fixed bottom-4 right-4 sm:bottom-7 sm:right-7 z-40 group flex items-center gap-2 px-3.5 py-2 rounded-full bg-white/95 dark:bg-slate-900/95 hover:bg-white dark:hover:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-lg hover:shadow-xl hover:border-slate-300 dark:hover:border-slate-700 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white backdrop-blur-xl transition-all duration-300 cursor-pointer active:scale-95 ${
        isVisible
          ? 'opacity-100 translate-y-0 pointer-events-auto'
          : 'opacity-0 translate-y-4 pointer-events-none'
      }`}
    >
      <div className="w-5 h-5 rounded-full bg-slate-100 dark:bg-slate-800 group-hover:bg-slate-900 dark:group-hover:bg-slate-100 group-hover:text-white dark:group-hover:text-slate-900 flex items-center justify-center transition-colors">
        <ArrowUp className="w-3.5 h-3.5 transition-transform duration-200 group-hover:-translate-y-0.5" />
      </div>
      <span className="mono text-[11px] font-semibold text-slate-800 dark:text-slate-200 tracking-tight">
        Top
      </span>
    </button>
  );
};
