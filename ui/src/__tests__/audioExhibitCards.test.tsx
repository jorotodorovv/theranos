import { describe, it, expect } from 'bun:test';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { Database } from 'bun:sqlite';
import path from 'node:path';
import fs from 'node:fs';
import { EvidenceCard } from '../components/EvidenceCard';
import { ForensicInspectorDrawer } from '../components/ForensicInspectorDrawer';
import { queryTimelineDb } from '../server/timelineDb';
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
    expect(html).toContain('AUDIO • 04:12');
    expect(html).toContain('when I started the company');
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
  });

  it('verifies local-d1.db contains all 26 audio exhibits with searchable and hydratable transcripts', async () => {
    const dbPath = path.resolve(__dirname, '../../db/local-d1.db');
    expect(fs.existsSync(dbPath)).toBe(true);

    const sqlite = new Database(dbPath, { readonly: true });
    const stmt = (sql: string, values: unknown[] = []): any => ({
      bind: (...v: unknown[]) => stmt(sql, v),
      all: async () => ({ results: sqlite.query(sql).all(...(values as any[])) }),
      first: async () => sqlite.query(sql).get(...(values as any[])) ?? null,
    });
    const db = { prepare: (sql: string) => stmt(sql) };

    const audioRes = await queryTimelineDb(db, { selectedExhibitTypes: ['audio'], limit: 50 });
    expect(audioRes.cards.length).toBe(26);
    expect(audioRes.totalRecords).toBe(26);

    // Verify search matches text inside cold transcripts via card_search
    const searchRes = await queryTimelineDb(db, { searchQuery: 'military interest' });
    expect(searchRes.cards.length).toBeGreaterThan(0);
    const exh1657 = searchRes.cards.find((c) => c.provenance?.exhibit === 'Trial Exh. 1657A');
    expect(exh1657).toBeDefined();

    // Verify on-demand cardId lookup hydrates the full transcript
    const hydrated = await queryTimelineDb(db, { cardId: exh1657!.id });
    expect(hydrated.card?.transcript).toContain('military interest');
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

      const hydrated = await queryTimelineDb(db, { cardId: 'doc_2013-05-01T12:00:00Z_Trial Exh. 1657A_p1' });
      expect(hydrated.card?.transcript).toContain('military interest');
    } finally {
      await client.end();
    }
  });
});
