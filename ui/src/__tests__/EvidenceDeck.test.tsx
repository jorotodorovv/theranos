import { describe, it, expect } from "bun:test";
import React from "react";
import { renderToString } from "react-dom/server";
import {
  EvidenceDeck,
  calculateTimelineLayout,
  prepareTimelineSort,
  layoutSortedTimeline,
  calculateMobileStackLayout,
  estimateCardHeight,
  SAME_COLUMN_GAP,
} from "../components/EvidenceDeck";
import { syncLenisScrollBounds } from "../hooks/useSmoothScroll";
import type { TimelineCard } from "../types";
import type { CountSummary } from "../utils/counts";

const mockTrackTotals: Record<string, CountSummary> = {
  public_representation: { records: 420, cards: 150, exhibits: 45 },
  regulatory: { records: 234, cards: 100, exhibits: 20 },
  private_reality: { records: 822, cards: 380, exhibits: 80 },
};

describe("EvidenceDeck record counts and empty-state behavior", () => {
  it("does not show false empty state when track has 234 records but none rendered yet", () => {
    const html = renderToString(
      <EvidenceDeck
        cards={[]}
        trackTotals={mockTrackTotals}
        onSelectCard={() => {}}
        selectedTrack="all"
      />
    );

    // Track badge reflects full 234 records from server trackTotals
    expect(html).toContain("234 records");

    // Must NOT claim that there are no regulatory records in current view
    expect(html).not.toContain("No regulatory records in current view.");

    // Does not show anything in unpopulated path on desktop when records exist further down
    expect(html).not.toContain("in chronicle");
    expect(html).not.toContain("Records appear further down the chronological timeline");
    expect(html).not.toContain("Scroll down to explore");
  });

  it("shows empty state only when the track genuinely has 0 records", () => {
    const zeroRegulatoryTotals: Record<string, CountSummary> = {
      ...mockTrackTotals,
      regulatory: { records: 0, cards: 0, exhibits: 0 },
    };

    const html = renderToString(
      <EvidenceDeck
        cards={[]}
        trackTotals={zeroRegulatoryTotals}
        onSelectCard={() => {}}
        selectedTrack="all"
      />
    );

    expect(html).toContain("No regulatory records in current view.");
    expect(html).not.toContain("234 records");
  });

  it("shows track filtered message when track is deliberately filtered out", () => {
    const html = renderToString(
      <EvidenceDeck
        cards={[]}
        trackTotals={mockTrackTotals}
        onSelectCard={() => {}}
        selectedTrack="public_representation"
      />
    );

    expect(html).toContain("Regulatory path filtered");
    expect(html).toContain("Switch to Regulatory");
    expect(html).not.toContain("No regulatory records in current view.");
  });

  it("provides timeline-start anchor id for scroll targeting", () => {
    const html = renderToString(
      <EvidenceDeck
        cards={[]}
        trackTotals={mockTrackTotals}
        onSelectCard={() => {}}
      />
    );

    expect(html).toContain("id=\"timeline-start\"");
  });
});

  it("hides 3-column track headers on mobile with hidden lg:grid and shows desktop record counts", () => {
    const html = renderToString(
      <EvidenceDeck
        cards={[]}
        trackTotals={mockTrackTotals}
        onSelectCard={() => {}}
        selectedTrack="all"
      />
    );

    // Desktop view shows full pluralized record text
    expect(html).toContain("234 records");
    // Track headers are hidden on mobile using hidden lg:grid
    expect(html).toContain("hidden lg:grid grid-cols-3");
    // Track headers align with the 32px timeline column cards gutter
    expect(html).toContain("glass-card relative overflow-hidden rounded-2xl ml-8");
    expect(html).not.toContain("234 recs");
  });

  it("shows loading indicator in mobile feed when chronicle has records not yet loaded", () => {
    const html = renderToString(
      <EvidenceDeck
        cards={[]}
        trackTotals={mockTrackTotals}
        onSelectCard={() => {}}
        selectedTrack="all"
      />
    );

    expect(html).toContain("Loading chronological records...");
    expect(html).not.toContain("No records match the current filter.");
  });

  it("shows no-records message in mobile feed when chronicle is genuinely empty", () => {
    const allZeroTotals: Record<string, CountSummary> = {
      public_representation: { records: 0, cards: 0, exhibits: 0 },
      regulatory: { records: 0, cards: 0, exhibits: 0 },
      private_reality: { records: 0, cards: 0, exhibits: 0 },
    };

    const html = renderToString(
      <EvidenceDeck
        cards={[]}
        trackTotals={allZeroTotals}
        onSelectCard={() => {}}
        selectedTrack="all"
      />
    );

    expect(html).toContain("No records match the current filter.");
    expect(html).not.toContain("Loading chronological records...");
  });

  it("renders full-width sticky era marker below navbar on mobile", () => {
    const card = {
      id: "card-1",
      exhibit: "PX-1",
      year_month: "2013-05",
      start_time_utc: "2013-05-01T10:00:00Z",
      end_time_utc: "2013-05-01T10:00:00Z",
      display_time: "May 1, 2013",
      track: "public_representation" as const,
      channel: "email" as const,
      exhibit_type: "email" as const,
      message_count: 1,
      title: "Test Card",
      anchor_quote: "Quote",
      provenance: { exhibit: "PX-1" },
      participants: ["Elizabeth Holmes"],
      tags: [],
    };

    const html = renderToString(
      <EvidenceDeck
        cards={[card]}
        trackTotals={mockTrackTotals}
        onSelectCard={() => {}}
        selectedTrack="all"
      />
    );

    expect(html).toContain('id="era-marker-mobile-2013"');
    expect(html).toContain('data-era-year="2013"');
    expect(html).toContain('sticky z-20');
    expect(html).toContain('-ml-10 sm:-ml-14 -mr-3 sm:-mr-6');
    expect(html).toContain('bg-white/95');
    expect(html).toContain('border-b');
    expect(html).toContain('transition-[top] duration-200');
  });

