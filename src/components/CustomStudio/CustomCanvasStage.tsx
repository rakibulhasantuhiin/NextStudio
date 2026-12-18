import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Copy,
  CopyPlus,
  Eye,
  EyeOff,
  FilePlus2,
  Grid,
  Layers,
  Lock,
  Maximize2,
  Move,
  Plus,
  RotateCw,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import {
  CustomCanvasElement,
  CustomPage,
  CustomStudioState,
  CustomUploadedAsset,
} from '../../types';
import { measureTextBoxHeight } from '../../utils/customStudioData';
import { CustomElementRenderer } from './CustomElementRenderer';

interface CustomCanvasStageProps {
  lang: 'bn' | 'en';
  state: CustomStudioState;
  zoom: number;
  setZoom: (updater: (prev: number) => number) => void;
  onFitZoom: () => void;
  selectedElementId: string | null;
  setSelectedElementId: (id: string | null) => void;
  editingElementId: string | null;
  setEditingElementId: (id: string | null) => void;
  isEyedropperActive: boolean;
  onEyedropperPick: (hex: string) => void;
  isStyleCopyArmed: boolean;
  onApplyCopiedStyle: (targetElementId: string) => void;
  onSelectPage: (pageId: string) => void;
  onUpdatePageMeta: (pageId: string, patch: Partial<CustomPage>) => void;
  onMovePage: (pageId: string, dir: -1 | 1) => void;
  onDuplicatePage: (pageId: string) => void;
  onDeletePage: (pageId: string) => void;
  onAddPage: (afterPageId?: string) => void;
  onUpdateElement: (pageId: string, elementId: string, patch: Partial<CustomCanvasElement>) => void;
  onDeleteElement: (pageId: string, elementId: string) => void;
  onCopyElement?: (pageId: string, elementId: string, domNode?: HTMLElement | null) => void;
  onDuplicateElement: (pageId: string, elementId: string) => void;
  onReorderElement: (pageId: string, elementId: string, dir: 'forward' | 'backward') => void;
  onDropFilesToPage: (pageId: string, files: FileList | File[], dropX?: number, dropY?: number) => void;
  onPasteToPage: (pageId: string) => void;
  onAssignFrameSlotFile: (pageId: string, elementId: string, slotIndex: number, file: File) => void;
  onAssignFrameSlotAsset: (pageId: string, elementId: string, slotIndex: number, asset: CustomUploadedAsset) => void;
}

type HandleDir = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

