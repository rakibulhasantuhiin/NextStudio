import React, { useEffect, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import {
  Check,
  Eraser,
  FileText,
  Plus,
  Printer,
  RefreshCw,
  ScanLine,
  ShieldCheck,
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
}

// Standard PDF dimensions in points (72 pt = 1 in)
const PDF_PAGE_SIZE: Record<MudronPaperSize, [number, number]> = {
  A4: [595.28, 841.89],
  Legal: [612, 1008],
  A3: [841.89, 1190.55],
};

function isPdfFileCheck(f: File): boolean {
  return f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf');
}

async function compressImageFast(input: File): Promise<File> {
  const lowerName = input.name.toLowerCase();
  const isImage = input.type.startsWith('image/') || /\.(jpe?g|png|webp|bmp|gif|heic|avif)$/i.test(lowerName);
  if (!isImage) return input;
  const mustConvert =
    input.type === 'image/webp' ||
    lowerName.endsWith('.webp') ||
    input.type === 'image/avif' ||
    lowerName.endsWith('.avif') ||
    input.type === 'image/heic' ||
    lowerName.endsWith('.heic');
  if (!mustConvert && input.size <= 850_000) return input;

  return new Promise((resolve) => {
    const img = new Image();
    const objUrl = URL.createObjectURL(input);
    img.onload = () => {
      try {
        const maxSide = 1600;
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
          0.80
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

async function imageFileToJpegBytes(file: File): Promise<Uint8Array> {
  if (file.type === 'image/jpeg' || /\.jpe?g$/i.test(file.name)) {
    return new Uint8Array(await file.arrayBuffer());
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, img.width);
        canvas.height = Math.max(1, img.height);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0);
        canvas.toBlob(
          async (blob) => {
            URL.revokeObjectURL(url);
            if (!blob) {
              reject(new Error('JPEG conversion failed'));
              return;
            }
            resolve(new Uint8Array(await blob.arrayBuffer()));
          },
          'image/jpeg',
          0.84
        );
      } catch (e) {
        URL.revokeObjectURL(url);
        reject(e);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Image load failed'));
    };
    img.src = url;
  });
}

async function mergeUploadsToSinglePdf(
  items: SelectedUploadItem[],
  paperSize: MudronPaperSize
): Promise<{ file: File; pageCount: number }> {
  const merged = await PDFDocument.create();
  const [baseW, baseH] = PDF_PAGE_SIZE[paperSize] || PDF_PAGE_SIZE.A4;
  const margin = 16;

  for (const item of items) {
    if (item.isPdf) {
      const bytes = await item.file.arrayBuffer();
      const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
      const copied = await merged.copyPages(src, src.getPageIndices());
      copied.forEach((p) => merged.addPage(p));
    } else {
      const isPng = item.file.type === 'image/png' || /\.png$/i.test(item.file.name);
      const imgBytes = isPng
        ? new Uint8Array(await item.file.arrayBuffer())
        : await imageFileToJpegBytes(item.file);
      const embedded = isPng ? await merged.embedPng(imgBytes) : await merged.embedJpg(imgBytes);
      const landscape = embedded.width > embedded.height * 1.15;
      const pageW = landscape ? baseH : baseW;
      const pageH = landscape ? baseW : baseH;
      const page = merged.addPage([pageW, pageH]);
      const maxW = pageW - margin * 2;
      const maxH = pageH - margin * 2;
      const scale = Math.min(maxW / embedded.width, maxH / embedded.height);
      const drawW = embedded.width * scale;
      const drawH = embedded.height * scale;
      page.drawImage(embedded, {
        x: (pageW - drawW) / 2,
        y: (pageH - drawH) / 2,
        width: drawW,
        height: drawH,
      });
    }
  }

  const outBytes = await merged.save();
  const pdfBlob = new Blob([outBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
  const totalPages = Math.max(1, merged.getPageCount());
  const outName = `Mudron_${items.length}files_${totalPages}p.pdf`;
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

  const [submitting, setSubmitting] = useState(false);
  const [submitPhase, setSubmitPhase] = useState('');
  const [submittedOrder, setSubmittedOrder] = useState<MudronPrintOrder | null>(null);
  const [localMode, setLocalMode] = useState(false);
  const [prepTool, setPrepTool] = useState<'scanner' | 'watermark' | null>(null);

  const imageItems = items.filter((it) => !it.isPdf);
  const totalFileSize = items.reduce((sum, it) => sum + it.file.size, 0);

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
            }
          : prev
      );
    };
    const id = window.setInterval(() => {
      void poll();
    }, 1500);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [submittedOrder?.id, submittedOrder?.status, localMode]);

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
      const next = prev.filter((it) => it.id !== id);
      syncPagesTotal(next);
      return next;
    });
  };

  const handlePrepComplete = (readyPdf: File, pages: number) => {
    const newPdfItem: SelectedUploadItem = {
      id: `prep-${Date.now()}`,
      file: readyPdf,
      isPdf: true,
      pageCount: Math.max(1, pages),
    };
    setItems((prev) => {
      // Replace image items with the merged scanned/cleaned PDF while preserving any uploaded PDFs
      const existingPdfs = prev.filter((it) => it.isPdf);
      const next = [...existingPdfs, newPdfItem];
      syncPagesTotal(next);
      return next;
    });
    setPrepTool(null);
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

      if (items.length === 1) {
        finalFile = items[0].file;
        finalPages = Math.max(1, pageCount);
      } else {
        setSubmitPhase('ফাইলগুলো একসাথে যুক্ত হচ্ছে...');
        const merged = await mergeUploadsToSinglePdf(items, paperSize);
        finalFile = merged.file;
        finalPages = merged.pageCount;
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
                : isPrinting
                ? 'আপনার ডকুমেন্ট প্রিন্ট হচ্ছে...'
                : 'ফাইল সফলভাবে আপলোড হয়েছে'}
            </h1>
            <p className="text-[13px] text-white/95 mt-1 font-bold">
              {isCompleted
                ? 'কাউন্টার থেকে টোকেন দেখিয়ে কাগজ সংগ্রহ করুন'
                : isCancelled
                ? 'অনুগ্রহ করে কাউন্টারে যোগাযোগ করুন'
                : isPrinting
                ? 'প্রিন্টার থেকে কাগজ বের হওয়া পর্যন্ত অপেক্ষা করুন'
                : shop.autoPrint
                ? 'দ্রুত প্রিন্টারে পাঠানো হচ্ছে...'
                : 'কাউন্টার অনুমোদনের অপেক্ষায়'}
            </p>
          </div>

          <div className="p-4 space-y-3">
            {!isCompleted && !isCancelled && (
              <div className="h-2 w-full rounded-full bg-blue-100 overflow-hidden">
                <div className="h-full w-2/5 rounded-full bg-gradient-to-r from-blue-500 to-cyan-400 mudron-progress-shimmer" />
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

          {/* Multi-File Upload Box */}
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
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-extrabold text-slate-900 truncate leading-tight">
                      {items.length === 1
                        ? items[0].file.name
                        : `${toBnNumber(items.length)}টি ফাইল নির্বাচিত`}
                    </div>
                    <div className="text-[12px] font-bold text-blue-700 tabular-nums leading-tight">
                      {formatBytes(totalFileSize)} · মোট {toBnNumber(pageCount)} পৃষ্ঠা
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isProcessingFiles}
                  onClick={() => fileRef.current?.click()}
                  className="shrink-0 min-h-[34px] px-2.5 rounded-xl bg-white border border-blue-300 text-blue-700 text-[12px] font-extrabold inline-flex items-center gap-1 cursor-pointer active:scale-95"
                >
                  <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>আরও ফাইল</span>
                </button>
              </div>

              {/* Compact selected file chips */}
              <div className="flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                {items.map((it) => (
                  <div
                    key={it.id}
                    className="shrink-0 inline-flex items-center gap-1.5 pl-2.5 pr-1 py-1 rounded-lg bg-white border border-blue-200 text-[12px] font-bold text-slate-800 max-w-[180px]"
                  >
                    <span className="truncate">{it.file.name}</span>
                    <span className="text-blue-600 tabular-nums shrink-0">
                      {toBnNumber(it.pageCount)}পৃ
                    </span>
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

          {/* Quick Scanner & Watermark Remover (Works with 1 or MULTIPLE photos!) */}
          {imageItems.length > 0 && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPrepTool('scanner')}
                className="min-h-[38px] px-2.5 rounded-xl bg-slate-50 border border-slate-200 hover:border-blue-400 text-[13px] font-extrabold text-slate-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ScanLine className="w-4 h-4 text-blue-600 shrink-0" />
                <span>
                  স্ক্যান ও সোজা
                  {imageItems.length > 1 ? ` (${toBnNumber(imageItems.length)})` : ''}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setPrepTool('watermark')}
                className="min-h-[38px] px-2.5 rounded-xl bg-slate-50 border border-slate-200 hover:border-emerald-400 text-[13px] font-extrabold text-slate-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Eraser className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>ওয়াটারমার্ক মুছুন</span>
              </button>
            </div>
          )}

          {/* Print Options Card (Compact, Bold, Readable) */}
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

          {/* Immediately-Visible Total Bill & Print Button (NO gap, NO scrolling!) */}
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

      {/* Full-Screen Multi-File Photo Prep Sheet (Scanner / Watermark Remover) */}
      {prepTool && imageItems.length > 0 && (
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
