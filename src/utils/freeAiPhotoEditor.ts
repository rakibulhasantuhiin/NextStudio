import { AiBgPresetId, AiPhotoSizeId } from '../types';
import {
  AiProgressUpdate,
  compositeCutoutWithBackdrop,
  enhanceStudioPortrait4k,
  generateFreeAiCouplePassport,
  generateFreeAiSinglePassport,
} from './freeAiPassportStudio';

export interface FreeAiPhotoEditParams {
  imageDataUrl: string;
  dualImageDataUrl?: string;
  photoSize: AiPhotoSizeId;
  bgColor: AiBgPresetId;
  customBgHex?: string;
  outfitStyle: string;
  instructions: string[];
  onProgress?: (update: AiProgressUpdate) => void;
}

export interface PortraitLandmarks {
  faceCenterX: number;
  eyeLineY: number;
  chinY: number;
  shoulderTopY: number;
  shoulderWidthRatio: number;
  headTiltDeg: number;
  brightnessOffset: number;
}

const SIZE_CANVAS_MAP: Record<AiPhotoSizeId, { width: number; height: number }> = {
  passport: { width: 1050, height: 1350 }, // 35:45
  dual: { width: 1500, height: 1200 }, // 50:40
  epass: { width: 1080, height: 1320 }, // 45:55
  visa: { width: 1200, height: 1200 }, // 1:1
  birth: { width: 800, height: 1000 }, // 20:25
};

const BG_HEX_MAP: Record<Exclude<AiBgPresetId, 'none' | 'custom'>, string> = {
  white: '#FFFFFF',
  'classic-blue': '#1877F2',
  'sky-blue': '#0EA5E9',
  gray: '#9CA3AF',
  'royal-blue': '#2563EB',
  teal: '#0D9488',
  cream: '#FEF3C7',
};

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load portrait image.'));
    img.src = src;
  });
}

async function dataUrlToFile(dataUrl: string, name = 'portrait.png'): Promise<File> {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  return new File([blob], name, { type: blob.type || 'image/png' });
}

/**
 * Optional free-tier Gemini 4 Hydrogen landmark detection.
 * Safely returns null if offline or no key is set so processing never blocks.
 */
async function tryFreeGeminiLandmarks(
  imageDataUrl: string
): Promise<PortraitLandmarks | null> {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8500);
    const resp = await fetch('/api/analyze-portrait', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageDataUrl }),
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (!resp.ok) return null;
    const data = (await resp.json().catch(() => null)) as {
      landmarks?: Partial<PortraitLandmarks>;
    } | null;
    const lm = data?.landmarks;
    if (!lm || typeof lm.chinY !== 'number') return null;
    return {
      faceCenterX: clamp(Number(lm.faceCenterX ?? 0.5), 0.25, 0.75),
      eyeLineY: clamp(Number(lm.eyeLineY ?? 0.34), 0.15, 0.55),
      chinY: clamp(Number(lm.chinY ?? 0.57), 0.35, 0.78),
      shoulderTopY: clamp(Number(lm.shoulderTopY ?? 0.65), 0.45, 0.85),
      shoulderWidthRatio: clamp(Number(lm.shoulderWidthRatio ?? 0.68), 0.35, 0.98),
      headTiltDeg: clamp(Number(lm.headTiltDeg ?? 0), -14, 14),
      brightnessOffset: clamp(Number(lm.brightnessOffset ?? 0), -20, 30),
    };
  } catch {
    return null;
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Estimates neck / shoulder / head bounds from an upright studio image or transparent cutout.
 */
function estimateBodyAnchors(
  canvas: HTMLCanvasElement,
  landmarks: PortraitLandmarks | null
): {
  centerX: number;
  chinY: number;
  shoulderY: number;
  shoulderW: number;
} {
  const w = canvas.width;
  const h = canvas.height;
  if (landmarks) {
    return {
      centerX: landmarks.faceCenterX * w,
      chinY: landmarks.chinY * h,
      shoulderY: Math.max(landmarks.chinY * h + h * 0.04, landmarks.shoulderTopY * h),
      shoulderW: Math.max(w * 0.55, landmarks.shoulderWidthRatio * w),
    };
  }

  // Fallback silhouette scan on lower torso region
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.getImageData(0, 0, w, h).data;
    let minAlphaX = w;
    let maxAlphaX = 0;
    let foundTorso = false;
    const yScan = Math.round(h * 0.78);
    for (let x = 0; x < w; x++) {
      if (img[(yScan * w + x) * 4 + 3] > 140) {
        if (x < minAlphaX) minAlphaX = x;
        if (x > maxAlphaX) maxAlphaX = x;
        foundTorso = true;
      }
    }
    if (foundTorso && maxAlphaX - minAlphaX > w * 0.28) {
      return {
        centerX: (minAlphaX + maxAlphaX) / 2,
        chinY: h * 0.56,
        shoulderY: h * 0.64,
        shoulderW: Math.max(w * 0.62, maxAlphaX - minAlphaX),
      };
    }
  }

  return {
    centerX: w * 0.5,
    chinY: h * 0.56,
    shoulderY: h * 0.64,
    shoulderW: w * 0.74,
  };
}

