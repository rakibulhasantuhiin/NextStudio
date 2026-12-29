import React, { useId } from 'react';
import { AiPhotoSizeId, StudioMode } from '../../types';

/**
 * Soft oval/stadium bubble matching the tactile 3D clay icon well aesthetic.
 * Automatically adapts between cool ice-blue (#F0F4FC) in Light mode and
 * slate-navy (#1A253D) in Dark mode.
 */
export function ClayIconBubble({
  children,
  active = false,
  className = '',
  size = 'md',
}: {
  children: React.ReactNode;
  active?: boolean;
  className?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'oval';
}) {
  const sizeClass =
    size === 'xs'
      ? 'w-6 h-5 rounded-full'
      : size === 'sm'
      ? 'w-9 h-7 rounded-full'
      : size === 'lg'
      ? 'w-14 h-11 rounded-full'
      : size === 'oval'
      ? 'w-[60px] h-[40px] rounded-full'
      : 'w-12 h-8 rounded-full';

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 transition-all duration-150 ${
        active ? 'clay-icon-bubble-active' : 'clay-icon-bubble'
      } ${sizeClass} ${className}`}
    >
      {children}
    </span>
  );
}

/**
 * Tactile soft-3D clay/matte-glossy miniature SVG icons for every studio service.
 * Built with radial/linear gradients, inner specular sheen, and soft ground shadows
 * so every icon looks sculpted, cohesive, instant-loading, and crisp on any DPI.
 */
export function StudioServiceIcon({
  mode,
  className = 'w-6 h-6',
}: {
  mode: StudioMode;
  className?: string;
}) {
  const uid = useId().replace(/:/g, '');

  switch (mode) {
    /* 4 plump rounded clay tiles — directly echoing the reference's soft 4-grid icon */
    case 'custom':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-tl`} cx="32%" cy="28%" r="75%">
              <stop offset="0%" stopColor="#FFA28B" />
              <stop offset="65%" stopColor="#E66E57" />
              <stop offset="100%" stopColor="#C4503B" />
            </radialGradient>
            <radialGradient id={`${uid}-tr`} cx="32%" cy="28%" r="75%">
              <stop offset="0%" stopColor="#B8D98E" />
              <stop offset="65%" stopColor="#84AF5A" />
              <stop offset="100%" stopColor="#60863B" />
            </radialGradient>
            <radialGradient id={`${uid}-bl`} cx="32%" cy="28%" r="75%">
              <stop offset="0%" stopColor="#FCD088" />
              <stop offset="65%" stopColor="#E4A344" />
              <stop offset="100%" stopColor="#BC7F27" />
            </radialGradient>
            <radialGradient id={`${uid}-br`} cx="32%" cy="28%" r="75%">
              <stop offset="0%" stopColor="#88C8CE" />
              <stop offset="65%" stopColor="#4F97A0" />
              <stop offset="100%" stopColor="#326D76" />
            </radialGradient>
            <radialGradient id={`${uid}-sh`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#1E3A5F" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#1E3A5F" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx="18" cy="31.2" rx="10.5" ry="2.3" fill={`url(#${uid}-sh)`} />
          <rect x="6.5" y="6" width="10.4" height="10.4" rx="3.4" fill={`url(#${uid}-tl)`} />
          <rect x="8.2" y="7.5" width="4.5" height="2" rx="1" fill="#FFFFFF" fillOpacity="0.4" />
          <rect x="19.1" y="6" width="10.4" height="10.4" rx="3.4" fill={`url(#${uid}-tr)`} />
          <rect x="20.8" y="7.5" width="4.5" height="2" rx="1" fill="#FFFFFF" fillOpacity="0.38" />
          <rect x="6.5" y="18.6" width="10.4" height="10.4" rx="3.4" fill={`url(#${uid}-bl)`} />
          <rect x="8.2" y="20.1" width="4.5" height="2" rx="1" fill="#FFFFFF" fillOpacity="0.4" />
          <rect x="19.1" y="18.6" width="10.4" height="10.4" rx="3.4" fill={`url(#${uid}-br)`} />
          <rect x="20.8" y="20.1" width="4.5" height="2" rx="1" fill="#FFFFFF" fillOpacity="0.36" />
        </svg>
      );

    /* 3D clay cobalt printer + crisp white paper sheet + green online dot (Mudron) */
    case 'mudron':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-body`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#60A5FA" />
              <stop offset="55%" stopColor="#2563EB" />
              <stop offset="100%" stopColor="#1E3A8A" />
            </linearGradient>
            <linearGradient id={`${uid}-paper`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#DCE8FC" />
            </linearGradient>
            <radialGradient id={`${uid}-led`} cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#86EFAC" />
              <stop offset="100%" stopColor="#16A34A" />
            </radialGradient>
            <radialGradient id={`${uid}-sh`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#1E3A5F" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#1E3A5F" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx="18" cy="31.5" rx="11.5" ry="2.2" fill={`url(#${uid}-sh)`} />
          {/* Top input paper */}
          <rect x="11" y="4.5" width="14" height="9" rx="2" fill={`url(#${uid}-paper)`} stroke="#BFDBFE" strokeWidth="0.9" />
          {/* Printer main clay chassis */}
          <rect x="5" y="11" width="26" height="14" rx="4.5" fill={`url(#${uid}-body)`} />
          <rect x="7" y="12.6" width="17" height="2.4" rx="1.2" fill="#FFFFFF" fillOpacity="0.32" />
          {/* Online status LED */}
          <circle cx="26.2" cy="15.2" r="2" fill={`url(#${uid}-led)`} stroke="#FFFFFF" strokeWidth="0.8" />
          {/* Output tray dark slot */}
          <rect x="9.5" y="20" width="17" height="3.2" rx="1.4" fill="#0F172A" fillOpacity="0.45" />
          {/* Emerging printed sheet with micro QR blocks */}
          <rect x="11" y="21.2" width="14" height="9.2" rx="1.8" fill={`url(#${uid}-paper)`} stroke="#BFDBFE" strokeWidth="0.8" />
          <rect x="13.5" y="23.4" width="3" height="3" rx="0.5" fill="#2563EB" />
          <rect x="17.8" y="23.8" width="4.8" height="1.2" rx="0.6" fill="#64748B" fillOpacity="0.6" />
          <rect x="17.8" y="26" width="3.5" height="1.2" rx="0.6" fill="#64748B" fillOpacity="0.45" />
          <rect x="13.5" y="27.2" width="2.2" height="1.6" rx="0.4" fill="#2563EB" fillOpacity="0.7" />
        </svg>
      );

    /* 3D clay magic orb + sparkle wand (AI Photo Editor) */
    case 'photo-editor':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-orb`} cx="30%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#93D4FF" />
              <stop offset="52%" stopColor="#3B93F2" />
              <stop offset="100%" stopColor="#1E54B5" />
            </radialGradient>
            <linearGradient id={`${uid}-gold`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFE58A" />
              <stop offset="100%" stopColor="#E69A22" />
            </linearGradient>
            <radialGradient id={`${uid}-sh`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#1E3A5F" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#1E3A5F" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx="18" cy="31" rx="9.5" ry="2.3" fill={`url(#${uid}-sh)`} />
          <circle cx="17" cy="18.5" r="10.2" fill={`url(#${uid}-orb)`} />
          <ellipse cx="13.5" cy="13.8" rx="4" ry="2.1" transform="rotate(-24 13.5 13.8)" fill="#FFFFFF" fillOpacity="0.45" />
          {/* Magic sparkle star */}
          <path
            d="M25.5 5.5L27 9.6L31 11L27 12.4L25.5 16.5L24 12.4L20 11L24 9.6Z"
            fill={`url(#${uid}-gold)`}
            stroke="#FFF5CC"
            strokeWidth="0.6"
          />
          <path
            d="M17 14L18 17L21 18L18 19L17 22L16 19L13 18L16 17Z"
            fill="#FFFFFF"
            fillOpacity="0.92"
          />
        </svg>
      );

    /* 3D clay framed portrait ID (Manual Passport Studio) */
    case 'passport':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-frame`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#72B9FF" />
              <stop offset="65%" stopColor="#287CE8" />
              <stop offset="100%" stopColor="#1D4ED8" />
            </linearGradient>
            <radialGradient id={`${uid}-head`} cx="35%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#FFE9CF" />
              <stop offset="65%" stopColor="#F0BD92" />
              <stop offset="100%" stopColor="#D39264" />
            </radialGradient>
            <linearGradient id={`${uid}-body`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#DCE8FB" />
            </linearGradient>
            <radialGradient id={`${uid}-sh`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#1E3A5F" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#1E3A5F" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx="18" cy="31.5" rx="9.5" ry="2.2" fill={`url(#${uid}-sh)`} />
          <rect x="7" y="5" width="22" height="24.5" rx="5.5" fill={`url(#${uid}-frame)`} />
          <rect x="8.8" y="6.8" width="18.4" height="3.2" rx="1.6" fill="#FFFFFF" fillOpacity="0.26" />
          <circle cx="18" cy="14.5" r="4.6" fill={`url(#${uid}-head)`} />
          <path
            d="M10.8 25.5C11.4 21.4 14.3 19.6 18 19.6C21.7 19.6 24.6 21.4 25.2 25.5C25.3 26.5 24.5 27.2 23.5 27.2H12.5C11.5 27.2 10.7 26.5 10.8 25.5Z"
            fill={`url(#${uid}-body)`}
          />
          <circle cx="16.4" cy="13" r="1.2" fill="#FFFFFF" fillOpacity="0.45" />
        </svg>
      );

    /* 3D clay cutout frame with coral-teal scissors sparkle (Remove BG) */
    case 'bg-remover':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-bg`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#7ADAD2" />
              <stop offset="65%" stopColor="#26ABA6" />
              <stop offset="100%" stopColor="#147C7A" />
            </linearGradient>
            <radialGradient id={`${uid}-loop`} cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#FFA596" />
              <stop offset="70%" stopColor="#E66454" />
              <stop offset="100%" stopColor="#B84336" />
            </radialGradient>
            <radialGradient id={`${uid}-sh`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#1E3A5F" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#1E3A5F" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx="18" cy="31.5" rx="10" ry="2.2" fill={`url(#${uid}-sh)`} />
          <rect x="6" y="6.5" width="24" height="22.5" rx="5.8" fill={`url(#${uid}-bg)`} />
          {/* subtle checkered cutout corner */}
          <rect x="9.5" y="10" width="5" height="5" rx="1.2" fill="#FFFFFF" fillOpacity="0.45" />
          <rect x="14.5" y="15" width="5" height="5" rx="1.2" fill="#FFFFFF" fillOpacity="0.3" />
          {/* Sculpted scissors */}
          <path d="M12.5 14.2L24.5 23.2" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M12.5 23.2L24.5 14.2" stroke="#E2F7F6" strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="12.2" cy="13.5" r="3.4" fill={`url(#${uid}-loop)`} />
          <circle cx="12.2" cy="23.5" r="3.4" fill={`url(#${uid}-loop)`} />
          <circle cx="18.5" cy="18.7" r="1.4" fill="#FFFFFF" />
        </svg>
      );

    /* 3D clay stacked photo prints (Studio Print) */
    case 'photoprint':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-back`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#B8D4FA" />
              <stop offset="100%" stopColor="#699BE8" />
            </linearGradient>
            <linearGradient id={`${uid}-sky`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#72CEFF" />
              <stop offset="100%" stopColor="#3B9DF2" />
            </linearGradient>
            <linearGradient id={`${uid}-hill`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#8FD47B" />
              <stop offset="100%" stopColor="#439E52" />
            </linearGradient>
            <radialGradient id={`${uid}-sun`} cx="35%" cy="35%" r="70%">
              <stop offset="0%" stopColor="#FFF0A8" />
              <stop offset="100%" stopColor="#F5A623" />
            </radialGradient>
            <radialGradient id={`${uid}-sh`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#1E3A5F" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#1E3A5F" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx="18" cy="31.5" rx="10.5" ry="2.2" fill={`url(#${uid}-sh)`} />
          <rect x="6" y="7" width="19" height="19" rx="4" transform="rotate(-8 15.5 16.5)" fill={`url(#${uid}-back)`} />
          <rect x="9.5" y="9" width="21" height="20" rx="4.5" fill="#FFFFFF" stroke="#E2EBF8" strokeWidth="1" />
          <rect x="11.5" y="11" width="17" height="14" rx="2.8" fill={`url(#${uid}-sky)`} />
          <path d="M11.5 22.2L16.5 16.8L20.5 20.6L23.5 17.6L28.5 22.5V23.2C28.5 24.2 27.7 25 26.7 25H13.3C12.3 25 11.5 24.2 11.5 23.2V22.2Z" fill={`url(#${uid}-hill)`} />
          <circle cx="24" cy="15.2" r="2.2" fill={`url(#${uid}-sun)`} />
        </svg>
      );

    /* 3D clay smart NID card */
    case 'nid':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-card`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#6AA7FF" />
              <stop offset="58%" stopColor="#356EEB" />
              <stop offset="100%" stopColor="#1E44A8" />
            </linearGradient>
            <linearGradient id={`${uid}-chip`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFE99D" />
              <stop offset="100%" stopColor="#E1A22F" />
            </linearGradient>
            <radialGradient id={`${uid}-sh`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#1E3A5F" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#1E3A5F" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx="18" cy="30.5" rx="11.5" ry="2.2" fill={`url(#${uid}-sh)`} />
          <rect x="4" y="8.5" width="28" height="19.5" rx="4.8" fill={`url(#${uid}-card)`} />
          <rect x="6" y="10.2" width="16" height="2.4" rx="1.2" fill="#FFFFFF" fillOpacity="0.28" />
          {/* Avatar tile */}
          <rect x="7.5" y="13.8" width="7.2" height="9.2" rx="2.1" fill="#E8F1FF" />
          <circle cx="11.1" cy="17" r="1.9" fill="#5D90E8" />
          <path d="M8.6 21.8C8.9 20.1 9.9 19.3 11.1 19.3C12.3 19.3 13.3 20.1 13.6 21.8" fill="#5D90E8" />
          {/* Gold chip + lines */}
          <rect x="17.5" y="13.8" width="5.2" height="4" rx="1.2" fill={`url(#${uid}-chip)`} />
          <rect x="17.5" y="19.8" width="10.5" height="2" rx="1" fill="#FFFFFF" fillOpacity="0.88" />
          <rect x="17.5" y="23.2" width="7" height="1.8" rx="0.9" fill="#FFFFFF" fillOpacity="0.58" />
        </svg>
      );

    /* 3D clay twin folded card sleeves (Laminate ID) */
    case 'lamination':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-left`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#94DFB2" />
              <stop offset="100%" stopColor="#38A874" />
            </linearGradient>
            <linearGradient id={`${uid}-right`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#85C7FF" />
              <stop offset="100%" stopColor="#2E7CE2" />
            </linearGradient>
            <radialGradient id={`${uid}-sh`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#1E3A5F" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#1E3A5F" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx="18" cy="30.8" rx="11.5" ry="2.2" fill={`url(#${uid}-sh)`} />
          <rect x="4.5" y="9" width="12.5" height="18.5" rx="3.8" fill={`url(#${uid}-left)`} />
          <rect x="19" y="9" width="12.5" height="18.5" rx="3.8" fill={`url(#${uid}-right)`} />
          <rect x="6.5" y="11" width="8.5" height="2" rx="1" fill="#FFFFFF" fillOpacity="0.38" />
          <rect x="21" y="11" width="8.5" height="2" rx="1" fill="#FFFFFF" fillOpacity="0.38" />
          <line x1="18" y1="8.5" x2="18" y2="28" stroke="#94A3B8" strokeWidth="1.4" strokeDasharray="2.5 2.5" strokeLinecap="round" />
        </svg>
      );

    /* 3D clay crisp document sheet (My Files & Print) */
    case 'document':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-paper`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="72%" stopColor="#EAF2FD" />
              <stop offset="100%" stopColor="#C9DDF8" />
            </linearGradient>
            <linearGradient id={`${uid}-fold`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#6AA7FF" />
              <stop offset="100%" stopColor="#2563EB" />
            </linearGradient>
            <radialGradient id={`${uid}-sh`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#1E3A5F" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#1E3A5F" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx="18" cy="31.5" rx="9" ry="2.2" fill={`url(#${uid}-sh)`} />
          <path d="M8.5 8C8.5 6.3 9.8 5 11.5 5H21.2L27.5 11.3V26.5C27.5 28.2 26.2 29.5 24.5 29.5H11.5C9.8 29.5 8.5 28.2 8.5 26.5V8Z" fill={`url(#${uid}-paper)`} stroke="#D5E2F5" strokeWidth="1" />
          <path d="M21 5L27.5 11.5H23.2C22 11.5 21 10.5 21 9.3V5Z" fill={`url(#${uid}-fold)`} />
          <rect x="12" y="14.5" width="12" height="2.2" rx="1.1" fill="#3B82F6" fillOpacity="0.72" />
          <rect x="12" y="19" width="10" height="2" rx="1" fill="#94A3B8" fillOpacity="0.6" />
          <rect x="12" y="23.2" width="7.2" height="2" rx="1" fill="#94A3B8" fillOpacity="0.45" />
        </svg>
      );

    /* 3D clay sand-gold briefcase / resume folio (Job & CV Maker) */
    case 'cv':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-case`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FCD89A" />
              <stop offset="60%" stopColor="#E6A94A" />
              <stop offset="100%" stopColor="#BD7E22" />
            </linearGradient>
            <linearGradient id={`${uid}-handle`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#5C95F5" />
              <stop offset="100%" stopColor="#2563EB" />
            </linearGradient>
            <radialGradient id={`${uid}-sh`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#1E3A5F" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#1E3A5F" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx="18" cy="31.2" rx="10.5" ry="2.2" fill={`url(#${uid}-sh)`} />
          <path d="M13.5 10V8.2C13.5 6.9 14.5 6 15.8 6H20.2C21.5 6 22.5 6.9 22.5 8.2V10" stroke={`url(#${uid}-handle)`} strokeWidth="2.8" strokeLinecap="round" />
          <rect x="5" y="10" width="26" height="18.8" rx="5.2" fill={`url(#${uid}-case)`} />
          <rect x="7" y="11.6" width="22" height="2.4" rx="1.2" fill="#FFFFFF" fillOpacity="0.34" />
          <path d="M5 17.5C11.5 20.4 24.5 20.4 31 17.5V19.6C24.5 22.3 11.5 22.3 5 19.6V17.5Z" fill="#000000" fillOpacity="0.1" />
          <rect x="15.2" y="16.8" width="5.6" height="4.8" rx="1.8" fill={`url(#${uid}-handle)`} />
        </svg>
      );

    /* 3D clay certified doc with glossy ribbon seal (Ready Docs) */
    case 'readydocs':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-paper`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#E4EEFA" />
            </linearGradient>
            <radialGradient id={`${uid}-seal`} cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#8DE0A7" />
              <stop offset="65%" stopColor="#2EAE68" />
              <stop offset="100%" stopColor="#1D7D49" />
            </radialGradient>
            <radialGradient id={`${uid}-sh`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#1E3A5F" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#1E3A5F" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx="18" cy="31.5" rx="9.5" ry="2.2" fill={`url(#${uid}-sh)`} />
          <rect x="7" y="5.5" width="19" height="23.5" rx="4.2" fill={`url(#${uid}-paper)`} stroke="#D5E2F5" strokeWidth="1" />
          <rect x="10.2" y="10.2" width="12.5" height="2.2" rx="1.1" fill="#3B82F6" fillOpacity="0.7" />
          <rect x="10.2" y="14.5" width="9.5" height="2" rx="1" fill="#94A3B8" fillOpacity="0.58" />
          <rect x="10.2" y="18.6" width="7" height="2" rx="1" fill="#94A3B8" fillOpacity="0.44" />
          {/* 3D Green Check Seal */}
          <circle cx="24" cy="23.2" r="6.4" fill={`url(#${uid}-seal)`} stroke="#FFFFFF" strokeWidth="1.4" />
          <path d="M21.2 23.3L23.1 25.2L26.9 21.4" stroke="#FFFFFF" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    /* 3D clay coral toolbox / smart studio utilities */
    case 'tools':
    default:
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-box`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FF9E8D" />
              <stop offset="60%" stopColor="#E65D4C" />
              <stop offset="100%" stopColor="#B83B2E" />
            </linearGradient>
            <linearGradient id={`${uid}-bar`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#F1F5F9" />
              <stop offset="100%" stopColor="#94A3B8" />
            </linearGradient>
            <radialGradient id={`${uid}-sh`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#1E3A5F" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#1E3A5F" stopOpacity="0" />
            </radialGradient>
          </defs>
          <ellipse cx="18" cy="31.2" rx="10.5" ry="2.2" fill={`url(#${uid}-sh)`} />
          <path d="M13 11V8.6C13 7.3 14 6.4 15.2 6.4H20.8C22 6.4 23 7.3 23 8.6V11" stroke={`url(#${uid}-bar)`} strokeWidth="2.8" strokeLinecap="round" />
          <rect x="5" y="10.8" width="26" height="18" rx="5.2" fill={`url(#${uid}-box)`} />
          <rect x="7" y="12.4" width="22" height="2.4" rx="1.2" fill="#FFFFFF" fillOpacity="0.34" />
          <rect x="5" y="17.8" width="26" height="2.6" fill="#000000" fillOpacity="0.1" />
          <rect x="11" y="16.5" width="3.8" height="4.8" rx="1.3" fill="#FFF7F5" />
          <rect x="21.2" y="16.5" width="3.8" height="4.8" rx="1.3" fill="#FFF7F5" />
        </svg>
      );
  }
}

