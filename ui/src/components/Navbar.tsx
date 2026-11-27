import React, { useEffect, useRef, useState } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import type { ActorAccountSummary } from '../types';
import { ActorAccountSwitcherTrigger } from './ActorAccountFilter';
import { ExhibitTypeFilter } from './ExhibitTypeFilter';
import { TimelinePathFilter, type TimelineTrack } from './TimelinePathFilter';
import { TimelineYearFilter } from './TimelineYearFilter';
import { ThemeToggle } from './ThemeToggle';
import { XIcon } from './XIcon';
import { describeCounts, pluralize, type CountSummary } from '../utils/counts';

interface NavbarProps {
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  onSearchSubmit?: (q: string) => void;
  selectedActors: string[];
  onToggleActor: (actor: string) => void;
  onClearActors: () => void;
  selectedExhibitTypes: string[];
  onToggleExhibitType: (type: string) => void;
  onClearExhibitTypes: () => void;
  onResetAll?: () => void;
  selectedTrack?: TimelineTrack;
  setSelectedTrack?: (t: TimelineTrack) => void;
  trackTotals?: Record<string, CountSummary> | null;
  actorProfiles: ActorAccountSummary[];
  /** Records / cards / exhibits matching every active filter. */
  totals: CountSummary;
  /** Records matching every filter except the person selection. */
  actorScopeRecords: number;
  selectedDateRange?: [string, string] | null;
  onSelectDateRange?: (range: [string, string] | null) => void;
  yearDensity?: Record<number, number>;
  monthDensity?: Record<string, number>;
  trackMonthDensity?: Record<string, Record<string, number>>;
}

