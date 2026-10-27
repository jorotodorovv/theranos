import { describe, it, expect } from 'bun:test';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { ExhibitMetadataCard } from '../components/ExhibitMetadataCard';
import { ForensicInspectorDrawer } from '../components/ForensicInspectorDrawer';
import type { SelectedInspectorData } from '../types';

describe('ExhibitMetadataCard', () => {
  it('renders closed version initially by default (defaultOpen=false)', () => {
    const html = renderToString(
      <ExhibitMetadataCard
        exhibit="Trial Exh. 0159"
        track="private_reality"
        formatLabel="EMAIL COMMUNICATION"
        bates="THER-2608639"
        page={4}
        timestamp="Nov 06, 2008 • 05:32 AM"
        tags={['Pfizer', 'Validation']}
      />
    );

    // Should render closed container with accessibility attributes
    expect(html).toContain('data-testid="exhibit-metadata-closed"');
    expect(html).not.toContain('data-testid="exhibit-metadata-opened"');
    expect(html).toContain('aria-expanded="false"');

    // Header title, track badge, and exhibit badge
    expect(html).toContain('EXHIBIT METADATA');
    expect(html).toContain('Private Reality');
    expect(html).toContain('Trial Exh. 0159');
    expect(html).toContain('EXPAND');

    // Closed compact summary row
    expect(html).toContain('EMAIL COMMUNICATION');
    expect(html).toContain('THER-2608639');
    expect(html).toContain('Nov 06, 2008 • 05:32 AM');
    expect(html).toContain('Show metadata');

    // Full grid labels and collapse button should NOT be in closed state
    expect(html).not.toContain('COLLAPSE');
    expect(html).not.toContain('EVIDENCE FORMAT:');
    expect(html).not.toContain('BATES STAMP:');
    expect(html).not.toContain('PAGE REFERENCE:');
  });

  it('renders opened version when defaultOpen is true', () => {
    const html = renderToString(
      <ExhibitMetadataCard
        exhibit="Trial Exh. 0159"
        track="private_reality"
        formatLabel="EMAIL COMMUNICATION"
        bates="THER-2608639"
        page={4}
        timestamp="Nov 06, 2008 • 05:32 AM"
        tags={['Pfizer', 'Validation']}
        defaultOpen={true}
      />
    );

    // Should render opened container with accessibility attributes
    expect(html).toContain('data-testid="exhibit-metadata-opened"');
    expect(html).not.toContain('data-testid="exhibit-metadata-closed"');
    expect(html).toContain('aria-expanded="true"');

    // Header and collapse toggle
    expect(html).toContain('EXHIBIT METADATA');
    expect(html).toContain('COLLAPSE');

    // Full grid fields matching screenshot
    expect(html).toContain('EXHIBIT ID:');
    expect(html).toContain('Trial Exh. 0159');
    expect(html).toContain('EVIDENCE FORMAT:');
    expect(html).toContain('EMAIL COMMUNICATION');
    expect(html).toContain('BATES STAMP:');
    expect(html).toContain('THER-2608639');
    expect(html).toContain('PAGE REFERENCE:');
    expect(html).toContain('Page 4');
    expect(html).toContain('TIMESTAMP:');
    expect(html).toContain('Nov 06, 2008 • 05:32 AM');
    expect(html).toContain('EVIDENCE TAGS:');
    expect(html).toContain('Pfizer');
    expect(html).toContain('Validation');
  });

  it('renders audio exhibit metadata properly when open', () => {
    const html = renderToString(
      <ExhibitMetadataCard
        exhibit="PX-1348"
        track="regulatory"
        formatLabel="Audio Recording (.WAV)"
        audioFile="call_recording.wav"
        audioDuration="03:45"
        timestamp="Dec 12, 2013"
        defaultOpen={true}
      />
    );

    expect(html).toContain('AUDIO FILE:');
    expect(html).toContain('call_recording.wav');
    expect(html).toContain('(03:45)');
    expect(html).not.toContain('PAGE REFERENCE:');
  });

  it('renders session message count when open', () => {
    const html = renderToString(
      <ExhibitMetadataCard
        exhibit="PX-5387"
        track="private_reality"
        formatLabel="Cellebrite iMessage Extraction"
        page={1}
        isSession={true}
        messageCount={5}
        defaultOpen={true}
      />
    );

    expect(html).toContain('Page 1');
    expect(html).toContain('(5 messages in session)');
  });
});

