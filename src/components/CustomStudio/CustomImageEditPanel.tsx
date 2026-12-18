import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpCircle,
  Contrast,
  Eraser,
  Image as ImageIcon,
  Layers,
  Loader2,
  Paintbrush,
  Palette,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Thermometer,
  Wand2,
  X,
} from 'lucide-react';
import {
  CustomCanvasElement,
  CustomColorEditEntry,
  CustomImageAdjustments,
  CustomImageEditSubView,
  CustomImageFilterId,
  CustomImageSelectTarget,
  CustomStyleMatchId,
} from '../../types';
import {
  CUSTOM_IMAGE_FILTERS,
  CUSTOM_STYLE_MATCHES,
  DEFAULT_IMAGE_ADJUSTMENTS,
  hasActiveImageAdjustments,
  hasAnyImageEdits,
} from '../../utils/customImageEditor';
import {
  BG_REMOVER_GRADIENTS,
  BG_REMOVER_SCENES,
  BgRemoverBackdropType,
  BgRemoverGradientId,
  BgRemoverSceneId,
  BgRemoverShadowMode,
} from '../../utils/universalBgRemover';

interface CustomImageEditPanelProps {
  lang: 'bn' | 'en';
  element: CustomCanvasElement;
  subView: Exclude<CustomImageEditSubView, null>;
  setSubView: (v: CustomImageEditSubView) => void;
  activeColorHex: string | null;
  setActiveColorHex: (hex: string | null) => void;
  isProcessing: boolean;
  processingLabel: string;
  onUpdateAdjustments: (nextAdj: CustomImageAdjustments) => void;
  onUpdateFilter: (filterId: CustomImageFilterId, intensity?: number) => void;
  onUpdateStyleMatch: (styleId: CustomStyleMatchId) => void;
  onAutoAdjust: () => void;
  onResetAdjustments: () => void;
  onRevertToOriginal: () => void;
  onRunBgRemover: () => void;
  onRunUpscale: () => void;
  onRunMagicLayers: () => void;
  onOpenMagicEraser: () => void;
  onApplyGeneratedBackground: (opts: {
    bgType: BgRemoverBackdropType;
    solidColor: string;
    gradientId: BgRemoverGradientId;
    sceneId: BgRemoverSceneId;
    shadowMode: BgRemoverShadowMode;
    stickerOutlinePx: number;
  }) => void;
  onRunMagicEdit: (modeOrPrompt: string) => void;
}

interface AdjustSliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  gradientTrack?: string;
  onChange: (val: number) => void;
}

const AdjustSliderRow: React.FC<AdjustSliderRowProps> = ({
  label,
  value,
  min,
  max,
  gradientTrack,
  onChange,
}) => (
  <div className="space-y-1">
    <div className="flex items-center justify-between gap-2">
      <span className="text-[11.5px] font-semibold text-slate-700 dark:text-slate-200 truncate">
        {label}
      </span>
      <input
        type="number"
        min={min}
        max={max}
        value={value}
        onChange={(e) => {
          const parsed = Number(e.target.value);
          if (!Number.isNaN(parsed)) {
            onChange(Math.max(min, Math.min(max, Math.round(parsed))));
          }
        }}
        className="w-12 h-7 text-center text-xs font-bold rounded-lg border border-[#E6DFD3] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 outline-none focus:border-[#E58D00] tabular-nums"
      />
    </div>
    <div className="relative flex items-center">
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={
          gradientTrack
            ? { background: gradientTrack, height: '5px', borderRadius: '999px' }
            : undefined
        }
        className="w-full canva-zoom-slider cursor-pointer"
      />
    </div>
  </div>
);

