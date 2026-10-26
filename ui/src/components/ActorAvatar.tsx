import React from 'react';

export type ActorCategory =
  | 'executive'
  | 'lab_regulatory'
  | 'whistleblower'
  | 'finance_legal'
  | 'board_partner'
  | 'engineering';

export interface ActorProfileMeta {
  name: string;
  shortName: string;
  initials: string;
  role: string;
  organization: string;
  category: ActorCategory;
  categoryLabel: string;
  gradient: string; // Tailwind bg-gradient classes
  ringColor: string; // Active ring accent
  badgeBg: string; // Role pill styling
  statusColor: string; // Status dot color
  avatarType:
    | 'turtleneck'
    | 'exec_suit'
    | 'lab_coat'
    | 'whistleblower'
    | 'legal_finance'
    | 'board_vip'
    | 'scientist'
    | 'default';
  accentHex: string;
  secondaryHex: string;
}

const KNOWN_PROFILES: Record<string, Omit<ActorProfileMeta, 'name' | 'initials' | 'shortName'>> = {
  'Elizabeth Holmes': {
    role: 'Founder & CEO',
    organization: 'Theranos Executive',
    category: 'executive',
    categoryLabel: 'Executive Leadership',
    gradient: 'from-slate-900 via-slate-800 to-emerald-950',
    ringColor: 'ring-emerald-500 shadow-[0_0_16px_rgba(16,185,129,0.45)]',
    badgeBg: 'bg-slate-900 text-emerald-300 border-slate-700',
    statusColor: 'bg-emerald-500',
    avatarType: 'turtleneck',
    accentHex: '#10b981',
    secondaryHex: '#0f172a',
  },
  'Sunny Balwani': {
    role: 'President & COO',
    organization: 'Theranos Executive',
    category: 'executive',
    categoryLabel: 'Executive Leadership',
    gradient: 'from-rose-700 via-rose-800 to-slate-900',
    ringColor: 'ring-rose-500 shadow-[0_0_16px_rgba(244,63,94,0.45)]',
    badgeBg: 'bg-rose-50 text-rose-700 border-rose-200',
    statusColor: 'bg-rose-500',
    avatarType: 'exec_suit',
    accentHex: '#f43f5e',
    secondaryHex: '#881337',
  },
  'Daniel Edlin': {
    role: 'Project Manager • Office of CEO',
    organization: 'Theranos Operations',
    category: 'executive',
    categoryLabel: 'Executive Leadership',
    gradient: 'from-indigo-600 via-indigo-700 to-slate-900',
    ringColor: 'ring-indigo-500 shadow-[0_0_14px_rgba(99,102,241,0.4)]',
    badgeBg: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    statusColor: 'bg-indigo-500',
    avatarType: 'exec_suit',
    accentHex: '#6366f1',
    secondaryHex: '#312e81',
  },
  'Danise Yam': {
    role: 'Corporate Controller & VP Finance',
    organization: 'Theranos Finance',
    category: 'finance_legal',
    categoryLabel: 'Finance & Legal',
    gradient: 'from-teal-600 via-emerald-700 to-slate-900',
    ringColor: 'ring-teal-500 shadow-[0_0_14px_rgba(20,184,166,0.4)]',
    badgeBg: 'bg-teal-50 text-teal-700 border-teal-200',
    statusColor: 'bg-teal-500',
    avatarType: 'legal_finance',
    accentHex: '#14b8a6',
    secondaryHex: '#134e4a',
  },
  'Daniel Young': {
    role: 'Vice President • R&D Systems',
    organization: 'Theranos Lab & R&D',
    category: 'lab_regulatory',
    categoryLabel: 'Lab & Regulatory',
    gradient: 'from-violet-600 via-purple-800 to-slate-900',
    ringColor: 'ring-violet-500 shadow-[0_0_14px_rgba(139,92,246,0.4)]',
    badgeBg: 'bg-violet-50 text-violet-700 border-violet-200',
    statusColor: 'bg-violet-500',
    avatarType: 'scientist',
    accentHex: '#8b5cf6',
    secondaryHex: '#4c1d95',
  },
  'Sandhya Kaippa': {
    role: 'Clinical Lab Scientist',
    organization: 'Normandy CLIA Lab',
    category: 'lab_regulatory',
    categoryLabel: 'Lab & Regulatory',
    gradient: 'from-fuchsia-600 via-pink-700 to-slate-900',
    ringColor: 'ring-fuchsia-500 shadow-[0_0_14px_rgba(217,70,239,0.4)]',
    badgeBg: 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200',
    statusColor: 'bg-fuchsia-500',
    avatarType: 'lab_coat',
    accentHex: '#d946ef',
    secondaryHex: '#701a75',
  },
  'Arun Mantena': {
    role: 'Financial & Strategic Analyst',
    organization: 'Investor Relations',
    category: 'finance_legal',
    categoryLabel: 'Finance & Legal',
    gradient: 'from-cyan-600 via-sky-700 to-slate-900',
    ringColor: 'ring-cyan-500 shadow-[0_0_14px_rgba(6,182,212,0.4)]',
    badgeBg: 'bg-cyan-50 text-cyan-700 border-cyan-200',
    statusColor: 'bg-cyan-500',
    avatarType: 'legal_finance',
    accentHex: '#06b6d4',
    secondaryHex: '#164e63',
  },
  'Heather King': {
    role: 'General Counsel',
    organization: 'Theranos Legal',
    category: 'finance_legal',
    categoryLabel: 'Finance & Legal',
    gradient: 'from-amber-600 via-orange-700 to-slate-900',
    ringColor: 'ring-amber-500 shadow-[0_0_14px_rgba(245,158,11,0.4)]',
    badgeBg: 'bg-amber-50 text-amber-700 border-amber-200',
    statusColor: 'bg-amber-500',
    avatarType: 'legal_finance',
    accentHex: '#f59e0b',
    secondaryHex: '#78350f',
  },
  'Steve Burd': {
    role: 'Chairman & CEO • Safeway',
    organization: 'Retail Partner',
    category: 'board_partner',
    categoryLabel: 'Board & Retail Partners',
    gradient: 'from-emerald-600 via-teal-800 to-slate-900',
    ringColor: 'ring-emerald-500 shadow-[0_0_14px_rgba(16,185,129,0.4)]',
    badgeBg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    statusColor: 'bg-emerald-500',
    avatarType: 'board_vip',
    accentHex: '#10b981',
    secondaryHex: '#064e3b',
  },
  'Sukhdev Bainiwal': {
    role: 'Lead Software Engineer',
    organization: 'Theranos LIS Systems',
    category: 'engineering',
    categoryLabel: 'Engineering & Assay Ops',
    gradient: 'from-blue-600 via-indigo-800 to-slate-900',
    ringColor: 'ring-blue-500 shadow-[0_0_14px_rgba(59,130,246,0.4)]',
    badgeBg: 'bg-blue-50 text-blue-700 border-blue-200',
    statusColor: 'bg-blue-500',
    avatarType: 'scientist',
    accentHex: '#3b82f6',
    secondaryHex: '#1e3a8a',
  },
  'Tyler Shultz': {
    role: 'Assay R&D • Whistleblower',
    organization: 'Key Trial Witness',
    category: 'whistleblower',
    categoryLabel: 'Whistleblowers & Witnesses',
    gradient: 'from-rose-500 via-orange-600 to-amber-700',
    ringColor: 'ring-rose-500 shadow-[0_0_16px_rgba(244,63,94,0.5)]',
    badgeBg: 'bg-rose-50 text-rose-700 border-rose-200',
    statusColor: 'bg-rose-500',
    avatarType: 'whistleblower',
    accentHex: '#f43f5e',
    secondaryHex: '#9f1239',
  },
  'Christian Holmes': {
    role: 'Director • Clinical Operations',
    organization: 'Duke / Commercial Ops',
    category: 'executive',
    categoryLabel: 'Executive Leadership',
    gradient: 'from-sky-600 via-blue-800 to-slate-900',
    ringColor: 'ring-sky-500 shadow-[0_0_14px_rgba(14,165,233,0.4)]',
    badgeBg: 'bg-sky-50 text-sky-700 border-sky-200',
    statusColor: 'bg-sky-500',
    avatarType: 'exec_suit',
    accentHex: '#0ea5e9',
    secondaryHex: '#0c4a6e',
  },
  'Dr. Kingshuk Das': {
    role: 'CLIA Laboratory Director',
    organization: 'Regulatory Compliance',
    category: 'lab_regulatory',
    categoryLabel: 'Lab & Regulatory',
    gradient: 'from-amber-500 via-amber-700 to-slate-900',
    ringColor: 'ring-amber-500 shadow-[0_0_15px_rgba(245,158,11,0.45)]',
    badgeBg: 'bg-amber-50 text-amber-800 border-amber-300',
    statusColor: 'bg-amber-500',
    avatarType: 'lab_coat',
    accentHex: '#f59e0b',
    secondaryHex: '#78350f',
  },
  'Surekha Gangakhedkar': {
    role: 'VP • Assay Systems Manager',
    organization: 'Theranos Assay R&D',
    category: 'lab_regulatory',
    categoryLabel: 'Lab & Regulatory',
    gradient: 'from-purple-600 via-indigo-800 to-slate-900',
    ringColor: 'ring-purple-500 shadow-[0_0_14px_rgba(168,85,247,0.4)]',
    badgeBg: 'bg-purple-50 text-purple-700 border-purple-200',
    statusColor: 'bg-purple-500',
    avatarType: 'lab_coat',
    accentHex: '#a855f7',
    secondaryHex: '#581c87',
  },
  'Sharada Sivaraman': {
    role: 'Clinical Assay Scientist',
    organization: 'Validation Team',
    category: 'lab_regulatory',
    categoryLabel: 'Lab & Regulatory',
    gradient: 'from-pink-600 via-rose-800 to-slate-900',
    ringColor: 'ring-pink-500 shadow-[0_0_14px_rgba(236,72,153,0.4)]',
    badgeBg: 'bg-pink-50 text-pink-700 border-pink-200',
    statusColor: 'bg-pink-500',
    avatarType: 'lab_coat',
    accentHex: '#ec4899',
    secondaryHex: '#831843',
  },
  'Dr. Donald Tschirhart': {
    role: 'Interim CLIA Lab Director',
    organization: 'Normandy Lab Oversight',
    category: 'lab_regulatory',
    categoryLabel: 'Lab & Regulatory',
    gradient: 'from-orange-600 via-amber-800 to-slate-900',
    ringColor: 'ring-orange-500 shadow-[0_0_14px_rgba(249,115,22,0.4)]',
    badgeBg: 'bg-orange-50 text-orange-700 border-orange-200',
    statusColor: 'bg-orange-500',
    avatarType: 'lab_coat',
    accentHex: '#f97316',
    secondaryHex: '#7c2d12',
  },
  'Gary Frenzel': {
    role: 'VP • Device Hardware Eng',
    organization: 'Edison / miniLab Team',
    category: 'engineering',
    categoryLabel: 'Engineering & Assay Ops',
    gradient: 'from-slate-600 via-slate-800 to-zinc-900',
    ringColor: 'ring-slate-500 shadow-[0_0_14px_rgba(100,116,139,0.4)]',
    badgeBg: 'bg-slate-100 text-slate-700 border-slate-300',
    statusColor: 'bg-slate-500',
    avatarType: 'scientist',
    accentHex: '#64748b',
    secondaryHex: '#1e293b',
  },
  'Jeffrey Blickman': {
    role: 'Systems Design Engineer',
    organization: 'Hardware Engineering',
    category: 'engineering',
    categoryLabel: 'Engineering & Assay Ops',
    gradient: 'from-teal-600 via-cyan-800 to-slate-900',
    ringColor: 'ring-teal-500 shadow-[0_0_14px_rgba(20,184,166,0.4)]',
    badgeBg: 'bg-teal-50 text-teal-700 border-teal-200',
    statusColor: 'bg-teal-500',
    avatarType: 'scientist',
    accentHex: '#14b8a6',
    secondaryHex: '#115e59',
  },
  'Darren Crandall': {
    role: 'Manufacturing & Supply Ops',
    organization: 'Cartridge Production',
    category: 'engineering',
    categoryLabel: 'Engineering & Assay Ops',
    gradient: 'from-blue-500 via-sky-700 to-slate-900',
    ringColor: 'ring-sky-500 shadow-[0_0_14px_rgba(14,165,233,0.4)]',
    badgeBg: 'bg-sky-50 text-sky-700 border-sky-200',
    statusColor: 'bg-sky-500',
    avatarType: 'scientist',
    accentHex: '#0ea5e9',
    secondaryHex: '#0369a1',
  },
  'Aurelie Souppe': {
    role: 'Assay Development Scientist',
    organization: 'Immunoassay R&D',
    category: 'lab_regulatory',
    categoryLabel: 'Lab & Regulatory',
    gradient: 'from-rose-500 via-pink-700 to-slate-900',
    ringColor: 'ring-pink-500 shadow-[0_0_14px_rgba(236,72,153,0.4)]',
    badgeBg: 'bg-pink-50 text-pink-700 border-pink-200',
    statusColor: 'bg-pink-500',
    avatarType: 'lab_coat',
    accentHex: '#ec4899',
    secondaryHex: '#9d174d',
  },
  'Andrew Kim': {
    role: 'Research Associate',
    organization: 'Assay Operations',
    category: 'engineering',
    categoryLabel: 'Engineering & Assay Ops',
    gradient: 'from-indigo-500 via-blue-700 to-slate-900',
    ringColor: 'ring-indigo-500 shadow-[0_0_14px_rgba(99,102,241,0.4)]',
    badgeBg: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    statusColor: 'bg-indigo-500',
    avatarType: 'scientist',
    accentHex: '#6366f1',
    secondaryHex: '#3730a3',
  },
  'Sebastian Guelman': {
    role: 'Senior Staff Scientist',
    organization: 'Assay Validation',
    category: 'lab_regulatory',
    categoryLabel: 'Lab & Regulatory',
    gradient: 'from-emerald-600 via-green-800 to-slate-900',
    ringColor: 'ring-emerald-500 shadow-[0_0_14px_rgba(16,185,129,0.4)]',
    badgeBg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    statusColor: 'bg-emerald-500',
    avatarType: 'lab_coat',
    accentHex: '#10b981',
    secondaryHex: '#065f46',
  },
  'Alphonso Nguyen': {
    role: 'Laboratory Technician',
    organization: 'Clinical Operations',
    category: 'lab_regulatory',
    categoryLabel: 'Lab & Regulatory',
    gradient: 'from-cyan-600 via-blue-800 to-slate-900',
    ringColor: 'ring-cyan-500 shadow-[0_0_14px_rgba(6,182,212,0.4)]',
    badgeBg: 'bg-cyan-50 text-cyan-700 border-cyan-200',
    statusColor: 'bg-cyan-500',
    avatarType: 'lab_coat',
    accentHex: '#06b6d4',
    secondaryHex: '#155e75',
  },
  'Scott Marmer': {
    role: 'Product & Systems Lead',
    organization: 'Software & Devices',
    category: 'engineering',
    categoryLabel: 'Engineering & Assay Ops',
    gradient: 'from-violet-500 via-indigo-700 to-slate-900',
    ringColor: 'ring-violet-500 shadow-[0_0_14px_rgba(139,92,246,0.4)]',
    badgeBg: 'bg-violet-50 text-violet-700 border-violet-200',
    statusColor: 'bg-violet-500',
    avatarType: 'scientist',
    accentHex: '#8b5cf6',
    secondaryHex: '#4338ca',
  },
  'Dick M Kovacevich': {
    role: 'Board Member • Former Wells Fargo CEO',
    organization: 'Theranos Board',
    category: 'board_partner',
    categoryLabel: 'Board & Retail Partners',
    gradient: 'from-amber-600 via-yellow-800 to-slate-900',
    ringColor: 'ring-amber-500 shadow-[0_0_14px_rgba(245,158,11,0.4)]',
    badgeBg: 'bg-amber-50 text-amber-800 border-amber-200',
    statusColor: 'bg-amber-500',
    avatarType: 'board_vip',
    accentHex: '#f59e0b',
    secondaryHex: '#713f12',
  },
  'Gary Roughead': {
    role: 'Board Member • Ret. U.S. Navy Admiral',
    organization: 'Theranos Board',
    category: 'board_partner',
    categoryLabel: 'Board & Retail Partners',
    gradient: 'from-slate-700 via-blue-900 to-slate-950',
    ringColor: 'ring-blue-500 shadow-[0_0_14px_rgba(59,130,246,0.4)]',
    badgeBg: 'bg-blue-50 text-blue-800 border-blue-200',
    statusColor: 'bg-blue-500',
    avatarType: 'board_vip',
    accentHex: '#3b82f6',
    secondaryHex: '#1e3a8a',
  },
};

