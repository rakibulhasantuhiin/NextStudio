import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Gift,
  KeyRound,
  LayoutGrid,
  ListOrdered,
  Megaphone,
  Monitor,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Save,
  Settings,
  Share2,
  Store,
  Tag,
  Trash2,
  TrendingUp,
  Volume2,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import {
  MudronDashboardSnapshot,
  MudronOrderStatus,
  MudronPrintOrder,
  MudronShopSettings,
} from '../../types/mudron';
import {
  buildCustomerUploadUrl,
  formatBytes,
  formatCurrency,
  formatDateOnly,
  formatDateTimeShort,
  isSameDay,
  playMudronOrderChime,
  toBnNumber,
} from '../../utils/mudronUtils';
import {
  ConnectComputerModal,
  CounterOrderModal,
  OrderFilePreviewModal,
} from './MudronModals';
import { QrCodeSvg } from './QrCodeSvg';
import { generateQrSvgPath } from '../../utils/qrCodeGenerator';
import {
  buildMudronApiUrl,
  deleteLocalMudronOrder,
  downloadMudronAgentZipClient,
  getLocalOrderFileBlob,
  getMudronServerBaseUrl,
  loadLocalMudronSnapshot,
  mudronFetchJson,
  saveLocalMudronShopPatch,
  setMudronServerBaseUrl,
  updateLocalMudronOrder,
} from '../../utils/mudronLocalStore';

type MudronNavTab =
  | 'overview'
  | 'orders'
  | 'devices'
  | 'qr'
  | 'billing'
  | 'refer'
  | 'settings';

type MudronOrderFilterTab = 'pending' | 'completed' | 'cancelled';
type MudronSettingsTab = 'shop' | 'pricing' | 'payment';

interface MudronWorkspaceProps {
  lang: 'bn' | 'en';
}

