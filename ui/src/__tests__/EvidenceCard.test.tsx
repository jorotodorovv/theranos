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

  it('renders photo badge and zoom button without duplicate inline PDF link on EvidenceCard', () => {
    const html = renderToString(
      <EvidenceCard card={photoCard} onSelect={() => {}} />
    );

    expect(html).toContain('PHOTO');
    expect(html).toContain('Court Photo Evidence');
    expect(html).toContain('title="Zoom in photo"');
    expect(html).toContain('aria-label="Zoom in photo"');
    // Card thumbnail does not have duplicate inline PDF link
    expect(html).not.toContain('title="Inspect Court Exhibit PDF"');
  });

  it('renders photo inspector drawer with zoom button and only the default bottom PDF open button', () => {
    const html = renderToString(
      <ForensicInspectorDrawer data={photoInspectorData} onClose={() => {}} />
    );

    expect(html).toContain('PHOTO EXHIBIT INSPECTOR');
    expect(html).toContain('ADMITTED COURT PHOTOGRAPH');
    expect(html).toContain('title="Zoom in photo"');
    // Only default button at the very bottom
    expect(html).toContain('OPEN RAW EXHIBIT PDF IN BLOB STORAGE');
    expect(html).toContain('Trial%20Exh.%207746.pdf#page=1');
    expect(html).toContain('assets/exhibits/exhibit_7746_edison_internal.png');
    // Removed duplicate middle PDF button
    expect(html).not.toContain('<span>INSPECT COURT EXHIBIT PDF</span>');
  });
});

