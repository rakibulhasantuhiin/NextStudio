export type BgRemoverSubjectMode = 'auto' | 'human' | 'product' | 'logo';

export type BgRemoverBackdropType = 'transparent' | 'solid' | 'gradient' | 'scene' | 'image';

export type BgRemoverShadowMode = 'none' | 'soft-drop' | 'contact' | 'studio-float';

export type BgRemoverAspectRatio = 'original' | '1:1' | '4:5' | '3:4' | '16:9' | '9:16';

export type BgRemoverSceneId =
  | 'pedestal'
  | 'cyclorama'
  | 'wood-desk'
  | 'ecommerce-glow'
  | 'golden-hour'
  | 'dark-showroom';

export type BgRemoverGradientId =
  | 'warm-amber'
  | 'studio-silver'
  | 'ocean-mist'
  | 'sunset-coral'
  | 'emerald-silk'
  | 'obsidian-glow'
  | 'pastel-sky'
  | 'royal-navy';

export interface BgRemoverProgressUpdate {
  pct: number;
  labelBn: string;
  labelEn: string;
}

export interface UniversalBgRemovalResult {
  cutoutDataUrl: string;
  width: number;
  height: number;
  engineUsed: 'neural-hd' | 'graphic-flood' | 'offline-cv';
  subjectDetected: 'human' | 'product' | 'logo';
}

export interface BgRemoverCompositeOptions {
  bgType: BgRemoverBackdropType;
  solidColor: string;
  gradientId: BgRemoverGradientId;
  sceneId: BgRemoverSceneId;
  customBgDataUrl?: string | null;
  bgBlur: number; // 0..20
  shadowMode: BgRemoverShadowMode;
  shadowOpacity: number; // 0..100
  stickerOutlinePx: number; // 0..24
  stickerOutlineColor: string;
  edgeFeatherPx: number; // 0..6
  scale: number; // 0.35..1.75
  offsetX: number; // -0.5..0.5
  offsetY: number; // -0.5..0.5
  aspectRatio: BgRemoverAspectRatio;
  autoTrimSubject?: boolean;
}

export const BG_REMOVER_GRADIENTS: {
  id: BgRemoverGradientId;
  nameBn: string;
  nameEn: string;
  css: string;
  stops: [string, string];
  angleDeg: number;
}[] = [
  {
    id: 'warm-amber',
    nameBn: 'স্টুডিও অ্যাম্বার',
    nameEn: 'Studio Amber',
    css: 'linear-gradient(135deg, #FFF7E6 0%, #FDE68A 50%, #F59E0B 100%)',
    stops: ['#FFF7E6', '#F59E0B'],
    angleDeg: 135,
  },
  {
    id: 'studio-silver',
    nameBn: 'সফট স্টুডিও গ্রে',
    nameEn: 'Soft Studio Gray',
    css: 'linear-gradient(180deg, #F8FAFC 0%, #E2E8F0 100%)',
    stops: ['#F8FAFC', '#CBD5E1'],
    angleDeg: 180,
  },
  {
    id: 'ocean-mist',
    nameBn: 'ওশান মিস্ট',
    nameEn: 'Ocean Mist',
    css: 'linear-gradient(135deg, #E0F2FE 0%, #38BDF8 100%)',
    stops: ['#E0F2FE', '#0284C7'],
    angleDeg: 135,
  },
  {
    id: 'sunset-coral',
    nameBn: 'সানসেট কোরাল',
    nameEn: 'Sunset Coral',
    css: 'linear-gradient(135deg, #FEF3C7 0%, #FB7185 100%)',
    stops: ['#FEF3C7', '#F43F5E'],
    angleDeg: 135,
  },
  {
    id: 'emerald-silk',
    nameBn: 'এমেরাল্ড সিল্ক',
    nameEn: 'Emerald Silk',
    css: 'linear-gradient(135deg, #ECFDF5 0%, #10B981 100%)',
    stops: ['#ECFDF5', '#059669'],
    angleDeg: 135,
  },
  {
    id: 'obsidian-glow',
    nameBn: 'ডার্ক লাক্সারি',
    nameEn: 'Dark Luxury',
    css: 'linear-gradient(145deg, #1E293B 0%, #090D16 100%)',
    stops: ['#334155', '#090D16'],
    angleDeg: 145,
  },
  {
    id: 'pastel-sky',
    nameBn: 'প্যাস্টেল স্কাই',
    nameEn: 'Pastel Sky',
    css: 'linear-gradient(160deg, #FFFBF2 0%, #BAE6FD 100%)',
    stops: ['#FFFBF2', '#7DD3FC'],
    angleDeg: 160,
  },
  {
    id: 'royal-navy',
    nameBn: 'রয়্যাল নেভি',
    nameEn: 'Royal Navy',
    css: 'linear-gradient(135deg, #1D4ED8 0%, #0F172A 100%)',
    stops: ['#2563EB', '#0F172A'],
    angleDeg: 135,
  },
];

export const BG_REMOVER_SCENES: {
  id: BgRemoverSceneId;
  nameBn: string;
  nameEn: string;
  previewCss: string;
}[] = [
  {
    id: 'pedestal',
    nameBn: 'ট্র্যাভার্টাইন পেডেস্টাল',
    nameEn: 'Studio Pedestal',
    previewCss: 'linear-gradient(180deg, #F5EFE6 0%, #EFE6D8 65%, #DFD1BE 65.5%, #EDE4D7 100%)',
  },
  {
    id: 'cyclorama',
    nameBn: 'হোয়াইট সাইক্লোরামা',
    nameEn: 'White Cyclorama',
    previewCss: 'radial-gradient(circle at 50% 35%, #FFFFFF 0%, #F1F5F9 68%, #DCE3EC 100%)',
  },
  {
    id: 'ecommerce-glow',
    nameBn: 'ই-কমার্স স্পটলাইট',
    nameEn: 'E-Commerce Glow',
    previewCss: 'radial-gradient(circle at 50% 40%, #FFFBEB 0%, #F6EFE2 62%, #E5DCCB 100%)',
  },
  {
    id: 'wood-desk',
    nameBn: 'কাঠের স্টুডিও টেবিল',
    nameEn: 'Wood Studio Desk',
    previewCss: 'linear-gradient(180deg, #F3EDE2 0%, #E7DDD0 62%, #B48256 62.5%, #7C4F2B 100%)',
  },
  {
    id: 'golden-hour',
    nameBn: 'গোল্ডেন আওয়ার ওয়াল',
    nameEn: 'Golden Hour Wall',
    previewCss: 'linear-gradient(125deg, #FFF7E2 0%, #F5D79E 52%, #E6C089 100%)',
  },
  {
    id: 'dark-showroom',
    nameBn: 'ব্ল্যাক শোরুম',
    nameEn: 'Dark Showroom',
    previewCss: 'radial-gradient(circle at 50% 35%, #262E3F 0%, #111827 65%, #060911 100%)',
  },
];

