import {
  CustomCanvasElement,
  CustomImageAdjustments,
  CustomImageFilterId,
  CustomStyleMatchId,
} from '../types';

export const DEFAULT_IMAGE_ADJUSTMENTS: CustomImageAdjustments = {
  selectTarget: 'all',
  temperature: 0,
  tint: 0,
  brightness: 0,
  contrast: 0,
  highlights: 0,
  shadows: 0,
  whites: 0,
  blacks: 0,
  vibrance: 0,
  saturation: 0,
  invert: false,
  sharpness: 0,
  clarity: 0,
  vignette: 0,
  colorEdits: {},
};

export interface FilterDef {
  id: CustomImageFilterId;
  labelEn: string;
  labelBn: string;
  previewCss: string;
}

export const CUSTOM_IMAGE_FILTERS: FilterDef[] = [
  { id: 'none', labelEn: 'None', labelBn: 'মূল ছবি', previewCss: 'none' },
  { id: 'natural', labelEn: 'Natural', labelBn: 'ন্যাচারাল', previewCss: 'contrast(1.06) saturate(1.12)' },
  { id: 'warm', labelEn: 'Warm', labelBn: 'উষ্ণ', previewCss: 'sepia(0.22) saturate(1.2) brightness(1.03)' },
  { id: 'vivid', labelEn: 'Vivid', labelBn: 'প্রাণবন্ত', previewCss: 'contrast(1.14) saturate(1.38)' },
  { id: 'mono', labelEn: 'Mono', labelBn: 'সাদা-কালো', previewCss: 'grayscale(1) contrast(1.08)' },
  { id: 'color-pop', labelEn: 'Color Pop', labelBn: 'কালার পপ', previewCss: 'saturate(1.7) contrast(1.22) hue-rotate(-14deg)' },
  { id: 'duotone', labelEn: 'Duotone', labelBn: 'ডুওটোন', previewCss: 'grayscale(1) sepia(0.65) hue-rotate(335deg) saturate(1.6)' },
  { id: 'vintage', labelEn: 'Vintage', labelBn: 'ভিন্টেজ', previewCss: 'sepia(0.38) contrast(0.95) brightness(1.04)' },
  { id: 'cinema', labelEn: 'Cinema', labelBn: 'সিনেমা', previewCss: 'contrast(1.18) saturate(0.86) brightness(0.96)' },
  { id: 'soft-glow', labelEn: 'Soft Glow', labelBn: 'সফট গ্লো', previewCss: 'brightness(1.08) contrast(0.92) saturate(1.08)' },
  { id: 'cool', labelEn: 'Cool', labelBn: 'কুল টোন', previewCss: 'hue-rotate(185deg) saturate(0.8) brightness(1.02)' },
  { id: 'dramatic', labelEn: 'Dramatic', labelBn: 'ড্রামাটিক', previewCss: 'contrast(1.32) brightness(0.93) saturate(0.9)' },
];

export interface StyleMatchDef {
  id: CustomStyleMatchId;
  labelEn: string;
  labelBn: string;
  previewCss: string;
}

export const CUSTOM_STYLE_MATCHES: StyleMatchDef[] = [
  { id: 'none', labelEn: 'None', labelBn: 'সাধারণ', previewCss: 'none' },
  { id: 'scrapbook', labelEn: 'Scrapbook', labelBn: 'স্ক্র্যাপবুক', previewCss: 'contrast(1.08) saturate(1.15) sepia(0.12)' },
  { id: 'etching', labelEn: 'Etching', labelBn: 'স্কেচ আর্ট', previewCss: 'grayscale(1) contrast(1.6) brightness(1.12)' },
  { id: 'comic', labelEn: 'Comic', labelBn: 'কমিক', previewCss: 'contrast(1.35) saturate(1.55)' },
  { id: 'watercolor', labelEn: 'Watercolor', labelBn: 'জলরঙ', previewCss: 'saturate(1.28) brightness(1.06) contrast(0.95)' },
  { id: 'pop-art', labelEn: 'Pop Art', labelBn: 'পপ আর্ট', previewCss: 'contrast(1.45) saturate(1.8) hue-rotate(-25deg)' },
];

export function hasActiveImageAdjustments(adj?: CustomImageAdjustments): boolean {
  if (!adj) return false;
  if (adj.invert) return true;
  if (adj.colorEdits && Object.keys(adj.colorEdits).length > 0) return true;
  const numericKeys: (keyof CustomImageAdjustments)[] = [
    'temperature',
    'tint',
    'brightness',
    'contrast',
    'highlights',
    'shadows',
    'whites',
    'blacks',
    'vibrance',
    'saturation',
    'sharpness',
    'clarity',
    'vignette',
  ];
  return numericKeys.some((k) => Number(adj[k] || 0) !== 0);
}

