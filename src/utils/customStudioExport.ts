import { toCanvas } from 'html-to-image';
import jsPDF from 'jspdf';
import {
  CustomCanvasElement,
  CustomDownloadSettings,
  CustomPage,
  CustomStudioState,
} from '../types';

const DOWNLOAD_PREFS_STORAGE_KEY = 'nextstudio_custom_download_prefs_v1';

export const DEFAULT_CUSTOM_DOWNLOAD_SETTINGS: CustomDownloadSettings = {
  fileType: 'png',
  scaleMultiplier: 1,
  qualityMode: 'high',
  limitSizeValue: 500,
  limitSizeUnit: 'KB',
  transparentBg: false,
  saveSettings: false,
  pageScope: 'all',
  customPagesInput: '',
};

export function loadSavedCustomDownloadSettings(): CustomDownloadSettings {
  try {
    const raw = localStorage.getItem(DOWNLOAD_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_CUSTOM_DOWNLOAD_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<CustomDownloadSettings>;
    return {
      ...DEFAULT_CUSTOM_DOWNLOAD_SETTINGS,
      ...parsed,
      saveSettings: Boolean(parsed.saveSettings),
    };
  } catch {
    return DEFAULT_CUSTOM_DOWNLOAD_SETTINGS;
  }
}

export function persistCustomDownloadSettings(settings: CustomDownloadSettings): void {
  try {
    if (settings.saveSettings) {
      localStorage.setItem(DOWNLOAD_PREFS_STORAGE_KEY, JSON.stringify(settings));
    } else {
      localStorage.removeItem(DOWNLOAD_PREFS_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function parseCustomPageSpec(spec: string, totalPages: number): number[] {
  if (totalPages <= 0) return [0];
  const tokens = spec
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
  const picked = new Set<number>();

  for (const tok of tokens) {
    if (tok.includes('-')) {
      const [aRaw, bRaw] = tok.split('-');
      const a = parseInt(aRaw, 10);
      const b = parseInt(bRaw, 10);
      if (!Number.isNaN(a) && !Number.isNaN(b)) {
        const start = Math.max(1, Math.min(a, b));
        const end = Math.min(totalPages, Math.max(a, b));
        for (let p = start; p <= end; p++) {
          picked.add(p - 1);
        }
      }
    } else {
      const n = parseInt(tok, 10);
      if (!Number.isNaN(n) && n >= 1 && n <= totalPages) {
        picked.add(n - 1);
      }
    }
  }

  if (picked.size === 0) return [0];
  return Array.from(picked).sort((x, y) => x - y);
}

export function resolveTargetPageIndexes(
  settings: CustomDownloadSettings,
  totalVisiblePages: number,
  activeVisibleIndex: number
): number[] {
  if (totalVisiblePages <= 0) return [0];
  if (settings.pageScope === 'current') {
    const idx = Math.max(0, Math.min(totalVisiblePages - 1, activeVisibleIndex));
    return [idx];
  }
  if (settings.pageScope === 'custom') {
    return parseCustomPageSpec(settings.customPagesInput, totalVisiblePages);
  }
  return Array.from({ length: totalVisiblePages }, (_, i) => i);
}

function waitPaintFrame(ms = 60): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => window.setTimeout(resolve, ms));
    } else {
      window.setTimeout(resolve, ms);
    }
  });
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime: string,
  quality?: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('Failed to encode canvas blob'));
      },
      mime,
      quality
    );
  });
}

function downscaleCanvas(src: HTMLCanvasElement, factor: number): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = Math.max(16, Math.round(src.width * factor));
  out.height = Math.max(16, Math.round(src.height * factor));
  const ctx = out.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, 0, 0, out.width, out.height);
  }
  return out;
}

async function capturePageCanvas(
  pageNode: HTMLElement,
  pixelRatio: number,
  transparentBg: boolean
): Promise<HTMLCanvasElement> {
  await waitPaintFrame();
  const prevBg = pageNode.style.background;
  const prevBgCol = pageNode.style.backgroundColor;
  if (transparentBg) {
    pageNode.style.background = 'transparent';
    pageNode.style.backgroundColor = 'transparent';
  }
  try {
    return await toCanvas(pageNode, {
      pixelRatio: Math.max(0.25, pixelRatio),
      backgroundColor: transparentBg ? undefined : '#ffffff',
      cacheBust: true,
      skipFonts: typeof navigator !== 'undefined' && !navigator.onLine,
    });
  } finally {
    if (transparentBg) {
      pageNode.style.background = prevBg;
      pageNode.style.backgroundColor = prevBgCol;
    }
  }
}

