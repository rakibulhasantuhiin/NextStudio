import {
  MudronColorMode,
  MudronPaperSize,
  MudronPricingConfig,
  MudronSideMode,
} from '../types/mudron';

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function toBnNumber(value: number | string): string {
  return String(value).replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

export function formatCurrency(amount: number, lang: 'bn' | 'en'): string {
  const rounded = Math.round(amount);
  return lang === 'bn' ? `৳${toBnNumber(rounded)}` : `৳${rounded}`;
}

export function formatDateTimeShort(ts: number, lang: 'bn' | 'en'): string {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDateOnly(isoOrTs: string | number, lang: 'bn' | 'en'): string {
  const d = new Date(isoOrTs);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function calculateMudronPrice(
  pricing: MudronPricingConfig,
  opts: {
    pageCount: number;
    copies: number;
    paperSize: MudronPaperSize;
    colorMode: MudronColorMode;
    sideMode: MudronSideMode;
  }
): { unitPrice: number; sheets: number; totalPrice: number } {
  const base =
    opts.colorMode === 'color'
      ? opts.sideMode === 'double'
        ? pricing.colorDouble
        : pricing.colorSingle
      : opts.sideMode === 'double'
      ? pricing.bwDouble
      : pricing.bwSingle;

  const mult =
    opts.paperSize === 'A3'
      ? pricing.a3Multiplier
      : opts.paperSize === 'Legal'
      ? pricing.legalMultiplier
      : 1;

  const unitPrice = Math.max(1, Math.round(base * mult));
  const sheets =
    opts.sideMode === 'double'
      ? Math.max(1, Math.ceil(opts.pageCount / 2))
      : Math.max(1, opts.pageCount);
  const totalPrice = Math.max(1, unitPrice * sheets * Math.max(1, opts.copies));
  return { unitPrice, sheets, totalPrice };
}

/**
 * Plays a pleasant two-tone "টুং" shop counter chime using Web Audio API
 * whenever a new QR print order arrives (zero external MP3 assets needed).
 */
export function playMudronOrderChime(): void {
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [
      { freq: 880, start: 0, dur: 0.22 },
      { freq: 1174.66, start: 0.14, dur: 0.34 },
    ];
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, now + n.start);
      gain.gain.setValueAtTime(0.001, now + n.start);
      gain.gain.exponentialRampToValueAtTime(0.18, now + n.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.start + n.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.start);
      osc.stop(now + n.start + n.dur + 0.03);
    }
    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 900);
  } catch {
    // ignore autoplay restriction
  }
}

export function buildCustomerUploadUrl(shopSlug: string): string {
  if (typeof window === 'undefined') return '';
  let base = `${window.location.origin}/?mudron_shop=${encodeURIComponent(shopSlug)}`;
  try {
    const customServer = localStorage.getItem('nextstudio_mudron_server_url_v1')?.trim();
    if (customServer) {
      base += `&server=${encodeURIComponent(customServer.replace(/\/+$/, ''))}`;
    }
  } catch {
    // ignore storage access issues
  }
  return base;
}

export function isSameDay(tsA: number, tsB: number): boolean {
  const a = new Date(tsA);
  const b = new Date(tsB);
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}
