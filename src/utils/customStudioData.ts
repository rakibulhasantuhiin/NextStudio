import {
  CustomCanvasElement,
  CustomCanvasPreset,
  CustomFontAsset,
  CustomStudioState,
} from '../types';

export const CUSTOM_CANVAS_PRESETS: CustomCanvasPreset[] = [
  {
    id: 'a4-portrait',
    nameEn: 'A4 Document (Portrait)',
    nameBn: 'A4 ডকুমেন্ট (লম্বালম্বি)',
    widthPx: 794,
    heightPx: 1123,
    widthMm: 210,
    heightMm: 297,
  },
  {
    id: 'a4-landscape',
    nameEn: 'A4 Landscape',
    nameBn: 'A4 আড়াআড়ি (Landscape)',
    widthPx: 1123,
    heightPx: 794,
    widthMm: 297,
    heightMm: 210,
  },
  {
    id: 'square-1080',
    nameEn: 'Square Post (1080×1080)',
    nameBn: 'স্কয়ার পোস্ট (1080×1080)',
    widthPx: 900,
    heightPx: 900,
    widthMm: 210,
    heightMm: 210,
  },
  {
    id: 'story-9x16',
    nameEn: 'Story / Reel (9:16)',
    nameBn: 'স্টোরি / রিলস (9:16)',
    widthPx: 640,
    heightPx: 1138,
    widthMm: 135,
    heightMm: 240,
  },
  {
    id: 'thumbnail-16x9',
    nameEn: 'Presentation / Thumbnail (16:9)',
    nameBn: 'থাম্বনেইল / স্লাইড (16:9)',
    widthPx: 1120,
    heightPx: 630,
    widthMm: 297,
    heightMm: 167,
  },
  {
    id: 'business-card',
    nameEn: 'Business Card (89×51 mm)',
    nameBn: 'ভিজিটিং কার্ড (89×51 mm)',
    widthPx: 672,
    heightPx: 385,
    widthMm: 89,
    heightMm: 51,
  },
  {
    id: 'certificate-a4',
    nameEn: 'Certificate / Poster',
    nameBn: 'সার্টিফিকেট / পোস্টার',
    widthPx: 1123,
    heightPx: 794,
    widthMm: 297,
    heightMm: 210,
  },
];

export interface BuiltinFontDef {
  family: string;
  label: string;
  category: 'bangla' | 'sans' | 'serif' | 'display' | 'mono';
}

export const CUSTOM_BUILTIN_FONTS: BuiltinFontDef[] = [
  { family: 'Plus Jakarta Sans', label: 'Canva / Jakarta Sans', category: 'sans' },
  { family: 'Noto Sans Bengali', label: 'Noto Sans Bengali (বাংলা)', category: 'bangla' },
  { family: 'Hind Siliguri', label: 'Hind Siliguri (বাংলা)', category: 'bangla' },
  { family: 'Noto Serif Bengali', label: 'Noto Serif Bengali (বাংলা)', category: 'bangla' },
  { family: 'Tiro Bangla', label: 'Tiro Bangla (বাংলা)', category: 'bangla' },
  { family: 'SolaimanLipi', label: 'SolaimanLipi (বাংলা)', category: 'bangla' },
  { family: 'Montserrat', label: 'Montserrat', category: 'sans' },
  { family: 'Playfair Display', label: 'Playfair Display', category: 'serif' },
  { family: 'Oswald', label: 'Oswald Bold', category: 'display' },
  { family: 'Dancing Script', label: 'Dancing Script', category: 'display' },
  { family: 'Courier Prime', label: 'Courier Typewriter', category: 'mono' },
  { family: 'Georgia', label: 'Georgia Classic', category: 'serif' },
  { family: 'Impact', label: 'Impact Poster', category: 'display' },
];

