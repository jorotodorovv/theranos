import React, { useState, useEffect, useContext, useCallback } from 'react';
import {
  QueryClient,
  QueryClientProvider,
  QueryClientContext,
} from '@tanstack/react-query';
import { useSmoothScroll } from './hooks/useSmoothScroll';
import { useTimelineDeck } from './hooks/useTimelineDeck';
import { Navbar } from './components/Navbar';
import { TimelineScrubber } from './components/TimelineScrubber';
import { EvidenceDeck } from './components/EvidenceDeck';
import { ForensicInspectorDrawer } from './components/ForensicInspectorDrawer';
import { BackToTop } from './components/BackToTop';
import { ScrollDownIndicator } from './components/ScrollDownIndicator';
import type { TimelineCard, SelectedInspectorData } from './types';
import type { TimelineApiResponse } from './utils/timelineApi';
import type { TimelineTrack } from './components/TimelinePathFilter';
import { scrollToTop, scrollToElement } from './utils/scroll';
import { getCardIdFromUrl, updateUrlCardParam } from './utils/xShare';
import { Loader2, X, Calendar, Sparkles, ArrowRight } from 'lucide-react';
import { getActorProfile } from './components/ActorAvatar';

const defaultFallbackQueryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5,
      gcTime: 1000 * 60 * 30,
      refetchOnWindowFocus: false,
      retry: 2,
    },
  },
});

function cardToInspectorData(card: TimelineCard): SelectedInspectorData {
  const distinctRecipients =
    card.to_actors && card.to_actors.length > 0
      ? card.to_actors
      : card.participants.filter((p) => p !== card.anchor_actor);

  return {
    id: card.id,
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
  };
}

// In-memory cache for full hydrated card details (cold inspector payload)
const cardDetailCache = new Map<string, TimelineCard>();

