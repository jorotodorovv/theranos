import { describe, it, expect } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import {
  queryTimeline,
  parseTimelineQueryParams,
  toLightweightCard,
  groupTimelineEvents,
} from '../utils/timelineQueryEngine';
import { onRequestGet, onRequestOptions } from '../../../functions/api/timeline';
import type { RawEvidenceItem, TimelineCard } from '../types';

const rawDataPath = path.resolve(__dirname, '../../public/all_exhibits_timeline.json');
const rawItems: RawEvidenceItem[] = JSON.parse(fs.readFileSync(rawDataPath, 'utf-8'));

describe('Timeline Edge API & Query Engine', () => {
  it('loads raw items from JSON', () => {
    expect(rawItems.length).toBeGreaterThan(1000);
  });

  it('paginates cards with offset and limit', () => {
    const page1 = queryTimeline(rawItems, { offset: 0, limit: 15 });
    expect(page1.cards.length).toBe(15);
    expect(page1.offset).toBe(0);
    expect(page1.limit).toBe(15);
    expect(page1.nextCursor).toBe(15);
    expect(page1.hasMore).toBe(true);
    expect(page1.totalCards).toBeGreaterThan(15);
    expect(page1.totalRecords).toBe(rawItems.length);

    const page2 = queryTimeline(rawItems, { offset: 15, limit: 15 });
    expect(page2.cards.length).toBe(15);
    expect(page2.offset).toBe(15);
    expect(page2.nextCursor).toBe(30);
    expect(page2.hasMore).toBe(true);

    // Page 1 and Page 2 should have distinct cards
    expect(page1.cards[0].id).not.toBe(page2.cards[0].id);
  });

  it('handles last page and out of bound offset correctly', () => {
    const totalCards = queryTimeline(rawItems, { limit: 1 }).totalCards;
    const lastPage = queryTimeline(rawItems, { offset: totalCards - 5, limit: 10 });
    expect(lastPage.cards.length).toBe(5);
    expect(lastPage.nextCursor).toBeNull();
    expect(lastPage.hasMore).toBe(false);

    const outOfBounds = queryTimeline(rawItems, { offset: totalCards + 100, limit: 10 });
    expect(outOfBounds.cards.length).toBe(0);
    expect(outOfBounds.nextCursor).toBeNull();
    expect(outOfBounds.hasMore).toBe(false);
  });

  it('filters by year', () => {
    const res2014 = queryTimeline(rawItems, { selectedYear: 2014, limit: 100 });
    expect(res2014.cards.length).toBeGreaterThan(0);
    for (const card of res2014.cards) {
      expect(card.start_time_utc.startsWith('2014')).toBe(true);
    }
  });

  it('filters by date range', () => {
    const resRange = queryTimeline(rawItems, {
      selectedDateRange: ['2014-03', '2014-08'],
      limit: 100,
    });
    expect(resRange.cards.length).toBeGreaterThan(0);
    for (const card of resRange.cards) {
      const month = card.start_time_utc.slice(0, 7);
      expect(month >= '2014-03' && month <= '2014-08').toBe(true);
    }
  });

  it('filters by track', () => {
    const privateCards = queryTimeline(rawItems, { selectedTrack: 'private_reality', limit: 50 });
    expect(privateCards.cards.length).toBeGreaterThan(0);
    for (const card of privateCards.cards) {
      expect(card.track).toBe('private_reality');
    }

    const regCards = queryTimeline(rawItems, { selectedTrack: 'regulatory', limit: 50 });
    expect(regCards.cards.length).toBeGreaterThan(0);
    for (const card of regCards.cards) {
      expect(card.track).toBe('regulatory');
    }
  });

  it('filters by actor', () => {
    const holmesCards = queryTimeline(rawItems, {
      selectedActors: ['Elizabeth Holmes'],
      limit: 50,
    });
    expect(holmesCards.cards.length).toBeGreaterThan(0);
    for (const card of holmesCards.cards) {
      const allActors = [card.anchor_actor, ...(card.to_actors || []), ...card.participants];
      const match = allActors.some((a) => a.toLowerCase().includes('holmes'));
      expect(match).toBe(true);
    }
  });

  it('filters by search query', () => {
    const searchRes = queryTimeline(rawItems, { searchQuery: 'siemens', limit: 50 });
    expect(searchRes.cards.length).toBeGreaterThan(0);
  });

  it('produces lightweight cards omitting null and undefined values', () => {
    const sampleCard: TimelineCard = {
      id: 'test_card',
      track: 'private_reality',
      channel: 'email',
      is_session: false,
      start_time_utc: '2014-05-01T12:00:00Z',
      end_time_utc: '2014-05-01T12:00:00Z',
      display_time: 'May 01, 2014',
      title: 'Test Email',
      anchor_quote: 'Quote here',
      anchor_actor: 'Sunny Balwani',
      participants: ['Sunny Balwani', 'Elizabeth Holmes'],
      message_count: 1,
      provenance: {
        exhibit: 'Trial Exh. 1234',
        page: 1,
        filename: null,
        bates: null,
        audio_file: null,
        audio_url: null,
      },
      tags: ['test'],
      messages: [],
      audio_file: null,
      audio_url: null,
      transcript: null,
      body: null,
      topics: [],
    };

    const lightweight = toLightweightCard(sampleCard);
    expect(lightweight.id).toBe('test_card');
    expect('audio_file' in lightweight).toBe(false);
    expect('transcript' in lightweight).toBe(false);
    expect('body' in lightweight).toBe(false);
    expect('filename' in lightweight.provenance).toBe(false);
  });

  it('parses URL query parameters accurately', () => {
    const url = new URL(
      'http://localhost:3000/api/timeline?offset=30&limit=25&year=2015&track=regulatory&tag=clia&search=inspection&actor=Sunny+Balwani'
    );
    const parsed = parseTimelineQueryParams(url.searchParams);
    expect(parsed.offset).toBe(30);
    expect(parsed.limit).toBe(25);
    expect(parsed.selectedYear).toBe(2015);
    expect(parsed.selectedTrack).toBe('regulatory');
    expect(parsed.selectedTag).toBe('clia');
    expect(parsed.searchQuery).toBe('inspection');
    expect(parsed.selectedActors).toEqual(['Sunny Balwani']);
  });

  it('clamps limit between 1 and 100', () => {
    const tooSmall = parseTimelineQueryParams(new URLSearchParams('limit=0'));
    expect(tooSmall.limit).toBe(30);

    const tooBig = parseTimelineQueryParams(new URLSearchParams('limit=500'));
    expect(tooBig.limit).toBe(100);
  });

  it('executes Cloudflare Pages Function onRequestGet successfully', async () => {
    const fakeContext = {
      request: new Request('http://localhost:3000/api/timeline?limit=10&year=2014'),
      env: {},
    };

    const res = await onRequestGet(fakeContext);
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toContain('application/json');
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');

    const body = await res.json();
    expect(body.cards.length).toBe(10);
    expect(body.nextCursor).toBe(10);
    expect(body.hasMore).toBe(true);
    expect(body.yearDensity[2014]).toBeGreaterThan(0);
    expect(body.actorProfiles.length).toBeGreaterThan(0);
  });

  it('handles OPTIONS preflight in Cloudflare Pages Function', async () => {
    const res = await onRequestOptions();
    expect(res.status).toBe(204);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
  });
});
