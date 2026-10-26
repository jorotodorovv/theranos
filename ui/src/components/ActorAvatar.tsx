import React, { useState } from 'react';

export interface ActorProfileMeta {
  name: string;
  shortName: string;
  initials: string;
  role: string;
  organization: string;
  photo?: string;
  gradient: string;
  ringColor: string;
  accentColor: string;
}

export const KNOWN_ACTORS: Record<string, { role: string; org: string; short: string; photo?: string; gradient: string }> = {
  'Elizabeth Holmes': {
    role: 'Founder & CEO',
    org: 'Theranos',
    short: 'Elizabeth',
    photo: '/avatars/elizabeth_holmes.jpg',
    gradient: 'from-slate-900 to-slate-800',
  },
  'Sunny Balwani': {
    role: 'President & COO',
    org: 'Theranos',
    short: 'Sunny',
    photo: '/avatars/sunny_balwani.png',
    gradient: 'from-rose-800 to-slate-900',
  },
  'Tyler Shultz': {
    role: 'Whistleblower • Assay R&D',
    org: 'Key Witness',
    short: 'Tyler',
    photo: '/avatars/tyler_shultz.jpg',
    gradient: 'from-amber-600 to-rose-700',
  },
  'Steve Burd': {
    role: 'Safeway CEO',
    org: 'Retail Partner',
    short: 'Steve Burd',
    photo: '/avatars/steve_burd.jpg',
    gradient: 'from-emerald-700 to-teal-900',
  },
  'Gary Roughead': {
    role: 'Board Member • US Admiral',
    org: 'Theranos Board',
    short: 'Adm. Roughead',
    photo: '/avatars/gary_roughead.jpg',
    gradient: 'from-blue-800 to-slate-900',
  },
  'John Carreyrou': {
    role: 'Investigative Reporter',
    org: 'Wall Street Journal',
    short: 'Carreyrou',
    photo: '/avatars/john_carreyrou.jpg',
    gradient: 'from-neutral-700 to-slate-900',
  },
  'James Mattis': {
    role: 'Board Member • Gen. USMC',
    org: 'Theranos Board',
    short: 'Gen. Mattis',
    photo: '/avatars/james_mattis.jpg',
    gradient: 'from-slate-700 to-slate-900',
  },
  'David Boies': {
    role: 'Special Legal Counsel',
    org: 'Boies Schiller',
    short: 'David Boies',
    photo: '/avatars/david_boies.jpg',
    gradient: 'from-slate-800 to-indigo-950',
  },
  'George Shultz': {
    role: 'Board Member • Former SecState',
    org: 'Theranos Board',
    short: 'George Shultz',
    photo: '/avatars/george_shultz.jpg',
    gradient: 'from-slate-800 to-slate-950',
  },
  'Henry Kissinger': {
    role: 'Board Member • Former SecState',
    org: 'Theranos Board',
    short: 'Kissinger',
    photo: '/avatars/henry_kissinger.jpg',
    gradient: 'from-slate-800 to-slate-950',
  },
  'Dr. Kingshuk Das': {
    role: 'CLIA Lab Director',
    org: 'Normandy Lab',
    short: 'Dr. Das',
    gradient: 'from-teal-700 to-slate-900',
  },
  'Danise Yam': {
    role: 'Corporate Controller',
    org: 'Finance',
    short: 'Danise Yam',
    gradient: 'from-indigo-700 to-slate-900',
  },
  'Daniel Edlin': {
    role: 'Project Manager',
    org: 'CEO Office',
    short: 'Daniel Edlin',
    gradient: 'from-sky-700 to-slate-900',
  },
  'Daniel Young': {
    role: 'VP • Systems & R&D',
    org: 'Assay Systems',
    short: 'Daniel Young',
    gradient: 'from-violet-700 to-slate-900',
  },
  'Sandhya Kaippa': {
    role: 'Clinical Lab Scientist',
    org: 'Normandy Lab',
    short: 'Sandhya K.',
    gradient: 'from-fuchsia-700 to-slate-900',
  },
  'Heather King': {
    role: 'General Counsel',
    org: 'Legal Counsel',
    short: 'Heather King',
    gradient: 'from-amber-700 to-slate-900',
  },
  'Christian Holmes': {
    role: 'Commercial Operations',
    org: 'Operations',
    short: 'Christian H.',
    gradient: 'from-blue-700 to-slate-900',
  },
  'Sukhdev Bainiwal': {
    role: 'Lead Software Engineer',
    org: 'LIS Systems',
    short: 'Sukhdev B.',
    gradient: 'from-cyan-700 to-slate-900',
  },
  'Dr. Donald Tschirhart': {
    role: 'Interim Lab Director',
    org: 'Normandy Lab',
    short: 'Dr. Tschirhart',
    gradient: 'from-orange-700 to-slate-900',
  },
  'Surekha Gangakhedkar': {
    role: 'VP • Assay Systems',
    org: 'Assay Ops',
    short: 'Surekha G.',
    gradient: 'from-purple-700 to-slate-900',
  },
  'Sharada Sivaraman': {
    role: 'Assay Scientist',
    org: 'Validation Team',
    short: 'Sharada S.',
    gradient: 'from-rose-700 to-slate-900',
  },
  'Arun Mantena': {
    role: 'Financial Analyst',
    org: 'Investor Relations',
    short: 'Arun M.',
    gradient: 'from-emerald-700 to-slate-900',
  },
};