const NavbarImpl: React.FC<NavbarProps> = ({
  searchQuery,
  setSearchQuery,
  onSearchSubmit,
  selectedActors,
  onToggleActor,
  onClearActors,
  selectedExhibitTypes,
  onToggleExhibitType,
  onClearExhibitTypes,
  onResetAll,
  selectedTrack = 'all',
  setSelectedTrack,
  trackTotals,
  actorProfiles,
  totals,
  actorScopeRecords,
  selectedDateRange,
  onSelectDateRange,
  yearDensity,
  monthDensity,
  trackMonthDensity,
}) => {
  const formattedTotal = totals.records.toLocaleString();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);

  // Below lg the filters live in a panel under the bar; close it on outside tap or Escape
  useEffect(() => {
    if (!filtersOpen) return;
    const handleOutside = (e: PointerEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) setFiltersOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFiltersOpen(false);
    };
    document.addEventListener('pointerdown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [filtersOpen]);

  // Notify sticky listeners (like EvidenceDeck era markers) whenever the filters panel toggles
  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new Event('resize'));
    const frameId = requestAnimationFrame(() => {
      window.dispatchEvent(new Event('resize'));
    });
    return () => cancelAnimationFrame(frameId);
  }, [filtersOpen]);

  const activeFilterCount =
    selectedActors.length +
    selectedExhibitTypes.length +
    (selectedTrack !== 'all' ? 1 : 0) +
    (selectedDateRange ? 1 : 0);

  const statsPill = (
    <div
      className="flex items-center gap-2 text-[11px] mono text-slate-600 dark:text-zinc-300 glass-card px-3.5 py-1.5 rounded-full border border-white/80 dark:border-white/[0.09] shadow-sm select-none"
      title={`${formattedTotal} ${pluralize(totals.records, 'record')} match the current filters (${describeCounts(totals)})`}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400"></span>
      <span className="font-semibold text-slate-900 dark:text-white">{formattedTotal}</span>
      <span className="text-slate-500 dark:text-zinc-400">{pluralize(totals.records, 'record')}</span>
    </div>
  );

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-40 glass-panel border-b border-white/70 dark:border-white/[0.08] px-3 sm:px-6 lg:px-10 py-2.5 lg:py-3.5 mb-4 lg:mb-6"
    >
      <div className="max-w-[1700px] mx-auto flex flex-wrap xl:flex-nowrap items-center justify-between gap-2.5 sm:gap-3 lg:gap-4">
        {/* Brand & Identity */}
        <div className="flex items-center gap-3 shrink-0">
          <div
            className="flex items-center gap-2 font-medium tracking-tight text-lg lg:text-xl text-slate-900 dark:text-white cursor-pointer"
            onClick={() => {
              setSearchQuery('');
              onClearActors();
              onClearExhibitTypes();
              setSelectedTrack?.('all');
              onSelectDateRange?.(null);
              onResetAll?.();
            }}
          >
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.7)] animate-pulse"></span>
            <span className="font-semibold max-[380px]:hidden">theranos</span>
          </div>
          <span className="hidden md:inline text-[11px] px-2.5 py-0.5 rounded-full glass-card text-slate-500 dark:text-zinc-400 mono font-medium border border-white/80 dark:border-white/[0.09]">
            TRIAL REPOSITORY
          </span>
        </div>

        {/* Search & Account Switcher Bar */}
        <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0 xl:max-w-4xl max-xl:contents">
          <div className="relative flex-1 min-w-0">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 dark:text-zinc-500" />
            <input
              type="search"
              inputMode="search"
              enterKeyHint="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  onSearchSubmit?.(searchQuery);
                }
              }}
              placeholder="Search records, quotes, actors, transcripts, Bates..."
              className="w-full pl-10 pr-9 py-2 text-base lg:text-sm rounded-full glass-card placeholder-slate-400 dark:placeholder-zinc-500 text-slate-800 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-slate-400/40 dark:focus:ring-white/15 border border-white/80 dark:border-white/[0.09] dark:focus:border-white/[0.2] shadow-sm [&::-webkit-search-cancel-button]:hidden truncate"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearchQuery('')}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:text-zinc-500 dark:hover:text-zinc-300 p-2 lg:p-1.5 rounded-full cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Creator X profile link (mobile & tablet) */}
          <a
            href="https://x.com/georgizhtodorov"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Follow @georgizhtodorov on X"
            title="Built by @georgizhtodorov on X"
            className="xl:hidden shrink-0 h-9 w-9 sm:w-auto sm:px-3 rounded-full glass-card hover:bg-white/90 dark:hover:bg-zinc-800/90 border border-white/80 dark:border-white/10 shadow-sm flex items-center justify-center gap-1.5 text-[11px] mono font-medium text-slate-700 dark:text-zinc-200 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <XIcon className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">@georgizhtodorov</span>
          </a>

          {/* Theme toggle (mobile) */}
          <ThemeToggle className="xl:hidden shrink-0" />

          {/* Filters toggle (below lg only) */}
          <button
            type="button"
            aria-label="Filters"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((prev) => !prev)}
            className={`xl:hidden relative shrink-0 w-10 h-10 rounded-full flex items-center justify-center border shadow-sm cursor-pointer transition-colors ${
              filtersOpen || activeFilterCount > 0
                ? 'bg-slate-900 dark:bg-white/[0.14] text-white border-slate-900 dark:border-white/[0.22]'
                : 'glass-card text-slate-700 dark:text-zinc-200 border-white/90 dark:border-white/[0.09]'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            {activeFilterCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-emerald-500 text-white text-[10px] mono font-bold flex items-center justify-center">
                {activeFilterCount}
              </span>
            )}
          </button>

          {/* Filters: a drop-down panel below lg, inline in the bar at lg+ */}
          <div
            className={`${filtersOpen ? 'flex' : 'hidden'} xl:contents max-xl:w-full max-xl:basis-full max-xl:flex-wrap max-xl:items-center max-xl:gap-2 max-xl:pt-2.5 max-xl:mt-1 max-xl:border-t max-xl:border-slate-200/60 dark:max-xl:border-white/[0.08]`}
          >
            {/* Timeline Year Filter (on mobile behind the filter icon) */}
            <TimelineYearFilter
              className="xl:hidden"
              selectedDateRange={selectedDateRange ?? null}
              onSelectDateRange={(r) => onSelectDateRange?.(r)}
              yearDensity={yearDensity}
              monthDensity={monthDensity}
              trackMonthDensity={trackMonthDensity}
            />

            {/* Timeline Path (Public, Regulatory, Private) Dropdown Filter */}
            <TimelinePathFilter
              selectedTrack={selectedTrack}
              onSelectTrack={(track) => setSelectedTrack?.(track)}
              trackTotals={trackTotals}
              totalRecords={totals.records}
            />

            {/* Clean Modern Account Switcher Pill */}
            <ActorAccountSwitcherTrigger
              actors={actorProfiles}
              selectedActors={selectedActors}
              onToggleActor={onToggleActor}
              onClearActors={onClearActors}
              totalRecords={actorScopeRecords}
            />

            <ExhibitTypeFilter
              selectedTypes={selectedExhibitTypes}
              onToggleType={onToggleExhibitType}
              onClearTypes={onClearExhibitTypes}
            />

            <div className="xl:hidden ml-auto">{statsPill}</div>
          </div>
        </div>

        {/* Repository Stats, Creator X Profile & Desktop Theme Toggle */}
        <div className="hidden xl:flex items-center gap-2.5 shrink-0">
          {statsPill}
          <a
            href="https://x.com/georgizhtodorov"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Follow @georgizhtodorov on X"
            title="Built by @georgizhtodorov on X"
            className="inline-flex items-center gap-1.5 h-9 lg:h-10 px-3.5 rounded-full glass-card hover:bg-white/90 dark:hover:bg-zinc-800/90 border border-white/80 dark:border-white/10 shadow-sm text-[11px] mono font-medium text-slate-700 dark:text-zinc-200 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap"
          >
            <XIcon className="w-3.5 h-3.5 shrink-0" />
            <span>@georgizhtodorov</span>
          </a>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
};

export const Navbar = React.memo(NavbarImpl);
