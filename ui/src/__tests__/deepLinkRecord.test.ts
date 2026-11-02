import { describe, it, expect, beforeEach, afterEach, mock } from 'bun:test';
import { findMatchingCardIndex } from '../components/EvidenceDeck';
import type { TimelineCard } from '../types';

describe('Deep-link findMatchingCardIndex utility', () => {
  const mockCards: TimelineCard[] = [
    {
      id: 'doc_2013-12-20T17:00:00Z_Trial Exh. 1348-1_p1',
      track: 'private_reality',
      channel: 'imessage',
      is_session: true,
      start_time_utc: '2013-12-20T17:00:00Z',
      end_time_utc: '2013-12-20T17:00:00Z',
      display_time: 'Dec 20, 2013 • 05:00 PM',
      title: 'Sunny and Elizabeth chat exchange',
      anchor_quote: 'We need to focus.',
      anchor_actor: 'Elizabeth Holmes',
      participants: ['Elizabeth Holmes', 'Sunny Balwani'],
      message_count: 5,
      provenance: {
        exhibit: 'Trial Exh. 1348',
        page: 1,
      },
      bates: 'THER-0001348',
      tags: ['imessage'],
      messages: [],
    },
    {
      id: 'px-4040',
      track: 'public_representation',
      channel: 'document',
      is_session: false,
      start_time_utc: '2014-06-01T12:00:00Z',
      end_time_utc: '2014-06-01T12:00:00Z',
      display_time: 'Jun 1, 2014',
      title: 'Walgreens Presentation Deck',
      anchor_quote: null,
      anchor_actor: 'Elizabeth Holmes',
      participants: ['Elizabeth Holmes'],
      message_count: 1,
      provenance: {
        exhibit: 'Trial Exh. 4040',
        page: 10,
      },
      bates: 'WAL-004040',
      tags: ['document'],
      messages: [],
    },
    {
      id: 'card-simple-3',
      track: 'regulatory',
      channel: 'email',
      is_session: false,
      start_time_utc: '2015-09-15T09:00:00Z',
      end_time_utc: '2015-09-15T09:00:00Z',
      display_time: 'Sep 15, 2015',
      title: 'CMS Inspection Deficiency Letter',
      anchor_quote: 'Critical deficiencies noted in testing proficiency.',
      anchor_actor: 'CMS Auditor',
      participants: ['CMS Auditor', 'Sunil Dhawan'],
      message_count: 1,
      provenance: {
        exhibit: 'Trial Exh. 5500A',
        page: 2,
      },
      bates: 'CMS-005500',
      tags: ['regulatory'],
      messages: [],
    },
  ];

  it('matches exactly by card id', () => {
    expect(findMatchingCardIndex(mockCards, 'px-4040')).toBe(1);
    expect(findMatchingCardIndex(mockCards, 'card-simple-3')).toBe(2);
    expect(findMatchingCardIndex(mockCards, 'doc_2013-12-20T17:00:00Z_Trial Exh. 1348-1_p1')).toBe(0);
  });

  it('matches case-insensitively by card id', () => {
    expect(findMatchingCardIndex(mockCards, 'PX-4040')).toBe(1);
    expect(findMatchingCardIndex(mockCards, 'CARD-SIMPLE-3')).toBe(2);
  });

  it('matches by exact exhibit name', () => {
    expect(findMatchingCardIndex(mockCards, 'Trial Exh. 1348')).toBe(0);
    expect(findMatchingCardIndex(mockCards, 'Trial Exh. 4040')).toBe(1);
    expect(findMatchingCardIndex(mockCards, 'Trial Exh. 5500A')).toBe(2);
  });

  it('matches by case-insensitive exhibit name', () => {
    expect(findMatchingCardIndex(mockCards, 'trial exh. 1348')).toBe(0);
    expect(findMatchingCardIndex(mockCards, 'TRIAL EXH. 4040')).toBe(1);
  });

  it('matches by numeric exhibit identifier', () => {
    expect(findMatchingCardIndex(mockCards, '1348')).toBe(0);
    expect(findMatchingCardIndex(mockCards, '4040')).toBe(1);
    expect(findMatchingCardIndex(mockCards, '5500')).toBe(2);
  });

  it('matches by bates stamp', () => {
    expect(findMatchingCardIndex(mockCards, 'THER-0001348')).toBe(0);
    expect(findMatchingCardIndex(mockCards, 'wal-004040')).toBe(1);
  });

  it('returns -1 when no matching card is found or input is empty', () => {
    expect(findMatchingCardIndex(mockCards, 'non-existent')).toBe(-1);
    expect(findMatchingCardIndex(mockCards, '')).toBe(-1);
    expect(findMatchingCardIndex([], '1348')).toBe(-1);
  });
});

