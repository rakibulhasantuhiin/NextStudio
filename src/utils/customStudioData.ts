import {
  CustomAnimationType,
  CustomCanvasElement,
  CustomCanvasPreset,
  CustomFontAsset,
  CustomShapeCategoryId,
  CustomStudioState,
  CustomTemplateDefinition,
  CustomTextEffectType,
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
    id: 'a5-flyer',
    nameEn: 'A5 Flyer / Leaflet',
    nameBn: 'A5 ফ্লায়ার / লিফলেট',
    widthPx: 559,
    heightPx: 794,
    widthMm: 148,
    heightMm: 210,
  },
  {
    id: 'square-1080',
    nameEn: 'Square Social Post (1:1)',
    nameBn: 'স্কয়ার পোস্ট (1080×1080)',
    widthPx: 900,
    heightPx: 900,
    widthMm: 210,
    heightMm: 210,
  },
  {
    id: 'instagram-portrait',
    nameEn: 'Portrait Post (4:5)',
    nameBn: 'পোর্ট্রেট পোস্ট (4:5)',
    widthPx: 864,
    heightPx: 1080,
    widthMm: 180,
    heightMm: 225,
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
    nameEn: 'YouTube Thumbnail / Slide (16:9)',
    nameBn: 'ইউটিউব থাম্বনেইল (16:9)',
    widthPx: 1120,
    heightPx: 630,
    widthMm: 297,
    heightMm: 167,
  },
  {
    id: 'facebook-cover',
    nameEn: 'Facebook Cover Banner',
    nameBn: 'ফেসবুক কভার ব্যানার',
    widthPx: 1020,
    heightPx: 378,
    widthMm: 270,
    heightMm: 100,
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
    nameEn: 'Certificate / Award (A4)',
    nameBn: 'সার্টিফিকেট / অ্যাওয়ার্ড',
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
  { hex: '#111827', name: 'Obsidian Charcoal কালো' },
  { hex: '#000000', name: 'Pure Black' },
  { hex: '#374151', name: 'Graphite Slate' },
  { hex: '#64748B', name: 'Muted Slate ধূসর' },
  { hex: '#94A3B8', name: 'Cool Silver' },
  { hex: '#FAF7F2', name: 'Warm Cream ক্রিম' },
  { hex: '#FFFFFF', name: 'Crisp White সাদা' },

  { hex: '#E58D00', name: 'Studio Amber Gold সোনালী' },
  { hex: '#D97706', name: 'Deep Amber' },
  { hex: '#F59E0B', name: 'Golden Yellow হলুদ' },
  { hex: '#FDE047', name: 'Sunburst Yellow' },
  { hex: '#FFF4E0', name: 'Soft Honey Cream' },
  { hex: '#EA580C', name: 'Burnt Orange কমলা' },
  { hex: '#92400E', name: 'Warm Bronze ব্রোঞ্জ' },

  { hex: '#DC2626', name: 'Crimson Red লাল' },
  { hex: '#EF4444', name: 'Coral Red' },
  { hex: '#E11D48', name: 'Rose Crimson' },
  { hex: '#16A34A', name: 'Emerald Green সবুজ' },
  { hex: '#0D9488', name: 'Deep Teal টিল' },
  { hex: '#0284C7', name: 'Studio Blue নীল' },
  { hex: '#1E3A8A', name: 'Royal Navy গাঢ় নীল' },

  { hex: '#0F172A', name: 'Midnight Ink' },
  { hex: '#FEF3C7', name: 'Pale Gold Tint' },
  { hex: '#ECFDF5', name: 'Soft Mint Cream' },
  { hex: '#EFF6FF', name: 'Soft Ice Blue' },
  { hex: '#FEF2F2', name: 'Blush Tint' },
  { hex: '#B45309', name: 'Antique Gold' },
  { hex: '#434343', name: 'Neutral Charcoal' },
];

export const CUSTOM_GRADIENT_COLORS: { value: string; name: string }[] = [
  { value: 'linear-gradient(135deg, #F59E0B 0%, #D97706 100%)', name: 'Amber Gold Studio' },
  { value: 'linear-gradient(135deg, #111827 0%, #374151 100%)', name: 'Charcoal Obsidian' },
  { value: 'linear-gradient(135deg, #FAF7F2 0%, #FDE68A 100%)', name: 'Warm Cream Gold' },
  { value: 'linear-gradient(135deg, #FEF3C7 0%, #FFFBEB 100%)', name: 'Certificate Parchment' },
  { value: 'linear-gradient(135deg, #EA580C 0%, #F59E0B 100%)', name: 'Sunset Flame' },
  { value: 'linear-gradient(135deg, #DC2626 0%, #F97316 100%)', name: 'Festival Red Gold' },
  { value: 'linear-gradient(135deg, #0F172A 0%, #1E3A8A 100%)', name: 'Midnight Royal Navy' },
  { value: 'linear-gradient(135deg, #065F46 0%, #10B981 100%)', name: 'Emerald Jade' },
  { value: 'linear-gradient(135deg, #0284C7 0%, #38BDF8 100%)', name: 'Clear Sky Blue' },
  { value: 'linear-gradient(135deg, #FFF1F2 0%, #FEF3C7 100%)', name: 'Soft Peach Cream' },
  { value: 'linear-gradient(135deg, #ECFDF5 0%, #D1FAE5 100%)', name: 'Fresh Mint Cream' },
  { value: 'linear-gradient(135deg, #111827 0%, #000000 100%)', name: 'Deep Matte Black' },
];

export interface ShapeCategoryMeta {
  id: CustomShapeCategoryId;
  labelEn: string;
  labelBn: string;
}

export const CUSTOM_SHAPE_CATEGORIES: ShapeCategoryMeta[] = [
  { id: 'lines', labelEn: 'Lines', labelBn: 'লাইন (Lines)' },
  { id: 'basic', labelEn: 'Basic shapes', labelBn: 'বেসিক শেপস' },
  { id: 'polygons', labelEn: 'Polygons', labelBn: 'বহুভুজ (Polygons)' },
  { id: 'stars', labelEn: 'Stars', labelBn: 'তারা ও সিল (Stars)' },
  { id: 'arrows', labelEn: 'Arrows', labelBn: 'তীর (Arrows)' },
  { id: 'flowchart', labelEn: 'Flowchart shapes', labelBn: 'ফ্লোচার্ট শেপস' },
  { id: 'speech', labelEn: 'Speech bubbles', labelBn: 'স্পিচ বাবল' },
  { id: 'clouds', labelEn: 'Clouds', labelBn: 'মেঘ (Clouds)' },
  { id: 'hearts', labelEn: 'Hearts', labelBn: 'হৃদয় (Hearts)' },
  { id: 'banners', labelEn: 'Banners', labelBn: 'ব্যানার ও ফিতা' },
  { id: 'teardrops', labelEn: 'Teardrops', labelBn: 'ড্রপ শেপস' },
  { id: 'cogs', labelEn: 'Cogs', labelBn: 'গিয়ার ও চাকা (Cogs)' },
  { id: 'square-stars', labelEn: 'Square stars', labelBn: 'স্কয়ার স্টার' },
  { id: 'organic', labelEn: 'Organic shapes', labelBn: 'অর্গানিক শেপস' },
  { id: 'abstract', labelEn: 'Abstract shapes', labelBn: 'অ্যাবস্ট্র্যাক্ট শেপস' },
];

export interface ShapeCatalogItem {
  id: string;
  category: CustomShapeCategoryId;
  labelEn: string;
  labelBn: string;
  keywords: string;
  kind?: 'shape' | 'line' | 'badge';
  defaultW: number;
  defaultH: number;
}

