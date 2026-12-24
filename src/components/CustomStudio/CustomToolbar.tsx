import React, { useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Bold,
  CaseSensitive,
  ChevronDown,
  Crop,
  Eraser,
  FlipHorizontal,
  FlipVertical,
  ImagePlus,
  Italic,
  Layers,
  List,
  ListOrdered,
  Loader2,
  Minus,
  PaintRoller,
  Plus,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Square,
  Strikethrough,
  Type,
  Underline,
  Upload,
} from 'lucide-react';
import {
  CustomAnimationType,
  CustomCanvasElement,
  CustomColorTarget,
  CustomFontAsset,
  CustomPage,
  CustomTextEffectType,
} from '../../types';
import { CUSTOM_BUILTIN_FONTS } from '../../utils/customStudioData';
import { ClayIcon } from '../ui/ClayIcons';

interface CustomToolbarProps {
  lang: 'bn' | 'en';
  selectedElement: CustomCanvasElement | null;
  activePage: CustomPage;
  customFonts: CustomFontAsset[];
  onUpdateElement: (patch: Partial<CustomCanvasElement>) => void;
  onOpenColorTarget: (target: CustomColorTarget) => void;
  onOpenFontUpload: () => void;
  onLayerAction: (action: 'front' | 'forward' | 'backward' | 'back') => void;
  onAlignOnPage: (align: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom') => void;
  isStyleCopyArmed: boolean;
  onToggleCopyStyle: () => void;
  onQuickAddText: () => void;
  onQuickAddShape: () => void;
  // Image-specific Canva toolbar callbacks
  isImageEditOpen?: boolean;
  isImageProcessing?: boolean;
  onToggleImageEdit?: () => void;
  onReplaceImage?: () => void;
  onRunBgRemover?: () => void;
  onOpenMagicEraser?: () => void;
  onSelectPhotoColorSwatch?: (hex: string) => void;
}

type OpenPopover =
  | null
  | 'font'
  | 'border'
  | 'corner'
  | 'crop'
  | 'flip'
  | 'spacing'
  | 'opacity'
  | 'effects'
  | 'animate'
  | 'position';

export const CustomToolbar: React.FC<CustomToolbarProps> = ({
  lang,
  selectedElement,
  activePage,
  customFonts,
  onUpdateElement,
  onOpenColorTarget,
  onOpenFontUpload,
  onLayerAction,
  onAlignOnPage,
  isStyleCopyArmed,
  onToggleCopyStyle,
  onQuickAddText,
  onQuickAddShape,
  isImageEditOpen = false,
  isImageProcessing = false,
  onToggleImageEdit,
  onReplaceImage,
  onRunBgRemover,
  onOpenMagicEraser,
  onSelectPhotoColorSwatch,
}) => {
  const [openPop, setOpenPop] = useState<OpenPopover>(null);

  const togglePop = (p: OpenPopover) => {
    setOpenPop((prev) => (prev === p ? null : p));
  };

  if (!selectedElement) {
    return (
      <div className="px-3 py-2 flex items-center justify-center shrink-0">
        <div className="glass-strip rounded-2xl px-3 py-1.5 flex items-center gap-2 flex-wrap shadow-sm">
          <button
            type="button"
            onClick={() => onOpenColorTarget({ kind: 'page-bg', pageId: activePage.id })}
            className="flex items-center gap-2 px-2.5 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            title={lang === 'bn' ? 'পেইজ ব্যাকগ্রাউন্ড রঙ' : 'Page background color'}
          >
            <span
              className="w-5 h-5 rounded-md border border-slate-300 shadow-2xs"
              style={{ background: activePage.background || '#ffffff' }}
            />
            <span>{lang === 'bn' ? 'ব্যাকগ্রাউন্ড' : 'Background'}</span>
          </button>

          <div className="w-px h-5 bg-slate-200 dark:bg-slate-700" />

          <button
            type="button"
            onClick={onQuickAddText}
            className="px-2.5 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
          >
            <Type className="w-3.5 h-3.5 text-[#2563EB]" />
            <span>{lang === 'bn' ? 'টেক্সট যোগ করুন' : '+ Text'}</span>
          </button>

          <button
            type="button"
            onClick={onQuickAddShape}
            className="px-2.5 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
          >
            <Square className="w-3.5 h-3.5 text-[#111827] dark:text-blue-300" />
            <span>{lang === 'bn' ? 'শেপ যোগ করুন' : '+ Shape'}</span>
          </button>
        </div>
      </div>
    );
  }

  const isText = selectedElement.type === 'text';
  const isMedia = selectedElement.type === 'image' || selectedElement.type === 'video';
  const isShapeOrGraphic = selectedElement.type === 'shape' || selectedElement.type === 'graphic';
  const hasCrop =
    isMedia &&
    ((selectedElement.cropLeft || 0) > 0.005 ||
      (selectedElement.cropRight || 0) > 0.005 ||
      (selectedElement.cropTop || 0) > 0.005 ||
      (selectedElement.cropBottom || 0) > 0.005);
  const selLayerIdx = activePage.elements.findIndex((e) => e.id === selectedElement.id);
  const totalLayers = activePage.elements.length;
  const isBold = selectedElement.fontWeight === 'bold';
  const isItalic = selectedElement.fontStyle === 'italic';
  const hasUnderline = (selectedElement.textDecoration || '').includes('underline');
  const hasStrike = (selectedElement.textDecoration || '').includes('line-through');

  const toggleTextDecoration = (token: 'underline' | 'line-through') => {
    const parts = new Set(
      (selectedElement.textDecoration || '')
        .split(' ')
        .filter((p) => p === 'underline' || p === 'line-through')
    );
    if (parts.has(token)) parts.delete(token);
    else parts.add(token);
    onUpdateElement({
      textDecoration: parts.size > 0 ? (Array.from(parts).join(' ') as CustomCanvasElement['textDecoration']) : 'none',
    });
  };

  const cycleCase = () => {
    const order: CustomCanvasElement['textTransform'][] = ['none', 'uppercase', 'capitalize', 'lowercase'];
    const idx = order.indexOf(selectedElement.textTransform || 'none');
    onUpdateElement({ textTransform: order[(idx + 1) % order.length] });
  };

  const cycleAlign = () => {
    const order: CustomCanvasElement['textAlign'][] = ['left', 'center', 'right', 'justify'];
    const idx = order.indexOf(selectedElement.textAlign || 'center');
    onUpdateElement({ textAlign: order[(idx + 1) % order.length] });
  };

  const cycleList = () => {
    const order: CustomCanvasElement['listStyle'][] = ['none', 'disc', 'decimal'];
    const idx = order.indexOf(selectedElement.listStyle || 'none');
    onUpdateElement({ listStyle: order[(idx + 1) % order.length] });
  };

  return (
    <div className="px-3 py-2 flex items-center justify-center shrink-0 relative z-30">
      {openPop && (
        <div
          className="fixed inset-0 z-20"
          onClick={() => setOpenPop(null)}
        />
      )}

      <div className="glass-strip rounded-2xl px-2.5 py-1.5 flex items-center gap-1 flex-wrap justify-center relative z-30">
        {/* IMAGE TOOLBAR (Matches Screenshot 1: Edit | Replace | BG Remover | Eraser | Photo Colors | Border | Corner | Crop | Flip | Opacity | Animate | Position | Style) */}
        {selectedElement.type === 'image' && (
          <>
            <button
              type="button"
              onClick={() => {
                setOpenPop(null);
                onToggleImageEdit?.();
              }}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0 ${
                isImageEditOpen
                  ? 'bg-[#111827] text-blue-300 dark:bg-[#2563EB] dark:text-white shadow-xs'
                  : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100'
              }`}
              title={lang === 'bn' ? 'ছবি এডিট ও অ্যাডজাস্ট' : 'Edit & Adjust Image'}
            >
              <ClayIcon name="sliders" className="w-4.5 h-4.5 shrink-0" />
              <span>{lang === 'bn' ? 'এডিট' : 'Edit'}</span>
            </button>

            <div className="w-px h-5 bg-[#E6EDF7] dark:bg-slate-700 mx-0.5" />

            <button
              type="button"
              onClick={() => {
                setOpenPop(null);
                onReplaceImage?.();
              }}
              className="px-2.5 py-1.5 rounded-full text-xs font-semibold hover:bg-[#EEF4FF] dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition"
              title={lang === 'bn' ? 'নতুন ছবি দিয়ে বদলান' : 'Replace image'}
            >
              <ClayIcon name="image" className="w-4.5 h-4.5 shrink-0" />
              <span>{lang === 'bn' ? 'বদলান' : 'Replace'}</span>
            </button>

            <button
              type="button"
              disabled={isImageProcessing}
              onClick={() => {
                setOpenPop(null);
                onRunBgRemover?.();
              }}
              className="px-2.5 py-1.5 rounded-full text-xs font-semibold hover:bg-[#EAF2FF] dark:hover:bg-blue-950/40 text-slate-800 dark:text-slate-100 hover:text-[#2563EB] flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0 transition"
              title={lang === 'bn' ? 'ব্যাকগ্রাউন্ড রিমুভ করুন' : 'Remove Background'}
            >
              {isImageProcessing ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#2563EB]" />
              ) : (
                <ClayIcon name="scissors" className="w-4.5 h-4.5 shrink-0" />
              )}
              <span>{lang === 'bn' ? 'বিজি রিমুভ' : 'BG Remover'}</span>
            </button>

            <button
              type="button"
              disabled={isImageProcessing}
              onClick={() => {
                setOpenPop(null);
                onOpenMagicEraser?.();
              }}
              className="px-2.5 py-1.5 rounded-full text-xs font-semibold hover:bg-[#EEF4FF] dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0 transition"
              title={lang === 'bn' ? 'ম্যাজিক ইরেজার দিয়ে অপ্রয়োজনীয় অংশ মুছুন' : 'Magic Eraser'}
            >
              <ClayIcon name="eraser" className="w-4.5 h-4.5 shrink-0" />
              <span>{lang === 'bn' ? 'ইরেজার' : 'Eraser'}</span>
            </button>

            {/* Extracted Photo Color Circles */}
            {selectedElement.extractedColors && selectedElement.extractedColors.length > 0 && (
              <div className="flex items-center gap-1 px-1">
                {selectedElement.extractedColors.slice(0, 4).map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => {
                      setOpenPop(null);
                      onSelectPhotoColorSwatch?.(hex);
                    }}
                    title={lang === 'bn' ? `${hex} রঙ পরিবর্তন করুন` : `Edit ${hex} color`}
                    className="w-5 h-5 rounded-full border border-slate-300 dark:border-slate-600 shadow-2xs hover:scale-110 transition cursor-pointer shrink-0"
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            )}
          </>
        )}

        {/* Shape/Graphic Fill Swatch */}
        {isShapeOrGraphic && (
          <button
            type="button"
            onClick={() => {
              setOpenPop(null);
              onOpenColorTarget({ kind: 'fill', elementId: selectedElement.id });
            }}
            className="px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
            title={lang === 'bn' ? 'রঙ বদলান' : 'Fill Color'}
          >
            <span
              className="w-5 h-5 rounded-full border border-slate-300 shadow-2xs"
              style={{ background: selectedElement.fill || '#94A3B8' }}
            />
          </button>
        )}

        {/* Border Style (Shapes / Images / Videos) */}
        {(selectedElement.type === 'shape' ||
          selectedElement.type === 'image' ||
          selectedElement.type === 'video') && (
          <div className="relative">
            <button
              type="button"
              onClick={() => togglePop('border')}
              className={`p-1.5 rounded-lg text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 cursor-pointer ${
                openPop === 'border' || (selectedElement.strokeWidth || 0) > 0
                  ? 'bg-[#EAF2FF] text-[#2563EB]'
                  : 'text-slate-700 dark:text-slate-200'
              }`}
              title={lang === 'bn' ? 'বর্ডার ও স্ট্রোক' : 'Border style & weight'}
            >
              {/* Border lines weight icon */}
              <svg viewBox="0 0 18 18" className="w-4 h-4 fill-current">
                <rect x="2" y="2.5" width="14" height="1.5" rx="0.75" />
                <rect x="2" y="6.5" width="14" height="2.2" rx="1" />
                <rect x="2" y="11.5" width="14" height="3.5" rx="1" />
              </svg>
            </button>

            {openPop === 'border' && (
              <div className="glass-dropdown studio-dropdown-enter absolute left-0 top-full mt-2 w-60 rounded-xl p-3 space-y-3 z-40">
                <div>
                  <div className="flex items-center justify-between text-xs font-bold mb-1">
                    <span>{lang === 'bn' ? 'বর্ডার সাইজ' : 'Border weight'}</span>
                    <span className="tabular-nums">{selectedElement.strokeWidth || 0}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={16}
                    value={selectedElement.strokeWidth || 0}
                    onChange={(e) =>
                      onUpdateElement({
                        strokeWidth: Number(e.target.value),
                        strokeColor: selectedElement.strokeColor || '#111827',
                      })
                    }
                    className="w-full canva-zoom-slider"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  {(['solid', 'dashed', 'dotted'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => onUpdateElement({ strokeStyle: st })}
                      className={`flex-1 py-1 rounded-lg text-[11px] font-bold border cursor-pointer capitalize ${
                        (selectedElement.strokeStyle || 'solid') === st
                          ? 'border-[#2563EB] bg-[#EAF2FF] text-[#2563EB]'
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      setOpenPop(null);
                      onOpenColorTarget({ kind: 'stroke', elementId: selectedElement.id });
                    }}
                    className="w-7 h-7 rounded-full border border-slate-300 shrink-0 cursor-pointer"
                    style={{ backgroundColor: selectedElement.strokeColor || '#111827' }}
                    title="Border Color"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Corner Rounding (Images / Shapes / Videos) */}
        {(selectedElement.type === 'shape' ||
          selectedElement.type === 'image' ||
          selectedElement.type === 'video') && (
          <div className="relative">
            <button
              type="button"
              onClick={() => togglePop('corner')}
              className={`p-1.5 rounded-lg text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center cursor-pointer ${
                openPop === 'corner' || (selectedElement.borderRadius || 0) > 0
                  ? 'bg-[#EAF2FF] text-[#2563EB]'
                  : 'text-slate-700 dark:text-slate-200'
              }`}
              title={lang === 'bn' ? 'কোণা রাউন্ডিং' : 'Corner rounding'}
            >
              <svg viewBox="0 0 18 18" className="w-4 h-4 fill-none stroke-current" strokeWidth="1.8" strokeLinecap="round">
                <path d="M4,14 V9 A5,5 0 0 1 9,4 H14" />
              </svg>
            </button>
            {openPop === 'corner' && (
              <div className="glass-dropdown studio-dropdown-enter absolute left-0 top-full mt-2 w-56 rounded-xl p-3 space-y-2 z-40">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span>{lang === 'bn' ? 'কোণা রাউন্ডিং' : 'Corner rounding'}</span>
                  <span className="tabular-nums">{selectedElement.borderRadius || 0}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={120}
                  value={selectedElement.borderRadius || 0}
                  onChange={(e) => onUpdateElement({ borderRadius: Number(e.target.value) })}
                  className="w-full canva-zoom-slider"
                />
                <div className="grid grid-cols-4 gap-1 pt-0.5">
                  {[0, 12, 28, 120].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => onUpdateElement({ borderRadius: r })}
                      className="py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[10px] font-bold hover:border-[#2563EB] cursor-pointer"
                    >
                      {r === 120 ? 'Pill' : `${r}px`}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Crop Popover & Quick Aspect Crop for Image / Video */}
        {isMedia && (
          <div className="relative">
            <button
              type="button"
              onClick={() => togglePop('crop')}
              className={`p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer flex items-center gap-1 text-xs font-semibold ${
                openPop === 'crop' || hasCrop
                  ? 'bg-[#EAF2FF] dark:bg-blue-950/40 text-[#2563EB]'
                  : 'text-slate-700 dark:text-slate-200'
              }`}
              title={lang === 'bn' ? 'ছবি ক্রপ করুন' : 'Crop'}
            >
              <ClayIcon name="crop" className="w-4 h-4" />
            </button>

            {openPop === 'crop' && (
              <div className="glass-dropdown studio-dropdown-enter absolute left-0 top-full mt-2 w-64 rounded-xl p-3 space-y-2.5 z-40">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span>{lang === 'bn' ? 'ছবি ক্রপ' : 'Crop image'}</span>
                  {hasCrop && (
                    <button
                      type="button"
                      onClick={() => {
                        const cL = selectedElement.cropLeft || 0;
                        const cT = selectedElement.cropTop || 0;
                        const cR = selectedElement.cropRight || 0;
                        const cB = selectedElement.cropBottom || 0;
                        const visW = Math.max(0.08, 1 - cL - cR);
                        const visH = Math.max(0.08, 1 - cT - cB);
                        const fullW = Math.round(selectedElement.width / visW);
                        const fullH = Math.round(selectedElement.height / visH);
                        onUpdateElement({
                          x: Math.round(selectedElement.x - cL * fullW),
                          y: Math.round(selectedElement.y - cT * fullH),
                          width: fullW,
                          height: fullH,
                          cropLeft: 0,
                          cropRight: 0,
                          cropTop: 0,
                          cropBottom: 0,
                        });
                      }}
                      className="text-[11px] font-bold text-[#2563EB] hover:underline cursor-pointer"
                    >
                      {lang === 'bn' ? 'রিসেট ক্রপ' : 'Reset crop'}
                    </button>
                  )}
                </div>

                <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                  {lang === 'bn'
                    ? 'ছবির চারপাশের সাইড পিল টেনে ফিক্সড অবস্থায় ক্রপ করতে পারেন, অথবা মাপ বেছে নিন:'
                    : 'Drag any side pill handle to crop in place, or apply a preset ratio:'}
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ['1:1', 1],
                      ['3:4', 3 / 4],
                      ['4:5', 4 / 5],
                      ['16:9', 16 / 9],
                      ['Passport', 35 / 45],
                      ['Circle', 1],
                    ] as const
                  ).map(([label, targetRatio]) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => {
                        const cL = selectedElement.cropLeft || 0;
                        const cT = selectedElement.cropTop || 0;
                        const cR = selectedElement.cropRight || 0;
                        const cB = selectedElement.cropBottom || 0;
                        const visW = Math.max(0.08, 1 - cL - cR);
                        const visH = Math.max(0.08, 1 - cT - cB);
                        const fullW = selectedElement.width / visW;
                        const fullH = selectedElement.height / visH;
                        const fullRatio = fullW / Math.max(1, fullH);

                        let nL = 0;
                        let nR = 0;
                        let nT = 0;
                        let nB = 0;
                        if (fullRatio > targetRatio) {
                          const keepW = targetRatio / fullRatio;
                          const trim = Math.max(0, (1 - keepW) / 2);
                          nL = trim;
                          nR = trim;
                        } else {
                          const keepH = fullRatio / targetRatio;
                          const trim = Math.max(0, (1 - keepH) / 2);
                          nT = trim;
                          nB = trim;
                        }
                        const newW = Math.round(fullW * (1 - nL - nR));
                        const newH = Math.round(fullH * (1 - nT - nB));
                        const cx = selectedElement.x + selectedElement.width / 2;
                        const cy = selectedElement.y + selectedElement.height / 2;
                        onUpdateElement({
                          x: Math.round(cx - newW / 2),
                          y: Math.round(cy - newH / 2),
                          width: newW,
                          height: newH,
                          cropLeft: nL,
                          cropRight: nR,
                          cropTop: nT,
                          cropBottom: nB,
                          borderRadius: label === 'Circle' ? 999 : selectedElement.borderRadius,
                        });
                      }}
                      className="py-1.5 px-2 rounded-lg glass-tile text-[11px] font-bold cursor-pointer"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Flip Popover for Image / Shape / Graphic */}
        {(selectedElement.type === 'image' ||
          selectedElement.type === 'shape' ||
          selectedElement.type === 'graphic') && (
          <div className="relative">
            <button
              type="button"
              onClick={() => togglePop('flip')}
              className={`px-2 py-1.5 rounded-lg text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer flex items-center gap-1 whitespace-nowrap shrink-0 ${
                openPop === 'flip' || selectedElement.flipH || selectedElement.flipV
                  ? 'bg-[#EAF2FF] text-[#2563EB]'
                  : 'text-slate-700 dark:text-slate-200'
              }`}
              title={lang === 'bn' ? 'ফ্লিপ' : 'Flip'}
            >
              <ClayIcon name="flip" className="w-4 h-4" />
              <span>{lang === 'bn' ? 'ফ্লিপ' : 'Flip'}</span>
            </button>
            {openPop === 'flip' && (
              <div className="glass-dropdown studio-dropdown-enter absolute left-0 top-full mt-2 w-48 rounded-xl p-1.5 space-y-1 z-40">
                <button
                  type="button"
                  onClick={() => onUpdateElement({ flipH: !selectedElement.flipH })}
                  className={`w-full px-2.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 cursor-pointer ${
                    selectedElement.flipH
                      ? 'bg-[#EAF2FF] text-[#2563EB]'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <FlipHorizontal className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'হরিজন্টাল ফ্লিপ' : 'Flip horizontal'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateElement({ flipV: !selectedElement.flipV })}
                  className={`w-full px-2.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 cursor-pointer ${
                    selectedElement.flipV
                      ? 'bg-[#EAF2FF] text-[#2563EB]'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <FlipVertical className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'ভার্টিক্যাল ফ্লিপ' : 'Flip vertical'}</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* TEXT FORMATTING CONTROLS (Matches Screenshot 3 & 5) */}
        {isText && (
          <>
            {/* Font Picker Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => togglePop('font')}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#2563EB] text-xs font-semibold text-slate-800 dark:text-slate-100 flex items-center justify-between gap-2 max-w-[185px] cursor-pointer"
              >
                <span
                  className="truncate"
                  style={{ fontFamily: selectedElement.fontFamily || 'Plus Jakarta Sans' }}
                >
                  {selectedElement.fontFamily || 'Canva Sans'}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>

              {openPop === 'font' && (
                <div className="glass-dropdown studio-dropdown-enter absolute left-0 top-full mt-2 w-60 max-h-72 overflow-y-auto rounded-xl p-1.5 z-40">
                  <button
                    type="button"
                    onClick={() => {
                      setOpenPop(null);
                      onOpenFontUpload();
                    }}
                    className="w-full px-2.5 py-2 rounded-lg bg-[#EAF2FF] dark:bg-blue-950/40 text-[#2563EB] dark:text-blue-300 text-xs font-bold flex items-center gap-2 mb-1.5 cursor-pointer"
                  >
                    <ClayIcon name="upload" className="w-4 h-4" />
                    <span>{lang === 'bn' ? 'নিজস্ব ফন্ট আপলোড করুন' : 'Upload custom font'}</span>
                  </button>

                  {customFonts.length > 0 && (
                    <div className="mb-1 pb-1 border-b border-slate-200 dark:border-slate-700">
                      <div className="px-2 py-0.5 text-[10px] font-bold text-slate-400 uppercase">
                        {lang === 'bn' ? 'আপলোড করা ফন্ট' : 'Uploaded Fonts'}
                      </div>
                      {customFonts.map((cf) => (
                        <button
                          key={cf.id}
                          type="button"
                          onClick={() => {
                            onUpdateElement({ fontFamily: cf.familyName });
                            setOpenPop(null);
                          }}
                          style={{ fontFamily: cf.familyName }}
                          className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer ${
                            selectedElement.fontFamily === cf.familyName
                              ? 'bg-[#EAF2FF] text-[#2563EB] font-bold'
                              : ''
                          }`}
                        >
                          {cf.familyName}
                        </button>
                      ))}
                    </div>
                  )}

                  {CUSTOM_BUILTIN_FONTS.map((f) => (
                    <button
                      key={f.family}
                      type="button"
                      onClick={() => {
                        onUpdateElement({ fontFamily: f.family });
                        setOpenPop(null);
                      }}
                      style={{ fontFamily: f.family }}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer ${
                        (selectedElement.fontFamily || 'Plus Jakarta Sans') === f.family
                          ? 'bg-[#EAF2FF] dark:bg-blue-950/40 text-[#2563EB] dark:text-blue-300 font-bold'
                          : 'text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Font Size - 38 + Stepper */}
            <div className="flex items-center border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
              <button
                type="button"
                onClick={() =>
                  onUpdateElement({ fontSize: Math.max(8, (selectedElement.fontSize || 36) - 2) })
                }
                className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <Minus className="w-3 h-3" />
              </button>
              <input
                type="number"
                min={8}
                max={240}
                value={selectedElement.fontSize || 36}
                onChange={(e) =>
                  onUpdateElement({
                    fontSize: Math.max(8, Math.min(240, Number(e.target.value) || 12)),
                  })
                }
                className="w-10 text-center text-xs font-bold bg-transparent outline-none text-slate-800 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={() =>
                  onUpdateElement({ fontSize: Math.min(240, (selectedElement.fontSize || 36) + 2) })
                }
                className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>

            {/* Text Color A with Rainbow Bar */}
            <button
              type="button"
              onClick={() => {
                setOpenPop(null);
                onOpenColorTarget({ kind: 'text', elementId: selectedElement.id });
              }}
              className="px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex flex-col items-center justify-center cursor-pointer"
              title={lang === 'bn' ? 'টেক্সট রঙ' : 'Text color'}
            >
              <span className="text-xs font-extrabold leading-none text-slate-800 dark:text-white">A</span>
              <span
                className="w-4 h-1 rounded-full mt-0.5"
                style={{
                  background:
                    selectedElement.color && selectedElement.color !== '#000000'
                      ? selectedElement.color
                      : 'linear-gradient(90deg, #ff3131, #ffde59, #00bf63, #38b6ff, #8c52ff)',
                }}
              />
            </button>

            <button
              type="button"
              onClick={() => onUpdateElement({ fontWeight: isBold ? 'normal' : 'bold' })}
              className={`p-1.5 rounded-lg cursor-pointer ${
                isBold
                  ? 'bg-[#EAF2FF] dark:bg-blue-950/60 text-[#2563EB]'
                  : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
              }`}
              title="Bold"
            >
              <Bold className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onUpdateElement({ fontStyle: isItalic ? 'normal' : 'italic' })}
              className={`p-1.5 rounded-lg cursor-pointer ${
                isItalic
                  ? 'bg-[#EAF2FF] dark:bg-blue-950/60 text-[#2563EB]'
                  : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
              }`}
              title="Italic"
            >
              <Italic className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => toggleTextDecoration('underline')}
              className={`p-1.5 rounded-lg cursor-pointer ${
                hasUnderline
                  ? 'bg-[#EAF2FF] dark:bg-blue-950/60 text-[#2563EB]'
                  : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
              }`}
              title="Underline"
            >
              <Underline className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => toggleTextDecoration('line-through')}
              className={`p-1.5 rounded-lg cursor-pointer ${
                hasStrike
                  ? 'bg-[#EAF2FF] dark:bg-blue-950/60 text-[#2563EB]'
                  : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
              }`}
              title="Strikethrough"
            >
              <Strikethrough className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={cycleCase}
              className={`p-1.5 rounded-lg cursor-pointer ${
                selectedElement.textTransform && selectedElement.textTransform !== 'none'
                  ? 'bg-[#EAF2FF] dark:bg-blue-950/60 text-[#2563EB]'
                  : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
              }`}
              title="Uppercase / Case"
            >
              <CaseSensitive className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={cycleAlign}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              title="Alignment"
            >
              {selectedElement.textAlign === 'left' ? (
                <AlignLeft className="w-3.5 h-3.5" />
              ) : selectedElement.textAlign === 'right' ? (
                <AlignRight className="w-3.5 h-3.5" />
              ) : selectedElement.textAlign === 'justify' ? (
                <AlignJustify className="w-3.5 h-3.5" />
              ) : (
                <AlignCenter className="w-3.5 h-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={cycleList}
              className={`p-1.5 rounded-lg cursor-pointer ${
                selectedElement.listStyle && selectedElement.listStyle !== 'none'
                  ? 'bg-[#EAF2FF] dark:bg-blue-950/60 text-[#2563EB]'
                  : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
              }`}
              title="List"
            >
              {selectedElement.listStyle === 'decimal' ? (
                <ListOrdered className="w-3.5 h-3.5" />
              ) : (
                <List className="w-3.5 h-3.5" />
              )}
            </button>

            {/* Spacing Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => togglePop('spacing')}
                className={`px-2 py-1.5 rounded-lg text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer ${
                  openPop === 'spacing' ? 'bg-[#EAF2FF] text-[#2563EB]' : 'text-slate-700 dark:text-slate-200'
                }`}
                title="Letter & Line Spacing"
              >
                ↨
              </button>
              {openPop === 'spacing' && (
                <div className="glass-dropdown studio-dropdown-enter absolute left-0 top-full mt-2 w-56 rounded-xl p-3 space-y-3 z-40">
                  <div>
                    <div className="flex justify-between text-xs font-bold mb-1">
                      <span>{lang === 'bn' ? 'অক্ষরের ফাঁক' : 'Letter spacing'}</span>
                      <span>{selectedElement.letterSpacing ?? 0}px</span>
                    </div>
                    <input
                      type="range"
                      min={-4}
                      max={24}
                      value={selectedElement.letterSpacing ?? 0}
                      onChange={(e) => onUpdateElement({ letterSpacing: Number(e.target.value) })}
                      className="w-full canva-zoom-slider"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs font-bold mb-1">
                      <span>{lang === 'bn' ? 'লাইন স্পেসিং' : 'Line spacing'}</span>
                      <span>{(selectedElement.lineHeight ?? 1.25).toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0.8}
                      max={2.5}
                      step={0.05}
                      value={selectedElement.lineHeight ?? 1.25}
                      onChange={(e) => onUpdateElement({ lineHeight: Number(e.target.value) })}
                      className="w-full canva-zoom-slider"
                    />
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {/* Transparency (Opacity) */}
        <div className="relative">
          <button
            type="button"
            onClick={() => togglePop('opacity')}
            className={`px-2 py-1.5 rounded-lg text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer ${
              openPop === 'opacity' ? 'bg-[#EAF2FF] text-[#2563EB]' : 'text-slate-700 dark:text-slate-200'
            }`}
            title={lang === 'bn' ? 'অপাসিটি / স্বচ্ছতা' : 'Transparency'}
          >
            ◩
          </button>
          {openPop === 'opacity' && (
            <div className="glass-dropdown studio-dropdown-enter absolute right-0 top-full mt-2 w-52 rounded-xl p-3 z-40">
              <div className="flex justify-between text-xs font-bold mb-1.5">
                <span>{lang === 'bn' ? 'স্বচ্ছতা' : 'Transparency'}</span>
                <span>{Math.round((selectedElement.opacity ?? 1) * 100)}%</span>
              </div>
              <input
                type="range"
                min={5}
                max={100}
                value={Math.round((selectedElement.opacity ?? 1) * 100)}
                onChange={(e) => onUpdateElement({ opacity: Number(e.target.value) / 100 })}
                className="w-full canva-zoom-slider"
              />
            </div>
          )}
        </div>

        {/* Text Effects */}
        {isText && (
          <div className="relative">
            <button
              type="button"
              onClick={() => togglePop('effects')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer ${
                openPop === 'effects' || (selectedElement.textEffect && selectedElement.textEffect !== 'none')
                  ? 'bg-[#EAF2FF] text-[#2563EB]'
                  : 'text-slate-700 dark:text-slate-200'
              }`}
            >
              {lang === 'bn' ? 'ইফেক্টস' : 'Effects'}
            </button>
            {openPop === 'effects' && (
              <div className="glass-dropdown studio-dropdown-enter absolute right-0 top-full mt-2 w-64 rounded-xl p-3 space-y-2.5 z-40">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span>{lang === 'bn' ? 'টেক্সট ইফেক্ট' : 'Text Style Effects'}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenPop(null);
                      onOpenColorTarget({ kind: 'effect', elementId: selectedElement.id });
                    }}
                    className="w-5 h-5 rounded-full border border-slate-300 cursor-pointer"
                    style={{ backgroundColor: selectedElement.effectColor || '#E58D00' }}
                    title="Effect color"
                  />
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ['none', 'None'],
                      ['shadow', 'Shadow'],
                      ['lift', 'Lift'],
                      ['hollow', 'Hollow'],
                      ['splice', 'Splice'],
                      ['outline', 'Outline'],
                      ['echo', 'Echo'],
                      ['neon', 'Neon'],
                      ['glitch', 'Glitch'],
                      ['double-outline', 'Double'],
                      ['background', 'Box'],
                    ] as [CustomTextEffectType, string][]
                  ).map(([eff, label]) => (
                    <button
                      key={eff}
                      type="button"
                      onClick={() => onUpdateElement({ textEffect: eff })}
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border cursor-pointer ${
                        (selectedElement.textEffect || 'none') === eff
                          ? 'border-[#2563EB] bg-[#EAF2FF] text-[#2563EB]'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Animate */}
        <div className="relative">
          <button
            type="button"
            onClick={() => togglePop('animate')}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 cursor-pointer ${
              openPop === 'animate' || (selectedElement.animation && selectedElement.animation !== 'none')
                ? 'bg-[#EAF2FF] text-[#2563EB]'
                : 'text-slate-700 dark:text-slate-200'
            }`}
          >
            <ClayIcon name="animate" className="w-4 h-4" />
            <span>{lang === 'bn' ? 'অ্যানিমেট' : 'Animate'}</span>
          </button>
          {openPop === 'animate' && (
            <div className="glass-dropdown studio-dropdown-enter absolute right-0 top-full mt-2 w-60 rounded-xl p-3 space-y-2 z-40">
              <div className="text-xs font-bold">
                {lang === 'bn' ? 'অ্যানিমেশন প্রিসেট' : 'Element Animation'}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['none', 'None'],
                    ['fade', 'Fade'],
                    ['rise', 'Rise'],
                    ['pop', 'Pop'],
                    ['slide', 'Slide'],
                    ['bounce', 'Bounce'],
                    ['pulse', 'Pulse'],
                    ['float', 'Float'],
                    ['spin', 'Spin'],
                  ] as [CustomAnimationType, string][]
                ).map(([anim, label]) => (
                  <button
                    key={anim}
                    type="button"
                    onClick={() =>
                      onUpdateElement({
                        animation: anim,
                        animReplayNonce: (selectedElement.animReplayNonce || 0) + 1,
                      })
                    }
                    className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border cursor-pointer ${
                      (selectedElement.animation || 'none') === anim
                        ? 'border-[#2563EB] bg-[#EAF2FF] text-[#2563EB]'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Position / Layer Order & Page Alignment */}
        <div className="relative">
          <button
            type="button"
            onClick={() => togglePop('position')}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 cursor-pointer ${
              openPop === 'position' ? 'bg-[#EAF2FF] text-[#2563EB]' : 'text-slate-700 dark:text-slate-200'
            }`}
          >
            <ClayIcon name="position" className="w-4 h-4" />
            <span>{lang === 'bn' ? 'পজিশন' : 'Position'}</span>
          </button>
          {openPop === 'position' && (
            <div className="glass-dropdown studio-dropdown-enter absolute right-0 top-full mt-2 w-60 rounded-xl p-3 space-y-3 z-40">
              <div>
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 mb-1.5">
                  <span>{lang === 'bn' ? 'লেয়ার অর্ডার' : 'Arrange'}</span>
                  {selLayerIdx >= 0 && (
                    <span className="text-[10px] font-mono text-[#2563EB]">
                      Layer {selLayerIdx + 1}/{totalLayers}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={selLayerIdx < 0 || selLayerIdx >= totalLayers - 1}
                    onClick={() => onLayerAction('forward')}
                    className="px-2 py-1.5 rounded-lg glass-tile text-[11px] font-semibold flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ArrowUp className="w-3 h-3" /> Forward
                  </button>
                  <button
                    type="button"
                    disabled={selLayerIdx <= 0}
                    onClick={() => onLayerAction('backward')}
                    className="px-2 py-1.5 rounded-lg glass-tile text-[11px] font-semibold flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ArrowDown className="w-3 h-3" /> Backward
                  </button>
                  <button
                    type="button"
                    disabled={selLayerIdx < 0 || selLayerIdx >= totalLayers - 1}
                    onClick={() => onLayerAction('front')}
                    className="px-2 py-1.5 rounded-lg glass-tile text-[11px] font-semibold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    To Front
                  </button>
                  <button
                    type="button"
                    disabled={selLayerIdx <= 0}
                    onClick={() => onLayerAction('back')}
                    className="px-2 py-1.5 rounded-lg glass-tile text-[11px] font-semibold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    To Back
                  </button>
                </div>
              </div>
              <div>
                <div className="text-[11px] font-bold text-slate-500 mb-1.5">
                  {lang === 'bn' ? 'পেইজে অ্যালাইনমেন্ট' : 'Align to page'}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['left', 'center', 'right', 'top', 'middle', 'bottom'] as const).map((al) => (
                    <button
                      key={al}
                      type="button"
                      onClick={() => onAlignOnPage(al)}
                      className="px-2 py-1 rounded-lg glass-tile text-[11px] font-semibold capitalize cursor-pointer"
                    >
                      {al}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="w-px h-5 bg-slate-200 dark:bg-slate-700 mx-0.5" />

        {/* Copy Style Paint Roller */}
        <button
          type="button"
          onClick={onToggleCopyStyle}
          className={`px-2 py-1.5 rounded-lg cursor-pointer transition flex items-center gap-1 text-xs font-semibold whitespace-nowrap shrink-0 ${
            isStyleCopyArmed
              ? 'bg-[#2563EB] text-white'
              : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
          }`}
          title={lang === 'bn' ? 'স্টাইল কপি করুন' : 'Copy style to next clicked element'}
        >
          <ClayIcon name="style" className="w-4 h-4" />
          {selectedElement.type === 'image' && (
            <span>{lang === 'bn' ? 'স্টাইল' : 'Style'}</span>
          )}
        </button>
      </div>
    </div>
  );
};