describe('ForensicInspectorDrawer ExhibitMetadataCard and iMessage switching', () => {
  it('renders ExhibitMetadataCard closed initially in ForensicInspectorDrawer', () => {
    const mockData: SelectedInspectorData = {
      exhibit: 'Trial Exh. 0159',
      page: 4,
      title: 'Email Exchange regarding Pfizer Validation',
      text: 'Attached is the validation summary report.',
      from: 'Sunny Balwani',
      to: 'Elizabeth Holmes',
      toList: ['Elizabeth Holmes'],
      channel: 'email',
      track: 'private_reality',
      bates: 'THER-2608639',
      timestamp: 'Nov 06, 2008 • 05:32 AM',
      tags: ['Pfizer', 'Validation'],
    };

    const html = renderToString(
      <ForensicInspectorDrawer
        data={mockData}
        onClose={() => {}}
      />
    );

    // Both Exhibit Metadata Card and Involved Custodians Card should render closed initially
    expect(html).toContain('data-testid="exhibit-metadata-closed"');
    expect(html).not.toContain('data-testid="exhibit-metadata-opened"');
    expect(html).toContain('data-testid="involved-custodians-closed"');
    expect(html).not.toContain('data-testid="involved-custodians-opened"');
  });

  it('switches iMessage bubble sides when sender is Sunny Balwani', () => {
    // When the exhibit is from Sunny Balwani:
    // Sunny Balwani is outgoing (blue bubble on the right).
    // Elizabeth Holmes is incoming (gray bubble on the left).
    // Chat counterpart header is Elizabeth Holmes.
    const sunnyChatData: SelectedInspectorData = {
      exhibit: 'PX-5387',
      page: 1,
      title: 'Sunny Balwani & Elizabeth Holmes: Text Exchange',
      text: 'No on STI. Couple fertility',
      from: 'Sunny Balwani',
      to: 'Elizabeth Holmes',
      toList: ['Elizabeth Holmes'],
      channel: 'imessage',
      messages: [
        {
          from: 'Elizabeth Holmes',
          to: ['Sunny Balwani'],
          text: 'Do we have any fs sti right now',
          timestamp_utc: '2014-11-06T17:33:00Z',
          display_time: 'Nov 06, 2014 • 05:33 PM',
          page: 1,
        },
        {
          from: 'Sunny Balwani',
          to: ['Elizabeth Holmes'],
          text: 'No on STI. Couple fertility',
          timestamp_utc: '2014-11-06T17:38:00Z',
          display_time: 'Nov 06, 2014 • 05:38 PM',
          page: 1,
        },
      ],
    };

    const html = renderToString(
      <ForensicInspectorDrawer
        data={sunnyChatData}
        onClose={() => {}}
      />
    );

    // Counterpart header should be Elizabeth Holmes (the contact Sunny is messaging)
    expect(html).toContain('Elizabeth Holmes');

    // Elizabeth message should be on the left (incoming, bubble-sunny)
    // Sunny message should be on the right (outgoing, bubble-elizabeth)
    expect(html).toContain('items-start');
    expect(html).toContain('items-end ml-auto');
    expect(html).toContain('bubble-sunny text-slate-900');
    expect(html).toContain('bubble-elizabeth text-white');

    // Should include Delivered on the last outgoing message (Sunny)
    expect(html).toContain('Delivered');
  });

  it('keeps Elizabeth as outgoing when sender is Elizabeth Holmes', () => {
    const elizabethChatData: SelectedInspectorData = {
      exhibit: 'PX-5387',
      page: 1,
      title: 'Elizabeth Holmes & Sunny Balwani: Text Exchange',
      text: 'Do we have any fs sti right now',
      from: 'Elizabeth Holmes',
      to: 'Sunny Balwani',
      toList: ['Sunny Balwani'],
      channel: 'imessage',
      messages: [
        {
          from: 'Elizabeth Holmes',
          to: ['Sunny Balwani'],
          text: 'Do we have any fs sti right now',
          timestamp_utc: '2014-11-06T17:33:00Z',
          display_time: 'Nov 06, 2014 • 05:33 PM',
          page: 1,
        },
        {
          from: 'Sunny Balwani',
          to: ['Elizabeth Holmes'],
          text: 'No on STI. Couple fertility',
          timestamp_utc: '2014-11-06T17:38:00Z',
          display_time: 'Nov 06, 2014 • 05:38 PM',
          page: 1,
        },
      ],
    };

    const html = renderToString(
      <ForensicInspectorDrawer
        data={elizabethChatData}
        onClose={() => {}}
      />
    );

    // Counterpart header should be Sunny Balwani
    expect(html).toContain('Sunny Balwani');
  });

  it('prevents horizontal scrolling in the message box with overflow-x-hidden and break-words', () => {
    const chatData: SelectedInspectorData = {
      exhibit: 'PX-5387',
      page: 1,
      title: 'Chat with very long content',
      text: 'Superlongstringwithnospacesthatcouldbreaklayout1234567890',
      from: 'Sunny Balwani',
      to: 'Elizabeth Holmes',
      channel: 'imessage',
      messages: [
        {
          from: 'Sunny Balwani',
          to: ['Elizabeth Holmes'],
          text: 'Superlongstringwithnospacesthatcouldbreaklayout1234567890',
          timestamp_utc: '2014-11-06T17:38:00Z',
          display_time: 'Nov 06, 2014 • 05:38 PM',
          page: 1,
        },
      ],
    };

    const html = renderToString(
      <ForensicInspectorDrawer
        data={chatData}
        onClose={() => {}}
      />
    );

    // Message stream must have overflow-x-hidden to prevent side scrolling
    expect(html).toContain('overflow-x-hidden');
    expect(html).toContain('overscroll-x-contain');
    expect(html).toContain('break-words');
    expect(html).toContain('[overflow-wrap:anywhere]');
  });
});
