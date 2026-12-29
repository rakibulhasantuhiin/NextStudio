import React, { useEffect, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  MonitorSmartphone,
  Printer,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import {
  MudronColorMode,
  MudronPairingSession,
  MudronPaperSize,
  MudronPaymentMethod,
  MudronPrintOrder,
  MudronShopSettings,
  MudronSideMode,
} from '../../types/mudron';
import {
  buildMudronApiUrl,
  createLocalMudronOrder,
  downloadMudronAgentZipClient,
  getLocalOrderFileBlob,
  getMudronServerBaseUrl,
  mudronFetchJson,
} from '../../utils/mudronLocalStore';
import { calculateMudronPrice, formatBytes, formatCurrency, toBnNumber } from '../../utils/mudronUtils';

export function CounterOrderModal({
  open,
  onClose,
  lang,
  shop,
  localMode = false,
  initialFile = null,
  initialPageCount,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  lang: 'bn' | 'en';
  shop: MudronShopSettings;
  localMode?: boolean;
  initialFile?: File | null;
  initialPageCount?: number;
  onCreated: (order: MudronPrintOrder) => void;
}) {
  const isBn = lang === 'bn';
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(1);
  const [copies, setCopies] = useState(1);
  const [paperSize, setPaperSize] = useState<MudronPaperSize>('A4');
  const [colorMode, setColorMode] = useState<MudronColorMode>('color');
  const [sideMode, setSideMode] = useState<MudronSideMode>('single');
  const [paymentMethod, setPaymentMethod] = useState<MudronPaymentMethod>('cash');
  const [markPaid, setMarkPaid] = useState(true);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open && initialFile) {
      setFile(initialFile);
      setPaperSize('A4');
      setError('');
      if (initialPageCount && initialPageCount > 0) {
        setPageCount(initialPageCount);
      } else {
        void handleFileChange(initialFile);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialFile, initialPageCount]);

  if (!open) return null;

  const price = calculateMudronPrice(shop.pricing, {
    pageCount,
    copies,
    paperSize,
    colorMode,
    sideMode,
  });

  const handleFileChange = async (picked: File | null) => {
    setError('');
    setFile(picked);
    if (!picked) {
      setPageCount(1);
      return;
    }
    if (picked.type === 'application/pdf' || picked.name.toLowerCase().endsWith('.pdf')) {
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
      setError(isBn ? 'অনুগ্রহ করে একটি PDF বা ছবি ফাইল বাছুন।' : 'Please choose a PDF or image file.');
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
          paymentStatus: markPaid ? 'paid' : 'due',
          source: 'counter',
          customerName: customerName.trim() || undefined,
          customerPhone: customerPhone.trim() || undefined,
        });
        onCreated(created);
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
        fd.append('markPaid', markPaid ? '1' : '');
        fd.append('source', 'counter');
        if (customerName.trim()) fd.append('customerName', customerName.trim());
        if (customerPhone.trim()) fd.append('customerPhone', customerPhone.trim());

        const res = await mudronFetchJson<{ order?: MudronPrintOrder }>('/api/mudron/orders', {
          method: 'POST',
          body: fd,
        });
        if (!res.ok) {
          if (res.unavailable) {
            const created = await createLocalMudronOrder({
              file,
              pageCount,
              copies,
              paperSize,
              colorMode,
              sideMode,
              paymentMethod,
              paymentStatus: markPaid ? 'paid' : 'due',
              source: 'counter',
              customerName: customerName.trim() || undefined,
              customerPhone: customerPhone.trim() || undefined,
            });
            onCreated(created);
          } else {
            throw new Error(res.error || (isBn ? 'অর্ডার তৈরি ব্যর্থ হয়েছে।' : 'Failed to create order.'));
          }
        } else if (res.data.order) {
          onCreated(res.data.order);
        } else {
          throw new Error(isBn ? 'অর্ডার তৈরি ব্যর্থ হয়েছে।' : 'Failed to create order.');
        }
      }
      setFile(null);
      setPageCount(1);
      setCopies(1);
      setCustomerName('');
      setCustomerPhone('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 border border-[#E6EDF7] dark:border-slate-700 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E6EDF7] dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center">
              <Printer className="w-4.5 h-4.5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                {isBn ? 'নতুন কাউন্টার অর্ডার' : 'New Counter Print Order'}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isBn ? 'PDF বা ছবি দিয়ে সরাসরি প্রিন্ট কিউতে পাঠান' : 'Queue a PDF or photo directly from the counter'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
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
            className="w-full p-4 rounded-2xl border-2 border-dashed border-blue-300 dark:border-blue-700 bg-blue-50/50 dark:bg-blue-950/25 hover:bg-blue-50 dark:hover:bg-blue-950/40 flex flex-col items-center justify-center gap-1.5 transition cursor-pointer"
          >
            {file ? (
              <>
                <FileText className="w-6 h-6 text-blue-600 dark:text-blue-400" />
                <span className="text-xs font-bold text-slate-900 dark:text-white max-w-full truncate px-2">
                  {file.name}
                </span>
                <span className="text-[11px] text-slate-500">
                  {formatBytes(file.size)} · {isBn ? `${toBnNumber(pageCount)} পৃষ্ঠা` : `${pageCount} page(s)`}
                </span>
              </>
            ) : (
              <>
                <Upload className="w-6 h-6 text-blue-600 dark:text-blue-400" />
                <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  {isBn ? 'PDF বা ছবি বাছাই করুন' : 'Select PDF or Image File'}
                </span>
                <span className="text-[11px] text-slate-500">PDF, JPG, PNG, WebP (Max 40 MB)</span>
              </>
            )}
          </button>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                {isBn ? 'রঙের ধরন' : 'Color Mode'}
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {(['color', 'bw'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setColorMode(m)}
                    className={`py-2 px-2 rounded-xl text-xs font-bold border cursor-pointer transition ${
                      colorMode === m
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-[#E6EDF7] dark:border-slate-700'
                    }`}
                  >
                    {m === 'color' ? (isBn ? 'রঙিন' : 'Color') : isBn ? 'সাদা-কালো' : 'B&W'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                {isBn ? 'পেপার সাইজ' : 'Paper Size'}
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {(['A4', 'Legal'] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setPaperSize(sz)}
                    className={`py-2 rounded-xl text-xs font-bold border cursor-pointer transition ${
                      paperSize === sz
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-[#E6EDF7] dark:border-slate-700'
                    }`}
                  >
                    {sz === 'Legal' && isBn ? 'লিগ্যাল' : sz}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                {isBn ? 'পাশ' : 'Sides'}
              </label>
              <select
                value={sideMode}
                onChange={(e) => setSideMode(e.target.value as MudronSideMode)}
                className="w-full px-2.5 py-2 rounded-xl border border-[#E6EDF7] dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white"
              >
                <option value="single">{isBn ? 'এক পাশে' : 'Single'}</option>
                <option value="double">{isBn ? 'দুই পাশে' : 'Double'}</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                {isBn ? 'পৃষ্ঠা সংখ্যা' : 'Pages'}
              </label>
              <input
                type="number"
                min={1}
                max={500}
                value={pageCount}
                onChange={(e) => setPageCount(Math.max(1, Number(e.target.value) || 1))}
                className="w-full px-2.5 py-2 rounded-xl border border-[#E6EDF7] dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                {isBn ? 'কপি' : 'Copies'}
              </label>
              <input
                type="number"
                min={1}
                max={100}
                value={copies}
                onChange={(e) => setCopies(Math.max(1, Number(e.target.value) || 1))}
                className="w-full px-2.5 py-2 rounded-xl border border-[#E6EDF7] dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              placeholder={isBn ? 'গ্রাহকের নাম (ঐচ্ছিক)' : 'Customer name (optional)'}
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#E6EDF7] dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
            />
            <input
              type="tel"
              placeholder={isBn ? 'মোবাইল নম্বর (ঐচ্ছিক)' : 'Phone (optional)'}
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#E6EDF7] dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
            />
          </div>

          <div className="flex items-center justify-between gap-2 bg-[#F4F7FC] dark:bg-slate-800/70 rounded-2xl p-3">
            <div className="flex items-center gap-2">
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as MudronPaymentMethod)}
                className="px-2.5 py-1.5 rounded-lg border border-[#DCE6F5] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-100"
              >
                <option value="cash">{isBn ? 'ক্যাশ' : 'Cash'}</option>
                <option value="bkash">{isBn ? 'বিকাশ' : 'bKash'}</option>
                <option value="nagad">{isBn ? 'নগদ' : 'Nagad'}</option>
              </select>
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={markPaid}
                  onChange={(e) => setMarkPaid(e.target.checked)}
                  className="rounded accent-blue-600"
                />
                <span>{isBn ? 'পরিশোধিত' : 'Paid'}</span>
              </label>
            </div>
            <div className="text-right">
              <div className="text-[10.5px] font-semibold text-slate-500">
                {isBn ? 'মোট মূল্য' : 'Total'}
              </div>
              <div className="text-lg font-extrabold text-blue-600 dark:text-blue-400">
                {formatCurrency(price.totalPrice, lang)}
              </div>
            </div>
          </div>

          {error && (
            <div className="text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 px-3 py-2 rounded-xl">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-[#E6EDF7] dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              {isBn ? 'বাতিল' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm disabled:opacity-50 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>
                {submitting
                  ? isBn
                    ? 'পাঠানো হচ্ছে...'
                    : 'Queuing...'
                  : isBn
                  ? 'অর্ডার যুক্ত করুন'
                  : 'Add Print Order'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function ConnectComputerModal({
  open,
  onClose,
  lang,
  shopName,
  agentVersion,
  pairing,
  onGenerateCode,
  isGenerating,
  localMode = false,
  onDownloadAgent,
}: {
  open: boolean;
  onClose: () => void;
  lang: 'bn' | 'en';
  shopName: string;
  agentVersion: string;
  pairing: MudronPairingSession | null;
  onGenerateCode: () => void;
  isGenerating: boolean;
  localMode?: boolean;
  onDownloadAgent?: () => void;
}) {
  const isBn = lang === 'bn';
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (!open) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [open]);

  if (!open) return null;

  const remainingSec = pairing ? Math.max(0, Math.floor((pairing.expiresAt - now) / 1000)) : 0;
  const mins = Math.floor(remainingSec / 60);
  const secs = String(remainingSec % 60).padStart(2, '0');

  const copyCode = async () => {
    if (!pairing) return;
    try {
      await navigator.clipboard.writeText(pairing.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-2xl rounded-3xl bg-white dark:bg-slate-900 border border-[#E6EDF7] dark:border-slate-700 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E6EDF7] dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center">
              <MonitorSmartphone className="w-4.5 h-4.5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                {isBn ? 'কম্পিউটার ও প্রিন্টার যুক্ত করুন' : 'Connect Shop PC & Printers'}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isBn
                  ? 'Canon G2010 সহ উইন্ডোজে যুক্ত সব প্রিন্টার নিজে থেকেই চালু হবে'
                  : 'Auto-detects Canon G2010 series and all installed Windows printers'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-5 max-h-[82vh] overflow-y-auto">
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-[#F4F7FC] dark:bg-slate-800/70 border border-[#E6EDF7] dark:border-slate-700 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                  {isBn ? '১. ৬ সংখ্যার পেয়ারিং কোড' : '1. 6-Digit Pairing Code'}
                </span>
                <button
                  type="button"
                  onClick={onGenerateCode}
                  disabled={isGenerating}
                  className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 ${isGenerating ? 'animate-spin' : ''}`} />
                  <span>{isBn ? 'নতুন কোড' : 'New Code'}</span>
                </button>
              </div>

              {pairing && remainingSec > 0 ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800 rounded-xl px-4 py-3">
                    <span className="text-2xl font-mono font-extrabold tracking-[0.25em] text-blue-600 dark:text-blue-400">
                      {pairing.code}
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyCode()}
                      className="p-2 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-300 hover:bg-blue-100 cursor-pointer"
                      title={isBn ? 'কপি করুন' : 'Copy'}
                    >
                      {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {isBn
                      ? `মেয়াদ বাকি: ${toBnNumber(mins)}:${toBnNumber(secs)} মিনিট`
                      : `Expires in ${mins}:${secs}`}
                  </p>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onGenerateCode}
                  disabled={isGenerating}
                  className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {isBn ? 'পেয়ারিং কোড তৈরি করুন' : 'Generate Pairing Code'}
                </button>
              )}
            </div>

            <div className="space-y-2.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              <div className="font-extrabold text-slate-900 dark:text-white">
                {isBn ? '২. যেভাবে কম্পিউটারে চালু করবেন:' : '2. How to run on Windows PC:'}
              </div>
              <ol className="list-decimal list-inside space-y-1.5 text-[11.5px]">
                <li>
                  {isBn
                    ? 'নিচের “এজেন্ট ডাউনলোড” বাটনে ক্লিক করে ইনস্টলার ফাইলটি নামান (কোনো ZIP নেই)।'
                    : 'Click Download Agent below to download the single installer (no ZIP).'}
                </li>
                <li>
                  {isBn
                    ? 'ডাউনলোড হওয়া ফাইলটি চালু করলেই MudronAgent.exe সেটআপ হয়ে ডেস্কটপে শর্টকাট চলে আসবে।'
                    : 'Open the downloaded file to install MudronAgent.exe & create the Desktop Mudron shortcut.'}
                </li>
                <li>
                  {isBn
                    ? '৬ সংখ্যার কোডটি দিয়ে Connect Agent চাপুন—যুক্ত হলে Canon G2010 সহ সব প্রিন্টার চলে আসবে।'
                    : 'Enter the 6-digit code and click Connect Agent—all printers appear automatically.'}
                </li>
                <li>
                  {isBn
                    ? 'টাস্ক ম্যানেজার স্টার্টআপে অটো-রান সেট হয়ে থাকবে—কম্পিউটার অন করলেই আজীবন চলবে।'
                    : 'Registered in Task Manager Startup—runs silently every time Windows starts.'}
                </li>
              </ol>

              <button
                type="button"
                onClick={() => {
                  if (onDownloadAgent) {
                    onDownloadAgent();
                  } else if (localMode) {
                    void downloadMudronAgentZipClient({
                      serverUrl: getMudronServerBaseUrl() || window.location.origin,
                      shopName,
                      pairingCode: pairing?.code,
                    });
                  } else {
                    window.location.href = buildMudronApiUrl('/api/mudron/agent/download');
                  }
                }}
                className="mt-2 w-full py-2.5 px-4 rounded-xl bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{isBn ? 'এজেন্ট ডাউনলোড' : 'Download Agent'}</span>
              </button>
            </div>
          </div>

          {/* Crisp preview of the Windows Tray Agent popup matching user screenshot */}
          <div className="flex flex-col justify-between gap-3">
            <div className="rounded-2xl border border-[#DCE6F5] dark:border-slate-700 bg-gradient-to-b from-blue-50/70 to-white dark:from-slate-800 dark:to-slate-900 shadow-lg overflow-hidden">
              <div className="px-4 py-2.5 border-b border-[#E6EDF7] dark:border-slate-700 bg-white/90 dark:bg-slate-900 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-md bg-blue-600 text-white flex items-center justify-center text-[10px] font-black">
                    M
                  </span>
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    {isBn ? 'মুদ্রণ প্রিন্ট এজেন্ট' : 'Mudron Print Agent'}
                  </span>
                </div>
                <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                  {isBn ? 'অটো-স্টার্ট' : 'Auto-Start'}
                </span>
              </div>
              <div className="p-6 text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
                    {isBn ? 'যুক্ত হয়েছে!' : 'Connected!'}
                  </h4>
                  <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                    {isBn ? `দোকান: ${shopName}` : `Shop: ${shopName}`}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed pt-1">
                    {isBn
                      ? 'এখন ড্যাশবোর্ডের ডিভাইস পেজে এই কম্পিউটারের প্রিন্টারগুলো চালু করুন। এজেন্টটি টাস্কবারের কোণে (ট্রে) চলতে থাকবে।'
                      : 'Now enable this PC’s printers on the Devices page. The agent will keep running quietly in your taskbar system tray.'}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-2">
                  <span className="py-2 rounded-lg bg-blue-600 text-white text-[11px] font-bold">
                    {isBn ? 'ড্যাশবোর্ড খুলুন' : 'Open Dashboard'}
                  </span>
                  <span className="py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-[11px] font-bold">
                    {isBn ? 'বন্ধ করুন' : 'Run in Tray'}
                  </span>
                </div>
              </div>
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400 bg-blue-50/70 dark:bg-slate-800/60 border border-blue-100 dark:border-slate-700 rounded-xl p-3 leading-relaxed">
              {isBn
                ? 'টিপস: কোনো এজেন্ট ছাড়াও অর্ডার কার্ডের "সরাসরি প্রিন্ট" বাটনে ক্লিক করে ব্রাউজার থেকেই Canon G2010 বা যেকোনো প্রিন্টারে প্রিন্ট করতে পারবেন। (ZIP-এর ভেতরের SETUP-GUIDE-BN.txt এ .EXE বানানোর কমান্ডও দেওয়া আছে।)'
                : 'Tip: Even without the tray agent, click "Direct Print" on any order to print straight from your browser to Canon G2010 or any connected printer. (See SETUP-GUIDE-BN.txt inside the ZIP for optional .EXE packaging.)'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function OrderFilePreviewModal({
  order,
  onClose,
  lang,
  onDirectPrint,
  localMode = false,
}: {
  order: MudronPrintOrder | null;
  onClose: () => void;
  lang: 'bn' | 'en';
  onDirectPrint: (order: MudronPrintOrder) => void;
  localMode?: boolean;
}) {
  const [resolvedUrl, setResolvedUrl] = useState<string>('');

  useEffect(() => {
    if (!order || order.fileDeleted) {
      setResolvedUrl('');
      return;
    }
    let objectUrl = '';
    let active = true;
    if (localMode || order.id.startsWith('loc-')) {
      void getLocalOrderFileBlob(order.id).then((blob) => {
        if (!active) return;
        if (blob) {
          objectUrl = URL.createObjectURL(blob);
          setResolvedUrl(objectUrl);
        } else {
          setResolvedUrl('');
        }
      });
    } else {
      setResolvedUrl(buildMudronApiUrl(`/api/mudron/orders/${order.id}/file`));
    }
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [order, localMode]);

  if (!order) return null;
  const isBn = lang === 'bn';
  const fileUrl = resolvedUrl;
  const isImage = order.mimeType.startsWith('image/');

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-3xl h-[85vh] rounded-3xl bg-white dark:bg-slate-900 border border-[#E6EDF7] dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E6EDF7] dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
              #{isBn ? toBnNumber(order.tokenNumber) : order.tokenNumber} · {order.fileName}
            </h3>
            <p className="text-[11px] text-slate-500">
              {order.paperSize} · {order.colorMode === 'color' ? (isBn ? 'রঙিন' : 'Color') : isBn ? 'সাদা-কালো' : 'B&W'} · {order.copies}x
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {!order.fileDeleted && (
              <>
                <a
                  href={fileUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-xl border border-[#E6EDF7] dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{isBn ? 'নতুন ট্যাবে' : 'Open'}</span>
                </a>
                <button
                  type="button"
                  onClick={() => onDirectPrint(order)}
                  className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{isBn ? 'প্রিন্ট' : 'Print'}</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="flex-1 bg-slate-100 dark:bg-slate-950 flex items-center justify-center overflow-auto p-4">
          {order.fileDeleted ? (
            <div className="text-center space-y-2 text-slate-500">
              <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
              <p className="text-sm font-bold">
                {isBn
                  ? 'প্রিন্ট শেষে নিরাপত্তা স্বার্থে ফাইলটি মুছে ফেলা হয়েছে।'
                  : 'File was automatically deleted after printing for customer privacy.'}
              </p>
            </div>
          ) : !fileUrl ? (
            <div className="text-center space-y-2 text-slate-500">
              <FileText className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-xs font-bold">
                {isBn ? 'ফাইল লোড হচ্ছে বা পাওয়া যায়নি।' : 'Loading file or file unavailable.'}
              </p>
            </div>
          ) : isImage ? (
            <img src={fileUrl} alt={order.fileName} className="max-w-full max-h-full rounded-lg shadow-lg" />
          ) : (
            <iframe src={fileUrl} title={order.fileName} className="w-full h-full rounded-lg bg-white" />
          )}
        </div>
      </div>
    </div>
  );
}