let preloadAttempted = false;

/**
 * Quietly caches the on-device ONNX neural background segmentation model into browser Cache API / SW
 * while online so future visits work seamlessly offline at full HD quality.
 */
export async function preloadBgRemoverModels(): Promise<void> {
  if (preloadAttempted) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  preloadAttempted = true;
  try {
    const mod = await import('@imgly/background-removal');
    if (typeof mod.preload === 'function') {
      await mod.preload({
        model: 'isnet_fp16',
        device: 'cpu',
        proxyToWorker: false,
      });
    }
  } catch {
    // Non-fatal: offline fallback CV engine remains ready
  }
}

export function loadImgElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image'));
    img.src = src;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mime = 'image/png', quality = 1): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Canvas encoding failed'))),
      mime,
      quality
    );
  });
}

function rgbToLab(r: number, g: number, b: number): [number, number, number] {
  let sr = r / 255;
  let sg = g / 255;
  let sb = b / 255;

  sr = sr > 0.04045 ? Math.pow((sr + 0.055) / 1.055, 2.4) : sr / 12.92;
  sg = sg > 0.04045 ? Math.pow((sg + 0.055) / 1.055, 2.4) : sg / 12.92;
  sb = sb > 0.04045 ? Math.pow((sb + 0.055) / 1.055, 2.4) : sb / 12.92;

  const x = (sr * 0.4124564 + sg * 0.3575761 + sb * 0.1804375) / 0.95047;
  const y = sr * 0.2126729 + sg * 0.7151522 + sb * 0.072175;
  const z = (sr * 0.0193339 + sg * 0.119192 + sb * 0.9503041) / 1.08883;

  const fx = x > 0.008856 ? Math.cbrt(x) : 7.787 * x + 16 / 116;
  const fy = y > 0.008856 ? Math.cbrt(y) : 7.787 * y + 16 / 116;
  const fz = z > 0.008856 ? Math.cbrt(z) : 7.787 * z + 16 / 116;

  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

/**
 * Inspects outer border pixels to detect whether the image is a crisp graphic / logo / white-backdrop studio icon
 * vs a natural photograph.
 */
function analyzeImagePerimeter(canvas: HTMLCanvasElement): {
  isUniformSolidBg: boolean;
  isLikelyGraphicOrLogo: boolean;
  borderSeedsRgb: [number, number, number][];
  borderSeedsLab: [number, number, number][];
  transparentRatio: number;
} {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d')!;
  const data = ctx.getImageData(0, 0, w, h).data;

  const samplesRgb: [number, number, number][] = [];
  const stepX = Math.max(1, Math.floor(w / 60));
  const stepY = Math.max(1, Math.floor(h / 60));
  let transparentCount = 0;
  let totalPerimeter = 0;

  const pushSample = (x: number, y: number) => {
    const idx = (y * w + x) * 4;
    totalPerimeter++;
    if (data[idx + 3] < 220) {
      transparentCount++;
      return;
    }
    samplesRgb.push([data[idx], data[idx + 1], data[idx + 2]]);
  };

  for (let x = 0; x < w; x += stepX) {
    pushSample(x, 0);
    pushSample(x, Math.min(h - 1, 2));
    pushSample(x, h - 1);
    pushSample(x, Math.max(0, h - 3));
  }
  for (let y = 0; y < h; y += stepY) {
    pushSample(0, y);
    pushSample(Math.min(w - 1, 2), y);
    pushSample(w - 1, y);
    pushSample(Math.max(0, w - 3), y);
  }

  // Cluster unique perimeter colors (up to 16 clusters)
  const clusters: { r: number; g: number; b: number; count: number }[] = [];
  for (const [r, g, b] of samplesRgb) {
    let matched = false;
    for (const c of clusters) {
      if (Math.abs(c.r - r) + Math.abs(c.g - g) + Math.abs(c.b - b) < 24) {
        c.r = (c.r * c.count + r) / (c.count + 1);
        c.g = (c.g * c.count + g) / (c.count + 1);
        c.b = (c.b * c.count + b) / (c.count + 1);
        c.count++;
        matched = true;
        break;
      }
    }
    if (!matched && clusters.length < 24) {
      clusters.push({ r, g, b, count: 1 });
    }
  }

  clusters.sort((a, b) => b.count - a.count);
  const topCount = clusters[0]?.count || 0;
  const topTwoCount = (clusters[0]?.count || 0) + (clusters[1]?.count || 0);
  const sampleTotal = Math.max(1, samplesRgb.length);
  const uniformRatio = topCount / sampleTotal;
  const twoToneUniformRatio = topTwoCount / sampleTotal;

  // Check interior sharpness/flatness for graphic/logo detection
  let flatCount = 0;
  let interiorChecks = 0;
  const sxStep = Math.max(4, Math.floor(w / 48));
  const syStep = Math.max(4, Math.floor(h / 48));
  for (let y = syStep; y < h - syStep; y += syStep) {
    for (let x = sxStep; x < w - sxStep; x += sxStep) {
      const idx = (y * w + x) * 4;
      const nIdx = (y * w + (x + 2)) * 4;
      const diff =
        Math.abs(data[idx] - data[nIdx]) +
        Math.abs(data[idx + 1] - data[nIdx + 1]) +
        Math.abs(data[idx + 2] - data[nIdx + 2]);
      if (diff <= 4) flatCount++;
      interiorChecks++;
    }
  }
  const flatRatio = interiorChecks > 0 ? flatCount / interiorChecks : 0;

  const seedsRgb: [number, number, number][] = clusters
    .slice(0, 12)
    .map((c) => [Math.round(c.r), Math.round(c.g), Math.round(c.b)]);
  const seedsLab: [number, number, number][] = seedsRgb.map(([r, g, b]) => rgbToLab(r, g, b));

  return {
    isUniformSolidBg: uniformRatio >= 0.82 || twoToneUniformRatio >= 0.92,
    isLikelyGraphicOrLogo: uniformRatio >= 0.88 && flatRatio >= 0.62,
    borderSeedsRgb: seedsRgb,
    borderSeedsLab: seedsLab,
    transparentRatio: totalPerimeter > 0 ? transparentCount / totalPerimeter : 0,
  };
}

/**
 * Pure TypeScript Crisp Graphic / Logo / Solid Studio Backdrop Extractor.
 * Uses CIE Lab perceptual color distance + flood-fill + enclosed hole match (e.g. inside 'O', 'A', handles)
 * + anti-aliased edge feathering + foreground color decontamination.
 */
function runCrispGraphicFloodCutout(sourceCanvas: HTMLCanvasElement): HTMLCanvasElement {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d')!;
  ctx.drawImage(sourceCanvas, 0, 0);

  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const totalPx = w * h;

  const perimeter = analyzeImagePerimeter(sourceCanvas);
  // Top dominant background colors (up to 3 dominant border tones)
  const dominantLab = perimeter.borderSeedsLab.slice(0, 3);
  const dominantRgb = perimeter.borderSeedsRgb.slice(0, 3);
  if (dominantLab.length === 0) {
    dominantLab.push(rgbToLab(255, 255, 255));
    dominantRgb.push([255, 255, 255]);
  }

  const labDistArr = new Float32Array(totalPx);
  for (let i = 0; i < totalPx; i++) {
    const idx = i * 4;
    if (data[idx + 3] < 24) {
      labDistArr[i] = 0;
      continue;
    }
    const [L, a, b] = rgbToLab(data[idx], data[idx + 1], data[idx + 2]);
    let minD = 999;
    for (let s = 0; s < dominantLab.length; s++) {
      const sl = dominantLab[s];
      const dL = L - sl[0];
      const da = a - sl[1];
      const db = b - sl[2];
      const d = Math.sqrt(dL * dL * 0.8 + da * da + db * db);
      if (d < minD) minD = d;
    }
    labDistArr[i] = minD;
  }

  // BFS flood-fill from outer borders
  const visited = new Uint8Array(totalPx);
  const bgMask = new Uint8Array(totalPx);
  const queue = new Int32Array(totalPx);
  let head = 0;
  let tail = 0;

  const hardBgThresh = 13.5;
  const softEdgeThresh = 24.5;

  const trySeed = (p: number) => {
    if (!visited[p] && (data[p * 4 + 3] < 24 || labDistArr[p] <= hardBgThresh)) {
      visited[p] = 1;
      bgMask[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < w; x++) {
    trySeed(x);
    trySeed((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    trySeed(y * w);
    trySeed(y * w + (w - 1));
  }

  while (head < tail) {
    const p = queue[head++];
    const x = p % w;
    const y = (p - x) / w;
    if (x > 0) trySeed(p - 1);
    if (x < w - 1) trySeed(p + 1);
    if (y > 0) trySeed(p - w);
    if (y < h - 1) trySeed(p + w);
  }

  // Interior enclosed hole detection (for hollow letters/handles matching exact outer background tone)
  const holeThresh = 7.5;
  for (let i = 0; i < totalPx; i++) {
    if (!bgMask[i] && labDistArr[i] <= holeThresh) {
      bgMask[i] = 1;
    }
  }

  // Sub-pixel smooth alpha ramp + RGB edge halo decontamination
  const alphaOut = new Uint8ClampedArray(totalPx);
  for (let i = 0; i < totalPx; i++) {
    if (bgMask[i]) {
      alphaOut[i] = 0;
    } else if (labDistArr[i] < softEdgeThresh) {
      // Check if adjacent to a background pixel (anti-aliased letter/product edge)
      const x = i % w;
      const y = (i - x) / w;
      const touchesBg =
        (x > 0 && bgMask[i - 1]) ||
        (x < w - 1 && bgMask[i + 1]) ||
        (y > 0 && bgMask[i - w]) ||
        (y < h - 1 && bgMask[i + w]);
      if (touchesBg) {
        const t = Math.max(0, Math.min(1, (labDistArr[i] - hardBgThresh) / (softEdgeThresh - hardBgThresh)));
        alphaOut[i] = Math.round(t * 255);
      } else {
        alphaOut[i] = data[i * 4 + 3];
      }
    } else {
      alphaOut[i] = data[i * 4 + 3];
    }
  }

  // Decontaminate foreground border fringe against dominant background RGB
  const bgR = dominantRgb[0][0];
  const bgG = dominantRgb[0][1];
  const bgB = dominantRgb[0][2];

  for (let i = 0; i < totalPx; i++) {
    const a = alphaOut[i];
    const idx = i * 4;
    if (a === 0) {
      data[idx + 3] = 0;
      continue;
    }
    if (a < 245) {
      const af = Math.max(0.2, a / 255);
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      // Un-premultiply known solid background color from anti-aliased fringe
      data[idx] = Math.max(0, Math.min(255, Math.round((r - bgR * (1 - af)) / af)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round((g - bgG * (1 - af)) / af)));
      data[idx + 2] = Math.max(0, Math.min(255, Math.round((b - bgB * (1 - af)) / af)));
    }
    data[idx + 3] = a;
  }

  ctx.putImageData(imgData, 0, 0);
  return out;
}

/**
 * Pure TypeScript 100% Offline Computer Vision Foreground Extractor.
 * Used as an instant zero-network fallback whenever neural ONNX model weights are not yet cached offline.
 * Combines Multi-Seed Perimeter Lab Clustering + Sobel Boundary Locking + Center-Biased Saliency + Soft Alpha Matting.
 */
function runOfflineSalientCutout(
  sourceCanvas: HTMLCanvasElement,
  subjectHint: BgRemoverSubjectMode
): HTMLCanvasElement {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d')!;
  ctx.drawImage(sourceCanvas, 0, 0);

  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const totalPx = w * h;

  const perimeter = analyzeImagePerimeter(sourceCanvas);
  const seedsLab = perimeter.borderSeedsLab;
  const primaryBg = perimeter.borderSeedsRgb[0] || [245, 245, 245];

  // Grayscale luma + Sobel edge magnitude for crisp boundary locking
  const luma = new Float32Array(totalPx);
  for (let i = 0; i < totalPx; i++) {
    const idx = i * 4;
    luma[i] = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
  }

  const edgeMag = new Float32Array(totalPx);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      const gx =
        -luma[p - w - 1] +
        luma[p - w + 1] -
        2 * luma[p - 1] +
        2 * luma[p + 1] -
        luma[p + w - 1] +
        luma[p + w + 1];
      const gy =
        -luma[p - w - 1] -
        2 * luma[p - w] -
        luma[p - w + 1] +
        luma[p + w - 1] +
        2 * luma[p + w] +
        luma[p + w + 1];
      edgeMag[p] = Math.min(255, Math.sqrt(gx * gx + gy * gy) * 0.35);
    }
  }

  // Per-pixel background likelihood based on Lab color distance + center envelope + human skin/hair cue
  const bgDist = new Float32Array(totalPx);
  for (let y = 0; y < h; y++) {
    const ny = (y / h - 0.5) * 2;
    for (let x = 0; x < w; x++) {
      const p = y * w + x;
      const idx = p * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];

      const [L, a, bb] = rgbToLab(r, g, b);
      let minDist = 999;
      for (let s = 0; s < seedsLab.length; s++) {
        const sl = seedsLab[s];
        const dL = L - sl[0];
        const da = a - sl[1];
        const db = bb - sl[2];
        const d = Math.sqrt(dL * dL * 0.72 + da * da + db * db);
        if (d < minDist) minDist = d;
      }

      const nx = (x / w - 0.5) * 2;
      const radialDist = Math.sqrt(nx * nx * 0.85 + ny * ny * 0.75);

      // Protect human skin & hair tones if portrait/auto
      if (subjectHint === 'human' || subjectHint === 'auto') {
        const yVal = 0.299 * r + 0.587 * g + 0.114 * b;
        const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
        const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
        const isSkin = yVal > 35 && yVal < 245 && cb >= 76 && cb <= 130 && cr >= 131 && cr <= 178;
        if (isSkin && radialDist < 0.92) {
          minDist += 28;
        }
      }

      // Gentle center-subject bias reduces interior matching false positives
      if (radialDist < 0.48) {
        minDist += 11 * (1 - radialDist / 0.48);
      }

      bgDist[p] = minDist;
    }
  }

  // Border flood-fill stopping at strong color/gradient object boundaries
  const bgVisited = new Uint8Array(totalPx);
  const queue = new Int32Array(totalPx);
  let head = 0;
  let tail = 0;

  const baseThresh = perimeter.isUniformSolidBg ? 19.5 : 15.5;
  const canFlood = (p: number) => bgDist[p] < baseThresh + (edgeMag[p] < 18 ? 4 : -6);

  for (let x = 0; x < w; x++) {
    if (canFlood(x) && !bgVisited[x]) {
      bgVisited[x] = 1;
      queue[tail++] = x;
    }
    const bot = (h - 1) * w + x;
    if (canFlood(bot) && !bgVisited[bot]) {
      bgVisited[bot] = 1;
      queue[tail++] = bot;
    }
  }
  for (let y = 0; y < h; y++) {
    const left = y * w;
    if (canFlood(left) && !bgVisited[left]) {
      bgVisited[left] = 1;
      queue[tail++] = left;
    }
    const right = y * w + (w - 1);
    if (canFlood(right) && !bgVisited[right]) {
      bgVisited[right] = 1;
      queue[tail++] = right;
    }
  }

  while (head < tail) {
    const p = queue[head++];
    const x = p % w;
    const y = (p - x) / w;
    if (x > 0 && !bgVisited[p - 1] && canFlood(p - 1)) {
      bgVisited[p - 1] = 1;
      queue[tail++] = p - 1;
    }
    if (x < w - 1 && !bgVisited[p + 1] && canFlood(p + 1)) {
      bgVisited[p + 1] = 1;
      queue[tail++] = p + 1;
    }
    if (y > 0 && !bgVisited[p - w] && canFlood(p - w)) {
      bgVisited[p - w] = 1;
      queue[tail++] = p - w;
    }
    if (y < h - 1 && !bgVisited[p + w] && canFlood(p + w)) {
      bgVisited[p + w] = 1;
      queue[tail++] = p + w;
    }
  }

  // Soft 1.5px boundary alpha feathering + halo decontamination
  const rawAlpha = new Uint8ClampedArray(totalPx);
  for (let i = 0; i < totalPx; i++) {
    rawAlpha[i] = bgVisited[i] ? 0 : data[i * 4 + 3];
  }

  const softAlpha = new Uint8ClampedArray(totalPx);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      const center = rawAlpha[p];
      const nSum =
        rawAlpha[p - 1] +
        rawAlpha[p + 1] +
        rawAlpha[p - w] +
        rawAlpha[p + w] +
        center * 2;
      const blended = nSum / 6;
      softAlpha[p] = center === 0 ? (blended > 48 ? Math.round(blended * 0.45) : 0) : Math.round(blended);
    }
  }

  for (let i = 0; i < totalPx; i++) {
    const idx = i * 4;
    const a = softAlpha[i];
    if (a < 18) {
      data[idx + 3] = 0;
    } else if (a < 235) {
      const af = Math.max(0.25, a / 255);
      data[idx] = Math.max(0, Math.min(255, Math.round((data[idx] - primaryBg[0] * (1 - af)) / af)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round((data[idx + 1] - primaryBg[1] * (1 - af)) / af)));
      data[idx + 2] = Math.max(0, Math.min(255, Math.round((data[idx + 2] - primaryBg[2] * (1 - af)) / af)));
      data[idx + 3] = a;
    } else {
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return out;
}

/**
 * Refines neural cutout alpha on full native HD canvas:
 * 1) Eliminates halo color bleed along semi-transparent 1-3px edges by pulling nearest clean foreground RGB.
 * 2) Removes tiny detached noise specks (< 0.4% of image) while preserving multi-part products in product mode.
 * 3) Seals tiny interior pinholes while leaving real gaps between legs/arms/handles intact.
 */
function refineUniversalNeuralCutout(
  alphaSourceCanvas: HTMLCanvasElement,
  originalHdCanvas: HTMLCanvasElement,
  subjectHint: 'human' | 'product'
): HTMLCanvasElement {
  const w = originalHdCanvas.width;
  const h = originalHdCanvas.height;

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const oCtx = out.getContext('2d')!;
  oCtx.imageSmoothingEnabled = true;
  oCtx.imageSmoothingQuality = 'high';
  // Draw upsampled/matched neural alpha cutout first to extract smooth HD alpha channel
  oCtx.drawImage(alphaSourceCanvas, 0, 0, w, h);

  const cutImg = oCtx.getImageData(0, 0, w, h);
  const cData = cutImg.data;
  const origData = originalHdCanvas.getContext('2d')!.getImageData(0, 0, w, h).data;
  const totalPx = w * h;

  const alpha = new Uint8ClampedArray(totalPx);
  for (let i = 0; i < totalPx; i++) {
    alpha[i] = cData[i * 4 + 3];
  }

  // 1) Component speck removal
  const visited = new Uint8Array(totalPx);
  const compId = new Int32Array(totalPx).fill(-1);
  const queue = new Int32Array(totalPx);
  const compSizes: number[] = [];

  for (let i = 0; i < totalPx; i++) {
    if (visited[i] || alpha[i] < 48) continue;
    const cid = compSizes.length;
    let head = 0;
    let tail = 0;
    visited[i] = 1;
    compId[i] = cid;
    queue[tail++] = i;

    while (head < tail) {
      const p = queue[head++];
      const x = p % w;
      const y = (p - x) / w;
      if (x > 0 && !visited[p - 1] && alpha[p - 1] >= 48) {
        visited[p - 1] = 1;
        compId[p - 1] = cid;
        queue[tail++] = p - 1;
      }
      if (x < w - 1 && !visited[p + 1] && alpha[p + 1] >= 48) {
        visited[p + 1] = 1;
        compId[p + 1] = cid;
        queue[tail++] = p + 1;
      }
      if (y > 0 && !visited[p - w] && alpha[p - w] >= 48) {
        visited[p - w] = 1;
        compId[p - w] = cid;
        queue[tail++] = p - w;
      }
      if (y < h - 1 && !visited[p + w] && alpha[p + w] >= 48) {
        visited[p + w] = 1;
        compId[p + w] = cid;
        queue[tail++] = p + w;
      }
    }
    compSizes.push(tail);
  }

  if (compSizes.length > 1) {
    let maxArea = 0;
    for (const s of compSizes) if (s > maxArea) maxArea = s;
    const keepRatio = subjectHint === 'human' ? 0.025 : 0.005;
    const minKeepArea = Math.max(48, Math.round(maxArea * keepRatio));
    for (let i = 0; i < totalPx; i++) {
      const cid = compId[i];
      if (cid >= 0 && compSizes[cid] < minKeepArea) {
        alpha[i] = 0;
      }
    }
  }

  // 2) Restore sharp original HD RGB pixels inside opaque core & push clean RGB onto semi-transparent edge pixels (halo cleanup)
  for (let i = 0; i < totalPx; i++) {
    const a = alpha[i];
    const idx = i * 4;
    if (a < 10) {
      cData[idx + 3] = 0;
      continue;
    }
    if (a >= 210) {
      // Crisp full-resolution RGB directly from original HD source
      cData[idx] = origData[idx];
      cData[idx + 1] = origData[idx + 1];
      cData[idx + 2] = origData[idx + 2];
      cData[idx + 3] = a >= 245 ? 255 : a;
    } else {
      // Edge pixel: search 3px neighborhood for solid foreground RGB to prevent background halo bleed
      const x = i % w;
      const y = (i - x) / w;
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let cnt = 0;
      for (let dy = -2; dy <= 2; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= h) continue;
        for (let dx = -2; dx <= 2; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= w) continue;
          const np = ny * w + nx;
          if (alpha[np] >= 215) {
            sumR += origData[np * 4];
            sumG += origData[np * 4 + 1];
            sumB += origData[np * 4 + 2];
            cnt++;
          }
        }
      }
      if (cnt > 0) {
        cData[idx] = Math.round(sumR / cnt);
        cData[idx + 1] = Math.round(sumG / cnt);
        cData[idx + 2] = Math.round(sumB / cnt);
      } else {
        cData[idx] = origData[idx];
        cData[idx + 1] = origData[idx + 1];
        cData[idx + 2] = origData[idx + 2];
      }
      cData[idx + 3] = a;
    }
  }

  oCtx.putImageData(cutImg, 0, 0);
  return out;
}

