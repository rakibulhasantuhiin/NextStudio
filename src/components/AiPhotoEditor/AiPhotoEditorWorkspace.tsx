import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Ban,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Copy,
  Crop,
  Download,
  Image as ImageIcon,
  Loader2,
  Palette,
  Printer,
  RefreshCw,
  RotateCcw,
  Settings,
  Sparkles,
  Trash2,
  Upload,
  User,
  Users,
  X,
} from 'lucide-react';
import {
  AiBgPresetId,
  AiEditedPhotoRecord,
  AiPhotoSizeId,
  PhotoPrintSizeId,
  PhotoPresetType,
} from '../../types';
import { runFreeAiPhotoEditor } from '../../utils/freeAiPhotoEditor';
import {
  clearAiEditedHistory,
  loadAiEditedHistory,
  saveAiEditedHistory,
} from '../../utils/storage';
import { AiInstructionLineIcon, AiSizePresetIcon } from '../ui/StudioIcons';
import { AiPhotoCropModal } from './AiPhotoCropModal';
import {
  AI_BG_COLOR_OPTIONS,
  AI_INSTRUCTION_OPTIONS,
  AI_OUTFIT_OPTIONS,
  AI_PHOTO_SIZE_OPTIONS,
} from './photoEditorConfig';

interface AiPhotoEditorWorkspaceProps {
  lang: 'bn' | 'en';
  onSendToPassportSheet: (opts: {
    imageDataUrl: string;
    preset: PhotoPresetType;
    copies: number;
    isCouple?: boolean;
  }) => void;
  onSendToPhotoPrint: (opts: {
    imageDataUrl: string;
    sizeId: PhotoPrintSizeId;
  }) => void;
  onUniversalCopy?: (src: string, fileName?: string, preserveFullCrop?: boolean) => void | Promise<void>;
  onUniversalPaste?: () => Promise<{ src: string; fileName?: string } | null>;
  hasCopiedImage?: boolean;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export const AiPhotoEditorWorkspace: React.FC<AiPhotoEditorWorkspaceProps> = ({
  lang,
  onSendToPassportSheet,
  onSendToPhotoPrint,
  onUniversalCopy,
  onUniversalPaste,
  hasCopiedImage = false,
}) => {
  const [photoSize, setPhotoSize] = useState<AiPhotoSizeId>('passport');
  const [bgColor, setBgColor] = useState<AiBgPresetId>('classic-blue');
  const [customBgHex, setCustomBgHex] = useState<string>('#1877F2');
  const [outfitStyle, setOutfitStyle] = useState<string>('none');
  const [enabledOutfitIds, setEnabledOutfitIds] = useState<string[]>(() =>
    AI_OUTFIT_OPTIONS.filter((o) => o.defaultEnabled).map((o) => o.id)
  );
  const [showOutfitSettings, setShowOutfitSettings] = useState<boolean>(false);

  const [selectedInstructions, setSelectedInstructions] = useState<string[]>(['beautify', 'studio-lighting']);
  const [enabledInstructionIds, setEnabledInstructionIds] = useState<string[]>(() =>
    AI_INSTRUCTION_OPTIONS.map((i) => i.id)
  );
  const [showInstructionSettings, setShowInstructionSettings] = useState<boolean>(false);
  const [customPrompt, setCustomPrompt] = useState<string>('');
  const [engineMode, setEngineMode] = useState<'free' | 'gemini-pro'>('free');
  const [qualityMode, setQualityMode] = useState<'standard' | 'hd'>('standard');

  // Dual mode & uploaded images
  const [dualMode, setDualMode] = useState<boolean>(false);
  const [sourceImage, setSourceImage] = useState<string | null>(null);
  const [dualSecondImage, setDualSecondImage] = useState<string | null>(null);
  const [generatedImage, setGeneratedImage] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'after' | 'before' | 'split'>('after');
  const [splitPos, setSplitPos] = useState<number>(50);

  // Crop Modal State
  const [cropTarget, setCropTarget] = useState<'primary' | 'secondary' | 'result' | null>(null);

  // Generation & Feedback State
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [genProgressPct, setGenProgressPct] = useState<number>(0);
  const [genProgressText, setGenProgressText] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState<boolean>(false);

  // Context Menu on Canvas
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);

  // Recent Edits History
  const [recentHistory, setRecentHistory] = useState<AiEditedPhotoRecord[]>([]);
  const [showAllGallery, setShowAllGallery] = useState<boolean>(false);

  const primaryInputRef = useRef<HTMLInputElement>(null);
  const secondaryInputRef = useRef<HTMLInputElement>(null);
  const historyStripRef = useRef<HTMLDivElement>(null);

  const activeSizeOption = useMemo(
    () => AI_PHOTO_SIZE_OPTIONS.find((s) => s.id === photoSize) || AI_PHOTO_SIZE_OPTIONS[0],
    [photoSize]
  );

