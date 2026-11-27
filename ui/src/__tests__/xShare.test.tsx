import { describe, it, expect, beforeEach, afterEach } from 'bun:test';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { EvidenceCard } from '../components/EvidenceCard';
import { ForensicInspectorDrawer } from '../components/ForensicInspectorDrawer';
import { Navbar } from '../components/Navbar';
import App from '../App';
import type { TimelineCard, SelectedInspectorData } from '../types';
import {
  extractCardShareInfo,
  formatActorsLine,
  extractCleanDate,
  formatCardForXPost,
  getCardShareUrl,
  getCardIdFromUrl,
  updateUrlCardParam,
  buildXIntentUrl,
  copyCardShareText,
  X_TEXT_MAX_SAFE_LENGTH,
  X_POST_MAX_LENGTH,
} from '../utils/xShare';

describe('X Post Text and Intent Formatting', () => {
  const sampleCard: TimelineCard = {
    id: 'px-1348-sample',
    track: 'private_reality',
    channel: 'imessage',
    is_session: true,
    start_time_utc: '2014-11-24T18:14:00Z',
    end_time_utc: '2014-11-24T18:14:00Z',
    display_time: 'Nov 24, 2014 • 10:14 AM',
    title: 'Text message exchange between Elizabeth Holmes and Sunny Balwani',
    anchor_quote: 'You are the best thing that ever happened to this company.',
    anchor_actor: 'Elizabeth Holmes',
    to_actors: ['Sunny Balwani'],
    participants: ['Elizabeth Holmes', 'Sunny Balwani'],
    message_count: 8,
    provenance: {
      exhibit: 'Trial Exh. 1348',
      page: 12,
      filename: 'Trial Exh. 1348.pdf',
    },
    tags: ['imessage', 'personal'],
    messages: [],
  };

  it('generates deep link query string with ?card=<id>', () => {
    const url = getCardShareUrl('px-1348-sample', 'https://theranos.preview.dev/timeline');
    expect(url).toBe('https://theranos.preview.dev/timeline?card=px-1348-sample');
  });

  it('parses card identifier from ?card=, ?cardId=, or ?record=', () => {
    expect(getCardIdFromUrl('?card=px-1001')).toBe('px-1001');
    expect(getCardIdFromUrl('?cardId=px-1002')).toBe('px-1002');
    expect(getCardIdFromUrl('?record=px-1003')).toBe('px-1003');
    expect(getCardIdFromUrl(new URLSearchParams('filter=all&card=card-xyz'))).toBe('card-xyz');
    expect(getCardIdFromUrl('?track=regulatory')).toBeNull();
  });

  it('formats bidirectional chat participants with ↔ symbol', () => {
    const actorLine = formatActorsLine('Elizabeth Holmes', ['Sunny Balwani'], 'imessage');
    expect(actorLine).toBe('Elizabeth Holmes ↔ Sunny Balwani');
  });

  it('formats email or document participants with → symbol and counts overflow', () => {
    const single = formatActorsLine('Elizabeth Holmes', ['David Boies'], 'email');
    expect(single).toBe('Elizabeth Holmes → David Boies');

    const multiple = formatActorsLine('Elizabeth Holmes', ['David Boies', 'Sunny Balwani', 'Henry Kissinger'], 'email');
    expect(multiple).toBe('Elizabeth Holmes → David Boies (+2)');
  });

  it('formats clean date from display time', () => {
    expect(extractCleanDate('Nov 24, 2014 • 10:14 AM')).toBe('Nov 24, 2014');
    expect(extractCleanDate('Aug 2015')).toBe('Aug 2015');
    expect(extractCleanDate('Sep 15, 2013, 08:00 AM')).toBe('Sep 15, 2013');
  });

  it('formats complete X post with quote, actors, exhibit, track, and #Theranos', () => {
    const shareUrl = 'https://theranos.preview.dev/?card=px-1348-sample';
    const result = formatCardForXPost(sampleCard, shareUrl);

    expect(result.text).toContain('"You are the best thing that ever happened to this company."');
    expect(result.text).toContain('— Elizabeth Holmes ↔ Sunny Balwani');
    expect(result.text).toContain('Trial Exh. 1348 • Nov 24, 2014 [Private Reality]');
    expect(result.text).toContain('#Theranos');
    expect(result.url).toBe(shareUrl);
    expect(result.intentUrl).toContain('https://x.com/intent/post?');
    expect(result.intentUrl).toContain(encodeURIComponent(shareUrl));
  });

  it('falls back to title when anchor_quote is not available', () => {
    const docCard: TimelineCard = {
      ...sampleCard,
      anchor_quote: null,
      channel: 'document',
      track: 'public_representation',
      title: 'AACC Annual Scientific Meeting Presentation Slides',
    };

    const result = formatCardForXPost(docCard, 'https://theranos.preview.dev/?card=doc-1');
    expect(result.text).toContain('AACC Annual Scientific Meeting Presentation Slides');
    expect(result.text).not.toContain('""');
    expect(result.text).toContain('[Public Representation]');
  });

  it('strictly caps text length to ensure it fits X 280-char limit alongside URL', () => {
    const longQuoteCard: TimelineCard = {
      ...sampleCard,
      anchor_quote:
        'The chemistry is completely broken and we cannot run patient samples reliably. Every day we are giving results to doctors that may not be accurate. If we do not halt testing immediately, people are going to get hurt and the regulatory authorities will shut us down completely without mercy.',
    };

    const shareUrl = 'https://theranos.preview.dev/?card=long-quote';
    const result = formatCardForXPost(longQuoteCard, shareUrl);

    // Text must stay <= X_TEXT_MAX_SAFE_LENGTH (250 chars)
    expect(result.text.length).toBeLessThanOrEqual(X_TEXT_MAX_SAFE_LENGTH);
    // Combined with standard 23-char t.co URL + 1 space separator, must fit in 280
    const totalTweetLength = result.text.length + 1 + 23;
    expect(totalTweetLength).toBeLessThanOrEqual(X_POST_MAX_LENGTH);
    // Truncated quote should end with ellipsis
    expect(result.text).toContain('…');
  });

  it('builds valid Web Intent URL', () => {
    const intentUrl = buildXIntentUrl('Test post text', 'https://example.com/?card=123');
    const parsed = new URL(intentUrl);
    expect(parsed.origin).toBe('https://x.com');
    expect(parsed.pathname).toBe('/intent/post');
    expect(parsed.searchParams.get('text')).toBe('Test post text');
    expect(parsed.searchParams.get('url')).toBe('https://example.com/?card=123');
  });

  it('copies exact post text with deep link to clipboard via copyCardShareText', async () => {
    let writtenText = '';
    (globalThis as any).navigator = {
      clipboard: {
        writeText: async (t: string) => {
          writtenText = t;
        },
      },
    };

    const shareUrl = 'https://theranos.preview.dev/?card=px-1348-sample';
    const ok = await copyCardShareText(sampleCard, shareUrl);
    expect(ok).toBe(true);
    expect(writtenText).toContain('"You are the best thing that ever happened to this company."');
    expect(writtenText).toContain('— Elizabeth Holmes ↔ Sunny Balwani');
    expect(writtenText).toContain('Trial Exh. 1348 • Nov 24, 2014 [Private Reality]');
    expect(writtenText).toContain('#Theranos');
    expect(writtenText).toContain(shareUrl);

    delete (globalThis as any).navigator;
  });
});