export const CUSTOM_SOLID_COLORS: { hex: string; name: string }[] = [
  { hex: '#000000', name: 'Black কালো' },
  { hex: '#434343', name: 'Charcoal ডার্ক গ্রে' },
  { hex: '#666666', name: 'Dark Gray ধূসর' },
  { hex: '#999999', name: 'Medium Gray' },
  { hex: '#B7B7B7', name: 'Silver রূপা' },
  { hex: '#D9D9D9', name: 'Light Gray' },
  { hex: '#FFFFFF', name: 'White সাদা' },

  { hex: '#FF3131', name: 'Bright Red লাল' },
  { hex: '#FF5757', name: 'Coral Red' },
  { hex: '#FF66C4', name: 'Hot Pink গোলাপি' },
  { hex: '#CB6CE6', name: 'Orchid Purple' },
  { hex: '#8C52FF', name: 'Electric Violet বেগুনি' },
  { hex: '#5E17EB', name: 'Deep Indigo নীল বেগুনি' },
  { hex: '#7D2AE8', name: 'Brand Violet' },

  { hex: '#0097B2', name: 'Teal Cyan' },
  { hex: '#0CC0DF', name: 'Bright Cyan আকাশী' },
  { hex: '#5CE1E6', name: 'Aqua Mint' },
  { hex: '#38B6FF', name: 'Sky Blue নীল' },
  { hex: '#5271FF', name: 'Royal Blue' },
  { hex: '#004AAD', name: 'Cobalt Blue' },
  { hex: '#031B88', name: 'Navy Blue গাঢ় নীল' },

  { hex: '#00BF63', name: 'Emerald Green সবুজ' },
  { hex: '#7ED957', name: 'Lime Green' },
  { hex: '#C1FF72', name: 'Neon Lime' },
  { hex: '#FFDE59', name: 'Sunny Yellow হলুদ' },
  { hex: '#FFBD59', name: 'Amber Gold সোনালী' },
  { hex: '#FF914D', name: 'Orange কমলা' },
  { hex: '#E65100', name: 'Deep Orange' },
];

export const CUSTOM_GRADIENT_COLORS: { value: string; name: string }[] = [
  { value: 'linear-gradient(135deg, #00C4CC 0%, #7D2AE8 100%)', name: 'Studio Aqua Violet' },
  { value: 'linear-gradient(135deg, #8B3DFF 0%, #FF66C4 100%)', name: 'Neon Berry' },
  { value: 'linear-gradient(135deg, #004AAD 0%, #38B6FF 100%)', name: 'Deep Sky Blue' },
  { value: 'linear-gradient(135deg, #FF3131 0%, #FF914D 100%)', name: 'Sunset Flame' },
  { value: 'linear-gradient(135deg, #00BF63 0%, #5CE1E6 100%)', name: 'Mint Breeze' },
  { value: 'linear-gradient(135deg, #FFDE59 0%, #FF914D 100%)', name: 'Golden Mango' },
  { value: 'linear-gradient(135deg, #0F172A 0%, #312E81 100%)', name: 'Midnight Slate' },
  { value: 'linear-gradient(135deg, #FDF2F8 0%, #DBEAFE 100%)', name: 'Soft Pastel Mist' },
  { value: 'linear-gradient(135deg, #ECFDF5 0%, #D1FAE5 100%)', name: 'Fresh Mint Cream' },
  { value: 'linear-gradient(135deg, #FEF3C7 0%, #FDE68A 100%)', name: 'Warm Cream Gold' },
  { value: 'linear-gradient(135deg, #111827 0%, #000000 100%)', name: 'Obsidian Matte' },
  { value: 'linear-gradient(135deg, #FF66C4 0%, #FFDE59 100%)', name: 'Peach Fizz' },
];

export interface ShapeCatalogItem {
  id: string;
  labelEn: string;
  labelBn: string;
  keywords: string;
  defaultW: number;
  defaultH: number;
}

