import { describe, it, expect } from 'bun:test';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { buildFilterSearch, readFiltersFromUrl, EMPTY_URL_FILTERS } from '../utils/filterUrl';
import { EvidenceCard } from '../components/EvidenceCard';
import { TopicFilter } from '../components/TopicFilter';
import type { TimelineCard } from '../types';

describe('shareable filter URLs', () => {
  it('round-trips every filter through the query string', () => {
    const filters = {
      search: 'quality control',
      track: 'regulatory' as const,
      exhibitTypes: ['spreadsheet', 'document'],
      tags: ['validation', 'qc-failure'],
      actors: ['Elizabeth Holmes', 'Sunny Balwani'],
      dateRange: ['2013-01', '2014-06'] as [string, string],
    };
    const search = buildFilterSearch(filters);
    const back = readFiltersFromUrl(search);
    expect(back.search).toBe('quality control');
    expect(back.track).toBe('regulatory');
    expect(back.exhibitTypes.sort()).toEqual(['document', 'spreadsheet']);
    expect(back.tags.sort()).toEqual(['qc-failure', 'validation']);
    expect(back.actors).toEqual(['Elizabeth Holmes', 'Sunny Balwani']);
    expect(back.dateRange).toEqual(['2013-01', '2014-06']);
  });

  it('keeps unrelated params like the card deep link and drops empty filters', () => {
    expect(buildFilterSearch(EMPTY_URL_FILTERS, '?card=abc&q=old&tag=x')).toBe('?card=abc');
    expect(buildFilterSearch({ ...EMPTY_URL_FILTERS, tags: ['fda'] }, '?card=abc')).toBe('?card=abc&tag=fda');
    expect(buildFilterSearch(EMPTY_URL_FILTERS)).toBe('');
  });

  it('ignores invalid or hostile values', () => {
    const f = readFiltersFromUrl('?track=bogus&type=email&type=nope&from=2014-13&to=2015-01&tag=%20QC%20&tag=qc');
    expect(f.track).toBe('all');
    expect(f.exhibitTypes).toEqual(['email']);
    expect(f.dateRange).toBeNull();
    expect(f.tags).toEqual(['qc']);
    expect(readFiltersFromUrl('?from=2015-06&to=2014-01').dateRange).toEqual(['2014-01', '2015-06']);
    expect(readFiltersFromUrl('?q=' + 'a'.repeat(500)).search.length).toBe(200);
  });
});

describe('topic tags in the UI', () => {
  const card: TimelineCard = {
    id: 'c1',
    track: 'regulatory',
    channel: 'document',
    is_session: false,
    start_time_utc: '2014-01-01T00:00:00Z',
    end_time_utc: '2014-01-01T00:00:00Z',
    display_time: 'Jan 01, 2014',
    title: 'QC report',
    anchor_quote: 'QC failed',
    anchor_actor: 'Lab',
    participants: ['Lab'],
    message_count: 1,
    provenance: { exhibit: 'Trial Exh. 1', page: 1, filename: 'x.pdf' },
    tags: ['document', 'siemens', 'cms', 'fda', 'qc-failure'],
    messages: [],
  };

  it('renders card tags as filter buttons, putting selected topics first', () => {
    const html = renderToString(
      <EvidenceCard card={card} onSelect={() => {}} onToggleTag={() => {}} selectedTags={['qc-failure']} />
    );
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('QC Failure');
    // Redundant channel tags stay hidden; only 3 pills show and the selected one made the cut
    expect(html).not.toContain('>document<');
    expect(html.indexOf('QC Failure')).toBeLessThan(html.indexOf('Siemens'));
  });

  it('keeps tags as plain labels when no tag handler is wired', () => {
    const html = renderToString(<EvidenceCard card={card} onSelect={() => {}} />);
    expect(html).not.toContain('aria-pressed');
  });

  it('labels the Topics pill with the selection', () => {
    const none = renderToString(
      <TopicFilter selectedTags={[]} onToggleTag={() => {}} onClearTags={() => {}} catalog={[]} counts={{}} />
    );
    expect(none).toContain('Topics');
    const one = renderToString(
      <TopicFilter selectedTags={['qc-failure']} onToggleTag={() => {}} onClearTags={() => {}} catalog={[]} counts={{}} />
    );
    expect(one).toContain('QC Failure');
    const two = renderToString(
      <TopicFilter selectedTags={['qc-failure', 'fda']} onToggleTag={() => {}} onClearTags={() => {}} catalog={[]} counts={{}} />
    );
    expect(two).toContain('2 Topics');
  });
});
