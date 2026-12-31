import React, { useEffect, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Eraser,
  Eye,
  FileText,
  Maximize2,
  Plus,
  Printer,
  RefreshCw,
  RotateCw,
  ScanLine,
  ShieldCheck,
  SlidersHorizontal,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { DocumentScannerTool } from '../ToolsStudio/DocumentScannerTool';
import { WatermarkRemoveTool } from '../ToolsStudio/WatermarkRemoveTool';
import {
  MudronColorMode,
  MudronPaperSize,
  MudronPaymentMethod,
  MudronPricingConfig,
  MudronPrintOrder,
  MudronSideMode,
} from '../../types/mudron';
import { calculateMudronPrice, formatBytes, formatCurrency, toBnNumber } from '../../utils/mudronUtils';
import {
  createLocalMudronOrder,
  getLocalPublicShop,
  mudronFetchJson,
} from '../../utils/mudronLocalStore';

interface PublicShopInfo {
  shopName: string;
  shopSlug: string;
  address: string;
  phone: string;
  autoPrint: boolean;
  allowCash: boolean;
  allowBkash: boolean;
  bkashNumber: string;
  bkashType: 'personal' | 'merchant';
  allowNagad: boolean;
  nagadNumber: string;
  pricing: MudronPricingConfig;
  onlinePrinterCount: number;
}

interface SelectedUploadItem {
  id: string;
  file: File;
  isPdf: boolean;
  pageCount: number;
  previewUrl: string;
  rotation: number; // 0 | 90 | 180 | 270
}

type ImageFitMode = 'contain' | 'cover' | 'stretch';
type ImageOrientation = 'portrait' | 'landscape';
type ImageDpi = 150 | 200 | 300;

interface ImageLayoutSettings {
  fitMode: ImageFitMode;
  orientation: ImageOrientation;
  marginMm: number;
  dpi: ImageDpi;
}

// Standard PDF dimensions in mm and points (72 pt = 1 in, 25.4 mm = 1 in)
const PAPER_MM: Record<MudronPaperSize, [number, number]> = {
  A4: [210, 297],
  Legal: [215.9, 355.6],
  A3: [297, 420],
};

const MM_TO_PT = 72 / 25.4;

function isPdfFileCheck(f: File): boolean {
  return f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf');
}

async function compressImageFast(input: File): Promise<File> {
  const lowerName = input.name.toLowerCase();
  const isImage =
    input.type.startsWith('image/') ||
    /\.(jpe?g|png|webp|bmp|gif|heic|avif)$/i.test(lowerName);
  if (!isImage) return input;
  const mustConvert =
    input.type === 'image/webp' ||
    lowerName.endsWith('.webp') ||
    input.type === 'image/avif' ||
    lowerName.endsWith('.avif') ||
    input.type === 'image/heic' ||
    lowerName.endsWith('.heic');
  if (!mustConvert && input.size <= 1_400_000) return input;

  return new Promise((resolve) => {
    const img = new Image();
    const objUrl = URL.createObjectURL(input);
    img.onload = () => {
      try {
        const maxSide = 2200;
        const ratio = Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * ratio));
        canvas.height = Math.max(1, Math.round(img.height * ratio));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objUrl);
          resolve(input);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objUrl);
            if (!blob) {
              resolve(input);
              return;
            }
            const baseName = input.name.replace(/\.[^.]+$/, '') || 'photo';
            resolve(new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' }));
          },
          'image/jpeg',
          0.86
        );
      } catch {
        URL.revokeObjectURL(objUrl);
        resolve(input);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      resolve(input);
    };
    img.src = objUrl;
  });
}

async function renderImageToPaperJpeg(
  item: SelectedUploadItem,
  paperSize: MudronPaperSize,
  layout: ImageLayoutSettings,
  colorMode: MudronColorMode
): Promise<{ bytes: Uint8Array; pageWpt: number; pageHpt: number }> {
  const [baseWmm, baseHmm] = PAPER_MM[paperSize] || PAPER_MM.A4;
  const isLand = layout.orientation === 'landscape';
  const pageWmm = isLand ? baseHmm : baseWmm;
  const pageHmm = isLand ? baseWmm : baseHmm;

  const pageWpt = pageWmm * MM_TO_PT;
  const pageHpt = pageHmm * MM_TO_PT;

  // Render exact DPI canvas (capped safely for mobile RAM & blazing upload speed)
  const effectiveDpi = Math.min(layout.dpi, 220);
  const pxPerMm = effectiveDpi / 25.4;
  const canvasW = Math.max(400, Math.round(pageWmm * pxPerMm));
  const canvasH = Math.max(400, Math.round(pageHmm * pxPerMm));

  const marginPx = Math.max(0, Math.min(layout.marginMm, 30)) * pxPerMm;
  const boxX = marginPx;
  const boxY = marginPx;
  const boxW = Math.max(20, canvasW - marginPx * 2);
  const boxH = Math.max(20, canvasH - marginPx * 2);

  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(item.file);
    img.onload = () => {
      try {
        // Apply rotation onto an offscreen canvas first
        const rot = ((item.rotation % 360) + 360) % 360;
        const swap = rot === 90 || rot === 270;
        const rotCanvas = document.createElement('canvas');
        rotCanvas.width = swap ? img.height : img.width;
        rotCanvas.height = swap ? img.width : img.height;
        const rCtx = rotCanvas.getContext('2d');
        if (!rCtx) throw new Error('Canvas unavailable');
        rCtx.save();
        rCtx.translate(rotCanvas.width / 2, rotCanvas.height / 2);
        rCtx.rotate((rot * Math.PI) / 180);
        rCtx.drawImage(img, -img.width / 2, -img.height / 2);
        rCtx.restore();

        // Compose onto exact A4/Legal white paper canvas
        const outCanvas = document.createElement('canvas');
        outCanvas.width = canvasW;
        outCanvas.height = canvasH;
        const ctx = outCanvas.getContext('2d');
        if (!ctx) throw new Error('Canvas unavailable');

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvasW, canvasH);

        if (colorMode === 'bw') {
          ctx.filter = 'grayscale(100%) contrast(1.06)';
        }

        const sw = rotCanvas.width;
        const sh = rotCanvas.height;

        if (layout.fitMode === 'stretch') {
          ctx.drawImage(rotCanvas, boxX, boxY, boxW, boxH);
        } else if (layout.fitMode === 'cover') {
          const srcRatio = sw / sh;
          const dstRatio = boxW / boxH;
          let sx = 0;
          let sy = 0;
          let cw = sw;
          let ch = sh;
          if (srcRatio > dstRatio) {
            cw = sh * dstRatio;
            sx = (sw - cw) / 2;
          } else {
            ch = sw / dstRatio;
            sy = (sh - ch) / 2;
          }
          ctx.drawImage(rotCanvas, sx, sy, cw, ch, boxX, boxY, boxW, boxH);
        } else {
          // contain (Fit to Paper)
          const scale = Math.min(boxW / sw, boxH / sh);
          const dw = sw * scale;
          const dh = sh * scale;
          ctx.drawImage(rotCanvas, boxX + (boxW - dw) / 2, boxY + (boxH - dh) / 2, dw, dh);
        }

        ctx.filter = 'none';
        const quality = layout.dpi >= 300 ? 0.88 : layout.dpi >= 200 ? 0.82 : 0.76;
        outCanvas.toBlob(
          async (blob) => {
            URL.revokeObjectURL(url);
            if (!blob) {
              reject(new Error('Image render failed'));
              return;
            }
            resolve({
              bytes: new Uint8Array(await blob.arrayBuffer()),
              pageWpt,
              pageHpt,
            });
          },
          'image/jpeg',
          quality
        );
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Image load failed'));
    };
    img.src = url;
  });
}