export const CUSTOM_SHAPES: ShapeCatalogItem[] = [
  // 1. LINES (17 items from Lines screenshot)
  { id: 'line-wave-s', category: 'lines', labelEn: 'Wave Ribbon Line', labelBn: 'ঢেউ লাইন', keywords: 'line wave curve ribbon s', kind: 'line', defaultW: 280, defaultH: 60 },
  { id: 'line-square-outline', category: 'lines', labelEn: 'Square Outline Ends', labelBn: 'খালি স্কয়ার লাইন', keywords: 'line square outline bracket connector', kind: 'line', defaultW: 280, defaultH: 30 },
  { id: 'line-square-solid', category: 'lines', labelEn: 'Square Solid Ends', labelBn: 'সলিড স্কয়ার লাইন', keywords: 'line square solid connector', kind: 'line', defaultW: 280, defaultH: 30 },
  { id: 'line-dotted', category: 'lines', labelEn: 'Dotted Line', labelBn: 'ডটেড লাইন', keywords: 'line dotted divider dots rule', kind: 'line', defaultW: 280, defaultH: 24 },
  { id: 'line-dashed', category: 'lines', labelEn: 'Dashed Line', labelBn: 'ড্যাশড লাইন', keywords: 'line dashed divider cut rule', kind: 'line', defaultW: 280, defaultH: 24 },
  { id: 'line-circle-solid', category: 'lines', labelEn: 'Circle Solid Ends', labelBn: 'বৃত্ত প্রান্ত লাইন', keywords: 'line circle dot solid connector', kind: 'line', defaultW: 280, defaultH: 30 },
  { id: 'line', category: 'lines', labelEn: 'Solid Line', labelBn: 'সলিড লাইন', keywords: 'line divider rule bar solid', kind: 'line', defaultW: 280, defaultH: 24 },
  { id: 'line-diamond-solid', category: 'lines', labelEn: 'Diamond Solid Ends', labelBn: 'ডায়মন্ড প্রান্ত লাইন', keywords: 'line diamond connector solid', kind: 'line', defaultW: 280, defaultH: 30 },
  { id: 'line-circle-outline', category: 'lines', labelEn: 'Circle Outline Ends', labelBn: 'খালি বৃত্ত লাইন', keywords: 'line circle outline connector', kind: 'line', defaultW: 280, defaultH: 30 },
  { id: 'line-diamond-outline', category: 'lines', labelEn: 'Diamond Outline Ends', labelBn: 'খালি ডায়মন্ড লাইন', keywords: 'line diamond outline connector', kind: 'line', defaultW: 280, defaultH: 30 },
  { id: 'line-bar-ends', category: 'lines', labelEn: 'Bar Cap Line', labelBn: 'বার প্রান্ত লাইন', keywords: 'line bar dimension measure tick', kind: 'line', defaultW: 280, defaultH: 30 },
  { id: 'line-arrow-right', category: 'lines', labelEn: 'Filled Arrow Line', labelBn: 'তীর লাইন', keywords: 'line arrow right pointer', kind: 'line', defaultW: 280, defaultH: 32 },
  { id: 'line-dotted-arrow-both', category: 'lines', labelEn: 'Dotted Double Arrow', labelBn: 'ডটেড দুইমুখী তীর', keywords: 'line dotted double arrow both', kind: 'line', defaultW: 280, defaultH: 32 },
  { id: 'line-open-arrow-both', category: 'lines', labelEn: 'Open Double Arrow', labelBn: 'দুইমুখী তীর লাইন', keywords: 'line open arrow both', kind: 'line', defaultW: 280, defaultH: 32 },
  { id: 'line-open-arrow-right', category: 'lines', labelEn: 'Open Arrow Line', labelBn: 'ওপেন তীর লাইন', keywords: 'line open arrow right', kind: 'line', defaultW: 280, defaultH: 32 },
  { id: 'line-dotted-arrow-right', category: 'lines', labelEn: 'Dotted Arrow Line', labelBn: 'ডটেড তীর লাইন', keywords: 'line dotted arrow right', kind: 'line', defaultW: 280, defaultH: 32 },
  { id: 'line-wave-multi', category: 'lines', labelEn: 'Squiggle Wave Line', labelBn: 'জিগজ্যাগ ঢেউ', keywords: 'line multi wave squiggle zig', kind: 'line', defaultW: 280, defaultH: 56 },

  // 2. BASIC SHAPES (20 items from Basic shapes screenshot)
  { id: 'square', category: 'basic', labelEn: 'Square', labelBn: 'বর্গক্ষেত্র', keywords: 'square box rectangle shape', kind: 'shape', defaultW: 180, defaultH: 180 },
  { id: 'rounded-rect', category: 'basic', labelEn: 'Rounded Square', labelBn: 'রাউন্ডেড বক্স', keywords: 'rounded box card pill rectangle', kind: 'shape', defaultW: 200, defaultH: 170 },
  { id: 'circle', category: 'basic', labelEn: 'Circle', labelBn: 'বৃত্ত', keywords: 'circle round dot ball shape', kind: 'shape', defaultW: 180, defaultH: 180 },
  { id: 'triangle', category: 'basic', labelEn: 'Triangle', labelBn: 'ত্রিভুজ', keywords: 'triangle pyramid arrow up', kind: 'shape', defaultW: 180, defaultH: 165 },
  { id: 'triangle-down', category: 'basic', labelEn: 'Inverted Triangle', labelBn: 'উল্টো ত্রিভুজ', keywords: 'triangle down inverted pointer', kind: 'shape', defaultW: 180, defaultH: 165 },
  { id: 'diamond', category: 'basic', labelEn: 'Diamond', labelBn: 'ডায়মন্ড', keywords: 'diamond rhombus kite', kind: 'shape', defaultW: 180, defaultH: 180 },
  { id: 'plus-cross', category: 'basic', labelEn: 'Plus / Cross', labelBn: 'প্লাস চিহ্ন', keywords: 'plus cross medical add icon', kind: 'shape', defaultW: 165, defaultH: 165 },
  { id: 'wide-hexagon', category: 'basic', labelEn: 'Wide Hexagon Badge', labelBn: 'প্রশস্ত ষড়ভুজ', keywords: 'wide hexagon shield frame basic', kind: 'shape', defaultW: 210, defaultH: 165 },
  { id: 'concave-square', category: 'basic', labelEn: 'Ticket Notch Box', labelBn: 'টিকিট বক্স', keywords: 'ticket concave corner square label', kind: 'shape', defaultW: 185, defaultH: 185 },
  { id: 'parallelogram', category: 'basic', labelEn: 'Parallelogram Right', labelBn: 'ডান বাঁকা বক্স', keywords: 'parallelogram slant dynamic card', kind: 'shape', defaultW: 220, defaultH: 130 },
  { id: 'parallelogram-left', category: 'basic', labelEn: 'Parallelogram Left', labelBn: 'বাম বাঁকা বক্স', keywords: 'parallelogram slant left card', kind: 'shape', defaultW: 220, defaultH: 130 },
  { id: 'trapezoid', category: 'basic', labelEn: 'Trapezoid Up', labelBn: 'ট্রাপিজয়েড', keywords: 'trapezoid base stand basic', kind: 'shape', defaultW: 200, defaultH: 145 },
  { id: 'trapezoid-down', category: 'basic', labelEn: 'Trapezoid Down', labelBn: 'উল্টো ট্রাপিজয়েড', keywords: 'trapezoid down funnel basic', kind: 'shape', defaultW: 200, defaultH: 145 },
  { id: 'u-shape', category: 'basic', labelEn: 'U-Shield', labelBn: 'ইউ-শেপ', keywords: 'u shape rounded bottom shield badge', kind: 'shape', defaultW: 170, defaultH: 190 },
  { id: 'arch-shape', category: 'basic', labelEn: 'Arch Door', labelBn: 'আর্চ শেপ', keywords: 'arch window dome door', kind: 'shape', defaultW: 170, defaultH: 190 },
  { id: 'right-triangle', category: 'basic', labelEn: 'Right Triangle', labelBn: 'সমকোণী ত্রিভুজ', keywords: 'right triangle corner angle', kind: 'shape', defaultW: 180, defaultH: 180 },
  { id: 'semi-circle', category: 'basic', labelEn: 'Semi Circle', labelBn: 'অর্ধবৃত্ত', keywords: 'semi circle half dome', kind: 'shape', defaultW: 200, defaultH: 110 },
  { id: 'quarter-circle', category: 'basic', labelEn: 'Quarter Circle', labelBn: 'চতুর্থাংশ বৃত্ত', keywords: 'quarter circle wedge pie', kind: 'shape', defaultW: 180, defaultH: 180 },
  { id: 'quarter-ring', category: 'basic', labelEn: 'Quarter Arc Ring', labelBn: 'কোয়ার্টার রিং', keywords: 'quarter ring arc curve geometric', kind: 'shape', defaultW: 180, defaultH: 180 },
  { id: 'half-ring', category: 'basic', labelEn: 'Half Rainbow Ring', labelBn: 'হাফ রিং আর্চ', keywords: 'half ring rainbow arch bridge', kind: 'shape', defaultW: 210, defaultH: 120 },

  // 3. POLYGONS (7 items from Polygons screenshot)
  { id: 'pentagon', category: 'polygons', labelEn: 'Pentagon', labelBn: 'পঞ্চভুজ', keywords: 'pentagon polygon 5', kind: 'shape', defaultW: 180, defaultH: 175 },
  { id: 'hexagon', category: 'polygons', labelEn: 'Hexagon Pointed', labelBn: 'ষড়ভুজ লম্বা', keywords: 'hexagon polygon badge 6', kind: 'shape', defaultW: 165, defaultH: 190 },
  { id: 'hexagon-flat', category: 'polygons', labelEn: 'Hexagon Flat', labelBn: 'ষড়ভুজ চ্যাপ্টা', keywords: 'hexagon flat top polygon 6', kind: 'shape', defaultW: 190, defaultH: 165 },
  { id: 'octagon', category: 'polygons', labelEn: 'Octagon', labelBn: 'অষ্টভুজ', keywords: 'octagon stop sign polygon 8', kind: 'shape', defaultW: 180, defaultH: 180 },
  { id: 'chamfer-square', category: 'polygons', labelEn: 'Beveled Octagon', labelBn: 'কাটা কোণা বক্স', keywords: 'chamfer bevel octagon box', kind: 'shape', defaultW: 180, defaultH: 180 },
  { id: 'heptagon', category: 'polygons', labelEn: 'Heptagon', labelBn: 'সপ্তভুজ', keywords: 'heptagon polygon 7 sides', kind: 'shape', defaultW: 180, defaultH: 180 },
  { id: 'decagon', category: 'polygons', labelEn: 'Decagon', labelBn: 'দশভুজ', keywords: 'decagon polygon 10 sides', kind: 'shape', defaultW: 180, defaultH: 180 },

  // 4. STARS (14 items from Stars screenshot)
  { id: 'star-4', category: 'stars', labelEn: '4-Point Star', labelBn: '৪-কোণা তারা', keywords: 'star 4 sparkle diamond', kind: 'badge', defaultW: 180, defaultH: 180 },
  { id: 'star', category: 'stars', labelEn: '5-Point Star', labelBn: '৫-কোণা তারা', keywords: 'star rating gold sparkle', kind: 'badge', defaultW: 180, defaultH: 180 },
  { id: 'star-6', category: 'stars', labelEn: '6-Point Star', labelBn: '৬-কোণা তারা', keywords: 'star 6 badge seal', kind: 'badge', defaultW: 180, defaultH: 180 },
  { id: 'star-8', category: 'stars', labelEn: '8-Point Star', labelBn: '৮-কোণা তারা', keywords: 'star 8 burst sparkle seal', kind: 'badge', defaultW: 185, defaultH: 185 },
  { id: 'star-10', category: 'stars', labelEn: '10-Point Soft Seal', labelBn: '১০-কোণা সিল', keywords: 'star 10 soft badge sticker', kind: 'badge', defaultW: 185, defaultH: 185 },
  { id: 'star-12', category: 'stars', labelEn: '12-Point Sharp Star', labelBn: '১২-কোণা তারা', keywords: 'star 12 burst badge', kind: 'badge', defaultW: 185, defaultH: 185 },
  { id: 'star-16', category: 'stars', labelEn: '16-Point Burst Star', labelBn: '১৬-কোণা স্টার', keywords: 'star 16 offer burst promo', kind: 'badge', defaultW: 190, defaultH: 190 },
  { id: 'star-20', category: 'stars', labelEn: '20-Point Scallop Badge', labelBn: '২০-কোণা সিল', keywords: 'star 20 scallop badge award', kind: 'badge', defaultW: 190, defaultH: 190 },
  { id: 'burst', category: 'stars', labelEn: '24-Point Seal Burst', labelBn: '২৪-কোণা স্টার সিল', keywords: 'burst seal badge offer sticker', kind: 'badge', defaultW: 190, defaultH: 190 },
  { id: 'star-7', category: 'stars', labelEn: '7-Point Star', labelBn: '৭-কোণা তারা', keywords: 'star 7 geometric seal', kind: 'badge', defaultW: 180, defaultH: 180 },
  { id: 'star-spiky-10', category: 'stars', labelEn: '10-Ray Sunburst', labelBn: 'তীক্ষ্ণ ১০-কিরণ', keywords: 'spiky sunburst rays star 10', kind: 'badge', defaultW: 185, defaultH: 185 },
  { id: 'star-sun-12', category: 'stars', labelEn: '12-Ray Explosion', labelBn: '১২-কিরণ তারা', keywords: 'sunburst star 12 explosion', kind: 'badge', defaultW: 185, defaultH: 185 },
  { id: 'star-spiky-14', category: 'stars', labelEn: '14-Ray Spike Star', labelBn: '১৪-কিরণ তারা', keywords: 'spiky explosion 14 star', kind: 'badge', defaultW: 185, defaultH: 185 },
  { id: 'star-seal-32', category: 'stars', labelEn: '32-Tooth Certificate Seal', labelBn: '৩২-কোণা সার্টিফিকেট সিল', keywords: 'certificate seal 32 scallop sticker', kind: 'badge', defaultW: 195, defaultH: 195 },

  // 5. ARROWS (10 items from Arrows screenshot)
  { id: 'arrow-right', category: 'arrows', labelEn: 'Block Arrow Right', labelBn: 'ডান তীর', keywords: 'arrow right pointer direction', kind: 'shape', defaultW: 210, defaultH: 140 },
  { id: 'arrow-left', category: 'arrows', labelEn: 'Block Arrow Left', labelBn: 'বাম তীর', keywords: 'arrow left back direction', kind: 'shape', defaultW: 210, defaultH: 140 },
  { id: 'arrow-up', category: 'arrows', labelEn: 'Block Arrow Up', labelBn: 'উপরের তীর', keywords: 'arrow up upload north', kind: 'shape', defaultW: 150, defaultH: 200 },
  { id: 'arrow-down', category: 'arrows', labelEn: 'Block Arrow Down', labelBn: 'নিচের তীর', keywords: 'arrow down download south', kind: 'shape', defaultW: 150, defaultH: 200 },
  { id: 'arrow-both', category: 'arrows', labelEn: 'Horizontal Double Arrow', labelBn: 'দুইমুখী অনুভূমিক তীর', keywords: 'arrow both double direction compare', kind: 'shape', defaultW: 230, defaultH: 120 },
  { id: 'arrow-vertical', category: 'arrows', labelEn: 'Vertical Double Arrow', labelBn: 'দুইমুখী উল্লম্ব তীর', keywords: 'arrow vertical double height', kind: 'shape', defaultW: 120, defaultH: 220 },
  { id: 'arrow-pentagon', category: 'arrows', labelEn: 'Pentagon Arrow Tag', labelBn: 'তীর ব্যানার', keywords: 'arrow pentagon tag step timeline', kind: 'shape', defaultW: 230, defaultH: 115 },
  { id: 'arrow-chevron', category: 'arrows', labelEn: 'Chevron Arrow', labelBn: 'শেভরণ তীর', keywords: 'chevron step arrow progress', kind: 'shape', defaultW: 230, defaultH: 115 },
  { id: 'arrow-notched-left', category: 'arrows', labelEn: 'Slim Left Pointer', labelBn: 'সরু বাম তীর', keywords: 'arrow left slim long', kind: 'shape', defaultW: 220, defaultH: 110 },
  { id: 'arrow-flared-both', category: 'arrows', labelEn: 'Classic Double Arrow', labelBn: 'পয়েন্টার ডাবল তীর', keywords: 'double arrow slim', kind: 'shape', defaultW: 230, defaultH: 115 },

  // 6. FLOWCHART SHAPES (10 items from Flowchart shapes screenshot)
  { id: 'flow-preparation', category: 'flowchart', labelEn: 'Preparation Node', labelBn: 'প্রস্তুতি ধাপ', keywords: 'flowchart preparation hexagon', kind: 'shape', defaultW: 220, defaultH: 130 },
  { id: 'pill', category: 'flowchart', labelEn: 'Terminator Pill', labelBn: 'টার্মিনেটর পিল', keywords: 'pill button capsule terminator start end', kind: 'badge', defaultW: 220, defaultH: 110 },
  { id: 'flow-process', category: 'flowchart', labelEn: 'Process Box', labelBn: 'প্রসেস বক্স', keywords: 'flowchart process step rect', kind: 'shape', defaultW: 220, defaultH: 145 },
  { id: 'flow-decision', category: 'flowchart', labelEn: 'Decision Diamond', labelBn: 'সিদ্ধান্ত ডায়মন্ড', keywords: 'flowchart decision diamond condition', kind: 'shape', defaultW: 190, defaultH: 165 },
  { id: 'flow-document', category: 'flowchart', labelEn: 'Document Wave', labelBn: 'ডকুমেন্ট ওয়েভ', keywords: 'flowchart document paper wave', kind: 'shape', defaultW: 210, defaultH: 150 },
  { id: 'flow-data', category: 'flowchart', labelEn: 'Data Input/Output', labelBn: 'ডাটা ইনপুট', keywords: 'flowchart data parallelogram io', kind: 'shape', defaultW: 215, defaultH: 140 },
  { id: 'flow-manual-op', category: 'flowchart', labelEn: 'Manual Operation', labelBn: 'ম্যানুয়াল অপারেশন', keywords: 'flowchart trapezoid manual operation', kind: 'shape', defaultW: 210, defaultH: 145 },
  { id: 'flow-delay', category: 'flowchart', labelEn: 'Delay D-Shape', labelBn: 'ডি-শেপ ডিলে', keywords: 'flowchart delay d shape bullet', kind: 'shape', defaultW: 210, defaultH: 145 },
  { id: 'flow-merge', category: 'flowchart', labelEn: 'Merge Funnel', labelBn: 'মার্জ ত্রিভুজ', keywords: 'flowchart merge triangle inverted', kind: 'shape', defaultW: 180, defaultH: 165 },
  { id: 'flow-display', category: 'flowchart', labelEn: 'Display Pointer', labelBn: 'ডিসপ্লে শেপ', keywords: 'flowchart display crt banner', kind: 'shape', defaultW: 210, defaultH: 145 },

  // 7. SPEECH BUBBLES (5 items from Speech bubbles screenshot)
  { id: 'speech-bubble-rect', category: 'speech', labelEn: 'Sharp Speech Bubble', labelBn: 'বর্গাকার স্পিচ বাবল', keywords: 'speech bubble chat sharp box', kind: 'shape', defaultW: 210, defaultH: 165 },
  { id: 'speech-bubble-oval', category: 'speech', labelEn: 'Oval Speech Bubble', labelBn: 'ওভাল স্পিচ বাবল', keywords: 'speech bubble oval comic chat', kind: 'shape', defaultW: 210, defaultH: 160 },
  { id: 'thought-bubble', category: 'speech', labelEn: 'Thought Cloud Bubble', labelBn: 'চিন্তার মেঘ বাবল', keywords: 'thought bubble cloud comic', kind: 'shape', defaultW: 220, defaultH: 160 },
  { id: 'speech-bubble', category: 'speech', labelEn: 'Rounded Speech Bubble', labelBn: 'রাউন্ডেড স্পিচ বাবল', keywords: 'speech bubble chat quote message', kind: 'shape', defaultW: 210, defaultH: 165 },
  { id: 'speech-bubble-curved', category: 'speech', labelEn: 'Curved Tail Bubble', labelBn: 'কার্ভ টেইল বাবল', keywords: 'speech bubble curved tail quote', kind: 'shape', defaultW: 210, defaultH: 165 },

  // 8. CLOUDS (5 items from Clouds screenshot)
  { id: 'cloud', category: 'clouds', labelEn: 'Fluffy Cloud', labelBn: 'তুলতুলে মেঘ', keywords: 'cloud sky fluffy weather', kind: 'shape', defaultW: 220, defaultH: 145 },
  { id: 'cloud-cumulus', category: 'clouds', labelEn: 'Cumulus Cloud', labelBn: 'স্তর মেঘ', keywords: 'cloud cumulus flat bottom', kind: 'shape', defaultW: 220, defaultH: 135 },
  { id: 'cloud-twin', category: 'clouds', labelEn: 'Twin-Peak Cloud', labelBn: 'ডাবল পিক মেঘ', keywords: 'cloud twin wave sky', kind: 'shape', defaultW: 220, defaultH: 135 },
  { id: 'cloud-billow', category: 'clouds', labelEn: 'Billow Cloud', labelBn: 'বিলো মেঘ', keywords: 'cloud billow smooth curve', kind: 'shape', defaultW: 215, defaultH: 140 },
  { id: 'cloud-dome', category: 'clouds', labelEn: 'High-Dome Cloud', labelBn: 'বড় গম্বুজ মেঘ', keywords: 'cloud dome weather illustration', kind: 'shape', defaultW: 215, defaultH: 150 },

  // 9. HEARTS (5 items from Hearts screenshot)
  { id: 'heart', category: 'hearts', labelEn: 'Classic Heart', labelBn: 'ক্লাসিক হৃদয়', keywords: 'heart love valentine', kind: 'shape', defaultW: 180, defaultH: 165 },
  { id: 'heart-wide', category: 'hearts', labelEn: 'Plump Heart', labelBn: 'প্রশস্ত হৃদয়', keywords: 'heart wide cute love', kind: 'shape', defaultW: 190, defaultH: 165 },
  { id: 'heart-round', category: 'hearts', labelEn: 'Soft Heart', labelBn: 'নরম হৃদয়', keywords: 'heart round smooth love', kind: 'shape', defaultW: 190, defaultH: 160 },
  { id: 'heart-tall', category: 'hearts', labelEn: 'Slender Heart', labelBn: 'লম্বা হৃদয়', keywords: 'heart tall vertical love', kind: 'shape', defaultW: 165, defaultH: 190 },
  { id: 'heart-notch', category: 'hearts', labelEn: 'Deep Notch Heart', labelBn: 'আধুনিক হৃদয়', keywords: 'heart notch stylized love', kind: 'shape', defaultW: 165, defaultH: 190 },

  // 10. BANNERS (5 items from Banners screenshot)
  { id: 'ribbon', category: 'banners', labelEn: 'Ribbon Banner', labelBn: 'রিবন ব্যানার', keywords: 'ribbon banner tag header', kind: 'badge', defaultW: 260, defaultH: 105 },
  { id: 'banner-point', category: 'banners', labelEn: 'Pointed Flag Banner', labelBn: 'পয়েন্টেড ব্যানার', keywords: 'banner shield pointed flag', kind: 'badge', defaultW: 150, defaultH: 200 },
  { id: 'bookmark', category: 'banners', labelEn: 'Bookmark Ribbon', labelBn: 'বুকমার্ক ফিতা', keywords: 'bookmark flag ribbon vertical tag', kind: 'badge', defaultW: 150, defaultH: 200 },
  { id: 'banner-rounded-point', category: 'banners', labelEn: 'Rounded Pointed Tag', labelBn: 'রাউন্ডেড পয়েন্ট ট্যাগ', keywords: 'tag badge pointed ribbon', kind: 'badge', defaultW: 140, defaultH: 200 },
  { id: 'banner-rounded-notch', category: 'banners', labelEn: 'Rounded Swallowtail Tag', labelBn: 'রাউন্ডেড বুকমার্ক', keywords: 'bookmark rounded tag ribbon', kind: 'badge', defaultW: 140, defaultH: 200 },

  // 11. TEARDROPS (5 items from Teardrops screenshot)
  { id: 'drop-narrow', category: 'teardrops', labelEn: 'Slim Teardrop', labelBn: 'সরু ড্রপ', keywords: 'teardrop slim water drop oil', kind: 'shape', defaultW: 130, defaultH: 200 },
  { id: 'drop-classic', category: 'teardrops', labelEn: 'Classic Water Drop', labelBn: 'পানির ফোঁটা', keywords: 'teardrop classic water rain', kind: 'shape', defaultW: 145, defaultH: 195 },
  { id: 'drop-wide', category: 'teardrops', labelEn: 'Wide Drop', labelBn: 'চওড়া ড্রপ', keywords: 'teardrop wide rain badge', kind: 'shape', defaultW: 165, defaultH: 190 },
  { id: 'drop-round', category: 'teardrops', labelEn: 'Plump Raindrop', labelBn: 'গোল ড্রপ', keywords: 'teardrop plump leaf pin', kind: 'shape', defaultW: 175, defaultH: 195 },
  { id: 'drop-flame', category: 'teardrops', labelEn: 'Swirl Flame Drop', labelBn: 'আঁকাবাঁকা ড্রপ', keywords: 'flame teardrop curve swirl', kind: 'shape', defaultW: 145, defaultH: 200 },

  // 12. COGS (6 items from Cogs screenshot)
  { id: 'cog-ring-12', category: 'cogs', labelEn: 'Wide Ring Gear', labelBn: 'রিং গিয়ার', keywords: 'cog gear ring wheel settings', kind: 'badge', defaultW: 180, defaultH: 180 },
  { id: 'cog-12', category: 'cogs', labelEn: 'Standard Gear Cog', labelBn: 'স্ট্যান্ডার্ড গিয়ার', keywords: 'cog gear mechanical wheel', kind: 'badge', defaultW: 180, defaultH: 180 },
  { id: 'cog-sun-12', category: 'cogs', labelEn: 'Thin-Tooth Gear', labelBn: 'সান গিয়ার', keywords: 'cog gear thin tooth machine', kind: 'badge', defaultW: 180, defaultH: 180 },
  { id: 'cog-med-12', category: 'cogs', labelEn: 'Medium Spoke Gear', labelBn: 'স্পোক গিয়ার', keywords: 'cog gear spoke technical', kind: 'badge', defaultW: 180, defaultH: 180 },
  { id: 'cog-pin-12', category: 'cogs', labelEn: 'Solid Hub Gear', labelBn: 'সলিড গিয়ার', keywords: 'cog gear solid small center', kind: 'badge', defaultW: 180, defaultH: 180 },
  { id: 'cog-hub-12', category: 'cogs', labelEn: 'Industrial Gear', labelBn: 'ইন্ডাস্ট্রিয়াল গিয়ার', keywords: 'cog gear industrial mechanical', kind: 'badge', defaultW: 180, defaultH: 180 },

  // 13. SQUARE STARS (5 items from Square stars screenshot)
  { id: 'sqstar-8-thin', category: 'square-stars', labelEn: 'Thin 8-Arm Asterisk', labelBn: 'সরু ৮-বাহু স্টার', keywords: 'asterisk 8 rays cross burst', kind: 'badge', defaultW: 180, defaultH: 180 },
  { id: 'sqstar-8-chunky', category: 'square-stars', labelEn: 'Bold 8-Arm Gear Burst', labelBn: 'মোটা ৮-বাহু স্টার', keywords: 'asterisk 8 chunky retro burst', kind: 'badge', defaultW: 180, defaultH: 180 },
  { id: 'sqstar-5-block', category: 'square-stars', labelEn: 'Chunky 5-Arm Block', labelBn: '৫-বাহু ব্লক স্টার', keywords: 'square star 5 block bold', kind: 'badge', defaultW: 180, defaultH: 180 },
  { id: 'sqstar-5-asterisk', category: 'square-stars', labelEn: '5-Arm Asterisk', labelBn: '৫-বাহু অ্যাস্টেরিস্ক', keywords: 'asterisk 5 point bold', kind: 'badge', defaultW: 180, defaultH: 180 },
  { id: 'sqstar-6-asterisk', category: 'square-stars', labelEn: '6-Arm Snowflake Asterisk', labelBn: '৬-বাহু অ্যাস্টেরিস্ক', keywords: 'asterisk 6 point snow star', kind: 'badge', defaultW: 180, defaultH: 180 },

  // 14. ORGANIC SHAPES (9 items from Organic shapes screenshot)
  { id: 'org-flower-8', category: 'organic', labelEn: '8-Petal Thin Flower', labelBn: '৮-পাপড়ি ফুল', keywords: 'flower petals 8 organic nature', kind: 'shape', defaultW: 185, defaultH: 185 },
  { id: 'org-flower-6', category: 'organic', labelEn: '6-Petal Bloom', labelBn: '৬-পাপড়ি ফুল', keywords: 'flower petals 6 bloom organic', kind: 'shape', defaultW: 185, defaultH: 185 },
  { id: 'org-daisy-8', category: 'organic', labelEn: '8-Petal Daisy', labelBn: 'ডেইজি ফুল', keywords: 'daisy flower 8 organic', kind: 'shape', defaultW: 185, defaultH: 185 },
  { id: 'org-flower-ring', category: 'organic', labelEn: 'Hollow Flower', labelBn: 'খালি কেন্দ্র ফুল', keywords: 'flower hollow ring 6 petals', kind: 'shape', defaultW: 185, defaultH: 185 },
  { id: 'org-clover-4', category: 'organic', labelEn: 'Four-Leaf Clover', labelBn: 'চার পাতার ক্লোভার', keywords: 'clover 4 leaf luck organic', kind: 'shape', defaultW: 185, defaultH: 185 },
  { id: 'org-petal-4', category: 'organic', labelEn: '4-Petal Pinwheel', labelBn: '৪-পাপড়ি নকশা', keywords: 'petal lotus 4 geometric', kind: 'shape', defaultW: 185, defaultH: 185 },
  { id: 'org-leaf', category: 'organic', labelEn: 'Botanical Leaf', labelBn: 'গাছের পাতা', keywords: 'leaf organic botanical nature', kind: 'shape', defaultW: 180, defaultH: 180 },
  { id: 'org-wave-multi', category: 'organic', labelEn: 'Organic Multi Wave', labelBn: 'মসৃণ ঢেউ', keywords: 'wave organic curve ribbon', kind: 'shape', defaultW: 240, defaultH: 80 },
  { id: 'org-wave-s', category: 'organic', labelEn: 'Organic S-Wave', labelBn: 'এস-ওয়েভ ফিতা', keywords: 'wave s ribbon organic', kind: 'shape', defaultW: 240, defaultH: 80 },

  // 15. ABSTRACT SHAPES (8 items from Abstract shapes screenshot + Shield Crest)
  { id: 'abs-wavy-4', category: 'abstract', labelEn: '4-Lobe Wavy Blob', labelBn: 'ওয়েভি ব্লব', keywords: 'abstract blob frame wavy flower', kind: 'shape', defaultW: 185, defaultH: 185 },
  { id: 'abs-hourglass', category: 'abstract', labelEn: 'Hourglass Blob', labelBn: 'আওয়ারগ্লাস শেপ', keywords: 'abstract hourglass pinch modern', kind: 'shape', defaultW: 185, defaultH: 185 },
  { id: 'abs-semis-3', category: 'abstract', labelEn: 'Triple Semi-Circle Stack', labelBn: 'ট্রিপল অর্ধবৃত্ত', keywords: 'abstract semi stack geometric bauhaus', kind: 'shape', defaultW: 210, defaultH: 165 },
  { id: 'abs-pills-2', category: 'abstract', labelEn: 'Stacked Pills Duo', labelBn: 'ডাবল পিল স্ট্যাক', keywords: 'abstract pills stack modern', kind: 'shape', defaultW: 185, defaultH: 185 },
  { id: 'abs-chamfer-diag', category: 'abstract', labelEn: 'Diagonal Chamfer', labelBn: 'ডায়াগোনাল চ্যাম্ফার', keywords: 'abstract hexagon diagonal geometric', kind: 'shape', defaultW: 185, defaultH: 185 },
  { id: 'abs-pinwheel', category: 'abstract', labelEn: 'Pinwheel Blades', labelBn: 'পিনহুইল ব্লেড', keywords: 'abstract pinwheel propeller swirl', kind: 'shape', defaultW: 185, defaultH: 185 },
  { id: 'abs-twin-spark', category: 'abstract', labelEn: 'Twin Spark Diamonds', labelBn: 'টুইন স্পার্ক', keywords: 'abstract twin spark bowtie', kind: 'shape', defaultW: 210, defaultH: 170 },
  { id: 'abs-clover-hole', category: 'abstract', labelEn: 'Clover Cutout Frame', labelBn: 'ক্লোভার ফ্রেম', keywords: 'abstract clover square hole frame', kind: 'shape', defaultW: 185, defaultH: 185 },
  { id: 'shield', category: 'abstract', labelEn: 'Shield Crest', labelBn: 'শিল্ড', keywords: 'shield crest security badge', kind: 'badge', defaultW: 165, defaultH: 190 },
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
  { id: 'sale-50', labelEn: '50% OFF Badge', labelBn: '৫০% ছাড় ব্যাজ', keywords: 'sale 50 percent discount promo', defaultW: 175, defaultH: 175 },
  { id: 'golden-laurel', labelEn: 'Award Wreath', labelBn: 'অ্যাওয়ার্ড', keywords: 'laurel award winner gold trophy', defaultW: 190, defaultH: 160 },
  { id: 'gold-medal', labelEn: 'Gold Medal', labelBn: 'স্বর্ণপদক', keywords: 'medal gold winner 1st prize certificate', defaultW: 145, defaultH: 185 },
  { id: 'sunflower-sticker', labelEn: 'Sun Floral', labelBn: 'সূর্যমুখী', keywords: 'sun flower floral nature sticker', defaultW: 160, defaultH: 160 },
  { id: 'sparkle-duo', labelEn: 'Sparkles', labelBn: 'স্পার্কল', keywords: 'sparkle magic glow stars', defaultW: 160, defaultH: 160 },
  { id: 'crescent-lantern', labelEn: 'Crescent Moon', labelBn: 'চাঁদ ও তারা', keywords: 'moon crescent eid ramadan islamic', defaultW: 170, defaultH: 170 },
  { id: 'crown-gold', labelEn: 'Royal Crown', labelBn: 'মুকুট', keywords: 'crown royal king queen gold', defaultW: 175, defaultH: 140 },
  { id: 'trophy-cup', labelEn: 'Trophy', labelBn: 'ট্রফি', keywords: 'trophy champion cup winner', defaultW: 150, defaultH: 170 },
  { id: 'ribbon-banner-blue', labelEn: 'Header Ribbon', labelBn: 'ব্যানার ফিতা', keywords: 'ribbon banner header title', defaultW: 280, defaultH: 95 },
  { id: 'graduation-cap', labelEn: 'Education Cap', labelBn: 'শিক্ষা ক্যাপ', keywords: 'graduation cap school study certificate', defaultW: 175, defaultH: 145 },
  { id: 'camera-badge', labelEn: 'Photo Stamp', labelBn: 'ক্যামেরা', keywords: 'camera photo studio icon', defaultW: 150, defaultH: 150 },
  { id: 'location-pin', labelEn: 'Map Pin', labelBn: 'লোকেশন পিন', keywords: 'location map pin address card', defaultW: 130, defaultH: 165 },
  { id: 'phone-icon', labelEn: 'Call Badge', labelBn: 'ফোন আইকন', keywords: 'phone call contact whatsapp icon', defaultW: 135, defaultH: 135 },
  { id: 'mail-badge', labelEn: 'Email Envelope', labelBn: 'ইমেইল আইকন', keywords: 'mail email envelope message contact', defaultW: 155, defaultH: 130 },
  { id: 'globe-web', labelEn: 'Website Globe', labelBn: 'ওয়েবসাইট গ্লোব', keywords: 'globe web internet url card', defaultW: 140, defaultH: 140 },
  { id: 'megaphone', labelEn: 'Notice Horn', labelBn: 'ঘোষণা মাইক', keywords: 'megaphone announce notice sale alert', defaultW: 170, defaultH: 155 },
  { id: 'shopping-bag', labelEn: 'Shop Bag', labelBn: 'শপিং ব্যাগ', keywords: 'shopping bag ecommerce store retail', defaultW: 150, defaultH: 165 },
  { id: 'coffee-cup', labelEn: 'Cafe Cup', labelBn: 'কফি কাপ', keywords: 'coffee cafe menu restaurant drink', defaultW: 150, defaultH: 160 },
  { id: 'calendar-icon', labelEn: 'Event Date', labelBn: 'তারিখ ক্যালেন্ডার', keywords: 'calendar date event schedule invitation', defaultW: 150, defaultH: 150 },
  { id: 'clock-icon', labelEn: 'Time Clock', labelBn: 'সময় ঘড়ি', keywords: 'clock time hour schedule opening', defaultW: 145, defaultH: 145 },
  { id: 'book-pen', labelEn: 'Book & Quill', labelBn: 'বই ও কলম', keywords: 'book pen study school admission', defaultW: 165, defaultH: 150 },
  { id: 'star-rating', labelEn: '5-Star Review', labelBn: '৫-স্টার রেটিং', keywords: 'star rating 5 stars review top', defaultW: 250, defaultH: 68 },
  { id: 'heart-sticker', labelEn: 'Love Heart', labelBn: 'লাভ স্টিকার', keywords: 'heart love glossy sticker', defaultW: 150, defaultH: 145 },
  { id: 'gift-box', labelEn: 'Gift Box', labelBn: 'গিফট বক্স', keywords: 'gift box party birthday present', defaultW: 160, defaultH: 160 },
  { id: 'leaf-branch', labelEn: 'Botanical Leaf', labelBn: 'পাতার নকশা', keywords: 'leaf botanical green border frame', defaultW: 180, defaultH: 165 },
  { id: 'confetti-burst', labelEn: 'Celebration', labelBn: 'উৎসব কনফেত্তি', keywords: 'confetti celebration party burst', defaultW: 190, defaultH: 190 },
];

