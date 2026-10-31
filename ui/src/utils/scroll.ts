/**
 * Smoothly scrolls the window/Lenis instance to the top (or target element/position).
 */
export function scrollToTop(instant = false): void {
  if (typeof window === "undefined") return;

  const lenis = (window as unknown as {
    __lenis?: { scrollTo: (target: number | string | HTMLElement, opts?: Record<string, unknown>) => void };
  }).__lenis;

  if (lenis) {
    lenis.scrollTo(0, { lerp: instant ? 1 : 0.075, immediate: instant });
  } else {
    window.scrollTo({
      top: 0,
      behavior: instant ? "auto" : "smooth",
    });
  }
}

export function scrollToElement(selector: string, offset = -140): void {
  if (typeof window === "undefined") return;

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
      behavior: "smooth",
    });
  }
}

export function scrollDown(distance = 450): void {
  if (typeof window === "undefined") return;

  const lenis = (window as unknown as {
    __lenis?: { scrollTo: (target: number | string | HTMLElement, opts?: Record<string, unknown>) => void; scroll?: number };
  }).__lenis;

  if (lenis && typeof lenis.scroll === "number") {
    lenis.scrollTo(lenis.scroll + distance, { lerp: 0.075 });
  } else {
    window.scrollBy({
      top: distance,
      behavior: "smooth",
    });
  }
}

export function scrollToTimeline(offset?: number): void {
  if (typeof window === "undefined") return;

  const currentScroll = window.pageYOffset || document.documentElement.scrollTop;
  const target = document.querySelector("#timeline-start");

  let effectiveOffset = offset;
  if (effectiveOffset === undefined) {
    const navEl = document.querySelector("header");
    const navHeight = navEl ? navEl.offsetHeight : 60;
    // Scrubber is static at top of timeline; offset only needs to clear the sticky navbar
    effectiveOffset = -(navHeight + 16);
  }

  if (target) {
    const rect = target.getBoundingClientRect();
    const targetScroll = rect.top + currentScroll + effectiveOffset;
    if (currentScroll >= targetScroll - 40) {
      scrollDown(450);
      return;
    }
    scrollToElement("#timeline-start", effectiveOffset);
    return;
  }

  scrollDown(450);
}
