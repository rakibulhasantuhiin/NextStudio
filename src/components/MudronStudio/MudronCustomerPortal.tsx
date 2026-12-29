import React, { useEffect, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import {
  Check,
  Eraser,
  FileText,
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

export const MudronCustomerPortal: React.FC<{ shopSlug: string }> = ({ shopSlug }) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [shop, setShop] = useState<PublicShopInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [file, setFile] = useState<File | null>(null);
  const [isPdfFile, setIsPdfFile] = useState(false);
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
  const [submittedOrder, setSubmittedOrder] = useState<MudronPrintOrder | null>(null);
  const [localMode, setLocalMode] = useState(false);
  const [prepTool, setPrepTool] = useState<'scanner' | 'watermark' | null>(null);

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

  const compressImageIfNeeded = async (input: File): Promise<File> => {
    const lowerName = input.name.toLowerCase();
    const isImage = input.type.startsWith('image/') || /\.(jpe?g|png|webp|bmp|gif)$/i.test(lowerName);
    if (!isImage) return input;
    const mustConvert =
      input.type === 'image/webp' ||
      lowerName.endsWith('.webp') ||
      input.type === 'image/avif' ||
      lowerName.endsWith('.avif') ||
      input.type === 'image/heic' ||
      lowerName.endsWith('.heic');
    if (!mustConvert && input.size <= 900_000) return input;
    return new Promise((resolve) => {
      const img = new Image();
      const objUrl = URL.createObjectURL(input);
      img.onload = () => {
        try {
          const maxSide = 1650;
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
  };

  const handleFileChange = async (picked: File | null) => {
    setError('');
    if (!picked) {
      setFile(null);
      setIsPdfFile(false);
      setPageCount(1);
      return;
    }
    const lowerName = picked.name.toLowerCase();
    const isPdf = picked.type === 'application/pdf' || lowerName.endsWith('.pdf');
    setIsPdfFile(isPdf);
    const readyFile = isPdf ? picked : await compressImageIfNeeded(picked);
    setFile(readyFile);
    if (isPdf) {
      try {
        const buf = await picked.arrayBuffer();
        const doc = await PDFDocument.load(buf, { ignoreEncryption: true });
        setPageCount(Math.max(1, doc.getPageCount()));
      } catch {
        setPageCount(1);
      }
    } else {
      setPageCount(1);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setError('অনুগ্রহ করে আপনার PDF বা ছবি ফাইল বাছাই করুন।');
      return;
    }
    if ((paymentMethod === 'bkash' || paymentMethod === 'nagad') && !trxId.trim()) {
      setError('বিকাশ/নগদ TrxID লিখুন অথবা কাউন্টারে ক্যাশ বেছে নিন।');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      if (localMode) {
        const created = await createLocalMudronOrder({
          file,
          pageCount,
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
        fd.append('file', file);
        fd.append('fileName', file.name);
        fd.append('pageCount', String(pageCount));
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
      setError(err instanceof Error ? err.message : 'Error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F4F7FC] flex flex-col items-center justify-center p-4 gap-3 font-bn-ador">
        <div className="w-11 h-11 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-md">
          <RefreshCw className="w-5 h-5 animate-spin" />
        </div>
        <p className="text-sm font-bold text-slate-700">লোড হচ্ছে...</p>
      </div>
    );
  }

  if (!shop) {
    return (
      <div className="min-h-screen bg-[#F4F7FC] flex items-center justify-center p-4 font-bn-ador">
        <div className="max-w-sm w-full bg-white rounded-3xl p-6 text-center shadow-sm border border-[#E6EDF7] space-y-2">
          <h1 className="text-base font-extrabold text-slate-900">দোকান খুঁজে পাওয়া যায়নি</h1>
          <p className="text-xs text-slate-500">{error}</p>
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
      <div className="min-h-screen bg-gradient-to-b from-[#EEF4FF] via-[#F4F7FC] to-[#FFFFFF] flex items-center justify-center p-4 font-bn-ador">
        <div className="max-w-sm w-full bg-white rounded-[28px] shadow-[0_24px_60px_-24px_rgba(29,78,216,0.25)] border border-[#DCE6F5] overflow-hidden text-center mudron-float-up">
          {/* Animated Hero Visual Stage */}
          <div
            className={`px-6 pt-7 pb-6 transition-colors duration-500 ${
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
              /* Animated Live Printing Sheet Illustration */
              <div className="relative w-28 h-24 mx-auto mb-3 flex items-center justify-center">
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

            <h1 className="text-xl font-extrabold leading-snug tracking-tight">
              {isCompleted
                ? 'আপনার ডকুমেন্টটি সফলভাবে প্রিন্ট হয়েছে'
                : isCancelled
                ? 'অর্ডারটি বাতিল হয়েছে'
                : isPrinting
                ? 'আপনার ডকুমেন্ট প্রিন্ট হচ্ছে...'
                : 'ফাইল সফলভাবে আপলোড হয়েছে'}
            </h1>
            <p className="text-xs text-white/90 mt-1 font-semibold">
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

          <div className="p-5 space-y-3.5">
            {/* Live Progress Bar while printing */}
            {!isCompleted && !isCancelled && (
              <div className="h-1.5 w-full rounded-full bg-blue-100 overflow-hidden">
                <div className="h-full w-2/5 rounded-full bg-gradient-to-r from-blue-500 to-cyan-400 mudron-progress-shimmer" />
              </div>
            )}

            {/* Token Number */}
            <div
              className={`inline-flex items-baseline gap-2 px-6 py-2.5 rounded-2xl border-2 ${
                isCompleted
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : 'bg-blue-50 border-blue-200 text-blue-700'
              }`}
            >
              <span className="text-xs font-bold">টোকেন নম্বর</span>
              <span className="text-3xl font-black tabular-nums tracking-tight">
                #{toBnNumber(submittedOrder.tokenNumber)}
              </span>
            </div>

            {/* 3-Step Animated Lifecycle Tracker */}
            {!isCancelled && (
              <div className="grid grid-cols-3 gap-1.5 text-[11px] font-bold">
                <div className="rounded-xl py-2 px-1.5 bg-emerald-50 text-emerald-700 border border-emerald-200 flex flex-col items-center gap-0.5">
                  <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                  <span>আপলোড</span>
                </div>

                <div
                  className={`rounded-xl py-2 px-1.5 border flex flex-col items-center gap-0.5 transition-colors ${
                    isCompleted
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : isPrinting
                      ? 'bg-blue-50 text-blue-700 border-blue-300'
                      : 'bg-slate-50 text-slate-500 border-slate-200'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] text-white ${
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
                  className={`rounded-xl py-2 px-1.5 border flex flex-col items-center gap-0.5 transition-colors ${
                    isCompleted
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                      : 'bg-slate-50 text-slate-400 border-slate-200'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] ${
                      isCompleted ? 'bg-white text-emerald-700' : 'bg-slate-300 text-white'
                    }`}
                  >
                    {isCompleted ? <Check className="w-3 h-3 stroke-[3]" /> : '৩'}
                  </span>
                  <span>সম্পন্ন</span>
                </div>
              </div>
            )}

            {/* Compact Summary Box */}
            <div className="rounded-2xl bg-[#F4F7FC] px-4 py-3 text-xs text-slate-700 space-y-1.5 text-left">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500 shrink-0">ফাইল</span>
                <span className="font-bold truncate">{submittedOrder.fileName}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">বিবরণ</span>
                <span className="font-bold tabular-nums">
                  {submittedOrder.paperSize === 'Legal' ? 'লিগ্যাল' : submittedOrder.paperSize} ·{' '}
                  {submittedOrder.colorMode === 'color' ? 'রঙিন' : 'সাদা-কালো'} ·{' '}
                  {toBnNumber(submittedOrder.pageCount)} পৃষ্ঠা × {toBnNumber(submittedOrder.copies)} কপি
                </span>
              </div>
              {submittedOrder.assignedPrinterName && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 shrink-0">প্রিন্টার</span>
                  <span className="font-bold text-blue-700 truncate">{submittedOrder.assignedPrinterName}</span>
                </div>
              )}
              <div className="flex justify-between pt-1.5 border-t border-slate-200/80">
                <span className="text-slate-600 font-bold">মোট বিল</span>
                <span className="font-black text-blue-700 tabular-nums">
                  {formatCurrency(submittedOrder.totalPrice, 'bn')}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setSubmittedOrder(null);
                setFile(null);
                setIsPdfFile(false);
                setPageCount(1);
                setCopies(1);
                setTrxId('');
              }}
              className="w-full min-h-[46px] rounded-2xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-extrabold shadow-sm cursor-pointer active:scale-[0.98] transition"
            >
              আরও একটি ফাইল প্রিন্ট করুন
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ==================== COMPACT ONE-PAGE MOBILE QR UPLOAD UI ====================
  return (
    <div className="min-h-screen bg-[#F0F4FC] flex flex-col justify-center sm:py-4 sm:px-3 font-bn-ador">
      <div className="w-full max-w-md mx-auto bg-white sm:rounded-[28px] sm:shadow-[0_18px_50px_-24px_rgba(15,23,42,0.22)] sm:border sm:border-[#DCE6F5] overflow-hidden flex flex-col min-h-screen sm:min-h-0">
        {/* Compact Gradient Header */}
        <header className="bg-gradient-to-br from-[#0F172A] via-[#1D4ED8] to-[#2563EB] text-white px-4 py-3 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Printer className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-[16px] font-black leading-tight truncate tracking-tight">
                {shop.shopName}
              </h1>
              <p className="text-[11px] text-blue-100 leading-tight truncate">
                নিজের ডকুমেন্ট নিজেই প্রিন্ট করুন
              </p>
            </div>
          </div>
          <span
            className={`text-[10.5px] font-bold px-2.5 py-1 rounded-full shrink-0 whitespace-nowrap ${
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

        {/* Single-Screen Balanced Form */}
        <form
          onSubmit={handleSubmit}
          className="flex-1 p-3.5 sm:p-4 flex flex-col justify-between gap-3"
        >
          <div className="space-y-3">
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => void handleFileChange(e.target.files?.[0] || null)}
            />

            {/* Compact Upload Zone */}
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className={`w-full px-4 py-3.5 rounded-2xl border-2 border-dashed flex items-center gap-3 text-left transition cursor-pointer active:scale-[0.99] ${
                file
                  ? 'border-blue-400 bg-blue-50/70'
                  : 'border-blue-300 bg-blue-50/50 hover:bg-blue-50'
              }`}
            >
              <div
                className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                  file ? 'bg-blue-600 text-white' : 'bg-white text-blue-600 border border-blue-200'
                }`}
              >
                {file ? <FileText className="w-5 h-5" /> : <Upload className="w-5 h-5" />}
              </div>
              <div className="min-w-0 flex-1">
                {file ? (
                  <>
                    <div className="text-xs font-extrabold text-slate-900 truncate">
                      {file.name}
                    </div>
                    <div className="text-[11px] font-bold text-blue-700 tabular-nums mt-0.5">
                      {formatBytes(file.size)} · সব {toBnNumber(pageCount)} পৃষ্ঠা প্রিন্ট হবে
                    </div>
                  </>
                ) : (
                  <>
                    <div className="text-[13.5px] font-extrabold text-slate-900">
                      PDF বা ছবি আপলোড করুন
                    </div>
                    <div className="text-[11px] text-slate-500">
                      ট্যাপ করে ফাইল বাছুন · A4 ও লিগ্যাল
                    </div>
                  </>
                )}
              </div>
              {file && (
                <span className="text-[10.5px] font-bold text-blue-600 bg-white px-2.5 py-1 rounded-lg border border-blue-200 shrink-0">
                  বদলান
                </span>
              )}
            </button>

            {/* Optional quick Scanner / Watermark Cleaner chips for photos */}
            {file && !isPdfFile && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPrepTool('scanner')}
                  className="min-h-[40px] px-2.5 rounded-xl bg-slate-50 border border-slate-200 hover:border-blue-400 text-xs font-bold text-slate-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ScanLine className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span>স্ক্যান ও সোজা</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrepTool('watermark')}
                  className="min-h-[40px] px-2.5 rounded-xl bg-slate-50 border border-slate-200 hover:border-emerald-400 text-xs font-bold text-slate-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Eraser className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>ওয়াটারমার্ক মুছুন</span>
                </button>
              </div>
            )}

            {/* Print Options Card (Compact 2-row grid) */}
            <div className="rounded-2xl bg-[#F6F8FC] border border-[#E6EDF7] p-3 space-y-2.5">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10.5px] font-bold text-slate-500 mb-1">
                    প্রিন্টের ধরন
                  </label>
                  <div className="grid grid-cols-2 gap-1">
                    {(['color', 'bw'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setColorMode(m)}
                        className={`min-h-[40px] rounded-xl text-xs font-extrabold border cursor-pointer transition ${
                          colorMode === m
                            ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-xs'
                            : 'bg-white text-slate-700 border-[#DCE6F5]'
                        }`}
                      >
                        {m === 'color' ? 'রঙিন' : 'সাদা-কালো'}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-[10.5px] font-bold text-slate-500 mb-1">
                    পেপার সাইজ
                  </label>
                  <div className="grid grid-cols-2 gap-1">
                    {(['A4', 'Legal'] as const).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setPaperSize(sz)}
                        className={`min-h-[40px] rounded-xl text-xs font-extrabold border cursor-pointer transition ${
                          paperSize === sz
                            ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-xs'
                            : 'bg-white text-slate-700 border-[#DCE6F5]'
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
                  <label className="block text-[10.5px] font-bold text-slate-500 mb-1">পাশ</label>
                  <select
                    value={sideMode}
                    onChange={(e) => setSideMode(e.target.value as MudronSideMode)}
                    className="w-full min-h-[40px] px-2 rounded-xl border border-[#DCE6F5] bg-white text-xs font-bold text-slate-800"
                  >
                    <option value="single">এক পাশে</option>
                    <option value="double">দুই পাশে</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10.5px] font-bold text-slate-500 mb-1">পৃষ্ঠা</label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={pageCount}
                    onChange={(e) => setPageCount(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full min-h-[40px] px-2.5 rounded-xl border border-[#DCE6F5] bg-white text-xs font-extrabold text-slate-900 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-bold text-slate-500 mb-1">কপি</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={copies}
                    onChange={(e) => setCopies(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full min-h-[40px] px-2.5 rounded-xl border border-[#DCE6F5] bg-white text-xs font-extrabold text-slate-900 tabular-nums"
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
                    className={`min-h-[40px] rounded-xl text-xs font-extrabold border cursor-pointer transition ${
                      paymentMethod === 'cash'
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                        : 'bg-white text-slate-700 border-[#DCE6F5]'
                    }`}
                  >
                    ক্যাশ
                  </button>
                )}
                {shop.allowBkash && (
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('bkash')}
                    className={`min-h-[40px] rounded-xl text-xs font-extrabold border cursor-pointer transition ${
                      paymentMethod === 'bkash'
                        ? 'bg-pink-600 text-white border-pink-600 shadow-xs'
                        : 'bg-white text-slate-700 border-[#DCE6F5]'
                    }`}
                  >
                    বিকাশ
                  </button>
                )}
                {shop.allowNagad && (
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('nagad')}
                    className={`min-h-[40px] rounded-xl text-xs font-extrabold border cursor-pointer transition ${
                      paymentMethod === 'nagad'
                        ? 'bg-orange-600 text-white border-orange-600 shadow-xs'
                        : 'bg-white text-slate-700 border-[#DCE6F5]'
                    }`}
                  >
                    নগদ
                  </button>
                )}
              </div>

              {paymentMethod === 'bkash' && (
                <div className="p-2.5 rounded-xl bg-pink-50 border border-pink-200 flex items-center gap-2 text-xs">
                  <span className="font-bold text-pink-800 whitespace-nowrap font-mono">
                    {shop.bkashNumber}
                  </span>
                  <input
                    type="text"
                    placeholder="বিকাশ TrxID লিখুন"
                    value={trxId}
                    onChange={(e) => setTrxId(e.target.value)}
                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white border border-pink-200 text-xs font-mono"
                  />
                </div>
              )}

              {paymentMethod === 'nagad' && (
                <div className="p-2.5 rounded-xl bg-orange-50 border border-orange-200 flex items-center gap-2 text-xs">
                  <span className="font-bold text-orange-800 whitespace-nowrap font-mono">
                    {shop.nagadNumber}
                  </span>
                  <input
                    type="text"
                    placeholder="নগদ TrxID লিখুন"
                    value={trxId}
                    onChange={(e) => setTrxId(e.target.value)}
                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white border border-orange-200 text-xs font-mono"
                  />
                </div>
              )}
            </div>

            {/* Optional Compact Contact Row */}
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="নাম (ঐচ্ছিক)"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="min-h-[38px] px-3 rounded-xl border border-[#DCE6F5] text-xs"
              />
              <input
                type="tel"
                placeholder="মোবাইল (ঐচ্ছিক)"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                className="min-h-[38px] px-3 rounded-xl border border-[#DCE6F5] text-xs"
              />
            </div>

            {error && (
              <div className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 px-3 py-2 rounded-xl">
                {error}
              </div>
            )}
          </div>

          {/* Bottom Summary + Animated Print Action */}
          <div className="space-y-2.5 pt-1">
            <div className="rounded-2xl bg-[#EEF4FF] border border-[#CFE0FF] px-4 py-2.5 flex items-center justify-between">
              <div>
                <div className="text-[11px] font-bold text-blue-800">মোট প্রিন্ট বিল</div>
                <div className="text-[10.5px] text-blue-600 tabular-nums">
                  {toBnNumber(price.sheets)} শিট × {toBnNumber(copies)} কপি × {formatCurrency(price.unitPrice, 'bn')}
                </div>
              </div>
              <div className="text-2xl font-black text-blue-700 tabular-nums">
                {formatCurrency(price.totalPrice, 'bn')}
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="relative overflow-hidden w-full min-h-[50px] rounded-2xl bg-gradient-to-r from-[#1D4ED8] to-[#2563EB] hover:from-[#1E40AF] hover:to-[#1D4ED8] text-white text-sm font-black shadow-md disabled:opacity-90 cursor-pointer flex items-center justify-center gap-2 transition active:scale-[0.98]"
            >
              {submitting ? (
                <>
                  <span className="absolute inset-0 bg-gradient-to-r from-transparent via-white/25 to-transparent mudron-progress-shimmer" />
                  <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
                  <span>আপলোড ও প্রিন্ট হচ্ছে...</span>
                </>
              ) : (
                <>
                  <Printer className="w-4.5 h-4.5 shrink-0" />
                  <span>
                    {shop.autoPrint
                      ? file
                        ? `এখনই প্রিন্ট করুন · ${toBnNumber(totalPagesToPrint)} পৃষ্ঠা`
                        : 'এখনই প্রিন্ট করুন (অটো প্রিন্ট)'
                      : 'প্রিন্ট অর্ডার পাঠান'}
                  </span>
                </>
              )}
            </button>

            <div className="flex items-center justify-center gap-1.5 text-[10.5px] font-semibold text-slate-400">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span>প্রিন্ট শেষে ফাইল স্বয়ংক্রিয়ভাবে মুছে ফেলা হয়।</span>
            </div>
          </div>
        </form>
      </div>

      {/* Full-Screen Optional Photo Prep Sheet (Scanner / Watermark Remover) */}
      {prepTool && file && !isPdfFile && (
        <div className="fixed inset-0 z-50 bg-white overflow-y-auto flex flex-col font-bn-ador">
          <div className="sticky top-0 z-20 px-4 py-3 bg-white border-b border-slate-200 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-extrabold text-sm text-slate-900">
              {prepTool === 'scanner' ? (
                <>
                  <ScanLine className="w-4 h-4 text-blue-600" />
                  <span>ডকুমেন্ট স্ক্যান ও সোজা করুন</span>
                </>
              ) : (
                <>
                  <Eraser className="w-4 h-4 text-emerald-600" />
                  <span>ওয়াটারমার্ক মুছে পরিষ্কার করুন</span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => setPrepTool(null)}
              className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 flex items-center justify-center text-slate-600 cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-3 sm:p-5 flex-1">
            {prepTool === 'scanner' ? (
              <DocumentScannerTool
                lang="bn"
                initialFiles={[file]}
                onBack={() => setPrepTool(null)}
                sendToPrintLabel="প্রিন্টে ফিরে যান"
                onSendToPrint={(readyPdf, pages) => {
                  setFile(readyPdf);
                  setIsPdfFile(true);
                  setPageCount(Math.max(1, pages));
                  setPrepTool(null);
                }}
              />
            ) : (
              <WatermarkRemoveTool
                lang="bn"
                initialFiles={[file]}
                onBack={() => setPrepTool(null)}
                sendToPrintLabel="প্রিন্টে ফিরে যান"
                onSendToPrint={(readyPdf, pages) => {
                  setFile(readyPdf);
                  setIsPdfFile(true);
                  setPageCount(Math.max(1, pages));
                  setPrepTool(null);
                }}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
};
