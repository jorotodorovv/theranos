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
  onClick?: (e: React.MouseEvent) => void;
  clickable?: boolean;
  title?: string;
}

const SIZE_STYLES = {
  xs: {
    box: 'w-6 h-6 min-w-[24px] max-w-[24px] min-h-[24px] max-h-[24px]',
    text: 'text-[9px]',
    ring: 'ring-2 ring-white dark:ring-[#17181e]',
    dot: 'w-1.5 h-1.5',
  },
  sm: {
    box: 'w-8 h-8 min-w-[32px] max-w-[32px] min-h-[32px] max-h-[32px]',
    text: 'text-[11px]',
    ring: 'ring-2 ring-white dark:ring-[#17181e]',
    dot: 'w-2 h-2',
  },
  md: {
    box: 'w-10 h-10 min-w-[40px] max-w-[40px] min-h-[40px] max-h-[40px]',
    text: 'text-xs',
    ring: 'ring-2 ring-white dark:ring-[#17181e]',
    dot: 'w-2.5 h-2.5',
  },
  lg: {
    box: 'w-12 h-12 min-w-[48px] max-w-[48px] min-h-[48px] max-h-[48px]',
    text: 'text-sm',
    ring: 'ring-2 ring-white dark:ring-[#17181e]',
    dot: 'w-3 h-3',
  },
  xl: {
    box: 'w-14 h-14 min-w-[56px] max-w-[56px] min-h-[56px] max-h-[56px]',
    text: 'text-base',
    ring: 'ring-2 ring-white dark:ring-[#17181e]',
    dot: 'w-3.5 h-3.5',
  },
};

/**
 * Clean circular profile avatar with matching circle sizing, border, and aspect ratio.
 * Perfectly aligns inside flex rows whether rendering a photo or initials.
 * Supports interactive clicks to navigate to the actor's history wiki.
 */
const ActorAvatarImpl: React.FC<ActorAvatarProps> = ({
  name,
  size = 'md',
  active = false,
  showStatusDot = false,
  className = '',
  onClick,
  clickable,
  title,
}) => {
  const profile = getActorProfile(name);
  const sz = SIZE_STYLES[size];
  const [imgError, setImgError] = useState(false);

  const hasPhoto = Boolean(profile.photo) && !imgError;
  const isInteractive = Boolean(onClick || clickable);
  const hoverTooltip = title || (isInteractive ? `View ${profile.name}'s history & trial wiki` : undefined);

  return (
    <div
      onClick={
        onClick
          ? (e) => {
              e.stopPropagation();
              onClick(e);
            }
          : undefined
      }
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                e.stopPropagation();
                onClick(e as unknown as React.MouseEvent);
              }
            }
          : undefined
      }
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-label={hoverTooltip}
      title={hoverTooltip}
      className={`relative flex items-center justify-center shrink-0 flex-shrink-0 select-none aspect-square isolate ${sz.box} ${
        isInteractive ? 'cursor-pointer group/avatar focus:outline-hidden' : ''
      } ${className}`}
    >
      <div
        className={`w-full h-full aspect-square rounded-full relative overflow-hidden flex items-center justify-center transition-[transform,box-shadow] duration-150 box-border shrink-0 ${
          active
            ? 'ring-2 ring-slate-900 dark:ring-white ring-offset-2 ring-offset-white dark:ring-offset-[#09090c] shadow-md scale-105 z-10'
            : isInteractive
            ? `${sz.ring} shadow-sm group-hover/avatar:scale-110 group-hover/avatar:ring-2 group-hover/avatar:ring-indigo-500 dark:group-hover/avatar:ring-sky-400 group-hover/avatar:shadow-md group-hover/profile-card:scale-105 group-hover/profile-card:ring-2 group-hover/profile-card:ring-indigo-500 dark:group-hover/profile-card:ring-sky-400 group-hover/speaker:ring-2 group-hover/speaker:ring-indigo-500 dark:group-hover/speaker:ring-sky-400 group-hover/chat-header:ring-2 group-hover/chat-header:ring-indigo-500 dark:group-hover/chat-header:ring-sky-400`
            : `${sz.ring} shadow-sm hover:scale-105`
        } ${hasPhoto ? 'bg-slate-100 dark:bg-zinc-800' : `bg-gradient-to-br ${profile.gradient}`}`}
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
          className={`absolute bottom-0 right-0 rounded-full border border-white dark:border-zinc-900 bg-emerald-500 ${sz.dot}`}
        />
      )}
    </div>
  );
};

export const ActorAvatar = React.memo(ActorAvatarImpl);
