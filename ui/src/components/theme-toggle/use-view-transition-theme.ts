import React from 'react';
import { flushSync } from 'react-dom';
import { useTheme } from 'next-themes';

export interface ViewTransitionThemeOptions {
  /**
   * Transition animation duration in milliseconds.
   * @default 350
   */
  duration?: number;
  /**
   * Timing function for the transition clip-path expansion.
   * @default 'cubic-bezier(0.4, 0, 0.2, 1)'
   */
  easing?: string;
}

function syncRootThemeClass(targetTheme: string) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.remove('light', 'dark');
  root.classList.add(targetTheme);
  root.style.colorScheme = targetTheme;
  try {
    localStorage.setItem('theme', targetTheme);
  } catch {
    // Ignore quota/security errors
  }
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

  const { duration = 350, easing = 'cubic-bezier(0.4, 0, 0.2, 1)' } = options;

  const isDarkFromDOM =
    typeof document !== 'undefined'
      ? document.documentElement.classList.contains('dark')
      : false;

  const hasMountedProvider = Boolean(
    themeContext &&
      (themeContext.resolvedTheme !== undefined ||
        themeContext.theme !== undefined ||
        (Array.isArray(themeContext.themes) && themeContext.themes.length > 0))
  );

  const contextIsDark =
    themeContext?.resolvedTheme === 'dark' || themeContext?.theme === 'dark';

  const isDark = hasMountedProvider ? contextIsDark : isDarkFromDOM;

  const applyTheme = (targetTheme: string) => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.add('theme-transitioning');
      syncRootThemeClass(targetTheme);
    }

    if (themeContext?.setTheme) {
      try {
        flushSync(() => {
          themeContext!.setTheme(targetTheme);
        });
      } catch {
        themeContext.setTheme(targetTheme);
      }
    }
  };

  const cleanupTransitionClass = () => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.remove('theme-transitioning');
    }
  };

  const toggleTheme = (event?: React.MouseEvent<HTMLElement> | MouseEvent) => {
    const currentlyDark =
      typeof document !== 'undefined'
        ? document.documentElement.classList.contains('dark')
        : isDark;
    const nextTheme = currentlyDark ? 'light' : 'dark';

    let x = typeof window !== 'undefined' ? window.innerWidth / 2 : 0;
    let y = typeof window !== 'undefined' ? window.innerHeight / 2 : 0;

    if (event?.currentTarget && 'getBoundingClientRect' in event.currentTarget) {
      const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
      x = rect.left + rect.width / 2;
      y = rect.top + rect.height / 2;
    } else if (event && 'clientX' in event && typeof event.clientX === 'number') {
      x = event.clientX;
      y = event.clientY;
    }

    const endRadius =
      typeof window !== 'undefined'
        ? Math.hypot(
            Math.max(x, window.innerWidth - x),
            Math.max(y, window.innerHeight - y)
          )
        : 1000;

    if (typeof document !== 'undefined') {
      const rootStyle = document.documentElement.style;
      rootStyle.setProperty('--x', `${x}px`);
      rootStyle.setProperty('--y', `${y}px`);
      rootStyle.setProperty('--r', `${endRadius}px`);
      rootStyle.setProperty('--vt-duration', `${duration}ms`);
      rootStyle.setProperty('--vt-easing', easing);
    }

    const isReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const doc = typeof document !== 'undefined' ? (document as any) : null;

    if (!doc || typeof doc.startViewTransition !== 'function' || isReducedMotion) {
      applyTheme(nextTheme);
      if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(cleanupTransitionClass);
        });
      } else {
        cleanupTransitionClass();
      }
      return;
    }

    try {
      const transition = doc.startViewTransition(() => {
        applyTheme(nextTheme);
      });

      if (transition?.finished && typeof transition.finished.finally === 'function') {
        transition.finished.finally(cleanupTransitionClass);
      } else {
        setTimeout(cleanupTransitionClass, duration + 50);
      }
    } catch {
      applyTheme(nextTheme);
      cleanupTransitionClass();
    }
  };

  return {
    theme: themeContext?.theme,
    resolvedTheme: themeContext?.resolvedTheme,
    isDark,
    setTheme: (targetTheme: string) => {
      applyTheme(targetTheme);
      if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
        window.requestAnimationFrame(cleanupTransitionClass);
      } else {
        cleanupTransitionClass();
      }
    },
    toggleTheme,
  };
}