  // Load persisted recent AI edits from IndexedDB
  useEffect(() => {
    void loadAiEditedHistory().then((records) => {
      if (records.length > 0) setRecentHistory(records);
    });
  }, []);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((curr) => (curr === msg ? null : curr));
    }, 2600);
  };

  // Sync Dual toggle cleanly
  const handleSelectPhotoSize = (id: AiPhotoSizeId) => {
    setPhotoSize(id);
    if (id === 'dual') {
      setDualMode(true);
    } else if (dualMode) {
      setDualMode(false);
    }
  };

  const handleToggleDualMode = () => {
    setDualMode((prev) => {
      const next = !prev;
      if (next) {
        setPhotoSize('dual');
      } else if (photoSize === 'dual') {
        setPhotoSize('passport');
      }
      return next;
    });
  };

  const handleUploadPrimaryFile = async (file: File, openCrop = true) => {
    const dataUrl = await readFileAsDataUrl(file);
    if (!dataUrl) return;
    setSourceImage(dataUrl);
    setGeneratedImage(null);
    setErrorMsg(null);
    if (openCrop) {
      setCropTarget('primary');
    }
  };

  const handleUploadSecondaryFile = async (file: File, openCrop = true) => {
    const dataUrl = await readFileAsDataUrl(file);
    if (!dataUrl) return;
    setDualSecondImage(dataUrl);
    setGeneratedImage(null);
    setErrorMsg(null);
    if (openCrop) {
      setCropTarget('secondary');
    }
  };

  // Paste from Clipboard (Ctrl+V or Right-click Paste)
  const handlePasteFromClipboard = async () => {
    try {
      if (navigator.clipboard && 'read' in navigator.clipboard) {
        const items = await navigator.clipboard.read();
        for (const item of items) {
          const imgType = item.types.find((t) => t.startsWith('image/'));
          if (imgType) {
            const blob = await item.getType(imgType);
            const file = new File([blob], `pasted-${Date.now()}.png`, { type: imgType });
            if (dualMode && sourceImage && !dualSecondImage) {
              await handleUploadSecondaryFile(file, true);
            } else {
              await handleUploadPrimaryFile(file, true);
            }
            showToast(lang === 'bn' ? 'ছবি পেস্ট করা হয়েছে' : 'Photo pasted from clipboard');
            return;
          }
        }
      }
      if (onUniversalPaste) {
        const copied = await onUniversalPaste();
        if (copied?.src) {
          const resp = await fetch(copied.src);
          const blob = await resp.blob();
          const file = new File([blob], copied.fileName || `pasted-${Date.now()}.png`, {
            type: blob.type || 'image/png',
          });
          if (dualMode && sourceImage && !dualSecondImage) {
            await handleUploadSecondaryFile(file, true);
          } else {
            await handleUploadPrimaryFile(file, true);
          }
          showToast(lang === 'bn' ? 'কপি করা ছবি পেস্ট হয়েছে' : 'Copied photo pasted');
          return;
        }
      }
      showToast(
        lang === 'bn'
          ? 'ক্লিপবোর্ডে কোনো ছবি পাওয়া যায়নি। Ctrl+V চেপে বা ছবি কপি করে চেষ্টা করুন।'
          : 'No image found in clipboard.'
      );
    } catch {
      if (onUniversalPaste) {
        const copied = await onUniversalPaste();
        if (copied?.src) {
          const resp = await fetch(copied.src);
          const blob = await resp.blob();
          const file = new File([blob], copied.fileName || `pasted-${Date.now()}.png`, {
            type: blob.type || 'image/png',
          });
          if (dualMode && sourceImage && !dualSecondImage) {
            await handleUploadSecondaryFile(file, true);
          } else {
            await handleUploadPrimaryFile(file, true);
          }
          showToast(lang === 'bn' ? 'কপি করা ছবি পেস্ট হয়েছে' : 'Copied photo pasted');
          return;
        }
      }
      showToast(
        lang === 'bn'
          ? 'ক্লিপবোর্ড অনুমতির জন্য Ctrl+V ব্যবহার করুন'
          : 'Press Ctrl+V to paste image'
      );
    }
  };

  const handleCopyActiveImage = async () => {
    const targetUrl = generatedImage || sourceImage;
    if (!targetUrl) return;
    if (onUniversalCopy) {
      await onUniversalCopy(targetUrl, `ai-photo-${photoSize}.png`, true);
      showToast(lang === 'bn' ? 'ছবি কপি করা হয়েছে — যেকোনো স্টুডিওতে পেস্ট করুন' : 'Photo copied — paste in any studio');
      return;
    }
    try {
      const resp = await fetch(targetUrl);
      const blob = await resp.blob();
      if (navigator.clipboard && 'write' in navigator.clipboard && typeof ClipboardItem !== 'undefined') {
        await navigator.clipboard.write([new ClipboardItem({ [blob.type || 'image/png']: blob })]);
        showToast(lang === 'bn' ? 'ছবি কপি করা হয়েছে' : 'Photo copied to clipboard');
      }
    } catch {
      showToast(lang === 'bn' ? 'ছবি কপি করা যায়নি' : 'Could not copy photo');
    }
  };

  // Global keyboard shortcuts inside Photo Editor (Ctrl+U upload, Ctrl+V paste)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'u') {
        e.preventDefault();
        primaryInputRef.current?.click();
      }
    };

    const onPaste = async (e: ClipboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea') return;
      const items = Array.from(e.clipboardData?.items || []);
      const imgItem = items.find((i) => i.type.startsWith('image/'));
      if (imgItem) {
        const file = imgItem.getAsFile();
        if (!file) return;
        e.preventDefault();
        if (dualMode && sourceImage && !dualSecondImage) {
          await handleUploadSecondaryFile(file, true);
        } else {
          await handleUploadPrimaryFile(file, true);
        }
        showToast(lang === 'bn' ? 'ছবি পেস্ট করা হয়েছে' : 'Photo pasted');
        return;
      }
      if (onUniversalPaste && hasCopiedImage) {
        const copied = await onUniversalPaste();
        if (copied?.src) {
          e.preventDefault();
          const resp = await fetch(copied.src);
          const blob = await resp.blob();
          const file = new File([blob], copied.fileName || `pasted-${Date.now()}.png`, {
            type: blob.type || 'image/png',
          });
          if (dualMode && sourceImage && !dualSecondImage) {
            await handleUploadSecondaryFile(file, true);
          } else {
            await handleUploadPrimaryFile(file, true);
          }
          showToast(lang === 'bn' ? 'কপি করা ছবি পেস্ট হয়েছে' : 'Copied photo pasted');
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('paste', onPaste);
    };
  }, [dualMode, sourceImage, dualSecondImage, lang, hasCopiedImage, onUniversalPaste]);

  const handleResetOptions = () => {
    setPhotoSize('passport');
    setDualMode(false);
    setBgColor('classic-blue');
    setCustomBgHex('#1877F2');
    setOutfitStyle('none');
    setSelectedInstructions(['beautify', 'studio-lighting']);
    setCustomPrompt('');
    setQualityMode('standard');
  };

  const handleToggleInstruction = (id: string) => {
    setSelectedInstructions((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleGenerateAiPhoto = async (forceEngine?: 'free' | 'gemini-pro') => {
    if (!sourceImage) {
      primaryInputRef.current?.click();
      return;
    }
    if (dualMode && !dualSecondImage) {
      setErrorMsg(
        lang === 'bn'
          ? 'ডুয়াল ছবির জন্য দ্বিতীয় ব্যক্তির ছবিটিও আপলোড করুন।'
          : 'Please upload the second person photo for Dual mode.'
      );
      return;
    }

    const activeEngine = forceEngine || engineMode;
    setIsGenerating(true);
    setGenProgressPct(8);
    setGenProgressText(
      lang === 'bn' ? 'এআই ছবি তৈরি শুরু হচ্ছে...' : 'Starting AI photo studio...'
    );
    setErrorMsg(null);

    try {
      let resultUrl = '';
      let usedModel = 'Free AI Studio';

      if (activeEngine === 'free') {
        const freeRes = await runFreeAiPhotoEditor({
          imageDataUrl: sourceImage,
          dualImageDataUrl: dualMode ? dualSecondImage || undefined : undefined,
          photoSize,
          bgColor,
          customBgHex,
          outfitStyle,
          instructions: selectedInstructions,
          onProgress: (u) => {
            setGenProgressPct(u.percent);
            setGenProgressText(lang === 'bn' ? u.labelBn : u.labelEn);
          },
        });
        resultUrl = freeRes.imageDataUrl;
        usedModel = freeRes.modelLabel;
      } else {
        setGenProgressPct(35);
        setGenProgressText(
          lang === 'bn' ? 'Gemini Pro দিয়ে এডিট হচ্ছে...' : 'Processing with Gemini Pro...'
        );
        const resp = await fetch('/api/ai-photo-edit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageDataUrl: sourceImage,
            dualImageDataUrl: dualMode ? dualSecondImage : undefined,
            photoSize,
            bgColor,
            customBgHex,
            outfitStyle,
            instructions: selectedInstructions,
            customPrompt: selectedInstructions.includes('custom') ? customPrompt : '',
            qualityMode,
          }),
        });

        const payload = (await resp.json().catch(() => null)) as {
          imageDataUrl?: string;
          model?: string;
          error?: string;
        } | null;

        if (!resp.ok || !payload?.imageDataUrl) {
          throw new Error(
            payload?.error ||
              (lang === 'bn'
                ? 'ছবি তৈরি করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।'
                : 'Failed to generate edited photo.')
          );
        }
        resultUrl = payload.imageDataUrl;
        usedModel = payload.model || 'gemini-3.1-flash-lite-image';
      }

      setGeneratedImage(resultUrl);
      setViewMode('after');

      const newRecord: AiEditedPhotoRecord = {
        id: `ai-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        createdAt: Date.now(),
        resultDataUrl: resultUrl,
        sourceDataUrl: sourceImage,
        dualSourceDataUrl: dualMode ? dualSecondImage || undefined : undefined,
        photoSize,
        bgColor,
        customBgHex: bgColor === 'custom' ? customBgHex : undefined,
        outfitStyle,
        instructions: selectedInstructions,
        model: usedModel,
      };

      const nextHistory = [newRecord, ...recentHistory].slice(0, 24);
      setRecentHistory(nextHistory);
      void saveAiEditedHistory(nextHistory);
      showToast(lang === 'bn' ? 'এআই ছবি সফলভাবে তৈরি হয়েছে!' : 'AI studio photo ready!');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : lang === 'bn'
          ? 'ছবি তৈরি করতে সমস্যা হয়েছে।'
          : 'Could not generate AI photo.'
      );
    } finally {
      setIsGenerating(false);
      setGenProgressPct(0);
      setGenProgressText('');
    }
  };

  const handleDownloadResult = async (format: 'png' | 'jpeg') => {
    const activeUrl = generatedImage || sourceImage;
    if (!activeUrl) return;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve) => {
      img.onload = () => resolve();
      img.onerror = () => resolve();
      img.src = activeUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || 1000;
    canvas.height = img.naturalHeight || 1200;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (format === 'jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const outUrl = canvas.toDataURL(`image/${format}`, 0.96);
    const a = document.createElement('a');
    a.href = outUrl;
    a.download = `NextStudio_AI_${photoSize}_${Date.now()}.${format === 'jpeg' ? 'jpg' : 'png'}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const visibleOutfits = useMemo(
    () => AI_OUTFIT_OPTIONS.filter((o) => enabledOutfitIds.includes(o.id)),
    [enabledOutfitIds]
  );

  const visibleInstructions = useMemo(
    () => AI_INSTRUCTION_OPTIONS.filter((i) => enabledInstructionIds.includes(i.id)),
    [enabledInstructionIds]
  );

  const activePreviewUrl =
    generatedImage && viewMode === 'before'
      ? sourceImage
      : generatedImage || sourceImage;

  const cropModalSrc =
    cropTarget === 'secondary'
      ? dualSecondImage || ''
      : cropTarget === 'result'
      ? generatedImage || sourceImage || ''
      : sourceImage || '';

  return (
    <div
      className="flex-1 flex flex-col overflow-y-auto bg-[#FAF7F2] dark:bg-[#0B0F19] text-slate-900 dark:text-slate-100"
      onClick={() => setContextMenu(null)}
    >
      {/* Hidden File Inputs */}
      <input
        ref={primaryInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleUploadPrimaryFile(f, true);
          e.target.value = '';
        }}
        className="hidden"
      />
      <input
        ref={secondaryInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleUploadSecondaryFile(f, true);
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Toast Feedback */}
      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold shadow-xl flex items-center gap-2 border border-white/10">
          <Check className="w-4 h-4 text-amber-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Main 3-Column Workstation Grid matching Reference */}
      <div className="w-full max-w-[1620px] mx-auto px-3 sm:px-5 pt-3 sm:pt-4 pb-6 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)_270px] xl:grid-cols-[380px_minmax(0,1fr)_285px] gap-4 items-start">
          {/* LEFT PANEL: Photo Size, Background, Outfit Style, Additional Instructions, Generate CTA */}
          <div className="bg-white dark:bg-[#0f1422] rounded-2xl border border-[#EAE4D8] dark:border-slate-800 shadow-xs p-4 space-y-4">
            {/* 1. ছবির মাপ (Photo Size) */}
            <div>
              <div className="flex items-center justify-between mb-2.5">
                <div className="flex items-center gap-2">
                  <span className="w-1 h-4 rounded-full bg-[#E58D00]" />
                  <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {lang === 'bn' ? 'ছবির মাপ' : 'Photo Size'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={handleResetOptions}
                  title={lang === 'bn' ? 'সেটিংস রিসেট' : 'Reset Settings'}
                  className="p-1.5 rounded-lg text-[#D97706] hover:bg-[#FFF4E0] dark:hover:bg-amber-950/40 transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-5 gap-1.5">
                {AI_PHOTO_SIZE_OPTIONS.map((item) => {
                  const active = photoSize === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectPhotoSize(item.id)}
                      className="flex flex-col items-center gap-1 group cursor-pointer"
                      title={`${lang === 'bn' ? item.labelBn : item.labelEn} (${item.subLabel})`}
                    >
                      <div
                        className={`relative w-full aspect-square rounded-xl border-2 flex items-center justify-center transition ${
                          active
                            ? 'border-[#E58D00] bg-[#FFF8EB] dark:bg-amber-950/30 text-slate-900 dark:text-white shadow-2xs'
                            : 'border-[#E7E0D3] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 group-hover:border-amber-300'
                        }`}
                      >
                        <AiSizePresetIcon id={item.id} active={active} />
                        {active && (
                          <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-[#E58D00] text-white flex items-center justify-center shadow">
                            <Check className="w-2.5 h-2.5" strokeWidth={3} />
                          </span>
                        )}
                      </div>
                      <span
                        className={`text-[11px] font-bold leading-tight text-center ${
                          active ? 'text-amber-600 dark:text-amber-400' : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {lang === 'bn' ? item.labelBn : item.labelEn}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. ব্যাকগ্রাউন্ড (Background) */}
            <div>
              <div className="flex items-center gap-2 mb-2.5">
                <span className="w-1 h-4 rounded-full bg-amber-500" />
                <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  {lang === 'bn' ? 'ব্যাকগ্রাউন্ড' : 'Background'}
                </h3>
              </div>

              <div className="grid grid-cols-9 gap-1.5">
                {AI_BG_COLOR_OPTIONS.map((swatch) => {
                  const active = bgColor === swatch.id;
                  if (swatch.id === 'custom') {
                    return (
                      <label
                        key={swatch.id}
                        title={lang === 'bn' ? swatch.labelBn : swatch.labelEn}
                        className={`relative aspect-square rounded-xl border-2 cursor-pointer flex items-center justify-center transition ${
                          active
                            ? 'border-amber-500 ring-2 ring-amber-200 dark:ring-amber-900'
                            : 'border-slate-200 dark:border-slate-700'
                        }`}
                        style={{
                          background:
                            'linear-gradient(135deg, #6366f1 0%, #7c3aed 55%, #ec4899 100%)',
                        }}
                      >
                        <Palette className="w-4 h-4 text-white drop-shadow" />
                        <span
                          className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white shadow"
                          style={{ backgroundColor: customBgHex }}
                        />
                        <input
                          type="color"
                          value={customBgHex}
                          onChange={(e) => {
                            setCustomBgHex(e.target.value);
                            setBgColor('custom');
                          }}
                          className="sr-only"
                        />
                      </label>
                    );
                  }

                  return (
                    <button
                      key={swatch.id}
                      type="button"
                      onClick={() => setBgColor(swatch.id)}
                      title={lang === 'bn' ? swatch.labelBn : swatch.labelEn}
                      className={`relative aspect-square rounded-xl border-2 flex items-center justify-center cursor-pointer transition ${
                        active
                          ? 'border-amber-500 shadow-xs'
                          : 'border-slate-200 dark:border-slate-700 hover:border-slate-300'
                      }`}
                      style={{
                        backgroundColor:
                          swatch.id === 'none' ? undefined : swatch.hex,
                      }}
                    >
                      {swatch.id === 'none' && (
                        <Ban className="w-4 h-4 text-slate-400" />
                      )}
                      {active && (
                        <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-amber-500 text-white flex items-center justify-center shadow">
                          <Check className="w-2.5 h-2.5" strokeWidth={3} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. পোশাক স্টাইল (Outfit Style) */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <span className="w-1 h-4 rounded-full bg-amber-500" />
                  <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    {lang === 'bn' ? 'পোশাক স্টাইল' : 'Outfit Style'}
                  </h3>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-mono tabular-nums text-slate-400">
                    {enabledOutfitIds.length}/{AI_OUTFIT_OPTIONS.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowOutfitSettings((v) => !v)}
                    className={`p-1 rounded-lg transition cursor-pointer ${
                      showOutfitSettings
                        ? 'bg-amber-500 text-white'
                        : 'bg-amber-50 dark:bg-amber-950/50 text-amber-600 hover:bg-amber-100'
                    }`}
                    title={lang === 'bn' ? 'পোশাক তালিকা সাজান' : 'Customize Outfits'}
                  >
                    <Settings className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {showOutfitSettings && (
                <div className="mb-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    <span>{lang === 'bn' ? 'দৃশ্যমান পোশাক নির্বাচন করুন' : 'Visible Outfit Styles'}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setEnabledOutfitIds(
                          enabledOutfitIds.length === AI_OUTFIT_OPTIONS.length
                            ? AI_OUTFIT_OPTIONS.filter((o) => o.defaultEnabled).map((o) => o.id)
                            : AI_OUTFIT_OPTIONS.map((o) => o.id)
                        )
                      }
                      className="text-amber-600 hover:underline cursor-pointer"
                    >
                      {enabledOutfitIds.length === AI_OUTFIT_OPTIONS.length
                        ? lang === 'bn'
                          ? 'ডিফল্ট'
                          : 'Defaults'
                        : lang === 'bn'
                        ? 'সব দেখান'
                        : 'Show All'}
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {AI_OUTFIT_OPTIONS.map((o) => {
                      const on = enabledOutfitIds.includes(o.id);
                      return (
                        <button
                          key={o.id}
                          type="button"
                          onClick={() => {
                            if (o.id === 'none') return;
                            setEnabledOutfitIds((prev) =>
                              prev.includes(o.id)
                                ? prev.filter((x) => x !== o.id)
                                : [...prev, o.id]
                            );
                          }}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border cursor-pointer ${
                            on
                              ? 'bg-amber-500/15 border-amber-500 text-amber-700 dark:text-amber-300'
                              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-400'
                          }`}
                        >
                          {lang === 'bn' ? o.labelBn : o.labelEn}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-5 sm:grid-cols-6 lg:grid-cols-5 xl:grid-cols-6 gap-1.5">
                {visibleOutfits.map((outfit) => {
                  const active = outfitStyle === outfit.id;
                  return (
                    <button
                      key={outfit.id}
                      type="button"
                      onClick={() => setOutfitStyle(outfit.id)}
                      title={lang === 'bn' ? outfit.labelBn : outfit.labelEn}
                      className={`relative aspect-square rounded-xl border-2 flex items-center justify-center p-1 cursor-pointer transition ${
                        active
                          ? 'border-amber-500 bg-amber-50/60 dark:bg-amber-950/30 shadow-xs'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-slate-300'
                      }`}
                    >
                      {outfit.renderSvg()}
                      {active && (
                        <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-amber-500 text-white flex items-center justify-center shadow">
                          <Check className="w-2.5 h-2.5" strokeWidth={3} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              {outfitStyle !== 'none' && (
                <div className="mt-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                  {lang === 'bn' ? 'নির্বাচিত পোশাক:' : 'Selected Outfit:'}{' '}
                  {lang === 'bn'
                    ? AI_OUTFIT_OPTIONS.find((o) => o.id === outfitStyle)?.labelBn
                    : AI_OUTFIT_OPTIONS.find((o) => o.id === outfitStyle)?.labelEn}
                </div>
              )}
            </div>

            {/* 4. অতিরিক্ত নির্দেশনা (Additional Instructions) */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <span className="w-1 h-4 rounded-full bg-amber-500" />
                  <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100">
                    {lang === 'bn' ? 'অতিরিক্ত নির্দেশনা' : 'Additional Instructions'}
                  </h3>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-mono tabular-nums text-slate-400">
                    {selectedInstructions.length}/{visibleInstructions.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowInstructionSettings((v) => !v)}
                    className={`p-1 rounded-lg transition cursor-pointer ${
                      showInstructionSettings
                        ? 'bg-amber-500 text-white'
                        : 'bg-amber-50 dark:bg-amber-950/50 text-amber-600 hover:bg-amber-100'
                    }`}
                    title={lang === 'bn' ? 'নির্দেশনা কাস্টমাইজ করুন' : 'Customize Instructions'}
                  >
                    <Settings className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {showInstructionSettings && (
                <div className="mb-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                    {lang === 'bn' ? 'দ্রুত বাছাই:' : 'Quick Toggle:'}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedInstructions([])}
                      className="text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer font-semibold"
                    >
                      {lang === 'bn' ? 'সব বাদ দিন' : 'Clear All'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedInstructions(['beautify', 'studio-lighting'])}
                      className="text-amber-600 hover:underline cursor-pointer font-semibold"
                    >
                      {lang === 'bn' ? 'স্ট্যান্ডার্ড' : 'Defaults'}
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-5 sm:grid-cols-6 lg:grid-cols-5 xl:grid-cols-6 gap-1.5">
                {visibleInstructions.map((inst) => {
                  const active = selectedInstructions.includes(inst.id);
                  return (
                    <button
                      key={inst.id}
                      type="button"
                      onClick={() => handleToggleInstruction(inst.id)}
                      className="flex flex-col items-center gap-1 cursor-pointer group"
                      title={lang === 'bn' ? inst.labelBn : inst.labelEn}
                    >
                      <div
                        className={`relative w-full aspect-square rounded-xl border-2 flex items-center justify-center transition ${
                          active
                            ? 'border-[#E58D00] bg-[#FFF8EB] dark:bg-amber-950/30 text-slate-900 dark:text-white'
                            : 'border-[#E7E0D3] dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 group-hover:border-amber-300'
                        }`}
                      >
                        <AiInstructionLineIcon id={inst.id} active={active} />
                        {active && (
                          <span className="absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full bg-[#E58D00] text-white flex items-center justify-center shadow">
                            <Check className="w-2.5 h-2.5" strokeWidth={3} />
                          </span>
                        )}
                      </div>
                      <span
                        className={`text-[10px] leading-tight text-center font-semibold line-clamp-2 ${
                          active ? 'text-[#D97706] dark:text-amber-400' : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {lang === 'bn' ? inst.labelBn : inst.labelEn}
                      </span>
                    </button>
                  );
                })}
              </div>

              {selectedInstructions.includes('custom') && (
                <div className="mt-2.5">
                  <textarea
                    rows={2}
                    value={customPrompt}
                    onChange={(e) => setCustomPrompt(e.target.value)}
                    placeholder={
                      lang === 'bn'
                        ? 'যেমন: কালো চশমা সরান, কোট ঠিক করুন...'
                        : 'e.g. Remove glasses glare, add subtle smile...'
                    }
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
              )}
            </div>

            {/* AI Engine Selector (Free Studio AI Default vs Optional Gemini Pro) */}
            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-500 dark:text-slate-400">
                  {lang === 'bn' ? 'এআই ইঞ্জিন' : 'AI Engine'}
                </span>
                <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 gap-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setEngineMode('free');
                      setErrorMsg(null);
                    }}
                    className={`px-2.5 py-1 rounded-md font-bold cursor-pointer transition whitespace-nowrap ${
                      engineMode === 'free'
                        ? 'bg-emerald-600 text-white shadow-2xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {lang === 'bn' ? 'ফ্রি এআই' : 'Free AI'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEngineMode('gemini-pro');
                      setErrorMsg(null);
                    }}
                    className={`px-2.5 py-1 rounded-md font-bold cursor-pointer transition whitespace-nowrap ${
                      engineMode === 'gemini-pro'
                        ? 'bg-amber-500 text-white shadow-2xs'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {lang === 'bn' ? 'Gemini Pro' : 'Gemini Pro'}
                  </button>
                </div>
              </div>

              {engineMode === 'gemini-pro' && (
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-500 dark:text-slate-400">
                    {lang === 'bn' ? 'আউটপুট কোয়ালিটি' : 'Output Quality'}
                  </span>
                  <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 gap-0.5">
                    <button
                      type="button"
                      onClick={() => setQualityMode('standard')}
                      className={`px-2.5 py-1 rounded-md font-bold cursor-pointer transition whitespace-nowrap ${
                        qualityMode === 'standard'
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-2xs'
                          : 'text-slate-500'
                      }`}
                    >
                      {lang === 'bn' ? 'দ্রুত স্টুডিও' : 'Fast Studio'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setQualityMode('hd')}
                      className={`px-2.5 py-1 rounded-md font-bold cursor-pointer transition whitespace-nowrap ${
                        qualityMode === 'hd'
                          ? 'bg-amber-500 text-white shadow-2xs'
                          : 'text-slate-500'
                      }`}
                    >
                      {lang === 'bn' ? '২K আল্ট্রা HD' : '2K Ultra HD'}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Primary CTA Button ("ফটো এডিট করুন") */}
            <button
              type="button"
              disabled={isGenerating}
              onClick={() => void handleGenerateAiPhoto()}
              className={`w-full py-3 px-4 rounded-xl font-bold text-sm text-white flex items-center justify-center gap-2 transition cursor-pointer shadow-sm disabled:opacity-65 ${
                sourceImage
                  ? 'bg-[#E58D00] hover:bg-[#D17D00] shadow-amber-500/25'
                  : 'bg-[#E7BE74] hover:bg-[#DFAD52] text-white'
              }`}
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>
                    {genProgressText ||
                      (lang === 'bn' ? 'এআই ছবি তৈরি করছে...' : 'Generating AI Portrait...')}
                  </span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>{lang === 'bn' ? 'ফটো এডিট করুন' : 'Generate AI Photo'}</span>
                </>
              )}
            </button>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 text-xs space-y-2">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="flex-1 break-words">{errorMsg}</div>
                  <button
                    type="button"
                    onClick={() => setErrorMsg(null)}
                    className="text-red-500 hover:text-red-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                {engineMode === 'gemini-pro' && (
                  <button
                    type="button"
                    onClick={() => {
                      setEngineMode('free');
                      setErrorMsg(null);
                      void handleGenerateAiPhoto('free');
                    }}
                    className="w-full py-1.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer transition"
                  >
                    {lang === 'bn'
                      ? 'ফ্রি এআই দিয়ে তৈরি করুন (কোনো কী ছাড়া)'
                      : 'Generate Now with Free AI'}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* CENTER DARK STAGE: Upload Dropzone / Dual Mode / Cropped Portrait / Before-After Result */}
          <div
            onContextMenu={(e) => {
              e.preventDefault();
              setContextMenu({ x: e.clientX, y: e.clientY });
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragOver(true);
            }}
            onDragLeave={() => setIsDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragOver(false);
              const files = Array.from(e.dataTransfer.files || []).filter((f) =>
                f.type.startsWith('image/')
              );
              if (files.length === 0) return;
              if (dualMode && files.length >= 2) {
                void handleUploadPrimaryFile(files[0], false);
                void handleUploadSecondaryFile(files[1], false);
              } else if (dualMode && sourceImage && !dualSecondImage) {
                void handleUploadSecondaryFile(files[0], true);
              } else {
                void handleUploadPrimaryFile(files[0], true);
              }
            }}
            className={`relative bg-[#F4EFE6] dark:bg-[#0F1422] rounded-2xl border-2 transition min-h-[540px] lg:min-h-[650px] p-4 sm:p-6 flex flex-col items-center justify-between overflow-hidden ${
              isDragOver
                ? 'border-amber-500 ring-4 ring-amber-400/20'
                : 'border-[#E6DFD3] dark:border-slate-800'
            }`}
          >
            {/* Top Status / Before-After Switcher when AI image is ready */}
            <div className="w-full flex items-center justify-between gap-2 min-h-[32px] z-10">
              {generatedImage ? (
                <div className="inline-flex rounded-xl bg-white dark:bg-slate-900/90 border border-[#E6DFD3] dark:border-white/10 p-1 gap-1 shadow-2xs">
                  {(
                    [
                      { id: 'after' as const, bn: 'এআই রেজাল্ট', en: 'AI Result' },
                      { id: 'before' as const, bn: 'আগের ছবি', en: 'Original' },
                      { id: 'split' as const, bn: 'তুলনা', en: 'Split' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setViewMode(tab.id)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition whitespace-nowrap ${
                        viewMode === tab.id
                          ? 'bg-amber-500 text-white'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {lang === 'bn' ? tab.bn : tab.en}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  {lang === 'bn'
                    ? `${activeSizeOption.labelBn} (${activeSizeOption.subLabel})`
                    : `${activeSizeOption.labelEn} (${activeSizeOption.subLabel})`}
                </div>
              )}

              {(sourceImage || dualSecondImage) && (
                <button
                  type="button"
                  onClick={() => {
                    setSourceImage(null);
                    setDualSecondImage(null);
                    setGeneratedImage(null);
                    setErrorMsg(null);
                  }}
                  className="w-8 h-8 rounded-lg bg-red-600 hover:bg-red-700 text-white flex items-center justify-center shadow cursor-pointer transition"
                  title={lang === 'bn' ? 'ছবি সরান' : 'Clear Photo'}
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Center Viewport */}
            <div className="flex-1 w-full flex items-center justify-center py-3">
              {dualMode && !generatedImage ? (
                <div className="w-full max-w-2xl grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Left Person Slot */}
                  <div className="relative rounded-2xl border-2 border-dashed border-[#D8CEBE] dark:border-slate-600/80 bg-white/80 dark:bg-slate-900/60 p-4 flex flex-col items-center justify-center min-h-[340px]">
                    {sourceImage ? (
                      <>
                        <img
                          src={sourceImage}
                          alt="Person 1"
                          className="max-h-[320px] w-auto object-contain rounded-xl bg-white"
                        />
                        <div className="mt-3 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setCropTarget('primary')}
                            className="px-3 py-1.5 rounded-lg bg-[#FAF7F2] dark:bg-white/10 hover:bg-amber-50 dark:hover:bg-white/20 border border-[#E6DFD3] dark:border-transparent text-slate-800 dark:text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <Crop className="w-3.5 h-3.5" />
                            <span>{lang === 'bn' ? 'ক্রপ' : 'Crop'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => primaryInputRef.current?.click()}
                            className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold cursor-pointer"
                          >
                            {lang === 'bn' ? 'বদলান' : 'Change'}
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="text-center space-y-3">
                        <div className="w-12 h-12 rounded-full bg-[#FAF7F2] dark:bg-slate-800 border border-[#E6DFD3] dark:border-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center mx-auto">
                          <User className="w-6 h-6" />
                        </div>
                        <p className="text-sm font-bold text-slate-900 dark:text-white">
                          {lang === 'bn' ? 'প্রথম ব্যক্তির ছবি (বাম)' : 'First Person (Left)'}
                        </p>
                        <button
                          type="button"
                          onClick={() => primaryInputRef.current?.click()}
                          className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>{lang === 'bn' ? 'ছবি আপলোড করুন' : 'Upload Photo 1'}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Right Person Slot */}
                  <div className="relative rounded-2xl border-2 border-dashed border-[#D8CEBE] dark:border-slate-600/80 bg-white/80 dark:bg-slate-900/60 p-4 flex flex-col items-center justify-center min-h-[340px]">
                    {dualSecondImage ? (
                      <>
                        <img
                          src={dualSecondImage}
                          alt="Person 2"
                          className="max-h-[320px] w-auto object-contain rounded-xl bg-white"
                        />
                        <div className="mt-3 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setCropTarget('secondary')}
                            className="px-3 py-1.5 rounded-lg bg-[#FAF7F2] dark:bg-white/10 hover:bg-amber-50 dark:hover:bg-white/20 border border-[#E6DFD3] dark:border-transparent text-slate-800 dark:text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <Crop className="w-3.5 h-3.5" />
                            <span>{lang === 'bn' ? 'ক্রপ' : 'Crop'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => secondaryInputRef.current?.click()}
                            className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold cursor-pointer"
                          >
                            {lang === 'bn' ? 'বদলান' : 'Change'}
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="text-center space-y-3">
                        <div className="w-12 h-12 rounded-full bg-[#FAF7F2] dark:bg-slate-800 border border-[#E6DFD3] dark:border-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center mx-auto">
                          <User className="w-6 h-6" />
                        </div>
                        <p className="text-sm font-bold text-slate-900 dark:text-white">
                          {lang === 'bn' ? 'দ্বিতীয় ব্যক্তির ছবি (ডান)' : 'Second Person (Right)'}
                        </p>
                        <button
                          type="button"
                          onClick={() => secondaryInputRef.current?.click()}
                          className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>{lang === 'bn' ? 'ছবি আপলোড করুন' : 'Upload Photo 2'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ) : activePreviewUrl ? (
                <div className="relative flex flex-col items-center justify-center max-w-full">
                  <div className="relative bg-white p-2 rounded-xl shadow-2xl overflow-hidden max-h-[500px] flex items-center justify-center">
                    {generatedImage && viewMode === 'split' && sourceImage ? (
                      <div className="relative max-h-[470px] overflow-hidden select-none">
                        <img
                          src={generatedImage}
                          alt="AI Result"
                          className="max-h-[470px] w-auto object-contain block"
                        />
                        <div
                          className="absolute inset-0 overflow-hidden"
                          style={{ clipPath: `inset(0 ${100 - splitPos}% 0 0)` }}
                        >
                          <img
                            src={sourceImage}
                            alt="Original"
                            className="max-h-[470px] w-auto object-contain block"
                          />
                        </div>
                        <div
                          className="absolute inset-y-0 w-0.5 bg-amber-400 shadow"
                          style={{ left: `${splitPos}%` }}
                        />
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={splitPos}
                          onChange={(e) => setSplitPos(Number(e.target.value))}
                          className="absolute inset-x-0 bottom-2 mx-auto w-48 accent-amber-500 cursor-ew-resize"
                        />
                      </div>
                    ) : (
                      <img
                        src={activePreviewUrl}
                        alt="Studio Portrait"
                        className="max-h-[475px] w-auto object-contain rounded-lg"
                      />
                    )}

                    {isGenerating && (
                      <div className="absolute inset-0 bg-slate-950/75 backdrop-blur-xs flex flex-col items-center justify-center gap-3 text-white p-6 text-center">
                        <Loader2 className="w-9 h-9 animate-spin text-amber-400" />
                        <p className="text-sm font-bold">
                          {genProgressText ||
                            (lang === 'bn'
                              ? 'এআই স্টুডিও কোয়ালিটি ছবি তৈরি করছে...'
                              : 'Crafting studio-grade portrait...')}
                        </p>
                        {genProgressPct > 0 && (
                          <div className="w-48 h-1.5 rounded-full bg-white/20 overflow-hidden">
                            <div
                              className="h-full bg-amber-400 transition-all duration-200"
                              style={{ width: `${Math.min(100, genProgressPct)}%` }}
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                /* Empty Upload Box — Theme-Matched Light/Dark */
                <div
                  onClick={() => primaryInputRef.current?.click()}
                  className="w-full max-w-[440px] min-h-[460px] rounded-2xl border-2 border-dashed border-[#D8CEBE] dark:border-slate-600/80 hover:border-amber-500 dark:hover:border-amber-400/70 bg-white/85 dark:bg-slate-900/35 flex flex-col items-center justify-center gap-3 p-6 text-center cursor-pointer transition shadow-xs dark:shadow-none"
                >
                  <div className="w-12 h-12 rounded-full bg-[#FAF7F2] dark:bg-slate-800/90 border border-[#E6DFD3] dark:border-slate-700 text-slate-600 dark:text-slate-300 flex items-center justify-center">
                    <ImageIcon className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-base font-bold text-slate-900 dark:text-white">
                      {lang === 'bn' ? 'একটি ছবি আপলোড করুন' : 'Upload a Portrait Photo'}
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {lang === 'bn'
                        ? `ক্লিক করুন, ড্র্যাগ ও ড্রপ অথবা পেস্ট (Ctrl+V) করুন (${activeSizeOption.subLabel})`
                        : `Click, drag & drop, or paste (Ctrl+V) (${activeSizeOption.subLabel})`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      primaryInputRef.current?.click();
                    }}
                    className="mt-1 px-5 py-2.5 rounded-xl bg-[#E58D00] hover:bg-[#D17D00] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-sm cursor-pointer transition"
                  >
                    <Upload className="w-4 h-4" />
                    <span>{lang === 'bn' ? 'ছবি আপলোড করুন' : 'Upload Photo'}</span>
                  </button>
                  <span className="px-2.5 py-1 rounded-md border border-[#E6DFD3] dark:border-slate-700 bg-[#FAF7F2] dark:bg-slate-900 text-[11px] font-mono text-slate-600 dark:text-slate-300">
                    Ctrl+U
                  </span>
                </div>
              )}
            </div>

            {/* Bottom Dual Toggle Button */}
            <div className="z-10 pt-2">
              <button
                type="button"
                onClick={handleToggleDualMode}
                className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 border cursor-pointer transition ${
                  dualMode
                    ? 'bg-[#E58D00] text-white border-amber-500 shadow-sm'
                    : 'bg-white dark:bg-slate-800/90 hover:bg-amber-50 dark:hover:bg-slate-700 text-[#B45309] dark:text-amber-400 border-[#E6DFD3] dark:border-slate-700'
                }`}
              >
                <Users className="w-4 h-4" />
                <span>
                  {dualMode
                    ? lang === 'bn'
                      ? 'সিঙ্গেল ছবিতে ফিরুন'
                      : 'Switch to Single Photo'
                    : lang === 'bn'
                    ? 'ডুয়াল ছবি তৈরি করুন'
                    : 'Create Dual Couple Photo'}
                </span>
              </button>
            </div>
          </div>

          {/* RIGHT SIDEBAR: ছবির অ্যাকশন (Photo Actions + Send to Passport / Print Sheet) */}
          <div className="space-y-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs p-4 space-y-2.5">
              <div className="flex items-center gap-2 mb-1">
                <span className="w-1 h-4 rounded-full bg-amber-500" />
                <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  {lang === 'bn' ? 'ছবির অ্যাকশন' : 'Photo Actions'}
                </h3>
              </div>

              <button
                type="button"
                disabled={!sourceImage && !generatedImage}
                onClick={() =>
                  setCropTarget(generatedImage ? 'result' : 'primary')
                }
                className="w-full py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-2.5 cursor-pointer disabled:opacity-45 transition"
              >
                <Crop className="w-4 h-4 text-slate-600 dark:text-slate-300 shrink-0" />
                <span>{lang === 'bn' ? 'ক্রপ করুন' : 'Crop & Rotate'}</span>
              </button>

              <button
                type="button"
                onClick={() => primaryInputRef.current?.click()}
                className="w-full py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-2.5 cursor-pointer transition"
              >
                <Upload className="w-4 h-4 text-slate-600 dark:text-slate-300 shrink-0" />
                <span>
                  {sourceImage
                    ? lang === 'bn'
                      ? 'ছবি বদলান'
                      : 'Change Photo'
                    : lang === 'bn'
                    ? 'ছবি আপলোড করুন'
                    : 'Upload Photo'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => void handlePasteFromClipboard()}
                className="w-full py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-2.5 cursor-pointer transition"
              >
                <ClipboardPaste className="w-4 h-4 text-slate-600 dark:text-slate-300 shrink-0" />
                <span>{lang === 'bn' ? 'ক্লিপবোর্ড থেকে পেস্ট' : 'Paste from Clipboard'}</span>
              </button>

              {(generatedImage || sourceImage) && (
                <>
                  <button
                    type="button"
                    onClick={() => void handleCopyActiveImage()}
                    className="w-full py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-2.5 cursor-pointer transition"
                  >
                    <Copy className="w-4 h-4 text-slate-600 dark:text-slate-300 shrink-0" />
                    <span>{lang === 'bn' ? 'ছবি কপি করুন' : 'Copy Photo'}</span>
                  </button>

                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleDownloadResult('png')}
                      className="py-2 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer transition"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>PNG</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDownloadResult('jpeg')}
                      className="py-2 px-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer transition"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>JPG</span>
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Direct Print Sheet Transfer Card matching Reference (Amber + Black + White) */}
            <div className="bg-white dark:bg-[#0f1422] rounded-2xl border border-[#EAE4D8] dark:border-slate-800 shadow-xs p-4 space-y-3">
              <div className="flex items-center gap-2">
                <span className="w-1 h-4 rounded-full bg-[#111827] dark:bg-amber-400" />
                <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  {lang === 'bn' ? 'প্রিন্ট শীটে পাঠান' : 'Send to Print Sheet'}
                </h3>
              </div>

              <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                {lang === 'bn'
                  ? 'এডিট করা ছবি এক ক্লিকে এ৪ / স্টুডিও প্রিন্ট শীটে সাজিয়ে প্রিন্ট বা PDF করুন।'
                  : 'Place this edited portrait directly onto an A4 or Photo Print sheet in one click.'}
              </p>

              <div className="grid grid-cols-4 gap-1.5">
                {[1, 4, 8, 12].map((count) => (
                  <button
                    key={count}
                    type="button"
                    disabled={!generatedImage && !sourceImage}
                    onClick={() => {
                      const img = generatedImage || sourceImage;
                      if (!img) return;
                      onSendToPassportSheet({
                        imageDataUrl: img,
                        preset: activeSizeOption.passportPreset,
                        copies: count,
                        isCouple: photoSize === 'dual' || dualMode,
                      });
                    }}
                    className="py-2 px-1 rounded-xl border border-[#F4C77B] dark:border-amber-800 bg-[#FFF8EB] dark:bg-amber-950/30 hover:bg-[#E58D00] hover:text-white text-[#B45309] dark:text-amber-300 text-xs font-extrabold font-mono tabular-nums cursor-pointer disabled:opacity-40 transition"
                  >
                    {count}+
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={!generatedImage && !sourceImage}
                onClick={() => {
                  const img = generatedImage || sourceImage;
                  if (!img) return;
                  onSendToPassportSheet({
                    imageDataUrl: img,
                    preset: activeSizeOption.passportPreset,
                    copies: photoSize === 'birth' ? 8 : 5,
                    isCouple: photoSize === 'dual' || dualMode,
                  });
                }}
                className="w-full py-2.5 px-3 rounded-xl bg-[#111827] hover:bg-slate-800 dark:bg-[#E58D00] dark:hover:bg-[#D17D00] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 transition shadow-xs"
              >
                <Printer className="w-3.5 h-3.5 text-amber-400 dark:text-white" />
                <span>{lang === 'bn' ? 'পাসপোর্ট প্রিন্ট শীটে নিন' : 'Open in Passport Sheet'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <div className="grid grid-cols-3 gap-1.5 pt-1">
                {(['2r', '3r', '4r'] as PhotoPrintSizeId[]).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    disabled={!generatedImage && !sourceImage}
                    onClick={() => {
                      const img = generatedImage || sourceImage;
                      if (!img) return;
                      onSendToPhotoPrint({ imageDataUrl: img, sizeId: sz });
                    }}
                    className="py-1.5 px-2 rounded-lg border border-[#E7E0D3] dark:border-slate-700 hover:border-[#E58D00] hover:bg-[#FFF8EB] text-[11px] font-bold uppercase text-slate-800 dark:text-slate-200 cursor-pointer disabled:opacity-40 transition"
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* BOTTOM STRIP: সাম্প্রতিক এডিট করা ছবি (Recently Edited Photos) matching Screenshots 4, 5, 6 */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-xs p-4">
          <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
            <div className="flex items-center gap-2">
              <span className="w-1 h-4 rounded-full bg-amber-500" />
              <h3 className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100">
                {lang === 'bn' ? 'সাম্প্রতিক এডিট করা ছবি' : 'Recently Edited Photos'}
              </h3>
              <span className="text-xs font-mono tabular-nums text-slate-400">
                ({recentHistory.length})
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  historyStripRef.current?.scrollBy({ left: -260, behavior: 'smooth' })
                }
                className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-white flex items-center justify-center cursor-pointer transition"
                aria-label="Scroll left"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  historyStripRef.current?.scrollBy({ left: 260, behavior: 'smooth' })
                }
                className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-white flex items-center justify-center cursor-pointer transition"
                aria-label="Scroll right"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setShowAllGallery(true)}
                className="h-8 px-3 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap"
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'সব ছবি দেখুন' : 'View All Photos'}</span>
              </button>
              {recentHistory.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setRecentHistory([]);
                    void clearAiEditedHistory();
                  }}
                  title={lang === 'bn' ? 'হিস্টোরি মুছুন' : 'Clear History'}
                  className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-red-50 hover:text-red-600 text-slate-500 flex items-center justify-center cursor-pointer transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {recentHistory.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400">
              {lang === 'bn'
                ? 'এআই দিয়ে ছবি এডিট করলে সাম্প্রতিক ছবিগুলো এখানে স্বয়ংক্রিয়ভাবে সংরক্ষিত হবে।'
                : 'Your AI-edited studio portraits will appear here automatically.'}
            </div>
          ) : (
            <div
              ref={historyStripRef}
              className="flex items-center gap-3 overflow-x-auto pb-1 no-scrollbar"
            >
              {recentHistory.map((item) => (
                <div
                  key={item.id}
                  className="group relative shrink-0 w-24 sm:w-28 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 overflow-hidden shadow-2xs hover:border-amber-500 transition"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSourceImage(item.sourceDataUrl);
                      setDualSecondImage(item.dualSourceDataUrl || null);
                      setGeneratedImage(item.resultDataUrl);
                      setPhotoSize(item.photoSize);
                      setBgColor(item.bgColor);
                      if (item.customBgHex) setCustomBgHex(item.customBgHex);
                      setOutfitStyle(item.outfitStyle);
                      setViewMode('after');
                    }}
                    className="w-full h-28 sm:h-32 block cursor-pointer"
                  >
                    <img
                      src={item.resultDataUrl}
                      alt=""
                      className="w-full h-full object-cover"
                    />
                  </button>
                  <div className="px-1.5 py-1 flex items-center justify-between bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800 text-[10px]">
                    <span className="font-bold text-slate-600 dark:text-slate-300 truncate">
                      {lang === 'bn'
                        ? AI_PHOTO_SIZE_OPTIONS.find((s) => s.id === item.photoSize)?.labelBn || 'পাসপোর্ট'
                        : AI_PHOTO_SIZE_OPTIONS.find((s) => s.id === item.photoSize)?.labelEn || 'Passport'}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onSendToPassportSheet({
                          imageDataUrl: item.resultDataUrl,
                          preset:
                            AI_PHOTO_SIZE_OPTIONS.find((s) => s.id === item.photoSize)
                              ?.passportPreset || 'bd-passport',
                          copies: 4,
                          isCouple: item.photoSize === 'dual',
                        })
                      }
                      title={lang === 'bn' ? 'প্রিন্ট শীটে নিন' : 'Send to Print Sheet'}
                      className="p-1 rounded bg-[#FFF4E0] dark:bg-amber-950/60 text-[#D97706] dark:text-amber-300 hover:bg-[#E58D00] hover:text-white cursor-pointer"
                    >
                      <Printer className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right-Click Context Menu on Canvas */}
      {contextMenu && (
        <div
          className="fixed z-50 w-52 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl py-1.5 text-xs text-slate-800 dark:text-slate-100"
          style={{
            left: Math.min(contextMenu.x, window.innerWidth - 220),
            top: Math.min(contextMenu.y, window.innerHeight - 210),
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => {
              setContextMenu(null);
              void handlePasteFromClipboard();
            }}
            className="w-full text-left px-3.5 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer font-semibold"
          >
            <ClipboardPaste className="w-3.5 h-3.5 text-amber-500" />
            <span>{lang === 'bn' ? 'ছবি পেস্ট করুন (Ctrl+V)' : 'Paste Image (Ctrl+V)'}</span>
          </button>
          <button
            type="button"
            disabled={!sourceImage && !generatedImage}
            onClick={() => {
              setContextMenu(null);
              void handleCopyActiveImage();
            }}
            className="w-full text-left px-3.5 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer disabled:opacity-40"
          >
            <Copy className="w-3.5 h-3.5 text-slate-500" />
            <span>{lang === 'bn' ? 'ছবি কপি করুন' : 'Copy Photo'}</span>
          </button>
          <button
            type="button"
            disabled={!sourceImage && !generatedImage}
            onClick={() => {
              setContextMenu(null);
              setCropTarget(generatedImage ? 'result' : 'primary');
            }}
            className="w-full text-left px-3.5 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer disabled:opacity-40"
          >
            <Crop className="w-3.5 h-3.5 text-slate-500" />
            <span>{lang === 'bn' ? 'ক্রপ ও ঘোরান' : 'Crop & Rotate'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setContextMenu(null);
              primaryInputRef.current?.click();
            }}
            className="w-full text-left px-3.5 py-2 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-2.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-slate-500" />
            <span>{lang === 'bn' ? 'নতুন ছবি আপলোড' : 'Upload Photo'}</span>
          </button>
          <div className="h-px bg-slate-200 dark:bg-slate-700 my-1" />
          <button
            type="button"
            disabled={!sourceImage}
            onClick={() => {
              setContextMenu(null);
              setSourceImage(null);
              setDualSecondImage(null);
              setGeneratedImage(null);
            }}
            className="w-full text-left px-3.5 py-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center gap-2.5 cursor-pointer disabled:opacity-40"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'ক্যানভাস খালি করুন' : 'Clear Canvas'}</span>
          </button>
        </div>
      )}

      {/* Full History Gallery Modal ("সব ছবি দেখুন") */}
      {showAllGallery && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-4xl max-h-[85vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {lang === 'bn' ? 'সব এডিট করা ছবি' : 'All Edited Studio Photos'} ({recentHistory.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowAllGallery(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {recentHistory.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-50 dark:bg-slate-800 flex flex-col"
                >
                  <img
                    src={item.resultDataUrl}
                    alt=""
                    className="w-full h-44 object-cover cursor-pointer"
                    onClick={() => {
                      setSourceImage(item.sourceDataUrl);
                      setDualSecondImage(item.dualSourceDataUrl || null);
                      setGeneratedImage(item.resultDataUrl);
                      setPhotoSize(item.photoSize);
                      setShowAllGallery(false);
                    }}
                  />
                  <div className="p-2 flex items-center justify-between gap-1 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => {
                        onSendToPassportSheet({
                          imageDataUrl: item.resultDataUrl,
                          preset:
                            AI_PHOTO_SIZE_OPTIONS.find((s) => s.id === item.photoSize)
                              ?.passportPreset || 'bd-passport',
                          copies: 4,
                          isCouple: item.photoSize === 'dual',
                        });
                        setShowAllGallery(false);
                      }}
                      className="flex-1 py-1 px-2 rounded-lg bg-[#E58D00] hover:bg-[#D17D00] text-white text-[11px] font-bold cursor-pointer"
                    >
                      {lang === 'bn' ? 'প্রিন্ট শীট (৪+)' : 'Print (4+)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const filtered = recentHistory.filter((x) => x.id !== item.id);
                        setRecentHistory(filtered);
                        void saveAiEditedHistory(filtered);
                      }}
                      className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Crop & Rotate & Mirror Modal */}
      <AiPhotoCropModal
        isOpen={cropTarget !== null && Boolean(cropModalSrc)}
        imageSrc={cropModalSrc}
        aspectRatio={activeSizeOption.aspectRatio}
        lang={lang}
        onClose={() => setCropTarget(null)}
        onApply={(croppedUrl) => {
          if (cropTarget === 'secondary') {
            setDualSecondImage(croppedUrl);
          } else if (cropTarget === 'result') {
            setGeneratedImage(croppedUrl);
          } else {
            setSourceImage(croppedUrl);
          }
          setCropTarget(null);
        }}
      />
    </div>
  );
};
