import React from 'react';
import {
  Briefcase,
  FileCheck2,
  FileText,
  IdCard,
  Images,
  Layers,
  LayoutGrid,
  Scissors,
  UserSquare2,
  Wand2,
  Wrench,
} from 'lucide-react';
import { AiPhotoSizeId, StudioMode } from '../../types';

/**
 * Minimal, uniform single-weight Canva-style studio navigation icons.
 * Uses currentColor so every icon automatically adapts to Light & Dark themes
 * and active amber/charcoal highlight states without loud multi-color badges.
 */
export function StudioServiceIcon({
  mode,
  className = 'w-5 h-5',
}: {
  mode: StudioMode;
  className?: string;
}) {
  const strokeWidth = 1.7;

  switch (mode) {
    case 'custom':
      return <LayoutGrid className={className} strokeWidth={strokeWidth} />;
    case 'photo-editor':
      return <Wand2 className={className} strokeWidth={strokeWidth} />;
    case 'passport':
      return <UserSquare2 className={className} strokeWidth={strokeWidth} />;
    case 'bg-remover':
      return <Scissors className={className} strokeWidth={strokeWidth} />;
    case 'photoprint':
      return <Images className={className} strokeWidth={strokeWidth} />;
    case 'nid':
      return <IdCard className={className} strokeWidth={strokeWidth} />;
    case 'lamination':
      return <Layers className={className} strokeWidth={strokeWidth} />;
    case 'document':
      return <FileText className={className} strokeWidth={strokeWidth} />;
    case 'cv':
      return <Briefcase className={className} strokeWidth={strokeWidth} />;
    case 'readydocs':
      return <FileCheck2 className={className} strokeWidth={strokeWidth} />;
    case 'tools':
    default:
      return <Wrench className={className} strokeWidth={strokeWidth} />;
  }
}

/**
 * Clean minimal viewfinder icons for AI Photo Editor size presets.
 * Theme-safe: uses currentColor with amber highlight when active.
 */
export function AiSizePresetIcon({
  id,
  active,
}: {
  id: AiPhotoSizeId;
  active?: boolean;
}) {
  const stroke = 'currentColor';
  const bracket = active ? '#D97706' : 'currentColor';
  const accent = active ? '#D97706' : 'currentColor';
  const badgeFill = active ? '#FFFBEB' : 'transparent';

  return (
    <svg
      viewBox="0 0 36 36"
      className={`w-6 h-6 transition-colors ${
        active
          ? 'text-slate-900 dark:text-amber-200'
          : 'text-slate-600 dark:text-slate-300'
      }`}
      fill="none"
    >
      {/* Viewfinder corners */}
      <path d="M6 11V7H10" stroke={bracket} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M26 7H30V11" stroke={bracket} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M6 25V29H10" stroke={bracket} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M26 29H30V25" stroke={bracket} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />

      {id === 'dual' ? (
        <>
          <circle cx="14.2" cy="14" r="3" stroke={stroke} strokeWidth="1.5" />
          <path d="M9.5 23.5C10 20.5 11.8 19.2 14.2 19.2C16.2 19.2 17.8 20.2 18.4 22" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="22.2" cy="15" r="2.7" stroke={accent} strokeWidth="1.5" />
          <path d="M17.5 24.5C18 21.8 19.8 20.5 22.2 20.5C24.5 20.5 26.2 21.8 26.7 24.5" stroke={accent} strokeWidth="1.5" strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx="17.2" cy="14" r="3.4" stroke={stroke} strokeWidth="1.6" />
          <path d="M10.8 25C11.4 21.2 13.9 19.4 17.2 19.4C20.5 19.4 23 21.2 23.6 25" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
          {id === 'epass' && (
            <g>
              <circle cx="25.5" cy="23.5" r="4.5" className="fill-white dark:fill-slate-900" stroke={accent} strokeWidth="1.3" />
              <rect x="23.5" y="21.6" width="4" height="3.8" rx="0.6" fill={badgeFill} stroke={accent} strokeWidth="1.1" />
            </g>
          )}
          {id === 'visa' && (
            <g>
              <circle cx="25.5" cy="23.5" r="4.5" className="fill-white dark:fill-slate-900" stroke={accent} strokeWidth="1.3" />
              <path d="M23.2 24.4L27.7 22.6M25.2 21.5L25.9 25.5" stroke={accent} strokeWidth="1.2" strokeLinecap="round" />
            </g>
          )}
          {id === 'birth' && (
            <g>
              <circle cx="25.5" cy="23.5" r="4.5" className="fill-white dark:fill-slate-900" stroke={accent} strokeWidth="1.3" />
              <rect x="24" y="21.3" width="3" height="4.4" rx="1" fill={badgeFill} stroke={accent} strokeWidth="1.1" />
              <line x1="24.5" y1="22.8" x2="26.5" y2="22.8" stroke={accent} strokeWidth="1" />
            </g>
          )}
        </>
      )}
    </svg>
  );
}

