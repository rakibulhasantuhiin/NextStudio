import React from 'react';
import { AiBgPresetId, AiPhotoSizeId, PhotoPresetType } from '../../types';

export interface AiPhotoSizeOption {
  id: AiPhotoSizeId;
  labelBn: string;
  labelEn: string;
  subLabel: string;
  widthMm: number;
  heightMm: number;
  aspectRatio: number;
  passportPreset: PhotoPresetType;
}

export const AI_PHOTO_SIZE_OPTIONS: AiPhotoSizeOption[] = [
  {
    id: 'passport',
    labelBn: 'পাসপোর্ট',
    labelEn: 'Passport',
    subLabel: '35×45 mm',
    widthMm: 35,
    heightMm: 45,
    aspectRatio: 35 / 45,
    passportPreset: 'bd-passport',
  },
  {
    id: 'dual',
    labelBn: 'ডুয়াল',
    labelEn: 'Dual',
    subLabel: '50×40 mm',
    widthMm: 40,
    heightMm: 50,
    aspectRatio: 50 / 40,
    passportPreset: 'couple',
  },
  {
    id: 'epass',
    labelBn: 'ই-পাস',
    labelEn: 'E-Pass',
    subLabel: '45×55 mm',
    widthMm: 40,
    heightMm: 50,
    aspectRatio: 45 / 55,
    passportPreset: 'bd-classic',
  },
  {
    id: 'visa',
    labelBn: 'ভিসা',
    labelEn: 'Visa',
    subLabel: '51×51 mm',
    widthMm: 50.8,
    heightMm: 50.8,
    aspectRatio: 1,
    passportPreset: 'us-passport',
  },
  {
    id: 'birth',
    labelBn: 'জন্ম',
    labelEn: 'Stamp',
    subLabel: '20×25 mm',
    widthMm: 20,
    heightMm: 25,
    aspectRatio: 20 / 25,
    passportPreset: 'bd-stamp',
  },
];

export interface AiBgColorOption {
  id: AiBgPresetId;
  labelBn: string;
  labelEn: string;
  hex: string;
}

export const AI_BG_COLOR_OPTIONS: AiBgColorOption[] = [
  { id: 'none', labelBn: 'মূল ব্যাকগ্রাউন্ড', labelEn: 'Original', hex: 'transparent' },
  { id: 'white', labelBn: 'সাদা', labelEn: 'White', hex: '#FFFFFF' },
  { id: 'classic-blue', labelBn: 'ক্লাসিক ব্লু', labelEn: 'Studio Blue', hex: '#1877F2' },
  { id: 'sky-blue', labelBn: 'আকাশী নীল', labelEn: 'Sky Blue', hex: '#0EA5E9' },
  { id: 'gray', labelBn: 'হালকা ধূসর', labelEn: 'Studio Gray', hex: '#9CA3AF' },
  { id: 'royal-blue', labelBn: 'রয়্যাল ব্লু', labelEn: 'Royal Blue', hex: '#2563EB' },
  { id: 'teal', labelBn: 'টিল গ্রিন', labelEn: 'Teal', hex: '#0D9488' },
  { id: 'cream', labelBn: 'ক্রিম', labelEn: 'Cream', hex: '#FEF3C7' },
  { id: 'custom', labelBn: 'কাস্টম রঙ', labelEn: 'Custom', hex: '#6366F1' },
];

export interface AiOutfitOption {
  id: string;
  labelBn: string;
  labelEn: string;
  defaultEnabled: boolean;
  renderSvg: () => React.ReactNode;
}