async function encodeCanvasWithQualitySettings(
  canvas: HTMLCanvasElement,
  mime: 'image/png' | 'image/jpeg' | 'image/webp',
  settings: CustomDownloadSettings
): Promise<Blob> {
  if (settings.qualityMode === 'compress') {
    const q = mime === 'image/png' ? undefined : 0.72;
    return canvasToBlob(canvas, mime, q);
  }

  if (settings.qualityMode === 'limit') {
    const maxBytes = Math.max(
      4096,
      Math.round(
        settings.limitSizeValue *
          (settings.limitSizeUnit === 'MB' ? 1024 * 1024 : 1024)
      )
    );
    let workingCanvas = canvas;
    if (mime !== 'image/png') {
      // Binary search quality first
      let lo = 0.12;
      let hi = 0.96;
      let bestBlob = await canvasToBlob(workingCanvas, mime, 0.75);
      if (bestBlob.size <= maxBytes) {
        for (let step = 0; step < 5; step++) {
          const mid = (lo + hi) / 2;
          const probe = await canvasToBlob(workingCanvas, mime, mid);
          if (probe.size <= maxBytes) {
            bestBlob = probe;
            lo = mid;
          } else {
            hi = mid;
          }
        }
        return bestBlob;
      }
      bestBlob = await canvasToBlob(workingCanvas, mime, lo);
      if (bestBlob.size <= maxBytes) {
        for (let step = 0; step < 6; step++) {
          const mid = (lo + hi) / 2;
          const probe = await canvasToBlob(workingCanvas, mime, mid);
          if (probe.size <= maxBytes) {
            bestBlob = probe;
            lo = mid;
          } else {
            hi = mid;
          }
        }
        return bestBlob;
      }
      // Still above maxBytes even at lowest quality: gradually downscale dimensions
      for (let d = 0; d < 6; d++) {
        workingCanvas = downscaleCanvas(workingCanvas, 0.78);
        const probe = await canvasToBlob(workingCanvas, mime, 0.35);
        if (probe.size <= maxBytes) return probe;
        bestBlob = probe;
      }
      return bestBlob;
    } else {
      // Lossless PNG: iteratively scale down until within target limit
      let bestBlob = await canvasToBlob(workingCanvas, 'image/png');
      for (let d = 0; d < 8 && bestBlob.size > maxBytes; d++) {
        workingCanvas = downscaleCanvas(workingCanvas, 0.8);
        bestBlob = await canvasToBlob(workingCanvas, 'image/png');
      }
      return bestBlob;
    }
  }

  // 'high'
  const q = mime === 'image/png' ? undefined : 0.95;
  return canvasToBlob(canvas, mime, q);
}

// ==================== PURE-TS GIF89a + LZW ENCODER ====================
function quantizeRgbMedianPalette(
  rgba: Uint8ClampedArray,
  maxColors = 128
): { palette: Uint8Array; indices: Uint8Array } {
  // Uniform 6-6-4 color cube (144 -> trimmed or 5-5-5 -> 125 levels) for crisp offline encoding
  // Use 5x5x5 = 125 colors + index 125 for transparent
  const palette = new Uint8Array(128 * 3);
  let idx = 0;
  for (let r = 0; r < 5; r++) {
    for (let g = 0; g < 5; g++) {
      for (let b = 0; b < 5; b++) {
        palette[idx * 3] = Math.round((r / 4) * 255);
        palette[idx * 3 + 1] = Math.round((g / 4) * 255);
        palette[idx * 3 + 2] = Math.round((b / 4) * 255);
        idx++;
      }
    }
  }
  const transparentIdx = 127;
  const pixelCount = rgba.length / 4;
  const indices = new Uint8Array(pixelCount);

  for (let i = 0; i < pixelCount; i++) {
    const a = rgba[i * 4 + 3];
    if (a < 128) {
      indices[i] = transparentIdx;
      continue;
    }
    const r = Math.round((rgba[i * 4] / 255) * 4);
    const g = Math.round((rgba[i * 4 + 1] / 255) * 4);
    const b = Math.round((rgba[i * 4 + 2] / 255) * 4);
    indices[i] = Math.min(maxColors - 1, r * 25 + g * 5 + b);
  }
  return { palette, indices };
}

