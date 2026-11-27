import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, FlaskConical, Hash, Search, Tag, X } from 'lucide-react';
import type { TagCatalogItem } from '../types';
import { filterDisplayTags, formatTagLabel } from '../utils/formatters';
import { LAB_SCIENCE_TAGS } from '../utils/tags';

interface TopicFilterProps {
  selectedTags: string[];
  onToggleTag: (tag: string) => void;
  onClearTags: () => void;
  /** Tag catalog from the server (labels and visibility). */
  catalog: TagCatalogItem[];
  /** Records per tag under every active filter except the tag selection. */
  counts: Record<string, number>;
}

interface TopicRow {
  tag: string;
  label: string;
  count: number;
}

const LAB_SET = new Set(LAB_SCIENCE_TAGS);

/** Multi-select dropdown pill filtering cards by topic tag; a card matches when it has any selected tag. */
export const TopicFilter: React.FC<TopicFilterProps> = ({
  selectedTags,
  onToggleTag,
  onClearTags,
  catalog,
  counts,
}) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    const focusTimer = setTimeout(() => inputRef.current?.focus(), 40);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
      clearTimeout(focusTimer);
    };
  }, [open]);

  // Every visible tag that has records under the current filters, plus anything already selected
  const rows = useMemo<TopicRow[]>(() => {
    const keys = new Set<string>([...catalog.map((t) => t.tag.toLowerCase()), ...Object.keys(counts)]);
    const visible = filterDisplayTags([...keys]);
    return visible
      .map((tag) => ({ tag, label: formatTagLabel(tag), count: counts[tag] ?? 0 }))
      .filter((r) => r.count > 0 || selectedTags.includes(r.tag))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  }, [catalog, counts, selectedTags]);

  const q = search.trim().toLowerCase();
  const matches = (r: TopicRow) => !q || r.label.toLowerCase().includes(q) || r.tag.includes(q);

  const labRows = useMemo(() => {
    const byTag = new Map(rows.map((r) => [r.tag, r]));
    return LAB_SCIENCE_TAGS.map((t) => byTag.get(t)).filter((r): r is TopicRow => Boolean(r));
  }, [rows]);

  const shownLab = labRows.filter(matches);
  const shownOther = rows.filter((r) => !LAB_SET.has(r.tag) && matches(r));

  const isActive = selectedTags.length > 0;
  const labTags = labRows.map((r) => r.tag);
  const labAllSelected = labTags.length > 0 && labTags.every((t) => selectedTags.includes(t));

  const renderRow = (r: TopicRow) => {
    const selected = selectedTags.includes(r.tag);
    return (
      <button
        key={r.tag}
        type="button"
        role="menuitemcheckbox"
        aria-checked={selected}
        onClick={() => onToggleTag(r.tag)}
        className={`w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-xl text-left transition-all cursor-pointer ${
          selected
            ? 'bg-slate-900 dark:bg-white/[0.11] text-white border border-slate-800 dark:border-white/[0.18]'
            : 'hover:bg-slate-50 dark:hover:bg-white/[0.05] text-slate-900 dark:text-zinc-100 border border-transparent hover:border-slate-200 dark:hover:border-white/[0.09]'
        }`}
      >
        <span className="flex items-center gap-2 min-w-0">
          <Hash className={`w-3.5 h-3.5 shrink-0 ${selected ? 'text-slate-300' : 'text-slate-400 dark:text-zinc-500'}`} />
          <span className="text-[13px] font-semibold leading-tight truncate">{r.label}</span>
        </span>
        <span className="flex items-center gap-2 shrink-0">
          <span
            className={`text-[10.5px] mono font-medium ${
              selected ? 'text-slate-300 dark:text-zinc-300' : 'text-slate-500 dark:text-zinc-400'
            }`}
          >
            {r.count.toLocaleString()}
          </span>
          {selected ? (
            <Check className="w-4 h-4 text-emerald-400 stroke-[2.5]" />
          ) : (
            <span className="w-4 h-4" aria-hidden="true" />
          )}
        </span>
      </button>
    );
  };

  const sectionHeading = (icon: React.ReactNode, label: string, action?: React.ReactNode) => (
    <div className="flex items-center justify-between px-2.5 pt-2 pb-1">
      <span className="flex items-center gap-1.5 text-[10px] mono font-semibold uppercase tracking-[0.08em] text-slate-400 dark:text-zinc-500">
        {icon}
        {label}
      </span>
      {action}
    </div>
  );

  return (
    <div ref={ref} className="xl:relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`flex items-center gap-2 pl-3 pr-3.5 py-1.5 rounded-full transition-all border shadow-sm cursor-pointer select-none ${
          isActive
            ? 'bg-slate-900 dark:bg-white/[0.14] text-white border-slate-900 dark:border-white/[0.22] ring-2 ring-slate-900/15 dark:ring-white/[0.08]'
            : 'glass-card text-slate-800 dark:text-zinc-200 border-white/90 dark:border-white/[0.09] hover:bg-white dark:hover:bg-white/[0.08] hover:border-slate-300 dark:hover:border-white/[0.16]'
        }`}
      >
        <Tag className="w-3.5 h-3.5" />
        <span className="text-xs font-semibold tracking-tight whitespace-nowrap">
          {!isActive
            ? 'Topics'
            : selectedTags.length === 1
            ? formatTagLabel(selectedTags[0])
            : `${selectedTags.length} Topics`}
        </span>
        {isActive ? (
          <span
            onClick={(e) => {
              e.stopPropagation();
              onClearTags();
            }}
            title="Clear topic filters"
            className="p-0.5 rounded-full hover:bg-white/20 dark:hover:bg-white/[0.16] text-slate-300 hover:text-white transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </span>
        ) : (
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
          />
        )}
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-2.5 w-[320px] max-w-[92vw] max-xl:left-3 max-xl:right-3 sm:max-xl:left-6 sm:max-xl:right-6 max-xl:w-auto max-xl:max-w-none max-xl:top-full max-xl:mt-1 rounded-2xl bg-white dark:bg-[#13151b] border border-slate-200 dark:border-white/[0.1] shadow-2xl z-50 overflow-hidden ring-1 ring-slate-900/10 dark:ring-white/[0.06] animate-in fade-in zoom-in-95 duration-150"
        >
          <div className="p-3.5 bg-slate-50 dark:bg-[#0d0e13] border-b border-slate-200 dark:border-white/[0.08]">
            <div className="flex items-center justify-between mb-2.5">
              <div>
                <h4 className="text-xs font-bold text-slate-900 dark:text-zinc-100 tracking-tight">Topics</h4>
                <p className="text-[10px] mono text-slate-500 dark:text-zinc-400 font-medium">
                  Shows records tagged with any selected topic
                </p>
              </div>
              {isActive && (
                <button
                  type="button"
                  onClick={onClearTags}
                  className="text-[11px] mono font-semibold text-rose-600 hover:text-rose-700 dark:text-rose-300 dark:hover:text-rose-200 px-2 py-0.5 rounded-lg bg-rose-50 dark:bg-rose-400/10 hover:bg-rose-100 dark:hover:bg-rose-400/20 border border-transparent dark:border-rose-400/20 transition-colors cursor-pointer"
                >
                  Clear ({selectedTags.length})
                </button>
              )}
            </div>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 dark:text-zinc-500" />
              <input
                ref={inputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Find a topic..."
                aria-label="Find a topic"
                className="w-full pl-9 pr-8 py-2 text-base lg:text-xs rounded-xl bg-white dark:bg-[#171921] border border-slate-300 dark:border-white/[0.1] placeholder-slate-400 dark:placeholder-zinc-500 text-slate-900 dark:text-zinc-100 font-medium focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-white/20 focus:border-transparent shadow-sm"
              />
              {search && (
                <button
                  type="button"
                  aria-label="Clear topic search"
                  onClick={() => setSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:text-zinc-500 dark:hover:text-zinc-300 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div data-lenis-prevent className="max-h-[50vh] xl:max-h-[420px] overflow-y-auto p-2 bg-white dark:bg-[#13151b]">
            {shownLab.length > 0 && (
              <div className="space-y-0.5 mb-1">
                {sectionHeading(
                  <FlaskConical className="w-3 h-3" />,
                  'Lab & Science',
                  !q && labTags.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => {
                        for (const t of labTags) {
                          if (labAllSelected ? selectedTags.includes(t) : !selectedTags.includes(t)) onToggleTag(t);
                        }
                      }}
                      className="text-[10.5px] mono font-semibold text-emerald-700 hover:text-emerald-800 dark:text-emerald-300 dark:hover:text-emerald-200 cursor-pointer"
                    >
                      {labAllSelected ? 'Deselect all' : 'Select all'}
                    </button>
                  ) : undefined
                )}
                {shownLab.map(renderRow)}
              </div>
            )}

            {shownOther.length > 0 && (
              <div className="space-y-0.5">
                {sectionHeading(<Hash className="w-3 h-3" />, shownLab.length > 0 ? 'All other topics' : 'Topics')}
                {shownOther.map(renderRow)}
              </div>
            )}

            {shownLab.length === 0 && shownOther.length === 0 && (
              <p className="px-3 py-6 text-center text-xs text-slate-500 dark:text-zinc-400">
                {rows.length === 0 ? 'No tagged records match the current filters.' : `No topics match "${search.trim()}".`}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
