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
    out.push({
      id,
      name,
      status,
      type,
      paperSizes: paperSizes.length > 0 ? paperSizes.slice(0, 6) : ['A4'],
      duplexSizes: duplexSizes.slice(0, 6),
      enabled: prev ? prev.enabled : obj.enabled !== false,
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
  "IH0KCiAgICAgICAgcHJpdmF0ZSBzdGF0aWMgc3RyaW5nIEZpbmRTdW1hdHJhUGRmKCkKICAgICAgICB7CiAgICAgICAgICAgIHN0" +
  "cmluZ1tdIGNhbmRpZGF0ZXMgPSBuZXcgc3RyaW5nW10gewogICAgICAgICAgICAgICAgUGF0aC5Db21iaW5lKEVudmlyb25tZW50" +
  "LkdldEZvbGRlclBhdGgoRW52aXJvbm1lbnQuU3BlY2lhbEZvbGRlci5Mb2NhbEFwcGxpY2F0aW9uRGF0YSksIEAiU3VtYXRyYVBE" +
  "RlxTdW1hdHJhUERGLmV4ZSIpLAogICAgICAgICAgICAgICAgUGF0aC5Db21iaW5lKEVudmlyb25tZW50LkdldEZvbGRlclBhdGgo" +
  "RW52aXJvbm1lbnQuU3BlY2lhbEZvbGRlci5Qcm9ncmFtRmlsZXMpLCBAIlN1bWF0cmFQREZcU3VtYXRyYVBERi5leGUiKSwKICAg" +
  "ICAgICAgICAgICAgIFBhdGguQ29tYmluZShFbnZpcm9ubWVudC5HZXRGb2xkZXJQYXRoKEVudmlyb25tZW50LlNwZWNpYWxGb2xk" +
  "ZXIuUHJvZ3JhbUZpbGVzWDg2KSwgQCJTdW1hdHJhUERGXFN1bWF0cmFQREYuZXhlIikKICAgICAgICAgICAgfTsKICAgICAgICAg" +
  "ICAgZm9yZWFjaCAoc3RyaW5nIGMgaW4gY2FuZGlkYXRlcykKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgaWYgKCFzdHJp" +
  "bmcuSXNOdWxsT3JFbXB0eShjKSAmJiBGaWxlLkV4aXN0cyhjKSkgcmV0dXJuIGM7CiAgICAgICAgICAgIH0KICAgICAgICAgICAg" +
  "cmV0dXJuIG51bGw7CiAgICAgICAgfQoKICAgICAgICBwdWJsaWMgc3RhdGljIHZvaWQgUHJpbnRGaWxlKHN0cmluZyBmaWxlUGF0" +
  "aCwgc3RyaW5nIHByaW50ZXJOYW1lLCBpbnQgY29waWVzLCBib29sIGlzQ29sb3IsIGJvb2wgaXNEdXBsZXgsIHN0cmluZyBwYXBl" +
  "clNpemUpCiAgICAgICAgewogICAgICAgICAgICBpZiAoY29waWVzIDwgMSkgY29waWVzID0gMTsKICAgICAgICAgICAgc3RyaW5n" +
  "IGV4dCA9IChQYXRoLkdldEV4dGVuc2lvbihmaWxlUGF0aCkgPz8gIiIpLlRvTG93ZXJJbnZhcmlhbnQoKTsKICAgICAgICAgICAg" +
  "Ym9vbCBpc0ltYWdlID0gKGV4dCA9PSAiLnBuZyIgfHwgZXh0ID09ICIuanBnIiB8fCBleHQgPT0gIi5qcGVnIiB8fCBleHQgPT0g" +
  "Ii5ibXAiIHx8IGV4dCA9PSAiLmdpZiIgfHwgZXh0ID09ICIud2VicCIpOwoKICAgICAgICAgICAgaWYgKGlzSW1hZ2UgJiYgZXh0" +
  "ICE9ICIud2VicCIpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIHVzaW5nIChJbWFnZSBpbWcgPSBJbWFnZS5Gcm9tRmls" +
  "ZShmaWxlUGF0aCkpCiAgICAgICAgICAgICAgICB1c2luZyAoUHJpbnREb2N1bWVudCBkb2MgPSBuZXcgUHJpbnREb2N1bWVudCgp" +
  "KQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIGlmICghc3RyaW5nLklzTnVsbE9yRW1wdHkocHJpbnRlck5h" +
  "bWUpKQogICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgZG9jLlByaW50ZXJTZXR0aW5ncy5Qcmlu" +
  "dGVyTmFtZSA9IHByaW50ZXJOYW1lOwogICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgICAgICBkb2MuUHJpbnRl" +
  "clNldHRpbmdzLkNvcGllcyA9IChzaG9ydClNYXRoLk1pbig5OSwgY29waWVzKTsKICAgICAgICAgICAgICAgICAgICBkb2MuRGVm" +
  "YXVsdFBhZ2VTZXR0aW5ncy5Db2xvciA9IGlzQ29sb3I7CiAgICAgICAgICAgICAgICAgICAgaWYgKGlzRHVwbGV4ICYmIGRvYy5Q" +
  "cmludGVyU2V0dGluZ3MuQ2FuRHVwbGV4KQogICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgZG9j" +
  "LlByaW50ZXJTZXR0aW5ncy5EdXBsZXggPSBEdXBsZXguVmVydGljYWw7CiAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAg" +
  "ICAgICAgICAgIGlmICghc3RyaW5nLklzTnVsbE9yRW1wdHkocGFwZXJTaXplKSkKICAgICAgICAgICAgICAgICAgICB7CiAgICAg" +
  "ICAgICAgICAgICAgICAgICAgIGZvcmVhY2ggKFBhcGVyU2l6ZSBwcyBpbiBkb2MuUHJpbnRlclNldHRpbmdzLlBhcGVyU2l6ZXMp" +
  "CiAgICAgICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgICAgIGlmIChzdHJpbmcuRXF1YWxzKHBz" +
  "LlBhcGVyTmFtZSwgcGFwZXJTaXplLCBTdHJpbmdDb21wYXJpc29uLk9yZGluYWxJZ25vcmVDYXNlKSB8fAogICAgICAgICAgICAg" +
  "ICAgICAgICAgICAgICAgICAgIChwYXBlclNpemUgPT0gIkE0IiAmJiBwcy5LaW5kID09IFBhcGVyS2luZC5BNCkgfHwKICAgICAg" +
  "ICAgICAgICAgICAgICAgICAgICAgICAgICAocGFwZXJTaXplID09ICJMZWdhbCIgJiYgcHMuS2luZCA9PSBQYXBlcktpbmQuTGVn" +
  "YWwpIHx8CiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgKHBhcGVyU2l6ZSA9PSAiQTMiICYmIHBzLktpbmQgPT0gUGFw" +
  "ZXJLaW5kLkEzKSkKICAgICAgICAgICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICBk" +
  "b2MuRGVmYXVsdFBhZ2VTZXR0aW5ncy5QYXBlclNpemUgPSBwczsKICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICBicmVh" +
  "azsKICAgICAgICAgICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAg" +
  "ICAgIH0KICAgICAgICAgICAgICAgICAgICBkb2MuUHJpbnRDb250cm9sbGVyID0gbmV3IFN0YW5kYXJkUHJpbnRDb250cm9sbGVy" +
  "KCk7CiAgICAgICAgICAgICAgICAgICAgZG9jLlByaW50UGFnZSArPSBkZWxlZ2F0ZSAob2JqZWN0IHNlbmRlciwgUHJpbnRQYWdl" +
  "RXZlbnRBcmdzIGUpCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICBSZWN0YW5nbGUgbSA9IGUu" +
  "TWFyZ2luQm91bmRzOwogICAgICAgICAgICAgICAgICAgICAgICBpZiAoaW1nLldpZHRoID4gaW1nLkhlaWdodCAmJiBtLkhlaWdo" +
  "dCA+IG0uV2lkdGgpCiAgICAgICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgICAgIGUuUGFnZVNl" +
  "dHRpbmdzLkxhbmRzY2FwZSA9IHRydWU7CiAgICAgICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgICAgICAgICAg" +
  "ZmxvYXQgcmF0aW8gPSBNYXRoLk1pbigoZmxvYXQpbS5XaWR0aCAvIGltZy5XaWR0aCwgKGZsb2F0KW0uSGVpZ2h0IC8gaW1nLkhl" +
  "aWdodCk7CiAgICAgICAgICAgICAgICAgICAgICAgIGludCB3ID0gKGludCkoaW1nLldpZHRoICogcmF0aW8pOwogICAgICAgICAg" +
  "ICAgICAgICAgICAgICBpbnQgaCA9IChpbnQpKGltZy5IZWlnaHQgKiByYXRpbyk7CiAgICAgICAgICAgICAgICAgICAgICAgIGlu" +
  "dCB4ID0gbS5MZWZ0ICsgKG0uV2lkdGggLSB3KSAvIDI7CiAgICAgICAgICAgICAgICAgICAgICAgIGludCB5ID0gbS5Ub3AgKyAo" +
  "bS5IZWlnaHQgLSBoKSAvIDI7CiAgICAgICAgICAgICAgICAgICAgICAgIGUuR3JhcGhpY3MuRHJhd0ltYWdlKGltZywgbmV3IFJl" +
  "Y3RhbmdsZSh4LCB5LCB3LCBoKSk7CiAgICAgICAgICAgICAgICAgICAgICAgIGUuSGFzTW9yZVBhZ2VzID0gZmFsc2U7CiAgICAg" +
  "ICAgICAgICAgICAgICAgfTsKICAgICAgICAgICAgICAgICAgICBkb2MuUHJpbnQoKTsKICAgICAgICAgICAgICAgIH0KICAgICAg" +
  "ICAgICAgICAgIHJldHVybjsKICAgICAgICAgICAgfQoKICAgICAgICAgICAgc3RyaW5nIHN1bWF0cmEgPSBGaW5kU3VtYXRyYVBk" +
  "ZigpOwogICAgICAgICAgICBpZiAoIXN0cmluZy5Jc051bGxPckVtcHR5KHN1bWF0cmEpICYmIGV4dCA9PSAiLnBkZiIpCiAgICAg" +
  "ICAgICAgIHsKICAgICAgICAgICAgICAgIHN0cmluZyBzZXR0aW5ncyA9IGNvcGllcyArICJ4IjsKICAgICAgICAgICAgICAgIHNl" +
  "dHRpbmdzICs9IGlzQ29sb3IgPyAiLGNvbG9yIiA6ICIsbW9ub2Nocm9tZSI7CiAgICAgICAgICAgICAgICBpZiAoaXNEdXBsZXgp" +
  "IHNldHRpbmdzICs9ICIsZHVwbGV4bG9uZyI7CiAgICAgICAgICAgICAgICBpZiAoIXN0cmluZy5Jc051bGxPckVtcHR5KHBhcGVy" +
  "U2l6ZSkpIHNldHRpbmdzICs9ICIscGFwZXI9IiArIHBhcGVyU2l6ZTsKCiAgICAgICAgICAgICAgICBQcm9jZXNzU3RhcnRJbmZv" +
  "IHBzaSA9IG5ldyBQcm9jZXNzU3RhcnRJbmZvKCk7CiAgICAgICAgICAgICAgICBwc2kuRmlsZU5hbWUgPSBzdW1hdHJhOwogICAg" +
  "ICAgICAgICAgICAgcHNpLkFyZ3VtZW50cyA9IHN0cmluZy5Gb3JtYXQoIi1wcmludC10byBcInswfVwiIC1wcmludC1zZXR0aW5n" +
  "cyBcInsxfVwiIC1zaWxlbnQgXCJ7Mn1cIiIsIHByaW50ZXJOYW1lLCBzZXR0aW5ncywgZmlsZVBhdGgpOwogICAgICAgICAgICAg" +
  "ICAgcHNpLldpbmRvd1N0eWxlID0gUHJvY2Vzc1dpbmRvd1N0eWxlLkhpZGRlbjsKICAgICAgICAgICAgICAgIHBzaS5DcmVhdGVO" +
  "b1dpbmRvdyA9IHRydWU7CiAgICAgICAgICAgICAgICB1c2luZyAoUHJvY2VzcyBwcm9jID0gUHJvY2Vzcy5TdGFydChwc2kpKQog" +
  "ICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIGlmIChwcm9jICE9IG51bGwpIHByb2MuV2FpdEZvckV4aXQoNjAw" +
  "MDApOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgcmV0dXJuOwogICAgICAgICAgICB9CgogICAgICAgICAgICAv" +
  "LyBGYWxsYmFjayBTaGVsbCBQcmludFRvCiAgICAgICAgICAgIGZvciAoaW50IGkgPSAwOyBpIDwgY29waWVzOyBpKyspCiAgICAg" +
  "ICAgICAgIHsKICAgICAgICAgICAgICAgIFByb2Nlc3NTdGFydEluZm8gcHNpID0gbmV3IFByb2Nlc3NTdGFydEluZm8oKTsKICAg" +
  "ICAgICAgICAgICAgIHBzaS5GaWxlTmFtZSA9IGZpbGVQYXRoOwogICAgICAgICAgICAgICAgcHNpLlZlcmIgPSAiUHJpbnRUbyI7" +
  "CiAgICAgICAgICAgICAgICBwc2kuQXJndW1lbnRzID0gIlwiIiArIHByaW50ZXJOYW1lICsgIlwiIjsKICAgICAgICAgICAgICAg" +
  "IHBzaS5Vc2VTaGVsbEV4ZWN1dGUgPSB0cnVlOwogICAgICAgICAgICAgICAgcHNpLldpbmRvd1N0eWxlID0gUHJvY2Vzc1dpbmRv" +
  "d1N0eWxlLkhpZGRlbjsKICAgICAgICAgICAgICAgIHVzaW5nIChQcm9jZXNzIHByb2MgPSBQcm9jZXNzLlN0YXJ0KHBzaSkpCiAg" +
  "ICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgaWYgKHByb2MgIT0gbnVsbCkgcHJvYy5XYWl0Rm9yRXhpdCg0NTAw" +
  "MCk7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgIH0KICAgICAgICB9CiAgICB9CgogICAgaW50ZXJuYWwgc3RhdGljIGNs" +
  "YXNzIE11ZHJvbkFwaQogICAgewogICAgICAgIHByaXZhdGUgc3RhdGljIHJlYWRvbmx5IEphdmFTY3JpcHRTZXJpYWxpemVyIEpz" +
  "b24gPSBuZXcgSmF2YVNjcmlwdFNlcmlhbGl6ZXIoKTsKCiAgICAgICAgc3RhdGljIE11ZHJvbkFwaSgpCiAgICAgICAgewogICAg" +
  "ICAgICAgICB0cnkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgLy8gRW5hYmxlIFRMUyAxLjIgKyBUTFMgMS4xICsgVExT" +
  "IDEuMAogICAgICAgICAgICAgICAgU2VydmljZVBvaW50TWFuYWdlci5TZWN1cml0eVByb3RvY29sID0gKFNlY3VyaXR5UHJvdG9j" +
  "b2xUeXBlKSgzMDcyIHwgNzY4IHwgMTkyKTsKICAgICAgICAgICAgfQogICAgICAgICAgICBjYXRjaAogICAgICAgICAgICB7CiAg" +
  "ICAgICAgICAgICAgICB0cnkgeyBTZXJ2aWNlUG9pbnRNYW5hZ2VyLlNlY3VyaXR5UHJvdG9jb2wgPSAoU2VjdXJpdHlQcm90b2Nv" +
  "bFR5cGUpMzA3MjsgfSBjYXRjaCB7IH0KICAgICAgICAgICAgfQogICAgICAgICAgICBKc29uLk1heEpzb25MZW5ndGggPSAyMCAq" +
  "IDEwMjQgKiAxMDI0OwogICAgICAgIH0KCiAgICAgICAgcHJpdmF0ZSBzdGF0aWMgdm9pZCBBcHBseUF1dGhIZWFkZXJzKEh0dHBX" +
  "ZWJSZXF1ZXN0IHJlcSwgc3RyaW5nIGRldmljZUlkLCBzdHJpbmcgZGV2aWNlVG9rZW4pCiAgICAgICAgewogICAgICAgICAgICBp" +
  "ZiAoIXN0cmluZy5Jc051bGxPckVtcHR5KGRldmljZUlkKSkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgcmVxLkhlYWRl" +
  "cnMuQWRkKCJ4LWRldmljZS1pZCIsIGRldmljZUlkKTsKICAgICAgICAgICAgfQogICAgICAgICAgICBpZiAoIXN0cmluZy5Jc051" +
  "bGxPckVtcHR5KGRldmljZVRva2VuKSkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgcmVxLkhlYWRlcnMuQWRkKCJ4LWRl" +
  "dmljZS10b2tlbiIsIGRldmljZVRva2VuKTsKICAgICAgICAgICAgICAgIHJlcS5IZWFkZXJzLkFkZCgiQXV0aG9yaXphdGlvbiIs" +
  "ICJCZWFyZXIgIiArIGRldmljZVRva2VuKTsKICAgICAgICAgICAgfQogICAgICAgIH0KCiAgICAgICAgcHVibGljIHN0YXRpYyBE" +
  "aWN0aW9uYXJ5PHN0cmluZywgb2JqZWN0PiBQb3N0SnNvbihzdHJpbmcgdXJsLCBvYmplY3QgcGF5bG9hZCwgc3RyaW5nIGRldmlj" +
  "ZUlkLCBzdHJpbmcgZGV2aWNlVG9rZW4sIG91dCBzdHJpbmcgZXJyb3JNc2cpCiAgICAgICAgewogICAgICAgICAgICBlcnJvck1z" +
  "ZyA9ICIiOwogICAgICAgICAgICB0cnkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgc3RyaW5nIGJvZHkgPSBKc29uLlNl" +
  "cmlhbGl6ZShwYXlsb2FkKTsKICAgICAgICAgICAgICAgIGJ5dGVbXSBieXRlcyA9IEVuY29kaW5nLlVURjguR2V0Qnl0ZXMoYm9k" +
  "eSk7CiAgICAgICAgICAgICAgICBIdHRwV2ViUmVxdWVzdCByZXEgPSAoSHR0cFdlYlJlcXVlc3QpV2ViUmVxdWVzdC5DcmVhdGUo" +
  "dXJsKTsKICAgICAgICAgICAgICAgIHJlcS5NZXRob2QgPSAiUE9TVCI7CiAgICAgICAgICAgICAgICByZXEuQ29udGVudFR5cGUg" +
  "PSAiYXBwbGljYXRpb24vanNvbjsgY2hhcnNldD11dGYtOCI7CiAgICAgICAgICAgICAgICByZXEuQ29udGVudExlbmd0aCA9IGJ5" +
  "dGVzLkxlbmd0aDsKICAgICAgICAgICAgICAgIHJlcS5UaW1lb3V0ID0gMjAwMDA7CiAgICAgICAgICAgICAgICByZXEuUmVhZFdy" +
  "aXRlVGltZW91dCA9IDIwMDAwOwogICAgICAgICAgICAgICAgQXBwbHlBdXRoSGVhZGVycyhyZXEsIGRldmljZUlkLCBkZXZpY2VU" +
  "b2tlbik7CiAgICAgICAgICAgICAgICB1c2luZyAoU3RyZWFtIHN0ID0gcmVxLkdldFJlcXVlc3RTdHJlYW0oKSkKICAgICAgICAg" +
  "ICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBzdC5Xcml0ZShieXRlcywgMCwgYnl0ZXMuTGVuZ3RoKTsKICAgICAgICAgICAg" +
  "ICAgIH0KICAgICAgICAgICAgICAgIHVzaW5nIChIdHRwV2ViUmVzcG9uc2UgcmVzcCA9IChIdHRwV2ViUmVzcG9uc2UpcmVxLkdl" +
  "dFJlc3BvbnNlKCkpCiAgICAgICAgICAgICAgICB1c2luZyAoU3RyZWFtUmVhZGVyIHNyID0gbmV3IFN0cmVhbVJlYWRlcihyZXNw" +
  "LkdldFJlc3BvbnNlU3RyZWFtKCksIEVuY29kaW5nLlVURjgpKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAg" +
  "IHN0cmluZyB0ZXh0ID0gc3IuUmVhZFRvRW5kKCk7CiAgICAgICAgICAgICAgICAgICAgcmV0dXJuIEpzb24uRGVzZXJpYWxpemU8" +
  "RGljdGlvbmFyeTxzdHJpbmcsIG9iamVjdD4+KHRleHQpOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICB9CiAgICAgICAg" +
  "ICAgIGNhdGNoIChXZWJFeGNlcHRpb24gd2V4KQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBlcnJvck1zZyA9IEV4dHJh" +
  "Y3RXZWJFcnJvcih3ZXgpOwogICAgICAgICAgICAgICAgcmV0dXJuIG51bGw7CiAgICAgICAgICAgIH0KICAgICAgICAgICAgY2F0" +
  "Y2ggKEV4Y2VwdGlvbiBleCkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgZXJyb3JNc2cgPSBleC5NZXNzYWdlOwogICAg" +
  "ICAgICAgICAgICAgcmV0dXJuIG51bGw7CiAgICAgICAgICAgIH0KICAgICAgICB9CgogICAgICAgIHB1YmxpYyBzdGF0aWMgRGlj" +
  "dGlvbmFyeTxzdHJpbmcsIG9iamVjdD4gR2V0SnNvbihzdHJpbmcgdXJsLCBzdHJpbmcgZGV2aWNlSWQsIHN0cmluZyBkZXZpY2VU" +
  "b2tlbiwgb3V0IHN0cmluZyBlcnJvck1zZykKICAgICAgICB7CiAgICAgICAgICAgIGVycm9yTXNnID0gIiI7CiAgICAgICAgICAg" +
  "IHRyeQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBIdHRwV2ViUmVxdWVzdCByZXEgPSAoSHR0cFdlYlJlcXVlc3QpV2Vi" +
  "UmVxdWVzdC5DcmVhdGUodXJsKTsKICAgICAgICAgICAgICAgIHJlcS5NZXRob2QgPSAiR0VUIjsKICAgICAgICAgICAgICAgIHJl" +
  "cS5UaW1lb3V0ID0gMjAwMDA7CiAgICAgICAgICAgICAgICBBcHBseUF1dGhIZWFkZXJzKHJlcSwgZGV2aWNlSWQsIGRldmljZVRv" +
  "a2VuKTsKICAgICAgICAgICAgICAgIHVzaW5nIChIdHRwV2ViUmVzcG9uc2UgcmVzcCA9IChIdHRwV2ViUmVzcG9uc2UpcmVxLkdl" +
  "dFJlc3BvbnNlKCkpCiAgICAgICAgICAgICAgICB1c2luZyAoU3RyZWFtUmVhZGVyIHNyID0gbmV3IFN0cmVhbVJlYWRlcihyZXNw" +
  "LkdldFJlc3BvbnNlU3RyZWFtKCksIEVuY29kaW5nLlVURjgpKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAg" +
  "IHN0cmluZyB0ZXh0ID0gc3IuUmVhZFRvRW5kKCk7CiAgICAgICAgICAgICAgICAgICAgcmV0dXJuIEpzb24uRGVzZXJpYWxpemU8" +
  "RGljdGlvbmFyeTxzdHJpbmcsIG9iamVjdD4+KHRleHQpOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICB9CiAgICAgICAg" +
  "ICAgIGNhdGNoIChXZWJFeGNlcHRpb24gd2V4KQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBlcnJvck1zZyA9IEV4dHJh" +
  "Y3RXZWJFcnJvcih3ZXgpOwogICAgICAgICAgICAgICAgcmV0dXJuIG51bGw7CiAgICAgICAgICAgIH0KICAgICAgICAgICAgY2F0" +
  "Y2ggKEV4Y2VwdGlvbiBleCkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgZXJyb3JNc2cgPSBleC5NZXNzYWdlOwogICAg" +
  "ICAgICAgICAgICAgcmV0dXJuIG51bGw7CiAgICAgICAgICAgIH0KICAgICAgICB9CgogICAgICAgIHB1YmxpYyBzdGF0aWMgc3Ry" +
  "aW5nIERvd25sb2FkRmlsZShzdHJpbmcgdXJsLCBzdHJpbmcgb3V0UGF0aCwgc3RyaW5nIGRldmljZUlkLCBzdHJpbmcgZGV2aWNl" +
  "VG9rZW4pCiAgICAgICAgewogICAgICAgICAgICBIdHRwV2ViUmVxdWVzdCByZXEgPSAoSHR0cFdlYlJlcXVlc3QpV2ViUmVxdWVz" +
  "dC5DcmVhdGUodXJsKTsKICAgICAgICAgICAgcmVxLk1ldGhvZCA9ICJHRVQiOwogICAgICAgICAgICByZXEuVGltZW91dCA9IDYw" +
  "MDAwOwogICAgICAgICAgICBBcHBseUF1dGhIZWFkZXJzKHJlcSwgZGV2aWNlSWQsIGRldmljZVRva2VuKTsKICAgICAgICAgICAg" +
  "dXNpbmcgKEh0dHBXZWJSZXNwb25zZSByZXNwID0gKEh0dHBXZWJSZXNwb25zZSlyZXEuR2V0UmVzcG9uc2UoKSkKICAgICAgICAg" +
  "ICAgdXNpbmcgKFN0cmVhbSBpbnB1dCA9IHJlc3AuR2V0UmVzcG9uc2VTdHJlYW0oKSkKICAgICAgICAgICAgdXNpbmcgKEZpbGVT" +
  "dHJlYW0gb3V0cHV0ID0gbmV3IEZpbGVTdHJlYW0ob3V0UGF0aCwgRmlsZU1vZGUuQ3JlYXRlLCBGaWxlQWNjZXNzLldyaXRlKSkK" +
  "ICAgICAgICAgICAgewogICAgICAgICAgICAgICAgYnl0ZVtdIGJ1ZiA9IG5ldyBieXRlWzE2Mzg0XTsKICAgICAgICAgICAgICAg" +
  "IGludCBuOwogICAgICAgICAgICAgICAgd2hpbGUgKChuID0gaW5wdXQuUmVhZChidWYsIDAsIGJ1Zi5MZW5ndGgpKSA+IDApCiAg" +
  "ICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgb3V0cHV0LldyaXRlKGJ1ZiwgMCwgbik7CiAgICAgICAgICAgICAg" +
  "ICB9CiAgICAgICAgICAgIH0KICAgICAgICAgICAgcmV0dXJuIG91dFBhdGg7CiAgICAgICAgfQoKICAgICAgICBwcml2YXRlIHN0" +
  "YXRpYyBzdHJpbmcgRXh0cmFjdFdlYkVycm9yKFdlYkV4Y2VwdGlvbiB3ZXgpCiAgICAgICAgewogICAgICAgICAgICB0cnkKICAg" +
  "ICAgICAgICAgewogICAgICAgICAgICAgICAgaWYgKHdleC5SZXNwb25zZSAhPSBudWxsKQogICAgICAgICAgICAgICAgewogICAg" +
  "ICAgICAgICAgICAgICAgIHVzaW5nIChTdHJlYW1SZWFkZXIgc3IgPSBuZXcgU3RyZWFtUmVhZGVyKHdleC5SZXNwb25zZS5HZXRS" +
  "ZXNwb25zZVN0cmVhbSgpLCBFbmNvZGluZy5VVEY4KSkKICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAg" +
  "ICAgIHN0cmluZyB0ZXh0ID0gc3IuUmVhZFRvRW5kKCk7CiAgICAgICAgICAgICAgICAgICAgICAgIHRyeQogICAgICAgICAgICAg" +
  "ICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICBEaWN0aW9uYXJ5PHN0cmluZywgb2JqZWN0PiBvYmogPSBK" +
  "c29uLkRlc2VyaWFsaXplPERpY3Rpb25hcnk8c3RyaW5nLCBvYmplY3Q+Pih0ZXh0KTsKICAgICAgICAgICAgICAgICAgICAgICAg" +
  "ICAgIGlmIChvYmogIT0gbnVsbCAmJiBvYmouQ29udGFpbnNLZXkoImVycm9yIikgJiYgb2JqWyJlcnJvciJdICE9IG51bGwpCiAg" +
  "ICAgICAgICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgcmV0dXJuIENvbnZlcnQu" +
  "VG9TdHJpbmcob2JqWyJlcnJvciJdKTsKICAgICAgICAgICAgICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgICAgICAg" +
  "ICAgfQogICAgICAgICAgICAgICAgICAgICAgICBjYXRjaCB7IH0KICAgICAgICAgICAgICAgICAgICAgICAgaWYgKCFzdHJpbmcu" +
  "SXNOdWxsT3JFbXB0eSh0ZXh0KSkgcmV0dXJuIHRleHQ7CiAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgfQog" +
  "ICAgICAgICAgICB9CiAgICAgICAgICAgIGNhdGNoIHsgfQogICAgICAgICAgICByZXR1cm4gd2V4Lk1lc3NhZ2U7CiAgICAgICAg" +
  "fQogICAgfQoKICAgIHB1YmxpYyBjbGFzcyBQYWlyaW5nRm9ybSA6IEZvcm0KICAgIHsKICAgICAgICBwcml2YXRlIFRleHRCb3gg" +
  "dHh0U2VydmVyOwogICAgICAgIHByaXZhdGUgVGV4dEJveCB0eHRDb2RlOwogICAgICAgIHByaXZhdGUgTGFiZWwgbGJsRXJyb3I7" +
  "CiAgICAgICAgcHJpdmF0ZSBCdXR0b24gYnRuQ29ubmVjdDsKICAgICAgICBwdWJsaWMgQWdlbnRDb25maWcgUmVzdWx0Q29uZmln" +
  "OwoKICAgICAgICBwdWJsaWMgUGFpcmluZ0Zvcm0oQWdlbnRDb25maWcgaW5pdGlhbCkKICAgICAgICB7CiAgICAgICAgICAgIFRl" +
  "eHQgPSAiTXVkcm9uIFByaW50IEFnZW50IjsKICAgICAgICAgICAgRm9ybUJvcmRlclN0eWxlID0gRm9ybUJvcmRlclN0eWxlLkZp" +
  "eGVkRGlhbG9nOwogICAgICAgICAgICBNYXhpbWl6ZUJveCA9IGZhbHNlOwogICAgICAgICAgICBNaW5pbWl6ZUJveCA9IGZhbHNl" +
  "OwogICAgICAgICAgICBTdGFydFBvc2l0aW9uID0gRm9ybVN0YXJ0UG9zaXRpb24uQ2VudGVyU2NyZWVuOwogICAgICAgICAgICBD" +
  "bGllbnRTaXplID0gbmV3IFNpemUoNDMwLCAyNjApOwogICAgICAgICAgICBCYWNrQ29sb3IgPSBDb2xvci5XaGl0ZTsKICAgICAg" +
  "ICAgICAgRm9udCA9IG5ldyBGb250KCJTZWdvZSBVSSIsIDkuNWYsIEZvbnRTdHlsZS5SZWd1bGFyKTsKICAgICAgICAgICAgdHJ5" +
  "IHsgSWNvbiA9IEljb25IZWxwZXIuQ3JlYXRlVHJheUljb24odHJ1ZSk7IH0gY2F0Y2ggeyB9CgogICAgICAgICAgICBMYWJlbCBs" +
  "YmxUaXRsZSA9IG5ldyBMYWJlbCgpOwogICAgICAgICAgICBsYmxUaXRsZS5UZXh0ID0gIkNvbm5lY3QgQ29tcHV0ZXIgdG8gTXVk" +
  "cm9uIjsKICAgICAgICAgICAgbGJsVGl0bGUuRm9udCA9IG5ldyBGb250KCJTZWdvZSBVSSIsIDEzZiwgRm9udFN0eWxlLkJvbGQp" +
  "OwogICAgICAgICAgICBsYmxUaXRsZS5Gb3JlQ29sb3IgPSBDb2xvci5Gcm9tQXJnYigzNywgOTksIDIzNSk7CiAgICAgICAgICAg" +
  "IGxibFRpdGxlLkxvY2F0aW9uID0gbmV3IFBvaW50KDI0LCAxOCk7CiAgICAgICAgICAgIGxibFRpdGxlLlNpemUgPSBuZXcgU2l6" +
  "ZSgzODAsIDI4KTsKICAgICAgICAgICAgQ29udHJvbHMuQWRkKGxibFRpdGxlKTsKCiAgICAgICAgICAgIExhYmVsIGxibFN1YiA9" +
  "IG5ldyBMYWJlbCgpOwogICAgICAgICAgICBsYmxTdWIuVGV4dCA9ICJPbmUtdGltZSBzZXR1cC4gQWZ0ZXIgY29ubmVjdGluZywg" +
  "aXQgcnVucyBhdXRvbWF0aWNhbGx5IG9uIHN0YXJ0dXAuIjsKICAgICAgICAgICAgbGJsU3ViLkZvbnQgPSBuZXcgRm9udCgiU2Vn" +
  "b2UgVUkiLCA4LjVmLCBGb250U3R5bGUuUmVndWxhcik7CiAgICAgICAgICAgIGxibFN1Yi5Gb3JlQ29sb3IgPSBDb2xvci5Gcm9t" +
  "QXJnYigxMDAsIDExNiwgMTM5KTsKICAgICAgICAgICAgbGJsU3ViLkxvY2F0aW9uID0gbmV3IFBvaW50KDI1LCA0Nik7CiAgICAg" +
  "ICAgICAgIGxibFN1Yi5TaXplID0gbmV3IFNpemUoMzgwLCAxOCk7CiAgICAgICAgICAgIENvbnRyb2xzLkFkZChsYmxTdWIpOwoK" +
  "ICAgICAgICAgICAgTGFiZWwgbGJsU2VydmVyID0gbmV3IExhYmVsKCk7CiAgICAgICAgICAgIGxibFNlcnZlci5UZXh0ID0gIlNl" +
  "cnZlciBVUkw6IjsKICAgICAgICAgICAgbGJsU2VydmVyLkxvY2F0aW9uID0gbmV3IFBvaW50KDI0LCA3Nik7CiAgICAgICAgICAg" +
  "IGxibFNlcnZlci5TaXplID0gbmV3IFNpemUoMzgwLCAxOCk7CiAgICAgICAgICAgIENvbnRyb2xzLkFkZChsYmxTZXJ2ZXIpOwoK" +
  "ICAgICAgICAgICAgdHh0U2VydmVyID0gbmV3IFRleHRCb3goKTsKICAgICAgICAgICAgdHh0U2VydmVyLlRleHQgPSBzdHJpbmcu" +
  "SXNOdWxsT3JFbXB0eShpbml0aWFsLnNlcnZlclVybCkgPyAiaHR0cHM6Ly9uZXh0c3R1ZGlvLWFscGhhLnZlcmNlbC5hcHAiIDog" +
  "aW5pdGlhbC5zZXJ2ZXJVcmw7CiAgICAgICAgICAgIHR4dFNlcnZlci5Mb2NhdGlvbiA9IG5ldyBQb2ludCgyNCwgOTYpOwogICAg" +
  "ICAgICAgICB0eHRTZXJ2ZXIuU2l6ZSA9IG5ldyBTaXplKDM4MiwgMjYpOwogICAgICAgICAgICBDb250cm9scy5BZGQodHh0U2Vy" +
  "dmVyKTsKCiAgICAgICAgICAgIExhYmVsIGxibENvZGUgPSBuZXcgTGFiZWwoKTsKICAgICAgICAgICAgbGJsQ29kZS5UZXh0ID0g" +
  "IjYtRGlnaXQgUGFpcmluZyBDb2RlIChEZXZpY2VzIC0+ICsgQ29ubmVjdCBDb21wdXRlcik6IjsKICAgICAgICAgICAgbGJsQ29k" +
  "ZS5Mb2NhdGlvbiA9IG5ldyBQb2ludCgyNCwgMTMwKTsKICAgICAgICAgICAgbGJsQ29kZS5TaXplID0gbmV3IFNpemUoMzgwLCAx" +
  "OCk7CiAgICAgICAgICAgIENvbnRyb2xzLkFkZChsYmxDb2RlKTsKCiAgICAgICAgICAgIHR4dENvZGUgPSBuZXcgVGV4dEJveCgp" +
  "OwogICAgICAgICAgICB0eHRDb2RlLlRleHQgPSBpbml0aWFsLnBhaXJpbmdDb2RlID8/ICIiOwogICAgICAgICAgICB0eHRDb2Rl" +
  "LkZvbnQgPSBuZXcgRm9udCgiQ29uc29sYXMiLCAxM2YsIEZvbnRTdHlsZS5Cb2xkKTsKICAgICAgICAgICAgdHh0Q29kZS5UZXh0" +
  "QWxpZ24gPSBIb3Jpem9udGFsQWxpZ25tZW50LkNlbnRlcjsKICAgICAgICAgICAgdHh0Q29kZS5NYXhMZW5ndGggPSA4OwogICAg" +
  "ICAgICAgICB0eHRDb2RlLkxvY2F0aW9uID0gbmV3IFBvaW50KDI0LCAxNTApOwogICAgICAgICAgICB0eHRDb2RlLlNpemUgPSBu" +
  "ZXcgU2l6ZSgzODIsIDMwKTsKICAgICAgICAgICAgQ29udHJvbHMuQWRkKHR4dENvZGUpOwoKICAgICAgICAgICAgbGJsRXJyb3Ig" +
  "PSBuZXcgTGFiZWwoKTsKICAgICAgICAgICAgbGJsRXJyb3IuVGV4dCA9ICIiOwogICAgICAgICAgICBsYmxFcnJvci5Gb3JlQ29s" +
  "b3IgPSBDb2xvci5Gcm9tQXJnYigyMjAsIDM4LCAzOCk7CiAgICAgICAgICAgIGxibEVycm9yLkZvbnQgPSBuZXcgRm9udCgiU2Vn" +
  "b2UgVUkiLCA4LjVmLCBGb250U3R5bGUuUmVndWxhcik7CiAgICAgICAgICAgIGxibEVycm9yLkxvY2F0aW9uID0gbmV3IFBvaW50" +
  "KDI0LCAxODQpOwogICAgICAgICAgICBsYmxFcnJvci5TaXplID0gbmV3IFNpemUoMzgyLCAyMCk7CiAgICAgICAgICAgIENvbnRy" +
  "b2xzLkFkZChsYmxFcnJvcik7CgogICAgICAgICAgICBidG5Db25uZWN0ID0gbmV3IEJ1dHRvbigpOwogICAgICAgICAgICBidG5D" +
  "b25uZWN0LlRleHQgPSAiQ29ubmVjdCBBZ2VudCI7CiAgICAgICAgICAgIGJ0bkNvbm5lY3QuQmFja0NvbG9yID0gQ29sb3IuRnJv" +
  "bUFyZ2IoMzcsIDk5LCAyMzUpOwogICAgICAgICAgICBidG5Db25uZWN0LkZvcmVDb2xvciA9IENvbG9yLldoaXRlOwogICAgICAg" +
  "ICAgICBidG5Db25uZWN0LkZsYXRTdHlsZSA9IEZsYXRTdHlsZS5GbGF0OwogICAgICAgICAgICBidG5Db25uZWN0LkZsYXRBcHBl" +
  "YXJhbmNlLkJvcmRlclNpemUgPSAwOwogICAgICAgICAgICBidG5Db25uZWN0LkZvbnQgPSBuZXcgRm9udCgiU2Vnb2UgVUkiLCA5" +
  "LjVmLCBGb250U3R5bGUuQm9sZCk7CiAgICAgICAgICAgIGJ0bkNvbm5lY3QuTG9jYXRpb24gPSBuZXcgUG9pbnQoMjQsIDIwOCk7" +
  "CiAgICAgICAgICAgIGJ0bkNvbm5lY3QuU2l6ZSA9IG5ldyBTaXplKDE5MCwgMzYpOwogICAgICAgICAgICBidG5Db25uZWN0LkNs" +
  "aWNrICs9IE9uQ29ubmVjdENsaWNrOwogICAgICAgICAgICBDb250cm9scy5BZGQoYnRuQ29ubmVjdCk7CgogICAgICAgICAgICBC" +
  "dXR0b24gYnRuQ2FuY2VsID0gbmV3IEJ1dHRvbigpOwogICAgICAgICAgICBidG5DYW5jZWwuVGV4dCA9ICJDYW5jZWwiOwogICAg" +
  "ICAgICAgICBidG5DYW5jZWwuRmxhdFN0eWxlID0gRmxhdFN0eWxlLkZsYXQ7CiAgICAgICAgICAgIGJ0bkNhbmNlbC5Mb2NhdGlv" +
  "biA9IG5ldyBQb2ludCgyMjYsIDIwOCk7CiAgICAgICAgICAgIGJ0bkNhbmNlbC5TaXplID0gbmV3IFNpemUoMTgwLCAzNik7CiAg" +
  "ICAgICAgICAgIGJ0bkNhbmNlbC5DbGljayArPSBkZWxlZ2F0ZSB7IERpYWxvZ1Jlc3VsdCA9IERpYWxvZ1Jlc3VsdC5DYW5jZWw7" +
  "IENsb3NlKCk7IH07CiAgICAgICAgICAgIENvbnRyb2xzLkFkZChidG5DYW5jZWwpOwoKICAgICAgICAgICAgQWNjZXB0QnV0dG9u" +
  "ID0gYnRuQ29ubmVjdDsKICAgICAgICAgICAgQ2FuY2VsQnV0dG9uID0gYnRuQ2FuY2VsOwogICAgICAgICAgICBSZXN1bHRDb25m" +
  "aWcgPSBpbml0aWFsOwogICAgICAgIH0KCiAgICAgICAgcHJpdmF0ZSB2b2lkIE9uQ29ubmVjdENsaWNrKG9iamVjdCBzZW5kZXIs" +
  "IEV2ZW50QXJncyBlKQogICAgICAgIHsKICAgICAgICAgICAgc3RyaW5nIHNlcnZlciA9IHR4dFNlcnZlci5UZXh0LlRyaW0oKS5U" +
  "cmltRW5kKCcvJyk7CiAgICAgICAgICAgIHN0cmluZyBjb2RlID0gdHh0Q29kZS5UZXh0LlRyaW0oKS5SZXBsYWNlKCIgIiwgIiIp" +
  "LlJlcGxhY2UoIi0iLCAiIik7CiAgICAgICAgICAgIGlmIChzdHJpbmcuSXNOdWxsT3JFbXB0eShzZXJ2ZXIpIHx8ICFzZXJ2ZXIu" +
  "U3RhcnRzV2l0aCgiaHR0cCIsIFN0cmluZ0NvbXBhcmlzb24uT3JkaW5hbElnbm9yZUNhc2UpKQogICAgICAgICAgICB7CiAgICAg" +
  "ICAgICAgICAgICBsYmxFcnJvci5UZXh0ID0gIlBsZWFzZSBlbnRlciBhIHZhbGlkIFNlcnZlciBVUkwgKGh0dHBzOi8vLi4uKS4i" +
  "OwogICAgICAgICAgICAgICAgcmV0dXJuOwogICAgICAgICAgICB9CiAgICAgICAgICAgIGlmIChjb2RlLkxlbmd0aCAhPSA2KQog" +
  "ICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBsYmxFcnJvci5UZXh0ID0gIlBsZWFzZSBlbnRlciB0aGUgNi1kaWdpdCBwYWly" +
  "aW5nIGNvZGUuIjsKICAgICAgICAgICAgICAgIHJldHVybjsKICAgICAgICAgICAgfQoKICAgICAgICAgICAgYnRuQ29ubmVjdC5F" +
  "bmFibGVkID0gZmFsc2U7CiAgICAgICAgICAgIGJ0bkNvbm5lY3QuVGV4dCA9ICJDb25uZWN0aW5nLi4uIjsKICAgICAgICAgICAg" +
  "bGJsRXJyb3IuVGV4dCA9ICIiOwogICAgICAgICAgICBBcHBsaWNhdGlvbi5Eb0V2ZW50cygpOwoKICAgICAgICAgICAgRGljdGlv" +
  "bmFyeTxzdHJpbmcsIG9iamVjdD4gcGF5bG9hZCA9IG5ldyBEaWN0aW9uYXJ5PHN0cmluZywgb2JqZWN0PigpOwogICAgICAgICAg" +
  "ICBwYXlsb2FkWyJjb2RlIl0gPSBjb2RlOwogICAgICAgICAgICBwYXlsb2FkWyJkZXZpY2VOYW1lIl0gPSBFbnZpcm9ubWVudC5N" +
  "YWNoaW5lTmFtZTsKICAgICAgICAgICAgcGF5bG9hZFsicGxhdGZvcm0iXSA9ICJXaW5kb3dzIjsKICAgICAgICAgICAgcGF5bG9h" +
  "ZFsiYWdlbnRWZXJzaW9uIl0gPSAiMi4wIjsKICAgICAgICAgICAgcGF5bG9hZFsicHJpbnRlcnMiXSA9IFByaW50ZXJIZWxwZXIu" +
  "R2V0SW5zdGFsbGVkUHJpbnRlcnMoKTsKCiAgICAgICAgICAgIHN0cmluZyBlcnI7CiAgICAgICAgICAgIERpY3Rpb25hcnk8c3Ry" +
  "aW5nLCBvYmplY3Q+IHJlc3AgPSBNdWRyb25BcGkuUG9zdEpzb24oc2VydmVyICsgIi9hcGkvbXVkcm9uL2FnZW50L3BhaXIiLCBw" +
  "YXlsb2FkLCAiIiwgIiIsIG91dCBlcnIpOwogICAgICAgICAgICBpZiAocmVzcCAhPSBudWxsICYmIHJlc3AuQ29udGFpbnNLZXko" +
  "ImRldmljZVRva2VuIikgJiYgcmVzcC5Db250YWluc0tleSgiZGV2aWNlSWQiKSkKICAgICAgICAgICAgewogICAgICAgICAgICAg" +
  "ICAgUmVzdWx0Q29uZmlnLnNlcnZlclVybCA9IHNlcnZlcjsKICAgICAgICAgICAgICAgIFJlc3VsdENvbmZpZy5kZXZpY2VJZCA9" +
  "IENvbnZlcnQuVG9TdHJpbmcocmVzcFsiZGV2aWNlSWQiXSk7CiAgICAgICAgICAgICAgICBSZXN1bHRDb25maWcuZGV2aWNlVG9r" +
  "ZW4gPSBDb252ZXJ0LlRvU3RyaW5nKHJlc3BbImRldmljZVRva2VuIl0pOwogICAgICAgICAgICAgICAgUmVzdWx0Q29uZmlnLnBh" +
  "aXJpbmdDb2RlID0gIiI7CiAgICAgICAgICAgICAgICBpZiAocmVzcC5Db250YWluc0tleSgic2hvcE5hbWUiKSAmJiByZXNwWyJz" +
  "aG9wTmFtZSJdICE9IG51bGwpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgUmVzdWx0Q29uZmlnLnNob3BO" +
  "YW1lID0gQ29udmVydC5Ub1N0cmluZyhyZXNwWyJzaG9wTmFtZSJdKTsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAg" +
  "IENvbmZpZ1N0b3JlLlNhdmUoUmVzdWx0Q29uZmlnKTsKICAgICAgICAgICAgICAgIFN5c3RlbUludGVncmF0aW9uLlJlZ2lzdGVy" +
  "UGVybWFuZW50SW5zdGFsbCgpOwogICAgICAgICAgICAgICAgRGlhbG9nUmVzdWx0ID0gRGlhbG9nUmVzdWx0Lk9LOwogICAgICAg" +
  "ICAgICAgICAgQ2xvc2UoKTsKICAgICAgICAgICAgfQogICAgICAgICAgICBlbHNlCiAgICAgICAgICAgIHsKICAgICAgICAgICAg" +
  "ICAgIGJ0bkNvbm5lY3QuRW5hYmxlZCA9IHRydWU7CiAgICAgICAgICAgICAgICBidG5Db25uZWN0LlRleHQgPSAiQ29ubmVjdCBB" +
  "Z2VudCI7CiAgICAgICAgICAgICAgICBsYmxFcnJvci5UZXh0ID0gc3RyaW5nLklzTnVsbE9yRW1wdHkoZXJyKSA/ICJDb25uZWN0" +
  "aW9uIGZhaWxlZC4gQ2hlY2sgY29kZSAmIGludGVybmV0LiIgOiBlcnI7CiAgICAgICAgICAgIH0KICAgICAgICB9CiAgICB9Cgog" +
  "ICAgcHVibGljIGNsYXNzIFN0YXR1c0Zvcm0gOiBGb3JtCiAgICB7CiAgICAgICAgcHJpdmF0ZSBMYWJlbCBsYmxTdGF0dXM7CiAg" +
  "ICAgICAgcHJpdmF0ZSBMYWJlbCBsYmxQcmludGVyczsKICAgICAgICBwcml2YXRlIEJ1dHRvbiBidG5QYXVzZTsKICAgICAgICBw" +
  "cml2YXRlIEFnZW50Q29udGV4dCBjdHg7CgogICAgICAgIHB1YmxpYyBTdGF0dXNGb3JtKEFnZW50Q29udGV4dCBjb250ZXh0KQog" +
  "ICAgICAgIHsKICAgICAgICAgICAgY3R4ID0gY29udGV4dDsKICAgICAgICAgICAgVGV4dCA9ICJNdWRyb24gUHJpbnQgQWdlbnQi" +
  "OwogICAgICAgICAgICBGb3JtQm9yZGVyU3R5bGUgPSBGb3JtQm9yZGVyU3R5bGUuRml4ZWREaWFsb2c7CiAgICAgICAgICAgIE1h" +
  "eGltaXplQm94ID0gZmFsc2U7CiAgICAgICAgICAgIE1pbmltaXplQm94ID0gZmFsc2U7CiAgICAgICAgICAgIFN0YXJ0UG9zaXRp" +
  "b24gPSBGb3JtU3RhcnRQb3NpdGlvbi5DZW50ZXJTY3JlZW47CiAgICAgICAgICAgIENsaWVudFNpemUgPSBuZXcgU2l6ZSg0MjAs" +
  "IDI5MCk7CiAgICAgICAgICAgIEJhY2tDb2xvciA9IENvbG9yLldoaXRlOwogICAgICAgICAgICBGb250ID0gbmV3IEZvbnQoIlNl" +
  "Z29lIFVJIiwgOS41ZiwgRm9udFN0eWxlLlJlZ3VsYXIpOwogICAgICAgICAgICB0cnkgeyBJY29uID0gSWNvbkhlbHBlci5DcmVh" +
  "dGVUcmF5SWNvbih0cnVlKTsgfSBjYXRjaCB7IH0KCiAgICAgICAgICAgIFBpY3R1cmVCb3ggcGIgPSBuZXcgUGljdHVyZUJveCgp" +
  "OwogICAgICAgICAgICBwYi5JbWFnZSA9IEljb25IZWxwZXIuRHJhd1ByaW50ZXJCaXRtYXAoNDgsIHRydWUsIGN0eC5Jc0Nvbm5l" +
  "Y3RlZCAmJiAhY3R4LkNvbmZpZy5hdXRvUHJpbnRQYXVzZWQpOwogICAgICAgICAgICBwYi5Mb2NhdGlvbiA9IG5ldyBQb2ludCgy" +
  "MCwgMTgpOwogICAgICAgICAgICBwYi5TaXplID0gbmV3IFNpemUoNDgsIDQ4KTsKICAgICAgICAgICAgcGIuU2l6ZU1vZGUgPSBQ" +
  "aWN0dXJlQm94U2l6ZU1vZGUuU3RyZXRjaEltYWdlOwogICAgICAgICAgICBDb250cm9scy5BZGQocGIpOwoKICAgICAgICAgICAg" +
  "TGFiZWwgbGJsVGl0bGUgPSBuZXcgTGFiZWwoKTsKICAgICAgICAgICAgbGJsVGl0bGUuVGV4dCA9ICJNdWRyb24gUHJpbnQgQWdl" +
  "bnQiOwogICAgICAgICAgICBsYmxUaXRsZS5Gb250ID0gbmV3IEZvbnQoIlNlZ29lIFVJIiwgMTNmLCBGb250U3R5bGUuQm9sZCk7" +
  "CiAgICAgICAgICAgIGxibFRpdGxlLkZvcmVDb2xvciA9IENvbG9yLkZyb21BcmdiKDE1LCAyMywgNDIpOwogICAgICAgICAgICBs" +
  "YmxUaXRsZS5Mb2NhdGlvbiA9IG5ldyBQb2ludCg3OCwgMTgpOwogICAgICAgICAgICBsYmxUaXRsZS5TaXplID0gbmV3IFNpemUo" +
  "MzIwLCAyNik7CiAgICAgICAgICAgIENvbnRyb2xzLkFkZChsYmxUaXRsZSk7CgogICAgICAgICAgICBsYmxTdGF0dXMgPSBuZXcg" +
  "TGFiZWwoKTsKICAgICAgICAgICAgbGJsU3RhdHVzLkxvY2F0aW9uID0gbmV3IFBvaW50KDc4LCA0NCk7CiAgICAgICAgICAgIGxi" +
  "bFN0YXR1cy5TaXplID0gbmV3IFNpemUoMzIwLCAyMCk7CiAgICAgICAgICAgIENvbnRyb2xzLkFkZChsYmxTdGF0dXMpOwoKICAg" +
  "ICAgICAgICAgTGFiZWwgbGJsSW5mbyA9IG5ldyBMYWJlbCgpOwogICAgICAgICAgICBsYmxJbmZvLlRleHQgPSAiUEM6ICIgKyBF" +
  "bnZpcm9ubWVudC5NYWNoaW5lTmFtZSArICJcclxuQXV0by1TdGFydCAoVGFzayBNYW5hZ2VyKTogIiArIChTeXN0ZW1JbnRlZ3Jh" +
  "dGlvbi5Jc0F1dG9TdGFydFJlZ2lzdGVyZWQoKSA/ICJFbmFibGVkIiA6ICJOb3QgUmVnaXN0ZXJlZCIpICsgIlxyXG5TZXJ2ZXI6" +
  "ICIgKyBjdHguQ29uZmlnLnNlcnZlclVybDsKICAgICAgICAgICAgbGJsSW5mby5Gb3JlQ29sb3IgPSBDb2xvci5Gcm9tQXJnYig3" +
  "MSwgODUsIDEwNSk7CiAgICAgICAgICAgIGxibEluZm8uRm9udCA9IG5ldyBGb250KCJTZWdvZSBVSSIsIDguNWYsIEZvbnRTdHls" +
  "ZS5SZWd1bGFyKTsKICAgICAgICAgICAgbGJsSW5mby5Mb2NhdGlvbiA9IG5ldyBQb2ludCgyNCwgODIpOwogICAgICAgICAgICBs" +
  "YmxJbmZvLlNpemUgPSBuZXcgU2l6ZSgzNzIsIDUwKTsKICAgICAgICAgICAgQ29udHJvbHMuQWRkKGxibEluZm8pOwoKICAgICAg" +
  "ICAgICAgTGFiZWwgbGJsUHJIZWFkZXIgPSBuZXcgTGFiZWwoKTsKICAgICAgICAgICAgbGJsUHJIZWFkZXIuVGV4dCA9ICJEZXRl" +
  "Y3RlZCBQcmludGVyczoiOwogICAgICAgICAgICBsYmxQckhlYWRlci5Gb250ID0gbmV3IEZvbnQoIlNlZ29lIFVJIiwgOWYsIEZv" +
  "bnRTdHlsZS5Cb2xkKTsKICAgICAgICAgICAgbGJsUHJIZWFkZXIuTG9jYXRpb24gPSBuZXcgUG9pbnQoMjQsIDEzOCk7CiAgICAg" +
  "ICAgICAgIGxibFBySGVhZGVyLlNpemUgPSBuZXcgU2l6ZSgzNzIsIDE4KTsKICAgICAgICAgICAgQ29udHJvbHMuQWRkKGxibFBy" +
  "SGVhZGVyKTsKCiAgICAgICAgICAgIGxibFByaW50ZXJzID0gbmV3IExhYmVsKCk7CiAgICAgICAgICAgIGxibFByaW50ZXJzLkxv" +
  "Y2F0aW9uID0gbmV3IFBvaW50KDI0LCAxNTgpOwogICAgICAgICAgICBsYmxQcmludGVycy5TaXplID0gbmV3IFNpemUoMzcyLCA2" +
  "Mik7CiAgICAgICAgICAgIGxibFByaW50ZXJzLkZvcmVDb2xvciA9IENvbG9yLkZyb21BcmdiKDMwLCA0MSwgNTkpOwogICAgICAg" +
  "ICAgICBsYmxQcmludGVycy5Gb250ID0gbmV3IEZvbnQoIlNlZ29lIFVJIiwgOC41ZiwgRm9udFN0eWxlLlJlZ3VsYXIpOwogICAg" +
  "ICAgICAgICBDb250cm9scy5BZGQobGJsUHJpbnRlcnMpOwoKICAgICAgICAgICAgQnV0dG9uIGJ0bkRhc2ggPSBuZXcgQnV0dG9u" +
  "KCk7CiAgICAgICAgICAgIGJ0bkRhc2guVGV4dCA9ICJPcGVuIERhc2hib2FyZCI7CiAgICAgICAgICAgIGJ0bkRhc2guQmFja0Nv" +
  "bG9yID0gQ29sb3IuRnJvbUFyZ2IoMzcsIDk5LCAyMzUpOwogICAgICAgICAgICBidG5EYXNoLkZvcmVDb2xvciA9IENvbG9yLldo" +
  "aXRlOwogICAgICAgICAgICBidG5EYXNoLkZsYXRTdHlsZSA9IEZsYXRTdHlsZS5GbGF0OwogICAgICAgICAgICBidG5EYXNoLkZs" +
  "YXRBcHBlYXJhbmNlLkJvcmRlclNpemUgPSAwOwogICAgICAgICAgICBidG5EYXNoLkxvY2F0aW9uID0gbmV3IFBvaW50KDI0LCAy" +
  "MzIpOwogICAgICAgICAgICBidG5EYXNoLlNpemUgPSBuZXcgU2l6ZSgxMjUsIDM2KTsKICAgICAgICAgICAgYnRuRGFzaC5DbGlj" +
  "ayArPSBkZWxlZ2F0ZSB7IGN0eC5PcGVuRGFzaGJvYXJkKCk7IH07CiAgICAgICAgICAgIENvbnRyb2xzLkFkZChidG5EYXNoKTsK" +
  "CiAgICAgICAgICAgIGJ0blBhdXNlID0gbmV3IEJ1dHRvbigpOwogICAgICAgICAgICBidG5QYXVzZS5GbGF0U3R5bGUgPSBGbGF0" +
  "U3R5bGUuRmxhdDsKICAgICAgICAgICAgYnRuUGF1c2UuTG9jYXRpb24gPSBuZXcgUG9pbnQoMTU4LCAyMzIpOwogICAgICAgICAg" +
  "ICBidG5QYXVzZS5TaXplID0gbmV3IFNpemUoMTI1LCAzNik7CiAgICAgICAgICAgIGJ0blBhdXNlLkNsaWNrICs9IGRlbGVnYXRl" +
  "IHsgY3R4LlRvZ2dsZVBhdXNlKCk7IFJlZnJlc2hTdGF0ZSgpOyB9OwogICAgICAgICAgICBDb250cm9scy5BZGQoYnRuUGF1c2Up" +
  "OwoKICAgICAgICAgICAgQnV0dG9uIGJ0bkhpZGUgPSBuZXcgQnV0dG9uKCk7CiAgICAgICAgICAgIGJ0bkhpZGUuVGV4dCA9ICJI" +
  "aWRlIHRvIFRyYXkiOwogICAgICAgICAgICBidG5IaWRlLkZsYXRTdHlsZSA9IEZsYXRTdHlsZS5GbGF0OwogICAgICAgICAgICBi" +
  "dG5IaWRlLkxvY2F0aW9uID0gbmV3IFBvaW50KDI5MiwgMjMyKTsKICAgICAgICAgICAgYnRuSGlkZS5TaXplID0gbmV3IFNpemUo" +
  "MTA0LCAzNik7CiAgICAgICAgICAgIGJ0bkhpZGUuQ2xpY2sgKz0gZGVsZWdhdGUgeyBDbG9zZSgpOyB9OwogICAgICAgICAgICBD" +
  "b250cm9scy5BZGQoYnRuSGlkZSk7CgogICAgICAgICAgICBSZWZyZXNoU3RhdGUoKTsKICAgICAgICB9CgogICAgICAgIHB1Ymxp" +
  "YyB2b2lkIFJlZnJlc2hTdGF0ZSgpCiAgICAgICAgewogICAgICAgICAgICBpZiAoY3R4LkNvbmZpZy5hdXRvUHJpbnRQYXVzZWQp" +
  "CiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGxibFN0YXR1cy5UZXh0ID0gIlBhdXNlZCAoQXV0by1wcmludCB0ZW1wb3Jh" +
  "cmlseSBvZmYpIjsKICAgICAgICAgICAgICAgIGxibFN0YXR1cy5Gb3JlQ29sb3IgPSBDb2xvci5Gcm9tQXJnYigyMTcsIDExOSwg" +
  "Nik7CiAgICAgICAgICAgICAgICBidG5QYXVzZS5UZXh0ID0gIlJlc3VtZSBQcmludCI7CiAgICAgICAgICAgIH0KICAgICAgICAg" +
  "ICAgZWxzZSBpZiAoY3R4LklzQ29ubmVjdGVkKQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICBsYmxTdGF0dXMuVGV4dCA9" +
  "ICJDb25uZWN0ZWQgJiBSdW5uaW5nIGluIEJhY2tncm91bmQiOwogICAgICAgICAgICAgICAgbGJsU3RhdHVzLkZvcmVDb2xvciA9" +
  "IENvbG9yLkZyb21BcmdiKDUsIDE1MCwgMTA1KTsKICAgICAgICAgICAgICAgIGJ0blBhdXNlLlRleHQgPSAiUGF1c2UgUHJpbnQi" +
  "OwogICAgICAgICAgICB9CiAgICAgICAgICAgIGVsc2UKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgbGJsU3RhdHVzLlRl" +
  "eHQgPSAiUmVjb25uZWN0aW5nIHRvIHNlcnZlci4uLiI7CiAgICAgICAgICAgICAgICBsYmxTdGF0dXMuRm9yZUNvbG9yID0gQ29s" +
  "b3IuRnJvbUFyZ2IoMjE3LCAxMTksIDYpOwogICAgICAgICAgICAgICAgYnRuUGF1c2UuVGV4dCA9ICJQYXVzZSBQcmludCI7CiAg" +
  "ICAgICAgICAgIH0KCiAgICAgICAgICAgIExpc3Q8UHJpbnRlckVudHJ5PiBwcmludGVycyA9IFByaW50ZXJIZWxwZXIuR2V0SW5z" +
  "dGFsbGVkUHJpbnRlcnMoKTsKICAgICAgICAgICAgaWYgKHByaW50ZXJzLkNvdW50ID09IDApCiAgICAgICAgICAgIHsKICAgICAg" +
  "ICAgICAgICAgIGxibFByaW50ZXJzLlRleHQgPSAiTm8gcHJpbnRlcnMgZm91bmQuIjsKICAgICAgICAgICAgfQogICAgICAgICAg" +
  "ICBlbHNlCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIFN0cmluZ0J1aWxkZXIgc2IgPSBuZXcgU3RyaW5nQnVpbGRlcigp" +
  "OwogICAgICAgICAgICAgICAgaW50IHNob3duID0gMDsKICAgICAgICAgICAgICAgIGZvcmVhY2ggKFByaW50ZXJFbnRyeSBwIGlu" +
  "IHByaW50ZXJzKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIGlmIChzaG93biA+PSA0KSBicmVhazsKICAg" +
  "ICAgICAgICAgICAgICAgICBzYi5BcHBlbmRMaW5lKCLigKIgIiArIHAubmFtZSArICIgWyIgKyBwLnN0YXR1cyArICJdIik7CiAg" +
  "ICAgICAgICAgICAgICAgICAgc2hvd24rKzsKICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIGxibFByaW50ZXJzLlRl" +
  "eHQgPSBzYi5Ub1N0cmluZygpOwogICAgICAgICAgICB9CiAgICAgICAgfQogICAgfQoKICAgIHB1YmxpYyBjbGFzcyBBZ2VudENv" +
  "bnRleHQgOiBBcHBsaWNhdGlvbkNvbnRleHQKICAgIHsKICAgICAgICBwdWJsaWMgQWdlbnRDb25maWcgQ29uZmlnOwogICAgICAg" +
  "IHB1YmxpYyBib29sIElzQ29ubmVjdGVkOwoKICAgICAgICBwcml2YXRlIE5vdGlmeUljb24gdHJheTsKICAgICAgICBwcml2YXRl" +
  "IEljb24gb25saW5lSWNvbjsKICAgICAgICBwcml2YXRlIEljb24gb2ZmbGluZUljb247CiAgICAgICAgcHJpdmF0ZSBUb29sU3Ry" +
  "aXBNZW51SXRlbSBzdGF0dXNJdGVtOwogICAgICAgIHByaXZhdGUgVG9vbFN0cmlwTWVudUl0ZW0gcGF1c2VJdGVtOwogICAgICAg" +
  "IHByaXZhdGUgVGhyZWFkIHdvcmtlclRocmVhZDsKICAgICAgICBwcml2YXRlIHZvbGF0aWxlIGJvb2wgc3RvcFJlcXVlc3RlZDsK" +
  "ICAgICAgICBwcml2YXRlIGJvb2wgaXNTaWxlbnRMYXVuY2g7CiAgICAgICAgcHJpdmF0ZSBTeW5jaHJvbml6YXRpb25Db250ZXh0" +
  "IHVpQ29udGV4dDsKCiAgICAgICAgcHVibGljIEFnZW50Q29udGV4dChib29sIHNpbGVudCkKICAgICAgICB7CiAgICAgICAgICAg" +
  "IGlzU2lsZW50TGF1bmNoID0gc2lsZW50OwogICAgICAgICAgICB1aUNvbnRleHQgPSBTeW5jaHJvbml6YXRpb25Db250ZXh0LkN1" +
  "cnJlbnQ7CiAgICAgICAgICAgIENvbmZpZyA9IENvbmZpZ1N0b3JlLkxvYWQoKTsKCiAgICAgICAgICAgIC8vIEFsd2F5cyBlbnN1" +
  "cmUgcGVybWFuZW50IGluc3RhbGwgJiBhdXRvLXN0YXJ0IG9uIGV2ZXJ5IGxhdW5jaAogICAgICAgICAgICBTeXN0ZW1JbnRlZ3Jh" +
  "dGlvbi5SZWdpc3RlclBlcm1hbmVudEluc3RhbGwoKTsKCiAgICAgICAgICAgIG9ubGluZUljb24gPSBJY29uSGVscGVyLkNyZWF0" +
  "ZVRyYXlJY29uKHRydWUpOwogICAgICAgICAgICBvZmZsaW5lSWNvbiA9IEljb25IZWxwZXIuQ3JlYXRlVHJheUljb24oZmFsc2Up" +
  "OwoKICAgICAgICAgICAgdHJheSA9IG5ldyBOb3RpZnlJY29uKCk7CiAgICAgICAgICAgIHRyYXkuSWNvbiA9IG9mZmxpbmVJY29u" +
  "OwogICAgICAgICAgICB0cmF5LlRleHQgPSAiTXVkcm9uIFByaW50IEFnZW50IjsKICAgICAgICAgICAgdHJheS5WaXNpYmxlID0g" +
  "dHJ1ZTsKICAgICAgICAgICAgdHJheS5Eb3VibGVDbGljayArPSBkZWxlZ2F0ZSB7IFNob3dTdGF0dXNXaW5kb3coKTsgfTsKCiAg" +
  "ICAgICAgICAgIENvbnRleHRNZW51U3RyaXAgbWVudSA9IG5ldyBDb250ZXh0TWVudVN0cmlwKCk7CiAgICAgICAgICAgIHN0YXR1" +
  "c0l0ZW0gPSBuZXcgVG9vbFN0cmlwTWVudUl0ZW0oIlN0YXJ0aW5nIE11ZHJvbi4uLiIpOwogICAgICAgICAgICBzdGF0dXNJdGVt" +
  "LkVuYWJsZWQgPSBmYWxzZTsKICAgICAgICAgICAgbWVudS5JdGVtcy5BZGQoc3RhdHVzSXRlbSk7CiAgICAgICAgICAgIG1lbnUu" +
  "SXRlbXMuQWRkKG5ldyBUb29sU3RyaXBTZXBhcmF0b3IoKSk7CgogICAgICAgICAgICBtZW51Lkl0ZW1zLkFkZCgiT3BlbiBTdGF0" +
  "dXMgV2luZG93IiwgbnVsbCwgZGVsZWdhdGUgeyBTaG93U3RhdHVzV2luZG93KCk7IH0pOwogICAgICAgICAgICBtZW51Lkl0ZW1z" +
  "LkFkZCgiT3BlbiBNdWRyb24gRGFzaGJvYXJkIiwgbnVsbCwgZGVsZWdhdGUgeyBPcGVuRGFzaGJvYXJkKCk7IH0pOwoKICAgICAg" +
  "ICAgICAgcGF1c2VJdGVtID0gbmV3IFRvb2xTdHJpcE1lbnVJdGVtKCJQYXVzZSBBdXRvLVByaW50IiwgbnVsbCwgZGVsZWdhdGUg" +
  "eyBUb2dnbGVQYXVzZSgpOyB9KTsKICAgICAgICAgICAgbWVudS5JdGVtcy5BZGQocGF1c2VJdGVtKTsKCiAgICAgICAgICAgIG1l" +
  "bnUuSXRlbXMuQWRkKCJSZXBhaXIgQXV0by1TdGFydCIsIG51bGwsIGRlbGVnYXRlCiAgICAgICAgICAgIHsKICAgICAgICAgICAg" +
  "ICAgIFN5c3RlbUludGVncmF0aW9uLlJlZ2lzdGVyUGVybWFuZW50SW5zdGFsbCgpOwogICAgICAgICAgICAgICAgdHJheS5TaG93" +
  "QmFsbG9vblRpcCgyNTAwLCAiTXVkcm9uIFByaW50IEFnZW50IiwgIkF1dG8tc3RhcnQgJiBkZXNrdG9wIHNob3J0Y3V0IHJlcGFp" +
  "cmVkLiIsIFRvb2xUaXBJY29uLkluZm8pOwogICAgICAgICAgICB9KTsKCiAgICAgICAgICAgIG1lbnUuSXRlbXMuQWRkKG5ldyBU" +
  "b29sU3RyaXBTZXBhcmF0b3IoKSk7CiAgICAgICAgICAgIG1lbnUuSXRlbXMuQWRkKCJVbnBhaXIgLyBFbnRlciBOZXcgQ29kZSIs" +
  "IG51bGwsIGRlbGVnYXRlIHsgUmVwYWlyZUZsb3coKTsgfSk7CiAgICAgICAgICAgIG1lbnUuSXRlbXMuQWRkKCJFeGl0IEFnZW50" +
  "IiwgbnVsbCwgZGVsZWdhdGUgeyBFeGl0QWdlbnQoKTsgfSk7CiAgICAgICAgICAgIHRyYXkuQ29udGV4dE1lbnVTdHJpcCA9IG1l" +
  "bnU7CgogICAgICAgICAgICBpZiAoc3RyaW5nLklzTnVsbE9yRW1wdHkoQ29uZmlnLmRldmljZVRva2VuKSkKICAgICAgICAgICAg" +
  "ewogICAgICAgICAgICAgICAgLy8gRmlyc3QgdGltZSBzZXR1cDogc2hvdyBwYWlyaW5nIHdpbmRvdwogICAgICAgICAgICAgICAg" +
  "aWYgKCFQcm9tcHRGb3JQYWlyaW5nKCkpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgdHJheS5WaXNpYmxl" +
  "ID0gZmFsc2U7CiAgICAgICAgICAgICAgICAgICAgRW52aXJvbm1lbnQuRXhpdCgwKTsKICAgICAgICAgICAgICAgICAgICByZXR1" +
  "cm47CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgIH0KCiAgICAgICAgICAgIFN0YXJ0V29ya2VyKCk7CgogICAgICAgICAg" +
  "ICBpZiAoIWlzU2lsZW50TGF1bmNoKQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICB0cmF5LlNob3dCYWxsb29uVGlwKDMw" +
  "MDAsICJNdWRyb24gUHJpbnQgQWdlbnQiLCAiQ29ubmVjdGVkICYgcnVubmluZyBpbiBiYWNrZ3JvdW5kISBJdCB3aWxsIGF1dG8t" +
  "c3RhcnQgd2hlbmV2ZXIgV2luZG93cyB0dXJucyBvbi4iLCBUb29sVGlwSWNvbi5JbmZvKTsKICAgICAgICAgICAgfQogICAgICAg" +
  "IH0KCiAgICAgICAgcHJpdmF0ZSBib29sIFByb21wdEZvclBhaXJpbmcoKQogICAgICAgIHsKICAgICAgICAgICAgdXNpbmcgKFBh" +
  "aXJpbmdGb3JtIGZvcm0gPSBuZXcgUGFpcmluZ0Zvcm0oQ29uZmlnKSkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgRGlh" +
  "bG9nUmVzdWx0IGRyID0gZm9ybS5TaG93RGlhbG9nKCk7CiAgICAgICAgICAgICAgICBpZiAoZHIgPT0gRGlhbG9nUmVzdWx0Lk9L" +
  "KQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgIENvbmZpZyA9IGZvcm0uUmVzdWx0Q29uZmlnOwogICAgICAg" +
  "ICAgICAgICAgICAgIFVwZGF0ZVRyYXkodHJ1ZSk7CiAgICAgICAgICAgICAgICAgICAgcmV0dXJuIHRydWU7CiAgICAgICAgICAg" +
  "ICAgICB9CiAgICAgICAgICAgIH0KICAgICAgICAgICAgcmV0dXJuIGZhbHNlOwogICAgICAgIH0KCiAgICAgICAgcHJpdmF0ZSB2" +
  "b2lkIFJlcGFpcmVGbG93KCkKICAgICAgICB7CiAgICAgICAgICAgIHN0b3BSZXF1ZXN0ZWQgPSB0cnVlOwogICAgICAgICAgICBB" +
  "Z2VudENvbmZpZyBuZXh0ID0gQ29uZmlnU3RvcmUuTG9hZCgpOwogICAgICAgICAgICBuZXh0LmRldmljZUlkID0gIiI7CiAgICAg" +
  "ICAgICAgIG5leHQuZGV2aWNlVG9rZW4gPSAiIjsKICAgICAgICAgICAgdXNpbmcgKFBhaXJpbmdGb3JtIGZvcm0gPSBuZXcgUGFp" +
  "cmluZ0Zvcm0obmV4dCkpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIGlmIChmb3JtLlNob3dEaWFsb2coKSA9PSBEaWFs" +
  "b2dSZXN1bHQuT0spCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgQ29uZmlnID0gZm9ybS5SZXN1bHRDb25m" +
  "aWc7CiAgICAgICAgICAgICAgICAgICAgc3RvcFJlcXVlc3RlZCA9IGZhbHNlOwogICAgICAgICAgICAgICAgICAgIFN0YXJ0V29y" +
  "a2VyKCk7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICBlbHNlCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAg" +
  "ICAgICAgICAgc3RvcFJlcXVlc3RlZCA9IGZhbHNlOwogICAgICAgICAgICAgICAgICAgIFN0YXJ0V29ya2VyKCk7CiAgICAgICAg" +
  "ICAgICAgICB9CiAgICAgICAgICAgIH0KICAgICAgICB9CgogICAgICAgIHB1YmxpYyB2b2lkIE9wZW5EYXNoYm9hcmQoKQogICAg" +
  "ICAgIHsKICAgICAgICAgICAgdHJ5CiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIHN0cmluZyB1cmwgPSBzdHJpbmcuSXNO" +
  "dWxsT3JFbXB0eShDb25maWcuc2VydmVyVXJsKSA/ICJodHRwczovL25leHRzdHVkaW8tYWxwaGEudmVyY2VsLmFwcCIgOiBDb25m" +
  "aWcuc2VydmVyVXJsOwogICAgICAgICAgICAgICAgUHJvY2Vzcy5TdGFydCh1cmwpOwogICAgICAgICAgICB9CiAgICAgICAgICAg" +
  "IGNhdGNoIHsgfQogICAgICAgIH0KCiAgICAgICAgcHVibGljIHZvaWQgVG9nZ2xlUGF1c2UoKQogICAgICAgIHsKICAgICAgICAg" +
  "ICAgQ29uZmlnLmF1dG9QcmludFBhdXNlZCA9ICFDb25maWcuYXV0b1ByaW50UGF1c2VkOwogICAgICAgICAgICBDb25maWdTdG9y" +
  "ZS5TYXZlKENvbmZpZyk7CiAgICAgICAgICAgIHBhdXNlSXRlbS5UZXh0ID0gQ29uZmlnLmF1dG9QcmludFBhdXNlZCA/ICJSZXN1" +
  "bWUgQXV0by1QcmludCIgOiAiUGF1c2UgQXV0by1QcmludCI7CiAgICAgICAgICAgIFVwZGF0ZVRyYXkoSXNDb25uZWN0ZWQpOwog" +
  "ICAgICAgIH0KCiAgICAgICAgcHJpdmF0ZSB2b2lkIFNob3dTdGF0dXNXaW5kb3coKQogICAgICAgIHsKICAgICAgICAgICAgdXNp" +
  "bmcgKFN0YXR1c0Zvcm0gc2YgPSBuZXcgU3RhdHVzRm9ybSh0aGlzKSkKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgc2Yu" +
  "U2hvd0RpYWxvZygpOwogICAgICAgICAgICB9CiAgICAgICAgfQoKICAgICAgICBwcml2YXRlIHZvaWQgVXBkYXRlVHJheShib29s" +
  "IGNvbm5lY3RlZCkKICAgICAgICB7CiAgICAgICAgICAgIElzQ29ubmVjdGVkID0gY29ubmVjdGVkOwogICAgICAgICAgICBpZiAo" +
  "dWlDb250ZXh0ICE9IG51bGwgJiYgU3luY2hyb25pemF0aW9uQ29udGV4dC5DdXJyZW50ICE9IHVpQ29udGV4dCkKICAgICAgICAg" +
  "ICAgewogICAgICAgICAgICAgICAgdWlDb250ZXh0LlBvc3QoZGVsZWdhdGUgeyBBcHBseVRyYXlTdGF0ZShjb25uZWN0ZWQpOyB9" +
  "LCBudWxsKTsKICAgICAgICAgICAgICAgIHJldHVybjsKICAgICAgICAgICAgfQogICAgICAgICAgICBBcHBseVRyYXlTdGF0ZShj" +
  "b25uZWN0ZWQpOwogICAgICAgIH0KCiAgICAgICAgcHJpdmF0ZSB2b2lkIEFwcGx5VHJheVN0YXRlKGJvb2wgY29ubmVjdGVkKQog" +
  "ICAgICAgIHsKICAgICAgICAgICAgYm9vbCBzaG93R3JlZW4gPSBjb25uZWN0ZWQgJiYgIUNvbmZpZy5hdXRvUHJpbnRQYXVzZWQ7" +
  "CiAgICAgICAgICAgIHRyeQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICB0cmF5Lkljb24gPSBzaG93R3JlZW4gPyBvbmxp" +
  "bmVJY29uIDogb2ZmbGluZUljb247CiAgICAgICAgICAgICAgICBpZiAoQ29uZmlnLmF1dG9QcmludFBhdXNlZCkKICAgICAgICAg" +
  "ICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBzdGF0dXNJdGVtLlRleHQgPSAiUGF1c2VkIChBdXRvLVByaW50IE9mZikiOwog" +
  "ICAgICAgICAgICAgICAgICAgIHRyYXkuVGV4dCA9ICJNdWRyb24gUHJpbnQgQWdlbnQgKFBhdXNlZCkiOwogICAgICAgICAgICAg" +
  "ICAgfQogICAgICAgICAgICAgICAgZWxzZSBpZiAoY29ubmVjdGVkKQogICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAg" +
  "ICAgIHN0YXR1c0l0ZW0uVGV4dCA9ICJDb25uZWN0ZWQgLSAiICsgRW52aXJvbm1lbnQuTWFjaGluZU5hbWU7CiAgICAgICAgICAg" +
  "ICAgICAgICAgdHJheS5UZXh0ID0gIk11ZHJvbiBQcmludCBBZ2VudCAoT25saW5lKSI7CiAgICAgICAgICAgICAgICB9CiAgICAg" +
  "ICAgICAgICAgICBlbHNlCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgc3RhdHVzSXRlbS5UZXh0ID0gIlJl" +
  "Y29ubmVjdGluZy4uLiI7CiAgICAgICAgICAgICAgICAgICAgdHJheS5UZXh0ID0gIk11ZHJvbiBQcmludCBBZ2VudCAoT2ZmbGlu" +
  "ZSkiOwogICAgICAgICAgICAgICAgfQogICAgICAgICAgICB9CiAgICAgICAgICAgIGNhdGNoIHsgfQogICAgICAgIH0KCiAgICAg" +
  "ICAgcHJpdmF0ZSB2b2lkIFN0YXJ0V29ya2VyKCkKICAgICAgICB7CiAgICAgICAgICAgIHN0b3BSZXF1ZXN0ZWQgPSBmYWxzZTsK" +
  "ICAgICAgICAgICAgaWYgKHdvcmtlclRocmVhZCAhPSBudWxsICYmIHdvcmtlclRocmVhZC5Jc0FsaXZlKSByZXR1cm47CiAgICAg" +
  "ICAgICAgIHdvcmtlclRocmVhZCA9IG5ldyBUaHJlYWQoV29ya2VyTG9vcCk7CiAgICAgICAgICAgIHdvcmtlclRocmVhZC5Jc0Jh" +
  "Y2tncm91bmQgPSB0cnVlOwogICAgICAgICAgICB3b3JrZXJUaHJlYWQuU3RhcnQoKTsKICAgICAgICB9CgogICAgICAgIHByaXZh" +
  "dGUgdm9pZCBXb3JrZXJMb29wKCkKICAgICAgICB7CiAgICAgICAgICAgIGxvbmcgbGFzdEhlYXJ0YmVhdFRpY2tzID0gMDsKICAg" +
  "ICAgICAgICAgd2hpbGUgKCFzdG9wUmVxdWVzdGVkKQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICB0cnkKICAgICAgICAg" +
  "ICAgICAgIHsKICAgICAgICAgICAgICAgICAgICBpZiAoc3RyaW5nLklzTnVsbE9yRW1wdHkoQ29uZmlnLmRldmljZVRva2VuKSkK" +
  "ICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgIFRocmVhZC5TbGVlcCgyMDAwKTsKICAgICAgICAg" +
  "ICAgICAgICAgICAgICAgY29udGludWU7CiAgICAgICAgICAgICAgICAgICAgfQoKICAgICAgICAgICAgICAgICAgICBsb25nIG5v" +
  "d1RpY2tzID0gRGF0ZVRpbWUuVXRjTm93LlRpY2tzOwogICAgICAgICAgICAgICAgICAgIC8vIFNlbmQgaGVhcnRiZWF0IGV2ZXJ5" +
  "IDEwIHNlY29uZHMKICAgICAgICAgICAgICAgICAgICBpZiAoKG5vd1RpY2tzIC0gbGFzdEhlYXJ0YmVhdFRpY2tzKSA+IFRpbWVT" +
  "cGFuLkZyb21TZWNvbmRzKDEwKS5UaWNrcykKICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgIERp" +
  "Y3Rpb25hcnk8c3RyaW5nLCBvYmplY3Q+IGhiID0gbmV3IERpY3Rpb25hcnk8c3RyaW5nLCBvYmplY3Q+KCk7CiAgICAgICAgICAg" +
  "ICAgICAgICAgICAgIGhiWyJkZXZpY2VJZCJdID0gQ29uZmlnLmRldmljZUlkOwogICAgICAgICAgICAgICAgICAgICAgICBoYlsi" +
  "YWdlbnRWZXJzaW9uIl0gPSAiMi4wIjsKICAgICAgICAgICAgICAgICAgICAgICAgaGJbInByaW50ZXJzIl0gPSBQcmludGVySGVs" +
  "cGVyLkdldEluc3RhbGxlZFByaW50ZXJzKCk7CgogICAgICAgICAgICAgICAgICAgICAgICBzdHJpbmcgZXJyOwogICAgICAgICAg" +
  "ICAgICAgICAgICAgICBEaWN0aW9uYXJ5PHN0cmluZywgb2JqZWN0PiByZXNwID0gTXVkcm9uQXBpLlBvc3RKc29uKAogICAgICAg" +
  "ICAgICAgICAgICAgICAgICAgICAgQ29uZmlnLnNlcnZlclVybC5UcmltRW5kKCcvJykgKyAiL2FwaS9tdWRyb24vYWdlbnQvaGVh" +
  "cnRiZWF0IiwKICAgICAgICAgICAgICAgICAgICAgICAgICAgIGhiLAogICAgICAgICAgICAgICAgICAgICAgICAgICAgQ29uZmln" +
  "LmRldmljZUlkLAogICAgICAgICAgICAgICAgICAgICAgICAgICAgQ29uZmlnLmRldmljZVRva2VuLAogICAgICAgICAgICAgICAg" +
  "ICAgICAgICAgICAgb3V0IGVycgogICAgICAgICAgICAgICAgICAgICAgICApOwogICAgICAgICAgICAgICAgICAgICAgICBsYXN0" +
  "SGVhcnRiZWF0VGlja3MgPSBub3dUaWNrczsKICAgICAgICAgICAgICAgICAgICAgICAgVXBkYXRlVHJheShyZXNwICE9IG51bGwp" +
  "OwogICAgICAgICAgICAgICAgICAgIH0KCiAgICAgICAgICAgICAgICAgICAgaWYgKCFDb25maWcuYXV0b1ByaW50UGF1c2VkKQog" +
  "ICAgICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAgICAgICAgUG9sbEFuZFByaW50Sm9icygpOwogICAgICAgICAg" +
  "ICAgICAgICAgIH0KICAgICAgICAgICAgICAgIH0KICAgICAgICAgICAgICAgIGNhdGNoCiAgICAgICAgICAgICAgICB7CiAgICAg" +
  "ICAgICAgICAgICAgICAgVXBkYXRlVHJheShmYWxzZSk7CiAgICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICBUaHJlYWQu" +
  "U2xlZXAoMTgwMCk7CiAgICAgICAgICAgIH0KICAgICAgICB9CgogICAgICAgIHByaXZhdGUgdm9pZCBQb2xsQW5kUHJpbnRKb2Jz" +
  "KCkKICAgICAgICB7CiAgICAgICAgICAgIHN0cmluZyBlcnI7CiAgICAgICAgICAgIHN0cmluZyB1cmwgPSBDb25maWcuc2VydmVy" +
  "VXJsLlRyaW1FbmQoJy8nKSArICIvYXBpL211ZHJvbi9hZ2VudC9qb2JzP2RldmljZUlkPSIgKyBVcmkuRXNjYXBlRGF0YVN0cmlu" +
  "ZyhDb25maWcuZGV2aWNlSWQpOwogICAgICAgICAgICBEaWN0aW9uYXJ5PHN0cmluZywgb2JqZWN0PiByZXNwID0gTXVkcm9uQXBp" +
  "LkdldEpzb24odXJsLCBDb25maWcuZGV2aWNlSWQsIENvbmZpZy5kZXZpY2VUb2tlbiwgb3V0IGVycik7CiAgICAgICAgICAgIGlm" +
  "IChyZXNwID09IG51bGwgfHwgIXJlc3AuQ29udGFpbnNLZXkoImpvYnMiKSkgcmV0dXJuOwoKICAgICAgICAgICAgVXBkYXRlVHJh" +
  "eSh0cnVlKTsKICAgICAgICAgICAgb2JqZWN0IGpvYnNPYmogPSByZXNwWyJqb2JzIl07CiAgICAgICAgICAgIFN5c3RlbS5Db2xs" +
  "ZWN0aW9ucy5BcnJheUxpc3QgYXJyID0gam9ic09iaiBhcyBTeXN0ZW0uQ29sbGVjdGlvbnMuQXJyYXlMaXN0OwogICAgICAgICAg" +
  "ICBpZiAoYXJyID09IG51bGwgfHwgYXJyLkNvdW50ID09IDApIHJldHVybjsKCiAgICAgICAgICAgIGZvcmVhY2ggKG9iamVjdCBp" +
  "dGVtIGluIGFycikKICAgICAgICAgICAgewogICAgICAgICAgICAgICAgRGljdGlvbmFyeTxzdHJpbmcsIG9iamVjdD4gam9iID0g" +
  "aXRlbSBhcyBEaWN0aW9uYXJ5PHN0cmluZywgb2JqZWN0PjsKICAgICAgICAgICAgICAgIGlmIChqb2IgPT0gbnVsbCkgY29udGlu" +
  "dWU7CiAgICAgICAgICAgICAgICBzdHJpbmcgb3JkZXJJZCA9IEdldFN0cmluZyhqb2IsICJpZCIpOwogICAgICAgICAgICAgICAg" +
  "aWYgKHN0cmluZy5Jc051bGxPckVtcHR5KG9yZGVySWQpKSBjb250aW51ZTsKCiAgICAgICAgICAgICAgICBzdHJpbmcgZmlsZU5h" +
  "bWUgPSBHZXRTdHJpbmcoam9iLCAiZmlsZU5hbWUiKTsKICAgICAgICAgICAgICAgIGlmIChzdHJpbmcuSXNOdWxsT3JFbXB0eShm" +
  "aWxlTmFtZSkpIGZpbGVOYW1lID0gIm11ZHJvbi1qb2IucGRmIjsKICAgICAgICAgICAgICAgIHN0cmluZyBzYWZlTmFtZSA9IFBh" +
  "dGguR2V0RmlsZU5hbWUoZmlsZU5hbWUpOwogICAgICAgICAgICAgICAgc3RyaW5nIHRlbXBGaWxlID0gUGF0aC5Db21iaW5lKFBh" +
  "dGguR2V0VGVtcFBhdGgoKSwgIm11ZHJvbi0iICsgb3JkZXJJZCArICItIiArIHNhZmVOYW1lKTsKCiAgICAgICAgICAgICAgICBz" +
  "dHJpbmcgcHJpbnRlck5hbWUgPSBHZXRTdHJpbmcoam9iLCAiYXNzaWduZWRQcmludGVyTmFtZSIpOwogICAgICAgICAgICAgICAg" +
  "aWYgKHN0cmluZy5Jc051bGxPckVtcHR5KHByaW50ZXJOYW1lKSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgICAg" +
  "ICBwcmludGVyTmFtZSA9IEdldFN0cmluZyhqb2IsICJwcmludGVyTmFtZSIpOwogICAgICAgICAgICAgICAgfQogICAgICAgICAg" +
  "ICAgICAgaWYgKHN0cmluZy5Jc051bGxPckVtcHR5KHByaW50ZXJOYW1lKSkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAg" +
  "ICAgICAgICB0cnkgeyBwcmludGVyTmFtZSA9IChuZXcgUHJpbnRlclNldHRpbmdzKCkpLlByaW50ZXJOYW1lOyB9IGNhdGNoIHsg" +
  "cHJpbnRlck5hbWUgPSAiIjsgfQogICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAgaW50IGNvcGllcyA9IEdldEludChq" +
  "b2IsICJjb3BpZXMiLCAxKTsKICAgICAgICAgICAgICAgIGJvb2wgaXNDb2xvciA9IHN0cmluZy5FcXVhbHMoR2V0U3RyaW5nKGpv" +
  "YiwgImNvbG9yTW9kZSIpLCAiY29sb3IiLCBTdHJpbmdDb21wYXJpc29uLk9yZGluYWxJZ25vcmVDYXNlKTsKICAgICAgICAgICAg" +
  "ICAgIGJvb2wgaXNEdXBsZXggPSBzdHJpbmcuRXF1YWxzKEdldFN0cmluZyhqb2IsICJzaWRlTW9kZSIpLCAiZG91YmxlIiwgU3Ry" +
  "aW5nQ29tcGFyaXNvbi5PcmRpbmFsSWdub3JlQ2FzZSk7CiAgICAgICAgICAgICAgICBzdHJpbmcgcGFwZXJTaXplID0gR2V0U3Ry" +
  "aW5nKGpvYiwgInBhcGVyU2l6ZSIpOwoKICAgICAgICAgICAgICAgIGJvb2wgb2sgPSBmYWxzZTsKICAgICAgICAgICAgICAgIHN0" +
  "cmluZyBwcmludEVycm9yID0gIiI7CiAgICAgICAgICAgICAgICB0cnkKICAgICAgICAgICAgICAgIHsKICAgICAgICAgICAgICAg" +
  "ICAgICBzdHJpbmcgZGxVcmwgPSBDb25maWcuc2VydmVyVXJsLlRyaW1FbmQoJy8nKSArICIvYXBpL211ZHJvbi9hZ2VudC9qb2Jz" +
  "LyIgKyBVcmkuRXNjYXBlRGF0YVN0cmluZyhvcmRlcklkKSArICIvZmlsZT9kZXZpY2VJZD0iICsgVXJpLkVzY2FwZURhdGFTdHJp" +
  "bmcoQ29uZmlnLmRldmljZUlkKTsKICAgICAgICAgICAgICAgICAgICBNdWRyb25BcGkuRG93bmxvYWRGaWxlKGRsVXJsLCB0ZW1w" +
  "RmlsZSwgQ29uZmlnLmRldmljZUlkLCBDb25maWcuZGV2aWNlVG9rZW4pOwogICAgICAgICAgICAgICAgICAgIFByaW50ZXJIZWxw" +
  "ZXIuUHJpbnRGaWxlKHRlbXBGaWxlLCBwcmludGVyTmFtZSwgY29waWVzLCBpc0NvbG9yLCBpc0R1cGxleCwgcGFwZXJTaXplKTsK" +
  "ICAgICAgICAgICAgICAgICAgICBvayA9IHRydWU7CiAgICAgICAgICAgICAgICAgICAgc3RyaW5nIHRpcE1zZyA9IHNhZmVOYW1l" +
  "ICsgIiAoIiArIGNvcGllcyArICJ4KSBzZW50IHRvICIgKyBwcmludGVyTmFtZTsKICAgICAgICAgICAgICAgICAgICBpZiAodWlD" +
  "b250ZXh0ICE9IG51bGwpCiAgICAgICAgICAgICAgICAgICAgewogICAgICAgICAgICAgICAgICAgICAgICB1aUNvbnRleHQuUG9z" +
  "dChkZWxlZ2F0ZSB7IHRyeSB7IHRyYXkuU2hvd0JhbGxvb25UaXAoMjUwMCwgIk11ZHJvbiBQcmludGVkIiwgdGlwTXNnLCBUb29s" +
  "VGlwSWNvbi5JbmZvKTsgfSBjYXRjaCB7IH0gfSwgbnVsbCk7CiAgICAgICAgICAgICAgICAgICAgfQogICAgICAgICAgICAgICAg" +
  "ICAgIGVsc2UKICAgICAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgICAgIHRyYXkuU2hvd0JhbGxvb25UaXAo" +
  "MjUwMCwgIk11ZHJvbiBQcmludGVkIiwgdGlwTXNnLCBUb29sVGlwSWNvbi5JbmZvKTsKICAgICAgICAgICAgICAgICAgICB9CiAg" +
  "ICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICBjYXRjaCAoRXhjZXB0aW9uIGV4KQogICAgICAgICAgICAgICAgewogICAg" +
  "ICAgICAgICAgICAgICAgIHByaW50RXJyb3IgPSBleC5NZXNzYWdlOwogICAgICAgICAgICAgICAgICAgIG9rID0gZmFsc2U7CiAg" +
  "ICAgICAgICAgICAgICB9CiAgICAgICAgICAgICAgICBmaW5hbGx5CiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAg" +
  "ICAgdHJ5IHsgaWYgKEZpbGUuRXhpc3RzKHRlbXBGaWxlKSkgRmlsZS5EZWxldGUodGVtcEZpbGUpOyB9IGNhdGNoIHsgfQogICAg" +
  "ICAgICAgICAgICAgfQoKICAgICAgICAgICAgICAgIERpY3Rpb25hcnk8c3RyaW5nLCBvYmplY3Q+IGRvbmVQYXlsb2FkID0gbmV3" +
  "IERpY3Rpb25hcnk8c3RyaW5nLCBvYmplY3Q+KCk7CiAgICAgICAgICAgICAgICBkb25lUGF5bG9hZFsib2siXSA9IG9rOwogICAg" +
  "ICAgICAgICAgICAgZG9uZVBheWxvYWRbInByaW50ZXJOYW1lIl0gPSBwcmludGVyTmFtZTsKICAgICAgICAgICAgICAgIGlmICgh" +
  "b2spIGRvbmVQYXlsb2FkWyJlcnJvciJdID0gcHJpbnRFcnJvcjsKICAgICAgICAgICAgICAgIHN0cmluZyBjb21wbGV0ZUVycjsK" +
  "ICAgICAgICAgICAgICAgIE11ZHJvbkFwaS5Qb3N0SnNvbigKICAgICAgICAgICAgICAgICAgICBDb25maWcuc2VydmVyVXJsLlRy" +
  "aW1FbmQoJy8nKSArICIvYXBpL211ZHJvbi9hZ2VudC9qb2JzLyIgKyBVcmkuRXNjYXBlRGF0YVN0cmluZyhvcmRlcklkKSArICIv" +
  "Y29tcGxldGUiLAogICAgICAgICAgICAgICAgICAgIGRvbmVQYXlsb2FkLAogICAgICAgICAgICAgICAgICAgIENvbmZpZy5kZXZp" +
  "Y2VJZCwKICAgICAgICAgICAgICAgICAgICBDb25maWcuZGV2aWNlVG9rZW4sCiAgICAgICAgICAgICAgICAgICAgb3V0IGNvbXBs" +
  "ZXRlRXJyCiAgICAgICAgICAgICAgICApOwogICAgICAgICAgICB9CiAgICAgICAgfQoKICAgICAgICBwcml2YXRlIHN0YXRpYyBz" +
  "dHJpbmcgR2V0U3RyaW5nKERpY3Rpb25hcnk8c3RyaW5nLCBvYmplY3Q+IGQsIHN0cmluZyBrZXkpCiAgICAgICAgewogICAgICAg" +
  "ICAgICBpZiAoZC5Db250YWluc0tleShrZXkpICYmIGRba2V5XSAhPSBudWxsKSByZXR1cm4gQ29udmVydC5Ub1N0cmluZyhkW2tl" +
  "eV0pOwogICAgICAgICAgICByZXR1cm4gIiI7CiAgICAgICAgfQoKICAgICAgICBwcml2YXRlIHN0YXRpYyBpbnQgR2V0SW50KERp" +
  "Y3Rpb25hcnk8c3RyaW5nLCBvYmplY3Q+IGQsIHN0cmluZyBrZXksIGludCBmYWxsYmFjaykKICAgICAgICB7CiAgICAgICAgICAg" +
  "IGlmICghZC5Db250YWluc0tleShrZXkpIHx8IGRba2V5XSA9PSBudWxsKSByZXR1cm4gZmFsbGJhY2s7CiAgICAgICAgICAgIGlu" +
  "dCB2OwogICAgICAgICAgICBpZiAoaW50LlRyeVBhcnNlKENvbnZlcnQuVG9TdHJpbmcoZFtrZXldKSwgb3V0IHYpKSByZXR1cm4g" +
  "djsKICAgICAgICAgICAgcmV0dXJuIGZhbGxiYWNrOwogICAgICAgIH0KCiAgICAgICAgcHJpdmF0ZSB2b2lkIEV4aXRBZ2VudCgp" +
  "CiAgICAgICAgewogICAgICAgICAgICBzdG9wUmVxdWVzdGVkID0gdHJ1ZTsKICAgICAgICAgICAgdHJheS5WaXNpYmxlID0gZmFs" +
  "c2U7CiAgICAgICAgICAgIEFwcGxpY2F0aW9uLkV4aXQoKTsKICAgICAgICB9CiAgICB9CgogICAgaW50ZXJuYWwgc3RhdGljIGNs" +
  "YXNzIFByb2dyYW0KICAgIHsKICAgICAgICBwcml2YXRlIHN0YXRpYyBNdXRleCBhcHBNdXRleDsKCiAgICAgICAgW1NUQVRocmVh" +
  "ZF0KICAgICAgICBwcml2YXRlIHN0YXRpYyB2b2lkIE1haW4oc3RyaW5nW10gYXJncykKICAgICAgICB7CiAgICAgICAgICAgIEFw" +
  "cGxpY2F0aW9uLkVuYWJsZVZpc3VhbFN0eWxlcygpOwogICAgICAgICAgICBBcHBsaWNhdGlvbi5TZXRDb21wYXRpYmxlVGV4dFJl" +
  "bmRlcmluZ0RlZmF1bHQoZmFsc2UpOwoKICAgICAgICAgICAgYm9vbCBpc1VuaW5zdGFsbCA9IGZhbHNlOwogICAgICAgICAgICBi" +
  "b29sIGlzU2lsZW50ID0gZmFsc2U7CiAgICAgICAgICAgIGlmIChhcmdzICE9IG51bGwpCiAgICAgICAgICAgIHsKICAgICAgICAg" +
  "ICAgICAgIGZvcmVhY2ggKHN0cmluZyBhIGluIGFyZ3MpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgaWYg" +
  "KHN0cmluZy5FcXVhbHMoYSwgIi0tdW5pbnN0YWxsIiwgU3RyaW5nQ29tcGFyaXNvbi5PcmRpbmFsSWdub3JlQ2FzZSkpIGlzVW5p" +
  "bnN0YWxsID0gdHJ1ZTsKICAgICAgICAgICAgICAgICAgICBpZiAoc3RyaW5nLkVxdWFscyhhLCAiLS1zaWxlbnQiLCBTdHJpbmdD" +
  "b21wYXJpc29uLk9yZGluYWxJZ25vcmVDYXNlKSkgaXNTaWxlbnQgPSB0cnVlOwogICAgICAgICAgICAgICAgfQogICAgICAgICAg" +
  "ICB9CgogICAgICAgICAgICBpZiAoaXNVbmluc3RhbGwpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAgIERpYWxvZ1Jlc3Vs" +
  "dCByZXMgPSBNZXNzYWdlQm94LlNob3coCiAgICAgICAgICAgICAgICAgICAgIlJlbW92ZSBNdWRyb24gUHJpbnQgQWdlbnQgZnJv" +
  "bSBEZXNrdG9wLCBTdGFydCBNZW51LCBhbmQgVGFzayBNYW5hZ2VyIFN0YXJ0dXA/IiwKICAgICAgICAgICAgICAgICAgICAiVW5p" +
  "bnN0YWxsIE11ZHJvbiBQcmludCBBZ2VudCIsCiAgICAgICAgICAgICAgICAgICAgTWVzc2FnZUJveEJ1dHRvbnMuWWVzTm8sCiAg" +
  "ICAgICAgICAgICAgICAgICAgTWVzc2FnZUJveEljb24uUXVlc3Rpb24KICAgICAgICAgICAgICAgICk7CiAgICAgICAgICAgICAg" +
  "ICBpZiAocmVzID09IERpYWxvZ1Jlc3VsdC5ZZXMpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgU3lzdGVt" +
  "SW50ZWdyYXRpb24uUmVtb3ZlUGVybWFuZW50SW5zdGFsbCgpOwogICAgICAgICAgICAgICAgICAgIE1lc3NhZ2VCb3guU2hvdygi" +
  "TXVkcm9uIFByaW50IEFnZW50IGF1dG8tc3RhcnQgJiBzaG9ydGN1dHMgcmVtb3ZlZC4iLCAiTXVkcm9uIFByaW50IEFnZW50Iiwg" +
  "TWVzc2FnZUJveEJ1dHRvbnMuT0ssIE1lc3NhZ2VCb3hJY29uLkluZm9ybWF0aW9uKTsKICAgICAgICAgICAgICAgIH0KICAgICAg" +
  "ICAgICAgICAgIHJldHVybjsKICAgICAgICAgICAgfQoKICAgICAgICAgICAgYm9vbCBjcmVhdGVkTmV3ID0gZmFsc2U7CiAgICAg" +
  "ICAgICAgIGFwcE11dGV4ID0gbmV3IE11dGV4KHRydWUsIEAiR2xvYmFsXE5leHRTdHVkaW9NdWRyb25BZ2VudEV4ZU11dGV4Iiwg" +
  "b3V0IGNyZWF0ZWROZXcpOwogICAgICAgICAgICBpZiAoIWNyZWF0ZWROZXcpCiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAg" +
  "IGlmICghaXNTaWxlbnQpCiAgICAgICAgICAgICAgICB7CiAgICAgICAgICAgICAgICAgICAgTWVzc2FnZUJveC5TaG93KAogICAg" +
  "ICAgICAgICAgICAgICAgICAgICAiTXVkcm9uIFByaW50IEFnZW50IGlzIGFscmVhZHkgcnVubmluZyBpbiB0aGUgc3lzdGVtIHRy" +
  "YXkgKGJvdHRvbS1yaWdodCBuZWFyIGNsb2NrKS4iLAogICAgICAgICAgICAgICAgICAgICAgICAiTXVkcm9uIFByaW50IEFnZW50" +
  "IiwKICAgICAgICAgICAgICAgICAgICAgICAgTWVzc2FnZUJveEJ1dHRvbnMuT0ssCiAgICAgICAgICAgICAgICAgICAgICAgIE1l" +
  "c3NhZ2VCb3hJY29uLkluZm9ybWF0aW9uCiAgICAgICAgICAgICAgICAgICAgKTsKICAgICAgICAgICAgICAgIH0KICAgICAgICAg" +
  "ICAgICAgIHJldHVybjsKICAgICAgICAgICAgfQoKICAgICAgICAgICAgdHJ5CiAgICAgICAgICAgIHsKICAgICAgICAgICAgICAg" +
  "IEFwcGxpY2F0aW9uLlJ1bihuZXcgQWdlbnRDb250ZXh0KGlzU2lsZW50KSk7CiAgICAgICAgICAgIH0KICAgICAgICAgICAgZmlu" +
  "YWxseQogICAgICAgICAgICB7CiAgICAgICAgICAgICAgICB0cnkgeyBpZiAoYXBwTXV0ZXggIT0gbnVsbCkgYXBwTXV0ZXguUmVs" +
  "ZWFzZU11dGV4KCk7IH0gY2F0Y2ggeyB9CiAgICAgICAgICAgIH0KICAgICAgICB9CiAgICB9Cn0K";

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
      const enabledPrinters = (dev.printers || []).filter((p) => p.enabled && p.status !== 'offline');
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
          const enabled = (dev.printers || []).filter((p) => p.enabled && p.status !== 'offline');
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
