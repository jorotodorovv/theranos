import { describe, it, expect } from 'bun:test';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { EvidenceCard } from '../components/EvidenceCard';
import { ForensicInspectorDrawer } from '../components/ForensicInspectorDrawer';
import type { TimelineCard, SelectedInspectorData } from '../types';

describe('EvidenceCard Exhibit Download Button', () => {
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

  it('renders obvious download button in the header row in place of static badge', () => {
    const html = renderToString(
      <EvidenceCard card={sampleCard} onSelect={() => {}} />
    );

    // Should render obvious download button with DOWNLOAD text and exhibit name
    expect(html).toContain('DOWNLOAD');
    expect(html).toContain('Trial Exh. 7403');
    expect(html).toContain('aria-label="Download exhibit Trial Exh. 7403"');
    expect(html).toContain('title="Download exhibit Trial Exh. 7403"');
    expect(html).toContain('download="Trial Exh. 7403.pdf"');
    expect(html).toContain('/api/blob/Trial%20Exh.%207403.pdf');
  });

  it('uses track-colored styling on download badge', () => {
    const publicCard: TimelineCard = {
      ...sampleCard,
      track: 'public_representation',
    };
    const html = renderToString(
      <EvidenceCard card={publicCard} onSelect={() => {}} />
    );
    expect(html).toContain('bg-teal-50/90');
    expect(html).toContain('text-teal-800');
  });

  it('resolves raw audio for audio exhibits on the card download button', () => {
    const audioCard: TimelineCard = {
      ...sampleCard,
      track: 'regulatory',
      channel: 'audio',
      audio_file: 'audio/investor_call.wav',
      provenance: {
        exhibit: 'Trial Exh. 1348',
        page: 1,
        audio_file: 'audio/investor_call.wav',
      },
    };
    const html = renderToString(
      <EvidenceCard card={audioCard} onSelect={() => {}} />
    );
    expect(html).toContain('download="audio/investor_call.wav"');
    expect(html).toContain('/api/blob/audio/investor_call.wav');
  });

  it('resolves attachment file for attachment exhibits on the card download button', () => {
    const attachCard: TimelineCard = {
      ...sampleCard,
      attachment: {
        filename: 'Trial Exh. 0143 Attachment.xls',
        url: 'attachments/Trial Exh. 0143 Attachment.xls',
        type: 'xls',
      },
    };
    const html = renderToString(
      <EvidenceCard card={attachCard} onSelect={() => {}} />
    );
    expect(html).toContain('download="Trial Exh. 0143 Attachment.xls"');
    expect(html).toContain('attachments/Trial%20Exh.%200143%20Attachment.xls');
  });
});

describe('ForensicInspectorDrawer Top-Left Download Button', () => {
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

  it('renders prominent top-left download action bar at the top of the details view', () => {
    const html = renderToString(
      <ForensicInspectorDrawer data={sampleData} onClose={() => {}} />
    );

    // Top action bar at the top left of the details
    expect(html).toContain('DOWNLOAD EXHIBIT (Trial Exh. 7403)');
    expect(html).toContain('download="Trial Exh. 7403.pdf"');
    expect(html).toContain('aria-label="Download exhibit Trial Exh. 7403"');
    expect(html).toContain('/api/blob/Trial%20Exh.%207403.pdf#page=61');
  });

  it('renders download button at the top left of the court document details card', () => {
    const html = renderToString(
      <ForensicInspectorDrawer data={sampleData} onClose={() => {}} />
    );

    // Standalone Court Document view header at top left
    expect(html).toContain('aria-label="Download official court exhibit Trial Exh. 7403"');
    expect(html).toContain('DOWNLOAD EXHIBIT (Trial Exh. 7403)');
    expect(html).toContain('U.S. v. HOLMES');
  });

  it('renders download buttons for audio exhibit in inspector', () => {
    const audioData: SelectedInspectorData = {
      ...sampleData,
      exhibit: 'Trial Exh. 1348',
      channel: 'audio',
      audio_file: 'audio/investor_call.wav',
    };
    const html = renderToString(
      <ForensicInspectorDrawer data={audioData} onClose={() => {}} />
    );

    expect(html).toContain('DOWNLOAD RAW AUDIO (Trial Exh. 1348)');
    expect(html).toContain('DOWNLOAD AUDIO (Trial Exh. 1348)');
    expect(html).toContain('download="audio/investor_call.wav"');
  });

  it('renders download buttons for attachment spreadsheet exhibit in inspector', () => {
    const spreadsheetData: SelectedInspectorData = {
      ...sampleData,
      exhibit: 'Trial Exh. 0143',
      channel: 'document',
      attachment: {
        filename: 'Trial Exh. 0143 Attachment.xls',
        url: 'attachments/Trial Exh. 0143 Attachment.xls',
        type: 'xls',
      },
    };
    const html = renderToString(
      <ForensicInspectorDrawer data={spreadsheetData} onClose={() => {}} />
    );

    expect(html).toContain('DOWNLOAD ATTACHMENT (Trial Exh. 0143 Attachment.xls)');
    expect(html).toContain('DOWNLOAD SPREADSHEET (Trial Exh. 0143 Attachment.xls)');
    expect(html).toContain('download="Trial Exh. 0143 Attachment.xls"');
  });
});