async function buildFormattedPdf(
  items: SelectedUploadItem[],
  paperSize: MudronPaperSize,
  layout: ImageLayoutSettings,
  colorMode: MudronColorMode
): Promise<{ file: File; pageCount: number }> {
  const merged = await PDFDocument.create();

  for (const item of items) {
    if (item.isPdf) {
      const bytes = await item.file.arrayBuffer();
      const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
      const copied = await merged.copyPages(src, src.getPageIndices());
      copied.forEach((p) => merged.addPage(p));
    } else {
      const rendered = await renderImageToPaperJpeg(item, paperSize, layout, colorMode);
      const embedded = await merged.embedJpg(rendered.bytes);
      const page = merged.addPage([rendered.pageWpt, rendered.pageHpt]);
      page.drawImage(embedded, {
        x: 0,
        y: 0,
        width: rendered.pageWpt,
        height: rendered.pageHpt,
      });
    }
  }

  const outBytes = await merged.save();
  const pdfBlob = new Blob([outBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
  const totalPages = Math.max(1, merged.getPageCount());
  const outName =
    items.length === 1
      ? `${items[0].file.name.replace(/\.[^.]+$/, '') || 'photo'}_${paperSize}.pdf`
      : `Mudron_${items.length}files_${totalPages}p.pdf`;
  return {
    file: new File([pdfBlob], outName, { type: 'application/pdf' }),
    pageCount: totalPages,
  };
}

export const MudronCustomerPortal: React.FC<{ shopSlug: string }> = ({ shopSlug }) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [shop, setShop] = useState<PublicShopInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [items, setItems] = useState<SelectedUploadItem[]>([]);
  const [isProcessingFiles, setIsProcessingFiles] = useState(false);
  const [pageCount, setPageCount] = useState(1);
  const [copies, setCopies] = useState(1);
  const [paperSize, setPaperSize] = useState<MudronPaperSize>('A4');
  const [colorMode, setColorMode] = useState<MudronColorMode>('color');
  const [sideMode, setSideMode] = useState<MudronSideMode>('single');
  const [paymentMethod, setPaymentMethod] = useState<MudronPaymentMethod>('cash');
  const [trxId, setTrxId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');

  // Fit & Margin studio state (applies cleanly to image uploads!)
  const [imageLayout, setImageLayout] = useState<ImageLayoutSettings>({
    fitMode: 'contain',
    orientation: 'portrait',
    marginMm: 6,
    dpi: 200,
  });
  const [previewIndex, setPreviewIndex] = useState(0);

  const [submitting, setSubmitting] = useState(false);
  const [submitPhase, setSubmitPhase] = useState('');
  const [submittedOrder, setSubmittedOrder] = useState<MudronPrintOrder | null>(null);
  const [slowPrinting, setSlowPrinting] = useState(false);
  const [localMode, setLocalMode] = useState(false);
  const [prepTool, setPrepTool] = useState<'preview' | 'scanner' | 'watermark' | null>(null);

  const imageItems = items.filter((it) => !it.isPdf);
  const hasImages = imageItems.length > 0;
  const totalFileSize = items.reduce((sum, it) => sum + it.file.size, 0);

  // Clean up object URLs on unmount
  const itemsRef = useRef<SelectedUploadItem[]>([]);
  itemsRef.current = items;
  useEffect(() => {
    return () => {
      itemsRef.current.forEach((it) => {
        if (it.previewUrl) URL.revokeObjectURL(it.previewUrl);
      });
    };
  }, []);

  // Fast real-time order status polling (1.5s) until print finishes
  useEffect(() => {
    if (!submittedOrder || localMode) return;
    if (submittedOrder.status === 'completed' || submittedOrder.status === 'cancelled') return;
    let cancelled = false;
    const poll = async () => {
      const res = await mudronFetchJson<{
        order?: {
          id: string;
          status: MudronPrintOrder['status'];
          assignedPrinterName?: string | null;
          completedAt?: number | null;
          notes?: string | null;
          autoPaused?: boolean;
        };
      }>(`/api/mudron/public/orders/${encodeURIComponent(submittedOrder.id)}`);
      if (cancelled || !res.ok || !res.data.order) return;
      const latest = res.data.order;
      setSubmittedOrder((prev) =>
        prev && prev.id === latest.id
          ? {
              ...prev,
              status: latest.status,
              assignedPrinterName: latest.assignedPrinterName || prev.assignedPrinterName,
              completedAt: latest.completedAt || prev.completedAt,
              notes: latest.notes || undefined,
              ...(latest.autoPaused !== undefined ? { autoPaused: latest.autoPaused } : {}),
            }
          : prev
      );
    };
    void poll();
    const id = window.setInterval(() => {
      void poll();
    }, 1500);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [submittedOrder?.id, submittedOrder?.status, localMode]);

  useEffect(() => {
    setSlowPrinting(false);
    if (!submittedOrder || localMode) return;
    if (submittedOrder.status !== 'printing' && submittedOrder.status !== 'pending') return;
    if (submittedOrder.autoPaused) return;
    const t = window.setTimeout(() => setSlowPrinting(true), 25000);
    return () => window.clearTimeout(t);
  }, [submittedOrder?.id, submittedOrder?.status, submittedOrder?.autoPaused, localMode]);

  useEffect(() => {
    (async () => {
      const res = await mudronFetchJson<PublicShopInfo>(
        `/api/mudron/public/shop/${encodeURIComponent(shopSlug)}`
      );
      if (res.ok) {
        const data = res.data;
        setShop(data);
        setLocalMode(false);
        if (data.allowCash) setPaymentMethod('cash');
        else if (data.allowBkash) setPaymentMethod('bkash');
        else if (data.allowNagad) setPaymentMethod('nagad');
      } else if (res.unavailable) {
        const fallbackShop = getLocalPublicShop(shopSlug);
        if (fallbackShop) {
          setShop(fallbackShop);
          setLocalMode(true);
          if (fallbackShop.allowCash) setPaymentMethod('cash');
          else if (fallbackShop.allowBkash) setPaymentMethod('bkash');
          else if (fallbackShop.allowNagad) setPaymentMethod('nagad');
        } else {
          setError('এই লিংকের সাথে প্রিন্ট সার্ভার সংযুক্ত নেই। অনুগ্রহ করে দোকানের কাউন্টার থেকে সহায়তা নিন।');
        }
      } else {
        setError(res.error || 'দোকানের তথ্য পাওয়া যায়নি।');
      }
      setLoading(false);
    })();
  }, [shopSlug]);

  const syncPagesTotal = (nextItems: SelectedUploadItem[]) => {
    const sum = nextItems.reduce((acc, it) => acc + Math.max(1, it.pageCount), 0);
    setPageCount(nextItems.length === 0 ? 1 : sum);
  };

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError('');
    setIsProcessingFiles(true);
    try {
      const incoming = Array.from(fileList);
      const prepared: SelectedUploadItem[] = await Promise.all(
        incoming.map(async (picked, idx) => {
          const isPdf = isPdfFileCheck(picked);
          const readyFile = isPdf ? picked : await compressImageFast(picked);
          let pages = 1;
          if (isPdf) {
            try {
              const buf = await picked.arrayBuffer();
              const doc = await PDFDocument.load(buf, { ignoreEncryption: true });
              pages = Math.max(1, doc.getPageCount());
            } catch {
              pages = 1;
            }
          }
          return {
            id: `up-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
            file: readyFile,
            isPdf,
            pageCount: pages,
            previewUrl: isPdf ? '' : URL.createObjectURL(readyFile),
            rotation: 0,
          };
        })
      );

      setItems((prev) => {
        const next = [...prev, ...prepared];
        syncPagesTotal(next);
        return next;
      });
    } finally {
      setIsProcessingFiles(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleRemoveItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((it) => it.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      const next = prev.filter((it) => it.id !== id);
      syncPagesTotal(next);
      setPreviewIndex((idx) => Math.max(0, Math.min(idx, Math.max(0, next.length - 1))));
      return next;
    });
  };

  const handleRotateActiveItem = (id: string) => {
    setItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, rotation: (it.rotation + 90) % 360 } : it))
    );
  };

  const handlePrepComplete = (readyPdf: File, pages: number) => {
    const newPdfItem: SelectedUploadItem = {
      id: `prep-${Date.now()}`,
      file: readyPdf,
      isPdf: true,
      pageCount: Math.max(1, pages),
      previewUrl: '',
      rotation: 0,
    };
    setItems((prev) => {
      prev.filter((it) => !it.isPdf && it.previewUrl).forEach((it) => URL.revokeObjectURL(it.previewUrl));
      const existingPdfs = prev.filter((it) => it.isPdf);
      const next = [...existingPdfs, newPdfItem];
      syncPagesTotal(next);
      return next;
    });
    setPrepTool(null);
  };

  const openPreviewAt = (idx: number) => {
    setPreviewIndex(Math.max(0, Math.min(idx, Math.max(0, items.length - 1))));
    setPrepTool('preview');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) {
      setError('অনুগ্রহ করে অন্তত একটি PDF বা ছবি ফাইল বাছাই করুন।');
      return;
    }
    if ((paymentMethod === 'bkash' || paymentMethod === 'nagad') && !trxId.trim()) {
      setError('বিকাশ/নগদ TrxID লিখুন অথবা কাউন্টারে ক্যাশ বেছে নিন।');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      let finalFile: File;
      let finalPages = pageCount;

      // Fast path 1: Pure single PDF goes straight to the printer untouched
      if (items.length === 1 && items[0].isPdf) {
        finalFile = items[0].file;
        finalPages = Math.max(1, pageCount);
      } else if (items.length === 1 && !items[0].isPdf) {
        // Fast path 2: Single image sends directly as a formatted JPG so native Windows PrintDocument
        // prints instantly (<1s) with zero SumatraPDF dependency even on Agent v2.0!
        setSubmitPhase('ফিট ও মার্জিনসহ ছবি প্রস্তুত হচ্ছে...');
        const rendered = await renderImageToPaperJpeg(items[0], paperSize, imageLayout, colorMode);
        const jpgBlob = new Blob([rendered.bytes.buffer as ArrayBuffer], { type: 'image/jpeg' });
        const safePaperTag = paperSize === 'Legal' ? 'Legal' : 'A4';
        finalFile = new File([jpgBlob], `mudron-print-${safePaperTag}.jpg`, { type: 'image/jpeg' });
        finalPages = 1;
      } else {
        setSubmitPhase(
          hasImages ? 'ফিট ও মার্জিনসহ পেজ তৈরি হচ্ছে...' : 'ফাইলগুলো একসাথে যুক্ত হচ্ছে...'
        );
        const built = await buildFormattedPdf(items, paperSize, imageLayout, colorMode);
        finalFile = built.file;
        finalPages = built.pageCount;
      }

      setSubmitPhase('প্রিন্টারে পাঠানো হচ্ছে...');

      if (localMode) {
        const created = await createLocalMudronOrder({
          file: finalFile,
          pageCount: finalPages,
          copies,
          paperSize,
          colorMode,
          sideMode,
          paymentMethod,
          paymentStatus: paymentMethod === 'cash' ? 'due' : 'paid',
          source: 'qr',
          trxId: trxId.trim() || undefined,
          customerName: customerName.trim() || undefined,
          customerPhone: customerPhone.trim() || undefined,
        });
        setSubmittedOrder(created);
      } else {
        const fd = new FormData();
        fd.append('file', finalFile);
        fd.append('fileName', finalFile.name);
        fd.append('pageCount', String(finalPages));
        fd.append('copies', String(copies));
        fd.append('paperSize', paperSize);
        fd.append('colorMode', colorMode);
        fd.append('sideMode', sideMode);
        fd.append('paymentMethod', paymentMethod);
        fd.append('source', 'qr');
        if (trxId.trim()) fd.append('trxId', trxId.trim());
        if (customerName.trim()) fd.append('customerName', customerName.trim());
        if (customerPhone.trim()) fd.append('customerPhone', customerPhone.trim());

        const res = await mudronFetchJson<{ order?: MudronPrintOrder }>('/api/mudron/orders', {
          method: 'POST',
          body: fd,
        });
        if (!res.ok) {
          throw new Error(
            res.unavailable
              ? 'প্রিন্ট সার্ভারের সাথে সংযোগ বিচ্ছিন্ন। আবার চেষ্টা করুন।'
              : res.error || 'অর্ডার জমা দিতে সমস্যা হয়েছে।'
          );
        }
        if (!res.data.order) {
          throw new Error('অর্ডার জমা দিতে সমস্যা হয়েছে।');
        }
        setSubmittedOrder(res.data.order);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'প্রিন্ট পাঠাতে সমস্যা হয়েছে।');
    } finally {
      setSubmitting(false);
      setSubmitPhase('');
    }
  };

  if (loading) {
    return (
      <div className="min-h-dvh bg-[#F4F7FC] flex flex-col items-center justify-center p-4 gap-3 font-bn-noto">
        <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-md">
          <RefreshCw className="w-6 h-6 animate-spin" />
        </div>
        <p className="text-base font-extrabold text-slate-800">লোড হচ্ছে...</p>
      </div>
    );
  }

  if (!shop) {
    return (
      <div className="min-h-dvh bg-[#F4F7FC] flex items-center justify-center p-4 font-bn-noto">
        <div className="max-w-sm w-full bg-white rounded-3xl p-6 text-center shadow-sm border border-[#E6EDF7] space-y-2">
          <h1 className="text-lg font-extrabold text-slate-900">দোকান খুঁজে পাওয়া যায়নি</h1>
          <p className="text-sm font-semibold text-slate-600">{error}</p>
        </div>
      </div>
    );
  }

  const price = calculateMudronPrice(shop.pricing, {
    pageCount,
    copies,
    paperSize,
    colorMode,
    sideMode,
  });

  const totalPagesToPrint = pageCount * copies;

  // ==================== ANIMATED LIVE STATUS / SUCCESS SCREEN ====================
  if (submittedOrder) {
    const isCompleted = submittedOrder.status === 'completed';
    const isPrinting = submittedOrder.status === 'printing';
    const isCancelled = submittedOrder.status === 'cancelled';

    return (
      <div className="min-h-dvh bg-gradient-to-b from-[#EEF4FF] via-[#F4F7FC] to-[#FFFFFF] flex items-center justify-center p-3 font-bn-noto">
        <div className="max-w-sm w-full bg-white rounded-[26px] shadow-[0_24px_60px_-24px_rgba(29,78,216,0.25)] border border-[#DCE6F5] overflow-hidden text-center mudron-float-up">
          <div
            className={`px-5 pt-6 pb-5 transition-colors duration-500 ${
              isCancelled
                ? 'bg-gradient-to-br from-rose-600 to-rose-700 text-white'
                : isCompleted
                ? 'bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-600 text-white'
                : 'bg-gradient-to-br from-[#0F172A] via-[#1D4ED8] to-[#2563EB] text-white'
            }`}
          >
            {isCompleted ? (
              <div className="relative w-24 h-24 mx-auto mb-3 flex items-center justify-center">
                <span className="absolute inset-0 rounded-full bg-white/30 mudron-ring-pulse" />
                <div className="relative w-24 h-24 rounded-full bg-white text-emerald-600 flex items-center justify-center shadow-lg mudron-check-circle">
                  <svg viewBox="0 0 52 52" className="w-14 h-14">
                    <path
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="5.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M14 27l8 8 16-18"
                      className="mudron-check-draw"
                    />
                  </svg>
                </div>
              </div>
            ) : isCancelled ? (
              <div className="w-20 h-20 mx-auto mb-3 rounded-full bg-white/20 flex items-center justify-center">
                <XCircle className="w-11 h-11 text-white" />
              </div>
            ) : (
              <div className="relative w-28 h-24 mx-auto mb-2.5 flex items-center justify-center">
                <span className="absolute w-24 h-24 rounded-full border-2 border-white/25 mudron-ring-pulse" />
                <div className="relative flex flex-col items-center">
                  <div className="w-16 h-9 rounded-t-xl bg-white/20 backdrop-blur-xs border border-white/30 flex items-center justify-between px-3 z-10 shadow-sm">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    <span className="w-6 h-1 rounded-full bg-white/60" />
                  </div>
                  <div className="w-12 h-11 -mt-1 bg-white rounded-b-md shadow-lg border border-blue-100 flex flex-col justify-center gap-1.5 px-2 mudron-paper-feed">
                    <span className="h-1 rounded-full bg-blue-600/80 w-full" />
                    <span className="h-1 rounded-full bg-slate-300 w-4/5" />
                    <span className="h-1 rounded-full bg-slate-300 w-full" />
                  </div>
                </div>
              </div>
            )}

            <h1 className="text-[21px] font-extrabold leading-snug">
              {isCompleted
                ? 'আপনার ডকুমেন্টটি সফলভাবে প্রিন্ট হয়েছে'
                : isCancelled
                ? 'অর্ডারটি বাতিল হয়েছে'
                : submittedOrder.autoPaused
                ? 'প্রিন্টার এখন প্রস্তুত নয়'
                : isPrinting
                ? 'আপনার ডকুমেন্ট প্রিন্ট হচ্ছে...'
                : 'ফাইল সফলভাবে আপলোড হয়েছে'}
            </h1>
            <p className="text-[13px] text-white/95 mt-1 font-bold">
              {isCompleted
                ? 'কাউন্টার থেকে টোকেন দেখিয়ে কাগজ সংগ্রহ করুন'
                : isCancelled
                ? 'অনুগ্রহ করে কাউন্টারে যোগাযোগ করুন'
                : submittedOrder.autoPaused
                ? 'দোকানের কাউন্টার থেকে টোকেন দেখিয়ে প্রিন্ট নিন'
                : isPrinting
                ? 'প্রিন্টার থেকে কাগজ বের হওয়া পর্যন্ত অপেক্ষা করুন'
                : shop.autoPrint
                ? 'দ্রুত প্রিন্টারে পাঠানো হচ্ছে...'
                : 'কাউন্টার অনুমোদনের অপেক্ষায়'}
            </p>
          </div>

          <div className="p-4 space-y-3">
            {!isCompleted && !isCancelled && !submittedOrder.autoPaused && (
              <div className="h-2 w-full rounded-full bg-blue-100 overflow-hidden">
                <div className="h-full w-2/5 rounded-full bg-gradient-to-r from-blue-500 to-cyan-400 mudron-progress-shimmer" />
              </div>
            )}
            {!isCompleted && !isCancelled && !submittedOrder.autoPaused && slowPrinting && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[12px] font-bold text-amber-900">
                প্রিন্টে স্বাভাবিকের চেয়ে বেশি সময় লাগছে। দোকানের প্রিন্টার ও পিসি চালু আছে কিনা দেখুন — অথবা কাউন্টারে টোকেন নম্বর দেখান।
              </div>
            )}
            {submittedOrder.autoPaused && submittedOrder.notes && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[12px] font-bold text-amber-900">
                {submittedOrder.notes}
              </div>
            )}

            <div
              className={`inline-flex items-baseline gap-2.5 px-6 py-2 rounded-2xl border-2 ${
                isCompleted
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : 'bg-blue-50 border-blue-200 text-blue-700'
              }`}
            >
              <span className="text-[13px] font-extrabold">টোকেন নম্বর</span>
              <span className="text-3xl font-black tabular-nums tracking-tight">
                #{toBnNumber(submittedOrder.tokenNumber)}
              </span>
            </div>

            {!isCancelled && (
              <div className="grid grid-cols-3 gap-1.5 text-[12px] font-extrabold">
                <div className="rounded-xl py-2 px-1 bg-emerald-50 text-emerald-700 border border-emerald-200 flex flex-col items-center gap-0.5">
                  <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                  <span>আপলোড</span>
                </div>

                <div
                  className={`rounded-xl py-2 px-1 border flex flex-col items-center gap-0.5 transition-colors ${
                    isCompleted
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : isPrinting
                      ? 'bg-blue-50 text-blue-700 border-blue-300'
                      : 'bg-slate-50 text-slate-600 border-slate-200'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] text-white ${
                      isCompleted
                        ? 'bg-emerald-600'
                        : isPrinting
                        ? 'bg-blue-600 animate-pulse'
                        : 'bg-slate-400'
                    }`}
                  >
                    {isCompleted ? <Check className="w-3 h-3 stroke-[3]" /> : '২'}
                  </span>
                  <span>{isPrinting ? 'প্রিন্ট হচ্ছে' : 'প্রিন্টারে'}</span>
                </div>

                <div
                  className={`rounded-xl py-2 px-1 border flex flex-col items-center gap-0.5 transition-colors ${
                    isCompleted
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                      : 'bg-slate-50 text-slate-500 border-slate-200'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] ${
                      isCompleted ? 'bg-white text-emerald-700' : 'bg-slate-300 text-white'
                    }`}
                  >
                    {isCompleted ? <Check className="w-3 h-3 stroke-[3]" /> : '৩'}
                  </span>
                  <span>সম্পন্ন</span>
                </div>
              </div>
            )}

            <div className="rounded-2xl bg-[#F4F7FC] px-3.5 py-2.5 text-[13px] text-slate-800 space-y-1 text-left">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 font-bold shrink-0">ফাইল</span>
                <span className="font-extrabold truncate">{submittedOrder.fileName}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 font-bold">বিবরণ</span>
                <span className="font-extrabold tabular-nums">
                  {submittedOrder.paperSize === 'Legal' ? 'লিগ্যাল' : submittedOrder.paperSize} ·{' '}
                  {submittedOrder.colorMode === 'color' ? 'রঙিন' : 'সাদা-কালো'} ·{' '}
                  {toBnNumber(submittedOrder.pageCount)} পৃ × {toBnNumber(submittedOrder.copies)} কপি
                </span>
              </div>
              {submittedOrder.assignedPrinterName && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 font-bold shrink-0">প্রিন্টার</span>
                  <span className="font-extrabold text-blue-700 truncate">
                    {submittedOrder.assignedPrinterName}
                  </span>
                </div>
              )}
              <div className="flex justify-between pt-1 border-t border-slate-200/80">
                <span className="text-slate-700 font-extrabold">মোট বিল</span>
                <span className="font-black text-blue-700 tabular-nums">
                  {formatCurrency(submittedOrder.totalPrice, 'bn')}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setSubmittedOrder(null);
                items.forEach((it) => {
                  if (it.previewUrl) URL.revokeObjectURL(it.previewUrl);
                });
                setItems([]);
                setPageCount(1);
                setCopies(1);
                setTrxId('');
              }}
              className="w-full min-h-[46px] rounded-2xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[15px] font-extrabold shadow-sm cursor-pointer active:scale-[0.98] transition"
            >
              আরও একটি ফাইল প্রিন্ট করুন
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ==================== LIVE PREVIEW & FIT/MARGIN HELPER ====================
  const activePreviewItem = items[previewIndex] || items[0] || null;
  const [baseWmm, baseHmm] = PAPER_MM[paperSize] || PAPER_MM.A4;
  const isLand = imageLayout.orientation === 'landscape';
  const paperWmm = isLand ? baseHmm : baseWmm;
  const paperHmm = isLand ? baseWmm : baseHmm;
  const marginPctX = (imageLayout.marginMm / paperWmm) * 100;
  const marginPctY = (imageLayout.marginMm / paperHmm) * 100;

  // ==================== TRUE SINGLE-SCREEN MOBILE QR UPLOAD UI ====================
  return (
    <div className="min-h-dvh bg-[#EFF3FB] sm:flex sm:items-center sm:justify-center sm:py-3 sm:px-3 font-bn-noto">
      <div className="w-full max-w-md mx-auto bg-white sm:rounded-[26px] sm:shadow-[0_18px_50px_-24px_rgba(15,23,42,0.22)] sm:border sm:border-[#DCE6F5] overflow-hidden">
        {/* Compact Header */}
        <header className="bg-gradient-to-br from-[#0F172A] via-[#1D4ED8] to-[#2563EB] text-white px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Printer className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-[17px] font-extrabold leading-tight truncate tracking-tight">
                {shop.shopName}
              </h1>
              <p className="text-[12px] font-bold text-blue-100 leading-tight truncate">
                নিজের ডকুমেন্ট নিজেই প্রিন্ট করুন
              </p>
            </div>
          </div>
          <span
            className={`text-[12px] font-extrabold px-2.5 py-1 rounded-full shrink-0 whitespace-nowrap ${
              shop.autoPrint && shop.onlinePrinterCount > 0
                ? 'bg-emerald-500 text-white'
                : shop.autoPrint
                ? 'bg-amber-400 text-slate-900'
                : 'bg-white/20 text-white'
            }`}
          >
            {shop.autoPrint
              ? shop.onlinePrinterCount > 0
                ? '● অটো চালু'
                : '● অটো রেডি'
              : '● ম্যানুয়াল'}
          </span>
        </header>

        {/* Zero-Gap Single-Screen Form */}
        <form onSubmit={handleSubmit} className="p-3 space-y-2.5">
          <input
            ref={fileRef}
            type="file"
            multiple
            accept=".pdf,image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => void handleFilesSelected(e.target.files)}
          />

          {/* Multi-File Upload Card */}
          {items.length === 0 ? (
            <button
              type="button"
              disabled={isProcessingFiles}
              onClick={() => fileRef.current?.click()}
              className="w-full px-3.5 py-3 rounded-2xl border-2 border-dashed border-blue-300 bg-blue-50/60 hover:bg-blue-50 flex items-center gap-3 text-left transition cursor-pointer active:scale-[0.99]"
            >
              <div className="w-11 h-11 rounded-xl bg-white text-blue-600 border border-blue-200 flex items-center justify-center shrink-0">
                {isProcessingFiles ? (
                  <RefreshCw className="w-5 h-5 animate-spin" />
                ) : (
                  <Upload className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[15px] font-extrabold text-slate-900 leading-snug">
                  PDF বা ছবি আপলোড করুন
                </div>
                <div className="text-[12px] font-bold text-slate-600 leading-snug">
                  একাধিক ছবি বা PDF একসাথে বাছতে পারবেন
                </div>
              </div>
            </button>
          ) : (
            <div className="rounded-2xl border-2 border-blue-300 bg-blue-50/60 p-2.5 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <div className="w-9 h-9 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0 overflow-hidden">
                    {!items[0].isPdf && items[0].previewUrl ? (
                      <img
                        src={items[0].previewUrl}
                        alt=""
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <FileText className="w-4.5 h-4.5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-extrabold text-slate-900 truncate leading-tight">
                      {items.length === 1
                        ? items[0].file.name
                        : `${toBnNumber(items.length)}টি ফাইল নির্বাচিত`}
                    </div>
                    <div className="text-[12px] font-bold text-blue-700 tabular-nums leading-tight mt-0.5">
                      {formatBytes(totalFileSize)} · মোট {toBnNumber(pageCount)} পৃষ্ঠা
                    </div>
                    {hasImages && (
                      <div className="text-[11px] font-bold text-slate-600 leading-tight mt-0.5 truncate">
                        {imageLayout.fitMode === 'contain'
                          ? 'ফিট টু পেপার'
                          : imageLayout.fitMode === 'cover'
                          ? 'ফিল ও ক্রপ'
                          : 'স্ট্রেচ ফুল'}{' '}
                        · মার্জিন {toBnNumber(imageLayout.marginMm)}মিমি · {toBnNumber(imageLayout.dpi)} DPI
                      </div>
                    )}
                  </div>
                </div>

                {/* Stacked right actions: + আরও ফাইল and প্রিভিউ right underneath! */}
                <div className="flex flex-col gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={isProcessingFiles}
                    onClick={() => fileRef.current?.click()}
                    className="min-h-[31px] px-2.5 rounded-lg bg-white border border-blue-300 text-blue-700 text-[11.5px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer active:scale-95"
                  >
                    <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>আরও ফাইল</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openPreviewAt(0)}
                    className="min-h-[31px] px-2.5 rounded-lg bg-[#2563EB] text-white text-[11.5px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer shadow-xs active:scale-95"
                  >
                    <Eye className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>প্রিভিউ</span>
                  </button>
                </div>
              </div>

              {/* Compact file chips with tap-to-preview thumbnail */}
              <div className="flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                {items.map((it, idx) => (
                  <div
                    key={it.id}
                    className="shrink-0 inline-flex items-center gap-1.5 pl-1 pr-1 py-1 rounded-lg bg-white border border-blue-200 text-[12px] font-bold text-slate-800 max-w-[205px]"
                  >
                    <button
                      type="button"
                      onClick={() => openPreviewAt(idx)}
                      className="inline-flex items-center gap-1.5 min-w-0 cursor-pointer"
                      title="প্রিভিউ দেখুন"
                    >
                      {!it.isPdf && it.previewUrl ? (
                        <img
                          src={it.previewUrl}
                          alt=""
                          className="w-6 h-6 rounded object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <span className="w-6 h-6 rounded bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                          <FileText className="w-3.5 h-3.5" />
                        </span>
                      )}
                      <span className="truncate max-w-[100px]">{it.file.name}</span>
                      <span className="text-blue-600 tabular-nums shrink-0">
                        {toBnNumber(it.pageCount)}পৃ
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveItem(it.id)}
                      className="w-5 h-5 rounded-md hover:bg-rose-50 text-slate-400 hover:text-rose-600 flex items-center justify-center shrink-0 cursor-pointer"
                      aria-label="Remove file"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Image Tools Row — ONLY shown when image(s) are uploaded (PDF prints directly!) */}
          {hasImages && (
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => openPreviewAt(items.findIndex((x) => !x.isPdf))}
                className="min-h-[38px] px-2 rounded-xl bg-blue-50 border border-blue-200 hover:border-blue-400 text-[12px] font-extrabold text-blue-800 inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span className="truncate">ফিট ও মার্জিন</span>
              </button>
              <button
                type="button"
                onClick={() => setPrepTool('scanner')}
                className="min-h-[38px] px-2 rounded-xl bg-slate-50 border border-slate-200 hover:border-blue-400 text-[12px] font-extrabold text-slate-800 inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <ScanLine className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span className="truncate">
                  স্ক্যান{imageItems.length > 1 ? ` (${toBnNumber(imageItems.length)})` : ' ও সোজা'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setPrepTool('watermark')}
                className="min-h-[38px] px-2 rounded-xl bg-slate-50 border border-slate-200 hover:border-emerald-400 text-[12px] font-extrabold text-slate-800 inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Eraser className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="truncate">ওয়াটারমার্ক</span>
              </button>
            </div>
          )}

          {/* Print Options Card */}
          <div className="rounded-2xl bg-[#F6F8FC] border border-[#E2EAF6] p-2.5 space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[12px] font-extrabold text-slate-700 mb-1">
                  প্রিন্টের ধরন
                </label>
                <div className="grid grid-cols-2 gap-1">
                  {(['color', 'bw'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setColorMode(m)}
                      className={`min-h-[38px] rounded-xl text-[13px] font-extrabold border cursor-pointer transition ${
                        colorMode === m
                          ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-xs'
                          : 'bg-white text-slate-800 border-[#D5E0F0]'
                      }`}
                    >
                      {m === 'color' ? 'রঙিন' : 'সাদা-কালো'}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-[12px] font-extrabold text-slate-700 mb-1">
                  পেপার সাইজ
                </label>
                <div className="grid grid-cols-2 gap-1">
                  {(['A4', 'Legal'] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setPaperSize(sz)}
                      className={`min-h-[38px] rounded-xl text-[13px] font-extrabold border cursor-pointer transition ${
                        paperSize === sz
                          ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-xs'
                          : 'bg-white text-slate-800 border-[#D5E0F0]'
                      }`}
                    >
                      {sz === 'Legal' ? 'লিগ্যাল' : 'A4'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[12px] font-extrabold text-slate-700 mb-1">পাশ</label>
                <select
                  value={sideMode}
                  onChange={(e) => setSideMode(e.target.value as MudronSideMode)}
                  className="w-full min-h-[38px] px-2 rounded-xl border border-[#D5E0F0] bg-white text-[13px] font-extrabold text-slate-900"
                >
                  <option value="single">এক পাশে</option>
                  <option value="double">দুই পাশে</option>
                </select>
              </div>
              <div>
                <label className="block text-[12px] font-extrabold text-slate-700 mb-1">পৃষ্ঠা</label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={pageCount}
                  onChange={(e) => setPageCount(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full min-h-[38px] px-2.5 rounded-xl border border-[#D5E0F0] bg-white text-[14px] font-extrabold text-slate-900 tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[12px] font-extrabold text-slate-700 mb-1">কপি</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={copies}
                  onChange={(e) => setCopies(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full min-h-[38px] px-2.5 rounded-xl border border-[#D5E0F0] bg-white text-[14px] font-extrabold text-slate-900 tabular-nums"
                />
              </div>
            </div>
          </div>

          {/* Payment Method */}
          <div className="space-y-1.5">
            <div className="grid grid-cols-3 gap-1.5">
              {shop.allowCash && (
                <button
                  type="button"
                  onClick={() => setPaymentMethod('cash')}
                  className={`min-h-[38px] rounded-xl text-[13.5px] font-extrabold border cursor-pointer transition ${
                    paymentMethod === 'cash'
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                      : 'bg-white text-slate-800 border-[#D5E0F0]'
                  }`}
                >
                  ক্যাশ
                </button>
              )}
              {shop.allowBkash && (
                <button
                  type="button"
                  onClick={() => setPaymentMethod('bkash')}
                  className={`min-h-[38px] rounded-xl text-[13.5px] font-extrabold border cursor-pointer transition ${
                    paymentMethod === 'bkash'
                      ? 'bg-pink-600 text-white border-pink-600 shadow-xs'
                      : 'bg-white text-slate-800 border-[#D5E0F0]'
                  }`}
                >
                  বিকাশ
                </button>
              )}
              {shop.allowNagad && (
                <button
                  type="button"
                  onClick={() => setPaymentMethod('nagad')}
                  className={`min-h-[38px] rounded-xl text-[13.5px] font-extrabold border cursor-pointer transition ${
                    paymentMethod === 'nagad'
                      ? 'bg-orange-600 text-white border-orange-600 shadow-xs'
                      : 'bg-white text-slate-800 border-[#D5E0F0]'
                  }`}
                >
                  নগদ
                </button>
              )}
            </div>

            {paymentMethod === 'bkash' && (
              <div className="p-2 rounded-xl bg-pink-50 border border-pink-200 flex items-center gap-2">
                <span className="text-[13px] font-extrabold text-pink-800 whitespace-nowrap font-mono">
                  {shop.bkashNumber}
                </span>
                <input
                  type="text"
                  placeholder="বিকাশ TrxID লিখুন"
                  value={trxId}
                  onChange={(e) => setTrxId(e.target.value)}
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white border border-pink-200 text-[13px] font-bold font-mono"
                />
              </div>
            )}

            {paymentMethod === 'nagad' && (
              <div className="p-2 rounded-xl bg-orange-50 border border-orange-200 flex items-center gap-2">
                <span className="text-[13px] font-extrabold text-orange-800 whitespace-nowrap font-mono">
                  {shop.nagadNumber}
                </span>
                <input
                  type="text"
                  placeholder="নগদ TrxID লিখুন"
                  value={trxId}
                  onChange={(e) => setTrxId(e.target.value)}
                  className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white border border-orange-200 text-[13px] font-bold font-mono"
                />
              </div>
            )}
          </div>

          {/* Optional Contact Row */}
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              placeholder="নাম (ঐচ্ছিক)"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="min-h-[38px] px-3 rounded-xl border border-[#D5E0F0] text-[13px] font-bold text-slate-900 placeholder:text-slate-400"
            />
            <input
              type="tel"
              placeholder="মোবাইল (ঐচ্ছিক)"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              className="min-h-[38px] px-3 rounded-xl border border-[#D5E0F0] text-[13px] font-bold text-slate-900 placeholder:text-slate-400"
            />
          </div>

          {error && (
            <div className="text-[13px] font-extrabold text-rose-700 bg-rose-50 border border-rose-200 px-3 py-2 rounded-xl">
              {error}
            </div>
          )}

          {/* Total Bill & Submit */}
          <div className="rounded-2xl bg-[#EEF4FF] border border-[#CFE0FF] px-3.5 py-2 flex items-center justify-between">
            <div>
              <div className="text-[13px] font-extrabold text-blue-900 leading-tight">
                মোট প্রিন্ট বিল
              </div>
              <div className="text-[12px] font-bold text-blue-700 tabular-nums leading-tight">
                {toBnNumber(price.sheets)} শিট × {toBnNumber(copies)} কপি ×{' '}
                {formatCurrency(price.unitPrice, 'bn')}
              </div>
            </div>
            <div className="text-2xl font-black text-blue-700 tabular-nums">
              {formatCurrency(price.totalPrice, 'bn')}
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || isProcessingFiles}
            className="relative overflow-hidden w-full min-h-[48px] rounded-2xl bg-gradient-to-r from-[#1D4ED8] to-[#2563EB] hover:from-[#1E40AF] hover:to-[#1D4ED8] text-white text-[15px] font-extrabold shadow-md disabled:opacity-90 cursor-pointer flex items-center justify-center gap-2 transition active:scale-[0.98]"
          >
            {submitting ? (
              <>
                <span className="absolute inset-0 bg-gradient-to-r from-transparent via-white/25 to-transparent mudron-progress-shimmer" />
                <RefreshCw className="w-4.5 h-4.5 animate-spin shrink-0" />
                <span>{submitPhase || 'আপলোড ও প্রিন্ট হচ্ছে...'}</span>
              </>
            ) : (
              <>
                <Printer className="w-5 h-5 shrink-0" />
                <span>
                  {shop.autoPrint
                    ? items.length > 0
                      ? `এখনই প্রিন্ট করুন · ${toBnNumber(totalPagesToPrint)} পৃষ্ঠা`
                      : 'এখনই প্রিন্ট করুন (অটো প্রিন্ট)'
                    : 'প্রিন্ট অর্ডার পাঠান'}
                </span>
              </>
            )}
          </button>

          <div className="flex items-center justify-center gap-1.5 text-[11.5px] font-bold text-slate-500 pt-0.5">
            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>প্রিন্ট শেষে ফাইল স্বয়ংক্রিয়ভাবে মুছে ফেলা হয়।</span>
          </div>
        </form>
      </div>

      {/* ==================== LIVE PREVIEW & FIT/MARGIN STUDIO MODAL ==================== */}
      {prepTool === 'preview' && activePreviewItem && (
        <div className="fixed inset-0 z-50 bg-[#EEF2F9] flex flex-col font-bn-noto overflow-y-auto">
          <div className="sticky top-0 z-20 px-3.5 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between gap-2 shadow-xs">
            <div className="flex items-center gap-2 min-w-0">
              <Maximize2 className="w-4 h-4 text-blue-600 shrink-0" />
              <div className="min-w-0">
                <div className="font-extrabold text-[15px] text-slate-900 leading-tight truncate">
                  {activePreviewItem.isPdf ? 'PDF ডকুমেন্ট প্রিভিউ' : 'প্রিভিউ ও ফিট/মার্জিন'}
                </div>
                <div className="text-[11px] font-bold text-slate-500 tabular-nums leading-tight truncate">
                  {toBnNumber(previewIndex + 1)} / {toBnNumber(items.length)} · {activePreviewItem.file.name}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setPrepTool(null)}
              className="min-h-[36px] min-w-[36px] rounded-xl border border-slate-200 bg-white flex items-center justify-center text-slate-700 cursor-pointer shrink-0"
              aria-label="Close"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          </div>

          <div className="w-full max-w-md mx-auto flex-1 flex flex-col p-3 gap-3">
            {/* Live Paper Canvas Preview */}
            <div className="relative bg-[#E2E8F0] rounded-2xl p-4 flex items-center justify-center min-h-[270px]">
              {items.length > 1 && (
                <>
                  <button
                    type="button"
                    disabled={previewIndex === 0}
                    onClick={() => setPreviewIndex((i) => Math.max(0, i - 1))}
                    className="absolute left-2 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-white/90 border border-slate-300 text-slate-700 flex items-center justify-center disabled:opacity-35 shadow-sm cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={previewIndex >= items.length - 1}
                    onClick={() => setPreviewIndex((i) => Math.min(items.length - 1, i + 1))}
                    className="absolute right-2 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-white/90 border border-slate-300 text-slate-700 flex items-center justify-center disabled:opacity-35 shadow-sm cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              )}

              {activePreviewItem.isPdf ? (
                <div className="w-full max-w-[210px] aspect-[210/297] bg-white rounded-md shadow-lg border border-slate-300 flex flex-col items-center justify-center gap-2 p-4 text-center">
                  <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center">
                    <FileText className="w-6 h-6" />
                  </div>
                  <div className="text-[13px] font-extrabold text-slate-900 break-all line-clamp-2">
                    {activePreviewItem.file.name}
                  </div>
                  <div className="text-[12px] font-bold text-blue-700 tabular-nums">
                    {toBnNumber(activePreviewItem.pageCount)} পৃষ্ঠা · {formatBytes(activePreviewItem.file.size)}
                  </div>
                  <div className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg mt-1">
                    PDF সরাসরি অরিজিনাল মাপে প্রিন্ট হবে
                  </div>
                </div>
              ) : (
                <div
                  className="relative bg-white shadow-[0_12px_32px_-8px_rgba(15,23,42,0.28)] border border-slate-300 overflow-hidden transition-all"
                  style={{
                    aspectRatio: `${paperWmm} / ${paperHmm}`,
                    width: isLand ? '100%' : 'auto',
                    height: isLand ? 'auto' : '255px',
                    maxWidth: '100%',
                    maxHeight: '265px',
                  }}
                >
                  {/* Margin Guide Frame */}
                  <div
                    className="absolute border border-dashed border-blue-400/75 overflow-hidden flex items-center justify-center"
                    style={{
                      left: `${marginPctX}%`,
                      right: `${marginPctX}%`,
                      top: `${marginPctY}%`,
                      bottom: `${marginPctY}%`,
                    }}
                  >
                    <img
                      src={activePreviewItem.previewUrl}
                      alt={activePreviewItem.file.name}
                      className={`transition-transform duration-200 ${
                        colorMode === 'bw' ? 'grayscale contrast-105' : ''
                      } ${
                        imageLayout.fitMode === 'stretch'
                          ? 'w-full h-full object-fill'
                          : imageLayout.fitMode === 'cover'
                          ? 'w-full h-full object-cover'
                          : 'w-full h-full object-contain'
                      }`}
                      style={{
                        transform: `rotate(${activePreviewItem.rotation}deg)`,
                      }}
                    />
                  </div>
                  <span className="absolute bottom-1 right-1.5 text-[9px] font-extrabold text-slate-400 bg-white/85 px-1 rounded">
                    {paperSize === 'Legal' ? 'লিগ্যাল' : 'A4'} · {toBnNumber(imageLayout.marginMm)}mm
                  </span>
                </div>
              )}
            </div>

            {/* Thumbnail Strip when multiple files uploaded */}
            {items.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                {items.map((it, idx) => (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => setPreviewIndex(idx)}
                    className={`shrink-0 w-14 h-16 rounded-xl border-2 overflow-hidden bg-white flex flex-col items-center justify-center cursor-pointer transition ${
                      idx === previewIndex
                        ? 'border-blue-600 ring-2 ring-blue-200'
                        : 'border-slate-200 opacity-80'
                    }`}
                  >
                    {!it.isPdf && it.previewUrl ? (
                      <img src={it.previewUrl} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <div className="flex flex-col items-center text-blue-600">
                        <FileText className="w-5 h-5" />
                        <span className="text-[10px] font-extrabold">{toBnNumber(it.pageCount)}পৃ</span>
                      </div>
                    )}
                  </button>
                ))}
              </div>
            )}

            {/* Full Fit & Margin Controls (ONLY for Images!) */}
            {!activePreviewItem.isPdf && (
              <div className="bg-white rounded-2xl border border-slate-200 p-3 space-y-3 shadow-xs">
                {/* Fit Mode */}
                <div>
                  <label className="block text-[12px] font-extrabold text-slate-700 mb-1.5">
                    ফিট ও ক্রপ মোড
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'contain', label: 'ফিট টু পেপার' },
                        { id: 'cover', label: 'ফিল ও ক্রপ' },
                        { id: 'stretch', label: 'স্ট্রেচ ফুল' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setImageLayout((prev) => ({ ...prev, fitMode: opt.id }))
                        }
                        className={`min-h-[38px] px-1.5 rounded-xl text-[12px] font-extrabold border cursor-pointer transition ${
                          imageLayout.fitMode === opt.id
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-slate-50 text-slate-800 border-slate-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Orientation + Rotate 90° */}
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setImageLayout((prev) => ({ ...prev, orientation: 'portrait' }))
                    }
                    className={`min-h-[38px] rounded-xl text-[12.5px] font-extrabold border cursor-pointer ${
                      imageLayout.orientation === 'portrait'
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-50 text-slate-800 border-slate-200'
                    }`}
                  >
                    পোর্ট্রেট
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setImageLayout((prev) => ({ ...prev, orientation: 'landscape' }))
                    }
                    className={`min-h-[38px] rounded-xl text-[12.5px] font-extrabold border cursor-pointer ${
                      imageLayout.orientation === 'landscape'
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-50 text-slate-800 border-slate-200'
                    }`}
                  >
                    ল্যান্ডস্কেপ
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRotateActiveItem(activePreviewItem.id)}
                    className="min-h-[38px] rounded-xl text-[12.5px] font-extrabold border bg-slate-50 text-slate-800 border-slate-200 inline-flex items-center justify-center gap-1 cursor-pointer active:scale-95"
                  >
                    <RotateCw className="w-3.5 h-3.5 text-blue-600" />
                    <span>৯০° ঘোরান</span>
                  </button>
                </div>

                {/* Page Margin (mm) Slider + Quick Chips */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[12px] font-extrabold text-slate-700">
                      পেজ মার্জিন (মিমি)
                    </label>
                    <span className="text-[12.5px] font-black text-blue-700 tabular-nums">
                      {toBnNumber(imageLayout.marginMm)} মিমি
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={25}
                    step={1}
                    value={imageLayout.marginMm}
                    onChange={(e) =>
                      setImageLayout((prev) => ({ ...prev, marginMm: Number(e.target.value) }))
                    }
                    className="w-full accent-blue-600"
                  />
                  <div className="grid grid-cols-5 gap-1 mt-1.5">
                    {[0, 4, 8, 12, 18].map((mm) => (
                      <button
                        key={mm}
                        type="button"
                        onClick={() => setImageLayout((prev) => ({ ...prev, marginMm: mm }))}
                        className={`min-h-[30px] rounded-lg text-[11.5px] font-extrabold border tabular-nums cursor-pointer ${
                          imageLayout.marginMm === mm
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-white text-slate-700 border-slate-200'
                        }`}
                      >
                        {toBnNumber(mm)}mm
                      </button>
                    ))}
                  </div>
                </div>

                {/* Paper Size + Color + DPI */}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11.5px] font-extrabold text-slate-600 mb-1">
                      পেপার ও রং
                    </label>
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        onClick={() => setPaperSize(paperSize === 'A4' ? 'Legal' : 'A4')}
                        className="min-h-[34px] rounded-lg text-[12px] font-extrabold border bg-slate-50 border-slate-200 text-slate-800 cursor-pointer"
                      >
                        {paperSize === 'Legal' ? 'লিগ্যাল' : 'A4'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setColorMode(colorMode === 'color' ? 'bw' : 'color')}
                        className={`min-h-[34px] rounded-lg text-[12px] font-extrabold border cursor-pointer ${
                          colorMode === 'bw'
                            ? 'bg-slate-800 text-white border-slate-800'
                            : 'bg-blue-50 text-blue-700 border-blue-200'
                        }`}
                      >
                        {colorMode === 'color' ? 'রঙিন' : 'সাদা-কালো'}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11.5px] font-extrabold text-slate-600 mb-1">
                      প্রিন্ট কোয়ালিটি (DPI)
                    </label>
                    <div className="grid grid-cols-3 gap-1">
                      {([150, 200, 300] as const).map((dpi) => (
                        <button
                          key={dpi}
                          type="button"
                          onClick={() => setImageLayout((prev) => ({ ...prev, dpi }))}
                          className={`min-h-[34px] rounded-lg text-[11.5px] font-extrabold border tabular-nums cursor-pointer ${
                            imageLayout.dpi === dpi
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-white text-slate-700 border-slate-200'
                          }`}
                        >
                          {toBnNumber(dpi)}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Auto-Detect Document Scanner & Watermark Remover right below Fit & Margin! */}
                <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setPrepTool('scanner')}
                    className="min-h-[40px] px-2.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 text-[12px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ScanLine className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>অটো স্ক্যান ও ক্রপ</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrepTool('watermark')}
                    className="min-h-[40px] px-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-[12px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Eraser className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>ওয়াটারমার্ক মুছুন</span>
                  </button>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setPrepTool(null)}
              className="w-full min-h-[46px] rounded-2xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[15px] font-extrabold shadow-sm cursor-pointer active:scale-[0.98]"
            >
              সেট করে ফিরে যান
            </button>
          </div>
        </div>
      )}

      {/* ==================== FULL-SCREEN MULTI-FILE SCANNER / WATERMARK ==================== */}
      {(prepTool === 'scanner' || prepTool === 'watermark') && imageItems.length > 0 && (
        <div className="fixed inset-0 z-50 bg-white overflow-y-auto flex flex-col font-bn-noto">
          <div className="sticky top-0 z-20 px-4 py-2.5 bg-white border-b border-slate-200 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-extrabold text-[15px] text-slate-900">
              {prepTool === 'scanner' ? (
                <>
                  <ScanLine className="w-4.5 h-4.5 text-blue-600" />
                  <span>
                    স্ক্যান ও সোজা করুন ({toBnNumber(imageItems.length)}টি ছবি)
                  </span>
                </>
              ) : (
                <>
                  <Eraser className="w-4.5 h-4.5 text-emerald-600" />
                  <span>
                    ওয়াটারমার্ক মুছুন ({toBnNumber(imageItems.length)}টি ছবি)
                  </span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => setPrepTool(null)}
              className="min-h-[38px] min-w-[38px] rounded-xl border border-slate-200 flex items-center justify-center text-slate-700 cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          </div>
          <div className="p-2.5 sm:p-4 flex-1">
            {prepTool === 'scanner' ? (
              <DocumentScannerTool
                lang="bn"
                initialFiles={imageItems.map((it) => it.file)}
                onBack={() => setPrepTool(null)}
                sendToPrintLabel="প্রিন্টে ফিরে যান"
                onSendToPrint={handlePrepComplete}
              />
            ) : (
              <WatermarkRemoveTool
                lang="bn"
                initialFiles={imageItems.map((it) => it.file)}
                onBack={() => setPrepTool(null)}
                sendToPrintLabel="প্রিন্টে ফিরে যান"
                onSendToPrint={handlePrepComplete}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
};
