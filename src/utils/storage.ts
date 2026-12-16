import { AiEditedPhotoRecord, BgRemoverHistoryRecord, CustomStudioState, StudioState } from '../types';

const DB_NAME = 'NextStudioOfflineDB';
const DB_VERSION = 3;
const STORE_NAME = 'workspace';
const CUSTOM_STORE_NAME = 'custom_studio';
const CUSTOM_MEDIA_STORE = 'custom_media';
const AI_HISTORY_STORE = 'ai_photo_history';
const STATE_RECORD_KEY = 'current_project';
const CUSTOM_STATE_KEY = 'custom_studio_backup';
const AI_HISTORY_KEY = 'recent_edits';
const BG_REMOVER_HISTORY_KEY = 'bg_remover_history';

const STORAGE_KEY = 'nextstudio_saved_project_v3';
const LEGACY_STORAGE_KEY_V2 = 'photostudio_bd_saved_project_v2';
const LEGACY_STORAGE_KEY_V1 = 'photostudio_bd_saved_project_v1';

let cachedDbPromise: Promise<IDBDatabase | null> | null = null;

function openOfflineDB(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (cachedDbPromise) return cachedDbPromise;

  cachedDbPromise = new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
        if (!db.objectStoreNames.contains(CUSTOM_STORE_NAME)) {
          db.createObjectStore(CUSTOM_STORE_NAME);
        }
        if (!db.objectStoreNames.contains(CUSTOM_MEDIA_STORE)) {
          db.createObjectStore(CUSTOM_MEDIA_STORE);
        }
        if (!db.objectStoreNames.contains(AI_HISTORY_STORE)) {
          db.createObjectStore(AI_HISTORY_STORE);
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onclose = () => {
          cachedDbPromise = null;
        };
        db.onversionchange = () => {
          db.close();
          cachedDbPromise = null;
        };
        resolve(db);
      };
      request.onerror = () => {
        cachedDbPromise = null;
        resolve(null);
      };
    } catch {
      cachedDbPromise = null;
      resolve(null);
    }
  });

  return cachedDbPromise;
}

/**
 * Saves temporary Custom Studio workspace (pages, fonts, images, and references to video blobs)
 * in IndexedDB so uploads persist across refreshes until the user hits Reset.
 */
