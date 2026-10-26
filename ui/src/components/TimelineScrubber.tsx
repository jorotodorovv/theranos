import React from 'react';
import { Sparkles, Filter } from 'lucide-react';

interface TimelineScrubberProps {
  selectedYear: number | null;
  setSelectedYear: (y: number | null) => void;
  yearDensity: Record<number, number>;
  selectedTrack: 'all' | 'private_reality' | 'public_representation' | 'regulatory';
  setSelectedTrack: (t: 'all' | 'private_reality' | 'public_representation' | 'regulatory') => void;
}

const ERA_MILESTONES: Record<number, string> = {
  2008: 'Pharma Validations (GSK/Pfizer)',
  2010: 'Edison Early Development',
  2011: 'Safeway Partnership Deck',
  2013: 'Walgreens Store Rollout',
  2014: 'Tyler Shultz Revolt / Normandy Crisis',
  2015: 'FDA Audits / WSJ Front Page',
  2016: 'CMS Sanctions & Voided Tests',
};

export const TimelineScrubber: React.FC<TimelineScrubberProps> = ({
  selectedYear,
  setSelectedYear,
  yearDensity,
  selectedTrack,
  setSelectedTrack,
}) => {
  const years = [2008, 2009, 2010, 2011, 2012, 2013, 2014, 2015, 2016];
  const maxDensity = Math.max(...Object.values(yearDensity), 1);

  return (
    <div className="glass-panel rounded-2xl p-5 mb-8 border border-white/80 shadow-sm">
      {/* Top Controls */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between text-xs mono text-slate-500 mb-4 gap-3">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-800">CHRONOLOGICAL EVENT DENSITY</span>
          {selectedYear && (
            <button
              onClick={() => setSelectedYear(null)}
              className="text-[11px] px-2 py-0.5 rounded-full bg-slate-200/80 hover:bg-slate-300 text-slate-700 transition-colors"
            >
              Showing {selectedYear} • Reset ✕
            </button>
          )}
        </div>

        {/* Track Filter Toggles */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setSelectedTrack('all')}
            className={`px-2.5 py-1 rounded-full text-[11px] transition-all ${
              selectedTrack === 'all'
                ? 'bg-slate-900 text-white font-medium'
                : 'glass-card text-slate-600 hover:text-slate-900'
            }`}
          >
            All Tracks
          </button>
          <button
            onClick={() => setSelectedTrack('public_representation')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] transition-all ${
              selectedTrack === 'public_representation'
                ? 'bg-teal-600 text-white font-medium shadow-sm'
                : 'glass-card text-slate-600 hover:text-teal-700'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-teal-500"></span>
            Public Vision
          </button>
          <button
            onClick={() => setSelectedTrack('regulatory')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] transition-all ${
              selectedTrack === 'regulatory'
                ? 'bg-amber-600 text-white font-medium shadow-sm'
                : 'glass-card text-slate-600 hover:text-amber-700'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
            Regulatory
          </button>
          <button
            onClick={() => setSelectedTrack('private_reality')}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] transition-all ${
              selectedTrack === 'private_reality'
                ? 'bg-rose-600 text-white font-medium shadow-sm'
                : 'glass-card text-slate-600 hover:text-rose-700'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
            Private Reality
          </button>
        </div>
      </div>

      {/* Bar Histogram */}
      <div className="relative h-14 flex items-end gap-2 px-1">
        {years.map((yr) => {
          const count = yearDensity[yr] || 0;
          const heightPercent = Math.max(Math.round((count / maxDensity) * 100), count > 0 ? 12 : 4);
          const isSelected = selectedYear === yr;
          const isPeak = count >= 200;

          return (
            <div
              key={yr}
              onClick={() => setSelectedYear(selectedYear === yr ? null : yr)}
              className="flex-1 flex flex-col justify-end items-center group cursor-pointer h-full"
            >
              {/* Density Bar */}
              <div
                style={{ height: `${heightPercent}%` }}
                className={`w-full rounded-t transition-all relative ${
                  isSelected
                    ? 'bg-slate-900 shadow-md ring-2 ring-slate-400/40'
                    : isPeak
                    ? 'bg-rose-500/75 group-hover:bg-rose-600'
                    : count > 0
                    ? 'bg-slate-300/70 group-hover:bg-teal-500'
                    : 'bg-slate-200/40 group-hover:bg-slate-300'
                }`}
              >
                {/* Tooltip on Hover */}
                <div className="absolute -top-7 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-20 whitespace-nowrap px-2 py-0.5 rounded glass-panel text-[10px] mono text-slate-800 shadow-md border border-white">
                  {count} exhibits
                </div>
              </div>

              {/* Year Label */}
              <span
                className={`text-[11px] mono mt-2 font-medium transition-colors ${
                  isSelected
                    ? 'text-slate-900 font-bold scale-105'
                    : 'text-slate-400 group-hover:text-slate-700'
                }`}
              >
                {yr}
              </span>
            </div>
          );
        })}
      </div>

      {/* Selected Era Caption */}
      {selectedYear && ERA_MILESTONES[selectedYear] && (
        <div className="mt-3 pt-2 border-t border-slate-200/50 flex items-center justify-between text-xs text-slate-600">
          <div className="flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            <span className="font-semibold text-slate-800">{selectedYear} Era:</span>
            <span>{ERA_MILESTONES[selectedYear]}</span>
          </div>
          <span className="mono text-[11px] text-slate-400">
            {yearDensity[selectedYear] || 0} exhibits recorded
          </span>
        </div>
      )}
    </div>
  );
};