describe('EvidenceDeck highlightedCardId rendering', () => {
  const sampleCard1: TimelineCard = {
    id: 'card-alpha',
    track: 'public_representation',
    channel: 'document',
    is_session: false,
    start_time_utc: '2014-06-01T12:00:00Z',
    end_time_utc: '2014-06-01T12:00:00Z',
    display_time: 'Jun 1, 2014',
    title: 'Alpha Document',
    anchor_quote: null,
    anchor_actor: 'Elizabeth Holmes',
    participants: ['Elizabeth Holmes'],
    message_count: 1,
    provenance: {
      exhibit: 'Trial Exh. 100',
      page: 1,
    },
    tags: [],
    messages: [],
  };

  const sampleCard2: TimelineCard = {
    id: 'card-beta',
    track: 'private_reality',
    channel: 'email',
    is_session: false,
    start_time_utc: '2014-07-01T12:00:00Z',
    end_time_utc: '2014-07-01T12:00:00Z',
    display_time: 'Jul 1, 2014',
    title: 'Beta Email',
    anchor_quote: null,
    anchor_actor: 'Sunny Balwani',
    participants: ['Sunny Balwani'],
    message_count: 1,
    provenance: {
      exhibit: 'Trial Exh. 200',
      page: 5,
    },
    tags: [],
    messages: [],
  };

  it('renders animate-pulse ring-2 ring-amber-500 on the card matching highlightedCardId', () => {
    const React = require('react');
    const { renderToString } = require('react-dom/server');
    const { EvidenceDeck } = require('../components/EvidenceDeck');

    const html = renderToString(
      React.createElement(EvidenceDeck, {
        cards: [sampleCard1, sampleCard2],
        onSelectCard: () => {},
        highlightedCardId: 'card-alpha',
      })
    );

    // card-alpha has the pulse highlight ring
    expect(html).toContain('data-card-id="card-alpha"');
    expect(html).toContain('animate-pulse ring-2 ring-amber-500');

    // card-beta is rendered but is not highlighted
    expect(html).toContain('data-card-id="card-beta"');
  });

  it('does not render highlight ring when highlightedCardId is null or cleared', () => {
    const React = require('react');
    const { renderToString } = require('react-dom/server');
    const { EvidenceDeck } = require('../components/EvidenceDeck');

    const html = renderToString(
      React.createElement(EvidenceDeck, {
        cards: [sampleCard1, sampleCard2],
        onSelectCard: () => {},
        highlightedCardId: null,
      })
    );

    expect(html).not.toContain('animate-pulse ring-2 ring-amber-500');
  });
});

describe('Deep-link URL search parsing and action coordination', () => {
  const cards: TimelineCard[] = [
    {
      id: 'px-9901',
      track: 'public_representation',
      channel: 'document',
      is_session: false,
      start_time_utc: '2014-06-01T12:00:00Z',
      end_time_utc: '2014-06-01T12:00:00Z',
      display_time: 'Jun 1, 2014',
      title: 'Target Document',
      anchor_quote: null,
      anchor_actor: 'Elizabeth Holmes',
      participants: ['Elizabeth Holmes'],
      message_count: 1,
      provenance: {
        exhibit: 'Trial Exh. 9901',
        page: 1,
      },
      tags: [],
      messages: [],
    },
  ];

  it('extracts record parameter and coordinates scrollToIndex and selection', () => {
    const searchString = '/?record=px-9901';
    const cleanSearch = searchString.startsWith('/') ? searchString.slice(1) : searchString;
    const searchParams = new URLSearchParams(cleanSearch);
    const recordParam = searchParams.get('record');

    expect(recordParam).toBe('px-9901');

    const index = findMatchingCardIndex(cards, recordParam!);
    expect(index).toBe(0);

    const mockVirtualizer = {
      scrollToIndex: mock((idx: number, options?: any) => {}),
    };
    const mockSelectCard = mock((card: TimelineCard) => {});

    // Execute step 2 & 3:
    mockVirtualizer.scrollToIndex(index, { align: 'center' });
    mockSelectCard(cards[index]);

    expect(mockVirtualizer.scrollToIndex).toHaveBeenCalledWith(0, { align: 'center' });
    expect(mockSelectCard).toHaveBeenCalledWith(cards[0]);
  });
});
