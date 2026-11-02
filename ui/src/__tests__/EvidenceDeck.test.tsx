import { describe, it, expect } from "bun:test";
import React from "react";
import { renderToString } from "react-dom/server";
import { EvidenceDeck } from "../components/EvidenceDeck";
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

  it("applies highlight ring to target card matching highlightedCardId prop", () => {
    const cardA = {
      id: "card-deep-1",
      track: "public_representation" as const,
      channel: "document" as const,
      is_session: false,
      start_time_utc: "2014-06-01T12:00:00Z",
      end_time_utc: "2014-06-01T12:00:00Z",
      display_time: "Jun 1, 2014",
      title: "Card Deep 1",
      anchor_quote: null,
      anchor_actor: "Elizabeth Holmes",
      participants: ["Elizabeth Holmes"],
      message_count: 1,
      provenance: { exhibit: "Trial Exh. 7701", page: 1 },
      tags: [],
      messages: [],
    };

    const html = renderToString(
      <EvidenceDeck
        cards={[cardA]}
        trackTotals={mockTrackTotals}
        onSelectCard={() => {}}
        highlightedCardId="card-deep-1"
      />
    );
    expect(html).toContain("animate-pulse ring-2 ring-amber-500");
  });