export interface AnimatedStickerItem {
  id: string;
  graphicId: string;
  animation: Extract<CustomAnimationType, 'bounce' | 'pulse' | 'float' | 'spin' | 'pop' | 'rise' | 'slide'>;
  labelEn: string;
  labelBn: string;
}

export const CUSTOM_ANIMATED_ELEMENTS: AnimatedStickerItem[] = [
  { id: 'anim-sparkle', graphicId: 'sparkle-duo', animation: 'pulse', labelEn: 'Glowing Sparkles', labelBn: 'ঝলমলে তারা' },
  { id: 'anim-flower', graphicId: 'sunflower-sticker', animation: 'spin', labelEn: 'Spinning Sun', labelBn: 'ঘূর্ণায়মান ফুল' },
  { id: 'anim-verified', graphicId: 'verified-badge', animation: 'pop', labelEn: 'Pop Verified', labelBn: 'পপ ব্যাজ' },
  { id: 'anim-crown', graphicId: 'crown-gold', animation: 'float', labelEn: 'Floating Crown', labelBn: 'ভাসমান মুকুট' },
  { id: 'anim-gift', graphicId: 'gift-box', animation: 'bounce', labelEn: 'Bouncing Gift', labelBn: 'লাফানো গিফট' },
  { id: 'anim-offer', graphicId: 'offer-tag', animation: 'pulse', labelEn: 'Pulsing Offer', labelBn: 'পালস অফার' },
  { id: 'anim-sale50', graphicId: 'sale-50', animation: 'pop', labelEn: 'Pop 50% OFF', labelBn: '৫০% ছাড় পপ' },
  { id: 'anim-trophy', graphicId: 'trophy-cup', animation: 'float', labelEn: 'Floating Trophy', labelBn: 'ভাসমান ট্রফি' },
  { id: 'anim-megaphone', graphicId: 'megaphone', animation: 'bounce', labelEn: 'Notice Alert', labelBn: 'ঘোষণা অ্যালার্ট' },
  { id: 'anim-heart', graphicId: 'heart-sticker', animation: 'pulse', labelEn: 'Beating Heart', labelBn: 'হৃদয় স্টিকার' },
  { id: 'anim-moon', graphicId: 'crescent-lantern', animation: 'float', labelEn: 'Eid Moon Glow', labelBn: 'ভাসমান চাঁদ' },
  { id: 'anim-confetti', graphicId: 'confetti-burst', animation: 'rise', labelEn: 'Party Confetti', labelBn: 'উৎসব কনফেত্তি' },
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
  { id: 'frame-rounded', labelEn: 'Rounded Card', labelBn: 'রাউন্ডেড ফ্রেম', slots: 1, defaultW: 260, defaultH: 220 },
  { id: 'frame-polaroid', labelEn: 'Polaroid Print', labelBn: 'পোলারয়েড ফ্রেম', slots: 1, defaultW: 240, defaultH: 285 },
  { id: 'frame-oval', labelEn: 'Portrait Oval', labelBn: 'ওভাল পোর্ট্রেট', slots: 1, defaultW: 210, defaultH: 270 },
  { id: 'frame-hexagon', labelEn: 'Hexagon Cut', labelBn: 'ষড়ভুজ ফ্রেম', slots: 1, defaultW: 240, defaultH: 225 },
  { id: 'frame-star', labelEn: 'Star Cutout', labelBn: 'তারা ফ্রেম', slots: 1, defaultW: 250, defaultH: 250 },
  { id: 'frame-heart', labelEn: 'Heart Frame', labelBn: 'হার্ট ফ্রেম', slots: 1, defaultW: 250, defaultH: 230 },
  { id: 'frame-stamp', labelEn: 'Postage Stamp', labelBn: 'ডাকটিকিট ফ্রেম', slots: 1, defaultW: 240, defaultH: 280 },
  { id: 'frame-phone', labelEn: 'Phone Mockup', labelBn: 'মোবাইল ফ্রেম', slots: 1, defaultW: 210, defaultH: 390 },
  { id: 'grid-2-cols', labelEn: '2-Photo Split', labelBn: '২ ছবির গ্রিড', slots: 2, defaultW: 380, defaultH: 240 },
  { id: 'grid-2-rows', labelEn: '2-Row Collage', labelBn: 'উপর-নিচ ২ ছবি', slots: 2, defaultW: 260, defaultH: 340 },
  { id: 'grid-3-bento', labelEn: '3-Photo Bento', labelBn: '৩ ছবির বেন্তো', slots: 3, defaultW: 360, defaultH: 280 },
  { id: 'grid-3-cols', labelEn: '3-Column Strip', labelBn: '৩ কলাম স্ট্রিপ', slots: 3, defaultW: 420, defaultH: 220 },
  { id: 'grid-4-collage', labelEn: '4-Photo Grid', labelBn: '৪ ছবির কোলাজ', slots: 4, defaultW: 340, defaultH: 340 },
  { id: 'grid-6-mosaic', labelEn: '6-Photo Mosaic', labelBn: '৬ ছবির মোজাইক', slots: 6, defaultW: 400, defaultH: 280 },
];

