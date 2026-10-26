import React, { useMemo } from 'react';
import type { RawEvidenceItem } from '../types';
import { ExternalLink, Calendar, MessageSquare } from 'lucide-react';
import { ActorAvatar } from './ActorAvatar';

interface MessengerViewProps {
  rawItems: RawEvidenceItem[];
  onSelectExhibit: (exhibit: string, page: number, title: string, text: string, from: string, to: string) => void;
  searchQuery: string;
  selectedActor?: string | null;
}

export const MessengerView: React.FC<MessengerViewProps> = ({
  rawItems,
  onSelectExhibit,
  searchQuery,
  selectedActor,
}) => {
  // Filter for chat messages (defaults to Holmes <-> Balwani or selectedActor)
  const chatMessages = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return rawItems.filter((item) => {
      const isChat = item.channel === 'imessage';
      if (!isChat) return false;

      if (selectedActor) {
        const matchActor =
          item.actors.from.toLowerCase() === selectedActor.toLowerCase() ||
          item.actors.to.some((t) => t.toLowerCase() === selectedActor.toLowerCase());
        if (!matchActor) return false;
      } else {
        const isPair =
          (item.actors.from === 'Elizabeth Holmes' && item.actors.to.includes('Sunny Balwani')) ||
          (item.actors.from === 'Sunny Balwani' && item.actors.to.includes('Elizabeth Holmes'));
        if (!isPair) return false;
      }

      if (q) {
        return (
          (item.quote && item.quote.toLowerCase().includes(q)) ||
          item.title.toLowerCase().includes(q) ||
          item.provenance.exhibit.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [rawItems, searchQuery, selectedActor]);

  // Group by calendar day
  const groupedByDay = useMemo(() => {
    const groups: Record<string, RawEvidenceItem[]> = {};
    for (const msg of chatMessages) {
      const day = msg.timestamp_utc.slice(0, 10);
      if (!groups[day]) groups[day] = [];
      groups[day].push(msg);
    }
    return Object.entries(groups).sort((a, b) => a[0].localeCompare(b[0]));
  }, [chatMessages]);

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-12">
      {/* Header Info */}
      <div className="glass-panel rounded-2xl p-6 text-center border border-white/80 shadow-sm">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full glass-card text-xs mono text-slate-600 mb-3">
          <MessageSquare className="w-3.5 h-3.5 text-rose-500" />
          <span>FORENSIC IMESSAGE TRANSCRIPT STREAM</span>
        </div>
        <div className="flex items-center justify-center gap-3 mb-2">
          <ActorAvatar name="Elizabeth Holmes" size="md" showStatusDot={true} />
          <span className="text-xs mono text-slate-400">↔</span>
          <ActorAvatar name="Sunny Balwani" size="md" showStatusDot={true} />
        </div>
        <h2 className="text-xl font-semibold text-slate-900 tracking-tight mb-1">
          Elizabeth Holmes & Ramesh "Sunny" Balwani
        </h2>
        <p className="text-xs text-slate-500 mono">
          {chatMessages.length} total messages admitted in evidence across Cellebrite exhibits (5387A–5387H)
        </p>
      </div>

      {groupedByDay.length === 0 ? (
        <div className="glass-card rounded-2xl p-12 text-center text-xs mono text-slate-400">
          No iMessage transcripts match current search or account filter.
        </div>
      ) : (
        groupedByDay.map(([day, msgs]) => {
          const dateObj = new Date(day + 'T12:00:00Z');
          const dateStr = dateObj.toLocaleDateString('en-US', {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric',
          });

          return (
            <div key={day} className="space-y-4">
              {/* Sticky Date Pill */}
              <div className="sticky top-20 z-10 flex justify-center">
                <span className="flex items-center gap-1.5 px-4 py-1 rounded-full glass-panel text-[11px] mono font-semibold text-slate-700 shadow-sm border border-white">
                  <Calendar className="w-3 h-3 text-slate-400" />
                  <span>{dateStr}</span>
                  <span className="text-slate-400 font-normal">({msgs.length})</span>
                </span>
              </div>

              {/* Day's Chat Stream */}
              <div className="space-y-3 px-2 sm:px-6">
                {msgs.map((item, idx) => {
                  const isSunny = item.actors.from.includes('Sunny') || item.actors.from.includes('Balwani');
                  const timeStr = item.display_time.split('•')[1]?.trim() || item.display_time;

                  return (
                    <div
                      key={idx}
                      onClick={() =>
                        onSelectExhibit(
                          item.provenance.exhibit,
                          item.provenance.page,
                          item.title,
                          item.quote || item.title,
                          item.actors.from,
                          item.actors.to.join(', ')
                        )
                      }
                      className={`flex items-end gap-2.5 group cursor-pointer ${
                        isSunny ? 'justify-start max-w-[85%]' : 'justify-end max-w-[85%] ml-auto'
                      }`}
                    >
                      {isSunny && (
                        <ActorAvatar
                          name={item.actors.from}
                          size="xs"
                          showStatusDot={false}
                          className="mb-1"
                        />
                      )}

                      <div className={`flex flex-col ${isSunny ? 'items-start' : 'items-end'}`}>
                        {/* Sub-header with timestamp & exhibit */}
                        <div className="flex items-center gap-2 text-[10px] mono text-slate-400 mb-1 px-1">
                          <span className="font-medium text-slate-600">{item.actors.from.split(' ')[0]}</span>
                          <span>•</span>
                          <span>{timeStr}</span>
                          <span className="opacity-0 group-hover:opacity-100 transition-opacity text-slate-500 font-medium flex items-center gap-0.5">
                            <span>{item.provenance.exhibit} p.{item.provenance.page}</span>
                            <ExternalLink className="w-2.5 h-2.5 ml-0.5" />
                          </span>
                        </div>

                        {/* Bubble */}
                        <div
                          className={`p-3.5 text-xs sm:text-sm leading-relaxed rounded-2xl shadow-xs transition-all group-hover:shadow-md ${
                            isSunny
                              ? 'bubble-sunny text-slate-800 group-hover:border-slate-300'
                              : 'bubble-elizabeth text-slate-900 group-hover:bg-slate-900/10'
                          }`}
                        >
                          {item.quote || item.title}
                        </div>
                      </div>

                      {!isSunny && (
                        <ActorAvatar
                          name={item.actors.from}
                          size="xs"
                          showStatusDot={false}
                          className="mb-1"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
};