const FALLBACK_PALETTES = [
  {
    gradient: 'from-teal-600 via-emerald-800 to-slate-900',
    ringColor: 'ring-teal-500 shadow-[0_0_14px_rgba(20,184,166,0.4)]',
    badgeBg: 'bg-teal-50 text-teal-700 border-teal-200',
    statusColor: 'bg-teal-500',
    accentHex: '#14b8a6',
    secondaryHex: '#115e59',
  },
  {
    gradient: 'from-indigo-600 via-blue-800 to-slate-900',
    ringColor: 'ring-indigo-500 shadow-[0_0_14px_rgba(99,102,241,0.4)]',
    badgeBg: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    statusColor: 'bg-indigo-500',
    accentHex: '#6366f1',
    secondaryHex: '#312e81',
  },
  {
    gradient: 'from-rose-600 via-pink-800 to-slate-900',
    ringColor: 'ring-rose-500 shadow-[0_0_14px_rgba(244,63,94,0.4)]',
    badgeBg: 'bg-rose-50 text-rose-700 border-rose-200',
    statusColor: 'bg-rose-500',
    accentHex: '#f43f5e',
    secondaryHex: '#881337',
  },
  {
    gradient: 'from-amber-600 via-orange-800 to-slate-900',
    ringColor: 'ring-amber-500 shadow-[0_0_14px_rgba(245,158,11,0.4)]',
    badgeBg: 'bg-amber-50 text-amber-700 border-amber-200',
    statusColor: 'bg-amber-500',
    accentHex: '#f59e0b',
    secondaryHex: '#78350f',
  },
];