export const MudronWorkspace: React.FC<MudronWorkspaceProps> = ({ lang }) => {
  const isBn = lang === 'bn';
  const [activeTab, setActiveTab] = useState<MudronNavTab>('overview');
  const [orderTab, setOrderTab] = useState<MudronOrderFilterTab>('pending');
  const [settingsTab, setSettingsTab] = useState<MudronSettingsTab>('shop');

  const [snapshot, setSnapshot] = useState<MudronDashboardSnapshot | null>(null);
  const [backendMode, setBackendMode] = useState<'server' | 'local'>('server');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toast, setToast] = useState<string>('');

  const [showServerConfig, setShowServerConfig] = useState(false);
  const [serverUrlInput, setServerUrlInput] = useState(() => getMudronServerBaseUrl());
  const [serverUrlVersion, setServerUrlVersion] = useState(0);

  const [counterModalOpen, setCounterModalOpen] = useState(false);
  const [connectModalOpen, setConnectModalOpen] = useState(false);
  const [previewOrder, setPreviewOrder] = useState<MudronPrintOrder | null>(null);
  const [isGeneratingPair, setIsGeneratingPair] = useState(false);

  // Settings form draft
  const [draftShop, setDraftShop] = useState<MudronShopSettings | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? '' : prev));
    }, 3200);
  }, []);

  const fetchState = useCallback(async () => {
    const res = await mudronFetchJson<MudronDashboardSnapshot>('/api/mudron/state');
    if (res.ok) {
      setBackendMode('server');
      setSnapshot(res.data);
      setDraftShop((prev) => prev || res.data.shop);
      setError('');
    } else if (res.unavailable) {
      const localSnap = loadLocalMudronSnapshot();
      setBackendMode('local');
      setSnapshot(localSnap);
      setDraftShop((prev) => prev || localSnap.shop);
      setError('');
    } else {
      setError(res.error || 'Unable to connect to Mudron server');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void fetchState();
  }, [fetchState, serverUrlVersion]);

  useEffect(() => {
    if (backendMode !== 'server') return;
    const poll = setInterval(() => void fetchState(), 12000);

    let es: EventSource | null = null;
    try {
      es = new EventSource(buildMudronApiUrl('/api/mudron/events'));
      es.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data) as { type: string; payload?: MudronPrintOrder };
          if (msg.type === 'order-created' && msg.payload) {
            if (draftShop?.soundEnabled ?? true) {
              playMudronOrderChime();
            }
            showToast(
              isBn
                ? `নতুন অর্ডার #${toBnNumber(msg.payload.tokenNumber)}: ${msg.payload.fileName}`
                : `New order #${msg.payload.tokenNumber}: ${msg.payload.fileName}`
            );
            void fetchState();
          } else if (
            msg.type === 'order-updated' ||
            msg.type === 'order-deleted' ||
            msg.type === 'device-updated' ||
            msg.type === 'device-deleted' ||
            msg.type === 'settings-updated' ||
            msg.type === 'pairing-created'
          ) {
            void fetchState();
          }
        } catch {
          // ignore malformed SSE
        }
      };
      es.onerror = () => {
        // Avoid noisy reconnect loops if proxy/SSE is unsupported
        es?.close();
      };
    } catch {
      // EventSource unsupported -> polling handles updates
    }

    return () => {
      clearInterval(poll);
      es?.close();
    };
  }, [backendMode, fetchState, showToast, isBn, draftShop?.soundEnabled, serverUrlVersion]);

  const shop = snapshot?.shop;
  const orders = snapshot?.orders || [];
  const devices = snapshot?.devices || [];
  const agentVersion = snapshot?.agentVersion || 'v1.4.0';

  const customerUrl = useMemo(
    () => buildCustomerUploadUrl(shop?.shopSlug || 'tawakkul-corner'),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [shop?.shopSlug, serverUrlVersion]
  );

  // Derived real stats from live orders & paired devices
  const stats = useMemo(() => {
    const now = Date.now();
    const todayOrders = orders.filter((o) => isSameDay(o.createdAt, now) && o.status !== 'cancelled');
    const todayIncome = todayOrders.reduce((acc, o) => acc + o.totalPrice, 0);
    const todayCashDue = todayOrders
      .filter((o) => o.paymentMethod === 'cash' && o.paymentStatus === 'due')
      .reduce((acc, o) => acc + o.totalPrice, 0);
    const allPrinters = devices.flatMap((d) => d.printers.map((p) => ({ ...p, deviceOnline: d.online })));
    const onlineEnabledPrinters = allPrinters.filter((p) => p.enabled && p.deviceOnline && p.status !== 'offline').length;
    const totalActiveDevices = devices.length;
    const onlineDevices = devices.filter((d) => d.online).length;

    const totalCash = orders
      .filter((o) => o.status !== 'cancelled' && o.paymentMethod === 'cash')
      .reduce((acc, o) => acc + o.totalPrice, 0);
    const totalBkash = orders
      .filter((o) => o.status !== 'cancelled' && o.paymentMethod === 'bkash')
      .reduce((acc, o) => acc + o.totalPrice, 0);
    const totalNagad = orders
      .filter((o) => o.status !== 'cancelled' && o.paymentMethod === 'nagad')
      .reduce((acc, o) => acc + o.totalPrice, 0);

    return {
      todayCount: todayOrders.length,
      todayIncome,
      todayCashDue,
      totalPrinters: allPrinters.length,
      onlineEnabledPrinters,
      totalActiveDevices,
      onlineDevices,
      totalCash,
      totalBkash,
      totalNagad,
      pendingCount: orders.filter((o) => o.status === 'pending' || o.status === 'printing').length,
      completedCount: orders.filter((o) => o.status === 'completed').length,
      cancelledCount: orders.filter((o) => o.status === 'cancelled').length,
    };
  }, [orders, devices]);

  const filteredOrders = useMemo(() => {
    if (orderTab === 'pending') return orders.filter((o) => o.status === 'pending' || o.status === 'printing');
    if (orderTab === 'completed') return orders.filter((o) => o.status === 'completed');
    return orders.filter((o) => o.status === 'cancelled');
  }, [orders, orderTab]);

  const patchSettings = async (patch: Partial<MudronShopSettings>, successMsg?: string) => {
    setSavingSettings(true);
    try {
      if (backendMode === 'local') {
        const nextShop = saveLocalMudronShopPatch(patch);
        setSnapshot((prev) => (prev ? { ...prev, shop: nextShop } : prev));
        setDraftShop(nextShop);
        if (successMsg) showToast(successMsg);
        return;
      }
      const res = await mudronFetchJson<{ shop: MudronShopSettings }>('/api/mudron/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        if (res.unavailable) {
          setBackendMode('local');
          const nextShop = saveLocalMudronShopPatch(patch);
          setSnapshot((prev) => (prev ? { ...prev, shop: nextShop } : prev));
          setDraftShop(nextShop);
          if (successMsg) showToast(successMsg);
          return;
        }
        throw new Error(res.error || 'Failed to save settings');
      }
      setSnapshot((prev) => (prev ? { ...prev, shop: res.data.shop } : prev));
      setDraftShop(res.data.shop);
      if (successMsg) showToast(successMsg);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSavingSettings(false);
    }
  };

  const updateOrder = async (
    id: string,
    body: { status?: MudronOrderStatus; paymentStatus?: 'paid' | 'due' },
    msg?: string
  ) => {
    try {
      if (backendMode === 'local' || id.startsWith('loc-')) {
        await updateLocalMudronOrder(id, body);
        setSnapshot(loadLocalMudronSnapshot());
        if (msg) showToast(msg);
        return;
      }
      const res = await mudronFetchJson<{ order?: MudronPrintOrder }>(`/api/mudron/orders/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(res.error || 'Order update failed');
      await fetchState();
      if (msg) showToast(msg);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed');
    }
  };

  const deleteOrder = async (id: string) => {
    try {
      if (backendMode === 'local' || id.startsWith('loc-')) {
        await deleteLocalMudronOrder(id);
        setSnapshot(loadLocalMudronSnapshot());
        showToast(isBn ? 'অর্ডার মুছে ফেলা হয়েছে' : 'Order deleted');
        return;
      }
      const res = await mudronFetchJson(`/api/mudron/orders/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error(res.error || 'Failed to delete');
      await fetchState();
      showToast(isBn ? 'অর্ডার মুছে ফেলা হয়েছে' : 'Order deleted');
    } catch {
      showToast('Failed to delete');
    }
  };

  const handleBrowserDirectPrint = (order: MudronPrintOrder) => {
    const runPrint = (fileUrl: string, revokeAfter?: () => void) => {
      const isImage = order.mimeType.startsWith('image/');
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      document.body.appendChild(iframe);

      if (isImage) {
        const doc = iframe.contentWindow?.document;
        if (doc) {
          doc.open();
          doc.write(
            `<html><head><title>Print #${order.tokenNumber}</title><style>@page{margin:6mm}body{margin:0;display:flex;align-items:center;justify-content:center}img{max-width:100%;max-height:98vh;object-fit:contain}</style></head><body><img src="${fileUrl}" onload="setTimeout(()=>{window.print();},200)" /></body></html>`
          );
          doc.close();
        }
      } else {
        iframe.src = fileUrl;
        iframe.onload = () => {
          setTimeout(() => {
            try {
              iframe.contentWindow?.focus();
              iframe.contentWindow?.print();
            } catch {
              // fallback
            }
          }, 350);
        };
      }

      setTimeout(() => {
        iframe.remove();
        revokeAfter?.();
      }, 60_000);
      showToast(isBn ? 'প্রিন্ট ডায়ালগ খোলা হয়েছে' : 'Print dialog opened');
    };

    if (backendMode === 'local' || order.id.startsWith('loc-')) {
      void getLocalOrderFileBlob(order.id).then((blob) => {
        if (!blob) {
          showToast(isBn ? 'ফাইলটি পাওয়া যায়নি বা মুছে ফেলা হয়েছে।' : 'File not found or already deleted.');
          return;
        }
        const objUrl = URL.createObjectURL(blob);
        runPrint(objUrl, () => URL.revokeObjectURL(objUrl));
      });
    } else {
      runPrint(buildMudronApiUrl(`/api/mudron/orders/${order.id}/file`));
    }
  };

  const handlePrintQrPoster = () => {
    if (!shop) return;
    const qr = generateQrSvgPath(customerUrl, 3);
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow?.document;
    if (!doc) return;
    doc.open();
    doc.write(`<!doctype html><html><head><meta charset="utf-8" /><title>${shop.shopName} QR Poster</title>
      <style>
        @page { size: A4 portrait; margin: 12mm; }
        body { font-family: 'Hind Siliguri', 'Noto Sans Bengali', 'Plus Jakarta Sans', system-ui, sans-serif; margin: 0; display: flex; justify-content: center; align-items: center; min-height: 92vh; background: #fff; color: #0f172a; }
        .poster { width: 100%; max-width: 520px; border: 2px solid #dbeafe; border-radius: 28px; overflow: hidden; text-align: center; box-shadow: none; }
        .banner { background: #1d4ed8; color: #fff; font-size: 26px; font-weight: 800; padding: 24px 20px; }
        .body { padding: 36px 32px 40px; }
        h1 { margin: 0 0 8px; font-size: 28px; font-weight: 900; letter-spacing: 0.02em; }
        .addr { margin: 0 0 28px; font-size: 13px; color: #475569; line-height: 1.5; }
        .qr-box { display: inline-block; padding: 18px; border: 4px solid #2563eb; border-radius: 22px; background: #fff; }
        .steps { margin: 26px 0 12px; font-size: 15px; font-weight: 700; color: #1e293b; }
        .url { font-family: monospace; font-size: 12px; color: #2563eb; word-break: break-all; }
      </style></head><body>
      <div class="poster">
        <div class="banner">${isBn ? 'স্ক্যান করুন, আপলোড করুন, প্রিন্ট নিন' : 'Scan, Upload & Print'}</div>
        <div class="body">
          <h1>${shop.shopName}</h1>
          <p class="addr">${shop.address}</p>
          <div class="qr-box">
            <svg viewBox="0 0 ${qr.viewBox} ${qr.viewBox}" width="260" height="260" shape-rendering="crispEdges">
              <rect width="${qr.viewBox}" height="${qr.viewBox}" fill="#ffffff" />
              <path d="${qr.path}" fill="#0f172a" />
            </svg>
          </div>
          <p class="steps">${isBn ? 'PDF বা ছবি আপলোড করুন → বিকাশ বা ক্যাশে পেমেন্ট → টোকেন দেখিয়ে প্রিন্ট সংগ্রহ করুন' : 'Upload PDF/Image → Pay via bKash or Cash → Show Token & Collect Print'}</p>
          <div class="url">${customerUrl}</div>
        </div>
      </div>
      <script>setTimeout(()=>{window.print();}, 250);</script>
    </body></html>`);
    doc.close();
    setTimeout(() => iframe.remove(), 30_000);
  };

  const handleDownloadAgent = () => {
    if (backendMode === 'local') {
      void downloadMudronAgentZipClient({
        serverUrl: getMudronServerBaseUrl() || window.location.origin,
        shopName: shop?.shopName || 'TAWAKKUL CORNER',
        pairingCode: snapshot?.activePairing?.code,
      });
      showToast(isBn ? 'উইন্ডোজ এজেন্ট ZIP ডাউনলোড হচ্ছে...' : 'Downloading Windows Agent ZIP...');
    } else {
      window.location.href = buildMudronApiUrl('/api/mudron/agent/download');
    }
  };

  const handleSaveServerUrl = async () => {
    const saved = setMudronServerBaseUrl(serverUrlInput);
    setServerUrlInput(saved);
    setDraftShop(null);
    setLoading(true);
    setServerUrlVersion((v) => v + 1);
    setShowServerConfig(false);
    showToast(
      saved
        ? isBn
          ? 'প্রিন্ট সার্ভার সংযোগ পরীক্ষা করা হচ্ছে...'
          : 'Connecting to print server...'
        : isBn
        ? 'লোকাল / ডিফল্ট সার্ভারে ফিরে যাওয়া হচ্ছে...'
        : 'Reset to default server...'
    );
  };

  const handleGeneratePairing = async () => {
    if (backendMode === 'local') {
      setShowServerConfig(true);
      showToast(
        isBn
          ? 'পিসি পেয়ার করতে প্রথমে লাইভ প্রিন্ট সার্ভার URL সংযুক্ত করুন।'
          : 'Connect a live print server URL first to pair a Windows PC.'
      );
      return;
    }
    setIsGeneratingPair(true);
    try {
      const res = await mudronFetchJson<{ pairing?: MudronDashboardSnapshot['activePairing'] }>(
        '/api/mudron/pairing/create',
        { method: 'POST' }
      );
      if (res.ok && res.data.pairing) {
        setSnapshot((prev) => (prev ? { ...prev, activePairing: res.data.pairing || null } : prev));
        setConnectModalOpen(true);
      } else if (!res.ok && res.unavailable) {
        setBackendMode('local');
        setShowServerConfig(true);
        showToast(
          isBn
            ? 'ব্যাকএন্ড সার্ভার পাওয়া যায়নি। প্রিন্ট সার্ভার URL যুক্ত করুন।'
            : 'Print backend unavailable. Connect a live print server URL.'
        );
      }
    } finally {
      setIsGeneratingPair(false);
    }
  };

  const handleUpdatePrinter = async (
    deviceId: string,
    printerId: string,
    patch: { enabled?: boolean; type?: 'color' | 'bw' | 'both'; name?: string }
  ) => {
    try {
      const res = await mudronFetchJson(`/api/mudron/devices/${deviceId}/printers/${printerId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error('Failed');
      await fetchState();
    } catch {
      showToast(isBn ? 'প্রিন্টার আপডেট ব্যর্থ হয়েছে' : 'Failed to update printer');
    }
  };

  const handleDeleteDevice = async (deviceId: string) => {
    try {
      const res = await mudronFetchJson(`/api/mudron/devices/${deviceId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed');
      await fetchState();
      showToast(isBn ? 'ডিভাইস সরানো হয়েছে' : 'Device removed');
    } catch {
      showToast('Delete failed');
    }
  };

  const handleExportOrdersCsv = () => {
    const header = ['Token', 'Date', 'File', 'Mode', 'Paper', 'Pages', 'Copies', 'Payment', 'PayStatus', 'Amount', 'Status'];
    const rows = orders.map((o) => [
      `#${o.tokenNumber}`,
      new Date(o.createdAt).toISOString(),
      `"${o.fileName.replace(/"/g, '""')}"`,
      o.colorMode,
      o.paperSize,
      o.pageCount,
      o.copies,
      o.paymentMethod,
      o.paymentStatus,
      o.totalPrice,
      o.status,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `mudron-orders-${shop?.shopSlug || 'shop'}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };

  const navItems: Array<{ id: MudronNavTab; labelBn: string; labelEn: string; icon: React.ReactNode }> = [
    { id: 'overview', labelBn: 'সারসংক্ষেপ', labelEn: 'Overview', icon: <LayoutGrid className="w-4 h-4" /> },
    { id: 'orders', labelBn: 'প্রিন্ট অর্ডার', labelEn: 'Print Orders', icon: <ListOrdered className="w-4 h-4" /> },
    { id: 'devices', labelBn: 'ডিভাইস', labelEn: 'Devices', icon: <Printer className="w-4 h-4" /> },
    { id: 'qr', labelBn: 'QR ও লিংক', labelEn: 'QR & Link', icon: <QrCode className="w-4 h-4" /> },
    { id: 'billing', labelBn: 'বিল ও পেমেন্ট', labelEn: 'Billing', icon: <Wallet className="w-4 h-4" /> },
    { id: 'refer', labelBn: 'রেফার করুন', labelEn: 'Refer', icon: <Gift className="w-4 h-4" /> },
    { id: 'settings', labelBn: 'সেটিংস', labelEn: 'Settings', icon: <Settings className="w-4 h-4" /> },
  ];

  const statusBadge = (st: MudronOrderStatus) => {
    if (st === 'completed') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800">
          {isBn ? 'সম্পন্ন' : 'Done'}
        </span>
      );
    }
    if (st === 'cancelled') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700">
          {isBn ? 'বাতিল' : 'Cancelled'}
        </span>
      );
    }
    if (st === 'printing') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800">
          {isBn ? 'প্রিন্ট হচ্ছে' : 'Printing'}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800">
        {isBn ? 'অপেক্ষমাণ' : 'Pending'}
      </span>
    );
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center bg-[#F4F7FC] dark:bg-[#0B1120]">
        <div className="flex items-center gap-2.5 text-sm font-bold text-slate-600 dark:text-slate-300">
          <RefreshCw className="w-4 h-4 animate-spin text-blue-600" />
          <span>{isBn ? 'মুদ্রণ ড্যাশবোর্ড লোড হচ্ছে...' : 'Loading Mudron dashboard...'}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col lg:flex-row bg-[#F4F7FC] dark:bg-[#0B1120] overflow-hidden w-full lg:h-[calc(100vh-3.5rem)]">
      {/* Mudron Inner Left Sidebar (Matches Screenshots 1-5) */}
      <aside className="w-full lg:w-[235px] shrink-0 bg-white dark:bg-[#0F172A] border-b lg:border-b-0 lg:border-r border-[#E6EDF7] dark:border-slate-800 flex flex-col justify-between p-3 gap-2">
        <div className="space-y-3">
          {/* Mudron Brand */}
          <div className="flex items-center gap-2.5 px-2 pt-1">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-500 to-blue-700 text-white flex items-center justify-center shadow-sm shrink-0">
              <Printer className="w-4.5 h-4.5" />
            </div>
            <div>
              <div className="text-[16px] font-black tracking-tight text-slate-900 dark:text-white leading-none">
                {isBn ? 'মুদ্রণ' : 'Mudron'}
              </div>
              <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
                {isBn ? 'দোকান ড্যাশবোর্ড' : 'Shop Print Queue'}
              </div>
            </div>
          </div>

          {/* Nav items (horizontal scroll on mobile, vertical stack on desktop) */}
          <nav className="flex lg:flex-col gap-1 overflow-x-auto no-scrollbar pb-1 lg:pb-0">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs sm:text-[13px] font-bold transition whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#2563EB] text-white shadow-[0_6px_16px_-6px_rgba(37,99,235,0.6)]'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-[#F0F4FC] dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {item.icon}
                  <span>{isBn ? item.labelBn : item.labelEn}</span>
                  {item.id === 'orders' && stats.pendingCount > 0 && (
                    <span
                      className={`ml-auto px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                        active ? 'bg-white/25 text-white' : 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                      }`}
                    >
                      {isBn ? toBnNumber(stats.pendingCount) : stats.pendingCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Shop Account Card */}
        {shop && (
          <div className="hidden lg:flex items-center gap-2.5 p-2.5 rounded-2xl bg-[#F4F7FC] dark:bg-slate-800/70 border border-[#E6EDF7] dark:border-slate-700">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white font-extrabold text-xs flex items-center justify-center shrink-0">
              {shop.shopName.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                {shop.shopName}
              </div>
              <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                {shop.email || shop.phone}
              </div>
            </div>
          </div>
        )}
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
        {error && (
          <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void fetchState()}
              className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-[11px] font-bold cursor-pointer shrink-0"
            >
              {isBn ? 'পুনরায় চেষ্টা' : 'Retry'}
            </button>
          </div>
        )}

        {/* Calm Local Browser Mode Banner (shown only on static hosts like Vercel with no Express print server) */}
        {backendMode === 'local' && (
          <div className="rounded-2xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/70 px-4 py-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 text-xs text-amber-950 dark:text-amber-100 leading-relaxed">
                <span className="font-extrabold">
                  {isBn ? 'ব্রাউজার মোড চালু আছে: ' : 'Browser Local Mode: '}
                </span>
                <span>
                  {isBn
                    ? 'এই ডোমেইনে (যেমন Vercel) লাইভ প্রিন্ট সার্ভার নেই — তবে কাউন্টার অর্ডার, QR পোস্টার, বিলিং, সেটিংস, সরাসরি প্রিন্ট ও এজেন্ট ডাউনলোড এখনই কাজ করছে। ফোন→পিসি অটো প্রিন্টের জন্য প্রিন্ট সার্ভার URL সংযুক্ত করুন।'
                    : 'No live print backend detected on this host (e.g. Vercel static deploy). Counter orders, QR poster, billing, settings, direct print & Agent ZIP work locally. Connect a live print server URL for phone-to-PC auto-print.'}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowServerConfig((v) => !v)}
                  className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold cursor-pointer transition"
                >
                  {showServerConfig
                    ? isBn
                      ? 'বন্ধ করুন'
                      : 'Hide'
                    : isBn
                    ? 'সার্ভার URL'
                    : 'Server URL'}
                </button>
                <button
                  type="button"
                  onClick={() => void fetchState()}
                  className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-[11px] font-bold cursor-pointer transition inline-flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>{isBn ? 'রিফ্রেশ' : 'Retry'}</span>
                </button>
              </div>
            </div>
            {showServerConfig && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  type="url"
                  value={serverUrlInput}
                  onChange={(e) => setServerUrlInput(e.target.value)}
                  placeholder="https://your-print-server.example.com"
                  className="flex-1 min-w-[220px] px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-xs font-mono text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                <button
                  type="button"
                  onClick={() => void handleSaveServerUrl()}
                  className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                >
                  {isBn ? 'সংযুক্ত করুন' : 'Connect'}
                </button>
                {serverUrlInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setServerUrlInput('');
                      setMudronServerBaseUrl('');
                      setServerUrlVersion((v) => v + 1);
                      setShowServerConfig(false);
                    }}
                    className="px-3 py-2 rounded-xl border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-xs font-bold cursor-pointer"
                  >
                    {isBn ? 'রিসেট' : 'Reset'}
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Top Announcement Banner (Matches Screenshots 1-5) */}
        {shop && !shop.dismissedAutoPrintBanner && (
          <div className="rounded-2xl bg-[#EEF4FF] dark:bg-blue-950/40 border border-[#CFE0FF] dark:border-blue-800/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#2563EB] text-white flex items-center justify-center shrink-0 shadow-sm">
                <Megaphone className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-extrabold text-blue-950 dark:text-blue-100">
                  {isBn
                    ? shop.autoPrint
                      ? 'আপনি চাইলে সেটিংস থেকে অটো প্রিন্ট বন্ধ করে রাখতে পারেন'
                      : 'এখন অটো প্রিন্ট বন্ধ আছে — আপনি অনুমতি দিলেই শুধু প্রিন্ট হবে'
                    : shop.autoPrint
                    ? 'You can turn off Auto Print anytime from Settings'
                    : 'Auto Print is off — orders print only after your approval'}
                </div>
                <div className="text-[11.5px] text-blue-800/80 dark:text-blue-300/80">
                  {isBn
                    ? 'আপনি অনুমতি দিলে শুধু তখনই প্রিন্ট হবে।'
                    : 'Toggle instant automatic printing for connected Canon G2010 / shop printers.'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  void patchSettings(
                    { autoPrint: !shop.autoPrint },
                    shop.autoPrint
                      ? isBn
                        ? 'অটো প্রিন্ট বন্ধ করা হয়েছে'
                        : 'Auto print disabled'
                      : isBn
                      ? 'অটো প্রিন্ট চালু করা হয়েছে'
                      : 'Auto print enabled'
                  )
                }
                className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold cursor-pointer transition"
              >
                {shop.autoPrint ? (isBn ? 'বন্ধ করুন →' : 'Turn Off →') : isBn ? 'চালু করুন →' : 'Turn On →'}
              </button>
              <button
                type="button"
                onClick={() => void patchSettings({ dismissedAutoPrintBanner: true })}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-white/70 dark:hover:bg-slate-800 cursor-pointer"
                title="Dismiss"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* ==================== 1. OVERVIEW (সারসংক্ষেপ) ==================== */}
        {activeTab === 'overview' && shop && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#2563EB] text-white flex items-center justify-center shadow-sm">
                  <LayoutGrid className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-xl font-black text-slate-900 dark:text-white tracking-tight">
                    {isBn ? 'সারসংক্ষেপ' : 'Overview'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isBn ? 'আজকের অর্ডার, আয় এবং প্রিন্টারের অবস্থা।' : "Today's orders, revenue, and printer status."}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('qr')}
                  className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-[#E6EDF7] dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:border-blue-400 cursor-pointer"
                >
                  <QrCode className="w-3.5 h-3.5 text-blue-600" />
                  <span>{isBn ? 'QR পোস্টার' : 'QR Poster'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCounterModalOpen(true)}
                  className="px-3.5 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isBn ? 'কাউন্টার অর্ডার' : 'Counter Order'}</span>
                </button>
              </div>
            </div>

            {/* 4 KPI Cards (Exact Match to Screenshot 1 Colors) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              <div className="rounded-2xl p-5 bg-gradient-to-br from-[#EDF3FF] to-white dark:from-blue-950/40 dark:to-slate-900 border border-[#DDE8FF] dark:border-slate-800 flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-[#2563EB] text-white flex items-center justify-center shadow-sm shrink-0">
                  <ListOrdered className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                    {isBn ? 'আজকের অর্ডার' : "Today's Orders"}
                  </div>
                  <div className="text-2xl font-black text-slate-900 dark:text-white mt-0.5 tabular-nums">
                    {isBn ? toBnNumber(stats.todayCount) : stats.todayCount}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl p-5 bg-gradient-to-br from-[#ECFDF5] to-white dark:from-emerald-950/40 dark:to-slate-900 border border-[#D1FAE5] dark:border-slate-800 flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-[#059669] text-white flex items-center justify-center shadow-sm shrink-0">
                  <TrendingUp className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                    {isBn ? 'আজকের আয়' : "Today's Income"}
                  </div>
                  <div className="text-2xl font-black text-slate-900 dark:text-white mt-0.5 tabular-nums">
                    {formatCurrency(stats.todayIncome, lang)}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl p-5 bg-gradient-to-br from-[#F5F3FF] to-white dark:from-purple-950/40 dark:to-slate-900 border border-[#E9D5FF] dark:border-slate-800 flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-[#9333EA] text-white flex items-center justify-center shadow-sm shrink-0">
                  <Printer className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                    {isBn ? 'অনলাইন প্রিন্টার' : 'Online Printers'}
                  </div>
                  <div className="text-2xl font-black text-slate-900 dark:text-white mt-0.5 tabular-nums">
                    {isBn
                      ? `${toBnNumber(stats.onlineEnabledPrinters)} / ${toBnNumber(stats.totalPrinters)}`
                      : `${stats.onlineEnabledPrinters} / ${stats.totalPrinters}`}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl p-5 bg-gradient-to-br from-[#FFF7ED] to-white dark:from-amber-950/35 dark:to-slate-900 border border-[#FFEDD5] dark:border-slate-800 flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-[#F59E0B] text-white flex items-center justify-center shadow-sm shrink-0">
                  <Wallet className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                    {isBn ? 'আজ ক্যাশে নিতে হবে' : 'Cash Due Today'}
                  </div>
                  <div className="text-2xl font-black text-slate-900 dark:text-white mt-0.5 tabular-nums">
                    {formatCurrency(stats.todayCashDue, lang)}
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom 2-column: Recent Orders + Subscription */}
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
              <div className="xl:col-span-2 rounded-2xl bg-white dark:bg-[#0F172A] border border-[#E6EDF7] dark:border-slate-800 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-300 flex items-center justify-center">
                      <ListOrdered className="w-4 h-4" />
                    </div>
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {isBn ? 'সাম্প্রতিক অর্ডার' : 'Recent Orders'}
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('orders')}
                    className="px-3 py-1.5 rounded-xl border border-[#E6EDF7] dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-blue-400 cursor-pointer"
                  >
                    {isBn ? 'সব দেখুন' : 'View All'}
                  </button>
                </div>

                {orders.length === 0 ? (
                  <div className="py-10 text-center space-y-2 border border-dashed border-[#DCE6F5] dark:border-slate-700 rounded-2xl bg-[#F8FAFE] dark:bg-slate-900/40">
                    <Printer className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                    <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                      {isBn ? 'এখনো কোনো প্রিন্ট অর্ডার আসেনি' : 'No print orders yet'}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {isBn
                        ? 'QR ও লিংক পেজ থেকে QR স্ক্যান করুন অথবা "কাউন্টার অর্ডার" বাটনে ক্লিক করুন।'
                        : 'Scan your shop QR poster or click "Counter Order" to create your first job.'}
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#E6EDF7] dark:border-slate-800 text-slate-500 font-bold">
                          <th className="py-2.5 pr-3">{isBn ? 'টোকেন' : 'Token'}</th>
                          <th className="py-2.5 pr-3">{isBn ? 'ফাইল' : 'File'}</th>
                          <th className="py-2.5 pr-3">{isBn ? 'ধরন' : 'Type'}</th>
                          <th className="py-2.5 pr-3">{isBn ? 'মূল্য' : 'Price'}</th>
                          <th className="py-2.5 text-right">{isBn ? 'অবস্থা' : 'Status'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F5F9] dark:divide-slate-800/70">
                        {orders.slice(0, 6).map((o) => (
                          <tr key={o.id} className="hover:bg-[#F8FAFE] dark:hover:bg-slate-800/40">
                            <td className="py-3 pr-3 font-extrabold text-blue-600 dark:text-blue-400">
                              #{isBn ? toBnNumber(o.tokenNumber) : o.tokenNumber}
                            </td>
                            <td className="py-3 pr-3 font-semibold text-slate-800 dark:text-slate-100 max-w-[180px] truncate">
                              {o.fileName}
                            </td>
                            <td className="py-3 pr-3 text-slate-600 dark:text-slate-300">
                              {o.colorMode === 'color' ? (isBn ? 'রঙিন' : 'Color') : isBn ? 'সাদা-কালো' : 'B&W'}
                            </td>
                            <td className="py-3 pr-3 font-bold text-slate-900 dark:text-white tabular-nums">
                              {formatCurrency(o.totalPrice, lang)}
                            </td>
                            <td className="py-3 text-right">{statusBadge(o.status)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-[#E6EDF7] dark:border-slate-800 p-5 flex flex-col justify-between gap-4">
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <CreditCard className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                        {isBn ? 'সাবস্ক্রিপশন' : 'Subscription'}
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        {isBn
                          ? `ডিভাইস প্রতি মাসে ${formatCurrency(shop.monthlyFeePerDevice, lang)}`
                          : `${formatCurrency(shop.monthlyFeePerDevice, lang)} / device / month`}
                      </p>
                    </div>
                  </div>
                  <div className="space-y-2.5 text-xs pt-2 border-t border-[#F1F5F9] dark:border-slate-800">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">{isBn ? 'চালু ডিভাইস' : 'Active Devices'}</span>
                      <span className="font-extrabold text-slate-900 dark:text-white tabular-nums">
                        {isBn
                          ? `${toBnNumber(stats.totalActiveDevices)} / ${toBnNumber(shop.deviceLimit)}`
                          : `${stats.totalActiveDevices} / ${shop.deviceLimit}`}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">{isBn ? 'মাসিক ফি' : 'Monthly Fee'}</span>
                      <span className="font-extrabold text-slate-900 dark:text-white tabular-nums">
                        {formatCurrency(Math.max(1, stats.totalActiveDevices) * shop.monthlyFeePerDevice, lang)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">{isBn ? 'মেয়াদ শেষ' : 'Expires'}</span>
                      <span className="font-extrabold text-slate-900 dark:text-white">
                        {formatDateOnly(shop.subscriptionExpiresAt, lang)}
                      </span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('billing')}
                  className="w-full py-2.5 rounded-xl border border-[#DCE6F5] dark:border-slate-700 hover:border-blue-400 text-xs font-extrabold text-slate-800 dark:text-slate-100 cursor-pointer transition"
                >
                  {isBn ? 'বিল ও পেমেন্ট দেখুন' : 'View Billing'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ==================== 2. PRINT ORDERS (প্রিন্ট অর্ডার) ==================== */}
        {activeTab === 'orders' && shop && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#9333EA] text-white flex items-center justify-center shadow-sm">
                  <ListOrdered className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-xl font-black text-slate-900 dark:text-white">
                    {isBn ? 'প্রিন্ট অর্ডার' : 'Print Orders'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {shop.autoPrint
                      ? isBn
                        ? 'অটো প্রিন্ট চালু আছে, অর্ডার এলেই নিজে থেকে প্রিন্ট হবে।'
                        : 'Auto print is enabled — incoming orders queue automatically.'
                      : isBn
                      ? 'ম্যানুয়াল অনুমোদন চালু আছে — আপনি ক্লিক করলে তবেই প্রিন্ট হবে।'
                      : 'Manual approval mode — click Print to send jobs to printer.'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    void patchSettings(
                      { autoPrint: !shop.autoPrint },
                      shop.autoPrint
                        ? isBn
                          ? 'অটো প্রিন্ট বন্ধ হয়েছে'
                          : 'Auto print turned off'
                        : isBn
                        ? 'অটো প্রিন্ট চালু হয়েছে'
                        : 'Auto print turned on'
                    )
                  }
                  className={`px-3.5 py-2 rounded-full border text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer transition ${
                    shop.autoPrint
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-700 dark:bg-emerald-950/40 dark:border-emerald-700 dark:text-emerald-300'
                      : 'bg-white border-[#E6EDF7] text-slate-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300'
                  }`}
                >
                  <span>
                    {shop.autoPrint ? (isBn ? 'অটো প্রিন্ট চালু' : 'Auto Print ON') : isBn ? 'অটো প্রিন্ট বন্ধ' : 'Auto Print OFF'}
                  </span>
                  <span
                    className={`w-7 h-4 rounded-full relative transition ${
                      shop.autoPrint ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-600'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 w-3 h-3 rounded-full bg-white transition-all ${
                        shop.autoPrint ? 'left-3.5' : 'left-0.5'
                      }`}
                    />
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setCounterModalOpen(true)}
                  className="px-4 py-2 rounded-xl bg-white dark:bg-slate-800 border border-[#DCE6F5] dark:border-slate-700 hover:border-blue-400 text-xs font-extrabold text-slate-800 dark:text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-blue-600" />
                  <span>{isBn ? 'কাউন্টার অর্ডার' : 'Counter Order'}</span>
                </button>
              </div>
            </div>

            {/* Order Status Tabs */}
            <div className="flex items-center gap-5 border-b border-[#E6EDF7] dark:border-slate-800">
              {(
                [
                  { id: 'pending', labelBn: `প্রিন্ট বাকি (${toBnNumber(stats.pendingCount)})`, labelEn: `Pending (${stats.pendingCount})`, icon: <Printer className="w-3.5 h-3.5" /> },
                  { id: 'completed', labelBn: `সম্পন্ন (${toBnNumber(stats.completedCount)})`, labelEn: `Completed (${stats.completedCount})`, icon: <CheckCircle2 className="w-3.5 h-3.5" /> },
                  { id: 'cancelled', labelBn: `বাতিল (${toBnNumber(stats.cancelledCount)})`, labelEn: `Cancelled (${stats.cancelledCount})`, icon: <XCircle className="w-3.5 h-3.5" /> },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setOrderTab(t.id)}
                  className={`pb-2.5 text-xs font-extrabold inline-flex items-center gap-1.5 border-b-2 transition cursor-pointer ${
                    orderTab === t.id
                      ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                      : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {t.icon}
                  <span>{isBn ? t.labelBn : t.labelEn}</span>
                </button>
              ))}
            </div>

            {/* Orders List */}
            <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-[#E6EDF7] dark:border-slate-800 p-5 space-y-3">
              {filteredOrders.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
                    <Printer className="w-5 h-5" />
                  </div>
                  <h4 className="text-sm font-extrabold text-slate-800 dark:text-white">
                    {orderTab === 'pending'
                      ? isBn
                        ? 'এখন প্রিন্ট করার মতো কোনো অর্ডার নেই'
                        : 'No pending print orders'
                      : isBn
                      ? 'এই তালিকায় কোনো অর্ডার নেই'
                      : 'No orders in this tab'}
                  </h4>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto">
                    {isBn
                      ? 'গ্রাহকরা QR কোড স্ক্যান করে ফাইল আপলোড করলে টুং শব্দের সাথে অর্ডার এখানে চলে আসবে।'
                      : 'When customers scan your QR code and upload files, orders arrive here with a chime.'}
                  </p>
                </div>
              ) : (
                filteredOrders.map((o) => (
                  <div
                    key={o.id}
                    className="rounded-2xl border border-[#E6EDF7] dark:border-slate-800 bg-[#F8FAFE] dark:bg-slate-900/50 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-blue-600 text-white font-black text-sm flex items-center justify-center shrink-0">
                        #{isBn ? toBnNumber(o.tokenNumber) : o.tokenNumber}
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold text-slate-900 dark:text-white truncate max-w-[260px]">
                            {o.fileName}
                          </span>
                          {statusBadge(o.status)}
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                              o.paymentStatus === 'paid'
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                            }`}
                          >
                            {o.paymentMethod === 'bkash'
                              ? isBn
                                ? 'বিকাশ'
                                : 'bKash'
                              : o.paymentMethod === 'nagad'
                              ? isBn
                                ? 'নগদ'
                                : 'Nagad'
                              : isBn
                              ? 'ক্যাশ'
                              : 'Cash'}{' '}
                            · {o.paymentStatus === 'paid' ? (isBn ? 'পরিশোধিত' : 'Paid') : isBn ? 'বাকি' : 'Due'}
                          </span>
                          {o.fileDeleted && (
                            <span className="text-[10.5px] font-bold text-slate-400">
                              {isBn ? '(ফাইল মুছে ফেলা হয়েছে)' : '(File auto-deleted)'}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-slate-600 dark:text-slate-300">
                          <span>
                            {o.colorMode === 'color' ? (isBn ? 'রঙিন' : 'Color') : isBn ? 'সাদা-কালো' : 'B&W'} ·{' '}
                            {o.paperSize === 'Legal' && isBn ? 'লিগ্যাল' : o.paperSize} ·{' '}
                            {o.sideMode === 'double' ? (isBn ? 'দুই পাশে' : 'Double') : isBn ? 'এক পাশে' : 'Single'}
                          </span>
                          <span>
                            {isBn ? `${toBnNumber(o.pageCount)} পৃষ্ঠা × ${toBnNumber(o.copies)} কপি` : `${o.pageCount}p × ${o.copies}`}
                          </span>
                          <span>{formatBytes(o.fileSizeBytes)}</span>
                          <span className="font-extrabold text-blue-700 dark:text-blue-400">
                            {formatCurrency(o.totalPrice, lang)}
                          </span>
                          {o.trxId && <span className="font-mono text-[10.5px] text-slate-500">TrxID: {o.trxId}</span>}
                          {(o.customerName || o.customerPhone) && (
                            <span className="text-slate-500">
                              {[o.customerName, o.customerPhone].filter(Boolean).join(' · ')}
                            </span>
                          )}
                        </div>
                        <div className="text-[10.5px] text-slate-400">
                          {formatDateTimeShort(o.createdAt, lang)}
                          {o.assignedPrinterName && ` · ${o.assignedPrinterName}`}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {!o.fileDeleted && (
                        <>
                          <button
                            type="button"
                            onClick={() => setPreviewOrder(o)}
                            className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-[#DCE6F5] dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 hover:border-blue-400 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>{isBn ? 'দেখুন' : 'Preview'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleBrowserDirectPrint(o)}
                            className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>{isBn ? 'সরাসরি প্রিন্ট' : 'Direct Print'}</span>
                          </button>
                        </>
                      )}

                      {o.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() =>
                            void updateOrder(
                              o.id,
                              { status: 'printing' },
                              isBn ? 'এজেন্টের প্রিন্ট কিউতে পাঠানো হয়েছে' : 'Sent to Print Agent queue'
                            )
                          }
                          className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
                        >
                          {isBn ? 'এজেন্টে পাঠান' : 'Send to Agent'}
                        </button>
                      )}

                      {o.paymentStatus === 'due' && o.status !== 'cancelled' && (
                        <button
                          type="button"
                          onClick={() =>
                            void updateOrder(
                              o.id,
                              { paymentStatus: 'paid' },
                              isBn ? 'পেমেন্ট পরিশোধিত চিহ্নিত হয়েছে' : 'Marked as paid'
                            )
                          }
                          className="px-2.5 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs font-bold cursor-pointer"
                        >
                          {isBn ? 'ক্যাশ পেলাম' : 'Mark Paid'}
                        </button>
                      )}

                      {(o.status === 'pending' || o.status === 'printing') && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              void updateOrder(
                                o.id,
                                { status: 'completed', paymentStatus: 'paid' },
                                isBn ? 'প্রিন্ট সম্পন্ন (নিরাপত্তার স্বার্থে ফাইল মুছে ফেলা হয়েছে)' : 'Completed & file deleted'
                              )
                            }
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{isBn ? 'সম্পন্ন' : 'Done'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void updateOrder(
                                o.id,
                                { status: 'cancelled' },
                                isBn ? 'অর্ডার বাতিল করা হয়েছে' : 'Order cancelled'
                              )
                            }
                            className="px-2.5 py-1.5 rounded-xl border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 text-xs font-bold hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          >
                            {isBn ? 'বাতিল' : 'Cancel'}
                          </button>
                        </>
                      )}

                      {(o.status === 'completed' || o.status === 'cancelled') && (
                        <button
                          type="button"
                          onClick={() => void deleteOrder(o.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          title={isBn ? 'মুছে ফেলুন' : 'Delete'}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ==================== 3. DEVICES (ডিভাইস) ==================== */}
        {activeTab === 'devices' && shop && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#059669] text-white flex items-center justify-center shadow-sm">
                  <Printer className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-xl font-black text-slate-900 dark:text-white">
                    {isBn ? 'ডিভাইস' : 'Devices'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isBn
                      ? 'দোকানের কম্পিউটার ও প্রিন্টার/ফটোকপি মেশিন যুক্ত করুন (Canon G2010 সহ সব প্রিন্টার)।'
                      : 'Connect shop PCs and printers (supports Canon G2010 series and all Windows printers).'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadAgent}
                  className="px-4 py-2 rounded-xl bg-white dark:bg-slate-800 border border-[#DCE6F5] dark:border-slate-700 hover:border-blue-400 text-xs font-extrabold text-slate-800 dark:text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-blue-600" />
                  <span>{isBn ? `এজেন্ট ডাউনলোড ${agentVersion}` : `Download Agent ${agentVersion}`}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleGeneratePairing()}
                  className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{isBn ? 'কম্পিউটার যুক্ত করুন' : 'Connect Computer'}</span>
                </button>
              </div>
            </div>

            {/* Device License Card (Matches Screenshot 3) */}
            <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-[#E6EDF7] dark:border-slate-800 p-5 space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {isBn ? 'ডিভাইস লাইসেন্স' : 'Device License'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {isBn
                      ? `শুধু চালু করা প্রিন্টারে অর্ডার যায়। প্রতিটি চালু ডিভাইসের জন্য মাসে ${formatCurrency(shop.monthlyFeePerDevice, lang)}।`
                      : `Orders route only to enabled printers. Monthly rate: ${formatCurrency(shop.monthlyFeePerDevice, lang)}/device.`}
                  </p>
                </div>
              </div>
              <div className="space-y-1.5 pt-1">
                <div className="text-xs font-extrabold text-slate-800 dark:text-slate-200">
                  {isBn
                    ? `${toBnNumber(shop.deviceLimit)}টির মধ্যে ${toBnNumber(stats.totalActiveDevices)}টি ডিভাইস চালু`
                    : `${stats.totalActiveDevices} of ${shop.deviceLimit} devices connected`}
                </div>
                <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#2563EB] transition-all"
                    style={{
                      width: `${Math.min(100, (stats.totalActiveDevices / Math.max(1, shop.deviceLimit)) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Paired PC Cards */}
            {devices.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-dashed border-[#C7D8F2] dark:border-slate-700 p-8 text-center space-y-3">
                <div className="w-14 h-14 rounded-2xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto">
                  <Monitor className="w-7 h-7" />
                </div>
                <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
                  {isBn ? 'কোনো কম্পিউটার এখনো যুক্ত করা হয়নি' : 'No computer paired yet'}
                </h4>
                <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                  {isBn
                    ? 'উইন্ডোজ এজেন্ট ডাউনলোড করে ৬ সংখ্যার কোড দিয়ে চালু করুন। যুক্ত হলেই আপনার Canon G2010 series সহ কম্পিউটারে লাগানো সব প্রিন্টার এখানে অনলাইন দেখাবে এবং টাস্কবারের কোণে (ট্রে) চলতে থাকবে।'
                    : 'Download the Windows Tray Agent and pair with a 6-digit code. Once connected, your Canon G2010 series and all installed printers appear automatically here.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => void handleGeneratePairing()}
                    className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-extrabold cursor-pointer"
                  >
                    {isBn ? '+ কম্পিউটার যুক্ত করুন (কোড নিন)' : '+ Connect Computer (Get Code)'}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadAgent}
                    className="px-5 py-2.5 rounded-xl bg-[#F4F7FC] dark:bg-slate-800 border border-[#DCE6F5] dark:border-slate-700 text-xs font-extrabold text-slate-800 dark:text-white inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-4 h-4 text-blue-600" />
                    <span>{isBn ? 'এজেন্ট ডাউনলোড করুন' : 'Download Agent ZIP'}</span>
                  </button>
                </div>
              </div>
            ) : (
              devices.map((dev) => (
                <div
                  key={dev.id}
                  className="rounded-2xl bg-white dark:bg-[#0F172A] border border-[#E6EDF7] dark:border-slate-800 overflow-hidden"
                >
                  <div className="p-5 flex items-center justify-between gap-3 border-b border-[#F1F5F9] dark:border-slate-800">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-11 h-11 rounded-2xl bg-[#2563EB] text-white flex items-center justify-center shrink-0">
                        <Monitor className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-black text-slate-900 dark:text-white truncate">
                          {dev.name}
                        </div>
                        <div className="text-[11.5px] text-slate-500 flex flex-wrap items-center gap-x-2">
                          <span className={dev.online ? 'text-emerald-600 font-bold' : 'text-slate-400 font-semibold'}>
                            ● {dev.online ? (isBn ? 'অনলাইন' : 'Online') : isBn ? 'অফলাইন' : 'Offline'}
                          </span>
                          <span>
                            {isBn ? 'শেষ সংযোগ:' : 'Last seen:'} {formatDateTimeShort(dev.lastSeenAt, lang)}
                          </span>
                          <span>{isBn ? `এজেন্ট ${dev.agentVersion}` : `Agent ${dev.agentVersion}`}</span>
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteDevice(dev.id)}
                      className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      title={isBn ? 'ডিভাইস সরান' : 'Remove Device'}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#E6EDF7] dark:border-slate-800 text-slate-500 font-bold">
                          <th className="py-3 px-5">{isBn ? 'প্রিন্টার' : 'Printer'}</th>
                          <th className="py-3 px-3">{isBn ? 'অবস্থা' : 'Status'}</th>
                          <th className="py-3 px-3">{isBn ? 'ধরন' : 'Type'}</th>
                          <th className="py-3 px-5 text-right">{isBn ? 'চালু' : 'Enabled'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F5F9] dark:divide-slate-800/70">
                        {dev.printers.map((p) => (
                          <tr key={p.id}>
                            <td className="py-3.5 px-5">
                              <div className="flex items-center gap-3">
                                <div className="w-8 h-8 rounded-lg bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-300 flex items-center justify-center shrink-0">
                                  <Printer className="w-4 h-4" />
                                </div>
                                <div>
                                  <div className="font-extrabold text-slate-900 dark:text-white">{p.name}</div>
                                  <div className="text-[11px] text-slate-500">
                                    {p.paperSizes.join(', ')} · {isBn ? 'দুই পাশে:' : 'Duplex:'} {p.duplexSizes.join(', ')}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-3.5 px-3">
                              <span
                                className={`font-bold ${
                                  dev.online && p.status !== 'offline' ? 'text-emerald-600' : 'text-slate-400'
                                }`}
                              >
                                ● {dev.online && p.status !== 'offline' ? (isBn ? 'প্রস্তুত' : 'Ready') : isBn ? 'অফলাইন' : 'Offline'}
                              </span>
                            </td>
                            <td className="py-3.5 px-3">
                              <select
                                value={p.type}
                                onChange={(e) =>
                                  void handleUpdatePrinter(dev.id, p.id, {
                                    type: e.target.value as 'color' | 'bw' | 'both',
                                  })
                                }
                                className="px-2.5 py-1.5 rounded-lg border border-[#DCE6F5] dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100"
                              >
                                <option value="color">{isBn ? 'রঙিন' : 'Color'}</option>
                                <option value="bw">{isBn ? 'সাদা-কালো' : 'B&W'}</option>
                                <option value="both">{isBn ? 'রঙিন ও সাদা-কালো' : 'Both'}</option>
                              </select>
                            </td>
                            <td className="py-3.5 px-5 text-right">
                              <button
                                type="button"
                                onClick={() => void handleUpdatePrinter(dev.id, p.id, { enabled: !p.enabled })}
                                className={`w-10 h-5.5 rounded-full relative transition cursor-pointer inline-flex items-center ${
                                  p.enabled ? 'bg-[#2563EB]' : 'bg-slate-300 dark:bg-slate-700'
                                }`}
                                aria-label="Toggle printer"
                              >
                                <span
                                  className={`w-4 h-4 rounded-full bg-white shadow transition-transform ${
                                    p.enabled ? 'translate-x-5' : 'translate-x-0.5'
                                  }`}
                                />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* ==================== 4. QR & LINK (QR ও লিংক) ==================== */}
        {activeTab === 'qr' && shop && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#F59E0B] text-white flex items-center justify-center shadow-sm">
                  <QrCode className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-xl font-black text-slate-900 dark:text-white">
                    {isBn ? 'QR কোড ও লিংক' : 'QR Code & Link'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isBn ? 'পোস্টার প্রিন্ট করে কাউন্টারে লাগান, অথবা লিংক শেয়ার করুন।' : 'Print the poster for your counter or share the direct link.'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(customerUrl);
                      showToast(isBn ? 'লিংক কপি করা হয়েছে!' : 'Customer link copied!');
                    } catch {
                      showToast(customerUrl);
                    }
                  }}
                  className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-[#DCE6F5] dark:border-slate-700 text-xs font-extrabold text-slate-800 dark:text-white inline-flex items-center gap-1.5 hover:border-blue-400 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>{isBn ? 'লিংক শেয়ার করুন' : 'Share Link'}</span>
                </button>
                <a
                  href={customerUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-[#DCE6F5] dark:border-slate-700 text-xs font-extrabold text-slate-800 dark:text-white inline-flex items-center gap-1.5 hover:border-blue-400"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{isBn ? 'লিংক খুলুন' : 'Open Link'}</span>
                </a>
                <button
                  type="button"
                  onClick={handlePrintQrPoster}
                  className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{isBn ? 'পোস্টার প্রিন্ট করুন' : 'Print Poster'}</span>
                </button>
              </div>
            </div>

            {/* Counter Poster Preview (Matches Screenshot 4) */}
            <div className="flex justify-center py-2">
              <div className="w-full max-w-[420px] rounded-3xl bg-white dark:bg-slate-900 border border-[#DCE6F5] dark:border-slate-700 shadow-lg overflow-hidden text-center">
                <div className="bg-[#1D4ED8] text-white py-4 px-5 text-base sm:text-lg font-black tracking-tight">
                  {isBn ? 'স্ক্যান করুন, আপলোড করুন, প্রিন্ট নিন' : 'Scan, Upload & Print'}
                </div>
                <div className="p-7 space-y-4">
                  <div className="space-y-1">
                    <h3 className="text-xl font-black text-slate-900 dark:text-white tracking-wide">
                      {shop.shopName}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      {shop.address}
                    </p>
                  </div>
                  <div className="inline-flex p-3 rounded-2xl border-[3px] border-[#2563EB] bg-white shadow-xs">
                    <QrCodeSvg value={customerUrl} size={200} />
                  </div>
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200 leading-relaxed">
                    {isBn
                      ? 'PDF বা ছবি আপলোড করুন → বিকাশ বা ক্যাশে পেমেন্ট → টোকেন দেখিয়ে প্রিন্ট সংগ্রহ করুন'
                      : 'Upload PDF or Photo → Pay via bKash/Cash → Show Token & Collect Print'}
                  </p>
                  <div className="text-[11px] font-mono text-blue-600 dark:text-blue-400 break-all bg-blue-50/70 dark:bg-slate-800 px-3 py-1.5 rounded-lg">
                    {customerUrl}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ==================== 5. BILLING & PAYMENT (বিল ও পেমেন্ট) ==================== */}
        {activeTab === 'billing' && shop && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#059669] text-white flex items-center justify-center shadow-sm">
                  <Wallet className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-xl font-black text-slate-900 dark:text-white">
                    {isBn ? 'বিল ও পেমেন্ট' : 'Billing & Payments'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isBn ? 'ক্যাশ, বিকাশ ও নগদ লেনদেনের লাইভ হিসাব।' : 'Live revenue breakdown across Cash, bKash, and Nagad.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleExportOrdersCsv}
                disabled={orders.length === 0}
                className="px-4 py-2 rounded-xl bg-white dark:bg-slate-800 border border-[#DCE6F5] dark:border-slate-700 text-xs font-extrabold text-slate-800 dark:text-white inline-flex items-center gap-1.5 disabled:opacity-45 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-blue-600" />
                <span>{isBn ? 'CSV রিপোর্ট নামান' : 'Export CSV'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-[#E6EDF7] dark:border-slate-800 p-5">
                <div className="text-xs font-bold text-slate-500">{isBn ? 'মোট ক্যাশ' : 'Cash Revenue'}</div>
                <div className="text-2xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">
                  {formatCurrency(stats.totalCash, lang)}
                </div>
              </div>
              <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-[#E6EDF7] dark:border-slate-800 p-5">
                <div className="text-xs font-bold text-pink-600">{isBn ? 'মোট বিকাশ (bKash)' : 'bKash Revenue'}</div>
                <div className="text-2xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">
                  {formatCurrency(stats.totalBkash, lang)}
                </div>
              </div>
              <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-[#E6EDF7] dark:border-slate-800 p-5">
                <div className="text-xs font-bold text-orange-600">{isBn ? 'মোট নগদ (Nagad)' : 'Nagad Revenue'}</div>
                <div className="text-2xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">
                  {formatCurrency(stats.totalNagad, lang)}
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-[#E6EDF7] dark:border-slate-800 p-5 space-y-3">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                {isBn ? 'লেনদেন তালিকা' : 'Transaction Log'}
              </h3>
              {orders.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">
                  {isBn ? 'কোনো লেনদেন এখনো রেকর্ড হয়নি।' : 'No transactions recorded yet.'}
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E6EDF7] dark:border-slate-800 text-slate-500 font-bold">
                        <th className="py-2 pr-3">{isBn ? 'টোকেন' : 'Token'}</th>
                        <th className="py-2 pr-3">{isBn ? 'সময়' : 'Time'}</th>
                        <th className="py-2 pr-3">{isBn ? 'মাধ্যম' : 'Method'}</th>
                        <th className="py-2 pr-3">{isBn ? 'TrxID' : 'TrxID'}</th>
                        <th className="py-2 pr-3">{isBn ? 'টাকা' : 'Amount'}</th>
                        <th className="py-2 text-right">{isBn ? 'অবস্থা' : 'Status'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9] dark:divide-slate-800/70">
                      {orders.map((o) => (
                        <tr key={o.id}>
                          <td className="py-2.5 pr-3 font-bold text-blue-600">#{isBn ? toBnNumber(o.tokenNumber) : o.tokenNumber}</td>
                          <td className="py-2.5 pr-3 text-slate-500">{formatDateTimeShort(o.createdAt, lang)}</td>
                          <td className="py-2.5 pr-3 uppercase font-bold text-slate-700 dark:text-slate-200">{o.paymentMethod}</td>
                          <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-500">{o.trxId || '—'}</td>
                          <td className="py-2.5 pr-3 font-extrabold text-slate-900 dark:text-white">{formatCurrency(o.totalPrice, lang)}</td>
                          <td className="py-2.5 text-right">{statusBadge(o.status)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== 6. REFER (রেফার করুন) ==================== */}
        {activeTab === 'refer' && shop && (
          <div className="space-y-5 max-w-3xl">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-rose-500 text-white flex items-center justify-center shadow-sm">
                <Gift className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl font-black text-slate-900 dark:text-white">
                  {isBn ? 'রেফার করুন' : 'Refer a Print Shop'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isBn ? 'অন্যান্য কম্পিউটার ও ফটোকপি দোকানকে মুদ্রণ সিস্টেম শেয়ার করুন।' : 'Share your referral code with nearby print & photocopy shops.'}
                </p>
              </div>
            </div>

            <div className="rounded-3xl bg-white dark:bg-[#0F172A] border border-[#E6EDF7] dark:border-slate-800 p-6 space-y-4">
              <div className="text-xs font-bold text-slate-500">{isBn ? 'আপনার রেফারেল কোড' : 'Your Referral Code'}</div>
              <div className="flex flex-wrap items-center gap-3">
                <div className="px-5 py-3 rounded-2xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-xl font-mono font-black tracking-widest text-blue-700 dark:text-blue-300">
                  {shop.referralCode}
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(`${window.location.origin}/?ref=${shop.referralCode}`);
                      showToast(isBn ? 'রেফারেল লিংক কপি হয়েছে!' : 'Referral link copied!');
                    } catch {
                      showToast(shop.referralCode);
                    }
                  }}
                  className="px-4 py-3 rounded-2xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-4 h-4" />
                  <span>{isBn ? 'রেফারেল লিংক কপি করুন' : 'Copy Referral Link'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ==================== 7. SETTINGS (সেটিংস - 3 Tabs) ==================== */}
        {activeTab === 'settings' && draftShop && (
          <div className="space-y-5 max-w-4xl">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#0EA5E9] text-white flex items-center justify-center shadow-sm">
                <Settings className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl font-black text-slate-900 dark:text-white">
                  {isBn ? 'সেটিংস' : 'Settings'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {isBn ? 'দোকানের তথ্য, প্রিন্টের দাম এবং পেমেন্ট পদ্ধতি।' : 'Shop profile, print rates, and payment options.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-5 border-b border-[#E6EDF7] dark:border-slate-800">
              {(
                [
                  { id: 'shop', labelBn: 'দোকানের তথ্য', labelEn: 'Shop Info', icon: <Store className="w-3.5 h-3.5" /> },
                  { id: 'pricing', labelBn: 'প্রিন্টের দাম', labelEn: 'Print Pricing', icon: <Tag className="w-3.5 h-3.5" /> },
                  { id: 'payment', labelBn: 'পেমেন্ট ও অটো প্রিন্ট', labelEn: 'Payment & Auto Print', icon: <Wallet className="w-3.5 h-3.5" /> },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSettingsTab(t.id)}
                  className={`pb-2.5 text-xs font-extrabold inline-flex items-center gap-1.5 border-b-2 cursor-pointer transition ${
                    settingsTab === t.id
                      ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                      : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {t.icon}
                  <span>{isBn ? t.labelBn : t.labelEn}</span>
                </button>
              ))}
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-[#E6EDF7] dark:border-slate-800 p-6 space-y-5">
              {settingsTab === 'shop' && (
                <>
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[#2563EB] text-white flex items-center justify-center shrink-0">
                      <Store className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                        {isBn ? 'দোকানের তথ্য' : 'Shop Information'}
                      </h3>
                      <p className="text-xs text-slate-500">
                        {isBn ? 'গ্রাহকরা অর্ডার পেজে ও QR পোস্টারে এই নাম, ঠিকানা ও ফোন নম্বর দেখবেন।' : 'Shown on your QR poster and customer upload page.'}
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                        {isBn ? 'দোকানের নাম' : 'Shop Name'}
                      </label>
                      <input
                        type="text"
                        value={draftShop.shopName}
                        onChange={(e) => setDraftShop({ ...draftShop, shopName: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE6F5] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                        {isBn ? 'দোকানের লিংক' : 'Shop Slug'}
                      </label>
                      <input
                        type="text"
                        value={draftShop.shopSlug}
                        onChange={(e) => setDraftShop({ ...draftShop, shopSlug: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE6F5] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono text-slate-900 dark:text-white"
                      />
                      <p className="text-[10.5px] text-slate-400 mt-1 truncate">
                        {buildCustomerUploadUrl(draftShop.shopSlug)}
                      </p>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                        {isBn ? 'ঠিকানা' : 'Address'}
                      </label>
                      <input
                        type="text"
                        value={draftShop.address}
                        onChange={(e) => setDraftShop({ ...draftShop, address: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE6F5] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                        {isBn ? 'ফোন নম্বর' : 'Phone Number'}
                      </label>
                      <input
                        type="text"
                        value={draftShop.phone}
                        onChange={(e) => setDraftShop({ ...draftShop, phone: e.target.value })}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE6F5] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                </>
              )}

              {settingsTab === 'pricing' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {(
                    [
                      ['bwSingle', isBn ? 'সাদা-কালো (এক পাশে ৳)' : 'B&W Single (৳)'],
                      ['bwDouble', isBn ? 'সাদা-কালো (দুই পাশে ৳)' : 'B&W Double (৳)'],
                      ['colorSingle', isBn ? 'রঙিন (এক পাশে ৳)' : 'Color Single (৳)'],
                      ['colorDouble', isBn ? 'রঙিন (দুই পাশে ৳)' : 'Color Double (৳)'],
                      ['legalMultiplier', isBn ? 'লিগ্যাল সাইজ গুণিতক' : 'Legal Size Multiplier'],
                      ['a3Multiplier', isBn ? 'A3 সাইজ গুণিতক' : 'A3 Size Multiplier'],
                    ] as const
                  ).map(([key, label]) => (
                    <div key={key}>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                        {label}
                      </label>
                      <input
                        type="number"
                        step="0.25"
                        min={0}
                        value={draftShop.pricing[key]}
                        onChange={(e) =>
                          setDraftShop({
                            ...draftShop,
                            pricing: {
                              ...draftShop.pricing,
                              [key]: Number(e.target.value) || 0,
                            },
                          })
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl border border-[#DCE6F5] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold text-slate-900 dark:text-white"
                      />
                    </div>
                  ))}
                </div>
              )}

              {settingsTab === 'payment' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="flex items-center justify-between p-3.5 rounded-xl border border-[#E6EDF7] dark:border-slate-700 cursor-pointer">
                      <span className="text-xs font-extrabold text-slate-800 dark:text-white">
                        {isBn ? 'অটো প্রিন্ট চালু রাখুন' : 'Enable Auto Print'}
                      </span>
                      <input
                        type="checkbox"
                        checked={draftShop.autoPrint}
                        onChange={(e) => setDraftShop({ ...draftShop, autoPrint: e.target.checked })}
                        className="w-4 h-4 accent-blue-600"
                      />
                    </label>
                    <label className="flex items-center justify-between p-3.5 rounded-xl border border-[#E6EDF7] dark:border-slate-700 cursor-pointer">
                      <span className="text-xs font-extrabold text-slate-800 dark:text-white">
                        {isBn ? 'প্রিন্ট শেষে ফাইল স্বয়ংক্রিয়ভাবে মুছুন' : 'Auto-delete file after printing'}
                      </span>
                      <input
                        type="checkbox"
                        checked={draftShop.autoDeleteAfterPrint}
                        onChange={(e) =>
                          setDraftShop({ ...draftShop, autoDeleteAfterPrint: e.target.checked })
                        }
                        className="w-4 h-4 accent-blue-600"
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border border-[#E6EDF7] dark:border-slate-700">
                    <label className="inline-flex items-center gap-2 text-xs font-extrabold text-slate-800 dark:text-white cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draftShop.soundEnabled}
                        onChange={(e) => setDraftShop({ ...draftShop, soundEnabled: e.target.checked })}
                        className="w-4 h-4 accent-blue-600"
                      />
                      <span>{isBn ? 'নতুন অর্ডারে "টুং" শব্দ নোটিফিকেশন' : 'Order arrival chime ("Tung!")'}</span>
                    </label>
                    <button
                      type="button"
                      onClick={playMudronOrderChime}
                      className="px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>{isBn ? 'শব্দ পরীক্ষা' : 'Test Sound'}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                    <div className="p-4 rounded-xl border border-[#E6EDF7] dark:border-slate-700 space-y-2.5">
                      <label className="flex items-center gap-2 text-xs font-extrabold text-pink-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draftShop.allowBkash}
                          onChange={(e) => setDraftShop({ ...draftShop, allowBkash: e.target.checked })}
                          className="accent-pink-600"
                        />
                        <span>{isBn ? 'বিকাশ (bKash) চালু' : 'Accept bKash'}</span>
                      </label>
                      <input
                        type="text"
                        value={draftShop.bkashNumber}
                        onChange={(e) => setDraftShop({ ...draftShop, bkashNumber: e.target.value })}
                        placeholder="01XXXXXXXXX"
                        className="w-full px-3 py-2 rounded-lg border border-[#DCE6F5] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                      />
                    </div>
                    <div className="p-4 rounded-xl border border-[#E6EDF7] dark:border-slate-700 space-y-2.5">
                      <label className="flex items-center gap-2 text-xs font-extrabold text-orange-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draftShop.allowNagad}
                          onChange={(e) => setDraftShop({ ...draftShop, allowNagad: e.target.checked })}
                          className="accent-orange-600"
                        />
                        <span>{isBn ? 'নগদ (Nagad) চালু' : 'Accept Nagad'}</span>
                      </label>
                      <input
                        type="text"
                        value={draftShop.nagadNumber}
                        onChange={(e) => setDraftShop({ ...draftShop, nagadNumber: e.target.value })}
                        placeholder="01XXXXXXXXX"
                        className="w-full px-3 py-2 rounded-lg border border-[#DCE6F5] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-xs font-extrabold text-slate-800 dark:text-white cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draftShop.allowCash}
                      onChange={(e) => setDraftShop({ ...draftShop, allowCash: e.target.checked })}
                      className="accent-blue-600"
                    />
                    <span>{isBn ? 'কাউন্টারে ক্যাশ পেমেন্ট চালু রাখুন' : 'Allow Cash at Counter'}</span>
                  </label>
                </div>
              )}

              <div className="pt-4 border-t border-[#E6EDF7] dark:border-slate-800 flex justify-end">
                <button
                  type="button"
                  disabled={savingSettings}
                  onClick={() =>
                    void patchSettings(
                      draftShop,
                      isBn ? 'সেটিংস সংরক্ষণ করা হয়েছে!' : 'Settings saved!'
                    )
                  }
                  className="px-6 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{savingSettings ? (isBn ? 'সেভ হচ্ছে...' : 'Saving...') : isBn ? 'Save করুন' : 'Save'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Modals */}
      {shop && (
        <CounterOrderModal
          open={counterModalOpen}
          onClose={() => setCounterModalOpen(false)}
          lang={lang}
          shop={shop}
          localMode={backendMode === 'local'}
          onCreated={(order) => {
            showToast(
              isBn
                ? `কাউন্টার অর্ডার #${toBnNumber(order.tokenNumber)} যুক্ত হয়েছে!`
                : `Counter order #${order.tokenNumber} added!`
            );
            if (backendMode === 'local' || order.id.startsWith('loc-')) {
              setSnapshot(loadLocalMudronSnapshot());
            } else {
              void fetchState();
            }
            setActiveTab('orders');
            setOrderTab(order.status === 'completed' ? 'completed' : 'pending');
          }}
        />
      )}

      {shop && (
        <ConnectComputerModal
          open={connectModalOpen}
          onClose={() => setConnectModalOpen(false)}
          lang={lang}
          shopName={shop.shopName}
          agentVersion={agentVersion}
          pairing={snapshot?.activePairing || null}
          onGenerateCode={() => void handleGeneratePairing()}
          isGenerating={isGeneratingPair}
          localMode={backendMode === 'local'}
          onDownloadAgent={handleDownloadAgent}
        />
      )}

      <OrderFilePreviewModal
        order={previewOrder}
        onClose={() => setPreviewOrder(null)}
        lang={lang}
        onDirectPrint={handleBrowserDirectPrint}
        localMode={backendMode === 'local'}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-2xl bg-slate-900 dark:bg-blue-600 text-white text-xs font-bold shadow-xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 dark:text-white shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
};
