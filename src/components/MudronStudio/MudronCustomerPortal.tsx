import React, { useEffect, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import {
  CheckCircle2,
  Eraser,
  FileText,
  Printer,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Upload,
  X,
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
  const [isPdfFile, setIsPdfFile] = useState(false);

  // Live order status polling for real-time Auto-Print progress on mobile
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
      setError('অনুগ্রহ করে আপনার PDF বা ছবি ফাইল সিলেক্ট করুন।');
      return;
    }
    if ((paymentMethod === 'bkash' || paymentMethod === 'nagad') && !trxId.trim()) {
      setError('অনুগ্রহ করে বিকাশ/নগদ TrxID লিখুন অথবা কাউন্টারে ক্যাশ বেছে নিন।');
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
              ? 'প্রিন্ট সার্ভারের সাথে সংযোগ বিচ্ছিন্ন। অনুগ্রহ করে আবার চেষ্টা করুন বা কাউন্টারে জানান।'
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
      <div className="min-h-screen bg-[#F4F7FC] flex items-center justify-center p-4">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-600">
          <RefreshCw className="w-4 h-4 animate-spin text-blue-600" />
          <span>লোড হচ্ছে...</span>
        </div>
      </div>
    );
  }

  if (!shop) {
    return (
      <div className="min-h-screen bg-[#F4F7FC] flex items-center justify-center p-4">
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

  if (submittedOrder) {
    const isCompleted = submittedOrder.status === 'completed';
    const isPrinting = submittedOrder.status === 'printing';
    const isCancelled = submittedOrder.status === 'cancelled';

    return (
      <div className="min-h-screen bg-[#F4F7FC] flex items-center justify-center p-4 font-sans">
        <div className="max-w-md w-full bg-white rounded-3xl shadow-xl border border-[#DCE6F5] overflow-hidden text-center">
          <div className={`${isCancelled ? 'bg-rose-600' : isCompleted ? 'bg-emerald-600' : 'bg-[#2563EB]'} text-white py-5 px-6 space-y-1 transition-colors`}>
            <CheckCircle2 className="w-10 h-10 mx-auto" />
            <h1 className="text-lg font-black">
              {isCompleted
                ? 'প্রিন্ট সম্পন্ন! কাগজ সংগ্রহ করুন'
                : isPrinting
                ? 'প্রিন্ট হচ্ছে... একটু অপেক্ষা করুন'
                : isCancelled
                ? 'অর্ডারটি বাতিল হয়েছে'
                : 'আপনার অর্ডার সফলভাবে জমা হয়েছে!'}
            </h1>
            <p className="text-xs text-white/90">{shop.shopName}</p>
          </div>
          <div className="p-6 space-y-4">
            <div className="inline-block px-7 py-4 rounded-2xl bg-blue-50 border-2 border-blue-200">
              <div className="text-[11px] font-bold text-blue-700">আপনার টোকেন নম্বর</div>
              <div className="text-4xl font-black text-blue-700 tracking-tight mt-0.5">
                #{toBnNumber(submittedOrder.tokenNumber)}
              </div>
            </div>

            {!isCancelled && (
              <div className="grid grid-cols-3 gap-2 text-[10.5px] font-bold">
                <div className="rounded-xl p-2 bg-emerald-50 text-emerald-700 border border-emerald-200">
                  ১. অর্ডার গৃহীত
                </div>
                <div
                  className={`rounded-xl p-2 border ${
                    isPrinting || isCompleted
                      ? 'bg-blue-50 text-blue-700 border-blue-200'
                      : 'bg-slate-50 text-slate-400 border-slate-200'
                  }`}
                >
                  {isPrinting ? '২. প্রিন্ট হচ্ছে...' : '২. প্রিন্টারে যাচ্ছে'}
                </div>
                <div
                  className={`rounded-xl p-2 border ${
                    isCompleted
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-slate-50 text-slate-400 border-slate-200'
                  }`}
                >
                  ৩. সম্পন্ন
                </div>
              </div>
            )}

            <div className="rounded-2xl bg-[#F4F7FC] p-4 text-xs text-slate-700 space-y-1.5 text-left">
              <div className="flex justify-between gap-2">
                <span className="text-slate-500">ফাইল:</span>
                <span className="font-bold truncate">{submittedOrder.fileName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">মাপ ও ধরন:</span>
                <span className="font-bold tabular-nums">
                  {submittedOrder.paperSize === 'Legal' ? 'লিগ্যাল' : submittedOrder.paperSize} · {submittedOrder.colorMode === 'color' ? 'রঙিন' : 'সাদা-কালো'} · {toBnNumber(submittedOrder.pageCount)} পৃষ্ঠা × {toBnNumber(submittedOrder.copies)} কপি
                </span>
              </div>
              {submittedOrder.assignedPrinterName && (
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">প্রিন্টার:</span>
                  <span className="font-bold text-blue-700 truncate">{submittedOrder.assignedPrinterName}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500">মোট বিল:</span>
                <span className="font-black text-blue-700">{formatCurrency(submittedOrder.totalPrice, 'bn')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">অবস্থা:</span>
                <span className={`font-bold ${isCompleted ? 'text-emerald-700' : isPrinting ? 'text-blue-700' : isCancelled ? 'text-rose-700' : 'text-amber-700'}`}>
                  {isCompleted
                    ? 'প্রিন্ট সম্পন্ন হয়েছে!'
                    : isPrinting
                    ? 'স্বয়ংক্রিয়ভাবে প্রিন্টারে পাঠানো হয়েছে'
                    : isCancelled
                    ? 'বাতিল হয়েছে'
                    : shop.autoPrint
                    ? 'প্রিন্টারে পাঠানো হচ্ছে...'
                    : 'কাউন্টার অনুমোদনের অপেক্ষায়'}
                </span>
              </div>
            </div>
            <p className="text-[11.5px] text-slate-500 leading-relaxed">
              কাউন্টারে এই টোকেন নম্বর দেখিয়ে আপনার প্রিন্ট সংগ্রহ করুন। প্রিন্ট শেষ হলেই আপনার ফাইল স্বয়ংক্রিয়ভাবে মুছে ফেলা হবে।
            </p>
            <button
              type="button"
              onClick={() => {
                setSubmittedOrder(null);
                setFile(null);
                setPageCount(1);
                setCopies(1);
                setTrxId('');
              }}
              className="w-full py-3 rounded-2xl bg-[#2563EB] text-white text-xs font-extrabold cursor-pointer"
            >
              আরও একটি ফাইল প্রিন্ট করুন
            </button>
          </div>
        </div>
      </div>
    );
  }

  const totalPagesToPrint = pageCount * copies;

  return (
    <div className="min-h-screen bg-[#F4F7FC] pb-24 sm:py-6 sm:px-4 font-sans">
      <div className="max-w-md mx-auto bg-white sm:rounded-3xl sm:shadow-xl sm:border sm:border-[#DCE6F5] overflow-hidden min-h-screen sm:min-h-0">
        {/* Compact Sticky Mobile Header */}
        <header className="sticky top-0 z-30 bg-gradient-to-br from-[#0F172A] via-[#1D4ED8] to-[#2563EB] text-white px-4 py-3.5 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-white/15 backdrop-blur-xs flex items-center justify-center shrink-0">
                <Printer className="w-4.5 h-4.5" />
              </div>
              <div className="min-w-0">
                <h1 className="text-base font-black tracking-tight truncate leading-tight">{shop.shopName}</h1>
                <p className="text-[11px] text-blue-100/90 truncate">মুদ্রণ · সেল্ফ প্রিন্ট</p>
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
          </div>
        </header>

        <form id="mudron-mobile-print-form" onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-4">
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => void handleFileChange(e.target.files?.[0] || null)}
          />

          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className={`w-full p-5 min-h-[112px] rounded-2xl border-2 border-dashed flex flex-col items-center justify-center gap-1.5 transition cursor-pointer active:scale-[0.99] ${
              file
                ? 'border-blue-400 bg-blue-50/70'
                : 'border-blue-300 bg-blue-50/50 hover:bg-blue-50'
            }`}
          >
            {file ? (
              <>
                <FileText className="w-7 h-7 text-blue-600" />
                <span className="text-xs font-extrabold text-slate-900 max-w-full truncate px-2">
                  {file.name}
                </span>
                <span className="text-[11.5px] font-bold text-blue-700 tabular-nums">
                  {formatBytes(file.size)} · সম্পূর্ণ {toBnNumber(pageCount)} পৃষ্ঠা প্রিন্ট হবে
                </span>
                <span className="text-[10.5px] text-slate-500">পরিবর্তন করতে ট্যাপ করুন</span>
              </>
            ) : (
              <>
                <Upload className="w-7 h-7 text-blue-600" />
                <span className="text-sm font-extrabold text-slate-900">
                  আপনার PDF বা ছবি আপলোড করুন
                </span>
                <span className="text-[11px] text-slate-500">
                  সব পৃষ্ঠার PDF ও ছবি · A4 / লিগ্যাল
                </span>
              </>
            )}
          </button>

          {/* Optional inline Document Scanner / Watermark Cleaner strip for uploaded photos */}
          {file && !isPdfFile && (
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 space-y-2">
              <div className="text-[11px] font-bold text-slate-600">
                ছবিটি আরও পরিষ্কার করতে চান? (ঐচ্ছিক)
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPrepTool('scanner')}
                  className="min-h-[44px] px-3 rounded-xl bg-white border border-slate-200 hover:border-blue-400 text-xs font-extrabold text-slate-800 inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98]"
                >
                  <ScanLine className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>স্ক্যান ও সোজা</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrepTool('watermark')}
                  className="min-h-[44px] px-3 rounded-xl bg-white border border-slate-200 hover:border-blue-400 text-xs font-extrabold text-slate-800 inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98]"
                >
                  <Eraser className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>ওয়াটারমার্ক মুছুন</span>
                </button>
              </div>
            </div>
          )}

          {file && isPdfFile && pageCount > 1 && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-emerald-800">
                মাল্টি-পেজ PDF শনাক্ত হয়েছে
              </span>
              <span className="font-black text-emerald-700 tabular-nums">
                সব {toBnNumber(pageCount)} পৃষ্ঠা প্রিন্ট হবে
              </span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-extrabold text-slate-700 mb-1.5">প্রিন্টের ধরন</label>
              <div className="grid grid-cols-2 gap-1.5">
                {(['color', 'bw'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setColorMode(m)}
                    className={`min-h-[44px] rounded-xl text-xs font-extrabold border cursor-pointer transition active:scale-[0.98] ${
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
              <label className="block text-[11px] font-extrabold text-slate-700 mb-1.5">পেপার সাইজ</label>
              <div className="grid grid-cols-2 gap-1.5">
                {(['A4', 'Legal'] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setPaperSize(sz)}
                    className={`min-h-[44px] rounded-xl text-xs font-extrabold border cursor-pointer transition active:scale-[0.98] ${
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

          <div className="grid grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] font-extrabold text-slate-700 mb-1">কোন পাশে</label>
              <select
                value={sideMode}
                onChange={(e) => setSideMode(e.target.value as MudronSideMode)}
                className="w-full px-2 py-2.5 rounded-xl border border-[#DCE6F5] text-xs font-bold text-slate-800"
              >
                <option value="single">এক পাশে</option>
                <option value="double">দুই পাশে</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-extrabold text-slate-700 mb-1">পৃষ্ঠা</label>
              <input
                type="number"
                min={1}
                max={500}
                value={pageCount}
                onChange={(e) => setPageCount(Math.max(1, Number(e.target.value) || 1))}
                className="w-full px-2.5 py-2.5 rounded-xl border border-[#DCE6F5] text-xs font-extrabold text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-extrabold text-slate-700 mb-1">কপি</label>
              <input
                type="number"
                min={1}
                max={100}
                value={copies}
                onChange={(e) => setCopies(Math.max(1, Number(e.target.value) || 1))}
                className="w-full px-2.5 py-2.5 rounded-xl border border-[#DCE6F5] text-xs font-extrabold text-slate-900"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-[11px] font-extrabold text-slate-700">পেমেন্ট পদ্ধতি</label>
            <div className="grid grid-cols-3 gap-1.5">
              {shop.allowCash && (
                <button
                  type="button"
                  onClick={() => setPaymentMethod('cash')}
                  className={`py-2 rounded-xl text-xs font-extrabold border cursor-pointer ${
                    paymentMethod === 'cash'
                      ? 'bg-emerald-600 text-white border-emerald-600'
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
                  className={`py-2 rounded-xl text-xs font-extrabold border cursor-pointer ${
                    paymentMethod === 'bkash'
                      ? 'bg-pink-600 text-white border-pink-600'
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
                  className={`py-2 rounded-xl text-xs font-extrabold border cursor-pointer ${
                    paymentMethod === 'nagad'
                      ? 'bg-orange-600 text-white border-orange-600'
                      : 'bg-white text-slate-700 border-[#DCE6F5]'
                  }`}
                >
                  নগদ
                </button>
              )}
            </div>

            {paymentMethod === 'bkash' && (
              <div className="p-3 rounded-xl bg-pink-50 border border-pink-200 space-y-2 text-xs">
                <div className="font-bold text-pink-800">
                  বিকাশ ({shop.bkashType === 'merchant' ? 'Payment' : 'Send Money'}): <span className="font-mono">{shop.bkashNumber}</span>
                </div>
                <input
                  type="text"
                  placeholder="বিকাশ TrxID লিখুন"
                  value={trxId}
                  onChange={(e) => setTrxId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-white border border-pink-200 text-xs font-mono"
                />
              </div>
            )}

            {paymentMethod === 'nagad' && (
              <div className="p-3 rounded-xl bg-orange-50 border border-orange-200 space-y-2 text-xs">
                <div className="font-bold text-orange-800">
                  নগদ নম্বর: <span className="font-mono">{shop.nagadNumber}</span>
                </div>
                <input
                  type="text"
                  placeholder="নগদ TrxID লিখুন"
                  value={trxId}
                  onChange={(e) => setTrxId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-white border border-orange-200 text-xs font-mono"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="text"
              placeholder="আপনার নাম (ঐচ্ছিক)"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#DCE6F5] text-xs"
            />
            <input
              type="tel"
              placeholder="মোবাইল নম্বর (ঐচ্ছিক)"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#DCE6F5] text-xs"
            />
          </div>

          <div className="rounded-2xl bg-[#EEF4FF] border border-[#CFE0FF] px-4 py-3 flex items-center justify-between">
            <div>
              <div className="text-[11px] font-bold text-blue-800">মোট প্রিন্ট বিল</div>
              <div className="text-[10.5px] text-blue-600 tabular-nums">
                {toBnNumber(price.sheets)} শিট × {toBnNumber(copies)} কপি × {formatCurrency(price.unitPrice, 'bn')}
              </div>
            </div>
            <div className="text-2xl font-black text-blue-700 tabular-nums">{formatCurrency(price.totalPrice, 'bn')}</div>
          </div>

          {error && (
            <div className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 px-3 py-2.5 rounded-xl">
              {error}
            </div>
          )}

          {/* Desktop inline submit CTA */}
          <button
            type="submit"
            disabled={submitting}
            className="hidden sm:flex w-full min-h-[50px] rounded-2xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-black shadow-md disabled:opacity-50 cursor-pointer items-center justify-center gap-2 transition active:scale-[0.98]"
          >
            <Printer className="w-4.5 h-4.5" />
            <span>
              {submitting
                ? 'প্রিন্টারে পাঠানো হচ্ছে...'
                : shop.autoPrint
                ? `এখনই প্রিন্ট করুন · সম্পূর্ণ ${toBnNumber(totalPagesToPrint)} পৃষ্ঠা`
                : 'প্রিন্ট অর্ডার পাঠান'}
            </span>
          </button>

          <div className="flex items-center justify-center gap-1.5 text-[10.5px] font-semibold text-slate-400">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            <span>প্রিন্ট শেষে আপনার ফাইল স্বয়ংক্রিয়ভাবে মুছে ফেলা হয়।</span>
          </div>
        </form>
      </div>

      {/* Mobile Sticky Bottom Thumb-Zone CTA */}
      <div className="sm:hidden fixed bottom-0 left-0 right-0 z-30 p-3.5 bg-white/95 backdrop-blur-md border-t border-[#DCE6F5] shadow-[0_-8px_24px_-12px_rgba(15,23,42,0.2)]">
        <button
          type="submit"
          form="mudron-mobile-print-form"
          disabled={submitting}
          className="w-full min-h-[48px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-black shadow-md disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2 active:scale-[0.98] transition"
        >
          <Printer className="w-4 h-4 shrink-0" />
          <span className="truncate">
            {submitting
              ? 'প্রিন্টারে পাঠানো হচ্ছে...'
              : shop.autoPrint
              ? file
                ? `এখনই প্রিন্ট · ${toBnNumber(totalPagesToPrint)} পৃষ্ঠা (${formatCurrency(price.totalPrice, 'bn')})`
                : 'এখনই প্রিন্ট করুন (অটো প্রিন্ট)'
              : 'প্রিন্ট অর্ডার পাঠান'}
          </span>
        </button>
      </div>

      {/* Full-Screen Optional Photo Prep Sheet (Scanner / Watermark Remover) */}
      {prepTool && file && !isPdfFile && (
        <div className="fixed inset-0 z-50 bg-white overflow-y-auto flex flex-col">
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
