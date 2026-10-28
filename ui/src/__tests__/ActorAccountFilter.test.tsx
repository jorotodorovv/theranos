import { describe, it, expect } from 'bun:test';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { ActorAccountSwitcherTrigger } from '../components/ActorAccountFilter';
import type { ActorAccountSummary } from '../types';

const mockActors: ActorAccountSummary[] = [
  {
    name: 'William J. Perry',
    totalCount: 3,
    hasPhoto: true,
    importance: 5,
    tracks: { regulatory: 3 },
  },
  {
    name: 'David Boies',
    totalCount: 7,
    hasPhoto: true,
    importance: 6,
    tracks: { private_reality: 7 },
  },
];

describe('ActorAccountFilter', () => {
  it('renders trigger button with unselected state', () => {
    const html = renderToString(
      <ActorAccountSwitcherTrigger
        actors={mockActors}
        selectedActors={[]}
        onToggleActor={() => {}}
        onClearActors={() => {}}
        totalRecords={1552}
      />
    );

    expect(html).toContain('Filter People');
  });

  it('renders trigger button with selected person short name and count badge', () => {
    const html = renderToString(
      <ActorAccountSwitcherTrigger
        actors={mockActors}
        selectedActors={['William J. Perry']}
        onToggleActor={() => {}}
        onClearActors={() => {}}
        totalRecords={1552}
      />
    );

    expect(html).toContain('William J. Perry');
    expect(html).toContain('>1<');
  });

  it('renders trigger button with multiple selected count', () => {
    const html = renderToString(
      <ActorAccountSwitcherTrigger
        actors={mockActors}
        selectedActors={['William J. Perry', 'David Boies']}
        onToggleActor={() => {}}
        onClearActors={() => {}}
        totalRecords={1552}
      />
    );

    expect(html).toContain('2 People Selected');
    expect(html).toContain('>2<');
  });
});
