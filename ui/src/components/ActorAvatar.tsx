import React, { useState } from 'react';
import { KNOWN_ACTORS, getActorProfile, type ActorProfileMeta } from '../utils/actorProfiles';

export { KNOWN_ACTORS, getActorProfile };
export type { ActorProfileMeta };

interface ActorAvatarProps {
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  active?: boolean;
  showStatusDot?: boolean;
  className?: string;
}

const SIZE_STYLES = {
  xs: {
    box: 'w-6 h-6 min-w-[24px] max-w-[24px] min-h-[24px] max-h-[24px]',
    text: 'text-[9px]',
    ring: 'ring-2 ring-white dark:ring-slate-900',
    dot: 'w-1.5 h-1.5',
  },
  sm: {
    box: 'w-8 h-8 min-w-[32px] max-w-[32px] min-h-[32px] max-h-[32px]',
    text: 'text-[11px]',
    ring: 'ring-2 ring-white dark:ring-slate-900',
    dot: 'w-2 h-2',
  },
  md: {
    box: 'w-10 h-10 min-w-[40px] max-w-[40px] min-h-[40px] max-h-[40px]',
    text: 'text-xs',
    ring: 'ring-2 ring-white dark:ring-slate-900',
    dot: 'w-2.5 h-2.5',
  },
  lg: {
    box: 'w-12 h-12 min-w-[48px] max-w-[48px] min-h-[48px] max-h-[48px]',
    text: 'text-sm',
    ring: 'ring-2 ring-white dark:ring-slate-900',
    dot: 'w-3 h-3',
  },
  xl: {
    box: 'w-14 h-14 min-w-[56px] max-w-[56px] min-h-[56px] max-h-[56px]',
    text: 'text-base',
    ring: 'ring-2 ring-white dark:ring-slate-900',
    dot: 'w-3.5 h-3.5',
  },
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

  const hasPhoto = Boolean(profile.photo) && !imgError;

  return (
    <div
      className={`relative flex items-center justify-center shrink-0 flex-shrink-0 select-none aspect-square isolate ${sz.box} ${className}`}
    >
      <div
        className={`w-full h-full aspect-square rounded-full relative overflow-hidden flex items-center justify-center transition-all duration-150 box-border shrink-0 ${
          active
            ? 'ring-2 ring-slate-900 dark:ring-white ring-offset-2 ring-offset-white dark:ring-offset-slate-950 shadow-md scale-105 z-10'
            : `${sz.ring} shadow-sm hover:scale-105`
        } ${hasPhoto ? 'bg-slate-100 dark:bg-slate-800' : `bg-gradient-to-br ${profile.gradient}`}`}
      >
        {hasPhoto ? (
          <img
            src={profile.photo}
            alt={profile.name}
            onError={() => setImgError(true)}
            className="w-full h-full aspect-square rounded-full object-cover object-center select-none block shrink-0"
            loading="eager"
            decoding="async"
          />
        ) : (
          <span
            className={`flex items-center justify-center w-full h-full font-semibold text-white tracking-tight mono ${sz.text} select-none drop-shadow-sm leading-none text-center`}
          >
            {profile.initials}
          </span>
        )}
      </div>

      {showStatusDot && (
        <span
          className={`absolute bottom-0 right-0 rounded-full border border-white dark:border-slate-900 bg-emerald-500 ${sz.dot}`}
        />
      )}
    </div>
  );
};

