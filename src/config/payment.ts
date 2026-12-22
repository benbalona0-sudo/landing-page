import {APP_CONFIG} from './appConfig';

export const PAYMENT_REFRESH_INTERVAL_MS = 60_000;
const PLUS_DOWNLOAD_STORAGE_KEY = 'lumo.plus_downloaded.v1';

export interface PaymentStatusLike {
  status: 'en_attente' | 'confirmé' | 'rejeté';
  rejection_reason?: string | null;
  motif_rejet?: string | null;
  reason?: string | null;
}

export interface PaymentStatusDisplay {
  tone: 'warning' | 'success' | 'error';
  shortLabel: string;
  label: string;
  reason: string | null;
}

export function getPaymentReason(payment: PaymentStatusLike): string | null {
  const raw = payment.rejection_reason ?? payment.motif_rejet ?? payment.reason ?? null;
  if (typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function getPaymentStatusDisplay(
  payment: PaymentStatusLike,
): PaymentStatusDisplay {
  if (payment.status === 'confirmé') {
    return {
      tone: 'success',
      shortLabel: 'Confirmé',
      label: 'Paiement confirmé, Lumo Plus est activé',
      reason: null,
    };
  }
  if (payment.status === 'rejeté') {
    return {
      tone: 'error',
      shortLabel: 'Refusé',
      label: 'Paiement refusé',
      reason: getPaymentReason(payment),
    };
  }
  return {
    tone: 'warning',
    shortLabel: 'En attente',
    label: 'En attente de vérification',
    reason: null,
  };
}

export function isPlaceholderConfigValue(value: string | null | undefined): boolean {
  if (!value) {
    return true;
  }
  const trimmed = value.trim();
  return trimmed.length === 0 || /^\[.*\]$/.test(trimmed);
}

export function normalizeWhatsappNumber(rawNumber: string | null | undefined): string | null {
  if (isPlaceholderConfigValue(rawNumber)) {
    return null;
  }
  const digits = String(rawNumber).replace(/\D/g, '');
  return digits.length >= 8 ? digits : null;
}

export function isWhatsappConfigured(
  rawNumber: string | null | undefined = APP_CONFIG.payment.whatsappNumber,
): boolean {
  return normalizeWhatsappNumber(rawNumber) !== null;
}

export function buildWhatsappProofMessage(input: {
  planLabel: string;
  reference: string;
  firstName?: string | null;
}): string {
  const lines = [
    "Bonjour Lumo, j'ai envoyé une preuve de paiement.",
    `Offre : ${input.planLabel.trim()}`,
    `Référence : ${input.reference.trim()}`,
  ];
  const cleanFirstName = (input.firstName ?? '').trim();
  if (cleanFirstName.length > 0) {
    lines.push(`Prénom : ${cleanFirstName}`);
  }
  return lines.join('\n');
}

export function buildWhatsappProofUrl(input: {
  whatsappNumber?: string | null;
  planLabel: string;
  reference: string;
  firstName?: string | null;
}): string | null {
  const digits = normalizeWhatsappNumber(
    input.whatsappNumber ?? APP_CONFIG.payment.whatsappNumber,
  );
  if (!digits) {
    return null;
  }
  const message = buildWhatsappProofMessage({
    planLabel: input.planLabel,
    reference: input.reference,
    firstName: input.firstName,
  });
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function getSupportResponseTimeText(
  rawValue: string | null | undefined = APP_CONFIG.payment.supportResponseTime,
): string | null {
  if (isPlaceholderConfigValue(rawValue)) {
    return null;
  }
  return String(rawValue).trim();
}

export function formatDownloadSizeFr(bytes: number): string {
  const safeBytes = Math.max(0, Math.floor(bytes));
  if (safeBytes < 1024) {
    return `${safeBytes} o`;
  }
  if (safeBytes < 1024 * 1024) {
    return `${Math.round(safeBytes / 1024)} Ko`;
  }
  const mb = safeBytes / (1024 * 1024);
  return `${mb.toFixed(1).replace('.', ',')} Mo`;
}

export interface PlusDownloadMeta {
  downloaded: boolean;
  downloadedAt: string | null;
  sizeBytes: number;
}

export function readPlusContentDownloaded(): PlusDownloadMeta {
  if (typeof window === 'undefined') {
    return {downloaded: false, downloadedAt: null, sizeBytes: 0};
  }
  try {
    const raw = window.localStorage.getItem(PLUS_DOWNLOAD_STORAGE_KEY);
    if (!raw) {
      return {downloaded: false, downloadedAt: null, sizeBytes: 0};
    }
    const parsed = JSON.parse(raw) as Partial<PlusDownloadMeta>;
    return {
      downloaded: Boolean(parsed?.downloaded),
      downloadedAt: typeof parsed?.downloadedAt === 'string' ? parsed.downloadedAt : null,
      sizeBytes:
        typeof parsed?.sizeBytes === 'number' && Number.isFinite(parsed.sizeBytes)
          ? parsed.sizeBytes
          : 0,
    };
  } catch {
    return {downloaded: false, downloadedAt: null, sizeBytes: 0};
  }
}

export function markPlusContentDownloaded(sizeBytes: number): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    const next: PlusDownloadMeta = {
      downloaded: true,
      downloadedAt: new Date().toISOString(),
      sizeBytes,
    };
    window.localStorage.setItem(PLUS_DOWNLOAD_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors cleanly
  }
}

