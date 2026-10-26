import React, { useState } from 'react';
import { useTimelineDeck } from './hooks/useTimelineDeck';
import { Navbar } from './components/Navbar';
import { ActorProfileDock } from './components/ActorAccountFilter';
import { TimelineScrubber } from './components/TimelineScrubber';
import { EvidenceDeck } from './components/EvidenceDeck';
import { MessengerView } from './components/MessengerView';
import { ForensicInspectorDrawer } from './components/ForensicInspectorDrawer';
import type { TimelineCard } from './types';
import { Loader2 } from 'lucide-react';

export default function App() {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedYear, setSelectedYear] = useState<number | null>(null);
  const [selectedActor, setSelectedActor] = useState<string | null>(null);
  const [selectedTrack, setSelectedTrack] = useState<
    'all' | 'private_reality' | 'public_representation' | 'regulatory'
  >('all');
  const [viewMode, setViewMode] = useState<'deck' | 'messenger'>('deck');

  // Slide-over drawer state
  const [inspectorData, setInspectorData] = useState<{
    exhibit: string;
    page: number;
    title: string;
    text: string;
    from: string;
    to: string;
    messages?: any[];
    timestamp?: string;
  } | null>(null);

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
    selectedActor,
    selectedTrack,
  });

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
        selectedActor={selectedActor}
        setSelectedActor={setSelectedActor}
        selectedTrack={selectedTrack}
        setSelectedTrack={setSelectedTrack}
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
            {/* Circular Profile Account Switcher Dock */}
            <ActorProfileDock
              actors={actorProfiles}
              selectedActor={selectedActor}
              onSelectActor={setSelectedActor}
              totalRecords={totalRecords}
              visibleCards={visibleCards}
            />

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
                selectedActor={selectedActor}
                onSelectActor={setSelectedActor}
              />
            ) : (
              <MessengerView
                rawItems={rawItems}
                onSelectExhibit={handleSelectMessengerItem}
                searchQuery={searchQuery}
                selectedActor={selectedActor}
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
    </div>
  );
}
