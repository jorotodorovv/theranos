import React, { useState, useEffect, useMemo } from 'react';
import { ChevronDown } from 'lucide-react';
import { ActorAvatar, getActorProfile } from './ActorAvatar';
import { hasSpecificActorWiki } from '../utils/actorWikiData';

export const ChevronDownIcon: React.FC<{ size?: number; color?: string; className?: string; style?: React.CSSProperties }> = ({
  size = 14,
  color = 'currentColor',
  className,
  style,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    style={{ flexShrink: 0, ...style }}
  >
    <path d="m6 9 6 6 6-6" />
  </svg>
);

export const ActorAvatarCircle: React.FC<{ name: string; size?: number; style?: React.CSSProperties }> = ({
  name,
  size = 22,
  style,
}) => {
  const profile = getActorProfile(name);
  const initials = profile.initials || name.slice(0, 2).toUpperCase();
  const colors = ['#4338ca', '#0369a1', '#b45309', '#047857', '#6d28d9', '#be123c'];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  const color = colors[Math.abs(hash) % colors.length];

  return (
    <div
      style={{
        width: `${size}px`,
        height: `${size}px`,
        minWidth: `${size}px`,
        minHeight: `${size}px`,
        borderRadius: '9999px',
        backgroundColor: color,
        border: '2px solid #18181b',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: '#ffffff',
        fontSize: size <= 24 ? '9px' : '11px',
        fontWeight: 700,
        fontFamily: 'sans-serif',
        flexShrink: 0,
        ...style,
      }}
    >
      {initials}
    </div>
  );
};

export interface InvolvedCustodiansViewProps {
  from: string;
  recipients?: string[];
  isOpen?: boolean;
  isOg?: boolean;
  className?: string;
  style?: React.CSSProperties;
  onToggle?: () => void;
  onOpenActorWiki?: (actorName: string) => void;
}

export const InvolvedCustodiansView: React.FC<InvolvedCustodiansViewProps> = ({
  from,
  recipients = [],
  isOpen = false,
  isOg = false,
  className = '',
  style = {},
  onToggle,
  onOpenActorWiki,
}) => {
  const senderProfile = getActorProfile(from);
  const cleanRecipients = (recipients || []).filter((r): r is string => Boolean(r && r.trim()));
  const uniqueActors: string[] = [];
  if (from && from.trim()) {
    uniqueActors.push(from.trim());
  }
  for (const r of cleanRecipients) {
    if (!uniqueActors.includes(r)) {
      uniqueActors.push(r);
    }
  }

  const totalCount = uniqueActors.length || 1;

  const containerStyle: React.CSSProperties = {
    backgroundColor: '#18181b',
    border: '1px solid #27272a',
    borderRadius: '16px',
    padding: '14px 20px',
    display: 'flex',
    flexDirection: 'column',
    gap: '10px',
    boxSizing: 'border-box',
    color: '#f4f4f5',
    ...style,
  };

  // CLOSED STATE VERSION (Matches Image 3)
  if (!isOpen) {
    return (
      <div
        data-testid="involved-custodians-closed"
        onClick={() => onToggle?.()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onToggle?.();
          }
        }}
        role="button"
        tabIndex={0}
        aria-expanded={false}
        aria-label="Expand Involved Custodians & Witnesses"
        className={`glass-card rounded-2xl border border-white/90 dark:border-zinc-800 p-4 sm:p-4.5 mb-5 transition-all cursor-pointer hover:border-slate-300 dark:hover:border-zinc-700 shadow-xs group select-none ${className}`}
        style={isOg ? containerStyle : undefined}
      >
        {/* Header Row */}
        <div
          className="flex items-center justify-between gap-3"
          style={isOg ? { display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' } : undefined}
        >
          <div
            className="flex items-center gap-2 min-w-0"
            style={isOg ? { display: 'flex', alignItems: 'center', gap: '8px' } : undefined}
          >
            <span
              className="text-xs mono text-slate-500 dark:text-zinc-400 uppercase tracking-wider font-bold truncate"
              style={isOg ? { fontSize: '11px', fontFamily: 'monospace', color: '#71717a', fontWeight: 700 } : undefined}
            >
              INVOLVED CUSTODIANS & WITNESSES
            </span>
            <span
              className="text-[10px] mono font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 border border-slate-200/80 dark:border-zinc-700 shrink-0"
              style={isOg ? { backgroundColor: '#27272a', border: '1px solid #3f3f46', color: '#d4d4d8', borderRadius: '9999px', padding: '1px 6px', fontSize: '10px', fontFamily: 'monospace' } : undefined}
            >
              {totalCount}
            </span>
          </div>

          <div
            className="flex items-center gap-2 shrink-0"
            style={isOg ? { display: 'flex', alignItems: 'center', gap: '6px' } : undefined}
          >
            <div
              className="flex items-center -space-x-1.5 shrink-0"
              style={isOg ? { display: 'flex', alignItems: 'center' } : undefined}
            >
              {isOg ? (
                <>
                  {uniqueActors.slice(0, 3).map((actor, idx) => (
                    <ActorAvatarCircle
                      key={`${actor}_${idx}`}
                      name={actor}
                      size={22}
                      style={{ marginLeft: idx === 0 ? 0 : '-6px' }}
                    />
                  ))}
                  {uniqueActors.length > 3 && (
                    <div
                      style={{
                        width: '22px',
                        height: '22px',
                        minWidth: '22px',
                        minHeight: '22px',
                        borderRadius: '9999px',
                        backgroundColor: '#27272a',
                        border: '2px solid #18181b',
                        marginLeft: '-6px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '9px',
                        fontWeight: 700,
                        color: '#fff',
                        fontFamily: 'sans-serif',
                      }}
                    >
                      {`+${uniqueActors.length - 3}`}
                    </div>
                  )}
                </>
              ) : (
                <>
                  {uniqueActors.slice(0, 3).map((actor, idx) => {
                    const canOpenWiki = Boolean(onOpenActorWiki && hasSpecificActorWiki(actor));
                    return (
                      <ActorAvatar
                        key={`${actor}_${idx}`}
                        name={actor}
                        size="xs"
                        active={false}
                        onClick={
                          canOpenWiki
                            ? (e) => {
                                e.stopPropagation();
                                onOpenActorWiki?.(actor);
                              }
                            : undefined
                        }
                      />
                    );
                  })}
                  {uniqueActors.length > 3 && (
                    <span className="w-6 h-6 rounded-full bg-slate-800 text-[10px] text-white flex items-center justify-center font-bold ring-2 ring-white dark:ring-zinc-900 shrink-0">
                      {`+${uniqueActors.length - 3}`}
                    </span>
                  )}
                </>
              )}
            </div>
            <span
              className="text-[11px] mono text-slate-500 dark:text-zinc-400 group-hover:text-slate-800 dark:group-hover:text-zinc-200 flex items-center gap-1 font-semibold transition-colors"
              style={isOg ? { fontSize: '10px', fontFamily: 'monospace', color: '#71717a', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' } : undefined}
            >
              <span className={isOg ? '' : 'hidden sm:inline'}>EXPAND</span>
              {isOg ? (
                <ChevronDownIcon size={13} color="#71717a" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 group-hover:text-slate-700 dark:group-hover:text-zinc-300 transition-transform duration-200" />
              )}
            </span>
          </div>
        </div>

        {/* Compact Summary Row */}
        <div
          className="pt-2.5 mt-2.5 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between gap-2 text-xs"
          style={isOg ? { display: 'flex', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: '8px', borderTop: '1px solid #27272a', fontSize: '11px', width: '100%' } : undefined}
        >
          <div
            className="flex items-center gap-2 min-w-0 truncate"
            style={isOg ? { display: 'flex', flexDirection: 'row', alignItems: 'center', gap: '5px', color: '#a1a1aa', flex: 1, minWidth: 0, overflow: 'hidden' } : undefined}
          >
            <span
              className="text-[10px] mono text-slate-400 dark:text-zinc-500 font-semibold shrink-0 uppercase"
              style={isOg ? { color: '#71717a', fontFamily: 'monospace', fontSize: '10px', whiteSpace: 'nowrap', flexShrink: 0 } : undefined}
            >
              FROM:
            </span>
            <span
              className="font-semibold text-slate-800 dark:text-zinc-200 truncate"
              style={isOg ? { color: '#f4f4f5', fontWeight: 600, whiteSpace: 'nowrap', flexShrink: 0 } : undefined}
            >
              {senderProfile.name}
            </span>
            {cleanRecipients.length > 0 ? (
              <>
                <span className="text-slate-300 dark:text-zinc-600 shrink-0" style={isOg ? { color: '#71717a' } : undefined}>•</span>
                <span
                  className="text-[10px] mono text-slate-400 dark:text-zinc-500 font-semibold shrink-0 uppercase"
                  style={isOg ? { color: '#71717a', fontFamily: 'monospace', fontSize: '10.5px' } : undefined}
                >
                  {`TO (${cleanRecipients.length}):`}
                </span>
                <span
                  className="truncate text-slate-600 dark:text-zinc-400"
                  style={isOg ? { color: '#d4d4d8', maxWidth: '170px', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' } : undefined}
                >
                  {isOg
                    ? (cleanRecipients.length === 1
                        ? getActorProfile(cleanRecipients[0]).name
                        : `${getActorProfile(cleanRecipients[0]).name}, ${getActorProfile(cleanRecipients[1]).name}...`)
                    : cleanRecipients
                        .map((r) => getActorProfile(r).name)
                        .join(', ')}
                </span>
              </>
            ) : (
              <span
                className="text-[11px] mono text-slate-400 dark:text-zinc-500 truncate"
                style={isOg ? { color: '#a1a1aa', fontFamily: 'monospace' } : undefined}
              >
                ({senderProfile.role})
              </span>
            )}
          </div>

          <span
            className="text-[11px] mono text-indigo-600 dark:text-indigo-400 group-hover:text-indigo-700 dark:group-hover:text-indigo-300 font-semibold shrink-0"
            style={isOg ? { color: '#818cf8', fontSize: '10px', fontWeight: 600, whiteSpace: 'nowrap', flexShrink: 0, marginLeft: '8px' } : undefined}
          >
            Show cards &rarr;
          </span>
        </div>
      </div>
    );
  }

  // OPENED STATE VERSION
  return (
    <div
      data-testid="involved-custodians-opened"
      role="region"
      aria-label="Involved Custodians & Witnesses"
      className={`glass-card rounded-2xl p-4 sm:p-5 mb-5 space-y-4 border border-white/90 dark:border-zinc-800 shadow-xs transition-all ${className}`}
      style={isOg ? containerStyle : undefined}
    >
      {/* Header Row with Collapse Button */}
      <button
        type="button"
        onClick={() => onToggle?.()}
        className="w-full flex items-center justify-between gap-3 text-left group cursor-pointer focus:outline-hidden pb-2.5 border-b border-slate-100 dark:border-zinc-800"
        aria-expanded={true}
        aria-label="Collapse Involved Custodians & Witnesses"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs mono text-slate-500 dark:text-zinc-400 uppercase tracking-wider font-bold truncate">
            INVOLVED CUSTODIANS & WITNESSES
          </span>
          <span className="text-[10px] mono font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 border border-slate-200/80 dark:border-zinc-700 shrink-0">
            {totalCount}
          </span>
        </div>

        <span className="text-[11px] mono text-slate-500 group-hover:text-slate-800 flex items-center gap-1 font-semibold shrink-0 transition-colors">
          <span className="hidden sm:inline">COLLAPSE</span>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 group-hover:text-slate-700 dark:group-hover:text-zinc-300 transition-transform duration-200 rotate-180" />
        </span>
      </button>

      {/* Primary Sender Profile Card */}
      <div className="space-y-1.5">
        <span className="text-[11px] mono text-slate-500 dark:text-zinc-400 font-semibold">
          FROM / PRIMARY:
        </span>
        {(() => {
          const canOpenSenderWiki = Boolean(onOpenActorWiki && hasSpecificActorWiki(from));
          return (
            <div
              {...(canOpenSenderWiki
                ? {
                    role: 'button',
                    tabIndex: 0,
                    onClick: () => onOpenActorWiki?.(from),
                    onKeyDown: (e: React.KeyboardEvent) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onOpenActorWiki?.(from);
                      }
                    },
                    'aria-label': `View ${senderProfile.name}'s historical dossier & trial wiki`,
                    title: `View ${senderProfile.name}'s historical dossier & trial wiki`,
                  }
                : {})}
              className={`flex items-center gap-3.5 p-3.5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 shadow-xs transition-all duration-150 ${
                canOpenSenderWiki
                  ? 'cursor-pointer hover:border-indigo-300 dark:hover:border-indigo-600/70 hover:shadow-md hover:bg-indigo-50/30 dark:hover:bg-indigo-950/30 group/profile-card focus:outline-hidden focus-visible:ring-2 focus-visible:ring-indigo-500'
                  : 'cursor-default'
              }`}
            >
              <ActorAvatar
                name={from}
                size="md"
                clickable={canOpenSenderWiki}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={`text-sm sm:text-base font-bold text-slate-900 dark:text-zinc-100 leading-tight transition-colors ${
                      canOpenSenderWiki ? 'group-hover/profile-card:text-indigo-600 dark:group-hover/profile-card:text-indigo-400' : ''
                    }`}
                  >
                    {senderProfile.name}
                  </div>
                  {canOpenSenderWiki && (
                    <span
                      className="text-[10px] mono text-indigo-600 dark:text-indigo-400 group-hover/profile-card:text-indigo-700 dark:group-hover/profile-card:text-indigo-300 font-semibold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200/60 dark:border-indigo-900/60 shrink-0 transition-colors"
                    >
                      Wiki &rarr;
                    </span>
                  )}
                </div>
                <div className="text-xs font-medium text-slate-700 dark:text-zinc-300 leading-snug mt-0.5">
                  {senderProfile.role}
                </div>
                <div className="text-[11px] mono text-slate-500 dark:text-zinc-400 leading-none mt-1">
                  {senderProfile.organization}
                </div>
              </div>
            </div>
          );
        })()}
      </div>

      {/* Recipients Profile Cards */}
      {cleanRecipients.length > 0 && (
        <div className="space-y-1.5 pt-1">
          <span className="text-[11px] mono text-slate-500 dark:text-zinc-400 font-semibold">
            {`TO / PARTICIPANTS (${cleanRecipients.length}):`}
          </span>
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {cleanRecipients.map((rec, idx) => {
              const prof = getActorProfile(rec);
              const canOpenRecWiki = Boolean(onOpenActorWiki && hasSpecificActorWiki(rec));
              return (
                <div
                  key={`${rec}_${idx}`}
                  {...(canOpenRecWiki
                    ? {
                        role: 'button',
                        tabIndex: 0,
                        onClick: () => onOpenActorWiki?.(rec),
                        onKeyDown: (e: React.KeyboardEvent) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onOpenActorWiki?.(rec);
                          }
                        },
                        'aria-label': `View ${prof.name}'s historical dossier & trial wiki`,
                        title: `View ${prof.name}'s historical dossier & trial wiki`,
                      }
                    : {})}
                  className={`flex items-center gap-3.5 p-3 sm:p-3.5 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 shadow-xs transition-all duration-150 ${
                    canOpenRecWiki
                      ? 'cursor-pointer hover:border-indigo-300 dark:hover:border-indigo-600/70 hover:shadow-md hover:bg-indigo-50/25 dark:hover:bg-indigo-950/25 group/profile-card focus:outline-hidden focus-visible:ring-2 focus-visible:ring-indigo-500'
                      : 'cursor-default'
                  }`}
                >
                  <ActorAvatar
                    name={rec}
                    size="md"
                    clickable={canOpenRecWiki}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div
                        className={`text-sm font-bold text-slate-900 dark:text-zinc-100 leading-tight transition-colors ${
                          canOpenRecWiki ? 'group-hover/profile-card:text-indigo-600 dark:group-hover/profile-card:text-indigo-400' : ''
                        }`}
                      >
                        {prof.name}
                      </div>
                      {canOpenRecWiki && (
                        <span
                          className="text-[10px] mono text-indigo-600 dark:text-indigo-400 group-hover/profile-card:text-indigo-700 dark:group-hover/profile-card:text-indigo-300 font-semibold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200/60 dark:border-indigo-900/60 shrink-0 transition-colors"
                        >
                          Wiki &rarr;
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-medium text-slate-600 dark:text-zinc-300 leading-snug mt-0.5">
                      {prof.role}
                    </div>
                    <div className="text-[11px] mono text-slate-400 dark:text-zinc-500 leading-none mt-1">
                      {prof.organization}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export type InvolvedCustodiansCardProps = Omit<InvolvedCustodiansViewProps, 'isOpen' | 'onToggle'> & {
  onToggle?: (isOpen: boolean) => void;
  defaultOpen?: boolean;
};

/**
 * Collapsible Involved Custodians & Witnesses card for forensic exhibit inspector.
 * Renders in a compact closed version by default, expandable to full dossier cards.
 */
export const InvolvedCustodiansCard: React.FC<InvolvedCustodiansCardProps> = ({
  defaultOpen = false,
  onToggle,
  ...props
}) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  useEffect(() => {
    setIsOpen(defaultOpen);
  }, [props.from, props.recipients, defaultOpen]);

  const handleToggle = () => {
    setIsOpen((prev) => {
      const next = !prev;
      onToggle?.(next);
      return next;
    });
  };

  return <InvolvedCustodiansView {...props} isOpen={isOpen} onToggle={handleToggle} />;
};