export interface CustomTextPresetItem {
  id: string;
  previewTitle: string;
  previewSubtitle: string;
  darkBg?: boolean;
  text: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: 'normal' | 'bold';
  color: string;
  textEffect: CustomTextEffectType;
  effectColor: string;
  letterSpacing?: number;
}

export const CUSTOM_TEXT_PRESETS: CustomTextPresetItem[] = [
  {
    id: 'tp-amber-badge',
    previewTitle: 'বিশেষ অফার',
    previewSubtitle: 'Amber Pill Highlight',
    text: 'বিশেষ অফার!',
    fontFamily: 'Hind Siliguri',
    fontSize: 38,
    fontWeight: 'bold',
    color: '#FFFFFF',
    textEffect: 'background',
    effectColor: '#E58D00',
  },
  {
    id: 'tp-neon-glow',
    previewTitle: 'NEON GLOW',
    previewSubtitle: 'Dark Glow Title',
    darkBg: true,
    text: 'GRAND SALE',
    fontFamily: 'Oswald',
    fontSize: 48,
    fontWeight: 'bold',
    color: '#FFFFFF',
    textEffect: 'neon',
    effectColor: '#F59E0B',
    letterSpacing: 2,
  },
  {
    id: 'tp-splice-bold',
    previewTitle: 'SPLICE',
    previewSubtitle: 'Dual Offset Outline',
    text: 'STUDIO PRO',
    fontFamily: 'Montserrat',
    fontSize: 44,
    fontWeight: 'bold',
    color: '#111827',
    textEffect: 'splice',
    effectColor: '#E58D00',
    letterSpacing: 1,
  },
  {
    id: 'tp-bn-discount',
    previewTitle: '৫০% ছাড়',
    previewSubtitle: 'Shadow Impact',
    text: '৫০% মেগা ছাড়',
    fontFamily: 'Noto Sans Bengali',
    fontSize: 42,
    fontWeight: 'bold',
    color: '#DC2626',
    textEffect: 'shadow',
    effectColor: '#111827',
  },
  {
    id: 'tp-cert-serif',
    previewTitle: 'Certificate',
    previewSubtitle: 'Classic Serif Lift',
    text: 'CERTIFICATE',
    fontFamily: 'Playfair Display',
    fontSize: 44,
    fontWeight: 'bold',
    color: '#111827',
    textEffect: 'lift',
    effectColor: '#D97706',
    letterSpacing: 3,
  },
  {
    id: 'tp-bn-notice',
    previewTitle: 'জরুরি নোটিশ',
    previewSubtitle: 'Dark Header Tag',
    darkBg: true,
    text: 'জরুরি বিজ্ঞপ্তি',
    fontFamily: 'Hind Siliguri',
    fontSize: 34,
    fontWeight: 'bold',
    color: '#FDE047',
    textEffect: 'background',
    effectColor: '#111827',
  },
  {
    id: 'tp-retro-echo',
    previewTitle: 'ECHO',
    previewSubtitle: 'Layered Echo Type',
    text: 'FESTIVAL',
    fontFamily: 'Impact',
    fontSize: 46,
    fontWeight: 'bold',
    color: '#111827',
    textEffect: 'echo',
    effectColor: '#E58D00',
    letterSpacing: 2,
  },
  {
    id: 'tp-hollow-outline',
    previewTitle: 'OUTLINE',
    previewSubtitle: 'Hollow Poster',
    text: 'LIMITED',
    fontFamily: 'Oswald',
    fontSize: 50,
    fontWeight: 'bold',
    color: '#D97706',
    textEffect: 'hollow',
    effectColor: '#D97706',
    letterSpacing: 2,
  },
];

