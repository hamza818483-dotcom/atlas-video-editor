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
      const dataBlob = value.length > 131_072 && value.includes('data:') && !EDIT_STATE_KEY.test(key);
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
  // Phone-minimal: dedupe 3-DB media copies + 25MB cap + latest project.
  const media = await pruneAllMedia();
  return {
    deletedCaches,
    unregisteredWorkers,
    removedIdbRecords: idb.removedRecords + media.removed,
    removedIdbDatabases: idb.removedDatabases,
    prunedLocalStorageKeys: [...pruneLargeLocalStorageKeys(), ...trimLocalStorageProjects()],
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
    `সীমা: ভিডিও সর্বোচ্চ ${MEDIA_CAP_MB} MB, একটাই copy, model download বন্ধ (subtitle Muse বসাবে)`,
  ];
  return lines.join('\n');
}

/** Storage-clear button: sob cache + SW + boro LS key + save kora video-o delete. */
export async function clearAllStorage(): Promise<void> {
  await Promise.all([deleteAllCaches(), unregisterServiceWorkers()]);
  pruneLargeLocalStorageKeys();
  trimLocalStorageProjects();
  await clearVideoFile();
  await pruneIndexedDbVideos(0);
  await deleteRecs(await listMediaRecs());
}

/* ---- Phone-minimal storage (2026-12-30, user: 318MB jamela) ----
   Root cause: same video blob saved in 3 IndexedDBs (legacy
   atlas-editor-media, atlas-timeline-media/assets, timeline/media),
   never pruned, plus model cache + 20 snapshots + 100 my-videos.
   Muse edits, user phone just watches: cap persisted media at 25MB,
   ONE copy, latest small project only, auto-clean every load. */
export const MEDIA_CAP_BYTES = 25 * MB;
export const MEDIA_CAP_MB = 25;

