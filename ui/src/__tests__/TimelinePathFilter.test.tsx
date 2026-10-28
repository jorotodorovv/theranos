import { describe, it, expect } from 'bun:test';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { TimelinePathFilter, TIMELINE_TRACKS } from '../components/TimelinePathFilter';
import { Navbar } from '../components/Navbar';
import type { CountSummary } from '../utils/counts';
import type { ActorAccountSummary } from '../types';

const mockTrackTotals: Record<string, CountSummary> = {
  public_representation: { records: 420, cards: 150, exhibits: 45 },
  regulatory: { records: 310, cards: 110, exhibits: 30 },
  private_reality: { records: 822, cards: 380, exhibits: 80 },
};

const mockActors: ActorAccountSummary[] = [
  {
    name: 'Elizabeth Holmes',
    totalCount: 1000,
    hasPhoto: true,
    importance: 10,
    tracks: {
      public_representation: 300,
      regulatory: 200,
      private_reality: 500,
    },
  },
];

describe('TimelinePathFilter', () => {
  it('renders trigger button in default/all state', () => {
    const html = renderToString(
      <TimelinePathFilter
        selectedTrack="all"
        onSelectTrack={() => {}}
        trackTotals={mockTrackTotals}
        totalRecords={1552}
      />
    );

    expect(html).toContain('Timeline Path');
    expect(html).not.toContain('Clear timeline path filter');
  });

  it('renders trigger button in active public track state with clear button', () => {
    const html = renderToString(
      <TimelinePathFilter
        selectedTrack="public_representation"
        onSelectTrack={() => {}}
        trackTotals={mockTrackTotals}
        totalRecords={1552}
      />
    );

    expect(html).toContain('Public');
    expect(html).toContain('bg-teal-500');
    expect(html).toContain('Clear timeline path filter');
  });

  it('renders trigger button in active regulatory track state', () => {
    const html = renderToString(
      <TimelinePathFilter
        selectedTrack="regulatory"
        onSelectTrack={() => {}}
        trackTotals={mockTrackTotals}
        totalRecords={1552}
      />
    );

    expect(html).toContain('Regulatory');
    expect(html).toContain('bg-violet-500');
    expect(html).toContain('Clear timeline path filter');
  });

  it('renders trigger button in active private track state', () => {
    const html = renderToString(
      <TimelinePathFilter
        selectedTrack="private_reality"
        onSelectTrack={() => {}}
        trackTotals={mockTrackTotals}
        totalRecords={1552}
      />
    );

    expect(html).toContain('Private');
    expect(html).toContain('bg-rose-500');
    expect(html).toContain('Clear timeline path filter');
  });

  it('defines all 4 required timeline track options', () => {
    const ids = TIMELINE_TRACKS.map((t) => t.id);
    expect(ids).toEqual(['all', 'public_representation', 'regulatory', 'private_reality']);

    const labels = TIMELINE_TRACKS.map((t) => t.label);
    expect(labels).toContain('All Paths');
    expect(labels).toContain('Public Representation');
    expect(labels).toContain('Regulatory & Audits');
    expect(labels).toContain('Private Reality');
  });
});

describe('Navbar integration with TimelinePathFilter', () => {
  it('renders TimelinePathFilter inside Navbar', () => {
    const html = renderToString(
      <Navbar
        searchQuery=""
        setSearchQuery={() => {}}
        selectedActors={[]}
        onToggleActor={() => {}}
        onClearActors={() => {}}
        selectedExhibitTypes={[]}
        onToggleExhibitType={() => {}}
        onClearExhibitTypes={() => {}}
        selectedTrack="all"
        setSelectedTrack={() => {}}
        trackTotals={mockTrackTotals}
        actorProfiles={mockActors}
        totals={{ records: 1552, cards: 640, exhibits: 155 }}
        actorScopeRecords={1552}
      />
    );

    expect(html).toContain('Timeline Path');
  });

  it('renders active timeline path filter badge inside Navbar when a track is selected', () => {
    const html = renderToString(
      <Navbar
        searchQuery=""
        setSearchQuery={() => {}}
        selectedActors={[]}
        onToggleActor={() => {}}
        onClearActors={() => {}}
        selectedExhibitTypes={[]}
        onToggleExhibitType={() => {}}
        onClearExhibitTypes={() => {}}
        selectedTrack="regulatory"
        setSelectedTrack={() => {}}
        trackTotals={mockTrackTotals}
        actorProfiles={mockActors}
        totals={{ records: 310, cards: 110, exhibits: 30 }}
        actorScopeRecords={310}
      />
    );

    expect(html).toContain('Regulatory');
    expect(html).toContain('Clear timeline path filter');
  });
});