export const CustomImageEditPanel: React.FC<CustomImageEditPanelProps> = ({
  lang,
  element,
  subView,
  setSubView,
  activeColorHex,
  setActiveColorHex,
  isProcessing,
  processingLabel,
  onUpdateAdjustments,
  onUpdateFilter,
  onUpdateStyleMatch,
  onAutoAdjust,
  onResetAdjustments,
  onRevertToOriginal,
  onRunBgRemover,
  onRunUpscale,
  onRunMagicLayers,
  onOpenMagicEraser,
  onApplyGeneratedBackground,
  onRunMagicEdit,
}) => {
  const [showAllStyles, setShowAllStyles] = useState(false);
  const [showAllFilters, setShowAllFilters] = useState(false);

  // BG Generator local controls
  const [bgType, setBgType] = useState<BgRemoverBackdropType>('scene');
  const [bgSolidColor, setBgSolidColor] = useState('#1877F2');
  const [bgGradientId, setBgGradientId] = useState<BgRemoverGradientId>('warm-amber');
  const [bgSceneId, setBgSceneId] = useState<BgRemoverSceneId>('pedestal');
  const [bgShadowMode, setBgShadowMode] = useState<BgRemoverShadowMode>('soft-drop');
  const [bgStickerOutline, setBgStickerOutline] = useState(0);

  // Magic Edit prompt
  const [magicPrompt, setMagicPrompt] = useState('');

  const adj: CustomImageAdjustments = {
    ...DEFAULT_IMAGE_ADJUSTMENTS,
    ...(element.imageAdjustments || {}),
  };

  const extractedColors = element.extractedColors || [];
  const selectTarget: CustomImageSelectTarget = adj.selectTarget || 'all';
  const currentFilter = element.imageFilter || 'none';
  const currentFilterInt = element.imageFilterIntensity ?? 100;
  const currentStyle = element.styleMatch || 'none';
  const basePreviewSrc = element.baseSrc || element.src || '';

  useEffect(() => {
    if (activeColorHex && subView !== 'adjust') {
      setSubView('adjust');
    }
  }, [activeColorHex, subView, setSubView]);

  const setAdjField = <K extends keyof CustomImageAdjustments>(
    key: K,
    val: CustomImageAdjustments[K]
  ) => {
    onUpdateAdjustments({
      ...adj,
      [key]: val,
    });
  };

  const updateColorEdit = (hex: string, patch: Partial<CustomColorEditEntry>) => {
    const prevMap = adj.colorEdits || {};
    const cur: CustomColorEditEntry = prevMap[hex] || {
      hueShift: 0,
      satShift: 0,
      lightShift: 0,
    };
    const nextEntry = { ...cur, ...patch };
    const isEmpty =
      nextEntry.hueShift === 0 &&
      nextEntry.satShift === 0 &&
      nextEntry.lightShift === 0 &&
      !nextEntry.replaceHex;
    const nextMap = { ...prevMap };
    if (isEmpty) delete nextMap[hex];
    else nextMap[hex] = nextEntry;
    onUpdateAdjustments({ ...adj, colorEdits: nextMap });
  };

  const targetBar = (
    <div>
      <div className="text-[11.5px] font-bold text-slate-700 dark:text-slate-200 mb-1.5">
        {lang === 'bn' ? 'অংশ নির্বাচন (Select)' : 'Select'}
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {(
          [
            ['all', lang === 'bn' ? 'সম্পূর্ণ ছবি' : 'All'],
            ['foreground', lang === 'bn' ? 'সাবজেক্ট' : 'Foreground'],
            ['background', lang === 'bn' ? 'ব্যাকগ্রাউন্ড' : 'Background'],
          ] as [CustomImageSelectTarget, string][]
        ).map(([id, label]) => {
          const active = selectTarget === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setAdjField('selectTarget', id)}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border transition cursor-pointer whitespace-nowrap truncate ${
                active
                  ? 'border-[#E58D00] bg-[#FFF4E0] dark:bg-amber-950/50 text-[#D97706] dark:text-amber-300 shadow-2xs'
                  : 'border-[#EAE4D8] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-[#E58D00]/60'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );

  // =========================================================================
  // VIEW 2: ADJUST (Screenshots 3 & 4)
  // =========================================================================
  if (subView === 'adjust') {
    const activeEditEntry = activeColorHex
      ? adj.colorEdits?.[activeColorHex] || { hueShift: 0, satShift: 0, lightShift: 0 }
      : null;

    return (
      <div className="flex flex-col h-full w-full min-w-0">
        {/* Header */}
        <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-[#EAE4D8] dark:border-slate-700">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSubView('home')}
              className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
              title="Back"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              {lang === 'bn' ? 'অ্যাডজাস্টমেন্ট (Adjust)' : 'Adjust'}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setSubView(null)}
            className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-4 pr-0.5 pb-4">
          {targetBar}

          {/* Auto-adjust Button */}
          <button
            type="button"
            disabled={isProcessing}
            onClick={onAutoAdjust}
            className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#E58D00] to-[#D97706] hover:from-[#D97706] hover:to-[#B45309] text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-60 transition"
          >
            {isProcessing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            <span>{lang === 'bn' ? 'অটো-অ্যাডজাস্ট (Auto-adjust)' : 'Auto-adjust'}</span>
          </button>

          {/* White Balance */}
          <div className="space-y-2.5 pt-1 border-t border-[#EAE4D8] dark:border-slate-800">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800 dark:text-slate-100">
              <Thermometer className="w-3.5 h-3.5 text-[#D97706]" />
              <span>{lang === 'bn' ? 'হোয়াইট ব্যালেন্স' : 'White balance'}</span>
            </div>
            <AdjustSliderRow
              label={lang === 'bn' ? 'টেম্পারেচার (Temperature)' : 'Temperature'}
              value={adj.temperature ?? 0}
              min={-100}
              max={100}
              gradientTrack="linear-gradient(90deg, #60A5FA 0%, #F1F5F9 50%, #F59E0B 100%)"
              onChange={(v) => setAdjField('temperature', v)}
            />
            <AdjustSliderRow
              label={lang === 'bn' ? 'টিন্ট (Tint)' : 'Tint'}
              value={adj.tint ?? 0}
              min={-100}
              max={100}
              gradientTrack="linear-gradient(90deg, #4ADE80 0%, #F1F5F9 50%, #EC4899 100%)"
              onChange={(v) => setAdjField('tint', v)}
            />
          </div>

          {/* Light */}
          <div className="space-y-2.5 pt-2 border-t border-[#EAE4D8] dark:border-slate-800">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800 dark:text-slate-100">
              <Sun className="w-3.5 h-3.5 text-[#D97706]" />
              <span>{lang === 'bn' ? 'আলো (Light)' : 'Light'}</span>
            </div>
            <AdjustSliderRow
              label={lang === 'bn' ? 'ব্রাইটনেস (Brightness)' : 'Brightness'}
              value={adj.brightness ?? 0}
              min={-100}
              max={100}
              onChange={(v) => setAdjField('brightness', v)}
            />
            <AdjustSliderRow
              label={lang === 'bn' ? 'কনট্রাস্ট (Contrast)' : 'Contrast'}
              value={adj.contrast ?? 0}
              min={-100}
              max={100}
              onChange={(v) => setAdjField('contrast', v)}
            />
            <AdjustSliderRow
              label={lang === 'bn' ? 'হাইলাইটস (Highlights)' : 'Highlights'}
              value={adj.highlights ?? 0}
              min={-100}
              max={100}
              onChange={(v) => setAdjField('highlights', v)}
            />
            <AdjustSliderRow
              label={lang === 'bn' ? 'শ্যাডোস (Shadows)' : 'Shadows'}
              value={adj.shadows ?? 0}
              min={-100}
              max={100}
              onChange={(v) => setAdjField('shadows', v)}
            />
            <AdjustSliderRow
              label={lang === 'bn' ? 'হোয়াইটস (Whites)' : 'Whites'}
              value={adj.whites ?? 0}
              min={-100}
              max={100}
              onChange={(v) => setAdjField('whites', v)}
            />
            <AdjustSliderRow
              label={lang === 'bn' ? 'ব্ল্যাকস (Blacks)' : 'Blacks'}
              value={adj.blacks ?? 0}
              min={-100}
              max={100}
              onChange={(v) => setAdjField('blacks', v)}
            />
          </div>

          {/* Color & Invert + Color Edit */}
          <div className="space-y-2.5 pt-2 border-t border-[#EAE4D8] dark:border-slate-800">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800 dark:text-slate-100">
                <Palette className="w-3.5 h-3.5 text-[#D97706]" />
                <span>{lang === 'bn' ? 'কালার (Color)' : 'Color'}</span>
              </div>
              <label className="flex items-center gap-2 text-[11px] font-bold text-slate-600 dark:text-slate-300 cursor-pointer">
                <span>{lang === 'bn' ? 'ইনভার্ট' : 'Invert'}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={Boolean(adj.invert)}
                  onClick={() => setAdjField('invert', !adj.invert)}
                  className={`w-9 h-5 rounded-full transition relative cursor-pointer ${
                    adj.invert ? 'bg-[#E58D00]' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                      adj.invert ? 'translate-x-4' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </label>
            </div>

            <AdjustSliderRow
              label={lang === 'bn' ? 'ভাইব্রেন্স (Vibrance)' : 'Vibrance'}
              value={adj.vibrance ?? 0}
              min={-100}
              max={100}
              onChange={(v) => setAdjField('vibrance', v)}
            />
            <AdjustSliderRow
              label={lang === 'bn' ? 'স্যাচুরেশন (Saturation)' : 'Saturation'}
              value={adj.saturation ?? 0}
              min={-100}
              max={100}
              onChange={(v) => setAdjField('saturation', v)}
            />

            {/* Color edit (dominant swatches from photo) */}
            {extractedColors.length > 0 && (
              <div className="pt-1 space-y-2">
                <div className="text-[11.5px] font-bold text-slate-700 dark:text-slate-200">
                  {lang === 'bn' ? 'নির্দিষ্ট রঙ এডিট (Color edit)' : 'Color edit'}
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setActiveColorHex(null)}
                    className={`w-8 h-8 rounded-full overflow-hidden border-2 cursor-pointer transition ${
                      activeColorHex === null
                        ? 'border-[#E58D00] ring-2 ring-[#E58D00]/30'
                        : 'border-slate-300 dark:border-slate-600'
                    }`}
                    title={lang === 'bn' ? 'সব রঙ' : 'All image colors'}
                  >
                    {basePreviewSrc && (
                      <img src={basePreviewSrc} alt="" className="w-full h-full object-cover" />
                    )}
                  </button>
                  {extractedColors.slice(0, 5).map((hex) => {
                    const isEdited = Boolean(adj.colorEdits?.[hex]);
                    const isSel = activeColorHex === hex;
                    return (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setActiveColorHex(isSel ? null : hex)}
                        className={`w-8 h-8 rounded-full border-2 cursor-pointer transition relative hover:scale-105 ${
                          isSel
                            ? 'border-[#111827] dark:border-white ring-2 ring-[#E58D00]'
                            : 'border-white dark:border-slate-700 shadow-xs'
                        }`}
                        style={{ backgroundColor: adj.colorEdits?.[hex]?.replaceHex || hex }}
                        title={hex}
                      >
                        {isEdited && (
                          <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#E58D00] border border-white" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {activeColorHex && activeEditEntry && (
                  <div className="p-2.5 rounded-xl bg-[#FAF7F2] dark:bg-slate-900 border border-[#EAE4D8] dark:border-slate-700 space-y-2.5">
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-4 h-4 rounded-full border border-slate-300"
                          style={{ backgroundColor: activeColorHex }}
                        />
                        <span>{lang === 'bn' ? 'রঙ পরিবর্তন করুন' : `Tuning ${activeColorHex}`}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          updateColorEdit(activeColorHex, {
                            hueShift: 0,
                            satShift: 0,
                            lightShift: 0,
                            replaceHex: undefined,
                          })
                        }
                        className="text-[#D97706] hover:underline cursor-pointer"
                      >
                        Reset
                      </button>
                    </div>
                    <AdjustSliderRow
                      label={lang === 'bn' ? 'হিউ / রঙ (Hue)' : 'Hue'}
                      value={activeEditEntry.hueShift}
                      min={-180}
                      max={180}
                      gradientTrack="linear-gradient(90deg, #ef4444, #eab308, #22c55e, #06b6d4, #3b82f6, #a855f7, #ef4444)"
                      onChange={(v) =>
                        updateColorEdit(activeColorHex, { hueShift: v, replaceHex: undefined })
                      }
                    />
                    <AdjustSliderRow
                      label={lang === 'bn' ? 'স্যাচুরেশন (Saturation)' : 'Saturation'}
                      value={activeEditEntry.satShift}
                      min={-100}
                      max={100}
                      onChange={(v) =>
                        updateColorEdit(activeColorHex, { satShift: v, replaceHex: undefined })
                      }
                    />
                    <AdjustSliderRow
                      label={lang === 'bn' ? 'লাইটনেস (Lightness)' : 'Lightness'}
                      value={activeEditEntry.lightShift}
                      min={-100}
                      max={100}
                      onChange={(v) =>
                        updateColorEdit(activeColorHex, { lightShift: v, replaceHex: undefined })
                      }
                    />
                    <div>
                      <div className="text-[10.5px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        {lang === 'bn' ? 'সরাসরি রঙ বদলান:' : 'Quick replace color:'}
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {['#FFFFFF', '#1877F2', '#0EA5E9', '#0D9488', '#FEF3C7', '#111827', '#DC2626'].map(
                          (rep) => (
                            <button
                              key={rep}
                              type="button"
                              onClick={() => updateColorEdit(activeColorHex, { replaceHex: rep })}
                              className={`w-6 h-6 rounded-full border cursor-pointer ${
                                activeEditEntry.replaceHex === rep
                                  ? 'ring-2 ring-[#E58D00] border-white'
                                  : 'border-slate-300'
                              }`}
                              style={{ backgroundColor: rep }}
                            />
                          )
                        )}
                        <label
                          className="w-6 h-6 rounded-full border border-slate-300 cursor-pointer flex items-center justify-center text-[10px] font-bold"
                          style={{
                            background: 'conic-gradient(red, yellow, lime, aqua, blue, magenta, red)',
                          }}
                          title="Custom color"
                        >
                          <input
                            type="color"
                            value={activeEditEntry.replaceHex || activeColorHex}
                            onChange={(e) =>
                              updateColorEdit(activeColorHex, { replaceHex: e.target.value })
                            }
                            className="sr-only"
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Texture */}
          <div className="space-y-2.5 pt-2 border-t border-[#EAE4D8] dark:border-slate-800">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800 dark:text-slate-100">
              <Contrast className="w-3.5 h-3.5 text-[#D97706]" />
              <span>{lang === 'bn' ? 'টেক্সচার (Texture)' : 'Texture'}</span>
            </div>
            <AdjustSliderRow
              label={lang === 'bn' ? 'শার্পনেস (Sharpness)' : 'Sharpness'}
              value={adj.sharpness ?? 0}
              min={0}
              max={100}
              onChange={(v) => setAdjField('sharpness', v)}
            />
            <AdjustSliderRow
              label={lang === 'bn' ? 'ক্ল্যারিটি (Clarity)' : 'Clarity'}
              value={adj.clarity ?? 0}
              min={-100}
              max={100}
              onChange={(v) => setAdjField('clarity', v)}
            />
            <AdjustSliderRow
              label={lang === 'bn' ? 'ভিনেট (Vignette)' : 'Vignette'}
              value={adj.vignette ?? 0}
              min={0}
              max={100}
              onChange={(v) => setAdjField('vignette', v)}
            />
          </div>
        </div>

        {/* Bottom Reset Adjustments */}
        <div className="pt-2.5 border-t border-[#EAE4D8] dark:border-slate-700 shrink-0">
          <button
            type="button"
            disabled={!hasActiveImageAdjustments(adj)}
            onClick={onResetAdjustments}
            className="w-full py-2 px-3 rounded-xl border border-[#EAE4D8] dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-[#E58D00] hover:text-[#D97706] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer transition"
          >
            {lang === 'bn' ? 'অ্যাডজাস্টমেন্ট রিসেট করুন' : 'Reset adjustments'}
          </button>
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW 3: BG GENERATOR
  // =========================================================================
  if (subView === 'bg-generator') {
    return (
      <div className="flex flex-col h-full w-full min-w-0">
        <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-[#EAE4D8] dark:border-slate-700">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSubView('home')}
              className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              {lang === 'bn' ? 'বিজি জেনারেটর (BG Generator)' : 'BG Generator'}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setSubView(null)}
            className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-4 pr-0.5 pb-4">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {lang === 'bn'
              ? 'ছবির সাবজেক্ট অটোমেটিক আলাদা করে স্টুডিও সিন, গ্রেডিয়েন্ট বা সলিড ব্যাকগ্রাউন্ড তৈরি করুন।'
              : 'Automatically isolates the subject and generates a studio backdrop with realistic shadow.'}
          </p>

          <div className="grid grid-cols-3 gap-1.5 glass-track p-1 rounded-xl text-[11px] font-bold">
            {(
              [
                ['scene', lang === 'bn' ? 'স্টুডিও সিন' : 'Scenes'],
                ['gradient', lang === 'bn' ? 'গ্রেডিয়েন্ট' : 'Gradients'],
                ['solid', lang === 'bn' ? 'সলিড রঙ' : 'Solid'],
              ] as [BgRemoverBackdropType, string][]
            ).map(([t, label]) => (
              <button
                key={t}
                type="button"
                onClick={() => setBgType(t)}
                className={`py-1.5 rounded-lg cursor-pointer transition ${
                  bgType === t
                    ? 'glass-tab-active text-[#D97706] dark:text-amber-300'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {bgType === 'scene' && (
            <div className="grid grid-cols-2 gap-2">
              {BG_REMOVER_SCENES.map((sc) => (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => setBgSceneId(sc.id)}
                  className={`p-2 rounded-xl border text-left cursor-pointer transition ${
                    bgSceneId === sc.id
                      ? 'border-[#E58D00] ring-2 ring-[#E58D00]/25 bg-[#FFF4E0]/50 dark:bg-amber-950/30'
                      : 'glass-tile'
                  }`}
                >
                  <div
                    className="w-full h-14 rounded-lg border border-black/10 mb-1.5"
                    style={{ background: sc.previewCss }}
                  />
                  <div className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">
                    {lang === 'bn' ? sc.nameBn : sc.nameEn}
                  </div>
                </button>
              ))}
            </div>
          )}

          {bgType === 'gradient' && (
            <div className="grid grid-cols-2 gap-2">
              {BG_REMOVER_GRADIENTS.map((gr) => (
                <button
                  key={gr.id}
                  type="button"
                  onClick={() => setBgGradientId(gr.id)}
                  className={`p-2 rounded-xl border text-left cursor-pointer transition ${
                    bgGradientId === gr.id
                      ? 'border-[#E58D00] ring-2 ring-[#E58D00]/25 bg-[#FFF4E0]/50 dark:bg-amber-950/30'
                      : 'glass-tile'
                  }`}
                >
                  <div
                    className="w-full h-12 rounded-lg border border-black/10 mb-1.5"
                    style={{ background: gr.css }}
                  />
                  <div className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">
                    {lang === 'bn' ? gr.nameBn : gr.nameEn}
                  </div>
                </button>
              ))}
            </div>
          )}

          {bgType === 'solid' && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-5 gap-2">
                {['#FFFFFF', '#1877F2', '#0EA5E9', '#0D9488', '#FEF3C7', '#111827', '#9CA3AF', '#EF4444', '#2563EB', '#FAF7F2'].map(
                  (hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setBgSolidColor(hex)}
                      className={`h-9 rounded-lg border cursor-pointer ${
                        bgSolidColor === hex ? 'ring-2 ring-[#E58D00] border-white' : 'border-slate-300'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  )
                )}
              </div>
              <label className="flex items-center justify-between px-3 py-2 rounded-xl glass-tile text-xs font-bold cursor-pointer">
                <span>{lang === 'bn' ? 'কাস্টম রঙ বাছুন' : 'Custom Background Color'}</span>
                <input
                  type="color"
                  value={bgSolidColor}
                  onChange={(e) => setBgSolidColor(e.target.value)}
                  className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent"
                />
              </label>
            </div>
          )}

          <div className="space-y-2 pt-2 border-t border-[#EAE4D8] dark:border-slate-800">
            <div className="text-[11.5px] font-bold text-slate-700 dark:text-slate-200">
              {lang === 'bn' ? 'ছায়া (Shadow Style)' : 'Subject Shadow'}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ['none', lang === 'bn' ? 'কোনো ছায়া নেই' : 'None'],
                  ['soft-drop', lang === 'bn' ? 'সফট ড্রপ' : 'Soft Drop'],
                  ['contact', lang === 'bn' ? 'গ্রাউন্ড শ্যাডো' : 'Contact Floor'],
                  ['studio-float', lang === 'bn' ? 'স্টুডিও ফ্লোট' : 'Studio Float'],
                ] as [BgRemoverShadowMode, string][]
              ).map(([sm, lbl]) => (
                <button
                  key={sm}
                  type="button"
                  onClick={() => setBgShadowMode(sm)}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-bold border cursor-pointer ${
                    bgShadowMode === sm
                      ? 'border-[#E58D00] bg-[#FFF4E0] text-[#D97706]'
                      : 'border-[#EAE4D8] dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <AdjustSliderRow
            label={lang === 'bn' ? 'স্টিকার আউটলাইন (px)' : 'Sticker Outline (px)'}
            value={bgStickerOutline}
            min={0}
            max={20}
            onChange={setBgStickerOutline}
          />
        </div>

        <div className="pt-2.5 border-t border-[#EAE4D8] dark:border-slate-700 shrink-0">
          <button
            type="button"
            disabled={isProcessing}
            onClick={() =>
              onApplyGeneratedBackground({
                bgType,
                solidColor: bgSolidColor,
                gradientId: bgGradientId,
                sceneId: bgSceneId,
                shadowMode: bgShadowMode,
                stickerOutlinePx: bgStickerOutline,
              })
            }
            className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#E58D00] to-[#D97706] text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-60"
          >
            {isProcessing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{processingLabel || 'Generating...'}</span>
              </>
            ) : (
              <>
                <Wand2 className="w-4 h-4" />
                <span>{lang === 'bn' ? 'ব্যাকগ্রাউন্ড তৈরি ও প্রয়োগ করুন' : 'Generate & Apply Background'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW 4: MAGIC EDIT
  // =========================================================================
  if (subView === 'magic-edit') {
    const quickPresets = [
      { id: 'studio-portrait', labelBn: 'স্টুডিও পোর্ট্রেট লাইট', labelEn: 'Studio Portrait Polish' },
      { id: 'white-bg', labelBn: 'সাদা পাসপোর্ট ব্যাকগ্রাউন্ড', labelEn: 'Clean White Backdrop' },
      { id: 'blue-bg', labelBn: 'নীল স্টুডিও ব্যাকগ্রাউন্ড', labelEn: 'Classic Blue Backdrop' },
      { id: 'golden-glow', labelBn: 'গোল্ডেন ওয়ার্ম টোন', labelEn: 'Golden Warm Glow' },
      { id: 'crisp-bw', labelBn: 'হাই-কনট্রাস্ট সাদাকালো', labelEn: 'Editorial B&W' },
      { id: 'product-crisp', labelBn: 'প্রোডাক্ট শার্প ও উজ্জ্বল', labelEn: 'Crisp Product Boost' },
    ];

    return (
      <div className="flex flex-col h-full w-full min-w-0">
        <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-[#EAE4D8] dark:border-slate-700">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSubView('home')}
              className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              {lang === 'bn' ? 'ম্যাজিক এডিট (Magic Edit)' : 'Magic Edit'}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setSubView(null)}
            className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-4 pr-0.5 pb-4">
          <div className="space-y-2">
            <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
              {lang === 'bn' ? 'কী পরিবর্তন করতে চান লিখুন' : 'Describe what to change'}
            </div>
            <textarea
              rows={3}
              value={magicPrompt}
              onChange={(e) => setMagicPrompt(e.target.value)}
              placeholder={
                lang === 'bn'
                  ? 'যেমন: ছবির আলো বাড়ান এবং ব্যাকগ্রাউন্ড সাদা করুন, অথবা কালো স্যুট যোগ করুন...'
                  : 'e.g., Brighten face lighting, change background to studio white, wear formal dark blazer...'
              }
              className="w-full p-2.5 rounded-xl glass-input text-xs text-slate-800 dark:text-slate-100 resize-none"
            />
            <button
              type="button"
              disabled={isProcessing || !magicPrompt.trim()}
              onClick={() => onRunMagicEdit(magicPrompt.trim())}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#E58D00] to-[#D97706] text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{processingLabel || 'Applying Magic Edit...'}</span>
                </>
              ) : (
                <>
                  <Wand2 className="w-4 h-4" />
                  <span>{lang === 'bn' ? 'ম্যাজিক এডিট প্রয়োগ করুন' : 'Apply Magic Edit'}</span>
                </>
              )}
            </button>
          </div>

          <div className="space-y-2 pt-2 border-t border-[#EAE4D8] dark:border-slate-800">
            <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
              {lang === 'bn' ? 'এক-ক্লিক স্মার্ট এডিট' : 'One-Click Studio Edits'}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {quickPresets.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  disabled={isProcessing}
                  onClick={() => onRunMagicEdit(p.id)}
                  className="p-2.5 rounded-xl glass-tile text-left text-[11px] font-bold text-slate-800 dark:text-slate-100 hover:border-[#E58D00] cursor-pointer disabled:opacity-50"
                >
                  {lang === 'bn' ? p.labelBn : p.labelEn}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW 1: EDIT IMAGE HOME (Screenshot 2)
  // =========================================================================
  const visibleStyles = showAllStyles ? CUSTOM_STYLE_MATCHES : CUSTOM_STYLE_MATCHES.slice(0, 3);
  const visibleFilters = showAllFilters ? CUSTOM_IMAGE_FILTERS : CUSTOM_IMAGE_FILTERS.slice(0, 6);

  return (
    <div className="flex flex-col h-full w-full min-w-0">
      {/* Header */}
      <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-[#EAE4D8] dark:border-slate-700">
        <div className="flex items-center gap-2 min-w-0">
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
            {lang === 'bn' ? 'ছবি এডিট (Edit image)' : 'Edit image'}
          </h3>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {hasAnyImageEdits(element) && (
            <button
              type="button"
              onClick={onRevertToOriginal}
              className="px-2 py-1 rounded-lg text-[10.5px] font-bold text-[#D97706] hover:bg-[#FFF4E0] dark:hover:bg-amber-950/40 flex items-center gap-1 cursor-pointer"
              title={lang === 'bn' ? 'মূল ছবিতে ফিরে যান' : 'Revert to original'}
            >
              <RotateCcw className="w-3 h-3" />
              <span>{lang === 'bn' ? 'রিসেট' : 'Original'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setSubView(null)}
            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
            aria-label="Close Edit image"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {isProcessing && (
        <div className="mb-3 px-3 py-2 rounded-xl bg-[#FFF4E0] dark:bg-amber-950/40 border border-[#F3D79B] dark:border-amber-800 flex items-center gap-2 text-xs font-bold text-[#B45309] dark:text-amber-200">
          <Loader2 className="w-4 h-4 animate-spin shrink-0 text-[#E58D00]" />
          <span className="truncate">{processingLabel || (lang === 'bn' ? 'প্রসেস হচ্ছে...' : 'Processing...')}</span>
        </div>
      )}

      <div className="flex-1 overflow-y-auto space-y-4 pr-0.5 pb-4">
        {/* Select Target */}
        {targetBar}

        {/* Tools (Screenshot 2: Adjust, Magic Layers, Magic Edit, Upscale, BG Remover, Magic Eraser, BG Generator, Auto Enhance) */}
        <div>
          <div className="text-xs font-extrabold text-slate-800 dark:text-slate-100 mb-2.5">
            {lang === 'bn' ? 'টুলস (Tools)' : 'Tools'}
          </div>
          <div className="grid grid-cols-4 gap-x-2 gap-y-3">
            {/* Adjust */}
            <button
              type="button"
              onClick={() => setSubView('adjust')}
              className="flex flex-col items-center gap-1.5 group cursor-pointer"
            >
              <div className="w-12 h-12 rounded-full bg-white dark:bg-slate-800 border border-[#EAE4D8] dark:border-slate-700 group-hover:border-[#E58D00] flex items-center justify-center text-slate-800 dark:text-slate-100 shadow-xs transition">
                <SlidersHorizontal className="w-5 h-5" />
              </div>
              <span className="text-[10.5px] font-bold text-slate-700 dark:text-slate-200 leading-tight text-center">
                {lang === 'bn' ? 'অ্যাডজাস্ট' : 'Adjust'}
              </span>
            </button>

            {/* Magic Layers */}
            <button
              type="button"
              disabled={isProcessing}
              onClick={onRunMagicLayers}
              className="flex flex-col items-center gap-1.5 group cursor-pointer disabled:opacity-50"
            >
              <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[#1E293B] to-[#0F172A] border border-slate-700 group-hover:border-[#E58D00] flex items-center justify-center text-[#F59E0B] shadow-xs transition">
                <Layers className="w-5 h-5" />
              </div>
              <span className="text-[10.5px] font-bold text-slate-700 dark:text-slate-200 leading-tight text-center">
                {lang === 'bn' ? 'ম্যাজিক লেয়ার' : 'Magic Layers'}
              </span>
            </button>

            {/* Magic Edit */}
            <button
              type="button"
              onClick={() => setSubView('magic-edit')}
              className="flex flex-col items-center gap-1.5 group cursor-pointer"
            >
              <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[#FFF4E0] to-[#FDE68A] border border-[#F3D79B] group-hover:border-[#E58D00] flex items-center justify-center text-[#B45309] shadow-xs transition">
                <Wand2 className="w-5 h-5" />
              </div>
              <span className="text-[10.5px] font-bold text-slate-700 dark:text-slate-200 leading-tight text-center">
                {lang === 'bn' ? 'ম্যাজিক এডিট' : 'Magic Edit'}
              </span>
            </button>

            {/* Upscale (HD) */}
            <button
              type="button"
              disabled={isProcessing}
              onClick={onRunUpscale}
              className="flex flex-col items-center gap-1.5 group cursor-pointer disabled:opacity-50 relative"
            >
              <span className="absolute -top-1 right-0.5 px-1.5 py-0.2 rounded-full bg-[#111827] text-[#FDE047] text-[8.5px] font-extrabold z-10 shadow-2xs">
                HD
              </span>
              <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[#F59E0B] to-[#D97706] group-hover:scale-105 flex items-center justify-center text-white shadow-xs transition">
                <ArrowUpCircle className="w-5 h-5" />
              </div>
              <span className="text-[10.5px] font-bold text-slate-700 dark:text-slate-200 leading-tight text-center">
                {lang === 'bn' ? 'আপস্কেল' : 'Upscale'}
              </span>
            </button>

            {/* BG Remover */}
            <button
              type="button"
              disabled={isProcessing}
              onClick={onRunBgRemover}
              className="flex flex-col items-center gap-1.5 group cursor-pointer disabled:opacity-50"
            >
              <div
                className="w-12 h-12 rounded-full border border-[#EAE4D8] dark:border-slate-700 group-hover:border-[#E58D00] flex items-center justify-center shadow-xs transition"
                style={{
                  backgroundImage:
                    'linear-gradient(45deg, #e2e8f0 25%, transparent 25%), linear-gradient(-45deg, #e2e8f0 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #e2e8f0 75%), linear-gradient(-45deg, transparent 75%, #e2e8f0 75%)',
                  backgroundSize: '10px 10px',
                  backgroundPosition: '0 0, 0 5px, 5px -5px, -5px 0',
                }}
              >
                <span className="w-7 h-7 rounded-full bg-[#E58D00] text-white flex items-center justify-center shadow">
                  <Scissors className="w-3.5 h-3.5" />
                </span>
              </div>
              <span className="text-[10.5px] font-bold text-slate-700 dark:text-slate-200 leading-tight text-center">
                {lang === 'bn' ? 'বিজি রিমুভ' : 'BG Remover'}
              </span>
            </button>

            {/* Magic Eraser */}
            <button
              type="button"
              disabled={isProcessing}
              onClick={onOpenMagicEraser}
              className="flex flex-col items-center gap-1.5 group cursor-pointer disabled:opacity-50"
            >
              <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[#FAF7F2] to-[#E6DFD3] dark:from-slate-800 dark:to-slate-900 border border-[#D6CFC2] dark:border-slate-700 group-hover:border-[#E58D00] flex items-center justify-center text-[#111827] dark:text-amber-300 shadow-xs transition">
                <Eraser className="w-5 h-5" />
              </div>
              <span className="text-[10.5px] font-bold text-slate-700 dark:text-slate-200 leading-tight text-center">
                {lang === 'bn' ? 'ম্যাজিক ইরেজার' : 'Magic Eraser'}
              </span>
            </button>

            {/* BG Generator */}
            <button
              type="button"
              onClick={() => setSubView('bg-generator')}
              className="flex flex-col items-center gap-1.5 group cursor-pointer"
            >
              <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[#D97706] to-[#78350F] group-hover:scale-105 flex items-center justify-center text-[#FEF3C7] shadow-xs transition">
                <ImageIcon className="w-5 h-5" />
              </div>
              <span className="text-[10.5px] font-bold text-slate-700 dark:text-slate-200 leading-tight text-center">
                {lang === 'bn' ? 'বিজি জেনারেটর' : 'BG Generator'}
              </span>
            </button>

            {/* Auto Enhance */}
            <button
              type="button"
              disabled={isProcessing}
              onClick={onAutoAdjust}
              className="flex flex-col items-center gap-1.5 group cursor-pointer disabled:opacity-50"
            >
              <div className="w-12 h-12 rounded-full bg-[#111827] group-hover:border-[#E58D00] border border-slate-700 flex items-center justify-center text-[#FDE047] shadow-xs transition">
                <Paintbrush className="w-5 h-5" />
              </div>
              <span className="text-[10.5px] font-bold text-slate-700 dark:text-slate-200 leading-tight text-center">
                {lang === 'bn' ? 'অটো এনহ্যান্স' : 'Auto Polish'}
              </span>
            </button>
          </div>
        </div>

        {/* Style Match */}
        <div className="pt-2 border-t border-[#EAE4D8] dark:border-slate-800">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
              {lang === 'bn' ? 'স্টাইল ম্যাচ (Style Match)' : 'Style Match'}
            </span>
            <button
              type="button"
              onClick={() => setShowAllStyles((v) => !v)}
              className="text-[11px] font-bold text-[#D97706] hover:underline cursor-pointer"
            >
              {showAllStyles
                ? lang === 'bn'
                  ? 'কম দেখুন'
                  : 'Show less'
                : lang === 'bn'
                ? 'সব দেখুন'
                : 'See all'}
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {visibleStyles.map((st) => {
              const active = currentStyle === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onUpdateStyleMatch(st.id)}
                  className="flex flex-col items-center gap-1 cursor-pointer group"
                >
                  <div
                    className={`w-full aspect-square rounded-xl overflow-hidden border-2 transition ${
                      active
                        ? 'border-[#E58D00] ring-2 ring-[#E58D00]/25'
                        : 'border-[#EAE4D8] dark:border-slate-700 group-hover:border-[#E58D00]/60'
                    }`}
                  >
                    {basePreviewSrc && (
                      <img
                        src={basePreviewSrc}
                        alt=""
                        style={{ filter: st.previewCss }}
                        className="w-full h-full object-cover"
                      />
                    )}
                  </div>
                  <span
                    className={`text-[10.5px] font-bold truncate max-w-full ${
                      active ? 'text-[#D97706]' : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {lang === 'bn' ? st.labelBn : st.labelEn}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Filters */}
        <div className="pt-2 border-t border-[#EAE4D8] dark:border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
              {lang === 'bn' ? 'ফিল্টার (Filters)' : 'Filters'}
            </span>
            <button
              type="button"
              onClick={() => setShowAllFilters((v) => !v)}
              className="text-[11px] font-bold text-[#D97706] hover:underline cursor-pointer"
            >
              {showAllFilters
                ? lang === 'bn'
                  ? 'কম দেখুন'
                  : 'Show less'
                : lang === 'bn'
                ? `সব দেখুন (${CUSTOM_IMAGE_FILTERS.length})`
                : `See all (${CUSTOM_IMAGE_FILTERS.length})`}
            </button>
          </div>

          {currentFilter !== 'none' && (
            <div className="p-2.5 rounded-xl bg-[#FAF7F2] dark:bg-slate-900 border border-[#EAE4D8] dark:border-slate-700">
              <AdjustSliderRow
                label={lang === 'bn' ? 'ফিল্টার মাত্রা (Intensity)' : 'Filter intensity'}
                value={currentFilterInt}
                min={0}
                max={100}
                onChange={(v) => onUpdateFilter(currentFilter, v)}
              />
            </div>
          )}

          <div className="grid grid-cols-3 gap-2">
            {visibleFilters.map((flt) => {
              const active = currentFilter === flt.id;
              return (
                <button
                  key={flt.id}
                  type="button"
                  onClick={() => onUpdateFilter(flt.id, currentFilterInt)}
                  className="flex flex-col items-center gap-1 cursor-pointer group"
                >
                  <div
                    className={`w-full aspect-square rounded-xl overflow-hidden border-2 transition ${
                      active
                        ? 'border-[#E58D00] ring-2 ring-[#E58D00]/25'
                        : 'border-[#EAE4D8] dark:border-slate-700 group-hover:border-[#E58D00]/60'
                    }`}
                  >
                    {basePreviewSrc && (
                      <img
                        src={basePreviewSrc}
                        alt=""
                        style={{ filter: flt.previewCss }}
                        className="w-full h-full object-cover"
                      />
                    )}
                  </div>
                  <span
                    className={`text-[10.5px] font-bold truncate max-w-full ${
                      active ? 'text-[#D97706]' : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {lang === 'bn' ? flt.labelBn : flt.labelEn}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