/**
 * Tailors a crisp high-resolution formal studio outfit / collar directly onto the lower torso
 * using realistic fabric gradients, collar lapels, tie/placket detail, and natural neck opening
 * so the subject's real face & neck stay intact inside the neckline.
 */
function drawStudioOutfitOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  outfitStyle: string,
  anchors: { centerX: number; chinY: number; shoulderY: number; shoulderW: number }
): void {
  if (!outfitStyle || outfitStyle === 'none') return;

  const cx = anchors.centerX;
  const neckY = anchors.chinY + h * 0.032;
  const shY = Math.max(neckY + h * 0.025, anchors.shoulderY);
  const sw = Math.max(w * 0.72, anchors.shoulderW * 1.12);
  const leftShX = cx - sw * 0.52;
  const rightShX = cx + sw * 0.52;
  const neckHalf = sw * 0.16;

  ctx.save();

  const drawJacketBase = (coatColorTop: string, coatColorBot: string, strokeColor: string) => {
    const grad = ctx.createLinearGradient(cx, shY, cx, h);
    grad.addColorStop(0, coatColorTop);
    grad.addColorStop(1, coatColorBot);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx - neckHalf * 0.95, neckY);
    ctx.quadraticCurveTo(cx - sw * 0.3, shY - h * 0.015, leftShX, shY + h * 0.06);
    ctx.lineTo(Math.min(0, leftShX - w * 0.12), h + 4);
    ctx.lineTo(Math.max(w, rightShX + w * 0.12), h + 4);
    ctx.lineTo(rightShX, shY + h * 0.06);
    ctx.quadraticCurveTo(cx + sw * 0.3, shY - h * 0.015, cx + neckHalf * 0.95, neckY);
    // Cut open V neckline to reveal real neck skin smoothly
    ctx.lineTo(cx, neckY + h * 0.21);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = Math.max(1.5, w * 0.0025);
    ctx.stroke();
  };

  const drawWhiteShirtV = (withTieColor?: string) => {
    // Crisp white inner dress shirt triangle below real neck
    const vTopY = neckY + h * 0.035;
    const vBotY = neckY + h * 0.24;
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.moveTo(cx - neckHalf * 0.9, neckY + h * 0.01);
    ctx.quadraticCurveTo(cx, vTopY + h * 0.035, cx + neckHalf * 0.9, neckY + h * 0.01);
    ctx.lineTo(cx + neckHalf * 0.55, vBotY);
    ctx.lineTo(cx, vBotY + h * 0.03);
    ctx.lineTo(cx - neckHalf * 0.55, vBotY);
    ctx.closePath();
    ctx.fill();

    // Subtle collar wings
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = Math.max(1.2, w * 0.002);
    ctx.beginPath();
    ctx.moveTo(cx - neckHalf * 0.92, neckY + h * 0.008);
    ctx.lineTo(cx - neckHalf * 0.2, neckY + h * 0.068);
    ctx.lineTo(cx - neckHalf * 0.6, neckY + h * 0.092);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx + neckHalf * 0.92, neckY + h * 0.008);
    ctx.lineTo(cx + neckHalf * 0.2, neckY + h * 0.068);
    ctx.lineTo(cx + neckHalf * 0.6, neckY + h * 0.092);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (withTieColor) {
      const tGrad = ctx.createLinearGradient(cx, neckY + h * 0.05, cx, vBotY);
      tGrad.addColorStop(0, withTieColor);
      tGrad.addColorStop(1, '#0F172A');
      ctx.fillStyle = tGrad;
      // Tie knot
      ctx.beginPath();
      ctx.moveTo(cx - neckHalf * 0.22, neckY + h * 0.052);
      ctx.lineTo(cx + neckHalf * 0.22, neckY + h * 0.052);
      ctx.lineTo(cx + neckHalf * 0.14, neckY + h * 0.095);
      ctx.lineTo(cx - neckHalf * 0.14, neckY + h * 0.095);
      ctx.closePath();
      ctx.fill();
      // Tie blade
      ctx.beginPath();
      ctx.moveTo(cx - neckHalf * 0.12, neckY + h * 0.095);
      ctx.lineTo(cx + neckHalf * 0.12, neckY + h * 0.095);
      ctx.lineTo(cx + neckHalf * 0.22, vBotY);
      ctx.lineTo(cx, vBotY + h * 0.035);
      ctx.lineTo(cx - neckHalf * 0.22, vBotY);
      ctx.closePath();
      ctx.fill();
    }
  };

  const drawLapels = (lapelColor: string, edgeColor: string) => {
    const vBotY = neckY + h * 0.225;
    ctx.fillStyle = lapelColor;
    ctx.strokeStyle = edgeColor;
    ctx.lineWidth = Math.max(1.2, w * 0.0022);

    // Left lapel
    ctx.beginPath();
    ctx.moveTo(cx - neckHalf * 0.94, neckY);
    ctx.lineTo(cx - neckHalf * 1.55, neckY + h * 0.09);
    ctx.lineTo(cx - neckHalf * 1.15, neckY + h * 0.115);
    ctx.lineTo(cx - neckHalf * 1.42, neckY + h * 0.14);
    ctx.lineTo(cx, vBotY);
    ctx.lineTo(cx - neckHalf * 0.72, neckY + h * 0.06);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Right lapel
    ctx.beginPath();
    ctx.moveTo(cx + neckHalf * 0.94, neckY);
    ctx.lineTo(cx + neckHalf * 1.55, neckY + h * 0.09);
    ctx.lineTo(cx + neckHalf * 1.15, neckY + h * 0.115);
    ctx.lineTo(cx + neckHalf * 1.42, neckY + h * 0.14);
    ctx.lineTo(cx, vBotY);
    ctx.lineTo(cx + neckHalf * 0.72, neckY + h * 0.06);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  };

  const drawFullShirtOrTop = (
    topColor: string,
    botColor: string,
    strokeColor: string,
    style: 'collared' | 'crew' | 'panjabi' | 'saree' | 'hijab'
  ) => {
    const grad = ctx.createLinearGradient(cx, shY, cx, h);
    grad.addColorStop(0, topColor);
    grad.addColorStop(1, botColor);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx - neckHalf * 0.92, neckY + h * 0.008);
    ctx.quadraticCurveTo(cx, neckY + h * 0.068, cx + neckHalf * 0.92, neckY + h * 0.008);
    ctx.quadraticCurveTo(cx + sw * 0.3, shY - h * 0.01, rightShX, shY + h * 0.06);
    ctx.lineTo(Math.max(w, rightShX + w * 0.12), h + 4);
    ctx.lineTo(Math.min(0, leftShX - w * 0.12), h + 4);
    ctx.lineTo(leftShX, shY + h * 0.06);
    ctx.quadraticCurveTo(cx - sw * 0.3, shY - h * 0.01, cx - neckHalf * 0.92, neckY + h * 0.008);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = Math.max(1.4, w * 0.0022);
    ctx.stroke();

    if (style === 'collared') {
      // Placket + collar flaps
      ctx.fillStyle = topColor;
      ctx.beginPath();
      ctx.moveTo(cx - neckHalf * 0.94, neckY + h * 0.004);
      ctx.lineTo(cx - neckHalf * 0.18, neckY + h * 0.065);
      ctx.lineTo(cx - neckHalf * 0.72, neckY + h * 0.095);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(cx + neckHalf * 0.94, neckY + h * 0.004);
      ctx.lineTo(cx + neckHalf * 0.18, neckY + h * 0.065);
      ctx.lineTo(cx + neckHalf * 0.72, neckY + h * 0.095);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(cx, neckY + h * 0.065);
      ctx.lineTo(cx, h);
      ctx.stroke();
    } else if (style === 'panjabi') {
      // Mandarin collar & center placket
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(cx - neckHalf * 0.14, neckY + h * 0.052, neckHalf * 0.28, h * 0.2);
      ctx.strokeRect(cx - neckHalf * 0.14, neckY + h * 0.052, neckHalf * 0.28, h * 0.2);
      for (let b = 0; b < 3; b++) {
        ctx.beginPath();
        ctx.arc(cx, neckY + h * (0.09 + b * 0.05), w * 0.0055, 0, Math.PI * 2);
        ctx.fillStyle = '#CBD5E1';
        ctx.fill();
      }
    } else if (style === 'saree') {
      // Diagonal traditional gold-trimmed saree pallu across shoulder
      const pGrad = ctx.createLinearGradient(leftShX, shY, cx + sw * 0.25, h);
      pGrad.addColorStop(0, '#991B1B');
      pGrad.addColorStop(1, '#7F1D1D');
      ctx.fillStyle = pGrad;
      ctx.beginPath();
      ctx.moveTo(cx - sw * 0.48, shY);
      ctx.lineTo(cx - sw * 0.18, neckY + h * 0.015);
      ctx.lineTo(cx + sw * 0.45, h);
      ctx.lineTo(cx - sw * 0.05, h);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = Math.max(4, w * 0.012);
      ctx.beginPath();
      ctx.moveTo(cx - sw * 0.19, neckY + h * 0.018);
      ctx.lineTo(cx + sw * 0.44, h);
      ctx.stroke();
    } else if (style === 'hijab') {
      // Draped hijab chest shawl wrap below chin
      const drapeGrad = ctx.createLinearGradient(cx, neckY, cx, h);
      drapeGrad.addColorStop(0, topColor);
      drapeGrad.addColorStop(1, botColor);
      ctx.fillStyle = drapeGrad;
      ctx.beginPath();
      ctx.moveTo(cx - neckHalf * 1.45, neckY - h * 0.04);
      ctx.quadraticCurveTo(cx, neckY + h * 0.09, cx + neckHalf * 1.45, neckY - h * 0.04);
      ctx.quadraticCurveTo(cx + sw * 0.38, shY + h * 0.08, rightShX, h);
      ctx.lineTo(leftShX, h);
      ctx.quadraticCurveTo(cx - sw * 0.38, shY + h * 0.08, cx - neckHalf * 1.45, neckY - h * 0.04);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = strokeColor;
      ctx.stroke();
    }
  };

  switch (outfitStyle) {
    case 'white-shirt':
      drawFullShirtOrTop('#FFFFFF', '#E2E8F0', '#CBD5E1', 'collared');
      break;
    case 'navy-polo':
      drawFullShirtOrTop('#1E293B', '#0F172A', '#334155', 'collared');
      break;
    case 'navy-suit-tie':
      drawWhiteShirtV('#DC2626');
      drawJacketBase('#1E3A5F', '#0F223D', '#0B172A');
      drawLapels('#1E3A5F', '#0F172A');
      break;
    case 'black-suit-tie':
      drawWhiteShirtV('#1D4ED8');
      drawJacketBase('#1F2937', '#090D16', '#030712');
      drawLapels('#18181B', '#030712');
      break;
    case 'maroon-saree':
      drawFullShirtOrTop('#991B1B', '#7F1D1D', '#B45309', 'saree');
      break;
    case 'maroon-hijab':
      drawFullShirtOrTop('#881337', '#4C0519', '#9F1239', 'hijab');
      break;
    case 'white-panjabi':
      drawFullShirtOrTop('#FFFFFF', '#E2E8F0', '#CBD5E1', 'panjabi');
      break;
    case 'red-dress':
      drawFullShirtOrTop('#B91C1C', '#7F1D1D', '#991B1B', 'collared');
      break;
    case 'blue-tshirt':
      drawFullShirtOrTop('#2563EB', '#1D4ED8', '#1E40AF', 'crew');
      break;
    case 'sky-hijab':
      drawFullShirtOrTop('#38BDF8', '#0284C7', '#0369A1', 'hijab');
      break;
    case 'black-abaya':
      drawFullShirtOrTop('#1E293B', '#090D16', '#030712', 'hijab');
      break;
    case 'purple-blazer':
      drawWhiteShirtV();
      drawJacketBase('#7C3AED', '#4C1D95', '#5B21B6');
      drawLapels('#6D28D9', '#4C1D95');
      break;
    case 'indigo-jacket':
      drawFullShirtOrTop('#4F46E5', '#312E81', '#3730A3', 'collared');
      break;
    case 'denim-jacket':
      drawFullShirtOrTop('#3B82F6', '#1D4ED8', '#1E40AF', 'collared');
      break;
    default:
      break;
  }

  ctx.restore();
}

