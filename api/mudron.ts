import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const AGENT_VERSION = 'v2.3.0';
const DEFAULT_SHOP_SLUG = 'tawakkul-corner';
const DEVICE_ONLINE_WINDOW_MS = 55_000;
const ORDER_RETENTION_MS = 24 * 60 * 60 * 1000; // Auto-delete completed/cancelled orders after 24h
const CLEANUP_INTERVAL_MS = 15 * 60 * 1000; // Sweep at most once per 15 min per instance
const MAX_CHUNK_CHARS = 600_000; // safely below 700k rules cap and 1MB Firestore limit
const MAX_UPLOAD_BYTES = 3_500_000; // safely within Vercel serverless payload ceiling

interface VercelRequest {
  method?: string;
  url?: string;
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
  on?: (event: string, listener: (chunk?: Uint8Array | string) => void) => void;
  [Symbol.asyncIterator]?: () => AsyncIterator<Uint8Array | string>;
}

interface VercelResponse {
  status: (code: number) => VercelResponse;
  json: (body: unknown) => void;
  send?: (body: unknown) => void;
  end: (body?: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

interface FirebaseCfg {
  projectId: string;
  firestoreDatabaseId: string;
  apiKey: string;
}

function loadFirebaseCfg(): FirebaseCfg {
  try {
    const cfgPath = path.join(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as Partial<FirebaseCfg>;
      if (parsed.projectId && parsed.firestoreDatabaseId && parsed.apiKey) {
        return {
          projectId: parsed.projectId,
          firestoreDatabaseId: parsed.firestoreDatabaseId,
          apiKey: parsed.apiKey,
        };
      }
    }
  } catch {
    // fallback below
  }
  return {
    projectId: process.env.FIREBASE_PROJECT_ID || 'telemsg-app',
    firestoreDatabaseId:
      process.env.FIREBASE_DATABASE_ID || 'ai-studio-photostudiobd-1654c319-cc64-4dde-982a-66a114f3a9fd',
    apiKey: process.env.FIREBASE_API_KEY || 'AIzaSyCik2rjcl7TKRiLGhGw8ID5YZepiAJHCSs',
  };
}

const FB_CFG = loadFirebaseCfg();
const FS_BASE = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(FB_CFG.projectId)}/databases/${encodeURIComponent(FB_CFG.firestoreDatabaseId)}/documents`;

type FsValue =
  | { nullValue: null }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { stringValue: string }
  | { arrayValue: { values?: FsValue[] } }
  | { mapValue: { fields?: Record<string, FsValue> } };

function toFsValue(val: unknown): FsValue {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    if (Number.isInteger(val) && Number.isSafeInteger(val)) return { integerValue: String(val) };
    return { doubleValue: val };
  }
  if (typeof val === 'string') return { stringValue: val };
  if (Array.isArray(val)) return { arrayValue: { values: val.map((item) => toFsValue(item)) } };
  if (typeof val === 'object') {
    const fields: Record<string, FsValue> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) fields[k] = toFsValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function fromFsValue(fv: FsValue | undefined): unknown {
  if (!fv) return undefined;
  if ('nullValue' in fv) return null;
  if ('booleanValue' in fv) return fv.booleanValue;
  if ('integerValue' in fv) return Number(fv.integerValue);
  if ('doubleValue' in fv) return Number(fv.doubleValue);
  if ('stringValue' in fv) return fv.stringValue;
  if ('arrayValue' in fv) return (fv.arrayValue.values || []).map((x) => fromFsValue(x));
  if ('mapValue' in fv) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(fv.mapValue.fields || {})) {
      out[k] = fromFsValue(v);
    }
    return out;
  }
  return undefined;
}

function toFsFields(obj: Record<string, unknown>): Record<string, FsValue> {
  const fields: Record<string, FsValue> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) fields[k] = toFsValue(v);
  }
  return fields;
}

function fromFsDoc<T = Record<string, unknown>>(doc: { fields?: Record<string, FsValue> }): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(doc.fields || {})) {
    out[k] = fromFsValue(v);
  }
  return out as T;
}

async function fsGet<T = Record<string, unknown>>(docPath: string): Promise<T | null> {
  const url = `${FS_BASE}/${docPath}?key=${encodeURIComponent(FB_CFG.apiKey)}`;
  const resp = await fetch(url);
  if (resp.status === 404) return null;
  if (!resp.ok) {
    throw new Error(`Firestore GET ${docPath} failed (${resp.status}): ${await resp.text()}`);
  }
  const doc = (await resp.json()) as { fields?: Record<string, FsValue> };
  return fromFsDoc<T>(doc);
}

async function fsCreate(docPath: string, data: Record<string, unknown>): Promise<void> {
  const parts = docPath.split('/');
  const docId = parts.pop()!;
  const collectionPath = parts.join('/');
  const url = `${FS_BASE}/${collectionPath}?documentId=${encodeURIComponent(docId)}&key=${encodeURIComponent(FB_CFG.apiKey)}`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: toFsFields(data) }),
  });
  if (!resp.ok) {
    throw new Error(`Firestore CREATE ${docPath} failed (${resp.status}): ${await resp.text()}`);
  }
}

async function fsPatch(docPath: string, data: Record<string, unknown>, fieldPaths: string[]): Promise<void> {
  const masks = fieldPaths.map((f) => `updateMask.fieldPaths=${encodeURIComponent(f)}`).join('&');
  const url = `${FS_BASE}/${docPath}?${masks}&key=${encodeURIComponent(FB_CFG.apiKey)}`;
  const resp = await fetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: toFsFields(data) }),
  });
  if (!resp.ok) {
    throw new Error(`Firestore PATCH ${docPath} failed (${resp.status}): ${await resp.text()}`);
  }
}

async function fsDelete(docPath: string): Promise<void> {
  const url = `${FS_BASE}/${docPath}?key=${encodeURIComponent(FB_CFG.apiKey)}`;
  const resp = await fetch(url, { method: 'DELETE' });
  if (!resp.ok && resp.status !== 404) {
    throw new Error(`Firestore DELETE ${docPath} failed (${resp.status}): ${await resp.text()}`);
  }
}

async function fsQueryEq<T = Record<string, unknown>>(
  collectionId: string,
  field: string,
  value: string,
  parentPath = '',
  limit = 100
): Promise<T[]> {
  const baseUrl = parentPath ? `${FS_BASE}/${parentPath}:runQuery` : `${FS_BASE}:runQuery`;
  const url = `${baseUrl}?key=${encodeURIComponent(FB_CFG.apiKey)}`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId }],
        where: {
          fieldFilter: {
            field: { fieldPath: field },
            op: 'EQUAL',
            value: { stringValue: value },
          },
        },
        limit,
      },
    }),
  });
  if (!resp.ok) {
    throw new Error(`Firestore QUERY ${collectionId} failed (${resp.status}): ${await resp.text()}`);
  }
  const rows = (await resp.json()) as Array<{ document?: { fields?: Record<string, FsValue> } }>;
  return rows.filter((r) => Boolean(r.document)).map((r) => fromFsDoc<T>(r.document!));
}

async function fsQueryIn<T = Record<string, unknown>>(
  collectionId: string,
  field: string,
  values: string[],
  limit = 100
): Promise<T[]> {
  const url = `${FS_BASE}:runQuery?key=${encodeURIComponent(FB_CFG.apiKey)}`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId }],
        where: {
          fieldFilter: {
            field: { fieldPath: field },
            op: 'IN',
            value: {
              arrayValue: {
                values: values.map((v) => ({ stringValue: v })),
              },
            },
          },
        },
        limit,
      },
    }),
  });
  if (!resp.ok) {
    throw new Error(`Firestore QUERY IN ${collectionId} failed (${resp.status}): ${await resp.text()}`);
  }
  const rows = (await resp.json()) as Array<{ document?: { fields?: Record<string, FsValue> } }>;
  return rows.filter((r) => Boolean(r.document)).map((r) => fromFsDoc<T>(r.document!));
}

function sha256(str: string): string {
  return crypto.createHash('sha256').update(str).digest('hex');
}

function sanitizeId(raw: string, fallbackPrefix: string): string {
  const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
  return clean || `${fallbackPrefix}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
}

function getHeader(req: VercelRequest, name: string): string {
  const h = req.headers || {};
  const val = h[name.toLowerCase()] ?? h[name];
  if (Array.isArray(val)) return val[0] || '';
  return typeof val === 'string' ? val : '';
}

function getOrigin(req: VercelRequest): string {
  const proto = getHeader(req, 'x-forwarded-proto').split(',')[0].trim() || 'https';
  const host = getHeader(req, 'x-forwarded-host').split(',')[0].trim() || getHeader(req, 'host') || 'nextstudio-alpha.vercel.app';
  return `${proto}://${host}`;
}

function getApiSubPath(req: VercelRequest): string {
  const qPath = req.query?.path;
  if (typeof qPath === 'string' && qPath.trim()) {
    return qPath.replace(/^\/+|\/+$/g, '');
  }
  if (Array.isArray(qPath) && qPath.length > 0) {
    return qPath.join('/').replace(/^\/+|\/+$/g, '');
  }
  const rawUrl = (req.url || '').split('?')[0];
  return rawUrl.replace(/^\/api\/mudron\/?/, '').replace(/^\/+|\/+$/g, '');
}

async function readRawBody(req: VercelRequest): Promise<Buffer> {
  const chunks: Buffer[] = [];
  if (req[Symbol.asyncIterator]) {
    for await (const chunk of req as AsyncIterable<Uint8Array | string>) {
      chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }
  if (req.on) {
    return await new Promise<Buffer>((resolve, reject) => {
      req.on!('data', (chunk?: Uint8Array | string) => {
        if (!chunk) return;
        chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : Buffer.from(chunk));
      });
      req.on!('end', () => resolve(Buffer.concat(chunks)));
      req.on!('error', () => reject(new Error('Body read error')));
    });
  }
  return Buffer.alloc(0);
}

async function readJsonBody(req: VercelRequest): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string' && req.body.trim()) {
    try {
      return JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  const buf = await readRawBody(req);
  if (buf.length === 0) return {};
  try {
    return JSON.parse(buf.toString('utf-8')) as Record<string, unknown>;
  } catch {
    return {};
  }
}

interface ParsedMultipart {
  fields: Record<string, string>;
  file?: { buffer: Buffer; filename: string; mimeType: string };
}

function parseMultipart(raw: Buffer, contentType: string): ParsedMultipart {
  const m = contentType.match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
  if (!m) return { fields: {} };
  const boundary = `--${m[1] || m[2]}`;
  const bBuf = Buffer.from(boundary);
  const fields: Record<string, string> = {};
  let file: ParsedMultipart['file'];

  let pos = raw.indexOf(bBuf);
  while (pos !== -1) {
    pos += bBuf.length;
    if (raw[pos] === 45 && raw[pos + 1] === 45) break; // --
    if (raw[pos] === 13 && raw[pos + 1] === 10) pos += 2;
    const next = raw.indexOf(bBuf, pos);
    if (next === -1) break;
    let part = raw.subarray(pos, next);
    if (part.length >= 2 && part[part.length - 2] === 13 && part[part.length - 1] === 10) {
      part = part.subarray(0, part.length - 2);
    }
    const headerEnd = part.indexOf(Buffer.from('\r\n\r\n'));
    if (headerEnd !== -1) {
      const headerStr = part.subarray(0, headerEnd).toString('utf-8');
      const bodyBuf = part.subarray(headerEnd + 4);
      const dispMatch = headerStr.match(/name="([^"]+)"(?:;\s*filename="([^"]*)")?/i);
      if (dispMatch) {
        const name = dispMatch[1];
        const filename = dispMatch[2];
        if (filename !== undefined) {
          const typeMatch = headerStr.match(/content-type:\s*([^\r\n]+)/i);
          file = {
            buffer: Buffer.from(bodyBuf),
            filename: filename || 'document.pdf',
            mimeType: typeMatch ? typeMatch[1].trim() : 'application/octet-stream',
          };
        } else {
          fields[name] = bodyBuf.toString('utf-8');
        }
      }
    }
    pos = next;
  }
  return { fields, file };
}

interface PricingCfg {
  bwSingle: number;
  bwDouble: number;
  colorSingle: number;
  colorDouble: number;
  legalMultiplier: number;
  a3Multiplier: number;
  photoPrintPrice: number;
}

interface ShopDoc {
  shopName: string;
  shopSlug: string;
  address: string;
  phone: string;
  email: string;
  autoPrint: boolean;
  autoDeleteAfterPrint: boolean;
  soundEnabled: boolean;
  allowCash: boolean;
  allowBkash: boolean;
  bkashNumber: string;
  bkashType: 'personal' | 'merchant';
  allowNagad: boolean;
  nagadNumber: string;
  pricing: PricingCfg;
  referralCode: string;
  deviceLimit: number;
  monthlyFeePerDevice: number;
  subscriptionExpiresAt: string;
  dismissedAutoPrintBanner: boolean;
  nextTokenNumber: number;
  updatedAt: number;
}

interface PrinterDoc {
  id: string;
  name: string;
  status: 'ready' | 'busy' | 'offline';
  type: 'color' | 'bw' | 'both';
  paperSizes: Array<'A4' | 'Legal' | 'A3'>;
  duplexSizes: Array<'A4' | 'Legal' | 'A3'>;
  enabled: boolean;
  isDefault?: boolean;
}

interface DeviceDoc {
  id: string;
  shopSlug: string;
  name: string;
  agentVersion: string;
  platform: string;
  tokenHash: string;
  lastSeenAt: number;
  createdAt: number;
  printers: PrinterDoc[];
}

interface PairingDoc {
  code: string;
  shopSlug: string;
  createdAt: number;
  expiresAt: number;
  used: boolean;
  usedByDeviceId?: string;
}

interface OrderDoc {
  id: string;
  shopSlug: string;
  tokenNumber: number;
  createdAt: number;
  completedAt?: number;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  fileChunkCount: number;
  fileDeleted: boolean;
  pageCount: number;
  copies: number;
  paperSize: 'A4' | 'Legal' | 'A3';
  colorMode: 'bw' | 'color';
  sideMode: 'single' | 'double';
  unitPrice: number;
  totalPrice: number;
  paymentMethod: 'cash' | 'bkash' | 'nagad';
  paymentStatus: 'paid' | 'due';
  trxId?: string;
  customerName?: string;
  customerPhone?: string;
  status: 'pending' | 'printing' | 'completed' | 'cancelled';
  source: 'qr' | 'counter';
  assignedPrinterName?: string;
  assignedDeviceId?: string;
  notes?: string;
  retryCount?: number;
  nextRetryAt?: number;
  autoPaused?: boolean;
}

let cachedShop: { doc: ShopDoc; at: number } | null = null;
const SHOP_CACHE_TTL_MS = 15_000;
let cachedDevices: { list: DeviceDoc[]; at: number } | null = null;
const DEVICES_CACHE_TTL_MS = 10_000;
let cachedStatePayload: { data: Record<string, unknown>; at: number } | null = null;
const STATE_CACHE_TTL_MS = 2_000;
let lastCleanupAt = 0;
let cleanupRunning = false;
const verifiedDeviceCache = new Map<string, { doc: DeviceDoc; tokenHash: string; at: number }>();
const DEVICE_CACHE_TTL_MS = 15_000;
const recentFileCache = new Map<string, { buf: Buffer; at: number }>();
const FILE_CACHE_TTL_MS = 120_000;
const MAX_CACHED_FILES = 10;

function cacheOrderFile(orderId: string, buf: Buffer) {
  if (buf.length > MAX_UPLOAD_BYTES) return;
  if (recentFileCache.size >= MAX_CACHED_FILES) {
    const oldestKey = recentFileCache.keys().next().value;
    if (oldestKey) recentFileCache.delete(oldestKey);
  }
  recentFileCache.set(orderId, { buf, at: Date.now() });
}

function getCachedOrderFile(orderId: string): Buffer | null {
  const hit = recentFileCache.get(orderId);
  if (!hit) return null;
  if (Date.now() - hit.at > FILE_CACHE_TTL_MS) {
    recentFileCache.delete(orderId);
    return null;
  }
  return hit.buf;
}

function invalidateShopCache() {
  cachedShop = null;
  cachedStatePayload = null;
}

function invalidateDevicesCache() {
  cachedDevices = null;
  cachedStatePayload = null;
}

function invalidateStateCache() {
  cachedStatePayload = null;
}

async function getShopDevices(shopSlug: string): Promise<DeviceDoc[]> {
  if (cachedDevices && Date.now() - cachedDevices.at < DEVICES_CACHE_TTL_MS) {
    return cachedDevices.list;
  }
  const list = await fsQueryEq<DeviceDoc>('mudron_devices', 'shopSlug', shopSlug, '', 50);
  cachedDevices = { list, at: Date.now() };
  return list;
}

function isOrderExpired(o: OrderDoc, now: number): boolean {
  if (o.status !== 'completed' && o.status !== 'cancelled') return false;
  const refTime = Number(o.completedAt || o.createdAt || 0);
  return refTime > 0 && now - refTime >= ORDER_RETENTION_MS;
}

async function sweepExpiredOrdersIfDue(knownOrders?: OrderDoc[]): Promise<void> {
  const now = Date.now();
  if (cleanupRunning || now - lastCleanupAt < CLEANUP_INTERVAL_MS) return;
  cleanupRunning = true;
  lastCleanupAt = now;
  try {
    const candidates = knownOrders
      ? knownOrders
      : await fsQueryIn<OrderDoc>('mudron_orders', 'status', ['completed', 'cancelled'], 150);
    const expired = candidates.filter((o) => isOrderExpired(o, now)).slice(0, 40);
    if (expired.length === 0) return;
    await Promise.all(
      expired.map(async (o) => {
        recentFileCache.delete(o.id);
        if (!o.fileDeleted) {
          await deleteOrderFileChunks(o.id);
        }
        await fsDelete(`mudron_orders/${o.id}`);
      })
    );
    invalidateStateCache();
  } catch {
    // non-fatal background cleanup
  } finally {
    cleanupRunning = false;
  }
}