export const AI_OUTFIT_OPTIONS: AiOutfitOption[] = [
  {
    id: 'none',
    labelBn: 'মূল পোশাক',
    labelEn: 'None',
    defaultEnabled: true,
    renderSvg: () => (
      <svg viewBox="0 0 48 48" className="w-8 h-8">
        <circle cx="24" cy="24" r="14" fill="none" stroke="#94A3B8" strokeWidth="3.5" />
        <line x1="14" y1="34" x2="34" y2="14" stroke="#94A3B8" strokeWidth="3.5" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    id: 'white-shirt',
    labelBn: 'সাদা শার্ট',
    labelEn: 'White Shirt',
    defaultEnabled: true,
    renderSvg: () => (
      <svg viewBox="0 0 48 48" className="w-9 h-9">
        <path
          d="M15 9 L20 7 L24 11 L28 7 L33 9 L41 16 L37 23 L34 21 L34 41 L14 41 L14 21 L11 23 L7 16 Z"
          fill="#F8FAFC"
          stroke="#CBD5E1"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <path d="M20 7 L24 14 L28 7" fill="none" stroke="#94A3B8" strokeWidth="1.4" />
        <line x1="24" y1="14" x2="24" y2="41" stroke="#CBD5E1" strokeWidth="1.2" />
      </svg>
    ),
  },
  {
    id: 'navy-polo',
    labelBn: 'নেভি পোলো',
    labelEn: 'Navy Polo',
    defaultEnabled: true,
    renderSvg: () => (
      <svg viewBox="0 0 48 48" className="w-9 h-9">
        <path
          d="M16 9 L20 8 L24 12 L28 8 L32 9 L40 16 L36 22 L33 20 L33 41 L15 41 L15 20 L12 22 L8 16 Z"
          fill="#1E293B"
          stroke="#0F172A"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <path d="M20 8 L24 13 L28 8" fill="none" stroke="#64748B" strokeWidth="1.3" />
      </svg>
    ),
  },
  {
    id: 'navy-suit-tie',
    labelBn: 'নেভি স্যুট ও টাই',
    labelEn: 'Navy Suit',
    defaultEnabled: true,
    renderSvg: () => (
      <svg viewBox="0 0 48 48" className="w-9 h-9">
        <path
          d="M14 9 L20 7 L24 19 L28 7 L34 9 L40 16 L37 41 L11 41 L8 16 Z"
          fill="#1E3A5F"
          stroke="#0F172A"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
        <polygon points="20,7 28,7 24,22" fill="#FFFFFF" />
        <polygon points="23,11 25,11 25.6,23 24,26 22.4,23" fill="#DC2626" />
        <path d="M18 9 L22 21 L24 22 M30 9 L26 21 L24 22" fill="none" stroke="#0F172A" strokeWidth="1.2" />
      </svg>
    ),
  },
  {
    id: 'black-suit-tie',
    labelBn: 'কালো কোট ও টাই',
    labelEn: 'Black Suit',
    defaultEnabled: true,
    renderSvg: () => (
      <svg viewBox="0 0 48 48" className="w-9 h-9">
        <path
          d="M14 9 L20 7 L24 20 L28 7 L34 9 L40 16 L37 41 L11 41 L8 16 Z"
          fill="#111827"
          stroke="#030712"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
        <polygon points="20,7 28,7 24,23" fill="#FFFFFF" />
        <polygon points="23,11 25,11 25.6,23 24,26 22.4,23" fill="#1D4ED8" />
      </svg>
    ),
  },
  {
    id: 'maroon-saree',
    labelBn: 'মেরুন শাড়ি',
    labelEn: 'Maroon Saree',
    defaultEnabled: true,
    renderSvg: () => (
      <svg viewBox="0 0 48 48" className="w-9 h-9">
        <path
          d="M15 9 L24 14 L33 9 L39 17 L35 41 L13 41 L9 17 Z"
          fill="#991B1B"
          stroke="#7F1D1D"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
        <path d="M16 10 L32 39" stroke="#FBBF24" strokeWidth="3.2" strokeLinecap="round" />
        <path d="M15 9 L24 14 L33 9" fill="#FCA5A5" opacity="0.25" />
      </svg>
    ),
  },
  {
    id: 'maroon-hijab',
    labelBn: 'মেরুন হিজাব',
    labelEn: 'Maroon Hijab',
    defaultEnabled: true,
    renderSvg: () => (
      <svg viewBox="0 0 48 48" className="w-9 h-9">
        <path
          d="M24 6 C14 6 10 14 10 25 L8 41 L40 41 L38 25 C38 14 34 6 24 6 Z"
          fill="#881337"
          stroke="#4C0519"
          strokeWidth="1.3"
        />
        <ellipse cx="24" cy="18" rx="6.5" ry="7.5" fill="#FDE68A" opacity="0.92" />
        <path d="M15 27 C20 33 28 33 33 27" fill="none" stroke="#FDA4AF" strokeWidth="1.3" />
      </svg>
    ),
  },
  {
    id: 'white-panjabi',
    labelBn: 'সাদা পাঞ্জাবি',
    labelEn: 'White Panjabi',
    defaultEnabled: true,
    renderSvg: () => (
      <svg viewBox="0 0 48 48" className="w-9 h-9">
        <path
          d="M17 8 L24 10 L31 8 L40 16 L36 23 L33 21 L33 42 L15 42 L15 21 L12 23 L8 16 Z"
          fill="#F8FAFC"
          stroke="#CBD5E1"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <path d="M20 8 L24 11 L28 8" fill="none" stroke="#94A3B8" strokeWidth="1.5" />
        <line x1="24" y1="11" x2="24" y2="25" stroke="#94A3B8" strokeWidth="1.5" />
      </svg>
    ),
  },
  {
    id: 'red-dress',
    labelBn: 'লাল ড্রেস',
    labelEn: 'Red Dress',
    defaultEnabled: true,
    renderSvg: () => (
      <svg viewBox="0 0 48 48" className="w-9 h-9">
        <path
          d="M16 9 L24 14 L32 9 L38 17 L35 23 L32 21 L36 41 L12 41 L16 21 L13 23 L10 17 Z"
          fill="#B91C1C"
          stroke="#7F1D1D"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    id: 'blue-tshirt',
    labelBn: 'নীল টি-শার্ট',
    labelEn: 'Blue T-Shirt',
    defaultEnabled: true,
    renderSvg: () => (
      <svg viewBox="0 0 48 48" className="w-9 h-9">
        <path
          d="M16 9 Q24 14 32 9 L41 16 L37 23 L34 21 L34 41 L14 41 L14 21 L11 23 L7 16 Z"
          fill="#2563EB"
          stroke="#1D4ED8"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    id: 'sky-hijab',
    labelBn: 'আকাশী হিজাব',
    labelEn: 'Sky Hijab',
    defaultEnabled: true,
    renderSvg: () => (
      <svg viewBox="0 0 48 48" className="w-9 h-9">
        <path
          d="M24 6 C14 6 10 14 10 25 L8 41 L40 41 L38 25 C38 14 34 6 24 6 Z"
          fill="#7DD3FC"
          stroke="#0284C7"
          strokeWidth="1.3"
        />
        <ellipse cx="24" cy="18" rx="6.5" ry="7.5" fill="#FEF3C7" />
        <path d="M16 28 C21 34 27 34 32 28" fill="none" stroke="#0369A1" strokeWidth="1.2" />
      </svg>
    ),
  },
  {
    id: 'black-abaya',
    labelBn: 'কালো বোরকা',
    labelEn: 'Black Abaya',
    defaultEnabled: true,
    renderSvg: () => (
      <svg viewBox="0 0 48 48" className="w-9 h-9">
        <path
          d="M24 6 C14 6 10 14 10 25 L8 41 L40 41 L38 25 C38 14 34 6 24 6 Z"
          fill="#111827"
          stroke="#030712"
          strokeWidth="1.3"
        />
        <ellipse cx="24" cy="18" rx="6.2" ry="7.2" fill="#FDE68A" opacity="0.92" />
        <path d="M17 28 C21 32 27 32 31 28" fill="none" stroke="#4B5563" strokeWidth="1.2" />
      </svg>
    ),
  },
  {
    id: 'purple-blazer',
    labelBn: 'পার্পল ব্লেজার',
    labelEn: 'Purple Blazer',
    defaultEnabled: true,
    renderSvg: () => (
      <svg viewBox="0 0 48 48" className="w-9 h-9">
        <path
          d="M14 9 L20 7 L24 20 L28 7 L34 9 L40 16 L37 41 L11 41 L8 16 Z"
          fill="#8B5CF6"
          stroke="#6D28D9"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
        <polygon points="20,7 28,7 24,23" fill="#FFFFFF" />
      </svg>
    ),
  },
  {
    id: 'indigo-jacket',
    labelBn: 'ইনডিগো জ্যাকেট',
    labelEn: 'Indigo Jacket',
    defaultEnabled: true,
    renderSvg: () => (
      <svg viewBox="0 0 48 48" className="w-9 h-9">
        <path
          d="M15 9 L20 7 L24 12 L28 7 L33 9 L41 16 L37 24 L34 22 L34 41 L14 41 L14 22 L11 24 L7 16 Z"
          fill="#4F46E5"
          stroke="#3730A3"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
        <line x1="24" y1="12" x2="24" y2="41" stroke="#312E81" strokeWidth="1.5" />
      </svg>
    ),
  },
  {
    id: 'denim-jacket',
    labelBn: 'ডেনিম জ্যাকেট',
    labelEn: 'Denim Jacket',
    defaultEnabled: false,
    renderSvg: () => (
      <svg viewBox="0 0 48 48" className="w-9 h-9">
        <path
          d="M15 9 L20 7 L24 13 L28 7 L33 9 L41 16 L37 24 L34 22 L34 41 L14 41 L14 22 L11 24 L7 16 Z"
          fill="#60A5FA"
          stroke="#1D4ED8"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
        <line x1="24" y1="13" x2="24" y2="41" stroke="#1E40AF" strokeWidth="1.3" />
        <rect x="17" y="21" width="4" height="5" rx="0.8" fill="#3B82F6" stroke="#1E40AF" strokeWidth="0.9" />
        <rect x="27" y="21" width="4" height="5" rx="0.8" fill="#3B82F6" stroke="#1E40AF" strokeWidth="0.9" />
      </svg>
    ),
  },
];

export interface AiInstructionOption {
  id: string;
  labelBn: string;
  labelEn: string;
  defaultSelected?: boolean;
}

export const AI_INSTRUCTION_OPTIONS: AiInstructionOption[] = [
  { id: 'beautify', labelBn: 'সৌন্দর্য বৃদ্ধি', labelEn: 'Beautify', defaultSelected: true },
  { id: 'smooth-skin', labelBn: 'ত্বক মসৃণ', labelEn: 'Smooth Skin' },
  { id: 'remove-oil', labelBn: 'তৈলাক্ত ত্বক', labelEn: 'Matte Skin' },
  { id: 'brighten', labelBn: 'ছবি উজ্জ্বল', labelEn: 'Brighten' },
  { id: 'studio-lighting', labelBn: 'স্টুডিও লাইটিং', labelEn: 'Studio Light', defaultSelected: true },
  { id: 'head-straight', labelBn: 'মাথা সোজা', labelEn: 'Straight Head' },
  { id: 'half-body', labelBn: 'হাফ বডি', labelEn: 'Half Body' },
  { id: 'mouth-closed', labelBn: 'মুখ বন্ধ', labelEn: 'Closed Mouth' },
  { id: 'crisp-dress', labelBn: 'ড্রেস চকচকে', labelEn: 'Crisp Dress' },
  { id: 'keep-moles', labelBn: 'তিল/দাগ রাখা', labelEn: 'Keep Marks' },
  { id: 'keep-nosepin', labelBn: 'নাক ফুল রাখুন', labelEn: 'Nose Pin' },
  { id: 'neat-hair', labelBn: 'চুলের স্টাইল', labelEn: 'Neat Hair' },
  { id: 'lipstick', labelBn: 'লিপস্টিক', labelEn: 'Natural Lip' },
  { id: 'custom', labelBn: 'কাস্টম নির্দেশনা', labelEn: 'Custom Note' },
];
