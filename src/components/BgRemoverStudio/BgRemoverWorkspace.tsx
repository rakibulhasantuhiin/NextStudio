import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  ArrowLeftRight,
  Brush,
  Check,
  ClipboardPaste,
  Copy,
  Download,
  Eraser,
  FolderArchive,
  Image as ImageIcon,
  Layers,
  Loader2,
  Move,
  Package,
  Palette,
  Printer,
  RefreshCw,
  RotateCcw,
  Scissors,
  Sliders,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
  User,
  Wand2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { BgRemoverHistoryRecord } from '../../types';
import {
  clearBgRemoverHistory,
  loadBgRemoverHistory,
  saveBgRemoverHistory,
} from '../../utils/storage';
import {
  applyTouchupBrushStroke,
  BG_REMOVER_GRADIENTS,
  BG_REMOVER_SCENES,
  BgRemoverAspectRatio,
  BgRemoverBackdropType,
  BgRemoverCompositeOptions,
  BgRemoverGradientId,
  BgRemoverSceneId,
  BgRemoverShadowMode,
  BgRemoverSubjectMode,
  compositeCutoutScene,
  preloadBgRemoverModels,
  removeBackgroundUniversal,
} from '../../utils/universalBgRemover';

interface BgRemoverWorkspaceProps {
  lang: 'bn' | 'en';
  onSendToPassportSheet: (imageDataUrl: string, fileName?: string) => void;
  onSendToPhotoPrint: (imageDataUrl: string, fileName?: string) => void;
  onSendToCustomCanvas: (imageDataUrl: string, fileName?: string) => void;
  onUniversalCopy?: (src: string, fileName?: string, preserveFullCrop?: boolean) => void | Promise<void>;
  onUniversalPaste?: () => Promise<{ src: string; fileName?: string } | null>;
  hasCopiedImage?: boolean;
}

interface BatchQueueItem {
  id: string;
  name: string;
  originalDataUrl: string;
  baseCutoutDataUrl: string | null;
  editedCutoutDataUrl: string | null;
  undoStack: string[];
  width: number;
  height: number;
  status: 'queued' | 'processing' | 'done' | 'error';
  engineUsed?: 'neural-hd' | 'graphic-flood' | 'offline-cv';
  subjectDetected?: 'human' | 'product' | 'logo';
  errorText?: string;
}

const SOLID_SWATCHES = [
  '#FFFFFF',
  '#0F172A',
  '#1877F2',
  '#0EA5E9',
  '#E58D00',
  '#EF4444',
  '#10B981',
  '#F5F1E9',
  '#E2E8F0',
  '#FDE68A',
];

const ASPECT_OPTIONS: { id: BgRemoverAspectRatio; labelBn: string; labelEn: string }[] = [
  { id: 'original', labelBn: 'অরিজিনাল', labelEn: 'Original' },
  { id: '1:1', labelBn: '১:১ স্কয়ার', labelEn: '1:1 Square' },
  { id: '4:5', labelBn: '৪:৫ পোর্ট্রেট', labelEn: '4:5 Social' },
  { id: '3:4', labelBn: '৩:৪ ক্যাটালগ', labelEn: '3:4 Catalog' },
  { id: '16:9', labelBn: '১৬:৯ ওয়াইড', labelEn: '16:9 Wide' },
  { id: '9:16', labelBn: '৯:১৬ স্টোরি', labelEn: '9:16 Story' },
];

