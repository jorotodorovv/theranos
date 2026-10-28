import { describe, it, expect } from 'bun:test';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { TimelineYearFilter } from '../components/TimelineYearFilter';
import { TimelineScrubber } from '../components/TimelineScrubber';
import { Navbar } from '../components/Navbar';
import type { ActorAccountSummary } from '../types';

const mockYearDensity: Record<number, number> = {
  2000: 5,
  2001: 2,
  2002: 8,
  2003: 15,
  2004: 25,
  2005: 40,
  2006: 80,
  2007: 120,
  2008: 150,
  2009: 180,
  2010: 220,
  2011: 300,
  2012: 350,
  2013: 420,
  2014: 680,
  2015: 550,
  2016: 210,
};

const mockMonthDensity: Record<string, number> = {};
const mockTrackMonthDensity: Record<string, Record<string, number>> = {};

for (let yr = 2000; yr <= 2016; yr++) {
  for (let m = 1; m <= 12; m++) {
    const ym = `${yr}-${String(m).padStart(2, '0')}`;
    mockMonthDensity[ym] = 10;
    mockTrackMonthDensity[ym] = {
      private_reality: 5,
      public_representation: 3,
      regulatory: 2,
    };
  }
}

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

describe('TimelineYearFilter', () => {
  it('renders trigger button in default/all state with Years', () => {
    const html = renderToString(
      <TimelineYearFilter
        selectedDateRange={null}
        onSelectDateRange={() => {}}
        yearDensity={mockYearDensity}
        monthDensity={mockMonthDensity}
        trackMonthDensity={mockTrackMonthDensity}
      />
    );

    expect(html).toContain('Years');
    expect(html).not.toContain('Clear year filter');
  });

  it('renders trigger button with selected single year (e.g. 2014) and clear button', () => {
    const html = renderToString(
      <TimelineYearFilter
        selectedDateRange={['2014-01', '2014-12']}
        onSelectDateRange={() => {}}
        yearDensity={mockYearDensity}
        monthDensity={mockMonthDensity}
        trackMonthDensity={mockTrackMonthDensity}
      />
    );

    expect(html).toContain('2014');
    expect(html).toContain('Clear year filter');
    expect(html).toContain('bg-slate-900');
  });

  it('renders trigger button with multi-year date range (e.g. 2010–2012)', () => {
    const html = renderToString(
      <TimelineYearFilter
        selectedDateRange={['2010-01', '2012-12']}
        onSelectDateRange={() => {}}
        yearDensity={mockYearDensity}
        monthDensity={mockMonthDensity}
        trackMonthDensity={mockTrackMonthDensity}
      />
    );

    expect(html).toContain('2010–2012');
    expect(html).toContain('Clear year filter');
  });

  it('renders all 17 year-separated bars from 2000 to 2016 when popover is open', () => {
    const html = renderToString(
      <TimelineYearFilter
        defaultOpen={true}
        selectedDateRange={null}
        onSelectDateRange={() => {}}
        yearDensity={mockYearDensity}
        monthDensity={mockMonthDensity}
        trackMonthDensity={mockTrackMonthDensity}
      />
    );

    for (let yr = 2000; yr <= 2016; yr++) {
      expect(html).toContain(`data-year="${yr}"`);
      expect(html).toContain(`’${String(yr).slice(2)}`);
    }
    expect(html).toContain('bg-rose-500'); // Private reality
    expect(html).toContain('bg-teal-500'); // Public representation
    expect(html).toContain('bg-violet-500'); // Regulatory
  });

  it('highlights selected year bar and dims others when a year is active', () => {
    const html = renderToString(
      <TimelineYearFilter
        defaultOpen={true}
        selectedDateRange={['2014-01', '2014-12']}
        onSelectDateRange={() => {}}
        yearDensity={mockYearDensity}
        monthDensity={mockMonthDensity}
        trackMonthDensity={mockTrackMonthDensity}
      />
    );

    expect(html).toContain('Tyler Shultz Revolt / Normandy Crisis');
    expect(html).toContain('opacity-30');
    expect(html).toContain('ring-2 ring-slate-900');
  });
});

describe('Navbar integration with mobile timeline year filter', () => {
  it('renders TimelineYearFilter with xl:hidden inside mobile filters panel', () => {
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
        actorProfiles={mockActors}
        totals={{ records: 1552, cards: 640, exhibits: 155 }}
        actorScopeRecords={1552}
        selectedDateRange={null}
        onSelectDateRange={() => {}}
        yearDensity={mockYearDensity}
        monthDensity={mockMonthDensity}
        trackMonthDensity={mockTrackMonthDensity}
      />
    );

    expect(html).toContain('xl:hidden');
    expect(html).toContain('Years');
  });

  it('increments activeFilterCount when selectedDateRange is active', () => {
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
        actorProfiles={mockActors}
        totals={{ records: 680, cards: 200, exhibits: 50 }}
        actorScopeRecords={680}
        selectedDateRange={['2014-01', '2014-12']}
        onSelectDateRange={() => {}}
        yearDensity={mockYearDensity}
        monthDensity={mockMonthDensity}
        trackMonthDensity={mockTrackMonthDensity}
      />
    );

    expect(html).toContain('2014');
    // Active filter badge count: 1
    expect(html).toContain('min-w-[18px]');
  });
});

describe('TimelineScrubber responsive mobile bars', () => {
  it('renders mobile year bars (sm:hidden) and desktop month bars (hidden sm:flex)', () => {
    const html = renderToString(
      <TimelineScrubber
        selectedDateRange={null}
        setSelectedDateRange={() => {}}
        monthDensity={mockMonthDensity}
        trackMonthDensity={mockTrackMonthDensity}
        yearDensity={mockYearDensity}
        totalRecords={1552}
      />
    );

    for (let yr = 2000; yr <= 2016; yr++) {
      expect(html).toContain(`data-year-col="${yr}"`);
    }
    expect(html).toContain('sm:hidden');
    expect(html).toContain('hidden sm:flex');
  });
});
