// storageCleanup.ts — storage 91MB-atke thakar fix (2026-12-30).
//
// Audit (grep caches.open / transformers / onnx / huggingface / whisper /
// serviceWorker / CacheStorage, puro src/ + index.html + public/):
//  - App nije KONO CacheStorage cache banay na, KONO service worker
//    register kore na (workbox/sw.js/manifest kichui nai).
//  - Ekmatro cache-srishtikari: src/auto/speechSync.ts whisperWords()
//    opt-in hole CDN theke @huggingface/transformers@3.5.2 load kore
//    Xenova/whisper-small chalai. Library-r default CacheStorage name
//    'transformers-cache', entry URL huggingface.co/Xenova/whisper-small/
//    resolve/main/... (onnx/tokenizer/config). Model default OFF, tai ei
//    cache thakar-i kotha na.
//  - IndexedDB ekta-i: mediaStore 'atlas-editor-media' / store 'files' /
//    key 'current-video' (save kora video, reload-restore-er jonno).
//  - localStorage key sob chhoto settings/edit-state (atlas-*), quota-i
//    5-10MB — 91MB okhan theke hote pare na.
//
// Purono cleanupOldCaches() shudhu regex-match kora entry muchto ar cache
// khali holei cache delete korto — non-matching entry / purono SW cache /
// extra IDB record theke jeto, tai refresh-er poreo 91MB. Ekhon load-e:
//  1. CacheStorage-er SOB cache delete (app-shell cache nai, keep-list nai)
//  2. Sob service-worker registration unregister (purono deploy-er SW jate
//     abar cache na banay)
//  3. IndexedDB-te shudhu latest 1 video rakha, model-type onno DB delete
//  4. localStorage-e boro/data-URL key prune (edit-state key bad diye)
// Target: <20MB + save kora video-ta.
//
// WIRING (coordinator): App.tsx already `useEffect(()=>{cleanupOldCaches()},[])`
// call kore — cleanupOldCaches ekhon full on-load cleanup, tai App.tsx
// change lagbe NA. Storage button-e breakdown dekhate chaile confirm text-e
// `formatStorageBreakdown(await storageBreakdown())` bosano jay (optional).
import { clearVideoFile } from './mediaStore';

/** transformers.js (@huggingface/transformers + purono @xenova) default cache name. */
export const KNOWN_MODEL_CACHES = ['transformers-cache'] as const;
/** Cache/DB/key name-e model-chinho — audit + model-DB prune-e use hoy. */
export const MODEL_CACHE_PATTERN =
  /(whisper|transformers|huggingface|xenova|onnx|tokenizer|model)/i;

const MEDIA_DB = 'atlas-editor-media';
const MEDIA_STORE = 'files';
const MEDIA_KEY = 'current-video';
const MB = 1048576;

export interface CleanupReport {
  deletedCaches: string[];
  unregisteredWorkers: number;
  removedIdbRecords: number;
  removedIdbDatabases: string[];
  prunedLocalStorageKeys: string[];
}

export interface StorageBreakdown {
  /** navigator.storage.estimate().usage, MB (null = browser dilo na). */
  totalMB: number | null;
  quotaMB: number | null;
  cacheCount: number;
  cacheNames: string[];
  /** Cache entry-gulor approx size (content-length, na thakle blob size). */
  cacheMB: number;
  /** Save kora video (IndexedDB) size MB, na thakle 0. */
  idbVideoMB: number;
  idbVideoName: string | null;
  localStorageKB: number;
  /** estimate().usageDetails thakle (Chrome): caches/indexedDB vag. */
  usageDetailsMB: Record<string, number> | null;
}

/** CacheStorage-er sob cache delete. App-er nijer app-shell cache nai bole keep-list nai. */
export async function deleteAllCaches(): Promise<string[]> {
  const deleted: string[] = [];
  try {
    for (const name of await caches.keys()) {
      if (await caches.delete(name)) deleted.push(name);
    }
  } catch { /* CacheStorage nai / blocked — chupchap egiye jao */ }
  return deleted;
}

