import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const AGENT_VERSION = 'v1.4.0';
const DEFAULT_SHOP_SLUG = 'tawakkul-corner';
const DEVICE_ONLINE_WINDOW_MS = 90_000;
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
const SHOP_CACHE_TTL_MS = 5_000;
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
  "dXNpbmcgU3lzdGVtOwp1c2luZyBTeXN0ZW0uQ29sbGVjdGlvbnMuR2VuZXJpYzsKdXNpbmcgU3lzdGVtLkRpYWdub3N0aWNzOwp1c2luZyBTeXN0ZW0uRHJhd2luZzsKdXNpbmcgU3lzdGVtLkRyYXdpbmcuRHJhd2luZzJEOwp1c2luZyBTeXN0ZW0uRHJhd2luZy5JbWFnaW5nOwp1c2luZyBTeXN0ZW0uRHJhd2luZy5QcmludGluZzsKdXNpbmcgU3lzdGVtLklPOwp1c2luZyBTeXN0ZW0uTmV0Owp1c2luZyBTeXN0ZW0uUmVmbGVjdGlvbjsKdXNpbmcgU3lzdGVtLlJ1bnRpbWUuSW50ZXJvcFNlcnZpY2VzOwp1c2luZyBTeXN0ZW0uVGV4dDsKdXNpbmcgU3lzdGVtLlRocmVhZGluZzsKdXNpbmcgU3lzdGVtLldlYi5TY3JpcHQuU2VyaWFsaXphdGlvbjsKdXNpbmcgU3lzdGVtLldpbmRvd3MuRm9ybXM7CnVzaW5nIE1pY3Jvc29mdC5XaW4zMjsKClthc3NlbWJseTogQXNzZW1ibHlUaXRsZSgiTXVkcm9uIFByaW50IEFnZW50IildClthc3NlbWJseTogQXNzZW1ibHlEZXNjcmlwdGlvbigiTmV4dFN0dWRpbyBNdWRyb24gQmFja2dyb3VuZCBQcmludCBBZ2VudCIpXQpbYXNzZW1ibHk6IEFzc2VtYmx5Q29tcGFueSgiTmV4dFN0dWRpbyIpXQpbYXNzZW1ibHk6IEFzc2VtYmx5UHJvZHVjdCgiTXVkcm9uIFByaW50IEFnZW50IildClthc3NlbWJseTogQXNzZW1ibHlWZXJzaW9uKCIyLjAuMC4wIildClthc3NlbWJseTogQXNzZW1ibHlGaWxlVmVyc2lvbigiMi4wLjAuMCIpXQoKbmFtZXNwYWNlIE5leHRTdHVkaW9NdWRyb25BZ2VudAp7CiAgICBwdWJsaWMgY2xhc3MgQWdlbnRDb25maWcKICAgIHsKICAgICAgICBwdWJsaWMgc3RyaW5nIHNlcnZlclVybDsKICAgICAgICBwdWJsaWMgc3RyaW5nIHBhaXJpbmdDb2RlOwogICAgICAgIHB1YmxpYyBzdHJpbmcgZGV2aWNlSWQ7CiAgICAgICAgcHVibGljIHN0cmluZyBkZXZpY2VUb2tlbjsKICAgICAgICBwdWJsaWMgc3RyaW5nIHNob3BOYW1lOwogICAgICAgIHB1YmxpYyBzdHJpbmcgYWdlbnRWZXJzaW9uOwogICAgICAgIHB1YmxpYyBib29sIGF1dG9QcmludFBhdXNlZDsKCiAgICAgICAgcHVibGljIEFnZW50Q29uZmlnKCkKICAgICAgICB7CiAgICAgICAgICAgIHNlcnZlclVybCA9ICJodHRwczovL25leHRzdHVkaW8tYWxwaGEudmVyY2VsLmFwcCI7CiAgICAgICAgICAgIHBhaXJpbmdDb2RlID0gIiI7CiAgICAgICAgICAgIGRldmljZUlkID0gIiI7CiAgICAgICAgICAgIGRldmljZVRva2VuID0gIiI7CiAgICAgICAgICAgIHNob3BOYW1lID0gIk11ZHJvbiBTaG9wIjsKICAgICAgICAgICAgYWdlbnRWZXJzaW9uID0gIjIuMCI7CiAgICAgICAgICAgIGF1dG9QcmludFBhdXNlZCA9IGZhbHNlOwogICAgICAgIH0KICAgIH0KCiAgICBwdWJsaWMgY2xhc3MgUHJpbnRlckVudHJ5CiAgICB7CiAgICAgICAgcHVibGljIHN0cmluZyBpZDsKICAgICAgICBwdWJsaWMgc3RyaW5nIG5hbWU7CiAgICAgICAgcHVibGljIHN0cmluZyBzdGF0dXM7CiAgICAgICAgcHVibGljIHN0cmluZyB0eXBlOwogICAgICAgIHB1YmxpYyBzdHJpbmdbXSBwYXBlclNpemVzOwogICAgICAgIHB1YmxpYyBzdHJpbmdbXSBkdXBsZXhTaXplczsKICAgICAgICBwdWJsaWMgYm9vbCBpc0RlZmF1bHQ7CiAgICB9CgogICAgaW50ZXJuYWwgc3RhdGljIGNsYXNzIFdpblNwb29sCiAgICB7CiAgICAgICAgW0RsbEltcG9ydCgid2luc3Bvb2wuZHJ2IiwgQ2hhclNldCA9IENoYXJTZXQuQXV0bywgU2V0TGFzdEVycm9yID0gdHJ1ZSldCiAgICAgICAgcHJpdmF0ZSBzdGF0aWMgZXh0ZXJuIGJvb2wgT3BlblByaW50ZXIoc3RyaW5nIHBQcmludGVyTmFtZSwgb3V0IEludFB0ciBwaFByaW50ZXIsIEludFB0ciBwRGVmYXVsdCk7CgogICAgICAgIFtEbGxJbXBvcnQoIndpbnNwb29sLmRydiIsIFNldExhc3RFcnJvciA9IHRydWUpXQogICAgICAgIHByaXZhdGUgc3RhdGljIGV4dGVybiBib29sIENsb3NlUHJpbnRlcihJbnRQdHIgaFByaW50ZXIpOwoKICAgICAgICBbRGxsSW1wb3J0KCJ3aW5zcG9vbC5kcnYiLCBDaGFyU2V0ID0gQ2hhclNldC5BdXRvLCBTZXRMYXN0RXJyb3IgPSB0cnVlKV0KICAgICAgICBwcml2YXRlIHN0YXRpYyBleHRlcm4gYm9vbCBHZXRQcmludGVyKEludFB0ciBoUHJpbnRlciwgaW50IExldmVsLCBJbnRQdHIgcFByaW50ZXIsIGludCBjYkJ1Ziwgb3V0IGludCBwY2JOZWVkZWQpOwoKICAgICAgICBwdWJsaWMgc3RhdGljIHN0cmluZyBHZXRQcmludGVyU3RhdHVzU3RyaW5nKHN0cmluZyBwcmludGVyTmFtZSkKICAgICAgICB7CiAgICAgICAgICAgIEludFB0ciBoUHJpbnRlciA9IEludFB0ci5aZXJvOwogICAgICAgICAgICBJbnRQdHIgYnVmZmVyID0gSW50UHRyLlplcm87CiAgICAgICAgICAgIHRyeQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBpZiAoIU9wZW5QcmludGVyKHByaW50ZXJOYW1lLCBvdXQgaFByaW50ZXIsIEludFB0ci5aZXJvKSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICByZXR1cm4gInJlYWR5IjsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIGludCBuZWVkZWQgPSAwOwogICAgICAgICAgICAgICAgR2V0UHJpbnRlcihoUHJpbnRlciwgNiwgSW50UHRyLlplcm8sIDAsIG91dCBuZWVkZWQpOwogICAgICAgICAgICAgICAgaWYgKG5lZWRlZCA8PSAwKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIHJldHVybiAicmVhZHkiOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgYnVmZmVyID0gTWFyc2hhbC5BbGxvY0hHbG9iYWwobmVlZGVkKTsKICAgICAgICAgICAgICAgIGlmIChHZXRQcmludGVyKGhQcmludGVyLCA2LCBidWZmZXIsIG5lZWRlZCwgb3V0IG5lZWRlZCkpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgaW50IHN0YXR1c0ZsYWdzID0gTWFyc2hhbC5SZWFkSW50MzIoYnVmZmVyKTsKICAgICAgICAgICAgICAgICAgICAvLyBQUklOVEVSX1NUQVRVU19PRkZMSU5FICgweDgwKSB8IEVSUk9SICgweDAyKSB8IE5PVF9BVkFJTEFCTEUgKDB4MTAwMCkgfCBVU0VSX0lOVEVSVkVOVElPTiAoMHgxMDAwMDApCiAgICAgICAgICAgICAgICAgICAgaWYgKChzdGF0dXNGbGFncyAmIDB4MDAwMDAwODApICE9IDAgfHwKICAgICAgICAgICAgICAgICAgICAgICAgKHN0YXR1c0ZsYWdzICYgMHgwMDAwMDAwMikgIT0gMCB8fAogICAgICAgICAgICAgICAgICAgICAgICAoc3RhdHVzRmxhZ3MgJiAweDAwMDAxMDAwKSAhPSAwKQogICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgcmV0dXJuICJvZmZsaW5lIjsKICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICAgICAgLy8gUFJJTlRFUl9TVEFUVVNfUFJJTlRJTkcgKDB4NDAwKSB8IFBST0NFU1NJTkcgKDB4NDAwMCkgfCBCVVNZICgweDIwMCkKICAgICAgICAgICAgICAgICAgICBpZiAoKHN0YXR1c0ZsYWdzICYgMHgwMDAwMDQwMCkgIT0gMCB8fAogICAgICAgICAgICAgICAgICAgICAgICAoc3RhdHVzRmxhZ3MgJiAweDAwMDA0MDAwKSAhPSAwIHx8CiAgICAgICAgICAgICAgICAgICAgICAgIChzdGF0dXNGbGFncyAmIDB4MDAwMDAyMDApICE9IDApCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICByZXR1cm4gImJ1c3kiOwogICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgfQogICAgICAgICAgICBjYXRjaAogICAgICAgICAgICB7CiAgICAgICAgICAgIH0KICAgICAgICAgICAgZmluYWxseQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBpZiAoYnVmZmVyICE9IEludFB0ci5aZXJvKSBNYXJzaGFsLkZyZWVIR2xvYmFsKGJ1ZmZlcik7CiAgICAgICAgICAgICAgICBpZiAoaFByaW50ZXIgIT0gSW50UHRyLlplcm8pIENsb3NlUHJpbnRlcihoUHJpbnRlcik7CiAgICAgICAgICAgIH0KICAgICAgICAgICAgcmV0dXJuICJyZWFkeSI7CiAgICAgICAgfQogICAgfQoKICAgIGludGVybmFsIHN0YXRpYyBjbGFzcyBJY29uSGVscGVyCiAgICB7CiAgICAgICAgcHVibGljIHN0YXRpYyBCaXRtYXAgRHJhd1ByaW50ZXJCaXRtYXAoaW50IHNpemUsIGJvb2wgd2l0aERvdCwgYm9vbCBpc09ubGluZSkKICAgICAgICB7CiAgICAgICAgICAgIEJpdG1hcCBibXAgPSBuZXcgQml0bWFwKHNpemUsIHNpemUsIFBpeGVsRm9ybWF0LkZvcm1hdDMyYnBwQXJnYik7CiAgICAgICAgICAgIHVzaW5nIChHcmFwaGljcyBnID0gR3JhcGhpY3MuRnJvbUltYWdlKGJtcCkpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGcuU21vb3RoaW5nTW9kZSA9IFNtb290aGluZ01vZGUuQW50aUFsaWFzOwogICAgICAgICAgICAgICAgZy5DbGVhcihDb2xvci5UcmFuc3BhcmVudCk7CgogICAgICAgICAgICAgICAgZmxvYXQgcyA9IHNpemUgLyA2NGY7CgogICAgICAgICAgICAgICAgLy8gU29mdCBzaGFkb3cgdW5kZXIgcHJpbnRlcgogICAgICAgICAgICAgICAgdXNpbmcgKFNvbGlkQnJ1c2ggc2hhZG93ID0gbmV3IFNvbGlkQnJ1c2goQ29sb3IuRnJvbUFyZ2IoNDUsIDE1LCAyMywgNDIpKSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBnLkZpbGxFbGxpcHNlKHNoYWRvdywgOCAqIHMsIDUwICogcywgNDggKiBzLCA4ICogcyk7CiAgICAgICAgICAgICAgICB9CgogICAgICAgICAgICAgICAgLy8gQmFjayBwYXBlciBzaGVldAogICAgICAgICAgICAgICAgdXNpbmcgKFNvbGlkQnJ1c2ggcGFwZXJCYWNrID0gbmV3IFNvbGlkQnJ1c2goQ29sb3IuRnJvbUFyZ2IoMjQ4LCAyNTAsIDI1MikpKQogICAgICAgICAgICAgICAgdXNpbmcgKFBlbiBwYXBlclBlbiA9IG5ldyBQZW4oQ29sb3IuRnJvbUFyZ2IoMTQ4LCAxNjMsIDE4NCksIE1hdGguTWF4KDFmLCAxLjVmICogcykpKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIFJlY3RhbmdsZUYgdG9wUGFwZXIgPSBuZXcgUmVjdGFuZ2xlRigxOCAqIHMsIDggKiBzLCAyOCAqIHMsIDE4ICogcyk7CiAgICAgICAgICAgICAgICAgICAgZy5GaWxsUmVjdGFuZ2xlKHBhcGVyQmFjaywgdG9wUGFwZXIpOwogICAgICAgICAgICAgICAgICAgIGcuRHJhd1JlY3RhbmdsZShwYXBlclBlbiwgdG9wUGFwZXIuWCwgdG9wUGFwZXIuWSwgdG9wUGFwZXIuV2lkdGgsIHRvcFBhcGVyLkhlaWdodCk7CiAgICAgICAgICAgICAgICB9CgogICAgICAgICAgICAgICAgLy8gUHJpbnRlciBib2R5IChkYXJrIHNsYXRlIC8gYmx1ZSBhY2NlbnQpCiAgICAgICAgICAgICAgICB1c2luZyAoTGluZWFyR3JhZGllbnRCcnVzaCBib2R5QnJ1c2ggPSBuZXcgTGluZWFyR3JhZGllbnRCcnVzaCgKICAgICAgICAgICAgICAgICAgICBuZXcgUG9pbnRGKDAsIDIwICogcyksCiAgICAgICAgICAgICAgICAgICAgbmV3IFBvaW50RigwLCA0OCAqIHMpLAogICAgICAgICAgICAgICAgICAgIENvbG9yLkZyb21BcmdiKDUxLCA2NSwgODUpLAogICAgICAgICAgICAgICAgICAgIENvbG9yLkZyb21BcmdiKDE1LCAyMywgNDIpKSkKICAgICAgICAgICAgICAgIHVzaW5nIChQZW4gYm9keUJvcmRlciA9IG5ldyBQZW4oQ29sb3IuRnJvbUFyZ2IoMTUsIDIzLCA0MiksIE1hdGguTWF4KDFmLCAxLjVmICogcykpKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIEdyYXBoaWNzUGF0aCBib2R5ID0gUm91bmRlZFJlY3QobmV3IFJlY3RhbmdsZUYoOCAqIHMsIDIyICogcywgNDggKiBzLCAyNCAqIHMpLCA2ICogcyk7CiAgICAgICAgICAgICAgICAgICAgZy5GaWxsUGF0aChib2R5QnJ1c2gsIGJvZHkpOwogICAgICAgICAgICAgICAgICAgIGcuRHJhd1BhdGgoYm9keUJvcmRlciwgYm9keSk7CiAgICAgICAgICAgICAgICB9CgogICAgICAgICAgICAgICAgLy8gQmx1ZSB0b3Agc3RyaXAKICAgICAgICAgICAgICAgIHVzaW5nIChTb2xpZEJydXNoIGFjY2VudCA9IG5ldyBTb2xpZEJydXNoKENvbG9yLkZyb21BcmdiKDM3LCA5OSwgMjM1KSkpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgR3JhcGhpY3NQYXRoIHN0cmlwID0gUm91bmRlZFJlY3QobmV3IFJlY3RhbmdsZUYoMTIgKiBzLCAyNCAqIHMsIDQwICogcywgNiAqIHMpLCAzICogcyk7CiAgICAgICAgICAgICAgICAgICAgZy5GaWxsUGF0aChhY2NlbnQsIHN0cmlwKTsKICAgICAgICAgICAgICAgIH0KCiAgICAgICAgICAgICAgICAvLyBTdGF0dXMgTEVEIG9uIHByaW50ZXIKICAgICAgICAgICAgICAgIHVzaW5nIChTb2xpZEJydXNoIGxlZCA9IG5ldyBTb2xpZEJydXNoKGlzT25saW5lID8gQ29sb3IuRnJvbUFyZ2IoMTYsIDE4NSwgMTI5KSA6IENvbG9yLkZyb21BcmdiKDI0NSwgMTU4LCAxMSkpKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIGcuRmlsbEVsbGlwc2UobGVkLCA0NiAqIHMsIDMyICogcywgNC41ZiAqIHMsIDQuNWYgKiBzKTsKICAgICAgICAgICAgICAgIH0KCiAgICAgICAgICAgICAgICAvLyBQYXBlciBvdXRwdXQgc2xvdAogICAgICAgICAgICAgICAgdXNpbmcgKFNvbGlkQnJ1c2ggc2xvdCA9IG5ldyBTb2xpZEJydXNoKENvbG9yLkZyb21BcmdiKDIsIDYsIDIzKSkpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgZy5GaWxsUmVjdGFuZ2xlKHNsb3QsIDE2ICogcywgMzggKiBzLCAzMiAqIHMsIDUgKiBzKTsKICAgICAgICAgICAgICAgIH0KCiAgICAgICAgICAgICAgICAvLyBQcmludGVkIHBhcGVyIHNoZWV0IGNvbWluZyBvdXQKICAgICAgICAgICAgICAgIHVzaW5nIChTb2xpZEJydXNoIHBhcGVyT3V0ID0gbmV3IFNvbGlkQnJ1c2goQ29sb3IuV2hpdGUpKQogICAgICAgICAgICAgICAgdXNpbmcgKFBlbiBvdXRQZW4gPSBuZXcgUGVuKENvbG9yLkZyb21BcmdiKDEwMCwgMTE2LCAxMzkpLCBNYXRoLk1heCgxZiwgMS40ZiAqIHMpKSkKICAgICAgICAgICAgICAgIHVzaW5nIChTb2xpZEJydXNoIGxpbmVCcnVzaCA9IG5ldyBTb2xpZEJydXNoKENvbG9yLkZyb21BcmdiKDM3LCA5OSwgMjM1KSkpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgUmVjdGFuZ2xlRiBvdXRSZWN0ID0gbmV3IFJlY3RhbmdsZUYoMTkgKiBzLCA0MCAqIHMsIDI2ICogcywgMTYgKiBzKTsKICAgICAgICAgICAgICAgICAgICBnLkZpbGxSZWN0YW5nbGUocGFwZXJPdXQsIG91dFJlY3QpOwogICAgICAgICAgICAgICAgICAgIGcuRHJhd1JlY3RhbmdsZShvdXRQZW4sIG91dFJlY3QuWCwgb3V0UmVjdC5ZLCBvdXRSZWN0LldpZHRoLCBvdXRSZWN0LkhlaWdodCk7CiAgICAgICAgICAgICAgICAgICAgZy5GaWxsUmVjdGFuZ2xlKGxpbmVCcnVzaCwgMjMgKiBzLCA0NCAqIHMsIDE4ICogcywgMi4yZiAqIHMpOwogICAgICAgICAgICAgICAgICAgIGcuRmlsbFJlY3RhbmdsZShuZXcgU29saWRCcnVzaChDb2xvci5Gcm9tQXJnYigxNDgsIDE2MywgMTg0KSksIDIzICogcywgNDkgKiBzLCAxMyAqIHMsIDJmICogcyk7CiAgICAgICAgICAgICAgICAgICAgZy5GaWxsUmVjdGFuZ2xlKG5ldyBTb2xpZEJydXNoKENvbG9yLkZyb21BcmdiKDIwMywgMjEzLCAyMjUpKSwgMjMgKiBzLCA1MyAqIHMsIDE2ICogcywgMS42ZiAqIHMpOwogICAgICAgICAgICAgICAgfQoKICAgICAgICAgICAgICAgIC8vIE9wdGlvbmFsIHRyYXkgc3RhdHVzIGRvdAogICAgICAgICAgICAgICAgaWYgKHdpdGhEb3QpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgZmxvYXQgZG90U2l6ZSA9IDIwICogczsKICAgICAgICAgICAgICAgICAgICBmbG9hdCBkeCA9IHNpemUgLSBkb3RTaXplIC0gMSAqIHM7CiAgICAgICAgICAgICAgICAgICAgZmxvYXQgZHkgPSBzaXplIC0gZG90U2l6ZSAtIDEgKiBzOwogICAgICAgICAgICAgICAgICAgIHVzaW5nIChTb2xpZEJydXNoIHJpbmcgPSBuZXcgU29saWRCcnVzaChDb2xvci5XaGl0ZSkpCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICBnLkZpbGxFbGxpcHNlKHJpbmcsIGR4IC0gMi41ZiAqIHMsIGR5IC0gMi41ZiAqIHMsIGRvdFNpemUgKyA1ICogcywgZG90U2l6ZSArIDUgKiBzKTsKICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICAgICAgdXNpbmcgKFNvbGlkQnJ1c2ggZG90ID0gbmV3IFNvbGlkQnJ1c2goaXNPbmxpbmUgPyBDb2xvci5Gcm9tQXJnYigxNiwgMTg1LCAxMjkpIDogQ29sb3IuRnJvbUFyZ2IoMjQ1LCAxNTgsIDExKSkpCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICBnLkZpbGxFbGxpcHNlKGRvdCwgZHgsIGR5LCBkb3RTaXplLCBkb3RTaXplKTsKICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgIH0KICAgICAgICAgICAgcmV0dXJuIGJtcDsKICAgICAgICB9CgogICAgICAgIHByaXZhdGUgc3RhdGljIEdyYXBoaWNzUGF0aCBSb3VuZGVkUmVjdChSZWN0YW5nbGVGIGJvdW5kcywgZmxvYXQgcmFkaXVzKQogICAgICAgIHsKICAgICAgICAgICAgZmxvYXQgZCA9IHJhZGl1cyAqIDJmOwogICAgICAgICAgICBHcmFwaGljc1BhdGggcGF0aCA9IG5ldyBHcmFwaGljc1BhdGgoKTsKICAgICAgICAgICAgcGF0aC5BZGRBcmMoYm91bmRzLlgsIGJvdW5kcy5ZLCBkLCBkLCAxODAsIDkwKTsKICAgICAgICAgICAgcGF0aC5BZGRBcmMoYm91bmRzLlJpZ2h0IC0gZCwgYm91bmRzLlksIGQsIGQsIDI3MCwgOTApOwogICAgICAgICAgICBwYXRoLkFkZEFyYyhib3VuZHMuUmlnaHQgLSBkLCBib3VuZHMuQm90dG9tIC0gZCwgZCwgZCwgMCwgOTApOwogICAgICAgICAgICBwYXRoLkFkZEFyYyhib3VuZHMuWCwgYm91bmRzLkJvdHRvbSAtIGQsIGQsIGQsIDkwLCA5MCk7CiAgICAgICAgICAgIHBhdGguQ2xvc2VGaWd1cmUoKTsKICAgICAgICAgICAgcmV0dXJuIHBhdGg7CiAgICAgICAgfQoKICAgICAgICBbRGxsSW1wb3J0KCJ1c2VyMzIuZGxsIiwgQ2hhclNldCA9IENoYXJTZXQuQXV0byldCiAgICAgICAgcHJpdmF0ZSBzdGF0aWMgZXh0ZXJuIGJvb2wgRGVzdHJveUljb24oSW50UHRyIGhhbmRsZSk7CgogICAgICAgIHB1YmxpYyBzdGF0aWMgSWNvbiBDcmVhdGVUcmF5SWNvbihib29sIGlzT25saW5lKQogICAgICAgIHsKICAgICAgICAgICAgdXNpbmcgKEJpdG1hcCBibXAgPSBEcmF3UHJpbnRlckJpdG1hcCgzMiwgdHJ1ZSwgaXNPbmxpbmUpKQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBJbnRQdHIgaEljb24gPSBibXAuR2V0SGljb24oKTsKICAgICAgICAgICAgICAgIHRyeQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIHJldHVybiAoSWNvbilJY29uLkZyb21IYW5kbGUoaEljb24pLkNsb25lKCk7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICBmaW5hbGx5CiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgRGVzdHJveUljb24oaEljb24pOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICB9CiAgICAgICAgfQoKICAgICAgICBwdWJsaWMgc3RhdGljIHZvaWQgU2F2ZUljb0ZpbGUoc3RyaW5nIHBhdGgpCiAgICAgICAgewogICAgICAgICAgICB0cnkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgaW50W10gc2l6ZXMgPSBuZXcgaW50W10geyA2NCwgMzIgfTsKICAgICAgICAgICAgICAgIExpc3Q8Ynl0ZVtdPiBwbmdGcmFtZXMgPSBuZXcgTGlzdDxieXRlW10+KCk7CiAgICAgICAgICAgICAgICBmb3JlYWNoIChpbnQgc3ogaW4gc2l6ZXMpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgdXNpbmcgKEJpdG1hcCBibXAgPSBEcmF3UHJpbnRlckJpdG1hcChzeiwgZmFsc2UsIHRydWUpKQogICAgICAgICAgICAgICAgICAgIHVzaW5nIChNZW1vcnlTdHJlYW0gbXMgPSBuZXcgTWVtb3J5U3RyZWFtKCkpCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICBibXAuU2F2ZShtcywgSW1hZ2VGb3JtYXQuUG5nKTsKICAgICAgICAgICAgICAgICAgICAgICAgcG5nRnJhbWVzLkFkZChtcy5Ub0FycmF5KCkpOwogICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIH0KCiAgICAgICAgICAgICAgICB1c2luZyAoRmlsZVN0cmVhbSBmcyA9IG5ldyBGaWxlU3RyZWFtKHBhdGgsIEZpbGVNb2RlLkNyZWF0ZSwgRmlsZUFjY2Vzcy5Xcml0ZSkpCiAgICAgICAgICAgICAgICB1c2luZyAoQmluYXJ5V3JpdGVyIGJ3ID0gbmV3IEJpbmFyeVdyaXRlcihmcykpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgLy8gSUNPTkRJUiBoZWFkZXIKICAgICAgICAgICAgICAgICAgICBidy5Xcml0ZSgoc2hvcnQpMCk7IC8vIHJlc2VydmVkCiAgICAgICAgICAgICAgICAgICAgYncuV3JpdGUoKHNob3J0KTEpOyAvLyB0eXBlID0gSUNPCiAgICAgICAgICAgICAgICAgICAgYncuV3JpdGUoKHNob3J0KXNpemVzLkxlbmd0aCk7CgogICAgICAgICAgICAgICAgICAgIGludCBvZmZzZXQgPSA2ICsgKDE2ICogc2l6ZXMuTGVuZ3RoKTsKICAgICAgICAgICAgICAgICAgICBmb3IgKGludCBpID0gMDsgaSA8IHNpemVzLkxlbmd0aDsgaSsrKQogICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgaW50IHN6ID0gc2l6ZXNbaV07CiAgICAgICAgICAgICAgICAgICAgICAgIGJ5dGVbXSBkYXRhID0gcG5nRnJhbWVzW2ldOwogICAgICAgICAgICAgICAgICAgICAgICBidy5Xcml0ZSgoYnl0ZSkoc3ogPj0gMjU2ID8gMCA6IHN6KSk7CiAgICAgICAgICAgICAgICAgICAgICAgIGJ3LldyaXRlKChieXRlKShzeiA+PSAyNTYgPyAwIDogc3opKTsKICAgICAgICAgICAgICAgICAgICAgICAgYncuV3JpdGUoKGJ5dGUpMCk7IC8vIGNvbG9yIGNvdW50CiAgICAgICAgICAgICAgICAgICAgICAgIGJ3LldyaXRlKChieXRlKTApOyAvLyByZXNlcnZlZAogICAgICAgICAgICAgICAgICAgICAgICBidy5Xcml0ZSgoc2hvcnQpMSk7IC8vIHBsYW5lcwogICAgICAgICAgICAgICAgICAgICAgICBidy5Xcml0ZSgoc2hvcnQpMzIpOyAvLyBicHAKICAgICAgICAgICAgICAgICAgICAgICAgYncuV3JpdGUoZGF0YS5MZW5ndGgpOwogICAgICAgICAgICAgICAgICAgICAgICBidy5Xcml0ZShvZmZzZXQpOwogICAgICAgICAgICAgICAgICAgICAgICBvZmZzZXQgKz0gZGF0YS5MZW5ndGg7CiAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgICAgIGZvcmVhY2ggKGJ5dGVbXSBkYXRhIGluIHBuZ0ZyYW1lcykKICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgIGJ3LldyaXRlKGRhdGEpOwogICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgfQogICAgICAgICAgICBjYXRjaAogICAgICAgICAgICB7CiAgICAgICAgICAgIH0KICAgICAgICB9CiAgICB9CgogICAgaW50ZXJuYWwgc3RhdGljIGNsYXNzIFN5c3RlbUludGVncmF0aW9uCiAgICB7CiAgICAgICAgcHVibGljIHN0YXRpYyByZWFkb25seSBzdHJpbmcgSW5zdGFsbERpciA9IFBhdGguQ29tYmluZSgKICAgICAgICAgICAgRW52aXJvbm1lbnQuR2V0Rm9sZGVyUGF0aChFbnZpcm9ubWVudC5TcGVjaWFsRm9sZGVyLkxvY2FsQXBwbGljYXRpb25EYXRhKSwKICAgICAgICAgICAgIk5leHRTdHVkaW9NdWRyb25BZ2VudCIKICAgICAgICApOwogICAgICAgIHB1YmxpYyBzdGF0aWMgcmVhZG9ubHkgc3RyaW5nIEJhY2t1cERpciA9IFBhdGguQ29tYmluZSgKICAgICAgICAgICAgRW52aXJvbm1lbnQuR2V0Rm9sZGVyUGF0aChFbnZpcm9ubWVudC5TcGVjaWFsRm9sZGVyLkFwcGxpY2F0aW9uRGF0YSksCiAgICAgICAgICAgICJOZXh0U3R1ZGlvTXVkcm9uQWdlbnQiCiAgICAgICAgKTsKICAgICAgICBwdWJsaWMgc3RhdGljIHJlYWRvbmx5IHN0cmluZyBFeGVQYXRoID0gUGF0aC5Db21iaW5lKEluc3RhbGxEaXIsICJNdWRyb25BZ2VudC5leGUiKTsKICAgICAgICBwdWJsaWMgc3RhdGljIHJlYWRvbmx5IHN0cmluZyBJY29uUGF0aCA9IFBhdGguQ29tYmluZShJbnN0YWxsRGlyLCAibXVkcm9uLmljbyIpOwogICAgICAgIHB1YmxpYyBzdGF0aWMgcmVhZG9ubHkgc3RyaW5nIENvbmZpZ1BhdGggPSBQYXRoLkNvbWJpbmUoSW5zdGFsbERpciwgImNvbmZpZy5qc29uIik7CiAgICAgICAgcHVibGljIHN0YXRpYyByZWFkb25seSBzdHJpbmcgQmFja3VwQ29uZmlnUGF0aCA9IFBhdGguQ29tYmluZShCYWNrdXBEaXIsICJjb25maWcuanNvbiIpOwogICAgICAgIHB1YmxpYyBzdGF0aWMgcmVhZG9ubHkgc3RyaW5nIEJvb3RzdHJhcFBhdGggPSBQYXRoLkNvbWJpbmUoSW5zdGFsbERpciwgImJvb3RzdHJhcC5qc29uIik7CgogICAgICAgIHByaXZhdGUgY29uc3Qgc3RyaW5nIFJ1bktleVBhdGggPSBAIlNvZnR3YXJlXE1pY3Jvc29mdFxXaW5kb3dzXEN1cnJlbnRWZXJzaW9uXFJ1biI7CiAgICAgICAgcHJpdmF0ZSBjb25zdCBzdHJpbmcgUnVuVmFsdWVOYW1lID0gIk11ZHJvbiBQcmludCBBZ2VudCI7CiAgICAgICAgcHJpdmF0ZSBjb25zdCBzdHJpbmcgVW5pbnN0YWxsS2V5UGF0aCA9IEAiU29mdHdhcmVcTWljcm9zb2Z0XFdpbmRvd3NcQ3VycmVudFZlcnNpb25cVW5pbnN0YWxsXE5leHRTdHVkaW9NdWRyb25BZ2VudCI7CgogICAgICAgIHB1YmxpYyBzdGF0aWMgdm9pZCBFbnN1cmVEaXJlY3RvcmllcygpCiAgICAgICAgewogICAgICAgICAgICBpZiAoIURpcmVjdG9yeS5FeGlzdHMoSW5zdGFsbERpcikpIERpcmVjdG9yeS5DcmVhdGVEaXJlY3RvcnkoSW5zdGFsbERpcik7CiAgICAgICAgICAgIGlmICghRGlyZWN0b3J5LkV4aXN0cyhCYWNrdXBEaXIpKSBEaXJlY3RvcnkuQ3JlYXRlRGlyZWN0b3J5KEJhY2t1cERpcik7CiAgICAgICAgfQoKICAgICAgICBwdWJsaWMgc3RhdGljIHZvaWQgQ29weVNlbGZJZk5lZWRlZCgpCiAgICAgICAgewogICAgICAgICAgICB0cnkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgRW5zdXJlRGlyZWN0b3JpZXMoKTsKICAgICAgICAgICAgICAgIHN0cmluZyBjdXJyZW50RXhlID0gQXBwbGljYXRpb24uRXhlY3V0YWJsZVBhdGg7CiAgICAgICAgICAgICAgICBpZiAoIXN0cmluZy5FcXVhbHMoUGF0aC5HZXRGdWxsUGF0aChjdXJyZW50RXhlKSwgUGF0aC5HZXRGdWxsUGF0aChFeGVQYXRoKSwgU3RyaW5nQ29tcGFyaXNvbi5PcmRpbmFsSWdub3JlQ2FzZSkpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgRmlsZS5Db3B5KGN1cnJlbnRFeGUsIEV4ZVBhdGgsIHRydWUpOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICB9CiAgICAgICAgICAgIGNhdGNoCiAgICAgICAgICAgIHsKICAgICAgICAgICAgfQogICAgICAgIH0KCiAgICAgICAgcHVibGljIHN0YXRpYyB2b2lkIENyZWF0ZVNob3J0Y3V0KHN0cmluZyBzaG9ydGN1dFBhdGgsIHN0cmluZyB0YXJnZXRQYXRoLCBzdHJpbmcgYXJndW1lbnRzLCBzdHJpbmcgZGVzY3JpcHRpb24sIHN0cmluZyBpY29uTG9jYXRpb24pCiAgICAgICAgewogICAgICAgICAgICB0cnkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgVHlwZSBzaGVsbFR5cGUgPSBUeXBlLkdldFR5cGVGcm9tUHJvZ0lEKCJXU2NyaXB0LlNoZWxsIik7CiAgICAgICAgICAgICAgICBpZiAoc2hlbGxUeXBlID09IG51bGwpIHJldHVybjsKICAgICAgICAgICAgICAgIG9iamVjdCBzaGVsbCA9IEFjdGl2YXRvci5DcmVhdGVJbnN0YW5jZShzaGVsbFR5cGUpOwogICAgICAgICAgICAgICAgb2JqZWN0IHNob3J0Y3V0ID0gc2hlbGxUeXBlLkludm9rZU1lbWJlcigiQ3JlYXRlU2hvcnRjdXQiLCBCaW5kaW5nRmxhZ3MuSW52b2tlTWV0aG9kLCBudWxsLCBzaGVsbCwgbmV3IG9iamVjdFtdIHsgc2hvcnRjdXRQYXRoIH0pOwogICAgICAgICAgICAgICAgVHlwZSBzY1R5cGUgPSBzaG9ydGN1dC5HZXRUeXBlKCk7CiAgICAgICAgICAgICAgICBzY1R5cGUuSW52b2tlTWVtYmVyKCJUYXJnZXRQYXRoIiwgQmluZGluZ0ZsYWdzLlNldFByb3BlcnR5LCBudWxsLCBzaG9ydGN1dCwgbmV3IG9iamVjdFtdIHsgdGFyZ2V0UGF0aCB9KTsKICAgICAgICAgICAgICAgIHNjVHlwZS5JbnZva2VNZW1iZXIoIkFyZ3VtZW50cyIsIEJpbmRpbmdGbGFncy5TZXRQcm9wZXJ0eSwgbnVsbCwgc2hvcnRjdXQsIG5ldyBvYmplY3RbXSB7IGFyZ3VtZW50cyB9KTsKICAgICAgICAgICAgICAgIHNjVHlwZS5JbnZva2VNZW1iZXIoIldvcmtpbmdEaXJlY3RvcnkiLCBCaW5kaW5nRmxhZ3MuU2V0UHJvcGVydHksIG51bGwsIHNob3J0Y3V0LCBuZXcgb2JqZWN0W10geyBJbnN0YWxsRGlyIH0pOwogICAgICAgICAgICAgICAgc2NUeXBlLkludm9rZU1lbWJlcigiRGVzY3JpcHRpb24iLCBCaW5kaW5nRmxhZ3MuU2V0UHJvcGVydHksIG51bGwsIHNob3J0Y3V0LCBuZXcgb2JqZWN0W10geyBkZXNjcmlwdGlvbiB9KTsKICAgICAgICAgICAgICAgIHNjVHlwZS5JbnZva2VNZW1iZXIoIldpbmRvd1N0eWxlIiwgQmluZGluZ0ZsYWdzLlNldFByb3BlcnR5LCBudWxsLCBzaG9ydGN1dCwgbmV3IG9iamVjdFtdIHsgMSB9KTsKICAgICAgICAgICAgICAgIGlmICghc3RyaW5nLklzTnVsbE9yRW1wdHkoaWNvbkxvY2F0aW9uKSAmJiBGaWxlLkV4aXN0cyhpY29uTG9jYXRpb24pKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIHNjVHlwZS5JbnZva2VNZW1iZXIoIkljb25Mb2NhdGlvbiIsIEJpbmRpbmdGbGFncy5TZXRQcm9wZXJ0eSwgbnVsbCwgc2hvcnRjdXQsIG5ldyBvYmplY3RbXSB7IGljb25Mb2NhdGlvbiArICIsMCIgfSk7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICBzY1R5cGUuSW52b2tlTWVtYmVyKCJTYXZlIiwgQmluZGluZ0ZsYWdzLkludm9rZU1ldGhvZCwgbnVsbCwgc2hvcnRjdXQsIG51bGwpOwogICAgICAgICAgICB9CiAgICAgICAgICAgIGNhdGNoCiAgICAgICAgICAgIHsKICAgICAgICAgICAgfQogICAgICAgIH0KCiAgICAgICAgcHVibGljIHN0YXRpYyB2b2lkIFJlZ2lzdGVyUGVybWFuZW50SW5zdGFsbCgpCiAgICAgICAgewogICAgICAgICAgICB0cnkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgRW5zdXJlRGlyZWN0b3JpZXMoKTsKICAgICAgICAgICAgICAgIENvcHlTZWxmSWZOZWVkZWQoKTsKICAgICAgICAgICAgICAgIEljb25IZWxwZXIuU2F2ZUljb0ZpbGUoSWNvblBhdGgpOwoKICAgICAgICAgICAgICAgIHN0cmluZyB0YXJnZXQgPSBGaWxlLkV4aXN0cyhFeGVQYXRoKSA/IEV4ZVBhdGggOiBBcHBsaWNhdGlvbi5FeGVjdXRhYmxlUGF0aDsKCiAgICAgICAgICAgICAgICAvLyAxLiBEZXNrdG9wIHNob3J0Y3V0ICgiTXVkcm9uIikKICAgICAgICAgICAgICAgIHN0cmluZyBkZXNrdG9wID0gRW52aXJvbm1lbnQuR2V0Rm9sZGVyUGF0aChFbnZpcm9ubWVudC5TcGVjaWFsRm9sZGVyLkRlc2t0b3BEaXJlY3RvcnkpOwogICAgICAgICAgICAgICAgQ3JlYXRlU2hvcnRjdXQoUGF0aC5Db21iaW5lKGRlc2t0b3AsICJNdWRyb24ubG5rIiksIHRhcmdldCwgIiIsICJNdWRyb24gUHJpbnQgQWdlbnQiLCBJY29uUGF0aCk7CgogICAgICAgICAgICAgICAgLy8gMi4gU3RhcnQgTWVudSBzaG9ydGN1dAogICAgICAgICAgICAgICAgc3RyaW5nIHN0YXJ0TWVudSA9IFBhdGguQ29tYmluZShFbnZpcm9ubWVudC5HZXRGb2xkZXJQYXRoKEVudmlyb25tZW50LlNwZWNpYWxGb2xkZXIuUHJvZ3JhbXMpLCAiTXVkcm9uLmxuayIpOwogICAgICAgICAgICAgICAgQ3JlYXRlU2hvcnRjdXQoc3RhcnRNZW51LCB0YXJnZXQsICIiLCAiTXVkcm9uIFByaW50IEFnZW50IiwgSWNvblBhdGgpOwoKICAgICAgICAgICAgICAgIC8vIDMuIFRhc2sgTWFuYWdlciAtPiBTdGFydHVwIEFwcHMgUmVnaXN0cnkgZW50cnkKICAgICAgICAgICAgICAgIHVzaW5nIChSZWdpc3RyeUtleSBydW5LZXkgPSBSZWdpc3RyeS5DdXJyZW50VXNlci5DcmVhdGVTdWJLZXkoUnVuS2V5UGF0aCkpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgaWYgKHJ1bktleSAhPSBudWxsKQogICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgcnVuS2V5LlNldFZhbHVlKFJ1blZhbHVlTmFtZSwgIlwiIiArIHRhcmdldCArICJcIiAtLXNpbGVudCIsIFJlZ2lzdHJ5VmFsdWVLaW5kLlN0cmluZyk7CiAgICAgICAgICAgICAgICAgICAgICAgIC8vIEVuc3VyZSBXaW5kb3dzIGRpZCBub3QgbGVhdmUgb2xkIG5hbWUgYmVoaW5kCiAgICAgICAgICAgICAgICAgICAgICAgIHRyeSB7IHJ1bktleS5EZWxldGVWYWx1ZSgiTmV4dFN0dWRpb011ZHJvbkFnZW50IiwgZmFsc2UpOyB9IGNhdGNoIHsgfQogICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIH0KCiAgICAgICAgICAgICAgICAvLyA0LiBCYWNrdXAgU3RhcnR1cCBmb2xkZXIgc2hvcnRjdXQKICAgICAgICAgICAgICAgIHN0cmluZyBzdGFydHVwRGlyID0gRW52aXJvbm1lbnQuR2V0Rm9sZGVyUGF0aChFbnZpcm9ubWVudC5TcGVjaWFsRm9sZGVyLlN0YXJ0dXApOwogICAgICAgICAgICAgICAgQ3JlYXRlU2hvcnRjdXQoUGF0aC5Db21iaW5lKHN0YXJ0dXBEaXIsICJNdWRyb24ubG5rIiksIHRhcmdldCwgIi0tc2lsZW50IiwgIk11ZHJvbiBQcmludCBBZ2VudCAoQXV0by1TdGFydCkiLCBJY29uUGF0aCk7CiAgICAgICAgICAgICAgICB0cnkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBzdHJpbmcgb2xkTG5rID0gUGF0aC5Db21iaW5lKHN0YXJ0dXBEaXIsICJOZXh0U3R1ZGlvTXVkcm9uQWdlbnQubG5rIik7CiAgICAgICAgICAgICAgICAgICAgaWYgKEZpbGUuRXhpc3RzKG9sZExuaykpIEZpbGUuRGVsZXRlKG9sZExuayk7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICBjYXRjaCB7IH0KCiAgICAgICAgICAgICAgICAvLyA1LiBSZWdpc3RlciBpbiBXaW5kb3dzIEluc3RhbGxlZCBBcHBzCiAgICAgICAgICAgICAgICB1c2luZyAoUmVnaXN0cnlLZXkgdW5LZXkgPSBSZWdpc3RyeS5DdXJyZW50VXNlci5DcmVhdGVTdWJLZXkoVW5pbnN0YWxsS2V5UGF0aCkpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgaWYgKHVuS2V5ICE9IG51bGwpCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICB1bktleS5TZXRWYWx1ZSgiRGlzcGxheU5hbWUiLCAiTXVkcm9uIFByaW50IEFnZW50Iik7CiAgICAgICAgICAgICAgICAgICAgICAgIHVuS2V5LlNldFZhbHVlKCJQdWJsaXNoZXIiLCAiTmV4dFN0dWRpbyIpOwogICAgICAgICAgICAgICAgICAgICAgICB1bktleS5TZXRWYWx1ZSgiRGlzcGxheVZlcnNpb24iLCAiMi4wIik7CiAgICAgICAgICAgICAgICAgICAgICAgIHVuS2V5LlNldFZhbHVlKCJJbnN0YWxsTG9jYXRpb24iLCBJbnN0YWxsRGlyKTsKICAgICAgICAgICAgICAgICAgICAgICAgdW5LZXkuU2V0VmFsdWUoIkRpc3BsYXlJY29uIiwgSWNvblBhdGgpOwogICAgICAgICAgICAgICAgICAgICAgICB1bktleS5TZXRWYWx1ZSgiVW5pbnN0YWxsU3RyaW5nIiwgIlwiIiArIHRhcmdldCArICJcIiAtLXVuaW5zdGFsbCIpOwogICAgICAgICAgICAgICAgICAgICAgICB1bktleS5TZXRWYWx1ZSgiTm9Nb2RpZnkiLCAxLCBSZWdpc3RyeVZhbHVlS2luZC5EV29yZCk7CiAgICAgICAgICAgICAgICAgICAgICAgIHVuS2V5LlNldFZhbHVlKCJOb1JlcGFpciIsIDEsIFJlZ2lzdHJ5VmFsdWVLaW5kLkRXb3JkKTsKICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgIH0KICAgICAgICAgICAgY2F0Y2gKICAgICAgICAgICAgewogICAgICAgICAgICB9CiAgICAgICAgfQoKICAgICAgICBwdWJsaWMgc3RhdGljIGJvb2wgSXNBdXRvU3RhcnRSZWdpc3RlcmVkKCkKICAgICAgICB7CiAgICAgICAgICAgIHRyeQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICB1c2luZyAoUmVnaXN0cnlLZXkgcnVuS2V5ID0gUmVnaXN0cnkuQ3VycmVudFVzZXIuT3BlblN1YktleShSdW5LZXlQYXRoLCBmYWxzZSkpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgaWYgKHJ1bktleSAhPSBudWxsICYmIHJ1bktleS5HZXRWYWx1ZShSdW5WYWx1ZU5hbWUpICE9IG51bGwpCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICByZXR1cm4gdHJ1ZTsKICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgIH0KICAgICAgICAgICAgY2F0Y2ggeyB9CiAgICAgICAgICAgIHJldHVybiBmYWxzZTsKICAgICAgICB9CgogICAgICAgIHB1YmxpYyBzdGF0aWMgdm9pZCBSZW1vdmVQZXJtYW5lbnRJbnN0YWxsKCkKICAgICAgICB7CiAgICAgICAgICAgIHRyeQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICB1c2luZyAoUmVnaXN0cnlLZXkgcnVuS2V5ID0gUmVnaXN0cnkuQ3VycmVudFVzZXIuT3BlblN1YktleShSdW5LZXlQYXRoLCB0cnVlKSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBpZiAocnVuS2V5ICE9IG51bGwpCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICB0cnkgeyBydW5LZXkuRGVsZXRlVmFsdWUoUnVuVmFsdWVOYW1lLCBmYWxzZSk7IH0gY2F0Y2ggeyB9CiAgICAgICAgICAgICAgICAgICAgICAgIHRyeSB7IHJ1bktleS5EZWxldGVWYWx1ZSgiTmV4dFN0dWRpb011ZHJvbkFnZW50IiwgZmFsc2UpOyB9IGNhdGNoIHsgfQogICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIHRyeSB7IFJlZ2lzdHJ5LkN1cnJlbnRVc2VyLkRlbGV0ZVN1YktleVRyZWUoVW5pbnN0YWxsS2V5UGF0aCwgZmFsc2UpOyB9IGNhdGNoIHsgfQoKICAgICAgICAgICAgICAgIHN0cmluZ1tdIHNob3J0Y3V0cyA9IG5ldyBzdHJpbmdbXSB7CiAgICAgICAgICAgICAgICAgICAgUGF0aC5Db21iaW5lKEVudmlyb25tZW50LkdldEZvbGRlclBhdGgoRW52aXJvbm1lbnQuU3BlY2lhbEZvbGRlci5EZXNrdG9wRGlyZWN0b3J5KSwgIk11ZHJvbi5sbmsiKSwKICAgICAgICAgICAgICAgICAgICBQYXRoLkNvbWJpbmUoRW52aXJvbm1lbnQuR2V0Rm9sZGVyUGF0aChFbnZpcm9ubWVudC5TcGVjaWFsRm9sZGVyLlByb2dyYW1zKSwgIk11ZHJvbi5sbmsiKSwKICAgICAgICAgICAgICAgICAgICBQYXRoLkNvbWJpbmUoRW52aXJvbm1lbnQuR2V0Rm9sZGVyUGF0aChFbnZpcm9ubWVudC5TcGVjaWFsRm9sZGVyLlN0YXJ0dXApLCAiTXVkcm9uLmxuayIpLAogICAgICAgICAgICAgICAgICAgIFBhdGguQ29tYmluZShFbnZpcm9ubWVudC5HZXRGb2xkZXJQYXRoKEVudmlyb25tZW50LlNwZWNpYWxGb2xkZXIuU3RhcnR1cCksICJOZXh0U3R1ZGlvTXVkcm9uQWdlbnQubG5rIikKICAgICAgICAgICAgICAgIH07CiAgICAgICAgICAgICAgICBmb3JlYWNoIChzdHJpbmcgbG5rIGluIHNob3J0Y3V0cykKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICB0cnkgeyBpZiAoRmlsZS5FeGlzdHMobG5rKSkgRmlsZS5EZWxldGUobG5rKTsgfSBjYXRjaCB7IH0KICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgfQogICAgICAgICAgICBjYXRjaCB7IH0KICAgICAgICB9CiAgICB9CgogICAgaW50ZXJuYWwgc3RhdGljIGNsYXNzIENvbmZpZ1N0b3JlCiAgICB7CiAgICAgICAgcHJpdmF0ZSBzdGF0aWMgcmVhZG9ubHkgSmF2YVNjcmlwdFNlcmlhbGl6ZXIgSnNvbiA9IG5ldyBKYXZhU2NyaXB0U2VyaWFsaXplcigpOwoKICAgICAgICBwdWJsaWMgc3RhdGljIEFnZW50Q29uZmlnIExvYWQoKQogICAgICAgIHsKICAgICAgICAgICAgU3lzdGVtSW50ZWdyYXRpb24uRW5zdXJlRGlyZWN0b3JpZXMoKTsKICAgICAgICAgICAgQWdlbnRDb25maWcgY2ZnID0gVHJ5UmVhZChTeXN0ZW1JbnRlZ3JhdGlvbi5Db25maWdQYXRoKTsKICAgICAgICAgICAgaWYgKGNmZyA9PSBudWxsIHx8IHN0cmluZy5Jc051bGxPckVtcHR5KGNmZy5kZXZpY2VUb2tlbikpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIEFnZW50Q29uZmlnIGJhY2t1cCA9IFRyeVJlYWQoU3lzdGVtSW50ZWdyYXRpb24uQmFja3VwQ29uZmlnUGF0aCk7CiAgICAgICAgICAgICAgICBpZiAoYmFja3VwICE9IG51bGwgJiYgIXN0cmluZy5Jc051bGxPckVtcHR5KGJhY2t1cC5kZXZpY2VUb2tlbikpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgY2ZnID0gYmFja3VwOwogICAgICAgICAgICAgICAgICAgIFNhdmUoY2ZnKTsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgfQogICAgICAgICAgICBpZiAoY2ZnID09IG51bGwpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGNmZyA9IG5ldyBBZ2VudENvbmZpZygpOwogICAgICAgICAgICB9CgogICAgICAgICAgICAvLyBNZXJnZSBzZXJ2ZXJVcmwvcGFpcmluZ0NvZGUgZnJvbSBib290c3RyYXAuanNvbiAocGxhY2VkIGJ5IGluc3RhbGxlcikKICAgICAgICAgICAgQWdlbnRDb25maWcgYm9vdCA9IFRyeVJlYWQoU3lzdGVtSW50ZWdyYXRpb24uQm9vdHN0cmFwUGF0aCk7CiAgICAgICAgICAgIGlmIChib290ICE9IG51bGwpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGlmICghc3RyaW5nLklzTnVsbE9yRW1wdHkoYm9vdC5zZXJ2ZXJVcmwpKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIGNmZy5zZXJ2ZXJVcmwgPSBib290LnNlcnZlclVybC5UcmltKCkuVHJpbUVuZCgnLycpOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgaWYgKHN0cmluZy5Jc051bGxPckVtcHR5KGNmZy5kZXZpY2VUb2tlbikgJiYgIXN0cmluZy5Jc051bGxPckVtcHR5KGJvb3QucGFpcmluZ0NvZGUpKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIGNmZy5wYWlyaW5nQ29kZSA9IGJvb3QucGFpcmluZ0NvZGUuVHJpbSgpOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgaWYgKCFzdHJpbmcuSXNOdWxsT3JFbXB0eShib290LnNob3BOYW1lKSAmJiBzdHJpbmcuSXNOdWxsT3JFbXB0eShjZmcuZGV2aWNlVG9rZW4pKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIGNmZy5zaG9wTmFtZSA9IGJvb3Quc2hvcE5hbWUuVHJpbSgpOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICB9CgogICAgICAgICAgICBpZiAoc3RyaW5nLklzTnVsbE9yRW1wdHkoY2ZnLnNlcnZlclVybCkpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGNmZy5zZXJ2ZXJVcmwgPSAiaHR0cHM6Ly9uZXh0c3R1ZGlvLWFscGhhLnZlcmNlbC5hcHAiOwogICAgICAgICAgICB9CiAgICAgICAgICAgIHJldHVybiBjZmc7CiAgICAgICAgfQoKICAgICAgICBwcml2YXRlIHN0YXRpYyBBZ2VudENvbmZpZyBUcnlSZWFkKHN0cmluZyBwYXRoKQogICAgICAgIHsKICAgICAgICAgICAgdHJ5CiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGlmICghRmlsZS5FeGlzdHMocGF0aCkpIHJldHVybiBudWxsOwogICAgICAgICAgICAgICAgc3RyaW5nIHJhdyA9IEZpbGUuUmVhZEFsbFRleHQocGF0aCwgRW5jb2RpbmcuVVRGOCk7CiAgICAgICAgICAgICAgICBpZiAoc3RyaW5nLklzTnVsbE9yRW1wdHkocmF3KSkgcmV0dXJuIG51bGw7CiAgICAgICAgICAgICAgICByZXR1cm4gSnNvbi5EZXNlcmlhbGl6ZTxBZ2VudENvbmZpZz4ocmF3KTsKICAgICAgICAgICAgfQogICAgICAgICAgICBjYXRjaAogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICByZXR1cm4gbnVsbDsKICAgICAgICAgICAgfQogICAgICAgIH0KCiAgICAgICAgcHVibGljIHN0YXRpYyB2b2lkIFNhdmUoQWdlbnRDb25maWcgY2ZnKQogICAgICAgIHsKICAgICAgICAgICAgdHJ5CiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIFN5c3RlbUludGVncmF0aW9uLkVuc3VyZURpcmVjdG9yaWVzKCk7CiAgICAgICAgICAgICAgICBzdHJpbmcgcmF3ID0gSnNvbi5TZXJpYWxpemUoY2ZnKTsKICAgICAgICAgICAgICAgIEZpbGUuV3JpdGVBbGxUZXh0KFN5c3RlbUludGVncmF0aW9uLkNvbmZpZ1BhdGgsIHJhdywgRW5jb2RpbmcuVVRGOCk7CiAgICAgICAgICAgICAgICBGaWxlLldyaXRlQWxsVGV4dChTeXN0ZW1JbnRlZ3JhdGlvbi5CYWNrdXBDb25maWdQYXRoLCByYXcsIEVuY29kaW5nLlVURjgpOwogICAgICAgICAgICB9CiAgICAgICAgICAgIGNhdGNoCiAgICAgICAgICAgIHsKICAgICAgICAgICAgfQogICAgICAgIH0KICAgIH0KCiAgICBpbnRlcm5hbCBzdGF0aWMgY2xhc3MgUHJpbnRlckhlbHBlcgogICAgewogICAgICAgIHB1YmxpYyBzdGF0aWMgTGlzdDxQcmludGVyRW50cnk+IEdldEluc3RhbGxlZFByaW50ZXJzKCkKICAgICAgICB7CiAgICAgICAgICAgIExpc3Q8UHJpbnRlckVudHJ5PiBsaXN0ID0gbmV3IExpc3Q8UHJpbnRlckVudHJ5PigpOwogICAgICAgICAgICBzdHJpbmcgZGVmYXVsdE5hbWUgPSAiIjsKICAgICAgICAgICAgdHJ5CiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIFByaW50ZXJTZXR0aW5ncyBkZWZTZXR0aW5ncyA9IG5ldyBQcmludGVyU2V0dGluZ3MoKTsKICAgICAgICAgICAgICAgIGRlZmF1bHROYW1lID0gZGVmU2V0dGluZ3MuUHJpbnRlck5hbWUgPz8gIiI7CiAgICAgICAgICAgIH0KICAgICAgICAgICAgY2F0Y2ggeyB9CgogICAgICAgICAgICB0cnkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgZm9yZWFjaCAoc3RyaW5nIG5hbWUgaW4gUHJpbnRlclNldHRpbmdzLkluc3RhbGxlZFByaW50ZXJzKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIGlmIChzdHJpbmcuSXNOdWxsT3JFbXB0eShuYW1lKSkgY29udGludWU7CiAgICAgICAgICAgICAgICAgICAgc3RyaW5nIGlkID0gU2FuaXRpemVJZChuYW1lKTsKICAgICAgICAgICAgICAgICAgICBzdHJpbmcgbG93ZXIgPSBuYW1lLlRvTG93ZXJJbnZhcmlhbnQoKTsKICAgICAgICAgICAgICAgICAgICBib29sIGlzTW9ubyA9IGxvd2VyLkNvbnRhaW5zKCJtb25vIikgfHwgbG93ZXIuQ29udGFpbnMoImJ3IikgfHwgbG93ZXIuQ29udGFpbnMoImJsYWNrIikgfHwKICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIGxvd2VyLkNvbnRhaW5zKCJsYXNlcmpldCAxMCIpIHx8IGxvd2VyLkNvbnRhaW5zKCJtMTAwNSIpIHx8IGxvd2VyLkNvbnRhaW5zKCJsYnAyOTAwIik7CiAgICAgICAgICAgICAgICAgICAgYm9vbCBzdXBwb3J0c0NvbG9yID0gIWlzTW9ubzsKICAgICAgICAgICAgICAgICAgICBib29sIGNhbkR1cGxleCA9IGZhbHNlOwogICAgICAgICAgICAgICAgICAgIHRyeQogICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgUHJpbnRlclNldHRpbmdzIHBzID0gbmV3IFByaW50ZXJTZXR0aW5ncygpOwogICAgICAgICAgICAgICAgICAgICAgICBwcy5QcmludGVyTmFtZSA9IG5hbWU7CiAgICAgICAgICAgICAgICAgICAgICAgIGlmIChwcy5Jc1ZhbGlkKQogICAgICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICBjYW5EdXBsZXggPSBwcy5DYW5EdXBsZXg7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICBpZiAoIWlzTW9ubykgc3VwcG9ydHNDb2xvciA9IHBzLlN1cHBvcnRzQ29sb3I7CiAgICAgICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICAgICAgY2F0Y2ggeyB9CgogICAgICAgICAgICAgICAgICAgIFByaW50ZXJFbnRyeSBlbnRyeSA9IG5ldyBQcmludGVyRW50cnkoKTsKICAgICAgICAgICAgICAgICAgICBlbnRyeS5pZCA9IGlkOwogICAgICAgICAgICAgICAgICAgIGVudHJ5Lm5hbWUgPSBuYW1lOwogICAgICAgICAgICAgICAgICAgIGVudHJ5LnN0YXR1cyA9IFdpblNwb29sLkdldFByaW50ZXJTdGF0dXNTdHJpbmcobmFtZSk7CiAgICAgICAgICAgICAgICAgICAgZW50cnkudHlwZSA9IHN1cHBvcnRzQ29sb3IgPyAiYm90aCIgOiAiYnciOwogICAgICAgICAgICAgICAgICAgIGVudHJ5LnBhcGVyU2l6ZXMgPSBuZXcgc3RyaW5nW10geyAiQTQiLCAiTGVnYWwiIH07CiAgICAgICAgICAgICAgICAgICAgZW50cnkuZHVwbGV4U2l6ZXMgPSBjYW5EdXBsZXggPyBuZXcgc3RyaW5nW10geyAiQTQiIH0gOiBuZXcgc3RyaW5nW10geyB9OwogICAgICAgICAgICAgICAgICAgIGVudHJ5LmlzRGVmYXVsdCA9IHN0cmluZy5FcXVhbHMobmFtZSwgZGVmYXVsdE5hbWUsIFN0cmluZ0NvbXBhcmlzb24uT3JkaW5hbElnbm9yZUNhc2UpOwogICAgICAgICAgICAgICAgICAgIGxpc3QuQWRkKGVudHJ5KTsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgfQogICAgICAgICAgICBjYXRjaCB7IH0KICAgICAgICAgICAgcmV0dXJuIGxpc3Q7CiAgICAgICAgfQoKICAgICAgICBwcml2YXRlIHN0YXRpYyBzdHJpbmcgU2FuaXRpemVJZChzdHJpbmcgbmFtZSkKICAgICAgICB7CiAgICAgICAgICAgIFN0cmluZ0J1aWxkZXIgc2IgPSBuZXcgU3RyaW5nQnVpbGRlcigpOwogICAgICAgICAgICBib29sIGxhc3REYXNoID0gZmFsc2U7CiAgICAgICAgICAgIGZvcmVhY2ggKGNoYXIgYyBpbiBuYW1lLlRvTG93ZXJJbnZhcmlhbnQoKSkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgaWYgKChjID49ICdhJyAmJiBjIDw9ICd6JykgfHwgKGMgPj0gJzAnICYmIGMgPD0gJzknKSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBzYi5BcHBlbmQoYyk7CiAgICAgICAgICAgICAgICAgICAgbGFzdERhc2ggPSBmYWxzZTsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIGVsc2UgaWYgKCFsYXN0RGFzaCAmJiBzYi5MZW5ndGggPiAwKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIHNiLkFwcGVuZCgnLScpOwogICAgICAgICAgICAgICAgICAgIGxhc3REYXNoID0gdHJ1ZTsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgfQogICAgICAgICAgICBzdHJpbmcgcyA9IHNiLlRvU3RyaW5nKCkuVHJpbSgnLScpOwogICAgICAgICAgICByZXR1cm4gc3RyaW5nLklzTnVsbE9yRW1wdHkocykgPyAicHJpbnRlciIgOiBzOwogICAgICAgIH0KCiAgICAgICAgcHVibGljIHN0YXRpYyBib29sIElzVmlydHVhbFByaW50ZXIoc3RyaW5nIG5hbWUpCiAgICAgICAgewogICAgICAgICAgICBpZiAoc3RyaW5nLklzTnVsbE9yRW1wdHkobmFtZSkpIHJldHVybiB0cnVlOwogICAgICAgICAgICBzdHJpbmcgbiA9IG5hbWUuVG9Mb3dlckludmFyaWFudCgpOwogICAgICAgICAgICByZXR1cm4gbi5Db250YWlucygicHJpbnQgdG8gcGRmIikKICAgICAgICAgICAgICAgIHx8IG4uQ29udGFpbnMoInhwcyBkb2N1bWVudCIpCiAgICAgICAgICAgICAgICB8fCBuLkNvbnRhaW5zKCJvbmVub3RlIikKICAgICAgICAgICAgICAgIHx8IG4uQ29udGFpbnMoImZheCIpCiAgICAgICAgICAgICAgICB8fCBuLkNvbnRhaW5zKCJwZGYgd3JpdGVyIikKICAgICAgICAgICAgICAgIHx8IG4uQ29udGFpbnMoInBkZmNyZWF0b3IiKQogICAgICAgICAgICAgICAgfHwgbi5Db250YWlucygiY3V0ZXBkZiIpCiAgICAgICAgICAgICAgICB8fCBuLkNvbnRhaW5zKCJkb3BkZiIpCiAgICAgICAgICAgICAgICB8fCBuLkNvbnRhaW5zKCJuaXRybyBwZGYiKQogICAgICAgICAgICAgICAgfHwgbi5Db250YWlucygiZm94aXQgcmVhZGVyIHBkZiIpCiAgICAgICAgICAgICAgICB8fCBuLkNvbnRhaW5zKCJhZG9iZSBwZGYiKQogICAgICAgICAgICAgICAgfHwgbi5Db250YWlucygic2VuZCB0byIpOwogICAgICAgIH0KCiAgICAgICAgcHVibGljIHN0YXRpYyBzdHJpbmcgUGlja1BoeXNpY2FsUHJpbnRlcihzdHJpbmcgcHJlZmVycmVkTmFtZSkKICAgICAgICB7CiAgICAgICAgICAgIGlmICghc3RyaW5nLklzTnVsbE9yRW1wdHkocHJlZmVycmVkTmFtZSkgJiYgIUlzVmlydHVhbFByaW50ZXIocHJlZmVycmVkTmFtZSkpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIHJldHVybiBwcmVmZXJyZWROYW1lOwogICAgICAgICAgICB9CiAgICAgICAgICAgIHRyeQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBzdHJpbmcgZGVmTmFtZSA9IChuZXcgUHJpbnRlclNldHRpbmdzKCkpLlByaW50ZXJOYW1lOwogICAgICAgICAgICAgICAgaWYgKCFzdHJpbmcuSXNOdWxsT3JFbXB0eShkZWZOYW1lKSAmJiAhSXNWaXJ0dWFsUHJpbnRlcihkZWZOYW1lKSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICByZXR1cm4gZGVmTmFtZTsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgfQogICAgICAgICAgICBjYXRjaCB7IH0KCiAgICAgICAgICAgIHRyeQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBzdHJpbmcgZmlyc3RQaHlzaWNhbCA9ICIiOwogICAgICAgICAgICAgICAgZm9yZWFjaCAoc3RyaW5nIG5hbWUgaW4gUHJpbnRlclNldHRpbmdzLkluc3RhbGxlZFByaW50ZXJzKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIGlmIChzdHJpbmcuSXNOdWxsT3JFbXB0eShuYW1lKSB8fCBJc1ZpcnR1YWxQcmludGVyKG5hbWUpKSBjb250aW51ZTsKICAgICAgICAgICAgICAgICAgICBzdHJpbmcgbG93ZXIgPSBuYW1lLlRvTG93ZXJJbnZhcmlhbnQoKTsKICAgICAgICAgICAgICAgICAgICBpZiAobG93ZXIuQ29udGFpbnMoImNhbm9uIikgfHwgbG93ZXIuQ29udGFpbnMoImVwc29uIikgfHwgbG93ZXIuQ29udGFpbnMoImhwIikgfHwgbG93ZXIuQ29udGFpbnMoImJyb3RoZXIiKSkKICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgIHJldHVybiBuYW1lOwogICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgICAgICBpZiAoc3RyaW5nLklzTnVsbE9yRW1wdHkoZmlyc3RQaHlzaWNhbCkpIGZpcnN0UGh5c2ljYWwgPSBuYW1lOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgaWYgKCFzdHJpbmcuSXNOdWxsT3JFbXB0eShmaXJzdFBoeXNpY2FsKSkgcmV0dXJuIGZpcnN0UGh5c2ljYWw7CiAgICAgICAgICAgIH0KICAgICAgICAgICAgY2F0Y2ggeyB9CiAgICAgICAgICAgIHJldHVybiAiIjsKICAgICAgICB9CgogICAgICAgIHByaXZhdGUgc3RhdGljIHN0cmluZyBGaW5kU3VtYXRyYVBkZigpCiAgICAgICAgewogICAgICAgICAgICBzdHJpbmdbXSBjYW5kaWRhdGVzID0gbmV3IHN0cmluZ1tdIHsKICAgICAgICAgICAgICAgIFBhdGguQ29tYmluZShTeXN0ZW1JbnRlZ3JhdGlvbi5JbnN0YWxsRGlyLCAiU3VtYXRyYVBERi5leGUiKSwKICAgICAgICAgICAgICAgIFBhdGguQ29tYmluZShFbnZpcm9ubWVudC5HZXRGb2xkZXJQYXRoKEVudmlyb25tZW50LlNwZWNpYWxGb2xkZXIuTG9jYWxBcHBsaWNhdGlvbkRhdGEpLCBAIlN1bWF0cmFQREZcU3VtYXRyYVBERi5leGUiKSwKICAgICAgICAgICAgICAgIFBhdGguQ29tYmluZShFbnZpcm9ubWVudC5HZXRGb2xkZXJQYXRoKEVudmlyb25tZW50LlNwZWNpYWxGb2xkZXIuUHJvZ3JhbUZpbGVzKSwgQCJTdW1hdHJhUERGXFN1bWF0cmFQREYuZXhlIiksCiAgICAgICAgICAgICAgICBQYXRoLkNvbWJpbmUoRW52aXJvbm1lbnQuR2V0Rm9sZGVyUGF0aChFbnZpcm9ubWVudC5TcGVjaWFsRm9sZGVyLlByb2dyYW1GaWxlc1g4NiksIEAiU3VtYXRyYVBERlxTdW1hdHJhUERGLmV4ZSIpCiAgICAgICAgICAgIH07CiAgICAgICAgICAgIGZvcmVhY2ggKHN0cmluZyBjIGluIGNhbmRpZGF0ZXMpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIHRyeQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIGlmICghc3RyaW5nLklzTnVsbE9yRW1wdHkoYykgJiYgRmlsZS5FeGlzdHMoYykpCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICBGaWxlSW5mbyBmaSA9IG5ldyBGaWxlSW5mbyhjKTsKICAgICAgICAgICAgICAgICAgICAgICAgaWYgKGZpLkxlbmd0aCA+IDEwMDAwMCkgcmV0dXJuIGM7CiAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgY2F0Y2ggeyB9CiAgICAgICAgICAgIH0KICAgICAgICAgICAgcmV0dXJuIG51bGw7CiAgICAgICAgfQoKICAgICAgICBwcml2YXRlIHN0YXRpYyBib29sIEV4dHJhY3RaaXBXaXRoU2hlbGxDb20oc3RyaW5nIHppcFBhdGgsIHN0cmluZyBkZXN0RGlyKQogICAgICAgIHsKICAgICAgICAgICAgdHJ5CiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIFR5cGUgc2hlbGxUeXBlID0gVHlwZS5HZXRUeXBlRnJvbVByb2dJRCgiU2hlbGwuQXBwbGljYXRpb24iKTsKICAgICAgICAgICAgICAgIGlmIChzaGVsbFR5cGUgPT0gbnVsbCkgcmV0dXJuIGZhbHNlOwogICAgICAgICAgICAgICAgb2JqZWN0IHNoZWxsID0gQWN0aXZhdG9yLkNyZWF0ZUluc3RhbmNlKHNoZWxsVHlwZSk7CiAgICAgICAgICAgICAgICBvYmplY3Qgc3JjRm9sZGVyID0gc2hlbGxUeXBlLkludm9rZU1lbWJlcigiTmFtZVNwYWNlIiwgQmluZGluZ0ZsYWdzLkludm9rZU1ldGhvZCwgbnVsbCwgc2hlbGwsIG5ldyBvYmplY3RbXSB7IHppcFBhdGggfSk7CiAgICAgICAgICAgICAgICBvYmplY3QgZHN0Rm9sZGVyID0gc2hlbGxUeXBlLkludm9rZU1lbWJlcigiTmFtZVNwYWNlIiwgQmluZGluZ0ZsYWdzLkludm9rZU1ldGhvZCwgbnVsbCwgc2hlbGwsIG5ldyBvYmplY3RbXSB7IGRlc3REaXIgfSk7CiAgICAgICAgICAgICAgICBpZiAoc3JjRm9sZGVyID09IG51bGwgfHwgZHN0Rm9sZGVyID09IG51bGwpIHJldHVybiBmYWxzZTsKICAgICAgICAgICAgICAgIG9iamVjdCBpdGVtcyA9IHNyY0ZvbGRlci5HZXRUeXBlKCkuSW52b2tlTWVtYmVyKCJJdGVtcyIsIEJpbmRpbmdGbGFncy5JbnZva2VNZXRob2QsIG51bGwsIHNyY0ZvbGRlciwgbnVsbCk7CiAgICAgICAgICAgICAgICAvLyA0IChubyBwcm9ncmVzcyBVSSkgfCAxNiAoeWVzIHRvIGFsbCkgfCAxMDI0IChubyBlcnJvciBVSSkKICAgICAgICAgICAgICAgIGRzdEZvbGRlci5HZXRUeXBlKCkuSW52b2tlTWVtYmVyKCJDb3B5SGVyZSIsIEJpbmRpbmdGbGFncy5JbnZva2VNZXRob2QsIG51bGwsIGRzdEZvbGRlciwgbmV3IG9iamVjdFtdIHsgaXRlbXMsIDQgfCAxNiB8IDEwMjQgfSk7CiAgICAgICAgICAgICAgICBmb3IgKGludCBpID0gMDsgaSA8IDQwOyBpKyspCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgc3RyaW5nW10gZm91bmQgPSBEaXJlY3RvcnkuR2V0RmlsZXMoZGVzdERpciwgIlN1bWF0cmFQREYqLmV4ZSIsIFNlYXJjaE9wdGlvbi5BbGxEaXJlY3Rvcmllcyk7CiAgICAgICAgICAgICAgICAgICAgaWYgKGZvdW5kLkxlbmd0aCA+IDApCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICBGaWxlSW5mbyBmaSA9IG5ldyBGaWxlSW5mbyhmb3VuZFswXSk7CiAgICAgICAgICAgICAgICAgICAgICAgIGlmIChmaS5MZW5ndGggPiAxMDAwMDApIHJldHVybiB0cnVlOwogICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgICAgICBUaHJlYWQuU2xlZXAoMjUwKTsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgfQogICAgICAgICAgICBjYXRjaCB7IH0KICAgICAgICAgICAgcmV0dXJuIGZhbHNlOwogICAgICAgIH0KCiAgICAgICAgcHJpdmF0ZSBzdGF0aWMgcmVhZG9ubHkgb2JqZWN0IHN1bWF0cmFMb2NrID0gbmV3IG9iamVjdCgpOwoKICAgICAgICBwdWJsaWMgc3RhdGljIHN0cmluZyBFbnN1cmVTdW1hdHJhUGRmKCkKICAgICAgICB7CiAgICAgICAgICAgIHN0cmluZyBleGlzdGluZyA9IEZpbmRTdW1hdHJhUGRmKCk7CiAgICAgICAgICAgIGlmICghc3RyaW5nLklzTnVsbE9yRW1wdHkoZXhpc3RpbmcpKSByZXR1cm4gZXhpc3Rpbmc7CgogICAgICAgICAgICBsb2NrIChzdW1hdHJhTG9jaykKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgZXhpc3RpbmcgPSBGaW5kU3VtYXRyYVBkZigpOwogICAgICAgICAgICAgICAgaWYgKCFzdHJpbmcuSXNOdWxsT3JFbXB0eShleGlzdGluZykpIHJldHVybiBleGlzdGluZzsKCiAgICAgICAgICAgICAgICB0cnkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBTeXN0ZW1JbnRlZ3JhdGlvbi5FbnN1cmVEaXJlY3RvcmllcygpOwogICAgICAgICAgICAgICAgICAgIHN0cmluZyB6aXBQYXRoID0gUGF0aC5Db21iaW5lKFN5c3RlbUludGVncmF0aW9uLkluc3RhbGxEaXIsICJzdW1hdHJhLXRtcC56aXAiKTsKICAgICAgICAgICAgICAgICAgICBzdHJpbmcgZXh0cmFjdERpciA9IFBhdGguQ29tYmluZShTeXN0ZW1JbnRlZ3JhdGlvbi5JbnN0YWxsRGlyLCAic3VtYXRyYS10bXAiKTsKICAgICAgICAgICAgICAgICAgICBzdHJpbmcgb3V0RXhlID0gUGF0aC5Db21iaW5lKFN5c3RlbUludGVncmF0aW9uLkluc3RhbGxEaXIsICJTdW1hdHJhUERGLmV4ZSIpOwoKICAgICAgICAgICAgICAgICAgICBzdHJpbmdbXSB1cmxzID0gRW52aXJvbm1lbnQuSXM2NEJpdE9wZXJhdGluZ1N5c3RlbQogICAgICAgICAgICAgICAgICAgICAgICA/IG5ldyBzdHJpbmdbXSB7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICAiaHR0cHM6Ly93d3cuc3VtYXRyYXBkZnJlYWRlci5vcmcvZGwvcmVsLzMuNS4yL1N1bWF0cmFQREYtMy41LjItNjQuemlwIiwKICAgICAgICAgICAgICAgICAgICAgICAgICAgICJodHRwczovL3d3dy5zdW1hdHJhcGRmcmVhZGVyLm9yZy9kbC9yZWwvMy41LjIvU3VtYXRyYVBERi0zLjUuMi56aXAiCiAgICAgICAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgICAgICAgICA6IG5ldyBzdHJpbmdbXSB7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICAiaHR0cHM6Ly93d3cuc3VtYXRyYXBkZnJlYWRlci5vcmcvZGwvcmVsLzMuNS4yL1N1bWF0cmFQREYtMy41LjIuemlwIgogICAgICAgICAgICAgICAgICAgICAgICAgIH07CgogICAgICAgICAgICAgICAgICAgIHRyeSB7IFNlcnZpY2VQb2ludE1hbmFnZXIuU2VjdXJpdHlQcm90b2NvbCA9IChTZWN1cml0eVByb3RvY29sVHlwZSkoMzA3MiB8IDc2OCB8IDE5Mik7IH0gY2F0Y2ggeyB9CgogICAgICAgICAgICAgICAgICAgIGJvb2wgZG93bmxvYWRlZCA9IGZhbHNlOwogICAgICAgICAgICAgICAgICAgIGZvcmVhY2ggKHN0cmluZyB1cmwgaW4gdXJscykKICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgIHRyeQogICAgICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICBpZiAoRmlsZS5FeGlzdHMoemlwUGF0aCkpIEZpbGUuRGVsZXRlKHppcFBhdGgpOwogICAgICAgICAgICAgICAgICAgICAgICAgICAgSHR0cFdlYlJlcXVlc3QgcmVxID0gKEh0dHBXZWJSZXF1ZXN0KVdlYlJlcXVlc3QuQ3JlYXRlKHVybCk7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICByZXEuVXNlckFnZW50ID0gIk1vemlsbGEvNS4wIChXaW5kb3dzIE5UIDEwLjA7IFdpbjY0OyB4NjQpIjsKICAgICAgICAgICAgICAgICAgICAgICAgICAgIHJlcS5UaW1lb3V0ID0gNDUwMDA7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICByZXEuUmVhZFdyaXRlVGltZW91dCA9IDQ1MDAwOwogICAgICAgICAgICAgICAgICAgICAgICAgICAgcmVxLkFsbG93QXV0b1JlZGlyZWN0ID0gdHJ1ZTsKICAgICAgICAgICAgICAgICAgICAgICAgICAgIHVzaW5nIChIdHRwV2ViUmVzcG9uc2UgcmVzcCA9IChIdHRwV2ViUmVzcG9uc2UpcmVxLkdldFJlc3BvbnNlKCkpCiAgICAgICAgICAgICAgICAgICAgICAgICAgICB1c2luZyAoU3RyZWFtIHN0ID0gcmVzcC5HZXRSZXNwb25zZVN0cmVhbSgpKQogICAgICAgICAgICAgICAgICAgICAgICAgICAgdXNpbmcgKEZpbGVTdHJlYW0gZnMgPSBuZXcgRmlsZVN0cmVhbSh6aXBQYXRoLCBGaWxlTW9kZS5DcmVhdGUsIEZpbGVBY2Nlc3MuV3JpdGUpKQogICAgICAgICAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIGJ5dGVbXSBidWYgPSBuZXcgYnl0ZVs2NTUzNl07CiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgaW50IG47CiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgd2hpbGUgKChuID0gc3QuUmVhZChidWYsIDAsIGJ1Zi5MZW5ndGgpKSA+IDApCiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICBmcy5Xcml0ZShidWYsIDAsIG4pOwogICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgICAgICAgICAgICAgIGlmIChGaWxlLkV4aXN0cyh6aXBQYXRoKSAmJiBuZXcgRmlsZUluZm8oemlwUGF0aCkuTGVuZ3RoID4gMTAwMDAwKQogICAgICAgICAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIGRvd25sb2FkZWQgPSB0cnVlOwogICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIGJyZWFrOwogICAgICAgICAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICAgICAgICAgIGNhdGNoIHsgfQogICAgICAgICAgICAgICAgICAgIH0KCiAgICAgICAgICAgICAgICAgICAgaWYgKCFkb3dubG9hZGVkKSByZXR1cm4gbnVsbDsKCiAgICAgICAgICAgICAgICAgICAgaWYgKERpcmVjdG9yeS5FeGlzdHMoZXh0cmFjdERpcikpCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICB0cnkgeyBEaXJlY3RvcnkuRGVsZXRlKGV4dHJhY3REaXIsIHRydWUpOyB9IGNhdGNoIHsgfQogICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgICAgICBEaXJlY3RvcnkuQ3JlYXRlRGlyZWN0b3J5KGV4dHJhY3REaXIpOwoKICAgICAgICAgICAgICAgICAgICBib29sIGV4dHJhY3RlZCA9IEV4dHJhY3RaaXBXaXRoU2hlbGxDb20oemlwUGF0aCwgZXh0cmFjdERpcik7CiAgICAgICAgICAgICAgICAgICAgaWYgKCFleHRyYWN0ZWQpCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICBQcm9jZXNzU3RhcnRJbmZvIHBzaSA9IG5ldyBQcm9jZXNzU3RhcnRJbmZvKCk7CiAgICAgICAgICAgICAgICAgICAgICAgIHBzaS5GaWxlTmFtZSA9ICJwb3dlcnNoZWxsLmV4ZSI7CiAgICAgICAgICAgICAgICAgICAgICAgIHBzaS5Bcmd1bWVudHMgPSBzdHJpbmcuRm9ybWF0KAogICAgICAgICAgICAgICAgICAgICAgICAgICAgIi1Ob1Byb2ZpbGUgLUV4ZWN1dGlvblBvbGljeSBCeXBhc3MgLVdpbmRvd1N0eWxlIEhpZGRlbiAtQ29tbWFuZCBcIkV4cGFuZC1BcmNoaXZlIC1MaXRlcmFsUGF0aCAnezB9JyAtRGVzdGluYXRpb25QYXRoICd7MX0nIC1Gb3JjZVwiIiwKICAgICAgICAgICAgICAgICAgICAgICAgICAgIHppcFBhdGguUmVwbGFjZSgiJyIsICInJyIpLAogICAgICAgICAgICAgICAgICAgICAgICAgICAgZXh0cmFjdERpci5SZXBsYWNlKCInIiwgIicnIikKICAgICAgICAgICAgICAgICAgICAgICAgKTsKICAgICAgICAgICAgICAgICAgICAgICAgcHNpLldpbmRvd1N0eWxlID0gUHJvY2Vzc1dpbmRvd1N0eWxlLkhpZGRlbjsKICAgICAgICAgICAgICAgICAgICAgICAgcHNpLkNyZWF0ZU5vV2luZG93ID0gdHJ1ZTsKICAgICAgICAgICAgICAgICAgICAgICAgdXNpbmcgKFByb2Nlc3MgcCA9IFByb2Nlc3MuU3RhcnQocHNpKSkKICAgICAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICAgICAgaWYgKHAgIT0gbnVsbCkgcC5XYWl0Rm9yRXhpdCgzMDAwMCk7CiAgICAgICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgICAgICB9CgogICAgICAgICAgICAgICAgICAgIHN0cmluZ1tdIGZvdW5kID0gRGlyZWN0b3J5LkdldEZpbGVzKGV4dHJhY3REaXIsICJTdW1hdHJhUERGKi5leGUiLCBTZWFyY2hPcHRpb24uQWxsRGlyZWN0b3JpZXMpOwogICAgICAgICAgICAgICAgICAgIGlmIChmb3VuZC5MZW5ndGggPiAwICYmIG5ldyBGaWxlSW5mbyhmb3VuZFswXSkuTGVuZ3RoID4gMTAwMDAwKQogICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgRmlsZS5Db3B5KGZvdW5kWzBdLCBvdXRFeGUsIHRydWUpOwogICAgICAgICAgICAgICAgICAgIH0KCiAgICAgICAgICAgICAgICAgICAgdHJ5IHsgaWYgKEZpbGUuRXhpc3RzKHppcFBhdGgpKSBGaWxlLkRlbGV0ZSh6aXBQYXRoKTsgfSBjYXRjaCB7IH0KICAgICAgICAgICAgICAgICAgICB0cnkgeyBpZiAoRGlyZWN0b3J5LkV4aXN0cyhleHRyYWN0RGlyKSkgRGlyZWN0b3J5LkRlbGV0ZShleHRyYWN0RGlyLCB0cnVlKTsgfSBjYXRjaCB7IH0KCiAgICAgICAgICAgICAgICAgICAgaWYgKEZpbGUuRXhpc3RzKG91dEV4ZSkgJiYgbmV3IEZpbGVJbmZvKG91dEV4ZSkuTGVuZ3RoID4gMTAwMDAwKSByZXR1cm4gb3V0RXhlOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgY2F0Y2ggeyB9CiAgICAgICAgICAgICAgICByZXR1cm4gbnVsbDsKICAgICAgICAgICAgfQogICAgICAgIH0KCiAgICAgICAgcHJpdmF0ZSBzdGF0aWMgc3RyaW5nIEZpbmRBZG9iZVJlYWRlcigpCiAgICAgICAgewogICAgICAgICAgICBzdHJpbmdbXSBjYW5kaWRhdGVzID0gbmV3IHN0cmluZ1tdIHsKICAgICAgICAgICAgICAgIFBhdGguQ29tYmluZShFbnZpcm9ubWVudC5HZXRGb2xkZXJQYXRoKEVudmlyb25tZW50LlNwZWNpYWxGb2xkZXIuUHJvZ3JhbUZpbGVzKSwgQCJBZG9iZVxBY3JvYmF0IERDXEFjcm9iYXRcQWNyb2JhdC5leGUiKSwKICAgICAgICAgICAgICAgIFBhdGguQ29tYmluZShFbnZpcm9ubWVudC5HZXRGb2xkZXJQYXRoKEVudmlyb25tZW50LlNwZWNpYWxGb2xkZXIuUHJvZ3JhbUZpbGVzWDg2KSwgQCJBZG9iZVxBY3JvYmF0IFJlYWRlciBEQ1xSZWFkZXJcQWNyb1JkMzIuZXhlIiksCiAgICAgICAgICAgICAgICBQYXRoLkNvbWJpbmUoRW52aXJvbm1lbnQuR2V0Rm9sZGVyUGF0aChFbnZpcm9ubWVudC5TcGVjaWFsRm9sZGVyLlByb2dyYW1GaWxlcyksIEAiQWRvYmVcQWNyb2JhdCBSZWFkZXIgRENcUmVhZGVyXEFjcm9SZDMyLmV4ZSIpCiAgICAgICAgICAgIH07CiAgICAgICAgICAgIGZvcmVhY2ggKHN0cmluZyBjIGluIGNhbmRpZGF0ZXMpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGlmICghc3RyaW5nLklzTnVsbE9yRW1wdHkoYykgJiYgRmlsZS5FeGlzdHMoYykpIHJldHVybiBjOwogICAgICAgICAgICB9CiAgICAgICAgICAgIHJldHVybiBudWxsOwogICAgICAgIH0KCiAgICAgICAgcHVibGljIHN0YXRpYyB2b2lkIFByaW50RmlsZShzdHJpbmcgZmlsZVBhdGgsIHN0cmluZyBwcmludGVyTmFtZSwgaW50IGNvcGllcywgYm9vbCBpc0NvbG9yLCBib29sIGlzRHVwbGV4LCBzdHJpbmcgcGFwZXJTaXplLCBpbnQgcGFnZUNvdW50KQogICAgICAgIHsKICAgICAgICAgICAgaWYgKGNvcGllcyA8IDEpIGNvcGllcyA9IDE7CiAgICAgICAgICAgIHN0cmluZyB0YXJnZXRQcmludGVyID0gUGlja1BoeXNpY2FsUHJpbnRlcihwcmludGVyTmFtZSk7CiAgICAgICAgICAgIGlmIChzdHJpbmcuSXNOdWxsT3JFbXB0eSh0YXJnZXRQcmludGVyKSkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgdGhyb3cgbmV3IEV4Y2VwdGlvbigiTm8gcGh5c2ljYWwgcHJpbnRlciBmb3VuZCAodmlydHVhbCBQREYvWFBTL09uZU5vdGUgcHJpbnRlcnMgYXJlIGJsb2NrZWQgdG8gcHJldmVudCBTYXZlLUFzIHBvcHVwcykuIik7CiAgICAgICAgICAgIH0KCiAgICAgICAgICAgIHN0cmluZyBleHQgPSAoUGF0aC5HZXRFeHRlbnNpb24oZmlsZVBhdGgpID8/ICIiKS5Ub0xvd2VySW52YXJpYW50KCk7CiAgICAgICAgICAgIGJvb2wgaXNJbWFnZSA9IChleHQgPT0gIi5wbmciIHx8IGV4dCA9PSAiLmpwZyIgfHwgZXh0ID09ICIuanBlZyIgfHwgZXh0ID09ICIuYm1wIiB8fCBleHQgPT0gIi5naWYiKTsKCiAgICAgICAgICAgIGlmIChpc0ltYWdlKQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICB1c2luZyAoSW1hZ2UgaW1nID0gSW1hZ2UuRnJvbUZpbGUoZmlsZVBhdGgpKQogICAgICAgICAgICAgICAgdXNpbmcgKFByaW50RG9jdW1lbnQgZG9jID0gbmV3IFByaW50RG9jdW1lbnQoKSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBkb2MuUHJpbnRlclNldHRpbmdzLlByaW50ZXJOYW1lID0gdGFyZ2V0UHJpbnRlcjsKICAgICAgICAgICAgICAgICAgICBkb2MuUHJpbnRlclNldHRpbmdzLkNvcGllcyA9IChzaG9ydClNYXRoLk1pbig5OSwgY29waWVzKTsKICAgICAgICAgICAgICAgICAgICBkb2MuRGVmYXVsdFBhZ2VTZXR0aW5ncy5Db2xvciA9IGlzQ29sb3I7CiAgICAgICAgICAgICAgICAgICAgaWYgKGlzRHVwbGV4ICYmIGRvYy5QcmludGVyU2V0dGluZ3MuQ2FuRHVwbGV4KQogICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgZG9jLlByaW50ZXJTZXR0aW5ncy5EdXBsZXggPSBEdXBsZXguVmVydGljYWw7CiAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgICAgIGlmICghc3RyaW5nLklzTnVsbE9yRW1wdHkocGFwZXJTaXplKSkKICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgIGZvcmVhY2ggKFBhcGVyU2l6ZSBwcyBpbiBkb2MuUHJpbnRlclNldHRpbmdzLlBhcGVyU2l6ZXMpCiAgICAgICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgICAgIGlmIChzdHJpbmcuRXF1YWxzKHBzLlBhcGVyTmFtZSwgcGFwZXJTaXplLCBTdHJpbmdDb21wYXJpc29uLk9yZGluYWxJZ25vcmVDYXNlKSB8fAogICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIChwYXBlclNpemUgPT0gIkE0IiAmJiBwcy5LaW5kID09IFBhcGVyS2luZC5BNCkgfHwKICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAocGFwZXJTaXplID09ICJMZWdhbCIgJiYgcHMuS2luZCA9PSBQYXBlcktpbmQuTGVnYWwpIHx8CiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgKHBhcGVyU2l6ZSA9PSAiQTMiICYmIHBzLktpbmQgPT0gUGFwZXJLaW5kLkEzKSkKICAgICAgICAgICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICBkb2MuRGVmYXVsdFBhZ2VTZXR0aW5ncy5QYXBlclNpemUgPSBwczsKICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICBicmVhazsKICAgICAgICAgICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgICAgICBkb2MuUHJpbnRDb250cm9sbGVyID0gbmV3IFN0YW5kYXJkUHJpbnRDb250cm9sbGVyKCk7CiAgICAgICAgICAgICAgICAgICAgZG9jLlByaW50UGFnZSArPSBkZWxlZ2F0ZSAob2JqZWN0IHNlbmRlciwgUHJpbnRQYWdlRXZlbnRBcmdzIGUpCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICBSZWN0YW5nbGUgbSA9IGUuTWFyZ2luQm91bmRzOwogICAgICAgICAgICAgICAgICAgICAgICBpZiAoaW1nLldpZHRoID4gaW1nLkhlaWdodCAmJiBtLkhlaWdodCA+IG0uV2lkdGgpCiAgICAgICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgICAgIGUuUGFnZVNldHRpbmdzLkxhbmRzY2FwZSA9IHRydWU7CiAgICAgICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgICAgICAgICAgZmxvYXQgcmF0aW8gPSBNYXRoLk1pbigoZmxvYXQpbS5XaWR0aCAvIGltZy5XaWR0aCwgKGZsb2F0KW0uSGVpZ2h0IC8gaW1nLkhlaWdodCk7CiAgICAgICAgICAgICAgICAgICAgICAgIGludCB3ID0gKGludCkoaW1nLldpZHRoICogcmF0aW8pOwogICAgICAgICAgICAgICAgICAgICAgICBpbnQgaCA9IChpbnQpKGltZy5IZWlnaHQgKiByYXRpbyk7CiAgICAgICAgICAgICAgICAgICAgICAgIGludCB4ID0gbS5MZWZ0ICsgKG0uV2lkdGggLSB3KSAvIDI7CiAgICAgICAgICAgICAgICAgICAgICAgIGludCB5ID0gbS5Ub3AgKyAobS5IZWlnaHQgLSBoKSAvIDI7CiAgICAgICAgICAgICAgICAgICAgICAgIGUuR3JhcGhpY3MuRHJhd0ltYWdlKGltZywgbmV3IFJlY3RhbmdsZSh4LCB5LCB3LCBoKSk7CiAgICAgICAgICAgICAgICAgICAgICAgIGUuSGFzTW9yZVBhZ2VzID0gZmFsc2U7CiAgICAgICAgICAgICAgICAgICAgfTsKICAgICAgICAgICAgICAgICAgICBkb2MuUHJpbnQoKTsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIHJldHVybjsKICAgICAgICAgICAgfQoKICAgICAgICAgICAgaWYgKGV4dCA9PSAiLnBkZiIpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGludCBzYWZlUGFnZXMgPSBwYWdlQ291bnQgPiAwID8gcGFnZUNvdW50IDogMTsKICAgICAgICAgICAgICAgIGludCB3YWl0TXMgPSBNYXRoLk1heCg5MDAwMCwgTWF0aC5NaW4oNjAwMDAwLCA2MDAwMCArIChzYWZlUGFnZXMgKiBjb3BpZXMgKiA2MDAwKSkpOwogICAgICAgICAgICAgICAgc3RyaW5nIG5vcm1hbGl6ZWRQYXBlciA9ICIiOwogICAgICAgICAgICAgICAgaWYgKCFzdHJpbmcuSXNOdWxsT3JFbXB0eShwYXBlclNpemUpKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIGlmIChzdHJpbmcuRXF1YWxzKHBhcGVyU2l6ZSwgIkxlZ2FsIiwgU3RyaW5nQ29tcGFyaXNvbi5PcmRpbmFsSWdub3JlQ2FzZSkpIG5vcm1hbGl6ZWRQYXBlciA9ICJsZWdhbCI7CiAgICAgICAgICAgICAgICAgICAgZWxzZSBpZiAoc3RyaW5nLkVxdWFscyhwYXBlclNpemUsICJBNCIsIFN0cmluZ0NvbXBhcmlzb24uT3JkaW5hbElnbm9yZUNhc2UpKSBub3JtYWxpemVkUGFwZXIgPSAiQTQiOwogICAgICAgICAgICAgICAgICAgIGVsc2Ugbm9ybWFsaXplZFBhcGVyID0gcGFwZXJTaXplOwogICAgICAgICAgICAgICAgfQoKICAgICAgICAgICAgICAgIHN0cmluZyBzdW1hdHJhID0gRW5zdXJlU3VtYXRyYVBkZigpOwogICAgICAgICAgICAgICAgaWYgKCFzdHJpbmcuSXNOdWxsT3JFbXB0eShzdW1hdHJhKSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAvLyBOZXZlciBzcGVjaWZ5IGEgcGFnZSByYW5nZSBzbyBTdW1hdHJhUERGIHByaW50cyBBTEwgcGFnZXMgc2VxdWVudGlhbGx5LgogICAgICAgICAgICAgICAgICAgIHN0cmluZyBzZXR0aW5ncyA9IGNvcGllcyArICJ4LGZpdCI7CiAgICAgICAgICAgICAgICAgICAgc2V0dGluZ3MgKz0gaXNDb2xvciA/ICIsY29sb3IiIDogIixtb25vY2hyb21lIjsKICAgICAgICAgICAgICAgICAgICBzZXR0aW5ncyArPSBpc0R1cGxleCA/ICIsZHVwbGV4bG9uZyIgOiAiLHNpbXBsZXgiOwogICAgICAgICAgICAgICAgICAgIGlmICghc3RyaW5nLklzTnVsbE9yRW1wdHkobm9ybWFsaXplZFBhcGVyKSkgc2V0dGluZ3MgKz0gIixwYXBlcj0iICsgbm9ybWFsaXplZFBhcGVyOwoKICAgICAgICAgICAgICAgICAgICBQcm9jZXNzU3RhcnRJbmZvIHBzaSA9IG5ldyBQcm9jZXNzU3RhcnRJbmZvKCk7CiAgICAgICAgICAgICAgICAgICAgcHNpLkZpbGVOYW1lID0gc3VtYXRyYTsKICAgICAgICAgICAgICAgICAgICBwc2kuQXJndW1lbnRzID0gc3RyaW5nLkZvcm1hdCgiLXByaW50LXRvIFwiezB9XCIgLXByaW50LXNldHRpbmdzIFwiezF9XCIgLXNpbGVudCBcInsyfVwiIiwgdGFyZ2V0UHJpbnRlciwgc2V0dGluZ3MsIGZpbGVQYXRoKTsKICAgICAgICAgICAgICAgICAgICBwc2kuV2luZG93U3R5bGUgPSBQcm9jZXNzV2luZG93U3R5bGUuSGlkZGVuOwogICAgICAgICAgICAgICAgICAgIHBzaS5DcmVhdGVOb1dpbmRvdyA9IHRydWU7CiAgICAgICAgICAgICAgICAgICAgdXNpbmcgKFByb2Nlc3MgcHJvYyA9IFByb2Nlc3MuU3RhcnQocHNpKSkKICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgIGlmIChwcm9jICE9IG51bGwpIHByb2MuV2FpdEZvckV4aXQod2FpdE1zKTsKICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICAgICAgcmV0dXJuOwogICAgICAgICAgICAgICAgfQoKICAgICAgICAgICAgICAgIHN0cmluZyBhZG9iZSA9IEZpbmRBZG9iZVJlYWRlcigpOwogICAgICAgICAgICAgICAgaWYgKCFzdHJpbmcuSXNOdWxsT3JFbXB0eShhZG9iZSkpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgaW50IGFkb2JlV2FpdE1zID0gTWF0aC5NYXgoNjAwMDAsIE1hdGguTWluKDMwMDAwMCwgNDUwMDAgKyAoc2FmZVBhZ2VzICogNTAwMCkpKTsKICAgICAgICAgICAgICAgICAgICBmb3IgKGludCBpID0gMDsgaSA8IGNvcGllczsgaSsrKQogICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgUHJvY2Vzc1N0YXJ0SW5mbyBwc2kgPSBuZXcgUHJvY2Vzc1N0YXJ0SW5mbygpOwogICAgICAgICAgICAgICAgICAgICAgICBwc2kuRmlsZU5hbWUgPSBhZG9iZTsKICAgICAgICAgICAgICAgICAgICAgICAgcHNpLkFyZ3VtZW50cyA9IHN0cmluZy5Gb3JtYXQoIi9uIC90IFwiezB9XCIgXCJ7MX1cIiIsIGZpbGVQYXRoLCB0YXJnZXRQcmludGVyKTsKICAgICAgICAgICAgICAgICAgICAgICAgcHNpLldpbmRvd1N0eWxlID0gUHJvY2Vzc1dpbmRvd1N0eWxlLkhpZGRlbjsKICAgICAgICAgICAgICAgICAgICAgICAgcHNpLkNyZWF0ZU5vV2luZG93ID0gdHJ1ZTsKICAgICAgICAgICAgICAgICAgICAgICAgdXNpbmcgKFByb2Nlc3MgcHJvYyA9IFByb2Nlc3MuU3RhcnQocHNpKSkKICAgICAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICAgICAgaWYgKHByb2MgIT0gbnVsbCkgcHJvYy5XYWl0Rm9yRXhpdChhZG9iZVdhaXRNcyk7CiAgICAgICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICAgICAgcmV0dXJuOwogICAgICAgICAgICAgICAgfQoKICAgICAgICAgICAgICAgIHRocm93IG5ldyBFeGNlcHRpb24oIlNpbGVudCBQREYgZW5naW5lIChTdW1hdHJhUERGKSBjb3VsZCBub3QgYmUgZG93bmxvYWRlZC4gQ2hlY2sgaW50ZXJuZXQgY29ubmVjdGlvbi4iKTsKICAgICAgICAgICAgfQoKICAgICAgICAgICAgdGhyb3cgbmV3IEV4Y2VwdGlvbigiVW5zdXBwb3J0ZWQgZmlsZSB0eXBlIGZvciBzaWxlbnQgYXV0by1wcmludDogIiArIGV4dCk7CiAgICAgICAgfQogICAgfQoKICAgIGludGVybmFsIHN0YXRpYyBjbGFzcyBNdWRyb25BcGkKICAgIHsKICAgICAgICBwcml2YXRlIHN0YXRpYyByZWFkb25seSBKYXZhU2NyaXB0U2VyaWFsaXplciBKc29uID0gbmV3IEphdmFTY3JpcHRTZXJpYWxpemVyKCk7CgogICAgICAgIHN0YXRpYyBNdWRyb25BcGkoKQogICAgICAgIHsKICAgICAgICAgICAgdHJ5CiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIC8vIEVuYWJsZSBUTFMgMS4yICsgVExTIDEuMSArIFRMUyAxLjAKICAgICAgICAgICAgICAgIFNlcnZpY2VQb2ludE1hbmFnZXIuU2VjdXJpdHlQcm90b2NvbCA9IChTZWN1cml0eVByb3RvY29sVHlwZSkoMzA3MiB8IDc2OCB8IDE5Mik7CiAgICAgICAgICAgIH0KICAgICAgICAgICAgY2F0Y2gKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgdHJ5IHsgU2VydmljZVBvaW50TWFuYWdlci5TZWN1cml0eVByb3RvY29sID0gKFNlY3VyaXR5UHJvdG9jb2xUeXBlKTMwNzI7IH0gY2F0Y2ggeyB9CiAgICAgICAgICAgIH0KICAgICAgICAgICAgLy8gVHVyYm8gSFRUUCBzZXR0aW5nczogcmV1c2UgbGl2ZSBUTFMgc29ja2V0cywgc2tpcCBFeHBlY3Q6MTAwLWNvbnRpbnVlIGFuZCBOYWdsZSBkZWxheXMKICAgICAgICAgICAgdHJ5CiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIFNlcnZpY2VQb2ludE1hbmFnZXIuRGVmYXVsdENvbm5lY3Rpb25MaW1pdCA9IDE2OwogICAgICAgICAgICAgICAgU2VydmljZVBvaW50TWFuYWdlci5FeHBlY3QxMDBDb250aW51ZSA9IGZhbHNlOwogICAgICAgICAgICAgICAgU2VydmljZVBvaW50TWFuYWdlci5Vc2VOYWdsZUFsZ29yaXRobSA9IGZhbHNlOwogICAgICAgICAgICAgICAgU2VydmljZVBvaW50TWFuYWdlci5NYXhTZXJ2aWNlUG9pbnRJZGxlVGltZSA9IDYwMDAwOwogICAgICAgICAgICB9CiAgICAgICAgICAgIGNhdGNoIHsgfQogICAgICAgICAgICBKc29uLk1heEpzb25MZW5ndGggPSAyMCAqIDEwMjQgKiAxMDI0OwogICAgICAgIH0KCiAgICAgICAgcHJpdmF0ZSBzdGF0aWMgdm9pZCBBcHBseUF1dGhIZWFkZXJzKEh0dHBXZWJSZXF1ZXN0IHJlcSwgc3RyaW5nIGRldmljZUlkLCBzdHJpbmcgZGV2aWNlVG9rZW4pCiAgICAgICAgewogICAgICAgICAgICBpZiAoIXN0cmluZy5Jc051bGxPckVtcHR5KGRldmljZUlkKSkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgcmVxLkhlYWRlcnMuQWRkKCJ4LWRldmljZS1pZCIsIGRldmljZUlkKTsKICAgICAgICAgICAgfQogICAgICAgICAgICBpZiAoIXN0cmluZy5Jc051bGxPckVtcHR5KGRldmljZVRva2VuKSkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgcmVxLkhlYWRlcnMuQWRkKCJ4LWRldmljZS10b2tlbiIsIGRldmljZVRva2VuKTsKICAgICAgICAgICAgICAgIHJlcS5IZWFkZXJzLkFkZCgiQXV0aG9yaXphdGlvbiIsICJCZWFyZXIgIiArIGRldmljZVRva2VuKTsKICAgICAgICAgICAgfQogICAgICAgIH0KCiAgICAgICAgcHVibGljIHN0YXRpYyBEaWN0aW9uYXJ5PHN0cmluZywgb2JqZWN0PiBQb3N0SnNvbihzdHJpbmcgdXJsLCBvYmplY3QgcGF5bG9hZCwgc3RyaW5nIGRldmljZUlkLCBzdHJpbmcgZGV2aWNlVG9rZW4sIG91dCBzdHJpbmcgZXJyb3JNc2cpCiAgICAgICAgewogICAgICAgICAgICBlcnJvck1zZyA9ICIiOwogICAgICAgICAgICB0cnkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgc3RyaW5nIGJvZHkgPSBKc29uLlNlcmlhbGl6ZShwYXlsb2FkKTsKICAgICAgICAgICAgICAgIGJ5dGVbXSBieXRlcyA9IEVuY29kaW5nLlVURjguR2V0Qnl0ZXMoYm9keSk7CiAgICAgICAgICAgICAgICBIdHRwV2ViUmVxdWVzdCByZXEgPSAoSHR0cFdlYlJlcXVlc3QpV2ViUmVxdWVzdC5DcmVhdGUodXJsKTsKICAgICAgICAgICAgICAgIHJlcS5NZXRob2QgPSAiUE9TVCI7CiAgICAgICAgICAgICAgICByZXEuQ29udGVudFR5cGUgPSAiYXBwbGljYXRpb24vanNvbjsgY2hhcnNldD11dGYtOCI7CiAgICAgICAgICAgICAgICByZXEuQ29udGVudExlbmd0aCA9IGJ5dGVzLkxlbmd0aDsKICAgICAgICAgICAgICAgIHJlcS5LZWVwQWxpdmUgPSB0cnVlOwogICAgICAgICAgICAgICAgcmVxLlByb3h5ID0gbnVsbDsKICAgICAgICAgICAgICAgIHJlcS5UaW1lb3V0ID0gMTUwMDA7CiAgICAgICAgICAgICAgICByZXEuUmVhZFdyaXRlVGltZW91dCA9IDE1MDAwOwogICAgICAgICAgICAgICAgQXBwbHlBdXRoSGVhZGVycyhyZXEsIGRldmljZUlkLCBkZXZpY2VUb2tlbik7CiAgICAgICAgICAgICAgICB1c2luZyAoU3RyZWFtIHN0ID0gcmVxLkdldFJlcXVlc3RTdHJlYW0oKSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBzdC5Xcml0ZShieXRlcywgMCwgYnl0ZXMuTGVuZ3RoKTsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIHVzaW5nIChIdHRwV2ViUmVzcG9uc2UgcmVzcCA9IChIdHRwV2ViUmVzcG9uc2UpcmVxLkdldFJlc3BvbnNlKCkpCiAgICAgICAgICAgICAgICB1c2luZyAoU3RyZWFtUmVhZGVyIHNyID0gbmV3IFN0cmVhbVJlYWRlcihyZXNwLkdldFJlc3BvbnNlU3RyZWFtKCksIEVuY29kaW5nLlVURjgpKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIHN0cmluZyB0ZXh0ID0gc3IuUmVhZFRvRW5kKCk7CiAgICAgICAgICAgICAgICAgICAgcmV0dXJuIEpzb24uRGVzZXJpYWxpemU8RGljdGlvbmFyeTxzdHJpbmcsIG9iamVjdD4+KHRleHQpOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICB9CiAgICAgICAgICAgIGNhdGNoIChXZWJFeGNlcHRpb24gd2V4KQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBlcnJvck1zZyA9IEV4dHJhY3RXZWJFcnJvcih3ZXgpOwogICAgICAgICAgICAgICAgcmV0dXJuIG51bGw7CiAgICAgICAgICAgIH0KICAgICAgICAgICAgY2F0Y2ggKEV4Y2VwdGlvbiBleCkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgZXJyb3JNc2cgPSBleC5NZXNzYWdlOwogICAgICAgICAgICAgICAgcmV0dXJuIG51bGw7CiAgICAgICAgICAgIH0KICAgICAgICB9CgogICAgICAgIHB1YmxpYyBzdGF0aWMgRGljdGlvbmFyeTxzdHJpbmcsIG9iamVjdD4gR2V0SnNvbihzdHJpbmcgdXJsLCBzdHJpbmcgZGV2aWNlSWQsIHN0cmluZyBkZXZpY2VUb2tlbiwgb3V0IHN0cmluZyBlcnJvck1zZykKICAgICAgICB7CiAgICAgICAgICAgIGVycm9yTXNnID0gIiI7CiAgICAgICAgICAgIHRyeQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBIdHRwV2ViUmVxdWVzdCByZXEgPSAoSHR0cFdlYlJlcXVlc3QpV2ViUmVxdWVzdC5DcmVhdGUodXJsKTsKICAgICAgICAgICAgICAgIHJlcS5NZXRob2QgPSAiR0VUIjsKICAgICAgICAgICAgICAgIHJlcS5LZWVwQWxpdmUgPSB0cnVlOwogICAgICAgICAgICAgICAgcmVxLlByb3h5ID0gbnVsbDsKICAgICAgICAgICAgICAgIHJlcS5UaW1lb3V0ID0gMTAwMDA7CiAgICAgICAgICAgICAgICByZXEuUmVhZFdyaXRlVGltZW91dCA9IDEwMDAwOwogICAgICAgICAgICAgICAgQXBwbHlBdXRoSGVhZGVycyhyZXEsIGRldmljZUlkLCBkZXZpY2VUb2tlbik7CiAgICAgICAgICAgICAgICB1c2luZyAoSHR0cFdlYlJlc3BvbnNlIHJlc3AgPSAoSHR0cFdlYlJlc3BvbnNlKXJlcS5HZXRSZXNwb25zZSgpKQogICAgICAgICAgICAgICAgdXNpbmcgKFN0cmVhbVJlYWRlciBzciA9IG5ldyBTdHJlYW1SZWFkZXIocmVzcC5HZXRSZXNwb25zZVN0cmVhbSgpLCBFbmNvZGluZy5VVEY4KSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBzdHJpbmcgdGV4dCA9IHNyLlJlYWRUb0VuZCgpOwogICAgICAgICAgICAgICAgICAgIHJldHVybiBKc29uLkRlc2VyaWFsaXplPERpY3Rpb25hcnk8c3RyaW5nLCBvYmplY3Q+Pih0ZXh0KTsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgfQogICAgICAgICAgICBjYXRjaCAoV2ViRXhjZXB0aW9uIHdleCkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgZXJyb3JNc2cgPSBFeHRyYWN0V2ViRXJyb3Iod2V4KTsKICAgICAgICAgICAgICAgIHJldHVybiBudWxsOwogICAgICAgICAgICB9CiAgICAgICAgICAgIGNhdGNoIChFeGNlcHRpb24gZXgpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGVycm9yTXNnID0gZXguTWVzc2FnZTsKICAgICAgICAgICAgICAgIHJldHVybiBudWxsOwogICAgICAgICAgICB9CiAgICAgICAgfQoKICAgICAgICBwdWJsaWMgc3RhdGljIHN0cmluZyBEb3dubG9hZEZpbGUoc3RyaW5nIHVybCwgc3RyaW5nIG91dFBhdGgsIHN0cmluZyBkZXZpY2VJZCwgc3RyaW5nIGRldmljZVRva2VuKQogICAgICAgIHsKICAgICAgICAgICAgSHR0cFdlYlJlcXVlc3QgcmVxID0gKEh0dHBXZWJSZXF1ZXN0KVdlYlJlcXVlc3QuQ3JlYXRlKHVybCk7CiAgICAgICAgICAgIHJlcS5NZXRob2QgPSAiR0VUIjsKICAgICAgICAgICAgcmVxLktlZXBBbGl2ZSA9IHRydWU7CiAgICAgICAgICAgIHJlcS5Qcm94eSA9IG51bGw7CiAgICAgICAgICAgIHJlcS5UaW1lb3V0ID0gNDUwMDA7CiAgICAgICAgICAgIHJlcS5SZWFkV3JpdGVUaW1lb3V0ID0gNDUwMDA7CiAgICAgICAgICAgIEFwcGx5QXV0aEhlYWRlcnMocmVxLCBkZXZpY2VJZCwgZGV2aWNlVG9rZW4pOwogICAgICAgICAgICB1c2luZyAoSHR0cFdlYlJlc3BvbnNlIHJlc3AgPSAoSHR0cFdlYlJlc3BvbnNlKXJlcS5HZXRSZXNwb25zZSgpKQogICAgICAgICAgICB1c2luZyAoU3RyZWFtIGlucHV0ID0gcmVzcC5HZXRSZXNwb25zZVN0cmVhbSgpKQogICAgICAgICAgICB1c2luZyAoRmlsZVN0cmVhbSBvdXRwdXQgPSBuZXcgRmlsZVN0cmVhbShvdXRQYXRoLCBGaWxlTW9kZS5DcmVhdGUsIEZpbGVBY2Nlc3MuV3JpdGUsIEZpbGVTaGFyZS5Ob25lLCA2NTUzNikpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGJ5dGVbXSBidWYgPSBuZXcgYnl0ZVs2NTUzNl07CiAgICAgICAgICAgICAgICBpbnQgbjsKICAgICAgICAgICAgICAgIHdoaWxlICgobiA9IGlucHV0LlJlYWQoYnVmLCAwLCBidWYuTGVuZ3RoKSkgPiAwKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIG91dHB1dC5Xcml0ZShidWYsIDAsIG4pOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICB9CiAgICAgICAgICAgIHJldHVybiBvdXRQYXRoOwogICAgICAgIH0KCiAgICAgICAgcHJpdmF0ZSBzdGF0aWMgc3RyaW5nIEV4dHJhY3RXZWJFcnJvcihXZWJFeGNlcHRpb24gd2V4KQogICAgICAgIHsKICAgICAgICAgICAgdHJ5CiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGlmICh3ZXguUmVzcG9uc2UgIT0gbnVsbCkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICB1c2luZyAoU3RyZWFtUmVhZGVyIHNyID0gbmV3IFN0cmVhbVJlYWRlcih3ZXguUmVzcG9uc2UuR2V0UmVzcG9uc2VTdHJlYW0oKSwgRW5jb2RpbmcuVVRGOCkpCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICBzdHJpbmcgdGV4dCA9IHNyLlJlYWRUb0VuZCgpOwogICAgICAgICAgICAgICAgICAgICAgICB0cnkKICAgICAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICAgICAgRGljdGlvbmFyeTxzdHJpbmcsIG9iamVjdD4gb2JqID0gSnNvbi5EZXNlcmlhbGl6ZTxEaWN0aW9uYXJ5PHN0cmluZywgb2JqZWN0Pj4odGV4dCk7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICBpZiAob2JqICE9IG51bGwgJiYgb2JqLkNvbnRhaW5zS2V5KCJlcnJvciIpICYmIG9ialsiZXJyb3IiXSAhPSBudWxsKQogICAgICAgICAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIHJldHVybiBDb252ZXJ0LlRvU3RyaW5nKG9ialsiZXJyb3IiXSk7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgICAgICAgICAgY2F0Y2ggeyB9CiAgICAgICAgICAgICAgICAgICAgICAgIGlmICghc3RyaW5nLklzTnVsbE9yRW1wdHkodGV4dCkpIHJldHVybiB0ZXh0OwogICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgfQogICAgICAgICAgICBjYXRjaCB7IH0KICAgICAgICAgICAgcmV0dXJuIHdleC5NZXNzYWdlOwogICAgICAgIH0KICAgIH0KCiAgICBwdWJsaWMgY2xhc3MgUGFpcmluZ0Zvcm0gOiBGb3JtCiAgICB7CiAgICAgICAgcHJpdmF0ZSBUZXh0Qm94IHR4dFNlcnZlcjsKICAgICAgICBwcml2YXRlIFRleHRCb3ggdHh0Q29kZTsKICAgICAgICBwcml2YXRlIExhYmVsIGxibEVycm9yOwogICAgICAgIHByaXZhdGUgQnV0dG9uIGJ0bkNvbm5lY3Q7CiAgICAgICAgcHVibGljIEFnZW50Q29uZmlnIFJlc3VsdENvbmZpZzsKCiAgICAgICAgcHVibGljIFBhaXJpbmdGb3JtKEFnZW50Q29uZmlnIGluaXRpYWwpCiAgICAgICAgewogICAgICAgICAgICBUZXh0ID0gIk11ZHJvbiBQcmludCBBZ2VudCI7CiAgICAgICAgICAgIEZvcm1Cb3JkZXJTdHlsZSA9IEZvcm1Cb3JkZXJTdHlsZS5GaXhlZERpYWxvZzsKICAgICAgICAgICAgTWF4aW1pemVCb3ggPSBmYWxzZTsKICAgICAgICAgICAgTWluaW1pemVCb3ggPSBmYWxzZTsKICAgICAgICAgICAgU3RhcnRQb3NpdGlvbiA9IEZvcm1TdGFydFBvc2l0aW9uLkNlbnRlclNjcmVlbjsKICAgICAgICAgICAgQ2xpZW50U2l6ZSA9IG5ldyBTaXplKDQzMCwgMjYwKTsKICAgICAgICAgICAgQmFja0NvbG9yID0gQ29sb3IuV2hpdGU7CiAgICAgICAgICAgIEZvbnQgPSBuZXcgRm9udCgiU2Vnb2UgVUkiLCA5LjVmLCBGb250U3R5bGUuUmVndWxhcik7CiAgICAgICAgICAgIHRyeSB7IEljb24gPSBJY29uSGVscGVyLkNyZWF0ZVRyYXlJY29uKHRydWUpOyB9IGNhdGNoIHsgfQoKICAgICAgICAgICAgTGFiZWwgbGJsVGl0bGUgPSBuZXcgTGFiZWwoKTsKICAgICAgICAgICAgbGJsVGl0bGUuVGV4dCA9ICJDb25uZWN0IENvbXB1dGVyIHRvIE11ZHJvbiI7CiAgICAgICAgICAgIGxibFRpdGxlLkZvbnQgPSBuZXcgRm9udCgiU2Vnb2UgVUkiLCAxM2YsIEZvbnRTdHlsZS5Cb2xkKTsKICAgICAgICAgICAgbGJsVGl0bGUuRm9yZUNvbG9yID0gQ29sb3IuRnJvbUFyZ2IoMzcsIDk5LCAyMzUpOwogICAgICAgICAgICBsYmxUaXRsZS5Mb2NhdGlvbiA9IG5ldyBQb2ludCgyNCwgMTgpOwogICAgICAgICAgICBsYmxUaXRsZS5TaXplID0gbmV3IFNpemUoMzgwLCAyOCk7CiAgICAgICAgICAgIENvbnRyb2xzLkFkZChsYmxUaXRsZSk7CgogICAgICAgICAgICBMYWJlbCBsYmxTdWIgPSBuZXcgTGFiZWwoKTsKICAgICAgICAgICAgbGJsU3ViLlRleHQgPSAiT25lLXRpbWUgc2V0dXAuIEFmdGVyIGNvbm5lY3RpbmcsIGl0IHJ1bnMgYXV0b21hdGljYWxseSBvbiBzdGFydHVwLiI7CiAgICAgICAgICAgIGxibFN1Yi5Gb250ID0gbmV3IEZvbnQoIlNlZ29lIFVJIiwgOC41ZiwgRm9udFN0eWxlLlJlZ3VsYXIpOwogICAgICAgICAgICBsYmxTdWIuRm9yZUNvbG9yID0gQ29sb3IuRnJvbUFyZ2IoMTAwLCAxMTYsIDEzOSk7CiAgICAgICAgICAgIGxibFN1Yi5Mb2NhdGlvbiA9IG5ldyBQb2ludCgyNSwgNDYpOwogICAgICAgICAgICBsYmxTdWIuU2l6ZSA9IG5ldyBTaXplKDM4MCwgMTgpOwogICAgICAgICAgICBDb250cm9scy5BZGQobGJsU3ViKTsKCiAgICAgICAgICAgIExhYmVsIGxibFNlcnZlciA9IG5ldyBMYWJlbCgpOwogICAgICAgICAgICBsYmxTZXJ2ZXIuVGV4dCA9ICJTZXJ2ZXIgVVJMOiI7CiAgICAgICAgICAgIGxibFNlcnZlci5Mb2NhdGlvbiA9IG5ldyBQb2ludCgyNCwgNzYpOwogICAgICAgICAgICBsYmxTZXJ2ZXIuU2l6ZSA9IG5ldyBTaXplKDM4MCwgMTgpOwogICAgICAgICAgICBDb250cm9scy5BZGQobGJsU2VydmVyKTsKCiAgICAgICAgICAgIHR4dFNlcnZlciA9IG5ldyBUZXh0Qm94KCk7CiAgICAgICAgICAgIHR4dFNlcnZlci5UZXh0ID0gc3RyaW5nLklzTnVsbE9yRW1wdHkoaW5pdGlhbC5zZXJ2ZXJVcmwpID8gImh0dHBzOi8vbmV4dHN0dWRpby1hbHBoYS52ZXJjZWwuYXBwIiA6IGluaXRpYWwuc2VydmVyVXJsOwogICAgICAgICAgICB0eHRTZXJ2ZXIuTG9jYXRpb24gPSBuZXcgUG9pbnQoMjQsIDk2KTsKICAgICAgICAgICAgdHh0U2VydmVyLlNpemUgPSBuZXcgU2l6ZSgzODIsIDI2KTsKICAgICAgICAgICAgQ29udHJvbHMuQWRkKHR4dFNlcnZlcik7CgogICAgICAgICAgICBMYWJlbCBsYmxDb2RlID0gbmV3IExhYmVsKCk7CiAgICAgICAgICAgIGxibENvZGUuVGV4dCA9ICI2LURpZ2l0IFBhaXJpbmcgQ29kZSAoRGV2aWNlcyAtPiArIENvbm5lY3QgQ29tcHV0ZXIpOiI7CiAgICAgICAgICAgIGxibENvZGUuTG9jYXRpb24gPSBuZXcgUG9pbnQoMjQsIDEzMCk7CiAgICAgICAgICAgIGxibENvZGUuU2l6ZSA9IG5ldyBTaXplKDM4MCwgMTgpOwogICAgICAgICAgICBDb250cm9scy5BZGQobGJsQ29kZSk7CgogICAgICAgICAgICB0eHRDb2RlID0gbmV3IFRleHRCb3goKTsKICAgICAgICAgICAgdHh0Q29kZS5UZXh0ID0gaW5pdGlhbC5wYWlyaW5nQ29kZSA/PyAiIjsKICAgICAgICAgICAgdHh0Q29kZS5Gb250ID0gbmV3IEZvbnQoIkNvbnNvbGFzIiwgMTNmLCBGb250U3R5bGUuQm9sZCk7CiAgICAgICAgICAgIHR4dENvZGUuVGV4dEFsaWduID0gSG9yaXpvbnRhbEFsaWdubWVudC5DZW50ZXI7CiAgICAgICAgICAgIHR4dENvZGUuTWF4TGVuZ3RoID0gODsKICAgICAgICAgICAgdHh0Q29kZS5Mb2NhdGlvbiA9IG5ldyBQb2ludCgyNCwgMTUwKTsKICAgICAgICAgICAgdHh0Q29kZS5TaXplID0gbmV3IFNpemUoMzgyLCAzMCk7CiAgICAgICAgICAgIENvbnRyb2xzLkFkZCh0eHRDb2RlKTsKCiAgICAgICAgICAgIGxibEVycm9yID0gbmV3IExhYmVsKCk7CiAgICAgICAgICAgIGxibEVycm9yLlRleHQgPSAiIjsKICAgICAgICAgICAgbGJsRXJyb3IuRm9yZUNvbG9yID0gQ29sb3IuRnJvbUFyZ2IoMjIwLCAzOCwgMzgpOwogICAgICAgICAgICBsYmxFcnJvci5Gb250ID0gbmV3IEZvbnQoIlNlZ29lIFVJIiwgOC41ZiwgRm9udFN0eWxlLlJlZ3VsYXIpOwogICAgICAgICAgICBsYmxFcnJvci5Mb2NhdGlvbiA9IG5ldyBQb2ludCgyNCwgMTg0KTsKICAgICAgICAgICAgbGJsRXJyb3IuU2l6ZSA9IG5ldyBTaXplKDM4MiwgMjApOwogICAgICAgICAgICBDb250cm9scy5BZGQobGJsRXJyb3IpOwoKICAgICAgICAgICAgYnRuQ29ubmVjdCA9IG5ldyBCdXR0b24oKTsKICAgICAgICAgICAgYnRuQ29ubmVjdC5UZXh0ID0gIkNvbm5lY3QgQWdlbnQiOwogICAgICAgICAgICBidG5Db25uZWN0LkJhY2tDb2xvciA9IENvbG9yLkZyb21BcmdiKDM3LCA5OSwgMjM1KTsKICAgICAgICAgICAgYnRuQ29ubmVjdC5Gb3JlQ29sb3IgPSBDb2xvci5XaGl0ZTsKICAgICAgICAgICAgYnRuQ29ubmVjdC5GbGF0U3R5bGUgPSBGbGF0U3R5bGUuRmxhdDsKICAgICAgICAgICAgYnRuQ29ubmVjdC5GbGF0QXBwZWFyYW5jZS5Cb3JkZXJTaXplID0gMDsKICAgICAgICAgICAgYnRuQ29ubmVjdC5Gb250ID0gbmV3IEZvbnQoIlNlZ29lIFVJIiwgOS41ZiwgRm9udFN0eWxlLkJvbGQpOwogICAgICAgICAgICBidG5Db25uZWN0LkxvY2F0aW9uID0gbmV3IFBvaW50KDI0LCAyMDgpOwogICAgICAgICAgICBidG5Db25uZWN0LlNpemUgPSBuZXcgU2l6ZSgxOTAsIDM2KTsKICAgICAgICAgICAgYnRuQ29ubmVjdC5DbGljayArPSBPbkNvbm5lY3RDbGljazsKICAgICAgICAgICAgQ29udHJvbHMuQWRkKGJ0bkNvbm5lY3QpOwoKICAgICAgICAgICAgQnV0dG9uIGJ0bkNhbmNlbCA9IG5ldyBCdXR0b24oKTsKICAgICAgICAgICAgYnRuQ2FuY2VsLlRleHQgPSAiQ2FuY2VsIjsKICAgICAgICAgICAgYnRuQ2FuY2VsLkZsYXRTdHlsZSA9IEZsYXRTdHlsZS5GbGF0OwogICAgICAgICAgICBidG5DYW5jZWwuTG9jYXRpb24gPSBuZXcgUG9pbnQoMjI2LCAyMDgpOwogICAgICAgICAgICBidG5DYW5jZWwuU2l6ZSA9IG5ldyBTaXplKDE4MCwgMzYpOwogICAgICAgICAgICBidG5DYW5jZWwuQ2xpY2sgKz0gZGVsZWdhdGUgeyBEaWFsb2dSZXN1bHQgPSBEaWFsb2dSZXN1bHQuQ2FuY2VsOyBDbG9zZSgpOyB9OwogICAgICAgICAgICBDb250cm9scy5BZGQoYnRuQ2FuY2VsKTsKCiAgICAgICAgICAgIEFjY2VwdEJ1dHRvbiA9IGJ0bkNvbm5lY3Q7CiAgICAgICAgICAgIENhbmNlbEJ1dHRvbiA9IGJ0bkNhbmNlbDsKICAgICAgICAgICAgUmVzdWx0Q29uZmlnID0gaW5pdGlhbDsKICAgICAgICB9CgogICAgICAgIHByaXZhdGUgdm9pZCBPbkNvbm5lY3RDbGljayhvYmplY3Qgc2VuZGVyLCBFdmVudEFyZ3MgZSkKICAgICAgICB7CiAgICAgICAgICAgIHN0cmluZyBzZXJ2ZXIgPSB0eHRTZXJ2ZXIuVGV4dC5UcmltKCkuVHJpbUVuZCgnLycpOwogICAgICAgICAgICBzdHJpbmcgY29kZSA9IHR4dENvZGUuVGV4dC5UcmltKCkuUmVwbGFjZSgiICIsICIiKS5SZXBsYWNlKCItIiwgIiIpOwogICAgICAgICAgICBpZiAoc3RyaW5nLklzTnVsbE9yRW1wdHkoc2VydmVyKSB8fCAhc2VydmVyLlN0YXJ0c1dpdGgoImh0dHAiLCBTdHJpbmdDb21wYXJpc29uLk9yZGluYWxJZ25vcmVDYXNlKSkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgbGJsRXJyb3IuVGV4dCA9ICJQbGVhc2UgZW50ZXIgYSB2YWxpZCBTZXJ2ZXIgVVJMIChodHRwczovLy4uLikuIjsKICAgICAgICAgICAgICAgIHJldHVybjsKICAgICAgICAgICAgfQogICAgICAgICAgICBpZiAoY29kZS5MZW5ndGggIT0gNikKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgbGJsRXJyb3IuVGV4dCA9ICJQbGVhc2UgZW50ZXIgdGhlIDYtZGlnaXQgcGFpcmluZyBjb2RlLiI7CiAgICAgICAgICAgICAgICByZXR1cm47CiAgICAgICAgICAgIH0KCiAgICAgICAgICAgIGJ0bkNvbm5lY3QuRW5hYmxlZCA9IGZhbHNlOwogICAgICAgICAgICBidG5Db25uZWN0LlRleHQgPSAiQ29ubmVjdGluZy4uLiI7CiAgICAgICAgICAgIGxibEVycm9yLlRleHQgPSAiIjsKICAgICAgICAgICAgQXBwbGljYXRpb24uRG9FdmVudHMoKTsKCiAgICAgICAgICAgIERpY3Rpb25hcnk8c3RyaW5nLCBvYmplY3Q+IHBheWxvYWQgPSBuZXcgRGljdGlvbmFyeTxzdHJpbmcsIG9iamVjdD4oKTsKICAgICAgICAgICAgcGF5bG9hZFsiY29kZSJdID0gY29kZTsKICAgICAgICAgICAgcGF5bG9hZFsiZGV2aWNlTmFtZSJdID0gRW52aXJvbm1lbnQuTWFjaGluZU5hbWU7CiAgICAgICAgICAgIHBheWxvYWRbInBsYXRmb3JtIl0gPSAiV2luZG93cyI7CiAgICAgICAgICAgIHBheWxvYWRbImFnZW50VmVyc2lvbiJdID0gIjIuMCI7CiAgICAgICAgICAgIHBheWxvYWRbInByaW50ZXJzIl0gPSBQcmludGVySGVscGVyLkdldEluc3RhbGxlZFByaW50ZXJzKCk7CgogICAgICAgICAgICBzdHJpbmcgZXJyOwogICAgICAgICAgICBEaWN0aW9uYXJ5PHN0cmluZywgb2JqZWN0PiByZXNwID0gTXVkcm9uQXBpLlBvc3RKc29uKHNlcnZlciArICIvYXBpL211ZHJvbi9hZ2VudC9wYWlyIiwgcGF5bG9hZCwgIiIsICIiLCBvdXQgZXJyKTsKICAgICAgICAgICAgaWYgKHJlc3AgIT0gbnVsbCAmJiByZXNwLkNvbnRhaW5zS2V5KCJkZXZpY2VUb2tlbiIpICYmIHJlc3AuQ29udGFpbnNLZXkoImRldmljZUlkIikpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIFJlc3VsdENvbmZpZy5zZXJ2ZXJVcmwgPSBzZXJ2ZXI7CiAgICAgICAgICAgICAgICBSZXN1bHRDb25maWcuZGV2aWNlSWQgPSBDb252ZXJ0LlRvU3RyaW5nKHJlc3BbImRldmljZUlkIl0pOwogICAgICAgICAgICAgICAgUmVzdWx0Q29uZmlnLmRldmljZVRva2VuID0gQ29udmVydC5Ub1N0cmluZyhyZXNwWyJkZXZpY2VUb2tlbiJdKTsKICAgICAgICAgICAgICAgIFJlc3VsdENvbmZpZy5wYWlyaW5nQ29kZSA9ICIiOwogICAgICAgICAgICAgICAgaWYgKHJlc3AuQ29udGFpbnNLZXkoInNob3BOYW1lIikgJiYgcmVzcFsic2hvcE5hbWUiXSAhPSBudWxsKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIFJlc3VsdENvbmZpZy5zaG9wTmFtZSA9IENvbnZlcnQuVG9TdHJpbmcocmVzcFsic2hvcE5hbWUiXSk7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICBDb25maWdTdG9yZS5TYXZlKFJlc3VsdENvbmZpZyk7CiAgICAgICAgICAgICAgICBTeXN0ZW1JbnRlZ3JhdGlvbi5SZWdpc3RlclBlcm1hbmVudEluc3RhbGwoKTsKICAgICAgICAgICAgICAgIERpYWxvZ1Jlc3VsdCA9IERpYWxvZ1Jlc3VsdC5PSzsKICAgICAgICAgICAgICAgIENsb3NlKCk7CiAgICAgICAgICAgIH0KICAgICAgICAgICAgZWxzZQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBidG5Db25uZWN0LkVuYWJsZWQgPSB0cnVlOwogICAgICAgICAgICAgICAgYnRuQ29ubmVjdC5UZXh0ID0gIkNvbm5lY3QgQWdlbnQiOwogICAgICAgICAgICAgICAgbGJsRXJyb3IuVGV4dCA9IHN0cmluZy5Jc051bGxPckVtcHR5KGVycikgPyAiQ29ubmVjdGlvbiBmYWlsZWQuIENoZWNrIGNvZGUgJiBpbnRlcm5ldC4iIDogZXJyOwogICAgICAgICAgICB9CiAgICAgICAgfQogICAgfQoKICAgIHB1YmxpYyBjbGFzcyBTdGF0dXNGb3JtIDogRm9ybQogICAgewogICAgICAgIHByaXZhdGUgTGFiZWwgbGJsU3RhdHVzOwogICAgICAgIHByaXZhdGUgTGFiZWwgbGJsUHJpbnRlcnM7CiAgICAgICAgcHJpdmF0ZSBCdXR0b24gYnRuUGF1c2U7CiAgICAgICAgcHJpdmF0ZSBBZ2VudENvbnRleHQgY3R4OwoKICAgICAgICBwdWJsaWMgU3RhdHVzRm9ybShBZ2VudENvbnRleHQgY29udGV4dCkKICAgICAgICB7CiAgICAgICAgICAgIGN0eCA9IGNvbnRleHQ7CiAgICAgICAgICAgIFRleHQgPSAiTXVkcm9uIFByaW50IEFnZW50IjsKICAgICAgICAgICAgRm9ybUJvcmRlclN0eWxlID0gRm9ybUJvcmRlclN0eWxlLkZpeGVkRGlhbG9nOwogICAgICAgICAgICBNYXhpbWl6ZUJveCA9IGZhbHNlOwogICAgICAgICAgICBNaW5pbWl6ZUJveCA9IGZhbHNlOwogICAgICAgICAgICBTdGFydFBvc2l0aW9uID0gRm9ybVN0YXJ0UG9zaXRpb24uQ2VudGVyU2NyZWVuOwogICAgICAgICAgICBDbGllbnRTaXplID0gbmV3IFNpemUoNDIwLCAyOTApOwogICAgICAgICAgICBCYWNrQ29sb3IgPSBDb2xvci5XaGl0ZTsKICAgICAgICAgICAgRm9udCA9IG5ldyBGb250KCJTZWdvZSBVSSIsIDkuNWYsIEZvbnRTdHlsZS5SZWd1bGFyKTsKICAgICAgICAgICAgdHJ5IHsgSWNvbiA9IEljb25IZWxwZXIuQ3JlYXRlVHJheUljb24odHJ1ZSk7IH0gY2F0Y2ggeyB9CgogICAgICAgICAgICBQaWN0dXJlQm94IHBiID0gbmV3IFBpY3R1cmVCb3goKTsKICAgICAgICAgICAgcGIuSW1hZ2UgPSBJY29uSGVscGVyLkRyYXdQcmludGVyQml0bWFwKDQ4LCB0cnVlLCBjdHguSXNDb25uZWN0ZWQgJiYgIWN0eC5Db25maWcuYXV0b1ByaW50UGF1c2VkKTsKICAgICAgICAgICAgcGIuTG9jYXRpb24gPSBuZXcgUG9pbnQoMjAsIDE4KTsKICAgICAgICAgICAgcGIuU2l6ZSA9IG5ldyBTaXplKDQ4LCA0OCk7CiAgICAgICAgICAgIHBiLlNpemVNb2RlID0gUGljdHVyZUJveFNpemVNb2RlLlN0cmV0Y2hJbWFnZTsKICAgICAgICAgICAgQ29udHJvbHMuQWRkKHBiKTsKCiAgICAgICAgICAgIExhYmVsIGxibFRpdGxlID0gbmV3IExhYmVsKCk7CiAgICAgICAgICAgIGxibFRpdGxlLlRleHQgPSAiTXVkcm9uIFByaW50IEFnZW50IjsKICAgICAgICAgICAgbGJsVGl0bGUuRm9udCA9IG5ldyBGb250KCJTZWdvZSBVSSIsIDEzZiwgRm9udFN0eWxlLkJvbGQpOwogICAgICAgICAgICBsYmxUaXRsZS5Gb3JlQ29sb3IgPSBDb2xvci5Gcm9tQXJnYigxNSwgMjMsIDQyKTsKICAgICAgICAgICAgbGJsVGl0bGUuTG9jYXRpb24gPSBuZXcgUG9pbnQoNzgsIDE4KTsKICAgICAgICAgICAgbGJsVGl0bGUuU2l6ZSA9IG5ldyBTaXplKDMyMCwgMjYpOwogICAgICAgICAgICBDb250cm9scy5BZGQobGJsVGl0bGUpOwoKICAgICAgICAgICAgbGJsU3RhdHVzID0gbmV3IExhYmVsKCk7CiAgICAgICAgICAgIGxibFN0YXR1cy5Mb2NhdGlvbiA9IG5ldyBQb2ludCg3OCwgNDQpOwogICAgICAgICAgICBsYmxTdGF0dXMuU2l6ZSA9IG5ldyBTaXplKDMyMCwgMjApOwogICAgICAgICAgICBDb250cm9scy5BZGQobGJsU3RhdHVzKTsKCiAgICAgICAgICAgIExhYmVsIGxibEluZm8gPSBuZXcgTGFiZWwoKTsKICAgICAgICAgICAgbGJsSW5mby5UZXh0ID0gIlBDOiAiICsgRW52aXJvbm1lbnQuTWFjaGluZU5hbWUgKyAiXHJcbkF1dG8tU3RhcnQgKFRhc2sgTWFuYWdlcik6ICIgKyAoU3lzdGVtSW50ZWdyYXRpb24uSXNBdXRvU3RhcnRSZWdpc3RlcmVkKCkgPyAiRW5hYmxlZCIgOiAiTm90IFJlZ2lzdGVyZWQiKSArICJcclxuU2VydmVyOiAiICsgY3R4LkNvbmZpZy5zZXJ2ZXJVcmw7CiAgICAgICAgICAgIGxibEluZm8uRm9yZUNvbG9yID0gQ29sb3IuRnJvbUFyZ2IoNzEsIDg1LCAxMDUpOwogICAgICAgICAgICBsYmxJbmZvLkZvbnQgPSBuZXcgRm9udCgiU2Vnb2UgVUkiLCA4LjVmLCBGb250U3R5bGUuUmVndWxhcik7CiAgICAgICAgICAgIGxibEluZm8uTG9jYXRpb24gPSBuZXcgUG9pbnQoMjQsIDgyKTsKICAgICAgICAgICAgbGJsSW5mby5TaXplID0gbmV3IFNpemUoMzcyLCA1MCk7CiAgICAgICAgICAgIENvbnRyb2xzLkFkZChsYmxJbmZvKTsKCiAgICAgICAgICAgIExhYmVsIGxibFBySGVhZGVyID0gbmV3IExhYmVsKCk7CiAgICAgICAgICAgIGxibFBySGVhZGVyLlRleHQgPSAiRGV0ZWN0ZWQgUHJpbnRlcnM6IjsKICAgICAgICAgICAgbGJsUHJIZWFkZXIuRm9udCA9IG5ldyBGb250KCJTZWdvZSBVSSIsIDlmLCBGb250U3R5bGUuQm9sZCk7CiAgICAgICAgICAgIGxibFBySGVhZGVyLkxvY2F0aW9uID0gbmV3IFBvaW50KDI0LCAxMzgpOwogICAgICAgICAgICBsYmxQckhlYWRlci5TaXplID0gbmV3IFNpemUoMzcyLCAxOCk7CiAgICAgICAgICAgIENvbnRyb2xzLkFkZChsYmxQckhlYWRlcik7CgogICAgICAgICAgICBsYmxQcmludGVycyA9IG5ldyBMYWJlbCgpOwogICAgICAgICAgICBsYmxQcmludGVycy5Mb2NhdGlvbiA9IG5ldyBQb2ludCgyNCwgMTU4KTsKICAgICAgICAgICAgbGJsUHJpbnRlcnMuU2l6ZSA9IG5ldyBTaXplKDM3MiwgNjIpOwogICAgICAgICAgICBsYmxQcmludGVycy5Gb3JlQ29sb3IgPSBDb2xvci5Gcm9tQXJnYigzMCwgNDEsIDU5KTsKICAgICAgICAgICAgbGJsUHJpbnRlcnMuRm9udCA9IG5ldyBGb250KCJTZWdvZSBVSSIsIDguNWYsIEZvbnRTdHlsZS5SZWd1bGFyKTsKICAgICAgICAgICAgQ29udHJvbHMuQWRkKGxibFByaW50ZXJzKTsKCiAgICAgICAgICAgIEJ1dHRvbiBidG5EYXNoID0gbmV3IEJ1dHRvbigpOwogICAgICAgICAgICBidG5EYXNoLlRleHQgPSAiT3BlbiBEYXNoYm9hcmQiOwogICAgICAgICAgICBidG5EYXNoLkJhY2tDb2xvciA9IENvbG9yLkZyb21BcmdiKDM3LCA5OSwgMjM1KTsKICAgICAgICAgICAgYnRuRGFzaC5Gb3JlQ29sb3IgPSBDb2xvci5XaGl0ZTsKICAgICAgICAgICAgYnRuRGFzaC5GbGF0U3R5bGUgPSBGbGF0U3R5bGUuRmxhdDsKICAgICAgICAgICAgYnRuRGFzaC5GbGF0QXBwZWFyYW5jZS5Cb3JkZXJTaXplID0gMDsKICAgICAgICAgICAgYnRuRGFzaC5Mb2NhdGlvbiA9IG5ldyBQb2ludCgyNCwgMjMyKTsKICAgICAgICAgICAgYnRuRGFzaC5TaXplID0gbmV3IFNpemUoMTI1LCAzNik7CiAgICAgICAgICAgIGJ0bkRhc2guQ2xpY2sgKz0gZGVsZWdhdGUgeyBjdHguT3BlbkRhc2hib2FyZCgpOyB9OwogICAgICAgICAgICBDb250cm9scy5BZGQoYnRuRGFzaCk7CgogICAgICAgICAgICBidG5QYXVzZSA9IG5ldyBCdXR0b24oKTsKICAgICAgICAgICAgYnRuUGF1c2UuRmxhdFN0eWxlID0gRmxhdFN0eWxlLkZsYXQ7CiAgICAgICAgICAgIGJ0blBhdXNlLkxvY2F0aW9uID0gbmV3IFBvaW50KDE1OCwgMjMyKTsKICAgICAgICAgICAgYnRuUGF1c2UuU2l6ZSA9IG5ldyBTaXplKDEyNSwgMzYpOwogICAgICAgICAgICBidG5QYXVzZS5DbGljayArPSBkZWxlZ2F0ZSB7IGN0eC5Ub2dnbGVQYXVzZSgpOyBSZWZyZXNoU3RhdGUoKTsgfTsKICAgICAgICAgICAgQ29udHJvbHMuQWRkKGJ0blBhdXNlKTsKCiAgICAgICAgICAgIEJ1dHRvbiBidG5IaWRlID0gbmV3IEJ1dHRvbigpOwogICAgICAgICAgICBidG5IaWRlLlRleHQgPSAiSGlkZSB0byBUcmF5IjsKICAgICAgICAgICAgYnRuSGlkZS5GbGF0U3R5bGUgPSBGbGF0U3R5bGUuRmxhdDsKICAgICAgICAgICAgYnRuSGlkZS5Mb2NhdGlvbiA9IG5ldyBQb2ludCgyOTIsIDIzMik7CiAgICAgICAgICAgIGJ0bkhpZGUuU2l6ZSA9IG5ldyBTaXplKDEwNCwgMzYpOwogICAgICAgICAgICBidG5IaWRlLkNsaWNrICs9IGRlbGVnYXRlIHsgQ2xvc2UoKTsgfTsKICAgICAgICAgICAgQ29udHJvbHMuQWRkKGJ0bkhpZGUpOwoKICAgICAgICAgICAgUmVmcmVzaFN0YXRlKCk7CiAgICAgICAgfQoKICAgICAgICBwdWJsaWMgdm9pZCBSZWZyZXNoU3RhdGUoKQogICAgICAgIHsKICAgICAgICAgICAgaWYgKGN0eC5Db25maWcuYXV0b1ByaW50UGF1c2VkKQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBsYmxTdGF0dXMuVGV4dCA9ICJQYXVzZWQgKEF1dG8tcHJpbnQgdGVtcG9yYXJpbHkgb2ZmKSI7CiAgICAgICAgICAgICAgICBsYmxTdGF0dXMuRm9yZUNvbG9yID0gQ29sb3IuRnJvbUFyZ2IoMjE3LCAxMTksIDYpOwogICAgICAgICAgICAgICAgYnRuUGF1c2UuVGV4dCA9ICJSZXN1bWUgUHJpbnQiOwogICAgICAgICAgICB9CiAgICAgICAgICAgIGVsc2UgaWYgKGN0eC5Jc0Nvbm5lY3RlZCkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgbGJsU3RhdHVzLlRleHQgPSAiQ29ubmVjdGVkICYgUnVubmluZyBpbiBCYWNrZ3JvdW5kIjsKICAgICAgICAgICAgICAgIGxibFN0YXR1cy5Gb3JlQ29sb3IgPSBDb2xvci5Gcm9tQXJnYig1LCAxNTAsIDEwNSk7CiAgICAgICAgICAgICAgICBidG5QYXVzZS5UZXh0ID0gIlBhdXNlIFByaW50IjsKICAgICAgICAgICAgfQogICAgICAgICAgICBlbHNlCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGxibFN0YXR1cy5UZXh0ID0gIlJlY29ubmVjdGluZyB0byBzZXJ2ZXIuLi4iOwogICAgICAgICAgICAgICAgbGJsU3RhdHVzLkZvcmVDb2xvciA9IENvbG9yLkZyb21BcmdiKDIxNywgMTE5LCA2KTsKICAgICAgICAgICAgICAgIGJ0blBhdXNlLlRleHQgPSAiUGF1c2UgUHJpbnQiOwogICAgICAgICAgICB9CgogICAgICAgICAgICBMaXN0PFByaW50ZXJFbnRyeT4gcHJpbnRlcnMgPSBQcmludGVySGVscGVyLkdldEluc3RhbGxlZFByaW50ZXJzKCk7CiAgICAgICAgICAgIGlmIChwcmludGVycy5Db3VudCA9PSAwKQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBsYmxQcmludGVycy5UZXh0ID0gIk5vIHByaW50ZXJzIGZvdW5kLiI7CiAgICAgICAgICAgIH0KICAgICAgICAgICAgZWxzZQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBTdHJpbmdCdWlsZGVyIHNiID0gbmV3IFN0cmluZ0J1aWxkZXIoKTsKICAgICAgICAgICAgICAgIGludCBzaG93biA9IDA7CiAgICAgICAgICAgICAgICBmb3JlYWNoIChQcmludGVyRW50cnkgcCBpbiBwcmludGVycykKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBpZiAoc2hvd24gPj0gNCkgYnJlYWs7CiAgICAgICAgICAgICAgICAgICAgc2IuQXBwZW5kTGluZSgi4oCiICIgKyBwLm5hbWUgKyAiIFsiICsgcC5zdGF0dXMgKyAiXSIpOwogICAgICAgICAgICAgICAgICAgIHNob3duKys7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICBsYmxQcmludGVycy5UZXh0ID0gc2IuVG9TdHJpbmcoKTsKICAgICAgICAgICAgfQogICAgICAgIH0KICAgIH0KCiAgICBwdWJsaWMgY2xhc3MgQWdlbnRDb250ZXh0IDogQXBwbGljYXRpb25Db250ZXh0CiAgICB7CiAgICAgICAgcHVibGljIEFnZW50Q29uZmlnIENvbmZpZzsKICAgICAgICBwdWJsaWMgYm9vbCBJc0Nvbm5lY3RlZDsKCiAgICAgICAgcHJpdmF0ZSBOb3RpZnlJY29uIHRyYXk7CiAgICAgICAgcHJpdmF0ZSBJY29uIG9ubGluZUljb247CiAgICAgICAgcHJpdmF0ZSBJY29uIG9mZmxpbmVJY29uOwogICAgICAgIHByaXZhdGUgVG9vbFN0cmlwTWVudUl0ZW0gc3RhdHVzSXRlbTsKICAgICAgICBwcml2YXRlIFRvb2xTdHJpcE1lbnVJdGVtIHBhdXNlSXRlbTsKICAgICAgICBwcml2YXRlIFRocmVhZCB3b3JrZXJUaHJlYWQ7CiAgICAgICAgcHJpdmF0ZSB2b2xhdGlsZSBib29sIHN0b3BSZXF1ZXN0ZWQ7CiAgICAgICAgcHJpdmF0ZSBib29sIGlzU2lsZW50TGF1bmNoOwogICAgICAgIHByaXZhdGUgU3luY2hyb25pemF0aW9uQ29udGV4dCB1aUNvbnRleHQ7CgogICAgICAgIHB1YmxpYyBBZ2VudENvbnRleHQoYm9vbCBzaWxlbnQpCiAgICAgICAgewogICAgICAgICAgICBpc1NpbGVudExhdW5jaCA9IHNpbGVudDsKICAgICAgICAgICAgdWlDb250ZXh0ID0gU3luY2hyb25pemF0aW9uQ29udGV4dC5DdXJyZW50OwogICAgICAgICAgICBDb25maWcgPSBDb25maWdTdG9yZS5Mb2FkKCk7CgogICAgICAgICAgICAvLyBBbHdheXMgZW5zdXJlIHBlcm1hbmVudCBpbnN0YWxsICYgYXV0by1zdGFydCBvbiBldmVyeSBsYXVuY2gKICAgICAgICAgICAgU3lzdGVtSW50ZWdyYXRpb24uUmVnaXN0ZXJQZXJtYW5lbnRJbnN0YWxsKCk7CgogICAgICAgICAgICBvbmxpbmVJY29uID0gSWNvbkhlbHBlci5DcmVhdGVUcmF5SWNvbih0cnVlKTsKICAgICAgICAgICAgb2ZmbGluZUljb24gPSBJY29uSGVscGVyLkNyZWF0ZVRyYXlJY29uKGZhbHNlKTsKCiAgICAgICAgICAgIHRyYXkgPSBuZXcgTm90aWZ5SWNvbigpOwogICAgICAgICAgICB0cmF5Lkljb24gPSBvZmZsaW5lSWNvbjsKICAgICAgICAgICAgdHJheS5UZXh0ID0gIk11ZHJvbiBQcmludCBBZ2VudCI7CiAgICAgICAgICAgIHRyYXkuVmlzaWJsZSA9IHRydWU7CiAgICAgICAgICAgIHRyYXkuRG91YmxlQ2xpY2sgKz0gZGVsZWdhdGUgeyBTaG93U3RhdHVzV2luZG93KCk7IH07CgogICAgICAgICAgICBDb250ZXh0TWVudVN0cmlwIG1lbnUgPSBuZXcgQ29udGV4dE1lbnVTdHJpcCgpOwogICAgICAgICAgICBzdGF0dXNJdGVtID0gbmV3IFRvb2xTdHJpcE1lbnVJdGVtKCJTdGFydGluZyBNdWRyb24uLi4iKTsKICAgICAgICAgICAgc3RhdHVzSXRlbS5FbmFibGVkID0gZmFsc2U7CiAgICAgICAgICAgIG1lbnUuSXRlbXMuQWRkKHN0YXR1c0l0ZW0pOwogICAgICAgICAgICBtZW51Lkl0ZW1zLkFkZChuZXcgVG9vbFN0cmlwU2VwYXJhdG9yKCkpOwoKICAgICAgICAgICAgbWVudS5JdGVtcy5BZGQoIk9wZW4gU3RhdHVzIFdpbmRvdyIsIG51bGwsIGRlbGVnYXRlIHsgU2hvd1N0YXR1c1dpbmRvdygpOyB9KTsKICAgICAgICAgICAgbWVudS5JdGVtcy5BZGQoIk9wZW4gTXVkcm9uIERhc2hib2FyZCIsIG51bGwsIGRlbGVnYXRlIHsgT3BlbkRhc2hib2FyZCgpOyB9KTsKCiAgICAgICAgICAgIHBhdXNlSXRlbSA9IG5ldyBUb29sU3RyaXBNZW51SXRlbSgiUGF1c2UgQXV0by1QcmludCIsIG51bGwsIGRlbGVnYXRlIHsgVG9nZ2xlUGF1c2UoKTsgfSk7CiAgICAgICAgICAgIG1lbnUuSXRlbXMuQWRkKHBhdXNlSXRlbSk7CgogICAgICAgICAgICBtZW51Lkl0ZW1zLkFkZCgiUmVwYWlyIEF1dG8tU3RhcnQiLCBudWxsLCBkZWxlZ2F0ZQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBTeXN0ZW1JbnRlZ3JhdGlvbi5SZWdpc3RlclBlcm1hbmVudEluc3RhbGwoKTsKICAgICAgICAgICAgICAgIHRyYXkuU2hvd0JhbGxvb25UaXAoMjUwMCwgIk11ZHJvbiBQcmludCBBZ2VudCIsICJBdXRvLXN0YXJ0ICYgZGVza3RvcCBzaG9ydGN1dCByZXBhaXJlZC4iLCBUb29sVGlwSWNvbi5JbmZvKTsKICAgICAgICAgICAgfSk7CgogICAgICAgICAgICBtZW51Lkl0ZW1zLkFkZChuZXcgVG9vbFN0cmlwU2VwYXJhdG9yKCkpOwogICAgICAgICAgICBtZW51Lkl0ZW1zLkFkZCgiVW5wYWlyIC8gRW50ZXIgTmV3IENvZGUiLCBudWxsLCBkZWxlZ2F0ZSB7IFJlcGFpcmVGbG93KCk7IH0pOwogICAgICAgICAgICBtZW51Lkl0ZW1zLkFkZCgiRXhpdCBBZ2VudCIsIG51bGwsIGRlbGVnYXRlIHsgRXhpdEFnZW50KCk7IH0pOwogICAgICAgICAgICB0cmF5LkNvbnRleHRNZW51U3RyaXAgPSBtZW51OwoKICAgICAgICAgICAgaWYgKHN0cmluZy5Jc051bGxPckVtcHR5KENvbmZpZy5kZXZpY2VUb2tlbikpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIC8vIEZpcnN0IHRpbWUgc2V0dXA6IHNob3cgcGFpcmluZyB3aW5kb3cKICAgICAgICAgICAgICAgIGlmICghUHJvbXB0Rm9yUGFpcmluZygpKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIHRyYXkuVmlzaWJsZSA9IGZhbHNlOwogICAgICAgICAgICAgICAgICAgIEVudmlyb25tZW50LkV4aXQoMCk7CiAgICAgICAgICAgICAgICAgICAgcmV0dXJuOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICB9CgogICAgICAgICAgICBTdGFydFdvcmtlcigpOwoKICAgICAgICAgICAgaWYgKCFpc1NpbGVudExhdW5jaCkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgdHJheS5TaG93QmFsbG9vblRpcCgzMDAwLCAiTXVkcm9uIFByaW50IEFnZW50IiwgIkNvbm5lY3RlZCAmIHJ1bm5pbmcgaW4gYmFja2dyb3VuZCEgSXQgd2lsbCBhdXRvLXN0YXJ0IHdoZW5ldmVyIFdpbmRvd3MgdHVybnMgb24uIiwgVG9vbFRpcEljb24uSW5mbyk7CiAgICAgICAgICAgIH0KICAgICAgICB9CgogICAgICAgIHByaXZhdGUgYm9vbCBQcm9tcHRGb3JQYWlyaW5nKCkKICAgICAgICB7CiAgICAgICAgICAgIHVzaW5nIChQYWlyaW5nRm9ybSBmb3JtID0gbmV3IFBhaXJpbmdGb3JtKENvbmZpZykpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIERpYWxvZ1Jlc3VsdCBkciA9IGZvcm0uU2hvd0RpYWxvZygpOwogICAgICAgICAgICAgICAgaWYgKGRyID09IERpYWxvZ1Jlc3VsdC5PSykKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBDb25maWcgPSBmb3JtLlJlc3VsdENvbmZpZzsKICAgICAgICAgICAgICAgICAgICBVcGRhdGVUcmF5KHRydWUpOwogICAgICAgICAgICAgICAgICAgIHJldHVybiB0cnVlOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICB9CiAgICAgICAgICAgIHJldHVybiBmYWxzZTsKICAgICAgICB9CgogICAgICAgIHByaXZhdGUgdm9pZCBSZXBhaXJlRmxvdygpCiAgICAgICAgewogICAgICAgICAgICBzdG9wUmVxdWVzdGVkID0gdHJ1ZTsKICAgICAgICAgICAgQWdlbnRDb25maWcgbmV4dCA9IENvbmZpZ1N0b3JlLkxvYWQoKTsKICAgICAgICAgICAgbmV4dC5kZXZpY2VJZCA9ICIiOwogICAgICAgICAgICBuZXh0LmRldmljZVRva2VuID0gIiI7CiAgICAgICAgICAgIHVzaW5nIChQYWlyaW5nRm9ybSBmb3JtID0gbmV3IFBhaXJpbmdGb3JtKG5leHQpKQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBpZiAoZm9ybS5TaG93RGlhbG9nKCkgPT0gRGlhbG9nUmVzdWx0Lk9LKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIENvbmZpZyA9IGZvcm0uUmVzdWx0Q29uZmlnOwogICAgICAgICAgICAgICAgICAgIHN0b3BSZXF1ZXN0ZWQgPSBmYWxzZTsKICAgICAgICAgICAgICAgICAgICBTdGFydFdvcmtlcigpOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgZWxzZQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIHN0b3BSZXF1ZXN0ZWQgPSBmYWxzZTsKICAgICAgICAgICAgICAgICAgICBTdGFydFdvcmtlcigpOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICB9CiAgICAgICAgfQoKICAgICAgICBwdWJsaWMgdm9pZCBPcGVuRGFzaGJvYXJkKCkKICAgICAgICB7CiAgICAgICAgICAgIHRyeQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBzdHJpbmcgdXJsID0gc3RyaW5nLklzTnVsbE9yRW1wdHkoQ29uZmlnLnNlcnZlclVybCkgPyAiaHR0cHM6Ly9uZXh0c3R1ZGlvLWFscGhhLnZlcmNlbC5hcHAiIDogQ29uZmlnLnNlcnZlclVybDsKICAgICAgICAgICAgICAgIFByb2Nlc3MuU3RhcnQodXJsKTsKICAgICAgICAgICAgfQogICAgICAgICAgICBjYXRjaCB7IH0KICAgICAgICB9CgogICAgICAgIHB1YmxpYyB2b2lkIFRvZ2dsZVBhdXNlKCkKICAgICAgICB7CiAgICAgICAgICAgIENvbmZpZy5hdXRvUHJpbnRQYXVzZWQgPSAhQ29uZmlnLmF1dG9QcmludFBhdXNlZDsKICAgICAgICAgICAgQ29uZmlnU3RvcmUuU2F2ZShDb25maWcpOwogICAgICAgICAgICBwYXVzZUl0ZW0uVGV4dCA9IENvbmZpZy5hdXRvUHJpbnRQYXVzZWQgPyAiUmVzdW1lIEF1dG8tUHJpbnQiIDogIlBhdXNlIEF1dG8tUHJpbnQiOwogICAgICAgICAgICBVcGRhdGVUcmF5KElzQ29ubmVjdGVkKTsKICAgICAgICB9CgogICAgICAgIHByaXZhdGUgdm9pZCBTaG93U3RhdHVzV2luZG93KCkKICAgICAgICB7CiAgICAgICAgICAgIHVzaW5nIChTdGF0dXNGb3JtIHNmID0gbmV3IFN0YXR1c0Zvcm0odGhpcykpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIHNmLlNob3dEaWFsb2coKTsKICAgICAgICAgICAgfQogICAgICAgIH0KCiAgICAgICAgcHJpdmF0ZSB2b2lkIFVwZGF0ZVRyYXkoYm9vbCBjb25uZWN0ZWQpCiAgICAgICAgewogICAgICAgICAgICBJc0Nvbm5lY3RlZCA9IGNvbm5lY3RlZDsKICAgICAgICAgICAgaWYgKHVpQ29udGV4dCAhPSBudWxsICYmIFN5bmNocm9uaXphdGlvbkNvbnRleHQuQ3VycmVudCAhPSB1aUNvbnRleHQpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIHVpQ29udGV4dC5Qb3N0KGRlbGVnYXRlIHsgQXBwbHlUcmF5U3RhdGUoY29ubmVjdGVkKTsgfSwgbnVsbCk7CiAgICAgICAgICAgICAgICByZXR1cm47CiAgICAgICAgICAgIH0KICAgICAgICAgICAgQXBwbHlUcmF5U3RhdGUoY29ubmVjdGVkKTsKICAgICAgICB9CgogICAgICAgIHByaXZhdGUgdm9pZCBBcHBseVRyYXlTdGF0ZShib29sIGNvbm5lY3RlZCkKICAgICAgICB7CiAgICAgICAgICAgIGJvb2wgc2hvd0dyZWVuID0gY29ubmVjdGVkICYmICFDb25maWcuYXV0b1ByaW50UGF1c2VkOwogICAgICAgICAgICB0cnkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgdHJheS5JY29uID0gc2hvd0dyZWVuID8gb25saW5lSWNvbiA6IG9mZmxpbmVJY29uOwogICAgICAgICAgICAgICAgaWYgKENvbmZpZy5hdXRvUHJpbnRQYXVzZWQpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgc3RhdHVzSXRlbS5UZXh0ID0gIlBhdXNlZCAoQXV0by1QcmludCBPZmYpIjsKICAgICAgICAgICAgICAgICAgICB0cmF5LlRleHQgPSAiTXVkcm9uIFByaW50IEFnZW50IChQYXVzZWQpIjsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIGVsc2UgaWYgKGNvbm5lY3RlZCkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBzdGF0dXNJdGVtLlRleHQgPSAiQ29ubmVjdGVkIC0gIiArIEVudmlyb25tZW50Lk1hY2hpbmVOYW1lOwogICAgICAgICAgICAgICAgICAgIHRyYXkuVGV4dCA9ICJNdWRyb24gUHJpbnQgQWdlbnQgKE9ubGluZSkiOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgZWxzZQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIHN0YXR1c0l0ZW0uVGV4dCA9ICJSZWNvbm5lY3RpbmcuLi4iOwogICAgICAgICAgICAgICAgICAgIHRyYXkuVGV4dCA9ICJNdWRyb24gUHJpbnQgQWdlbnQgKE9mZmxpbmUpIjsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgfQogICAgICAgICAgICBjYXRjaCB7IH0KICAgICAgICB9CgogICAgICAgIHByaXZhdGUgcmVhZG9ubHkgb2JqZWN0IHByaW50TG9jayA9IG5ldyBvYmplY3QoKTsKICAgICAgICBwcml2YXRlIHJlYWRvbmx5IERpY3Rpb25hcnk8c3RyaW5nLCBib29sPiBhY3RpdmVPcmRlcklkcyA9IG5ldyBEaWN0aW9uYXJ5PHN0cmluZywgYm9vbD4oKTsKICAgICAgICBwcml2YXRlIHJlYWRvbmx5IERpY3Rpb25hcnk8c3RyaW5nLCBEYXRlVGltZT4gZmFpbGVkQ29vbGRvd25VbnRpbCA9IG5ldyBEaWN0aW9uYXJ5PHN0cmluZywgRGF0ZVRpbWU+KCk7CiAgICAgICAgcHJpdmF0ZSBUaHJlYWQgaGVhcnRiZWF0VGhyZWFkOwoKICAgICAgICBwcml2YXRlIHZvaWQgU3RhcnRXb3JrZXIoKQogICAgICAgIHsKICAgICAgICAgICAgc3RvcFJlcXVlc3RlZCA9IGZhbHNlOwogICAgICAgICAgICBUaHJlYWQgcGRmV2FybSA9IG5ldyBUaHJlYWQoZGVsZWdhdGUgeyB0cnkgeyBQcmludGVySGVscGVyLkVuc3VyZVN1bWF0cmFQZGYoKTsgfSBjYXRjaCB7IH0gfSk7CiAgICAgICAgICAgIHBkZldhcm0uSXNCYWNrZ3JvdW5kID0gdHJ1ZTsKICAgICAgICAgICAgcGRmV2FybS5TdGFydCgpOwoKICAgICAgICAgICAgaWYgKGhlYXJ0YmVhdFRocmVhZCA9PSBudWxsIHx8ICFoZWFydGJlYXRUaHJlYWQuSXNBbGl2ZSkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgaGVhcnRiZWF0VGhyZWFkID0gbmV3IFRocmVhZChIZWFydGJlYXRMb29wKTsKICAgICAgICAgICAgICAgIGhlYXJ0YmVhdFRocmVhZC5Jc0JhY2tncm91bmQgPSB0cnVlOwogICAgICAgICAgICAgICAgaGVhcnRiZWF0VGhyZWFkLlN0YXJ0KCk7CiAgICAgICAgICAgIH0KCiAgICAgICAgICAgIGlmICh3b3JrZXJUaHJlYWQgIT0gbnVsbCAmJiB3b3JrZXJUaHJlYWQuSXNBbGl2ZSkgcmV0dXJuOwogICAgICAgICAgICB3b3JrZXJUaHJlYWQgPSBuZXcgVGhyZWFkKFdvcmtlckxvb3ApOwogICAgICAgICAgICB3b3JrZXJUaHJlYWQuSXNCYWNrZ3JvdW5kID0gdHJ1ZTsKICAgICAgICAgICAgd29ya2VyVGhyZWFkLlN0YXJ0KCk7CiAgICAgICAgfQoKICAgICAgICAvLyBEZWRpY2F0ZWQgaGVhcnRiZWF0IHRocmVhZCBzbyBzbG93IFdpbmRvd3MgU3Bvb2xlciBxdWVyaWVzIE5FVkVSIGRlbGF5IHByaW50IGpvYiBwaWNrdXAhCiAgICAgICAgcHJpdmF0ZSB2b2lkIEhlYXJ0YmVhdExvb3AoKQogICAgICAgIHsKICAgICAgICAgICAgd2hpbGUgKCFzdG9wUmVxdWVzdGVkKQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICB0cnkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBpZiAoc3RyaW5nLklzTnVsbE9yRW1wdHkoQ29uZmlnLmRldmljZVRva2VuKSkKICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgIFRocmVhZC5TbGVlcCgxNTAwKTsKICAgICAgICAgICAgICAgICAgICAgICAgY29udGludWU7CiAgICAgICAgICAgICAgICAgICAgfQoKICAgICAgICAgICAgICAgICAgICBEaWN0aW9uYXJ5PHN0cmluZywgb2JqZWN0PiBoYiA9IG5ldyBEaWN0aW9uYXJ5PHN0cmluZywgb2JqZWN0PigpOwogICAgICAgICAgICAgICAgICAgIGhiWyJkZXZpY2VJZCJdID0gQ29uZmlnLmRldmljZUlkOwogICAgICAgICAgICAgICAgICAgIGhiWyJhZ2VudFZlcnNpb24iXSA9ICIyLjIiOwogICAgICAgICAgICAgICAgICAgIGhiWyJwcmludGVycyJdID0gUHJpbnRlckhlbHBlci5HZXRJbnN0YWxsZWRQcmludGVycygpOwoKICAgICAgICAgICAgICAgICAgICBzdHJpbmcgZXJyOwogICAgICAgICAgICAgICAgICAgIERpY3Rpb25hcnk8c3RyaW5nLCBvYmplY3Q+IHJlc3AgPSBNdWRyb25BcGkuUG9zdEpzb24oCiAgICAgICAgICAgICAgICAgICAgICAgIENvbmZpZy5zZXJ2ZXJVcmwuVHJpbUVuZCgnLycpICsgIi9hcGkvbXVkcm9uL2FnZW50L2hlYXJ0YmVhdCIsCiAgICAgICAgICAgICAgICAgICAgICAgIGhiLAogICAgICAgICAgICAgICAgICAgICAgICBDb25maWcuZGV2aWNlSWQsCiAgICAgICAgICAgICAgICAgICAgICAgIENvbmZpZy5kZXZpY2VUb2tlbiwKICAgICAgICAgICAgICAgICAgICAgICAgb3V0IGVycgogICAgICAgICAgICAgICAgICAgICk7CiAgICAgICAgICAgICAgICAgICAgVXBkYXRlVHJheShyZXNwICE9IG51bGwpOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgY2F0Y2gKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBVcGRhdGVUcmF5KGZhbHNlKTsKICAgICAgICAgICAgICAgIH0KCiAgICAgICAgICAgICAgICBmb3IgKGludCBpID0gMDsgaSA8IDM1ICYmICFzdG9wUmVxdWVzdGVkOyBpKyspCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgVGhyZWFkLlNsZWVwKDEwMDApOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICB9CiAgICAgICAgfQoKICAgICAgICAvLyBVbHRyYS1mYXN0IGpvYiBwb2xsZXI6IDUwMG1zIGlkbGUgaW50ZXJ2YWwsIDBtcyBpbW1lZGlhdGUgcmUtcG9sbCB3aGVuIGpvYnMgYXJlIGFjdGl2ZS4KICAgICAgICBwcml2YXRlIHZvaWQgV29ya2VyTG9vcCgpCiAgICAgICAgewogICAgICAgICAgICB3aGlsZSAoIXN0b3BSZXF1ZXN0ZWQpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGludCBuZXh0U2xlZXBNcyA9IDUwMDsKICAgICAgICAgICAgICAgIHRyeQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIGlmIChzdHJpbmcuSXNOdWxsT3JFbXB0eShDb25maWcuZGV2aWNlVG9rZW4pIHx8IENvbmZpZy5hdXRvUHJpbnRQYXVzZWQpCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICBUaHJlYWQuU2xlZXAoMTAwMCk7CiAgICAgICAgICAgICAgICAgICAgICAgIGNvbnRpbnVlOwogICAgICAgICAgICAgICAgICAgIH0KCiAgICAgICAgICAgICAgICAgICAgYm9vbCBoYWRKb2JzID0gUG9sbEFuZFByaW50Sm9icygpOwogICAgICAgICAgICAgICAgICAgIGlmIChoYWRKb2JzKSBuZXh0U2xlZXBNcyA9IDA7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICBjYXRjaAogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIG5leHRTbGVlcE1zID0gMTUwMDsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIGlmIChuZXh0U2xlZXBNcyA+IDApIFRocmVhZC5TbGVlcChuZXh0U2xlZXBNcyk7CiAgICAgICAgICAgIH0KICAgICAgICB9CgogICAgICAgIHByaXZhdGUgYm9vbCBQb2xsQW5kUHJpbnRKb2JzKCkKICAgICAgICB7CiAgICAgICAgICAgIHN0cmluZyBlcnI7CiAgICAgICAgICAgIHN0cmluZyB1cmwgPSBDb25maWcuc2VydmVyVXJsLlRyaW1FbmQoJy8nKSArICIvYXBpL211ZHJvbi9hZ2VudC9qb2JzP2RldmljZUlkPSIgKyBVcmkuRXNjYXBlRGF0YVN0cmluZyhDb25maWcuZGV2aWNlSWQpOwogICAgICAgICAgICBEaWN0aW9uYXJ5PHN0cmluZywgb2JqZWN0PiByZXNwID0gTXVkcm9uQXBpLkdldEpzb24odXJsLCBDb25maWcuZGV2aWNlSWQsIENvbmZpZy5kZXZpY2VUb2tlbiwgb3V0IGVycik7CiAgICAgICAgICAgIGlmIChyZXNwID09IG51bGwgfHwgIXJlc3AuQ29udGFpbnNLZXkoImpvYnMiKSkgcmV0dXJuIGZhbHNlOwoKICAgICAgICAgICAgVXBkYXRlVHJheSh0cnVlKTsKICAgICAgICAgICAgb2JqZWN0IGpvYnNPYmogPSByZXNwWyJqb2JzIl07CiAgICAgICAgICAgIFN5c3RlbS5Db2xsZWN0aW9ucy5BcnJheUxpc3QgYXJyID0gam9ic09iaiBhcyBTeXN0ZW0uQ29sbGVjdGlvbnMuQXJyYXlMaXN0OwogICAgICAgICAgICBpZiAoYXJyID09IG51bGwgfHwgYXJyLkNvdW50ID09IDApIHJldHVybiBmYWxzZTsKCiAgICAgICAgICAgIGJvb2wgZGlzcGF0Y2hlZEFueSA9IGZhbHNlOwogICAgICAgICAgICBmb3JlYWNoIChvYmplY3QgaXRlbSBpbiBhcnIpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIERpY3Rpb25hcnk8c3RyaW5nLCBvYmplY3Q+IGpvYiA9IGl0ZW0gYXMgRGljdGlvbmFyeTxzdHJpbmcsIG9iamVjdD47CiAgICAgICAgICAgICAgICBpZiAoam9iID09IG51bGwpIGNvbnRpbnVlOwogICAgICAgICAgICAgICAgc3RyaW5nIG9yZGVySWQgPSBHZXRTdHJpbmcoam9iLCAiaWQiKTsKICAgICAgICAgICAgICAgIGlmIChzdHJpbmcuSXNOdWxsT3JFbXB0eShvcmRlcklkKSkgY29udGludWU7CgogICAgICAgICAgICAgICAgbG9jayAoYWN0aXZlT3JkZXJJZHMpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgaWYgKGFjdGl2ZU9yZGVySWRzLkNvbnRhaW5zS2V5KG9yZGVySWQpKSBjb250aW51ZTsKICAgICAgICAgICAgICAgICAgICBpZiAoZmFpbGVkQ29vbGRvd25VbnRpbC5Db250YWluc0tleShvcmRlcklkKSAmJiBmYWlsZWRDb29sZG93blVudGlsW29yZGVySWRdID4gRGF0ZVRpbWUuVXRjTm93KSBjb250aW51ZTsKICAgICAgICAgICAgICAgICAgICBhY3RpdmVPcmRlcklkc1tvcmRlcklkXSA9IHRydWU7CiAgICAgICAgICAgICAgICB9CgogICAgICAgICAgICAgICAgZGlzcGF0Y2hlZEFueSA9IHRydWU7CiAgICAgICAgICAgICAgICBzdHJpbmcgZmlsZU5hbWUgPSBHZXRTdHJpbmcoam9iLCAiZmlsZU5hbWUiKTsKICAgICAgICAgICAgICAgIGlmIChzdHJpbmcuSXNOdWxsT3JFbXB0eShmaWxlTmFtZSkpIGZpbGVOYW1lID0gIm11ZHJvbi1qb2IucGRmIjsKICAgICAgICAgICAgICAgIHN0cmluZyBzYWZlTmFtZSA9IFBhdGguR2V0RmlsZU5hbWUoZmlsZU5hbWUpOwogICAgICAgICAgICAgICAgc3RyaW5nIHJhd0V4dCA9IChQYXRoLkdldEV4dGVuc2lvbihzYWZlTmFtZSkgPz8gIiIpLlRvTG93ZXJJbnZhcmlhbnQoKTsKICAgICAgICAgICAgICAgIGlmIChyYXdFeHQgIT0gIi5wZGYiICYmIHJhd0V4dCAhPSAiLmpwZyIgJiYgcmF3RXh0ICE9ICIuanBlZyIgJiYgcmF3RXh0ICE9ICIucG5nIiAmJiByYXdFeHQgIT0gIi5ibXAiICYmIHJhd0V4dCAhPSAiLmdpZiIpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgcmF3RXh0ID0gIi5wZGYiOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgLy8gQWx3YXlzIHVzZSBjbGVhbiBBU0NJSSB0ZW1wIGZpbGVuYW1lIHNvICd+Jywgc3BhY2VzLCBvciBCZW5nYWxpIGNoYXJzIG5ldmVyIGJyZWFrIFN1bWF0cmFQREYgQ0xJCiAgICAgICAgICAgICAgICBzdHJpbmcgY2xlYW5PcmRlcktleSA9IFN5c3RlbS5UZXh0LlJlZ3VsYXJFeHByZXNzaW9ucy5SZWdleC5SZXBsYWNlKG9yZGVySWQsIEAiW15hLXpBLVowLTlfLV0iLCAiIik7CiAgICAgICAgICAgICAgICBpZiAoc3RyaW5nLklzTnVsbE9yRW1wdHkoY2xlYW5PcmRlcktleSkpIGNsZWFuT3JkZXJLZXkgPSBHdWlkLk5ld0d1aWQoKS5Ub1N0cmluZygiTiIpOwogICAgICAgICAgICAgICAgc3RyaW5nIHRlbXBGaWxlID0gUGF0aC5Db21iaW5lKFBhdGguR2V0VGVtcFBhdGgoKSwgIm11ZHJvbi0iICsgY2xlYW5PcmRlcktleSArIHJhd0V4dCk7CgogICAgICAgICAgICAgICAgc3RyaW5nIHByaW50ZXJOYW1lID0gR2V0U3RyaW5nKGpvYiwgImFzc2lnbmVkUHJpbnRlck5hbWUiKTsKICAgICAgICAgICAgICAgIGlmIChzdHJpbmcuSXNOdWxsT3JFbXB0eShwcmludGVyTmFtZSkpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgcHJpbnRlck5hbWUgPSBHZXRTdHJpbmcoam9iLCAicHJpbnRlck5hbWUiKTsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIGlmIChzdHJpbmcuSXNOdWxsT3JFbXB0eShwcmludGVyTmFtZSkpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgdHJ5IHsgcHJpbnRlck5hbWUgPSAobmV3IFByaW50ZXJTZXR0aW5ncygpKS5QcmludGVyTmFtZTsgfSBjYXRjaCB7IHByaW50ZXJOYW1lID0gIiI7IH0KICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIGludCBjb3BpZXMgPSBHZXRJbnQoam9iLCAiY29waWVzIiwgMSk7CiAgICAgICAgICAgICAgICBpbnQgcGFnZUNvdW50ID0gR2V0SW50KGpvYiwgInBhZ2VDb3VudCIsIDEpOwogICAgICAgICAgICAgICAgYm9vbCBpc0NvbG9yID0gc3RyaW5nLkVxdWFscyhHZXRTdHJpbmcoam9iLCAiY29sb3JNb2RlIiksICJjb2xvciIsIFN0cmluZ0NvbXBhcmlzb24uT3JkaW5hbElnbm9yZUNhc2UpOwogICAgICAgICAgICAgICAgYm9vbCBpc0R1cGxleCA9IHN0cmluZy5FcXVhbHMoR2V0U3RyaW5nKGpvYiwgInNpZGVNb2RlIiksICJkb3VibGUiLCBTdHJpbmdDb21wYXJpc29uLk9yZGluYWxJZ25vcmVDYXNlKTsKICAgICAgICAgICAgICAgIHN0cmluZyBwYXBlclNpemUgPSBHZXRTdHJpbmcoam9iLCAicGFwZXJTaXplIik7CgogICAgICAgICAgICAgICAgLy8gRG93bmxvYWQgaW1tZWRpYXRlbHksIHByaW50IHNlcmlhbGl6ZWQgdmlhIHByaW50TG9jaywgcmVwb3J0IC9jb21wbGV0ZSB3aXRob3V0IHN0YWxsaW5nIG5leHQgcG9sbCEKICAgICAgICAgICAgICAgIHN0cmluZyBjYXB0dXJlT3JkZXJJZCA9IG9yZGVySWQ7CiAgICAgICAgICAgICAgICBzdHJpbmcgY2FwdHVyZVNhZmVOYW1lID0gc2FmZU5hbWU7CiAgICAgICAgICAgICAgICBzdHJpbmcgY2FwdHVyZVRlbXBGaWxlID0gdGVtcEZpbGU7CiAgICAgICAgICAgICAgICBzdHJpbmcgY2FwdHVyZVByaW50ZXIgPSBwcmludGVyTmFtZTsKICAgICAgICAgICAgICAgIGludCBjYXB0dXJlQ29waWVzID0gY29waWVzOwogICAgICAgICAgICAgICAgaW50IGNhcHR1cmVQYWdlcyA9IHBhZ2VDb3VudDsKICAgICAgICAgICAgICAgIGJvb2wgY2FwdHVyZUNvbG9yID0gaXNDb2xvcjsKICAgICAgICAgICAgICAgIGJvb2wgY2FwdHVyZUR1cGxleCA9IGlzRHVwbGV4OwogICAgICAgICAgICAgICAgc3RyaW5nIGNhcHR1cmVQYXBlciA9IHBhcGVyU2l6ZTsKCiAgICAgICAgICAgICAgICBUaHJlYWRQb29sLlF1ZXVlVXNlcldvcmtJdGVtKGRlbGVnYXRlCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgYm9vbCBvayA9IGZhbHNlOwogICAgICAgICAgICAgICAgICAgIHN0cmluZyBwcmludEVycm9yID0gIiI7CiAgICAgICAgICAgICAgICAgICAgdHJ5CiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICBzdHJpbmcgZGxVcmwgPSBDb25maWcuc2VydmVyVXJsLlRyaW1FbmQoJy8nKSArICIvYXBpL211ZHJvbi9hZ2VudC9qb2JzLyIgKyBVcmkuRXNjYXBlRGF0YVN0cmluZyhjYXB0dXJlT3JkZXJJZCkgKyAiL2ZpbGU/ZGV2aWNlSWQ9IiArIFVyaS5Fc2NhcGVEYXRhU3RyaW5nKENvbmZpZy5kZXZpY2VJZCk7CiAgICAgICAgICAgICAgICAgICAgICAgIE11ZHJvbkFwaS5Eb3dubG9hZEZpbGUoZGxVcmwsIGNhcHR1cmVUZW1wRmlsZSwgQ29uZmlnLmRldmljZUlkLCBDb25maWcuZGV2aWNlVG9rZW4pOwogICAgICAgICAgICAgICAgICAgICAgICBsb2NrIChwcmludExvY2spCiAgICAgICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgICAgIFByaW50ZXJIZWxwZXIuUHJpbnRGaWxlKGNhcHR1cmVUZW1wRmlsZSwgY2FwdHVyZVByaW50ZXIsIGNhcHR1cmVDb3BpZXMsIGNhcHR1cmVDb2xvciwgY2FwdHVyZUR1cGxleCwgY2FwdHVyZVBhcGVyLCBjYXB0dXJlUGFnZXMpOwogICAgICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICAgICAgICAgIG9rID0gdHJ1ZTsKICAgICAgICAgICAgICAgICAgICAgICAgc3RyaW5nIHRpcE1zZyA9IGNhcHR1cmVTYWZlTmFtZSArICIgKCIgKyBjYXB0dXJlQ29waWVzICsgIngpIHNlbnQgdG8gIiArIGNhcHR1cmVQcmludGVyOwogICAgICAgICAgICAgICAgICAgICAgICBpZiAodWlDb250ZXh0ICE9IG51bGwpCiAgICAgICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgICAgIHVpQ29udGV4dC5Qb3N0KGRlbGVnYXRlIHsgdHJ5IHsgdHJheS5TaG93QmFsbG9vblRpcCgyMDAwLCAiTXVkcm9uIFByaW50ZWQiLCB0aXBNc2csIFRvb2xUaXBJY29uLkluZm8pOyB9IGNhdGNoIHsgfSB9LCBudWxsKTsKICAgICAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgICAgICBjYXRjaCAoRXhjZXB0aW9uIGV4KQogICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgcHJpbnRFcnJvciA9IGV4Lk1lc3NhZ2U7CiAgICAgICAgICAgICAgICAgICAgICAgIG9rID0gZmFsc2U7CiAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgICAgIGZpbmFsbHkKICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgIHRyeSB7IGlmIChGaWxlLkV4aXN0cyhjYXB0dXJlVGVtcEZpbGUpKSBGaWxlLkRlbGV0ZShjYXB0dXJlVGVtcEZpbGUpOyB9IGNhdGNoIHsgfQogICAgICAgICAgICAgICAgICAgIH0KCiAgICAgICAgICAgICAgICAgICAgdHJ5CiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICBEaWN0aW9uYXJ5PHN0cmluZywgb2JqZWN0PiBkb25lUGF5bG9hZCA9IG5ldyBEaWN0aW9uYXJ5PHN0cmluZywgb2JqZWN0PigpOwogICAgICAgICAgICAgICAgICAgICAgICBkb25lUGF5bG9hZFsib2siXSA9IG9rOwogICAgICAgICAgICAgICAgICAgICAgICBkb25lUGF5bG9hZFsicHJpbnRlck5hbWUiXSA9IGNhcHR1cmVQcmludGVyOwogICAgICAgICAgICAgICAgICAgICAgICBpZiAoIW9rKSBkb25lUGF5bG9hZFsiZXJyb3IiXSA9IHByaW50RXJyb3I7CiAgICAgICAgICAgICAgICAgICAgICAgIHN0cmluZyBjb21wbGV0ZUVycjsKICAgICAgICAgICAgICAgICAgICAgICAgTXVkcm9uQXBpLlBvc3RKc29uKAogICAgICAgICAgICAgICAgICAgICAgICAgICAgQ29uZmlnLnNlcnZlclVybC5UcmltRW5kKCcvJykgKyAiL2FwaS9tdWRyb24vYWdlbnQvam9icy8iICsgVXJpLkVzY2FwZURhdGFTdHJpbmcoY2FwdHVyZU9yZGVySWQpICsgIi9jb21wbGV0ZSIsCiAgICAgICAgICAgICAgICAgICAgICAgICAgICBkb25lUGF5bG9hZCwKICAgICAgICAgICAgICAgICAgICAgICAgICAgIENvbmZpZy5kZXZpY2VJZCwKICAgICAgICAgICAgICAgICAgICAgICAgICAgIENvbmZpZy5kZXZpY2VUb2tlbiwKICAgICAgICAgICAgICAgICAgICAgICAgICAgIG91dCBjb21wbGV0ZUVycgogICAgICAgICAgICAgICAgICAgICAgICApOwogICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgICAgICBmaW5hbGx5CiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICBsb2NrIChhY3RpdmVPcmRlcklkcykKICAgICAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICAgICAgYWN0aXZlT3JkZXJJZHMuUmVtb3ZlKGNhcHR1cmVPcmRlcklkKTsKICAgICAgICAgICAgICAgICAgICAgICAgICAgIGlmIChvaykKICAgICAgICAgICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICBmYWlsZWRDb29sZG93blVudGlsLlJlbW92ZShjYXB0dXJlT3JkZXJJZCk7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICAgICAgICAgICAgICBlbHNlCiAgICAgICAgICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgZmFpbGVkQ29vbGRvd25VbnRpbFtjYXB0dXJlT3JkZXJJZF0gPSBEYXRlVGltZS5VdGNOb3cuQWRkU2Vjb25kcygyMCk7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICB9KTsKICAgICAgICAgICAgfQogICAgICAgICAgICByZXR1cm4gZGlzcGF0Y2hlZEFueTsKICAgICAgICB9CgogICAgICAgIHByaXZhdGUgc3RhdGljIHN0cmluZyBHZXRTdHJpbmcoRGljdGlvbmFyeTxzdHJpbmcsIG9iamVjdD4gZCwgc3RyaW5nIGtleSkKICAgICAgICB7CiAgICAgICAgICAgIGlmIChkLkNvbnRhaW5zS2V5KGtleSkgJiYgZFtrZXldICE9IG51bGwpIHJldHVybiBDb252ZXJ0LlRvU3RyaW5nKGRba2V5XSk7CiAgICAgICAgICAgIHJldHVybiAiIjsKICAgICAgICB9CgogICAgICAgIHByaXZhdGUgc3RhdGljIGludCBHZXRJbnQoRGljdGlvbmFyeTxzdHJpbmcsIG9iamVjdD4gZCwgc3RyaW5nIGtleSwgaW50IGZhbGxiYWNrKQogICAgICAgIHsKICAgICAgICAgICAgaWYgKCFkLkNvbnRhaW5zS2V5KGtleSkgfHwgZFtrZXldID09IG51bGwpIHJldHVybiBmYWxsYmFjazsKICAgICAgICAgICAgaW50IHY7CiAgICAgICAgICAgIGlmIChpbnQuVHJ5UGFyc2UoQ29udmVydC5Ub1N0cmluZyhkW2tleV0pLCBvdXQgdikpIHJldHVybiB2OwogICAgICAgICAgICByZXR1cm4gZmFsbGJhY2s7CiAgICAgICAgfQoKICAgICAgICBwcml2YXRlIHZvaWQgRXhpdEFnZW50KCkKICAgICAgICB7CiAgICAgICAgICAgIHN0b3BSZXF1ZXN0ZWQgPSB0cnVlOwogICAgICAgICAgICB0cmF5LlZpc2libGUgPSBmYWxzZTsKICAgICAgICAgICAgQXBwbGljYXRpb24uRXhpdCgpOwogICAgICAgIH0KICAgIH0KCiAgICBpbnRlcm5hbCBzdGF0aWMgY2xhc3MgUHJvZ3JhbQogICAgewogICAgICAgIHByaXZhdGUgc3RhdGljIE11dGV4IGFwcE11dGV4OwoKICAgICAgICBbU1RBVGhyZWFkXQogICAgICAgIHByaXZhdGUgc3RhdGljIHZvaWQgTWFpbihzdHJpbmdbXSBhcmdzKQogICAgICAgIHsKICAgICAgICAgICAgQXBwbGljYXRpb24uRW5hYmxlVmlzdWFsU3R5bGVzKCk7CiAgICAgICAgICAgIEFwcGxpY2F0aW9uLlNldENvbXBhdGlibGVUZXh0UmVuZGVyaW5nRGVmYXVsdChmYWxzZSk7CgogICAgICAgICAgICBib29sIGlzVW5pbnN0YWxsID0gZmFsc2U7CiAgICAgICAgICAgIGJvb2wgaXNTaWxlbnQgPSBmYWxzZTsKICAgICAgICAgICAgaWYgKGFyZ3MgIT0gbnVsbCkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgZm9yZWFjaCAoc3RyaW5nIGEgaW4gYXJncykKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBpZiAoc3RyaW5nLkVxdWFscyhhLCAiLS11bmluc3RhbGwiLCBTdHJpbmdDb21wYXJpc29uLk9yZGluYWxJZ25vcmVDYXNlKSkgaXNVbmluc3RhbGwgPSB0cnVlOwogICAgICAgICAgICAgICAgICAgIGlmIChzdHJpbmcuRXF1YWxzKGEsICItLXNpbGVudCIsIFN0cmluZ0NvbXBhcmlzb24uT3JkaW5hbElnbm9yZUNhc2UpKSBpc1NpbGVudCA9IHRydWU7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgIH0KCiAgICAgICAgICAgIGlmIChpc1VuaW5zdGFsbCkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgRGlhbG9nUmVzdWx0IHJlcyA9IE1lc3NhZ2VCb3guU2hvdygKICAgICAgICAgICAgICAgICAgICAiUmVtb3ZlIE11ZHJvbiBQcmludCBBZ2VudCBmcm9tIERlc2t0b3AsIFN0YXJ0IE1lbnUsIGFuZCBUYXNrIE1hbmFnZXIgU3RhcnR1cD8iLAogICAgICAgICAgICAgICAgICAgICJVbmluc3RhbGwgTXVkcm9uIFByaW50IEFnZW50IiwKICAgICAgICAgICAgICAgICAgICBNZXNzYWdlQm94QnV0dG9ucy5ZZXNObywKICAgICAgICAgICAgICAgICAgICBNZXNzYWdlQm94SWNvbi5RdWVzdGlvbgogICAgICAgICAgICAgICAgKTsKICAgICAgICAgICAgICAgIGlmIChyZXMgPT0gRGlhbG9nUmVzdWx0LlllcykKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBTeXN0ZW1JbnRlZ3JhdGlvbi5SZW1vdmVQZXJtYW5lbnRJbnN0YWxsKCk7CiAgICAgICAgICAgICAgICAgICAgTWVzc2FnZUJveC5TaG93KCJNdWRyb24gUHJpbnQgQWdlbnQgYXV0by1zdGFydCAmIHNob3J0Y3V0cyByZW1vdmVkLiIsICJNdWRyb24gUHJpbnQgQWdlbnQiLCBNZXNzYWdlQm94QnV0dG9ucy5PSywgTWVzc2FnZUJveEljb24uSW5mb3JtYXRpb24pOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgcmV0dXJuOwogICAgICAgICAgICB9CgogICAgICAgICAgICBib29sIGNyZWF0ZWROZXcgPSBmYWxzZTsKICAgICAgICAgICAgYXBwTXV0ZXggPSBuZXcgTXV0ZXgodHJ1ZSwgQCJHbG9iYWxcTmV4dFN0dWRpb011ZHJvbkFnZW50RXhlTXV0ZXgiLCBvdXQgY3JlYXRlZE5ldyk7CiAgICAgICAgICAgIGlmICghY3JlYXRlZE5ldykKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgaWYgKCFpc1NpbGVudCkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBNZXNzYWdlQm94LlNob3coCiAgICAgICAgICAgICAgICAgICAgICAgICJNdWRyb24gUHJpbnQgQWdlbnQgaXMgYWxyZWFkeSBydW5uaW5nIGluIHRoZSBzeXN0ZW0gdHJheSAoYm90dG9tLXJpZ2h0IG5lYXIgY2xvY2spLiIsCiAgICAgICAgICAgICAgICAgICAgICAgICJNdWRyb24gUHJpbnQgQWdlbnQiLAogICAgICAgICAgICAgICAgICAgICAgICBNZXNzYWdlQm94QnV0dG9ucy5PSywKICAgICAgICAgICAgICAgICAgICAgICAgTWVzc2FnZUJveEljb24uSW5mb3JtYXRpb24KICAgICAgICAgICAgICAgICAgICApOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgcmV0dXJuOwogICAgICAgICAgICB9CgogICAgICAgICAgICB0cnkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgQXBwbGljYXRpb24uUnVuKG5ldyBBZ2VudENvbnRleHQoaXNTaWxlbnQpKTsKICAgICAgICAgICAgfQogICAgICAgICAgICBmaW5hbGx5CiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIHRyeSB7IGlmIChhcHBNdXRleCAhPSBudWxsKSBhcHBNdXRleC5SZWxlYXNlTXV0ZXgoKTsgfSBjYXRjaCB7IH0KICAgICAgICAgICAgfQogICAgICAgIH0KICAgIH0KfQo=";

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
      agentVersion: '2.0',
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
    // 1. GET /api/mudron/state
    if (method === 'GET' && subPath === 'state') {
      const shop = await ensureDefaultShop();
      const [devicesRaw, ordersRaw, pairingsRaw] = await Promise.all([
        fsQueryEq<DeviceDoc>('mudron_devices', 'shopSlug', shop.shopSlug, '', 50),
        fsQueryEq<OrderDoc>('mudron_orders', 'shopSlug', shop.shopSlug, '', 150),
        fsQueryEq<PairingDoc>('mudron_pairings', 'shopSlug', shop.shopSlug, '', 20),
      ]);
      const now = Date.now();
      ordersRaw.sort((a, b) => Number(b.createdAt) - Number(a.createdAt));
      pairingsRaw.sort((a, b) => Number(b.createdAt) - Number(a.createdAt));
      const activePairing = pairingsRaw.find((p) => !p.used && Number(p.expiresAt) > now) || null;
      res.status(200).json({
        shop,
        orders: ordersRaw.slice(0, 120),
        devices: devicesRaw.map(sanitizeDevice),
        activePairing,
        agentVersion: AGENT_VERSION,
        serverTime: now,
      });
      return;
    }

    // 2. GET /api/mudron/public/shop/:slug
    if (method === 'GET' && parts[0] === 'public' && parts[1] === 'shop' && parts[2]) {
      const shop = await ensureDefaultShop();
      const devicesRaw = await fsQueryEq<DeviceDoc>('mudron_devices', 'shopSlug', shop.shopSlug, '', 50);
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
      res.status(200).json({ ok: true, serverTime: now });
      return;
    }

    // 7. GET /api/mudron/agent/jobs (fast FIFO hot path with retry guard)
    if (method === 'GET' && subPath === 'agent/jobs') {
      const dev = await verifyDevice(req);
      if (!dev) {
        res.status(401).json({ error: 'Unauthorized device token.' });
        return;
      }
      const [shop, orders] = await Promise.all([
        ensureDefaultShop(),
        fsQueryEq<OrderDoc>('mudron_orders', 'shopSlug', dev.shopSlug, '', 200),
      ]);
      const now = Date.now();
      const enabledPrinters = (dev.printers || []).filter(
        (p) => p.enabled && p.status !== 'offline' && !isVirtualPrinterName(p.name)
      );
      const jobs = orders
        .filter((o) => {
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
        if (shop.autoDeleteAfterPrint) {
          patch.fileDeleted = true;
          fields.push('fileDeleted');
          await Promise.all([
            deleteOrderFileChunks(orderId),
            fsPatch(`mudron_orders/${orderId}`, patch, fields),
          ]);
        } else {
          await fsPatch(`mudron_orders/${orderId}`, patch, fields);
        }
      } else {
        const nextRetry = Number(order.retryCount || 0) + 1;
        const autoPaused = nextRetry >= 3;
        const nextRetryAt = autoPaused ? 0 : Date.now() + Math.min(60_000, nextRetry * 15_000);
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
      }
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

      // Upload chunks & look up online printers IN PARALLEL
      const [fileChunkCount, devicesRaw] = await Promise.all([
        saveOrderFileChunks(orderId, fileBuf),
        shop.autoPrint
          ? fsQueryEq<DeviceDoc>('mudron_devices', 'shopSlug', shop.shopSlug, '', 25)
          : Promise.resolve([] as DeviceDoc[]),
      ]);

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
      }
      res.status(200).json({ order: { ...order, ...patch } });
      return;
    }

    // 13. DELETE /api/mudron/orders/:id
    if (method === 'DELETE' && parts[0] === 'orders' && parts[1]) {
      const orderId = sanitizeId(parts[1], 'ord');
      await deleteOrderFileChunks(orderId);
      await fsDelete(`mudron_orders/${orderId}`);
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
      res.status(200).json({ device: sanitizeDevice({ ...dev, printers: nextPrinters }) });
      return;
    }

    // 15. DELETE /api/mudron/devices/:deviceId
    if (method === 'DELETE' && parts[0] === 'devices' && parts[1]) {
      const deviceId = sanitizeId(parts[1], 'dev');
      await fsDelete(`mudron_devices/${deviceId}`);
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
