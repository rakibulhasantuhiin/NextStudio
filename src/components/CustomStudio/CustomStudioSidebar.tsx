import React, { useMemo, useRef, useState } from 'react';
import {
  Award,
  ChevronLeft,
  Film,
  Image as ImageIcon,
  LayoutGrid,
  LayoutTemplate,
  Maximize2,
  Minus,
  Palette,
  Pipette,
  PlayCircle,
  Plus,
  RotateCcw,
  Search,
  Shapes,
  Sparkles,
  Trash2,
  Type,
  Upload,
  X,
} from 'lucide-react';
import {
  CustomAnimationType,
  CustomCanvasElement,
  CustomColorTarget,
  CustomImageAdjustments,
  CustomImageEditSubView,
  CustomImageFilterId,
  CustomShapeCategoryId,
  CustomSidebarTab,
  CustomStudioState,
  CustomStyleMatchId,
  CustomTextEffectType,
} from '../../types';
import {
  CUSTOM_ANIMATED_ELEMENTS,
  CUSTOM_CANVAS_PRESETS,
  CUSTOM_FRAMES,
  CUSTOM_GRADIENT_COLORS,
  CUSTOM_GRAPHICS,
  CUSTOM_SHAPE_CATEGORIES,
  CUSTOM_SHAPES,
  CUSTOM_SOLID_COLORS,
  CUSTOM_STARTER_TEMPLATES,
  buildTextEffectStyle,
} from '../../utils/customStudioData';
import {
  CUSTOM_FONT_COMBINATIONS,
  CustomFontComboItem,
} from '../../utils/customFontCombinations';
import {
  BgRemoverBackdropType,
  BgRemoverGradientId,
  BgRemoverSceneId,
  BgRemoverShadowMode,
} from '../../utils/universalBgRemover';
import { CustomGraphicSvg, CustomShapeSvg, FramePreviewThumb } from './CustomElementRenderer';
import { CustomImageEditPanel } from './CustomImageEditPanel';
import { ClayIconBubble } from '../ui/StudioIcons';
import { ClayIcon } from '../ui/ClayIcons';

interface CustomStudioSidebarProps {
  lang: 'bn' | 'en';
  state: CustomStudioState;
  activeTab: CustomSidebarTab;
  setActiveTab: (tab: CustomSidebarTab) => void;
  colorTarget: CustomColorTarget;
  onCloseColorPicker: () => void;
  onApplyColor: (color: string) => void;
  onStartEyedropper: () => void;
  isEyedropperActive: boolean;
  onAddShape: (shapeId: string) => void;
  onAddGraphic: (graphicId: string, anim?: CustomAnimationType) => void;
  onAddFrame: (frameId: string) => void;
  onAddText: (opts: {
    text: string;
    fontSize: number;
    fontWeight?: 'normal' | 'bold';
    fontFamily?: string;
    letterSpacing?: number;
    lineHeight?: number;
    isPageNumber?: boolean;
    textEffect?: CustomTextEffectType;
    effectColor?: string;
    color?: string;
  }) => void;
  onAddFontCombination?: (combo: CustomFontComboItem) => void;
  onApplyTemplate: (templateId: string) => void;
  onPlaceAsset: (assetId: string) => void;
  onUploadMediaFiles: (files: FileList | File[]) => void;
  onDeleteAsset: (assetId: string) => void;
  onUploadFontFile: (files: FileList | File[]) => void;
  onDeleteCustomFont: (fontId: string) => void;
  onApplyPreset: (presetId: string) => void;
  onApplyCustomCanvasSize: (wPx: number, hPx: number) => void;
  onApplyPageBackground: (bg: string) => void;
  onOpenPageBgPicker: () => void;
  onResetCustomStudio: () => void;
  // Image Edit / Adjust Panel props
  selectedImageElement?: CustomCanvasElement | null;
  imageEditView?: CustomImageEditSubView;
  setImageEditView?: (v: CustomImageEditSubView) => void;
  activeColorEditHex?: string | null;
  setActiveColorEditHex?: (hex: string | null) => void;
  isImageProcessing?: boolean;
  imageProcessingLabel?: string;
  onUpdateImageAdjustments?: (nextAdj: CustomImageAdjustments) => void;
  onUpdateImageFilter?: (filterId: CustomImageFilterId, intensity?: number) => void;
  onUpdateImageStyleMatch?: (styleId: CustomStyleMatchId) => void;
  onImageAutoAdjust?: () => void;
  onImageResetAdjustments?: () => void;
  onImageRevertToOriginal?: () => void;
  onImageRunBgRemover?: () => void;
  onImageRunUpscale?: () => void;
  onImageRunMagicLayers?: () => void;
  onImageOpenMagicEraser?: () => void;
  onImageApplyGeneratedBg?: (opts: {
    bgType: BgRemoverBackdropType;
    solidColor: string;
    gradientId: BgRemoverGradientId;
    sceneId: BgRemoverSceneId;
    shadowMode: BgRemoverShadowMode;
    stickerOutlinePx: number;
  }) => void;
  onImageRunMagicEdit?: (modeOrPrompt: string) => void;
}