function makeTimelineCard(overrides: Partial<TimelineCard> & { id: string }): TimelineCard {
  return {
    track: "public_representation",
    channel: "email",
    is_session: false,
    start_time_utc: "2013-05-01T10:00:00Z",
    end_time_utc: "2013-05-01T10:00:00Z",
    display_time: "May 1, 2013 • 10:00 AM",
    title: "Test Exhibit Record",
    anchor_quote: "Representative trial exhibit excerpt.",
    anchor_actor: "Elizabeth Holmes",
    participants: ["Elizabeth Holmes", "Sunny Balwani"],
    message_count: 1,
    provenance: { exhibit: "PX-100", page: 1 },
    tags: [],
    messages: [],
    ...overrides,
  };
}

describe("timelineLayout height estimation and split layout calculation", () => {
  it("accounts for photo thumbnails, attachments, chat sessions, audio, and featured banners in estimateCardHeight", () => {
    const baseEmail = makeTimelineCard({ id: "base-email" });
    const photoCard = makeTimelineCard({ id: "photo", channel: "document", image: "photos/edison.jpg" });
    const attachmentCard = makeTimelineCard({
      id: "attachment",
      channel: "document",
      attachment: { filename: "model.xlsx", url: "/files/model.xlsx", type: "xlsx", size: "1.2 MB" },
    });
    const chatCard = makeTimelineCard({
      id: "chat",
      channel: "imessage",
      is_session: true,
      message_count: 4,
      messages: [
        { from: "Elizabeth Holmes", to: ["Sunny Balwani"], timestamp_utc: "2013-05-01T10:00:00Z", display_time: "May 1, 2013 • 10:00 AM", text: "One", page: 1 },
        { from: "Sunny Balwani", to: ["Elizabeth Holmes"], timestamp_utc: "2013-05-01T10:01:00Z", display_time: "May 1, 2013 • 10:01 AM", text: "Two", page: 1 },
      ],
    });
    const featuredCard = makeTimelineCard({
      id: "featured",
      featured: { rank: 1, reasons: [{ id: "key", label: "Key Exhibit" }] },
    });

    expect(estimateCardHeight(photoCard)).toBeGreaterThanOrEqual(estimateCardHeight(baseEmail) + 220);
    expect(estimateCardHeight(attachmentCard)).toBeGreaterThan(estimateCardHeight(baseEmail));
    expect(estimateCardHeight(chatCard)).toBeGreaterThan(estimateCardHeight(baseEmail));
    expect(estimateCardHeight(featuredCard)).toBe(estimateCardHeight(baseEmail) + 42);
  });

  it("produces identical desktop layout from prepareTimelineSort + layoutSortedTimeline and monotonically stacked mobile offsets", () => {
    const cards: TimelineCard[] = [
      makeTimelineCard({
        id: "c3",
        track: "private_reality",
        start_time_utc: "2014-01-15T12:00:00Z",
        end_time_utc: "2014-01-15T12:00:00Z",
        display_time: "Jan 15, 2014 • 12:00 PM",
      }),
      makeTimelineCard({
        id: "c1",
        track: "public_representation",
        start_time_utc: "2013-05-01T09:00:00Z",
        end_time_utc: "2013-05-01T09:00:00Z",
        display_time: "May 1, 2013 • 9:00 AM",
      }),
      makeTimelineCard({
        id: "c2",
        track: "regulatory",
        start_time_utc: "2013-05-01T09:30:00Z",
        end_time_utc: "2013-05-01T09:30:00Z",
        display_time: "May 1, 2013 • 9:30 AM",
      }),
    ];
    const heights = { c1: 240, c2: 260, c3: 280 };

    const combined = calculateTimelineLayout(cards, heights);
    const prepared = prepareTimelineSort(cards);
    const desktop = layoutSortedTimeline(prepared.sortedCards, prepared.parsedById, heights);

    expect(prepared.sortedCards.map((c) => c.id)).toEqual(["c1", "c2", "c3"]);
    expect(desktop.positions).toEqual(combined.positions);
    expect(desktop.totalHeight).toBe(combined.totalHeight);
    expect(desktop.eraMarkers).toEqual(combined.eraMarkers);

    const mobile = calculateMobileStackLayout(prepared.sortedCards, prepared.parsedById, heights);
    expect(mobile).toHaveLength(3);
    expect(mobile[0].isNewYear).toBe(true);
    expect(mobile[1].isNewYear).toBe(false);
    expect(mobile[2].isNewYear).toBe(true);
    expect(mobile[1].y).toBe(mobile[0].y + 240 + SAME_COLUMN_GAP);
    expect(mobile[2].y).toBeGreaterThan(mobile[1].y + 260 + SAME_COLUMN_GAP);
  });
});