export function hasAnyImageEdits(el: CustomCanvasElement): boolean {
  if (hasActiveImageAdjustments(el.imageAdjustments)) return true;
  if (el.imageFilter && el.imageFilter !== 'none') return true;
  if (el.styleMatch && el.styleMatch !== 'none') return true;
  if (el.originalSrc && el.baseSrc && el.originalSrc !== el.baseSrc) return true;
  return false;
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 0,
      parseInt(clean[1] + clean[1], 16) || 0,
      parseInt(clean[2] + clean[2], 16) || 0,
    ];
  }
  const num = parseInt(clean.slice(0, 6), 16);
  if (Number.isNaN(num)) return [0, 0, 0];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      default:
        h = (r - g) / d + 4;
        break;
    }
    h /= 6;
  }
  return [h * 360, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  h = ((h % 360) + 360) % 360;
  h /= 360;
  if (s === 0) {
    const v = clampByte(l * 255);
    return [v, v, v];
  }
  const hue2rgb = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    clampByte(hue2rgb(p, q, h + 1 / 3) * 255),
    clampByte(hue2rgb(p, q, h) * 255),
    clampByte(hue2rgb(p, q, h - 1 / 3) * 255),
  ];
}

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = src;
  });
}

// Fast in-memory decoded Image cache so slider scrubs feel instant (~10ms)
interface DecodedCacheEntry {
  key: string;
  img: HTMLImageElement;
}
const decodedImgCache = new Map<string, DecodedCacheEntry>();

async function getDecodedImage(src: string): Promise<HTMLImageElement> {
  const existing = decodedImgCache.get(src);
  if (existing) return existing.img;
  const img = await loadImg(src);
  if (decodedImgCache.size > 12) {
    const firstKey = decodedImgCache.keys().next().value;
    if (firstKey) decodedImgCache.delete(firstKey);
  }
  decodedImgCache.set(src, { key: src, img });
  return img;
}

export interface RenderEditedOptions {
  adjustments?: CustomImageAdjustments;
  filterId?: CustomImageFilterId;
  filterIntensity?: number; // 0..100
  styleMatch?: CustomStyleMatchId;
  cutoutSrc?: string;
  maxDim?: number;
}

/**
 * Full-fidelity non-destructive pixel pipeline supporting:
 * - White balance (Temperature, Tint)
 * - Light (Brightness, Contrast, Highlights, Shadows, Whites, Blacks)
 * - Color (Invert, Vibrance, Saturation, Selective Color Edit per extracted hex)
 * - Filters (12 studio presets + intensity blending)
 * - Style Match (Scrapbook, Etching, Comic, Watercolor, Pop Art)
 * - Texture (Sharpness, Clarity, Vignette)
 * - Target mask (All / Foreground / Background using cutout alpha channel)
 */
