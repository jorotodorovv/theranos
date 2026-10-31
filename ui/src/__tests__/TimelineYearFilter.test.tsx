import { describe, it, expect } from 'bun:test';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { TimelineYearFilter } from '../components/TimelineYearFilter';
import { TimelineScrubber, monthKeyToIndex, indexToMonthKey } from '../components/TimelineScrubber';
import { Navbar } from '../components/Navbar';
import { BROWSE_ALL_STORAGE_KEY, getInitialBrowseAll, setStoredBrowseAll } from '../App';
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

  it('renders trigger button with 2000–2005 filter when pre-2006 is selected', () => {
    const html = renderToString(
      <TimelineYearFilter
        selectedDateRange={['2000-01', '2005-12']}
        onSelectDateRange={() => {}}
        yearDensity={mockYearDensity}
        monthDensity={mockMonthDensity}
        trackMonthDensity={mockTrackMonthDensity}
      />
    );

    expect(html).toContain('2000–2005');
    expect(html).toContain('Clear year filter');
    expect(html).toContain('bg-slate-900');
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

  it('renders 12 bars (<2006 plus 2006..2016) when popover is open', () => {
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

    expect(html).toContain('data-year="pre2006"');
    expect(html).toContain("&#x27;00-&#x27;05");
    for (let yr = 2006; yr <= 2016; yr++) {
      expect(html).toContain(`data-year="${yr}"`);
      expect(html).toContain(`’${String(yr).slice(2)}`);
    }
    expect(html).toContain('bg-rose-500'); // Private reality
    expect(html).toContain('bg-teal-500'); // Public representation
    expect(html).toContain('bg-violet-500'); // Regulatory
  });

  it('highlights <2006 bar and dims others when <2006 is active', () => {
    const html = renderToString(
      <TimelineYearFilter
        defaultOpen={true}
        selectedDateRange={['2000-01', '2005-12']}
        onSelectDateRange={() => {}}
        yearDensity={mockYearDensity}
        monthDensity={mockMonthDensity}
        trackMonthDensity={mockTrackMonthDensity}
      />
    );

    expect(html).toContain('Early Historical &amp; Pre-Trial Records (2000–2005)');
    expect(html).toContain('opacity-30');
    expect(html).toContain('ring-2 ring-slate-900');
  });

  it('highlights selected 2014 year bar and dims others when 2014 is active', () => {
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

  it('increments activeFilterCount when 2000–2005 selectedDateRange is active', () => {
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
        selectedDateRange={['2000-01', '2005-12']}
        onSelectDateRange={() => {}}
        yearDensity={mockYearDensity}
        monthDensity={mockMonthDensity}
        trackMonthDensity={mockTrackMonthDensity}
      />
    );

    expect(html).toContain('2000–2005');
    expect(html).toContain('min-w-[18px]');
  });

  it('renders filters panel in normal flow without max-xl:absolute to avoid hiding the era badge', () => {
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

    expect(html).toContain('max-xl:w-full');
    expect(html).toContain('max-xl:basis-full');
    expect(html).not.toContain('max-xl:absolute');
  });
});

describe('TimelineScrubber with 2000-2005 filter', () => {
  it('renders 2000-2005 bars and button alongside 2006..2016 columns with 6 sub-bars on desktop', () => {
    // mockMonthDensity has 15 records in pre-2006 (e.g. 2004-03: 10, 2005-06: 5)
    // while mockYearDensity has 0 for 2000..2005
    const monthDensityWithPre = {
      ...mockMonthDensity,
      '2004-03': 10,
      '2005-06': 5,
    };
    const zeroYearDensity = {
      ...mockYearDensity,
      2000: 0, 2001: 0, 2002: 0, 2003: 0, 2004: 0, 2005: 0,
    };

    const html = renderToString(
      <TimelineScrubber
        selectedDateRange={null}
        setSelectedDateRange={() => {}}
        monthDensity={monthDensityWithPre}
        trackMonthDensity={mockTrackMonthDensity}
        yearDensity={zeroYearDensity}
        totalRecords={1552}
      />
    );

    expect(html).toContain('data-col="pre2006"');
    expect(html).toContain('2000-2005');
    // Button title and column title show accurate 15 records (not 0)
    expect(html).toContain('2000-2005: 720 records');
    // Desktop renders 6 sub-bars for years 2000 to 2005
    for (let yr = 2000; yr <= 2005; yr++) {
      expect(html).toContain(`data-pre-year="${yr}"`);
    }
    for (let yr = 2006; yr <= 2016; yr++) {
      expect(html).toContain(`data-year-col="${yr}"`);
    }
    expect(html).toContain('sm:hidden');
    expect(html).toContain('hidden sm:flex');
  });

  it('highlights 2000-2005 button and bar when 2000-2005 is selected', () => {
    const html = renderToString(
      <TimelineScrubber
        selectedDateRange={['2000-01', '2005-12']}
        setSelectedDateRange={() => {}}
        monthDensity={mockMonthDensity}
        trackMonthDensity={mockTrackMonthDensity}
        yearDensity={mockYearDensity}
        totalRecords={1552}
      />
    );

    expect(html).toContain('2000–2005');
    expect(html).toContain('ring-slate-800');
  });
});

describe('TimelineScrubber month and year coordinates mapping', () => {
  it('correctly maps month keys to indexes and vice-versa without year shifts', () => {
    // 2006-01 is index 0
    expect(monthKeyToIndex('2006-01')).toBe(0);
    expect(indexToMonthKey(0)).toBe('2006-01');

    // 2012-05 (middle of 2012) is index (2012-2006)*12 + 4 = 76
    expect(monthKeyToIndex('2012-05')).toBe(76);
    expect(indexToMonthKey(76)).toBe('2012-05');

    // 2013-05 is index (2013-2006)*12 + 4 = 88
    expect(monthKeyToIndex('2013-05')).toBe(88);
    expect(indexToMonthKey(88)).toBe('2013-05');
  });

  it('renders only valid year numbers on data-year-col and excludes pre2006 column', () => {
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

    // pre2006 column has data-col="pre2006", NOT data-year-col="pre2006"
    expect(html).toContain('data-col="pre2006"');
    expect(html).not.toContain('data-year-col="pre2006"');

    // Exactly the 11 years 2006..2016 have data-year-col
    const matches = Array.from(html.matchAll(/data-year-col="([^"]+)"/g)).map((m) => m[1]);
    expect(matches).toEqual([
      '2006', '2007', '2008', '2009', '2010', '2011', '2012', '2013', '2014', '2015', '2016'
    ]);
  });

  it('renders statically at the top of the timeline without fixed dock classes or collapsed mini sparkline', () => {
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

    // No fixed dock positioning or collapse prompt
    expect(html).not.toContain('fixed left-0');
    expect(html).not.toContain('mini-pre2006');
    expect(html).not.toContain('Hover to filter');
    expect(html).not.toContain('Move mouse out to collapse');

    // Renders clean expanded card with event density and track controls
    expect(html).toContain('CHRONOLOGICAL EVENT DENSITY');
    expect(html).toContain('Tracks:');
    expect(html).toContain('relative mb-5');
  });
});

describe('Browse all persistence in localStorage', () => {
  it('reads and persists browseAll state via localStorage', () => {
    const originalLocalStorage = globalThis.localStorage;
    const store: Record<string, string> = {};
    globalThis.localStorage = {
      getItem: (key: string) => store[key] ?? null,
      setItem: (key: string, val: string) => { store[key] = val; },
      removeItem: (key: string) => { delete store[key]; },
      clear: () => {},
      length: 0,
      key: () => null,
    };

    try {
      expect(getInitialBrowseAll()).toBe(false);

      setStoredBrowseAll(true);
      expect(store[BROWSE_ALL_STORAGE_KEY]).toBe('true');
      expect(getInitialBrowseAll()).toBe(true);

      setStoredBrowseAll(false);
      expect(store[BROWSE_ALL_STORAGE_KEY]).toBeUndefined();
      expect(getInitialBrowseAll()).toBe(false);
    } finally {
      globalThis.localStorage = originalLocalStorage;
    }
  });
});
