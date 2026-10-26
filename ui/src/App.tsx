import React, { useState } from 'react';
import { useTimelineDeck } from './hooks/useTimelineDeck';
import { Navbar } from './components/Navbar';
import { TimelineScrubber } from './components/TimelineScrubber';
import { EvidenceDeck } from './components/EvidenceDeck';
import { MessengerView } from './components/MessengerView';
import { ForensicInspectorDrawer, type SelectedInspectorData } from './components/ForensicInspectorDrawer';
import { ComparisonModal } from './components/ComparisonModal';
import type { TimelineCard } from './types';
import { Loader2, X } from 'lucide-react';
import { getActorProfile } from './components/ActorAvatar';

export default function App() {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [selectedActors, setSelectedActors] = useState<string[]>([]);
  const [selectedTrack, setSelectedTrack] = useState<
    'all' | 'private_reality' | 'public_representation' | 'regulatory'
  >('all');
  const [viewMode, setViewMode] = useState<'deck' | 'messenger'>('deck');
  const [isComparisonOpen, setIsComparisonOpen] = useState(false);

  // Slide-over drawer state
  const [inspectorData, setInspectorData] = useState<SelectedInspectorData | null>(null);

  const {
    rawItems,
    cards,
    loading,
    error,
    yearDensity,
    actorProfiles,
    totalRecords,
    visibleCards,
  } = useTimelineDeck({
    searchQuery,
    selectedYear,
    selectedActors,
    selectedTrack,
  });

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
      image: card.image,
      attachment: card.attachment,
    });
  };

  const handleSelectMessengerItem = (
    exhibit: string,
    page: number,
    title: string,
    text: string,
    from: string,
    to: string
  ) => {
    setInspectorData({
      exhibit,
      page,
      title,
      text,
      from,
      to,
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
        viewMode={viewMode}
        setViewMode={setViewMode}
        selectedActors={selectedActors}
        onToggleActor={handleToggleActor}
        onClearActors={handleClearActors}
        selectedTrack={selectedTrack}
        setSelectedTrack={setSelectedTrack}
        actorProfiles={actorProfiles}
        totalRecords={totalRecords}
        visibleCards={visibleCards}
        onOpenComparison={() => setIsComparisonOpen(true)}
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
              selectedYear={selectedYear}
              setSelectedYear={setSelectedYear}
              yearDensity={yearDensity}
              selectedTrack={selectedTrack}
              setSelectedTrack={setSelectedTrack}
            />

            {/* Main Content: Deck or Messenger */}
            {viewMode === 'deck' ? (
              <EvidenceDeck
                cards={cards}
                onSelectCard={handleSelectCard}
                selectedTrack={selectedTrack}
                selectedActors={selectedActors}
                onToggleActor={handleToggleActor}
              />
            ) : (
              <MessengerView
                rawItems={rawItems}
                onSelectExhibit={handleSelectMessengerItem}
                searchQuery={searchQuery}
                selectedActors={selectedActors}
              />
            )}
          </>
        )}
      </main>

      {/* Slide-over Forensic Inspector Drawer */}
      <ForensicInspectorDrawer
        data={inspectorData}
        onClose={() => setInspectorData(null)}
      />

      {/* Edison vs. ADVIA Side-by-Side Comparison Modal */}
      <ComparisonModal
        isOpen={isComparisonOpen}
        onClose={() => setIsComparisonOpen(false)}
      />
    </div>
  );
}