export const CUSTOM_SHAPES: ShapeCatalogItem[] = [
  { id: 'square', labelEn: 'Square', labelBn: 'বর্গক্ষেত্র', keywords: 'square box rectangle shape', defaultW: 180, defaultH: 180 },
  { id: 'rounded-rect', labelEn: 'Rounded Box', labelBn: 'রাউন্ডেড বক্স', keywords: 'rounded box card pill rectangle', defaultW: 220, defaultH: 150 },
  { id: 'circle', labelEn: 'Circle', labelBn: 'বৃত্ত', keywords: 'circle round dot ball shape', defaultW: 180, defaultH: 180 },
  { id: 'triangle', labelEn: 'Triangle', labelBn: 'ত্রিভুজ', keywords: 'triangle pyramid arrow up', defaultW: 180, defaultH: 165 },
  { id: 'diamond', labelEn: 'Diamond', labelBn: 'ডায়মন্ড', keywords: 'diamond rhombus kite', defaultW: 180, defaultH: 180 },
  { id: 'pentagon', labelEn: 'Pentagon', labelBn: 'পঞ্চভুজ', keywords: 'pentagon polygon 5', defaultW: 180, defaultH: 175 },
  { id: 'hexagon', labelEn: 'Hexagon', labelBn: 'ষড়ভুজ', keywords: 'hexagon polygon badge 6', defaultW: 180, defaultH: 165 },
  { id: 'star', labelEn: 'Star', labelBn: 'তারা', keywords: 'star rating gold sparkle', defaultW: 180, defaultH: 180 },
  { id: 'arrow-right', labelEn: 'Block Arrow', labelBn: 'তীর চিহ্ন', keywords: 'arrow right pointer direction', defaultW: 220, defaultH: 120 },
  { id: 'heart', labelEn: 'Heart', labelBn: 'হৃদয়', keywords: 'heart love valentine', defaultW: 180, defaultH: 165 },
  { id: 'speech-bubble', labelEn: 'Speech Bubble', labelBn: 'কথার বেলুন', keywords: 'speech bubble chat quote message', defaultW: 210, defaultH: 165 },
  { id: 'burst', labelEn: 'Seal Burst', labelBn: 'স্টার সিল', keywords: 'burst seal badge offer sticker', defaultW: 190, defaultH: 190 },
  { id: 'pill', labelEn: 'Capsule Pill', labelBn: 'ক্যাপসুল', keywords: 'pill button capsule tag', defaultW: 230, defaultH: 76 },
  { id: 'shield', labelEn: 'Shield Crest', labelBn: 'শিল্ড', keywords: 'shield crest security badge', defaultW: 165, defaultH: 190 },
  { id: 'ribbon', labelEn: 'Ribbon Banner', labelBn: 'রিবন ব্যানার', keywords: 'ribbon banner tag header', defaultW: 260, defaultH: 90 },
  { id: 'line', labelEn: 'Divider Line', labelBn: 'লাইন', keywords: 'line divider rule bar', defaultW: 280, defaultH: 24 },
];

export interface GraphicCatalogItem {
  id: string;
  labelEn: string;
  labelBn: string;
  keywords: string;
  defaultW: number;
  defaultH: number;
}

