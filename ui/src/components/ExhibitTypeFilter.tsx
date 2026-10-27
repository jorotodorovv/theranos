import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Layers,
  Search,
  Check,
  ChevronDown,
  X,
  Sparkles,
} from 'lucide-react';
import {
  EXHIBIT_TYPES,
  EXHIBIT_TYPE_MAP,
  type ExhibitTypeId,
} from '../utils/exhibitTypes';
import { FileDocumentIcon } from './FileExtensionBadge';

interface ExhibitTypeSwitcherTriggerProps {
  selectedExhibitTypes: ExhibitTypeId[];
  onToggleExhibitType: (type: ExhibitTypeId) => void;
  onClearExhibitTypes: () => void;
  typeCounts?: Record<ExhibitTypeId, number>;
  totalRecords: number;
}

export const ExhibitTypeSwitcherTrigger: React.FC<ExhibitTypeSwitcherTriggerProps> = ({
  selectedExhibitTypes,
  onToggleExhibitType,
  onClearExhibitTypes,
  typeCounts = {} as Record<ExhibitTypeId, number>,
  totalRecords,
}) => {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const popoverRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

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

  const filteredTypes = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return EXHIBIT_TYPES;
    return EXHIBIT_TYPES.filter(
      (t) =>
        t.label.toLowerCase().includes(q) ||
        t.extension.toLowerCase().includes(q) ||
        t.extensionsList.some((ext) => ext.toLowerCase().includes(q)) ||
        t.description.toLowerCase().includes(q)
    );
  }, [search]);

  const isMultiActive = selectedExhibitTypes.length > 0;

  return (
    <div ref={popoverRef} className="relative">
      {/* Navbar Trigger Button */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`flex items-center gap-2 pl-2.5 pr-3.5 py-1.5 rounded-full transition-all border shadow-sm cursor-pointer select-none ${
          isMultiActive
            ? 'bg-slate-900 text-white border-slate-900 ring-2 ring-slate-900/15'
            : 'glass-card text-slate-800 border-white/90 hover:bg-white hover:border-slate-300'
        }`}
      >
        {isMultiActive ? (
          <div className="flex items-center -space-x-1">
            {selectedExhibitTypes.slice(0, 3).map((typeId) => {
              const meta = EXHIBIT_TYPE_MAP[typeId];
              const Icon = meta.icon;
              return (
                <span
                  key={typeId}
                  className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold border-2 border-slate-900 ${meta.theme.activeBg} text-white shadow-xs`}
                  title={meta.label}
                >
                  <Icon className="w-3 h-3" />
                </span>
              );
            })}
            {selectedExhibitTypes.length > 3 && (
              <span className="w-6 h-6 rounded-full bg-slate-800 border-2 border-slate-900 text-[10px] text-white flex items-center justify-center font-bold">
                +{selectedExhibitTypes.length - 3}
              </span>
            )}
          </div>
        ) : (
          <span className="w-6 h-6 rounded-full bg-slate-200/90 text-slate-700 flex items-center justify-center text-xs">
            <Layers className="w-3.5 h-3.5" />
          </span>
        )}

        <div className="flex items-center gap-1.5">
          <span className="text-xs font-semibold tracking-tight">
            {!isMultiActive
              ? 'Exhibit Types'
              : selectedExhibitTypes.length === 1
              ? `${EXHIBIT_TYPE_MAP[selectedExhibitTypes[0]].label} (${EXHIBIT_TYPE_MAP[selectedExhibitTypes[0]].extension})`
              : `${selectedExhibitTypes.length} Types Filtered`}
          </span>
          {isMultiActive && (
            <span className="text-[10px] mono px-1.5 py-0.5 rounded-full bg-emerald-500/25 text-emerald-300 font-semibold">
              {selectedExhibitTypes.length}
            </span>
          )}
        </div>

        {isMultiActive ? (
          <span
            onClick={(e) => {
              e.stopPropagation();
              onClearExhibitTypes();
            }}
            title="Clear all exhibit type filters"
            className="p-0.5 rounded-full hover:bg-white/20 text-slate-300 hover:text-white transition-colors ml-0.5"
          >
            <X className="w-3.5 h-3.5" />
          </span>
        ) : (
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
              open ? 'rotate-180' : ''
            }`}
          />
        )}
      </button>

      {/* Solid Opaque High-Contrast Popover */}
      {open && (
        <div className="absolute right-0 sm:right-auto sm:left-0 mt-2 w-[340px] sm:w-[400px] rounded-2xl bg-white border border-slate-200/90 shadow-2xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
          {/* Header */}
          <div className="p-4 bg-slate-900 text-white flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-bold tracking-tight">
                  Admitted Exhibit Types
                </h3>
              </div>
              <p className="text-[11px] text-slate-300 mt-0.5">
                Filter by media extension, format, and documentary evidence
              </p>
            </div>
            {isMultiActive && (
              <button
                type="button"
                onClick={onClearExhibitTypes}
                className="text-[11px] mono text-rose-300 hover:text-white underline cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>

          {/* Quick Search Box */}
          <div className="p-3 bg-slate-50/80 border-b border-slate-100">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
              <input
                ref={inputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search formats e.g. .mp3, .pdf, spreadsheet..."
                className="w-full pl-8 pr-7 py-1.5 text-xs rounded-lg bg-white border border-slate-200 text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-400/40"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {/* Types List */}
          <div className="max-h-[380px] overflow-y-auto p-2 space-y-1.5 divide-y divide-slate-100">
            {/* "All Exhibit Types" Option */}
            {!search && (
              <button
                type="button"
                onClick={onClearExhibitTypes}
                className={`w-full flex items-center justify-between p-2.5 rounded-xl text-left transition-all cursor-pointer ${
                  !isMultiActive
                    ? 'bg-slate-900 text-white shadow-sm border border-slate-800'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-900 border border-slate-200/80'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center text-xs font-semibold ${
                      !isMultiActive
                        ? 'bg-slate-800 text-white ring-1 ring-white/20'
                        : 'bg-slate-200 text-slate-700 ring-1 ring-slate-300'
                    }`}
                  >
                    <Layers className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold flex items-center gap-1.5">
                      <span>All Exhibit Formats</span>
                      <span className="mono text-[10px] px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-400 font-semibold">
                        COMPLETE
                      </span>
                    </div>
                    <div
                      className={`text-[11px] font-medium ${
                        !isMultiActive ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      Entire trial evidence stream ({(totalRecords || 1552).toLocaleString()} records)
                    </div>
                  </div>
                </div>
                {!isMultiActive && <Check className="w-4 h-4 text-emerald-400 stroke-[2.5]" />}
              </button>
            )}

            {/* Individual Exhibit Types */}
            <div className="pt-1.5 space-y-1">
              {filteredTypes.map((typeMeta) => {
                const isSelected = selectedExhibitTypes.includes(typeMeta.id);
                const count = typeCounts[typeMeta.id] ?? 0;

                return (
                  <button
                    key={typeMeta.id}
                    type="button"
                    onClick={() => onToggleExhibitType(typeMeta.id)}
                    className={`w-full flex items-center justify-between p-2.5 rounded-xl text-left transition-all cursor-pointer group ${
                      isSelected
                        ? 'bg-slate-900 text-white shadow-sm border border-slate-800'
                        : 'hover:bg-slate-50 text-slate-900 border border-transparent hover:border-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0 pr-2">
                      <FileDocumentIcon
                        type={typeMeta.id}
                        size="md"
                        active={isSelected}
                      />

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold truncate leading-tight">
                            {typeMeta.label}
                          </span>
                          <span
                            className={`mono text-[10px] px-1.5 py-0.2 rounded font-bold border ${
                              isSelected
                                ? 'bg-white/20 text-white border-white/30'
                                : `${typeMeta.theme.bgLight} ${typeMeta.theme.textColor} ${typeMeta.theme.borderLight}`
                            }`}
                          >
                            {typeMeta.extensionsList.join(' • ')}
                          </span>
                        </div>
                        <div
                          className={`text-[11px] truncate leading-snug mt-0.5 ${
                            isSelected ? 'text-slate-200' : 'text-slate-600'
                          }`}
                        >
                          {typeMeta.description}
                        </div>
                        <div
                          className={`text-[10px] mono truncate leading-tight mt-0.5 font-medium ${
                            isSelected ? 'text-slate-400' : 'text-slate-500'
                          }`}
                        >
                          {count.toLocaleString()} {count === 1 ? 'record' : 'records'} admitted
                        </div>
                      </div>
                    </div>

                    {/* Multi-Select Checkbox */}
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <div
                        className={`w-5 h-5 rounded-md flex items-center justify-center border-2 transition-all ${
                          isSelected
                            ? 'bg-emerald-500 border-emerald-400 text-white shadow-sm'
                            : 'border-slate-300 bg-white group-hover:border-slate-400'
                        }`}
                      >
                        {isSelected && <Check className="w-3.5 h-3.5 text-white stroke-[3]" />}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Footer */}
          <div className="px-3.5 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px] mono text-slate-600 font-medium">
            <span>Multiple selection supported</span>
            <span className="font-semibold text-slate-900">
              {selectedExhibitTypes.length} active
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