export async function renderEditedCustomImage(
  baseSrc: string,
  opts: RenderEditedOptions
): Promise<string> {
  const adj = opts.adjustments || DEFAULT_IMAGE_ADJUSTMENTS;
  const filterId = opts.filterId || 'none';
  const filterInt = Math.max(0, Math.min(1, (opts.filterIntensity ?? 100) / 100));
  const styleId = opts.styleMatch || 'none';

  const hasColorEdits = Boolean(adj.colorEdits && Object.keys(adj.colorEdits).length > 0);
  const anyAdj = hasActiveImageAdjustments(adj);
  if (!anyAdj && filterId === 'none' && styleId === 'none') {
    return baseSrc;
  }

  const srcImg = await getDecodedImage(baseSrc);
  const natW = srcImg.naturalWidth || srcImg.width;
  const natH = srcImg.naturalHeight || srcImg.height;
  const maxDim = opts.maxDim || 1800;
  const scale = Math.max(natW, natH) > maxDim ? maxDim / Math.max(natW, natH) : 1;
  const w = Math.max(8, Math.round(natW * scale));
  const h = Math.max(8, Math.round(natH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(srcImg, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const origSnapshot = new Uint8ClampedArray(data);

  // Optional Foreground/Background alpha mask
  let maskAlpha: Uint8Array | null = null;
  const selectTarget = adj.selectTarget || 'all';
  if (selectTarget !== 'all' && opts.cutoutSrc) {
    try {
      const cutImg = await getDecodedImage(opts.cutoutSrc);
      const mc = document.createElement('canvas');
      mc.width = w;
      mc.height = h;
      const mCtx = mc.getContext('2d', { willReadFrequently: true })!;
      mCtx.drawImage(cutImg, 0, 0, w, h);
      const mData = mCtx.getImageData(0, 0, w, h).data;
      maskAlpha = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) {
        const a = mData[i * 4 + 3];
        maskAlpha[i] = selectTarget === 'foreground' ? a : 255 - a;
      }
    } catch {
      maskAlpha = null;
    }
  }

  // Precompute adjustment scalars
  const temp = (adj.temperature || 0) / 100; // warm/cool
  const tint = (adj.tint || 0) / 100; // green/magenta
  const bright = ((adj.brightness || 0) / 100) * 95;
  const contrastVal = (adj.contrast || 0) * 1.3;
  const contrastFactor = (259 * (contrastVal + 255)) / (255 * (259 - contrastVal));
  const highlights = (adj.highlights || 0) / 100;
  const shadows = (adj.shadows || 0) / 100;
  const whites = (adj.whites || 0) / 100;
  const blacks = (adj.blacks || 0) / 100;
  const vibrance = (adj.vibrance || 0) / 100;
  const saturation = 1 + (adj.saturation || 0) / 100;
  const doInvert = Boolean(adj.invert);
  const vignetteAmt = (adj.vignette || 0) / 100;

  // Precompute Selective Color Edit rules
  const colorEditRules = hasColorEdits
    ? Object.entries(adj.colorEdits!).map(([hex, entry]) => {
        const [tr, tg, tb] = hexToRgb(hex);
        const [th, ts, tl] = rgbToHsl(tr, tg, tb);
        const repRgb = entry.replaceHex ? hexToRgb(entry.replaceHex) : null;
        return { tr, tg, tb, th, ts, tl, entry, repRgb };
      })
    : [];

  const totalPx = w * h;

  // 1) Per-pixel color, tone, filter, and selective color edit pass
  for (let p = 0; p < totalPx; p++) {
    const idx = p * 4;
    const a = data[idx + 3];
    if (a === 0) continue;

    let r = data[idx];
    let g = data[idx + 1];
    let b = data[idx + 2];

    // Selective color edits (Hue / Sat / Lightness / Replace)
    if (colorEditRules.length > 0) {
      for (const rule of colorEditRules) {
        const dist = Math.hypot(r - rule.tr, g - rule.tg, b - rule.tb);
        if (dist < 105) {
          const weight = Math.max(0, Math.min(1, 1 - (dist - 24) / 81));
          if (rule.repRgb) {
            // Preserve natural shading/luminance ratio when replacing a backdrop or garment color
            const origLum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
            const targetLum = Math.max(0.12, (0.299 * rule.repRgb[0] + 0.587 * rule.repRgb[1] + 0.114 * rule.repRgb[2]) / 255);
            const shadeRatio = Math.max(0.45, Math.min(1.45, origLum / targetLum));
            const rr = clampByte(rule.repRgb[0] * shadeRatio);
            const rg = clampByte(rule.repRgb[1] * shadeRatio);
            const rb = clampByte(rule.repRgb[2] * shadeRatio);
            r = r + (rr - r) * weight;
            g = g + (rg - g) * weight;
            b = b + (rb - b) * weight;
          } else {
            const [hDeg, sVal, lVal] = rgbToHsl(r, g, b);
            const nh = hDeg + (rule.entry.hueShift || 0);
            const ns = Math.max(0, Math.min(1, sVal * (1 + (rule.entry.satShift || 0) / 100)));
            const nl = Math.max(0, Math.min(1, lVal + (rule.entry.lightShift || 0) / 200));
            const [nr, ng, nb] = hslToRgb(nh, ns, nl);
            r = r + (nr - r) * weight;
            g = g + (ng - g) * weight;
            b = b + (nb - b) * weight;
          }
        }
      }
    }

    // White Balance: Temperature & Tint
    if (temp !== 0 || tint !== 0) {
      r += temp * 38 + tint * 16;
      g += -tint * 28;
      b += -temp * 38 + tint * 16;
    }

    // Brightness
    if (bright !== 0) {
      r += bright;
      g += bright;
      b += bright;
    }

    // Contrast
    if (contrastVal !== 0) {
      r = contrastFactor * (r - 128) + 128;
      g = contrastFactor * (g - 128) + 128;
      b = contrastFactor * (b - 128) + 128;
    }

    // Highlights / Shadows / Whites / Blacks tonal curves
    if (highlights !== 0 || shadows !== 0 || whites !== 0 || blacks !== 0) {
      const lumNorm = (0.299 * clampByte(r) + 0.587 * clampByte(g) + 0.114 * clampByte(b)) / 255;
      // Shadows affect darker region smoothly
      const shadowW = Math.pow(1 - lumNorm, 1.8);
      // Highlights affect brighter region smoothly
      const highW = Math.pow(lumNorm, 1.8);
      // Whites affect top 25%
      const whiteW = Math.max(0, (lumNorm - 0.55) / 0.45);
      // Blacks affect bottom 25%
      const blackW = Math.max(0, (0.45 - lumNorm) / 0.45);

      const delta =
        shadows * shadowW * 78 +
        highlights * highW * 78 +
        whites * whiteW * 64 +
        blacks * blackW * 64;
      r += delta;
      g += delta;
      b += delta;
    }

    // Invert
    if (doInvert) {
      r = 255 - clampByte(r);
      g = 255 - clampByte(g);
      b = 255 - clampByte(b);
    }

    // Saturation & Vibrance
    if (saturation !== 1 || vibrance !== 0) {
      const cr = clampByte(r);
      const cg = clampByte(g);
      const cb = clampByte(b);
      const lum = 0.299 * cr + 0.587 * cg + 0.114 * cb;
      const maxC = Math.max(cr, cg, cb);
      const minC = Math.min(cr, cg, cb);
      const satNorm = (maxC - minC) / 255;
      const vibBoost = 1 + vibrance * (1 - satNorm) * 0.85;
      const mult = Math.max(0, saturation * vibBoost);
      r = lum + (cr - lum) * mult;
      g = lum + (cg - lum) * mult;
      b = lum + (cb - lum) * mult;
    }

    // Filter Presets (blended by filterIntensity)
    if (filterId !== 'none' && filterInt > 0) {
      const fr0 = clampByte(r);
      const fg0 = clampByte(g);
      const fb0 = clampByte(b);
      let fr = fr0;
      let fg = fg0;
      let fb = fb0;
      const lum = 0.299 * fr0 + 0.587 * fg0 + 0.114 * fb0;

      switch (filterId) {
        case 'natural':
          fr = 1.05 * (fr0 - 128) + 128;
          fg = 1.05 * (fg0 - 128) + 128;
          fb = 1.05 * (fb0 - 128) + 128;
          fr = lum + (fr - lum) * 1.15;
          fg = lum + (fg - lum) * 1.15;
          fb = lum + (fb - lum) * 1.15;
          break;
        case 'warm':
          fr = fr0 + 18;
          fg = fg0 + 6;
          fb = fb0 - 16;
          break;
        case 'vivid':
          fr = 1.16 * (fr0 - 128) + 128;
          fg = 1.16 * (fg0 - 128) + 128;
          fb = 1.16 * (fb0 - 128) + 128;
          fr = lum + (fr - lum) * 1.38;
          fg = lum + (fg - lum) * 1.38;
          fb = lum + (fb - lum) * 1.38;
          break;
        case 'mono': {
          const m = 1.12 * (lum - 128) + 128;
          fr = m;
          fg = m;
          fb = m;
          break;
        }
        case 'color-pop': {
          const [hd, sd, ld] = rgbToHsl(fr0, fg0, fb0);
          const [pr, pg, pb] = hslToRgb(hd - 18, Math.min(1, sd * 1.45), Math.min(1, ld * 1.04));
          fr = 1.2 * (pr - 128) + 128;
          fg = 1.2 * (pg - 128) + 128;
          fb = 1.2 * (pb - 128) + 128;
          break;
        }
        case 'duotone': {
          // Warm Amber & Deep Crimson / Charcoal editorial duotone
          const t = lum / 255;
          fr = 28 + t * (252 - 28);
          fg = 20 + t * (195 - 20);
          fb = 42 + t * (82 - 42);
          break;
        }
        case 'vintage':
          fr = fr0 * 0.393 + fg0 * 0.769 + fb0 * 0.189;
          fg = fr0 * 0.349 + fg0 * 0.686 + fb0 * 0.168;
          fb = fr0 * 0.272 + fg0 * 0.534 + fb0 * 0.131;
          fr = fr0 + (fr - fr0) * 0.45 + 8;
          fg = fg0 + (fg - fg0) * 0.45 + 4;
          fb = fb0 + (fb - fb0) * 0.45 - 6;
          break;
        case 'cinema':
          // Subtle teal shadows + warm skin highlights
          fr = 1.18 * (fr0 - 128) + 128 + (lum > 128 ? 8 : -8);
          fg = 1.18 * (fg0 - 128) + 128;
          fb = 1.18 * (fb0 - 128) + 128 + (lum < 128 ? 14 : -10);
          break;
        case 'soft-glow':
          fr = fr0 * 0.92 + 22;
          fg = fg0 * 0.92 + 20;
          fb = fb0 * 0.92 + 18;
          break;
        case 'cool':
          fr = fr0 - 14;
          fg = fg0 + 4;
          fb = fb0 + 22;
          break;
        case 'dramatic':
          fr = 1.32 * (lum + (fr0 - lum) * 0.72 - 128) + 128 - 8;
          fg = 1.32 * (lum + (fg0 - lum) * 0.72 - 128) + 128 - 8;
          fb = 1.32 * (lum + (fb0 - lum) * 0.72 - 128) + 128 - 4;
          break;
      }

      r = fr0 + (fr - fr0) * filterInt;
      g = fg0 + (fg - fg0) * filterInt;
      b = fb0 + (fb - fb0) * filterInt;
    }

    // Style Match Passes
    if (styleId !== 'none') {
      const sr0 = clampByte(r);
      const sg0 = clampByte(g);
      const sb0 = clampByte(b);
      const lum = 0.299 * sr0 + 0.587 * sg0 + 0.114 * sb0;
      if (styleId === 'scrapbook') {
        // Warm bright editorial paper grade
        r = sr0 + 10;
        g = sg0 + 7;
        b = sb0 - 6;
      } else if (styleId === 'comic') {
        // Clean cel posterization
        const q = 42;
        r = Math.round(sr0 / q) * q;
        g = Math.round(sg0 / q) * q;
        b = Math.round(sb0 / q) * q;
      } else if (styleId === 'pop-art') {
        const t = lum / 255;
        r = t > 0.55 ? 250 : t > 0.3 ? 229 : 17;
        g = t > 0.55 ? 204 : t > 0.3 ? 90 : 24;
        b = t > 0.55 ? 21 : t > 0.3 ? 18 : 39;
      } else if (styleId === 'watercolor') {
        r = lum + (sr0 - lum) * 1.25 + 10;
        g = lum + (sg0 - lum) * 1.25 + 10;
        b = lum + (sb0 - lum) * 1.25 + 10;
      }
    }

    // Vignette
    if (vignetteAmt > 0) {
      const x = p % w;
      const y = (p - x) / w;
      const nx = (x / w - 0.5) * 2;
      const ny = (y / h - 0.5) * 2;
      const dist = Math.sqrt(nx * nx + ny * ny);
      const factor = Math.max(0, 1 - Math.pow(Math.max(0, dist - 0.42), 1.6) * vignetteAmt * 0.85);
      r *= factor;
      g *= factor;
      b *= factor;
    }

    data[idx] = clampByte(r);
    data[idx + 1] = clampByte(g);
    data[idx + 2] = clampByte(b);
  }

  // 2) Spatial Passes: Sharpness, Clarity, Etching/Comic Edge Contours
  const sharpAmt = (adj.sharpness || 0) / 100;
  const clarityAmt = (adj.clarity || 0) / 100;

  if (sharpAmt > 0 || clarityAmt !== 0 || styleId === 'etching' || styleId === 'comic') {
    const copy = new Uint8ClampedArray(data);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = (y * w + x) * 4;
        if (copy[idx + 3] === 0) continue;

        const up = ((y - 1) * w + x) * 4;
        const dn = ((y + 1) * w + x) * 4;
        const lf = (y * w + (x - 1)) * 4;
        const rt = (y * w + (x + 1)) * 4;

        for (let c = 0; c < 3; c++) {
          const center = copy[idx + c];
          const avgN = (copy[up + c] + copy[dn + c] + copy[lf + c] + copy[rt + c]) * 0.25;
          const detail = center - avgN;
          let outC = center;

          if (sharpAmt > 0) {
            outC += detail * sharpAmt * 1.45;
          }
          if (clarityAmt !== 0) {
            // Midtone weighting for clarity
            const norm = center / 255;
            const midW = 1 - Math.abs(norm - 0.5) * 1.5;
            outC += detail * clarityAmt * Math.max(0.25, midW) * 1.65;
          }
          data[idx + c] = clampByte(outC);
        }

        if (styleId === 'etching') {
          const lumC = 0.299 * copy[idx] + 0.587 * copy[idx + 1] + 0.114 * copy[idx + 2];
          const lumR = 0.299 * copy[rt] + 0.587 * copy[rt + 1] + 0.114 * copy[rt + 2];
          const lumD = 0.299 * copy[dn] + 0.587 * copy[dn + 1] + 0.114 * copy[dn + 2];
          const edge = Math.abs(lumC - lumR) + Math.abs(lumC - lumD);
          const hatch = (x + y) % 5 === 0 && lumC < 120 ? 60 : 255;
          const val = edge > 24 ? 24 : lumC < 95 ? Math.min(hatch, 110) : 246;
          data[idx] = val;
          data[idx + 1] = val;
          data[idx + 2] = Math.max(0, val - 6);
        } else if (styleId === 'comic') {
          const lumC = 0.299 * copy[idx] + 0.587 * copy[idx + 1] + 0.114 * copy[idx + 2];
          const lumR = 0.299 * copy[rt] + 0.587 * copy[rt + 1] + 0.114 * copy[rt + 2];
          const lumD = 0.299 * copy[dn] + 0.587 * copy[dn + 1] + 0.114 * copy[dn + 2];
          if (Math.abs(lumC - lumR) + Math.abs(lumC - lumD) > 36) {
            data[idx] = 17;
            data[idx + 1] = 24;
            data[idx + 2] = 39;
          }
        }
      }
    }
  }

  // 3) Apply Foreground/Background Target Mask Blending if selected
  if (maskAlpha) {
    for (let p = 0; p < totalPx; p++) {
      const m = maskAlpha[p] / 255;
      if (m >= 0.99) continue;
      const idx = p * 4;
      if (m <= 0.01) {
        data[idx] = origSnapshot[idx];
        data[idx + 1] = origSnapshot[idx + 1];
        data[idx + 2] = origSnapshot[idx + 2];
      } else {
        data[idx] = clampByte(origSnapshot[idx] + (data[idx] - origSnapshot[idx]) * m);
        data[idx + 1] = clampByte(origSnapshot[idx + 1] + (data[idx + 1] - origSnapshot[idx + 1]) * m);
        data[idx + 2] = clampByte(origSnapshot[idx + 2] + (data[idx + 2] - origSnapshot[idx + 2]) * m);
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);

  // If Scrapbook Style Match is enabled, draw a crisp cream sticker border & paper aura onto padded frame
  if (styleId === 'scrapbook') {
    const outCanvas = document.createElement('canvas');
    outCanvas.width = w;
    outCanvas.height = h;
    const oCtx = outCanvas.getContext('2d')!;
    const pad = Math.max(8, Math.round(Math.min(w, h) * 0.032));
    oCtx.fillStyle = '#FAF7F2';
    oCtx.fillRect(0, 0, w, h);
    oCtx.strokeStyle = '#E58D00';
    oCtx.lineWidth = Math.max(2, Math.round(pad * 0.25));
    oCtx.setLineDash([8, 5]);
    oCtx.strokeRect(pad * 0.45, pad * 0.45, w - pad * 0.9, h - pad * 0.9);
    oCtx.setLineDash([]);
    oCtx.drawImage(canvas, pad, pad, w - pad * 2, h - pad * 2);
    return outCanvas.toDataURL('image/png');
  }

  return canvas.toDataURL('image/png');
}

/**
 * Analyzes histogram (luminance percentiles & gray-world RGB balance)
 * and computes optimal one-click Auto-Adjust slider values.
 */
export async function computeAutoAdjustments(
  baseSrc: string,
  prev?: CustomImageAdjustments
): Promise<CustomImageAdjustments> {
  const img = await getDecodedImage(baseSrc);
  const w = 96;
  const h = 96;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;

  const lums: number[] = [];
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let cnt = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 80) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    sumR += r;
    sumG += g;
    sumB += b;
    cnt++;
    lums.push(0.299 * r + 0.587 * g + 0.114 * b);
  }
  if (cnt === 0) return { ...(prev || DEFAULT_IMAGE_ADJUSTMENTS) };

  lums.sort((a, b) => a - b);
  const p5 = lums[Math.floor(lums.length * 0.05)];
  const p50 = lums[Math.floor(lums.length * 0.5)];
  const p95 = lums[Math.floor(lums.length * 0.95)];

  const avgR = sumR / cnt;
  const avgG = sumG / cnt;
  const avgB = sumB / cnt;

  // Estimate gentle white-balance & tonal corrections
  const tempDiff = (avgB - avgR) * 0.35;
  const tintDiff = (avgG - (avgR + avgB) / 2) * 0.25;
  const spread = Math.max(40, p95 - p5);
  const contrastBoost = Math.round(Math.max(-15, Math.min(35, (195 - spread) * 0.25)));
  const brightBoost = Math.round(Math.max(-20, Math.min(28, (132 - p50) * 0.35)));
  const shadowLift = p5 < 24 ? 22 : 10;
  const highlightRecover = p95 > 240 ? -16 : 6;

  return {
    ...(prev || DEFAULT_IMAGE_ADJUSTMENTS),
    temperature: Math.round(Math.max(-35, Math.min(35, tempDiff))),
    tint: Math.round(Math.max(-25, Math.min(25, tintDiff))),
    brightness: brightBoost,
    contrast: contrastBoost,
    highlights: highlightRecover,
    shadows: shadowLift,
    whites: 6,
    blacks: -6,
    vibrance: 18,
    saturation: 6,
    sharpness: 18,
    clarity: 12,
  };
}