export const CUSTOM_GRAPHICS: GraphicCatalogItem[] = [
  { id: 'verified-badge', labelEn: 'Verified Seal', labelBn: 'ভেরিফায়েড ব্যাজ', keywords: 'verified check badge trust blue', defaultW: 140, defaultH: 140 },
  { id: 'offer-tag', labelEn: 'Special Offer', labelBn: 'অফার ট্যাগ', keywords: 'offer sale discount tag red', defaultW: 170, defaultH: 170 },
  { id: 'golden-laurel', labelEn: 'Award Wreath', labelBn: 'অ্যাওয়ার্ড', keywords: 'laurel award winner gold trophy', defaultW: 190, defaultH: 160 },
  { id: 'sunflower-sticker', labelEn: 'Sun Floral', labelBn: 'সূর্যমুখী', keywords: 'sun flower floral nature sticker', defaultW: 160, defaultH: 160 },
  { id: 'sparkle-duo', labelEn: 'Sparkles', labelBn: 'স্পার্কল', keywords: 'sparkle magic glow stars', defaultW: 160, defaultH: 160 },
  { id: 'crescent-lantern', labelEn: 'Crescent Moon', labelBn: 'চাঁদ ও তারা', keywords: 'moon crescent eid ramadan islamic', defaultW: 170, defaultH: 170 },
  { id: 'crown-gold', labelEn: 'Royal Crown', labelBn: 'মুকুট', keywords: 'crown royal king queen gold', defaultW: 175, defaultH: 140 },
  { id: 'trophy-cup', labelEn: 'Trophy', labelBn: 'ট্রফি', keywords: 'trophy champion cup winner', defaultW: 150, defaultH: 170 },
  { id: 'ribbon-banner-blue', labelEn: 'Header Ribbon', labelBn: 'ব্যানার ফিতা', keywords: 'ribbon banner header blue', defaultW: 280, defaultH: 95 },
  { id: 'graduation-cap', labelEn: 'Education Cap', labelBn: 'শিক্ষা ক্যাপ', keywords: 'graduation cap school study certificate', defaultW: 175, defaultH: 145 },
  { id: 'camera-badge', labelEn: 'Photo Stamp', labelBn: 'ক্যামেরা', keywords: 'camera photo studio icon', defaultW: 150, defaultH: 150 },
  { id: 'location-pin', labelEn: 'Map Pin', labelBn: 'লোকেশন পিন', keywords: 'location map pin address card', defaultW: 130, defaultH: 165 },
  { id: 'phone-icon', labelEn: 'Call Badge', labelBn: 'ফোন আইকন', keywords: 'phone call contact whatsapp icon', defaultW: 135, defaultH: 135 },
  { id: 'gift-box', labelEn: 'Gift Box', labelBn: 'গিফট বক্স', keywords: 'gift box party birthday present', defaultW: 160, defaultH: 160 },
  { id: 'leaf-branch', labelEn: 'Botanical Leaf', labelBn: 'পাতার নকশা', keywords: 'leaf botanical green border frame', defaultW: 180, defaultH: 165 },
  { id: 'confetti-burst', labelEn: 'Celebration', labelBn: 'উৎসব কনফেত্তি', keywords: 'confetti celebration party burst', defaultW: 190, defaultH: 190 },
];

export interface AnimatedStickerItem {
  id: string;
  graphicId: string;
  animation: 'bounce' | 'pulse' | 'float' | 'spin' | 'pop';
  labelEn: string;
  labelBn: string;
}

export const CUSTOM_ANIMATED_ELEMENTS: AnimatedStickerItem[] = [
  { id: 'anim-sparkle', graphicId: 'sparkle-duo', animation: 'pulse', labelEn: 'Glowing Sparkles', labelBn: 'ঝলমলে তারা' },
  { id: 'anim-flower', graphicId: 'sunflower-sticker', animation: 'spin', labelEn: 'Spinning Sun Floral', labelBn: 'ঘূর্ণায়মান ফুল' },
  { id: 'anim-verified', graphicId: 'verified-badge', animation: 'pop', labelEn: 'Pop Verified Badge', labelBn: 'পপ ব্যাজ' },
  { id: 'anim-crown', graphicId: 'crown-gold', animation: 'float', labelEn: 'Floating Crown', labelBn: 'ভাসমান মুকুট' },
  { id: 'anim-gift', graphicId: 'gift-box', animation: 'bounce', labelEn: 'Bouncing Gift', labelBn: 'লাফানো গিফট' },
  { id: 'anim-offer', graphicId: 'offer-tag', animation: 'pulse', labelEn: 'Pulsing Offer Tag', labelBn: 'পালস অফার' },
];

export interface FrameCatalogItem {
  id: string;
  labelEn: string;
  labelBn: string;
  slots: number;
  defaultW: number;
  defaultH: number;
}

