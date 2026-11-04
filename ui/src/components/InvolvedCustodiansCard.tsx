import React, { useState, useEffect, useMemo } from 'react';
import { ChevronDown } from 'lucide-react';
import { ActorAvatar, getActorProfile } from './ActorAvatar';
import { hasSpecificActorWiki } from '../utils/actorWikiData';

// Pure SVG Icon compatible with both React DOM and Satori (no React hooks / context)
export const ChevronDownIcon: React.FC<{ size?: number; color?: string; style?: React.CSSProperties }> = ({
  size = 14,
  color = 'currentColor',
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
    style={{ flexShrink: 0, ...style }}
  >
    <path d="m6 9 6 6 6-6" />
  </svg>
);

export const ActorAvatarCircle: React.FC<{
  name: string;
  size?: number;
  borderColor?: string;
  style?: React.CSSProperties;
}> = ({
  name = 'Unknown',
  size = 22,
  borderColor = '#18181b',
  style,
}) => {
  const safeName = name || 'Unknown';
  const profile = getActorProfile(safeName);
  const initials = profile.initials || safeName.slice(0, 2).toUpperCase();
  const colors = ['#4338ca', '#0369a1', '#b45309', '#047857', '#6d28d9', '#be123c'];
  let hash = 0;
  for (let i = 0; i < safeName.length; i++) hash = safeName.charCodeAt(i) + ((hash << 5) - hash);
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
        border: `2px solid ${borderColor}`,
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

export interface InvolvedCustodiansCardProps {
  from: string;
  recipients?: string[];
  defaultOpen?: boolean;
  className?: string;
  onToggle?: (isOpen: boolean) => void;
  onOpenActorWiki?: (actorName: string) => void;
}

export interface InvolvedCustodiansViewProps {
  from: string;
  recipients?: string[] | string;
  isOpen?: boolean;
  isOg?: boolean;
  theme?: 'light' | 'dark';
  className?: string;
  style?: React.CSSProperties;
  onToggle?: () => void;
  onOpenActorWiki?: (actorName: string) => void;
}

/**
 * OG / Satori view for Involved Custodians.
 */
function InvolvedCustodiansOgView({
  from = 'Elizabeth Holmes',
  recipients = [],
  theme = 'dark',
  style = {},
}: InvolvedCustodiansViewProps) {
  const isDark = theme !== 'light';
  const safeFrom = from || 'Elizabeth Holmes';

  const rawList: string[] = Array.isArray(recipients)
    ? recipients.flatMap((r) => (typeof r === 'string' ? r.split(/[;,]/) : []))
    : typeof recipients === 'string'
    ? (recipients as string).split(/[;,]/)
    : [];

  const cleanRecipients = rawList
    .map((r) => (typeof r === 'string' ? r.trim() : ''))
    .filter(Boolean)
    .filter((r) => r !== safeFrom && r !== 'All');

  const uniqueActors = [safeFrom, ...cleanRecipients].filter(
    (actor, idx, arr) => arr.indexOf(actor) === idx
  );

  const containerStyle: React.CSSProperties = {
    backgroundColor: isDark ? '#18181b' : '#ffffff',
    border: isDark ? '1px solid #27272a' : '1px solid #e2e8f0',
    borderRadius: '16px',
    padding: '16px 20px',
    display: 'flex',
    flexDirection: 'column',
    boxSizing: 'border-box',
    color: isDark ? '#f4f4f5' : '#0f172a',
    gap: '12px',
    ...style,
  };

  const avatarBorderColor = isDark ? '#18181b' : '#ffffff';

  return (
    <div style={containerStyle}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          paddingBottom: '10px',
          borderBottom: isDark ? '1px solid #27272a' : '1px solid #e2e8f0',
          width: '100%',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span
            style={{
              fontSize: '11px',
              fontFamily: 'monospace',
              color: isDark ? '#71717a' : '#64748b',
              fontWeight: 700,
              letterSpacing: '0.05em',
            }}
          >
            INVOLVED CUSTODIANS &amp; WITNESSES
          </span>
          <span
            style={{
              backgroundColor: isDark ? '#27272a' : '#f1f5f9',
              border: isDark ? '1px solid #3f3f46' : '1px solid #cbd5e1',
              color: isDark ? '#d4d4d8' : '#334155',
              borderRadius: '9999px',
              padding: '1px 6px',
              fontSize: '10px',
              fontFamily: 'monospace',
              fontWeight: 600,
            }}
          >
            {uniqueActors.length}
          </span>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {uniqueActors.slice(0, 3).map((actor, idx) => {
          const profile = getActorProfile(actor);
          return (
            <div
              key={`${actor}_${idx}`}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                backgroundColor: isDark ? '#09090b' : '#f8fafc',
                border: isDark ? '1px solid #27272a' : '1px solid #e2e8f0',
                borderRadius: '10px',
                padding: '8px 12px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ActorAvatarCircle name={actor} size={24} borderColor={avatarBorderColor} />
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <span style={{ color: isDark ? '#f4f4f5' : '#0f172a', fontWeight: 600, fontSize: '12px' }}>
                    {profile.name}
                  </span>
                  <span style={{ color: isDark ? '#71717a' : '#64748b', fontSize: '10px' }}>
                    {profile.role}
                  </span>
                </div>
              </div>
              <span style={{ color: isDark ? '#71717a' : '#64748b', fontSize: '10px', fontFamily: 'monospace' }}>
                {actor === safeFrom ? 'Sender' : 'Recipient'}
              </span>
            </div>
          );
        })}
        {uniqueActors.length > 3 && (
          <div style={{ display: 'flex', justifyContent: 'center', fontSize: '10.5px', color: isDark ? '#71717a' : '#64748b', fontFamily: 'monospace' }}>
            +{uniqueActors.length - 3} additional custodians in evidence chain
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Universal Involved Custodians component: renders Satori view for OG,
 * and full interactive DOM view for regular browser UI.
 */
export const InvolvedCustodiansView: React.FC<InvolvedCustodiansViewProps> = (props) => {
  if (props.isOg) {
    return <InvolvedCustodiansOgView {...props} />;
  }

  const normalizedRecipients: string[] = Array.isArray(props.recipients)
    ? props.recipients
    : typeof props.recipients === 'string'
    ? props.recipients.split(/[;,]/).map((s) => s.trim()).filter(Boolean)
    : [];

  return (
    <InvolvedCustodiansCard
      from={props.from}
      recipients={normalizedRecipients}
      defaultOpen={props.isOpen}
      className={props.className}
      onToggle={props.onToggle}
      onOpenActorWiki={props.onOpenActorWiki}
    />
  );
};

/**
 * Collapsible Involved Custodians & Witnesses card for forensic exhibit inspector.
 * Renders in a compact closed version by default, expandable to full dossier cards.
 * Clicking any actor's profile picture opens their dedicated historical wiki page.
 */
export const InvolvedCustodiansCard: React.FC<InvolvedCustodiansCardProps> = ({
  from,
  recipients = [],
  defaultOpen = false,
  className = '',
  onToggle,
  onOpenActorWiki,
}) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  // Synchronize state when exhibit custodians change, ensuring it renders closed initially
  useEffect(() => {
    setIsOpen(defaultOpen);
  }, [from, recipients, defaultOpen]);

  const toggle = () => {
    setIsOpen((prev) => {
      const next = !prev;
      onToggle?.(next);
      return next;
    });
  };

  const senderProfile = useMemo(() => getActorProfile(from), [from]);

  const cleanRecipients = useMemo(() => {
    return (recipients || []).filter((r): r is string => Boolean(r && r.trim()));
  }, [recipients]);

  const uniqueActors = useMemo(() => {
    const list: string[] = [];
    if (from && from.trim()) {
      list.push(from.trim());
    }
    for (const r of cleanRecipients) {
      if (!list.includes(r)) {
        list.push(r);
      }
    }
    return list;
  }, [from, cleanRecipients]);

  const totalCount = uniqueActors.length || 1;

  // CLOSED STATE VERSION
  if (!isOpen) {
    return (
      <div
        data-testid="involved-custodians-closed"
        onClick={toggle}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            toggle();
          }
        }}
        role="button"
        tabIndex={0}
        aria-expanded={false}
        aria-label="Expand Involved Custodians & Witnesses"
        className={`glass-card rounded-2xl border border-white/90 dark:border-zinc-800 p-4 sm:p-4.5 mb-5 transition-all cursor-pointer hover:border-slate-300 dark:hover:border-zinc-700 shadow-xs group select-none ${className}`}
      >
        {/* Header Row */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs mono text-slate-500 dark:text-zinc-400 uppercase tracking-wider font-bold truncate">
              INVOLVED CUSTODIANS & WITNESSES
            </span>
            <span className="text-[10px] mono font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 border border-slate-200/80 dark:border-zinc-700 shrink-0">
              {totalCount}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center -space-x-1.5 shrink-0">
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
            </div>
            <span className="text-[11px] mono text-slate-500 dark:text-zinc-400 group-hover:text-slate-800 dark:group-hover:text-zinc-200 flex items-center gap-1 font-semibold transition-colors">
              <span className="hidden sm:inline">EXPAND</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 group-hover:text-slate-700 dark:group-hover:text-zinc-300 transition-transform duration-200" />
            </span>
          </div>
        </div>

        {/* Compact Summary Row */}
        <div className="pt-2.5 mt-2.5 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0 truncate">
            <span className="text-[10px] mono text-slate-400 dark:text-zinc-500 font-semibold shrink-0 uppercase">
              FROM:
            </span>
            <span className="font-semibold text-slate-800 dark:text-zinc-200 truncate">
              {senderProfile.name}
            </span>
            {cleanRecipients.length > 0 ? (
              <>
                <span className="text-slate-300 dark:text-zinc-600 shrink-0">•</span>
                <span className="text-[10px] mono text-slate-400 dark:text-zinc-500 font-semibold shrink-0 uppercase">
                  {`TO (${cleanRecipients.length}):`}
                </span>
                <span className="truncate text-slate-600 dark:text-zinc-400">
                  {cleanRecipients
                    .map((r) => getActorProfile(r).name)
                    .join(', ')}
                </span>
              </>
            ) : (
              <span className="text-[11px] mono text-slate-400 dark:text-zinc-500 truncate">
                ({senderProfile.role})
              </span>
            )}
          </div>
          <span className="text-[11px] mono text-indigo-600 dark:text-indigo-400 group-hover:text-indigo-800 dark:group-hover:text-indigo-300 font-medium shrink-0">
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
      className={`glass-card rounded-2xl p-5 mb-5 space-y-4 border border-white/90 dark:border-zinc-800 shadow-xs transition-all ${className}`}
    >
      {/* Header Row with Collapse Button */}
      <button
        type="button"
        onClick={toggle}
        className="w-full flex items-center justify-between gap-3 text-left group cursor-pointer focus:outline-hidden"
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

      {/* Sender / Primary Author Card */}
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
              className={`flex items-center gap-4 p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200/90 dark:border-zinc-800 shadow-xs transition-all duration-150 ${
                canOpenSenderWiki
                  ? 'cursor-pointer hover:border-indigo-300 dark:hover:border-indigo-600/70 hover:shadow-md hover:bg-indigo-50/25 dark:hover:bg-indigo-950/25 group/profile-card focus:outline-hidden focus-visible:ring-2 focus-visible:ring-indigo-500'
                  : 'cursor-default'
              }`}
            >
              <ActorAvatar
                name={from}
                size="lg"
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