/**
 * Applies Free Retouching filters (beautify, smooth-skin, remove-oil, brighten, studio-lighting)
 * cleanly onto the final canvas without washing out real identity.
 */
function applyStudioRetouchPass(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  instructions: string[],
  brightnessOffset = 0
): void {
  const hasSmooth = instructions.includes('smooth-skin') || instructions.includes('beautify');
  const hasBrighten = instructions.includes('brighten') || instructions.includes('studio-lighting');
  const hasMatteOil = instructions.includes('remove-oil');
  const hasCrisp = instructions.includes('crisp-dress');

  if (!hasSmooth && !hasBrighten && !hasMatteOil && !hasCrisp && Math.abs(brightnessOffset) < 2) {
    return;
  }

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  const lift = (hasBrighten ? 11 : 0) + brightnessOffset * 0.45;
  const contrastMul = hasCrisp ? 1.07 : hasSmooth ? 1.03 : 1.0;

  for (let i = 0; i < d.length; i += 4) {
    let r = d[i];
    let g = d[i + 1];
    let b = d[i + 2];

    if (lift !== 0) {
      // Midtone curve lift (preserves blacks & avoids blowing whites)
      const lum = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
      const weight = 4 * lum * (1 - lum) + 0.25;
      r = clamp(r + lift * weight, 0, 255);
      g = clamp(g + lift * weight, 0, 255);
      b = clamp(b + lift * weight, 0, 255);
    }

    if (hasMatteOil) {
      // Softly compress harsh specular highlights on skin tones
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      if (r > 215 && g > 185 && maxC - minC > 12) {
        r = 215 + (r - 215) * 0.55;
        g = 185 + (g - 185) * 0.65;
      }
    }

    if (contrastMul !== 1.0) {
      r = clamp((r - 128) * contrastMul + 128, 0, 255);
      g = clamp((g - 128) * contrastMul + 128, 0, 255);
      b = clamp((b - 128) * contrastMul + 128, 0, 255);
    }

    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
  }

  ctx.putImageData(imgData, 0, 0);
}

