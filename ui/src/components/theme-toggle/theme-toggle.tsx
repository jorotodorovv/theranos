import React, { useSyncExternalStore } from 'react';
import { Sun, Moon } from 'lucide-react';
import { useViewTransitionTheme } from './use-view-transition-theme';

const emptySubscribe = () => () => {};

export interface ThemeToggleProps {
  className?: string;
  themeState?: {
    theme?: string;
    resolvedTheme?: string;
    toggleTheme: (event?: React.MouseEvent<HTMLElement>) => void;
    setTheme?: (theme: string) => void;
    isDark: boolean;
  };
}

export function ThemeToggle({ className = '', themeState }: ThemeToggleProps) {
  const local = useViewTransitionTheme();
  const activeState = themeState ?? local;
  const isDark = activeState.isDark;

  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => true
  );

  if (!mounted) {
    return (
      <div
        className={`h-9 w-9 lg:h-10 lg:w-10 rounded-full glass-card border border-white/80 dark:border-white/[0.09] flex items-center justify-center ${className}`}
      >
        <div className="h-4 w-4 rounded-full bg-slate-300 dark:bg-zinc-700" />
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={activeState.toggleTheme}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className={`h-9 w-9 lg:h-10 lg:w-10 rounded-full glass-card hover:bg-white/80 dark:hover:bg-white/[0.09] border border-white/80 dark:border-white/[0.09] dark:hover:border-white/[0.16] shadow-sm flex items-center justify-center active:scale-95 transition-[transform,background-color,border-color,color,box-shadow] relative overflow-hidden cursor-pointer select-none text-slate-700 dark:text-zinc-200 hover:text-slate-900 dark:hover:text-white ${className}`}
    >
      <span className="flex items-center justify-center">
        {isDark ? (
          <Sun className="h-4 w-4 text-amber-500 dark:text-amber-400" />
        ) : (
          <Moon className="h-4 w-4 text-slate-700 dark:text-zinc-200" />
        )}
      </span>
    </button>
  );
}

export default ThemeToggle;