describe('URL query string synchronization utility', () => {
  beforeEach(() => {
    (globalThis as any).window = {
      location: {
        href: 'https://theranos.preview.dev/timeline?search=walgreens',
        origin: 'https://theranos.preview.dev',
        pathname: '/timeline',
        search: '?search=walgreens',
        hash: '',
      },
      history: {
        pushState: (_state: any, _title: string, url: string) => {
          const full = new URL(url, 'https://theranos.preview.dev');
          (globalThis as any).window.location.href = full.href;
          (globalThis as any).window.location.search = full.search;
          (globalThis as any).window.location.pathname = full.pathname;
          (globalThis as any).window.location.hash = full.hash;
        },
        replaceState: (_state: any, _title: string, url: string) => {
          const full = new URL(url, 'https://theranos.preview.dev');
          (globalThis as any).window.location.href = full.href;
          (globalThis as any).window.location.search = full.search;
          (globalThis as any).window.location.pathname = full.pathname;
          (globalThis as any).window.location.hash = full.hash;
        },
      },
    };
  });

  afterEach(() => {
    delete (globalThis as any).window;
  });

  it('adds ?card= parameter while preserving existing parameters like search', () => {
    const updated = updateUrlCardParam('px-4040', true);
    expect(updated).toBe('/timeline?search=walgreens&card=px-4040');
    expect(window.location.search).toBe('?search=walgreens&card=px-4040');
    expect(getCardIdFromUrl()).toBe('px-4040');
  });

  it('removes card parameter when null is passed', () => {
    updateUrlCardParam('px-4040', true);
    expect(getCardIdFromUrl()).toBe('px-4040');

    const cleared = updateUrlCardParam(null, true);
    expect(cleared).toBe('/timeline?search=walgreens');
    expect(window.location.search).toBe('?search=walgreens');
    expect(getCardIdFromUrl()).toBeNull();
  });
});