async function ensureDefaultShop(): Promise<ShopDoc> {
  if (cachedShop && Date.now() - cachedShop.at < SHOP_CACHE_TTL_MS) {
    return cachedShop.doc;
  }
  const existing = await fsGet<ShopDoc>(`mudron_shops/${DEFAULT_SHOP_SLUG}`);
  if (existing) {
    cachedShop = { doc: existing, at: Date.now() };
    return existing;
  }
  const expires = new Date();
  expires.setMonth(expires.getMonth() + 1);
  const shop: ShopDoc = {
    shopName: 'TAWAKKUL CORNER',
    shopSlug: DEFAULT_SHOP_SLUG,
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
    referralCode: `NEXT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    deviceLimit: 2,
    monthlyFeePerDevice: 300,
    subscriptionExpiresAt: expires.toISOString(),
    dismissedAutoPrintBanner: false,
    nextTokenNumber: 1,
    updatedAt: Date.now(),
  };
  await fsCreate(`mudron_shops/${DEFAULT_SHOP_SLUG}`, shop as unknown as Record<string, unknown>);
  return shop;
}

function isVirtualPrinterName(name: string): boolean {
  const n = name.toLowerCase();
  return (
    n.includes('print to pdf') ||
    n.includes('xps document') ||
    n.includes('onenote') ||
    n.includes('fax') ||
    n.includes('pdf writer') ||
    n.includes('pdfcreator') ||
    n.includes('cutepdf') ||
    n.includes('dopdf') ||
    n.includes('nitro pdf') ||
    n.includes('foxit reader pdf') ||
    n.includes('adobe pdf') ||
    n.includes('send to')
  );
}

function normalizePrinters(raw: unknown, existingPrinters: PrinterDoc[] = []): PrinterDoc[] {
  if (!Array.isArray(raw)) return existingPrinters.slice(0, 20);
  const prevByName = new Map(existingPrinters.map((p) => [p.name.toLowerCase(), p]));
  const out: PrinterDoc[] = [];
  for (let i = 0; i < Math.min(raw.length, 20); i++) {
    const obj = (raw[i] && typeof raw[i] === 'object' ? raw[i] : {}) as Record<string, unknown>;
    const name = (typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : `Printer ${i + 1}`).slice(0, 120);
    const prev = prevByName.get(name.toLowerCase());
    const id = (prev?.id || name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `printer-${i + 1}`).slice(0, 80);
    const statusRaw = obj.status;
    const status: PrinterDoc['status'] = statusRaw === 'busy' || statusRaw === 'offline' ? statusRaw : 'ready';
    const typeRaw = obj.type;
    const type: PrinterDoc['type'] =
      prev?.type || (typeRaw === 'bw' || typeRaw === 'both' || typeRaw === 'color' ? typeRaw : 'color');
    const paperSizes = Array.isArray(obj.paperSizes)
      ? obj.paperSizes.filter((s): s is 'A4' | 'Legal' | 'A3' => s === 'A4' || s === 'Legal' || s === 'A3')
      : prev?.paperSizes || ['A4', 'Legal', 'A3'];
    const duplexSizes = Array.isArray(obj.duplexSizes)
      ? obj.duplexSizes.filter((s): s is 'A4' | 'Legal' | 'A3' => s === 'A4' || s === 'Legal' || s === 'A3')
      : prev?.duplexSizes || ['A4', 'Legal'];
    const virtual = isVirtualPrinterName(name);
    out.push({
      id,
      name,
      status,
      type,
      paperSizes: paperSizes.length > 0 ? paperSizes.slice(0, 6) : ['A4'],
      duplexSizes: duplexSizes.slice(0, 6),
      enabled: virtual ? false : prev ? prev.enabled : obj.enabled !== false,
      isDefault: Boolean(obj.isDefault),
    });
  }
  return out;
}

function sanitizeDevice(dev: DeviceDoc) {
  const online = Date.now() - Number(dev.lastSeenAt || 0) <= DEVICE_ONLINE_WINDOW_MS;
  return {
    id: dev.id,
    name: dev.name,
    agentVersion: dev.agentVersion,
    online,
    lastSeenAt: dev.lastSeenAt,
    platform: dev.platform,
    printers: (dev.printers || []).map((p) => ({
      ...p,
      status: online ? p.status : 'offline',
    })),
  };
}

function calcPrice(
  pricing: PricingCfg,
  opts: {
    pageCount: number;
    copies: number;
    paperSize: 'A4' | 'Legal' | 'A3';
    colorMode: 'bw' | 'color';
    sideMode: 'single' | 'double';
  }
) {
  const base =
    opts.colorMode === 'color'
      ? opts.sideMode === 'double'
        ? pricing.colorDouble
        : pricing.colorSingle
      : opts.sideMode === 'double'
      ? pricing.bwDouble
      : pricing.bwSingle;
  const mult = opts.paperSize === 'A3' ? pricing.a3Multiplier : opts.paperSize === 'Legal' ? pricing.legalMultiplier : 1;
  const unitPrice = Math.max(1, Math.round(base * mult));
  const sheets = opts.sideMode === 'double' ? Math.max(1, Math.ceil(opts.pageCount / 2)) : Math.max(1, opts.pageCount);
  return { unitPrice, totalPrice: Math.max(1, unitPrice * sheets * Math.max(1, opts.copies)) };
}

async function saveOrderFileChunks(orderId: string, fileBuf: Buffer): Promise<number> {
  const b64 = fileBuf.toString('base64');
  const count = Math.ceil(b64.length / MAX_CHUNK_CHARS);
  const now = Date.now();
  await Promise.all(
    Array.from({ length: count }, (_, i) => {
      const slice = b64.slice(i * MAX_CHUNK_CHARS, (i + 1) * MAX_CHUNK_CHARS);
      return fsCreate(`mudron_order_files/${orderId}/chunks/c${i}`, {
        orderId,
        index: i,
        data: slice,
        createdAt: now,
      });
    })
  );
  return count;
}

async function readOrderFileBuffer(orderId: string, expectedChunkCount?: number): Promise<Buffer | null> {
  const hot = getCachedOrderFile(orderId);
  if (hot) return hot;

  const queryOnce = async () =>
    fsQueryEq<{ index: number; data: string }>(
      'chunks',
      'orderId',
      orderId,
      `mudron_order_files/${orderId}`,
      100
    );

  let chunks = await queryOnce();
  if (chunks.length === 0) {
    // Handle rare Firestore eventual-consistency delay immediately after upload
    await new Promise((r) => setTimeout(r, 350));
    chunks = await queryOnce();
  }
  if (chunks.length === 0 && expectedChunkCount && expectedChunkCount > 0) {
    const direct = await Promise.all(
      Array.from({ length: Math.min(expectedChunkCount, 40) }, (_, i) =>
        fsGet<{ index: number; data: string }>(`mudron_order_files/${orderId}/chunks/c${i}`)
      )
    );
    chunks = direct.filter((c): c is { index: number; data: string } => Boolean(c && c.data));
  }
  if (chunks.length === 0) return null;
  chunks.sort((a, b) => Number(a.index) - Number(b.index));
  const buf = Buffer.from(chunks.map((c) => c.data).join(''), 'base64');
  cacheOrderFile(orderId, buf);
  return buf;
}

async function deleteOrderFileChunks(orderId: string): Promise<void> {
  try {
    const chunks = await fsQueryEq<{ index: number }>(
      'chunks',
      'orderId',
      orderId,
      `mudron_order_files/${orderId}`,
      100
    );
    await Promise.all(chunks.map((c) => fsDelete(`mudron_order_files/${orderId}/chunks/c${c.index}`)));
  } catch {
    // ignore cleanup error
  }
}

async function verifyDevice(req: VercelRequest): Promise<DeviceDoc | null> {
  const deviceId = sanitizeId(getHeader(req, 'x-device-id'), 'dev');
  const token = getHeader(req, 'x-device-token').trim();
  if (!deviceId || !token) return null;
  const tokenHash = sha256(token);
  const cached = verifiedDeviceCache.get(deviceId);
  if (cached && cached.tokenHash === tokenHash && Date.now() - cached.at < DEVICE_CACHE_TTL_MS) {
    return cached.doc;
  }
  const dev = await fsGet<DeviceDoc>(`mudron_devices/${deviceId}`);
  if (!dev || dev.tokenHash !== tokenHash) return null;
  verifiedDeviceCache.set(deviceId, { doc: dev, tokenHash, at: Date.now() });
  return dev;
}

const MUDRON_AGENT_CS_BASE64 =
  "dXNpbmcgU3lzdGVtOwp1c2luZyBTeXN0ZW0uQ29sbGVjdGlvbnMuR2VuZXJpYzsKdXNpbmcgU3lzdGVtLkRpYWdub3N0aWNzOwp1c2luZyBTeXN0ZW0uRHJhd2luZzsKdXNpbmcgU3lzdGVtLkRyYXdpbmcuRHJhd2luZzJEOwp1c2luZyBTeXN0ZW0uRHJhd2luZy5JbWFnaW5nOwp1c2luZyBTeXN0ZW0uRHJhd2luZy5QcmludGluZzsKdXNpbmcgU3lzdGVtLklPOwp1c2luZyBTeXN0ZW0uTmV0Owp1c2luZyBTeXN0ZW0uUmVmbGVjdGlvbjsKdXNpbmcgU3lzdGVtLlJ1bnRpbWUuSW50ZXJvcFNlcnZpY2VzOwp1c2luZyBTeXN0ZW0uVGV4dDsKdXNpbmcgU3lzdGVtLlRocmVhZGluZzsKdXNpbmcgU3lzdGVtLldlYi5TY3JpcHQuU2VyaWFsaXphdGlvbjsKdXNpbmcgU3lzdGVtLldpbmRvd3MuRm9ybXM7CnVzaW5nIE1pY3Jvc29mdC5XaW4zMjsKClthc3NlbWJseTogQXNzZW1ibHlUaXRsZSgiTXVkcm9uIFByaW50IEFnZW50IildClthc3NlbWJseTogQXNzZW1ibHlEZXNjcmlwdGlvbigiTmV4dFN0dWRpbyBNdWRyb24gQmFja2dyb3VuZCBQcmludCBBZ2VudCIpXQpbYXNzZW1ibHk6IEFzc2VtYmx5Q29tcGFueSgiTmV4dFN0dWRpbyIpXQpbYXNzZW1ibHk6IEFzc2VtYmx5UHJvZHVjdCgiTXVkcm9uIFByaW50IEFnZW50IildClthc3NlbWJseTogQXNzZW1ibHlWZXJzaW9uKCIyLjMuMC4wIildClthc3NlbWJseTogQXNzZW1ibHlGaWxlVmVyc2lvbigiMi4zLjAuMCIpXQoKbmFtZXNwYWNlIE5leHRTdHVkaW9NdWRyb25BZ2VudAp7CiAgICBwdWJsaWMgY2xhc3MgQWdlbnRDb25maWcKICAgIHsKICAgICAgICBwdWJsaWMgc3RyaW5nIHNlcnZlclVybDsKICAgICAgICBwdWJsaWMgc3RyaW5nIHBhaXJpbmdDb2RlOwogICAgICAgIHB1YmxpYyBzdHJpbmcgZGV2aWNlSWQ7CiAgICAgICAgcHVibGljIHN0cmluZyBkZXZpY2VUb2tlbjsKICAgICAgICBwdWJsaWMgc3RyaW5nIHNob3BOYW1lOwogICAgICAgIHB1YmxpYyBzdHJpbmcgYWdlbnRWZXJzaW9uOwogICAgICAgIHB1YmxpYyBib29sIGF1dG9QcmludFBhdXNlZDsKCiAgICAgICAgcHVibGljIEFnZW50Q29uZmlnKCkKICAgICAgICB7CiAgICAgICAgICAgIHNlcnZlclVybCA9ICJodHRwczovL25leHRzdHVkaW8tYWxwaGEudmVyY2VsLmFwcCI7CiAgICAgICAgICAgIHBhaXJpbmdDb2RlID0gIiI7CiAgICAgICAgICAgIGRldmljZUlkID0gIiI7CiAgICAgICAgICAgIGRldmljZVRva2VuID0gIiI7CiAgICAgICAgICAgIHNob3BOYW1lID0gIk11ZHJvbiBTaG9wIjsKICAgICAgICAgICAgYWdlbnRWZXJzaW9uID0gIjIuMyI7CiAgICAgICAgICAgIGF1dG9QcmludFBhdXNlZCA9IGZhbHNlOwogICAgICAgIH0KICAgIH0KCiAgICBwdWJsaWMgY2xhc3MgUHJpbnRlckVudHJ5CiAgICB7CiAgICAgICAgcHVibGljIHN0cmluZyBpZDsKICAgICAgICBwdWJsaWMgc3RyaW5nIG5hbWU7CiAgICAgICAgcHVibGljIHN0cmluZyBzdGF0dXM7CiAgICAgICAgcHVibGljIHN0cmluZyB0eXBlOwogICAgICAgIHB1YmxpYyBzdHJpbmdbXSBwYXBlclNpemVzOwogICAgICAgIHB1YmxpYyBzdHJpbmdbXSBkdXBsZXhTaXplczsKICAgICAgICBwdWJsaWMgYm9vbCBpc0RlZmF1bHQ7CiAgICB9CgogICAgaW50ZXJuYWwgc3RhdGljIGNsYXNzIFdpblNwb29sCiAgICB7CiAgICAgICAgW0RsbEltcG9ydCgid2luc3Bvb2wuZHJ2IiwgQ2hhclNldCA9IENoYXJTZXQuQXV0bywgU2V0TGFzdEVycm9yID0gdHJ1ZSldCiAgICAgICAgcHJpdmF0ZSBzdGF0aWMgZXh0ZXJuIGJvb2wgT3BlblByaW50ZXIoc3RyaW5nIHBQcmludGVyTmFtZSwgb3V0IEludFB0ciBwaFByaW50ZXIsIEludFB0ciBwRGVmYXVsdCk7CgogICAgICAgIFtEbGxJbXBvcnQoIndpbnNwb29sLmRydiIsIFNldExhc3RFcnJvciA9IHRydWUpXQogICAgICAgIHByaXZhdGUgc3RhdGljIGV4dGVybiBib29sIENsb3NlUHJpbnRlcihJbnRQdHIgaFByaW50ZXIpOwoKICAgICAgICBbRGxsSW1wb3J0KCJ3aW5zcG9vbC5kcnYiLCBDaGFyU2V0ID0gQ2hhclNldC5BdXRvLCBTZXRMYXN0RXJyb3IgPSB0cnVlKV0KICAgICAgICBwcml2YXRlIHN0YXRpYyBleHRlcm4gYm9vbCBHZXRQcmludGVyKEludFB0ciBoUHJpbnRlciwgaW50IExldmVsLCBJbnRQdHIgcFByaW50ZXIsIGludCBjYkJ1Ziwgb3V0IGludCBwY2JOZWVkZWQpOwoKICAgICAgICBbRGxsSW1wb3J0KCJzZXR1cGFwaS5kbGwiLCBDaGFyU2V0ID0gQ2hhclNldC5Vbmljb2RlLCBTZXRMYXN0RXJyb3IgPSB0cnVlKV0KICAgICAgICBwcml2YXRlIHN0YXRpYyBleHRlcm4gSW50UHRyIFNldHVwRGlHZXRDbGFzc0RldnMocmVmIEd1aWQgY2xhc3NHdWlkLCBJbnRQdHIgZW51bWVyYXRvciwgSW50UHRyIGh3bmRQYXJlbnQsIHVpbnQgZmxhZ3MpOwoKICAgICAgICBbRGxsSW1wb3J0KCJzZXR1cGFwaS5kbGwiLCBTZXRMYXN0RXJyb3IgPSB0cnVlKV0KICAgICAgICBwcml2YXRlIHN0YXRpYyBleHRlcm4gYm9vbCBTZXR1cERpRW51bURldmljZUludGVyZmFjZXMoCiAgICAgICAgICAgIEludFB0ciBkZXZpY2VJbmZvU2V0LAogICAgICAgICAgICBJbnRQdHIgZGV2aWNlSW5mb0RhdGEsCiAgICAgICAgICAgIHJlZiBHdWlkIGludGVyZmFjZUNsYXNzR3VpZCwKICAgICAgICAgICAgdWludCBtZW1iZXJJbmRleCwKICAgICAgICAgICAgcmVmIFNQX0RFVklDRV9JTlRFUkZBQ0VfREFUQSBkZXZpY2VJbnRlcmZhY2VEYXRhCiAgICAgICAgKTsKCiAgICAgICAgW0RsbEltcG9ydCgic2V0dXBhcGkuZGxsIiwgQ2hhclNldCA9IENoYXJTZXQuVW5pY29kZSwgU2V0TGFzdEVycm9yID0gdHJ1ZSldCiAgICAgICAgcHJpdmF0ZSBzdGF0aWMgZXh0ZXJuIGJvb2wgU2V0dXBEaUdldERldmljZUludGVyZmFjZURldGFpbCgKICAgICAgICAgICAgSW50UHRyIGRldmljZUluZm9TZXQsCiAgICAgICAgICAgIHJlZiBTUF9ERVZJQ0VfSU5URVJGQUNFX0RBVEEgZGV2aWNlSW50ZXJmYWNlRGF0YSwKICAgICAgICAgICAgSW50UHRyIGRldmljZUludGVyZmFjZURldGFpbERhdGEsCiAgICAgICAgICAgIHVpbnQgZGV2aWNlSW50ZXJmYWNlRGV0YWlsRGF0YVNpemUsCiAgICAgICAgICAgIG91dCB1aW50IHJlcXVpcmVkU2l6ZSwKICAgICAgICAgICAgSW50UHRyIGRldmljZUluZm9EYXRhCiAgICAgICAgKTsKCiAgICAgICAgW0RsbEltcG9ydCgic2V0dXBhcGkuZGxsIiwgU2V0TGFzdEVycm9yID0gdHJ1ZSldCiAgICAgICAgcHJpdmF0ZSBzdGF0aWMgZXh0ZXJuIGJvb2wgU2V0dXBEaURlc3Ryb3lEZXZpY2VJbmZvTGlzdChJbnRQdHIgZGV2aWNlSW5mb1NldCk7CgogICAgICAgIFtTdHJ1Y3RMYXlvdXQoTGF5b3V0S2luZC5TZXF1ZW50aWFsKV0KICAgICAgICBwcml2YXRlIHN0cnVjdCBTUF9ERVZJQ0VfSU5URVJGQUNFX0RBVEEKICAgICAgICB7CiAgICAgICAgICAgIHB1YmxpYyBpbnQgY2JTaXplOwogICAgICAgICAgICBwdWJsaWMgR3VpZCBJbnRlcmZhY2VDbGFzc0d1aWQ7CiAgICAgICAgICAgIHB1YmxpYyBpbnQgRmxhZ3M7CiAgICAgICAgICAgIHB1YmxpYyBJbnRQdHIgUmVzZXJ2ZWQ7CiAgICAgICAgfQoKICAgICAgICBbU3RydWN0TGF5b3V0KExheW91dEtpbmQuU2VxdWVudGlhbCwgQ2hhclNldCA9IENoYXJTZXQuQXV0byldCiAgICAgICAgcHJpdmF0ZSBzdHJ1Y3QgUFJJTlRFUl9JTkZPXzIKICAgICAgICB7CiAgICAgICAgICAgIHB1YmxpYyBzdHJpbmcgcFNlcnZlck5hbWU7CiAgICAgICAgICAgIHB1YmxpYyBzdHJpbmcgcFByaW50ZXJOYW1lOwogICAgICAgICAgICBwdWJsaWMgc3RyaW5nIHBTaGFyZU5hbWU7CiAgICAgICAgICAgIHB1YmxpYyBzdHJpbmcgcFBvcnROYW1lOwogICAgICAgICAgICBwdWJsaWMgc3RyaW5nIHBEcml2ZXJOYW1lOwogICAgICAgICAgICBwdWJsaWMgc3RyaW5nIHBDb21tZW50OwogICAgICAgICAgICBwdWJsaWMgc3RyaW5nIHBMb2NhdGlvbjsKICAgICAgICAgICAgcHVibGljIEludFB0ciBwRGV2TW9kZTsKICAgICAgICAgICAgcHVibGljIHN0cmluZyBwU2VwRmlsZTsKICAgICAgICAgICAgcHVibGljIHN0cmluZyBwUHJpbnRQcm9jZXNzb3I7CiAgICAgICAgICAgIHB1YmxpYyBzdHJpbmcgcERhdGF0eXBlOwogICAgICAgICAgICBwdWJsaWMgc3RyaW5nIHBQYXJhbWV0ZXJzOwogICAgICAgICAgICBwdWJsaWMgSW50UHRyIHBTZWN1cml0eURlc2NyaXB0b3I7CiAgICAgICAgICAgIHB1YmxpYyB1aW50IEF0dHJpYnV0ZXM7CiAgICAgICAgICAgIHB1YmxpYyB1aW50IFByaW9yaXR5OwogICAgICAgICAgICBwdWJsaWMgdWludCBEZWZhdWx0UHJpb3JpdHk7CiAgICAgICAgICAgIHB1YmxpYyB1aW50IFN0YXJ0VGltZTsKICAgICAgICAgICAgcHVibGljIHVpbnQgVW50aWxUaW1lOwogICAgICAgICAgICBwdWJsaWMgdWludCBTdGF0dXM7CiAgICAgICAgICAgIHB1YmxpYyB1aW50IGNKb2JzOwogICAgICAgICAgICBwdWJsaWMgdWludCBBdmVyYWdlUFBNOwogICAgICAgIH0KCiAgICAgICAgcHJpdmF0ZSBjb25zdCB1aW50IERJR0NGX1BSRVNFTlQgPSAweDAyOwogICAgICAgIHByaXZhdGUgY29uc3QgdWludCBESUdDRl9ERVZJQ0VJTlRFUkZBQ0UgPSAweDEwOwogICAgICAgIHByaXZhdGUgY29uc3QgdWludCBQUklOVEVSX0FUVFJJQlVURV9XT1JLX09GRkxJTkUgPSAweDAwMDAwNDAwOwogICAgICAgIHByaXZhdGUgc3RhdGljIHJlYWRvbmx5IEd1aWQgR1VJRF9ERVZJTlRFUkZBQ0VfVVNCUFJJTlQgPSBuZXcgR3VpZCgiMjhkNzhmYWQtNWExMi0xMWQxLWFlNWItMDAwMGY4MDNhOGMyIik7CiAgICAgICAgcHJpdmF0ZSBzdGF0aWMgcmVhZG9ubHkgSW50UHRyIElOVkFMSURfSEFORExFX1ZBTFVFID0gbmV3IEludFB0cigtMSk7CgogICAgICAgIHByaXZhdGUgc3RhdGljIHJlYWRvbmx5IG9iamVjdCB1c2JDYWNoZUxvY2sgPSBuZXcgb2JqZWN0KCk7CiAgICAgICAgcHJpdmF0ZSBzdGF0aWMgRGF0ZVRpbWUgdXNiQ2FjaGVBdCA9IERhdGVUaW1lLk1pblZhbHVlOwogICAgICAgIHByaXZhdGUgc3RhdGljIExpc3Q8c3RyaW5nPiB1c2JDYWNoZVBhdGhzID0gbnVsbDsKCiAgICAgICAgcHJpdmF0ZSBzdGF0aWMgTGlzdDxzdHJpbmc+IEdldFByZXNlbnRVc2JQcmludFBhdGhzKCkKICAgICAgICB7CiAgICAgICAgICAgIGxvY2sgKHVzYkNhY2hlTG9jaykKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgaWYgKHVzYkNhY2hlUGF0aHMgIT0gbnVsbCAmJiAoRGF0ZVRpbWUuVXRjTm93IC0gdXNiQ2FjaGVBdCkuVG90YWxNaWxsaXNlY29uZHMgPCAxMjAwKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIHJldHVybiB1c2JDYWNoZVBhdGhzOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICB9CgogICAgICAgICAgICBMaXN0PHN0cmluZz4gcGF0aHMgPSBuZXcgTGlzdDxzdHJpbmc+KCk7CiAgICAgICAgICAgIEludFB0ciBoU2V0ID0gSW50UHRyLlplcm87CiAgICAgICAgICAgIHRyeQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBHdWlkIGd1aWQgPSBHVUlEX0RFVklOVEVSRkFDRV9VU0JQUklOVDsKICAgICAgICAgICAgICAgIGhTZXQgPSBTZXR1cERpR2V0Q2xhc3NEZXZzKHJlZiBndWlkLCBJbnRQdHIuWmVybywgSW50UHRyLlplcm8sIERJR0NGX1BSRVNFTlQgfCBESUdDRl9ERVZJQ0VJTlRFUkZBQ0UpOwogICAgICAgICAgICAgICAgaWYgKGhTZXQgPT0gSW50UHRyLlplcm8gfHwgaFNldCA9PSBJTlZBTElEX0hBTkRMRV9WQUxVRSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICByZXR1cm4gbnVsbDsKICAgICAgICAgICAgICAgIH0KCiAgICAgICAgICAgICAgICB1aW50IGlkeCA9IDA7CiAgICAgICAgICAgICAgICB3aGlsZSAoaWR4IDwgNjQpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgU1BfREVWSUNFX0lOVEVSRkFDRV9EQVRBIGRhdGEgPSBuZXcgU1BfREVWSUNFX0lOVEVSRkFDRV9EQVRBKCk7CiAgICAgICAgICAgICAgICAgICAgZGF0YS5jYlNpemUgPSBNYXJzaGFsLlNpemVPZih0eXBlb2YoU1BfREVWSUNFX0lOVEVSRkFDRV9EQVRBKSk7CiAgICAgICAgICAgICAgICAgICAgaWYgKCFTZXR1cERpRW51bURldmljZUludGVyZmFjZXMoaFNldCwgSW50UHRyLlplcm8sIHJlZiBndWlkLCBpZHgsIHJlZiBkYXRhKSkKICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgIGJyZWFrOwogICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgICAgICBpZHgrKzsKCiAgICAgICAgICAgICAgICAgICAgdWludCByZXF1aXJlZCA9IDA7CiAgICAgICAgICAgICAgICAgICAgU2V0dXBEaUdldERldmljZUludGVyZmFjZURldGFpbChoU2V0LCByZWYgZGF0YSwgSW50UHRyLlplcm8sIDAsIG91dCByZXF1aXJlZCwgSW50UHRyLlplcm8pOwogICAgICAgICAgICAgICAgICAgIGlmIChyZXF1aXJlZCA9PSAwIHx8IHJlcXVpcmVkID4gODE5MikgY29udGludWU7CgogICAgICAgICAgICAgICAgICAgIEludFB0ciBkZXRhaWxCdWYgPSBNYXJzaGFsLkFsbG9jSEdsb2JhbCgoaW50KXJlcXVpcmVkKTsKICAgICAgICAgICAgICAgICAgICB0cnkKICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgIC8vIFNQX0RFVklDRV9JTlRFUkZBQ0VfREVUQUlMX0RBVEFfVyBjYlNpemUgaXMgOCBvbiA2NC1iaXQsIDYgb24gMzItYml0CiAgICAgICAgICAgICAgICAgICAgICAgIE1hcnNoYWwuV3JpdGVJbnQzMihkZXRhaWxCdWYsIEludFB0ci5TaXplID09IDggPyA4IDogNik7CiAgICAgICAgICAgICAgICAgICAgICAgIGlmIChTZXR1cERpR2V0RGV2aWNlSW50ZXJmYWNlRGV0YWlsKGhTZXQsIHJlZiBkYXRhLCBkZXRhaWxCdWYsIHJlcXVpcmVkLCBvdXQgcmVxdWlyZWQsIEludFB0ci5aZXJvKSkKICAgICAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICAgICAgSW50UHRyIHN0clB0ciA9IG5ldyBJbnRQdHIoZGV0YWlsQnVmLlRvSW50NjQoKSArIDQpOwogICAgICAgICAgICAgICAgICAgICAgICAgICAgc3RyaW5nIHBhdGggPSBNYXJzaGFsLlB0clRvU3RyaW5nVW5pKHN0clB0cik7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICBpZiAoIXN0cmluZy5Jc051bGxPckVtcHR5KHBhdGgpKQogICAgICAgICAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIHBhdGhzLkFkZChwYXRoLlRvTG93ZXJJbnZhcmlhbnQoKSk7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICAgICAgZmluYWxseQogICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgTWFyc2hhbC5GcmVlSEdsb2JhbChkZXRhaWxCdWYpOwogICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgfQogICAgICAgICAgICBjYXRjaAogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICByZXR1cm4gbnVsbDsKICAgICAgICAgICAgfQogICAgICAgICAgICBmaW5hbGx5CiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGlmIChoU2V0ICE9IEludFB0ci5aZXJvICYmIGhTZXQgIT0gSU5WQUxJRF9IQU5ETEVfVkFMVUUpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgU2V0dXBEaURlc3Ryb3lEZXZpY2VJbmZvTGlzdChoU2V0KTsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgfQoKICAgICAgICAgICAgbG9jayAodXNiQ2FjaGVMb2NrKQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICB1c2JDYWNoZVBhdGhzID0gcGF0aHM7CiAgICAgICAgICAgICAgICB1c2JDYWNoZUF0ID0gRGF0ZVRpbWUuVXRjTm93OwogICAgICAgICAgICB9CiAgICAgICAgICAgIHJldHVybiBwYXRoczsKICAgICAgICB9CgogICAgICAgIHByaXZhdGUgc3RhdGljIHN0cmluZyBPbmx5QWxudW1Mb3dlcihzdHJpbmcgcykKICAgICAgICB7CiAgICAgICAgICAgIGlmIChzdHJpbmcuSXNOdWxsT3JFbXB0eShzKSkgcmV0dXJuICIiOwogICAgICAgICAgICBTdHJpbmdCdWlsZGVyIHNiID0gbmV3IFN0cmluZ0J1aWxkZXIocy5MZW5ndGgpOwogICAgICAgICAgICBmb3JlYWNoIChjaGFyIGMgaW4gcy5Ub0xvd2VySW52YXJpYW50KCkpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGlmICgoYyA+PSAnYScgJiYgYyA8PSAneicpIHx8IChjID49ICcwJyAmJiBjIDw9ICc5JykpIHNiLkFwcGVuZChjKTsKICAgICAgICAgICAgfQogICAgICAgICAgICByZXR1cm4gc2IuVG9TdHJpbmcoKTsKICAgICAgICB9CgogICAgICAgIHByaXZhdGUgc3RhdGljIGJvb2wgSXNVc2JQcmludGVyUHJlc2VudChzdHJpbmcgcHJpbnRlck5hbWUsIHN0cmluZyBwb3J0TmFtZSkKICAgICAgICB7CiAgICAgICAgICAgIExpc3Q8c3RyaW5nPiBwcmVzZW50ID0gR2V0UHJlc2VudFVzYlByaW50UGF0aHMoKTsKICAgICAgICAgICAgaWYgKHByZXNlbnQgPT0gbnVsbCkgcmV0dXJuIHRydWU7IC8vIEFQSSB1bmF2YWlsYWJsZTogZmFpbCBvcGVuIHNvIHByaW50aW5nIG5ldmVyIGJyZWFrcwogICAgICAgICAgICBpZiAocHJlc2VudC5Db3VudCA9PSAwKSByZXR1cm4gZmFsc2U7IC8vIFplcm8gVVNCIHByaW50ZXJzIGN1cnJlbnRseSBwbHVnZ2VkIGluIC8gcG93ZXJlZCBPTgoKICAgICAgICAgICAgc3RyaW5nIHBvcnRDbGVhbiA9IChwb3J0TmFtZSA/PyAiIikuVHJpbSgpLlRvTG93ZXJJbnZhcmlhbnQoKTsKICAgICAgICAgICAgaWYgKHBvcnRDbGVhbi5MZW5ndGggPj0gNCkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgZm9yZWFjaCAoc3RyaW5nIHAgaW4gcHJlc2VudCkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBpZiAocC5Db250YWlucyhwb3J0Q2xlYW4pKSByZXR1cm4gdHJ1ZTsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgfQoKICAgICAgICAgICAgc3RyaW5nIG5hbWVDbGVhbiA9IE9ubHlBbG51bUxvd2VyKHByaW50ZXJOYW1lKTsKICAgICAgICAgICAgc3RyaW5nW10gcmF3VG9rZW5zID0gKHByaW50ZXJOYW1lID8/ICIiKS5Ub0xvd2VySW52YXJpYW50KCkuU3BsaXQobmV3IGNoYXJbXSB7ICcgJywgJy0nLCAnXycsICcvJywgJygnLCAnKScgfSwgU3RyaW5nU3BsaXRPcHRpb25zLlJlbW92ZUVtcHR5RW50cmllcyk7CiAgICAgICAgICAgIExpc3Q8c3RyaW5nPiBtb2RlbFRva2VucyA9IG5ldyBMaXN0PHN0cmluZz4oKTsKICAgICAgICAgICAgTGlzdDxzdHJpbmc+IGJyYW5kVG9rZW5zID0gbmV3IExpc3Q8c3RyaW5nPigpOwogICAgICAgICAgICBmb3JlYWNoIChzdHJpbmcgdCBpbiByYXdUb2tlbnMpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIHN0cmluZyB0YyA9IE9ubHlBbG51bUxvd2VyKHQpOwogICAgICAgICAgICAgICAgaWYgKHRjLkxlbmd0aCA8IDIpIGNvbnRpbnVlOwogICAgICAgICAgICAgICAgaWYgKHRjID09ICJzZXJpZXMiIHx8IHRjID09ICJwcmludGVyIiB8fCB0YyA9PSAiY29weSIgfHwgdGMgPT0gInVzYiIgfHwgdGMgPT0gImNsYXNzIiB8fCB0YyA9PSAiZHJpdmVyIiB8fCB0YyA9PSAidjQiIHx8IHRjID09ICJpbmsiIHx8IHRjID09ICJ0YW5rIikgY29udGludWU7CiAgICAgICAgICAgICAgICBib29sIGhhc0RpZ2l0ID0gZmFsc2U7CiAgICAgICAgICAgICAgICBmb3JlYWNoIChjaGFyIGNoIGluIHRjKSB7IGlmIChjaCA+PSAnMCcgJiYgY2ggPD0gJzknKSB7IGhhc0RpZ2l0ID0gdHJ1ZTsgYnJlYWs7IH0gfQogICAgICAgICAgICAgICAgaWYgKGhhc0RpZ2l0ICYmIHRjLkxlbmd0aCA+PSAzKSBtb2RlbFRva2Vucy5BZGQodGMpOwogICAgICAgICAgICAgICAgZWxzZSBpZiAodGMuTGVuZ3RoID49IDIpIGJyYW5kVG9rZW5zLkFkZCh0Yyk7CiAgICAgICAgICAgIH0KCiAgICAgICAgICAgIGZvcmVhY2ggKHN0cmluZyBwIGluIHByZXNlbnQpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIHN0cmluZyBwYyA9IE9ubHlBbG51bUxvd2VyKHApOwogICAgICAgICAgICAgICAgaWYgKG1vZGVsVG9rZW5zLkNvdW50ID4gMCkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBmb3JlYWNoIChzdHJpbmcgbXQgaW4gbW9kZWxUb2tlbnMpCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICBpZiAocGMuQ29udGFpbnMobXQpKSByZXR1cm4gdHJ1ZTsKICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICBlbHNlIGlmIChicmFuZFRva2Vucy5Db3VudCA+IDApCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgZm9yZWFjaCAoc3RyaW5nIGJ0IGluIGJyYW5kVG9rZW5zKQogICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgaWYgKHBjLkNvbnRhaW5zKGJ0KSkgcmV0dXJuIHRydWU7CiAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgZWxzZSBpZiAoIXN0cmluZy5Jc051bGxPckVtcHR5KG5hbWVDbGVhbikgJiYgcGMuQ29udGFpbnMobmFtZUNsZWFuKSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICByZXR1cm4gdHJ1ZTsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgfQoKICAgICAgICAgICAgLy8gU29tZSBkcml2ZXJzIG9ubHkgZXhwb3NlIFZJRC9QSUQgd2l0aG91dCBtb2RlbCBuYW1lIHdoZW4gMSBVU0IgcHJpbnRlciBpcyBjb25uZWN0ZWQKICAgICAgICAgICAgaWYgKHByZXNlbnQuQ291bnQgPT0gMSAmJiAhcHJlc2VudFswXS5Db250YWlucygidXNicHJpbnQjIikpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIHJldHVybiB0cnVlOwogICAgICAgICAgICB9CiAgICAgICAgICAgIHJldHVybiBmYWxzZTsKICAgICAgICB9CgogICAgICAgIHB1YmxpYyBzdGF0aWMgc3RyaW5nIEdldFByaW50ZXJTdGF0dXNTdHJpbmcoc3RyaW5nIHByaW50ZXJOYW1lKQogICAgICAgIHsKICAgICAgICAgICAgSW50UHRyIGhQcmludGVyID0gSW50UHRyLlplcm87CiAgICAgICAgICAgIEludFB0ciBidWZmZXIyID0gSW50UHRyLlplcm87CiAgICAgICAgICAgIEludFB0ciBidWZmZXI2ID0gSW50UHRyLlplcm87CiAgICAgICAgICAgIHN0cmluZyBwb3J0TmFtZSA9ICIiOwogICAgICAgICAgICB0cnkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgaWYgKCFPcGVuUHJpbnRlcihwcmludGVyTmFtZSwgb3V0IGhQcmludGVyLCBJbnRQdHIuWmVybykpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgcmV0dXJuICJvZmZsaW5lIjsKICAgICAgICAgICAgICAgIH0KCiAgICAgICAgICAgICAgICAvLyAxLiBDaGVjayBQUklOVEVSX0lORk9fMiAoV29ya09mZmxpbmUgYXR0cmlidXRlICsgU3RhdHVzICsgUG9ydE5hbWUpCiAgICAgICAgICAgICAgICBpbnQgbmVlZGVkMiA9IDA7CiAgICAgICAgICAgICAgICBHZXRQcmludGVyKGhQcmludGVyLCAyLCBJbnRQdHIuWmVybywgMCwgb3V0IG5lZWRlZDIpOwogICAgICAgICAgICAgICAgaWYgKG5lZWRlZDIgPiAwKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIGJ1ZmZlcjIgPSBNYXJzaGFsLkFsbG9jSEdsb2JhbChuZWVkZWQyKTsKICAgICAgICAgICAgICAgICAgICBpZiAoR2V0UHJpbnRlcihoUHJpbnRlciwgMiwgYnVmZmVyMiwgbmVlZGVkMiwgb3V0IG5lZWRlZDIpKQogICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgUFJJTlRFUl9JTkZPXzIgaW5mbzIgPSAoUFJJTlRFUl9JTkZPXzIpTWFyc2hhbC5QdHJUb1N0cnVjdHVyZShidWZmZXIyLCB0eXBlb2YoUFJJTlRFUl9JTkZPXzIpKTsKICAgICAgICAgICAgICAgICAgICAgICAgcG9ydE5hbWUgPSBpbmZvMi5wUG9ydE5hbWUgPz8gIiI7CiAgICAgICAgICAgICAgICAgICAgICAgIGlmICgoaW5mbzIuQXR0cmlidXRlcyAmIFBSSU5URVJfQVRUUklCVVRFX1dPUktfT0ZGTElORSkgIT0gMCkKICAgICAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICAgICAgcmV0dXJuICJvZmZsaW5lIjsKICAgICAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgICAgICAgICB1aW50IHMyID0gaW5mbzIuU3RhdHVzOwogICAgICAgICAgICAgICAgICAgICAgICBpZiAoKHMyICYgMHgwMDAwMDA4MHUpICE9IDAgfHwgLy8gT0ZGTElORQogICAgICAgICAgICAgICAgICAgICAgICAgICAgKHMyICYgMHgwMDAwMDAwMnUpICE9IDAgfHwgLy8gRVJST1IKICAgICAgICAgICAgICAgICAgICAgICAgICAgIChzMiAmIDB4MDAwMDEwMDB1KSAhPSAwIHx8IC8vIE5PVF9BVkFJTEFCTEUKICAgICAgICAgICAgICAgICAgICAgICAgICAgIChzMiAmIDB4MDAxMDAwMDB1KSAhPSAwKSAgIC8vIFVTRVJfSU5URVJWRU5USU9OCiAgICAgICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgICAgIHJldHVybiAib2ZmbGluZSI7CiAgICAgICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgICAgICAgICAgaWYgKChzMiAmIDB4MDAwMDA0MDB1KSAhPSAwIHx8IC8vIFBSSU5USU5HCiAgICAgICAgICAgICAgICAgICAgICAgICAgICAoczIgJiAweDAwMDA0MDAwdSkgIT0gMCB8fCAvLyBQUk9DRVNTSU5HCiAgICAgICAgICAgICAgICAgICAgICAgICAgICAoczIgJiAweDAwMDAwMjAwdSkgIT0gMCkgICAvLyBCVVNZCiAgICAgICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgICAgIHJldHVybiAiYnVzeSI7CiAgICAgICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICB9CgogICAgICAgICAgICAgICAgLy8gMi4gQ2hlY2sgUFJJTlRFUl9JTkZPXzYgbGl2ZSBzcG9vbGVyIGZsYWdzCiAgICAgICAgICAgICAgICBpbnQgbmVlZGVkNiA9IDA7CiAgICAgICAgICAgICAgICBHZXRQcmludGVyKGhQcmludGVyLCA2LCBJbnRQdHIuWmVybywgMCwgb3V0IG5lZWRlZDYpOwogICAgICAgICAgICAgICAgaWYgKG5lZWRlZDYgPiAwKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIGJ1ZmZlcjYgPSBNYXJzaGFsLkFsbG9jSEdsb2JhbChuZWVkZWQ2KTsKICAgICAgICAgICAgICAgICAgICBpZiAoR2V0UHJpbnRlcihoUHJpbnRlciwgNiwgYnVmZmVyNiwgbmVlZGVkNiwgb3V0IG5lZWRlZDYpKQogICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgaW50IHN0YXR1c0ZsYWdzID0gTWFyc2hhbC5SZWFkSW50MzIoYnVmZmVyNik7CiAgICAgICAgICAgICAgICAgICAgICAgIGlmICgoc3RhdHVzRmxhZ3MgJiAweDAwMDAwMDgwKSAhPSAwIHx8CiAgICAgICAgICAgICAgICAgICAgICAgICAgICAoc3RhdHVzRmxhZ3MgJiAweDAwMDAwMDAyKSAhPSAwIHx8CiAgICAgICAgICAgICAgICAgICAgICAgICAgICAoc3RhdHVzRmxhZ3MgJiAweDAwMDAxMDAwKSAhPSAwIHx8CiAgICAgICAgICAgICAgICAgICAgICAgICAgICAoc3RhdHVzRmxhZ3MgJiAweDAwMTAwMDAwKSAhPSAwKQogICAgICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICByZXR1cm4gIm9mZmxpbmUiOwogICAgICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICAgICAgICAgIGlmICgoc3RhdHVzRmxhZ3MgJiAweDAwMDAwNDAwKSAhPSAwIHx8CiAgICAgICAgICAgICAgICAgICAgICAgICAgICAoc3RhdHVzRmxhZ3MgJiAweDAwMDA0MDAwKSAhPSAwIHx8CiAgICAgICAgICAgICAgICAgICAgICAgICAgICAoc3RhdHVzRmxhZ3MgJiAweDAwMDAwMjAwKSAhPSAwKQogICAgICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICByZXR1cm4gImJ1c3kiOwogICAgICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgfQoKICAgICAgICAgICAgICAgIC8vIDMuIENoZWNrIHJlYWwgcGh5c2ljYWwgVVNCIHBvd2VyL2NhYmxlIGNvbm5lY3Rpb24gZm9yIFVTQiBwcmludGVycwogICAgICAgICAgICAgICAgaWYgKCFzdHJpbmcuSXNOdWxsT3JFbXB0eShwb3J0TmFtZSkgJiYgcG9ydE5hbWUuVHJpbSgpLlN0YXJ0c1dpdGgoIlVTQiIsIFN0cmluZ0NvbXBhcmlzb24uT3JkaW5hbElnbm9yZUNhc2UpKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIGlmICghSXNVc2JQcmludGVyUHJlc2VudChwcmludGVyTmFtZSwgcG9ydE5hbWUpKQogICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgcmV0dXJuICJvZmZsaW5lIjsKICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgIH0KICAgICAgICAgICAgY2F0Y2gKICAgICAgICAgICAgewogICAgICAgICAgICB9CiAgICAgICAgICAgIGZpbmFsbHkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgaWYgKGJ1ZmZlcjYgIT0gSW50UHRyLlplcm8pIE1hcnNoYWwuRnJlZUhHbG9iYWwoYnVmZmVyNik7CiAgICAgICAgICAgICAgICBpZiAoYnVmZmVyMiAhPSBJbnRQdHIuWmVybykgTWFyc2hhbC5GcmVlSEdsb2JhbChidWZmZXIyKTsKICAgICAgICAgICAgICAgIGlmIChoUHJpbnRlciAhPSBJbnRQdHIuWmVybykgQ2xvc2VQcmludGVyKGhQcmludGVyKTsKICAgICAgICAgICAgfQogICAgICAgICAgICByZXR1cm4gInJlYWR5IjsKICAgICAgICB9CiAgICB9CgogICAgaW50ZXJuYWwgc3RhdGljIGNsYXNzIEljb25IZWxwZXIKICAgIHsKICAgICAgICBwdWJsaWMgc3RhdGljIEJpdG1hcCBEcmF3UHJpbnRlckJpdG1hcChpbnQgc2l6ZSwgYm9vbCB3aXRoRG90LCBib29sIGlzT25saW5lKQogICAgICAgIHsKICAgICAgICAgICAgQml0bWFwIGJtcCA9IG5ldyBCaXRtYXAoc2l6ZSwgc2l6ZSwgUGl4ZWxGb3JtYXQuRm9ybWF0MzJicHBBcmdiKTsKICAgICAgICAgICAgdXNpbmcgKEdyYXBoaWNzIGcgPSBHcmFwaGljcy5Gcm9tSW1hZ2UoYm1wKSkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgZy5TbW9vdGhpbmdNb2RlID0gU21vb3RoaW5nTW9kZS5BbnRpQWxpYXM7CiAgICAgICAgICAgICAgICBnLkNsZWFyKENvbG9yLlRyYW5zcGFyZW50KTsKCiAgICAgICAgICAgICAgICBmbG9hdCBzID0gc2l6ZSAvIDY0ZjsKCiAgICAgICAgICAgICAgICAvLyBTb2Z0IHNoYWRvdyB1bmRlciBwcmludGVyCiAgICAgICAgICAgICAgICB1c2luZyAoU29saWRCcnVzaCBzaGFkb3cgPSBuZXcgU29saWRCcnVzaChDb2xvci5Gcm9tQXJnYig0NSwgMTUsIDIzLCA0MikpKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIGcuRmlsbEVsbGlwc2Uoc2hhZG93LCA4ICogcywgNTAgKiBzLCA0OCAqIHMsIDggKiBzKTsKICAgICAgICAgICAgICAgIH0KCiAgICAgICAgICAgICAgICAvLyBCYWNrIHBhcGVyIHNoZWV0CiAgICAgICAgICAgICAgICB1c2luZyAoU29saWRCcnVzaCBwYXBlckJhY2sgPSBuZXcgU29saWRCcnVzaChDb2xvci5Gcm9tQXJnYigyNDgsIDI1MCwgMjUyKSkpCiAgICAgICAgICAgICAgICB1c2luZyAoUGVuIHBhcGVyUGVuID0gbmV3IFBlbihDb2xvci5Gcm9tQXJnYigxNDgsIDE2MywgMTg0KSwgTWF0aC5NYXgoMWYsIDEuNWYgKiBzKSkpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgUmVjdGFuZ2xlRiB0b3BQYXBlciA9IG5ldyBSZWN0YW5nbGVGKDE4ICogcywgOCAqIHMsIDI4ICogcywgMTggKiBzKTsKICAgICAgICAgICAgICAgICAgICBnLkZpbGxSZWN0YW5nbGUocGFwZXJCYWNrLCB0b3BQYXBlcik7CiAgICAgICAgICAgICAgICAgICAgZy5EcmF3UmVjdGFuZ2xlKHBhcGVyUGVuLCB0b3BQYXBlci5YLCB0b3BQYXBlci5ZLCB0b3BQYXBlci5XaWR0aCwgdG9wUGFwZXIuSGVpZ2h0KTsKICAgICAgICAgICAgICAgIH0KCiAgICAgICAgICAgICAgICAvLyBQcmludGVyIGJvZHkgKGRhcmsgc2xhdGUgLyBibHVlIGFjY2VudCkKICAgICAgICAgICAgICAgIHVzaW5nIChMaW5lYXJHcmFkaWVudEJydXNoIGJvZHlCcnVzaCA9IG5ldyBMaW5lYXJHcmFkaWVudEJydXNoKAogICAgICAgICAgICAgICAgICAgIG5ldyBQb2ludEYoMCwgMjAgKiBzKSwKICAgICAgICAgICAgICAgICAgICBuZXcgUG9pbnRGKDAsIDQ4ICogcyksCiAgICAgICAgICAgICAgICAgICAgQ29sb3IuRnJvbUFyZ2IoNTEsIDY1LCA4NSksCiAgICAgICAgICAgICAgICAgICAgQ29sb3IuRnJvbUFyZ2IoMTUsIDIzLCA0MikpKQogICAgICAgICAgICAgICAgdXNpbmcgKFBlbiBib2R5Qm9yZGVyID0gbmV3IFBlbihDb2xvci5Gcm9tQXJnYigxNSwgMjMsIDQyKSwgTWF0aC5NYXgoMWYsIDEuNWYgKiBzKSkpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgR3JhcGhpY3NQYXRoIGJvZHkgPSBSb3VuZGVkUmVjdChuZXcgUmVjdGFuZ2xlRig4ICogcywgMjIgKiBzLCA0OCAqIHMsIDI0ICogcyksIDYgKiBzKTsKICAgICAgICAgICAgICAgICAgICBnLkZpbGxQYXRoKGJvZHlCcnVzaCwgYm9keSk7CiAgICAgICAgICAgICAgICAgICAgZy5EcmF3UGF0aChib2R5Qm9yZGVyLCBib2R5KTsKICAgICAgICAgICAgICAgIH0KCiAgICAgICAgICAgICAgICAvLyBCbHVlIHRvcCBzdHJpcAogICAgICAgICAgICAgICAgdXNpbmcgKFNvbGlkQnJ1c2ggYWNjZW50ID0gbmV3IFNvbGlkQnJ1c2goQ29sb3IuRnJvbUFyZ2IoMzcsIDk5LCAyMzUpKSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBHcmFwaGljc1BhdGggc3RyaXAgPSBSb3VuZGVkUmVjdChuZXcgUmVjdGFuZ2xlRigxMiAqIHMsIDI0ICogcywgNDAgKiBzLCA2ICogcyksIDMgKiBzKTsKICAgICAgICAgICAgICAgICAgICBnLkZpbGxQYXRoKGFjY2VudCwgc3RyaXApOwogICAgICAgICAgICAgICAgfQoKICAgICAgICAgICAgICAgIC8vIFN0YXR1cyBMRUQgb24gcHJpbnRlcgogICAgICAgICAgICAgICAgdXNpbmcgKFNvbGlkQnJ1c2ggbGVkID0gbmV3IFNvbGlkQnJ1c2goaXNPbmxpbmUgPyBDb2xvci5Gcm9tQXJnYigxNiwgMTg1LCAxMjkpIDogQ29sb3IuRnJvbUFyZ2IoMjQ1LCAxNTgsIDExKSkpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgZy5GaWxsRWxsaXBzZShsZWQsIDQ2ICogcywgMzIgKiBzLCA0LjVmICogcywgNC41ZiAqIHMpOwogICAgICAgICAgICAgICAgfQoKICAgICAgICAgICAgICAgIC8vIFBhcGVyIG91dHB1dCBzbG90CiAgICAgICAgICAgICAgICB1c2luZyAoU29saWRCcnVzaCBzbG90ID0gbmV3IFNvbGlkQnJ1c2goQ29sb3IuRnJvbUFyZ2IoMiwgNiwgMjMpKSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBnLkZpbGxSZWN0YW5nbGUoc2xvdCwgMTYgKiBzLCAzOCAqIHMsIDMyICogcywgNSAqIHMpOwogICAgICAgICAgICAgICAgfQoKICAgICAgICAgICAgICAgIC8vIFByaW50ZWQgcGFwZXIgc2hlZXQgY29taW5nIG91dAogICAgICAgICAgICAgICAgdXNpbmcgKFNvbGlkQnJ1c2ggcGFwZXJPdXQgPSBuZXcgU29saWRCcnVzaChDb2xvci5XaGl0ZSkpCiAgICAgICAgICAgICAgICB1c2luZyAoUGVuIG91dFBlbiA9IG5ldyBQZW4oQ29sb3IuRnJvbUFyZ2IoMTAwLCAxMTYsIDEzOSksIE1hdGguTWF4KDFmLCAxLjRmICogcykpKQogICAgICAgICAgICAgICAgdXNpbmcgKFNvbGlkQnJ1c2ggbGluZUJydXNoID0gbmV3IFNvbGlkQnJ1c2goQ29sb3IuRnJvbUFyZ2IoMzcsIDk5LCAyMzUpKSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBSZWN0YW5nbGVGIG91dFJlY3QgPSBuZXcgUmVjdGFuZ2xlRigxOSAqIHMsIDQwICogcywgMjYgKiBzLCAxNiAqIHMpOwogICAgICAgICAgICAgICAgICAgIGcuRmlsbFJlY3RhbmdsZShwYXBlck91dCwgb3V0UmVjdCk7CiAgICAgICAgICAgICAgICAgICAgZy5EcmF3UmVjdGFuZ2xlKG91dFBlbiwgb3V0UmVjdC5YLCBvdXRSZWN0LlksIG91dFJlY3QuV2lkdGgsIG91dFJlY3QuSGVpZ2h0KTsKICAgICAgICAgICAgICAgICAgICBnLkZpbGxSZWN0YW5nbGUobGluZUJydXNoLCAyMyAqIHMsIDQ0ICogcywgMTggKiBzLCAyLjJmICogcyk7CiAgICAgICAgICAgICAgICAgICAgZy5GaWxsUmVjdGFuZ2xlKG5ldyBTb2xpZEJydXNoKENvbG9yLkZyb21BcmdiKDE0OCwgMTYzLCAxODQpKSwgMjMgKiBzLCA0OSAqIHMsIDEzICogcywgMmYgKiBzKTsKICAgICAgICAgICAgICAgICAgICBnLkZpbGxSZWN0YW5nbGUobmV3IFNvbGlkQnJ1c2goQ29sb3IuRnJvbUFyZ2IoMjAzLCAyMTMsIDIyNSkpLCAyMyAqIHMsIDUzICogcywgMTYgKiBzLCAxLjZmICogcyk7CiAgICAgICAgICAgICAgICB9CgogICAgICAgICAgICAgICAgLy8gT3B0aW9uYWwgdHJheSBzdGF0dXMgZG90CiAgICAgICAgICAgICAgICBpZiAod2l0aERvdCkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBmbG9hdCBkb3RTaXplID0gMjAgKiBzOwogICAgICAgICAgICAgICAgICAgIGZsb2F0IGR4ID0gc2l6ZSAtIGRvdFNpemUgLSAxICogczsKICAgICAgICAgICAgICAgICAgICBmbG9hdCBkeSA9IHNpemUgLSBkb3RTaXplIC0gMSAqIHM7CiAgICAgICAgICAgICAgICAgICAgdXNpbmcgKFNvbGlkQnJ1c2ggcmluZyA9IG5ldyBTb2xpZEJydXNoKENvbG9yLldoaXRlKSkKICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgIGcuRmlsbEVsbGlwc2UocmluZywgZHggLSAyLjVmICogcywgZHkgLSAyLjVmICogcywgZG90U2l6ZSArIDUgKiBzLCBkb3RTaXplICsgNSAqIHMpOwogICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgICAgICB1c2luZyAoU29saWRCcnVzaCBkb3QgPSBuZXcgU29saWRCcnVzaChpc09ubGluZSA/IENvbG9yLkZyb21BcmdiKDE2LCAxODUsIDEyOSkgOiBDb2xvci5Gcm9tQXJnYigyNDUsIDE1OCwgMTEpKSkKICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgIGcuRmlsbEVsbGlwc2UoZG90LCBkeCwgZHksIGRvdFNpemUsIGRvdFNpemUpOwogICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgfQogICAgICAgICAgICByZXR1cm4gYm1wOwogICAgICAgIH0KCiAgICAgICAgcHJpdmF0ZSBzdGF0aWMgR3JhcGhpY3NQYXRoIFJvdW5kZWRSZWN0KFJlY3RhbmdsZUYgYm91bmRzLCBmbG9hdCByYWRpdXMpCiAgICAgICAgewogICAgICAgICAgICBmbG9hdCBkID0gcmFkaXVzICogMmY7CiAgICAgICAgICAgIEdyYXBoaWNzUGF0aCBwYXRoID0gbmV3IEdyYXBoaWNzUGF0aCgpOwogICAgICAgICAgICBwYXRoLkFkZEFyYyhib3VuZHMuWCwgYm91bmRzLlksIGQsIGQsIDE4MCwgOTApOwogICAgICAgICAgICBwYXRoLkFkZEFyYyhib3VuZHMuUmlnaHQgLSBkLCBib3VuZHMuWSwgZCwgZCwgMjcwLCA5MCk7CiAgICAgICAgICAgIHBhdGguQWRkQXJjKGJvdW5kcy5SaWdodCAtIGQsIGJvdW5kcy5Cb3R0b20gLSBkLCBkLCBkLCAwLCA5MCk7CiAgICAgICAgICAgIHBhdGguQWRkQXJjKGJvdW5kcy5YLCBib3VuZHMuQm90dG9tIC0gZCwgZCwgZCwgOTAsIDkwKTsKICAgICAgICAgICAgcGF0aC5DbG9zZUZpZ3VyZSgpOwogICAgICAgICAgICByZXR1cm4gcGF0aDsKICAgICAgICB9CgogICAgICAgIFtEbGxJbXBvcnQoInVzZXIzMi5kbGwiLCBDaGFyU2V0ID0gQ2hhclNldC5BdXRvKV0KICAgICAgICBwcml2YXRlIHN0YXRpYyBleHRlcm4gYm9vbCBEZXN0cm95SWNvbihJbnRQdHIgaGFuZGxlKTsKCiAgICAgICAgcHVibGljIHN0YXRpYyBJY29uIENyZWF0ZVRyYXlJY29uKGJvb2wgaXNPbmxpbmUpCiAgICAgICAgewogICAgICAgICAgICB1c2luZyAoQml0bWFwIGJtcCA9IERyYXdQcmludGVyQml0bWFwKDMyLCB0cnVlLCBpc09ubGluZSkpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIEludFB0ciBoSWNvbiA9IGJtcC5HZXRIaWNvbigpOwogICAgICAgICAgICAgICAgdHJ5CiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgcmV0dXJuIChJY29uKUljb24uRnJvbUhhbmRsZShoSWNvbikuQ2xvbmUoKTsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIGZpbmFsbHkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBEZXN0cm95SWNvbihoSWNvbik7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgIH0KICAgICAgICB9CgogICAgICAgIHB1YmxpYyBzdGF0aWMgdm9pZCBTYXZlSWNvRmlsZShzdHJpbmcgcGF0aCkKICAgICAgICB7CiAgICAgICAgICAgIHRyeQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBpbnRbXSBzaXplcyA9IG5ldyBpbnRbXSB7IDY0LCAzMiB9OwogICAgICAgICAgICAgICAgTGlzdDxieXRlW10+IHBuZ0ZyYW1lcyA9IG5ldyBMaXN0PGJ5dGVbXT4oKTsKICAgICAgICAgICAgICAgIGZvcmVhY2ggKGludCBzeiBpbiBzaXplcykKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICB1c2luZyAoQml0bWFwIGJtcCA9IERyYXdQcmludGVyQml0bWFwKHN6LCBmYWxzZSwgdHJ1ZSkpCiAgICAgICAgICAgICAgICAgICAgdXNpbmcgKE1lbW9yeVN0cmVhbSBtcyA9IG5ldyBNZW1vcnlTdHJlYW0oKSkKICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgIGJtcC5TYXZlKG1zLCBJbWFnZUZvcm1hdC5QbmcpOwogICAgICAgICAgICAgICAgICAgICAgICBwbmdGcmFtZXMuQWRkKG1zLlRvQXJyYXkoKSk7CiAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgfQoKICAgICAgICAgICAgICAgIHVzaW5nIChGaWxlU3RyZWFtIGZzID0gbmV3IEZpbGVTdHJlYW0ocGF0aCwgRmlsZU1vZGUuQ3JlYXRlLCBGaWxlQWNjZXNzLldyaXRlKSkKICAgICAgICAgICAgICAgIHVzaW5nIChCaW5hcnlXcml0ZXIgYncgPSBuZXcgQmluYXJ5V3JpdGVyKGZzKSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAvLyBJQ09ORElSIGhlYWRlcgogICAgICAgICAgICAgICAgICAgIGJ3LldyaXRlKChzaG9ydCkwKTsgLy8gcmVzZXJ2ZWQKICAgICAgICAgICAgICAgICAgICBidy5Xcml0ZSgoc2hvcnQpMSk7IC8vIHR5cGUgPSBJQ08KICAgICAgICAgICAgICAgICAgICBidy5Xcml0ZSgoc2hvcnQpc2l6ZXMuTGVuZ3RoKTsKCiAgICAgICAgICAgICAgICAgICAgaW50IG9mZnNldCA9IDYgKyAoMTYgKiBzaXplcy5MZW5ndGgpOwogICAgICAgICAgICAgICAgICAgIGZvciAoaW50IGkgPSAwOyBpIDwgc2l6ZXMuTGVuZ3RoOyBpKyspCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICBpbnQgc3ogPSBzaXplc1tpXTsKICAgICAgICAgICAgICAgICAgICAgICAgYnl0ZVtdIGRhdGEgPSBwbmdGcmFtZXNbaV07CiAgICAgICAgICAgICAgICAgICAgICAgIGJ3LldyaXRlKChieXRlKShzeiA+PSAyNTYgPyAwIDogc3opKTsKICAgICAgICAgICAgICAgICAgICAgICAgYncuV3JpdGUoKGJ5dGUpKHN6ID49IDI1NiA/IDAgOiBzeikpOwogICAgICAgICAgICAgICAgICAgICAgICBidy5Xcml0ZSgoYnl0ZSkwKTsgLy8gY29sb3IgY291bnQKICAgICAgICAgICAgICAgICAgICAgICAgYncuV3JpdGUoKGJ5dGUpMCk7IC8vIHJlc2VydmVkCiAgICAgICAgICAgICAgICAgICAgICAgIGJ3LldyaXRlKChzaG9ydCkxKTsgLy8gcGxhbmVzCiAgICAgICAgICAgICAgICAgICAgICAgIGJ3LldyaXRlKChzaG9ydCkzMik7IC8vIGJwcAogICAgICAgICAgICAgICAgICAgICAgICBidy5Xcml0ZShkYXRhLkxlbmd0aCk7CiAgICAgICAgICAgICAgICAgICAgICAgIGJ3LldyaXRlKG9mZnNldCk7CiAgICAgICAgICAgICAgICAgICAgICAgIG9mZnNldCArPSBkYXRhLkxlbmd0aDsKICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICAgICAgZm9yZWFjaCAoYnl0ZVtdIGRhdGEgaW4gcG5nRnJhbWVzKQogICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgYncuV3JpdGUoZGF0YSk7CiAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgfQogICAgICAgICAgICB9CiAgICAgICAgICAgIGNhdGNoCiAgICAgICAgICAgIHsKICAgICAgICAgICAgfQogICAgICAgIH0KICAgIH0KCiAgICBpbnRlcm5hbCBzdGF0aWMgY2xhc3MgU3lzdGVtSW50ZWdyYXRpb24KICAgIHsKICAgICAgICBwdWJsaWMgc3RhdGljIHJlYWRvbmx5IHN0cmluZyBJbnN0YWxsRGlyID0gUGF0aC5Db21iaW5lKAogICAgICAgICAgICBFbnZpcm9ubWVudC5HZXRGb2xkZXJQYXRoKEVudmlyb25tZW50LlNwZWNpYWxGb2xkZXIuTG9jYWxBcHBsaWNhdGlvbkRhdGEpLAogICAgICAgICAgICAiTmV4dFN0dWRpb011ZHJvbkFnZW50IgogICAgICAgICk7CiAgICAgICAgcHVibGljIHN0YXRpYyByZWFkb25seSBzdHJpbmcgQmFja3VwRGlyID0gUGF0aC5Db21iaW5lKAogICAgICAgICAgICBFbnZpcm9ubWVudC5HZXRGb2xkZXJQYXRoKEVudmlyb25tZW50LlNwZWNpYWxGb2xkZXIuQXBwbGljYXRpb25EYXRhKSwKICAgICAgICAgICAgIk5leHRTdHVkaW9NdWRyb25BZ2VudCIKICAgICAgICApOwogICAgICAgIHB1YmxpYyBzdGF0aWMgcmVhZG9ubHkgc3RyaW5nIEV4ZVBhdGggPSBQYXRoLkNvbWJpbmUoSW5zdGFsbERpciwgIk11ZHJvbkFnZW50LmV4ZSIpOwogICAgICAgIHB1YmxpYyBzdGF0aWMgcmVhZG9ubHkgc3RyaW5nIEljb25QYXRoID0gUGF0aC5Db21iaW5lKEluc3RhbGxEaXIsICJtdWRyb24uaWNvIik7CiAgICAgICAgcHVibGljIHN0YXRpYyByZWFkb25seSBzdHJpbmcgQ29uZmlnUGF0aCA9IFBhdGguQ29tYmluZShJbnN0YWxsRGlyLCAiY29uZmlnLmpzb24iKTsKICAgICAgICBwdWJsaWMgc3RhdGljIHJlYWRvbmx5IHN0cmluZyBCYWNrdXBDb25maWdQYXRoID0gUGF0aC5Db21iaW5lKEJhY2t1cERpciwgImNvbmZpZy5qc29uIik7CiAgICAgICAgcHVibGljIHN0YXRpYyByZWFkb25seSBzdHJpbmcgQm9vdHN0cmFwUGF0aCA9IFBhdGguQ29tYmluZShJbnN0YWxsRGlyLCAiYm9vdHN0cmFwLmpzb24iKTsKCiAgICAgICAgcHJpdmF0ZSBjb25zdCBzdHJpbmcgUnVuS2V5UGF0aCA9IEAiU29mdHdhcmVcTWljcm9zb2Z0XFdpbmRvd3NcQ3VycmVudFZlcnNpb25cUnVuIjsKICAgICAgICBwcml2YXRlIGNvbnN0IHN0cmluZyBSdW5WYWx1ZU5hbWUgPSAiTXVkcm9uIFByaW50IEFnZW50IjsKICAgICAgICBwcml2YXRlIGNvbnN0IHN0cmluZyBVbmluc3RhbGxLZXlQYXRoID0gQCJTb2Z0d2FyZVxNaWNyb3NvZnRcV2luZG93c1xDdXJyZW50VmVyc2lvblxVbmluc3RhbGxcTmV4dFN0dWRpb011ZHJvbkFnZW50IjsKCiAgICAgICAgcHVibGljIHN0YXRpYyB2b2lkIEVuc3VyZURpcmVjdG9yaWVzKCkKICAgICAgICB7CiAgICAgICAgICAgIGlmICghRGlyZWN0b3J5LkV4aXN0cyhJbnN0YWxsRGlyKSkgRGlyZWN0b3J5LkNyZWF0ZURpcmVjdG9yeShJbnN0YWxsRGlyKTsKICAgICAgICAgICAgaWYgKCFEaXJlY3RvcnkuRXhpc3RzKEJhY2t1cERpcikpIERpcmVjdG9yeS5DcmVhdGVEaXJlY3RvcnkoQmFja3VwRGlyKTsKICAgICAgICB9CgogICAgICAgIHB1YmxpYyBzdGF0aWMgdm9pZCBDb3B5U2VsZklmTmVlZGVkKCkKICAgICAgICB7CiAgICAgICAgICAgIHRyeQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBFbnN1cmVEaXJlY3RvcmllcygpOwogICAgICAgICAgICAgICAgc3RyaW5nIGN1cnJlbnRFeGUgPSBBcHBsaWNhdGlvbi5FeGVjdXRhYmxlUGF0aDsKICAgICAgICAgICAgICAgIGlmICghc3RyaW5nLkVxdWFscyhQYXRoLkdldEZ1bGxQYXRoKGN1cnJlbnRFeGUpLCBQYXRoLkdldEZ1bGxQYXRoKEV4ZVBhdGgpLCBTdHJpbmdDb21wYXJpc29uLk9yZGluYWxJZ25vcmVDYXNlKSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBGaWxlLkNvcHkoY3VycmVudEV4ZSwgRXhlUGF0aCwgdHJ1ZSk7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgIH0KICAgICAgICAgICAgY2F0Y2gKICAgICAgICAgICAgewogICAgICAgICAgICB9CiAgICAgICAgfQoKICAgICAgICBwdWJsaWMgc3RhdGljIHZvaWQgQ3JlYXRlU2hvcnRjdXQoc3RyaW5nIHNob3J0Y3V0UGF0aCwgc3RyaW5nIHRhcmdldFBhdGgsIHN0cmluZyBhcmd1bWVudHMsIHN0cmluZyBkZXNjcmlwdGlvbiwgc3RyaW5nIGljb25Mb2NhdGlvbikKICAgICAgICB7CiAgICAgICAgICAgIHRyeQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBUeXBlIHNoZWxsVHlwZSA9IFR5cGUuR2V0VHlwZUZyb21Qcm9nSUQoIldTY3JpcHQuU2hlbGwiKTsKICAgICAgICAgICAgICAgIGlmIChzaGVsbFR5cGUgPT0gbnVsbCkgcmV0dXJuOwogICAgICAgICAgICAgICAgb2JqZWN0IHNoZWxsID0gQWN0aXZhdG9yLkNyZWF0ZUluc3RhbmNlKHNoZWxsVHlwZSk7CiAgICAgICAgICAgICAgICBvYmplY3Qgc2hvcnRjdXQgPSBzaGVsbFR5cGUuSW52b2tlTWVtYmVyKCJDcmVhdGVTaG9ydGN1dCIsIEJpbmRpbmdGbGFncy5JbnZva2VNZXRob2QsIG51bGwsIHNoZWxsLCBuZXcgb2JqZWN0W10geyBzaG9ydGN1dFBhdGggfSk7CiAgICAgICAgICAgICAgICBUeXBlIHNjVHlwZSA9IHNob3J0Y3V0LkdldFR5cGUoKTsKICAgICAgICAgICAgICAgIHNjVHlwZS5JbnZva2VNZW1iZXIoIlRhcmdldFBhdGgiLCBCaW5kaW5nRmxhZ3MuU2V0UHJvcGVydHksIG51bGwsIHNob3J0Y3V0LCBuZXcgb2JqZWN0W10geyB0YXJnZXRQYXRoIH0pOwogICAgICAgICAgICAgICAgc2NUeXBlLkludm9rZU1lbWJlcigiQXJndW1lbnRzIiwgQmluZGluZ0ZsYWdzLlNldFByb3BlcnR5LCBudWxsLCBzaG9ydGN1dCwgbmV3IG9iamVjdFtdIHsgYXJndW1lbnRzIH0pOwogICAgICAgICAgICAgICAgc2NUeXBlLkludm9rZU1lbWJlcigiV29ya2luZ0RpcmVjdG9yeSIsIEJpbmRpbmdGbGFncy5TZXRQcm9wZXJ0eSwgbnVsbCwgc2hvcnRjdXQsIG5ldyBvYmplY3RbXSB7IEluc3RhbGxEaXIgfSk7CiAgICAgICAgICAgICAgICBzY1R5cGUuSW52b2tlTWVtYmVyKCJEZXNjcmlwdGlvbiIsIEJpbmRpbmdGbGFncy5TZXRQcm9wZXJ0eSwgbnVsbCwgc2hvcnRjdXQsIG5ldyBvYmplY3RbXSB7IGRlc2NyaXB0aW9uIH0pOwogICAgICAgICAgICAgICAgc2NUeXBlLkludm9rZU1lbWJlcigiV2luZG93U3R5bGUiLCBCaW5kaW5nRmxhZ3MuU2V0UHJvcGVydHksIG51bGwsIHNob3J0Y3V0LCBuZXcgb2JqZWN0W10geyAxIH0pOwogICAgICAgICAgICAgICAgaWYgKCFzdHJpbmcuSXNOdWxsT3JFbXB0eShpY29uTG9jYXRpb24pICYmIEZpbGUuRXhpc3RzKGljb25Mb2NhdGlvbikpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgc2NUeXBlLkludm9rZU1lbWJlcigiSWNvbkxvY2F0aW9uIiwgQmluZGluZ0ZsYWdzLlNldFByb3BlcnR5LCBudWxsLCBzaG9ydGN1dCwgbmV3IG9iamVjdFtdIHsgaWNvbkxvY2F0aW9uICsgIiwwIiB9KTsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIHNjVHlwZS5JbnZva2VNZW1iZXIoIlNhdmUiLCBCaW5kaW5nRmxhZ3MuSW52b2tlTWV0aG9kLCBudWxsLCBzaG9ydGN1dCwgbnVsbCk7CiAgICAgICAgICAgIH0KICAgICAgICAgICAgY2F0Y2gKICAgICAgICAgICAgewogICAgICAgICAgICB9CiAgICAgICAgfQoKICAgICAgICBwdWJsaWMgc3RhdGljIHZvaWQgUmVnaXN0ZXJQZXJtYW5lbnRJbnN0YWxsKCkKICAgICAgICB7CiAgICAgICAgICAgIHRyeQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBFbnN1cmVEaXJlY3RvcmllcygpOwogICAgICAgICAgICAgICAgQ29weVNlbGZJZk5lZWRlZCgpOwogICAgICAgICAgICAgICAgSWNvbkhlbHBlci5TYXZlSWNvRmlsZShJY29uUGF0aCk7CgogICAgICAgICAgICAgICAgc3RyaW5nIHRhcmdldCA9IEZpbGUuRXhpc3RzKEV4ZVBhdGgpID8gRXhlUGF0aCA6IEFwcGxpY2F0aW9uLkV4ZWN1dGFibGVQYXRoOwoKICAgICAgICAgICAgICAgIC8vIDEuIERlc2t0b3Agc2hvcnRjdXQgKCJNdWRyb24iKQogICAgICAgICAgICAgICAgc3RyaW5nIGRlc2t0b3AgPSBFbnZpcm9ubWVudC5HZXRGb2xkZXJQYXRoKEVudmlyb25tZW50LlNwZWNpYWxGb2xkZXIuRGVza3RvcERpcmVjdG9yeSk7CiAgICAgICAgICAgICAgICBDcmVhdGVTaG9ydGN1dChQYXRoLkNvbWJpbmUoZGVza3RvcCwgIk11ZHJvbi5sbmsiKSwgdGFyZ2V0LCAiIiwgIk11ZHJvbiBQcmludCBBZ2VudCIsIEljb25QYXRoKTsKCiAgICAgICAgICAgICAgICAvLyAyLiBTdGFydCBNZW51IHNob3J0Y3V0CiAgICAgICAgICAgICAgICBzdHJpbmcgc3RhcnRNZW51ID0gUGF0aC5Db21iaW5lKEVudmlyb25tZW50LkdldEZvbGRlclBhdGgoRW52aXJvbm1lbnQuU3BlY2lhbEZvbGRlci5Qcm9ncmFtcyksICJNdWRyb24ubG5rIik7CiAgICAgICAgICAgICAgICBDcmVhdGVTaG9ydGN1dChzdGFydE1lbnUsIHRhcmdldCwgIiIsICJNdWRyb24gUHJpbnQgQWdlbnQiLCBJY29uUGF0aCk7CgogICAgICAgICAgICAgICAgLy8gMy4gVGFzayBNYW5hZ2VyIC0+IFN0YXJ0dXAgQXBwcyBSZWdpc3RyeSBlbnRyeQogICAgICAgICAgICAgICAgdXNpbmcgKFJlZ2lzdHJ5S2V5IHJ1bktleSA9IFJlZ2lzdHJ5LkN1cnJlbnRVc2VyLkNyZWF0ZVN1YktleShSdW5LZXlQYXRoKSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBpZiAocnVuS2V5ICE9IG51bGwpCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICBydW5LZXkuU2V0VmFsdWUoUnVuVmFsdWVOYW1lLCAiXCIiICsgdGFyZ2V0ICsgIlwiIC0tc2lsZW50IiwgUmVnaXN0cnlWYWx1ZUtpbmQuU3RyaW5nKTsKICAgICAgICAgICAgICAgICAgICAgICAgLy8gRW5zdXJlIFdpbmRvd3MgZGlkIG5vdCBsZWF2ZSBvbGQgbmFtZSBiZWhpbmQKICAgICAgICAgICAgICAgICAgICAgICAgdHJ5IHsgcnVuS2V5LkRlbGV0ZVZhbHVlKCJOZXh0U3R1ZGlvTXVkcm9uQWdlbnQiLCBmYWxzZSk7IH0gY2F0Y2ggeyB9CiAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgfQoKICAgICAgICAgICAgICAgIC8vIDQuIEJhY2t1cCBTdGFydHVwIGZvbGRlciBzaG9ydGN1dAogICAgICAgICAgICAgICAgc3RyaW5nIHN0YXJ0dXBEaXIgPSBFbnZpcm9ubWVudC5HZXRGb2xkZXJQYXRoKEVudmlyb25tZW50LlNwZWNpYWxGb2xkZXIuU3RhcnR1cCk7CiAgICAgICAgICAgICAgICBDcmVhdGVTaG9ydGN1dChQYXRoLkNvbWJpbmUoc3RhcnR1cERpciwgIk11ZHJvbi5sbmsiKSwgdGFyZ2V0LCAiLS1zaWxlbnQiLCAiTXVkcm9uIFByaW50IEFnZW50IChBdXRvLVN0YXJ0KSIsIEljb25QYXRoKTsKICAgICAgICAgICAgICAgIHRyeQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIHN0cmluZyBvbGRMbmsgPSBQYXRoLkNvbWJpbmUoc3RhcnR1cERpciwgIk5leHRTdHVkaW9NdWRyb25BZ2VudC5sbmsiKTsKICAgICAgICAgICAgICAgICAgICBpZiAoRmlsZS5FeGlzdHMob2xkTG5rKSkgRmlsZS5EZWxldGUob2xkTG5rKTsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIGNhdGNoIHsgfQoKICAgICAgICAgICAgICAgIC8vIDUuIFJlZ2lzdGVyIGluIFdpbmRvd3MgSW5zdGFsbGVkIEFwcHMKICAgICAgICAgICAgICAgIHVzaW5nIChSZWdpc3RyeUtleSB1bktleSA9IFJlZ2lzdHJ5LkN1cnJlbnRVc2VyLkNyZWF0ZVN1YktleShVbmluc3RhbGxLZXlQYXRoKSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBpZiAodW5LZXkgIT0gbnVsbCkKICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgIHVuS2V5LlNldFZhbHVlKCJEaXNwbGF5TmFtZSIsICJNdWRyb24gUHJpbnQgQWdlbnQiKTsKICAgICAgICAgICAgICAgICAgICAgICAgdW5LZXkuU2V0VmFsdWUoIlB1Ymxpc2hlciIsICJOZXh0U3R1ZGlvIik7CiAgICAgICAgICAgICAgICAgICAgICAgIHVuS2V5LlNldFZhbHVlKCJEaXNwbGF5VmVyc2lvbiIsICIyLjAiKTsKICAgICAgICAgICAgICAgICAgICAgICAgdW5LZXkuU2V0VmFsdWUoIkluc3RhbGxMb2NhdGlvbiIsIEluc3RhbGxEaXIpOwogICAgICAgICAgICAgICAgICAgICAgICB1bktleS5TZXRWYWx1ZSgiRGlzcGxheUljb24iLCBJY29uUGF0aCk7CiAgICAgICAgICAgICAgICAgICAgICAgIHVuS2V5LlNldFZhbHVlKCJVbmluc3RhbGxTdHJpbmciLCAiXCIiICsgdGFyZ2V0ICsgIlwiIC0tdW5pbnN0YWxsIik7CiAgICAgICAgICAgICAgICAgICAgICAgIHVuS2V5LlNldFZhbHVlKCJOb01vZGlmeSIsIDEsIFJlZ2lzdHJ5VmFsdWVLaW5kLkRXb3JkKTsKICAgICAgICAgICAgICAgICAgICAgICAgdW5LZXkuU2V0VmFsdWUoIk5vUmVwYWlyIiwgMSwgUmVnaXN0cnlWYWx1ZUtpbmQuRFdvcmQpOwogICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgfQogICAgICAgICAgICBjYXRjaAogICAgICAgICAgICB7CiAgICAgICAgICAgIH0KICAgICAgICB9CgogICAgICAgIHB1YmxpYyBzdGF0aWMgYm9vbCBJc0F1dG9TdGFydFJlZ2lzdGVyZWQoKQogICAgICAgIHsKICAgICAgICAgICAgdHJ5CiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIHVzaW5nIChSZWdpc3RyeUtleSBydW5LZXkgPSBSZWdpc3RyeS5DdXJyZW50VXNlci5PcGVuU3ViS2V5KFJ1bktleVBhdGgsIGZhbHNlKSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBpZiAocnVuS2V5ICE9IG51bGwgJiYgcnVuS2V5LkdldFZhbHVlKFJ1blZhbHVlTmFtZSkgIT0gbnVsbCkKICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgIHJldHVybiB0cnVlOwogICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgfQogICAgICAgICAgICBjYXRjaCB7IH0KICAgICAgICAgICAgcmV0dXJuIGZhbHNlOwogICAgICAgIH0KCiAgICAgICAgcHVibGljIHN0YXRpYyB2b2lkIFJlbW92ZVBlcm1hbmVudEluc3RhbGwoKQogICAgICAgIHsKICAgICAgICAgICAgdHJ5CiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIHVzaW5nIChSZWdpc3RyeUtleSBydW5LZXkgPSBSZWdpc3RyeS5DdXJyZW50VXNlci5PcGVuU3ViS2V5KFJ1bktleVBhdGgsIHRydWUpKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIGlmIChydW5LZXkgIT0gbnVsbCkKICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgIHRyeSB7IHJ1bktleS5EZWxldGVWYWx1ZShSdW5WYWx1ZU5hbWUsIGZhbHNlKTsgfSBjYXRjaCB7IH0KICAgICAgICAgICAgICAgICAgICAgICAgdHJ5IHsgcnVuS2V5LkRlbGV0ZVZhbHVlKCJOZXh0U3R1ZGlvTXVkcm9uQWdlbnQiLCBmYWxzZSk7IH0gY2F0Y2ggeyB9CiAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgdHJ5IHsgUmVnaXN0cnkuQ3VycmVudFVzZXIuRGVsZXRlU3ViS2V5VHJlZShVbmluc3RhbGxLZXlQYXRoLCBmYWxzZSk7IH0gY2F0Y2ggeyB9CgogICAgICAgICAgICAgICAgc3RyaW5nW10gc2hvcnRjdXRzID0gbmV3IHN0cmluZ1tdIHsKICAgICAgICAgICAgICAgICAgICBQYXRoLkNvbWJpbmUoRW52aXJvbm1lbnQuR2V0Rm9sZGVyUGF0aChFbnZpcm9ubWVudC5TcGVjaWFsRm9sZGVyLkRlc2t0b3BEaXJlY3RvcnkpLCAiTXVkcm9uLmxuayIpLAogICAgICAgICAgICAgICAgICAgIFBhdGguQ29tYmluZShFbnZpcm9ubWVudC5HZXRGb2xkZXJQYXRoKEVudmlyb25tZW50LlNwZWNpYWxGb2xkZXIuUHJvZ3JhbXMpLCAiTXVkcm9uLmxuayIpLAogICAgICAgICAgICAgICAgICAgIFBhdGguQ29tYmluZShFbnZpcm9ubWVudC5HZXRGb2xkZXJQYXRoKEVudmlyb25tZW50LlNwZWNpYWxGb2xkZXIuU3RhcnR1cCksICJNdWRyb24ubG5rIiksCiAgICAgICAgICAgICAgICAgICAgUGF0aC5Db21iaW5lKEVudmlyb25tZW50LkdldEZvbGRlclBhdGgoRW52aXJvbm1lbnQuU3BlY2lhbEZvbGRlci5TdGFydHVwKSwgIk5leHRTdHVkaW9NdWRyb25BZ2VudC5sbmsiKQogICAgICAgICAgICAgICAgfTsKICAgICAgICAgICAgICAgIGZvcmVhY2ggKHN0cmluZyBsbmsgaW4gc2hvcnRjdXRzKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIHRyeSB7IGlmIChGaWxlLkV4aXN0cyhsbmspKSBGaWxlLkRlbGV0ZShsbmspOyB9IGNhdGNoIHsgfQogICAgICAgICAgICAgICAgfQogICAgICAgICAgICB9CiAgICAgICAgICAgIGNhdGNoIHsgfQogICAgICAgIH0KICAgIH0KCiAgICBpbnRlcm5hbCBzdGF0aWMgY2xhc3MgQ29uZmlnU3RvcmUKICAgIHsKICAgICAgICBwcml2YXRlIHN0YXRpYyByZWFkb25seSBKYXZhU2NyaXB0U2VyaWFsaXplciBKc29uID0gbmV3IEphdmFTY3JpcHRTZXJpYWxpemVyKCk7CgogICAgICAgIHB1YmxpYyBzdGF0aWMgQWdlbnRDb25maWcgTG9hZCgpCiAgICAgICAgewogICAgICAgICAgICBTeXN0ZW1JbnRlZ3JhdGlvbi5FbnN1cmVEaXJlY3RvcmllcygpOwogICAgICAgICAgICBBZ2VudENvbmZpZyBjZmcgPSBUcnlSZWFkKFN5c3RlbUludGVncmF0aW9uLkNvbmZpZ1BhdGgpOwogICAgICAgICAgICBpZiAoY2ZnID09IG51bGwgfHwgc3RyaW5nLklzTnVsbE9yRW1wdHkoY2ZnLmRldmljZVRva2VuKSkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgQWdlbnRDb25maWcgYmFja3VwID0gVHJ5UmVhZChTeXN0ZW1JbnRlZ3JhdGlvbi5CYWNrdXBDb25maWdQYXRoKTsKICAgICAgICAgICAgICAgIGlmIChiYWNrdXAgIT0gbnVsbCAmJiAhc3RyaW5nLklzTnVsbE9yRW1wdHkoYmFja3VwLmRldmljZVRva2VuKSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBjZmcgPSBiYWNrdXA7CiAgICAgICAgICAgICAgICAgICAgU2F2ZShjZmcpOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICB9CiAgICAgICAgICAgIGlmIChjZmcgPT0gbnVsbCkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgY2ZnID0gbmV3IEFnZW50Q29uZmlnKCk7CiAgICAgICAgICAgIH0KCiAgICAgICAgICAgIC8vIE1lcmdlIHNlcnZlclVybC9wYWlyaW5nQ29kZSBmcm9tIGJvb3RzdHJhcC5qc29uIChwbGFjZWQgYnkgaW5zdGFsbGVyKQogICAgICAgICAgICBBZ2VudENvbmZpZyBib290ID0gVHJ5UmVhZChTeXN0ZW1JbnRlZ3JhdGlvbi5Cb290c3RyYXBQYXRoKTsKICAgICAgICAgICAgaWYgKGJvb3QgIT0gbnVsbCkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgaWYgKCFzdHJpbmcuSXNOdWxsT3JFbXB0eShib290LnNlcnZlclVybCkpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgY2ZnLnNlcnZlclVybCA9IGJvb3Quc2VydmVyVXJsLlRyaW0oKS5UcmltRW5kKCcvJyk7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICBpZiAoc3RyaW5nLklzTnVsbE9yRW1wdHkoY2ZnLmRldmljZVRva2VuKSAmJiAhc3RyaW5nLklzTnVsbE9yRW1wdHkoYm9vdC5wYWlyaW5nQ29kZSkpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgY2ZnLnBhaXJpbmdDb2RlID0gYm9vdC5wYWlyaW5nQ29kZS5UcmltKCk7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICBpZiAoIXN0cmluZy5Jc051bGxPckVtcHR5KGJvb3Quc2hvcE5hbWUpICYmIHN0cmluZy5Jc051bGxPckVtcHR5KGNmZy5kZXZpY2VUb2tlbikpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgY2ZnLnNob3BOYW1lID0gYm9vdC5zaG9wTmFtZS5UcmltKCk7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgIH0KCiAgICAgICAgICAgIGlmIChzdHJpbmcuSXNOdWxsT3JFbXB0eShjZmcuc2VydmVyVXJsKSkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgY2ZnLnNlcnZlclVybCA9ICJodHRwczovL25leHRzdHVkaW8tYWxwaGEudmVyY2VsLmFwcCI7CiAgICAgICAgICAgIH0KICAgICAgICAgICAgcmV0dXJuIGNmZzsKICAgICAgICB9CgogICAgICAgIHByaXZhdGUgc3RhdGljIEFnZW50Q29uZmlnIFRyeVJlYWQoc3RyaW5nIHBhdGgpCiAgICAgICAgewogICAgICAgICAgICB0cnkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgaWYgKCFGaWxlLkV4aXN0cyhwYXRoKSkgcmV0dXJuIG51bGw7CiAgICAgICAgICAgICAgICBzdHJpbmcgcmF3ID0gRmlsZS5SZWFkQWxsVGV4dChwYXRoLCBFbmNvZGluZy5VVEY4KTsKICAgICAgICAgICAgICAgIGlmIChzdHJpbmcuSXNOdWxsT3JFbXB0eShyYXcpKSByZXR1cm4gbnVsbDsKICAgICAgICAgICAgICAgIHJldHVybiBKc29uLkRlc2VyaWFsaXplPEFnZW50Q29uZmlnPihyYXcpOwogICAgICAgICAgICB9CiAgICAgICAgICAgIGNhdGNoCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIHJldHVybiBudWxsOwogICAgICAgICAgICB9CiAgICAgICAgfQoKICAgICAgICBwdWJsaWMgc3RhdGljIHZvaWQgU2F2ZShBZ2VudENvbmZpZyBjZmcpCiAgICAgICAgewogICAgICAgICAgICB0cnkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgU3lzdGVtSW50ZWdyYXRpb24uRW5zdXJlRGlyZWN0b3JpZXMoKTsKICAgICAgICAgICAgICAgIHN0cmluZyByYXcgPSBKc29uLlNlcmlhbGl6ZShjZmcpOwogICAgICAgICAgICAgICAgRmlsZS5Xcml0ZUFsbFRleHQoU3lzdGVtSW50ZWdyYXRpb24uQ29uZmlnUGF0aCwgcmF3LCBFbmNvZGluZy5VVEY4KTsKICAgICAgICAgICAgICAgIEZpbGUuV3JpdGVBbGxUZXh0KFN5c3RlbUludGVncmF0aW9uLkJhY2t1cENvbmZpZ1BhdGgsIHJhdywgRW5jb2RpbmcuVVRGOCk7CiAgICAgICAgICAgIH0KICAgICAgICAgICAgY2F0Y2gKICAgICAgICAgICAgewogICAgICAgICAgICB9CiAgICAgICAgfQogICAgfQoKICAgIGludGVybmFsIHN0YXRpYyBjbGFzcyBQcmludGVySGVscGVyCiAgICB7CiAgICAgICAgcHVibGljIHN0YXRpYyBMaXN0PFByaW50ZXJFbnRyeT4gR2V0SW5zdGFsbGVkUHJpbnRlcnMoKQogICAgICAgIHsKICAgICAgICAgICAgTGlzdDxQcmludGVyRW50cnk+IGxpc3QgPSBuZXcgTGlzdDxQcmludGVyRW50cnk+KCk7CiAgICAgICAgICAgIHN0cmluZyBkZWZhdWx0TmFtZSA9ICIiOwogICAgICAgICAgICB0cnkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgUHJpbnRlclNldHRpbmdzIGRlZlNldHRpbmdzID0gbmV3IFByaW50ZXJTZXR0aW5ncygpOwogICAgICAgICAgICAgICAgZGVmYXVsdE5hbWUgPSBkZWZTZXR0aW5ncy5QcmludGVyTmFtZSA/PyAiIjsKICAgICAgICAgICAgfQogICAgICAgICAgICBjYXRjaCB7IH0KCiAgICAgICAgICAgIHRyeQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBmb3JlYWNoIChzdHJpbmcgbmFtZSBpbiBQcmludGVyU2V0dGluZ3MuSW5zdGFsbGVkUHJpbnRlcnMpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgaWYgKHN0cmluZy5Jc051bGxPckVtcHR5KG5hbWUpKSBjb250aW51ZTsKICAgICAgICAgICAgICAgICAgICBzdHJpbmcgaWQgPSBTYW5pdGl6ZUlkKG5hbWUpOwogICAgICAgICAgICAgICAgICAgIHN0cmluZyBsb3dlciA9IG5hbWUuVG9Mb3dlckludmFyaWFudCgpOwogICAgICAgICAgICAgICAgICAgIGJvb2wgaXNNb25vID0gbG93ZXIuQ29udGFpbnMoIm1vbm8iKSB8fCBsb3dlci5Db250YWlucygiYnciKSB8fCBsb3dlci5Db250YWlucygiYmxhY2siKSB8fAogICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgbG93ZXIuQ29udGFpbnMoImxhc2VyamV0IDEwIikgfHwgbG93ZXIuQ29udGFpbnMoIm0xMDA1IikgfHwgbG93ZXIuQ29udGFpbnMoImxicDI5MDAiKTsKICAgICAgICAgICAgICAgICAgICBib29sIHN1cHBvcnRzQ29sb3IgPSAhaXNNb25vOwogICAgICAgICAgICAgICAgICAgIGJvb2wgY2FuRHVwbGV4ID0gZmFsc2U7CiAgICAgICAgICAgICAgICAgICAgdHJ5CiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICBQcmludGVyU2V0dGluZ3MgcHMgPSBuZXcgUHJpbnRlclNldHRpbmdzKCk7CiAgICAgICAgICAgICAgICAgICAgICAgIHBzLlByaW50ZXJOYW1lID0gbmFtZTsKICAgICAgICAgICAgICAgICAgICAgICAgaWYgKHBzLklzVmFsaWQpCiAgICAgICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgICAgIGNhbkR1cGxleCA9IHBzLkNhbkR1cGxleDsKICAgICAgICAgICAgICAgICAgICAgICAgICAgIGlmICghaXNNb25vKSBzdXBwb3J0c0NvbG9yID0gcHMuU3VwcG9ydHNDb2xvcjsKICAgICAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgICAgICBjYXRjaCB7IH0KCiAgICAgICAgICAgICAgICAgICAgUHJpbnRlckVudHJ5IGVudHJ5ID0gbmV3IFByaW50ZXJFbnRyeSgpOwogICAgICAgICAgICAgICAgICAgIGVudHJ5LmlkID0gaWQ7CiAgICAgICAgICAgICAgICAgICAgZW50cnkubmFtZSA9IG5hbWU7CiAgICAgICAgICAgICAgICAgICAgZW50cnkuc3RhdHVzID0gV2luU3Bvb2wuR2V0UHJpbnRlclN0YXR1c1N0cmluZyhuYW1lKTsKICAgICAgICAgICAgICAgICAgICBlbnRyeS50eXBlID0gc3VwcG9ydHNDb2xvciA/ICJib3RoIiA6ICJidyI7CiAgICAgICAgICAgICAgICAgICAgZW50cnkucGFwZXJTaXplcyA9IG5ldyBzdHJpbmdbXSB7ICJBNCIsICJMZWdhbCIgfTsKICAgICAgICAgICAgICAgICAgICBlbnRyeS5kdXBsZXhTaXplcyA9IGNhbkR1cGxleCA/IG5ldyBzdHJpbmdbXSB7ICJBNCIgfSA6IG5ldyBzdHJpbmdbXSB7IH07CiAgICAgICAgICAgICAgICAgICAgZW50cnkuaXNEZWZhdWx0ID0gc3RyaW5nLkVxdWFscyhuYW1lLCBkZWZhdWx0TmFtZSwgU3RyaW5nQ29tcGFyaXNvbi5PcmRpbmFsSWdub3JlQ2FzZSk7CiAgICAgICAgICAgICAgICAgICAgbGlzdC5BZGQoZW50cnkpOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICB9CiAgICAgICAgICAgIGNhdGNoIHsgfQogICAgICAgICAgICByZXR1cm4gbGlzdDsKICAgICAgICB9CgogICAgICAgIHByaXZhdGUgc3RhdGljIHN0cmluZyBTYW5pdGl6ZUlkKHN0cmluZyBuYW1lKQogICAgICAgIHsKICAgICAgICAgICAgU3RyaW5nQnVpbGRlciBzYiA9IG5ldyBTdHJpbmdCdWlsZGVyKCk7CiAgICAgICAgICAgIGJvb2wgbGFzdERhc2ggPSBmYWxzZTsKICAgICAgICAgICAgZm9yZWFjaCAoY2hhciBjIGluIG5hbWUuVG9Mb3dlckludmFyaWFudCgpKQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBpZiAoKGMgPj0gJ2EnICYmIGMgPD0gJ3onKSB8fCAoYyA+PSAnMCcgJiYgYyA8PSAnOScpKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIHNiLkFwcGVuZChjKTsKICAgICAgICAgICAgICAgICAgICBsYXN0RGFzaCA9IGZhbHNlOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgZWxzZSBpZiAoIWxhc3REYXNoICYmIHNiLkxlbmd0aCA+IDApCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgc2IuQXBwZW5kKCctJyk7CiAgICAgICAgICAgICAgICAgICAgbGFzdERhc2ggPSB0cnVlOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICB9CiAgICAgICAgICAgIHN0cmluZyBzID0gc2IuVG9TdHJpbmcoKS5UcmltKCctJyk7CiAgICAgICAgICAgIHJldHVybiBzdHJpbmcuSXNOdWxsT3JFbXB0eShzKSA/ICJwcmludGVyIiA6IHM7CiAgICAgICAgfQoKICAgICAgICBwdWJsaWMgc3RhdGljIGJvb2wgSXNWaXJ0dWFsUHJpbnRlcihzdHJpbmcgbmFtZSkKICAgICAgICB7CiAgICAgICAgICAgIGlmIChzdHJpbmcuSXNOdWxsT3JFbXB0eShuYW1lKSkgcmV0dXJuIHRydWU7CiAgICAgICAgICAgIHN0cmluZyBuID0gbmFtZS5Ub0xvd2VySW52YXJpYW50KCk7CiAgICAgICAgICAgIHJldHVybiBuLkNvbnRhaW5zKCJwcmludCB0byBwZGYiKQogICAgICAgICAgICAgICAgfHwgbi5Db250YWlucygieHBzIGRvY3VtZW50IikKICAgICAgICAgICAgICAgIHx8IG4uQ29udGFpbnMoIm9uZW5vdGUiKQogICAgICAgICAgICAgICAgfHwgbi5Db250YWlucygiZmF4IikKICAgICAgICAgICAgICAgIHx8IG4uQ29udGFpbnMoInBkZiB3cml0ZXIiKQogICAgICAgICAgICAgICAgfHwgbi5Db250YWlucygicGRmY3JlYXRvciIpCiAgICAgICAgICAgICAgICB8fCBuLkNvbnRhaW5zKCJjdXRlcGRmIikKICAgICAgICAgICAgICAgIHx8IG4uQ29udGFpbnMoImRvcGRmIikKICAgICAgICAgICAgICAgIHx8IG4uQ29udGFpbnMoIm5pdHJvIHBkZiIpCiAgICAgICAgICAgICAgICB8fCBuLkNvbnRhaW5zKCJmb3hpdCByZWFkZXIgcGRmIikKICAgICAgICAgICAgICAgIHx8IG4uQ29udGFpbnMoImFkb2JlIHBkZiIpCiAgICAgICAgICAgICAgICB8fCBuLkNvbnRhaW5zKCJzZW5kIHRvIik7CiAgICAgICAgfQoKICAgICAgICBwdWJsaWMgc3RhdGljIHN0cmluZyBQaWNrUGh5c2ljYWxQcmludGVyKHN0cmluZyBwcmVmZXJyZWROYW1lKQogICAgICAgIHsKICAgICAgICAgICAgaWYgKCFzdHJpbmcuSXNOdWxsT3JFbXB0eShwcmVmZXJyZWROYW1lKSAmJiAhSXNWaXJ0dWFsUHJpbnRlcihwcmVmZXJyZWROYW1lKSkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgcmV0dXJuIHByZWZlcnJlZE5hbWU7CiAgICAgICAgICAgIH0KICAgICAgICAgICAgdHJ5CiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIHN0cmluZyBkZWZOYW1lID0gKG5ldyBQcmludGVyU2V0dGluZ3MoKSkuUHJpbnRlck5hbWU7CiAgICAgICAgICAgICAgICBpZiAoIXN0cmluZy5Jc051bGxPckVtcHR5KGRlZk5hbWUpICYmICFJc1ZpcnR1YWxQcmludGVyKGRlZk5hbWUpKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIHJldHVybiBkZWZOYW1lOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICB9CiAgICAgICAgICAgIGNhdGNoIHsgfQoKICAgICAgICAgICAgdHJ5CiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIHN0cmluZyBmaXJzdFBoeXNpY2FsID0gIiI7CiAgICAgICAgICAgICAgICBmb3JlYWNoIChzdHJpbmcgbmFtZSBpbiBQcmludGVyU2V0dGluZ3MuSW5zdGFsbGVkUHJpbnRlcnMpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgaWYgKHN0cmluZy5Jc051bGxPckVtcHR5KG5hbWUpIHx8IElzVmlydHVhbFByaW50ZXIobmFtZSkpIGNvbnRpbnVlOwogICAgICAgICAgICAgICAgICAgIHN0cmluZyBsb3dlciA9IG5hbWUuVG9Mb3dlckludmFyaWFudCgpOwogICAgICAgICAgICAgICAgICAgIGlmIChsb3dlci5Db250YWlucygiY2Fub24iKSB8fCBsb3dlci5Db250YWlucygiZXBzb24iKSB8fCBsb3dlci5Db250YWlucygiaHAiKSB8fCBsb3dlci5Db250YWlucygiYnJvdGhlciIpKQogICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgcmV0dXJuIG5hbWU7CiAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgICAgIGlmIChzdHJpbmcuSXNOdWxsT3JFbXB0eShmaXJzdFBoeXNpY2FsKSkgZmlyc3RQaHlzaWNhbCA9IG5hbWU7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICBpZiAoIXN0cmluZy5Jc051bGxPckVtcHR5KGZpcnN0UGh5c2ljYWwpKSByZXR1cm4gZmlyc3RQaHlzaWNhbDsKICAgICAgICAgICAgfQogICAgICAgICAgICBjYXRjaCB7IH0KICAgICAgICAgICAgcmV0dXJuICIiOwogICAgICAgIH0KCiAgICAgICAgcHJpdmF0ZSBzdGF0aWMgc3RyaW5nIEZpbmRTdW1hdHJhUGRmKCkKICAgICAgICB7CiAgICAgICAgICAgIHN0cmluZ1tdIGNhbmRpZGF0ZXMgPSBuZXcgc3RyaW5nW10gewogICAgICAgICAgICAgICAgUGF0aC5Db21iaW5lKFN5c3RlbUludGVncmF0aW9uLkluc3RhbGxEaXIsICJTdW1hdHJhUERGLmV4ZSIpLAogICAgICAgICAgICAgICAgUGF0aC5Db21iaW5lKEVudmlyb25tZW50LkdldEZvbGRlclBhdGgoRW52aXJvbm1lbnQuU3BlY2lhbEZvbGRlci5Mb2NhbEFwcGxpY2F0aW9uRGF0YSksIEAiU3VtYXRyYVBERlxTdW1hdHJhUERGLmV4ZSIpLAogICAgICAgICAgICAgICAgUGF0aC5Db21iaW5lKEVudmlyb25tZW50LkdldEZvbGRlclBhdGgoRW52aXJvbm1lbnQuU3BlY2lhbEZvbGRlci5Qcm9ncmFtRmlsZXMpLCBAIlN1bWF0cmFQREZcU3VtYXRyYVBERi5leGUiKSwKICAgICAgICAgICAgICAgIFBhdGguQ29tYmluZShFbnZpcm9ubWVudC5HZXRGb2xkZXJQYXRoKEVudmlyb25tZW50LlNwZWNpYWxGb2xkZXIuUHJvZ3JhbUZpbGVzWDg2KSwgQCJTdW1hdHJhUERGXFN1bWF0cmFQREYuZXhlIikKICAgICAgICAgICAgfTsKICAgICAgICAgICAgZm9yZWFjaCAoc3RyaW5nIGMgaW4gY2FuZGlkYXRlcykKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgdHJ5CiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgaWYgKCFzdHJpbmcuSXNOdWxsT3JFbXB0eShjKSAmJiBGaWxlLkV4aXN0cyhjKSkKICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgIEZpbGVJbmZvIGZpID0gbmV3IEZpbGVJbmZvKGMpOwogICAgICAgICAgICAgICAgICAgICAgICBpZiAoZmkuTGVuZ3RoID4gMTAwMDAwKSByZXR1cm4gYzsKICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICBjYXRjaCB7IH0KICAgICAgICAgICAgfQogICAgICAgICAgICByZXR1cm4gbnVsbDsKICAgICAgICB9CgogICAgICAgIHByaXZhdGUgc3RhdGljIGJvb2wgRXh0cmFjdFppcFdpdGhTaGVsbENvbShzdHJpbmcgemlwUGF0aCwgc3RyaW5nIGRlc3REaXIpCiAgICAgICAgewogICAgICAgICAgICB0cnkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgVHlwZSBzaGVsbFR5cGUgPSBUeXBlLkdldFR5cGVGcm9tUHJvZ0lEKCJTaGVsbC5BcHBsaWNhdGlvbiIpOwogICAgICAgICAgICAgICAgaWYgKHNoZWxsVHlwZSA9PSBudWxsKSByZXR1cm4gZmFsc2U7CiAgICAgICAgICAgICAgICBvYmplY3Qgc2hlbGwgPSBBY3RpdmF0b3IuQ3JlYXRlSW5zdGFuY2Uoc2hlbGxUeXBlKTsKICAgICAgICAgICAgICAgIG9iamVjdCBzcmNGb2xkZXIgPSBzaGVsbFR5cGUuSW52b2tlTWVtYmVyKCJOYW1lU3BhY2UiLCBCaW5kaW5nRmxhZ3MuSW52b2tlTWV0aG9kLCBudWxsLCBzaGVsbCwgbmV3IG9iamVjdFtdIHsgemlwUGF0aCB9KTsKICAgICAgICAgICAgICAgIG9iamVjdCBkc3RGb2xkZXIgPSBzaGVsbFR5cGUuSW52b2tlTWVtYmVyKCJOYW1lU3BhY2UiLCBCaW5kaW5nRmxhZ3MuSW52b2tlTWV0aG9kLCBudWxsLCBzaGVsbCwgbmV3IG9iamVjdFtdIHsgZGVzdERpciB9KTsKICAgICAgICAgICAgICAgIGlmIChzcmNGb2xkZXIgPT0gbnVsbCB8fCBkc3RGb2xkZXIgPT0gbnVsbCkgcmV0dXJuIGZhbHNlOwogICAgICAgICAgICAgICAgb2JqZWN0IGl0ZW1zID0gc3JjRm9sZGVyLkdldFR5cGUoKS5JbnZva2VNZW1iZXIoIkl0ZW1zIiwgQmluZGluZ0ZsYWdzLkludm9rZU1ldGhvZCwgbnVsbCwgc3JjRm9sZGVyLCBudWxsKTsKICAgICAgICAgICAgICAgIC8vIDQgKG5vIHByb2dyZXNzIFVJKSB8IDE2ICh5ZXMgdG8gYWxsKSB8IDEwMjQgKG5vIGVycm9yIFVJKQogICAgICAgICAgICAgICAgZHN0Rm9sZGVyLkdldFR5cGUoKS5JbnZva2VNZW1iZXIoIkNvcHlIZXJlIiwgQmluZGluZ0ZsYWdzLkludm9rZU1ldGhvZCwgbnVsbCwgZHN0Rm9sZGVyLCBuZXcgb2JqZWN0W10geyBpdGVtcywgNCB8IDE2IHwgMTAyNCB9KTsKICAgICAgICAgICAgICAgIGZvciAoaW50IGkgPSAwOyBpIDwgNDA7IGkrKykKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBzdHJpbmdbXSBmb3VuZCA9IERpcmVjdG9yeS5HZXRGaWxlcyhkZXN0RGlyLCAiU3VtYXRyYVBERiouZXhlIiwgU2VhcmNoT3B0aW9uLkFsbERpcmVjdG9yaWVzKTsKICAgICAgICAgICAgICAgICAgICBpZiAoZm91bmQuTGVuZ3RoID4gMCkKICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgIEZpbGVJbmZvIGZpID0gbmV3IEZpbGVJbmZvKGZvdW5kWzBdKTsKICAgICAgICAgICAgICAgICAgICAgICAgaWYgKGZpLkxlbmd0aCA+IDEwMDAwMCkgcmV0dXJuIHRydWU7CiAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgICAgIFRocmVhZC5TbGVlcCgyNTApOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICB9CiAgICAgICAgICAgIGNhdGNoIHsgfQogICAgICAgICAgICByZXR1cm4gZmFsc2U7CiAgICAgICAgfQoKICAgICAgICBwcml2YXRlIHN0YXRpYyByZWFkb25seSBvYmplY3Qgc3VtYXRyYUxvY2sgPSBuZXcgb2JqZWN0KCk7CgogICAgICAgIHB1YmxpYyBzdGF0aWMgc3RyaW5nIEVuc3VyZVN1bWF0cmFQZGYoKQogICAgICAgIHsKICAgICAgICAgICAgc3RyaW5nIGV4aXN0aW5nID0gRmluZFN1bWF0cmFQZGYoKTsKICAgICAgICAgICAgaWYgKCFzdHJpbmcuSXNOdWxsT3JFbXB0eShleGlzdGluZykpIHJldHVybiBleGlzdGluZzsKCiAgICAgICAgICAgIGxvY2sgKHN1bWF0cmFMb2NrKQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBleGlzdGluZyA9IEZpbmRTdW1hdHJhUGRmKCk7CiAgICAgICAgICAgICAgICBpZiAoIXN0cmluZy5Jc051bGxPckVtcHR5KGV4aXN0aW5nKSkgcmV0dXJuIGV4aXN0aW5nOwoKICAgICAgICAgICAgICAgIHRyeQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIFN5c3RlbUludGVncmF0aW9uLkVuc3VyZURpcmVjdG9yaWVzKCk7CiAgICAgICAgICAgICAgICAgICAgc3RyaW5nIHppcFBhdGggPSBQYXRoLkNvbWJpbmUoU3lzdGVtSW50ZWdyYXRpb24uSW5zdGFsbERpciwgInN1bWF0cmEtdG1wLnppcCIpOwogICAgICAgICAgICAgICAgICAgIHN0cmluZyBleHRyYWN0RGlyID0gUGF0aC5Db21iaW5lKFN5c3RlbUludGVncmF0aW9uLkluc3RhbGxEaXIsICJzdW1hdHJhLXRtcCIpOwogICAgICAgICAgICAgICAgICAgIHN0cmluZyBvdXRFeGUgPSBQYXRoLkNvbWJpbmUoU3lzdGVtSW50ZWdyYXRpb24uSW5zdGFsbERpciwgIlN1bWF0cmFQREYuZXhlIik7CgogICAgICAgICAgICAgICAgICAgIHN0cmluZ1tdIHVybHMgPSBFbnZpcm9ubWVudC5JczY0Qml0T3BlcmF0aW5nU3lzdGVtCiAgICAgICAgICAgICAgICAgICAgICAgID8gbmV3IHN0cmluZ1tdIHsKICAgICAgICAgICAgICAgICAgICAgICAgICAgICJodHRwczovL3d3dy5zdW1hdHJhcGRmcmVhZGVyLm9yZy9kbC9yZWwvMy41LjIvU3VtYXRyYVBERi0zLjUuMi02NC56aXAiLAogICAgICAgICAgICAgICAgICAgICAgICAgICAgImh0dHBzOi8vd3d3LnN1bWF0cmFwZGZyZWFkZXIub3JnL2RsL3JlbC8zLjUuMi9TdW1hdHJhUERGLTMuNS4yLnppcCIKICAgICAgICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICAgICAgICAgIDogbmV3IHN0cmluZ1tdIHsKICAgICAgICAgICAgICAgICAgICAgICAgICAgICJodHRwczovL3d3dy5zdW1hdHJhcGRmcmVhZGVyLm9yZy9kbC9yZWwvMy41LjIvU3VtYXRyYVBERi0zLjUuMi56aXAiCiAgICAgICAgICAgICAgICAgICAgICAgICAgfTsKCiAgICAgICAgICAgICAgICAgICAgdHJ5IHsgU2VydmljZVBvaW50TWFuYWdlci5TZWN1cml0eVByb3RvY29sID0gKFNlY3VyaXR5UHJvdG9jb2xUeXBlKSgzMDcyIHwgNzY4IHwgMTkyKTsgfSBjYXRjaCB7IH0KCiAgICAgICAgICAgICAgICAgICAgYm9vbCBkb3dubG9hZGVkID0gZmFsc2U7CiAgICAgICAgICAgICAgICAgICAgZm9yZWFjaCAoc3RyaW5nIHVybCBpbiB1cmxzKQogICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgdHJ5CiAgICAgICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgICAgIGlmIChGaWxlLkV4aXN0cyh6aXBQYXRoKSkgRmlsZS5EZWxldGUoemlwUGF0aCk7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICBIdHRwV2ViUmVxdWVzdCByZXEgPSAoSHR0cFdlYlJlcXVlc3QpV2ViUmVxdWVzdC5DcmVhdGUodXJsKTsKICAgICAgICAgICAgICAgICAgICAgICAgICAgIHJlcS5Vc2VyQWdlbnQgPSAiTW96aWxsYS81LjAgKFdpbmRvd3MgTlQgMTAuMDsgV2luNjQ7IHg2NCkiOwogICAgICAgICAgICAgICAgICAgICAgICAgICAgcmVxLlRpbWVvdXQgPSA0NTAwMDsKICAgICAgICAgICAgICAgICAgICAgICAgICAgIHJlcS5SZWFkV3JpdGVUaW1lb3V0ID0gNDUwMDA7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICByZXEuQWxsb3dBdXRvUmVkaXJlY3QgPSB0cnVlOwogICAgICAgICAgICAgICAgICAgICAgICAgICAgdXNpbmcgKEh0dHBXZWJSZXNwb25zZSByZXNwID0gKEh0dHBXZWJSZXNwb25zZSlyZXEuR2V0UmVzcG9uc2UoKSkKICAgICAgICAgICAgICAgICAgICAgICAgICAgIHVzaW5nIChTdHJlYW0gc3QgPSByZXNwLkdldFJlc3BvbnNlU3RyZWFtKCkpCiAgICAgICAgICAgICAgICAgICAgICAgICAgICB1c2luZyAoRmlsZVN0cmVhbSBmcyA9IG5ldyBGaWxlU3RyZWFtKHppcFBhdGgsIEZpbGVNb2RlLkNyZWF0ZSwgRmlsZUFjY2Vzcy5Xcml0ZSkpCiAgICAgICAgICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgYnl0ZVtdIGJ1ZiA9IG5ldyBieXRlWzY1NTM2XTsKICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICBpbnQgbjsKICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICB3aGlsZSAoKG4gPSBzdC5SZWFkKGJ1ZiwgMCwgYnVmLkxlbmd0aCkpID4gMCkKICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIGZzLldyaXRlKGJ1ZiwgMCwgbik7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgICAgICAgICAgICAgaWYgKEZpbGUuRXhpc3RzKHppcFBhdGgpICYmIG5ldyBGaWxlSW5mbyh6aXBQYXRoKS5MZW5ndGggPiAxMDAwMDApCiAgICAgICAgICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgZG93bmxvYWRlZCA9IHRydWU7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgYnJlYWs7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgICAgICAgICAgY2F0Y2ggeyB9CiAgICAgICAgICAgICAgICAgICAgfQoKICAgICAgICAgICAgICAgICAgICBpZiAoIWRvd25sb2FkZWQpIHJldHVybiBudWxsOwoKICAgICAgICAgICAgICAgICAgICBpZiAoRGlyZWN0b3J5LkV4aXN0cyhleHRyYWN0RGlyKSkKICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgIHRyeSB7IERpcmVjdG9yeS5EZWxldGUoZXh0cmFjdERpciwgdHJ1ZSk7IH0gY2F0Y2ggeyB9CiAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgICAgIERpcmVjdG9yeS5DcmVhdGVEaXJlY3RvcnkoZXh0cmFjdERpcik7CgogICAgICAgICAgICAgICAgICAgIGJvb2wgZXh0cmFjdGVkID0gRXh0cmFjdFppcFdpdGhTaGVsbENvbSh6aXBQYXRoLCBleHRyYWN0RGlyKTsKICAgICAgICAgICAgICAgICAgICBpZiAoIWV4dHJhY3RlZCkKICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgIFByb2Nlc3NTdGFydEluZm8gcHNpID0gbmV3IFByb2Nlc3NTdGFydEluZm8oKTsKICAgICAgICAgICAgICAgICAgICAgICAgcHNpLkZpbGVOYW1lID0gInBvd2Vyc2hlbGwuZXhlIjsKICAgICAgICAgICAgICAgICAgICAgICAgcHNpLkFyZ3VtZW50cyA9IHN0cmluZy5Gb3JtYXQoCiAgICAgICAgICAgICAgICAgICAgICAgICAgICAiLU5vUHJvZmlsZSAtRXhlY3V0aW9uUG9saWN5IEJ5cGFzcyAtV2luZG93U3R5bGUgSGlkZGVuIC1Db21tYW5kIFwiRXhwYW5kLUFyY2hpdmUgLUxpdGVyYWxQYXRoICd7MH0nIC1EZXN0aW5hdGlvblBhdGggJ3sxfScgLUZvcmNlXCIiLAogICAgICAgICAgICAgICAgICAgICAgICAgICAgemlwUGF0aC5SZXBsYWNlKCInIiwgIicnIiksCiAgICAgICAgICAgICAgICAgICAgICAgICAgICBleHRyYWN0RGlyLlJlcGxhY2UoIiciLCAiJyciKQogICAgICAgICAgICAgICAgICAgICAgICApOwogICAgICAgICAgICAgICAgICAgICAgICBwc2kuV2luZG93U3R5bGUgPSBQcm9jZXNzV2luZG93U3R5bGUuSGlkZGVuOwogICAgICAgICAgICAgICAgICAgICAgICBwc2kuQ3JlYXRlTm9XaW5kb3cgPSB0cnVlOwogICAgICAgICAgICAgICAgICAgICAgICB1c2luZyAoUHJvY2VzcyBwID0gUHJvY2Vzcy5TdGFydChwc2kpKQogICAgICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICBpZiAocCAhPSBudWxsKSBwLldhaXRGb3JFeGl0KDMwMDAwKTsKICAgICAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgICAgIH0KCiAgICAgICAgICAgICAgICAgICAgc3RyaW5nW10gZm91bmQgPSBEaXJlY3RvcnkuR2V0RmlsZXMoZXh0cmFjdERpciwgIlN1bWF0cmFQREYqLmV4ZSIsIFNlYXJjaE9wdGlvbi5BbGxEaXJlY3Rvcmllcyk7CiAgICAgICAgICAgICAgICAgICAgaWYgKGZvdW5kLkxlbmd0aCA+IDAgJiYgbmV3IEZpbGVJbmZvKGZvdW5kWzBdKS5MZW5ndGggPiAxMDAwMDApCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICBGaWxlLkNvcHkoZm91bmRbMF0sIG91dEV4ZSwgdHJ1ZSk7CiAgICAgICAgICAgICAgICAgICAgfQoKICAgICAgICAgICAgICAgICAgICB0cnkgeyBpZiAoRmlsZS5FeGlzdHMoemlwUGF0aCkpIEZpbGUuRGVsZXRlKHppcFBhdGgpOyB9IGNhdGNoIHsgfQogICAgICAgICAgICAgICAgICAgIHRyeSB7IGlmIChEaXJlY3RvcnkuRXhpc3RzKGV4dHJhY3REaXIpKSBEaXJlY3RvcnkuRGVsZXRlKGV4dHJhY3REaXIsIHRydWUpOyB9IGNhdGNoIHsgfQoKICAgICAgICAgICAgICAgICAgICBpZiAoRmlsZS5FeGlzdHMob3V0RXhlKSAmJiBuZXcgRmlsZUluZm8ob3V0RXhlKS5MZW5ndGggPiAxMDAwMDApIHJldHVybiBvdXRFeGU7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICBjYXRjaCB7IH0KICAgICAgICAgICAgICAgIHJldHVybiBudWxsOwogICAgICAgICAgICB9CiAgICAgICAgfQoKICAgICAgICBwcml2YXRlIHN0YXRpYyBzdHJpbmcgRmluZEFkb2JlUmVhZGVyKCkKICAgICAgICB7CiAgICAgICAgICAgIHN0cmluZ1tdIGNhbmRpZGF0ZXMgPSBuZXcgc3RyaW5nW10gewogICAgICAgICAgICAgICAgUGF0aC5Db21iaW5lKEVudmlyb25tZW50LkdldEZvbGRlclBhdGgoRW52aXJvbm1lbnQuU3BlY2lhbEZvbGRlci5Qcm9ncmFtRmlsZXMpLCBAIkFkb2JlXEFjcm9iYXQgRENcQWNyb2JhdFxBY3JvYmF0LmV4ZSIpLAogICAgICAgICAgICAgICAgUGF0aC5Db21iaW5lKEVudmlyb25tZW50LkdldEZvbGRlclBhdGgoRW52aXJvbm1lbnQuU3BlY2lhbEZvbGRlci5Qcm9ncmFtRmlsZXNYODYpLCBAIkFkb2JlXEFjcm9iYXQgUmVhZGVyIERDXFJlYWRlclxBY3JvUmQzMi5leGUiKSwKICAgICAgICAgICAgICAgIFBhdGguQ29tYmluZShFbnZpcm9ubWVudC5HZXRGb2xkZXJQYXRoKEVudmlyb25tZW50LlNwZWNpYWxGb2xkZXIuUHJvZ3JhbUZpbGVzKSwgQCJBZG9iZVxBY3JvYmF0IFJlYWRlciBEQ1xSZWFkZXJcQWNyb1JkMzIuZXhlIikKICAgICAgICAgICAgfTsKICAgICAgICAgICAgZm9yZWFjaCAoc3RyaW5nIGMgaW4gY2FuZGlkYXRlcykKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgaWYgKCFzdHJpbmcuSXNOdWxsT3JFbXB0eShjKSAmJiBGaWxlLkV4aXN0cyhjKSkgcmV0dXJuIGM7CiAgICAgICAgICAgIH0KICAgICAgICAgICAgcmV0dXJuIG51bGw7CiAgICAgICAgfQoKICAgICAgICBwdWJsaWMgc3RhdGljIHZvaWQgUHJpbnRGaWxlKHN0cmluZyBmaWxlUGF0aCwgc3RyaW5nIHByaW50ZXJOYW1lLCBpbnQgY29waWVzLCBib29sIGlzQ29sb3IsIGJvb2wgaXNEdXBsZXgsIHN0cmluZyBwYXBlclNpemUsIGludCBwYWdlQ291bnQpCiAgICAgICAgewogICAgICAgICAgICBpZiAoY29waWVzIDwgMSkgY29waWVzID0gMTsKICAgICAgICAgICAgc3RyaW5nIHRhcmdldFByaW50ZXIgPSBQaWNrUGh5c2ljYWxQcmludGVyKHByaW50ZXJOYW1lKTsKICAgICAgICAgICAgaWYgKHN0cmluZy5Jc051bGxPckVtcHR5KHRhcmdldFByaW50ZXIpKQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICB0aHJvdyBuZXcgRXhjZXB0aW9uKCJObyBwaHlzaWNhbCBwcmludGVyIGZvdW5kICh2aXJ0dWFsIFBERi9YUFMvT25lTm90ZSBwcmludGVycyBhcmUgYmxvY2tlZCB0byBwcmV2ZW50IFNhdmUtQXMgcG9wdXBzKS4iKTsKICAgICAgICAgICAgfQoKICAgICAgICAgICAgc3RyaW5nIGV4dCA9IChQYXRoLkdldEV4dGVuc2lvbihmaWxlUGF0aCkgPz8gIiIpLlRvTG93ZXJJbnZhcmlhbnQoKTsKICAgICAgICAgICAgYm9vbCBpc0ltYWdlID0gKGV4dCA9PSAiLnBuZyIgfHwgZXh0ID09ICIuanBnIiB8fCBleHQgPT0gIi5qcGVnIiB8fCBleHQgPT0gIi5ibXAiIHx8IGV4dCA9PSAiLmdpZiIpOwoKICAgICAgICAgICAgaWYgKGlzSW1hZ2UpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIHVzaW5nIChJbWFnZSBpbWcgPSBJbWFnZS5Gcm9tRmlsZShmaWxlUGF0aCkpCiAgICAgICAgICAgICAgICB1c2luZyAoUHJpbnREb2N1bWVudCBkb2MgPSBuZXcgUHJpbnREb2N1bWVudCgpKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIGRvYy5QcmludGVyU2V0dGluZ3MuUHJpbnRlck5hbWUgPSB0YXJnZXRQcmludGVyOwogICAgICAgICAgICAgICAgICAgIGRvYy5QcmludGVyU2V0dGluZ3MuQ29waWVzID0gKHNob3J0KU1hdGguTWluKDk5LCBjb3BpZXMpOwogICAgICAgICAgICAgICAgICAgIGRvYy5EZWZhdWx0UGFnZVNldHRpbmdzLkNvbG9yID0gaXNDb2xvcjsKICAgICAgICAgICAgICAgICAgICBpZiAoaXNEdXBsZXggJiYgZG9jLlByaW50ZXJTZXR0aW5ncy5DYW5EdXBsZXgpCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICBkb2MuUHJpbnRlclNldHRpbmdzLkR1cGxleCA9IER1cGxleC5WZXJ0aWNhbDsKICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICAgICAgaWYgKCFzdHJpbmcuSXNOdWxsT3JFbXB0eShwYXBlclNpemUpKQogICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgZm9yZWFjaCAoUGFwZXJTaXplIHBzIGluIGRvYy5QcmludGVyU2V0dGluZ3MuUGFwZXJTaXplcykKICAgICAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICAgICAgaWYgKHN0cmluZy5FcXVhbHMocHMuUGFwZXJOYW1lLCBwYXBlclNpemUsIFN0cmluZ0NvbXBhcmlzb24uT3JkaW5hbElnbm9yZUNhc2UpIHx8CiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgKHBhcGVyU2l6ZSA9PSAiQTQiICYmIHBzLktpbmQgPT0gUGFwZXJLaW5kLkE0KSB8fAogICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIChwYXBlclNpemUgPT0gIkxlZ2FsIiAmJiBwcy5LaW5kID09IFBhcGVyS2luZC5MZWdhbCkgfHwKICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAocGFwZXJTaXplID09ICJBMyIgJiYgcHMuS2luZCA9PSBQYXBlcktpbmQuQTMpKQogICAgICAgICAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIGRvYy5EZWZhdWx0UGFnZVNldHRpbmdzLlBhcGVyU2l6ZSA9IHBzOwogICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIGJyZWFrOwogICAgICAgICAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgICAgIGRvYy5EZWZhdWx0UGFnZVNldHRpbmdzLk1hcmdpbnMgPSBuZXcgTWFyZ2lucygwLCAwLCAwLCAwKTsKICAgICAgICAgICAgICAgICAgICBkb2MuUHJpbnRDb250cm9sbGVyID0gbmV3IFN0YW5kYXJkUHJpbnRDb250cm9sbGVyKCk7CiAgICAgICAgICAgICAgICAgICAgZG9jLlByaW50UGFnZSArPSBkZWxlZ2F0ZSAob2JqZWN0IHNlbmRlciwgUHJpbnRQYWdlRXZlbnRBcmdzIGUpCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICBSZWN0YW5nbGUgbSA9IGUuUGFnZUJvdW5kczsKICAgICAgICAgICAgICAgICAgICAgICAgaWYgKGltZy5XaWR0aCA+IGltZy5IZWlnaHQgJiYgbS5IZWlnaHQgPiBtLldpZHRoKQogICAgICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICBlLlBhZ2VTZXR0aW5ncy5MYW5kc2NhcGUgPSB0cnVlOwogICAgICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICAgICAgICAgIGZsb2F0IHJhdGlvID0gTWF0aC5NaW4oKGZsb2F0KW0uV2lkdGggLyBpbWcuV2lkdGgsIChmbG9hdCltLkhlaWdodCAvIGltZy5IZWlnaHQpOwogICAgICAgICAgICAgICAgICAgICAgICBpbnQgdyA9IChpbnQpKGltZy5XaWR0aCAqIHJhdGlvKTsKICAgICAgICAgICAgICAgICAgICAgICAgaW50IGggPSAoaW50KShpbWcuSGVpZ2h0ICogcmF0aW8pOwogICAgICAgICAgICAgICAgICAgICAgICBpbnQgeCA9IG0uTGVmdCArIChtLldpZHRoIC0gdykgLyAyOwogICAgICAgICAgICAgICAgICAgICAgICBpbnQgeSA9IG0uVG9wICsgKG0uSGVpZ2h0IC0gaCkgLyAyOwogICAgICAgICAgICAgICAgICAgICAgICBlLkdyYXBoaWNzLkRyYXdJbWFnZShpbWcsIG5ldyBSZWN0YW5nbGUoeCwgeSwgdywgaCkpOwogICAgICAgICAgICAgICAgICAgICAgICBlLkhhc01vcmVQYWdlcyA9IGZhbHNlOwogICAgICAgICAgICAgICAgICAgIH07CiAgICAgICAgICAgICAgICAgICAgZG9jLlByaW50KCk7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICByZXR1cm47CiAgICAgICAgICAgIH0KCiAgICAgICAgICAgIGlmIChleHQgPT0gIi5wZGYiKQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBpbnQgc2FmZVBhZ2VzID0gcGFnZUNvdW50ID4gMCA/IHBhZ2VDb3VudCA6IDE7CiAgICAgICAgICAgICAgICBpbnQgd2FpdE1zID0gTWF0aC5NYXgoOTAwMDAsIE1hdGguTWluKDYwMDAwMCwgNjAwMDAgKyAoc2FmZVBhZ2VzICogY29waWVzICogNjAwMCkpKTsKICAgICAgICAgICAgICAgIHN0cmluZyBub3JtYWxpemVkUGFwZXIgPSAiIjsKICAgICAgICAgICAgICAgIGlmICghc3RyaW5nLklzTnVsbE9yRW1wdHkocGFwZXJTaXplKSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBpZiAoc3RyaW5nLkVxdWFscyhwYXBlclNpemUsICJMZWdhbCIsIFN0cmluZ0NvbXBhcmlzb24uT3JkaW5hbElnbm9yZUNhc2UpKSBub3JtYWxpemVkUGFwZXIgPSAibGVnYWwiOwogICAgICAgICAgICAgICAgICAgIGVsc2UgaWYgKHN0cmluZy5FcXVhbHMocGFwZXJTaXplLCAiQTQiLCBTdHJpbmdDb21wYXJpc29uLk9yZGluYWxJZ25vcmVDYXNlKSkgbm9ybWFsaXplZFBhcGVyID0gIkE0IjsKICAgICAgICAgICAgICAgICAgICBlbHNlIG5vcm1hbGl6ZWRQYXBlciA9IHBhcGVyU2l6ZTsKICAgICAgICAgICAgICAgIH0KCiAgICAgICAgICAgICAgICBzdHJpbmcgc3VtYXRyYSA9IEVuc3VyZVN1bWF0cmFQZGYoKTsKICAgICAgICAgICAgICAgIGlmICghc3RyaW5nLklzTnVsbE9yRW1wdHkoc3VtYXRyYSkpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgLy8gTmV2ZXIgc3BlY2lmeSBhIHBhZ2UgcmFuZ2Ugc28gU3VtYXRyYVBERiBwcmludHMgQUxMIHBhZ2VzIHNlcXVlbnRpYWxseS4KICAgICAgICAgICAgICAgICAgICBzdHJpbmcgc2V0dGluZ3MgPSBjb3BpZXMgKyAieCxmaXQiOwogICAgICAgICAgICAgICAgICAgIHNldHRpbmdzICs9IGlzQ29sb3IgPyAiLGNvbG9yIiA6ICIsbW9ub2Nocm9tZSI7CiAgICAgICAgICAgICAgICAgICAgc2V0dGluZ3MgKz0gaXNEdXBsZXggPyAiLGR1cGxleGxvbmciIDogIixzaW1wbGV4IjsKICAgICAgICAgICAgICAgICAgICBpZiAoIXN0cmluZy5Jc051bGxPckVtcHR5KG5vcm1hbGl6ZWRQYXBlcikpIHNldHRpbmdzICs9ICIscGFwZXI9IiArIG5vcm1hbGl6ZWRQYXBlcjsKCiAgICAgICAgICAgICAgICAgICAgUHJvY2Vzc1N0YXJ0SW5mbyBwc2kgPSBuZXcgUHJvY2Vzc1N0YXJ0SW5mbygpOwogICAgICAgICAgICAgICAgICAgIHBzaS5GaWxlTmFtZSA9IHN1bWF0cmE7CiAgICAgICAgICAgICAgICAgICAgcHNpLkFyZ3VtZW50cyA9IHN0cmluZy5Gb3JtYXQoIi1wcmludC10byBcInswfVwiIC1wcmludC1zZXR0aW5ncyBcInsxfVwiIC1zaWxlbnQgXCJ7Mn1cIiIsIHRhcmdldFByaW50ZXIsIHNldHRpbmdzLCBmaWxlUGF0aCk7CiAgICAgICAgICAgICAgICAgICAgcHNpLldpbmRvd1N0eWxlID0gUHJvY2Vzc1dpbmRvd1N0eWxlLkhpZGRlbjsKICAgICAgICAgICAgICAgICAgICBwc2kuQ3JlYXRlTm9XaW5kb3cgPSB0cnVlOwogICAgICAgICAgICAgICAgICAgIHVzaW5nIChQcm9jZXNzIHByb2MgPSBQcm9jZXNzLlN0YXJ0KHBzaSkpCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICBpZiAocHJvYyAhPSBudWxsKSBwcm9jLldhaXRGb3JFeGl0KHdhaXRNcyk7CiAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgICAgIHJldHVybjsKICAgICAgICAgICAgICAgIH0KCiAgICAgICAgICAgICAgICBzdHJpbmcgYWRvYmUgPSBGaW5kQWRvYmVSZWFkZXIoKTsKICAgICAgICAgICAgICAgIGlmICghc3RyaW5nLklzTnVsbE9yRW1wdHkoYWRvYmUpKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIGludCBhZG9iZVdhaXRNcyA9IE1hdGguTWF4KDYwMDAwLCBNYXRoLk1pbigzMDAwMDAsIDQ1MDAwICsgKHNhZmVQYWdlcyAqIDUwMDApKSk7CiAgICAgICAgICAgICAgICAgICAgZm9yIChpbnQgaSA9IDA7IGkgPCBjb3BpZXM7IGkrKykKICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgIFByb2Nlc3NTdGFydEluZm8gcHNpID0gbmV3IFByb2Nlc3NTdGFydEluZm8oKTsKICAgICAgICAgICAgICAgICAgICAgICAgcHNpLkZpbGVOYW1lID0gYWRvYmU7CiAgICAgICAgICAgICAgICAgICAgICAgIHBzaS5Bcmd1bWVudHMgPSBzdHJpbmcuRm9ybWF0KCIvbiAvdCBcInswfVwiIFwiezF9XCIiLCBmaWxlUGF0aCwgdGFyZ2V0UHJpbnRlcik7CiAgICAgICAgICAgICAgICAgICAgICAgIHBzaS5XaW5kb3dTdHlsZSA9IFByb2Nlc3NXaW5kb3dTdHlsZS5IaWRkZW47CiAgICAgICAgICAgICAgICAgICAgICAgIHBzaS5DcmVhdGVOb1dpbmRvdyA9IHRydWU7CiAgICAgICAgICAgICAgICAgICAgICAgIHVzaW5nIChQcm9jZXNzIHByb2MgPSBQcm9jZXNzLlN0YXJ0KHBzaSkpCiAgICAgICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgICAgIGlmIChwcm9jICE9IG51bGwpIHByb2MuV2FpdEZvckV4aXQoYWRvYmVXYWl0TXMpOwogICAgICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgICAgIHJldHVybjsKICAgICAgICAgICAgICAgIH0KCiAgICAgICAgICAgICAgICB0aHJvdyBuZXcgRXhjZXB0aW9uKCJTaWxlbnQgUERGIGVuZ2luZSAoU3VtYXRyYVBERikgY291bGQgbm90IGJlIGRvd25sb2FkZWQuIENoZWNrIGludGVybmV0IGNvbm5lY3Rpb24uIik7CiAgICAgICAgICAgIH0KCiAgICAgICAgICAgIHRocm93IG5ldyBFeGNlcHRpb24oIlVuc3VwcG9ydGVkIGZpbGUgdHlwZSBmb3Igc2lsZW50IGF1dG8tcHJpbnQ6ICIgKyBleHQpOwogICAgICAgIH0KICAgIH0KCiAgICBpbnRlcm5hbCBzdGF0aWMgY2xhc3MgTXVkcm9uQXBpCiAgICB7CiAgICAgICAgcHJpdmF0ZSBzdGF0aWMgcmVhZG9ubHkgSmF2YVNjcmlwdFNlcmlhbGl6ZXIgSnNvbiA9IG5ldyBKYXZhU2NyaXB0U2VyaWFsaXplcigpOwoKICAgICAgICBzdGF0aWMgTXVkcm9uQXBpKCkKICAgICAgICB7CiAgICAgICAgICAgIHRyeQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAvLyBFbmFibGUgVExTIDEuMiArIFRMUyAxLjEgKyBUTFMgMS4wCiAgICAgICAgICAgICAgICBTZXJ2aWNlUG9pbnRNYW5hZ2VyLlNlY3VyaXR5UHJvdG9jb2wgPSAoU2VjdXJpdHlQcm90b2NvbFR5cGUpKDMwNzIgfCA3NjggfCAxOTIpOwogICAgICAgICAgICB9CiAgICAgICAgICAgIGNhdGNoCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIHRyeSB7IFNlcnZpY2VQb2ludE1hbmFnZXIuU2VjdXJpdHlQcm90b2NvbCA9IChTZWN1cml0eVByb3RvY29sVHlwZSkzMDcyOyB9IGNhdGNoIHsgfQogICAgICAgICAgICB9CiAgICAgICAgICAgIC8vIFR1cmJvIEhUVFAgc2V0dGluZ3M6IHJldXNlIGxpdmUgVExTIHNvY2tldHMsIHNraXAgRXhwZWN0OjEwMC1jb250aW51ZSBhbmQgTmFnbGUgZGVsYXlzCiAgICAgICAgICAgIHRyeQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBTZXJ2aWNlUG9pbnRNYW5hZ2VyLkRlZmF1bHRDb25uZWN0aW9uTGltaXQgPSAxNjsKICAgICAgICAgICAgICAgIFNlcnZpY2VQb2ludE1hbmFnZXIuRXhwZWN0MTAwQ29udGludWUgPSBmYWxzZTsKICAgICAgICAgICAgICAgIFNlcnZpY2VQb2ludE1hbmFnZXIuVXNlTmFnbGVBbGdvcml0aG0gPSBmYWxzZTsKICAgICAgICAgICAgICAgIFNlcnZpY2VQb2ludE1hbmFnZXIuTWF4U2VydmljZVBvaW50SWRsZVRpbWUgPSA2MDAwMDsKICAgICAgICAgICAgfQogICAgICAgICAgICBjYXRjaCB7IH0KICAgICAgICAgICAgSnNvbi5NYXhKc29uTGVuZ3RoID0gMjAgKiAxMDI0ICogMTAyNDsKICAgICAgICB9CgogICAgICAgIHByaXZhdGUgc3RhdGljIHZvaWQgQXBwbHlBdXRoSGVhZGVycyhIdHRwV2ViUmVxdWVzdCByZXEsIHN0cmluZyBkZXZpY2VJZCwgc3RyaW5nIGRldmljZVRva2VuKQogICAgICAgIHsKICAgICAgICAgICAgaWYgKCFzdHJpbmcuSXNOdWxsT3JFbXB0eShkZXZpY2VJZCkpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIHJlcS5IZWFkZXJzLkFkZCgieC1kZXZpY2UtaWQiLCBkZXZpY2VJZCk7CiAgICAgICAgICAgIH0KICAgICAgICAgICAgaWYgKCFzdHJpbmcuSXNOdWxsT3JFbXB0eShkZXZpY2VUb2tlbikpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIHJlcS5IZWFkZXJzLkFkZCgieC1kZXZpY2UtdG9rZW4iLCBkZXZpY2VUb2tlbik7CiAgICAgICAgICAgICAgICByZXEuSGVhZGVycy5BZGQoIkF1dGhvcml6YXRpb24iLCAiQmVhcmVyICIgKyBkZXZpY2VUb2tlbik7CiAgICAgICAgICAgIH0KICAgICAgICB9CgogICAgICAgIHB1YmxpYyBzdGF0aWMgRGljdGlvbmFyeTxzdHJpbmcsIG9iamVjdD4gUG9zdEpzb24oc3RyaW5nIHVybCwgb2JqZWN0IHBheWxvYWQsIHN0cmluZyBkZXZpY2VJZCwgc3RyaW5nIGRldmljZVRva2VuLCBvdXQgc3RyaW5nIGVycm9yTXNnKQogICAgICAgIHsKICAgICAgICAgICAgZXJyb3JNc2cgPSAiIjsKICAgICAgICAgICAgdHJ5CiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIHN0cmluZyBib2R5ID0gSnNvbi5TZXJpYWxpemUocGF5bG9hZCk7CiAgICAgICAgICAgICAgICBieXRlW10gYnl0ZXMgPSBFbmNvZGluZy5VVEY4LkdldEJ5dGVzKGJvZHkpOwogICAgICAgICAgICAgICAgSHR0cFdlYlJlcXVlc3QgcmVxID0gKEh0dHBXZWJSZXF1ZXN0KVdlYlJlcXVlc3QuQ3JlYXRlKHVybCk7CiAgICAgICAgICAgICAgICByZXEuTWV0aG9kID0gIlBPU1QiOwogICAgICAgICAgICAgICAgcmVxLkNvbnRlbnRUeXBlID0gImFwcGxpY2F0aW9uL2pzb247IGNoYXJzZXQ9dXRmLTgiOwogICAgICAgICAgICAgICAgcmVxLkNvbnRlbnRMZW5ndGggPSBieXRlcy5MZW5ndGg7CiAgICAgICAgICAgICAgICByZXEuS2VlcEFsaXZlID0gdHJ1ZTsKICAgICAgICAgICAgICAgIHJlcS5Qcm94eSA9IG51bGw7CiAgICAgICAgICAgICAgICByZXEuVGltZW91dCA9IDE1MDAwOwogICAgICAgICAgICAgICAgcmVxLlJlYWRXcml0ZVRpbWVvdXQgPSAxNTAwMDsKICAgICAgICAgICAgICAgIEFwcGx5QXV0aEhlYWRlcnMocmVxLCBkZXZpY2VJZCwgZGV2aWNlVG9rZW4pOwogICAgICAgICAgICAgICAgdXNpbmcgKFN0cmVhbSBzdCA9IHJlcS5HZXRSZXF1ZXN0U3RyZWFtKCkpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgc3QuV3JpdGUoYnl0ZXMsIDAsIGJ5dGVzLkxlbmd0aCk7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICB1c2luZyAoSHR0cFdlYlJlc3BvbnNlIHJlc3AgPSAoSHR0cFdlYlJlc3BvbnNlKXJlcS5HZXRSZXNwb25zZSgpKQogICAgICAgICAgICAgICAgdXNpbmcgKFN0cmVhbVJlYWRlciBzciA9IG5ldyBTdHJlYW1SZWFkZXIocmVzcC5HZXRSZXNwb25zZVN0cmVhbSgpLCBFbmNvZGluZy5VVEY4KSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBzdHJpbmcgdGV4dCA9IHNyLlJlYWRUb0VuZCgpOwogICAgICAgICAgICAgICAgICAgIHJldHVybiBKc29uLkRlc2VyaWFsaXplPERpY3Rpb25hcnk8c3RyaW5nLCBvYmplY3Q+Pih0ZXh0KTsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgfQogICAgICAgICAgICBjYXRjaCAoV2ViRXhjZXB0aW9uIHdleCkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgZXJyb3JNc2cgPSBFeHRyYWN0V2ViRXJyb3Iod2V4KTsKICAgICAgICAgICAgICAgIHJldHVybiBudWxsOwogICAgICAgICAgICB9CiAgICAgICAgICAgIGNhdGNoIChFeGNlcHRpb24gZXgpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGVycm9yTXNnID0gZXguTWVzc2FnZTsKICAgICAgICAgICAgICAgIHJldHVybiBudWxsOwogICAgICAgICAgICB9CiAgICAgICAgfQoKICAgICAgICBwdWJsaWMgc3RhdGljIERpY3Rpb25hcnk8c3RyaW5nLCBvYmplY3Q+IEdldEpzb24oc3RyaW5nIHVybCwgc3RyaW5nIGRldmljZUlkLCBzdHJpbmcgZGV2aWNlVG9rZW4sIG91dCBzdHJpbmcgZXJyb3JNc2cpCiAgICAgICAgewogICAgICAgICAgICBlcnJvck1zZyA9ICIiOwogICAgICAgICAgICB0cnkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgSHR0cFdlYlJlcXVlc3QgcmVxID0gKEh0dHBXZWJSZXF1ZXN0KVdlYlJlcXVlc3QuQ3JlYXRlKHVybCk7CiAgICAgICAgICAgICAgICByZXEuTWV0aG9kID0gIkdFVCI7CiAgICAgICAgICAgICAgICByZXEuS2VlcEFsaXZlID0gdHJ1ZTsKICAgICAgICAgICAgICAgIHJlcS5Qcm94eSA9IG51bGw7CiAgICAgICAgICAgICAgICByZXEuVGltZW91dCA9IDEwMDAwOwogICAgICAgICAgICAgICAgcmVxLlJlYWRXcml0ZVRpbWVvdXQgPSAxMDAwMDsKICAgICAgICAgICAgICAgIEFwcGx5QXV0aEhlYWRlcnMocmVxLCBkZXZpY2VJZCwgZGV2aWNlVG9rZW4pOwogICAgICAgICAgICAgICAgdXNpbmcgKEh0dHBXZWJSZXNwb25zZSByZXNwID0gKEh0dHBXZWJSZXNwb25zZSlyZXEuR2V0UmVzcG9uc2UoKSkKICAgICAgICAgICAgICAgIHVzaW5nIChTdHJlYW1SZWFkZXIgc3IgPSBuZXcgU3RyZWFtUmVhZGVyKHJlc3AuR2V0UmVzcG9uc2VTdHJlYW0oKSwgRW5jb2RpbmcuVVRGOCkpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgc3RyaW5nIHRleHQgPSBzci5SZWFkVG9FbmQoKTsKICAgICAgICAgICAgICAgICAgICByZXR1cm4gSnNvbi5EZXNlcmlhbGl6ZTxEaWN0aW9uYXJ5PHN0cmluZywgb2JqZWN0Pj4odGV4dCk7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgIH0KICAgICAgICAgICAgY2F0Y2ggKFdlYkV4Y2VwdGlvbiB3ZXgpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGVycm9yTXNnID0gRXh0cmFjdFdlYkVycm9yKHdleCk7CiAgICAgICAgICAgICAgICByZXR1cm4gbnVsbDsKICAgICAgICAgICAgfQogICAgICAgICAgICBjYXRjaCAoRXhjZXB0aW9uIGV4KQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBlcnJvck1zZyA9IGV4Lk1lc3NhZ2U7CiAgICAgICAgICAgICAgICByZXR1cm4gbnVsbDsKICAgICAgICAgICAgfQogICAgICAgIH0KCiAgICAgICAgcHVibGljIHN0YXRpYyBzdHJpbmcgRG93bmxvYWRGaWxlKHN0cmluZyB1cmwsIHN0cmluZyBvdXRQYXRoLCBzdHJpbmcgZGV2aWNlSWQsIHN0cmluZyBkZXZpY2VUb2tlbikKICAgICAgICB7CiAgICAgICAgICAgIEh0dHBXZWJSZXF1ZXN0IHJlcSA9IChIdHRwV2ViUmVxdWVzdClXZWJSZXF1ZXN0LkNyZWF0ZSh1cmwpOwogICAgICAgICAgICByZXEuTWV0aG9kID0gIkdFVCI7CiAgICAgICAgICAgIHJlcS5LZWVwQWxpdmUgPSB0cnVlOwogICAgICAgICAgICByZXEuUHJveHkgPSBudWxsOwogICAgICAgICAgICByZXEuVGltZW91dCA9IDQ1MDAwOwogICAgICAgICAgICByZXEuUmVhZFdyaXRlVGltZW91dCA9IDQ1MDAwOwogICAgICAgICAgICBBcHBseUF1dGhIZWFkZXJzKHJlcSwgZGV2aWNlSWQsIGRldmljZVRva2VuKTsKICAgICAgICAgICAgdXNpbmcgKEh0dHBXZWJSZXNwb25zZSByZXNwID0gKEh0dHBXZWJSZXNwb25zZSlyZXEuR2V0UmVzcG9uc2UoKSkKICAgICAgICAgICAgdXNpbmcgKFN0cmVhbSBpbnB1dCA9IHJlc3AuR2V0UmVzcG9uc2VTdHJlYW0oKSkKICAgICAgICAgICAgdXNpbmcgKEZpbGVTdHJlYW0gb3V0cHV0ID0gbmV3IEZpbGVTdHJlYW0ob3V0UGF0aCwgRmlsZU1vZGUuQ3JlYXRlLCBGaWxlQWNjZXNzLldyaXRlLCBGaWxlU2hhcmUuTm9uZSwgNjU1MzYpKQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBieXRlW10gYnVmID0gbmV3IGJ5dGVbNjU1MzZdOwogICAgICAgICAgICAgICAgaW50IG47CiAgICAgICAgICAgICAgICB3aGlsZSAoKG4gPSBpbnB1dC5SZWFkKGJ1ZiwgMCwgYnVmLkxlbmd0aCkpID4gMCkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBvdXRwdXQuV3JpdGUoYnVmLCAwLCBuKTsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgfQogICAgICAgICAgICByZXR1cm4gb3V0UGF0aDsKICAgICAgICB9CgogICAgICAgIHByaXZhdGUgc3RhdGljIHN0cmluZyBFeHRyYWN0V2ViRXJyb3IoV2ViRXhjZXB0aW9uIHdleCkKICAgICAgICB7CiAgICAgICAgICAgIHRyeQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBpZiAod2V4LlJlc3BvbnNlICE9IG51bGwpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgdXNpbmcgKFN0cmVhbVJlYWRlciBzciA9IG5ldyBTdHJlYW1SZWFkZXIod2V4LlJlc3BvbnNlLkdldFJlc3BvbnNlU3RyZWFtKCksIEVuY29kaW5nLlVURjgpKQogICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgc3RyaW5nIHRleHQgPSBzci5SZWFkVG9FbmQoKTsKICAgICAgICAgICAgICAgICAgICAgICAgdHJ5CiAgICAgICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgICAgIERpY3Rpb25hcnk8c3RyaW5nLCBvYmplY3Q+IG9iaiA9IEpzb24uRGVzZXJpYWxpemU8RGljdGlvbmFyeTxzdHJpbmcsIG9iamVjdD4+KHRleHQpOwogICAgICAgICAgICAgICAgICAgICAgICAgICAgaWYgKG9iaiAhPSBudWxsICYmIG9iai5Db250YWluc0tleSgiZXJyb3IiKSAmJiBvYmpbImVycm9yIl0gIT0gbnVsbCkKICAgICAgICAgICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICByZXR1cm4gQ29udmVydC5Ub1N0cmluZyhvYmpbImVycm9yIl0pOwogICAgICAgICAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICAgICAgICAgIGNhdGNoIHsgfQogICAgICAgICAgICAgICAgICAgICAgICBpZiAoIXN0cmluZy5Jc051bGxPckVtcHR5KHRleHQpKSByZXR1cm4gdGV4dDsKICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgIH0KICAgICAgICAgICAgY2F0Y2ggeyB9CiAgICAgICAgICAgIHJldHVybiB3ZXguTWVzc2FnZTsKICAgICAgICB9CiAgICB9CgogICAgcHVibGljIGNsYXNzIFBhaXJpbmdGb3JtIDogRm9ybQogICAgewogICAgICAgIHByaXZhdGUgVGV4dEJveCB0eHRTZXJ2ZXI7CiAgICAgICAgcHJpdmF0ZSBUZXh0Qm94IHR4dENvZGU7CiAgICAgICAgcHJpdmF0ZSBMYWJlbCBsYmxFcnJvcjsKICAgICAgICBwcml2YXRlIEJ1dHRvbiBidG5Db25uZWN0OwogICAgICAgIHB1YmxpYyBBZ2VudENvbmZpZyBSZXN1bHRDb25maWc7CgogICAgICAgIHB1YmxpYyBQYWlyaW5nRm9ybShBZ2VudENvbmZpZyBpbml0aWFsKQogICAgICAgIHsKICAgICAgICAgICAgVGV4dCA9ICJNdWRyb24gUHJpbnQgQWdlbnQiOwogICAgICAgICAgICBGb3JtQm9yZGVyU3R5bGUgPSBGb3JtQm9yZGVyU3R5bGUuRml4ZWREaWFsb2c7CiAgICAgICAgICAgIE1heGltaXplQm94ID0gZmFsc2U7CiAgICAgICAgICAgIE1pbmltaXplQm94ID0gZmFsc2U7CiAgICAgICAgICAgIFN0YXJ0UG9zaXRpb24gPSBGb3JtU3RhcnRQb3NpdGlvbi5DZW50ZXJTY3JlZW47CiAgICAgICAgICAgIENsaWVudFNpemUgPSBuZXcgU2l6ZSg0MzAsIDI2MCk7CiAgICAgICAgICAgIEJhY2tDb2xvciA9IENvbG9yLldoaXRlOwogICAgICAgICAgICBGb250ID0gbmV3IEZvbnQoIlNlZ29lIFVJIiwgOS41ZiwgRm9udFN0eWxlLlJlZ3VsYXIpOwogICAgICAgICAgICB0cnkgeyBJY29uID0gSWNvbkhlbHBlci5DcmVhdGVUcmF5SWNvbih0cnVlKTsgfSBjYXRjaCB7IH0KCiAgICAgICAgICAgIExhYmVsIGxibFRpdGxlID0gbmV3IExhYmVsKCk7CiAgICAgICAgICAgIGxibFRpdGxlLlRleHQgPSAiQ29ubmVjdCBDb21wdXRlciB0byBNdWRyb24iOwogICAgICAgICAgICBsYmxUaXRsZS5Gb250ID0gbmV3IEZvbnQoIlNlZ29lIFVJIiwgMTNmLCBGb250U3R5bGUuQm9sZCk7CiAgICAgICAgICAgIGxibFRpdGxlLkZvcmVDb2xvciA9IENvbG9yLkZyb21BcmdiKDM3LCA5OSwgMjM1KTsKICAgICAgICAgICAgbGJsVGl0bGUuTG9jYXRpb24gPSBuZXcgUG9pbnQoMjQsIDE4KTsKICAgICAgICAgICAgbGJsVGl0bGUuU2l6ZSA9IG5ldyBTaXplKDM4MCwgMjgpOwogICAgICAgICAgICBDb250cm9scy5BZGQobGJsVGl0bGUpOwoKICAgICAgICAgICAgTGFiZWwgbGJsU3ViID0gbmV3IExhYmVsKCk7CiAgICAgICAgICAgIGxibFN1Yi5UZXh0ID0gIk9uZS10aW1lIHNldHVwLiBBZnRlciBjb25uZWN0aW5nLCBpdCBydW5zIGF1dG9tYXRpY2FsbHkgb24gc3RhcnR1cC4iOwogICAgICAgICAgICBsYmxTdWIuRm9udCA9IG5ldyBGb250KCJTZWdvZSBVSSIsIDguNWYsIEZvbnRTdHlsZS5SZWd1bGFyKTsKICAgICAgICAgICAgbGJsU3ViLkZvcmVDb2xvciA9IENvbG9yLkZyb21BcmdiKDEwMCwgMTE2LCAxMzkpOwogICAgICAgICAgICBsYmxTdWIuTG9jYXRpb24gPSBuZXcgUG9pbnQoMjUsIDQ2KTsKICAgICAgICAgICAgbGJsU3ViLlNpemUgPSBuZXcgU2l6ZSgzODAsIDE4KTsKICAgICAgICAgICAgQ29udHJvbHMuQWRkKGxibFN1Yik7CgogICAgICAgICAgICBMYWJlbCBsYmxTZXJ2ZXIgPSBuZXcgTGFiZWwoKTsKICAgICAgICAgICAgbGJsU2VydmVyLlRleHQgPSAiU2VydmVyIFVSTDoiOwogICAgICAgICAgICBsYmxTZXJ2ZXIuTG9jYXRpb24gPSBuZXcgUG9pbnQoMjQsIDc2KTsKICAgICAgICAgICAgbGJsU2VydmVyLlNpemUgPSBuZXcgU2l6ZSgzODAsIDE4KTsKICAgICAgICAgICAgQ29udHJvbHMuQWRkKGxibFNlcnZlcik7CgogICAgICAgICAgICB0eHRTZXJ2ZXIgPSBuZXcgVGV4dEJveCgpOwogICAgICAgICAgICB0eHRTZXJ2ZXIuVGV4dCA9IHN0cmluZy5Jc051bGxPckVtcHR5KGluaXRpYWwuc2VydmVyVXJsKSA/ICJodHRwczovL25leHRzdHVkaW8tYWxwaGEudmVyY2VsLmFwcCIgOiBpbml0aWFsLnNlcnZlclVybDsKICAgICAgICAgICAgdHh0U2VydmVyLkxvY2F0aW9uID0gbmV3IFBvaW50KDI0LCA5Nik7CiAgICAgICAgICAgIHR4dFNlcnZlci5TaXplID0gbmV3IFNpemUoMzgyLCAyNik7CiAgICAgICAgICAgIENvbnRyb2xzLkFkZCh0eHRTZXJ2ZXIpOwoKICAgICAgICAgICAgTGFiZWwgbGJsQ29kZSA9IG5ldyBMYWJlbCgpOwogICAgICAgICAgICBsYmxDb2RlLlRleHQgPSAiNi1EaWdpdCBQYWlyaW5nIENvZGUgKERldmljZXMgLT4gKyBDb25uZWN0IENvbXB1dGVyKToiOwogICAgICAgICAgICBsYmxDb2RlLkxvY2F0aW9uID0gbmV3IFBvaW50KDI0LCAxMzApOwogICAgICAgICAgICBsYmxDb2RlLlNpemUgPSBuZXcgU2l6ZSgzODAsIDE4KTsKICAgICAgICAgICAgQ29udHJvbHMuQWRkKGxibENvZGUpOwoKICAgICAgICAgICAgdHh0Q29kZSA9IG5ldyBUZXh0Qm94KCk7CiAgICAgICAgICAgIHR4dENvZGUuVGV4dCA9IGluaXRpYWwucGFpcmluZ0NvZGUgPz8gIiI7CiAgICAgICAgICAgIHR4dENvZGUuRm9udCA9IG5ldyBGb250KCJDb25zb2xhcyIsIDEzZiwgRm9udFN0eWxlLkJvbGQpOwogICAgICAgICAgICB0eHRDb2RlLlRleHRBbGlnbiA9IEhvcml6b250YWxBbGlnbm1lbnQuQ2VudGVyOwogICAgICAgICAgICB0eHRDb2RlLk1heExlbmd0aCA9IDg7CiAgICAgICAgICAgIHR4dENvZGUuTG9jYXRpb24gPSBuZXcgUG9pbnQoMjQsIDE1MCk7CiAgICAgICAgICAgIHR4dENvZGUuU2l6ZSA9IG5ldyBTaXplKDM4MiwgMzApOwogICAgICAgICAgICBDb250cm9scy5BZGQodHh0Q29kZSk7CgogICAgICAgICAgICBsYmxFcnJvciA9IG5ldyBMYWJlbCgpOwogICAgICAgICAgICBsYmxFcnJvci5UZXh0ID0gIiI7CiAgICAgICAgICAgIGxibEVycm9yLkZvcmVDb2xvciA9IENvbG9yLkZyb21BcmdiKDIyMCwgMzgsIDM4KTsKICAgICAgICAgICAgbGJsRXJyb3IuRm9udCA9IG5ldyBGb250KCJTZWdvZSBVSSIsIDguNWYsIEZvbnRTdHlsZS5SZWd1bGFyKTsKICAgICAgICAgICAgbGJsRXJyb3IuTG9jYXRpb24gPSBuZXcgUG9pbnQoMjQsIDE4NCk7CiAgICAgICAgICAgIGxibEVycm9yLlNpemUgPSBuZXcgU2l6ZSgzODIsIDIwKTsKICAgICAgICAgICAgQ29udHJvbHMuQWRkKGxibEVycm9yKTsKCiAgICAgICAgICAgIGJ0bkNvbm5lY3QgPSBuZXcgQnV0dG9uKCk7CiAgICAgICAgICAgIGJ0bkNvbm5lY3QuVGV4dCA9ICJDb25uZWN0IEFnZW50IjsKICAgICAgICAgICAgYnRuQ29ubmVjdC5CYWNrQ29sb3IgPSBDb2xvci5Gcm9tQXJnYigzNywgOTksIDIzNSk7CiAgICAgICAgICAgIGJ0bkNvbm5lY3QuRm9yZUNvbG9yID0gQ29sb3IuV2hpdGU7CiAgICAgICAgICAgIGJ0bkNvbm5lY3QuRmxhdFN0eWxlID0gRmxhdFN0eWxlLkZsYXQ7CiAgICAgICAgICAgIGJ0bkNvbm5lY3QuRmxhdEFwcGVhcmFuY2UuQm9yZGVyU2l6ZSA9IDA7CiAgICAgICAgICAgIGJ0bkNvbm5lY3QuRm9udCA9IG5ldyBGb250KCJTZWdvZSBVSSIsIDkuNWYsIEZvbnRTdHlsZS5Cb2xkKTsKICAgICAgICAgICAgYnRuQ29ubmVjdC5Mb2NhdGlvbiA9IG5ldyBQb2ludCgyNCwgMjA4KTsKICAgICAgICAgICAgYnRuQ29ubmVjdC5TaXplID0gbmV3IFNpemUoMTkwLCAzNik7CiAgICAgICAgICAgIGJ0bkNvbm5lY3QuQ2xpY2sgKz0gT25Db25uZWN0Q2xpY2s7CiAgICAgICAgICAgIENvbnRyb2xzLkFkZChidG5Db25uZWN0KTsKCiAgICAgICAgICAgIEJ1dHRvbiBidG5DYW5jZWwgPSBuZXcgQnV0dG9uKCk7CiAgICAgICAgICAgIGJ0bkNhbmNlbC5UZXh0ID0gIkNhbmNlbCI7CiAgICAgICAgICAgIGJ0bkNhbmNlbC5GbGF0U3R5bGUgPSBGbGF0U3R5bGUuRmxhdDsKICAgICAgICAgICAgYnRuQ2FuY2VsLkxvY2F0aW9uID0gbmV3IFBvaW50KDIyNiwgMjA4KTsKICAgICAgICAgICAgYnRuQ2FuY2VsLlNpemUgPSBuZXcgU2l6ZSgxODAsIDM2KTsKICAgICAgICAgICAgYnRuQ2FuY2VsLkNsaWNrICs9IGRlbGVnYXRlIHsgRGlhbG9nUmVzdWx0ID0gRGlhbG9nUmVzdWx0LkNhbmNlbDsgQ2xvc2UoKTsgfTsKICAgICAgICAgICAgQ29udHJvbHMuQWRkKGJ0bkNhbmNlbCk7CgogICAgICAgICAgICBBY2NlcHRCdXR0b24gPSBidG5Db25uZWN0OwogICAgICAgICAgICBDYW5jZWxCdXR0b24gPSBidG5DYW5jZWw7CiAgICAgICAgICAgIFJlc3VsdENvbmZpZyA9IGluaXRpYWw7CiAgICAgICAgfQoKICAgICAgICBwcml2YXRlIHZvaWQgT25Db25uZWN0Q2xpY2sob2JqZWN0IHNlbmRlciwgRXZlbnRBcmdzIGUpCiAgICAgICAgewogICAgICAgICAgICBzdHJpbmcgc2VydmVyID0gdHh0U2VydmVyLlRleHQuVHJpbSgpLlRyaW1FbmQoJy8nKTsKICAgICAgICAgICAgc3RyaW5nIGNvZGUgPSB0eHRDb2RlLlRleHQuVHJpbSgpLlJlcGxhY2UoIiAiLCAiIikuUmVwbGFjZSgiLSIsICIiKTsKICAgICAgICAgICAgaWYgKHN0cmluZy5Jc051bGxPckVtcHR5KHNlcnZlcikgfHwgIXNlcnZlci5TdGFydHNXaXRoKCJodHRwIiwgU3RyaW5nQ29tcGFyaXNvbi5PcmRpbmFsSWdub3JlQ2FzZSkpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGxibEVycm9yLlRleHQgPSAiUGxlYXNlIGVudGVyIGEgdmFsaWQgU2VydmVyIFVSTCAoaHR0cHM6Ly8uLi4pLiI7CiAgICAgICAgICAgICAgICByZXR1cm47CiAgICAgICAgICAgIH0KICAgICAgICAgICAgaWYgKGNvZGUuTGVuZ3RoICE9IDYpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGxibEVycm9yLlRleHQgPSAiUGxlYXNlIGVudGVyIHRoZSA2LWRpZ2l0IHBhaXJpbmcgY29kZS4iOwogICAgICAgICAgICAgICAgcmV0dXJuOwogICAgICAgICAgICB9CgogICAgICAgICAgICBidG5Db25uZWN0LkVuYWJsZWQgPSBmYWxzZTsKICAgICAgICAgICAgYnRuQ29ubmVjdC5UZXh0ID0gIkNvbm5lY3RpbmcuLi4iOwogICAgICAgICAgICBsYmxFcnJvci5UZXh0ID0gIiI7CiAgICAgICAgICAgIEFwcGxpY2F0aW9uLkRvRXZlbnRzKCk7CgogICAgICAgICAgICBEaWN0aW9uYXJ5PHN0cmluZywgb2JqZWN0PiBwYXlsb2FkID0gbmV3IERpY3Rpb25hcnk8c3RyaW5nLCBvYmplY3Q+KCk7CiAgICAgICAgICAgIHBheWxvYWRbImNvZGUiXSA9IGNvZGU7CiAgICAgICAgICAgIHBheWxvYWRbImRldmljZU5hbWUiXSA9IEVudmlyb25tZW50Lk1hY2hpbmVOYW1lOwogICAgICAgICAgICBwYXlsb2FkWyJwbGF0Zm9ybSJdID0gIldpbmRvd3MiOwogICAgICAgICAgICBwYXlsb2FkWyJhZ2VudFZlcnNpb24iXSA9ICIyLjAiOwogICAgICAgICAgICBwYXlsb2FkWyJwcmludGVycyJdID0gUHJpbnRlckhlbHBlci5HZXRJbnN0YWxsZWRQcmludGVycygpOwoKICAgICAgICAgICAgc3RyaW5nIGVycjsKICAgICAgICAgICAgRGljdGlvbmFyeTxzdHJpbmcsIG9iamVjdD4gcmVzcCA9IE11ZHJvbkFwaS5Qb3N0SnNvbihzZXJ2ZXIgKyAiL2FwaS9tdWRyb24vYWdlbnQvcGFpciIsIHBheWxvYWQsICIiLCAiIiwgb3V0IGVycik7CiAgICAgICAgICAgIGlmIChyZXNwICE9IG51bGwgJiYgcmVzcC5Db250YWluc0tleSgiZGV2aWNlVG9rZW4iKSAmJiByZXNwLkNvbnRhaW5zS2V5KCJkZXZpY2VJZCIpKQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBSZXN1bHRDb25maWcuc2VydmVyVXJsID0gc2VydmVyOwogICAgICAgICAgICAgICAgUmVzdWx0Q29uZmlnLmRldmljZUlkID0gQ29udmVydC5Ub1N0cmluZyhyZXNwWyJkZXZpY2VJZCJdKTsKICAgICAgICAgICAgICAgIFJlc3VsdENvbmZpZy5kZXZpY2VUb2tlbiA9IENvbnZlcnQuVG9TdHJpbmcocmVzcFsiZGV2aWNlVG9rZW4iXSk7CiAgICAgICAgICAgICAgICBSZXN1bHRDb25maWcucGFpcmluZ0NvZGUgPSAiIjsKICAgICAgICAgICAgICAgIGlmIChyZXNwLkNvbnRhaW5zS2V5KCJzaG9wTmFtZSIpICYmIHJlc3BbInNob3BOYW1lIl0gIT0gbnVsbCkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBSZXN1bHRDb25maWcuc2hvcE5hbWUgPSBDb252ZXJ0LlRvU3RyaW5nKHJlc3BbInNob3BOYW1lIl0pOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgQ29uZmlnU3RvcmUuU2F2ZShSZXN1bHRDb25maWcpOwogICAgICAgICAgICAgICAgU3lzdGVtSW50ZWdyYXRpb24uUmVnaXN0ZXJQZXJtYW5lbnRJbnN0YWxsKCk7CiAgICAgICAgICAgICAgICBEaWFsb2dSZXN1bHQgPSBEaWFsb2dSZXN1bHQuT0s7CiAgICAgICAgICAgICAgICBDbG9zZSgpOwogICAgICAgICAgICB9CiAgICAgICAgICAgIGVsc2UKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgYnRuQ29ubmVjdC5FbmFibGVkID0gdHJ1ZTsKICAgICAgICAgICAgICAgIGJ0bkNvbm5lY3QuVGV4dCA9ICJDb25uZWN0IEFnZW50IjsKICAgICAgICAgICAgICAgIGxibEVycm9yLlRleHQgPSBzdHJpbmcuSXNOdWxsT3JFbXB0eShlcnIpID8gIkNvbm5lY3Rpb24gZmFpbGVkLiBDaGVjayBjb2RlICYgaW50ZXJuZXQuIiA6IGVycjsKICAgICAgICAgICAgfQogICAgICAgIH0KICAgIH0KCiAgICBwdWJsaWMgY2xhc3MgU3RhdHVzRm9ybSA6IEZvcm0KICAgIHsKICAgICAgICBwcml2YXRlIExhYmVsIGxibFN0YXR1czsKICAgICAgICBwcml2YXRlIExhYmVsIGxibFByaW50ZXJzOwogICAgICAgIHByaXZhdGUgQnV0dG9uIGJ0blBhdXNlOwogICAgICAgIHByaXZhdGUgQWdlbnRDb250ZXh0IGN0eDsKCiAgICAgICAgcHVibGljIFN0YXR1c0Zvcm0oQWdlbnRDb250ZXh0IGNvbnRleHQpCiAgICAgICAgewogICAgICAgICAgICBjdHggPSBjb250ZXh0OwogICAgICAgICAgICBUZXh0ID0gIk11ZHJvbiBQcmludCBBZ2VudCI7CiAgICAgICAgICAgIEZvcm1Cb3JkZXJTdHlsZSA9IEZvcm1Cb3JkZXJTdHlsZS5GaXhlZERpYWxvZzsKICAgICAgICAgICAgTWF4aW1pemVCb3ggPSBmYWxzZTsKICAgICAgICAgICAgTWluaW1pemVCb3ggPSBmYWxzZTsKICAgICAgICAgICAgU3RhcnRQb3NpdGlvbiA9IEZvcm1TdGFydFBvc2l0aW9uLkNlbnRlclNjcmVlbjsKICAgICAgICAgICAgQ2xpZW50U2l6ZSA9IG5ldyBTaXplKDQyMCwgMjkwKTsKICAgICAgICAgICAgQmFja0NvbG9yID0gQ29sb3IuV2hpdGU7CiAgICAgICAgICAgIEZvbnQgPSBuZXcgRm9udCgiU2Vnb2UgVUkiLCA5LjVmLCBGb250U3R5bGUuUmVndWxhcik7CiAgICAgICAgICAgIHRyeSB7IEljb24gPSBJY29uSGVscGVyLkNyZWF0ZVRyYXlJY29uKHRydWUpOyB9IGNhdGNoIHsgfQoKICAgICAgICAgICAgUGljdHVyZUJveCBwYiA9IG5ldyBQaWN0dXJlQm94KCk7CiAgICAgICAgICAgIHBiLkltYWdlID0gSWNvbkhlbHBlci5EcmF3UHJpbnRlckJpdG1hcCg0OCwgdHJ1ZSwgY3R4LklzQ29ubmVjdGVkICYmICFjdHguQ29uZmlnLmF1dG9QcmludFBhdXNlZCk7CiAgICAgICAgICAgIHBiLkxvY2F0aW9uID0gbmV3IFBvaW50KDIwLCAxOCk7CiAgICAgICAgICAgIHBiLlNpemUgPSBuZXcgU2l6ZSg0OCwgNDgpOwogICAgICAgICAgICBwYi5TaXplTW9kZSA9IFBpY3R1cmVCb3hTaXplTW9kZS5TdHJldGNoSW1hZ2U7CiAgICAgICAgICAgIENvbnRyb2xzLkFkZChwYik7CgogICAgICAgICAgICBMYWJlbCBsYmxUaXRsZSA9IG5ldyBMYWJlbCgpOwogICAgICAgICAgICBsYmxUaXRsZS5UZXh0ID0gIk11ZHJvbiBQcmludCBBZ2VudCI7CiAgICAgICAgICAgIGxibFRpdGxlLkZvbnQgPSBuZXcgRm9udCgiU2Vnb2UgVUkiLCAxM2YsIEZvbnRTdHlsZS5Cb2xkKTsKICAgICAgICAgICAgbGJsVGl0bGUuRm9yZUNvbG9yID0gQ29sb3IuRnJvbUFyZ2IoMTUsIDIzLCA0Mik7CiAgICAgICAgICAgIGxibFRpdGxlLkxvY2F0aW9uID0gbmV3IFBvaW50KDc4LCAxOCk7CiAgICAgICAgICAgIGxibFRpdGxlLlNpemUgPSBuZXcgU2l6ZSgzMjAsIDI2KTsKICAgICAgICAgICAgQ29udHJvbHMuQWRkKGxibFRpdGxlKTsKCiAgICAgICAgICAgIGxibFN0YXR1cyA9IG5ldyBMYWJlbCgpOwogICAgICAgICAgICBsYmxTdGF0dXMuTG9jYXRpb24gPSBuZXcgUG9pbnQoNzgsIDQ0KTsKICAgICAgICAgICAgbGJsU3RhdHVzLlNpemUgPSBuZXcgU2l6ZSgzMjAsIDIwKTsKICAgICAgICAgICAgQ29udHJvbHMuQWRkKGxibFN0YXR1cyk7CgogICAgICAgICAgICBMYWJlbCBsYmxJbmZvID0gbmV3IExhYmVsKCk7CiAgICAgICAgICAgIGxibEluZm8uVGV4dCA9ICJQQzogIiArIEVudmlyb25tZW50Lk1hY2hpbmVOYW1lICsgIlxyXG5BdXRvLVN0YXJ0IChUYXNrIE1hbmFnZXIpOiAiICsgKFN5c3RlbUludGVncmF0aW9uLklzQXV0b1N0YXJ0UmVnaXN0ZXJlZCgpID8gIkVuYWJsZWQiIDogIk5vdCBSZWdpc3RlcmVkIikgKyAiXHJcblNlcnZlcjogIiArIGN0eC5Db25maWcuc2VydmVyVXJsOwogICAgICAgICAgICBsYmxJbmZvLkZvcmVDb2xvciA9IENvbG9yLkZyb21BcmdiKDcxLCA4NSwgMTA1KTsKICAgICAgICAgICAgbGJsSW5mby5Gb250ID0gbmV3IEZvbnQoIlNlZ29lIFVJIiwgOC41ZiwgRm9udFN0eWxlLlJlZ3VsYXIpOwogICAgICAgICAgICBsYmxJbmZvLkxvY2F0aW9uID0gbmV3IFBvaW50KDI0LCA4Mik7CiAgICAgICAgICAgIGxibEluZm8uU2l6ZSA9IG5ldyBTaXplKDM3MiwgNTApOwogICAgICAgICAgICBDb250cm9scy5BZGQobGJsSW5mbyk7CgogICAgICAgICAgICBMYWJlbCBsYmxQckhlYWRlciA9IG5ldyBMYWJlbCgpOwogICAgICAgICAgICBsYmxQckhlYWRlci5UZXh0ID0gIkRldGVjdGVkIFByaW50ZXJzOiI7CiAgICAgICAgICAgIGxibFBySGVhZGVyLkZvbnQgPSBuZXcgRm9udCgiU2Vnb2UgVUkiLCA5ZiwgRm9udFN0eWxlLkJvbGQpOwogICAgICAgICAgICBsYmxQckhlYWRlci5Mb2NhdGlvbiA9IG5ldyBQb2ludCgyNCwgMTM4KTsKICAgICAgICAgICAgbGJsUHJIZWFkZXIuU2l6ZSA9IG5ldyBTaXplKDM3MiwgMTgpOwogICAgICAgICAgICBDb250cm9scy5BZGQobGJsUHJIZWFkZXIpOwoKICAgICAgICAgICAgbGJsUHJpbnRlcnMgPSBuZXcgTGFiZWwoKTsKICAgICAgICAgICAgbGJsUHJpbnRlcnMuTG9jYXRpb24gPSBuZXcgUG9pbnQoMjQsIDE1OCk7CiAgICAgICAgICAgIGxibFByaW50ZXJzLlNpemUgPSBuZXcgU2l6ZSgzNzIsIDYyKTsKICAgICAgICAgICAgbGJsUHJpbnRlcnMuRm9yZUNvbG9yID0gQ29sb3IuRnJvbUFyZ2IoMzAsIDQxLCA1OSk7CiAgICAgICAgICAgIGxibFByaW50ZXJzLkZvbnQgPSBuZXcgRm9udCgiU2Vnb2UgVUkiLCA4LjVmLCBGb250U3R5bGUuUmVndWxhcik7CiAgICAgICAgICAgIENvbnRyb2xzLkFkZChsYmxQcmludGVycyk7CgogICAgICAgICAgICBCdXR0b24gYnRuRGFzaCA9IG5ldyBCdXR0b24oKTsKICAgICAgICAgICAgYnRuRGFzaC5UZXh0ID0gIk9wZW4gRGFzaGJvYXJkIjsKICAgICAgICAgICAgYnRuRGFzaC5CYWNrQ29sb3IgPSBDb2xvci5Gcm9tQXJnYigzNywgOTksIDIzNSk7CiAgICAgICAgICAgIGJ0bkRhc2guRm9yZUNvbG9yID0gQ29sb3IuV2hpdGU7CiAgICAgICAgICAgIGJ0bkRhc2guRmxhdFN0eWxlID0gRmxhdFN0eWxlLkZsYXQ7CiAgICAgICAgICAgIGJ0bkRhc2guRmxhdEFwcGVhcmFuY2UuQm9yZGVyU2l6ZSA9IDA7CiAgICAgICAgICAgIGJ0bkRhc2guTG9jYXRpb24gPSBuZXcgUG9pbnQoMjQsIDIzMik7CiAgICAgICAgICAgIGJ0bkRhc2guU2l6ZSA9IG5ldyBTaXplKDEyNSwgMzYpOwogICAgICAgICAgICBidG5EYXNoLkNsaWNrICs9IGRlbGVnYXRlIHsgY3R4Lk9wZW5EYXNoYm9hcmQoKTsgfTsKICAgICAgICAgICAgQ29udHJvbHMuQWRkKGJ0bkRhc2gpOwoKICAgICAgICAgICAgYnRuUGF1c2UgPSBuZXcgQnV0dG9uKCk7CiAgICAgICAgICAgIGJ0blBhdXNlLkZsYXRTdHlsZSA9IEZsYXRTdHlsZS5GbGF0OwogICAgICAgICAgICBidG5QYXVzZS5Mb2NhdGlvbiA9IG5ldyBQb2ludCgxNTgsIDIzMik7CiAgICAgICAgICAgIGJ0blBhdXNlLlNpemUgPSBuZXcgU2l6ZSgxMjUsIDM2KTsKICAgICAgICAgICAgYnRuUGF1c2UuQ2xpY2sgKz0gZGVsZWdhdGUgeyBjdHguVG9nZ2xlUGF1c2UoKTsgUmVmcmVzaFN0YXRlKCk7IH07CiAgICAgICAgICAgIENvbnRyb2xzLkFkZChidG5QYXVzZSk7CgogICAgICAgICAgICBCdXR0b24gYnRuSGlkZSA9IG5ldyBCdXR0b24oKTsKICAgICAgICAgICAgYnRuSGlkZS5UZXh0ID0gIkhpZGUgdG8gVHJheSI7CiAgICAgICAgICAgIGJ0bkhpZGUuRmxhdFN0eWxlID0gRmxhdFN0eWxlLkZsYXQ7CiAgICAgICAgICAgIGJ0bkhpZGUuTG9jYXRpb24gPSBuZXcgUG9pbnQoMjkyLCAyMzIpOwogICAgICAgICAgICBidG5IaWRlLlNpemUgPSBuZXcgU2l6ZSgxMDQsIDM2KTsKICAgICAgICAgICAgYnRuSGlkZS5DbGljayArPSBkZWxlZ2F0ZSB7IENsb3NlKCk7IH07CiAgICAgICAgICAgIENvbnRyb2xzLkFkZChidG5IaWRlKTsKCiAgICAgICAgICAgIFJlZnJlc2hTdGF0ZSgpOwogICAgICAgIH0KCiAgICAgICAgcHVibGljIHZvaWQgUmVmcmVzaFN0YXRlKCkKICAgICAgICB7CiAgICAgICAgICAgIGlmIChjdHguQ29uZmlnLmF1dG9QcmludFBhdXNlZCkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgbGJsU3RhdHVzLlRleHQgPSAiUGF1c2VkIChBdXRvLXByaW50IHRlbXBvcmFyaWx5IG9mZikiOwogICAgICAgICAgICAgICAgbGJsU3RhdHVzLkZvcmVDb2xvciA9IENvbG9yLkZyb21BcmdiKDIxNywgMTE5LCA2KTsKICAgICAgICAgICAgICAgIGJ0blBhdXNlLlRleHQgPSAiUmVzdW1lIFByaW50IjsKICAgICAgICAgICAgfQogICAgICAgICAgICBlbHNlIGlmIChjdHguSXNDb25uZWN0ZWQpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGxibFN0YXR1cy5UZXh0ID0gIkNvbm5lY3RlZCAmIFJ1bm5pbmcgaW4gQmFja2dyb3VuZCI7CiAgICAgICAgICAgICAgICBsYmxTdGF0dXMuRm9yZUNvbG9yID0gQ29sb3IuRnJvbUFyZ2IoNSwgMTUwLCAxMDUpOwogICAgICAgICAgICAgICAgYnRuUGF1c2UuVGV4dCA9ICJQYXVzZSBQcmludCI7CiAgICAgICAgICAgIH0KICAgICAgICAgICAgZWxzZQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBsYmxTdGF0dXMuVGV4dCA9ICJSZWNvbm5lY3RpbmcgdG8gc2VydmVyLi4uIjsKICAgICAgICAgICAgICAgIGxibFN0YXR1cy5Gb3JlQ29sb3IgPSBDb2xvci5Gcm9tQXJnYigyMTcsIDExOSwgNik7CiAgICAgICAgICAgICAgICBidG5QYXVzZS5UZXh0ID0gIlBhdXNlIFByaW50IjsKICAgICAgICAgICAgfQoKICAgICAgICAgICAgTGlzdDxQcmludGVyRW50cnk+IHByaW50ZXJzID0gUHJpbnRlckhlbHBlci5HZXRJbnN0YWxsZWRQcmludGVycygpOwogICAgICAgICAgICBpZiAocHJpbnRlcnMuQ291bnQgPT0gMCkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgbGJsUHJpbnRlcnMuVGV4dCA9ICJObyBwcmludGVycyBmb3VuZC4iOwogICAgICAgICAgICB9CiAgICAgICAgICAgIGVsc2UKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgU3RyaW5nQnVpbGRlciBzYiA9IG5ldyBTdHJpbmdCdWlsZGVyKCk7CiAgICAgICAgICAgICAgICBpbnQgc2hvd24gPSAwOwogICAgICAgICAgICAgICAgZm9yZWFjaCAoUHJpbnRlckVudHJ5IHAgaW4gcHJpbnRlcnMpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgaWYgKHNob3duID49IDQpIGJyZWFrOwogICAgICAgICAgICAgICAgICAgIHNiLkFwcGVuZExpbmUoIuKAoiAiICsgcC5uYW1lICsgIiBbIiArIHAuc3RhdHVzICsgIl0iKTsKICAgICAgICAgICAgICAgICAgICBzaG93bisrOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgbGJsUHJpbnRlcnMuVGV4dCA9IHNiLlRvU3RyaW5nKCk7CiAgICAgICAgICAgIH0KICAgICAgICB9CiAgICB9CgogICAgcHVibGljIGNsYXNzIEFnZW50Q29udGV4dCA6IEFwcGxpY2F0aW9uQ29udGV4dAogICAgewogICAgICAgIHB1YmxpYyBBZ2VudENvbmZpZyBDb25maWc7CiAgICAgICAgcHVibGljIGJvb2wgSXNDb25uZWN0ZWQ7CgogICAgICAgIHByaXZhdGUgTm90aWZ5SWNvbiB0cmF5OwogICAgICAgIHByaXZhdGUgSWNvbiBvbmxpbmVJY29uOwogICAgICAgIHByaXZhdGUgSWNvbiBvZmZsaW5lSWNvbjsKICAgICAgICBwcml2YXRlIFRvb2xTdHJpcE1lbnVJdGVtIHN0YXR1c0l0ZW07CiAgICAgICAgcHJpdmF0ZSBUb29sU3RyaXBNZW51SXRlbSBwYXVzZUl0ZW07CiAgICAgICAgcHJpdmF0ZSBUaHJlYWQgd29ya2VyVGhyZWFkOwogICAgICAgIHByaXZhdGUgdm9sYXRpbGUgYm9vbCBzdG9wUmVxdWVzdGVkOwogICAgICAgIHByaXZhdGUgYm9vbCBpc1NpbGVudExhdW5jaDsKICAgICAgICBwcml2YXRlIFN5bmNocm9uaXphdGlvbkNvbnRleHQgdWlDb250ZXh0OwoKICAgICAgICBwdWJsaWMgQWdlbnRDb250ZXh0KGJvb2wgc2lsZW50KQogICAgICAgIHsKICAgICAgICAgICAgaXNTaWxlbnRMYXVuY2ggPSBzaWxlbnQ7CiAgICAgICAgICAgIHVpQ29udGV4dCA9IFN5bmNocm9uaXphdGlvbkNvbnRleHQuQ3VycmVudDsKICAgICAgICAgICAgQ29uZmlnID0gQ29uZmlnU3RvcmUuTG9hZCgpOwoKICAgICAgICAgICAgLy8gQWx3YXlzIGVuc3VyZSBwZXJtYW5lbnQgaW5zdGFsbCAmIGF1dG8tc3RhcnQgb24gZXZlcnkgbGF1bmNoCiAgICAgICAgICAgIFN5c3RlbUludGVncmF0aW9uLlJlZ2lzdGVyUGVybWFuZW50SW5zdGFsbCgpOwoKICAgICAgICAgICAgb25saW5lSWNvbiA9IEljb25IZWxwZXIuQ3JlYXRlVHJheUljb24odHJ1ZSk7CiAgICAgICAgICAgIG9mZmxpbmVJY29uID0gSWNvbkhlbHBlci5DcmVhdGVUcmF5SWNvbihmYWxzZSk7CgogICAgICAgICAgICB0cmF5ID0gbmV3IE5vdGlmeUljb24oKTsKICAgICAgICAgICAgdHJheS5JY29uID0gb2ZmbGluZUljb247CiAgICAgICAgICAgIHRyYXkuVGV4dCA9ICJNdWRyb24gUHJpbnQgQWdlbnQiOwogICAgICAgICAgICB0cmF5LlZpc2libGUgPSB0cnVlOwogICAgICAgICAgICB0cmF5LkRvdWJsZUNsaWNrICs9IGRlbGVnYXRlIHsgU2hvd1N0YXR1c1dpbmRvdygpOyB9OwoKICAgICAgICAgICAgQ29udGV4dE1lbnVTdHJpcCBtZW51ID0gbmV3IENvbnRleHRNZW51U3RyaXAoKTsKICAgICAgICAgICAgc3RhdHVzSXRlbSA9IG5ldyBUb29sU3RyaXBNZW51SXRlbSgiU3RhcnRpbmcgTXVkcm9uLi4uIik7CiAgICAgICAgICAgIHN0YXR1c0l0ZW0uRW5hYmxlZCA9IGZhbHNlOwogICAgICAgICAgICBtZW51Lkl0ZW1zLkFkZChzdGF0dXNJdGVtKTsKICAgICAgICAgICAgbWVudS5JdGVtcy5BZGQobmV3IFRvb2xTdHJpcFNlcGFyYXRvcigpKTsKCiAgICAgICAgICAgIG1lbnUuSXRlbXMuQWRkKCJPcGVuIFN0YXR1cyBXaW5kb3ciLCBudWxsLCBkZWxlZ2F0ZSB7IFNob3dTdGF0dXNXaW5kb3coKTsgfSk7CiAgICAgICAgICAgIG1lbnUuSXRlbXMuQWRkKCJPcGVuIE11ZHJvbiBEYXNoYm9hcmQiLCBudWxsLCBkZWxlZ2F0ZSB7IE9wZW5EYXNoYm9hcmQoKTsgfSk7CgogICAgICAgICAgICBwYXVzZUl0ZW0gPSBuZXcgVG9vbFN0cmlwTWVudUl0ZW0oIlBhdXNlIEF1dG8tUHJpbnQiLCBudWxsLCBkZWxlZ2F0ZSB7IFRvZ2dsZVBhdXNlKCk7IH0pOwogICAgICAgICAgICBtZW51Lkl0ZW1zLkFkZChwYXVzZUl0ZW0pOwoKICAgICAgICAgICAgbWVudS5JdGVtcy5BZGQoIlJlcGFpciBBdXRvLVN0YXJ0IiwgbnVsbCwgZGVsZWdhdGUKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgU3lzdGVtSW50ZWdyYXRpb24uUmVnaXN0ZXJQZXJtYW5lbnRJbnN0YWxsKCk7CiAgICAgICAgICAgICAgICB0cmF5LlNob3dCYWxsb29uVGlwKDI1MDAsICJNdWRyb24gUHJpbnQgQWdlbnQiLCAiQXV0by1zdGFydCAmIGRlc2t0b3Agc2hvcnRjdXQgcmVwYWlyZWQuIiwgVG9vbFRpcEljb24uSW5mbyk7CiAgICAgICAgICAgIH0pOwoKICAgICAgICAgICAgbWVudS5JdGVtcy5BZGQobmV3IFRvb2xTdHJpcFNlcGFyYXRvcigpKTsKICAgICAgICAgICAgbWVudS5JdGVtcy5BZGQoIlVucGFpciAvIEVudGVyIE5ldyBDb2RlIiwgbnVsbCwgZGVsZWdhdGUgeyBSZXBhaXJlRmxvdygpOyB9KTsKICAgICAgICAgICAgbWVudS5JdGVtcy5BZGQoIkV4aXQgQWdlbnQiLCBudWxsLCBkZWxlZ2F0ZSB7IEV4aXRBZ2VudCgpOyB9KTsKICAgICAgICAgICAgdHJheS5Db250ZXh0TWVudVN0cmlwID0gbWVudTsKCiAgICAgICAgICAgIGlmIChzdHJpbmcuSXNOdWxsT3JFbXB0eShDb25maWcuZGV2aWNlVG9rZW4pKQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAvLyBGaXJzdCB0aW1lIHNldHVwOiBzaG93IHBhaXJpbmcgd2luZG93CiAgICAgICAgICAgICAgICBpZiAoIVByb21wdEZvclBhaXJpbmcoKSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICB0cmF5LlZpc2libGUgPSBmYWxzZTsKICAgICAgICAgICAgICAgICAgICBFbnZpcm9ubWVudC5FeGl0KDApOwogICAgICAgICAgICAgICAgICAgIHJldHVybjsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgfQoKICAgICAgICAgICAgU3RhcnRXb3JrZXIoKTsKCiAgICAgICAgICAgIGlmICghaXNTaWxlbnRMYXVuY2gpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIHRyYXkuU2hvd0JhbGxvb25UaXAoMzAwMCwgIk11ZHJvbiBQcmludCBBZ2VudCIsICJDb25uZWN0ZWQgJiBydW5uaW5nIGluIGJhY2tncm91bmQhIEl0IHdpbGwgYXV0by1zdGFydCB3aGVuZXZlciBXaW5kb3dzIHR1cm5zIG9uLiIsIFRvb2xUaXBJY29uLkluZm8pOwogICAgICAgICAgICB9CiAgICAgICAgfQoKICAgICAgICBwcml2YXRlIGJvb2wgUHJvbXB0Rm9yUGFpcmluZygpCiAgICAgICAgewogICAgICAgICAgICB1c2luZyAoUGFpcmluZ0Zvcm0gZm9ybSA9IG5ldyBQYWlyaW5nRm9ybShDb25maWcpKQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBEaWFsb2dSZXN1bHQgZHIgPSBmb3JtLlNob3dEaWFsb2coKTsKICAgICAgICAgICAgICAgIGlmIChkciA9PSBEaWFsb2dSZXN1bHQuT0spCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgQ29uZmlnID0gZm9ybS5SZXN1bHRDb25maWc7CiAgICAgICAgICAgICAgICAgICAgVXBkYXRlVHJheSh0cnVlKTsKICAgICAgICAgICAgICAgICAgICByZXR1cm4gdHJ1ZTsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgfQogICAgICAgICAgICByZXR1cm4gZmFsc2U7CiAgICAgICAgfQoKICAgICAgICBwcml2YXRlIHZvaWQgUmVwYWlyZUZsb3coKQogICAgICAgIHsKICAgICAgICAgICAgc3RvcFJlcXVlc3RlZCA9IHRydWU7CiAgICAgICAgICAgIEFnZW50Q29uZmlnIG5leHQgPSBDb25maWdTdG9yZS5Mb2FkKCk7CiAgICAgICAgICAgIG5leHQuZGV2aWNlSWQgPSAiIjsKICAgICAgICAgICAgbmV4dC5kZXZpY2VUb2tlbiA9ICIiOwogICAgICAgICAgICB1c2luZyAoUGFpcmluZ0Zvcm0gZm9ybSA9IG5ldyBQYWlyaW5nRm9ybShuZXh0KSkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgaWYgKGZvcm0uU2hvd0RpYWxvZygpID09IERpYWxvZ1Jlc3VsdC5PSykKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBDb25maWcgPSBmb3JtLlJlc3VsdENvbmZpZzsKICAgICAgICAgICAgICAgICAgICBzdG9wUmVxdWVzdGVkID0gZmFsc2U7CiAgICAgICAgICAgICAgICAgICAgU3RhcnRXb3JrZXIoKTsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIGVsc2UKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBzdG9wUmVxdWVzdGVkID0gZmFsc2U7CiAgICAgICAgICAgICAgICAgICAgU3RhcnRXb3JrZXIoKTsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgfQogICAgICAgIH0KCiAgICAgICAgcHVibGljIHZvaWQgT3BlbkRhc2hib2FyZCgpCiAgICAgICAgewogICAgICAgICAgICB0cnkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgc3RyaW5nIHVybCA9IHN0cmluZy5Jc051bGxPckVtcHR5KENvbmZpZy5zZXJ2ZXJVcmwpID8gImh0dHBzOi8vbmV4dHN0dWRpby1hbHBoYS52ZXJjZWwuYXBwIiA6IENvbmZpZy5zZXJ2ZXJVcmw7CiAgICAgICAgICAgICAgICBQcm9jZXNzLlN0YXJ0KHVybCk7CiAgICAgICAgICAgIH0KICAgICAgICAgICAgY2F0Y2ggeyB9CiAgICAgICAgfQoKICAgICAgICBwdWJsaWMgdm9pZCBUb2dnbGVQYXVzZSgpCiAgICAgICAgewogICAgICAgICAgICBDb25maWcuYXV0b1ByaW50UGF1c2VkID0gIUNvbmZpZy5hdXRvUHJpbnRQYXVzZWQ7CiAgICAgICAgICAgIENvbmZpZ1N0b3JlLlNhdmUoQ29uZmlnKTsKICAgICAgICAgICAgcGF1c2VJdGVtLlRleHQgPSBDb25maWcuYXV0b1ByaW50UGF1c2VkID8gIlJlc3VtZSBBdXRvLVByaW50IiA6ICJQYXVzZSBBdXRvLVByaW50IjsKICAgICAgICAgICAgVXBkYXRlVHJheShJc0Nvbm5lY3RlZCk7CiAgICAgICAgfQoKICAgICAgICBwcml2YXRlIHZvaWQgU2hvd1N0YXR1c1dpbmRvdygpCiAgICAgICAgewogICAgICAgICAgICB1c2luZyAoU3RhdHVzRm9ybSBzZiA9IG5ldyBTdGF0dXNGb3JtKHRoaXMpKQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBzZi5TaG93RGlhbG9nKCk7CiAgICAgICAgICAgIH0KICAgICAgICB9CgogICAgICAgIHByaXZhdGUgdm9pZCBVcGRhdGVUcmF5KGJvb2wgY29ubmVjdGVkKQogICAgICAgIHsKICAgICAgICAgICAgSXNDb25uZWN0ZWQgPSBjb25uZWN0ZWQ7CiAgICAgICAgICAgIGlmICh1aUNvbnRleHQgIT0gbnVsbCAmJiBTeW5jaHJvbml6YXRpb25Db250ZXh0LkN1cnJlbnQgIT0gdWlDb250ZXh0KQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICB1aUNvbnRleHQuUG9zdChkZWxlZ2F0ZSB7IEFwcGx5VHJheVN0YXRlKGNvbm5lY3RlZCk7IH0sIG51bGwpOwogICAgICAgICAgICAgICAgcmV0dXJuOwogICAgICAgICAgICB9CiAgICAgICAgICAgIEFwcGx5VHJheVN0YXRlKGNvbm5lY3RlZCk7CiAgICAgICAgfQoKICAgICAgICBwcml2YXRlIHZvaWQgQXBwbHlUcmF5U3RhdGUoYm9vbCBjb25uZWN0ZWQpCiAgICAgICAgewogICAgICAgICAgICBib29sIHNob3dHcmVlbiA9IGNvbm5lY3RlZCAmJiAhQ29uZmlnLmF1dG9QcmludFBhdXNlZDsKICAgICAgICAgICAgdHJ5CiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIHRyYXkuSWNvbiA9IHNob3dHcmVlbiA/IG9ubGluZUljb24gOiBvZmZsaW5lSWNvbjsKICAgICAgICAgICAgICAgIGlmIChDb25maWcuYXV0b1ByaW50UGF1c2VkKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIHN0YXR1c0l0ZW0uVGV4dCA9ICJQYXVzZWQgKEF1dG8tUHJpbnQgT2ZmKSI7CiAgICAgICAgICAgICAgICAgICAgdHJheS5UZXh0ID0gIk11ZHJvbiBQcmludCBBZ2VudCAoUGF1c2VkKSI7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICBlbHNlIGlmIChjb25uZWN0ZWQpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgc3RhdHVzSXRlbS5UZXh0ID0gIkNvbm5lY3RlZCAtICIgKyBFbnZpcm9ubWVudC5NYWNoaW5lTmFtZTsKICAgICAgICAgICAgICAgICAgICB0cmF5LlRleHQgPSAiTXVkcm9uIFByaW50IEFnZW50IChPbmxpbmUpIjsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIGVsc2UKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBzdGF0dXNJdGVtLlRleHQgPSAiUmVjb25uZWN0aW5nLi4uIjsKICAgICAgICAgICAgICAgICAgICB0cmF5LlRleHQgPSAiTXVkcm9uIFByaW50IEFnZW50IChPZmZsaW5lKSI7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgIH0KICAgICAgICAgICAgY2F0Y2ggeyB9CiAgICAgICAgfQoKICAgICAgICBwcml2YXRlIHJlYWRvbmx5IG9iamVjdCBwcmludExvY2sgPSBuZXcgb2JqZWN0KCk7CiAgICAgICAgcHJpdmF0ZSByZWFkb25seSBEaWN0aW9uYXJ5PHN0cmluZywgYm9vbD4gYWN0aXZlT3JkZXJJZHMgPSBuZXcgRGljdGlvbmFyeTxzdHJpbmcsIGJvb2w+KCk7CiAgICAgICAgcHJpdmF0ZSByZWFkb25seSBEaWN0aW9uYXJ5PHN0cmluZywgRGF0ZVRpbWU+IGZhaWxlZENvb2xkb3duVW50aWwgPSBuZXcgRGljdGlvbmFyeTxzdHJpbmcsIERhdGVUaW1lPigpOwogICAgICAgIHByaXZhdGUgVGhyZWFkIGhlYXJ0YmVhdFRocmVhZDsKCiAgICAgICAgcHJpdmF0ZSB2b2lkIFN0YXJ0V29ya2VyKCkKICAgICAgICB7CiAgICAgICAgICAgIHN0b3BSZXF1ZXN0ZWQgPSBmYWxzZTsKICAgICAgICAgICAgVGhyZWFkIHBkZldhcm0gPSBuZXcgVGhyZWFkKG5ldyBUaHJlYWRTdGFydChkZWxlZ2F0ZSB7IHRyeSB7IFByaW50ZXJIZWxwZXIuRW5zdXJlU3VtYXRyYVBkZigpOyB9IGNhdGNoIHsgfSB9KSk7CiAgICAgICAgICAgIHBkZldhcm0uSXNCYWNrZ3JvdW5kID0gdHJ1ZTsKICAgICAgICAgICAgcGRmV2FybS5TdGFydCgpOwoKICAgICAgICAgICAgaWYgKGhlYXJ0YmVhdFRocmVhZCA9PSBudWxsIHx8ICFoZWFydGJlYXRUaHJlYWQuSXNBbGl2ZSkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgaGVhcnRiZWF0VGhyZWFkID0gbmV3IFRocmVhZChuZXcgVGhyZWFkU3RhcnQoSGVhcnRiZWF0TG9vcCkpOwogICAgICAgICAgICAgICAgaGVhcnRiZWF0VGhyZWFkLklzQmFja2dyb3VuZCA9IHRydWU7CiAgICAgICAgICAgICAgICBoZWFydGJlYXRUaHJlYWQuU3RhcnQoKTsKICAgICAgICAgICAgfQoKICAgICAgICAgICAgaWYgKHdvcmtlclRocmVhZCAhPSBudWxsICYmIHdvcmtlclRocmVhZC5Jc0FsaXZlKSByZXR1cm47CiAgICAgICAgICAgIHdvcmtlclRocmVhZCA9IG5ldyBUaHJlYWQobmV3IFRocmVhZFN0YXJ0KFdvcmtlckxvb3ApKTsKICAgICAgICAgICAgd29ya2VyVGhyZWFkLklzQmFja2dyb3VuZCA9IHRydWU7CiAgICAgICAgICAgIHdvcmtlclRocmVhZC5TdGFydCgpOwogICAgICAgIH0KCiAgICAgICAgLy8gSW5zdGFudCBwcmludGVyIHN0YXR1cyB3YXRjaGVyICsgcXVvdGEtZnJpZW5kbHkga2VlcC1hbGl2ZSBoZWFydGJlYXQKICAgICAgICBwcml2YXRlIHZvaWQgSGVhcnRiZWF0TG9vcCgpCiAgICAgICAgewogICAgICAgICAgICBzdHJpbmcgbGFzdFNpZ25hdHVyZSA9ICIiOwogICAgICAgICAgICBEYXRlVGltZSBsYXN0U2VudFV0YyA9IERhdGVUaW1lLk1pblZhbHVlOwogICAgICAgICAgICB3aGlsZSAoIXN0b3BSZXF1ZXN0ZWQpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIHRyeQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIGlmIChzdHJpbmcuSXNOdWxsT3JFbXB0eShDb25maWcuZGV2aWNlVG9rZW4pKQogICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgVGhyZWFkLlNsZWVwKDE1MDApOwogICAgICAgICAgICAgICAgICAgICAgICBjb250aW51ZTsKICAgICAgICAgICAgICAgICAgICB9CgogICAgICAgICAgICAgICAgICAgIExpc3Q8UHJpbnRlckVudHJ5PiBwcmludGVycyA9IFByaW50ZXJIZWxwZXIuR2V0SW5zdGFsbGVkUHJpbnRlcnMoKTsKICAgICAgICAgICAgICAgICAgICBTdHJpbmdCdWlsZGVyIHNpZ1NiID0gbmV3IFN0cmluZ0J1aWxkZXIoKTsKICAgICAgICAgICAgICAgICAgICBmb3JlYWNoIChQcmludGVyRW50cnkgcGUgaW4gcHJpbnRlcnMpCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICBzaWdTYi5BcHBlbmQocGUubmFtZSkuQXBwZW5kKCc6JykuQXBwZW5kKHBlLnN0YXR1cykuQXBwZW5kKCd8Jyk7CiAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgICAgIHN0cmluZyBzaWduYXR1cmUgPSBzaWdTYi5Ub1N0cmluZygpOwogICAgICAgICAgICAgICAgICAgIGJvb2wgc3RhdHVzQ2hhbmdlZCA9ICFzdHJpbmcuRXF1YWxzKHNpZ25hdHVyZSwgbGFzdFNpZ25hdHVyZSwgU3RyaW5nQ29tcGFyaXNvbi5PcmRpbmFsKTsKICAgICAgICAgICAgICAgICAgICBib29sIGtlZXBBbGl2ZUR1ZSA9IChEYXRlVGltZS5VdGNOb3cgLSBsYXN0U2VudFV0YykuVG90YWxTZWNvbmRzID49IDI1OwoKICAgICAgICAgICAgICAgICAgICBpZiAoc3RhdHVzQ2hhbmdlZCB8fCBrZWVwQWxpdmVEdWUpCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICBEaWN0aW9uYXJ5PHN0cmluZywgb2JqZWN0PiBoYiA9IG5ldyBEaWN0aW9uYXJ5PHN0cmluZywgb2JqZWN0PigpOwogICAgICAgICAgICAgICAgICAgICAgICBoYlsiZGV2aWNlSWQiXSA9IENvbmZpZy5kZXZpY2VJZDsKICAgICAgICAgICAgICAgICAgICAgICAgaGJbImFnZW50VmVyc2lvbiJdID0gIjIuMyI7CiAgICAgICAgICAgICAgICAgICAgICAgIGhiWyJwcmludGVycyJdID0gcHJpbnRlcnM7CgogICAgICAgICAgICAgICAgICAgICAgICBzdHJpbmcgZXJyOwogICAgICAgICAgICAgICAgICAgICAgICBEaWN0aW9uYXJ5PHN0cmluZywgb2JqZWN0PiByZXNwID0gTXVkcm9uQXBpLlBvc3RKc29uKAogICAgICAgICAgICAgICAgICAgICAgICAgICAgQ29uZmlnLnNlcnZlclVybC5UcmltRW5kKCcvJykgKyAiL2FwaS9tdWRyb24vYWdlbnQvaGVhcnRiZWF0IiwKICAgICAgICAgICAgICAgICAgICAgICAgICAgIGhiLAogICAgICAgICAgICAgICAgICAgICAgICAgICAgQ29uZmlnLmRldmljZUlkLAogICAgICAgICAgICAgICAgICAgICAgICAgICAgQ29uZmlnLmRldmljZVRva2VuLAogICAgICAgICAgICAgICAgICAgICAgICAgICAgb3V0IGVycgogICAgICAgICAgICAgICAgICAgICAgICApOwogICAgICAgICAgICAgICAgICAgICAgICBib29sIG9rID0gcmVzcCAhPSBudWxsOwogICAgICAgICAgICAgICAgICAgICAgICBVcGRhdGVUcmF5KG9rKTsKICAgICAgICAgICAgICAgICAgICAgICAgaWYgKG9rKQogICAgICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICBsYXN0U2lnbmF0dXJlID0gc2lnbmF0dXJlOwogICAgICAgICAgICAgICAgICAgICAgICAgICAgbGFzdFNlbnRVdGMgPSBEYXRlVGltZS5VdGNOb3c7CiAgICAgICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICBjYXRjaAogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIFVwZGF0ZVRyYXkoZmFsc2UpOwogICAgICAgICAgICAgICAgfQoKICAgICAgICAgICAgICAgIC8vIENoZWNrIGhhcmR3YXJlIHByaW50ZXIgc3RhdHVzIGxvY2FsbHkgZXZlcnkgMnMgKDAgbmV0d29yayBjYWxscywgMCBGaXJlYmFzZSByZWFkcyEpCiAgICAgICAgICAgICAgICBmb3IgKGludCBpID0gMDsgaSA8IDIgJiYgIXN0b3BSZXF1ZXN0ZWQ7IGkrKykKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBUaHJlYWQuU2xlZXAoMTAwMCk7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgIH0KICAgICAgICB9CgogICAgICAgIC8vIEZhc3QgJiBxdW90YS1zYWZlIGpvYiBwb2xsZXI6IDE1MDBtcyBpZGxlIGludGVydmFsLCAwbXMgaW1tZWRpYXRlIHJlLXBvbGwgd2hlbiBqb2JzIGFyZSBhY3RpdmUuCiAgICAgICAgcHJpdmF0ZSB2b2lkIFdvcmtlckxvb3AoKQogICAgICAgIHsKICAgICAgICAgICAgd2hpbGUgKCFzdG9wUmVxdWVzdGVkKQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBpbnQgbmV4dFNsZWVwTXMgPSAxNTAwOwogICAgICAgICAgICAgICAgdHJ5CiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgaWYgKHN0cmluZy5Jc051bGxPckVtcHR5KENvbmZpZy5kZXZpY2VUb2tlbikgfHwgQ29uZmlnLmF1dG9QcmludFBhdXNlZCkKICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgIFRocmVhZC5TbGVlcCgxNTAwKTsKICAgICAgICAgICAgICAgICAgICAgICAgY29udGludWU7CiAgICAgICAgICAgICAgICAgICAgfQoKICAgICAgICAgICAgICAgICAgICBib29sIGhhZEpvYnMgPSBQb2xsQW5kUHJpbnRKb2JzKCk7CiAgICAgICAgICAgICAgICAgICAgaWYgKGhhZEpvYnMpIG5leHRTbGVlcE1zID0gMDsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIGNhdGNoCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgbmV4dFNsZWVwTXMgPSAyMDAwOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgaWYgKG5leHRTbGVlcE1zID4gMCkgVGhyZWFkLlNsZWVwKG5leHRTbGVlcE1zKTsKICAgICAgICAgICAgfQogICAgICAgIH0KCiAgICAgICAgcHJpdmF0ZSBib29sIFBvbGxBbmRQcmludEpvYnMoKQogICAgICAgIHsKICAgICAgICAgICAgc3RyaW5nIGVycjsKICAgICAgICAgICAgc3RyaW5nIHVybCA9IENvbmZpZy5zZXJ2ZXJVcmwuVHJpbUVuZCgnLycpICsgIi9hcGkvbXVkcm9uL2FnZW50L2pvYnM/ZGV2aWNlSWQ9IiArIFVyaS5Fc2NhcGVEYXRhU3RyaW5nKENvbmZpZy5kZXZpY2VJZCk7CiAgICAgICAgICAgIERpY3Rpb25hcnk8c3RyaW5nLCBvYmplY3Q+IHJlc3AgPSBNdWRyb25BcGkuR2V0SnNvbih1cmwsIENvbmZpZy5kZXZpY2VJZCwgQ29uZmlnLmRldmljZVRva2VuLCBvdXQgZXJyKTsKICAgICAgICAgICAgaWYgKHJlc3AgPT0gbnVsbCB8fCAhcmVzcC5Db250YWluc0tleSgiam9icyIpKSByZXR1cm4gZmFsc2U7CgogICAgICAgICAgICBVcGRhdGVUcmF5KHRydWUpOwogICAgICAgICAgICBvYmplY3Qgam9ic09iaiA9IHJlc3BbImpvYnMiXTsKICAgICAgICAgICAgU3lzdGVtLkNvbGxlY3Rpb25zLkFycmF5TGlzdCBhcnIgPSBqb2JzT2JqIGFzIFN5c3RlbS5Db2xsZWN0aW9ucy5BcnJheUxpc3Q7CiAgICAgICAgICAgIGlmIChhcnIgPT0gbnVsbCB8fCBhcnIuQ291bnQgPT0gMCkgcmV0dXJuIGZhbHNlOwoKICAgICAgICAgICAgYm9vbCBkaXNwYXRjaGVkQW55ID0gZmFsc2U7CiAgICAgICAgICAgIGZvcmVhY2ggKG9iamVjdCBpdGVtIGluIGFycikKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgRGljdGlvbmFyeTxzdHJpbmcsIG9iamVjdD4gam9iID0gaXRlbSBhcyBEaWN0aW9uYXJ5PHN0cmluZywgb2JqZWN0PjsKICAgICAgICAgICAgICAgIGlmIChqb2IgPT0gbnVsbCkgY29udGludWU7CiAgICAgICAgICAgICAgICBzdHJpbmcgb3JkZXJJZCA9IEdldFN0cmluZyhqb2IsICJpZCIpOwogICAgICAgICAgICAgICAgaWYgKHN0cmluZy5Jc051bGxPckVtcHR5KG9yZGVySWQpKSBjb250aW51ZTsKCiAgICAgICAgICAgICAgICBsb2NrIChhY3RpdmVPcmRlcklkcykKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBpZiAoYWN0aXZlT3JkZXJJZHMuQ29udGFpbnNLZXkob3JkZXJJZCkpIGNvbnRpbnVlOwogICAgICAgICAgICAgICAgICAgIGlmIChmYWlsZWRDb29sZG93blVudGlsLkNvbnRhaW5zS2V5KG9yZGVySWQpICYmIGZhaWxlZENvb2xkb3duVW50aWxbb3JkZXJJZF0gPiBEYXRlVGltZS5VdGNOb3cpIGNvbnRpbnVlOwogICAgICAgICAgICAgICAgICAgIGFjdGl2ZU9yZGVySWRzW29yZGVySWRdID0gdHJ1ZTsKICAgICAgICAgICAgICAgIH0KCiAgICAgICAgICAgICAgICBkaXNwYXRjaGVkQW55ID0gdHJ1ZTsKICAgICAgICAgICAgICAgIHN0cmluZyBmaWxlTmFtZSA9IEdldFN0cmluZyhqb2IsICJmaWxlTmFtZSIpOwogICAgICAgICAgICAgICAgaWYgKHN0cmluZy5Jc051bGxPckVtcHR5KGZpbGVOYW1lKSkgZmlsZU5hbWUgPSAibXVkcm9uLWpvYi5wZGYiOwogICAgICAgICAgICAgICAgc3RyaW5nIHNhZmVOYW1lID0gUGF0aC5HZXRGaWxlTmFtZShmaWxlTmFtZSk7CiAgICAgICAgICAgICAgICBzdHJpbmcgcmF3RXh0ID0gKFBhdGguR2V0RXh0ZW5zaW9uKHNhZmVOYW1lKSA/PyAiIikuVG9Mb3dlckludmFyaWFudCgpOwogICAgICAgICAgICAgICAgaWYgKHJhd0V4dCAhPSAiLnBkZiIgJiYgcmF3RXh0ICE9ICIuanBnIiAmJiByYXdFeHQgIT0gIi5qcGVnIiAmJiByYXdFeHQgIT0gIi5wbmciICYmIHJhd0V4dCAhPSAiLmJtcCIgJiYgcmF3RXh0ICE9ICIuZ2lmIikKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICByYXdFeHQgPSAiLnBkZiI7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICAvLyBBbHdheXMgdXNlIGNsZWFuIEFTQ0lJIHRlbXAgZmlsZW5hbWUgc28gJ34nLCBzcGFjZXMsIG9yIEJlbmdhbGkgY2hhcnMgbmV2ZXIgYnJlYWsgU3VtYXRyYVBERiBDTEkKICAgICAgICAgICAgICAgIHN0cmluZyBjbGVhbk9yZGVyS2V5ID0gU3lzdGVtLlRleHQuUmVndWxhckV4cHJlc3Npb25zLlJlZ2V4LlJlcGxhY2Uob3JkZXJJZCwgQCJbXmEtekEtWjAtOV8tXSIsICIiKTsKICAgICAgICAgICAgICAgIGlmIChzdHJpbmcuSXNOdWxsT3JFbXB0eShjbGVhbk9yZGVyS2V5KSkgY2xlYW5PcmRlcktleSA9IEd1aWQuTmV3R3VpZCgpLlRvU3RyaW5nKCJOIik7CiAgICAgICAgICAgICAgICBzdHJpbmcgdGVtcEZpbGUgPSBQYXRoLkNvbWJpbmUoUGF0aC5HZXRUZW1wUGF0aCgpLCAibXVkcm9uLSIgKyBjbGVhbk9yZGVyS2V5ICsgcmF3RXh0KTsKCiAgICAgICAgICAgICAgICBzdHJpbmcgcHJpbnRlck5hbWUgPSBHZXRTdHJpbmcoam9iLCAiYXNzaWduZWRQcmludGVyTmFtZSIpOwogICAgICAgICAgICAgICAgaWYgKHN0cmluZy5Jc051bGxPckVtcHR5KHByaW50ZXJOYW1lKSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBwcmludGVyTmFtZSA9IEdldFN0cmluZyhqb2IsICJwcmludGVyTmFtZSIpOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgaWYgKHN0cmluZy5Jc051bGxPckVtcHR5KHByaW50ZXJOYW1lKSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICB0cnkgeyBwcmludGVyTmFtZSA9IChuZXcgUHJpbnRlclNldHRpbmdzKCkpLlByaW50ZXJOYW1lOyB9IGNhdGNoIHsgcHJpbnRlck5hbWUgPSAiIjsgfQogICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgaW50IGNvcGllcyA9IEdldEludChqb2IsICJjb3BpZXMiLCAxKTsKICAgICAgICAgICAgICAgIGludCBwYWdlQ291bnQgPSBHZXRJbnQoam9iLCAicGFnZUNvdW50IiwgMSk7CiAgICAgICAgICAgICAgICBib29sIGlzQ29sb3IgPSBzdHJpbmcuRXF1YWxzKEdldFN0cmluZyhqb2IsICJjb2xvck1vZGUiKSwgImNvbG9yIiwgU3RyaW5nQ29tcGFyaXNvbi5PcmRpbmFsSWdub3JlQ2FzZSk7CiAgICAgICAgICAgICAgICBib29sIGlzRHVwbGV4ID0gc3RyaW5nLkVxdWFscyhHZXRTdHJpbmcoam9iLCAic2lkZU1vZGUiKSwgImRvdWJsZSIsIFN0cmluZ0NvbXBhcmlzb24uT3JkaW5hbElnbm9yZUNhc2UpOwogICAgICAgICAgICAgICAgc3RyaW5nIHBhcGVyU2l6ZSA9IEdldFN0cmluZyhqb2IsICJwYXBlclNpemUiKTsKCiAgICAgICAgICAgICAgICAvLyBEb3dubG9hZCBpbW1lZGlhdGVseSwgcHJpbnQgc2VyaWFsaXplZCB2aWEgcHJpbnRMb2NrLCByZXBvcnQgL2NvbXBsZXRlIHdpdGhvdXQgc3RhbGxpbmcgbmV4dCBwb2xsIQogICAgICAgICAgICAgICAgc3RyaW5nIGNhcHR1cmVPcmRlcklkID0gb3JkZXJJZDsKICAgICAgICAgICAgICAgIHN0cmluZyBjYXB0dXJlU2FmZU5hbWUgPSBzYWZlTmFtZTsKICAgICAgICAgICAgICAgIHN0cmluZyBjYXB0dXJlVGVtcEZpbGUgPSB0ZW1wRmlsZTsKICAgICAgICAgICAgICAgIHN0cmluZyBjYXB0dXJlUHJpbnRlciA9IHByaW50ZXJOYW1lOwogICAgICAgICAgICAgICAgaW50IGNhcHR1cmVDb3BpZXMgPSBjb3BpZXM7CiAgICAgICAgICAgICAgICBpbnQgY2FwdHVyZVBhZ2VzID0gcGFnZUNvdW50OwogICAgICAgICAgICAgICAgYm9vbCBjYXB0dXJlQ29sb3IgPSBpc0NvbG9yOwogICAgICAgICAgICAgICAgYm9vbCBjYXB0dXJlRHVwbGV4ID0gaXNEdXBsZXg7CiAgICAgICAgICAgICAgICBzdHJpbmcgY2FwdHVyZVBhcGVyID0gcGFwZXJTaXplOwoKICAgICAgICAgICAgICAgIFRocmVhZFBvb2wuUXVldWVVc2VyV29ya0l0ZW0oZGVsZWdhdGUKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBib29sIG9rID0gZmFsc2U7CiAgICAgICAgICAgICAgICAgICAgc3RyaW5nIHByaW50RXJyb3IgPSAiIjsKICAgICAgICAgICAgICAgICAgICB0cnkKICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgIHN0cmluZyBkbFVybCA9IENvbmZpZy5zZXJ2ZXJVcmwuVHJpbUVuZCgnLycpICsgIi9hcGkvbXVkcm9uL2FnZW50L2pvYnMvIiArIFVyaS5Fc2NhcGVEYXRhU3RyaW5nKGNhcHR1cmVPcmRlcklkKSArICIvZmlsZT9kZXZpY2VJZD0iICsgVXJpLkVzY2FwZURhdGFTdHJpbmcoQ29uZmlnLmRldmljZUlkKTsKICAgICAgICAgICAgICAgICAgICAgICAgTXVkcm9uQXBpLkRvd25sb2FkRmlsZShkbFVybCwgY2FwdHVyZVRlbXBGaWxlLCBDb25maWcuZGV2aWNlSWQsIENvbmZpZy5kZXZpY2VUb2tlbik7CiAgICAgICAgICAgICAgICAgICAgICAgIGxvY2sgKHByaW50TG9jaykKICAgICAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICAgICAgUHJpbnRlckhlbHBlci5QcmludEZpbGUoY2FwdHVyZVRlbXBGaWxlLCBjYXB0dXJlUHJpbnRlciwgY2FwdHVyZUNvcGllcywgY2FwdHVyZUNvbG9yLCBjYXB0dXJlRHVwbGV4LCBjYXB0dXJlUGFwZXIsIGNhcHR1cmVQYWdlcyk7CiAgICAgICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgICAgICAgICAgb2sgPSB0cnVlOwogICAgICAgICAgICAgICAgICAgICAgICBzdHJpbmcgdGlwTXNnID0gY2FwdHVyZVNhZmVOYW1lICsgIiAoIiArIGNhcHR1cmVDb3BpZXMgKyAieCkgc2VudCB0byAiICsgY2FwdHVyZVByaW50ZXI7CiAgICAgICAgICAgICAgICAgICAgICAgIGlmICh1aUNvbnRleHQgIT0gbnVsbCkKICAgICAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICAgICAgdWlDb250ZXh0LlBvc3QoZGVsZWdhdGUgeyB0cnkgeyB0cmF5LlNob3dCYWxsb29uVGlwKDIwMDAsICJNdWRyb24gUHJpbnRlZCIsIHRpcE1zZywgVG9vbFRpcEljb24uSW5mbyk7IH0gY2F0Y2ggeyB9IH0sIG51bGwpOwogICAgICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgICAgIGNhdGNoIChFeGNlcHRpb24gZXgpCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICBwcmludEVycm9yID0gZXguTWVzc2FnZTsKICAgICAgICAgICAgICAgICAgICAgICAgb2sgPSBmYWxzZTsKICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICAgICAgZmluYWxseQogICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgdHJ5IHsgaWYgKEZpbGUuRXhpc3RzKGNhcHR1cmVUZW1wRmlsZSkpIEZpbGUuRGVsZXRlKGNhcHR1cmVUZW1wRmlsZSk7IH0gY2F0Y2ggeyB9CiAgICAgICAgICAgICAgICAgICAgfQoKICAgICAgICAgICAgICAgICAgICB0cnkKICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgIERpY3Rpb25hcnk8c3RyaW5nLCBvYmplY3Q+IGRvbmVQYXlsb2FkID0gbmV3IERpY3Rpb25hcnk8c3RyaW5nLCBvYmplY3Q+KCk7CiAgICAgICAgICAgICAgICAgICAgICAgIGRvbmVQYXlsb2FkWyJvayJdID0gb2s7CiAgICAgICAgICAgICAgICAgICAgICAgIGRvbmVQYXlsb2FkWyJkZXZpY2VJZCJdID0gQ29uZmlnLmRldmljZUlkOwogICAgICAgICAgICAgICAgICAgICAgICBkb25lUGF5bG9hZFsicHJpbnRlck5hbWUiXSA9IGNhcHR1cmVQcmludGVyOwogICAgICAgICAgICAgICAgICAgICAgICBpZiAoIW9rKSBkb25lUGF5bG9hZFsiZXJyb3IiXSA9IHByaW50RXJyb3I7CiAgICAgICAgICAgICAgICAgICAgICAgIHN0cmluZyBjb21wbGV0ZVVybCA9IENvbmZpZy5zZXJ2ZXJVcmwuVHJpbUVuZCgnLycpICsgIi9hcGkvbXVkcm9uL2FnZW50L2pvYnMvIiArIFVyaS5Fc2NhcGVEYXRhU3RyaW5nKGNhcHR1cmVPcmRlcklkKSArICIvY29tcGxldGUiOwogICAgICAgICAgICAgICAgICAgICAgICBpbnRbXSByZXRyeURlbGF5c01zID0gbmV3IGludFtdIHsgMCwgNTAwLCAxNTAwLCAzMDAwIH07CiAgICAgICAgICAgICAgICAgICAgICAgIGZvciAoaW50IGF0dGVtcHQgPSAwOyBhdHRlbXB0IDwgcmV0cnlEZWxheXNNcy5MZW5ndGg7IGF0dGVtcHQrKykKICAgICAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICAgICAgaWYgKHJldHJ5RGVsYXlzTXNbYXR0ZW1wdF0gPiAwKSBUaHJlYWQuU2xlZXAocmV0cnlEZWxheXNNc1thdHRlbXB0XSk7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICBzdHJpbmcgY29tcGxldGVFcnI7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICBEaWN0aW9uYXJ5PHN0cmluZywgb2JqZWN0PiBkb25lUmVzcCA9IE11ZHJvbkFwaS5Qb3N0SnNvbigKICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICBjb21wbGV0ZVVybCwKICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICBkb25lUGF5bG9hZCwKICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICBDb25maWcuZGV2aWNlSWQsCiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgQ29uZmlnLmRldmljZVRva2VuLAogICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIG91dCBjb21wbGV0ZUVycgogICAgICAgICAgICAgICAgICAgICAgICAgICAgKTsKICAgICAgICAgICAgICAgICAgICAgICAgICAgIGlmIChkb25lUmVzcCAhPSBudWxsKSBicmVhazsKICAgICAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgICAgICBmaW5hbGx5CiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICBsb2NrIChhY3RpdmVPcmRlcklkcykKICAgICAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICAgICAgYWN0aXZlT3JkZXJJZHMuUmVtb3ZlKGNhcHR1cmVPcmRlcklkKTsKICAgICAgICAgICAgICAgICAgICAgICAgICAgIGlmIChvaykKICAgICAgICAgICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICBmYWlsZWRDb29sZG93blVudGlsLlJlbW92ZShjYXB0dXJlT3JkZXJJZCk7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICAgICAgICAgICAgICBlbHNlCiAgICAgICAgICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgZmFpbGVkQ29vbGRvd25VbnRpbFtjYXB0dXJlT3JkZXJJZF0gPSBEYXRlVGltZS5VdGNOb3cuQWRkU2Vjb25kcygyMCk7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICB9KTsKICAgICAgICAgICAgfQogICAgICAgICAgICByZXR1cm4gZGlzcGF0Y2hlZEFueTsKICAgICAgICB9CgogICAgICAgIHByaXZhdGUgc3RhdGljIHN0cmluZyBHZXRTdHJpbmcoRGljdGlvbmFyeTxzdHJpbmcsIG9iamVjdD4gZCwgc3RyaW5nIGtleSkKICAgICAgICB7CiAgICAgICAgICAgIGlmIChkLkNvbnRhaW5zS2V5KGtleSkgJiYgZFtrZXldICE9IG51bGwpIHJldHVybiBDb252ZXJ0LlRvU3RyaW5nKGRba2V5XSk7CiAgICAgICAgICAgIHJldHVybiAiIjsKICAgICAgICB9CgogICAgICAgIHByaXZhdGUgc3RhdGljIGludCBHZXRJbnQoRGljdGlvbmFyeTxzdHJpbmcsIG9iamVjdD4gZCwgc3RyaW5nIGtleSwgaW50IGZhbGxiYWNrKQogICAgICAgIHsKICAgICAgICAgICAgaWYgKCFkLkNvbnRhaW5zS2V5KGtleSkgfHwgZFtrZXldID09IG51bGwpIHJldHVybiBmYWxsYmFjazsKICAgICAgICAgICAgaW50IHY7CiAgICAgICAgICAgIGlmIChpbnQuVHJ5UGFyc2UoQ29udmVydC5Ub1N0cmluZyhkW2tleV0pLCBvdXQgdikpIHJldHVybiB2OwogICAgICAgICAgICByZXR1cm4gZmFsbGJhY2s7CiAgICAgICAgfQoKICAgICAgICBwcml2YXRlIHZvaWQgRXhpdEFnZW50KCkKICAgICAgICB7CiAgICAgICAgICAgIHN0b3BSZXF1ZXN0ZWQgPSB0cnVlOwogICAgICAgICAgICB0cmF5LlZpc2libGUgPSBmYWxzZTsKICAgICAgICAgICAgQXBwbGljYXRpb24uRXhpdCgpOwogICAgICAgIH0KICAgIH0KCiAgICBpbnRlcm5hbCBzdGF0aWMgY2xhc3MgUHJvZ3JhbQogICAgewogICAgICAgIHByaXZhdGUgc3RhdGljIE11dGV4IGFwcE11dGV4OwoKICAgICAgICBbU1RBVGhyZWFkXQogICAgICAgIHByaXZhdGUgc3RhdGljIHZvaWQgTWFpbihzdHJpbmdbXSBhcmdzKQogICAgICAgIHsKICAgICAgICAgICAgQXBwbGljYXRpb24uRW5hYmxlVmlzdWFsU3R5bGVzKCk7CiAgICAgICAgICAgIEFwcGxpY2F0aW9uLlNldENvbXBhdGlibGVUZXh0UmVuZGVyaW5nRGVmYXVsdChmYWxzZSk7CgogICAgICAgICAgICBib29sIGlzVW5pbnN0YWxsID0gZmFsc2U7CiAgICAgICAgICAgIGJvb2wgaXNTaWxlbnQgPSBmYWxzZTsKICAgICAgICAgICAgaWYgKGFyZ3MgIT0gbnVsbCkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgZm9yZWFjaCAoc3RyaW5nIGEgaW4gYXJncykKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBpZiAoc3RyaW5nLkVxdWFscyhhLCAiLS11bmluc3RhbGwiLCBTdHJpbmdDb21wYXJpc29uLk9yZGluYWxJZ25vcmVDYXNlKSkgaXNVbmluc3RhbGwgPSB0cnVlOwogICAgICAgICAgICAgICAgICAgIGlmIChzdHJpbmcuRXF1YWxzKGEsICItLXNpbGVudCIsIFN0cmluZ0NvbXBhcmlzb24uT3JkaW5hbElnbm9yZUNhc2UpKSBpc1NpbGVudCA9IHRydWU7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgIH0KCiAgICAgICAgICAgIGlmIChpc1VuaW5zdGFsbCkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgRGlhbG9nUmVzdWx0IHJlcyA9IE1lc3NhZ2VCb3guU2hvdygKICAgICAgICAgICAgICAgICAgICAiUmVtb3ZlIE11ZHJvbiBQcmludCBBZ2VudCBmcm9tIERlc2t0b3AsIFN0YXJ0IE1lbnUsIGFuZCBUYXNrIE1hbmFnZXIgU3RhcnR1cD8iLAogICAgICAgICAgICAgICAgICAgICJVbmluc3RhbGwgTXVkcm9uIFByaW50IEFnZW50IiwKICAgICAgICAgICAgICAgICAgICBNZXNzYWdlQm94QnV0dG9ucy5ZZXNObywKICAgICAgICAgICAgICAgICAgICBNZXNzYWdlQm94SWNvbi5RdWVzdGlvbgogICAgICAgICAgICAgICAgKTsKICAgICAgICAgICAgICAgIGlmIChyZXMgPT0gRGlhbG9nUmVzdWx0LlllcykKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBTeXN0ZW1JbnRlZ3JhdGlvbi5SZW1vdmVQZXJtYW5lbnRJbnN0YWxsKCk7CiAgICAgICAgICAgICAgICAgICAgTWVzc2FnZUJveC5TaG93KCJNdWRyb24gUHJpbnQgQWdlbnQgYXV0by1zdGFydCAmIHNob3J0Y3V0cyByZW1vdmVkLiIsICJNdWRyb24gUHJpbnQgQWdlbnQiLCBNZXNzYWdlQm94QnV0dG9ucy5PSywgTWVzc2FnZUJveEljb24uSW5mb3JtYXRpb24pOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgcmV0dXJuOwogICAgICAgICAgICB9CgogICAgICAgICAgICBib29sIGNyZWF0ZWROZXcgPSBmYWxzZTsKICAgICAgICAgICAgYXBwTXV0ZXggPSBuZXcgTXV0ZXgodHJ1ZSwgQCJHbG9iYWxcTmV4dFN0dWRpb011ZHJvbkFnZW50RXhlTXV0ZXgiLCBvdXQgY3JlYXRlZE5ldyk7CiAgICAgICAgICAgIGlmICghY3JlYXRlZE5ldykKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgaWYgKCFpc1NpbGVudCkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBNZXNzYWdlQm94LlNob3coCiAgICAgICAgICAgICAgICAgICAgICAgICJNdWRyb24gUHJpbnQgQWdlbnQgaXMgYWxyZWFkeSBydW5uaW5nIGluIHRoZSBzeXN0ZW0gdHJheSAoYm90dG9tLXJpZ2h0IG5lYXIgY2xvY2spLiIsCiAgICAgICAgICAgICAgICAgICAgICAgICJNdWRyb24gUHJpbnQgQWdlbnQiLAogICAgICAgICAgICAgICAgICAgICAgICBNZXNzYWdlQm94QnV0dG9ucy5PSywKICAgICAgICAgICAgICAgICAgICAgICAgTWVzc2FnZUJveEljb24uSW5mb3JtYXRpb24KICAgICAgICAgICAgICAgICAgICApOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgcmV0dXJuOwogICAgICAgICAgICB9CgogICAgICAgICAgICB0cnkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgQXBwbGljYXRpb24uUnVuKG5ldyBBZ2VudENvbnRleHQoaXNTaWxlbnQpKTsKICAgICAgICAgICAgfQogICAgICAgICAgICBmaW5hbGx5CiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIHRyeSB7IGlmIChhcHBNdXRleCAhPSBudWxsKSBhcHBNdXRleC5SZWxlYXNlTXV0ZXgoKTsgfSBjYXRjaCB7IH0KICAgICAgICAgICAgfQogICAgICAgIH0KICAgIH0KfQo=";

function wrapBase64Lines(b64: string, width = 100): string {
  const lines: string[] = [];
  for (let i = 0; i < b64.length; i += width) {
    lines.push(b64.slice(i, i + width));
  }
  return lines.join('\r\n');
}

function buildMudronSetupCmd(opts: { serverUrl: string; shopName?: string; pairingCode?: string }): string {
  const serverUrl = (opts.serverUrl || 'https://nextstudio-alpha.vercel.app').replace(/\/+$/, '');
  const bootstrapJson = JSON.stringify(
    {
      serverUrl,
      shopName: opts.shopName || 'Mudron Shop',
      pairingCode: opts.pairingCode || '',
      agentVersion: '2.3',
    },
    null,
    2
  );
  const configB64 = wrapBase64Lines(Buffer.from(bootstrapJson, 'utf-8').toString('base64'), 100);
  const csB64 = wrapBase64Lines(MUDRON_AGENT_CS_BASE64, 100);

  const psBootstrap = [
    "$ErrorActionPreference = 'Stop'",
    "$self = Get-Content -LiteralPath $env:MUDRON_SELF -Raw",
    "$dir = Join-Path $env:LOCALAPPDATA 'NextStudioMudronAgent'",
    "New-Item -ItemType Directory -Force -Path $dir | Out-Null",
    "Get-Process -Name 'MudronAgent' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue",
    "Start-Sleep -Milliseconds 350",
    "$cStart = '::MUDRON_CFG_START::'",
    "$cEnd = '::MUDRON_CFG_END::'",
    "$ci = $self.IndexOf($cStart) + $cStart.Length",
    "$ce = $self.IndexOf($cEnd)",
    "$cfgB64 = ($self.Substring($ci, $ce - $ci) -replace '\\s','')",
    "[IO.File]::WriteAllBytes((Join-Path $dir 'bootstrap.json'), [Convert]::FromBase64String($cfgB64))",
    "$sStart = '::MUDRON_CS_START::'",
    "$sEnd = '::MUDRON_CS_END::'",
    "$si = $self.IndexOf($sStart) + $sStart.Length",
    "$se = $self.IndexOf($sEnd)",
    "$csB64 = ($self.Substring($si, $se - $si) -replace '\\s','')",
    "$csPath = Join-Path $dir 'MudronAgent.cs'",
    "[IO.File]::WriteAllBytes($csPath, [Convert]::FromBase64String($csB64))",
    "$csc64 = Join-Path $env:WINDIR 'Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe'",
    "$csc32 = Join-Path $env:WINDIR 'Microsoft.NET\\Framework\\v4.0.30319\\csc.exe'",
    "$csc = if (Test-Path $csc64) { $csc64 } elseif (Test-Path $csc32) { $csc32 } else { '' }",
    "if (-not $csc) { throw 'Windows .NET Framework 4.x compiler (csc.exe) was not found.' }",
    "$exePath = Join-Path $dir 'MudronAgent.exe'",
    "Write-Host '  Building native MudronAgent.exe...' -ForegroundColor Cyan",
    "& $csc /nologo /target:winexe /optimize+ /platform:anycpu \"/out:$exePath\" /r:System.dll /r:System.Core.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll /r:System.Web.Extensions.dll $csPath",
    "if ($LASTEXITCODE -ne 0 -or -not (Test-Path $exePath)) { throw 'Compilation failed.' }",
    "Write-Host '  Installed to:' $exePath -ForegroundColor Green",
    "Write-Host '  Starting Mudron Print Agent...' -ForegroundColor Green",
    "Start-Process -FilePath $exePath -WorkingDirectory $dir",
  ].join('\r\n');

  const encodedPs = Buffer.from(psBootstrap, 'utf16le').toString('base64');

  const lines = [
    '@echo off',
    'title Mudron Print Agent Setup',
    'color 0B',
    'echo.',
    'echo   ====================================================',
    'echo     Mudron Print Agent - Windows EXE Installer',
    'echo   ====================================================',
    'echo.',
    'echo   Setting up MudronAgent.exe on this PC...',
    'echo   (Creates Desktop shortcut + Task Manager Auto-Start)',
    'echo.',
    'set "MUDRON_SELF=%~f0"',
    `powershell.exe -NoProfile -ExecutionPolicy Bypass -EncodedCommand ${encodedPs}`,
    'if errorlevel 1 (',
    '  echo.',
    '  echo   [ERROR] Setup could not finish. Please run again or check antivirus.',
    '  pause',
    '  exit /b 1',
    ')',
    'echo.',
    'echo   SUCCESS! Mudron is now installed on Desktop & System Tray.',
    'echo   It will automatically run every time Windows starts.',
    'timeout /t 2 /nobreak >nul',
    'exit /b 0',
    '',
    '::MUDRON_CFG_START::',
    configB64,
    '::MUDRON_CFG_END::',
    '',
    '::MUDRON_CS_START::',
    csB64,
    '::MUDRON_CS_END::',
    '',
  ];
  return lines.join('\r\n');
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-device-id, x-device-token');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  const method = (req.method || 'GET').toUpperCase();
  const subPath = getApiSubPath(req);
  const parts = subPath ? subPath.split('/') : [];

  const makeAsciiFileName = (rawName: string, fallbackExt = '.pdf'): string => {
    const cleaned = String(rawName || '').replace(/[\r\n]/g, ' ').trim();
    const extMatch = cleaned.match(/(\.[a-zA-Z0-9]{1,8})$/);
    const ext = extMatch ? extMatch[1].toLowerCase() : fallbackExt;
    const baseAscii = cleaned
      .replace(/\.[^.]+$/, '')
      .replace(/[^\x20-\x7E]|["\\;~]/g, '_')
      .replace(/\s+/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 72);
    return `${baseAscii || 'document'}${ext}`;
  };

  const buildContentDisposition = (kind: 'inline' | 'attachment', rawName: string): string => {
    const safeInput = String(rawName || 'document.pdf').replace(/[\r\n]/g, ' ').trim() || 'document.pdf';
    const asciiFallback = makeAsciiFileName(safeInput);
    const utf8Encoded = encodeURIComponent(safeInput).replace(
      /['()*]/g,
      (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
    );
    return `${kind}; filename="${asciiFallback}"; filename*=UTF-8''${utf8Encoded}`;
  };

  const sendBinary = (buf: Buffer, contentType: string, disposition: string) => {
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', disposition);
    res.status(200);
    if (res.send) res.send(buf);
    else res.end(buf);
  };

  try {
    // 1. GET /api/mudron/state (cached 2s + hides/cleans completed/cancelled orders older than 24h)
    if (method === 'GET' && subPath === 'state') {
      res.setHeader('Cache-Control', 'no-store');
      const now = Date.now();
      if (cachedStatePayload && now - cachedStatePayload.at < STATE_CACHE_TTL_MS) {
        res.status(200).json(cachedStatePayload.data);
        return;
      }
      const shop = await ensureDefaultShop();
      const [devicesRaw, ordersRaw, pairingsRaw] = await Promise.all([
        getShopDevices(shop.shopSlug),
        fsQueryEq<OrderDoc>('mudron_orders', 'shopSlug', shop.shopSlug, '', 150),
        fsQueryEq<PairingDoc>('mudron_pairings', 'shopSlug', shop.shopSlug, '', 20),
      ]);
      // Fire-and-forget throttled cleanup of >24h completed/cancelled orders
      void sweepExpiredOrdersIfDue(ordersRaw);
      const visibleOrders = ordersRaw
        .filter((o) => !isOrderExpired(o, now))
        .sort((a, b) => Number(b.createdAt) - Number(a.createdAt))
        .slice(0, 120);
      pairingsRaw.sort((a, b) => Number(b.createdAt) - Number(a.createdAt));
      const activePairing = pairingsRaw.find((p) => !p.used && Number(p.expiresAt) > now) || null;
      const payload = {
        shop,
        orders: visibleOrders,
        devices: devicesRaw.map(sanitizeDevice),
        activePairing,
        agentVersion: AGENT_VERSION,
        serverTime: now,
      };
      cachedStatePayload = { data: payload, at: now };
      res.status(200).json(payload);
      return;
    }

    // 2. GET /api/mudron/public/shop/:slug
    if (method === 'GET' && parts[0] === 'public' && parts[1] === 'shop' && parts[2]) {
      const shop = await ensureDefaultShop();
      const devicesRaw = await getShopDevices(shop.shopSlug);
      const now = Date.now();
      const onlinePrinterCount = devicesRaw
        .filter((d) => now - Number(d.lastSeenAt || 0) <= DEVICE_ONLINE_WINDOW_MS)
        .flatMap((d) => d.printers || [])
        .filter((p) => p.enabled && p.status !== 'offline').length;
      res.status(200).json({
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
        onlinePrinterCount,
      });
      return;
    }

    // 2b. GET /api/mudron/public/orders/:id (live status tracking on customer mobile QR page)
    if (method === 'GET' && parts[0] === 'public' && parts[1] === 'orders' && parts[2]) {
      res.setHeader('Cache-Control', 'no-store');
      const orderId = sanitizeId(parts[2], 'ord');
      const order = await fsGet<OrderDoc>(`mudron_orders/${orderId}`);
      if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      res.status(200).json({
        order: {
          id: order.id,
          tokenNumber: order.tokenNumber,
          status: order.status,
          assignedPrinterName: order.assignedPrinterName || null,
          completedAt: order.completedAt || null,
          notes: order.notes || null,
          autoPaused: Boolean(order.autoPaused),
          retryCount: Number(order.retryCount || 0),
        },
      });
      return;
    }

    // 3. PATCH /api/mudron/settings
    if (method === 'PATCH' && subPath === 'settings') {
      const shop = await ensureDefaultShop();
      const body = await readJsonBody(req);
      const patch: Record<string, unknown> = { updatedAt: Date.now() };
      const fields: string[] = ['updatedAt'];

      const strFields: Array<[string, number]> = [
        ['shopName', 120],
        ['address', 300],
        ['phone', 40],
        ['email', 160],
        ['bkashNumber', 40],
        ['nagadNumber', 40],
      ];
      for (const [k, maxLen] of strFields) {
        if (typeof body[k] === 'string') {
          const v = (body[k] as string).trim().slice(0, maxLen);
          if (k === 'shopName' && !v) continue;
          patch[k] = v;
          fields.push(k);
        }
      }
      if (body.bkashType === 'personal' || body.bkashType === 'merchant') {
        patch.bkashType = body.bkashType;
        fields.push('bkashType');
      }
      for (const b of ['autoPrint', 'autoDeleteAfterPrint', 'soundEnabled', 'allowCash', 'allowBkash', 'allowNagad', 'dismissedAutoPrintBanner']) {
        if (typeof body[b] === 'boolean') {
          patch[b] = body[b];
          fields.push(b);
        }
      }
      if (body.pricing && typeof body.pricing === 'object') {
        const p = body.pricing as Record<string, unknown>;
        const nextPricing: PricingCfg = {
          bwSingle: Math.max(0, Math.min(5000, Number(p.bwSingle ?? shop.pricing.bwSingle))),
          bwDouble: Math.max(0, Math.min(5000, Number(p.bwDouble ?? shop.pricing.bwDouble))),
          colorSingle: Math.max(0, Math.min(5000, Number(p.colorSingle ?? shop.pricing.colorSingle))),
          colorDouble: Math.max(0, Math.min(5000, Number(p.colorDouble ?? shop.pricing.colorDouble))),
          legalMultiplier: Math.max(0.5, Math.min(10, Number(p.legalMultiplier ?? shop.pricing.legalMultiplier))),
          a3Multiplier: Math.max(0.5, Math.min(10, Number(p.a3Multiplier ?? shop.pricing.a3Multiplier))),
          photoPrintPrice: Math.max(0, Math.min(10000, Number(p.photoPrintPrice ?? shop.pricing.photoPrintPrice))),
        };
        patch.pricing = nextPricing;
        fields.push('pricing');
      }

      await fsPatch(`mudron_shops/${shop.shopSlug}`, patch, fields);
      invalidateShopCache();
      const updated = { ...shop, ...patch };
      res.status(200).json({ shop: updated });
      return;
    }

    // 4. POST /api/mudron/pairing/create
    if (method === 'POST' && subPath === 'pairing/create') {
      const shop = await ensureDefaultShop();
      const now = Date.now();
      const body = await readJsonBody(req).catch(() => ({} as Record<string, unknown>));
      const forceNew = Boolean(body && body.forceNew === true);

      if (!forceNew) {
        const existingList = await fsQueryEq<PairingDoc>('mudron_pairings', 'shopSlug', shop.shopSlug, '', 20);
        existingList.sort((a, b) => Number(b.createdAt) - Number(a.createdAt));
        const reusable = existingList.find((p) => !p.used && Number(p.expiresAt) > now + 60_000);
        if (reusable) {
          res.status(200).json({ pairing: reusable });
          return;
        }
      }

      let code = '';
      for (let attempt = 0; attempt < 5; attempt++) {
        const candidate = String(100000 + crypto.randomInt(0, 900000));
        const existing = await fsGet<PairingDoc>(`mudron_pairings/${candidate}`);
        if (!existing || existing.used || Number(existing.expiresAt) < now) {
          if (existing) await fsDelete(`mudron_pairings/${candidate}`);
          code = candidate;
          break;
        }
      }
      if (!code) code = String(100000 + crypto.randomInt(0, 900000));
      const pairing: PairingDoc = {
        code,
        shopSlug: shop.shopSlug,
        createdAt: now,
        expiresAt: now + 24 * 60 * 60 * 1000, // 24h validity
        used: false,
      };
      await fsCreate(`mudron_pairings/${code}`, pairing as unknown as Record<string, unknown>);
      res.status(201).json({ pairing });
      return;
    }

    // 5. POST /api/mudron/agent/pair
    if (method === 'POST' && subPath === 'agent/pair') {
      const body = await readJsonBody(req);
      const code = String(body.code || '').replace(/[^0-9]/g, '');
      if (code.length !== 6) {
        res.status(400).json({ error: 'Please enter a valid 6-digit pairing code.' });
        return;
      }
      const pairing = await fsGet<PairingDoc>(`mudron_pairings/${code}`);
      if (!pairing) {
        res.status(404).json({ error: 'Pairing code not found. Click + Connect Computer to generate a new code.' });
        return;
      }
      if (pairing.used) {
        res.status(409).json({ error: 'This pairing code has already been used. Generate a new code.' });
        return;
      }
      if (Number(pairing.expiresAt) < Date.now()) {
        res.status(410).json({ error: 'This pairing code expired. Generate a new 6-digit code.' });
        return;
      }

      const shop = await ensureDefaultShop();
      const now = Date.now();
      const deviceId = `dev-${now}-${crypto.randomBytes(3).toString('hex')}`;
      const deviceToken = crypto.randomBytes(24).toString('hex');
      const device: DeviceDoc = {
        id: deviceId,
        shopSlug: shop.shopSlug,
        name: (typeof body.deviceName === 'string' && body.deviceName.trim() ? body.deviceName.trim() : `PC-${deviceId.slice(-4).toUpperCase()}`).slice(0, 120),
        agentVersion: (typeof body.agentVersion === 'string' && body.agentVersion.trim() ? body.agentVersion.trim() : AGENT_VERSION).slice(0, 32),
        platform: (typeof body.platform === 'string' && body.platform.trim() ? body.platform.trim() : 'Windows').slice(0, 32),
        tokenHash: sha256(deviceToken),
        lastSeenAt: now,
        createdAt: now,
        printers: normalizePrinters(body.printers),
      };

      await fsCreate(`mudron_devices/${deviceId}`, device as unknown as Record<string, unknown>);
      invalidateDevicesCache();
      await fsPatch(
        `mudron_pairings/${code}`,
        { used: true, usedByDeviceId: deviceId },
        ['used', 'usedByDeviceId']
      );

      res.status(200).json({
        deviceId,
        deviceToken,
        shopName: shop.shopName,
        shopSlug: shop.shopSlug,
      });
      return;
    }

    // 6. POST /api/mudron/agent/heartbeat
    if (method === 'POST' && subPath === 'agent/heartbeat') {
      const dev = await verifyDevice(req);
      if (!dev) {
        res.status(401).json({ error: 'Unauthorized device token.' });
        return;
      }
      const body = await readJsonBody(req);
      const nextVersion =
        typeof body.agentVersion === 'string' && body.agentVersion.trim()
          ? body.agentVersion.trim().slice(0, 32)
          : dev.agentVersion;
      const nextPrinters = Array.isArray(body.printers)
        ? normalizePrinters(body.printers, dev.printers)
        : dev.printers;
      const now = Date.now();
      await fsPatch(
        `mudron_devices/${dev.id}`,
        { lastSeenAt: now, agentVersion: nextVersion, printers: nextPrinters },
        ['lastSeenAt', 'agentVersion', 'printers']
      );
      verifiedDeviceCache.set(dev.id, {
        doc: { ...dev, lastSeenAt: now, agentVersion: nextVersion, printers: nextPrinters },
        tokenHash: dev.tokenHash || '',
        at: now,
      });
      invalidateDevicesCache();
      res.status(200).json({ ok: true, serverTime: now });
      return;
    }

    // 7. GET /api/mudron/agent/jobs (ultra-low-quota IN query: reads 0 completed/cancelled docs!)
    if (method === 'GET' && subPath === 'agent/jobs') {
      res.setHeader('Cache-Control', 'no-store');
      const dev = await verifyDevice(req);
      if (!dev) {
        res.status(401).json({ error: 'Unauthorized device token.' });
        return;
      }
      const [shop, activeOrders] = await Promise.all([
        ensureDefaultShop(),
        fsQueryIn<OrderDoc>('mudron_orders', 'status', ['pending', 'printing'], 50).catch(() =>
          fsQueryEq<OrderDoc>('mudron_orders', 'shopSlug', dev.shopSlug, '', 100)
        ),
      ]);
      const now = Date.now();
      const enabledPrinters = (dev.printers || []).filter(
        (p) => p.enabled && p.status !== 'offline' && !isVirtualPrinterName(p.name)
      );
      const jobs = activeOrders
        .filter((o) => {
          if (o.shopSlug !== dev.shopSlug) return false;
          if (o.fileDeleted || o.autoPaused) return false;
          if (Number(o.nextRetryAt || 0) > now) return false;
          if (o.status === 'printing' && o.assignedDeviceId === dev.id) return true;
          if (shop.autoPrint && o.status === 'pending' && enabledPrinters.length > 0) {
            return true;
          }
          return false;
        })
        .sort((a, b) => Number(a.createdAt || 0) - Number(b.createdAt || 0));

      const claimed: OrderDoc[] = await Promise.all(
        jobs.slice(0, 5).map(async (job) => {
          if (job.status === 'pending') {
            const printer =
              enabledPrinters.find((p) => (job.colorMode === 'color' ? p.type !== 'bw' : true)) ||
              enabledPrinters[0];
            if (printer) {
              await fsPatch(
                `mudron_orders/${job.id}`,
                { status: 'printing', assignedDeviceId: dev.id, assignedPrinterName: printer.name },
                ['status', 'assignedDeviceId', 'assignedPrinterName']
              );
              invalidateStateCache();
              return { ...job, status: 'printing' as const, assignedDeviceId: dev.id, assignedPrinterName: printer.name };
            }
          }
          return job;
        })
      );

      const safeJobs = claimed.map((j) => {
        const defaultExt = (j.mimeType || '').includes('jpeg') || (j.mimeType || '').includes('jpg')
          ? '.jpg'
          : (j.mimeType || '').includes('png')
          ? '.png'
          : '.pdf';
        return {
          ...j,
          fileName: makeAsciiFileName(j.fileName, defaultExt),
        };
      });

      res.status(200).json({ jobs: safeJobs });
      return;
    }

    // 8. GET /api/mudron/agent/jobs/:id/file (RAM cache + resilient chunk fallback)
    if (method === 'GET' && parts[0] === 'agent' && parts[1] === 'jobs' && parts[2] && parts[3] === 'file') {
      const dev = await verifyDevice(req);
      if (!dev) {
        res.status(401).json({ error: 'Unauthorized device token.' });
        return;
      }
      const orderId = sanitizeId(parts[2], 'ord');
      const order = await fsGet<OrderDoc>(`mudron_orders/${orderId}`);
      if (!order || order.fileDeleted) {
        res.status(404).json({ error: 'Order file unavailable or already deleted.' });
        return;
      }
      const buf = await readOrderFileBuffer(orderId, order.fileChunkCount);
      if (!buf) {
        res.status(404).json({ error: 'Order file chunks not found.' });
        return;
      }
      sendBinary(buf, order.mimeType || 'application/octet-stream', buildContentDisposition('attachment', order.fileName));
      return;
    }

    // 9. POST /api/mudron/agent/jobs/:id/complete (backoff stops infinite pending<->printing loop)
    if (method === 'POST' && parts[0] === 'agent' && parts[1] === 'jobs' && parts[2] && parts[3] === 'complete') {
      const dev = await verifyDevice(req);
      if (!dev) {
        res.status(401).json({ error: 'Unauthorized device token.' });
        return;
      }
      const orderId = sanitizeId(parts[2], 'ord');
      const [order, body, shop] = await Promise.all([
        fsGet<OrderDoc>(`mudron_orders/${orderId}`),
        readJsonBody(req),
        ensureDefaultShop(),
      ]);
      if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      if (body.ok !== false) {
        recentFileCache.delete(orderId);
        const patch: Record<string, unknown> = {
          status: 'completed',
          completedAt: Date.now(),
          retryCount: 0,
          nextRetryAt: 0,
          autoPaused: false,
          notes: '',
        };
        const fields = ['status', 'completedAt', 'retryCount', 'nextRetryAt', 'autoPaused', 'notes'];
        if (typeof body.printerName === 'string' && body.printerName.trim()) {
          patch.assignedPrinterName = body.printerName.trim().slice(0, 160);
          fields.push('assignedPrinterName');
        }
        const patchWithRetry = async (targetPatch: Record<string, unknown>, targetFields: string[]) => {
          try {
            await fsPatch(`mudron_orders/${orderId}`, targetPatch, targetFields);
          } catch {
            // Fallback without retry metadata in case rules are temporarily lagging
            const safeFields = targetFields.filter(
              (f) => f !== 'retryCount' && f !== 'nextRetryAt' && f !== 'autoPaused'
            );
            const safePatch: Record<string, unknown> = {};
            for (const f of safeFields) safePatch[f] = targetPatch[f];
            await fsPatch(`mudron_orders/${orderId}`, safePatch, safeFields);
          }
        };
        if (shop.autoDeleteAfterPrint) {
          patch.fileDeleted = true;
          fields.push('fileDeleted');
          await Promise.all([
            deleteOrderFileChunks(orderId),
            patchWithRetry(patch, fields),
          ]);
        } else {
          await patchWithRetry(patch, fields);
        }
      } else {
        const nextRetry = Number(order.retryCount || 0) + 1;
        const autoPaused = nextRetry >= 3;
        const nextRetryAt = autoPaused ? 0 : Date.now() + Math.min(60_000, nextRetry * 15_000);
        try {
          await fsPatch(
            `mudron_orders/${orderId}`,
            {
              status: 'pending',
              retryCount: nextRetry,
              nextRetryAt,
              autoPaused,
              notes: String(body.error || 'Printer error').slice(0, 480),
            },
            ['status', 'retryCount', 'nextRetryAt', 'autoPaused', 'notes']
          );
        } catch {
          await fsPatch(
            `mudron_orders/${orderId}`,
            { status: 'pending', notes: String(body.error || 'Printer error').slice(0, 480) },
            ['status', 'notes']
          );
        }
      }
      invalidateStateCache();
      res.status(200).json({ ok: true });
      return;
    }

    // 10. POST /api/mudron/orders
    if (method === 'POST' && subPath === 'orders') {
      const shop = await ensureDefaultShop();
      const ct = getHeader(req, 'content-type').toLowerCase();
      let fields: Record<string, string> = {};
      let fileBuf: Buffer | null = null;
      let fileName = 'document.pdf';
      let mimeType = 'application/pdf';

      if (ct.includes('multipart/form-data')) {
        const raw = await readRawBody(req);
        const parsed = parseMultipart(raw, getHeader(req, 'content-type'));
        fields = parsed.fields;
        if (parsed.file) {
          fileBuf = parsed.file.buffer;
          fileName = parsed.file.filename;
          mimeType = parsed.file.mimeType;
        }
      } else {
        const body = await readJsonBody(req);
        for (const [k, v] of Object.entries(body)) {
          if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') fields[k] = String(v);
        }
        if (typeof body.fileName === 'string') fileName = body.fileName;
        if (typeof body.fileDataUrl === 'string' && body.fileDataUrl.includes(',')) {
          const [meta, b64] = body.fileDataUrl.split(',');
          const m = meta.match(/data:([^;]+)/i);
          if (m) mimeType = m[1];
          fileBuf = Buffer.from(b64, 'base64');
        }
      }

      if (!fileBuf || fileBuf.length === 0) {
        res.status(400).json({ error: 'অনুগ্রহ করে একটি PDF বা ছবি ফাইল আপলোড করুন।' });
        return;
      }
      if (fileBuf.length > MAX_UPLOAD_BYTES) {
        res.status(413).json({ error: 'ফাইলটি ৩.৫ MB এর বেশি। অনুগ্রহ করে ছোট PDF বা কম্প্রেসড ছবি আপলোড করুন।' });
        return;
      }

      const paperSize: OrderDoc['paperSize'] =
        fields.paperSize === 'Legal' || fields.paperSize === 'A3' ? fields.paperSize : 'A4';
      const colorMode: OrderDoc['colorMode'] = fields.colorMode === 'bw' ? 'bw' : 'color';
      const sideMode: OrderDoc['sideMode'] = fields.sideMode === 'double' ? 'double' : 'single';
      const paymentMethod: OrderDoc['paymentMethod'] =
        fields.paymentMethod === 'bkash' || fields.paymentMethod === 'nagad' ? fields.paymentMethod : 'cash';
      const pageCount = Math.max(1, Math.min(2000, Number(fields.pageCount) || 1));
      const copies = Math.max(1, Math.min(500, Number(fields.copies) || 1));
      const source: OrderDoc['source'] = fields.source === 'counter' ? 'counter' : 'qr';
      const paymentStatus: OrderDoc['paymentStatus'] =
        fields.markPaid === '1' || fields.markPaid === 'true' || paymentMethod !== 'cash' ? 'paid' : 'due';

      const now = Date.now();
      const orderId = `ord-${now}-${crypto.randomBytes(3).toString('hex')}`;
      const tokenNumber = Math.max(1, Number(shop.nextTokenNumber) || 1);
      const { unitPrice, totalPrice } = calcPrice(shop.pricing, {
        pageCount,
        copies,
        paperSize,
        colorMode,
        sideMode,
      });

      let initialStatus: OrderDoc['status'] = 'pending';
      let assignedDeviceId: string | undefined;
      let assignedPrinterName: string | undefined;

      // Keep file hot in RAM so agent downloads instantaneously (~0ms) right after upload!
      cacheOrderFile(orderId, fileBuf);

      // Upload chunks & look up online printers IN PARALLEL (reuses cached device list!)
      const [fileChunkCount, devicesRaw] = await Promise.all([
        saveOrderFileChunks(orderId, fileBuf),
        shop.autoPrint ? getShopDevices(shop.shopSlug) : Promise.resolve([] as DeviceDoc[]),
      ]);
      void sweepExpiredOrdersIfDue();

      // Keep initialStatus='pending' so mobile cleanly advances pending -> printing ONLY when PC agent truly claims it!
      if (shop.autoPrint) {
        const onlineDevices = devicesRaw.filter((d) => now - Number(d.lastSeenAt || 0) <= DEVICE_ONLINE_WINDOW_MS);
        for (const dev of onlineDevices) {
          const enabled = (dev.printers || []).filter(
            (p) => p.enabled && p.status !== 'offline' && !isVirtualPrinterName(p.name)
          );
          if (enabled.length === 0) continue;
          const match = enabled.find((p) => (colorMode === 'color' ? p.type !== 'bw' : true)) || enabled[0];
          if (match) {
            assignedDeviceId = dev.id;
            assignedPrinterName = match.name;
            break;
          }
        }
      }

      const order: OrderDoc = {
        id: orderId,
        shopSlug: shop.shopSlug,
        tokenNumber,
        createdAt: now,
        fileName: (fields.fileName || fileName).slice(0, 200),
        mimeType: mimeType.slice(0, 120),
        fileSizeBytes: fileBuf.length,
        fileChunkCount,
        fileDeleted: false,
        pageCount,
        copies,
        paperSize,
        colorMode,
        sideMode,
        unitPrice,
        totalPrice,
        paymentMethod,
        paymentStatus,
        ...(fields.trxId ? { trxId: fields.trxId.slice(0, 80) } : {}),
        ...(fields.customerName ? { customerName: fields.customerName.slice(0, 120) } : {}),
        ...(fields.customerPhone ? { customerPhone: fields.customerPhone.slice(0, 40) } : {}),
        ...(assignedDeviceId ? { assignedDeviceId } : {}),
        ...(assignedPrinterName ? { assignedPrinterName } : {}),
        status: initialStatus,
        source,
      };

      await Promise.all([
        fsCreate(`mudron_orders/${orderId}`, order as unknown as Record<string, unknown>),
        fsPatch(`mudron_shops/${shop.shopSlug}`, { nextTokenNumber: tokenNumber + 1, updatedAt: now }, ['nextTokenNumber', 'updatedAt']),
      ]);
      invalidateShopCache();

      res.status(201).json({ order });
      return;
    }

    // 11. GET /api/mudron/orders/:id/file
    if (method === 'GET' && parts[0] === 'orders' && parts[1] && parts[2] === 'file') {
      const orderId = sanitizeId(parts[1], 'ord');
      const order = await fsGet<OrderDoc>(`mudron_orders/${orderId}`);
      if (!order || order.fileDeleted) {
        res.status(404).json({ error: 'ফাইলটি প্রিন্ট শেষে মুছে ফেলা হয়েছে।' });
        return;
      }
      const buf = await readOrderFileBuffer(orderId);
      if (!buf) {
        res.status(404).json({ error: 'ফাইলটি পাওয়া যায়নি।' });
        return;
      }
      sendBinary(buf, order.mimeType || 'application/octet-stream', buildContentDisposition('inline', order.fileName));
      return;
    }

    // 12. PATCH /api/mudron/orders/:id
    if (method === 'PATCH' && parts[0] === 'orders' && parts[1]) {
      const orderId = sanitizeId(parts[1], 'ord');
      const order = await fsGet<OrderDoc>(`mudron_orders/${orderId}`);
      if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      const shop = await ensureDefaultShop();
      const body = await readJsonBody(req);
      const patch: Record<string, unknown> = {};
      const fields: string[] = [];

      if (body.paymentStatus === 'paid' || body.paymentStatus === 'due') {
        patch.paymentStatus = body.paymentStatus;
        fields.push('paymentStatus');
      }
      if (typeof body.assignedPrinterName === 'string') {
        patch.assignedPrinterName = body.assignedPrinterName.slice(0, 160);
        fields.push('assignedPrinterName');
      }
      if (typeof body.assignedDeviceId === 'string') {
        patch.assignedDeviceId = body.assignedDeviceId.slice(0, 128);
        fields.push('assignedDeviceId');
      }
      if (body.status === 'pending' || body.status === 'printing' || body.status === 'completed' || body.status === 'cancelled') {
        const isTerminal = order.status === 'completed' || order.status === 'cancelled';
        if (!isTerminal || body.status === order.status) {
          patch.status = body.status;
          fields.push('status');
          if (body.status === 'pending' || body.status === 'printing') {
            patch.retryCount = 0;
            patch.nextRetryAt = 0;
            patch.autoPaused = false;
            patch.notes = '';
            fields.push('retryCount', 'nextRetryAt', 'autoPaused', 'notes');
          } else if (body.status === 'completed') {
            recentFileCache.delete(orderId);
            patch.completedAt = Date.now();
            fields.push('completedAt');
            if (shop.autoDeleteAfterPrint && !order.fileDeleted) {
              await deleteOrderFileChunks(orderId);
              patch.fileDeleted = true;
              fields.push('fileDeleted');
            }
          } else if (body.status === 'cancelled' && !order.fileDeleted) {
            recentFileCache.delete(orderId);
            await deleteOrderFileChunks(orderId);
            patch.fileDeleted = true;
            fields.push('fileDeleted');
          }
        }
      }
      if (fields.length > 0) {
        await fsPatch(`mudron_orders/${orderId}`, patch, fields);
        invalidateStateCache();
      }
      res.status(200).json({ order: { ...order, ...patch } });
      return;
    }

    // 13. DELETE /api/mudron/orders/:id
    if (method === 'DELETE' && parts[0] === 'orders' && parts[1]) {
      const orderId = sanitizeId(parts[1], 'ord');
      recentFileCache.delete(orderId);
      await deleteOrderFileChunks(orderId);
      await fsDelete(`mudron_orders/${orderId}`);
      invalidateStateCache();
      res.status(200).json({ ok: true });
      return;
    }

    // 14. PATCH /api/mudron/devices/:deviceId/printers/:printerId
    if (method === 'PATCH' && parts[0] === 'devices' && parts[1] && parts[2] === 'printers' && parts[3]) {
      const deviceId = sanitizeId(parts[1], 'dev');
      const printerId = parts[3];
      const dev = await fsGet<DeviceDoc>(`mudron_devices/${deviceId}`);
      if (!dev) {
        res.status(404).json({ error: 'Device not found.' });
        return;
      }
      const body = await readJsonBody(req);
      const nextType: PrinterDoc['type'] | undefined =
        body.type === 'color' || body.type === 'bw' || body.type === 'both' ? body.type : undefined;
      const nextPrinters: PrinterDoc[] = (dev.printers || []).map((p) => {
        if (p.id !== printerId) return p;
        return {
          ...p,
          ...(typeof body.enabled === 'boolean' ? { enabled: body.enabled } : {}),
          ...(nextType ? { type: nextType } : {}),
          ...(typeof body.name === 'string' && body.name.trim() ? { name: body.name.trim().slice(0, 120) } : {}),
        };
      });
      await fsPatch(`mudron_devices/${deviceId}`, { printers: nextPrinters }, ['printers']);
      invalidateDevicesCache();
      verifiedDeviceCache.delete(deviceId);
      res.status(200).json({ device: sanitizeDevice({ ...dev, printers: nextPrinters }) });
      return;
    }

    // 15. DELETE /api/mudron/devices/:deviceId
    if (method === 'DELETE' && parts[0] === 'devices' && parts[1]) {
      const deviceId = sanitizeId(parts[1], 'dev');
      await fsDelete(`mudron_devices/${deviceId}`);
      invalidateDevicesCache();
      verifiedDeviceCache.delete(deviceId);
      res.status(200).json({ ok: true });
      return;
    }

    // 16. GET /api/mudron/agent/download (Real EXE if prebuilt, else zero-ZIP single-click EXE installer)
    if (method === 'GET' && subPath === 'agent/download') {
      const prebuiltExePath = path.join(process.cwd(), 'public', 'downloads', 'Mudron-Agent-Setup.exe');
      if (fs.existsSync(prebuiltExePath)) {
        const exeBuf = fs.readFileSync(prebuiltExePath);
        sendBinary(
          exeBuf,
          'application/vnd.microsoft.portable-executable',
          'attachment; filename="Mudron-Agent-Setup.exe"'
        );
        return;
      }
      const shop = await ensureDefaultShop();
      const serverUrl = getOrigin(req);
      const pairingsRaw = await fsQueryEq<PairingDoc>('mudron_pairings', 'shopSlug', shop.shopSlug, '', 20);
      const activePairing = pairingsRaw.find((p) => !p.used && Number(p.expiresAt) > Date.now());
      const cmdContent = buildMudronSetupCmd({
        serverUrl,
        shopName: shop.shopName,
        pairingCode: activePairing?.code || '',
      });
      sendBinary(
        Buffer.from(cmdContent, 'utf-8'),
        'application/octet-stream',
        'attachment; filename="Mudron-Agent-Setup.cmd"'
      );
      return;
    }

    res.status(404).json({ error: `Unknown Mudron API route: ${method} /api/mudron/${subPath}` });
  } catch (err) {
    console.error('[api/mudron] Error:', err);
    res.status(500).json({ error: err instanceof Error ? err.message : 'Internal server error' });
  }
}