export const CustomCanvasStage: React.FC<CustomCanvasStageProps> = ({
  lang,
  state,
  zoom,
  setZoom,
  onFitZoom,
  selectedElementId,
  setSelectedElementId,
  editingElementId,
  setEditingElementId,
  isEyedropperActive,
  onEyedropperPick,
  isStyleCopyArmed,
  onApplyCopiedStyle,
  onSelectPage,
  onUpdatePageMeta,
  onMovePage,
  onDuplicatePage,
  onDeletePage,
  onAddPage,
  onUpdateElement,
  onDeleteElement,
  onCopyElement,
  onDuplicateElement,
  onReorderElement,
  onDropFilesToPage,
  onPasteToPage,
  onAssignFrameSlotFile,
}) => {
  const [gridOverviewOpen, setGridOverviewOpen] = useState(false);
  const [rotateHud, setRotateHud] = useState<{ id: string; angle: number } | null>(null);
  const [activeCropPreviewId, setActiveCropPreviewId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    pageId: string;
    elementId: string | null;
  } | null>(null);

  const frameFileInputRef = useRef<HTMLInputElement>(null);
  const pendingFrameSlotRef = useRef<{
    pageId: string;
    elementId: string;
    slotIndex: number;
  } | null>(null);

  const elementDomRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    const closeMenu = () => setContextMenu(null);
    if (contextMenu) {
      window.addEventListener('click', closeMenu);
      return () => window.removeEventListener('click', closeMenu);
    }
  }, [contextMenu]);

  const activePageIdx = Math.max(
    0,
    state.pages.findIndex((p) => p.id === state.activePageId)
  );

  // Drag Move (with 3px movement threshold so clicking to select never nudges a photo)
  const startMoveDrag = (
    e: React.MouseEvent,
    page: CustomPage,
    el: CustomCanvasElement
  ) => {
    if (page.locked || el.locked || editingElementId === el.id || isEyedropperActive) return;
    e.stopPropagation();
    onSelectPage(page.id);
    if (isStyleCopyArmed) {
      onApplyCopiedStyle(el.id);
      return;
    }
    setSelectedElementId(el.id);

    const startX = e.clientX;
    const startY = e.clientY;
    const origX = el.x;
    const origY = el.y;
    let hasMoved = false;

    const onMove = (ev: MouseEvent) => {
      if (!hasMoved && Math.hypot(ev.clientX - startX, ev.clientY - startY) < 3) {
        return;
      }
      hasMoved = true;

      const dx = (ev.clientX - startX) / zoom;
      const dy = (ev.clientY - startY) / zoom;
      let nextX = Math.round(origX + dx);
      let nextY = Math.round(origY + dy);

      // Gentle magnetic center snap within 6px
      const centerElX = nextX + el.width / 2;
      const centerPageX = state.canvasWidthPx / 2;
      if (Math.abs(centerElX - centerPageX) < 6) {
        nextX = Math.round(centerPageX - el.width / 2);
      }
      const centerElY = nextY + el.height / 2;
      const centerPageY = state.canvasHeightPx / 2;
      if (Math.abs(centerElY - centerPageY) < 6) {
        nextY = Math.round(centerPageY - el.height / 2);
      }

      onUpdateElement(page.id, el.id, { x: nextX, y: nextY });
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  // Canva-Grade 8-Handle Resize & Non-Destructive Edge Crop
  const startResizeDrag = (
    e: React.MouseEvent,
    page: CustomPage,
    el: CustomCanvasElement,
    dir: HandleDir
  ) => {
    if (page.locked || el.locked) return;
    e.stopPropagation();
    e.preventDefault();

    const startX = e.clientX;
    const startY = e.clientY;
    const origX = el.x;
    const origY = el.y;
    const origW = el.width;
    const origH = el.height;
    const origFontSize = el.fontSize || 36;
    const origRotRad = ((el.rotation || 0) * Math.PI) / 180;
    const cos = Math.cos(origRotRad);
    const sin = Math.sin(origRotRad);

    const origCropL = Math.max(0, Math.min(0.88, el.cropLeft || 0));
    const origCropT = Math.max(0, Math.min(0.88, el.cropTop || 0));
    const origCropR = Math.max(0, Math.min(0.88, el.cropRight || 0));
    const origCropB = Math.max(0, Math.min(0.88, el.cropBottom || 0));
    const origVisW = Math.max(0.08, 1 - origCropL - origCropR);
    const origVisH = Math.max(0.08, 1 - origCropT - origCropB);
    const fullW = origW / origVisW;
    const fullH = origH / origVisH;

    const isCorner = dir.length === 2;
    const isMedia = el.type === 'image' || el.type === 'video';
    const isProportionalCorner =
      isCorner && (isMedia || el.type === 'text' || el.type === 'graphic' || el.type === 'frame');

    if (!isCorner && isMedia) {
      setActiveCropPreviewId(el.id);
    }

    // Converts local edge deltas into rotated-world top-left + size while pinning opposite side/corner
    const applyLocalBounds = (dLeft: number, dRight: number, dTop: number, dBottom: number) => {
      const nextW = Math.max(16, Math.round(origW + dRight - dLeft));
      const nextH = Math.max(16, Math.round(origH + dBottom - dTop));
      const lsx = (dLeft + dRight) / 2;
      const lsy = (dTop + dBottom) / 2;
      const nextCx = origX + origW / 2 + lsx * cos - lsy * sin;
      const nextCy = origY + origH / 2 + lsx * sin + lsy * cos;
      return {
        x: Math.round(nextCx - nextW / 2),
        y: Math.round(nextCy - nextH / 2),
        width: nextW,
        height: nextH,
      };
    };

    const onMove = (ev: MouseEvent) => {
      const rawDx = (ev.clientX - startX) / zoom;
      const rawDy = (ev.clientY - startY) / zoom;
      const ldx = rawDx * cos + rawDy * sin;
      const ldy = -rawDx * sin + rawDy * cos;

      // 1) Corner Proportional Scaling (Opposite corner stays strictly anchored!)
      if (isProportionalCorner) {
        const deltaW = dir.includes('e') ? ldx : -ldx;
        const deltaH = dir.includes('s') ? ldy : -ldy;
        const relW = (origW + deltaW) / Math.max(1, origW);
        const relH = (origH + deltaH) / Math.max(1, origH);
        const rawScale =
          Math.abs(deltaW / Math.max(1, origW)) >= Math.abs(deltaH / Math.max(1, origH))
            ? relW
            : relH;

        const minScale =
          el.type === 'text'
            ? Math.max(48 / Math.max(1, origW), 22 / Math.max(1, origH), 8 / Math.max(8, origFontSize))
            : Math.max(28 / Math.max(1, origW), 28 / Math.max(1, origH));

        const scale = Math.max(minScale, rawScale);
        const targetW = Math.round(origW * scale);
        const targetH = Math.round(origH * scale);
        const dw = targetW - origW;
        const dh = targetH - origH;

        const dLeft = dir.includes('w') ? -dw : 0;
        const dRight = dir.includes('e') ? dw : 0;
        const dTop = dir.includes('n') ? -dh : 0;
        const dBottom = dir.includes('s') ? dh : 0;

        const bounds = applyLocalBounds(dLeft, dRight, dTop, dBottom);
        const patch: Partial<CustomCanvasElement> = { ...bounds };
        if (el.type === 'text') {
          patch.fontSize = Math.max(8, Math.min(240, Math.round(origFontSize * scale)));
        }
        onUpdateElement(page.id, el.id, patch);
        return;
      }

      // 2) Image / Video Edge Pill -> Fixed-in-place Non-Destructive Crop!
      if (isMedia && !isCorner) {
        const minCropW = Math.max(24, Math.round(fullW * 0.08));
        const minCropH = Math.max(24, Math.round(fullH * 0.08));
        let dLeft = 0;
        let dRight = 0;
        let dTop = 0;
        let dBottom = 0;
        let nextCropL = origCropL;
        let nextCropR = origCropR;
        let nextCropT = origCropT;
        let nextCropB = origCropB;

        if (dir === 'e') {
          const maxW = fullW * (1 - origCropL);
          const nextW = Math.max(minCropW, Math.min(maxW, origW + ldx));
          dRight = nextW - origW;
          nextCropR = Math.max(0, Math.min(0.88, 1 - origCropL - nextW / fullW));
        } else if (dir === 'w') {
          const maxW = fullW * (1 - origCropR);
          const nextW = Math.max(minCropW, Math.min(maxW, origW - ldx));
          dLeft = origW - nextW;
          nextCropL = Math.max(0, Math.min(0.88, 1 - origCropR - nextW / fullW));
        } else if (dir === 's') {
          const maxH = fullH * (1 - origCropT);
          const nextH = Math.max(minCropH, Math.min(maxH, origH + ldy));
          dBottom = nextH - origH;
          nextCropB = Math.max(0, Math.min(0.88, 1 - origCropT - nextH / fullH));
        } else if (dir === 'n') {
          const maxH = fullH * (1 - origCropB);
          const nextH = Math.max(minCropH, Math.min(maxH, origH - ldy));
          dTop = origH - nextH;
          nextCropT = Math.max(0, Math.min(0.88, 1 - origCropB - nextH / fullH));
        }

        const bounds = applyLocalBounds(dLeft, dRight, dTop, dBottom);
        onUpdateElement(page.id, el.id, {
          ...bounds,
          cropLeft: nextCropL,
          cropRight: nextCropR,
          cropTop: nextCropT,
          cropBottom: nextCropB,
        });
        return;
      }

      // 3) Text Left/Right Edge Pill -> Width Reflow + Auto-Fit Box Height (Canva Behavior)
      if (el.type === 'text' && (dir === 'w' || dir === 'e')) {
        const minTextW = 48;
        const nextW =
          dir === 'e'
            ? Math.max(minTextW, origW + ldx)
            : Math.max(minTextW, origW - ldx);
        const fittedH = measureTextBoxHeight(el, nextW);
        const dLeft = dir === 'w' ? origW - nextW : 0;
        const dRight = dir === 'e' ? nextW - origW : 0;
        const bounds = applyLocalBounds(dLeft, dRight, 0, fittedH - origH);
        onUpdateElement(page.id, el.id, bounds);
        return;
      }

      // 4) Text Top/Bottom Edge Pill or Shape Free Resize
      const minW = el.type === 'text' ? 48 : 20;
      const minH = el.type === 'text' ? Math.max(20, Math.round(origFontSize * 1.05)) : 20;

      let dLeft = 0;
      let dRight = 0;
      let dTop = 0;
      let dBottom = 0;

      if (dir.includes('e')) dRight = Math.max(minW - origW, ldx);
      if (dir.includes('w')) dLeft = Math.min(origW - minW, ldx);
      if (dir.includes('s')) dBottom = Math.max(minH - origH, ldy);
      if (dir.includes('n')) dTop = Math.min(origH - minH, ldy);

      const bounds = applyLocalBounds(dLeft, dRight, dTop, dBottom);
      onUpdateElement(page.id, el.id, bounds);
    };

    const onUp = () => {
      setActiveCropPreviewId(null);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  // Smooth Rotate Handle
  const startRotateDrag = (
    e: React.MouseEvent,
    page: CustomPage,
    el: CustomCanvasElement
  ) => {
    if (page.locked || el.locked) return;
    e.stopPropagation();
    e.preventDefault();
    const dom = elementDomRefs.current[el.id];
    if (!dom) return;
    const rect = dom.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    const onMove = (ev: MouseEvent) => {
      const rad = Math.atan2(ev.clientY - cy, ev.clientX - cx);
      let deg = Math.round((rad * 180) / Math.PI - 90);
      deg = ((deg % 360) + 360) % 360;
      if (deg > 180) deg -= 360;
      // Snap to 0, 90, -90, 180 within 4 deg
      for (const snap of [0, 90, -90, 180, -180, 45, -45]) {
        if (Math.abs(deg - snap) <= 3) {
          deg = snap;
          break;
        }
      }
      setRotateHud({ id: el.id, angle: deg });
      onUpdateElement(page.id, el.id, { rotation: deg });
    };

    const onUp = () => {
      setRotateHud(null);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleStageEyedropperClick = (e: React.MouseEvent, page: CustomPage, el?: CustomCanvasElement) => {
    if (!isEyedropperActive) return;
    e.stopPropagation();
    if (el) {
      const picked =
        el.color ||
        (el.fill && el.fill.startsWith('#') ? el.fill : null) ||
        el.strokeColor ||
        '#000000';
      onEyedropperPick(picked);
      return;
    }
    const bg = page.background.startsWith('#') ? page.background : '#FFFFFF';
    onEyedropperPick(bg);
  };

  return (
    <div
      className={`flex-1 flex flex-col overflow-hidden relative ${
        isEyedropperActive ? 'cursor-crosshair' : ''
      }`}
      onClick={() => {
        if (!isEyedropperActive) {
          setSelectedElementId(null);
          setEditingElementId(null);
        }
      }}
    >
      {/* Hidden input for populating photo frames */}
      <input
        ref={frameFileInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => {
          const target = pendingFrameSlotRef.current;
          if (target && e.target.files && e.target.files[0]) {
            onAssignFrameSlotFile(target.pageId, target.elementId, target.slotIndex, e.target.files[0]);
            e.target.value = '';
          }
          pendingFrameSlotRef.current = null;
        }}
        className="hidden"
      />

      {/* Multi-Page Scrollable Canvas Area */}
      <div className="flex-1 overflow-auto p-4 sm:p-8 flex flex-col items-center gap-8">
        {state.pages.map((page, pageIdx) => {
          const isPageActive = page.id === state.activePageId;
          const scaledW = Math.round(state.canvasWidthPx * zoom);
          const scaledH = Math.round(state.canvasHeightPx * zoom);

          return (
            <div
              key={page.id}
              className="flex flex-col items-center"
              onClick={(e) => {
                e.stopPropagation();
                onSelectPage(page.id);
                if (isEyedropperActive) {
                  handleStageEyedropperClick(e, page);
                } else {
                  setSelectedElementId(null);
                  setEditingElementId(null);
                }
              }}
            >
              {/* Canva Page Title & Action Header Bar (Matches Screenshot 2 & 4) */}
              <div
                style={{ width: `${Math.max(320, scaledW)}px` }}
                className="flex items-center justify-between gap-2 mb-2 px-1 select-none"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`text-xs font-extrabold whitespace-nowrap ${
                      isPageActive
                        ? 'text-slate-900 dark:text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Page {pageIdx + 1}
                  </span>
                  <span className="text-slate-400 text-xs">-</span>
                  <input
                    type="text"
                    value={page.title}
                    onChange={(e) => onUpdatePageMeta(page.id, { title: e.target.value })}
                    placeholder={lang === 'bn' ? 'পেইজের নাম লিখুন...' : 'Add page title'}
                    className="bg-transparent text-xs text-slate-600 dark:text-slate-300 placeholder:text-slate-400 outline-none focus:text-slate-900 dark:focus:text-white min-w-0 w-36 sm:w-52"
                  />
                </div>

                <div className="flex items-center gap-0.5 text-slate-500 dark:text-slate-300">
                  <button
                    type="button"
                    disabled={pageIdx === 0}
                    onClick={() => onMovePage(page.id, -1)}
                    className="p-1.5 rounded-lg hover:bg-white/80 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                    title={lang === 'bn' ? 'উপরে নিন' : 'Move page up'}
                  >
                    <ChevronUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={pageIdx === state.pages.length - 1}
                    onClick={() => onMovePage(page.id, 1)}
                    className="p-1.5 rounded-lg hover:bg-white/80 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                    title={lang === 'bn' ? 'নিচে নিন' : 'Move page down'}
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdatePageMeta(page.id, { hidden: !page.hidden })}
                    className={`p-1.5 rounded-lg hover:bg-white/80 dark:hover:bg-slate-800 cursor-pointer ${
                      page.hidden ? 'text-amber-600' : ''
                    }`}
                    title={page.hidden ? 'Show page' : 'Hide page'}
                  >
                    {page.hidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdatePageMeta(page.id, { locked: !page.locked })}
                    className={`p-1.5 rounded-lg hover:bg-white/80 dark:hover:bg-slate-800 cursor-pointer ${
                      page.locked ? 'text-[#D97706]' : ''
                    }`}
                    title={page.locked ? 'Unlock page' : 'Lock page'}
                  >
                    {page.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDuplicatePage(page.id)}
                    className="p-1.5 rounded-lg hover:bg-white/80 dark:hover:bg-slate-800 cursor-pointer"
                    title={lang === 'bn' ? 'ডুপ্লিকেট পেইজ' : 'Duplicate page'}
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  {state.pages.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeletePage(page.id)}
                      className="p-1.5 rounded-lg hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40 cursor-pointer"
                      title={lang === 'bn' ? 'পেইজ মুছুন' : 'Delete page'}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onAddPage(page.id)}
                    className="p-1.5 rounded-lg hover:bg-white/80 dark:hover:bg-slate-800 cursor-pointer"
                    title={lang === 'bn' ? 'নতুন পেইজ যোগ করুন' : 'Add page'}
                  >
                    <FilePlus2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Scaled Paper Surface */}
              {!page.hidden ? (
                <div
                  style={{ width: `${scaledW}px`, height: `${scaledH}px` }}
                  className={`relative glass-stage transition-shadow ${
                    isPageActive ? 'ring-2 ring-[#E58D00]/45' : ''
                  }`}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onSelectPage(page.id);
                    setContextMenu({
                      x: e.clientX,
                      y: e.clientY,
                      pageId: page.id,
                      elementId: null,
                    });
                  }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const dx = Math.round((e.clientX - rect.left) / zoom);
                      const dy = Math.round((e.clientY - rect.top) / zoom);
                      onDropFilesToPage(page.id, e.dataTransfer.files, dx, dy);
                    }
                  }}
                >
                  {/* Logical Unscaled Coordinate Surface (Strict Layer Z-Order Inside Page Bounds) */}
                  <div
                    style={{
                      width: `${state.canvasWidthPx}px`,
                      height: `${state.canvasHeightPx}px`,
                      transform: `scale(${zoom})`,
                      transformOrigin: 'top left',
                      background: page.background || '#ffffff',
                    }}
                    className="relative overflow-hidden"
                  >
                    {page.elements.map((el, elIdx) => {
                      const isSelected = selectedElementId === el.id && isPageActive;
                      const isEditing = editingElementId === el.id;

                      return (
                        <div
                          key={el.id}
                          data-custom-el-id={el.id}
                          ref={(node) => {
                            elementDomRefs.current[el.id] = node;
                          }}
                          onMouseDown={(e) => {
                            if (isEyedropperActive) {
                              handleStageEyedropperClick(e, page, el);
                              return;
                            }
                            startMoveDrag(e, page, el);
                          }}
                          onClick={(e) => e.stopPropagation()}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            if (el.type === 'text' && !el.isPageNumber && !page.locked && !el.locked) {
                              setEditingElementId(el.id);
                            }
                          }}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            onSelectPage(page.id);
                            setSelectedElementId(el.id);
                            setContextMenu({
                              x: e.clientX,
                              y: e.clientY,
                              pageId: page.id,
                              elementId: el.id,
                            });
                          }}
                          style={{
                            position: 'absolute',
                            left: `${el.x}px`,
                            top: `${el.y}px`,
                            width: `${el.width}px`,
                            height: `${el.height}px`,
                            transform: `rotate(${el.rotation || 0}deg)`,
                            transformOrigin: 'center center',
                            zIndex: elIdx + 1,
                            cursor: el.locked ? 'not-allowed' : isEditing ? 'text' : 'move',
                          }}
                          className="group"
                        >
                          <CustomElementRenderer
                            element={el}
                            pageNumber={pageIdx + 1}
                            interactive={true}
                            isEditing={isEditing}
                            onTextChange={(nextText) =>
                              onUpdateElement(page.id, el.id, { text: nextText })
                            }
                            onFinishEdit={() => setEditingElementId(null)}
                            onAssignFrameSlot={(elId, slotIdx) => {
                              pendingFrameSlotRef.current = {
                                pageId: page.id,
                                elementId: elId,
                                slotIndex: slotIdx,
                              };
                              frameFileInputRef.current?.click();
                            }}
                            onToggleVideoMute={(elId) =>
                              onUpdateElement(page.id, elId, { muted: !(el.muted ?? true) })
                            }
                          />

                          {!isSelected && !page.locked && (
                            <div className="pointer-events-none absolute inset-0 border border-transparent group-hover:border-[#E58D00]/70 transition-colors" />
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Unclipped Selection & Handles Overlay Layer (Always visible & grabbable regardless of z-order or top-edge proximity) */}
                  {isPageActive &&
                    (() => {
                      const selIdx = page.elements.findIndex((e) => e.id === selectedElementId);
                      if (selIdx < 0) return null;
                      const selEl = page.elements[selIdx];
                      const cropL = selEl.cropLeft || 0;
                      const cropT = selEl.cropTop || 0;
                      const cropR = selEl.cropRight || 0;
                      const cropB = selEl.cropBottom || 0;
                      const visW = Math.max(0.08, 1 - cropL - cropR);
                      const visH = Math.max(0.08, 1 - cropT - cropB);

                      return (
                        <div
                          style={{
                            width: `${state.canvasWidthPx}px`,
                            height: `${state.canvasHeightPx}px`,
                            transform: `scale(${zoom})`,
                            transformOrigin: 'top left',
                          }}
                          className="pointer-events-none absolute inset-0 z-30"
                        >
                          <div
                            style={{
                              position: 'absolute',
                              left: `${selEl.x}px`,
                              top: `${selEl.y}px`,
                              width: `${selEl.width}px`,
                              height: `${selEl.height}px`,
                              transform: `rotate(${selEl.rotation || 0}deg)`,
                              transformOrigin: 'center center',
                            }}
                            className="pointer-events-none"
                          >
                            {/* Canva Ghost Preview while Edge-Cropping Image */}
                            {activeCropPreviewId === selEl.id &&
                              selEl.type === 'image' &&
                              selEl.src && (
                                <img
                                  src={selEl.src}
                                  alt=""
                                  draggable={false}
                                  style={{
                                    position: 'absolute',
                                    left: `${-(cropL / visW) * 100}%`,
                                    top: `${-(cropT / visH) * 100}%`,
                                    width: `${(100 / visW)}%`,
                                    height: `${(100 / visH)}%`,
                                    maxWidth: 'none',
                                    maxHeight: 'none',
                                    opacity: 0.28,
                                    pointerEvents: 'none',
                                    outline: '1px dashed #E58D00',
                                  }}
                                />
                              )}

                            {/* Selection Border */}
                            <div className="pointer-events-none absolute inset-0 border-[2px] border-[#E58D00]" />

                            {/* Top Floating Pill (Lock, Duplicate, Bring Forward, Send Backward, Delete) */}
                            <div
                              onMouseDown={(e) => e.stopPropagation()}
                              style={{
                                transform: `translateX(-50%) scale(${Math.min(1.35, Math.max(0.75, 1 / zoom))})`,
                                transformOrigin: 'bottom center',
                              }}
                              className="pointer-events-auto absolute -top-11 left-1/2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-full px-1.5 py-1 flex items-center gap-0.5 shadow-lg z-40 whitespace-nowrap"
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateElement(page.id, selEl.id, { locked: !selEl.locked })
                                }
                                className={`p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer ${
                                  selEl.locked ? 'text-[#D97706]' : 'text-slate-700 dark:text-slate-200'
                                }`}
                                title={selEl.locked ? 'Unlock' : 'Lock'}
                              >
                                {selEl.locked ? (
                                  <Lock className="w-3.5 h-3.5" />
                                ) : (
                                  <Unlock className="w-3.5 h-3.5" />
                                )}
                              </button>
                              {onCopyElement && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onCopyElement(page.id, selEl.id, elementDomRefs.current[selEl.id])
                                  }
                                  className="p-1.5 rounded-full hover:bg-amber-50 dark:hover:bg-amber-950/40 text-slate-700 hover:text-[#D97706] dark:text-slate-200 cursor-pointer"
                                  title={lang === 'bn' ? 'কপি করুন (Ctrl+C)' : 'Copy (Ctrl+C)'}
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onDuplicateElement(page.id, selEl.id)}
                                className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
                                title={lang === 'bn' ? 'ডুপ্লিকেট (Ctrl+D)' : 'Duplicate (Ctrl+D)'}
                              >
                                <CopyPlus className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={selIdx >= page.elements.length - 1}
                                onClick={() => onReorderElement(page.id, selEl.id, 'forward')}
                                className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 text-slate-700 dark:text-slate-200 cursor-pointer"
                                title={lang === 'bn' ? 'সামনে আনুন' : 'Bring Forward'}
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={selIdx <= 0}
                                onClick={() => onReorderElement(page.id, selEl.id, 'backward')}
                                className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 text-slate-700 dark:text-slate-200 cursor-pointer"
                                title={lang === 'bn' ? 'পিছনে নিন' : 'Send Backward'}
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteElement(page.id, selEl.id)}
                                className="p-1.5 rounded-full hover:bg-red-50 text-red-600 cursor-pointer"
                                title="Delete"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            {/* 8 Handles & Bottom Rotate/Move */}
                            {!selEl.locked && (
                              <>
                                {(
                                  [
                                    ['nw', '-top-1.5 -left-1.5 cursor-nwse-resize'],
                                    ['ne', '-top-1.5 -right-1.5 cursor-nesw-resize'],
                                    ['se', '-bottom-1.5 -right-1.5 cursor-nwse-resize'],
                                    ['sw', '-bottom-1.5 -left-1.5 cursor-nesw-resize'],
                                  ] as [HandleDir, string][]
                                ).map(([dir, posClass]) => (
                                  <div
                                    key={dir}
                                    onMouseDown={(e) => startResizeDrag(e, page, selEl, dir)}
                                    className={`pointer-events-auto absolute w-3.5 h-3.5 rounded-full bg-white border-2 border-[#E58D00] shadow-sm z-40 ${posClass}`}
                                  />
                                ))}

                                {/* 4 Edge Pill Handles (Crop for Image/Video, Reflow for Text, Resize for Shape) */}
                                <div
                                  onMouseDown={(e) => startResizeDrag(e, page, selEl, 'n')}
                                  className="pointer-events-auto absolute -top-1 left-1/2 -translate-x-1/2 w-5 h-2 rounded-full bg-white border border-[#E58D00] shadow-sm cursor-ns-resize z-40"
                                />
                                <div
                                  onMouseDown={(e) => startResizeDrag(e, page, selEl, 's')}
                                  className="pointer-events-auto absolute -bottom-1 left-1/2 -translate-x-1/2 w-5 h-2 rounded-full bg-white border border-[#E58D00] shadow-sm cursor-ns-resize z-40"
                                />
                                <div
                                  onMouseDown={(e) => startResizeDrag(e, page, selEl, 'w')}
                                  className="pointer-events-auto absolute top-1/2 -left-1 -translate-y-1/2 w-2 h-5 rounded-full bg-white border border-[#E58D00] shadow-sm cursor-ew-resize z-40"
                                />
                                <div
                                  onMouseDown={(e) => startResizeDrag(e, page, selEl, 'e')}
                                  className="pointer-events-auto absolute top-1/2 -right-1 -translate-y-1/2 w-2 h-5 rounded-full bg-white border border-[#E58D00] shadow-sm cursor-ew-resize z-40"
                                />

                                {/* Bottom Rotate & Move Circular Handles */}
                                <div
                                  style={{
                                    transform: `translateX(-50%) scale(${Math.min(1.35, Math.max(0.75, 1 / zoom))})`,
                                    transformOrigin: 'top center',
                                  }}
                                  className="pointer-events-auto absolute -bottom-11 left-1/2 flex items-center gap-2 z-40"
                                >
                                  <button
                                    type="button"
                                    onMouseDown={(e) => startRotateDrag(e, page, selEl)}
                                    className="w-7 h-7 rounded-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 flex items-center justify-center shadow-md hover:border-[#E58D00] cursor-grab active:cursor-grabbing"
                                    title="Rotate"
                                  >
                                    <RotateCw className="w-3.5 h-3.5" />
                                  </button>
                                  <div
                                    onMouseDown={(e) => startMoveDrag(e, page, selEl)}
                                    className="w-7 h-7 rounded-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 flex items-center justify-center shadow-md hover:border-[#E58D00] cursor-move"
                                    title="Move"
                                  >
                                    <Move className="w-3.5 h-3.5" />
                                  </div>
                                  {rotateHud && rotateHud.id === selEl.id && (
                                    <span className="px-2 py-0.5 rounded-full bg-slate-900 text-white text-[10px] font-bold shadow">
                                      {rotateHud.angle}°
                                    </span>
                                  )}
                                </div>
                              </>
                            )}
                          </div>
                        </div>
                      );
                    })()}
                </div>
              ) : (
                <div
                  style={{ width: `${Math.max(320, scaledW)}px` }}
                  className="py-5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/60 dark:bg-slate-900/40 text-center text-xs text-slate-500"
                >
                  {lang === 'bn' ? 'এই পেইজটি লুকানো আছে — চোখের আইকনে ক্লিক করে দেখুন' : 'Page hidden — click the eye icon to show'}
                </div>
              )}
            </div>
          );
        })}

        {/* Bottom "+ Add page" Button (Matches Screenshot 3) */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onAddPage();
          }}
          style={{ width: `${Math.max(300, Math.round(state.canvasWidthPx * zoom))}px` }}
          className="py-2.5 px-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:border-[#E58D00] text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center justify-center gap-2 shadow-xs cursor-pointer transition"
        >
          <Plus className="w-4 h-4" />
          <span>{lang === 'bn' ? 'নতুন পেইজ যোগ করুন' : 'Add page'}</span>
        </button>
      </div>

      {/* Right-Click Context Menu */}
      {contextMenu && (
        <div
          style={{
            left: `${Math.max(8, Math.min(contextMenu.x, (typeof window !== 'undefined' ? window.innerWidth : 1280) - 230))}px`,
            top: `${Math.max(8, Math.min(contextMenu.y, (typeof window !== 'undefined' ? window.innerHeight : 720) - (contextMenu.elementId ? 280 : 60)))}px`,
          }}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-50 w-56 glass-dropdown rounded-xl py-1.5 text-xs text-slate-800 dark:text-slate-100 shadow-2xl"
        >
          {contextMenu.elementId && onCopyElement && (
            <button
              type="button"
              onClick={() => {
                const elId = contextMenu.elementId!;
                onCopyElement(contextMenu.pageId, elId, elementDomRefs.current[elId]);
                setContextMenu(null);
              }}
              className="w-full text-left px-3 py-2 hover:bg-amber-50 dark:hover:bg-amber-950/30 flex items-center justify-between gap-2 cursor-pointer font-semibold"
            >
              <span className="flex items-center gap-2">
                <Copy className="w-3.5 h-3.5 text-[#D97706]" />
                <span>{lang === 'bn' ? 'কপি করুন' : 'Copy'}</span>
              </span>
              <span className="text-[10px] font-mono text-slate-400">Ctrl+C</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              onPasteToPage(contextMenu.pageId);
              setContextMenu(null);
            }}
            className="w-full text-left px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-2 cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <ClipboardPaste className="w-3.5 h-3.5 text-[#D97706]" />
              <span>{lang === 'bn' ? 'পেস্ট করুন' : contextMenu.elementId ? 'Paste' : 'Paste Photo / Text'}</span>
            </span>
            <span className="text-[10px] font-mono text-slate-400">Ctrl+V</span>
          </button>

          {contextMenu.elementId && (
            <>
              <button
                type="button"
                onClick={() => {
                  onDuplicateElement(contextMenu.pageId, contextMenu.elementId!);
                  setContextMenu(null);
                }}
                className="w-full text-left px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-2 cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <CopyPlus className="w-3.5 h-3.5 text-slate-500" />
                  <span>{lang === 'bn' ? 'ডুপ্লিকেট' : 'Duplicate'}</span>
                </span>
                <span className="text-[10px] font-mono text-slate-400">Ctrl+D</span>
              </button>
              <div className="h-px bg-slate-200 dark:bg-slate-700 my-1" />
              <button
                type="button"
                onClick={() => {
                  onReorderElement(contextMenu.pageId, contextMenu.elementId!, 'forward');
                  setContextMenu(null);
                }}
                className="w-full text-left px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5 text-slate-500" />
                <span>{lang === 'bn' ? 'সামনে আনুন' : 'Bring Forward'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onReorderElement(contextMenu.pageId, contextMenu.elementId!, 'backward');
                  setContextMenu(null);
                }}
                className="w-full text-left px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5 text-slate-500" />
                <span>{lang === 'bn' ? 'পিছনে নিন' : 'Send Backward'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteElement(contextMenu.pageId, contextMenu.elementId!);
                  setContextMenu(null);
                }}
                className="w-full text-left px-3 py-2 hover:bg-red-50 dark:hover:bg-red-950/30 text-red-600 flex items-center gap-2 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'মুছে ফেলুন' : 'Delete'}</span>
              </button>
            </>
          )}
        </div>
      )}

      {/* Bottom Canva Zoom & Pages Bar (Matches Screenshot 2 & 3) */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="px-4 py-2 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0 text-xs"
      >
        <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
          <span className="font-mono text-[11px]">
            {state.canvasWidthPx}×{state.canvasHeightPx} px
          </span>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <input
              type="range"
              min={20}
              max={150}
              value={Math.round(zoom * 100)}
              onChange={(e) => setZoom(() => Number(e.target.value) / 100)}
              className="w-24 sm:w-32 canva-zoom-slider cursor-pointer"
            />
            <span className="w-10 text-right font-mono font-bold text-slate-700 dark:text-slate-200">
              {Math.round(zoom * 100)}%
            </span>
          </div>

          <button
            type="button"
            onClick={() => setGridOverviewOpen(true)}
            className="px-2.5 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Grid className="w-3.5 h-3.5" />
            <span>
              Pages {activePageIdx + 1} / {state.pages.length}
            </span>
          </button>

          <button
            type="button"
            onClick={onFitZoom}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
            title="Fit Zoom"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Grid Overview Modal */}
      {gridOverviewOpen && (
        <div
          onClick={() => setGridOverviewOpen(false)}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="glass-modal rounded-2xl w-full max-w-4xl max-h-[85vh] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-800 dark:text-white">
                {lang === 'bn'
                  ? `সবগুলো পেইজ (${state.pages.length})`
                  : `All Pages (${state.pages.length})`}
              </h3>
              <button
                type="button"
                onClick={() => setGridOverviewOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {state.pages.map((pg, idx) => (
                <div
                  key={`grid-${pg.id}`}
                  onClick={() => {
                    onSelectPage(pg.id);
                    setGridOverviewOpen(false);
                  }}
                  className={`rounded-xl border-2 p-2 cursor-pointer transition ${
                    pg.id === state.activePageId
                      ? 'border-[#E58D00] bg-[#FFF4E0]/60 dark:bg-amber-950/20'
                      : 'border-slate-200 dark:border-slate-700 hover:border-[#E58D00]/60'
                  }`}
                >
                  <div
                    className="w-full aspect-[3/4] rounded-lg border border-slate-200 overflow-hidden relative"
                    style={{ background: pg.background || '#ffffff' }}
                  >
                    <div
                      style={{
                        width: `${state.canvasWidthPx}px`,
                        height: `${state.canvasHeightPx}px`,
                        transform: 'scale(0.18)',
                        transformOrigin: 'top left',
                      }}
                      className="relative pointer-events-none"
                    >
                      {pg.elements.map((el) => (
                        <div
                          key={el.id}
                          style={{
                            position: 'absolute',
                            left: `${el.x}px`,
                            top: `${el.y}px`,
                            width: `${el.width}px`,
                            height: `${el.height}px`,
                            transform: `rotate(${el.rotation || 0}deg)`,
                          }}
                        >
                          <CustomElementRenderer element={el} pageNumber={idx + 1} />
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-xs font-bold">
                    <span className="truncate">
                      Page {idx + 1}
                      {pg.title ? ` · ${pg.title}` : ''}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {pg.elements.length}
                    </span>
                  </div>
                </div>
              ))}

              <button
                type="button"
                onClick={() => onAddPage()}
                className="aspect-[3/4] rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-[#E58D00] flex flex-col items-center justify-center gap-2 text-xs font-bold text-slate-500 hover:text-[#D97706] cursor-pointer"
              >
                <Plus className="w-6 h-6" />
                <span>{lang === 'bn' ? 'নতুন পেইজ' : 'Add Page'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