/**
 * True sculpted 3D clay viewfinder icons for AI Photo Editor size presets.
 * Features plump peach/cream portraits, cobalt shirts, soft ground shadows,
 * and glossy 3D badge emblems (e-Passport, Visa, Birth, Dual).
 */
export function AiSizePresetIcon({
  id,
  active,
}: {
  id: AiPhotoSizeId;
  active?: boolean;
}) {
  const uid = useId().replace(/:/g, '');
  const brColor = active ? '#2563EB' : '#64748B';

  return (
    <svg viewBox="0 0 36 36" className="w-7 h-7 transition-transform duration-150" fill="none" aria-hidden="true">
      <defs>
        <radialGradient id={`${uid}-skin`} cx="35%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#FFEAD1" />
          <stop offset="65%" stopColor="#F0BC90" />
          <stop offset="100%" stopColor="#D39264" />
        </radialGradient>
        <linearGradient id={`${uid}-shirt`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={active ? '#60A5FA' : '#93C5FD'} />
          <stop offset="100%" stopColor={active ? '#1D4ED8' : '#3B82F6'} />
        </linearGradient>
        <linearGradient id={`${uid}-shirt2`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#86EFAC" />
          <stop offset="100%" stopColor="#16A34A" />
        </linearGradient>
        <radialGradient id={`${uid}-sh`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#1E3A5F" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#1E3A5F" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="18" cy="31" rx="10" ry="2" fill={`url(#${uid}-sh)`} />
      {/* Soft rounded 3D viewfinder corners */}
      <path d="M5.5 11.5V7.5C5.5 6.4 6.4 5.5 7.5 5.5H11.5" stroke={brColor} strokeWidth="2.1" strokeLinecap="round" />
      <path d="M24.5 5.5H28.5C29.6 5.5 30.5 6.4 30.5 7.5V11.5" stroke={brColor} strokeWidth="2.1" strokeLinecap="round" />
      <path d="M5.5 24.5V28.5C5.5 29.6 6.4 30.5 7.5 30.5H11.5" stroke={brColor} strokeWidth="2.1" strokeLinecap="round" />
      <path d="M24.5 30.5H28.5C29.6 30.5 30.5 29.6 30.5 28.5V24.5" stroke={brColor} strokeWidth="2.1" strokeLinecap="round" />

      {id === 'dual' ? (
        <>
          <circle cx="22.8" cy="14.2" r="3.4" fill={`url(#${uid}-skin)`} />
          <path d="M17.5 25.5C18.1 21.4 20.1 19.6 22.8 19.6C25.5 19.6 27.5 21.4 28.1 25.5H17.5Z" fill={`url(#${uid}-shirt2)`} />
          <circle cx="13.8" cy="13.5" r="3.9" fill={`url(#${uid}-skin)`} />
          <path d="M8 26.2C8.7 21.4 10.9 19.3 13.8 19.3C16.7 19.3 18.9 21.4 19.6 26.2H8Z" fill={`url(#${uid}-shirt)`} />
          <circle cx="12.4" cy="12" r="1.1" fill="#FFFFFF" fillOpacity="0.45" />
        </>
      ) : (
        <>
          <circle cx="17.2" cy="13.8" r="4.4" fill={`url(#${uid}-skin)`} />
          <path d="M10.4 26.4C11.1 21.5 13.8 19.2 17.2 19.2C20.6 19.2 23.3 21.5 24 26.4H10.4Z" fill={`url(#${uid}-shirt)`} />
          <circle cx="15.6" cy="12.2" r="1.3" fill="#FFFFFF" fillOpacity="0.5" />
          {id === 'epass' && (
            <g>
              <circle cx="25.8" cy="24" r="5.2" fill="#2563EB" stroke="#FFFFFF" strokeWidth="1.2" />
              <rect x="23.4" y="21.4" width="4.8" height="5.2" rx="1" fill="#FDE68A" />
            </g>
          )}
          {id === 'visa' && (
            <g>
              <circle cx="25.8" cy="24" r="5.2" fill="#0D9488" stroke="#FFFFFF" strokeWidth="1.2" />
              <path d="M23.2 24.8L28.4 22.8M25.6 21.6L26.2 26.2" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" />
            </g>
          )}
          {id === 'birth' && (
            <g>
              <circle cx="25.8" cy="24" r="5.2" fill="#F59E0B" stroke="#FFFFFF" strokeWidth="1.2" />
              <rect x="23.8" y="21.2" width="4" height="5.6" rx="1.2" fill="#FFFFFF" />
              <line x1="24.6" y1="23.2" x2="27" y2="23.2" stroke="#D97706" strokeWidth="1.1" />
            </g>
          )}
        </>
      )}
    </svg>
  );
}

/**
 * True sculpted 3D clay miniature icons for all 14 AI Photo Editor instruction toggles.
 * Every icon uses smooth pastel-vibrant radial shading and crisp highlights.
 */
export function AiInstructionLineIcon({
  id,
  active,
}: {
  id: string;
  active?: boolean;
}) {
  const uid = useId().replace(/:/g, '');
  const glow = active ? 1 : 0.9;

  switch (id) {
    case 'beautify':
      return (
        <svg viewBox="0 0 32 32" className="w-6 h-6" style={{ opacity: glow }} fill="none" aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-f`} cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#FFE8CC" />
              <stop offset="100%" stopColor="#F0B584" />
            </radialGradient>
          </defs>
          <circle cx="15" cy="17" r="8.2" fill={`url(#${uid}-f)`} />
          <circle cx="12.2" cy="16" r="1" fill="#475569" />
          <circle cx="17.8" cy="16" r="1" fill="#475569" />
          <path d="M12.5 19.6C13.6 20.8 16.4 20.8 17.5 19.6" stroke="#C2410C" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M24 5.5L25 8.5L28 9.5L25 10.5L24 13.5L23 10.5L20 9.5L23 8.5Z" fill="#F59E0B" />
          <path d="M7 6.5L7.6 8.2L9.2 8.8L7.6 9.4L7 11L6.4 9.4L4.8 8.8L6.4 8.2Z" fill="#3B82F6" />
        </svg>
      );

    case 'smooth-skin':
      return (
        <svg viewBox="0 0 32 32" className="w-6 h-6" style={{ opacity: glow }} fill="none" aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-sk`} cx="35%" cy="30%" r="72%">
              <stop offset="0%" stopColor="#FFF0E1" />
              <stop offset="100%" stopColor="#F4BFA2" />
            </radialGradient>
          </defs>
          <rect x="8.5" y="6.5" width="15" height="19" rx="7.5" fill={`url(#${uid}-sk)`} />
          <circle cx="12" cy="19" r="2.2" fill="#FDA4AF" fillOpacity="0.6" />
          <circle cx="20" cy="19" r="2.2" fill="#FDA4AF" fillOpacity="0.6" />
          <path d="M12 15.2H14M18 15.2H20" stroke="#475569" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M13 21C14.5 22.2 17.5 22.2 19 21" stroke="#E11D48" strokeWidth="1.4" strokeLinecap="round" />
          <circle cx="24" cy="9" r="2.6" fill="#38BDF8" fillOpacity="0.85" />
        </svg>
      );

    case 'remove-oil':
      return (
        <svg viewBox="0 0 32 32" className="w-6 h-6" style={{ opacity: glow }} fill="none" aria-hidden="true">
          <circle cx="14.5" cy="17.5" r="8" fill="#FCD9BD" />
          <circle cx="12" cy="16.8" r="1" fill="#475569" />
          <circle cx="17" cy="16.8" r="1" fill="#475569" />
          <path d="M23 6.5C23 6.5 26.8 11 26.8 13.4C26.8 15.4 25.1 17 23 17C20.9 17 19.2 15.4 19.2 13.4C19.2 11 23 6.5 23 6.5Z" fill="#38BDF8" />
          <circle cx="21.8" cy="12.6" r="1" fill="#FFFFFF" fillOpacity="0.65" />
        </svg>
      );

    case 'brighten':
      return (
        <svg viewBox="0 0 32 32" className="w-6 h-6" style={{ opacity: glow }} fill="none" aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-sn`} cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="100%" stopColor="#F59E0B" />
            </radialGradient>
          </defs>
          <path d="M16 4V7.2M16 24.8V28M4 16H7.2M24.8 16H28M7.5 7.5L9.8 9.8M22.2 22.2L24.5 24.5M24.5 7.5L22.2 9.8M9.8 22.2L7.5 24.5" stroke="#FBBF24" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="16" cy="16" r="6.4" fill={`url(#${uid}-sn)`} />
          <ellipse cx="14" cy="13.5" rx="2.2" ry="1.2" transform="rotate(-24 14 13.5)" fill="#FFFFFF" fillOpacity="0.6" />
        </svg>
      );

    case 'studio-lighting':
      return (
        <svg viewBox="0 0 32 32" className="w-6 h-6" style={{ opacity: glow }} fill="none" aria-hidden="true">
          <path d="M6.5 11.5L17 7V21.5L6.5 17V11.5Z" fill="#334155" />
          <rect x="16" y="7" width="3" height="14.5" rx="1.5" fill="#FDE047" />
          <line x1="10.5" y1="18.5" x2="7.5" y2="26.5" stroke="#64748B" strokeWidth="2.4" strokeLinecap="round" />
          <line x1="13.5" y1="19.5" x2="16.5" y2="26.5" stroke="#64748B" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M21 10.5L26.5 8M21.5 14.5H27.5M21 18.5L26.5 21" stroke="#F59E0B" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );

    case 'head-straight':
      return (
        <svg viewBox="0 0 32 32" className="w-6 h-6" style={{ opacity: glow }} fill="none" aria-hidden="true">
          <ellipse cx="13.8" cy="16.5" rx="6.5" ry="8.4" fill="#FCD5B5" />
          <circle cx="11.5" cy="15.5" r="1" fill="#475569" />
          <circle cx="16.1" cy="15.5" r="1" fill="#475569" />
          <path d="M11.8 19.6C12.8 20.5 14.8 20.5 15.8 19.6" stroke="#C2410C" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M24.5 22.5V9.5M24.5 9.5L21.5 12.5M24.5 9.5L27.5 12.5" stroke="#2563EB" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'half-body':
      return (
        <svg viewBox="0 0 32 32" className="w-6 h-6" style={{ opacity: glow }} fill="none" aria-hidden="true">
          <circle cx="16" cy="10.8" r="4.6" fill="#FCD5B5" />
          <path d="M7.5 25C8.3 19.6 11.5 16.8 16 16.8C20.5 16.8 23.7 19.6 24.5 25H7.5Z" fill="#3B82F6" />
          <rect x="6" y="24.5" width="20" height="2.6" rx="1.3" fill="#1D4ED8" />
        </svg>
      );

    case 'mouth-closed':
      return (
        <svg viewBox="0 0 32 32" className="w-6 h-6" style={{ opacity: glow }} fill="none" aria-hidden="true">
          <circle cx="16" cy="16" r="9.2" fill="#FCD5B5" />
          <circle cx="12.5" cy="14" r="1.2" fill="#334155" />
          <circle cx="19.5" cy="14" r="1.2" fill="#334155" />
          <rect x="11.5" y="19" width="9" height="2.4" rx="1.2" fill="#EA580C" />
        </svg>
      );

    case 'crisp-dress':
      return (
        <svg viewBox="0 0 32 32" className="w-6 h-6" style={{ opacity: glow }} fill="none" aria-hidden="true">
          <path d="M10.5 7.5L16 10.5L21.5 7.5L27 12L24 16.5L22 15.2V25.5H10V15.2L8 16.5L5 12L10.5 7.5Z" fill="#3B82F6" />
          <path d="M13 8.8L16 12.2L19 8.8" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M24 5L24.8 7.2L27 8L24.8 8.8L24 11L23.2 8.8L21 8L23.2 7.2Z" fill="#F59E0B" />
        </svg>
      );

    case 'keep-moles':
      return (
        <svg viewBox="0 0 32 32" className="w-6 h-6" style={{ opacity: glow }} fill="none" aria-hidden="true">
          <circle cx="16" cy="16" r="9" fill="#FCD5B5" />
          <circle cx="12.8" cy="14.5" r="1.1" fill="#334155" />
          <circle cx="19.2" cy="14.5" r="1.1" fill="#334155" />
          <path d="M13 19.6C14.2 20.6 17.8 20.6 19 19.6" stroke="#C2410C" strokeWidth="1.4" strokeLinecap="round" />
          <circle cx="20.2" cy="18" r="1.9" fill="#78350F" />
        </svg>
      );

    case 'keep-nosepin':
      return (
        <svg viewBox="0 0 32 32" className="w-6 h-6" style={{ opacity: glow }} fill="none" aria-hidden="true">
          <path d="M16 7V18.5C16 20.6 14.5 22 12.5 22C10.8 22 9.8 20.8 9.8 19.5" stroke="#E0A880" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M16 18.5C16 20.6 17.5 22 19.5 22C21.2 22 22.2 20.8 22.2 19.5" stroke="#E0A880" strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="20.5" cy="18.2" r="3" fill="#F59E0B" stroke="#FEF3C7" strokeWidth="1.1" />
        </svg>
      );

    case 'neat-hair':
      return (
        <svg viewBox="0 0 32 32" className="w-6 h-6" style={{ opacity: glow }} fill="none" aria-hidden="true">
          <circle cx="16" cy="17.5" r="7.5" fill="#FCD5B5" />
          <path d="M8.5 16.5C8.5 10.5 11.8 7 16 7C20.2 7 23.5 10.5 23.5 16.5C21.5 13.8 19 12.8 16 12.8C13 12.8 10.5 13.8 8.5 16.5Z" fill="#1E293B" />
          <path d="M24 6.5L24.8 8.5L26.8 9.2L24.8 10L24 12L23.2 10L21.2 9.2L23.2 8.5Z" fill="#3B82F6" />
        </svg>
      );

    case 'lipstick':
      return (
        <svg viewBox="0 0 32 32" className="w-6 h-6" style={{ opacity: glow }} fill="none" aria-hidden="true">
          <path d="M13 15.5V9.5L19 6V15.5H13Z" fill="#F43F5E" />
          <rect x="11.5" y="15.5" width="9" height="4.2" rx="1.2" fill="#FBBF24" />
          <rect x="11.5" y="19.5" width="9" height="7.5" rx="1.8" fill="#1E293B" />
        </svg>
      );

    case 'custom':
    default:
      return (
        <svg viewBox="0 0 32 32" className="w-6 h-6" style={{ opacity: glow }} fill="none" aria-hidden="true">
          <rect x="5.5" y="8" width="17.5" height="17.5" rx="4" fill="#E0EEFF" stroke="#3B82F6" strokeWidth="1.4" />
          <path d="M13.5 18.5L23.5 8.5L26.5 11.5L16.5 21.5L12.5 22.5L13.5 18.5Z" fill="#2563EB" />
          <path d="M22.5 9.5L25.5 12.5" stroke="#FDE68A" strokeWidth="1.6" />
        </svg>
      );
  }
}