/**
 * Minimal single-weight line icons for AI Photo Editor instruction toggles.
 * Theme-safe: uses currentColor so strokes stay crisp in both Light & Dark mode.
 */
export function AiInstructionLineIcon({
  id,
  active,
}: {
  id: string;
  active?: boolean;
}) {
  const c = 'currentColor';
  const hi = active ? '#D97706' : 'currentColor';
  const wrapClass = `w-5 h-5 transition-colors ${
    active
      ? 'text-slate-900 dark:text-amber-200'
      : 'text-slate-600 dark:text-slate-300'
  }`;

  switch (id) {
    case 'beautify':
      return (
        <svg viewBox="0 0 32 32" className={wrapClass} fill="none">
          <circle cx="15.5" cy="16.5" r="7.5" stroke={c} strokeWidth="1.6" />
          <path d="M12.5 16H13.5M17.5 16H18.5M13.5 19.5C14.3 20.3 16.7 20.3 17.5 19.5" stroke={c} strokeWidth="1.5" strokeLinecap="round" />
          <path d="M24 6.5L24.8 8.8L27 9.5L24.8 10.2L24 12.5L23.2 10.2L21 9.5L23.2 8.8Z" fill={hi} />
          <path d="M8 7L8.5 8.4L9.8 8.8L8.5 9.2L8 10.5L7.5 9.2L6.2 8.8L7.5 8.4Z" fill={hi} />
        </svg>
      );

    case 'smooth-skin':
      return (
        <svg viewBox="0 0 32 32" className={wrapClass} fill="none">
          <path d="M9.5 14C9.5 9.8 12.4 7 16 7C19.6 7 22.5 9.8 22.5 14V18.5C22.5 22.4 19.6 25 16 25C12.4 25 9.5 22.4 9.5 18.5V14Z" stroke={c} strokeWidth="1.6" />
          <path d="M12.2 15.5H14.2M17.8 15.5H19.8" stroke={c} strokeWidth="1.6" strokeLinecap="round" />
          <path d="M11 20C13 21.8 19 21.8 21 20" stroke={hi} strokeWidth="1.6" strokeLinecap="round" />
          <path d="M11.5 10.5C13 9.2 19 9.2 20.5 10.5" stroke={c} strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );

    case 'remove-oil':
      return (
        <svg viewBox="0 0 32 32" className={wrapClass} fill="none">
          <circle cx="15" cy="17" r="7.5" stroke={c} strokeWidth="1.6" />
          <path d="M12.5 16.5H13.5M16.8 16.5H17.8" stroke={c} strokeWidth="1.6" strokeLinecap="round" />
          <path d="M23.5 8C23.5 8 26 11 26 12.6C26 14 24.9 15 23.5 15C22.1 15 21 14 21 12.6C21 11 23.5 8 23.5 8Z" fill={hi} />
          <circle cx="9.5" cy="11" r="1.4" fill={hi} />
        </svg>
      );

    case 'brighten':
      return (
        <svg viewBox="0 0 32 32" className={wrapClass} fill="none">
          <circle cx="16" cy="16" r="4.6" stroke={c} strokeWidth="1.7" />
          <path d="M16 6V8.5M16 23.5V26M6 16H8.5M23.5 16H26M8.9 8.9L10.7 10.7M21.3 21.3L23.1 23.1M23.1 8.9L21.3 10.7M10.7 21.3L8.9 23.1" stroke={hi} strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );

    case 'studio-lighting':
      return (
        <svg viewBox="0 0 32 32" className={wrapClass} fill="none">
          <path d="M8 12L17 8V22L8 18V12Z" stroke={c} strokeWidth="1.6" strokeLinejoin="round" />
          <line x1="11.5" y1="19.5" x2="9" y2="26" stroke={c} strokeWidth="1.7" strokeLinecap="round" />
          <line x1="14.5" y1="20.5" x2="17" y2="26" stroke={c} strokeWidth="1.7" strokeLinecap="round" />
          <path d="M20 11L25 8.5M20.5 15H26M20 19L25 21.5" stroke={hi} strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case 'head-straight':
      return (
        <svg viewBox="0 0 32 32" className={wrapClass} fill="none">
          <ellipse cx="14.5" cy="16" rx="6.2" ry="8" stroke={c} strokeWidth="1.6" />
          <path d="M12.2 15.2H13.2M15.8 15.2H16.8M13 19.2C14 19.9 15 19.9 16 19.2" stroke={c} strokeWidth="1.5" strokeLinecap="round" />
          <path d="M24.5 22V10M24.5 10L22 12.5M24.5 10L27 12.5" stroke={hi} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'half-body':
      return (
        <svg viewBox="0 0 32 32" className={wrapClass} fill="none">
          <circle cx="16" cy="11" r="4.2" stroke={c} strokeWidth="1.6" />
          <path d="M8.5 24.5C9.2 19.5 12 17 16 17C20 17 22.8 19.5 23.5 24.5H8.5Z" stroke={c} strokeWidth="1.6" strokeLinejoin="round" />
          <line x1="7" y1="25" x2="25" y2="25" stroke={hi} strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case 'mouth-closed':
      return (
        <svg viewBox="0 0 32 32" className={wrapClass} fill="none">
          <circle cx="16" cy="16" r="8.2" stroke={c} strokeWidth="1.6" />
          <path d="M12.5 14H13.8M18.2 14H19.5" stroke={c} strokeWidth="1.6" strokeLinecap="round" />
          <line x1="12.5" y1="19.5" x2="19.5" y2="19.5" stroke={hi} strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );

    case 'crisp-dress':
      return (
        <svg viewBox="0 0 32 32" className={wrapClass} fill="none">
          <path d="M11 8L16 10.5L21 8L26 12L23.5 16L21.5 14.8V24.5H10.5V14.8L8.5 16L6 12L11 8Z" stroke={c} strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M23.5 6.5L24.2 8.2L26 8.8L24.2 9.4L23.5 11L22.8 9.4L21 8.8L22.8 8.2Z" fill={hi} />
        </svg>
      );

    case 'keep-moles':
      return (
        <svg viewBox="0 0 32 32" className={wrapClass} fill="none">
          <circle cx="16" cy="16" r="8" stroke={c} strokeWidth="1.6" />
          <path d="M12.8 14.5H13.8M18.2 14.5H19.2M13.5 19.5H18.5" stroke={c} strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="19.2" cy="17.8" r="1.5" fill={hi} />
        </svg>
      );

    case 'keep-nosepin':
      return (
        <svg viewBox="0 0 32 32" className={wrapClass} fill="none">
          <path d="M16 8V18C16 19.8 14.8 21 13.2 21C11.8 21 11 20 11 19" stroke={c} strokeWidth="1.7" strokeLinecap="round" />
          <path d="M16 18C16 19.8 17.2 21 18.8 21C20.2 21 21 20 21 19" stroke={c} strokeWidth="1.7" strokeLinecap="round" />
          <circle cx="19.8" cy="18.2" r="2.1" fill={hi} />
        </svg>
      );

    case 'neat-hair':
      return (
        <svg viewBox="0 0 32 32" className={wrapClass} fill="none">
          <path d="M10 15C10 10.5 12.6 8 16 8C19.4 8 22 10.5 22 15C21 13 18.5 12.5 16 12.5C13.5 12.5 11 13 10 15Z" stroke={c} strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M10.5 15.5V19C10.5 22.3 13 24.5 16 24.5C19 24.5 21.5 22.3 21.5 19V15.5" stroke={c} strokeWidth="1.6" />
          <path d="M23.5 7.5L24.1 9L25.6 9.5L24.1 10L23.5 11.5L22.9 10L21.4 9.5L22.9 9Z" fill={hi} />
        </svg>
      );

    case 'lipstick':
      return (
        <svg viewBox="0 0 32 32" className={wrapClass} fill="none">
          <rect x="12.5" y="15.5" width="7" height="10" rx="1.2" stroke={c} strokeWidth="1.6" />
          <path d="M13.5 15.5V10.5L18.5 7.5V15.5" fill={hi} fillOpacity="0.25" stroke={hi} strokeWidth="1.5" strokeLinejoin="round" />
          <line x1="12.5" y1="19.5" x2="19.5" y2="19.5" stroke={c} strokeWidth="1.4" />
        </svg>
      );

    case 'custom':
    default:
      return (
        <svg viewBox="0 0 32 32" className={wrapClass} fill="none">
          <rect x="7" y="9" width="16" height="16" rx="2.5" stroke={c} strokeWidth="1.6" />
          <path d="M14.5 17.5L23.5 8.5L25.5 10.5L16.5 19.5L13.5 20.5L14.5 17.5Z" stroke={hi} strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
      );
  }
}
