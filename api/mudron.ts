import crypto from 'crypto';
import fs from 'fs';
import JSZip from 'jszip';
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

function buildWindowsPs1(defaultServerUrl: string): string {
  return `<#
.SYNOPSIS
  NextStudio Mudron Print Agent ${AGENT_VERSION}
  Connects with a 6-digit pairing code, installs itself permanently into
  %LOCALAPPDATA%\\NextStudioMudronAgent, registers Windows Auto-Start automatically,
  detects Canon G2010 series and all Windows printers, prints silently, and deletes temp files.
#>

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$ErrorActionPreference = 'SilentlyContinue'
$DefaultServerUrl = '${defaultServerUrl}'
$InstallDir = Join-Path $env:LOCALAPPDATA 'NextStudioMudronAgent'
if (-not (Test-Path $InstallDir)) { New-Item -ItemType Directory -Path $InstallDir -Force | Out-Null }

$ScriptPath = $MyInvocation.MyCommand.Path
$ScriptDir = if ($ScriptPath) { Split-Path -Parent $ScriptPath } else { (Get-Location).Path }
$LocalConfigPath = Join-Path $ScriptDir 'agent-config.json'
$InstallConfigPath = Join-Path $InstallDir 'agent-config.json'
$InstalledPs1Path = Join-Path $InstallDir 'NextStudio-Mudron-Agent.ps1'
$InstalledBatPath = Join-Path $InstallDir 'Start-Mudron-Agent.bat'
$TempDir = Join-Path $env:TEMP 'NextStudioMudronJobs'
if (-not (Test-Path $TempDir)) { New-Item -ItemType Directory -Path $TempDir -Force | Out-Null }

function Get-ActiveConfigPath {
  if (Test-Path $InstallConfigPath) { return $InstallConfigPath }
  return $LocalConfigPath
}

function Load-AgentConfig {
  foreach ($p in @($InstallConfigPath, $LocalConfigPath)) {
    if (Test-Path $p) {
      try {
        $c = Get-Content $p -Raw -Encoding UTF8 | ConvertFrom-Json
        if ($c) {
          if (-not $c.serverUrl) { $c.serverUrl = $DefaultServerUrl }
          return $c
        }
      } catch {}
    }
  }
  return [PSCustomObject]@{
    serverUrl = $DefaultServerUrl
    pairingCode = ''
    deviceId = ''
    deviceToken = ''
    shopName = ''
    agentVersion = '${AGENT_VERSION}'
  }
}

function Save-AgentConfig($cfg) {
  $json = $cfg | ConvertTo-Json -Depth 6
  Set-Content -Path $InstallConfigPath -Value $json -Encoding UTF8 -Force
  if ($LocalConfigPath -ne $InstallConfigPath -and (Test-Path $ScriptDir)) {
    try { Set-Content -Path $LocalConfigPath -Value $json -Encoding UTF8 -Force } catch {}
  }
}

function Register-AutoStart {
  try {
    if ($ScriptPath -and ($ScriptPath -ne $InstalledPs1Path) -and (Test-Path $ScriptPath)) {
      Copy-Item -Path $ScriptPath -Destination $InstalledPs1Path -Force
    }
    $bat = "@echo off\`r\`npowershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \`"$InstalledPs1Path\`"\`r\`n"
    Set-Content -Path $InstalledBatPath -Value $bat -Encoding ASCII -Force

    $startupDir = [Environment]::GetFolderPath('Startup')
    $lnkPath = Join-Path $startupDir 'NextStudioMudronAgent.lnk'
    $ws = New-Object -ComObject WScript.Shell
    $sc = $ws.CreateShortcut($lnkPath)
    $sc.TargetPath = 'powershell.exe'
    $sc.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \`"$InstalledPs1Path\`""
    $sc.WorkingDirectory = $InstallDir
    $sc.WindowStyle = 7
    $sc.Description = 'NextStudio Mudron Print Agent'
    $sc.Save()

    $runKey = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'
    $cmd = "powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \`"$InstalledPs1Path\`""
    Set-ItemProperty -Path $runKey -Name 'NextStudioMudronAgent' -Value $cmd -Force
    return $true
  } catch {
    return $false
  }
}

function Get-InstalledPrinters {
  $result = @()
  try {
    $printers = Get-Printer -ErrorAction Stop
    foreach ($p in $printers) {
      $status = if ($p.PrinterStatus -eq 'Offline' -or $p.PrinterStatus -eq 'Error') { 'offline' } elseif ($p.PrinterStatus -eq 'Printing') { 'busy' } else { 'ready' }
      $isMono = ($p.Name -match 'mono|bw|black|laserjet 10|m1005|lbp2900')
      $result += [PSCustomObject]@{
        id = ($p.Name -replace '[^a-zA-Z0-9]+', '-').ToLower().Trim('-')
        name = $p.Name
        status = $status
        type = if ($isMono) { 'bw' } else { 'color' }
        paperSizes = @('A4', 'Legal', 'A3')
        duplexSizes = @('A4', 'Legal')
        enabled = $true
        isDefault = [bool]$p.Default
      }
    }
  } catch {
    foreach ($name in [System.Drawing.Printing.PrinterSettings]::InstalledPrinters) {
      $result += [PSCustomObject]@{
        id = ($name -replace '[^a-zA-Z0-9]+', '-').ToLower().Trim('-')
        name = $name
        status = 'ready'
        type = 'color'
        paperSizes = @('A4', 'Legal')
        duplexSizes = @('A4')
        enabled = $true
        isDefault = $false
      }
    }
  }
  return $result
}

function Show-PairingPrompt($defaultUrl, $defaultCode) {
  $form = New-Object System.Windows.Forms.Form
  $form.Text = 'NextStudio Mudron Print Agent'
  $form.Size = New-Object System.Drawing.Size(430, 305)
  $form.StartPosition = 'CenterScreen'
  $form.FormBorderStyle = 'FixedDialog'
  $form.MaximizeBox = $false
  $form.TopMost = $true
  $form.BackColor = [System.Drawing.Color]::White

  $lblTitle = New-Object System.Windows.Forms.Label
  $lblTitle.Text = 'Connect Computer to NextStudio Mudron'
  $lblTitle.Font = New-Object System.Drawing.Font('Segoe UI', 12, [System.Drawing.FontStyle]::Bold)
  $lblTitle.ForeColor = [System.Drawing.Color]::FromArgb(29, 78, 216)
  $lblTitle.Location = New-Object System.Drawing.Point(20, 18)
  $lblTitle.Size = New-Object System.Drawing.Size(380, 26)
  $form.Controls.Add($lblTitle)

  $lblUrl = New-Object System.Windows.Forms.Label
  $lblUrl.Text = 'Server URL:'
  $lblUrl.Location = New-Object System.Drawing.Point(20, 56)
  $lblUrl.Size = New-Object System.Drawing.Size(380, 20)
  $form.Controls.Add($lblUrl)

  $txtUrl = New-Object System.Windows.Forms.TextBox
  $txtUrl.Text = $defaultUrl
  $txtUrl.Location = New-Object System.Drawing.Point(20, 78)
  $txtUrl.Size = New-Object System.Drawing.Size(375, 25)
  $form.Controls.Add($txtUrl)

  $lblCode = New-Object System.Windows.Forms.Label
  $lblCode.Text = '6-Digit Pairing Code (from Devices -> + Connect Computer):'
  $lblCode.Location = New-Object System.Drawing.Point(20, 118)
  $lblCode.Size = New-Object System.Drawing.Size(380, 20)
  $form.Controls.Add($lblCode)

  $txtCode = New-Object System.Windows.Forms.TextBox
  $txtCode.Text = $defaultCode
  $txtCode.MaxLength = 6
  $txtCode.Font = New-Object System.Drawing.Font('Consolas', 15, [System.Drawing.FontStyle]::Bold)
  $txtCode.Location = New-Object System.Drawing.Point(20, 140)
  $txtCode.Size = New-Object System.Drawing.Size(375, 34)
  $form.Controls.Add($txtCode)

  $lblAuto = New-Object System.Windows.Forms.Label
  $lblAuto.Text = 'Auto-start with Windows background tray will be enabled automatically.'
  $lblAuto.Font = New-Object System.Drawing.Font('Segoe UI', 8.2)
  $lblAuto.ForeColor = [System.Drawing.Color]::FromArgb(22, 163, 74)
  $lblAuto.Location = New-Object System.Drawing.Point(20, 182)
  $lblAuto.Size = New-Object System.Drawing.Size(380, 18)
  $form.Controls.Add($lblAuto)

  $btnOk = New-Object System.Windows.Forms.Button
  $btnOk.Text = 'Connect Agent'
  $btnOk.BackColor = [System.Drawing.Color]::FromArgb(37, 99, 235)
  $btnOk.ForeColor = [System.Drawing.Color]::White
  $btnOk.FlatStyle = 'Flat'
  $btnOk.Location = New-Object System.Drawing.Point(20, 210)
  $btnOk.Size = New-Object System.Drawing.Size(215, 38)
  $btnOk.DialogResult = [System.Windows.Forms.DialogResult]::OK
  $form.Controls.Add($btnOk)

  $btnCancel = New-Object System.Windows.Forms.Button
  $btnCancel.Text = 'Cancel'
  $btnCancel.Location = New-Object System.Drawing.Point(248, 210)
  $btnCancel.Size = New-Object System.Drawing.Size(147, 38)
  $btnCancel.DialogResult = [System.Windows.Forms.DialogResult]::Cancel
  $form.Controls.Add($btnCancel)

  $form.AcceptButton = $btnOk
  if ($form.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {
    return @{ serverUrl = $txtUrl.Text.Trim().TrimEnd('/'); code = ($txtCode.Text -replace '[^0-9]', '') }
  }
  return $null
}

function Show-ConnectedDialog($shopName, $dashboardUrl) {
  $form = New-Object System.Windows.Forms.Form
  $form.Text = 'Mudron Print Agent'
  $form.Size = New-Object System.Drawing.Size(410, 300)
  $form.StartPosition = 'CenterScreen'
  $form.FormBorderStyle = 'FixedDialog'
  $form.MaximizeBox = $false
  $form.BackColor = [System.Drawing.Color]::White

  $header = New-Object System.Windows.Forms.Panel
  $header.Size = New-Object System.Drawing.Size(410, 46)
  $header.BackColor = [System.Drawing.Color]::FromArgb(240, 246, 255)
  $form.Controls.Add($header)

  $lblBrand = New-Object System.Windows.Forms.Label
  $lblBrand.Text = 'Mudron Print Agent  ${AGENT_VERSION}'
  $lblBrand.Font = New-Object System.Drawing.Font('Segoe UI', 10.5, [System.Drawing.FontStyle]::Bold)
  $lblBrand.ForeColor = [System.Drawing.Color]::FromArgb(15, 23, 42)
  $lblBrand.Location = New-Object System.Drawing.Point(16, 12)
  $lblBrand.Size = New-Object System.Drawing.Size(340, 22)
  $header.Controls.Add($lblBrand)

  $lblOk = New-Object System.Windows.Forms.Label
  $lblOk.Text = 'Connected!'
  $lblOk.Font = New-Object System.Drawing.Font('Segoe UI', 16, [System.Drawing.FontStyle]::Bold)
  $lblOk.ForeColor = [System.Drawing.Color]::FromArgb(22, 163, 74)
  $lblOk.TextAlign = 'MiddleCenter'
  $lblOk.Location = New-Object System.Drawing.Point(20, 62)
  $lblOk.Size = New-Object System.Drawing.Size(356, 32)
  $form.Controls.Add($lblOk)

  $lblShop = New-Object System.Windows.Forms.Label
  $lblShop.Text = "Shop: $shopName"
  $lblShop.Font = New-Object System.Drawing.Font('Segoe UI', 10, [System.Drawing.FontStyle]::Bold)
  $lblShop.ForeColor = [System.Drawing.Color]::FromArgb(51, 65, 85)
  $lblShop.TextAlign = 'MiddleCenter'
  $lblShop.Location = New-Object System.Drawing.Point(20, 98)
  $lblShop.Size = New-Object System.Drawing.Size(356, 24)
  $form.Controls.Add($lblShop)

  $lblInfo = New-Object System.Windows.Forms.Label
  $lblInfo.Text = "Auto-start is enabled! This PC will reconnect silently in the taskbar tray every time Windows starts."
  $lblInfo.Font = New-Object System.Drawing.Font('Segoe UI', 9)
  $lblInfo.ForeColor = [System.Drawing.Color]::FromArgb(100, 116, 139)
  $lblInfo.TextAlign = 'MiddleCenter'
  $lblInfo.Location = New-Object System.Drawing.Point(28, 128)
  $lblInfo.Size = New-Object System.Drawing.Size(340, 48)
  $form.Controls.Add($lblInfo)

  $btnDash = New-Object System.Windows.Forms.Button
  $btnDash.Text = 'Open Dashboard'
  $btnDash.BackColor = [System.Drawing.Color]::FromArgb(37, 99, 235)
  $btnDash.ForeColor = [System.Drawing.Color]::White
  $btnDash.FlatStyle = 'Flat'
  $btnDash.Location = New-Object System.Drawing.Point(24, 198)
  $btnDash.Size = New-Object System.Drawing.Size(174, 38)
  $btnDash.Add_Click({ Start-Process $dashboardUrl })
  $form.Controls.Add($btnDash)

  $btnHide = New-Object System.Windows.Forms.Button
  $btnHide.Text = 'Run in Tray'
  $btnHide.Location = New-Object System.Drawing.Point(210, 198)
  $btnHide.Size = New-Object System.Drawing.Size(166, 38)
  $btnHide.Add_Click({ $form.Close() })
  $form.Controls.Add($btnHide)

  [void]$form.ShowDialog()
}

function Send-ImageToPrinter($filePath, $printerName, $copies) {
  for ($c = 0; $c -lt [Math]::Max(1, $copies); $c++) {
    $img = [System.Drawing.Image]::FromFile($filePath)
    $doc = New-Object System.Drawing.Printing.PrintDocument
    $doc.PrinterSettings.PrinterName = $printerName
    $doc.add_PrintPage({
      param($sender, $e)
      $bounds = $e.MarginBounds
      $ratio = [Math]::Min($bounds.Width / $img.Width, $bounds.Height / $img.Height)
      $w = [int]($img.Width * $ratio)
      $h = [int]($img.Height * $ratio)
      $x = [int]($bounds.Left + ($bounds.Width - $w) / 2)
      $y = [int]($bounds.Top + ($bounds.Height - $h) / 2)
      $e.Graphics.DrawImage($img, $x, $y, $w, $h)
      $e.HasMorePages = $false
    })
    $doc.Print()
    $img.Dispose()
  }
}

function Send-FileToPrinter($filePath, $mimeType, $printerName, $copies) {
  $ext = [System.IO.Path]::GetExtension($filePath).ToLower()
  if ($mimeType -like 'image/*' -or $ext -in @('.png', '.jpg', '.jpeg', '.webp', '.bmp')) {
    Send-ImageToPrinter -filePath $filePath -printerName $printerName -copies $copies
    return
  }

  $sumatraPaths = @(
    "$env:LOCALAPPDATA\\SumatraPDF\\SumatraPDF.exe",
    "$env:ProgramFiles\\SumatraPDF\\SumatraPDF.exe",
    "\${env:ProgramFiles(x86)}\\SumatraPDF\\SumatraPDF.exe"
  )
  $sumatra = $sumatraPaths | Where-Object { Test-Path $_ } | Select-Object -First 1
  if ($sumatra) {
    for ($c = 0; $c -lt [Math]::Max(1, $copies); $c++) {
      Start-Process -FilePath $sumatra -ArgumentList "-print-to \`"$printerName\`" -silent \`"$filePath\`"" -Wait -WindowStyle Hidden
    }
    return
  }

  for ($c = 0; $c -lt [Math]::Max(1, $copies); $c++) {
    Start-Process -FilePath $filePath -Verb PrintTo -ArgumentList "\`"$printerName\`"" -WindowStyle Hidden
    Start-Sleep -Seconds 2
  }
}

# Single-instance guard so Windows startup never spawns duplicates
$createdNew = $false
$mutex = New-Object System.Threading.Mutex($true, 'Global\\NextStudioMudronAgentMutex', [ref]$createdNew)
if (-not $createdNew) { exit }

[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$cfg = Load-AgentConfig
$justPaired = $false

if (-not $cfg.deviceId -or -not $cfg.deviceToken) {
  $paired = $false
  if ($cfg.pairingCode -and $cfg.serverUrl) {
    try {
      $body = @{
        code = $cfg.pairingCode
        deviceName = $env:COMPUTERNAME
        platform = 'Windows'
        agentVersion = '${AGENT_VERSION}'
        printers = (Get-InstalledPrinters)
      } | ConvertTo-Json -Depth 6
      $resp = Invoke-RestMethod -Uri "$($cfg.serverUrl.TrimEnd('/'))/api/mudron/agent/pair" -Method Post -ContentType 'application/json' -Body $body
      $cfg.deviceId = $resp.deviceId
      $cfg.deviceToken = $resp.deviceToken
      $cfg.shopName = $resp.shopName
      $cfg.pairingCode = ''
      Save-AgentConfig $cfg
      Register-AutoStart | Out-Null
      $paired = $true
      $justPaired = $true
    } catch {}
  }

  while (-not $paired) {
    $prompt = Show-PairingPrompt -defaultUrl $cfg.serverUrl -defaultCode $cfg.pairingCode
    if (-not $prompt -or -not $prompt.code) {
      $mutex.ReleaseMutex()
      exit
    }
    try {
      $body = @{
        code = $prompt.code
        deviceName = $env:COMPUTERNAME
        platform = 'Windows'
        agentVersion = '${AGENT_VERSION}'
        printers = (Get-InstalledPrinters)
      } | ConvertTo-Json -Depth 6
      $resp = Invoke-RestMethod -Uri "$($prompt.serverUrl)/api/mudron/agent/pair" -Method Post -ContentType 'application/json' -Body $body
      $cfg.serverUrl = $prompt.serverUrl
      $cfg.deviceId = $resp.deviceId
      $cfg.deviceToken = $resp.deviceToken
      $cfg.shopName = $resp.shopName
      $cfg.pairingCode = ''
      Save-AgentConfig $cfg
      Register-AutoStart | Out-Null
      $paired = $true
      $justPaired = $true
    } catch {
      $errMsg = $_.Exception.Message
      try {
        $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
        $errBody = $reader.ReadToEnd()
        if ($errBody) { $errMsg = $errBody }
      } catch {}
      [System.Windows.Forms.MessageBox]::Show("Pairing failed:\`n$errMsg", 'Mudron Agent', 'OK', 'Error') | Out-Null
    }
  }
} else {
  # Ensure auto-start stays registered silently on every launch
  Register-AutoStart | Out-Null
}

if ($justPaired) {
  Show-ConnectedDialog -shopName $cfg.shopName -dashboardUrl "$($cfg.serverUrl.TrimEnd('/'))/?mode=mudron"
}

$tray = New-Object System.Windows.Forms.NotifyIcon
$tray.Icon = [System.Drawing.SystemIcons]::Application
$tray.Text = "Mudron Agent - $($cfg.shopName)"
$tray.Visible = $true

$menu = New-Object System.Windows.Forms.ContextMenuStrip
$itemDash = $menu.Items.Add('Open Mudron Dashboard')
$itemDash.Add_Click({ Start-Process "$($cfg.serverUrl.TrimEnd('/'))/?mode=mudron" })
$itemAuto = $menu.Items.Add('Repair Auto-Start')
$itemAuto.Add_Click({
  $ok = Register-AutoStart
  $tray.ShowBalloonTip(2000, 'Mudron Auto-Start', $(if ($ok) { 'Windows startup enabled!' } else { 'Failed to update startup.' }), 'Info')
})
$itemReset = $menu.Items.Add('Unpair / New Code')
$itemReset.Add_Click({
  $cfg.deviceId = ''
  $cfg.deviceToken = ''
  $cfg.pairingCode = ''
  Save-AgentConfig $cfg
  $tray.ShowBalloonTip(2500, 'Mudron Agent Reset', 'Restart agent to enter a new 6-digit pairing code.', 'Info')
})
$itemExit = $menu.Items.Add('Exit Agent')
$script:running = $true
$itemExit.Add_Click({
  $script:running = $false
  $tray.Visible = $false
  $tray.Dispose()
  $mutex.ReleaseMutex()
  [System.Windows.Forms.Application]::Exit()
})
$tray.ContextMenuStrip = $menu
if ($justPaired) {
  $tray.ShowBalloonTip(3000, 'Mudron Print Agent Active', "Listening silently for $($cfg.shopName)...", 'Info')
}

$headers = @{ 'x-device-id' = $cfg.deviceId; 'x-device-token' = $cfg.deviceToken }
$script:lastHeartbeat = [DateTime]::MinValue

function Send-HeartbeatNow {
  try {
    $hb = @{
      deviceId = $cfg.deviceId
      agentVersion = '${AGENT_VERSION}'
      printers = (Get-InstalledPrinters)
    } | ConvertTo-Json -Depth 6
    Invoke-RestMethod -Uri "$($cfg.serverUrl.TrimEnd('/'))/api/mudron/agent/heartbeat" -Method Post -Headers $headers -ContentType 'application/json' -Body $hb | Out-Null
  } catch {}
}

Send-HeartbeatNow

$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 3000
$timer.Add_Tick({
  if (-not $script:running) { return }
  $now = Get-Date
  if (($now - $script:lastHeartbeat).TotalSeconds -ge 8) {
    $script:lastHeartbeat = $now
    Send-HeartbeatNow
  }

  try {
    $jobsResp = Invoke-RestMethod -Uri "$($cfg.serverUrl.TrimEnd('/'))/api/mudron/agent/jobs" -Method Get -Headers $headers
    foreach ($job in $jobsResp.jobs) {
      $ext = [System.IO.Path]::GetExtension($job.fileName)
      if (-not $ext) { $ext = '.pdf' }
      $localPath = Join-Path $TempDir "$($job.id)$ext"
      try {
        Invoke-WebRequest -Uri "$($cfg.serverUrl.TrimEnd('/'))/api/mudron/agent/jobs/$($job.id)/file" -Headers $headers -OutFile $localPath -UseBasicParsing
        $targetPrinter = $job.assignedPrinterName
        if (-not $targetPrinter) {
          $first = Get-InstalledPrinters | Select-Object -First 1
          $targetPrinter = $first.name
        }
        if ($targetPrinter) {
          Send-FileToPrinter -filePath $localPath -mimeType $job.mimeType -printerName $targetPrinter -copies $job.copies
        }
        Invoke-RestMethod -Uri "$($cfg.serverUrl.TrimEnd('/'))/api/mudron/agent/jobs/$($job.id)/complete" -Method Post -Headers $headers -ContentType 'application/json' -Body (@{ ok = $true; printerName = $targetPrinter } | ConvertTo-Json) | Out-Null
        $tray.ShowBalloonTip(2500, "Printed Token #$($job.tokenNumber)", "$($job.fileName) -> $targetPrinter", 'Info')
      } catch {
        Invoke-RestMethod -Uri "$($cfg.serverUrl.TrimEnd('/'))/api/mudron/agent/jobs/$($job.id)/complete" -Method Post -Headers $headers -ContentType 'application/json' -Body (@{ ok = $false; error = "$_" } | ConvertTo-Json) | Out-Null
      } finally {
        if (Test-Path $localPath) { Remove-Item $localPath -Force -ErrorAction SilentlyContinue }
      }
    }
  } catch {}
})
$timer.Start()

[System.Windows.Forms.Application]::Run()
`;
}

