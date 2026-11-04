import type { TimelineCard, SessionMessage } from '../types';
import { filterDisplayTags, formatTagLabel } from './formatters';
import { TRACK_DEFINITIONS, classifyExhibitType, type ExhibitType } from './exhibitTypes';
import { getActorProfile, type ActorProfileMeta } from './actorProfiles';

export interface CardTrackMeta {
  id: string;
  label: string;
  shortLabel: string;
  barColor: string;
  badgeClass: string;
  color: string;
  bg: string;
  border: string;
}

/**
 * Returns normalized track metadata sourced directly from TRACK_DEFINITIONS.
 */
export function getCardTrackMeta(track: string | undefined): CardTrackMeta {
  const def = (track && TRACK_DEFINITIONS[track]) || {
    id: track || 'court_exhibit',
    label: 'Court Exhibit',
    shortLabel: 'Exhibit',
    barColor: '#38bdf8',
    badgeClass: 'bg-sky-50 border-sky-200 text-sky-800',
    cardBadgeClass: 'bg-sky-50/80 border-sky-200/70 text-sky-700',
    hoverBorderClass: 'hover:border-sky-500/60',
    sortOrder: 99,
  };

  return {
    id: def.id,
    label: def.label,
    shortLabel: def.shortLabel,
    barColor: def.barColor,
    badgeClass: def.badgeClass,
    color: def.barColor,
    bg: `${def.barColor}26`,
    border: `${def.barColor}73`,
  };
}

/**
 * Selects up to 2 representative messages for a chat session card preview,
 * anchoring around the session's pivotal `anchor_quote` so the most important
 * exchange is always visible on the card.
 */
export function getPreviewMessages(card: TimelineCard): SessionMessage[] {
  const msgs = card.messages || [];
  if (msgs.length <= 2) return msgs;

  if (card.anchor_quote) {
    const anchorIdx = msgs.findIndex(
      (m) =>
        m.text === card.anchor_quote ||
        m.text.includes(card.anchor_quote!) ||
        card.anchor_quote!.includes(m.text)
    );
    if (anchorIdx > 0) {
      return [msgs[anchorIdx - 1], msgs[anchorIdx]];
    }
    if (anchorIdx === 0) {
      return [msgs[0], msgs[1]];
    }
  }

  return msgs.slice(0, 2);
}

/**
 * Extracts normalized topic and tag pills for cards and previews.
 */
export function getCardPillItems(card: TimelineCard, limit = 3): string[] {
  if (card.topics && card.topics.length > 0) {
    return card.topics.slice(0, limit);
  }
  return filterDisplayTags(card.tags || [])
    .slice(0, limit)
    .map(formatTagLabel);
}

/**
 * Deduplicates card participants.
 */
export function getCardUniqueParticipants(card: TimelineCard): string[] {
  return Array.from(new Set(card.participants || []));
}

/**
 * Determines whether a chat message is outgoing or incoming,
 * matching the chat bubble orientation in EvidenceCard and ForensicInspectorDrawer.
 */
export function isOutgoingChatMessage(msg: SessionMessage, card: TimelineCard): boolean {
  const isSunny = msg.from.includes('Sunny') || msg.from.includes('Balwani');
  const isSenderSunny = Boolean(
    card.anchor_actor &&
      (card.anchor_actor.includes('Sunny') || card.anchor_actor.includes('Balwani'))
  );
  return isSenderSunny ? isSunny : !isSunny;
}

export interface ActorAvatarSvgMeta {
  name: string;
  shortName: string;
  initials: string;
  role: string;
  gradientColors: [string, string];
}

const TAILWIND_GRADIENT_MAP: Record<string, [string, string]> = {
  'from-zinc-800 to-zinc-950': ['#27272a', '#09090b'],
  'from-zinc-700 to-zinc-900': ['#3f3f46', '#18181b'],
  'from-sky-700 to-blue-900': ['#0369a1', '#1e3a8a'],
  'from-cyan-700 to-teal-900': ['#0e7490', '#134e4a'],
  'from-emerald-700 to-teal-900': ['#047857', '#134e4a'],
  'from-purple-700 to-indigo-900': ['#7e22ce', '#312e81'],
  'from-rose-700 to-red-900': ['#be123c', '#7f1d1d'],
  'from-amber-700 to-orange-900': ['#b45309', '#7c2d12'],
  'from-indigo-700 to-purple-900': ['#4338ca', '#581c87'],
};

/**
 * Resolves SVG-safe avatar styling (colors and initials) from actor profiles.
 */
export function getActorAvatarMeta(name: string): ActorAvatarSvgMeta {
  const profile = getActorProfile(name);
  const colors = TAILWIND_GRADIENT_MAP[profile.gradient] || ['#334155', '#0f172a'];
  return {
    name: profile.name,
    shortName: profile.shortName,
    initials: profile.initials,
    role: profile.role,
    gradientColors: colors,
  };
}
