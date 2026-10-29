import React, { useSyncExternalStore } from 'react';
import { Sun, Moon } from 'lucide-react';
import { motion, AnimatePresence, type Variants } from 'framer-motion';
import { useViewTransitionTheme } from './use-view-transition-theme';
import './view-transitions.css';

const easeInArc = [0.34, 1.56, 0.64, 1] as const;
const easeOutArc = [0.36, 0, 0.66, -0.56] as const;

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
        className={`h-9 w-9 lg:h-10 lg:w-10 rounded-full glass-card border border-white/80 dark:border-white/10 flex items-center justify-center ${className}`}
      >
        <div className="h-4 w-4 rounded-full bg-slate-300 dark:bg-slate-700" />
      </div>
    );
  }

  const iconVariants: Variants = {
    initial: (darkState: boolean) => ({
      x: darkState ? 18 : -18,
      y: 18,
      rotate: darkState ? 90 : -90,
      opacity: 0,
      scale: 0.4,
    }),
    animate: {
      x: [null, -4, 0],
      y: [null, -6, 0],
      rotate: 0,
      opacity: 1,
      scale: 1,
      transition: {
        duration: 0.45,
        ease: easeInArc,
      },
    },
    exit: (darkState: boolean) => ({
      x: [0, 4, darkState ? -18 : 18],
      y: [0, -6, 18],
      rotate: darkState ? -90 : 90,
      opacity: 0,
      scale: 0.4,
      transition: {
        duration: 0.35,
        ease: easeOutArc,
      },
    }),
  };

  return (
    <button
      type="button"
      onClick={activeState.toggleTheme}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className={`h-9 w-9 lg:h-10 lg:w-10 rounded-full glass-card hover:bg-white/80 dark:hover:bg-slate-800/80 border border-white/80 dark:border-white/10 shadow-sm flex items-center justify-center active:scale-95 transition-all relative overflow-hidden cursor-pointer select-none text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white ${className}`}
    >
      <AnimatePresence mode="wait" custom={isDark}>
        <motion.div
          key={isDark ? 'dark' : 'light'}
          custom={isDark}
          variants={iconVariants}
          initial="initial"
          animate="animate"
          exit="exit"
          className="flex items-center justify-center"
        >
          {isDark ? (
            <Sun className="h-4 w-4 text-amber-500" />
          ) : (
            <Moon className="h-4 w-4 text-slate-700 dark:text-slate-200" />
          )}
        </motion.div>
      </AnimatePresence>
    </button>
  );
}

export default ThemeToggle;
