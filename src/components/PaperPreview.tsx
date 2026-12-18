import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenterHorizontal,
  ArrowDown,
  ArrowDownToLine,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUp,
  ArrowUpToLine,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Columns2,
  Copy,
  CopyPlus,
  CreditCard,
  Edit3,
  Eye,
  EyeOff,
  FileDown,
  FilePlus2,
  FileText,
  HelpCircle,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  LayoutList,
  Loader2,
  Lock,
  Maximize2,
  Mouse,
  MousePointer,
  Move,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Save,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Square,
  Target,
  Trash2,
  Unlock,
  Upload,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  CuttingGuideStyle,
  DocumentFitMode,
  DocumentPrintSettings,
  LaminationCardSettings,
  LayoutMode,
  MarginSettings,
  NIDCardSettings,
  PaperDimensions,
  PaperOrientation,
  PhotoCopyAllocation,
  PhotoPresetType,
  PhotoPrintSettings,
  PhotoPrintSlotRectOverride,
  StudioMode,
  StudioPhotoItem,
} from '../types';
import { calculateDocumentPlacement } from '../utils/documentLayout';
import { CalculatedItem, generateEmptyPreviewSlots } from '../utils/layoutCalculator';
import { PHOTO_PRINT_PRESETS, calculatePhotoPrintGrid } from '../utils/photoPrintLayout';
import { translations } from '../utils/translations';

interface Props {
  mode: StudioMode;
  lang: 'bn' | 'en';
  paper: PaperDimensions;
  orientation: PaperOrientation;
  margins: MarginSettings;
  cuttingGuide: CuttingGuideStyle;
  bleedArea: number;
  colorProfile: 'srgb' | 'cmyk' | 'bw';
  zoom: number;
  setZoom?: (updater: (prev: number) => number) => void;
  onFitZoom?: () => void;
  passportItems: CalculatedItem[];
  photoPreset?: PhotoPresetType;
  customPhotoWidth?: number;
  customPhotoHeight?: number;
  layoutMode?: LayoutMode;
  manualCount?: number;
  activePhotoIndex: number;
  onSelectPhoto: (index: number) => void;
  onEditPhoto: (index: number) => void;
  nid: NIDCardSettings;
  onEditNidSide?: (side: 'front' | 'back') => void;
  onUploadPassportTrigger?: () => void;
  onUploadNidFrontTrigger?: () => void;
  onUploadNidBackTrigger?: () => void;
  // Multi-size and interactive draggable placement props
  selectedItemId?: string | null;
  onSelectItem?: (id: string | null) => void;
  onMoveItem?: (id: string, newX: number, newY: number) => void;
  onMoveItems?: (updates: { id: string; x: number; y: number }[]) => void;
  onNudgeItem?: (id: string, deltaX: number, deltaY: number) => void;
  onNudgeItems?: (deltaX: number, deltaY: number, itemIds?: string[]) => void;
  onToggleItemSize?: (id: string, targetPreset: 'bd-passport' | 'bd-stamp') => void;
  onDuplicateItem?: (id: string) => void;
  onDeleteItem?: (id: string) => void;
  onAutoAlignGrid?: () => void;
  onAutoSpreadWidth?: () => void;
  onCycleItemPhoto?: (id: string) => void;
  defaultPhotoAlloc?: PhotoCopyAllocation;
  onCopyPassportPhoto?: (src?: string, fileName?: string) => void;
  hasCopiedPhoto?: boolean;
  clipboardNotice?: { type: 'success' | 'info' | 'error'; text: string } | null;
  // Document / Fit-to-Paper props
  documentSettings?: DocumentPrintSettings;
  onUploadDocumentTrigger?: () => void;
  onRotateDocumentPage?: (index: number) => void;
  onEditDocumentPage?: (index: number) => void;
  onSelectDocumentPage?: (index: number) => void;
  onChangeDocumentFitMode?: (mode: DocumentFitMode) => void;
  onToggleDocumentWhiteFilter?: (index: number) => void;
  onRemoveDocumentPage?: (index: number) => void;
  onPrintAll?: () => void;
  onDownloadAllPdf?: () => void;
  isExporting?: boolean;
  // Lamination Side-by-Side ID Card props
  lamination?: LaminationCardSettings;
  onMoveLamination?: (coords: { frontX: number; frontY: number; backX: number; backY: number }) => void;
  onEditLaminationSide?: (side: 'front' | 'back') => void;
  onUploadLaminationFrontTrigger?: () => void;
  onUploadLaminationBackTrigger?: () => void;
  onAlignLaminationTopCenter?: () => void;
  onCenterLaminationPage?: () => void;
  onSnapLaminationLevel?: () => void;
  onSwapLaminationSides?: () => void;
  onToggleLaminationFoldLine?: () => void;
  onRotateLaminationSide?: (side: 'front' | 'back') => void;
  // Photo Print (4R / 4-Up A4 / Studio Print Sizes) props
  photoPrintSettings?: PhotoPrintSettings;
  onUploadPhotoPrintSlot?: (slotIndex: number) => void;
  onRotatePhotoPrintSlot?: (slotIndex: number) => void;
  onTogglePhotoPrintSlotFit?: (slotIndex: number) => void;
  onClearPhotoPrintSlot?: (slotIndex: number) => void;
  onMovePhotoPrintSlots?: (slotPositions: Record<number, PhotoPrintSlotRectOverride>) => void;
  onResetPhotoPrintPositions?: () => void;
  // Canva workspace enhancement callbacks
  photos?: StudioPhotoItem[];
  onCropPhoto?: (index: number) => void;
  onOpenPassportInspector?: () => void;
  onCycleCuttingGuide?: () => void;
  onReorderDocumentPage?: (fromIndex: number, toIndex: number) => void;
  onClearPassportSheet?: () => void;
  onDownloadPdf?: () => void;
  onDownloadImage?: (format: 'png' | 'jpeg') => void;
  onExportJson?: () => void;
  onOpenShortcuts?: () => void;
  // Multi-page Passport sheet callbacks
  passportPageCount?: number;
  activePassportPageIndex?: number;
  onSelectPassportPage?: (pageIdx: number) => void;
  onAddPassportPage?: () => void;
  onDuplicatePassportPage?: (pageIdx: number) => void;
  onDeletePassportPage?: (pageIdx: number) => void;
  onReorderPassportPage?: (fromIndex: number, toIndex: number) => void;
  onDropPassportFiles?: (files: File[], targetPageIndex?: number) => void;
  onPastePassportImage?: (target: 'direct' | 'auto-studio', targetPageIndex?: number) => void;
  onAddStampCopy?: (photoId?: string, targetPageIndex?: number) => void;
  onAddPassportCopy?: (photoId?: string, targetPageIndex?: number) => void;
}