export const CUSTOM_FRAMES: FrameCatalogItem[] = [
  { id: 'frame-circle', labelEn: 'Circle Frame', labelBn: 'বৃত্ত ফ্রেম', slots: 1, defaultW: 240, defaultH: 240 },
  { id: 'frame-arch', labelEn: 'Arch Window', labelBn: 'আর্চ ফ্রেম', slots: 1, defaultW: 220, defaultH: 280 },
  { id: 'frame-rounded', labelEn: 'Soft Card Frame', labelBn: 'রাউন্ডেড ফ্রেম', slots: 1, defaultW: 260, defaultH: 220 },
  { id: 'frame-polaroid', labelEn: 'Polaroid Print', labelBn: 'পোলারয়েড ফ্রেম', slots: 1, defaultW: 240, defaultH: 285 },
  { id: 'grid-2-cols', labelEn: '2-Photo Split', labelBn: '২ ছবির গ্রিড', slots: 2, defaultW: 380, defaultH: 240 },
  { id: 'grid-2-rows', labelEn: '2-Row Collage', labelBn: 'উপর-নিচ ২ ছবি', slots: 2, defaultW: 260, defaultH: 340 },
  { id: 'grid-3-bento', labelEn: '3-Photo Bento', labelBn: '৩ ছবির গ্রিড', slots: 3, defaultW: 360, defaultH: 280 },
  { id: 'grid-4-collage', labelEn: '4-Photo Grid', labelBn: '৪ ছবির কোলাজ', slots: 4, defaultW: 340, defaultH: 340 },
];

export function createDefaultCustomStudioState(): CustomStudioState {
  const defaultPreset = CUSTOM_CANVAS_PRESETS[0];
  const pageId = `custom-page-${Date.now()}`;
  return {
    presetId: defaultPreset.id,
    canvasWidthPx: defaultPreset.widthPx,
    canvasHeightPx: defaultPreset.heightPx,
    canvasWidthMm: defaultPreset.widthMm,
    canvasHeightMm: defaultPreset.heightMm,
    pages: [
      {
        id: pageId,
        title: '',
        background: '#ffffff',
        hidden: false,
        locked: false,
        elements: [],
      },
    ],
    activePageId: pageId,
    uploadedAssets: [],
    customFonts: [],
    recentElementIds: ['square', 'arrow-right', 'triangle', 'rounded-rect'],
  };
}

/**
 * Registers a user-uploaded .ttf / .otf / .woff / .woff2 base64 font DataURL into document.fonts
 * so it works 100% offline across canvas editing, previews, and PDF/PNG export.
 */
export async function registerOfflineFontFace(font: CustomFontAsset): Promise<boolean> {
  if (typeof FontFace === 'undefined' || !font.dataUrl) return false;
  try {
    const face = new FontFace(font.familyName, `url("${font.dataUrl}")`);
    const loaded = await face.load();
    document.fonts.add(loaded);
    return true;
  } catch (err) {
    console.warn('[CustomStudio] Failed to register custom font:', font.familyName, err);
    return false;
  }
}

/**
 * Extracts up to 5 dominant/accent hex colors from an image URL strictly offline via Canvas.
 */
export function extractColorsFromImageSrc(src: string): Promise<string[]> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const size = 40;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve([]);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const data = ctx.getImageData(0, 0, size, size).data;
        const buckets = new Map<string, { count: number; r: number; g: number; b: number }>();

        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] < 120) continue;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          // Quantize into 24-step buckets so similar hues cluster cleanly
          const qr = Math.round(r / 28) * 28;
          const qg = Math.round(g / 28) * 28;
          const qb = Math.round(b / 28) * 28;
          const key = `${qr},${qg},${qb}`;
          const prev = buckets.get(key);
          if (prev) {
            prev.count++;
            prev.r += r;
            prev.g += g;
            prev.b += b;
          } else {
            buckets.set(key, { count: 1, r, g, b });
          }
        }

        const sorted = Array.from(buckets.values()).sort((a, b) => b.count - a.count);
        const picked: { r: number; g: number; b: number; hex: string }[] = [];

        for (const entry of sorted) {
          const avgR = Math.min(255, Math.round(entry.r / entry.count));
          const avgG = Math.min(255, Math.round(entry.g / entry.count));
          const avgB = Math.min(255, Math.round(entry.b / entry.count));
          const tooClose = picked.some(
            (p) => Math.hypot(p.r - avgR, p.g - avgG, p.b - avgB) < 48
          );
          if (!tooClose) {
            const hex =
              '#' +
              [avgR, avgG, avgB]
                .map((v) => v.toString(16).padStart(2, '0').toUpperCase())
                .join('');
            picked.push({ r: avgR, g: avgG, b: avgB, hex });
          }
          if (picked.length >= 5) break;
        }

        resolve(picked.map((p) => p.hex));
      } catch {
        resolve([]);
      }
    };
    img.onerror = () => resolve([]);
    img.src = src;
  });
}

