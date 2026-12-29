import JSZip from 'jszip';
import type {
  MudronColorMode,
  MudronDashboardSnapshot,
  MudronOrderStatus,
  MudronPaperSize,
  MudronPaymentMethod,
  MudronPrintOrder,
  MudronShopSettings,
  MudronSideMode,
} from '../types/mudron';
import {
  MUDRON_AGENT_VERSION,
  buildMudronAgentAutoStartBat,
  buildMudronAgentStartBat,
  buildSetupGuideBn,
  buildWindowsPowerShellAgentScript,
} from './mudronAgentScripts';
import { calculateMudronPrice } from './mudronUtils';

const LOCAL_STORE_KEY = 'nextstudio_mudron_store_v1';
const SERVER_URL_KEY = 'nextstudio_mudron_server_url_v1';
const IDB_NAME = 'nextstudio_mudron_files_v1';
const IDB_STORE = 'files';

interface LocalMudronStoreData {
  shop: MudronShopSettings;
  orders: MudronPrintOrder[];
  nextTokenNumber: number;
}

export function normalizeMudronServerUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return parsed.origin;
  } catch {
    return '';
  }
}

export function getMudronServerBaseUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    const param = new URLSearchParams(window.location.search).get('server');
    if (param) {
      const normalized = normalizeMudronServerUrl(param);
      if (normalized) return normalized;
    }
    return normalizeMudronServerUrl(localStorage.getItem(SERVER_URL_KEY) || '');
  } catch {
    return '';
  }
}

export function setMudronServerBaseUrl(raw: string): string {
  const normalized = normalizeMudronServerUrl(raw);
  try {
    if (normalized) localStorage.setItem(SERVER_URL_KEY, normalized);
    else localStorage.removeItem(SERVER_URL_KEY);
  } catch {
    // ignore storage errors
  }
  return normalized;
}

export function buildMudronApiUrl(apiPath: string): string {
  const base = getMudronServerBaseUrl();
  const normalizedPath = apiPath.startsWith('/') ? apiPath : `/${apiPath}`;
  return base ? `${base}${normalizedPath}` : normalizedPath;
}

export type MudronFetchResult<T> =
  | { ok: true; data: T }
  | { ok: false; unavailable: boolean; status: number; error: string };

export async function mudronFetchJson<T>(
  apiPath: string,
  init?: RequestInit
): Promise<MudronFetchResult<T>> {
  try {
    const resp = await fetch(buildMudronApiUrl(apiPath), init);
    const contentType = (resp.headers.get('content-type') || '').toLowerCase();
    const isJson = contentType.includes('application/json');

    // Vercel static hosting returns 404 or index.html (text/html) when no Node backend is mounted
    if (!isJson) {
      return {
        ok: false,
        unavailable: true,
        status: resp.status,
        error: `Mudron backend API unavailable (HTTP ${resp.status})`,
      };
    }

    const payload = await resp.json().catch(() => null);
    if (!resp.ok) {
      const errMsg =
        payload && typeof payload === 'object' && 'error' in payload && typeof payload.error === 'string'
          ? payload.error
          : `Request failed (HTTP ${resp.status})`;
      const isMissingRoute = resp.status === 404 && /not found/i.test(errMsg);
      return {
        ok: false,
        unavailable: isMissingRoute,
        status: resp.status,
        error: errMsg,
      };
    }
    return { ok: true, data: payload as T };
  } catch (err) {
    return {
      ok: false,
      unavailable: true,
      status: 0,
      error: err instanceof Error ? err.message : 'Unable to reach Mudron backend server',
    };
  }
}

function generateReferralCode(): string {
  const chars = 'ABCDEF0123456789';
  let out = '';
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return `NEXT-${out}`;
}

