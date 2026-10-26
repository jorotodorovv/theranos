import React, { useState, useRef, useEffect, useMemo } from 'react';
import type { ActorAccountSummary } from '../types';
import { ActorAvatar, getActorProfile, type ActorCategory } from './ActorAvatar';
import {
  Users,
  Search,
  Check,
  ChevronDown,
  X,
  Sparkles,
  UserCheck,
  ShieldAlert,
  Building2,
  FlaskConical,
  Briefcase,
  Cpu,
} from 'lucide-react';

interface ActorAccountFilterProps {
  actors: ActorAccountSummary[];
  selectedActor: string | null;
  onSelectActor: (actor: string | null) => void;
  totalRecords: number;
  visibleCards: number;
}

const CATEGORY_ORDER: ActorCategory[] = [
  'executive',
  'whistleblower',
  'lab_regulatory',
  'finance_legal',
  'board_partner',
  'engineering',
];

const CATEGORY_META: Record<
  ActorCategory | 'all',
  { label: string; shortLabel: string; icon: React.FC<{ className?: string }> }
> = {
  all: { label: 'All Custodians', shortLabel: 'All', icon: Users },
  executive: { label: 'Executive Leadership', shortLabel: 'Executives', icon: Briefcase },
  whistleblower: { label: 'Whistleblowers & Key Witnesses', shortLabel: 'Whistleblower', icon: ShieldAlert },
  lab_regulatory: { label: 'CLIA Lab & Regulatory', shortLabel: 'CLIA Lab', icon: FlaskConical },
  finance_legal: { label: 'Finance & Legal Counsel', shortLabel: 'Legal/Finance', icon: Building2 },
  board_partner: { label: 'Board & Retail Partners', shortLabel: 'Board/Partners', icon: Sparkles },
  engineering: { label: 'Engineering & Assay Ops', shortLabel: 'Engineering', icon: Cpu },
};

/**
 * Popover Account Switcher Trigger & Dropdown Menu (for Navbar)
 */
