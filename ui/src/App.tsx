import React, { useState, useEffect } from 'react';
import { useSmoothScroll } from './hooks/useSmoothScroll';
import { useTimelineDeck } from './hooks/useTimelineDeck';
import { Navbar } from './components/Navbar';
import { TimelineScrubber } from './components/TimelineScrubber';
import { EvidenceDeck } from './components/EvidenceDeck';
import { ForensicInspectorDrawer } from './components/ForensicInspectorDrawer';
import { ExhibitTypeBar } from './components/ExhibitTypeBar';
import type { TimelineCard, SelectedInspectorData, ExhibitTypeId } from './types';
import { Loader2, X } from 'lucide-react';
import { getActorProfile } from './components/ActorAvatar';
import { EXHIBIT_TYPE_MAP } from './utils/exhibitTypes';

export default function App() {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDateRange, setSelectedDateRange] = useState<[string, string] | null>(null);
  const [selectedActors, setSelectedActors] = useState<string[]>([]);
  const [selectedExhibitTypes, setSelectedExhibitTypes] = useState<ExhibitTypeId[]>([]);

  // Slide-over drawer state
  const [inspectorData, setInspectorData] = useState<SelectedInspectorData | null>(null);

  // Initialize luxurious smooth scrolling with an amplified, elongated slide glide and viscous drag
  const lenisRef = useSmoothScroll({
    lerp: 0.055, // Lower factor extends the glide distance for a much bigger, smoother slide effect
    wheelMultiplier: 1.25, // Amplified distance per notch so the slide travel feels expansive
    touchMultiplier: 1.6,
  });

  const {
    cards,
    loading,
    error,
    yearDensity,
    monthDensity,
    actorProfiles,
    totalRecords,
    visibleCards,
    filteredTypeCounts,
    totalTypeCounts,
  } = useTimelineDeck({
    searchQuery,
    selectedDateRange,
    selectedActors,
    selectedExhibitTypes,
    selectedTrack: 'all',
  });

  // Keep smooth scroll boundaries updated when cards load or filter sets change
  useEffect(() => {
    if (!loading && lenisRef.current) {
      const timer = setTimeout(() => {
        lenisRef.current?.resize();
      }, 60);
      return () => clearTimeout(timer);
    }
  }, [cards, loading, lenisRef]);

  const handleToggleActor = (actor: string) => {
    setSelectedActors((prev) =>
      prev.includes(actor) ? prev.filter((a) => a !== actor) : [...prev, actor]
    );
  };

  const handleClearActors = () => {
    setSelectedActors([]);
  };

  const handleToggleExhibitType = (type: ExhibitTypeId) => {
    setSelectedExhibitTypes((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]
    );
  };

  const handleClearExhibitTypes = () => {
    setSelectedExhibitTypes([]);
  };

  const handleResetAll = () => {
    setSelectedDateRange(null);
    setSelectedActors([]);
    setSelectedExhibitTypes([]);
    setSearchQuery('');
  };

  const handleSelectCard = (card: TimelineCard) => {
    const distinctRecipients =
      card.to_actors && card.to_actors.length > 0
        ? card.to_actors
        : card.participants.filter((p) => p !== card.anchor_actor);

    setInspectorData({
      exhibit: card.provenance.exhibit,
      page: card.provenance.page,
      title: card.title,
      text: card.anchor_quote || card.title,
      from: card.anchor_actor,
      to: distinctRecipients.join(', ') || card.anchor_actor,
      toList: distinctRecipients,
      participants: card.participants,
      messages: card.messages,
      timestamp: card.display_time,
      channel: card.channel,
      track: card.track,
      tags: card.tags,
      bates: card.bates || card.provenance.bates,
      filename: card.filename || card.provenance.filename,
      is_session: card.is_session,
      message_count: card.message_count,
      audio_file: card.audio_file,
      audio_url: card.audio_url,
      audio_duration: card.audio_duration,
      transcript: card.transcript,
      topics: card.topics,
      image: card.image,
      attachment: card.attachment,
      body: card.body,
      exhibitType: card.exhibitType,
    });
  };

  const hasActiveFilters = selectedActors.length > 0 || selectedExhibitTypes.length > 0;

  return (
    <div className="relative min-h-screen text-slate-900 bg-[#f8fafc]">
      {/* Ambient Cleanroom Glass Glow Orbs */}
      <div className="ambient-orb w-[650px] h-[650px] bg-teal-200/40 -top-32 -left-32"></div>
      <div className="ambient-orb w-[550px] h-[550px] bg-amber-100/45 top-1/3 -right-24"></div>
      <div className="ambient-orb w-[750px] h-[750px] bg-rose-100/35 -bottom-48 left-1/4"></div>

      {/* Navigation Bar */}
      <Navbar
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        selectedActors={selectedActors}
        onToggleActor={handleToggleActor}
        onClearActors={handleClearActors}
        selectedExhibitTypes={selectedExhibitTypes}
        onToggleExhibitType={handleToggleExhibitType}
        onClearExhibitTypes={handleClearExhibitTypes}
        typeCounts={filteredTypeCounts}
        onResetAll={handleResetAll}
        actorProfiles={actorProfiles}
        totalRecords={totalRecords}
        visibleCards={visibleCards}
      />

      <main className="max-w-[1700px] mx-auto px-6 lg:px-10 pb-20">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-32 space-y-3">
            <Loader2 className="w-8 h-8 animate-spin text-slate-400" />
            <span className="text-xs mono text-slate-500">
              Loading trial exhibits into client memory...
            </span>
          </div>
        ) : error ? (
          <div className="glass-card rounded-2xl p-8 max-w-md mx-auto text-center border-rose-300">
            <h3 className="font-semibold text-rose-700 text-sm mb-1">
              Failed to load exhibits
            </h3>
            <p className="text-xs text-slate-600 mono">{error}</p>
          </div>
        ) : (
          <>
            {/* Active Filter Pills (People & Exhibit Types) */}
            {hasActiveFilters && (
              <div className="flex items-center gap-2 mb-4 flex-wrap animate-in fade-in duration-150">
                <span className="text-xs mono text-slate-500 font-semibold mr-1">
                  Filtering by:
                </span>

                {/* Exhibit Type Pills */}
                {selectedExhibitTypes.map((typeId) => {
                  const meta = EXHIBIT_TYPE_MAP[typeId];
                  const Icon = meta.icon;
                  return (
                    <span
                      key={typeId}
                      className={`inline-flex items-center gap-1.5 pl-2 pr-2.5 py-1 rounded-full text-xs font-semibold shadow-sm border ${meta.theme.activeBg} text-white ${meta.theme.activeBorder}`}
                    >
                      <Icon className="w-3.5 h-3.5 text-white" />
                      <span className="mono font-bold text-[10px] px-1 py-0.2 rounded bg-white/20">
                        {meta.extension}
                      </span>
                      <span>{meta.label}</span>
                      <button
                        type="button"
                        onClick={() => handleToggleExhibitType(typeId)}
                        className="hover:text-white/70 transition-colors cursor-pointer ml-0.5"
                        title={`Remove ${meta.label} filter`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  );
                })}

                {/* People Pills */}
                {selectedActors.map((actor) => {
                  const prof = getActorProfile(actor);
                  return (
                    <span
                      key={actor}
                      className="inline-flex items-center gap-1.5 pl-2 pr-2.5 py-1 rounded-full bg-slate-900 text-white text-xs font-medium shadow-sm"
                    >
                      <span>{prof.shortName}</span>
                      <button
                        type="button"
                        onClick={() => handleToggleActor(actor)}
                        className="hover:text-rose-300 transition-colors cursor-pointer"
                        title={`Remove ${prof.shortName}`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  );
                })}

                <button
                  type="button"
                  onClick={() => {
                    handleClearActors();
                    handleClearExhibitTypes();
                  }}
                  className="text-xs text-rose-600 hover:text-rose-800 font-medium underline ml-2 cursor-pointer"
                >
                  Clear all
                </button>
              </div>
            )}

            {/* Timeline Scrubber */}
            <TimelineScrubber
              selectedDateRange={selectedDateRange}
              setSelectedDateRange={setSelectedDateRange}
              monthDensity={monthDensity}
              yearDensity={yearDensity}
              totalRecords={totalRecords}
            />

            {/* Tactile Visual Exhibit Media / Format Filter Ribbon */}
            <ExhibitTypeBar
              selectedExhibitTypes={selectedExhibitTypes}
              onToggleExhibitType={handleToggleExhibitType}
              onClearExhibitTypes={handleClearExhibitTypes}
              typeCounts={filteredTypeCounts}
              totalRecords={totalRecords}
              visibleCount={visibleCards}
            />

            {/* Main Content: 3-Column Evidence Deck */}
            <EvidenceDeck
              cards={cards}
              onSelectCard={handleSelectCard}
              selectedActors={selectedActors}
              onToggleActor={handleToggleActor}
            />
          </>
        )}
      </main>

      {/* Slide-over Forensic Inspector Drawer */}
      <ForensicInspectorDrawer
        data={inspectorData}
        onClose={() => setInspectorData(null)}
      />
    </div>
  );
}
