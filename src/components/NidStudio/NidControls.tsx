import React, { useRef, useState } from 'react';
import {
  AlignCenter,
  ClipboardPaste,
  Copy,
  Edit3,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  CuttingGuideStyle,
  MarginSettings,
  NIDCardSettings,
  PaperOrientation,
  PaperSizeType,
} from '../../types';
import { NID_STANDARD_HEIGHT, NID_STANDARD_WIDTH } from '../../utils/constants';
import { processNIDImage } from '../../utils/imageProcessing';
import {
  InspectorHeader,
  InspectorSection,
  InspectorTabs,
  PaperOutputSection,
} from '../ui/InspectorPrimitives';
import { NidEditorModal } from './NidEditorModal';
import { ClayIcon } from '../ui/ClayIcons';

interface Props {
  lang: 'bn' | 'en';
  nid: NIDCardSettings;
  setNid: (updater: (prev: NIDCardSettings) => NIDCardSettings) => void;
  margins: MarginSettings;
  setMargins: (updater: (prev: MarginSettings) => MarginSettings) => void;
  paperSize: PaperSizeType;
  setPaperSize: (size: PaperSizeType) => void;
  customPaperWidth?: number;
  setCustomPaperWidth?: (w: number) => void;
  customPaperHeight?: number;
  setCustomPaperHeight?: (h: number) => void;
  orientation: PaperOrientation;
  setOrientation: (o: PaperOrientation) => void;
  cuttingGuide: CuttingGuideStyle;
  setCuttingGuide: (g: CuttingGuideStyle) => void;
  bleedArea: number;
  setBleedArea: (b: number) => void;
  colorProfile: 'srgb' | 'cmyk' | 'bw';
  setColorProfile: (p: 'srgb' | 'cmyk' | 'bw') => void;
  dpi: 150 | 300 | 600;
  setDpi: (dpi: 150 | 300 | 600) => void;
  onUniversalCopy?: (src: string, fileName?: string) => void | Promise<void>;
  onUniversalPasteToSide?: (side: 'front' | 'back') => void | Promise<void>;
  hasCopiedImage?: boolean;
}

type NidTab = 'upload' | 'size' | 'paper';

