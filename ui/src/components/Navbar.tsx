import React from 'react';
import { Search, MessageSquare, Layers, X, Scale } from 'lucide-react';
import type { ActorAccountSummary } from '../types';
import { ActorAccountSwitcherTrigger } from './ActorAccountFilter';

interface NavbarProps {
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  viewMode: 'deck' | 'messenger';
  setViewMode: (v: 'deck' | 'messenger') => void;
  selectedActors: string[];
  onToggleActor: (actor: string) => void;
  onClearActors: () => void;
  selectedTrack: 'all' | 'private_reality' | 'public_representation' | 'regulatory';
  setSelectedTrack: (t: 'all' | 'private_reality' | 'public_representation' | 'regulatory') => void;
  actorProfiles: ActorAccountSummary[];
  totalRecords: number;
  visibleCards: number;
  onOpenComparison?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  searchQuery,
  setSearchQuery,
  viewMode,
  setViewMode,
  selectedActors,
  onToggleActor,
  onClearActors,
  selectedTrack,
  setSelectedTrack,
  actorProfiles,
  totalRecords,
  visibleCards,
  onOpenComparison,
}) => {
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
              setSelectedTrack('all');
            }}
          >
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.7)] animate-pulse"></span>
            <span className="font-semibold">theranos</span>
          </div>
          <span className="text-[11px] px-2.5 py-0.5 rounded-full glass-card text-slate-500 mono font-medium border border-white/80">
            TRIAL REPOSITORY
          </span>
        </div>

        {/* Search & Account Switcher Bar */}
        <div className="flex items-center gap-3 flex-1 max-w-2xl w-full">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search 1,666 exhibits, quotes, actors, Bates numbers..."
              className="w-full pl-10 pr-9 py-2 text-xs md:text-sm rounded-full glass-card placeholder-slate-400 text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400/40 border border-white/80 shadow-sm"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded-full"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Clean Modern Account Switcher Pill */}
          <ActorAccountSwitcherTrigger
            actors={actorProfiles}
            selectedActors={selectedActors}
            onToggleActor={onToggleActor}
            onClearActors={onClearActors}
            totalRecords={totalRecords}
          />
        </div>

        {/* View Mode Switcher, Comparison & Stats */}
        <div className="flex items-center gap-3 flex-wrap justify-end">
          {/* Comparison Modal Button */}
          {onOpenComparison && (
            <button
              onClick={onOpenComparison}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-gradient-to-r from-teal-500/10 via-amber-500/10 to-rose-500/10 hover:from-teal-500/20 hover:to-rose-500/20 text-slate-800 border border-slate-300/80 shadow-xs transition-all cursor-pointer"
              title="Compare Trial Exhibit 5388 (Edison) vs 5389 (Siemens ADVIA)"
            >
              <Scale className="w-3.5 h-3.5 text-rose-600" />
              <span>Edison vs. ADVIA</span>
            </button>
          )}

          <div className="glass-card p-1 rounded-full flex items-center border border-white/80 shadow-sm">
            <button
              onClick={() => setViewMode('deck')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium transition-all ${
                viewMode === 'deck'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>3-Column Deck</span>
            </button>
            <button
              onClick={() => setViewMode('messenger')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium transition-all ${
                viewMode === 'messenger'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Messenger Feed</span>
            </button>
          </div>

          <div className="hidden xl:flex items-center gap-2 text-[11px] mono text-slate-500 glass-card px-3 py-1.5 rounded-full border border-white/80">
            <span className="font-semibold text-slate-800">{visibleCards}</span>
            <span>cards</span>
            <span className="text-slate-300">/</span>
            <span>{totalRecords} records</span>
          </div>
        </div>

      </div>
    </header>
  );
};
