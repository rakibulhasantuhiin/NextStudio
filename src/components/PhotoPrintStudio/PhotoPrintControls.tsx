import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  ClipboardPaste,
  Copy,
  FileDown,
  Image as ImageIcon,
  ImageDown,
  Loader2,
  Maximize2,
  Printer,
  RotateCw,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  ColorProfile,
  CuttingGuideStyle,
  PaperDimensions,
  PaperOrientation,
  PaperSizeType,
  PhotoPrintSettings,
  PhotoPrintSizeId,
  PrintQuality,
} from '../../types';
import {
  PHOTO_PRINT_PRESETS,
  calculatePhotoPrintGrid,
} from '../../utils/photoPrintLayout';
import {
  InspectorHeader,
  InspectorSection,
  InspectorTabs,
  PaperOutputSection,
} from '../ui/InspectorPrimitives';
import { ClayIcon } from '../ui/ClayIcons';

interface Props {
  lang: 'bn' | 'en';
  settings: PhotoPrintSettings;
  setSettings: React.Dispatch<React.SetStateAction<PhotoPrintSettings>>;
  paper: PaperDimensions;
  paperSize: PaperSizeType;
  setPaperSize: (size: PaperSizeType) => void;
  customPaperWidth: number;
  setCustomPaperWidth: (w: number) => void;
  customPaperHeight: number;
  setCustomPaperHeight: (h: number) => void;
  orientation: PaperOrientation;
  setOrientation: (o: PaperOrientation) => void;
  cuttingGuide: CuttingGuideStyle;
  setCuttingGuide: (g: CuttingGuideStyle) => void;
  colorProfile: ColorProfile;
  setColorProfile: (p: ColorProfile) => void;
  dpi: PrintQuality;
  setDpi: (d: PrintQuality) => void;
  onUploadBatch: (files: FileList | File[]) => void;
  onUploadSlot: (slotIndex: number) => void;
  onRotateSlot: (slotIndex: number) => void;
  onToggleSlotFit: (slotIndex: number) => void;
  onClearSlot: (slotIndex: number) => void;
  onFillAllWithFirst: () => void;
  onClearAllSlots: () => void;
  onPrint: () => void;
  onDownloadPdf: () => void;
  onDownloadImage: (format: 'png' | 'jpeg') => void;
  isExporting?: boolean;
  onUniversalCopy?: (src: string, fileName?: string) => void | Promise<void>;
  onUniversalPaste?: () => void | Promise<void>;
  hasCopiedImage?: boolean;
}

type PhotoPrintTab = 'photos' | 'paper';

