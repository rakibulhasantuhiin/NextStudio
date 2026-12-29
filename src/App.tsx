/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toPng } from 'html-to-image';
import { motion } from 'motion/react';
import {
  ChevronLeft,
  ChevronRight,
  Edit3,
  FileDown,
  LayoutGrid,
  Printer,
  SlidersHorizontal,
} from 'lucide-react';
import { AiPhotoEditorWorkspace } from './components/AiPhotoEditor/AiPhotoEditorWorkspace';
import { BgRemoverWorkspace } from './components/BgRemoverStudio/BgRemoverWorkspace';
import { CustomCanvasStage } from './components/CustomStudio/CustomCanvasStage';
import { CustomDownloadModal } from './components/CustomStudio/CustomDownloadModal';
import { CustomElementRenderer } from './components/CustomStudio/CustomElementRenderer';
import { CustomMagicEraserModal } from './components/CustomStudio/CustomMagicEraserModal';
import { CustomStudioSidebar } from './components/CustomStudio/CustomStudioSidebar';
import { CustomToolbar } from './components/CustomStudio/CustomToolbar';
import { CvControls } from './components/CvStudio/CvControls';
import { CvSheetRenderer } from './components/CvStudio/CvSheetRenderer';
import { CvWorkspace } from './components/CvStudio/CvWorkspace';
import { DocumentControls } from './components/DocumentStudio/DocumentControls';
import { DocumentEditorModal } from './components/DocumentStudio/DocumentEditorModal';
import { Header } from './components/Header';
import { LaminationControls } from './components/LaminationStudio/LaminationControls';
import { MudronCustomerPortal } from './components/MudronStudio/MudronCustomerPortal';
import { MudronWorkspace } from './components/MudronStudio/MudronWorkspace';
import { NidControls } from './components/NidStudio/NidControls';
import { NidEditorModal } from './components/NidStudio/NidEditorModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ClayIconBubble, StudioServiceIcon } from './components/ui/StudioIcons';
import { PaperPreview } from './components/PaperPreview';
import { BeforeAfterInspector } from './components/PassportStudio/BeforeAfterInspector';
import { CropStraightenModal } from './components/PassportStudio/CropStraightenModal';
import { PassportControls } from './components/PassportStudio/PassportControls';
import { PhotoEditorModal } from './components/PassportStudio/PhotoEditorModal';
import { WebcamCaptureModal } from './components/PassportStudio/WebcamCaptureModal';
import { PhotoPrintControls } from './components/PhotoPrintStudio/PhotoPrintControls';
import { PrintSheetHidden } from './components/PrintSheetHidden';
import { ReadyDocControls } from './components/ReadyDocsStudio/ReadyDocControls';
import { ReadyDocSheetRenderer } from './components/ReadyDocsStudio/ReadyDocSheetRenderer';
import { ReadyDocWorkspace } from './components/ReadyDocsStudio/ReadyDocWorkspace';
import { ShortcutsModal } from './components/ShortcutsModal';
import { ToolId } from './components/ToolsStudio/SharedToolUI';
import { ToolsWorkspace } from './components/ToolsStudio/ToolsWorkspace';
import {
  CropRect,
  CustomAnimationType,
  CustomCanvasElement,
  CustomColorTarget,
  CustomDownloadSettings,
  CustomFontAsset,
  CustomImageAdjustments,
  CustomImageEditSubView,
  CustomImageFilterId,
  CustomPage,
  CustomSidebarTab,
  CustomStudioState,
  CustomStyleMatchId,
  CustomTextEffectType,
  CustomUploadedAsset,
  CuttingGuideStyle,
  CvData,
  DocumentFitMode,
  DocumentPageItem,
  DocumentPrintSettings,
  LaminationCardSettings,
  LayoutMode,
  MarginSettings,
  NIDCardSettings,
  PaperOrientation,
  PaperSizeType,
  PhotoAdjustments,
  PhotoCopyAllocation,
  PhotoPresetType,
  PhotoPrintSettings,
  PhotoPrintSizeId,
  PhotoPrintSlotItem,
  PhotoPrintSlotRectOverride,
  PlacedSheetItem,
  ReadyDocState,
  StudioBackdropPreset,
  StudioEnhanceIntensity,
  StudioMode,
  StudioPhotoItem,
  StudioState,
} from './types';
import {
  alignLaminationTopCenter,
  DEFAULT_ADJUSTMENTS,
  DEFAULT_DOCUMENT_SETTINGS,
  DEFAULT_LAMINATION_SETTINGS,
  DEFAULT_MARGINS,
  DEFAULT_NID_MARGINS,
  NID_STANDARD_HEIGHT,
  NID_STANDARD_WIDTH,
  PAPER_SIZES,
  PHOTO_PRESETS,
} from './utils/constants';
import {
  getImageDimensions,
  prepareLaminationCardImage,
  processDocumentImage,
  processNIDImage,
  processStudioPhoto,
} from './utils/imageProcessing';
import {
  addPhotoToSheet,
  autoAlignPlacedItems,
  calculatePhotoPositions,
  generateDefaultPlacedItems,
} from './utils/layoutCalculator';
import { exportCvElementToImage, exportCvElementToPdf } from './utils/cvExport';
import { createEmptyCvData, getCvPaperDimensions } from './utils/cvTemplates';
import {
  CUSTOM_CANVAS_PRESETS,
  CUSTOM_FRAMES,
  CUSTOM_GRAPHICS,
  CUSTOM_SHAPES,
  CUSTOM_STARTER_TEMPLATES,
  createDefaultCustomStudioState,
  extractColorsFromImageSrc,
  measureTextBoxHeight,
  registerOfflineFontFace,
  uid,
} from './utils/customStudioData';
import { CustomFontComboItem } from './utils/customFontCombinations';
import {
  bakeCustomElementToPngDataUrl,
  exportCustomStudioToImage,
  exportCustomStudioToPdf,
  exportCustomStudioWithSettings,
  loadSavedCustomDownloadSettings,
  persistCustomDownloadSettings,
} from './utils/customStudioExport';
import {
  DEFAULT_IMAGE_ADJUSTMENTS,
  buildInpaintedBackgroundPlate,
  computeAutoAdjustments,
  renderEditedCustomImage,
  upscaleImageDataUrl,
} from './utils/customImageEditor';
import {
  compositeCutoutWithBackdrop,
  enhanceStudioPortrait4k,
  generateFreeAiCouplePassport,
  generateFreeAiSinglePassport,
} from './utils/freeAiPassportStudio';
import {
  BgRemoverBackdropType,
  BgRemoverGradientId,
  BgRemoverSceneId,
  BgRemoverShadowMode,
  compositeCutoutScene,
  removeBackgroundUniversal,
} from './utils/universalBgRemover';
import {
  DEFAULT_PHOTO_PRINT_SETTINGS,
  calculatePhotoPrintGrid,
} from './utils/photoPrintLayout';
import { exportToImage, exportToPdf, triggerDirectPrint } from './utils/printAndPdf';
import { exportReadyDocToImage, exportReadyDocToPdf } from './utils/readyDocExport';
import {
  createDefaultReadyDocState,
  getReadyDocTemplateById,
  resolveReadyDocPaper,
} from './utils/readyDocs';
import {
  clearCustomStudioBackup,
  exportProjectAsJson,
  importProjectFromJson,
  loadCustomStudioBackup,
  loadQuickPrefs,
  loadStateFromLocal,
  loadStateOffline,
  saveCustomStudioBackup,
  saveCustomVideoBlob,
  saveStateOffline,
} from './utils/storage';

interface StudioHistorySnapshot {
  photoPreset: PhotoPresetType;
  customPhotoWidth: number;
  customPhotoHeight: number;
  paperSize: PaperSizeType;
  customPaperWidth: number;
  customPaperHeight: number;
  orientation: PaperOrientation;
  layoutMode: LayoutMode;
  manualCount: number;
  margins: MarginSettings;
  cuttingGuide: CuttingGuideStyle;
  bleedArea: number;
  colorProfile: 'srgb' | 'cmyk' | 'bw';
  printQuality: 150 | 300 | 600;
  photos: StudioPhotoItem[];
  activePhotoIndex: number;
  placedItems: PlacedSheetItem[];
  nid: NIDCardSettings;
  nidMargins: MarginSettings;
  documentSettings: DocumentPrintSettings;
  lamination: LaminationCardSettings;
  photoPrintSettings: PhotoPrintSettings;
  cvData: CvData;
  readyDocState: ReadyDocState;
  customStudioState: CustomStudioState;
}

const MAX_UNDO_HISTORY = 45;

function areSnapshotsEqual(
  a: StudioHistorySnapshot | null,
  b: StudioHistorySnapshot | null
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.photoPreset === b.photoPreset &&
    a.customPhotoWidth === b.customPhotoWidth &&
    a.customPhotoHeight === b.customPhotoHeight &&
    a.paperSize === b.paperSize &&
    a.customPaperWidth === b.customPaperWidth &&
    a.customPaperHeight === b.customPaperHeight &&
    a.orientation === b.orientation &&
    a.layoutMode === b.layoutMode &&
    a.manualCount === b.manualCount &&
    a.margins === b.margins &&
    a.cuttingGuide === b.cuttingGuide &&
    a.bleedArea === b.bleedArea &&
    a.colorProfile === b.colorProfile &&
    a.printQuality === b.printQuality &&
    a.photos === b.photos &&
    a.activePhotoIndex === b.activePhotoIndex &&
    a.placedItems === b.placedItems &&
    a.nid === b.nid &&
    a.nidMargins === b.nidMargins &&
    a.documentSettings === b.documentSettings &&
    a.lamination === b.lamination &&
    a.photoPrintSettings === b.photoPrintSettings &&
    a.cvData === b.cvData &&
    a.readyDocState === b.readyDocState &&
    a.customStudioState === b.customStudioState
  );
}

export default function App() {
  const mudronShopSlug = (() => {
    if (typeof window === 'undefined') return null;
    try {
      const slug = new URLSearchParams(window.location.search).get('mudron_shop');
      return slug && slug.trim() ? slug.trim() : null;
    } catch {
      return null;
    }
  })();

  if (mudronShopSlug) {
    return <MudronCustomerPortal shopSlug={mudronShopSlug} />;
  }

  return <NextStudioDesktopApp />;
}