/** Purono deploy-er service worker thakle unregister, jate abar cache na banay. */
export async function unregisterServiceWorkers(): Promise<number> {
  let n = 0;
  try {
    const regs = await navigator.serviceWorker?.getRegistrations();
    for (const reg of regs ?? []) if (await reg.unregister()) n++;
  } catch { /* SW nai */ }
  return n;
}

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(MEDIA_DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore(MEDIA_STORE); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

/**
 * IndexedDB-te shudhu latest `keep`ta video record rakho (savedAt onujayi),
 * baki record delete. Media DB chara model-type onno DB (transformers/onnx/
 * whisper name) thakle setao delete. Unknown DB chhoya hoy na.
 */
export async function pruneIndexedDbVideos(keep = 1): Promise<{
  removedRecords: number;
  removedDatabases: string[];
  videoBytes: number;
  videoName: string | null;
}> {
  const out = { removedRecords: 0, removedDatabases: [] as string[], videoBytes: 0, videoName: null as string | null };
  try {
    // Model-type onno DB (indexedDB.databases() Chrome-e ache, Safari-te nai).
    const dbs = await indexedDB.databases?.().catch(() => []);
    for (const { name } of dbs ?? []) {
      if (name && name !== MEDIA_DB && MODEL_CACHE_PATTERN.test(name)) {
        await new Promise<void>((res) => {
          const r = indexedDB.deleteDatabase(name);
          r.onsuccess = r.onerror = r.onblocked = () => res();
        });
        out.removedDatabases.push(name);
      }
    }
    // Media DB na thakle khali DB bananor dorkar nai.
    if (dbs?.length && !dbs.some((d) => d.name === MEDIA_DB)) return out;

    const db = await openMediaDb();
    try {
      if (!db.objectStoreNames.contains(MEDIA_STORE)) return out;
      const records = await new Promise<{ key: IDBValidKey; savedAt: number; size: number; name: string | null }[]>(
        (res, rej) => {
          const store = db.transaction(MEDIA_STORE).objectStore(MEDIA_STORE);
          const keysReq = store.getAllKeys();
          const valsReq = store.getAll();
          valsReq.onsuccess = () => {
            const vals: any[] = valsReq.result ?? [];
            res(vals.map((v, i) => ({
              key: (keysReq.result ?? [])[i],
              savedAt: Number(v?.savedAt) || 0,
              size: Number(v?.size) || Number(v?.blob?.size) || 0,
              name: typeof v?.name === 'string' ? v.name : null,
            })));
          };
          valsReq.onerror = () => rej(valsReq.error);
        },
      );
      // Latest age; soman hole 'current-video' age (App ota-i restore kore).
      records.sort((a, b) =>
        b.savedAt - a.savedAt ||
        Number(b.key === MEDIA_KEY) - Number(a.key === MEDIA_KEY));
      const kept = records.slice(0, Math.max(keep, 0));
      const drop = records.slice(Math.max(keep, 0));
      if (kept[0]) { out.videoBytes = kept[0].size; out.videoName = kept[0].name; }
      if (drop.length) {
        await new Promise<void>((res) => {
          const tx = db.transaction(MEDIA_STORE, 'readwrite');
          const store = tx.objectStore(MEDIA_STORE);
          for (const r of drop) store.delete(r.key);
          tx.oncomplete = () => res();
          tx.onerror = tx.onabort = () => res();
        });
        out.removedRecords = drop.length;
      }
    } finally { db.close(); }
  } catch { /* IDB blocked — cleanup theme thakbe na */ }
  return out;
}

/**
 * localStorage prune: model-type key, 500k char-er boro unknown key, ar
 * data-URL (base64 blob) bosano 128k+ char key delete. Edit-state key
 * (session/project/autosave) size-er jonno muchi na — ogulo JSON, quota-
 * capped, 91MB-r karon hote pare na; reload-restore bhenge jeto.
 */
const EDIT_STATE_KEY =
  /^(atlas-editor-session|atlas-editor-project|atlas-video-editor:project:|atlas-auto:|atlas-cutmaster)/;
export function pruneLargeLocalStorageKeys(): string[] {
  const removed: string[] = [];
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (!key) continue;
      const value = localStorage.getItem(key) ?? '';
      const tooBig = value.length > 500_000 && !EDIT_STATE_KEY.test(key);
      const dataBlob = value.length > 131_072 && value.includes('data:');
      if (MODEL_CACHE_PATTERN.test(key) || tooBig || dataBlob) {
        localStorage.removeItem(key);
        removed.push(key);
      }
    }
  } catch { /* localStorage blocked */ }
  return removed;
}

