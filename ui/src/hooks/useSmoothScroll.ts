import { useEffect, useRef } from 'react';
import Lenis from 'lenis';

export interface SmoothScrollOptions {
  /**
   * Linear interpolation factor between 0 and 1.
   * Lower values produce stronger inertia damping / longer glide slide effect.
   * Default: 0.055 for an elongated, pronounced slide with silky drag.
   */
  lerp?: number;
  /**
   * Multiplier applied to mouse wheel ticks.
   * Default: 1.25 for an expansive, generous slide distance per notch.
   */
  wheelMultiplier?: number;
  /**
   * Multiplier applied to touch movements.
   * Default: 1.6.
   */
  touchMultiplier?: number;
  /**
   * Enable smooth wheel scrolling.
   * Default: true.
   */
  smoothWheel?: boolean;
}

export interface LenisBoundsTarget {
  dimensions?: {
    resize?: () => void;
  };
  isScrolling?: boolean | string;
  limit: number;
  targetScroll: number;
  animatedScroll: number;
  actualScroll: number;
}

/**
 * Refreshes Lenis document/container scroll bounds after incremental content grows
 * without calling `lenis.resize()`, which resets `targetScroll = actualScroll` and
 * kills active wheel/glide momentum.
 */
export function syncLenisScrollBounds(lenis: LenisBoundsTarget | null | undefined): void {
  if (!lenis) return;
  lenis.dimensions?.resize?.();
  if (!lenis.isScrolling && lenis.limit >= 0 && lenis.targetScroll > lenis.limit) {
    lenis.targetScroll = lenis.limit;
    lenis.animatedScroll = lenis.actualScroll;
  }
}

export function useSmoothScroll(options: SmoothScrollOptions = {}) {
  const lenisRef = useRef<Lenis | null>(null);

  const {
    lerp = 0.055,
    wheelMultiplier = 1.25,
    touchMultiplier = 1.6,
    smoothWheel = true,
  } = options;

  useEffect(() => {
    // Respect prefers-reduced-motion
    if (typeof window === 'undefined') return;
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mediaQuery.matches) return;

    const lenis = new Lenis({
      lerp,
      wheelMultiplier,
      touchMultiplier,
      smoothWheel,
      autoRaf: true,
      overscroll: true,
      respectReducedMotion: true,
    });

    lenisRef.current = lenis;

    // Smooth keyboard scrolling (ArrowDown, ArrowUp, PageDown, PageUp, Space, Home, End)
    const handleKeyDown = (e: KeyboardEvent) => {
      if (lenis.isStopped) {
        return;
      }

      const activeEl = document.activeElement;
      if (
        activeEl &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          (activeEl as HTMLElement).isContentEditable ||
          (typeof activeEl.closest === 'function' && activeEl.closest('[data-lenis-prevent]')))
      ) {
        return;
      }

      const viewportHeight = window.innerHeight;
      let targetScroll: number | null = null;

      switch (e.key) {
        case 'ArrowDown':
          targetScroll = lenis.scroll + 260;
          break;
        case 'ArrowUp':
          targetScroll = lenis.scroll - 260;
          break;
        case 'PageDown':
          targetScroll = lenis.scroll + viewportHeight * 0.9;
          break;
        case 'PageUp':
          targetScroll = lenis.scroll - viewportHeight * 0.9;
          break;
        case ' ':
          if (!e.shiftKey) {
            targetScroll = lenis.scroll + viewportHeight * 0.9;
          } else {
            targetScroll = lenis.scroll - viewportHeight * 0.9;
          }
          break;
        case 'Home':
          targetScroll = 0;
          break;
        case 'End':
          targetScroll = lenis.limit;
          break;
        default:
          return;
      }

      if (targetScroll !== null) {
        e.preventDefault();
        lenis.scrollTo(Math.max(0, Math.min(lenis.limit, targetScroll)), {
          lerp,
        });
      }
    };

    window.addEventListener('keydown', handleKeyDown, { passive: false });

    // Expose lenis instance globally for debugging or external control
    (window as unknown as { __lenis?: Lenis }).__lenis = lenis;

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      lenis.destroy();
      lenisRef.current = null;
      if ((window as unknown as { __lenis?: Lenis }).__lenis === lenis) {
        delete (window as unknown as { __lenis?: Lenis }).__lenis;
      }
    };
  }, [lerp, wheelMultiplier, touchMultiplier, smoothWheel]);

  return lenisRef;
}