describe('Spreadsheet Exhibits and PDF Inspection', () => {
  const spreadsheetCard: TimelineCard = {
    id: 'test-spreadsheet-card-4176',
    track: 'private_reality',
    channel: 'document',
    is_session: false,
    start_time_utc: '2013-12-31T12:00:00Z',
    end_time_utc: '2013-12-31T12:00:00Z',
    display_time: 'Dec 31, 2013 • 12:00 PM',
    title: '2013 Consolidated Financial Statements',
    anchor_quote: 'Consolidated trial balance ledger and financial schedule.',
    anchor_actor: 'Danise Yam',
    participants: ['Danise Yam', 'Elizabeth Holmes'],
    message_count: 1,
    filename: '4176 Spreadsheet TB 123113.xlsx',
    provenance: {
      exhibit: 'Trial Exh. 4176',
      page: 2,
      filename: '4176 Spreadsheet TB 123113.xlsx',
    },
    tags: ['finances', 'spreadsheet'],
    attachment: {
      filename: '4176 Spreadsheet TB 123113.xlsx',
      url: 'attachments/4176 Spreadsheet TB 123113.xlsx',
      type: 'xlsx',
      size: '122 KB',
    },
    messages: [],
  };

  const spreadsheetInspectorData: SelectedInspectorData = {
    exhibit: 'Trial Exh. 4176',
    page: 2,
    title: '2013 Consolidated Financial Statements',
    text: 'Consolidated trial balance ledger and financial schedule.',
    from: 'Danise Yam',
    to: 'Elizabeth Holmes',
    channel: 'document',
    track: 'private_reality',
    filename: '4176 Spreadsheet TB 123113.xlsx',
    attachment: {
      filename: '4176 Spreadsheet TB 123113.xlsx',
      url: 'attachments/4176 Spreadsheet TB 123113.xlsx',
      type: 'xlsx',
      size: '122 KB',
    },
  };

  it('renders spreadsheet badge and clean attachment preview without inline download buttons on EvidenceCard', () => {
    const html = renderToString(
      <EvidenceCard card={spreadsheetCard} onSelect={() => {}} />
    );

    expect(html).toContain('XLSX');
    expect(html).toContain('4176 Spreadsheet TB 123113.xlsx');
    // No inline download / view buttons on EvidenceCard (download belongs at bottom in details drawer)
    expect(html).not.toContain('title="Download raw spreadsheet file"');
    expect(html).not.toContain('title="Inspect official courtroom PDF exhibit"');
  });

  it('renders spreadsheet inspector drawer with download and court exhibit PDF links exclusively at the bottom', () => {
    const html = renderToString(
      <ForensicInspectorDrawer data={spreadsheetInspectorData} onClose={() => {}} />
    );

    expect(html).toContain('SPREADSHEET EVIDENCE INSPECTOR');
    expect(html).toContain('ADMITTED SPREADSHEET / DATA EXHIBIT');
    // Default action buttons at the bottom footer
    expect(html).toContain('DOWNLOAD RAW ATTACHMENT');
    expect(html).toContain('4176 Spreadsheet TB 123113.xlsx');
    expect(html).toContain('INSPECT COURT EXHIBIT PDF');
    expect(html).toContain('attachments/4176%20Spreadsheet%20TB%20123113.xlsx');
    expect(html).toContain('Trial%20Exh.%204176.pdf#page=2');
    // Middle file card has no duplicate download/view buttons
    expect(html).not.toContain('title="Download raw spreadsheet file"');
    expect(html).not.toContain('View PDF');
  });

  it('omits Open PDF button when PDF is not applicable for spreadsheet exhibits without courtroom PDF', () => {
    const data0578: SelectedInspectorData = {
      exhibit: 'Trial Exh. 0578 Email Attachment',
      page: 1,
      title: 'Consolidated Financial Balance Sheet',
      text: 'Transmitted via email from Danise Yam...',
      from: 'Inc Theranos',
      to: 'Theranos Board of Directors',
      channel: 'document',
      track: 'private_reality',
      filename: 'Trial Exh. 0578  Email Attachment.xlsx',
      has_pdf: false,
      attachment: {
        filename: 'Trial Exh. 0578  Email Attachment.xlsx',
        url: 'attachments/Trial Exh. 0578  Email Attachment.xlsx',
        type: 'xlsx',
        size: '194 KB',
      },
    };

    const html = renderToString(
      <ForensicInspectorDrawer data={data0578} onClose={() => {}} />
    );

    // Download button is present at bottom
    expect(html).toContain('DOWNLOAD RAW ATTACHMENT');
    expect(html).toContain('Trial Exh. 0578  Email Attachment.xlsx');
    // PDF button is NOT shown because PDF is not applicable
    expect(html).not.toContain('INSPECT COURT EXHIBIT PDF');
    expect(html).not.toContain('OPEN RAW EXHIBIT PDF');
    expect(html).not.toContain('Attachment%20Attachment');
  });

  it('omits Open PDF button when has_pdf is explicitly false on document inspector data', () => {
    const noPdfDoc: SelectedInspectorData = {
      exhibit: 'Trial Exh. 4093',
      page: 1,
      title: 'Valuation and Financial Model',
      text: 'PFM valuation model without court PDF',
      from: 'Theranos',
      to: 'Theranos Investors',
      channel: 'document',
      track: 'private_reality',
      filename: 'Trial Exh. 4093 Spreadsheet.xlsx',
      has_pdf: false,
      attachment: {
        filename: 'Trial Exh. 4093 Spreadsheet.xlsx',
        url: 'attachments/Trial Exh. 4093 Spreadsheet.xlsx',
        type: 'xlsx',
        size: '327 KB',
      },
    };

    const html = renderToString(
      <ForensicInspectorDrawer data={noPdfDoc} onClose={() => {}} />
    );

    expect(html).toContain('DOWNLOAD RAW ATTACHMENT');
    expect(html).not.toContain('INSPECT COURT EXHIBIT PDF');
    expect(html).not.toContain('OPEN RAW EXHIBIT PDF');
  });

  it('renders highlight ring animate-pulse ring-2 ring-amber-500 when isHighlighted is true', () => {
    const sampleCard = spreadsheetCard;
    const highlightedHtml = renderToString(
      <EvidenceCard card={sampleCard} onSelect={() => {}} isHighlighted={true} />
    );
    expect(highlightedHtml).toContain('animate-pulse ring-2 ring-amber-500');

    const normalHtml = renderToString(
      <EvidenceCard card={sampleCard} onSelect={() => {}} isHighlighted={false} />
    );
    expect(normalHtml).not.toContain('animate-pulse ring-2 ring-amber-500');
  });
});
