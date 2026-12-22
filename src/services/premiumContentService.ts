import {
  PREMIUM_DOWNLOAD_PAGE_SIZE,
  computeDownloadPercent,
  estimateEntriesSizeBytes,
  evaluateWifiOnlyDownload,
  normalizePremiumRow,
  type NetworkConnectionLike,
  type PremiumContentRow,
} from '../config/premiumContent';
import {isSupabaseConfigured, supabase} from '../lib/supabase';
import {savePremiumEntries} from './premiumContentStore';

export interface PremiumDownloadProgress {
  loadedRows: number;
  totalRows: number;
  percent: number;
  sizeBytes: number;
}

export interface PremiumDownloadResult {
  ok: boolean;
  rowCount: number;
  sizeBytes: number;
  wifiBlocked?: boolean;
  error?: string;
}

function getBrowserConnection(): NetworkConnectionLike | null {
  if (typeof navigator === 'undefined') {
    return null;
  }
  const nav = navigator as Navigator & {
    connection?: NetworkConnectionLike;
    mozConnection?: NetworkConnectionLike;
    webkitConnection?: NetworkConnectionLike;
  };
  return nav.connection ?? nav.mozConnection ?? nav.webkitConnection ?? null;
}

/**
 * Télécharge les questions Plus uniquement via un SELECT authentifié sur
 * `public.content_premium` (la policy RLS décide de l'accès), puis les stocke
 * dans IndexedDB pour l'usage hors ligne.
 */
export async function downloadPremiumContentFromServer(options: {
  updateMode: 'auto' | 'wifi';
  online: boolean;
  allowMobileOverride?: boolean;
  onProgress?: (progress: PremiumDownloadProgress) => void;
}): Promise<PremiumDownloadResult> {
  const networkCheck = evaluateWifiOnlyDownload({
    updateMode: options.updateMode,
    online: options.online,
    connection: getBrowserConnection(),
    allowMobileOverride: options.allowMobileOverride,
  });

  if (!networkCheck.allowed) {
    return {
      ok: false,
      rowCount: 0,
      sizeBytes: 0,
      wifiBlocked: networkCheck.reason === 'wifi_only_cellular',
      error: networkCheck.message,
    };
  }

  if (!isSupabaseConfigured || !supabase) {
    return {
      ok: false,
      rowCount: 0,
      sizeBytes: 0,
      error: 'Service en ligne non configuré sur cette version.',
    };
  }

  try {
    const {data: sessionData} = await supabase.auth.getSession();
    if (!sessionData?.session?.user) {
      return {
        ok: false,
        rowCount: 0,
        sizeBytes: 0,
        error: 'Connecte-toi à ton compte pour télécharger le contenu Lumo Plus.',
      };
    }

    const collected: Array<Record<string, unknown>> = [];
    let from = 0;
    let totalRows = 0;
    let maxVersion = 1;
    let hasMore = true;

    while (hasMore) {
      const to = from + PREMIUM_DOWNLOAD_PAGE_SIZE - 1;
      const {data, error, count} = await supabase
        .from('content_premium')
        .select('id, track, axis, module, type, field, theme, status, payload, is_active, version', {
          count: from === 0 ? 'exact' : undefined,
        })
        .eq('is_active', true)
        .order('id', {ascending: true})
        .range(from, to);

      if (error) {
        return {
          ok: false,
          rowCount: collected.length,
          sizeBytes: 0,
          error: 'Impossible de récupérer le contenu Lumo Plus. Vérifie ta connexion.',
        };
      }

      if (from === 0 && typeof count === 'number' && count >= 0) {
        totalRows = count;
      }

      const rows = (Array.isArray(data) ? data : []) as PremiumContentRow[];
      if (rows.length === 0) {
        hasMore = false;
        break;
      }

      for (const row of rows) {
        const normalized = normalizePremiumRow(row);
        if (normalized) {
          collected.push(normalized);
          const v = typeof normalized.version === 'number' ? normalized.version : 1;
          if (v > maxVersion) maxVersion = v;
        }
      }

      const effectiveTotal = totalRows > 0 ? totalRows : collected.length;
      const currentSize = estimateEntriesSizeBytes(collected);
      options.onProgress?.({
        loadedRows: collected.length,
        totalRows: effectiveTotal,
        percent: computeDownloadPercent(collected.length, effectiveTotal),
        sizeBytes: currentSize,
      });

      if (rows.length < PREMIUM_DOWNLOAD_PAGE_SIZE) {
        hasMore = false;
      } else {
        from += PREMIUM_DOWNLOAD_PAGE_SIZE;
      }
    }

    if (collected.length === 0) {
      return {
        ok: false,
        rowCount: 0,
        sizeBytes: 0,
        error:
          'Aucun contenu Lumo Plus disponible pour ce compte. Vérifie que ton abonnement est actif ou réessaie plus tard.',
      };
    }

    const finalSizeBytes = estimateEntriesSizeBytes(collected);
    const saveRes = await savePremiumEntries(collected, {
      downloadedAt: new Date().toISOString(),
      rowCount: collected.length,
      sizeBytes: finalSizeBytes,
      version: maxVersion,
    });

    if (!saveRes.ok) {
      return {
        ok: false,
        rowCount: collected.length,
        sizeBytes: finalSizeBytes,
        error: saveRes.error,
      };
    }

    options.onProgress?.({
      loadedRows: collected.length,
      totalRows: collected.length,
      percent: 100,
      sizeBytes: finalSizeBytes,
    });

    return {
      ok: true,
      rowCount: collected.length,
      sizeBytes: finalSizeBytes,
    };
  } catch {
    return {
      ok: false,
      rowCount: 0,
      sizeBytes: 0,
      error: 'Connexion interrompue pendant le téléchargement. Réessaie en Wi-Fi.',
    };
  }
}
