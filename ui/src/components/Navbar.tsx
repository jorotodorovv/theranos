import React from 'react';
import { Search, SlidersHorizontal, MessageSquare, Layers, ShieldAlert, Sparkles, X } from 'lucide-react';

interface NavbarProps {
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  viewMode: 'deck' | 'messenger';
  setViewMode: (v: 'deck' | 'messenger') => void;
  selectedActor: string | null;
  setSelectedActor: (a: string | null) => void;
  selectedTrack: 'all' | 'private_reality' | 'public_representation' | 'regulatory';
  setSelectedTrack: (t: 'all' | 'private_reality' | 'public_representation' | 'regulatory') => void;
  actorsList: string[];
  totalRecords: number;
  visibleCards: number;
}

export const Navbar: React.FC<NavbarProps> = ({
  searchQuery,
  setSearchQuery,
  viewMode,
  setViewMode,
  selectedActor,
  setSelectedActor,
  selectedTrack,
  setSelectedTrack,
  actorsList,
  totalRecords,
  visibleCards,
}) => {
  return (
    <header className="sticky top-0 z-40 glass-panel border-b border-white/70 px-6 lg:px-10 py-3.5 mb-6">
      <div className="max-w-[1700px] mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
        
        {/* Brand & Identity */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 font-medium tracking-tight text-xl text-slate-900 cursor-pointer" onClick={() => { setSearchQuery(''); setSelectedActor(null); setSelectedTrack('all'); }}>
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.7)] animate-pulse"></span>
            <span className="font-semibold">theranos</span>
          </div>
          <span className="text-[11px] px-2.5 py-0.5 rounded-full glass-card text-slate-500 mono font-medium border border-white/80">
            TRIAL REPOSITORY
          </span>
        </div>

        {/* Search & Filter Bar */}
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

          {/* Actor Select Dropdown */}
          <select
            value={selectedActor || ''}
            onChange={(e) => setSelectedActor(e.target.value ? e.target.value : null)}
            className="text-xs px-3 py-2 rounded-full glass-card text-slate-700 border border-white/80 focus:outline-none focus:ring-2 focus:ring-slate-400/40 cursor-pointer font-medium"
          >
            <option value="">All Actors ({actorsList.length})</option>
            {actorsList.map((actor) => (
              <option key={actor} value={actor}>
                {actor}
              </option>
            ))}
          </select>
        </div>

        {/* View Mode Switcher & Stats */}
        <div className="flex items-center gap-3">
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