export const CUSTOM_STARTER_TEMPLATES: CustomTemplateDefinition[] = [
  {
    id: 'tpl-sale-poster',
    nameEn: 'Mega Offer Poster',
    nameBn: 'মেগা অফার পোস্টার',
    category: 'poster',
    presetId: 'a4-portrait',
    background: '#FAF7F2',
    accentHex: '#E58D00',
    secondaryHex: '#111827',
    elements: [
      {
        type: 'shape',
        shapeId: 'square',
        x: 0,
        y: 0,
        width: 794,
        height: 250,
        rotation: 0,
        opacity: 1,
        fill: '#111827',
      },
      {
        type: 'shape',
        shapeId: 'ribbon',
        x: 217,
        y: 36,
        width: 360,
        height: 64,
        rotation: 0,
        opacity: 1,
        fill: '#E58D00',
      },
      {
        type: 'text',
        text: 'GRAND SEASONAL OFFER',
        x: 160,
        y: 50,
        width: 474,
        height: 40,
        rotation: 0,
        opacity: 1,
        fontFamily: 'Montserrat',
        fontSize: 20,
        fontWeight: 'bold',
        color: '#FFFFFF',
        textAlign: 'center',
        letterSpacing: 2,
      },
      {
        type: 'text',
        text: 'বিশেষ মেগা ছাড়!',
        x: 70,
        y: 120,
        width: 654,
        height: 90,
        rotation: 0,
        opacity: 1,
        fontFamily: 'Hind Siliguri',
        fontSize: 58,
        fontWeight: 'bold',
        color: '#FDE047',
        textAlign: 'center',
        textEffect: 'shadow',
        effectColor: '#000000',
      },
      {
        type: 'frame',
        frameId: 'frame-rounded',
        x: 86,
        y: 295,
        width: 622,
        height: 410,
        rotation: 0,
        opacity: 1,
        frameImages: [null],
      },
      {
        type: 'graphic',
        graphicId: 'sale-50',
        x: 565,
        y: 235,
        width: 170,
        height: 170,
        rotation: -8,
        opacity: 1,
      },
      {
        type: 'text',
        text: 'সীমিত সময়ের জন্য সব প্রোডাক্টে আকর্ষণীয় মূল্যছাড়।\nআজই ভিজিট করুন অথবা অনলাইনে অর্ডার করুন।',
        x: 70,
        y: 745,
        width: 654,
        height: 90,
        rotation: 0,
        opacity: 1,
        fontFamily: 'Noto Sans Bengali',
        fontSize: 24,
        fontWeight: 'bold',
        color: '#111827',
        textAlign: 'center',
        lineHeight: 1.4,
      },
      {
        type: 'shape',
        shapeId: 'pill',
        x: 177,
        y: 880,
        width: 440,
        height: 82,
        rotation: 0,
        opacity: 1,
        fill: '#E58D00',
      },
      {
        type: 'text',
        text: 'কল করুন: ০১৭০০-০০০০০০',
        x: 197,
        y: 900,
        width: 400,
        height: 44,
        rotation: 0,
        opacity: 1,
        fontFamily: 'Hind Siliguri',
        fontSize: 28,
        fontWeight: 'bold',
        color: '#FFFFFF',
        textAlign: 'center',
      },
      {
        type: 'graphic',
        graphicId: 'verified-badge',
        x: 92,
        y: 995,
        width: 62,
        height: 62,
        rotation: 0,
        opacity: 1,
      },
      {
        type: 'text',
        text: 'NextStudio Store · Dhaka, Bangladesh',
        x: 165,
        y: 1008,
        width: 530,
        height: 40,
        rotation: 0,
        opacity: 0.85,
        fontFamily: 'Plus Jakarta Sans',
        fontSize: 20,
        fontWeight: 'bold',
        color: '#374151',
        textAlign: 'left',
      },
    ],
  },
  {
    id: 'tpl-business-card',
    nameEn: 'Gold & Black Business Card',
    nameBn: 'ভিজিটিং কার্ড (প্রিমিয়াম)',
    category: 'card',
    presetId: 'business-card',
    background: '#111827',
    accentHex: '#F59E0B',
    secondaryHex: '#FFFFFF',
    elements: [
      {
        type: 'shape',
        shapeId: 'square',
        x: 0,
        y: 0,
        width: 18,
        height: 385,
        rotation: 0,
        opacity: 1,
        fill: '#E58D00',
      },
      {
        type: 'shape',
        shapeId: 'circle',
        x: 495,
        y: -75,
        width: 240,
        height: 240,
        rotation: 0,
        opacity: 0.14,
        fill: '#F59E0B',
      },
      {
        type: 'text',
        text: 'RAFIQUL ISLAM',
        x: 52,
        y: 48,
        width: 390,
        height: 48,
        rotation: 0,
        opacity: 1,
        fontFamily: 'Montserrat',
        fontSize: 30,
        fontWeight: 'bold',
        color: '#FFFFFF',
        textAlign: 'left',
        letterSpacing: 1.5,
      },
      {
        type: 'text',
        text: 'Creative Director · Studio Lead',
        x: 52,
        y: 98,
        width: 380,
        height: 30,
        rotation: 0,
        opacity: 1,
        fontFamily: 'Plus Jakarta Sans',
        fontSize: 16,
        fontWeight: 'bold',
        color: '#F59E0B',
        textAlign: 'left',
      },
      {
        type: 'shape',
        shapeId: 'line',
        x: 52,
        y: 142,
        width: 220,
        height: 12,
        rotation: 0,
        opacity: 1,
        fill: '#E58D00',
        strokeWidth: 4,
      },
      {
        type: 'graphic',
        graphicId: 'phone-icon',
        x: 52,
        y: 185,
        width: 30,
        height: 30,
        rotation: 0,
        opacity: 1,
      },
      {
        type: 'text',
        text: '+880 1700-000000',
        x: 94,
        y: 187,
        width: 280,
        height: 28,
        rotation: 0,
        opacity: 1,
        fontFamily: 'Plus Jakarta Sans',
        fontSize: 16,
        fontWeight: 'normal',
        color: '#E5E7EB',
        textAlign: 'left',
      },
      {
        type: 'graphic',
        graphicId: 'mail-badge',
        x: 52,
        y: 235,
        width: 30,
        height: 26,
        rotation: 0,
        opacity: 1,
      },
      {
        type: 'text',
        text: 'hello@nextstudio.example',
        x: 94,
        y: 234,
        width: 300,
        height: 28,
        rotation: 0,
        opacity: 1,
        fontFamily: 'Plus Jakarta Sans',
        fontSize: 16,
        fontWeight: 'normal',
        color: '#E5E7EB',
        textAlign: 'left',
      },
      {
        type: 'graphic',
        graphicId: 'location-pin',
        x: 54,
        y: 282,
        width: 26,
        height: 32,
        rotation: 0,
        opacity: 1,
      },
      {
        type: 'text',
        text: 'House 24, Road 12, Dhanmondi, Dhaka',
        x: 94,
        y: 286,
        width: 360,
        height: 28,
        rotation: 0,
        opacity: 1,
        fontFamily: 'Plus Jakarta Sans',
        fontSize: 15,
        fontWeight: 'normal',
        color: '#CBD5E1',
        textAlign: 'left',
      },
      {
        type: 'graphic',
        graphicId: 'crown-gold',
        x: 515,
        y: 135,
        width: 96,
        height: 78,
        rotation: 0,
        opacity: 1,
      },
    ],
  },
  {
    id: 'tpl-certificate',
    nameEn: 'Certificate of Achievement',
    nameBn: 'সম্মাননা সার্টিফিকেট',
    category: 'certificate',
    presetId: 'certificate-a4',
    background: 'linear-gradient(135deg, #FEF3C7 0%, #FFFBEB 100%)',
    accentHex: '#B45309',
    secondaryHex: '#111827',
    elements: [
      {
        type: 'shape',
        shapeId: 'square',
        x: 34,
        y: 34,
        width: 1055,
        height: 726,
        rotation: 0,
        opacity: 1,
        fill: '#FFFFFF',
        strokeColor: '#D97706',
        strokeWidth: 8,
      },
      {
        type: 'shape',
        shapeId: 'square',
        x: 52,
        y: 52,
        width: 1019,
        height: 690,
        rotation: 0,
        opacity: 1,
        fill: 'transparent',
        strokeColor: '#111827',
        strokeWidth: 2,
      },
      {
        type: 'graphic',
        graphicId: 'golden-laurel',
        x: 486,
        y: 80,
        width: 150,
        height: 120,
        rotation: 0,
        opacity: 1,
      },
      {
        type: 'text',
        text: 'CERTIFICATE',
        x: 160,
        y: 210,
        width: 803,
        height: 66,
        rotation: 0,
        opacity: 1,
        fontFamily: 'Playfair Display',
        fontSize: 54,
        fontWeight: 'bold',
        color: '#111827',
        textAlign: 'center',
        letterSpacing: 6,
      },
      {
        type: 'text',
        text: 'OF ACHIEVEMENT',
        x: 260,
        y: 280,
        width: 603,
        height: 36,
        rotation: 0,
        opacity: 1,
        fontFamily: 'Montserrat',
        fontSize: 20,
        fontWeight: 'bold',
        color: '#B45309',
        textAlign: 'center',
        letterSpacing: 4,
      },
      {
        type: 'text',
        text: 'This certificate is proudly presented to',
        x: 210,
        y: 342,
        width: 703,
        height: 34,
        rotation: 0,
        opacity: 1,
        fontFamily: 'Georgia',
        fontSize: 20,
        fontWeight: 'normal',
        fontStyle: 'italic',
        color: '#4B5563',
        textAlign: 'center',
      },
      {
        type: 'text',
        text: 'Recipient Full Name',
        x: 160,
        y: 392,
        width: 803,
        height: 70,
        rotation: 0,
        opacity: 1,
        fontFamily: 'Dancing Script',
        fontSize: 54,
        fontWeight: 'bold',
        color: '#111827',
        textAlign: 'center',
      },
      {
        type: 'shape',
        shapeId: 'line',
        x: 310,
        y: 468,
        width: 503,
        height: 12,
        rotation: 0,
        opacity: 1,
        fill: '#D97706',
        strokeWidth: 4,
      },
      {
        type: 'text',
        text: 'In recognition of outstanding dedication, excellence, and successful completion of the program.',
        x: 190,
        y: 495,
        width: 743,
        height: 64,
        rotation: 0,
        opacity: 1,
        fontFamily: 'Plus Jakarta Sans',
        fontSize: 20,
        fontWeight: 'normal',
        color: '#374151',
        textAlign: 'center',
        lineHeight: 1.45,
      },
      {
        type: 'graphic',
        graphicId: 'gold-medal',
        x: 498,
        y: 570,
        width: 126,
        height: 150,
        rotation: 0,
        opacity: 1,
      },
      {
        type: 'shape',
        shapeId: 'line',
        x: 150,
        y: 650,
        width: 240,
        height: 10,
        rotation: 0,
        opacity: 1,
        fill: '#111827',
        strokeWidth: 3,
      },
      {
        type: 'text',
        text: 'Program Director',
        x: 150,
        y: 668,
        width: 240,
        height: 30,
        rotation: 0,
        opacity: 1,
        fontFamily: 'Plus Jakarta Sans',
        fontSize: 16,
        fontWeight: 'bold',
        color: '#374151',
        textAlign: 'center',
      },
      {
        type: 'shape',
        shapeId: 'line',
        x: 730,
        y: 650,
        width: 240,
        height: 10,
        rotation: 0,
        opacity: 1,
        fill: '#111827',
        strokeWidth: 3,
      },
      {
        type: 'text',
        text: 'Date & Seal',
        x: 730,
        y: 668,
        width: 240,
        height: 30,
        rotation: 0,
        opacity: 1,
        fontFamily: 'Plus Jakarta Sans',
        fontSize: 16,
        fontWeight: 'bold',
        color: '#374151',
        textAlign: 'center',
      },
    ],
  },
  {
    id: 'tpl-eid-greeting',
    nameEn: 'Eid / Festive Greeting',
    nameBn: 'ঈদ / উৎসব শুভেচ্ছা কার্ড',
    category: 'social',
    presetId: 'square-1080',
    background: 'linear-gradient(135deg, #0F172A 0%, #1E3A8A 100%)',
    accentHex: '#F59E0B',
    secondaryHex: '#FEF3C7',
    elements: [
      {
        type: 'shape',
        shapeId: 'square',
        x: 42,
        y: 42,
        width: 816,
        height: 816,
        rotation: 0,
        opacity: 1,
        fill: 'transparent',
        strokeColor: '#F59E0B',
        strokeWidth: 4,
      },
      {
        type: 'graphic',
        graphicId: 'crescent-lantern',
        x: 345,
        y: 96,
        width: 210,
        height: 210,
        rotation: 0,
        opacity: 1,
      },
      {
        type: 'graphic',
        graphicId: 'sparkle-duo',
        x: 130,
        y: 120,
        width: 110,
        height: 110,
        rotation: 0,
        opacity: 1,
      },
      {
        type: 'graphic',
        graphicId: 'sparkle-duo',
        x: 655,
        y: 140,
        width: 100,
        height: 100,
        rotation: 18,
        opacity: 1,
      },
      {
        type: 'text',
        text: 'ঈদ মোবারক',
        x: 110,
        y: 340,
        width: 680,
        height: 95,
        rotation: 0,
        opacity: 1,
        fontFamily: 'Noto Serif Bengali',
        fontSize: 66,
        fontWeight: 'bold',
        color: '#FDE047',
        textAlign: 'center',
        textEffect: 'shadow',
        effectColor: '#000000',
      },
      {
        type: 'text',
        text: 'EID MUBARAK',
        x: 170,
        y: 446,
        width: 560,
        height: 46,
        rotation: 0,
        opacity: 1,
        fontFamily: 'Playfair Display',
        fontSize: 32,
        fontWeight: 'bold',
        color: '#FFFFFF',
        textAlign: 'center',
        letterSpacing: 6,
      },
      {
        type: 'shape',
        shapeId: 'line',
        x: 280,
        y: 515,
        width: 340,
        height: 12,
        rotation: 0,
        opacity: 1,
        fill: '#F59E0B',
        strokeWidth: 4,
      },
      {
        type: 'text',
        text: 'আপনার ও আপনার পরিবারের সকলের জন্য রইলো আনন্দ, শান্তি ও সমৃদ্ধির শুভেচ্ছা।',
        x: 115,
        y: 565,
        width: 670,
        height: 110,
        rotation: 0,
        opacity: 1,
        fontFamily: 'Hind Siliguri',
        fontSize: 28,
        fontWeight: 'normal',
        color: '#E2E8F0',
        textAlign: 'center',
        lineHeight: 1.5,
      },
      {
        type: 'shape',
        shapeId: 'pill',
        x: 270,
        y: 720,
        width: 360,
        height: 62,
        rotation: 0,
        opacity: 1,
        fill: '#F59E0B',
      },
      {
        type: 'text',
        text: 'শুভেচ্ছান্তে · NextStudio',
        x: 285,
        y: 733,
        width: 330,
        height: 36,
        rotation: 0,
        opacity: 1,
        fontFamily: 'Hind Siliguri',
        fontSize: 22,
        fontWeight: 'bold',
        color: '#111827',
        textAlign: 'center',
      },
    ],
  },
  {
    id: 'tpl-youtube-thumb',
    nameEn: 'YouTube Viral Thumbnail',
    nameBn: 'ইউটিউব থাম্বনেইল (16:9)',
    category: 'social',
    presetId: 'thumbnail-16x9',
    background: 'linear-gradient(135deg, #111827 0%, #374151 100%)',
    accentHex: '#F59E0B',
    secondaryHex: '#EF4444',
    elements: [
      {
        type: 'shape',
        shapeId: 'parallelogram',
        x: 44,
        y: 58,
        width: 560,
        height: 94,
        rotation: 0,
        opacity: 1,
        fill: '#E58D00',
      },
      {
        type: 'text',
        text: 'NEW UPDATE 2026',
        x: 72,
        y: 80,
        width: 500,
        height: 52,
        rotation: 0,
        opacity: 1,
        fontFamily: 'Oswald',
        fontSize: 38,
        fontWeight: 'bold',
        color: '#111827',
        textAlign: 'center',
        letterSpacing: 2,
      },
      {
        type: 'text',
        text: 'ঘরে বসেই তৈরি করুন\nপ্রফেশনাল ডিজাইন!',
        x: 56,
        y: 195,
        width: 540,
        height: 190,
        rotation: 0,
        opacity: 1,
        fontFamily: 'Hind Siliguri',
        fontSize: 52,
        fontWeight: 'bold',
        color: '#FFFFFF',
        textAlign: 'left',
        lineHeight: 1.25,
        textEffect: 'shadow',
        effectColor: '#000000',
      },
      {
        type: 'shape',
        shapeId: 'pill',
        x: 56,
        y: 430,
        width: 340,
        height: 76,
        rotation: 0,
        opacity: 1,
        fill: '#DC2626',
      },
      {
        type: 'text',
        text: 'STEP-BY-STEP GUIDE',
        x: 72,
        y: 449,
        width: 308,
        height: 40,
        rotation: 0,
        opacity: 1,
        fontFamily: 'Montserrat',
        fontSize: 22,
        fontWeight: 'bold',
        color: '#FFFFFF',
        textAlign: 'center',
      },
      {
        type: 'frame',
        frameId: 'frame-rounded',
        x: 635,
        y: 65,
        width: 430,
        height: 500,
        rotation: 0,
        opacity: 1,
        frameImages: [null],
      },
      {
        type: 'shape',
        shapeId: 'arrow-right',
        x: 425,
        y: 425,
        width: 155,
        height: 85,
        rotation: -12,
        opacity: 1,
        fill: '#F59E0B',
      },
    ],
  },
  {
    id: 'tpl-official-notice',
    nameEn: 'Official Notice / Circular',
    nameBn: 'অফিশিয়াল নোটিশ / বিজ্ঞপ্তি',
    category: 'notice',
    presetId: 'a4-portrait',
    background: '#FFFFFF',
    accentHex: '#111827',
    secondaryHex: '#D97706',
    elements: [
      {
        type: 'shape',
        shapeId: 'square',
        x: 0,
        y: 0,
        width: 794,
        height: 22,
        rotation: 0,
        opacity: 1,
        fill: '#E58D00',
      },
      {
        type: 'graphic',
        graphicId: 'graduation-cap',
        x: 332,
        y: 48,
        width: 130,
        height: 108,
        rotation: 0,
        opacity: 1,
      },
      {
        type: 'text',
        text: 'প্রতিষ্ঠান বা প্রতিষ্ঠাতার নাম',
        x: 80,
        y: 165,
        width: 634,
        height: 54,
        rotation: 0,
        opacity: 1,
        fontFamily: 'Hind Siliguri',
        fontSize: 36,
        fontWeight: 'bold',
        color: '#111827',
        textAlign: 'center',
      },
      {
        type: 'text',
        text: 'ঠিকানা: বাড়ি নং-১২, ঢাকা · ফোন: ০১৭০০-০০০০০০',
        x: 80,
        y: 220,
        width: 634,
        height: 32,
        rotation: 0,
        opacity: 1,
        fontFamily: 'Noto Sans Bengali',
        fontSize: 17,
        fontWeight: 'normal',
        color: '#4B5563',
        textAlign: 'center',
      },
      {
        type: 'shape',
        shapeId: 'line',
        x: 64,
        y: 266,
        width: 666,
        height: 14,
        rotation: 0,
        opacity: 1,
        fill: '#111827',
        strokeWidth: 3,
      },
      {
        type: 'shape',
        shapeId: 'pill',
        x: 267,
        y: 300,
        width: 260,
        height: 54,
        rotation: 0,
        opacity: 1,
        fill: '#111827',
      },
      {
        type: 'text',
        text: 'জরুরি বিজ্ঞপ্তি',
        x: 277,
        y: 310,
        width: 240,
        height: 36,
        rotation: 0,
        opacity: 1,
        fontFamily: 'Hind Siliguri',
        fontSize: 24,
        fontWeight: 'bold',
        color: '#FDE047',
        textAlign: 'center',
      },
      {
        type: 'text',
        text: 'সংশ্লিষ্ট সকলের অবগতির জন্য জানানো যাচ্ছে যে, আগামী সপ্তাহ থেকে আমাদের নতুন সময়সূচী কার্যকর হবে।\n\n১. অফিস সময়: সকাল ৯:০০ টা থেকে বিকাল ৫:০০ টা।\n২. প্রয়োজনীয় কাগজপত্র সাথে নিয়ে উপস্থিত থাকতে হবে।\n৩. যেকোনো তথ্যের জন্য অফিসে যোগাযোগ করুন।',
        x: 72,
        y: 392,
        width: 650,
        height: 360,
        rotation: 0,
        opacity: 1,
        fontFamily: 'Noto Sans Bengali',
        fontSize: 22,
        fontWeight: 'normal',
        color: '#1F2937',
        textAlign: 'left',
        lineHeight: 1.65,
      },
      {
        type: 'shape',
        shapeId: 'line',
        x: 500,
        y: 930,
        width: 220,
        height: 10,
        rotation: 0,
        opacity: 1,
        fill: '#111827',
        strokeWidth: 3,
      },
      {
        type: 'text',
        text: 'স্বাক্ষর ও সিল\nকর্তৃপক্ষ',
        x: 500,
        y: 948,
        width: 220,
        height: 60,
        rotation: 0,
        opacity: 1,
        fontFamily: 'Noto Sans Bengali',
        fontSize: 18,
        fontWeight: 'bold',
        color: '#111827',
        textAlign: 'center',
      },
    ],
  },
  {
    id: 'tpl-product-showcase',
    nameEn: 'Product Showcase Card',
    nameBn: 'প্রোডাক্ট শোকেস কার্ড',
    category: 'social',
    presetId: 'square-1080',
    background: '#FAF7F2',
    accentHex: '#E58D00',
    secondaryHex: '#111827',
    elements: [
      {
        type: 'shape',
        shapeId: 'rounded-rect',
        x: 60,
        y: 60,
        width: 780,
        height: 780,
        rotation: 0,
        opacity: 1,
        fill: '#FFFFFF',
        strokeColor: '#EAE4D8',
        strokeWidth: 3,
        borderRadius: 24,
      },
      {
        type: 'frame',
        frameId: 'frame-arch',
        x: 240,
        y: 105,
        width: 420,
        height: 410,
        rotation: 0,
        opacity: 1,
        frameImages: [null],
      },
      {
        type: 'graphic',
        graphicId: 'offer-tag',
        x: 615,
        y: 95,
        width: 145,
        height: 145,
        rotation: 8,
        opacity: 1,
      },
      {
        type: 'graphic',
        graphicId: 'star-rating',
        x: 325,
        y: 535,
        width: 250,
        height: 55,
        rotation: 0,
        opacity: 1,
      },
      {
        type: 'text',
        text: 'Premium Signature Collection',
        x: 120,
        y: 602,
        width: 660,
        height: 56,
        rotation: 0,
        opacity: 1,
        fontFamily: 'Playfair Display',
        fontSize: 38,
        fontWeight: 'bold',
        color: '#111827',
        textAlign: 'center',
      },
      {
        type: 'text',
        text: '৳ ১,৪৫০/- মাত্র  ·  ফ্রি হোম ডেলিভারি',
        x: 140,
        y: 672,
        width: 620,
        height: 44,
        rotation: 0,
        opacity: 1,
        fontFamily: 'Hind Siliguri',
        fontSize: 28,
        fontWeight: 'bold',
        color: '#D97706',
        textAlign: 'center',
      },
      {
        type: 'shape',
        shapeId: 'pill',
        x: 270,
        y: 742,
        width: 360,
        height: 64,
        rotation: 0,
        opacity: 1,
        fill: '#111827',
      },
      {
        type: 'text',
        text: 'ORDER NOW · ইনবক্স করুন',
        x: 285,
        y: 756,
        width: 330,
        height: 36,
        rotation: 0,
        opacity: 1,
        fontFamily: 'Plus Jakarta Sans',
        fontSize: 20,
        fontWeight: 'bold',
        color: '#FDE047',
        textAlign: 'center',
      },
    ],
  },
  {
    id: 'tpl-event-invite',
    nameEn: 'Event & Birthday Invitation',
    nameBn: 'অনুষ্ঠান / জন্মদিনের দাওয়াত',
    category: 'card',
    presetId: 'a5-flyer',
    background: 'linear-gradient(135deg, #FFF1F2 0%, #FEF3C7 100%)',
    accentHex: '#D97706',
    secondaryHex: '#E11D48',
    elements: [
      {
        type: 'shape',
        shapeId: 'rounded-rect',
        x: 36,
        y: 36,
        width: 487,
        height: 722,
        rotation: 0,
        opacity: 1,
        fill: '#FFFFFF',
        strokeColor: '#F59E0B',
        strokeWidth: 4,
        borderRadius: 20,
      },
      {
        type: 'graphic',
        graphicId: 'confetti-burst',
        x: 56,
        y: 52,
        width: 110,
        height: 110,
        rotation: -12,
        opacity: 1,
      },
      {
        type: 'graphic',
        graphicId: 'gift-box',
        x: 392,
        y: 54,
        width: 105,
        height: 105,
        rotation: 8,
        opacity: 1,
      },
      {
        type: 'text',
        text: 'YOU ARE INVITED!',
        x: 110,
        y: 92,
        width: 340,
        height: 36,
        rotation: 0,
        opacity: 1,
        fontFamily: 'Montserrat',
        fontSize: 20,
        fontWeight: 'bold',
        color: '#D97706',
        textAlign: 'center',
        letterSpacing: 3,
      },
      {
        type: 'text',
        text: 'শুভ জন্মদিন ও মিলনমেলা',
        x: 66,
        y: 140,
        width: 427,
        height: 56,
        rotation: 0,
        opacity: 1,
        fontFamily: 'Hind Siliguri',
        fontSize: 34,
        fontWeight: 'bold',
        color: '#111827',
        textAlign: 'center',
      },
      {
        type: 'frame',
        frameId: 'frame-circle',
        x: 164,
        y: 222,
        width: 230,
        height: 230,
        rotation: 0,
        opacity: 1,
        frameImages: [null],
      },
      {
        type: 'text',
        text: 'তারিখ: ২৫ ডিসেম্বর, ২০২৬\nসময়: সন্ধ্যা ৬:৩০ মিনিট\nস্থান: উৎসব কনভেনশন হল, ঢাকা',
        x: 76,
        y: 486,
        width: 407,
        height: 120,
        rotation: 0,
        opacity: 1,
        fontFamily: 'Noto Sans Bengali',
        fontSize: 22,
        fontWeight: 'bold',
        color: '#374151',
        textAlign: 'center',
        lineHeight: 1.55,
      },
      {
        type: 'shape',
        shapeId: 'pill',
        x: 120,
        y: 645,
        width: 320,
        height: 58,
        rotation: 0,
        opacity: 1,
        fill: '#E58D00',
      },
      {
        type: 'text',
        text: 'আপনার উপস্থিতি একান্ত কাম্য',
        x: 130,
        y: 657,
        width: 300,
        height: 34,
        rotation: 0,
        opacity: 1,
        fontFamily: 'Hind Siliguri',
        fontSize: 20,
        fontWeight: 'bold',
        color: '#FFFFFF',
        textAlign: 'center',
      },
    ],
  },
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
  const effColor = el.effectColor || '#E58D00';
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
    case 'glitch':
      return {
        color: baseColor,
        textShadow: `-2.5px 0px 0px #06B6D4, 2.5px 0px 0px ${effColor === '#E58D00' ? '#EC4899' : effColor}`,
      };
    case 'double-outline':
      return {
        color: baseColor,
        WebkitTextStroke: `2.5px ${effColor}`,
        paintOrder: 'stroke fill',
        textShadow: `0 4px 0px ${effColor}88`,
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
