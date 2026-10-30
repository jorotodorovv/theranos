import { describe, it, expect } from 'bun:test';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { EvidenceCard } from '../components/EvidenceCard';
import { ForensicInspectorDrawer } from '../components/ForensicInspectorDrawer';
import type { TimelineCard, SelectedInspectorData } from '../types';

describe('EvidenceCard Exhibit Badge', () => {
  const sampleCard: TimelineCard = {
    id: 'test-card-7403',
    track: 'private_reality',
    channel: 'document',
    is_session: false,
    start_time_utc: '2000-02-01T04:00:00Z',
    end_time_utc: '2000-02-01T04:00:00Z',
    display_time: 'Feb 01, 2000 • 04:00 AM',
    title: '3OHFAs method validation signoff',
    anchor_quote: 'New method / Instrument is acceptable and put in use on 2/1/2000.',
    anchor_actor: 'Patti Jones',
    participants: ['Patti Jones', 'Childrens Medical Center Dallas'],
    message_count: 1,
    provenance: {
      exhibit: 'Trial Exh. 7403',
      page: 61,
      filename: 'Trial Exh. 7403.pdf',
    },
    tags: ['validation'],
    messages: [],
  };

  it('renders clean exhibit badge in header without download button', () => {
    const html = renderToString(
      <EvidenceCard card={sampleCard} onSelect={() => {}} />
    );

    expect(html).toContain('Trial Exh. 7403');
    expect(html).not.toContain('DOWNLOAD');
    expect(html).not.toContain('aria-label="Download exhibit');
    expect(html).not.toContain('download="Trial Exh. 7403.pdf"');
  });

  it('uses track-colored styling on exhibit badge', () => {
    const publicCard: TimelineCard = {
      ...sampleCard,
      track: 'public_representation',
    };
    const html = renderToString(
      <EvidenceCard card={publicCard} onSelect={() => {}} />
    );
    expect(html).toContain('bg-teal-50/80');
    expect(html).toContain('text-teal-700');
  });
});

describe('ForensicInspectorDrawer Clean Header', () => {
  const sampleData: SelectedInspectorData = {
    exhibit: 'Trial Exh. 7403',
    page: 61,
    title: '3OHFAs method validation signoff',
    text: 'New method / Instrument is acceptable and put in use on 2/1/2000.',
    from: 'Patti Jones',
    to: 'Childrens Medical Center Dallas',
    channel: 'document',
    track: 'private_reality',
    filename: 'Trial Exh. 7403.pdf',
  };

  it('renders official court document header without download button', () => {
    const html = renderToString(
      <ForensicInspectorDrawer data={sampleData} onClose={() => {}} />
    );

    expect(html).not.toContain('DOWNLOAD EXHIBIT');
    expect(html).toContain('OFFICIAL COURT DOCUMENT ADMISSION');
    expect(html).toContain('U.S. v. HOLMES');
  });

  it('renders clean audio header without download button', () => {
    const audioData: SelectedInspectorData = {
      ...sampleData,
      exhibit: 'Trial Exh. 1348',
      channel: 'audio',
      audio_file: 'audio/investor_call.wav',
    };
    const html = renderToString(
      <ForensicInspectorDrawer data={audioData} onClose={() => {}} />
    );

    expect(html).not.toContain('DOWNLOAD AUDIO');
    expect(html).toContain('OFFICIAL AUDIO RECORDING (JURY EXHIBIT)');
  });
});
