export const PREMIUM_DOWNLOAD_PAGE_SIZE = 200;

export interface PremiumContentRow {
  id: string;
  track?: string | null;
  axis?: string | null;
  module: string;
  type?: string | null;
  field?: string | null;
  theme?: string | null;
  status?: string | null;
  payload: unknown;
  is_active?: boolean | null;
  version?: number | null;
}

export interface PremiumContentMeta {
  downloaded: boolean;
  downloadedAt: string | null;
  rowCount: number;
  sizeBytes: number;
  version: number;
}

export const EMPTY_PREMIUM_META: PremiumContentMeta = {
  downloaded: false,
  downloadedAt: null,
  rowCount: 0,
  sizeBytes: 0,
  version: 0,
};

export interface NetworkConnectionLike {
  type?: string;
  saveData?: boolean;
}

export function isCellularConnection(conn: NetworkConnectionLike | null | undefined): boolean {
  if (!conn) return false;
  if (conn.type === 'cellular' || conn.type === 'wimax') {
    return true;
  }
  return false;
}

export function evaluateWifiOnlyDownload(input: {
  updateMode: 'auto' | 'wifi';
  online: boolean;
  connection?: NetworkConnectionLike | null;
  allowMobileOverride?: boolean;
}): {
  allowed: boolean;
  requiresWifiAdvice: boolean;
  reason: 'offline' | 'wifi_only_cellular' | 'ok';
  message?: string;
} {
  if (!input.online) {
    return {
      allowed: false,
      requiresWifiAdvice: false,
      reason: 'offline',
      message: 'Connexion internet requise pour télécharger le contenu Lumo Plus.',
    };
  }

  const cellular = isCellularConnection(input.connection);
  if (input.updateMode === 'wifi' && cellular && !input.allowMobileOverride) {
    return {
      allowed: false,
      requiresWifiAdvice: true,
      reason: 'wifi_only_cellular',
      message:
        'Mode « Wi-Fi uniquement » actif. Connecte-toi en Wi-Fi ou désactive ce réglage dans Profil.',
    };
  }

  return {
    allowed: true,
    requiresWifiAdvice: input.updateMode === 'wifi' && !cellular,
    reason: 'ok',
  };
}

export function normalizePremiumRow(
  row: PremiumContentRow,
): Record<string, unknown> | null {
  if (!row || typeof row !== 'object') return null;
  if (typeof row.id !== 'string' || row.id.trim().length === 0) return null;
  if (!row.payload || typeof row.payload !== 'object' || Array.isArray(row.payload)) {
    return null;
  }

  const payload = row.payload as Record<string, unknown>;
  const trackRaw = String(row.track ?? payload.track ?? row.field ?? payload.field ?? 'informatique').trim();
  const fieldRaw = String(
    row.field ?? payload.field ?? (trackRaw === 'anglais-general' ? 'general' : trackRaw),
  ).trim();
  const axisRaw = String(row.axis ?? payload.axis ?? row.theme ?? payload.theme ?? '').trim();
  const themeRaw = String(row.theme ?? payload.theme ?? axisRaw).trim();
  const moduleRaw = String(row.module ?? payload.module ?? '').trim();
  const statusRaw = String(row.status ?? payload.status ?? 'validated').trim();
  const versionRaw =
    typeof row.version === 'number' && Number.isFinite(row.version)
      ? row.version
      : typeof payload.version === 'number' && Number.isFinite(payload.version)
        ? payload.version
        : 1;

  if (!moduleRaw || !axisRaw) {
    return null;
  }

  return {
    ...payload,
    id: row.id.trim(),
    track: trackRaw || 'informatique',
    field: fieldRaw === 'anglais-general' ? 'general' : fieldRaw || 'informatique',
    axis: axisRaw,
    theme: themeRaw || axisRaw,
    module: moduleRaw,
    type: String(row.type ?? payload.type ?? 'qcm').trim(),
    status: statusRaw || 'validated',
    version: versionRaw,
  };
}

export function estimateEntriesSizeBytes(entries: ReadonlyArray<unknown>): number {
  try {
    const serialized = JSON.stringify(entries);
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(serialized).byteLength;
    }
    return serialized.length;
  } catch {
    return 0;
  }
}

export function computeDownloadPercent(loaded: number, total: number): number {
  if (!Number.isFinite(total) || total <= 0) {
    return loaded > 0 ? 100 : 0;
  }
  const pct = Math.round((Math.max(0, loaded) / total) * 100);
  return Math.max(0, Math.min(100, pct));
}
