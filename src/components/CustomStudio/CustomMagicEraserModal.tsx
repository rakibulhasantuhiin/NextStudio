import React, { useEffect, useRef, useState } from 'react';
import { Check, Eraser, Loader2, RotateCcw, Undo2, X } from 'lucide-react';
import { healImageWithMask, MagicEraseStroke } from '../../utils/customImageEditor';

interface CustomMagicEraserModalProps {
  lang: 'bn' | 'en';
  imageSrc: string;
  onClose: () => void;
  onApply: (healedDataUrl: string) => void;
}

export const CustomMagicEraserModal: React.FC<CustomMagicEraserModalProps> = ({
  lang,
  imageSrc,
  onClose,
  onApply,
}) => {
  const [workingSrc, setWorkingSrc] = useState(imageSrc);
  const [history, setHistory] = useState<string[]>([imageSrc]);
  const [strokes, setStrokes] = useState<MagicEraseStroke[]>([]);
  const [brushSizePct, setBrushSizePct] = useState<number>(6);
  const [isErasing, setIsErasing] = useState(false);
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number } | null>(null);

  const stageRef = useRef<HTMLDivElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const activeStrokeRef = useRef<MagicEraseStroke | null>(null);

  useEffect(() => {
    setWorkingSrc(imageSrc);
    setHistory([imageSrc]);
    setStrokes([]);
  }, [imageSrc]);

  // Redraw visual amber brush mask overlay
  useEffect(() => {
    const canvas = overlayCanvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img) return;
    const rect = img.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(229, 141, 0, 0.58)';
    ctx.fillStyle = 'rgba(229, 141, 0, 0.58)';

    for (const st of strokes) {
      if (st.points.length === 0) continue;
      const rPx = Math.max(3, st.radiusNorm * w);
      ctx.lineWidth = rPx * 2;
      ctx.beginPath();
      ctx.moveTo(st.points[0].nx * w, st.points[0].ny * h);
      for (let i = 1; i < st.points.length; i++) {
        ctx.lineTo(st.points[i].nx * w, st.points[i].ny * h);
      }
      ctx.stroke();
      if (st.points.length === 1) {
        ctx.beginPath();
        ctx.arc(st.points[0].nx * w, st.points[0].ny * h, rPx, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }, [strokes, workingSrc]);

  const getNormPoint = (clientX: number, clientY: number) => {
    const img = imgRef.current;
    if (!img) return null;
    const rect = img.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const ny = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
    return { nx, ny, pxX: clientX - rect.left, pxY: clientY - rect.top, width: rect.width };
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    const pt = getNormPoint(e.clientX, e.clientY);
    if (!pt) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const radiusNorm = brushSizePct / 100;
    const newStroke: MagicEraseStroke = {
      points: [{ nx: pt.nx, ny: pt.ny }],
      radiusNorm,
    };
    activeStrokeRef.current = newStroke;
    setStrokes((prev) => [...prev, newStroke]);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const pt = getNormPoint(e.clientX, e.clientY);
    if (!pt) return;
    setCursorPos({ x: pt.pxX, y: pt.pxY });

    if (!activeStrokeRef.current) return;
    activeStrokeRef.current.points.push({ nx: pt.nx, ny: pt.ny });
    setStrokes((prev) => {
      if (prev.length === 0) return prev;
      const next = [...prev];
      next[next.length - 1] = { ...activeStrokeRef.current!, points: [...activeStrokeRef.current!.points] };
      return next;
    });
  };

  const handlePointerUp = () => {
    activeStrokeRef.current = null;
  };

  const handleRunErase = async () => {
    if (strokes.length === 0 || isErasing) return;
    setIsErasing(true);
    try {
      const healed = await healImageWithMask(workingSrc, strokes);
      setWorkingSrc(healed);
      setHistory((prev) => [...prev, healed]);
      setStrokes([]);
    } finally {
      setIsErasing(false);
    }
  };

  const handleUndo = () => {
    if (strokes.length > 0) {
      setStrokes((prev) => prev.slice(0, -1));
      return;
    }
    if (history.length > 1) {
      const nextHist = history.slice(0, -1);
      setHistory(nextHist);
      setWorkingSrc(nextHist[nextHist.length - 1]);
    }
  };

  const handleReset = () => {
    setWorkingSrc(imageSrc);
    setHistory([imageSrc]);
    setStrokes([]);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl bg-white dark:bg-slate-900 rounded-2xl border border-[#EAE4D8] dark:border-slate-700 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-[#EAE4D8] dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-[#FFF4E0] dark:bg-amber-950/50 text-[#D97706] flex items-center justify-center">
              <Eraser className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                {lang === 'bn' ? 'ম্যাজিক ইরেজার (Magic Eraser)' : 'Magic Eraser'}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {lang === 'bn'
                  ? 'ছবির যে অংশ মুছতে চান তার উপর ব্রাশ দিয়ে দাগ দিন এবং মুছে ফেলুন ক্লিক করুন'
                  : 'Brush over unwanted objects or spots, then click Erase Selection'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Canvas Brush Viewport */}
        <div
          ref={stageRef}
          className="flex-1 min-h-[280px] overflow-auto bg-[#FAF7F2] dark:bg-slate-950 p-4 flex items-center justify-center select-none"
        >
          <div
            className="relative inline-block max-w-full max-h-[54vh] cursor-crosshair shadow-lg rounded-lg overflow-hidden"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={() => {
              setCursorPos(null);
              handlePointerUp();
            }}
          >
            <img
              ref={imgRef}
              src={workingSrc}
              alt="Magic Eraser target"
              draggable={false}
              className="block max-w-full max-h-[54vh] object-contain select-none"
            />
            <canvas
              ref={overlayCanvasRef}
              className="absolute inset-0 w-full h-full pointer-events-none"
            />
            {cursorPos && imgRef.current && (
              <div
                style={{
                  left: `${cursorPos.x}px`,
                  top: `${cursorPos.y}px`,
                  width: `${Math.max(8, (brushSizePct / 100) * imgRef.current.clientWidth * 2)}px`,
                  height: `${Math.max(8, (brushSizePct / 100) * imgRef.current.clientWidth * 2)}px`,
                }}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#E58D00] bg-[#E58D00]/20"
              />
            )}
          </div>
        </div>

        {/* Bottom Controls */}
        <div className="px-4 py-3 border-t border-[#EAE4D8] dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                {lang === 'bn' ? 'ব্রাশ সাইজ' : 'Brush size'}
              </span>
              <input
                type="range"
                min={1}
                max={18}
                value={brushSizePct}
                onChange={(e) => setBrushSizePct(Number(e.target.value))}
                className="w-24 canva-zoom-slider cursor-pointer"
              />
              <span className="text-xs font-mono font-bold text-slate-600 dark:text-slate-300 w-7 tabular-nums">
                {brushSizePct}
              </span>
            </div>

            <button
              type="button"
              disabled={strokes.length === 0 && history.length <= 1}
              onClick={handleUndo}
              className="px-2.5 py-1.5 rounded-lg border border-[#EAE4D8] dark:border-slate-700 text-xs font-bold flex items-center gap-1 hover:border-[#E58D00] disabled:opacity-40 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'আনডু' : 'Undo'}</span>
            </button>

            <button
              type="button"
              disabled={history.length <= 1 && strokes.length === 0}
              onClick={handleReset}
              className="px-2.5 py-1.5 rounded-lg border border-[#EAE4D8] dark:border-slate-700 text-xs font-bold flex items-center gap-1 hover:border-[#E58D00] disabled:opacity-40 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'রিসেট' : 'Reset'}</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={strokes.length === 0 || isErasing}
              onClick={() => void handleRunErase()}
              className="px-3.5 py-2 rounded-xl bg-[#111827] hover:bg-slate-800 text-[#F59E0B] text-xs font-extrabold flex items-center gap-1.5 disabled:opacity-45 cursor-pointer"
            >
              {isErasing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Eraser className="w-3.5 h-3.5" />
              )}
              <span>{lang === 'bn' ? 'মুছে ফেলুন' : 'Erase Selection'}</span>
            </button>

            <button
              type="button"
              onClick={async () => {
                if (strokes.length > 0 && !isErasing) {
                  setIsErasing(true);
                  try {
                    const healed = await healImageWithMask(workingSrc, strokes);
                    onApply(healed);
                    return;
                  } finally {
                    setIsErasing(false);
                  }
                }
                onApply(workingSrc);
              }}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#E58D00] to-[#D97706] text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{lang === 'bn' ? 'ক্যানভাসে সেভ করুন' : 'Done'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
