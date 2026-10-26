import React, { useState, useEffect } from 'react';
import { useSmoothScroll } from './hooks/useSmoothScroll';
import { useTimelineDeck } from './hooks/useTimelineDeck';
import { Navbar } from './components/Navbar';
import { TimelineScrubber } from './components/TimelineScrubber';
import { EvidenceDeck } from './components/EvidenceDeck';
import { ForensicInspectorDrawer, type SelectedInspectorData } from './components/ForensicInspectorDrawer';
import type { TimelineCard } from './types';
import { Loader2, X } from 'lucide-react';
import { getActorProfile } from './components/ActorAvatar';

export default function App() {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDateRange, setSelectedDateRange] = useState<[string, string] | null>(null);
  const [selectedActors, setSelectedActors] = useState<string[]>([]);

  // Slide-over drawer state
  const [inspectorData, setInspectorData] = useState<SelectedInspectorData | null>(null);

  // Initialize luxurious smooth scrolling with physical inertia damping and drag
  const lenisRef = useSmoothScroll({
    lerp: 0.075, // Silky deceleration with weighted viscous drag
    wheelMultiplier: 0.9, // Refined drag resistance on wheel notches
    touchMultiplier: 1.5,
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
  } = useTimelineDeck({
    searchQuery,
    selectedDateRange,
    selectedActors,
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

  const handleSelectCard = (card: TimelineCard) => {
    setInspectorData({
      exhibit: card.provenance.exhibit,
      page: card.provenance.page,
      title: card.title,
      text: card.anchor_quote || card.title,
      from: card.anchor_actor,
      to: card.participants.filter((p) => p !== card.anchor_actor).join(', ') || 'All',
      messages: card.messages,
      timestamp: card.display_time,
      channel: card.channel,
      audio_file: card.audio_file,
      audio_url: card.audio_url,
      transcript: card.transcript,
      topics: card.topics,
      image: card.image,
      attachment: card.attachment,
    });
  };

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
        actorProfiles={actorProfiles}
        totalRecords={totalRecords}
        visibleCards={visibleCards}
      />

      <main className="max-w-[1700px] mx-auto px-6 lg:px-10 pb-20">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-32 space-y-3">
            <Loader2 className="w-8 h-8 animate-spin text-slate-400" />
            <span className="text-xs mono text-slate-500">
              Loading 1,666 trial exhibits into client memory...
            </span>
          </div>
        ) : error ? (
          <div className="glass-card rounded-2xl p-8 max-w-md mx-auto text-center border-rose-300">
            <h3 className="font-semibold text-rose-700 text-sm mb-1">Failed to load exhibits</h3>
            <p className="text-xs text-slate-600 mono">{error}</p>
          </div>
        ) : (
          <>
            {/* Active People Filter Pills */}
            {selectedActors.length > 0 && (
              <div className="flex items-center gap-2 mb-4 flex-wrap animate-in fade-in duration-150">
                <span className="text-xs mono text-slate-500 font-semibold mr-1">
                  Filtering by:
                </span>
                {selectedActors.map((actor) => {
                  const prof = getActorProfile(actor);
                  return (
                    <span
                      key={actor}
                      className="inline-flex items-center gap-1.5 pl-2 pr-2.5 py-1 rounded-full bg-slate-900 text-white text-xs font-medium shadow-2xs"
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
                  onClick={handleClearActors}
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
