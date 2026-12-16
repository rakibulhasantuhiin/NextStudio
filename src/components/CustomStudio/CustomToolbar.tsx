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
  FlipHorizontal,
  FlipVertical,
  Italic,
  Layers,
  List,
  ListOrdered,
  Minus,
  PaintRoller,
  Plus,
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
}

type OpenPopover =
  | null
  | 'font'
  | 'border'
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
            <Type className="w-3.5 h-3.5 text-[#D97706]" />
            <span>{lang === 'bn' ? 'টেক্সট যোগ করুন' : '+ Text'}</span>
          </button>

          <button
            type="button"
            onClick={onQuickAddShape}
            className="px-2.5 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
          >
            <Square className="w-3.5 h-3.5 text-[#111827] dark:text-amber-300" />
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

        {/* Border Style & Corner Radius (Shapes / Images / Videos) */}
        {(selectedElement.type === 'shape' ||
          selectedElement.type === 'image' ||
          selectedElement.type === 'video') && (
          <div className="relative">
            <button
              type="button"
              onClick={() => togglePop('border')}
              className={`px-2 py-1.5 rounded-lg text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1 cursor-pointer ${
                openPop === 'border' ? 'bg-[#FFF4E0] text-[#D97706]' : 'text-slate-700 dark:text-slate-200'
              }`}
              title={lang === 'bn' ? 'বর্ডার ও কর্নার' : 'Border & Corner Radius'}
            >
              <Square className="w-3.5 h-3.5" />
            </button>

            {openPop === 'border' && (
              <div className="glass-dropdown studio-dropdown-enter absolute left-0 top-full mt-2 w-60 rounded-xl p-3 space-y-3 z-40">
                <div>
                  <div className="flex items-center justify-between text-xs font-bold mb-1">
                    <span>{lang === 'bn' ? 'বর্ডার সাইজ' : 'Border weight'}</span>
                    <span>{selectedElement.strokeWidth || 0}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={16}
                    value={selectedElement.strokeWidth || 0}
                    onChange={(e) =>
                      onUpdateElement({
                        strokeWidth: Number(e.target.value),
                        strokeColor: selectedElement.strokeColor || '#0F172A',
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
                      className={`flex-1 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                        (selectedElement.strokeStyle || 'solid') === st
                          ? 'border-[#E58D00] bg-[#FFF4E0] text-[#D97706]'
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
                    style={{ backgroundColor: selectedElement.strokeColor || '#0F172A' }}
                    title="Border Color"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between text-xs font-bold mb-1">
                    <span>{lang === 'bn' ? 'কোণা রাউন্ডিং' : 'Corner rounding'}</span>
                    <span>{selectedElement.borderRadius || 0}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={48}
                    value={selectedElement.borderRadius || 0}
                    onChange={(e) => onUpdateElement({ borderRadius: Number(e.target.value) })}
                    className="w-full canva-zoom-slider"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Flip H/V for Image / Shape / Graphic */}
        {(selectedElement.type === 'image' ||
          selectedElement.type === 'shape' ||
          selectedElement.type === 'graphic') && (
          <>
            <button
              type="button"
              onClick={() => onUpdateElement({ flipH: !selectedElement.flipH })}
              className={`p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer ${
                selectedElement.flipH ? 'bg-[#FFF4E0] text-[#D97706]' : 'text-slate-700 dark:text-slate-200'
              }`}
              title={lang === 'bn' ? 'হরিজন্টাল ফ্লিপ' : 'Flip Horizontal'}
            >
              <FlipHorizontal className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onUpdateElement({ flipV: !selectedElement.flipV })}
              className={`p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer ${
                selectedElement.flipV ? 'bg-[#FFF4E0] text-[#D97706]' : 'text-slate-700 dark:text-slate-200'
              }`}
              title={lang === 'bn' ? 'ভার্টিক্যাল ফ্লিপ' : 'Flip Vertical'}
            >
              <FlipVertical className="w-3.5 h-3.5" />
            </button>
          </>
        )}

        {/* Reset Crop when image/video has active edge-crop */}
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
            className="px-2.5 py-1 rounded-lg bg-[#FFF4E0] dark:bg-amber-950/40 text-[#D97706] dark:text-amber-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            title={lang === 'bn' ? 'ক্রপ রিসেট করুন' : 'Reset Crop'}
          >
            <Crop className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'রিসেট ক্রপ' : 'Reset crop'}</span>
          </button>
        )}

        {/* TEXT FORMATTING CONTROLS (Matches Screenshot 3 & 5) */}
        {isText && (
          <>
            {/* Font Picker Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => togglePop('font')}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#E58D00] text-xs font-semibold text-slate-800 dark:text-slate-100 flex items-center justify-between gap-2 max-w-[185px] cursor-pointer"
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
                    className="w-full px-2.5 py-2 rounded-lg bg-[#FFF4E0] dark:bg-amber-950/40 text-[#D97706] dark:text-amber-300 text-xs font-bold flex items-center gap-2 mb-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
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
                              ? 'bg-[#FFF4E0] text-[#D97706] font-bold'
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
                          ? 'bg-[#FFF4E0] dark:bg-amber-950/40 text-[#D97706] dark:text-amber-300 font-bold'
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
                  ? 'bg-[#FFF4E0] dark:bg-amber-950/60 text-[#D97706]'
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
                  ? 'bg-[#FFF4E0] dark:bg-amber-950/60 text-[#D97706]'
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
                  ? 'bg-[#FFF4E0] dark:bg-amber-950/60 text-[#D97706]'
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
                  ? 'bg-[#FFF4E0] dark:bg-amber-950/60 text-[#D97706]'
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
                  ? 'bg-[#FFF4E0] dark:bg-amber-950/60 text-[#D97706]'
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
                  ? 'bg-[#FFF4E0] dark:bg-amber-950/60 text-[#D97706]'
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
                  openPop === 'spacing' ? 'bg-[#FFF4E0] text-[#D97706]' : 'text-slate-700 dark:text-slate-200'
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
              openPop === 'opacity' ? 'bg-[#FFF4E0] text-[#D97706]' : 'text-slate-700 dark:text-slate-200'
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
                  ? 'bg-[#FFF4E0] text-[#D97706]'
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
                      ['background', 'Box'],
                    ] as [CustomTextEffectType, string][]
                  ).map(([eff, label]) => (
                    <button
                      key={eff}
                      type="button"
                      onClick={() => onUpdateElement({ textEffect: eff })}
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border cursor-pointer ${
                        (selectedElement.textEffect || 'none') === eff
                          ? 'border-[#E58D00] bg-[#FFF4E0] text-[#D97706]'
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
                ? 'bg-[#FFF4E0] text-[#D97706]'
                : 'text-slate-700 dark:text-slate-200'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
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
                        ? 'border-[#E58D00] bg-[#FFF4E0] text-[#D97706]'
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
              openPop === 'position' ? 'bg-[#FFF4E0] text-[#D97706]' : 'text-slate-700 dark:text-slate-200'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'পজিশন' : 'Position'}</span>
          </button>
          {openPop === 'position' && (
            <div className="glass-dropdown studio-dropdown-enter absolute right-0 top-full mt-2 w-60 rounded-xl p-3 space-y-3 z-40">
              <div>
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 mb-1.5">
                  <span>{lang === 'bn' ? 'লেয়ার অর্ডার' : 'Arrange'}</span>
                  {selLayerIdx >= 0 && (
                    <span className="text-[10px] font-mono text-[#D97706]">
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
          className={`p-1.5 rounded-lg cursor-pointer transition ${
            isStyleCopyArmed
              ? 'bg-[#E58D00] text-white'
              : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
          }`}
          title={lang === 'bn' ? 'স্টাইল কপি করুন' : 'Copy style to next clicked element'}
        >
          <PaintRoller className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