export const ActorAccountSwitcherTrigger: React.FC<{
  actors: ActorAccountSummary[];
  selectedActor: string | null;
  onSelectActor: (actor: string | null) => void;
  totalRecords: number;
}> = ({ actors, selectedActor, onSelectActor, totalRecords }) => {
  const [open, setOpen] = useState(false);
  const [filterQuery, setFilterQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<ActorCategory | 'all'>('all');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedProfile = selectedActor ? getActorProfile(selectedActor) : null;
  const selectedStats = useMemo(
    () => actors.find((a) => a.name === selectedActor) || null,
    [actors, selectedActor]
  );

  // Close on click outside or Escape
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    if (open) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
      setTimeout(() => inputRef.current?.focus(), 40);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const filteredActors = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    return actors.filter((item) => {
      const meta = getActorProfile(item.name);
      if (activeCategory !== 'all' && meta.category !== activeCategory) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        meta.role.toLowerCase().includes(q) ||
        meta.organization.toLowerCase().includes(q) ||
        meta.categoryLabel.toLowerCase().includes(q)
      );
    });
  }, [actors, filterQuery, activeCategory]);

  const groupedByCategory = useMemo(() => {
    const map = new Map<ActorCategory, ActorAccountSummary[]>();
    for (const cat of CATEGORY_ORDER) {
      map.set(cat, []);
    }
    for (const actor of filteredActors) {
      const meta = getActorProfile(actor.name);
      const list = map.get(meta.category) || [];
      list.push(actor);
      map.set(meta.category, list);
    }
    return Array.from(map.entries()).filter(([_, list]) => list.length > 0);
  }, [filteredActors]);

  return (
    <div ref={containerRef} className="relative">
      {/* Account Trigger Pill */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`group flex items-center gap-2.5 pl-1.5 pr-3 py-1 rounded-full transition-all border shadow-xs cursor-pointer ${
          selectedActor
            ? 'bg-slate-900 text-white border-slate-800 shadow-md ring-2 ring-slate-900/10'
            : 'glass-card text-slate-700 border-white/90 hover:border-slate-300 hover:bg-white/85'
        }`}
        title="Switch custodian profile filter"
      >
        {selectedActor ? (
          <ActorAvatar name={selectedActor} size="xs" active={false} showStatusDot={true} />
        ) : (
          /* Stacked Mini Account Avatars when "All" is active */
          <div className="flex items-center -space-x-1.5 pl-0.5">
            {actors.slice(0, 3).map((a) => (
              <ActorAvatar
                key={a.name}
                name={a.name}
                size="xs"
                showStatusDot={false}
                className="ring-1 ring-white rounded-full"
              />
            ))}
          </div>
        )}

        <div className="flex flex-col items-start text-left leading-tight">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-semibold tracking-tight whitespace-nowrap">
              {selectedActor ? selectedProfile?.shortName : 'All Accounts'}
            </span>
            <span
              className={`text-[10px] mono px-1.5 py-0.2 rounded-full font-medium ${
                selectedActor
                  ? 'bg-white/15 text-emerald-300'
                  : 'bg-slate-200/75 text-slate-600'
              }`}
            >
              {selectedStats ? selectedStats.totalCount : actors.length}
            </span>
          </div>
          <span
            className={`text-[9px] mono truncate max-w-[120px] hidden sm:inline ${
              selectedActor ? 'text-slate-300' : 'text-slate-400'
            }`}
          >
            {selectedProfile ? selectedProfile.role.split('•')[0].trim() : 'Switch Custodian'}
          </span>
        </div>

        {selectedActor ? (
          <span
            onClick={(e) => {
              e.stopPropagation();
              onSelectActor(null);
            }}
            className="ml-0.5 p-0.5 rounded-full hover:bg-white/20 text-slate-300 hover:text-white transition-colors"
            title="Clear account filter"
          >
            <X className="w-3.5 h-3.5" />
          </span>
        ) : (
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
              open ? 'rotate-180 text-slate-700' : ''
            }`}
          />
        )}
      </button>

      {/* Account Switcher Dropdown Popover */}
      {open && (
        <div className="fixed sm:absolute right-4 sm:right-0 left-4 sm:left-auto mt-2.5 sm:w-[410px] rounded-2xl glass-panel border border-white/95 shadow-[0_24px_60px_rgba(15,23,42,0.18)] z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
          {/* Popover Header */}
          <div className="px-4 pt-4 pb-3 bg-white/60 border-b border-slate-200/70">
            <div className="flex items-center justify-between mb-2.5">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-slate-900 text-white">
                  <UserCheck className="w-3.5 h-3.5" />
                </span>
                <div>
                  <h4 className="text-xs font-semibold text-slate-900 tracking-tight">
                    Custodian Account Switcher
                  </h4>
                  <p className="text-[10px] mono text-slate-500">
                    Filter trial evidence by person or role ({actors.length} profiles)
                  </p>
                </div>
              </div>
              {selectedActor && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectActor(null);
                    setOpen(false);
                  }}
                  className="text-[11px] mono font-medium text-rose-600 hover:text-rose-700 px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100/80 transition-colors"
                >
                  Reset All
                </button>
              )}
            </div>

            {/* Search Input inside Account Switcher */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
              <input
                ref={inputRef}
                type="text"
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                placeholder="Find person, title, or department (e.g. Lab, CEO, Shultz)..."
                className="w-full pl-8 pr-8 py-1.5 text-xs rounded-xl bg-white/85 border border-slate-200/90 placeholder-slate-400 text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
              {filterQuery && (
                <button
                  type="button"
                  onClick={() => setFilterQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Quick Department Category Filter Pills */}
            <div className="flex items-center gap-1 overflow-x-auto pt-2.5 pb-0.5 no-scrollbar">
              {(['all', ...CATEGORY_ORDER] as const).map((cat) => {
                const meta = CATEGORY_META[cat];
                const isActive = activeCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveCategory(cat)}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-medium whitespace-nowrap transition-all ${
                      isActive
                        ? 'bg-slate-900 text-white shadow-xs'
                        : 'bg-slate-100/80 text-slate-600 hover:bg-slate-200/75'
                    }`}
                  >
                    {meta.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Account List Body */}
          <div className="max-h-[380px] overflow-y-auto p-2 space-y-3 bg-white/40">
            {/* "All Custodians" Master Account Option */}
            {activeCategory === 'all' && !filterQuery && (
              <button
                type="button"
                onClick={() => {
                  onSelectActor(null);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between p-2.5 rounded-xl transition-all text-left group ${
                  selectedActor === null
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'hover:bg-white/85 text-slate-800'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-10 h-10 rounded-full flex items-center justify-center border ${
                      selectedActor === null
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                        : 'bg-slate-100 border-slate-200 text-slate-700'
                    }`}
                  >
                    <Users className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold flex items-center gap-1.5">
                      <span>All Trial Custodians</span>
                      <span
                        className={`text-[10px] mono px-1.5 py-0.2 rounded-full ${
                          selectedActor === null
                            ? 'bg-white/15 text-emerald-300'
                            : 'bg-slate-200/70 text-slate-600'
                        }`}
                      >
                        {actors.length} accounts
                      </span>
                    </div>
                    <p
                      className={`text-[11px] ${
                        selectedActor === null ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      Complete unfiltered courtroom evidence stream
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`text-[11px] mono font-semibold ${
                      selectedActor === null ? 'text-emerald-300' : 'text-slate-500'
                    }`}
                  >
                    {totalRecords}
                  </span>
                  {selectedActor === null && <Check className="w-4 h-4 text-emerald-400" />}
                </div>
              </button>
            )}

            {/* Grouped Actor Profiles */}
            {groupedByCategory.length === 0 ? (
              <div className="py-10 text-center text-xs mono text-slate-400">
                No custodian profiles match "{filterQuery}"
              </div>
            ) : (
              groupedByCategory.map(([cat, list]) => {
                const catInfo = CATEGORY_META[cat];
                const CatIcon = catInfo.icon;
                return (
                  <div key={cat} className="space-y-1">
                    <div className="flex items-center gap-1.5 px-2.5 py-1 text-[10px] mono font-semibold uppercase tracking-wider text-slate-400">
                      <CatIcon className="w-3 h-3 text-slate-400" />
                      <span>{catInfo.label}</span>
                      <span className="ml-auto text-slate-300">{list.length}</span>
                    </div>

                    {list.map((actor) => {
                      const profile = getActorProfile(actor.name);
                      const isSelected = selectedActor === actor.name;

                      return (
                        <button
                          key={actor.name}
                          type="button"
                          onClick={() => {
                            onSelectActor(isSelected ? null : actor.name);
                            setOpen(false);
                          }}
                          className={`w-full flex items-center justify-between p-2 rounded-xl transition-all text-left group ${
                            isSelected
                              ? 'bg-slate-900 text-white shadow-md'
                              : 'hover:bg-white/90 text-slate-800'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0 pr-2">
                            <ActorAvatar
                              name={actor.name}
                              size="md"
                              active={isSelected}
                              showStatusDot={true}
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-semibold truncate">
                                  {actor.name}
                                </span>
                                {actor.name === 'Tyler Shultz' && (
                                  <span className="text-[9px] mono px-1.5 py-0.2 rounded-full bg-rose-500/20 text-rose-600 font-semibold border border-rose-300/50">
                                    KEY WITNESS
                                  </span>
                                )}
                              </div>
                              <p
                                className={`text-[11px] truncate ${
                                  isSelected ? 'text-slate-300' : 'text-slate-500'
                                }`}
                              >
                                {profile.role}
                              </p>
                              {/* Track Breakdown Mini Dots */}
                              <div className="flex items-center gap-2 mt-0.5 text-[9px] mono">
                                {actor.tracks.public_representation > 0 && (
                                  <span
                                    className={`flex items-center gap-1 ${
                                      isSelected ? 'text-teal-300' : 'text-teal-700'
                                    }`}
                                  >
                                    <span className="w-1.5 h-1.5 rounded-full bg-teal-500"></span>
                                    {actor.tracks.public_representation} pub
                                  </span>
                                )}
                                {actor.tracks.regulatory > 0 && (
                                  <span
                                    className={`flex items-center gap-1 ${
                                      isSelected ? 'text-amber-300' : 'text-amber-700'
                                    }`}
                                  >
                                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                                    {actor.tracks.regulatory} reg
                                  </span>
                                )}
                                {actor.tracks.private_reality > 0 && (
                                  <span
                                    className={`flex items-center gap-1 ${
                                      isSelected ? 'text-rose-300' : 'text-rose-700'
                                    }`}
                                  >
                                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                                    {actor.tracks.private_reality} priv
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 flex-shrink-0">
                            <span
                              className={`text-[11px] mono px-2 py-0.5 rounded-full font-semibold ${
                                isSelected
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                                  : 'bg-slate-100 text-slate-600 group-hover:bg-slate-200/80'
                              }`}
                            >
                              {actor.totalCount}
                            </span>
                            {isSelected && <Check className="w-4 h-4 text-emerald-400" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                );
              })
            )}
          </div>

          {/* Popover Footer */}
          <div className="px-4 py-2.5 bg-slate-50/90 border-t border-slate-200/70 flex items-center justify-between text-[10px] mono text-slate-500">
            <span>Click any profile to isolate their exhibits</span>
            <span>ESC to close</span>
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * Interactive Circular Avatar Account Filter Dock (Horizontal Profile Bar + Expandable Account Grid)
 */
export const ActorProfileDock: React.FC<ActorAccountFilterProps> = ({
  actors,
  selectedActor,
  onSelectActor,
  totalRecords,
  visibleCards,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<ActorCategory | 'all'>('all');

  const selectedProfile = selectedActor ? getActorProfile(selectedActor) : null;
  const selectedStats = useMemo(
    () => actors.find((a) => a.name === selectedActor) || null,
    [actors, selectedActor]
  );

  const filteredActors = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return actors.filter((a) => {
      const meta = getActorProfile(a.name);
      if (selectedCategory !== 'all' && meta.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        meta.role.toLowerCase().includes(q) ||
        meta.organization.toLowerCase().includes(q)
      );
    });
  }, [actors, searchText, selectedCategory]);

  if (!actors.length) return null;

  return (
    <section
      aria-label="Custodian Account Filter"
      className="glass-panel rounded-2xl p-4 sm:p-5 mb-6 border border-white/85 shadow-sm transition-all"
    >
      {/* Top Row: Title, Active Profile Banner or Category Filter Pills, and Directory Toggle */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3.5 mb-3.5 border-b border-slate-200/60">
        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.7)]"></span>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-800 mono">
              Custodian Account Filter
            </h2>
          </div>
          <span className="text-[11px] mono px-2 py-0.5 rounded-full bg-slate-200/70 text-slate-600 font-medium">
            {actors.length} Profiles
          </span>
          <span className="text-xs text-slate-400 hidden sm:inline">•</span>
          <span className="text-xs text-slate-500 hidden sm:inline">
            Select a profile circle to switch custodian perspective
          </span>
        </div>

        {/* Category Filter Pills & Directory Expand Button */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {(['all', 'executive', 'whistleblower', 'lab_regulatory', 'finance_legal', 'board_partner'] as const).map(
            (cat) => {
              const info = CATEGORY_META[cat];
              const isActive = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-all cursor-pointer ${
                    isActive
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'glass-card text-slate-600 hover:text-slate-900 hover:bg-white/80'
                  }`}
                >
                  {info.shortLabel}
                </button>
              );
            }
          )}

          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className={`ml-1 flex items-center gap-1 px-3 py-1 rounded-full text-[11px] mono font-medium transition-all border cursor-pointer ${
              expanded
                ? 'bg-slate-800 text-white border-slate-800'
                : 'bg-white/75 text-slate-700 border-white hover:bg-white'
            }`}
          >
            <span>{expanded ? 'Compact Dock' : 'Account Grid'}</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform duration-200 ${
                expanded ? 'rotate-180' : ''
              }`}
            />
          </button>
        </div>
      </div>

      {/* Horizontal Circular Avatar Profile Carousel (Default View) */}
      {!expanded ? (
        <div className="flex items-stretch gap-2 sm:gap-3 overflow-x-auto pb-1.5 pt-0.5 px-0.5">
          {/* "All Custodians" Master Circle Button */}
          <button
            type="button"
            onClick={() => onSelectActor(null)}
            className={`group flex flex-col items-center justify-start min-w-[78px] max-w-[86px] p-2 rounded-2xl transition-all cursor-pointer flex-shrink-0 border ${
              selectedActor === null
                ? 'bg-slate-900 text-white border-slate-900 shadow-md -translate-y-0.5'
                : 'glass-card border-white/80 text-slate-700 hover:bg-white/85 hover:-translate-y-0.5'
            }`}
          >
            <div className="relative mb-1.5">
              <div
                className={`w-12 h-12 rounded-full flex items-center justify-center transition-all ${
                  selectedActor === null
                    ? 'bg-gradient-to-br from-emerald-500 to-teal-700 text-white ring-2 ring-emerald-400 ring-offset-2 ring-offset-slate-900 shadow-[0_0_16px_rgba(16,185,129,0.5)]'
                    : 'bg-gradient-to-br from-slate-700 to-slate-900 text-white ring-1 ring-white/90 group-hover:ring-2 group-hover:ring-slate-300'
                }`}
              >
                <Users className="w-5 h-5" />
              </div>
              <span
                className={`absolute -top-1 -right-1.5 text-[10px] px-1.5 py-0.5 rounded-full font-semibold mono leading-none border shadow-xs ${
                  selectedActor === null
                    ? 'bg-white text-slate-900 border-white'
                    : 'bg-white/95 text-slate-700 border-slate-200'
                }`}
              >
                All
              </span>
            </div>
            <span className="text-[11px] font-semibold tracking-tight truncate w-full text-center">
              All Accounts
            </span>
            <span
              className={`text-[9px] mono truncate w-full text-center mt-0.5 ${
                selectedActor === null ? 'text-emerald-300' : 'text-slate-400'
              }`}
            >
              {totalRecords} items
            </span>
          </button>

          {/* Individual Custodian Profile Circles */}
          {filteredActors.map((actor) => {
            const profile = getActorProfile(actor.name);
            const isSelected = selectedActor === actor.name;

            return (
              <button
                key={actor.name}
                type="button"
                onClick={() => onSelectActor(isSelected ? null : actor.name)}
                title={`${actor.name} — ${profile.role} (${actor.totalCount} records)`}
                className={`group flex flex-col items-center justify-start min-w-[82px] max-w-[92px] p-2 rounded-2xl transition-all cursor-pointer flex-shrink-0 border ${
                  isSelected
                    ? 'bg-slate-900 text-white border-slate-900 shadow-md -translate-y-0.5'
                    : 'glass-card border-white/80 text-slate-700 hover:bg-white/90 hover:-translate-y-0.5'
                }`}
              >
                <div className="mb-1.5">
                  <ActorAvatar
                    name={actor.name}
                    size="lg"
                    active={isSelected}
                    showStatusDot={true}
                    badgeCount={actor.totalCount}
                  />
                </div>
                <span
                  className={`text-[11px] font-semibold tracking-tight truncate w-full text-center ${
                    isSelected ? 'text-white' : 'text-slate-800 group-hover:text-slate-950'
                  }`}
                >
                  {profile.shortName}
                </span>
                <span
                  className={`text-[9px] mono truncate w-full text-center mt-0.5 ${
                    isSelected ? 'text-slate-300' : 'text-slate-400 group-hover:text-slate-600'
                  }`}
                >
                  {profile.role.split('•')[0].trim()}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        /* Expanded Account Switcher Grid Directory */
        <div className="space-y-4 pt-1 animate-in fade-in duration-150">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Filter custodian accounts by name, role, or lab unit..."
                className="w-full pl-9 pr-8 py-1.5 text-xs rounded-full bg-white/80 border border-slate-200/90 text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
              {searchText && (
                <button
                  type="button"
                  onClick={() => setSearchText('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <div className="text-[11px] mono text-slate-500">
              Showing <span className="font-semibold text-slate-800">{filteredActors.length}</span> of{' '}
              {actors.length} custodian accounts
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2.5 max-h-[380px] overflow-y-auto pr-1">
            {filteredActors.map((actor) => {
              const profile = getActorProfile(actor.name);
              const isSelected = selectedActor === actor.name;

              return (
                <button
                  key={actor.name}
                  type="button"
                  onClick={() => onSelectActor(isSelected ? null : actor.name)}
                  className={`flex items-center gap-3 p-3 rounded-2xl border text-left transition-all cursor-pointer group ${
                    isSelected
                      ? 'bg-slate-900 text-white border-slate-900 shadow-md'
                      : 'glass-card border-white/85 hover:bg-white/95 text-slate-800'
                  }`}
                >
                  <ActorAvatar
                    name={actor.name}
                    size="lg"
                    active={isSelected}
                    showStatusDot={true}
                    badgeCount={actor.totalCount}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold truncate">{actor.name}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />}
                    </div>
                    <p
                      className={`text-[11px] truncate ${
                        isSelected ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {profile.role}
                    </p>
                    <div className="flex items-center gap-2 mt-1 text-[10px] mono">
                      <span
                        className={`px-1.5 py-0.2 rounded text-[9px] border ${
                          isSelected
                            ? 'bg-white/10 text-slate-200 border-white/20'
                            : profile.badgeBg
                        }`}
                      >
                        {profile.organization}
                      </span>
                      <span className={isSelected ? 'text-emerald-300' : 'text-slate-400'}>
                        {actor.sentCount}↑ {actor.receivedCount}↓
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Active Custodian Profile Inspector Strip (Appears when an account is selected) */}
      {selectedActor && selectedProfile && selectedStats && (
        <div className="mt-3.5 pt-3.5 border-t border-slate-200/70 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-in fade-in duration-150">
          <div className="flex items-center gap-3">
            <ActorAvatar name={selectedActor} size="md" active={true} showStatusDot={true} />
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-bold text-slate-900">{selectedActor}</span>
                <span
                  className={`text-[10px] mono px-2 py-0.5 rounded-full border font-medium ${selectedProfile.badgeBg}`}
                >
                  {selectedProfile.role}
                </span>
                <span className="text-[10px] mono px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                  {selectedProfile.organization}
                </span>
              </div>
              <div className="flex items-center gap-3 mt-1 text-[11px] mono text-slate-500 flex-wrap">
                <span>
                  <strong className="text-slate-800">{selectedStats.totalCount}</strong> total records
                </span>
                <span>•</span>
                <span>
                  <strong className="text-slate-700">{selectedStats.sentCount}</strong> authored
                </span>
                <span>•</span>
                <span>
                  <strong className="text-slate-700">{selectedStats.receivedCount}</strong> received
                </span>
                <span>•</span>
                <span className="text-teal-700">
                  {selectedStats.tracks.public_representation} public
                </span>
                <span className="text-amber-700">
                  {selectedStats.tracks.regulatory} regulatory
                </span>
                <span className="text-rose-700">
                  {selectedStats.tracks.private_reality} private
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-center">
            <span className="text-[11px] mono text-slate-500">
              Showing <strong className="text-slate-900">{visibleCards}</strong> timeline cards
            </span>
            <button
              type="button"
              onClick={() => onSelectActor(null)}
              className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium transition-colors shadow-xs cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Clear Account Filter</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
