import React from 'react';
import { AiPhotoSizeId, StudioMode } from '../../types';

/**
 * Bespoke multi-tone studio navigation icons modeled directly on the reference screenshots
 * (Amber-Gold, White, Black + crisp category icon hues).
 */
export function StudioServiceIcon({
  mode,
  className = 'w-6 h-6',
}: {
  mode: StudioMode;
  className?: string;
}) {
  switch (mode) {
    case 'photo-editor':
      return (
        <svg viewBox="0 0 28 28" className={className} fill="none">
          <rect x="2" y="2" width="24" height="24" rx="7" fill="#E89005" />
          <path
            d="M7.5 18.8V9.2H11.6C13.7 9.2 15 10.4 15 12.2C15 14 13.7 15.2 11.6 15.2H9.6V18.8H7.5ZM9.6 13.4H11.4C12.4 13.4 13 12.9 13 12.2C13 11.5 12.4 11 11.4 11H9.6V13.4Z"
            fill="#FFFFFF"
          />
          <path
            d="M18.6 19C16.7 19 15.4 17.7 15.4 15.6C15.4 13.6 16.7 12.2 18.6 12.2C20.5 12.2 21.7 13.5 21.7 15.4V16.2H17.3C17.4 17.1 18 17.5 18.8 17.5C19.5 17.5 20 17.2 20.3 16.8L21.5 17.6C20.9 18.5 19.9 19 18.6 19ZM17.3 14.9H19.8C19.7 14.1 19.3 13.6 18.6 13.6C17.9 13.6 17.4 14.1 17.3 14.9Z"
            fill="#FFFFFF"
          />
          <circle cx="21.5" cy="7" r="1.4" fill="#FEF3C7" />
        </svg>
      );

    case 'passport':
      // Studio Editor / Manual Portrait Studio (Teal + Amber Accent)
      return (
        <svg viewBox="0 0 28 28" className={className} fill="none">
          <rect x="3" y="4" width="22" height="20" rx="5" fill="#ECFDF5" stroke="#0D9488" strokeWidth="1.6" />
          <circle cx="14" cy="11.5" r="3.4" fill="#0D9488" />
          <path d="M8.5 20.5C8.9 17.4 11.2 16 14 16C16.8 16 19.1 17.4 19.5 20.5" stroke="#0D9488" strokeWidth="1.8" strokeLinecap="round" />
          <rect x="18" y="6.2" width="4.2" height="2.4" rx="0.8" fill="#F59E0B" />
        </svg>
      );

    case 'bg-remover':
      // Remove BG / Magic Cutout Studio (Checkerboard + Amber Wand + Crisp Subject Silhouette)
      return (
        <svg viewBox="0 0 28 28" className={className} fill="none">
          <rect x="3" y="3.5" width="22" height="21" rx="4.5" fill="#FFFBF2" stroke="#111827" strokeWidth="1.5" />
          {/* Subtle transparency checkerboard pattern */}
          <rect x="4.5" y="5" width="4" height="4" rx="0.6" fill="#E2E8F0" />
          <rect x="12.5" y="5" width="4" height="4" rx="0.6" fill="#E2E8F0" />
          <rect x="8.5" y="9" width="4" height="4" rx="0.6" fill="#E2E8F0" />
          <rect x="4.5" y="13" width="4" height="4" rx="0.6" fill="#E2E8F0" />
          {/* Crisp cutout subject bottle/silhouette */}
          <path
            d="M11 22.5V16.2C11 14.8 12 13.8 13.4 13.8H16.6C18 13.8 19 14.8 19 16.2V22.5H11Z"
            fill="#111827"
          />
          <circle cx="15" cy="10" r="2.7" fill="#111827" />
          {/* Amber-Gold Magic Cutout Sparkle */}
          <path
            d="M20.5 6L21.3 8.2L23.5 9L21.3 9.8L20.5 12L19.7 9.8L17.5 9L19.7 8.2L20.5 6Z"
            fill="#E58D00"
          />
          <circle cx="7.5" cy="19.5" r="1.4" fill="#E58D00" />
        </svg>
      );

    case 'photoprint':
      // Bulk / Studio Photo Print (Fresh Emerald Green)
      return (
        <svg viewBox="0 0 28 28" className={className} fill="none">
          <rect x="6" y="4" width="17" height="17" rx="3.5" fill="#DCFCE7" stroke="#16A34A" strokeWidth="1.5" />
          <rect x="4" y="7" width="17" height="17" rx="3.5" fill="#FFFFFF" stroke="#16A34A" strokeWidth="1.6" />
          <circle cx="9.2" cy="12" r="1.8" fill="#F59E0B" />
          <path d="M6.5 20.5L10.5 16L13.5 18.8L16 15.8L19 20.5H6.5Z" fill="#16A34A" />
        </svg>
      );

    case 'nid':
      // Manual / Smart NID Card (Royal Blue + Amber)
      return (
        <svg viewBox="0 0 28 28" className={className} fill="none">
          <rect x="2.5" y="5.5" width="23" height="17" rx="3.5" fill="#EFF6FF" stroke="#2563EB" strokeWidth="1.6" />
          <rect x="5.5" y="9" width="6.5" height="8" rx="1.2" fill="#2563EB" />
          <circle cx="8.75" cy="11.8" r="1.4" fill="#FFFFFF" />
          <path d="M6.8 15.8C7.1 14.5 7.9 14 8.75 14C9.6 14 10.4 14.5 10.7 15.8" stroke="#FFFFFF" strokeWidth="1.2" strokeLinecap="round" />
          <line x1="14.5" y1="10.2" x2="22" y2="10.2" stroke="#1E40AF" strokeWidth="1.8" strokeLinecap="round" />
          <line x1="14.5" y1="13.8" x2="20.5" y2="13.8" stroke="#60A5FA" strokeWidth="1.6" strokeLinecap="round" />
          <line x1="14.5" y1="17.2" x2="18.5" y2="17.2" stroke="#F59E0B" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case 'lamination':
      // Dual Fold Lamination Card (Amber + Charcoal)
      return (
        <svg viewBox="0 0 28 28" className={className} fill="none">
          <rect x="2.5" y="6" width="10.5" height="16" rx="2.2" fill="#FFFBEB" stroke="#D97706" strokeWidth="1.6" />
          <rect x="15" y="6" width="10.5" height="16" rx="2.2" fill="#F8FAFC" stroke="#1E293B" strokeWidth="1.6" />
          <line x1="14" y1="4.5" x2="14" y2="23.5" stroke="#D97706" strokeWidth="1.4" strokeDasharray="2 2" />
          <circle cx="7.75" cy="11.5" r="2" fill="#D97706" />
          <line x1="17.2" y1="11" x2="23.2" y2="11" stroke="#334155" strokeWidth="1.5" strokeLinecap="round" />
          <line x1="17.2" y1="14.5" x2="22" y2="14.5" stroke="#64748B" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );

    case 'document':
      // My Files / Paper Print (Sky Blue Document matching "আমার ফাইল")
      return (
        <svg viewBox="0 0 28 28" className={className} fill="none">
          <path d="M6 4.5C6 3.67 6.67 3 7.5 3H17.5L22 7.5V23.5C22 24.33 21.33 25 20.5 25H7.5C6.67 25 6 24.33 6 23.5V4.5Z" fill="#EFF6FF" stroke="#3B82F6" strokeWidth="1.6" />
          <path d="M17 3V8H22" stroke="#3B82F6" strokeWidth="1.5" strokeLinejoin="round" />
          <line x1="9.5" y1="12.5" x2="18.5" y2="12.5" stroke="#2563EB" strokeWidth="1.7" strokeLinecap="round" />
          <line x1="9.5" y1="16.2" x2="18.5" y2="16.2" stroke="#60A5FA" strokeWidth="1.6" strokeLinecap="round" />
          <line x1="9.5" y1="19.8" x2="15" y2="19.8" stroke="#60A5FA" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case 'custom':
      // Custom Studio (Amber-Gold + Deep Charcoal + Warm Cream Bento Canvas Grid)
      return (
        <svg viewBox="0 0 28 28" className={className} fill="none">
          <rect x="3.5" y="3.5" width="9.5" height="9.5" rx="2.5" fill="#FFF4E0" stroke="#D97706" strokeWidth="1.6" />
          <rect x="15" y="3.5" width="9.5" height="9.5" rx="2.5" fill="#111827" stroke="#111827" strokeWidth="1.6" />
          <rect x="3.5" y="15" width="9.5" height="9.5" rx="2.5" fill="#FFFFFF" stroke="#1E293B" strokeWidth="1.6" />
          <rect x="15" y="15" width="9.5" height="9.5" rx="2.5" fill="#E58D00" />
          <path d="M19.75 17.4V22.1M17.4 19.75H22.1" stroke="#FFFFFF" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );

    case 'cv':
      // Job / CV Maker (Amber-Orange matching "চাকরি")
      return (
        <svg viewBox="0 0 28 28" className={className} fill="none">
          <circle cx="13" cy="13" r="8.2" fill="#FFF7ED" stroke="#EA580C" strokeWidth="1.7" />
          <path d="M18.8 18.8L23.5 23.5" stroke="#EA580C" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="13" cy="10.8" r="2.2" fill="#EA580C" />
          <path d="M9.5 16.5C10 14.7 11.4 14 13 14C14.6 14 16 14.7 16.5 16.5" stroke="#EA580C" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case 'readydocs':
      // Ready Docs (Charcoal & Gold Seal)
      return (
        <svg viewBox="0 0 28 28" className={className} fill="none">
          <rect x="5" y="3.5" width="16" height="21" rx="2.8" fill="#FFFFFF" stroke="#1E293B" strokeWidth="1.6" />
          <line x1="8.5" y1="9" x2="17.5" y2="9" stroke="#1E293B" strokeWidth="1.6" strokeLinecap="round" />
          <line x1="8.5" y1="12.8" x2="15.5" y2="12.8" stroke="#64748B" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="18.5" cy="19.5" r="4.8" fill="#F59E0B" stroke="#FFFFFF" strokeWidth="1.4" />
          <path d="M16.6 19.5L18 20.9L20.6 18.3" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'tools':
    default:
      // SohozTools / Image & PDF Tools (Rose-Red toolbox matching "সহজটুলস")
      return (
        <svg viewBox="0 0 28 28" className={className} fill="none">
          <path d="M10.5 7.5V5.8C10.5 5 11.1 4.5 11.9 4.5H16.1C16.9 4.5 17.5 5 17.5 5.8V7.5" stroke="#E11D48" strokeWidth="1.6" />
          <rect x="3.5" y="7.5" width="21" height="16" rx="3.5" fill="#FFF1F2" stroke="#E11D48" strokeWidth="1.6" />
          <path d="M3.5 13.5H24.5" stroke="#E11D48" strokeWidth="1.5" />
          <rect x="11.5" y="11.5" width="5" height="4" rx="1" fill="#E11D48" />
        </svg>
      );
  }
}

/**
 * Exact bespoke size-preset viewfinder icons matching Screenshot 1 (পাসপোর্ট, ডুয়াল, ই-পাস, ভিসা, জন্ম)
 */
export function AiSizePresetIcon({
  id,
  active,
}: {
  id: AiPhotoSizeId;
  active?: boolean;
}) {
  const stroke = active ? '#111827' : '#475569';
  const bracket = active ? '#D97706' : '#64748B';
  const accent = active ? '#E58D00' : '#475569';

  return (
    <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
      {/* Viewfinder corners */}
      <path d="M6 11V7H10" stroke={bracket} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M26 7H30V11" stroke={bracket} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M6 25V29H10" stroke={bracket} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M26 29H30V25" stroke={bracket} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />

      {id === 'dual' ? (
        <>
          <circle cx="14.2" cy="14" r="3" stroke={stroke} strokeWidth="1.6" />
          <path d="M9.5 23.5C10 20.5 11.8 19.2 14.2 19.2C16.2 19.2 17.8 20.2 18.4 22" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="22.2" cy="15" r="2.7" stroke={accent} strokeWidth="1.6" />
          <path d="M17.5 24.5C18 21.8 19.8 20.5 22.2 20.5C24.5 20.5 26.2 21.8 26.7 24.5" stroke={accent} strokeWidth="1.6" strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx="17.2" cy="14" r="3.4" stroke={stroke} strokeWidth="1.7" />
          <path d="M10.8 25C11.4 21.2 13.9 19.4 17.2 19.4C20.5 19.4 23 21.2 23.6 25" stroke={stroke} strokeWidth="1.7" strokeLinecap="round" />
          {id === 'epass' && (
            <g>
              <circle cx="25.5" cy="23.5" r="4.5" fill="#FFFFFF" stroke={accent} strokeWidth="1.4" />
              <rect x="23.5" y="21.6" width="4" height="3.8" rx="0.6" stroke={accent} strokeWidth="1.1" />
            </g>
          )}
          {id === 'visa' && (
            <g>
              <circle cx="25.5" cy="23.5" r="4.5" fill="#FFFFFF" stroke={accent} strokeWidth="1.4" />
              <path d="M23.2 24.4L27.7 22.6M25.2 21.5L25.9 25.5" stroke={accent} strokeWidth="1.2" strokeLinecap="round" />
            </g>
          )}
          {id === 'birth' && (
            <g>
              <circle cx="25.5" cy="23.5" r="4.5" fill="#FFFFFF" stroke={accent} strokeWidth="1.4" />
              <rect x="24" y="21.3" width="3" height="4.4" rx="1" stroke={accent} strokeWidth="1.1" />
              <line x1="24.5" y1="22.8" x2="26.5" y2="22.8" stroke={accent} strokeWidth="1" />
            </g>
          )}
        </>
      )}
    </svg>
  );
}

/**
 * Exact bespoke line-art instruction icons matching Screenshot 1 (অতিরিক্ত নির্দেশনা)
 */
export function AiInstructionLineIcon({
  id,
  active,
}: {
  id: string;
  active?: boolean;
}) {
  const c = active ? '#111827' : '#334155';
  const hi = active ? '#D97706' : '#64748B';

  switch (id) {
    case 'beautify':
      return (
        <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none">
          <circle cx="15.5" cy="16.5" r="7.5" stroke={c} strokeWidth="1.6" />
          <path d="M12.5 16H13.5M17.5 16H18.5M13.5 19.5C14.3 20.3 16.7 20.3 17.5 19.5" stroke={c} strokeWidth="1.4" strokeLinecap="round" />
          <path d="M24 6.5L24.8 8.8L27 9.5L24.8 10.2L24 12.5L23.2 10.2L21 9.5L23.2 8.8Z" fill={hi} />
          <path d="M8 7L8.5 8.4L9.8 8.8L8.5 9.2L8 10.5L7.5 9.2L6.2 8.8L7.5 8.4Z" fill={hi} />
        </svg>
      );

    case 'smooth-skin':
      return (
        <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none">
          <path d="M9.5 14C9.5 9.8 12.4 7 16 7C19.6 7 22.5 9.8 22.5 14V18.5C22.5 22.4 19.6 25 16 25C12.4 25 9.5 22.4 9.5 18.5V14Z" stroke={c} strokeWidth="1.6" />
          <path d="M12.2 15.5H14.2M17.8 15.5H19.8" stroke={c} strokeWidth="1.6" strokeLinecap="round" />
          <path d="M11 20C13 21.8 19 21.8 21 20" stroke={hi} strokeWidth="1.5" strokeLinecap="round" />
          <path d="M11.5 10.5C13 9.2 19 9.2 20.5 10.5" stroke={c} strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );

    case 'remove-oil':
      return (
        <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none">
          <circle cx="15" cy="17" r="7.5" stroke={c} strokeWidth="1.5" />
          <path d="M12.5 16.5H13.5M16.8 16.5H17.8" stroke={c} strokeWidth="1.5" strokeLinecap="round" />
          <path d="M23.5 8C23.5 8 26 11 26 12.6C26 14 24.9 15 23.5 15C22.1 15 21 14 21 12.6C21 11 23.5 8 23.5 8Z" fill={hi} />
          <circle cx="9.5" cy="11" r="1.4" fill={hi} />
        </svg>
      );

    case 'brighten':
      return (
        <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none">
          <circle cx="16" cy="16" r="4.6" fill={c} />
          <path d="M16 6V8.5M16 23.5V26M6 16H8.5M23.5 16H26M8.9 8.9L10.7 10.7M21.3 21.3L23.1 23.1M23.1 8.9L21.3 10.7M10.7 21.3L8.9 23.1" stroke={hi} strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );

    case 'studio-lighting':
      return (
        <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none">
          <path d="M8 12L17 8V22L8 18V12Z" fill={c} />
          <line x1="11.5" y1="19.5" x2="9" y2="26" stroke={c} strokeWidth="1.7" strokeLinecap="round" />
          <line x1="14.5" y1="20.5" x2="17" y2="26" stroke={c} strokeWidth="1.7" strokeLinecap="round" />
          <path d="M20 11L25 8.5M20.5 15H26M20 19L25 21.5" stroke={hi} strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case 'head-straight':
      return (
        <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none">
          <ellipse cx="14.5" cy="16" rx="6.2" ry="8" stroke={c} strokeWidth="1.6" />
          <path d="M12.2 15.2H13.2M15.8 15.2H16.8M13 19.2C14 19.9 15 19.9 16 19.2" stroke={c} strokeWidth="1.4" strokeLinecap="round" />
          <path d="M24.5 22V10M24.5 10L22 12.5M24.5 10L27 12.5" stroke={hi} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'half-body':
      return (
        <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none">
          <circle cx="16" cy="11" r="4.2" fill={c} />
          <path d="M8.5 24.5C9.2 19.5 12 17 16 17C20 17 22.8 19.5 23.5 24.5H8.5Z" fill={c} />
          <line x1="7" y1="25" x2="25" y2="25" stroke={hi} strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case 'mouth-closed':
      return (
        <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none">
          <circle cx="16" cy="16" r="8.2" stroke={c} strokeWidth="1.6" />
          <path d="M12.5 14H13.8M18.2 14H19.5" stroke={c} strokeWidth="1.6" strokeLinecap="round" />
          <line x1="12.5" y1="19.5" x2="19.5" y2="19.5" stroke={hi} strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );

    case 'crisp-dress':
      return (
        <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none">
          <path d="M11 8L16 10.5L21 8L26 12L23.5 16L21.5 14.8V24.5H10.5V14.8L8.5 16L6 12L11 8Z" stroke={c} strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M23.5 6.5L24.2 8.2L26 8.8L24.2 9.4L23.5 11L22.8 9.4L21 8.8L22.8 8.2Z" fill={hi} />
        </svg>
      );

    case 'keep-moles':
      return (
        <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none">
          <circle cx="16" cy="16" r="8" stroke={c} strokeWidth="1.5" />
          <path d="M12.8 14.5H13.8M18.2 14.5H19.2M13.5 19.5H18.5" stroke={c} strokeWidth="1.4" strokeLinecap="round" />
          <circle cx="19.2" cy="17.8" r="1.4" fill={hi} />
        </svg>
      );

    case 'keep-nosepin':
      return (
        <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none">
          <path d="M16 8V18C16 19.8 14.8 21 13.2 21C11.8 21 11 20 11 19" stroke={c} strokeWidth="1.7" strokeLinecap="round" />
          <path d="M16 18C16 19.8 17.2 21 18.8 21C20.2 21 21 20 21 19" stroke={c} strokeWidth="1.7" strokeLinecap="round" />
          <circle cx="19.8" cy="18.2" r="2.1" fill={hi} stroke="#FFFFFF" strokeWidth="0.8" />
        </svg>
      );

    case 'neat-hair':
      return (
        <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none">
          <path d="M10 15C10 10.5 12.6 8 16 8C19.4 8 22 10.5 22 15C21 13 18.5 12.5 16 12.5C13.5 12.5 11 13 10 15Z" fill={c} />
          <path d="M10.5 15.5V19C10.5 22.3 13 24.5 16 24.5C19 24.5 21.5 22.3 21.5 19V15.5" stroke={c} strokeWidth="1.6" />
          <path d="M23.5 7.5L24.1 9L25.6 9.5L24.1 10L23.5 11.5L22.9 10L21.4 9.5L22.9 9Z" fill={hi} />
        </svg>
      );

    case 'lipstick':
      return (
        <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none">
          <rect x="12.5" y="15.5" width="7" height="10" rx="1.2" stroke={c} strokeWidth="1.6" />
          <path d="M13.5 15.5V10.5L18.5 7.5V15.5" fill={hi} stroke={c} strokeWidth="1.4" strokeLinejoin="round" />
          <line x1="12.5" y1="19.5" x2="19.5" y2="19.5" stroke={c} strokeWidth="1.4" />
        </svg>
      );

    case 'custom':
    default:
      return (
        <svg viewBox="0 0 32 32" className="w-6 h-6" fill="none">
          <rect x="7" y="9" width="16" height="16" rx="2.5" stroke={c} strokeWidth="1.6" />
          <path d="M14.5 17.5L23.5 8.5L25.5 10.5L16.5 19.5L13.5 20.5L14.5 17.5Z" fill={hi} stroke={c} strokeWidth="1.3" strokeLinejoin="round" />
        </svg>
      );
  }
}
