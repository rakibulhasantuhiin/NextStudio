import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const AGENT_VERSION = 'v1.4.0';
const DEFAULT_SHOP_SLUG = 'tawakkul-corner';
const DEVICE_ONLINE_WINDOW_MS = 30_000;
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

async function ensureDefaultShop(): Promise<ShopDoc> {
  const existing = await fsGet<ShopDoc>(`mudron_shops/${DEFAULT_SHOP_SLUG}`);
  if (existing) return existing;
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
  for (let i = 0; i < count; i++) {
    const slice = b64.slice(i * MAX_CHUNK_CHARS, (i + 1) * MAX_CHUNK_CHARS);
    await fsCreate(`mudron_order_files/${orderId}/chunks/c${i}`, {
      orderId,
      index: i,
      data: slice,
      createdAt: Date.now(),
    });
  }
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
  const dev = await fsGet<DeviceDoc>(`mudron_devices/${deviceId}`);
  if (!dev || dev.tokenHash !== sha256(token)) return null;
  return dev;
}

const MUDRON_AGENT_CS_BASE64 =
  "dXNpbmcgU3lzdGVtOwp1c2luZyBTeXN0ZW0uQ29sbGVjdGlvbnMuR2VuZXJpYzsKdXNpbmcgU3lzdGVtLkRpYWdub3N0aWNzOwp1" +
  "c2luZyBTeXN0ZW0uRHJhd2luZzsKdXNpbmcgU3lzdGVtLkRyYXdpbmcuRHJhd2luZzJEOwp1c2luZyBTeXN0ZW0uRHJhd2luZy5J" +
  "bWFnaW5nOwp1c2luZyBTeXN0ZW0uRHJhd2luZy5QcmludGluZzsKdXNpbmcgU3lzdGVtLklPOwp1c2luZyBTeXN0ZW0uTmV0Owp1" +
  "c2luZyBTeXN0ZW0uUmVmbGVjdGlvbjsKdXNpbmcgU3lzdGVtLlJ1bnRpbWUuSW50ZXJvcFNlcnZpY2VzOwp1c2luZyBTeXN0ZW0u" +
  "VGV4dDsKdXNpbmcgU3lzdGVtLlRocmVhZGluZzsKdXNpbmcgU3lzdGVtLldlYi5TY3JpcHQuU2VyaWFsaXphdGlvbjsKdXNpbmcg" +
  "U3lzdGVtLldpbmRvd3MuRm9ybXM7CnVzaW5nIE1pY3Jvc29mdC5XaW4zMjsKClthc3NlbWJseTogQXNzZW1ibHlUaXRsZSgiTXVk" +
  "cm9uIFByaW50IEFnZW50IildClthc3NlbWJseTogQXNzZW1ibHlEZXNjcmlwdGlvbigiTmV4dFN0dWRpbyBNdWRyb24gQmFja2dy" +
  "b3VuZCBQcmludCBBZ2VudCIpXQpbYXNzZW1ibHk6IEFzc2VtYmx5Q29tcGFueSgiTmV4dFN0dWRpbyIpXQpbYXNzZW1ibHk6IEFz" +
  "c2VtYmx5UHJvZHVjdCgiTXVkcm9uIFByaW50IEFnZW50IildClthc3NlbWJseTogQXNzZW1ibHlWZXJzaW9uKCIyLjAuMC4wIild" +
  "Clthc3NlbWJseTogQXNzZW1ibHlGaWxlVmVyc2lvbigiMi4wLjAuMCIpXQoKbmFtZXNwYWNlIE5leHRTdHVkaW9NdWRyb25BZ2Vu" +
  "dAp7CiAgICBwdWJsaWMgY2xhc3MgQWdlbnRDb25maWcKICAgIHsKICAgICAgICBwdWJsaWMgc3RyaW5nIHNlcnZlclVybDsKICAg" +
  "ICAgICBwdWJsaWMgc3RyaW5nIHBhaXJpbmdDb2RlOwogICAgICAgIHB1YmxpYyBzdHJpbmcgZGV2aWNlSWQ7CiAgICAgICAgcHVi" +
  "bGljIHN0cmluZyBkZXZpY2VUb2tlbjsKICAgICAgICBwdWJsaWMgc3RyaW5nIHNob3BOYW1lOwogICAgICAgIHB1YmxpYyBzdHJp" +
  "bmcgYWdlbnRWZXJzaW9uOwogICAgICAgIHB1YmxpYyBib29sIGF1dG9QcmludFBhdXNlZDsKCiAgICAgICAgcHVibGljIEFnZW50" +
  "Q29uZmlnKCkKICAgICAgICB7CiAgICAgICAgICAgIHNlcnZlclVybCA9ICJodHRwczovL25leHRzdHVkaW8tYWxwaGEudmVyY2Vs" +
  "LmFwcCI7CiAgICAgICAgICAgIHBhaXJpbmdDb2RlID0gIiI7CiAgICAgICAgICAgIGRldmljZUlkID0gIiI7CiAgICAgICAgICAg" +
  "IGRldmljZVRva2VuID0gIiI7CiAgICAgICAgICAgIHNob3BOYW1lID0gIk11ZHJvbiBTaG9wIjsKICAgICAgICAgICAgYWdlbnRW" +
  "ZXJzaW9uID0gIjIuMCI7CiAgICAgICAgICAgIGF1dG9QcmludFBhdXNlZCA9IGZhbHNlOwogICAgICAgIH0KICAgIH0KCiAgICBw" +
  "dWJsaWMgY2xhc3MgUHJpbnRlckVudHJ5CiAgICB7CiAgICAgICAgcHVibGljIHN0cmluZyBpZDsKICAgICAgICBwdWJsaWMgc3Ry" +
  "aW5nIG5hbWU7CiAgICAgICAgcHVibGljIHN0cmluZyBzdGF0dXM7CiAgICAgICAgcHVibGljIHN0cmluZyB0eXBlOwogICAgICAg" +
  "IHB1YmxpYyBzdHJpbmdbXSBwYXBlclNpemVzOwogICAgICAgIHB1YmxpYyBzdHJpbmdbXSBkdXBsZXhTaXplczsKICAgICAgICBw" +
  "dWJsaWMgYm9vbCBpc0RlZmF1bHQ7CiAgICB9CgogICAgaW50ZXJuYWwgc3RhdGljIGNsYXNzIFdpblNwb29sCiAgICB7CiAgICAg" +
  "ICAgW0RsbEltcG9ydCgid2luc3Bvb2wuZHJ2IiwgQ2hhclNldCA9IENoYXJTZXQuQXV0bywgU2V0TGFzdEVycm9yID0gdHJ1ZSld" +
  "CiAgICAgICAgcHJpdmF0ZSBzdGF0aWMgZXh0ZXJuIGJvb2wgT3BlblByaW50ZXIoc3RyaW5nIHBQcmludGVyTmFtZSwgb3V0IElu" +
  "dFB0ciBwaFByaW50ZXIsIEludFB0ciBwRGVmYXVsdCk7CgogICAgICAgIFtEbGxJbXBvcnQoIndpbnNwb29sLmRydiIsIFNldExh" +
  "c3RFcnJvciA9IHRydWUpXQogICAgICAgIHByaXZhdGUgc3RhdGljIGV4dGVybiBib29sIENsb3NlUHJpbnRlcihJbnRQdHIgaFBy" +
  "aW50ZXIpOwoKICAgICAgICBbRGxsSW1wb3J0KCJ3aW5zcG9vbC5kcnYiLCBDaGFyU2V0ID0gQ2hhclNldC5BdXRvLCBTZXRMYXN0" +
  "RXJyb3IgPSB0cnVlKV0KICAgICAgICBwcml2YXRlIHN0YXRpYyBleHRlcm4gYm9vbCBHZXRQcmludGVyKEludFB0ciBoUHJpbnRl" +
  "ciwgaW50IExldmVsLCBJbnRQdHIgcFByaW50ZXIsIGludCBjYkJ1Ziwgb3V0IGludCBwY2JOZWVkZWQpOwoKICAgICAgICBwdWJs" +
  "aWMgc3RhdGljIHN0cmluZyBHZXRQcmludGVyU3RhdHVzU3RyaW5nKHN0cmluZyBwcmludGVyTmFtZSkKICAgICAgICB7CiAgICAg" +
  "ICAgICAgIEludFB0ciBoUHJpbnRlciA9IEludFB0ci5aZXJvOwogICAgICAgICAgICBJbnRQdHIgYnVmZmVyID0gSW50UHRyLlpl" +
  "cm87CiAgICAgICAgICAgIHRyeQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBpZiAoIU9wZW5QcmludGVyKHByaW50ZXJO" +
  "YW1lLCBvdXQgaFByaW50ZXIsIEludFB0ci5aZXJvKSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICByZXR1" +
  "cm4gInJlYWR5IjsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIGludCBuZWVkZWQgPSAwOwogICAgICAgICAgICAg" +
  "ICAgR2V0UHJpbnRlcihoUHJpbnRlciwgNiwgSW50UHRyLlplcm8sIDAsIG91dCBuZWVkZWQpOwogICAgICAgICAgICAgICAgaWYg" +
  "KG5lZWRlZCA8PSAwKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIHJldHVybiAicmVhZHkiOwogICAgICAg" +
  "ICAgICAgICAgfQogICAgICAgICAgICAgICAgYnVmZmVyID0gTWFyc2hhbC5BbGxvY0hHbG9iYWwobmVlZGVkKTsKICAgICAgICAg" +
  "ICAgICAgIGlmIChHZXRQcmludGVyKGhQcmludGVyLCA2LCBidWZmZXIsIG5lZWRlZCwgb3V0IG5lZWRlZCkpCiAgICAgICAgICAg" +
  "ICAgICB7CiAgICAgICAgICAgICAgICAgICAgaW50IHN0YXR1c0ZsYWdzID0gTWFyc2hhbC5SZWFkSW50MzIoYnVmZmVyKTsKICAg" +
  "ICAgICAgICAgICAgICAgICAvLyBQUklOVEVSX1NUQVRVU19PRkZMSU5FICgweDgwKSB8IEVSUk9SICgweDAyKSB8IE5PVF9BVkFJ" +
  "TEFCTEUgKDB4MTAwMCkgfCBVU0VSX0lOVEVSVkVOVElPTiAoMHgxMDAwMDApCiAgICAgICAgICAgICAgICAgICAgaWYgKChzdGF0" +
  "dXNGbGFncyAmIDB4MDAwMDAwODApICE9IDAgfHwKICAgICAgICAgICAgICAgICAgICAgICAgKHN0YXR1c0ZsYWdzICYgMHgwMDAw" +
  "MDAwMikgIT0gMCB8fAogICAgICAgICAgICAgICAgICAgICAgICAoc3RhdHVzRmxhZ3MgJiAweDAwMDAxMDAwKSAhPSAwKQogICAg" +
  "ICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgcmV0dXJuICJvZmZsaW5lIjsKICAgICAgICAgICAgICAg" +
  "ICAgICB9CiAgICAgICAgICAgICAgICAgICAgLy8gUFJJTlRFUl9TVEFUVVNfUFJJTlRJTkcgKDB4NDAwKSB8IFBST0NFU1NJTkcg" +
  "KDB4NDAwMCkgfCBCVVNZICgweDIwMCkKICAgICAgICAgICAgICAgICAgICBpZiAoKHN0YXR1c0ZsYWdzICYgMHgwMDAwMDQwMCkg" +
  "IT0gMCB8fAogICAgICAgICAgICAgICAgICAgICAgICAoc3RhdHVzRmxhZ3MgJiAweDAwMDA0MDAwKSAhPSAwIHx8CiAgICAgICAg" +
  "ICAgICAgICAgICAgICAgIChzdGF0dXNGbGFncyAmIDB4MDAwMDAyMDApICE9IDApCiAgICAgICAgICAgICAgICAgICAgewogICAg" +
  "ICAgICAgICAgICAgICAgICAgICByZXR1cm4gImJ1c3kiOwogICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIH0K" +
  "ICAgICAgICAgICAgfQogICAgICAgICAgICBjYXRjaAogICAgICAgICAgICB7CiAgICAgICAgICAgIH0KICAgICAgICAgICAgZmlu" +
  "YWxseQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBpZiAoYnVmZmVyICE9IEludFB0ci5aZXJvKSBNYXJzaGFsLkZyZWVI" +
  "R2xvYmFsKGJ1ZmZlcik7CiAgICAgICAgICAgICAgICBpZiAoaFByaW50ZXIgIT0gSW50UHRyLlplcm8pIENsb3NlUHJpbnRlciho" +
  "UHJpbnRlcik7CiAgICAgICAgICAgIH0KICAgICAgICAgICAgcmV0dXJuICJyZWFkeSI7CiAgICAgICAgfQogICAgfQoKICAgIGlu" +
  "dGVybmFsIHN0YXRpYyBjbGFzcyBJY29uSGVscGVyCiAgICB7CiAgICAgICAgcHVibGljIHN0YXRpYyBCaXRtYXAgRHJhd1ByaW50" +
  "ZXJCaXRtYXAoaW50IHNpemUsIGJvb2wgd2l0aERvdCwgYm9vbCBpc09ubGluZSkKICAgICAgICB7CiAgICAgICAgICAgIEJpdG1h" +
  "cCBibXAgPSBuZXcgQml0bWFwKHNpemUsIHNpemUsIFBpeGVsRm9ybWF0LkZvcm1hdDMyYnBwQXJnYik7CiAgICAgICAgICAgIHVz" +
  "aW5nIChHcmFwaGljcyBnID0gR3JhcGhpY3MuRnJvbUltYWdlKGJtcCkpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGcu" +
  "U21vb3RoaW5nTW9kZSA9IFNtb290aGluZ01vZGUuQW50aUFsaWFzOwogICAgICAgICAgICAgICAgZy5DbGVhcihDb2xvci5UcmFu" +
  "c3BhcmVudCk7CgogICAgICAgICAgICAgICAgZmxvYXQgcyA9IHNpemUgLyA2NGY7CgogICAgICAgICAgICAgICAgLy8gU29mdCBz" +
  "aGFkb3cgdW5kZXIgcHJpbnRlcgogICAgICAgICAgICAgICAgdXNpbmcgKFNvbGlkQnJ1c2ggc2hhZG93ID0gbmV3IFNvbGlkQnJ1" +
  "c2goQ29sb3IuRnJvbUFyZ2IoNDUsIDE1LCAyMywgNDIpKSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBn" +
  "LkZpbGxFbGxpcHNlKHNoYWRvdywgOCAqIHMsIDUwICogcywgNDggKiBzLCA4ICogcyk7CiAgICAgICAgICAgICAgICB9CgogICAg" +
  "ICAgICAgICAgICAgLy8gQmFjayBwYXBlciBzaGVldAogICAgICAgICAgICAgICAgdXNpbmcgKFNvbGlkQnJ1c2ggcGFwZXJCYWNr" +
  "ID0gbmV3IFNvbGlkQnJ1c2goQ29sb3IuRnJvbUFyZ2IoMjQ4LCAyNTAsIDI1MikpKQogICAgICAgICAgICAgICAgdXNpbmcgKFBl" +
  "biBwYXBlclBlbiA9IG5ldyBQZW4oQ29sb3IuRnJvbUFyZ2IoMTQ4LCAxNjMsIDE4NCksIE1hdGguTWF4KDFmLCAxLjVmICogcykp" +
  "KQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIFJlY3RhbmdsZUYgdG9wUGFwZXIgPSBuZXcgUmVjdGFuZ2xl" +
  "RigxOCAqIHMsIDggKiBzLCAyOCAqIHMsIDE4ICogcyk7CiAgICAgICAgICAgICAgICAgICAgZy5GaWxsUmVjdGFuZ2xlKHBhcGVy" +
  "QmFjaywgdG9wUGFwZXIpOwogICAgICAgICAgICAgICAgICAgIGcuRHJhd1JlY3RhbmdsZShwYXBlclBlbiwgdG9wUGFwZXIuWCwg" +
  "dG9wUGFwZXIuWSwgdG9wUGFwZXIuV2lkdGgsIHRvcFBhcGVyLkhlaWdodCk7CiAgICAgICAgICAgICAgICB9CgogICAgICAgICAg" +
  "ICAgICAgLy8gUHJpbnRlciBib2R5IChkYXJrIHNsYXRlIC8gYmx1ZSBhY2NlbnQpCiAgICAgICAgICAgICAgICB1c2luZyAoTGlu" +
  "ZWFyR3JhZGllbnRCcnVzaCBib2R5QnJ1c2ggPSBuZXcgTGluZWFyR3JhZGllbnRCcnVzaCgKICAgICAgICAgICAgICAgICAgICBu" +
  "ZXcgUG9pbnRGKDAsIDIwICogcyksCiAgICAgICAgICAgICAgICAgICAgbmV3IFBvaW50RigwLCA0OCAqIHMpLAogICAgICAgICAg" +
  "ICAgICAgICAgIENvbG9yLkZyb21BcmdiKDUxLCA2NSwgODUpLAogICAgICAgICAgICAgICAgICAgIENvbG9yLkZyb21BcmdiKDE1" +
  "LCAyMywgNDIpKSkKICAgICAgICAgICAgICAgIHVzaW5nIChQZW4gYm9keUJvcmRlciA9IG5ldyBQZW4oQ29sb3IuRnJvbUFyZ2Io" +
  "MTUsIDIzLCA0MiksIE1hdGguTWF4KDFmLCAxLjVmICogcykpKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAg" +
  "IEdyYXBoaWNzUGF0aCBib2R5ID0gUm91bmRlZFJlY3QobmV3IFJlY3RhbmdsZUYoOCAqIHMsIDIyICogcywgNDggKiBzLCAyNCAq" +
  "IHMpLCA2ICogcyk7CiAgICAgICAgICAgICAgICAgICAgZy5GaWxsUGF0aChib2R5QnJ1c2gsIGJvZHkpOwogICAgICAgICAgICAg" +
  "ICAgICAgIGcuRHJhd1BhdGgoYm9keUJvcmRlciwgYm9keSk7CiAgICAgICAgICAgICAgICB9CgogICAgICAgICAgICAgICAgLy8g" +
  "Qmx1ZSB0b3Agc3RyaXAKICAgICAgICAgICAgICAgIHVzaW5nIChTb2xpZEJydXNoIGFjY2VudCA9IG5ldyBTb2xpZEJydXNoKENv" +
  "bG9yLkZyb21BcmdiKDM3LCA5OSwgMjM1KSkpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgR3JhcGhpY3NQ" +
  "YXRoIHN0cmlwID0gUm91bmRlZFJlY3QobmV3IFJlY3RhbmdsZUYoMTIgKiBzLCAyNCAqIHMsIDQwICogcywgNiAqIHMpLCAzICog" +
  "cyk7CiAgICAgICAgICAgICAgICAgICAgZy5GaWxsUGF0aChhY2NlbnQsIHN0cmlwKTsKICAgICAgICAgICAgICAgIH0KCiAgICAg" +
  "ICAgICAgICAgICAvLyBTdGF0dXMgTEVEIG9uIHByaW50ZXIKICAgICAgICAgICAgICAgIHVzaW5nIChTb2xpZEJydXNoIGxlZCA9" +
  "IG5ldyBTb2xpZEJydXNoKGlzT25saW5lID8gQ29sb3IuRnJvbUFyZ2IoMTYsIDE4NSwgMTI5KSA6IENvbG9yLkZyb21BcmdiKDI0" +
  "NSwgMTU4LCAxMSkpKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIGcuRmlsbEVsbGlwc2UobGVkLCA0NiAq" +
  "IHMsIDMyICogcywgNC41ZiAqIHMsIDQuNWYgKiBzKTsKICAgICAgICAgICAgICAgIH0KCiAgICAgICAgICAgICAgICAvLyBQYXBl" +
  "ciBvdXRwdXQgc2xvdAogICAgICAgICAgICAgICAgdXNpbmcgKFNvbGlkQnJ1c2ggc2xvdCA9IG5ldyBTb2xpZEJydXNoKENvbG9y" +
  "LkZyb21BcmdiKDIsIDYsIDIzKSkpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgZy5GaWxsUmVjdGFuZ2xl" +
  "KHNsb3QsIDE2ICogcywgMzggKiBzLCAzMiAqIHMsIDUgKiBzKTsKICAgICAgICAgICAgICAgIH0KCiAgICAgICAgICAgICAgICAv" +
  "LyBQcmludGVkIHBhcGVyIHNoZWV0IGNvbWluZyBvdXQKICAgICAgICAgICAgICAgIHVzaW5nIChTb2xpZEJydXNoIHBhcGVyT3V0" +
  "ID0gbmV3IFNvbGlkQnJ1c2goQ29sb3IuV2hpdGUpKQogICAgICAgICAgICAgICAgdXNpbmcgKFBlbiBvdXRQZW4gPSBuZXcgUGVu" +
  "KENvbG9yLkZyb21BcmdiKDEwMCwgMTE2LCAxMzkpLCBNYXRoLk1heCgxZiwgMS40ZiAqIHMpKSkKICAgICAgICAgICAgICAgIHVz" +
  "aW5nIChTb2xpZEJydXNoIGxpbmVCcnVzaCA9IG5ldyBTb2xpZEJydXNoKENvbG9yLkZyb21BcmdiKDM3LCA5OSwgMjM1KSkpCiAg" +
  "ICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgUmVjdGFuZ2xlRiBvdXRSZWN0ID0gbmV3IFJlY3RhbmdsZUYoMTkg" +
  "KiBzLCA0MCAqIHMsIDI2ICogcywgMTYgKiBzKTsKICAgICAgICAgICAgICAgICAgICBnLkZpbGxSZWN0YW5nbGUocGFwZXJPdXQs" +
  "IG91dFJlY3QpOwogICAgICAgICAgICAgICAgICAgIGcuRHJhd1JlY3RhbmdsZShvdXRQZW4sIG91dFJlY3QuWCwgb3V0UmVjdC5Z" +
  "LCBvdXRSZWN0LldpZHRoLCBvdXRSZWN0LkhlaWdodCk7CiAgICAgICAgICAgICAgICAgICAgZy5GaWxsUmVjdGFuZ2xlKGxpbmVC" +
  "cnVzaCwgMjMgKiBzLCA0NCAqIHMsIDE4ICogcywgMi4yZiAqIHMpOwogICAgICAgICAgICAgICAgICAgIGcuRmlsbFJlY3Rhbmds" +
  "ZShuZXcgU29saWRCcnVzaChDb2xvci5Gcm9tQXJnYigxNDgsIDE2MywgMTg0KSksIDIzICogcywgNDkgKiBzLCAxMyAqIHMsIDJm" +
  "ICogcyk7CiAgICAgICAgICAgICAgICAgICAgZy5GaWxsUmVjdGFuZ2xlKG5ldyBTb2xpZEJydXNoKENvbG9yLkZyb21BcmdiKDIw" +
  "MywgMjEzLCAyMjUpKSwgMjMgKiBzLCA1MyAqIHMsIDE2ICogcywgMS42ZiAqIHMpOwogICAgICAgICAgICAgICAgfQoKICAgICAg" +
  "ICAgICAgICAgIC8vIE9wdGlvbmFsIHRyYXkgc3RhdHVzIGRvdAogICAgICAgICAgICAgICAgaWYgKHdpdGhEb3QpCiAgICAgICAg" +
  "ICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgZmxvYXQgZG90U2l6ZSA9IDIwICogczsKICAgICAgICAgICAgICAgICAgICBm" +
  "bG9hdCBkeCA9IHNpemUgLSBkb3RTaXplIC0gMSAqIHM7CiAgICAgICAgICAgICAgICAgICAgZmxvYXQgZHkgPSBzaXplIC0gZG90" +
  "U2l6ZSAtIDEgKiBzOwogICAgICAgICAgICAgICAgICAgIHVzaW5nIChTb2xpZEJydXNoIHJpbmcgPSBuZXcgU29saWRCcnVzaChD" +
  "b2xvci5XaGl0ZSkpCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICBnLkZpbGxFbGxpcHNlKHJp" +
  "bmcsIGR4IC0gMi41ZiAqIHMsIGR5IC0gMi41ZiAqIHMsIGRvdFNpemUgKyA1ICogcywgZG90U2l6ZSArIDUgKiBzKTsKICAgICAg" +
  "ICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICAgICAgdXNpbmcgKFNvbGlkQnJ1c2ggZG90ID0gbmV3IFNvbGlkQnJ1c2go" +
  "aXNPbmxpbmUgPyBDb2xvci5Gcm9tQXJnYigxNiwgMTg1LCAxMjkpIDogQ29sb3IuRnJvbUFyZ2IoMjQ1LCAxNTgsIDExKSkpCiAg" +
  "ICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICBnLkZpbGxFbGxpcHNlKGRvdCwgZHgsIGR5LCBkb3RT" +
  "aXplLCBkb3RTaXplKTsKICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgIH0KICAgICAg" +
  "ICAgICAgcmV0dXJuIGJtcDsKICAgICAgICB9CgogICAgICAgIHByaXZhdGUgc3RhdGljIEdyYXBoaWNzUGF0aCBSb3VuZGVkUmVj" +
  "dChSZWN0YW5nbGVGIGJvdW5kcywgZmxvYXQgcmFkaXVzKQogICAgICAgIHsKICAgICAgICAgICAgZmxvYXQgZCA9IHJhZGl1cyAq" +
  "IDJmOwogICAgICAgICAgICBHcmFwaGljc1BhdGggcGF0aCA9IG5ldyBHcmFwaGljc1BhdGgoKTsKICAgICAgICAgICAgcGF0aC5B" +
  "ZGRBcmMoYm91bmRzLlgsIGJvdW5kcy5ZLCBkLCBkLCAxODAsIDkwKTsKICAgICAgICAgICAgcGF0aC5BZGRBcmMoYm91bmRzLlJp" +
  "Z2h0IC0gZCwgYm91bmRzLlksIGQsIGQsIDI3MCwgOTApOwogICAgICAgICAgICBwYXRoLkFkZEFyYyhib3VuZHMuUmlnaHQgLSBk" +
  "LCBib3VuZHMuQm90dG9tIC0gZCwgZCwgZCwgMCwgOTApOwogICAgICAgICAgICBwYXRoLkFkZEFyYyhib3VuZHMuWCwgYm91bmRz" +
  "LkJvdHRvbSAtIGQsIGQsIGQsIDkwLCA5MCk7CiAgICAgICAgICAgIHBhdGguQ2xvc2VGaWd1cmUoKTsKICAgICAgICAgICAgcmV0" +
  "dXJuIHBhdGg7CiAgICAgICAgfQoKICAgICAgICBbRGxsSW1wb3J0KCJ1c2VyMzIuZGxsIiwgQ2hhclNldCA9IENoYXJTZXQuQXV0" +
  "byldCiAgICAgICAgcHJpdmF0ZSBzdGF0aWMgZXh0ZXJuIGJvb2wgRGVzdHJveUljb24oSW50UHRyIGhhbmRsZSk7CgogICAgICAg" +
  "IHB1YmxpYyBzdGF0aWMgSWNvbiBDcmVhdGVUcmF5SWNvbihib29sIGlzT25saW5lKQogICAgICAgIHsKICAgICAgICAgICAgdXNp" +
  "bmcgKEJpdG1hcCBibXAgPSBEcmF3UHJpbnRlckJpdG1hcCgzMiwgdHJ1ZSwgaXNPbmxpbmUpKQogICAgICAgICAgICB7CiAgICAg" +
  "ICAgICAgICAgICBJbnRQdHIgaEljb24gPSBibXAuR2V0SGljb24oKTsKICAgICAgICAgICAgICAgIHRyeQogICAgICAgICAgICAg" +
  "ICAgewogICAgICAgICAgICAgICAgICAgIHJldHVybiAoSWNvbilJY29uLkZyb21IYW5kbGUoaEljb24pLkNsb25lKCk7CiAgICAg" +
  "ICAgICAgICAgICB9CiAgICAgICAgICAgICAgICBmaW5hbGx5CiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAg" +
  "RGVzdHJveUljb24oaEljb24pOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICB9CiAgICAgICAgfQoKICAgICAgICBwdWJs" +
  "aWMgc3RhdGljIHZvaWQgU2F2ZUljb0ZpbGUoc3RyaW5nIHBhdGgpCiAgICAgICAgewogICAgICAgICAgICB0cnkKICAgICAgICAg" +
  "ICAgewogICAgICAgICAgICAgICAgaW50W10gc2l6ZXMgPSBuZXcgaW50W10geyA2NCwgMzIgfTsKICAgICAgICAgICAgICAgIExp" +
  "c3Q8Ynl0ZVtdPiBwbmdGcmFtZXMgPSBuZXcgTGlzdDxieXRlW10+KCk7CiAgICAgICAgICAgICAgICBmb3JlYWNoIChpbnQgc3og" +
  "aW4gc2l6ZXMpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgdXNpbmcgKEJpdG1hcCBibXAgPSBEcmF3UHJp" +
  "bnRlckJpdG1hcChzeiwgZmFsc2UsIHRydWUpKQogICAgICAgICAgICAgICAgICAgIHVzaW5nIChNZW1vcnlTdHJlYW0gbXMgPSBu" +
  "ZXcgTWVtb3J5U3RyZWFtKCkpCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICBibXAuU2F2ZSht" +
  "cywgSW1hZ2VGb3JtYXQuUG5nKTsKICAgICAgICAgICAgICAgICAgICAgICAgcG5nRnJhbWVzLkFkZChtcy5Ub0FycmF5KCkpOwog" +
  "ICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIH0KCiAgICAgICAgICAgICAgICB1c2luZyAoRmlsZVN0cmVhbSBm" +
  "cyA9IG5ldyBGaWxlU3RyZWFtKHBhdGgsIEZpbGVNb2RlLkNyZWF0ZSwgRmlsZUFjY2Vzcy5Xcml0ZSkpCiAgICAgICAgICAgICAg" +
  "ICB1c2luZyAoQmluYXJ5V3JpdGVyIGJ3ID0gbmV3IEJpbmFyeVdyaXRlcihmcykpCiAgICAgICAgICAgICAgICB7CiAgICAgICAg" +
  "ICAgICAgICAgICAgLy8gSUNPTkRJUiBoZWFkZXIKICAgICAgICAgICAgICAgICAgICBidy5Xcml0ZSgoc2hvcnQpMCk7IC8vIHJl" +
  "c2VydmVkCiAgICAgICAgICAgICAgICAgICAgYncuV3JpdGUoKHNob3J0KTEpOyAvLyB0eXBlID0gSUNPCiAgICAgICAgICAgICAg" +
  "ICAgICAgYncuV3JpdGUoKHNob3J0KXNpemVzLkxlbmd0aCk7CgogICAgICAgICAgICAgICAgICAgIGludCBvZmZzZXQgPSA2ICsg" +
  "KDE2ICogc2l6ZXMuTGVuZ3RoKTsKICAgICAgICAgICAgICAgICAgICBmb3IgKGludCBpID0gMDsgaSA8IHNpemVzLkxlbmd0aDsg" +
  "aSsrKQogICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgaW50IHN6ID0gc2l6ZXNbaV07CiAgICAg" +
  "ICAgICAgICAgICAgICAgICAgIGJ5dGVbXSBkYXRhID0gcG5nRnJhbWVzW2ldOwogICAgICAgICAgICAgICAgICAgICAgICBidy5X" +
  "cml0ZSgoYnl0ZSkoc3ogPj0gMjU2ID8gMCA6IHN6KSk7CiAgICAgICAgICAgICAgICAgICAgICAgIGJ3LldyaXRlKChieXRlKShz" +
  "eiA+PSAyNTYgPyAwIDogc3opKTsKICAgICAgICAgICAgICAgICAgICAgICAgYncuV3JpdGUoKGJ5dGUpMCk7IC8vIGNvbG9yIGNv" +
  "dW50CiAgICAgICAgICAgICAgICAgICAgICAgIGJ3LldyaXRlKChieXRlKTApOyAvLyByZXNlcnZlZAogICAgICAgICAgICAgICAg" +
  "ICAgICAgICBidy5Xcml0ZSgoc2hvcnQpMSk7IC8vIHBsYW5lcwogICAgICAgICAgICAgICAgICAgICAgICBidy5Xcml0ZSgoc2hv" +
  "cnQpMzIpOyAvLyBicHAKICAgICAgICAgICAgICAgICAgICAgICAgYncuV3JpdGUoZGF0YS5MZW5ndGgpOwogICAgICAgICAgICAg" +
  "ICAgICAgICAgICBidy5Xcml0ZShvZmZzZXQpOwogICAgICAgICAgICAgICAgICAgICAgICBvZmZzZXQgKz0gZGF0YS5MZW5ndGg7" +
  "CiAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgICAgIGZvcmVhY2ggKGJ5dGVbXSBkYXRhIGluIHBuZ0ZyYW1l" +
  "cykKICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgIGJ3LldyaXRlKGRhdGEpOwogICAgICAgICAg" +
  "ICAgICAgICAgIH0KICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgfQogICAgICAgICAgICBjYXRjaAogICAgICAgICAgICB7" +
  "CiAgICAgICAgICAgIH0KICAgICAgICB9CiAgICB9CgogICAgaW50ZXJuYWwgc3RhdGljIGNsYXNzIFN5c3RlbUludGVncmF0aW9u" +
  "CiAgICB7CiAgICAgICAgcHVibGljIHN0YXRpYyByZWFkb25seSBzdHJpbmcgSW5zdGFsbERpciA9IFBhdGguQ29tYmluZSgKICAg" +
  "ICAgICAgICAgRW52aXJvbm1lbnQuR2V0Rm9sZGVyUGF0aChFbnZpcm9ubWVudC5TcGVjaWFsRm9sZGVyLkxvY2FsQXBwbGljYXRp" +
  "b25EYXRhKSwKICAgICAgICAgICAgIk5leHRTdHVkaW9NdWRyb25BZ2VudCIKICAgICAgICApOwogICAgICAgIHB1YmxpYyBzdGF0" +
  "aWMgcmVhZG9ubHkgc3RyaW5nIEJhY2t1cERpciA9IFBhdGguQ29tYmluZSgKICAgICAgICAgICAgRW52aXJvbm1lbnQuR2V0Rm9s" +
  "ZGVyUGF0aChFbnZpcm9ubWVudC5TcGVjaWFsRm9sZGVyLkFwcGxpY2F0aW9uRGF0YSksCiAgICAgICAgICAgICJOZXh0U3R1ZGlv" +
  "TXVkcm9uQWdlbnQiCiAgICAgICAgKTsKICAgICAgICBwdWJsaWMgc3RhdGljIHJlYWRvbmx5IHN0cmluZyBFeGVQYXRoID0gUGF0" +
  "aC5Db21iaW5lKEluc3RhbGxEaXIsICJNdWRyb25BZ2VudC5leGUiKTsKICAgICAgICBwdWJsaWMgc3RhdGljIHJlYWRvbmx5IHN0" +
  "cmluZyBJY29uUGF0aCA9IFBhdGguQ29tYmluZShJbnN0YWxsRGlyLCAibXVkcm9uLmljbyIpOwogICAgICAgIHB1YmxpYyBzdGF0" +
  "aWMgcmVhZG9ubHkgc3RyaW5nIENvbmZpZ1BhdGggPSBQYXRoLkNvbWJpbmUoSW5zdGFsbERpciwgImNvbmZpZy5qc29uIik7CiAg" +
  "ICAgICAgcHVibGljIHN0YXRpYyByZWFkb25seSBzdHJpbmcgQmFja3VwQ29uZmlnUGF0aCA9IFBhdGguQ29tYmluZShCYWNrdXBE" +
  "aXIsICJjb25maWcuanNvbiIpOwogICAgICAgIHB1YmxpYyBzdGF0aWMgcmVhZG9ubHkgc3RyaW5nIEJvb3RzdHJhcFBhdGggPSBQ" +
  "YXRoLkNvbWJpbmUoSW5zdGFsbERpciwgImJvb3RzdHJhcC5qc29uIik7CgogICAgICAgIHByaXZhdGUgY29uc3Qgc3RyaW5nIFJ1" +
  "bktleVBhdGggPSBAIlNvZnR3YXJlXE1pY3Jvc29mdFxXaW5kb3dzXEN1cnJlbnRWZXJzaW9uXFJ1biI7CiAgICAgICAgcHJpdmF0" +
  "ZSBjb25zdCBzdHJpbmcgUnVuVmFsdWVOYW1lID0gIk11ZHJvbiBQcmludCBBZ2VudCI7CiAgICAgICAgcHJpdmF0ZSBjb25zdCBz" +
  "dHJpbmcgVW5pbnN0YWxsS2V5UGF0aCA9IEAiU29mdHdhcmVcTWljcm9zb2Z0XFdpbmRvd3NcQ3VycmVudFZlcnNpb25cVW5pbnN0" +
  "YWxsXE5leHRTdHVkaW9NdWRyb25BZ2VudCI7CgogICAgICAgIHB1YmxpYyBzdGF0aWMgdm9pZCBFbnN1cmVEaXJlY3Rvcmllcygp" +
  "CiAgICAgICAgewogICAgICAgICAgICBpZiAoIURpcmVjdG9yeS5FeGlzdHMoSW5zdGFsbERpcikpIERpcmVjdG9yeS5DcmVhdGVE" +
  "aXJlY3RvcnkoSW5zdGFsbERpcik7CiAgICAgICAgICAgIGlmICghRGlyZWN0b3J5LkV4aXN0cyhCYWNrdXBEaXIpKSBEaXJlY3Rv" +
  "cnkuQ3JlYXRlRGlyZWN0b3J5KEJhY2t1cERpcik7CiAgICAgICAgfQoKICAgICAgICBwdWJsaWMgc3RhdGljIHZvaWQgQ29weVNl" +
  "bGZJZk5lZWRlZCgpCiAgICAgICAgewogICAgICAgICAgICB0cnkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgRW5zdXJl" +
  "RGlyZWN0b3JpZXMoKTsKICAgICAgICAgICAgICAgIHN0cmluZyBjdXJyZW50RXhlID0gQXBwbGljYXRpb24uRXhlY3V0YWJsZVBh" +
  "dGg7CiAgICAgICAgICAgICAgICBpZiAoIXN0cmluZy5FcXVhbHMoUGF0aC5HZXRGdWxsUGF0aChjdXJyZW50RXhlKSwgUGF0aC5H" +
  "ZXRGdWxsUGF0aChFeGVQYXRoKSwgU3RyaW5nQ29tcGFyaXNvbi5PcmRpbmFsSWdub3JlQ2FzZSkpCiAgICAgICAgICAgICAgICB7" +
  "CiAgICAgICAgICAgICAgICAgICAgRmlsZS5Db3B5KGN1cnJlbnRFeGUsIEV4ZVBhdGgsIHRydWUpOwogICAgICAgICAgICAgICAg" +
  "fQogICAgICAgICAgICB9CiAgICAgICAgICAgIGNhdGNoCiAgICAgICAgICAgIHsKICAgICAgICAgICAgfQogICAgICAgIH0KCiAg" +
  "ICAgICAgcHVibGljIHN0YXRpYyB2b2lkIENyZWF0ZVNob3J0Y3V0KHN0cmluZyBzaG9ydGN1dFBhdGgsIHN0cmluZyB0YXJnZXRQ" +
  "YXRoLCBzdHJpbmcgYXJndW1lbnRzLCBzdHJpbmcgZGVzY3JpcHRpb24sIHN0cmluZyBpY29uTG9jYXRpb24pCiAgICAgICAgewog" +
  "ICAgICAgICAgICB0cnkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgVHlwZSBzaGVsbFR5cGUgPSBUeXBlLkdldFR5cGVG" +
  "cm9tUHJvZ0lEKCJXU2NyaXB0LlNoZWxsIik7CiAgICAgICAgICAgICAgICBpZiAoc2hlbGxUeXBlID09IG51bGwpIHJldHVybjsK" +
  "ICAgICAgICAgICAgICAgIG9iamVjdCBzaGVsbCA9IEFjdGl2YXRvci5DcmVhdGVJbnN0YW5jZShzaGVsbFR5cGUpOwogICAgICAg" +
  "ICAgICAgICAgb2JqZWN0IHNob3J0Y3V0ID0gc2hlbGxUeXBlLkludm9rZU1lbWJlcigiQ3JlYXRlU2hvcnRjdXQiLCBCaW5kaW5n" +
  "RmxhZ3MuSW52b2tlTWV0aG9kLCBudWxsLCBzaGVsbCwgbmV3IG9iamVjdFtdIHsgc2hvcnRjdXRQYXRoIH0pOwogICAgICAgICAg" +
  "ICAgICAgVHlwZSBzY1R5cGUgPSBzaG9ydGN1dC5HZXRUeXBlKCk7CiAgICAgICAgICAgICAgICBzY1R5cGUuSW52b2tlTWVtYmVy" +
  "KCJUYXJnZXRQYXRoIiwgQmluZGluZ0ZsYWdzLlNldFByb3BlcnR5LCBudWxsLCBzaG9ydGN1dCwgbmV3IG9iamVjdFtdIHsgdGFy" +
  "Z2V0UGF0aCB9KTsKICAgICAgICAgICAgICAgIHNjVHlwZS5JbnZva2VNZW1iZXIoIkFyZ3VtZW50cyIsIEJpbmRpbmdGbGFncy5T" +
  "ZXRQcm9wZXJ0eSwgbnVsbCwgc2hvcnRjdXQsIG5ldyBvYmplY3RbXSB7IGFyZ3VtZW50cyB9KTsKICAgICAgICAgICAgICAgIHNj" +
  "VHlwZS5JbnZva2VNZW1iZXIoIldvcmtpbmdEaXJlY3RvcnkiLCBCaW5kaW5nRmxhZ3MuU2V0UHJvcGVydHksIG51bGwsIHNob3J0" +
  "Y3V0LCBuZXcgb2JqZWN0W10geyBJbnN0YWxsRGlyIH0pOwogICAgICAgICAgICAgICAgc2NUeXBlLkludm9rZU1lbWJlcigiRGVz" +
  "Y3JpcHRpb24iLCBCaW5kaW5nRmxhZ3MuU2V0UHJvcGVydHksIG51bGwsIHNob3J0Y3V0LCBuZXcgb2JqZWN0W10geyBkZXNjcmlw" +
  "dGlvbiB9KTsKICAgICAgICAgICAgICAgIHNjVHlwZS5JbnZva2VNZW1iZXIoIldpbmRvd1N0eWxlIiwgQmluZGluZ0ZsYWdzLlNl" +
  "dFByb3BlcnR5LCBudWxsLCBzaG9ydGN1dCwgbmV3IG9iamVjdFtdIHsgMSB9KTsKICAgICAgICAgICAgICAgIGlmICghc3RyaW5n" +
  "LklzTnVsbE9yRW1wdHkoaWNvbkxvY2F0aW9uKSAmJiBGaWxlLkV4aXN0cyhpY29uTG9jYXRpb24pKQogICAgICAgICAgICAgICAg" +
  "ewogICAgICAgICAgICAgICAgICAgIHNjVHlwZS5JbnZva2VNZW1iZXIoIkljb25Mb2NhdGlvbiIsIEJpbmRpbmdGbGFncy5TZXRQ" +
  "cm9wZXJ0eSwgbnVsbCwgc2hvcnRjdXQsIG5ldyBvYmplY3RbXSB7IGljb25Mb2NhdGlvbiArICIsMCIgfSk7CiAgICAgICAgICAg" +
  "ICAgICB9CiAgICAgICAgICAgICAgICBzY1R5cGUuSW52b2tlTWVtYmVyKCJTYXZlIiwgQmluZGluZ0ZsYWdzLkludm9rZU1ldGhv" +
  "ZCwgbnVsbCwgc2hvcnRjdXQsIG51bGwpOwogICAgICAgICAgICB9CiAgICAgICAgICAgIGNhdGNoCiAgICAgICAgICAgIHsKICAg" +
  "ICAgICAgICAgfQogICAgICAgIH0KCiAgICAgICAgcHVibGljIHN0YXRpYyB2b2lkIFJlZ2lzdGVyUGVybWFuZW50SW5zdGFsbCgp" +
  "CiAgICAgICAgewogICAgICAgICAgICB0cnkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgRW5zdXJlRGlyZWN0b3JpZXMo" +
  "KTsKICAgICAgICAgICAgICAgIENvcHlTZWxmSWZOZWVkZWQoKTsKICAgICAgICAgICAgICAgIEljb25IZWxwZXIuU2F2ZUljb0Zp" +
  "bGUoSWNvblBhdGgpOwoKICAgICAgICAgICAgICAgIHN0cmluZyB0YXJnZXQgPSBGaWxlLkV4aXN0cyhFeGVQYXRoKSA/IEV4ZVBh" +
  "dGggOiBBcHBsaWNhdGlvbi5FeGVjdXRhYmxlUGF0aDsKCiAgICAgICAgICAgICAgICAvLyAxLiBEZXNrdG9wIHNob3J0Y3V0ICgi" +
  "TXVkcm9uIikKICAgICAgICAgICAgICAgIHN0cmluZyBkZXNrdG9wID0gRW52aXJvbm1lbnQuR2V0Rm9sZGVyUGF0aChFbnZpcm9u" +
  "bWVudC5TcGVjaWFsRm9sZGVyLkRlc2t0b3BEaXJlY3RvcnkpOwogICAgICAgICAgICAgICAgQ3JlYXRlU2hvcnRjdXQoUGF0aC5D" +
  "b21iaW5lKGRlc2t0b3AsICJNdWRyb24ubG5rIiksIHRhcmdldCwgIiIsICJNdWRyb24gUHJpbnQgQWdlbnQiLCBJY29uUGF0aCk7" +
  "CgogICAgICAgICAgICAgICAgLy8gMi4gU3RhcnQgTWVudSBzaG9ydGN1dAogICAgICAgICAgICAgICAgc3RyaW5nIHN0YXJ0TWVu" +
  "dSA9IFBhdGguQ29tYmluZShFbnZpcm9ubWVudC5HZXRGb2xkZXJQYXRoKEVudmlyb25tZW50LlNwZWNpYWxGb2xkZXIuUHJvZ3Jh" +
  "bXMpLCAiTXVkcm9uLmxuayIpOwogICAgICAgICAgICAgICAgQ3JlYXRlU2hvcnRjdXQoc3RhcnRNZW51LCB0YXJnZXQsICIiLCAi" +
  "TXVkcm9uIFByaW50IEFnZW50IiwgSWNvblBhdGgpOwoKICAgICAgICAgICAgICAgIC8vIDMuIFRhc2sgTWFuYWdlciAtPiBTdGFy" +
  "dHVwIEFwcHMgUmVnaXN0cnkgZW50cnkKICAgICAgICAgICAgICAgIHVzaW5nIChSZWdpc3RyeUtleSBydW5LZXkgPSBSZWdpc3Ry" +
  "eS5DdXJyZW50VXNlci5DcmVhdGVTdWJLZXkoUnVuS2V5UGF0aCkpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAg" +
  "ICAgaWYgKHJ1bktleSAhPSBudWxsKQogICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgcnVuS2V5" +
  "LlNldFZhbHVlKFJ1blZhbHVlTmFtZSwgIlwiIiArIHRhcmdldCArICJcIiAtLXNpbGVudCIsIFJlZ2lzdHJ5VmFsdWVLaW5kLlN0" +
  "cmluZyk7CiAgICAgICAgICAgICAgICAgICAgICAgIC8vIEVuc3VyZSBXaW5kb3dzIGRpZCBub3QgbGVhdmUgb2xkIG5hbWUgYmVo" +
  "aW5kCiAgICAgICAgICAgICAgICAgICAgICAgIHRyeSB7IHJ1bktleS5EZWxldGVWYWx1ZSgiTmV4dFN0dWRpb011ZHJvbkFnZW50" +
  "IiwgZmFsc2UpOyB9IGNhdGNoIHsgfQogICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIH0KCiAgICAgICAgICAg" +
  "ICAgICAvLyA0LiBCYWNrdXAgU3RhcnR1cCBmb2xkZXIgc2hvcnRjdXQKICAgICAgICAgICAgICAgIHN0cmluZyBzdGFydHVwRGly" +
  "ID0gRW52aXJvbm1lbnQuR2V0Rm9sZGVyUGF0aChFbnZpcm9ubWVudC5TcGVjaWFsRm9sZGVyLlN0YXJ0dXApOwogICAgICAgICAg" +
  "ICAgICAgQ3JlYXRlU2hvcnRjdXQoUGF0aC5Db21iaW5lKHN0YXJ0dXBEaXIsICJNdWRyb24ubG5rIiksIHRhcmdldCwgIi0tc2ls" +
  "ZW50IiwgIk11ZHJvbiBQcmludCBBZ2VudCAoQXV0by1TdGFydCkiLCBJY29uUGF0aCk7CiAgICAgICAgICAgICAgICB0cnkKICAg" +
  "ICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBzdHJpbmcgb2xkTG5rID0gUGF0aC5Db21iaW5lKHN0YXJ0dXBEaXIs" +
  "ICJOZXh0U3R1ZGlvTXVkcm9uQWdlbnQubG5rIik7CiAgICAgICAgICAgICAgICAgICAgaWYgKEZpbGUuRXhpc3RzKG9sZExuaykp" +
  "IEZpbGUuRGVsZXRlKG9sZExuayk7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICBjYXRjaCB7IH0KCiAgICAgICAg" +
  "ICAgICAgICAvLyA1LiBSZWdpc3RlciBpbiBXaW5kb3dzIEluc3RhbGxlZCBBcHBzCiAgICAgICAgICAgICAgICB1c2luZyAoUmVn" +
  "aXN0cnlLZXkgdW5LZXkgPSBSZWdpc3RyeS5DdXJyZW50VXNlci5DcmVhdGVTdWJLZXkoVW5pbnN0YWxsS2V5UGF0aCkpCiAgICAg" +
  "ICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgaWYgKHVuS2V5ICE9IG51bGwpCiAgICAgICAgICAgICAgICAgICAgewog" +
  "ICAgICAgICAgICAgICAgICAgICAgICB1bktleS5TZXRWYWx1ZSgiRGlzcGxheU5hbWUiLCAiTXVkcm9uIFByaW50IEFnZW50Iik7" +
  "CiAgICAgICAgICAgICAgICAgICAgICAgIHVuS2V5LlNldFZhbHVlKCJQdWJsaXNoZXIiLCAiTmV4dFN0dWRpbyIpOwogICAgICAg" +
  "ICAgICAgICAgICAgICAgICB1bktleS5TZXRWYWx1ZSgiRGlzcGxheVZlcnNpb24iLCAiMi4wIik7CiAgICAgICAgICAgICAgICAg" +
  "ICAgICAgIHVuS2V5LlNldFZhbHVlKCJJbnN0YWxsTG9jYXRpb24iLCBJbnN0YWxsRGlyKTsKICAgICAgICAgICAgICAgICAgICAg" +
  "ICAgdW5LZXkuU2V0VmFsdWUoIkRpc3BsYXlJY29uIiwgSWNvblBhdGgpOwogICAgICAgICAgICAgICAgICAgICAgICB1bktleS5T" +
  "ZXRWYWx1ZSgiVW5pbnN0YWxsU3RyaW5nIiwgIlwiIiArIHRhcmdldCArICJcIiAtLXVuaW5zdGFsbCIpOwogICAgICAgICAgICAg" +
  "ICAgICAgICAgICB1bktleS5TZXRWYWx1ZSgiTm9Nb2RpZnkiLCAxLCBSZWdpc3RyeVZhbHVlS2luZC5EV29yZCk7CiAgICAgICAg" +
  "ICAgICAgICAgICAgICAgIHVuS2V5LlNldFZhbHVlKCJOb1JlcGFpciIsIDEsIFJlZ2lzdHJ5VmFsdWVLaW5kLkRXb3JkKTsKICAg" +
  "ICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgIH0KICAgICAgICAgICAgY2F0Y2gKICAgICAg" +
  "ICAgICAgewogICAgICAgICAgICB9CiAgICAgICAgfQoKICAgICAgICBwdWJsaWMgc3RhdGljIGJvb2wgSXNBdXRvU3RhcnRSZWdp" +
  "c3RlcmVkKCkKICAgICAgICB7CiAgICAgICAgICAgIHRyeQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICB1c2luZyAoUmVn" +
  "aXN0cnlLZXkgcnVuS2V5ID0gUmVnaXN0cnkuQ3VycmVudFVzZXIuT3BlblN1YktleShSdW5LZXlQYXRoLCBmYWxzZSkpCiAgICAg" +
  "ICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgaWYgKHJ1bktleSAhPSBudWxsICYmIHJ1bktleS5HZXRWYWx1ZShSdW5W" +
  "YWx1ZU5hbWUpICE9IG51bGwpCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICByZXR1cm4gdHJ1" +
  "ZTsKICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgIH0KICAgICAgICAgICAgY2F0Y2gg" +
  "eyB9CiAgICAgICAgICAgIHJldHVybiBmYWxzZTsKICAgICAgICB9CgogICAgICAgIHB1YmxpYyBzdGF0aWMgdm9pZCBSZW1vdmVQ" +
  "ZXJtYW5lbnRJbnN0YWxsKCkKICAgICAgICB7CiAgICAgICAgICAgIHRyeQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICB1" +
  "c2luZyAoUmVnaXN0cnlLZXkgcnVuS2V5ID0gUmVnaXN0cnkuQ3VycmVudFVzZXIuT3BlblN1YktleShSdW5LZXlQYXRoLCB0cnVl" +
  "KSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBpZiAocnVuS2V5ICE9IG51bGwpCiAgICAgICAgICAgICAg" +
  "ICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICB0cnkgeyBydW5LZXkuRGVsZXRlVmFsdWUoUnVuVmFsdWVOYW1lLCBmYWxz" +
  "ZSk7IH0gY2F0Y2ggeyB9CiAgICAgICAgICAgICAgICAgICAgICAgIHRyeSB7IHJ1bktleS5EZWxldGVWYWx1ZSgiTmV4dFN0dWRp" +
  "b011ZHJvbkFnZW50IiwgZmFsc2UpOyB9IGNhdGNoIHsgfQogICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIH0K" +
  "ICAgICAgICAgICAgICAgIHRyeSB7IFJlZ2lzdHJ5LkN1cnJlbnRVc2VyLkRlbGV0ZVN1YktleVRyZWUoVW5pbnN0YWxsS2V5UGF0" +
  "aCwgZmFsc2UpOyB9IGNhdGNoIHsgfQoKICAgICAgICAgICAgICAgIHN0cmluZ1tdIHNob3J0Y3V0cyA9IG5ldyBzdHJpbmdbXSB7" +
  "CiAgICAgICAgICAgICAgICAgICAgUGF0aC5Db21iaW5lKEVudmlyb25tZW50LkdldEZvbGRlclBhdGgoRW52aXJvbm1lbnQuU3Bl" +
  "Y2lhbEZvbGRlci5EZXNrdG9wRGlyZWN0b3J5KSwgIk11ZHJvbi5sbmsiKSwKICAgICAgICAgICAgICAgICAgICBQYXRoLkNvbWJp" +
  "bmUoRW52aXJvbm1lbnQuR2V0Rm9sZGVyUGF0aChFbnZpcm9ubWVudC5TcGVjaWFsRm9sZGVyLlByb2dyYW1zKSwgIk11ZHJvbi5s" +
  "bmsiKSwKICAgICAgICAgICAgICAgICAgICBQYXRoLkNvbWJpbmUoRW52aXJvbm1lbnQuR2V0Rm9sZGVyUGF0aChFbnZpcm9ubWVu" +
  "dC5TcGVjaWFsRm9sZGVyLlN0YXJ0dXApLCAiTXVkcm9uLmxuayIpLAogICAgICAgICAgICAgICAgICAgIFBhdGguQ29tYmluZShF" +
  "bnZpcm9ubWVudC5HZXRGb2xkZXJQYXRoKEVudmlyb25tZW50LlNwZWNpYWxGb2xkZXIuU3RhcnR1cCksICJOZXh0U3R1ZGlvTXVk" +
  "cm9uQWdlbnQubG5rIikKICAgICAgICAgICAgICAgIH07CiAgICAgICAgICAgICAgICBmb3JlYWNoIChzdHJpbmcgbG5rIGluIHNo" +
  "b3J0Y3V0cykKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICB0cnkgeyBpZiAoRmlsZS5FeGlzdHMobG5rKSkg" +
  "RmlsZS5EZWxldGUobG5rKTsgfSBjYXRjaCB7IH0KICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgfQogICAgICAgICAgICBj" +
  "YXRjaCB7IH0KICAgICAgICB9CiAgICB9CgogICAgaW50ZXJuYWwgc3RhdGljIGNsYXNzIENvbmZpZ1N0b3JlCiAgICB7CiAgICAg" +
  "ICAgcHJpdmF0ZSBzdGF0aWMgcmVhZG9ubHkgSmF2YVNjcmlwdFNlcmlhbGl6ZXIgSnNvbiA9IG5ldyBKYXZhU2NyaXB0U2VyaWFs" +
  "aXplcigpOwoKICAgICAgICBwdWJsaWMgc3RhdGljIEFnZW50Q29uZmlnIExvYWQoKQogICAgICAgIHsKICAgICAgICAgICAgU3lz" +
  "dGVtSW50ZWdyYXRpb24uRW5zdXJlRGlyZWN0b3JpZXMoKTsKICAgICAgICAgICAgQWdlbnRDb25maWcgY2ZnID0gVHJ5UmVhZChT" +
  "eXN0ZW1JbnRlZ3JhdGlvbi5Db25maWdQYXRoKTsKICAgICAgICAgICAgaWYgKGNmZyA9PSBudWxsIHx8IHN0cmluZy5Jc051bGxP" +
  "ckVtcHR5KGNmZy5kZXZpY2VUb2tlbikpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIEFnZW50Q29uZmlnIGJhY2t1cCA9" +
  "IFRyeVJlYWQoU3lzdGVtSW50ZWdyYXRpb24uQmFja3VwQ29uZmlnUGF0aCk7CiAgICAgICAgICAgICAgICBpZiAoYmFja3VwICE9" +
  "IG51bGwgJiYgIXN0cmluZy5Jc051bGxPckVtcHR5KGJhY2t1cC5kZXZpY2VUb2tlbikpCiAgICAgICAgICAgICAgICB7CiAgICAg" +
  "ICAgICAgICAgICAgICAgY2ZnID0gYmFja3VwOwogICAgICAgICAgICAgICAgICAgIFNhdmUoY2ZnKTsKICAgICAgICAgICAgICAg" +
  "IH0KICAgICAgICAgICAgfQogICAgICAgICAgICBpZiAoY2ZnID09IG51bGwpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAg" +
  "IGNmZyA9IG5ldyBBZ2VudENvbmZpZygpOwogICAgICAgICAgICB9CgogICAgICAgICAgICAvLyBNZXJnZSBzZXJ2ZXJVcmwvcGFp" +
  "cmluZ0NvZGUgZnJvbSBib290c3RyYXAuanNvbiAocGxhY2VkIGJ5IGluc3RhbGxlcikKICAgICAgICAgICAgQWdlbnRDb25maWcg" +
  "Ym9vdCA9IFRyeVJlYWQoU3lzdGVtSW50ZWdyYXRpb24uQm9vdHN0cmFwUGF0aCk7CiAgICAgICAgICAgIGlmIChib290ICE9IG51" +
  "bGwpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGlmICghc3RyaW5nLklzTnVsbE9yRW1wdHkoYm9vdC5zZXJ2ZXJVcmwp" +
  "KQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIGNmZy5zZXJ2ZXJVcmwgPSBib290LnNlcnZlclVybC5Ucmlt" +
  "KCkuVHJpbUVuZCgnLycpOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgaWYgKHN0cmluZy5Jc051bGxPckVtcHR5" +
  "KGNmZy5kZXZpY2VUb2tlbikgJiYgIXN0cmluZy5Jc051bGxPckVtcHR5KGJvb3QucGFpcmluZ0NvZGUpKQogICAgICAgICAgICAg" +
  "ICAgewogICAgICAgICAgICAgICAgICAgIGNmZy5wYWlyaW5nQ29kZSA9IGJvb3QucGFpcmluZ0NvZGUuVHJpbSgpOwogICAgICAg" +
  "ICAgICAgICAgfQogICAgICAgICAgICAgICAgaWYgKCFzdHJpbmcuSXNOdWxsT3JFbXB0eShib290LnNob3BOYW1lKSAmJiBzdHJp" +
  "bmcuSXNOdWxsT3JFbXB0eShjZmcuZGV2aWNlVG9rZW4pKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIGNm" +
  "Zy5zaG9wTmFtZSA9IGJvb3Quc2hvcE5hbWUuVHJpbSgpOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICB9CgogICAgICAg" +
  "ICAgICBpZiAoc3RyaW5nLklzTnVsbE9yRW1wdHkoY2ZnLnNlcnZlclVybCkpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAg" +
  "IGNmZy5zZXJ2ZXJVcmwgPSAiaHR0cHM6Ly9uZXh0c3R1ZGlvLWFscGhhLnZlcmNlbC5hcHAiOwogICAgICAgICAgICB9CiAgICAg" +
  "ICAgICAgIHJldHVybiBjZmc7CiAgICAgICAgfQoKICAgICAgICBwcml2YXRlIHN0YXRpYyBBZ2VudENvbmZpZyBUcnlSZWFkKHN0" +
  "cmluZyBwYXRoKQogICAgICAgIHsKICAgICAgICAgICAgdHJ5CiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGlmICghRmls" +
  "ZS5FeGlzdHMocGF0aCkpIHJldHVybiBudWxsOwogICAgICAgICAgICAgICAgc3RyaW5nIHJhdyA9IEZpbGUuUmVhZEFsbFRleHQo" +
  "cGF0aCwgRW5jb2RpbmcuVVRGOCk7CiAgICAgICAgICAgICAgICBpZiAoc3RyaW5nLklzTnVsbE9yRW1wdHkocmF3KSkgcmV0dXJu" +
  "IG51bGw7CiAgICAgICAgICAgICAgICByZXR1cm4gSnNvbi5EZXNlcmlhbGl6ZTxBZ2VudENvbmZpZz4ocmF3KTsKICAgICAgICAg" +
  "ICAgfQogICAgICAgICAgICBjYXRjaAogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICByZXR1cm4gbnVsbDsKICAgICAgICAg" +
  "ICAgfQogICAgICAgIH0KCiAgICAgICAgcHVibGljIHN0YXRpYyB2b2lkIFNhdmUoQWdlbnRDb25maWcgY2ZnKQogICAgICAgIHsK" +
  "ICAgICAgICAgICAgdHJ5CiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIFN5c3RlbUludGVncmF0aW9uLkVuc3VyZURpcmVj" +
  "dG9yaWVzKCk7CiAgICAgICAgICAgICAgICBzdHJpbmcgcmF3ID0gSnNvbi5TZXJpYWxpemUoY2ZnKTsKICAgICAgICAgICAgICAg" +
  "IEZpbGUuV3JpdGVBbGxUZXh0KFN5c3RlbUludGVncmF0aW9uLkNvbmZpZ1BhdGgsIHJhdywgRW5jb2RpbmcuVVRGOCk7CiAgICAg" +
  "ICAgICAgICAgICBGaWxlLldyaXRlQWxsVGV4dChTeXN0ZW1JbnRlZ3JhdGlvbi5CYWNrdXBDb25maWdQYXRoLCByYXcsIEVuY29k" +
  "aW5nLlVURjgpOwogICAgICAgICAgICB9CiAgICAgICAgICAgIGNhdGNoCiAgICAgICAgICAgIHsKICAgICAgICAgICAgfQogICAg" +
  "ICAgIH0KICAgIH0KCiAgICBpbnRlcm5hbCBzdGF0aWMgY2xhc3MgUHJpbnRlckhlbHBlcgogICAgewogICAgICAgIHB1YmxpYyBz" +
  "dGF0aWMgTGlzdDxQcmludGVyRW50cnk+IEdldEluc3RhbGxlZFByaW50ZXJzKCkKICAgICAgICB7CiAgICAgICAgICAgIExpc3Q8" +
  "UHJpbnRlckVudHJ5PiBsaXN0ID0gbmV3IExpc3Q8UHJpbnRlckVudHJ5PigpOwogICAgICAgICAgICBzdHJpbmcgZGVmYXVsdE5h" +
  "bWUgPSAiIjsKICAgICAgICAgICAgdHJ5CiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIFByaW50ZXJTZXR0aW5ncyBkZWZT" +
  "ZXR0aW5ncyA9IG5ldyBQcmludGVyU2V0dGluZ3MoKTsKICAgICAgICAgICAgICAgIGRlZmF1bHROYW1lID0gZGVmU2V0dGluZ3Mu" +
  "UHJpbnRlck5hbWUgPz8gIiI7CiAgICAgICAgICAgIH0KICAgICAgICAgICAgY2F0Y2ggeyB9CgogICAgICAgICAgICB0cnkKICAg" +
  "ICAgICAgICAgewogICAgICAgICAgICAgICAgZm9yZWFjaCAoc3RyaW5nIG5hbWUgaW4gUHJpbnRlclNldHRpbmdzLkluc3RhbGxl" +
  "ZFByaW50ZXJzKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIGlmIChzdHJpbmcuSXNOdWxsT3JFbXB0eShu" +
  "YW1lKSkgY29udGludWU7CiAgICAgICAgICAgICAgICAgICAgc3RyaW5nIGlkID0gU2FuaXRpemVJZChuYW1lKTsKICAgICAgICAg" +
  "ICAgICAgICAgICBzdHJpbmcgbG93ZXIgPSBuYW1lLlRvTG93ZXJJbnZhcmlhbnQoKTsKICAgICAgICAgICAgICAgICAgICBib29s" +
  "IGlzTW9ubyA9IGxvd2VyLkNvbnRhaW5zKCJtb25vIikgfHwgbG93ZXIuQ29udGFpbnMoImJ3IikgfHwgbG93ZXIuQ29udGFpbnMo" +
  "ImJsYWNrIikgfHwKICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIGxvd2VyLkNvbnRhaW5zKCJsYXNlcmpldCAxMCIp" +
  "IHx8IGxvd2VyLkNvbnRhaW5zKCJtMTAwNSIpIHx8IGxvd2VyLkNvbnRhaW5zKCJsYnAyOTAwIik7CiAgICAgICAgICAgICAgICAg" +
  "ICAgYm9vbCBzdXBwb3J0c0NvbG9yID0gIWlzTW9ubzsKICAgICAgICAgICAgICAgICAgICBib29sIGNhbkR1cGxleCA9IGZhbHNl" +
  "OwogICAgICAgICAgICAgICAgICAgIHRyeQogICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgUHJp" +
  "bnRlclNldHRpbmdzIHBzID0gbmV3IFByaW50ZXJTZXR0aW5ncygpOwogICAgICAgICAgICAgICAgICAgICAgICBwcy5QcmludGVy" +
  "TmFtZSA9IG5hbWU7CiAgICAgICAgICAgICAgICAgICAgICAgIGlmIChwcy5Jc1ZhbGlkKQogICAgICAgICAgICAgICAgICAgICAg" +
  "ICB7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICBjYW5EdXBsZXggPSBwcy5DYW5EdXBsZXg7CiAgICAgICAgICAgICAgICAg" +
  "ICAgICAgICAgICBpZiAoIWlzTW9ubykgc3VwcG9ydHNDb2xvciA9IHBzLlN1cHBvcnRzQ29sb3I7CiAgICAgICAgICAgICAgICAg" +
  "ICAgICAgIH0KICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICAgICAgY2F0Y2ggeyB9CgogICAgICAgICAgICAg" +
  "ICAgICAgIFByaW50ZXJFbnRyeSBlbnRyeSA9IG5ldyBQcmludGVyRW50cnkoKTsKICAgICAgICAgICAgICAgICAgICBlbnRyeS5p" +
  "ZCA9IGlkOwogICAgICAgICAgICAgICAgICAgIGVudHJ5Lm5hbWUgPSBuYW1lOwogICAgICAgICAgICAgICAgICAgIGVudHJ5LnN0" +
  "YXR1cyA9IFdpblNwb29sLkdldFByaW50ZXJTdGF0dXNTdHJpbmcobmFtZSk7CiAgICAgICAgICAgICAgICAgICAgZW50cnkudHlw" +
  "ZSA9IHN1cHBvcnRzQ29sb3IgPyAiYm90aCIgOiAiYnciOwogICAgICAgICAgICAgICAgICAgIGVudHJ5LnBhcGVyU2l6ZXMgPSBu" +
  "ZXcgc3RyaW5nW10geyAiQTQiLCAiTGVnYWwiIH07CiAgICAgICAgICAgICAgICAgICAgZW50cnkuZHVwbGV4U2l6ZXMgPSBjYW5E" +
  "dXBsZXggPyBuZXcgc3RyaW5nW10geyAiQTQiIH0gOiBuZXcgc3RyaW5nW10geyB9OwogICAgICAgICAgICAgICAgICAgIGVudHJ5" +
  "LmlzRGVmYXVsdCA9IHN0cmluZy5FcXVhbHMobmFtZSwgZGVmYXVsdE5hbWUsIFN0cmluZ0NvbXBhcmlzb24uT3JkaW5hbElnbm9y" +
  "ZUNhc2UpOwogICAgICAgICAgICAgICAgICAgIGxpc3QuQWRkKGVudHJ5KTsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAg" +
  "fQogICAgICAgICAgICBjYXRjaCB7IH0KICAgICAgICAgICAgcmV0dXJuIGxpc3Q7CiAgICAgICAgfQoKICAgICAgICBwcml2YXRl" +
  "IHN0YXRpYyBzdHJpbmcgU2FuaXRpemVJZChzdHJpbmcgbmFtZSkKICAgICAgICB7CiAgICAgICAgICAgIFN0cmluZ0J1aWxkZXIg" +
  "c2IgPSBuZXcgU3RyaW5nQnVpbGRlcigpOwogICAgICAgICAgICBib29sIGxhc3REYXNoID0gZmFsc2U7CiAgICAgICAgICAgIGZv" +
  "cmVhY2ggKGNoYXIgYyBpbiBuYW1lLlRvTG93ZXJJbnZhcmlhbnQoKSkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgaWYg" +
  "KChjID49ICdhJyAmJiBjIDw9ICd6JykgfHwgKGMgPj0gJzAnICYmIGMgPD0gJzknKSkKICAgICAgICAgICAgICAgIHsKICAgICAg" +
  "ICAgICAgICAgICAgICBzYi5BcHBlbmQoYyk7CiAgICAgICAgICAgICAgICAgICAgbGFzdERhc2ggPSBmYWxzZTsKICAgICAgICAg" +
  "ICAgICAgIH0KICAgICAgICAgICAgICAgIGVsc2UgaWYgKCFsYXN0RGFzaCAmJiBzYi5MZW5ndGggPiAwKQogICAgICAgICAgICAg" +
  "ICAgewogICAgICAgICAgICAgICAgICAgIHNiLkFwcGVuZCgnLScpOwogICAgICAgICAgICAgICAgICAgIGxhc3REYXNoID0gdHJ1" +
  "ZTsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgfQogICAgICAgICAgICBzdHJpbmcgcyA9IHNiLlRvU3RyaW5nKCkuVHJp" +
  "bSgnLScpOwogICAgICAgICAgICByZXR1cm4gc3RyaW5nLklzTnVsbE9yRW1wdHkocykgPyAicHJpbnRlciIgOiBzOwogICAgICAg" +
  "IH0KCiAgICAgICAgcHVibGljIHN0YXRpYyBib29sIElzVmlydHVhbFByaW50ZXIoc3RyaW5nIG5hbWUpCiAgICAgICAgewogICAg" +
  "ICAgICAgICBpZiAoc3RyaW5nLklzTnVsbE9yRW1wdHkobmFtZSkpIHJldHVybiB0cnVlOwogICAgICAgICAgICBzdHJpbmcgbiA9" +
  "IG5hbWUuVG9Mb3dlckludmFyaWFudCgpOwogICAgICAgICAgICByZXR1cm4gbi5Db250YWlucygicHJpbnQgdG8gcGRmIikKICAg" +
  "ICAgICAgICAgICAgIHx8IG4uQ29udGFpbnMoInhwcyBkb2N1bWVudCIpCiAgICAgICAgICAgICAgICB8fCBuLkNvbnRhaW5zKCJv" +
  "bmVub3RlIikKICAgICAgICAgICAgICAgIHx8IG4uQ29udGFpbnMoImZheCIpCiAgICAgICAgICAgICAgICB8fCBuLkNvbnRhaW5z" +
  "KCJwZGYgd3JpdGVyIikKICAgICAgICAgICAgICAgIHx8IG4uQ29udGFpbnMoInBkZmNyZWF0b3IiKQogICAgICAgICAgICAgICAg" +
  "fHwgbi5Db250YWlucygiY3V0ZXBkZiIpCiAgICAgICAgICAgICAgICB8fCBuLkNvbnRhaW5zKCJkb3BkZiIpCiAgICAgICAgICAg" +
  "ICAgICB8fCBuLkNvbnRhaW5zKCJuaXRybyBwZGYiKQogICAgICAgICAgICAgICAgfHwgbi5Db250YWlucygiZm94aXQgcmVhZGVy" +
  "IHBkZiIpCiAgICAgICAgICAgICAgICB8fCBuLkNvbnRhaW5zKCJhZG9iZSBwZGYiKQogICAgICAgICAgICAgICAgfHwgbi5Db250" +
  "YWlucygic2VuZCB0byIpOwogICAgICAgIH0KCiAgICAgICAgcHVibGljIHN0YXRpYyBzdHJpbmcgUGlja1BoeXNpY2FsUHJpbnRl" +
  "cihzdHJpbmcgcHJlZmVycmVkTmFtZSkKICAgICAgICB7CiAgICAgICAgICAgIGlmICghc3RyaW5nLklzTnVsbE9yRW1wdHkocHJl" +
  "ZmVycmVkTmFtZSkgJiYgIUlzVmlydHVhbFByaW50ZXIocHJlZmVycmVkTmFtZSkpCiAgICAgICAgICAgIHsKICAgICAgICAgICAg" +
  "ICAgIHJldHVybiBwcmVmZXJyZWROYW1lOwogICAgICAgICAgICB9CiAgICAgICAgICAgIHRyeQogICAgICAgICAgICB7CiAgICAg" +
  "ICAgICAgICAgICBzdHJpbmcgZGVmTmFtZSA9IChuZXcgUHJpbnRlclNldHRpbmdzKCkpLlByaW50ZXJOYW1lOwogICAgICAgICAg" +
  "ICAgICAgaWYgKCFzdHJpbmcuSXNOdWxsT3JFbXB0eShkZWZOYW1lKSAmJiAhSXNWaXJ0dWFsUHJpbnRlcihkZWZOYW1lKSkKICAg" +
  "ICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICByZXR1cm4gZGVmTmFtZTsKICAgICAgICAgICAgICAgIH0KICAgICAg" +
  "ICAgICAgfQogICAgICAgICAgICBjYXRjaCB7IH0KCiAgICAgICAgICAgIHRyeQogICAgICAgICAgICB7CiAgICAgICAgICAgICAg" +
  "ICBzdHJpbmcgZmlyc3RQaHlzaWNhbCA9ICIiOwogICAgICAgICAgICAgICAgZm9yZWFjaCAoc3RyaW5nIG5hbWUgaW4gUHJpbnRl" +
  "clNldHRpbmdzLkluc3RhbGxlZFByaW50ZXJzKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIGlmIChzdHJp" +
  "bmcuSXNOdWxsT3JFbXB0eShuYW1lKSB8fCBJc1ZpcnR1YWxQcmludGVyKG5hbWUpKSBjb250aW51ZTsKICAgICAgICAgICAgICAg" +
  "ICAgICBzdHJpbmcgbG93ZXIgPSBuYW1lLlRvTG93ZXJJbnZhcmlhbnQoKTsKICAgICAgICAgICAgICAgICAgICBpZiAobG93ZXIu" +
  "Q29udGFpbnMoImNhbm9uIikgfHwgbG93ZXIuQ29udGFpbnMoImVwc29uIikgfHwgbG93ZXIuQ29udGFpbnMoImhwIikgfHwgbG93" +
  "ZXIuQ29udGFpbnMoImJyb3RoZXIiKSkKICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgIHJldHVy" +
  "biBuYW1lOwogICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgICAgICBpZiAoc3RyaW5nLklzTnVsbE9yRW1wdHko" +
  "Zmlyc3RQaHlzaWNhbCkpIGZpcnN0UGh5c2ljYWwgPSBuYW1lOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgaWYg" +
  "KCFzdHJpbmcuSXNOdWxsT3JFbXB0eShmaXJzdFBoeXNpY2FsKSkgcmV0dXJuIGZpcnN0UGh5c2ljYWw7CiAgICAgICAgICAgIH0K" +
  "ICAgICAgICAgICAgY2F0Y2ggeyB9CiAgICAgICAgICAgIHJldHVybiAiIjsKICAgICAgICB9CgogICAgICAgIHByaXZhdGUgc3Rh" +
  "dGljIHN0cmluZyBGaW5kU3VtYXRyYVBkZigpCiAgICAgICAgewogICAgICAgICAgICBzdHJpbmdbXSBjYW5kaWRhdGVzID0gbmV3" +
  "IHN0cmluZ1tdIHsKICAgICAgICAgICAgICAgIFBhdGguQ29tYmluZShTeXN0ZW1JbnRlZ3JhdGlvbi5JbnN0YWxsRGlyLCAiU3Vt" +
  "YXRyYVBERi5leGUiKSwKICAgICAgICAgICAgICAgIFBhdGguQ29tYmluZShFbnZpcm9ubWVudC5HZXRGb2xkZXJQYXRoKEVudmly" +
  "b25tZW50LlNwZWNpYWxGb2xkZXIuTG9jYWxBcHBsaWNhdGlvbkRhdGEpLCBAIlN1bWF0cmFQREZcU3VtYXRyYVBERi5leGUiKSwK" +
  "ICAgICAgICAgICAgICAgIFBhdGguQ29tYmluZShFbnZpcm9ubWVudC5HZXRGb2xkZXJQYXRoKEVudmlyb25tZW50LlNwZWNpYWxG" +
  "b2xkZXIuUHJvZ3JhbUZpbGVzKSwgQCJTdW1hdHJhUERGXFN1bWF0cmFQREYuZXhlIiksCiAgICAgICAgICAgICAgICBQYXRoLkNv" +
  "bWJpbmUoRW52aXJvbm1lbnQuR2V0Rm9sZGVyUGF0aChFbnZpcm9ubWVudC5TcGVjaWFsRm9sZGVyLlByb2dyYW1GaWxlc1g4Niks" +
  "IEAiU3VtYXRyYVBERlxTdW1hdHJhUERGLmV4ZSIpCiAgICAgICAgICAgIH07CiAgICAgICAgICAgIGZvcmVhY2ggKHN0cmluZyBj" +
  "IGluIGNhbmRpZGF0ZXMpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGlmICghc3RyaW5nLklzTnVsbE9yRW1wdHkoYykg" +
  "JiYgRmlsZS5FeGlzdHMoYykpIHJldHVybiBjOwogICAgICAgICAgICB9CiAgICAgICAgICAgIHJldHVybiBudWxsOwogICAgICAg" +
  "IH0KCiAgICAgICAgcHVibGljIHN0YXRpYyBzdHJpbmcgRW5zdXJlU3VtYXRyYVBkZigpCiAgICAgICAgewogICAgICAgICAgICBz" +
  "dHJpbmcgZXhpc3RpbmcgPSBGaW5kU3VtYXRyYVBkZigpOwogICAgICAgICAgICBpZiAoIXN0cmluZy5Jc051bGxPckVtcHR5KGV4" +
  "aXN0aW5nKSkgcmV0dXJuIGV4aXN0aW5nOwoKICAgICAgICAgICAgdHJ5CiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIFN5" +
  "c3RlbUludGVncmF0aW9uLkVuc3VyZURpcmVjdG9yaWVzKCk7CiAgICAgICAgICAgICAgICBzdHJpbmcgemlwUGF0aCA9IFBhdGgu" +
  "Q29tYmluZShTeXN0ZW1JbnRlZ3JhdGlvbi5JbnN0YWxsRGlyLCAic3VtYXRyYS10bXAuemlwIik7CiAgICAgICAgICAgICAgICBz" +
  "dHJpbmcgZXh0cmFjdERpciA9IFBhdGguQ29tYmluZShTeXN0ZW1JbnRlZ3JhdGlvbi5JbnN0YWxsRGlyLCAic3VtYXRyYS10bXAi" +
  "KTsKICAgICAgICAgICAgICAgIHN0cmluZyBvdXRFeGUgPSBQYXRoLkNvbWJpbmUoU3lzdGVtSW50ZWdyYXRpb24uSW5zdGFsbERp" +
  "ciwgIlN1bWF0cmFQREYuZXhlIik7CgogICAgICAgICAgICAgICAgc3RyaW5nIHVybCA9IEVudmlyb25tZW50LklzNjRCaXRPcGVy" +
  "YXRpbmdTeXN0ZW0KICAgICAgICAgICAgICAgICAgICA/ICJodHRwczovL3d3dy5zdW1hdHJhcGRmcmVhZGVyLm9yZy9kbC9yZWwv" +
  "My41LjIvU3VtYXRyYVBERi0zLjUuMi02NC56aXAiCiAgICAgICAgICAgICAgICAgICAgOiAiaHR0cHM6Ly93d3cuc3VtYXRyYXBk" +
  "ZnJlYWRlci5vcmcvZGwvcmVsLzMuNS4yL1N1bWF0cmFQREYtMy41LjIuemlwIjsKCiAgICAgICAgICAgICAgICB0cnkKICAgICAg" +
  "ICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBTZXJ2aWNlUG9pbnRNYW5hZ2VyLlNlY3VyaXR5UHJvdG9jb2wgPSAoU2Vj" +
  "dXJpdHlQcm90b2NvbFR5cGUpKDMwNzIgfCA3NjggfCAxOTIpOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgY2F0" +
  "Y2ggeyB9CgogICAgICAgICAgICAgICAgdXNpbmcgKFdlYkNsaWVudCB3YyA9IG5ldyBXZWJDbGllbnQoKSkKICAgICAgICAgICAg" +
  "ICAgIHsKICAgICAgICAgICAgICAgICAgICB3Yy5IZWFkZXJzLkFkZCgiVXNlci1BZ2VudCIsICJNb3ppbGxhLzUuMCIpOwogICAg" +
  "ICAgICAgICAgICAgICAgIHdjLkRvd25sb2FkRmlsZSh1cmwsIHppcFBhdGgpOwogICAgICAgICAgICAgICAgfQoKICAgICAgICAg" +
  "ICAgICAgIGlmIChEaXJlY3RvcnkuRXhpc3RzKGV4dHJhY3REaXIpKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAg" +
  "ICAgIHRyeSB7IERpcmVjdG9yeS5EZWxldGUoZXh0cmFjdERpciwgdHJ1ZSk7IH0gY2F0Y2ggeyB9CiAgICAgICAgICAgICAgICB9" +
  "CiAgICAgICAgICAgICAgICBEaXJlY3RvcnkuQ3JlYXRlRGlyZWN0b3J5KGV4dHJhY3REaXIpOwoKICAgICAgICAgICAgICAgIFBy" +
  "b2Nlc3NTdGFydEluZm8gcHNpID0gbmV3IFByb2Nlc3NTdGFydEluZm8oKTsKICAgICAgICAgICAgICAgIHBzaS5GaWxlTmFtZSA9" +
  "ICJwb3dlcnNoZWxsLmV4ZSI7CiAgICAgICAgICAgICAgICBwc2kuQXJndW1lbnRzID0gc3RyaW5nLkZvcm1hdCgKICAgICAgICAg" +
  "ICAgICAgICAgICAiLU5vUHJvZmlsZSAtRXhlY3V0aW9uUG9saWN5IEJ5cGFzcyAtV2luZG93U3R5bGUgSGlkZGVuIC1Db21tYW5k" +
  "IFwiRXhwYW5kLUFyY2hpdmUgLUxpdGVyYWxQYXRoICd7MH0nIC1EZXN0aW5hdGlvblBhdGggJ3sxfScgLUZvcmNlXCIiLAogICAg" +
  "ICAgICAgICAgICAgICAgIHppcFBhdGguUmVwbGFjZSgiJyIsICInJyIpLAogICAgICAgICAgICAgICAgICAgIGV4dHJhY3REaXIu" +
  "UmVwbGFjZSgiJyIsICInJyIpCiAgICAgICAgICAgICAgICApOwogICAgICAgICAgICAgICAgcHNpLldpbmRvd1N0eWxlID0gUHJv" +
  "Y2Vzc1dpbmRvd1N0eWxlLkhpZGRlbjsKICAgICAgICAgICAgICAgIHBzaS5DcmVhdGVOb1dpbmRvdyA9IHRydWU7CiAgICAgICAg" +
  "ICAgICAgICB1c2luZyAoUHJvY2VzcyBwID0gUHJvY2Vzcy5TdGFydChwc2kpKQogICAgICAgICAgICAgICAgewogICAgICAgICAg" +
  "ICAgICAgICAgIGlmIChwICE9IG51bGwpIHAuV2FpdEZvckV4aXQoMzAwMDApOwogICAgICAgICAgICAgICAgfQoKICAgICAgICAg" +
  "ICAgICAgIHN0cmluZ1tdIGZvdW5kID0gRGlyZWN0b3J5LkdldEZpbGVzKGV4dHJhY3REaXIsICJTdW1hdHJhUERGKi5leGUiLCBT" +
  "ZWFyY2hPcHRpb24uQWxsRGlyZWN0b3JpZXMpOwogICAgICAgICAgICAgICAgaWYgKGZvdW5kLkxlbmd0aCA+IDApCiAgICAgICAg" +
  "ICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgRmlsZS5Db3B5KGZvdW5kWzBdLCBvdXRFeGUsIHRydWUpOwogICAgICAgICAg" +
  "ICAgICAgfQoKICAgICAgICAgICAgICAgIHRyeSB7IGlmIChGaWxlLkV4aXN0cyh6aXBQYXRoKSkgRmlsZS5EZWxldGUoemlwUGF0" +
  "aCk7IH0gY2F0Y2ggeyB9CiAgICAgICAgICAgICAgICB0cnkgeyBpZiAoRGlyZWN0b3J5LkV4aXN0cyhleHRyYWN0RGlyKSkgRGly" +
  "ZWN0b3J5LkRlbGV0ZShleHRyYWN0RGlyLCB0cnVlKTsgfSBjYXRjaCB7IH0KCiAgICAgICAgICAgICAgICBpZiAoRmlsZS5FeGlz" +
  "dHMob3V0RXhlKSkgcmV0dXJuIG91dEV4ZTsKICAgICAgICAgICAgfQogICAgICAgICAgICBjYXRjaCB7IH0KICAgICAgICAgICAg" +
  "cmV0dXJuIG51bGw7CiAgICAgICAgfQoKICAgICAgICBwcml2YXRlIHN0YXRpYyBzdHJpbmcgRmluZEFkb2JlUmVhZGVyKCkKICAg" +
  "ICAgICB7CiAgICAgICAgICAgIHN0cmluZ1tdIGNhbmRpZGF0ZXMgPSBuZXcgc3RyaW5nW10gewogICAgICAgICAgICAgICAgUGF0" +
  "aC5Db21iaW5lKEVudmlyb25tZW50LkdldEZvbGRlclBhdGgoRW52aXJvbm1lbnQuU3BlY2lhbEZvbGRlci5Qcm9ncmFtRmlsZXMp" +
  "LCBAIkFkb2JlXEFjcm9iYXQgRENcQWNyb2JhdFxBY3JvYmF0LmV4ZSIpLAogICAgICAgICAgICAgICAgUGF0aC5Db21iaW5lKEVu" +
  "dmlyb25tZW50LkdldEZvbGRlclBhdGgoRW52aXJvbm1lbnQuU3BlY2lhbEZvbGRlci5Qcm9ncmFtRmlsZXNYODYpLCBAIkFkb2Jl" +
  "XEFjcm9iYXQgUmVhZGVyIERDXFJlYWRlclxBY3JvUmQzMi5leGUiKSwKICAgICAgICAgICAgICAgIFBhdGguQ29tYmluZShFbnZp" +
  "cm9ubWVudC5HZXRGb2xkZXJQYXRoKEVudmlyb25tZW50LlNwZWNpYWxGb2xkZXIuUHJvZ3JhbUZpbGVzKSwgQCJBZG9iZVxBY3Jv" +
  "YmF0IFJlYWRlciBEQ1xSZWFkZXJcQWNyb1JkMzIuZXhlIikKICAgICAgICAgICAgfTsKICAgICAgICAgICAgZm9yZWFjaCAoc3Ry" +
  "aW5nIGMgaW4gY2FuZGlkYXRlcykKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgaWYgKCFzdHJpbmcuSXNOdWxsT3JFbXB0" +
  "eShjKSAmJiBGaWxlLkV4aXN0cyhjKSkgcmV0dXJuIGM7CiAgICAgICAgICAgIH0KICAgICAgICAgICAgcmV0dXJuIG51bGw7CiAg" +
  "ICAgICAgfQoKICAgICAgICBwdWJsaWMgc3RhdGljIHZvaWQgUHJpbnRGaWxlKHN0cmluZyBmaWxlUGF0aCwgc3RyaW5nIHByaW50" +
  "ZXJOYW1lLCBpbnQgY29waWVzLCBib29sIGlzQ29sb3IsIGJvb2wgaXNEdXBsZXgsIHN0cmluZyBwYXBlclNpemUpCiAgICAgICAg" +
  "ewogICAgICAgICAgICBpZiAoY29waWVzIDwgMSkgY29waWVzID0gMTsKICAgICAgICAgICAgc3RyaW5nIHRhcmdldFByaW50ZXIg" +
  "PSBQaWNrUGh5c2ljYWxQcmludGVyKHByaW50ZXJOYW1lKTsKICAgICAgICAgICAgaWYgKHN0cmluZy5Jc051bGxPckVtcHR5KHRh" +
  "cmdldFByaW50ZXIpKQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICB0aHJvdyBuZXcgRXhjZXB0aW9uKCJObyBwaHlzaWNh" +
  "bCBwcmludGVyIGZvdW5kICh2aXJ0dWFsIFBERi9YUFMvT25lTm90ZSBwcmludGVycyBhcmUgYmxvY2tlZCB0byBwcmV2ZW50IFNh" +
  "dmUtQXMgcG9wdXBzKS4iKTsKICAgICAgICAgICAgfQoKICAgICAgICAgICAgc3RyaW5nIGV4dCA9IChQYXRoLkdldEV4dGVuc2lv" +
  "bihmaWxlUGF0aCkgPz8gIiIpLlRvTG93ZXJJbnZhcmlhbnQoKTsKICAgICAgICAgICAgYm9vbCBpc0ltYWdlID0gKGV4dCA9PSAi" +
  "LnBuZyIgfHwgZXh0ID09ICIuanBnIiB8fCBleHQgPT0gIi5qcGVnIiB8fCBleHQgPT0gIi5ibXAiIHx8IGV4dCA9PSAiLmdpZiIp" +
  "OwoKICAgICAgICAgICAgaWYgKGlzSW1hZ2UpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIHVzaW5nIChJbWFnZSBpbWcg" +
  "PSBJbWFnZS5Gcm9tRmlsZShmaWxlUGF0aCkpCiAgICAgICAgICAgICAgICB1c2luZyAoUHJpbnREb2N1bWVudCBkb2MgPSBuZXcg" +
  "UHJpbnREb2N1bWVudCgpKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIGRvYy5QcmludGVyU2V0dGluZ3Mu" +
  "UHJpbnRlck5hbWUgPSB0YXJnZXRQcmludGVyOwogICAgICAgICAgICAgICAgICAgIGRvYy5QcmludGVyU2V0dGluZ3MuQ29waWVz" +
  "ID0gKHNob3J0KU1hdGguTWluKDk5LCBjb3BpZXMpOwogICAgICAgICAgICAgICAgICAgIGRvYy5EZWZhdWx0UGFnZVNldHRpbmdz" +
  "LkNvbG9yID0gaXNDb2xvcjsKICAgICAgICAgICAgICAgICAgICBpZiAoaXNEdXBsZXggJiYgZG9jLlByaW50ZXJTZXR0aW5ncy5D" +
  "YW5EdXBsZXgpCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICBkb2MuUHJpbnRlclNldHRpbmdz" +
  "LkR1cGxleCA9IER1cGxleC5WZXJ0aWNhbDsKICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICAgICAgaWYgKCFz" +
  "dHJpbmcuSXNOdWxsT3JFbXB0eShwYXBlclNpemUpKQogICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAg" +
  "ICAgZm9yZWFjaCAoUGFwZXJTaXplIHBzIGluIGRvYy5QcmludGVyU2V0dGluZ3MuUGFwZXJTaXplcykKICAgICAgICAgICAgICAg" +
  "ICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICAgICAgaWYgKHN0cmluZy5FcXVhbHMocHMuUGFwZXJOYW1lLCBwYXBl" +
  "clNpemUsIFN0cmluZ0NvbXBhcmlzb24uT3JkaW5hbElnbm9yZUNhc2UpIHx8CiAgICAgICAgICAgICAgICAgICAgICAgICAgICAg" +
  "ICAgKHBhcGVyU2l6ZSA9PSAiQTQiICYmIHBzLktpbmQgPT0gUGFwZXJLaW5kLkE0KSB8fAogICAgICAgICAgICAgICAgICAgICAg" +
  "ICAgICAgICAgIChwYXBlclNpemUgPT0gIkxlZ2FsIiAmJiBwcy5LaW5kID09IFBhcGVyS2luZC5MZWdhbCkgfHwKICAgICAgICAg" +
  "ICAgICAgICAgICAgICAgICAgICAgICAocGFwZXJTaXplID09ICJBMyIgJiYgcHMuS2luZCA9PSBQYXBlcktpbmQuQTMpKQogICAg" +
  "ICAgICAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIGRvYy5EZWZhdWx0UGFnZVNl" +
  "dHRpbmdzLlBhcGVyU2l6ZSA9IHBzOwogICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIGJyZWFrOwogICAgICAgICAgICAg" +
  "ICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAg" +
  "ICAgICAgICAgIGRvYy5QcmludENvbnRyb2xsZXIgPSBuZXcgU3RhbmRhcmRQcmludENvbnRyb2xsZXIoKTsKICAgICAgICAgICAg" +
  "ICAgICAgICBkb2MuUHJpbnRQYWdlICs9IGRlbGVnYXRlIChvYmplY3Qgc2VuZGVyLCBQcmludFBhZ2VFdmVudEFyZ3MgZSkKICAg" +
  "ICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgIFJlY3RhbmdsZSBtID0gZS5NYXJnaW5Cb3VuZHM7CiAg" +
  "ICAgICAgICAgICAgICAgICAgICAgIGlmIChpbWcuV2lkdGggPiBpbWcuSGVpZ2h0ICYmIG0uSGVpZ2h0ID4gbS5XaWR0aCkKICAg" +
  "ICAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICAgICAgZS5QYWdlU2V0dGluZ3MuTGFuZHNjYXBl" +
  "ID0gdHJ1ZTsKICAgICAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgICAgICAgICBmbG9hdCByYXRpbyA9IE1h" +
  "dGguTWluKChmbG9hdCltLldpZHRoIC8gaW1nLldpZHRoLCAoZmxvYXQpbS5IZWlnaHQgLyBpbWcuSGVpZ2h0KTsKICAgICAgICAg" +
  "ICAgICAgICAgICAgICAgaW50IHcgPSAoaW50KShpbWcuV2lkdGggKiByYXRpbyk7CiAgICAgICAgICAgICAgICAgICAgICAgIGlu" +
  "dCBoID0gKGludCkoaW1nLkhlaWdodCAqIHJhdGlvKTsKICAgICAgICAgICAgICAgICAgICAgICAgaW50IHggPSBtLkxlZnQgKyAo" +
  "bS5XaWR0aCAtIHcpIC8gMjsKICAgICAgICAgICAgICAgICAgICAgICAgaW50IHkgPSBtLlRvcCArIChtLkhlaWdodCAtIGgpIC8g" +
  "MjsKICAgICAgICAgICAgICAgICAgICAgICAgZS5HcmFwaGljcy5EcmF3SW1hZ2UoaW1nLCBuZXcgUmVjdGFuZ2xlKHgsIHksIHcs" +
  "IGgpKTsKICAgICAgICAgICAgICAgICAgICAgICAgZS5IYXNNb3JlUGFnZXMgPSBmYWxzZTsKICAgICAgICAgICAgICAgICAgICB9" +
  "OwogICAgICAgICAgICAgICAgICAgIGRvYy5QcmludCgpOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgcmV0dXJu" +
  "OwogICAgICAgICAgICB9CgogICAgICAgICAgICBpZiAoZXh0ID09ICIucGRmIikKICAgICAgICAgICAgewogICAgICAgICAgICAg" +
  "ICAgc3RyaW5nIHN1bWF0cmEgPSBFbnN1cmVTdW1hdHJhUGRmKCk7CiAgICAgICAgICAgICAgICBpZiAoIXN0cmluZy5Jc051bGxP" +
  "ckVtcHR5KHN1bWF0cmEpKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIHN0cmluZyBzZXR0aW5ncyA9IGNv" +
  "cGllcyArICJ4LGZpdCI7CiAgICAgICAgICAgICAgICAgICAgc2V0dGluZ3MgKz0gaXNDb2xvciA/ICIsY29sb3IiIDogIixtb25v" +
  "Y2hyb21lIjsKICAgICAgICAgICAgICAgICAgICBpZiAoaXNEdXBsZXgpIHNldHRpbmdzICs9ICIsZHVwbGV4bG9uZyI7CiAgICAg" +
  "ICAgICAgICAgICAgICAgaWYgKCFzdHJpbmcuSXNOdWxsT3JFbXB0eShwYXBlclNpemUpKSBzZXR0aW5ncyArPSAiLHBhcGVyPSIg" +
  "KyBwYXBlclNpemU7CgogICAgICAgICAgICAgICAgICAgIFByb2Nlc3NTdGFydEluZm8gcHNpID0gbmV3IFByb2Nlc3NTdGFydElu" +
  "Zm8oKTsKICAgICAgICAgICAgICAgICAgICBwc2kuRmlsZU5hbWUgPSBzdW1hdHJhOwogICAgICAgICAgICAgICAgICAgIHBzaS5B" +
  "cmd1bWVudHMgPSBzdHJpbmcuRm9ybWF0KCItcHJpbnQtdG8gXCJ7MH1cIiAtcHJpbnQtc2V0dGluZ3MgXCJ7MX1cIiAtc2lsZW50" +
  "IFwiezJ9XCIiLCB0YXJnZXRQcmludGVyLCBzZXR0aW5ncywgZmlsZVBhdGgpOwogICAgICAgICAgICAgICAgICAgIHBzaS5XaW5k" +
  "b3dTdHlsZSA9IFByb2Nlc3NXaW5kb3dTdHlsZS5IaWRkZW47CiAgICAgICAgICAgICAgICAgICAgcHNpLkNyZWF0ZU5vV2luZG93" +
  "ID0gdHJ1ZTsKICAgICAgICAgICAgICAgICAgICB1c2luZyAoUHJvY2VzcyBwcm9jID0gUHJvY2Vzcy5TdGFydChwc2kpKQogICAg" +
  "ICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgaWYgKHByb2MgIT0gbnVsbCkgcHJvYy5XYWl0Rm9yRXhp" +
  "dCg2MDAwMCk7CiAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgICAgIHJldHVybjsKICAgICAgICAgICAgICAg" +
  "IH0KCiAgICAgICAgICAgICAgICBzdHJpbmcgYWRvYmUgPSBGaW5kQWRvYmVSZWFkZXIoKTsKICAgICAgICAgICAgICAgIGlmICgh" +
  "c3RyaW5nLklzTnVsbE9yRW1wdHkoYWRvYmUpKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIGZvciAoaW50" +
  "IGkgPSAwOyBpIDwgY29waWVzOyBpKyspCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICBQcm9j" +
  "ZXNzU3RhcnRJbmZvIHBzaSA9IG5ldyBQcm9jZXNzU3RhcnRJbmZvKCk7CiAgICAgICAgICAgICAgICAgICAgICAgIHBzaS5GaWxl" +
  "TmFtZSA9IGFkb2JlOwogICAgICAgICAgICAgICAgICAgICAgICBwc2kuQXJndW1lbnRzID0gc3RyaW5nLkZvcm1hdCgiL24gL3Qg" +
  "XCJ7MH1cIiBcInsxfVwiIiwgZmlsZVBhdGgsIHRhcmdldFByaW50ZXIpOwogICAgICAgICAgICAgICAgICAgICAgICBwc2kuV2lu" +
  "ZG93U3R5bGUgPSBQcm9jZXNzV2luZG93U3R5bGUuSGlkZGVuOwogICAgICAgICAgICAgICAgICAgICAgICBwc2kuQ3JlYXRlTm9X" +
  "aW5kb3cgPSB0cnVlOwogICAgICAgICAgICAgICAgICAgICAgICB1c2luZyAoUHJvY2VzcyBwcm9jID0gUHJvY2Vzcy5TdGFydChw" +
  "c2kpKQogICAgICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICBpZiAocHJvYyAhPSBudWxs" +
  "KSBwcm9jLldhaXRGb3JFeGl0KDQ1MDAwKTsKICAgICAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgICAgIH0K" +
  "ICAgICAgICAgICAgICAgICAgICByZXR1cm47CiAgICAgICAgICAgICAgICB9CgogICAgICAgICAgICAgICAgdGhyb3cgbmV3IEV4" +
  "Y2VwdGlvbigiU2lsZW50IFBERiBlbmdpbmUgKFN1bWF0cmFQREYpIGNvdWxkIG5vdCBiZSBkb3dubG9hZGVkLiBDaGVjayBpbnRl" +
  "cm5ldCBjb25uZWN0aW9uLiIpOwogICAgICAgICAgICB9CgogICAgICAgICAgICB0aHJvdyBuZXcgRXhjZXB0aW9uKCJVbnN1cHBv" +
  "cnRlZCBmaWxlIHR5cGUgZm9yIHNpbGVudCBhdXRvLXByaW50OiAiICsgZXh0KTsKICAgICAgICB9CiAgICB9CgogICAgaW50ZXJu" +
  "YWwgc3RhdGljIGNsYXNzIE11ZHJvbkFwaQogICAgewogICAgICAgIHByaXZhdGUgc3RhdGljIHJlYWRvbmx5IEphdmFTY3JpcHRT" +
  "ZXJpYWxpemVyIEpzb24gPSBuZXcgSmF2YVNjcmlwdFNlcmlhbGl6ZXIoKTsKCiAgICAgICAgc3RhdGljIE11ZHJvbkFwaSgpCiAg" +
  "ICAgICAgewogICAgICAgICAgICB0cnkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgLy8gRW5hYmxlIFRMUyAxLjIgKyBU" +
  "TFMgMS4xICsgVExTIDEuMAogICAgICAgICAgICAgICAgU2VydmljZVBvaW50TWFuYWdlci5TZWN1cml0eVByb3RvY29sID0gKFNl" +
  "Y3VyaXR5UHJvdG9jb2xUeXBlKSgzMDcyIHwgNzY4IHwgMTkyKTsKICAgICAgICAgICAgfQogICAgICAgICAgICBjYXRjaAogICAg" +
  "ICAgICAgICB7CiAgICAgICAgICAgICAgICB0cnkgeyBTZXJ2aWNlUG9pbnRNYW5hZ2VyLlNlY3VyaXR5UHJvdG9jb2wgPSAoU2Vj" +
  "dXJpdHlQcm90b2NvbFR5cGUpMzA3MjsgfSBjYXRjaCB7IH0KICAgICAgICAgICAgfQogICAgICAgICAgICBKc29uLk1heEpzb25M" +
  "ZW5ndGggPSAyMCAqIDEwMjQgKiAxMDI0OwogICAgICAgIH0KCiAgICAgICAgcHJpdmF0ZSBzdGF0aWMgdm9pZCBBcHBseUF1dGhI" +
  "ZWFkZXJzKEh0dHBXZWJSZXF1ZXN0IHJlcSwgc3RyaW5nIGRldmljZUlkLCBzdHJpbmcgZGV2aWNlVG9rZW4pCiAgICAgICAgewog" +
  "ICAgICAgICAgICBpZiAoIXN0cmluZy5Jc051bGxPckVtcHR5KGRldmljZUlkKSkKICAgICAgICAgICAgewogICAgICAgICAgICAg" +
  "ICAgcmVxLkhlYWRlcnMuQWRkKCJ4LWRldmljZS1pZCIsIGRldmljZUlkKTsKICAgICAgICAgICAgfQogICAgICAgICAgICBpZiAo" +
  "IXN0cmluZy5Jc051bGxPckVtcHR5KGRldmljZVRva2VuKSkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgcmVxLkhlYWRl" +
  "cnMuQWRkKCJ4LWRldmljZS10b2tlbiIsIGRldmljZVRva2VuKTsKICAgICAgICAgICAgICAgIHJlcS5IZWFkZXJzLkFkZCgiQXV0" +
  "aG9yaXphdGlvbiIsICJCZWFyZXIgIiArIGRldmljZVRva2VuKTsKICAgICAgICAgICAgfQogICAgICAgIH0KCiAgICAgICAgcHVi" +
  "bGljIHN0YXRpYyBEaWN0aW9uYXJ5PHN0cmluZywgb2JqZWN0PiBQb3N0SnNvbihzdHJpbmcgdXJsLCBvYmplY3QgcGF5bG9hZCwg" +
  "c3RyaW5nIGRldmljZUlkLCBzdHJpbmcgZGV2aWNlVG9rZW4sIG91dCBzdHJpbmcgZXJyb3JNc2cpCiAgICAgICAgewogICAgICAg" +
  "ICAgICBlcnJvck1zZyA9ICIiOwogICAgICAgICAgICB0cnkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgc3RyaW5nIGJv" +
  "ZHkgPSBKc29uLlNlcmlhbGl6ZShwYXlsb2FkKTsKICAgICAgICAgICAgICAgIGJ5dGVbXSBieXRlcyA9IEVuY29kaW5nLlVURjgu" +
  "R2V0Qnl0ZXMoYm9keSk7CiAgICAgICAgICAgICAgICBIdHRwV2ViUmVxdWVzdCByZXEgPSAoSHR0cFdlYlJlcXVlc3QpV2ViUmVx" +
  "dWVzdC5DcmVhdGUodXJsKTsKICAgICAgICAgICAgICAgIHJlcS5NZXRob2QgPSAiUE9TVCI7CiAgICAgICAgICAgICAgICByZXEu" +
  "Q29udGVudFR5cGUgPSAiYXBwbGljYXRpb24vanNvbjsgY2hhcnNldD11dGYtOCI7CiAgICAgICAgICAgICAgICByZXEuQ29udGVu" +
  "dExlbmd0aCA9IGJ5dGVzLkxlbmd0aDsKICAgICAgICAgICAgICAgIHJlcS5UaW1lb3V0ID0gMjAwMDA7CiAgICAgICAgICAgICAg" +
  "ICByZXEuUmVhZFdyaXRlVGltZW91dCA9IDIwMDAwOwogICAgICAgICAgICAgICAgQXBwbHlBdXRoSGVhZGVycyhyZXEsIGRldmlj" +
  "ZUlkLCBkZXZpY2VUb2tlbik7CiAgICAgICAgICAgICAgICB1c2luZyAoU3RyZWFtIHN0ID0gcmVxLkdldFJlcXVlc3RTdHJlYW0o" +
  "KSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBzdC5Xcml0ZShieXRlcywgMCwgYnl0ZXMuTGVuZ3RoKTsK" +
  "ICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIHVzaW5nIChIdHRwV2ViUmVzcG9uc2UgcmVzcCA9IChIdHRwV2ViUmVz" +
  "cG9uc2UpcmVxLkdldFJlc3BvbnNlKCkpCiAgICAgICAgICAgICAgICB1c2luZyAoU3RyZWFtUmVhZGVyIHNyID0gbmV3IFN0cmVh" +
  "bVJlYWRlcihyZXNwLkdldFJlc3BvbnNlU3RyZWFtKCksIEVuY29kaW5nLlVURjgpKQogICAgICAgICAgICAgICAgewogICAgICAg" +
  "ICAgICAgICAgICAgIHN0cmluZyB0ZXh0ID0gc3IuUmVhZFRvRW5kKCk7CiAgICAgICAgICAgICAgICAgICAgcmV0dXJuIEpzb24u" +
  "RGVzZXJpYWxpemU8RGljdGlvbmFyeTxzdHJpbmcsIG9iamVjdD4+KHRleHQpOwogICAgICAgICAgICAgICAgfQogICAgICAgICAg" +
  "ICB9CiAgICAgICAgICAgIGNhdGNoIChXZWJFeGNlcHRpb24gd2V4KQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBlcnJv" +
  "ck1zZyA9IEV4dHJhY3RXZWJFcnJvcih3ZXgpOwogICAgICAgICAgICAgICAgcmV0dXJuIG51bGw7CiAgICAgICAgICAgIH0KICAg" +
  "ICAgICAgICAgY2F0Y2ggKEV4Y2VwdGlvbiBleCkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgZXJyb3JNc2cgPSBleC5N" +
  "ZXNzYWdlOwogICAgICAgICAgICAgICAgcmV0dXJuIG51bGw7CiAgICAgICAgICAgIH0KICAgICAgICB9CgogICAgICAgIHB1Ymxp" +
  "YyBzdGF0aWMgRGljdGlvbmFyeTxzdHJpbmcsIG9iamVjdD4gR2V0SnNvbihzdHJpbmcgdXJsLCBzdHJpbmcgZGV2aWNlSWQsIHN0" +
  "cmluZyBkZXZpY2VUb2tlbiwgb3V0IHN0cmluZyBlcnJvck1zZykKICAgICAgICB7CiAgICAgICAgICAgIGVycm9yTXNnID0gIiI7" +
  "CiAgICAgICAgICAgIHRyeQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBIdHRwV2ViUmVxdWVzdCByZXEgPSAoSHR0cFdl" +
  "YlJlcXVlc3QpV2ViUmVxdWVzdC5DcmVhdGUodXJsKTsKICAgICAgICAgICAgICAgIHJlcS5NZXRob2QgPSAiR0VUIjsKICAgICAg" +
  "ICAgICAgICAgIHJlcS5UaW1lb3V0ID0gMjAwMDA7CiAgICAgICAgICAgICAgICBBcHBseUF1dGhIZWFkZXJzKHJlcSwgZGV2aWNl" +
  "SWQsIGRldmljZVRva2VuKTsKICAgICAgICAgICAgICAgIHVzaW5nIChIdHRwV2ViUmVzcG9uc2UgcmVzcCA9IChIdHRwV2ViUmVz" +
  "cG9uc2UpcmVxLkdldFJlc3BvbnNlKCkpCiAgICAgICAgICAgICAgICB1c2luZyAoU3RyZWFtUmVhZGVyIHNyID0gbmV3IFN0cmVh" +
  "bVJlYWRlcihyZXNwLkdldFJlc3BvbnNlU3RyZWFtKCksIEVuY29kaW5nLlVURjgpKQogICAgICAgICAgICAgICAgewogICAgICAg" +
  "ICAgICAgICAgICAgIHN0cmluZyB0ZXh0ID0gc3IuUmVhZFRvRW5kKCk7CiAgICAgICAgICAgICAgICAgICAgcmV0dXJuIEpzb24u" +
  "RGVzZXJpYWxpemU8RGljdGlvbmFyeTxzdHJpbmcsIG9iamVjdD4+KHRleHQpOwogICAgICAgICAgICAgICAgfQogICAgICAgICAg" +
  "ICB9CiAgICAgICAgICAgIGNhdGNoIChXZWJFeGNlcHRpb24gd2V4KQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBlcnJv" +
  "ck1zZyA9IEV4dHJhY3RXZWJFcnJvcih3ZXgpOwogICAgICAgICAgICAgICAgcmV0dXJuIG51bGw7CiAgICAgICAgICAgIH0KICAg" +
  "ICAgICAgICAgY2F0Y2ggKEV4Y2VwdGlvbiBleCkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgZXJyb3JNc2cgPSBleC5N" +
  "ZXNzYWdlOwogICAgICAgICAgICAgICAgcmV0dXJuIG51bGw7CiAgICAgICAgICAgIH0KICAgICAgICB9CgogICAgICAgIHB1Ymxp" +
  "YyBzdGF0aWMgc3RyaW5nIERvd25sb2FkRmlsZShzdHJpbmcgdXJsLCBzdHJpbmcgb3V0UGF0aCwgc3RyaW5nIGRldmljZUlkLCBz" +
  "dHJpbmcgZGV2aWNlVG9rZW4pCiAgICAgICAgewogICAgICAgICAgICBIdHRwV2ViUmVxdWVzdCByZXEgPSAoSHR0cFdlYlJlcXVl" +
  "c3QpV2ViUmVxdWVzdC5DcmVhdGUodXJsKTsKICAgICAgICAgICAgcmVxLk1ldGhvZCA9ICJHRVQiOwogICAgICAgICAgICByZXEu" +
  "VGltZW91dCA9IDYwMDAwOwogICAgICAgICAgICBBcHBseUF1dGhIZWFkZXJzKHJlcSwgZGV2aWNlSWQsIGRldmljZVRva2VuKTsK" +
  "ICAgICAgICAgICAgdXNpbmcgKEh0dHBXZWJSZXNwb25zZSByZXNwID0gKEh0dHBXZWJSZXNwb25zZSlyZXEuR2V0UmVzcG9uc2Uo" +
  "KSkKICAgICAgICAgICAgdXNpbmcgKFN0cmVhbSBpbnB1dCA9IHJlc3AuR2V0UmVzcG9uc2VTdHJlYW0oKSkKICAgICAgICAgICAg" +
  "dXNpbmcgKEZpbGVTdHJlYW0gb3V0cHV0ID0gbmV3IEZpbGVTdHJlYW0ob3V0UGF0aCwgRmlsZU1vZGUuQ3JlYXRlLCBGaWxlQWNj" +
  "ZXNzLldyaXRlKSkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgYnl0ZVtdIGJ1ZiA9IG5ldyBieXRlWzE2Mzg0XTsKICAg" +
  "ICAgICAgICAgICAgIGludCBuOwogICAgICAgICAgICAgICAgd2hpbGUgKChuID0gaW5wdXQuUmVhZChidWYsIDAsIGJ1Zi5MZW5n" +
  "dGgpKSA+IDApCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgb3V0cHV0LldyaXRlKGJ1ZiwgMCwgbik7CiAg" +
  "ICAgICAgICAgICAgICB9CiAgICAgICAgICAgIH0KICAgICAgICAgICAgcmV0dXJuIG91dFBhdGg7CiAgICAgICAgfQoKICAgICAg" +
  "ICBwcml2YXRlIHN0YXRpYyBzdHJpbmcgRXh0cmFjdFdlYkVycm9yKFdlYkV4Y2VwdGlvbiB3ZXgpCiAgICAgICAgewogICAgICAg" +
  "ICAgICB0cnkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgaWYgKHdleC5SZXNwb25zZSAhPSBudWxsKQogICAgICAgICAg" +
  "ICAgICAgewogICAgICAgICAgICAgICAgICAgIHVzaW5nIChTdHJlYW1SZWFkZXIgc3IgPSBuZXcgU3RyZWFtUmVhZGVyKHdleC5S" +
  "ZXNwb25zZS5HZXRSZXNwb25zZVN0cmVhbSgpLCBFbmNvZGluZy5VVEY4KSkKICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAg" +
  "ICAgICAgICAgICAgICAgIHN0cmluZyB0ZXh0ID0gc3IuUmVhZFRvRW5kKCk7CiAgICAgICAgICAgICAgICAgICAgICAgIHRyeQog" +
  "ICAgICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICBEaWN0aW9uYXJ5PHN0cmluZywgb2Jq" +
  "ZWN0PiBvYmogPSBKc29uLkRlc2VyaWFsaXplPERpY3Rpb25hcnk8c3RyaW5nLCBvYmplY3Q+Pih0ZXh0KTsKICAgICAgICAgICAg" +
  "ICAgICAgICAgICAgICAgIGlmIChvYmogIT0gbnVsbCAmJiBvYmouQ29udGFpbnNLZXkoImVycm9yIikgJiYgb2JqWyJlcnJvciJd" +
  "ICE9IG51bGwpCiAgICAgICAgICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgcmV0" +
  "dXJuIENvbnZlcnQuVG9TdHJpbmcob2JqWyJlcnJvciJdKTsKICAgICAgICAgICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAg" +
  "ICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgICAgICAgICBjYXRjaCB7IH0KICAgICAgICAgICAgICAgICAgICAgICAg" +
  "aWYgKCFzdHJpbmcuSXNOdWxsT3JFbXB0eSh0ZXh0KSkgcmV0dXJuIHRleHQ7CiAgICAgICAgICAgICAgICAgICAgfQogICAgICAg" +
  "ICAgICAgICAgfQogICAgICAgICAgICB9CiAgICAgICAgICAgIGNhdGNoIHsgfQogICAgICAgICAgICByZXR1cm4gd2V4Lk1lc3Nh" +
  "Z2U7CiAgICAgICAgfQogICAgfQoKICAgIHB1YmxpYyBjbGFzcyBQYWlyaW5nRm9ybSA6IEZvcm0KICAgIHsKICAgICAgICBwcml2" +
  "YXRlIFRleHRCb3ggdHh0U2VydmVyOwogICAgICAgIHByaXZhdGUgVGV4dEJveCB0eHRDb2RlOwogICAgICAgIHByaXZhdGUgTGFi" +
  "ZWwgbGJsRXJyb3I7CiAgICAgICAgcHJpdmF0ZSBCdXR0b24gYnRuQ29ubmVjdDsKICAgICAgICBwdWJsaWMgQWdlbnRDb25maWcg" +
  "UmVzdWx0Q29uZmlnOwoKICAgICAgICBwdWJsaWMgUGFpcmluZ0Zvcm0oQWdlbnRDb25maWcgaW5pdGlhbCkKICAgICAgICB7CiAg" +
  "ICAgICAgICAgIFRleHQgPSAiTXVkcm9uIFByaW50IEFnZW50IjsKICAgICAgICAgICAgRm9ybUJvcmRlclN0eWxlID0gRm9ybUJv" +
  "cmRlclN0eWxlLkZpeGVkRGlhbG9nOwogICAgICAgICAgICBNYXhpbWl6ZUJveCA9IGZhbHNlOwogICAgICAgICAgICBNaW5pbWl6" +
  "ZUJveCA9IGZhbHNlOwogICAgICAgICAgICBTdGFydFBvc2l0aW9uID0gRm9ybVN0YXJ0UG9zaXRpb24uQ2VudGVyU2NyZWVuOwog" +
  "ICAgICAgICAgICBDbGllbnRTaXplID0gbmV3IFNpemUoNDMwLCAyNjApOwogICAgICAgICAgICBCYWNrQ29sb3IgPSBDb2xvci5X" +
  "aGl0ZTsKICAgICAgICAgICAgRm9udCA9IG5ldyBGb250KCJTZWdvZSBVSSIsIDkuNWYsIEZvbnRTdHlsZS5SZWd1bGFyKTsKICAg" +
  "ICAgICAgICAgdHJ5IHsgSWNvbiA9IEljb25IZWxwZXIuQ3JlYXRlVHJheUljb24odHJ1ZSk7IH0gY2F0Y2ggeyB9CgogICAgICAg" +
  "ICAgICBMYWJlbCBsYmxUaXRsZSA9IG5ldyBMYWJlbCgpOwogICAgICAgICAgICBsYmxUaXRsZS5UZXh0ID0gIkNvbm5lY3QgQ29t" +
  "cHV0ZXIgdG8gTXVkcm9uIjsKICAgICAgICAgICAgbGJsVGl0bGUuRm9udCA9IG5ldyBGb250KCJTZWdvZSBVSSIsIDEzZiwgRm9u" +
  "dFN0eWxlLkJvbGQpOwogICAgICAgICAgICBsYmxUaXRsZS5Gb3JlQ29sb3IgPSBDb2xvci5Gcm9tQXJnYigzNywgOTksIDIzNSk7" +
  "CiAgICAgICAgICAgIGxibFRpdGxlLkxvY2F0aW9uID0gbmV3IFBvaW50KDI0LCAxOCk7CiAgICAgICAgICAgIGxibFRpdGxlLlNp" +
  "emUgPSBuZXcgU2l6ZSgzODAsIDI4KTsKICAgICAgICAgICAgQ29udHJvbHMuQWRkKGxibFRpdGxlKTsKCiAgICAgICAgICAgIExh" +
  "YmVsIGxibFN1YiA9IG5ldyBMYWJlbCgpOwogICAgICAgICAgICBsYmxTdWIuVGV4dCA9ICJPbmUtdGltZSBzZXR1cC4gQWZ0ZXIg" +
  "Y29ubmVjdGluZywgaXQgcnVucyBhdXRvbWF0aWNhbGx5IG9uIHN0YXJ0dXAuIjsKICAgICAgICAgICAgbGJsU3ViLkZvbnQgPSBu" +
  "ZXcgRm9udCgiU2Vnb2UgVUkiLCA4LjVmLCBGb250U3R5bGUuUmVndWxhcik7CiAgICAgICAgICAgIGxibFN1Yi5Gb3JlQ29sb3Ig" +
  "PSBDb2xvci5Gcm9tQXJnYigxMDAsIDExNiwgMTM5KTsKICAgICAgICAgICAgbGJsU3ViLkxvY2F0aW9uID0gbmV3IFBvaW50KDI1" +
  "LCA0Nik7CiAgICAgICAgICAgIGxibFN1Yi5TaXplID0gbmV3IFNpemUoMzgwLCAxOCk7CiAgICAgICAgICAgIENvbnRyb2xzLkFk" +
  "ZChsYmxTdWIpOwoKICAgICAgICAgICAgTGFiZWwgbGJsU2VydmVyID0gbmV3IExhYmVsKCk7CiAgICAgICAgICAgIGxibFNlcnZl" +
  "ci5UZXh0ID0gIlNlcnZlciBVUkw6IjsKICAgICAgICAgICAgbGJsU2VydmVyLkxvY2F0aW9uID0gbmV3IFBvaW50KDI0LCA3Nik7" +
  "CiAgICAgICAgICAgIGxibFNlcnZlci5TaXplID0gbmV3IFNpemUoMzgwLCAxOCk7CiAgICAgICAgICAgIENvbnRyb2xzLkFkZChs" +
  "YmxTZXJ2ZXIpOwoKICAgICAgICAgICAgdHh0U2VydmVyID0gbmV3IFRleHRCb3goKTsKICAgICAgICAgICAgdHh0U2VydmVyLlRl" +
  "eHQgPSBzdHJpbmcuSXNOdWxsT3JFbXB0eShpbml0aWFsLnNlcnZlclVybCkgPyAiaHR0cHM6Ly9uZXh0c3R1ZGlvLWFscGhhLnZl" +
  "cmNlbC5hcHAiIDogaW5pdGlhbC5zZXJ2ZXJVcmw7CiAgICAgICAgICAgIHR4dFNlcnZlci5Mb2NhdGlvbiA9IG5ldyBQb2ludCgy" +
  "NCwgOTYpOwogICAgICAgICAgICB0eHRTZXJ2ZXIuU2l6ZSA9IG5ldyBTaXplKDM4MiwgMjYpOwogICAgICAgICAgICBDb250cm9s" +
  "cy5BZGQodHh0U2VydmVyKTsKCiAgICAgICAgICAgIExhYmVsIGxibENvZGUgPSBuZXcgTGFiZWwoKTsKICAgICAgICAgICAgbGJs" +
  "Q29kZS5UZXh0ID0gIjYtRGlnaXQgUGFpcmluZyBDb2RlIChEZXZpY2VzIC0+ICsgQ29ubmVjdCBDb21wdXRlcik6IjsKICAgICAg" +
  "ICAgICAgbGJsQ29kZS5Mb2NhdGlvbiA9IG5ldyBQb2ludCgyNCwgMTMwKTsKICAgICAgICAgICAgbGJsQ29kZS5TaXplID0gbmV3" +
  "IFNpemUoMzgwLCAxOCk7CiAgICAgICAgICAgIENvbnRyb2xzLkFkZChsYmxDb2RlKTsKCiAgICAgICAgICAgIHR4dENvZGUgPSBu" +
  "ZXcgVGV4dEJveCgpOwogICAgICAgICAgICB0eHRDb2RlLlRleHQgPSBpbml0aWFsLnBhaXJpbmdDb2RlID8/ICIiOwogICAgICAg" +
  "ICAgICB0eHRDb2RlLkZvbnQgPSBuZXcgRm9udCgiQ29uc29sYXMiLCAxM2YsIEZvbnRTdHlsZS5Cb2xkKTsKICAgICAgICAgICAg" +
  "dHh0Q29kZS5UZXh0QWxpZ24gPSBIb3Jpem9udGFsQWxpZ25tZW50LkNlbnRlcjsKICAgICAgICAgICAgdHh0Q29kZS5NYXhMZW5n" +
  "dGggPSA4OwogICAgICAgICAgICB0eHRDb2RlLkxvY2F0aW9uID0gbmV3IFBvaW50KDI0LCAxNTApOwogICAgICAgICAgICB0eHRD" +
  "b2RlLlNpemUgPSBuZXcgU2l6ZSgzODIsIDMwKTsKICAgICAgICAgICAgQ29udHJvbHMuQWRkKHR4dENvZGUpOwoKICAgICAgICAg" +
  "ICAgbGJsRXJyb3IgPSBuZXcgTGFiZWwoKTsKICAgICAgICAgICAgbGJsRXJyb3IuVGV4dCA9ICIiOwogICAgICAgICAgICBsYmxF" +
  "cnJvci5Gb3JlQ29sb3IgPSBDb2xvci5Gcm9tQXJnYigyMjAsIDM4LCAzOCk7CiAgICAgICAgICAgIGxibEVycm9yLkZvbnQgPSBu" +
  "ZXcgRm9udCgiU2Vnb2UgVUkiLCA4LjVmLCBGb250U3R5bGUuUmVndWxhcik7CiAgICAgICAgICAgIGxibEVycm9yLkxvY2F0aW9u" +
  "ID0gbmV3IFBvaW50KDI0LCAxODQpOwogICAgICAgICAgICBsYmxFcnJvci5TaXplID0gbmV3IFNpemUoMzgyLCAyMCk7CiAgICAg" +
  "ICAgICAgIENvbnRyb2xzLkFkZChsYmxFcnJvcik7CgogICAgICAgICAgICBidG5Db25uZWN0ID0gbmV3IEJ1dHRvbigpOwogICAg" +
  "ICAgICAgICBidG5Db25uZWN0LlRleHQgPSAiQ29ubmVjdCBBZ2VudCI7CiAgICAgICAgICAgIGJ0bkNvbm5lY3QuQmFja0NvbG9y" +
  "ID0gQ29sb3IuRnJvbUFyZ2IoMzcsIDk5LCAyMzUpOwogICAgICAgICAgICBidG5Db25uZWN0LkZvcmVDb2xvciA9IENvbG9yLldo" +
  "aXRlOwogICAgICAgICAgICBidG5Db25uZWN0LkZsYXRTdHlsZSA9IEZsYXRTdHlsZS5GbGF0OwogICAgICAgICAgICBidG5Db25u" +
  "ZWN0LkZsYXRBcHBlYXJhbmNlLkJvcmRlclNpemUgPSAwOwogICAgICAgICAgICBidG5Db25uZWN0LkZvbnQgPSBuZXcgRm9udCgi" +
  "U2Vnb2UgVUkiLCA5LjVmLCBGb250U3R5bGUuQm9sZCk7CiAgICAgICAgICAgIGJ0bkNvbm5lY3QuTG9jYXRpb24gPSBuZXcgUG9p" +
  "bnQoMjQsIDIwOCk7CiAgICAgICAgICAgIGJ0bkNvbm5lY3QuU2l6ZSA9IG5ldyBTaXplKDE5MCwgMzYpOwogICAgICAgICAgICBi" +
  "dG5Db25uZWN0LkNsaWNrICs9IE9uQ29ubmVjdENsaWNrOwogICAgICAgICAgICBDb250cm9scy5BZGQoYnRuQ29ubmVjdCk7Cgog" +
  "ICAgICAgICAgICBCdXR0b24gYnRuQ2FuY2VsID0gbmV3IEJ1dHRvbigpOwogICAgICAgICAgICBidG5DYW5jZWwuVGV4dCA9ICJD" +
  "YW5jZWwiOwogICAgICAgICAgICBidG5DYW5jZWwuRmxhdFN0eWxlID0gRmxhdFN0eWxlLkZsYXQ7CiAgICAgICAgICAgIGJ0bkNh" +
  "bmNlbC5Mb2NhdGlvbiA9IG5ldyBQb2ludCgyMjYsIDIwOCk7CiAgICAgICAgICAgIGJ0bkNhbmNlbC5TaXplID0gbmV3IFNpemUo" +
  "MTgwLCAzNik7CiAgICAgICAgICAgIGJ0bkNhbmNlbC5DbGljayArPSBkZWxlZ2F0ZSB7IERpYWxvZ1Jlc3VsdCA9IERpYWxvZ1Jl" +
  "c3VsdC5DYW5jZWw7IENsb3NlKCk7IH07CiAgICAgICAgICAgIENvbnRyb2xzLkFkZChidG5DYW5jZWwpOwoKICAgICAgICAgICAg" +
  "QWNjZXB0QnV0dG9uID0gYnRuQ29ubmVjdDsKICAgICAgICAgICAgQ2FuY2VsQnV0dG9uID0gYnRuQ2FuY2VsOwogICAgICAgICAg" +
  "ICBSZXN1bHRDb25maWcgPSBpbml0aWFsOwogICAgICAgIH0KCiAgICAgICAgcHJpdmF0ZSB2b2lkIE9uQ29ubmVjdENsaWNrKG9i" +
  "amVjdCBzZW5kZXIsIEV2ZW50QXJncyBlKQogICAgICAgIHsKICAgICAgICAgICAgc3RyaW5nIHNlcnZlciA9IHR4dFNlcnZlci5U" +
  "ZXh0LlRyaW0oKS5UcmltRW5kKCcvJyk7CiAgICAgICAgICAgIHN0cmluZyBjb2RlID0gdHh0Q29kZS5UZXh0LlRyaW0oKS5SZXBs" +
  "YWNlKCIgIiwgIiIpLlJlcGxhY2UoIi0iLCAiIik7CiAgICAgICAgICAgIGlmIChzdHJpbmcuSXNOdWxsT3JFbXB0eShzZXJ2ZXIp" +
  "IHx8ICFzZXJ2ZXIuU3RhcnRzV2l0aCgiaHR0cCIsIFN0cmluZ0NvbXBhcmlzb24uT3JkaW5hbElnbm9yZUNhc2UpKQogICAgICAg" +
  "ICAgICB7CiAgICAgICAgICAgICAgICBsYmxFcnJvci5UZXh0ID0gIlBsZWFzZSBlbnRlciBhIHZhbGlkIFNlcnZlciBVUkwgKGh0" +
  "dHBzOi8vLi4uKS4iOwogICAgICAgICAgICAgICAgcmV0dXJuOwogICAgICAgICAgICB9CiAgICAgICAgICAgIGlmIChjb2RlLkxl" +
  "bmd0aCAhPSA2KQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBsYmxFcnJvci5UZXh0ID0gIlBsZWFzZSBlbnRlciB0aGUg" +
  "Ni1kaWdpdCBwYWlyaW5nIGNvZGUuIjsKICAgICAgICAgICAgICAgIHJldHVybjsKICAgICAgICAgICAgfQoKICAgICAgICAgICAg" +
  "YnRuQ29ubmVjdC5FbmFibGVkID0gZmFsc2U7CiAgICAgICAgICAgIGJ0bkNvbm5lY3QuVGV4dCA9ICJDb25uZWN0aW5nLi4uIjsK" +
  "ICAgICAgICAgICAgbGJsRXJyb3IuVGV4dCA9ICIiOwogICAgICAgICAgICBBcHBsaWNhdGlvbi5Eb0V2ZW50cygpOwoKICAgICAg" +
  "ICAgICAgRGljdGlvbmFyeTxzdHJpbmcsIG9iamVjdD4gcGF5bG9hZCA9IG5ldyBEaWN0aW9uYXJ5PHN0cmluZywgb2JqZWN0Pigp" +
  "OwogICAgICAgICAgICBwYXlsb2FkWyJjb2RlIl0gPSBjb2RlOwogICAgICAgICAgICBwYXlsb2FkWyJkZXZpY2VOYW1lIl0gPSBF" +
  "bnZpcm9ubWVudC5NYWNoaW5lTmFtZTsKICAgICAgICAgICAgcGF5bG9hZFsicGxhdGZvcm0iXSA9ICJXaW5kb3dzIjsKICAgICAg" +
  "ICAgICAgcGF5bG9hZFsiYWdlbnRWZXJzaW9uIl0gPSAiMi4wIjsKICAgICAgICAgICAgcGF5bG9hZFsicHJpbnRlcnMiXSA9IFBy" +
  "aW50ZXJIZWxwZXIuR2V0SW5zdGFsbGVkUHJpbnRlcnMoKTsKCiAgICAgICAgICAgIHN0cmluZyBlcnI7CiAgICAgICAgICAgIERp" +
  "Y3Rpb25hcnk8c3RyaW5nLCBvYmplY3Q+IHJlc3AgPSBNdWRyb25BcGkuUG9zdEpzb24oc2VydmVyICsgIi9hcGkvbXVkcm9uL2Fn" +
  "ZW50L3BhaXIiLCBwYXlsb2FkLCAiIiwgIiIsIG91dCBlcnIpOwogICAgICAgICAgICBpZiAocmVzcCAhPSBudWxsICYmIHJlc3Au" +
  "Q29udGFpbnNLZXkoImRldmljZVRva2VuIikgJiYgcmVzcC5Db250YWluc0tleSgiZGV2aWNlSWQiKSkKICAgICAgICAgICAgewog" +
  "ICAgICAgICAgICAgICAgUmVzdWx0Q29uZmlnLnNlcnZlclVybCA9IHNlcnZlcjsKICAgICAgICAgICAgICAgIFJlc3VsdENvbmZp" +
  "Zy5kZXZpY2VJZCA9IENvbnZlcnQuVG9TdHJpbmcocmVzcFsiZGV2aWNlSWQiXSk7CiAgICAgICAgICAgICAgICBSZXN1bHRDb25m" +
  "aWcuZGV2aWNlVG9rZW4gPSBDb252ZXJ0LlRvU3RyaW5nKHJlc3BbImRldmljZVRva2VuIl0pOwogICAgICAgICAgICAgICAgUmVz" +
  "dWx0Q29uZmlnLnBhaXJpbmdDb2RlID0gIiI7CiAgICAgICAgICAgICAgICBpZiAocmVzcC5Db250YWluc0tleSgic2hvcE5hbWUi" +
  "KSAmJiByZXNwWyJzaG9wTmFtZSJdICE9IG51bGwpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgUmVzdWx0" +
  "Q29uZmlnLnNob3BOYW1lID0gQ29udmVydC5Ub1N0cmluZyhyZXNwWyJzaG9wTmFtZSJdKTsKICAgICAgICAgICAgICAgIH0KICAg" +
  "ICAgICAgICAgICAgIENvbmZpZ1N0b3JlLlNhdmUoUmVzdWx0Q29uZmlnKTsKICAgICAgICAgICAgICAgIFN5c3RlbUludGVncmF0" +
  "aW9uLlJlZ2lzdGVyUGVybWFuZW50SW5zdGFsbCgpOwogICAgICAgICAgICAgICAgRGlhbG9nUmVzdWx0ID0gRGlhbG9nUmVzdWx0" +
  "Lk9LOwogICAgICAgICAgICAgICAgQ2xvc2UoKTsKICAgICAgICAgICAgfQogICAgICAgICAgICBlbHNlCiAgICAgICAgICAgIHsK" +
  "ICAgICAgICAgICAgICAgIGJ0bkNvbm5lY3QuRW5hYmxlZCA9IHRydWU7CiAgICAgICAgICAgICAgICBidG5Db25uZWN0LlRleHQg" +
  "PSAiQ29ubmVjdCBBZ2VudCI7CiAgICAgICAgICAgICAgICBsYmxFcnJvci5UZXh0ID0gc3RyaW5nLklzTnVsbE9yRW1wdHkoZXJy" +
  "KSA/ICJDb25uZWN0aW9uIGZhaWxlZC4gQ2hlY2sgY29kZSAmIGludGVybmV0LiIgOiBlcnI7CiAgICAgICAgICAgIH0KICAgICAg" +
  "ICB9CiAgICB9CgogICAgcHVibGljIGNsYXNzIFN0YXR1c0Zvcm0gOiBGb3JtCiAgICB7CiAgICAgICAgcHJpdmF0ZSBMYWJlbCBs" +
  "YmxTdGF0dXM7CiAgICAgICAgcHJpdmF0ZSBMYWJlbCBsYmxQcmludGVyczsKICAgICAgICBwcml2YXRlIEJ1dHRvbiBidG5QYXVz" +
  "ZTsKICAgICAgICBwcml2YXRlIEFnZW50Q29udGV4dCBjdHg7CgogICAgICAgIHB1YmxpYyBTdGF0dXNGb3JtKEFnZW50Q29udGV4" +
  "dCBjb250ZXh0KQogICAgICAgIHsKICAgICAgICAgICAgY3R4ID0gY29udGV4dDsKICAgICAgICAgICAgVGV4dCA9ICJNdWRyb24g" +
  "UHJpbnQgQWdlbnQiOwogICAgICAgICAgICBGb3JtQm9yZGVyU3R5bGUgPSBGb3JtQm9yZGVyU3R5bGUuRml4ZWREaWFsb2c7CiAg" +
  "ICAgICAgICAgIE1heGltaXplQm94ID0gZmFsc2U7CiAgICAgICAgICAgIE1pbmltaXplQm94ID0gZmFsc2U7CiAgICAgICAgICAg" +
  "IFN0YXJ0UG9zaXRpb24gPSBGb3JtU3RhcnRQb3NpdGlvbi5DZW50ZXJTY3JlZW47CiAgICAgICAgICAgIENsaWVudFNpemUgPSBu" +
  "ZXcgU2l6ZSg0MjAsIDI5MCk7CiAgICAgICAgICAgIEJhY2tDb2xvciA9IENvbG9yLldoaXRlOwogICAgICAgICAgICBGb250ID0g" +
  "bmV3IEZvbnQoIlNlZ29lIFVJIiwgOS41ZiwgRm9udFN0eWxlLlJlZ3VsYXIpOwogICAgICAgICAgICB0cnkgeyBJY29uID0gSWNv" +
  "bkhlbHBlci5DcmVhdGVUcmF5SWNvbih0cnVlKTsgfSBjYXRjaCB7IH0KCiAgICAgICAgICAgIFBpY3R1cmVCb3ggcGIgPSBuZXcg" +
  "UGljdHVyZUJveCgpOwogICAgICAgICAgICBwYi5JbWFnZSA9IEljb25IZWxwZXIuRHJhd1ByaW50ZXJCaXRtYXAoNDgsIHRydWUs" +
  "IGN0eC5Jc0Nvbm5lY3RlZCAmJiAhY3R4LkNvbmZpZy5hdXRvUHJpbnRQYXVzZWQpOwogICAgICAgICAgICBwYi5Mb2NhdGlvbiA9" +
  "IG5ldyBQb2ludCgyMCwgMTgpOwogICAgICAgICAgICBwYi5TaXplID0gbmV3IFNpemUoNDgsIDQ4KTsKICAgICAgICAgICAgcGIu" +
  "U2l6ZU1vZGUgPSBQaWN0dXJlQm94U2l6ZU1vZGUuU3RyZXRjaEltYWdlOwogICAgICAgICAgICBDb250cm9scy5BZGQocGIpOwoK" +
  "ICAgICAgICAgICAgTGFiZWwgbGJsVGl0bGUgPSBuZXcgTGFiZWwoKTsKICAgICAgICAgICAgbGJsVGl0bGUuVGV4dCA9ICJNdWRy" +
  "b24gUHJpbnQgQWdlbnQiOwogICAgICAgICAgICBsYmxUaXRsZS5Gb250ID0gbmV3IEZvbnQoIlNlZ29lIFVJIiwgMTNmLCBGb250" +
  "U3R5bGUuQm9sZCk7CiAgICAgICAgICAgIGxibFRpdGxlLkZvcmVDb2xvciA9IENvbG9yLkZyb21BcmdiKDE1LCAyMywgNDIpOwog" +
  "ICAgICAgICAgICBsYmxUaXRsZS5Mb2NhdGlvbiA9IG5ldyBQb2ludCg3OCwgMTgpOwogICAgICAgICAgICBsYmxUaXRsZS5TaXpl" +
  "ID0gbmV3IFNpemUoMzIwLCAyNik7CiAgICAgICAgICAgIENvbnRyb2xzLkFkZChsYmxUaXRsZSk7CgogICAgICAgICAgICBsYmxT" +
  "dGF0dXMgPSBuZXcgTGFiZWwoKTsKICAgICAgICAgICAgbGJsU3RhdHVzLkxvY2F0aW9uID0gbmV3IFBvaW50KDc4LCA0NCk7CiAg" +
  "ICAgICAgICAgIGxibFN0YXR1cy5TaXplID0gbmV3IFNpemUoMzIwLCAyMCk7CiAgICAgICAgICAgIENvbnRyb2xzLkFkZChsYmxT" +
  "dGF0dXMpOwoKICAgICAgICAgICAgTGFiZWwgbGJsSW5mbyA9IG5ldyBMYWJlbCgpOwogICAgICAgICAgICBsYmxJbmZvLlRleHQg" +
  "PSAiUEM6ICIgKyBFbnZpcm9ubWVudC5NYWNoaW5lTmFtZSArICJcclxuQXV0by1TdGFydCAoVGFzayBNYW5hZ2VyKTogIiArIChT" +
  "eXN0ZW1JbnRlZ3JhdGlvbi5Jc0F1dG9TdGFydFJlZ2lzdGVyZWQoKSA/ICJFbmFibGVkIiA6ICJOb3QgUmVnaXN0ZXJlZCIpICsg" +
  "IlxyXG5TZXJ2ZXI6ICIgKyBjdHguQ29uZmlnLnNlcnZlclVybDsKICAgICAgICAgICAgbGJsSW5mby5Gb3JlQ29sb3IgPSBDb2xv" +
  "ci5Gcm9tQXJnYig3MSwgODUsIDEwNSk7CiAgICAgICAgICAgIGxibEluZm8uRm9udCA9IG5ldyBGb250KCJTZWdvZSBVSSIsIDgu" +
  "NWYsIEZvbnRTdHlsZS5SZWd1bGFyKTsKICAgICAgICAgICAgbGJsSW5mby5Mb2NhdGlvbiA9IG5ldyBQb2ludCgyNCwgODIpOwog" +
  "ICAgICAgICAgICBsYmxJbmZvLlNpemUgPSBuZXcgU2l6ZSgzNzIsIDUwKTsKICAgICAgICAgICAgQ29udHJvbHMuQWRkKGxibElu" +
  "Zm8pOwoKICAgICAgICAgICAgTGFiZWwgbGJsUHJIZWFkZXIgPSBuZXcgTGFiZWwoKTsKICAgICAgICAgICAgbGJsUHJIZWFkZXIu" +
  "VGV4dCA9ICJEZXRlY3RlZCBQcmludGVyczoiOwogICAgICAgICAgICBsYmxQckhlYWRlci5Gb250ID0gbmV3IEZvbnQoIlNlZ29l" +
  "IFVJIiwgOWYsIEZvbnRTdHlsZS5Cb2xkKTsKICAgICAgICAgICAgbGJsUHJIZWFkZXIuTG9jYXRpb24gPSBuZXcgUG9pbnQoMjQs" +
  "IDEzOCk7CiAgICAgICAgICAgIGxibFBySGVhZGVyLlNpemUgPSBuZXcgU2l6ZSgzNzIsIDE4KTsKICAgICAgICAgICAgQ29udHJv" +
  "bHMuQWRkKGxibFBySGVhZGVyKTsKCiAgICAgICAgICAgIGxibFByaW50ZXJzID0gbmV3IExhYmVsKCk7CiAgICAgICAgICAgIGxi" +
  "bFByaW50ZXJzLkxvY2F0aW9uID0gbmV3IFBvaW50KDI0LCAxNTgpOwogICAgICAgICAgICBsYmxQcmludGVycy5TaXplID0gbmV3" +
  "IFNpemUoMzcyLCA2Mik7CiAgICAgICAgICAgIGxibFByaW50ZXJzLkZvcmVDb2xvciA9IENvbG9yLkZyb21BcmdiKDMwLCA0MSwg" +
  "NTkpOwogICAgICAgICAgICBsYmxQcmludGVycy5Gb250ID0gbmV3IEZvbnQoIlNlZ29lIFVJIiwgOC41ZiwgRm9udFN0eWxlLlJl" +
  "Z3VsYXIpOwogICAgICAgICAgICBDb250cm9scy5BZGQobGJsUHJpbnRlcnMpOwoKICAgICAgICAgICAgQnV0dG9uIGJ0bkRhc2gg" +
  "PSBuZXcgQnV0dG9uKCk7CiAgICAgICAgICAgIGJ0bkRhc2guVGV4dCA9ICJPcGVuIERhc2hib2FyZCI7CiAgICAgICAgICAgIGJ0" +
  "bkRhc2guQmFja0NvbG9yID0gQ29sb3IuRnJvbUFyZ2IoMzcsIDk5LCAyMzUpOwogICAgICAgICAgICBidG5EYXNoLkZvcmVDb2xv" +
  "ciA9IENvbG9yLldoaXRlOwogICAgICAgICAgICBidG5EYXNoLkZsYXRTdHlsZSA9IEZsYXRTdHlsZS5GbGF0OwogICAgICAgICAg" +
  "ICBidG5EYXNoLkZsYXRBcHBlYXJhbmNlLkJvcmRlclNpemUgPSAwOwogICAgICAgICAgICBidG5EYXNoLkxvY2F0aW9uID0gbmV3" +
  "IFBvaW50KDI0LCAyMzIpOwogICAgICAgICAgICBidG5EYXNoLlNpemUgPSBuZXcgU2l6ZSgxMjUsIDM2KTsKICAgICAgICAgICAg" +
  "YnRuRGFzaC5DbGljayArPSBkZWxlZ2F0ZSB7IGN0eC5PcGVuRGFzaGJvYXJkKCk7IH07CiAgICAgICAgICAgIENvbnRyb2xzLkFk" +
  "ZChidG5EYXNoKTsKCiAgICAgICAgICAgIGJ0blBhdXNlID0gbmV3IEJ1dHRvbigpOwogICAgICAgICAgICBidG5QYXVzZS5GbGF0" +
  "U3R5bGUgPSBGbGF0U3R5bGUuRmxhdDsKICAgICAgICAgICAgYnRuUGF1c2UuTG9jYXRpb24gPSBuZXcgUG9pbnQoMTU4LCAyMzIp" +
  "OwogICAgICAgICAgICBidG5QYXVzZS5TaXplID0gbmV3IFNpemUoMTI1LCAzNik7CiAgICAgICAgICAgIGJ0blBhdXNlLkNsaWNr" +
  "ICs9IGRlbGVnYXRlIHsgY3R4LlRvZ2dsZVBhdXNlKCk7IFJlZnJlc2hTdGF0ZSgpOyB9OwogICAgICAgICAgICBDb250cm9scy5B" +
  "ZGQoYnRuUGF1c2UpOwoKICAgICAgICAgICAgQnV0dG9uIGJ0bkhpZGUgPSBuZXcgQnV0dG9uKCk7CiAgICAgICAgICAgIGJ0bkhp" +
  "ZGUuVGV4dCA9ICJIaWRlIHRvIFRyYXkiOwogICAgICAgICAgICBidG5IaWRlLkZsYXRTdHlsZSA9IEZsYXRTdHlsZS5GbGF0Owog" +
  "ICAgICAgICAgICBidG5IaWRlLkxvY2F0aW9uID0gbmV3IFBvaW50KDI5MiwgMjMyKTsKICAgICAgICAgICAgYnRuSGlkZS5TaXpl" +
  "ID0gbmV3IFNpemUoMTA0LCAzNik7CiAgICAgICAgICAgIGJ0bkhpZGUuQ2xpY2sgKz0gZGVsZWdhdGUgeyBDbG9zZSgpOyB9Owog" +
  "ICAgICAgICAgICBDb250cm9scy5BZGQoYnRuSGlkZSk7CgogICAgICAgICAgICBSZWZyZXNoU3RhdGUoKTsKICAgICAgICB9Cgog" +
  "ICAgICAgIHB1YmxpYyB2b2lkIFJlZnJlc2hTdGF0ZSgpCiAgICAgICAgewogICAgICAgICAgICBpZiAoY3R4LkNvbmZpZy5hdXRv" +
  "UHJpbnRQYXVzZWQpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGxibFN0YXR1cy5UZXh0ID0gIlBhdXNlZCAoQXV0by1w" +
  "cmludCB0ZW1wb3JhcmlseSBvZmYpIjsKICAgICAgICAgICAgICAgIGxibFN0YXR1cy5Gb3JlQ29sb3IgPSBDb2xvci5Gcm9tQXJn" +
  "YigyMTcsIDExOSwgNik7CiAgICAgICAgICAgICAgICBidG5QYXVzZS5UZXh0ID0gIlJlc3VtZSBQcmludCI7CiAgICAgICAgICAg" +
  "IH0KICAgICAgICAgICAgZWxzZSBpZiAoY3R4LklzQ29ubmVjdGVkKQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBsYmxT" +
  "dGF0dXMuVGV4dCA9ICJDb25uZWN0ZWQgJiBSdW5uaW5nIGluIEJhY2tncm91bmQiOwogICAgICAgICAgICAgICAgbGJsU3RhdHVz" +
  "LkZvcmVDb2xvciA9IENvbG9yLkZyb21BcmdiKDUsIDE1MCwgMTA1KTsKICAgICAgICAgICAgICAgIGJ0blBhdXNlLlRleHQgPSAi" +
  "UGF1c2UgUHJpbnQiOwogICAgICAgICAgICB9CiAgICAgICAgICAgIGVsc2UKICAgICAgICAgICAgewogICAgICAgICAgICAgICAg" +
  "bGJsU3RhdHVzLlRleHQgPSAiUmVjb25uZWN0aW5nIHRvIHNlcnZlci4uLiI7CiAgICAgICAgICAgICAgICBsYmxTdGF0dXMuRm9y" +
  "ZUNvbG9yID0gQ29sb3IuRnJvbUFyZ2IoMjE3LCAxMTksIDYpOwogICAgICAgICAgICAgICAgYnRuUGF1c2UuVGV4dCA9ICJQYXVz" +
  "ZSBQcmludCI7CiAgICAgICAgICAgIH0KCiAgICAgICAgICAgIExpc3Q8UHJpbnRlckVudHJ5PiBwcmludGVycyA9IFByaW50ZXJI" +
  "ZWxwZXIuR2V0SW5zdGFsbGVkUHJpbnRlcnMoKTsKICAgICAgICAgICAgaWYgKHByaW50ZXJzLkNvdW50ID09IDApCiAgICAgICAg" +
  "ICAgIHsKICAgICAgICAgICAgICAgIGxibFByaW50ZXJzLlRleHQgPSAiTm8gcHJpbnRlcnMgZm91bmQuIjsKICAgICAgICAgICAg" +
  "fQogICAgICAgICAgICBlbHNlCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIFN0cmluZ0J1aWxkZXIgc2IgPSBuZXcgU3Ry" +
  "aW5nQnVpbGRlcigpOwogICAgICAgICAgICAgICAgaW50IHNob3duID0gMDsKICAgICAgICAgICAgICAgIGZvcmVhY2ggKFByaW50" +
  "ZXJFbnRyeSBwIGluIHByaW50ZXJzKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIGlmIChzaG93biA+PSA0" +
  "KSBicmVhazsKICAgICAgICAgICAgICAgICAgICBzYi5BcHBlbmRMaW5lKCLigKIgIiArIHAubmFtZSArICIgWyIgKyBwLnN0YXR1" +
  "cyArICJdIik7CiAgICAgICAgICAgICAgICAgICAgc2hvd24rKzsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIGxi" +
  "bFByaW50ZXJzLlRleHQgPSBzYi5Ub1N0cmluZygpOwogICAgICAgICAgICB9CiAgICAgICAgfQogICAgfQoKICAgIHB1YmxpYyBj" +
  "bGFzcyBBZ2VudENvbnRleHQgOiBBcHBsaWNhdGlvbkNvbnRleHQKICAgIHsKICAgICAgICBwdWJsaWMgQWdlbnRDb25maWcgQ29u" +
  "ZmlnOwogICAgICAgIHB1YmxpYyBib29sIElzQ29ubmVjdGVkOwoKICAgICAgICBwcml2YXRlIE5vdGlmeUljb24gdHJheTsKICAg" +
  "ICAgICBwcml2YXRlIEljb24gb25saW5lSWNvbjsKICAgICAgICBwcml2YXRlIEljb24gb2ZmbGluZUljb247CiAgICAgICAgcHJp" +
  "dmF0ZSBUb29sU3RyaXBNZW51SXRlbSBzdGF0dXNJdGVtOwogICAgICAgIHByaXZhdGUgVG9vbFN0cmlwTWVudUl0ZW0gcGF1c2VJ" +
  "dGVtOwogICAgICAgIHByaXZhdGUgVGhyZWFkIHdvcmtlclRocmVhZDsKICAgICAgICBwcml2YXRlIHZvbGF0aWxlIGJvb2wgc3Rv" +
  "cFJlcXVlc3RlZDsKICAgICAgICBwcml2YXRlIGJvb2wgaXNTaWxlbnRMYXVuY2g7CiAgICAgICAgcHJpdmF0ZSBTeW5jaHJvbml6" +
  "YXRpb25Db250ZXh0IHVpQ29udGV4dDsKCiAgICAgICAgcHVibGljIEFnZW50Q29udGV4dChib29sIHNpbGVudCkKICAgICAgICB7" +
  "CiAgICAgICAgICAgIGlzU2lsZW50TGF1bmNoID0gc2lsZW50OwogICAgICAgICAgICB1aUNvbnRleHQgPSBTeW5jaHJvbml6YXRp" +
  "b25Db250ZXh0LkN1cnJlbnQ7CiAgICAgICAgICAgIENvbmZpZyA9IENvbmZpZ1N0b3JlLkxvYWQoKTsKCiAgICAgICAgICAgIC8v" +
  "IEFsd2F5cyBlbnN1cmUgcGVybWFuZW50IGluc3RhbGwgJiBhdXRvLXN0YXJ0IG9uIGV2ZXJ5IGxhdW5jaAogICAgICAgICAgICBT" +
  "eXN0ZW1JbnRlZ3JhdGlvbi5SZWdpc3RlclBlcm1hbmVudEluc3RhbGwoKTsKCiAgICAgICAgICAgIG9ubGluZUljb24gPSBJY29u" +
  "SGVscGVyLkNyZWF0ZVRyYXlJY29uKHRydWUpOwogICAgICAgICAgICBvZmZsaW5lSWNvbiA9IEljb25IZWxwZXIuQ3JlYXRlVHJh" +
  "eUljb24oZmFsc2UpOwoKICAgICAgICAgICAgdHJheSA9IG5ldyBOb3RpZnlJY29uKCk7CiAgICAgICAgICAgIHRyYXkuSWNvbiA9" +
  "IG9mZmxpbmVJY29uOwogICAgICAgICAgICB0cmF5LlRleHQgPSAiTXVkcm9uIFByaW50IEFnZW50IjsKICAgICAgICAgICAgdHJh" +
  "eS5WaXNpYmxlID0gdHJ1ZTsKICAgICAgICAgICAgdHJheS5Eb3VibGVDbGljayArPSBkZWxlZ2F0ZSB7IFNob3dTdGF0dXNXaW5k" +
  "b3coKTsgfTsKCiAgICAgICAgICAgIENvbnRleHRNZW51U3RyaXAgbWVudSA9IG5ldyBDb250ZXh0TWVudVN0cmlwKCk7CiAgICAg" +
  "ICAgICAgIHN0YXR1c0l0ZW0gPSBuZXcgVG9vbFN0cmlwTWVudUl0ZW0oIlN0YXJ0aW5nIE11ZHJvbi4uLiIpOwogICAgICAgICAg" +
  "ICBzdGF0dXNJdGVtLkVuYWJsZWQgPSBmYWxzZTsKICAgICAgICAgICAgbWVudS5JdGVtcy5BZGQoc3RhdHVzSXRlbSk7CiAgICAg" +
  "ICAgICAgIG1lbnUuSXRlbXMuQWRkKG5ldyBUb29sU3RyaXBTZXBhcmF0b3IoKSk7CgogICAgICAgICAgICBtZW51Lkl0ZW1zLkFk" +
  "ZCgiT3BlbiBTdGF0dXMgV2luZG93IiwgbnVsbCwgZGVsZWdhdGUgeyBTaG93U3RhdHVzV2luZG93KCk7IH0pOwogICAgICAgICAg" +
  "ICBtZW51Lkl0ZW1zLkFkZCgiT3BlbiBNdWRyb24gRGFzaGJvYXJkIiwgbnVsbCwgZGVsZWdhdGUgeyBPcGVuRGFzaGJvYXJkKCk7" +
  "IH0pOwoKICAgICAgICAgICAgcGF1c2VJdGVtID0gbmV3IFRvb2xTdHJpcE1lbnVJdGVtKCJQYXVzZSBBdXRvLVByaW50IiwgbnVs" +
  "bCwgZGVsZWdhdGUgeyBUb2dnbGVQYXVzZSgpOyB9KTsKICAgICAgICAgICAgbWVudS5JdGVtcy5BZGQocGF1c2VJdGVtKTsKCiAg" +
  "ICAgICAgICAgIG1lbnUuSXRlbXMuQWRkKCJSZXBhaXIgQXV0by1TdGFydCIsIG51bGwsIGRlbGVnYXRlCiAgICAgICAgICAgIHsK" +
  "ICAgICAgICAgICAgICAgIFN5c3RlbUludGVncmF0aW9uLlJlZ2lzdGVyUGVybWFuZW50SW5zdGFsbCgpOwogICAgICAgICAgICAg" +
  "ICAgdHJheS5TaG93QmFsbG9vblRpcCgyNTAwLCAiTXVkcm9uIFByaW50IEFnZW50IiwgIkF1dG8tc3RhcnQgJiBkZXNrdG9wIHNo" +
  "b3J0Y3V0IHJlcGFpcmVkLiIsIFRvb2xUaXBJY29uLkluZm8pOwogICAgICAgICAgICB9KTsKCiAgICAgICAgICAgIG1lbnUuSXRl" +
  "bXMuQWRkKG5ldyBUb29sU3RyaXBTZXBhcmF0b3IoKSk7CiAgICAgICAgICAgIG1lbnUuSXRlbXMuQWRkKCJVbnBhaXIgLyBFbnRl" +
  "ciBOZXcgQ29kZSIsIG51bGwsIGRlbGVnYXRlIHsgUmVwYWlyZUZsb3coKTsgfSk7CiAgICAgICAgICAgIG1lbnUuSXRlbXMuQWRk" +
  "KCJFeGl0IEFnZW50IiwgbnVsbCwgZGVsZWdhdGUgeyBFeGl0QWdlbnQoKTsgfSk7CiAgICAgICAgICAgIHRyYXkuQ29udGV4dE1l" +
  "bnVTdHJpcCA9IG1lbnU7CgogICAgICAgICAgICBpZiAoc3RyaW5nLklzTnVsbE9yRW1wdHkoQ29uZmlnLmRldmljZVRva2VuKSkK" +
  "ICAgICAgICAgICAgewogICAgICAgICAgICAgICAgLy8gRmlyc3QgdGltZSBzZXR1cDogc2hvdyBwYWlyaW5nIHdpbmRvdwogICAg" +
  "ICAgICAgICAgICAgaWYgKCFQcm9tcHRGb3JQYWlyaW5nKCkpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAg" +
  "dHJheS5WaXNpYmxlID0gZmFsc2U7CiAgICAgICAgICAgICAgICAgICAgRW52aXJvbm1lbnQuRXhpdCgwKTsKICAgICAgICAgICAg" +
  "ICAgICAgICByZXR1cm47CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgIH0KCiAgICAgICAgICAgIFN0YXJ0V29ya2VyKCk7" +
  "CgogICAgICAgICAgICBpZiAoIWlzU2lsZW50TGF1bmNoKQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICB0cmF5LlNob3dC" +
  "YWxsb29uVGlwKDMwMDAsICJNdWRyb24gUHJpbnQgQWdlbnQiLCAiQ29ubmVjdGVkICYgcnVubmluZyBpbiBiYWNrZ3JvdW5kISBJ" +
  "dCB3aWxsIGF1dG8tc3RhcnQgd2hlbmV2ZXIgV2luZG93cyB0dXJucyBvbi4iLCBUb29sVGlwSWNvbi5JbmZvKTsKICAgICAgICAg" +
  "ICAgfQogICAgICAgIH0KCiAgICAgICAgcHJpdmF0ZSBib29sIFByb21wdEZvclBhaXJpbmcoKQogICAgICAgIHsKICAgICAgICAg" +
  "ICAgdXNpbmcgKFBhaXJpbmdGb3JtIGZvcm0gPSBuZXcgUGFpcmluZ0Zvcm0oQ29uZmlnKSkKICAgICAgICAgICAgewogICAgICAg" +
  "ICAgICAgICAgRGlhbG9nUmVzdWx0IGRyID0gZm9ybS5TaG93RGlhbG9nKCk7CiAgICAgICAgICAgICAgICBpZiAoZHIgPT0gRGlh" +
  "bG9nUmVzdWx0Lk9LKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIENvbmZpZyA9IGZvcm0uUmVzdWx0Q29u" +
  "ZmlnOwogICAgICAgICAgICAgICAgICAgIFVwZGF0ZVRyYXkodHJ1ZSk7CiAgICAgICAgICAgICAgICAgICAgcmV0dXJuIHRydWU7" +
  "CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgIH0KICAgICAgICAgICAgcmV0dXJuIGZhbHNlOwogICAgICAgIH0KCiAgICAg" +
  "ICAgcHJpdmF0ZSB2b2lkIFJlcGFpcmVGbG93KCkKICAgICAgICB7CiAgICAgICAgICAgIHN0b3BSZXF1ZXN0ZWQgPSB0cnVlOwog" +
  "ICAgICAgICAgICBBZ2VudENvbmZpZyBuZXh0ID0gQ29uZmlnU3RvcmUuTG9hZCgpOwogICAgICAgICAgICBuZXh0LmRldmljZUlk" +
  "ID0gIiI7CiAgICAgICAgICAgIG5leHQuZGV2aWNlVG9rZW4gPSAiIjsKICAgICAgICAgICAgdXNpbmcgKFBhaXJpbmdGb3JtIGZv" +
  "cm0gPSBuZXcgUGFpcmluZ0Zvcm0obmV4dCkpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGlmIChmb3JtLlNob3dEaWFs" +
  "b2coKSA9PSBEaWFsb2dSZXN1bHQuT0spCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgQ29uZmlnID0gZm9y" +
  "bS5SZXN1bHRDb25maWc7CiAgICAgICAgICAgICAgICAgICAgc3RvcFJlcXVlc3RlZCA9IGZhbHNlOwogICAgICAgICAgICAgICAg" +
  "ICAgIFN0YXJ0V29ya2VyKCk7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICBlbHNlCiAgICAgICAgICAgICAgICB7" +
  "CiAgICAgICAgICAgICAgICAgICAgc3RvcFJlcXVlc3RlZCA9IGZhbHNlOwogICAgICAgICAgICAgICAgICAgIFN0YXJ0V29ya2Vy" +
  "KCk7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgIH0KICAgICAgICB9CgogICAgICAgIHB1YmxpYyB2b2lkIE9wZW5EYXNo" +
  "Ym9hcmQoKQogICAgICAgIHsKICAgICAgICAgICAgdHJ5CiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIHN0cmluZyB1cmwg" +
  "PSBzdHJpbmcuSXNOdWxsT3JFbXB0eShDb25maWcuc2VydmVyVXJsKSA/ICJodHRwczovL25leHRzdHVkaW8tYWxwaGEudmVyY2Vs" +
  "LmFwcCIgOiBDb25maWcuc2VydmVyVXJsOwogICAgICAgICAgICAgICAgUHJvY2Vzcy5TdGFydCh1cmwpOwogICAgICAgICAgICB9" +
  "CiAgICAgICAgICAgIGNhdGNoIHsgfQogICAgICAgIH0KCiAgICAgICAgcHVibGljIHZvaWQgVG9nZ2xlUGF1c2UoKQogICAgICAg" +
  "IHsKICAgICAgICAgICAgQ29uZmlnLmF1dG9QcmludFBhdXNlZCA9ICFDb25maWcuYXV0b1ByaW50UGF1c2VkOwogICAgICAgICAg" +
  "ICBDb25maWdTdG9yZS5TYXZlKENvbmZpZyk7CiAgICAgICAgICAgIHBhdXNlSXRlbS5UZXh0ID0gQ29uZmlnLmF1dG9QcmludFBh" +
  "dXNlZCA/ICJSZXN1bWUgQXV0by1QcmludCIgOiAiUGF1c2UgQXV0by1QcmludCI7CiAgICAgICAgICAgIFVwZGF0ZVRyYXkoSXND" +
  "b25uZWN0ZWQpOwogICAgICAgIH0KCiAgICAgICAgcHJpdmF0ZSB2b2lkIFNob3dTdGF0dXNXaW5kb3coKQogICAgICAgIHsKICAg" +
  "ICAgICAgICAgdXNpbmcgKFN0YXR1c0Zvcm0gc2YgPSBuZXcgU3RhdHVzRm9ybSh0aGlzKSkKICAgICAgICAgICAgewogICAgICAg" +
  "ICAgICAgICAgc2YuU2hvd0RpYWxvZygpOwogICAgICAgICAgICB9CiAgICAgICAgfQoKICAgICAgICBwcml2YXRlIHZvaWQgVXBk" +
  "YXRlVHJheShib29sIGNvbm5lY3RlZCkKICAgICAgICB7CiAgICAgICAgICAgIElzQ29ubmVjdGVkID0gY29ubmVjdGVkOwogICAg" +
  "ICAgICAgICBpZiAodWlDb250ZXh0ICE9IG51bGwgJiYgU3luY2hyb25pemF0aW9uQ29udGV4dC5DdXJyZW50ICE9IHVpQ29udGV4" +
  "dCkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgdWlDb250ZXh0LlBvc3QoZGVsZWdhdGUgeyBBcHBseVRyYXlTdGF0ZShj" +
  "b25uZWN0ZWQpOyB9LCBudWxsKTsKICAgICAgICAgICAgICAgIHJldHVybjsKICAgICAgICAgICAgfQogICAgICAgICAgICBBcHBs" +
  "eVRyYXlTdGF0ZShjb25uZWN0ZWQpOwogICAgICAgIH0KCiAgICAgICAgcHJpdmF0ZSB2b2lkIEFwcGx5VHJheVN0YXRlKGJvb2wg" +
  "Y29ubmVjdGVkKQogICAgICAgIHsKICAgICAgICAgICAgYm9vbCBzaG93R3JlZW4gPSBjb25uZWN0ZWQgJiYgIUNvbmZpZy5hdXRv" +
  "UHJpbnRQYXVzZWQ7CiAgICAgICAgICAgIHRyeQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICB0cmF5Lkljb24gPSBzaG93" +
  "R3JlZW4gPyBvbmxpbmVJY29uIDogb2ZmbGluZUljb247CiAgICAgICAgICAgICAgICBpZiAoQ29uZmlnLmF1dG9QcmludFBhdXNl" +
  "ZCkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBzdGF0dXNJdGVtLlRleHQgPSAiUGF1c2VkIChBdXRvLVBy" +
  "aW50IE9mZikiOwogICAgICAgICAgICAgICAgICAgIHRyYXkuVGV4dCA9ICJNdWRyb24gUHJpbnQgQWdlbnQgKFBhdXNlZCkiOwog" +
  "ICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgZWxzZSBpZiAoY29ubmVjdGVkKQogICAgICAgICAgICAgICAgewogICAg" +
  "ICAgICAgICAgICAgICAgIHN0YXR1c0l0ZW0uVGV4dCA9ICJDb25uZWN0ZWQgLSAiICsgRW52aXJvbm1lbnQuTWFjaGluZU5hbWU7" +
  "CiAgICAgICAgICAgICAgICAgICAgdHJheS5UZXh0ID0gIk11ZHJvbiBQcmludCBBZ2VudCAoT25saW5lKSI7CiAgICAgICAgICAg" +
  "ICAgICB9CiAgICAgICAgICAgICAgICBlbHNlCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgc3RhdHVzSXRl" +
  "bS5UZXh0ID0gIlJlY29ubmVjdGluZy4uLiI7CiAgICAgICAgICAgICAgICAgICAgdHJheS5UZXh0ID0gIk11ZHJvbiBQcmludCBB" +
  "Z2VudCAoT2ZmbGluZSkiOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICB9CiAgICAgICAgICAgIGNhdGNoIHsgfQogICAg" +
  "ICAgIH0KCiAgICAgICAgcHJpdmF0ZSB2b2lkIFN0YXJ0V29ya2VyKCkKICAgICAgICB7CiAgICAgICAgICAgIHN0b3BSZXF1ZXN0" +
  "ZWQgPSBmYWxzZTsKICAgICAgICAgICAgVGhyZWFkIHBkZldhcm0gPSBuZXcgVGhyZWFkKGRlbGVnYXRlIHsgdHJ5IHsgUHJpbnRl" +
  "ckhlbHBlci5FbnN1cmVTdW1hdHJhUGRmKCk7IH0gY2F0Y2ggeyB9IH0pOwogICAgICAgICAgICBwZGZXYXJtLklzQmFja2dyb3Vu" +
  "ZCA9IHRydWU7CiAgICAgICAgICAgIHBkZldhcm0uU3RhcnQoKTsKICAgICAgICAgICAgaWYgKHdvcmtlclRocmVhZCAhPSBudWxs" +
  "ICYmIHdvcmtlclRocmVhZC5Jc0FsaXZlKSByZXR1cm47CiAgICAgICAgICAgIHdvcmtlclRocmVhZCA9IG5ldyBUaHJlYWQoV29y" +
  "a2VyTG9vcCk7CiAgICAgICAgICAgIHdvcmtlclRocmVhZC5Jc0JhY2tncm91bmQgPSB0cnVlOwogICAgICAgICAgICB3b3JrZXJU" +
  "aHJlYWQuU3RhcnQoKTsKICAgICAgICB9CgogICAgICAgIHByaXZhdGUgdm9pZCBXb3JrZXJMb29wKCkKICAgICAgICB7CiAgICAg" +
  "ICAgICAgIGxvbmcgbGFzdEhlYXJ0YmVhdFRpY2tzID0gMDsKICAgICAgICAgICAgd2hpbGUgKCFzdG9wUmVxdWVzdGVkKQogICAg" +
  "ICAgICAgICB7CiAgICAgICAgICAgICAgICB0cnkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBpZiAoc3Ry" +
  "aW5nLklzTnVsbE9yRW1wdHkoQ29uZmlnLmRldmljZVRva2VuKSkKICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAg" +
  "ICAgICAgICAgIFRocmVhZC5TbGVlcCgyMDAwKTsKICAgICAgICAgICAgICAgICAgICAgICAgY29udGludWU7CiAgICAgICAgICAg" +
  "ICAgICAgICAgfQoKICAgICAgICAgICAgICAgICAgICBsb25nIG5vd1RpY2tzID0gRGF0ZVRpbWUuVXRjTm93LlRpY2tzOwogICAg" +
  "ICAgICAgICAgICAgICAgIC8vIFNlbmQgaGVhcnRiZWF0IGV2ZXJ5IDEwIHNlY29uZHMKICAgICAgICAgICAgICAgICAgICBpZiAo" +
  "KG5vd1RpY2tzIC0gbGFzdEhlYXJ0YmVhdFRpY2tzKSA+IFRpbWVTcGFuLkZyb21TZWNvbmRzKDEwKS5UaWNrcykKICAgICAgICAg" +
  "ICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgIERpY3Rpb25hcnk8c3RyaW5nLCBvYmplY3Q+IGhiID0gbmV3IERp" +
  "Y3Rpb25hcnk8c3RyaW5nLCBvYmplY3Q+KCk7CiAgICAgICAgICAgICAgICAgICAgICAgIGhiWyJkZXZpY2VJZCJdID0gQ29uZmln" +
  "LmRldmljZUlkOwogICAgICAgICAgICAgICAgICAgICAgICBoYlsiYWdlbnRWZXJzaW9uIl0gPSAiMi4wIjsKICAgICAgICAgICAg" +
  "ICAgICAgICAgICAgaGJbInByaW50ZXJzIl0gPSBQcmludGVySGVscGVyLkdldEluc3RhbGxlZFByaW50ZXJzKCk7CgogICAgICAg" +
  "ICAgICAgICAgICAgICAgICBzdHJpbmcgZXJyOwogICAgICAgICAgICAgICAgICAgICAgICBEaWN0aW9uYXJ5PHN0cmluZywgb2Jq" +
  "ZWN0PiByZXNwID0gTXVkcm9uQXBpLlBvc3RKc29uKAogICAgICAgICAgICAgICAgICAgICAgICAgICAgQ29uZmlnLnNlcnZlclVy" +
  "bC5UcmltRW5kKCcvJykgKyAiL2FwaS9tdWRyb24vYWdlbnQvaGVhcnRiZWF0IiwKICAgICAgICAgICAgICAgICAgICAgICAgICAg" +
  "IGhiLAogICAgICAgICAgICAgICAgICAgICAgICAgICAgQ29uZmlnLmRldmljZUlkLAogICAgICAgICAgICAgICAgICAgICAgICAg" +
  "ICAgQ29uZmlnLmRldmljZVRva2VuLAogICAgICAgICAgICAgICAgICAgICAgICAgICAgb3V0IGVycgogICAgICAgICAgICAgICAg" +
  "ICAgICAgICApOwogICAgICAgICAgICAgICAgICAgICAgICBsYXN0SGVhcnRiZWF0VGlja3MgPSBub3dUaWNrczsKICAgICAgICAg" +
  "ICAgICAgICAgICAgICAgVXBkYXRlVHJheShyZXNwICE9IG51bGwpOwogICAgICAgICAgICAgICAgICAgIH0KCiAgICAgICAgICAg" +
  "ICAgICAgICAgaWYgKCFDb25maWcuYXV0b1ByaW50UGF1c2VkKQogICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAg" +
  "ICAgICAgICAgUG9sbEFuZFByaW50Sm9icygpOwogICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIH0KICAgICAg" +
  "ICAgICAgICAgIGNhdGNoCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgVXBkYXRlVHJheShmYWxzZSk7CiAg" +
  "ICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICBUaHJlYWQuU2xlZXAoMTgwMCk7CiAgICAgICAgICAgIH0KICAgICAgICB9" +
  "CgogICAgICAgIHByaXZhdGUgdm9pZCBQb2xsQW5kUHJpbnRKb2JzKCkKICAgICAgICB7CiAgICAgICAgICAgIHN0cmluZyBlcnI7" +
  "CiAgICAgICAgICAgIHN0cmluZyB1cmwgPSBDb25maWcuc2VydmVyVXJsLlRyaW1FbmQoJy8nKSArICIvYXBpL211ZHJvbi9hZ2Vu" +
  "dC9qb2JzP2RldmljZUlkPSIgKyBVcmkuRXNjYXBlRGF0YVN0cmluZyhDb25maWcuZGV2aWNlSWQpOwogICAgICAgICAgICBEaWN0" +
  "aW9uYXJ5PHN0cmluZywgb2JqZWN0PiByZXNwID0gTXVkcm9uQXBpLkdldEpzb24odXJsLCBDb25maWcuZGV2aWNlSWQsIENvbmZp" +
  "Zy5kZXZpY2VUb2tlbiwgb3V0IGVycik7CiAgICAgICAgICAgIGlmIChyZXNwID09IG51bGwgfHwgIXJlc3AuQ29udGFpbnNLZXko" +
  "ImpvYnMiKSkgcmV0dXJuOwoKICAgICAgICAgICAgVXBkYXRlVHJheSh0cnVlKTsKICAgICAgICAgICAgb2JqZWN0IGpvYnNPYmog" +
  "PSByZXNwWyJqb2JzIl07CiAgICAgICAgICAgIFN5c3RlbS5Db2xsZWN0aW9ucy5BcnJheUxpc3QgYXJyID0gam9ic09iaiBhcyBT" +
  "eXN0ZW0uQ29sbGVjdGlvbnMuQXJyYXlMaXN0OwogICAgICAgICAgICBpZiAoYXJyID09IG51bGwgfHwgYXJyLkNvdW50ID09IDAp" +
  "IHJldHVybjsKCiAgICAgICAgICAgIGZvcmVhY2ggKG9iamVjdCBpdGVtIGluIGFycikKICAgICAgICAgICAgewogICAgICAgICAg" +
  "ICAgICAgRGljdGlvbmFyeTxzdHJpbmcsIG9iamVjdD4gam9iID0gaXRlbSBhcyBEaWN0aW9uYXJ5PHN0cmluZywgb2JqZWN0PjsK" +
  "ICAgICAgICAgICAgICAgIGlmIChqb2IgPT0gbnVsbCkgY29udGludWU7CiAgICAgICAgICAgICAgICBzdHJpbmcgb3JkZXJJZCA9" +
  "IEdldFN0cmluZyhqb2IsICJpZCIpOwogICAgICAgICAgICAgICAgaWYgKHN0cmluZy5Jc051bGxPckVtcHR5KG9yZGVySWQpKSBj" +
  "b250aW51ZTsKCiAgICAgICAgICAgICAgICBzdHJpbmcgZmlsZU5hbWUgPSBHZXRTdHJpbmcoam9iLCAiZmlsZU5hbWUiKTsKICAg" +
  "ICAgICAgICAgICAgIGlmIChzdHJpbmcuSXNOdWxsT3JFbXB0eShmaWxlTmFtZSkpIGZpbGVOYW1lID0gIm11ZHJvbi1qb2IucGRm" +
  "IjsKICAgICAgICAgICAgICAgIHN0cmluZyBzYWZlTmFtZSA9IFBhdGguR2V0RmlsZU5hbWUoZmlsZU5hbWUpOwogICAgICAgICAg" +
  "ICAgICAgc3RyaW5nIHRlbXBGaWxlID0gUGF0aC5Db21iaW5lKFBhdGguR2V0VGVtcFBhdGgoKSwgIm11ZHJvbi0iICsgb3JkZXJJ" +
  "ZCArICItIiArIHNhZmVOYW1lKTsKCiAgICAgICAgICAgICAgICBzdHJpbmcgcHJpbnRlck5hbWUgPSBHZXRTdHJpbmcoam9iLCAi" +
  "YXNzaWduZWRQcmludGVyTmFtZSIpOwogICAgICAgICAgICAgICAgaWYgKHN0cmluZy5Jc051bGxPckVtcHR5KHByaW50ZXJOYW1l" +
  "KSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBwcmludGVyTmFtZSA9IEdldFN0cmluZyhqb2IsICJwcmlu" +
  "dGVyTmFtZSIpOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgaWYgKHN0cmluZy5Jc051bGxPckVtcHR5KHByaW50" +
  "ZXJOYW1lKSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICB0cnkgeyBwcmludGVyTmFtZSA9IChuZXcgUHJp" +
  "bnRlclNldHRpbmdzKCkpLlByaW50ZXJOYW1lOyB9IGNhdGNoIHsgcHJpbnRlck5hbWUgPSAiIjsgfQogICAgICAgICAgICAgICAg" +
  "fQogICAgICAgICAgICAgICAgaW50IGNvcGllcyA9IEdldEludChqb2IsICJjb3BpZXMiLCAxKTsKICAgICAgICAgICAgICAgIGJv" +
  "b2wgaXNDb2xvciA9IHN0cmluZy5FcXVhbHMoR2V0U3RyaW5nKGpvYiwgImNvbG9yTW9kZSIpLCAiY29sb3IiLCBTdHJpbmdDb21w" +
  "YXJpc29uLk9yZGluYWxJZ25vcmVDYXNlKTsKICAgICAgICAgICAgICAgIGJvb2wgaXNEdXBsZXggPSBzdHJpbmcuRXF1YWxzKEdl" +
  "dFN0cmluZyhqb2IsICJzaWRlTW9kZSIpLCAiZG91YmxlIiwgU3RyaW5nQ29tcGFyaXNvbi5PcmRpbmFsSWdub3JlQ2FzZSk7CiAg" +
  "ICAgICAgICAgICAgICBzdHJpbmcgcGFwZXJTaXplID0gR2V0U3RyaW5nKGpvYiwgInBhcGVyU2l6ZSIpOwoKICAgICAgICAgICAg" +
  "ICAgIGJvb2wgb2sgPSBmYWxzZTsKICAgICAgICAgICAgICAgIHN0cmluZyBwcmludEVycm9yID0gIiI7CiAgICAgICAgICAgICAg" +
  "ICB0cnkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBzdHJpbmcgZGxVcmwgPSBDb25maWcuc2VydmVyVXJs" +
  "LlRyaW1FbmQoJy8nKSArICIvYXBpL211ZHJvbi9hZ2VudC9qb2JzLyIgKyBVcmkuRXNjYXBlRGF0YVN0cmluZyhvcmRlcklkKSAr" +
  "ICIvZmlsZT9kZXZpY2VJZD0iICsgVXJpLkVzY2FwZURhdGFTdHJpbmcoQ29uZmlnLmRldmljZUlkKTsKICAgICAgICAgICAgICAg" +
  "ICAgICBNdWRyb25BcGkuRG93bmxvYWRGaWxlKGRsVXJsLCB0ZW1wRmlsZSwgQ29uZmlnLmRldmljZUlkLCBDb25maWcuZGV2aWNl" +
  "VG9rZW4pOwogICAgICAgICAgICAgICAgICAgIFByaW50ZXJIZWxwZXIuUHJpbnRGaWxlKHRlbXBGaWxlLCBwcmludGVyTmFtZSwg" +
  "Y29waWVzLCBpc0NvbG9yLCBpc0R1cGxleCwgcGFwZXJTaXplKTsKICAgICAgICAgICAgICAgICAgICBvayA9IHRydWU7CiAgICAg" +
  "ICAgICAgICAgICAgICAgc3RyaW5nIHRpcE1zZyA9IHNhZmVOYW1lICsgIiAoIiArIGNvcGllcyArICJ4KSBzZW50IHRvICIgKyBw" +
  "cmludGVyTmFtZTsKICAgICAgICAgICAgICAgICAgICBpZiAodWlDb250ZXh0ICE9IG51bGwpCiAgICAgICAgICAgICAgICAgICAg" +
  "ewogICAgICAgICAgICAgICAgICAgICAgICB1aUNvbnRleHQuUG9zdChkZWxlZ2F0ZSB7IHRyeSB7IHRyYXkuU2hvd0JhbGxvb25U" +
  "aXAoMjUwMCwgIk11ZHJvbiBQcmludGVkIiwgdGlwTXNnLCBUb29sVGlwSWNvbi5JbmZvKTsgfSBjYXRjaCB7IH0gfSwgbnVsbCk7" +
  "CiAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgICAgIGVsc2UKICAgICAgICAgICAgICAgICAgICB7CiAgICAg" +
  "ICAgICAgICAgICAgICAgICAgIHRyYXkuU2hvd0JhbGxvb25UaXAoMjUwMCwgIk11ZHJvbiBQcmludGVkIiwgdGlwTXNnLCBUb29s" +
  "VGlwSWNvbi5JbmZvKTsKICAgICAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICBjYXRj" +
  "aCAoRXhjZXB0aW9uIGV4KQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIHByaW50RXJyb3IgPSBleC5NZXNz" +
  "YWdlOwogICAgICAgICAgICAgICAgICAgIG9rID0gZmFsc2U7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICBmaW5h" +
  "bGx5CiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgdHJ5IHsgaWYgKEZpbGUuRXhpc3RzKHRlbXBGaWxlKSkg" +
  "RmlsZS5EZWxldGUodGVtcEZpbGUpOyB9IGNhdGNoIHsgfQogICAgICAgICAgICAgICAgfQoKICAgICAgICAgICAgICAgIERpY3Rp" +
  "b25hcnk8c3RyaW5nLCBvYmplY3Q+IGRvbmVQYXlsb2FkID0gbmV3IERpY3Rpb25hcnk8c3RyaW5nLCBvYmplY3Q+KCk7CiAgICAg" +
  "ICAgICAgICAgICBkb25lUGF5bG9hZFsib2siXSA9IG9rOwogICAgICAgICAgICAgICAgZG9uZVBheWxvYWRbInByaW50ZXJOYW1l" +
  "Il0gPSBwcmludGVyTmFtZTsKICAgICAgICAgICAgICAgIGlmICghb2spIGRvbmVQYXlsb2FkWyJlcnJvciJdID0gcHJpbnRFcnJv" +
  "cjsKICAgICAgICAgICAgICAgIHN0cmluZyBjb21wbGV0ZUVycjsKICAgICAgICAgICAgICAgIE11ZHJvbkFwaS5Qb3N0SnNvbigK" +
  "ICAgICAgICAgICAgICAgICAgICBDb25maWcuc2VydmVyVXJsLlRyaW1FbmQoJy8nKSArICIvYXBpL211ZHJvbi9hZ2VudC9qb2Jz" +
  "LyIgKyBVcmkuRXNjYXBlRGF0YVN0cmluZyhvcmRlcklkKSArICIvY29tcGxldGUiLAogICAgICAgICAgICAgICAgICAgIGRvbmVQ" +
  "YXlsb2FkLAogICAgICAgICAgICAgICAgICAgIENvbmZpZy5kZXZpY2VJZCwKICAgICAgICAgICAgICAgICAgICBDb25maWcuZGV2" +
  "aWNlVG9rZW4sCiAgICAgICAgICAgICAgICAgICAgb3V0IGNvbXBsZXRlRXJyCiAgICAgICAgICAgICAgICApOwogICAgICAgICAg" +
  "ICB9CiAgICAgICAgfQoKICAgICAgICBwcml2YXRlIHN0YXRpYyBzdHJpbmcgR2V0U3RyaW5nKERpY3Rpb25hcnk8c3RyaW5nLCBv" +
  "YmplY3Q+IGQsIHN0cmluZyBrZXkpCiAgICAgICAgewogICAgICAgICAgICBpZiAoZC5Db250YWluc0tleShrZXkpICYmIGRba2V5" +
  "XSAhPSBudWxsKSByZXR1cm4gQ29udmVydC5Ub1N0cmluZyhkW2tleV0pOwogICAgICAgICAgICByZXR1cm4gIiI7CiAgICAgICAg" +
  "fQoKICAgICAgICBwcml2YXRlIHN0YXRpYyBpbnQgR2V0SW50KERpY3Rpb25hcnk8c3RyaW5nLCBvYmplY3Q+IGQsIHN0cmluZyBr" +
  "ZXksIGludCBmYWxsYmFjaykKICAgICAgICB7CiAgICAgICAgICAgIGlmICghZC5Db250YWluc0tleShrZXkpIHx8IGRba2V5XSA9" +
  "PSBudWxsKSByZXR1cm4gZmFsbGJhY2s7CiAgICAgICAgICAgIGludCB2OwogICAgICAgICAgICBpZiAoaW50LlRyeVBhcnNlKENv" +
  "bnZlcnQuVG9TdHJpbmcoZFtrZXldKSwgb3V0IHYpKSByZXR1cm4gdjsKICAgICAgICAgICAgcmV0dXJuIGZhbGxiYWNrOwogICAg" +
  "ICAgIH0KCiAgICAgICAgcHJpdmF0ZSB2b2lkIEV4aXRBZ2VudCgpCiAgICAgICAgewogICAgICAgICAgICBzdG9wUmVxdWVzdGVk" +
  "ID0gdHJ1ZTsKICAgICAgICAgICAgdHJheS5WaXNpYmxlID0gZmFsc2U7CiAgICAgICAgICAgIEFwcGxpY2F0aW9uLkV4aXQoKTsK" +
  "ICAgICAgICB9CiAgICB9CgogICAgaW50ZXJuYWwgc3RhdGljIGNsYXNzIFByb2dyYW0KICAgIHsKICAgICAgICBwcml2YXRlIHN0" +
  "YXRpYyBNdXRleCBhcHBNdXRleDsKCiAgICAgICAgW1NUQVRocmVhZF0KICAgICAgICBwcml2YXRlIHN0YXRpYyB2b2lkIE1haW4o" +
  "c3RyaW5nW10gYXJncykKICAgICAgICB7CiAgICAgICAgICAgIEFwcGxpY2F0aW9uLkVuYWJsZVZpc3VhbFN0eWxlcygpOwogICAg" +
  "ICAgICAgICBBcHBsaWNhdGlvbi5TZXRDb21wYXRpYmxlVGV4dFJlbmRlcmluZ0RlZmF1bHQoZmFsc2UpOwoKICAgICAgICAgICAg" +
  "Ym9vbCBpc1VuaW5zdGFsbCA9IGZhbHNlOwogICAgICAgICAgICBib29sIGlzU2lsZW50ID0gZmFsc2U7CiAgICAgICAgICAgIGlm" +
  "IChhcmdzICE9IG51bGwpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGZvcmVhY2ggKHN0cmluZyBhIGluIGFyZ3MpCiAg" +
  "ICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgaWYgKHN0cmluZy5FcXVhbHMoYSwgIi0tdW5pbnN0YWxsIiwgU3Ry" +
  "aW5nQ29tcGFyaXNvbi5PcmRpbmFsSWdub3JlQ2FzZSkpIGlzVW5pbnN0YWxsID0gdHJ1ZTsKICAgICAgICAgICAgICAgICAgICBp" +
  "ZiAoc3RyaW5nLkVxdWFscyhhLCAiLS1zaWxlbnQiLCBTdHJpbmdDb21wYXJpc29uLk9yZGluYWxJZ25vcmVDYXNlKSkgaXNTaWxl" +
  "bnQgPSB0cnVlOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICB9CgogICAgICAgICAgICBpZiAoaXNVbmluc3RhbGwpCiAg" +
  "ICAgICAgICAgIHsKICAgICAgICAgICAgICAgIERpYWxvZ1Jlc3VsdCByZXMgPSBNZXNzYWdlQm94LlNob3coCiAgICAgICAgICAg" +
  "ICAgICAgICAgIlJlbW92ZSBNdWRyb24gUHJpbnQgQWdlbnQgZnJvbSBEZXNrdG9wLCBTdGFydCBNZW51LCBhbmQgVGFzayBNYW5h" +
  "Z2VyIFN0YXJ0dXA/IiwKICAgICAgICAgICAgICAgICAgICAiVW5pbnN0YWxsIE11ZHJvbiBQcmludCBBZ2VudCIsCiAgICAgICAg" +
  "ICAgICAgICAgICAgTWVzc2FnZUJveEJ1dHRvbnMuWWVzTm8sCiAgICAgICAgICAgICAgICAgICAgTWVzc2FnZUJveEljb24uUXVl" +
  "c3Rpb24KICAgICAgICAgICAgICAgICk7CiAgICAgICAgICAgICAgICBpZiAocmVzID09IERpYWxvZ1Jlc3VsdC5ZZXMpCiAgICAg" +
  "ICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgU3lzdGVtSW50ZWdyYXRpb24uUmVtb3ZlUGVybWFuZW50SW5zdGFsbCgp" +
  "OwogICAgICAgICAgICAgICAgICAgIE1lc3NhZ2VCb3guU2hvdygiTXVkcm9uIFByaW50IEFnZW50IGF1dG8tc3RhcnQgJiBzaG9y" +
  "dGN1dHMgcmVtb3ZlZC4iLCAiTXVkcm9uIFByaW50IEFnZW50IiwgTWVzc2FnZUJveEJ1dHRvbnMuT0ssIE1lc3NhZ2VCb3hJY29u" +
  "LkluZm9ybWF0aW9uKTsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIHJldHVybjsKICAgICAgICAgICAgfQoKICAg" +
  "ICAgICAgICAgYm9vbCBjcmVhdGVkTmV3ID0gZmFsc2U7CiAgICAgICAgICAgIGFwcE11dGV4ID0gbmV3IE11dGV4KHRydWUsIEAi" +
  "R2xvYmFsXE5leHRTdHVkaW9NdWRyb25BZ2VudEV4ZU11dGV4Iiwgb3V0IGNyZWF0ZWROZXcpOwogICAgICAgICAgICBpZiAoIWNy" +
  "ZWF0ZWROZXcpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGlmICghaXNTaWxlbnQpCiAgICAgICAgICAgICAgICB7CiAg" +
  "ICAgICAgICAgICAgICAgICAgTWVzc2FnZUJveC5TaG93KAogICAgICAgICAgICAgICAgICAgICAgICAiTXVkcm9uIFByaW50IEFn" +
  "ZW50IGlzIGFscmVhZHkgcnVubmluZyBpbiB0aGUgc3lzdGVtIHRyYXkgKGJvdHRvbS1yaWdodCBuZWFyIGNsb2NrKS4iLAogICAg" +
  "ICAgICAgICAgICAgICAgICAgICAiTXVkcm9uIFByaW50IEFnZW50IiwKICAgICAgICAgICAgICAgICAgICAgICAgTWVzc2FnZUJv" +
  "eEJ1dHRvbnMuT0ssCiAgICAgICAgICAgICAgICAgICAgICAgIE1lc3NhZ2VCb3hJY29uLkluZm9ybWF0aW9uCiAgICAgICAgICAg" +
  "ICAgICAgICAgKTsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIHJldHVybjsKICAgICAgICAgICAgfQoKICAgICAg" +
  "ICAgICAgdHJ5CiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIEFwcGxpY2F0aW9uLlJ1bihuZXcgQWdlbnRDb250ZXh0KGlz" +
  "U2lsZW50KSk7CiAgICAgICAgICAgIH0KICAgICAgICAgICAgZmluYWxseQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICB0" +
  "cnkgeyBpZiAoYXBwTXV0ZXggIT0gbnVsbCkgYXBwTXV0ZXguUmVsZWFzZU11dGV4KCk7IH0gY2F0Y2ggeyB9CiAgICAgICAgICAg" +
  "IH0KICAgICAgICB9CiAgICB9Cn0K";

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
      res.status(200).json({ ok: true, serverTime: now });
      return;
    }

    // 7. GET /api/mudron/agent/jobs
    if (method === 'GET' && subPath === 'agent/jobs') {
      const dev = await verifyDevice(req);
      if (!dev) {
        res.status(401).json({ error: 'Unauthorized device token.' });
        return;
      }
      const shop = await ensureDefaultShop();
      const orders = await fsQueryEq<OrderDoc>('mudron_orders', 'shopSlug', dev.shopSlug, '', 80);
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

      const claimed: OrderDoc[] = [];
      for (const job of jobs.slice(0, 5)) {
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
            claimed.push({ ...job, status: 'printing', assignedDeviceId: dev.id, assignedPrinterName: printer.name });
            continue;
          }
        }
        claimed.push(job);
      }

      res.status(200).json({ jobs: claimed });
      return;
    }

    // 8. GET /api/mudron/agent/jobs/:id/file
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
      const buf = await readOrderFileBuffer(orderId);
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
      const order = await fsGet<OrderDoc>(`mudron_orders/${orderId}`);
      if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      const body = await readJsonBody(req);
      const shop = await ensureDefaultShop();
      if (body.ok !== false) {
        const patch: Record<string, unknown> = { status: 'completed', completedAt: Date.now() };
        const fields = ['status', 'completedAt'];
        if (typeof body.printerName === 'string' && body.printerName.trim()) {
          patch.assignedPrinterName = body.printerName.trim().slice(0, 160);
          fields.push('assignedPrinterName');
        }
        if (shop.autoDeleteAfterPrint) {
          await deleteOrderFileChunks(orderId);
          patch.fileDeleted = true;
          fields.push('fileDeleted');
        }
        await fsPatch(`mudron_orders/${orderId}`, patch, fields);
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
      if (shop.autoPrint) {
        const devicesRaw = await fsQueryEq<DeviceDoc>('mudron_devices', 'shopSlug', shop.shopSlug, '', 50);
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

      const fileChunkCount = await saveOrderFileChunks(orderId, fileBuf);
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