const DEFAULT_GRADIENTS = [
  'from-slate-700 to-slate-900',
  'from-teal-700 to-slate-900',
  'from-indigo-700 to-slate-900',
  'from-rose-700 to-slate-900',
  'from-amber-700 to-slate-900',
];

function getInitials(name: string): string {
  const clean = name.replace(/^Dr\.\s+/i, '').replace(/^Adm\.\s+/i, '').replace(/^Gen\.\s+/i, '').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '??';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function getActorProfile(name: string): ActorProfileMeta {
  const known = KNOWN_ACTORS[name];
  const initials = getInitials(name);

  if (known) {
    return {
      name,
      shortName: known.short,
      initials,
      role: known.role,
      organization: known.org,
      photo: known.photo,
      gradient: known.gradient,
      ringColor: 'ring-slate-900',
      accentColor: '#0f172a',
    };
  }

  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  const grad = DEFAULT_GRADIENTS[Math.abs(hash) % DEFAULT_GRADIENTS.length];
  const parts = name.split(/\s+/);
  const shortName = parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : name;

  return {
    name,
    shortName,
    initials,
    role: 'Trial Custodian',
    organization: 'Theranos Admitted Exhibit',
    gradient: grad,
    ringColor: 'ring-slate-900',
    accentColor: '#0f172a',
  };
}

interface ActorAvatarProps {
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  active?: boolean;
  showStatusDot?: boolean;
  badgeCount?: number;
  className?: string;
}

const SIZE_STYLES = {
  xs: { box: 'w-6 h-6', text: 'text-[9px]', dot: 'w-1.5 h-1.5' },
  sm: { box: 'w-8 h-8', text: 'text-[11px]', dot: 'w-2 h-2' },
  md: { box: 'w-10 h-10', text: 'text-xs', dot: 'w-2.5 h-2.5' },
  lg: { box: 'w-12 h-12', text: 'text-sm', dot: 'w-3 h-3' },
  xl: { box: 'w-14 h-14', text: 'text-base', dot: 'w-3.5 h-3.5' },
};

/**
 * Clean, modern circular profile avatar.
 * Renders real high-res photograph if available, or elegant minimalist initials.
 */
export const ActorAvatar: React.FC<ActorAvatarProps> = ({
  name,
  size = 'md',
  active = false,
  showStatusDot = false,
  className = '',
}) => {
  const profile = getActorProfile(name);
  const sz = SIZE_STYLES[size];
  const [imgError, setImgError] = useState(false);

  const hasPhoto = profile.photo && !imgError;

  return (
    <div
      className={`relative inline-flex items-center justify-center flex-shrink-0 select-none ${className}`}
    >
      <div
        className={`${sz.box} rounded-full relative overflow-hidden flex items-center justify-center transition-all duration-200 ${
          active
            ? 'ring-2 ring-slate-900 ring-offset-2 ring-offset-white shadow-md scale-105'
            : 'ring-1 ring-slate-200/90 shadow-xs hover:ring-2 hover:ring-slate-400/80'
        } ${hasPhoto ? 'bg-slate-100' : `bg-gradient-to-br ${profile.gradient}`}`}
      >
        {hasPhoto ? (
          <img
            src={profile.photo}
            alt={name}
            onError={() => setImgError(true)}
            className="w-full h-full object-cover object-center select-none"
            loading="lazy"
          />
        ) : (
          <span
            className={`font-semibold text-white tracking-tight mono ${sz.text} select-none drop-shadow-xs`}
          >
            {profile.initials}
          </span>
        )}
      </div>

      {showStatusDot && (
        <span
          className={`absolute bottom-0 right-0 rounded-full border border-white bg-emerald-500 ${sz.dot}`}
        />
      )}
    </div>
  );
};