/** Load-e ekbar: sob cache + SW + extra IDB + boro LS key. Kokhono throw kore na. */
export async function cleanupStorageOnLoad(): Promise<CleanupReport> {
  const [deletedCaches, unregisteredWorkers, idb] = await Promise.all([
    deleteAllCaches(),
    unregisterServiceWorkers(),
    pruneIndexedDbVideos(1),
  ]);
  return {
    deletedCaches,
    unregisteredWorkers,
    removedIdbRecords: idb.removedRecords,
    removedIdbDatabases: idb.removedDatabases,
    prunedLocalStorageKeys: pruneLargeLocalStorageKeys(),
  };
}

/**
 * Back-compat name — App.tsx load-e eta-i call kore. Age shudhu model-entry
 * muchto (91MB theke jeto); ekhon full cleanupStorageOnLoad. Return: koyta
 * cache delete holo.
 */
export async function cleanupOldCaches(): Promise<number> {
  return (await cleanupStorageOnLoad()).deletedCaches.length;
}

export async function storageUsageMB(): Promise<number | null> {
  try {
    const e = await navigator.storage.estimate();
    return e.usage ? Math.round(e.usage / MB) : 0;
  } catch { return null; }
}

/** Storage button-er breakdown: total + cache count/name/size + IDB video size. */
export async function storageBreakdown(): Promise<StorageBreakdown> {
  const out: StorageBreakdown = {
    totalMB: null, quotaMB: null, cacheCount: 0, cacheNames: [],
    cacheMB: 0, idbVideoMB: 0, idbVideoName: null,
    localStorageKB: 0, usageDetailsMB: null,
  };
  try {
    const e: any = await navigator.storage.estimate();
    if (typeof e.usage === 'number') out.totalMB = Math.round((e.usage / MB) * 10) / 10;
    if (typeof e.quota === 'number') out.quotaMB = Math.round(e.quota / MB);
    if (e.usageDetails) {
      out.usageDetailsMB = Object.fromEntries(
        Object.entries(e.usageDetails).map(([k, v]) => [k, Math.round(((v as number) / MB) * 10) / 10]),
      );
    }
  } catch { /* estimate nai */ }
  try {
    out.cacheNames = await caches.keys();
    out.cacheCount = out.cacheNames.length;
    let bytes = 0;
    for (const name of out.cacheNames) {
      const cache = await caches.open(name);
      for (const req of await cache.keys()) {
        const res = await cache.match(req);
        const len = Number(res?.headers.get('content-length'));
        bytes += len > 0 ? len : (await res?.blob().catch(() => null))?.size ?? 0;
      }
    }
    out.cacheMB = Math.round((bytes / MB) * 10) / 10;
  } catch { /* CacheStorage nai */ }
  try {
    const db = await openMediaDb();
    try {
      if (db.objectStoreNames.contains(MEDIA_STORE)) {
        const rec: any = await new Promise((res) => {
          const rq = db.transaction(MEDIA_STORE).objectStore(MEDIA_STORE).get(MEDIA_KEY);
          rq.onsuccess = () => res(rq.result);
          rq.onerror = () => res(null);
        });
        const size = Number(rec?.size) || Number(rec?.blob?.size) || 0;
        out.idbVideoMB = Math.round((size / MB) * 10) / 10;
        out.idbVideoName = typeof rec?.name === 'string' ? rec.name : null;
      }
    } finally { db.close(); }
  } catch { /* IDB nai */ }
  try {
    let chars = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k) chars += k.length + (localStorage.getItem(k)?.length ?? 0);
    }
    out.localStorageKB = Math.round((chars * 2) / 1024);
  } catch { /* LS nai */ }
  return out;
}

/** Confirm dialog-e bosanor moto Bangla breakdown text. */
export function formatStorageBreakdown(b: StorageBreakdown): string {
  const lines = [
    `মোট স্টোরেজ: প্রায় ${b.totalMB ?? '?'} MB`,
    `Cache: ${b.cacheCount}টা (${b.cacheMB} MB)${b.cacheNames.length ? ` — ${b.cacheNames.join(', ')}` : ''}`,
    `Save করা ভিডিও: ${b.idbVideoMB} MB${b.idbVideoName ? ` (${b.idbVideoName})` : ''}`,
    `Settings/project (localStorage): ${b.localStorageKB} KB`,
  ];
  return lines.join('\n');
}

/** Storage-clear button: sob cache + SW + boro LS key + save kora video-o delete. */
export async function clearAllStorage(): Promise<void> {
  await Promise.all([deleteAllCaches(), unregisterServiceWorkers()]);
  pruneLargeLocalStorageKeys();
  await clearVideoFile();
  await pruneIndexedDbVideos(0);
}
