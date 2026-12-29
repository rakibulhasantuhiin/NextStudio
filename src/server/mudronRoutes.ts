import crypto from 'crypto';
import type { Express, NextFunction, Request, Response } from 'express';
import fs from 'fs';
import JSZip from 'jszip';
import multer from 'multer';
import path from 'path';
import type {
  MudronColorMode,
  MudronDashboardSnapshot,
  MudronDevice,
  MudronOrderStatus,
  MudronPairingSession,
  MudronPaperSize,
  MudronPaymentMethod,
  MudronPrinterInfo,
  MudronPrintOrder,
  MudronShopSettings,
  MudronSideMode,
} from '../types/mudron';
import { buildMudronSetupCmd } from '../utils/mudronAgentInstaller';

const AGENT_VERSION = 'v1.4.0';
const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_FILE = path.join(DATA_DIR, 'mudron-store.json');
const UPLOAD_DIR = path.join(DATA_DIR, 'mudron-uploads');
const DEVICE_ONLINE_WINDOW_MS = 25_000;

interface StoredOrder extends MudronPrintOrder {
  storedFilePath?: string;
}

interface StoredDevice extends MudronDevice {
  deviceToken?: string;
}

interface MudronStoreData {
  shop: MudronShopSettings;
  orders: StoredOrder[];
  devices: StoredDevice[];
  activePairing: MudronPairingSession | null;
  nextTokenNumber: number;
}

function ensureDirs(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  }
}

function createDefaultStore(): MudronStoreData {
  const expires = new Date();
  expires.setMonth(expires.getMonth() + 1);
  return {
    shop: {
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
      referralCode: 'NEXT-' + crypto.randomBytes(3).toString('hex').toUpperCase(),
      deviceLimit: 2,
      monthlyFeePerDevice: 300,
      subscriptionExpiresAt: expires.toISOString(),
      dismissedAutoPrintBanner: false,
    },
    orders: [],
    devices: [],
    activePairing: null,
    nextTokenNumber: 1,
  };
}

let store: MudronStoreData = (() => {
  ensureDirs();
  try {
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<MudronStoreData>;
      const fallback = createDefaultStore();
      return {
        shop: {
          ...fallback.shop,
          ...(parsed.shop || {}),
          pricing: {
            ...fallback.shop.pricing,
            ...(parsed.shop?.pricing || {}),
          },
        },
        orders: Array.isArray(parsed.orders) ? parsed.orders : [],
        devices: Array.isArray(parsed.devices) ? parsed.devices : [],
        activePairing: parsed.activePairing || null,
        nextTokenNumber: typeof parsed.nextTokenNumber === 'number' ? parsed.nextTokenNumber : 1,
      };
    }
  } catch (err) {
    console.error('[mudron] Failed to load store, starting fresh:', err);
  }
  return createDefaultStore();
})();

function saveStore(): void {
  try {
    ensureDirs();
    fs.writeFileSync(STORE_FILE, JSON.stringify(store, null, 2), 'utf-8');
  } catch (err) {
    console.error('[mudron] Failed to persist store:', err);
  }
}

function safeRemoveFile(filePath?: string): boolean {
  if (!filePath) return false;
  try {
    const resolved = path.resolve(filePath);
    if (!resolved.startsWith(UPLOAD_DIR)) return false;
    if (fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
      return true;
    }
  } catch {
    // ignore unlink failure
  }
  return false;
}

function sanitizeOrderForClient(order: StoredOrder): MudronPrintOrder {
  const { storedFilePath: _hidden, ...rest } = order;
  return rest;
}

function sanitizeDeviceForClient(device: StoredDevice): MudronDevice {
  const { deviceToken: _hidden, tokenHash: _hash, ...rest } = device;
  return {
    ...rest,
    online: Date.now() - device.lastSeenAt < DEVICE_ONLINE_WINDOW_MS,
  };
}

function getSnapshot(): MudronDashboardSnapshot {
  const now = Date.now();
  const activePairing =
    store.activePairing && !store.activePairing.used && store.activePairing.expiresAt > now
      ? store.activePairing
      : null;

  return {
    shop: store.shop,
    orders: store.orders
      .slice()
      .sort((a, b) => b.createdAt - a.createdAt)
      .map(sanitizeOrderForClient),
    devices: store.devices.map(sanitizeDeviceForClient),
    activePairing,
    agentVersion: AGENT_VERSION,
    serverTime: now,
  };
}

// SSE client registry for instant live order / agent updates
const sseClients = new Set<Response>();