function lzwEncodeGif(indices: Uint8Array, minCodeSize = 7): Uint8Array {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  const out: number[] = [];
  let bitBuf = 0;
  let bitCount = 0;

  const emit = (code: number, bits: number) => {
    bitBuf |= code << bitCount;
    bitCount += bits;
    while (bitCount >= 8) {
      out.push(bitBuf & 0xff);
      bitBuf >>= 8;
      bitCount -= 8;
    }
  };

  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;
  let dict = new Map<string, number>();

  const resetDict = () => {
    dict = new Map<string, number>();
    codeSize = minCodeSize + 1;
    nextCode = eoiCode + 1;
  };

  emit(clearCode, codeSize);
  let prefix = String(indices[0]);

  for (let i = 1; i < indices.length; i++) {
    const k = String(indices[i]);
    const combined = `${prefix},${k}`;
    if (dict.has(combined)) {
      prefix = combined;
    } else {
      const pCode = prefix.includes(',') ? dict.get(prefix)! : Number(prefix);
      emit(pCode, codeSize);
      if (nextCode < 4096) {
        dict.set(combined, nextCode++);
        if (nextCode === (1 << codeSize) + 1 && codeSize < 12) {
          codeSize++;
        }
      } else {
        emit(clearCode, codeSize);
        resetDict();
      }
      prefix = k;
    }
  }

  const lastCode = prefix.includes(',') ? dict.get(prefix)! : Number(prefix);
  emit(lastCode, codeSize);
  emit(eoiCode, codeSize);
  if (bitCount > 0) out.push(bitBuf & 0xff);

  return new Uint8Array(out);
}

function encodeGifFrames(
  frames: HTMLCanvasElement[],
  delayCs = 100,
  transparentBg = false
): Blob {
  const w = frames[0].width;
  const h = frames[0].height;
  const bytes: number[] = [];

  const pushStr = (s: string) => {
    for (let i = 0; i < s.length; i++) bytes.push(s.charCodeAt(i));
  };
  const pushU16 = (v: number) => {
    bytes.push(v & 0xff, (v >> 8) & 0xff);
  };

  // Header
  pushStr('GIF89a');
  // Logical Screen Descriptor (no global color table; each frame uses 128-color local table)
  pushU16(w);
  pushU16(h);
  bytes.push(0x70, 0x00, 0x00);

  // Netscape loop block
  if (frames.length > 1) {
    bytes.push(0x21, 0xff, 0x0b);
    pushStr('NETSCAPE2.0');
    bytes.push(0x03, 0x01, 0x00, 0x00, 0x00);
  }

  for (const frame of frames) {
    const ctx = frame.getContext('2d');
    if (!ctx) continue;
    const imgData = ctx.getImageData(0, 0, w, h).data;
    const { palette, indices } = quantizeRgbMedianPalette(imgData, 127);

    // Graphic Control Extension
    bytes.push(0x21, 0xf9, 0x04);
    bytes.push(transparentBg ? 0x09 : 0x04); // dispose = 2 if transparent
    pushU16(delayCs);
    bytes.push(transparentBg ? 127 : 0);
    bytes.push(0x00);

    // Image Descriptor + Local Color Table (128 colors = 2^(6+1))
    bytes.push(0x2c);
    pushU16(0);
    pushU16(0);
    pushU16(w);
    pushU16(h);
    bytes.push(0x86); // local color table present, size=6 => 128 entries
    for (let i = 0; i < palette.length; i++) bytes.push(palette[i]);

    // LZW Image Data
    bytes.push(7); // min code size
    const compressed = lzwEncodeGif(indices, 7);
    for (let off = 0; off < compressed.length; off += 255) {
      const chunkLen = Math.min(255, compressed.length - off);
      bytes.push(chunkLen);
      for (let j = 0; j < chunkLen; j++) {
        bytes.push(compressed[off + j]);
      }
    }
    bytes.push(0x00); // block terminator
  }

  bytes.push(0x3b); // Trailer
  return new Blob([new Uint8Array(bytes)], { type: 'image/gif' });
}

