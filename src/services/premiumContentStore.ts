import {
  EMPTY_PREMIUM_META,
  type PremiumContentMeta,
} from '../config/premiumContent';

const DB_NAME = 'lumo_premium_v1';
const DB_VERSION = 1;
const STORE_ENTRIES = 'entries';
const STORE_META = 'meta';
const META_KEY = 'current';
const LEGACY_LOCALSTORAGE_KEY = 'lumo.plus_downloaded.v1';

let memoryMetaCache: PremiumContentMeta | null = null;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponible sur cet appareil.'));
      return;
    }
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_ENTRIES)) {
          db.createObjectStore(STORE_ENTRIES, {keyPath: 'id'});
        }
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () =>
        reject(request.error ?? new Error('Impossible d’ouvrir le stockage hors ligne.'));
    } catch (err) {
      reject(err);
    }
  });
}

function mirrorMetaFlag(meta: PremiumContentMeta): void {
  memoryMetaCache = meta;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      LEGACY_LOCALSTORAGE_KEY,
      JSON.stringify({
        downloaded: meta.downloaded,
        downloadedAt: meta.downloadedAt,
        sizeBytes: meta.sizeBytes,
        rowCount: meta.rowCount,
        version: meta.version,
      }),
    );
  } catch {
    // Ignore optional mirror errors cleanly.
  }
}

export async function savePremiumEntries(
  entries: ReadonlyArray<Record<string, unknown>>,
  meta: Omit<PremiumContentMeta, 'downloaded'>,
): Promise<{ok: boolean; error?: string}> {
  let db: IDBDatabase | null = null;
  try {
    db = await openDb();
    const savedMeta: PremiumContentMeta = {
      downloaded: entries.length > 0,
      downloadedAt: meta.downloadedAt,
      rowCount: meta.rowCount,
      sizeBytes: meta.sizeBytes,
      version: meta.version,
    };

    await new Promise<void>((resolve, reject) => {
      const tx = db!.transaction([STORE_ENTRIES, STORE_META], 'readwrite');
      const entriesStore = tx.objectStore(STORE_ENTRIES);
      const metaStore = tx.objectStore(STORE_META);

      entriesStore.clear();
      for (const entry of entries) {
        if (entry && typeof entry.id === 'string' && entry.id.trim()) {
          entriesStore.put(entry);
        }
      }
      metaStore.put(savedMeta, META_KEY);

      tx.oncomplete = () => resolve();
      tx.onerror = () =>
        reject(tx.error ?? new Error('Impossible d’enregistrer le contenu hors ligne.'));
      tx.onabort = () =>
        reject(tx.error ?? new Error('Stockage plein ou interrompu.'));
    });

    mirrorMetaFlag(savedMeta);
    return {ok: true};
  } catch (err) {
    const message =
      err instanceof Error && err.name === 'QuotaExceededError'
        ? 'Espace de stockage insuffisant sur ton téléphone pour enregistrer le contenu Plus.'
        : 'Impossible d’enregistrer le contenu Lumo Plus hors ligne. Réessaie.';
    return {ok: false, error: message};
  } finally {
    db?.close();
  }
}

export async function readAllPremiumEntries(): Promise<Array<Record<string, unknown>>> {
  let db: IDBDatabase | null = null;
  try {
    db = await openDb();
    return await new Promise<Array<Record<string, unknown>>>((resolve, reject) => {
      const tx = db!.transaction(STORE_ENTRIES, 'readonly');
      const req = tx.objectStore(STORE_ENTRIES).getAll();
      req.onsuccess = () => {
        const result = Array.isArray(req.result) ? req.result : [];
        resolve(result as Array<Record<string, unknown>>);
      };
      req.onerror = () => reject(req.error ?? new Error('Lecture IndexedDB impossible.'));
    });
  } catch {
    return [];
  } finally {
    db?.close();
  }
}

export async function readPremiumMeta(): Promise<PremiumContentMeta> {
  let db: IDBDatabase | null = null;
  try {
    db = await openDb();
    const meta = await new Promise<PremiumContentMeta>((resolve, reject) => {
      const tx = db!.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).get(META_KEY);
      req.onsuccess = () => {
        const val = req.result as Partial<PremiumContentMeta> | undefined;
        if (!val || !val.downloaded) {
          resolve(EMPTY_PREMIUM_META);
          return;
        }
        resolve({
          downloaded: true,
          downloadedAt: typeof val.downloadedAt === 'string' ? val.downloadedAt : null,
          rowCount: typeof val.rowCount === 'number' ? val.rowCount : 0,
          sizeBytes: typeof val.sizeBytes === 'number' ? val.sizeBytes : 0,
          version: typeof val.version === 'number' ? val.version : 0,
        });
      };
      req.onerror = () => reject(req.error ?? new Error('Lecture métadonnées impossible.'));
    });
    mirrorMetaFlag(meta);
    return meta;
  } catch {
    return memoryMetaCache ?? EMPTY_PREMIUM_META;
  } finally {
    db?.close();
  }
}

export async function clearPremiumEntries(): Promise<void> {
  let db: IDBDatabase | null = null;
  try {
    db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db!.transaction([STORE_ENTRIES, STORE_META], 'readwrite');
      tx.objectStore(STORE_ENTRIES).clear();
      tx.objectStore(STORE_META).delete(META_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch {
    // Silent cleanup failure should never block logout.
  } finally {
    db?.close();
    mirrorMetaFlag(EMPTY_PREMIUM_META);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(LEGACY_LOCALSTORAGE_KEY);
      } catch {
        // Ignore storage errors cleanly.
      }
    }
  }
}