export function createDefaultMudronShop(): MudronShopSettings {
  const expires = new Date();
  expires.setMonth(expires.getMonth() + 1);
  return {
    shopName: 'TAWAKKUL CORNER',
    shopSlug: 'tawakkul-corner',
    address: 'BESIDE KOBI NAZRUL SCHOOL, CHATIR BAZAR, TEPIRBARI, SREEPUR, GAZIPUR',
    phone: '+8801636505640',
    email: 'rakibulhasantohin@gmail.com',
    autoPrint: true,
    autoDeleteAfterPrint: true,
    soundEnabled: true,
    allowCash: true,
    allowBkash: true,
    bkashNumber: '01636505640',
    bkashType: 'personal',
    allowNagad: true,
    nagadNumber: '01636505640',
    pricing: {
      bwSingle: 3,
      bwDouble: 5,
      colorSingle: 10,
      colorDouble: 16,
      legalMultiplier: 1.25,
      a3Multiplier: 2,
      photoPrintPrice: 25,
    },
    referralCode: generateReferralCode(),
    deviceLimit: 2,
    monthlyFeePerDevice: 300,
    subscriptionExpiresAt: expires.toISOString(),
    dismissedAutoPrintBanner: false,
  };
}

function readLocalStore(): LocalMudronStoreData {
  const defaultShop = createDefaultMudronShop();
  if (typeof window === 'undefined') {
    return { shop: defaultShop, orders: [], nextTokenNumber: 1 };
  }
  try {
    const raw = localStorage.getItem(LOCAL_STORE_KEY);
    if (!raw) return { shop: defaultShop, orders: [], nextTokenNumber: 1 };
    const parsed = JSON.parse(raw) as Partial<LocalMudronStoreData>;
    return {
      shop: {
        ...defaultShop,
        ...(parsed.shop || {}),
        pricing: {
          ...defaultShop.pricing,
          ...(parsed.shop?.pricing || {}),
        },
      },
      orders: Array.isArray(parsed.orders) ? parsed.orders : [],
      nextTokenNumber: typeof parsed.nextTokenNumber === 'number' && parsed.nextTokenNumber > 0 ? parsed.nextTokenNumber : 1,
    };
  } catch {
    return { shop: defaultShop, orders: [], nextTokenNumber: 1 };
  }
}

function writeLocalStore(data: LocalMudronStoreData): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_STORE_KEY, JSON.stringify(data));
  } catch {
    // ignore quota issues
  }
}

export function loadLocalMudronSnapshot(): MudronDashboardSnapshot {
  const data = readLocalStore();
  return {
    shop: data.shop,
    orders: data.orders,
    devices: [],
    activePairing: null,
    agentVersion: MUDRON_AGENT_VERSION,
    serverTime: Date.now(),
  };
}

export function saveLocalMudronShopPatch(patch: Partial<MudronShopSettings>): MudronShopSettings {
  const data = readLocalStore();
  const nextShop: MudronShopSettings = {
    ...data.shop,
    ...patch,
    pricing: {
      ...data.shop.pricing,
      ...(patch.pricing || {}),
    },
  };
  writeLocalStore({ ...data, shop: nextShop });
  return nextShop;
}

export function getLocalPublicShop(slug: string) {
  const { shop } = readLocalStore();
  if (slug && shop.shopSlug !== slug && slug !== 'tawakkul-corner') {
    return null;
  }
  return {
    shopName: shop.shopName,
    shopSlug: shop.shopSlug,
    address: shop.address,
    phone: shop.phone,
    allowCash: shop.allowCash,
    allowBkash: shop.allowBkash,
    bkashNumber: shop.bkashNumber,
    bkashType: shop.bkashType,
    allowNagad: shop.allowNagad,
    nagadNumber: shop.nagadNumber,
    pricing: shop.pricing,
    autoPrint: shop.autoPrint,
    onlinePrinterCount: 0,
  };
}

