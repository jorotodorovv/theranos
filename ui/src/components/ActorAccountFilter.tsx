import React, { useState, useRef, useEffect, useMemo } from 'react';
import type { ActorAccountSummary } from '../types';
import { ActorAvatar, getActorProfile } from './ActorAvatar';
import { Users, Search, Check, ChevronDown, X } from 'lucide-react';

interface ActorAccountSwitcherTriggerProps {
  actors: ActorAccountSummary[];
  selectedActors: string[];
  onToggleActor: (actor: string) => void;
  onClearActors: () => void;
  totalRecords: number;
}

/**
 * Large, modern, high-contrast account switcher dropdown for the top navigation bar.
 * - Ordered by record count within the active filters
 * - Multi-selection support with clear checkboxes & active pills
 * - Solid opaque background ensuring text and photos are crystal clear
 * - Larger options with high-res avatars, full names, roles, and organizations
 */
export const ActorAccountSwitcherTrigger: React.FC<ActorAccountSwitcherTriggerProps> = ({
  actors,
  selectedActors,
  onToggleActor,
  onClearActors,
  totalRecords,
}) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const popoverRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Counts are server-computed for the active date range, exhibit types and search, so show them as-is
  const currentActors = actors;
  const currentTotal = totalRecords;

  // Close on outside click or Escape
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    if (open) {
      document.addEventListener('mousedown', handleOutside);
      document.addEventListener('keydown', handleKey);
      setTimeout(() => inputRef.current?.focus(), 40);
    }
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return currentActors;
    return currentActors.filter((a) => {
      const prof = getActorProfile(a.name);
      return (
        a.name.toLowerCase().includes(q) ||
        prof.shortName.toLowerCase().includes(q) ||
        prof.role.toLowerCase().includes(q) ||
        prof.organization.toLowerCase().includes(q)
      );
    });
  }, [currentActors, search]);

  const isMultiActive = selectedActors.length > 0;

  return (
    <div ref={popoverRef} className="xl:relative">
      {/* Navbar Trigger Button */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`flex items-center gap-2.5 pl-2 pr-3.5 py-1.5 rounded-full transition-all border shadow-sm cursor-pointer select-none ${
          isMultiActive
            ? 'bg-slate-900 dark:bg-slate-800 text-white border-slate-900 dark:border-slate-700 shadow-sm ring-2 ring-slate-900/15 dark:ring-white/10'
            : 'glass-card text-slate-800 dark:text-slate-200 border-white/90 dark:border-white/10 hover:bg-white dark:hover:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
        }`}
      >
        {isMultiActive ? (
          <div className="flex items-center -space-x-1.5 shrink-0">
            {selectedActors.slice(0, 3).map((name) => (
              <ActorAvatar key={name} name={name} size="xs" active={false} />
            ))}
            {selectedActors.length > 3 && (
              <span className="w-6 h-6 rounded-full bg-slate-800 border-2 border-slate-900 text-[10px] text-white flex items-center justify-center font-bold shrink-0">
                +{selectedActors.length - 3}
              </span>
            )}
          </div>
        ) : (
          <span className="w-6 h-6 rounded-full bg-slate-200/90 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center text-xs">
            <Users className="w-3.5 h-3.5" />
          </span>
        )}

        <div className="flex items-center gap-1.5">
          <span className="text-xs font-semibold tracking-tight">
            {!isMultiActive
              ? 'Filter People'
              : selectedActors.length === 1
              ? getActorProfile(selectedActors[0]).shortName
              : `${selectedActors.length} People Selected`}
          </span>
          {isMultiActive && (
            <span className="text-[10px] mono px-1.5 py-0.5 rounded-full bg-emerald-500/25 text-emerald-300 font-semibold">
              {selectedActors.length}
            </span>
          )}
        </div>

        {isMultiActive ? (
          <span
            onClick={(e) => {
              e.stopPropagation();
              onClearActors();
            }}
            title="Clear all person filters"
            className="p-0.5 rounded-full hover:bg-white/20 text-slate-300 hover:text-white transition-colors ml-0.5"
          >
            <X className="w-3.5 h-3.5" />
          </span>
        ) : (
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 dark:text-slate-500 transition-transform duration-150 ${
              open ? 'rotate-180' : ''
            }`}
          />
        )}
      </button>

      {/* Large Solid Modern Popover Dropdown Menu (Opaque & High Contrast) */}
      {open && (
        <div className="absolute right-0 mt-2.5 w-[390px] max-w-[92vw] max-xl:left-3 max-xl:right-3 sm:max-xl:left-6 sm:max-xl:right-6 max-xl:w-auto max-xl:max-w-none max-xl:top-full max-xl:mt-1 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl z-50 overflow-hidden ring-1 ring-slate-900/10 dark:ring-white/10 animate-in fade-in zoom-in-95 duration-150">
          {/* Header */}
          <div className="p-3.5 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between mb-2.5">
              <div>
                <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                  Custodian Accounts
                </h4>
                <p className="text-[10px] mono text-slate-500 dark:text-slate-400 font-medium">
                  Select one or more people to isolate their exhibits & chats
                </p>
              </div>
              {isMultiActive && (
                <button
                  type="button"
                  onClick={onClearActors}
                  className="text-[11px] mono font-semibold text-rose-600 hover:text-rose-700 dark:text-rose-400 dark:hover:text-rose-300 px-2 py-0.5 rounded-lg bg-rose-50 dark:bg-rose-950/60 hover:bg-rose-100 dark:hover:bg-rose-900/60 transition-colors cursor-pointer"
                >
                  Clear ({selectedActors.length})
                </button>
              )}
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 dark:text-slate-500" />
              <input
                ref={inputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name, role, or institution..."
                className="w-full pl-9 pr-8 py-2 text-base lg:text-xs rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 placeholder-slate-400 dark:placeholder-slate-500 text-slate-900 dark:text-slate-100 font-medium focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-400 focus:border-transparent shadow-sm"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Account Options List (Opaque White, Crisp Contrast) */}
          <div data-lenis-prevent className="max-h-[50vh] xl:max-h-[390px] overflow-y-auto p-2 space-y-1 bg-white dark:bg-slate-900">
            {/* "All People" Option */}
            {!search && (
              <button
                type="button"
                onClick={onClearActors}
                className={`w-full flex items-center justify-between p-3 rounded-xl text-left transition-all cursor-pointer ${
                  !isMultiActive
                    ? 'bg-slate-900 dark:bg-slate-800 text-white shadow-sm border border-slate-800 dark:border-slate-700'
                    : 'bg-slate-50 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200/80 dark:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-10 h-10 rounded-full flex items-center justify-center text-xs font-semibold ${
                      !isMultiActive
                        ? 'bg-slate-800 text-white ring-1 ring-white/20'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 ring-1 ring-slate-300 dark:ring-slate-700'
                    }`}
                  >
                    <Users className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold">All People</div>
                    <div
                      className={`text-[11px] font-medium ${
                        !isMultiActive ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      Entire trial evidence stream ({currentTotal.toLocaleString()} {currentTotal === 1 ? 'record' : 'records'})
                    </div>
                  </div>
                </div>
                {!isMultiActive && <Check className="w-5 h-5 text-emerald-400 stroke-[2.5]" />}
              </button>
            )}

            {filtered.length === 0 && (
              <div className="px-3 py-6 text-center text-xs mono text-slate-500 dark:text-slate-400">
                No people match the current filters.
              </div>
            )}

            {/* Individual People Options */}
            {filtered.map((actor) => {
              const prof = getActorProfile(actor.name);
              const isSelected = selectedActors.includes(actor.name);

              return (
                <button
                  key={actor.name}
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    onToggleActor(actor.name);
                  }}
                  className={`w-full flex items-center justify-between p-2.5 rounded-xl text-left transition-all cursor-pointer group ${
                    isSelected
                      ? 'bg-slate-900 dark:bg-slate-800 text-white shadow-sm border border-slate-800 dark:border-slate-700'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/60 text-slate-900 dark:text-slate-100 border border-transparent hover:border-slate-200 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 pr-2">
                    <ActorAvatar name={actor.name} size="md" active={isSelected} />

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold truncate leading-tight">
                          {prof.shortName}
                        </span>
                        {prof.photo && (
                          <span
                            className={`w-2 h-2 rounded-full ${
                              isSelected ? 'bg-emerald-400' : 'bg-emerald-500'
                            }`}
                            title="Verified portrait available"
                          />
                        )}
                      </div>
                      <div
                        className={`text-xs truncate leading-snug font-medium ${
                          isSelected ? 'text-slate-200' : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {prof.role}
                      </div>
                      <div
                        className={`text-[11px] mono truncate leading-tight mt-0.5 font-medium ${
                          isSelected ? 'text-slate-400' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {prof.organization} • {actor.totalCount}{' '}
                        {actor.totalCount === 1 ? 'record' : 'records'}
                      </div>
                    </div>
                  </div>

                  {/* Multi-Select Checkbox Pill */}
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <div
                      className={`w-5 h-5 rounded-md flex items-center justify-center border-2 transition-all ${
                        isSelected
                          ? 'bg-emerald-500 border-emerald-400 text-white shadow-sm'
                          : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 group-hover:border-slate-400 dark:group-hover:border-slate-500'
                      }`}
                    >
                      {isSelected && <Check className="w-3.5 h-3.5 text-white stroke-[3]" />}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Footer */}
          <div className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px] mono text-slate-600 dark:text-slate-400 font-medium">
            <span>Multiple selection supported</span>
            <span className="font-semibold text-slate-900 dark:text-slate-100">{selectedActors.length} active</span>
          </div>
        </div>
      )}
    </div>
  );
};
