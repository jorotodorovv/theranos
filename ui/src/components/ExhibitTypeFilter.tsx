import React, { useState, useRef, useEffect } from 'react';
import { Check, ChevronDown, X, Layers, Mail, MessageSquare, Camera, Headphones, FileSpreadsheet, FileText, Newspaper } from 'lucide-react';
import { EXHIBIT_TYPES, type ExhibitType } from '../utils/exhibitTypes';

interface ExhibitTypeFilterProps {
  selectedTypes: string[];
  onToggleType: (type: string) => void;
  onClearTypes: () => void;
}

const TYPE_ICONS: Record<ExhibitType, React.ComponentType<{ className?: string }>> = {
  email: Mail,
  message: MessageSquare,
  photo: Camera,
  audio: Headphones,
  spreadsheet: FileSpreadsheet,
  document: FileText,
  news: Newspaper,
};

/** Multi-select dropdown pill filtering cards by exhibit type (email, message, photo, ...). */
export const ExhibitTypeFilter: React.FC<ExhibitTypeFilterProps> = ({
  selectedTypes,
  onToggleType,
  onClearTypes,
}) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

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
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const isActive = selectedTypes.length > 0;
  const firstInfo = EXHIBIT_TYPES.find((t) => t.id === selectedTypes[0]);

  return (
    <div ref={ref} className="xl:relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`flex items-center gap-2 pl-3 pr-3.5 py-1.5 rounded-full transition-all border shadow-sm cursor-pointer select-none ${
          isActive
            ? 'bg-slate-900 dark:bg-white/[0.14] text-white border-slate-900 dark:border-white/[0.22] ring-2 ring-slate-900/15 dark:ring-white/[0.08]'
            : 'glass-card text-slate-800 dark:text-zinc-200 border-white/90 dark:border-white/[0.09] hover:bg-white dark:hover:bg-white/[0.08] hover:border-slate-300 dark:hover:border-white/[0.16]'
        }`}
      >
        <Layers className="w-3.5 h-3.5" />
        <span className="text-xs font-semibold tracking-tight whitespace-nowrap">
          {!isActive
            ? 'Exhibit Type'
            : selectedTypes.length === 1
            ? firstInfo?.label ?? selectedTypes[0]
            : `${selectedTypes.length} Types`}
        </span>
        {isActive ? (
          <span
            onClick={(e) => {
              e.stopPropagation();
              onClearTypes();
            }}
            title="Clear exhibit type filters"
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
        <div className="absolute right-0 mt-2.5 w-[280px] max-w-[92vw] max-xl:left-3 max-xl:right-3 sm:max-xl:left-6 sm:max-xl:right-6 max-xl:w-auto max-xl:max-w-none max-xl:top-full max-xl:mt-1 rounded-2xl bg-white dark:bg-[#13151b] border border-slate-200 dark:border-white/[0.1] shadow-2xl z-50 overflow-hidden ring-1 ring-slate-900/10 dark:ring-white/[0.06] animate-in fade-in zoom-in-95 duration-150">
          <div className="p-3.5 bg-slate-50 dark:bg-[#0d0e13] border-b border-slate-200 dark:border-white/[0.08] flex items-center justify-between">
            <div>
              <h4 className="text-xs font-bold text-slate-900 dark:text-zinc-100 tracking-tight">Exhibit Types</h4>
              <p className="text-[10px] mono text-slate-500 dark:text-zinc-400 font-medium">Select one or more types</p>
            </div>
            {isActive && (
              <button
                type="button"
                onClick={onClearTypes}
                className="text-[11px] mono font-semibold text-rose-600 hover:text-rose-700 dark:text-rose-300 dark:hover:text-rose-200 px-2 py-0.5 rounded-lg bg-rose-50 dark:bg-rose-400/10 hover:bg-rose-100 dark:hover:bg-rose-400/20 border border-transparent dark:border-rose-400/20 transition-colors cursor-pointer"
              >
                Clear ({selectedTypes.length})
              </button>
            )}
          </div>
          <div className="p-2 space-y-1">
            {EXHIBIT_TYPES.map((t) => {
              const Icon = TYPE_ICONS[t.id];
              const selected = selectedTypes.includes(t.id);
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onToggleType(t.id)}
                  className={`w-full flex items-center justify-between p-2.5 rounded-xl text-left transition-all cursor-pointer ${
                    selected
                      ? 'bg-slate-900 dark:bg-white/[0.11] text-white border border-slate-800 dark:border-white/[0.18]'
                      : 'hover:bg-slate-50 dark:hover:bg-white/[0.05] text-slate-900 dark:text-zinc-100 border border-transparent hover:border-slate-200 dark:hover:border-white/[0.09]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-8 h-8 rounded-full flex items-center justify-center ${
                        selected ? 'bg-slate-800 dark:bg-white/[0.12] ring-1 ring-white/20' : 'bg-slate-100 dark:bg-white/[0.07] text-slate-600 dark:text-zinc-300'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-bold leading-tight">{t.label}</div>
                      <div className={`text-[11px] font-medium truncate ${selected ? 'text-slate-300 dark:text-zinc-300' : 'text-slate-500 dark:text-zinc-400'}`}>
                        {t.description}
                      </div>
                    </div>
                  </div>
                  {selected && <Check className="w-4 h-4 text-emerald-400 stroke-[2.5] flex-shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
