import React from 'react';
import { EXHIBIT_TYPE_MAP, type ExhibitTypeId } from '../utils/exhibitTypes';

interface FileExtensionBadgeProps {
  type: ExhibitTypeId;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  showLabel?: boolean;
  active?: boolean;
  className?: string;
  count?: number;
}

export const FileExtensionBadge: React.FC<FileExtensionBadgeProps> = ({
  type,
  size = 'sm',
  showLabel = false,
  active = false,
  className = '',
  count,
}) => {
  const meta = EXHIBIT_TYPE_MAP[type];
  if (!meta) return null;

  const Icon = meta.icon;

  const sizeClasses = {
    xs: {
      container: 'px-1.5 py-0.5 text-[9px] gap-1 rounded',
      icon: 'w-2.5 h-2.5',
      ext: 'text-[9px] font-bold tracking-tight',
      count: 'text-[8px] px-1 py-0.2 rounded-full',
    },
    sm: {
      container: 'px-2 py-0.5 text-[10px] gap-1.5 rounded-md',
      icon: 'w-3 h-3',
      ext: 'text-[10px] font-bold tracking-tight',
      count: 'text-[9px] px-1.5 py-0.2 rounded-full',
    },
    md: {
      container: 'px-2.5 py-1 text-xs gap-1.5 rounded-lg',
      icon: 'w-3.5 h-3.5',
      ext: 'text-xs font-bold tracking-tight',
      count: 'text-[10px] px-1.5 py-0.5 rounded-full',
    },
    lg: {
      container: 'px-3.5 py-1.5 text-sm gap-2 rounded-xl',
      icon: 'w-4 h-4',
      ext: 'text-xs font-bold tracking-tight',
      count: 'text-xs px-2 py-0.5 rounded-full',
    },
  }[size];

  return (
    <span
      className={`inline-flex items-center mono font-medium select-none transition-all duration-150 border ${
        active
          ? `${meta.theme.activeBg} ${meta.theme.activeText} ${meta.theme.activeBorder} shadow-sm ring-2 ${meta.theme.accentRing}`
          : `${meta.theme.bgLight} ${meta.theme.textColor} ${meta.theme.borderLight} hover:bg-white`
      } ${sizeClasses.container} ${className}`}
    >
      <Icon className={`${sizeClasses.icon} shrink-0 ${active ? 'text-white' : meta.theme.textColor}`} />
      <span className={sizeClasses.ext}>{meta.extension}</span>
      {showLabel && (
        <span className={`font-sans font-medium ml-0.5 ${active ? 'text-white/90' : 'text-slate-700'}`}>
          {meta.shortLabel}
        </span>
      )}
      {count !== undefined && (
        <span
          className={`mono font-semibold ml-0.5 ${sizeClasses.count} ${
            active
              ? 'bg-white/20 text-white'
              : 'bg-black/5 text-slate-600'
          }`}
        >
          {count}
        </span>
      )}
    </span>
  );
};

/**
 * Realistic File Icon with folded dog-ear corner, colored header band, and extension tag.
 */
export const FileDocumentIcon: React.FC<{
  type: ExhibitTypeId;
  size?: 'sm' | 'md' | 'lg';
  active?: boolean;
}> = ({ type, size = 'md', active = false }) => {
  const meta = EXHIBIT_TYPE_MAP[type];
  if (!meta) return null;
  const Icon = meta.icon;

  const dims = {
    sm: { w: 24, h: 28, corner: 6, icon: 'w-3 h-3', ext: 'text-[7px]' },
    md: { w: 32, h: 38, corner: 8, icon: 'w-4 h-4', ext: 'text-[9px]' },
    lg: { w: 42, h: 50, corner: 11, icon: 'w-5 h-5', ext: 'text-[10px]' },
  }[size];

  return (
    <div
      style={{ width: `${dims.w}px`, height: `${dims.h}px` }}
      className={`relative rounded-md overflow-hidden flex flex-col justify-between p-1 transition-transform group-hover:scale-105 border shrink-0 shadow-xs ${
        active
          ? `${meta.theme.activeBg} border-white/40 text-white shadow-md`
          : `${meta.theme.bgLight} ${meta.theme.borderLight} ${meta.theme.textColor}`
      }`}
    >
      {/* Folded Dog-Ear Corner */}
      <div
        style={{
          width: 0,
          height: 0,
          borderStyle: 'solid',
          borderWidth: `0 ${dims.corner}px ${dims.corner}px 0`,
          borderColor: `transparent ${active ? '#ffffff' : 'rgba(15,23,42,0.15)'} transparent transparent`,
        }}
        className="absolute top-0 right-0 pointer-events-none"
      />

      <div className="flex items-center justify-start">
        <Icon className={`${dims.icon} ${active ? 'text-white' : meta.theme.textColor}`} />
      </div>

      <div
        className={`mono font-extrabold uppercase tracking-tighter text-center leading-none ${dims.ext} ${
          active ? 'text-white' : meta.theme.textColor
        }`}
      >
        {meta.extension.replace('.', '')}
      </div>
    </div>
  );
};