// ==================== CLEAN VECTOR SVG BUILDER ====================
function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function buildPageSvgBlob(
  page: CustomPage,
  pageNode: HTMLElement,
  studioState: CustomStudioState,
  pageNumber: number,
  settings: CustomDownloadSettings
): Promise<Blob> {
  const w = Math.max(10, Math.round(studioState.canvasWidthPx * settings.scaleMultiplier));
  const h = Math.max(10, Math.round(studioState.canvasHeightPx * settings.scaleMultiplier));
  const vbW = studioState.canvasWidthPx;
  const vbH = studioState.canvasHeightPx;
  const defs: string[] = [];
  const layers: string[] = [];

  if (!settings.transparentBg) {
    const bg = page.background || '#ffffff';
    if (bg.startsWith('linear-gradient')) {
      const cols = bg.match(/#[0-9a-fA-F]{3,8}/g) || ['#FAF7F2', '#FDE68A'];
      defs.push(
        `<linearGradient id="pageBgGrad" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="${cols[0]}"/><stop offset="100%" stop-color="${cols[cols.length - 1]}"/></linearGradient>`
      );
      layers.push(`<rect x="0" y="0" width="${vbW}" height="${vbH}" fill="url(#pageBgGrad)"/>`);
    } else {
      layers.push(`<rect x="0" y="0" width="${vbW}" height="${vbH}" fill="${escapeXml(bg)}"/>`);
    }
  }

  const domChildren = Array.from(pageNode.children) as HTMLElement[];

  for (let i = 0; i < page.elements.length; i++) {
    const el = page.elements[i];
    const domChild = domChildren[i];
    const cx = el.x + el.width / 2;
    const cy = el.y + el.height / 2;
    const rot = el.rotation || 0;
    const op = el.opacity ?? 1;
    const transformAttr = rot ? ` transform="rotate(${rot} ${cx} ${cy})"` : '';

    if (el.type === 'shape' || el.type === 'graphic') {
      const innerSvg = domChild?.querySelector('svg');
      if (innerSvg) {
        const clone = innerSvg.cloneNode(true) as SVGElement;
        clone.setAttribute('x', String(el.x));
        clone.setAttribute('y', String(el.y));
        clone.setAttribute('width', String(el.width));
        clone.setAttribute('height', String(el.height));
        clone.removeAttribute('class');
        const flipScaleX = el.flipH ? -1 : 1;
        const flipScaleY = el.flipV ? -1 : 1;
        const flipTx = el.flipH ? ` translate(${el.x * 2 + el.width},0) scale(-1,1)` : '';
        const flipTy = el.flipV ? ` translate(0,${el.y * 2 + el.height}) scale(1,-1)` : '';
        const innerTransform = `${transformAttr ? `rotate(${rot} ${cx} ${cy})` : ''}${flipScaleX < 0 || flipScaleY < 0 ? `${flipTx}${flipTy}` : ''}`.trim();
        layers.push(
          `<g opacity="${op}"${innerTransform ? ` transform="${innerTransform}"` : ''}>${new XMLSerializer().serializeToString(clone)}</g>`
        );
        continue;
      }
    }

    if (el.type === 'text') {
      const fontSize = el.fontSize || 36;
      const lh = el.lineHeight ?? 1.25;
      const rawText = el.isPageNumber ? String(pageNumber) : el.text || '';
      const rawLines = rawText.split('\n');
      const lines =
        el.listStyle === 'disc'
          ? rawLines.map((l) => `• ${l}`)
          : el.listStyle === 'decimal'
          ? rawLines.map((l, idx) => `${idx + 1}. ${l}`)
          : rawLines;
      const align = el.textAlign || 'center';
      const anchor = align === 'left' ? 'start' : align === 'right' ? 'end' : 'middle';
      const textX =
        align === 'left' ? el.x + 6 : align === 'right' ? el.x + el.width - 6 : el.x + el.width / 2;
      const fontFam = escapeXml(el.fontFamily || 'Plus Jakarta Sans, sans-serif');
      const weight = el.fontWeight || 'normal';
      const style = el.fontStyle || 'normal';
      const color = escapeXml(el.color || '#111827');

      let bgRect = '';
      if (el.textEffect === 'background') {
        bgRect = `<rect x="${el.x}" y="${el.y}" width="${el.width}" height="${el.height}" rx="10" fill="${escapeXml(el.effectColor || '#E58D00')}"/>`;
      }

      const startY = el.y + fontSize;
      const tspans = lines
        .map(
          (line, lIdx) =>
            `<tspan x="${textX}" y="${(startY + lIdx * fontSize * lh).toFixed(1)}">${escapeXml(
              el.textTransform === 'uppercase'
                ? line.toUpperCase()
                : el.textTransform === 'lowercase'
                ? line.toLowerCase()
                : line
            )}</tspan>`
        )
        .join('');

      layers.push(
        `<g opacity="${op}"${transformAttr}>${bgRect}<text font-family="${fontFam}" font-size="${fontSize}" font-weight="${weight}" font-style="${style}" fill="${color}" text-anchor="${anchor}" letter-spacing="${el.letterSpacing ?? 0}">${tspans}</text></g>`
      );
      continue;
    }

    // Image / Frame / Video -> rasterize cleanly via sub-canvas embed inside SVG
    if (domChild) {
      try {
        const snap = await toCanvas(domChild, {
          pixelRatio: Math.max(1, settings.scaleMultiplier),
          backgroundColor: undefined,
          cacheBust: true,
        });
        const imgUri = snap.toDataURL('image/png');
        layers.push(
          `<image x="${el.x}" y="${el.y}" width="${el.width}" height="${el.height}" opacity="${op}"${transformAttr} href="${imgUri}"/>`
        );
      } catch {
        if (el.src) {
          layers.push(
            `<image x="${el.x}" y="${el.y}" width="${el.width}" height="${el.height}" opacity="${op}"${transformAttr} href="${escapeXml(el.src)}"/>`
          );
        }
      }
    }
  }

  const svgStr = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${vbW} ${vbH}">
${defs.length ? `<defs>${defs.join('')}</defs>` : ''}
${layers.join('\n')}
</svg>`;
  return new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
}

// ==================== MP4 / VIDEO RECORDING EXPORTER ====================
async function exportPagesToVideoBlob(
  canvases: HTMLCanvasElement[],
  settings: CustomDownloadSettings
): Promise<{ blob: Blob; ext: 'mp4' | 'webm' }> {
  const w = Math.min(1920, canvases[0].width);
  const h = Math.min(1920, canvases[0].height);
  const stage = document.createElement('canvas');
  stage.width = w;
  stage.height = h;
  const ctx = stage.getContext('2d')!;

  const stream = stage.captureStream(24);
  const preferMp4 =
    typeof MediaRecorder !== 'undefined' &&
    (MediaRecorder.isTypeSupported('video/mp4;codecs=avc1') ||
      MediaRecorder.isTypeSupported('video/mp4'));
  const mimeType = preferMp4
    ? MediaRecorder.isTypeSupported('video/mp4;codecs=avc1')
      ? 'video/mp4;codecs=avc1'
      : 'video/mp4'
    : MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';

  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: settings.qualityMode === 'compress' ? 1_200_000 : 4_000_000,
  });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const donePromise = new Promise<Blob>((resolve) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: preferMp4 ? 'video/mp4' : 'video/webm' }));
    };
  });

  recorder.start();
  const perSlideMs = canvases.length > 1 ? 1800 : 2800;

  for (let i = 0; i < canvases.length; i++) {
    const src = canvases[i];
    const start = performance.now();
    while (performance.now() - start < perSlideMs) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(src, 0, 0, w, h);
      await waitPaintFrame(40);
    }
  }
  recorder.stop();
  const blob = await donePromise;
  return { blob, ext: preferMp4 ? 'mp4' : 'webm' };
}

// ==================== MASTER MULTI-FORMAT EXPORTER ====================
export async function exportCustomStudioWithSettings(
  exportRootNode: HTMLElement,
  studioState: CustomStudioState,
  settings: CustomDownloadSettings,
  activeVisiblePageIndex: number = 0,
  onProgress?: (label: string) => void
): Promise<void> {
  const pageNodes = Array.from(
    exportRootNode.querySelectorAll<HTMLElement>('.custom-export-page')
  );
  if (pageNodes.length === 0) return;

  const visiblePages = studioState.pages.filter((p) => !p.hidden);
  const effectivePages = visiblePages.length > 0 ? visiblePages : studioState.pages;
  const targetIdxs = resolveTargetPageIndexes(
    settings,
    pageNodes.length,
    activeVisiblePageIndex
  );
  const baseName = `NextStudio_Custom_${studioState.presetId}`;
  const isTransparent =
    settings.transparentBg &&
    (settings.fileType === 'png' ||
      settings.fileType === 'webp' ||
      settings.fileType === 'svg' ||
      settings.fileType === 'gif' ||
      settings.fileType === 'pptx');

  const pixelRatio =
    settings.qualityMode === 'compress'
      ? Math.max(0.5, settings.scaleMultiplier * 0.85)
      : Math.max(0.5, settings.scaleMultiplier);

  // 1. Raster Individual Page Downloads (PNG / JPG / WebP — NO ZIP!)
  if (
    settings.fileType === 'png' ||
    settings.fileType === 'jpg' ||
    settings.fileType === 'webp'
  ) {
    const mime =
      settings.fileType === 'png'
        ? 'image/png'
        : settings.fileType === 'webp'
        ? 'image/webp'
        : 'image/jpeg';

    for (let k = 0; k < targetIdxs.length; k++) {
      const pIdx = targetIdxs[k];
      onProgress?.(`Exporting page ${pIdx + 1}...`);
      const canvas = await capturePageCanvas(
        pageNodes[pIdx],
        pixelRatio,
        isTransparent && settings.fileType !== 'jpg'
      );
      const blob = await encodeCanvasWithQualitySettings(canvas, mime, settings);
      const fname =
        targetIdxs.length > 1
          ? `${baseName}_Page_${pIdx + 1}.${settings.fileType}`
          : `${baseName}.${settings.fileType}`;
      triggerBlobDownload(blob, fname);
      if (k < targetIdxs.length - 1) {
        await new Promise((r) => window.setTimeout(r, 200));
      }
    }
    return;
  }

  // 2. Vector SVG Individual Page Downloads (NO ZIP!)
  if (settings.fileType === 'svg') {
    for (let k = 0; k < targetIdxs.length; k++) {
      const pIdx = targetIdxs[k];
      const pg = effectivePages[pIdx] || effectivePages[0];
      onProgress?.(`Generating SVG page ${pIdx + 1}...`);
      const blob = await buildPageSvgBlob(
        pg,
        pageNodes[pIdx],
        studioState,
        pIdx + 1,
        settings
      );
      const fname =
        targetIdxs.length > 1
          ? `${baseName}_Page_${pIdx + 1}.svg`
          : `${baseName}.svg`;
      triggerBlobDownload(blob, fname);
      if (k < targetIdxs.length - 1) {
        await new Promise((r) => window.setTimeout(r, 200));
      }
    }
    return;
  }

  // 3. Multi-page PDF
  if (settings.fileType === 'pdf') {
    const widthMm = studioState.canvasWidthMm;
    const heightMm = studioState.canvasHeightMm;
    const isLandscape = widthMm > heightMm;
    const pdf = new jsPDF({
      orientation: isLandscape ? 'landscape' : 'portrait',
      unit: 'mm',
      format: [widthMm, heightMm],
      compress: true,
    });

    const jpgQuality = settings.qualityMode === 'compress' ? 0.72 : 0.94;
    const pdfPixelRatio = Math.max(1, settings.scaleMultiplier * 1.4);

    for (let k = 0; k < targetIdxs.length; k++) {
      const pIdx = targetIdxs[k];
      onProgress?.(`Rendering PDF page ${pIdx + 1}...`);
      if (k > 0) {
        pdf.addPage([widthMm, heightMm], isLandscape ? 'landscape' : 'portrait');
      }
      const canvas = await capturePageCanvas(pageNodes[pIdx], pdfPixelRatio, false);
      const imgData = canvas.toDataURL('image/jpeg', jpgQuality);
      pdf.addImage(imgData, 'JPEG', 0, 0, widthMm, heightMm, undefined, 'FAST');
    }

    const pdfBlob = pdf.output('blob');
    triggerBlobDownload(pdfBlob, `${baseName}.pdf`);
    return;
  }

  // 4. PowerPoint (.pptx) using pptxgenjs
  if (settings.fileType === 'pptx') {
    onProgress?.('Building PowerPoint slides...');
    const PptxGenJS = (await import('pptxgenjs')).default;
    const pptx = new PptxGenJS();
    const wIn = Math.max(2, studioState.canvasWidthMm / 25.4);
    const hIn = Math.max(2, studioState.canvasHeightMm / 25.4);
    pptx.defineLayout({ name: 'NEXTSTUDIO_CUSTOM', width: wIn, height: hIn });
    pptx.layout = 'NEXTSTUDIO_CUSTOM';

    for (const pIdx of targetIdxs) {
      onProgress?.(`Adding slide ${pIdx + 1}...`);
      const slide = pptx.addSlide();
      const canvas = await capturePageCanvas(
        pageNodes[pIdx],
        Math.max(1, settings.scaleMultiplier),
        isTransparent
      );
      const imgData = canvas.toDataURL(isTransparent ? 'image/png' : 'image/jpeg', 0.92);
      slide.addImage({
        data: imgData,
        x: 0,
        y: 0,
        w: wIn,
        h: hIn,
      });
    }
    await pptx.writeFile({ fileName: `${baseName}.pptx` });
    return;
  }

  // 5. Animated GIF (Pure TypeScript GIF89a)
  if (settings.fileType === 'gif') {
    onProgress?.('Encoding animated GIF...');
    const frames: HTMLCanvasElement[] = [];
    const maxGifDim = 760;
    const maxCanvasSide = Math.max(studioState.canvasWidthPx, studioState.canvasHeightPx);
    const gifRatio = Math.min(settings.scaleMultiplier, maxGifDim / Math.max(1, maxCanvasSide));

    for (const pIdx of targetIdxs) {
      const c = await capturePageCanvas(pageNodes[pIdx], gifRatio, isTransparent);
      frames.push(c);
    }
    if (frames.length === 1) {
      // Duplicate slight pulse copy so viewer sees valid looping GIF
      frames.push(frames[0]);
    }
    const gifBlob = encodeGifFrames(frames, 110, isTransparent);
    triggerBlobDownload(gifBlob, `${baseName}.gif`);
    return;
  }

  // 6. MP4 Video
  if (settings.fileType === 'mp4') {
    onProgress?.('Recording video...');
    const canvases: HTMLCanvasElement[] = [];
    for (const pIdx of targetIdxs) {
      const c = await capturePageCanvas(pageNodes[pIdx], pixelRatio, false);
      canvases.push(c);
    }
    const { blob, ext } = await exportPagesToVideoBlob(canvases, settings);
    triggerBlobDownload(blob, `${baseName}.${ext}`);
  }
}

// Legacy wrappers preserved for File menu quick actions
export async function exportCustomStudioToPdf(
  exportRootNode: HTMLElement,
  widthMm: number,
  heightMm: number,
  filename: string
): Promise<void> {
  const pageNodes = Array.from(
    exportRootNode.querySelectorAll<HTMLElement>('.custom-export-page')
  );
  if (pageNodes.length === 0) return;

  const isLandscape = widthMm > heightMm;
  const pdf = new jsPDF({
    orientation: isLandscape ? 'landscape' : 'portrait',
    unit: 'mm',
    format: [widthMm, heightMm],
    compress: true,
  });

  for (let i = 0; i < pageNodes.length; i++) {
    if (i > 0) {
      pdf.addPage([widthMm, heightMm], isLandscape ? 'landscape' : 'portrait');
    }
    const canvas = await capturePageCanvas(pageNodes[i], 2.0, false);
    const imgData = canvas.toDataURL('image/jpeg', 0.95);
    pdf.addImage(imgData, 'JPEG', 0, 0, widthMm, heightMm, undefined, 'FAST');
  }

  pdf.save(filename);
}

export async function exportCustomStudioToImage(
  exportRootNode: HTMLElement,
  format: 'png' | 'jpeg',
  filename: string,
  activePageIndex: number = 0
): Promise<void> {
  const pageNodes = Array.from(
    exportRootNode.querySelectorAll<HTMLElement>('.custom-export-page')
  );
  if (pageNodes.length === 0) return;
  const targetNode = pageNodes[Math.min(activePageIndex, pageNodes.length - 1)] || pageNodes[0];

  const canvas = await capturePageCanvas(targetNode, 2.0, false);
  const mime = format === 'png' ? 'image/png' : 'image/jpeg';
  const quality = format === 'png' ? undefined : 0.95;
  const dataUrl = canvas.toDataURL(mime, quality);

  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  if (rad <= 0.1) {
    ctx.rect(x, y, w, h);
  } else {
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
  }
  ctx.closePath();
}

function loadImgElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load image for baking'));
    img.src = src;
  });
}

/**
 * Bakes the exact currently visible cropped/styled state of a Custom Studio element
 * into a high-resolution PNG DataURL (for copying to Manual Studio, OS clipboard, etc.).
 */
export async function bakeCustomElementToPngDataUrl(
  element: CustomCanvasElement,
  domNode?: HTMLElement | null
): Promise<string | null> {
  if (element.type === 'image' && element.src) {
    try {
      const img = await loadImgElement(element.src);
      const cropL = Math.max(0, Math.min(0.88, element.cropLeft || 0));
      const cropT = Math.max(0, Math.min(0.88, element.cropTop || 0));
      const cropR = Math.max(0, Math.min(0.88, element.cropRight || 0));
      const cropB = Math.max(0, Math.min(0.88, element.cropBottom || 0));
      const visW = Math.max(0.08, 1 - cropL - cropR);
      const visH = Math.max(0.08, 1 - cropT - cropB);

      const elW = Math.max(1, element.width);
      const elH = Math.max(1, element.height);
      const imgBoxW = elW / visW;
      const imgBoxH = elH / visH;
      const imgBoxX = -cropL * imgBoxW;
      const imgBoxY = -cropT * imgBoxH;

      const natW = img.naturalWidth || imgBoxW;
      const natH = img.naturalHeight || imgBoxH;
      const boxRatio = imgBoxW / imgBoxH;
      const imgRatio = natW / Math.max(1, natH);

      let drawW = imgBoxW;
      let drawH = imgBoxH;
      let offsetX = 0;
      let offsetY = 0;

      if ((element.objectFit || 'cover') === 'contain') {
        if (imgRatio > boxRatio) {
          drawW = imgBoxW;
          drawH = imgBoxW / imgRatio;
          offsetY = (imgBoxH - drawH) / 2;
        } else {
          drawH = imgBoxH;
          drawW = imgBoxH * imgRatio;
          offsetX = (imgBoxW - drawW) / 2;
        }
      } else {
        if (imgRatio > boxRatio) {
          drawH = imgBoxH;
          drawW = imgBoxH * imgRatio;
          offsetX = (imgBoxW - drawW) / 2;
        } else {
          drawW = imgBoxW;
          drawH = imgBoxW / imgRatio;
          offsetY = (imgBoxH - drawH) / 2;
        }
      }

      const dx = imgBoxX + offsetX;
      const dy = imgBoxY + offsetY;
      const natScale = Math.max(natW / Math.max(1, drawW), natH / Math.max(1, drawH));
      const maxDimCap = 2400 / Math.max(elW, elH);
      const S = Math.max(1, Math.min(maxDimCap, Math.max(2, natScale)));

      const outW = Math.max(2, Math.round(elW * S));
      const outH = Math.max(2, Math.round(elH * S));

      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return element.src;

      ctx.save();
      ctx.globalAlpha = element.opacity ?? 1;

      if (element.flipH || element.flipV) {
        ctx.translate(element.flipH ? outW : 0, element.flipV ? outH : 0);
        ctx.scale(element.flipH ? -1 : 1, element.flipV ? -1 : 1);
      }

      const borderR = (element.borderRadius ?? 0) * S;
      if (borderR > 0) {
        drawRoundedRectPath(ctx, 0, 0, outW, outH, borderR);
        ctx.clip();
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, dx * S, dy * S, drawW * S, drawH * S);

      const strokeW = (element.strokeWidth ?? 0) * S;
      if (strokeW > 0) {
        const half = strokeW / 2;
        drawRoundedRectPath(
          ctx,
          half,
          half,
          Math.max(1, outW - strokeW),
          Math.max(1, outH - strokeW),
          Math.max(0, borderR - half)
        );
        ctx.strokeStyle = element.strokeColor || '#0f172a';
        ctx.lineWidth = strokeW;
        if (element.strokeStyle === 'dashed') {
          ctx.setLineDash([8 * S, 5 * S]);
        } else if (element.strokeStyle === 'dotted') {
          ctx.setLineDash([2 * S, 4 * S]);
        }
        ctx.stroke();
      }
      ctx.restore();

      const rotDeg = ((element.rotation || 0) % 360 + 360) % 360;
      if (rotDeg > 0.2 && rotDeg < 359.8) {
        const rad = (rotDeg * Math.PI) / 180;
        const cos = Math.abs(Math.cos(rad));
        const sin = Math.abs(Math.sin(rad));
        const rotW = Math.max(2, Math.round(outW * cos + outH * sin));
        const rotH = Math.max(2, Math.round(outW * sin + outH * cos));
        const rotCanvas = document.createElement('canvas');
        rotCanvas.width = rotW;
        rotCanvas.height = rotH;
        const rCtx = rotCanvas.getContext('2d');
        if (rCtx) {
          rCtx.imageSmoothingEnabled = true;
          rCtx.imageSmoothingQuality = 'high';
          rCtx.translate(rotW / 2, rotH / 2);
          rCtx.rotate(rad);
          rCtx.drawImage(canvas, -outW / 2, -outH / 2);
          return rotCanvas.toDataURL('image/png');
        }
      }

      return canvas.toDataURL('image/png');
    } catch {
      return element.src;
    }
  }

  if (domNode) {
    try {
      const rendered = await toCanvas(domNode, {
        width: Math.max(16, Math.round(element.width)),
        height: Math.max(16, Math.round(element.height)),
        pixelRatio: 3,
        cacheBust: true,
        skipFonts: typeof navigator !== 'undefined' && !navigator.onLine,
        style: {
          transform: 'none',
          left: '0',
          top: '0',
          margin: '0',
        },
      });
      return rendered.toDataURL('image/png');
    } catch {
      // Fallback below
    }
  }

  if (element.type === 'frame' && element.frameImages?.length) {
    const firstSlot = element.frameImages.find(Boolean);
    if (firstSlot) return firstSlot;
  }

  return null;
}