function TimelineApp() {
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
  // Immediate UI filter state keeps UI (checkboxes, pills, dropdowns) at 60fps
  const [selectedDateRange, setSelectedDateRange] = useState<[string, string] | null>(null);
  const [selectedActors, setSelectedActors] = useState<string[]>([]);
  const [selectedExhibitTypes, setSelectedExhibitTypes] = useState<string[]>([]);
  const [selectedTrack, setSelectedTrack] = useState<TimelineTrack>('all');

  // Debounced filter state passed to query engine to batch rapid filter changes into 1 request
  const [debouncedFilters, setDebouncedFilters] = useState({
    dateRange: selectedDateRange,
    actors: selectedActors,
    exhibitTypes: selectedExhibitTypes,
    track: selectedTrack,
  });

  // The front page opens on the curated shortlist; it stays until the user filters, searches, or opts out.
  const [browseAll, setBrowseAll] = useState(false);

  // Slide-over drawer state
  const [inspectorData, setInspectorData] = useState<SelectedInspectorData | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);

  // Debounce search input (350ms) so typing phrases fires 1 database query instead of 1 per keystroke
  useEffect(() => {
    if (!searchQuery.trim()) {
      setDebouncedSearchQuery('');
      return;
    }
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleImmediateSearch = useCallback((query: string) => {
    setSearchQuery(query);
    setDebouncedSearchQuery(query);
  }, []);

  // Debounce rapid filter adjustments (e.g. multi-selecting actors or exhibit types) by 200ms
  useEffect(() => {
    const isCleared =
      !selectedDateRange &&
      selectedActors.length === 0 &&
      selectedExhibitTypes.length === 0 &&
      selectedTrack === 'all';

    if (isCleared) {
      setDebouncedFilters({
        dateRange: null,
        actors: [],
        exhibitTypes: [],
        track: 'all',
      });
      return;
    }

    const timer = setTimeout(() => {
      setDebouncedFilters({
        dateRange: selectedDateRange,
        actors: selectedActors,
        exhibitTypes: selectedExhibitTypes,
        track: selectedTrack,
      });
    }, 200);

    return () => clearTimeout(timer);
  }, [selectedDateRange, selectedActors, selectedExhibitTypes, selectedTrack]);

  // Initialize luxurious smooth scrolling with an amplified, elongated slide glide and viscous drag
  const lenisRef = useSmoothScroll({
    lerp: 0.055, // Lower factor extends the glide distance for a much bigger, smoother slide effect
    wheelMultiplier: 1.25, // Amplified distance per notch so the slide travel feels expansive
    touchMultiplier: 1.6,
  });

  // Decided from the debounced values so a keystroke doesn't trigger an extra unfiltered request.
  const isUnfiltered =
    !debouncedSearchQuery.trim() &&
    !debouncedFilters.dateRange &&
    debouncedFilters.actors.length === 0 &&
    debouncedFilters.exhibitTypes.length === 0 &&
    debouncedFilters.track === 'all';
  const showFeatured = !browseAll && isUnfiltered;

  const {
    cards,
    loading,
    error,
    yearDensity,
    monthDensity,
    actorProfiles,
    trackMonthDensity,
    totals,
    trackTotals,
    totalRecords,
    actorScopeRecords,
    isFeatured,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useTimelineDeck({
    searchQuery: debouncedSearchQuery,
    selectedDateRange: debouncedFilters.dateRange,
    selectedActors: debouncedFilters.actors,
    selectedExhibitTypes: debouncedFilters.exhibitTypes,
    selectedTrack: debouncedFilters.track,
    featured: showFeatured,
  });

  // Keep smooth scroll boundaries updated when cards load or filter sets change
  useEffect(() => {
    if (!loading && lenisRef.current) {
      const timer = setTimeout(() => {
        lenisRef.current?.resize();
      }, 60);
      return () => clearTimeout(timer);
    }
  }, [cards.length, loading, lenisRef]);

  // Preload exhibit card pages ahead of viewport scroll with animation-frame throttle
  useEffect(() => {
    if (!hasNextPage || isFetchingNextPage || loading) return;

    let scheduled = false;
    const handlePreloadAhead = () => {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(() => {
        scheduled = false;
        if (!hasNextPage || isFetchingNextPage || loading) return;
        const scrollY = window.scrollY;
        const viewportHeight = window.innerHeight;
        const totalDocHeight = document.documentElement.scrollHeight;
        const distanceToBottom = totalDocHeight - (scrollY + viewportHeight);

        // Preload threshold: within 1400px of bottom triggers next page ahead of scroll
        if (distanceToBottom <= 1400) {
          fetchNextPage();
        }
      });
    };

    window.addEventListener('scroll', handlePreloadAhead, { passive: true });
    handlePreloadAhead();

    return () => {
      window.removeEventListener('scroll', handlePreloadAhead);
    };
  }, [hasNextPage, isFetchingNextPage, loading, fetchNextPage, cards.length]);

  const handleToggleActor = useCallback((actor: string) => {
    setSelectedActors((prev) =>
      prev.includes(actor) ? prev.filter((a) => a !== actor) : [...prev, actor]
    );
  }, []);

  const handleClearActors = useCallback(() => {
    setSelectedActors([]);
  }, []);

  const handleToggleExhibitType = (type: string) => {
    setSelectedExhibitTypes((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]
    );
  };

  const handleClearExhibitTypes = () => {
    setSelectedExhibitTypes([]);
  };

  const handleSelectCard = useCallback(async (card: TimelineCard, updateUrl = true) => {
    if (updateUrl) {
      updateUrlCardParam(card.id, true);
    }

    // If full hydrated details were previously loaded, use immediate cache (0 API / 0 DB requests)
    const cachedCard = cardDetailCache.get(card.id);
    if (cachedCard) {
      setInspectorData(cardToInspectorData(cachedCard));
      return;
    }

    setInspectorData(cardToInspectorData(card));

    const needsColdDetail =
      (card.is_session && card.message_count > (card.messages?.length ?? 0)) ||
      (card.channel === 'audio' && !card.transcript) ||
      (card.channel === 'email' && !card.body);

    if (!needsColdDetail) return;

    setIsLoadingDetail(true);
    try {
      const res = await fetch(`/api/timeline?cardId=${encodeURIComponent(card.id)}`);
      if (!res.ok) return;
      const payload = (await res.json()) as TimelineApiResponse;
      if (payload.card && payload.card.id === card.id) {
        cardDetailCache.set(card.id, payload.card);
        setInspectorData(cardToInspectorData(payload.card));
      }
    } catch {
      // Keep the immediate summary card view if offline
    } finally {
      setIsLoadingDetail(false);
    }
  }, []);

  const handleCloseInspector = useCallback(() => {
    setInspectorData(null);
    updateUrlCardParam(null, true);
  }, []);

  const loadCardById = useCallback(async (cardId: string, updateUrl = false) => {
    if (!cardId) return;

    if (updateUrl) {
      updateUrlCardParam(cardId, false);
    }

    const cachedCard = cardDetailCache.get(cardId);
    if (cachedCard) {
      setInspectorData(cardToInspectorData(cachedCard));
      scrollToElement(`[data-card-id="${cardId}"]`, -120);
      return;
    }

    const inMemoryCard = cards.find((c) => c.id === cardId);
    if (inMemoryCard) {
      handleSelectCard(inMemoryCard, false);
      scrollToElement(`[data-card-id="${cardId}"]`, -120);
      return;
    }

    setIsLoadingDetail(true);
    try {
      const res = await fetch(`/api/timeline?cardId=${encodeURIComponent(cardId)}`);
      if (!res.ok) return;
      const payload = (await res.json()) as TimelineApiResponse;
      if (payload.card) {
        cardDetailCache.set(payload.card.id, payload.card);
        setInspectorData(cardToInspectorData(payload.card));
        setTimeout(() => {
          scrollToElement(`[data-card-id="${cardId}"]`, -120);
        }, 150);
      }
    } catch {
      // Ignore if offline
    } finally {
      setIsLoadingDetail(false);
    }
  }, [cards, handleSelectCard]);

  // Deep-link initial hydration from URL (?card=... / ?cardId=... / ?record=...)
  useEffect(() => {
    const cardIdFromUrl = getCardIdFromUrl();
    if (cardIdFromUrl) {
      loadCardById(cardIdFromUrl, false);
    }
  }, [loadCardById]);

  // Synchronize drawer when user navigates with browser Back / Forward buttons
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      const cardIdFromUrl = getCardIdFromUrl();
      if (cardIdFromUrl) {
        loadCardById(cardIdFromUrl, false);
      } else {
        setInspectorData(null);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [loadCardById]);

  // If a card was linked in URL, ensure it scrolls into view when timeline cards finish loading
  useEffect(() => {
    const cardIdFromUrl = getCardIdFromUrl();
    if (cardIdFromUrl && cards.length > 0) {
      const timer = setTimeout(() => {
        scrollToElement(`[data-card-id="${cardIdFromUrl}"]`, -120);
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [cards]);

  const handleResetAll = useCallback(() => {
    setBrowseAll(false);
    setSelectedDateRange(null);
    setSelectedActors([]);
    setSelectedExhibitTypes([]);
    setSelectedTrack('all');
    setDebouncedFilters({
      dateRange: null,
      actors: [],
      exhibitTypes: [],
      track: 'all',
    });
    scrollToTop();
  }, []);

  return (
    <div className="relative min-h-screen text-slate-900 dark:text-zinc-100 bg-[#f8fafc] dark:bg-gradient-to-b dark:from-[#141416] dark:via-[#0d0d0f] dark:to-[#070708]">
      {/* Ambient Cleanroom Glass Glow Orbs */}
      <div className="ambient-orb w-[320px] h-[320px] sm:w-[650px] sm:h-[650px] bg-teal-200/40 dark:bg-zinc-800/35 -top-32 -left-32"></div>
      <div className="ambient-orb w-[280px] h-[280px] sm:w-[550px] sm:h-[550px] bg-amber-100/45 dark:bg-zinc-700/25 top-1/3 -right-24"></div>
      <div className="ambient-orb w-[360px] h-[360px] sm:w-[750px] sm:h-[750px] bg-rose-100/35 dark:bg-neutral-800/30 -bottom-48 left-1/4"></div>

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
        selectedTrack={selectedTrack}
        setSelectedTrack={setSelectedTrack}
        trackTotals={trackTotals}
        onSearchSubmit={handleImmediateSearch}
        onResetAll={handleResetAll}
        actorProfiles={actorProfiles}
        totals={totals}
        actorScopeRecords={actorScopeRecords}
        selectedDateRange={selectedDateRange}
        onSelectDateRange={setSelectedDateRange}
        yearDensity={yearDensity}
        monthDensity={monthDensity}
        trackMonthDensity={trackMonthDensity}
      />

      <main className="max-w-[1700px] mx-auto px-3 sm:px-6 lg:px-10 pb-20">
        {loading && cards.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 sm:py-32 space-y-3 text-center px-4">
            <Loader2 className="w-8 h-8 animate-spin text-slate-400 dark:text-zinc-500" />
            <span className="text-xs mono text-slate-500 dark:text-zinc-400">
              Loading trial exhibits into client memory...
            </span>
          </div>
        ) : error ? (
          <div className="glass-card rounded-2xl p-6 sm:p-8 max-w-md mx-auto text-center border-rose-300 dark:border-rose-900/60 dark:bg-rose-950/20 break-words">
            <h3 className="font-semibold text-rose-700 dark:text-rose-400 text-sm mb-1">
              Failed to load exhibits
            </h3>
            <p className="text-xs text-slate-600 dark:text-zinc-400 mono">{error}</p>
          </div>
        ) : (
          <>
            {/* Active Filter Pills (Actors, Timeline Track & Date Range) */}
            {(selectedActors.length > 0 || selectedTrack !== 'all' || selectedDateRange) && (
              <div className="flex items-center gap-2 mb-4 flex-wrap animate-in fade-in duration-150">
                <span className="text-xs mono text-slate-500 dark:text-zinc-400 font-semibold mr-1">
                  Filtering by:
                </span>
                {selectedDateRange && (
                  <span className="inline-flex items-center gap-1.5 pl-2.5 pr-2.5 py-1 rounded-full bg-slate-900 dark:bg-zinc-800 text-white text-xs font-medium shadow-sm border border-transparent dark:border-zinc-700/60">
                    <Calendar className="w-3 h-3 text-emerald-400" />
                    <span>
                      {selectedDateRange[0] <= '2005-12' && selectedDateRange[1] <= '2005-12'
                        ? '2000–2005'
                        : selectedDateRange[0].endsWith('-01') &&
                          selectedDateRange[1].endsWith('-12') &&
                          selectedDateRange[0].slice(0, 4) === selectedDateRange[1].slice(0, 4)
                        ? `Year ${selectedDateRange[0].slice(0, 4)}`
                        : `${selectedDateRange[0]} – ${selectedDateRange[1]}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedDateRange(null)}
                      className="hover:text-rose-300 transition-colors cursor-pointer ml-0.5"
                      title="Clear timeline date filter"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                )}
                {selectedTrack !== 'all' && (
                  <span className="inline-flex items-center gap-1.5 pl-2.5 pr-2.5 py-1 rounded-full bg-slate-900 dark:bg-zinc-800 text-white text-xs font-medium shadow-sm border border-transparent dark:border-zinc-700/60">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        selectedTrack === 'public_representation'
                          ? 'bg-teal-400 shadow-[0_0_6px_rgba(20,184,166,0.8)]'
                          : selectedTrack === 'regulatory'
                          ? 'bg-violet-400 shadow-[0_0_6px_rgba(139,92,246,0.8)]'
                          : 'bg-rose-400 shadow-[0_0_6px_rgba(244,63,94,0.8)]'
                      }`}
                    />
                    <span>
                      {selectedTrack === 'public_representation'
                        ? 'Public Representation'
                        : selectedTrack === 'regulatory'
                        ? 'Regulatory & Audits'
                        : 'Private Reality'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedTrack('all')}
                      className="hover:text-rose-300 transition-colors cursor-pointer ml-0.5"
                      title="Clear timeline path filter"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                )}
                {selectedActors.map((actor) => {
                  const prof = getActorProfile(actor);
                  return (
                    <span
                      key={actor}
                      className="inline-flex items-center gap-1.5 pl-2 pr-2.5 py-1 rounded-full bg-slate-900 dark:bg-zinc-800 text-white text-xs font-medium shadow-sm border border-transparent dark:border-zinc-700/60"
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
                    setSelectedTrack('all');
                    setSelectedDateRange(null);
                  }}
                  className="text-xs text-rose-600 hover:text-rose-800 dark:text-rose-400 dark:hover:text-rose-300 font-medium underline ml-2 cursor-pointer"
                >
                  Clear all
                </button>
              </div>
            )}

            {/* Curated front-page banner */}
            {isFeatured && showFeatured && (
              <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl p-5 sm:p-6 sm:py-7 mb-6 border border-amber-300/80 dark:border-amber-500/40 shadow-[0_12px_36px_rgba(245,158,11,0.12)] dark:shadow-[0_12px_40px_rgba(245,158,11,0.08)] bg-gradient-to-br from-amber-500/[0.08] via-white/80 to-amber-500/[0.03] dark:from-amber-500/[0.14] dark:via-zinc-900/90 dark:to-zinc-900/60 backdrop-blur-md flex flex-col sm:flex-row sm:items-center justify-between gap-5 sm:gap-6 animate-in fade-in duration-200">
                <div className="absolute -top-16 -right-16 w-56 h-56 bg-amber-400/15 dark:bg-amber-400/10 rounded-full blur-3xl pointer-events-none" />

                <div className="flex items-start gap-3.5 sm:gap-4 min-w-0 flex-1 relative z-10">
                  <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-gradient-to-br from-amber-500 to-amber-600 text-white shadow-lg shadow-amber-500/30 flex items-center justify-center shrink-0 ring-4 ring-amber-100/80 dark:ring-amber-950/60">
                    <Sparkles className="w-5 h-5 text-white" />
                  </div>
                  <div className="min-w-0">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-100/90 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 mono text-[10px] font-bold tracking-wider uppercase border border-amber-200/80 dark:border-amber-700/60 mb-2">
                      <Sparkles className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                      <span>Curated Chronicle</span>
                    </div>
                    <h2 className="text-base sm:text-lg lg:text-xl font-bold text-slate-900 dark:text-white tracking-tight leading-snug">
                      Start here:{' '}
                      <span className="bg-gradient-to-r from-amber-600 to-amber-500 dark:from-amber-400 dark:to-amber-300 bg-clip-text text-transparent font-extrabold">
                        {cards.length} records
                      </span>{' '}
                      that tell the story
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-300 mt-1 sm:mt-1.5 leading-relaxed max-w-2xl font-normal">
                      A hand-picked path through the{' '}
                      <span className="font-semibold text-slate-800 dark:text-zinc-100">
                        {totals.records.toLocaleString()} records
                      </span>{' '}
                      in the trial repository, in date order. Select any card to open the source exhibit.
                    </p>
                  </div>
                </div>

                <div className="relative z-10 shrink-0 sm:self-center">
                  <button
                    type="button"
                    onClick={() => {
                      setBrowseAll(true);
                      scrollToTop();
                    }}
                    className="group inline-flex items-center justify-center gap-2 px-5 py-2.5 sm:px-6 sm:py-3 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs sm:text-sm font-semibold shadow-md shadow-slate-900/15 dark:shadow-white/10 hover:shadow-xl hover:bg-slate-800 dark:hover:bg-zinc-100 hover:scale-[1.02] active:scale-[0.98] transition-all duration-200 cursor-pointer"
                  >
                    <span>Browse all records</span>
                    <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
                  </button>
                </div>
              </div>
            )}

            {/* Timeline Scrubber (desktop view; revealed when browsing records) */}
            {!showFeatured && (
              <div className="hidden xl:block">
                <TimelineScrubber
                  selectedDateRange={selectedDateRange}
                  setSelectedDateRange={setSelectedDateRange}
                  monthDensity={monthDensity}
                  trackMonthDensity={trackMonthDensity}
                  yearDensity={yearDensity}
                  totalRecords={totalRecords}
                  selectedTrack={selectedTrack}
                  setSelectedTrack={setSelectedTrack}
                />
              </div>
            )}

            {/* Main Content: 3-Column Evidence Deck */}
            <EvidenceDeck
              cards={cards}
              searchQuery={searchQuery}
              trackTotals={trackTotals}
              onSelectCard={handleSelectCard}
              selectedTrack={selectedTrack}
              onSelectTrack={setSelectedTrack}
              selectedActors={selectedActors}
              onToggleActor={handleToggleActor}
              hasNextPage={hasNextPage}
              isFetchingNextPage={isFetchingNextPage}
              onLoadMore={fetchNextPage}
            />
          </>
        )}
      </main>

      {/* Scroll Down Indication for Vertical Timeline */}
      <ScrollDownIndicator />

      {/* Floating Back-to-Top Button */}
      <BackToTop />

      {/* Slide-over Forensic Inspector Drawer */}
      <ForensicInspectorDrawer
        data={inspectorData}
        onClose={handleCloseInspector}
        isLoadingDetail={isLoadingDetail}
      />
    </div>
  );
}

export default function App() {
  const existingClient = useContext(QueryClientContext);

  if (existingClient) {
    return <TimelineApp />;
  }

  return (
    <QueryClientProvider client={defaultFallbackQueryClient}>
      <TimelineApp />
    </QueryClientProvider>
  );
}
