import { describe, it, expect } from 'bun:test';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { InvolvedCustodiansCard } from '../components/InvolvedCustodiansCard';
import { ForensicInspectorDrawer } from '../components/ForensicInspectorDrawer';
import type { SelectedInspectorData } from '../types';

describe('InvolvedCustodiansCard', () => {
  it('renders closed version initially by default (defaultOpen=false)', () => {
    const html = renderToString(
      <InvolvedCustodiansCard
        from="Sunny Balwani"
        recipients={['Sunny Balwani', 'Elizabeth Holmes']}
      />
    );

    // Should render closed container
    expect(html).toContain('data-testid="involved-custodians-closed"');
    expect(html).not.toContain('data-testid="involved-custodians-opened"');

    // Accessibility attributes
    expect(html).toContain('aria-expanded="false"');

    // Header title and count badge (2 unique actors: Sunny Balwani and Elizabeth Holmes)
    expect(html).toContain('INVOLVED CUSTODIANS &amp; WITNESSES');
    expect(html).toContain('>2<');

    // Expand indicator
    expect(html).toContain('EXPAND');

    // Closed compact summary row
    expect(html).toContain('FROM:');
    expect(html).toContain('Sunny Balwani');
    expect(html).toContain('TO (2):');
    expect(html).toContain('Elizabeth Holmes');
    expect(html).toContain('Show cards');

    // Should NOT render full profile cards in closed state
    expect(html).not.toContain('FROM / PRIMARY:');
    expect(html).not.toContain('TO / PARTICIPANTS (2):');
    expect(html).not.toContain('COLLAPSE');
  });

  it('renders opened version when defaultOpen is true', () => {
    const html = renderToString(
      <InvolvedCustodiansCard
        from="Sunny Balwani"
        recipients={['Sunny Balwani', 'Elizabeth Holmes']}
        defaultOpen={true}
      />
    );

    // Should render opened container
    expect(html).toContain('data-testid="involved-custodians-opened"');
    expect(html).not.toContain('data-testid="involved-custodians-closed"');

    // Accessibility attributes
    expect(html).toContain('aria-expanded="true"');

    // Header title and collapse toggle
    expect(html).toContain('INVOLVED CUSTODIANS &amp; WITNESSES');
    expect(html).toContain('COLLAPSE');

    // Sender / Primary Author card with full profile details matching screenshot
    expect(html).toContain('FROM / PRIMARY:');
    expect(html).toContain('Sunny Balwani');
    expect(html).toContain('President &amp; COO');
    expect(html).toContain('Theranos');

    // Recipients cards with full profile details
    expect(html).toContain('TO / PARTICIPANTS (2):');
    expect(html).toContain('Elizabeth Holmes');
    expect(html).toContain('Founder &amp; CEO');
  });

  it('handles single sender with no recipients', () => {
    const closedHtml = renderToString(
      <InvolvedCustodiansCard from="Sunny Balwani" recipients={[]} />
    );

    expect(closedHtml).toContain('data-testid="involved-custodians-closed"');
    expect(closedHtml).toContain('>1<');
    expect(closedHtml).toContain('President &amp; COO');
    expect(closedHtml).not.toContain('TO (');

    const openedHtml = renderToString(
      <InvolvedCustodiansCard from="Sunny Balwani" recipients={[]} defaultOpen={true} />
    );

    expect(openedHtml).toContain('data-testid="involved-custodians-opened"');
    expect(openedHtml).toContain('FROM / PRIMARY:');
    expect(openedHtml).not.toContain('TO / PARTICIPANTS');
  });

  it('filters empty recipient strings and handles unknown actors gracefully', () => {
    const html = renderToString(
      <InvolvedCustodiansCard
        from="Tyler Shultz"
        recipients={['Erika Cheung', '', '   ']}
        defaultOpen={true}
      />
    );

    expect(html).toContain('Tyler Shultz');
    expect(html).toContain('TO / PARTICIPANTS (1):');
    expect(html).toContain('Erika Cheung');
  });

  it('deduplicates unique actors in avatar stack and shows overflow badge when > 3 actors', () => {
    const html = renderToString(
      <InvolvedCustodiansCard
        from="Sunny Balwani"
        recipients={[
          'Elizabeth Holmes',
          'Tyler Shultz',
          'Erika Cheung',
          'David Boies',
        ]}
      />
    );

    // 5 unique actors total: 3 shown, +2 overflow badge
    expect(html).toContain('>5<');
    expect(html).toContain('+2');
  });

  it('renders closed initially when embedded in ForensicInspectorDrawer', () => {
    const mockData: SelectedInspectorData = {
      exhibit: 'PX-1348',
      page: 1,
      title: 'Investor Update Call Dec 2013',
      text: 'Audio recording admitted into evidence.',
      from: 'Sunny Balwani',
      to: 'Sunny Balwani, Elizabeth Holmes',
      toList: ['Sunny Balwani', 'Elizabeth Holmes'],
      channel: 'audio',
      tags: ['investor', 'call'],
    };

    const html = renderToString(
      <ForensicInspectorDrawer
        data={mockData}
        onClose={() => {}}
      />
    );

    // ForensicInspectorDrawer must render the closed version initially
    expect(html).toContain('data-testid="involved-custodians-closed"');
    expect(html).not.toContain('data-testid="involved-custodians-opened"');
    expect(html).toContain('INVOLVED CUSTODIANS &amp; WITNESSES');
    expect(html).toContain('EXPAND');
  });

  it('renders chat exhibit without anchor exhibit quote box or ring highlight', () => {
    const mockChatData: SelectedInspectorData = {
      exhibit: 'PX-5387',
      page: 1,
      title: 'Sunny Balwani & Elizabeth Holmes: Text Exchange',
      text: 'i think in May we should focus on perfecting 13 monos',
      from: 'Sunny Balwani',
      to: 'Elizabeth Holmes',
      toList: ['Elizabeth Holmes'],
      channel: 'imessage',
      tags: ['chat', 'monos'],
      messages: [
        {
          from: 'Sunny Balwani',
          to: ['Elizabeth Holmes'],
          text: 'Good morning',
          timestamp_utc: '2015-05-01T08:00:00Z',
          display_time: 'May 1, 2015, 8:00 AM',
          page: 1,
          exhibit: 'PX-5387',
        },
        {
          from: 'Elizabeth Holmes',
          to: ['Sunny Balwani'],
          text: 'Good morning!',
          timestamp_utc: '2015-05-01T08:01:00Z',
          display_time: 'May 1, 2015, 8:01 AM',
          page: 1,
          exhibit: 'PX-5387',
        },
        {
          from: 'Sunny Balwani',
          to: ['Elizabeth Holmes'],
          text: 'i think in May we should focus on perfecting 13 monos',
          timestamp_utc: '2015-05-01T08:02:00Z',
          display_time: 'May 1, 2015, 8:02 AM',
          page: 1,
          exhibit: 'PX-5387',
        },
      ],
    };

    const html = renderToString(
      <ForensicInspectorDrawer
        data={mockChatData}
        onClose={() => {}}
      />
    );

    // Anchor exhibit quote box should be removed
    expect(html).not.toContain('Anchor Exhibit Quote');
    expect(html).not.toContain('ANCHOR EXHIBIT QUOTE');

    // Ring highlight on messages should be removed
    expect(html).not.toContain('ring-amber-400');
  });
});
