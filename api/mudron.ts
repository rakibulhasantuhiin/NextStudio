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
}

let cachedShop: { doc: ShopDoc; at: number } | null = null;
const SHOP_CACHE_TTL_MS = 5_000;
const verifiedDeviceCache = new Map<string, { doc: DeviceDoc; tokenHash: string; at: number }>();
const DEVICE_CACHE_TTL_MS = 15_000;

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

async function readOrderFileBuffer(orderId: string): Promise<Buffer | null> {
  const chunks = await fsQueryEq<{ index: number; data: string }>(
    'chunks',
    'orderId',
    orderId,
    `mudron_order_files/${orderId}`,
    100
  );
  if (chunks.length === 0) return null;
  chunks.sort((a, b) => Number(a.index) - Number(b.index));
  return Buffer.from(chunks.map((c) => c.data).join(''), 'base64');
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
  "dXNpbmcgU3lzdGVtOwp1c2luZyBTeXN0ZW0uQ29sbGVjdGlvbnMuR2VuZXJpYzsKdXNpbmcgU3lzdGVtLkRpYWdub3N0aWNzOwp1c2luZyBTeXN0ZW0uRHJhd2luZzsKdXNpbmcgU3lzdGVtLkRyYXdpbmcuRHJhd2luZzJEOwp1c2luZyBTeXN0ZW0uRHJhd2luZy5JbWFnaW5nOwp1c2luZyBTeXN0ZW0uRHJhd2luZy5QcmludGluZzsKdXNpbmcgU3lzdGVtLklPOwp1c2luZyBTeXN0ZW0uTmV0Owp1c2luZyBTeXN0ZW0uUmVmbGVjdGlvbjsKdXNpbmcgU3lzdGVtLlJ1bnRpbWUuSW50ZXJvcFNlcnZpY2VzOwp1c2luZyBTeXN0ZW0uVGV4dDsKdXNpbmcgU3lzdGVtLlRocmVhZGluZzsKdXNpbmcgU3lzdGVtLldlYi5TY3JpcHQuU2VyaWFsaXphdGlvbjsKdXNpbmcgU3lzdGVtLldpbmRvd3MuRm9ybXM7CnVzaW5nIE1pY3Jvc29mdC5XaW4zMjsKClthc3NlbWJseTogQXNzZW1ibHlUaXRsZSgiTXVkcm9uIFByaW50IEFnZW50IildClthc3NlbWJseTogQXNzZW1ibHlEZXNjcmlwdGlvbigiTmV4dFN0dWRpbyBNdWRyb24gQmFja2dyb3VuZCBQcmludCBBZ2VudCIpXQpbYXNzZW1ibHk6IEFzc2VtYmx5Q29tcGFueSgiTmV4dFN0dWRpbyIpXQpbYXNzZW1ibHk6IEFzc2VtYmx5UHJvZHVjdCgiTXVkcm9uIFByaW50IEFnZW50IildClthc3NlbWJseTogQXNzZW1ibHlWZXJzaW9uKCIyLjAuMC4wIildClthc3NlbWJseTogQXNzZW1ibHlGaWxlVmVyc2lvbigiMi4wLjAuMCIpXQoKbmFtZXNwYWNlIE5leHRTdHVkaW9NdWRyb25BZ2VudAp7CiAgICBwdWJsaWMgY2xhc3MgQWdlbnRDb25maWcKICAgIHsKICAgICAgICBwdWJsaWMgc3RyaW5nIHNlcnZlclVybDsKICAgICAgICBwdWJsaWMgc3RyaW5nIHBhaXJpbmdDb2RlOwogICAgICAgIHB1YmxpYyBzdHJpbmcgZGV2aWNlSWQ7CiAgICAgICAgcHVibGljIHN0cmluZyBkZXZpY2VUb2tlbjsKICAgICAgICBwdWJsaWMgc3RyaW5nIHNob3BOYW1lOwogICAgICAgIHB1YmxpYyBzdHJpbmcgYWdlbnRWZXJzaW9uOwogICAgICAgIHB1YmxpYyBib29sIGF1dG9QcmludFBhdXNlZDsKCiAgICAgICAgcHVibGljIEFnZW50Q29uZmlnKCkKICAgICAgICB7CiAgICAgICAgICAgIHNlcnZlclVybCA9ICJodHRwczovL25leHRzdHVkaW8tYWxwaGEudmVyY2VsLmFwcCI7CiAgICAgICAgICAgIHBhaXJpbmdDb2RlID0gIiI7CiAgICAgICAgICAgIGRldmljZUlkID0gIiI7CiAgICAgICAgICAgIGRldmljZVRva2VuID0gIiI7CiAgICAgICAgICAgIHNob3BOYW1lID0gIk11ZHJvbiBTaG9wIjsKICAgICAgICAgICAgYWdlbnRWZXJzaW9uID0gIjIuMCI7CiAgICAgICAgICAgIGF1dG9QcmludFBhdXNlZCA9IGZhbHNlOwogICAgICAgIH0KICAgIH0KCiAgICBwdWJsaWMgY2xhc3MgUHJpbnRlckVudHJ5CiAgICB7CiAgICAgICAgcHVibGljIHN0cmluZyBpZDsKICAgICAgICBwdWJsaWMgc3RyaW5nIG5hbWU7CiAgICAgICAgcHVibGljIHN0cmluZyBzdGF0dXM7CiAgICAgICAgcHVibGljIHN0cmluZyB0eXBlOwogICAgICAgIHB1YmxpYyBzdHJpbmdbXSBwYXBlclNpemVzOwogICAgICAgIHB1YmxpYyBzdHJpbmdbXSBkdXBsZXhTaXplczsKICAgICAgICBwdWJsaWMgYm9vbCBpc0RlZmF1bHQ7CiAgICB9CgogICAgaW50ZXJuYWwgc3RhdGljIGNsYXNzIFdpblNwb29sCiAgICB7CiAgICAgICAgW0RsbEltcG9ydCgid2luc3Bvb2wuZHJ2IiwgQ2hhclNldCA9IENoYXJTZXQuQXV0bywgU2V0TGFzdEVycm9yID0gdHJ1ZSldCiAgICAgICAgcHJpdmF0ZSBzdGF0aWMgZXh0ZXJuIGJvb2wgT3BlblByaW50ZXIoc3RyaW5nIHBQcmludGVyTmFtZSwgb3V0IEludFB0ciBwaFByaW50ZXIsIEludFB0ciBwRGVmYXVsdCk7CgogICAgICAgIFtEbGxJbXBvcnQoIndpbnNwb29sLmRydiIsIFNldExhc3RFcnJvciA9IHRydWUpXQogICAgICAgIHByaXZhdGUgc3RhdGljIGV4dGVybiBib29sIENsb3NlUHJpbnRlcihJbnRQdHIgaFByaW50ZXIpOwoKICAgICAgICBbRGxsSW1wb3J0KCJ3aW5zcG9vbC5kcnYiLCBDaGFyU2V0ID0gQ2hhclNldC5BdXRvLCBTZXRMYXN0RXJyb3IgPSB0cnVlKV0KICAgICAgICBwcml2YXRlIHN0YXRpYyBleHRlcm4gYm9vbCBHZXRQcmludGVyKEludFB0ciBoUHJpbnRlciwgaW50IExldmVsLCBJbnRQdHIgcFByaW50ZXIsIGludCBjYkJ1Ziwgb3V0IGludCBwY2JOZWVkZWQpOwoKICAgICAgICBwdWJsaWMgc3RhdGljIHN0cmluZyBHZXRQcmludGVyU3RhdHVzU3RyaW5nKHN0cmluZyBwcmludGVyTmFtZSkKICAgICAgICB7CiAgICAgICAgICAgIEludFB0ciBoUHJpbnRlciA9IEludFB0ci5aZXJvOwogICAgICAgICAgICBJbnRQdHIgYnVmZmVyID0gSW50UHRyLlplcm87CiAgICAgICAgICAgIHRyeQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBpZiAoIU9wZW5QcmludGVyKHByaW50ZXJOYW1lLCBvdXQgaFByaW50ZXIsIEludFB0ci5aZXJvKSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICByZXR1cm4gInJlYWR5IjsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIGludCBuZWVkZWQgPSAwOwogICAgICAgICAgICAgICAgR2V0UHJpbnRlcihoUHJpbnRlciwgNiwgSW50UHRyLlplcm8sIDAsIG91dCBuZWVkZWQpOwogICAgICAgICAgICAgICAgaWYgKG5lZWRlZCA8PSAwKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIHJldHVybiAicmVhZHkiOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgYnVmZmVyID0gTWFyc2hhbC5BbGxvY0hHbG9iYWwobmVlZGVkKTsKICAgICAgICAgICAgICAgIGlmIChHZXRQcmludGVyKGhQcmludGVyLCA2LCBidWZmZXIsIG5lZWRlZCwgb3V0IG5lZWRlZCkpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgaW50IHN0YXR1c0ZsYWdzID0gTWFyc2hhbC5SZWFkSW50MzIoYnVmZmVyKTsKICAgICAgICAgICAgICAgICAgICAvLyBQUklOVEVSX1NUQVRVU19PRkZMSU5FICgweDgwKSB8IEVSUk9SICgweDAyKSB8IE5PVF9BVkFJTEFCTEUgKDB4MTAwMCkgfCBVU0VSX0lOVEVSVkVOVElPTiAoMHgxMDAwMDApCiAgICAgICAgICAgICAgICAgICAgaWYgKChzdGF0dXNGbGFncyAmIDB4MDAwMDAwODApICE9IDAgfHwKICAgICAgICAgICAgICAgICAgICAgICAgKHN0YXR1c0ZsYWdzICYgMHgwMDAwMDAwMikgIT0gMCB8fAogICAgICAgICAgICAgICAgICAgICAgICAoc3RhdHVzRmxhZ3MgJiAweDAwMDAxMDAwKSAhPSAwKQogICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgcmV0dXJuICJvZmZsaW5lIjsKICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICAgICAgLy8gUFJJTlRFUl9TVEFUVVNfUFJJTlRJTkcgKDB4NDAwKSB8IFBST0NFU1NJTkcgKDB4NDAwMCkgfCBCVVNZICgweDIwMCkKICAgICAgICAgICAgICAgICAgICBpZiAoKHN0YXR1c0ZsYWdzICYgMHgwMDAwMDQwMCkgIT0gMCB8fAogICAgICAgICAgICAgICAgICAgICAgICAoc3RhdHVzRmxhZ3MgJiAweDAwMDA0MDAwKSAhPSAwIHx8CiAgICAgICAgICAgICAgICAgICAgICAgIChzdGF0dXNGbGFncyAmIDB4MDAwMDAyMDApICE9IDApCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICByZXR1cm4gImJ1c3kiOwogICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgfQogICAgICAgICAgICBjYXRjaAogICAgICAgICAgICB7CiAgICAgICAgICAgIH0KICAgICAgICAgICAgZmluYWxseQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBpZiAoYnVmZmVyICE9IEludFB0ci5aZXJvKSBNYXJzaGFsLkZyZWVIR2xvYmFsKGJ1ZmZlcik7CiAgICAgICAgICAgICAgICBpZiAoaFByaW50ZXIgIT0gSW50UHRyLlplcm8pIENsb3NlUHJpbnRlcihoUHJpbnRlcik7CiAgICAgICAgICAgIH0KICAgICAgICAgICAgcmV0dXJuICJyZWFkeSI7CiAgICAgICAgfQogICAgfQoKICAgIGludGVybmFsIHN0YXRpYyBjbGFzcyBJY29uSGVscGVyCiAgICB7CiAgICAgICAgcHVibGljIHN0YXRpYyBCaXRtYXAgRHJhd1ByaW50ZXJCaXRtYXAoaW50IHNpemUsIGJvb2wgd2l0aERvdCwgYm9vbCBpc09ubGluZSkKICAgICAgICB7CiAgICAgICAgICAgIEJpdG1hcCBibXAgPSBuZXcgQml0bWFwKHNpemUsIHNpemUsIFBpeGVsRm9ybWF0LkZvcm1hdDMyYnBwQXJnYik7CiAgICAgICAgICAgIHVzaW5nIChHcmFwaGljcyBnID0gR3JhcGhpY3MuRnJvbUltYWdlKGJtcCkpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGcuU21vb3RoaW5nTW9kZSA9IFNtb290aGluZ01vZGUuQW50aUFsaWFzOwogICAgICAgICAgICAgICAgZy5DbGVhcihDb2xvci5UcmFuc3BhcmVudCk7CgogICAgICAgICAgICAgICAgZmxvYXQgcyA9IHNpemUgLyA2NGY7CgogICAgICAgICAgICAgICAgLy8gU29mdCBzaGFkb3cgdW5kZXIgcHJpbnRlcgogICAgICAgICAgICAgICAgdXNpbmcgKFNvbGlkQnJ1c2ggc2hhZG93ID0gbmV3IFNvbGlkQnJ1c2goQ29sb3IuRnJvbUFyZ2IoNDUsIDE1LCAyMywgNDIpKSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBnLkZpbGxFbGxpcHNlKHNoYWRvdywgOCAqIHMsIDUwICogcywgNDggKiBzLCA4ICogcyk7CiAgICAgICAgICAgICAgICB9CgogICAgICAgICAgICAgICAgLy8gQmFjayBwYXBlciBzaGVldAogICAgICAgICAgICAgICAgdXNpbmcgKFNvbGlkQnJ1c2ggcGFwZXJCYWNrID0gbmV3IFNvbGlkQnJ1c2goQ29sb3IuRnJvbUFyZ2IoMjQ4LCAyNTAsIDI1MikpKQogICAgICAgICAgICAgICAgdXNpbmcgKFBlbiBwYXBlclBlbiA9IG5ldyBQZW4oQ29sb3IuRnJvbUFyZ2IoMTQ4LCAxNjMsIDE4NCksIE1hdGguTWF4KDFmLCAxLjVmICogcykpKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIFJlY3RhbmdsZUYgdG9wUGFwZXIgPSBuZXcgUmVjdGFuZ2xlRigxOCAqIHMsIDggKiBzLCAyOCAqIHMsIDE4ICogcyk7CiAgICAgICAgICAgICAgICAgICAgZy5GaWxsUmVjdGFuZ2xlKHBhcGVyQmFjaywgdG9wUGFwZXIpOwogICAgICAgICAgICAgICAgICAgIGcuRHJhd1JlY3RhbmdsZShwYXBlclBlbiwgdG9wUGFwZXIuWCwgdG9wUGFwZXIuWSwgdG9wUGFwZXIuV2lkdGgsIHRvcFBhcGVyLkhlaWdodCk7CiAgICAgICAgICAgICAgICB9CgogICAgICAgICAgICAgICAgLy8gUHJpbnRlciBib2R5IChkYXJrIHNsYXRlIC8gYmx1ZSBhY2NlbnQpCiAgICAgICAgICAgICAgICB1c2luZyAoTGluZWFyR3JhZGllbnRCcnVzaCBib2R5QnJ1c2ggPSBuZXcgTGluZWFyR3JhZGllbnRCcnVzaCgKICAgICAgICAgICAgICAgICAgICBuZXcgUG9pbnRGKDAsIDIwICogcyksCiAgICAgICAgICAgICAgICAgICAgbmV3IFBvaW50RigwLCA0OCAqIHMpLAogICAgICAgICAgICAgICAgICAgIENvbG9yLkZyb21BcmdiKDUxLCA2NSwgODUpLAogICAgICAgICAgICAgICAgICAgIENvbG9yLkZyb21BcmdiKDE1LCAyMywgNDIpKSkKICAgICAgICAgICAgICAgIHVzaW5nIChQZW4gYm9keUJvcmRlciA9IG5ldyBQZW4oQ29sb3IuRnJvbUFyZ2IoMTUsIDIzLCA0MiksIE1hdGguTWF4KDFmLCAxLjVmICogcykpKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIEdyYXBoaWNzUGF0aCBib2R5ID0gUm91bmRlZFJlY3QobmV3IFJlY3RhbmdsZUYoOCAqIHMsIDIyICogcywgNDggKiBzLCAyNCAqIHMpLCA2ICogcyk7CiAgICAgICAgICAgICAgICAgICAgZy5GaWxsUGF0aChib2R5QnJ1c2gsIGJvZHkpOwogICAgICAgICAgICAgICAgICAgIGcuRHJhd1BhdGgoYm9keUJvcmRlciwgYm9keSk7CiAgICAgICAgICAgICAgICB9CgogICAgICAgICAgICAgICAgLy8gQmx1ZSB0b3Agc3RyaXAKICAgICAgICAgICAgICAgIHVzaW5nIChTb2xpZEJydXNoIGFjY2VudCA9IG5ldyBTb2xpZEJydXNoKENvbG9yLkZyb21BcmdiKDM3LCA5OSwgMjM1KSkpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgR3JhcGhpY3NQYXRoIHN0cmlwID0gUm91bmRlZFJlY3QobmV3IFJlY3RhbmdsZUYoMTIgKiBzLCAyNCAqIHMsIDQwICogcywgNiAqIHMpLCAzICogcyk7CiAgICAgICAgICAgICAgICAgICAgZy5GaWxsUGF0aChhY2NlbnQsIHN0cmlwKTsKICAgICAgICAgICAgICAgIH0KCiAgICAgICAgICAgICAgICAvLyBTdGF0dXMgTEVEIG9uIHByaW50ZXIKICAgICAgICAgICAgICAgIHVzaW5nIChTb2xpZEJydXNoIGxlZCA9IG5ldyBTb2xpZEJydXNoKGlzT25saW5lID8gQ29sb3IuRnJvbUFyZ2IoMTYsIDE4NSwgMTI5KSA6IENvbG9yLkZyb21BcmdiKDI0NSwgMTU4LCAxMSkpKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIGcuRmlsbEVsbGlwc2UobGVkLCA0NiAqIHMsIDMyICogcywgNC41ZiAqIHMsIDQuNWYgKiBzKTsKICAgICAgICAgICAgICAgIH0KCiAgICAgICAgICAgICAgICAvLyBQYXBlciBvdXRwdXQgc2xvdAogICAgICAgICAgICAgICAgdXNpbmcgKFNvbGlkQnJ1c2ggc2xvdCA9IG5ldyBTb2xpZEJydXNoKENvbG9yLkZyb21BcmdiKDIsIDYsIDIzKSkpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgZy5GaWxsUmVjdGFuZ2xlKHNsb3QsIDE2ICogcywgMzggKiBzLCAzMiAqIHMsIDUgKiBzKTsKICAgICAgICAgICAgICAgIH0KCiAgICAgICAgICAgICAgICAvLyBQcmludGVkIHBhcGVyIHNoZWV0IGNvbWluZyBvdXQKICAgICAgICAgICAgICAgIHVzaW5nIChTb2xpZEJydXNoIHBhcGVyT3V0ID0gbmV3IFNvbGlkQnJ1c2goQ29sb3IuV2hpdGUpKQogICAgICAgICAgICAgICAgdXNpbmcgKFBlbiBvdXRQZW4gPSBuZXcgUGVuKENvbG9yLkZyb21BcmdiKDEwMCwgMTE2LCAxMzkpLCBNYXRoLk1heCgxZiwgMS40ZiAqIHMpKSkKICAgICAgICAgICAgICAgIHVzaW5nIChTb2xpZEJydXNoIGxpbmVCcnVzaCA9IG5ldyBTb2xpZEJydXNoKENvbG9yLkZyb21BcmdiKDM3LCA5OSwgMjM1KSkpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgUmVjdGFuZ2xlRiBvdXRSZWN0ID0gbmV3IFJlY3RhbmdsZUYoMTkgKiBzLCA0MCAqIHMsIDI2ICogcywgMTYgKiBzKTsKICAgICAgICAgICAgICAgICAgICBnLkZpbGxSZWN0YW5nbGUocGFwZXJPdXQsIG91dFJlY3QpOwogICAgICAgICAgICAgICAgICAgIGcuRHJhd1JlY3RhbmdsZShvdXRQZW4sIG91dFJlY3QuWCwgb3V0UmVjdC5ZLCBvdXRSZWN0LldpZHRoLCBvdXRSZWN0LkhlaWdodCk7CiAgICAgICAgICAgICAgICAgICAgZy5GaWxsUmVjdGFuZ2xlKGxpbmVCcnVzaCwgMjMgKiBzLCA0NCAqIHMsIDE4ICogcywgMi4yZiAqIHMpOwogICAgICAgICAgICAgICAgICAgIGcuRmlsbFJlY3RhbmdsZShuZXcgU29saWRCcnVzaChDb2xvci5Gcm9tQXJnYigxNDgsIDE2MywgMTg0KSksIDIzICogcywgNDkgKiBzLCAxMyAqIHMsIDJmICogcyk7CiAgICAgICAgICAgICAgICAgICAgZy5GaWxsUmVjdGFuZ2xlKG5ldyBTb2xpZEJydXNoKENvbG9yLkZyb21BcmdiKDIwMywgMjEzLCAyMjUpKSwgMjMgKiBzLCA1MyAqIHMsIDE2ICogcywgMS42ZiAqIHMpOwogICAgICAgICAgICAgICAgfQoKICAgICAgICAgICAgICAgIC8vIE9wdGlvbmFsIHRyYXkgc3RhdHVzIGRvdAogICAgICAgICAgICAgICAgaWYgKHdpdGhEb3QpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgZmxvYXQgZG90U2l6ZSA9IDIwICogczsKICAgICAgICAgICAgICAgICAgICBmbG9hdCBkeCA9IHNpemUgLSBkb3RTaXplIC0gMSAqIHM7CiAgICAgICAgICAgICAgICAgICAgZmxvYXQgZHkgPSBzaXplIC0gZG90U2l6ZSAtIDEgKiBzOwogICAgICAgICAgICAgICAgICAgIHVzaW5nIChTb2xpZEJydXNoIHJpbmcgPSBuZXcgU29saWRCcnVzaChDb2xvci5XaGl0ZSkpCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICBnLkZpbGxFbGxpcHNlKHJpbmcsIGR4IC0gMi41ZiAqIHMsIGR5IC0gMi41ZiAqIHMsIGRvdFNpemUgKyA1ICogcywgZG90U2l6ZSArIDUgKiBzKTsKICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICAgICAgdXNpbmcgKFNvbGlkQnJ1c2ggZG90ID0gbmV3IFNvbGlkQnJ1c2goaXNPbmxpbmUgPyBDb2xvci5Gcm9tQXJnYigxNiwgMTg1LCAxMjkpIDogQ29sb3IuRnJvbUFyZ2IoMjQ1LCAxNTgsIDExKSkpCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICBnLkZpbGxFbGxpcHNlKGRvdCwgZHgsIGR5LCBkb3RTaXplLCBkb3RTaXplKTsKICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgIH0KICAgICAgICAgICAgcmV0dXJuIGJtcDsKICAgICAgICB9CgogICAgICAgIHByaXZhdGUgc3RhdGljIEdyYXBoaWNzUGF0aCBSb3VuZGVkUmVjdChSZWN0YW5nbGVGIGJvdW5kcywgZmxvYXQgcmFkaXVzKQogICAgICAgIHsKICAgICAgICAgICAgZmxvYXQgZCA9IHJhZGl1cyAqIDJmOwogICAgICAgICAgICBHcmFwaGljc1BhdGggcGF0aCA9IG5ldyBHcmFwaGljc1BhdGgoKTsKICAgICAgICAgICAgcGF0aC5BZGRBcmMoYm91bmRzLlgsIGJvdW5kcy5ZLCBkLCBkLCAxODAsIDkwKTsKICAgICAgICAgICAgcGF0aC5BZGRBcmMoYm91bmRzLlJpZ2h0IC0gZCwgYm91bmRzLlksIGQsIGQsIDI3MCwgOTApOwogICAgICAgICAgICBwYXRoLkFkZEFyYyhib3VuZHMuUmlnaHQgLSBkLCBib3VuZHMuQm90dG9tIC0gZCwgZCwgZCwgMCwgOTApOwogICAgICAgICAgICBwYXRoLkFkZEFyYyhib3VuZHMuWCwgYm91bmRzLkJvdHRvbSAtIGQsIGQsIGQsIDkwLCA5MCk7CiAgICAgICAgICAgIHBhdGguQ2xvc2VGaWd1cmUoKTsKICAgICAgICAgICAgcmV0dXJuIHBhdGg7CiAgICAgICAgfQoKICAgICAgICBbRGxsSW1wb3J0KCJ1c2VyMzIuZGxsIiwgQ2hhclNldCA9IENoYXJTZXQuQXV0byldCiAgICAgICAgcHJpdmF0ZSBzdGF0aWMgZXh0ZXJuIGJvb2wgRGVzdHJveUljb24oSW50UHRyIGhhbmRsZSk7CgogICAgICAgIHB1YmxpYyBzdGF0aWMgSWNvbiBDcmVhdGVUcmF5SWNvbihib29sIGlzT25saW5lKQogICAgICAgIHsKICAgICAgICAgICAgdXNpbmcgKEJpdG1hcCBibXAgPSBEcmF3UHJpbnRlckJpdG1hcCgzMiwgdHJ1ZSwgaXNPbmxpbmUpKQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBJbnRQdHIgaEljb24gPSBibXAuR2V0SGljb24oKTsKICAgICAgICAgICAgICAgIHRyeQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIHJldHVybiAoSWNvbilJY29uLkZyb21IYW5kbGUoaEljb24pLkNsb25lKCk7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICBmaW5hbGx5CiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgRGVzdHJveUljb24oaEljb24pOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICB9CiAgICAgICAgfQoKICAgICAgICBwdWJsaWMgc3RhdGljIHZvaWQgU2F2ZUljb0ZpbGUoc3RyaW5nIHBhdGgpCiAgICAgICAgewogICAgICAgICAgICB0cnkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgaW50W10gc2l6ZXMgPSBuZXcgaW50W10geyA2NCwgMzIgfTsKICAgICAgICAgICAgICAgIExpc3Q8Ynl0ZVtdPiBwbmdGcmFtZXMgPSBuZXcgTGlzdDxieXRlW10+KCk7CiAgICAgICAgICAgICAgICBmb3JlYWNoIChpbnQgc3ogaW4gc2l6ZXMpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgdXNpbmcgKEJpdG1hcCBibXAgPSBEcmF3UHJpbnRlckJpdG1hcChzeiwgZmFsc2UsIHRydWUpKQogICAgICAgICAgICAgICAgICAgIHVzaW5nIChNZW1vcnlTdHJlYW0gbXMgPSBuZXcgTWVtb3J5U3RyZWFtKCkpCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICBibXAuU2F2ZShtcywgSW1hZ2VGb3JtYXQuUG5nKTsKICAgICAgICAgICAgICAgICAgICAgICAgcG5nRnJhbWVzLkFkZChtcy5Ub0FycmF5KCkpOwogICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIH0KCiAgICAgICAgICAgICAgICB1c2luZyAoRmlsZVN0cmVhbSBmcyA9IG5ldyBGaWxlU3RyZWFtKHBhdGgsIEZpbGVNb2RlLkNyZWF0ZSwgRmlsZUFjY2Vzcy5Xcml0ZSkpCiAgICAgICAgICAgICAgICB1c2luZyAoQmluYXJ5V3JpdGVyIGJ3ID0gbmV3IEJpbmFyeVdyaXRlcihmcykpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgLy8gSUNPTkRJUiBoZWFkZXIKICAgICAgICAgICAgICAgICAgICBidy5Xcml0ZSgoc2hvcnQpMCk7IC8vIHJlc2VydmVkCiAgICAgICAgICAgICAgICAgICAgYncuV3JpdGUoKHNob3J0KTEpOyAvLyB0eXBlID0gSUNPCiAgICAgICAgICAgICAgICAgICAgYncuV3JpdGUoKHNob3J0KXNpemVzLkxlbmd0aCk7CgogICAgICAgICAgICAgICAgICAgIGludCBvZmZzZXQgPSA2ICsgKDE2ICogc2l6ZXMuTGVuZ3RoKTsKICAgICAgICAgICAgICAgICAgICBmb3IgKGludCBpID0gMDsgaSA8IHNpemVzLkxlbmd0aDsgaSsrKQogICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgaW50IHN6ID0gc2l6ZXNbaV07CiAgICAgICAgICAgICAgICAgICAgICAgIGJ5dGVbXSBkYXRhID0gcG5nRnJhbWVzW2ldOwogICAgICAgICAgICAgICAgICAgICAgICBidy5Xcml0ZSgoYnl0ZSkoc3ogPj0gMjU2ID8gMCA6IHN6KSk7CiAgICAgICAgICAgICAgICAgICAgICAgIGJ3LldyaXRlKChieXRlKShzeiA+PSAyNTYgPyAwIDogc3opKTsKICAgICAgICAgICAgICAgICAgICAgICAgYncuV3JpdGUoKGJ5dGUpMCk7IC8vIGNvbG9yIGNvdW50CiAgICAgICAgICAgICAgICAgICAgICAgIGJ3LldyaXRlKChieXRlKTApOyAvLyByZXNlcnZlZAogICAgICAgICAgICAgICAgICAgICAgICBidy5Xcml0ZSgoc2hvcnQpMSk7IC8vIHBsYW5lcwogICAgICAgICAgICAgICAgICAgICAgICBidy5Xcml0ZSgoc2hvcnQpMzIpOyAvLyBicHAKICAgICAgICAgICAgICAgICAgICAgICAgYncuV3JpdGUoZGF0YS5MZW5ndGgpOwogICAgICAgICAgICAgICAgICAgICAgICBidy5Xcml0ZShvZmZzZXQpOwogICAgICAgICAgICAgICAgICAgICAgICBvZmZzZXQgKz0gZGF0YS5MZW5ndGg7CiAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgICAgIGZvcmVhY2ggKGJ5dGVbXSBkYXRhIGluIHBuZ0ZyYW1lcykKICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgIGJ3LldyaXRlKGRhdGEpOwogICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgfQogICAgICAgICAgICBjYXRjaAogICAgICAgICAgICB7CiAgICAgICAgICAgIH0KICAgICAgICB9CiAgICB9CgogICAgaW50ZXJuYWwgc3RhdGljIGNsYXNzIFN5c3RlbUludGVncmF0aW9uCiAgICB7CiAgICAgICAgcHVibGljIHN0YXRpYyByZWFkb25seSBzdHJpbmcgSW5zdGFsbERpciA9IFBhdGguQ29tYmluZSgKICAgICAgICAgICAgRW52aXJvbm1lbnQuR2V0Rm9sZGVyUGF0aChFbnZpcm9ubWVudC5TcGVjaWFsRm9sZGVyLkxvY2FsQXBwbGljYXRpb25EYXRhKSwKICAgICAgICAgICAgIk5leHRTdHVkaW9NdWRyb25BZ2VudCIKICAgICAgICApOwogICAgICAgIHB1YmxpYyBzdGF0aWMgcmVhZG9ubHkgc3RyaW5nIEJhY2t1cERpciA9IFBhdGguQ29tYmluZSgKICAgICAgICAgICAgRW52aXJvbm1lbnQuR2V0Rm9sZGVyUGF0aChFbnZpcm9ubWVudC5TcGVjaWFsRm9sZGVyLkFwcGxpY2F0aW9uRGF0YSksCiAgICAgICAgICAgICJOZXh0U3R1ZGlvTXVkcm9uQWdlbnQiCiAgICAgICAgKTsKICAgICAgICBwdWJsaWMgc3RhdGljIHJlYWRvbmx5IHN0cmluZyBFeGVQYXRoID0gUGF0aC5Db21iaW5lKEluc3RhbGxEaXIsICJNdWRyb25BZ2VudC5leGUiKTsKICAgICAgICBwdWJsaWMgc3RhdGljIHJlYWRvbmx5IHN0cmluZyBJY29uUGF0aCA9IFBhdGguQ29tYmluZShJbnN0YWxsRGlyLCAibXVkcm9uLmljbyIpOwogICAgICAgIHB1YmxpYyBzdGF0aWMgcmVhZG9ubHkgc3RyaW5nIENvbmZpZ1BhdGggPSBQYXRoLkNvbWJpbmUoSW5zdGFsbERpciwgImNvbmZpZy5qc29uIik7CiAgICAgICAgcHVibGljIHN0YXRpYyByZWFkb25seSBzdHJpbmcgQmFja3VwQ29uZmlnUGF0aCA9IFBhdGguQ29tYmluZShCYWNrdXBEaXIsICJjb25maWcuanNvbiIpOwogICAgICAgIHB1YmxpYyBzdGF0aWMgcmVhZG9ubHkgc3RyaW5nIEJvb3RzdHJhcFBhdGggPSBQYXRoLkNvbWJpbmUoSW5zdGFsbERpciwgImJvb3RzdHJhcC5qc29uIik7CgogICAgICAgIHByaXZhdGUgY29uc3Qgc3RyaW5nIFJ1bktleVBhdGggPSBAIlNvZnR3YXJlXE1pY3Jvc29mdFxXaW5kb3dzXEN1cnJlbnRWZXJzaW9uXFJ1biI7CiAgICAgICAgcHJpdmF0ZSBjb25zdCBzdHJpbmcgUnVuVmFsdWVOYW1lID0gIk11ZHJvbiBQcmludCBBZ2VudCI7CiAgICAgICAgcHJpdmF0ZSBjb25zdCBzdHJpbmcgVW5pbnN0YWxsS2V5UGF0aCA9IEAiU29mdHdhcmVcTWljcm9zb2Z0XFdpbmRvd3NcQ3VycmVudFZlcnNpb25cVW5pbnN0YWxsXE5leHRTdHVkaW9NdWRyb25BZ2VudCI7CgogICAgICAgIHB1YmxpYyBzdGF0aWMgdm9pZCBFbnN1cmVEaXJlY3RvcmllcygpCiAgICAgICAgewogICAgICAgICAgICBpZiAoIURpcmVjdG9yeS5FeGlzdHMoSW5zdGFsbERpcikpIERpcmVjdG9yeS5DcmVhdGVEaXJlY3RvcnkoSW5zdGFsbERpcik7CiAgICAgICAgICAgIGlmICghRGlyZWN0b3J5LkV4aXN0cyhCYWNrdXBEaXIpKSBEaXJlY3RvcnkuQ3JlYXRlRGlyZWN0b3J5KEJhY2t1cERpcik7CiAgICAgICAgfQoKICAgICAgICBwdWJsaWMgc3RhdGljIHZvaWQgQ29weVNlbGZJZk5lZWRlZCgpCiAgICAgICAgewogICAgICAgICAgICB0cnkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgRW5zdXJlRGlyZWN0b3JpZXMoKTsKICAgICAgICAgICAgICAgIHN0cmluZyBjdXJyZW50RXhlID0gQXBwbGljYXRpb24uRXhlY3V0YWJsZVBhdGg7CiAgICAgICAgICAgICAgICBpZiAoIXN0cmluZy5FcXVhbHMoUGF0aC5HZXRGdWxsUGF0aChjdXJyZW50RXhlKSwgUGF0aC5HZXRGdWxsUGF0aChFeGVQYXRoKSwgU3RyaW5nQ29tcGFyaXNvbi5PcmRpbmFsSWdub3JlQ2FzZSkpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgRmlsZS5Db3B5KGN1cnJlbnRFeGUsIEV4ZVBhdGgsIHRydWUpOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICB9CiAgICAgICAgICAgIGNhdGNoCiAgICAgICAgICAgIHsKICAgICAgICAgICAgfQogICAgICAgIH0KCiAgICAgICAgcHVibGljIHN0YXRpYyB2b2lkIENyZWF0ZVNob3J0Y3V0KHN0cmluZyBzaG9ydGN1dFBhdGgsIHN0cmluZyB0YXJnZXRQYXRoLCBzdHJpbmcgYXJndW1lbnRzLCBzdHJpbmcgZGVzY3JpcHRpb24sIHN0cmluZyBpY29uTG9jYXRpb24pCiAgICAgICAgewogICAgICAgICAgICB0cnkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgVHlwZSBzaGVsbFR5cGUgPSBUeXBlLkdldFR5cGVGcm9tUHJvZ0lEKCJXU2NyaXB0LlNoZWxsIik7CiAgICAgICAgICAgICAgICBpZiAoc2hlbGxUeXBlID09IG51bGwpIHJldHVybjsKICAgICAgICAgICAgICAgIG9iamVjdCBzaGVsbCA9IEFjdGl2YXRvci5DcmVhdGVJbnN0YW5jZShzaGVsbFR5cGUpOwogICAgICAgICAgICAgICAgb2JqZWN0IHNob3J0Y3V0ID0gc2hlbGxUeXBlLkludm9rZU1lbWJlcigiQ3JlYXRlU2hvcnRjdXQiLCBCaW5kaW5nRmxhZ3MuSW52b2tlTWV0aG9kLCBudWxsLCBzaGVsbCwgbmV3IG9iamVjdFtdIHsgc2hvcnRjdXRQYXRoIH0pOwogICAgICAgICAgICAgICAgVHlwZSBzY1R5cGUgPSBzaG9ydGN1dC5HZXRUeXBlKCk7CiAgICAgICAgICAgICAgICBzY1R5cGUuSW52b2tlTWVtYmVyKCJUYXJnZXRQYXRoIiwgQmluZGluZ0ZsYWdzLlNldFByb3BlcnR5LCBudWxsLCBzaG9ydGN1dCwgbmV3IG9iamVjdFtdIHsgdGFyZ2V0UGF0aCB9KTsKICAgICAgICAgICAgICAgIHNjVHlwZS5JbnZva2VNZW1iZXIoIkFyZ3VtZW50cyIsIEJpbmRpbmdGbGFncy5TZXRQcm9wZXJ0eSwgbnVsbCwgc2hvcnRjdXQsIG5ldyBvYmplY3RbXSB7IGFyZ3VtZW50cyB9KTsKICAgICAgICAgICAgICAgIHNjVHlwZS5JbnZva2VNZW1iZXIoIldvcmtpbmdEaXJlY3RvcnkiLCBCaW5kaW5nRmxhZ3MuU2V0UHJvcGVydHksIG51bGwsIHNob3J0Y3V0LCBuZXcgb2JqZWN0W10geyBJbnN0YWxsRGlyIH0pOwogICAgICAgICAgICAgICAgc2NUeXBlLkludm9rZU1lbWJlcigiRGVzY3JpcHRpb24iLCBCaW5kaW5nRmxhZ3MuU2V0UHJvcGVydHksIG51bGwsIHNob3J0Y3V0LCBuZXcgb2JqZWN0W10geyBkZXNjcmlwdGlvbiB9KTsKICAgICAgICAgICAgICAgIHNjVHlwZS5JbnZva2VNZW1iZXIoIldpbmRvd1N0eWxlIiwgQmluZGluZ0ZsYWdzLlNldFByb3BlcnR5LCBudWxsLCBzaG9ydGN1dCwgbmV3IG9iamVjdFtdIHsgMSB9KTsKICAgICAgICAgICAgICAgIGlmICghc3RyaW5nLklzTnVsbE9yRW1wdHkoaWNvbkxvY2F0aW9uKSAmJiBGaWxlLkV4aXN0cyhpY29uTG9jYXRpb24pKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIHNjVHlwZS5JbnZva2VNZW1iZXIoIkljb25Mb2NhdGlvbiIsIEJpbmRpbmdGbGFncy5TZXRQcm9wZXJ0eSwgbnVsbCwgc2hvcnRjdXQsIG5ldyBvYmplY3RbXSB7IGljb25Mb2NhdGlvbiArICIsMCIgfSk7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICBzY1R5cGUuSW52b2tlTWVtYmVyKCJTYXZlIiwgQmluZGluZ0ZsYWdzLkludm9rZU1ldGhvZCwgbnVsbCwgc2hvcnRjdXQsIG51bGwpOwogICAgICAgICAgICB9CiAgICAgICAgICAgIGNhdGNoCiAgICAgICAgICAgIHsKICAgICAgICAgICAgfQogICAgICAgIH0KCiAgICAgICAgcHVibGljIHN0YXRpYyB2b2lkIFJlZ2lzdGVyUGVybWFuZW50SW5zdGFsbCgpCiAgICAgICAgewogICAgICAgICAgICB0cnkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgRW5zdXJlRGlyZWN0b3JpZXMoKTsKICAgICAgICAgICAgICAgIENvcHlTZWxmSWZOZWVkZWQoKTsKICAgICAgICAgICAgICAgIEljb25IZWxwZXIuU2F2ZUljb0ZpbGUoSWNvblBhdGgpOwoKICAgICAgICAgICAgICAgIHN0cmluZyB0YXJnZXQgPSBGaWxlLkV4aXN0cyhFeGVQYXRoKSA/IEV4ZVBhdGggOiBBcHBsaWNhdGlvbi5FeGVjdXRhYmxlUGF0aDsKCiAgICAgICAgICAgICAgICAvLyAxLiBEZXNrdG9wIHNob3J0Y3V0ICgiTXVkcm9uIikKICAgICAgICAgICAgICAgIHN0cmluZyBkZXNrdG9wID0gRW52aXJvbm1lbnQuR2V0Rm9sZGVyUGF0aChFbnZpcm9ubWVudC5TcGVjaWFsRm9sZGVyLkRlc2t0b3BEaXJlY3RvcnkpOwogICAgICAgICAgICAgICAgQ3JlYXRlU2hvcnRjdXQoUGF0aC5Db21iaW5lKGRlc2t0b3AsICJNdWRyb24ubG5rIiksIHRhcmdldCwgIiIsICJNdWRyb24gUHJpbnQgQWdlbnQiLCBJY29uUGF0aCk7CgogICAgICAgICAgICAgICAgLy8gMi4gU3RhcnQgTWVudSBzaG9ydGN1dAogICAgICAgICAgICAgICAgc3RyaW5nIHN0YXJ0TWVudSA9IFBhdGguQ29tYmluZShFbnZpcm9ubWVudC5HZXRGb2xkZXJQYXRoKEVudmlyb25tZW50LlNwZWNpYWxGb2xkZXIuUHJvZ3JhbXMpLCAiTXVkcm9uLmxuayIpOwogICAgICAgICAgICAgICAgQ3JlYXRlU2hvcnRjdXQoc3RhcnRNZW51LCB0YXJnZXQsICIiLCAiTXVkcm9uIFByaW50IEFnZW50IiwgSWNvblBhdGgpOwoKICAgICAgICAgICAgICAgIC8vIDMuIFRhc2sgTWFuYWdlciAtPiBTdGFydHVwIEFwcHMgUmVnaXN0cnkgZW50cnkKICAgICAgICAgICAgICAgIHVzaW5nIChSZWdpc3RyeUtleSBydW5LZXkgPSBSZWdpc3RyeS5DdXJyZW50VXNlci5DcmVhdGVTdWJLZXkoUnVuS2V5UGF0aCkpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgaWYgKHJ1bktleSAhPSBudWxsKQogICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgcnVuS2V5LlNldFZhbHVlKFJ1blZhbHVlTmFtZSwgIlwiIiArIHRhcmdldCArICJcIiAtLXNpbGVudCIsIFJlZ2lzdHJ5VmFsdWVLaW5kLlN0cmluZyk7CiAgICAgICAgICAgICAgICAgICAgICAgIC8vIEVuc3VyZSBXaW5kb3dzIGRpZCBub3QgbGVhdmUgb2xkIG5hbWUgYmVoaW5kCiAgICAgICAgICAgICAgICAgICAgICAgIHRyeSB7IHJ1bktleS5EZWxldGVWYWx1ZSgiTmV4dFN0dWRpb011ZHJvbkFnZW50IiwgZmFsc2UpOyB9IGNhdGNoIHsgfQogICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIH0KCiAgICAgICAgICAgICAgICAvLyA0LiBCYWNrdXAgU3RhcnR1cCBmb2xkZXIgc2hvcnRjdXQKICAgICAgICAgICAgICAgIHN0cmluZyBzdGFydHVwRGlyID0gRW52aXJvbm1lbnQuR2V0Rm9sZGVyUGF0aChFbnZpcm9ubWVudC5TcGVjaWFsRm9sZGVyLlN0YXJ0dXApOwogICAgICAgICAgICAgICAgQ3JlYXRlU2hvcnRjdXQoUGF0aC5Db21iaW5lKHN0YXJ0dXBEaXIsICJNdWRyb24ubG5rIiksIHRhcmdldCwgIi0tc2lsZW50IiwgIk11ZHJvbiBQcmludCBBZ2VudCAoQXV0by1TdGFydCkiLCBJY29uUGF0aCk7CiAgICAgICAgICAgICAgICB0cnkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBzdHJpbmcgb2xkTG5rID0gUGF0aC5Db21iaW5lKHN0YXJ0dXBEaXIsICJOZXh0U3R1ZGlvTXVkcm9uQWdlbnQubG5rIik7CiAgICAgICAgICAgICAgICAgICAgaWYgKEZpbGUuRXhpc3RzKG9sZExuaykpIEZpbGUuRGVsZXRlKG9sZExuayk7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICBjYXRjaCB7IH0KCiAgICAgICAgICAgICAgICAvLyA1LiBSZWdpc3RlciBpbiBXaW5kb3dzIEluc3RhbGxlZCBBcHBzCiAgICAgICAgICAgICAgICB1c2luZyAoUmVnaXN0cnlLZXkgdW5LZXkgPSBSZWdpc3RyeS5DdXJyZW50VXNlci5DcmVhdGVTdWJLZXkoVW5pbnN0YWxsS2V5UGF0aCkpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgaWYgKHVuS2V5ICE9IG51bGwpCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICB1bktleS5TZXRWYWx1ZSgiRGlzcGxheU5hbWUiLCAiTXVkcm9uIFByaW50IEFnZW50Iik7CiAgICAgICAgICAgICAgICAgICAgICAgIHVuS2V5LlNldFZhbHVlKCJQdWJsaXNoZXIiLCAiTmV4dFN0dWRpbyIpOwogICAgICAgICAgICAgICAgICAgICAgICB1bktleS5TZXRWYWx1ZSgiRGlzcGxheVZlcnNpb24iLCAiMi4wIik7CiAgICAgICAgICAgICAgICAgICAgICAgIHVuS2V5LlNldFZhbHVlKCJJbnN0YWxsTG9jYXRpb24iLCBJbnN0YWxsRGlyKTsKICAgICAgICAgICAgICAgICAgICAgICAgdW5LZXkuU2V0VmFsdWUoIkRpc3BsYXlJY29uIiwgSWNvblBhdGgpOwogICAgICAgICAgICAgICAgICAgICAgICB1bktleS5TZXRWYWx1ZSgiVW5pbnN0YWxsU3RyaW5nIiwgIlwiIiArIHRhcmdldCArICJcIiAtLXVuaW5zdGFsbCIpOwogICAgICAgICAgICAgICAgICAgICAgICB1bktleS5TZXRWYWx1ZSgiTm9Nb2RpZnkiLCAxLCBSZWdpc3RyeVZhbHVlS2luZC5EV29yZCk7CiAgICAgICAgICAgICAgICAgICAgICAgIHVuS2V5LlNldFZhbHVlKCJOb1JlcGFpciIsIDEsIFJlZ2lzdHJ5VmFsdWVLaW5kLkRXb3JkKTsKICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgIH0KICAgICAgICAgICAgY2F0Y2gKICAgICAgICAgICAgewogICAgICAgICAgICB9CiAgICAgICAgfQoKICAgICAgICBwdWJsaWMgc3RhdGljIGJvb2wgSXNBdXRvU3RhcnRSZWdpc3RlcmVkKCkKICAgICAgICB7CiAgICAgICAgICAgIHRyeQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICB1c2luZyAoUmVnaXN0cnlLZXkgcnVuS2V5ID0gUmVnaXN0cnkuQ3VycmVudFVzZXIuT3BlblN1YktleShSdW5LZXlQYXRoLCBmYWxzZSkpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgaWYgKHJ1bktleSAhPSBudWxsICYmIHJ1bktleS5HZXRWYWx1ZShSdW5WYWx1ZU5hbWUpICE9IG51bGwpCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICByZXR1cm4gdHJ1ZTsKICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgIH0KICAgICAgICAgICAgY2F0Y2ggeyB9CiAgICAgICAgICAgIHJldHVybiBmYWxzZTsKICAgICAgICB9CgogICAgICAgIHB1YmxpYyBzdGF0aWMgdm9pZCBSZW1vdmVQZXJtYW5lbnRJbnN0YWxsKCkKICAgICAgICB7CiAgICAgICAgICAgIHRyeQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICB1c2luZyAoUmVnaXN0cnlLZXkgcnVuS2V5ID0gUmVnaXN0cnkuQ3VycmVudFVzZXIuT3BlblN1YktleShSdW5LZXlQYXRoLCB0cnVlKSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBpZiAocnVuS2V5ICE9IG51bGwpCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICB0cnkgeyBydW5LZXkuRGVsZXRlVmFsdWUoUnVuVmFsdWVOYW1lLCBmYWxzZSk7IH0gY2F0Y2ggeyB9CiAgICAgICAgICAgICAgICAgICAgICAgIHRyeSB7IHJ1bktleS5EZWxldGVWYWx1ZSgiTmV4dFN0dWRpb011ZHJvbkFnZW50IiwgZmFsc2UpOyB9IGNhdGNoIHsgfQogICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIHRyeSB7IFJlZ2lzdHJ5LkN1cnJlbnRVc2VyLkRlbGV0ZVN1YktleVRyZWUoVW5pbnN0YWxsS2V5UGF0aCwgZmFsc2UpOyB9IGNhdGNoIHsgfQoKICAgICAgICAgICAgICAgIHN0cmluZ1tdIHNob3J0Y3V0cyA9IG5ldyBzdHJpbmdbXSB7CiAgICAgICAgICAgICAgICAgICAgUGF0aC5Db21iaW5lKEVudmlyb25tZW50LkdldEZvbGRlclBhdGgoRW52aXJvbm1lbnQuU3BlY2lhbEZvbGRlci5EZXNrdG9wRGlyZWN0b3J5KSwgIk11ZHJvbi5sbmsiKSwKICAgICAgICAgICAgICAgICAgICBQYXRoLkNvbWJpbmUoRW52aXJvbm1lbnQuR2V0Rm9sZGVyUGF0aChFbnZpcm9ubWVudC5TcGVjaWFsRm9sZGVyLlByb2dyYW1zKSwgIk11ZHJvbi5sbmsiKSwKICAgICAgICAgICAgICAgICAgICBQYXRoLkNvbWJpbmUoRW52aXJvbm1lbnQuR2V0Rm9sZGVyUGF0aChFbnZpcm9ubWVudC5TcGVjaWFsRm9sZGVyLlN0YXJ0dXApLCAiTXVkcm9uLmxuayIpLAogICAgICAgICAgICAgICAgICAgIFBhdGguQ29tYmluZShFbnZpcm9ubWVudC5HZXRGb2xkZXJQYXRoKEVudmlyb25tZW50LlNwZWNpYWxGb2xkZXIuU3RhcnR1cCksICJOZXh0U3R1ZGlvTXVkcm9uQWdlbnQubG5rIikKICAgICAgICAgICAgICAgIH07CiAgICAgICAgICAgICAgICBmb3JlYWNoIChzdHJpbmcgbG5rIGluIHNob3J0Y3V0cykKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICB0cnkgeyBpZiAoRmlsZS5FeGlzdHMobG5rKSkgRmlsZS5EZWxldGUobG5rKTsgfSBjYXRjaCB7IH0KICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgfQogICAgICAgICAgICBjYXRjaCB7IH0KICAgICAgICB9CiAgICB9CgogICAgaW50ZXJuYWwgc3RhdGljIGNsYXNzIENvbmZpZ1N0b3JlCiAgICB7CiAgICAgICAgcHJpdmF0ZSBzdGF0aWMgcmVhZG9ubHkgSmF2YVNjcmlwdFNlcmlhbGl6ZXIgSnNvbiA9IG5ldyBKYXZhU2NyaXB0U2VyaWFsaXplcigpOwoKICAgICAgICBwdWJsaWMgc3RhdGljIEFnZW50Q29uZmlnIExvYWQoKQogICAgICAgIHsKICAgICAgICAgICAgU3lzdGVtSW50ZWdyYXRpb24uRW5zdXJlRGlyZWN0b3JpZXMoKTsKICAgICAgICAgICAgQWdlbnRDb25maWcgY2ZnID0gVHJ5UmVhZChTeXN0ZW1JbnRlZ3JhdGlvbi5Db25maWdQYXRoKTsKICAgICAgICAgICAgaWYgKGNmZyA9PSBudWxsIHx8IHN0cmluZy5Jc051bGxPckVtcHR5KGNmZy5kZXZpY2VUb2tlbikpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIEFnZW50Q29uZmlnIGJhY2t1cCA9IFRyeVJlYWQoU3lzdGVtSW50ZWdyYXRpb24uQmFja3VwQ29uZmlnUGF0aCk7CiAgICAgICAgICAgICAgICBpZiAoYmFja3VwICE9IG51bGwgJiYgIXN0cmluZy5Jc051bGxPckVtcHR5KGJhY2t1cC5kZXZpY2VUb2tlbikpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgY2ZnID0gYmFja3VwOwogICAgICAgICAgICAgICAgICAgIFNhdmUoY2ZnKTsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgfQogICAgICAgICAgICBpZiAoY2ZnID09IG51bGwpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGNmZyA9IG5ldyBBZ2VudENvbmZpZygpOwogICAgICAgICAgICB9CgogICAgICAgICAgICAvLyBNZXJnZSBzZXJ2ZXJVcmwvcGFpcmluZ0NvZGUgZnJvbSBib290c3RyYXAuanNvbiAocGxhY2VkIGJ5IGluc3RhbGxlcikKICAgICAgICAgICAgQWdlbnRDb25maWcgYm9vdCA9IFRyeVJlYWQoU3lzdGVtSW50ZWdyYXRpb24uQm9vdHN0cmFwUGF0aCk7CiAgICAgICAgICAgIGlmIChib290ICE9IG51bGwpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGlmICghc3RyaW5nLklzTnVsbE9yRW1wdHkoYm9vdC5zZXJ2ZXJVcmwpKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIGNmZy5zZXJ2ZXJVcmwgPSBib290LnNlcnZlclVybC5UcmltKCkuVHJpbUVuZCgnLycpOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgaWYgKHN0cmluZy5Jc051bGxPckVtcHR5KGNmZy5kZXZpY2VUb2tlbikgJiYgIXN0cmluZy5Jc051bGxPckVtcHR5KGJvb3QucGFpcmluZ0NvZGUpKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIGNmZy5wYWlyaW5nQ29kZSA9IGJvb3QucGFpcmluZ0NvZGUuVHJpbSgpOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgaWYgKCFzdHJpbmcuSXNOdWxsT3JFbXB0eShib290LnNob3BOYW1lKSAmJiBzdHJpbmcuSXNOdWxsT3JFbXB0eShjZmcuZGV2aWNlVG9rZW4pKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIGNmZy5zaG9wTmFtZSA9IGJvb3Quc2hvcE5hbWUuVHJpbSgpOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICB9CgogICAgICAgICAgICBpZiAoc3RyaW5nLklzTnVsbE9yRW1wdHkoY2ZnLnNlcnZlclVybCkpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGNmZy5zZXJ2ZXJVcmwgPSAiaHR0cHM6Ly9uZXh0c3R1ZGlvLWFscGhhLnZlcmNlbC5hcHAiOwogICAgICAgICAgICB9CiAgICAgICAgICAgIHJldHVybiBjZmc7CiAgICAgICAgfQoKICAgICAgICBwcml2YXRlIHN0YXRpYyBBZ2VudENvbmZpZyBUcnlSZWFkKHN0cmluZyBwYXRoKQogICAgICAgIHsKICAgICAgICAgICAgdHJ5CiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGlmICghRmlsZS5FeGlzdHMocGF0aCkpIHJldHVybiBudWxsOwogICAgICAgICAgICAgICAgc3RyaW5nIHJhdyA9IEZpbGUuUmVhZEFsbFRleHQocGF0aCwgRW5jb2RpbmcuVVRGOCk7CiAgICAgICAgICAgICAgICBpZiAoc3RyaW5nLklzTnVsbE9yRW1wdHkocmF3KSkgcmV0dXJuIG51bGw7CiAgICAgICAgICAgICAgICByZXR1cm4gSnNvbi5EZXNlcmlhbGl6ZTxBZ2VudENvbmZpZz4ocmF3KTsKICAgICAgICAgICAgfQogICAgICAgICAgICBjYXRjaAogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICByZXR1cm4gbnVsbDsKICAgICAgICAgICAgfQogICAgICAgIH0KCiAgICAgICAgcHVibGljIHN0YXRpYyB2b2lkIFNhdmUoQWdlbnRDb25maWcgY2ZnKQogICAgICAgIHsKICAgICAgICAgICAgdHJ5CiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIFN5c3RlbUludGVncmF0aW9uLkVuc3VyZURpcmVjdG9yaWVzKCk7CiAgICAgICAgICAgICAgICBzdHJpbmcgcmF3ID0gSnNvbi5TZXJpYWxpemUoY2ZnKTsKICAgICAgICAgICAgICAgIEZpbGUuV3JpdGVBbGxUZXh0KFN5c3RlbUludGVncmF0aW9uLkNvbmZpZ1BhdGgsIHJhdywgRW5jb2RpbmcuVVRGOCk7CiAgICAgICAgICAgICAgICBGaWxlLldyaXRlQWxsVGV4dChTeXN0ZW1JbnRlZ3JhdGlvbi5CYWNrdXBDb25maWdQYXRoLCByYXcsIEVuY29kaW5nLlVURjgpOwogICAgICAgICAgICB9CiAgICAgICAgICAgIGNhdGNoCiAgICAgICAgICAgIHsKICAgICAgICAgICAgfQogICAgICAgIH0KICAgIH0KCiAgICBpbnRlcm5hbCBzdGF0aWMgY2xhc3MgUHJpbnRlckhlbHBlcgogICAgewogICAgICAgIHB1YmxpYyBzdGF0aWMgTGlzdDxQcmludGVyRW50cnk+IEdldEluc3RhbGxlZFByaW50ZXJzKCkKICAgICAgICB7CiAgICAgICAgICAgIExpc3Q8UHJpbnRlckVudHJ5PiBsaXN0ID0gbmV3IExpc3Q8UHJpbnRlckVudHJ5PigpOwogICAgICAgICAgICBzdHJpbmcgZGVmYXVsdE5hbWUgPSAiIjsKICAgICAgICAgICAgdHJ5CiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIFByaW50ZXJTZXR0aW5ncyBkZWZTZXR0aW5ncyA9IG5ldyBQcmludGVyU2V0dGluZ3MoKTsKICAgICAgICAgICAgICAgIGRlZmF1bHROYW1lID0gZGVmU2V0dGluZ3MuUHJpbnRlck5hbWUgPz8gIiI7CiAgICAgICAgICAgIH0KICAgICAgICAgICAgY2F0Y2ggeyB9CgogICAgICAgICAgICB0cnkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgZm9yZWFjaCAoc3RyaW5nIG5hbWUgaW4gUHJpbnRlclNldHRpbmdzLkluc3RhbGxlZFByaW50ZXJzKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIGlmIChzdHJpbmcuSXNOdWxsT3JFbXB0eShuYW1lKSkgY29udGludWU7CiAgICAgICAgICAgICAgICAgICAgc3RyaW5nIGlkID0gU2FuaXRpemVJZChuYW1lKTsKICAgICAgICAgICAgICAgICAgICBzdHJpbmcgbG93ZXIgPSBuYW1lLlRvTG93ZXJJbnZhcmlhbnQoKTsKICAgICAgICAgICAgICAgICAgICBib29sIGlzTW9ubyA9IGxvd2VyLkNvbnRhaW5zKCJtb25vIikgfHwgbG93ZXIuQ29udGFpbnMoImJ3IikgfHwgbG93ZXIuQ29udGFpbnMoImJsYWNrIikgfHwKICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIGxvd2VyLkNvbnRhaW5zKCJsYXNlcmpldCAxMCIpIHx8IGxvd2VyLkNvbnRhaW5zKCJtMTAwNSIpIHx8IGxvd2VyLkNvbnRhaW5zKCJsYnAyOTAwIik7CiAgICAgICAgICAgICAgICAgICAgYm9vbCBzdXBwb3J0c0NvbG9yID0gIWlzTW9ubzsKICAgICAgICAgICAgICAgICAgICBib29sIGNhbkR1cGxleCA9IGZhbHNlOwogICAgICAgICAgICAgICAgICAgIHRyeQogICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgUHJpbnRlclNldHRpbmdzIHBzID0gbmV3IFByaW50ZXJTZXR0aW5ncygpOwogICAgICAgICAgICAgICAgICAgICAgICBwcy5QcmludGVyTmFtZSA9IG5hbWU7CiAgICAgICAgICAgICAgICAgICAgICAgIGlmIChwcy5Jc1ZhbGlkKQogICAgICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICBjYW5EdXBsZXggPSBwcy5DYW5EdXBsZXg7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICBpZiAoIWlzTW9ubykgc3VwcG9ydHNDb2xvciA9IHBzLlN1cHBvcnRzQ29sb3I7CiAgICAgICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICAgICAgY2F0Y2ggeyB9CgogICAgICAgICAgICAgICAgICAgIFByaW50ZXJFbnRyeSBlbnRyeSA9IG5ldyBQcmludGVyRW50cnkoKTsKICAgICAgICAgICAgICAgICAgICBlbnRyeS5pZCA9IGlkOwogICAgICAgICAgICAgICAgICAgIGVudHJ5Lm5hbWUgPSBuYW1lOwogICAgICAgICAgICAgICAgICAgIGVudHJ5LnN0YXR1cyA9IFdpblNwb29sLkdldFByaW50ZXJTdGF0dXNTdHJpbmcobmFtZSk7CiAgICAgICAgICAgICAgICAgICAgZW50cnkudHlwZSA9IHN1cHBvcnRzQ29sb3IgPyAiYm90aCIgOiAiYnciOwogICAgICAgICAgICAgICAgICAgIGVudHJ5LnBhcGVyU2l6ZXMgPSBuZXcgc3RyaW5nW10geyAiQTQiLCAiTGVnYWwiIH07CiAgICAgICAgICAgICAgICAgICAgZW50cnkuZHVwbGV4U2l6ZXMgPSBjYW5EdXBsZXggPyBuZXcgc3RyaW5nW10geyAiQTQiIH0gOiBuZXcgc3RyaW5nW10geyB9OwogICAgICAgICAgICAgICAgICAgIGVudHJ5LmlzRGVmYXVsdCA9IHN0cmluZy5FcXVhbHMobmFtZSwgZGVmYXVsdE5hbWUsIFN0cmluZ0NvbXBhcmlzb24uT3JkaW5hbElnbm9yZUNhc2UpOwogICAgICAgICAgICAgICAgICAgIGxpc3QuQWRkKGVudHJ5KTsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgfQogICAgICAgICAgICBjYXRjaCB7IH0KICAgICAgICAgICAgcmV0dXJuIGxpc3Q7CiAgICAgICAgfQoKICAgICAgICBwcml2YXRlIHN0YXRpYyBzdHJpbmcgU2FuaXRpemVJZChzdHJpbmcgbmFtZSkKICAgICAgICB7CiAgICAgICAgICAgIFN0cmluZ0J1aWxkZXIgc2IgPSBuZXcgU3RyaW5nQnVpbGRlcigpOwogICAgICAgICAgICBib29sIGxhc3REYXNoID0gZmFsc2U7CiAgICAgICAgICAgIGZvcmVhY2ggKGNoYXIgYyBpbiBuYW1lLlRvTG93ZXJJbnZhcmlhbnQoKSkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgaWYgKChjID49ICdhJyAmJiBjIDw9ICd6JykgfHwgKGMgPj0gJzAnICYmIGMgPD0gJzknKSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBzYi5BcHBlbmQoYyk7CiAgICAgICAgICAgICAgICAgICAgbGFzdERhc2ggPSBmYWxzZTsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIGVsc2UgaWYgKCFsYXN0RGFzaCAmJiBzYi5MZW5ndGggPiAwKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIHNiLkFwcGVuZCgnLScpOwogICAgICAgICAgICAgICAgICAgIGxhc3REYXNoID0gdHJ1ZTsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgfQogICAgICAgICAgICBzdHJpbmcgcyA9IHNiLlRvU3RyaW5nKCkuVHJpbSgnLScpOwogICAgICAgICAgICByZXR1cm4gc3RyaW5nLklzTnVsbE9yRW1wdHkocykgPyAicHJpbnRlciIgOiBzOwogICAgICAgIH0KCiAgICAgICAgcHVibGljIHN0YXRpYyBib29sIElzVmlydHVhbFByaW50ZXIoc3RyaW5nIG5hbWUpCiAgICAgICAgewogICAgICAgICAgICBpZiAoc3RyaW5nLklzTnVsbE9yRW1wdHkobmFtZSkpIHJldHVybiB0cnVlOwogICAgICAgICAgICBzdHJpbmcgbiA9IG5hbWUuVG9Mb3dlckludmFyaWFudCgpOwogICAgICAgICAgICByZXR1cm4gbi5Db250YWlucygicHJpbnQgdG8gcGRmIikKICAgICAgICAgICAgICAgIHx8IG4uQ29udGFpbnMoInhwcyBkb2N1bWVudCIpCiAgICAgICAgICAgICAgICB8fCBuLkNvbnRhaW5zKCJvbmVub3RlIikKICAgICAgICAgICAgICAgIHx8IG4uQ29udGFpbnMoImZheCIpCiAgICAgICAgICAgICAgICB8fCBuLkNvbnRhaW5zKCJwZGYgd3JpdGVyIikKICAgICAgICAgICAgICAgIHx8IG4uQ29udGFpbnMoInBkZmNyZWF0b3IiKQogICAgICAgICAgICAgICAgfHwgbi5Db250YWlucygiY3V0ZXBkZiIpCiAgICAgICAgICAgICAgICB8fCBuLkNvbnRhaW5zKCJkb3BkZiIpCiAgICAgICAgICAgICAgICB8fCBuLkNvbnRhaW5zKCJuaXRybyBwZGYiKQogICAgICAgICAgICAgICAgfHwgbi5Db250YWlucygiZm94aXQgcmVhZGVyIHBkZiIpCiAgICAgICAgICAgICAgICB8fCBuLkNvbnRhaW5zKCJhZG9iZSBwZGYiKQogICAgICAgICAgICAgICAgfHwgbi5Db250YWlucygic2VuZCB0byIpOwogICAgICAgIH0KCiAgICAgICAgcHVibGljIHN0YXRpYyBzdHJpbmcgUGlja1BoeXNpY2FsUHJpbnRlcihzdHJpbmcgcHJlZmVycmVkTmFtZSkKICAgICAgICB7CiAgICAgICAgICAgIGlmICghc3RyaW5nLklzTnVsbE9yRW1wdHkocHJlZmVycmVkTmFtZSkgJiYgIUlzVmlydHVhbFByaW50ZXIocHJlZmVycmVkTmFtZSkpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIHJldHVybiBwcmVmZXJyZWROYW1lOwogICAgICAgICAgICB9CiAgICAgICAgICAgIHRyeQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBzdHJpbmcgZGVmTmFtZSA9IChuZXcgUHJpbnRlclNldHRpbmdzKCkpLlByaW50ZXJOYW1lOwogICAgICAgICAgICAgICAgaWYgKCFzdHJpbmcuSXNOdWxsT3JFbXB0eShkZWZOYW1lKSAmJiAhSXNWaXJ0dWFsUHJpbnRlcihkZWZOYW1lKSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICByZXR1cm4gZGVmTmFtZTsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgfQogICAgICAgICAgICBjYXRjaCB7IH0KCiAgICAgICAgICAgIHRyeQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBzdHJpbmcgZmlyc3RQaHlzaWNhbCA9ICIiOwogICAgICAgICAgICAgICAgZm9yZWFjaCAoc3RyaW5nIG5hbWUgaW4gUHJpbnRlclNldHRpbmdzLkluc3RhbGxlZFByaW50ZXJzKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIGlmIChzdHJpbmcuSXNOdWxsT3JFbXB0eShuYW1lKSB8fCBJc1ZpcnR1YWxQcmludGVyKG5hbWUpKSBjb250aW51ZTsKICAgICAgICAgICAgICAgICAgICBzdHJpbmcgbG93ZXIgPSBuYW1lLlRvTG93ZXJJbnZhcmlhbnQoKTsKICAgICAgICAgICAgICAgICAgICBpZiAobG93ZXIuQ29udGFpbnMoImNhbm9uIikgfHwgbG93ZXIuQ29udGFpbnMoImVwc29uIikgfHwgbG93ZXIuQ29udGFpbnMoImhwIikgfHwgbG93ZXIuQ29udGFpbnMoImJyb3RoZXIiKSkKICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgIHJldHVybiBuYW1lOwogICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgICAgICBpZiAoc3RyaW5nLklzTnVsbE9yRW1wdHkoZmlyc3RQaHlzaWNhbCkpIGZpcnN0UGh5c2ljYWwgPSBuYW1lOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgaWYgKCFzdHJpbmcuSXNOdWxsT3JFbXB0eShmaXJzdFBoeXNpY2FsKSkgcmV0dXJuIGZpcnN0UGh5c2ljYWw7CiAgICAgICAgICAgIH0KICAgICAgICAgICAgY2F0Y2ggeyB9CiAgICAgICAgICAgIHJldHVybiAiIjsKICAgICAgICB9CgogICAgICAgIHByaXZhdGUgc3RhdGljIHN0cmluZyBGaW5kU3VtYXRyYVBkZigpCiAgICAgICAgewogICAgICAgICAgICBzdHJpbmdbXSBjYW5kaWRhdGVzID0gbmV3IHN0cmluZ1tdIHsKICAgICAgICAgICAgICAgIFBhdGguQ29tYmluZShTeXN0ZW1JbnRlZ3JhdGlvbi5JbnN0YWxsRGlyLCAiU3VtYXRyYVBERi5leGUiKSwKICAgICAgICAgICAgICAgIFBhdGguQ29tYmluZShFbnZpcm9ubWVudC5HZXRGb2xkZXJQYXRoKEVudmlyb25tZW50LlNwZWNpYWxGb2xkZXIuTG9jYWxBcHBsaWNhdGlvbkRhdGEpLCBAIlN1bWF0cmFQREZcU3VtYXRyYVBERi5leGUiKSwKICAgICAgICAgICAgICAgIFBhdGguQ29tYmluZShFbnZpcm9ubWVudC5HZXRGb2xkZXJQYXRoKEVudmlyb25tZW50LlNwZWNpYWxGb2xkZXIuUHJvZ3JhbUZpbGVzKSwgQCJTdW1hdHJhUERGXFN1bWF0cmFQREYuZXhlIiksCiAgICAgICAgICAgICAgICBQYXRoLkNvbWJpbmUoRW52aXJvbm1lbnQuR2V0Rm9sZGVyUGF0aChFbnZpcm9ubWVudC5TcGVjaWFsRm9sZGVyLlByb2dyYW1GaWxlc1g4NiksIEAiU3VtYXRyYVBERlxTdW1hdHJhUERGLmV4ZSIpCiAgICAgICAgICAgIH07CiAgICAgICAgICAgIGZvcmVhY2ggKHN0cmluZyBjIGluIGNhbmRpZGF0ZXMpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGlmICghc3RyaW5nLklzTnVsbE9yRW1wdHkoYykgJiYgRmlsZS5FeGlzdHMoYykpIHJldHVybiBjOwogICAgICAgICAgICB9CiAgICAgICAgICAgIHJldHVybiBudWxsOwogICAgICAgIH0KCiAgICAgICAgcHVibGljIHN0YXRpYyBzdHJpbmcgRW5zdXJlU3VtYXRyYVBkZigpCiAgICAgICAgewogICAgICAgICAgICBzdHJpbmcgZXhpc3RpbmcgPSBGaW5kU3VtYXRyYVBkZigpOwogICAgICAgICAgICBpZiAoIXN0cmluZy5Jc051bGxPckVtcHR5KGV4aXN0aW5nKSkgcmV0dXJuIGV4aXN0aW5nOwoKICAgICAgICAgICAgdHJ5CiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIFN5c3RlbUludGVncmF0aW9uLkVuc3VyZURpcmVjdG9yaWVzKCk7CiAgICAgICAgICAgICAgICBzdHJpbmcgemlwUGF0aCA9IFBhdGguQ29tYmluZShTeXN0ZW1JbnRlZ3JhdGlvbi5JbnN0YWxsRGlyLCAic3VtYXRyYS10bXAuemlwIik7CiAgICAgICAgICAgICAgICBzdHJpbmcgZXh0cmFjdERpciA9IFBhdGguQ29tYmluZShTeXN0ZW1JbnRlZ3JhdGlvbi5JbnN0YWxsRGlyLCAic3VtYXRyYS10bXAiKTsKICAgICAgICAgICAgICAgIHN0cmluZyBvdXRFeGUgPSBQYXRoLkNvbWJpbmUoU3lzdGVtSW50ZWdyYXRpb24uSW5zdGFsbERpciwgIlN1bWF0cmFQREYuZXhlIik7CgogICAgICAgICAgICAgICAgc3RyaW5nIHVybCA9IEVudmlyb25tZW50LklzNjRCaXRPcGVyYXRpbmdTeXN0ZW0KICAgICAgICAgICAgICAgICAgICA/ICJodHRwczovL3d3dy5zdW1hdHJhcGRmcmVhZGVyLm9yZy9kbC9yZWwvMy41LjIvU3VtYXRyYVBERi0zLjUuMi02NC56aXAiCiAgICAgICAgICAgICAgICAgICAgOiAiaHR0cHM6Ly93d3cuc3VtYXRyYXBkZnJlYWRlci5vcmcvZGwvcmVsLzMuNS4yL1N1bWF0cmFQREYtMy41LjIuemlwIjsKCiAgICAgICAgICAgICAgICB0cnkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBTZXJ2aWNlUG9pbnRNYW5hZ2VyLlNlY3VyaXR5UHJvdG9jb2wgPSAoU2VjdXJpdHlQcm90b2NvbFR5cGUpKDMwNzIgfCA3NjggfCAxOTIpOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgY2F0Y2ggeyB9CgogICAgICAgICAgICAgICAgdXNpbmcgKFdlYkNsaWVudCB3YyA9IG5ldyBXZWJDbGllbnQoKSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICB3Yy5IZWFkZXJzLkFkZCgiVXNlci1BZ2VudCIsICJNb3ppbGxhLzUuMCIpOwogICAgICAgICAgICAgICAgICAgIHdjLkRvd25sb2FkRmlsZSh1cmwsIHppcFBhdGgpOwogICAgICAgICAgICAgICAgfQoKICAgICAgICAgICAgICAgIGlmIChEaXJlY3RvcnkuRXhpc3RzKGV4dHJhY3REaXIpKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIHRyeSB7IERpcmVjdG9yeS5EZWxldGUoZXh0cmFjdERpciwgdHJ1ZSk7IH0gY2F0Y2ggeyB9CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICBEaXJlY3RvcnkuQ3JlYXRlRGlyZWN0b3J5KGV4dHJhY3REaXIpOwoKICAgICAgICAgICAgICAgIFByb2Nlc3NTdGFydEluZm8gcHNpID0gbmV3IFByb2Nlc3NTdGFydEluZm8oKTsKICAgICAgICAgICAgICAgIHBzaS5GaWxlTmFtZSA9ICJwb3dlcnNoZWxsLmV4ZSI7CiAgICAgICAgICAgICAgICBwc2kuQXJndW1lbnRzID0gc3RyaW5nLkZvcm1hdCgKICAgICAgICAgICAgICAgICAgICAiLU5vUHJvZmlsZSAtRXhlY3V0aW9uUG9saWN5IEJ5cGFzcyAtV2luZG93U3R5bGUgSGlkZGVuIC1Db21tYW5kIFwiRXhwYW5kLUFyY2hpdmUgLUxpdGVyYWxQYXRoICd7MH0nIC1EZXN0aW5hdGlvblBhdGggJ3sxfScgLUZvcmNlXCIiLAogICAgICAgICAgICAgICAgICAgIHppcFBhdGguUmVwbGFjZSgiJyIsICInJyIpLAogICAgICAgICAgICAgICAgICAgIGV4dHJhY3REaXIuUmVwbGFjZSgiJyIsICInJyIpCiAgICAgICAgICAgICAgICApOwogICAgICAgICAgICAgICAgcHNpLldpbmRvd1N0eWxlID0gUHJvY2Vzc1dpbmRvd1N0eWxlLkhpZGRlbjsKICAgICAgICAgICAgICAgIHBzaS5DcmVhdGVOb1dpbmRvdyA9IHRydWU7CiAgICAgICAgICAgICAgICB1c2luZyAoUHJvY2VzcyBwID0gUHJvY2Vzcy5TdGFydChwc2kpKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIGlmIChwICE9IG51bGwpIHAuV2FpdEZvckV4aXQoMzAwMDApOwogICAgICAgICAgICAgICAgfQoKICAgICAgICAgICAgICAgIHN0cmluZ1tdIGZvdW5kID0gRGlyZWN0b3J5LkdldEZpbGVzKGV4dHJhY3REaXIsICJTdW1hdHJhUERGKi5leGUiLCBTZWFyY2hPcHRpb24uQWxsRGlyZWN0b3JpZXMpOwogICAgICAgICAgICAgICAgaWYgKGZvdW5kLkxlbmd0aCA+IDApCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgRmlsZS5Db3B5KGZvdW5kWzBdLCBvdXRFeGUsIHRydWUpOwogICAgICAgICAgICAgICAgfQoKICAgICAgICAgICAgICAgIHRyeSB7IGlmIChGaWxlLkV4aXN0cyh6aXBQYXRoKSkgRmlsZS5EZWxldGUoemlwUGF0aCk7IH0gY2F0Y2ggeyB9CiAgICAgICAgICAgICAgICB0cnkgeyBpZiAoRGlyZWN0b3J5LkV4aXN0cyhleHRyYWN0RGlyKSkgRGlyZWN0b3J5LkRlbGV0ZShleHRyYWN0RGlyLCB0cnVlKTsgfSBjYXRjaCB7IH0KCiAgICAgICAgICAgICAgICBpZiAoRmlsZS5FeGlzdHMob3V0RXhlKSkgcmV0dXJuIG91dEV4ZTsKICAgICAgICAgICAgfQogICAgICAgICAgICBjYXRjaCB7IH0KICAgICAgICAgICAgcmV0dXJuIG51bGw7CiAgICAgICAgfQoKICAgICAgICBwcml2YXRlIHN0YXRpYyBzdHJpbmcgRmluZEFkb2JlUmVhZGVyKCkKICAgICAgICB7CiAgICAgICAgICAgIHN0cmluZ1tdIGNhbmRpZGF0ZXMgPSBuZXcgc3RyaW5nW10gewogICAgICAgICAgICAgICAgUGF0aC5Db21iaW5lKEVudmlyb25tZW50LkdldEZvbGRlclBhdGgoRW52aXJvbm1lbnQuU3BlY2lhbEZvbGRlci5Qcm9ncmFtRmlsZXMpLCBAIkFkb2JlXEFjcm9iYXQgRENcQWNyb2JhdFxBY3JvYmF0LmV4ZSIpLAogICAgICAgICAgICAgICAgUGF0aC5Db21iaW5lKEVudmlyb25tZW50LkdldEZvbGRlclBhdGgoRW52aXJvbm1lbnQuU3BlY2lhbEZvbGRlci5Qcm9ncmFtRmlsZXNYODYpLCBAIkFkb2JlXEFjcm9iYXQgUmVhZGVyIERDXFJlYWRlclxBY3JvUmQzMi5leGUiKSwKICAgICAgICAgICAgICAgIFBhdGguQ29tYmluZShFbnZpcm9ubWVudC5HZXRGb2xkZXJQYXRoKEVudmlyb25tZW50LlNwZWNpYWxGb2xkZXIuUHJvZ3JhbUZpbGVzKSwgQCJBZG9iZVxBY3JvYmF0IFJlYWRlciBEQ1xSZWFkZXJcQWNyb1JkMzIuZXhlIikKICAgICAgICAgICAgfTsKICAgICAgICAgICAgZm9yZWFjaCAoc3RyaW5nIGMgaW4gY2FuZGlkYXRlcykKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgaWYgKCFzdHJpbmcuSXNOdWxsT3JFbXB0eShjKSAmJiBGaWxlLkV4aXN0cyhjKSkgcmV0dXJuIGM7CiAgICAgICAgICAgIH0KICAgICAgICAgICAgcmV0dXJuIG51bGw7CiAgICAgICAgfQoKICAgICAgICBwdWJsaWMgc3RhdGljIHZvaWQgUHJpbnRGaWxlKHN0cmluZyBmaWxlUGF0aCwgc3RyaW5nIHByaW50ZXJOYW1lLCBpbnQgY29waWVzLCBib29sIGlzQ29sb3IsIGJvb2wgaXNEdXBsZXgsIHN0cmluZyBwYXBlclNpemUsIGludCBwYWdlQ291bnQpCiAgICAgICAgewogICAgICAgICAgICBpZiAoY29waWVzIDwgMSkgY29waWVzID0gMTsKICAgICAgICAgICAgc3RyaW5nIHRhcmdldFByaW50ZXIgPSBQaWNrUGh5c2ljYWxQcmludGVyKHByaW50ZXJOYW1lKTsKICAgICAgICAgICAgaWYgKHN0cmluZy5Jc051bGxPckVtcHR5KHRhcmdldFByaW50ZXIpKQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICB0aHJvdyBuZXcgRXhjZXB0aW9uKCJObyBwaHlzaWNhbCBwcmludGVyIGZvdW5kICh2aXJ0dWFsIFBERi9YUFMvT25lTm90ZSBwcmludGVycyBhcmUgYmxvY2tlZCB0byBwcmV2ZW50IFNhdmUtQXMgcG9wdXBzKS4iKTsKICAgICAgICAgICAgfQoKICAgICAgICAgICAgc3RyaW5nIGV4dCA9IChQYXRoLkdldEV4dGVuc2lvbihmaWxlUGF0aCkgPz8gIiIpLlRvTG93ZXJJbnZhcmlhbnQoKTsKICAgICAgICAgICAgYm9vbCBpc0ltYWdlID0gKGV4dCA9PSAiLnBuZyIgfHwgZXh0ID09ICIuanBnIiB8fCBleHQgPT0gIi5qcGVnIiB8fCBleHQgPT0gIi5ibXAiIHx8IGV4dCA9PSAiLmdpZiIpOwoKICAgICAgICAgICAgaWYgKGlzSW1hZ2UpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIHVzaW5nIChJbWFnZSBpbWcgPSBJbWFnZS5Gcm9tRmlsZShmaWxlUGF0aCkpCiAgICAgICAgICAgICAgICB1c2luZyAoUHJpbnREb2N1bWVudCBkb2MgPSBuZXcgUHJpbnREb2N1bWVudCgpKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIGRvYy5QcmludGVyU2V0dGluZ3MuUHJpbnRlck5hbWUgPSB0YXJnZXRQcmludGVyOwogICAgICAgICAgICAgICAgICAgIGRvYy5QcmludGVyU2V0dGluZ3MuQ29waWVzID0gKHNob3J0KU1hdGguTWluKDk5LCBjb3BpZXMpOwogICAgICAgICAgICAgICAgICAgIGRvYy5EZWZhdWx0UGFnZVNldHRpbmdzLkNvbG9yID0gaXNDb2xvcjsKICAgICAgICAgICAgICAgICAgICBpZiAoaXNEdXBsZXggJiYgZG9jLlByaW50ZXJTZXR0aW5ncy5DYW5EdXBsZXgpCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICBkb2MuUHJpbnRlclNldHRpbmdzLkR1cGxleCA9IER1cGxleC5WZXJ0aWNhbDsKICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICAgICAgaWYgKCFzdHJpbmcuSXNOdWxsT3JFbXB0eShwYXBlclNpemUpKQogICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgZm9yZWFjaCAoUGFwZXJTaXplIHBzIGluIGRvYy5QcmludGVyU2V0dGluZ3MuUGFwZXJTaXplcykKICAgICAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICAgICAgaWYgKHN0cmluZy5FcXVhbHMocHMuUGFwZXJOYW1lLCBwYXBlclNpemUsIFN0cmluZ0NvbXBhcmlzb24uT3JkaW5hbElnbm9yZUNhc2UpIHx8CiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgKHBhcGVyU2l6ZSA9PSAiQTQiICYmIHBzLktpbmQgPT0gUGFwZXJLaW5kLkE0KSB8fAogICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIChwYXBlclNpemUgPT0gIkxlZ2FsIiAmJiBwcy5LaW5kID09IFBhcGVyS2luZC5MZWdhbCkgfHwKICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAocGFwZXJTaXplID09ICJBMyIgJiYgcHMuS2luZCA9PSBQYXBlcktpbmQuQTMpKQogICAgICAgICAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIGRvYy5EZWZhdWx0UGFnZVNldHRpbmdzLlBhcGVyU2l6ZSA9IHBzOwogICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIGJyZWFrOwogICAgICAgICAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgICAgIGRvYy5QcmludENvbnRyb2xsZXIgPSBuZXcgU3RhbmRhcmRQcmludENvbnRyb2xsZXIoKTsKICAgICAgICAgICAgICAgICAgICBkb2MuUHJpbnRQYWdlICs9IGRlbGVnYXRlIChvYmplY3Qgc2VuZGVyLCBQcmludFBhZ2VFdmVudEFyZ3MgZSkKICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgIFJlY3RhbmdsZSBtID0gZS5NYXJnaW5Cb3VuZHM7CiAgICAgICAgICAgICAgICAgICAgICAgIGlmIChpbWcuV2lkdGggPiBpbWcuSGVpZ2h0ICYmIG0uSGVpZ2h0ID4gbS5XaWR0aCkKICAgICAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICAgICAgZS5QYWdlU2V0dGluZ3MuTGFuZHNjYXBlID0gdHJ1ZTsKICAgICAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgICAgICAgICBmbG9hdCByYXRpbyA9IE1hdGguTWluKChmbG9hdCltLldpZHRoIC8gaW1nLldpZHRoLCAoZmxvYXQpbS5IZWlnaHQgLyBpbWcuSGVpZ2h0KTsKICAgICAgICAgICAgICAgICAgICAgICAgaW50IHcgPSAoaW50KShpbWcuV2lkdGggKiByYXRpbyk7CiAgICAgICAgICAgICAgICAgICAgICAgIGludCBoID0gKGludCkoaW1nLkhlaWdodCAqIHJhdGlvKTsKICAgICAgICAgICAgICAgICAgICAgICAgaW50IHggPSBtLkxlZnQgKyAobS5XaWR0aCAtIHcpIC8gMjsKICAgICAgICAgICAgICAgICAgICAgICAgaW50IHkgPSBtLlRvcCArIChtLkhlaWdodCAtIGgpIC8gMjsKICAgICAgICAgICAgICAgICAgICAgICAgZS5HcmFwaGljcy5EcmF3SW1hZ2UoaW1nLCBuZXcgUmVjdGFuZ2xlKHgsIHksIHcsIGgpKTsKICAgICAgICAgICAgICAgICAgICAgICAgZS5IYXNNb3JlUGFnZXMgPSBmYWxzZTsKICAgICAgICAgICAgICAgICAgICB9OwogICAgICAgICAgICAgICAgICAgIGRvYy5QcmludCgpOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgcmV0dXJuOwogICAgICAgICAgICB9CgogICAgICAgICAgICBpZiAoZXh0ID09ICIucGRmIikKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgaW50IHNhZmVQYWdlcyA9IHBhZ2VDb3VudCA+IDAgPyBwYWdlQ291bnQgOiAxOwogICAgICAgICAgICAgICAgaW50IHdhaXRNcyA9IE1hdGguTWF4KDkwMDAwLCBNYXRoLk1pbig2MDAwMDAsIDYwMDAwICsgKHNhZmVQYWdlcyAqIGNvcGllcyAqIDYwMDApKSk7CiAgICAgICAgICAgICAgICBzdHJpbmcgbm9ybWFsaXplZFBhcGVyID0gIiI7CiAgICAgICAgICAgICAgICBpZiAoIXN0cmluZy5Jc051bGxPckVtcHR5KHBhcGVyU2l6ZSkpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgaWYgKHN0cmluZy5FcXVhbHMocGFwZXJTaXplLCAiTGVnYWwiLCBTdHJpbmdDb21wYXJpc29uLk9yZGluYWxJZ25vcmVDYXNlKSkgbm9ybWFsaXplZFBhcGVyID0gImxlZ2FsIjsKICAgICAgICAgICAgICAgICAgICBlbHNlIGlmIChzdHJpbmcuRXF1YWxzKHBhcGVyU2l6ZSwgIkE0IiwgU3RyaW5nQ29tcGFyaXNvbi5PcmRpbmFsSWdub3JlQ2FzZSkpIG5vcm1hbGl6ZWRQYXBlciA9ICJBNCI7CiAgICAgICAgICAgICAgICAgICAgZWxzZSBub3JtYWxpemVkUGFwZXIgPSBwYXBlclNpemU7CiAgICAgICAgICAgICAgICB9CgogICAgICAgICAgICAgICAgc3RyaW5nIHN1bWF0cmEgPSBFbnN1cmVTdW1hdHJhUGRmKCk7CiAgICAgICAgICAgICAgICBpZiAoIXN0cmluZy5Jc051bGxPckVtcHR5KHN1bWF0cmEpKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIC8vIE5ldmVyIHNwZWNpZnkgYSBwYWdlIHJhbmdlIHNvIFN1bWF0cmFQREYgcHJpbnRzIEFMTCBwYWdlcyBzZXF1ZW50aWFsbHkuCiAgICAgICAgICAgICAgICAgICAgc3RyaW5nIHNldHRpbmdzID0gY29waWVzICsgIngsZml0IjsKICAgICAgICAgICAgICAgICAgICBzZXR0aW5ncyArPSBpc0NvbG9yID8gIixjb2xvciIgOiAiLG1vbm9jaHJvbWUiOwogICAgICAgICAgICAgICAgICAgIHNldHRpbmdzICs9IGlzRHVwbGV4ID8gIixkdXBsZXhsb25nIiA6ICIsc2ltcGxleCI7CiAgICAgICAgICAgICAgICAgICAgaWYgKCFzdHJpbmcuSXNOdWxsT3JFbXB0eShub3JtYWxpemVkUGFwZXIpKSBzZXR0aW5ncyArPSAiLHBhcGVyPSIgKyBub3JtYWxpemVkUGFwZXI7CgogICAgICAgICAgICAgICAgICAgIFByb2Nlc3NTdGFydEluZm8gcHNpID0gbmV3IFByb2Nlc3NTdGFydEluZm8oKTsKICAgICAgICAgICAgICAgICAgICBwc2kuRmlsZU5hbWUgPSBzdW1hdHJhOwogICAgICAgICAgICAgICAgICAgIHBzaS5Bcmd1bWVudHMgPSBzdHJpbmcuRm9ybWF0KCItcHJpbnQtdG8gXCJ7MH1cIiAtcHJpbnQtc2V0dGluZ3MgXCJ7MX1cIiAtc2lsZW50IFwiezJ9XCIiLCB0YXJnZXRQcmludGVyLCBzZXR0aW5ncywgZmlsZVBhdGgpOwogICAgICAgICAgICAgICAgICAgIHBzaS5XaW5kb3dTdHlsZSA9IFByb2Nlc3NXaW5kb3dTdHlsZS5IaWRkZW47CiAgICAgICAgICAgICAgICAgICAgcHNpLkNyZWF0ZU5vV2luZG93ID0gdHJ1ZTsKICAgICAgICAgICAgICAgICAgICB1c2luZyAoUHJvY2VzcyBwcm9jID0gUHJvY2Vzcy5TdGFydChwc2kpKQogICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgaWYgKHByb2MgIT0gbnVsbCkgcHJvYy5XYWl0Rm9yRXhpdCh3YWl0TXMpOwogICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgICAgICByZXR1cm47CiAgICAgICAgICAgICAgICB9CgogICAgICAgICAgICAgICAgc3RyaW5nIGFkb2JlID0gRmluZEFkb2JlUmVhZGVyKCk7CiAgICAgICAgICAgICAgICBpZiAoIXN0cmluZy5Jc051bGxPckVtcHR5KGFkb2JlKSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBpbnQgYWRvYmVXYWl0TXMgPSBNYXRoLk1heCg2MDAwMCwgTWF0aC5NaW4oMzAwMDAwLCA0NTAwMCArIChzYWZlUGFnZXMgKiA1MDAwKSkpOwogICAgICAgICAgICAgICAgICAgIGZvciAoaW50IGkgPSAwOyBpIDwgY29waWVzOyBpKyspCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICBQcm9jZXNzU3RhcnRJbmZvIHBzaSA9IG5ldyBQcm9jZXNzU3RhcnRJbmZvKCk7CiAgICAgICAgICAgICAgICAgICAgICAgIHBzaS5GaWxlTmFtZSA9IGFkb2JlOwogICAgICAgICAgICAgICAgICAgICAgICBwc2kuQXJndW1lbnRzID0gc3RyaW5nLkZvcm1hdCgiL24gL3QgXCJ7MH1cIiBcInsxfVwiIiwgZmlsZVBhdGgsIHRhcmdldFByaW50ZXIpOwogICAgICAgICAgICAgICAgICAgICAgICBwc2kuV2luZG93U3R5bGUgPSBQcm9jZXNzV2luZG93U3R5bGUuSGlkZGVuOwogICAgICAgICAgICAgICAgICAgICAgICBwc2kuQ3JlYXRlTm9XaW5kb3cgPSB0cnVlOwogICAgICAgICAgICAgICAgICAgICAgICB1c2luZyAoUHJvY2VzcyBwcm9jID0gUHJvY2Vzcy5TdGFydChwc2kpKQogICAgICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICBpZiAocHJvYyAhPSBudWxsKSBwcm9jLldhaXRGb3JFeGl0KGFkb2JlV2FpdE1zKTsKICAgICAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgICAgICByZXR1cm47CiAgICAgICAgICAgICAgICB9CgogICAgICAgICAgICAgICAgdGhyb3cgbmV3IEV4Y2VwdGlvbigiU2lsZW50IFBERiBlbmdpbmUgKFN1bWF0cmFQREYpIGNvdWxkIG5vdCBiZSBkb3dubG9hZGVkLiBDaGVjayBpbnRlcm5ldCBjb25uZWN0aW9uLiIpOwogICAgICAgICAgICB9CgogICAgICAgICAgICB0aHJvdyBuZXcgRXhjZXB0aW9uKCJVbnN1cHBvcnRlZCBmaWxlIHR5cGUgZm9yIHNpbGVudCBhdXRvLXByaW50OiAiICsgZXh0KTsKICAgICAgICB9CiAgICB9CgogICAgaW50ZXJuYWwgc3RhdGljIGNsYXNzIE11ZHJvbkFwaQogICAgewogICAgICAgIHByaXZhdGUgc3RhdGljIHJlYWRvbmx5IEphdmFTY3JpcHRTZXJpYWxpemVyIEpzb24gPSBuZXcgSmF2YVNjcmlwdFNlcmlhbGl6ZXIoKTsKCiAgICAgICAgc3RhdGljIE11ZHJvbkFwaSgpCiAgICAgICAgewogICAgICAgICAgICB0cnkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgLy8gRW5hYmxlIFRMUyAxLjIgKyBUTFMgMS4xICsgVExTIDEuMAogICAgICAgICAgICAgICAgU2VydmljZVBvaW50TWFuYWdlci5TZWN1cml0eVByb3RvY29sID0gKFNlY3VyaXR5UHJvdG9jb2xUeXBlKSgzMDcyIHwgNzY4IHwgMTkyKTsKICAgICAgICAgICAgfQogICAgICAgICAgICBjYXRjaAogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICB0cnkgeyBTZXJ2aWNlUG9pbnRNYW5hZ2VyLlNlY3VyaXR5UHJvdG9jb2wgPSAoU2VjdXJpdHlQcm90b2NvbFR5cGUpMzA3MjsgfSBjYXRjaCB7IH0KICAgICAgICAgICAgfQogICAgICAgICAgICAvLyBUdXJibyBIVFRQIHNldHRpbmdzOiByZXVzZSBsaXZlIFRMUyBzb2NrZXRzLCBza2lwIEV4cGVjdDoxMDAtY29udGludWUgYW5kIE5hZ2xlIGRlbGF5cwogICAgICAgICAgICB0cnkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgU2VydmljZVBvaW50TWFuYWdlci5EZWZhdWx0Q29ubmVjdGlvbkxpbWl0ID0gMTY7CiAgICAgICAgICAgICAgICBTZXJ2aWNlUG9pbnRNYW5hZ2VyLkV4cGVjdDEwMENvbnRpbnVlID0gZmFsc2U7CiAgICAgICAgICAgICAgICBTZXJ2aWNlUG9pbnRNYW5hZ2VyLlVzZU5hZ2xlQWxnb3JpdGhtID0gZmFsc2U7CiAgICAgICAgICAgICAgICBTZXJ2aWNlUG9pbnRNYW5hZ2VyLk1heFNlcnZpY2VQb2ludElkbGVUaW1lID0gNjAwMDA7CiAgICAgICAgICAgIH0KICAgICAgICAgICAgY2F0Y2ggeyB9CiAgICAgICAgICAgIEpzb24uTWF4SnNvbkxlbmd0aCA9IDIwICogMTAyNCAqIDEwMjQ7CiAgICAgICAgfQoKICAgICAgICBwcml2YXRlIHN0YXRpYyB2b2lkIEFwcGx5QXV0aEhlYWRlcnMoSHR0cFdlYlJlcXVlc3QgcmVxLCBzdHJpbmcgZGV2aWNlSWQsIHN0cmluZyBkZXZpY2VUb2tlbikKICAgICAgICB7CiAgICAgICAgICAgIGlmICghc3RyaW5nLklzTnVsbE9yRW1wdHkoZGV2aWNlSWQpKQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICByZXEuSGVhZGVycy5BZGQoIngtZGV2aWNlLWlkIiwgZGV2aWNlSWQpOwogICAgICAgICAgICB9CiAgICAgICAgICAgIGlmICghc3RyaW5nLklzTnVsbE9yRW1wdHkoZGV2aWNlVG9rZW4pKQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICByZXEuSGVhZGVycy5BZGQoIngtZGV2aWNlLXRva2VuIiwgZGV2aWNlVG9rZW4pOwogICAgICAgICAgICAgICAgcmVxLkhlYWRlcnMuQWRkKCJBdXRob3JpemF0aW9uIiwgIkJlYXJlciAiICsgZGV2aWNlVG9rZW4pOwogICAgICAgICAgICB9CiAgICAgICAgfQoKICAgICAgICBwdWJsaWMgc3RhdGljIERpY3Rpb25hcnk8c3RyaW5nLCBvYmplY3Q+IFBvc3RKc29uKHN0cmluZyB1cmwsIG9iamVjdCBwYXlsb2FkLCBzdHJpbmcgZGV2aWNlSWQsIHN0cmluZyBkZXZpY2VUb2tlbiwgb3V0IHN0cmluZyBlcnJvck1zZykKICAgICAgICB7CiAgICAgICAgICAgIGVycm9yTXNnID0gIiI7CiAgICAgICAgICAgIHRyeQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBzdHJpbmcgYm9keSA9IEpzb24uU2VyaWFsaXplKHBheWxvYWQpOwogICAgICAgICAgICAgICAgYnl0ZVtdIGJ5dGVzID0gRW5jb2RpbmcuVVRGOC5HZXRCeXRlcyhib2R5KTsKICAgICAgICAgICAgICAgIEh0dHBXZWJSZXF1ZXN0IHJlcSA9IChIdHRwV2ViUmVxdWVzdClXZWJSZXF1ZXN0LkNyZWF0ZSh1cmwpOwogICAgICAgICAgICAgICAgcmVxLk1ldGhvZCA9ICJQT1NUIjsKICAgICAgICAgICAgICAgIHJlcS5Db250ZW50VHlwZSA9ICJhcHBsaWNhdGlvbi9qc29uOyBjaGFyc2V0PXV0Zi04IjsKICAgICAgICAgICAgICAgIHJlcS5Db250ZW50TGVuZ3RoID0gYnl0ZXMuTGVuZ3RoOwogICAgICAgICAgICAgICAgcmVxLktlZXBBbGl2ZSA9IHRydWU7CiAgICAgICAgICAgICAgICByZXEuUHJveHkgPSBudWxsOwogICAgICAgICAgICAgICAgcmVxLlRpbWVvdXQgPSAxNTAwMDsKICAgICAgICAgICAgICAgIHJlcS5SZWFkV3JpdGVUaW1lb3V0ID0gMTUwMDA7CiAgICAgICAgICAgICAgICBBcHBseUF1dGhIZWFkZXJzKHJlcSwgZGV2aWNlSWQsIGRldmljZVRva2VuKTsKICAgICAgICAgICAgICAgIHVzaW5nIChTdHJlYW0gc3QgPSByZXEuR2V0UmVxdWVzdFN0cmVhbSgpKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIHN0LldyaXRlKGJ5dGVzLCAwLCBieXRlcy5MZW5ndGgpOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgdXNpbmcgKEh0dHBXZWJSZXNwb25zZSByZXNwID0gKEh0dHBXZWJSZXNwb25zZSlyZXEuR2V0UmVzcG9uc2UoKSkKICAgICAgICAgICAgICAgIHVzaW5nIChTdHJlYW1SZWFkZXIgc3IgPSBuZXcgU3RyZWFtUmVhZGVyKHJlc3AuR2V0UmVzcG9uc2VTdHJlYW0oKSwgRW5jb2RpbmcuVVRGOCkpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgc3RyaW5nIHRleHQgPSBzci5SZWFkVG9FbmQoKTsKICAgICAgICAgICAgICAgICAgICByZXR1cm4gSnNvbi5EZXNlcmlhbGl6ZTxEaWN0aW9uYXJ5PHN0cmluZywgb2JqZWN0Pj4odGV4dCk7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgIH0KICAgICAgICAgICAgY2F0Y2ggKFdlYkV4Y2VwdGlvbiB3ZXgpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGVycm9yTXNnID0gRXh0cmFjdFdlYkVycm9yKHdleCk7CiAgICAgICAgICAgICAgICByZXR1cm4gbnVsbDsKICAgICAgICAgICAgfQogICAgICAgICAgICBjYXRjaCAoRXhjZXB0aW9uIGV4KQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBlcnJvck1zZyA9IGV4Lk1lc3NhZ2U7CiAgICAgICAgICAgICAgICByZXR1cm4gbnVsbDsKICAgICAgICAgICAgfQogICAgICAgIH0KCiAgICAgICAgcHVibGljIHN0YXRpYyBEaWN0aW9uYXJ5PHN0cmluZywgb2JqZWN0PiBHZXRKc29uKHN0cmluZyB1cmwsIHN0cmluZyBkZXZpY2VJZCwgc3RyaW5nIGRldmljZVRva2VuLCBvdXQgc3RyaW5nIGVycm9yTXNnKQogICAgICAgIHsKICAgICAgICAgICAgZXJyb3JNc2cgPSAiIjsKICAgICAgICAgICAgdHJ5CiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIEh0dHBXZWJSZXF1ZXN0IHJlcSA9IChIdHRwV2ViUmVxdWVzdClXZWJSZXF1ZXN0LkNyZWF0ZSh1cmwpOwogICAgICAgICAgICAgICAgcmVxLk1ldGhvZCA9ICJHRVQiOwogICAgICAgICAgICAgICAgcmVxLktlZXBBbGl2ZSA9IHRydWU7CiAgICAgICAgICAgICAgICByZXEuUHJveHkgPSBudWxsOwogICAgICAgICAgICAgICAgcmVxLlRpbWVvdXQgPSAxMDAwMDsKICAgICAgICAgICAgICAgIHJlcS5SZWFkV3JpdGVUaW1lb3V0ID0gMTAwMDA7CiAgICAgICAgICAgICAgICBBcHBseUF1dGhIZWFkZXJzKHJlcSwgZGV2aWNlSWQsIGRldmljZVRva2VuKTsKICAgICAgICAgICAgICAgIHVzaW5nIChIdHRwV2ViUmVzcG9uc2UgcmVzcCA9IChIdHRwV2ViUmVzcG9uc2UpcmVxLkdldFJlc3BvbnNlKCkpCiAgICAgICAgICAgICAgICB1c2luZyAoU3RyZWFtUmVhZGVyIHNyID0gbmV3IFN0cmVhbVJlYWRlcihyZXNwLkdldFJlc3BvbnNlU3RyZWFtKCksIEVuY29kaW5nLlVURjgpKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIHN0cmluZyB0ZXh0ID0gc3IuUmVhZFRvRW5kKCk7CiAgICAgICAgICAgICAgICAgICAgcmV0dXJuIEpzb24uRGVzZXJpYWxpemU8RGljdGlvbmFyeTxzdHJpbmcsIG9iamVjdD4+KHRleHQpOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICB9CiAgICAgICAgICAgIGNhdGNoIChXZWJFeGNlcHRpb24gd2V4KQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBlcnJvck1zZyA9IEV4dHJhY3RXZWJFcnJvcih3ZXgpOwogICAgICAgICAgICAgICAgcmV0dXJuIG51bGw7CiAgICAgICAgICAgIH0KICAgICAgICAgICAgY2F0Y2ggKEV4Y2VwdGlvbiBleCkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgZXJyb3JNc2cgPSBleC5NZXNzYWdlOwogICAgICAgICAgICAgICAgcmV0dXJuIG51bGw7CiAgICAgICAgICAgIH0KICAgICAgICB9CgogICAgICAgIHB1YmxpYyBzdGF0aWMgc3RyaW5nIERvd25sb2FkRmlsZShzdHJpbmcgdXJsLCBzdHJpbmcgb3V0UGF0aCwgc3RyaW5nIGRldmljZUlkLCBzdHJpbmcgZGV2aWNlVG9rZW4pCiAgICAgICAgewogICAgICAgICAgICBIdHRwV2ViUmVxdWVzdCByZXEgPSAoSHR0cFdlYlJlcXVlc3QpV2ViUmVxdWVzdC5DcmVhdGUodXJsKTsKICAgICAgICAgICAgcmVxLk1ldGhvZCA9ICJHRVQiOwogICAgICAgICAgICByZXEuS2VlcEFsaXZlID0gdHJ1ZTsKICAgICAgICAgICAgcmVxLlByb3h5ID0gbnVsbDsKICAgICAgICAgICAgcmVxLlRpbWVvdXQgPSA0NTAwMDsKICAgICAgICAgICAgcmVxLlJlYWRXcml0ZVRpbWVvdXQgPSA0NTAwMDsKICAgICAgICAgICAgQXBwbHlBdXRoSGVhZGVycyhyZXEsIGRldmljZUlkLCBkZXZpY2VUb2tlbik7CiAgICAgICAgICAgIHVzaW5nIChIdHRwV2ViUmVzcG9uc2UgcmVzcCA9IChIdHRwV2ViUmVzcG9uc2UpcmVxLkdldFJlc3BvbnNlKCkpCiAgICAgICAgICAgIHVzaW5nIChTdHJlYW0gaW5wdXQgPSByZXNwLkdldFJlc3BvbnNlU3RyZWFtKCkpCiAgICAgICAgICAgIHVzaW5nIChGaWxlU3RyZWFtIG91dHB1dCA9IG5ldyBGaWxlU3RyZWFtKG91dFBhdGgsIEZpbGVNb2RlLkNyZWF0ZSwgRmlsZUFjY2Vzcy5Xcml0ZSwgRmlsZVNoYXJlLk5vbmUsIDY1NTM2KSkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgYnl0ZVtdIGJ1ZiA9IG5ldyBieXRlWzY1NTM2XTsKICAgICAgICAgICAgICAgIGludCBuOwogICAgICAgICAgICAgICAgd2hpbGUgKChuID0gaW5wdXQuUmVhZChidWYsIDAsIGJ1Zi5MZW5ndGgpKSA+IDApCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgb3V0cHV0LldyaXRlKGJ1ZiwgMCwgbik7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgIH0KICAgICAgICAgICAgcmV0dXJuIG91dFBhdGg7CiAgICAgICAgfQoKICAgICAgICBwcml2YXRlIHN0YXRpYyBzdHJpbmcgRXh0cmFjdFdlYkVycm9yKFdlYkV4Y2VwdGlvbiB3ZXgpCiAgICAgICAgewogICAgICAgICAgICB0cnkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgaWYgKHdleC5SZXNwb25zZSAhPSBudWxsKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIHVzaW5nIChTdHJlYW1SZWFkZXIgc3IgPSBuZXcgU3RyZWFtUmVhZGVyKHdleC5SZXNwb25zZS5HZXRSZXNwb25zZVN0cmVhbSgpLCBFbmNvZGluZy5VVEY4KSkKICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgIHN0cmluZyB0ZXh0ID0gc3IuUmVhZFRvRW5kKCk7CiAgICAgICAgICAgICAgICAgICAgICAgIHRyeQogICAgICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICBEaWN0aW9uYXJ5PHN0cmluZywgb2JqZWN0PiBvYmogPSBKc29uLkRlc2VyaWFsaXplPERpY3Rpb25hcnk8c3RyaW5nLCBvYmplY3Q+Pih0ZXh0KTsKICAgICAgICAgICAgICAgICAgICAgICAgICAgIGlmIChvYmogIT0gbnVsbCAmJiBvYmouQ29udGFpbnNLZXkoImVycm9yIikgJiYgb2JqWyJlcnJvciJdICE9IG51bGwpCiAgICAgICAgICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgcmV0dXJuIENvbnZlcnQuVG9TdHJpbmcob2JqWyJlcnJvciJdKTsKICAgICAgICAgICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgICAgICAgICBjYXRjaCB7IH0KICAgICAgICAgICAgICAgICAgICAgICAgaWYgKCFzdHJpbmcuSXNOdWxsT3JFbXB0eSh0ZXh0KSkgcmV0dXJuIHRleHQ7CiAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgfQogICAgICAgICAgICB9CiAgICAgICAgICAgIGNhdGNoIHsgfQogICAgICAgICAgICByZXR1cm4gd2V4Lk1lc3NhZ2U7CiAgICAgICAgfQogICAgfQoKICAgIHB1YmxpYyBjbGFzcyBQYWlyaW5nRm9ybSA6IEZvcm0KICAgIHsKICAgICAgICBwcml2YXRlIFRleHRCb3ggdHh0U2VydmVyOwogICAgICAgIHByaXZhdGUgVGV4dEJveCB0eHRDb2RlOwogICAgICAgIHByaXZhdGUgTGFiZWwgbGJsRXJyb3I7CiAgICAgICAgcHJpdmF0ZSBCdXR0b24gYnRuQ29ubmVjdDsKICAgICAgICBwdWJsaWMgQWdlbnRDb25maWcgUmVzdWx0Q29uZmlnOwoKICAgICAgICBwdWJsaWMgUGFpcmluZ0Zvcm0oQWdlbnRDb25maWcgaW5pdGlhbCkKICAgICAgICB7CiAgICAgICAgICAgIFRleHQgPSAiTXVkcm9uIFByaW50IEFnZW50IjsKICAgICAgICAgICAgRm9ybUJvcmRlclN0eWxlID0gRm9ybUJvcmRlclN0eWxlLkZpeGVkRGlhbG9nOwogICAgICAgICAgICBNYXhpbWl6ZUJveCA9IGZhbHNlOwogICAgICAgICAgICBNaW5pbWl6ZUJveCA9IGZhbHNlOwogICAgICAgICAgICBTdGFydFBvc2l0aW9uID0gRm9ybVN0YXJ0UG9zaXRpb24uQ2VudGVyU2NyZWVuOwogICAgICAgICAgICBDbGllbnRTaXplID0gbmV3IFNpemUoNDMwLCAyNjApOwogICAgICAgICAgICBCYWNrQ29sb3IgPSBDb2xvci5XaGl0ZTsKICAgICAgICAgICAgRm9udCA9IG5ldyBGb250KCJTZWdvZSBVSSIsIDkuNWYsIEZvbnRTdHlsZS5SZWd1bGFyKTsKICAgICAgICAgICAgdHJ5IHsgSWNvbiA9IEljb25IZWxwZXIuQ3JlYXRlVHJheUljb24odHJ1ZSk7IH0gY2F0Y2ggeyB9CgogICAgICAgICAgICBMYWJlbCBsYmxUaXRsZSA9IG5ldyBMYWJlbCgpOwogICAgICAgICAgICBsYmxUaXRsZS5UZXh0ID0gIkNvbm5lY3QgQ29tcHV0ZXIgdG8gTXVkcm9uIjsKICAgICAgICAgICAgbGJsVGl0bGUuRm9udCA9IG5ldyBGb250KCJTZWdvZSBVSSIsIDEzZiwgRm9udFN0eWxlLkJvbGQpOwogICAgICAgICAgICBsYmxUaXRsZS5Gb3JlQ29sb3IgPSBDb2xvci5Gcm9tQXJnYigzNywgOTksIDIzNSk7CiAgICAgICAgICAgIGxibFRpdGxlLkxvY2F0aW9uID0gbmV3IFBvaW50KDI0LCAxOCk7CiAgICAgICAgICAgIGxibFRpdGxlLlNpemUgPSBuZXcgU2l6ZSgzODAsIDI4KTsKICAgICAgICAgICAgQ29udHJvbHMuQWRkKGxibFRpdGxlKTsKCiAgICAgICAgICAgIExhYmVsIGxibFN1YiA9IG5ldyBMYWJlbCgpOwogICAgICAgICAgICBsYmxTdWIuVGV4dCA9ICJPbmUtdGltZSBzZXR1cC4gQWZ0ZXIgY29ubmVjdGluZywgaXQgcnVucyBhdXRvbWF0aWNhbGx5IG9uIHN0YXJ0dXAuIjsKICAgICAgICAgICAgbGJsU3ViLkZvbnQgPSBuZXcgRm9udCgiU2Vnb2UgVUkiLCA4LjVmLCBGb250U3R5bGUuUmVndWxhcik7CiAgICAgICAgICAgIGxibFN1Yi5Gb3JlQ29sb3IgPSBDb2xvci5Gcm9tQXJnYigxMDAsIDExNiwgMTM5KTsKICAgICAgICAgICAgbGJsU3ViLkxvY2F0aW9uID0gbmV3IFBvaW50KDI1LCA0Nik7CiAgICAgICAgICAgIGxibFN1Yi5TaXplID0gbmV3IFNpemUoMzgwLCAxOCk7CiAgICAgICAgICAgIENvbnRyb2xzLkFkZChsYmxTdWIpOwoKICAgICAgICAgICAgTGFiZWwgbGJsU2VydmVyID0gbmV3IExhYmVsKCk7CiAgICAgICAgICAgIGxibFNlcnZlci5UZXh0ID0gIlNlcnZlciBVUkw6IjsKICAgICAgICAgICAgbGJsU2VydmVyLkxvY2F0aW9uID0gbmV3IFBvaW50KDI0LCA3Nik7CiAgICAgICAgICAgIGxibFNlcnZlci5TaXplID0gbmV3IFNpemUoMzgwLCAxOCk7CiAgICAgICAgICAgIENvbnRyb2xzLkFkZChsYmxTZXJ2ZXIpOwoKICAgICAgICAgICAgdHh0U2VydmVyID0gbmV3IFRleHRCb3goKTsKICAgICAgICAgICAgdHh0U2VydmVyLlRleHQgPSBzdHJpbmcuSXNOdWxsT3JFbXB0eShpbml0aWFsLnNlcnZlclVybCkgPyAiaHR0cHM6Ly9uZXh0c3R1ZGlvLWFscGhhLnZlcmNlbC5hcHAiIDogaW5pdGlhbC5zZXJ2ZXJVcmw7CiAgICAgICAgICAgIHR4dFNlcnZlci5Mb2NhdGlvbiA9IG5ldyBQb2ludCgyNCwgOTYpOwogICAgICAgICAgICB0eHRTZXJ2ZXIuU2l6ZSA9IG5ldyBTaXplKDM4MiwgMjYpOwogICAgICAgICAgICBDb250cm9scy5BZGQodHh0U2VydmVyKTsKCiAgICAgICAgICAgIExhYmVsIGxibENvZGUgPSBuZXcgTGFiZWwoKTsKICAgICAgICAgICAgbGJsQ29kZS5UZXh0ID0gIjYtRGlnaXQgUGFpcmluZyBDb2RlIChEZXZpY2VzIC0+ICsgQ29ubmVjdCBDb21wdXRlcik6IjsKICAgICAgICAgICAgbGJsQ29kZS5Mb2NhdGlvbiA9IG5ldyBQb2ludCgyNCwgMTMwKTsKICAgICAgICAgICAgbGJsQ29kZS5TaXplID0gbmV3IFNpemUoMzgwLCAxOCk7CiAgICAgICAgICAgIENvbnRyb2xzLkFkZChsYmxDb2RlKTsKCiAgICAgICAgICAgIHR4dENvZGUgPSBuZXcgVGV4dEJveCgpOwogICAgICAgICAgICB0eHRDb2RlLlRleHQgPSBpbml0aWFsLnBhaXJpbmdDb2RlID8/ICIiOwogICAgICAgICAgICB0eHRDb2RlLkZvbnQgPSBuZXcgRm9udCgiQ29uc29sYXMiLCAxM2YsIEZvbnRTdHlsZS5Cb2xkKTsKICAgICAgICAgICAgdHh0Q29kZS5UZXh0QWxpZ24gPSBIb3Jpem9udGFsQWxpZ25tZW50LkNlbnRlcjsKICAgICAgICAgICAgdHh0Q29kZS5NYXhMZW5ndGggPSA4OwogICAgICAgICAgICB0eHRDb2RlLkxvY2F0aW9uID0gbmV3IFBvaW50KDI0LCAxNTApOwogICAgICAgICAgICB0eHRDb2RlLlNpemUgPSBuZXcgU2l6ZSgzODIsIDMwKTsKICAgICAgICAgICAgQ29udHJvbHMuQWRkKHR4dENvZGUpOwoKICAgICAgICAgICAgbGJsRXJyb3IgPSBuZXcgTGFiZWwoKTsKICAgICAgICAgICAgbGJsRXJyb3IuVGV4dCA9ICIiOwogICAgICAgICAgICBsYmxFcnJvci5Gb3JlQ29sb3IgPSBDb2xvci5Gcm9tQXJnYigyMjAsIDM4LCAzOCk7CiAgICAgICAgICAgIGxibEVycm9yLkZvbnQgPSBuZXcgRm9udCgiU2Vnb2UgVUkiLCA4LjVmLCBGb250U3R5bGUuUmVndWxhcik7CiAgICAgICAgICAgIGxibEVycm9yLkxvY2F0aW9uID0gbmV3IFBvaW50KDI0LCAxODQpOwogICAgICAgICAgICBsYmxFcnJvci5TaXplID0gbmV3IFNpemUoMzgyLCAyMCk7CiAgICAgICAgICAgIENvbnRyb2xzLkFkZChsYmxFcnJvcik7CgogICAgICAgICAgICBidG5Db25uZWN0ID0gbmV3IEJ1dHRvbigpOwogICAgICAgICAgICBidG5Db25uZWN0LlRleHQgPSAiQ29ubmVjdCBBZ2VudCI7CiAgICAgICAgICAgIGJ0bkNvbm5lY3QuQmFja0NvbG9yID0gQ29sb3IuRnJvbUFyZ2IoMzcsIDk5LCAyMzUpOwogICAgICAgICAgICBidG5Db25uZWN0LkZvcmVDb2xvciA9IENvbG9yLldoaXRlOwogICAgICAgICAgICBidG5Db25uZWN0LkZsYXRTdHlsZSA9IEZsYXRTdHlsZS5GbGF0OwogICAgICAgICAgICBidG5Db25uZWN0LkZsYXRBcHBlYXJhbmNlLkJvcmRlclNpemUgPSAwOwogICAgICAgICAgICBidG5Db25uZWN0LkZvbnQgPSBuZXcgRm9udCgiU2Vnb2UgVUkiLCA5LjVmLCBGb250U3R5bGUuQm9sZCk7CiAgICAgICAgICAgIGJ0bkNvbm5lY3QuTG9jYXRpb24gPSBuZXcgUG9pbnQoMjQsIDIwOCk7CiAgICAgICAgICAgIGJ0bkNvbm5lY3QuU2l6ZSA9IG5ldyBTaXplKDE5MCwgMzYpOwogICAgICAgICAgICBidG5Db25uZWN0LkNsaWNrICs9IE9uQ29ubmVjdENsaWNrOwogICAgICAgICAgICBDb250cm9scy5BZGQoYnRuQ29ubmVjdCk7CgogICAgICAgICAgICBCdXR0b24gYnRuQ2FuY2VsID0gbmV3IEJ1dHRvbigpOwogICAgICAgICAgICBidG5DYW5jZWwuVGV4dCA9ICJDYW5jZWwiOwogICAgICAgICAgICBidG5DYW5jZWwuRmxhdFN0eWxlID0gRmxhdFN0eWxlLkZsYXQ7CiAgICAgICAgICAgIGJ0bkNhbmNlbC5Mb2NhdGlvbiA9IG5ldyBQb2ludCgyMjYsIDIwOCk7CiAgICAgICAgICAgIGJ0bkNhbmNlbC5TaXplID0gbmV3IFNpemUoMTgwLCAzNik7CiAgICAgICAgICAgIGJ0bkNhbmNlbC5DbGljayArPSBkZWxlZ2F0ZSB7IERpYWxvZ1Jlc3VsdCA9IERpYWxvZ1Jlc3VsdC5DYW5jZWw7IENsb3NlKCk7IH07CiAgICAgICAgICAgIENvbnRyb2xzLkFkZChidG5DYW5jZWwpOwoKICAgICAgICAgICAgQWNjZXB0QnV0dG9uID0gYnRuQ29ubmVjdDsKICAgICAgICAgICAgQ2FuY2VsQnV0dG9uID0gYnRuQ2FuY2VsOwogICAgICAgICAgICBSZXN1bHRDb25maWcgPSBpbml0aWFsOwogICAgICAgIH0KCiAgICAgICAgcHJpdmF0ZSB2b2lkIE9uQ29ubmVjdENsaWNrKG9iamVjdCBzZW5kZXIsIEV2ZW50QXJncyBlKQogICAgICAgIHsKICAgICAgICAgICAgc3RyaW5nIHNlcnZlciA9IHR4dFNlcnZlci5UZXh0LlRyaW0oKS5UcmltRW5kKCcvJyk7CiAgICAgICAgICAgIHN0cmluZyBjb2RlID0gdHh0Q29kZS5UZXh0LlRyaW0oKS5SZXBsYWNlKCIgIiwgIiIpLlJlcGxhY2UoIi0iLCAiIik7CiAgICAgICAgICAgIGlmIChzdHJpbmcuSXNOdWxsT3JFbXB0eShzZXJ2ZXIpIHx8ICFzZXJ2ZXIuU3RhcnRzV2l0aCgiaHR0cCIsIFN0cmluZ0NvbXBhcmlzb24uT3JkaW5hbElnbm9yZUNhc2UpKQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBsYmxFcnJvci5UZXh0ID0gIlBsZWFzZSBlbnRlciBhIHZhbGlkIFNlcnZlciBVUkwgKGh0dHBzOi8vLi4uKS4iOwogICAgICAgICAgICAgICAgcmV0dXJuOwogICAgICAgICAgICB9CiAgICAgICAgICAgIGlmIChjb2RlLkxlbmd0aCAhPSA2KQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBsYmxFcnJvci5UZXh0ID0gIlBsZWFzZSBlbnRlciB0aGUgNi1kaWdpdCBwYWlyaW5nIGNvZGUuIjsKICAgICAgICAgICAgICAgIHJldHVybjsKICAgICAgICAgICAgfQoKICAgICAgICAgICAgYnRuQ29ubmVjdC5FbmFibGVkID0gZmFsc2U7CiAgICAgICAgICAgIGJ0bkNvbm5lY3QuVGV4dCA9ICJDb25uZWN0aW5nLi4uIjsKICAgICAgICAgICAgbGJsRXJyb3IuVGV4dCA9ICIiOwogICAgICAgICAgICBBcHBsaWNhdGlvbi5Eb0V2ZW50cygpOwoKICAgICAgICAgICAgRGljdGlvbmFyeTxzdHJpbmcsIG9iamVjdD4gcGF5bG9hZCA9IG5ldyBEaWN0aW9uYXJ5PHN0cmluZywgb2JqZWN0PigpOwogICAgICAgICAgICBwYXlsb2FkWyJjb2RlIl0gPSBjb2RlOwogICAgICAgICAgICBwYXlsb2FkWyJkZXZpY2VOYW1lIl0gPSBFbnZpcm9ubWVudC5NYWNoaW5lTmFtZTsKICAgICAgICAgICAgcGF5bG9hZFsicGxhdGZvcm0iXSA9ICJXaW5kb3dzIjsKICAgICAgICAgICAgcGF5bG9hZFsiYWdlbnRWZXJzaW9uIl0gPSAiMi4wIjsKICAgICAgICAgICAgcGF5bG9hZFsicHJpbnRlcnMiXSA9IFByaW50ZXJIZWxwZXIuR2V0SW5zdGFsbGVkUHJpbnRlcnMoKTsKCiAgICAgICAgICAgIHN0cmluZyBlcnI7CiAgICAgICAgICAgIERpY3Rpb25hcnk8c3RyaW5nLCBvYmplY3Q+IHJlc3AgPSBNdWRyb25BcGkuUG9zdEpzb24oc2VydmVyICsgIi9hcGkvbXVkcm9uL2FnZW50L3BhaXIiLCBwYXlsb2FkLCAiIiwgIiIsIG91dCBlcnIpOwogICAgICAgICAgICBpZiAocmVzcCAhPSBudWxsICYmIHJlc3AuQ29udGFpbnNLZXkoImRldmljZVRva2VuIikgJiYgcmVzcC5Db250YWluc0tleSgiZGV2aWNlSWQiKSkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgUmVzdWx0Q29uZmlnLnNlcnZlclVybCA9IHNlcnZlcjsKICAgICAgICAgICAgICAgIFJlc3VsdENvbmZpZy5kZXZpY2VJZCA9IENvbnZlcnQuVG9TdHJpbmcocmVzcFsiZGV2aWNlSWQiXSk7CiAgICAgICAgICAgICAgICBSZXN1bHRDb25maWcuZGV2aWNlVG9rZW4gPSBDb252ZXJ0LlRvU3RyaW5nKHJlc3BbImRldmljZVRva2VuIl0pOwogICAgICAgICAgICAgICAgUmVzdWx0Q29uZmlnLnBhaXJpbmdDb2RlID0gIiI7CiAgICAgICAgICAgICAgICBpZiAocmVzcC5Db250YWluc0tleSgic2hvcE5hbWUiKSAmJiByZXNwWyJzaG9wTmFtZSJdICE9IG51bGwpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgUmVzdWx0Q29uZmlnLnNob3BOYW1lID0gQ29udmVydC5Ub1N0cmluZyhyZXNwWyJzaG9wTmFtZSJdKTsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIENvbmZpZ1N0b3JlLlNhdmUoUmVzdWx0Q29uZmlnKTsKICAgICAgICAgICAgICAgIFN5c3RlbUludGVncmF0aW9uLlJlZ2lzdGVyUGVybWFuZW50SW5zdGFsbCgpOwogICAgICAgICAgICAgICAgRGlhbG9nUmVzdWx0ID0gRGlhbG9nUmVzdWx0Lk9LOwogICAgICAgICAgICAgICAgQ2xvc2UoKTsKICAgICAgICAgICAgfQogICAgICAgICAgICBlbHNlCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGJ0bkNvbm5lY3QuRW5hYmxlZCA9IHRydWU7CiAgICAgICAgICAgICAgICBidG5Db25uZWN0LlRleHQgPSAiQ29ubmVjdCBBZ2VudCI7CiAgICAgICAgICAgICAgICBsYmxFcnJvci5UZXh0ID0gc3RyaW5nLklzTnVsbE9yRW1wdHkoZXJyKSA/ICJDb25uZWN0aW9uIGZhaWxlZC4gQ2hlY2sgY29kZSAmIGludGVybmV0LiIgOiBlcnI7CiAgICAgICAgICAgIH0KICAgICAgICB9CiAgICB9CgogICAgcHVibGljIGNsYXNzIFN0YXR1c0Zvcm0gOiBGb3JtCiAgICB7CiAgICAgICAgcHJpdmF0ZSBMYWJlbCBsYmxTdGF0dXM7CiAgICAgICAgcHJpdmF0ZSBMYWJlbCBsYmxQcmludGVyczsKICAgICAgICBwcml2YXRlIEJ1dHRvbiBidG5QYXVzZTsKICAgICAgICBwcml2YXRlIEFnZW50Q29udGV4dCBjdHg7CgogICAgICAgIHB1YmxpYyBTdGF0dXNGb3JtKEFnZW50Q29udGV4dCBjb250ZXh0KQogICAgICAgIHsKICAgICAgICAgICAgY3R4ID0gY29udGV4dDsKICAgICAgICAgICAgVGV4dCA9ICJNdWRyb24gUHJpbnQgQWdlbnQiOwogICAgICAgICAgICBGb3JtQm9yZGVyU3R5bGUgPSBGb3JtQm9yZGVyU3R5bGUuRml4ZWREaWFsb2c7CiAgICAgICAgICAgIE1heGltaXplQm94ID0gZmFsc2U7CiAgICAgICAgICAgIE1pbmltaXplQm94ID0gZmFsc2U7CiAgICAgICAgICAgIFN0YXJ0UG9zaXRpb24gPSBGb3JtU3RhcnRQb3NpdGlvbi5DZW50ZXJTY3JlZW47CiAgICAgICAgICAgIENsaWVudFNpemUgPSBuZXcgU2l6ZSg0MjAsIDI5MCk7CiAgICAgICAgICAgIEJhY2tDb2xvciA9IENvbG9yLldoaXRlOwogICAgICAgICAgICBGb250ID0gbmV3IEZvbnQoIlNlZ29lIFVJIiwgOS41ZiwgRm9udFN0eWxlLlJlZ3VsYXIpOwogICAgICAgICAgICB0cnkgeyBJY29uID0gSWNvbkhlbHBlci5DcmVhdGVUcmF5SWNvbih0cnVlKTsgfSBjYXRjaCB7IH0KCiAgICAgICAgICAgIFBpY3R1cmVCb3ggcGIgPSBuZXcgUGljdHVyZUJveCgpOwogICAgICAgICAgICBwYi5JbWFnZSA9IEljb25IZWxwZXIuRHJhd1ByaW50ZXJCaXRtYXAoNDgsIHRydWUsIGN0eC5Jc0Nvbm5lY3RlZCAmJiAhY3R4LkNvbmZpZy5hdXRvUHJpbnRQYXVzZWQpOwogICAgICAgICAgICBwYi5Mb2NhdGlvbiA9IG5ldyBQb2ludCgyMCwgMTgpOwogICAgICAgICAgICBwYi5TaXplID0gbmV3IFNpemUoNDgsIDQ4KTsKICAgICAgICAgICAgcGIuU2l6ZU1vZGUgPSBQaWN0dXJlQm94U2l6ZU1vZGUuU3RyZXRjaEltYWdlOwogICAgICAgICAgICBDb250cm9scy5BZGQocGIpOwoKICAgICAgICAgICAgTGFiZWwgbGJsVGl0bGUgPSBuZXcgTGFiZWwoKTsKICAgICAgICAgICAgbGJsVGl0bGUuVGV4dCA9ICJNdWRyb24gUHJpbnQgQWdlbnQiOwogICAgICAgICAgICBsYmxUaXRsZS5Gb250ID0gbmV3IEZvbnQoIlNlZ29lIFVJIiwgMTNmLCBGb250U3R5bGUuQm9sZCk7CiAgICAgICAgICAgIGxibFRpdGxlLkZvcmVDb2xvciA9IENvbG9yLkZyb21BcmdiKDE1LCAyMywgNDIpOwogICAgICAgICAgICBsYmxUaXRsZS5Mb2NhdGlvbiA9IG5ldyBQb2ludCg3OCwgMTgpOwogICAgICAgICAgICBsYmxUaXRsZS5TaXplID0gbmV3IFNpemUoMzIwLCAyNik7CiAgICAgICAgICAgIENvbnRyb2xzLkFkZChsYmxUaXRsZSk7CgogICAgICAgICAgICBsYmxTdGF0dXMgPSBuZXcgTGFiZWwoKTsKICAgICAgICAgICAgbGJsU3RhdHVzLkxvY2F0aW9uID0gbmV3IFBvaW50KDc4LCA0NCk7CiAgICAgICAgICAgIGxibFN0YXR1cy5TaXplID0gbmV3IFNpemUoMzIwLCAyMCk7CiAgICAgICAgICAgIENvbnRyb2xzLkFkZChsYmxTdGF0dXMpOwoKICAgICAgICAgICAgTGFiZWwgbGJsSW5mbyA9IG5ldyBMYWJlbCgpOwogICAgICAgICAgICBsYmxJbmZvLlRleHQgPSAiUEM6ICIgKyBFbnZpcm9ubWVudC5NYWNoaW5lTmFtZSArICJcclxuQXV0by1TdGFydCAoVGFzayBNYW5hZ2VyKTogIiArIChTeXN0ZW1JbnRlZ3JhdGlvbi5Jc0F1dG9TdGFydFJlZ2lzdGVyZWQoKSA/ICJFbmFibGVkIiA6ICJOb3QgUmVnaXN0ZXJlZCIpICsgIlxyXG5TZXJ2ZXI6ICIgKyBjdHguQ29uZmlnLnNlcnZlclVybDsKICAgICAgICAgICAgbGJsSW5mby5Gb3JlQ29sb3IgPSBDb2xvci5Gcm9tQXJnYig3MSwgODUsIDEwNSk7CiAgICAgICAgICAgIGxibEluZm8uRm9udCA9IG5ldyBGb250KCJTZWdvZSBVSSIsIDguNWYsIEZvbnRTdHlsZS5SZWd1bGFyKTsKICAgICAgICAgICAgbGJsSW5mby5Mb2NhdGlvbiA9IG5ldyBQb2ludCgyNCwgODIpOwogICAgICAgICAgICBsYmxJbmZvLlNpemUgPSBuZXcgU2l6ZSgzNzIsIDUwKTsKICAgICAgICAgICAgQ29udHJvbHMuQWRkKGxibEluZm8pOwoKICAgICAgICAgICAgTGFiZWwgbGJsUHJIZWFkZXIgPSBuZXcgTGFiZWwoKTsKICAgICAgICAgICAgbGJsUHJIZWFkZXIuVGV4dCA9ICJEZXRlY3RlZCBQcmludGVyczoiOwogICAgICAgICAgICBsYmxQckhlYWRlci5Gb250ID0gbmV3IEZvbnQoIlNlZ29lIFVJIiwgOWYsIEZvbnRTdHlsZS5Cb2xkKTsKICAgICAgICAgICAgbGJsUHJIZWFkZXIuTG9jYXRpb24gPSBuZXcgUG9pbnQoMjQsIDEzOCk7CiAgICAgICAgICAgIGxibFBySGVhZGVyLlNpemUgPSBuZXcgU2l6ZSgzNzIsIDE4KTsKICAgICAgICAgICAgQ29udHJvbHMuQWRkKGxibFBySGVhZGVyKTsKCiAgICAgICAgICAgIGxibFByaW50ZXJzID0gbmV3IExhYmVsKCk7CiAgICAgICAgICAgIGxibFByaW50ZXJzLkxvY2F0aW9uID0gbmV3IFBvaW50KDI0LCAxNTgpOwogICAgICAgICAgICBsYmxQcmludGVycy5TaXplID0gbmV3IFNpemUoMzcyLCA2Mik7CiAgICAgICAgICAgIGxibFByaW50ZXJzLkZvcmVDb2xvciA9IENvbG9yLkZyb21BcmdiKDMwLCA0MSwgNTkpOwogICAgICAgICAgICBsYmxQcmludGVycy5Gb250ID0gbmV3IEZvbnQoIlNlZ29lIFVJIiwgOC41ZiwgRm9udFN0eWxlLlJlZ3VsYXIpOwogICAgICAgICAgICBDb250cm9scy5BZGQobGJsUHJpbnRlcnMpOwoKICAgICAgICAgICAgQnV0dG9uIGJ0bkRhc2ggPSBuZXcgQnV0dG9uKCk7CiAgICAgICAgICAgIGJ0bkRhc2guVGV4dCA9ICJPcGVuIERhc2hib2FyZCI7CiAgICAgICAgICAgIGJ0bkRhc2guQmFja0NvbG9yID0gQ29sb3IuRnJvbUFyZ2IoMzcsIDk5LCAyMzUpOwogICAgICAgICAgICBidG5EYXNoLkZvcmVDb2xvciA9IENvbG9yLldoaXRlOwogICAgICAgICAgICBidG5EYXNoLkZsYXRTdHlsZSA9IEZsYXRTdHlsZS5GbGF0OwogICAgICAgICAgICBidG5EYXNoLkZsYXRBcHBlYXJhbmNlLkJvcmRlclNpemUgPSAwOwogICAgICAgICAgICBidG5EYXNoLkxvY2F0aW9uID0gbmV3IFBvaW50KDI0LCAyMzIpOwogICAgICAgICAgICBidG5EYXNoLlNpemUgPSBuZXcgU2l6ZSgxMjUsIDM2KTsKICAgICAgICAgICAgYnRuRGFzaC5DbGljayArPSBkZWxlZ2F0ZSB7IGN0eC5PcGVuRGFzaGJvYXJkKCk7IH07CiAgICAgICAgICAgIENvbnRyb2xzLkFkZChidG5EYXNoKTsKCiAgICAgICAgICAgIGJ0blBhdXNlID0gbmV3IEJ1dHRvbigpOwogICAgICAgICAgICBidG5QYXVzZS5GbGF0U3R5bGUgPSBGbGF0U3R5bGUuRmxhdDsKICAgICAgICAgICAgYnRuUGF1c2UuTG9jYXRpb24gPSBuZXcgUG9pbnQoMTU4LCAyMzIpOwogICAgICAgICAgICBidG5QYXVzZS5TaXplID0gbmV3IFNpemUoMTI1LCAzNik7CiAgICAgICAgICAgIGJ0blBhdXNlLkNsaWNrICs9IGRlbGVnYXRlIHsgY3R4LlRvZ2dsZVBhdXNlKCk7IFJlZnJlc2hTdGF0ZSgpOyB9OwogICAgICAgICAgICBDb250cm9scy5BZGQoYnRuUGF1c2UpOwoKICAgICAgICAgICAgQnV0dG9uIGJ0bkhpZGUgPSBuZXcgQnV0dG9uKCk7CiAgICAgICAgICAgIGJ0bkhpZGUuVGV4dCA9ICJIaWRlIHRvIFRyYXkiOwogICAgICAgICAgICBidG5IaWRlLkZsYXRTdHlsZSA9IEZsYXRTdHlsZS5GbGF0OwogICAgICAgICAgICBidG5IaWRlLkxvY2F0aW9uID0gbmV3IFBvaW50KDI5MiwgMjMyKTsKICAgICAgICAgICAgYnRuSGlkZS5TaXplID0gbmV3IFNpemUoMTA0LCAzNik7CiAgICAgICAgICAgIGJ0bkhpZGUuQ2xpY2sgKz0gZGVsZWdhdGUgeyBDbG9zZSgpOyB9OwogICAgICAgICAgICBDb250cm9scy5BZGQoYnRuSGlkZSk7CgogICAgICAgICAgICBSZWZyZXNoU3RhdGUoKTsKICAgICAgICB9CgogICAgICAgIHB1YmxpYyB2b2lkIFJlZnJlc2hTdGF0ZSgpCiAgICAgICAgewogICAgICAgICAgICBpZiAoY3R4LkNvbmZpZy5hdXRvUHJpbnRQYXVzZWQpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGxibFN0YXR1cy5UZXh0ID0gIlBhdXNlZCAoQXV0by1wcmludCB0ZW1wb3JhcmlseSBvZmYpIjsKICAgICAgICAgICAgICAgIGxibFN0YXR1cy5Gb3JlQ29sb3IgPSBDb2xvci5Gcm9tQXJnYigyMTcsIDExOSwgNik7CiAgICAgICAgICAgICAgICBidG5QYXVzZS5UZXh0ID0gIlJlc3VtZSBQcmludCI7CiAgICAgICAgICAgIH0KICAgICAgICAgICAgZWxzZSBpZiAoY3R4LklzQ29ubmVjdGVkKQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBsYmxTdGF0dXMuVGV4dCA9ICJDb25uZWN0ZWQgJiBSdW5uaW5nIGluIEJhY2tncm91bmQiOwogICAgICAgICAgICAgICAgbGJsU3RhdHVzLkZvcmVDb2xvciA9IENvbG9yLkZyb21BcmdiKDUsIDE1MCwgMTA1KTsKICAgICAgICAgICAgICAgIGJ0blBhdXNlLlRleHQgPSAiUGF1c2UgUHJpbnQiOwogICAgICAgICAgICB9CiAgICAgICAgICAgIGVsc2UKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgbGJsU3RhdHVzLlRleHQgPSAiUmVjb25uZWN0aW5nIHRvIHNlcnZlci4uLiI7CiAgICAgICAgICAgICAgICBsYmxTdGF0dXMuRm9yZUNvbG9yID0gQ29sb3IuRnJvbUFyZ2IoMjE3LCAxMTksIDYpOwogICAgICAgICAgICAgICAgYnRuUGF1c2UuVGV4dCA9ICJQYXVzZSBQcmludCI7CiAgICAgICAgICAgIH0KCiAgICAgICAgICAgIExpc3Q8UHJpbnRlckVudHJ5PiBwcmludGVycyA9IFByaW50ZXJIZWxwZXIuR2V0SW5zdGFsbGVkUHJpbnRlcnMoKTsKICAgICAgICAgICAgaWYgKHByaW50ZXJzLkNvdW50ID09IDApCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGxibFByaW50ZXJzLlRleHQgPSAiTm8gcHJpbnRlcnMgZm91bmQuIjsKICAgICAgICAgICAgfQogICAgICAgICAgICBlbHNlCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIFN0cmluZ0J1aWxkZXIgc2IgPSBuZXcgU3RyaW5nQnVpbGRlcigpOwogICAgICAgICAgICAgICAgaW50IHNob3duID0gMDsKICAgICAgICAgICAgICAgIGZvcmVhY2ggKFByaW50ZXJFbnRyeSBwIGluIHByaW50ZXJzKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIGlmIChzaG93biA+PSA0KSBicmVhazsKICAgICAgICAgICAgICAgICAgICBzYi5BcHBlbmRMaW5lKCLigKIgIiArIHAubmFtZSArICIgWyIgKyBwLnN0YXR1cyArICJdIik7CiAgICAgICAgICAgICAgICAgICAgc2hvd24rKzsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIGxibFByaW50ZXJzLlRleHQgPSBzYi5Ub1N0cmluZygpOwogICAgICAgICAgICB9CiAgICAgICAgfQogICAgfQoKICAgIHB1YmxpYyBjbGFzcyBBZ2VudENvbnRleHQgOiBBcHBsaWNhdGlvbkNvbnRleHQKICAgIHsKICAgICAgICBwdWJsaWMgQWdlbnRDb25maWcgQ29uZmlnOwogICAgICAgIHB1YmxpYyBib29sIElzQ29ubmVjdGVkOwoKICAgICAgICBwcml2YXRlIE5vdGlmeUljb24gdHJheTsKICAgICAgICBwcml2YXRlIEljb24gb25saW5lSWNvbjsKICAgICAgICBwcml2YXRlIEljb24gb2ZmbGluZUljb247CiAgICAgICAgcHJpdmF0ZSBUb29sU3RyaXBNZW51SXRlbSBzdGF0dXNJdGVtOwogICAgICAgIHByaXZhdGUgVG9vbFN0cmlwTWVudUl0ZW0gcGF1c2VJdGVtOwogICAgICAgIHByaXZhdGUgVGhyZWFkIHdvcmtlclRocmVhZDsKICAgICAgICBwcml2YXRlIHZvbGF0aWxlIGJvb2wgc3RvcFJlcXVlc3RlZDsKICAgICAgICBwcml2YXRlIGJvb2wgaXNTaWxlbnRMYXVuY2g7CiAgICAgICAgcHJpdmF0ZSBTeW5jaHJvbml6YXRpb25Db250ZXh0IHVpQ29udGV4dDsKCiAgICAgICAgcHVibGljIEFnZW50Q29udGV4dChib29sIHNpbGVudCkKICAgICAgICB7CiAgICAgICAgICAgIGlzU2lsZW50TGF1bmNoID0gc2lsZW50OwogICAgICAgICAgICB1aUNvbnRleHQgPSBTeW5jaHJvbml6YXRpb25Db250ZXh0LkN1cnJlbnQ7CiAgICAgICAgICAgIENvbmZpZyA9IENvbmZpZ1N0b3JlLkxvYWQoKTsKCiAgICAgICAgICAgIC8vIEFsd2F5cyBlbnN1cmUgcGVybWFuZW50IGluc3RhbGwgJiBhdXRvLXN0YXJ0IG9uIGV2ZXJ5IGxhdW5jaAogICAgICAgICAgICBTeXN0ZW1JbnRlZ3JhdGlvbi5SZWdpc3RlclBlcm1hbmVudEluc3RhbGwoKTsKCiAgICAgICAgICAgIG9ubGluZUljb24gPSBJY29uSGVscGVyLkNyZWF0ZVRyYXlJY29uKHRydWUpOwogICAgICAgICAgICBvZmZsaW5lSWNvbiA9IEljb25IZWxwZXIuQ3JlYXRlVHJheUljb24oZmFsc2UpOwoKICAgICAgICAgICAgdHJheSA9IG5ldyBOb3RpZnlJY29uKCk7CiAgICAgICAgICAgIHRyYXkuSWNvbiA9IG9mZmxpbmVJY29uOwogICAgICAgICAgICB0cmF5LlRleHQgPSAiTXVkcm9uIFByaW50IEFnZW50IjsKICAgICAgICAgICAgdHJheS5WaXNpYmxlID0gdHJ1ZTsKICAgICAgICAgICAgdHJheS5Eb3VibGVDbGljayArPSBkZWxlZ2F0ZSB7IFNob3dTdGF0dXNXaW5kb3coKTsgfTsKCiAgICAgICAgICAgIENvbnRleHRNZW51U3RyaXAgbWVudSA9IG5ldyBDb250ZXh0TWVudVN0cmlwKCk7CiAgICAgICAgICAgIHN0YXR1c0l0ZW0gPSBuZXcgVG9vbFN0cmlwTWVudUl0ZW0oIlN0YXJ0aW5nIE11ZHJvbi4uLiIpOwogICAgICAgICAgICBzdGF0dXNJdGVtLkVuYWJsZWQgPSBmYWxzZTsKICAgICAgICAgICAgbWVudS5JdGVtcy5BZGQoc3RhdHVzSXRlbSk7CiAgICAgICAgICAgIG1lbnUuSXRlbXMuQWRkKG5ldyBUb29sU3RyaXBTZXBhcmF0b3IoKSk7CgogICAgICAgICAgICBtZW51Lkl0ZW1zLkFkZCgiT3BlbiBTdGF0dXMgV2luZG93IiwgbnVsbCwgZGVsZWdhdGUgeyBTaG93U3RhdHVzV2luZG93KCk7IH0pOwogICAgICAgICAgICBtZW51Lkl0ZW1zLkFkZCgiT3BlbiBNdWRyb24gRGFzaGJvYXJkIiwgbnVsbCwgZGVsZWdhdGUgeyBPcGVuRGFzaGJvYXJkKCk7IH0pOwoKICAgICAgICAgICAgcGF1c2VJdGVtID0gbmV3IFRvb2xTdHJpcE1lbnVJdGVtKCJQYXVzZSBBdXRvLVByaW50IiwgbnVsbCwgZGVsZWdhdGUgeyBUb2dnbGVQYXVzZSgpOyB9KTsKICAgICAgICAgICAgbWVudS5JdGVtcy5BZGQocGF1c2VJdGVtKTsKCiAgICAgICAgICAgIG1lbnUuSXRlbXMuQWRkKCJSZXBhaXIgQXV0by1TdGFydCIsIG51bGwsIGRlbGVnYXRlCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIFN5c3RlbUludGVncmF0aW9uLlJlZ2lzdGVyUGVybWFuZW50SW5zdGFsbCgpOwogICAgICAgICAgICAgICAgdHJheS5TaG93QmFsbG9vblRpcCgyNTAwLCAiTXVkcm9uIFByaW50IEFnZW50IiwgIkF1dG8tc3RhcnQgJiBkZXNrdG9wIHNob3J0Y3V0IHJlcGFpcmVkLiIsIFRvb2xUaXBJY29uLkluZm8pOwogICAgICAgICAgICB9KTsKCiAgICAgICAgICAgIG1lbnUuSXRlbXMuQWRkKG5ldyBUb29sU3RyaXBTZXBhcmF0b3IoKSk7CiAgICAgICAgICAgIG1lbnUuSXRlbXMuQWRkKCJVbnBhaXIgLyBFbnRlciBOZXcgQ29kZSIsIG51bGwsIGRlbGVnYXRlIHsgUmVwYWlyZUZsb3coKTsgfSk7CiAgICAgICAgICAgIG1lbnUuSXRlbXMuQWRkKCJFeGl0IEFnZW50IiwgbnVsbCwgZGVsZWdhdGUgeyBFeGl0QWdlbnQoKTsgfSk7CiAgICAgICAgICAgIHRyYXkuQ29udGV4dE1lbnVTdHJpcCA9IG1lbnU7CgogICAgICAgICAgICBpZiAoc3RyaW5nLklzTnVsbE9yRW1wdHkoQ29uZmlnLmRldmljZVRva2VuKSkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgLy8gRmlyc3QgdGltZSBzZXR1cDogc2hvdyBwYWlyaW5nIHdpbmRvdwogICAgICAgICAgICAgICAgaWYgKCFQcm9tcHRGb3JQYWlyaW5nKCkpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgdHJheS5WaXNpYmxlID0gZmFsc2U7CiAgICAgICAgICAgICAgICAgICAgRW52aXJvbm1lbnQuRXhpdCgwKTsKICAgICAgICAgICAgICAgICAgICByZXR1cm47CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgIH0KCiAgICAgICAgICAgIFN0YXJ0V29ya2VyKCk7CgogICAgICAgICAgICBpZiAoIWlzU2lsZW50TGF1bmNoKQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICB0cmF5LlNob3dCYWxsb29uVGlwKDMwMDAsICJNdWRyb24gUHJpbnQgQWdlbnQiLCAiQ29ubmVjdGVkICYgcnVubmluZyBpbiBiYWNrZ3JvdW5kISBJdCB3aWxsIGF1dG8tc3RhcnQgd2hlbmV2ZXIgV2luZG93cyB0dXJucyBvbi4iLCBUb29sVGlwSWNvbi5JbmZvKTsKICAgICAgICAgICAgfQogICAgICAgIH0KCiAgICAgICAgcHJpdmF0ZSBib29sIFByb21wdEZvclBhaXJpbmcoKQogICAgICAgIHsKICAgICAgICAgICAgdXNpbmcgKFBhaXJpbmdGb3JtIGZvcm0gPSBuZXcgUGFpcmluZ0Zvcm0oQ29uZmlnKSkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgRGlhbG9nUmVzdWx0IGRyID0gZm9ybS5TaG93RGlhbG9nKCk7CiAgICAgICAgICAgICAgICBpZiAoZHIgPT0gRGlhbG9nUmVzdWx0Lk9LKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIENvbmZpZyA9IGZvcm0uUmVzdWx0Q29uZmlnOwogICAgICAgICAgICAgICAgICAgIFVwZGF0ZVRyYXkodHJ1ZSk7CiAgICAgICAgICAgICAgICAgICAgcmV0dXJuIHRydWU7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgIH0KICAgICAgICAgICAgcmV0dXJuIGZhbHNlOwogICAgICAgIH0KCiAgICAgICAgcHJpdmF0ZSB2b2lkIFJlcGFpcmVGbG93KCkKICAgICAgICB7CiAgICAgICAgICAgIHN0b3BSZXF1ZXN0ZWQgPSB0cnVlOwogICAgICAgICAgICBBZ2VudENvbmZpZyBuZXh0ID0gQ29uZmlnU3RvcmUuTG9hZCgpOwogICAgICAgICAgICBuZXh0LmRldmljZUlkID0gIiI7CiAgICAgICAgICAgIG5leHQuZGV2aWNlVG9rZW4gPSAiIjsKICAgICAgICAgICAgdXNpbmcgKFBhaXJpbmdGb3JtIGZvcm0gPSBuZXcgUGFpcmluZ0Zvcm0obmV4dCkpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGlmIChmb3JtLlNob3dEaWFsb2coKSA9PSBEaWFsb2dSZXN1bHQuT0spCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgQ29uZmlnID0gZm9ybS5SZXN1bHRDb25maWc7CiAgICAgICAgICAgICAgICAgICAgc3RvcFJlcXVlc3RlZCA9IGZhbHNlOwogICAgICAgICAgICAgICAgICAgIFN0YXJ0V29ya2VyKCk7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICBlbHNlCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgc3RvcFJlcXVlc3RlZCA9IGZhbHNlOwogICAgICAgICAgICAgICAgICAgIFN0YXJ0V29ya2VyKCk7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgIH0KICAgICAgICB9CgogICAgICAgIHB1YmxpYyB2b2lkIE9wZW5EYXNoYm9hcmQoKQogICAgICAgIHsKICAgICAgICAgICAgdHJ5CiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIHN0cmluZyB1cmwgPSBzdHJpbmcuSXNOdWxsT3JFbXB0eShDb25maWcuc2VydmVyVXJsKSA/ICJodHRwczovL25leHRzdHVkaW8tYWxwaGEudmVyY2VsLmFwcCIgOiBDb25maWcuc2VydmVyVXJsOwogICAgICAgICAgICAgICAgUHJvY2Vzcy5TdGFydCh1cmwpOwogICAgICAgICAgICB9CiAgICAgICAgICAgIGNhdGNoIHsgfQogICAgICAgIH0KCiAgICAgICAgcHVibGljIHZvaWQgVG9nZ2xlUGF1c2UoKQogICAgICAgIHsKICAgICAgICAgICAgQ29uZmlnLmF1dG9QcmludFBhdXNlZCA9ICFDb25maWcuYXV0b1ByaW50UGF1c2VkOwogICAgICAgICAgICBDb25maWdTdG9yZS5TYXZlKENvbmZpZyk7CiAgICAgICAgICAgIHBhdXNlSXRlbS5UZXh0ID0gQ29uZmlnLmF1dG9QcmludFBhdXNlZCA/ICJSZXN1bWUgQXV0by1QcmludCIgOiAiUGF1c2UgQXV0by1QcmludCI7CiAgICAgICAgICAgIFVwZGF0ZVRyYXkoSXNDb25uZWN0ZWQpOwogICAgICAgIH0KCiAgICAgICAgcHJpdmF0ZSB2b2lkIFNob3dTdGF0dXNXaW5kb3coKQogICAgICAgIHsKICAgICAgICAgICAgdXNpbmcgKFN0YXR1c0Zvcm0gc2YgPSBuZXcgU3RhdHVzRm9ybSh0aGlzKSkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgc2YuU2hvd0RpYWxvZygpOwogICAgICAgICAgICB9CiAgICAgICAgfQoKICAgICAgICBwcml2YXRlIHZvaWQgVXBkYXRlVHJheShib29sIGNvbm5lY3RlZCkKICAgICAgICB7CiAgICAgICAgICAgIElzQ29ubmVjdGVkID0gY29ubmVjdGVkOwogICAgICAgICAgICBpZiAodWlDb250ZXh0ICE9IG51bGwgJiYgU3luY2hyb25pemF0aW9uQ29udGV4dC5DdXJyZW50ICE9IHVpQ29udGV4dCkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgdWlDb250ZXh0LlBvc3QoZGVsZWdhdGUgeyBBcHBseVRyYXlTdGF0ZShjb25uZWN0ZWQpOyB9LCBudWxsKTsKICAgICAgICAgICAgICAgIHJldHVybjsKICAgICAgICAgICAgfQogICAgICAgICAgICBBcHBseVRyYXlTdGF0ZShjb25uZWN0ZWQpOwogICAgICAgIH0KCiAgICAgICAgcHJpdmF0ZSB2b2lkIEFwcGx5VHJheVN0YXRlKGJvb2wgY29ubmVjdGVkKQogICAgICAgIHsKICAgICAgICAgICAgYm9vbCBzaG93R3JlZW4gPSBjb25uZWN0ZWQgJiYgIUNvbmZpZy5hdXRvUHJpbnRQYXVzZWQ7CiAgICAgICAgICAgIHRyeQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICB0cmF5Lkljb24gPSBzaG93R3JlZW4gPyBvbmxpbmVJY29uIDogb2ZmbGluZUljb247CiAgICAgICAgICAgICAgICBpZiAoQ29uZmlnLmF1dG9QcmludFBhdXNlZCkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBzdGF0dXNJdGVtLlRleHQgPSAiUGF1c2VkIChBdXRvLVByaW50IE9mZikiOwogICAgICAgICAgICAgICAgICAgIHRyYXkuVGV4dCA9ICJNdWRyb24gUHJpbnQgQWdlbnQgKFBhdXNlZCkiOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgZWxzZSBpZiAoY29ubmVjdGVkKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIHN0YXR1c0l0ZW0uVGV4dCA9ICJDb25uZWN0ZWQgLSAiICsgRW52aXJvbm1lbnQuTWFjaGluZU5hbWU7CiAgICAgICAgICAgICAgICAgICAgdHJheS5UZXh0ID0gIk11ZHJvbiBQcmludCBBZ2VudCAoT25saW5lKSI7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICBlbHNlCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgc3RhdHVzSXRlbS5UZXh0ID0gIlJlY29ubmVjdGluZy4uLiI7CiAgICAgICAgICAgICAgICAgICAgdHJheS5UZXh0ID0gIk11ZHJvbiBQcmludCBBZ2VudCAoT2ZmbGluZSkiOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICB9CiAgICAgICAgICAgIGNhdGNoIHsgfQogICAgICAgIH0KCiAgICAgICAgcHJpdmF0ZSByZWFkb25seSBvYmplY3QgcHJpbnRMb2NrID0gbmV3IG9iamVjdCgpOwogICAgICAgIHByaXZhdGUgcmVhZG9ubHkgRGljdGlvbmFyeTxzdHJpbmcsIGJvb2w+IGFjdGl2ZU9yZGVySWRzID0gbmV3IERpY3Rpb25hcnk8c3RyaW5nLCBib29sPigpOwogICAgICAgIHByaXZhdGUgVGhyZWFkIGhlYXJ0YmVhdFRocmVhZDsKCiAgICAgICAgcHJpdmF0ZSB2b2lkIFN0YXJ0V29ya2VyKCkKICAgICAgICB7CiAgICAgICAgICAgIHN0b3BSZXF1ZXN0ZWQgPSBmYWxzZTsKICAgICAgICAgICAgVGhyZWFkIHBkZldhcm0gPSBuZXcgVGhyZWFkKGRlbGVnYXRlIHsgdHJ5IHsgUHJpbnRlckhlbHBlci5FbnN1cmVTdW1hdHJhUGRmKCk7IH0gY2F0Y2ggeyB9IH0pOwogICAgICAgICAgICBwZGZXYXJtLklzQmFja2dyb3VuZCA9IHRydWU7CiAgICAgICAgICAgIHBkZldhcm0uU3RhcnQoKTsKCiAgICAgICAgICAgIGlmIChoZWFydGJlYXRUaHJlYWQgPT0gbnVsbCB8fCAhaGVhcnRiZWF0VGhyZWFkLklzQWxpdmUpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGhlYXJ0YmVhdFRocmVhZCA9IG5ldyBUaHJlYWQoSGVhcnRiZWF0TG9vcCk7CiAgICAgICAgICAgICAgICBoZWFydGJlYXRUaHJlYWQuSXNCYWNrZ3JvdW5kID0gdHJ1ZTsKICAgICAgICAgICAgICAgIGhlYXJ0YmVhdFRocmVhZC5TdGFydCgpOwogICAgICAgICAgICB9CgogICAgICAgICAgICBpZiAod29ya2VyVGhyZWFkICE9IG51bGwgJiYgd29ya2VyVGhyZWFkLklzQWxpdmUpIHJldHVybjsKICAgICAgICAgICAgd29ya2VyVGhyZWFkID0gbmV3IFRocmVhZChXb3JrZXJMb29wKTsKICAgICAgICAgICAgd29ya2VyVGhyZWFkLklzQmFja2dyb3VuZCA9IHRydWU7CiAgICAgICAgICAgIHdvcmtlclRocmVhZC5TdGFydCgpOwogICAgICAgIH0KCiAgICAgICAgLy8gRGVkaWNhdGVkIGhlYXJ0YmVhdCB0aHJlYWQgc28gc2xvdyBXaW5kb3dzIFNwb29sZXIgcXVlcmllcyBORVZFUiBkZWxheSBwcmludCBqb2IgcGlja3VwIQogICAgICAgIHByaXZhdGUgdm9pZCBIZWFydGJlYXRMb29wKCkKICAgICAgICB7CiAgICAgICAgICAgIHdoaWxlICghc3RvcFJlcXVlc3RlZCkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgdHJ5CiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgaWYgKHN0cmluZy5Jc051bGxPckVtcHR5KENvbmZpZy5kZXZpY2VUb2tlbikpCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICBUaHJlYWQuU2xlZXAoMTUwMCk7CiAgICAgICAgICAgICAgICAgICAgICAgIGNvbnRpbnVlOwogICAgICAgICAgICAgICAgICAgIH0KCiAgICAgICAgICAgICAgICAgICAgRGljdGlvbmFyeTxzdHJpbmcsIG9iamVjdD4gaGIgPSBuZXcgRGljdGlvbmFyeTxzdHJpbmcsIG9iamVjdD4oKTsKICAgICAgICAgICAgICAgICAgICBoYlsiZGV2aWNlSWQiXSA9IENvbmZpZy5kZXZpY2VJZDsKICAgICAgICAgICAgICAgICAgICBoYlsiYWdlbnRWZXJzaW9uIl0gPSAiMi4xIjsKICAgICAgICAgICAgICAgICAgICBoYlsicHJpbnRlcnMiXSA9IFByaW50ZXJIZWxwZXIuR2V0SW5zdGFsbGVkUHJpbnRlcnMoKTsKCiAgICAgICAgICAgICAgICAgICAgc3RyaW5nIGVycjsKICAgICAgICAgICAgICAgICAgICBEaWN0aW9uYXJ5PHN0cmluZywgb2JqZWN0PiByZXNwID0gTXVkcm9uQXBpLlBvc3RKc29uKAogICAgICAgICAgICAgICAgICAgICAgICBDb25maWcuc2VydmVyVXJsLlRyaW1FbmQoJy8nKSArICIvYXBpL211ZHJvbi9hZ2VudC9oZWFydGJlYXQiLAogICAgICAgICAgICAgICAgICAgICAgICBoYiwKICAgICAgICAgICAgICAgICAgICAgICAgQ29uZmlnLmRldmljZUlkLAogICAgICAgICAgICAgICAgICAgICAgICBDb25maWcuZGV2aWNlVG9rZW4sCiAgICAgICAgICAgICAgICAgICAgICAgIG91dCBlcnIKICAgICAgICAgICAgICAgICAgICApOwogICAgICAgICAgICAgICAgICAgIFVwZGF0ZVRyYXkocmVzcCAhPSBudWxsKTsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIGNhdGNoCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgVXBkYXRlVHJheShmYWxzZSk7CiAgICAgICAgICAgICAgICB9CgogICAgICAgICAgICAgICAgZm9yIChpbnQgaSA9IDA7IGkgPCAzNSAmJiAhc3RvcFJlcXVlc3RlZDsgaSsrKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIFRocmVhZC5TbGVlcCgxMDAwKTsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgfQogICAgICAgIH0KCiAgICAgICAgLy8gVWx0cmEtZmFzdCBqb2IgcG9sbGVyOiA1MDBtcyBpZGxlIGludGVydmFsLCAwbXMgaW1tZWRpYXRlIHJlLXBvbGwgd2hlbiBqb2JzIGFyZSBhY3RpdmUuCiAgICAgICAgcHJpdmF0ZSB2b2lkIFdvcmtlckxvb3AoKQogICAgICAgIHsKICAgICAgICAgICAgd2hpbGUgKCFzdG9wUmVxdWVzdGVkKQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBpbnQgbmV4dFNsZWVwTXMgPSA1MDA7CiAgICAgICAgICAgICAgICB0cnkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBpZiAoc3RyaW5nLklzTnVsbE9yRW1wdHkoQ29uZmlnLmRldmljZVRva2VuKSB8fCBDb25maWcuYXV0b1ByaW50UGF1c2VkKQogICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgVGhyZWFkLlNsZWVwKDEwMDApOwogICAgICAgICAgICAgICAgICAgICAgICBjb250aW51ZTsKICAgICAgICAgICAgICAgICAgICB9CgogICAgICAgICAgICAgICAgICAgIGJvb2wgaGFkSm9icyA9IFBvbGxBbmRQcmludEpvYnMoKTsKICAgICAgICAgICAgICAgICAgICBpZiAoaGFkSm9icykgbmV4dFNsZWVwTXMgPSAwOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgY2F0Y2gKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBuZXh0U2xlZXBNcyA9IDE1MDA7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICBpZiAobmV4dFNsZWVwTXMgPiAwKSBUaHJlYWQuU2xlZXAobmV4dFNsZWVwTXMpOwogICAgICAgICAgICB9CiAgICAgICAgfQoKICAgICAgICBwcml2YXRlIGJvb2wgUG9sbEFuZFByaW50Sm9icygpCiAgICAgICAgewogICAgICAgICAgICBzdHJpbmcgZXJyOwogICAgICAgICAgICBzdHJpbmcgdXJsID0gQ29uZmlnLnNlcnZlclVybC5UcmltRW5kKCcvJykgKyAiL2FwaS9tdWRyb24vYWdlbnQvam9icz9kZXZpY2VJZD0iICsgVXJpLkVzY2FwZURhdGFTdHJpbmcoQ29uZmlnLmRldmljZUlkKTsKICAgICAgICAgICAgRGljdGlvbmFyeTxzdHJpbmcsIG9iamVjdD4gcmVzcCA9IE11ZHJvbkFwaS5HZXRKc29uKHVybCwgQ29uZmlnLmRldmljZUlkLCBDb25maWcuZGV2aWNlVG9rZW4sIG91dCBlcnIpOwogICAgICAgICAgICBpZiAocmVzcCA9PSBudWxsIHx8ICFyZXNwLkNvbnRhaW5zS2V5KCJqb2JzIikpIHJldHVybiBmYWxzZTsKCiAgICAgICAgICAgIFVwZGF0ZVRyYXkodHJ1ZSk7CiAgICAgICAgICAgIG9iamVjdCBqb2JzT2JqID0gcmVzcFsiam9icyJdOwogICAgICAgICAgICBTeXN0ZW0uQ29sbGVjdGlvbnMuQXJyYXlMaXN0IGFyciA9IGpvYnNPYmogYXMgU3lzdGVtLkNvbGxlY3Rpb25zLkFycmF5TGlzdDsKICAgICAgICAgICAgaWYgKGFyciA9PSBudWxsIHx8IGFyci5Db3VudCA9PSAwKSByZXR1cm4gZmFsc2U7CgogICAgICAgICAgICBib29sIGRpc3BhdGNoZWRBbnkgPSBmYWxzZTsKICAgICAgICAgICAgZm9yZWFjaCAob2JqZWN0IGl0ZW0gaW4gYXJyKQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBEaWN0aW9uYXJ5PHN0cmluZywgb2JqZWN0PiBqb2IgPSBpdGVtIGFzIERpY3Rpb25hcnk8c3RyaW5nLCBvYmplY3Q+OwogICAgICAgICAgICAgICAgaWYgKGpvYiA9PSBudWxsKSBjb250aW51ZTsKICAgICAgICAgICAgICAgIHN0cmluZyBvcmRlcklkID0gR2V0U3RyaW5nKGpvYiwgImlkIik7CiAgICAgICAgICAgICAgICBpZiAoc3RyaW5nLklzTnVsbE9yRW1wdHkob3JkZXJJZCkpIGNvbnRpbnVlOwoKICAgICAgICAgICAgICAgIGxvY2sgKGFjdGl2ZU9yZGVySWRzKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIGlmIChhY3RpdmVPcmRlcklkcy5Db250YWluc0tleShvcmRlcklkKSkgY29udGludWU7CiAgICAgICAgICAgICAgICAgICAgYWN0aXZlT3JkZXJJZHNbb3JkZXJJZF0gPSB0cnVlOwogICAgICAgICAgICAgICAgfQoKICAgICAgICAgICAgICAgIGRpc3BhdGNoZWRBbnkgPSB0cnVlOwogICAgICAgICAgICAgICAgc3RyaW5nIGZpbGVOYW1lID0gR2V0U3RyaW5nKGpvYiwgImZpbGVOYW1lIik7CiAgICAgICAgICAgICAgICBpZiAoc3RyaW5nLklzTnVsbE9yRW1wdHkoZmlsZU5hbWUpKSBmaWxlTmFtZSA9ICJtdWRyb24tam9iLnBkZiI7CiAgICAgICAgICAgICAgICBzdHJpbmcgc2FmZU5hbWUgPSBQYXRoLkdldEZpbGVOYW1lKGZpbGVOYW1lKTsKICAgICAgICAgICAgICAgIHN0cmluZyB0ZW1wRmlsZSA9IFBhdGguQ29tYmluZShQYXRoLkdldFRlbXBQYXRoKCksICJtdWRyb24tIiArIG9yZGVySWQgKyAiLSIgKyBzYWZlTmFtZSk7CgogICAgICAgICAgICAgICAgc3RyaW5nIHByaW50ZXJOYW1lID0gR2V0U3RyaW5nKGpvYiwgImFzc2lnbmVkUHJpbnRlck5hbWUiKTsKICAgICAgICAgICAgICAgIGlmIChzdHJpbmcuSXNOdWxsT3JFbXB0eShwcmludGVyTmFtZSkpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgcHJpbnRlck5hbWUgPSBHZXRTdHJpbmcoam9iLCAicHJpbnRlck5hbWUiKTsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIGlmIChzdHJpbmcuSXNOdWxsT3JFbXB0eShwcmludGVyTmFtZSkpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgdHJ5IHsgcHJpbnRlck5hbWUgPSAobmV3IFByaW50ZXJTZXR0aW5ncygpKS5QcmludGVyTmFtZTsgfSBjYXRjaCB7IHByaW50ZXJOYW1lID0gIiI7IH0KICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIGludCBjb3BpZXMgPSBHZXRJbnQoam9iLCAiY29waWVzIiwgMSk7CiAgICAgICAgICAgICAgICBpbnQgcGFnZUNvdW50ID0gR2V0SW50KGpvYiwgInBhZ2VDb3VudCIsIDEpOwogICAgICAgICAgICAgICAgYm9vbCBpc0NvbG9yID0gc3RyaW5nLkVxdWFscyhHZXRTdHJpbmcoam9iLCAiY29sb3JNb2RlIiksICJjb2xvciIsIFN0cmluZ0NvbXBhcmlzb24uT3JkaW5hbElnbm9yZUNhc2UpOwogICAgICAgICAgICAgICAgYm9vbCBpc0R1cGxleCA9IHN0cmluZy5FcXVhbHMoR2V0U3RyaW5nKGpvYiwgInNpZGVNb2RlIiksICJkb3VibGUiLCBTdHJpbmdDb21wYXJpc29uLk9yZGluYWxJZ25vcmVDYXNlKTsKICAgICAgICAgICAgICAgIHN0cmluZyBwYXBlclNpemUgPSBHZXRTdHJpbmcoam9iLCAicGFwZXJTaXplIik7CgogICAgICAgICAgICAgICAgLy8gRG93bmxvYWQgaW1tZWRpYXRlbHksIHByaW50IHNlcmlhbGl6ZWQgdmlhIHByaW50TG9jaywgcmVwb3J0IC9jb21wbGV0ZSB3aXRob3V0IHN0YWxsaW5nIG5leHQgcG9sbCEKICAgICAgICAgICAgICAgIHN0cmluZyBjYXB0dXJlT3JkZXJJZCA9IG9yZGVySWQ7CiAgICAgICAgICAgICAgICBzdHJpbmcgY2FwdHVyZVNhZmVOYW1lID0gc2FmZU5hbWU7CiAgICAgICAgICAgICAgICBzdHJpbmcgY2FwdHVyZVRlbXBGaWxlID0gdGVtcEZpbGU7CiAgICAgICAgICAgICAgICBzdHJpbmcgY2FwdHVyZVByaW50ZXIgPSBwcmludGVyTmFtZTsKICAgICAgICAgICAgICAgIGludCBjYXB0dXJlQ29waWVzID0gY29waWVzOwogICAgICAgICAgICAgICAgaW50IGNhcHR1cmVQYWdlcyA9IHBhZ2VDb3VudDsKICAgICAgICAgICAgICAgIGJvb2wgY2FwdHVyZUNvbG9yID0gaXNDb2xvcjsKICAgICAgICAgICAgICAgIGJvb2wgY2FwdHVyZUR1cGxleCA9IGlzRHVwbGV4OwogICAgICAgICAgICAgICAgc3RyaW5nIGNhcHR1cmVQYXBlciA9IHBhcGVyU2l6ZTsKCiAgICAgICAgICAgICAgICBUaHJlYWRQb29sLlF1ZXVlVXNlcldvcmtJdGVtKGRlbGVnYXRlCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgYm9vbCBvayA9IGZhbHNlOwogICAgICAgICAgICAgICAgICAgIHN0cmluZyBwcmludEVycm9yID0gIiI7CiAgICAgICAgICAgICAgICAgICAgdHJ5CiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICBzdHJpbmcgZGxVcmwgPSBDb25maWcuc2VydmVyVXJsLlRyaW1FbmQoJy8nKSArICIvYXBpL211ZHJvbi9hZ2VudC9qb2JzLyIgKyBVcmkuRXNjYXBlRGF0YVN0cmluZyhjYXB0dXJlT3JkZXJJZCkgKyAiL2ZpbGU/ZGV2aWNlSWQ9IiArIFVyaS5Fc2NhcGVEYXRhU3RyaW5nKENvbmZpZy5kZXZpY2VJZCk7CiAgICAgICAgICAgICAgICAgICAgICAgIE11ZHJvbkFwaS5Eb3dubG9hZEZpbGUoZGxVcmwsIGNhcHR1cmVUZW1wRmlsZSwgQ29uZmlnLmRldmljZUlkLCBDb25maWcuZGV2aWNlVG9rZW4pOwogICAgICAgICAgICAgICAgICAgICAgICBsb2NrIChwcmludExvY2spCiAgICAgICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgICAgIFByaW50ZXJIZWxwZXIuUHJpbnRGaWxlKGNhcHR1cmVUZW1wRmlsZSwgY2FwdHVyZVByaW50ZXIsIGNhcHR1cmVDb3BpZXMsIGNhcHR1cmVDb2xvciwgY2FwdHVyZUR1cGxleCwgY2FwdHVyZVBhcGVyLCBjYXB0dXJlUGFnZXMpOwogICAgICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICAgICAgICAgIG9rID0gdHJ1ZTsKICAgICAgICAgICAgICAgICAgICAgICAgc3RyaW5nIHRpcE1zZyA9IGNhcHR1cmVTYWZlTmFtZSArICIgKCIgKyBjYXB0dXJlQ29waWVzICsgIngpIHNlbnQgdG8gIiArIGNhcHR1cmVQcmludGVyOwogICAgICAgICAgICAgICAgICAgICAgICBpZiAodWlDb250ZXh0ICE9IG51bGwpCiAgICAgICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgICAgIHVpQ29udGV4dC5Qb3N0KGRlbGVnYXRlIHsgdHJ5IHsgdHJheS5TaG93QmFsbG9vblRpcCgyMDAwLCAiTXVkcm9uIFByaW50ZWQiLCB0aXBNc2csIFRvb2xUaXBJY29uLkluZm8pOyB9IGNhdGNoIHsgfSB9LCBudWxsKTsKICAgICAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgICAgICBjYXRjaCAoRXhjZXB0aW9uIGV4KQogICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgcHJpbnRFcnJvciA9IGV4Lk1lc3NhZ2U7CiAgICAgICAgICAgICAgICAgICAgICAgIG9rID0gZmFsc2U7CiAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgICAgIGZpbmFsbHkKICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgIHRyeSB7IGlmIChGaWxlLkV4aXN0cyhjYXB0dXJlVGVtcEZpbGUpKSBGaWxlLkRlbGV0ZShjYXB0dXJlVGVtcEZpbGUpOyB9IGNhdGNoIHsgfQogICAgICAgICAgICAgICAgICAgIH0KCiAgICAgICAgICAgICAgICAgICAgdHJ5CiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICBEaWN0aW9uYXJ5PHN0cmluZywgb2JqZWN0PiBkb25lUGF5bG9hZCA9IG5ldyBEaWN0aW9uYXJ5PHN0cmluZywgb2JqZWN0PigpOwogICAgICAgICAgICAgICAgICAgICAgICBkb25lUGF5bG9hZFsib2siXSA9IG9rOwogICAgICAgICAgICAgICAgICAgICAgICBkb25lUGF5bG9hZFsicHJpbnRlck5hbWUiXSA9IGNhcHR1cmVQcmludGVyOwogICAgICAgICAgICAgICAgICAgICAgICBpZiAoIW9rKSBkb25lUGF5bG9hZFsiZXJyb3IiXSA9IHByaW50RXJyb3I7CiAgICAgICAgICAgICAgICAgICAgICAgIHN0cmluZyBjb21wbGV0ZUVycjsKICAgICAgICAgICAgICAgICAgICAgICAgTXVkcm9uQXBpLlBvc3RKc29uKAogICAgICAgICAgICAgICAgICAgICAgICAgICAgQ29uZmlnLnNlcnZlclVybC5UcmltRW5kKCcvJykgKyAiL2FwaS9tdWRyb24vYWdlbnQvam9icy8iICsgVXJpLkVzY2FwZURhdGFTdHJpbmcoY2FwdHVyZU9yZGVySWQpICsgIi9jb21wbGV0ZSIsCiAgICAgICAgICAgICAgICAgICAgICAgICAgICBkb25lUGF5bG9hZCwKICAgICAgICAgICAgICAgICAgICAgICAgICAgIENvbmZpZy5kZXZpY2VJZCwKICAgICAgICAgICAgICAgICAgICAgICAgICAgIENvbmZpZy5kZXZpY2VUb2tlbiwKICAgICAgICAgICAgICAgICAgICAgICAgICAgIG91dCBjb21wbGV0ZUVycgogICAgICAgICAgICAgICAgICAgICAgICApOwogICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgICAgICBmaW5hbGx5CiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICBsb2NrIChhY3RpdmVPcmRlcklkcykKICAgICAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICAgICAgYWN0aXZlT3JkZXJJZHMuUmVtb3ZlKGNhcHR1cmVPcmRlcklkKTsKICAgICAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIH0pOwogICAgICAgICAgICB9CiAgICAgICAgICAgIHJldHVybiBkaXNwYXRjaGVkQW55OwogICAgICAgIH0KCiAgICAgICAgcHJpdmF0ZSBzdGF0aWMgc3RyaW5nIEdldFN0cmluZyhEaWN0aW9uYXJ5PHN0cmluZywgb2JqZWN0PiBkLCBzdHJpbmcga2V5KQogICAgICAgIHsKICAgICAgICAgICAgaWYgKGQuQ29udGFpbnNLZXkoa2V5KSAmJiBkW2tleV0gIT0gbnVsbCkgcmV0dXJuIENvbnZlcnQuVG9TdHJpbmcoZFtrZXldKTsKICAgICAgICAgICAgcmV0dXJuICIiOwogICAgICAgIH0KCiAgICAgICAgcHJpdmF0ZSBzdGF0aWMgaW50IEdldEludChEaWN0aW9uYXJ5PHN0cmluZywgb2JqZWN0PiBkLCBzdHJpbmcga2V5LCBpbnQgZmFsbGJhY2spCiAgICAgICAgewogICAgICAgICAgICBpZiAoIWQuQ29udGFpbnNLZXkoa2V5KSB8fCBkW2tleV0gPT0gbnVsbCkgcmV0dXJuIGZhbGxiYWNrOwogICAgICAgICAgICBpbnQgdjsKICAgICAgICAgICAgaWYgKGludC5UcnlQYXJzZShDb252ZXJ0LlRvU3RyaW5nKGRba2V5XSksIG91dCB2KSkgcmV0dXJuIHY7CiAgICAgICAgICAgIHJldHVybiBmYWxsYmFjazsKICAgICAgICB9CgogICAgICAgIHByaXZhdGUgdm9pZCBFeGl0QWdlbnQoKQogICAgICAgIHsKICAgICAgICAgICAgc3RvcFJlcXVlc3RlZCA9IHRydWU7CiAgICAgICAgICAgIHRyYXkuVmlzaWJsZSA9IGZhbHNlOwogICAgICAgICAgICBBcHBsaWNhdGlvbi5FeGl0KCk7CiAgICAgICAgfQogICAgfQoKICAgIGludGVybmFsIHN0YXRpYyBjbGFzcyBQcm9ncmFtCiAgICB7CiAgICAgICAgcHJpdmF0ZSBzdGF0aWMgTXV0ZXggYXBwTXV0ZXg7CgogICAgICAgIFtTVEFUaHJlYWRdCiAgICAgICAgcHJpdmF0ZSBzdGF0aWMgdm9pZCBNYWluKHN0cmluZ1tdIGFyZ3MpCiAgICAgICAgewogICAgICAgICAgICBBcHBsaWNhdGlvbi5FbmFibGVWaXN1YWxTdHlsZXMoKTsKICAgICAgICAgICAgQXBwbGljYXRpb24uU2V0Q29tcGF0aWJsZVRleHRSZW5kZXJpbmdEZWZhdWx0KGZhbHNlKTsKCiAgICAgICAgICAgIGJvb2wgaXNVbmluc3RhbGwgPSBmYWxzZTsKICAgICAgICAgICAgYm9vbCBpc1NpbGVudCA9IGZhbHNlOwogICAgICAgICAgICBpZiAoYXJncyAhPSBudWxsKQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBmb3JlYWNoIChzdHJpbmcgYSBpbiBhcmdzKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIGlmIChzdHJpbmcuRXF1YWxzKGEsICItLXVuaW5zdGFsbCIsIFN0cmluZ0NvbXBhcmlzb24uT3JkaW5hbElnbm9yZUNhc2UpKSBpc1VuaW5zdGFsbCA9IHRydWU7CiAgICAgICAgICAgICAgICAgICAgaWYgKHN0cmluZy5FcXVhbHMoYSwgIi0tc2lsZW50IiwgU3RyaW5nQ29tcGFyaXNvbi5PcmRpbmFsSWdub3JlQ2FzZSkpIGlzU2lsZW50ID0gdHJ1ZTsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgfQoKICAgICAgICAgICAgaWYgKGlzVW5pbnN0YWxsKQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBEaWFsb2dSZXN1bHQgcmVzID0gTWVzc2FnZUJveC5TaG93KAogICAgICAgICAgICAgICAgICAgICJSZW1vdmUgTXVkcm9uIFByaW50IEFnZW50IGZyb20gRGVza3RvcCwgU3RhcnQgTWVudSwgYW5kIFRhc2sgTWFuYWdlciBTdGFydHVwPyIsCiAgICAgICAgICAgICAgICAgICAgIlVuaW5zdGFsbCBNdWRyb24gUHJpbnQgQWdlbnQiLAogICAgICAgICAgICAgICAgICAgIE1lc3NhZ2VCb3hCdXR0b25zLlllc05vLAogICAgICAgICAgICAgICAgICAgIE1lc3NhZ2VCb3hJY29uLlF1ZXN0aW9uCiAgICAgICAgICAgICAgICApOwogICAgICAgICAgICAgICAgaWYgKHJlcyA9PSBEaWFsb2dSZXN1bHQuWWVzKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIFN5c3RlbUludGVncmF0aW9uLlJlbW92ZVBlcm1hbmVudEluc3RhbGwoKTsKICAgICAgICAgICAgICAgICAgICBNZXNzYWdlQm94LlNob3coIk11ZHJvbiBQcmludCBBZ2VudCBhdXRvLXN0YXJ0ICYgc2hvcnRjdXRzIHJlbW92ZWQuIiwgIk11ZHJvbiBQcmludCBBZ2VudCIsIE1lc3NhZ2VCb3hCdXR0b25zLk9LLCBNZXNzYWdlQm94SWNvbi5JbmZvcm1hdGlvbik7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICByZXR1cm47CiAgICAgICAgICAgIH0KCiAgICAgICAgICAgIGJvb2wgY3JlYXRlZE5ldyA9IGZhbHNlOwogICAgICAgICAgICBhcHBNdXRleCA9IG5ldyBNdXRleCh0cnVlLCBAIkdsb2JhbFxOZXh0U3R1ZGlvTXVkcm9uQWdlbnRFeGVNdXRleCIsIG91dCBjcmVhdGVkTmV3KTsKICAgICAgICAgICAgaWYgKCFjcmVhdGVkTmV3KQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBpZiAoIWlzU2lsZW50KQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIE1lc3NhZ2VCb3guU2hvdygKICAgICAgICAgICAgICAgICAgICAgICAgIk11ZHJvbiBQcmludCBBZ2VudCBpcyBhbHJlYWR5IHJ1bm5pbmcgaW4gdGhlIHN5c3RlbSB0cmF5IChib3R0b20tcmlnaHQgbmVhciBjbG9jaykuIiwKICAgICAgICAgICAgICAgICAgICAgICAgIk11ZHJvbiBQcmludCBBZ2VudCIsCiAgICAgICAgICAgICAgICAgICAgICAgIE1lc3NhZ2VCb3hCdXR0b25zLk9LLAogICAgICAgICAgICAgICAgICAgICAgICBNZXNzYWdlQm94SWNvbi5JbmZvcm1hdGlvbgogICAgICAgICAgICAgICAgICAgICk7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICByZXR1cm47CiAgICAgICAgICAgIH0KCiAgICAgICAgICAgIHRyeQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBBcHBsaWNhdGlvbi5SdW4obmV3IEFnZW50Q29udGV4dChpc1NpbGVudCkpOwogICAgICAgICAgICB9CiAgICAgICAgICAgIGZpbmFsbHkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgdHJ5IHsgaWYgKGFwcE11dGV4ICE9IG51bGwpIGFwcE11dGV4LlJlbGVhc2VNdXRleCgpOyB9IGNhdGNoIHsgfQogICAgICAgICAgICB9CiAgICAgICAgfQogICAgfQp9Cg==";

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

    // 7. GET /api/mudron/agent/jobs (fast hot path)
    if (method === 'GET' && subPath === 'agent/jobs') {
      const dev = await verifyDevice(req);
      if (!dev) {
        res.status(401).json({ error: 'Unauthorized device token.' });
        return;
      }
      const [shop, orders] = await Promise.all([
        ensureDefaultShop(),
        fsQueryEq<OrderDoc>('mudron_orders', 'shopSlug', dev.shopSlug, '', 25),
      ]);
      const enabledPrinters = (dev.printers || []).filter(
        (p) => p.enabled && p.status !== 'offline' && !isVirtualPrinterName(p.name)
      );
      const jobs = orders.filter((o) => {
        if (o.fileDeleted) return false;
        if (o.status === 'printing' && o.assignedDeviceId === dev.id) return true;
        if (shop.autoPrint && o.status === 'pending' && enabledPrinters.length > 0) {
          return true;
        }
        return false;
      });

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

      res.status(200).json({ jobs: claimed });
      return;
    }

    // 8. GET /api/mudron/agent/jobs/:id/file (parallel meta + chunk read)
    if (method === 'GET' && parts[0] === 'agent' && parts[1] === 'jobs' && parts[2] && parts[3] === 'file') {
      const dev = await verifyDevice(req);
      if (!dev) {
        res.status(401).json({ error: 'Unauthorized device token.' });
        return;
      }
      const orderId = sanitizeId(parts[2], 'ord');
      const [order, buf] = await Promise.all([
        fsGet<OrderDoc>(`mudron_orders/${orderId}`),
        readOrderFileBuffer(orderId),
      ]);
      if (!order || order.fileDeleted) {
        res.status(404).json({ error: 'Order file unavailable or already deleted.' });
        return;
      }
      if (!buf) {
        res.status(404).json({ error: 'Order file chunks not found.' });
        return;
      }
      sendBinary(buf, order.mimeType || 'application/octet-stream', `attachment; filename="${order.fileName.replace(/["\r\n]/g, '')}"`);
      return;
    }

    // 9. POST /api/mudron/agent/jobs/:id/complete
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
        const patch: Record<string, unknown> = { status: 'completed', completedAt: Date.now() };
        const fields = ['status', 'completedAt'];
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
        await fsPatch(
          `mudron_orders/${orderId}`,
          { status: 'pending', notes: String(body.error || 'Printer error').slice(0, 480) },
          ['status', 'notes']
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

      // Upload chunks & look up online printers IN PARALLEL for ultra-fast auto-print handoff!
      const [fileChunkCount, devicesRaw] = await Promise.all([
        saveOrderFileChunks(orderId, fileBuf),
        shop.autoPrint
          ? fsQueryEq<DeviceDoc>('mudron_devices', 'shopSlug', shop.shopSlug, '', 25)
          : Promise.resolve([] as DeviceDoc[]),
      ]);

      if (shop.autoPrint) {
        const onlineDevices = devicesRaw.filter((d) => now - Number(d.lastSeenAt || 0) <= DEVICE_ONLINE_WINDOW_MS);
        for (const dev of onlineDevices) {
          const enabled = (dev.printers || []).filter(
            (p) => p.enabled && p.status !== 'offline' && !isVirtualPrinterName(p.name)
          );
          if (enabled.length === 0) continue;
          const match = enabled.find((p) => (colorMode === 'color' ? p.type !== 'bw' : true)) || enabled[0];
          if (match) {
            initialStatus = 'printing';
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
      sendBinary(buf, order.mimeType || 'application/octet-stream', `inline; filename="${order.fileName.replace(/["\r\n]/g, '')}"`);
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
          if (body.status === 'completed') {
            patch.completedAt = Date.now();
            fields.push('completedAt');
            if (shop.autoDeleteAfterPrint && !order.fileDeleted) {
              await deleteOrderFileChunks(orderId);
              patch.fileDeleted = true;
              fields.push('fileDeleted');
            }
          } else if (body.status === 'cancelled' && !order.fileDeleted) {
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
