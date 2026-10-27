import React from 'react';
import { Search, X } from 'lucide-react';
import type { ActorAccountSummary, ExhibitTypeId } from '../types';
import { ActorAccountSwitcherTrigger } from './ActorAccountFilter';
import { ExhibitTypeSwitcherTrigger } from './ExhibitTypeFilter';

interface NavbarProps {
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  selectedActors: string[];
  onToggleActor: (actor: string) => void;
  onClearActors: () => void;
  selectedExhibitTypes?: ExhibitTypeId[];
  onToggleExhibitType?: (type: ExhibitTypeId) => void;
  onClearExhibitTypes?: () => void;
  onResetAll?: () => void;
  selectedTrack?: 'all' | 'private_reality' | 'public_representation' | 'regulatory';
  setSelectedTrack?: (t: 'all' | 'private_reality' | 'public_representation' | 'regulatory') => void;
  actorProfiles: ActorAccountSummary[];
  typeCounts?: Record<ExhibitTypeId, number>;
  totalRecords: number;
  visibleCards: number;
}

export const Navbar: React.FC<NavbarProps> = ({
  searchQuery,
  setSearchQuery,
  selectedActors,
  onToggleActor,
  onClearActors,
  selectedExhibitTypes = [],
  onToggleExhibitType,
  onClearExhibitTypes,
  onResetAll,
  setSelectedTrack,
  actorProfiles,
  typeCounts = {} as Record<ExhibitTypeId, number>,
  totalRecords,
  visibleCards,
}) => {
  const formattedTotal = (totalRecords || 1552).toLocaleString();

  return (
    <header className="sticky top-0 z-40 glass-panel border-b border-white/70 px-6 lg:px-10 py-3.5 mb-6">
      <div className="max-w-[1700px] mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
        {/* Brand & Identity */}
        <div className="flex items-center gap-3">
          <div
            className="flex items-center gap-2 font-medium tracking-tight text-xl text-slate-900 cursor-pointer"
            onClick={() => {
              setSearchQuery('');
              onClearActors();
              onClearExhibitTypes?.();
              setSelectedTrack?.('all');
              onResetAll?.();
            }}
          >
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.7)] animate-pulse"></span>
            <span className="font-semibold">theranos</span>
          </div>
          <span className="text-[11px] px-2.5 py-0.5 rounded-full glass-card text-slate-500 mono font-medium border border-white/80">
            TRIAL REPOSITORY
          </span>
        </div>

        {/* Search, People Switcher & Exhibit Type Bar */}
        <div className="flex items-center gap-2.5 flex-1 max-w-3xl w-full">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search ${formattedTotal} records, quotes, actors, Bates...`}
              className="w-full pl-10 pr-9 py-2 text-xs md:text-sm rounded-full glass-card placeholder-slate-400 text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400/40 border border-white/80 shadow-sm"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded-full cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* People Filter Pill */}
          <ActorAccountSwitcherTrigger
            actors={actorProfiles}
            selectedActors={selectedActors}
            onToggleActor={onToggleActor}
            onClearActors={onClearActors}
            totalRecords={totalRecords}
          />

          {/* Exhibit Media / Format Type Switcher Pill */}
          {onToggleExhibitType && onClearExhibitTypes && (
            <ExhibitTypeSwitcherTrigger
              selectedExhibitTypes={selectedExhibitTypes}
              onToggleExhibitType={onToggleExhibitType}
              onClearExhibitTypes={onClearExhibitTypes}
              typeCounts={typeCounts}
              totalRecords={totalRecords}
            />
          )}
        </div>

        {/* Repository Stats */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 text-[11px] mono text-slate-500 glass-card px-3.5 py-1.5 rounded-full border border-white/80 shadow-sm">
            <span className="font-semibold text-slate-800">
              {visibleCards.toLocaleString()}
            </span>
            <span>cards</span>
            <span className="text-slate-300">/</span>
            <span>{formattedTotal} records</span>
          </div>
        </div>
      </div>
    </header>
  );
};