export async function saveCustomVideoBlob(assetId: string, blob: Blob): Promise<boolean> {
  try {
    const db = await openOfflineDB();
    if (!db) return false;
    return await new Promise<boolean>((resolve) => {
      const tx = db.transaction(CUSTOM_MEDIA_STORE, 'readwrite');
      tx.objectStore(CUSTOM_MEDIA_STORE).put(blob, assetId);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
}

export async function loadCustomVideoBlob(assetId: string): Promise<Blob | null> {
  try {
    const db = await openOfflineDB();
    if (!db) return null;
    return await new Promise<Blob | null>((resolve) => {
      const tx = db.transaction(CUSTOM_MEDIA_STORE, 'readonly');
      const req = tx.objectStore(CUSTOM_MEDIA_STORE).get(assetId);
      req.onsuccess = () => resolve((req.result as Blob) || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function saveCustomStudioBackup(state: CustomStudioState): Promise<boolean> {
  try {
    const db = await openOfflineDB();
    if (!db) return false;
    // Strip transient blob: URLs before storing (videos hydrate from CUSTOM_MEDIA_STORE by assetId)
    const sanitized: CustomStudioState = {
      ...state,
      uploadedAssets: state.uploadedAssets.map((a) => ({
        ...a,
        src: a.kind === 'video' ? '' : a.src,
      })),
      pages: state.pages.map((p) => ({
        ...p,
        elements: p.elements.map((el) =>
          el.type === 'video' && el.mediaAssetId
            ? { ...el, src: '' }
            : el
        ),
      })),
    };
    return await new Promise<boolean>((resolve) => {
      const tx = db.transaction(CUSTOM_STORE_NAME, 'readwrite');
      tx.objectStore(CUSTOM_STORE_NAME).put(sanitized, CUSTOM_STATE_KEY);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
}

export async function loadCustomStudioBackup(): Promise<CustomStudioState | null> {
  try {
    const db = await openOfflineDB();
    if (!db) return null;
    const saved = await new Promise<CustomStudioState | null>((resolve) => {
      const tx = db.transaction(CUSTOM_STORE_NAME, 'readonly');
      const req = tx.objectStore(CUSTOM_STORE_NAME).get(CUSTOM_STATE_KEY);
      req.onsuccess = () => resolve((req.result as CustomStudioState) || null);
      req.onerror = () => resolve(null);
    });
    if (!saved) return null;

    // Rehydrate stored video Blobs into live ObjectURLs
    const videoUrlMap = new Map<string, string>();
    for (const asset of saved.uploadedAssets || []) {
      if (asset.kind === 'video') {
        const blob = await loadCustomVideoBlob(asset.id);
        if (blob) {
          const url = URL.createObjectURL(blob);
          videoUrlMap.set(asset.id, url);
        }
      }
    }

    const hydratedAssets = (saved.uploadedAssets || [])
      .map((asset) => {
        if (asset.kind === 'video') {
          const url = videoUrlMap.get(asset.id);
          return url ? { ...asset, src: url } : null;
        }
        return asset;
      })
      .filter((a): a is NonNullable<typeof a> => Boolean(a));

    const hydratedPages = (saved.pages || []).map((page) => ({
      ...page,
      elements: (page.elements || []).map((el) => {
        if (el.type === 'video' && el.mediaAssetId) {
          const url = videoUrlMap.get(el.mediaAssetId);
          return { ...el, src: url || '' };
        }
        return el;
      }),
    }));

    return {
      ...saved,
      uploadedAssets: hydratedAssets,
      pages: hydratedPages,
    };
  } catch {
    return null;
  }
}

export async function clearCustomStudioBackup(): Promise<void> {
  try {
    const db = await openOfflineDB();
    if (!db) return;
    await new Promise<void>((resolve) => {
      const tx = db.transaction([CUSTOM_STORE_NAME, CUSTOM_MEDIA_STORE], 'readwrite');
      tx.objectStore(CUSTOM_STORE_NAME).clear();
      tx.objectStore(CUSTOM_MEDIA_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}

/**
 * Saves complete NextStudio project state to IndexedDB (handles large high-res photos & scans offline)
 * and mirrors lightweight settings to localStorage for instant initial theme/preferences read.
 */
export async function saveStateOffline(state: StudioState): Promise<boolean> {
  let savedToIdb = false;
  try {
    const db = await openOfflineDB();
    if (db) {
      savedToIdb = await new Promise<boolean>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(state, STATE_RECORD_KEY);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      });
    }
  } catch {
    cachedDbPromise = null;
    savedToIdb = false;
  }

  // Always mirror compact preferences (theme/mode/paper) so startup has zero flash
  try {
    localStorage.setItem(
      'nextstudio_prefs',
      JSON.stringify({ theme: state.theme, lang: state.lang, mode: state.mode })
    );
  } catch {
    // ignore
  }

  // Fallback to localStorage if IndexedDB was unavailable
  if (!savedToIdb) {
    return saveStateToLocal(state);
  }
  return true;
}

/**
 * Loads complete saved project from IndexedDB first, falling back to localStorage / legacy keys.
 */
export async function loadStateOffline(): Promise<StudioState | null> {
  try {
    const db = await openOfflineDB();
    if (db) {
      const record = await new Promise<StudioState | null>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(STATE_RECORD_KEY);
        req.onsuccess = () => resolve((req.result as StudioState) || null);
        req.onerror = () => resolve(null);
      });
      if (record) return record;
    }
  } catch {
    cachedDbPromise = null;
    // fallback to localStorage
  }

  return loadStateFromLocal();
}

export function loadQuickPrefs(): { theme?: 'light' | 'dark'; lang?: 'bn' | 'en'; mode?: StudioState['mode'] } | null {
  try {
    const raw = localStorage.getItem('nextstudio_prefs');
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return null;
}

export function saveStateToLocal(state: StudioState): boolean {
  try {
    const serialized = JSON.stringify(state);
    localStorage.setItem(STORAGE_KEY, serialized);
    return true;
  } catch (err) {
    console.warn('Storage quota or error when saving state:', err);
    return false;
  }
}

export function loadStateFromLocal(): StudioState | null {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) ||
      localStorage.getItem(LEGACY_STORAGE_KEY_V2);
    if (raw) {
      return JSON.parse(raw);
    }
    const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY_V1);
    if (legacyRaw) {
      const parsed: StudioState = JSON.parse(legacyRaw);
      parsed.cuttingGuide = 'none';
      parsed.autoRemoveBgOnUpload = false;
      return parsed;
    }
    return null;
  } catch (err) {
    console.warn('Failed to parse saved state:', err);
    return null;
  }
}

export function exportProjectAsJson(state: StudioState) {
  const data = JSON.stringify(state, null, 2);
  const blob = new Blob([data], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `NextStudio-project-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function importProjectFromJson(file: File): Promise<StudioState> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const parsed = JSON.parse(e.target?.result as string);
        resolve(parsed);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = reject;
    reader.readAsText(file);
  });
}

export async function saveAiEditedHistory(records: AiEditedPhotoRecord[]): Promise<boolean> {
  try {
    const db = await openOfflineDB();
    if (!db) return false;
    const trimmed = records.slice(0, 30);
    return await new Promise<boolean>((resolve) => {
      const tx = db.transaction(AI_HISTORY_STORE, 'readwrite');
      tx.objectStore(AI_HISTORY_STORE).put(trimmed, AI_HISTORY_KEY);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
}

export async function loadAiEditedHistory(): Promise<AiEditedPhotoRecord[]> {
  try {
    const db = await openOfflineDB();
    if (!db) return [];
    return await new Promise<AiEditedPhotoRecord[]>((resolve) => {
      const tx = db.transaction(AI_HISTORY_STORE, 'readonly');
      const req = tx.objectStore(AI_HISTORY_STORE).get(AI_HISTORY_KEY);
      req.onsuccess = () =>
        resolve(Array.isArray(req.result) ? (req.result as AiEditedPhotoRecord[]) : []);
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function clearAiEditedHistory(): Promise<void> {
  try {
    const db = await openOfflineDB();
    if (!db) return;
    await new Promise<void>((resolve) => {
      const tx = db.transaction(AI_HISTORY_STORE, 'readwrite');
      tx.objectStore(AI_HISTORY_STORE).delete(AI_HISTORY_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}

export async function saveBgRemoverHistory(records: BgRemoverHistoryRecord[]): Promise<boolean> {
  try {
    const db = await openOfflineDB();
    if (!db) return false;
    const trimmed = records.slice(0, 24);
    return await new Promise<boolean>((resolve) => {
      const tx = db.transaction(AI_HISTORY_STORE, 'readwrite');
      tx.objectStore(AI_HISTORY_STORE).put(trimmed, BG_REMOVER_HISTORY_KEY);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
}

export async function loadBgRemoverHistory(): Promise<BgRemoverHistoryRecord[]> {
  try {
    const db = await openOfflineDB();
    if (!db) return [];
    return await new Promise<BgRemoverHistoryRecord[]>((resolve) => {
      const tx = db.transaction(AI_HISTORY_STORE, 'readonly');
      const req = tx.objectStore(AI_HISTORY_STORE).get(BG_REMOVER_HISTORY_KEY);
      req.onsuccess = () =>
        resolve(Array.isArray(req.result) ? (req.result as BgRemoverHistoryRecord[]) : []);
      req.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
}

export async function clearBgRemoverHistory(): Promise<void> {
  try {
    const db = await openOfflineDB();
    if (!db) return;
    await new Promise<void>((resolve) => {
      const tx = db.transaction(AI_HISTORY_STORE, 'readwrite');
      tx.objectStore(AI_HISTORY_STORE).delete(BG_REMOVER_HISTORY_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore
  }
}