export const PhotoPrintControls: React.FC<Props> = ({
  lang,
  settings,
  setSettings,
  paper,
  paperSize,
  setPaperSize,
  customPaperWidth,
  setCustomPaperWidth,
  customPaperHeight,
  setCustomPaperHeight,
  orientation,
  setOrientation,
  cuttingGuide,
  setCuttingGuide,
  colorProfile,
  setColorProfile,
  dpi,
  setDpi,
  onUploadBatch,
  onUploadSlot,
  onRotateSlot,
  onToggleSlotFit,
  onClearSlot,
  onFillAllWithFirst,
  onClearAllSlots,
  onPrint,
  onDownloadPdf,
  onDownloadImage,
  isExporting = false,
  onUniversalCopy,
  onUniversalPaste,
  hasCopiedImage = false,
}) => {
  const [activeTab, setActiveTab] = useState<PhotoPrintTab>('photos');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const grid = useMemo(
    () =>
      calculatePhotoPrintGrid({
        paper,
        orientation,
        sizeId: settings.sizeId,
        customWidthMm: settings.customWidthMm,
        customHeightMm: settings.customHeightMm,
        marginMm: settings.marginMm,
        gapMm: settings.gapMm,
        autoRotateToFit: settings.autoRotateToFit,
      }),
    [
      paper,
      orientation,
      settings.sizeId,
      settings.customWidthMm,
      settings.customHeightMm,
      settings.marginMm,
      settings.gapMm,
      settings.autoRotateToFit,
    ]
  );

  const filledCount = grid.slots.filter((_, i) => Boolean(settings.slots[i])).length;
  const anyFilled = settings.slots.some(Boolean);
  const presetList = Object.values(PHOTO_PRINT_PRESETS);

  const handleSelectSize = (sizeId: PhotoPrintSizeId) => {
    setSettings((prev) => ({ ...prev, sizeId, slotPositions: {} }));
    if (sizeId === 'a3-full' && paperSize !== 'a3') {
      setPaperSize('a3');
    } else if (
      (sizeId === '4up-a4' || sizeId === 'a4-full') &&
      (paperSize === '2r' || paperSize === '3r' || paperSize === '4r' || paperSize === 'a6')
    ) {
      setPaperSize('a4');
    }
  };

  const handleSelectPaperSheet = (nextPaper: PaperSizeType) => {
    setPaperSize(nextPaper);
    setSettings((prev) => ({ ...prev, slotPositions: {} }));
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onUploadBatch(e.dataTransfer.files);
    }
  };

  return (
    <div className="space-y-4">
      <InspectorHeader
        title={lang === 'bn' ? 'ছবি প্রিন্ট স্টুডিও' : 'Photo Print Studio'}
        description={
          lang === 'bn'
            ? 'সাইজ বেছে নিন, ছবি আপলোড করুন এবং সরাসরি প্রিন্ট বা ডাউনলোড করুন।'
            : 'Choose a photo size, upload into slots, and print or download.'
        }
        meta={`${filledCount}/${grid.totalSlots} · ${dpi} DPI`}
      />

      <InspectorTabs<PhotoPrintTab>
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          {
            id: 'photos',
            label: lang === 'bn' ? 'ছবি ও সাইজ' : 'Photo & Size',
            icon: <ClayIcon name="image" className="w-4 h-4" />,
          },
          {
            id: 'paper',
            label: lang === 'bn' ? 'পেপার ও প্রিন্ট' : 'Paper & Print',
            icon: <ClayIcon name="tab-paper" className="w-4 h-4" />,
          },
        ]}
      />

      {activeTab === 'photos' && (
        <div className="space-y-4">
          {/* 1. Direct Multi-Upload & Slot Fill Controls */}
          <InspectorSection
            first
            title={lang === 'bn' ? '১. ছবি আপলোড করুন' : '1. Upload Photos'}
            meta={
              lang === 'bn'
                ? `${grid.totalSlots}টি ঘর রেডি`
                : `${grid.totalSlots} slots ready`
            }
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  onUploadBatch(e.target.files);
                }
                e.target.value = '';
              }}
              className="hidden"
            />

            <div
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleDrop}
              className="rounded-xl border-2 border-dashed border-blue-400/70 dark:border-blue-500/50 bg-blue-50/45 dark:bg-blue-950/20 hover:bg-blue-50/80 dark:hover:bg-blue-950/35 p-3.5 text-center cursor-pointer transition space-y-1.5"
            >
              <ClayIcon name="upload" className="w-6 h-6 mx-auto" />
              <p className="text-xs font-bold text-slate-900 dark:text-white">
                {lang === 'bn'
                  ? 'ছবি বেছে নিন (১টি বা একসাথে ৪টি+)'
                  : 'Choose Photo(s) — Single or Multiple'}
              </p>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                {lang === 'bn'
                  ? 'আপলোড করলেই প্রিভিউয়ে চলে যাবে — চাইলে ডান পাশের যেকোনো ঘরেও ক্লিক করে দিতে পারবেন।'
                  : 'Uploads straight to preview — or click any slot on the sheet.'}
              </p>
            </div>

            {/* Single-photo Fill Behavior Switch */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl glass-track">
              <button
                type="button"
                onClick={() => setSettings((prev) => ({ ...prev, fillMode: 'individual' }))}
                className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  settings.fillMode === 'individual'
                    ? 'glass-btn-primary text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {lang === 'bn' ? 'প্রতি ঘরে আলাদা ছবি' : 'Separate Per Slot'}
              </button>
              <button
                type="button"
                onClick={() => setSettings((prev) => ({ ...prev, fillMode: 'repeat-all' }))}
                className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  settings.fillMode === 'repeat-all'
                    ? 'glass-btn-primary text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {lang === 'bn' ? '১ ছবিতে সব ঘর' : '1 Photo Fills All'}
              </button>
            </div>

            {(onUniversalPaste || (onUniversalCopy && anyFilled)) && (
              <div className="flex items-center gap-1.5">
                {onUniversalPaste && (
                  <button
                    type="button"
                    onClick={() => void onUniversalPaste()}
                    className={`flex-1 py-1.5 px-2.5 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                      hasCopiedImage
                        ? 'border-blue-400 bg-blue-50 hover:bg-blue-100 text-[#B45309] dark:border-blue-600 dark:bg-blue-950/40 dark:text-blue-300'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/60 hover:border-blue-500 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <ClayIcon name="paste" className="w-4 h-4 shrink-0" />
                    <span>
                      {lang === 'bn'
                        ? hasCopiedImage
                          ? 'কপি করা ছবি পেস্ট করুন'
                          : 'ছবি পেস্ট (Ctrl+V)'
                        : hasCopiedImage
                        ? 'Paste Copied Photo'
                        : 'Paste (Ctrl+V)'}
                    </span>
                  </button>
                )}
                {onUniversalCopy && anyFilled && (
                  <button
                    type="button"
                    onClick={() => {
                      const first = settings.slots.find(Boolean);
                      if (first?.imageSrc) {
                        void onUniversalCopy(first.imageSrc, first.name || 'photo-print.png');
                      }
                    }}
                    className="py-1.5 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-blue-500 text-[11px] font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer shrink-0"
                    title={lang === 'bn' ? 'প্রথম ছবিটি কপি করুন' : 'Copy First Photo'}
                  >
                    <ClayIcon name="copy" className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'কপি' : 'Copy'}</span>
                  </button>
                )}
              </div>
            )}

            {anyFilled && (
              <div className="flex items-center gap-1.5 flex-wrap">
                {grid.totalSlots > 1 && (
                  <button
                    type="button"
                    onClick={onFillAllWithFirst}
                    className="flex-1 py-1.5 px-2.5 rounded-lg glass-tile text-[11px] font-semibold text-blue-700 dark:text-blue-300 flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <ClayIcon name="copy" className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {lang === 'bn' ? `সব ${grid.totalSlots} ঘরে কপি` : `Fill All ${grid.totalSlots}`}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClearAllSlots}
                  className="py-1.5 px-2.5 rounded-lg glass-tile text-[11px] font-semibold text-rose-600 dark:text-rose-400 flex items-center justify-center gap-1 cursor-pointer"
                >
                  <ClayIcon name="trash" className="w-3.5 h-3.5 shrink-0" />
                  <span>{lang === 'bn' ? 'সব মুছুন' : 'Clear'}</span>
                </button>
              </div>
            )}

            {/* Quick Slot Thumbnails Strip */}
            <div className="grid grid-cols-4 gap-1.5">
              {grid.slots.slice(0, 12).map((rect, idx) => {
                const slot = settings.slots[idx];
                return (
                  <div
                    key={rect.index}
                    className="relative rounded-lg border border-slate-200/80 dark:border-white/15 bg-white/75 dark:bg-slate-900/70 overflow-hidden aspect-[3/4] flex flex-col items-center justify-center group"
                  >
                    {slot ? (
                      <>
                        <img
                          src={slot.imageSrc}
                          alt={slot.name}
                          onClick={() => onUploadSlot(idx)}
                          className="w-full h-full object-cover cursor-pointer"
                          style={{ transform: `rotate(${slot.rotation}deg)` }}
                        />
                        <span className="absolute top-0.5 left-0.5 px-1 rounded bg-slate-900/75 text-white text-[9px] font-mono tabular-nums">
                          #{idx + 1}
                        </span>
                        <div className="absolute inset-x-0 bottom-0 bg-slate-950/75 flex items-center justify-around py-0.5 opacity-0 group-hover:opacity-100 transition">
                          <button
                            type="button"
                            onClick={() => onRotateSlot(idx)}
                            className="p-0.5 text-white hover:text-blue-300 cursor-pointer"
                            title={lang === 'bn' ? 'ঘোরান' : 'Rotate'}
                          >
                            <RotateCw className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleSlotFit(idx)}
                            className="p-0.5 text-white hover:text-emerald-300 cursor-pointer"
                            title={lang === 'bn' ? 'ফিট মোড' : 'Fit Mode'}
                          >
                            <Maximize2 className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onClearSlot(idx)}
                            className="p-0.5 text-white hover:text-rose-400 cursor-pointer"
                            title={lang === 'bn' ? 'বাদ দিন' : 'Remove'}
                          >
                            <ClayIcon name="trash" className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onUploadSlot(idx)}
                        className="w-full h-full flex flex-col items-center justify-center gap-0.5 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50/40 dark:hover:bg-blue-950/30 transition cursor-pointer"
                      >
                        <ClayIcon name="image" className="w-4 h-4" />
                        <span className="text-[10px] font-mono font-bold tabular-nums">
                          #{idx + 1}
                        </span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </InspectorSection>

          {/* 2. All Photo Sizes + Sheet Capacity */}
          <InspectorSection
            title={lang === 'bn' ? '২. ছবির সাইজ ও পেপার' : '2. Photo Size & Sheet'}
            meta={`${grid.slotWidthMm}×${grid.slotHeightMm} mm`}
          >
            {/* Complete Paper Sheet Sizes (Lab Photo Sheets + Office Sheets + Custom) */}
            <div className="space-y-1.5">
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    { id: 'a4', label: 'A4', sub: '210×297' },
                    { id: '4r', label: '4R', sub: '102×152' },
                    { id: '3r', label: '3R', sub: '89×127' },
                    { id: '5r', label: '5R', sub: '127×178' },
                    { id: '6r', label: '6R', sub: '152×203' },
                    { id: '8r', label: '8R', sub: '203×254' },
                    { id: '10r', label: '10R', sub: '203×305' },
                    { id: '2r', label: '2R', sub: '64×89' },
                    { id: 'a3', label: 'A3', sub: '297×420' },
                    { id: 'a5', label: 'A5', sub: '148×210' },
                    { id: 'a6', label: 'A6', sub: '105×148' },
                    { id: 'b5', label: 'B5', sub: '176×250' },
                    { id: 'letter', label: 'Letter', sub: '216×279' },
                    { id: 'legal', label: 'Legal', sub: '216×356' },
                    { id: 'custom', label: lang === 'bn' ? 'কাস্টম' : 'Custom', sub: 'mm' },
                  ] as { id: PaperSizeType; label: string; sub: string }[]
                ).map((pOpt) => {
                  const active = paperSize === pOpt.id;
                  return (
                    <button
                      key={pOpt.id}
                      type="button"
                      onClick={() => handleSelectPaperSheet(pOpt.id)}
                      className={`py-1.5 px-1 rounded-lg text-center transition cursor-pointer ${
                        active
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xs'
                          : 'glass-tile text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <span className="text-[11px] font-bold block leading-tight">{pOpt.label}</span>
                      <span
                        className={`text-[9px] font-mono tabular-nums block mt-0.5 ${
                          active
                            ? 'text-slate-300 dark:text-slate-600'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {pOpt.sub}
                      </span>
                    </button>
                  );
                })}
              </div>

              {paperSize === 'custom' && (
                <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl glass-track">
                  <div>
                    <label className="text-[10px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                      {lang === 'bn' ? 'শিট প্রস্থ (মিমি)' : 'Sheet W (mm)'}
                    </label>
                    <input
                      type="number"
                      min="30"
                      max="1000"
                      value={customPaperWidth}
                      onChange={(e) => {
                        setCustomPaperWidth(Math.max(30, Number(e.target.value) || 210));
                        setSettings((prev) => ({ ...prev, slotPositions: {} }));
                      }}
                      className="w-full px-2 py-1 rounded-lg glass-input text-xs font-mono font-semibold tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                      {lang === 'bn' ? 'শিট উচ্চতা (মিমি)' : 'Sheet H (mm)'}
                    </label>
                    <input
                      type="number"
                      min="30"
                      max="1000"
                      value={customPaperHeight}
                      onChange={(e) => {
                        setCustomPaperHeight(Math.max(30, Number(e.target.value) || 297));
                        setSettings((prev) => ({ ...prev, slotPositions: {} }));
                      }}
                      className="w-full px-2 py-1 rounded-lg glass-input text-xs font-mono font-semibold tabular-nums"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Complete Studio Photo Size Grid */}
            <div className="grid grid-cols-2 gap-1.5">
              {presetList.map((preset) => {
                const isSelected = settings.sizeId === preset.id;
                const previewFit = calculatePhotoPrintGrid({
                  paper,
                  orientation,
                  sizeId: preset.id,
                  customWidthMm: settings.customWidthMm,
                  customHeightMm: settings.customHeightMm,
                  marginMm: settings.marginMm,
                  gapMm: settings.gapMm,
                  autoRotateToFit: settings.autoRotateToFit,
                });

                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectSize(preset.id)}
                    className={`p-2 rounded-xl text-left transition cursor-pointer ${
                      isSelected
                        ? 'glass-btn-primary text-white'
                        : 'glass-tile text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-bold text-[11px] leading-tight truncate">
                        {lang === 'bn' ? preset.shortLabelBn : preset.shortLabelEn}
                      </span>
                      {isSelected && <Check className="w-3 h-3 shrink-0" />}
                    </div>
                    <div
                      className={`text-[10px] font-mono mt-0.5 tabular-nums flex items-center justify-between gap-1 ${
                        isSelected ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <span>
                        {preset.id === 'custom'
                          ? `${settings.customWidthMm}×${settings.customHeightMm}`
                          : `${preset.widthMm}×${preset.heightMm}`}
                      </span>
                      <span className="font-semibold">
                        {lang === 'bn'
                          ? `${previewFit.totalSlots}টি`
                          : `${previewFit.totalSlots}/pg`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {settings.sizeId === 'custom' && (
              <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl glass-track">
                <div>
                  <label className="text-[10px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                    {lang === 'bn' ? 'প্রস্থ (মিমি)' : 'Width (mm)'}
                  </label>
                  <input
                    type="number"
                    min="15"
                    max="400"
                    value={settings.customWidthMm}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        customWidthMm: Math.max(15, Math.min(400, Number(e.target.value) || 100)),
                      }))
                    }
                    className="w-full px-2 py-1 rounded-lg glass-input text-xs font-mono font-semibold tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                    {lang === 'bn' ? 'উচ্চতা (মিমি)' : 'Height (mm)'}
                  </label>
                  <input
                    type="number"
                    min="15"
                    max="400"
                    value={settings.customHeightMm}
                    onChange={(e) =>
                      setSettings((prev) => ({
                        ...prev,
                        customHeightMm: Math.max(15, Math.min(400, Number(e.target.value) || 140)),
                      }))
                    }
                    className="w-full px-2 py-1 rounded-lg glass-input text-xs font-mono font-semibold tabular-nums"
                  />
                </div>
              </div>
            )}

            {/* Fit Mode & Auto-Rotate */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl glass-track">
              <button
                type="button"
                onClick={() => setSettings((prev) => ({ ...prev, fitMode: 'cover' }))}
                className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  settings.fitMode === 'cover'
                    ? 'glass-tab-active text-blue-600 dark:text-blue-400'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {lang === 'bn' ? 'ফুল বর্ডার ফিট' : 'Crop to Fill'}
              </button>
              <button
                type="button"
                onClick={() => setSettings((prev) => ({ ...prev, fitMode: 'contain' }))}
                className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                  settings.fitMode === 'contain'
                    ? 'glass-tab-active text-blue-600 dark:text-blue-400'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {lang === 'bn' ? 'পুরো ছবি (না কেটে)' : 'Full Photo'}
              </button>
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.autoRotateToFit}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    autoRotateToFit: e.target.checked,
                    slotPositions: {},
                  }))
                }
                className="rounded accent-blue-600 w-3.5 h-3.5 cursor-pointer"
              />
              <span>
                {lang === 'bn'
                  ? 'বেশি ছবি ধরতে অটো ঘুরিয়ে সাজান'
                  : 'Auto-rotate slots to fit max per sheet'}
              </span>
            </label>

            {/* Compact Margin & Gap */}
            <div className="grid grid-cols-2 gap-2.5 text-[11px]">
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-slate-600 dark:text-slate-400">
                    {lang === 'bn' ? 'মার্জিন' : 'Margin'}
                  </span>
                  <span className="font-mono font-semibold tabular-nums">{settings.marginMm} mm</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="20"
                  step="1"
                  value={settings.marginMm}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      marginMm: Number(e.target.value),
                      slotPositions: {},
                    }))
                  }
                  className="w-full accent-blue-600 cursor-pointer"
                />
              </div>
              <div>
                <div className="flex justify-between mb-1">
                  <span className="text-slate-600 dark:text-slate-400">
                    {lang === 'bn' ? 'গ্যাপ' : 'Gap'}
                  </span>
                  <span className="font-mono font-semibold tabular-nums">{settings.gapMm} mm</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="15"
                  step="1"
                  value={settings.gapMm}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      gapMm: Number(e.target.value),
                      slotPositions: {},
                    }))
                  }
                  className="w-full accent-blue-600 cursor-pointer"
                />
              </div>
            </div>
          </InspectorSection>

          {/* 3. Direct DPI Quality & Quick Print / Download */}
          <InspectorSection
            title={lang === 'bn' ? '৩. প্রিন্ট কোয়ালিটি (DPI) ও ডাউনলোড' : '3. DPI Quality & Export'}
          >
            <div className="grid grid-cols-3 gap-1.5">
              {([150, 300, 600] as PrintQuality[]).map((q) => {
                const active = dpi === q;
                return (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setDpi(q)}
                    className={`py-2 px-1.5 rounded-xl text-center transition cursor-pointer ${
                      active
                        ? 'glass-btn-primary text-white'
                        : 'glass-tile text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    <span className="text-xs font-mono font-bold block tabular-nums">{q} DPI</span>
                    <span
                      className={`text-[10px] block ${
                        active ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {q === 150
                        ? lang === 'bn'
                          ? 'দ্রুত'
                          : 'Fast'
                        : q === 300
                        ? lang === 'bn'
                          ? 'স্টুডিও HD'
                          : 'Studio HD'
                        : lang === 'bn'
                        ? 'আল্ট্রা 4K'
                        : 'Ultra 4K'}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onPrint}
                className="py-2.5 px-3 rounded-xl glass-btn-primary text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ClayIcon name="print" className="w-4 h-4 shrink-0" />
                <span>{lang === 'bn' ? 'প্রিন্ট করুন' : 'Print Now'}</span>
              </button>
              <button
                type="button"
                disabled={isExporting}
                onClick={onDownloadPdf}
                className="py-2.5 px-3 rounded-xl glass-tile text-slate-900 dark:text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isExporting ? (
                  <Loader2 className="w-4 h-4 animate-spin text-blue-600 shrink-0" />
                ) : (
                  <FileDown className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                )}
                <span>{lang === 'bn' ? 'PDF ডাউনলোড' : 'Download PDF'}</span>
              </button>
              <button
                type="button"
                disabled={isExporting}
                onClick={() => onDownloadImage('jpeg')}
                className="py-2 px-3 rounded-xl glass-tile text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <ImageDown className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>{lang === 'bn' ? 'JPG ডাউনলোড' : 'Download JPG'}</span>
              </button>
              <button
                type="button"
                disabled={isExporting}
                onClick={() => onDownloadImage('png')}
                className="py-2 px-3 rounded-xl glass-tile text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <ImageDown className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span>{lang === 'bn' ? 'PNG ডাউনলোড' : 'Download PNG'}</span>
              </button>
            </div>
          </InspectorSection>
        </div>
      )}

      {activeTab === 'paper' && (
        <PaperOutputSection
          lang={lang}
          paperSize={paperSize}
          setPaperSize={setPaperSize}
          customPaperWidth={customPaperWidth}
          setCustomPaperWidth={setCustomPaperWidth}
          customPaperHeight={customPaperHeight}
          setCustomPaperHeight={setCustomPaperHeight}
          orientation={orientation}
          setOrientation={setOrientation}
          colorProfile={colorProfile}
          setColorProfile={setColorProfile}
          dpi={dpi}
          setDpi={setDpi}
          cuttingGuide={cuttingGuide}
          setCuttingGuide={setCuttingGuide}
          cuttingGuideOptions={[
            { id: 'none', labelEn: 'None', labelBn: 'নেই' },
            { id: 'scissors', labelEn: 'Scissors', labelBn: 'কাঁচি' },
            { id: 'dashed', labelEn: 'Dashed', labelBn: 'ড্যাশ' },
            { id: 'solid', labelEn: 'Border', labelBn: 'বর্ডার' },
          ]}
        />
      )}
    </div>
  );
};