const SUBJECT_MODES: {
  id: BgRemoverSubjectMode;
  labelBn: string;
  labelEn: string;
  icon: 'auto' | 'human' | 'product' | 'logo';
}[] = [
  { id: 'auto', labelBn: 'অটো ডিটেক্ট', labelEn: 'Auto Detect', icon: 'auto' },
  { id: 'human', labelBn: 'মানুষ / ছবি', labelEn: 'Human', icon: 'human' },
  { id: 'product', labelBn: 'পণ্য / বস্তু', labelEn: 'Product', icon: 'product' },
  { id: 'logo', labelBn: 'লোগো / গ্রাফিক', labelEn: 'Logo / Art', icon: 'logo' },
];

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export const BgRemoverWorkspace: React.FC<BgRemoverWorkspaceProps> = ({
  lang,
  onSendToPassportSheet,
  onSendToPhotoPrint,
  onSendToCustomCanvas,
  onUniversalCopy,
  onUniversalPaste,
  hasCopiedImage = false,
}) => {
  const [subjectMode, setSubjectMode] = useState<BgRemoverSubjectMode>('auto');
  const [queue, setQueue] = useState<BatchQueueItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [history, setHistory] = useState<BgRemoverHistoryRecord[]>([]);

  // Background & Compositor controls
  const [bgType, setBgType] = useState<BgRemoverBackdropType>('transparent');
  const [solidColor, setSolidColor] = useState<string>('#FFFFFF');
  const [gradientId, setGradientId] = useState<BgRemoverGradientId>('warm-amber');
  const [sceneId, setSceneId] = useState<BgRemoverSceneId>('pedestal');
  const [customBgDataUrl, setCustomBgDataUrl] = useState<string | null>(null);
  const [bgBlur, setBgBlur] = useState<number>(0);

  const [shadowMode, setShadowMode] = useState<BgRemoverShadowMode>('none');
  const [shadowOpacity, setShadowOpacity] = useState<number>(65);
  const [stickerOutlinePx, setStickerOutlinePx] = useState<number>(0);
  const [stickerOutlineColor, setStickerOutlineColor] = useState<string>('#FFFFFF');
  const [edgeFeatherPx, setEdgeFeatherPx] = useState<number>(0);
  const [scale, setScale] = useState<number>(1);
  const [offsetX, setOffsetX] = useState<number>(0);
  const [offsetY, setOffsetY] = useState<number>(0);
  const [aspectRatio, setAspectRatio] = useState<BgRemoverAspectRatio>('original');

  // Stage interaction state
  const [viewMode, setViewMode] = useState<'result' | 'split' | 'original'>('result');
  const [splitPos, setSplitPos] = useState<number>(50);
  const [stageZoom, setStageZoom] = useState<number>(1);
  const [interactionTool, setInteractionTool] = useState<'move' | 'erase' | 'restore'>('move');
  const [brushSizePct, setBrushSizePct] = useState<number>(5);
  const [brushHardness, setBrushHardness] = useState<number>(0.75);
  const [brushCursor, setBrushCursor] = useState<{ x: number; y: number } | null>(null);

  // Mobile pane toggle
  const [mobilePane, setMobilePane] = useState<'stage' | 'controls' | 'export'>('stage');

  // Composited live preview URL
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [isCompositing, setIsCompositing] = useState<boolean>(false);
  const [isExportingBatch, setIsExportingBatch] = useState<boolean>(false);
  const [progressPct, setProgressPct] = useState<number>(0);
  const [progressText, setProgressText] = useState<string>('');
  const [isDragOver, setIsDragOver] = useState<boolean>(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const customBgInputRef = useRef<HTMLInputElement>(null);
  const stageImageWrapRef = useRef<HTMLDivElement>(null);
  const brushPointsRef = useRef<{ nx: number; ny: number }[]>([]);
  const isPaintingRef = useRef<boolean>(false);
  const isMovingSubjectRef = useRef<{ startX: number; startY: number; origOx: number; origOy: number } | null>(null);
  const isSplittingRef = useRef<boolean>(false);
  const processingLockRef = useRef<boolean>(false);

  const activeItem = useMemo(
    () => queue.find((item) => item.id === activeId) || queue[0] || null,
    [queue, activeId]
  );

  const activeCompositeOptions: BgRemoverCompositeOptions = useMemo(
    () => ({
      bgType,
      solidColor,
      gradientId,
      sceneId,
      customBgDataUrl,
      bgBlur,
      shadowMode,
      shadowOpacity,
      stickerOutlinePx,
      stickerOutlineColor,
      edgeFeatherPx,
      scale,
      offsetX,
      offsetY,
      aspectRatio,
    }),
    [
      bgType,
      solidColor,
      gradientId,
      sceneId,
      customBgDataUrl,
      bgBlur,
      shadowMode,
      shadowOpacity,
      stickerOutlinePx,
      stickerOutlineColor,
      edgeFeatherPx,
      scale,
      offsetX,
      offsetY,
      aspectRatio,
    ]
  );

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 2600);
  }, []);

  // Preload neural ONNX weights quietly when online & load offline saved history
  useEffect(() => {
    void preloadBgRemoverModels();
    void loadBgRemoverHistory().then((records) => {
      if (records.length > 0) setHistory(records);
    });
  }, []);

  // Process any queued items sequentially
  useEffect(() => {
    const nextQueued = queue.find((q) => q.status === 'queued');
    if (!nextQueued || processingLockRef.current) return;

    processingLockRef.current = true;
    const targetId = nextQueued.id;

    setQueue((prev) =>
      prev.map((q) => (q.id === targetId ? { ...q, status: 'processing', errorText: undefined } : q))
    );
    setProgressPct(10);
    setProgressText(lang === 'bn' ? 'ব্যাকগ্রাউন্ড রিমুভ হচ্ছে...' : 'Removing background...');

    void (async () => {
      try {
        const res = await removeBackgroundUniversal(nextQueued.originalDataUrl, {
          subjectMode,
          onProgress: (upd) => {
            setProgressPct(upd.pct);
            setProgressText(lang === 'bn' ? upd.labelBn : upd.labelEn);
          },
        });

        setQueue((prev) =>
          prev.map((q) =>
            q.id === targetId
              ? {
                  ...q,
                  status: 'done',
                  baseCutoutDataUrl: res.cutoutDataUrl,
                  editedCutoutDataUrl: res.cutoutDataUrl,
                  undoStack: [],
                  width: res.width,
                  height: res.height,
                  engineUsed: res.engineUsed,
                  subjectDetected: res.subjectDetected,
                }
              : q
          )
        );

        // Persist in offline IndexedDB recent cutouts
        const newRec: BgRemoverHistoryRecord = {
          id: targetId,
          createdAt: Date.now(),
          name: nextQueued.name,
          originalDataUrl: nextQueued.originalDataUrl,
          cutoutDataUrl: res.cutoutDataUrl,
          previewDataUrl: res.cutoutDataUrl,
          width: res.width,
          height: res.height,
          engineUsed: res.engineUsed,
        };
        setHistory((prev) => {
          const merged = [newRec, ...prev.filter((r) => r.id !== targetId)].slice(0, 18);
          void saveBgRemoverHistory(merged);
          return merged;
        });
      } catch (err) {
        setQueue((prev) =>
          prev.map((q) =>
            q.id === targetId
              ? {
                  ...q,
                  status: 'error',
                  errorText:
                    err instanceof Error
                      ? err.message
                      : lang === 'bn'
                      ? 'প্রসেস ব্যর্থ হয়েছে'
                      : 'Processing failed',
                }
              : q
          )
        );
      } finally {
        processingLockRef.current = false;
        setProgressPct(0);
        setProgressText('');
      }
    })();
  }, [queue, subjectMode, lang]);

  // Re-composite live preview whenever cutout or background/effects change
  useEffect(() => {
    const cutout = activeItem?.editedCutoutDataUrl;
    if (!cutout) {
      setPreviewDataUrl(null);
      return;
    }

    let cancelled = false;
    setIsCompositing(true);
    const timer = window.setTimeout(() => {
      void compositeCutoutScene(cutout, activeCompositeOptions, 'image/png', 0.96)
        .then((url) => {
          if (!cancelled) {
            setPreviewDataUrl(url);
          }
        })
        .catch(() => {
          if (!cancelled) setPreviewDataUrl(cutout);
        })
        .finally(() => {
          if (!cancelled) setIsCompositing(false);
        });
    }, 35);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeItem?.editedCutoutDataUrl, activeCompositeOptions]);

  const enqueueFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files).filter((f) => f.type.startsWith('image/'));
      if (list.length === 0) return;

      const added: BatchQueueItem[] = [];
      for (const file of list.slice(0, 15)) {
        try {
          const dataUrl = await readFileAsDataUrl(file);
          if (!dataUrl) continue;
          added.push({
            id: `bgr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: file.name || `photo-${added.length + 1}.png`,
            originalDataUrl: dataUrl,
            baseCutoutDataUrl: null,
            editedCutoutDataUrl: null,
            undoStack: [],
            width: 0,
            height: 0,
            status: 'queued',
          });
        } catch {
          // ignore unreadable file
        }
      }

      if (added.length > 0) {
        setQueue((prev) => [...prev, ...added]);
        setActiveId(added[0].id);
        setViewMode('result');
        setInteractionTool('move');
        setMobilePane('stage');
      }
    },
    []
  );

  // Global Ctrl+V paste support inside Background Remover
  useEffect(() => {
    const onPaste = async (e: ClipboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;
      const items = e.clipboardData?.items;
      const imgFiles: File[] = [];
      if (items) {
        for (const item of Array.from(items)) {
          if (item.type.startsWith('image/')) {
            const f = item.getAsFile();
            if (f) imgFiles.push(f);
          }
        }
      }
      if (imgFiles.length > 0) {
        e.preventDefault();
        await enqueueFiles(imgFiles);
        showToast(lang === 'bn' ? 'ছবি পেস্ট করে ব্যাকগ্রাউন্ড রিমুভ শুরু হয়েছে' : 'Image pasted');
        return;
      }
      if (onUniversalPaste && hasCopiedImage) {
        const copied = await onUniversalPaste();
        if (copied?.src) {
          e.preventDefault();
          const resp = await fetch(copied.src);
          const blob = await resp.blob();
          const f = new File([blob], copied.fileName || `pasted-${Date.now()}.png`, {
            type: blob.type || 'image/png',
          });
          await enqueueFiles([f]);
          showToast(lang === 'bn' ? 'কপি করা ছবি পেস্ট করে ব্যাকগ্রাউন্ড রিমুভ শুরু হয়েছে' : 'Copied image pasted');
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [enqueueFiles, lang, showToast, onUniversalPaste, hasCopiedImage]);

  const handlePasteClipboardClick = async () => {
    try {
      if (navigator.clipboard && 'read' in navigator.clipboard) {
        const items = await navigator.clipboard.read();
        const files: File[] = [];
        for (const item of items) {
          const t = item.types.find((type) => type.startsWith('image/'));
          if (t) {
            const blob = await item.getType(t);
            files.push(new File([blob], `pasted-${Date.now()}.png`, { type: t }));
          }
        }
        if (files.length > 0) {
          await enqueueFiles(files);
          showToast(lang === 'bn' ? 'ক্লিপবোর্ড থেকে ছবি নেওয়া হয়েছে' : 'Pasted from clipboard');
          return;
        }
      }
      if (onUniversalPaste) {
        const copied = await onUniversalPaste();
        if (copied?.src) {
          const resp = await fetch(copied.src);
          const blob = await resp.blob();
          const f = new File([blob], copied.fileName || `pasted-${Date.now()}.png`, {
            type: blob.type || 'image/png',
          });
          await enqueueFiles([f]);
          showToast(lang === 'bn' ? 'কপি করা ছবি পেস্ট করা হয়েছে' : 'Copied image pasted');
          return;
        }
      }
      showToast(lang === 'bn' ? 'ক্লিপবোর্ডে ছবি নেই — Ctrl+V চেপে চেষ্টা করুন' : 'Press Ctrl+V to paste');
    } catch {
      if (onUniversalPaste) {
        const copied = await onUniversalPaste();
        if (copied?.src) {
          const resp = await fetch(copied.src);
          const blob = await resp.blob();
          const f = new File([blob], copied.fileName || `pasted-${Date.now()}.png`, {
            type: blob.type || 'image/png',
          });
          await enqueueFiles([f]);
          showToast(lang === 'bn' ? 'কপি করা ছবি পেস্ট করা হয়েছে' : 'Copied image pasted');
          return;
        }
      }
      showToast(lang === 'bn' ? 'ছবি পেস্ট করতে Ctrl+V চাপুন' : 'Press Ctrl+V to paste');
    }
  };

  const handleReprocessActive = (nextMode?: BgRemoverSubjectMode) => {
    if (!activeItem) return;
    if (nextMode) setSubjectMode(nextMode);
    setQueue((prev) =>
      prev.map((q) =>
        q.id === activeItem.id
          ? { ...q, status: 'queued', baseCutoutDataUrl: null, editedCutoutDataUrl: null, undoStack: [] }
          : q
      )
    );
  };

  const handleLoadFromHistory = (rec: BgRemoverHistoryRecord) => {
    const existing = queue.find((q) => q.id === rec.id);
    if (existing) {
      setActiveId(existing.id);
      setMobilePane('stage');
      return;
    }
    const item: BatchQueueItem = {
      id: rec.id,
      name: rec.name,
      originalDataUrl: rec.originalDataUrl,
      baseCutoutDataUrl: rec.cutoutDataUrl,
      editedCutoutDataUrl: rec.cutoutDataUrl,
      undoStack: [],
      width: rec.width,
      height: rec.height,
      status: 'done',
      engineUsed: rec.engineUsed,
    };
    setQueue((prev) => [item, ...prev]);
    setActiveId(item.id);
    setMobilePane('stage');
  };

  const handleResetFraming = () => {
    setScale(1);
    setOffsetX(0);
    setOffsetY(0);
    setEdgeFeatherPx(0);
    setStickerOutlinePx(0);
    setShadowMode('none');
  };

  const handleUndoBrush = () => {
    if (!activeItem || activeItem.undoStack.length === 0) return;
    const prevSnapshot = activeItem.undoStack[activeItem.undoStack.length - 1];
    setQueue((prev) =>
      prev.map((q) =>
        q.id === activeItem.id
          ? {
              ...q,
              editedCutoutDataUrl: prevSnapshot,
              undoStack: q.undoStack.slice(0, -1),
            }
          : q
      )
    );
  };

  const handleRestoreOriginalCutout = () => {
    if (!activeItem || !activeItem.baseCutoutDataUrl) return;
    setQueue((prev) =>
      prev.map((q) =>
        q.id === activeItem.id
          ? {
              ...q,
              editedCutoutDataUrl: q.baseCutoutDataUrl,
              undoStack: [],
            }
          : q
      )
    );
    showToast(lang === 'bn' ? 'আসল AI কাটআউট ফিরিয়ে আনা হয়েছে' : 'Original AI cutout restored');
  };

  // Stage pointer handlers (Brush Erase/Restore, Subject Drag-Move, Split Slider)
  const getNormalizedCoords = (clientX: number, clientY: number) => {
    const el = stageImageWrapRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      nx: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      ny: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
      localX: clientX - rect.left,
      localY: clientY - rect.top,
    };
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activeItem || !activeItem.editedCutoutDataUrl) return;
    if (viewMode === 'split') {
      isSplittingRef.current = true;
      const coords = getNormalizedCoords(e.clientX, e.clientY);
      if (coords) setSplitPos(Math.round(coords.nx * 100));
      return;
    }
    if (viewMode !== 'result') return;

    if (interactionTool === 'erase' || interactionTool === 'restore') {
      const coords = getNormalizedCoords(e.clientX, e.clientY);
      if (!coords) return;
      isPaintingRef.current = true;
      brushPointsRef.current = [{ nx: coords.nx, ny: coords.ny }];
      setBrushCursor({ x: coords.localX, y: coords.localY });
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      return;
    }

    if (interactionTool === 'move') {
      isMovingSubjectRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        origOx: offsetX,
        origOy: offsetY,
      };
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    }
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isSplittingRef.current) {
      const coords = getNormalizedCoords(e.clientX, e.clientY);
      if (coords) setSplitPos(Math.max(4, Math.min(96, Math.round(coords.nx * 100))));
      return;
    }

    if ((interactionTool === 'erase' || interactionTool === 'restore') && viewMode === 'result') {
      const coords = getNormalizedCoords(e.clientX, e.clientY);
      if (coords) {
        setBrushCursor({ x: coords.localX, y: coords.localY });
        if (isPaintingRef.current) {
          brushPointsRef.current.push({ nx: coords.nx, ny: coords.ny });
        }
      }
      return;
    }

    if (isMovingSubjectRef.current && stageImageWrapRef.current) {
      const rect = stageImageWrapRef.current.getBoundingClientRect();
      const dx = (e.clientX - isMovingSubjectRef.current.startX) / Math.max(100, rect.width);
      const dy = (e.clientY - isMovingSubjectRef.current.startY) / Math.max(100, rect.height);
      setOffsetX(Math.max(-0.48, Math.min(0.48, isMovingSubjectRef.current.origOx + dx)));
      setOffsetY(Math.max(-0.48, Math.min(0.48, isMovingSubjectRef.current.origOy + dy)));
    }
  };

  const handleStagePointerUp = async () => {
    isSplittingRef.current = false;
    isMovingSubjectRef.current = null;

    if (isPaintingRef.current && activeItem?.editedCutoutDataUrl) {
      isPaintingRef.current = false;
      const pts = [...brushPointsRef.current];
      brushPointsRef.current = [];
      if (pts.length > 0 && (interactionTool === 'erase' || interactionTool === 'restore')) {
        const snapshotBefore = activeItem.editedCutoutDataUrl;
        const updatedCutout = await applyTouchupBrushStroke({
          cutoutDataUrl: snapshotBefore,
          originalDataUrl: activeItem.originalDataUrl,
          points: pts,
          brushRadiusNorm: brushSizePct / 100 / 2,
          mode: interactionTool,
          hardness: brushHardness,
        });
        setQueue((prev) =>
          prev.map((q) =>
            q.id === activeItem.id
              ? {
                  ...q,
                  editedCutoutDataUrl: updatedCutout,
                  undoStack: [...q.undoStack.slice(-14), snapshotBefore],
                }
              : q
          )
        );
      }
    }
  };

  // Export & Studio Handoff helpers
  const buildFinalDataUrl = async (format: 'png' | 'jpeg'): Promise<string | null> => {
    const cutout = activeItem?.editedCutoutDataUrl;
    if (!cutout) return null;
    const mime = format === 'png' ? 'image/png' : 'image/jpeg';
    return compositeCutoutScene(cutout, activeCompositeOptions, mime, format === 'png' ? 1 : 0.96);
  };

  const handleDownloadSingle = async (format: 'png' | 'jpeg') => {
    if (!activeItem) return;
    const dataUrl = await buildFinalDataUrl(format);
    if (!dataUrl) return;
    const base = activeItem.name.replace(/\.[^.]+$/, '') || 'cutout';
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${base}-nobg.${format === 'png' ? 'png' : 'jpg'}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    showToast(
      lang === 'bn'
        ? `HD ${format.toUpperCase()} ডাউনলোড সম্পন্ন`
        : `HD ${format.toUpperCase()} downloaded`
    );
  };

  const handleCopyResult = async () => {
    const dataUrl = await buildFinalDataUrl('png');
    if (!dataUrl) return;
    if (onUniversalCopy) {
      const base = (activeItem?.name || 'cutout').replace(/\.[^.]+$/, '');
      await onUniversalCopy(dataUrl, `${base}-nobg.png`, true);
      showToast(
        lang === 'bn'
          ? 'স্বচ্ছ PNG কপি হয়েছে — যেকোনো স্টুডিওতে পেস্ট করুন'
          : 'Cutout copied — paste in any studio'
      );
      return;
    }
    try {
      const resp = await fetch(dataUrl);
      const blob = await resp.blob();
      if (navigator.clipboard && 'write' in navigator.clipboard && typeof ClipboardItem !== 'undefined') {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        showToast(lang === 'bn' ? 'স্বচ্ছ PNG ক্লিপবোর্ডে কপি হয়েছে' : 'Cutout copied to clipboard');
      }
    } catch {
      showToast(lang === 'bn' ? 'কপি করা যায়নি' : 'Could not copy cutout');
    }
  };

  const handleDownloadBatchZip = async () => {
    const doneItems = queue.filter((q) => q.status === 'done' && q.editedCutoutDataUrl);
    if (doneItems.length === 0) return;
    setIsExportingBatch(true);
    try {
      const zip = new JSZip();
      for (let i = 0; i < doneItems.length; i++) {
        const item = doneItems[i];
        if (!item.editedCutoutDataUrl) continue;
        const rendered = await compositeCutoutScene(
          item.editedCutoutDataUrl,
          activeCompositeOptions,
          'image/png',
          1
        );
        const base64 = rendered.split(',')[1];
        const safeName = (item.name.replace(/\.[^.]+$/, '') || `cutout-${i + 1}`).replace(
          /[^a-zA-Z0-9_-]+/g,
          '_'
        );
        zip.file(`${safeName}-hd.png`, base64, { base64: true });
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `NextStudio-RemoveBG-${doneItems.length}Files.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast(lang === 'bn' ? `${doneItems.length}টি ছবির ZIP ডাউনলোড হয়েছে` : 'Batch ZIP exported');
    } finally {
      setIsExportingBatch(false);
    }
  };

  const handleCustomBgUpload = async (file: File) => {
    const url = await readFileAsDataUrl(file);
    if (!url) return;
    setCustomBgDataUrl(url);
    setBgType('image');
  };

  const doneCount = queue.filter((q) => q.status === 'done').length;

  return (
    <div className="flex-1 flex flex-col lg:flex-row overflow-hidden w-full bg-[#FAF7F2] dark:bg-[#0B0F19]">
      {/* Hidden File Inputs */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/*"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void enqueueFiles(e.target.files);
            e.target.value = '';
          }
        }}
        className="hidden"
      />
      <input
        ref={customBgInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => {
          if (e.target.files?.[0]) {
            void handleCustomBgUpload(e.target.files[0]);
            e.target.value = '';
          }
        }}
        className="hidden"
      />

      {/* Mobile View Switcher (< lg screens) */}
      <div className="lg:hidden bg-white dark:bg-[#0F1422] border-b border-[#EAE4D8] dark:border-slate-800 px-3 py-1.5 flex items-center justify-center shrink-0">
        <div className="grid grid-cols-3 gap-1 bg-[#F5F1E9] dark:bg-slate-900 p-1 rounded-xl w-full max-w-md border border-[#E7DFD1] dark:border-slate-800">
          {(
            [
              { id: 'stage', bn: 'ক্যানভাস', en: 'Canvas' },
              { id: 'controls', bn: 'ব্যাকগ্রাউন্ড', en: 'Backdrop' },
              { id: 'export', bn: 'ডাউনলোড', en: 'Export' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setMobilePane(t.id)}
              className={`py-1.5 px-2 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                mobilePane === t.id
                  ? 'bg-[#E58D00] text-white shadow-2xs'
                  : 'text-slate-700 dark:text-slate-300'
              }`}
            >
              {lang === 'bn' ? t.bn : t.en}
            </button>
          ))}
        </div>
      </div>

      {/* =====================================================================
          LEFT INSPECTOR: Subject Mode + Change Background + Effects + Brush
         ===================================================================== */}
      <aside
        className={`w-full lg:w-[348px] xl:w-[376px] shrink-0 bg-white dark:bg-[#0F1422] border-r border-[#EAE4D8] dark:border-slate-800 overflow-y-auto lg:h-[calc(100vh-3.25rem)] p-4 space-y-5 ${
          mobilePane === 'controls' ? 'block' : 'hidden lg:block'
        }`}
      >
        {/* Section 1: Subject Type Selector */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <span className="w-1 h-4 rounded-full bg-[#E58D00]" />
              <h2 className="text-xs font-extrabold text-slate-900 dark:text-white tracking-tight">
                {lang === 'bn' ? '১. ছবির ধরন (সাবজেক্ট মোড)' : '1. Subject Cutout Mode'}
              </h2>
            </div>
            {activeItem && (
              <button
                type="button"
                onClick={() => handleReprocessActive()}
                disabled={activeItem.status === 'processing'}
                className="text-[11px] font-bold text-[#D97706] hover:text-[#B45309] flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-40"
              >
                <RefreshCw className="w-3 h-3" />
                <span>{lang === 'bn' ? 'আবার কাটুন' : 'Re-cut'}</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {SUBJECT_MODES.map((m) => {
              const active = subjectMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setSubjectMode(m.id);
                    if (activeItem && activeItem.status === 'done') {
                      handleReprocessActive(m.id);
                    }
                  }}
                  className={`py-2 px-1 rounded-xl border text-center flex flex-col items-center gap-1 transition cursor-pointer ${
                    active
                      ? 'bg-[#FFF4E0] dark:bg-amber-950/50 border-[#E58D00] text-slate-900 dark:text-amber-200 shadow-2xs'
                      : 'bg-[#FAF7F2] dark:bg-slate-800/70 border-[#EAE4D8] dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-amber-400'
                  }`}
                >
                  {m.icon === 'auto' && <Wand2 className={`w-4 h-4 ${active ? 'text-[#D97706]' : ''}`} />}
                  {m.icon === 'human' && <User className={`w-4 h-4 ${active ? 'text-[#D97706]' : ''}`} />}
                  {m.icon === 'product' && <Package className={`w-4 h-4 ${active ? 'text-[#D97706]' : ''}`} />}
                  {m.icon === 'logo' && <Sparkles className={`w-4 h-4 ${active ? 'text-[#D97706]' : ''}`} />}
                  <span className="text-[10.5px] font-bold leading-tight">
                    {lang === 'bn' ? m.labelBn : m.labelEn}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Section 2: Change Background (Remove.bg + Photoroom) */}
        <div className="pt-3 border-t border-[#EFEAE0] dark:border-slate-800">
          <div className="flex items-center justify-between mb-2.5">
            <div className="flex items-center gap-2">
              <span className="w-1 h-4 rounded-full bg-[#E58D00]" />
              <h2 className="text-xs font-extrabold text-slate-900 dark:text-white tracking-tight">
                {lang === 'bn' ? '২. ব্যাকগ্রাউন্ড পরিবর্তন' : '2. Change Background'}
              </h2>
            </div>
            <span className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400">
              {bgType === 'transparent'
                ? 'PNG'
                : bgType === 'solid'
                ? solidColor.toUpperCase()
                : bgType === 'scene'
                ? 'Studio'
                : bgType === 'gradient'
                ? 'Gradient'
                : 'Photo'}
            </span>
          </div>

          {/* Backdrop Category Tabs */}
          <div className="grid grid-cols-5 gap-1 bg-[#FAF7F2] dark:bg-slate-900 p-1 rounded-xl border border-[#EAE4D8] dark:border-slate-800 mb-3">
            {(
              [
                { id: 'transparent', bn: 'খালি', en: 'Clear' },
                { id: 'solid', bn: 'রঙ', en: 'Color' },
                { id: 'gradient', bn: 'শেড', en: 'Grad' },
                { id: 'scene', bn: 'স্টুডিও', en: 'Scene' },
                { id: 'image', bn: 'ছবি', en: 'Photo' },
              ] as const
            ).map((tab) => {
              const active = bgType === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setBgType(tab.id)}
                  className={`py-1.5 px-1 rounded-lg text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#111827] text-white dark:bg-[#E58D00] shadow-2xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-950'
                  }`}
                >
                  {lang === 'bn' ? tab.bn : tab.en}
                </button>
              );
            })}
          </div>

          {/* Backdrop Sub-controls */}
          {bgType === 'transparent' && (
            <div className="p-3 rounded-xl bg-[#FAF7F2] dark:bg-slate-800/60 border border-[#EAE4D8] dark:border-slate-700 flex items-center gap-3">
              <div
                className="w-10 h-10 rounded-lg border border-slate-300 shrink-0"
                style={{
                  backgroundImage:
                    'linear-gradient(45deg, #E2E8F0 25%, transparent 25%), linear-gradient(-45deg, #E2E8F0 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #E2E8F0 75%), linear-gradient(-45deg, transparent 75%, #E2E8F0 75%)',
                  backgroundSize: '12px 12px',
                  backgroundPosition: '0 0, 0 6px, 6px -6px, -6px 0px',
                  backgroundColor: '#FFFFFF',
                }}
              />
              <div className="text-xs">
                <div className="font-bold text-slate-900 dark:text-white">
                  {lang === 'bn' ? 'সম্পূর্ণ স্বচ্ছ (Transparent PNG)' : '100% Transparent PNG'}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {lang === 'bn'
                    ? 'ডাউনলোডের পর যেকোনো ডিজাইন বা পোস্টারে বসাতে পারবেন।'
                    : 'Ready to layer onto any poster, store, or document.'}
                </div>
              </div>
            </div>
          )}

          {bgType === 'solid' && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-6 gap-2">
                {SOLID_SWATCHES.map((hex) => {
                  const selected = solidColor.toLowerCase() === hex.toLowerCase();
                  return (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setSolidColor(hex)}
                      className={`h-9 rounded-lg border transition relative flex items-center justify-center cursor-pointer ${
                        selected
                          ? 'ring-2 ring-[#E58D00] border-[#111827] scale-[1.03]'
                          : 'border-[#D8D0C3] dark:border-slate-600'
                      }`}
                      style={{ backgroundColor: hex }}
                      title={hex}
                    >
                      {selected && (
                        <Check
                          className={`w-4 h-4 ${
                            hex === '#0F172A' || hex === '#1877F2' || hex === '#EF4444'
                              ? 'text-white'
                              : 'text-slate-900'
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
                <label
                  className="h-9 rounded-lg border border-dashed border-[#C7BDAE] dark:border-slate-600 flex items-center justify-center cursor-pointer hover:border-[#E58D00] bg-[#FAF7F2] dark:bg-slate-800 relative overflow-hidden"
                  title={lang === 'bn' ? 'কাস্টম রঙ বাছাই করুন' : 'Pick Custom Color'}
                >
                  <Palette className="w-4 h-4 text-[#D97706]" />
                  <input
                    type="color"
                    value={solidColor}
                    onChange={(e) => setSolidColor(e.target.value)}
                    className="opacity-0 absolute inset-0 cursor-pointer"
                  />
                </label>
              </div>
            </div>
          )}

          {bgType === 'gradient' && (
            <div className="grid grid-cols-4 gap-2">
              {BG_REMOVER_GRADIENTS.map((g) => {
                const selected = gradientId === g.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setGradientId(g.id)}
                    className={`group rounded-xl overflow-hidden border text-left transition cursor-pointer ${
                      selected
                        ? 'ring-2 ring-[#E58D00] border-[#111827]'
                        : 'border-[#E6DFD3] dark:border-slate-700 hover:border-amber-400'
                    }`}
                  >
                    <div className="h-10 w-full" style={{ background: g.css }} />
                    <div className="px-1.5 py-1 bg-white dark:bg-slate-800 text-[10px] font-bold text-slate-700 dark:text-slate-200 truncate">
                      {lang === 'bn' ? g.nameBn : g.nameEn}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {bgType === 'scene' && (
            <div className="grid grid-cols-3 gap-2">
              {BG_REMOVER_SCENES.map((sc) => {
                const selected = sceneId === sc.id;
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => {
                      setSceneId(sc.id);
                      if (shadowMode === 'none') setShadowMode('contact');
                    }}
                    className={`rounded-xl overflow-hidden border text-left transition cursor-pointer ${
                      selected
                        ? 'ring-2 ring-[#E58D00] border-[#111827]'
                        : 'border-[#E6DFD3] dark:border-slate-700 hover:border-amber-400'
                    }`}
                  >
                    <div className="h-12 w-full" style={{ background: sc.previewCss }} />
                    <div className="px-1.5 py-1 bg-white dark:bg-slate-800 text-[10px] font-bold text-slate-800 dark:text-slate-200 truncate">
                      {lang === 'bn' ? sc.nameBn : sc.nameEn}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {bgType === 'image' && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => customBgInputRef.current?.click()}
                className="w-full py-2.5 px-3 rounded-xl border border-dashed border-[#D6CBB8] dark:border-slate-700 bg-[#FAF7F2] dark:bg-slate-800/60 hover:border-[#E58D00] text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center justify-center gap-2 cursor-pointer transition"
              >
                <ImageIcon className="w-4 h-4 text-[#D97706]" />
                <span>
                  {customBgDataUrl
                    ? lang === 'bn'
                      ? 'নতুন ব্যাকগ্রাউন্ড ছবি পরিবর্তন করুন'
                      : 'Replace Backdrop Photo'
                    : lang === 'bn'
                    ? 'ব্যাকগ্রাউন্ড ছবি আপলোড করুন'
                    : 'Upload Backdrop Image'}
                </span>
              </button>

              {customBgDataUrl && (
                <div>
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    <span>{lang === 'bn' ? 'ব্যাকগ্রাউন্ড ব্লার (DSLR Bokeh)' : 'Background Blur'}</span>
                    <span className="font-mono tabular-nums">{bgBlur}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={18}
                    value={bgBlur}
                    onChange={(e) => setBgBlur(Number(e.target.value))}
                    className="w-full accent-[#E58D00] cursor-pointer"
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Section 3: Photoroom Shadows, Sticker Outline & Aspect Ratio */}
        <div className="pt-3 border-t border-[#EFEAE0] dark:border-slate-800 space-y-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-1 h-4 rounded-full bg-[#E58D00]" />
              <h2 className="text-xs font-extrabold text-slate-900 dark:text-white tracking-tight">
                {lang === 'bn' ? '৩. শ্যাডো, স্টিকার বর্ডার ও মাপ' : '3. Shadows, Outline & Size'}
              </h2>
            </div>
            <button
              type="button"
              onClick={handleResetFraming}
              className="text-[11px] font-bold text-slate-500 hover:text-[#D97706] flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{lang === 'bn' ? 'রিসেট' : 'Reset'}</span>
            </button>
          </div>

          {/* Aspect Ratio */}
          <div>
            <div className="text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1.5">
              {lang === 'bn' ? 'ক্যানভাস রেশিও' : 'Canvas Aspect'}
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {ASPECT_OPTIONS.map((ar) => {
                const active = aspectRatio === ar.id;
                return (
                  <button
                    key={ar.id}
                    type="button"
                    onClick={() => setAspectRatio(ar.id)}
                    className={`py-1.5 px-2 rounded-lg border text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#FFF4E0] dark:bg-amber-950/50 border-[#E58D00] text-slate-900 dark:text-amber-200'
                        : 'bg-[#FAF7F2] dark:bg-slate-800/60 border-[#EAE4D8] dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {lang === 'bn' ? ar.labelBn : ar.labelEn}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Shadow Modes */}
          <div>
            <div className="text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1.5">
              {lang === 'bn' ? 'স্টুডিও শ্যাডো (Shadow)' : 'Studio Shadow'}
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  { id: 'none', bn: 'নেই', en: 'None' },
                  { id: 'contact', bn: 'ফ্লোর', en: 'Floor' },
                  { id: 'soft-drop', bn: 'ড্রপ', en: 'Drop' },
                  { id: 'studio-float', bn: 'ফ্লোট', en: 'Float' },
                ] as const
              ).map((sh) => {
                const active = shadowMode === sh.id;
                return (
                  <button
                    key={sh.id}
                    type="button"
                    onClick={() => setShadowMode(sh.id)}
                    className={`py-1.5 px-1 rounded-lg border text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#111827] text-white border-[#111827] dark:bg-[#E58D00] dark:border-[#E58D00]'
                        : 'bg-[#FAF7F2] dark:bg-slate-800/60 border-[#EAE4D8] dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {lang === 'bn' ? sh.bn : sh.en}
                  </button>
                );
              })}
            </div>
            {shadowMode !== 'none' && (
              <div className="mt-2">
                <div className="flex justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-0.5">
                  <span>{lang === 'bn' ? 'শ্যাডো গাঢ়ত্ব' : 'Shadow Intensity'}</span>
                  <span className="font-mono tabular-nums">{shadowOpacity}%</span>
                </div>
                <input
                  type="range"
                  min={15}
                  max={100}
                  value={shadowOpacity}
                  onChange={(e) => setShadowOpacity(Number(e.target.value))}
                  className="w-full accent-[#E58D00] cursor-pointer"
                />
              </div>
            )}
          </div>

          {/* Sticker Border + Subject Scale + Edge Smooth */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex justify-between text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                <span>{lang === 'bn' ? 'স্টিকার বর্ডার' : 'Sticker Border'}</span>
                <span className="font-mono tabular-nums">{stickerOutlinePx}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={20}
                value={stickerOutlinePx}
                onChange={(e) => setStickerOutlinePx(Number(e.target.value))}
                className="w-full accent-[#E58D00] cursor-pointer"
              />
            </div>
            <div>
              <div className="flex justify-between text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                <span>{lang === 'bn' ? 'ছবির স্কেল' : 'Subject Scale'}</span>
                <span className="font-mono tabular-nums">{Math.round(scale * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.45}
                max={1.55}
                step={0.05}
                value={scale}
                onChange={(e) => setScale(Number(e.target.value))}
                className="w-full accent-[#E58D00] cursor-pointer"
              />
            </div>
          </div>

          {stickerOutlinePx > 0 && (
            <div className="flex items-center justify-between bg-[#FAF7F2] dark:bg-slate-800/60 px-2.5 py-2 rounded-xl border border-[#EAE4D8] dark:border-slate-700">
              <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                {lang === 'bn' ? 'আউটলাইন রঙ' : 'Border Color'}
              </span>
              <div className="flex items-center gap-1.5">
                {['#FFFFFF', '#111827', '#E58D00', '#EF4444'].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setStickerOutlineColor(c)}
                    className={`w-5 h-5 rounded-md border cursor-pointer ${
                      stickerOutlineColor === c ? 'ring-2 ring-[#E58D00]' : 'border-slate-300'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
                <input
                  type="color"
                  value={stickerOutlineColor}
                  onChange={(e) => setStickerOutlineColor(e.target.value)}
                  className="w-6 h-6 rounded border-0 cursor-pointer bg-transparent"
                />
              </div>
            </div>
          )}

          <div>
            <div className="flex justify-between text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
              <span>{lang === 'bn' ? 'এজ স্মুথনেস (Feather)' : 'Edge Feather'}</span>
              <span className="font-mono tabular-nums">{edgeFeatherPx}px</span>
            </div>
            <input
              type="range"
              min={0}
              max={6}
              step={1}
              value={edgeFeatherPx}
              onChange={(e) => setEdgeFeatherPx(Number(e.target.value))}
              className="w-full accent-[#E58D00] cursor-pointer"
            />
          </div>
        </div>

        {/* Section 4: Manual Touch-Up Erase / Restore Brush */}
        <div className="pt-3 border-t border-[#EFEAE0] dark:border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-1 h-4 rounded-full bg-[#E58D00]" />
              <h2 className="text-xs font-extrabold text-slate-900 dark:text-white tracking-tight">
                {lang === 'bn' ? '৪. ম্যানুয়াল টাচ-আপ ব্রাশ' : '4. Manual Touch-Up Brush'}
              </h2>
            </div>
            {activeItem && activeItem.undoStack.length > 0 && (
              <button
                type="button"
                onClick={handleUndoBrush}
                className="text-[11px] font-bold text-[#D97706] hover:text-[#B45309] flex items-center gap-1 cursor-pointer"
              >
                <Undo2 className="w-3 h-3" />
                <span>{lang === 'bn' ? 'আনডু' : 'Undo'}</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => setInteractionTool('move')}
              className={`py-2 px-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
                interactionTool === 'move'
                  ? 'bg-[#111827] text-white border-[#111827] dark:bg-[#E58D00] dark:border-[#E58D00]'
                  : 'bg-[#FAF7F2] dark:bg-slate-800 border-[#EAE4D8] dark:border-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              <Move className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'মুভ' : 'Move'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setInteractionTool('erase');
                setViewMode('result');
              }}
              className={`py-2 px-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
                interactionTool === 'erase'
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'bg-[#FAF7F2] dark:bg-slate-800 border-[#EAE4D8] dark:border-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'মুছুন' : 'Erase'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setInteractionTool('restore');
                setViewMode('result');
              }}
              className={`py-2 px-2 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
                interactionTool === 'restore'
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-[#FAF7F2] dark:bg-slate-800 border-[#EAE4D8] dark:border-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              <Brush className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'ফিরান' : 'Restore'}</span>
            </button>
          </div>

          {(interactionTool === 'erase' || interactionTool === 'restore') && (
            <div className="p-2.5 rounded-xl bg-[#FAF7F2] dark:bg-slate-800/60 border border-[#EAE4D8] dark:border-slate-700 space-y-2">
              <div>
                <div className="flex justify-between text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  <span>{lang === 'bn' ? 'ব্রাশের সাইজ' : 'Brush Size'}</span>
                  <span className="font-mono tabular-nums">{brushSizePct}%</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={16}
                  value={brushSizePct}
                  onChange={(e) => setBrushSizePct(Number(e.target.value))}
                  className="w-full accent-[#E58D00] cursor-pointer"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-500">
                  {lang === 'bn' ? 'ছবির উপর ড্র্যাগ করে এডিট করুন' : 'Drag on cutout to edit'}
                </span>
                <button
                  type="button"
                  onClick={handleRestoreOriginalCutout}
                  className="text-[11px] font-bold text-[#D97706] hover:underline cursor-pointer whitespace-nowrap"
                >
                  {lang === 'bn' ? 'AI কাট রিসেট' : 'Reset Mask'}
                </button>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* =====================================================================
          CENTER WORKSPACE STAGE: Dropzone + Checkerboard / Split Comparison
         ===================================================================== */}
      <section
        className={`flex-1 studio-desk-grid flex flex-col overflow-hidden lg:h-[calc(100vh-3.25rem)] relative ${
          mobilePane === 'stage' ? 'flex' : 'hidden lg:flex'
        }`}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOver(false);
          if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            void enqueueFiles(e.dataTransfer.files);
          }
        }}
      >
        {/* Top Stage Toolbar */}
        <div className="px-3 sm:px-4 py-2 bg-white/95 dark:bg-[#0F1422]/95 border-b border-[#EAE4D8] dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-3 py-1.5 rounded-lg bg-[#E58D00] hover:bg-[#D17D00] text-white text-xs font-bold flex items-center gap-1.5 shadow-2xs cursor-pointer whitespace-nowrap transition"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'ছবি আপলোড' : 'Upload Photo'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handlePasteClipboardClick()}
              className="px-2.5 py-1.5 rounded-lg bg-[#FAF7F2] dark:bg-slate-800 border border-[#E7E0D3] dark:border-slate-700 hover:border-amber-500 text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition"
            >
              <ClipboardPaste className="w-3.5 h-3.5 text-[#D97706]" />
              <span>{lang === 'bn' ? 'পেস্ট (Ctrl+V)' : 'Paste'}</span>
            </button>
          </div>

          {activeItem && (
            <div className="flex items-center gap-2">
              {/* View Switcher: Result / Split Slider / Original */}
              <div className="flex items-center bg-[#FAF7F2] dark:bg-slate-900 border border-[#E7DFD1] dark:border-slate-700 p-0.5 rounded-lg">
                {(
                  [
                    { id: 'result', bn: 'রেজাল্ট', en: 'Result' },
                    { id: 'split', bn: 'আগে / পরে', en: 'Before / After' },
                    { id: 'original', bn: 'আসল ছবি', en: 'Original' },
                  ] as const
                ).map((vm) => (
                  <button
                    key={vm.id}
                    type="button"
                    onClick={() => setViewMode(vm.id)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
                      viewMode === vm.id
                        ? 'bg-[#111827] text-white dark:bg-[#E58D00]'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                    }`}
                  >
                    {lang === 'bn' ? vm.bn : vm.en}
                  </button>
                ))}
              </div>

              {/* Zoom Strip */}
              <div className="hidden sm:flex items-center gap-1 bg-[#FAF7F2] dark:bg-slate-900 border border-[#E7DFD1] dark:border-slate-700 px-1.5 py-1 rounded-lg">
                <button
                  type="button"
                  onClick={() => setStageZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
                  className="p-0.5 text-slate-600 dark:text-slate-300 hover:text-slate-950 cursor-pointer"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="text-[11px] font-mono tabular-nums font-bold px-1 text-slate-800 dark:text-slate-200">
                  {Math.round(stageZoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setStageZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
                  className="p-0.5 text-slate-600 dark:text-slate-300 hover:text-slate-950 cursor-pointer"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Center Canvas Viewport */}
        <div className="flex-1 overflow-auto p-4 sm:p-6 flex items-center justify-center relative">
          {!activeItem ? (
            /* Empty Upload Dropzone (Crisp Photoroom + Remove.bg Studio Welcome Card) */
            <div
              className={`w-full max-w-xl rounded-2xl bg-white dark:bg-[#0F1422] border-2 border-dashed p-6 sm:p-10 text-center transition ${
                isDragOver
                  ? 'border-[#E58D00] bg-[#FFF8EB] dark:bg-amber-950/30 shadow-lg'
                  : 'border-[#D9D0C1] dark:border-slate-700 shadow-sm'
              }`}
            >
              <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-[#FFF4E0] dark:bg-amber-950/60 border border-[#F4C77B] dark:border-amber-800 flex items-center justify-center">
                <Scissors className="w-8 h-8 text-[#D97706]" />
              </div>

              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                {lang === 'bn'
                  ? 'যেকোনো ছবির ব্যাকগ্রাউন্ড রিমুভ করুন — HD কোয়ালিটিতে'
                  : 'Remove Any Background in Crisp HD'}
              </h1>
              <p className="mt-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
                {lang === 'bn'
                  ? 'মানুষ, পণ্য, গাড়ি, লোগো বা যেকোনো অবজেক্ট — অফলাইন ও অনলাইনে সবসময় নিখুঁত কাটআউট ও স্টুডিও ব্যাকগ্রাউন্ড পরিবর্তন।'
                  : 'People, products, cars, logos, or any object — works reliably both offline and online with studio backdrop replacement.'}
              </p>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-6 py-3 rounded-xl bg-[#E58D00] hover:bg-[#D17D00] text-white font-extrabold text-sm flex items-center gap-2 shadow-sm cursor-pointer transition"
                >
                  <Upload className="w-4 h-4" />
                  <span>{lang === 'bn' ? 'ছবি সিলেক্ট করুন (এক বা একাধিক)' : 'Upload Image(s)'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handlePasteClipboardClick()}
                  className="px-4 py-3 rounded-xl bg-[#FAF7F2] dark:bg-slate-800 border border-[#E0D8C8] dark:border-slate-700 hover:border-[#E58D00] text-slate-900 dark:text-white font-bold text-sm flex items-center gap-2 cursor-pointer transition"
                >
                  <ClipboardPaste className="w-4 h-4 text-[#D97706]" />
                  <span>{lang === 'bn' ? 'পেস্ট করুন' : 'Paste Photo'}</span>
                </button>
              </div>

              <div className="mt-6 pt-5 border-t border-[#EFEAE0] dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-2 text-left">
                {[
                  { bn: 'মানুষ ও চুল কাটআউট', en: 'Portrait & Hair' },
                  { bn: 'পণ্য ও ই-কমার্স', en: 'E-Commerce Items' },
                  { bn: 'লোগো ও গ্রাফিক্স', en: 'Logos & Graphics' },
                  { bn: '১০০% অফলাইন রেডি', en: 'Works Offline & Online' },
                ].map((feat) => (
                  <div
                    key={feat.en}
                    className="px-2.5 py-2 rounded-lg bg-[#FAF7F2] dark:bg-slate-800/70 border border-[#EAE4D8] dark:border-slate-700 text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5"
                  >
                    <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span className="truncate">{lang === 'bn' ? feat.bn : feat.en}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            /* Active Image Canvas Stage */
            <div className="flex flex-col items-center justify-center max-w-full max-h-full">
              <div
                ref={stageImageWrapRef}
                onPointerDown={handleStagePointerDown}
                onPointerMove={handleStagePointerMove}
                onPointerUp={() => void handleStagePointerUp()}
                onPointerLeave={() => {
                  setBrushCursor(null);
                  if (isPaintingRef.current) void handleStagePointerUp();
                }}
                className={`relative rounded-xl overflow-hidden border border-[#DED6C7] dark:border-slate-700 shadow-xl select-none touch-none ${
                  viewMode === 'split'
                    ? 'cursor-ew-resize'
                    : interactionTool === 'erase' || interactionTool === 'restore'
                    ? 'cursor-crosshair'
                    : 'cursor-grab active:cursor-grabbing'
                }`}
                style={{
                  transform: `scale(${stageZoom})`,
                  transformOrigin: 'center center',
                  backgroundImage:
                    'linear-gradient(45deg, #E2E8F0 25%, transparent 25%), linear-gradient(-45deg, #E2E8F0 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #E2E8F0 75%), linear-gradient(-45deg, transparent 75%, #E2E8F0 75%)',
                  backgroundSize: '20px 20px',
                  backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
                  backgroundColor: '#FFFFFF',
                }}
              >
                {/* Render Active Image / Composite / Split */}
                {viewMode === 'original' ? (
                  <img
                    src={activeItem.originalDataUrl}
                    alt={activeItem.name}
                    draggable={false}
                    className="max-w-[78vw] lg:max-w-[48vw] max-h-[66vh] object-contain block"
                  />
                ) : viewMode === 'split' && previewDataUrl ? (
                  <div className="relative">
                    <img
                      src={previewDataUrl}
                      alt="Cutout Result"
                      draggable={false}
                      className="max-w-[78vw] lg:max-w-[48vw] max-h-[66vh] object-contain block"
                    />
                    <div
                      className="absolute inset-0 overflow-hidden"
                      style={{ clipPath: `inset(0 ${100 - splitPos}% 0 0)` }}
                    >
                      <img
                        src={activeItem.originalDataUrl}
                        alt="Original"
                        draggable={false}
                        className="w-full h-full object-contain block"
                      />
                    </div>
                    {/* Split Divider */}
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-[#E58D00] shadow-md pointer-events-none"
                      style={{ left: `${splitPos}%` }}
                    >
                      <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-[#111827] border-2 border-[#E58D00] text-white flex items-center justify-center shadow-lg">
                        <ArrowLeftRight className="w-3.5 h-3.5" />
                      </div>
                    </div>
                  </div>
                ) : (
                  <img
                    src={previewDataUrl || activeItem.editedCutoutDataUrl || activeItem.originalDataUrl}
                    alt={activeItem.name}
                    draggable={false}
                    className="max-w-[78vw] lg:max-w-[48vw] max-h-[66vh] object-contain block"
                  />
                )}

                {/* Touch-up Brush Cursor Ring */}
                {brushCursor &&
                  (interactionTool === 'erase' || interactionTool === 'restore') &&
                  viewMode === 'result' &&
                  stageImageWrapRef.current && (
                    <div
                      className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 ${
                        interactionTool === 'erase'
                          ? 'border-rose-500 bg-rose-500/15'
                          : 'border-emerald-500 bg-emerald-500/15'
                      }`}
                      style={{
                        left: brushCursor.x,
                        top: brushCursor.y,
                        width: `${Math.max(
                          12,
                          (brushSizePct / 100) * stageImageWrapRef.current.clientWidth
                        )}px`,
                        height: `${Math.max(
                          12,
                          (brushSizePct / 100) * stageImageWrapRef.current.clientWidth
                        )}px`,
                      }}
                    />
                  )}

                {/* Live AI Segmentation / Processing Overlay */}
                {activeItem.status === 'processing' && (
                  <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center text-white">
                    <Loader2 className="w-9 h-9 animate-spin text-[#E58D00] mb-3" />
                    <div className="text-sm font-extrabold">
                      {progressText ||
                        (lang === 'bn' ? 'HD ব্যাকগ্রাউন্ড রিমুভ হচ্ছে...' : 'Removing background...')}
                    </div>
                    <div className="w-48 h-2 bg-white/20 rounded-full overflow-hidden mt-3">
                      <div
                        className="h-full bg-[#E58D00] transition-all duration-200"
                        style={{ width: `${Math.max(12, progressPct)}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Stage Footer Info Bar */}
              <div className="mt-3 flex flex-wrap items-center justify-center gap-3 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                <span className="truncate max-w-[200px]">{activeItem.name}</span>
                {activeItem.width > 0 && (
                  <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                    {activeItem.width}×{activeItem.height}px
                  </span>
                )}
                {activeItem.engineUsed && (
                  <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-[#EAE4D8] dark:border-slate-700 text-[#B45309] dark:text-amber-300">
                    {activeItem.engineUsed === 'neural-hd'
                      ? lang === 'bn'
                        ? 'HD নিউরাল AI'
                        : 'HD Neural AI'
                      : activeItem.engineUsed === 'graphic-flood'
                      ? lang === 'bn'
                        ? 'ক্রিস্প গ্রাফিক ইঞ্জিন'
                        : 'Crisp Graphic Cutout'
                      : lang === 'bn'
                      ? 'অফলাইন CV ইঞ্জিন'
                      : 'Offline CV Cutout'}
                  </span>
                )}
                {isCompositing && (
                  <span className="flex items-center gap-1 text-[#D97706]">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    <span>{lang === 'bn' ? 'আপডেট হচ্ছে' : 'Updating'}</span>
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Toast Feedback Banner */}
          {toastMsg && (
            <div className="fixed bottom-16 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-[#111827] text-white text-xs font-bold shadow-xl border border-[#E58D00]/40 flex items-center gap-2">
              <Check className="w-4 h-4 text-[#E58D00]" />
              <span>{toastMsg}</span>
            </div>
          )}
        </div>
      </section>

      {/* =====================================================================
          RIGHT PANEL: Export, Batch Queue, History & Direct Studio Handoffs
         ===================================================================== */}
      <aside
        className={`w-full lg:w-[278px] xl:w-[300px] shrink-0 bg-white dark:bg-[#0F1422] border-l border-[#EAE4D8] dark:border-slate-800 overflow-y-auto lg:h-[calc(100vh-3.25rem)] p-4 flex flex-col gap-5 ${
          mobilePane === 'export' ? 'flex' : 'hidden lg:flex'
        }`}
      >
        {/* Export Actions */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 mb-1">
            <span className="w-1 h-4 rounded-full bg-[#E58D00]" />
            <h2 className="text-xs font-extrabold text-slate-900 dark:text-white tracking-tight">
              {lang === 'bn' ? 'HD এক্সপোর্ট ও ডাউনলোড' : 'HD Export & Download'}
            </h2>
          </div>

          <button
            type="button"
            onClick={() => void handleDownloadSingle('png')}
            disabled={!activeItem || activeItem.status !== 'done'}
            className="w-full py-3 px-4 rounded-xl bg-[#E58D00] hover:bg-[#D17D00] text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow-sm disabled:opacity-45 cursor-pointer transition whitespace-nowrap"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>
              {bgType === 'transparent'
                ? lang === 'bn'
                  ? 'স্বচ্ছ PNG ডাউনলোড (HD)'
                  : 'Download Transparent PNG'
                : lang === 'bn'
                ? 'ডিজাইন PNG ডাউনলোড (HD)'
                : 'Download HD PNG'}
            </span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void handleDownloadSingle('jpeg')}
              disabled={!activeItem || activeItem.status !== 'done'}
              className="py-2.5 px-2.5 rounded-xl bg-[#111827] hover:bg-slate-800 text-white font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer transition whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>{lang === 'bn' ? 'JPG সেভ' : 'Save JPG'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyResult()}
              disabled={!activeItem || activeItem.status !== 'done'}
              className="py-2.5 px-2.5 rounded-xl bg-[#FAF7F2] dark:bg-slate-800 border border-[#E6DFD3] dark:border-slate-700 hover:border-[#E58D00] text-slate-800 dark:text-slate-100 font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer transition whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
              <span>{lang === 'bn' ? 'কপি' : 'Copy'}</span>
            </button>
          </div>

          {doneCount >= 2 && (
            <button
              type="button"
              onClick={() => void handleDownloadBatchZip()}
              disabled={isExportingBatch}
              className="w-full py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-50 whitespace-nowrap"
            >
              {isExportingBatch ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FolderArchive className="w-3.5 h-3.5" />
              )}
              <span>
                {lang === 'bn'
                  ? `সবগুলো ZIP ডাউনলোড (${doneCount}টি)`
                  : `Download All ZIP (${doneCount})`}
              </span>
            </button>
          )}
        </div>

        {/* One-Click Studio Handoffs */}
        <div className="pt-3 border-t border-[#EFEAE0] dark:border-slate-800 space-y-2">
          <div className="flex items-center gap-2 mb-1">
            <span className="w-1 h-4 rounded-full bg-[#111827] dark:bg-slate-400" />
            <h2 className="text-xs font-extrabold text-slate-900 dark:text-white tracking-tight">
              {lang === 'bn' ? 'সরাসরি প্রিন্ট ও ডিজাইনে পাঠান' : 'Send to Studio Workspace'}
            </h2>
          </div>

          <button
            type="button"
            disabled={!activeItem || activeItem.status !== 'done'}
            onClick={async () => {
              const url = await buildFinalDataUrl('png');
              if (url && activeItem) onSendToPassportSheet(url, activeItem.name);
            }}
            className="w-full py-2 px-3 rounded-xl bg-[#FAF7F2] dark:bg-slate-800/80 border border-[#EAE4D8] dark:border-slate-700 hover:border-[#E58D00] text-left text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center justify-between gap-2 disabled:opacity-40 cursor-pointer transition"
          >
            <span className="flex items-center gap-2">
              <User className="w-3.5 h-3.5 text-teal-600 shrink-0" />
              <span>{lang === 'bn' ? 'পাসপোর্ট শিট (ম্যানুয়াল)' : 'Send to Passport Sheet'}</span>
            </span>
          </button>

          <button
            type="button"
            disabled={!activeItem || activeItem.status !== 'done'}
            onClick={async () => {
              const url = await buildFinalDataUrl('png');
              if (url && activeItem) onSendToPhotoPrint(url, activeItem.name);
            }}
            className="w-full py-2 px-3 rounded-xl bg-[#FAF7F2] dark:bg-slate-800/80 border border-[#EAE4D8] dark:border-slate-700 hover:border-[#E58D00] text-left text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center justify-between gap-2 disabled:opacity-40 cursor-pointer transition"
          >
            <span className="flex items-center gap-2">
              <Printer className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>{lang === 'bn' ? 'স্টুডিও ফটো প্রিন্ট (4R/A4)' : 'Send to Photo Print'}</span>
            </span>
          </button>

          <button
            type="button"
            disabled={!activeItem || activeItem.status !== 'done'}
            onClick={async () => {
              const url = await buildFinalDataUrl('png');
              if (url && activeItem) onSendToCustomCanvas(url, activeItem.name);
            }}
            className="w-full py-2 px-3 rounded-xl bg-[#FAF7F2] dark:bg-slate-800/80 border border-[#EAE4D8] dark:border-slate-700 hover:border-[#E58D00] text-left text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center justify-between gap-2 disabled:opacity-40 cursor-pointer transition"
          >
            <span className="flex items-center gap-2">
              <Layers className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
              <span>{lang === 'bn' ? 'কাস্টম পোস্টার ক্যানভাস' : 'Send to Custom Canvas'}</span>
            </span>
          </button>
        </div>

        {/* Batch Queue */}
        {queue.length > 0 && (
          <div className="pt-3 border-t border-[#EFEAE0] dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                {lang === 'bn' ? `চলতি ব্যাচ (${queue.length})` : `Active Queue (${queue.length})`}
              </span>
              <button
                type="button"
                onClick={() => {
                  setQueue([]);
                  setActiveId(null);
                  setPreviewDataUrl(null);
                }}
                className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
              >
                {lang === 'bn' ? 'খালি করুন' : 'Clear'}
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {queue.map((item) => {
                const isSelected = activeItem?.id === item.id;
                return (
                  <div
                    key={item.id}
                    className={`relative rounded-xl border overflow-hidden group cursor-pointer ${
                      isSelected
                        ? 'ring-2 ring-[#E58D00] border-[#111827]'
                        : 'border-[#E6DFD3] dark:border-slate-700'
                    }`}
                    style={{
                      backgroundImage:
                        'linear-gradient(45deg, #E2E8F0 25%, transparent 25%), linear-gradient(-45deg, #E2E8F0 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #E2E8F0 75%), linear-gradient(-45deg, transparent 75%, #E2E8F0 75%)',
                      backgroundSize: '10px 10px',
                      backgroundPosition: '0 0, 0 5px, 5px -5px, -5px 0px',
                      backgroundColor: '#FFFFFF',
                    }}
                    onClick={() => setActiveId(item.id)}
                  >
                    <img
                      src={item.editedCutoutDataUrl || item.originalDataUrl}
                      alt={item.name}
                      className="w-full h-16 object-contain"
                    />
                    {item.status === 'processing' && (
                      <div className="absolute inset-0 bg-slate-950/60 flex items-center justify-center">
                        <Loader2 className="w-4 h-4 animate-spin text-[#E58D00]" />
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setQueue((prev) => prev.filter((q) => q.id !== item.id));
                        if (activeId === item.id) setActiveId(null);
                      }}
                      className="opacity-0 group-hover:opacity-100 absolute top-1 right-1 w-5 h-5 rounded-md bg-slate-900/80 text-white flex items-center justify-center cursor-pointer transition"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Offline Recent History */}
        {history.length > 0 && (
          <div className="pt-3 border-t border-[#EFEAE0] dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                {lang === 'bn' ? 'সাম্প্রতিক কাটআউট' : 'Recent Cutouts'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setHistory([]);
                  void clearBgRemoverHistory();
                }}
                className="text-[11px] font-bold text-slate-500 hover:text-rose-600 cursor-pointer"
              >
                {lang === 'bn' ? 'মুছুন' : 'Clear'}
              </button>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {history.slice(0, 12).map((rec) => (
                <button
                  key={rec.id}
                  type="button"
                  onClick={() => handleLoadFromHistory(rec)}
                  className="rounded-lg border border-[#EAE4D8] dark:border-slate-700 hover:border-[#E58D00] overflow-hidden cursor-pointer bg-white"
                  style={{
                    backgroundImage:
                      'linear-gradient(45deg, #E2E8F0 25%, transparent 25%), linear-gradient(-45deg, #E2E8F0 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #E2E8F0 75%), linear-gradient(-45deg, transparent 75%, #E2E8F0 75%)',
                    backgroundSize: '8px 8px',
                    backgroundPosition: '0 0, 0 4px, 4px -4px, -4px 0px',
                  }}
                  title={rec.name}
                >
                  <img
                    src={rec.cutoutDataUrl}
                    alt={rec.name}
                    className="w-full h-12 object-contain"
                  />
                </button>
              ))}
            </div>
          </div>
        )}
      </aside>
    </div>
  );
};