/**
 * 2x AI-Style Crisp Upscaler + Edge-Preserving Unsharp Mask Sharpening.
 */
export async function upscaleImageDataUrl(src: string, scaleFactor = 2): Promise<{
  dataUrl: string;
  width: number;
  height: number;
}> {
  const img = await loadImg(src);
  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  const maxLongEdge = 2400;
  let outW = Math.round(natW * scaleFactor);
  let outH = Math.round(natH * scaleFactor);
  if (Math.max(outW, outH) > maxLongEdge) {
    const cap = maxLongEdge / Math.max(outW, outH);
    outW = Math.round(outW * cap);
    outH = Math.round(outH * cap);
  }

  // Two-step progressive upscale for cleaner contours than 1-pass resize
  const midW = Math.round((natW + outW) * 0.5);
  const midH = Math.round((natH + outH) * 0.5);
  const mid = document.createElement('canvas');
  mid.width = midW;
  mid.height = midH;
  const mCtx = mid.getContext('2d')!;
  mCtx.imageSmoothingEnabled = true;
  mCtx.imageSmoothingQuality = 'high';
  mCtx.drawImage(img, 0, 0, midW, midH);

  const out = document.createElement('canvas');
  out.width = outW;
  out.height = outH;
  const oCtx = out.getContext('2d', { willReadFrequently: true })!;
  oCtx.imageSmoothingEnabled = true;
  oCtx.imageSmoothingQuality = 'high';
  oCtx.drawImage(mid, 0, 0, outW, outH);

  // Subtle unsharp detail pass so upscaled hair, text, and skin look crisp
  const imgData = oCtx.getImageData(0, 0, outW, outH);
  const dst = imgData.data;
  const copy = new Uint8ClampedArray(dst);
  const strength = 0.42;
  for (let y = 1; y < outH - 1; y++) {
    for (let x = 1; x < outW - 1; x++) {
      const idx = (y * outW + x) * 4;
      if (copy[idx + 3] < 10) continue;
      const up = ((y - 1) * outW + x) * 4;
      const dn = ((y + 1) * outW + x) * 4;
      const lf = (y * outW + (x - 1)) * 4;
      const rt = (y * outW + (x + 1)) * 4;
      for (let c = 0; c < 3; c++) {
        const avg = (copy[up + c] + copy[dn + c] + copy[lf + c] + copy[rt + c]) * 0.25;
        dst[idx + c] = clampByte(copy[idx + c] + (copy[idx + c] - avg) * strength);
      }
    }
  }
  oCtx.putImageData(imgData, 0, 0);

  return {
    dataUrl: out.toDataURL('image/png'),
    width: outW,
    height: outH,
  };
}

