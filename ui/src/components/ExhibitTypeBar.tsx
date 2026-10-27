import React from 'react';
import {
  EXHIBIT_TYPES,
  EXHIBIT_TYPE_MAP,
  type ExhibitTypeId,
} from '../utils/exhibitTypes';
import { FileExtensionBadge } from './FileExtensionBadge';
import { Layers, X } from 'lucide-react';

interface ExhibitTypeBarProps {
  selectedExhibitTypes: ExhibitTypeId[];
  onToggleExhibitType: (type: ExhibitTypeId) => void;
  onClearExhibitTypes: () => void;
  typeCounts?: Record<ExhibitTypeId, number>;
  totalRecords?: number;
  visibleCount?: number;
}

export const ExhibitTypeBar: React.FC<ExhibitTypeBarProps> = ({
  selectedExhibitTypes,
  onToggleExhibitType,
  onClearExhibitTypes,
  typeCounts = {} as Record<ExhibitTypeId, number>,
  totalRecords = 1552,
  visibleCount,
}) => {
  const isAllActive = selectedExhibitTypes.length === 0;

  return (
    <div className="w-full mb-6">
      {/* Outer Glass Container */}
      <div className="glass-card rounded-2xl p-2.5 sm:p-3 border border-white/80 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-2 px-1">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.7)] animate-pulse" />
            <span className="text-[11px] mono font-bold text-slate-700 tracking-wider uppercase">
              EXHIBIT MEDIA & FORMAT FILTER
            </span>
            <span className="text-[10px] mono px-2 py-0.2 rounded-full bg-slate-100 text-slate-500 border border-slate-200">
              {visibleCount !== undefined ? `${visibleCount.toLocaleString()} in view` : `${totalRecords.toLocaleString()} records`}
            </span>
          </div>

          {selectedExhibitTypes.length > 0 && (
            <div className="flex items-center gap-2 self-end sm:self-auto">
              <span className="text-[11px] mono text-slate-500">
                {selectedExhibitTypes.length} active {selectedExhibitTypes.length === 1 ? 'format' : 'formats'}
              </span>
              <button
                type="button"
                onClick={onClearExhibitTypes}
                className="text-[11px] text-rose-600 hover:text-rose-800 font-semibold flex items-center gap-1 cursor-pointer transition-colors"
              >
                <span>Reset all</span>
                <X className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>

        {/* Scrollable / Flex Ribbon of Visual Filetype Buttons */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1.5 pt-0.5 scrollbar-thin">
          {/* "All Exhibits" Master Pill */}
          <button
            type="button"
            onClick={onClearExhibitTypes}
            className={`shrink-0 flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all duration-150 cursor-pointer border select-none ${
              isAllActive
                ? 'bg-slate-900 text-white border-slate-900 shadow-md ring-2 ring-slate-900/15'
                : 'bg-white/80 hover:bg-white text-slate-700 border-slate-200/90 hover:border-slate-300'
            }`}
          >
            <Layers className={`w-3.5 h-3.5 ${isAllActive ? 'text-emerald-400' : 'text-slate-500'}`} />
            <span>All Formats</span>
            <span
              className={`text-[10px] mono font-bold px-1.5 py-0.2 rounded-full ${
                isAllActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
              }`}
            >
              {totalRecords.toLocaleString()}
            </span>
          </button>

          {/* Individual Exhibit Type Pills with Visual Extension Styling */}
          {EXHIBIT_TYPES.map((typeMeta) => {
            const isSelected = selectedExhibitTypes.includes(typeMeta.id);
            const count = typeCounts[typeMeta.id] ?? 0;
            const Icon = typeMeta.icon;

            return (
              <button
                key={typeMeta.id}
                type="button"
                onClick={() => onToggleExhibitType(typeMeta.id)}
                title={`${typeMeta.label} (${typeMeta.extensionsList.join(', ')}): ${typeMeta.description}`}
                className={`group shrink-0 flex items-center gap-2 pl-2.5 pr-3 py-1.5 rounded-xl text-xs font-semibold transition-all duration-150 cursor-pointer border select-none ${
                  isSelected
                    ? `${typeMeta.theme.activeBg} text-white ${typeMeta.theme.activeBorder} shadow-md ring-2 ${typeMeta.theme.accentRing}`
                    : `bg-white/80 hover:bg-white text-slate-800 ${typeMeta.theme.borderLight} hover:border-slate-300`
                }`}
              >
                {/* Visual Extension Chip */}
                <span
                  className={`mono text-[10px] font-black px-1.5 py-0.5 rounded leading-none border transition-colors ${
                    isSelected
                      ? 'bg-white/25 text-white border-white/40 shadow-xs'
                      : `${typeMeta.theme.bgLight} ${typeMeta.theme.textColor} ${typeMeta.theme.borderLight}`
                  }`}
                >
                  {typeMeta.extension}
                </span>

                {/* Icon & Label */}
                <span className="flex items-center gap-1.5">
                  <Icon
                    className={`w-3.5 h-3.5 transition-transform group-hover:scale-110 ${
                      isSelected ? 'text-white' : typeMeta.theme.textColor
                    }`}
                  />
                  <span className="font-medium whitespace-nowrap">{typeMeta.label}</span>
                </span>

                {/* Live Count Badge */}
                <span
                  className={`mono text-[10px] font-bold px-1.5 py-0.2 rounded-full ml-0.5 ${
                    isSelected
                      ? 'bg-white/20 text-white'
                      : count > 0
                      ? 'bg-slate-100 text-slate-700'
                      : 'bg-slate-100/50 text-slate-400'
                  }`}
                >
                  {count.toLocaleString()}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