interface MediaRec { db: string; store: string; key: IDBValidKey; id: string; size: number; savedAt: number }
const MEDIA_DBS: { db: string; store: string }[] = [
  { db: 'atlas-video-editor-timeline', store: 'media' },
  { db: 'atlas-timeline-media', store: 'assets' },
  { db: MEDIA_DB, store: MEDIA_STORE },
];
function openDb(name: string): Promise<IDBDatabase | null> {
  return new Promise((res) => {
    try {
      const r = indexedDB.open(name);
      r.onsuccess = () => res(r.result);
      r.onerror = r.onblocked = () => res(null);
    } catch { res(null); }
  });
}
async function listMediaRecs(): Promise<MediaRec[]> {
  const out: MediaRec[] = [];
  let existing: (string | undefined)[] = [];
  try { existing = (await indexedDB.databases?.())?.map((d) => d.name) ?? []; } catch { /* Safari */ }
  for (const { db: dbName, store } of MEDIA_DBS) {
    if (existing.length && !existing.includes(dbName)) continue;
    const db = await openDb(dbName);
    if (!db) continue;
    try {
      if (!db.objectStoreNames.contains(store)) continue;
      const vals: any[] = await new Promise((res) => {
        const rq = db.transaction(store).objectStore(store).getAll();
        rq.onsuccess = () => res(rq.result ?? []);
        rq.onerror = () => res([]);
      });
      const keys: IDBValidKey[] = await new Promise((res) => {
        const rq = db.transaction(store).objectStore(store).getAllKeys();
        rq.onsuccess = () => res(rq.result ?? []);
        rq.onerror = () => res([]);
      });
      vals.forEach((v, i) => out.push({
        db: dbName, store, key: keys[i],
        id: String(v?.id ?? keys[i] ?? ''),
        size: Number(v?.size) || Number(v?.blob?.size) || Number(v?.file?.size) || 0,
        savedAt: Number(v?.savedAt) || Number(v?.lastModified) || 0,
      }));
    } catch { /* skip */ } finally { db.close(); }
  }
  return out;
}
async function deleteRecs(recs: MediaRec[]): Promise<number> {
  let n = 0;
  const byDb = new Map<string, MediaRec[]>();
  for (const r of recs) byDb.set(r.db, [...(byDb.get(r.db) ?? []), r]);
  for (const [dbName, list] of byDb) {
    const db = await openDb(dbName);
    if (!db) continue;
    try {
      await new Promise<void>((res) => {
        const tx = db.transaction(list[0].store, 'readwrite');
        const st = tx.objectStore(list[0].store);
        for (const r of list) { st.delete(r.key); n++; }
        tx.oncomplete = () => res();
        tx.onerror = tx.onabort = () => res();
      });
    } catch { /* skip */ } finally { db.close(); }
  }
  return n;
}
function referencedMediaIds(): Set<string> {
  const ids = new Set<string>();
  try {
    const s = JSON.parse(localStorage.getItem('atlas-editor-session-v1') || '{}');
    for (const c of s?.project?.clips ?? []) {
      if (c?.mediaKey) ids.add(String(c.mediaKey));
      if (c?.mediaId) ids.add(String(c.mediaId));
    }
    if (s?.cueSource) ids.add(String(s.cueSource));
  } catch { /* no session */ }
  return ids;
}
/** Dedupe 3-DB copies, keep referenced/latest, enforce 25MB cap. */
export async function pruneAllMedia(): Promise<{ removed: number; keptMB: number }> {
  try {
    const recs = await listMediaRecs();
    if (!recs.length) return { removed: 0, keptMB: 0 };
    const ref = referencedMediaIds();
    // Prefer timeline/media copy; drop same-id duplicates elsewhere.
    const seenId = new Set<string>();
    const drop: MediaRec[] = [];
    let keep: MediaRec[] = [];
    for (const r of recs) {
      if (r.id && seenId.has(r.id)) { drop.push(r); continue; }
      if (r.id) seenId.add(r.id);
      keep.push(r);
    }
    // Unreferenced + not newest = old video, delete.
    const newest = [...keep].sort((a, b) => b.savedAt - a.savedAt)[0];
    keep = keep.filter((r) => {
      const ok = ref.has(r.id) || r === newest;
      if (!ok) drop.push(r);
      return ok;
    });
    // Cap: drop oldest first; single file over cap is not persisted.
    let total = keep.reduce((s, r) => s + r.size, 0);
    for (const r of [...keep].sort((a, b) => a.savedAt - b.savedAt)) {
      if (total <= MEDIA_CAP_BYTES) break;
      drop.push(r); total -= r.size; keep = keep.filter((k) => k !== r);
    }
    // Timeline projects: latest 1 only.
    const tdb = await openDb('atlas-video-editor-timeline');
    if (tdb) {
      try {
        if (tdb.objectStoreNames.contains('projects')) {
          const vals: any[] = await new Promise((res) => {
            const rq = tdb.transaction('projects').objectStore('projects').getAll();
            rq.onsuccess = () => res(rq.result ?? []); rq.onerror = () => res([]);
          });
          const sorted = [...vals].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
          const oldIds = sorted.slice(1).map((v) => v.id).filter(Boolean);
          if (oldIds.length) await new Promise<void>((res) => {
            const tx = tdb.transaction('projects', 'readwrite');
            const st = tx.objectStore('projects');
            for (const id of oldIds) st.delete(id);
            tx.oncomplete = () => res(); tx.onerror = tx.onabort = () => res();
          });
        }
      } catch { /* skip */ } finally { tdb.close(); }
    }
    const removed = await deleteRecs(drop);
    return { removed, keptMB: Math.round((total / MB) * 10) / 10 };
  } catch { return { removed: 0, keptMB: 0 }; }
}
/** localStorage: snapshots newest 3/project, my-videos newest 5, saved projects newest 1. */
export function trimLocalStorageProjects(): string[] {
  const removed: string[] = [];
  try {
    const snaps = new Map<string, { key: string; at: number }[]>();
    const projectKeys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      const m = k.match(/^(atlas:project-autosave:v1:.+):snap:/);
      if (m) {
        let at = 0;
        try { at = Number(JSON.parse(localStorage.getItem(k) || '{}')?.meta?.createdAt) || 0; } catch { /* 0 */ }
        snaps.set(m[1], [...(snaps.get(m[1]) ?? []), { key: k, at }]);
      } else if (k.startsWith('atlas-video-editor:project:')) projectKeys.push(k);
    }
    for (const [prefix, list] of snaps) {
      const sorted = [...list].sort((a, b) => b.at - a.at);
      for (const s of sorted.slice(3)) { localStorage.removeItem(s.key); removed.push(s.key); }
      if (sorted.length > 3) localStorage.removeItem(`${prefix}:index`);
    }
    // Only latest small project: session project is the live one.
    for (const k of projectKeys.slice(0, -1)) { localStorage.removeItem(k); removed.push(k); }
    for (const k of ['atlas-auto:my-videos:v1', 'atlas-cutmaster:my-videos:v1']) {
      try {
        const v = JSON.parse(localStorage.getItem(k) || 'null');
        if (Array.isArray(v) && v.length > 5) localStorage.setItem(k, JSON.stringify(v.slice(0, 5)));
      } catch { /* skip */ }
    }
  } catch { /* LS blocked */ }
  return removed;
}
