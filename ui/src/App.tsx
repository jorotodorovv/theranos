import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useTimelineDeck } from './hooks/useTimelineDeck';
import { Navbar } from './components/Navbar';
import { TimelineScrubber } from './components/TimelineScrubber';
import { EvidenceDeck } from './components/EvidenceDeck';
import { MessengerView } from './components/MessengerView';
import {
  ForensicInspectorDrawer,
  type SelectedInspectorData,
} from './components/ForensicInspectorDrawer';
import { ReceiptShareModal } from './components/ReceiptShareModal';
import { type ReceiptPayload } from './utils/receiptCanvas';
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
  const [inspectorData, setInspectorData] = useState<SelectedInspectorData | null>(null);

  // Leaked Receipt Modal state for viral X sharing
  const [receiptPayload, setReceiptPayload] = useState<ReceiptPayload | null>(null);

  // Memoize filter options to avoid unnecessary card array re-creations
  const filterOptions = useMemo(
    () => ({
      searchQuery,
      selectedYear,
      selectedActor,
      selectedTrack,
    }),
    [searchQuery, selectedYear, selectedActor, selectedTrack]
  );

  const {
    rawItems,
    cards,
    loading,
    error,
    yearDensity,
    actorsList,
    totalRecords,
    visibleCards,
  } = useTimelineDeck(filterOptions);

  // Track if initial URL deep link has been processed
  const hasLoadedInitialExhibit = useRef(false);

  // Deep-linking from URL query parameters (only once on load)
  useEffect(() => {
    if (loading || !cards.length || hasLoadedInitialExhibit.current) return;
    hasLoadedInitialExhibit.current = true;

    const params = new URLSearchParams(window.location.search);
    const targetExhibit = params.get('exhibit');
    if (targetExhibit) {
      const q = targetExhibit.toLowerCase().trim();
      const matchedCard = cards.find(
        (c) =>
          c.provenance.exhibit.toLowerCase() === q ||
          c.provenance.exhibit.toLowerCase().includes(q)
      );
      if (matchedCard) {
        setInspectorData({
          exhibit: matchedCard.provenance.exhibit,
          page: matchedCard.provenance.page,
          title: matchedCard.title,
          text: matchedCard.anchor_quote || matchedCard.title,
          from: matchedCard.anchor_actor,
          to: matchedCard.participants.filter((p) => p !== matchedCard.anchor_actor).join(', ') || 'All',
          messages: matchedCard.messages,
          timestamp: matchedCard.display_time,
        });
      }
    }
  }, [loading, cards]);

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

    const url = new URL(window.location.href);
    url.searchParams.set('exhibit', card.provenance.exhibit);
    window.history.replaceState({}, '', url.pathname + url.search);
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

    const url = new URL(window.location.href);
    url.searchParams.set('exhibit', exhibit);
    window.history.replaceState({}, '', url.pathname + url.search);
  };

  const handleCloseInspector = () => {
    setInspectorData(null);
    const url = new URL(window.location.href);
    if (url.searchParams.has('exhibit')) {
      url.searchParams.delete('exhibit');
      window.history.replaceState({}, '', url.pathname + (url.search ? url.search : ''));
    }
  };

  const handleShareReceiptFromCard = (card: TimelineCard) => {
    setReceiptPayload({
      exhibit: card.provenance.exhibit,
      page: card.provenance.page,
      title: card.title,
      quote: card.anchor_quote || card.title,
      from: card.anchor_actor,
      to: card.participants.filter((p) => p !== card.anchor_actor).join(', ') || 'All',
      channel: card.channel,
      track: card.track,
      timestamp: card.display_time,
      messages: card.messages.map((m) => ({
        from: m.from,
        to: m.to,
        text: m.text,
        timestamp: m.timestamp_utc,
        display_time: m.display_time,
      })),
    });
  };

  const handleShareReceiptFromInspector = (data: SelectedInspectorData) => {
    setReceiptPayload({
      exhibit: data.exhibit,
      page: data.page,
      title: data.title,
      quote: data.text,
      from: data.from,
      to: data.to,
      timestamp: data.timestamp,
      messages: data.messages?.map((m) => ({
        from: m.from,
        to: m.to,
        text: m.text,
        timestamp: m.timestamp_utc,
        display_time: m.display_time,
      })),
    });
  };

  const handleShareReceiptFromMessenger = (item: {
    exhibit: string;
    page: number;
    title: string;
    text: string;
    from: string;
    to: string;
    timestamp?: string;
  }) => {
    setReceiptPayload({
      exhibit: item.exhibit,
      page: item.page,
      title: item.title,
      quote: item.text,
      from: item.from,
      to: item.to,
      channel: 'imessage',
      track: 'private_reality',
      timestamp: item.timestamp,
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
        actorsList={actorsList}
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
                onShareReceipt={handleShareReceiptFromCard}
                selectedTrack={selectedTrack}
              />
            ) : (
              <MessengerView
                rawItems={rawItems}
                onSelectExhibit={handleSelectMessengerItem}
                onShareReceipt={handleShareReceiptFromMessenger}
                searchQuery={searchQuery}
              />
            )}
          </>
        )}
      </main>

      {/* Slide-over Forensic Inspector Drawer */}
      <ForensicInspectorDrawer
        data={inspectorData}
        onClose={handleCloseInspector}
        onShareReceipt={handleShareReceiptFromInspector}
      />

      {/* Leaked Receipt & Social X Share Modal */}
      <ReceiptShareModal
        payload={receiptPayload}
        onClose={() => setReceiptPayload(null)}
      />
    </div>
  );
}
