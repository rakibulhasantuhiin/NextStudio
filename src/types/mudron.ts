export type MudronPaperSize = 'A4' | 'Legal' | 'A3';
export type MudronColorMode = 'bw' | 'color';
export type MudronSideMode = 'single' | 'double';
export type MudronPaymentMethod = 'cash' | 'bkash' | 'nagad';
export type MudronOrderStatus = 'pending' | 'printing' | 'completed' | 'cancelled';

export interface MudronPricingConfig {
  bwSingle: number;
  bwDouble: number;
  colorSingle: number;
  colorDouble: number;
  legalMultiplier: number;
  a3Multiplier: number;
  photoPrintPrice: number;
}

export interface MudronShopSettings {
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
  pricing: MudronPricingConfig;
  referralCode: string;
  deviceLimit: number;
  monthlyFeePerDevice: number;
  subscriptionExpiresAt: string;
  dismissedAutoPrintBanner?: boolean;
}

export interface MudronPrinterInfo {
  id: string;
  name: string;
  status: 'ready' | 'busy' | 'offline';
  type: 'color' | 'bw' | 'both';
  paperSizes: MudronPaperSize[];
  duplexSizes: MudronPaperSize[];
  enabled: boolean;
  isDefault?: boolean;
}

export interface MudronDevice {
  id: string;
  name: string;
  agentVersion: string;
  online: boolean;
  lastSeenAt: number;
  tokenHash?: string;
  platform: string;
  printers: MudronPrinterInfo[];
}

export interface MudronPrintOrder {
  id: string;
  tokenNumber: number;
  createdAt: number;
  completedAt?: number;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  fileDeleted: boolean;
  pageCount: number;
  copies: number;
  paperSize: MudronPaperSize;
  colorMode: MudronColorMode;
  sideMode: MudronSideMode;
  unitPrice: number;
  totalPrice: number;
  paymentMethod: MudronPaymentMethod;
  paymentStatus: 'paid' | 'due';
  trxId?: string;
  customerName?: string;
  customerPhone?: string;
  status: MudronOrderStatus;
  source: 'qr' | 'counter';
  assignedPrinterName?: string;
  assignedDeviceId?: string;
  notes?: string;
  retryCount?: number;
  nextRetryAt?: number;
  autoPaused?: boolean;
}

export interface MudronPairingSession {
  code: string;
  createdAt: number;
  expiresAt: number;
  used: boolean;
}

export interface MudronDashboardSnapshot {
  shop: MudronShopSettings;
  orders: MudronPrintOrder[];
  devices: MudronDevice[];
  activePairing: MudronPairingSession | null;
  agentVersion: string;
  serverTime: number;
}
