/**
 * Smoothly scrolls the window/Lenis instance to the top (or target element/position).
 */
export function scrollToTop(instant = false): void {
  if (typeof window === 'undefined') return;

  const lenis = (window as unknown as {
    __lenis?: { scrollTo: (target: number | string | HTMLElement, opts?: Record<string, unknown>) => void };
  }).__lenis;

  if (lenis) {
    lenis.scrollTo(0, { lerp: instant ? 1 : 0.075, immediate: instant });
  } else {
    window.scrollTo({
      top: 0,
      behavior: instant ? 'auto' : 'smooth',
    });
  }
}

export function scrollToElement(selector: string, offset = -140): void {
  if (typeof window === 'undefined') return;

  const target = document.querySelector(selector);
  if (!target) return;

  const lenis = (window as unknown as {
    __lenis?: { scrollTo: (target: number | string | HTMLElement, opts?: Record<string, unknown>) => void };
  }).__lenis;

  if (lenis) {
    lenis.scrollTo(target as HTMLElement, { offset, lerp: 0.075 });
  } else {
    const rect = target.getBoundingClientRect();
    const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
    window.scrollTo({
      top: rect.top + scrollTop + offset,
      behavior: 'smooth',
    });
  }
}