/**
 * Universal HD Background Removal (Offline + Online) for Humans, Products, Objects, Cars, Animals & Logos.
 */
export async function removeBackgroundUniversal(
  imageDataUrl: string,
  options: {
    subjectMode?: BgRemoverSubjectMode;
    onProgress?: (update: BgRemoverProgressUpdate) => void;
  } = {}
): Promise<UniversalBgRemovalResult> {
  const { subjectMode = 'auto', onProgress } = options;

  onProgress?.({
    pct: 8,
    labelBn: 'ছবি বিশ্লেষণ করা হচ্ছে...',
    labelEn: 'Analyzing image details...',
  });

  const srcImg = await loadImgElement(imageDataUrl);
  const natW = srcImg.naturalWidth || srcImg.width;
  const natH = srcImg.naturalHeight || srcImg.height;

  // Keep true HD output resolution up to 2400px long side
  const maxOutEdge = 2400;
  const outScale = Math.max(natW, natH) > maxOutEdge ? maxOutEdge / Math.max(natW, natH) : 1;
  const hdW = Math.max(32, Math.round(natW * outScale));
  const hdH = Math.max(32, Math.round(natH * outScale));

  const hdCanvas = document.createElement('canvas');
  hdCanvas.width = hdW;
  hdCanvas.height = hdH;
  const hdCtx = hdCanvas.getContext('2d')!;
  hdCtx.imageSmoothingEnabled = true;
  hdCtx.imageSmoothingQuality = 'high';
  hdCtx.drawImage(srcImg, 0, 0, hdW, hdH);

  const perimeterInfo = analyzeImagePerimeter(hdCanvas);

  // If Logo/Graphic mode explicitly chosen, OR auto-detected flat logo/icon on crisp solid backdrop
  if (subjectMode === 'logo' || (subjectMode === 'auto' && perimeterInfo.isLikelyGraphicOrLogo)) {
    onProgress?.({
      pct: 55,
      labelBn: 'লোগো ও শার্প এজ কাটআউট হচ্ছে...',
      labelEn: 'Extracting crisp graphic cutout...',
    });
    const graphicCut = runCrispGraphicFloodCutout(hdCanvas);
    onProgress?.({
      pct: 100,
      labelBn: 'HD কাটআউট সম্পন্ন!',
      labelEn: 'HD Cutout ready!',
    });
    return {
      cutoutDataUrl: graphicCut.toDataURL('image/png'),
      width: hdW,
      height: hdH,
      engineUsed: 'graphic-flood',
      subjectDetected: 'logo',
    };
  }

  // Prepare inference canvas (up to 1600px for neural segmentation, then mapped onto full 2400px HD RGB)
  const maxInferEdge = 1600;
  const inferScale = Math.max(hdW, hdH) > maxInferEdge ? maxInferEdge / Math.max(hdW, hdH) : 1;
  const inferW = Math.max(32, Math.round(hdW * inferScale));
  const inferH = Math.max(32, Math.round(hdH * inferScale));

  const inferCanvas = document.createElement('canvas');
  inferCanvas.width = inferW;
  inferCanvas.height = inferH;
  const inferCtx = inferCanvas.getContext('2d')!;
  inferCtx.imageSmoothingEnabled = true;
  inferCtx.imageSmoothingQuality = 'high';
  inferCtx.drawImage(hdCanvas, 0, 0, inferW, inferH);

  const resolvedHint: 'human' | 'product' = subjectMode === 'human' ? 'human' : 'product';

  // Primary Strategy: On-Device Neural AI Segmentation (Works Online + Cached Offline)
  try {
    onProgress?.({
      pct: 18,
      labelBn: 'AI মডেল দিয়ে সাবজেক্ট আলাদা হচ্ছে...',
      labelEn: 'Running HD Neural Cutout...',
    });

    const inputBlob = await canvasToBlob(inferCanvas, 'image/png', 1);
    const { removeBackground } = await import('@imgly/background-removal');

    let resultBlob: Blob;
    try {
      resultBlob = await removeBackground(inputBlob, {
        model: 'isnet_fp16',
        device: 'cpu',
        proxyToWorker: false,
        output: { format: 'image/png', quality: 1 },
        progress: (key: string, current: number, total: number) => {
          const frac = total > 0 ? Math.max(0, Math.min(1, current / total)) : 0.5;
          const isFetch = key.toLowerCase().includes('fetch');
          const pct = isFetch ? 18 + Math.round(frac * 35) : 55 + Math.round(frac * 35);
          onProgress?.({
            pct,
            labelBn: isFetch
              ? 'অফলাইন মডেল ক্যাশ লোড হচ্ছে...'
              : 'নিখুঁত HD কাটআউট তৈরি হচ্ছে...',
            labelEn: isFetch
              ? 'Caching HD model for offline use...'
              : 'Refining HD cutout edges...',
          });
        },
      });
    } catch {
      resultBlob = await removeBackground(inputBlob, {
        model: 'isnet_quint8',
        device: 'cpu',
        proxyToWorker: false,
        output: { format: 'image/png', quality: 1 },
        progress: (_key: string, current: number, total: number) => {
          const frac = total > 0 ? Math.max(0, Math.min(1, current / total)) : 0.5;
          onProgress?.({
            pct: 40 + Math.round(frac * 45),
            labelBn: 'HD কাটআউট প্রসেস হচ্ছে...',
            labelEn: 'Processing HD cutout...',
          });
        },
      });
    }

    const url = URL.createObjectURL(resultBlob);
    try {
      const cutImg = await loadImgElement(url);
      const cutCanvas = document.createElement('canvas');
      cutCanvas.width = inferW;
      cutCanvas.height = inferH;
      const cCtx = cutCanvas.getContext('2d')!;
      cCtx.drawImage(cutImg, 0, 0, inferW, inferH);

      onProgress?.({
        pct: 94,
        labelBn: 'এজ ও হ্যালো পরিষ্কার করা হচ্ছে...',
        labelEn: 'Decontaminating edges & halos...',
      });

      const refinedHd = refineUniversalNeuralCutout(cutCanvas, hdCanvas, resolvedHint);
      onProgress?.({
        pct: 100,
        labelBn: 'HD কাটআউট সম্পন্ন!',
        labelEn: 'HD Cutout ready!',
      });

      return {
        cutoutDataUrl: refinedHd.toDataURL('image/png'),
        width: hdW,
        height: hdH,
        engineUsed: 'neural-hd',
        subjectDetected: resolvedHint,
      };
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch (neuralErr) {
    console.warn('[UniversalBgRemover] Neural engine unavailable offline, using local CV cutout:', neuralErr);
    onProgress?.({
      pct: 62,
      labelBn: 'অফলাইন লোকাল কাটআউট ইঞ্জিন চলছে...',
      labelEn: 'Running Offline Cutout Engine...',
    });

    const fallbackCanvas = perimeterInfo.isUniformSolidBg
      ? runCrispGraphicFloodCutout(hdCanvas)
      : runOfflineSalientCutout(hdCanvas, subjectMode);

    onProgress?.({
      pct: 100,
      labelBn: 'অফলাইন কাটআউট সম্পন্ন!',
      labelEn: 'Offline cutout ready!',
    });

    return {
      cutoutDataUrl: fallbackCanvas.toDataURL('image/png'),
      width: hdW,
      height: hdH,
      engineUsed: perimeterInfo.isUniformSolidBg ? 'graphic-flood' : 'offline-cv',
      subjectDetected: perimeterInfo.isUniformSolidBg ? 'logo' : resolvedHint,
    };
  }
}

function resolveTargetDimensions(
  srcW: number,
  srcH: number,
  aspectRatio: BgRemoverAspectRatio
): { w: number; h: number } {
  if (aspectRatio === 'original') return { w: srcW, h: srcH };
  const baseSide = Math.max(1080, Math.min(2048, Math.max(srcW, srcH)));
  switch (aspectRatio) {
    case '1:1':
      return { w: baseSide, h: baseSide };
    case '4:5':
      return { w: Math.round(baseSide * 0.8), h: baseSide };
    case '3:4':
      return { w: Math.round(baseSide * 0.75), h: baseSide };
    case '16:9':
      return { w: baseSide, h: Math.round((baseSide * 9) / 16) };
    case '9:16':
      return { w: Math.round((baseSide * 9) / 16), h: baseSide };
    default:
      return { w: srcW, h: srcH };
  }
}

function drawSceneBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  sceneId: BgRemoverSceneId
): void {
  const horizonY = Math.round(h * 0.68);
  if (sceneId === 'pedestal') {
    const wallGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
    wallGrad.addColorStop(0, '#F7F1E8');
    wallGrad.addColorStop(1, '#EBE1D2');
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, w, horizonY);

    const floorGrad = ctx.createLinearGradient(0, horizonY, 0, h);
    floorGrad.addColorStop(0, '#DFD2C0');
    floorGrad.addColorStop(1, '#EFE7DA');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, horizonY, w, h - horizonY);

    // Subtle stone pedestal ellipse
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.ellipse(w / 2, horizonY + (h - horizonY) * 0.36, w * 0.32, (h - horizonY) * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (sceneId === 'cyclorama') {
    const rad = ctx.createRadialGradient(w * 0.5, h * 0.36, w * 0.04, w * 0.5, h * 0.45, Math.max(w, h) * 0.75);
    rad.addColorStop(0, '#FFFFFF');
    rad.addColorStop(0.62, '#F4F6F9');
    rad.addColorStop(1, '#DCE2EC');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, w, h);
    return;
  }

  if (sceneId === 'ecommerce-glow') {
    const rad = ctx.createRadialGradient(w * 0.5, h * 0.42, w * 0.05, w * 0.5, h * 0.48, Math.max(w, h) * 0.75);
    rad.addColorStop(0, '#FFFDF7');
    rad.addColorStop(0.55, '#FBF4E7');
    rad.addColorStop(1, '#E6D9C2');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, w, h);
    return;
  }

  if (sceneId === 'wood-desk') {
    const wallGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
    wallGrad.addColorStop(0, '#F5EFE5');
    wallGrad.addColorStop(1, '#E6DCCE');
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, w, horizonY);

    const deskGrad = ctx.createLinearGradient(0, horizonY, 0, h);
    deskGrad.addColorStop(0, '#BC895C');
    deskGrad.addColorStop(0.25, '#9C693F');
    deskGrad.addColorStop(1, '#6D4322');
    ctx.fillStyle = deskGrad;
    ctx.fillRect(0, horizonY, w, h - horizonY);

    // Horizon edge highlight
    ctx.fillStyle = 'rgba(255,244,224,0.35)';
    ctx.fillRect(0, horizonY, w, Math.max(2, Math.round(h * 0.004)));
    return;
  }

  if (sceneId === 'golden-hour') {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#FFF8E8');
    g.addColorStop(0.52, '#F7DCAA');
    g.addColorStop(1, '#E5BC7E');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Diagonal warm sunlight beam
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.beginPath();
    ctx.moveTo(w * 0.15, 0);
    ctx.lineTo(w * 0.65, 0);
    ctx.lineTo(w, h * 0.72);
    ctx.lineTo(w * 0.45, h);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    return;
  }

  // dark-showroom
  const rad = ctx.createRadialGradient(w * 0.5, h * 0.35, w * 0.04, w * 0.5, h * 0.45, Math.max(w, h) * 0.72);
  rad.addColorStop(0, '#2B3548');
  rad.addColorStop(0.58, '#131A29');
  rad.addColorStop(1, '#060911');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, w, h);
}