export const NidControls: React.FC<Props> = ({
  lang,
  nid,
  setNid,
  paperSize,
  setPaperSize,
  customPaperWidth = 210,
  setCustomPaperWidth,
  customPaperHeight = 297,
  setCustomPaperHeight,
  orientation,
  setOrientation,
  cuttingGuide,
  setCuttingGuide,
  colorProfile,
  setColorProfile,
  dpi,
  setDpi,
  onUniversalCopy,
  onUniversalPasteToSide,
  hasCopiedImage = false,
}) => {
  const [activeTab, setActiveTab] = useState<NidTab>('upload');
  const frontInputRef = useRef<HTMLInputElement>(null);
  const backInputRef = useRef<HTMLInputElement>(null);
  const [editorSide, setEditorSide] = useState<'front' | 'back' | null>(null);

  const handleUploadSide = (side: 'front' | 'back', e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const reader = new FileReader();
      reader.onload = async (ev) => {
        const src = ev.target?.result as string;
        const processed = nid.autoWhiteDocument
          ? await processNIDImage(src, {
              straightenAngle: 0,
              crop: null,
              autoWhiteDocument: true,
              docThreshold: nid.docThreshold,
              docContrast: nid.docContrast,
              brightness: 0,
            })
          : src;

        setNid((prev) =>
          side === 'front'
            ? {
                ...prev,
                frontImage: src,
                processedFrontImage: processed,
                frontStraighten: 0,
                frontCrop: null,
                frontBrightness: 0,
              }
            : {
                ...prev,
                backImage: src,
                processedBackImage: processed,
                backStraighten: 0,
                backCrop: null,
                backBrightness: 0,
              }
        );
      };
      reader.readAsDataURL(file);
      e.target.value = '';
    }
  };

  const handleToggleWhiteFilter = async (enabled: boolean) => {
    setNid((prev) => ({ ...prev, autoWhiteDocument: enabled }));
    const nextFront = nid.frontImage
      ? await processNIDImage(nid.frontImage, {
          straightenAngle: nid.frontStraighten,
          crop: nid.frontCrop,
          autoWhiteDocument: enabled,
          docThreshold: nid.docThreshold,
          docContrast: nid.docContrast,
          brightness: nid.frontBrightness,
        })
      : '';
    const nextBack = nid.backImage
      ? await processNIDImage(nid.backImage, {
          straightenAngle: nid.backStraighten,
          crop: nid.backCrop,
          autoWhiteDocument: enabled,
          docThreshold: nid.docThreshold,
          docContrast: nid.docContrast,
          brightness: nid.backBrightness,
        })
      : '';

    setNid((prev) => ({
      ...prev,
      autoWhiteDocument: enabled,
      processedFrontImage: prev.frontImage ? nextFront : '',
      processedBackImage: prev.backImage ? nextBack : '',
    }));
  };

  return (
    <div className="space-y-4 text-slate-800 dark:text-slate-100">
      <InspectorHeader
        title={lang === 'bn' ? 'স্মার্ট এনআইডি কার্ড প্রিন্ট' : 'Smart NID Card Studio'}
        description={
          lang === 'bn'
            ? 'উপর-নিচ ফরম্যাটে এনআইডি সামনের ও পেছনের অংশ আসল মাপে প্রিন্ট'
            : 'Print Front and Back sides stacked cleanly at official millimeter scale.'
        }
        meta={`${nid.cardWidth} × ${nid.cardHeight} mm`}
      />

      <InspectorTabs<NidTab>
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          {
            id: 'upload',
            label: lang === 'bn' ? 'কার্ড আপলোড' : 'Card Upload',
            icon: <ClayIcon name="id-card" className="w-4 h-4" />,
          },
          {
            id: 'size',
            label: lang === 'bn' ? 'সাইজ ও অবস্থান' : 'Size & Layout',
            icon: <ClayIcon name="tab-grid" className="w-4 h-4" />,
          },
          {
            id: 'paper',
            label: lang === 'bn' ? 'পেপার ও প্রিন্ট' : 'Paper & Print',
            icon: <ClayIcon name="tab-paper" className="w-4 h-4" />,
          },
        ]}
      />

      {activeTab === 'upload' && (
        <div className="space-y-4">
          <InspectorSection
            first
            title={lang === 'en' ? 'Front & Back Sides' : 'সামনের ও পেছনের অংশ'}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {/* Front */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {lang === 'en' ? 'Front Side' : 'সামনের অংশ'}
                  </span>
                  <div className="flex items-center gap-0.5">
                    {onUniversalPasteToSide && (
                      <button
                        type="button"
                        onClick={() => void onUniversalPasteToSide('front')}
                        className={`p-1 rounded cursor-pointer ${
                          hasCopiedImage
                            ? 'text-[#2563EB] dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40'
                            : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                        }`}
                        title={lang === 'en' ? 'Paste into Front' : 'সামনের অংশে পেস্ট'}
                      >
                        <ClayIcon name="paste" className="w-4 h-4" />
                      </button>
                    )}
                    {nid.frontImage && (
                      <>
                        {onUniversalCopy && (
                          <button
                            type="button"
                            onClick={() =>
                              void onUniversalCopy(
                                nid.processedFrontImage || nid.frontImage || '',
                                'nid-front.png'
                              )
                            }
                            className="p-1 text-slate-500 hover:text-blue-600 rounded cursor-pointer"
                            title={lang === 'en' ? 'Copy Front' : 'কপি'}
                          >
                            <ClayIcon name="copy" className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setEditorSide('front')}
                          className="p-1 text-blue-600 dark:text-blue-400 hover:bg-white/60 dark:hover:bg-white/10 rounded cursor-pointer"
                          title={lang === 'en' ? 'Edit Front' : 'এডিট'}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setNid((prev) => ({
                              ...prev,
                              frontImage: '',
                              processedFrontImage: '',
                            }))
                          }
                          className="p-1 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                          title={lang === 'en' ? 'Delete' : 'মুছুন'}
                        >
                          <ClayIcon name="trash" className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
                <div
                  onClick={() => frontInputRef.current?.click()}
                  className="relative aspect-[85.6/54] rounded-2xl glass-dropzone overflow-hidden flex items-center justify-center cursor-pointer group"
                >
                  <input
                    ref={frontInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleUploadSide('front', e)}
                    className="hidden"
                  />
                  {nid.processedFrontImage || nid.frontImage ? (
                    <img
                      src={(nid.processedFrontImage || nid.frontImage) || undefined}
                      alt="Front Side"
                      className="w-full h-full object-fill"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-1 text-slate-500 dark:text-slate-400 group-hover:text-blue-600 p-2 text-center">
                      <ClayIcon name="upload" className="w-4 h-4" />
                      <span className="text-xs font-semibold">
                        {lang === 'en' ? 'Upload Front' : 'সামনের ছবি'}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Back */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {lang === 'en' ? 'Back Side' : 'পেছনের অংশ'}
                  </span>
                  <div className="flex items-center gap-0.5">
                    {onUniversalPasteToSide && (
                      <button
                        type="button"
                        onClick={() => void onUniversalPasteToSide('back')}
                        className={`p-1 rounded cursor-pointer ${
                          hasCopiedImage
                            ? 'text-[#2563EB] dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40'
                            : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                        }`}
                        title={lang === 'en' ? 'Paste into Back' : 'পেছনের অংশে পেস্ট'}
                      >
                        <ClayIcon name="paste" className="w-4 h-4" />
                      </button>
                    )}
                    {nid.backImage && (
                      <>
                        {onUniversalCopy && (
                          <button
                            type="button"
                            onClick={() =>
                              void onUniversalCopy(
                                nid.processedBackImage || nid.backImage || '',
                                'nid-back.png'
                              )
                            }
                            className="p-1 text-slate-500 hover:text-blue-600 rounded cursor-pointer"
                            title={lang === 'en' ? 'Copy Back' : 'কপি'}
                          >
                            <ClayIcon name="copy" className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setEditorSide('back')}
                          className="p-1 text-blue-600 dark:text-blue-400 hover:bg-white/60 dark:hover:bg-white/10 rounded cursor-pointer"
                          title={lang === 'en' ? 'Edit Back' : 'এডিট'}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setNid((prev) => ({
                              ...prev,
                              backImage: '',
                              processedBackImage: '',
                            }))
                          }
                          className="p-1 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                          title={lang === 'en' ? 'Delete' : 'মুছুন'}
                        >
                          <ClayIcon name="trash" className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
                <div
                  onClick={() => backInputRef.current?.click()}
                  className="relative aspect-[85.6/54] rounded-2xl glass-dropzone overflow-hidden flex items-center justify-center cursor-pointer group"
                >
                  <input
                    ref={backInputRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleUploadSide('back', e)}
                    className="hidden"
                  />
                  {nid.processedBackImage || nid.backImage ? (
                    <img
                      src={(nid.processedBackImage || nid.backImage) || undefined}
                      alt="Back Side"
                      className="w-full h-full object-fill"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-1 text-slate-500 dark:text-slate-400 group-hover:text-blue-600 p-2 text-center">
                      <ClayIcon name="upload" className="w-4 h-4" />
                      <span className="text-xs font-semibold">
                        {lang === 'en' ? 'Upload Back' : 'পেছনের ছবি'}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <label className="p-3 rounded-xl bg-emerald-500/10 dark:bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-between gap-3 cursor-pointer">
              <div className="flex items-center gap-2.5">
                <ClayIcon name="sparkles" className="w-4 h-4 shrink-0" />
                <div>
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100 block">
                    {lang === 'en' ? 'Clean White Document Filter' : 'সাদা ডকুমেন্ট স্ক্যানার ফিল্টার'}
                  </span>
                  <span className="text-[11px] text-slate-600 dark:text-slate-400 block">
                    {lang === 'en'
                      ? 'Removes table shadows & brightens paper background'
                      : 'টেবিলের ছায়া দূর করে পরিষ্কার সাদা প্রিন্ট তৈরি করে'}
                  </span>
                </div>
              </div>
              <input
                type="checkbox"
                checked={nid.autoWhiteDocument}
                onChange={(e) => void handleToggleWhiteFilter(e.target.checked)}
                className="w-4 h-4 accent-emerald-600 cursor-pointer shrink-0"
              />
            </label>
          </InspectorSection>
        </div>
      )}

      {activeTab === 'size' && (
        <div className="space-y-4">
          <InspectorSection
            first
            title={lang === 'en' ? 'Card Dimensions' : 'কার্ডের সাইজ'}
            meta={`${nid.cardWidth} × ${nid.cardHeight} mm`}
          >
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  setNid((prev) => ({
                    ...prev,
                    cardWidth: NID_STANDARD_WIDTH,
                    cardHeight: NID_STANDARD_HEIGHT,
                  }))
                }
                className={`p-3 rounded-xl text-left transition-all cursor-pointer ${
                  Math.abs(nid.cardWidth - NID_STANDARD_WIDTH) < 0.5
                    ? 'glass-btn-primary text-white'
                    : 'glass-tile text-slate-800 dark:text-slate-100'
                }`}
              >
                <span className="text-xs font-bold block">
                  {lang === 'en' ? 'Smart NID (ID-1)' : 'স্মার্ট এনআইডি (ID-1)'}
                </span>
                <span
                  className={`text-[11px] font-mono block mt-0.5 tabular-nums ${
                    Math.abs(nid.cardWidth - NID_STANDARD_WIDTH) < 0.5
                      ? 'text-blue-100'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  85.6 × 54 mm
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setNid((prev) => ({
                    ...prev,
                    cardWidth: 92,
                    cardHeight: 60,
                  }))
                }
                className={`p-3 rounded-xl text-left transition-all cursor-pointer ${
                  Math.abs(nid.cardWidth - 92) < 0.5
                    ? 'glass-btn-primary text-white'
                    : 'glass-tile text-slate-800 dark:text-slate-100'
                }`}
              >
                <span className="text-xs font-bold block">
                  {lang === 'en' ? 'Old Voter ID' : 'পুরাতন ভোটার আইডি'}
                </span>
                <span
                  className={`text-[11px] font-mono block mt-0.5 tabular-nums ${
                    Math.abs(nid.cardWidth - 92) < 0.5
                      ? 'text-blue-100'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  92 × 60 mm
                </span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 p-3 rounded-xl glass-track">
              <div>
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                  {lang === 'en' ? 'Width (mm)' : 'প্রস্থ (মিমি)'}
                </label>
                <input
                  type="number"
                  min="40"
                  max="180"
                  step="0.5"
                  value={nid.cardWidth}
                  onChange={(e) =>
                    setNid((prev) => ({
                      ...prev,
                      cardWidth: Math.max(40, Math.min(180, Number(e.target.value) || 85.6)),
                    }))
                  }
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg glass-input text-slate-900 dark:text-slate-100 font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                  {lang === 'en' ? 'Height (mm)' : 'উচ্চতা (মিমি)'}
                </label>
                <input
                  type="number"
                  min="30"
                  max="180"
                  step="0.5"
                  value={nid.cardHeight}
                  onChange={(e) =>
                    setNid((prev) => ({
                      ...prev,
                      cardHeight: Math.max(30, Math.min(180, Number(e.target.value) || 54)),
                    }))
                  }
                  className="w-full px-2.5 py-1.5 text-xs rounded-lg glass-input text-slate-900 dark:text-slate-100 font-mono tabular-nums"
                />
              </div>
            </div>
          </InspectorSection>

          <InspectorSection title={lang === 'en' ? 'Placement & Spacing' : 'অবস্থান ও গ্যাপ'}>
            <label className="p-3 rounded-xl glass-tile flex items-center justify-between cursor-pointer">
              <div className="flex items-center gap-2">
                <AlignCenter className="w-4 h-4 text-slate-500" />
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  {lang === 'en' ? 'Center Vertically on Page' : 'পেজের মাঝখানে বসান'}
                </span>
              </div>
              <input
                type="checkbox"
                checked={nid.centerOnPage}
                onChange={(e) =>
                  setNid((prev) => ({ ...prev, centerOnPage: e.target.checked }))
                }
                className="w-4 h-4 accent-blue-600 cursor-pointer"
              />
            </label>

            <div className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-300">
                  {lang === 'en' ? 'Gap between Front & Back' : 'উপর-নিচ মধ্যবর্তী গ্যাপ'}
                </span>
                <span className="font-mono font-semibold text-blue-600 dark:text-blue-400 tabular-nums">
                  {nid.verticalSpacing} mm
                </span>
              </div>
              <input
                type="range"
                min="5"
                max="40"
                value={nid.verticalSpacing}
                onChange={(e) =>
                  setNid((prev) => ({ ...prev, verticalSpacing: Number(e.target.value) }))
                }
                className="w-full accent-blue-600 cursor-pointer"
              />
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
          ]}
        />
      )}

      {editorSide && (
        <NidEditorModal
          isOpen={true}
          side={editorSide}
          imageSrc={editorSide === 'front' ? nid.frontImage : nid.backImage}
          straightenAngle={editorSide === 'front' ? nid.frontStraighten : nid.backStraighten}
          autoWhiteDocument={nid.autoWhiteDocument}
          docThreshold={nid.docThreshold}
          docContrast={nid.docContrast}
          crop={editorSide === 'front' ? nid.frontCrop : nid.backCrop}
          brightness={editorSide === 'front' ? nid.frontBrightness : nid.backBrightness}
          onClose={() => setEditorSide(null)}
          onSave={({
            processedSrc,
            straightenAngle,
            crop,
            autoWhiteDocument,
            docThreshold,
            docContrast,
            brightness,
          }) => {
            setNid((prev) => ({
              ...prev,
              ...(editorSide === 'front'
                ? {
                    processedFrontImage: processedSrc,
                    frontStraighten: straightenAngle,
                    frontCrop: crop,
                    frontBrightness: brightness,
                  }
                : {
                    processedBackImage: processedSrc,
                    backStraighten: straightenAngle,
                    backCrop: crop,
                    backBrightness: brightness,
                  }),
              autoWhiteDocument,
              docThreshold,
              docContrast,
            }));
            setEditorSide(null);
          }}
          lang={lang}
        />
      )}
    </div>
  );
};
