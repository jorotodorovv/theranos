import { describe, it, expect } from 'bun:test';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { EvidenceCard } from '../components/EvidenceCard';
import { ForensicInspectorDrawer } from '../components/ForensicInspectorDrawer';
import type { TimelineCard, SelectedInspectorData } from '../types';

describe('EvidenceCard Exhibit Badge and Header', () => {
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

  it('omits exhibit badge on card header in favor of details drawer and has no download button', () => {
    const html = renderToString(
      <EvidenceCard card={sampleCard} onSelect={() => {}} />
    );

    // Exhibit badge removed from card header (trial number visible in details drawer)
    expect(html).not.toContain('Trial Exh. 7403');
    expect(html).not.toContain('DOWNLOAD');
    expect(html).not.toContain('aria-label="Download exhibit');
    expect(html).not.toContain('download="Trial Exh. 7403.pdf"');
  });

  it('renders channel type indicator (DOC) in card header', () => {
    const publicCard: TimelineCard = {
      ...sampleCard,
      track: 'public_representation',
    };
    const html = renderToString(
      <EvidenceCard card={publicCard} onSelect={() => {}} />
    );
    expect(html).toContain('DOC');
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

  it('renders official court document header with trial exhibit number and without download button', () => {
    const html = renderToString(
      <ForensicInspectorDrawer data={sampleData} onClose={() => {}} />
    );

    expect(html).not.toContain('DOWNLOAD EXHIBIT');
    expect(html).toContain('OFFICIAL COURT DOCUMENT ADMISSION');
    expect(html).toContain('U.S. v. HOLMES');
    expect(html).toContain('Trial Exh. 7403');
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

describe('Photo Exhibits and PDF Inspection', () => {
  const photoCard: TimelineCard = {
    id: 'test-photo-card-7746',
    track: 'private_reality',
    channel: 'document',
    is_session: false,
    start_time_utc: '2014-01-01T12:00:00Z',
    end_time_utc: '2014-01-01T12:00:00Z',
    display_time: 'Jan 01, 2014 • 04:00 AM',
    title: 'Edison device internal hardware',
    anchor_quote: 'Internal view of the Theranos Edison blood testing device hardware.',
    anchor_actor: 'Theranos',
    participants: ['Theranos', 'Theranos Investors'],
    message_count: 1,
    image: 'assets/exhibits/exhibit_7746_edison_internal.png',
    filename: 'Trial Exh. 7746 Photo.pdf',
    provenance: {
      exhibit: 'Trial Exh. 7746',
      page: 1,
      filename: 'Trial Exh. 7746 Photo.pdf',
      bates: 'ONEILL-000019440',
    },
    tags: ['edison', 'photo'],
    messages: [],
  };

  const photoInspectorData: SelectedInspectorData = {
    exhibit: 'Trial Exh. 7746',
    page: 1,
    title: 'Edison device internal hardware',
    text: 'Internal view of the Theranos Edison blood testing device hardware.',
    from: 'Theranos',
    to: 'Theranos Investors',
    channel: 'document',
    track: 'private_reality',
    filename: 'Trial Exh. 7746 Photo.pdf',
    image: 'assets/exhibits/exhibit_7746_edison_internal.png',
  };

  it('renders photo badge and direct PDF inspect link on EvidenceCard', () => {
    const html = renderToString(
      <EvidenceCard card={photoCard} onSelect={() => {}} />
    );

    expect(html).toContain('PHOTO');
    expect(html).toContain('Court Photo Evidence');
    expect(html).toContain('PDF');
    expect(html).toContain('Trial%20Exh.%207746.pdf#page=1');
  });

  it('renders photo inspector drawer with image and court exhibit PDF inspect links', () => {
    const html = renderToString(
      <ForensicInspectorDrawer data={photoInspectorData} onClose={() => {}} />
    );

    expect(html).toContain('PHOTO EXHIBIT INSPECTOR');
    expect(html).toContain('ADMITTED COURT PHOTOGRAPH');
    expect(html).toContain('INSPECT COURT EXHIBIT PDF');
    expect(html).toContain('OPEN RAW EXHIBIT PDF IN BLOB STORAGE');
    expect(html).toContain('Trial%20Exh.%207746.pdf#page=1');
    expect(html).toContain('assets/exhibits/exhibit_7746_edison_internal.png');
  });
});
