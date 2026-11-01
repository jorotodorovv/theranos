import { describe, it, expect, mock, beforeAll } from 'bun:test';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { ActorWikiPage } from '../components/ActorWikiPage';
import { getActorWikiData, hasSpecificActorWiki, hydrateActorWikiFromDb, resetActorWikiRuntimeCatalog } from '../utils/actorWikiData';
import { InvolvedCustodiansCard } from '../components/InvolvedCustodiansCard';
import { ForensicInspectorDrawer } from '../components/ForensicInspectorDrawer';
import type { SelectedInspectorData } from '../types';

describe('ActorWikiData catalog and lookup', () => {
  beforeAll(async () => {
    // Authoritative source of truth: Neon PostgreSQL
    const pgUrl = process.env.POSTGRES_URL || process.env.DATABASE_URL;
    if (pgUrl) {
      try {
        const { Client } = await import('pg');
        const client = new Client({ connectionString: pgUrl });
        await client.connect();
        const res = await client.query('SELECT dossier_json FROM actor_dossiers');
        await client.end();
        if (res.rows.length > 0) {
          const dossiers = res.rows.map((r) => JSON.parse(r.dossier_json));
          hydrateActorWikiFromDb(dossiers);
          return;
        }
      } catch (err) {
        console.warn("Neon query failed in ActorWikiPage.test.tsx, using mock fixtures:", err);
      }
    }
  });

  it('resolves comprehensive biographical and trial data for Elizabeth Holmes', () => {
    const data = getActorWikiData('Elizabeth Holmes');
    expect(data.name).toBe('Elizabeth Holmes');
    expect(data.role).toContain('Executive Officer');
    expect(data.category).toBe('Executive');
    expect(data.born).toContain('1984');
    expect(data.trialStatus).toContain('Convicted');
    expect(data.criminalVerdict).toContain('wire fraud');
    expect(data.sentence).toContain('135 months');
    expect(data.sentence).toContain('$452,047,268');
    expect(data.currentStatus).toContain('Bryan');
    expect(data.keyAchievements.length).toBeGreaterThanOrEqual(3);
    expect(data.famousQuotes && data.famousQuotes.length).toBeGreaterThanOrEqual(2);
    expect(data.famousQuotes![0].quote).toContain('chemistry is performed');
  });

  it('resolves comprehensive data for Sunny Balwani', () => {
    const data = getActorWikiData('Ramesh Sunny Balwani');
    expect(data.name).toContain('Balwani');
    expect(data.role).toContain('Chief Operating Officer');
    expect(data.category).toBe('Executive');
    expect(data.trialStatus).toContain('12');
    expect(data.sentence).toContain('155 months');
    expect(data.currentStatus).toContain('Terminal Island');
    expect(data.famousQuotes && data.famousQuotes.length).toBeGreaterThanOrEqual(1);
  });

  it('resolves comprehensive data for Theranos Board Members', () => {
    const mattis = getActorWikiData('Gen. James Mattis');
    expect(mattis.name).toContain('Mattis');
    expect(mattis.category).toBe('Board Member');
    expect(mattis.organization).toContain('Theranos Board');
    expect(mattis.trialStatus).toContain('Witness');

    const shultz = getActorWikiData('George Shultz');
    expect(shultz.name).toContain('George Shultz');
    expect(shultz.category).toBe('Board Member');
    expect(shultz.died).toContain('2021');

    const kissinger = getActorWikiData('Henry Kissinger');
    expect(kissinger.category).toBe('Board Member');
    expect(kissinger.famousQuotes![0].quote).toContain('ethereal quality');

    const perry = getActorWikiData('William J. Perry');
    expect(perry.category).toBe('Board Member');

    const nunn = getActorWikiData('Sam Nunn');
    expect(nunn.category).toBe('Board Member');

    const foege = getActorWikiData('Dr. William Foege');
    expect(foege.category).toBe('Board Member');
    expect(foege.biography).toContain('smallpox');

    const robertson = getActorWikiData('Channing Robertson');
    expect(robertson.category).toBe('Board Member');
    expect(robertson.organization).toContain('Stanford');
  });

  it('resolves comprehensive data for whistleblowers and journalists', () => {
    const tyler = getActorWikiData('Tyler Shultz');
    expect(tyler.category).toBe('Whistleblower');
    expect(tyler.keyAchievements.some((a) => a.includes('Leonard Holmes'))).toBe(true);

    const erika = getActorWikiData('Erika Cheung');
    expect(erika.category).toBe('Whistleblower');
    expect(erika.downfallAndScandal).toContain('CMS');

    const carreyrou = getActorWikiData('John Carreyrou');
    expect(carreyrou.category).toBe('Journalist');
    expect(carreyrou.keyAchievements.some((a) => a.includes('Bad Blood'))).toBe(true);
  });

  it('creates dynamic graceful dossier entry for unknown actors without crashing', () => {
    const unknown = getActorWikiData('Unknown Lab Assistant');
    expect(unknown.name).toBe('Unknown Lab Assistant');
    expect(unknown.category).toBe('Scientist & Staff');
    expect(unknown.summary).toContain('admitted');
    expect(unknown.keyAchievements.length).toBeGreaterThan(0);
  });
});

