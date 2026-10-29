import React from 'react';
import { useTheme } from 'next-themes';

export interface ViewTransitionThemeOptions {
  /**
   * Transition animation duration in milliseconds.
   * @default 500
   */
  duration?: number;
  /**
   * Timing function for the transition clip-path expansion.
   * @default 'cubic-bezier(0.4, 0, 0.2, 1)'
   */
  easing?: string;
}

/**
 * Reusable hook to handle theme switching using document.startViewTransition()
 * combined with a circular clip-path reveal animation originating from the user's click position.
 */
export function useViewTransitionTheme(options: ViewTransitionThemeOptions = {}) {
  let themeContext: ReturnType<typeof useTheme> | null = null;
  try {
    themeContext = useTheme();
  } catch {
    // next-themes context not mounted
  }

  const { duration = 500, easing = 'cubic-bezier(0.4, 0, 0.2, 1)' } = options;

  const isDarkFromDOM =
    typeof document !== 'undefined'
      ? document.documentElement.classList.contains('dark')
      : false;

  const contextIsDark =
    themeContext?.resolvedTheme === 'dark' || themeContext?.theme === 'dark';

  const isDark = themeContext?.setTheme ? contextIsDark : isDarkFromDOM;

  const toggleTheme = (event?: React.MouseEvent<HTMLElement> | MouseEvent) => {
    const nextTheme = isDark ? 'light' : 'dark';

    let x = typeof window !== 'undefined' ? window.innerWidth / 2 : 0;
    let y = typeof window !== 'undefined' ? window.innerHeight / 2 : 0;

    if (event?.currentTarget && 'getBoundingClientRect' in event.currentTarget) {
      const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
      x = rect.left + rect.width / 2;
      y = rect.top + rect.height / 2;
    }

    const endRadius =
      typeof window !== 'undefined'
        ? Math.hypot(
            Math.max(x, window.innerWidth - x),
            Math.max(y, window.innerHeight - y)
          )
        : 1000;

    if (typeof document !== 'undefined') {
      document.documentElement.style.setProperty('--x', `${x}px`);
      document.documentElement.style.setProperty('--y', `${y}px`);
      document.documentElement.style.setProperty('--r', `${endRadius}px`);
    }

    const applyTheme = (targetTheme: string) => {
      if (themeContext?.setTheme) {
        themeContext.setTheme(targetTheme);
      } else if (typeof document !== 'undefined') {
        if (targetTheme === 'dark') {
          document.documentElement.classList.add('dark');
        } else {
          document.documentElement.classList.remove('dark');
        }
        try {
          localStorage.setItem('theme', targetTheme);
        } catch {
          // Ignore quota/security errors
        }
      }
    };

    const isReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const doc = typeof document !== 'undefined' ? (document as any) : null;

    if (!doc || !doc.startViewTransition || isReducedMotion) {
      applyTheme(nextTheme);
      return;
    }

    const transition = doc.startViewTransition(() => {
      applyTheme(nextTheme);
    });

    transition.ready?.then(() => {
      const clipPath = [
        `circle(0px at ${x}px ${y}px)`,
        `circle(${endRadius}px at ${x}px ${y}px)`,
      ];
      if (typeof document.documentElement.animate === 'function') {
        document.documentElement.animate(
          { clipPath },
          {
            duration,
            easing,
            pseudoElement: '::view-transition-new(root)',
          }
        );
      }
    });
  };

  return {
    theme: themeContext?.theme,
    resolvedTheme: themeContext?.resolvedTheme,
    isDark,
    setTheme: themeContext?.setTheme ?? ((t: string) => {
      if (typeof document !== 'undefined') {
        if (t === 'dark') document.documentElement.classList.add('dark');
        else document.documentElement.classList.remove('dark');
        try {
          localStorage.setItem('theme', t);
        } catch {}
      }
    }),
    toggleTheme,
  };
}