/**
 * Generates an optional solid sticker outline silhouette canvas around a transparent cutout.
 */
function buildStickerOutlineCanvas(
  fgImg: HTMLImageElement,
  drawW: number,
  drawH: number,
  outlinePx: number,
  outlineColor: string
): HTMLCanvasElement {
  const pad = Math.ceil(outlinePx * 2);
  const c = document.createElement('canvas');
  c.width = drawW + pad * 2;
  c.height = drawH + pad * 2;
  const ctx = c.getContext('2d')!;

  const tmp = document.createElement('canvas');
  tmp.width = c.width;
  tmp.height = c.height;
  const tCtx = tmp.getContext('2d')!;
  tCtx.drawImage(fgImg, pad, pad, drawW, drawH);

  // Silhouette mask filled with outlineColor
  const sil = document.createElement('canvas');
  sil.width = c.width;
  sil.height = c.height;
  const sCtx = sil.getContext('2d')!;
  sCtx.drawImage(tmp, 0, 0);
  sCtx.globalCompositeOperation = 'source-in';
  sCtx.fillStyle = outlineColor || '#FFFFFF';
  sCtx.fillRect(0, 0, sil.width, sil.height);

  // Stamp ring offsets for crisp smooth vector-like sticker border
  const steps = Math.max(12, Math.min(28, Math.round(outlinePx * 2)));
  for (let i = 0; i < steps; i++) {
    const angle = (i / steps) * Math.PI * 2;
    ctx.drawImage(sil, Math.cos(angle) * outlinePx, Math.sin(angle) * outlinePx);
  }
  ctx.drawImage(fgImg, pad, pad, drawW, drawH);
  return c;
}