export function buildTextEffectStyle(el: CustomCanvasElement): React.CSSProperties {
  const effect = el.textEffect || 'none';
  const effColor = el.effectColor || '#7D2AE8';
  const baseColor = el.color || '#111827';

  switch (effect) {
    case 'shadow':
      return {
        textShadow: `3px 4px 8px rgba(15, 23, 42, 0.38)`,
      };
    case 'lift':
      return {
        textShadow: `0 6px 18px rgba(15, 23, 42, 0.45)`,
      };
    case 'hollow':
      return {
        color: 'transparent',
        WebkitTextStroke: `2px ${baseColor}`,
      };
    case 'splice':
      return {
        color: 'transparent',
        WebkitTextStroke: `2px ${baseColor}`,
        textShadow: `3px 3px 0px ${effColor}`,
      };
    case 'outline':
      return {
        WebkitTextStroke: `2px ${effColor}`,
        paintOrder: 'stroke fill',
      };
    case 'echo':
      return {
        textShadow: `-3px 3px 0px ${effColor}99, -6px 6px 0px ${effColor}44`,
      };
    case 'neon':
      return {
        color: '#FFFFFF',
        textShadow: `0 0 6px ${effColor}, 0 0 14px ${effColor}, 0 0 28px ${effColor}`,
      };
    case 'background':
      return {
        backgroundColor: effColor,
        borderRadius: '10px',
        padding: '6px 14px',
      };
    default:
      return {};
  }
}

export function measureTextBoxHeight(
  el: Partial<CustomCanvasElement>,
  overrideWidth?: number
): number {
  const fontSize = el.fontSize || 36;
  const lineHeight = el.lineHeight ?? 1.25;
  const minLineH = Math.max(24, Math.ceil(fontSize * lineHeight + 12));
  if (typeof document === 'undefined' || !document.body) return minLineH;

  const boxWidth = Math.max(40, Math.round(overrideWidth ?? el.width ?? 280));
  const rawText = el.isPageNumber ? '1' : el.text ?? 'Text';
  const rawLines = rawText.split('\n');
  const formattedLines =
    el.listStyle === 'disc'
      ? rawLines.map((l) => (l.startsWith('• ') ? l : `• ${l}`))
      : el.listStyle === 'decimal'
      ? rawLines.map((l, idx) => `${idx + 1}. ${l.replace(/^\d+\.\s*/, '')}`)
      : rawLines;

  const probe = document.createElement('div');
  probe.style.position = 'fixed';
  probe.style.left = '-9999px';
  probe.style.top = '-9999px';
  probe.style.visibility = 'hidden';
  probe.style.pointerEvents = 'none';
  probe.style.boxSizing = 'border-box';
  probe.style.width = `${boxWidth}px`;
  probe.style.padding = '2px 4px';
  probe.style.fontFamily = el.fontFamily || 'Plus Jakarta Sans';
  probe.style.fontSize = `${fontSize}px`;
  probe.style.fontWeight = el.fontWeight || 'normal';
  probe.style.fontStyle = el.fontStyle || 'normal';
  probe.style.textTransform = el.textTransform || 'none';
  probe.style.letterSpacing = `${el.letterSpacing ?? 0}px`;
  probe.style.lineHeight = String(lineHeight);
  probe.style.whiteSpace = 'pre-wrap';
  probe.style.wordBreak = 'break-word';
  probe.textContent = formattedLines.map((l) => (l === '' ? ' ' : l)).join('\n');

  document.body.appendChild(probe);
  const measured = Math.ceil(probe.scrollHeight);
  document.body.removeChild(probe);

  return Math.max(minLineH, measured + 4);
}

export function uid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}
