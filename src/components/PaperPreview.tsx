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
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Columns2,
  Copy,
  CreditCard,
  Edit3,
  FileDown,
  FileText,
  Image as ImageIcon,
  Layers,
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
  Scissors,
  Sparkles,
  Square,
  Target,
  Trash2,
  Upload,
  ZoomIn,
  ZoomOut,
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
  onAddStampCopy?: () => void;
  onAddPassportCopy?: () => void;
  onAutoAlignGrid?: () => void;
  onAutoSpreadWidth?: () => void;
  onCycleItemPhoto?: (id: string) => void;
  defaultPhotoAlloc?: PhotoCopyAllocation;
  onDropPassportFiles?: (files: File[]) => void;
  onPastePassportImage?: (target: 'direct' | 'auto-studio') => void;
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
  const passportDragCounterRef = useRef(0);
  const [sheetContextMenu, setSheetContextMenu] = useState<{
    x: number;
    y: number;
    itemId?: string;
  } | null>(null);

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
      }
    }
  };

  const handlePassportStageDrop = (e: React.DragEvent) => {
    if (mode !== 'passport') return;
    passportDragCounterRef.current = 0;
    setIsPassportSheetDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      e.preventDefault();
      e.stopPropagation();
      const imageFiles = Array.from(e.dataTransfer.files).filter(
        (f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(f.name)
      );
      if (imageFiles.length > 0) {
        onDropPassportFiles?.(imageFiles);
      }
    }
  };

  const handlePassportContextMenu = (e: React.MouseEvent, itemId?: string) => {
    if (mode !== 'passport') return;
    e.preventDefault();
    e.stopPropagation();
    if (itemId) {
      onSelectItem?.(itemId);
    }
    setSheetContextMenu({
      x: e.clientX,
      y: e.clientY,
      itemId,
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
    if (mode !== 'passport' || passportItems.length > 0) return [];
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
    passportItems.length,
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
    if (moveMode === 'all' || passportItems.length === 1) {
      return { isGroup: true, itemsToMove: passportItems };
    }
    if (markedItemIds.length >= 2 && markedItemIds.includes(item.id)) {
      const subset = passportItems.filter((p) => markedItemIds.includes(p.id));
      if (subset.length > 0) return { isGroup: subset.length > 1, itemsToMove: subset };
    }
    if (moveMode === 'mark' && markedItemIds.length > 0 && markedItemIds.includes(item.id)) {
      const subset = passportItems.filter((p) => markedItemIds.includes(p.id));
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

    onSelectItem?.(item.id);
    onSelectPhoto(item.index % Math.max(1, passportItems.length));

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

  // Active target group for Passport quick align (All / 2+ Marked / Single)
  const getPassportAlignTargets = () => {
    if (passportItems.length === 0) return [];
    if (moveMode === 'all') return passportItems;
    if (markedItemIds.length > 0) {
      const subset = passportItems.filter((p) => markedItemIds.includes(p.id));
      if (subset.length > 0) return subset;
    }
    if (selectedItemId) {
      const one = passportItems.find((p) => p.id === selectedItemId);
      if (one) return [one];
    }
    return passportItems;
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
    if (!photoPrintGrid || !onMovePhotoPrintSlots) return;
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

  const countSummary = () => {
    if (passportItems.length === 0) {
      return lang === 'en' ? 'Empty Sheet (No photos)' : 'খালি পেপার (কোনো ছবি নেই)';
    }
    const parts: string[] = [];
    if (lang === 'en') {
      if (passportCount > 0) parts.push(`${passportCount} Passport`);
      if (stampCount > 0) parts.push(`${stampCount} Stamp`);
      if (otherCount > 0) parts.push(`${otherCount} Custom`);
      return parts.join(' + ');
    }
    if (passportCount > 0) parts.push(`${passportCount}টি পাসপোর্ট`);
    if (stampCount > 0) parts.push(`${stampCount}টি স্ট্যাম্প`);
    if (otherCount > 0) parts.push(`${otherCount}টি কাস্টম`);
    return parts.join(' + ') + ' ছবি সাজানো';
  };

  return (
    <div
      onClick={() => onSelectItem?.(null)}
      className="relative flex-1 flex flex-col items-center justify-start p-3 sm:p-5 lg:p-6 overflow-auto select-none min-h-full no-print print:hidden"
    >
      {/* Unified Canvas Top Strip: Paper Metadata + Zoom Controls */}
      <div className="mb-2.5 lg:mb-3 w-full max-w-5xl rounded-2xl glass-strip px-2.5 py-1.5 lg:px-3.5 lg:py-2 flex flex-col sm:flex-row items-center justify-between gap-1.5 lg:gap-2">
        <div className="text-[11px] lg:text-xs font-medium text-slate-600 dark:text-slate-300 flex items-center justify-center sm:justify-start gap-1.5 lg:gap-2 flex-wrap text-center sm:text-left">
          <span className="font-bold text-slate-900 dark:text-slate-100 font-mono tabular-nums">
            {paper.name} · {paperWidthMm} × {paperHeightMm} mm
          </span>
          <span aria-hidden="true" className="opacity-35">/</span>
          <span className="text-blue-600 dark:text-blue-400 font-semibold">
            {mode === 'passport'
              ? countSummary()
              : mode === 'photoprint' && photoPrintGrid && photoPrintSettings
              ? (() => {
                  const filled = photoPrintGrid.slots.filter(
                    (r) => Boolean(photoPrintSettings.slots[r.index])
                  ).length;
                  const presetName =
                    lang === 'bn'
                      ? PHOTO_PRINT_PRESETS[photoPrintSettings.sizeId]?.shortLabelBn
                      : PHOTO_PRINT_PRESETS[photoPrintSettings.sizeId]?.shortLabelEn;
                  return lang === 'bn'
                    ? `${filled}/${photoPrintGrid.totalSlots} টি ছবি · ${presetName} (${photoPrintGrid.slotWidthMm}×${photoPrintGrid.slotHeightMm} মিমি)`
                    : `${filled}/${photoPrintGrid.totalSlots} Photos · ${presetName} (${photoPrintGrid.slotWidthMm}×${photoPrintGrid.slotHeightMm} mm)`;
                })()
              : mode === 'nid'
              ? nid.frontImage || nid.backImage
                ? lang === 'en'
                  ? 'Smart NID Card'
                  : 'স্মার্ট এনআইডি কার্ড'
                : lang === 'en'
                ? 'Empty NID Sheet'
                : 'এনআইডি কার্ড (খালি)'
              : mode === 'lamination' && lamination
              ? lang === 'en'
                ? `Fold Pair · Equal ${lamination.cardWidth}×${lamination.cardHeight} mm`
                : `লেমিনেটিং ভাঁজ · সমান ${lamination.cardWidth}×${lamination.cardHeight} মিমি`
              : documentSettings && documentSettings.pages.length > 0
              ? lang === 'en'
                ? `Page ${Math.min(documentSettings.activePageIndex + 1, documentSettings.pages.length)} of ${documentSettings.pages.length} · Fit to Paper`
                : `পেজ ${Math.min(documentSettings.activePageIndex + 1, documentSettings.pages.length)} / ${documentSettings.pages.length} · ফিট টু পেপার`
              : lang === 'en'
              ? 'Paper Print (Empty)'
              : 'পেপার প্রিন্ট (খালি)'}
          </span>
        </div>

        {/* Integrated Precision Zoom Bar + Hover Wheel Zoom Toggle */}
        {setZoom && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setWheelZoomEnabled((v) => !v);
              }}
              className={`hidden lg:flex px-2 py-1 rounded-xl text-[11px] font-semibold items-center gap-1 transition cursor-pointer ${
                wheelZoomEnabled
                  ? 'glass-tile text-blue-600 dark:text-blue-400 border-blue-400/50'
                  : 'glass-track text-slate-500 dark:text-slate-400'
              }`}
              title={
                lang === 'en'
                  ? 'Mouse wheel over page zooms In/Out (click to toggle)'
                  : 'পেজের ওপর মাউস স্ক্রল করলেই জুম ইন/আউট হবে (চালু/বন্ধ করুন)'
              }
            >
              <Mouse className="w-3.5 h-3.5" />
              <span className="hidden md:inline">
                {lang === 'en'
                  ? wheelZoomEnabled
                    ? 'Scroll Zoom'
                    : 'Scroll Off'
                  : wheelZoomEnabled
                  ? 'স্ক্রল জুম'
                  : 'স্ক্রল বন্ধ'}
              </span>
            </button>

            <div className="flex items-center gap-0.5 glass-track rounded-xl p-0.5 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setZoom((z) => Math.max(0.3, Math.round((z - 0.1) * 100) / 100));
                }}
                className="p-1 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-white/75 dark:hover:bg-white/10 transition-colors cursor-pointer"
                title={t.zoomOut}
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="px-2 text-[11px] font-mono font-semibold text-slate-800 dark:text-slate-100 min-w-11 text-center tabular-nums">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setZoom((z) => Math.min(2.2, Math.round((z + 0.1) * 100) / 100));
                }}
                className="p-1 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-white/75 dark:hover:bg-white/10 transition-colors cursor-pointer"
                title={t.zoomIn}
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              {onFitZoom && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onFitZoom();
                  }}
                  className="px-2 py-1 text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 rounded-lg hover:bg-white/75 dark:hover:bg-white/10 transition-colors border-l border-slate-300/60 dark:border-white/10 cursor-pointer"
                  title={t.zoomFit}
                >
                  {lang === 'en' ? 'Fit' : 'ফিট'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Mode-Specific Interactive Canvas Toolbar */}
      <div className="mb-2.5 w-full max-w-5xl flex items-center justify-center sm:justify-between gap-2 flex-wrap px-0.5">
        {/* Lamination Mode Quick Toolbar */}
        {mode === 'lamination' && lamination && (
          <div className="flex items-center gap-1.5 flex-wrap justify-center sm:justify-end">
            {/* Move Mode Toggle: Move Both Together vs Single */}
            <div className="flex items-center glass-track p-0.5 rounded-xl text-xs">
              <button
                type="button"
                onClick={() => setLamMoveMode('both')}
                className={`py-1 px-2.5 rounded-lg font-bold text-xs flex items-center gap-1 transition cursor-pointer ${
                  lamMoveMode === 'both'
                    ? 'glass-btn-primary text-white'
                    : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
                title={lang === 'bn' ? 'যেকোনো কার্ড টানলে ফ্রন্ট ও ব্যাক একসাথে সরবে' : 'Drag either card to move Front & Back together'}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'দুইটা একসাথে' : 'Move Both'}</span>
              </button>
              <button
                type="button"
                onClick={() => setLamMoveMode('single')}
                className={`py-1 px-2 rounded-lg font-semibold text-xs flex items-center gap-1 transition cursor-pointer ${
                  lamMoveMode === 'single'
                    ? 'glass-btn-primary text-white'
                    : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
                title={lang === 'bn' ? 'ফ্রন্ট অথবা ব্যাক আলাদাভাবে সিঙ্গেল টেনে সরান' : 'Move Front or Back independently'}
              >
                <MousePointer className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'সিঙ্গেল' : 'Single'}</span>
              </button>
            </div>

            {onAlignLaminationTopCenter && (
              <button
                type="button"
                onClick={onAlignLaminationTopCenter}
                className="py-1 px-2.5 rounded-xl glass-tile text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
                title={lang === 'bn' ? 'উপরে মাঝামাঝি বরাবর বসাবে' : 'Snap Front & Back to Top Center'}
              >
                <AlignCenterHorizontal className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>{t.laminationTopCenter}</span>
              </button>
            )}

            {onSnapLaminationLevel && (
              <button
                type="button"
                onClick={onSnapLaminationLevel}
                className="py-1 px-2.5 rounded-xl glass-tile text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
                title={lang === 'bn' ? 'ফ্রন্ট ও ব্যাককে পাশাপাশি একদম সমান লাইনে বসাবে' : 'Align Back level next to Front'}
              >
                <Columns2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>{t.laminationSnapLevel}</span>
              </button>
            )}

            {onCenterLaminationPage && (
              <button
                type="button"
                onClick={onCenterLaminationPage}
                className="py-1 px-2 rounded-xl glass-tile text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
                title={lang === 'bn' ? 'পেজের মাঝখানে সেন্টার করুন' : 'Center on sheet'}
              >
                <Target className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              </button>
            )}

            {/* Micro Nudge Arrows */}
            <div className="flex items-center glass-tile rounded-xl p-0.5">
              <button
                type="button"
                onClick={() => handleNudgeLamination(0, -2)}
                className="p-1 hover:bg-white/70 dark:hover:bg-white/10 rounded-lg text-slate-700 dark:text-slate-200 cursor-pointer"
                title={lang === 'bn' ? '২ মিমি উপরে' : 'Nudge Up 2mm'}
              >
                <ArrowUp className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => handleNudgeLamination(0, 2)}
                className="p-1 hover:bg-white/70 dark:hover:bg-white/10 rounded-lg text-slate-700 dark:text-slate-200 cursor-pointer"
                title={lang === 'bn' ? '২ মিমি নিচে' : 'Nudge Down 2mm'}
              >
                <ArrowDown className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => handleNudgeLamination(-2, 0)}
                className="p-1 hover:bg-white/70 dark:hover:bg-white/10 rounded-lg text-slate-700 dark:text-slate-200 cursor-pointer"
                title={lang === 'bn' ? '২ মিমি বামে' : 'Nudge Left 2mm'}
              >
                <ArrowLeft className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => handleNudgeLamination(2, 0)}
                className="p-1 hover:bg-white/70 dark:hover:bg-white/10 rounded-lg text-slate-700 dark:text-slate-200 cursor-pointer"
                title={lang === 'bn' ? '২ মিমি ডানে' : 'Nudge Right 2mm'}
              >
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            {onSwapLaminationSides && (
              <button
                type="button"
                onClick={onSwapLaminationSides}
                className="py-1 px-2 rounded-xl glass-tile text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
                title={t.laminationSwapSides}
              >
                <ArrowLeftRight className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              </button>
            )}

            {onToggleLaminationFoldLine && (
              <button
                type="button"
                onClick={onToggleLaminationFoldLine}
                className={`py-1 px-2.5 rounded-xl text-xs font-semibold flex items-center gap-1 transition cursor-pointer ${
                  lamination.showFoldLine
                    ? 'glass-btn-primary text-white'
                    : 'glass-tile text-slate-700 dark:text-slate-200'
                }`}
                title={t.laminationFoldLine}
              >
                <Scissors className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'ভাঁজ দাগ' : 'Fold'}</span>
              </button>
            )}
          </div>
        )}

        {/* Document Mode Quick Toolbar */}
        {mode === 'document' && documentSettings && documentSettings.pages.length > 0 && (
          <div className="w-full flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap justify-center sm:justify-start">
              {/* All Pages vs Single Page View Switcher */}
              {documentSettings.pages.length > 1 && (
                <div className="flex items-center glass-track p-0.5 rounded-xl text-xs">
                  <button
                    type="button"
                    onClick={() => setDocViewMode('all')}
                    className={`py-1 px-2.5 rounded-lg font-bold text-xs flex items-center gap-1 transition cursor-pointer ${
                      docViewMode === 'all'
                        ? 'glass-btn-primary text-white'
                        : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <LayoutList className="w-3.5 h-3.5" />
                    <span>
                      {lang === 'en'
                        ? `All Pages (${documentSettings.pages.length})`
                        : `সব পেজ (${documentSettings.pages.length})`}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDocViewMode('single')}
                    className={`py-1 px-2 rounded-lg font-semibold text-xs flex items-center gap-1 transition cursor-pointer ${
                      docViewMode === 'single'
                        ? 'glass-btn-primary text-white'
                        : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Square className="w-3 h-3" />
                    <span>{lang === 'en' ? 'Single' : 'একটি'}</span>
                  </button>
                </div>
              )}

              {documentSettings.pages.length > 1 && docViewMode === 'single' && (
                <div className="flex items-center glass-tile rounded-xl p-0.5 text-xs">
                  <button
                    type="button"
                    disabled={documentSettings.activePageIndex <= 0}
                    onClick={() => onSelectDocumentPage?.(Math.max(0, documentSettings.activePageIndex - 1))}
                    className="p-1 rounded-lg hover:bg-white/70 dark:hover:bg-white/10 disabled:opacity-40 cursor-pointer"
                    title={lang === 'en' ? 'Previous Page' : 'আগের পেজ'}
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-2 font-mono font-semibold text-slate-700 dark:text-slate-200">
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
                    className="p-1 rounded-lg hover:bg-white/70 dark:hover:bg-white/10 disabled:opacity-40 cursor-pointer"
                    title={lang === 'en' ? 'Next Page' : 'পরের পেজ'}
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => onRotateDocumentPage?.(documentSettings.activePageIndex)}
                className="py-1 px-2.5 rounded-xl glass-tile text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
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
                className="py-1 px-2.5 rounded-xl glass-tile text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
                title={lang === 'en' ? 'Cycle Fit / Fill / Stretch' : 'ফিট মোড পরিবর্তন'}
              >
                <Maximize2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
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
                className={`py-1 px-2.5 rounded-xl border text-xs font-semibold flex items-center gap-1 transition cursor-pointer ${
                  documentSettings.pages[documentSettings.activePageIndex]?.autoWhiteDocument
                    ? 'glass-btn-emerald text-white border-emerald-400/50'
                    : 'glass-tile text-slate-800 dark:text-slate-100'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{lang === 'en' ? 'White Paper' : 'সাদা স্ক্যান'}</span>
              </button>

              <button
                type="button"
                onClick={() => onEditDocumentPage?.(documentSettings.activePageIndex)}
                className="py-1 px-2.5 rounded-xl glass-tile text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>{t.editDocument}</span>
              </button>

              {onUploadDocumentTrigger && (
                <button
                  type="button"
                  onClick={onUploadDocumentTrigger}
                  className="py-1 px-2.5 rounded-xl glass-tile text-blue-700 dark:text-blue-300 text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{lang === 'en' ? 'Add Pages' : 'পেজ যোগ'}</span>
                </button>
              )}
            </div>

            {/* Direct Multi-Page Print All & Save PDF CTA Buttons */}
            <div className="flex items-center gap-1.5">
              {onDownloadAllPdf && (
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={onDownloadAllPdf}
                  className="py-1.5 px-3 rounded-xl glass-btn-emerald text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
                >
                  {isExporting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileDown className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {lang === 'en'
                      ? `Save PDF (${documentSettings.pages.length})`
                      : `সব পেজ PDF (${documentSettings.pages.length})`}
                  </span>
                </button>
              )}
              {onPrintAll && (
                <button
                  type="button"
                  onClick={onPrintAll}
                  className="py-1.5 px-3 rounded-xl glass-btn-primary text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'en'
                      ? `Print All (${documentSettings.pages.length})`
                      : `সব প্রিন্ট (${documentSettings.pages.length})`}
                  </span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Quick Toolbar for Photo Print Interactive Moving, Marking, Top/Bottom/Center & Fit */}
        {mode === 'photoprint' && photoPrintSettings && photoPrintGrid && (
          <div className="w-full flex items-center gap-1.5 flex-wrap justify-center sm:justify-between">
            {/* 3-Way Move Scope Switcher: All / Mark (2+) / Single */}
            <div className="flex items-center glass-track p-0.5 rounded-xl text-xs">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setPpMoveMode('single');
                }}
                className={`py-1 px-2.5 rounded-lg font-bold text-xs flex items-center gap-1 transition cursor-pointer whitespace-nowrap ${
                  ppMoveMode === 'single'
                    ? 'glass-btn-primary text-white'
                    : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
                title={lang === 'bn' ? 'যেকোনো ১টি ছবি মাউস দিয়ে আলাদাভাবে সরান' : 'Drag any single photo individually'}
              >
                <MousePointer className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'সিঙ্গেল' : 'Single'}</span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setPpMoveMode('mark');
                }}
                className={`py-1 px-2.5 rounded-lg font-bold text-xs flex items-center gap-1 transition cursor-pointer whitespace-nowrap ${
                  ppMoveMode === 'mark'
                    ? 'glass-btn-primary text-white'
                    : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
                title={lang === 'bn' ? '২টি বা তার বেশি ছবি মার্ক করে একসাথে সরান' : 'Mark 2+ photos and move them together'}
              >
                <Check className="w-3.5 h-3.5" />
                <span>
                  {lang === 'bn'
                    ? `মার্ক (${markedPpIndices.length})`
                    : `Mark (${markedPpIndices.length})`}
                </span>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setPpMoveMode('all');
                }}
                className={`py-1 px-2.5 rounded-lg font-bold text-xs flex items-center gap-1 transition cursor-pointer whitespace-nowrap ${
                  ppMoveMode === 'all'
                    ? 'glass-btn-primary text-white'
                    : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
                title={lang === 'bn' ? 'সবগুলো ছবি একসাথে মাউস দিয়ে সরান' : 'Move all photos together'}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>
                  {lang === 'bn'
                    ? `সব একসাথে (${photoPrintGrid.totalSlots})`
                    : `All (${photoPrintGrid.totalSlots})`}
                </span>
              </button>
            </div>

            {/* Quick Align & Fit Controls: Top / Center / Bottom / Fit / Reset / Nudge */}
            <div className="flex items-center gap-1.5 flex-wrap justify-center">
              {markedPpIndices.length > 0 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMarkedPpIndices([]);
                  }}
                  className="py-1 px-2 rounded-xl glass-tile text-rose-600 dark:text-rose-400 text-[11px] font-bold transition cursor-pointer whitespace-nowrap"
                  title={lang === 'bn' ? 'মার্ক বাতিল করুন' : 'Clear Marks'}
                >
                  {lang === 'bn' ? 'মার্ক মুছুন' : 'Unmark'}
                </button>
              )}

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handlePpAlign('top');
                }}
                className="py-1 px-2.5 rounded-xl glass-tile text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
                title={lang === 'bn' ? 'পেপারের উপরে নিন' : 'Snap to Top of Paper'}
              >
                <ArrowUpToLine className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>{lang === 'bn' ? 'উপরে' : 'Top'}</span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handlePpAlign('center');
                }}
                className="py-1 px-2.5 rounded-xl glass-tile text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
                title={lang === 'bn' ? 'পেপারের মাঝখানে নিন' : 'Center on Paper'}
              >
                <Target className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>{lang === 'bn' ? 'মাঝে' : 'Center'}</span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handlePpAlign('bottom');
                }}
                className="py-1 px-2.5 rounded-xl glass-tile text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
                title={lang === 'bn' ? 'পেপারের নিচে নিন' : 'Snap to Bottom of Paper'}
              >
                <ArrowDownToLine className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>{lang === 'bn' ? 'নিচে' : 'Bottom'}</span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handlePpAlign('fit-paper');
                }}
                className="py-1 px-2.5 rounded-xl glass-tile text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
                title={lang === 'bn' ? 'পেপারে সুন্দরভাবে ফিট করুন' : 'Fit cleanly onto printable sheet'}
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'ফিট' : 'Fit'}</span>
              </button>

              {photoPrintSettings.slotPositions &&
                Object.keys(photoPrintSettings.slotPositions).length > 0 &&
                onResetPhotoPrintPositions && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onResetPhotoPrintPositions();
                    }}
                    className="py-1 px-2 rounded-xl glass-tile text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
                    title={lang === 'bn' ? 'আগের গ্রিড মাপে ফেরত যান' : 'Reset to Default Grid'}
                  >
                    <RotateCcw className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                    <span>{lang === 'bn' ? 'রিসেট' : 'Reset'}</span>
                  </button>
                )}

              {/* Micro Nudge Buttons */}
              <div className="flex items-center glass-tile rounded-xl p-0.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleNudge(0, -2);
                  }}
                  className="p-1 hover:bg-white/70 dark:hover:bg-white/10 rounded-lg text-slate-700 dark:text-slate-200 cursor-pointer"
                  title={lang === 'bn' ? '২ মিমি উপরে' : 'Nudge Up 2mm'}
                >
                  <ArrowUp className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleNudge(0, 2);
                  }}
                  className="p-1 hover:bg-white/70 dark:hover:bg-white/10 rounded-lg text-slate-700 dark:text-slate-200 cursor-pointer"
                  title={lang === 'bn' ? '২ মিমি নিচে' : 'Nudge Down 2mm'}
                >
                  <ArrowDown className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleNudge(-2, 0);
                  }}
                  className="p-1 hover:bg-white/70 dark:hover:bg-white/10 rounded-lg text-slate-700 dark:text-slate-200 cursor-pointer"
                  title={lang === 'bn' ? '২ মিমি বামে' : 'Nudge Left 2mm'}
                >
                  <ArrowLeft className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleNudge(2, 0);
                  }}
                  className="p-1 hover:bg-white/70 dark:hover:bg-white/10 rounded-lg text-slate-700 dark:text-slate-200 cursor-pointer"
                  title={lang === 'bn' ? '২ মিমি ডানে' : 'Nudge Right 2mm'}
                >
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Quick Toolbar for Adding Copies & Auto-Aligning in Passport Mode */}
        {mode === 'passport' && passportItems.length > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap justify-center sm:justify-end">
            {/* Move Mode Toggle: Move All / Mark (2+) / Single Photo */}
            <div className="flex items-center glass-track p-0.5 rounded-xl text-xs">
              <button
                type="button"
                onClick={() => setMoveMode('all')}
                className={`py-1 px-2.5 rounded-lg font-bold text-xs flex items-center gap-1.5 transition cursor-pointer ${
                  moveMode === 'all'
                    ? 'glass-btn-primary text-white'
                    : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
                title={lang === 'bn' ? 'যেকোনো একটি ছবি মাউস দিয়ে টানলে সবগুলো ছবি একসাথে নড়বে' : 'Dragging any photo moves all photos together'}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? `সব (${passportItems.length})` : `All (${passportItems.length})`}</span>
              </button>
              <button
                type="button"
                onClick={() => setMoveMode('mark')}
                className={`py-1 px-2 rounded-lg font-bold text-xs flex items-center gap-1 transition cursor-pointer ${
                  moveMode === 'mark'
                    ? 'glass-btn-primary text-white'
                    : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
                title={lang === 'bn' ? '২টি বা বেশি ছবি মার্ক করে একসাথে মুভ করুন' : 'Mark 2+ photos and move together'}
              >
                <Check className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? `মার্ক (${markedItemIds.length})` : `Mark (${markedItemIds.length})`}</span>
              </button>
              <button
                type="button"
                onClick={() => setMoveMode('single')}
                className={`py-1 px-2 rounded-lg font-semibold text-xs flex items-center gap-1 transition cursor-pointer ${
                  moveMode === 'single'
                    ? 'glass-btn-primary text-white'
                    : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
                title={lang === 'bn' ? 'শুধুমাত্র সিলেক্ট করা ছবিটি একা নড়বে' : 'Move only one selected photo'}
              >
                <MousePointer className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'সিঙ্গেল' : 'Single'}</span>
              </button>
            </div>

            {/* Quick Top / Center / Bottom on Sheet */}
            <button
              type="button"
              onClick={() => handleAlignPassportTargets('top')}
              className="py-1 px-2 rounded-xl glass-tile text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
              title={lang === 'bn' ? 'পেপারের উপরে নিন' : 'Align to Top'}
            >
              <ArrowUpToLine className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>{lang === 'bn' ? 'উপরে' : 'Top'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleAlignPassportTargets('center')}
              className="py-1 px-2 rounded-xl glass-tile text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
              title={lang === 'bn' ? 'সব ছবি পেপারের মাঝে নিখুঁতভাবে সেন্টারিং করুন' : 'Center photos on sheet'}
            >
              <Target className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>{lang === 'bn' ? 'মাঝে' : 'Center'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleAlignPassportTargets('bottom')}
              className="py-1 px-2 rounded-xl glass-tile text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
              title={lang === 'bn' ? 'পেপারের নিচে নিন' : 'Align to Bottom'}
            >
              <ArrowDownToLine className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>{lang === 'bn' ? 'নিচে' : 'Bottom'}</span>
            </button>

            {/* Micro Nudge Buttons */}
            <div className="flex items-center glass-tile rounded-xl p-0.5">
              <button
                type="button"
                onClick={() => handleNudge(0, -2)}
                className="p-1 hover:bg-white/70 dark:hover:bg-white/10 rounded-lg text-slate-700 dark:text-slate-200 cursor-pointer"
                title={lang === 'bn' ? '২ মিমি উপরে সরান' : 'Nudge Up 2mm'}
              >
                <ArrowUp className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => handleNudge(0, 2)}
                className="p-1 hover:bg-white/70 dark:hover:bg-white/10 rounded-lg text-slate-700 dark:text-slate-200 cursor-pointer"
                title={lang === 'bn' ? '২ মিমি নিচে সরান' : 'Nudge Down 2mm'}
              >
                <ArrowDown className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => handleNudge(-2, 0)}
                className="p-1 hover:bg-white/70 dark:hover:bg-white/10 rounded-lg text-slate-700 dark:text-slate-200 cursor-pointer"
                title={lang === 'bn' ? '২ মিমি বামে সরান' : 'Nudge Left 2mm'}
              >
                <ArrowLeft className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => handleNudge(2, 0)}
                className="p-1 hover:bg-white/70 dark:hover:bg-white/10 rounded-lg text-slate-700 dark:text-slate-200 cursor-pointer"
                title={lang === 'bn' ? '২ মিমি ডানে সরান' : 'Nudge Right 2mm'}
              >
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>

            {onAddPassportCopy && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onAddPassportCopy();
                }}
                className="py-1 px-2.5 rounded-xl glass-tile text-blue-600 dark:text-blue-400 text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
                title={lang === 'en' ? 'Add 1 Passport photo (35x45mm) to sheet' : 'পেপারে ১টি পাসপোর্ট সাইজ ছবি (৩৫ × ৪৫ মিমি) যোগ করুন'}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{lang === 'en' ? '+ Passport' : '+ পাসপোর্ট'}</span>
              </button>
            )}
            {onAddStampCopy && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onAddStampCopy();
                }}
                className="py-1 px-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35 backdrop-blur-md text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
                title={lang === 'en' ? 'Add 1 Stamp photo (20x25mm) to sheet' : 'পেপারে ১টি স্ট্যাম্প সাইজ ছবি (২০ × ২৫ মিমি) যোগ করুন'}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{lang === 'en' ? '+ Stamp' : '+ স্ট্যাম্প'}</span>
              </button>
            )}
            {onAutoAlignGrid && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onAutoAlignGrid();
                }}
                className="py-1 px-2.5 rounded-xl glass-tile text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
                title={lang === 'bn' ? 'সব ছবি গ্রিড লাইনে সোজা করে সারিবদ্ধ করুন' : 'Align all photos into neat rows'}
              >
                <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>{lang === 'bn' ? 'গ্রিডে সাজান' : 'Align Grid'}</span>
              </button>
            )}
            {onPastePassportImage && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onPastePassportImage('direct');
                }}
                className="py-1 px-2.5 rounded-xl glass-tile text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
                title={lang === 'bn' ? 'ক্লিপবোর্ড থেকে ছবি পেস্ট করুন (Ctrl+V)' : 'Paste image from clipboard (Ctrl+V)'}
              >
                <ClipboardPaste className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>{lang === 'bn' ? 'পেস্ট' : 'Paste'}</span>
              </button>
            )}
          </div>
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

      {/* Movement instruction tip */}
      {mode === 'passport' && passportItems.length > 0 && (
        <div
          className={`mb-3 text-[11px] rounded-xl glass-banner px-3 py-1.5 flex items-center gap-1.5 sm:gap-2 max-w-5xl w-full justify-between flex-wrap transition ${
            moveMode === 'all'
              ? 'text-slate-800 dark:text-slate-100'
              : 'text-slate-700 dark:text-slate-200'
          }`}
        >
          <div className="flex items-center gap-1.5 flex-wrap">
            <Move className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>
              {moveMode === 'all' ? (
                <>
                  <strong className="text-blue-700 dark:text-blue-300">
                    {lang === 'bn' ? 'সব একসাথে মুভ:' : 'Move All Active:'}
                  </strong>{' '}
                  {lang === 'bn'
                    ? 'মাউস দিয়ে যেকোনো ছবিতে ড্র্যাগ করুন—সবগুলো ছবি একসাথে সরবে।'
                    : 'Drag any photo with mouse to move all photos together on paper.'}
                </>
              ) : moveMode === 'mark' || markedItemIds.length >= 2 ? (
                <>
                  <strong className="text-emerald-700 dark:text-emerald-300">
                    {lang === 'bn' ? `মার্ক মুভ (${markedItemIds.length}টি):` : `Marked Group (${markedItemIds.length}):`}
                  </strong>{' '}
                  {lang === 'bn'
                    ? 'একাধিক ছবিতে ক্লিক বা Shift+ক্লিক করে মার্ক করুন, তারপর ড্র্যাগ করে একসাথে সরান।'
                    : 'Click or Shift+Click 2+ photos to mark them, then drag any marked photo together.'}
                </>
              ) : (
                <>
                  <strong className="text-slate-900 dark:text-white">
                    {lang === 'bn' ? 'সিঙ্গেল মুভ:' : 'Single Move:'}
                  </strong>{' '}
                  {lang === 'bn'
                    ? 'মাউস দিয়ে একটি ছবি আলাদাভাবে সরান (Shift+ক্লিক দিয়ে ২+ মার্ক করুন)।'
                    : 'Drag one photo independently (Shift+Click to mark 2+ together).'}
                </>
              )}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[10px] opacity-75 font-mono hidden md:inline">
              {lang === 'bn' ? 'কীবোর্ড: ← → ↑ ↓ · মাউস হুইল: জুম' : 'Keys: ← → ↑ ↓ · Wheel: Zoom'}
            </span>
            <button
              type="button"
              onClick={() =>
                setMoveMode(moveMode === 'all' ? 'mark' : moveMode === 'mark' ? 'single' : 'all')
              }
              className="text-[10px] font-bold underline cursor-pointer text-blue-600 dark:text-blue-400 hover:text-blue-800"
            >
              {moveMode === 'all'
                ? (lang === 'bn' ? '২+ মার্ক করে সরাতে চান?' : 'Switch to Mark 2+?')
                : moveMode === 'mark'
                ? (lang === 'bn' ? 'সিঙ্গেল ছবি সরাতে চান?' : 'Switch to Single?')
                : (lang === 'bn' ? 'সব ছবি একসাথে সরাতে চান?' : 'Switch to Move All?')}
            </button>
          </div>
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
          /* MULTI-PAGE STACKED DOCUMENT PREVIEW (All Uploaded Pages) */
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
                  className="flex flex-col items-center gap-2"
                >
                  {/* Liquid Glass Per-Page Header Strip */}
                  <div
                    className="w-full flex items-center justify-between gap-2 glass-strip rounded-xl px-3 py-1.5 text-xs"
                    style={{ width: `${sheetWidthPx + 20}px`, maxWidth: '92vw' }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`px-2 py-0.5 rounded-lg font-mono font-bold text-[11px] shrink-0 ${
                          isActive
                            ? 'glass-btn-primary text-white'
                            : 'glass-track text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        #{idx + 1} / {documentSettings.pages.length}
                      </span>
                      <span className="truncate font-semibold text-slate-700 dark:text-slate-200">
                        {docPage.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectDocumentPage?.(idx);
                          onRotateDocumentPage?.(idx);
                        }}
                        className="p-1 rounded-lg glass-tile text-slate-700 dark:text-slate-200 cursor-pointer"
                        title={t.rotate90}
                      >
                        <RotateCw className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectDocumentPage?.(idx);
                          onToggleDocumentWhiteFilter?.(idx);
                        }}
                        className={`p-1 rounded-lg transition cursor-pointer ${
                          docPage.autoWhiteDocument
                            ? 'glass-btn-emerald text-white'
                            : 'glass-tile text-slate-700 dark:text-slate-200'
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
                        className="p-1 rounded-lg glass-tile text-slate-700 dark:text-slate-200 cursor-pointer"
                        title={t.editDocument}
                      >
                        <Edit3 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      </button>
                      {onRemoveDocumentPage && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemoveDocumentPage(idx);
                          }}
                          className="p-1 rounded-lg glass-tile text-red-500 hover:bg-red-500/15 cursor-pointer"
                          title={lang === 'en' ? 'Remove Page' : 'পেজ মুছুন'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Liquid Glass Bezel + Crisp White Printable Paper Sheet */}
                  <div
                    className={`glass-stage p-2 sm:p-2.5 rounded-2xl transition-all ${
                      isActive ? 'ring-2 ring-blue-500/70' : ''
                    }`}
                  >
                    <div
                      className="relative bg-white shadow-md transition-all duration-150 border border-slate-300/80 overflow-hidden rounded-xs"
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
        ) : (
          <div className={`glass-stage p-2.5 sm:p-3 rounded-2xl transition ${mode === 'passport' && isPassportSheetDragOver ? 'ring-2 ring-blue-500 bg-blue-500/10' : ''}`}>
            <div
              className="relative bg-white shadow-md transition-all duration-150 border border-slate-300/80 overflow-hidden rounded-xs"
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
          {mode === 'passport' && isPassportSheetDragOver && (
            <div className="absolute inset-2 z-50 rounded-xl border-2 border-dashed border-blue-600 bg-blue-500/15 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2 pointer-events-none select-none">
              <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-lg">
                <Upload className="w-6 h-6" />
              </div>
              <span className="px-3.5 py-1.5 rounded-xl bg-white/95 text-blue-700 font-bold text-xs sm:text-sm shadow">
                {lang === 'bn'
                  ? 'ছবি এখানে ছাড়ুন — সরাসরি পেপারে বসবে'
                  : 'Drop image(s) here to place onto sheet'}
              </span>
            </div>
          )}
          {/* Printable Margin Guidelines (subtle dashed boundary) */}
          <div
            className="absolute border border-dashed border-blue-400/25 pointer-events-none"
            style={
              mode === 'document' && documentSettings
                ? {
                    top: `${documentSettings.marginMm * mmToPx}px`,
                    left: `${documentSettings.marginMm * mmToPx}px`,
                    right: `${documentSettings.marginMm * mmToPx}px`,
                    bottom: `${documentSettings.marginMm * mmToPx}px`,
                  }
                : mode === 'photoprint' && photoPrintSettings
                ? {
                    top: `${photoPrintSettings.marginMm * mmToPx}px`,
                    left: `${photoPrintSettings.marginMm * mmToPx}px`,
                    right: `${photoPrintSettings.marginMm * mmToPx}px`,
                    bottom: `${photoPrintSettings.marginMm * mmToPx}px`,
                  }
                : {
                  top: `${margins.top * mmToPx}px`,
                  left: `${(
                    passportItems.length > 0
                      ? Math.min(margins.left, Math.min(...passportItems.map((p) => p.x)))
                      : emptyPreviewSlots.length > 0
                      ? Math.min(margins.left, Math.min(...emptyPreviewSlots.map((p) => p.x)))
                      : margins.left
                  ) * mmToPx}px`,
                  right: `${(
                    passportItems.length > 0
                      ? Math.min(
                          margins.right,
                          Math.max(0, paperWidthMm - Math.max(...passportItems.map((p) => p.x + p.width)))
                        )
                      : emptyPreviewSlots.length > 0
                      ? Math.min(
                          margins.right,
                          Math.max(
                            0,
                            paperWidthMm - Math.max(...emptyPreviewSlots.map((p) => p.x + p.width))
                          )
                        )
                      : margins.right
                  ) * mmToPx}px`,
                  bottom: `${margins.bottom * mmToPx}px`,
                }
            }
          />

          {/* ======================================================== */}
          {/* 1. PASSPORT MODE CONTENT                                 */}
          {/* ======================================================== */}
          {mode === 'passport' && (
            <>
              {passportItems.length === 0 ? (
                /* Empty Sheet State (Dynamic preset-synced cutout preview) */
                <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
                  {/* Millimeter-accurate Cutout Preview Slots */}
                  {emptyPreviewSlots.map((slot, idx) => {
                    const slotWpx = slot.width * mmToPx;
                    const slotHpx = slot.height * mmToPx;
                    const isCoupleSlot = slot.preset === 'couple';
                    const showDimsLabel = slotWpx >= 66 && slotHpx >= 78;
                    const showSilhouette = slotWpx >= 42 && slotHpx >= 50;
                    const fmtDim = (v: number) =>
                      Number.isInteger(v) ? String(v) : String(Math.round(v * 10) / 10);

                    return (
                      <div
                        key={slot.id}
                        className="absolute border border-dashed border-slate-400/75 bg-slate-50/55 rounded-xs flex flex-col items-center justify-center text-slate-400 pointer-events-none overflow-hidden select-none"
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
                          <span className="text-[9px] font-mono tabular-nums text-slate-400 leading-tight">
                            {fmtDim(slot.width)}×{fmtDim(slot.height)} mm
                          </span>
                        )}
                      </div>
                    );
                  })}

                  <div className="relative z-10 max-w-md p-6 rounded-2xl glass-card text-center space-y-3">
                    <div className="w-12 h-12 rounded-2xl bg-blue-500/15 border border-blue-400/30 text-blue-600 flex items-center justify-center mx-auto">
                      <Camera className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-snug">
                        {lang === 'en' ? 'No photos selected yet' : 'কোনো ছবি নির্বাচন করা হয়নি'}
                      </h3>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                        {lang === 'en'
                          ? 'Upload from the left panel, drag & drop photos onto this sheet, or right-click / press Ctrl+V to paste directly.'
                          : 'বাম পাশ থেকে আপলোড করুন, এই পেজে ছবি ড্র্যাগ করে ছাড়ুন অথবা রাইট-ক্লিক / Ctrl+V দিয়ে পেস্ট করুন।'}
                      </p>
                    </div>
                    <div className="flex items-center justify-center gap-2 flex-wrap">
                      {onUploadPassportTrigger && (
                        <button
                          type="button"
                          onClick={onUploadPassportTrigger}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl glass-btn-primary text-white font-semibold text-xs transition cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>{lang === 'en' ? 'Upload Photos' : 'ছবি আপলোড করুন'}</span>
                        </button>
                      )}
                      {onPastePassportImage && (
                        <button
                          type="button"
                          onClick={() => onPastePassportImage('direct')}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 bg-white/90 hover:border-blue-500 hover:bg-blue-50/70 text-slate-800 font-semibold text-xs transition cursor-pointer"
                        >
                          <ClipboardPaste className="w-3.5 h-3.5 text-blue-600" />
                          <span>
                            {lang === 'en'
                              ? hasCopiedPhoto
                                ? 'Paste Copied Photo'
                                : 'Paste Photo (Ctrl+V)'
                              : hasCopiedPhoto
                              ? 'কপি করা ছবি পেস্ট'
                              : 'ছবি পেস্ট (Ctrl+V)'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  {/* Group Boundary Highlight when Move All is active */}
                  {moveMode === 'all' && passportItems.length > 1 && groupBounds && (
                    <div
                      onMouseDown={(e) => {
                        if (passportItems.length > 0) {
                          handleMouseDownItem(e, passportItems[0]);
                        }
                      }}
                      className={`absolute rounded-xs transition-all duration-75 cursor-grab ${
                        isDraggingAll
                          ? 'border-2 border-dashed border-blue-600 bg-blue-500/10 cursor-grabbing z-30'
                          : 'border-2 border-dashed border-blue-400/80 hover:border-blue-600 hover:bg-blue-400/5 z-20'
                      }`}
                      style={{
                        left: `${Math.max(0, groupBounds.x - 1.5) * mmToPx}px`,
                        top: `${Math.max(0, groupBounds.y - 1.5) * mmToPx}px`,
                        width: `${(groupBounds.width + 3) * mmToPx}px`,
                        height: `${(groupBounds.height + 3) * mmToPx}px`,
                      }}
                      title={lang === 'bn' ? 'মাউস চেপে ধরে সব ছবি একসাথে সরান' : 'Drag to move all photos together'}
                    >
                      <div className="absolute -top-6 left-1/2 -translate-x-1/2 bg-blue-600 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full shadow-md flex items-center gap-1.5 whitespace-nowrap select-none pointer-events-none">
                        <Move className="w-3 h-3" />
                        <span>
                          {lang === 'bn'
                            ? `সব ছবি একসাথে নড়বে (${passportItems.length}টি)`
                            : `Move All Together (${passportItems.length})`}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Rendered Draggable & Movable Photos on Sheet */}
                  {passportItems.map((item, idx) => {
                    const isSelected = selectedItemId === item.id;
                    const isMarked = markedItemIds.includes(item.id);
                    const isDragging = draggingItemId === item.id || isDraggingAll;
                    const isStamp = item.width <= 25 || item.preset === 'bd-stamp';

                    return (
                      <div
                        key={item.id || `${item.photo.id}-${idx}`}
                        onMouseDown={(e) => handleMouseDownItem(e, item)}
                        onTouchStart={(e) => handleTouchStartItem(e, item)}
                        onContextMenu={(e) => handlePassportContextMenu(e, item.id)}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (e.shiftKey || e.ctrlKey || e.metaKey || moveMode === 'mark') {
                            toggleMarkPassportItem(item.id);
                            return;
                          }
                          onSelectItem?.(item.id);
                          onSelectPhoto(item.index % passportItems.length);
                        }}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          onEditPhoto(item.index % passportItems.length);
                        }}
                        className={`absolute group select-none transition-shadow ${
                          isDraggingAll
                            ? 'cursor-grabbing shadow-xl ring-2 ring-blue-600 opacity-95 z-30'
                            : isDragging
                            ? 'cursor-grabbing shadow-2xl z-40 ring-2 ring-blue-600 opacity-95'
                            : isMarked
                            ? 'cursor-grab ring-2 ring-emerald-500 shadow-md z-30'
                            : moveMode === 'all'
                            ? 'cursor-grab hover:ring-2 hover:ring-blue-500 hover:shadow-md z-20'
                            : isSelected
                            ? 'cursor-grab ring-2 ring-blue-500 shadow-lg z-30'
                            : 'cursor-grab hover:ring-1 hover:ring-blue-400/80 hover:shadow-xs z-10'
                        }`}
                        style={{
                          left: `${item.x * mmToPx}px`,
                          top: `${item.y * mmToPx}px`,
                          width: `${item.width * mmToPx}px`,
                          height: `${item.height * mmToPx}px`,
                        }}
                        title={
                          moveMode === 'all'
                            ? (lang === 'bn' ? 'মাউস দিয়ে টানুন, সব ছবি একসাথে পেপারের যেকোনো জায়গায় সরবে' : 'Drag with mouse to move all photos together')
                            : (lang === 'bn' ? 'মাউস দিয়ে টেনে এই ছবিটি সরান' : 'Drag to move this photo')
                        }
                      >
                      {/* Quick Corner Mark Toggle */}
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
                        className="w-full h-full object-cover pointer-events-none select-none block"
                      />

                      {/* Bleed outline */}
                      {bleedArea > 0 && (
                        <div
                          className="absolute border border-red-400/60 pointer-events-none"
                          style={{
                            inset: `-${bleedArea * mmToPx}px`,
                          }}
                        />
                      )}

                      {/* Cutting guide markings */}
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

                      {/* Size Type Badge in Corner */}
                      <span className="absolute top-0.5 left-0.5 bg-black/70 text-white text-[8px] font-mono px-1 rounded pointer-events-none opacity-80 group-hover:opacity-100">
                        {isStamp ? (lang === 'en' ? 'Stamp' : 'স্ট্যাম্প') : (lang === 'en' ? 'Passport' : 'পাসপোর্ট')}
                      </span>

                      {/* Floating Interactive Toolbar for Selected Photo */}
                      {isSelected && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="absolute -top-9 left-1/2 -translate-x-1/2 glass-hud text-white rounded-xl px-1.5 py-1 flex items-center gap-1 z-50 text-[10px] whitespace-nowrap animate-in fade-in zoom-in-95 duration-100"
                        >
                          {/* Size toggle */}
                          {onToggleItemSize && (
                            <button
                              type="button"
                              onClick={() => onToggleItemSize(item.id, isStamp ? 'bd-passport' : 'bd-stamp')}
                              className="px-1.5 py-0.5 rounded bg-blue-600 hover:bg-blue-500 text-white font-medium transition cursor-pointer"
                              title={
                                isStamp
                                  ? (lang === 'en' ? 'Change to Passport size (35 × 45 mm)' : 'পাসপোর্ট সাইজে পরিবর্তন (৩৫ × ৪৫ মিমি)')
                                  : (lang === 'en' ? 'Change to Stamp size (20 × 25 mm)' : 'স্ট্যাম্প সাইজে পরিবর্তন (২০ × ২৫ মিমি)')
                              }
                            >
                              {isStamp ? (lang === 'en' ? '➡️ Passport' : '➡️ পাসপোর্ট') : (lang === 'en' ? '➡️ Stamp' : '➡️ স্ট্যাম্প')}
                            </button>
                          )}

                          {/* Quick Nudge Buttons */}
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

                          {/* Cycle Photo (if multiple photos available) */}
                          {onCycleItemPhoto && (
                            <button
                              type="button"
                              onClick={() => onCycleItemPhoto(item.id)}
                              className="p-1 hover:bg-slate-800 rounded text-slate-300 hover:text-white"
                              title={lang === 'en' ? 'Switch photo (next person)' : 'ছবি পরিবর্তন করুন (পরবর্তী ব্যক্তি)'}
                            >
                              <RefreshCw className="w-3 h-3" />
                            </button>
                          )}

                          {/* Duplicate */}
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

                          {/* Delete */}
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

                      {/* Live Coordinates Pill while dragging */}
                      {isDragging && (
                        <div className="absolute -bottom-6 left-1/2 -translate-x-1/2 bg-blue-600 text-white text-[9px] font-mono px-1.5 py-0.5 rounded shadow pointer-events-none whitespace-nowrap z-50">
                          {item.x} × {item.y} {lang === 'en' ? 'mm' : 'মিমি'}
                        </div>
                      )}

                      {/* Edit Badge in Bottom-Right */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onEditPhoto(item.index % passportItems.length);
                        }}
                        className="absolute bottom-1 right-1 p-1 bg-black/75 hover:bg-blue-600 text-white rounded opacity-0 group-hover:opacity-100 transition cursor-pointer"
                        title={lang === 'en' ? 'Edit Adjustments / Crop' : 'ছবি এডিট করুন'}
                      >
                        <Edit3 className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </>
            )}
          </>
        )}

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
        )}
      </div>

      {/* Custom Right-Click Copy/Paste & Sheet Context Menu in Passport Mode */}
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
            className="fixed z-[130] min-w-[238px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md shadow-xl p-1.5 text-xs text-slate-800 dark:text-slate-100"
            style={{
              left: `${Math.max(8, Math.min(sheetContextMenu.x, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 252))}px`,
              top: `${Math.max(8, Math.min(sheetContextMenu.y, (typeof window !== 'undefined' ? window.innerHeight : 800) - 310))}px`,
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
                className="w-full px-2.5 py-2 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-950/40 flex items-center justify-between gap-2 text-left font-semibold cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Copy className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{lang === 'bn' ? 'এই ছবি কপি করুন' : 'Copy Photo'}</span>
                </span>
                <span className="text-[10px] font-mono text-slate-400">Ctrl+C</span>
              </button>
            )}

            {onPastePassportImage && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setSheetContextMenu(null);
                    onPastePassportImage('direct');
                  }}
                  className="w-full px-2.5 py-2 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-950/50 flex items-center justify-between gap-2 text-left font-semibold cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <ClipboardPaste className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>{lang === 'bn' ? 'ছবি পেস্ট করুন (সরাসরি শীটে)' : 'Paste Image (Direct to Sheet)'}</span>
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">Ctrl+V</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSheetContextMenu(null);
                    onPastePassportImage('auto-studio');
                  }}
                  className="w-full px-2.5 py-2 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-950/50 flex items-center gap-2 text-left font-medium cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                  <span>{lang === 'bn' ? 'অটো স্টুডিওতে পেস্ট (ক্রপ + ব্যাকগ্রাউন্ড)' : 'Paste via Auto Studio (Crop & BG)'}</span>
                </button>
              </>
            )}

            {!targetItem && passportItems.length > 0 && onCopyPassportPhoto && (
              <button
                type="button"
                onClick={() => {
                  setSheetContextMenu(null);
                  onCopyPassportPhoto();
                }}
                className="w-full px-2.5 py-2 rounded-lg hover:bg-emerald-50 dark:hover:bg-emerald-950/40 flex items-center justify-between gap-2 text-left font-semibold cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Copy className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>{lang === 'bn' ? 'চলমান ছবি কপি করুন' : 'Copy Active Photo'}</span>
                </span>
                <span className="text-[10px] font-mono text-slate-400">Ctrl+C</span>
              </button>
            )}

            {targetItem && (
              <>
                <div className="my-1 border-t border-slate-200 dark:border-slate-700/80" />
                {onDuplicateItem && (
                  <button
                    type="button"
                    onClick={() => {
                      setSheetContextMenu(null);
                      onDuplicateItem(targetItem.id);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-left font-medium cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>{lang === 'bn' ? 'আরও ১টি ডুপ্লিকেট কপি' : 'Duplicate Slot (+1)'}</span>
                  </button>
                )}
                {onToggleItemSize && (
                  <button
                    type="button"
                    onClick={() => {
                      setSheetContextMenu(null);
                      onToggleItemSize(targetItem.id, isTargetStamp ? 'bd-passport' : 'bd-stamp');
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-left font-medium cursor-pointer"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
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
                  className="w-full px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-left font-medium cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                  <span>{lang === 'bn' ? 'ছবি এডিট করুন' : 'Edit Photo'}</span>
                </button>
                {onDeleteItem && (
                  <button
                    type="button"
                    onClick={() => {
                      setSheetContextMenu(null);
                      onDeleteItem(targetItem.id);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center gap-2 text-left font-medium cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'এই কপি মুছে ফেলুন' : 'Delete Copy'}</span>
                  </button>
                )}
              </>
            )}

            {!targetItem && (
              <>
                <div className="my-1 border-t border-slate-200 dark:border-slate-700/80" />
                {onUploadPassportTrigger && (
                  <button
                    type="button"
                    onClick={() => {
                      setSheetContextMenu(null);
                      onUploadPassportTrigger();
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-left font-medium cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                    <span>{lang === 'bn' ? 'ডিভাইস থেকে ছবি আপলোড' : 'Upload Photo(s)...'}</span>
                  </button>
                )}
                {passportItems.length > 0 && onAddPassportCopy && (
                  <button
                    type="button"
                    onClick={() => {
                      setSheetContextMenu(null);
                      onAddPassportCopy();
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-left font-medium cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>{lang === 'bn' ? '+ ১টি পাসপোর্ট কপি যোগ' : '+ Add Passport Copy'}</span>
                  </button>
                )}
                {passportItems.length > 0 && onAddStampCopy && (
                  <button
                    type="button"
                    onClick={() => {
                      setSheetContextMenu(null);
                      onAddStampCopy();
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-left font-medium cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>{lang === 'bn' ? '+ ১টি স্ট্যাম্প কপি যোগ' : '+ Add Stamp Copy'}</span>
                  </button>
                )}
                {passportItems.length > 0 && onAutoAlignGrid && (
                  <button
                    type="button"
                    onClick={() => {
                      setSheetContextMenu(null);
                      onAutoAlignGrid();
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2 text-left font-medium cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>{lang === 'bn' ? 'গ্রিডে সারিবদ্ধ করুন' : 'Align Grid'}</span>
                  </button>
                )}
              </>
            )}
          </div>
        );
      })()}
    </div>
  );
};
