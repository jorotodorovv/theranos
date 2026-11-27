import React, { useState, useEffect, useContext, useCallback, useRef } from 'react';
import {
  QueryClient,
  QueryClientProvider,
  QueryClientContext,
} from '@tanstack/react-query';
import { useSmoothScroll, syncLenisScrollBounds } from './hooks/useSmoothScroll';
import { useTimelineDeck } from './hooks/useTimelineDeck';
import { Navbar } from './components/Navbar';
import { TimelineScrubber } from './components/TimelineScrubber';
import { EvidenceDeck } from './components/EvidenceDeck';
import { ForensicInspectorDrawer } from './components/ForensicInspectorDrawer';
import { ActorWikiPage } from './components/ActorWikiPage';
import { BackToTop } from './components/BackToTop';
import { ScrollDownIndicator } from './components/ScrollDownIndicator';
import { XIcon } from './components/XIcon';
import type { TimelineCard, SelectedInspectorData } from './types';
import type { TimelineApiResponse } from './utils/timelineApi';
import type { TimelineTrack } from './components/TimelinePathFilter';
import { scrollToTop, scrollToElement } from './utils/scroll';
import { getCardIdFromUrl, updateUrlCardParam } from './utils/xShare';
import { readFiltersFromUrl, writeFiltersToUrl } from './utils/filterUrl';
import { formatTagLabel } from './utils/formatters';
import { EXHIBIT_TYPES } from './utils/exhibitTypes';
import { Loader2, X, Calendar, ArrowRight, Hash, Layers, Link2, Check } from 'lucide-react';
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
    has_pdf: card.has_pdf,
    pdf_filename: card.pdf_filename,
  };
}

// In-memory cache for full hydrated card details (cold inspector payload)
const cardDetailCache = new Map<string, TimelineCard>();

export const BROWSE_ALL_STORAGE_KEY = 'theranos-browse-all';

