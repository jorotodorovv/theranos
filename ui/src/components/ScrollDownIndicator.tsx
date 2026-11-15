import React, { useState, useEffect } from "react";
import { ArrowDown, ChevronDown } from "lucide-react";
import { scrollToTimeline } from "../utils/scroll";

interface ScrollDownIndicatorProps {
  threshold?: number;
}

export const ScrollDownIndicator: React.FC<ScrollDownIndicatorProps> = ({ threshold = 120 }) => {
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    const handleScroll = () => {
      const scrollY = window.pageYOffset || document.documentElement.scrollTop;
      setIsVisible(scrollY < threshold);
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();

    const lenis = (window as unknown as {
      __lenis?: { on: (ev: string, cb: () => void) => void; off: (ev: string, cb: () => void) => void };
    }).__lenis;
    if (lenis) {
      lenis.on("scroll", handleScroll);
    }

    return () => {
      window.removeEventListener("scroll", handleScroll);
      if (lenis) {
        lenis.off("scroll", handleScroll);
      }
    };
  }, [threshold]);

  return (
    <div
      className={`fixed bottom-4 sm:bottom-7 left-1/2 -translate-x-1/2 z-30 transition-all duration-300 max-w-[calc(100vw-1.5rem)] sm:max-w-none ${
        isVisible
          ? "opacity-100 translate-y-0 pointer-events-auto"
          : "opacity-0 translate-y-4 pointer-events-none"
      }`}
    >
      <button
        type="button"
        onClick={() => scrollToTimeline()}
        aria-label="Scroll down timeline"
        title="Scroll down to explore chronological timeline"
        className="group flex items-center gap-2 sm:gap-2.5 px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-full bg-white/95 dark:bg-[#13151b]/95 hover:bg-white dark:hover:bg-[#1a1d26] border border-slate-200/90 dark:border-white/[0.1] shadow-[0_4px_20px_rgba(15,23,42,0.08)] dark:shadow-[0_8px_28px_rgba(0,0,0,0.55)] hover:shadow-[0_6px_24px_rgba(15,23,42,0.12)] hover:border-slate-300 dark:hover:border-white/[0.18] text-slate-700 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white backdrop-blur-xl transition-all duration-200 cursor-pointer active:scale-95 touch-manipulation select-none"
      >
        <div className="w-5 h-5 rounded-full bg-slate-100 dark:bg-white/[0.08] group-hover:bg-slate-900 dark:group-hover:bg-white/[0.18] group-hover:text-white dark:group-hover:text-zinc-100 flex items-center justify-center transition-colors shrink-0">
          <ArrowDown className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-y-0.5 animate-bounce" />
        </div>
        <span className="mono text-[10.5px] sm:text-[11px] font-semibold text-slate-800 dark:text-zinc-200 tracking-tight whitespace-nowrap">
          Scroll to explore timeline
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 group-hover:text-slate-600 dark:group-hover:text-zinc-300 transition-colors animate-pulse shrink-0" />
      </button>
    </div>
  );
};