describe('ActorWikiPage component rendering', () => {
  it('renders complete wiki dossier layout for Elizabeth Holmes with all major sections', () => {
    const html = renderToString(
      <ActorWikiPage actorName="Elizabeth Holmes" onClose={() => {}} />
    );

    // Root dialog & accessibility attributes
    expect(html).toContain('data-testid="actor-wiki-page"');
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');

    // Header actions
    expect(html).toContain('data-testid="actor-wiki-back-button"');
    expect(html).toContain('data-testid="actor-wiki-close-button"');
    expect(html).toContain('Back to Exhibit Details');
    expect(html).toContain('THERANOS ARCHIVE WIKI');

    // Hero title & role
    expect(html).toContain('Elizabeth Holmes');
    expect(html).toContain('Founder &amp; Chief Executive Officer');
    expect(html).toContain('Executive');

    // Infobox facts table
    expect(html).toContain('Born:');
    expect(html).toContain('February 3, 1984');
    expect(html).toContain('Education:');
    expect(html).toContain('Stanford University');
    expect(html).toContain('Theranos Tenure:');
    expect(html).toContain('2003 – 2018');
    expect(html).toContain('135 months');
    expect(html).toContain('FPC Bryan');

    // Narrative sections
    expect(html).toContain('Biography &amp; Background');
    expect(html).toContain('Key Achievements &amp; Highlights');
    expect(html).toContain('Role at Theranos &amp; Internal History');
    expect(html).toContain('The Downfall &amp; Regulatory Investigations');
    expect(html).toContain('Federal Criminal Trial, Verdict &amp; Legal Outcome');
    expect(html).toContain('Notable Quotes &amp; Courtroom Transcripts');
    expect(html).toContain('Key Admitted Exhibits in Archive');
  });

  it('enables scrolling on the actor page by adding data-lenis-prevent and overflow-y-auto', () => {
    const html = renderToString(
      <ActorWikiPage actorName="Elizabeth Holmes" onClose={() => {}} />
    );

    // Root dialog must have data-lenis-prevent so Lenis does not intercept wheel/touch events
    expect(html).toContain('data-lenis-prevent');
    expect(html).toContain('overflow-y-auto');
    expect(html).toContain('overscroll-contain');
    expect(html).toContain('touch-pan-y');
  });

  it('renders wiki dossier layout for board members like Gen. James Mattis', () => {
    const html = renderToString(
      <ActorWikiPage actorName="General James Mattis" onClose={() => {}} />
    );

    expect(html).toContain('General James Mattis');
    expect(html).toContain('Board Member');
    expect(html).toContain('Theranos Board of Directors');
    expect(html).toContain('U.S. Marine Corps');
    expect(html).toContain('There just came a point when I didn’t know what to believe about Theranos anymore.');
  });
});

