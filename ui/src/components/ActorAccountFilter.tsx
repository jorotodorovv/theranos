import React, { useState, useRef, useEffect, useMemo } from 'react';
import type { ActorAccountSummary } from '../types';
import { ActorAvatar, getActorProfile } from './ActorAvatar';
import { Users, Search, Check, ChevronDown, X } from 'lucide-react';

interface ActorAccountFilterProps {
  actors: ActorAccountSummary[];
  selectedActor: string | null;
  onSelectActor: (actor: string | null) => void;
  totalRecords: number;
}

/**
 * Modern, clean horizontal avatar profile filter strip.
 * Features real portrait photos, clean typography, and zero data clutter.
 */
export const ActorProfileDock: React.FC<ActorAccountFilterProps> = ({
  actors,
  selectedActor,
  onSelectActor,
}) => {
  if (!actors.length) return null;

  return (
    <section className="glass-panel rounded-2xl p-4 sm:p-5 mb-6 border border-white/80 shadow-xs">
      {/* Header Row: Minimal title & optional active filter dismiss pill */}
      <div className="flex items-center justify-between mb-3.5 px-0.5">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-slate-900"></span>
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-800 mono">
            Filter by Person
          </span>
          <span className="text-xs text-slate-400 hidden sm:inline">•</span>
          <span className="text-xs text-slate-500 hidden sm:inline">
            Select an account to view their trial exhibits
          </span>
        </div>

        {selectedActor && (
          <button
            type="button"
            onClick={() => onSelectActor(null)}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 transition-colors cursor-pointer shadow-xs"
          >
            <span>{selectedActor}</span>
            <X className="w-3 h-3 text-slate-300 hover:text-white" />
          </button>
        )}
      </div>

      {/* Horizontal Avatar Circles Carousel */}
      <div className="flex items-center gap-3 overflow-x-auto pb-2 pt-1 px-1 no-scrollbar">
        {/* "All" Master Circle */}
        <button
          type="button"
          onClick={() => onSelectActor(null)}
          className="flex flex-col items-center justify-center min-w-[68px] group cursor-pointer"
        >
          <div
            className={`w-12 h-12 rounded-full flex items-center justify-center transition-all duration-200 mb-1.5 ${
              selectedActor === null
                ? 'bg-slate-900 text-white ring-2 ring-slate-900 ring-offset-2 shadow-md scale-105'
                : 'glass-card border border-white/90 text-slate-700 hover:border-slate-400/80 hover:bg-white'
            }`}
          >
            <Users className="w-5 h-5" />
          </div>
          <span
            className={`text-xs truncate max-w-[68px] text-center transition-colors ${
              selectedActor === null ? 'font-semibold text-slate-900' : 'text-slate-600 group-hover:text-slate-900'
            }`}
          >
            All
          </span>
        </button>

        {/* Profile Avatar Circles */}
        {actors.map((actor) => {
          const profile = getActorProfile(actor.name);
          const isSelected = selectedActor === actor.name;

          return (
            <button
              key={actor.name}
              type="button"
              onClick={() => onSelectActor(isSelected ? null : actor.name)}
              className="flex flex-col items-center justify-center min-w-[72px] max-w-[80px] group cursor-pointer transition-transform hover:-translate-y-0.5"
              title={`${actor.name} • ${profile.role}`}
            >
              <div className="mb-1.5">
                <ActorAvatar
                  name={actor.name}
                  size="lg"
                  active={isSelected}
                />
              </div>
              <span
                className={`text-xs truncate w-full text-center transition-colors ${
                  isSelected ? 'font-semibold text-slate-900' : 'text-slate-700 group-hover:text-slate-900'
                }`}
              >
                {profile.shortName}
              </span>
              <span className="text-[10px] mono text-slate-400 truncate w-full text-center leading-none mt-0.5">
                {profile.role.split('•')[0].trim()}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
};

/**
 * Sleek, modern account switcher dropdown for the top navigation bar.
 */
export const ActorAccountSwitcherTrigger: React.FC<{
  actors: ActorAccountSummary[];
  selectedActor: string | null;
  onSelectActor: (actor: string | null) => void;
}> = ({ actors, selectedActor, onSelectActor }) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const popoverRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedProfile = selectedActor ? getActorProfile(selectedActor) : null;

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    if (open) {
      document.addEventListener('mousedown', handleOutside);
      setTimeout(() => inputRef.current?.focus(), 40);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return actors;
    return actors.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        getActorProfile(a.name).role.toLowerCase().includes(q)
    );
  }, [actors, search]);

  return (
    <div ref={popoverRef} className="relative">
      {/* Navbar Account Selector Pill */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-full transition-all border shadow-xs cursor-pointer ${
          selectedActor
            ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
            : 'glass-card text-slate-800 border-white/90 hover:bg-white hover:border-slate-300'
        }`}
      >
        {selectedActor ? (
          <ActorAvatar name={selectedActor} size="xs" active={false} />
        ) : (
          <span className="w-5 h-5 rounded-full bg-slate-200/90 text-slate-700 flex items-center justify-center text-[10px]">
            <Users className="w-3 h-3" />
          </span>
        )}

        <span className="text-xs font-semibold truncate max-w-[130px]">
          {selectedActor ? selectedProfile?.shortName : 'All People'}
        </span>

        {selectedActor ? (
          <span
            onClick={(e) => {
              e.stopPropagation();
              onSelectActor(null);
            }}
            className="p-0.5 rounded-full hover:bg-white/20 text-slate-300 hover:text-white transition-colors"
          >
            <X className="w-3 h-3" />
          </span>
        ) : (
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
              open ? 'rotate-180' : ''
            }`}
          />
        )}
      </button>

      {/* Popover Dropdown Menu */}
      {open && (
        <div className="absolute right-0 mt-2 w-72 rounded-2xl glass-panel border border-white/95 shadow-2xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
          <div className="p-3 bg-white/70 border-b border-slate-200/70">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
              <input
                ref={inputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search person or role..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl bg-white border border-slate-200/90 placeholder-slate-400 text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
            </div>
          </div>

          <div className="max-h-72 overflow-y-auto p-1.5 space-y-0.5 bg-white/50">
            {/* All People Option */}
            <button
              type="button"
              onClick={() => {
                onSelectActor(null);
                setOpen(false);
              }}
              className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                selectedActor === null
                  ? 'bg-slate-900 text-white'
                  : 'hover:bg-white/90 text-slate-800'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-xs ${
                    selectedActor === null ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                </span>
                <span className="text-xs font-semibold">All People</span>
              </div>
              {selectedActor === null && <Check className="w-4 h-4 text-emerald-400" />}
            </button>

            {/* Individual Actors */}
            {filtered.map((actor) => {
              const prof = getActorProfile(actor.name);
              const isSel = selectedActor === actor.name;

              return (
                <button
                  key={actor.name}
                  type="button"
                  onClick={() => {
                    onSelectActor(isSel ? null : actor.name);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                    isSel ? 'bg-slate-900 text-white' : 'hover:bg-white/90 text-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 pr-2">
                    <ActorAvatar name={actor.name} size="sm" active={false} />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{actor.name}</div>
                      <div
                        className={`text-[10px] truncate ${
                          isSel ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        {prof.role}
                      </div>
                    </div>
                  </div>
                  {isSel && <Check className="w-4 h-4 text-emerald-400 flex-shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