function broadcastEvent(type: string, payload?: unknown): void {
  const msg = `data: ${JSON.stringify({ type, payload, ts: Date.now() })}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(msg);
    } catch {
      sseClients.delete(res);
    }
  }
}

function computeOrderPrice(opts: {
  pageCount: number;
  copies: number;
  paperSize: MudronPaperSize;
  colorMode: MudronColorMode;
  sideMode: MudronSideMode;
}): { unitPrice: number; totalPrice: number } {
  const p = store.shop.pricing;
  const base =
    opts.colorMode === 'color'
      ? opts.sideMode === 'double'
        ? p.colorDouble
        : p.colorSingle
      : opts.sideMode === 'double'
      ? p.bwDouble
      : p.bwSingle;

  const mult =
    opts.paperSize === 'A3'
      ? p.a3Multiplier
      : opts.paperSize === 'Legal'
      ? p.legalMultiplier
      : 1;

  const unitPrice = Math.max(1, Math.round(base * mult));
  const sheets =
    opts.sideMode === 'double' ? Math.max(1, Math.ceil(opts.pageCount / 2)) : Math.max(1, opts.pageCount);
  const totalPrice = Math.max(1, unitPrice * sheets * Math.max(1, opts.copies));
  return { unitPrice, totalPrice };
}

function normalizePaperSize(v: unknown): MudronPaperSize {
  if (v === 'Legal' || v === 'legal') return 'Legal';
  if (v === 'A3' || v === 'a3') return 'A3';
  return 'A4';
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

function findMatchingEnabledPrinter(
  colorMode: MudronColorMode,
  paperSize: MudronPaperSize
): { device: StoredDevice; printer: MudronPrinterInfo } | null {
  const now = Date.now();
  for (const device of store.devices) {
    if (now - device.lastSeenAt >= DEVICE_ONLINE_WINDOW_MS) continue;
    for (const printer of device.printers) {
      if (!printer.enabled || printer.status === 'offline' || isVirtualPrinterName(printer.name)) continue;
      const supportsColor =
        colorMode === 'bw'
          ? printer.type === 'bw' || printer.type === 'both' || printer.type === 'color'
          : printer.type === 'color' || printer.type === 'both';
      const supportsSize = !printer.paperSizes.length || printer.paperSizes.includes(paperSize);
      if (supportsColor && supportsSize) {
        return { device, printer };
      }
    }
  }
  return null;
}

function sanitizeSlug(raw: string): string {
  return (
    raw
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/-{2,}/g, '-')
      .replace(/^-|-$/g, '') || 'my-print-shop'
  );
}

function normalizeIncomingPrinters(input: unknown): MudronPrinterInfo[] {
  if (!Array.isArray(input)) return [];
  return input
    .map((raw, idx) => {
      const obj = (raw || {}) as Record<string, unknown>;
      const name = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : `Printer ${idx + 1}`;
      const id =
        typeof obj.id === 'string' && obj.id.trim()
          ? obj.id.trim()
          : name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `printer-${idx + 1}`;
      const isBwOnly = /mono|bw|black|laserjet\s*10|m1005|lbp2900/i.test(name);
      const rawType = obj.type;
      const type: 'color' | 'bw' | 'both' =
        rawType === 'bw' || rawType === 'color' || rawType === 'both'
          ? rawType
          : isBwOnly
          ? 'bw'
          : 'color';
      const paperSizes: MudronPaperSize[] = Array.isArray(obj.paperSizes)
        ? obj.paperSizes.map(normalizePaperSize)
        : ['A4', 'Legal'];
      const duplexSizes: MudronPaperSize[] = Array.isArray(obj.duplexSizes)
        ? obj.duplexSizes.map(normalizePaperSize)
        : ['A4'];
      const status: 'ready' | 'busy' | 'offline' =
        obj.status === 'busy' || obj.status === 'offline' ? obj.status : 'ready';
      return {
        id,
        name,
        status,
        type,
        paperSizes: Array.from(new Set(paperSizes)),
        duplexSizes: Array.from(new Set(duplexSizes)),
        enabled: obj.enabled === undefined ? true : Boolean(obj.enabled),
        isDefault: Boolean(obj.isDefault),
      };
    })
    .slice(0, 20);
}

// Multer disk storage for customer print uploads (auto-deleted after printing)
const mudronUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      ensureDirs();
      cb(null, UPLOAD_DIR);
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').slice(0, 10) || '.bin';
      const safeExt = /^[a-zA-Z0-9.]+$/.test(ext) ? ext : '.bin';
      cb(null, `job-${Date.now()}-${crypto.randomBytes(5).toString('hex')}${safeExt}`);
    },
  }),
  limits: {
    fileSize: 40 * 1024 * 1024, // 40MB max PDF or image
    files: 1,
  },
});

function handleMudronUpload(req: Request, res: Response, next: NextFunction): void {
  const ct = (req.headers['content-type'] || '').toLowerCase();
  if (!ct.includes('multipart/form-data')) {
    next();
    return;
  }
  mudronUpload.single('file')(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }
    const message =
      err instanceof multer.MulterError
        ? err.code === 'LIMIT_FILE_SIZE'
          ? 'ফাইলটি অনেক বড় (সর্বোচ্চ ৪০ MB অনুমোদিত)।'
          : err.message
        : err instanceof Error
        ? err.message
        : 'ফাইল আপলোড করতে সমস্যা হয়েছে।';
    res.status(400).json({ error: message });
  });
}

function getServerOrigin(req: Request): string {
  const forwardedProto = req.headers['x-forwarded-proto'];
  const proto =
    typeof forwardedProto === 'string'
      ? forwardedProto.split(',')[0].trim()
      : req.protocol || 'http';
  const host = req.get('host') || 'localhost:3000';
  return `${proto}://${host}`;
}