describe('Profile picture clicks in card details view', () => {
  it('attaches interactive click handler to profile pictures in InvolvedCustodiansCard', () => {
    let clickedActor = '';
    const handleOpenWiki = (actor: string) => {
      clickedActor = actor;
    };

    const openedHtml = renderToString(
      <InvolvedCustodiansCard
        from="Elizabeth Holmes"
        recipients={['Sunny Balwani']}
        defaultOpen={true}
        onOpenActorWiki={handleOpenWiki}
      />
    );

    // Profile picture titles and buttons should indicate wiki access
    expect(openedHtml).toContain('title="View Elizabeth Holmes&#x27;s history &amp; trial wiki"');
    expect(openedHtml).toContain('title="View Sunny Balwani&#x27;s history &amp; trial wiki"');
    expect(openedHtml).toContain('Wiki →');
  });

  it('discriminates known catalog figures from generic fallback actors using hasSpecificActorWiki', () => {
    expect(hasSpecificActorWiki('Elizabeth Holmes')).toBe(true);
    expect(hasSpecificActorWiki('Sunny Balwani')).toBe(true);
    expect(hasSpecificActorWiki('Gen. James Mattis')).toBe(true);
    expect(hasSpecificActorWiki('Tyler Shultz')).toBe(true);
    expect(hasSpecificActorWiki('Erika Cheung')).toBe(true);
    expect(hasSpecificActorWiki('Henry Kissinger')).toBe(true);

    // Unknown or generic names should return false
    expect(hasSpecificActorWiki('Unknown Lab Technician')).toBe(false);
    expect(hasSpecificActorWiki('Random Staff Member')).toBe(false);
    expect(hasSpecificActorWiki('SEC Investigator #4')).toBe(false);
    expect(hasSpecificActorWiki('')).toBe(false);
  });

  it('highlights the entire profile section for actors with specific wiki data and suppresses hyperlinks for generic actors', () => {
    let clickedActor = '';
    const handleOpenWiki = (actor: string) => {
      clickedActor = actor;
    };

    const html = renderToString(
      <InvolvedCustodiansCard
        from="Elizabeth Holmes"
        recipients={['Unknown Lab Tech']}
        defaultOpen={true}
        onOpenActorWiki={handleOpenWiki}
      />
    );

    // Elizabeth Holmes has specific wiki data: whole profile section is interactive with button role and Wiki link
    expect(html).toContain('aria-label="View Elizabeth Holmes&#x27;s historical dossier &amp; trial wiki"');
    expect(html).toContain('group/profile-card');
    expect(html).toContain('Wiki →');

    // Unknown Lab Tech has no specific wiki data: NO hyperlink, NO button role, NO Wiki link
    expect(html).not.toContain('aria-label="View Unknown Lab Tech&#x27;s historical dossier &amp; trial wiki"');
    expect(html).not.toContain('title="View Unknown Lab Tech&#x27;s historical dossier &amp; trial wiki"');
  });

  it('wires onOpenActorWiki from ForensicInspectorDrawer to custodians card and transcript turns', () => {
    const mockData: SelectedInspectorData = {
      exhibit: 'PX-1348',
      page: 1,
      title: 'Investor Conference Call',
      text: 'Transcript excerpt',
      from: 'Elizabeth Holmes',
      to: 'Sunny Balwani',
      toList: ['Sunny Balwani'],
      channel: 'audio',
      transcript: 'Elizabeth Holmes: We have automated every single assay.',
    };

    const html = renderToString(
      <ForensicInspectorDrawer
        data={mockData}
        onClose={() => {}}
        onOpenActorWiki={() => {}}
      />
    );

    // Avatar in transcript turn should be interactive
    expect(html).toContain('title="View Elizabeth Holmes&#x27;s history &amp; trial wiki"');
  });
});