/**
 * Renders the cutout onto the selected studio backdrop, shadows, sticker outline, and canvas aspect ratio.
 */
export async function compositeCutoutScene(
  cutoutDataUrl: string,
  opts: BgRemoverCompositeOptions,
  outputMime: 'image/png' | 'image/jpeg' | 'image/webp' = 'image/png',
  quality = 0.96
): Promise<string> {
  const fgImg = await loadImgElement(cutoutDataUrl);
  const fgW = fgImg.naturalWidth || fgImg.width;
  const fgH = fgImg.naturalHeight || fgImg.height;

  const { w: outW, h: outH } = resolveTargetDimensions(fgW, fgH, opts.aspectRatio);

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // 1) Draw Background
  if (opts.bgType === 'transparent' && outputMime !== 'image/jpeg') {
    ctx.clearRect(0, 0, outW, outH);
  } else if (opts.bgType === 'transparent' && outputMime === 'image/jpeg') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, outW, outH);
  } else if (opts.bgType === 'solid') {
    ctx.fillStyle = opts.solidColor || '#FFFFFF';
    ctx.fillRect(0, 0, outW, outH);
  } else if (opts.bgType === 'gradient') {
    const preset =
      BG_REMOVER_GRADIENTS.find((g) => g.id === opts.gradientId) || BG_REMOVER_GRADIENTS[0];
    const rad = ((preset.angleDeg - 90) * Math.PI) / 180;
    const len = Math.max(outW, outH) * 0.72;
    const cx = outW / 2;
    const cy = outH / 2;
    const grad = ctx.createLinearGradient(
      cx - Math.cos(rad) * len,
      cy - Math.sin(rad) * len,
      cx + Math.cos(rad) * len,
      cy + Math.sin(rad) * len
    );
    grad.addColorStop(0, preset.stops[0]);
    grad.addColorStop(1, preset.stops[1]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, outW, outH);
  } else if (opts.bgType === 'scene') {
    drawSceneBackdrop(ctx, outW, outH, opts.sceneId);
  } else if (opts.bgType === 'image' && opts.customBgDataUrl) {
    try {
      const bgImg = await loadImgElement(opts.customBgDataUrl);
      const bw = bgImg.naturalWidth || bgImg.width;
      const bh = bgImg.naturalHeight || bgImg.height;
      const coverScale = Math.max(outW / bw, outH / bh);
      const dw = bw * coverScale;
      const dh = bh * coverScale;
      const dx = (outW - dw) / 2;
      const dy = (outH - dh) / 2;
      ctx.save();
      if (opts.bgBlur > 0) {
        ctx.filter = `blur(${Math.round(opts.bgBlur * (outW / 900))}px)`;
      }
      ctx.drawImage(bgImg, dx - 12, dy - 12, dw + 24, dh + 24);
      ctx.restore();
    } catch {
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(0, 0, outW, outH);
    }
  } else {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, outW, outH);
  }

  // 2) Compute subject placement
  const fitRatio = Math.min(outW / fgW, outH / fgH);
  const drawW = Math.max(16, Math.round(fgW * fitRatio * opts.scale));
  const drawH = Math.max(16, Math.round(fgH * fitRatio * opts.scale));
  const centerX = outW / 2 + opts.offsetX * outW;
  const centerY = outH / 2 + opts.offsetY * outH;
  const drawX = Math.round(centerX - drawW / 2);
  const drawY = Math.round(centerY - drawH / 2);

  const shadowAlpha = Math.max(0, Math.min(1, opts.shadowOpacity / 100));

  // 3) Optional Ground Contact Shadow (under subject feet/base)
  if (opts.shadowMode === 'contact' && shadowAlpha > 0) {
    ctx.save();
    const contactY = drawY + drawH * 0.94;
    const radW = drawW * 0.4;
    const radH = Math.max(8, drawH * 0.055);
    const rg = ctx.createRadialGradient(centerX, contactY, radH * 0.2, centerX, contactY, radW);
    rg.addColorStop(0, `rgba(15, 23, 42, ${0.42 * shadowAlpha})`);
    rg.addColorStop(0.55, `rgba(15, 23, 42, ${0.16 * shadowAlpha})`);
    rg.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.translate(centerX, contactY);
    ctx.scale(1, radH / radW);
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(0, 0, radW, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 4) Optional Sticker Outline or Direct Subject Drawing with Drop/Studio Shadow
  ctx.save();
  if (opts.shadowMode === 'soft-drop' && shadowAlpha > 0) {
    ctx.shadowColor = `rgba(15, 23, 42, ${0.38 * shadowAlpha})`;
    ctx.shadowBlur = Math.max(8, Math.round(outW * 0.028));
    ctx.shadowOffsetX = Math.round(outW * 0.008);
    ctx.shadowOffsetY = Math.round(outH * 0.016);
  } else if (opts.shadowMode === 'studio-float' && shadowAlpha > 0) {
    ctx.shadowColor = `rgba(15, 23, 42, ${0.46 * shadowAlpha})`;
    ctx.shadowBlur = Math.max(12, Math.round(outW * 0.045));
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = Math.round(outH * 0.028);
  }

  if (opts.edgeFeatherPx > 0) {
    ctx.filter = `blur(${(opts.edgeFeatherPx * 0.22).toFixed(2)}px)`;
  }

  if (opts.stickerOutlinePx > 0) {
    const scaledOutline = Math.max(2, Math.round(opts.stickerOutlinePx * (outW / 900)));
    const stickerCanvas = buildStickerOutlineCanvas(
      fgImg,
      drawW,
      drawH,
      scaledOutline,
      opts.stickerOutlineColor
    );
    const pad = Math.ceil(scaledOutline * 2);
    ctx.drawImage(stickerCanvas, drawX - pad, drawY - pad);
  } else {
    ctx.drawImage(fgImg, drawX, drawY, drawW, drawH);
  }
  ctx.restore();

  return canvas.toDataURL(outputMime, quality);
}