describe("syncLenisScrollBounds smooth scroll preservation", () => {
  it("updates dimensions without resetting targetScroll or animatedScroll during active smooth scrolling", () => {
    let resized = 0;
    const target = {
      dimensions: {
        resize: () => {
          resized += 1;
          target.limit = 14000;
        },
      },
      isScrolling: "smooth",
      limit: 6500,
      targetScroll: 4800,
      animatedScroll: 3900,
      actualScroll: 3890,
    };

    syncLenisScrollBounds(target);

    expect(resized).toBe(1);
    expect(target.limit).toBe(14000);
    expect(target.targetScroll).toBe(4800);
    expect(target.animatedScroll).toBe(3900);
  });

  it("clamps targetScroll only when idle and targetScroll exceeds shrunk limit", () => {
    const target = {
      dimensions: {
        resize: () => {
          target.limit = 1200;
        },
      },
      isScrolling: false,
      limit: 5000,
      targetScroll: 3500,
      animatedScroll: 3500,
      actualScroll: 1200,
    };

    syncLenisScrollBounds(target);

    expect(target.targetScroll).toBe(1200);
    expect(target.animatedScroll).toBe(1200);
    expect(() => syncLenisScrollBounds(null)).not.toThrow();
  });
});

describe("EvidenceDeck batch virtualization and GPU positioning", () => {
  it("uses GPU translate3d transforms without card top-transitions, omits offscreen desktop cards, and keeps pinnedCardId mounted", () => {
    const cards: TimelineCard[] = Array.from({ length: 18 }, (_, i) => {
      const day = String(i + 1).padStart(2, "0");
      return makeTimelineCard({
        id: `batch-card-${i + 1}`,
        track: i % 3 === 0 ? "public_representation" : i % 3 === 1 ? "regulatory" : "private_reality",
        start_time_utc: `2014-03-${day}T12:00:00Z`,
        end_time_utc: `2014-03-${day}T12:00:00Z`,
        display_time: `Mar ${i + 1}, 2014 • 12:00 PM`,
        image: i === 17 ? "photos/far-down.jpg" : null,
      });
    });

    const unpinnedHtml = renderToString(
      <EvidenceDeck
        cards={cards}
        trackTotals={mockTrackTotals}
        onSelectCard={() => {}}
      />
    );

    // Near-top cards render with translate3d and layout/style containment instead of transition-[top]
    expect(unpinnedHtml).toContain('data-card-id="batch-card-1"');
    expect(unpinnedHtml).toContain('data-timeline-y="76"');
    expect(unpinnedHtml).toContain("translate3d(0, 76px, 0)");
    expect(unpinnedHtml).toContain("contain:layout style");
    expect(unpinnedHtml).not.toContain('group/lineage transition-[top]');

    // Offscreen tail card past initial viewport window (2400px) is omitted on desktop and replaced by height spacer on mobile
    expect(unpinnedHtml).not.toContain('data-card-id="batch-card-18"');
    expect(unpinnedHtml).toContain('aria-hidden="true"');

    // Sticky era milestone banners retain smooth top docking transitions
    expect(unpinnedHtml).toContain('id="era-marker-2014"');
    expect(unpinnedHtml).toContain('id="era-marker-mobile-2014"');

    // Pinning an offscreen card keeps it mounted for deep-link / inspector scroll targeting
    const pinnedHtml = renderToString(
      <EvidenceDeck
        cards={cards}
        trackTotals={mockTrackTotals}
        onSelectCard={() => {}}
        pinnedCardId="batch-card-18"
      />
    );
    expect(pinnedHtml).toContain('data-card-id="batch-card-18"');
  });
});
