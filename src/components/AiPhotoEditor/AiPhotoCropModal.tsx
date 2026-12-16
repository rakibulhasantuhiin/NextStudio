import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Crop as CropIcon,
  FlipHorizontal2,
  Maximize2,
  Minus,
  Plus,
  RotateCw,
  X,
} from 'lucide-react';

interface AiPhotoCropModalProps {
  isOpen: boolean;
  imageSrc: string;
  aspectRatio: number; // e.g. 35/45 or 50/40 or 1
  lang: 'bn' | 'en';
  onClose: () => void;
  onApply: (croppedDataUrl: string) => void;
}

interface BoxPct {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const AiPhotoCropModal: React.FC<AiPhotoCropModalProps> = ({
  isOpen,
  imageSrc,
  aspectRatio,
  lang,
  onClose,
  onApply,
}) => {
  const [zoom, setZoom] = useState<number>(1);
  const [rotateDeg, setRotateDeg] = useState<number>(0);
  const [mirrorH, setMirrorH] = useState<boolean>(false);
  const [freeCrop, setFreeCrop] = useState<boolean>(false);
  const [imgDims, setImgDims] = useState<{ w: number; h: number }>({ w: 800, h: 1000 });
  const [cropBox, setCropBox] = useState<BoxPct>({ x: 18, y: 10, w: 64, h: 80 });
  const [isApplying, setIsApplying] = useState<boolean>(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragRef = useRef<{
    kind: 'move' | 'nw' | 'ne' | 'sw' | 'se';
    startX: number;
    startY: number;
    origin: BoxPct;
    stageW: number;
    stageH: number;
  } | null>(null);

  const isOddRot = rotateDeg === 90 || rotateDeg === 270;
  const effW = isOddRot ? imgDims.h : imgDims.w;
  const effH = isOddRot ? imgDims.w : imgDims.h;
  const stageRatio = effW / Math.max(1, effH);

  const computeCenteredBox = (sRatio: number, targetAspect: number | null): BoxPct => {
    if (!targetAspect) {
      return { x: 10, y: 10, w: 80, h: 80 };
    }
    let w = 72;
    let h = (w * sRatio) / targetAspect;
    if (h > 84) {
      h = 84;
      w = (h * targetAspect) / sRatio;
    }
    w = Math.max(18, Math.min(92, w));
    h = Math.max(18, Math.min(92, h));
    return {
      x: Math.round(((100 - w) / 2) * 10) / 10,
      y: Math.round(((100 - h) / 2) * 10) / 10,
      w: Math.round(w * 10) / 10,
      h: Math.round(h * 10) / 10,
    };
  };

  useEffect(() => {
    if (!isOpen || !imageSrc) return;
    setZoom(1);
    setRotateDeg(0);
    setMirrorH(false);
    setFreeCrop(false);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imgRef.current = img;
      const w = img.naturalWidth || 800;
      const h = img.naturalHeight || 1000;
      setImgDims({ w, h });
      setCropBox(computeCenteredBox(w / Math.max(1, h), aspectRatio));
    };
    img.src = imageSrc;
  }, [isOpen, imageSrc, aspectRatio]);

  useEffect(() => {
    if (!isOpen) return;
    if (!freeCrop) {
      setCropBox(computeCenteredBox(stageRatio, aspectRatio));
    }
  }, [rotateDeg, freeCrop, aspectRatio, stageRatio, isOpen]);

  const startDrag = (
    e: React.PointerEvent,
    kind: 'move' | 'nw' | 'ne' | 'sw' | 'se'
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    dragRef.current = {
      kind,
      startX: e.clientX,
      startY: e.clientY,
      origin: { ...cropBox },
      stageW: Math.max(40, rect.width),
      stageH: Math.max(40, rect.height),
    };
  };

  useEffect(() => {
    if (!isOpen) return;
    const onMove = (e: PointerEvent) => {
      const d = dragRef.current;
      if (!d) return;
      const dx = ((e.clientX - d.startX) / d.stageW) * 100;
      const dy = ((e.clientY - d.startY) / d.stageH) * 100;
      const o = d.origin;
      const minSize = 14;

      if (d.kind === 'move') {
        setCropBox({
          ...o,
          x: Math.max(0, Math.min(100 - o.w, o.x + dx)),
          y: Math.max(0, Math.min(100 - o.h, o.y + dy)),
        });
        return;
      }

      const locked = freeCrop ? null : aspectRatio;
      let x = o.x;
      let y = o.y;
      let w = o.w;
      let h = o.h;

      if (d.kind === 'se') {
        w = Math.max(minSize, Math.min(100 - o.x, o.w + dx));
        h = locked
          ? (w * stageRatio) / locked
          : Math.max(minSize, Math.min(100 - o.y, o.h + dy));
        if (o.y + h > 100) {
          h = 100 - o.y;
          if (locked) w = (h * locked) / stageRatio;
        }
      } else if (d.kind === 'sw') {
        const right = o.x + o.w;
        w = Math.max(minSize, Math.min(right, o.w - dx));
        h = locked
          ? (w * stageRatio) / locked
          : Math.max(minSize, Math.min(100 - o.y, o.h + dy));
        if (o.y + h > 100) {
          h = 100 - o.y;
          if (locked) w = (h * locked) / stageRatio;
        }
        x = right - w;
      } else if (d.kind === 'ne') {
        const bottom = o.y + o.h;
        w = Math.max(minSize, Math.min(100 - o.x, o.w + dx));
        h = locked
          ? (w * stageRatio) / locked
          : Math.max(minSize, Math.min(bottom, o.h - dy));
        if (h > bottom) {
          h = bottom;
          if (locked) w = (h * locked) / stageRatio;
        }
        y = bottom - h;
      } else if (d.kind === 'nw') {
        const right = o.x + o.w;
        const bottom = o.y + o.h;
        w = Math.max(minSize, Math.min(right, o.w - dx));
        h = locked
          ? (w * stageRatio) / locked
          : Math.max(minSize, Math.min(bottom, o.h - dy));
        if (h > bottom) {
          h = bottom;
          if (locked) w = (h * locked) / stageRatio;
        }
        x = right - w;
        y = bottom - h;
      }

      setCropBox({
        x: Math.max(0, x),
        y: Math.max(0, y),
        w: Math.max(minSize, Math.min(100, w)),
        h: Math.max(minSize, Math.min(100, h)),
      });
    };

    const onUp = () => {
      dragRef.current = null;
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [isOpen, freeCrop, aspectRatio, stageRatio]);

  const handleApplyCrop = async () => {
    if (isApplying) return;
    setIsApplying(true);
    try {
      const img = imgRef.current;
      if (!img) {
        onApply(imageSrc);
        return;
      }

      // First render transformed (rotated + mirrored + zoomed) full frame onto offscreen canvas
      const maxDim = 2000;
      const baseScale = Math.min(1.6, maxDim / Math.max(effW, effH));
      const fullW = Math.max(1, Math.round(effW * baseScale));
      const fullH = Math.max(1, Math.round(effH * baseScale));

      const stageCanvas = document.createElement('canvas');
      stageCanvas.width = fullW;
      stageCanvas.height = fullH;
      const sctx = stageCanvas.getContext('2d');
      if (!sctx) {
        onApply(imageSrc);
        return;
      }

      sctx.fillStyle = '#ffffff';
      sctx.fillRect(0, 0, fullW, fullH);
      sctx.imageSmoothingEnabled = true;
      sctx.imageSmoothingQuality = 'high';

      sctx.save();
      sctx.translate(fullW / 2, fullH / 2);
      sctx.scale(mirrorH ? -zoom : zoom, zoom);
      sctx.rotate((rotateDeg * Math.PI) / 180);
      sctx.drawImage(
        img,
        -(img.naturalWidth * baseScale) / 2,
        -(img.naturalHeight * baseScale) / 2,
        img.naturalWidth * baseScale,
        img.naturalHeight * baseScale
      );
      sctx.restore();

      // Now extract exact crop rectangle from transformed stageCanvas
      const sx = Math.max(0, Math.round((cropBox.x / 100) * fullW));
      const sy = Math.max(0, Math.round((cropBox.y / 100) * fullH));
      const sw = Math.max(16, Math.min(fullW - sx, Math.round((cropBox.w / 100) * fullW)));
      const sh = Math.max(16, Math.min(fullH - sy, Math.round((cropBox.h / 100) * fullH)));

      const outCanvas = document.createElement('canvas');
      outCanvas.width = sw;
      outCanvas.height = sh;
      const octx = outCanvas.getContext('2d');
      if (!octx) {
        onApply(imageSrc);
        return;
      }
      octx.imageSmoothingEnabled = true;
      octx.imageSmoothingQuality = 'high';
      octx.drawImage(stageCanvas, sx, sy, sw, sh, 0, 0, sw, sh);

      onApply(outCanvas.toDataURL('image/png', 0.96));
    } finally {
      setIsApplying(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        void handleApplyCrop();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, cropBox, rotateDeg, mirrorH, zoom]);

  if (!isOpen) return null;

  const zoomPct = Math.round(zoom * 100);

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-[#04070d] text-white select-none">
      {/* Top Bar */}
      <div className="px-4 sm:px-6 py-3 bg-white text-slate-900 flex items-center justify-between gap-3 border-b border-slate-200">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
            <CropIcon className="w-4 h-4 text-amber-600" />
          </div>
          <h2 className="text-sm sm:text-base font-bold text-slate-900 truncate">
            {lang === 'bn' ? 'ছবি ক্রপ করুন ও ঘোরান' : 'Crop & Rotate Photo'}
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-8 h-8 rounded-lg bg-red-600 hover:bg-red-700 text-white flex items-center justify-center transition cursor-pointer shrink-0"
          aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Helper Sub-header */}
      <div className="py-2 px-4 text-center text-xs text-slate-300 bg-black">
        {lang === 'bn'
          ? 'পাসপোর্ট সাইজের ছবির জন্য মুখ মাঝে রেখে কেটে নিন — এতে ভালো ফলাফল পাবেন'
          : 'Center the face cleanly inside the crop frame for the best AI studio result'}
      </div>

      {/* Central Black Cropping Stage */}
      <div
        className="flex-1 bg-black flex items-center justify-center overflow-hidden p-4 sm:p-6"
        onWheel={(e) => {
          e.preventDefault();
          const delta = e.deltaY < 0 ? 0.1 : -0.1;
          setZoom((z) => Math.max(0.5, Math.min(2.5, Math.round((z + delta) * 100) / 100)));
        }}
      >
        <div
          ref={stageRef}
          className="relative overflow-hidden shadow-2xl bg-slate-950"
          style={{
            aspectRatio: `${effW} / ${effH}`,
            height: effH >= effW ? 'min(68vh, 620px)' : 'auto',
            width: effW > effH ? 'min(82vw, 760px)' : 'auto',
            maxHeight: 'calc(100vh - 180px)',
            maxWidth: '92vw',
          }}
        >
          {/* Underlying Preview Image with Zoom + Rotation + Mirror */}
          <div className="w-full h-full flex items-center justify-center overflow-hidden pointer-events-none">
            <img
              src={imageSrc}
              alt=""
              className="max-w-full max-h-full object-contain transition-transform duration-150"
              style={{
                transform: `scale(${mirrorH ? -zoom : zoom}, ${zoom}) rotate(${rotateDeg}deg)`,
              }}
            />
          </div>

          {/* Crop Box Overlay */}
          <div
            onPointerDown={(e) => startDrag(e, 'move')}
            className="absolute border-2 border-dashed border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.58)] cursor-move"
            style={{
              left: `${cropBox.x}%`,
              top: `${cropBox.y}%`,
              width: `${cropBox.w}%`,
              height: `${cropBox.h}%`,
            }}
          >
            {/* Rule of thirds */}
            <div className="absolute inset-0 pointer-events-none grid grid-cols-3 grid-rows-3">
              <div className="border-r border-b border-white/30" />
              <div className="border-r border-b border-white/30" />
              <div className="border-b border-white/30" />
              <div className="border-r border-b border-white/30" />
              <div className="border-r border-b border-white/30" />
              <div className="border-b border-white/30" />
              <div className="border-r border-white/30" />
              <div className="border-r border-white/30" />
              <div />
            </div>

            {/* 4 Corner Handles */}
            <button
              type="button"
              aria-label="Resize top left"
              onPointerDown={(e) => startDrag(e, 'nw')}
              className="absolute -top-1.5 -left-1.5 w-3.5 h-3.5 bg-white border border-slate-900 cursor-nwse-resize"
            />
            <button
              type="button"
              aria-label="Resize top right"
              onPointerDown={(e) => startDrag(e, 'ne')}
              className="absolute -top-1.5 -right-1.5 w-3.5 h-3.5 bg-white border border-slate-900 cursor-nesw-resize"
            />
            <button
              type="button"
              aria-label="Resize bottom left"
              onPointerDown={(e) => startDrag(e, 'sw')}
              className="absolute -bottom-1.5 -left-1.5 w-3.5 h-3.5 bg-white border border-slate-900 cursor-nesw-resize"
            />
            <button
              type="button"
              aria-label="Resize bottom right"
              onPointerDown={(e) => startDrag(e, 'se')}
              className="absolute -bottom-1.5 -right-1.5 w-3.5 h-3.5 bg-white border border-slate-900 cursor-nwse-resize"
            />
          </div>
        </div>
      </div>

      {/* Bottom Controls Strip matching Reference Screenshot */}
      <div className="bg-white text-slate-900 px-4 sm:px-6 py-3 border-t border-slate-200 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.5, Math.round((z - 0.1) * 100) / 100))}
            className="w-10 h-9 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white flex items-center justify-center cursor-pointer transition"
            title={lang === 'bn' ? 'জুম আউট' : 'Zoom Out'}
          >
            <Minus className="w-4 h-4" />
          </button>

          <span className="px-2.5 text-xs font-bold font-mono tabular-nums text-slate-800 min-w-[46px] text-center">
            {zoomPct}%
          </span>

          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.5, Math.round((z + 0.1) * 100) / 100))}
            className="w-10 h-9 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white flex items-center justify-center cursor-pointer transition"
            title={lang === 'bn' ? 'জুম ইন' : 'Zoom In'}
          >
            <Plus className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setRotateDeg((r) => (r + 90) % 360)}
            className="h-9 px-3.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'ঘোরান' : 'Rotate'}</span>
          </button>

          <button
            type="button"
            onClick={() => setMirrorH((m) => !m)}
            className={`h-9 px-3.5 rounded-lg text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
              mirrorH ? 'bg-indigo-700 ring-2 ring-indigo-300' : 'bg-indigo-600 hover:bg-indigo-700'
            }`}
          >
            <FlipHorizontal2 className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'মিরর করুন' : 'Mirror'}</span>
          </button>

          <button
            type="button"
            onClick={() => setFreeCrop((f) => !f)}
            className={`h-9 px-3.5 rounded-lg text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
              freeCrop ? 'bg-teal-800 ring-2 ring-teal-300' : 'bg-teal-600 hover:bg-teal-700'
            }`}
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'ফ্রি ক্রপ' : 'Free Crop'}</span>
          </button>
        </div>

        <button
          type="button"
          disabled={isApplying}
          onClick={() => void handleApplyCrop()}
          className="h-9 px-6 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-60 transition whitespace-nowrap"
        >
          <Check className="w-4 h-4" />
          <span>{lang === 'bn' ? 'ক্রপ করুন' : 'Apply Crop'}</span>
        </button>
      </div>
    </div>
  );
};