function buildWindowsPowerShellAgentScript(): string {
  return `<#
.SYNOPSIS
  NextStudio Mudron Print Agent ${AGENT_VERSION}
  Runs quietly in the Windows System Tray, auto-detects ALL connected printers
  (Canon G2010 series, Epson L3110/L3210, HP, Brother, Samsung, etc.),
  receives QR customer orders from NextStudio, prints automatically, and deletes temp files.
#>

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$ErrorActionPreference = 'SilentlyContinue'
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ConfigPath = Join-Path $ScriptDir 'agent-config.json'
$TempDir = Join-Path $env:TEMP 'NextStudioMudronJobs'
if (-not (Test-Path $TempDir)) { New-Item -ItemType Directory -Path $TempDir | Out-Null }

function Load-AgentConfig {
  if (Test-Path $ConfigPath) {
    try { return Get-Content $ConfigPath -Raw -Encoding UTF8 | ConvertFrom-Json } catch {}
  }
  return [PSCustomObject]@{
    serverUrl = 'http://localhost:3000'
    pairingCode = ''
    deviceId = ''
    deviceToken = ''
    shopName = ''
    agentVersion = '${AGENT_VERSION}'
  }
}

function Save-AgentConfig($cfg) {
  $cfg | ConvertTo-Json -Depth 6 | Set-Content -Path $ConfigPath -Encoding UTF8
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
  $form.Size = New-Object System.Drawing.Size(420, 290)
  $form.StartPosition = 'CenterScreen'
  $form.FormBorderStyle = 'FixedDialog'
  $form.MaximizeBox = $false
  $form.BackColor = [System.Drawing.Color]::White

  $lblTitle = New-Object System.Windows.Forms.Label
  $lblTitle.Text = 'Connect Computer to NextStudio Mudron'
  $lblTitle.Font = New-Object System.Drawing.Font('Segoe UI', 12, [System.Drawing.FontStyle]::Bold)
  $lblTitle.ForeColor = [System.Drawing.Color]::FromArgb(29, 78, 216)
  $lblTitle.Location = New-Object System.Drawing.Point(20, 18)
  $lblTitle.Size = New-Object System.Drawing.Size(370, 26)
  $form.Controls.Add($lblTitle)

  $lblUrl = New-Object System.Windows.Forms.Label
  $lblUrl.Text = 'Server URL:'
  $lblUrl.Location = New-Object System.Drawing.Point(20, 56)
  $lblUrl.Size = New-Object System.Drawing.Size(370, 20)
  $form.Controls.Add($lblUrl)

  $txtUrl = New-Object System.Windows.Forms.TextBox
  $txtUrl.Text = $defaultUrl
  $txtUrl.Location = New-Object System.Drawing.Point(20, 78)
  $txtUrl.Size = New-Object System.Drawing.Size(365, 25)
  $form.Controls.Add($txtUrl)

  $lblCode = New-Object System.Windows.Forms.Label
  $lblCode.Text = '6-Digit Pairing Code (from Devices page -> + Connect Computer):'
  $lblCode.Location = New-Object System.Drawing.Point(20, 118)
  $lblCode.Size = New-Object System.Drawing.Size(370, 20)
  $form.Controls.Add($lblCode)

  $txtCode = New-Object System.Windows.Forms.TextBox
  $txtCode.Text = $defaultCode
  $txtCode.Font = New-Object System.Drawing.Font('Consolas', 14, [System.Drawing.FontStyle]::Bold)
  $txtCode.Location = New-Object System.Drawing.Point(20, 140)
  $txtCode.Size = New-Object System.Drawing.Size(365, 32)
  $form.Controls.Add($txtCode)

  $btnOk = New-Object System.Windows.Forms.Button
  $btnOk.Text = 'Connect Agent'
  $btnOk.BackColor = [System.Drawing.Color]::FromArgb(37, 99, 235)
  $btnOk.ForeColor = [System.Drawing.Color]::White
  $btnOk.FlatStyle = 'Flat'
  $btnOk.Location = New-Object System.Drawing.Point(20, 194)
  $btnOk.Size = New-Object System.Drawing.Size(210, 36)
  $btnOk.DialogResult = [System.Windows.Forms.DialogResult]::OK
  $form.Controls.Add($btnOk)

  $btnCancel = New-Object System.Windows.Forms.Button
  $btnCancel.Text = 'Cancel'
  $btnCancel.Location = New-Object System.Drawing.Point(242, 194)
  $btnCancel.Size = New-Object System.Drawing.Size(143, 36)
  $btnCancel.DialogResult = [System.Windows.Forms.DialogResult]::Cancel
  $form.Controls.Add($btnCancel)

  $form.AcceptButton = $btnOk
  if ($form.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {
    return @{ serverUrl = $txtUrl.Text.Trim().TrimEnd('/'); code = $txtCode.Text.Trim() }
  }
  return $null
}

function Show-ConnectedDialog($shopName, $dashboardUrl) {
  $form = New-Object System.Windows.Forms.Form
  $form.Text = 'Mudron Print Agent'
  $form.Size = New-Object System.Drawing.Size(400, 290)
  $form.StartPosition = 'CenterScreen'
  $form.FormBorderStyle = 'FixedDialog'
  $form.MaximizeBox = $false
  $form.BackColor = [System.Drawing.Color]::White

  $header = New-Object System.Windows.Forms.Panel
  $header.Size = New-Object System.Drawing.Size(400, 48)
  $header.BackColor = [System.Drawing.Color]::FromArgb(240, 246, 255)
  $form.Controls.Add($header)

  $lblBrand = New-Object System.Windows.Forms.Label
  $lblBrand.Text = 'Mudron Print Agent  ${AGENT_VERSION}'
  $lblBrand.Font = New-Object System.Drawing.Font('Segoe UI', 10.5, [System.Drawing.FontStyle]::Bold)
  $lblBrand.ForeColor = [System.Drawing.Color]::FromArgb(15, 23, 42)
  $lblBrand.Location = New-Object System.Drawing.Point(16, 13)
  $lblBrand.Size = New-Object System.Drawing.Size(340, 22)
  $header.Controls.Add($lblBrand)

  $lblOk = New-Object System.Windows.Forms.Label
  $lblOk.Text = 'Connected!'
  $lblOk.Font = New-Object System.Drawing.Font('Segoe UI', 16, [System.Drawing.FontStyle]::Bold)
  $lblOk.ForeColor = [System.Drawing.Color]::FromArgb(22, 163, 74)
  $lblOk.TextAlign = 'MiddleCenter'
  $lblOk.Location = New-Object System.Drawing.Point(20, 68)
  $lblOk.Size = New-Object System.Drawing.Size(346, 32)
  $form.Controls.Add($lblOk)

  $lblShop = New-Object System.Windows.Forms.Label
  $lblShop.Text = "Shop: $shopName"
  $lblShop.Font = New-Object System.Drawing.Font('Segoe UI', 10, [System.Drawing.FontStyle]::Bold)
  $lblShop.ForeColor = [System.Drawing.Color]::FromArgb(51, 65, 85)
  $lblShop.TextAlign = 'MiddleCenter'
  $lblShop.Location = New-Object System.Drawing.Point(20, 108)
  $lblShop.Size = New-Object System.Drawing.Size(346, 24)
  $form.Controls.Add($lblShop)

  $lblInfo = New-Object System.Windows.Forms.Label
  $lblInfo.Text = "Enable your printers on the Devices page in NextStudio. This agent will stay running quietly in your Windows System Tray."
  $lblInfo.Font = New-Object System.Drawing.Font('Segoe UI', 9)
  $lblInfo.ForeColor = [System.Drawing.Color]::FromArgb(100, 116, 139)
  $lblInfo.TextAlign = 'MiddleCenter'
  $lblInfo.Location = New-Object System.Drawing.Point(28, 136)
  $lblInfo.Size = New-Object System.Drawing.Size(330, 48)
  $form.Controls.Add($lblInfo)

  $btnDash = New-Object System.Windows.Forms.Button
  $btnDash.Text = 'Open Dashboard'
  $btnDash.BackColor = [System.Drawing.Color]::FromArgb(37, 99, 235)
  $btnDash.ForeColor = [System.Drawing.Color]::White
  $btnDash.FlatStyle = 'Flat'
  $btnDash.Location = New-Object System.Drawing.Point(24, 198)
  $btnDash.Size = New-Object System.Drawing.Size(170, 36)
  $btnDash.Add_Click({ Start-Process $dashboardUrl })
  $form.Controls.Add($btnDash)

  $btnHide = New-Object System.Windows.Forms.Button
  $btnHide.Text = 'Run in Tray'
  $btnHide.Location = New-Object System.Drawing.Point(206, 198)
  $btnHide.Size = New-Object System.Drawing.Size(160, 36)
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

  # PDF Printing: prefer SumatraPDF if installed (truly silent, zero popup), otherwise Windows PrintTo verb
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

  # Generic Windows PrintTo verb (works with Adobe Acrobat, Foxit, Chrome, Edge, Canon G2010 drivers)
  for ($c = 0; $c -lt [Math]::Max(1, $copies); $c++) {
    Start-Process -FilePath $filePath -Verb PrintTo -ArgumentList "\`"$printerName\`"" -WindowStyle Hidden
    Start-Sleep -Seconds 2
  }
}

$cfg = Load-AgentConfig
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
      $paired = $true
    } catch {}
  }

  if (-not $paired) {
    $prompt = Show-PairingPrompt -defaultUrl $cfg.serverUrl -defaultCode $cfg.pairingCode
    if (-not $prompt -or -not $prompt.code) { exit }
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
    } catch {
      [System.Windows.Forms.MessageBox]::Show("Pairing failed. Check server URL and 6-digit code.\`n$_", 'Mudron Agent', 'OK', 'Error') | Out-Null
      exit
    }
  }
}

Show-ConnectedDialog -shopName $cfg.shopName -dashboardUrl "$($cfg.serverUrl)/?mode=mudron"

# System Tray Icon & Context Menu
$tray = New-Object System.Windows.Forms.NotifyIcon
$tray.Icon = [System.Drawing.SystemIcons]::Application
$tray.Text = "Mudron Agent - $($cfg.shopName)"
$tray.Visible = $true

$menu = New-Object System.Windows.Forms.ContextMenuStrip
$itemDash = $menu.Items.Add('Open Mudron Dashboard')
$itemDash.Add_Click({ Start-Process "$($cfg.serverUrl)/?mode=mudron" })
$itemExit = $menu.Items.Add('Exit Agent')
$script:running = $true
$itemExit.Add_Click({
  $script:running = $false
  $tray.Visible = $false
  $tray.Dispose()
  [System.Windows.Forms.Application]::Exit()
})
$tray.ContextMenuStrip = $menu
$tray.ShowBalloonTip(3000, 'Mudron Print Agent Active', "Listening for print orders for $($cfg.shopName)...", 'Info')

$headers = @{ 'x-device-id' = $cfg.deviceId; 'x-device-token' = $cfg.deviceToken }
$lastHeartbeat = [DateTime]::MinValue

$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = 3000
$timer.Add_Tick({
  if (-not $script:running) { return }
  $now = Get-Date
  if (($now - $lastHeartbeat).TotalSeconds -ge 6) {
    $script:lastHeartbeat = $now
    try {
      $hb = @{
        deviceId = $cfg.deviceId
        agentVersion = '${AGENT_VERSION}'
        printers = (Get-InstalledPrinters)
      } | ConvertTo-Json -Depth 6
      Invoke-RestMethod -Uri "$($cfg.serverUrl)/api/mudron/agent/heartbeat" -Method Post -Headers $headers -ContentType 'application/json' -Body $hb | Out-Null
    } catch {}
  }

  try {
    $jobsResp = Invoke-RestMethod -Uri "$($cfg.serverUrl)/api/mudron/agent/jobs" -Method Get -Headers $headers
    foreach ($job in $jobsResp.jobs) {
      $ext = [System.IO.Path]::GetExtension($job.fileName)
      if (-not $ext) { $ext = '.pdf' }
      $localPath = Join-Path $TempDir "$($job.id)$ext"
      try {
        Invoke-WebRequest -Uri "$($cfg.serverUrl)/api/mudron/agent/jobs/$($job.id)/file" -Headers $headers -OutFile $localPath -UseBasicParsing
        $targetPrinter = $job.assignedPrinterName
        if (-not $targetPrinter) {
          $first = Get-InstalledPrinters | Select-Object -First 1
          $targetPrinter = $first.name
        }
        if ($targetPrinter) {
          Send-FileToPrinter -filePath $localPath -mimeType $job.mimeType -printerName $targetPrinter -copies $job.copies
        }
        Invoke-RestMethod -Uri "$($cfg.serverUrl)/api/mudron/agent/jobs/$($job.id)/complete" -Method Post -Headers $headers -ContentType 'application/json' -Body (@{ ok = $true; printerName = $targetPrinter } | ConvertTo-Json) | Out-Null
        $tray.ShowBalloonTip(2500, "Printed Token #$($job.tokenNumber)", "$($job.fileName) -> $targetPrinter", 'Info')
      } catch {
        Invoke-RestMethod -Uri "$($cfg.serverUrl)/api/mudron/agent/jobs/$($job.id)/complete" -Method Post -Headers $headers -ContentType 'application/json' -Body (@{ ok = $false; error = "$_" } | ConvertTo-Json) | Out-Null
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

function buildSetupGuideBn(serverUrl: string): string {
  return `====================================================================
NextStudio মুদ্রণ (Mudron) প্রিন্ট এজেন্ট ${AGENT_VERSION} - সেটআপ গাইড
====================================================================

আপনার সার্ভার ঠিকানা: ${serverUrl}

ধাপ ১: কম্পিউটারে এজেন্ট ফাইল এক্সট্র্যাক্ট করুন
- এই ZIP ফাইলটি আপনার ডেস্কটপে বা C:\\NextStudioMudron ফোল্ডারে Extract করুন।

ধাপ ২: ৬ সংখ্যার পেয়ারিং কোড নিন
- NextStudio-এর "মুদ্রণ" -> "ডিভাইস" পেজে যান।
- "+ কম্পিউটার যুক্ত করুন" বাটনে ক্লিক করে ৬ সংখ্যার পেয়ারিং কোড কপি করুন।

ধাপ ৩: এজেন্ট চালু করুন (টাস্কবার ট্রে-তে চলবে)
- Start-Mudron-Agent.bat ফাইলে ডাবল-ক্লিক করুন।
- Server URL আগে থেকেই বসানো থাকবে। ৬ সংখ্যার কোড দিয়ে "Connect Agent" চাপুন।
- যুক্ত হলে "Connected!" পপআপ আসবে এবং আপনার Canon G2010 series সহ
  উইন্ডোজে ইনস্টল থাকা সব প্রিন্টার নিজে থেকেই ডিভাইস পেজে চলে আসবে!

ধাপ ৪: উইন্ডোজ চালুর সাথে সাথে অটো-স্টার্ট (ঐচ্ছিক)
- Install-AutoStart.bat ফাইলে ডাবল-ক্লিক করলে প্রতিবার কম্পিউটার অন করলে
  এজেন্টটি নিজে থেকেই টাস্কবারের কোণে (System Tray) চালু থাকবে।

Canon G2010 series / যেকোনো প্রিন্টার টিপস:
- Canon G2010 USB দিয়ে যুক্ত করে Windows Printers & Scanners এ "Ready" রাখুন।
- সাইলেন্ট PDF প্রিন্টিংয়ের জন্য SumatraPDF (ফ্রি, ~7MB) ইনস্টল করে নিলে
  কোনো PDF পপআপ ছাড়াই সাথে সাথে প্রিন্ট হয়ে যাবে।
- প্রিন্ট শেষ হওয়ার পর গ্রাহকের ফাইল স্বয়ংক্রিয়ভাবে কম্পিউটার ও সার্ভার থেকে মুছে যায়।

(ঐচ্ছিক) নিজের নামে .EXE ফাইল বানাতে চাইলে Windows PowerShell (Admin) এ চালান:
  Install-Module ps2exe -Scope CurrentUser
  Invoke-ps2exe -inputFile .\\NextStudio-Mudron-Agent.ps1 -outputFile .\\NextStudioMudronAgent.exe -noConsole
`;
}

export function registerMudronRoutes(app: Express): void {
  // Allow cross-origin access so static deployments (e.g. Vercel) can connect to a hosted print server
  app.use('/api/mudron', (req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-device-id, x-device-token');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Real-time SSE stream
  app.get('/api/mudron/events', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(`data: ${JSON.stringify({ type: 'connected', ts: Date.now() })}\n\n`);
    sseClients.add(res);

    const ping = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(ping);
        sseClients.delete(res);
      }
    }, 20_000);

    req.on('close', () => {
      clearInterval(ping);
      sseClients.delete(res);
    });
  });

  // Full shop dashboard state
  app.get('/api/mudron/state', (_req: Request, res: Response) => {
    res.json(getSnapshot());
  });

  // Public shop info for mobile QR upload page (no private email/keys)
  app.get('/api/mudron/public/shop/:slug', (_req: Request, res: Response) => {
    const s = store.shop;
    const onlinePrinters = store.devices
      .filter((d) => Date.now() - d.lastSeenAt < DEVICE_ONLINE_WINDOW_MS)
      .flatMap((d) => d.printers.filter((p) => p.enabled && p.status !== 'offline'));
    res.json({
      shopName: s.shopName,
      shopSlug: s.shopSlug,
      address: s.address,
      phone: s.phone,
      autoPrint: s.autoPrint,
      allowCash: s.allowCash,
      allowBkash: s.allowBkash,
      bkashNumber: s.bkashNumber,
      bkashType: s.bkashType,
      allowNagad: s.allowNagad,
      nagadNumber: s.nagadNumber,
      pricing: s.pricing,
      onlinePrinterCount: onlinePrinters.length,
    });
  });

  // Public order status endpoint for live mobile QR tracking
  app.get('/api/mudron/public/orders/:id', (req: Request, res: Response) => {
    const order = store.orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    res.json({
      order: {
        id: order.id,
        tokenNumber: order.tokenNumber,
        status: order.status,
        assignedPrinterName: order.assignedPrinterName || null,
        completedAt: order.completedAt || null,
      },
    });
  });

  // Update shop settings, pricing, payment methods, auto-print
  app.patch('/api/mudron/settings', (req: Request, res: Response) => {
    const body = (req.body || {}) as Partial<MudronShopSettings>;
    const prev = store.shop;
    const nextPricing = body.pricing
      ? {
          bwSingle: Math.max(0, Number(body.pricing.bwSingle ?? prev.pricing.bwSingle)),
          bwDouble: Math.max(0, Number(body.pricing.bwDouble ?? prev.pricing.bwDouble)),
          colorSingle: Math.max(0, Number(body.pricing.colorSingle ?? prev.pricing.colorSingle)),
          colorDouble: Math.max(0, Number(body.pricing.colorDouble ?? prev.pricing.colorDouble)),
          legalMultiplier: Math.max(
            0.5,
            Number(body.pricing.legalMultiplier ?? prev.pricing.legalMultiplier)
          ),
          a3Multiplier: Math.max(0.5, Number(body.pricing.a3Multiplier ?? prev.pricing.a3Multiplier)),
          photoPrintPrice: Math.max(
            0,
            Number(body.pricing.photoPrintPrice ?? prev.pricing.photoPrintPrice)
          ),
        }
      : prev.pricing;

    store.shop = {
      ...prev,
      ...(typeof body.shopName === 'string' && body.shopName.trim()
        ? { shopName: body.shopName.trim().slice(0, 80) }
        : {}),
      ...(typeof body.shopSlug === 'string' && body.shopSlug.trim()
        ? { shopSlug: sanitizeSlug(body.shopSlug) }
        : {}),
      ...(typeof body.address === 'string' ? { address: body.address.trim().slice(0, 220) } : {}),
      ...(typeof body.phone === 'string' ? { phone: body.phone.trim().slice(0, 32) } : {}),
      ...(typeof body.email === 'string' ? { email: body.email.trim().slice(0, 120) } : {}),
      ...(typeof body.autoPrint === 'boolean' ? { autoPrint: body.autoPrint } : {}),
      ...(typeof body.autoDeleteAfterPrint === 'boolean'
        ? { autoDeleteAfterPrint: body.autoDeleteAfterPrint }
        : {}),
      ...(typeof body.soundEnabled === 'boolean' ? { soundEnabled: body.soundEnabled } : {}),
      ...(typeof body.allowCash === 'boolean' ? { allowCash: body.allowCash } : {}),
      ...(typeof body.allowBkash === 'boolean' ? { allowBkash: body.allowBkash } : {}),
      ...(typeof body.bkashNumber === 'string'
        ? { bkashNumber: body.bkashNumber.trim().slice(0, 32) }
        : {}),
      ...(body.bkashType === 'personal' || body.bkashType === 'merchant'
        ? { bkashType: body.bkashType }
        : {}),
      ...(typeof body.allowNagad === 'boolean' ? { allowNagad: body.allowNagad } : {}),
      ...(typeof body.nagadNumber === 'string'
        ? { nagadNumber: body.nagadNumber.trim().slice(0, 32) }
        : {}),
      ...(typeof body.dismissedAutoPrintBanner === 'boolean'
        ? { dismissedAutoPrintBanner: body.dismissedAutoPrintBanner }
        : {}),
      pricing: nextPricing,
    };

    saveStore();
    broadcastEvent('settings-updated', { shop: store.shop });
    res.json({ shop: store.shop });
  });

  // Create new Print Order (from Mobile QR Scan or Counter Upload)
  app.post('/api/mudron/orders', handleMudronUpload, (req: Request, res: Response) => {
    try {
      const file = req.file;
      let storedFilePath: string | undefined;
      let fileName = String(req.body?.fileName || 'document.pdf').slice(0, 120);
      let mimeType = String(req.body?.mimeType || 'application/pdf');
      let fileSizeBytes = 0;

      if (file) {
        storedFilePath = file.path;
        fileName = (file.originalname || fileName).slice(0, 120);
        mimeType = file.mimetype || mimeType;
        fileSizeBytes = file.size || 0;
      } else if (typeof req.body?.dataUrl === 'string' && req.body.dataUrl.startsWith('data:')) {
        const raw = req.body.dataUrl as string;
        const comma = raw.indexOf(',');
        if (comma > 0) {
          const meta = raw.slice(5, comma);
          mimeType = meta.split(';')[0] || 'application/octet-stream';
          const ext = mimeType.includes('pdf')
            ? '.pdf'
            : mimeType.includes('png')
            ? '.png'
            : mimeType.includes('webp')
            ? '.webp'
            : '.jpg';
          const buf = Buffer.from(raw.slice(comma + 1), 'base64');
          ensureDirs();
          const outPath = path.join(
            UPLOAD_DIR,
            `job-${Date.now()}-${crypto.randomBytes(5).toString('hex')}${ext}`
          );
          fs.writeFileSync(outPath, buf);
          storedFilePath = outPath;
          fileSizeBytes = buf.length;
        }
      }

      if (!storedFilePath) {
        res.status(400).json({ error: 'অনুগ্রহ করে একটি PDF বা ছবি ফাইল আপলোড করুন।' });
        return;
      }

      const paperSize = normalizePaperSize(req.body?.paperSize);
      const colorMode: MudronColorMode = req.body?.colorMode === 'color' ? 'color' : 'bw';
      const sideMode: MudronSideMode = req.body?.sideMode === 'double' ? 'double' : 'single';
      const pageCount = Math.max(1, Math.min(500, Number(req.body?.pageCount) || 1));
      const copies = Math.max(1, Math.min(100, Number(req.body?.copies) || 1));
      const paymentMethod: MudronPaymentMethod =
        req.body?.paymentMethod === 'bkash' || req.body?.paymentMethod === 'nagad'
          ? req.body.paymentMethod
          : 'cash';
      const source: 'qr' | 'counter' = req.body?.source === 'counter' ? 'counter' : 'qr';
      const trxId = typeof req.body?.trxId === 'string' ? req.body.trxId.trim().slice(0, 40) : '';

      const { unitPrice, totalPrice } = computeOrderPrice({
        pageCount,
        copies,
        paperSize,
        colorMode,
        sideMode,
      });

      const match = findMatchingEnabledPrinter(colorMode, paperSize);
      const shouldAutoQueue = store.shop.autoPrint && Boolean(match);
      const order: StoredOrder = {
        id: `ord-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        tokenNumber: store.nextTokenNumber++,
        createdAt: Date.now(),
        fileName,
        mimeType,
        fileSizeBytes,
        fileDeleted: false,
        pageCount,
        copies,
        paperSize,
        colorMode,
        sideMode,
        unitPrice,
        totalPrice,
        paymentMethod,
        paymentStatus: paymentMethod === 'cash' && !req.body?.markPaid ? 'due' : 'paid',
        trxId: trxId || undefined,
        customerName:
          typeof req.body?.customerName === 'string'
            ? req.body.customerName.trim().slice(0, 60) || undefined
            : undefined,
        customerPhone:
          typeof req.body?.customerPhone === 'string'
            ? req.body.customerPhone.trim().slice(0, 24) || undefined
            : undefined,
        notes:
          typeof req.body?.notes === 'string'
            ? req.body.notes.trim().slice(0, 200) || undefined
            : undefined,
        status: shouldAutoQueue ? 'printing' : 'pending',
        source,
        assignedDeviceId: match?.device.id,
        assignedPrinterName: match?.printer.name,
        storedFilePath,
      };

      store.orders.unshift(order);
      saveStore();
      const safeOrder = sanitizeOrderForClient(order);
      broadcastEvent('order-created', safeOrder);
      res.status(201).json({ order: safeOrder });
    } catch (err) {
      console.error('[mudron] Order create error:', err);
      res.status(500).json({ error: 'অর্ডার তৈরি করতে সমস্যা হয়েছে।' });
    }
  });

  // Stream uploaded file for preview or direct browser print
  app.get('/api/mudron/orders/:id/file', (req: Request, res: Response) => {
    const order = store.orders.find((o) => o.id === req.params.id);
    if (!order || !order.storedFilePath || !fs.existsSync(order.storedFilePath)) {
      res.status(404).json({ error: 'ফাইলটি প্রিন্ট শেষে নিরাপত্তা স্বার্থে মুছে ফেলা হয়েছে।' });
      return;
    }
    res.setHeader('Content-Type', order.mimeType || 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${order.fileName.replace(/["\r\n]/g, '')}"`
    );
    fs.createReadStream(order.storedFilePath).pipe(res);
  });

  // Update order status (approve/print, complete, cancel, mark paid)
  app.patch('/api/mudron/orders/:id', (req: Request, res: Response) => {
    const order = store.orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'অর্ডারটি পাওয়া যায়নি।' });
      return;
    }
    const { status, paymentStatus, assignedPrinterName, assignedDeviceId } = (req.body || {}) as {
      status?: MudronOrderStatus;
      paymentStatus?: 'paid' | 'due';
      assignedPrinterName?: string;
      assignedDeviceId?: string;
    };

    if (paymentStatus === 'paid' || paymentStatus === 'due') {
      order.paymentStatus = paymentStatus;
    }
    if (typeof assignedPrinterName === 'string') {
      order.assignedPrinterName = assignedPrinterName;
    }
    if (typeof assignedDeviceId === 'string') {
      order.assignedDeviceId = assignedDeviceId;
    }
    if (status === 'pending' || status === 'printing' || status === 'completed' || status === 'cancelled') {
      order.status = status;
      if (status === 'printing' && !order.assignedDeviceId) {
        const match = findMatchingEnabledPrinter(order.colorMode, order.paperSize);
        if (match) {
          order.assignedDeviceId = match.device.id;
          order.assignedPrinterName = match.printer.name;
        }
      }
      if (status === 'completed') {
        order.completedAt = Date.now();
        if (store.shop.autoDeleteAfterPrint && order.storedFilePath) {
          if (safeRemoveFile(order.storedFilePath)) {
            order.fileDeleted = true;
            order.storedFilePath = undefined;
          }
        }
      }
      if (status === 'cancelled' && order.storedFilePath) {
        if (safeRemoveFile(order.storedFilePath)) {
          order.fileDeleted = true;
          order.storedFilePath = undefined;
        }
      }
    }

    saveStore();
    const safeOrder = sanitizeOrderForClient(order);
    broadcastEvent('order-updated', safeOrder);
    res.json({ order: safeOrder });
  });

  // Delete order permanently
  app.delete('/api/mudron/orders/:id', (req: Request, res: Response) => {
    const idx = store.orders.findIndex((o) => o.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }
    const [removed] = store.orders.splice(idx, 1);
    safeRemoveFile(removed.storedFilePath);
    saveStore();
    broadcastEvent('order-deleted', { id: removed.id });
    res.json({ ok: true });
  });

  // Create (or reuse active) 6-digit Pairing Code for connecting a PC Windows Print Agent
  app.post('/api/mudron/pairing/create', (req: Request, res: Response) => {
    const now = Date.now();
    const forceNew = Boolean(req.body && (req.body as { forceNew?: boolean }).forceNew === true);
    if (
      !forceNew &&
      store.activePairing &&
      !store.activePairing.used &&
      store.activePairing.expiresAt > now + 60_000
    ) {
      res.json({ pairing: store.activePairing });
      return;
    }
    const code = String(Math.floor(100000 + Math.random() * 900000));
    store.activePairing = {
      code,
      createdAt: now,
      expiresAt: now + 24 * 60 * 60 * 1000, // 24h validity
      used: false,
    };
    saveStore();
    broadcastEvent('pairing-created', store.activePairing);
    res.json({ pairing: store.activePairing });
  });

  // Agent Pair Endpoint
  app.post('/api/mudron/agent/pair', (req: Request, res: Response) => {
    const { code, deviceName, platform, agentVersion, printers } = (req.body || {}) as {
      code?: string;
      deviceName?: string;
      platform?: string;
      agentVersion?: string;
      printers?: unknown;
    };

    const pairing = store.activePairing;
    if (!pairing || pairing.used || pairing.expiresAt <= Date.now()) {
      res.status(400).json({ error: 'পেয়ারিং কোডের মেয়াদ শেষ হয়েছে। ড্যাশবোর্ড থেকে নতুন কোড নিন।' });
      return;
    }
    if (String(code || '').trim() !== pairing.code) {
      res.status(400).json({ error: 'পেয়ারিং কোড সঠিক নয়।' });
      return;
    }

    const deviceId = `dev-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const deviceToken = crypto.randomBytes(24).toString('hex');
    const normalizedPrinters = normalizeIncomingPrinters(printers);
    const device: StoredDevice = {
      id: deviceId,
      name:
        typeof deviceName === 'string' && deviceName.trim()
          ? deviceName.trim().slice(0, 60)
          : `PC-${deviceId.slice(-4).toUpperCase()}`,
      platform: typeof platform === 'string' ? platform.slice(0, 40) : 'Windows',
      agentVersion: typeof agentVersion === 'string' ? agentVersion.slice(0, 20) : AGENT_VERSION,
      online: true,
      lastSeenAt: Date.now(),
      deviceToken,
      printers: normalizedPrinters,
    };

    store.devices.push(device);
    pairing.used = true;
    saveStore();
    broadcastEvent('device-updated', sanitizeDeviceForClient(device));

    res.json({
      deviceId,
      deviceToken,
      shopName: store.shop.shopName,
      shopSlug: store.shop.shopSlug,
    });
  });

  // Agent Heartbeat (updates online state + refreshes printers list)
  app.post('/api/mudron/agent/heartbeat', (req: Request, res: Response) => {
    const headerId = String(req.headers['x-device-id'] || req.body?.deviceId || '');
    const headerToken = String(req.headers['x-device-token'] || '');
    const device = store.devices.find((d) => d.id === headerId);
    if (!device || (device.deviceToken && device.deviceToken !== headerToken)) {
      res.status(401).json({ error: 'Invalid device credentials' });
      return;
    }

    device.lastSeenAt = Date.now();
    device.online = true;
    if (typeof req.body?.agentVersion === 'string') {
      device.agentVersion = req.body.agentVersion.slice(0, 20);
    }
    if (Array.isArray(req.body?.printers)) {
      const incoming = normalizeIncomingPrinters(req.body.printers);
      const prevMap = new Map(device.printers.map((p) => [p.id, p]));
      device.printers = incoming.map((p) => {
        const old = prevMap.get(p.id);
        return old ? { ...p, enabled: old.enabled, type: old.type, name: p.name } : p;
      });
    }
    saveStore();
    broadcastEvent('device-updated', sanitizeDeviceForClient(device));
    res.json({ ok: true, autoPrint: store.shop.autoPrint });
  });

  // Agent Poll Jobs
  app.get('/api/mudron/agent/jobs', (req: Request, res: Response) => {
    const headerId = String(req.headers['x-device-id'] || '');
    const headerToken = String(req.headers['x-device-token'] || '');
    const device = store.devices.find((d) => d.id === headerId);
    if (!device || (device.deviceToken && device.deviceToken !== headerToken)) {
      res.status(401).json({ error: 'Invalid device credentials' });
      return;
    }

    const enabledIds = new Set(device.printers.filter((p) => p.enabled).map((p) => p.name));
    const jobs = store.orders
      .filter(
        (o) =>
          o.status === 'printing' &&
          !o.fileDeleted &&
          o.storedFilePath &&
          (o.assignedDeviceId === device.id ||
            (!o.assignedDeviceId && enabledIds.size > 0) ||
            (o.assignedPrinterName && enabledIds.has(o.assignedPrinterName)))
      )
      .map(sanitizeOrderForClient);

    res.json({ jobs });
  });

  // Agent Download Job File
  app.get('/api/mudron/agent/jobs/:id/file', (req: Request, res: Response) => {
    const headerId = String(req.headers['x-device-id'] || '');
    const headerToken = String(req.headers['x-device-token'] || '');
    const device = store.devices.find((d) => d.id === headerId);
    if (!device || (device.deviceToken && device.deviceToken !== headerToken)) {
      res.status(401).json({ error: 'Invalid device credentials' });
      return;
    }

    const order = store.orders.find((o) => o.id === req.params.id);
    if (!order || !order.storedFilePath || !fs.existsSync(order.storedFilePath)) {
      res.status(404).json({ error: 'Job file missing' });
      return;
    }
    res.setHeader('Content-Type', order.mimeType || 'application/octet-stream');
    fs.createReadStream(order.storedFilePath).pipe(res);
  });

  // Agent Complete Job -> Auto-deletes file from server!
  app.post('/api/mudron/agent/jobs/:id/complete', (req: Request, res: Response) => {
    const headerId = String(req.headers['x-device-id'] || '');
    const headerToken = String(req.headers['x-device-token'] || '');
    const device = store.devices.find((d) => d.id === headerId);
    if (!device || (device.deviceToken && device.deviceToken !== headerToken)) {
      res.status(401).json({ error: 'Invalid device credentials' });
      return;
    }

    const order = store.orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found' });
      return;
    }

    const ok = req.body?.ok !== false;
    if (ok) {
      order.status = 'completed';
      order.completedAt = Date.now();
      if (typeof req.body?.printerName === 'string') {
        order.assignedPrinterName = req.body.printerName;
      }
      if (store.shop.autoDeleteAfterPrint && order.storedFilePath) {
        if (safeRemoveFile(order.storedFilePath)) {
          order.fileDeleted = true;
          order.storedFilePath = undefined;
        }
      }
    } else {
      order.status = 'pending';
      order.notes = typeof req.body?.error === 'string' ? req.body.error.slice(0, 200) : 'Print failed';
    }

    saveStore();
    broadcastEvent('order-updated', sanitizeOrderForClient(order));
    res.json({ ok: true });
  });

  // Toggle or update printer settings on a device
  app.patch('/api/mudron/devices/:deviceId/printers/:printerId', (req: Request, res: Response) => {
    const device = store.devices.find((d) => d.id === req.params.deviceId);
    if (!device) {
      res.status(404).json({ error: 'Device not found' });
      return;
    }
    const printer = device.printers.find((p) => p.id === req.params.printerId);
    if (!printer) {
      res.status(404).json({ error: 'Printer not found' });
      return;
    }

    if (typeof req.body?.enabled === 'boolean') printer.enabled = req.body.enabled;
    if (req.body?.type === 'color' || req.body?.type === 'bw' || req.body?.type === 'both') {
      printer.type = req.body.type;
    }
    if (typeof req.body?.name === 'string' && req.body.name.trim()) {
      printer.name = req.body.name.trim().slice(0, 80);
    }

    saveStore();
    broadcastEvent('device-updated', sanitizeDeviceForClient(device));
    res.json({ device: sanitizeDeviceForClient(device) });
  });

  // Delete device
  app.delete('/api/mudron/devices/:deviceId', (req: Request, res: Response) => {
    const idx = store.devices.findIndex((d) => d.id === req.params.deviceId);
    if (idx === -1) {
      res.status(404).json({ error: 'Device not found' });
      return;
    }
    const [removed] = store.devices.splice(idx, 1);
    saveStore();
    broadcastEvent('device-deleted', { id: removed.id });
    res.json({ ok: true });
  });

  // Download real standalone Windows EXE if prebuilt, else single-click zero-ZIP EXE installer (.cmd)
  app.get('/api/mudron/agent/download', async (req: Request, res: Response) => {
    try {
      const prebuiltExePath = path.resolve(process.cwd(), 'public', 'downloads', 'Mudron-Agent-Setup.exe');
      if (fs.existsSync(prebuiltExePath)) {
        res.setHeader('Content-Type', 'application/vnd.microsoft.portable-executable');
        res.setHeader('Content-Disposition', 'attachment; filename="Mudron-Agent-Setup.exe"');
        res.send(fs.readFileSync(prebuiltExePath));
        return;
      }

      const serverUrl = getServerOrigin(req);
      const pairingCode =
        store.activePairing && !store.activePairing.used && store.activePairing.expiresAt > Date.now()
          ? store.activePairing.code
          : '';

      const cmdContent = buildMudronSetupCmd({
        serverUrl,
        shopName: store.shop.shopName,
        pairingCode,
      });
      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Disposition', 'attachment; filename="Mudron-Agent-Setup.cmd"');
      res.send(Buffer.from(cmdContent, 'utf-8'));
    } catch (err) {
      console.error('[mudron] Agent installer generation error:', err);
      res.status(500).json({ error: 'Failed to generate Print Agent installer.' });
    }
  });
}