export const PaperPreview: React.FC<Props> = ({
  mode,
  lang,
  paper,
  orientation,
  margins,
  cuttingGuide,
  bleedArea,
  colorProfile,
  zoom,
  setZoom,
  onFitZoom,
  passportItems,
  photoPreset = 'bd-passport',
  customPhotoWidth = 35,
  customPhotoHeight = 45,
  layoutMode = 'top-5',
  manualCount = 5,
  activePhotoIndex,
  onSelectPhoto,
  onEditPhoto,
  nid,
  onEditNidSide,
  onUploadPassportTrigger,
  onUploadNidFrontTrigger,
  onUploadNidBackTrigger,
  selectedItemId,
  onSelectItem,
  onMoveItem,
  onMoveItems,
  onNudgeItem,
  onToggleItemSize,
  onDuplicateItem,
  onDeleteItem,
  onAddStampCopy,
  onAddPassportCopy,
  onAutoAlignGrid,
  onCycleItemPhoto,
  defaultPhotoAlloc,
  onDropPassportFiles,
  onPastePassportImage,
  onCopyPassportPhoto,
  hasCopiedPhoto = false,
  clipboardNotice = null,
  documentSettings,
  onUploadDocumentTrigger,
  onRotateDocumentPage,
  onEditDocumentPage,
  onSelectDocumentPage,
  onChangeDocumentFitMode,
  onToggleDocumentWhiteFilter,
  onRemoveDocumentPage,
  onPrintAll,
  onDownloadAllPdf,
  isExporting,
  lamination,
  onMoveLamination,
  onEditLaminationSide,
  onUploadLaminationFrontTrigger,
  onUploadLaminationBackTrigger,
  onAlignLaminationTopCenter,
  onCenterLaminationPage,
  onSnapLaminationLevel,
  onSwapLaminationSides,
  onToggleLaminationFoldLine,
  onRotateLaminationSide,
  photoPrintSettings,
  onUploadPhotoPrintSlot,
  onRotatePhotoPrintSlot,
  onTogglePhotoPrintSlotFit,
  onClearPhotoPrintSlot,
  onMovePhotoPrintSlots,
  onResetPhotoPrintPositions,
  photos = [],
  onCropPhoto,
  onOpenPassportInspector,
  onCycleCuttingGuide,
  onReorderDocumentPage,
  onClearPassportSheet,
  onDownloadPdf,
  onDownloadImage,
  onExportJson,
  onOpenShortcuts,
  passportPageCount = 1,
  activePassportPageIndex = 0,
  onSelectPassportPage,
  onAddPassportPage,
  onDuplicatePassportPage,
  onDeletePassportPage,
  onReorderPassportPage,
}) => {
  const t = translations[lang];

  const isLandscape = orientation === 'landscape';
  const paperWidthMm = isLandscape ? paper.height : paper.width;
  const paperHeightMm = isLandscape ? paper.width : paper.height;

  // 1mm = 3.5px at 1.0 zoom factor
  const mmToPx = 3.5 * zoom;
  const sheetWidthPx = paperWidthMm * mmToPx;
  const sheetHeightPx = paperHeightMm * mmToPx;

  // Hover mouse-wheel zoom over the paper preview stage
  const [wheelZoomEnabled, setWheelZoomEnabled] = useState<boolean>(true);
  const [zoomHudVisible, setZoomHudVisible] = useState<boolean>(false);
  const zoomHudTimerRef = useRef<number | null>(null);
  const paperStageRef = useRef<HTMLDivElement>(null);

  // Multi-page Document view mode: 'all' shows all uploaded pages stacked, 'single' focuses active page
  const [docViewMode, setDocViewMode] = useState<'all' | 'single'>('all');

  // Canva UI controls: sheet lock, floating Position popover, & Page Overview Grid
  const [isSheetLocked, setIsSheetLocked] = useState<boolean>(false);
  const [showPositionPopover, setShowPositionPopover] = useState<boolean>(false);
  const [isPageOverviewOpen, setIsPageOverviewOpen] = useState<boolean>(false);

  useEffect(() => {
    const stageEl = paperStageRef.current;
    if (!stageEl || !setZoom) return;

    const handleWheel = (e: WheelEvent) => {
      if (!wheelZoomEnabled && !e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const direction = e.deltaY < 0 ? 1 : -1;
      const step = e.shiftKey ? 0.14 : 0.08;
      setZoom((prev) => {
        const next = Math.round((prev + direction * step) * 100) / 100;
        return Math.max(0.3, Math.min(2.2, next));
      });
      setZoomHudVisible(true);
      if (zoomHudTimerRef.current) window.clearTimeout(zoomHudTimerRef.current);
      zoomHudTimerRef.current = window.setTimeout(() => {
        setZoomHudVisible(false);
      }, 900);
    };

    stageEl.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      stageEl.removeEventListener('wheel', handleWheel);
      if (zoomHudTimerRef.current) window.clearTimeout(zoomHudTimerRef.current);
    };
  }, [setZoom, wheelZoomEnabled]);

  // Passport movement mode: 'all' (all move), 'mark' (2+ marked move together), or 'single' (selected moves)
  const [moveMode, setMoveMode] = useState<'all' | 'mark' | 'single'>('all');
  const [markedItemIds, setMarkedItemIds] = useState<string[]>([]);
  const [isDraggingAll, setIsDraggingAll] = useState(false);
  const [draggingItemId, setDraggingItemId] = useState<string | null>(null);

  // Passport Drag & Drop + Right-Click Copy/Paste Context Menu
  const [isPassportSheetDragOver, setIsPassportSheetDragOver] = useState(false);
  const [dragOverPassportPageIdx, setDragOverPassportPageIdx] = useState<number | null>(null);
  const passportDragCounterRef = useRef(0);
  const passportPageRefs = useRef<(HTMLDivElement | null)[]>([]);
  const prevPassportPageCountRef = useRef(passportPageCount);
  const [sheetContextMenu, setSheetContextMenu] = useState<{
    x: number;
    y: number;
    itemId?: string;
    pageIndex?: number;
  } | null>(null);

  const totalPassportPages = useMemo(() => {
    const maxItemPage = passportItems.reduce(
      (max, item) => Math.max(max, item.pageIndex ?? 0),
      0
    );
    return Math.max(1, passportPageCount, maxItemPage + 1);
  }, [passportItems, passportPageCount]);

  useEffect(() => {
    if (mode !== 'passport') {
      prevPassportPageCountRef.current = totalPassportPages;
      return;
    }
    if (totalPassportPages > prevPassportPageCountRef.current) {
      const targetEl = passportPageRefs.current[activePassportPageIndex];
      if (targetEl) {
        window.setTimeout(() => {
          targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 60);
      }
    }
    prevPassportPageCountRef.current = totalPassportPages;
  }, [mode, totalPassportPages, activePassportPageIndex]);

  useEffect(() => {
    if (!sheetContextMenu) return;
    const closeMenu = () => setSheetContextMenu(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSheetContextMenu(null);
    };
    window.addEventListener('mousedown', closeMenu);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', closeMenu, true);
    return () => {
      window.removeEventListener('mousedown', closeMenu);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', closeMenu, true);
    };
  }, [sheetContextMenu]);

  const handlePassportStageDragEnter = (e: React.DragEvent) => {
    if (mode !== 'passport') return;
    if (e.dataTransfer.types && Array.from(e.dataTransfer.types).includes('Files')) {
      e.preventDefault();
      passportDragCounterRef.current += 1;
      setIsPassportSheetDragOver(true);
    }
  };

  const handlePassportStageDragOver = (e: React.DragEvent) => {
    if (mode !== 'passport') return;
    if (e.dataTransfer.types && Array.from(e.dataTransfer.types).includes('Files')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      if (!isPassportSheetDragOver) setIsPassportSheetDragOver(true);
    }
  };

  const handlePassportStageDragLeave = (e: React.DragEvent) => {
    if (mode !== 'passport') return;
    if (e.dataTransfer.types && Array.from(e.dataTransfer.types).includes('Files')) {
      e.preventDefault();
      passportDragCounterRef.current = Math.max(0, passportDragCounterRef.current - 1);
      if (passportDragCounterRef.current === 0) {
        setIsPassportSheetDragOver(false);
        setDragOverPassportPageIdx(null);
      }
    }
  };

  const handlePassportStageDrop = (e: React.DragEvent, targetPageIdx?: number) => {
    if (mode !== 'passport') return;
    passportDragCounterRef.current = 0;
    setIsPassportSheetDragOver(false);
    setDragOverPassportPageIdx(null);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      e.preventDefault();
      e.stopPropagation();
      const imageFiles = Array.from(e.dataTransfer.files).filter(
        (f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(f.name)
      );
      if (imageFiles.length > 0) {
        onDropPassportFiles?.(imageFiles, targetPageIdx ?? activePassportPageIndex);
      }
    }
  };

  const handlePassportContextMenu = (
    e: React.MouseEvent,
    itemId?: string,
    pageIndex?: number
  ) => {
    if (mode !== 'passport') return;
    e.preventDefault();
    e.stopPropagation();
    if (typeof pageIndex === 'number') {
      onSelectPassportPage?.(pageIndex);
    }
    if (itemId) {
      onSelectItem?.(itemId);
    }
    setSheetContextMenu({
      x: e.clientX,
      y: e.clientY,
      itemId,
      pageIndex: pageIndex ?? activePassportPageIndex,
    });
  };

  // Photo Print interactive slot movement & multi-mark selection
  const [ppMoveMode, setPpMoveMode] = useState<'single' | 'mark' | 'all'>('single');
  const [selectedPpIndex, setSelectedPpIndex] = useState<number | null>(null);
  const [markedPpIndices, setMarkedPpIndices] = useState<number[]>([]);
  const [draggingPpIndices, setDraggingPpIndices] = useState<number[]>([]);
  const ppDragRef = useRef<{
    startX: number;
    startY: number;
    moved: boolean;
    baseSlotPositions: Record<number, PhotoPrintSlotRectOverride>;
    items: { index: number; originX: number; originY: number; width: number; height: number }[];
    minX: number;
    maxRight: number;
    minY: number;
    maxBottom: number;
  } | null>(null);
  const ppJustDraggedRef = useRef(false);

  // Lamination movement mode: 'both' (front & back together) or 'single' (front or back individually)
  const [lamMoveMode, setLamMoveMode] = useState<'both' | 'single'>('both');
  const [selectedLamSide, setSelectedLamSide] = useState<'front' | 'back'>('front');
  const [draggingLamTarget, setDraggingLamTarget] = useState<'both' | 'front' | 'back' | null>(null);
  const lamDragRef = useRef<{
    target: 'both' | 'front' | 'back';
    startX: number;
    startY: number;
    originFrontX: number;
    originFrontY: number;
    originBackX: number;
    originBackY: number;
    cardW: number;
    cardH: number;
    moved: boolean;
  } | null>(null);
  const lamJustDraggedRef = useRef(false);

  // Group bounding box around all photos for collective movement
  const groupBounds = useMemo(() => {
    if (passportItems.length === 0) return null;
    const minX = Math.min(...passportItems.map((p) => p.x));
    const maxX = Math.max(...passportItems.map((p) => p.x + p.width));
    const minY = Math.min(...passportItems.map((p) => p.y));
    const maxY = Math.max(...passportItems.map((p) => p.y + p.height));
    return {
      x: minX,
      y: minY,
      width: maxX - minX,
      height: maxY - minY,
    };
  }, [passportItems]);

  // Dynamic millimeter-exact empty-sheet cutout slots synced to active preset, layout, defaultAlloc & margins
  const emptyPreviewSlots = useMemo(() => {
    if (mode !== 'passport') return [];
    return generateEmptyPreviewSlots({
      paper,
      orientation,
      margins,
      photoPreset,
      customPhotoWidth,
      customPhotoHeight,
      layoutMode,
      manualCount,
      defaultAlloc: defaultPhotoAlloc,
    });
  }, [
    mode,
    paper,
    orientation,
    margins,
    photoPreset,
    customPhotoWidth,
    customPhotoHeight,
    layoutMode,
    manualCount,
    defaultPhotoAlloc,
  ]);

  const photoPrintGrid = useMemo(() => {
    if (mode !== 'photoprint' || !photoPrintSettings) return null;
    return calculatePhotoPrintGrid({
      paper,
      orientation,
      sizeId: photoPrintSettings.sizeId,
      customWidthMm: photoPrintSettings.customWidthMm,
      customHeightMm: photoPrintSettings.customHeightMm,
      marginMm: photoPrintSettings.marginMm,
      gapMm: photoPrintSettings.gapMm,
      autoRotateToFit: photoPrintSettings.autoRotateToFit,
      slotPositions: photoPrintSettings.slotPositions,
    });
  }, [mode, photoPrintSettings, paper, orientation]);

  // Keep marked indices/ids tidy when sheet capacity or items change
  useEffect(() => {
    if (!photoPrintGrid) return;
    const validSet = new Set(photoPrintGrid.slots.map((s) => s.index));
    setMarkedPpIndices((prev) => {
      const next = prev.filter((i) => validSet.has(i));
      return next.length === prev.length ? prev : next;
    });
    if (selectedPpIndex !== null && !validSet.has(selectedPpIndex)) {
      setSelectedPpIndex(null);
    }
  }, [photoPrintGrid, selectedPpIndex]);

  useEffect(() => {
    const validIds = new Set(passportItems.map((i) => i.id));
    setMarkedItemIds((prev) => {
      const next = prev.filter((id) => validIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [passportItems]);

  const dragRef = useRef<{
    isAll: boolean;
    itemId: string;
    startX: number;
    startY: number;
    items: { id: string; originX: number; originY: number; width: number; height: number }[];
    minX: number;
    maxRight: number;
    minY: number;
    maxBottom: number;
  } | null>(null);

  const getPassportDragTargets = (item: CalculatedItem) => {
    const itemPageIdx = item.pageIndex ?? 0;
    const samePageItems = passportItems.filter((p) => (p.pageIndex ?? 0) === itemPageIdx);
    if (moveMode === 'all' || samePageItems.length === 1) {
      return { isGroup: true, itemsToMove: samePageItems };
    }
    if (markedItemIds.length >= 2 && markedItemIds.includes(item.id)) {
      const subset = samePageItems.filter((p) => markedItemIds.includes(p.id));
      if (subset.length > 0) return { isGroup: subset.length > 1, itemsToMove: subset };
    }
    if (moveMode === 'mark' && markedItemIds.length > 0 && markedItemIds.includes(item.id)) {
      const subset = samePageItems.filter((p) => markedItemIds.includes(p.id));
      if (subset.length > 0) return { isGroup: subset.length > 1, itemsToMove: subset };
    }
    return { isGroup: false, itemsToMove: [item] };
  };

  // Start mouse drag
  const handleMouseDownItem = (e: React.MouseEvent, item: CalculatedItem) => {
    // If clicked on an action button or mark badge, don't initiate drag
    if ((e.target as HTMLElement).closest('button')) return;

    e.preventDefault();
    e.stopPropagation();

    onSelectPassportPage?.(item.pageIndex ?? 0);
    onSelectItem?.(item.id);
    onSelectPhoto(item.index % Math.max(1, passportItems.length));

    if (isSheetLocked) return;

    const { isGroup, itemsToMove } = getPassportDragTargets(item);

    const minX = Math.min(...itemsToMove.map((i) => i.x));
    const maxRight = Math.max(...itemsToMove.map((i) => i.x + i.width));
    const minY = Math.min(...itemsToMove.map((i) => i.y));
    const maxBottom = Math.max(...itemsToMove.map((i) => i.y + i.height));

    dragRef.current = {
      isAll: isGroup,
      itemId: item.id,
      startX: e.clientX,
      startY: e.clientY,
      items: itemsToMove.map((i) => ({
        id: i.id,
        originX: i.x,
        originY: i.y,
        width: i.width,
        height: i.height,
      })),
      minX,
      maxRight,
      minY,
      maxBottom,
    };

    if (moveMode === 'all' && passportItems.length > 1) {
      setIsDraggingAll(true);
    } else {
      setDraggingItemId(item.id);
    }
  };

  // Start touch drag
  const handleTouchStartItem = (e: React.TouchEvent, item: CalculatedItem) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if (e.touches.length !== 1) return;

    const touch = e.touches[0];
    onSelectItem?.(item.id);
    onSelectPhoto(item.index % Math.max(1, passportItems.length));

    if (isSheetLocked) return;

    const { isGroup, itemsToMove } = getPassportDragTargets(item);

    const minX = Math.min(...itemsToMove.map((i) => i.x));
    const maxRight = Math.max(...itemsToMove.map((i) => i.x + i.width));
    const minY = Math.min(...itemsToMove.map((i) => i.y));
    const maxBottom = Math.max(...itemsToMove.map((i) => i.y + i.height));

    dragRef.current = {
      isAll: isGroup,
      itemId: item.id,
      startX: touch.clientX,
      startY: touch.clientY,
      items: itemsToMove.map((i) => ({
        id: i.id,
        originX: i.x,
        originY: i.y,
        width: i.width,
        height: i.height,
      })),
      minX,
      maxRight,
      minY,
      maxBottom,
    };

    if (moveMode === 'all' && passportItems.length > 1) {
      setIsDraggingAll(true);
    } else {
      setDraggingItemId(item.id);
    }
  };

  // Window drag events for mouse & touch
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!dragRef.current) return;
      const { isAll, items, startX, startY, minX, maxRight, minY, maxBottom } = dragRef.current;
      if (items.length === 0) return;

      const deltaX_px = e.clientX - startX;
      const deltaY_px = e.clientY - startY;
      const rawDeltaX_mm = deltaX_px / mmToPx;
      const rawDeltaY_mm = deltaY_px / mmToPx;

      // Clamping so that no photo goes beyond the sheet boundaries
      const minDeltaX = -minX;
      const maxDeltaX = Math.max(minDeltaX, paperWidthMm - maxRight);
      const clampedDeltaX = Math.max(minDeltaX, Math.min(maxDeltaX, rawDeltaX_mm));

      const minDeltaY = -minY;
      const maxDeltaY = Math.max(minDeltaY, paperHeightMm - maxBottom);
      const clampedDeltaY = Math.max(minDeltaY, Math.min(maxDeltaY, rawDeltaY_mm));

      // Snap to 0.5 mm for precise grid spacing
      const snappedDeltaX = Math.round(clampedDeltaX * 2) / 2;
      const snappedDeltaY = Math.round(clampedDeltaY * 2) / 2;

      if (isAll) {
        const updates = items.map((it) => ({
          id: it.id,
          x: Math.round((it.originX + snappedDeltaX) * 2) / 2,
          y: Math.round((it.originY + snappedDeltaY) * 2) / 2,
        }));
        if (onMoveItems) {
          onMoveItems(updates);
        } else if (onMoveItem) {
          updates.forEach((u) => onMoveItem(u.id, u.x, u.y));
        }
      } else {
        const singleItem = items[0];
        if (singleItem) {
          const newX = Math.round((singleItem.originX + snappedDeltaX) * 2) / 2;
          const newY = Math.round((singleItem.originY + snappedDeltaY) * 2) / 2;
          if (onMoveItem) {
            onMoveItem(singleItem.id, newX, newY);
          } else if (onMoveItems) {
            onMoveItems([{ id: singleItem.id, x: newX, y: newY }]);
          }
        }
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!dragRef.current || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const { isAll, items, startX, startY, minX, maxRight, minY, maxBottom } = dragRef.current;
      if (items.length === 0) return;

      const deltaX_px = touch.clientX - startX;
      const deltaY_px = touch.clientY - startY;
      const rawDeltaX_mm = deltaX_px / mmToPx;
      const rawDeltaY_mm = deltaY_px / mmToPx;

      const minDeltaX = -minX;
      const maxDeltaX = Math.max(minDeltaX, paperWidthMm - maxRight);
      const clampedDeltaX = Math.max(minDeltaX, Math.min(maxDeltaX, rawDeltaX_mm));

      const minDeltaY = -minY;
      const maxDeltaY = Math.max(minDeltaY, paperHeightMm - maxBottom);
      const clampedDeltaY = Math.max(minDeltaY, Math.min(maxDeltaY, rawDeltaY_mm));

      const snappedDeltaX = Math.round(clampedDeltaX * 2) / 2;
      const snappedDeltaY = Math.round(clampedDeltaY * 2) / 2;

      if (isAll) {
        const updates = items.map((it) => ({
          id: it.id,
          x: Math.round((it.originX + snappedDeltaX) * 2) / 2,
          y: Math.round((it.originY + snappedDeltaY) * 2) / 2,
        }));
        if (onMoveItems) {
          onMoveItems(updates);
        } else if (onMoveItem) {
          updates.forEach((u) => onMoveItem(u.id, u.x, u.y));
        }
      } else {
        const singleItem = items[0];
        if (singleItem) {
          const newX = Math.round((singleItem.originX + snappedDeltaX) * 2) / 2;
          const newY = Math.round((singleItem.originY + snappedDeltaY) * 2) / 2;
          if (onMoveItem) {
            onMoveItem(singleItem.id, newX, newY);
          } else if (onMoveItems) {
            onMoveItems([{ id: singleItem.id, x: newX, y: newY }]);
          }
        }
      }
    };

    const handleDragEnd = () => {
      if (dragRef.current) {
        dragRef.current = null;
        setDraggingItemId(null);
        setIsDraggingAll(false);
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleDragEnd);
    window.addEventListener('touchmove', handleTouchMove);
    window.addEventListener('touchend', handleDragEnd);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleDragEnd);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleDragEnd);
    };
  }, [passportItems, mmToPx, paperWidthMm, paperHeightMm, onMoveItem, onMoveItems]);

  // Active target group for Passport quick align (All on active page / 2+ Marked / Single)
  const getPassportAlignTargets = () => {
    const activePageItems = passportItems.filter(
      (p) => (p.pageIndex ?? 0) === activePassportPageIndex
    );
    const pool = activePageItems.length > 0 ? activePageItems : passportItems;
    if (pool.length === 0) return [];
    if (moveMode === 'all') return pool;
    if (markedItemIds.length > 0) {
      const subset = pool.filter((p) => markedItemIds.includes(p.id));
      if (subset.length > 0) return subset;
    }
    if (selectedItemId) {
      const one = pool.find((p) => p.id === selectedItemId);
      if (one) return [one];
    }
    return pool;
  };

  const commitPassportOffsets = (targets: CalculatedItem[], deltaX: number, deltaY: number) => {
    if (targets.length === 0) return;
    const updates = targets.map((p) => ({
      id: p.id,
      x: Math.round((p.x + deltaX) * 2) / 2,
      y: Math.round((p.y + deltaY) * 2) / 2,
    }));
    if (onMoveItems) {
      onMoveItems(updates);
    } else if (onMoveItem) {
      updates.forEach((u) => onMoveItem(u.id, u.x, u.y));
    }
  };

  // Nudge target passport photos together by deltaX and deltaY (in mm)
  const handleNudgeAll = (deltaX: number, deltaY: number, customTargets?: CalculatedItem[]) => {
    const targets = customTargets ?? passportItems;
    if (targets.length === 0) return;
    const minX = Math.min(...targets.map((p) => p.x));
    const maxRight = Math.max(...targets.map((p) => p.x + p.width));
    const minY = Math.min(...targets.map((p) => p.y));
    const maxBottom = Math.max(...targets.map((p) => p.y + p.height));

    const effectiveDeltaX = Math.max(-minX, Math.min(paperWidthMm - maxRight, deltaX));
    const effectiveDeltaY = Math.max(-minY, Math.min(paperHeightMm - maxBottom, deltaY));

    commitPassportOffsets(targets, effectiveDeltaX, effectiveDeltaY);
  };

  // Quick align Passport targets (Top / Center / Bottom)
  const handleAlignPassportTargets = (edge: 'top' | 'center' | 'bottom') => {
    const targets = getPassportAlignTargets();
    if (targets.length === 0) return;
    const minX = Math.min(...targets.map((p) => p.x));
    const maxRight = Math.max(...targets.map((p) => p.x + p.width));
    const minY = Math.min(...targets.map((p) => p.y));
    const maxBottom = Math.max(...targets.map((p) => p.y + p.height));

    const groupWidth = maxRight - minX;
    const groupHeight = maxBottom - minY;

    if (edge === 'top') {
      const targetY = Math.min(margins.top, Math.max(0, paperHeightMm - groupHeight));
      commitPassportOffsets(targets, 0, targetY - minY);
    } else if (edge === 'bottom') {
      const targetY = Math.max(0, paperHeightMm - margins.bottom - groupHeight);
      commitPassportOffsets(targets, 0, targetY - minY);
    } else {
      const targetX = Math.max(0, (paperWidthMm - groupWidth) / 2);
      const targetY = Math.max(0, (paperHeightMm - groupHeight) / 2);
      commitPassportOffsets(targets, targetX - minX, targetY - minY);
    }
  };

  // Photo Print Slot Dragging, Multi-Mark, Top/Center/Bottom & Fit-to-Paper Helpers
  const getPpDragTargets = (slotIndex: number) => {
    if (!photoPrintGrid) return [];
    const clicked = photoPrintGrid.slots.find((r) => r.index === slotIndex);
    if (!clicked) return [];
    if (ppMoveMode === 'all') return photoPrintGrid.slots;
    if (markedPpIndices.length >= 2 && markedPpIndices.includes(slotIndex)) {
      const subset = photoPrintGrid.slots.filter((r) => markedPpIndices.includes(r.index));
      if (subset.length > 0) return subset;
    }
    if (ppMoveMode === 'mark' && markedPpIndices.length > 0 && markedPpIndices.includes(slotIndex)) {
      const subset = photoPrintGrid.slots.filter((r) => markedPpIndices.includes(r.index));
      if (subset.length > 0) return subset;
    }
    return [clicked];
  };

  const getPpActionTargetRects = () => {
    if (!photoPrintGrid) return [];
    if (ppMoveMode === 'all') return photoPrintGrid.slots;
    if (markedPpIndices.length > 0) {
      const subset = photoPrintGrid.slots.filter((r) => markedPpIndices.includes(r.index));
      if (subset.length > 0) return subset;
    }
    if (selectedPpIndex !== null) {
      const one = photoPrintGrid.slots.find((r) => r.index === selectedPpIndex);
      if (one) return [one];
    }
    return photoPrintGrid.slots;
  };

  const startPhotoPrintDrag = (clientX: number, clientY: number, slotIndex: number) => {
    if (isSheetLocked || !photoPrintGrid || !onMovePhotoPrintSlots) return;
    const targets = getPpDragTargets(slotIndex);
    if (targets.length === 0) return;

    const minX = Math.min(...targets.map((t) => t.x));
    const maxRight = Math.max(...targets.map((t) => t.x + t.width));
    const minY = Math.min(...targets.map((t) => t.y));
    const maxBottom = Math.max(...targets.map((t) => t.y + t.height));

    const baseSlotPositions: Record<number, PhotoPrintSlotRectOverride> = {
      ...(photoPrintSettings?.slotPositions || {}),
    };

    ppDragRef.current = {
      startX: clientX,
      startY: clientY,
      moved: false,
      baseSlotPositions,
      items: targets.map((t) => ({
        index: t.index,
        originX: t.x,
        originY: t.y,
        width: t.width,
        height: t.height,
      })),
      minX,
      maxRight,
      minY,
      maxBottom,
    };
    setDraggingPpIndices(targets.map((t) => t.index));
  };

  useEffect(() => {
    const applyPpDelta = (clientX: number, clientY: number) => {
      if (!ppDragRef.current || !onMovePhotoPrintSlots) return;
      const d = ppDragRef.current;
      const dxPx = clientX - d.startX;
      const dyPx = clientY - d.startY;
      if (Math.abs(dxPx) > 3 || Math.abs(dyPx) > 3) {
        d.moved = true;
      }
      if (!d.moved) return;

      const rawDxMm = dxPx / mmToPx;
      const rawDyMm = dyPx / mmToPx;

      const minDx = -d.minX;
      const maxDx = Math.max(minDx, paperWidthMm - d.maxRight);
      const clampedDx = Math.max(minDx, Math.min(maxDx, rawDxMm));

      const minDy = -d.minY;
      const maxDy = Math.max(minDy, paperHeightMm - d.maxBottom);
      const clampedDy = Math.max(minDy, Math.min(maxDy, rawDyMm));

      const snapDx = Math.round(clampedDx * 2) / 2;
      const snapDy = Math.round(clampedDy * 2) / 2;

      const nextPositions: Record<number, PhotoPrintSlotRectOverride> = {
        ...d.baseSlotPositions,
      };
      for (const item of d.items) {
        nextPositions[item.index] = {
          ...(d.baseSlotPositions[item.index] || {}),
          x: Math.round((item.originX + snapDx) * 2) / 2,
          y: Math.round((item.originY + snapDy) * 2) / 2,
          width: item.width,
          height: item.height,
        };
      }
      onMovePhotoPrintSlots(nextPositions);
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (!ppDragRef.current) return;
      applyPpDelta(e.clientX, e.clientY);
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!ppDragRef.current || e.touches.length !== 1) return;
      applyPpDelta(e.touches[0].clientX, e.touches[0].clientY);
    };

    const handleEnd = () => {
      if (ppDragRef.current) {
        if (ppDragRef.current.moved) {
          ppJustDraggedRef.current = true;
          window.setTimeout(() => {
            ppJustDraggedRef.current = false;
          }, 140);
        }
        ppDragRef.current = null;
        setDraggingPpIndices([]);
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleEnd);
    window.addEventListener('touchmove', handleTouchMove);
    window.addEventListener('touchend', handleEnd);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleEnd);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleEnd);
    };
  }, [mmToPx, paperWidthMm, paperHeightMm, onMovePhotoPrintSlots]);

  const applyPpShift = (targets: { index: number; x: number; y: number; width: number; height: number }[], dx: number, dy: number) => {
    if (!onMovePhotoPrintSlots || targets.length === 0) return;
    const minX = Math.min(...targets.map((t) => t.x));
    const maxRight = Math.max(...targets.map((t) => t.x + t.width));
    const minY = Math.min(...targets.map((t) => t.y));
    const maxBottom = Math.max(...targets.map((t) => t.y + t.height));

    const effDx = Math.max(-minX, Math.min(Math.max(-minX, paperWidthMm - maxRight), dx));
    const effDy = Math.max(-minY, Math.min(Math.max(-minY, paperHeightMm - maxBottom), dy));

    const nextPositions: Record<number, PhotoPrintSlotRectOverride> = {
      ...(photoPrintSettings?.slotPositions || {}),
    };
    for (const t of targets) {
      nextPositions[t.index] = {
        ...(nextPositions[t.index] || {}),
        x: Math.round((t.x + effDx) * 2) / 2,
        y: Math.round((t.y + effDy) * 2) / 2,
        width: t.width,
        height: t.height,
      };
    }
    onMovePhotoPrintSlots(nextPositions);
  };

  const handlePpAlign = (action: 'top' | 'center' | 'bottom' | 'fit-paper') => {
    if (!photoPrintSettings || !photoPrintGrid || !onMovePhotoPrintSlots) return;
    const targets = getPpActionTargetRects();
    if (targets.length === 0) return;

    const minX = Math.min(...targets.map((t) => t.x));
    const maxRight = Math.max(...targets.map((t) => t.x + t.width));
    const minY = Math.min(...targets.map((t) => t.y));
    const maxBottom = Math.max(...targets.map((t) => t.y + t.height));
    const groupW = maxRight - minX;
    const groupH = maxBottom - minY;
    const margin = photoPrintSettings.marginMm ?? 6;

    if (action === 'top') {
      const targetY = Math.min(margin, Math.max(0, paperHeightMm - groupH));
      applyPpShift(targets, 0, targetY - minY);
      return;
    }

    if (action === 'bottom') {
      const targetY = Math.max(0, paperHeightMm - margin - groupH);
      applyPpShift(targets, 0, targetY - minY);
      return;
    }

    if (action === 'center') {
      const targetX = Math.max(0, (paperWidthMm - groupW) / 2);
      const targetY = Math.max(0, (paperHeightMm - groupH) / 2);
      applyPpShift(targets, targetX - minX, targetY - minY);
      return;
    }

    // 'fit-paper': Proportionally expand/fit the targeted slot(s) cleanly inside the printable sheet area
    const availW = Math.max(20, paperWidthMm - margin * 2);
    const availH = Math.max(20, paperHeightMm - margin * 2);
    const scale = Math.min(availW / Math.max(1, groupW), availH / Math.max(1, groupH));
    const fittedGroupW = groupW * scale;
    const fittedGroupH = groupH * scale;
    const originX = (paperWidthMm - fittedGroupW) / 2;
    const originY = (paperHeightMm - fittedGroupH) / 2;

    const nextPositions: Record<number, PhotoPrintSlotRectOverride> = {
      ...(photoPrintSettings.slotPositions || {}),
    };
    for (const t of targets) {
      nextPositions[t.index] = {
        x: Math.round((originX + (t.x - minX) * scale) * 2) / 2,
        y: Math.round((originY + (t.y - minY) * scale) * 2) / 2,
        width: Math.round(t.width * scale * 2) / 2,
        height: Math.round(t.height * scale * 2) / 2,
      };
    }
    onMovePhotoPrintSlots(nextPositions);
  };

  const toggleMarkPpSlot = (slotIndex: number) => {
    setMarkedPpIndices((prev) =>
      prev.includes(slotIndex) ? prev.filter((i) => i !== slotIndex) : [...prev, slotIndex]
    );
    setSelectedPpIndex(slotIndex);
  };

  const toggleMarkPassportItem = (itemId: string) => {
    setMarkedItemIds((prev) =>
      prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]
    );
    onSelectItem?.(itemId);
  };

  // Lamination Drag Handlers (Mouse & Touch) — Supports Both Together & Single Move
  const startLaminationDrag = (clientX: number, clientY: number, side: 'front' | 'back' | 'both') => {
    if (!lamination) return;
    if (side === 'front' || side === 'back') {
      setSelectedLamSide(side);
    }
    if (isSheetLocked) return;
    const effectiveTarget: 'both' | 'front' | 'back' =
      side === 'both' || lamMoveMode === 'both' ? 'both' : side;
    lamDragRef.current = {
      target: effectiveTarget,
      startX: clientX,
      startY: clientY,
      originFrontX: lamination.frontX,
      originFrontY: lamination.frontY,
      originBackX: lamination.backX,
      originBackY: lamination.backY,
      cardW: lamination.cardWidth,
      cardH: lamination.cardHeight,
      moved: false,
    };
    setDraggingLamTarget(effectiveTarget);
  };

  useEffect(() => {
    const applyLamDelta = (clientX: number, clientY: number) => {
      if (!lamDragRef.current || !onMoveLamination) return;
      const d = lamDragRef.current;
      const dxPx = clientX - d.startX;
      const dyPx = clientY - d.startY;
      if (Math.abs(dxPx) > 3 || Math.abs(dyPx) > 3) {
        d.moved = true;
      }
      const rawDxMm = dxPx / mmToPx;
      const rawDyMm = dyPx / mmToPx;

      if (d.target === 'both') {
        const minX = Math.min(d.originFrontX, d.originBackX);
        const maxR = Math.max(d.originFrontX + d.cardW, d.originBackX + d.cardW);
        const minY = Math.min(d.originFrontY, d.originBackY);
        const maxB = Math.max(d.originFrontY + d.cardH, d.originBackY + d.cardH);

        const clampedDx = Math.max(-minX, Math.min(Math.max(-minX, paperWidthMm - maxR), rawDxMm));
        const clampedDy = Math.max(-minY, Math.min(Math.max(-minY, paperHeightMm - maxB), rawDyMm));

        const snapDx = Math.round(clampedDx * 2) / 2;
        const snapDy = Math.round(clampedDy * 2) / 2;

        onMoveLamination({
          frontX: Math.round((d.originFrontX + snapDx) * 2) / 2,
          frontY: Math.round((d.originFrontY + snapDy) * 2) / 2,
          backX: Math.round((d.originBackX + snapDx) * 2) / 2,
          backY: Math.round((d.originBackY + snapDy) * 2) / 2,
        });
      } else if (d.target === 'front') {
        const newX = Math.max(0, Math.min(paperWidthMm - d.cardW, d.originFrontX + rawDxMm));
        const newY = Math.max(0, Math.min(paperHeightMm - d.cardH, d.originFrontY + rawDyMm));
        onMoveLamination({
          frontX: Math.round(newX * 2) / 2,
          frontY: Math.round(newY * 2) / 2,
          backX: d.originBackX,
          backY: d.originBackY,
        });
      } else {
        const newX = Math.max(0, Math.min(paperWidthMm - d.cardW, d.originBackX + rawDxMm));
        const newY = Math.max(0, Math.min(paperHeightMm - d.cardH, d.originBackY + rawDyMm));
        onMoveLamination({
          frontX: d.originFrontX,
          frontY: d.originFrontY,
          backX: Math.round(newX * 2) / 2,
          backY: Math.round(newY * 2) / 2,
        });
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (!lamDragRef.current) return;
      applyLamDelta(e.clientX, e.clientY);
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!lamDragRef.current || e.touches.length !== 1) return;
      applyLamDelta(e.touches[0].clientX, e.touches[0].clientY);
    };

    const handleEnd = () => {
      if (lamDragRef.current) {
        if (lamDragRef.current.moved) {
          lamJustDraggedRef.current = true;
          window.setTimeout(() => {
            lamJustDraggedRef.current = false;
          }, 120);
        }
        lamDragRef.current = null;
        setDraggingLamTarget(null);
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleEnd);
    window.addEventListener('touchmove', handleTouchMove);
    window.addEventListener('touchend', handleEnd);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleEnd);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleEnd);
    };
  }, [mmToPx, paperWidthMm, paperHeightMm, onMoveLamination]);

  // Nudge Lamination cards (Both Together or Single Selected)
  const handleNudgeLamination = (deltaX: number, deltaY: number) => {
    if (!lamination || !onMoveLamination) return;
    const { frontX, frontY, backX, backY, cardWidth, cardHeight } = lamination;
    if (lamMoveMode === 'both') {
      const minX = Math.min(frontX, backX);
      const maxR = Math.max(frontX + cardWidth, backX + cardWidth);
      const minY = Math.min(frontY, backY);
      const maxB = Math.max(frontY + cardHeight, backY + cardHeight);
      const effDx = Math.max(-minX, Math.min(Math.max(-minX, paperWidthMm - maxR), deltaX));
      const effDy = Math.max(-minY, Math.min(Math.max(-minY, paperHeightMm - maxB), deltaY));
      onMoveLamination({
        frontX: Math.round((frontX + effDx) * 2) / 2,
        frontY: Math.round((frontY + effDy) * 2) / 2,
        backX: Math.round((backX + effDx) * 2) / 2,
        backY: Math.round((backY + effDy) * 2) / 2,
      });
    } else if (selectedLamSide === 'front') {
      onMoveLamination({
        frontX: Math.round(Math.max(0, Math.min(paperWidthMm - cardWidth, frontX + deltaX)) * 2) / 2,
        frontY: Math.round(Math.max(0, Math.min(paperHeightMm - cardHeight, frontY + deltaY)) * 2) / 2,
        backX,
        backY,
      });
    } else {
      onMoveLamination({
        frontX,
        frontY,
        backX: Math.round(Math.max(0, Math.min(paperWidthMm - cardWidth, backX + deltaX)) * 2) / 2,
        backY: Math.round(Math.max(0, Math.min(paperHeightMm - cardHeight, backY + deltaY)) * 2) / 2,
      });
    }
  };

  // Unified nudge handler (all, marked group, or single)
  const handleNudge = (deltaX: number, deltaY: number) => {
    if (mode === 'lamination') {
      handleNudgeLamination(deltaX, deltaY);
      return;
    }
    if (mode === 'photoprint') {
      const targets = getPpActionTargetRects();
      applyPpShift(targets, deltaX, deltaY);
      return;
    }
    const targets = getPassportAlignTargets();
    if (targets.length > 0) {
      handleNudgeAll(deltaX, deltaY, targets);
    } else if (selectedItemId) {
      onNudgeItem?.(selectedItemId, deltaX, deltaY);
    }
  };

  // Keyboard navigation for moving photos & lamination cards: Arrow keys, Delete, Duplicate
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA')) {
        return;
      }

      const step = e.shiftKey ? 5 : 1; // 1 mm step, 5 mm with Shift

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleNudge(-step, 0);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNudge(step, 0);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        handleNudge(0, -step);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        handleNudge(0, step);
      } else if (mode === 'passport' && selectedItemId && (e.key === 'Delete' || e.key === 'Backspace')) {
        e.preventDefault();
        onDeleteItem?.(selectedItemId);
      } else if (mode === 'passport' && selectedItemId && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        onDuplicateItem?.(selectedItemId);
      } else if (mode === 'passport' && selectedItemId && e.key.toLowerCase() === 's') {
        e.preventDefault();
        onToggleItemSize?.(selectedItemId, 'bd-stamp');
      } else if (mode === 'passport' && selectedItemId && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        onToggleItemSize?.(selectedItemId, 'bd-passport');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    mode,
    selectedItemId,
    moveMode,
    markedItemIds,
    passportItems,
    lamination,
    lamMoveMode,
    selectedLamSide,
    photoPrintSettings,
    photoPrintGrid,
    ppMoveMode,
    selectedPpIndex,
    markedPpIndices,
    paperWidthMm,
    paperHeightMm,
    onNudgeItem,
    onDeleteItem,
    onDuplicateItem,
    onToggleItemSize,
    onMoveLamination,
    onMovePhotoPrintSlots,
  ]);

  // Breakdown of photos currently on sheet (e.g. 5 Passport, 8 Stamp)
  const passportCount = passportItems.filter(
    (i) => i.preset === 'bd-passport' || i.preset === 'intl-passport' || (i.width === 35 && i.height === 45)
  ).length;
  const stampCount = passportItems.filter(
    (i) => i.preset === 'bd-stamp' || (i.width === 20 && i.height === 25)
  ).length;
  const otherCount = passportItems.length - passportCount - stampCount;

  const countSummaryFor = (itemsList: CalculatedItem[]) => {
    if (itemsList.length === 0) {
      return lang === 'en' ? 'Blank Sheet' : 'খালি পেপার';
    }
    const pCnt = itemsList.filter(
      (i) => i.preset === 'bd-passport' || i.preset === 'intl-passport' || (i.width === 35 && i.height === 45)
    ).length;
    const sCnt = itemsList.filter(
      (i) => i.preset === 'bd-stamp' || (i.width === 20 && i.height === 25)
    ).length;
    const oCnt = itemsList.length - pCnt - sCnt;
    const parts: string[] = [];
    if (lang === 'en') {
      if (pCnt > 0) parts.push(`${pCnt} Passport`);
      if (sCnt > 0) parts.push(`${sCnt} Stamp`);
      if (oCnt > 0) parts.push(`${oCnt} Custom`);
      return parts.join(' + ');
    }
    if (pCnt > 0) parts.push(`${pCnt}টি পাসপোর্ট`);
    if (sCnt > 0) parts.push(`${sCnt}টি স্ট্যাম্প`);
    if (oCnt > 0) parts.push(`${oCnt}টি কাস্টম`);
    return parts.join(' + ') + ' ছবি সাজানো';
  };

  const countSummary = () => countSummaryFor(passportItems);

  const activePassportItem = selectedItemId
    ? passportItems.find((i) => i.id === selectedItemId) || null
    : null;
  const activePassportPhotoIdx = activePassportItem
    ? activePassportItem.index % Math.max(1, photos.length || passportItems.length)
    : Math.max(0, Math.min(activePhotoIndex, Math.max(0, photos.length - 1)));
  const totalPagesCount =
    mode === 'passport'
      ? totalPassportPages
      : mode === 'document' && documentSettings && documentSettings.pages.length > 0
      ? documentSettings.pages.length
      : 1;
  const currentPageIndex =
    mode === 'passport'
      ? Math.min(activePassportPageIndex + 1, totalPassportPages)
      : mode === 'document' && documentSettings && documentSettings.pages.length > 0
      ? Math.min(documentSettings.activePageIndex + 1, documentSettings.pages.length)
      : 1;
  const cuttingGuideLabel =
    cuttingGuide === 'none'
      ? lang === 'bn'
        ? 'নেই'
        : 'Off'
      : cuttingGuide === 'scissors'
      ? lang === 'bn'
        ? 'কাঁচি'
        : 'Scissors'
      : cuttingGuide === 'dashed'
      ? lang === 'bn'
        ? 'ড্যাশ'
        : 'Dashed'
      : lang === 'bn'
      ? 'সলিড'
      : 'Solid';

  return (
    <div
      onClick={() => {
        onSelectItem?.(null);
        setShowPositionPopover(false);
      }}
      className="relative flex-1 flex flex-col overflow-hidden select-none h-full no-print print:hidden"
    >
      {/* Scrollable Canva Drafting Stage */}
      <div className="relative flex-1 overflow-auto flex flex-col items-center justify-start px-3 pt-3 sm:px-5 sm:pt-4 pb-10">
        {/* CANVA FLOATING TOP CONTEXTUAL TOOLBAR */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="mb-3 rounded-xl glass-strip px-2.5 py-1.5 flex items-center justify-center gap-1 flex-wrap max-w-5xl"
        >
          {/* PASSPORT MODE FLOATING BAR (Matches Canva "Edit | Crop | Position | +Passport | +Stamp | Paste") */}
          {mode === 'passport' && (
            <>
              {(photos.length > 0 || passportItems.length > 0) ? (
                <>
                  <button
                    type="button"
                    onClick={() => onEditPhoto(activePassportPhotoIdx)}
                    className="px-2.5 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap"
                    title={lang === 'bn' ? 'ছবি এডিট ও কালার ঠিক করুন' : 'Edit & Adjust Photo'}
                  >
                    <Edit3 className="w-3.5 h-3.5 text-[#D97706] dark:text-amber-400" />
                    <span>{lang === 'bn' ? 'এডিট' : 'Edit'}</span>
                  </button>

                  {onCropPhoto && (
                    <button
                      type="button"
                      onClick={() => onCropPhoto(activePassportPhotoIdx)}
                      className="px-2.5 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap"
                      title={lang === 'bn' ? 'ছবি ক্রপ ও সোজা করুন' : 'Crop & Straighten'}
                    >
                      <Scissors className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                      <span>{lang === 'bn' ? 'ক্রপ' : 'Crop'}</span>
                    </button>
                  )}

                  {onOpenPassportInspector && (
                    <button
                      type="button"
                      onClick={onOpenPassportInspector}
                      className="px-2.5 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap"
                      title={lang === 'bn' ? 'অটো ব্যাকগ্রাউন্ড ও আগে/পরে তুলনা' : 'Before / After & Auto BG'}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      <span>{lang === 'bn' ? 'আগে/পরে' : 'Auto BG'}</span>
                    </button>
                  )}

                  <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-0.5" />

                  {/* Move Mode Pill */}
                  <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg text-xs">
                    <button
                      type="button"
                      onClick={() => setMoveMode('all')}
                      className={`py-1 px-2 rounded-md font-semibold text-[11px] flex items-center gap-1 transition cursor-pointer ${
                        moveMode === 'all'
                          ? 'bg-white dark:bg-slate-900 text-[#D97706] dark:text-amber-300 shadow-2xs'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                      title={lang === 'bn' ? 'সবগুলো ছবি একসাথে নড়বে' : 'Move all photos together'}
                    >
                      <Layers className="w-3 h-3" />
                      <span>{lang === 'bn' ? `সব (${passportItems.length})` : `All (${passportItems.length})`}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMoveMode('mark')}
                      className={`py-1 px-2 rounded-md font-semibold text-[11px] flex items-center gap-1 transition cursor-pointer ${
                        moveMode === 'mark'
                          ? 'bg-white dark:bg-slate-900 text-[#D97706] dark:text-amber-300 shadow-2xs'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                      title={lang === 'bn' ? '২+ মার্ক করে একসাথে মুভ করুন' : 'Mark 2+ photos'}
                    >
                      <Check className="w-3 h-3" />
                      <span>{lang === 'bn' ? `মার্ক (${markedItemIds.length})` : `Mark (${markedItemIds.length})`}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMoveMode('single')}
                      className={`py-1 px-2 rounded-md font-semibold text-[11px] flex items-center gap-1 transition cursor-pointer ${
                        moveMode === 'single'
                          ? 'bg-white dark:bg-slate-900 text-[#D97706] dark:text-amber-300 shadow-2xs'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                      title={lang === 'bn' ? 'একটি ছবি আলাদাভাবে নড়বে' : 'Move single photo'}
                    >
                      <MousePointer className="w-3 h-3" />
                      <span>{lang === 'bn' ? 'সিঙ্গেল' : 'Single'}</span>
                    </button>
                  </div>

                  {/* Position Popover Button (Align Top/Center/Bottom, Grid, 2mm Nudge) */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowPositionPopover((v) => !v)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer transition whitespace-nowrap ${
                        showPositionPopover
                          ? 'bg-[#FFF4E0] dark:bg-amber-950/50 text-[#D97706] dark:text-amber-300'
                          : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100'
                      }`}
                    >
                      <Move className="w-3.5 h-3.5" />
                      <span>{lang === 'bn' ? 'পজিশন' : 'Position'}</span>
                      <ChevronDown className="w-3 h-3 opacity-60" />
                    </button>

                    {showPositionPopover && (
                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="glass-dropdown studio-dropdown-enter absolute left-0 mt-2 w-60 rounded-xl p-2.5 z-50 space-y-2.5 text-xs"
                      >
                        <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                          {lang === 'bn' ? 'পেপারে সারিবদ্ধ করুন' : 'Align to Page'}
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          <button
                            type="button"
                            onClick={() => handleAlignPassportTargets('top')}
                            className="py-1.5 px-2 rounded-lg glass-tile font-semibold flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <ArrowUpToLine className="w-3 h-3 text-[#D97706]" />
                            <span>{lang === 'bn' ? 'উপরে' : 'Top'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAlignPassportTargets('center')}
                            className="py-1.5 px-2 rounded-lg glass-tile font-semibold flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Target className="w-3 h-3 text-[#D97706]" />
                            <span>{lang === 'bn' ? 'মাঝে' : 'Center'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAlignPassportTargets('bottom')}
                            className="py-1.5 px-2 rounded-lg glass-tile font-semibold flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <ArrowDownToLine className="w-3 h-3 text-[#D97706]" />
                            <span>{lang === 'bn' ? 'নিচে' : 'Bottom'}</span>
                          </button>
                        </div>

                        <div className="flex items-center justify-between pt-1 border-t border-slate-200 dark:border-slate-700">
                          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            {lang === 'bn' ? '২ মিমি সরান' : 'Nudge (2mm)'}
                          </span>
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => handleNudge(0, -2)}
                              className="p-1.5 rounded-lg glass-tile cursor-pointer"
                              title={lang === 'bn' ? 'উপরে' : 'Up'}
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleNudge(0, 2)}
                              className="p-1.5 rounded-lg glass-tile cursor-pointer"
                              title={lang === 'bn' ? 'নিচে' : 'Down'}
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleNudge(-2, 0)}
                              className="p-1.5 rounded-lg glass-tile cursor-pointer"
                              title={lang === 'bn' ? 'বামে' : 'Left'}
                            >
                              <ArrowLeft className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleNudge(2, 0)}
                              className="p-1.5 rounded-lg glass-tile cursor-pointer"
                              title={lang === 'bn' ? 'ডানে' : 'Right'}
                            >
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          </div>
                        </div>

                        {onAutoAlignGrid && (
                          <button
                            type="button"
                            onClick={() => {
                              onAutoAlignGrid();
                              setShowPositionPopover(false);
                            }}
                            className="w-full py-1.5 px-2.5 rounded-lg bg-[#E58D00] hover:bg-[#C97A00] text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>{lang === 'bn' ? 'গ্রিডে সারিবদ্ধ করুন' : 'Auto Align Grid'}</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-0.5" />
                </>
              ) : (
                onUploadPassportTrigger && (
                  <button
                    type="button"
                    onClick={onUploadPassportTrigger}
                    className="px-2.5 py-1 rounded-lg bg-[#E58D00] hover:bg-[#C97A00] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'ছবি আপলোড' : 'Upload Photo'}</span>
                  </button>
                )
              )}

              {onAddPassportCopy && (
                <button
                  type="button"
                  onClick={() => onAddPassportCopy(undefined, activePassportPageIndex)}
                  className="px-2.5 py-1 rounded-lg hover:bg-[#FFF4E0] dark:hover:bg-amber-950/40 text-[#D97706] dark:text-amber-300 text-xs font-semibold flex items-center gap-1 cursor-pointer transition whitespace-nowrap"
                  title={lang === 'en' ? 'Add 1 Passport photo (35x45mm)' : '১টি পাসপোর্ট ছবি যোগ করুন'}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{lang === 'en' ? 'Passport' : 'পাসপোর্ট'}</span>
                </button>
              )}

              {onAddStampCopy && (
                <button
                  type="button"
                  onClick={() => onAddStampCopy(undefined, activePassportPageIndex)}
                  className="px-2.5 py-1 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-1 cursor-pointer transition whitespace-nowrap"
                  title={lang === 'en' ? 'Add 1 Stamp photo (20x25mm)' : '১টি স্ট্যাম্প ছবি যোগ করুন'}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{lang === 'en' ? 'Stamp' : 'স্ট্যাম্প'}</span>
                </button>
              )}

              {onPastePassportImage && (
                <button
                  type="button"
                  onClick={() => onPastePassportImage('direct', activePassportPageIndex)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer transition whitespace-nowrap ${
                    hasCopiedPhoto
                      ? 'bg-amber-50 hover:bg-amber-100 text-[#B45309] border border-amber-300 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-700'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100'
                  }`}
                  title={lang === 'bn' ? 'ক্লিপবোর্ড থেকে ছবি পেস্ট করুন (Ctrl+V)' : 'Paste image from clipboard (Ctrl+V)'}
                >
                  <ClipboardPaste className="w-3.5 h-3.5 text-[#D97706] dark:text-amber-400" />
                  <span>{lang === 'bn' ? (hasCopiedPhoto ? 'পেস্ট করুন' : 'পেস্ট') : 'Paste'}</span>
                </button>
              )}

              {activePassportItem && onDuplicateItem && (
                <button
                  type="button"
                  onClick={() => onDuplicateItem(activePassportItem.id)}
                  className="px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1 cursor-pointer transition whitespace-nowrap"
                  title={lang === 'bn' ? 'ডুপ্লিকেট (Ctrl+D)' : 'Duplicate (Ctrl+D)'}
                >
                  <CopyPlus className="w-3.5 h-3.5" />
                </button>
              )}

              {activePassportItem && onDeleteItem && (
                <button
                  type="button"
                  onClick={() => onDeleteItem(activePassportItem.id)}
                  className="px-2 py-1 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center gap-1 cursor-pointer transition whitespace-nowrap"
                  title={lang === 'bn' ? 'মুছে ফেলুন (Del)' : 'Delete (Del)'}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </>
          )}

          {/* NID MODE FLOATING BAR */}
          {mode === 'nid' && (
            <>
              {onUploadNidFrontTrigger && (
                <button
                  type="button"
                  onClick={onUploadNidFrontTrigger}
                  className="px-2.5 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-[#D97706]" />
                  <span>{lang === 'bn' ? 'সামনের অংশ' : 'Upload Front'}</span>
                </button>
              )}
              {onUploadNidBackTrigger && (
                <button
                  type="button"
                  onClick={onUploadNidBackTrigger}
                  className="px-2.5 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-[#D97706]" />
                  <span>{lang === 'bn' ? 'পেছনের অংশ' : 'Upload Back'}</span>
                </button>
              )}
              {nid.frontImage && onEditNidSide && (
                <button
                  type="button"
                  onClick={() => onEditNidSide('front')}
                  className="px-2.5 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                  <span>{lang === 'bn' ? 'ফ্রন্ট এডিট' : 'Edit Front'}</span>
                </button>
              )}
              {nid.backImage && onEditNidSide && (
                <button
                  type="button"
                  onClick={() => onEditNidSide('back')}
                  className="px-2.5 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                  <span>{lang === 'bn' ? 'ব্যাক এডিট' : 'Edit Back'}</span>
                </button>
              )}
            </>
          )}

          {/* LAMINATION MODE FLOATING BAR */}
          {mode === 'lamination' && lamination && (
            <>
              <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg text-xs">
                <button
                  type="button"
                  onClick={() => setLamMoveMode('both')}
                  className={`py-1 px-2.5 rounded-md font-semibold text-xs flex items-center gap-1 transition cursor-pointer ${
                    lamMoveMode === 'both'
                      ? 'bg-white dark:bg-slate-900 text-[#D97706] dark:text-amber-300 shadow-2xs'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'দুইটা একসাথে' : 'Move Both'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLamMoveMode('single')}
                  className={`py-1 px-2 rounded-md font-semibold text-xs flex items-center gap-1 transition cursor-pointer ${
                    lamMoveMode === 'single'
                      ? 'bg-white dark:bg-slate-900 text-[#D97706] dark:text-amber-300 shadow-2xs'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <MousePointer className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'সিঙ্গেল' : 'Single'}</span>
                </button>
              </div>
              {onAlignLaminationTopCenter && (
                <button
                  type="button"
                  onClick={onAlignLaminationTopCenter}
                  className="py-1 px-2.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <AlignCenterHorizontal className="w-3.5 h-3.5 text-[#D97706]" />
                  <span>{t.laminationTopCenter}</span>
                </button>
              )}
              {onSnapLaminationLevel && (
                <button
                  type="button"
                  onClick={onSnapLaminationLevel}
                  className="py-1 px-2.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Columns2 className="w-3.5 h-3.5 text-[#D97706]" />
                  <span>{t.laminationSnapLevel}</span>
                </button>
              )}
              {onCenterLaminationPage && (
                <button
                  type="button"
                  onClick={onCenterLaminationPage}
                  className="py-1 px-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  title={lang === 'bn' ? 'পেজের মাঝে নিন' : 'Center on sheet'}
                >
                  <Target className="w-3.5 h-3.5 text-[#D97706]" />
                </button>
              )}
              {onSwapLaminationSides && (
                <button
                  type="button"
                  onClick={onSwapLaminationSides}
                  className="py-1 px-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  title={t.laminationSwapSides}
                >
                  <ArrowLeftRight className="w-3.5 h-3.5 text-[#D97706]" />
                </button>
              )}
              {onToggleLaminationFoldLine && (
                <button
                  type="button"
                  onClick={onToggleLaminationFoldLine}
                  className={`py-1 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                    lamination.showFoldLine
                      ? 'bg-[#E58D00] text-white'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Scissors className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'ভাঁজ দাগ' : 'Fold'}</span>
                </button>
              )}
            </>
          )}

          {/* DOCUMENT MODE FLOATING BAR */}
          {mode === 'document' && documentSettings && (
            documentSettings.pages.length > 0 ? (
              <>
                {documentSettings.pages.length > 1 && (
                  <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg text-xs">
                    <button
                      type="button"
                      onClick={() => setDocViewMode('all')}
                      className={`py-1 px-2.5 rounded-md font-semibold text-xs flex items-center gap-1 transition cursor-pointer ${
                        docViewMode === 'all'
                          ? 'bg-white dark:bg-slate-900 text-[#D97706] dark:text-amber-300 shadow-2xs'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <LayoutList className="w-3.5 h-3.5" />
                      <span>{lang === 'en' ? `All (${documentSettings.pages.length})` : `সব (${documentSettings.pages.length})`}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDocViewMode('single')}
                      className={`py-1 px-2 rounded-md font-semibold text-xs flex items-center gap-1 transition cursor-pointer ${
                        docViewMode === 'single'
                          ? 'bg-white dark:bg-slate-900 text-[#D97706] dark:text-amber-300 shadow-2xs'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <Square className="w-3 h-3" />
                      <span>{lang === 'en' ? 'Single' : 'একটি'}</span>
                    </button>
                  </div>
                )}

                {documentSettings.pages.length > 1 && docViewMode === 'single' && (
                  <div className="flex items-center bg-slate-100 dark:bg-slate-800 rounded-lg p-0.5 text-xs">
                    <button
                      type="button"
                      disabled={documentSettings.activePageIndex <= 0}
                      onClick={() => onSelectDocumentPage?.(Math.max(0, documentSettings.activePageIndex - 1))}
                      className="p-1 rounded hover:bg-white dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-2 font-mono font-semibold tabular-nums">
                      {documentSettings.activePageIndex + 1}/{documentSettings.pages.length}
                    </span>
                    <button
                      type="button"
                      disabled={documentSettings.activePageIndex >= documentSettings.pages.length - 1}
                      onClick={() =>
                        onSelectDocumentPage?.(
                          Math.min(documentSettings.pages.length - 1, documentSettings.activePageIndex + 1)
                        )
                      }
                      className="p-1 rounded hover:bg-white dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => onRotateDocumentPage?.(documentSettings.activePageIndex)}
                  className="py-1 px-2.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <RotateCw className="w-3.5 h-3.5 text-[#D97706]" />
                  <span>{t.rotate90}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onChangeDocumentFitMode?.(
                      documentSettings.fitMode === 'contain'
                        ? 'cover'
                        : documentSettings.fitMode === 'cover'
                        ? 'stretch'
                        : 'contain'
                    )
                  }
                  className="py-1 px-2.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5 text-[#D97706]" />
                  <span>
                    {documentSettings.fitMode === 'contain'
                      ? lang === 'en'
                        ? 'Fit'
                        : 'ফিট'
                      : documentSettings.fitMode === 'cover'
                      ? lang === 'en'
                        ? 'Fill'
                        : 'ফিল'
                      : lang === 'en'
                      ? 'Stretch'
                      : 'স্ট্রেচ'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onToggleDocumentWhiteFilter?.(documentSettings.activePageIndex)}
                  className={`py-1 px-2.5 rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                    documentSettings.pages[documentSettings.activePageIndex]?.autoWhiteDocument
                      ? 'glass-btn-emerald text-white'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{lang === 'en' ? 'White Paper' : 'সাদা স্ক্যান'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onEditDocumentPage?.(documentSettings.activePageIndex)}
                  className="py-1 px-2.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5 text-[#D97706]" />
                  <span>{t.editDocument}</span>
                </button>

                {onUploadDocumentTrigger && (
                  <button
                    type="button"
                    onClick={onUploadDocumentTrigger}
                    className="py-1 px-2.5 rounded-lg hover:bg-[#FFF4E0] dark:hover:bg-amber-950/40 text-[#D97706] dark:text-amber-300 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{lang === 'en' ? 'Add Pages' : 'পেজ যোগ'}</span>
                  </button>
                )}

                {onDownloadAllPdf && (
                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={onDownloadAllPdf}
                    className="py-1 px-2.5 rounded-lg glass-btn-emerald text-white text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-60"
                  >
                    {isExporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5" />}
                    <span>{lang === 'en' ? `PDF (${documentSettings.pages.length})` : `সব PDF (${documentSettings.pages.length})`}</span>
                  </button>
                )}
                {onPrintAll && (
                  <button
                    type="button"
                    onClick={onPrintAll}
                    className="py-1 px-2.5 rounded-lg glass-btn-primary text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{lang === 'en' ? `Print (${documentSettings.pages.length})` : `প্রিন্ট (${documentSettings.pages.length})`}</span>
                  </button>
                )}
              </>
            ) : (
              onUploadDocumentTrigger && (
                <button
                  type="button"
                  onClick={onUploadDocumentTrigger}
                  className="py-1 px-3 rounded-lg glass-btn-primary text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{t.uploadDocument}</span>
                </button>
              )
            )
          )}

          {/* PHOTO PRINT FLOATING BAR */}
          {mode === 'photoprint' && photoPrintSettings && photoPrintGrid && (
            <>
              <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg text-xs">
                <button
                  type="button"
                  onClick={() => setPpMoveMode('single')}
                  className={`py-1 px-2 rounded-md font-semibold text-xs flex items-center gap-1 transition cursor-pointer ${
                    ppMoveMode === 'single'
                      ? 'bg-white dark:bg-slate-900 text-[#D97706] dark:text-amber-300 shadow-2xs'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <MousePointer className="w-3 h-3" />
                  <span>{lang === 'bn' ? 'সিঙ্গেল' : 'Single'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPpMoveMode('mark')}
                  className={`py-1 px-2 rounded-md font-semibold text-xs flex items-center gap-1 transition cursor-pointer ${
                    ppMoveMode === 'mark'
                      ? 'bg-white dark:bg-slate-900 text-[#D97706] dark:text-amber-300 shadow-2xs'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <Check className="w-3 h-3" />
                  <span>{lang === 'bn' ? `মার্ক (${markedPpIndices.length})` : `Mark (${markedPpIndices.length})`}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPpMoveMode('all')}
                  className={`py-1 px-2 rounded-md font-semibold text-xs flex items-center gap-1 transition cursor-pointer ${
                    ppMoveMode === 'all'
                      ? 'bg-white dark:bg-slate-900 text-[#D97706] dark:text-amber-300 shadow-2xs'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <Layers className="w-3 h-3" />
                  <span>{lang === 'bn' ? `সব (${photoPrintGrid.totalSlots})` : `All (${photoPrintGrid.totalSlots})`}</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => handlePpAlign('top')}
                className="py-1 px-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <ArrowUpToLine className="w-3.5 h-3.5 text-[#D97706]" />
                <span>{lang === 'bn' ? 'উপরে' : 'Top'}</span>
              </button>
              <button
                type="button"
                onClick={() => handlePpAlign('center')}
                className="py-1 px-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Target className="w-3.5 h-3.5 text-[#D97706]" />
                <span>{lang === 'bn' ? 'মাঝে' : 'Center'}</span>
              </button>
              <button
                type="button"
                onClick={() => handlePpAlign('bottom')}
                className="py-1 px-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <ArrowDownToLine className="w-3.5 h-3.5 text-[#D97706]" />
                <span>{lang === 'bn' ? 'নিচে' : 'Bottom'}</span>
              </button>
              <button
                type="button"
                onClick={() => handlePpAlign('fit-paper')}
                className="py-1 px-2 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'ফিট' : 'Fit'}</span>
              </button>
              {photoPrintSettings.slotPositions &&
                Object.keys(photoPrintSettings.slotPositions).length > 0 &&
                onResetPhotoPrintPositions && (
                  <button
                    type="button"
                    onClick={onResetPhotoPrintPositions}
                    className="py-1 px-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3 text-[#D97706]" />
                    <span>{lang === 'bn' ? 'রিসেট' : 'Reset'}</span>
                  </button>
                )}
            </>
          )}
        </div>

      {/* Inline Copy / Paste Notification Toast */}
      {mode === 'passport' && clipboardNotice && (
        <div
          className={`mb-2.5 px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 shadow-sm border max-w-2xl ${
            clipboardNotice.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300/80 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200'
              : clipboardNotice.type === 'error'
              ? 'bg-red-50 dark:bg-red-950/60 border-red-300/80 dark:border-red-700 text-red-800 dark:text-red-200'
              : 'bg-blue-50 dark:bg-blue-950/60 border-blue-300/80 dark:border-blue-700 text-blue-800 dark:text-blue-200'
          }`}
        >
          <ClipboardPaste className="w-3.5 h-3.5 shrink-0" />
          <span>{clipboardNotice.text}</span>
        </div>
      )}

      {/* Photo Print Interactive Hint Banner */}
      {mode === 'photoprint' && photoPrintSettings && photoPrintGrid && (
        <div className="mb-3 text-[11px] rounded-xl glass-banner px-3 py-1.5 flex items-center gap-2 max-w-5xl w-full justify-between flex-wrap text-slate-800 dark:text-slate-100">
          <div className="flex items-center gap-1.5 flex-wrap">
            <Move className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>
              {ppMoveMode === 'all' ? (
                lang === 'bn'
                  ? 'সবগুলো ছবি একসাথে মাউস দিয়ে টেনে পেপারের উপরে, নিচে বা যেকোনো জায়গায় সরান।'
                  : 'Drag any slot to move all slots together across the sheet.'
              ) : ppMoveMode === 'mark' || markedPpIndices.length >= 2 ? (
                lang === 'bn'
                  ? `মার্ক করা ${markedPpIndices.length}টি ছবি একসাথে টেনে সরান (Shift+ক্লিক দিয়েও মার্ক করা যাবে)।`
                  : `Drag any marked slot to move ${markedPpIndices.length} marked photos together (Shift+Click toggles marks).`
              ) : (
                lang === 'bn'
                  ? 'যেকোনো ছবি মাউস দিয়ে টেনে মুভ করুন, অথবা Shift+ক্লিক / মার্ক বাটনে ২+ ছবি একসাথে মুভ করুন।'
                  : 'Drag any photo freely with mouse, or Shift+Click / use Mark to move 2+ photos together.'
              )}
            </span>
          </div>
          <span className="text-[10px] opacity-75 font-mono hidden md:inline">
            {lang === 'bn' ? 'কীবোর্ড: ← → ↑ ↓ · Shift+Click = মার্ক' : 'Keys: ← → ↑ ↓ · Shift+Click = Mark'}
          </span>
        </div>
      )}

      {/* Movement instruction tip — kept hidden in Canva minimalist stage unless Photo Print */}
      {mode === 'passport' && isSheetLocked && (
        <div className="mb-2.5 px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-300/80 dark:border-amber-700 text-amber-800 dark:text-amber-200 text-xs font-semibold flex items-center gap-2">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          <span>
            {lang === 'bn'
              ? 'শীট লক করা আছে — ড্র্যাগ করতে চাইলে পেজের উপরে লক আইকনে ক্লিক করে আনলক করুন।'
              : 'Sheet is locked — click the Lock icon above the page to unlock dragging.'}
          </span>
        </div>
      )}

      {/* Lamination Drag & Fold Instruction Banner */}
      {mode === 'lamination' && lamination && (
        <div
          className="mb-3 text-[11px] rounded-xl glass-banner px-3 py-1.5 flex items-center gap-1.5 sm:gap-2 max-w-5xl w-full justify-between flex-wrap transition text-slate-800 dark:text-slate-100"
        >
          <div className="flex items-center gap-1.5 flex-wrap">
            <Move className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>
              {lamMoveMode === 'both' ? (
                <>
                  <strong className="text-blue-700 dark:text-blue-300">
                    {lang === 'bn' ? 'দুইটা একসাথে মুভ:' : 'Move Both Active:'}
                  </strong>{' '}
                  {lang === 'bn'
                    ? 'মাউস দিয়ে টেনে বাম ফ্রন্ট ও ডান ব্যাক একসাথে পেপারের যেকোনো জায়গায় সরান। উভয় কার্ডের সাইজ সমান লক করা।'
                    : 'Drag either card to move Front (Left) & Back (Right) together. Both sides stay strictly equal size.'}
                </>
              ) : (
                <>
                  <strong className="text-slate-900 dark:text-white">
                    {lang === 'bn' ? 'সিঙ্গেল মুভ চালু:' : 'Single Card Move:'}
                  </strong>{' '}
                  {lang === 'bn'
                    ? 'ফ্রন্ট বা ব্যাক যেকোনো একটি আলাদাভাবে টেনে জায়গা পরিবর্তন করুন।'
                    : 'Drag Front or Back independently to adjust position.'}
                </>
              )}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-700 dark:text-emerald-400 font-semibold">
              <Lock className="w-3 h-3" />
              {lamination.cardWidth}×{lamination.cardHeight} mm
            </span>
            <button
              type="button"
              onClick={() => setLamMoveMode(lamMoveMode === 'both' ? 'single' : 'both')}
              className="text-[10px] font-bold underline cursor-pointer text-blue-600 dark:text-blue-400 hover:text-blue-800"
            >
              {lamMoveMode === 'both'
                ? lang === 'bn'
                  ? 'সিঙ্গেল মুভ করুন'
                  : 'Switch to Single'
                : lang === 'bn'
                ? 'দুইটা একসাথে মুভ করুন'
                : 'Switch to Move Both'}
            </button>
          </div>
        </div>
      )}

      {/* Multi-Page Document Batch Ready Banner */}
      {mode === 'document' && documentSettings && documentSettings.pages.length > 1 && (
        <div className="mb-3 text-[11px] rounded-xl glass-banner px-3 py-1.5 flex items-center gap-2 max-w-5xl w-full justify-between flex-wrap text-slate-800 dark:text-slate-100">
          <div className="flex items-center gap-1.5 flex-wrap">
            <Layers className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>
              <strong className="text-blue-700 dark:text-blue-300">
                {lang === 'en'
                  ? `${documentSettings.pages.length} Pages Ready:`
                  : `${documentSettings.pages.length}টি পেজ প্রস্তুত:`}
              </strong>{' '}
              {lang === 'en'
                ? 'All pages auto-fitted to paper. Print all together or download a single combined PDF.'
                : 'সব পেজ অটো-ফিট করা হয়েছে। এক ক্লিকে সবগুলো একসাথে প্রিন্ট বা একসাথে PDF ডাউনলোড করুন।'}
            </span>
          </div>
          <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 hidden sm:inline">
            {lang === 'en' ? 'Hover paper + Scroll = Zoom' : 'পেজে মাউস স্ক্রল = জুম'}
          </span>
        </div>
      )}

      {/* Floating Liquid Glass Zoom HUD (briefly visible during hover wheel-zoom) */}
      {zoomHudVisible && (
        <div className="fixed bottom-16 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 glass-hud text-white px-4 py-1.5 rounded-full text-xs font-mono font-bold flex items-center gap-2 pointer-events-none select-none">
          <ZoomIn className="w-3.5 h-3.5 text-blue-400" />
          <span>{Math.round(zoom * 100)}%</span>
        </div>
      )}

      {/* Realistic Paper Sheet Canvas Stage (Supports Hover Mouse-Wheel Zoom, Drag-Drop & Right-Click Copy/Paste) */}
      <div
        ref={paperStageRef}
        onDragEnter={handlePassportStageDragEnter}
        onDragOver={handlePassportStageDragOver}
        onDragLeave={handlePassportStageDragLeave}
        onDrop={handlePassportStageDrop}
        onContextMenu={(e) => handlePassportContextMenu(e)}
        className="relative pb-16"
      >
        {mode === 'document' &&
        documentSettings &&
        documentSettings.pages.length > 1 &&
        docViewMode === 'all' ? (
          /* MULTI-PAGE STACKED DOCUMENT PREVIEW (All Uploaded Pages with Canva Page Header Strip) */
          <div className="flex flex-col items-center gap-6">
            {documentSettings.pages.map((docPage, idx) => {
              const isActive = idx === documentSettings.activePageIndex;
              const placement = calculateDocumentPlacement({
                imgWidth: docPage.naturalWidth || 1000,
                imgHeight: docPage.naturalHeight || 1414,
                paperWidthMm,
                paperHeightMm,
                marginMm: documentSettings.marginMm,
                fitMode: documentSettings.fitMode,
                autoRotateToFit: documentSettings.autoRotateToFit,
              });

              return (
                <div
                  key={docPage.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectDocumentPage?.(idx);
                  }}
                  className="flex flex-col items-center gap-1.5"
                >
                  {/* Canva Per-Page Header Strip */}
                  <div
                    className="w-full flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-200 px-0.5"
                    style={{ width: `${sheetWidthPx}px`, maxWidth: '92vw' }}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-bold text-slate-900 dark:text-white shrink-0">
                        {lang === 'bn' ? `পেজ ${idx + 1}` : `Page ${idx + 1}`}
                      </span>
                      <span className="text-slate-400">-</span>
                      <span className="truncate text-slate-600 dark:text-slate-300 font-medium">
                        {docPage.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      {onReorderDocumentPage && (
                        <>
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={(e) => {
                              e.stopPropagation();
                              onReorderDocumentPage(idx, idx - 1);
                            }}
                            className="p-1 rounded-md hover:bg-black/8 dark:hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                            title={lang === 'en' ? 'Move page up' : 'উপরে তুলুন'}
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === documentSettings.pages.length - 1}
                            onClick={(e) => {
                              e.stopPropagation();
                              onReorderDocumentPage(idx, idx + 1);
                            }}
                            className="p-1 rounded-md hover:bg-black/8 dark:hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                            title={lang === 'en' ? 'Move page down' : 'নিচে নামান'}
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectDocumentPage?.(idx);
                          onRotateDocumentPage?.(idx);
                        }}
                        className="p-1 rounded-md hover:bg-black/8 dark:hover:bg-white/10 cursor-pointer"
                        title={t.rotate90}
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectDocumentPage?.(idx);
                          onToggleDocumentWhiteFilter?.(idx);
                        }}
                        className={`p-1 rounded-md transition cursor-pointer ${
                          docPage.autoWhiteDocument
                            ? 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10'
                            : 'hover:bg-black/8 dark:hover:bg-white/10'
                        }`}
                        title={lang === 'en' ? 'Clean White Paper' : 'সাদা স্ক্যান'}
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectDocumentPage?.(idx);
                          onEditDocumentPage?.(idx);
                        }}
                        className="p-1 rounded-md hover:bg-black/8 dark:hover:bg-white/10 cursor-pointer"
                        title={t.editDocument}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      {onRemoveDocumentPage && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemoveDocumentPage(idx);
                          }}
                          className="p-1 rounded-md hover:bg-rose-500/15 text-slate-600 dark:text-slate-300 hover:text-rose-600 cursor-pointer"
                          title={lang === 'en' ? 'Delete page' : 'পেজ মুছুন'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {onUploadDocumentTrigger && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onUploadDocumentTrigger();
                          }}
                          className="p-1 rounded-md hover:bg-black/8 dark:hover:bg-white/10 cursor-pointer"
                          title={lang === 'en' ? 'Add page' : 'নতুন পেজ যোগ'}
                        >
                          <FilePlus2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Crisp White Printable Paper Sheet with Amber-Gold Selection Border */}
                  <div
                    className={`glass-stage transition-all ${
                      isActive ? 'ring-2 ring-[#E58D00]' : 'hover:ring-1 hover:ring-[#E58D00]/55'
                    }`}
                  >
                    <div
                      className="relative bg-white transition-all duration-150 overflow-hidden"
                      style={{
                        width: `${sheetWidthPx}px`,
                        height: `${sheetHeightPx}px`,
                        minWidth: `${sheetWidthPx}px`,
                        minHeight: `${sheetHeightPx}px`,
                        filter:
                          colorProfile === 'bw'
                            ? 'grayscale(100%)'
                            : colorProfile === 'cmyk'
                            ? 'saturate(0.85) contrast(1.05)'
                            : 'none',
                      }}
                    >
                      <div
                        className="absolute border border-dashed border-blue-400/25 pointer-events-none"
                        style={{
                          top: `${documentSettings.marginMm * mmToPx}px`,
                          left: `${documentSettings.marginMm * mmToPx}px`,
                          right: `${documentSettings.marginMm * mmToPx}px`,
                          bottom: `${documentSettings.marginMm * mmToPx}px`,
                        }}
                      />
                      <div
                        className="absolute overflow-hidden pointer-events-none"
                        style={{
                          left: `${placement.availXmm * mmToPx}px`,
                          top: `${placement.availYmm * mmToPx}px`,
                          width: `${placement.availWmm * mmToPx}px`,
                          height: `${placement.availHmm * mmToPx}px`,
                        }}
                      >
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectDocumentPage?.(idx);
                            onEditDocumentPage?.(idx);
                          }}
                          className="absolute group pointer-events-auto cursor-pointer"
                          style={{
                            left: `${(placement.xMm - placement.availXmm) * mmToPx}px`,
                            top: `${(placement.yMm - placement.availYmm) * mmToPx}px`,
                            width: `${placement.widthMm * mmToPx}px`,
                            height: `${placement.heightMm * mmToPx}px`,
                          }}
                        >
                          {placement.shouldRotate90 ? (
                            <div
                              style={{
                                position: 'absolute',
                                left: '50%',
                                top: '50%',
                                width: `${placement.heightMm * mmToPx}px`,
                                height: `${placement.widthMm * mmToPx}px`,
                                transform: 'translate(-50%, -50%) rotate(90deg)',
                              }}
                            >
                              <img
                                src={docPage.processedSrc || docPage.originalSrc}
                                alt={docPage.name}
                                className="w-full h-full object-fill block select-none"
                              />
                            </div>
                          ) : (
                            <img
                              src={docPage.processedSrc || docPage.originalSrc}
                              alt={docPage.name}
                              className="w-full h-full object-fill block select-none"
                            />
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectDocumentPage?.(idx);
                              onEditDocumentPage?.(idx);
                            }}
                            className="absolute bottom-2 right-2 px-2.5 py-1 glass-hud text-white text-[11px] font-semibold rounded-lg opacity-0 group-hover:opacity-100 transition flex items-center gap-1 cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>{t.editDocument}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : mode === 'passport' ? (
          /* MULTI-PAGE STACKED PASSPORT PREVIEW (Canva Stacked Pages with Add / Duplicate / Delete / Scroll) */
          <div className="flex flex-col items-center gap-6">
            {Array.from({ length: totalPassportPages }, (_, pageIdx) => {
              const pageItems = passportItems.filter((item) => (item.pageIndex ?? 0) === pageIdx);
              const isActivePage = pageIdx === activePassportPageIndex;
              const pageBounds =
                pageItems.length > 0
                  ? {
                      x: Math.min(...pageItems.map((p) => p.x)),
                      y: Math.min(...pageItems.map((p) => p.y)),
                      width:
                        Math.max(...pageItems.map((p) => p.x + p.width)) -
                        Math.min(...pageItems.map((p) => p.x)),
                      height:
                        Math.max(...pageItems.map((p) => p.y + p.height)) -
                        Math.min(...pageItems.map((p) => p.y)),
                    }
                  : null;

              const leftMarginHighlightMm =
                pageItems.length > 0
                  ? Math.min(margins.left, Math.min(...pageItems.map((p) => p.x)))
                  : emptyPreviewSlots.length > 0
                  ? Math.min(margins.left, Math.min(...emptyPreviewSlots.map((p) => p.x)))
                  : margins.left;
              const rightMarginHighlightMm =
                pageItems.length > 0
                  ? Math.min(
                      margins.right,
                      Math.max(0, paperWidthMm - Math.max(...pageItems.map((p) => p.x + p.width)))
                    )
                  : emptyPreviewSlots.length > 0
                  ? Math.min(
                      margins.right,
                      Math.max(0, paperWidthMm - Math.max(...emptyPreviewSlots.map((p) => p.x + p.width)))
                    )
                  : margins.right;

              return (
                <div
                  key={`passport-sheet-page-${pageIdx}`}
                  ref={(el) => {
                    passportPageRefs.current[pageIdx] = el;
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectPassportPage?.(pageIdx);
                    onSelectItem?.(null);
                    setShowPositionPopover(false);
                  }}
                  onDragEnter={(e) => {
                    handlePassportStageDragEnter(e);
                    setDragOverPassportPageIdx(pageIdx);
                  }}
                  onDragOver={(e) => {
                    handlePassportStageDragOver(e);
                    if (dragOverPassportPageIdx !== pageIdx) setDragOverPassportPageIdx(pageIdx);
                  }}
                  onDrop={(e) => handlePassportStageDrop(e, pageIdx)}
                  onContextMenu={(e) => handlePassportContextMenu(e, undefined, pageIdx)}
                  className="flex flex-col items-center gap-1.5"
                >
                  {/* CANVA PAGE HEADER STRIP DIRECTLY ABOVE THIS SHEET */}
                  <div
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectPassportPage?.(pageIdx);
                    }}
                    className="w-full flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-200 px-0.5"
                    style={{ width: `${sheetWidthPx}px`, maxWidth: '92vw' }}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`font-bold shrink-0 ${
                          isActivePage ? 'text-[#D97706] dark:text-amber-300' : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {lang === 'bn' ? `পেজ ${pageIdx + 1}` : `Page ${pageIdx + 1}`}
                      </span>
                      <span className="text-slate-400">-</span>
                      <span className="truncate text-slate-600 dark:text-slate-300 font-medium tabular-nums">
                        {paper.name} ({paperWidthMm}×{paperHeightMm}mm) · {countSummaryFor(pageItems)}
                      </span>
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      {totalPassportPages > 1 && onReorderPassportPage && (
                        <>
                          <button
                            type="button"
                            disabled={pageIdx === 0}
                            onClick={(e) => {
                              e.stopPropagation();
                              onReorderPassportPage(pageIdx, pageIdx - 1);
                            }}
                            className="p-1 rounded-md hover:bg-black/8 dark:hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                            title={lang === 'en' ? 'Move page up' : 'উপরে তুলুন'}
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={pageIdx === totalPassportPages - 1}
                            onClick={(e) => {
                              e.stopPropagation();
                              onReorderPassportPage(pageIdx, pageIdx + 1);
                            }}
                            className="p-1 rounded-md hover:bg-black/8 dark:hover:bg-white/10 disabled:opacity-30 cursor-pointer"
                            title={lang === 'en' ? 'Move page down' : 'নিচে নামান'}
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}

                      {onCycleCuttingGuide && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onCycleCuttingGuide();
                          }}
                          className={`p-1 rounded-md transition cursor-pointer ${
                            cuttingGuide !== 'none'
                              ? 'text-[#D97706] dark:text-amber-300 bg-amber-500/10'
                              : 'hover:bg-black/8 dark:hover:bg-white/10'
                          }`}
                          title={
                            lang === 'bn'
                              ? `কাটিং গাইডলাইন (${cuttingGuideLabel}) — পরিবর্তন করতে ক্লিক করুন`
                              : `Cutting Guides (${cuttingGuideLabel}) — click to cycle`
                          }
                        >
                          {cuttingGuide === 'none' ? (
                            <EyeOff className="w-3.5 h-3.5" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setIsSheetLocked((v) => !v);
                        }}
                        className={`p-1 rounded-md transition cursor-pointer ${
                          isSheetLocked
                            ? 'text-amber-600 dark:text-amber-400 bg-amber-500/15'
                            : 'hover:bg-black/8 dark:hover:bg-white/10'
                        }`}
                        title={
                          isSheetLocked
                            ? lang === 'bn'
                              ? 'শীট আনলক করুন'
                              : 'Unlock Sheet Dragging'
                            : lang === 'bn'
                            ? 'শীট লক করুন (যাতে ছবি না সরে)'
                            : 'Lock Sheet Position'
                        }
                      >
                        {isSheetLocked ? (
                          <Lock className="w-3.5 h-3.5" />
                        ) : (
                          <Unlock className="w-3.5 h-3.5" />
                        )}
                      </button>

                      {/* Duplicate Page */}
                      {onDuplicatePassportPage && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDuplicatePassportPage(pageIdx);
                          }}
                          className="p-1 rounded-md hover:bg-black/8 dark:hover:bg-white/10 cursor-pointer"
                          title={lang === 'bn' ? 'পেইজ ডুপ্লিকেট করুন' : 'Duplicate page'}
                        >
                          <CopyPlus className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {/* Delete Page / Clear Page */}
                      {(totalPassportPages > 1 || pageItems.length > 0) &&
                        (onDeletePassportPage || onClearPassportSheet) && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (onDeletePassportPage) {
                                onDeletePassportPage(pageIdx);
                              } else {
                                onClearPassportSheet?.();
                              }
                            }}
                            className="p-1 rounded-md hover:bg-rose-500/15 hover:text-rose-600 cursor-pointer"
                            title={
                              totalPassportPages > 1
                                ? lang === 'bn'
                                  ? 'পেইজটি মুছুন'
                                  : 'Delete page'
                                : lang === 'bn'
                                ? 'শীট খালি করুন'
                                : 'Clear sheet'
                            }
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}

                      {/* Add New Page */}
                      {onAddPassportPage && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onAddPassportPage();
                          }}
                          className="p-1 rounded-md hover:bg-black/8 dark:hover:bg-white/10 cursor-pointer"
                          title={lang === 'bn' ? 'নতুন পেইজ যোগ করুন' : 'Add new page'}
                        >
                          <FilePlus2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Crisp White Printable Paper Sheet */}
                  <div
                    className={`glass-stage transition ${
                      isPassportSheetDragOver &&
                      (dragOverPassportPageIdx === pageIdx ||
                        (dragOverPassportPageIdx === null && isActivePage))
                        ? 'ring-2 ring-[#E58D00] bg-amber-500/10'
                        : isActivePage
                        ? 'ring-2 ring-[#E58D00]'
                        : 'hover:ring-1 hover:ring-[#E58D00]/55'
                    }`}
                  >
                    <div
                      className="relative bg-white transition-all duration-150 overflow-hidden"
                      style={{
                        width: `${sheetWidthPx}px`,
                        height: `${sheetHeightPx}px`,
                        minWidth: `${sheetWidthPx}px`,
                        minHeight: `${sheetHeightPx}px`,
                        filter:
                          colorProfile === 'bw'
                            ? 'grayscale(100%)'
                            : colorProfile === 'cmyk'
                            ? 'saturate(0.85) contrast(1.05)'
                            : 'none',
                      }}
                    >
                      {isPassportSheetDragOver &&
                        (dragOverPassportPageIdx === pageIdx ||
                          (dragOverPassportPageIdx === null && isActivePage)) && (
                          <div className="absolute inset-2 z-50 rounded-xl border-2 border-dashed border-[#E58D00] bg-amber-500/10 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2 pointer-events-none select-none">
                            <div className="w-12 h-12 rounded-2xl bg-[#E58D00] text-white flex items-center justify-center shadow-lg">
                              <Upload className="w-6 h-6" />
                            </div>
                            <span className="px-3.5 py-1.5 rounded-xl bg-white/95 text-[#D97706] font-bold text-xs sm:text-sm shadow">
                              {lang === 'bn'
                                ? `পেইজ ${pageIdx + 1}-এ ছবি ছাড়ুন`
                                : `Drop image(s) onto Page ${pageIdx + 1}`}
                            </span>
                          </div>
                        )}

                      {/* Printable Margin Guidelines (subtle dashed boundary) */}
                      <div
                        className="absolute border border-dashed border-blue-400/25 pointer-events-none"
                        style={{
                          top: `${margins.top * mmToPx}px`,
                          left: `${leftMarginHighlightMm * mmToPx}px`,
                          right: `${rightMarginHighlightMm * mmToPx}px`,
                          bottom: `${margins.bottom * mmToPx}px`,
                        }}
                      />

                      {pageItems.length === 0 ? (
                        /* Clean Empty Sheet (ONLY selected photo size cutout frames at top — zero center modal card) */
                        <div className="absolute inset-0">
                          {emptyPreviewSlots.map((slot, idx) => {
                            const slotWpx = slot.width * mmToPx;
                            const slotHpx = slot.height * mmToPx;
                            const isCoupleSlot = slot.preset === 'couple';
                            const showDimsLabel = slotWpx >= 42 && slotHpx >= 50;
                            const showSilhouette = slotWpx >= 42 && slotHpx >= 50;
                            const fmtDim = (v: number) =>
                              Number.isInteger(v) ? String(v) : String(Math.round(v * 10) / 10);

                            return (
                              <button
                                key={`${pageIdx}-${slot.id}`}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSelectPassportPage?.(pageIdx);
                                  onUploadPassportTrigger?.();
                                }}
                                title={
                                  lang === 'bn'
                                    ? 'ক্লিক করে ছবি আপলোড করুন, অথবা পেইজে ছবি পেস্ট/ড্র্যাগ করুন'
                                    : 'Click to upload photo, or paste / drag & drop onto this sheet'
                                }
                                className="absolute border border-dashed border-slate-400/75 hover:border-[#E58D00] bg-slate-50/55 hover:bg-[#FFF4E0]/55 rounded-xs flex flex-col items-center justify-center text-slate-400 overflow-hidden select-none cursor-pointer transition"
                                style={{
                                  left: `${slot.x * mmToPx}px`,
                                  top: `${slot.y * mmToPx}px`,
                                  width: `${slotWpx}px`,
                                  height: `${slotHpx}px`,
                                }}
                              >
                                {showSilhouette && (
                                  <div
                                    className={`flex items-center justify-center opacity-35 ${
                                      isCoupleSlot ? 'rotate-90' : ''
                                    }`}
                                  >
                                    {isCoupleSlot ? (
                                      <svg
                                        viewBox="0 0 64 46"
                                        className="w-8 h-6 text-slate-500"
                                        fill="currentColor"
                                        aria-hidden="true"
                                      >
                                        <circle cx="20" cy="14" r="6.5" />
                                        <path d="M8 38c0-7.2 5.4-12 12-12s12 4.8 12 12H8z" />
                                        <circle cx="44" cy="15.5" r="6" />
                                        <path d="M33 38c0-6.6 4.9-11 11-11s11 4.4 11 11H33z" />
                                      </svg>
                                    ) : (
                                      <svg
                                        viewBox="0 0 40 44"
                                        className="w-6 h-7 text-slate-500"
                                        fill="currentColor"
                                        aria-hidden="true"
                                      >
                                        <circle cx="20" cy="14" r="7" />
                                        <path d="M6 39c0-7.8 6.2-13.5 14-13.5S34 31.2 34 39H6z" />
                                      </svg>
                                    )}
                                  </div>
                                )}
                                <span className="text-[10px] font-mono font-semibold tabular-nums text-slate-500/85 leading-tight mt-0.5">
                                  #{idx + 1}
                                </span>
                                {showDimsLabel && (
                                  <span
                                    className={`${
                                      slotWpx < 64 ? 'text-[8px]' : 'text-[9px]'
                                    } font-mono tabular-nums text-slate-400 leading-tight px-0.5`}
                                  >
                                    {fmtDim(slot.width)}×{fmtDim(slot.height)} mm
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <>
                          {/* Group Boundary Highlight when Move All is active */}
                          {moveMode === 'all' && pageItems.length > 1 && pageBounds && (
                            <div
                              onMouseDown={(e) => {
                                if (pageItems.length > 0) {
                                  handleMouseDownItem(e, pageItems[0]);
                                }
                              }}
                              className={`absolute rounded-xs transition-all duration-75 cursor-grab ${
                                isDraggingAll && isActivePage
                                  ? 'border-2 border-dashed border-[#E58D00] bg-amber-500/10 cursor-grabbing z-30'
                                  : 'border-2 border-dashed border-amber-400/75 hover:border-[#E58D00] hover:bg-amber-400/5 z-20'
                              }`}
                              style={{
                                left: `${Math.max(0, pageBounds.x - 1.5) * mmToPx}px`,
                                top: `${Math.max(0, pageBounds.y - 1.5) * mmToPx}px`,
                                width: `${(pageBounds.width + 3) * mmToPx}px`,
                                height: `${(pageBounds.height + 3) * mmToPx}px`,
                              }}
                              title={
                                lang === 'bn'
                                  ? 'মাউস চেপে ধরে এই পেজের সব ছবি একসাথে সরান'
                                  : 'Drag to move all photos on this page together'
                              }
                            >
                              <div className="absolute -top-6 left-1/2 -translate-x-1/2 bg-[#111827] text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full shadow-md flex items-center gap-1.5 whitespace-nowrap select-none pointer-events-none">
                                <Move className="w-3 h-3 text-[#E58D00]" />
                                <span>
                                  {lang === 'bn'
                                    ? `সব ছবি একসাথে নড়বে (${pageItems.length}টি)`
                                    : `Move All Together (${pageItems.length})`}
                                </span>
                              </div>
                            </div>
                          )}

                          {/* Rendered Draggable & Movable Photos on This Sheet */}
                          {pageItems.map((item, idx) => {
                            const isSelected = selectedItemId === item.id;
                            const isMarked = markedItemIds.includes(item.id);
                            const isDragging =
                              draggingItemId === item.id || (isDraggingAll && isActivePage);
                            const isStamp = item.width <= 25 || item.preset === 'bd-stamp';

                            return (
                              <div
                                key={item.id || `${item.photo.id}-${idx}`}
                                onMouseDown={(e) => handleMouseDownItem(e, item)}
                                onTouchStart={(e) => handleTouchStartItem(e, item)}
                                onContextMenu={(e) =>
                                  handlePassportContextMenu(e, item.id, pageIdx)
                                }
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSelectPassportPage?.(pageIdx);
                                  if (e.shiftKey || e.ctrlKey || e.metaKey || moveMode === 'mark') {
                                    toggleMarkPassportItem(item.id);
                                    return;
                                  }
                                  onSelectItem?.(item.id);
                                  onSelectPhoto(item.index % Math.max(1, passportItems.length));
                                }}
                                onDoubleClick={(e) => {
                                  e.stopPropagation();
                                  onEditPhoto(item.index % Math.max(1, passportItems.length));
                                }}
                                className={`absolute group select-none transition-shadow ${
                                  isDraggingAll && isActivePage
                                    ? 'cursor-grabbing shadow-xl ring-2 ring-[#E58D00] opacity-95 z-30'
                                    : isDragging
                                    ? 'cursor-grabbing shadow-2xl z-40 ring-2 ring-[#E58D00] opacity-95'
                                    : isMarked
                                    ? 'cursor-grab ring-2 ring-emerald-500 shadow-md z-30'
                                    : moveMode === 'all'
                                    ? 'cursor-grab hover:ring-2 hover:ring-[#E58D00] hover:shadow-md z-20'
                                    : isSelected
                                    ? 'cursor-grab ring-2 ring-[#E58D00] shadow-lg z-30'
                                    : 'cursor-grab hover:ring-1 hover:ring-[#E58D00]/80 hover:shadow-xs z-10'
                                }`}
                                style={{
                                  left: `${item.x * mmToPx}px`,
                                  top: `${item.y * mmToPx}px`,
                                  width: `${item.width * mmToPx}px`,
                                  height: `${item.height * mmToPx}px`,
                                }}
                                title={
                                  moveMode === 'all'
                                    ? lang === 'bn'
                                      ? 'মাউস দিয়ে টানুন, সব ছবি একসাথে পেপারের যেকোনো জায়গায় সরবে'
                                      : 'Drag with mouse to move all photos together'
                                    : lang === 'bn'
                                    ? 'মাউস দিয়ে টেনে এই ছবিটি সরান'
                                    : 'Drag to move this photo'
                                }
                              >
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleMarkPassportItem(item.id);
                                  }}
                                  className={`absolute top-0.5 right-0.5 w-4 h-4 rounded flex items-center justify-center transition z-30 cursor-pointer ${
                                    isMarked
                                      ? 'bg-emerald-600 text-white shadow-xs opacity-100'
                                      : 'bg-black/60 text-white/90 opacity-0 group-hover:opacity-100 hover:bg-emerald-600'
                                  }`}
                                  title={lang === 'bn' ? 'মার্ক করুন (একসাথে মুভ)' : 'Mark to move together'}
                                >
                                  <Check className="w-2.5 h-2.5" />
                                </button>
                                <img
                                  src={item.photo.processedSrc || item.photo.originalSrc}
                                  alt="Photo"
                                  className={`w-full h-full pointer-events-none select-none block ${(() => {
                                    if (!item.photo.preserveFullCrop || !item.photo.dimensionsLabel) return 'object-cover';
                                    const parts = item.photo.dimensionsLabel.split('×').map(Number);
                                    if (parts.length !== 2 || !parts[0] || !parts[1] || !item.width || !item.height) return 'object-cover';
                                    const imgRatio = parts[0] / parts[1];
                                    const slotRatio = item.width / item.height;
                                    return Math.abs(imgRatio - slotRatio) / slotRatio <= 0.25 ? 'object-fill' : 'object-cover';
                                  })()}`}
                                />

                                {bleedArea > 0 && (
                                  <div
                                    className="absolute border border-red-400/60 pointer-events-none"
                                    style={{
                                      inset: `-${bleedArea * mmToPx}px`,
                                    }}
                                  />
                                )}

                                {cuttingGuide === 'scissors' && (
                                  <>
                                    <div className="absolute inset-0 border border-dotted border-slate-400/80 pointer-events-none" />
                                    <span className="absolute -top-2.5 -left-2 text-[8px] text-slate-500 font-sans pointer-events-none select-none">
                                      ✂
                                    </span>
                                  </>
                                )}
                                {cuttingGuide === 'dashed' && (
                                  <div className="absolute inset-0 border border-dashed border-slate-400/80 pointer-events-none" />
                                )}
                                {cuttingGuide === 'solid' && (
                                  <div className="absolute inset-0 border border-solid border-slate-300 pointer-events-none" />
                                )}

                                <span className="absolute top-0.5 left-0.5 bg-black/70 text-white text-[8px] font-mono px-1 rounded pointer-events-none opacity-80 group-hover:opacity-100">
                                  {isStamp
                                    ? lang === 'en'
                                      ? 'Stamp'
                                      : 'স্ট্যাম্প'
                                    : lang === 'en'
                                    ? 'Passport'
                                    : 'পাসপোর্ট'}
                                </span>

                                {isSelected && (
                                  <div
                                    onClick={(e) => e.stopPropagation()}
                                    className="absolute -top-9 left-1/2 -translate-x-1/2 glass-hud text-white rounded-xl px-1.5 py-1 flex items-center gap-1 z-50 text-[10px] whitespace-nowrap animate-in fade-in zoom-in-95 duration-100"
                                  >
                                    {onToggleItemSize && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onToggleItemSize(
                                            item.id,
                                            isStamp ? 'bd-passport' : 'bd-stamp'
                                          )
                                        }
                                        className="px-1.5 py-0.5 rounded bg-[#E58D00] hover:bg-[#C97A00] text-white font-medium transition cursor-pointer"
                                        title={
                                          isStamp
                                            ? lang === 'en'
                                              ? 'Change to Passport size (35 × 45 mm)'
                                              : 'পাসপোর্ট সাইজে পরিবর্তন (৩৫ × ৪৫ মিমি)'
                                            : lang === 'en'
                                            ? 'Change to Stamp size (20 × 25 mm)'
                                            : 'স্ট্যাম্প সাইজে পরিবর্তন (২০ × ২৫ মিমি)'
                                        }
                                      >
                                        {isStamp
                                          ? lang === 'en'
                                            ? '➡️ Passport'
                                            : '➡️ পাসপোর্ট'
                                          : lang === 'en'
                                          ? '➡️ Stamp'
                                          : '➡️ স্ট্যাম্প'}
                                      </button>
                                    )}

                                    {onNudgeItem && (
                                      <div className="flex items-center gap-0.5 border-l border-slate-700 pl-1">
                                        <button
                                          type="button"
                                          onClick={() => onNudgeItem(item.id, -1, 0)}
                                          className="p-0.5 hover:bg-slate-800 rounded text-slate-300 hover:text-white"
                                          title={lang === 'en' ? 'Nudge Left (←)' : 'বামে সরান (←)'}
                                        >
                                          ◀
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => onNudgeItem(item.id, 1, 0)}
                                          className="p-0.5 hover:bg-slate-800 rounded text-slate-300 hover:text-white"
                                          title={lang === 'en' ? 'Nudge Right (→)' : 'ডানে সরান (→)'}
                                        >
                                          ▶
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => onNudgeItem(item.id, 0, -1)}
                                          className="p-0.5 hover:bg-slate-800 rounded text-slate-300 hover:text-white"
                                          title={lang === 'en' ? 'Nudge Up (↑)' : 'উপরে সরান (↑)'}
                                        >
                                          ▲
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => onNudgeItem(item.id, 0, 1)}
                                          className="p-0.5 hover:bg-slate-800 rounded text-slate-300 hover:text-white"
                                          title={lang === 'en' ? 'Nudge Down (↓)' : 'নিচে সরান (↓)'}
                                        >
                                          ▼
                                        </button>
                                      </div>
                                    )}

                                    {onCycleItemPhoto && (
                                      <button
                                        type="button"
                                        onClick={() => onCycleItemPhoto(item.id)}
                                        className="p-1 hover:bg-slate-800 rounded text-slate-300 hover:text-white"
                                        title={
                                          lang === 'en'
                                            ? 'Switch photo (next person)'
                                            : 'ছবি পরিবর্তন করুন (পরবর্তী ব্যক্তি)'
                                        }
                                      >
                                        <RefreshCw className="w-3 h-3" />
                                      </button>
                                    )}

                                    {onDuplicateItem && (
                                      <button
                                        type="button"
                                        onClick={() => onDuplicateItem(item.id)}
                                        className="p-1 hover:bg-slate-800 rounded text-slate-300 hover:text-white"
                                        title={lang === 'en' ? 'Duplicate (Ctrl+D)' : 'কপি করুন (Ctrl+D)'}
                                      >
                                        <Copy className="w-3 h-3" />
                                      </button>
                                    )}

                                    {onDeleteItem && (
                                      <button
                                        type="button"
                                        onClick={() => onDeleteItem(item.id)}
                                        className="p-1 hover:bg-red-600 rounded text-red-400 hover:text-white"
                                        title={lang === 'en' ? 'Delete (Delete)' : 'মুছুন (Delete)'}
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    )}
                                  </div>
                                )}

                                {isDragging && (
                                  <div className="absolute -bottom-6 left-1/2 -translate-x-1/2 bg-[#111827] text-white text-[9px] font-mono px-1.5 py-0.5 rounded shadow pointer-events-none whitespace-nowrap z-50">
                                    {item.x} × {item.y} {lang === 'en' ? 'mm' : 'মিমি'}
                                  </div>
                                )}

                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onEditPhoto(item.index % Math.max(1, passportItems.length));
                                  }}
                                  className="absolute bottom-1 right-1 p-1 bg-black/75 hover:bg-[#E58D00] text-white rounded opacity-0 group-hover:opacity-100 transition cursor-pointer"
                                  title={lang === 'en' ? 'Edit Adjustments / Crop' : 'ছবি এডিট করুন'}
                                >
                                  <Edit3 className="w-3 h-3" />
                                </button>
                              </div>
                            );
                          })}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Canva-Style "+ Add page" Button Below Last Passport Sheet */}
            {onAddPassportPage && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onAddPassportPage();
                }}
                style={{ width: `${sheetWidthPx}px`, maxWidth: '92vw' }}
                className="py-2.5 px-4 rounded-xl bg-white/90 dark:bg-slate-900/90 hover:bg-white dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-[#E58D00] text-xs font-bold text-slate-700 dark:text-slate-200 hover:text-[#D97706] dark:hover:text-amber-300 shadow-xs flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{lang === 'bn' ? 'নতুন পেইজ যোগ করুন' : 'Add page'}</span>
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-1.5">
            {/* Single-Sheet Header Strip (NID / Lamination / Single Doc / Photo Print) */}
            <div
              className="w-full flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-200 px-0.5"
              style={{ width: `${sheetWidthPx}px`, maxWidth: '92vw' }}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-bold text-[#D97706] dark:text-amber-300 shrink-0">
                  {lang === 'bn' ? 'পেজ ১' : 'Page 1'}
                </span>
                <span className="text-slate-400">-</span>
                <span className="truncate text-slate-600 dark:text-slate-300 font-medium tabular-nums">
                  {paper.name} ({paperWidthMm}×{paperHeightMm}mm) ·{' '}
                  {mode === 'nid'
                    ? lang === 'bn'
                      ? 'এনআইডি কার্ড'
                      : 'NID Card'
                    : mode === 'lamination'
                    ? lang === 'bn'
                      ? 'লেমিনেটিং আইডি'
                      : 'Laminate ID'
                    : mode === 'photoprint'
                    ? lang === 'bn'
                      ? 'ছবি প্রিন্ট'
                      : 'Photo Print'
                    : lang === 'bn'
                    ? 'পেপার প্রিন্ট'
                    : 'Paper Print'}
                </span>
              </div>
            </div>

            <div className="glass-stage transition ring-2 ring-[#E58D00]">
              <div
                className="relative bg-white transition-all duration-150 overflow-hidden"
                style={{
                  width: `${sheetWidthPx}px`,
                  height: `${sheetHeightPx}px`,
                  minWidth: `${sheetWidthPx}px`,
                  minHeight: `${sheetHeightPx}px`,
                  filter:
                    colorProfile === 'bw'
                      ? 'grayscale(100%)'
                      : colorProfile === 'cmyk'
                      ? 'saturate(0.85) contrast(1.05)'
                      : 'none',
                }}
              >
                {/* Printable Margin Guidelines (subtle dashed boundary) */}
                <div
                  className="absolute border border-dashed border-blue-400/25 pointer-events-none"
                  style={{
                    top: `${margins.top * mmToPx}px`,
                    left: `${margins.left * mmToPx}px`,
                    right: `${margins.right * mmToPx}px`,
                    bottom: `${margins.bottom * mmToPx}px`,
                  }}
                />

                {/* ======================================================== */}
                {/* 2. NID MODE CONTENT                                      */}
                {/* ======================================================== */}
                {mode === 'nid' && (
            (() => {
              const cardWpx = (nid.cardWidth || 85.6) * mmToPx;
              const cardHpx = (nid.cardHeight || 53.98) * mmToPx;
              const gapPx = (nid.verticalSpacing || 15) * mmToPx;
              const totalBlockHeight = cardHpx * 2 + gapPx;

              let frontXpx = margins.left * mmToPx;
              let frontYpx = margins.top * mmToPx;

              if (nid.centerOnPage) {
                frontXpx = (sheetWidthPx - cardWpx) / 2;
                frontYpx = (sheetHeightPx - totalBlockHeight) / 2;
              }

              const backYpx = frontYpx + cardHpx + gapPx;

              return (
                <>
                  {/* Front Card Slot */}
                  <div
                    onClick={() => {
                      if (nid.frontImage && onEditNidSide) {
                        onEditNidSide('front');
                      } else if (onUploadNidFrontTrigger) {
                        onUploadNidFrontTrigger();
                      }
                    }}
                    className={`absolute rounded-lg overflow-hidden transition cursor-pointer group ${
                      nid.frontImage
                        ? 'border border-slate-300 bg-slate-50 hover:ring-2 hover:ring-blue-500 shadow-2xs'
                        : 'glass-dropzone'
                    }`}
                    style={{
                      left: `${frontXpx}px`,
                      top: `${frontYpx}px`,
                      width: `${cardWpx}px`,
                      height: `${cardHpx}px`,
                    }}
                  >
                    {nid.frontImage ? (
                      <div className="relative w-full h-full">
                        <img
                          src={nid.processedFrontImage || nid.frontImage}
                          alt="NID Front"
                          className="w-full h-full object-fill pointer-events-none"
                        />
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (onEditNidSide) onEditNidSide('front');
                          }}
                          className="absolute bottom-1 right-1 p-1 bg-black/70 hover:bg-blue-600 text-white rounded opacity-0 group-hover:opacity-100 transition cursor-pointer"
                          title="সামনের অংশ এডিট"
                        >
                          <Edit3 className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center text-slate-400 group-hover:text-blue-600 transition">
                        <CreditCard className="w-6 h-6 mb-1 opacity-70" />
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                          {lang === 'en' ? 'NID Front Side' : 'এনআইডি সামনের অংশ (Front)'}
                        </span>
                        <span className="text-[10px] text-slate-400 mt-0.5">
                          {lang === 'en' ? 'Click to upload image' : 'ক্লিক করে ছবি আপলোড করুন'}
                        </span>
                      </div>
                    )}

                    {/* Cutting guide markings */}
                    {cuttingGuide === 'scissors' && (
                      <>
                        <div className="absolute inset-0 border border-dotted border-slate-400 pointer-events-none" />
                        <span className="absolute -top-3 -left-3 text-[10px] text-slate-500 font-sans pointer-events-none select-none">
                          ✂
                        </span>
                      </>
                    )}
                    {cuttingGuide === 'dashed' && (
                      <div className="absolute inset-0 border border-dashed border-slate-400 pointer-events-none" />
                    )}
                  </div>

                  {/* Back Card Slot */}
                  <div
                    onClick={() => {
                      if (nid.backImage && onEditNidSide) {
                        onEditNidSide('back');
                      } else if (onUploadNidBackTrigger) {
                        onUploadNidBackTrigger();
                      }
                    }}
                    className={`absolute rounded-lg overflow-hidden transition cursor-pointer group ${
                      nid.backImage
                        ? 'border border-slate-300 bg-slate-50 hover:ring-2 hover:ring-blue-500 shadow-2xs'
                        : 'glass-dropzone'
                    }`}
                    style={{
                      left: `${frontXpx}px`,
                      top: `${backYpx}px`,
                      width: `${cardWpx}px`,
                      height: `${cardHpx}px`,
                    }}
                  >
                    {nid.backImage ? (
                      <div className="relative w-full h-full">
                        <img
                          src={nid.processedBackImage || nid.backImage}
                          alt="NID Back"
                          className="w-full h-full object-fill pointer-events-none"
                        />
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (onEditNidSide) onEditNidSide('back');
                          }}
                          className="absolute bottom-1 right-1 p-1 bg-black/70 hover:bg-blue-600 text-white rounded opacity-0 group-hover:opacity-100 transition cursor-pointer"
                          title={lang === 'en' ? 'Edit Back Side' : 'পেছনের অংশ এডিট'}
                        >
                          <Edit3 className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center text-slate-400 group-hover:text-blue-600 transition">
                        <CreditCard className="w-6 h-6 mb-1 opacity-70" />
                        <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                          {lang === 'en' ? 'NID Back Side' : 'এনআইডি পেছনের অংশ (Back)'}
                        </span>
                        <span className="text-[10px] text-slate-400 mt-0.5">
                          {lang === 'en' ? 'Click to upload image' : 'ক্লিক করে ছবি আপলোড করুন'}
                        </span>
                      </div>
                    )}

                    {/* Cutting guide markings */}
                    {cuttingGuide === 'scissors' && (
                      <>
                        <div className="absolute inset-0 border border-dotted border-slate-400 pointer-events-none" />
                        <span className="absolute -top-3 -left-3 text-[10px] text-slate-500 font-sans pointer-events-none select-none">
                          ✂
                        </span>
                      </>
                    )}
                    {cuttingGuide === 'dashed' && (
                      <div className="absolute inset-0 border border-dashed border-slate-400 pointer-events-none" />
                    )}
                  </div>
                </>
              );
            })()
          )}

          {/* ======================================================== */}
          {/* 2B. LAMINATION SIDE-BY-SIDE FOLD ID CARD CONTENT         */}
          {/* ======================================================== */}
          {mode === 'lamination' && lamination && (
            (() => {
              const cardWpx = lamination.cardWidth * mmToPx;
              const cardHpx = lamination.cardHeight * mmToPx;
              const frontXpx = lamination.frontX * mmToPx;
              const frontYpx = lamination.frontY * mmToPx;
              const backXpx = lamination.backX * mmToPx;
              const backYpx = lamination.backY * mmToPx;

              const minX = Math.min(lamination.frontX, lamination.backX);
              const maxR = Math.max(
                lamination.frontX + lamination.cardWidth,
                lamination.backX + lamination.cardWidth
              );
              const minY = Math.min(lamination.frontY, lamination.backY);
              const maxB = Math.max(
                lamination.frontY + lamination.cardHeight,
                lamination.backY + lamination.cardHeight
              );

              const isLevelAligned = Math.abs(lamination.frontY - lamination.backY) <= 1;
              const seamXmm =
                lamination.frontX < lamination.backX
                  ? (lamination.frontX + lamination.cardWidth + lamination.backX) / 2
                  : (lamination.backX + lamination.cardWidth + lamination.frontX) / 2;

              const imgFitClass = lamination.imageFit === 'cover' ? 'object-cover' : 'object-fill';

              const renderCutOverlay = () => {
                if (lamination.outerCutGuide === 'dashed') {
                  return (
                    <div className="absolute inset-0 border border-dashed border-slate-500/80 pointer-events-none" />
                  );
                }
                if (lamination.outerCutGuide === 'solid') {
                  return (
                    <div className="absolute inset-0 border border-solid border-slate-400 pointer-events-none" />
                  );
                }
                if (lamination.outerCutGuide === 'scissors') {
                  return (
                    <>
                      <div className="absolute inset-0 border border-dotted border-slate-500/80 pointer-events-none" />
                      <span className="absolute -top-3 -left-2.5 text-[10px] text-slate-500 pointer-events-none select-none">
                        ✂
                      </span>
                    </>
                  );
                }
                return null;
              };

              return (
                <>
                  {/* Collective Bounding Box when Move Both is active */}
                  {lamMoveMode === 'both' && (
                    <div
                      onMouseDown={(e) => {
                        if ((e.target as HTMLElement).closest('button')) return;
                        e.preventDefault();
                        e.stopPropagation();
                        startLaminationDrag(e.clientX, e.clientY, 'both');
                      }}
                      onTouchStart={(e) => {
                        if ((e.target as HTMLElement).closest('button')) return;
                        if (e.touches.length !== 1) return;
                        startLaminationDrag(e.touches[0].clientX, e.touches[0].clientY, 'both');
                      }}
                      className={`absolute rounded-xs transition-colors cursor-grab ${
                        draggingLamTarget === 'both'
                          ? 'border-2 border-dashed border-blue-600 bg-blue-500/5 cursor-grabbing z-20'
                          : 'border border-dashed border-blue-400/80 hover:border-blue-600 z-10'
                      }`}
                      style={{
                        left: `${Math.max(0, minX - 1.5) * mmToPx}px`,
                        top: `${Math.max(0, minY - 1.5) * mmToPx}px`,
                        width: `${(maxR - minX + 3) * mmToPx}px`,
                        height: `${(maxB - minY + 3) * mmToPx}px`,
                      }}
                    >
                      <div className="absolute -top-6 left-1/2 -translate-x-1/2 bg-blue-600 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full shadow-md flex items-center gap-1.5 whitespace-nowrap select-none pointer-events-none">
                        <Move className="w-3 h-3" />
                        <span>
                          {lang === 'bn'
                            ? `দুইটা একসাথে নড়বে · সমান (${lamination.cardWidth}×${lamination.cardHeight} মিমি)`
                            : `Move Both Together · Equal ${lamination.cardWidth}×${lamination.cardHeight} mm`}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* LEFT CARD: FRONT SIDE */}
                  <div
                    onMouseDown={(e) => {
                      if ((e.target as HTMLElement).closest('button')) return;
                      e.preventDefault();
                      e.stopPropagation();
                      startLaminationDrag(e.clientX, e.clientY, 'front');
                    }}
                    onTouchStart={(e) => {
                      if ((e.target as HTMLElement).closest('button')) return;
                      if (e.touches.length !== 1) return;
                      startLaminationDrag(e.touches[0].clientX, e.touches[0].clientY, 'front');
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedLamSide('front');
                      if (lamJustDraggedRef.current) return;
                      if (!lamination.frontImage && onUploadLaminationFrontTrigger) {
                        onUploadLaminationFrontTrigger();
                      }
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      if (lamination.frontImage && onEditLaminationSide) {
                        onEditLaminationSide('front');
                      }
                    }}
                    className={`absolute group select-none overflow-hidden box-border transition-shadow ${
                      draggingLamTarget === 'front' || draggingLamTarget === 'both'
                        ? 'cursor-grabbing ring-2 ring-blue-600 shadow-xl z-30'
                        : lamMoveMode === 'single' && selectedLamSide === 'front'
                        ? 'cursor-grab ring-2 ring-blue-600 shadow-md z-30'
                        : 'cursor-grab hover:ring-2 hover:ring-blue-500 z-20'
                    } ${
                      lamination.frontImage
                        ? 'bg-white'
                        : 'glass-dropzone rounded-md'
                    }`}
                    style={{
                      left: `${frontXpx}px`,
                      top: `${frontYpx}px`,
                      width: `${cardWpx}px`,
                      height: `${cardHpx}px`,
                    }}
                  >
                    {lamination.frontImage ? (
                      <img
                        src={lamination.processedFrontImage || lamination.frontImage}
                        alt="Front Side"
                        className={`w-full h-full ${imgFitClass} pointer-events-none select-none block`}
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center p-2 text-center text-blue-600/80">
                        <Upload className="w-5 h-5 mb-1" />
                        <span className="text-[11px] font-bold text-slate-800">
                          {t.laminationFrontLeft}
                        </span>
                        <span className="text-[9px] text-slate-500 mt-0.5">
                          {lang === 'en' ? 'Click to upload Front' : 'ফ্রন্ট আপলোড করতে ক্লিক করুন'}
                        </span>
                      </div>
                    )}

                    {renderCutOverlay()}

                    {/* Screen-only corner label */}
                    <span className="absolute top-0.5 left-0.5 bg-blue-600/85 text-white text-[8px] font-bold px-1.5 py-0.2 rounded pointer-events-none select-none">
                      {lang === 'en' ? 'FRONT (LEFT)' : 'ফ্রন্ট (বাম)'}
                    </span>

                    {lamination.frontImage && (onEditLaminationSide || onRotateLaminationSide) && (
                      <div className="absolute bottom-1 right-1 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition">
                        {onRotateLaminationSide && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onRotateLaminationSide('front');
                            }}
                            className="p-1 bg-black/75 hover:bg-blue-600 text-white rounded cursor-pointer"
                            title={lang === 'en' ? 'Rotate Front 90°' : 'ফ্রন্ট ৯০° ঘোরান'}
                          >
                            <RotateCw className="w-3 h-3" />
                          </button>
                        )}
                        {onEditLaminationSide && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onEditLaminationSide('front');
                            }}
                            className="p-1 bg-black/75 hover:bg-blue-600 text-white rounded cursor-pointer"
                            title={lang === 'en' ? 'Edit & Crop Front' : 'ফ্রন্ট এডিট ও ক্রপ'}
                          >
                            <Edit3 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    )}

                    {(draggingLamTarget === 'front' || draggingLamTarget === 'both') && (
                      <div className="absolute -bottom-5 left-1/2 -translate-x-1/2 bg-blue-600 text-white text-[9px] font-mono px-1.5 py-0.2 rounded shadow pointer-events-none whitespace-nowrap z-50">
                        {lamination.frontX} × {lamination.frontY} mm
                      </div>
                    )}
                  </div>

                  {/* RIGHT CARD: BACK SIDE (Strictly equal width & height) */}
                  <div
                    onMouseDown={(e) => {
                      if ((e.target as HTMLElement).closest('button')) return;
                      e.preventDefault();
                      e.stopPropagation();
                      startLaminationDrag(e.clientX, e.clientY, 'back');
                    }}
                    onTouchStart={(e) => {
                      if ((e.target as HTMLElement).closest('button')) return;
                      if (e.touches.length !== 1) return;
                      startLaminationDrag(e.touches[0].clientX, e.touches[0].clientY, 'back');
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedLamSide('back');
                      if (lamJustDraggedRef.current) return;
                      if (!lamination.backImage && onUploadLaminationBackTrigger) {
                        onUploadLaminationBackTrigger();
                      }
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      if (lamination.backImage && onEditLaminationSide) {
                        onEditLaminationSide('back');
                      }
                    }}
                    className={`absolute group select-none overflow-hidden box-border transition-shadow ${
                      draggingLamTarget === 'back' || draggingLamTarget === 'both'
                        ? 'cursor-grabbing ring-2 ring-indigo-600 shadow-xl z-30'
                        : lamMoveMode === 'single' && selectedLamSide === 'back'
                        ? 'cursor-grab ring-2 ring-indigo-600 shadow-md z-30'
                        : 'cursor-grab hover:ring-2 hover:ring-indigo-500 z-20'
                    } ${
                      lamination.backImage
                        ? 'bg-white'
                        : 'glass-dropzone rounded-md'
                    }`}
                    style={{
                      left: `${backXpx}px`,
                      top: `${backYpx}px`,
                      width: `${cardWpx}px`,
                      height: `${cardHpx}px`,
                    }}
                  >
                    {lamination.backImage ? (
                      <img
                        src={lamination.processedBackImage || lamination.backImage}
                        alt="Back Side"
                        className={`w-full h-full ${imgFitClass} pointer-events-none select-none block`}
                        style={{
                          transform: lamination.backRotate180 ? 'rotate(180deg)' : 'none',
                        }}
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center p-2 text-center text-indigo-600/80">
                        <Upload className="w-5 h-5 mb-1" />
                        <span className="text-[11px] font-bold text-slate-800">
                          {t.laminationBackRight}
                        </span>
                        <span className="text-[9px] text-slate-500 mt-0.5">
                          {lang === 'en' ? 'Click to upload Back' : 'ব্যাক আপলোড করতে ক্লিক করুন'}
                        </span>
                      </div>
                    )}

                    {renderCutOverlay()}

                    {/* Screen-only corner label */}
                    <span className="absolute top-0.5 left-0.5 bg-indigo-600/85 text-white text-[8px] font-bold px-1.5 py-0.2 rounded pointer-events-none select-none">
                      {lang === 'en' ? 'BACK (RIGHT)' : 'ব্যাক (ডান)'}
                    </span>

                    {lamination.backImage && (onEditLaminationSide || onRotateLaminationSide) && (
                      <div className="absolute bottom-1 right-1 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition">
                        {onRotateLaminationSide && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onRotateLaminationSide('back');
                            }}
                            className="p-1 bg-black/75 hover:bg-indigo-600 text-white rounded cursor-pointer"
                            title={lang === 'en' ? 'Rotate Back 90°' : 'ব্যাক ৯০° ঘোরান'}
                          >
                            <RotateCw className="w-3 h-3" />
                          </button>
                        )}
                        {onEditLaminationSide && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onEditLaminationSide('back');
                            }}
                            className="p-1 bg-black/75 hover:bg-indigo-600 text-white rounded cursor-pointer"
                            title={lang === 'en' ? 'Edit & Crop Back' : 'ব্যাক এডিট ও ক্রপ'}
                          >
                            <Edit3 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    )}

                    {(draggingLamTarget === 'back' || draggingLamTarget === 'both') && (
                      <div className="absolute -bottom-5 left-1/2 -translate-x-1/2 bg-indigo-600 text-white text-[9px] font-mono px-1.5 py-0.2 rounded shadow pointer-events-none whitespace-nowrap z-50">
                        {lamination.backX} × {lamination.backY} mm
                      </div>
                    )}
                  </div>

                  {/* CENTER FOLD CREASE LINE (between Front Left & Back Right) */}
                  {lamination.showFoldLine && isLevelAligned && (
                    <div
                      className="absolute pointer-events-none z-30 flex flex-col items-center"
                      style={{
                        left: `${seamXmm * mmToPx}px`,
                        top: `${Math.max(0, minY - 4) * mmToPx}px`,
                        height: `${(lamination.cardHeight + 8) * mmToPx}px`,
                        transform: 'translateX(-50%)',
                      }}
                    >
                      <div className="w-0 h-full border-l-2 border-dashed border-rose-500/80" />
                      <span className="absolute -bottom-5 bg-rose-600 text-white text-[8px] font-bold px-1.5 py-0.2 rounded-full whitespace-nowrap shadow-xs">
                        {lang === 'bn' ? 'মাঝখান ভাঁজ (Fold)' : 'Center Fold'}
                      </span>
                    </div>
                  )}
                </>
              );
            })()
          )}

          {/* ======================================================== */}
          {/* 3. DOCUMENT / FIT-TO-PAPER MODE CONTENT                  */}
          {/* ======================================================== */}
          {mode === 'document' && (
            (() => {
              const pages = documentSettings?.pages || [];
              const activeDoc =
                pages[documentSettings?.activePageIndex ?? 0] || pages[0] || null;

              if (!activeDoc || !documentSettings) {
                return (
                  <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
                    <div className="relative z-10 max-w-sm p-6 rounded-2xl glass-card text-center space-y-3">
                      <div className="w-12 h-12 rounded-2xl bg-blue-500/15 border border-blue-400/30 text-blue-600 flex items-center justify-center mx-auto">
                        <FileText className="w-6 h-6" />
                      </div>
                      <div>
                        <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-snug">
                          {lang === 'en'
                            ? 'Upload Single or Multiple Papers'
                            : 'এক বা একাধিক পেপার একসাথে আপলোড করুন'}
                        </h3>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                          {lang === 'en'
                            ? 'Select 1 or many pages — every page auto-fits cleanly for instant Print All or combined PDF download.'
                            : 'একটি বা অনেকগুলো পেপার একসাথে আপলোড করুন—সব পেজ অটো-ফিট হয়ে এক ক্লিকে প্রিন্ট বা PDF সেভ হবে।'}
                        </p>
                      </div>
                      {onUploadDocumentTrigger && (
                        <button
                          type="button"
                          onClick={onUploadDocumentTrigger}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl glass-btn-primary text-white font-semibold text-xs transition cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>{t.uploadDocument}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              }

              const placement = calculateDocumentPlacement({
                imgWidth: activeDoc.naturalWidth || 1000,
                imgHeight: activeDoc.naturalHeight || 1414,
                paperWidthMm,
                paperHeightMm,
                marginMm: documentSettings.marginMm,
                fitMode: documentSettings.fitMode,
                autoRotateToFit: documentSettings.autoRotateToFit,
              });

              return (
                <div
                  className="absolute overflow-hidden pointer-events-none"
                  style={{
                    left: `${placement.availXmm * mmToPx}px`,
                    top: `${placement.availYmm * mmToPx}px`,
                    width: `${placement.availWmm * mmToPx}px`,
                    height: `${placement.availHmm * mmToPx}px`,
                  }}
                >
                  <div
                    onClick={(e) => {
                      e.stopPropagation();
                      onEditDocumentPage?.(documentSettings.activePageIndex);
                    }}
                    className="absolute group pointer-events-auto cursor-pointer"
                    style={{
                      left: `${(placement.xMm - placement.availXmm) * mmToPx}px`,
                      top: `${(placement.yMm - placement.availYmm) * mmToPx}px`,
                      width: `${placement.widthMm * mmToPx}px`,
                      height: `${placement.heightMm * mmToPx}px`,
                    }}
                  >
                    {placement.shouldRotate90 ? (
                      <div
                        style={{
                          position: 'absolute',
                          left: '50%',
                          top: '50%',
                          width: `${placement.heightMm * mmToPx}px`,
                          height: `${placement.widthMm * mmToPx}px`,
                          transform: 'translate(-50%, -50%) rotate(90deg)',
                        }}
                      >
                        <img
                          src={activeDoc.processedSrc || activeDoc.originalSrc}
                          alt={activeDoc.name}
                          className="w-full h-full object-fill block select-none"
                        />
                      </div>
                    ) : (
                      <img
                        src={activeDoc.processedSrc || activeDoc.originalSrc}
                        alt={activeDoc.name}
                        className="w-full h-full object-fill block select-none"
                      />
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onEditDocumentPage?.(documentSettings.activePageIndex);
                      }}
                      className="absolute bottom-2 right-2 px-2.5 py-1 glass-hud text-white text-[11px] font-semibold rounded-lg opacity-0 group-hover:opacity-100 transition flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>{t.editDocument}</span>
                    </button>
                  </div>
                </div>
              );
            })()
          )}

          {/* ======================================================== */}
          {/* 4. PHOTO PRINT MODE CONTENT (Draggable, Markable, Fit)   */}
          {/* ======================================================== */}
          {mode === 'photoprint' && photoPrintSettings && photoPrintGrid && (
            <>
              {photoPrintGrid.slots.map((rect) => {
                const slot = photoPrintSettings.slots[rect.index];
                const leftPx = rect.x * mmToPx;
                const topPx = rect.y * mmToPx;
                const widthPx = rect.width * mmToPx;
                const heightPx = rect.height * mmToPx;
                const isMarked = markedPpIndices.includes(rect.index);
                const isSelected = selectedPpIndex === rect.index;
                const isDragging = draggingPpIndices.includes(rect.index);

                if (!slot) {
                  return (
                    <div
                      key={`pp-empty-${rect.index}`}
                      onMouseDown={(e) => {
                        if ((e.target as HTMLElement).closest('button')) return;
                        e.preventDefault();
                        e.stopPropagation();
                        startPhotoPrintDrag(e.clientX, e.clientY, rect.index);
                      }}
                      onTouchStart={(e) => {
                        if ((e.target as HTMLElement).closest('button')) return;
                        if (e.touches.length !== 1) return;
                        startPhotoPrintDrag(e.touches[0].clientX, e.touches[0].clientY, rect.index);
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (ppJustDraggedRef.current) return;
                        if (e.shiftKey || e.ctrlKey || e.metaKey || ppMoveMode === 'mark') {
                          toggleMarkPpSlot(rect.index);
                          return;
                        }
                        setSelectedPpIndex(rect.index);
                        onUploadPhotoPrintSlot?.(rect.index);
                      }}
                      className={`absolute rounded-xs flex flex-col items-center justify-center gap-1 text-slate-500 transition group overflow-hidden p-2 select-none ${
                        isDragging
                          ? 'cursor-grabbing border-2 border-solid border-blue-600 bg-blue-50/75 shadow-xl z-40'
                          : isMarked
                          ? 'cursor-grab border-2 border-dashed border-emerald-600 bg-emerald-50/60 ring-2 ring-emerald-500/35 z-30'
                          : isSelected
                          ? 'cursor-grab border-2 border-dashed border-blue-500 bg-blue-50/55 z-20'
                          : 'cursor-grab border-2 border-dashed border-slate-300 hover:border-blue-500 bg-slate-50/75 hover:bg-blue-50/60 hover:text-blue-600 z-10'
                      }`}
                      style={{
                        left: `${leftPx}px`,
                        top: `${topPx}px`,
                        width: `${widthPx}px`,
                        height: `${heightPx}px`,
                      }}
                      title={
                        lang === 'bn'
                          ? 'মাউস দিয়ে ড্র্যাগ করে সরান, বা ক্লিক করে ছবি দিন'
                          : 'Drag to move slot, or click to upload photo'
                      }
                    >
                      {/* Corner Mark Toggle Badge */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleMarkPpSlot(rect.index);
                        }}
                        className={`absolute top-1.5 right-1.5 w-5 h-5 rounded-md flex items-center justify-center transition cursor-pointer z-20 ${
                          isMarked
                            ? 'bg-emerald-600 text-white shadow-sm opacity-100'
                            : 'bg-slate-900/60 text-white opacity-0 group-hover:opacity-100 hover:bg-emerald-600'
                        }`}
                        title={lang === 'bn' ? 'মার্ক করুন (একসাথে মুভ করতে)' : 'Mark to move together'}
                      >
                        <Check className="w-3 h-3" />
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedPpIndex(rect.index);
                          onUploadPhotoPrintSlot?.(rect.index);
                        }}
                        className="w-8 h-8 rounded-xl bg-white/90 border border-slate-200 group-hover:border-blue-300 shadow-xs flex items-center justify-center text-slate-400 group-hover:text-blue-600 transition cursor-pointer"
                        title={lang === 'bn' ? 'ছবি আপলোড করুন' : 'Upload Photo'}
                      >
                        <ImageIcon className="w-4 h-4" />
                      </button>
                      <span className="text-[11px] font-bold text-slate-700 group-hover:text-blue-700 leading-tight text-center">
                        {lang === 'bn' ? `ছবি #${rect.index + 1} দিন` : `Add Photo #${rect.index + 1}`}
                      </span>
                      <span className="text-[10px] font-mono tabular-nums text-slate-400">
                        {rect.width} × {rect.height} mm
                      </span>

                      {isDragging && (
                        <span className="absolute bottom-1 left-1/2 -translate-x-1/2 bg-blue-600 text-white text-[9px] font-mono tabular-nums px-1.5 py-0.5 rounded shadow whitespace-nowrap pointer-events-none">
                          {rect.x} × {rect.y} mm
                        </span>
                      )}
                    </div>
                  );
                }

                const rotDeg = ((slot.rotation % 360) + 360) % 360;
                const isOdd90 = rotDeg === 90 || rotDeg === 270;
                const fit = slot.fitMode || photoPrintSettings.fitMode || 'cover';

                return (
                  <div
                    key={`pp-filled-${rect.index}`}
                    onMouseDown={(e) => {
                      if ((e.target as HTMLElement).closest('button')) return;
                      e.preventDefault();
                      e.stopPropagation();
                      startPhotoPrintDrag(e.clientX, e.clientY, rect.index);
                    }}
                    onTouchStart={(e) => {
                      if ((e.target as HTMLElement).closest('button')) return;
                      if (e.touches.length !== 1) return;
                      startPhotoPrintDrag(e.touches[0].clientX, e.touches[0].clientY, rect.index);
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (ppJustDraggedRef.current) return;
                      if (e.shiftKey || e.ctrlKey || e.metaKey || ppMoveMode === 'mark') {
                        toggleMarkPpSlot(rect.index);
                        return;
                      }
                      setSelectedPpIndex(rect.index);
                    }}
                    className={`absolute overflow-hidden group bg-white select-none transition-shadow ${
                      isDragging
                        ? 'cursor-grabbing ring-2 ring-blue-600 shadow-2xl z-40 opacity-95'
                        : isMarked
                        ? 'cursor-grab ring-2 ring-emerald-500 shadow-lg z-30'
                        : isSelected
                        ? 'cursor-grab ring-2 ring-blue-500 shadow-md z-20'
                        : 'cursor-grab hover:ring-2 hover:ring-blue-400 z-10'
                    }`}
                    style={{
                      left: `${leftPx}px`,
                      top: `${topPx}px`,
                      width: `${widthPx}px`,
                      height: `${heightPx}px`,
                    }}
                    title={
                      lang === 'bn'
                        ? 'মাউস দিয়ে ড্র্যাগ করে পেপারের যেকোনো জায়গায় সরান'
                        : 'Drag with mouse to reposition anywhere on paper'
                    }
                  >
                    <div
                      style={{
                        position: 'absolute',
                        left: '50%',
                        top: '50%',
                        width: `${isOdd90 ? heightPx : widthPx}px`,
                        height: `${isOdd90 ? widthPx : heightPx}px`,
                        transform: `translate(-50%, -50%) rotate(${rotDeg}deg)`,
                      }}
                    >
                      <img
                        src={slot.imageSrc}
                        alt={slot.name}
                        draggable={false}
                        className="w-full h-full block select-none pointer-events-none"
                        style={{ objectFit: fit }}
                      />
                    </div>

                    {/* Cutting guides overlay */}
                    {cuttingGuide === 'dashed' && (
                      <div className="absolute inset-0 border border-dashed border-slate-400/90 pointer-events-none" />
                    )}
                    {cuttingGuide === 'solid' && (
                      <div className="absolute inset-0 border border-slate-300 pointer-events-none" />
                    )}
                    {cuttingGuide === 'scissors' && (
                      <>
                        <div className="absolute inset-0 border border-dotted border-slate-400/90 pointer-events-none" />
                        <span className="absolute -top-2.5 -left-2 text-[10px] text-slate-500 pointer-events-none">
                          ✂
                        </span>
                      </>
                    )}

                    {/* Slot number pill */}
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-slate-900/75 text-white text-[10px] font-mono font-bold tabular-nums opacity-0 group-hover:opacity-100 transition pointer-events-none">
                      #{rect.index + 1} · {fit === 'cover' ? (lang === 'bn' ? 'ফিট' : 'Cover') : (lang === 'bn' ? 'পুরো' : 'Full')}
                    </span>

                    {/* Corner Mark Toggle Badge */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleMarkPpSlot(rect.index);
                      }}
                      className={`absolute top-1.5 right-1.5 w-5 h-5 rounded-md flex items-center justify-center transition cursor-pointer z-20 ${
                        isMarked
                          ? 'bg-emerald-600 text-white shadow-sm opacity-100'
                          : 'bg-slate-900/65 text-white opacity-0 group-hover:opacity-100 hover:bg-emerald-600'
                      }`}
                      title={lang === 'bn' ? 'মার্ক করুন (একসাথে মুভ)' : 'Mark to move together'}
                    >
                      <Check className="w-3 h-3" />
                    </button>

                    {/* Live coordinates while dragging */}
                    {isDragging && (
                      <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-blue-600/95 text-white text-[10px] font-mono tabular-nums px-2 py-0.5 rounded-full shadow pointer-events-none whitespace-nowrap z-30">
                        {rect.x} × {rect.y} mm
                      </span>
                    )}

                    <div className="absolute bottom-2 inset-x-2 flex items-center justify-center gap-1 opacity-0 group-hover:opacity-100 transition">
                      <button
                        type="button"
                        onClick={() => onUploadPhotoPrintSlot?.(rect.index)}
                        className="px-2 py-1 rounded-lg glass-hud text-white text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                        title={lang === 'bn' ? 'ছবি পরিবর্তন করুন' : 'Replace Photo'}
                      >
                        <Upload className="w-3 h-3" />
                        <span>{lang === 'bn' ? 'বদলান' : 'Replace'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRotatePhotoPrintSlot?.(rect.index)}
                        className="p-1.5 rounded-lg glass-hud text-white cursor-pointer"
                        title={lang === 'bn' ? '৯০° ঘোরান' : 'Rotate 90°'}
                      >
                        <RotateCw className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onTogglePhotoPrintSlotFit?.(rect.index)}
                        className="p-1.5 rounded-lg glass-hud text-white cursor-pointer"
                        title={lang === 'bn' ? 'ফিট / পুরো ছবি' : 'Toggle Fit'}
                      >
                        <Maximize2 className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onClearPhotoPrintSlot?.(rect.index)}
                        className="p-1.5 rounded-lg bg-rose-600/90 hover:bg-rose-600 text-white cursor-pointer"
                        title={lang === 'bn' ? 'মুছে ফেলুন' : 'Remove'}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </>
          )}
            </div>
          </div>
          </div>
        )}
        </div>
      </div>

      {/* CANVA BOTTOM CANVAS CONTROL BAR (Shortcuts / Quick Export / Zoom Slider / Pages 1/N / Grid Overview) */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="hidden lg:flex items-center justify-between gap-3 h-10 px-4 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 shrink-0 text-xs text-slate-700 dark:text-slate-200"
      >
        {/* Left: Shortcuts, Scroll Zoom, & Quick Sheet Actions */}
        <div className="flex items-center gap-2 shrink-0">
          {onOpenShortcuts && (
            <button
              type="button"
              onClick={onOpenShortcuts}
              className="px-2 py-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5 text-slate-500" />
              <span>{lang === 'bn' ? 'শর্টকাট' : 'Shortcuts'}</span>
            </button>
          )}

          {setZoom && (
            <button
              type="button"
              onClick={() => setWheelZoomEnabled((v) => !v)}
              className={`px-2 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition ${
                wheelZoomEnabled
                  ? 'bg-[#FFF4E0] dark:bg-amber-950/40 text-[#D97706] dark:text-amber-300'
                  : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500'
              }`}
              title={
                lang === 'en'
                  ? 'Mouse wheel over page zooms In/Out'
                  : 'পেজের ওপর মাউস স্ক্রল করলেই জুম ইন/আউট হবে'
              }
            >
              <Mouse className="w-3.5 h-3.5" />
              <span>{wheelZoomEnabled ? (lang === 'bn' ? 'স্ক্রল জুম' : 'Scroll Zoom') : (lang === 'bn' ? 'স্ক্রল বন্ধ' : 'Scroll Off')}</span>
            </button>
          )}

          <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-0.5" />

          {onDownloadImage && (
            <>
              <button
                type="button"
                disabled={isExporting}
                onClick={() => onDownloadImage('jpeg')}
                className="px-2 py-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-bold cursor-pointer disabled:opacity-50"
              >
                JPG
              </button>
              {mode === 'photoprint' && (
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => onDownloadImage('png')}
                  className="px-2 py-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                >
                  PNG
                </button>
              )}
            </>
          )}
          {onDownloadPdf && (
            <button
              type="button"
              disabled={isExporting}
              onClick={onDownloadPdf}
              className="px-2 py-1 rounded-md hover:bg-[#FFF4E0] dark:hover:bg-amber-950/40 text-[#D97706] dark:text-amber-300 text-[11px] font-bold cursor-pointer disabled:opacity-50"
            >
              PDF
            </button>
          )}
          {onExportJson && (
            <button
              type="button"
              onClick={onExportJson}
              className="px-2 py-1 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
              title={lang === 'bn' ? 'ব্যাকআপ সেভ করুন (JSON)' : 'Save Project Backup (JSON)'}
            >
              <Save className="w-3 h-3 text-slate-500" />
              <span>{lang === 'bn' ? 'সেভ' : 'Save'}</span>
            </button>
          )}
          {onPrintAll && (
            <button
              type="button"
              onClick={onPrintAll}
              className="px-2.5 py-1 rounded-md bg-[#E58D00] hover:bg-[#C97A00] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <Printer className="w-3 h-3" />
              <span>{lang === 'bn' ? 'প্রিন্ট' : 'Print'}</span>
            </button>
          )}
        </div>

        {/* Right: Zoom Slider + Numeric % + Fit + Pages 1/N + Grid Overview */}
        <div className="flex items-center gap-3 shrink-0">
          {setZoom && (
            <div className="flex items-center gap-2">
              <input
                type="range"
                min="0.3"
                max="2.2"
                step="0.02"
                value={zoom}
                onChange={(e) => setZoom(() => Number(e.target.value))}
                aria-label={lang === 'bn' ? 'ক্যানভাস জুম' : 'Canvas Zoom'}
                className="w-28 h-1.5 canva-zoom-slider cursor-pointer"
              />
              <button
                type="button"
                onClick={() => setZoom(() => 1)}
                className="text-xs font-semibold font-mono tabular-nums min-w-10 text-right hover:text-[#D97706] cursor-pointer"
                title={lang === 'bn' ? '১০০% জুমে রিসেট করুন' : 'Reset Zoom to 100%'}
              >
                {Math.round(zoom * 100)}%
              </button>
              {onFitZoom && (
                <button
                  type="button"
                  onClick={onFitZoom}
                  className="p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                  title={t.zoomFit}
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          <div className="h-4 w-px bg-slate-200 dark:bg-slate-700" />

          <button
            type="button"
            onClick={() => setIsPageOverviewOpen((v) => !v)}
            className={`px-2 py-1 rounded-md text-xs font-semibold flex items-center gap-2 cursor-pointer transition ${
              isPageOverviewOpen
                ? 'bg-[#FFF4E0] dark:bg-amber-950/50 text-[#D97706] dark:text-amber-300'
                : 'hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            title={lang === 'bn' ? 'পেজ ও শীট ওভারভিউ দেখুন' : 'Open Page & Sheet Overview'}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'পেজ' : 'Pages'}</span>
            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {currentPageIndex} / {totalPagesCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setIsPageOverviewOpen((v) => !v)}
            className={`p-1.5 rounded-md cursor-pointer transition ${
              isPageOverviewOpen
                ? 'bg-[#E58D00] text-white'
                : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
            title={lang === 'bn' ? 'গ্রিড ওভারভিউ (সব পেজ/ছবি)' : 'Grid Page Overview'}
          >
            <LayoutGrid className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* PAGE & SHEET OVERVIEW MODAL OVERLAY */}
      {isPageOverviewOpen && (
        <div
          onClick={() => setIsPageOverviewOpen(false)}
          className="fixed inset-0 z-[140] bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4 studio-modal-backdrop"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="glass-modal studio-modal-enter w-full max-w-4xl max-h-[84vh] rounded-2xl overflow-hidden flex flex-col text-slate-800 dark:text-slate-100"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <LayoutGrid className="w-4 h-4 text-[#D97706]" />
                  <span>{lang === 'bn' ? 'পেজ এবং শীট ওভারভিউ' : 'Page & Sheet Overview'}</span>
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {paper.name} ({paperWidthMm} × {paperHeightMm} mm) ·{' '}
                  {mode === 'passport'
                    ? countSummary()
                    : mode === 'document' && documentSettings
                    ? `${documentSettings.pages.length} ${lang === 'bn' ? 'টি পেজ' : 'pages'}`
                    : mode === 'photoprint' && photoPrintGrid
                    ? `${photoPrintGrid.totalSlots} ${lang === 'bn' ? 'টি স্লট' : 'slots'}`
                    : mode.toUpperCase()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsPageOverviewOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5 bg-[#EBECF0]/60 dark:bg-slate-950/60">
              {mode === 'passport' && (
                <>
                  {/* Sheet Page Cards (1..N) */}
                  {Array.from({ length: totalPassportPages }, (_, pIdx) => {
                    const pItems = passportItems.filter((item) => (item.pageIndex ?? 0) === pIdx);
                    const isCurr = pIdx === activePassportPageIndex;
                    return (
                      <div
                        key={`overview-passport-page-${pIdx}`}
                        onClick={() => {
                          onSelectPassportPage?.(pIdx);
                          setIsPageOverviewOpen(false);
                          window.setTimeout(() => {
                            passportPageRefs.current[pIdx]?.scrollIntoView({
                              behavior: 'smooth',
                              block: 'center',
                            });
                          }, 50);
                        }}
                        className={`rounded-xl border-2 bg-white dark:bg-slate-900 p-3 shadow-sm cursor-pointer flex flex-col justify-between gap-2 ${
                          isCurr
                            ? 'border-[#E58D00]'
                            : 'border-slate-200 dark:border-slate-700 hover:border-[#E58D00]/60'
                        }`}
                      >
                        <div className="aspect-[3/4] rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-2 flex flex-wrap gap-1 content-start overflow-hidden">
                          {pItems.length > 0 ? (
                            pItems.slice(0, 12).map((item, i) => (
                              <img
                                key={item.id || i}
                                src={item.photo.processedSrc || item.photo.originalSrc}
                                alt=""
                                className="w-7 h-9 object-cover rounded-xs border border-slate-200"
                              />
                            ))
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-[11px] text-slate-400 text-center">
                              {lang === 'bn' ? 'খালি পেপার' : 'Blank Sheet'}
                            </div>
                          )}
                        </div>
                        <div>
                          <div className="text-xs font-bold text-slate-900 dark:text-white">
                            {lang === 'bn' ? `প্রিন্ট শীট (পেজ ${pIdx + 1})` : `Print Sheet (Page ${pIdx + 1})`}
                          </div>
                          <div className="text-[11px] text-[#D97706] dark:text-amber-300 font-semibold">
                            {countSummaryFor(pItems)}
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {/* Add New Page Card */}
                  {onAddPassportPage && (
                    <button
                      type="button"
                      onClick={() => {
                        onAddPassportPage();
                        setIsPageOverviewOpen(false);
                      }}
                      className="rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-[#E58D00] bg-white/70 dark:bg-slate-900/70 p-3 cursor-pointer flex flex-col items-center justify-center gap-2 min-h-[160px] text-slate-500 hover:text-[#D97706] transition"
                    >
                      <Plus className="w-6 h-6" />
                      <span className="text-xs font-bold">
                        {lang === 'bn' ? 'নতুন পেইজ যোগ' : 'Add page'}
                      </span>
                    </button>
                  )}

                  {/* Uploaded Photo Cards */}
                  {photos.map((p, idx) => (
                    <div
                      key={p.id}
                      onClick={() => {
                        onSelectPhoto(idx);
                        setIsPageOverviewOpen(false);
                      }}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#E58D00] bg-white dark:bg-slate-900 p-3 shadow-2xs cursor-pointer flex flex-col justify-between gap-2"
                    >
                      <div className="aspect-[3/4] rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800">
                        <img
                          src={p.processedSrc || p.originalSrc}
                          alt={p.fileName || `Photo ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold truncate">
                          {p.fileName || (lang === 'bn' ? `ছবি ${idx + 1}` : `Photo ${idx + 1}`)}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setIsPageOverviewOpen(false);
                            onEditPhoto(idx);
                          }}
                          className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-[#D97706] cursor-pointer"
                          title={lang === 'bn' ? 'এডিট' : 'Edit'}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </>
              )}

              {mode === 'document' && documentSettings?.pages.map((docPage, idx) => (
                <div
                  key={docPage.id}
                  onClick={() => {
                    onSelectDocumentPage?.(idx);
                    setIsPageOverviewOpen(false);
                  }}
                  className={`rounded-xl border-2 bg-white dark:bg-slate-900 p-3 shadow-2xs cursor-pointer flex flex-col justify-between gap-2 ${
                    idx === documentSettings.activePageIndex
                      ? 'border-[#E58D00]'
                      : 'border-slate-200 dark:border-slate-700 hover:border-[#E58D00]/60'
                  }`}
                >
                  <div className="aspect-[3/4] rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800">
                    <img
                      src={docPage.processedSrc || docPage.originalSrc}
                      alt={docPage.name}
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="text-xs font-bold truncate">
                    #{idx + 1} · {docPage.name}
                  </div>
                </div>
              ))}

              {mode === 'photoprint' && photoPrintGrid && photoPrintSettings && photoPrintGrid.slots.map((rect) => {
                const slot = photoPrintSettings.slots[rect.index];
                return (
                  <div
                    key={rect.index}
                    onClick={() => {
                      setIsPageOverviewOpen(false);
                      onUploadPhotoPrintSlot?.(rect.index);
                    }}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#E58D00] bg-white dark:bg-slate-900 p-3 shadow-2xs cursor-pointer flex flex-col justify-between gap-2"
                  >
                    <div className="aspect-[3/4] rounded-lg overflow-hidden bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                      {slot ? (
                        <img src={slot.imageSrc} alt={slot.name} className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-xs text-slate-400">#{rect.index + 1}</span>
                      )}
                    </div>
                    <div className="text-xs font-bold truncate">
                      {lang === 'bn' ? `স্লট #${rect.index + 1}` : `Slot #${rect.index + 1}`} · {rect.width}×{rect.height}mm
                    </div>
                  </div>
                );
              })}

              {(mode === 'nid' || mode === 'lamination') && (
                <>
                  <div
                    onClick={() => setIsPageOverviewOpen(false)}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 shadow-2xs cursor-pointer space-y-2"
                  >
                    <div className="aspect-[16/10] rounded-lg bg-slate-100 dark:bg-slate-800 overflow-hidden flex items-center justify-center">
                      {(mode === 'nid' ? nid.processedFrontImage || nid.frontImage : lamination?.processedFrontImage || lamination?.frontImage) ? (
                        <img
                          src={(mode === 'nid' ? nid.processedFrontImage || nid.frontImage : lamination?.processedFrontImage || lamination?.frontImage) || undefined}
                          alt="Front"
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <span className="text-xs text-slate-400">{lang === 'bn' ? 'ফ্রন্ট খালি' : 'Front Empty'}</span>
                      )}
                    </div>
                    <div className="text-xs font-bold">{lang === 'bn' ? 'সামনের অংশ (Front)' : 'Front Side'}</div>
                  </div>
                  <div
                    onClick={() => setIsPageOverviewOpen(false)}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 shadow-2xs cursor-pointer space-y-2"
                  >
                    <div className="aspect-[16/10] rounded-lg bg-slate-100 dark:bg-slate-800 overflow-hidden flex items-center justify-center">
                      {(mode === 'nid' ? nid.processedBackImage || nid.backImage : lamination?.processedBackImage || lamination?.backImage) ? (
                        <img
                          src={(mode === 'nid' ? nid.processedBackImage || nid.backImage : lamination?.processedBackImage || lamination?.backImage) || undefined}
                          alt="Back"
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <span className="text-xs text-slate-400">{lang === 'bn' ? 'ব্যাক খালি' : 'Back Empty'}</span>
                      )}
                    </div>
                    <div className="text-xs font-bold">{lang === 'bn' ? 'পেছনের অংশ (Back)' : 'Back Side'}</div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Canva-Styled Right-Click Copy/Paste & Sheet Context Menu in Passport Mode */}
      {mode === 'passport' && sheetContextMenu && (() => {
        const targetItem = sheetContextMenu.itemId
          ? passportItems.find((p) => p.id === sheetContextMenu.itemId) || null
          : null;
        const isTargetStamp = targetItem
          ? targetItem.width <= 25 || targetItem.preset === 'bd-stamp'
          : false;

        return (
          <div
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            onContextMenu={(e) => e.preventDefault()}
            className="fixed z-[130] w-[268px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl py-1.5 px-1.5 text-xs text-slate-800 dark:text-slate-100"
            style={{
              left: `${Math.max(8, Math.min(sheetContextMenu.x, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 280))}px`,
              top: `${Math.max(8, Math.min(sheetContextMenu.y, (typeof window !== 'undefined' ? window.innerHeight : 800) - 360))}px`,
            }}
          >
            {targetItem && onCopyPassportPhoto && (
              <button
                type="button"
                onClick={() => {
                  setSheetContextMenu(null);
                  onCopyPassportPhoto(
                    targetItem.photo.processedSrc || targetItem.photo.originalSrc,
                    targetItem.photo.fileName
                  );
                }}
                className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-2 text-left font-medium cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Copy className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                  <span>{lang === 'bn' ? 'কপি করুন' : 'Copy'}</span>
                </span>
                <span className="text-[11px] font-mono text-slate-400">Ctrl+C</span>
              </button>
            )}

            {!targetItem && passportItems.length > 0 && onCopyPassportPhoto && (
              <button
                type="button"
                onClick={() => {
                  setSheetContextMenu(null);
                  onCopyPassportPhoto();
                }}
                className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-2 text-left font-medium cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Copy className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                  <span>{lang === 'bn' ? 'চলমান ছবি কপি করুন' : 'Copy'}</span>
                </span>
                <span className="text-[11px] font-mono text-slate-400">Ctrl+C</span>
              </button>
            )}

            {onPastePassportImage && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const targetP = sheetContextMenu.pageIndex ?? activePassportPageIndex;
                    setSheetContextMenu(null);
                    onPastePassportImage('direct', targetP);
                  }}
                  className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-2 text-left font-medium cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <ClipboardPaste className="w-4 h-4 text-[#D97706] dark:text-amber-400" />
                    <span>{lang === 'bn' ? 'পেস্ট করুন (সরাসরি শীটে)' : 'Paste'}</span>
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">Ctrl+V</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const targetP = sheetContextMenu.pageIndex ?? activePassportPageIndex;
                    setSheetContextMenu(null);
                    onPastePassportImage('auto-studio', targetP);
                  }}
                  className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 text-left font-medium cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-[#D97706] dark:text-amber-400" />
                  <span>{lang === 'bn' ? 'অটো স্টুডিওতে পেস্ট (ক্রপ+BG)' : 'Paste via Auto Studio'}</span>
                </button>
              </>
            )}

            {targetItem && onDuplicateItem && (
              <button
                type="button"
                onClick={() => {
                  setSheetContextMenu(null);
                  onDuplicateItem(targetItem.id);
                }}
                className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-2 text-left font-medium cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <CopyPlus className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                  <span>{lang === 'bn' ? 'ডুপ্লিকেট (+১ কপি)' : 'Duplicate copy'}</span>
                </span>
                <span className="text-[11px] font-mono text-slate-400">Ctrl+D</span>
              </button>
            )}

            {!targetItem && onDuplicatePassportPage && (
              <button
                type="button"
                onClick={() => {
                  const targetP = sheetContextMenu.pageIndex ?? activePassportPageIndex;
                  setSheetContextMenu(null);
                  onDuplicatePassportPage(targetP);
                }}
                className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-2 text-left font-medium cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <CopyPlus className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                  <span>{lang === 'bn' ? 'পেইজ ডুপ্লিকেট করুন' : 'Duplicate page'}</span>
                </span>
                <span className="text-[11px] font-mono text-slate-400">Ctrl+D</span>
              </button>
            )}

            {onAddPassportPage && (
              <button
                type="button"
                onClick={() => {
                  setSheetContextMenu(null);
                  onAddPassportPage();
                }}
                className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-2 text-left font-medium cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <FilePlus2 className="w-4 h-4 text-[#D97706] dark:text-amber-400" />
                  <span>{lang === 'bn' ? 'নতুন পেইজ যোগ করুন' : 'Add page'}</span>
                </span>
              </button>
            )}

            <div className="my-1 border-t border-slate-200 dark:border-slate-700/80" />

            {targetItem ? (
              <>
                {onToggleItemSize && (
                  <button
                    type="button"
                    onClick={() => {
                      setSheetContextMenu(null);
                      onToggleItemSize(targetItem.id, isTargetStamp ? 'bd-passport' : 'bd-stamp');
                    }}
                    className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 text-left font-medium cursor-pointer"
                  >
                    <ArrowLeftRight className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                    <span>
                      {isTargetStamp
                        ? lang === 'bn'
                          ? 'পাসপোর্ট সাইজ করুন'
                          : 'Switch to Passport Size'
                        : lang === 'bn'
                        ? 'স্ট্যাম্প সাইজ করুন'
                        : 'Switch to Stamp Size'}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSheetContextMenu(null);
                    onEditPhoto(targetItem.index % Math.max(1, passportItems.length));
                  }}
                  className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 text-left font-medium cursor-pointer"
                >
                  <Edit3 className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                  <span>{lang === 'bn' ? 'ছবি এডিট করুন' : 'Edit Photo'}</span>
                </button>
                {onCropPhoto && (
                  <button
                    type="button"
                    onClick={() => {
                      setSheetContextMenu(null);
                      onCropPhoto(targetItem.index % Math.max(1, photos.length || passportItems.length));
                    }}
                    className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 text-left font-medium cursor-pointer"
                  >
                    <Scissors className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                    <span>{lang === 'bn' ? 'ক্রপ ও সোজা করুন' : 'Crop & Straighten'}</span>
                  </button>
                )}
              </>
            ) : (
              <>
                {onUploadPassportTrigger && (
                  <button
                    type="button"
                    onClick={() => {
                      const targetP = sheetContextMenu.pageIndex ?? activePassportPageIndex;
                      setSheetContextMenu(null);
                      onSelectPassportPage?.(targetP);
                      onUploadPassportTrigger();
                    }}
                    className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 text-left font-medium cursor-pointer"
                  >
                    <Upload className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                    <span>{lang === 'bn' ? 'ছবি আপলোড করুন...' : 'Upload Photo(s)...'}</span>
                  </button>
                )}
                {passportItems.length > 0 && onAddPassportCopy && (
                  <button
                    type="button"
                    onClick={() => {
                      const targetP = sheetContextMenu.pageIndex ?? activePassportPageIndex;
                      setSheetContextMenu(null);
                      onAddPassportCopy(undefined, targetP);
                    }}
                    className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 text-left font-medium cursor-pointer"
                  >
                    <Plus className="w-4 h-4 text-[#D97706] dark:text-amber-400" />
                    <span>{lang === 'bn' ? '+ ১টি পাসপোর্ট কপি যোগ' : 'Add Passport Copy (+1)'}</span>
                  </button>
                )}
                {passportItems.length > 0 && onAddStampCopy && (
                  <button
                    type="button"
                    onClick={() => {
                      const targetP = sheetContextMenu.pageIndex ?? activePassportPageIndex;
                      setSheetContextMenu(null);
                      onAddStampCopy(undefined, targetP);
                    }}
                    className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 text-left font-medium cursor-pointer"
                  >
                    <Plus className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>{lang === 'bn' ? '+ ১টি স্ট্যাম্প কপি যোগ' : 'Add Stamp Copy (+1)'}</span>
                  </button>
                )}
              </>
            )}

            <div className="my-1 border-t border-slate-200 dark:border-slate-700/80" />

            <button
              type="button"
              onClick={() => {
                setSheetContextMenu(null);
                setIsSheetLocked((v) => !v);
              }}
              className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 text-left font-medium cursor-pointer"
            >
              {isSheetLocked ? (
                <Unlock className="w-4 h-4 text-amber-600" />
              ) : (
                <Lock className="w-4 h-4 text-slate-600 dark:text-slate-300" />
              )}
              <span>
                {isSheetLocked
                  ? lang === 'bn'
                    ? 'শীট আনলক করুন'
                    : 'Unlock sheet'
                  : lang === 'bn'
                  ? 'শীট লক করুন'
                  : 'Lock sheet'}
              </span>
            </button>

            {onCycleCuttingGuide && (
              <button
                type="button"
                onClick={() => {
                  setSheetContextMenu(null);
                  onCycleCuttingGuide();
                }}
                className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-2 text-left font-medium cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Eye className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                  <span>{lang === 'bn' ? 'কাটিং গাইডলাইন' : 'Guides'}</span>
                </span>
                <span className="text-[11px] font-semibold text-[#D97706] dark:text-amber-300">
                  {cuttingGuideLabel}
                </span>
              </button>
            )}

            {passportItems.length > 0 && onAutoAlignGrid && (
              <button
                type="button"
                onClick={() => {
                  setSheetContextMenu(null);
                  onAutoAlignGrid();
                }}
                className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 text-left font-medium cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-[#D97706] dark:text-amber-400" />
                <span>{lang === 'bn' ? 'গ্রিডে সারিবদ্ধ করুন' : 'Align Grid'}</span>
              </button>
            )}

            {targetItem && onDeleteItem && (
              <>
                <div className="my-1 border-t border-slate-200 dark:border-slate-700/80" />
                <button
                  type="button"
                  onClick={() => {
                    setSheetContextMenu(null);
                    onDeleteItem(targetItem.id);
                  }}
                  className="w-full px-2.5 py-2 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-between gap-2 text-left font-medium cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <Trash2 className="w-4 h-4" />
                    <span>{lang === 'bn' ? 'মুছে ফেলুন' : 'Delete'}</span>
                  </span>
                  <span className="text-[11px] font-mono opacity-75">Del</span>
                </button>
              </>
            )}
          </div>
        );
      })()}
    </div>
  );
};