// ---------- IndexedDB temporary file storage for local browser mode ----------
function openMudronFileDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveLocalOrderFile(orderId: string, blob: Blob): Promise<void> {
  try {
    const db = await openMudronFileDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(blob, orderId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore IDB errors
  }
}

export async function getLocalOrderFileBlob(orderId: string): Promise<Blob | null> {
  try {
    const db = await openMudronFileDb();
    const blob = await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(orderId);
      req.onsuccess = () => resolve((req.result as Blob) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return blob;
  } catch {
    return null;
  }
}

export async function deleteLocalOrderFile(orderId: string): Promise<void> {
  try {
    const db = await openMudronFileDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(orderId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}

export async function createLocalMudronOrder(params: {
  file: File;
  pageCount: number;
  copies: number;
  paperSize: MudronPaperSize;
  colorMode: MudronColorMode;
  sideMode: MudronSideMode;
  paymentMethod: MudronPaymentMethod;
  paymentStatus: 'paid' | 'due';
  source: 'qr' | 'counter';
  trxId?: string;
  customerName?: string;
  customerPhone?: string;
}): Promise<MudronPrintOrder> {
  const data = readLocalStore();
  const tokenNumber = data.nextTokenNumber;
  const id = `loc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const price = calculateMudronPrice(data.shop.pricing, {
    pageCount: params.pageCount,
    copies: params.copies,
    paperSize: params.paperSize,
    colorMode: params.colorMode,
    sideMode: params.sideMode,
  });

  await saveLocalOrderFile(id, params.file);

  const order: MudronPrintOrder = {
    id,
    tokenNumber,
    createdAt: Date.now(),
    fileName: params.file.name,
    mimeType: params.file.type || (params.file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/png'),
    fileSizeBytes: params.file.size,
    fileDeleted: false,
    pageCount: Math.max(1, params.pageCount),
    copies: Math.max(1, params.copies),
    paperSize: params.paperSize,
    colorMode: params.colorMode,
    sideMode: params.sideMode,
    unitPrice: price.unitPrice,
    totalPrice: price.totalPrice,
    paymentMethod: params.paymentMethod,
    paymentStatus: params.paymentStatus,
    trxId: params.trxId || undefined,
    customerName: params.customerName || undefined,
    customerPhone: params.customerPhone || undefined,
    status: 'pending',
    source: params.source,
  };

  writeLocalStore({
    ...data,
    orders: [order, ...data.orders],
    nextTokenNumber: tokenNumber + 1,
  });

  return order;
}

export async function updateLocalMudronOrder(
  id: string,
  patch: { status?: MudronOrderStatus; paymentStatus?: 'paid' | 'due' }
): Promise<MudronPrintOrder | null> {
  const data = readLocalStore();
  let updated: MudronPrintOrder | null = null;
  const nextOrders = data.orders.map((o) => {
    if (o.id !== id) return o;
    const next: MudronPrintOrder = { ...o };
    if (patch.paymentStatus) next.paymentStatus = patch.paymentStatus;
    if (patch.status) {
      next.status = patch.status;
      if (patch.status === 'completed') {
        next.completedAt = Date.now();
        if (data.shop.autoDeleteAfterPrint && !next.fileDeleted) {
          next.fileDeleted = true;
          void deleteLocalOrderFile(id);
        }
      } else if (patch.status === 'cancelled' && !next.fileDeleted) {
        next.fileDeleted = true;
        void deleteLocalOrderFile(id);
      }
    }
    updated = next;
    return next;
  });
  writeLocalStore({ ...data, orders: nextOrders });
  return updated;
}

export async function deleteLocalMudronOrder(id: string): Promise<void> {
  const data = readLocalStore();
  await deleteLocalOrderFile(id);
  writeLocalStore({
    ...data,
    orders: data.orders.filter((o) => o.id !== id),
  });
}

export async function downloadMudronAgentZipClient(opts: {
  serverUrl: string;
  shopName: string;
  pairingCode?: string;
}): Promise<void> {
  const effectiveUrl = (opts.serverUrl || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/+$/, '');
  const zip = new JSZip();
  zip.file(
    'agent-config.json',
    JSON.stringify(
      {
        serverUrl: effectiveUrl,
        pairingCode: opts.pairingCode || '',
        deviceId: '',
        deviceToken: '',
        shopName: opts.shopName,
        agentVersion: MUDRON_AGENT_VERSION,
      },
      null,
      2
    )
  );
  zip.file('NextStudio-Mudron-Agent.ps1', buildWindowsPowerShellAgentScript());
  zip.file('Start-Mudron-Agent.bat', buildMudronAgentStartBat());
  zip.file('Install-AutoStart.bat', buildMudronAgentAutoStartBat());
  zip.file('SETUP-GUIDE-BN.txt', buildSetupGuideBn(effectiveUrl));

  const blob = await zip.generateAsync({ type: 'blob' });
  const a = document.createElement('a');
  const url = URL.createObjectURL(blob);
  a.href = url;
  a.download = `NextStudio-Mudron-Agent-${MUDRON_AGENT_VERSION}.zip`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
