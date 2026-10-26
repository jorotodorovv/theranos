import React, { useState } from 'react';

export interface ActorProfileMeta {
  name: string;
  shortName: string;
  initials: string;
  role: string;
  organization: string;
  photo?: string;
  importance: number; // 1 = highest trial importance
  gradient: string;
  ringColor: string;
  accentColor: string;
}

export const KNOWN_ACTORS: Record<
  string,
  {
    role: string;
    org: string;
    short: string;
    photo?: string;
    gradient: string;
    importance: number;
  }
> = {
  'Elizabeth Holmes': {
    role: 'Founder & CEO',
    org: 'Theranos',
    short: 'Elizabeth Holmes',
    photo: '/avatars/elizabeth_holmes.jpg',
    gradient: 'from-slate-800 to-slate-950',
    importance: 1,
  },
  'Sunny Balwani': {
    role: 'President & COO',
    org: 'Theranos',
    short: 'Sunny Balwani',
    photo: '/avatars/sunny_balwani.png',
    gradient: 'from-slate-700 to-slate-900',
    importance: 2,
  },
  'Ramesh Sunny Balwani': {
    role: 'President & COO',
    org: 'Theranos',
    short: 'Sunny Balwani',
    photo: '/avatars/sunny_balwani.png',
    gradient: 'from-slate-700 to-slate-900',
    importance: 2,
  },
  'Tyler Shultz': {
    role: 'Assay R&D \u2022 Whistleblower',
    org: 'Key Trial Witness',
    short: 'Tyler Shultz',
    photo: '/avatars/tyler_shultz.jpg',
    gradient: 'from-sky-700 to-blue-900',
    importance: 3,
  },
  'Erika Cheung': {
    role: 'Associate CLS \u2022 Whistleblower',
    org: 'Key Trial Witness',
    short: 'Erika Cheung',
    photo: '/avatars/erika_cheung.png',
    gradient: 'from-cyan-700 to-teal-900',
    importance: 4,
  },
  'Steve Burd': {
    role: 'Safeway CEO',
    org: 'Retail Partner',
    short: 'Steve Burd',
    photo: '/avatars/steve_burd.jpg',
    gradient: 'from-emerald-700 to-teal-900',
    importance: 5,
  },
  'Dick M Kovacevich': {
    role: 'Board Member \u2022 Former Wells Fargo CEO',
    org: 'Theranos Board',
    short: 'Dick Kovacevich',
    photo: '/avatars/dick_kovacevich.jpg',
    gradient: 'from-slate-800 to-indigo-950',
    importance: 6,
  },
  'Richard Kovacevich': {
    role: 'Board Member \u2022 Former Wells Fargo CEO',
    org: 'Theranos Board',
    short: 'Dick Kovacevich',
    photo: '/avatars/dick_kovacevich.jpg',
    gradient: 'from-slate-800 to-indigo-950',
    importance: 6,
  },
  'Gary Roughead': {
    role: 'Board Member \u2022 Ret. US Navy Admiral',
    org: 'Theranos Board',
    short: 'Adm. Gary Roughead',
    photo: '/avatars/gary_roughead.jpg',
    gradient: 'from-blue-800 to-slate-900',
    importance: 7,
  },
  'James Mattis': {
    role: 'Board Member \u2022 Gen. USMC',
    org: 'Theranos Board',
    short: 'Gen. James Mattis',
    photo: '/avatars/james_mattis.jpg',
    gradient: 'from-slate-700 to-slate-900',
    importance: 8,
  },
  'David Boies': {
    role: 'Special Counsel & Board Member',
    org: 'Boies Schiller Flexner',
    short: 'David Boies',
    photo: '/avatars/david_boies.jpg',
    gradient: 'from-slate-800 to-indigo-950',
    importance: 9,
  },
  'George Shultz': {
    role: 'Board Member \u2022 Former SecState',
    org: 'Theranos Board',
    short: 'George Shultz',
    photo: '/avatars/george_shultz.jpg',
    gradient: 'from-slate-800 to-slate-950',
    importance: 10,
  },
  'William J. Perry': {
    role: 'Board Member \u2022 Former SecDefense',
    org: 'Theranos Board',
    short: 'William J. Perry',
    photo: '/avatars/william_perry.jpg',
    gradient: 'from-slate-800 to-blue-950',
    importance: 11,
  },
  'Henry Kissinger': {
    role: 'Board Member \u2022 Former SecState',
    org: 'Theranos Board',
    short: 'Henry Kissinger',
    photo: '/avatars/henry_kissinger.jpg',
    gradient: 'from-slate-800 to-amber-950',
    importance: 12,
  },
  'Sam Nunn': {
    role: 'Board Member \u2022 Former US Senator',
    org: 'Theranos Board',
    short: 'Sam Nunn',
    photo: '/avatars/sam_nunn.jpg',
    gradient: 'from-slate-800 to-indigo-900',
    importance: 13,
  },
  'William Foege': {
    role: 'Board Member \u2022 Former CDC Director',
    org: 'Theranos Board',
    short: 'Dr. William Foege',
    photo: '/avatars/william_foege.jpg',
    gradient: 'from-teal-800 to-slate-900',
    importance: 14,
  },
  'Channing Robertson': {
    role: 'Board Member \u2022 Stanford ChE Prof.',
    org: 'Theranos Board & Technical Advisor',
    short: 'Prof. Channing Robertson',
    photo: '/avatars/channing_robertson.png',
    gradient: 'from-cardinal-800 to-slate-900',
    importance: 15,
  },
  'John Carreyrou': {
    role: 'Investigative Reporter',
    org: 'Wall Street Journal',
    short: 'John Carreyrou',
    photo: '/avatars/john_carreyrou.jpg',
    gradient: 'from-slate-700 to-slate-900',
    importance: 16,
  },
  'Dr. Kingshuk Das': {
    role: 'CLIA Laboratory Director',
    org: 'Normandy CLIA Lab',
    short: 'Dr. Kingshuk Das',
    gradient: 'from-teal-700 to-slate-900',
    importance: 17,
  },
  'Danise Yam': {
    role: 'Corporate Controller & VP Finance',
    org: 'Theranos Finance',
    short: 'Danise Yam',
    gradient: 'from-indigo-700 to-slate-900',
    importance: 18,
  },
  'Daniel Edlin': {
    role: 'Project Manager \u2022 Office of CEO',
    org: 'CEO Office',
    short: 'Daniel Edlin',
    gradient: 'from-sky-700 to-slate-900',
    importance: 19,
  },
  'Daniel Young': {
    role: 'VP \u2022 Assay Systems & R&D',
    org: 'Assay Systems',
    short: 'Daniel Young',
    gradient: 'from-violet-700 to-slate-900',
    importance: 20,
  },
  'Sandhya Kaippa': {
    role: 'Clinical Laboratory Scientist',
    org: 'Normandy CLIA Lab',
    short: 'Sandhya Kaippa',
    gradient: 'from-fuchsia-700 to-slate-900',
    importance: 21,
  },
  'Heather King': {
    role: 'General Counsel',
    org: 'Theranos Legal',
    short: 'Heather King',
    gradient: 'from-amber-700 to-slate-900',
    importance: 22,
  },
  'Christian Holmes': {
    role: 'Commercial Operations Director',
    org: 'Theranos Operations',
    short: 'Christian Holmes',
    gradient: 'from-blue-700 to-slate-900',
    importance: 23,
  },
  'Sukhdev Bainiwal': {
    role: 'Lead Software Engineer (LIS)',
    org: 'Software Systems',
    short: 'Sukhdev Bainiwal',
    gradient: 'from-cyan-700 to-slate-900',
    importance: 24,
  },
  'Dr. Donald Tschirhart': {
    role: 'Interim CLIA Laboratory Director',
    org: 'Normandy Lab Oversight',
    short: 'Dr. Donald Tschirhart',
    gradient: 'from-orange-700 to-slate-900',
    importance: 25,
  },
  'Surekha Gangakhedkar': {
    role: 'VP \u2022 Assay Systems Manager',
    org: 'Assay Operations',
    short: 'Surekha Gangakhedkar',
    gradient: 'from-purple-700 to-slate-900',
    importance: 26,
  },
  'Sharada Sivaraman': {
    role: 'Clinical Assay Scientist',
    org: 'Validation Team',
    short: 'Sharada Sivaraman',
    gradient: 'from-rose-700 to-slate-900',
    importance: 27,
  },
  'Arun Mantena': {
    role: 'Financial & Strategic Analyst',
    org: 'Investor Relations',
    short: 'Arun Mantena',
    gradient: 'from-emerald-700 to-slate-900',
    importance: 28,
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
      importance: known.importance,
      gradient: known.gradient,
      ringColor: 'ring-slate-900',
      accentColor: '#0f172a',
    };
  }

  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  const grad = DEFAULT_GRADIENTS[Math.abs(hash) % DEFAULT_GRADIENTS.length];

  return {
    name,
    shortName: name,
    initials,
    role: 'Trial Custodian',
    organization: 'Theranos Admitted Exhibit',
    importance: 99,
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
  className?: string;
}

