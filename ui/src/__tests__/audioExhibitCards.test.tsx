import { describe, it, expect } from 'bun:test';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { EvidenceCard } from '../components/EvidenceCard';
import { ForensicInspectorDrawer } from '../components/ForensicInspectorDrawer';
import { queryTimelineDb, invalidateCatalogCache, type DbLike } from '../server/timelineDb';
import type { TimelineCard, SelectedInspectorData } from '../types';

describe('Audio Exhibit Cards and Transcript Rendering', () => {
  const deliberationCard: TimelineCard = {
    id: 'doc_2013-12-20T17:00:00Z_Trial Exh. 1348-1_p1',
    track: 'public_representation',
    channel: 'audio',
    is_session: false,
    start_time_utc: '2013-12-20T17:00:00Z',
    end_time_utc: '2013-12-20T17:00:00Z',
    display_time: 'Dec 20, 2013 • 09:00 AM',
    title: 'Holmes Pitch: Micro-sampling & Pharma/Military Contracts',
    anchor_quote: 'when I started the company we knew that it would take us a long time...',
    anchor_actor: 'Elizabeth Holmes',
    participants: ['Elizabeth Holmes', 'Theranos Investors'],
    message_count: 1,
    provenance: {
      exhibit: 'Trial Exh. 1348-1',
      page: 1,
      bates: 'SEC-0000060',
      audio_file: 'Trial Exh. 1348-1.wav',
    },
    tags: ['audio', 'investor_call'],
    audio_file: 'Trial Exh. 1348-1.wav',
    audio_duration: '04:12',
    messages: [],
  };

  const courtAudioCard: TimelineCard = {
    id: 'doc_2013-05-01T12:00:00Z_Trial Exh. 1657A_p1',
    track: 'public_representation',
    channel: 'audio',
    is_session: false,
    start_time_utc: '2013-05-01T12:00:00Z',
    end_time_utc: '2013-05-01T12:00:00Z',
    display_time: 'May 01, 2013 • 12:00 PM',
    title: 'Theranos Pitch: Military Deployment and Decentralized Testing',
    anchor_quote: null,
    transcript: 'Elizabeth Holmes: Part of what I am getting at is like the military interest in this...',
    anchor_actor: 'Elizabeth Holmes',
    participants: ['Elizabeth Holmes', 'Roger Parloff'],
    message_count: 1,
    provenance: {
      exhibit: 'Trial Exh. 1657A',
      page: 1,
      audio_file: '1657A.wav',
    },
    tags: ['audio'],
    audio_file: '1657A.wav',
    messages: [],
  };

  it('renders deliberation replay badge for exhibits 1348 and 1349 on EvidenceCard', () => {
    const html = renderToString(<EvidenceCard card={deliberationCard} onSelect={() => {}} />);
    expect(html).toContain('Jury Deliberation Replay');
    expect(html).toContain('SEC-0000060');
    expect(html).toContain('Trial Exh. 1348-1.wav');
    expect(html).toContain('AUDIO');
    expect(html).not.toContain('AUDIO •');
    expect(html).not.toContain('04:12');
    expect(html).toContain('when I started the company');
    // Exhibit badge removed from card header (only visible inside details)
    expect(html).not.toContain('Trial Exh. 1348-1</span>');
  });

  it('renders court audio recording badge and falls back to transcript quote on EvidenceCard', () => {
    const html = renderToString(<EvidenceCard card={courtAudioCard} onSelect={() => {}} />);
    expect(html).not.toContain('Jury Deliberation Replay');
    expect(html).toContain('Court Audio Recording');
    expect(html).toContain('Trial Exh. 1657A');
    expect(html).toContain('1657A.wav');
    // Falls back to transcript when anchor_quote is null
    expect(html).toContain('Part of what I am getting at');
  });

  it('renders loading state in ForensicInspectorDrawer when transcript is loading', () => {
    const data: SelectedInspectorData = {
      exhibit: 'Trial Exh. 1657A',
      page: 1,
      title: 'Military Deployment Recording',
      text: 'Audio excerpt',
      from: 'Elizabeth Holmes',
      to: 'Roger Parloff',
      channel: 'audio',
      track: 'public_representation',
      audio_file: '1657A.wav',
    };

    const html = renderToString(
      <ForensicInspectorDrawer
        data={data}
        onClose={() => {}}
        isLoadingDetail={true}
      />
    );

    expect(html).toContain('Loading complete court verbatim transcript...');
  });

  it('renders structured speaker turns in ForensicInspectorDrawer when transcript is loaded', () => {
    const data: SelectedInspectorData = {
      exhibit: 'Trial Exh. 1657A',
      page: 1,
      title: 'Military Deployment Recording',
      text: 'Audio excerpt',
      from: 'Elizabeth Holmes',
      to: 'Roger Parloff',
      channel: 'audio',
      track: 'public_representation',
      audio_file: '1657A.wav',
      transcript: 'Roger Parloff: Did you speak to the military?\n\nElizabeth Holmes: Yes, we deployed analyzers.',
    };

    const html = renderToString(
      <ForensicInspectorDrawer
        data={data}
        onClose={() => {}}
        isLoadingDetail={false}
      />
    );

    expect(html).toContain('VERBATIM COURT TRANSCRIPT');
    expect(html).toContain('Roger Parloff');
    expect(html).toContain('Did you speak to the military?');
    expect(html).toContain('Elizabeth Holmes');
    expect(html).toContain('Yes, we deployed analyzers.');
    // Audio exhibits have only audio playback/raw link, no transcript PDF button
    expect(html).toContain('OPEN RAW AUDIO');
    expect(html).not.toContain('OPEN TRANSCRIPT PDF');
  });

  it('queries audio exhibit cards and hydrates transcripts through DbLike interface', async () => {
    const mockCard = {
      ...courtAudioCard,
      anchor_quote: 'Part of what I am getting at is like the military interest in this...',
    };
    const mockDb: DbLike = {
      prepare: (sql: string) => {
        const stmt = {
          bind: () => stmt,
          all: async () => {
            if (sql.includes('FROM cards')) {
              return { results: [{ card_json: JSON.stringify(mockCard) }] };
            }
            if (sql.includes('COUNT(*)')) {
              return { results: [{ records: 1, cards: 1, exhibits: 1 }] };
            }
            return { results: [] };
          },
          first: async () => {
            if (sql.includes('meta')) {
              return { value: JSON.stringify({ totalMonthDensity: {}, trackMonthDensity: {} }) };
            }
            if (sql.includes('cards')) {
              return {
                card_json: JSON.stringify(mockCard),
                detail_json: JSON.stringify({ transcript: courtAudioCard.transcript }),
              };
            }
            return null;
          },
        };
        return stmt as any;
      },
    };

    const audioRes = await queryTimelineDb(mockDb, { selectedExhibitTypes: ['audio'] });
    expect(audioRes.cards.length).toBe(1);
    expect(audioRes.cards[0].channel).toBe('audio');

    const detailRes = await queryTimelineDb(mockDb, { cardId: courtAudioCard.id });
    expect(detailRes.card?.transcript).toContain('military interest');
    invalidateCatalogCache();
  });

  it('verifies PostgreSQL / Neon database contains all 26 audio exhibits when POSTGRES_URL is provided', async () => {
    const pgUrl = process.env.POSTGRES_URL || process.env.DATABASE_URL;
    if (!pgUrl) return;

    const { Client } = await import('pg');
    const { createPostgresDb } = await import('../server/timelineDb');

    const client = new Client({ connectionString: pgUrl });
    await client.connect();

    try {
      const db = createPostgresDb(client);
      const audioRes = await queryTimelineDb(db, { selectedExhibitTypes: ['audio'], limit: 50 });
      expect(audioRes.cards.length).toBe(26);
      expect(audioRes.totalRecords).toBe(26);

      for (const card of audioRes.cards) {
        expect(card.transcript).toBeDefined();
        expect(typeof card.transcript).toBe('string');
        expect(card.transcript!.length).toBeGreaterThan(0);
      }

      const hydrated = await queryTimelineDb(db, { cardId: 'doc_2013-05-01T12:00:00Z_Trial Exh. 1657A_p1' });
      expect(hydrated.card?.transcript).toContain('military interest');

      // Verify refetched initial cards contain improved verbatim speaker dialogue
      const initialCard = await queryTimelineDb(db, { cardId: 'doc_2013-12-20T17:00:00Z_Trial Exh. 1348-1_p1' });
      expect(initialCard.card?.transcript).toContain('Elizabeth Holmes:');
      expect(initialCard.card?.transcript).toContain('phlebotomy');
      expect(initialCard.card?.provenance?.filename === undefined || initialCard.card?.provenance?.filename === 'trial-exh-1348-1.pdf').toBe(true);
    } finally {
      await client.end();
    }
  }, 15000);
});
