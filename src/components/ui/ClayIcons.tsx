import React, { useId } from 'react';

export type ClayIconName =
  // Header & Global Controls
  | 'print'
  | 'download'
  | 'globe'
  | 'sun'
  | 'moon'
  | 'more'
  | 'resize'
  | 'undo'
  | 'redo'
  | 'check'
  | 'save'
  | 'folder-open'
  | 'help'
  | 'reset'
  | 'copy'
  | 'paste'
  | 'upload'
  | 'camera'
  | 'trash'
  | 'settings'
  | 'search'
  | 'crop'
  | 'palette'
  | 'sparkles'
  | 'sliders'
  | 'layers'
  | 'plus'
  | 'refresh'
  | 'brush'
  | 'eraser'
  | 'wand'
  | 'scissors'
  | 'users'
  | 'user'
  | 'id-card'
  | 'image'
  | 'file-pdf'
  | 'file-doc'
  | 'file-zip'
  | 'eye'
  | 'flip'
  | 'animate'
  | 'position'
  | 'style'
  // Custom Studio Tabs
  | 'tab-elements'
  | 'tab-templates'
  | 'tab-text'
  | 'tab-uploads'
  | 'tab-size'
  // Manual & Inspector Sub-tabs
  | 'tab-files'
  | 'tab-grid'
  | 'tab-paper'
  // Tools Dashboard (16 distinct 3D clay tools)
  | 'tool-scanner'
  | 'tool-watermark'
  | 'tool-govt-photo'
  | 'tool-resize'
  | 'tool-compress'
  | 'tool-convert'
  | 'tool-img-pdf'
  | 'tool-pdf-merge'
  | 'tool-pdf-split'
  | 'tool-pdf-organize'
  | 'tool-pdf-number'
  | 'tool-pdf-compress'
  | 'tool-pdf-img'
  | 'tool-ocr'
  | 'tool-pdf-text'
  | 'tool-converter';

/**
 * Unified library of sculpted matte-glossy 3D clay miniature SVG icons.
 * Every icon uses unique SVG gradient IDs via React.useId(), soft ground contact
 * shadows, radial/linear shading, and specular highlights matching the cool
 * ice-blue/white tactile reference aesthetic.
 */