export const CustomStudioSidebar: React.FC<CustomStudioSidebarProps> = ({
  lang,
  state,
  activeTab,
  setActiveTab,
  colorTarget,
  onCloseColorPicker,
  onApplyColor,
  onStartEyedropper,
  isEyedropperActive,
  onAddShape,
  onAddGraphic,
  onAddFrame,
  onAddText,
  onAddFontCombination,
  onApplyTemplate,
  onPlaceAsset,
  onUploadMediaFiles,
  onDeleteAsset,
  onUploadFontFile,
  onDeleteCustomFont,
  onApplyPreset,
  onApplyCustomCanvasSize,
  onApplyPageBackground,
  onOpenPageBgPicker,
  onResetCustomStudio,
  selectedImageElement,
  imageEditView = null,
  setImageEditView,
  activeColorEditHex = null,
  setActiveColorEditHex,
  isImageProcessing = false,
  imageProcessingLabel = '',
  onUpdateImageAdjustments,
  onUpdateImageFilter,
  onUpdateImageStyleMatch,
  onImageAutoAdjust,
  onImageResetAdjustments,
  onImageRevertToOriginal,
  onImageRunBgRemover,
  onImageRunUpscale,
  onImageRunMagicLayers,
  onImageOpenMagicEraser,
  onImageApplyGeneratedBg,
  onImageRunMagicEdit,
}) => {
  const [elementSearch, setElementSearch] = useState('');
  const [elementCategory, setElementCategory] = useState<
    'all' | 'shapes' | 'lines' | 'graphics' | 'animations' | 'frames'
  >('all');
  const [shapeSubCategory, setShapeSubCategory] = useState<CustomShapeCategoryId | null>(null);
  const [templateCategory, setTemplateCategory] = useState<
    'all' | 'poster' | 'card' | 'certificate' | 'social' | 'notice'
  >('all');
  const [uploadFilter, setUploadFilter] = useState<'all' | 'image' | 'video'>('all');
  const [colorSearch, setColorSearch] = useState('');
  const [customWInput, setCustomWInput] = useState(state.canvasWidthPx);
  const [customHInput, setCustomHInput] = useState(state.canvasHeightPx);

  const mediaInputRef = useRef<HTMLInputElement>(null);
  const fontInputRef = useRef<HTMLInputElement>(null);

  const activePage =
    state.pages.find((p) => p.id === state.activePageId) || state.pages[0];

  const designColors = useMemo(() => {
    const set = new Set<string>();
    for (const page of state.pages) {
      if (page.background && !page.background.startsWith('linear-gradient')) {
        set.add(page.background.toUpperCase());
      }
      for (const el of page.elements) {
        if (el.color && !el.color.startsWith('linear-gradient')) set.add(el.color.toUpperCase());
        if (el.fill && !el.fill.startsWith('linear-gradient') && el.fill !== 'transparent') {
          set.add(el.fill.toUpperCase());
        }
        if (el.strokeColor && el.strokeWidth) set.add(el.strokeColor.toUpperCase());
      }
    }
    return Array.from(set).slice(0, 12);
  }, [state.pages]);

  const activeTargetCurrentColor = useMemo(() => {
    if (!colorTarget) return '#000000';
    if (colorTarget.kind === 'page-bg') {
      const p = state.pages.find((pg) => pg.id === colorTarget.pageId);
      return p?.background || '#FFFFFF';
    }
    const el: CustomCanvasElement | undefined = activePage?.elements.find(
      (e) => e.id === colorTarget.elementId
    );
    if (!el) return '#000000';
    if (colorTarget.kind === 'text') return el.color || '#000000';
    if (colorTarget.kind === 'fill') return el.fill || '#94A3B8';
    if (colorTarget.kind === 'stroke') return el.strokeColor || '#0F172A';
    return el.effectColor || '#E58D00';
  }, [colorTarget, state.pages, activePage]);

  const filteredSolidColors = useMemo(() => {
    const q = colorSearch.trim().toLowerCase();
    if (!q) return CUSTOM_SOLID_COLORS;
    return CUSTOM_SOLID_COLORS.filter(
      (c) => c.name.toLowerCase().includes(q) || c.hex.toLowerCase().includes(q)
    );
  }, [colorSearch]);

  const filteredGradients = useMemo(() => {
    const q = colorSearch.trim().toLowerCase();
    if (!q) return CUSTOM_GRADIENT_COLORS;
    return CUSTOM_GRADIENT_COLORS.filter((g) => g.name.toLowerCase().includes(q));
  }, [colorSearch]);

  const photoAssetsWithColors = useMemo(
    () =>
      state.uploadedAssets.filter(
        (a) => a.kind === 'image' && a.extractedColors && a.extractedColors.length > 0
      ),
    [state.uploadedAssets]
  );

  const searchQ = elementSearch.trim().toLowerCase();
  const filteredShapes = useMemo(
    () =>
      CUSTOM_SHAPES.filter(
        (s) =>
          s.kind !== 'line' &&
          (!searchQ ||
            s.labelEn.toLowerCase().includes(searchQ) ||
            s.labelBn.includes(searchQ) ||
            s.keywords.includes(searchQ))
      ),
    [searchQ]
  );
  const filteredLines = useMemo(
    () =>
      CUSTOM_SHAPES.filter(
        (s) =>
          s.kind === 'line' &&
          (!searchQ ||
            s.labelEn.toLowerCase().includes(searchQ) ||
            s.labelBn.includes(searchQ) ||
            s.keywords.includes(searchQ))
      ),
    [searchQ]
  );
  const filteredGraphics = useMemo(
    () =>
      CUSTOM_GRAPHICS.filter(
        (g) =>
          !searchQ ||
          g.labelEn.toLowerCase().includes(searchQ) ||
          g.labelBn.includes(searchQ) ||
          g.keywords.includes(searchQ)
      ),
    [searchQ]
  );
  const filteredAnimations = useMemo(
    () =>
      CUSTOM_ANIMATED_ELEMENTS.filter(
        (a) =>
          !searchQ ||
          a.labelEn.toLowerCase().includes(searchQ) ||
          a.labelBn.includes(searchQ)
      ),
    [searchQ]
  );
  const filteredFrames = useMemo(
    () =>
      CUSTOM_FRAMES.filter(
        (f) =>
          !searchQ ||
          f.labelEn.toLowerCase().includes(searchQ) ||
          f.labelBn.includes(searchQ)
      ),
    [searchQ]
  );

  const filteredTemplates = useMemo(
    () =>
      CUSTOM_STARTER_TEMPLATES.filter(
        (t) => templateCategory === 'all' || t.category === templateCategory
      ),
    [templateCategory]
  );

  const subTabs: {
    id: CustomSidebarTab;
    icon: React.ReactNode;
    labelEn: string;
    labelBn: string;
  }[] = [
    { id: 'elements', icon: <ClayIcon name="tab-elements" className="w-5 h-5" />, labelEn: 'Elements', labelBn: 'এলিমেন্ট' },
    { id: 'templates', icon: <ClayIcon name="tab-templates" className="w-5 h-5" />, labelEn: 'Templates', labelBn: 'টেমপ্লেট' },
    { id: 'text', icon: <ClayIcon name="tab-text" className="w-5 h-5" />, labelEn: 'Text', labelBn: 'টেক্সট' },
    { id: 'uploads', icon: <ClayIcon name="tab-uploads" className="w-5 h-5" />, labelEn: 'Uploads', labelBn: 'আপলোড' },
    { id: 'design', icon: <ClayIcon name="tab-size" className="w-5 h-5" />, labelEn: 'Size/BG', labelBn: 'সাইজ/BG' },
  ];

  // Canva-style Edit Image / Adjust Drawer view
  if (imageEditView && selectedImageElement && selectedImageElement.type === 'image') {
    return (
      <CustomImageEditPanel
        lang={lang}
        element={selectedImageElement}
        subView={imageEditView}
        setSubView={(v) => setImageEditView?.(v)}
        activeColorHex={activeColorEditHex}
        setActiveColorHex={(hex) => setActiveColorEditHex?.(hex)}
        isProcessing={isImageProcessing}
        processingLabel={imageProcessingLabel}
        onUpdateAdjustments={(adj) => onUpdateImageAdjustments?.(adj)}
        onUpdateFilter={(fid, intVal) => onUpdateImageFilter?.(fid, intVal)}
        onUpdateStyleMatch={(st) => onUpdateImageStyleMatch?.(st)}
        onAutoAdjust={() => onImageAutoAdjust?.()}
        onResetAdjustments={() => onImageResetAdjustments?.()}
        onRevertToOriginal={() => onImageRevertToOriginal?.()}
        onRunBgRemover={() => onImageRunBgRemover?.()}
        onRunUpscale={() => onImageRunUpscale?.()}
        onRunMagicLayers={() => onImageRunMagicLayers?.()}
        onOpenMagicEraser={() => onImageOpenMagicEraser?.()}
        onApplyGeneratedBackground={(opts) => onImageApplyGeneratedBg?.(opts)}
        onRunMagicEdit={(p) => onImageRunMagicEdit?.(p)}
      />
    );
  }

  // Canva-style Color Picker Drawer view
  if (colorTarget) {
    const title =
      colorTarget.kind === 'text'
        ? lang === 'bn'
          ? 'টেক্সট কালার'
          : 'Text color'
        : colorTarget.kind === 'fill'
        ? lang === 'bn'
          ? 'শেপ / ফিল কালার'
          : 'Fill color'
        : colorTarget.kind === 'stroke'
        ? lang === 'bn'
          ? 'বর্ডার কালার'
          : 'Border color'
        : colorTarget.kind === 'effect'
        ? lang === 'bn'
          ? 'ইফেক্ট কালার'
          : 'Effect color'
        : lang === 'bn'
        ? 'পেজ ব্যাকগ্রাউন্ড'
        : 'Page background';

    const allowsGradient = colorTarget.kind === 'fill' || colorTarget.kind === 'page-bg';

    return (
      <div className="space-y-4 w-full min-w-0">
        <div className="flex items-center justify-between pb-2 border-b border-[#E6EDF7] dark:border-slate-700">
          <h3 className="text-sm font-bold text-slate-800 dark:text-white">{title}</h3>
          <button
            type="button"
            onClick={onCloseColorPicker}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
            aria-label="Close color panel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={colorSearch}
            onChange={(e) => setColorSearch(e.target.value)}
            placeholder={lang === 'bn' ? 'রঙ খুঁজুন যেমন "gold" বা "#E58D00"' : 'Try "gold" or "#E58D00"'}
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl glass-input text-slate-800 dark:text-slate-100"
          />
        </div>

        <div>
          <div className="text-xs font-bold text-slate-600 dark:text-slate-300 mb-2">
            {lang === 'bn' ? 'কাস্টম রঙ ও আইড্রপার' : 'Colors in this design'}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label
              title={lang === 'bn' ? 'নতুন কাস্টম রঙ' : 'Add a new color'}
              className="w-9 h-9 rounded-full cursor-pointer flex items-center justify-center relative overflow-hidden border border-slate-300 dark:border-slate-600 shadow-xs hover:scale-105 transition"
              style={{
                background:
                  'conic-gradient(red, yellow, lime, aqua, blue, magenta, red)',
              }}
            >
              <span className="w-5 h-5 rounded-full bg-white text-slate-800 flex items-center justify-center shadow-xs">
                <Plus className="w-3.5 h-3.5" />
              </span>
              <input
                type="color"
                value={
                  activeTargetCurrentColor.startsWith('#')
                    ? activeTargetCurrentColor
                    : '#E58D00'
                }
                onChange={(e) => onApplyColor(e.target.value)}
                className="sr-only"
              />
            </label>

            <button
              type="button"
              onClick={onStartEyedropper}
              title={lang === 'bn' ? 'ডিজাইন থেকে রঙ তুলে নিন' : 'Pick a color from design (Eyedropper)'}
              className={`w-9 h-9 rounded-full flex items-center justify-center border transition cursor-pointer ${
                isEyedropperActive
                  ? 'border-[#2563EB] bg-[#EAF2FF] text-[#2563EB] ring-2 ring-blue-400'
                  : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-[#2563EB]'
              }`}
            >
              <Pipette className="w-4 h-4" />
            </button>

            {designColors.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => onApplyColor(hex)}
                title={hex}
                className={`w-9 h-9 rounded-full border transition hover:scale-105 cursor-pointer ${
                  activeTargetCurrentColor.toUpperCase() === hex
                    ? 'ring-2 ring-[#2563EB] ring-offset-2 border-white'
                    : 'border-slate-300 dark:border-slate-600'
                }`}
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>
          {isEyedropperActive && (
            <p className="mt-2 text-[11px] font-medium text-[#2563EB] dark:text-blue-300">
              {lang === 'bn'
                ? 'ক্যানভাসের যেকোনো ছবি বা রঙের উপর ক্লিক করে রঙ নিন।'
                : 'Click anywhere on the canvas/photo to sample its color.'}
            </p>
          )}
        </div>

        {photoAssetsWithColors.length > 0 && (
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 mb-2">
              <ClayIcon name="image" className="w-4 h-4" />
              <span>{lang === 'bn' ? 'ছবি থেকে রঙ' : 'Photo colors'}</span>
            </div>
            <div className="space-y-2">
              {photoAssetsWithColors.slice(0, 4).map((asset) => (
                <div key={asset.id} className="flex items-center gap-2">
                  <img
                    src={asset.src}
                    alt=""
                    className="w-8 h-8 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {(asset.extractedColors || []).map((hex) => (
                      <button
                        key={`${asset.id}-${hex}`}
                        type="button"
                        onClick={() => onApplyColor(hex)}
                        title={hex}
                        className="w-7 h-7 rounded-full border border-slate-200 dark:border-slate-600 hover:scale-105 transition cursor-pointer"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div>
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 mb-2">
            <ClayIcon name="palette" className="w-4 h-4" />
            <span>{lang === 'bn' ? 'সলিড কালার' : 'Default solid colors'}</span>
          </div>
          <div className="grid grid-cols-7 gap-2">
            {filteredSolidColors.map((c) => (
              <button
                key={c.hex}
                type="button"
                onClick={() => onApplyColor(c.hex)}
                title={`${c.name} (${c.hex})`}
                className={`w-8 h-8 rounded-full border transition hover:scale-110 cursor-pointer ${
                  activeTargetCurrentColor.toUpperCase() === c.hex
                    ? 'ring-2 ring-[#2563EB] ring-offset-1 border-white'
                    : 'border-slate-300 dark:border-slate-600'
                }`}
                style={{ backgroundColor: c.hex }}
              />
            ))}
          </div>
        </div>

        {allowsGradient && (
          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 mb-2">
              <ClayIcon name="sparkles" className="w-4 h-4" />
              <span>{lang === 'bn' ? 'গ্রেডিয়েন্ট কালার' : 'Default gradient colors'}</span>
            </div>
            <div className="grid grid-cols-6 gap-2">
              {filteredGradients.map((g) => (
                <button
                  key={g.value}
                  type="button"
                  onClick={() => onApplyColor(g.value)}
                  title={g.name}
                  className={`w-9 h-9 rounded-full border transition hover:scale-110 cursor-pointer ${
                    activeTargetCurrentColor === g.value
                      ? 'ring-2 ring-[#2563EB] ring-offset-1 border-white'
                      : 'border-slate-300 dark:border-slate-600'
                  }`}
                  style={{ background: g.value }}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3.5 w-full min-w-0">
      {/* Hidden File Inputs */}
      <input
        ref={mediaInputRef}
        type="file"
        multiple
        accept="image/*,video/*"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onUploadMediaFiles(e.target.files);
            e.target.value = '';
          }
        }}
        className="hidden"
      />
      <input
        ref={fontInputRef}
        type="file"
        multiple
        accept=".ttf,.otf,.woff,.woff2"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onUploadFontFile(e.target.files);
            e.target.value = '';
          }
        }}
        className="hidden"
      />

      {/* Sub-navigation Tabs (Elements | Templates | Text | Uploads | Size/BG) */}
      <div className="grid grid-cols-5 gap-1 p-1.5 rounded-2xl bg-[#F4F7FC] dark:bg-[#090f1d] border border-[#E6EDF7] dark:border-slate-800">
        {subTabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`group py-1.5 px-1 rounded-xl flex flex-col items-center justify-center gap-1 text-[10px] font-bold transition cursor-pointer whitespace-nowrap min-w-0 ${
                active
                  ? 'text-[#1D4ED8] dark:text-blue-300'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <ClayIconBubble size="sm" active={active}>
                {tab.icon}
              </ClayIconBubble>
              <span className="truncate max-w-full leading-tight">{lang === 'bn' ? tab.labelBn : tab.labelEn}</span>
            </button>
          );
        })}
      </div>

      {/* 1. ELEMENTS TAB */}
      {activeTab === 'elements' && (
        <div className="space-y-4">
          <div className="relative">
            <ClayIcon name="search" className="w-4.5 h-4.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={elementSearch}
              onChange={(e) => setElementSearch(e.target.value)}
              placeholder={
                lang === 'bn'
                  ? 'শেপ, লাইন, স্টিকার বা ফ্রেম খুঁজুন...'
                  : 'Search shapes, stickers, lines, frames...'
              }
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl glass-input text-slate-800 dark:text-slate-100"
            />
          </div>

          {elementCategory !== 'all' && (
            <button
              type="button"
              onClick={() => {
                if (elementCategory === 'shapes' && shapeSubCategory) {
                  setShapeSubCategory(null);
                } else {
                  setShapeSubCategory(null);
                  setElementCategory('all');
                }
              }}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#2563EB] dark:text-blue-300 hover:underline cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>
                {elementCategory === 'shapes' && shapeSubCategory
                  ? lang === 'bn'
                    ? CUSTOM_SHAPE_CATEGORIES.find((c) => c.id === shapeSubCategory)?.labelBn || 'শেপস'
                    : CUSTOM_SHAPE_CATEGORIES.find((c) => c.id === shapeSubCategory)?.labelEn || 'Shapes'
                  : lang === 'bn'
                  ? 'সব ক্যাটাগরি'
                  : 'All categories'}
              </span>
            </button>
          )}

          {/* Recently Used */}
          {elementCategory === 'all' && !searchQ && state.recentElementIds.length > 0 && (
            <div>
              <div className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200 mb-2">
                <span>{lang === 'bn' ? 'সম্প্রতি ব্যবহৃত' : 'Recently used'}</span>
                <button
                  type="button"
                  onClick={() => setElementCategory('shapes')}
                  className="text-[11px] font-semibold text-slate-500 hover:text-[#2563EB] cursor-pointer"
                >
                  {lang === 'bn' ? 'সব দেখুন' : 'See all'}
                </button>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {state.recentElementIds.slice(0, 4).map((sid) => {
                  const isGraphic = CUSTOM_GRAPHICS.some((g) => g.id === sid);
                  return (
                    <button
                      key={`recent-${sid}`}
                      type="button"
                      onClick={() => (isGraphic ? onAddGraphic(sid) : onAddShape(sid))}
                      className="aspect-square p-2.5 rounded-xl glass-tile flex items-center justify-center cursor-pointer"
                    >
                      {isGraphic ? (
                        <CustomGraphicSvg graphicId={sid} />
                      ) : (
                        <CustomShapeSvg shapeId={sid} fill="#111827" gradIdPrefix={`rec-${sid}`} />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Browse Categories Tiles (Unified Amber-Gold + Charcoal + Cream Theme) */}
          {elementCategory === 'all' && !searchQ && (
            <div>
              <div className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-2">
                {lang === 'bn' ? 'ক্যাটাগরি ব্রাউজ করুন' : 'Browse categories'}
              </div>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setElementCategory('shapes')}
                  className="p-2.5 rounded-xl glass-tile flex flex-col items-center gap-1.5 cursor-pointer"
                >
                  <div className="w-11 h-11 rounded-xl bg-[#111827] flex items-center justify-center text-[#F59E0B] shadow-xs">
                    <Shapes className="w-5 h-5" />
                  </div>
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                    {lang === 'bn' ? 'শেপস' : 'Shapes'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setElementCategory('lines')}
                  className="p-2.5 rounded-xl glass-tile flex flex-col items-center gap-1.5 cursor-pointer"
                >
                  <div className="w-11 h-11 rounded-xl bg-[#F4F7FC] border border-[#E2EAF6] dark:bg-slate-800 dark:border-slate-700 flex items-center justify-center text-[#111827] dark:text-blue-300 shadow-xs">
                    <Minus className="w-6 h-6 stroke-[2.5]" />
                  </div>
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                    {lang === 'bn' ? 'লাইন' : 'Lines'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setElementCategory('graphics')}
                  className="p-2.5 rounded-xl glass-tile flex flex-col items-center gap-1.5 cursor-pointer"
                >
                  <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#F59E0B] to-[#2563EB] flex items-center justify-center text-white shadow-xs">
                    <Award className="w-5 h-5" />
                  </div>
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                    {lang === 'bn' ? 'গ্রাফিক্স' : 'Graphics'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setElementCategory('animations')}
                  className="p-2.5 rounded-xl glass-tile flex flex-col items-center gap-1.5 cursor-pointer"
                >
                  <div className="w-11 h-11 rounded-xl bg-[#EAF2FF] border border-[#F3D79B] dark:bg-blue-950/50 dark:border-blue-800/60 flex items-center justify-center text-[#2563EB] dark:text-blue-300 shadow-xs">
                    <PlayCircle className="w-5 h-5" />
                  </div>
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                    {lang === 'bn' ? 'অ্যানিমেশন' : 'Animations'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setElementCategory('frames')}
                  className="p-2.5 rounded-xl glass-tile flex flex-col items-center gap-1.5 cursor-pointer"
                >
                  <div className="w-11 h-11 rounded-xl bg-[#1F2937] flex items-center justify-center text-[#FDE047] shadow-xs">
                    <LayoutGrid className="w-5 h-5" />
                  </div>
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                    {lang === 'bn' ? 'ফ্রেম ও গ্রিড' : 'Frames'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('templates')}
                  className="p-2.5 rounded-xl glass-tile flex flex-col items-center gap-1.5 cursor-pointer"
                >
                  <div className="w-11 h-11 rounded-xl bg-[#2563EB] flex items-center justify-center text-white shadow-xs">
                    <LayoutTemplate className="w-5 h-5" />
                  </div>
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                    {lang === 'bn' ? 'টেমপ্লেট' : 'Templates'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* Shapes Grid / 15 Canva Categories */}
          {(elementCategory === 'all' || elementCategory === 'shapes' || Boolean(searchQ)) &&
            (filteredShapes.length > 0 || (elementCategory === 'shapes' && filteredLines.length > 0)) && (
              <div className="space-y-4">
                {/* Search mode or 'All' overview */}
                {(elementCategory === 'all' || Boolean(searchQ)) && filteredShapes.length > 0 && (
                  <div>
                    <div className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200 mb-2">
                      <span>{lang === 'bn' ? 'শেপস' : 'Shapes'}</span>
                      {elementCategory === 'all' && !searchQ && (
                        <button
                          type="button"
                          onClick={() => {
                            setShapeSubCategory(null);
                            setElementCategory('shapes');
                          }}
                          className="text-[11px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
                        >
                          {lang === 'bn'
                            ? `সবগুলো (${CUSTOM_SHAPES.length})`
                            : `See all (${CUSTOM_SHAPES.length})`}
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {(searchQ ? filteredShapes : filteredShapes.slice(0, 8)).map((shape) => (
                        <button
                          key={shape.id}
                          type="button"
                          onClick={() => onAddShape(shape.id)}
                          title={lang === 'bn' ? shape.labelBn : shape.labelEn}
                          className="aspect-square p-2.5 rounded-xl glass-tile flex items-center justify-center cursor-pointer hover:scale-[1.03]"
                        >
                          <CustomShapeSvg
                            shapeId={shape.id}
                            fill="#475569"
                            gradIdPrefix={`cat-${shape.id}`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Categorized Shapes Drawer (all 15 Canva categories) */}
                {elementCategory === 'shapes' && !searchQ && (
                  shapeSubCategory ? (
                    <div className="grid grid-cols-3 gap-2">
                      {CUSTOM_SHAPES.filter((s) => s.category === shapeSubCategory).map((shape) => (
                        <button
                          key={shape.id}
                          type="button"
                          onClick={() => onAddShape(shape.id)}
                          title={lang === 'bn' ? shape.labelBn : shape.labelEn}
                          className={`${
                            shape.kind === 'line' ? 'h-14 px-3' : 'aspect-square p-3'
                          } rounded-xl glass-tile flex items-center justify-center cursor-pointer hover:scale-[1.03]`}
                        >
                          <CustomShapeSvg
                            shapeId={shape.id}
                            fill={shape.kind === 'line' ? '#111827' : '#334155'}
                            gradIdPrefix={`sub-${shape.id}`}
                          />
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {CUSTOM_SHAPE_CATEGORIES.map((cat) => {
                        const catShapes = CUSTOM_SHAPES.filter((s) => s.category === cat.id);
                        if (catShapes.length === 0) return null;
                        const previewCount = cat.id === 'lines' ? 6 : 6;
                        return (
                          <div key={cat.id}>
                            <div className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200 mb-2">
                              <span>{lang === 'bn' ? cat.labelBn : cat.labelEn}</span>
                              {catShapes.length > previewCount && (
                                <button
                                  type="button"
                                  onClick={() => setShapeSubCategory(cat.id)}
                                  className="text-[11px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
                                >
                                  {lang === 'bn'
                                    ? `সব দেখুন (${catShapes.length})`
                                    : `See all (${catShapes.length})`}
                                </button>
                              )}
                            </div>
                            <div className="grid grid-cols-3 gap-2">
                              {catShapes.slice(0, previewCount).map((shape) => (
                                <button
                                  key={shape.id}
                                  type="button"
                                  onClick={() => onAddShape(shape.id)}
                                  title={lang === 'bn' ? shape.labelBn : shape.labelEn}
                                  className={`${
                                    shape.kind === 'line' ? 'h-12 px-2.5' : 'aspect-square p-2.5'
                                  } rounded-xl glass-tile flex items-center justify-center cursor-pointer hover:scale-[1.03]`}
                                >
                                  <CustomShapeSvg
                                    shapeId={shape.id}
                                    fill={shape.kind === 'line' ? '#111827' : '#334155'}
                                    gradIdPrefix={`grp-${cat.id}-${shape.id}`}
                                  />
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )
                )}
              </div>
            )}

          {/* Lines & Dividers */}
          {(elementCategory === 'all' || elementCategory === 'lines' || Boolean(searchQ)) &&
            filteredLines.length > 0 && (
              <div>
                <div className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200 mb-2">
                  <span>{lang === 'bn' ? 'লাইন ও ডিভাইডার' : 'Lines & Dividers'}</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {filteredLines.map((line) => (
                    <button
                      key={line.id}
                      type="button"
                      onClick={() => onAddShape(line.id)}
                      title={lang === 'bn' ? line.labelBn : line.labelEn}
                      className="px-2.5 py-3 rounded-xl glass-tile flex flex-col items-center justify-center gap-1 cursor-pointer"
                    >
                      <div className="w-full h-3">
                        <CustomShapeSvg
                          shapeId={line.id}
                          fill="#111827"
                          gradIdPrefix={`line-${line.id}`}
                        />
                      </div>
                      <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300 truncate max-w-full">
                        {lang === 'bn' ? line.labelBn : line.labelEn}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

          {/* Graphics & Stickers Grid */}
          {(elementCategory === 'all' || elementCategory === 'graphics' || Boolean(searchQ)) &&
            filteredGraphics.length > 0 && (
              <div>
                <div className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200 mb-2">
                  <span>{lang === 'bn' ? 'গ্রাফিক্স ও স্টিকার' : 'Graphics & Stickers'}</span>
                  {elementCategory === 'all' && (
                    <button
                      type="button"
                      onClick={() => setElementCategory('graphics')}
                      className="text-[11px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
                    >
                      {lang === 'bn' ? `সবগুলো (${filteredGraphics.length})` : `See all (${filteredGraphics.length})`}
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {(elementCategory === 'graphics' || searchQ
                    ? filteredGraphics
                    : filteredGraphics.slice(0, 8)
                  ).map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => onAddGraphic(g.id)}
                      title={lang === 'bn' ? g.labelBn : g.labelEn}
                      className="aspect-square p-2 rounded-xl glass-tile flex items-center justify-center cursor-pointer hover:scale-[1.03]"
                    >
                      <CustomGraphicSvg graphicId={g.id} />
                    </button>
                  ))}
                </div>
              </div>
            )}

          {/* Animated Stickers */}
          {(elementCategory === 'animations' || elementCategory === 'all' || Boolean(searchQ)) &&
            filteredAnimations.length > 0 && (
              <div>
                <div className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200 mb-2">
                  <span>{lang === 'bn' ? 'অ্যানিমেটেড স্টিকার' : 'Animated Stickers'}</span>
                  {elementCategory === 'all' && (
                    <button
                      type="button"
                      onClick={() => setElementCategory('animations')}
                      className="text-[11px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
                    >
                      {lang === 'bn' ? `সবগুলো (${filteredAnimations.length})` : `See all (${filteredAnimations.length})`}
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(elementCategory === 'animations' || searchQ
                    ? filteredAnimations
                    : filteredAnimations.slice(0, 6)
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onAddGraphic(item.graphicId, item.animation)}
                      className="p-2 rounded-xl glass-tile flex flex-col items-center gap-1 cursor-pointer"
                    >
                      <div className={`w-10 h-10 custom-anim-${item.animation}`}>
                        <CustomGraphicSvg graphicId={item.graphicId} />
                      </div>
                      <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300 truncate w-full text-center">
                        {lang === 'bn' ? item.labelBn : item.labelEn}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

          {/* Frames & Photo Grids (Visual Illustrated Previews - No 1x Text Boxes!) */}
          {(elementCategory === 'frames' || elementCategory === 'all' || Boolean(searchQ)) &&
            filteredFrames.length > 0 && (
              <div>
                <div className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200 mb-2">
                  <span>{lang === 'bn' ? 'ফটো ফ্রেম ও গ্রিড' : 'Frames & Grids'}</span>
                  {elementCategory === 'all' && (
                    <button
                      type="button"
                      onClick={() => setElementCategory('frames')}
                      className="text-[11px] font-semibold text-[#2563EB] hover:underline cursor-pointer"
                    >
                      {lang === 'bn' ? `সবগুলো (${filteredFrames.length})` : `See all (${filteredFrames.length})`}
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(elementCategory === 'frames' || searchQ
                    ? filteredFrames
                    : filteredFrames.slice(0, 8)
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => onAddFrame(f.id)}
                      className="p-2 rounded-xl glass-tile flex items-center gap-2.5 text-left cursor-pointer hover:scale-[1.01]"
                    >
                      <div className="w-10 h-10 shrink-0 rounded-lg bg-[#F4F7FC] dark:bg-slate-900 border border-[#E6EDF7] dark:border-slate-700 p-1 flex items-center justify-center">
                        <FramePreviewThumb frameId={f.id} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-bold text-slate-800 dark:text-slate-100 leading-tight truncate">
                          {lang === 'bn' ? f.labelBn : f.labelEn}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                          {f.slots}{' '}
                          {lang === 'bn'
                            ? f.slots === 1
                              ? 'টি ছবির স্লট'
                              : 'টি ছবির গ্রিড'
                            : f.slots === 1
                            ? 'photo slot'
                            : 'photo grid'}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
        </div>
      )}

      {/* 2. TEMPLATES TAB (Canva-style 1-Click Starter Designs) */}
      {activeTab === 'templates' && (
        <div className="space-y-3.5">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {(
              [
                ['all', lang === 'bn' ? 'সবগুলো' : 'All'],
                ['poster', lang === 'bn' ? 'পোস্টার' : 'Posters'],
                ['card', lang === 'bn' ? 'কার্ড' : 'Cards'],
                ['certificate', lang === 'bn' ? 'সার্টিফিকেট' : 'Certificate'],
                ['social', lang === 'bn' ? 'সোশ্যাল' : 'Social'],
                ['notice', lang === 'bn' ? 'নোটিশ' : 'Notice'],
              ] as const
            ).map(([cat, label]) => (
              <button
                key={cat}
                type="button"
                onClick={() => setTemplateCategory(cat)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition border ${
                  templateCategory === cat
                    ? 'bg-[#111827] text-[#F59E0B] border-[#111827] dark:bg-[#2563EB] dark:text-white dark:border-[#2563EB]'
                    : 'bg-[#F4F7FC] dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-[#E6EDF7] dark:border-slate-700 hover:border-[#2563EB]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {filteredTemplates.map((tpl) => {
              const preset = CUSTOM_CANVAS_PRESETS.find((p) => p.id === tpl.presetId);
              const isDarkTpl =
                tpl.background.includes('#111827') || tpl.background.includes('#0F172A');
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => onApplyTemplate(tpl.id)}
                  className="group rounded-xl glass-tile overflow-hidden text-left cursor-pointer flex flex-col"
                >
                  {/* Visual Miniature Template Preview */}
                  <div
                    className="w-full h-28 p-2.5 flex flex-col justify-between relative overflow-hidden border-b border-[#E6EDF7] dark:border-slate-700"
                    style={{ background: tpl.background }}
                  >
                    <div
                      className="h-1.5 w-10 rounded-full"
                      style={{ backgroundColor: tpl.accentHex }}
                    />
                    <div className="space-y-1">
                      <div
                        className="text-[11px] font-extrabold leading-tight line-clamp-2"
                        style={{ color: isDarkTpl ? '#FDE047' : tpl.secondaryHex }}
                      >
                        {lang === 'bn' ? tpl.nameBn : tpl.nameEn}
                      </div>
                      <div
                        className="h-1 w-14 rounded-full opacity-55"
                        style={{ backgroundColor: isDarkTpl ? '#E2E8F0' : '#475569' }}
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <span
                        className="w-6 h-6 rounded-md opacity-90"
                        style={{ backgroundColor: tpl.accentHex }}
                      />
                      <span
                        className="text-[9px] font-bold uppercase tracking-wider opacity-80"
                        style={{ color: isDarkTpl ? '#FFFFFF' : '#111827' }}
                      >
                        {lang === 'bn' ? 'প্রয়োগ করুন' : 'Use'}
                      </span>
                    </div>
                  </div>
                  <div className="p-2">
                    <div className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">
                      {lang === 'bn' ? tpl.nameBn : tpl.nameEn}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {preset ? (lang === 'bn' ? preset.nameBn : preset.nameEn) : tpl.presetId}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. TEXT TAB */}
      {activeTab === 'text' && (
        <div className="space-y-3.5">
          <button
            type="button"
            onClick={() =>
              onAddText({
                text: lang === 'bn' ? 'আপনার লেখা লিখুন' : 'Your paragraph text',
                fontSize: 22,
                fontWeight: 'normal',
                color: '#111827',
              })
            }
            className="w-full py-2.5 px-4 rounded-xl glass-btn-primary text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <ClayIcon name="tab-text" className="w-4 h-4" />
            <span>{lang === 'bn' ? 'টেক্সট বক্স যোগ করুন' : 'Add a text box'}</span>
          </button>

          {/* Brand Fonts / Custom Font Upload */}
          <div className="p-3 rounded-xl border border-[#E6EDF7] dark:border-slate-700 bg-[#F4F7FC]/80 dark:bg-slate-800/40 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                {lang === 'bn' ? 'কাস্টম / ব্র্যান্ড ফন্ট' : 'Brand Fonts'}
              </span>
              <span className="text-[10px] text-slate-500">.ttf / .otf / .woff</span>
            </div>
            <button
              type="button"
              onClick={() => fontInputRef.current?.click()}
              className="w-full py-2 px-3 rounded-xl glass-tile text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ClayIcon name="upload" className="w-4 h-4" />
              <span>{lang === 'bn' ? 'নিজস্ব ফন্ট আপলোড করুন' : 'Add your brand fonts'}</span>
            </button>
            {state.customFonts.length > 0 && (
              <div className="space-y-1 pt-1">
                {state.customFonts.map((cf) => (
                  <div
                    key={cf.id}
                    className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-[#E6EDF7] dark:border-slate-700 text-xs"
                  >
                    <span
                      className="font-semibold truncate text-slate-700 dark:text-slate-200"
                      style={{ fontFamily: cf.familyName }}
                    >
                      {cf.familyName}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteCustomFont(cf.id)}
                      className="text-slate-400 hover:text-red-500 p-0.5 cursor-pointer"
                      title="Remove font"
                    >
                      <ClayIcon name="trash" className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Default Text Styles */}
          <div>
            <div className="text-xs font-bold text-slate-700 dark:text-slate-200 mb-2">
              {lang === 'bn' ? 'ডিফল্ট টেক্সট স্টাইল' : 'Default text styles'}
            </div>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() =>
                  onAddText({
                    text: lang === 'bn' ? 'বড় হেডিং লিখুন' : 'Add a heading',
                    fontSize: 44,
                    fontWeight: 'bold',
                    color: '#111827',
                  })
                }
                className="w-full text-left px-3.5 py-3 rounded-xl glass-tile text-xl font-extrabold text-slate-900 dark:text-white cursor-pointer"
              >
                {lang === 'bn' ? 'বড় হেডিং লিখুন' : 'Add a heading'}
              </button>
              <button
                type="button"
                onClick={() =>
                  onAddText({
                    text: lang === 'bn' ? 'সাব-হেডিং লিখুন' : 'Add a subheading',
                    fontSize: 28,
                    fontWeight: 'bold',
                    color: '#1E293B',
                  })
                }
                className="w-full text-left px-3.5 py-2.5 rounded-xl glass-tile text-sm font-bold text-slate-800 dark:text-slate-100 cursor-pointer"
              >
                {lang === 'bn' ? 'সাব-হেডিং লিখুন' : 'Add a subheading'}
              </button>
              <button
                type="button"
                onClick={() =>
                  onAddText({
                    text: lang === 'bn' ? 'বিস্তারিত লেখা লিখুন' : 'Add a little bit of body text',
                    fontSize: 18,
                    fontWeight: 'normal',
                    color: '#334155',
                  })
                }
                className="w-full text-left px-3.5 py-2.5 rounded-xl glass-tile text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                {lang === 'bn' ? 'সাধারণ বডি টেক্সট' : 'Add a little bit of body text'}
              </button>
            </div>
          </div>

          {/* Dynamic Text: Page Numbers */}
          <div>
            <div className="text-xs font-bold text-slate-700 dark:text-slate-200 mb-2">
              {lang === 'bn' ? 'ডাইনামিক টেক্সট' : 'Dynamic text'}
            </div>
            <button
              type="button"
              onClick={() =>
                onAddText({
                  text: '1',
                  fontSize: 18,
                  fontWeight: 'bold',
                  isPageNumber: true,
                  color: '#475569',
                })
              }
              className="w-full p-2.5 rounded-xl glass-tile flex items-center gap-3 cursor-pointer"
            >
              <div className="w-10 h-10 rounded-lg bg-[#111827] text-[#F59E0B] font-bold text-xs flex items-center justify-center shrink-0 tabular-nums">
                1 / 2
              </div>
              <div className="text-left">
                <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  {lang === 'bn' ? 'পেইজ নাম্বার' : 'Page numbers'}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400">
                  {lang === 'bn' ? 'প্রতি পেইজে অটোমেটিক সংখ্যা' : 'Auto-numbers on every page'}
                </div>
              </div>
            </button>
          </div>

          {/* Curated Font Combinations & Effects (Screenshots 15-24 + Bangla Studio Combos) */}
          <div>
            <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200 mb-2">
              <span>{lang === 'bn' ? 'ফন্ট কম্বিনেশন ও ইফেক্ট' : 'Font combinations & effects'}</span>
              <span className="text-[10px] font-semibold text-slate-400 tabular-nums">
                {CUSTOM_FONT_COMBINATIONS.length}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {CUSTOM_FONT_COMBINATIONS.map((combo) => (
                <button
                  key={combo.id}
                  type="button"
                  title={combo.label}
                  onClick={() => {
                    if (onAddFontCombination) {
                      onAddFontCombination(combo);
                    } else if (combo.parts[0]) {
                      const p = combo.parts[0];
                      onAddText({
                        text: p.text,
                        fontFamily: p.fontFamily,
                        fontSize: p.fontSize,
                        fontWeight: p.fontWeight,
                        color: p.color,
                        textEffect: p.textEffect,
                        effectColor: p.effectColor,
                        letterSpacing: p.letterSpacing,
                        lineHeight: p.lineHeight,
                      });
                    }
                  }}
                  className={`p-2.5 min-h-[76px] rounded-xl flex flex-col items-center justify-center text-center cursor-pointer transition hover:scale-[1.02] border overflow-hidden ${
                    combo.darkBg
                      ? 'bg-[#111827] border-slate-800 text-white'
                      : 'glass-tile text-slate-900 dark:text-white'
                  }`}
                >
                  <div className="w-full flex flex-col items-center justify-center leading-tight gap-0.5 pointer-events-none select-none">
                    {combo.parts.map((part, pIdx) => {
                      const previewSize = Math.max(
                        9,
                        Math.min(18, Math.round(part.fontSize * 0.36))
                      );
                      const effStyle = buildTextEffectStyle({
                        id: `${combo.id}-${pIdx}`,
                        type: 'text',
                        x: 0,
                        y: 0,
                        width: 100,
                        height: 40,
                        rotation: 0,
                        opacity: 1,
                        color: part.color,
                        textEffect: part.textEffect || 'none',
                        effectColor: part.effectColor || '#E58D00',
                      });
                      const isBox = part.textEffect === 'background';
                      return (
                        <div
                          key={`${combo.id}-part-${pIdx}`}
                          className="max-w-full whitespace-pre-line break-words leading-[1.06]"
                          style={{
                            fontFamily: part.fontFamily,
                            fontSize: `${previewSize}px`,
                            fontWeight: part.fontWeight || 'normal',
                            fontStyle: part.fontStyle || 'normal',
                            letterSpacing: part.letterSpacing
                              ? `${Math.max(-1, part.letterSpacing * 0.35)}px`
                              : undefined,
                            color: part.color,
                            ...effStyle,
                            padding: isBox ? '2px 7px' : undefined,
                            borderRadius: isBox ? '5px' : undefined,
                            transform: part.tiltDeg ? `rotate(${part.tiltDeg}deg)` : undefined,
                            WebkitTextStroke:
                              part.textEffect === 'hollow' ||
                              part.textEffect === 'splice' ||
                              part.textEffect === 'outline' ||
                              part.textEffect === 'double-outline'
                                ? `1px ${
                                    part.textEffect === 'hollow' || part.textEffect === 'splice'
                                      ? part.color
                                      : part.effectColor || '#E58D00'
                                  }`
                                : undefined,
                          }}
                        >
                          {part.text}
                        </div>
                      );
                    })}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 4. UPLOADS TAB (Photos & Videos with Temporary IndexedDB Backup) */}
      {activeTab === 'uploads' && (
        <div className="space-y-3.5">
          <button
            type="button"
            onClick={() => mediaInputRef.current?.click()}
            className="w-full py-2.5 px-4 rounded-xl glass-btn-primary text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <ClayIcon name="upload" className="w-4 h-4" />
            <span>{lang === 'bn' ? 'ফটো / ভিডিও আপলোড করুন' : 'Upload photos & videos'}</span>
          </button>

          <div
            onDragOver={(e) => {
              e.preventDefault();
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                onUploadMediaFiles(e.dataTransfer.files);
              }
            }}
            onClick={() => mediaInputRef.current?.click()}
            className="glass-dropzone rounded-xl p-3 text-center cursor-pointer"
          >
            <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              {lang === 'bn'
                ? 'ছবি বা ভিডিও ড্র্যাগ করে ছাড়ুন অথবা ক্লিক করুন'
                : 'Drag & drop images or videos here, or click to browse'}
            </p>
            <p className="text-[10px] text-slate-400 mt-0.5">
              {lang === 'bn'
                ? 'সাময়িক ব্যাকআপ হিসেবে সংরক্ষিত থাকবে (রিসেট করলে মুছে যাবে)'
                : 'Saved as temporary offline backup until you click Reset'}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-1 glass-track p-1 rounded-xl text-[11px] font-bold">
            {(['all', 'image', 'video'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setUploadFilter(k)}
                className={`py-1.5 rounded-lg cursor-pointer transition ${
                  uploadFilter === k
                    ? 'glass-tab-active text-[#2563EB] dark:text-blue-300'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {k === 'all'
                  ? lang === 'bn'
                    ? 'সব'
                    : 'All'
                  : k === 'image'
                  ? lang === 'bn'
                    ? 'ছবি'
                    : 'Images'
                  : lang === 'bn'
                  ? 'ভিডিও'
                  : 'Videos'}
              </button>
            ))}
          </div>

          {state.uploadedAssets.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400">
              {lang === 'bn'
                ? 'এখনো কোনো ফটো বা ভিডিও আপলোড করা হয়নি।'
                : 'No photos or videos uploaded yet.'}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {state.uploadedAssets
                .filter((a) => uploadFilter === 'all' || a.kind === uploadFilter)
                .map((asset) => (
                  <div
                    key={asset.id}
                    className="group relative rounded-xl overflow-hidden border border-[#E6EDF7] dark:border-slate-700 bg-slate-100 dark:bg-slate-800 aspect-square"
                  >
                    <button
                      type="button"
                      onClick={() => onPlaceAsset(asset.id)}
                      className="w-full h-full block cursor-pointer"
                      title={lang === 'bn' ? 'পেইজে যোগ করুন' : 'Click to add to page'}
                    >
                      {asset.kind === 'video' ? (
                        <video
                          src={asset.src}
                          muted
                          playsInline
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <img
                          src={asset.src}
                          alt={asset.name}
                          className="w-full h-full object-cover"
                        />
                      )}
                    </button>
                    {asset.kind === 'video' && (
                      <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded bg-slate-900/80 text-white text-[10px] font-bold flex items-center gap-1 pointer-events-none">
                        <Film className="w-3 h-3" /> Video
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteAsset(asset.id);
                      }}
                      className="opacity-0 group-hover:opacity-100 transition absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-red-600 text-white flex items-center justify-center shadow-sm cursor-pointer"
                      title={lang === 'bn' ? 'মুছে ফেলুন' : 'Delete upload'}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {/* 5. SIZE & BACKGROUND TAB */}
      {activeTab === 'design' && (
        <div className="space-y-4">
          <div>
            <div className="text-xs font-bold text-slate-700 dark:text-slate-200 mb-2">
              {lang === 'bn' ? 'পেইজ সাইজ প্রিসেট' : 'Canvas Size Presets'}
            </div>
            <div className="space-y-1.5">
              {CUSTOM_CANVAS_PRESETS.map((preset) => {
                const active = state.presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      onApplyPreset(preset.id);
                      setCustomWInput(preset.widthPx);
                      setCustomHInput(preset.heightPx);
                    }}
                    className={`w-full px-3 py-2 rounded-xl text-left flex items-center justify-between gap-2 text-xs border transition cursor-pointer ${
                      active
                        ? 'border-[#2563EB] bg-[#EAF2FF] dark:bg-blue-950/40 text-[#2563EB] dark:text-blue-300 font-bold'
                        : 'glass-tile text-slate-700 dark:text-slate-200 font-semibold'
                    }`}
                  >
                    <span className="truncate">{lang === 'bn' ? preset.nameBn : preset.nameEn}</span>
                    <span className="text-[10px] font-mono opacity-75 shrink-0 tabular-nums">
                      {preset.widthPx}×{preset.heightPx}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-3 rounded-xl border border-[#E6EDF7] dark:border-slate-700 space-y-2">
            <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
              {lang === 'bn' ? 'কাস্টম সাইজ (px)' : 'Custom Canvas Size (px)'}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] text-slate-500">Width</label>
                <input
                  type="number"
                  min={200}
                  max={2400}
                  value={customWInput}
                  onChange={(e) => setCustomWInput(Number(e.target.value) || 794)}
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg glass-input tabular-nums"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-500">Height</label>
                <input
                  type="number"
                  min={200}
                  max={2800}
                  value={customHInput}
                  onChange={(e) => setCustomHInput(Number(e.target.value) || 1123)}
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg glass-input tabular-nums"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={() => onApplyCustomCanvasSize(customWInput, customHInput)}
              className="w-full py-1.5 rounded-lg glass-btn-primary text-white text-xs font-bold cursor-pointer"
            >
              {lang === 'bn' ? 'সাইজ প্রয়োগ করুন' : 'Apply Custom Size'}
            </button>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200">
              <span>{lang === 'bn' ? 'পেইজ ব্যাকগ্রাউন্ড রঙ' : 'Page Background'}</span>
              <button
                type="button"
                onClick={onOpenPageBgPicker}
                className="text-[11px] font-bold text-[#2563EB] hover:underline cursor-pointer"
              >
                {lang === 'bn' ? 'সব রঙ ও গ্রেডিয়েন্ট' : 'All colors'}
              </button>
            </div>
            <div className="grid grid-cols-6 gap-2">
              {[
                '#FFFFFF',
                '#F4F7FC',
                '#EAF2FF',
                '#111827',
                'linear-gradient(135deg, #FEF3C7 0%, #FFFBEB 100%)',
                'linear-gradient(135deg, #0F172A 0%, #1E3A8A 100%)',
              ].map((bg) => (
                <button
                  key={bg}
                  type="button"
                  onClick={() => onApplyPageBackground(bg)}
                  className={`h-8 rounded-lg border transition hover:scale-105 cursor-pointer ${
                    activePage?.background === bg
                      ? 'ring-2 ring-[#2563EB] border-white'
                      : 'border-slate-300 dark:border-slate-600'
                  }`}
                  style={{ background: bg }}
                  title={bg}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={onOpenPageBgPicker}
              className="w-full px-3 py-2 rounded-xl glass-tile flex items-center gap-2.5 text-xs font-semibold cursor-pointer"
            >
              <span
                className="w-6 h-6 rounded-full border border-slate-300 shrink-0"
                style={{ background: activePage?.background || '#ffffff' }}
              />
              <span>{lang === 'bn' ? 'কাস্টম রঙ বা গ্রেডিয়েন্ট বাছুন' : 'Custom color or gradient'}</span>
            </button>
          </div>

          <div className="pt-2 border-t border-[#E6EDF7] dark:border-slate-700">
            <button
              type="button"
              onClick={onResetCustomStudio}
              className="w-full py-2 px-3 rounded-xl border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ClayIcon name="reset" className="w-4 h-4" />
              <span>
                {lang === 'bn'
                  ? 'কাস্টম স্টুডিও রিসেট ও ব্যাকআপ মুছুন'
                  : 'Reset Custom Studio & Clear Backup'}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