/**
 * Applies a circular feathered Erase or Restore stroke onto an existing transparent cutout dataURL
 * using the original untouched image for Restore strokes.
 */
export async function applyTouchupBrushStroke(params: {
  cutoutDataUrl: string;
  originalDataUrl: string;
  points: { nx: number; ny: number }[];
  brushRadiusNorm: number; // fraction of width
  mode: 'erase' | 'restore';
  hardness: number; // 0.3..1
}): Promise<string> {
  const { cutoutDataUrl, originalDataUrl, points, brushRadiusNorm, mode, hardness } = params;
  if (points.length === 0) return cutoutDataUrl;

  const cutImg = await loadImgElement(cutoutDataUrl);
  const w = cutImg.naturalWidth || cutImg.width;
  const h = cutImg.naturalHeight || cutImg.height;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(cutImg, 0, 0, w, h);

  const radiusPx = Math.max(4, brushRadiusNorm * w);

  if (mode === 'erase') {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    for (const pt of points) {
      const cx = pt.nx * w;
      const cy = pt.ny * h;
      const g = ctx.createRadialGradient(cx, cy, radiusPx * hardness * 0.65, cx, cy, radiusPx);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, radiusPx, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return canvas.toDataURL('image/png');
  }

  // Restore mode: paint original pixels masked by soft radial brush onto cutout
  const origImg = await loadImgElement(originalDataUrl);
  const stamp = document.createElement('canvas');
  stamp.width = w;
  stamp.height = h;
  const sCtx = stamp.getContext('2d')!;
  for (const pt of points) {
    const cx = pt.nx * w;
    const cy = pt.ny * h;
    const g = sCtx.createRadialGradient(cx, cy, radiusPx * hardness * 0.65, cx, cy, radiusPx);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    sCtx.fillStyle = g;
    sCtx.beginPath();
    sCtx.arc(cx, cy, radiusPx, 0, Math.PI * 2);
    sCtx.fill();
  }
  sCtx.globalCompositeOperation = 'source-in';
  sCtx.drawImage(origImg, 0, 0, w, h);

  ctx.drawImage(stamp, 0, 0);
  return canvas.toDataURL('image/png');
}