export const ClayIcon: React.FC<{
  name: ClayIconName;
  className?: string;
}> = ({ name, className = 'w-5 h-5' }) => {
  const uid = useId().replace(/:/g, '');

  const Shadow = ({ cx = 18, cy = 31, rx = 10, ry = 2.2 }: { cx?: number; cy?: number; rx?: number; ry?: number }) => (
    <>
      <defs>
        <radialGradient id={`${uid}-sh`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#1E3A5F" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#1E3A5F" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={`url(#${uid}-sh)`} />
    </>
  );

  switch (name) {
    /* 3D Clay Printer */
    case 'print':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={11} />
          <defs>
            <linearGradient id={`${uid}-b`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#CFE0FA" />
            </linearGradient>
            <linearGradient id={`${uid}-t`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#60A5FA" />
              <stop offset="100%" stopColor="#2563EB" />
            </linearGradient>
          </defs>
          <rect x="10" y="5.5" width="16" height="9" rx="2.5" fill={`url(#${uid}-b)`} stroke="#C5D6F0" strokeWidth="0.9" />
          <rect x="5.5" y="12.5" width="25" height="12.5" rx="4.5" fill={`url(#${uid}-t)`} />
          <rect x="7.5" y="14" width="18" height="2.2" rx="1.1" fill="#FFFFFF" fillOpacity="0.34" />
          <circle cx="26.5" cy="17.5" r="1.4" fill="#86EFAC" />
          <rect x="10" y="20" width="16" height="10" rx="2.2" fill={`url(#${uid}-b)`} stroke="#C5D6F0" strokeWidth="0.9" />
          <rect x="12.8" y="23.2" width="10.4" height="1.8" rx="0.9" fill="#60A5FA" />
          <rect x="12.8" y="26.5" width="7" height="1.6" rx="0.8" fill="#94A3B8" />
        </svg>
      );

    /* 3D Clay Download / Export Arrow on Tray */
    case 'download':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={11} />
          <defs>
            <linearGradient id={`${uid}-a`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#7DD3FC" />
              <stop offset="100%" stopColor="#2563EB" />
            </linearGradient>
            <linearGradient id={`${uid}-t`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#E2ECFB" />
              <stop offset="100%" stopColor="#94B6E8" />
            </linearGradient>
          </defs>
          <rect x="5.5" y="22.5" width="25" height="6.8" rx="3.2" fill={`url(#${uid}-t)`} />
          <rect x="7.5" y="23.8" width="18" height="1.6" rx="0.8" fill="#FFFFFF" fillOpacity="0.65" />
          <path d="M15 6.5C15 5.4 15.9 4.5 17 4.5H19C20.1 4.5 21 5.4 21 6.5V14.5H24.6C26 14.5 26.8 16.2 25.8 17.2L19.4 23.6C18.6 24.4 17.4 24.4 16.6 23.6L10.2 17.2C9.2 16.2 10 14.5 11.4 14.5H15V6.5Z" fill={`url(#${uid}-a)`} />
          <ellipse cx="16.8" cy="10.2" rx="1.4" ry="4" fill="#FFFFFF" fillOpacity="0.32" />
        </svg>
      );

    /* 3D Clay Globe (directly inspired by reference's Buy Internet globe!) */
    case 'globe':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={9.5} />
          <defs>
            <radialGradient id={`${uid}-g`} cx="32%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#9CEBE2" />
              <stop offset="50%" stopColor="#3CB7BD" />
              <stop offset="100%" stopColor="#1D758F" />
            </radialGradient>
          </defs>
          <circle cx="18" cy="17.5" r="11" fill={`url(#${uid}-g)`} />
          <ellipse cx="18" cy="17.5" rx="5.2" ry="10.8" stroke="#FFFFFF" strokeWidth="1.4" strokeOpacity="0.68" />
          <path d="M7.5 15.5C12.5 13.5 23.5 13.5 28.5 15.5" stroke="#FFFFFF" strokeWidth="1.4" strokeOpacity="0.68" strokeLinecap="round" />
          <path d="M7.8 20.8C13 18.8 23 18.8 28.2 20.8" stroke="#FFFFFF" strokeWidth="1.3" strokeOpacity="0.52" strokeLinecap="round" />
          <ellipse cx="13.5" cy="11.5" rx="3.4" ry="1.8" transform="rotate(-24 13.5 11.5)" fill="#FFFFFF" fillOpacity="0.48" />
        </svg>
      );

    /* 3D Clay Sun (Light Mode) */
    case 'sun':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={8} />
          <defs>
            <radialGradient id={`${uid}-s`} cx="34%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#FFF6B8" />
              <stop offset="55%" stopColor="#FBBF24" />
              <stop offset="100%" stopColor="#D97706" />
            </radialGradient>
          </defs>
          <path d="M18 4V7.5M18 27.5V31M4 17.5H7.5M28.5 17.5H32M8.1 7.6L10.6 10.1M25.4 24.9L27.9 27.4M27.9 7.6L25.4 10.1M10.6 24.9L8.1 27.4" stroke="#F59E0B" strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="18" cy="17.5" r="7.6" fill={`url(#${uid}-s)`} />
          <ellipse cx="15.4" cy="14.5" rx="2.8" ry="1.5" transform="rotate(-25 15.4 14.5)" fill="#FFFFFF" fillOpacity="0.55" />
        </svg>
      );

    /* 3D Clay Crescent Moon (Dark Mode) */
    case 'moon':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={8.5} />
          <defs>
            <radialGradient id={`${uid}-m`} cx="32%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#C7D2FE" />
              <stop offset="55%" stopColor="#6366F1" />
              <stop offset="100%" stopColor="#3730A3" />
            </radialGradient>
          </defs>
          <path d="M23.5 21.8C17.4 21.8 13.5 17.9 13.5 11.8C13.5 9.8 14.1 7.9 15.1 6.3C10.2 7.4 6.5 11.8 6.5 17.1C6.5 23.2 11.4 28.2 17.6 28.2C22.5 28.2 26.6 25.1 28.1 20.8C26.7 21.4 25.1 21.8 23.5 21.8Z" fill={`url(#${uid}-m)`} />
          <circle cx="24" cy="10.5" r="2.2" fill="#FDE68A" />
          <circle cx="28" cy="15.2" r="1.2" fill="#BAE6FD" />
        </svg>
      );

    /* 3D Clay Three Dots Menu */
    case 'more':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <defs>
            <radialGradient id={`${uid}-d1`} cx="32%" cy="28%" r="70%">
              <stop offset="0%" stopColor="#93C5FD" />
              <stop offset="100%" stopColor="#2563EB" />
            </radialGradient>
            <radialGradient id={`${uid}-d2`} cx="32%" cy="28%" r="70%">
              <stop offset="0%" stopColor="#A5B4FC" />
              <stop offset="100%" stopColor="#4F46E5" />
            </radialGradient>
            <radialGradient id={`${uid}-d3`} cx="32%" cy="28%" r="70%">
              <stop offset="0%" stopColor="#6EE7B7" />
              <stop offset="100%" stopColor="#059669" />
            </radialGradient>
          </defs>
          <circle cx="8.5" cy="18" r="4" fill={`url(#${uid}-d1)`} />
          <circle cx="18" cy="18" r="4" fill={`url(#${uid}-d2)`} />
          <circle cx="27.5" cy="18" r="4" fill={`url(#${uid}-d3)`} />
          <circle cx="7.4" cy="16.8" r="1.1" fill="#FFFFFF" fillOpacity="0.6" />
          <circle cx="16.9" cy="16.8" r="1.1" fill="#FFFFFF" fillOpacity="0.6" />
          <circle cx="26.4" cy="16.8" r="1.1" fill="#FFFFFF" fillOpacity="0.6" />
        </svg>
      );

    /* 3D Clay Resize Frame */
    case 'resize':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={10} />
          <defs>
            <linearGradient id={`${uid}-r`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#7DD3FC" />
              <stop offset="100%" stopColor="#2563EB" />
            </linearGradient>
          </defs>
          <rect x="6" y="6" width="24" height="24" rx="6" fill={`url(#${uid}-r)`} />
          <path d="M12.5 18V12.5H18M23.5 18V23.5H18M12.8 12.8L23.2 23.2" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    /* 3D Clay Undo */
    case 'undo':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-u`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#94B6F2" />
              <stop offset="100%" stopColor="#3B68D6" />
            </linearGradient>
          </defs>
          <path d="M13 11L7 17L13 23" stroke={`url(#${uid}-u)`} strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M8.5 17H21C25.4 17 29 20.6 29 25V26" stroke={`url(#${uid}-u)`} strokeWidth="3.8" strokeLinecap="round" />
        </svg>
      );

    /* 3D Clay Redo */
    case 'redo':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={`${uid}-rd`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#94B6F2" />
              <stop offset="100%" stopColor="#3B68D6" />
            </linearGradient>
          </defs>
          <path d="M23 11L29 17L23 23" stroke={`url(#${uid}-rd)`} strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M27.5 17H15C10.6 17 7 20.6 7 25V26" stroke={`url(#${uid}-rd)`} strokeWidth="3.8" strokeLinecap="round" />
        </svg>
      );

    /* 3D Clay Check / Saved */
    case 'check':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={9.5} />
          <defs>
            <radialGradient id={`${uid}-c`} cx="32%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#86EFAC" />
              <stop offset="60%" stopColor="#22C55E" />
              <stop offset="100%" stopColor="#15803D" />
            </radialGradient>
          </defs>
          <circle cx="18" cy="17.5" r="11" fill={`url(#${uid}-c)`} />
          <ellipse cx="14" cy="12" rx="3.4" ry="1.6" transform="rotate(-24 14 12)" fill="#FFFFFF" fillOpacity="0.45" />
          <path d="M12.5 17.8L16.2 21.5L23.5 14" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    /* 3D Clay Save Floppy */
    case 'save':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={10} />
          <defs>
            <linearGradient id={`${uid}-sv`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#818CF8" />
              <stop offset="100%" stopColor="#4338CA" />
            </linearGradient>
          </defs>
          <path d="M6.5 9.5C6.5 7.6 8 6 10 6H23.2L29.5 12.3V26.5C29.5 28.4 28 30 26 30H10C8 30 6.5 28.4 6.5 26.5V9.5Z" fill={`url(#${uid}-sv)`} />
          <rect x="11" y="6" width="11.5" height="8" rx="1.6" fill="#E0E7FF" />
          <rect x="11" y="19" width="14" height="8.5" rx="2.2" fill="#FFFFFF" />
          <rect x="13.5" y="21.5" width="9" height="1.8" rx="0.9" fill="#818CF8" />
        </svg>
      );

    /* 3D Clay Folder Open */
    case 'folder-open':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={11} />
          <defs>
            <linearGradient id={`${uid}-fb`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FCD34D" />
              <stop offset="100%" stopColor="#D97706" />
            </linearGradient>
            <linearGradient id={`${uid}-ff`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FDE68A" />
              <stop offset="100%" stopColor="#F59E0B" />
            </linearGradient>
          </defs>
          <path d="M5 11.5C5 9.6 6.6 8 8.5 8H14L17 11H27.5C29.4 11 31 12.6 31 14.5V25C31 27.2 29.2 29 27 29H9C6.8 29 5 27.2 5 25V11.5Z" fill={`url(#${uid}-fb)`} />
          <rect x="7" y="15.5" width="22" height="13.5" rx="3.8" fill={`url(#${uid}-ff)`} />
          <rect x="9" y="17.2" width="15" height="2" rx="1" fill="#FFFFFF" fillOpacity="0.45" />
        </svg>
      );

    /* 3D Clay Help / Question */
    case 'help':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={9.5} />
          <defs>
            <radialGradient id={`${uid}-h`} cx="32%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#93C5FD" />
              <stop offset="100%" stopColor="#1D4ED8" />
            </radialGradient>
          </defs>
          <circle cx="18" cy="17.5" r="11" fill={`url(#${uid}-h)`} />
          <path d="M14.8 14.2C14.8 12.3 16.3 11 18.2 11C20.2 11 21.5 12.2 21.5 14C21.5 15.8 19.6 16.5 18.4 17.6C18.1 17.9 18 18.4 18 19.2" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="18" cy="23.2" r="1.6" fill="#FFFFFF" />
        </svg>
      );

    /* 3D Clay Reset / Refresh */
    case 'reset':
    case 'refresh':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={9.5} />
          <defs>
            <linearGradient id={`${uid}-rf`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FB923C" />
              <stop offset="100%" stopColor="#EA580C" />
            </linearGradient>
          </defs>
          <circle cx="18" cy="17.5" r="11" fill={name === 'reset' ? '#FEE2E2' : '#DBEAFE'} />
          <path d="M24.2 17.5A6.2 6.2 0 1 1 22.3 13" stroke={name === 'reset' ? '#DC2626' : `url(#${uid}-rf)`} strokeWidth="2.8" strokeLinecap="round" />
          <path d="M23 9.2V13.8H18.4" stroke={name === 'reset' ? '#DC2626' : '#EA580C'} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    /* 3D Clay Copy */
    case 'copy':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={10} />
          <defs>
            <linearGradient id={`${uid}-cb`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#93C5FD" />
              <stop offset="100%" stopColor="#2563EB" />
            </linearGradient>
          </defs>
          <rect x="12" y="5.5" width="16.5" height="20.5" rx="4" fill={`url(#${uid}-cb)`} />
          <rect x="7.5" y="10" width="16.5" height="20" rx="4" fill="#FFFFFF" stroke="#CBD9EE" strokeWidth="1.2" />
          <rect x="11" y="15" width="9.5" height="2" rx="1" fill="#60A5FA" />
          <rect x="11" y="19.5" width="7" height="2" rx="1" fill="#94A3B8" />
        </svg>
      );

    /* 3D Clay Paste Clipboard */
    case 'paste':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={10} />
          <defs>
            <linearGradient id={`${uid}-p`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#5EEAD4" />
              <stop offset="100%" stopColor="#0D9488" />
            </linearGradient>
          </defs>
          <rect x="7.5" y="8" width="21" height="22" rx="4.5" fill={`url(#${uid}-p)`} />
          <rect x="13" y="4.8" width="10" height="5.5" rx="2.4" fill="#FCD34D" />
          <rect x="11" y="13" width="14" height="13.5" rx="2.5" fill="#FFFFFF" />
          <rect x="13.5" y="16.5" width="9" height="1.9" rx="0.95" fill="#0D9488" />
          <rect x="13.5" y="20.5" width="6.5" height="1.9" rx="0.95" fill="#94A3B8" />
        </svg>
      );

    /* 3D Clay Upload Cloud */
    case 'upload':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={11.5} />
          <defs>
            <linearGradient id={`${uid}-up`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#C9DFFB" />
            </linearGradient>
            <linearGradient id={`${uid}-ua`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#60A5FA" />
              <stop offset="100%" stopColor="#1D4ED8" />
            </linearGradient>
          </defs>
          <path d="M10.5 26.5H25.8C28.7 26.5 31 24.2 31 21.3C31 18.6 29 16.4 26.4 16.1C25.5 11.4 21.4 8 16.5 8C11.3 8 7 12.1 6.6 17.2C4.6 18 3.5 19.8 3.5 21.8C3.5 24.4 5.7 26.5 8.5 26.5H10.5Z" fill={`url(#${uid}-up)`} stroke="#BFD4F5" strokeWidth="1" />
          <path d="M18 13L12.5 18.5H16V24.5H20V18.5H23.5L18 13Z" fill={`url(#${uid}-ua)`} />
        </svg>
      );

    /* 3D Clay Camera */
    case 'camera':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={11.5} />
          <defs>
            <linearGradient id={`${uid}-cm`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#7DD3FC" />
              <stop offset="100%" stopColor="#2563EB" />
            </linearGradient>
            <radialGradient id={`${uid}-cl`} cx="35%" cy="32%" r="70%">
              <stop offset="0%" stopColor="#1E293B" />
              <stop offset="65%" stopColor="#0F172A" />
              <stop offset="100%" stopColor="#3B82F6" />
            </radialGradient>
          </defs>
          <path d="M12.5 10L14.2 7.2H21.8L23.5 10H27.5C29.7 10 31.5 11.8 31.5 14V24.5C31.5 26.7 29.7 28.5 27.5 28.5H8.5C6.3 28.5 4.5 26.7 4.5 24.5V14C4.5 11.8 6.3 10 8.5 10H12.5Z" fill={`url(#${uid}-cm)`} />
          <circle cx="18" cy="19.2" r="6.2" fill="#E0EEFF" />
          <circle cx="18" cy="19.2" r="4.5" fill={`url(#${uid}-cl)`} />
          <circle cx="16.4" cy="17.6" r="1.4" fill="#FFFFFF" fillOpacity="0.85" />
          <circle cx="26.5" cy="14" r="1.4" fill="#FDE68A" />
        </svg>
      );

    /* 3D Clay Trash */
    case 'trash':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={9.5} />
          <defs>
            <linearGradient id={`${uid}-tr`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FCA5A5" />
              <stop offset="100%" stopColor="#DC2626" />
            </linearGradient>
          </defs>
          <path d="M14 8.5V6.8C14 6 14.7 5.3 15.5 5.3H20.5C21.3 5.3 22 6 22 6.8V8.5" stroke="#EF4444" strokeWidth="2.4" strokeLinecap="round" />
          <rect x="6.5" y="8.5" width="23" height="3.8" rx="1.9" fill="#EF4444" />
          <path d="M9.5 13.5H26.5L25.2 26.8C25 28.6 23.5 30 21.7 30H14.3C12.5 30 11 28.6 10.8 26.8L9.5 13.5Z" fill={`url(#${uid}-tr)`} />
          <rect x="14" y="16.5" width="2" height="9.5" rx="1" fill="#FFFFFF" fillOpacity="0.6" />
          <rect x="20" y="16.5" width="2" height="9.5" rx="1" fill="#FFFFFF" fillOpacity="0.6" />
        </svg>
      );

    /* 3D Clay Settings Gear */
    case 'settings':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={9.5} />
          <defs>
            <linearGradient id={`${uid}-st`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#CBD5E1" />
              <stop offset="100%" stopColor="#475569" />
            </linearGradient>
          </defs>
          <circle cx="18" cy="17.5" r="10.2" stroke={`url(#${uid}-st)`} strokeWidth="5.2" strokeDasharray="4.6 3.5" />
          <circle cx="18" cy="17.5" r="7.2" fill={`url(#${uid}-st)`} />
          <circle cx="18" cy="17.5" r="3.4" fill="#FFFFFF" />
        </svg>
      );

    /* 3D Clay Search Loupe */
    case 'search':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={9.5} />
          <defs>
            <radialGradient id={`${uid}-sr`} cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#E0F2FE" />
              <stop offset="70%" stopColor="#60A5FA" />
              <stop offset="100%" stopColor="#2563EB" />
            </radialGradient>
          </defs>
          <path d="M22.5 22L29.5 29" stroke="#1E40AF" strokeWidth="4.2" strokeLinecap="round" />
          <circle cx="16.2" cy="15.8" r="9.4" fill={`url(#${uid}-sr)`} stroke="#FFFFFF" strokeWidth="2" />
          <ellipse cx="13.2" cy="12.5" rx="3.2" ry="1.5" transform="rotate(-32 13.2 12.5)" fill="#FFFFFF" fillOpacity="0.65" />
        </svg>
      );

    /* 3D Clay Crop */
    case 'crop':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={10} />
          <defs>
            <linearGradient id={`${uid}-cr`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#34D399" />
              <stop offset="100%" stopColor="#059669" />
            </linearGradient>
          </defs>
          <path d="M11 6V23.5C11 24.9 12.1 26 13.5 26H30" stroke={`url(#${uid}-cr)`} strokeWidth="3.8" strokeLinecap="round" />
          <path d="M6 11H23.5C24.9 11 26 12.1 26 13.5V30" stroke="#3B82F6" strokeWidth="3.8" strokeLinecap="round" />
        </svg>
      );

    /* 3D Clay Palette */
    case 'palette':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={10.5} />
          <defs>
            <radialGradient id={`${uid}-pl`} cx="35%" cy="30%" r="72%">
              <stop offset="0%" stopColor="#FEF3C7" />
              <stop offset="100%" stopColor="#E2B97B" />
            </radialGradient>
          </defs>
          <path d="M18 6C11.4 6 6 11.1 6 17.5C6 23.9 11.4 29 18 29C20.2 29 21.8 27.6 21.8 25.8C21.8 24.9 21.4 24.1 20.9 23.5C20.4 22.9 20.4 21.9 21.1 21.4C21.6 21 22.3 20.9 23 20.9H25.2C28 20.9 30 18.9 30 16.2C30 10.6 24.6 6 18 6Z" fill={`url(#${uid}-pl)`} />
          <circle cx="12.5" cy="14" r="2.2" fill="#EF4444" />
          <circle cx="18.2" cy="11.2" r="2.2" fill="#3B82F6" />
          <circle cx="24" cy="14.2" r="2.2" fill="#10B981" />
          <circle cx="11.8" cy="20.5" r="2.2" fill="#8B5CF6" />
        </svg>
      );

    /* 3D Clay Sparkles / AI Magic */
    case 'sparkles':
    case 'wand':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={9} />
          <defs>
            <linearGradient id={`${uid}-sp`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#A78BFA" />
              <stop offset="55%" stopColor="#6366F1" />
              <stop offset="100%" stopColor="#2563EB" />
            </linearGradient>
            <linearGradient id={`${uid}-sg`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="100%" stopColor="#F59E0B" />
            </linearGradient>
          </defs>
          <path d="M16.5 5L19.4 13.6L28 16.5L19.4 19.4L16.5 28L13.6 19.4L5 16.5L13.6 13.6Z" fill={`url(#${uid}-sp)`} />
          <path d="M26.5 5L27.8 8.7L31.5 10L27.8 11.3L26.5 15L25.2 11.3L21.5 10L25.2 8.7Z" fill={`url(#${uid}-sg)`} />
          <circle cx="9.5" cy="25.5" r="2.2" fill={`url(#${uid}-sg)`} />
        </svg>
      );

    /* 3D Clay Sliders / Adjust */
    case 'sliders':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={10} />
          <rect x="6" y="10" width="24" height="3.2" rx="1.6" fill="#CBD5E1" />
          <circle cx="14" cy="11.6" r="4" fill="#3B82F6" stroke="#FFFFFF" strokeWidth="1.2" />
          <rect x="6" y="18.2" width="24" height="3.2" rx="1.6" fill="#CBD5E1" />
          <circle cx="23" cy="19.8" r="4" fill="#10B981" stroke="#FFFFFF" strokeWidth="1.2" />
          <rect x="6" y="26.2" width="24" height="3.2" rx="1.6" fill="#CBD5E1" />
          <circle cx="16.5" cy="27.8" r="4" fill="#F59E0B" stroke="#FFFFFF" strokeWidth="1.2" />
        </svg>
      );

    /* 3D Clay Layers / Position */
    case 'layers':
    case 'position':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={11} />
          <defs>
            <linearGradient id={`${uid}-l1`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#93C5FD" />
              <stop offset="100%" stopColor="#2563EB" />
            </linearGradient>
          </defs>
          <path d="M18 20L6 25.5L18 30.5L30 25.5L18 20Z" fill="#94A3B8" />
          <path d="M18 13.5L6 19L18 24L30 19L18 13.5Z" fill="#38BDF8" />
          <path d="M18 6.5L6 12L18 17.5L30 12L18 6.5Z" fill={`url(#${uid}-l1)`} />
        </svg>
      );

    /* 3D Clay Plus */
    case 'plus':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={9.5} />
          <defs>
            <radialGradient id={`${uid}-pl2`} cx="32%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#93C5FD" />
              <stop offset="100%" stopColor="#2563EB" />
            </radialGradient>
          </defs>
          <circle cx="18" cy="17.5" r="11" fill={`url(#${uid}-pl2)`} />
          <path d="M18 12V23M12.5 17.5H23.5" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );

    /* 3D Clay Brush */
    case 'brush':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={10} />
          <path d="M27.5 6.5C29 8 29 10.5 27.5 12L18.5 21L14.5 17L23.5 8C25 6.5 26 5 27.5 6.5Z" fill="#F59E0B" />
          <path d="M14.5 17L18.5 21C17 25 14 28.5 8.5 28.5C9.5 26.5 10.2 24.5 10.5 22.5C11 19.5 12.5 18 14.5 17Z" fill="#3B82F6" />
        </svg>
      );

    /* 3D Clay Eraser */
    case 'eraser':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={10.5} />
          <path d="M18.5 7.5L28 17C29.5 18.5 29.5 21 28 22.5L21 29.5H13.5L7.5 23.5C6 22 6 19.5 7.5 18L18.5 7.5Z" fill="#FB7185" />
          <path d="M12.5 13.5L22 23L16 29H13.5L7.5 23C6.2 21.7 6.2 19.7 7.5 18.4L12.5 13.5Z" fill="#FFFFFF" stroke="#FDA4AF" strokeWidth="1" />
        </svg>
      );

    /* 3D Clay Scissors */
    case 'scissors':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={10} />
          <path d="M11 12.5L27 24.5" stroke="#64748B" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M11 23.5L27 11.5" stroke="#94A3B8" strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="10.5" cy="12" r="4.2" fill="#F87171" stroke="#FFFFFF" strokeWidth="1.2" />
          <circle cx="10.5" cy="24" r="4.2" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="1.2" />
        </svg>
      );

    /* 3D Clay Flip */
    case 'flip':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={10.5} />
          <line x1="18" y1="6" x2="18" y2="29" stroke="#64748B" strokeWidth="2.2" strokeDasharray="3 3" strokeLinecap="round" />
          <path d="M14.5 10L6 24.5H14.5V10Z" fill="#3B82F6" />
          <path d="M21.5 10L30 24.5H21.5V10Z" fill="#93C5FD" />
        </svg>
      );

    /* 3D Clay Animate / Play */
    case 'animate':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={9.5} />
          <defs>
            <radialGradient id={`${uid}-an`} cx="32%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#F9A8D4" />
              <stop offset="100%" stopColor="#EC4899" />
            </radialGradient>
          </defs>
          <circle cx="18" cy="17.5" r="11" fill={`url(#${uid}-an)`} />
          <path d="M15.2 12.2L23.5 17.5L15.2 22.8V12.2Z" fill="#FFFFFF" />
        </svg>
      );

    /* 3D Clay Style / Eye */
    case 'style':
    case 'eye':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={10.5} />
          <path d="M4.5 17.5C7.5 11.5 12.4 8.5 18 8.5C23.6 8.5 28.5 11.5 31.5 17.5C28.5 23.5 23.6 26.5 18 26.5C12.4 26.5 7.5 23.5 4.5 17.5Z" fill="#E0EEFF" stroke="#60A5FA" strokeWidth="1.4" />
          <circle cx="18" cy="17.5" r="5.2" fill="#2563EB" />
          <circle cx="18" cy="17.5" r="2.2" fill="#0F172A" />
          <circle cx="16.2" cy="15.8" r="1.4" fill="#FFFFFF" />
        </svg>
      );

    /* 3D Clay Users (Dual) / User */
    case 'users':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={11.5} />
          <circle cx="22.5" cy="13.5" r="4.2" fill="#93C5FD" />
          <path d="M16.5 26C17.2 21.6 19.6 19.6 22.5 19.6C25.5 19.6 27.9 21.6 28.6 26H16.5Z" fill="#60A5FA" />
          <circle cx="13.5" cy="12.5" r="4.8" fill="#FDBA74" />
          <path d="M6.5 27C7.2 21.8 10 19.5 13.5 19.5C17 19.5 19.8 21.8 20.5 27H6.5Z" fill="#2563EB" />
        </svg>
      );

    case 'user':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={9.5} />
          <circle cx="18" cy="12.5" r="5.5" fill="#FDBA74" />
          <path d="M8.5 27.5C9.4 21.8 13 19.2 18 19.2C23 19.2 26.6 21.8 27.5 27.5H8.5Z" fill="#2563EB" />
        </svg>
      );

    /* 3D Clay Image */
    case 'image':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={11} />
          <rect x="5.5" y="7" width="25" height="22" rx="5" fill="#38BDF8" />
          <path d="M5.5 24.5L12.5 17.5L18.5 23L23 18.5L30.5 25V24C30.5 26.8 28.3 29 25.5 29H10.5C7.7 29 5.5 26.8 5.5 24.5Z" fill="#22C55E" />
          <circle cx="24" cy="13" r="2.8" fill="#FDE047" />
        </svg>
      );

    /* 3D Clay ID Card / Files / Paper */
    case 'id-card':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={11.5} />
          <rect x="4" y="8.5" width="28" height="19" rx="4.5" fill="#2563EB" />
          <rect x="7" y="13" width="7.2" height="9" rx="2" fill="#E0EEFF" />
          <circle cx="10.6" cy="16.2" r="1.8" fill="#3B82F6" />
          <rect x="17" y="14" width="11.5" height="2.4" rx="1.2" fill="#FFFFFF" />
          <rect x="17" y="19" width="8.5" height="2" rx="1" fill="#BFDBFE" />
        </svg>
      );

    case 'file-pdf':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={9.5} />
          <path d="M8.5 8C8.5 6.3 9.8 5 11.5 5H21.2L27.5 11.3V26.5C27.5 28.2 26.2 29.5 24.5 29.5H11.5C9.8 29.5 8.5 28.2 8.5 26.5V8Z" fill="#FFFFFF" stroke="#FECACA" strokeWidth="1.2" />
          <path d="M21 5L27.5 11.5H23.2C22 11.5 21 10.5 21 9.3V5Z" fill="#EF4444" />
          <rect x="10.5" y="17.5" width="15" height="6.8" rx="2" fill="#EF4444" />
          <text x="18" y="22.6" textAnchor="middle" fill="#FFFFFF" fontSize="4.9" fontWeight="800" fontFamily="sans-serif">PDF</text>
        </svg>
      );

    case 'file-doc':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={9.5} />
          <path d="M8.5 8C8.5 6.3 9.8 5 11.5 5H21.2L27.5 11.3V26.5C27.5 28.2 26.2 29.5 24.5 29.5H11.5C9.8 29.5 8.5 28.2 8.5 26.5V8Z" fill="#FFFFFF" stroke="#BFDBFE" strokeWidth="1.2" />
          <path d="M21 5L27.5 11.5H23.2C22 11.5 21 10.5 21 9.3V5Z" fill="#2563EB" />
          <rect x="12" y="15" width="12" height="2" rx="1" fill="#3B82F6" />
          <rect x="12" y="19.5" width="10" height="2" rx="1" fill="#93C5FD" />
          <rect x="12" y="24" width="7" height="2" rx="1" fill="#CBD5E1" />
        </svg>
      );

    case 'file-zip':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={10} />
          <rect x="7" y="6.5" width="22" height="23" rx="4.5" fill="#F59E0B" />
          <rect x="15.5" y="6.5" width="5" height="23" fill="#FEF3C7" fillOpacity="0.6" />
          <rect x="14.5" y="13" width="7" height="5" rx="1.8" fill="#B45309" />
        </svg>
      );

    /* ========== CUSTOM STUDIO 5 TABS (TRUE 3D CLAY) ========== */
    case 'tab-elements':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={10} />
          <circle cx="13" cy="13" r="6" fill="#F87171" />
          <path d="M24 7L30 18H18L24 7Z" fill="#34D399" />
          <rect x="7" y="20" width="11" height="10" rx="3" fill="#FBBF24" />
          <circle cx="24" cy="24.8" r="5.2" fill="#3B82F6" />
          <circle cx="11.2" cy="11" r="1.6" fill="#FFFFFF" fillOpacity="0.45" />
          <circle cx="22.4" cy="23" r="1.4" fill="#FFFFFF" fillOpacity="0.45" />
        </svg>
      );

    case 'tab-templates':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={10.5} />
          <rect x="5.5" y="6.5" width="12.5" height="12.5" rx="3.5" fill="#60A5FA" />
          <rect x="20" y="6.5" width="10.5" height="9" rx="3" fill="#A78BFA" />
          <rect x="5.5" y="21" width="12.5" height="8.5" rx="3" fill="#34D399" />
          <rect x="20" y="17.5" width="10.5" height="12" rx="3" fill="#FBBF24" />
          <rect x="7.5" y="8.2" width="6" height="1.8" rx="0.9" fill="#FFFFFF" fillOpacity="0.45" />
        </svg>
      );

    case 'tab-text':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={10} />
          <defs>
            <linearGradient id={`${uid}-tx`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#818CF8" />
              <stop offset="100%" stopColor="#3730A3" />
            </linearGradient>
          </defs>
          <rect x="5.5" y="5.5" width="25" height="24.5" rx="6" fill={`url(#${uid}-tx)`} />
          <rect x="7.5" y="7.2" width="18" height="2.2" rx="1.1" fill="#FFFFFF" fillOpacity="0.3" />
          <path d="M11 12.2H25M18 12.2V24" stroke="#FFFFFF" strokeWidth="3.6" strokeLinecap="round" />
        </svg>
      );

    case 'tab-uploads':
      return <ClayIcon name="upload" className={className} />;

    case 'tab-size':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={10.5} />
          <rect x="5.5" y="6.5" width="25" height="22.5" rx="5.5" fill="#E0EEFF" stroke="#3B82F6" strokeWidth="1.6" />
          <path d="M12.5 18V12.5H18M23.5 17.5V23H18M12.8 12.8L23.2 22.8" stroke="#2563EB" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    /* ========== MANUAL / INSPECTOR SUB-TABS ========== */
    case 'tab-files':
      return <ClayIcon name="folder-open" className={className} />;

    case 'tab-grid':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={10} />
          <rect x="6" y="6.5" width="10.5" height="10.5" rx="3" fill="#3B82F6" />
          <rect x="19.5" y="6.5" width="10.5" height="10.5" rx="3" fill="#60A5FA" />
          <rect x="6" y="19.5" width="10.5" height="10.5" rx="3" fill="#34D399" />
          <rect x="19.5" y="19.5" width="10.5" height="10.5" rx="3" fill="#3B82F6" />
        </svg>
      );

    case 'tab-paper':
      return <ClayIcon name="print" className={className} />;

    /* ========== ALL 16 TOOLS DASHBOARD 3D CLAY ICONS ========== */
    case 'tool-scanner':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={10.5} />
          <rect x="7" y="5.5" width="22" height="24" rx="4.5" fill="#FFFFFF" stroke="#99F6E4" strokeWidth="1.2" />
          <path d="M5 11V7C5 5.6 6.1 4.5 7.5 4.5H11.5M24.5 4.5H28.5C29.9 4.5 31 5.6 31 7V11M5 24V28C5 29.4 6.1 30.5 7.5 30.5H11.5M24.5 30.5H28.5C29.9 30.5 31 29.4 31 28V24" stroke="#0D9488" strokeWidth="2.4" strokeLinecap="round" />
          <rect x="10.5" y="11" width="15" height="2" rx="1" fill="#94A3B8" />
          <rect x="10.5" y="21" width="11" height="2" rx="1" fill="#CBD5E1" />
          <rect x="4" y="15.8" width="28" height="3" rx="1.5" fill="#14B8A6" />
        </svg>
      );

    case 'tool-watermark':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={10.5} />
          <rect x="6.5" y="5.5" width="21" height="24" rx="4.2" fill="#E0F2FE" stroke="#7DD3FC" strokeWidth="1.2" />
          <path d="M11 12H23M11 17H19" stroke="#0284C7" strokeWidth="2" strokeLinecap="round" />
          <path d="M21 15L29 23C30 24 30 25.5 29 26.5L25.5 30H20L16 26C15 25 15 23.5 16 22.5L21 15Z" fill="#06B6D4" />
          <path d="M19 21L24 26L20 30H18L16 28C15 27 15 25.5 16 24.5L19 21Z" fill="#FFFFFF" />
        </svg>
      );

    case 'tool-govt-photo':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={10.5} />
          <rect x="6.5" y="5" width="23" height="20.5" rx="4.5" fill="#4F46E5" />
          <circle cx="18" cy="12.6" r="3.8" fill="#FDE68A" />
          <path d="M12.2 21.8C12.8 18.6 15 17 18 17C21 17 23.2 18.6 23.8 21.8" fill="#E0E7FF" />
          <rect x="7" y="26.5" width="22" height="5" rx="2.5" fill="#FFFFFF" stroke="#C7D2FE" strokeWidth="1" />
          <path d="M11 29.2C13 27.6 15 30.2 17.5 28.6C20 27.2 22 30 25 28.8" stroke="#1E40AF" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );

    case 'tool-resize':
      return <ClayIcon name="resize" className={className} />;

    case 'tool-compress':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={10.5} />
          <rect x="6.5" y="13.5" width="23" height="16" rx="4.5" fill="#10B981" />
          <path d="M18 4.5V15M18 15L13 10.5M18 15L23 10.5" stroke="#059669" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="11" y="19" width="14" height="6" rx="2" fill="#D1FAE5" />
          <text x="18" y="23.6" textAnchor="middle" fill="#047857" fontSize="4.9" fontWeight="800" fontFamily="sans-serif">KB</text>
        </svg>
      );

    case 'tool-convert':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={10} />
          <circle cx="18" cy="17.5" r="11" fill="#FEF3C7" />
          <path d="M11 16C11.5 12 14.5 9.5 18.5 9.5C21.2 9.5 23.5 10.8 24.8 12.8" stroke="#F59E0B" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M25.5 9.2V13.8H21" stroke="#F59E0B" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M25 19.5C24.5 23.5 21.5 26 17.5 26C14.8 26 12.5 24.7 11.2 22.7" stroke="#EA580C" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M10.5 26.2V21.6H15" stroke="#EA580C" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'tool-img-pdf':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={10.5} />
          <rect x="5" y="7" width="16.5" height="16.5" rx="3.8" fill="#38BDF8" />
          <path d="M5 19.5L10 14.5L14.5 18.5L17.5 16L21.5 19.5V20C21.5 22 20 23.5 18 23.5H8.5C6.5 23.5 5 22 5 20V19.5Z" fill="#22C55E" />
          <rect x="14.5" y="13" width="16" height="17.5" rx="3.8" fill="#F43F5E" />
          <text x="22.5" y="23.8" textAnchor="middle" fill="#FFFFFF" fontSize="5.4" fontWeight="800" fontFamily="sans-serif">PDF</text>
        </svg>
      );

    case 'tool-pdf-merge':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={11} />
          <rect x="5" y="8" width="13.5" height="18" rx="3.2" fill="#38BDF8" />
          <rect x="17.5" y="8" width="13.5" height="18" rx="3.2" fill="#2563EB" />
          <circle cx="18" cy="17.5" r="5.5" fill="#FFFFFF" stroke="#93C5FD" strokeWidth="1.2" />
          <path d="M18 14.5V20.5M15 17.5H21" stroke="#2563EB" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );

    case 'tool-pdf-split':
      return <ClayIcon name="scissors" className={className} />;

    case 'tool-pdf-organize':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={10.5} />
          <rect x="6" y="6.5" width="10.5" height="10.5" rx="3" fill="#FB923C" />
          <rect x="19.5" y="6.5" width="10.5" height="10.5" rx="3" fill="#FBBF24" />
          <rect x="6" y="19.5" width="10.5" height="10.5" rx="3" fill="#38BDF8" />
          <rect x="19.5" y="19.5" width="10.5" height="10.5" rx="3" fill="#34D399" />
        </svg>
      );

    case 'tool-pdf-number':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={10} />
          <rect x="6.5" y="5.5" width="23" height="24.5" rx="5.5" fill="#334155" />
          <path d="M13 13.5H23M12 20.5H22M15.5 10L13.5 24.5M22.5 10L20.5 24.5" stroke="#F8FAFC" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );

    case 'tool-pdf-compress':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={10.5} />
          <rect x="6.5" y="6" width="23" height="24" rx="5" fill="#10B981" />
          <path d="M18 9V16M18 16L14 12.5M18 16L22 12.5M18 27V20M18 20L14 23.5M18 20L22 23.5" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'tool-pdf-img':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={10.5} />
          <rect x="5" y="6.5" width="15.5" height="19" rx="3.5" fill="#F43F5E" />
          <text x="12.7" y="18" textAnchor="middle" fill="#FFFFFF" fontSize="5" fontWeight="800" fontFamily="sans-serif">PDF</text>
          <rect x="14.5" y="12.5" width="16.5" height="16.5" rx="3.8" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="1.2" />
          <path d="M14.5 25L19.5 20L24 24L27 21.5L31 25V25.5C31 27.4 29.4 29 27.5 29H18C16.1 29 14.5 27.4 14.5 25.5V25Z" fill="#22C55E" />
          <circle cx="26.5" cy="17" r="2" fill="#FDE047" />
        </svg>
      );

    case 'tool-ocr':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={10.5} />
          <rect x="5.5" y="5.5" width="25" height="24.5" rx="6" fill="#0D9488" />
          <rect x="7.5" y="7.2" width="18" height="2.2" rx="1.1" fill="#FFFFFF" fillOpacity="0.28" />
          <text x="18" y="23" textAnchor="middle" fill="#FFFFFF" fontSize="14.5" fontWeight="800" fontFamily="'Hind Siliguri', sans-serif">অ</text>
        </svg>
      );

    case 'tool-pdf-text':
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={10} />
          <path d="M8.5 8C8.5 6.3 9.8 5 11.5 5H21.2L27.5 11.3V26.5C27.5 28.2 26.2 29.5 24.5 29.5H11.5C9.8 29.5 8.5 28.2 8.5 26.5V8Z" fill="#FEF3C7" stroke="#FCD34D" strokeWidth="1.2" />
          <path d="M21 5L27.5 11.5H23.2C22 11.5 21 10.5 21 9.3V5Z" fill="#F59E0B" />
          <path d="M13 15.5H23M18 15.5V24" stroke="#B45309" strokeWidth="2.8" strokeLinecap="round" />
        </svg>
      );

    case 'tool-converter':
    default:
      return (
        <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
          <Shadow rx={10.5} />
          <rect x="5" y="8" width="13" height="19" rx="3.5" fill="#2563EB" />
          <text x="11.5" y="20" textAnchor="middle" fill="#FFFFFF" fontSize="6" fontWeight="800" fontFamily="sans-serif">W</text>
          <rect x="18" y="9" width="13" height="19" rx="3.5" fill="#EF4444" />
          <text x="24.5" y="21" textAnchor="middle" fill="#FFFFFF" fontSize="5.5" fontWeight="800" fontFamily="sans-serif">PDF</text>
          <circle cx="18" cy="18" r="5" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1" />
          <path d="M15.5 17H20.5L19 15.5M20.5 19.5H15.5L17 21" stroke="#2563EB" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
};