const SIZE_STYLES = {
  xs: { box: 'w-6 h-6 min-w-[24px] max-w-[24px] min-h-[24px] max-h-[24px]', text: 'text-[9px]', ring: 'ring-1.5 ring-white', dot: 'w-1.5 h-1.5' },
  sm: { box: 'w-8 h-8 min-w-[32px] max-w-[32px] min-h-[32px] max-h-[32px]', text: 'text-[11px]', ring: 'ring-2 ring-white', dot: 'w-2 h-2' },
  md: { box: 'w-10 h-10 min-w-[40px] max-w-[40px] min-h-[40px] max-h-[40px]', text: 'text-xs', ring: 'ring-2 ring-white', dot: 'w-2.5 h-2.5' },
  lg: { box: 'w-12 h-12 min-w-[48px] max-w-[48px] min-h-[48px] max-h-[48px]', text: 'text-sm', ring: 'ring-2.5 ring-white', dot: 'w-3 h-3' },
  xl: { box: 'w-14 h-14 min-w-[56px] max-w-[56px] min-h-[56px] max-h-[56px]', text: 'text-base', ring: 'ring-2.5 ring-white', dot: 'w-3.5 h-3.5' },
};

/**
 * Clean circular profile avatar with matching circle sizing, border, and aspect ratio.
 * Perfectly aligns inside flex rows whether rendering a photo or initials.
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
      className={`relative flex items-center justify-center flex-shrink-0 select-none ${sz.box} ${className}`}
    >
      <div
        className={`w-full h-full rounded-full relative overflow-hidden flex items-center justify-center transition-all duration-150 box-border ${
          active
            ? 'ring-2 ring-slate-900 ring-offset-2 ring-offset-white shadow-md scale-105 z-10'
            : `${sz.ring} shadow-2xs hover:scale-105`
        } ${hasPhoto ? 'bg-slate-100' : `bg-gradient-to-br ${profile.gradient}`}`}
      >
        {hasPhoto ? (
          <img
            src={profile.photo}
            alt={name}
            onError={() => setImgError(true)}
            className="w-full h-full object-cover object-center select-none block"
            loading="lazy"
          />
        ) : (
          <span
            className={`flex items-center justify-center w-full h-full font-semibold text-white tracking-tight mono ${sz.text} select-none drop-shadow-2xs leading-none text-center`}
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