function buildGuideBn(serverUrl: string): string {
  return `====================================================================
NextStudio মুদ্রণ (Mudron) প্রিন্ট এজেন্ট ${AGENT_VERSION} - সেটআপ গাইড
====================================================================

আপনার সার্ভার ঠিকানা: ${serverUrl}

১) এই ZIP ফাইলটি Extract করুন।
২) NextStudio -> মুদ্রণ -> ডিভাইস -> "+ Connect Computer" ক্লিক করে ৬ সংখ্যার কোড কপি করুন।
৩) Start-Mudron-Agent.bat চালু করে কোডটি পেস্ট করে "Connect Agent" চাপুন।
৪) যুক্ত হওয়ার সাথে সাথেই এটি নিজে থেকেই %LOCALAPPDATA%\\NextStudioMudronAgent এ ইনস্টল হয়ে
   Windows Startup-এ অটো-স্টার্ট সেট করে নেবে।
৫) এরপর কম্পিউটার অন করলেই এজেন্টটি নিজে থেকেই ব্যাকগ্রাউন্ড টাস্কবার ট্রে-তে চালু থাকবে এবং
   আপনার Canon G2010 series সহ সব প্রিন্টারে অটো প্রিন্ট করবে!
`;
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-device-id, x-device-token');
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
        expiresAt: now + 15 * 60 * 1000,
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
        status: 'pending',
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

    // 16. GET /api/mudron/agent/download
    if (method === 'GET' && subPath === 'agent/download') {
      const shop = await ensureDefaultShop();
      const serverUrl = getOrigin(req);
      const pairingsRaw = await fsQueryEq<PairingDoc>('mudron_pairings', 'shopSlug', shop.shopSlug, '', 20);
      const activePairing = pairingsRaw.find((p) => !p.used && Number(p.expiresAt) > Date.now());
      const zip = new JSZip();
      zip.file(
        'agent-config.json',
        JSON.stringify(
          {
            serverUrl,
            pairingCode: activePairing?.code || '',
            deviceId: '',
            deviceToken: '',
            shopName: shop.shopName,
            agentVersion: AGENT_VERSION,
          },
          null,
          2
        )
      );
      zip.file('NextStudio-Mudron-Agent.ps1', buildWindowsPs1(serverUrl));
      zip.file(
        'Start-Mudron-Agent.bat',
        `@echo off\r\ntitle NextStudio Mudron Print Agent\r\npowershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "%~dp0NextStudio-Mudron-Agent.ps1"\r\n`
      );
      zip.file(
        'Install-AutoStart.bat',
        `@echo off\r\nset "TARGET=%~dp0Start-Mudron-Agent.bat"\r\nset "SHORTCUT=%APPDATA%\\Microsoft\\Windows\\Start Menu\\Programs\\Startup\\NextStudioMudronAgent.lnk"\r\npowershell -NoProfile -Command "$ws = New-Object -ComObject WScript.Shell; $s = $ws.CreateShortcut('%SHORTCUT%'); $s.TargetPath = '%TARGET%'; $s.WorkingDirectory = '%~dp0'; $s.WindowStyle = 7; $s.Save()"\r\necho Auto-start shortcut added! Agent will launch automatically with Windows.\r\npause\r\n`
      );
      zip.file('SETUP-GUIDE-BN.txt', buildGuideBn(serverUrl));
      const buf = await zip.generateAsync({ type: 'nodebuffer' });
      sendBinary(buf, 'application/zip', `attachment; filename="NextStudio-Mudron-Agent-${AGENT_VERSION}.zip"`);
      return;
    }

    res.status(404).json({ error: `Unknown Mudron API route: ${method} /api/mudron/${subPath}` });
  } catch (err) {
    console.error('[api/mudron] Error:', err);
    res.status(500).json({ error: err instanceof Error ? err.message : 'Internal server error' });
  }
}
