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
      className={`fixed bottom-7 left-1/2 -translate-x-1/2 z-30 transition-all duration-300 ${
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
        className="group flex items-center gap-2.5 px-4 py-2 rounded-full bg-white/95 hover:bg-white border border-slate-200/90 shadow-[0_4px_20px_rgba(15,23,42,0.08)] hover:shadow-[0_6px_24px_rgba(15,23,42,0.12)] hover:border-slate-300 text-slate-700 hover:text-slate-900 backdrop-blur-xl transition-all duration-200 cursor-pointer active:scale-95"
      >
        <div className="w-5 h-5 rounded-full bg-slate-100 group-hover:bg-slate-900 group-hover:text-white flex items-center justify-center transition-colors">
          <ArrowDown className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-y-0.5 animate-bounce" />
        </div>
        <span className="mono text-[11px] font-semibold text-slate-800 tracking-tight">
          Scroll to explore timeline
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-600 transition-colors animate-pulse" />
      </button>
    </div>
  );
};