function computeInitials(name: string): string {
  const cleaned = name.replace(/^Dr\.\s+/i, '').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '??';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function computeShortName(name: string): string {
  if (name === 'Elizabeth Holmes') return 'Holmes';
  if (name === 'Sunny Balwani') return 'Balwani';
  if (name === 'Dr. Kingshuk Das') return 'Dr. Das';
  if (name === 'Dr. Donald Tschirhart') return 'Dr. Tschirhart';
  if (name === 'Dick M Kovacevich') return 'Kovacevich';
  if (name === 'Surekha Gangakhedkar') return 'Surekha G.';
  const cleaned = name.replace(/^Dr\.\s+/i, '').trim();
  const parts = cleaned.split(/\s+/);
  if (parts.length <= 1) return name;
  return `${parts[0]} ${parts[parts.length - 1][0]}.`;
}

export function getActorProfile(name: string): ActorProfileMeta {
  const known = KNOWN_PROFILES[name];
  const initials = computeInitials(name);
  const shortName = computeShortName(name);

  if (known) {
    return {
      name,
      shortName,
      initials,
      ...known,
    };
  }

  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const palette = FALLBACK_PALETTES[Math.abs(hash) % FALLBACK_PALETTES.length];

  return {
    name,
    shortName,
    initials,
    role: 'Trial Record Custodian',
    organization: 'Admitted Court Exhibit',
    category: 'engineering',
    categoryLabel: 'Trial Custodians',
    avatarType: 'default',
    ...palette,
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

const SIZE_MAP = {
  xs: {
    box: 'w-6 h-6',
    text: 'text-[9px]',
    dot: 'w-1.5 h-1.5 -bottom-0.5 -right-0.5 border',
    badge: 'text-[8px] px-1 -top-1 -right-1',
  },
  sm: {
    box: 'w-8 h-8',
    text: 'text-[10px]',
    dot: 'w-2 h-2 bottom-0 right-0 border-[1.5px]',
    badge: 'text-[9px] px-1 -top-1 -right-1',
  },
  md: {
    box: 'w-10 h-10',
    text: 'text-xs',
    dot: 'w-2.5 h-2.5 bottom-0 right-0 border-2',
    badge: 'text-[9px] px-1.5 py-0.2 -top-1 -right-1.5',
  },
  lg: {
    box: 'w-12 h-12',
    text: 'text-sm',
    dot: 'w-3 h-3 bottom-0 right-0 border-2',
    badge: 'text-[10px] px-1.5 py-0.5 -top-1 -right-1.5',
  },
  xl: {
    box: 'w-14 h-14',
    text: 'text-base',
    dot: 'w-3.5 h-3.5 bottom-0.5 right-0.5 border-2',
    badge: 'text-[10px] px-2 py-0.5 -top-1 -right-2',
  },
};

/**
 * Circular Account-Style Profile Avatar with bespoke vector portrait silhouettes & monogram badge.
 */
export const ActorAvatar: React.FC<ActorAvatarProps> = ({
  name,
  size = 'md',
  active = false,
  showStatusDot = true,
  badgeCount,
  className = '',
}) => {
  const profile = getActorProfile(name);
  const sz = SIZE_MAP[size];

  return (
    <div className={`relative inline-flex items-center justify-center select-none flex-shrink-0 ${className}`}>
      {/* Outer Profile Circle */}
      <div
        className={`${sz.box} rounded-full bg-gradient-to-br ${profile.gradient} relative overflow-hidden flex items-center justify-center transition-all duration-200 ${
          active
            ? `ring-2 ring-offset-2 ring-offset-white/90 ${profile.ringColor} scale-105`
            : 'ring-1 ring-white/80 shadow-sm group-hover:ring-2 group-hover:ring-slate-300'
        }`}
      >
        {/* Subtle Glass Specular Highlight */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 30% 22%, rgba(255,255,255,0.34) 0%, rgba(255,255,255,0.04) 48%, transparent 70%)',
          }}
        />

        {/* Stylized SVG Portrait Silhouette Backdrop */}
        <svg
          viewBox="0 0 64 64"
          className="absolute inset-0 w-full h-full opacity-35 pointer-events-none"
          fill="none"
        >
          {/* Head & Shoulders Base Silhouette */}
          <circle cx="32" cy="23" r="10.5" fill="white" fillOpacity="0.55" />
          {profile.avatarType === 'turtleneck' ? (
            <>
              {/* High Black Turtleneck Collar & Shoulders */}
              <path
                d="M12 58C12 45 20 39 32 39C44 39 52 45 52 58"
                fill="white"
                fillOpacity="0.45"
              />
              <rect x="26" y="32" width="12" height="9" rx="2" fill="white" fillOpacity="0.75" />
            </>
          ) : profile.avatarType === 'lab_coat' ? (
            <>
              {/* Clinical Lab Coat Lapels */}
              <path
                d="M11 58C11 44 19 38 32 38C45 38 53 44 53 58"
                fill="white"
                fillOpacity="0.65"
              />
              <path d="M25 38L32 52L39 38" stroke="currentColor" strokeWidth="2.5" className="text-slate-900/50" />
            </>
          ) : profile.avatarType === 'whistleblower' ? (
            <>
              {/* Shield / Broadcast Rings */}
              <path
                d="M12 58C12 45 20 39 32 39C44 39 52 45 52 58"
                fill="white"
                fillOpacity="0.55"
              />
              <circle cx="32" cy="23" r="15" stroke="white" strokeOpacity="0.45" strokeWidth="1.5" strokeDasharray="3 3" />
            </>
          ) : profile.avatarType === 'exec_suit' || profile.avatarType === 'board_vip' ? (
            <>
              {/* Executive Suit & Tie */}
              <path
                d="M11 58C11 44 19 38 32 38C45 38 53 44 53 58"
                fill="white"
                fillOpacity="0.5"
              />
              <path d="M32 39L29 51L32 55L35 51L32 39Z" fill="white" fillOpacity="0.85" />
            </>
          ) : (
            <path
              d="M12 58C12 45 20 39 32 39C44 39 52 45 52 58"
              fill="white"
              fillOpacity="0.45"
            />
          )}
        </svg>

        {/* Crisp Initials Monogram */}
        <span
          className={`relative z-10 font-bold tracking-tight text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)] mono ${sz.text}`}
        >
          {profile.initials}
        </span>
      </div>

      {/* Optional Account Status Indicator Dot */}
      {showStatusDot && (
        <span
          className={`absolute rounded-full border-white ${sz.dot} ${
            active ? 'bg-emerald-400 animate-pulse' : profile.statusColor
          }`}
        />
      )}

      {/* Optional Count Pill Badge */}
      {typeof badgeCount === 'number' && (
        <span
          className={`absolute rounded-full font-semibold mono leading-none shadow-xs border ${
            active
              ? 'bg-slate-900 text-white border-white'
              : 'bg-white/95 text-slate-700 border-slate-200/90'
          } ${sz.badge}`}
        >
          {badgeCount > 999 ? `${(badgeCount / 1000).toFixed(1)}k` : badgeCount}
        </span>
      )}
    </div>
  );
};