export interface MagicEraseStroke {
  points: { nx: number; ny: number }[];
  radiusNorm: number;
}

/**
 * Multi-pass radial boundary inpainting for Magic Eraser strokes.
 * Cleanly heals/removes spots, watermarks, unwanted objects, or stray marks using surrounding pixels.
 */
export async function healImageWithMask(
  src: string,
  strokes: MagicEraseStroke[]
): Promise<string> {
  if (strokes.length === 0) return src;
  const img = await loadImg(src);
  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  const cap = Math.max(natW, natH) > 1800 ? 1800 / Math.max(natW, natH) : 1;
  const w = Math.max(16, Math.round(natW * cap));
  const h = Math.max(16, Math.round(natH * cap));

  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);

  // Build binary mask canvas of painted strokes
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = w;
  maskCanvas.height = h;
  const mCtx = maskCanvas.getContext('2d', { willReadFrequently: true })!;
  mCtx.fillStyle = '#000000';
  mCtx.fillRect(0, 0, w, h);
  mCtx.strokeStyle = '#FFFFFF';
  mCtx.fillStyle = '#FFFFFF';
  mCtx.lineCap = 'round';
  mCtx.lineJoin = 'round';

  for (const st of strokes) {
    if (st.points.length === 0) continue;
    const rPx = Math.max(4, st.radiusNorm * w);
    mCtx.lineWidth = rPx * 2;
    mCtx.beginPath();
    mCtx.moveTo(st.points[0].nx * w, st.points[0].ny * h);
    for (let i = 1; i < st.points.length; i++) {
      mCtx.lineTo(st.points[i].nx * w, st.points[i].ny * h);
    }
    mCtx.stroke();
    // Single dot tap support
    if (st.points.length === 1) {
      mCtx.beginPath();
      mCtx.arc(st.points[0].nx * w, st.points[0].ny * h, rPx, 0, Math.PI * 2);
      mCtx.fill();
    }
  }

  const mData = mCtx.getImageData(0, 0, w, h).data;
  const imgData = ctx.getImageData(0, 0, w, h);
  const px = imgData.data;

  // Mask states: 0 = intact valid source, 1 = needs healing
  const mask = new Uint8Array(w * h);
  let remaining = 0;
  for (let i = 0; i < w * h; i++) {
    if (mData[i * 4] > 100) {
      mask[i] = 1;
      remaining++;
    }
  }
  if (remaining === 0) return src;

  // Onion-peel inward diffusion from intact boundary pixels (8-neighbor weighted average)
  const nextMask = new Uint8Array(mask);
  const offsets = [
    [-1, 0, 1.0],
    [1, 0, 1.0],
    [0, -1, 1.0],
    [0, 1, 1.0],
    [-1, -1, 0.7],
    [1, -1, 0.7],
    [-1, 1, 0.7],
    [1, 1, 0.7],
  ];

  let maxPasses = Math.max(40, Math.round(Math.max(w, h) * 0.25));
  while (remaining > 0 && maxPasses-- > 0) {
    let filledThisPass = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = y * w + x;
        if (mask[p] !== 1) continue;

        let sr = 0;
        let sg = 0;
        let sb = 0;
        let sa = 0;
        let sw = 0;
        for (const [dx, dy, wt] of offsets) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
          const np = ny * w + nx;
          if (mask[np] === 0) {
            const ni = np * 4;
            sr += px[ni] * wt;
            sg += px[ni + 1] * wt;
            sb += px[ni + 2] * wt;
            sa += px[ni + 3] * wt;
            sw += wt;
          }
        }
        if (sw > 0) {
          const i = p * 4;
          px[i] = clampByte(sr / sw);
          px[i + 1] = clampByte(sg / sw);
          px[i + 2] = clampByte(sb / sw);
          px[i + 3] = clampByte(sa / sw);
          nextMask[p] = 0;
          filledThisPass++;
          remaining--;
        }
      }
    }
    mask.set(nextMask);
    if (filledThisPass === 0) break;
  }

  // Smooth the seam around healed region with 2 lightweight box smoothing passes
  const healedOrig = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    if (mData[i * 4] > 100) healedOrig[i] = 1;
  }
  for (let pass = 0; pass < 3; pass++) {
    const snap = new Uint8ClampedArray(px);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const p = y * w + x;
        if (!healedOrig[p]) continue;
        const i = p * 4;
        const u = ((y - 1) * w + x) * 4;
        const d = ((y + 1) * w + x) * 4;
        const l = (y * w + (x - 1)) * 4;
        const r = (y * w + (x + 1)) * 4;
        for (let ch = 0; ch < 3; ch++) {
          px[i + ch] = clampByte((snap[i + ch] * 2 + snap[u + ch] + snap[d + ch] + snap[l + ch] + snap[r + ch]) / 6);
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return c.toDataURL('image/png');
}

/**
 * Generates an inpainted background plate by removing pixels inside the foreground cutout alpha
 * and filling the silhouette smoothly from surrounding pixels (for Magic Layers split!).
 */
export async function buildInpaintedBackgroundPlate(
  baseSrc: string,
  cutoutSrc: string
): Promise<string> {
  const [origImg, cutImg] = await Promise.all([loadImg(baseSrc), loadImg(cutoutSrc)]);
  const natW = origImg.naturalWidth || origImg.width;
  const natH = origImg.naturalHeight || origImg.height;
  const cap = Math.max(natW, natH) > 1000 ? 1000 / Math.max(natW, natH) : 1;
  const w = Math.max(16, Math.round(natW * cap));
  const h = Math.max(16, Math.round(natH * cap));

  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(origImg, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const px = imgData.data;

  const mc = document.createElement('canvas');
  mc.width = w;
  mc.height = h;
  const mCtx = mc.getContext('2d', { willReadFrequently: true })!;
  mCtx.drawImage(cutImg, 0, 0, w, h);
  const mData = mCtx.getImageData(0, 0, w, h).data;

  const mask = new Uint8Array(w * h);
  let remaining = 0;
  for (let i = 0; i < w * h; i++) {
    if (mData[i * 4 + 3] > 35) {
      mask[i] = 1;
      remaining++;
    }
  }
  if (remaining === 0) return baseSrc;

  // Dilate mask by 2px so edge fringe isn't smeared into clean background
  const dil = new Uint8Array(mask);
  for (let y = 2; y < h - 2; y++) {
    for (let x = 2; x < w - 2; x++) {
      const p = y * w + x;
      if (mask[p] === 1) {
        dil[p - 1] = 1;
        dil[p + 1] = 1;
        dil[p - w] = 1;
        dil[p + w] = 1;
      }
    }
  }
  mask.set(dil);
  remaining = 0;
  for (let i = 0; i < w * h; i++) if (mask[i] === 1) remaining++;

  const nextMask = new Uint8Array(mask);
  let passes = Math.max(80, Math.round(Math.max(w, h) * 0.45));
  while (remaining > 0 && passes-- > 0) {
    let changed = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = y * w + x;
        if (mask[p] !== 1) continue;
        let sr = 0, sg = 0, sb = 0, sw = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= h) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= w || (dx === 0 && dy === 0)) continue;
            const np = ny * w + nx;
            if (mask[np] === 0) {
              const ni = np * 4;
              sr += px[ni];
              sg += px[ni + 1];
              sb += px[ni + 2];
              sw++;
            }
          }
        }
        if (sw > 0) {
          const i = p * 4;
          px[i] = clampByte(sr / sw);
          px[i + 1] = clampByte(sg / sw);
          px[i + 2] = clampByte(sb / sw);
          px[i + 3] = 255;
          nextMask[p] = 0;
          changed++;
          remaining--;
        }
      }
    }
    mask.set(nextMask);
    if (changed === 0) break;
  }

  ctx.putImageData(imgData, 0, 0);
  return c.toDataURL('image/png');
}