function NextStudioDesktopApp() {
  // 1. Initial State Setup - Default Language English ('en')
  const [mode, setMode] = useState<StudioMode>(() => {
    if (typeof window !== 'undefined') {
      try {
        const requestedMode = new URLSearchParams(window.location.search).get('mode');
        if (requestedMode === 'mudron') return 'mudron';
      } catch {
        // ignore
      }
    }
    return 'passport';
  });
  const [lang, setLang] = useState<'bn' | 'en'>(() => {
    try {
      const explicitLang =
        localStorage.getItem('nextstudio_selected_lang') ||
        localStorage.getItem('photostudio_selected_lang');
      if (explicitLang === 'bn' || explicitLang === 'en') return explicitLang;
    } catch {
      // ignore
    }
    return 'en';
  });
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const quick = loadQuickPrefs();
      if (quick?.theme === 'dark' || quick?.theme === 'light') return quick.theme;
      const saved = loadStateFromLocal();
      if (saved?.theme === 'dark' || saved?.theme === 'light') return saved.theme;
      if (typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches) {
        return 'dark';
      }
    } catch {
      // ignore
    }
    return 'light';
  });
  const [isSaved, setIsSaved] = useState(true);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const [zoom, setZoom] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      const w = window.innerWidth;
      if (w < 1024) {
        return Math.max(0.36, Math.min(0.82, Math.round(((w - 28) / 794) * 100) / 100));
      }
    }
    return 0.85;
  });

  // Language setter wrapper with storage persistence
  const handleSetLang = (newLang: 'bn' | 'en') => {
    setLang(newLang);
    try {
      localStorage.setItem('nextstudio_selected_lang', newLang);
    } catch {
      // ignore
    }
  };

  // Passport Studio State
  const [photoPreset, setPhotoPreset] = useState<PhotoPresetType>('bd-passport');
  const [customPhotoWidth, setCustomPhotoWidth] = useState(35);
  const [customPhotoHeight, setCustomPhotoHeight] = useState(45);
  const [paperSize, setPaperSize] = useState<PaperSizeType>('a4');
  const [customPaperWidth, setCustomPaperWidth] = useState<number>(210);
  const [customPaperHeight, setCustomPaperHeight] = useState<number>(297);
  const [orientation, setOrientation] = useState<PaperOrientation>('portrait');
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('top-5');
  const [manualCount, setManualCount] = useState<number>(5);
  const [margins, setMargins] = useState<MarginSettings>(DEFAULT_MARGINS);
  const [cuttingGuide, setCuttingGuide] = useState<CuttingGuideStyle>('none');
  const [bleedArea, setBleedArea] = useState<number>(0);
  const [colorProfile, setColorProfile] = useState<'srgb' | 'cmyk' | 'bw'>('srgb');
  const [printQuality, setPrintQuality] = useState<150 | 300 | 600>(300);

  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);

  // Photos State - Starts completely empty (no dummy photos)
  const [photos, setPhotos] = useState<StudioPhotoItem[]>([]);
  const [activePhotoIndex, setActivePhotoIndex] = useState<number>(0);
  const [editingPhotoIndex, setEditingPhotoIndex] = useState<number | null>(null);
  const [croppingPhotoIndex, setCroppingPhotoIndex] = useState<number | null>(null);
  const [pendingAutoStudioCrop, setPendingAutoStudioCrop] = useState<{
    rawDataUrl: string;
    fileName: string;
    fileSizeBytes: number;
    dimensionsLabel: string;
    remainingFiles: File[];
  } | null>(null);
  const [passportStageView, setPassportStageView] = useState<'inspector' | 'sheet'>('inspector');
  const [coupleUploadMode, setCoupleUploadMode] = useState<boolean>(false);
  const [autoBgRemove, setAutoBgRemove] = useState<boolean>(true);
  const [selectedBgPreset, setSelectedBgPreset] = useState<StudioBackdropPreset>('classic-blue');
  const [customBgColor, setCustomBgColor] = useState<string>('#1B8CF2');
  const [autoStudioEnhance, setAutoStudioEnhance] = useState<boolean>(true);
  const [enhanceIntensity, setEnhanceIntensity] = useState<StudioEnhanceIntensity>('normal');
  const [photoAllocations, setPhotoAllocations] = useState<Record<string, PhotoCopyAllocation>>({});
  const [defaultPhotoAlloc, setDefaultPhotoAlloc] = useState<PhotoCopyAllocation>({
    sizeMode: 'passport',
    passportCount: 4,
    stampCount: 0,
  });
  const [copiedPassportPhoto, setCopiedPassportPhoto] = useState<{
    src: string;
    fileName?: string;
    copiedAt?: number;
    osClipboardSynced?: boolean;
    source?:
      | 'custom'
      | 'passport'
      | 'photo-editor'
      | 'bg-remover'
      | 'photoprint'
      | 'nid'
      | 'lamination'
      | 'document'
      | 'cv'
      | 'readydocs';
    preserveFullCrop?: boolean;
  } | null>(null);
  const copiedPassportPhotoRef = useRef<{
    src: string;
    fileName?: string;
    copiedAt?: number;
    osClipboardSynced?: boolean;
    source?:
      | 'custom'
      | 'passport'
      | 'photo-editor'
      | 'bg-remover'
      | 'photoprint'
      | 'nid'
      | 'lamination'
      | 'document'
      | 'cv'
      | 'readydocs';
    preserveFullCrop?: boolean;
  } | null>(null);
  copiedPassportPhotoRef.current = copiedPassportPhoto;
  const copiedCustomElementRef = useRef<{
    element: CustomCanvasElement;
    copiedAt: number;
    bakedPngDataUrl?: string;
  } | null>(null);
  const windowBlurredSinceCopyRef = useRef<boolean>(false);
  const [clipboardNotice, setClipboardNotice] = useState<{
    type: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);
  const clipboardNoticeTimerRef = useRef<number | null>(null);
  const showClipboardNotice = (type: 'success' | 'info' | 'error', text: string) => {
    setClipboardNotice({ type, text });
    if (clipboardNoticeTimerRef.current) {
      window.clearTimeout(clipboardNoticeTimerRef.current);
    }
    clipboardNoticeTimerRef.current = window.setTimeout(() => {
      setClipboardNotice(null);
    }, 3400);
  };
  const [isAiGenerating, setIsAiGenerating] = useState<boolean>(false);
  const [aiProgress, setAiProgress] = useState<number>(0);
  const [aiStatusText, setAiStatusText] = useState<string>('');
  const [aiError, setAiError] = useState<string | null>(null);
  const [isWebcamOpen, setIsWebcamOpen] = useState<boolean>(false);

  // Placed items on the paper sheet (enables drag-and-drop, nudging, mixed passport & stamp sizes)
  const [placedItems, setPlacedItems] = useState<PlacedSheetItem[]>([]);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [passportPageCount, setPassportPageCount] = useState<number>(1);
  const [activePassportPageIndex, setActivePassportPageIndex] = useState<number>(0);

  // NID State - Starts completely empty (no dummy cards)
  const [nid, setNid] = useState<NIDCardSettings>({
    frontImage: '',
    backImage: '',
    processedFrontImage: '',
    processedBackImage: '',
    cardWidth: NID_STANDARD_WIDTH,
    cardHeight: NID_STANDARD_HEIGHT,
    verticalSpacing: 15,
    centerOnPage: true,
    autoWhiteDocument: true,
    docThreshold: 45,
    docContrast: 25,
    frontStraighten: 0,
    backStraighten: 0,
    frontCrop: null,
    backCrop: null,
    frontBrightness: 0,
    backBrightness: 0,
  });
  const [nidMargins, setNidMargins] = useState<MarginSettings>(DEFAULT_NID_MARGINS);
  const [nidEditingSide, setNidEditingSide] = useState<'front' | 'back' | null>(null);

  // Document / Fit-to-Paper Print State
  const [documentSettings, setDocumentSettings] = useState<DocumentPrintSettings>(
    DEFAULT_DOCUMENT_SETTINGS
  );
  const [editingDocumentPageIndex, setEditingDocumentPageIndex] = useState<number | null>(null);
  const [autoPdfOnUpload, setAutoPdfOnUpload] = useState<boolean>(() => {
    try {
      return localStorage.getItem('nextstudio_auto_pdf_upload') === '1';
    } catch {
      return false;
    }
  });

  const handleSetAutoPdfOnUpload = (enabled: boolean) => {
    setAutoPdfOnUpload(enabled);
    try {
      localStorage.setItem('nextstudio_auto_pdf_upload', enabled ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  };

  // Lamination Fold Side-by-Side ID Card State
  const [lamination, setLamination] = useState<LaminationCardSettings>(DEFAULT_LAMINATION_SETTINGS);
  const [laminationEditingSide, setLaminationEditingSide] = useState<'front' | 'back' | null>(null);

  // Photo Print (4-Up A4 / 4R / Multi-Size Photo Sheet) State
  const [photoPrintSettings, setPhotoPrintSettings] = useState<PhotoPrintSettings>(
    DEFAULT_PHOTO_PRINT_SETTINGS
  );

  // CV Maker Studio State
  const [cvData, setCvData] = useState<CvData>(() => createEmptyCvData('classic-plain', 'en'));
  const [cvShowGallery, setCvShowGallery] = useState<boolean>(true);

  // Ready-Made Documents Studio State
  const [readyDocState, setReadyDocState] = useState<ReadyDocState>(() =>
    createDefaultReadyDocState()
  );
  const [readyDocShowGallery, setReadyDocShowGallery] = useState<boolean>(true);
  const [toolsInitialTool, setToolsInitialTool] = useState<ToolId>('dashboard');

  // Custom Canva-Style Offline Design Studio State
  const [customStudioState, setCustomStudioState] = useState<CustomStudioState>(() =>
    createDefaultCustomStudioState()
  );
  const [customTab, setCustomTab] = useState<CustomSidebarTab>('elements');
  const [customSelectedElementId, setCustomSelectedElementId] = useState<string | null>(null);
  const [customEditingElementId, setCustomEditingElementId] = useState<string | null>(null);
  const [customColorTarget, setCustomColorTarget] = useState<CustomColorTarget>(null);
  const [isEyedropperActive, setIsEyedropperActive] = useState<boolean>(false);
  const [copiedCustomStyle, setCopiedCustomStyle] = useState<Partial<CustomCanvasElement> | null>(
    null
  );
  const [customImageEditView, setCustomImageEditView] = useState<CustomImageEditSubView>(null);
  const [customActiveColorEditHex, setCustomActiveColorEditHex] = useState<string | null>(null);
  const [customImageProcessing, setCustomImageProcessing] = useState<boolean>(false);
  const [customImageProcessingLabel, setCustomImageProcessingLabel] = useState<string>('');
  const [customMagicEraserOpen, setCustomMagicEraserOpen] = useState<boolean>(false);
  const [customDownloadModalOpen, setCustomDownloadModalOpen] = useState<boolean>(false);
  const [customDownloadSettings, setCustomDownloadSettings] = useState<CustomDownloadSettings>(() =>
    loadSavedCustomDownloadSettings()
  );
  const [customExportProgress, setCustomExportProgress] = useState<string>('');
  const [customPrintPageIndexes, setCustomPrintPageIndexes] = useState<number[] | null>(null);
  const customFontUploadQuickRef = useRef<HTMLInputElement>(null);
  const customReplaceImageInputRef = useRef<HTMLInputElement>(null);
  const customImageRenderTimerRef = useRef<number | null>(null);
  const customImageRenderSeqRef = useRef<number>(0);

  useEffect(() => {
    const onAfterPrint = () => setCustomPrintPageIndexes(null);
    window.addEventListener('afterprint', onAfterPrint);
    return () => window.removeEventListener('afterprint', onAfterPrint);
  }, []);

  useEffect(() => {
    if (mode !== 'tools' && toolsInitialTool !== 'dashboard') {
      setToolsInitialTool('dashboard');
    }
  }, [mode, toolsInitialTool]);

  // File upload trigger refs for paper preview click-to-upload
  const passportUploadInputRef = useRef<HTMLInputElement>(null);
  const photoPrintSlotInputRef = useRef<HTMLInputElement>(null);
  const pendingPhotoPrintSlotIdxRef = useRef<number | null>(null);
  const nidFrontInputRef = useRef<HTMLInputElement>(null);
  const nidBackInputRef = useRef<HTMLInputElement>(null);
  const lamFrontInputRef = useRef<HTMLInputElement>(null);
  const lamBackInputRef = useRef<HTMLInputElement>(null);
  const documentUploadInputRef = useRef<HTMLInputElement>(null);

  // 2. Restore State from IndexedDB Offline Store (with localStorage fallback)
  const hasHydratedRef = useRef(false);
  const [isHydrated, setIsHydrated] = useState(false);
  useEffect(() => {
    let active = true;
    (async () => {
      const saved = await loadStateOffline();
      if (!active) return;
      if (saved) {
        setMode(saved.mode || 'passport');
        try {
          const explicitLang =
            localStorage.getItem('nextstudio_selected_lang') ||
            localStorage.getItem('photostudio_selected_lang');
          if (explicitLang === 'bn' || explicitLang === 'en') {
            setLang(explicitLang);
          } else {
            setLang('en');
          }
        } catch {
          setLang('en');
        }
        if (saved.theme) setTheme(saved.theme);
        if (saved.photoPreset) setPhotoPreset(saved.photoPreset);
        if (saved.paperSize) setPaperSize(saved.paperSize);
        if (saved.customPaperWidth) setCustomPaperWidth(saved.customPaperWidth);
        if (saved.customPaperHeight) setCustomPaperHeight(saved.customPaperHeight);
        if (saved.orientation) setOrientation(saved.orientation);
        if (saved.layoutMode) setLayoutMode(saved.layoutMode);
        if (saved.manualCount) setManualCount(saved.manualCount);
        if (saved.margins) setMargins(saved.margins);
        if (saved.cuttingGuide) setCuttingGuide(saved.cuttingGuide);
        if (saved.bleedArea !== undefined) setBleedArea(saved.bleedArea);
        if (saved.colorProfile) setColorProfile(saved.colorProfile);
        if (saved.printQuality) setPrintQuality(saved.printQuality);
        if (saved.photos && saved.photos.length > 0) {
          const realPhotos = saved.photos.filter(
            (p) => !p.id.startsWith('demo-') && !p.originalSrc.startsWith('data:image/svg+xml')
          );
          setPhotos(realPhotos);
        }
        if (saved.placedItems && saved.placedItems.length > 0) {
          setPlacedItems(saved.placedItems);
          const maxSavedPage = saved.placedItems.reduce(
            (max, item) => Math.max(max, item.pageIndex ?? 0),
            0
          );
          if (maxSavedPage > 0) {
            setPassportPageCount(maxSavedPage + 1);
          }
        }
        if (saved.selectedItemId) {
          setSelectedItemId(saved.selectedItemId);
        }
        if (saved.nid) {
          const cleanFront = saved.nid.frontImage?.startsWith('data:image/svg+xml') ? '' : (saved.nid.frontImage || '');
          const cleanBack = saved.nid.backImage?.startsWith('data:image/svg+xml') ? '' : (saved.nid.backImage || '');
          setNid({
            ...saved.nid,
            frontImage: cleanFront,
            processedFrontImage: saved.nid.processedFrontImage?.startsWith('data:image/svg+xml') ? '' : (saved.nid.processedFrontImage || cleanFront),
            backImage: cleanBack,
            processedBackImage: saved.nid.processedBackImage?.startsWith('data:image/svg+xml') ? '' : (saved.nid.processedBackImage || cleanBack),
          });
        }
        if (saved.nidMargins) setNidMargins(saved.nidMargins);
        if (saved.documentSettings) {
          setDocumentSettings({
            ...DEFAULT_DOCUMENT_SETTINGS,
            ...saved.documentSettings,
          });
        }
        if (saved.photoPrintSettings) {
          setPhotoPrintSettings({
            ...DEFAULT_PHOTO_PRINT_SETTINGS,
            ...saved.photoPrintSettings,
          });
        }
        if (saved.lamination) {
          let migratedCutGuide = saved.lamination.outerCutGuide;
          try {
            const migratedFlag = localStorage.getItem('nextstudio_lam_cut_none_v1');
            if (!migratedFlag) {
              if (!migratedCutGuide || migratedCutGuide === 'dashed') {
                migratedCutGuide = 'none';
              }
              localStorage.setItem('nextstudio_lam_cut_none_v1', '1');
            }
          } catch {
            // ignore storage errors
          }
          setLamination({
            ...DEFAULT_LAMINATION_SETTINGS,
            ...saved.lamination,
            outerCutGuide: migratedCutGuide ?? 'none',
          });
        }
        if (saved.cvData) {
          setCvData({
            ...createEmptyCvData(
              saved.cvData.templateId || 'classic-plain',
              saved.cvData.cvLang || 'en'
            ),
            ...saved.cvData,
          });
        }
        if (saved.readyDocState) {
          setReadyDocState({
            ...createDefaultReadyDocState(),
            ...saved.readyDocState,
          });
        }
      }
      const savedCustom = await loadCustomStudioBackup();
      if (active && savedCustom && savedCustom.pages && savedCustom.pages.length > 0) {
        setCustomStudioState(savedCustom);
        for (const cf of savedCustom.customFonts || []) {
          void registerOfflineFontFace(cf);
        }
      }
      hasHydratedRef.current = true;
      setIsHydrated(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  // 2B. Temporary Offline Backup Sync for Custom Studio (keeps uploads & videos until Reset)
  const customBackupTimerRef = useRef<number | null>(null);
  useEffect(() => {
    if (!hasHydratedRef.current) return;
    if (customBackupTimerRef.current !== null) {
      window.clearTimeout(customBackupTimerRef.current);
    }
    customBackupTimerRef.current = window.setTimeout(() => {
      customBackupTimerRef.current = null;
      void saveCustomStudioBackup(customStudioState);
    }, 550);
    return () => {
      if (customBackupTimerRef.current !== null) {
        window.clearTimeout(customBackupTimerRef.current);
      }
    };
  }, [customStudioState]);

  // 3. Theme Toggle Effect: Controls HTML and Body dark class
  useEffect(() => {
    const isDark = theme === 'dark';
    if (isDark) {
      document.documentElement.classList.add('dark');
      document.body.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
      document.body.classList.remove('dark');
    }
  }, [theme]);

  // 4. Autosave Debounced & Idle-Scheduled into IndexedDB (100% Offline, Zero UI Hitch)
  const saveTimeoutRef = useRef<number | null>(null);
  const idleCallbackRef = useRef<number | null>(null);
  useEffect(() => {
    if (!hasHydratedRef.current) return;
    setIsSaved(false);
    if (saveTimeoutRef.current) window.clearTimeout(saveTimeoutRef.current);
    const winWithIdle = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (idleCallbackRef.current !== null && winWithIdle.cancelIdleCallback) {
      winWithIdle.cancelIdleCallback(idleCallbackRef.current);
      idleCallbackRef.current = null;
    }

    saveTimeoutRef.current = window.setTimeout(() => {
      const currentState: StudioState = {
        mode,
        lang,
        theme,
        photoPreset,
        customPhotoWidth,
        customPhotoHeight,
        paperSize,
        customPaperWidth,
        customPaperHeight,
        orientation,
        layoutMode,
        manualCount,
        margins,
        cuttingGuide,
        bleedArea,
        colorProfile,
        printQuality,
        photos,
        activePhotoIndex,
        autoRemoveBgOnUpload: false,
        uploadBgMode: 'studio-blue',
        placedItems,
        selectedItemId,
        nid,
        nidMargins,
        documentSettings,
        lamination,
        photoPrintSettings,
        cvData,
        readyDocState,
      };
      const persist = () => {
        idleCallbackRef.current = null;
        void saveStateOffline(currentState).then(() => setIsSaved(true));
      };
      if (winWithIdle.requestIdleCallback) {
        idleCallbackRef.current = winWithIdle.requestIdleCallback(persist, { timeout: 1200 });
      } else {
        persist();
      }
    }, 650);

    return () => {
      if (saveTimeoutRef.current) window.clearTimeout(saveTimeoutRef.current);
      if (idleCallbackRef.current !== null && winWithIdle.cancelIdleCallback) {
        winWithIdle.cancelIdleCallback(idleCallbackRef.current);
        idleCallbackRef.current = null;
      }
    };
  }, [
    mode,
    lang,
    theme,
    photoPreset,
    customPhotoWidth,
    customPhotoHeight,
    paperSize,
    customPaperWidth,
    customPaperHeight,
    orientation,
    layoutMode,
    manualCount,
    margins,
    cuttingGuide,
    bleedArea,
    colorProfile,
    printQuality,
    photos,
    activePhotoIndex,
    placedItems,
    selectedItemId,
    nid,
    nidMargins,
    documentSettings,
    lamination,
    photoPrintSettings,
    cvData,
    readyDocState,
  ]);

  // 4B. Global Undo / Redo History Engine across all 6 Studio Modes
  const currentHistorySnapshot = useMemo<StudioHistorySnapshot>(
    () => ({
      photoPreset,
      customPhotoWidth,
      customPhotoHeight,
      paperSize,
      customPaperWidth,
      customPaperHeight,
      orientation,
      layoutMode,
      manualCount,
      margins,
      cuttingGuide,
      bleedArea,
      colorProfile,
      printQuality,
      photos,
      activePhotoIndex,
      placedItems,
      nid,
      nidMargins,
      documentSettings,
      lamination,
      photoPrintSettings,
      cvData,
      readyDocState,
      customStudioState,
    }),
    [
      photoPreset,
      customPhotoWidth,
      customPhotoHeight,
      paperSize,
      customPaperWidth,
      customPaperHeight,
      orientation,
      layoutMode,
      manualCount,
      margins,
      cuttingGuide,
      bleedArea,
      colorProfile,
      printQuality,
      photos,
      activePhotoIndex,
      placedItems,
      nid,
      nidMargins,
      documentSettings,
      lamination,
      photoPrintSettings,
      cvData,
      readyDocState,
      customStudioState,
    ]
  );

  const historyRef = useRef<{
    past: StudioHistorySnapshot[];
    present: StudioHistorySnapshot | null;
    future: StudioHistorySnapshot[];
  }>({
    past: [],
    present: null,
    future: [],
  });
  const latestSnapshotRef = useRef<StudioHistorySnapshot>(currentHistorySnapshot);
  const isRestoringHistoryRef = useRef<boolean>(false);
  const historyCommitTimerRef = useRef<number | null>(null);
  const [historyMeta, setHistoryMeta] = useState<{ canUndo: boolean; canRedo: boolean }>({
    canUndo: false,
    canRedo: false,
  });

  useEffect(() => {
    latestSnapshotRef.current = currentHistorySnapshot;
    if (!isHydrated) return;

    const h = historyRef.current;
    if (!h.present) {
      h.present = currentHistorySnapshot;
      return;
    }

    if (isRestoringHistoryRef.current) {
      isRestoringHistoryRef.current = false;
      return;
    }

    if (areSnapshotsEqual(h.present, currentHistorySnapshot)) {
      return;
    }

    if (historyCommitTimerRef.current !== null) {
      window.clearTimeout(historyCommitTimerRef.current);
    }

    // Light up Undo button immediately while debouncing rapid typing/dragging into clean steps
    setHistoryMeta({ canUndo: true, canRedo: false });

    historyCommitTimerRef.current = window.setTimeout(() => {
      historyCommitTimerRef.current = null;
      const latest = latestSnapshotRef.current;
      if (!h.present || areSnapshotsEqual(h.present, latest)) return;
      const nextPast = [...h.past, h.present];
      if (nextPast.length > MAX_UNDO_HISTORY) {
        nextPast.shift();
      }
      h.past = nextPast;
      h.present = latest;
      h.future = [];
      setHistoryMeta({ canUndo: h.past.length > 0, canRedo: false });
    }, 260);
  }, [currentHistorySnapshot, isHydrated]);

  useEffect(() => {
    return () => {
      if (historyCommitTimerRef.current !== null) {
        window.clearTimeout(historyCommitTimerRef.current);
      }
    };
  }, []);

  const applyHistorySnapshot = (snap: StudioHistorySnapshot) => {
    if (historyCommitTimerRef.current !== null) {
      window.clearTimeout(historyCommitTimerRef.current);
      historyCommitTimerRef.current = null;
    }
    const alreadyEqual = areSnapshotsEqual(snap, latestSnapshotRef.current);
    isRestoringHistoryRef.current = !alreadyEqual;
    setPhotoPreset(snap.photoPreset);
    setCustomPhotoWidth(snap.customPhotoWidth);
    setCustomPhotoHeight(snap.customPhotoHeight);
    setPaperSize(snap.paperSize);
    setCustomPaperWidth(snap.customPaperWidth);
    setCustomPaperHeight(snap.customPaperHeight);
    setOrientation(snap.orientation);
    setLayoutMode(snap.layoutMode);
    setManualCount(snap.manualCount);
    setMargins(snap.margins);
    setCuttingGuide(snap.cuttingGuide);
    setBleedArea(snap.bleedArea);
    setColorProfile(snap.colorProfile);
    setPrintQuality(snap.printQuality);
    setPhotos(snap.photos);
    setActivePhotoIndex(snap.activePhotoIndex);
    setPlacedItems(snap.placedItems);
    setNid(snap.nid);
    setNidMargins(snap.nidMargins);
    setDocumentSettings(snap.documentSettings);
    setLamination(snap.lamination);
    setPhotoPrintSettings(snap.photoPrintSettings);
    setCvData(snap.cvData);
    setReadyDocState(snap.readyDocState);
    setCustomStudioState(snap.customStudioState);
  };

  const handleUndo = () => {
    const h = historyRef.current;
    // Commit any pending debounced edit first so immediate Ctrl+Z undoes the edit just performed
    if (historyCommitTimerRef.current !== null) {
      window.clearTimeout(historyCommitTimerRef.current);
      historyCommitTimerRef.current = null;
      const latest = latestSnapshotRef.current;
      if (h.present && !areSnapshotsEqual(h.present, latest)) {
        const nextPast = [...h.past, h.present];
        if (nextPast.length > MAX_UNDO_HISTORY) {
          nextPast.shift();
        }
        h.past = nextPast;
        h.present = latest;
        h.future = [];
      }
    }

    if (h.past.length === 0 || !h.present) {
      setHistoryMeta({ canUndo: false, canRedo: h.future.length > 0 });
      return;
    }

    const previous = h.past[h.past.length - 1];
    h.past = h.past.slice(0, -1);
    h.future = [h.present, ...h.future].slice(0, MAX_UNDO_HISTORY);
    h.present = previous;
    setHistoryMeta({ canUndo: h.past.length > 0, canRedo: h.future.length > 0 });
    applyHistorySnapshot(previous);
  };

  const handleRedo = () => {
    const h = historyRef.current;
    if (historyCommitTimerRef.current !== null) {
      window.clearTimeout(historyCommitTimerRef.current);
      historyCommitTimerRef.current = null;
    }

    if (h.future.length === 0 || !h.present) {
      setHistoryMeta({ canUndo: h.past.length > 0, canRedo: false });
      return;
    }

    const next = h.future[0];
    h.future = h.future.slice(1);
    h.past = [...h.past, h.present].slice(-MAX_UNDO_HISTORY);
    h.present = next;
    setHistoryMeta({ canUndo: h.past.length > 0, canRedo: h.future.length > 0 });
    applyHistorySnapshot(next);
  };

  const handleUndoRef = useRef(handleUndo);
  handleUndoRef.current = handleUndo;
  const handleRedoRef = useRef(handleRedo);
  handleRedoRef.current = handleRedo;

  // 5. Dimension Resolutions
  const activeReadyDocTemplate = useMemo(
    () => getReadyDocTemplateById(readyDocState.selectedDocId),
    [readyDocState.selectedDocId]
  );
  const activeReadyDocPaper = useMemo(
    () => resolveReadyDocPaper(activeReadyDocTemplate, readyDocState.paperOverride),
    [activeReadyDocTemplate, readyDocState.paperOverride]
  );

  const effectivePhotoWidth =
    photoPreset === 'custom' ? customPhotoWidth : PHOTO_PRESETS[photoPreset].width;
  const effectivePhotoHeight =
    photoPreset === 'custom' ? customPhotoHeight : PHOTO_PRESETS[photoPreset].height;
  const currentPaper =
    paperSize === 'custom'
      ? {
          name: `${lang === 'en' ? 'Custom' : 'কাস্টম'} (${customPaperWidth} × ${customPaperHeight} mm)`,
          width: customPaperWidth,
          height: customPaperHeight,
        }
      : PAPER_SIZES[paperSize];

  // Dynamically sync CSS @page size & orientation to selected paper sheet (A4 for CV, exact Legal/A4 for Ready Docs)
  useEffect(() => {
    const isLand = orientation === 'landscape';
    const wMm =
      mode === 'custom'
        ? customStudioState.canvasWidthMm
        : mode === 'cv'
        ? 210
        : mode === 'readydocs'
        ? activeReadyDocPaper.widthMm
        : isLand
        ? currentPaper.height
        : currentPaper.width;
    const hMm =
      mode === 'custom'
        ? customStudioState.canvasHeightMm
        : mode === 'cv'
        ? 297
        : mode === 'readydocs'
        ? activeReadyDocPaper.heightMm
        : isLand
        ? currentPaper.width
        : currentPaper.height;
    let styleEl = document.getElementById('dynamic-print-page-size') as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'dynamic-print-page-size';
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = `@media print { @page { size: ${wMm}mm ${hMm}mm; margin: 0mm; } }`;
  }, [
    mode,
    currentPaper.width,
    currentPaper.height,
    orientation,
    activeReadyDocPaper.widthMm,
    activeReadyDocPaper.heightMm,
    customStudioState.canvasWidthMm,
    customStudioState.canvasHeightMm,
  ]);

  // Keep Lamination cards inside sheet bounds whenever paper size or orientation changes
  useEffect(() => {
    const isLand = orientation === 'landscape';
    const wMm = isLand ? currentPaper.height : currentPaper.width;
    const hMm = isLand ? currentPaper.width : currentPaper.height;
    setLamination((prev) => {
      const maxX = Math.max(0, wMm - prev.cardWidth);
      const maxY = Math.max(0, hMm - prev.cardHeight);
      const outOfBounds =
        prev.frontX > maxX ||
        prev.backX > maxX ||
        prev.frontY > maxY ||
        prev.backY > maxY;
      if (!outOfBounds) return prev;
      const aligned = alignLaminationTopCenter({
        paperWidthMm: wMm,
        cardWidth: prev.cardWidth,
        foldGap: prev.foldGap,
        topY: Math.min(10, maxY),
      });
      return {
        ...prev,
        ...aligned,
      };
    });
  }, [currentPaper.width, currentPaper.height, orientation]);

  // 6. Calculate items for passport grid (syncs placedItems with calculated coordinates)
  const passportItems = useMemo(() => {
    if (photos.length === 0) return [];

    const itemsToUse = placedItems.length > 0
      ? placedItems
      : generateDefaultPlacedItems({
          paper: currentPaper,
          orientation,
          margins,
          photoPreset,
          customPhotoWidth: effectivePhotoWidth,
          customPhotoHeight: effectivePhotoHeight,
          layoutMode,
          manualCount,
          photos,
          activePhotoIndex,
        });

    return calculatePhotoPositions({
      paper: currentPaper,
      orientation,
      margins,
      photoPreset,
      photoWidth: effectivePhotoWidth,
      photoHeight: effectivePhotoHeight,
      layoutMode,
      manualCount,
      photos,
      placedItems: itemsToUse,
      activePhotoIndex,
    });
  }, [
    currentPaper,
    orientation,
    margins,
    effectivePhotoWidth,
    effectivePhotoHeight,
    layoutMode,
    manualCount,
    photos,
    placedItems,
    activePhotoIndex,
    photoPreset,
  ]);

  // 7. Keyboard Shortcuts (Undo, Redo, Instant Print, Save, Copy Count, Escape, Help)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const hasPrimaryMod = (e.ctrlKey || e.metaKey) && !e.altKey;
      const modalOpen =
        editingPhotoIndex !== null ||
        croppingPhotoIndex !== null ||
        pendingAutoStudioCrop !== null ||
        isWebcamOpen ||
        nidEditingSide !== null ||
        laminationEditingSide !== null ||
        editingDocumentPageIndex !== null;

      // Undo: Ctrl+Z or Cmd+Z (when no image editor modal or inline textarea is blocking)
      const activeTag = (e.target as HTMLElement)?.tagName?.toLowerCase() || '';
      const isTypingText = activeTag === 'input' || activeTag === 'textarea' || activeTag === 'select' || (e.target as HTMLElement)?.isContentEditable;

      if (hasPrimaryMod && key === 'z' && !e.shiftKey && !modalOpen && !isTypingText) {
        e.preventDefault();
        handleUndoRef.current();
        return;
      }

      // Redo: Ctrl+Y, Cmd+Y, Ctrl+Shift+Z, or Cmd+Shift+Z
      if (
        hasPrimaryMod &&
        ((key === 'z' && e.shiftKey) || (key === 'y' && !e.shiftKey)) &&
        !modalOpen &&
        !isTypingText
      ) {
        e.preventDefault();
        handleRedoRef.current();
        return;
      }

      // Print: Ctrl+P or Cmd+P
      if (hasPrimaryMod && key === 'p') {
        e.preventDefault();
        handleDirectPrintRef.current();
        return;
      }
      // Save: Ctrl+S or Cmd+S
      if (hasPrimaryMod && key === 's') {
        e.preventDefault();
        handleExportBackup();
        return;
      }
      // Copy Active / Selected Photo or Custom Element: Ctrl+C or Cmd+C
      if (
        hasPrimaryMod &&
        key === 'c' &&
        !modalOpen &&
        !isTypingText &&
        !(window.getSelection()?.toString()?.trim())
      ) {
        if (mode === 'custom' && customSelectedElementId && !customEditingElementId) {
          e.preventDefault();
          void handleCustomCopyElementRef.current(
            customStudioState.activePageId,
            customSelectedElementId
          );
          return;
        }
        if (mode === 'passport' && photos.length > 0) {
          e.preventDefault();
          void handleCopyPassportPhotoRef.current();
          return;
        }
      }
      // Duplicate selected Custom Studio element: Ctrl+D or Cmd+D
      if (
        hasPrimaryMod &&
        key === 'd' &&
        mode === 'custom' &&
        customSelectedElementId &&
        !customEditingElementId &&
        !isTypingText
      ) {
        e.preventDefault();
        setCustomStudioState((prev) => {
          const pg = prev.pages.find((p) => p.id === prev.activePageId);
          const src = pg?.elements.find((el) => el.id === customSelectedElementId);
          if (!src) return prev;
          const cloned: CustomCanvasElement = {
            ...src,
            id: uid('cel'),
            x: src.x + 24,
            y: src.y + 24,
            locked: false,
          };
          setCustomSelectedElementId(cloned.id);
          return {
            ...prev,
            pages: prev.pages.map((p) =>
              p.id === prev.activePageId ? { ...p, elements: [...p.elements, cloned] } : p
            ),
          };
        });
        return;
      }
      // Delete selected Custom Studio element: Delete or Backspace
      if (
        (e.key === 'Delete' || e.key === 'Backspace') &&
        mode === 'custom' &&
        customSelectedElementId &&
        !customEditingElementId &&
        !isTypingText
      ) {
        e.preventDefault();
        setCustomStudioState((prev) => ({
          ...prev,
          pages: prev.pages.map((p) =>
            p.id === prev.activePageId
              ? { ...p, elements: p.elements.filter((el) => el.id !== customSelectedElementId) }
              : p
          ),
        }));
        setCustomSelectedElementId(null);
        return;
      }
      // Add copy: '+'
      if ((e.key === '+' || e.key === '=') && mode === 'passport') {
        if (!isTypingText) {
          e.preventDefault();
          setManualCount((c) => c + 1);
        }
      }
      // Remove copy: '-'
      if (e.key === '-' && mode === 'passport') {
        if (!isTypingText) {
          e.preventDefault();
          setManualCount((c) => Math.max(1, c - 1));
        }
      }
      // Close any open modal: 'Escape'
      if (e.key === 'Escape') {
        if (isEyedropperActive) {
          setIsEyedropperActive(false);
          return;
        }
        if (
          isShortcutsOpen ||
          editingPhotoIndex !== null ||
          isWebcamOpen ||
          nidEditingSide !== null ||
          laminationEditingSide !== null ||
          editingDocumentPageIndex !== null
        ) {
          e.preventDefault();
          setIsShortcutsOpen(false);
          setEditingPhotoIndex(null);
          setIsWebcamOpen(false);
          setNidEditingSide(null);
          setLaminationEditingSide(null);
          setEditingDocumentPageIndex(null);
          return;
        }
      }
      // Help: '?'
      if (e.key === '?') {
        if (!isTypingText) {
          e.preventDefault();
          setIsShortcutsOpen(true);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    photos,
    mode,
    nid,
    isShortcutsOpen,
    editingPhotoIndex,
    croppingPhotoIndex,
    pendingAutoStudioCrop,
    isWebcamOpen,
    nidEditingSide,
    laminationEditingSide,
    editingDocumentPageIndex,
    customSelectedElementId,
    customEditingElementId,
    isEyedropperActive,
  ]);

  // Global Ctrl+V / Cmd+V Paste Image Listener across all supported Studio Modes
  useEffect(() => {
    const handleGlobalPaste = async (e: ClipboardEvent) => {
      if (
        mode !== 'passport' &&
        mode !== 'custom' &&
        mode !== 'photoprint' &&
        mode !== 'nid' &&
        mode !== 'lamination' &&
        mode !== 'document'
      ) {
        return;
      }
      const modalOpen =
        editingPhotoIndex !== null ||
        croppingPhotoIndex !== null ||
        pendingAutoStudioCrop !== null ||
        isWebcamOpen ||
        nidEditingSide !== null ||
        laminationEditingSide !== null ||
        editingDocumentPageIndex !== null;
      if (modalOpen) return;

      const targetEl = e.target as HTMLElement | null;
      const tag = targetEl?.tagName?.toLowerCase() || '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || targetEl?.isContentEditable) {
        return;
      }

      if (mode === 'custom') {
        const mediaFiles = Array.from(e.clipboardData?.files || []).filter(
          (f) => f.type.startsWith('image/') || f.type.startsWith('video/')
        );
        if (mediaFiles.length > 0) {
          e.preventDefault();
          void handleCustomUploadMediaRef.current(mediaFiles, customStudioState.activePageId);
          return;
        }
        const imgFiles = await extractImagesFromDataTransferRef.current(e.clipboardData);
        if (imgFiles.length > 0) {
          e.preventDefault();
          void handleCustomUploadMediaRef.current(imgFiles, customStudioState.activePageId);
          return;
        }
        if (!windowBlurredSinceCopyRef.current && (copiedCustomElementRef.current || copiedPassportPhotoRef.current?.src)) {
          e.preventDefault();
          void handleCustomPasteToPageRef.current(customStudioState.activePageId);
          return;
        }
        const plain = e.clipboardData?.getData('text/plain')?.trim();
        if (plain) {
          e.preventDefault();
          handleCustomAddTextRef.current({ text: plain, fontSize: 28, color: '#111827' });
        }
        return;
      }

      // Support Ctrl+V pasting copied images into Photo Print, NID, Laminate ID & My Files (Document)
      if (mode === 'photoprint' || mode === 'nid' || mode === 'lamination' || mode === 'document') {
        const directFiles = await extractImagesFromDataTransferRef.current(e.clipboardData);
        let pasteFile: File | null = directFiles[0] || null;
        if (!pasteFile && copiedPassportPhotoRef.current?.src) {
          pasteFile = await dataUrlToFile(
            copiedPassportPhotoRef.current.src,
            copiedPassportPhotoRef.current.fileName || `pasted-${Date.now()}.png`
          );
        }
        if (pasteFile) {
          e.preventDefault();
          if (mode === 'photoprint') {
            await handlePhotoPrintUploadBatch([pasteFile]);
          } else if (mode === 'document') {
            const dt = new DataTransfer();
            dt.items.add(pasteFile);
            await handleUploadDocuments(dt.files);
          } else if (mode === 'nid') {
            const src = await fileToDataUrl(pasteFile);
            setNid((prev) =>
              !prev.frontImage
                ? { ...prev, frontImage: src, processedFrontImage: src }
                : { ...prev, backImage: src, processedBackImage: src }
            );
          } else if (mode === 'lamination') {
            const side = !lamination.frontImage ? 'front' : 'back';
            await handleUploadLaminationSide(side, pasteFile);
          }
          showClipboardNotice(
            'success',
            lang === 'bn' ? 'কপি করা ছবি পেস্ট হয়েছে!' : 'Copied image pasted!'
          );
        }
        return;
      }

      if (
        !windowBlurredSinceCopyRef.current &&
        copiedPassportPhotoRef.current?.src &&
        copiedPassportPhotoRef.current.source !== 'passport'
      ) {
        e.preventDefault();
        void handlePastePassportImagesRef.current('direct');
        return;
      }

      const files = await extractImagesFromDataTransferRef.current(e.clipboardData);
      if (files.length > 0) {
        e.preventDefault();
        void handlePastePassportImagesRef.current('direct', files);
        return;
      }

      const plainText = e.clipboardData?.getData('text/plain')?.trim() || '';
      if (!plainText && copiedPassportPhotoRef.current) {
        e.preventDefault();
        void handlePastePassportImagesRef.current('direct');
      }
    };

    const handleWindowBlur = () => {
      windowBlurredSinceCopyRef.current = true;
    };

    window.addEventListener('paste', handleGlobalPaste);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      window.removeEventListener('paste', handleGlobalPaste);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [
    mode,
    customStudioState.activePageId,
    editingPhotoIndex,
    croppingPhotoIndex,
    pendingAutoStudioCrop,
    isWebcamOpen,
    nidEditingSide,
    laminationEditingSide,
    editingDocumentPageIndex,
  ]);

  // Helper: rotates a horizontal Couple photo 90° clockwise for vertical 40×50 mm Couple Passport printing
  const rotateDataUrl90IfLandscape = (dataUrl: string): Promise<string> =>
    new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        if (img.naturalWidth <= img.naturalHeight * 1.05) {
          resolve(dataUrl);
          return;
        }
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalHeight;
        canvas.height = img.naturalWidth;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate(Math.PI / 2);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });

  // Toggle between Single Mode (default) and Couple Mode (Boy Left + Girl Right)
  const handleSetCoupleUploadMode = (enabled: boolean) => {
    setCoupleUploadMode(enabled);
    setAiError(null);
    if (enabled && photoPreset !== 'couple') {
      handlePhotoPresetChange('couple');
    } else if (!enabled && photoPreset === 'couple') {
      handlePhotoPresetChange('bd-passport');
    }
  };

  // Shared helper: loads ready/AI photo(s) directly onto main preview & print sheet (no modal popup)
  const loadPhotosDirectlyToSheet = (
    newItems: StudioPhotoItem[],
    options?: { forcePreset?: PhotoPresetType; replaceSheetWithLatest?: boolean }
  ) => {
    if (newItems.length === 0) return;

    const targetPreset = options?.forcePreset ?? photoPreset;
    const effW = targetPreset === 'custom' ? customPhotoWidth : PHOTO_PRESETS[targetPreset].width;
    const effH = targetPreset === 'custom' ? customPhotoHeight : PHOTO_PRESETS[targetPreset].height;
    const nextLayout: LayoutMode =
      options?.forcePreset === 'couple' &&
      (layoutMode === 'full-grid-stamp' || layoutMode === 'combo-passport-stamp')
        ? 'top-5'
        : layoutMode;

    if (targetPreset !== photoPreset) {
      setPhotoPreset(targetPreset);
    }
    if (nextLayout !== layoutMode) {
      setLayoutMode(nextLayout);
    }

    const existingBefore = photos;
    const combined = [...existingBefore, ...newItems];
    setPhotos(combined);
    setActivePhotoIndex(existingBefore.length);

    if (
      options?.replaceSheetWithLatest ||
      existingBefore.length === 0 ||
      placedItems.length === 0
    ) {
      const newPlaced = generateDefaultPlacedItems({
        paper: currentPaper,
        orientation,
        margins,
        photoPreset: targetPreset,
        customPhotoWidth: effW,
        customPhotoHeight: effH,
        layoutMode: nextLayout,
        manualCount,
        photos: options?.replaceSheetWithLatest ? newItems : combined,
        activePhotoIndex: 0,
      });
      setPlacedItems(newPlaced);
    } else {
      let updatedPlaced = [...placedItems];
      for (const newPhoto of newItems) {
        updatedPlaced = addPhotoToSheet({
          existingItems: updatedPlaced,
          photoId: newPhoto.id,
          preset: targetPreset,
          paper: currentPaper,
          orientation,
          margins,
          customWidth: effW,
          customHeight: effH,
        });
      }
      setPlacedItems(updatedPlaced);
    }
    setSelectedItemId(null);
  };

  // Rebuild placedItems cleanly from per-photo Passport & Stamp copy allocations
  const syncPlacedItemsFromAllocations = (
    targetPhotos: StudioPhotoItem[],
    allocationsMap: Record<string, PhotoCopyAllocation>,
    targetPreset: PhotoPresetType = photoPreset
  ) => {
    if (targetPhotos.length === 0) {
      setPlacedItems([]);
      return;
    }

    const passW =
      targetPreset === 'bd-stamp'
        ? 35
        : targetPreset === 'custom'
        ? customPhotoWidth
        : PHOTO_PRESETS[targetPreset]?.width || 35;
    const passH =
      targetPreset === 'bd-stamp'
        ? 45
        : targetPreset === 'custom'
        ? customPhotoHeight
        : PHOTO_PRESETS[targetPreset]?.height || 45;
    const passPreset: PhotoPresetType = targetPreset === 'bd-stamp' ? 'bd-passport' : targetPreset;

    const rawItems: PlacedSheetItem[] = [];
    const stampW = 20;
    const stampH = 25;
    const photoPageMap = new Map<string, number>();
    for (const item of placedItems) {
      if (!photoPageMap.has(item.photoId)) {
        photoPageMap.set(item.photoId, item.pageIndex ?? 0);
      }
    }

    for (const p of targetPhotos) {
      const targetPage = photoPageMap.get(p.id) ?? 0;
      const alloc = allocationsMap[p.id] || {
        sizeMode: targetPreset === 'bd-stamp' ? 'stamp' : 'passport',
        passportCount: targetPreset === 'bd-stamp' ? 0 : 4,
        stampCount: targetPreset === 'bd-stamp' ? 8 : 0,
      };
      const passCount = alloc.sizeMode === 'stamp' ? 0 : Math.max(0, alloc.passportCount);
      const stampCount = alloc.sizeMode === 'passport' ? 0 : Math.max(0, alloc.stampCount);

      for (let i = 0; i < passCount; i++) {
        rawItems.push({
          id: `placed-p-${p.id}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          photoId: p.id,
          x: 0,
          y: 0,
          width: passW,
          height: passH,
          preset: passPreset,
          pageIndex: targetPage,
        });
      }
      for (let i = 0; i < stampCount; i++) {
        rawItems.push({
          id: `placed-s-${p.id}-${i}-${Math.random().toString(36).slice(2, 6)}`,
          photoId: p.id,
          x: 0,
          y: 0,
          width: stampW,
          height: stampH,
          preset: 'bd-stamp',
          pageIndex: targetPage,
        });
      }
    }

    const aligned = autoAlignPlacedItems(rawItems, currentPaper, orientation, margins);
    setPlacedItems(aligned);
  };

  const handleUpdatePhotoAllocation = (photoId: string, next: PhotoCopyAllocation) => {
    const nextMap = { ...photoAllocations, [photoId]: next };
    setPhotoAllocations(nextMap);
    syncPlacedItemsFromAllocations(photos, nextMap);
  };

  const dataUrlToFile = async (dataUrl: string, fileName = 'photo.jpg'): Promise<File> => {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    return new File([blob], fileName, { type: blob.type || 'image/jpeg' });
  };

  const fileToDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target?.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

  const buildDefaultPhotoAlloc = (targetPreset: PhotoPresetType): PhotoCopyAllocation => {
    if (targetPreset === 'bd-stamp') {
      return {
        sizeMode: 'stamp',
        passportCount: 0,
        stampCount: Math.max(1, defaultPhotoAlloc.stampCount || defaultPhotoAlloc.passportCount || 4),
      };
    }
    if (targetPreset === 'couple' && defaultPhotoAlloc.sizeMode === 'stamp') {
      return {
        sizeMode: 'passport',
        passportCount: Math.max(1, defaultPhotoAlloc.passportCount || 4),
        stampCount: 0,
      };
    }
    return { ...defaultPhotoAlloc };
  };

  const dataUrlToPngBlob = (src: string): Promise<Blob> =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || 350;
        canvas.height = img.naturalHeight || 450;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0);
        canvas.toBlob((blob) => {
          if (blob) resolve(blob);
          else reject(new Error('Failed to create PNG blob'));
        }, 'image/png');
      };
      img.onerror = () => reject(new Error('Failed to decode image'));
      img.src = src;
    });

  const imageUrlToFile = async (url: string, fileName = 'pasted-photo.png'): Promise<File | null> => {
    const cleanUrl = url.trim();
    if (!cleanUrl) return null;
    if (cleanUrl.startsWith('data:image/')) {
      try {
        return await dataUrlToFile(cleanUrl, fileName);
      } catch {
        return null;
      }
    }
    if (/^https?:\/\//i.test(cleanUrl)) {
      try {
        const res = await fetch(cleanUrl, { mode: 'cors' });
        if (res.ok) {
          const blob = await res.blob();
          if (blob.type.startsWith('image/')) {
            const ext = blob.type.includes('jpeg') ? 'jpg' : 'png';
            return new File([blob], fileName.replace(/\.\w+$/, `.${ext}`), { type: blob.type });
          }
        }
      } catch {
        // fallback below via Image + canvas
      }
      try {
        const blob = await dataUrlToPngBlob(cleanUrl);
        return new File([blob], fileName, { type: 'image/png' });
      } catch {
        return null;
      }
    }
    return null;
  };

  const extractImagesFromDataTransfer = async (dt: DataTransfer | null): Promise<File[]> => {
    if (!dt) return [];
    const collected: File[] = [];
    const seenKeys = new Set<string>();

    const pushIfImage = (file: File | null | undefined, idxHint = 0) => {
      if (!file) return;
      const isImgMime = file.type.startsWith('image/');
      const isImgExt = /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(file.name || '');
      if (!isImgMime && !isImgExt) return;
      const normalized = file.name
        ? file
        : new File([file], `pasted-image-${Date.now()}-${idxHint}.png`, {
            type: file.type || 'image/png',
          });
      const key = `${normalized.name}-${normalized.size}-${normalized.type}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        collected.push(normalized);
      }
    };

    if (dt.files && dt.files.length > 0) {
      Array.from(dt.files).forEach((f, idx) => pushIfImage(f, idx));
    }
    if (dt.items && dt.items.length > 0) {
      for (let i = 0; i < dt.items.length; i++) {
        const item = dt.items[i];
        if (item.kind === 'file') {
          pushIfImage(item.getAsFile(), i);
        }
      }
    }

    if (collected.length > 0) return collected;

    // Fallback: HTML <img> tag or direct image URL / data URL copied from another webpage
    const html = dt.getData('text/html') || '';
    const imgMatch = html.match(/<img[^>]+src=["']([^"']+)["']/i);
    if (imgMatch && imgMatch[1]) {
      const f = await imageUrlToFile(imgMatch[1], `pasted-web-${Date.now()}.png`);
      if (f) collected.push(f);
    }

    if (collected.length === 0) {
      const text = dt.getData('text/plain') || '';
      if (text.trim().startsWith('data:image/') || /^https?:\/\/.+\.(png|jpe?g|webp|gif|bmp)/i.test(text.trim())) {
        const f = await imageUrlToFile(text.trim(), `pasted-url-${Date.now()}.png`);
        if (f) collected.push(f);
      }
    }

    return collected;
  };

  const extractImagesFromDataTransferRef = useRef(extractImagesFromDataTransfer);
  extractImagesFromDataTransferRef.current = extractImagesFromDataTransfer;

  const handleCopyPassportPhoto = async (photoSrc?: string, fileName?: string) => {
    const selectedPlaced = selectedItemId
      ? passportItems.find((p) => p.id === selectedItemId)
      : undefined;
    const activeStudio = photos[activePhotoIndex] || photos[0];
    const targetSrc =
      photoSrc ||
      selectedPlaced?.photo.processedSrc ||
      selectedPlaced?.photo.originalSrc ||
      activeStudio?.processedSrc ||
      activeStudio?.originalSrc;
    const targetName = fileName || selectedPlaced?.photo.fileName || activeStudio?.fileName || 'passport-photo.png';

    if (!targetSrc) {
      showClipboardNotice(
        'info',
        lang === 'bn' ? 'কপি করার জন্য আগে একটি ছবি নির্বাচন করুন।' : 'Select or upload a photo first to copy.'
      );
      return;
    }

    const copiedAt = Date.now();
    windowBlurredSinceCopyRef.current = false;
    const copiedPayload = {
      src: targetSrc,
      fileName: targetName,
      copiedAt,
      osClipboardSynced: false,
      source: 'passport' as const,
      preserveFullCrop: false,
    };
    setCopiedPassportPhoto(copiedPayload);
    copiedPassportPhotoRef.current = copiedPayload;

    try {
      if (navigator.clipboard && typeof ClipboardItem !== 'undefined') {
        const pngBlob = await dataUrlToPngBlob(targetSrc);
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
        const syncedPayload = { ...copiedPayload, osClipboardSynced: true };
        setCopiedPassportPhoto(syncedPayload);
        copiedPassportPhotoRef.current = syncedPayload;
      }
    } catch {
      // Browser may restrict ClipboardItem write in iframes; internal copy buffer still works cleanly
    }

    showClipboardNotice(
      'success',
      lang === 'bn'
        ? 'ছবি কপি হয়েছে — পেজে রাইট ক্লিক করে Paste বা Ctrl+V চাপুন'
        : 'Photo copied — right-click Paste or press Ctrl+V'
    );
  };

  const universalCopyImage = async (
    src: string,
    fileName = 'studio-copy.png',
    source:
      | 'custom'
      | 'passport'
      | 'photo-editor'
      | 'bg-remover'
      | 'photoprint'
      | 'nid'
      | 'lamination'
      | 'document'
      | 'cv'
      | 'readydocs' = 'passport',
    preserveFullCrop = true
  ) => {
    if (!src) return;
    const copiedAt = Date.now();
    windowBlurredSinceCopyRef.current = false;
    const payload = {
      src,
      fileName,
      copiedAt,
      osClipboardSynced: false,
      source,
      preserveFullCrop,
    };
    setCopiedPassportPhoto(payload);
    copiedPassportPhotoRef.current = payload;

    try {
      if (navigator.clipboard && typeof ClipboardItem !== 'undefined') {
        const pngBlob = await dataUrlToPngBlob(src);
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
        const syncedPayload = { ...payload, osClipboardSynced: true };
        setCopiedPassportPhoto(syncedPayload);
        copiedPassportPhotoRef.current = syncedPayload;
      }
    } catch {
      // Browser may restrict ClipboardItem write in iframes; internal clipboard buffer still works cleanly
    }

    showClipboardNotice(
      'success',
      lang === 'bn'
        ? 'কপি হয়েছে — যেকোনো স্টুডিওতে গিয়ে পেস্ট (Ctrl+V) করুন'
        : 'Copied — switch to any studio and paste (Ctrl+V)'
    );
  };

  const universalReadClipboardImage = async (): Promise<{ src: string; fileName?: string } | null> => {
    if (!windowBlurredSinceCopyRef.current && copiedPassportPhotoRef.current?.src) {
      return {
        src: copiedPassportPhotoRef.current.src,
        fileName: copiedPassportPhotoRef.current.fileName,
      };
    }
    try {
      if (navigator.clipboard && typeof navigator.clipboard.read === 'function') {
        const items = await navigator.clipboard.read();
        for (const item of items) {
          const imgType = item.types.find((tp) => tp.startsWith('image/'));
          if (imgType) {
            const blob = await item.getType(imgType);
            const src = await fileToDataUrl(
              new File([blob], `clipboard-${Date.now()}.png`, { type: imgType })
            );
            return { src, fileName: `clipboard-${Date.now()}.png` };
          }
        }
      }
    } catch {
      // Fallback to in-app clipboard
    }
    if (copiedPassportPhotoRef.current?.src) {
      return {
        src: copiedPassportPhotoRef.current.src,
        fileName: copiedPassportPhotoRef.current.fileName,
      };
    }
    return null;
  };

  const handleCopyExportNodeAsImage = async (
    nodeId: string,
    fileName: string,
    source: 'cv' | 'readydocs'
  ) => {
    const node = document.getElementById(nodeId);
    if (!node) return;
    try {
      const dataUrl = await toPng(node, {
        cacheBust: true,
        pixelRatio: 2,
        backgroundColor: '#ffffff',
      });
      await universalCopyImage(dataUrl, fileName, source, true);
    } catch {
      showClipboardNotice(
        'error',
        lang === 'bn' ? 'পেজটি কপি করা যায়নি' : 'Could not copy page image'
      );
    }
  };

  const handleCopyPassportPhotoRef = useRef(handleCopyPassportPhoto);
  handleCopyPassportPhotoRef.current = handleCopyPassportPhoto;

  const handlePastePassportImages = async (
    target: 'direct' | 'auto-studio' = 'direct',
    explicitFiles?: File[],
    targetPageIndex?: number
  ) => {
    const routeFiles = async (filesToLoad: File[], preserveFullCrop = false) => {
      if (target === 'auto-studio') {
        await handleSmartUploadFiles(filesToLoad);
      } else {
        await handleDirectUploadFiles(filesToLoad, targetPageIndex, { preserveFullCrop });
      }
      showClipboardNotice(
        'success',
        lang === 'bn'
          ? `${filesToLoad.length}টি ছবি পেস্ট করে শীটে বসানো হয়েছে`
          : `Pasted ${filesToLoad.length} photo(s) onto the workspace`
      );
    };

    if (explicitFiles && explicitFiles.length > 0) {
      await routeFiles(explicitFiles, false);
      return;
    }

    // Prefer fresh in-app copied image from any studio when user hasn't left the app
    if (
      !windowBlurredSinceCopyRef.current &&
      copiedPassportPhotoRef.current?.src &&
      (copiedPassportPhotoRef.current.source !== 'passport' || !copiedPassportPhotoRef.current.osClipboardSynced)
    ) {
      const f = await dataUrlToFile(
        copiedPassportPhotoRef.current.src,
        copiedPassportPhotoRef.current.fileName || `pasted-copy-${Date.now()}.png`
      );
      await routeFiles([f], Boolean(copiedPassportPhotoRef.current.preserveFullCrop));
      return;
    }

    const extractedFromOs: File[] = [];
    let readDenied = false;

    try {
      if (navigator.clipboard && typeof navigator.clipboard.read === 'function') {
        const clipItems = await navigator.clipboard.read();
        for (let i = 0; i < clipItems.length; i++) {
          const item = clipItems[i];
          const imageMime = item.types.find((tp) => tp.startsWith('image/'));
          if (imageMime) {
            const blob = await item.getType(imageMime);
            const ext = imageMime.includes('jpeg') ? 'jpg' : 'png';
            extractedFromOs.push(
              new File([blob], `clipboard-photo-${Date.now()}-${i}.${ext}`, { type: imageMime })
            );
          } else if (item.types.includes('text/html')) {
            const htmlBlob = await item.getType('text/html');
            const htmlText = await htmlBlob.text();
            const match = htmlText.match(/<img[^>]+src=["']([^"']+)["']/i);
            if (match && match[1]) {
              const f = await imageUrlToFile(match[1], `clipboard-web-${Date.now()}.png`);
              if (f) extractedFromOs.push(f);
            }
          }
        }
      }
    } catch {
      readDenied = true;
    }

    if (extractedFromOs.length === 0 && !readDenied) {
      try {
        if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
          const text = (await navigator.clipboard.readText())?.trim();
          if (text && (text.startsWith('data:image/') || /^https?:\/\/.+/i.test(text))) {
            const f = await imageUrlToFile(text, `clipboard-url-${Date.now()}.png`);
            if (f) extractedFromOs.push(f);
          }
        }
      } catch {
        readDenied = true;
      }
    }

    if (extractedFromOs.length > 0) {
      await routeFiles(extractedFromOs, false);
      return;
    }

    if (copiedPassportPhotoRef.current?.src) {
      const f = await dataUrlToFile(
        copiedPassportPhotoRef.current.src,
        copiedPassportPhotoRef.current.fileName || `pasted-copy-${Date.now()}.png`
      );
      await routeFiles([f], Boolean(copiedPassportPhotoRef.current.preserveFullCrop));
      return;
    }

    showClipboardNotice(
      'info',
      lang === 'bn'
        ? 'অন্য জায়গা থেকে কপি করা ছবি বসাতে পেজে Ctrl+V (অথবা Cmd+V) চাপুন, অথবা ছবি ড্র্যাগ করে এখানে ছাড়ুন'
        : 'Press Ctrl+V (or Cmd+V) to paste from your clipboard, or drag & drop an image onto the page'
    );
  };

  const handlePastePassportImagesRef = useRef(handlePastePassportImages);
  handlePastePassportImagesRef.current = handlePastePassportImages;

  // Direct Upload -> No editing, no crop modal, no BG removal; place directly on Print Sheet (supports targetPageIndex)
  const handleDirectUploadFiles = async (
    files: File[],
    targetPageIndex?: number,
    opts?: { preserveFullCrop?: boolean }
  ) => {
    if (!files || files.length === 0) return;

    const targetPage = Math.max(0, targetPageIndex ?? activePassportPageIndex);
    setAiError(null);
    setIsUploading(true);

    try {
      const newlyCreated: StudioPhotoItem[] = [];
      for (const file of files) {
        const rawDataUrl = await fileToDataUrl(file);
        const dims = await getImageDimensions(rawDataUrl);
        const id = `direct-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

        newlyCreated.push({
          id,
          rawOriginalSrc: rawDataUrl,
          originalSrc: rawDataUrl,
          enhancedSrc: rawDataUrl,
          unenhancedSrc: rawDataUrl,
          processedSrc: rawDataUrl,
          useEnhanced: false,
          needsReprocess: false,
          fileName: file.name,
          fileSizeBytes: file.size,
          dimensionsLabel: `${dims.width}×${dims.height}`,
          type: 'individual',
          preserveFullCrop: Boolean(opts?.preserveFullCrop),
          adjustments: { ...DEFAULT_ADJUSTMENTS, backgroundMode: 'original' },
        });
      }

      if (newlyCreated.length > 0) {
        const targetPreset: PhotoPresetType = photoPreset;
        const nextPhotos = [...photos, ...newlyCreated];
        const nextAllocs = { ...photoAllocations };
        for (const item of newlyCreated) {
          nextAllocs[item.id] = buildDefaultPhotoAlloc(targetPreset);
        }
        setPhotos(nextPhotos);
        setPhotoAllocations(nextAllocs);
        setActivePhotoIndex(photos.length);
        setPassportStageView('sheet');
        setMobileTab('preview');
        setActivePassportPageIndex(targetPage);
        if (targetPage >= passportPageCount) {
          setPassportPageCount(targetPage + 1);
        }

        const passW =
          targetPreset === 'bd-stamp'
            ? 35
            : targetPreset === 'custom'
            ? customPhotoWidth
            : PHOTO_PRESETS[targetPreset]?.width || 35;
        const passH =
          targetPreset === 'bd-stamp'
            ? 45
            : targetPreset === 'custom'
            ? customPhotoHeight
            : PHOTO_PRESETS[targetPreset]?.height || 45;
        const passPreset: PhotoPresetType = targetPreset === 'bd-stamp' ? 'bd-passport' : targetPreset;

        const baseExisting: PlacedSheetItem[] =
          placedItems.length > 0
            ? placedItems
            : passportItems.map((p) => ({
                id: p.id,
                photoId: p.photoId,
                x: p.x,
                y: p.y,
                width: p.width,
                height: p.height,
                preset: p.preset || targetPreset,
                customPositioned: p.customPositioned,
                pageIndex: p.pageIndex ?? 0,
              }));

        const otherPagesItems = baseExisting.filter((i) => (i.pageIndex ?? 0) !== targetPage);
        const samePageItems = baseExisting.filter((i) => (i.pageIndex ?? 0) === targetPage);
        const newPageItems: PlacedSheetItem[] = [];

        for (const p of newlyCreated) {
          const alloc = nextAllocs[p.id];
          const passCount = alloc.sizeMode === 'stamp' ? 0 : Math.max(0, alloc.passportCount);
          const stampCount = alloc.sizeMode === 'passport' ? 0 : Math.max(0, alloc.stampCount);

          for (let i = 0; i < passCount; i++) {
            newPageItems.push({
              id: `placed-p-${p.id}-${i}-${Math.random().toString(36).slice(2, 6)}`,
              photoId: p.id,
              x: 0,
              y: 0,
              width: passW,
              height: passH,
              preset: passPreset,
              pageIndex: targetPage,
            });
          }
          for (let i = 0; i < stampCount; i++) {
            newPageItems.push({
              id: `placed-s-${p.id}-${i}-${Math.random().toString(36).slice(2, 6)}`,
              photoId: p.id,
              x: 0,
              y: 0,
              width: 20,
              height: 25,
              preset: 'bd-stamp',
              pageIndex: targetPage,
            });
          }
        }

        const alignedTargetPage = autoAlignPlacedItems(
          [...samePageItems, ...newPageItems],
          currentPaper,
          orientation,
          margins
        );
        setPlacedItems([...otherPagesItems, ...alignedTargetPage]);
      }
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
          ? 'ছবি লোড করতে সমস্যা হয়েছে। অনুগ্রহ করে সঠিক JPG বা PNG ছবি দিন।'
          : 'Could not load the photo. Please choose a valid JPG or PNG image.'
      );
    } finally {
      setIsUploading(false);
    }
  };

  // Stage a single portrait to open Straighten & Crop Photo FIRST before any background removal
  const stageFileForAutoStudioCrop = async (file: File, remainingFiles: File[] = []) => {
    try {
      setAiError(null);
      const rawDataUrl = await fileToDataUrl(file);
      const dims = await getImageDimensions(rawDataUrl);
      setPendingAutoStudioCrop({
        rawDataUrl,
        fileName: file.name || 'portrait.jpg',
        fileSizeBytes: file.size,
        dimensionsLabel: `${dims.width}×${dims.height}`,
        remainingFiles,
      });
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
          ? 'ছবি খোলা যায়নি। অনুগ্রহ করে সঠিক JPG বা PNG ছবি দিন।'
          : 'Could not open image. Please choose a valid JPG or PNG image.'
      );
    }
  };

  // Smart Unified Upload Pipeline (Couple direct processing + Single crop-first Auto Studio flow)
  const handleSmartUploadFiles = async (files: File[]) => {
    if (!files || files.length === 0) return;

    if (coupleUploadMode && files.length < 2) {
      setAiError(
        lang === 'bn'
          ? 'কাপল মোডের জন্য ২টি ছবি (ছেলে বামে + মেয়ে ডানে) সিলেক্ট করুন।'
          : 'Please select 2 photos together (Boy Left + Girl Right) for Couple Mode.'
      );
      return;
    }

    setAiError(null);

    // Single Mode: open Straighten & Crop Photo FIRST before running background removal
    if (!coupleUploadMode) {
      await stageFileForAutoStudioCrop(files[0], files.slice(1));
      return;
    }

    setPassportStageView('inspector');
    setMobileTab('preview');

    // Couple Mode flow
    setIsAiGenerating(true);
    setAiProgress(5);
    setAiStatusText(lang === 'bn' ? 'কাপল ছবি প্রস্তুত হচ্ছে...' : 'Preparing Couple portrait...');
    try {
      const result = await generateFreeAiCouplePassport(
        files[0],
        files[1],
        selectedBgPreset,
        (update) => {
          setAiProgress(update.percent);
          setAiStatusText(lang === 'bn' ? update.labelBn : update.labelEn);
        },
        {
          customBgColor,
          enableStudioEnhance: autoStudioEnhance,
          enhanceIntensity,
        }
      );

      const targetPreset: PhotoPresetType = 'couple';
      const printReadyUrl = await rotateDataUrl90IfLandscape(result.studioDataUrl);
      const dims = await getImageDimensions(result.studioDataUrl);
      const id = `ai-couple-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

      const coupleItem: StudioPhotoItem = {
        id,
        rawOriginalSrc: result.studioDataUrl,
        originalSrc: result.studioDataUrl,
        enhancedSrc: result.studioDataUrl,
        unenhancedSrc: result.studioDataUrl,
        processedSrc: printReadyUrl,
        cutoutSrc: result.cutoutDataUrl,
        useEnhanced: autoStudioEnhance,
        clarityBaseline: autoStudioEnhance ? { sharpness: 100, smoothness: 100 } : undefined,
        aiBgPreset: selectedBgPreset,
        customBgColor,
        enhanceIntensity,
        fileName: `${files[0].name} + ${files[1].name}`,
        fileSizeBytes: files[0].size + files[1].size,
        dimensionsLabel: `${dims.width}×${dims.height}`,
        type: 'couple',
        label: lang === 'bn' ? 'কাপল পাসপোর্ট' : 'Couple Passport',
        adjustments: {
          ...DEFAULT_ADJUSTMENTS,
          sharpness: autoStudioEnhance ? 100 : 0,
          smoothness: autoStudioEnhance ? 100 : 0,
          backgroundMode: selectedBgPreset === 'white' ? 'white' : 'sky-blue',
        },
      };

      setPhotoPreset(targetPreset);
      const nextPhotos = [...photos, coupleItem];
      const nextAllocs = { ...photoAllocations, [id]: buildDefaultPhotoAlloc(targetPreset) };
      setPhotos(nextPhotos);
      setPhotoAllocations(nextAllocs);
      setActivePhotoIndex(nextPhotos.length - 1);
      syncPlacedItemsFromAllocations(nextPhotos, nextAllocs, targetPreset);
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
          ? 'কাপল ছবি প্রসেস করতে সমস্যা হয়েছে।'
          : 'Could not process couple photos.'
      );
    } finally {
      setIsAiGenerating(false);
      setAiProgress(0);
      setAiStatusText('');
    }
  };

  // Run or Re-run offline background removal on an existing photo (preserving clean original/crop)
  const handleRunAutoBgRemoveOnPhoto = async (
    photoIndex: number,
    bgPresetOverride?: StudioBackdropPreset,
    customHexOverride?: string,
    sourceDataUrlOverride?: string,
    preserveExactCropOverride?: boolean
  ) => {
    const target = photos[photoIndex];
    if (!target) return;

    const useBg = bgPresetOverride ?? selectedBgPreset;
    const useHex = customHexOverride ?? customBgColor;
    const sourceUrl = sourceDataUrlOverride || target.originalSrc || target.rawOriginalSrc;
    if (!sourceUrl) return;

    const preserveCrop =
      preserveExactCropOverride !== undefined
        ? preserveExactCropOverride
        : Boolean(target.isUserCropped || target.adjustments.crop);

    setAiError(null);
    setPassportStageView('inspector');
    setIsAiGenerating(true);
    setAiProgress(8);
    setAiStatusText(
      lang === 'bn' ? 'অফলাইন ব্যাকগ্রাউন্ড রিমুভ হচ্ছে...' : 'Removing background offline...'
    );

    try {
      if (!autoBgRemove) {
        // User toggled Auto BG off and clicked Re-process -> restore clean cropped/original portrait
        const unenhanced = sourceUrl;
        const enhanced = autoStudioEnhance
          ? await enhanceStudioPortrait4k(sourceUrl, enhanceIntensity)
          : sourceUrl;
        const activeSrc = autoStudioEnhance ? enhanced : unenhanced;
        setPhotos((prev) =>
          prev.map((p, idx) =>
            idx === photoIndex
              ? {
                  ...p,
                  enhancedSrc: enhanced,
                  unenhancedSrc: unenhanced,
                  processedSrc: activeSrc,
                  cutoutSrc: undefined,
                  useEnhanced: autoStudioEnhance,
                  clarityBaseline: autoStudioEnhance
                    ? { sharpness: 100, smoothness: 100 }
                    : undefined,
                  needsReprocess: false,
                  adjustments: {
                    ...p.adjustments,
                    rotation: 0,
                    crop: null,
                    sharpness: autoStudioEnhance ? 100 : 0,
                    smoothness: autoStudioEnhance ? 100 : 0,
                    backgroundMode: 'original',
                  },
                }
              : p
          )
        );
        return;
      }

      const file = await dataUrlToFile(sourceUrl, target.fileName || 'portrait.jpg');
      const result = await generateFreeAiSinglePassport(
        file,
        useBg,
        (update) => {
          setAiProgress(update.percent);
          setAiStatusText(lang === 'bn' ? update.labelBn : update.labelEn);
        },
        {
          customBgColor: useHex,
          enableStudioEnhance: autoStudioEnhance,
          enhanceIntensity,
          preserveExactCrop: preserveCrop,
        }
      );

      const useEnh = autoStudioEnhance;
      const unenhanced = result.unenhancedDataUrl || sourceUrl;
      const activeSrc = useEnh ? result.studioDataUrl : unenhanced;

      setPhotos((prev) =>
        prev.map((p, idx) =>
          idx === photoIndex
            ? {
                ...p,
                enhancedSrc: result.studioDataUrl,
                unenhancedSrc: unenhanced,
                processedSrc: activeSrc,
                cutoutSrc: result.cutoutDataUrl,
                useEnhanced: useEnh,
                clarityBaseline: useEnh
                  ? { sharpness: 100, smoothness: 100 }
                  : undefined,
                aiBgPreset: useBg,
                customBgColor: useHex,
                enhanceIntensity,
                needsReprocess: false,
                adjustments: {
                  ...p.adjustments,
                  rotation: 0,
                  crop: null,
                  sharpness: useEnh ? 100 : 0,
                  smoothness: useEnh ? 100 : 0,
                  backgroundMode: useBg === 'white' ? 'white' : 'sky-blue',
                },
              }
            : p
        )
      );
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
          ? 'ব্যাকগ্রাউন্ড রিমুভ করা যায়নি।'
          : 'Background removal failed.'
      );
    } finally {
      setIsAiGenerating(false);
      setAiProgress(0);
      setAiStatusText('');
    }
  };

  // Instant Studio Backdrop Swatch Click (White / Blue / Soft Blue / Custom Hex)
  const handleSelectBackdrop = async (
    bgPreset: StudioBackdropPreset,
    customHex?: string
  ) => {
    setSelectedBgPreset(bgPreset);
    const nextHex = customHex ?? customBgColor;
    if (customHex) setCustomBgColor(customHex);

    const target = photos[activePhotoIndex];
    if (!target) return;

    if (!target.cutoutSrc) {
      if (autoBgRemove) {
        await handleRunAutoBgRemoveOnPhoto(activePhotoIndex, bgPreset, nextHex);
      }
      return;
    }

    try {
      const compositedUpright = await compositeCutoutWithBackdrop(
        target.cutoutSrc,
        bgPreset,
        nextHex
      );
      const shouldRotateCouple = target.type === 'couple' || photoPreset === 'couple';
      const printReadyUrl = shouldRotateCouple
        ? await rotateDataUrl90IfLandscape(compositedUpright)
        : compositedUpright;

      setPhotos((prev) =>
        prev.map((p, idx) =>
          idx === activePhotoIndex
            ? {
                ...p,
                enhancedSrc: compositedUpright,
                processedSrc: printReadyUrl,
                aiBgPreset: bgPreset,
                customBgColor: nextHex,
                needsReprocess: false,
                adjustments: {
                  ...p.adjustments,
                  backgroundMode:
                    bgPreset === 'white'
                      ? 'white'
                      : bgPreset === 'custom'
                      ? 'custom'
                      : 'sky-blue',
                  customBgColor: nextHex,
                },
              }
            : p
        )
      );
    } catch (err) {
      console.error('Backdrop switch failed:', err);
    }
  };

  // Webcam Snapshot -> Opens Straighten & Crop first in single mode before running BG removal
  const handleWebcamCapture = async (file: File) => {
    setIsWebcamOpen(false);
    if (!coupleUploadMode) {
      await stageFileForAutoStudioCrop(file, []);
      return;
    }

    const rawDataUrl = await fileToDataUrl(file);
    const dims = await getImageDimensions(rawDataUrl);
    const id = `cam-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    const stagedPhoto: StudioPhotoItem = {
      id,
      rawOriginalSrc: rawDataUrl,
      originalSrc: rawDataUrl,
      enhancedSrc: rawDataUrl,
      unenhancedSrc: rawDataUrl,
      processedSrc: rawDataUrl,
      useEnhanced: autoStudioEnhance,
      needsReprocess: false,
      fileName: file.name || 'webcam-capture.jpg',
      fileSizeBytes: file.size,
      dimensionsLabel: `${dims.width}×${dims.height}`,
      type: 'individual',
      adjustments: { ...DEFAULT_ADJUSTMENTS, backgroundMode: 'original' },
    };

    const newIndex = photos.length;
    const nextPhotos = [...photos, stagedPhoto];
    const nextAllocs = {
      ...photoAllocations,
      [id]: buildDefaultPhotoAlloc(photoPreset),
    };

    setPhotos(nextPhotos);
    setPhotoAllocations(nextAllocs);
    setActivePhotoIndex(newIndex);
    setPassportStageView('inspector');
    setMobileTab('preview');
    syncPlacedItemsFromAllocations(nextPhotos, nextAllocs);
  };

  // Confirm Crop & Straighten -> Processes pending Auto Studio upload OR updates an existing photo
  const handleConfirmCropAndStraighten = async (
    croppedDataUrl: string,
    crop: CropRect | null,
    angle: number
  ) => {
    // Path A: Initial crop-first upload/webcam snapshot in Auto Studio Passport
    if (pendingAutoStudioCrop) {
      const pending = pendingAutoStudioCrop;
      setPendingAutoStudioCrop(null);
      setAiError(null);
      setPassportStageView('inspector');
      setMobileTab('preview');

      const targetPreset: PhotoPresetType = photoPreset;
      const croppedDims = await getImageDimensions(croppedDataUrl);
      const id = `photo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      let createdItem: StudioPhotoItem | null = null;

      if (autoBgRemove) {
        setIsAiGenerating(true);
        setAiProgress(8);
        setAiStatusText(
          lang === 'bn'
            ? 'মুখ ও শরীর আলাদা করে ব্যাকগ্রাউন্ড বদলানো হচ্ছে...'
            : 'Cutting out face & body cleanly...'
        );
      } else {
        setIsUploading(true);
      }

      try {
        if (autoBgRemove) {
          const croppedFile = await dataUrlToFile(
            croppedDataUrl,
            pending.fileName || 'portrait.jpg'
          );
          const result = await generateFreeAiSinglePassport(
            croppedFile,
            selectedBgPreset,
            (update) => {
              setAiProgress(update.percent);
              setAiStatusText(lang === 'bn' ? update.labelBn : update.labelEn);
            },
            {
              customBgColor,
              enableStudioEnhance: autoStudioEnhance,
              enhanceIntensity,
              preserveExactCrop: true,
            }
          );

          const unenhanced = result.unenhancedDataUrl || croppedDataUrl;
          const activeSrc = autoStudioEnhance ? result.studioDataUrl : unenhanced;

          createdItem = {
            id,
            rawOriginalSrc: pending.rawDataUrl,
            originalSrc: croppedDataUrl,
            enhancedSrc: result.studioDataUrl,
            unenhancedSrc: unenhanced,
            processedSrc: activeSrc,
            cutoutSrc: result.cutoutDataUrl,
            useEnhanced: autoStudioEnhance,
            isUserCropped: true,
            clarityBaseline: autoStudioEnhance
              ? { sharpness: 100, smoothness: 100 }
              : undefined,
            aiBgPreset: selectedBgPreset,
            customBgColor,
            enhanceIntensity,
            needsReprocess: false,
            fileName: pending.fileName,
            fileSizeBytes: pending.fileSizeBytes,
            dimensionsLabel: `${croppedDims.width}×${croppedDims.height}`,
            type: 'individual',
            adjustments: {
              ...DEFAULT_ADJUSTMENTS,
              crop: null,
              rotation: 0,
              sharpness: autoStudioEnhance ? 100 : 0,
              smoothness: autoStudioEnhance ? 100 : 0,
              backgroundMode: selectedBgPreset === 'white' ? 'white' : 'sky-blue',
            },
          };
        } else {
          const enhancedSrc = autoStudioEnhance
            ? await enhanceStudioPortrait4k(croppedDataUrl, enhanceIntensity)
            : croppedDataUrl;
          const activeSrc = autoStudioEnhance ? enhancedSrc : croppedDataUrl;

          createdItem = {
            id,
            rawOriginalSrc: pending.rawDataUrl,
            originalSrc: croppedDataUrl,
            enhancedSrc,
            unenhancedSrc: croppedDataUrl,
            processedSrc: activeSrc,
            useEnhanced: autoStudioEnhance,
            isUserCropped: true,
            clarityBaseline: autoStudioEnhance
              ? { sharpness: 100, smoothness: 100 }
              : undefined,
            enhanceIntensity,
            needsReprocess: false,
            fileName: pending.fileName,
            fileSizeBytes: pending.fileSizeBytes,
            dimensionsLabel: `${croppedDims.width}×${croppedDims.height}`,
            type: 'individual',
            adjustments: {
              ...DEFAULT_ADJUSTMENTS,
              crop: null,
              rotation: 0,
              sharpness: autoStudioEnhance ? 100 : 0,
              smoothness: autoStudioEnhance ? 100 : 0,
              backgroundMode: 'original',
            },
          };
        }

        if (createdItem) {
          const nextPhotos = [...photos, createdItem];
          const nextAllocs = {
            ...photoAllocations,
            [createdItem.id]: buildDefaultPhotoAlloc(targetPreset),
          };
          setPhotos(nextPhotos);
          setPhotoAllocations(nextAllocs);
          setActivePhotoIndex(nextPhotos.length - 1);
          syncPlacedItemsFromAllocations(nextPhotos, nextAllocs, targetPreset);
        }
      } catch (err) {
        setAiError(
          err instanceof Error
            ? err.message
            : lang === 'bn'
            ? 'ছবি প্রসেস করতে সমস্যা হয়েছে। অনুগ্রহ করে সঠিক JPG বা PNG ছবি দিন।'
            : 'Could not process the photo. Please choose a valid JPG or PNG image.'
        );
      } finally {
        setIsAiGenerating(false);
        setIsUploading(false);
        setAiProgress(0);
        setAiStatusText('');
      }

      if (pending.remainingFiles.length > 0) {
        await stageFileForAutoStudioCrop(
          pending.remainingFiles[0],
          pending.remainingFiles.slice(1)
        );
      }
      return;
    }

    // Path B: Re-cropping/straightening an existing photo in the studio list
    if (croppingPhotoIndex === null || !photos[croppingPhotoIndex]) return;
    const targetIdx = croppingPhotoIndex;
    setCroppingPhotoIndex(null);

    const dims = await getImageDimensions(croppedDataUrl);

    setPhotos((prev) =>
      prev.map((p, idx) =>
        idx === targetIdx
          ? {
              ...p,
              originalSrc: croppedDataUrl,
              enhancedSrc: croppedDataUrl,
              unenhancedSrc: croppedDataUrl,
              processedSrc: croppedDataUrl,
              cutoutSrc: undefined,
              isUserCropped: true,
              needsReprocess: false,
              dimensionsLabel: `${dims.width}×${dims.height}`,
              adjustments: {
                ...p.adjustments,
                crop: null,
                rotation: 0,
              },
            }
          : p
      )
    );

    if (autoBgRemove) {
      await handleRunAutoBgRemoveOnPhoto(
        targetIdx,
        selectedBgPreset,
        customBgColor,
        croppedDataUrl,
        true
      );
    } else if (autoStudioEnhance) {
      const enhanced = await enhanceStudioPortrait4k(croppedDataUrl, enhanceIntensity);
      setPhotos((prev) =>
        prev.map((p, idx) =>
          idx === targetIdx
            ? {
                ...p,
                enhancedSrc: enhanced,
                processedSrc: enhanced,
                useEnhanced: true,
                clarityBaseline: { sharpness: 100, smoothness: 100 },
                adjustments: {
                  ...p.adjustments,
                  crop: null,
                  rotation: 0,
                  sharpness: 100,
                  smoothness: 100,
                },
              }
            : p
        )
      );
    }
  };

  // Toggle "জবে কোন ছবি যাবে? এনহ্যান্স করা | এনহ্যান্স ছাড়া"
  const handleToggleUseEnhanced = (useEnhanced: boolean) => {
    setPhotos((prev) =>
      prev.map((p, idx) => {
        if (idx !== activePhotoIndex) return p;
        const nextSrc = useEnhanced
          ? p.enhancedSrc || p.originalSrc
          : p.unenhancedSrc || p.rawOriginalSrc || p.originalSrc;
        return {
          ...p,
          useEnhanced,
          processedSrc: nextSrc,
        };
      })
    );
  };

  const handleToggleAutoBgRemove = (enabled: boolean) => {
    setAutoBgRemove(enabled);
    if (photos[activePhotoIndex]) {
      setPhotos((prev) =>
        prev.map((p, idx) =>
          idx === activePhotoIndex ? { ...p, needsReprocess: true } : p
        )
      );
    }
  };

  const handleToggleAutoStudioEnhance = (enabled: boolean) => {
    setAutoStudioEnhance(enabled);
    if (photos[activePhotoIndex]) {
      handleToggleUseEnhanced(enabled);
    }
  };

  const handleChangeEnhanceIntensity = (nextIntensity: StudioEnhanceIntensity) => {
    setEnhanceIntensity(nextIntensity);
    const target = photos[activePhotoIndex];
    if (!target) return;
    setPhotos((prev) =>
      prev.map((p, idx) =>
        idx === activePhotoIndex ? { ...p, needsReprocess: true } : p
      )
    );
  };

  // Direct Upload Fallback (for PaperPreview empty sheet click-to-upload)
  const handleUploadPhotos = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    await handleDirectUploadFiles(Array.from(files), activePassportPageIndex);
  };

  // Remove photo from studio & sheet
  const handleRemovePhoto = (index: number) => {
    const target = photos[index];
    const nextPhotos = photos.filter((_, i) => i !== index);
    setPhotos(nextPhotos);
    if (target) {
      const nextAllocs = { ...photoAllocations };
      delete nextAllocs[target.id];
      setPhotoAllocations(nextAllocs);
      setPlacedItems((prev) => prev.filter((i) => i.photoId !== target.id));
    }
    if (activePhotoIndex >= nextPhotos.length) {
      setActivePhotoIndex(Math.max(0, nextPhotos.length - 1));
    }
  };

  const handleDuplicatePhoto = (index: number) => {
    const target = photos[index];
    if (!target) return;
    const newId = `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const duplicated: StudioPhotoItem = {
      ...target,
      id: newId,
    };
    const nextPhotos = [...photos, duplicated];
    const nextAllocs = {
      ...photoAllocations,
      [newId]: photoAllocations[target.id] || {
        sizeMode: 'passport',
        passportCount: 4,
        stampCount: 0,
      },
    };
    setPhotos(nextPhotos);
    setPhotoAllocations(nextAllocs);
    syncPlacedItemsFromAllocations(nextPhotos, nextAllocs);
  };

  // Helper to rebuild passport sheet whenever preset, custom size, margins, or paper changes
  const rebuildPassportSheet = (overrides?: {
    preset?: PhotoPresetType;
    customW?: number;
    customH?: number;
    paper?: { name: string; width: number; height: number };
    orient?: PaperOrientation;
    nextMargins?: MarginSettings;
    nextLayout?: LayoutMode;
  }) => {
    if (photos.length === 0) return;
    const usePreset = overrides?.preset ?? photoPreset;
    const useCustomW = overrides?.customW ?? customPhotoWidth;
    const useCustomH = overrides?.customH ?? customPhotoHeight;
    const usePaper = overrides?.paper ?? currentPaper;
    const useOrient = overrides?.orient ?? orientation;
    const useMargins = overrides?.nextMargins ?? margins;
    const useLayout = overrides?.nextLayout ?? layoutMode;
    const effW = usePreset === 'custom' ? useCustomW : PHOTO_PRESETS[usePreset].width;
    const effH = usePreset === 'custom' ? useCustomH : PHOTO_PRESETS[usePreset].height;

    const useLayoutChanged = Boolean(overrides?.nextLayout && overrides.nextLayout !== layoutMode);
    const usePresetExplicitlyChanged = Boolean(overrides?.preset);

    if (!useLayoutChanged && Object.keys(photoAllocations).length > 0) {
      const nextAllocs: Record<string, PhotoCopyAllocation> = { ...photoAllocations };
      const rawItems: PlacedSheetItem[] = [];
      const photoPageMap = new Map<string, number>();
      for (const item of placedItems) {
        if (!photoPageMap.has(item.photoId)) {
          photoPageMap.set(item.photoId, item.pageIndex ?? 0);
        }
      }

      for (const p of photos) {
        const targetPage = photoPageMap.get(p.id) ?? 0;
        let alloc = nextAllocs[p.id];
        if (!alloc) continue;

        if (usePresetExplicitlyChanged) {
          if (usePreset === 'bd-stamp') {
            alloc = {
              ...alloc,
              sizeMode: alloc.sizeMode === 'both' ? 'both' : 'stamp',
              stampCount: alloc.stampCount > 0 ? alloc.stampCount : Math.max(8, (alloc.passportCount || 4) * 2),
            };
          } else if (alloc.sizeMode === 'stamp') {
            alloc = {
              ...alloc,
              sizeMode: 'passport',
              passportCount: Math.max(1, alloc.passportCount || 4),
            };
          }
          nextAllocs[p.id] = alloc;
        }

        const passW = usePreset === 'bd-stamp' ? 35 : effW;
        const passH = usePreset === 'bd-stamp' ? 45 : effH;
        const passPreset: PhotoPresetType = usePreset === 'bd-stamp' ? 'bd-passport' : usePreset;
        const pCount = alloc.sizeMode === 'stamp' ? 0 : Math.max(0, alloc.passportCount);
        const sCount = alloc.sizeMode === 'passport' ? 0 : Math.max(0, alloc.stampCount);
        for (let i = 0; i < pCount; i++) {
          rawItems.push({
            id: `placed-p-${p.id}-${i}-${Math.random().toString(36).slice(2, 6)}`,
            photoId: p.id,
            x: 0,
            y: 0,
            width: passW,
            height: passH,
            preset: passPreset,
            pageIndex: targetPage,
          });
        }
        for (let i = 0; i < sCount; i++) {
          rawItems.push({
            id: `placed-s-${p.id}-${i}-${Math.random().toString(36).slice(2, 6)}`,
            photoId: p.id,
            x: 0,
            y: 0,
            width: 20,
            height: 25,
            preset: 'bd-stamp',
            pageIndex: targetPage,
          });
        }
      }

      if (usePresetExplicitlyChanged) {
        setPhotoAllocations(nextAllocs);
      }

      if (rawItems.length > 0) {
        setPlacedItems(autoAlignPlacedItems(rawItems, usePaper, useOrient, useMargins));
        return;
      }
    }

    const newPlaced = generateDefaultPlacedItems({
      paper: usePaper,
      orientation: useOrient,
      margins: useMargins,
      photoPreset: usePreset,
      customPhotoWidth: effW,
      customPhotoHeight: effH,
      layoutMode: useLayout,
      manualCount,
      photos,
      activePhotoIndex,
    });
    setPlacedItems(newPlaced);
  };

  // Photo Size Preset switcher -> immediately applies exact mm preset onto the print sheet!
  const handlePhotoPresetChange = (newPreset: PhotoPresetType) => {
    setPhotoPreset(newPreset);
    setCoupleUploadMode(newPreset === 'couple');
    setDefaultPhotoAlloc((prev) => {
      if (newPreset === 'bd-stamp') {
        return {
          ...prev,
          sizeMode: prev.sizeMode === 'both' ? 'both' : 'stamp',
          stampCount: prev.stampCount > 0 ? prev.stampCount : 8,
        };
      }
      if (prev.sizeMode === 'stamp') {
        return {
          ...prev,
          sizeMode: 'passport',
          passportCount: prev.passportCount > 0 ? prev.passportCount : 4,
        };
      }
      return prev;
    });
    // If user was on stamp-only or combo layout and clicks a specific photo size preset, switch to standard row layout so the chosen size displays immediately
    let nextLayout = layoutMode;
    if (layoutMode === 'full-grid-stamp' && newPreset !== 'bd-stamp') {
      nextLayout = 'top-5';
      setLayoutMode('top-5');
    } else if (layoutMode === 'combo-passport-stamp' && newPreset !== 'bd-passport' && newPreset !== 'couple') {
      nextLayout = 'top-5';
      setLayoutMode('top-5');
    }
    rebuildPassportSheet({ preset: newPreset, nextLayout });
  };

  const handleCustomPhotoWidthChange = (w: number) => {
    const safeW = Math.max(10, Math.min(250, w));
    setCustomPhotoWidth(safeW);
    if (photoPreset === 'custom') {
      rebuildPassportSheet({ preset: 'custom', customW: safeW });
    }
  };

  const handleCustomPhotoHeightChange = (h: number) => {
    const safeH = Math.max(10, Math.min(250, h));
    setCustomPhotoHeight(safeH);
    if (photoPreset === 'custom') {
      rebuildPassportSheet({ preset: 'custom', customH: safeH });
    }
  };

  const handlePassportMarginsChange = (
    updater: MarginSettings | ((prev: MarginSettings) => MarginSettings)
  ) => {
    const nextMargins = typeof updater === 'function' ? updater(margins) : updater;
    setMargins(nextMargins);
    if (photos.length > 0) {
      const hasCustomDragged = placedItems.some((i) => i.customPositioned);
      if (hasCustomDragged && placedItems.length > 0) {
        setPlacedItems(autoAlignPlacedItems(placedItems, currentPaper, orientation, nextMargins));
      } else {
        rebuildPassportSheet({ nextMargins });
      }
    }
  };

  const handlePassportPaperSizeChange = (size: PaperSizeType) => {
    setPaperSize(size);
    const nextPaper =
      size === 'custom'
        ? {
            name: `${lang === 'en' ? 'Custom' : 'কাস্টম'} (${customPaperWidth} × ${customPaperHeight} mm)`,
            width: customPaperWidth,
            height: customPaperHeight,
          }
        : PAPER_SIZES[size];
    rebuildPassportSheet({ paper: nextPaper });
  };

  const handlePassportOrientationChange = (nextOrient: PaperOrientation) => {
    setOrientation(nextOrient);
    rebuildPassportSheet({ orient: nextOrient });
  };

  const handlePassportCustomPaperWidthChange = (w: number) => {
    setCustomPaperWidth(w);
    if (paperSize === 'custom') {
      rebuildPassportSheet({
        paper: { name: `Custom (${w} × ${customPaperHeight} mm)`, width: w, height: customPaperHeight },
      });
    }
  };

  const handlePassportCustomPaperHeightChange = (h: number) => {
    setCustomPaperHeight(h);
    if (paperSize === 'custom') {
      rebuildPassportSheet({
        paper: { name: `Custom (${customPaperWidth} × ${h} mm)`, width: customPaperWidth, height: h },
      });
    }
  };

  // Layout mode switcher - updates layout and rebuilds placedItems accordingly
  const handleLayoutModeChange = (newMode: LayoutMode) => {
    setLayoutMode(newMode);
    if (photos.length > 0) {
      const newPlaced = generateDefaultPlacedItems({
        paper: currentPaper,
        orientation,
        margins,
        photoPreset,
        customPhotoWidth: effectivePhotoWidth,
        customPhotoHeight: effectivePhotoHeight,
        layoutMode: newMode,
        manualCount,
        photos,
        activePhotoIndex,
      });
      setPlacedItems(newPlaced);
    }
  };

  const handleManualCountChange = (updater: number | ((prev: number) => number)) => {
    const newCount = typeof updater === 'function' ? updater(manualCount) : updater;
    setManualCount(newCount);
    if (layoutMode === 'manual' && photos.length > 0) {
      const newPlaced = generateDefaultPlacedItems({
        paper: currentPaper,
        orientation,
        margins,
        photoPreset,
        customPhotoWidth: effectivePhotoWidth,
        customPhotoHeight: effectivePhotoHeight,
        layoutMode: 'manual',
        manualCount: newCount,
        photos,
        activePhotoIndex,
      });
      setPlacedItems(newPlaced);
    }
  };

  // Placed item movement (Mouse Drag & Drop)
  const handleMoveItem = (id: string, newX: number, newY: number) => {
    setPlacedItems((prev) => {
      const base = prev.length > 0 ? prev : passportItems.map((p) => ({
        id: p.id,
        photoId: p.photoId,
        x: p.x,
        y: p.y,
        width: p.width,
        height: p.height,
        preset: p.preset || photoPreset,
        customPositioned: p.customPositioned,
        pageIndex: p.pageIndex ?? 0,
      }));
      return base.map((item) =>
        item.id === id ? { ...item, x: newX, y: newY, customPositioned: true } : item
      );
    });
  };

  // Placed items multi-movement (Mouse Drag & Drop for all or multiple photos)
  const handleMoveItems = (updates: { id: string; x: number; y: number }[]) => {
    const updateMap = new Map(updates.map((u) => [u.id, u]));
    setPlacedItems((prev) => {
      const base = prev.length > 0 ? prev : passportItems.map((p) => ({
        id: p.id,
        photoId: p.photoId,
        x: p.x,
        y: p.y,
        width: p.width,
        height: p.height,
        preset: p.preset || photoPreset,
        customPositioned: p.customPositioned,
        pageIndex: p.pageIndex ?? 0,
      }));
      return base.map((item) => {
        const u = updateMap.get(item.id);
        return u ? { ...item, x: u.x, y: u.y, customPositioned: true } : item;
      });
    });
  };

  // Placed item nudging (Keyboard Arrow Keys: Left, Right, Up, Down)
  const handleNudgeItem = (id: string, deltaX: number, deltaY: number) => {
    setPlacedItems((prev) => {
      const base = prev.length > 0 ? prev : passportItems.map((p) => ({
        id: p.id,
        photoId: p.photoId,
        x: p.x,
        y: p.y,
        width: p.width,
        height: p.height,
        preset: p.preset || photoPreset,
        customPositioned: p.customPositioned,
        pageIndex: p.pageIndex ?? 0,
      }));
      const isLandscape = orientation === 'landscape';
      const paperWidthMm = isLandscape ? currentPaper.height : currentPaper.width;
      const paperHeightMm = isLandscape ? currentPaper.width : currentPaper.height;

      return base.map((item) => {
        if (item.id !== id) return item;
        const clampedX = Math.max(0, Math.min(paperWidthMm - item.width, Math.round((item.x + deltaX) * 2) / 2));
        const clampedY = Math.max(0, Math.min(paperHeightMm - item.height, Math.round((item.y + deltaY) * 2) / 2));
        return { ...item, x: clampedX, y: clampedY, customPositioned: true };
      });
    });
  };

  // Placed items group nudging (all or multiple photos)
  const handleNudgeItems = (deltaX: number, deltaY: number, itemIds?: string[]) => {
    setPlacedItems((prev) => {
      const base = prev.length > 0 ? prev : passportItems.map((p) => ({
        id: p.id,
        photoId: p.photoId,
        x: p.x,
        y: p.y,
        width: p.width,
        height: p.height,
        preset: p.preset || photoPreset,
        customPositioned: p.customPositioned,
        pageIndex: p.pageIndex ?? 0,
      }));
      const isLandscape = orientation === 'landscape';
      const paperWidthMm = isLandscape ? currentPaper.height : currentPaper.width;
      const paperHeightMm = isLandscape ? currentPaper.width : currentPaper.height;

      const idsSet = itemIds && itemIds.length > 0 ? new Set(itemIds) : null;
      const targetItems = idsSet ? base.filter((i) => idsSet.has(i.id)) : base;
      if (targetItems.length === 0) return base;

      const minX = Math.min(...targetItems.map((i) => i.x));
      const maxRight = Math.max(...targetItems.map((i) => i.x + i.width));
      const minY = Math.min(...targetItems.map((i) => i.y));
      const maxBottom = Math.max(...targetItems.map((i) => i.y + i.height));

      const effectiveDeltaX = Math.max(-minX, Math.min(paperWidthMm - maxRight, deltaX));
      const effectiveDeltaY = Math.max(-minY, Math.min(paperHeightMm - maxBottom, deltaY));

      return base.map((item) => {
        if (idsSet && !idsSet.has(item.id)) return item;
        const newX = Math.round((item.x + effectiveDeltaX) * 2) / 2;
        const newY = Math.round((item.y + effectiveDeltaY) * 2) / 2;
        return { ...item, x: newX, y: newY, customPositioned: true };
      });
    });
  };

  // Toggle item size between Passport (35x45 mm) and Stamp (20x25 mm)
  const handleToggleItemSize = (id: string, targetPreset: 'bd-passport' | 'bd-stamp') => {
    setPlacedItems((prev) => {
      const base = prev.length > 0 ? prev : passportItems.map((p) => ({
        id: p.id,
        photoId: p.photoId,
        x: p.x,
        y: p.y,
        width: p.width,
        height: p.height,
        preset: p.preset || photoPreset,
        customPositioned: p.customPositioned,
        pageIndex: p.pageIndex ?? 0,
      }));
      const newWidth = targetPreset === 'bd-stamp' ? 20 : 35;
      const newHeight = targetPreset === 'bd-stamp' ? 25 : 45;

      return base.map((item) => {
        if (item.id !== id) return item;
        return {
          ...item,
          width: newWidth,
          height: newHeight,
          preset: targetPreset,
          customPositioned: true,
        };
      });
    });
  };

  // Duplicate an item on the sheet
  const handleDuplicateItem = (id: string) => {
    setPlacedItems((prev) => {
      const base = prev.length > 0 ? prev : passportItems.map((p) => ({
        id: p.id,
        photoId: p.photoId,
        x: p.x,
        y: p.y,
        width: p.width,
        height: p.height,
        preset: p.preset || photoPreset,
        customPositioned: p.customPositioned,
        pageIndex: p.pageIndex ?? 0,
      }));
      const target = base.find((i) => i.id === id);
      if (!target) return base;
      const newItem: PlacedSheetItem = {
        ...target,
        id: `placed-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
        x: Math.round((target.x + 5) * 10) / 10,
        y: Math.round((target.y + 5) * 10) / 10,
        customPositioned: true,
        pageIndex: target.pageIndex ?? 0,
      };
      setSelectedItemId(newItem.id);
      return [...base, newItem];
    });
  };

  // Delete an item from the sheet
  const handleDeleteItem = (id: string) => {
    setPlacedItems((prev) => prev.filter((i) => i.id !== id));
    if (selectedItemId === id) setSelectedItemId(null);
  };

  // Add 1 Stamp copy (20x25 mm) to the sheet (supports targetPageIndex)
  const handleAddStampCopy = (photoId?: string, targetPageIndex?: number) => {
    if (photos.length === 0) return;
    const targetPhotoId = photoId || photos[activePhotoIndex]?.id || photos[0]?.id;
    const usePageIdx = targetPageIndex ?? activePassportPageIndex;
    setPlacedItems((prev) => {
      const base = prev.length > 0 ? prev : passportItems.map((p) => ({
        id: p.id,
        photoId: p.photoId,
        x: p.x,
        y: p.y,
        width: p.width,
        height: p.height,
        preset: p.preset || photoPreset,
        customPositioned: p.customPositioned,
        pageIndex: p.pageIndex ?? 0,
      }));
      const samePageItems = base.filter((i) => (i.pageIndex ?? 0) === usePageIdx);
      const otherPageItems = base.filter((i) => (i.pageIndex ?? 0) !== usePageIdx);
      const updatedPage = addPhotoToSheet({
        existingItems: samePageItems,
        photoId: targetPhotoId,
        preset: 'bd-stamp',
        paper: currentPaper,
        orientation,
        margins,
        customWidth: 20,
        customHeight: 25,
      });
      const last = updatedPage[updatedPage.length - 1];
      if (last) {
        last.pageIndex = usePageIdx;
        setSelectedItemId(last.id);
      }
      return [...otherPageItems, ...updatedPage];
    });
  };

  // Add 1 Passport copy (35x45 mm) to the sheet (supports targetPageIndex)
  const handleAddPassportCopy = (photoId?: string, targetPageIndex?: number) => {
    if (photos.length === 0) return;
    const targetPhotoId = photoId || photos[activePhotoIndex]?.id || photos[0]?.id;
    const usePageIdx = targetPageIndex ?? activePassportPageIndex;
    setPlacedItems((prev) => {
      const base = prev.length > 0 ? prev : passportItems.map((p) => ({
        id: p.id,
        photoId: p.photoId,
        x: p.x,
        y: p.y,
        width: p.width,
        height: p.height,
        preset: p.preset || photoPreset,
        customPositioned: p.customPositioned,
        pageIndex: p.pageIndex ?? 0,
      }));
      const samePageItems = base.filter((i) => (i.pageIndex ?? 0) === usePageIdx);
      const otherPageItems = base.filter((i) => (i.pageIndex ?? 0) !== usePageIdx);
      const updatedPage = addPhotoToSheet({
        existingItems: samePageItems,
        photoId: targetPhotoId,
        preset: 'bd-passport',
        paper: currentPaper,
        orientation,
        margins,
        customWidth: effectivePhotoWidth,
        customHeight: effectivePhotoHeight,
      });
      const last = updatedPage[updatedPage.length - 1];
      if (last) {
        last.pageIndex = usePageIdx;
        setSelectedItemId(last.id);
      }
      return [...otherPageItems, ...updatedPage];
    });
  };

  // Auto-align all placed items into clean grid rows (per page)
  const handleAutoAlignGrid = () => {
    setPlacedItems((prev) => {
      const base = prev.length > 0 ? prev : passportItems.map((p) => ({
        id: p.id,
        photoId: p.photoId,
        x: p.x,
        y: p.y,
        width: p.width,
        height: p.height,
        preset: p.preset || photoPreset,
        customPositioned: p.customPositioned,
        pageIndex: p.pageIndex ?? 0,
      }));
      return autoAlignPlacedItems(base, currentPaper, orientation, margins);
    });
  };

  // Reset placed items to template default
  const handleResetPlacedItems = () => {
    if (photos.length > 0) {
      const newItems = generateDefaultPlacedItems({
        paper: currentPaper,
        orientation,
        margins,
        photoPreset,
        customPhotoWidth: effectivePhotoWidth,
        customPhotoHeight: effectivePhotoHeight,
        layoutMode,
        manualCount,
        photos,
        activePhotoIndex,
      });
      setPlacedItems(newItems);
    } else {
      setPlacedItems([]);
    }
    setSelectedItemId(null);
  };

  // Distribute all uploaded photos across the sheet
  const handleDistributeAllPhotos = () => {
    if (photos.length === 0) return;
    const newItems = generateDefaultPlacedItems({
      paper: currentPaper,
      orientation,
      margins,
      photoPreset,
      customPhotoWidth: effectivePhotoWidth,
      customPhotoHeight: effectivePhotoHeight,
      layoutMode,
      manualCount: Math.max(photos.length, manualCount),
      photos,
      activePhotoIndex: 0,
    });
    setPlacedItems(newItems);
  };

  // Switch photo assigned to a slot
  const handleSwitchItemPhoto = (itemId: string, photoId: string) => {
    setPlacedItems((prev) =>
      prev.map((i) => (i.id === itemId ? { ...i, photoId } : i))
    );
  };

  // Cycle photo in a slot to the next uploaded photo
  const handleCycleItemPhoto = (itemId: string) => {
    if (photos.length <= 1) return;
    setPlacedItems((prev) => {
      const base = prev.length > 0 ? prev : passportItems.map((p) => ({
        id: p.id,
        photoId: p.photoId,
        x: p.x,
        y: p.y,
        width: p.width,
        height: p.height,
        preset: p.preset || photoPreset,
        customPositioned: p.customPositioned,
        pageIndex: p.pageIndex ?? 0,
      }));
      return base.map((item) => {
        if (item.id !== itemId) return item;
        const currentPhotoIdx = photos.findIndex((p) => p.id === item.photoId);
        const nextPhotoIdx = (currentPhotoIdx + 1) % photos.length;
        const nextPhoto = photos[nextPhotoIdx];
        return nextPhoto ? { ...item, photoId: nextPhoto.id } : item;
      });
    });
  };

  // 9. Photo Editor Modal Save
  const handleSavePhotoAdjustments = async (
    updatedAdj: PhotoAdjustments,
    newProcessedSrc?: string,
    newCutoutSrc?: string
  ) => {
    if (editingPhotoIndex === null || !photos[editingPhotoIndex]) return;

    const targetPhoto = photos[editingPhotoIndex];
    const processedSrc =
      newProcessedSrc || (await processStudioPhoto(targetPhoto.originalSrc, updatedAdj));

    setPhotos((prev) =>
      prev.map((p, idx) =>
        idx === editingPhotoIndex
          ? {
              ...p,
              adjustments: updatedAdj,
              processedSrc,
              enhancedSrc: processedSrc,
              useEnhanced: true,
              ...(newCutoutSrc ? { cutoutSrc: newCutoutSrc } : {}),
            }
          : p
      )
    );
    setEditingPhotoIndex(null);
  };

  // 9B. Document / Fit-to-Paper Handlers
  const handleUploadDocuments = async (files: FileList | null) => {
    if (!files || files.length === 0) return;

    setIsUploading(true);
    const filesArray = Array.from(files);
    const newPages: DocumentPageItem[] = [];

    try {
      for (const file of filesArray) {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = (e) => resolve(e.target?.result as string);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        const dims = await getImageDimensions(dataUrl);
        newPages.push({
          id: `doc-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
          name: file.name || `Paper ${newPages.length + 1}`,
          originalSrc: dataUrl,
          processedSrc: dataUrl,
          rotation: 0,
          flipH: false,
          flipV: false,
          autoWhiteDocument: false,
          docThreshold: 45,
          docContrast: 25,
          brightness: 0,
          contrast: 0,
          crop: null,
          naturalWidth: dims.width,
          naturalHeight: dims.height,
        });
      }

      const firstNewIdx = documentSettings.pages.length;
      const nextPages = [...documentSettings.pages, ...newPages];
      setDocumentSettings((prev) => ({
        ...prev,
        pages: [...prev.pages, ...newPages],
        activePageIndex: prev.pages.length === 0 ? 0 : firstNewIdx,
      }));

      // Instant PDF download right after upload when enabled
      if (autoPdfOnUpload && nextPages.length > 0) {
        void handleDownloadPdf(nextPages);
      }
    } finally {
      setIsUploading(false);
    }
  };

  const reprocessDocumentPage = async (page: DocumentPageItem): Promise<DocumentPageItem> => {
    const res = await processDocumentImage(page.originalSrc, {
      rotation: page.rotation,
      flipH: page.flipH,
      flipV: page.flipV,
      crop: page.crop,
      autoWhiteDocument: page.autoWhiteDocument,
      docThreshold: page.docThreshold,
      docContrast: page.docContrast,
      brightness: page.brightness,
      contrast: page.contrast,
    });
    return {
      ...page,
      processedSrc: res.processedSrc,
      naturalWidth: res.width,
      naturalHeight: res.height,
    };
  };

  const handleRotateDocumentPage = async (index: number) => {
    const target = documentSettings.pages[index];
    if (!target) return;
    const updatedTarget: DocumentPageItem = {
      ...target,
      rotation: (target.rotation + 90) % 360,
    };
    const processed = await reprocessDocumentPage(updatedTarget);
    setDocumentSettings((prev) => ({
      ...prev,
      pages: prev.pages.map((p, idx) => (idx === index ? processed : p)),
    }));
  };

  const handleToggleDocumentWhiteFilter = async (index: number) => {
    const target = documentSettings.pages[index];
    if (!target) return;
    const updatedTarget: DocumentPageItem = {
      ...target,
      autoWhiteDocument: !target.autoWhiteDocument,
    };
    const processed = await reprocessDocumentPage(updatedTarget);
    setDocumentSettings((prev) => ({
      ...prev,
      pages: prev.pages.map((p, idx) => (idx === index ? processed : p)),
    }));
  };

  const handleToggleAllDocumentWhiteFilter = async () => {
    if (documentSettings.pages.length === 0) return;
    const allEnabled = documentSettings.pages.every((p) => p.autoWhiteDocument);
    const targetValue = !allEnabled;
    setIsUploading(true);
    try {
      const processedPages = await Promise.all(
        documentSettings.pages.map((p) =>
          reprocessDocumentPage({
            ...p,
            autoWhiteDocument: targetValue,
          })
        )
      );
      setDocumentSettings((prev) => ({
        ...prev,
        pages: processedPages,
      }));
    } finally {
      setIsUploading(false);
    }
  };

  const handleReorderDocumentPage = (index: number, direction: 'up' | 'down') => {
    setDocumentSettings((prev) => {
      const targetIndex = direction === 'up' ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= prev.pages.length) return prev;
      const nextPages = [...prev.pages];
      const [moved] = nextPages.splice(index, 1);
      nextPages.splice(targetIndex, 0, moved);
      return {
        ...prev,
        pages: nextPages,
        activePageIndex: targetIndex,
      };
    });
  };

  const handleClearAllDocumentPages = () => {
    setDocumentSettings((prev) => ({
      ...prev,
      pages: [],
      activePageIndex: 0,
    }));
  };

  const handleRemoveDocumentPage = (index: number) => {
    setDocumentSettings((prev) => {
      const nextPages = prev.pages.filter((_, idx) => idx !== index);
      const nextActive = Math.max(0, Math.min(prev.activePageIndex, nextPages.length - 1));
      return {
        ...prev,
        pages: nextPages,
        activePageIndex: nextActive,
      };
    });
  };

  const handleSaveDocumentEdits = (updated: {
    rotation: number;
    flipH: boolean;
    flipV: boolean;
    autoWhiteDocument: boolean;
    docThreshold: number;
    docContrast: number;
    brightness: number;
    contrast: number;
    crop: CropRect | null;
    processedSrc: string;
    naturalWidth: number;
    naturalHeight: number;
  }) => {
    if (editingDocumentPageIndex === null) return;
    const targetIdx = editingDocumentPageIndex;
    setDocumentSettings((prev) => ({
      ...prev,
      pages: prev.pages.map((p, idx) => (idx === targetIdx ? { ...p, ...updated } : p)),
    }));
    setEditingDocumentPageIndex(null);
  };

  // 9C. Lamination Side-by-Side ID Card Handlers
  const getCurrentPaperMm = () => {
    const isLand = orientation === 'landscape';
    return {
      paperWidthMm: isLand ? currentPaper.height : currentPaper.width,
      paperHeightMm: isLand ? currentPaper.width : currentPaper.height,
    };
  };

  const handleMoveLamination = (coords: {
    frontX: number;
    frontY: number;
    backX: number;
    backY: number;
  }) => {
    setLamination((prev) => ({
      ...prev,
      frontX: coords.frontX,
      frontY: coords.frontY,
      backX: coords.backX,
      backY: coords.backY,
    }));
  };

  const handleAlignLaminationTopCenter = () => {
    const { paperWidthMm, paperHeightMm } = getCurrentPaperMm();
    setLamination((prev) => {
      const topY = Math.min(10, Math.max(2, paperHeightMm - prev.cardHeight));
      const aligned = alignLaminationTopCenter({
        paperWidthMm,
        cardWidth: prev.cardWidth,
        foldGap: prev.foldGap,
        topY,
      });
      return {
        ...prev,
        ...aligned,
      };
    });
  };

  const handleCenterLaminationPage = () => {
    const { paperWidthMm, paperHeightMm } = getCurrentPaperMm();
    setLamination((prev) => {
      const topY = Math.max(4, Math.round(((paperHeightMm - prev.cardHeight) / 2) * 10) / 10);
      const aligned = alignLaminationTopCenter({
        paperWidthMm,
        cardWidth: prev.cardWidth,
        foldGap: prev.foldGap,
        topY,
      });
      return {
        ...prev,
        ...aligned,
      };
    });
  };

  const handleSnapLaminationLevel = () => {
    const { paperWidthMm, paperHeightMm } = getCurrentPaperMm();
    setLamination((prev) => {
      const totalWidth = prev.cardWidth * 2 + prev.foldGap;
      const clampedY = Math.max(0, Math.min(paperHeightMm - prev.cardHeight, prev.frontY));
      let nextFrontX = Math.max(0, Math.min(paperWidthMm - totalWidth, prev.frontX));
      if (totalWidth > paperWidthMm) {
        nextFrontX = 0;
      }
      const nextBackX = Math.min(
        Math.max(0, paperWidthMm - prev.cardWidth),
        Math.round((nextFrontX + prev.cardWidth + prev.foldGap) * 10) / 10
      );
      return {
        ...prev,
        frontX: Math.round(nextFrontX * 10) / 10,
        frontY: Math.round(clampedY * 10) / 10,
        backX: nextBackX,
        backY: Math.round(clampedY * 10) / 10,
      };
    });
  };

  const handleSwapLaminationSides = () => {
    setLamination((prev) => ({
      ...prev,
      frontImage: prev.backImage,
      backImage: prev.frontImage,
      processedFrontImage: prev.processedBackImage,
      processedBackImage: prev.processedFrontImage,
      frontStraighten: prev.backStraighten,
      backStraighten: prev.frontStraighten,
      frontCrop: prev.backCrop,
      backCrop: prev.frontCrop,
      frontBrightness: prev.backBrightness,
      backBrightness: prev.frontBrightness,
    }));
  };

  const handleToggleLaminationWhiteFilter = async (enabled: boolean) => {
    setLamination((prev) => ({ ...prev, autoWhiteDocument: enabled }));
    const nextProcessedFront = lamination.frontImage
      ? await processNIDImage(lamination.frontImage, {
          straightenAngle: lamination.frontStraighten,
          crop: lamination.frontCrop,
          autoWhiteDocument: enabled,
          docThreshold: lamination.docThreshold,
          docContrast: lamination.docContrast,
          brightness: lamination.frontBrightness,
        })
      : '';
    const nextProcessedBack = lamination.backImage
      ? await processNIDImage(lamination.backImage, {
          straightenAngle: lamination.backStraighten,
          crop: lamination.backCrop,
          autoWhiteDocument: enabled,
          docThreshold: lamination.docThreshold,
          docContrast: lamination.docContrast,
          brightness: lamination.backBrightness,
        })
      : '';

    setLamination((prev) => ({
      ...prev,
      autoWhiteDocument: enabled,
      processedFrontImage: prev.frontImage ? nextProcessedFront : '',
      processedBackImage: prev.backImage ? nextProcessedBack : '',
    }));
  };

  const handleUploadLaminationSide = (side: 'front' | 'back', file: File) => {
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const src = ev.target?.result as string;
      const prepared = await prepareLaminationCardImage(src, {
        targetWidthMm: lamination.cardWidth,
        targetHeightMm: lamination.cardHeight,
        autoWhiteDocument: lamination.autoWhiteDocument,
        docThreshold: lamination.docThreshold,
        docContrast: lamination.docContrast,
        brightness: 0,
      });
      setLamination((prev) =>
        side === 'front'
          ? {
              ...prev,
              frontImage: src,
              processedFrontImage: prepared.processedSrc,
              frontStraighten: prepared.straightenAngle,
              frontCrop: prepared.crop,
              frontBrightness: 0,
            }
          : {
              ...prev,
              backImage: src,
              processedBackImage: prepared.processedSrc,
              backStraighten: prepared.straightenAngle,
              backCrop: prepared.crop,
              backBrightness: 0,
            }
      );
    };
    reader.readAsDataURL(file);
  };

  const handleRotateLaminationSide = async (side: 'front' | 'back') => {
    const src = side === 'front' ? lamination.frontImage : lamination.backImage;
    if (!src) return;
    const currentAngle = side === 'front' ? lamination.frontStraighten : lamination.backStraighten;
    const nextAngle = (currentAngle + 90) % 360;
    const crop = side === 'front' ? lamination.frontCrop : lamination.backCrop;
    const brightness = side === 'front' ? lamination.frontBrightness : lamination.backBrightness;
    const processed = await processNIDImage(src, {
      straightenAngle: nextAngle,
      crop,
      autoWhiteDocument: lamination.autoWhiteDocument,
      docThreshold: lamination.docThreshold,
      docContrast: lamination.docContrast,
      brightness,
    });
    setLamination((prev) =>
      side === 'front'
        ? { ...prev, frontStraighten: nextAngle, processedFrontImage: processed }
        : { ...prev, backStraighten: nextAngle, processedBackImage: processed }
    );
  };

  const handleAutoFitLaminationCards = async () => {
    const [frontPrepared, backPrepared] = await Promise.all([
      lamination.frontImage
        ? prepareLaminationCardImage(lamination.frontImage, {
            targetWidthMm: lamination.cardWidth,
            targetHeightMm: lamination.cardHeight,
            autoWhiteDocument: lamination.autoWhiteDocument,
            docThreshold: lamination.docThreshold,
            docContrast: lamination.docContrast,
            brightness: lamination.frontBrightness,
          })
        : Promise.resolve(null),
      lamination.backImage
        ? prepareLaminationCardImage(lamination.backImage, {
            targetWidthMm: lamination.cardWidth,
            targetHeightMm: lamination.cardHeight,
            autoWhiteDocument: lamination.autoWhiteDocument,
            docThreshold: lamination.docThreshold,
            docContrast: lamination.docContrast,
            brightness: lamination.backBrightness,
          })
        : Promise.resolve(null),
    ]);

    setLamination((prev) => ({
      ...prev,
      ...(frontPrepared
        ? {
            processedFrontImage: frontPrepared.processedSrc,
            frontCrop: frontPrepared.crop,
            frontStraighten: frontPrepared.straightenAngle,
          }
        : {}),
      ...(backPrepared
        ? {
            processedBackImage: backPrepared.processedSrc,
            backCrop: backPrepared.crop,
            backStraighten: backPrepared.straightenAngle,
          }
        : {}),
    }));
  };

  // 9B. Photo Print (4-Up A4 / 4R / Studio Print Sizes) Handlers
  const readImageFileAsDataUrl = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(reader.error || new Error('Failed to read image file'));
      reader.readAsDataURL(file);
    });

  const handlePhotoPrintUploadBatch = async (files: FileList | File[]) => {
    const fileArray = Array.from(files).filter(
      (f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|bmp|gif)$/i.test(f.name)
    );
    if (fileArray.length === 0) return;

    const loaded = await Promise.all(
      fileArray.map(async (f) => ({
        name: f.name,
        src: await readImageFileAsDataUrl(f),
      }))
    );

    const grid = calculatePhotoPrintGrid({
      paper: currentPaper,
      orientation,
      sizeId: photoPrintSettings.sizeId,
      customWidthMm: photoPrintSettings.customWidthMm,
      customHeightMm: photoPrintSettings.customHeightMm,
      marginMm: photoPrintSettings.marginMm,
      gapMm: photoPrintSettings.gapMm,
      autoRotateToFit: photoPrintSettings.autoRotateToFit,
    });
    const capacity = Math.max(1, grid.totalSlots);

    setPhotoPrintSettings((prev) => {
      const nextSlots: (PhotoPrintSlotItem | null)[] = Array.from(
        { length: Math.max(capacity, prev.slots.length) },
        (_, i) => prev.slots[i] ?? null
      );

      if (prev.fillMode === 'repeat-all' && loaded.length === 1) {
        const base = loaded[0];
        for (let i = 0; i < capacity; i++) {
          nextSlots[i] = {
            id: `pp-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
            imageSrc: base.src,
            name: base.name,
            rotation: 0,
            fitMode: prev.fitMode,
          };
        }
        return { ...prev, slots: nextSlots.slice(0, capacity) };
      }

      let writeCursor = 0;
      for (const item of loaded) {
        let targetIdx = nextSlots.findIndex((s, idx) => idx < capacity && !s);
        if (targetIdx === -1) {
          targetIdx = writeCursor % capacity;
        }
        nextSlots[targetIdx] = {
          id: `pp-${Date.now()}-${targetIdx}-${Math.random().toString(36).slice(2, 6)}`,
          imageSrc: item.src,
          name: item.name,
          rotation: 0,
          fitMode: prev.fitMode,
        };
        writeCursor = targetIdx + 1;
      }

      return { ...prev, slots: nextSlots };
    });
  };

  const handlePhotoPrintSlotInputChange = async (files: FileList | null) => {
    if (!files || files.length === 0) {
      pendingPhotoPrintSlotIdxRef.current = null;
      return;
    }

    const startIdx = pendingPhotoPrintSlotIdxRef.current;
    pendingPhotoPrintSlotIdxRef.current = null;

    if (startIdx === null) {
      await handlePhotoPrintUploadBatch(files);
      return;
    }

    const fileArray = Array.from(files).filter(
      (f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|bmp|gif)$/i.test(f.name)
    );
    if (fileArray.length === 0) return;

    const loaded = await Promise.all(
      fileArray.map(async (f) => ({
        name: f.name,
        src: await readImageFileAsDataUrl(f),
      }))
    );

    const grid = calculatePhotoPrintGrid({
      paper: currentPaper,
      orientation,
      sizeId: photoPrintSettings.sizeId,
      customWidthMm: photoPrintSettings.customWidthMm,
      customHeightMm: photoPrintSettings.customHeightMm,
      marginMm: photoPrintSettings.marginMm,
      gapMm: photoPrintSettings.gapMm,
      autoRotateToFit: photoPrintSettings.autoRotateToFit,
    });
    const capacity = Math.max(1, grid.totalSlots);

    setPhotoPrintSettings((prev) => {
      const nextSlots: (PhotoPrintSlotItem | null)[] = Array.from(
        { length: Math.max(capacity, prev.slots.length, startIdx + loaded.length) },
        (_, i) => prev.slots[i] ?? null
      );

      if (prev.fillMode === 'repeat-all' && loaded.length === 1 && !nextSlots.some(Boolean)) {
        for (let i = 0; i < capacity; i++) {
          nextSlots[i] = {
            id: `pp-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
            imageSrc: loaded[0].src,
            name: loaded[0].name,
            rotation: 0,
            fitMode: prev.fitMode,
          };
        }
        return { ...prev, slots: nextSlots.slice(0, capacity) };
      }

      loaded.forEach((item, offset) => {
        const idx = startIdx + offset;
        nextSlots[idx] = {
          id: `pp-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          imageSrc: item.src,
          name: item.name,
          rotation: 0,
          fitMode: prev.fitMode,
        };
      });

      return { ...prev, slots: nextSlots };
    });
  };

  const handleOpenPhotoPrintSlotUpload = (slotIndex: number) => {
    pendingPhotoPrintSlotIdxRef.current = slotIndex;
    photoPrintSlotInputRef.current?.click();
  };

  const handleRotatePhotoPrintSlot = (slotIndex: number) => {
    setPhotoPrintSettings((prev) => {
      const nextSlots = [...prev.slots];
      const existing = nextSlots[slotIndex];
      if (!existing) return prev;
      nextSlots[slotIndex] = {
        ...existing,
        rotation: (existing.rotation + 90) % 360,
      };
      return { ...prev, slots: nextSlots };
    });
  };

  const handleTogglePhotoPrintSlotFit = (slotIndex: number) => {
    setPhotoPrintSettings((prev) => {
      const nextSlots = [...prev.slots];
      const existing = nextSlots[slotIndex];
      if (!existing) return prev;
      nextSlots[slotIndex] = {
        ...existing,
        fitMode: existing.fitMode === 'cover' ? 'contain' : 'cover',
      };
      return { ...prev, slots: nextSlots };
    });
  };

  const handleClearPhotoPrintSlot = (slotIndex: number) => {
    setPhotoPrintSettings((prev) => {
      const nextSlots = [...prev.slots];
      if (slotIndex < nextSlots.length) {
        nextSlots[slotIndex] = null;
      }
      return { ...prev, slots: nextSlots };
    });
  };

  const handleFillAllPhotoPrintWithFirst = () => {
    const grid = calculatePhotoPrintGrid({
      paper: currentPaper,
      orientation,
      sizeId: photoPrintSettings.sizeId,
      customWidthMm: photoPrintSettings.customWidthMm,
      customHeightMm: photoPrintSettings.customHeightMm,
      marginMm: photoPrintSettings.marginMm,
      gapMm: photoPrintSettings.gapMm,
      autoRotateToFit: photoPrintSettings.autoRotateToFit,
    });
    const capacity = Math.max(1, grid.totalSlots);

    setPhotoPrintSettings((prev) => {
      const first = prev.slots.find(Boolean);
      if (!first) return prev;
      const nextSlots: (PhotoPrintSlotItem | null)[] = Array.from(
        { length: capacity },
        (_, i) => ({
          ...first,
          id: `pp-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        })
      );
      return { ...prev, slots: nextSlots };
    });
  };

  const handleClearAllPhotoPrintSlots = () => {
    const grid = calculatePhotoPrintGrid({
      paper: currentPaper,
      orientation,
      sizeId: photoPrintSettings.sizeId,
      customWidthMm: photoPrintSettings.customWidthMm,
      customHeightMm: photoPrintSettings.customHeightMm,
      marginMm: photoPrintSettings.marginMm,
      gapMm: photoPrintSettings.gapMm,
      autoRotateToFit: photoPrintSettings.autoRotateToFit,
    });
    setPhotoPrintSettings((prev) => ({
      ...prev,
      slots: Array.from({ length: Math.max(1, grid.totalSlots) }, () => null),
    }));
  };

  const handleMovePhotoPrintSlots = (
    slotPositions: Record<number, PhotoPrintSlotRectOverride>
  ) => {
    setPhotoPrintSettings((prev) => ({
      ...prev,
      slotPositions,
    }));
  };

  const handleResetPhotoPrintPositions = () => {
    setPhotoPrintSettings((prev) => ({
      ...prev,
      slotPositions: {},
    }));
  };

  // 10. Print & Export Handlers
  const handleDirectPrint = () => {
    setSelectedItemId(null);
    const isLand = orientation === 'landscape';
    const cvPaper = mode === 'cv' ? getCvPaperDimensions(cvData) : null;
    const widthMm =
      mode === 'custom'
        ? customStudioState.canvasWidthMm
        : mode === 'cv' && cvPaper
        ? cvPaper.widthMm
        : mode === 'readydocs'
        ? activeReadyDocPaper.widthMm
        : isLand
        ? currentPaper.height
        : currentPaper.width;
    const heightMm =
      mode === 'custom'
        ? customStudioState.canvasHeightMm
        : mode === 'cv' && cvPaper
        ? cvPaper.heightMm
        : mode === 'readydocs'
        ? activeReadyDocPaper.heightMm
        : isLand
        ? currentPaper.width
        : currentPaper.height;
    const title =
      mode === 'custom'
        ? `NextStudio Custom Design (${customStudioState.pages.length} Pages)`
        : mode === 'cv'
        ? `NextStudio CV - ${cvData.fullName || 'Resume'}`
        : mode === 'readydocs'
        ? `NextStudio - ${activeReadyDocTemplate.titleEn}`
        : `NextStudio - ${mode.toUpperCase()}`;

    if (typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => {
        triggerDirectPrint({ widthMm, heightMm, title });
      });
    } else {
      triggerDirectPrint({ widthMm, heightMm, title });
    }
  };

  const handleDirectPrintRef = useRef(handleDirectPrint);
  handleDirectPrintRef.current = handleDirectPrint;

  const yieldToPaintFrame = () =>
    new Promise<void>((resolve) => {
      if (typeof window.requestAnimationFrame === 'function') {
        window.requestAnimationFrame(() => resolve());
      } else {
        window.setTimeout(resolve, 0);
      }
    });

  const handleDownloadPdf = async (overrideDocPages?: DocumentPageItem[]) => {
    const effectiveMode: StudioMode = overrideDocPages ? 'document' : mode;
    if (effectiveMode === 'tools' || effectiveMode === 'photo-editor' || effectiveMode === 'bg-remover' || effectiveMode === 'mudron') return;
    if (effectiveMode === 'custom') {
      const exportNode = document.getElementById('custom-clean-export-node');
      if (!exportNode) return;
      setIsExporting(true);
      await yieldToPaintFrame();
      try {
        await exportCustomStudioToPdf(
          exportNode,
          customStudioState.canvasWidthMm,
          customStudioState.canvasHeightMm,
          `NextStudio_Custom_${customStudioState.presetId}.pdf`
        );
      } finally {
        setIsExporting(false);
      }
      return;
    }
    if (effectiveMode === 'cv') {
      const exportNode = document.getElementById('cv-clean-export-node');
      if (!exportNode) return;
      const safeName = (cvData.fullName || 'Resume')
        .trim()
        .replace(/[^a-zA-Z0-9\u0980-\u09FF_-]+/g, '_')
        .slice(0, 40);
      const cvPaper = getCvPaperDimensions(cvData);
      setIsExporting(true);
      await yieldToPaintFrame();
      try {
        await exportCvElementToPdf(
          exportNode,
          `NextStudio_CV_${safeName || 'Resume'}.pdf`,
          { widthMm: cvPaper.widthMm, heightMm: cvPaper.heightMm }
        );
      } finally {
        setIsExporting(false);
      }
      return;
    }

    if (effectiveMode === 'readydocs') {
      const exportNode = document.getElementById('readydoc-clean-export-node');
      if (!exportNode) return;
      const safeName = activeReadyDocTemplate.titleEn
        .replace(/[^a-zA-Z0-9_-]+/g, '_')
        .slice(0, 40);
      setIsExporting(true);
      try {
        await exportReadyDocToPdf(
          exportNode,
          activeReadyDocPaper,
          `NextStudio_${safeName || 'Document'}.pdf`
        );
      } finally {
        setIsExporting(false);
      }
      return;
    }

    const effectiveDocSettings: DocumentPrintSettings = overrideDocPages
      ? { ...documentSettings, pages: overrideDocPages, activePageIndex: 0 }
      : documentSettings;
    const paperTag = paperSize === 'custom' ? `${customPaperWidth}x${customPaperHeight}mm` : paperSize.toUpperCase();
    const pageSuffix =
      effectiveMode === 'document' && effectiveDocSettings.pages.length > 1
        ? `_${effectiveDocSettings.pages.length}Pages`
        : '';
    const filename =
      effectiveMode === 'passport'
        ? `NextStudio_Passport_${paperTag}_${printQuality}DPI.pdf`
        : effectiveMode === 'photoprint'
        ? `NextStudio_PhotoPrint_${paperTag}_${printQuality}DPI.pdf`
        : effectiveMode === 'nid'
        ? `NextStudio_NID_${paperTag}.pdf`
        : effectiveMode === 'lamination'
        ? `NextStudio_LaminateID_${paperTag}.pdf`
        : `NextStudio_PaperPrint_${paperTag}${pageSuffix}.pdf`;

    setIsExporting(true);
    await yieldToPaintFrame();
    try {
      await exportToPdf(
        {
          mode: effectiveMode,
          paper: currentPaper,
          orientation,
          margins: effectiveMode === 'passport' ? margins : nidMargins,
          cuttingGuide,
          bleedArea,
          colorProfile,
          dpi: printQuality,
          photos,
          itemPositions: passportItems,
          passportPageCount,
          nid,
          lamination,
          documentSettings: effectiveDocSettings,
          photoPrintSettings,
        },
        filename
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadImage = async (format: 'png' | 'jpeg') => {
    if (mode === 'tools' || mode === 'photo-editor' || mode === 'bg-remover' || mode === 'mudron') return;
    const ext = format === 'png' ? 'png' : 'jpg';
    if (mode === 'custom') {
      const exportNode = document.getElementById('custom-clean-export-node');
      if (!exportNode) return;
      const visiblePages = customStudioState.pages.filter((p) => !p.hidden);
      const activeIdx = Math.max(
        0,
        visiblePages.findIndex((p) => p.id === customStudioState.activePageId)
      );
      setIsExporting(true);
      await yieldToPaintFrame();
      try {
        await exportCustomStudioToImage(
          exportNode,
          format,
          `NextStudio_Custom_${customStudioState.presetId}.${ext}`,
          activeIdx
        );
      } finally {
        setIsExporting(false);
      }
      return;
    }
    if (mode === 'cv') {
      const exportNode = document.getElementById('cv-clean-export-node');
      if (!exportNode) return;
      const safeName = (cvData.fullName || 'Resume')
        .trim()
        .replace(/[^a-zA-Z0-9\u0980-\u09FF_-]+/g, '_')
        .slice(0, 40);
      setIsExporting(true);
      try {
        await exportCvElementToImage(
          exportNode,
          format,
          `NextStudio_CV_${safeName || 'Resume'}.${ext}`
        );
      } finally {
        setIsExporting(false);
      }
      return;
    }

    if (mode === 'readydocs') {
      const exportNode = document.getElementById('readydoc-clean-export-node');
      if (!exportNode) return;
      const safeName = activeReadyDocTemplate.titleEn
        .replace(/[^a-zA-Z0-9_-]+/g, '_')
        .slice(0, 40);
      setIsExporting(true);
      try {
        await exportReadyDocToImage(
          exportNode,
          format,
          `NextStudio_${safeName || 'Document'}.${ext}`
        );
      } finally {
        setIsExporting(false);
      }
      return;
    }

    const filename =
      mode === 'passport'
        ? `NextStudio_Passport_${paperSize}.${ext}`
        : mode === 'photoprint'
        ? `NextStudio_PhotoPrint_${paperSize}_${printQuality}DPI.${ext}`
        : mode === 'nid'
        ? `NextStudio_NID_${paperSize}.${ext}`
        : mode === 'lamination'
        ? `NextStudio_LaminateID_${paperSize}.${ext}`
        : `NextStudio_PaperPrint_${paperSize}.${ext}`;

    setIsExporting(true);
    await yieldToPaintFrame();
    try {
      await exportToImage(
        {
          mode,
          paper: currentPaper,
          orientation,
          margins: mode === 'passport' ? margins : nidMargins,
          cuttingGuide,
          bleedArea,
          colorProfile,
          dpi: printQuality,
          photos,
          itemPositions: passportItems,
          nid,
          lamination,
          documentSettings,
          photoPrintSettings,
        },
        format,
        filename
      );
    } finally {
      setIsExporting(false);
    }
  };

  // 11. Project Backup & Restore
  const handleExportBackup = () => {
    const currentState: StudioState = {
      mode,
      lang,
      theme,
      photoPreset,
      customPhotoWidth,
      customPhotoHeight,
      paperSize,
      customPaperWidth,
      customPaperHeight,
      orientation,
      layoutMode,
      manualCount,
      margins,
      cuttingGuide,
      bleedArea,
      colorProfile,
      printQuality,
      photos,
      activePhotoIndex,
      placedItems,
      selectedItemId,
      nid,
      nidMargins,
      documentSettings,
      lamination,
      photoPrintSettings,
      cvData,
      readyDocState,
    };
    exportProjectAsJson(currentState);
  };

  const handleImportBackup = async (file: File) => {
    try {
      const imported = await importProjectFromJson(file);
      if (imported.mode) setMode(imported.mode);
      if (imported.photos) setPhotos(imported.photos);
      if (imported.nid) setNid(imported.nid);
      if (imported.margins) setMargins(imported.margins);
      if (imported.paperSize) setPaperSize(imported.paperSize);
      if (imported.customPaperWidth) setCustomPaperWidth(imported.customPaperWidth);
      if (imported.customPaperHeight) setCustomPaperHeight(imported.customPaperHeight);
      if (imported.photoPreset) setPhotoPreset(imported.photoPreset);
      if (imported.layoutMode) setLayoutMode(imported.layoutMode);
      if (imported.manualCount) setManualCount(imported.manualCount);
      if (imported.documentSettings) {
        setDocumentSettings({
          ...DEFAULT_DOCUMENT_SETTINGS,
          ...imported.documentSettings,
        });
      }
      if (imported.photoPrintSettings) {
        setPhotoPrintSettings({
          ...DEFAULT_PHOTO_PRINT_SETTINGS,
          ...imported.photoPrintSettings,
        });
      }
      if (imported.lamination) {
        setLamination({
          ...DEFAULT_LAMINATION_SETTINGS,
          ...imported.lamination,
        });
      }
      if (imported.cvData) {
        setCvData({
          ...createEmptyCvData(
            imported.cvData.templateId || 'classic-plain',
            imported.cvData.cvLang || 'en'
          ),
          ...imported.cvData,
        });
      }
      if (imported.readyDocState) {
        setReadyDocState({
          ...createDefaultReadyDocState(),
          ...imported.readyDocState,
        });
      }
    } catch (err) {
      console.error('Failed to restore project from file:', err);
    }
  };

  const handleResetCustomStudioOnly = () => {
    for (const a of customStudioState.uploadedAssets) {
      if (a.kind === 'video' && a.src.startsWith('blob:')) {
        URL.revokeObjectURL(a.src);
      }
    }
    const fresh = createDefaultCustomStudioState();
    setCustomStudioState(fresh);
    setCustomSelectedElementId(null);
    setCustomEditingElementId(null);
    setCustomColorTarget(null);
    setIsEyedropperActive(false);
    setCopiedCustomStyle(null);
    void clearCustomStudioBackup();
  };

  const handleReset = () => {
    handleResetCustomStudioOnly();
    setMargins({ ...DEFAULT_MARGINS });
    setLayoutMode('top-5');
    setPhotoPreset('bd-passport');
    setCuttingGuide('none');
    setPaperSize('a4');
    setCustomPaperWidth(210);
    setCustomPaperHeight(297);
    setOrientation('portrait');
    setPrintQuality(300);
    setColorProfile('srgb');
    setBleedArea(0);
    setPhotos([]);
    setPhotoAllocations({});
    setActivePhotoIndex(0);
    setPlacedItems([]);
    setSelectedItemId(null);
    setPassportPageCount(1);
    setActivePassportPageIndex(0);
    setDocumentSettings(DEFAULT_DOCUMENT_SETTINGS);
    setPhotoPrintSettings(DEFAULT_PHOTO_PRINT_SETTINGS);
    setLamination(DEFAULT_LAMINATION_SETTINGS);
    setCvData(createEmptyCvData('classic-plain', 'en'));
    setReadyDocState(createDefaultReadyDocState());
    setNid((prev) => ({
      ...prev,
      frontImage: '',
      backImage: '',
      processedFrontImage: '',
      processedBackImage: '',
      cardWidth: NID_STANDARD_WIDTH,
      cardHeight: NID_STANDARD_HEIGHT,
      verticalSpacing: 15,
      centerOnPage: true,
      autoWhiteDocument: true,
      docThreshold: 45,
      docContrast: 25,
      frontStraighten: 0,
      backStraighten: 0,
      frontCrop: null,
      backCrop: null,
      frontBrightness: 0,
      backBrightness: 0,
    }));
  };

  // 12. Custom Studio Canva-Style Editor Actions
  const customActivePage = useMemo(
    () =>
      customStudioState.pages.find((p) => p.id === customStudioState.activePageId) ||
      customStudioState.pages[0],
    [customStudioState.pages, customStudioState.activePageId]
  );

  const customSelectedElement = useMemo(
    () =>
      customActivePage?.elements.find((e) => e.id === customSelectedElementId) || null,
    [customActivePage, customSelectedElementId]
  );

  useEffect(() => {
    if (!customSelectedElement || customSelectedElement.type !== 'image') {
      setCustomImageEditView(null);
      setCustomActiveColorEditHex(null);
      setCustomMagicEraserOpen(false);
    }
  }, [customSelectedElement]);

  useEffect(() => {
    if (
      !customSelectedElement ||
      customSelectedElement.type !== 'image' ||
      !customSelectedElement.src
    ) {
      return;
    }
    const targetPageId = customActivePage.id;
    const targetElId = customSelectedElement.id;
    const baseSrc = customSelectedElement.baseSrc || customSelectedElement.src;
    const originalSrc = customSelectedElement.originalSrc || baseSrc;
    const needsBaseInit = !customSelectedElement.baseSrc || !customSelectedElement.originalSrc;
    const needsColors =
      !customSelectedElement.extractedColors || customSelectedElement.extractedColors.length === 0;

    if (!needsBaseInit && !needsColors) return;

    let cancelled = false;
    (async () => {
      const colors = needsColors
        ? await extractColorsFromImageSrc(baseSrc).catch(() => [])
        : customSelectedElement.extractedColors || [];
      if (cancelled) return;
      setCustomStudioState((prev) => ({
        ...prev,
        pages: prev.pages.map((p) =>
          p.id === targetPageId
            ? {
                ...p,
                elements: p.elements.map((el) =>
                  el.id === targetElId
                    ? {
                        ...el,
                        baseSrc: el.baseSrc || baseSrc,
                        originalSrc: el.originalSrc || originalSrc,
                        extractedColors:
                          el.extractedColors && el.extractedColors.length > 0
                            ? el.extractedColors
                            : colors,
                      }
                    : el
                ),
              }
            : p
        ),
      }));
    })();
    return () => {
      cancelled = true;
    };
  }, [
    customActivePage.id,
    customSelectedElement?.id,
    customSelectedElement?.type,
    customSelectedElement?.src,
    customSelectedElement?.baseSrc,
    customSelectedElement?.originalSrc,
    customSelectedElement?.extractedColors,
  ]);

  const insertElementOnCustomPage = (
    el: CustomCanvasElement,
    targetPageId?: string,
    recentId?: string
  ) => {
    const pid = targetPageId || customStudioState.activePageId;
    setCustomStudioState((prev) => ({
      ...prev,
      activePageId: pid,
      recentElementIds: recentId
        ? [recentId, ...prev.recentElementIds.filter((x) => x !== recentId)].slice(0, 8)
        : prev.recentElementIds,
      pages: prev.pages.map((p) =>
        p.id === pid ? { ...p, elements: [...p.elements, el] } : p
      ),
    }));
    setCustomSelectedElementId(el.id);
    setCustomColorTarget(null);
  };

  const handleCustomAddShape = (shapeId: string) => {
    const def = CUSTOM_SHAPES.find((s) => s.id === shapeId) || CUSTOM_SHAPES[0];
    const el: CustomCanvasElement = {
      id: uid('cel'),
      type: 'shape',
      shapeId: def.id,
      x: Math.round((customStudioState.canvasWidthPx - def.defaultW) / 2),
      y: Math.round((customStudioState.canvasHeightPx - def.defaultH) / 2),
      width: def.defaultW,
      height: def.defaultH,
      rotation: 0,
      opacity: 1,
      fill: def.kind === 'line' ? '#111827' : '#94A3B8',
      strokeWidth: 0,
      strokeColor: '#0F172A',
      borderRadius: def.id === 'rounded-rect' ? 14 : 0,
    };
    insertElementOnCustomPage(el, undefined, def.id);
  };

  const handleCustomAddGraphic = (graphicId: string, anim?: CustomAnimationType) => {
    const def = CUSTOM_GRAPHICS.find((g) => g.id === graphicId) || CUSTOM_GRAPHICS[0];
    const el: CustomCanvasElement = {
      id: uid('cel'),
      type: 'graphic',
      graphicId: def.id,
      x: Math.round((customStudioState.canvasWidthPx - def.defaultW) / 2),
      y: Math.round((customStudioState.canvasHeightPx - def.defaultH) / 2),
      width: def.defaultW,
      height: def.defaultH,
      rotation: 0,
      opacity: 1,
      animation: anim || 'none',
    };
    insertElementOnCustomPage(el, undefined, def.id);
  };

  const handleCustomAddFrame = (frameId: string) => {
    const def = CUSTOM_FRAMES.find((f) => f.id === frameId) || CUSTOM_FRAMES[0];
    const el: CustomCanvasElement = {
      id: uid('cel'),
      type: 'frame',
      frameId: def.id,
      x: Math.round((customStudioState.canvasWidthPx - def.defaultW) / 2),
      y: Math.round((customStudioState.canvasHeightPx - def.defaultH) / 2),
      width: def.defaultW,
      height: def.defaultH,
      rotation: 0,
      opacity: 1,
      frameImages: Array.from({ length: def.slots }, () => null),
    };
    insertElementOnCustomPage(el);
  };

  const handleCustomAddText = (opts: {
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
  }) => {
    const family = opts.fontFamily || 'Plus Jakarta Sans';
    const lh = opts.lineHeight ?? 1.25;
    const boxW = Math.min(customStudioState.canvasWidthPx - 60, Math.max(200, Math.round(opts.fontSize * 8.5)));
    const boxH = measureTextBoxHeight({
      text: opts.text,
      isPageNumber: opts.isPageNumber,
      fontFamily: family,
      fontSize: opts.fontSize,
      fontWeight: opts.fontWeight || 'normal',
      letterSpacing: opts.letterSpacing ?? 0,
      lineHeight: lh,
      width: boxW,
    });
    const el: CustomCanvasElement = {
      id: uid('cel'),
      type: 'text',
      text: opts.text,
      isPageNumber: opts.isPageNumber,
      x: Math.round((customStudioState.canvasWidthPx - boxW) / 2),
      y: opts.isPageNumber
        ? customStudioState.canvasHeightPx - 70
        : Math.round((customStudioState.canvasHeightPx - boxH) / 2),
      width: boxW,
      height: boxH,
      rotation: 0,
      opacity: 1,
      fontFamily: family,
      fontSize: opts.fontSize,
      fontWeight: opts.fontWeight || 'normal',
      fontStyle: 'normal',
      textDecoration: 'none',
      textAlign: 'center',
      letterSpacing: opts.letterSpacing ?? 0,
      lineHeight: lh,
      color: opts.color || '#111827',
      textEffect: opts.textEffect || 'none',
      effectColor: opts.effectColor || '#E58D00',
    };
    insertElementOnCustomPage(el);
  };
  const handleCustomAddTextRef = useRef(handleCustomAddText);
  handleCustomAddTextRef.current = handleCustomAddText;

  const handleCustomAddFontCombination = (combo: CustomFontComboItem) => {
    const newElements: CustomCanvasElement[] = combo.parts.map((part) => {
      const lh = part.lineHeight ?? 1.12;
      const boxW =
        part.boxWidth ??
        Math.min(
          customStudioState.canvasWidthPx - 48,
          Math.max(220, Math.round(part.fontSize * 9.5))
        );
      const boxH = measureTextBoxHeight({
        text: part.text,
        fontFamily: part.fontFamily,
        fontSize: part.fontSize,
        fontWeight: part.fontWeight || 'normal',
        fontStyle: part.fontStyle || 'normal',
        letterSpacing: part.letterSpacing ?? 0,
        lineHeight: lh,
        width: boxW,
      });
      return {
        id: uid('cel'),
        type: 'text',
        text: part.text,
        x: Math.round((customStudioState.canvasWidthPx - boxW) / 2),
        y: Math.round((customStudioState.canvasHeightPx - boxH) / 2 + (part.offsetY ?? 0)),
        width: boxW,
        height: boxH,
        rotation: part.tiltDeg || 0,
        opacity: 1,
        fontFamily: part.fontFamily,
        fontSize: part.fontSize,
        fontWeight: part.fontWeight || 'bold',
        fontStyle: part.fontStyle || 'normal',
        textDecoration: 'none',
        textAlign: 'center',
        textTransform: part.textTransform || 'none',
        letterSpacing: part.letterSpacing ?? 0,
        lineHeight: lh,
        color: part.color,
        textEffect: part.textEffect || 'none',
        effectColor: part.effectColor || '#E58D00',
      };
    });

    if (newElements.length === 0) return;
    setCustomStudioState((prev) => ({
      ...prev,
      pages: prev.pages.map((p) =>
        p.id === prev.activePageId
          ? { ...p, elements: [...p.elements, ...newElements] }
          : p
      ),
    }));
    setCustomSelectedElementId(newElements[0].id);
    setCustomColorTarget(null);
  };

  const handleUpdateCustomDownloadSettings = (next: CustomDownloadSettings) => {
    setCustomDownloadSettings(next);
    persistCustomDownloadSettings(next);
  };

  const handleExecuteCustomDownload = async () => {
    const exportNode = document.getElementById('custom-clean-export-node');
    if (!exportNode) return;
    const visiblePages = customStudioState.pages.filter((p) => !p.hidden);
    const activeIdx = Math.max(
      0,
      visiblePages.findIndex((p) => p.id === customStudioState.activePageId)
    );
    setIsExporting(true);
    setCustomExportProgress(lang === 'bn' ? 'প্রস্তুত হচ্ছে...' : 'Preparing...');
    await yieldToPaintFrame();
    try {
      await exportCustomStudioWithSettings(
        exportNode,
        customStudioState,
        customDownloadSettings,
        activeIdx,
        (lbl) => setCustomExportProgress(lbl)
      );
      setCustomDownloadModalOpen(false);
    } finally {
      setIsExporting(false);
      setCustomExportProgress('');
    }
  };

  const handlePrintCustomPages = (pageIndexes: number[]) => {
    setCustomPrintPageIndexes(pageIndexes.length > 0 ? pageIndexes : null);
    setCustomDownloadModalOpen(false);
    window.setTimeout(() => {
      handleDirectPrint();
    }, 80);
  };

  const handleCustomApplyTemplate = (templateId: string) => {
    const tpl = CUSTOM_STARTER_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    const preset = CUSTOM_CANVAS_PRESETS.find((p) => p.id === tpl.presetId);
    const stampedElements: CustomCanvasElement[] = tpl.elements.map((item) => ({
      ...item,
      id: uid('cel'),
      frameImages: item.frameImages ? [...item.frameImages] : undefined,
    }));
    setCustomStudioState((prev) => ({
      ...prev,
      ...(preset
        ? {
            presetId: preset.id,
            canvasWidthPx: preset.widthPx,
            canvasHeightPx: preset.heightPx,
            canvasWidthMm: preset.widthMm,
            canvasHeightMm: preset.heightMm,
          }
        : {}),
      pages: prev.pages.map((p) =>
        p.id === prev.activePageId
          ? {
              ...p,
              title: lang === 'bn' ? tpl.nameBn : tpl.nameEn,
              background: tpl.background,
              elements: stampedElements,
            }
          : p
      ),
    }));
    setCustomSelectedElementId(null);
    setCustomEditingElementId(null);
    setCustomColorTarget(null);
  };

  const placeCustomAssetOnPage = (
    asset: CustomUploadedAsset,
    targetPageId?: string,
    dropX?: number,
    dropY?: number
  ) => {
    const maxW = Math.round(customStudioState.canvasWidthPx * 0.55);
    const ratio = asset.width && asset.height ? asset.width / asset.height : 1.33;
    const w = Math.max(120, Math.min(maxW, asset.width || 320));
    const h = Math.max(40, Math.round(w / Math.max(0.15, ratio)));
    const x =
      typeof dropX === 'number'
        ? Math.max(0, Math.round(dropX - w / 2))
        : Math.round((customStudioState.canvasWidthPx - w) / 2);
    const y =
      typeof dropY === 'number'
        ? Math.max(0, Math.round(dropY - h / 2))
        : Math.round((customStudioState.canvasHeightPx - h) / 2);

    const el: CustomCanvasElement = {
      id: uid('cel'),
      type: asset.kind === 'video' ? 'video' : 'image',
      src: asset.src,
      baseSrc: asset.kind === 'image' ? asset.src : undefined,
      originalSrc: asset.kind === 'image' ? asset.src : undefined,
      extractedColors: asset.extractedColors,
      mediaAssetId: asset.id,
      x,
      y,
      width: w,
      height: h,
      rotation: 0,
      opacity: 1,
      objectFit: 'cover',
      muted: true,
      loop: true,
    };
    insertElementOnCustomPage(el, targetPageId);
  };

  const handleCustomUploadMediaFiles = async (
    files: FileList | File[],
    placeOnPageId?: string,
    dropX?: number,
    dropY?: number
  ) => {
    const arr = Array.from(files);
    for (const file of arr) {
      const isVideo = file.type.startsWith('video/');
      const isImage = file.type.startsWith('image/');
      if (!isVideo && !isImage) continue;

      const assetId = uid('cmedia');
      if (isVideo) {
        await saveCustomVideoBlob(assetId, file);
        const blobUrl = URL.createObjectURL(file);
        const asset: CustomUploadedAsset = {
          id: assetId,
          kind: 'video',
          name: file.name || 'video.mp4',
          src: blobUrl,
          mimeType: file.type,
          width: 480,
          height: 270,
          createdAt: Date.now(),
        };
        setCustomStudioState((prev) => ({
          ...prev,
          uploadedAssets: [asset, ...prev.uploadedAssets],
        }));
        if (placeOnPageId) {
          placeCustomAssetOnPage(asset, placeOnPageId, dropX, dropY);
        }
      } else {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        if (!dataUrl) continue;
        const [dims, extractedColors] = await Promise.all([
          getImageDimensions(dataUrl).catch(() => ({ width: 400, height: 400 })),
          extractColorsFromImageSrc(dataUrl),
        ]);
        const asset: CustomUploadedAsset = {
          id: assetId,
          kind: 'image',
          name: file.name || 'photo.png',
          src: dataUrl,
          mimeType: file.type,
          width: dims.width,
          height: dims.height,
          extractedColors,
          createdAt: Date.now(),
        };
        setCustomStudioState((prev) => ({
          ...prev,
          uploadedAssets: [asset, ...prev.uploadedAssets],
        }));
        if (placeOnPageId) {
          placeCustomAssetOnPage(asset, placeOnPageId, dropX, dropY);
        }
      }
    }
  };
  const handleCustomUploadMediaRef = useRef(handleCustomUploadMediaFiles);
  handleCustomUploadMediaRef.current = handleCustomUploadMediaFiles;

  const handleCustomUploadFontFiles = async (files: FileList | File[]) => {
    for (const file of Array.from(files)) {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      if (!dataUrl) continue;
      const baseName = file.name.replace(/\.(ttf|otf|woff2?|TTF|OTF|WOFF2?)$/, '').trim() || 'CustomFont';
      const fontAsset: CustomFontAsset = {
        id: uid('cfont'),
        familyName: baseName,
        fileName: file.name,
        dataUrl,
      };
      const ok = await registerOfflineFontFace(fontAsset);
      if (ok) {
        setCustomStudioState((prev) => ({
          ...prev,
          customFonts: [fontAsset, ...prev.customFonts.filter((f) => f.familyName !== baseName)],
          pages: customSelectedElementId
            ? prev.pages.map((p) =>
                p.id === prev.activePageId
                  ? {
                      ...p,
                      elements: p.elements.map((el) =>
                        el.id === customSelectedElementId && el.type === 'text'
                          ? { ...el, fontFamily: baseName }
                          : el
                      ),
                    }
                  : p
              )
            : prev.pages,
        }));
      }
    }
  };

  const handleCustomUpdateElement = (
    pageId: string,
    elementId: string,
    patch: Partial<CustomCanvasElement>
  ) => {
    const typographyTouched =
      patch.height === undefined &&
      (patch.text !== undefined ||
        patch.fontSize !== undefined ||
        patch.fontFamily !== undefined ||
        patch.fontWeight !== undefined ||
        patch.fontStyle !== undefined ||
        patch.lineHeight !== undefined ||
        patch.letterSpacing !== undefined ||
        patch.textTransform !== undefined ||
        patch.listStyle !== undefined);

    setCustomStudioState((prev) => ({
      ...prev,
      pages: prev.pages.map((p) =>
        p.id === pageId
          ? {
              ...p,
              elements: p.elements.map((el) => {
                if (el.id !== elementId) return el;
                const merged = { ...el, ...patch };
                if (el.type === 'text' && typographyTouched) {
                  merged.height = measureTextBoxHeight(merged);
                }
                return merged;
              }),
            }
          : p
      ),
    }));
  };

  const handleCustomApplyColor = (color: string) => {
    if (!customColorTarget) return;
    if (customColorTarget.kind === 'page-bg') {
      setCustomStudioState((prev) => ({
        ...prev,
        pages: prev.pages.map((p) =>
          p.id === customColorTarget.pageId ? { ...p, background: color } : p
        ),
      }));
      return;
    }
    const targetElId = customColorTarget.elementId;
    const patch: Partial<CustomCanvasElement> =
      customColorTarget.kind === 'text'
        ? { color }
        : customColorTarget.kind === 'fill'
        ? { fill: color }
        : customColorTarget.kind === 'stroke'
        ? { strokeColor: color, strokeWidth: Math.max(2, customSelectedElement?.strokeWidth || 2) }
        : { effectColor: color };

    handleCustomUpdateElement(customStudioState.activePageId, targetElId, patch);
  };

  const handleCustomStartEyedropper = async () => {
    const winWithEye = window as Window & {
      EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> };
    };
    if (winWithEye.EyeDropper) {
      try {
        const dropper = new winWithEye.EyeDropper();
        const result = await dropper.open();
        if (result?.sRGBHex) {
          handleCustomApplyColor(result.sRGBHex);
          setIsEyedropperActive(false);
          return;
        }
      } catch {
        // User pressed Esc or browser blocked; fall back to stage sampling
      }
    }
    setIsEyedropperActive((v) => !v);
  };

  const applyCustomImagePipeline = (
    el: CustomCanvasElement,
    pageId: string,
    nextAdj: CustomImageAdjustments,
    nextFilter: CustomImageFilterId,
    nextFilterIntensity: number,
    nextStyleMatch: CustomStyleMatchId
  ) => {
    const baseSrc = el.baseSrc || el.src;
    if (!baseSrc) return;

    // Immediately save adjustment/filter/style metadata for instant UI feedback
    handleCustomUpdateElement(pageId, el.id, {
      baseSrc,
      originalSrc: el.originalSrc || baseSrc,
      imageAdjustments: nextAdj,
      imageFilter: nextFilter,
      imageFilterIntensity: nextFilterIntensity,
      styleMatch: nextStyleMatch,
    });

    if (customImageRenderTimerRef.current) {
      window.clearTimeout(customImageRenderTimerRef.current);
      customImageRenderTimerRef.current = null;
    }

    const seq = ++customImageRenderSeqRef.current;

    const runRender = async (cutoutOverride?: string) => {
      try {
        const previewUrl = await renderEditedCustomImage(baseSrc, {
          adjustments: nextAdj,
          filterId: nextFilter,
          filterIntensity: nextFilterIntensity,
          styleMatch: nextStyleMatch,
          cutoutSrc: cutoutOverride ?? el.cutoutSrc,
          maxDim: 820,
        });
        if (customImageRenderSeqRef.current !== seq) return;
        handleCustomUpdateElement(pageId, el.id, {
          src: previewUrl,
          ...(cutoutOverride ? { cutoutSrc: cutoutOverride } : {}),
        });

        // Upgrade asynchronously to crisp 1800px HD result
        customImageRenderTimerRef.current = window.setTimeout(async () => {
          try {
            const hdUrl = await renderEditedCustomImage(baseSrc, {
              adjustments: nextAdj,
              filterId: nextFilter,
              filterIntensity: nextFilterIntensity,
              styleMatch: nextStyleMatch,
              cutoutSrc: cutoutOverride ?? el.cutoutSrc,
              maxDim: 1800,
            });
            if (customImageRenderSeqRef.current !== seq) return;
            handleCustomUpdateElement(pageId, el.id, { src: hdUrl });
          } catch {
            // Keep fast preview URL if HD render fails
          }
        }, 160);
      } catch {
        // Ignore transient decode failure
      }
    };

    if ((nextAdj.selectTarget === 'foreground' || nextAdj.selectTarget === 'background') && !el.cutoutSrc) {
      setCustomImageProcessing(true);
      setCustomImageProcessingLabel(
        lang === 'bn' ? 'সাবজেক্ট আলাদা করা হচ্ছে...' : 'Detecting subject mask...'
      );
      removeBackgroundUniversal(baseSrc, { subjectMode: 'auto' })
        .then((res) => runRender(res.cutoutDataUrl))
        .catch(() => runRender())
        .finally(() => {
          setCustomImageProcessing(false);
          setCustomImageProcessingLabel('');
        });
    } else {
      window.setTimeout(() => void runRender(), 35);
    }
  };

  const handleCustomImageUpdateAdjustments = (nextAdj: CustomImageAdjustments) => {
    if (!customSelectedElement || customSelectedElement.type !== 'image') return;
    applyCustomImagePipeline(
      customSelectedElement,
      customActivePage.id,
      nextAdj,
      customSelectedElement.imageFilter || 'none',
      customSelectedElement.imageFilterIntensity ?? 100,
      customSelectedElement.styleMatch || 'none'
    );
  };

  const handleCustomImageUpdateFilter = (filterId: CustomImageFilterId, intensity?: number) => {
    if (!customSelectedElement || customSelectedElement.type !== 'image') return;
    const nextInt = intensity ?? customSelectedElement.imageFilterIntensity ?? 100;
    applyCustomImagePipeline(
      customSelectedElement,
      customActivePage.id,
      customSelectedElement.imageAdjustments || DEFAULT_IMAGE_ADJUSTMENTS,
      filterId,
      nextInt,
      customSelectedElement.styleMatch || 'none'
    );
  };

  const handleCustomImageUpdateStyleMatch = (styleId: CustomStyleMatchId) => {
    if (!customSelectedElement || customSelectedElement.type !== 'image') return;
    applyCustomImagePipeline(
      customSelectedElement,
      customActivePage.id,
      customSelectedElement.imageAdjustments || DEFAULT_IMAGE_ADJUSTMENTS,
      customSelectedElement.imageFilter || 'none',
      customSelectedElement.imageFilterIntensity ?? 100,
      styleId
    );
  };

  const handleCustomImageAutoAdjust = async () => {
    if (!customSelectedElement || customSelectedElement.type !== 'image') return;
    const baseSrc = customSelectedElement.baseSrc || customSelectedElement.src;
    if (!baseSrc) return;
    setCustomImageProcessing(true);
    setCustomImageProcessingLabel(
      lang === 'bn' ? 'অটো ব্যালেন্স করা হচ্ছে...' : 'Auto-adjusting tone & balance...'
    );
    try {
      const nextAdj = await computeAutoAdjustments(baseSrc, customSelectedElement.imageAdjustments);
      applyCustomImagePipeline(
        customSelectedElement,
        customActivePage.id,
        nextAdj,
        customSelectedElement.imageFilter || 'none',
        customSelectedElement.imageFilterIntensity ?? 100,
        customSelectedElement.styleMatch || 'none'
      );
    } finally {
      setCustomImageProcessing(false);
      setCustomImageProcessingLabel('');
    }
  };

  const handleCustomImageResetAdjustments = () => {
    if (!customSelectedElement || customSelectedElement.type !== 'image') return;
    const resetAdj: CustomImageAdjustments = {
      ...DEFAULT_IMAGE_ADJUSTMENTS,
      selectTarget: customSelectedElement.imageAdjustments?.selectTarget || 'all',
    };
    applyCustomImagePipeline(
      customSelectedElement,
      customActivePage.id,
      resetAdj,
      customSelectedElement.imageFilter || 'none',
      customSelectedElement.imageFilterIntensity ?? 100,
      customSelectedElement.styleMatch || 'none'
    );
    setCustomActiveColorEditHex(null);
  };

  const handleCustomImageRevertToOriginal = async () => {
    if (!customSelectedElement || customSelectedElement.type !== 'image') return;
    const orig = customSelectedElement.originalSrc || customSelectedElement.baseSrc || customSelectedElement.src;
    if (!orig) return;
    if (customImageRenderTimerRef.current) {
      window.clearTimeout(customImageRenderTimerRef.current);
      customImageRenderTimerRef.current = null;
    }
    customImageRenderSeqRef.current++;
    const colors = await extractColorsFromImageSrc(orig).catch(
      () => customSelectedElement.extractedColors || []
    );
    handleCustomUpdateElement(customActivePage.id, customSelectedElement.id, {
      src: orig,
      baseSrc: orig,
      originalSrc: orig,
      cutoutSrc: undefined,
      extractedColors: colors,
      imageAdjustments: DEFAULT_IMAGE_ADJUSTMENTS,
      imageFilter: 'none',
      imageFilterIntensity: 100,
      styleMatch: 'none',
    });
    setCustomActiveColorEditHex(null);
  };

  const handleCustomImageBgRemover = async () => {
    if (!customSelectedElement || customSelectedElement.type !== 'image') return;
    const targetPageId = customActivePage.id;
    const elSnapshot = customSelectedElement;
    const baseSrc = elSnapshot.baseSrc || elSnapshot.src;
    if (!baseSrc) return;

    setCustomImageProcessing(true);
    setCustomImageProcessingLabel(
      lang === 'bn' ? 'ব্যাকগ্রাউন্ড রিমুভ হচ্ছে...' : 'Removing background HD...'
    );
    try {
      const res = await removeBackgroundUniversal(baseSrc, {
        subjectMode: 'auto',
        onProgress: (upd) => {
          setCustomImageProcessingLabel(lang === 'bn' ? upd.labelBn : upd.labelEn);
        },
      });
      const colors = await extractColorsFromImageSrc(res.cutoutDataUrl).catch(
        () => elSnapshot.extractedColors || []
      );
      const rendered = await renderEditedCustomImage(res.cutoutDataUrl, {
        adjustments: elSnapshot.imageAdjustments,
        filterId: elSnapshot.imageFilter,
        filterIntensity: elSnapshot.imageFilterIntensity,
        styleMatch: elSnapshot.styleMatch,
        cutoutSrc: res.cutoutDataUrl,
        maxDim: 1800,
      });
      handleCustomUpdateElement(targetPageId, elSnapshot.id, {
        src: rendered,
        baseSrc: res.cutoutDataUrl,
        originalSrc: elSnapshot.originalSrc || baseSrc,
        cutoutSrc: res.cutoutDataUrl,
        extractedColors: colors,
      });
    } catch {
      // Non-fatal; keep existing image
    } finally {
      setCustomImageProcessing(false);
      setCustomImageProcessingLabel('');
    }
  };

  const handleCustomImageUpscale = async () => {
    if (!customSelectedElement || customSelectedElement.type !== 'image') return;
    const targetPageId = customActivePage.id;
    const elSnapshot = customSelectedElement;
    const baseSrc = elSnapshot.baseSrc || elSnapshot.src;
    if (!baseSrc) return;

    setCustomImageProcessing(true);
    setCustomImageProcessingLabel(
      lang === 'bn' ? 'HD কোয়ালিটি আপস্কেল হচ্ছে...' : 'Upscaling to 2x crisp HD...'
    );
    try {
      const up = await upscaleImageDataUrl(baseSrc, 2);
      const rendered = await renderEditedCustomImage(up.dataUrl, {
        adjustments: elSnapshot.imageAdjustments,
        filterId: elSnapshot.imageFilter,
        filterIntensity: elSnapshot.imageFilterIntensity,
        styleMatch: elSnapshot.styleMatch,
        cutoutSrc: elSnapshot.cutoutSrc,
        maxDim: 2200,
      });
      handleCustomUpdateElement(targetPageId, elSnapshot.id, {
        src: rendered,
        baseSrc: up.dataUrl,
        originalSrc: elSnapshot.originalSrc || baseSrc,
      });
    } catch {
      // Keep current image if error
    } finally {
      setCustomImageProcessing(false);
      setCustomImageProcessingLabel('');
    }
  };

  const handleCustomImageMagicLayers = async () => {
    if (!customSelectedElement || customSelectedElement.type !== 'image') return;
    const targetPageId = customActivePage.id;
    const elSnapshot = customSelectedElement;
    const baseSrc = elSnapshot.baseSrc || elSnapshot.src;
    if (!baseSrc) return;

    setCustomImageProcessing(true);
    setCustomImageProcessingLabel(
      lang === 'bn' ? 'ম্যাজিক লেয়ার আলাদা করা হচ্ছে...' : 'Splitting Foreground & Background layers...'
    );
    try {
      const cutout =
        elSnapshot.cutoutSrc ||
        (await removeBackgroundUniversal(baseSrc, { subjectMode: 'auto' })).cutoutDataUrl;
      const bgPlate = await buildInpaintedBackgroundPlate(baseSrc, cutout);
      const [bgColors, fgColors] = await Promise.all([
        extractColorsFromImageSrc(bgPlate).catch(() => []),
        extractColorsFromImageSrc(cutout).catch(() => []),
      ]);

      const bgEl: CustomCanvasElement = {
        ...elSnapshot,
        src: bgPlate,
        baseSrc: bgPlate,
        originalSrc: bgPlate,
        cutoutSrc: undefined,
        extractedColors: bgColors,
        imageAdjustments: DEFAULT_IMAGE_ADJUSTMENTS,
        imageFilter: 'none',
        styleMatch: 'none',
      };
      const fgEl: CustomCanvasElement = {
        ...elSnapshot,
        id: uid('cel'),
        x: elSnapshot.x + 12,
        y: elSnapshot.y + 12,
        src: cutout,
        baseSrc: cutout,
        originalSrc: cutout,
        cutoutSrc: cutout,
        extractedColors: fgColors,
        imageAdjustments: DEFAULT_IMAGE_ADJUSTMENTS,
        imageFilter: 'none',
        styleMatch: 'none',
      };

      setCustomStudioState((prev) => ({
        ...prev,
        pages: prev.pages.map((p) => {
          if (p.id !== targetPageId) return p;
          const nextElements: CustomCanvasElement[] = [];
          for (const item of p.elements) {
            if (item.id === elSnapshot.id) {
              nextElements.push(bgEl, fgEl);
            } else {
              nextElements.push(item);
            }
          }
          return { ...p, elements: nextElements };
        }),
      }));
      setCustomSelectedElementId(fgEl.id);
    } catch {
      // Non-fatal
    } finally {
      setCustomImageProcessing(false);
      setCustomImageProcessingLabel('');
    }
  };

  const handleCustomImageApplyGeneratedBg = async (opts: {
    bgType: BgRemoverBackdropType;
    solidColor: string;
    gradientId: BgRemoverGradientId;
    sceneId: BgRemoverSceneId;
    shadowMode: BgRemoverShadowMode;
    stickerOutlinePx: number;
  }) => {
    if (!customSelectedElement || customSelectedElement.type !== 'image') return;
    const targetPageId = customActivePage.id;
    const elSnapshot = customSelectedElement;
    const baseSrc = elSnapshot.baseSrc || elSnapshot.src;
    if (!baseSrc) return;

    setCustomImageProcessing(true);
    setCustomImageProcessingLabel(
      lang === 'bn' ? 'নতুন স্টুডিও ব্যাকগ্রাউন্ড তৈরি হচ্ছে...' : 'Generating studio backdrop...'
    );
    try {
      const cutout =
        elSnapshot.cutoutSrc ||
        (
          await removeBackgroundUniversal(elSnapshot.originalSrc || baseSrc, {
            subjectMode: 'auto',
          })
        ).cutoutDataUrl;
      const composited = await compositeCutoutScene(
        cutout,
        {
          bgType: opts.bgType,
          solidColor: opts.solidColor,
          gradientId: opts.gradientId,
          sceneId: opts.sceneId,
          bgBlur: 0,
          shadowMode: opts.shadowMode,
          shadowOpacity: 62,
          stickerOutlinePx: opts.stickerOutlinePx,
          stickerOutlineColor: '#FFFFFF',
          edgeFeatherPx: 1,
          scale: 1,
          offsetX: 0,
          offsetY: 0,
          aspectRatio: 'original',
        },
        'image/png',
        0.96
      );
      const colors = await extractColorsFromImageSrc(composited).catch(
        () => elSnapshot.extractedColors || []
      );
      const rendered = await renderEditedCustomImage(composited, {
        adjustments: elSnapshot.imageAdjustments,
        filterId: elSnapshot.imageFilter,
        filterIntensity: elSnapshot.imageFilterIntensity,
        styleMatch: elSnapshot.styleMatch,
        cutoutSrc: cutout,
        maxDim: 1800,
      });
      handleCustomUpdateElement(targetPageId, elSnapshot.id, {
        src: rendered,
        baseSrc: composited,
        originalSrc: elSnapshot.originalSrc || baseSrc,
        cutoutSrc: cutout,
        extractedColors: colors,
      });
    } catch {
      // Keep previous image if anything fails
    } finally {
      setCustomImageProcessing(false);
      setCustomImageProcessingLabel('');
    }
  };

  const handleCustomImageMagicEdit = async (modeOrPrompt: string) => {
    if (!customSelectedElement || customSelectedElement.type !== 'image') return;
    const targetPageId = customActivePage.id;
    const elSnapshot = customSelectedElement;
    const baseSrc = elSnapshot.baseSrc || elSnapshot.src;
    if (!baseSrc) return;

    const key = modeOrPrompt.trim().toLowerCase();
    setCustomImageProcessing(true);
    setCustomImageProcessingLabel(
      lang === 'bn' ? 'ম্যাজিক এডিট প্রয়োগ হচ্ছে...' : 'Applying Magic Edit...'
    );
    try {
      const wantWhiteBg =
        key === 'white-bg' ||
        key.includes('white background') ||
        key.includes('সাদা ব্যাকগ্রাউন্ড') ||
        key.includes('সাদা');
      const wantBlueBg =
        key === 'blue-bg' ||
        key.includes('blue background') ||
        key.includes('নীল ব্যাকগ্রাউন্ড') ||
        key.includes('নীল');
      const wantRemoveBg =
        key.includes('remove bg') ||
        key.includes('remove background') ||
        key.includes('ব্যাকগ্রাউন্ড রিমুভ') ||
        key.includes('transparent');

      if (wantWhiteBg || wantBlueBg || wantRemoveBg) {
        const cutout =
          elSnapshot.cutoutSrc ||
          (
            await removeBackgroundUniversal(elSnapshot.originalSrc || baseSrc, {
              subjectMode: 'auto',
            })
          ).cutoutDataUrl;
        const composited = wantRemoveBg
          ? cutout
          : await compositeCutoutScene(
              cutout,
              {
                bgType: 'solid',
                solidColor: wantWhiteBg ? '#FFFFFF' : '#1877F2',
                gradientId: 'warm-amber',
                sceneId: 'cyclorama',
                bgBlur: 0,
                shadowMode: wantRemoveBg ? 'none' : 'contact',
                shadowOpacity: 28,
                stickerOutlinePx: 0,
                stickerOutlineColor: '#FFFFFF',
                edgeFeatherPx: 1,
                scale: 1,
                offsetX: 0,
                offsetY: 0,
                aspectRatio: 'original',
              },
              'image/png',
              0.96
            );
        const colors = await extractColorsFromImageSrc(composited).catch(
          () => elSnapshot.extractedColors || []
        );
        handleCustomUpdateElement(targetPageId, elSnapshot.id, {
          src: composited,
          baseSrc: composited,
          originalSrc: elSnapshot.originalSrc || baseSrc,
          cutoutSrc: cutout,
          extractedColors: colors,
        });
        return;
      }

      // Compute tailored tonal preset for built-in smart modes or natural prompt keywords
      let nextAdj: CustomImageAdjustments = {
        ...(elSnapshot.imageAdjustments || DEFAULT_IMAGE_ADJUSTMENTS),
      };
      let nextFilter: CustomImageFilterId = elSnapshot.imageFilter || 'none';

      if (key === 'studio-portrait' || key.includes('portrait') || key.includes('উজ্জ্বল') || key.includes('bright')) {
        const auto = await computeAutoAdjustments(baseSrc, nextAdj);
        nextAdj = {
          ...auto,
          brightness: Math.min(45, (auto.brightness ?? 0) + 10),
          shadows: Math.min(50, (auto.shadows ?? 0) + 14),
          vibrance: 20,
          sharpness: 22,
          clarity: 14,
        };
        nextFilter = 'natural';
      } else if (key === 'golden-glow' || key.includes('warm') || key.includes('golden') || key.includes('সোনালি')) {
        nextAdj = { ...nextAdj, temperature: 32, brightness: 10, vibrance: 24, saturation: 10 };
        nextFilter = 'warm';
      } else if (key === 'crisp-bw' || key.includes('black and white') || key.includes('b&w') || key.includes('সাদাকালো') || key.includes('mono')) {
        nextAdj = { ...nextAdj, contrast: 28, blacks: -12, whites: 12, clarity: 24, sharpness: 18 };
        nextFilter = 'mono';
      } else if (key === 'product-crisp' || key.includes('product') || key.includes('sharp') || key.includes('শার্প')) {
        nextAdj = { ...nextAdj, contrast: 18, vibrance: 22, sharpness: 38, clarity: 28 };
        nextFilter = 'vivid';
      } else if (key.includes('vintage') || key.includes('ভিন্টেজ')) {
        nextFilter = 'vintage';
      } else if (key.includes('cinema') || key.includes('সিনেমা')) {
        nextFilter = 'cinema';
      } else {
        // Optional AI server route when configured; falls back smoothly to intelligent auto-polish
        let usedAi = false;
        try {
          const resp = await fetch('/api/ai-photo-edit', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              imageDataUrl: baseSrc,
              photoSize: 'passport',
              bgColor: 'none',
              outfitStyle: 'none',
              instructions: ['beautify', 'studio-light'],
              customPrompt: modeOrPrompt,
              qualityMode: 'hd',
            }),
          });
          if (resp.ok) {
            const json = await resp.json();
            if (typeof json?.editedDataUrl === 'string' && json.editedDataUrl.startsWith('data:image')) {
              const colors = await extractColorsFromImageSrc(json.editedDataUrl).catch(() => []);
              handleCustomUpdateElement(targetPageId, elSnapshot.id, {
                src: json.editedDataUrl,
                baseSrc: json.editedDataUrl,
                originalSrc: elSnapshot.originalSrc || baseSrc,
                extractedColors: colors,
                imageAdjustments: DEFAULT_IMAGE_ADJUSTMENTS,
                imageFilter: 'none',
                styleMatch: 'none',
              });
              usedAi = true;
            }
          }
        } catch {
          // Offline or API key absent -> graceful local polish below
        }
        if (usedAi) return;
        nextAdj = await computeAutoAdjustments(baseSrc, nextAdj);
        nextFilter = 'vivid';
      }

      applyCustomImagePipeline(
        elSnapshot,
        targetPageId,
        nextAdj,
        nextFilter,
        100,
        elSnapshot.styleMatch || 'none'
      );
    } finally {
      setCustomImageProcessing(false);
      setCustomImageProcessingLabel('');
    }
  };

  const handleCustomImageMagicEraserApply = async (healedDataUrl: string) => {
    if (!customSelectedElement || customSelectedElement.type !== 'image') return;
    const targetPageId = customActivePage.id;
    const elSnapshot = customSelectedElement;
    const colors = await extractColorsFromImageSrc(healedDataUrl).catch(
      () => elSnapshot.extractedColors || []
    );
    const rendered = await renderEditedCustomImage(healedDataUrl, {
      adjustments: elSnapshot.imageAdjustments,
      filterId: elSnapshot.imageFilter,
      filterIntensity: elSnapshot.imageFilterIntensity,
      styleMatch: elSnapshot.styleMatch,
      cutoutSrc: elSnapshot.cutoutSrc,
      maxDim: 1800,
    });
    handleCustomUpdateElement(targetPageId, elSnapshot.id, {
      src: rendered,
      baseSrc: healedDataUrl,
      originalSrc: elSnapshot.originalSrc || elSnapshot.baseSrc || elSnapshot.src,
      extractedColors: colors,
    });
    setCustomMagicEraserOpen(false);
  };

  const handleCustomReplaceImageFile = async (file: File) => {
    if (!customSelectedElement || customSelectedElement.type !== 'image') return;
    const targetPageId = customActivePage.id;
    const elSnapshot = customSelectedElement;
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    if (!dataUrl) return;
    const [dims, extractedColors] = await Promise.all([
      getImageDimensions(dataUrl).catch(() => ({ width: elSnapshot.width, height: elSnapshot.height })),
      extractColorsFromImageSrc(dataUrl),
    ]);
    const ratio = dims.width && dims.height ? dims.width / dims.height : 1;
    const nextHeight = Math.max(40, Math.round(elSnapshot.width / Math.max(0.15, ratio)));
    const asset: CustomUploadedAsset = {
      id: uid('cmedia'),
      kind: 'image',
      name: file.name || 'replaced-photo.png',
      src: dataUrl,
      mimeType: file.type,
      width: dims.width,
      height: dims.height,
      extractedColors,
      createdAt: Date.now(),
    };
    setCustomStudioState((prev) => ({
      ...prev,
      uploadedAssets: [asset, ...prev.uploadedAssets],
    }));
    handleCustomUpdateElement(targetPageId, elSnapshot.id, {
      src: dataUrl,
      baseSrc: dataUrl,
      originalSrc: dataUrl,
      cutoutSrc: undefined,
      extractedColors,
      mediaAssetId: asset.id,
      height: nextHeight,
      cropTop: 0,
      cropRight: 0,
      cropBottom: 0,
      cropLeft: 0,
      imageAdjustments: DEFAULT_IMAGE_ADJUSTMENTS,
      imageFilter: 'none',
      imageFilterIntensity: 100,
      styleMatch: 'none',
    });
    setCustomActiveColorEditHex(null);
  };

  const handleCustomCopyElement = async (
    pageId: string,
    elementId: string,
    domNode?: HTMLElement | null
  ) => {
    const pg = customStudioState.pages.find((p) => p.id === pageId);
    const el = pg?.elements.find((e) => e.id === elementId);
    if (!el) return;

    const copiedAt = Date.now();
    windowBlurredSinceCopyRef.current = false;
    const clonedEl: CustomCanvasElement =
      typeof structuredClone === 'function'
        ? structuredClone(el)
        : (JSON.parse(JSON.stringify(el)) as CustomCanvasElement);

    copiedCustomElementRef.current = {
      element: clonedEl,
      copiedAt,
    };

    if (el.type === 'text' && el.text) {
      try {
        await navigator.clipboard?.writeText(el.text);
      } catch {
        // Ignore OS clipboard write error in iframes
      }
      showClipboardNotice(
        'success',
        lang === 'bn'
          ? 'টেক্সট কপি হয়েছে — পেস্ট করতে Ctrl+V বা রাইট-ক্লিক Paste ব্যবহার করুন'
          : 'Text copied — press Ctrl+V or right-click Paste'
      );
      return;
    }

    const targetDom =
      domNode ||
      (typeof document !== 'undefined'
        ? document.querySelector<HTMLElement>(`[data-custom-el-id="${elementId}"]`)
        : null);

    const bakedPng = await bakeCustomElementToPngDataUrl(el, targetDom);
    if (bakedPng) {
      if (copiedCustomElementRef.current?.copiedAt === copiedAt) {
        copiedCustomElementRef.current.bakedPngDataUrl = bakedPng;
      }

      const payload = {
        src: bakedPng,
        fileName: `studio-cropped-${Date.now()}.png`,
        copiedAt,
        osClipboardSynced: false,
        source: 'custom' as const,
        preserveFullCrop: true,
      };
      setCopiedPassportPhoto(payload);
      copiedPassportPhotoRef.current = payload;

      try {
        if (navigator.clipboard && typeof ClipboardItem !== 'undefined') {
          const pngBlob = await dataUrlToPngBlob(bakedPng);
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
          const syncedPayload = { ...payload, osClipboardSynced: true };
          setCopiedPassportPhoto(syncedPayload);
          copiedPassportPhotoRef.current = syncedPayload;
        }
      } catch {
        // Browser may block ClipboardItem in iframes; internal cross-studio clipboard still works
      }

      showClipboardNotice(
        'success',
        lang === 'bn'
          ? 'ছবিটি বর্তমান ক্রপ ও এডিট করা সাইজসহ কপি হয়েছে — ম্যানুয়াল স্টুডিওতে পেস্ট করুন (Ctrl+V)'
          : 'Copied exact cropped & edited image — switch to Manual Studio and click Paste (Ctrl+V)'
      );
    }
  };

  const handleCustomCopyElementRef = useRef(handleCustomCopyElement);
  handleCustomCopyElementRef.current = handleCustomCopyElement;

  const handleCustomPasteToPage = async (pageId: string) => {
    const pasteClonedElement = (srcEl: CustomCanvasElement) => {
      const cw = customStudioState.canvasWidthPx;
      const ch = customStudioState.canvasHeightPx;
      const nextId = uid('cel');
      const cloned: CustomCanvasElement = {
        ...(typeof structuredClone === 'function'
          ? structuredClone(srcEl)
          : (JSON.parse(JSON.stringify(srcEl)) as CustomCanvasElement)),
        id: nextId,
        x: Math.min(Math.max(0, cw - 40), srcEl.x + 24),
        y: Math.min(Math.max(0, ch - 40), srcEl.y + 24),
        locked: false,
      };
      setCustomStudioState((prev) => ({
        ...prev,
        pages: prev.pages.map((p) =>
          p.id === pageId ? { ...p, elements: [...p.elements, cloned] } : p
        ),
      }));
      setCustomSelectedElementId(nextId);
    };

    if (!windowBlurredSinceCopyRef.current) {
      const customCopy = copiedCustomElementRef.current;
      const passportCopy = copiedPassportPhotoRef.current;
      if (customCopy && (!passportCopy?.copiedAt || customCopy.copiedAt >= passportCopy.copiedAt)) {
        pasteClonedElement(customCopy.element);
        return;
      }
      if (passportCopy?.src) {
        const f = await dataUrlToFile(
          passportCopy.src,
          passportCopy.fileName || `pasted-photo-${Date.now()}.png`
        );
        await handleCustomUploadMediaFiles([f], pageId);
        return;
      }
    }

    try {
      if (navigator.clipboard && 'read' in navigator.clipboard) {
        const items = await navigator.clipboard.read();
        for (const item of items) {
          const imgType = item.types.find((t) => t.startsWith('image/'));
          if (imgType) {
            const blob = await item.getType(imgType);
            const file = new File([blob], 'pasted.png', { type: imgType });
            await handleCustomUploadMediaFiles([file], pageId);
            return;
          }
          if (item.types.includes('text/plain')) {
            const blob = await item.getType('text/plain');
            const text = (await blob.text()).trim();
            if (text) {
              handleCustomAddText({ text, fontSize: 28, color: '#111827' });
              return;
            }
          }
        }
      }
    } catch {
      // Clipboard API fallback
    }

    if (copiedCustomElementRef.current) {
      pasteClonedElement(copiedCustomElementRef.current.element);
      return;
    }
    if (copiedPassportPhotoRef.current?.src) {
      const f = await dataUrlToFile(
        copiedPassportPhotoRef.current.src,
        copiedPassportPhotoRef.current.fileName || `pasted-photo-${Date.now()}.png`
      );
      await handleCustomUploadMediaFiles([f], pageId);
      return;
    }

    showClipboardNotice(
      'info',
      lang === 'bn'
        ? 'ছবি বা লেখা পেস্ট করতে Ctrl+V চাপুন।'
        : 'Press Ctrl+V to paste photos or text directly onto the page.'
    );
  };

  const handleCustomPasteToPageRef = useRef(handleCustomPasteToPage);
  handleCustomPasteToPageRef.current = handleCustomPasteToPage;

  const handleFitZoom = () => {
    // Computes ideal zoom for current viewport (exact fit on mobile, 85% default on desktop)
    const w = window.innerWidth;
    if (w < 1024) {
      setZoom(Math.max(0.36, Math.min(0.82, Math.round(((w - 28) / 794) * 100) / 100)));
    } else {
      setZoom(0.85);
    }
  };

  const [mobileTab, setMobileTab] = useState<'preview' | 'controls'>('preview');
  const [isCanvaDrawerOpen, setIsCanvaDrawerOpen] = useState<boolean>(true);
  const [passportInspectorTab, setPassportInspectorTab] = useState<'photos' | 'layout' | 'paper'>('photos');

  const handleCycleCuttingGuide = () => {
    setCuttingGuide((prev) =>
      prev === 'none'
        ? 'scissors'
        : prev === 'scissors'
        ? 'dashed'
        : prev === 'dashed'
        ? 'solid'
        : 'none'
    );
  };

  const handleClearPassportSheet = () => {
    setPhotos([]);
    setPhotoAllocations({});
    setPlacedItems([]);
    setSelectedItemId(null);
    setPassportPageCount(1);
    setActivePassportPageIndex(0);
  };

  const handleAddPassportPage = () => {
    setPassportPageCount((prevCount) => {
      const nextIdx = prevCount;
      setActivePassportPageIndex(nextIdx);
      return prevCount + 1;
    });
    setPassportStageView('sheet');
  };

  const handleDuplicatePassportPage = (pageIdx: number) => {
    const base: PlacedSheetItem[] =
      placedItems.length > 0
        ? placedItems
        : passportItems.map((p) => ({
            id: p.id,
            photoId: p.photoId,
            x: p.x,
            y: p.y,
            width: p.width,
            height: p.height,
            preset: p.preset || photoPreset,
            customPositioned: p.customPositioned,
            pageIndex: p.pageIndex ?? 0,
          }));
    const updated: PlacedSheetItem[] = [];
    for (const item of base) {
      const pIdx = item.pageIndex ?? 0;
      if (pIdx < pageIdx) {
        updated.push(item);
      } else if (pIdx === pageIdx) {
        updated.push(item);
        updated.push({
          ...item,
          id: `placed-dup-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          pageIndex: pageIdx + 1,
        });
      } else {
        updated.push({ ...item, pageIndex: pIdx + 1 });
      }
    }
    setPlacedItems(updated);
    setPassportPageCount((c) => c + 1);
    setActivePassportPageIndex(pageIdx + 1);
  };

  const handleDeletePassportPage = (pageIdx: number) => {
    if (passportPageCount <= 1) {
      handleClearPassportSheet();
      return;
    }
    const base: PlacedSheetItem[] =
      placedItems.length > 0
        ? placedItems
        : passportItems.map((p) => ({
            id: p.id,
            photoId: p.photoId,
            x: p.x,
            y: p.y,
            width: p.width,
            height: p.height,
            preset: p.preset || photoPreset,
            customPositioned: p.customPositioned,
            pageIndex: p.pageIndex ?? 0,
          }));
    const updated = base
      .filter((item) => (item.pageIndex ?? 0) !== pageIdx)
      .map((item) => {
        const pIdx = item.pageIndex ?? 0;
        return pIdx > pageIdx ? { ...item, pageIndex: pIdx - 1 } : item;
      });
    const nextCount = Math.max(1, passportPageCount - 1);
    setPlacedItems(updated);
    setPassportPageCount(nextCount);
    setActivePassportPageIndex((prev) =>
      Math.max(0, Math.min(prev > pageIdx ? prev - 1 : prev, nextCount - 1))
    );
  };

  const handleReorderPassportPage = (fromIdx: number, toIdx: number) => {
    if (
      fromIdx === toIdx ||
      toIdx < 0 ||
      toIdx >= passportPageCount ||
      fromIdx < 0 ||
      fromIdx >= passportPageCount
    ) {
      return;
    }
    const base: PlacedSheetItem[] =
      placedItems.length > 0
        ? placedItems
        : passportItems.map((p) => ({
            id: p.id,
            photoId: p.photoId,
            x: p.x,
            y: p.y,
            width: p.width,
            height: p.height,
            preset: p.preset || photoPreset,
            customPositioned: p.customPositioned,
            pageIndex: p.pageIndex ?? 0,
          }));
    const updated = base.map((item) => {
      const pIdx = item.pageIndex ?? 0;
      if (pIdx === fromIdx) return { ...item, pageIndex: toIdx };
      if (pIdx === toIdx) return { ...item, pageIndex: fromIdx };
      return item;
    });
    setPlacedItems(updated);
    setActivePassportPageIndex(toIdx);
  };

  const leftRailServices: {
    id: StudioMode;
    labelEn: string;
    labelBn: string;
  }[] = [
    {
      id: 'custom',
      labelEn: 'Custom',
      labelBn: 'কাস্টম',
    },
    {
      id: 'mudron',
      labelEn: 'Mudron',
      labelBn: 'মুদ্রণ',
    },
    {
      id: 'photo-editor',
      labelEn: 'Photo Editor',
      labelBn: 'ফটো এডিটর',
    },
    {
      id: 'passport',
      labelEn: 'Manual Studio',
      labelBn: 'ম্যানুয়াল এডিট',
    },
    {
      id: 'bg-remover',
      labelEn: 'Remove BG',
      labelBn: 'রিমোভ বিজি',
    },
    {
      id: 'photoprint',
      labelEn: 'Studio Print',
      labelBn: 'স্টুডিও প্রিন্ট',
    },
    {
      id: 'nid',
      labelEn: 'NID Card',
      labelBn: 'এনআইডি',
    },
    {
      id: 'lamination',
      labelEn: 'Laminate ID',
      labelBn: 'লেমিনেটিং',
    },
    {
      id: 'document',
      labelEn: 'My Files',
      labelBn: 'আমার ফাইল',
    },
    {
      id: 'cv',
      labelEn: 'Job & CV',
      labelBn: 'চাকরি / সিভি',
    },
    {
      id: 'readydocs',
      labelEn: 'Ready Docs',
      labelBn: 'রেডি কাগজ',
    },
    {
      id: 'tools',
      labelEn: 'Tools',
      labelBn: 'সহজটুলস',
    },
  ];

  return (
    <div className="min-h-screen studio-ambient-bg text-slate-900 dark:text-slate-100 flex flex-col font-sans transition-colors">
      {/* Complete On-Screen Interface: 100% hidden when printing so zero UI/shadows bleed onto paper */}
      <div id="screen-ui-root" className="no-print print:hidden flex-1 flex flex-col min-h-screen">
        {/* 1. Global Navigation Header */}
        <Header
          mode={mode}
          setMode={setMode}
          lang={lang}
          setLang={handleSetLang}
          theme={theme}
          setTheme={setTheme}
          onOpenShortcuts={() => setIsShortcutsOpen(true)}
          isSaved={isSaved}
          isProcessing={isExporting}
          onPrint={handleDirectPrint}
          onDownloadPdf={() => void handleDownloadPdf()}
          onDownloadPng={() => handleDownloadImage('png')}
          onDownloadJpg={() => handleDownloadImage('jpeg')}
          onOpenCustomDownload={() => setCustomDownloadModalOpen(true)}
          onReset={handleReset}
          onExportJson={handleExportBackup}
          onImportJson={handleImportBackup}
          zoom={zoom}
          setZoom={setZoom}
          onFitZoom={handleFitZoom}
          canUndo={historyMeta.canUndo}
          canRedo={historyMeta.canRedo}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onResizeClick={() => {
            if (mode === 'tools') setMode('passport');
            setIsCanvaDrawerOpen(true);
            if (mode === 'custom') {
              setCustomColorTarget(null);
              setCustomTab('design');
            } else {
              setPassportInspectorTab('paper');
            }
            setMobileTab('controls');
          }}
        />

        {/* Mobile Tab Switcher Bar (Visible only on < lg screens for print/document modes) */}
        {mode !== 'tools' && mode !== 'photo-editor' && mode !== 'bg-remover' && mode !== 'mudron' && (
        <div className="lg:hidden no-print sticky top-[91px] z-30 glass-bar px-3 py-1.5 flex items-center justify-center">
          <div className="grid grid-cols-2 gap-1 glass-track p-1 rounded-xl w-full max-w-md">
            <button
              type="button"
              onClick={() => setMobileTab('preview')}
              className={`relative py-2 px-3 text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 transition-colors duration-150 active:scale-[0.98] cursor-pointer ${
                mobileTab === 'preview'
                  ? 'text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {mobileTab === 'preview' && (
                <motion.span
                  layoutId="mobileViewSwitchBg"
                  transition={{ type: 'spring', stiffness: 540, damping: 38, mass: 0.5 }}
                  className="absolute inset-0 rounded-lg glass-btn-primary shadow-sm"
                  aria-hidden="true"
                />
              )}
              <span className="relative z-10 flex items-center justify-center gap-1.5">
                <span>
                  {mode === 'custom'
                    ? lang === 'bn'
                      ? 'কাস্টম ডিজাইন'
                      : 'Custom Canvas'
                    : mode === 'cv'
                    ? lang === 'bn'
                      ? 'সিভি প্রিভিউ'
                      : 'CV Preview'
                    : mode === 'readydocs'
                    ? lang === 'bn'
                      ? 'কাগজ প্রিভিউ'
                      : 'Doc Preview'
                    : lang === 'bn'
                    ? 'পেপার প্রিভিউ'
                    : 'Paper Preview'}
                </span>
                {mode === 'passport' && placedItems.length > 0 && (
                  <span className="text-[11px] font-mono tabular-nums opacity-85">
                    ({placedItems.length})
                  </span>
                )}
                {mode === 'photoprint' && photoPrintSettings.slots.some(Boolean) && (
                  <span className="text-[11px] font-mono tabular-nums opacity-85">
                    ({photoPrintSettings.slots.filter(Boolean).length})
                  </span>
                )}
                {mode === 'document' && documentSettings.pages.length > 0 && (
                  <span className="text-[11px] font-mono tabular-nums opacity-85">
                    ({documentSettings.pages.length})
                  </span>
                )}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('controls')}
              className={`relative py-2 px-3 text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 transition-colors duration-150 active:scale-[0.98] cursor-pointer ${
                mobileTab === 'controls'
                  ? 'text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {mobileTab === 'controls' && (
                <motion.span
                  layoutId="mobileViewSwitchBg"
                  transition={{ type: 'spring', stiffness: 540, damping: 38, mass: 0.5 }}
                  className="absolute inset-0 rounded-lg glass-btn-primary shadow-sm"
                  aria-hidden="true"
                />
              )}
              <span className="relative z-10">{lang === 'bn' ? 'কন্ট্রোল ও সেটিংস' : 'Controls & Settings'}</span>
            </button>
          </div>
        </div>
        )}

        {/* 2. Main Desktop Workstation Shell */}
        <main className="no-print flex-1 flex flex-col lg:flex-row overflow-hidden w-full pb-24 lg:pb-0 relative">
          {/* Left Vertical Corner Service Rail (Desktop - Reference-Style Soft 3D Clay Oval Bubbles) */}
          <nav
            aria-label={lang === 'bn' ? 'স্টুডিও সার্ভিস নেভিগেশন' : 'Studio Services Navigation'}
            className="hidden lg:flex w-[98px] shrink-0 flex-col justify-between bg-white dark:bg-[#0f172a] border-r border-[#E6EDF7] dark:border-slate-800 py-3 px-2 select-none z-20 lg:h-[calc(100vh-3.5rem)] overflow-y-auto no-scrollbar"
          >
            <div className="flex flex-col items-center gap-2">
              {leftRailServices.map((service) => {
                const isActive = mode === service.id;
                return (
                  <button
                    key={service.id}
                    type="button"
                    onClick={() => {
                      setMode(service.id);
                      setMobileTab('preview');
                      if (service.id !== 'tools' && service.id !== 'photo-editor' && service.id !== 'bg-remover' && service.id !== 'mudron') {
                        setIsCanvaDrawerOpen(true);
                      }
                    }}
                    className={`group w-full py-1.5 px-1 rounded-2xl flex flex-col items-center justify-center gap-1.5 text-center transition-all duration-150 cursor-pointer ${
                      isActive
                        ? 'text-[#1D4ED8] dark:text-blue-300'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                    }`}
                    title={lang === 'bn' ? service.labelBn : service.labelEn}
                  >
                    <ClayIconBubble size="oval" active={isActive}>
                      <StudioServiceIcon mode={service.id} className="w-[26px] h-[26px] shrink-0" />
                    </ClayIconBubble>
                    <span
                      className={`text-[10.5px] leading-tight break-words w-full transition-colors ${
                        isActive ? 'font-bold text-[#1D4ED8] dark:text-blue-300' : 'font-semibold text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {lang === 'bn' ? service.labelBn : service.labelEn}
                    </span>
                  </button>
                );
              })}
            </div>

            {mode !== 'tools' && mode !== 'mudron' && (
              <div className="flex flex-col items-center pt-2.5 mt-2 border-t border-[#E6EDF7] dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsCanvaDrawerOpen((v) => !v)}
                  className="w-full py-1.5 px-1 rounded-full text-slate-500 dark:text-slate-400 hover:bg-[#EEF4FF] dark:hover:bg-slate-800 hover:text-[#2563EB] dark:hover:text-blue-300 flex items-center justify-center transition cursor-pointer"
                  title={
                    isCanvaDrawerOpen
                      ? lang === 'bn'
                        ? 'প্যানেল লুকান'
                        : 'Collapse Panel'
                      : lang === 'bn'
                      ? 'প্যানেল দেখান'
                      : 'Expand Panel'
                  }
                >
                  {isCanvaDrawerOpen ? (
                    <ChevronLeft className="w-4 h-4" />
                  ) : (
                    <ChevronRight className="w-4 h-4" />
                  )}
                </button>
              </div>
            )}
          </nav>

          {mode === 'mudron' ? (
            <div key="mudron-workspace" className="flex-1 flex flex-col overflow-hidden w-full studio-stage-enter">
              <MudronWorkspace lang={lang} />
            </div>
          ) : mode === 'photo-editor' ? (
            <div key="photo-editor-workspace" className="flex-1 flex flex-col overflow-hidden w-full studio-stage-enter">
              <AiPhotoEditorWorkspace
                lang={lang}
                onSendToPassportSheet={async ({ imageDataUrl, preset, copies, isCouple }) => {
                  const id = `ai-photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
                  const dims = await getImageDimensions(imageDataUrl);
                  const sheetUrl = isCouple
                    ? await rotateDataUrl90IfLandscape(imageDataUrl)
                    : imageDataUrl;
                  const newPhoto: StudioPhotoItem = {
                    id,
                    rawOriginalSrc: imageDataUrl,
                    originalSrc: imageDataUrl,
                    enhancedSrc: imageDataUrl,
                    unenhancedSrc: imageDataUrl,
                    processedSrc: sheetUrl,
                    useEnhanced: true,
                    isUserCropped: true,
                    fileName: `ai-studio-${preset}.png`,
                    dimensionsLabel: `${dims.width}×${dims.height}`,
                    type: isCouple ? 'couple' : 'individual',
                    adjustments: { ...DEFAULT_ADJUSTMENTS },
                  };
                  const nextPhotos = [...photos, newPhoto];
                  const nextAlloc: PhotoCopyAllocation =
                    preset === 'bd-stamp'
                      ? { sizeMode: 'stamp', passportCount: 0, stampCount: copies }
                      : { sizeMode: 'passport', passportCount: copies, stampCount: 0 };
                  const nextAllocs = {
                    ...photoAllocations,
                    [id]: nextAlloc,
                  };
                  setPhotoPreset(preset);
                  setPhotos(nextPhotos);
                  setPhotoAllocations(nextAllocs);
                  setActivePhotoIndex(nextPhotos.length - 1);
                  syncPlacedItemsFromAllocations(nextPhotos, nextAllocs, preset);
                  setPassportStageView('sheet');
                  setMode('passport');
                  setIsCanvaDrawerOpen(true);
                  setMobileTab('preview');
                }}
                onSendToPhotoPrint={({ imageDataUrl, sizeId }) => {
                  const slotItem: PhotoPrintSlotItem = {
                    id: `pp-ai-${Date.now()}`,
                    imageSrc: imageDataUrl,
                    name: `AI Studio ${sizeId.toUpperCase()}`,
                    rotation: 0,
                    fitMode: 'cover',
                  };
                  setPhotoPrintSettings((prev) => ({
                    ...prev,
                    sizeId,
                    fillMode: 'repeat-all',
                    slots: [slotItem],
                  }));
                  setMode('photoprint');
                  setIsCanvaDrawerOpen(true);
                  setMobileTab('preview');
                }}
                onUniversalCopy={(src, name, preserve) =>
                  universalCopyImage(src, name || 'ai-photo.png', 'photo-editor', preserve ?? true)
                }
                onUniversalPaste={universalReadClipboardImage}
                hasCopiedImage={Boolean(copiedPassportPhoto)}
              />
            </div>
          ) : mode === 'bg-remover' ? (
            <div key="bg-remover-workspace" className="flex-1 flex flex-col overflow-hidden w-full studio-stage-enter">
              <BgRemoverWorkspace
                lang={lang}
                onSendToPassportSheet={async (imageDataUrl, fileName) => {
                  const id = `bgr-pass-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
                  const dims = await getImageDimensions(imageDataUrl).catch(() => ({ width: 800, height: 1000 }));
                  const newPhoto: StudioPhotoItem = {
                    id,
                    rawOriginalSrc: imageDataUrl,
                    originalSrc: imageDataUrl,
                    enhancedSrc: imageDataUrl,
                    unenhancedSrc: imageDataUrl,
                    processedSrc: imageDataUrl,
                    useEnhanced: false,
                    isUserCropped: false,
                    fileName: fileName || 'nobg-passport.png',
                    dimensionsLabel: `${dims.width}×${dims.height}`,
                    type: 'individual',
                    adjustments: { ...DEFAULT_ADJUSTMENTS },
                  };
                  const nextPhotos = [...photos, newPhoto];
                  const nextAllocs = {
                    ...photoAllocations,
                    [id]: { ...defaultPhotoAlloc },
                  };
                  setPhotos(nextPhotos);
                  setPhotoAllocations(nextAllocs);
                  setActivePhotoIndex(nextPhotos.length - 1);
                  syncPlacedItemsFromAllocations(nextPhotos, nextAllocs, photoPreset);
                  setPassportStageView('sheet');
                  setMode('passport');
                  setIsCanvaDrawerOpen(true);
                  setMobileTab('preview');
                }}
                onSendToPhotoPrint={(imageDataUrl, fileName) => {
                  const slotItem: PhotoPrintSlotItem = {
                    id: `pp-bgr-${Date.now()}`,
                    imageSrc: imageDataUrl,
                    name: fileName || 'Cutout Print',
                    rotation: 0,
                    fitMode: 'contain',
                  };
                  setPhotoPrintSettings((prev) => ({
                    ...prev,
                    fillMode: 'repeat-all',
                    slots: [slotItem],
                  }));
                  setMode('photoprint');
                  setIsCanvaDrawerOpen(true);
                  setMobileTab('preview');
                }}
                onSendToCustomCanvas={async (imageDataUrl, fileName) => {
                  const assetId = uid('cmedia');
                  const [dims, extractedColors] = await Promise.all([
                    getImageDimensions(imageDataUrl).catch(() => ({ width: 500, height: 500 })),
                    extractColorsFromImageSrc(imageDataUrl),
                  ]);
                  const asset: CustomUploadedAsset = {
                    id: assetId,
                    kind: 'image',
                    name: fileName || 'cutout.png',
                    src: imageDataUrl,
                    mimeType: 'image/png',
                    width: dims.width,
                    height: dims.height,
                    extractedColors,
                    createdAt: Date.now(),
                  };
                  setCustomStudioState((prev) => ({
                    ...prev,
                    uploadedAssets: [asset, ...prev.uploadedAssets],
                  }));
                  placeCustomAssetOnPage(asset, customActivePage.id);
                  setMode('custom');
                  setCustomTab('uploads');
                  setIsCanvaDrawerOpen(true);
                  setMobileTab('preview');
                }}
                onUniversalCopy={(src, name, preserve) =>
                  universalCopyImage(src, name || 'cutout.png', 'bg-remover', preserve ?? true)
                }
                onUniversalPaste={universalReadClipboardImage}
                hasCopiedImage={Boolean(copiedPassportPhoto)}
              />
            </div>
          ) : mode === 'tools' ? (
            <div key="tools-workspace" className="flex-1 flex flex-col overflow-hidden w-full studio-stage-enter">
              <ToolsWorkspace lang={lang} initialTool={toolsInitialTool} />
            </div>
          ) : (
            <>

          {/* Canva Collapsible Studio Inspector Drawer */}
          <aside
            className={`w-full shrink-0 bg-white dark:bg-[#0f172a] overflow-y-auto overflow-x-hidden lg:h-[calc(100vh-3.5rem)] transition-all duration-200 ${
              mobileTab === 'preview' ? 'hidden lg:block' : 'block'
            } ${
              isCanvaDrawerOpen
                ? 'lg:w-[392px] xl:w-[420px] border-r border-[#E6EDF7] dark:border-slate-800 px-4 py-4'
                : 'lg:w-0 lg:p-0 lg:border-r-0 lg:overflow-hidden'
            }`}
          >
          <div key={mode} className="studio-panel-enter min-w-0">
          {mode === 'custom' ? (
            <CustomStudioSidebar
              lang={lang}
              state={customStudioState}
              activeTab={customTab}
              setActiveTab={setCustomTab}
              colorTarget={customColorTarget}
              onCloseColorPicker={() => {
                setCustomColorTarget(null);
                setIsEyedropperActive(false);
              }}
              onApplyColor={handleCustomApplyColor}
              onStartEyedropper={() => void handleCustomStartEyedropper()}
              isEyedropperActive={isEyedropperActive}
              onAddShape={handleCustomAddShape}
              onAddGraphic={handleCustomAddGraphic}
              onAddFrame={handleCustomAddFrame}
              onAddText={handleCustomAddText}
              onAddFontCombination={handleCustomAddFontCombination}
              onApplyTemplate={handleCustomApplyTemplate}
              onPlaceAsset={(assetId) => {
                const found = customStudioState.uploadedAssets.find((a) => a.id === assetId);
                if (found) placeCustomAssetOnPage(found);
              }}
              onUploadMediaFiles={(files) => void handleCustomUploadMediaFiles(files)}
              onDeleteAsset={(assetId) => {
                const target = customStudioState.uploadedAssets.find((a) => a.id === assetId);
                if (target?.kind === 'video' && target.src.startsWith('blob:')) {
                  URL.revokeObjectURL(target.src);
                }
                setCustomStudioState((prev) => ({
                  ...prev,
                  uploadedAssets: prev.uploadedAssets.filter((a) => a.id !== assetId),
                }));
              }}
              onUploadFontFile={(files) => void handleCustomUploadFontFiles(files)}
              onDeleteCustomFont={(fontId) =>
                setCustomStudioState((prev) => ({
                  ...prev,
                  customFonts: prev.customFonts.filter((f) => f.id !== fontId),
                }))
              }
              onApplyPreset={(presetId) => {
                const p = CUSTOM_CANVAS_PRESETS.find((x) => x.id === presetId);
                if (!p) return;
                setCustomStudioState((prev) => ({
                  ...prev,
                  presetId: p.id,
                  canvasWidthPx: p.widthPx,
                  canvasHeightPx: p.heightPx,
                  canvasWidthMm: p.widthMm,
                  canvasHeightMm: p.heightMm,
                }));
              }}
              onApplyCustomCanvasSize={(wPx, hPx) => {
                const clampedW = Math.max(200, Math.min(2400, wPx));
                const clampedH = Math.max(200, Math.min(2800, hPx));
                setCustomStudioState((prev) => ({
                  ...prev,
                  presetId: 'custom',
                  canvasWidthPx: clampedW,
                  canvasHeightPx: clampedH,
                  canvasWidthMm: Math.round((clampedW * 25.4) / 96),
                  canvasHeightMm: Math.round((clampedH * 25.4) / 96),
                }));
              }}
              onApplyPageBackground={(bg) =>
                setCustomStudioState((prev) => ({
                  ...prev,
                  pages: prev.pages.map((p) =>
                    p.id === prev.activePageId ? { ...p, background: bg } : p
                  ),
                }))
              }
              onOpenPageBgPicker={() =>
                setCustomColorTarget({ kind: 'page-bg', pageId: customActivePage.id })
              }
              onResetCustomStudio={handleResetCustomStudioOnly}
              selectedImageElement={
                customSelectedElement?.type === 'image' ? customSelectedElement : null
              }
              imageEditView={customImageEditView}
              setImageEditView={setCustomImageEditView}
              activeColorEditHex={customActiveColorEditHex}
              setActiveColorEditHex={setCustomActiveColorEditHex}
              isImageProcessing={customImageProcessing}
              imageProcessingLabel={customImageProcessingLabel}
              onUpdateImageAdjustments={handleCustomImageUpdateAdjustments}
              onUpdateImageFilter={handleCustomImageUpdateFilter}
              onUpdateImageStyleMatch={handleCustomImageUpdateStyleMatch}
              onImageAutoAdjust={() => void handleCustomImageAutoAdjust()}
              onImageResetAdjustments={handleCustomImageResetAdjustments}
              onImageRevertToOriginal={() => void handleCustomImageRevertToOriginal()}
              onImageRunBgRemover={() => void handleCustomImageBgRemover()}
              onImageRunUpscale={() => void handleCustomImageUpscale()}
              onImageRunMagicLayers={() => void handleCustomImageMagicLayers()}
              onImageOpenMagicEraser={() => setCustomMagicEraserOpen(true)}
              onImageApplyGeneratedBg={(opts) => void handleCustomImageApplyGeneratedBg(opts)}
              onImageRunMagicEdit={(modeOrPrompt) => void handleCustomImageMagicEdit(modeOrPrompt)}
            />
          ) : mode === 'passport' ? (
            <PassportControls
              lang={lang}
              photos={photos}
              activePhotoIndex={activePhotoIndex}
              setActivePhotoIndex={setActivePhotoIndex}
              onDirectUploadFiles={(files) => void handleDirectUploadFiles(files)}
              onSmartUploadFiles={(files) => void handleSmartUploadFiles(files)}
              onRemovePhoto={handleRemovePhoto}
              onDuplicatePhoto={handleDuplicatePhoto}
              onOpenEditor={(idx) => setEditingPhotoIndex(idx)}
              onOpenCropModal={(idx) => setCroppingPhotoIndex(idx)}
              onOpenWebcam={() => setIsWebcamOpen(true)}
              controlledTab={passportInspectorTab}
              onControlledTabChange={(tab) => {
                setPassportInspectorTab(tab);
              }}
              coupleMode={coupleUploadMode}
              setCoupleMode={handleSetCoupleUploadMode}
              autoBgRemove={autoBgRemove}
              setAutoBgRemove={handleToggleAutoBgRemove}
              selectedBgPreset={selectedBgPreset}
              customBgColor={customBgColor}
              onSelectBackdrop={(bg, hex) => void handleSelectBackdrop(bg, hex)}
              autoStudioEnhance={autoStudioEnhance}
              setAutoStudioEnhance={handleToggleAutoStudioEnhance}
              enhanceIntensity={enhanceIntensity}
              setEnhanceIntensity={handleChangeEnhanceIntensity}
              photoAllocations={photoAllocations}
              onUpdatePhotoAllocation={handleUpdatePhotoAllocation}
              defaultPhotoAlloc={defaultPhotoAlloc}
              onUpdateDefaultPhotoAlloc={setDefaultPhotoAlloc}
              onPasteImage={(target) => void handlePastePassportImages(target)}
              onCopyPhoto={(src, name) => void handleCopyPassportPhoto(src, name)}
              hasCopiedPhoto={Boolean(copiedPassportPhoto)}
              isAiGenerating={isAiGenerating}
              aiProgress={aiProgress}
              aiStatusText={aiStatusText}
              aiError={aiError}
              onClearAiError={() => setAiError(null)}
              isUploading={isUploading}
              preset={photoPreset}
              setPreset={handlePhotoPresetChange}
              customWidth={customPhotoWidth}
              setCustomWidth={handleCustomPhotoWidthChange}
              customHeight={customPhotoHeight}
              setCustomHeight={handleCustomPhotoHeightChange}
              paperSize={paperSize}
              setPaperSize={handlePassportPaperSizeChange}
              customPaperWidth={customPaperWidth}
              setCustomPaperWidth={handlePassportCustomPaperWidthChange}
              customPaperHeight={customPaperHeight}
              setCustomPaperHeight={handlePassportCustomPaperHeightChange}
              orientation={orientation}
              setOrientation={handlePassportOrientationChange}
              layoutMode={layoutMode}
              setLayoutMode={handleLayoutModeChange}
              manualCount={manualCount}
              setManualCount={handleManualCountChange}
              margins={margins}
              setMargins={handlePassportMarginsChange}
              cuttingGuide={cuttingGuide}
              setCuttingGuide={setCuttingGuide}
              bleedArea={bleedArea}
              setBleedArea={setBleedArea}
              colorProfile={colorProfile}
              setColorProfile={setColorProfile}
              dpi={printQuality}
              setDpi={setPrintQuality}
              placedItems={placedItems}
              selectedItemId={selectedItemId}
              onSelectItem={setSelectedItemId}
              onAddStampCopy={handleAddStampCopy}
              onAddPassportCopy={handleAddPassportCopy}
              onAutoAlignGrid={handleAutoAlignGrid}
              onResetPlacedItems={handleResetPlacedItems}
              onDistributeAllPhotos={handleDistributeAllPhotos}
              onSwitchItemPhoto={handleSwitchItemPhoto}
              onCycleItemPhoto={handleCycleItemPhoto}
              onToggleItemSize={handleToggleItemSize}
              onNudgeItem={handleNudgeItem}
              onDuplicateItem={handleDuplicateItem}
              onDeleteItem={handleDeleteItem}
              onOpenPhotoEditor={() => {
                setMode('photo-editor');
                setMobileTab('preview');
              }}
            />
          ) : mode === 'photoprint' ? (
            <PhotoPrintControls
              lang={lang}
              settings={photoPrintSettings}
              setSettings={setPhotoPrintSettings}
              paper={currentPaper}
              paperSize={paperSize}
              setPaperSize={(val) => {
                setPaperSize(val);
                handleResetPhotoPrintPositions();
              }}
              customPaperWidth={customPaperWidth}
              setCustomPaperWidth={(val) => {
                setCustomPaperWidth(val);
                handleResetPhotoPrintPositions();
              }}
              customPaperHeight={customPaperHeight}
              setCustomPaperHeight={(val) => {
                setCustomPaperHeight(val);
                handleResetPhotoPrintPositions();
              }}
              orientation={orientation}
              setOrientation={(val) => {
                setOrientation(val);
                handleResetPhotoPrintPositions();
              }}
              cuttingGuide={cuttingGuide}
              setCuttingGuide={setCuttingGuide}
              colorProfile={colorProfile}
              setColorProfile={setColorProfile}
              dpi={printQuality}
              setDpi={setPrintQuality}
              onUploadBatch={(files) => void handlePhotoPrintUploadBatch(files)}
              onUploadSlot={handleOpenPhotoPrintSlotUpload}
              onRotateSlot={handleRotatePhotoPrintSlot}
              onToggleSlotFit={handleTogglePhotoPrintSlotFit}
              onClearSlot={handleClearPhotoPrintSlot}
              onFillAllWithFirst={handleFillAllPhotoPrintWithFirst}
              onClearAllSlots={handleClearAllPhotoPrintSlots}
              onPrint={handleDirectPrint}
              onDownloadPdf={() => void handleDownloadPdf()}
              onDownloadImage={(fmt) => void handleDownloadImage(fmt)}
              isExporting={isExporting}
              onUniversalCopy={(src, name) => universalCopyImage(src, name || 'photo-print.png', 'photoprint', true)}
              onUniversalPaste={async () => {
                const copied = await universalReadClipboardImage();
                if (!copied?.src) {
                  showClipboardNotice('info', lang === 'bn' ? 'আগে কোনো ছবি কপি করুন' : 'Copy an image first');
                  return;
                }
                const f = await dataUrlToFile(copied.src, copied.fileName || `pasted-${Date.now()}.png`);
                await handlePhotoPrintUploadBatch([f]);
                showClipboardNotice('success', lang === 'bn' ? 'ছবি পেস্ট করা হয়েছে' : 'Photo pasted into Photo Print');
              }}
              hasCopiedImage={Boolean(copiedPassportPhoto)}
            />
          ) : mode === 'nid' ? (
            <NidControls
              lang={lang}
              nid={nid}
              setNid={setNid}
              margins={nidMargins}
              setMargins={setNidMargins}
              paperSize={paperSize}
              setPaperSize={setPaperSize}
              customPaperWidth={customPaperWidth}
              setCustomPaperWidth={setCustomPaperWidth}
              customPaperHeight={customPaperHeight}
              setCustomPaperHeight={setCustomPaperHeight}
              orientation={orientation}
              setOrientation={setOrientation}
              cuttingGuide={cuttingGuide}
              setCuttingGuide={setCuttingGuide}
              bleedArea={bleedArea}
              setBleedArea={setBleedArea}
              colorProfile={colorProfile}
              setColorProfile={setColorProfile}
              dpi={printQuality}
              setDpi={setPrintQuality}
              onUniversalCopy={(src, name) => universalCopyImage(src, name || 'nid-card.png', 'nid', true)}
              onUniversalPasteToSide={async (side) => {
                const copied = await universalReadClipboardImage();
                if (!copied?.src) {
                  showClipboardNotice('info', lang === 'bn' ? 'আগে কোনো ছবি কপি করুন' : 'Copy an image first');
                  return;
                }
                setNid((prev) =>
                  side === 'front'
                    ? { ...prev, frontImage: copied.src, processedFrontImage: copied.src }
                    : { ...prev, backImage: copied.src, processedBackImage: copied.src }
                );
                showClipboardNotice('success', lang === 'bn' ? 'কার্ডে ছবি পেস্ট করা হয়েছে' : 'Image pasted into NID card');
              }}
              hasCopiedImage={Boolean(copiedPassportPhoto)}
            />
          ) : mode === 'lamination' ? (
            <LaminationControls
              lang={lang}
              lamination={lamination}
              setLamination={setLamination}
              onUploadSide={handleUploadLaminationSide}
              onEditSide={(side) => setLaminationEditingSide(side)}
              onRotateSide={handleRotateLaminationSide}
              onAutoFitBoth={handleAutoFitLaminationCards}
              onSwapSides={handleSwapLaminationSides}
              onToggleWhiteFilter={handleToggleLaminationWhiteFilter}
              onAlignTopCenter={handleAlignLaminationTopCenter}
              onCenterPage={handleCenterLaminationPage}
              onSnapLevel={handleSnapLaminationLevel}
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
              dpi={printQuality}
              setDpi={setPrintQuality}
              onUniversalCopy={(src, name) => universalCopyImage(src, name || 'laminate-id.png', 'lamination', true)}
              onUniversalPasteToSide={async (side) => {
                const copied = await universalReadClipboardImage();
                if (!copied?.src) {
                  showClipboardNotice('info', lang === 'bn' ? 'আগে কোনো ছবি কপি করুন' : 'Copy an image first');
                  return;
                }
                const f = await dataUrlToFile(copied.src, copied.fileName || `laminate-${side}.png`);
                await handleUploadLaminationSide(side, f);
                showClipboardNotice('success', lang === 'bn' ? 'কার্ডে ছবি পেস্ট করা হয়েছে' : 'Image pasted into Laminate ID');
              }}
              hasCopiedImage={Boolean(copiedPassportPhoto)}
            />
          ) : mode === 'cv' ? (
            <CvControls
              lang={lang}
              cvData={cvData}
              setCvData={setCvData}
              showGallery={cvShowGallery}
              setShowGallery={setCvShowGallery}
              onPrintCv={handleDirectPrint}
              onDownloadCvPdf={() => void handleDownloadPdf()}
              onResetCv={() => setCvData(createEmptyCvData(cvData.templateId, cvData.cvLang))}
              isExporting={isExporting}
              onCopyPage={() =>
                handleCopyExportNodeAsImage('cv-clean-export-node', 'cv-page.png', 'cv')
              }
            />
          ) : mode === 'readydocs' ? (
            <ReadyDocControls
              lang={lang}
              template={activeReadyDocTemplate}
              readyDocState={readyDocState}
              setReadyDocState={setReadyDocState}
              showGallery={readyDocShowGallery}
              setShowGallery={setReadyDocShowGallery}
              onPrintDoc={handleDirectPrint}
              onDownloadDocPdf={() => void handleDownloadPdf()}
              isExporting={isExporting}
              onCopyPage={() =>
                handleCopyExportNodeAsImage('readydoc-clean-export-node', 'ready-doc.png', 'readydocs')
              }
            />
          ) : (
            <DocumentControls
              lang={lang}
              documentSettings={documentSettings}
              setDocumentSettings={setDocumentSettings}
              onUploadDocuments={handleUploadDocuments}
              onRotatePage={handleRotateDocumentPage}
              onToggleWhiteFilter={handleToggleDocumentWhiteFilter}
              onToggleAllWhiteFilter={handleToggleAllDocumentWhiteFilter}
              onOpenEditor={(idx) => setEditingDocumentPageIndex(idx)}
              onRemovePage={handleRemoveDocumentPage}
              onReorderPage={handleReorderDocumentPage}
              onClearAllPages={handleClearAllDocumentPages}
              onPrintAll={handleDirectPrint}
              onDownloadAllPdf={() => void handleDownloadPdf()}
              autoPdfOnUpload={autoPdfOnUpload}
              setAutoPdfOnUpload={handleSetAutoPdfOnUpload}
              onOpenCamScanner={() => {
                setToolsInitialTool('doc-scanner');
                setMode('tools');
              }}
              isUploading={isUploading}
              isExporting={isExporting}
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
              dpi={printQuality}
              setDpi={setPrintQuality}
              onUniversalCopy={(src, name) => universalCopyImage(src, name || 'document-page.png', 'document', true)}
              onUniversalPaste={async () => {
                const copied = await universalReadClipboardImage();
                if (!copied?.src) {
                  showClipboardNotice('info', lang === 'bn' ? 'আগে কোনো ছবি কপি করুন' : 'Copy an image first');
                  return;
                }
                const f = await dataUrlToFile(copied.src, copied.fileName || `pasted-page-${Date.now()}.png`);
                const dt = new DataTransfer();
                dt.items.add(f);
                await handleUploadDocuments(dt.files);
                showClipboardNotice('success', lang === 'bn' ? 'ছবি পেজ হিসেবে পেস্ট হয়েছে' : 'Pasted as document page');
              }}
              hasCopiedImage={Boolean(copiedPassportPhoto)}
            />
          )}
          </div>
        </aside>

        {/* Right Area: Canva Drafting Canvas Stage */}
        <section
          className={`flex-1 studio-desk-grid flex flex-col overflow-hidden relative lg:h-[calc(100vh-3.5rem)] ${
            mobileTab === 'controls' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {/* Drawer Edge Collapse/Expand Tab (Desktop) */}
          <button
            type="button"
            onClick={() => setIsCanvaDrawerOpen((v) => !v)}
            className="hidden lg:flex items-center justify-center w-4 h-12 rounded-r-xl bg-white dark:bg-slate-800 border border-l-0 border-[#E6EDF7] dark:border-slate-700 text-slate-500 hover:text-[#2563EB] shadow-sm absolute left-0 top-1/2 -translate-y-1/2 z-30 cursor-pointer transition"
            title={
              isCanvaDrawerOpen
                ? lang === 'bn'
                  ? 'সাইড প্যানেল লুকান'
                  : 'Collapse Sidebar'
                : lang === 'bn'
                ? 'সাইড প্যানেল দেখান'
                : 'Expand Sidebar'
            }
          >
            {isCanvaDrawerOpen ? (
              <ChevronLeft className="w-3.5 h-3.5" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5" />
            )}
          </button>

          {mode === 'custom' ? (
            <div key="stage-custom" className="flex-1 flex flex-col overflow-hidden studio-stage-enter">
              <input
                ref={customFontUploadQuickRef}
                type="file"
                multiple
                accept=".ttf,.otf,.woff,.woff2"
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    void handleCustomUploadFontFiles(e.target.files);
                    e.target.value = '';
                  }
                }}
                className="hidden"
              />
              <input
                ref={customReplaceImageInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    void handleCustomReplaceImageFile(file);
                    e.target.value = '';
                  }
                }}
                className="hidden"
              />
              <CustomToolbar
                lang={lang}
                selectedElement={customSelectedElement}
                activePage={customActivePage}
                customFonts={customStudioState.customFonts}
                onUpdateElement={(patch) => {
                  if (!customSelectedElement) return;
                  handleCustomUpdateElement(customActivePage.id, customSelectedElement.id, patch);
                }}
                onOpenColorTarget={(target) => {
                  setCustomColorTarget(target);
                  setIsCanvaDrawerOpen(true);
                  setMobileTab('controls');
                }}
                onOpenFontUpload={() => customFontUploadQuickRef.current?.click()}
                onLayerAction={(action) => {
                  if (!customSelectedElement) return;
                  const targetPageId = customActivePage.id;
                  const targetElId = customSelectedElement.id;
                  setCustomStudioState((prev) => ({
                    ...prev,
                    pages: prev.pages.map((p) => {
                      if (p.id !== targetPageId) return p;
                      const list = [...p.elements];
                      const idx = list.findIndex((e) => e.id === targetElId);
                      if (idx < 0) return p;
                      const [item] = list.splice(idx, 1);
                      if (action === 'front') list.push(item);
                      else if (action === 'back') list.unshift(item);
                      else if (action === 'forward') list.splice(Math.min(list.length, idx + 1), 0, item);
                      else list.splice(Math.max(0, idx - 1), 0, item);
                      return { ...p, elements: list };
                    }),
                  }));
                }}
                onAlignOnPage={(align) => {
                  if (!customSelectedElement) return;
                  const cw = customStudioState.canvasWidthPx;
                  const ch = customStudioState.canvasHeightPx;
                  const patch: Partial<CustomCanvasElement> =
                    align === 'left'
                      ? { x: 24 }
                      : align === 'center'
                      ? { x: Math.round((cw - customSelectedElement.width) / 2) }
                      : align === 'right'
                      ? { x: Math.max(0, cw - customSelectedElement.width - 24) }
                      : align === 'top'
                      ? { y: 24 }
                      : align === 'middle'
                      ? { y: Math.round((ch - customSelectedElement.height) / 2) }
                      : { y: Math.max(0, ch - customSelectedElement.height - 24) };
                  handleCustomUpdateElement(customActivePage.id, customSelectedElement.id, patch);
                }}
                isStyleCopyArmed={Boolean(copiedCustomStyle)}
                onToggleCopyStyle={() => {
                  if (copiedCustomStyle) {
                    setCopiedCustomStyle(null);
                    return;
                  }
                  if (!customSelectedElement) return;
                  setCopiedCustomStyle({
                    fontFamily: customSelectedElement.fontFamily,
                    fontSize: customSelectedElement.fontSize,
                    fontWeight: customSelectedElement.fontWeight,
                    fontStyle: customSelectedElement.fontStyle,
                    textDecoration: customSelectedElement.textDecoration,
                    color: customSelectedElement.color,
                    textEffect: customSelectedElement.textEffect,
                    effectColor: customSelectedElement.effectColor,
                    fill: customSelectedElement.fill,
                    strokeColor: customSelectedElement.strokeColor,
                    strokeWidth: customSelectedElement.strokeWidth,
                    strokeStyle: customSelectedElement.strokeStyle,
                    borderRadius: customSelectedElement.borderRadius,
                    opacity: customSelectedElement.opacity,
                  });
                }}
                onQuickAddText={() => {
                  setCustomColorTarget(null);
                  setCustomTab('text');
                  setIsCanvaDrawerOpen(true);
                  handleCustomAddText({
                    text: lang === 'bn' ? 'নতুন লেখা লিখুন' : 'Add a heading',
                    fontSize: 40,
                    fontWeight: 'bold',
                  });
                }}
                onQuickAddShape={() => {
                  setCustomColorTarget(null);
                  setCustomTab('elements');
                  setIsCanvaDrawerOpen(true);
                  handleCustomAddShape('square');
                }}
                isImageEditOpen={Boolean(customImageEditView)}
                isImageProcessing={customImageProcessing}
                onToggleImageEdit={() => {
                  setCustomColorTarget(null);
                  setIsCanvaDrawerOpen(true);
                  setMobileTab('controls');
                  setCustomImageEditView((prev) => (prev ? null : 'home'));
                }}
                onReplaceImage={() => customReplaceImageInputRef.current?.click()}
                onRunBgRemover={() => void handleCustomImageBgRemover()}
                onOpenMagicEraser={() => setCustomMagicEraserOpen(true)}
                onSelectPhotoColorSwatch={(hex) => {
                  setCustomColorTarget(null);
                  setIsCanvaDrawerOpen(true);
                  setMobileTab('controls');
                  setCustomImageEditView('adjust');
                  setCustomActiveColorEditHex(hex);
                }}
              />
              <CustomCanvasStage
                lang={lang}
                state={customStudioState}
                zoom={zoom}
                setZoom={setZoom}
                onFitZoom={handleFitZoom}
                selectedElementId={customSelectedElementId}
                setSelectedElementId={setCustomSelectedElementId}
                editingElementId={customEditingElementId}
                setEditingElementId={setCustomEditingElementId}
                isEyedropperActive={isEyedropperActive}
                onEyedropperPick={(hex) => {
                  handleCustomApplyColor(hex);
                  setIsEyedropperActive(false);
                }}
                isStyleCopyArmed={Boolean(copiedCustomStyle)}
                onApplyCopiedStyle={(targetElId) => {
                  if (!copiedCustomStyle) return;
                  handleCustomUpdateElement(customActivePage.id, targetElId, copiedCustomStyle);
                  setCopiedCustomStyle(null);
                }}
                onSelectPage={(pageId) =>
                  setCustomStudioState((prev) => ({ ...prev, activePageId: pageId }))
                }
                onUpdatePageMeta={(pageId, patch) =>
                  setCustomStudioState((prev) => ({
                    ...prev,
                    pages: prev.pages.map((p) => (p.id === pageId ? { ...p, ...patch } : p)),
                  }))
                }
                onMovePage={(pageId, dir) =>
                  setCustomStudioState((prev) => {
                    const idx = prev.pages.findIndex((p) => p.id === pageId);
                    const nextIdx = idx + dir;
                    if (idx < 0 || nextIdx < 0 || nextIdx >= prev.pages.length) return prev;
                    const copy = [...prev.pages];
                    const [pg] = copy.splice(idx, 1);
                    copy.splice(nextIdx, 0, pg);
                    return { ...prev, pages: copy };
                  })
                }
                onDuplicatePage={(pageId) =>
                  setCustomStudioState((prev) => {
                    const idx = prev.pages.findIndex((p) => p.id === pageId);
                    if (idx < 0) return prev;
                    const src = prev.pages[idx];
                    const cloned: CustomPage = {
                      ...src,
                      id: uid('cpage'),
                      title: src.title ? `${src.title} (Copy)` : '',
                      elements: src.elements.map((e) => ({ ...e, id: uid('cel') })),
                    };
                    const copy = [...prev.pages];
                    copy.splice(idx + 1, 0, cloned);
                    return { ...prev, pages: copy, activePageId: cloned.id };
                  })
                }
                onDeletePage={(pageId) =>
                  setCustomStudioState((prev) => {
                    if (prev.pages.length <= 1) return prev;
                    const remaining = prev.pages.filter((p) => p.id !== pageId);
                    const nextActive =
                      prev.activePageId === pageId ? remaining[0].id : prev.activePageId;
                    return { ...prev, pages: remaining, activePageId: nextActive };
                  })
                }
                onAddPage={(afterPageId) =>
                  setCustomStudioState((prev) => {
                    const newPage: CustomPage = {
                      id: uid('cpage'),
                      title: '',
                      background: '#ffffff',
                      hidden: false,
                      locked: false,
                      elements: [],
                    };
                    const copy = [...prev.pages];
                    const idx = afterPageId ? copy.findIndex((p) => p.id === afterPageId) : copy.length - 1;
                    copy.splice(idx + 1, 0, newPage);
                    return { ...prev, pages: copy, activePageId: newPage.id };
                  })
                }
                onUpdateElement={handleCustomUpdateElement}
                onCopyElement={(pageId, elementId, domNode) =>
                  void handleCustomCopyElement(pageId, elementId, domNode)
                }
                onDeleteElement={(pageId, elementId) => {
                  setCustomStudioState((prev) => ({
                    ...prev,
                    pages: prev.pages.map((p) =>
                      p.id === pageId
                        ? { ...p, elements: p.elements.filter((el) => el.id !== elementId) }
                        : p
                    ),
                  }));
                  if (customSelectedElementId === elementId) setCustomSelectedElementId(null);
                }}
                onDuplicateElement={(pageId, elementId) =>
                  setCustomStudioState((prev) => {
                    const pg = prev.pages.find((p) => p.id === pageId);
                    const src = pg?.elements.find((e) => e.id === elementId);
                    if (!src) return prev;
                    const cloned: CustomCanvasElement = {
                      ...src,
                      id: uid('cel'),
                      x: src.x + 24,
                      y: src.y + 24,
                      locked: false,
                    };
                    return {
                      ...prev,
                      pages: prev.pages.map((p) =>
                        p.id === pageId ? { ...p, elements: [...p.elements, cloned] } : p
                      ),
                    };
                  })
                }
                onReorderElement={(pageId, elementId, dir) =>
                  setCustomStudioState((prev) => ({
                    ...prev,
                    pages: prev.pages.map((p) => {
                      if (p.id !== pageId) return p;
                      const list = [...p.elements];
                      const idx = list.findIndex((e) => e.id === elementId);
                      if (idx < 0) return p;
                      const [item] = list.splice(idx, 1);
                      const nextIdx =
                        dir === 'forward'
                          ? Math.min(list.length, idx + 1)
                          : Math.max(0, idx - 1);
                      list.splice(nextIdx, 0, item);
                      return { ...p, elements: list };
                    }),
                  }))
                }
                onDropFilesToPage={(pageId, files, dx, dy) =>
                  void handleCustomUploadMediaFiles(files, pageId, dx, dy)
                }
                onPasteToPage={(pageId) => void handleCustomPasteToPage(pageId)}
                onAssignFrameSlotFile={async (pageId, elementId, slotIndex, file) => {
                  const dataUrl = await new Promise<string>((resolve, reject) => {
                    const reader = new FileReader();
                    reader.onload = () => resolve(String(reader.result || ''));
                    reader.onerror = reject;
                    reader.readAsDataURL(file);
                  });
                  if (!dataUrl) return;
                  setCustomStudioState((prev) => ({
                    ...prev,
                    pages: prev.pages.map((p) => {
                      if (p.id !== pageId) return p;
                      return {
                        ...p,
                        elements: p.elements.map((el) => {
                          if (el.id !== elementId) return el;
                          const nextSlots = [...(el.frameImages || [])];
                          nextSlots[slotIndex] = dataUrl;
                          return { ...el, frameImages: nextSlots };
                        }),
                      };
                    }),
                  }));
                }}
                onAssignFrameSlotAsset={(pageId, elementId, slotIndex, asset) =>
                  setCustomStudioState((prev) => ({
                    ...prev,
                    pages: prev.pages.map((p) =>
                      p.id === pageId
                        ? {
                            ...p,
                            elements: p.elements.map((el) => {
                              if (el.id !== elementId) return el;
                              const nextSlots = [...(el.frameImages || [])];
                              nextSlots[slotIndex] = asset.src;
                              return { ...el, frameImages: nextSlots };
                            }),
                          }
                        : p
                    ),
                  }))
                }
              />
            </div>
          ) : mode === 'cv' ? (
            <div key="stage-cv" className="flex-1 overflow-auto studio-stage-enter">
              <CvWorkspace
                lang={lang}
                cvData={cvData}
                setCvData={setCvData}
                showGallery={cvShowGallery}
                setShowGallery={setCvShowGallery}
                studioPhotos={photos}
                zoom={zoom}
                setZoom={setZoom}
                onFitZoom={handleFitZoom}
                onPrintCv={handleDirectPrint}
                onDownloadCvPdf={() => void handleDownloadPdf()}
                isExporting={isExporting}
              />
            </div>
          ) : mode === 'readydocs' ? (
            <div key="stage-readydocs" className="flex-1 overflow-auto studio-stage-enter">
              <ReadyDocWorkspace
                lang={lang}
                template={activeReadyDocTemplate}
                readyDocState={readyDocState}
                setReadyDocState={setReadyDocState}
                showGallery={readyDocShowGallery}
                setShowGallery={setReadyDocShowGallery}
                zoom={zoom}
                setZoom={setZoom}
                onFitZoom={handleFitZoom}
                onPrintDoc={handleDirectPrint}
                onDownloadDocPdf={() => void handleDownloadPdf()}
                isExporting={isExporting}
              />
            </div>
          ) : (
            <>
              {/* Passport Mode Dual-Stage View Switcher (Before/After Inspector vs Print Sheet) */}
              {mode === 'passport' && (photos.length > 0 || isAiGenerating) && (
                <div className="px-4 py-2 border-b border-[#E6EDF7] dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md flex items-center justify-between gap-3 flex-wrap shrink-0">
                  <div className="inline-flex rounded-full p-1 bg-[#EEF3FA] dark:bg-slate-800 gap-1">
                    <button
                      type="button"
                      onClick={() => setPassportStageView('inspector')}
                      className={`relative px-3.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 transition-colors duration-150 cursor-pointer ${
                        passportStageView === 'inspector'
                          ? 'text-[#2563EB] dark:text-blue-300'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {passportStageView === 'inspector' && (
                        <motion.span
                          layoutId="passportStagePill"
                          transition={{ type: 'spring', stiffness: 540, damping: 38, mass: 0.5 }}
                          className="absolute inset-0 rounded-full bg-white dark:bg-slate-900 shadow-xs ring-1 ring-blue-200 dark:ring-blue-700/70"
                          aria-hidden="true"
                        />
                      )}
                      <span className="relative z-10 flex items-center gap-1.5">
                        <SlidersHorizontal className="w-3.5 h-3.5" />
                        <span>{lang === 'bn' ? 'আগে/পরে তুলনা' : 'Before / After'}</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPassportStageView('sheet')}
                      className={`relative px-3.5 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 transition-colors duration-150 cursor-pointer ${
                        passportStageView === 'sheet'
                          ? 'text-[#2563EB] dark:text-blue-300'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {passportStageView === 'sheet' && (
                        <motion.span
                          layoutId="passportStagePill"
                          transition={{ type: 'spring', stiffness: 540, damping: 38, mass: 0.5 }}
                          className="absolute inset-0 rounded-full bg-white dark:bg-slate-900 shadow-xs ring-1 ring-blue-200 dark:ring-blue-700/70"
                          aria-hidden="true"
                        />
                      )}
                      <span className="relative z-10 flex items-center gap-1.5">
                        <LayoutGrid className="w-3.5 h-3.5" />
                        <span>
                          {lang === 'bn'
                            ? `প্রিন্ট শীট প্রিভিউ (${passportItems.length})`
                            : `Print Sheet (${passportItems.length})`}
                        </span>
                      </span>
                    </button>
                  </div>

                  {passportStageView === 'inspector' && photos.length > 1 && (
                    <div className="flex items-center gap-1.5 overflow-x-auto">
                      {photos.map((p, idx) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setActivePhotoIndex(idx)}
                          className={`px-2.5 py-1 rounded-full text-xs font-semibold border flex items-center gap-1.5 cursor-pointer shrink-0 transition ${
                            idx === activePhotoIndex
                              ? 'bg-[#2563EB] border-[#2563EB] text-white'
                              : 'bg-white dark:bg-slate-800 border-[#E6EDF7] dark:border-slate-700 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          <img
                            src={p.processedSrc || p.originalSrc}
                            alt=""
                            className="w-4 h-5 rounded-xs object-cover"
                          />
                          <span>{lang === 'bn' ? `ছবি ${idx + 1}` : `#${idx + 1}`}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Workspace Content (Inspector scrolls; PaperPreview owns scrollable stage + pinned Canva bottom bar) */}
              {mode === 'passport' &&
              passportStageView === 'inspector' &&
              (photos.length > 0 || isAiGenerating) ? (
                <div
                  key={`${mode}-inspector`}
                  className="flex-1 overflow-auto studio-stage-enter p-4 sm:p-6"
                >
                    <BeforeAfterInspector
                      lang={lang}
                      photo={photos[activePhotoIndex] || photos[0] || null}
                      isProcessing={isAiGenerating}
                      progress={aiProgress}
                      statusText={aiStatusText}
                      onRunAutoBgRemove={() => void handleRunAutoBgRemoveOnPhoto(activePhotoIndex)}
                      onOpenCropStraighten={() => setCroppingPhotoIndex(activePhotoIndex)}
                      onOpenManualTools={() => setEditingPhotoIndex(activePhotoIndex)}
                      onToggleUseEnhanced={handleToggleUseEnhanced}
                      onViewPrintSheet={() => setPassportStageView('sheet')}
                    />
                  </div>
              ) : (
                <div
                  key={mode === 'passport' ? `${mode}-sheet` : mode}
                  className="flex-1 overflow-hidden flex flex-col studio-stage-enter"
                >
                  <PaperPreview
                    mode={mode}
                    lang={lang}
                    paper={currentPaper}
                    orientation={orientation}
                    margins={mode === 'passport' ? margins : nidMargins}
                    cuttingGuide={cuttingGuide}
                    bleedArea={bleedArea}
                    colorProfile={colorProfile}
                    zoom={zoom}
                    setZoom={setZoom}
                    onFitZoom={handleFitZoom}
                    passportItems={passportItems}
                    photoPreset={photoPreset}
                    customPhotoWidth={customPhotoWidth}
                    customPhotoHeight={customPhotoHeight}
                    layoutMode={layoutMode}
                    manualCount={manualCount}
                    activePhotoIndex={activePhotoIndex}
                    onSelectPhoto={(idx) => setActivePhotoIndex(idx)}
                    onEditPhoto={(idx) => setEditingPhotoIndex(idx)}
                    nid={nid}
                    onEditNidSide={(side) => setNidEditingSide(side)}
                    onUploadPassportTrigger={() => passportUploadInputRef.current?.click()}
                    onUploadNidFrontTrigger={() => nidFrontInputRef.current?.click()}
                    onUploadNidBackTrigger={() => nidBackInputRef.current?.click()}
                    selectedItemId={selectedItemId}
                    onSelectItem={setSelectedItemId}
                    onMoveItem={handleMoveItem}
                    onMoveItems={handleMoveItems}
                    onNudgeItem={handleNudgeItem}
                    onNudgeItems={handleNudgeItems}
                    onToggleItemSize={handleToggleItemSize}
                    onDuplicateItem={handleDuplicateItem}
                    onDeleteItem={handleDeleteItem}
                    onAddStampCopy={handleAddStampCopy}
                    onAddPassportCopy={handleAddPassportCopy}
                    onAutoAlignGrid={handleAutoAlignGrid}
                    onCycleItemPhoto={handleCycleItemPhoto}
                    defaultPhotoAlloc={defaultPhotoAlloc}
                    onDropPassportFiles={(files, targetPageIdx) =>
                      void handleDirectUploadFiles(files, targetPageIdx)
                    }
                    onPastePassportImage={(target, targetPageIdx) =>
                      void handlePastePassportImages(target, undefined, targetPageIdx)
                    }
                    onCopyPassportPhoto={(src, name) => void handleCopyPassportPhoto(src, name)}
                    hasCopiedPhoto={Boolean(copiedPassportPhoto)}
                    clipboardNotice={clipboardNotice}
                    passportPageCount={passportPageCount}
                    activePassportPageIndex={activePassportPageIndex}
                    onSelectPassportPage={setActivePassportPageIndex}
                    onAddPassportPage={handleAddPassportPage}
                    onDuplicatePassportPage={handleDuplicatePassportPage}
                    onDeletePassportPage={handleDeletePassportPage}
                    onReorderPassportPage={handleReorderPassportPage}
                    documentSettings={documentSettings}
                    onUploadDocumentTrigger={() => documentUploadInputRef.current?.click()}
                    onRotateDocumentPage={handleRotateDocumentPage}
                    onEditDocumentPage={(idx) => setEditingDocumentPageIndex(idx)}
                    onSelectDocumentPage={(idx) =>
                      setDocumentSettings((prev) => ({ ...prev, activePageIndex: idx }))
                    }
                    onChangeDocumentFitMode={(fitMode: DocumentFitMode) =>
                      setDocumentSettings((prev) => ({ ...prev, fitMode }))
                    }
                    onToggleDocumentWhiteFilter={handleToggleDocumentWhiteFilter}
                    onRemoveDocumentPage={handleRemoveDocumentPage}
                    onPrintAll={handleDirectPrint}
                    onDownloadAllPdf={() => void handleDownloadPdf()}
                    isExporting={isExporting}
                    lamination={lamination}
                    onMoveLamination={handleMoveLamination}
                    onEditLaminationSide={(side) => setLaminationEditingSide(side)}
                    onUploadLaminationFrontTrigger={() => lamFrontInputRef.current?.click()}
                    onUploadLaminationBackTrigger={() => lamBackInputRef.current?.click()}
                    onAlignLaminationTopCenter={handleAlignLaminationTopCenter}
                    onCenterLaminationPage={handleCenterLaminationPage}
                    onSnapLaminationLevel={handleSnapLaminationLevel}
                    onSwapLaminationSides={handleSwapLaminationSides}
                    onToggleLaminationFoldLine={() =>
                      setLamination((prev) => ({ ...prev, showFoldLine: !prev.showFoldLine }))
                    }
                    onRotateLaminationSide={handleRotateLaminationSide}
                    photoPrintSettings={photoPrintSettings}
                    onUploadPhotoPrintSlot={handleOpenPhotoPrintSlotUpload}
                    onRotatePhotoPrintSlot={handleRotatePhotoPrintSlot}
                    onTogglePhotoPrintSlotFit={handleTogglePhotoPrintSlotFit}
                    onClearPhotoPrintSlot={handleClearPhotoPrintSlot}
                    onMovePhotoPrintSlots={handleMovePhotoPrintSlots}
                    onResetPhotoPrintPositions={handleResetPhotoPrintPositions}
                    photos={photos}
                    onCropPhoto={(idx) => setCroppingPhotoIndex(idx)}
                    onOpenPassportInspector={() => setPassportStageView('inspector')}
                    onCycleCuttingGuide={handleCycleCuttingGuide}
                    onReorderDocumentPage={(fromIndex, toIndex) =>
                      handleReorderDocumentPage(fromIndex, toIndex < fromIndex ? 'up' : 'down')
                    }
                    onClearPassportSheet={handleClearPassportSheet}
                    onDownloadPdf={() => void handleDownloadPdf()}
                    onDownloadImage={(fmt) => void handleDownloadImage(fmt)}
                    onExportJson={handleExportBackup}
                    onOpenShortcuts={() => setIsShortcutsOpen(true)}
                  />
                </div>
              )}
            </>
          )}
        </section>
          </>
          )}
      </main>

      {/* Hidden File Inputs for Canvas Direct Click-to-Upload */}
      <input
        ref={passportUploadInputRef}
        type="file"
        multiple
        accept="image/*"
        onChange={(e) => {
          handleUploadPhotos(e.target.files);
          e.target.value = '';
        }}
        className="hidden"
      />
      <input
        ref={nidFrontInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => {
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
              setNid((prev) => ({
                ...prev,
                frontImage: src,
                processedFrontImage: processed,
                frontStraighten: 0,
                frontCrop: null,
                frontBrightness: 0,
              }));
            };
            reader.readAsDataURL(file);
            e.target.value = '';
          }
        }}
        className="hidden"
      />
      <input
        ref={nidBackInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => {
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
              setNid((prev) => ({
                ...prev,
                backImage: src,
                processedBackImage: processed,
                backStraighten: 0,
                backCrop: null,
                backBrightness: 0,
              }));
            };
            reader.readAsDataURL(file);
            e.target.value = '';
          }
        }}
        className="hidden"
      />
      <input
        ref={lamFrontInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => {
          if (e.target.files?.[0]) handleUploadLaminationSide('front', e.target.files[0]);
          e.target.value = '';
        }}
        className="hidden"
      />
      <input
        ref={lamBackInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => {
          if (e.target.files?.[0]) handleUploadLaminationSide('back', e.target.files[0]);
          e.target.value = '';
        }}
        className="hidden"
      />
      <input
        ref={documentUploadInputRef}
        type="file"
        multiple
        accept="image/*"
        onChange={(e) => {
          handleUploadDocuments(e.target.files);
          e.target.value = '';
        }}
        className="hidden"
      />
      <input
        ref={photoPrintSlotInputRef}
        type="file"
        multiple
        accept="image/*"
        onChange={(e) => {
          void handlePhotoPrintSlotInputChange(e.target.files);
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Mobile Sticky Bottom Action Bar (Mobile Only — Hidden in Tools, Remove BG & AI Photo Editor modes) */}
      {mode !== 'tools' && mode !== 'photo-editor' && mode !== 'bg-remover' && mode !== 'mudron' && (
      <div className="lg:hidden no-print fixed bottom-0 inset-x-0 z-40 glass-bar border-t border-b-0 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] px-3 flex items-center justify-between gap-2 shadow-2xl">
        {mode === 'passport' && photos.length > 0 && (
          <button
            type="button"
            onClick={() => setEditingPhotoIndex(activePhotoIndex)}
            className="flex-1 py-2.5 px-2 rounded-xl glass-tile text-slate-800 dark:text-slate-100 font-bold text-xs flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span className="truncate">{lang === 'bn' ? 'ছবি এডিট' : 'Edit Photo'}</span>
          </button>
        )}
        {mode === 'lamination' && (lamination.frontImage || lamination.backImage) && (
          <button
            type="button"
            onClick={() =>
              setLaminationEditingSide(lamination.frontImage ? 'front' : 'back')
            }
            className="flex-1 py-2.5 px-2 rounded-xl glass-tile text-slate-800 dark:text-slate-100 font-bold text-xs flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span className="truncate">{lang === 'bn' ? 'কার্ড এডিট' : 'Edit Card'}</span>
          </button>
        )}
        {mode === 'document' && documentSettings.pages.length > 0 && (
          <button
            type="button"
            onClick={() => setEditingDocumentPageIndex(documentSettings.activePageIndex)}
            className="flex-1 py-2.5 px-2 rounded-xl glass-tile text-slate-800 dark:text-slate-100 font-bold text-xs flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span className="truncate">{lang === 'bn' ? 'এডিট ও ক্রপ' : 'Edit Paper'}</span>
          </button>
        )}
        {mode === 'cv' && (
          <button
            type="button"
            onClick={() => {
              setMobileTab('preview');
              setCvShowGallery((v) => !v);
            }}
            className="flex-1 py-2.5 px-2 rounded-xl glass-tile text-slate-800 dark:text-slate-100 font-bold text-xs flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer"
          >
            <LayoutGrid className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span className="truncate">
              {cvShowGallery
                ? lang === 'bn'
                  ? 'এডিটর'
                  : 'Editor'
                : lang === 'bn'
                ? '১৭ ডিজাইন'
                : '17 Designs'}
            </span>
          </button>
        )}
        {mode === 'readydocs' && (
          <button
            type="button"
            onClick={() => {
              setMobileTab('preview');
              setReadyDocShowGallery((v) => !v);
            }}
            className="flex-1 py-2.5 px-2 rounded-xl glass-tile text-slate-800 dark:text-slate-100 font-bold text-xs flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer"
          >
            <LayoutGrid className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span className="truncate">
              {readyDocShowGallery
                ? lang === 'bn'
                  ? 'এডিটর'
                  : 'Editor'
                : lang === 'bn'
                ? '৬৫টি কাগজ'
                : '65 Docs'}
            </span>
          </button>
        )}
        <button
          type="button"
          onClick={() => void handleDownloadPdf()}
          disabled={isExporting}
          className="flex-1 py-2.5 px-2 rounded-xl glass-tile text-slate-900 dark:text-white font-bold text-xs flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer disabled:opacity-60"
        >
          <FileDown className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
          <span className="truncate">{lang === 'bn' ? 'PDF সেভ' : 'Save PDF'}</span>
        </button>
        <button
          type="button"
          onClick={handleDirectPrint}
          className="flex-1 py-2.5 px-2 rounded-xl glass-btn-primary text-white font-bold text-xs flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer"
        >
          <Printer className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{lang === 'bn' ? 'প্রিন্ট' : 'Print'}</span>
        </button>
      </div>
      )}

      {/* 5. Photo Manual Studio Tools Modal */}
      {editingPhotoIndex !== null && photos[editingPhotoIndex] && (
        <PhotoEditorModal
          photo={photos[editingPhotoIndex]}
          isOpen={true}
          onClose={() => setEditingPhotoIndex(null)}
          onSave={handleSavePhotoAdjustments}
          onOpenCropModal={() => {
            const idx = editingPhotoIndex;
            setEditingPhotoIndex(null);
            setCroppingPhotoIndex(idx);
          }}
          defaultBgPreset={selectedBgPreset}
          defaultCustomBgColor={customBgColor}
          lang={lang}
        />
      )}

      {/* 5B. Interactive Crop & Straighten Modal (Dark Drafting Canvas) */}
      {(pendingAutoStudioCrop !== null ||
        (croppingPhotoIndex !== null && Boolean(photos[croppingPhotoIndex]))) && (
        <CropStraightenModal
          isOpen={true}
          imageSrc={
            pendingAutoStudioCrop
              ? pendingAutoStudioCrop.rawDataUrl
              : photos[croppingPhotoIndex!]?.rawOriginalSrc ||
                photos[croppingPhotoIndex!]?.originalSrc ||
                ''
          }
          initialAspect={
            photoPreset === 'bd-stamp'
              ? 'stamp'
              : photoPreset === 'couple'
              ? 'couple'
              : 'passport'
          }
          onClose={() => {
            setPendingAutoStudioCrop(null);
            setCroppingPhotoIndex(null);
          }}
          onConfirm={(croppedUrl, cropRect, angle) =>
            void handleConfirmCropAndStraighten(croppedUrl, cropRect, angle)
          }
          lang={lang}
        />
      )}

      {/* 5C. Webcam Capture Modal */}
      <WebcamCaptureModal
        isOpen={isWebcamOpen}
        onClose={() => setIsWebcamOpen(false)}
        onCapture={(file) => void handleWebcamCapture(file)}
        lang={lang}
      />

      {/* 6. NID Card Modal Editor */}
      {nidEditingSide && (
        <NidEditorModal
          isOpen={true}
          side={nidEditingSide}
          imageSrc={nidEditingSide === 'front' ? nid.frontImage : nid.backImage}
          straightenAngle={nidEditingSide === 'front' ? nid.frontStraighten : nid.backStraighten}
          autoWhiteDocument={nid.autoWhiteDocument}
          docThreshold={nid.docThreshold}
          docContrast={nid.docContrast}
          crop={nidEditingSide === 'front' ? nid.frontCrop : nid.backCrop}
          brightness={nidEditingSide === 'front' ? nid.frontBrightness : nid.backBrightness}
          onClose={() => setNidEditingSide(null)}
          onSave={({ processedSrc, straightenAngle, crop, autoWhiteDocument, docThreshold, docContrast, brightness }) => {
            setNid((prev) => ({
              ...prev,
              ...(nidEditingSide === 'front'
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
            setNidEditingSide(null);
          }}
          lang={lang}
        />
      )}

      {/* 6A. Lamination ID Card Side Editor Modal (Reuses NidEditorModal) */}
      {laminationEditingSide && (
        <NidEditorModal
          isOpen={true}
          side={laminationEditingSide}
          imageSrc={laminationEditingSide === 'front' ? lamination.frontImage : lamination.backImage}
          straightenAngle={
            laminationEditingSide === 'front'
              ? lamination.frontStraighten
              : lamination.backStraighten
          }
          autoWhiteDocument={lamination.autoWhiteDocument}
          docThreshold={lamination.docThreshold}
          docContrast={lamination.docContrast}
          crop={laminationEditingSide === 'front' ? lamination.frontCrop : lamination.backCrop}
          brightness={
            laminationEditingSide === 'front'
              ? lamination.frontBrightness
              : lamination.backBrightness
          }
          onClose={() => setLaminationEditingSide(null)}
          onSave={({
            processedSrc,
            straightenAngle,
            crop,
            autoWhiteDocument,
            docThreshold,
            docContrast,
            brightness,
          }) => {
            setLamination((prev) => ({
              ...prev,
              ...(laminationEditingSide === 'front'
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
            setLaminationEditingSide(null);
          }}
          lang={lang}
        />
      )}

      {/* 6B. Document / Fit-to-Paper Editor Modal */}
      {editingDocumentPageIndex !== null && documentSettings.pages[editingDocumentPageIndex] && (
        <DocumentEditorModal
          isOpen={true}
          page={documentSettings.pages[editingDocumentPageIndex]}
          onClose={() => setEditingDocumentPageIndex(null)}
          onSave={handleSaveDocumentEdits}
          lang={lang}
        />
      )}

      {/* 7. Keyboard Shortcuts Cheat Sheet Modal */}
      <ShortcutsModal
        isOpen={isShortcutsOpen}
        onClose={() => setIsShortcutsOpen(false)}
        lang={lang}
      />

      {/* 7B. Custom Studio Magic Eraser Modal */}
      {customMagicEraserOpen &&
        mode === 'custom' &&
        customSelectedElement?.type === 'image' &&
        (customSelectedElement.baseSrc || customSelectedElement.src) && (
          <CustomMagicEraserModal
            lang={lang}
            imageSrc={customSelectedElement.baseSrc || customSelectedElement.src!}
            onClose={() => setCustomMagicEraserOpen(false)}
            onApply={(healed) => void handleCustomImageMagicEraserApply(healed)}
          />
        )}

      {/* 7C. Custom Studio Multi-Format Download & Print Modal */}
      {mode === 'custom' && (() => {
        const visiblePages = customStudioState.pages.filter((p) => !p.hidden);
        const effPages = visiblePages.length > 0 ? visiblePages : customStudioState.pages;
        const activeIdx = Math.max(
          0,
          effPages.findIndex((p) => p.id === customStudioState.activePageId)
        );
        return (
          <CustomDownloadModal
            isOpen={customDownloadModalOpen}
            lang={lang}
            settings={customDownloadSettings}
            onUpdateSettings={handleUpdateCustomDownloadSettings}
            canvasWidthPx={customStudioState.canvasWidthPx}
            canvasHeightPx={customStudioState.canvasHeightPx}
            totalPages={effPages.length}
            activePageNumber={activeIdx + 1}
            isProcessing={isExporting}
            progressText={customExportProgress}
            onClose={() => setCustomDownloadModalOpen(false)}
            onDownload={() => void handleExecuteCustomDownload()}
            onPrintPages={handlePrintCustomPages}
          />
        );
      })()}

      {/* Offscreen Spotless Custom Studio Export Node */}
      {mode === 'custom' && (
        <div
          id="custom-clean-export-node"
          aria-hidden="true"
          style={{
            position: 'fixed',
            left: '-9999px',
            top: 0,
            pointerEvents: 'none',
            zIndex: -1,
          }}
        >
          {(customStudioState.pages.filter((p) => !p.hidden).length > 0
            ? customStudioState.pages.filter((p) => !p.hidden)
            : customStudioState.pages
          ).map((pg, idx) => (
            <div
              key={`custom-exp-${pg.id}`}
              className="custom-export-page relative overflow-hidden"
              style={{
                width: `${customStudioState.canvasWidthPx}px`,
                height: `${customStudioState.canvasHeightPx}px`,
                background: pg.background || '#ffffff',
              }}
            >
              {pg.elements.map((el, elIdx) => (
                <div
                  key={el.id}
                  style={{
                    position: 'absolute',
                    left: `${el.x}px`,
                    top: `${el.y}px`,
                    width: `${el.width}px`,
                    height: `${el.height}px`,
                    transform: `rotate(${el.rotation || 0}deg)`,
                    transformOrigin: 'center center',
                    zIndex: elIdx + 1,
                  }}
                >
                  <CustomElementRenderer element={el} pageNumber={idx + 1} />
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      {/* Offscreen Spotless Multi-Page CV Export Node (Guaranteed clean 1:1 PDF/PNG/JPG regardless of zoom or gallery state) */}
      {mode === 'cv' && (() => {
        const cvPaper = getCvPaperDimensions(cvData);
        return (
          <div
            id="cv-clean-export-node"
            aria-hidden="true"
            style={{
              position: 'fixed',
              left: '-9999px',
              top: 0,
              width: `${cvPaper.widthPx}px`,
              backgroundColor: 'transparent',
              pointerEvents: 'none',
              zIndex: -1,
            }}
          >
            <CvSheetRenderer data={cvData} interactive={false} paginated={true} />
          </div>
        );
      })()}

      {/* Offscreen Spotless Ready-Made Document Export Node */}
      {mode === 'readydocs' && (
        <div
          id="readydoc-clean-export-node"
          aria-hidden="true"
          style={{
            position: 'fixed',
            left: '-9999px',
            top: 0,
            width: `${activeReadyDocPaper.widthPx}px`,
            backgroundColor: '#ffffff',
            pointerEvents: 'none',
            zIndex: -1,
          }}
        >
          <ReadyDocSheetRenderer
            template={activeReadyDocTemplate}
            paper={activeReadyDocPaper}
            values={readyDocState.valuesByDoc[activeReadyDocTemplate.id] || {}}
            tableRows={
              readyDocState.tablesByDoc[activeReadyDocTemplate.id]?.length
                ? readyDocState.tablesByDoc[activeReadyDocTemplate.id]
                : activeReadyDocTemplate.defaultTableRows || []
            }
            photoSrc={readyDocState.photosByDoc[activeReadyDocTemplate.id] || ''}
            fontSizePx={readyDocState.fontSizePx}
            lineHeight={readyDocState.lineHeight}
            stampTopMm={readyDocState.stampTopMm}
            showHeader={readyDocState.showHeader}
            showBorder={readyDocState.showBorder}
            showPageNumber={readyDocState.showPageNumber}
            fontFamily={readyDocState.fontFamily}
            textBold={readyDocState.textBold}
            textItalic={readyDocState.textItalic}
            textUnderline={readyDocState.textUnderline}
            textHighlight={readyDocState.textHighlight}
            interactive={false}
          />
        </div>
      )}

      {/* Offline Connectivity Banner (Only shown when internet is disconnected) */}
      <OfflineIndicator lang={lang} />
      </div>

      {/* 4. Dedicated 1:1 Scale Print DOM (Only rendered in @media print, pure white, no shadows) */}
      <PrintSheetHidden
        mode={mode}
        paper={currentPaper}
        orientation={orientation}
        margins={mode === 'passport' ? margins : nidMargins}
        cuttingGuide={cuttingGuide}
        bleedArea={bleedArea}
        colorProfile={colorProfile}
        passportItems={passportItems}
        passportPageCount={passportPageCount}
        nid={nid}
        lamination={lamination}
        documentSettings={documentSettings}
        photoPrintSettings={photoPrintSettings}
        cvData={cvData}
        readyDocState={readyDocState}
        customStudioState={customStudioState}
        customPrintPageIndexes={customPrintPageIndexes}
      />
    </div>
  );
}