export function getInitialBrowseAll(): boolean {
  try {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(BROWSE_ALL_STORAGE_KEY) === 'true';
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
  return false;
}

export function setStoredBrowseAll(value: boolean): void {
  try {
    if (typeof localStorage !== 'undefined') {
      if (value) {
        localStorage.setItem(BROWSE_ALL_STORAGE_KEY, 'true');
      } else {
        localStorage.removeItem(BROWSE_ALL_STORAGE_KEY);
      }
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}

function TimelineApp() {
  // Filters in the page URL (a shared link) seed the initial state
  const [initialFilters] = useState(() => readFiltersFromUrl());
  const [searchQuery, setSearchQuery] = useState(initialFilters.search);
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState(initialFilters.search);
  // Immediate UI filter state keeps UI (checkboxes, pills, dropdowns) at 60fps
  const [selectedDateRange, setSelectedDateRange] = useState<[string, string] | null>(initialFilters.dateRange);
  const [selectedActors, setSelectedActors] = useState<string[]>(initialFilters.actors);
  const [selectedExhibitTypes, setSelectedExhibitTypes] = useState<string[]>(initialFilters.exhibitTypes);
  const [selectedTags, setSelectedTags] = useState<string[]>(initialFilters.tags);
  const [selectedTrack, setSelectedTrack] = useState<TimelineTrack>(initialFilters.track);

  // Debounced filter state passed to query engine to batch rapid filter changes into 1 request
  const [debouncedFilters, setDebouncedFilters] = useState({
    dateRange: selectedDateRange,
    actors: selectedActors,
    exhibitTypes: selectedExhibitTypes,
    tags: selectedTags,
    track: selectedTrack,
  });
  const [linkCopied, setLinkCopied] = useState(false);

  // The front page opens on the curated shortlist; once the user clicks "Browse all", remember it across reloads.
  const [browseAll, setBrowseAllState] = useState<boolean>(getInitialBrowseAll);

  const setBrowseAll = useCallback((value: boolean) => {
    setBrowseAllState(value);
    setStoredBrowseAll(value);
  }, []);

  // Slide-over drawer state
  const [inspectorData, setInspectorData] = useState<SelectedInspectorData | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [selectedActorWiki, setSelectedActorWiki] = useState<string | null>(null);
  const [deepLinkCardId, setDeepLinkCardId] = useState<string | null>(() => getCardIdFromUrl());
  const pendingDeepLinkScrollRef = useRef<string | null>(getCardIdFromUrl());

  // Only mount TimelineScrubber on xl+ viewports in the browser (keep true during SSR)
  const [isXlDesktop, setIsXlDesktop] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    if (typeof window.matchMedia === 'function') {
      return window.matchMedia('(min-width: 1280px)').matches;
    }
    return window.innerWidth >= 1280;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(min-width: 1280px)');
    const handleChange = () => setIsXlDesktop(mq.matches);
    handleChange();
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', handleChange);
      return () => mq.removeEventListener('change', handleChange);
    }
    mq.addListener(handleChange);
    return () => mq.removeListener(handleChange);
  }, []);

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
      selectedTags.length === 0 &&
      selectedTrack === 'all';

    if (isCleared) {
      setDebouncedFilters({
        dateRange: null,
        actors: [],
        exhibitTypes: [],
        tags: [],
        track: 'all',
      });
      return;
    }

    const timer = setTimeout(() => {
      setDebouncedFilters({
        dateRange: selectedDateRange,
        actors: selectedActors,
        exhibitTypes: selectedExhibitTypes,
        tags: selectedTags,
        track: selectedTrack,
      });
    }, 200);

    return () => clearTimeout(timer);
  }, [selectedDateRange, selectedActors, selectedExhibitTypes, selectedTags, selectedTrack]);

  // Mirror the applied filters into the address bar so the current view can be shared as a link
  useEffect(() => {
    writeFiltersToUrl({
      search: debouncedSearchQuery,
      track: debouncedFilters.track,
      exhibitTypes: debouncedFilters.exhibitTypes,
      tags: debouncedFilters.tags,
      actors: debouncedFilters.actors,
      dateRange: debouncedFilters.dateRange,
    });
  }, [debouncedSearchQuery, debouncedFilters]);

  const handleCopyLink = useCallback(async () => {
    if (typeof window === 'undefined') return;
    // Share the filtered view itself, not whichever record happens to be open
    const url = new URL(window.location.href);
    url.searchParams.delete('card');
    url.searchParams.delete('cardId');
    url.searchParams.delete('record');
    try {
      await navigator.clipboard.writeText(url.toString());
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      // Clipboard blocked; the address bar still holds the shareable URL
    }
  }, []);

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
    debouncedFilters.tags.length === 0 &&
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
    tagCatalog,
    tagCounts,
    isFeatured,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useTimelineDeck({
    searchQuery: debouncedSearchQuery,
    selectedDateRange: debouncedFilters.dateRange,
    selectedActors: debouncedFilters.actors,
    selectedExhibitTypes: debouncedFilters.exhibitTypes,
    selectedTags: debouncedFilters.tags,
    selectedTrack: debouncedFilters.track,
    featured: showFeatured,
  });

  // Keep smooth scroll bounds in sync when batches load or filters change without resetting glide momentum
  useEffect(() => {
    if (loading || !lenisRef.current) return;
    syncLenisScrollBounds(lenisRef.current);
    const rafId = window.requestAnimationFrame(() => {
      syncLenisScrollBounds(lenisRef.current);
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [cards, loading, lenisRef]);

  const handleToggleActor = useCallback((actor: string) => {
    setSelectedActors((prev) =>
      prev.includes(actor) ? prev.filter((a) => a !== actor) : [...prev, actor]
    );
  }, []);

  const handleClearActors = useCallback(() => {
    setSelectedActors([]);
  }, []);

  const handleToggleExhibitType = useCallback((type: string) => {
    setSelectedExhibitTypes((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]
    );
  }, []);

  const handleClearExhibitTypes = useCallback(() => {
    setSelectedExhibitTypes([]);
  }, []);

  const handleToggleTag = useCallback((tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  }, []);

  const handleClearTags = useCallback(() => {
    setSelectedTags([]);
  }, []);

  const handleOpenActorWiki = useCallback((actorName: string) => {
    setSelectedActorWiki(actorName);
  }, []);

  const handleCloseActorWiki = useCallback(() => {
    setSelectedActorWiki(null);
  }, []);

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

  const cardsRef = useRef(cards);
  cardsRef.current = cards;

  const handleCloseInspector = useCallback(() => {
    pendingDeepLinkScrollRef.current = null;
    setDeepLinkCardId(null);
    setInspectorData(null);
    updateUrlCardParam(null, true);
  }, []);

  const pinnedCardId = inspectorData?.id ?? deepLinkCardId;

  const scrollDeepLinkCardOnce = useCallback((cardId: string) => {
    if (typeof document === 'undefined') return false;
    const escapedId = cardId.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    const selector = `[data-card-id="${escapedId}"]`;
    if (!document.querySelector(selector)) return false;
    pendingDeepLinkScrollRef.current = null;
    scrollToElement(selector, -120);
    return true;
  }, []);

  const loadCardById = useCallback(async (cardId: string, updateUrl = false) => {
    if (!cardId) return;

    if (updateUrl) {
      updateUrlCardParam(cardId, false);
    }

    const cachedCard = cardDetailCache.get(cardId);
    if (cachedCard) {
      setInspectorData(cardToInspectorData(cachedCard));
      scrollDeepLinkCardOnce(cardId);
      return;
    }

    const inMemoryCard = cardsRef.current.find((c) => c.id === cardId);
    if (inMemoryCard) {
      handleSelectCard(inMemoryCard, false);
      scrollDeepLinkCardOnce(cardId);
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
          scrollDeepLinkCardOnce(cardId);
        }, 150);
      }
    } catch {
      // Ignore if offline
    } finally {
      setIsLoadingDetail(false);
    }
  }, [handleSelectCard, scrollDeepLinkCardOnce]);

  // Deep-link initial hydration from URL (?card=... / ?cardId=... / ?record=...)
  useEffect(() => {
    const cardIdFromUrl = getCardIdFromUrl();
    if (cardIdFromUrl) {
      pendingDeepLinkScrollRef.current = cardIdFromUrl;
      loadCardById(cardIdFromUrl, false);
    }
  }, [loadCardById]);

  // Synchronize drawer when user navigates with browser Back / Forward buttons
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      const urlFilters = readFiltersFromUrl();
      setSearchQuery(urlFilters.search);
      setDebouncedSearchQuery(urlFilters.search);
      setSelectedDateRange(urlFilters.dateRange);
      setSelectedActors(urlFilters.actors);
      setSelectedExhibitTypes(urlFilters.exhibitTypes);
      setSelectedTags(urlFilters.tags);
      setSelectedTrack(urlFilters.track);
      setDebouncedFilters({
        dateRange: urlFilters.dateRange,
        actors: urlFilters.actors,
        exhibitTypes: urlFilters.exhibitTypes,
        tags: urlFilters.tags,
        track: urlFilters.track,
      });

      const cardIdFromUrl = getCardIdFromUrl();
      setDeepLinkCardId(cardIdFromUrl);
      if (cardIdFromUrl) {
        pendingDeepLinkScrollRef.current = cardIdFromUrl;
        loadCardById(cardIdFromUrl, false);
      } else {
        pendingDeepLinkScrollRef.current = null;
        setInspectorData(null);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [loadCardById]);

  // If a card was linked in URL, scroll to it once when its card element finishes mounting
  useEffect(() => {
    const targetId = pendingDeepLinkScrollRef.current;
    if (!targetId || cards.length === 0) return;
    if (!cards.some((c) => c.id === targetId)) return;

    const timer = setTimeout(() => {
      scrollDeepLinkCardOnce(targetId);
    }, 100);
    return () => clearTimeout(timer);
  }, [cards, pinnedCardId, scrollDeepLinkCardOnce]);

  const handleResetAll = useCallback(() => {
    setSelectedDateRange(null);
    setSelectedActors([]);
    setSelectedExhibitTypes([]);
    setSelectedTags([]);
    setSelectedTrack('all');
    setDebouncedFilters({
      dateRange: null,
      actors: [],
      exhibitTypes: [],
      tags: [],
      track: 'all',
    });
    scrollToTop();
  }, []);

  return (
    <div className="relative isolate min-h-screen text-slate-900 dark:text-zinc-100 bg-[#f8fafc] dark:bg-[#09090c]">
      {/* Ambient Cleanroom Glass Glow Orbs */}
      <div className="ambient-orb w-[320px] h-[320px] sm:w-[650px] sm:h-[650px] bg-teal-200/40 dark:bg-teal-500/[0.11] -top-32 -left-32"></div>
      <div className="ambient-orb w-[280px] h-[280px] sm:w-[550px] sm:h-[550px] bg-amber-100/45 dark:bg-violet-500/[0.09] top-1/3 -right-24"></div>
      <div className="ambient-orb w-[360px] h-[360px] sm:w-[750px] sm:h-[750px] bg-rose-100/35 dark:bg-rose-500/[0.08] -bottom-48 left-1/4"></div>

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
        selectedTags={selectedTags}
        onToggleTag={handleToggleTag}
        onClearTags={handleClearTags}
        tagCatalog={tagCatalog}
        tagCounts={tagCounts}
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
          <div className="glass-card rounded-2xl p-6 sm:p-8 max-w-md mx-auto text-center border-rose-300 dark:border-rose-400/25 dark:bg-rose-500/[0.07] break-words">
            <h3 className="font-semibold text-rose-700 dark:text-rose-300 text-sm mb-1">
              Failed to load exhibits
            </h3>
            <p className="text-xs text-slate-600 dark:text-zinc-400 mono">{error}</p>
          </div>
        ) : (
          <>
            {/* Active Filter Pills (Date Range, Timeline Track, Exhibit Types, Topics & Actors) */}
            {(selectedActors.length > 0 ||
              selectedTrack !== 'all' ||
              selectedDateRange ||
              selectedExhibitTypes.length > 0 ||
              selectedTags.length > 0) && (
              <div className="flex items-center gap-2 mb-4 flex-wrap animate-in fade-in duration-150">
                <span className="text-xs mono text-slate-500 dark:text-zinc-400 font-semibold mr-1">
                  Filtering by:
                </span>
                {selectedDateRange && (
                  <span className="inline-flex items-center gap-1.5 pl-2.5 pr-2.5 py-1 rounded-full bg-slate-900 dark:bg-white/[0.1] text-white dark:text-zinc-100 text-xs font-medium shadow-sm border border-transparent dark:border-white/[0.15]">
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
                  <span className="inline-flex items-center gap-1.5 pl-2.5 pr-2.5 py-1 rounded-full bg-slate-900 dark:bg-white/[0.1] text-white dark:text-zinc-100 text-xs font-medium shadow-sm border border-transparent dark:border-white/[0.15]">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        selectedTrack === 'public_representation'
                          ? 'bg-teal-400 shadow-[0_0_6px_rgba(45,212,191,0.55)]'
                          : selectedTrack === 'regulatory'
                          ? 'bg-violet-400 shadow-[0_0_6px_rgba(167,139,250,0.55)]'
                          : 'bg-rose-400 shadow-[0_0_6px_rgba(251,113,133,0.55)]'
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
                {selectedExhibitTypes.map((type) => {
                  const label = EXHIBIT_TYPES.find((t) => t.id === type)?.label ?? type;
                  return (
                    <span
                      key={`type-${type}`}
                      className="inline-flex items-center gap-1.5 pl-2.5 pr-2.5 py-1 rounded-full bg-slate-900 dark:bg-white/[0.1] text-white dark:text-zinc-100 text-xs font-medium shadow-sm border border-transparent dark:border-white/[0.15]"
                    >
                      <Layers className="w-3 h-3 text-slate-300 dark:text-zinc-400" />
                      <span>{label}</span>
                      <button
                        type="button"
                        onClick={() => handleToggleExhibitType(type)}
                        className="hover:text-rose-300 transition-colors cursor-pointer"
                        title={`Remove ${label}`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  );
                })}
                {selectedTags.map((tag) => {
                  const label = formatTagLabel(tag);
                  return (
                    <span
                      key={`tag-${tag}`}
                      className="inline-flex items-center gap-1.5 pl-2.5 pr-2.5 py-1 rounded-full bg-slate-900 dark:bg-white/[0.1] text-white dark:text-zinc-100 text-xs font-medium shadow-sm border border-transparent dark:border-white/[0.15]"
                    >
                      <Hash className="w-3 h-3 text-emerald-400" />
                      <span>{label}</span>
                      <button
                        type="button"
                        onClick={() => handleToggleTag(tag)}
                        className="hover:text-rose-300 transition-colors cursor-pointer"
                        title={`Remove ${label}`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  );
                })}
                {selectedActors.map((actor) => {
                  const prof = getActorProfile(actor);
                  return (
                    <span
                      key={actor}
                      className="inline-flex items-center gap-1.5 pl-2 pr-2.5 py-1 rounded-full bg-slate-900 dark:bg-white/[0.1] text-white dark:text-zinc-100 text-xs font-medium shadow-sm border border-transparent dark:border-white/[0.15]"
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
                    handleClearTags();
                    setSelectedTrack('all');
                    setSelectedDateRange(null);
                  }}
                  className="text-xs text-rose-600 hover:text-rose-800 dark:text-rose-400 dark:hover:text-rose-300 font-medium underline ml-2 cursor-pointer"
                >
                  Clear all
                </button>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  title="Copy a link to this filtered view"
                  className="ml-auto inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full glass-card border border-white/80 dark:border-white/[0.09] text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-zinc-300 dark:hover:text-white transition-colors cursor-pointer"
                >
                  {linkCopied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Link2 className="w-3.5 h-3.5" />
                  )}
                  <span>{linkCopied ? 'Link copied' : 'Copy link'}</span>
                </button>
              </div>
            )}

            {/* Curated front-page banner */}
            {isFeatured && showFeatured && (
              <section
                aria-label="Curated records overview"
                className="mb-6 rounded-xl bg-white dark:bg-[#12141a] border border-slate-200/90 dark:border-white/[0.08] shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:shadow-[0_12px_36px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.05)] px-5 py-4 sm:px-6 sm:py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-teal-500 dark:bg-teal-400" />
                      <span className="w-1.5 h-1.5 rounded-full bg-violet-500 dark:bg-violet-400" />
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500 dark:bg-rose-400" />
                    </span>
                    <span className="mono text-[11px] font-medium uppercase tracking-[0.08em] text-slate-400 dark:text-zinc-400">
                      Curated Index / {cards.length} of {totals.records.toLocaleString()} records
                    </span>
                  </div>
                  <h2 className="text-lg sm:text-[20px] font-semibold text-slate-900 dark:text-zinc-100 tracking-[-0.02em] leading-snug">
                    Start here: {cards.length} records that tell the story
                  </h2>
                  <p className="text-xs sm:text-[13px] text-slate-500 dark:text-zinc-400 leading-relaxed max-w-2xl">
                    Key trial exhibits arranged chronologically across public claims, regulatory filings, and internal records.
                  </p>
                </div>

                <div className="shrink-0 sm:self-center">
                  <button
                    type="button"
                    onClick={() => {
                      setBrowseAll(true);
                      scrollToTop();
                    }}
                    className="group inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white/[0.11] dark:hover:bg-white/[0.18] dark:border dark:border-white/[0.16] text-white dark:text-zinc-100 text-xs sm:text-[13px] font-medium transition-colors cursor-pointer dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]"
                  >
                    <span>Browse all {totals.records.toLocaleString()} records</span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-400 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-white dark:group-hover:text-white" />
                  </button>
                </div>
              </section>
            )}

            {/* Timeline Scrubber (desktop view; revealed when browsing records) */}
            {!showFeatured && isXlDesktop && (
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
              selectedTags={selectedTags}
              onToggleTag={handleToggleTag}
              hasNextPage={hasNextPage}
              isFetchingNextPage={isFetchingNextPage}
              onLoadMore={fetchNextPage}
              pinnedCardId={pinnedCardId}
            />
          </>
        )}
      </main>

      {/* Subtle Floating Creator X Profile Icon */}
      <a
        href="https://x.com/georgizhtodorov"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Follow @georgizhtodorov on X"
        title="@georgizhtodorov on X"
        className="fixed bottom-4 left-4 sm:bottom-7 sm:left-7 z-40 w-9 h-9 rounded-full bg-white/85 dark:bg-zinc-900/85 hover:bg-white dark:hover:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 shadow-md hover:shadow-lg hover:border-slate-300 dark:hover:border-zinc-700 text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white backdrop-blur-xl flex items-center justify-center transition-all duration-200 active:scale-95"
      >
        <XIcon className="w-3.5 h-3.5" />
      </a>

      {/* Scroll Down Indication for Vertical Timeline */}
      <ScrollDownIndicator />

      {/* Floating Back-to-Top Button */}
      <BackToTop />

      {/* Slide-over Forensic Inspector Drawer */}
      <ForensicInspectorDrawer
        data={inspectorData}
        onClose={handleCloseInspector}
        isLoadingDetail={isLoadingDetail}
        onOpenActorWiki={handleOpenActorWiki}
      />

      {/* Dedicated Historical Actor Dossier & Wiki Page */}
      {selectedActorWiki && (
        <ActorWikiPage
          actorName={selectedActorWiki}
          onClose={handleCloseActorWiki}
        />
      )}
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