/**
 * Main 100% Free AI Studio Photo Editor Pipeline (Zero Paid API Key Required).
 */
export async function runFreeAiPhotoEditor(
  params: FreeAiPhotoEditParams
): Promise<{ imageDataUrl: string; modelLabel: string }> {
  const {
    imageDataUrl,
    dualImageDataUrl,
    photoSize,
    bgColor,
    customBgHex,
    outfitStyle,
    instructions,
    onProgress,
  } = params;

  const targetDims = SIZE_CANVAS_MAP[photoSize] || SIZE_CANVAS_MAP.passport;
  const wantEnhance =
    instructions.includes('beautify') ||
    instructions.includes('studio-lighting') ||
    instructions.includes('brighten') ||
    instructions.includes('smooth-skin');
  const intensity = instructions.includes('studio-lighting') ? 'strong' : 'normal';

  const resolvedHex =
    bgColor === 'custom'
      ? customBgHex || '#1877F2'
      : bgColor === 'none'
      ? undefined
      : BG_HEX_MAP[bgColor];

  onProgress?.({
    percent: 10,
    labelBn: 'ছবি বিশ্লেষণ করা হচ্ছে...',
    labelEn: 'Analyzing portrait geometry...',
  });

  // Dual Couple Mode (100% Free Local Neural Cutout + Side-by-Side Alignment)
  if ((photoSize === 'dual' || Boolean(dualImageDataUrl)) && dualImageDataUrl) {
    const boyFile = await dataUrlToFile(imageDataUrl, 'person1.png');
    const girlFile = await dataUrlToFile(dualImageDataUrl, 'person2.png');

    if (bgColor === 'none') {
      onProgress?.({
        percent: 55,
        labelBn: 'কাপল ফ্রেম সাজানো হচ্ছে...',
        labelEn: 'Framing dual couple portrait...',
      });
      const [img1, img2] = await Promise.all([
        loadHtmlImage(imageDataUrl),
        loadHtmlImage(dualImageDataUrl),
      ]);
      const canvas = document.createElement('canvas');
      canvas.width = SIZE_CANVAS_MAP.dual.width;
      canvas.height = SIZE_CANVAS_MAP.dual.height;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const drawHalf = (img: HTMLImageElement, dx: number, halfW: number) => {
        const scale = Math.max(halfW / img.naturalWidth, canvas.height / img.naturalHeight);
        const dw = img.naturalWidth * scale;
        const dh = img.naturalHeight * scale;
        ctx.save();
        ctx.beginPath();
        ctx.rect(dx, 0, halfW, canvas.height);
        ctx.clip();
        ctx.drawImage(img, dx + (halfW - dw) / 2, (canvas.height - dh) / 2, dw, dh);
        ctx.restore();
      };
      drawHalf(img1, 0, canvas.width / 2);
      drawHalf(img2, canvas.width / 2, canvas.width / 2);
      applyStudioRetouchPass(ctx, canvas.width, canvas.height, instructions);
      return { imageDataUrl: canvas.toDataURL('image/png', 0.96), modelLabel: 'Free AI Studio' };
    }

    const res = await generateFreeAiCouplePassport(
      boyFile,
      girlFile,
      bgColor === 'white' ? 'white' : 'custom',
      onProgress,
      {
        customBgColor: resolvedHex,
        enableStudioEnhance: wantEnhance,
        enhanceIntensity: intensity,
      }
    );

    const coupleCanvas = document.createElement('canvas');
    coupleCanvas.width = SIZE_CANVAS_MAP.dual.width;
    coupleCanvas.height = SIZE_CANVAS_MAP.dual.height;
    const cctx = coupleCanvas.getContext('2d')!;
    const outImg = await loadHtmlImage(res.studioDataUrl);
    cctx.drawImage(outImg, 0, 0, coupleCanvas.width, coupleCanvas.height);
    applyStudioRetouchPass(cctx, coupleCanvas.width, coupleCanvas.height, instructions);

    return {
      imageDataUrl: coupleCanvas.toDataURL('image/png', 0.96),
      modelLabel: 'Free AI Studio + Neural Cutout',
    };
  }

  // Single Portrait Mode: Fire optional free-tier Gemini 4 Hydrogen landmarks in parallel!
  const landmarksPromise = tryFreeGeminiLandmarks(imageDataUrl);
  const srcFile = await dataUrlToFile(imageDataUrl, 'portrait.png');

  let baseCanvas = document.createElement('canvas');
  baseCanvas.width = targetDims.width;
  baseCanvas.height = targetDims.height;
  const bctx = baseCanvas.getContext('2d')!;
  bctx.imageSmoothingEnabled = true;
  bctx.imageSmoothingQuality = 'high';

  let activeCutoutImg: HTMLImageElement | null = null;
  let modelLabel = 'Free AI Studio';

  if (bgColor === 'none') {
    onProgress?.({
      percent: 45,
      labelBn: 'স্টুডিও ফ্রেমিং ও কালার ব্যালেন্স হচ্ছে...',
      labelEn: 'Framing & balancing studio tones...',
    });
    const rawImg = await loadHtmlImage(imageDataUrl);
    const enhancedSrc = wantEnhance
      ? await enhanceStudioPortrait4k(imageDataUrl, intensity)
      : imageDataUrl;
    const readyImg = await loadHtmlImage(enhancedSrc);
    const scale = Math.max(
      targetDims.width / Math.max(1, readyImg.naturalWidth || rawImg.naturalWidth),
      targetDims.height / Math.max(1, readyImg.naturalHeight || rawImg.naturalHeight)
    );
    const dw = readyImg.naturalWidth * scale;
    const dh = readyImg.naturalHeight * scale;
    bctx.fillStyle = '#ffffff';
    bctx.fillRect(0, 0, targetDims.width, targetDims.height);
    bctx.drawImage(readyImg, (targetDims.width - dw) / 2, (targetDims.height - dh) * 0.35, dw, dh);
  } else {
    const cutoutRes = await generateFreeAiSinglePassport(
      srcFile,
      bgColor === 'white' ? 'white' : 'custom',
      onProgress,
      {
        customBgColor: resolvedHex,
        enableStudioEnhance: wantEnhance,
        enhanceIntensity: intensity,
        preserveExactCrop: false,
      }
    );
    const compositedUrl = await compositeCutoutWithBackdrop(
      cutoutRes.cutoutDataUrl,
      bgColor === 'white' ? 'white' : 'custom',
      resolvedHex
    );
    activeCutoutImg = await loadHtmlImage(cutoutRes.cutoutDataUrl);
    const compImg = await loadHtmlImage(compositedUrl);
    const scale = Math.max(
      targetDims.width / Math.max(1, compImg.naturalWidth),
      targetDims.height / Math.max(1, compImg.naturalHeight)
    );
    const dw = compImg.naturalWidth * scale;
    const dh = compImg.naturalHeight * scale;
    bctx.fillStyle = resolvedHex || '#1877F2';
    bctx.fillRect(0, 0, targetDims.width, targetDims.height);
    bctx.drawImage(compImg, (targetDims.width - dw) / 2, (targetDims.height - dh) * 0.32, dw, dh);
    modelLabel = 'Free AI Studio + Neural Cutout';
  }

  const landmarks = await landmarksPromise;
  if (landmarks) {
    modelLabel += ' + Gemini 4 Free';
  }

  // Fit Outfit Style cleanly onto neck/shoulders if user chose one
  if (outfitStyle && outfitStyle !== 'none') {
    onProgress?.({
      percent: 88,
      labelBn: 'পোশাক স্টাইল যুক্ত হচ্ছে...',
      labelEn: 'Tailoring selected outfit style...',
    });

    const scanCanvas = document.createElement('canvas');
    scanCanvas.width = targetDims.width;
    scanCanvas.height = targetDims.height;
    const sctx = scanCanvas.getContext('2d')!;
    if (activeCutoutImg) {
      const scale = Math.max(
        targetDims.width / Math.max(1, activeCutoutImg.naturalWidth),
        targetDims.height / Math.max(1, activeCutoutImg.naturalHeight)
      );
      const dw = activeCutoutImg.naturalWidth * scale;
      const dh = activeCutoutImg.naturalHeight * scale;
      sctx.drawImage(
        activeCutoutImg,
        (targetDims.width - dw) / 2,
        (targetDims.height - dh) * 0.32,
        dw,
        dh
      );
    } else {
      sctx.drawImage(baseCanvas, 0, 0);
    }
    const anchors = estimateBodyAnchors(scanCanvas, landmarks);
    drawStudioOutfitOverlay(bctx, targetDims.width, targetDims.height, outfitStyle, anchors);
  }

  applyStudioRetouchPass(
    bctx,
    targetDims.width,
    targetDims.height,
    instructions,
    landmarks?.brightnessOffset || 0
  );

  onProgress?.({
    percent: 100,
    labelBn: 'সম্পন্ন হয়েছে!',
    labelEn: 'Studio photo ready!',
  });

  return {
    imageDataUrl: baseCanvas.toDataURL('image/png', 0.96),
    modelLabel,
  };
}