describe('EvidenceCard X Sharing UI', () => {
  const sampleCard: TimelineCard = {
    id: 'px-1348',
    track: 'private_reality',
    channel: 'imessage',
    is_session: true,
    start_time_utc: '2014-11-24T18:14:00Z',
    end_time_utc: '2014-11-24T18:14:00Z',
    display_time: 'Nov 24, 2014 • 10:14 AM',
    title: 'Text message exchange between Elizabeth Holmes and Sunny Balwani',
    anchor_quote: 'You are the best thing that ever happened to this company.',
    anchor_actor: 'Elizabeth Holmes',
    to_actors: ['Sunny Balwani'],
    participants: ['Elizabeth Holmes', 'Sunny Balwani'],
    message_count: 8,
    provenance: {
      exhibit: 'Trial Exh. 1348',
      page: 12,
      filename: 'Trial Exh. 1348.pdf',
    },
    tags: ['imessage'],
    messages: [],
  };

  it('omits X POST and COPY buttons from main card header', () => {
    const html = renderToString(
      <EvidenceCard card={sampleCard} onSelect={() => {}} />
    );

    expect(html).not.toContain('POST');
    expect(html).not.toContain('aria-label="Share on X"');
    expect(html).not.toContain('title="Share on X"');
    expect(html).not.toContain('https://x.com/intent/post?');
    expect(html).not.toContain('aria-label="Copy post text to clipboard"');
    expect(html).not.toContain('title="Copy post text to clipboard"');
  });
});

describe('ForensicInspectorDrawer X Sharing UI', () => {
  const sampleData: SelectedInspectorData = {
    id: 'px-1348',
    exhibit: 'Trial Exh. 1348',
    page: 12,
    title: 'Text message exchange between Elizabeth Holmes and Sunny Balwani',
    text: 'You are the best thing that ever happened to this company.',
    from: 'Elizabeth Holmes',
    to: 'Sunny Balwani',
    channel: 'imessage',
    track: 'private_reality',
    filename: 'Trial Exh. 1348.pdf',
  };

  it('renders prominent SHARE ON X and COPY buttons in the top action bar', () => {
    const html = renderToString(
      <ForensicInspectorDrawer data={sampleData} onClose={() => {}} />
    );

    expect(html).toContain('SHARE ON X');
    expect(html).toContain('aria-label="Share exhibit Trial Exh. 1348 on X"');
    expect(html).toContain('https://x.com/intent/post?');
    expect(html).toContain(encodeURIComponent('card=px-1348'));

    // Copy action in drawer as subtle icon button
    expect(html).toContain('aria-label="Copy post text to clipboard"');
    expect(html).toContain('title="Copy post text to clipboard"');
  });
});

describe('Creator X Profile Attribution', () => {
  it('keeps Navbar free of X profile buttons', () => {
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
        actorProfiles={[]}
        totals={{ records: 4227, cards: 16, exhibits: 16 }}
        actorScopeRecords={4227}
      />
    );

    expect(html).not.toContain('https://x.com/georgizhtodorov');
  });

  it('renders subtle bottom-left floating X profile link when App mounts', () => {
    const html = renderToString(<App />);
    const matches = html.match(/https:\/\/x\.com\/georgizhtodorov/g) ?? [];
    expect(matches.length).toBe(1);
    expect(html).toContain('bottom-4 left-4');
    expect(html).toContain('aria-label="Follow @georgizhtodorov on X"');
  });
});
