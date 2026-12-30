// bins.ts — media bins + thumbnail proxy + relink-in-place.
//
// Scope/honesty (see atlas-edit report 20-bins-proxy):
// - Bins are metadata only (localStorage, a few KB). Media blobs stay where
//   they already are (timeline/persistence.ts IDB, phone total cap 25 MB).
// - "Proxy" here is a THUMBNAIL proxy: a tiny seek-sampled contact sheet
//   (canvas + video seek) for bin scrubbing/preview. It is NOT a playback
//   proxy and never replaces the original in preview/export. A real
//   playback proxy needs demux+VideoDecoder (report P4) — do not claim it.
// - Relink overwrites the blob under the SAME media id via the existing
//   relinkMediaFile() primitive, so clips' mediaKey/mediaId stay valid and
//   no orphan blob is leaked (the old App relink minted a new id).
//
// Phone storage budget (hard caps, enforced below):
// - one thumbnail proxy <= 256 KB target / 512 KB absolute
// - all thumbnail proxies together <= 4 MB, oldest evicted first on save
// - bins metadata in localStorage only (ids + names, no blobs/dataURLs)

import { probeMedia, type MediaAsset, type MediaKind } from './mediaAssets';
import { relinkMediaFile } from '../timeline/persistence';
import type { TimelineMedia } from '../timeline/schema';

/* ------------------------------------------------------------------ bins */

export interface Bin {
  id: string;
  name: string;
  color: string;
  createdAt: number;
  sort: number;
}

export interface BinsState {
  version: 1;
  bins: Bin[];
  /** assetId -> binId; absent = default bin */
  assignments: Record<string, string>;
}

export const DEFAULT_BIN_ID = 'bin-media';
export const BIN_COLORS = ['#793CD5', '#2563eb', '#059669', '#d97706', '#dc2626', '#0891b2', '#6b7280'] as const;

export type VirtualBinId = 'all' | 'video' | 'audio' | 'image' | 'missing' | 'unused' | 'not-saved';
export const VIRTUAL_BINS: { id: VirtualBinId; name: string }[] = [
  { id: 'all', name: 'All' },
  { id: 'video', name: 'Video' },
  { id: 'audio', name: 'Audio' },
  { id: 'image', name: 'Image' },
  { id: 'unused', name: 'Unused' },
  { id: 'not-saved', name: 'Not saved' },
  { id: 'missing', name: 'Missing' },
];

const LS_KEY = 'atlas-editor-bins-v1';
const newId = (p: string) =>
  p + '-' + (typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Date.now().toString(36) + Math.random().toString(36).slice(2));

export function defaultBinsState(): BinsState {
  return {
    version: 1,
    bins: [{ id: DEFAULT_BIN_ID, name: 'Media', color: BIN_COLORS[0], createdAt: 0, sort: 0 }],
    assignments: {},
  };
}

/** Tolerant migration/normalize of anything previously stored. Pure. */
export function normalizeBinsState(raw: unknown): BinsState {
  const base = defaultBinsState();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Record<string, unknown>;
  const seen = new Set<string>();
  const bins: Bin[] = [];
  if (Array.isArray(r.bins)) {
    for (const b of r.bins) {
      if (!b || typeof b !== 'object') continue;
      const x = b as Record<string, unknown>;
      const id = typeof x.id === 'string' && x.id.trim() ? x.id : '';
      const name = typeof x.name === 'string' && x.name.trim() ? x.name.trim().slice(0, 60) : '';
      if (!id || !name || seen.has(id)) continue;
      seen.add(id);
      bins.push({
        id, name,
        color: typeof x.color === 'string' && /^#[0-9a-f]{6}$/i.test(x.color) ? x.color : BIN_COLORS[bins.length % BIN_COLORS.length],
        createdAt: typeof x.createdAt === 'number' && Number.isFinite(x.createdAt) ? x.createdAt : 0,
        sort: typeof x.sort === 'number' && Number.isFinite(x.sort) ? x.sort : bins.length,
      });
    }
  }
  if (!bins.some(b => b.id === DEFAULT_BIN_ID)) bins.unshift(base.bins[0]);
  bins.sort((a, b) => a.sort - b.sort || a.createdAt - b.createdAt);
  const valid = new Set(bins.map(b => b.id));
  const assignments: Record<string, string> = {};
  if (r.assignments && typeof r.assignments === 'object') {
    for (const [assetId, binId] of Object.entries(r.assignments as Record<string, unknown>)) {
      if (typeof binId === 'string' && valid.has(binId) && binId !== DEFAULT_BIN_ID) assignments[assetId] = binId;
    }
  }
  return { version: 1, bins, assignments };
}

export function loadBinsState(): BinsState {
  try { return normalizeBinsState(JSON.parse(localStorage.getItem(LS_KEY) ?? 'null')); }
  catch { return defaultBinsState(); }
}
export function saveBinsState(state: BinsState): void {
  try { localStorage.setItem(LS_KEY, JSON.stringify(normalizeBinsState(state))); } catch { /* quota: bins are non-critical */ }
}

export function createBin(state: BinsState, name: string, color?: string): { state: BinsState; bin: Bin } {
  const clean = name.trim().slice(0, 60) || 'Bin';
  const bin: Bin = {
    id: newId('bin'), name: clean,
    color: color && /^#[0-9a-f]{6}$/i.test(color) ? color : BIN_COLORS[state.bins.length % BIN_COLORS.length],
    createdAt: Date.now(), sort: state.bins.length,
  };
  return { state: { ...state, bins: [...state.bins, bin] }, bin };
}
export function renameBin(state: BinsState, binId: string, name: string): BinsState {
  const clean = name.trim().slice(0, 60);
  if (!clean) return state;
  return { ...state, bins: state.bins.map(b => (b.id === binId ? { ...b, name: clean } : b)) };
}
/** Deleting a bin never deletes media: its assets fall back to the default bin. */
export function deleteBin(state: BinsState, binId: string): BinsState {
  if (binId === DEFAULT_BIN_ID) return state;
  const assignments = { ...state.assignments };
  for (const k of Object.keys(assignments)) if (assignments[k] === binId) delete assignments[k];
  return { ...state, bins: state.bins.filter(b => b.id !== binId), assignments };
}
export function assignToBin(state: BinsState, assetIds: string[], binId: string): BinsState {
  const assignments = { ...state.assignments };
  for (const id of assetIds) {
    if (binId === DEFAULT_BIN_ID || !state.bins.some(b => b.id === binId)) delete assignments[id];
    else assignments[id] = binId;
  }
  return { ...state, assignments };
}
export const binOf = (state: BinsState, assetId: string): string =>
  state.assignments[assetId] ?? DEFAULT_BIN_ID;

/* ------------------------------------------------------- usage / missing */

/** Minimal clip shape so this lib does not depend on App's Clip type. */
export interface ClipRef { mediaKey?: string; mediaId?: string; title?:string; mediaKind?:MediaKind; sourceOffset?:number; duration?:number; rate?:number; compound?: { children: ClipRef[] } }

export function usedCounts(clips: ClipRef[] = []): Map<string, number> {
  const counts = new Map<string, number>();
  const walk = (list: ClipRef[]) => {
    for (const c of list) {
      const id = c.mediaKey || c.mediaId;
      if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
      if (c.compound?.children) walk(c.compound.children);
    }
  };
  walk(clips);
  return counts;
}

export interface MissingAsset {
  id: string;
  name: string;
  kind: MediaKind | 'unknown';
  size: number;
  duration?: number; // seconds, if known from registry/clips
  usedBy: number;
  minDurationSec?:number;
}

const kindOfMime = (mime: string): MediaKind | 'unknown' =>
  mime.startsWith('video/') ? 'video' : mime.startsWith('audio/') ? 'audio' : mime.startsWith('image/') ? 'image' : 'unknown';

/**
 * Distinct media referenced by clips/registry but not currently available
 * (no live asset/blob). This is the bulk-relink list.
 */
export function findMissingAssets(
  registry: TimelineMedia[] = [],
  clips: ClipRef[] = [],
  availableIds: Iterable<string> = [],
): MissingAsset[] {
  const available = new Set(availableIds);
  const counts = usedCounts(clips);
  const out = new Map<string, MissingAsset>();
  for (const m of registry) {
    if (available.has(m.id)) continue;
    out.set(m.id, {
      id: m.id, name: m.name, kind: kindOfMime(m.mime), size: m.size,
      usedBy: counts.get(m.id) ?? 0,
    });
  }
  // Clips referencing media with no registry row at all (legacy mediaId-only).
  for (const [id, n] of counts) {
    if (!available.has(id) && !out.has(id)) {
      out.set(id, { id, name: id, kind: 'unknown', size: 0, usedBy: n });
    }
  }
  const visit=(list:ClipRef[])=>{
    for(const clip of list){
      const id=clip.mediaKey||clip.mediaId;const row=id?out.get(id):undefined;
      if(row){
        if(row.kind==='unknown'&&clip.mediaKind)row.kind=clip.mediaKind;
        if(row.name===id&&clip.title)row.name=clip.title;
        row.minDurationSec=Math.max(row.minDurationSec??0,(clip.sourceOffset??0)+(clip.duration??0)*(clip.rate??1));
      }
      if(clip.compound?.children)visit(clip.compound.children);
    }
  };
  visit(clips);
  return [...out.values()].sort((a, b) => b.usedBy - a.usedBy || a.name.localeCompare(b.name));
}

/** Phone persist cap mirrored from timeline/persistence.ts (total, not per file). */
export const PHONE_MEDIA_CAP_BYTES = 25 * 1048576;
export type SavedStatus = 'saved' | 'not-saved' | 'unknown';
export function savedStatus(asset: Pick<MediaAsset, 'id' | 'size'>, storedIds?: Iterable<string>): SavedStatus {
  if (storedIds) return new Set(storedIds).has(asset.id) ? 'saved' : 'not-saved';
  // Without a stored-id list we can only flag the certain case.
  return asset.size > PHONE_MEDIA_CAP_BYTES ? 'not-saved' : 'unknown';
}

/* ------------------------------------------------------------ filtering */

export type BinSort = 'name' | 'size' | 'duration' | 'kind';
export function filterAssets(
  items: MediaAsset[],
  opts: {
    state: BinsState;
    binId: string; // real bin id or VirtualBinId
    query?: string;
    sort?: BinSort;
    clips?: ClipRef[];
    storedIds?: Iterable<string>;
  },
): MediaAsset[] {
  const counts = usedCounts(opts.clips);
  const q = (opts.query ?? '').trim().toLowerCase();
  let list = items.filter(a => {
    switch (opts.binId) {
      case 'all': break;
      case 'video': case 'audio': case 'image': if (a.kind !== opts.binId) return false; break;
      case 'unused': if ((counts.get(a.id) ?? 0) > 0) return false; break;
      case 'not-saved': if (savedStatus(a, opts.storedIds) !== 'not-saved') return false; break;
      case 'missing': return false; // missing assets have no live item; panel lists them separately
      default: if (binOf(opts.state, a.id) !== opts.binId) return false;
    }
    return !q || a.name.toLowerCase().includes(q);
  });
  const sort = opts.sort ?? 'name';
  list = [...list].sort((a, b) =>
    sort === 'size' ? b.size - a.size
    : sort === 'duration' ? b.duration - a.duration
    : sort === 'kind' ? a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name)
    : a.name.localeCompare(b.name));
  return list;
}

/* ------------------------------------------------------ thumbnail proxy */

export const PROXY_MAX_FRAMES = 12;
export const PROXY_FRAME_WIDTH = 320; // px per frame; sheet is cols x rows of these
export const PROXY_TARGET_BYTES = 256 * 1024;
export const PROXY_HARD_CAP_BYTES = 512 * 1024;
export const PROXY_TOTAL_CAP_BYTES = 4 * 1048576;

export interface ProxyEstimate {
  frames: number;
  cols: number;
  rows: number;
  sheetWidth: number;
  sheetHeight: number;
  estimatedBytes: number;
  overHardCap: boolean;
  note: string;
}

/** Pre-flight size estimate shown before generating (never a surprise write). */
export function estimateThumbnailProxy(durationSec: number, srcWidth = 1280, srcHeight = 720): ProxyEstimate {
  const frames = !Number.isFinite(durationSec) || durationSec <= 1 ? 1
    : Math.min(PROXY_MAX_FRAMES, Math.max(2, Math.round(durationSec / 5)));
  const cols = frames === 1 ? 1 : Math.min(4, frames);
  const rows = Math.ceil(frames / cols);
  const fw = PROXY_FRAME_WIDTH;
  const fh = Math.max(2, Math.round(fw * (srcHeight / Math.max(1, srcWidth))));
  // JPEG q0.6 photo-ish frames land near 0.12 bytes/px; sheet compresses a bit.
  const estimatedBytes = Math.round(fw * fh * frames * 0.11);
  return {
    frames, cols, rows, sheetWidth: cols * fw, sheetHeight: rows * fh,
    estimatedBytes, overHardCap: estimatedBytes > PROXY_HARD_CAP_BYTES,
    note: 'Thumbnail proxy only (contact sheet for bins) — preview/export still use the original.',
  };
}

export interface ThumbnailProxy {
  assetId: string;
  blob: Blob;
  frames: number;
  cols: number;
  rows: number;
  width: number;
  height: number;
  bytes: number;
  createdAt: number;
}

function seekTo(video: HTMLVideoElement, t: number, timeoutMs = 4000): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { cleanup(); reject(new Error('Seek timed out')); }, timeoutMs);
    const cleanup = () => { clearTimeout(timer); video.onseeked = null; video.onerror = null; };
    video.onseeked = () => { cleanup(); resolve(); };
    video.onerror = () => { cleanup(); reject(new Error('Video could not be decoded')); };
    video.currentTime = t;
  });
}
const canvasBlob = (canvas: HTMLCanvasElement, quality: number): Promise<Blob> =>
  new Promise((resolve, reject) =>
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Thumbnail encode failed'))), 'image/jpeg', quality));

/**
 * Generate a thumbnail proxy by seeking (not realtime playback): at most
 * PROXY_MAX_FRAMES seeks, so even a long video costs seconds, not its
 * duration. Retries at lower quality/scale until under the hard cap.
 * Images get a single downscaled frame; audio has no visual proxy.
 */
export async function generateThumbnailProxy(
  asset: Pick<MediaAsset, 'id' | 'url' | 'kind' | 'duration'>,
  onProgress?: (done: number, total: number) => void,
): Promise<ThumbnailProxy> {
  if (asset.kind === 'audio') throw new Error('Audio has no thumbnail proxy');
  const est = estimateThumbnailProxy(asset.kind === 'image' ? 0 : asset.duration);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  const drawScaled = async (scale: number, quality: number): Promise<Blob> => {
    canvas.width = Math.max(2, Math.round(est.sheetWidth * scale));
    canvas.height = Math.max(2, Math.round(est.sheetHeight * scale));
    ctx.fillStyle = '#111';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const fw = canvas.width / est.cols;
    const fh = canvas.height / est.rows;
    if (asset.kind === 'image') {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve(); img.onerror = () => reject(new Error('Image could not be decoded'));
        img.src = asset.url;
      });
      ctx.drawImage(img, 0, 0, fw, fh);
      onProgress?.(1, 1);
    } else {
      const video = document.createElement('video');
      video.muted = true; video.playsInline = true; video.preload = 'auto'; video.src = asset.url;
      try {
        await new Promise<void>((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('Video metadata timed out')), 10000);
          video.onloadedmetadata = () => { clearTimeout(timer); resolve(); };
          video.onerror = () => { clearTimeout(timer); reject(new Error('Video could not be decoded')); };
        });
        const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : asset.duration;
        for (let i = 0; i < est.frames; i++) {
          // Sample inside (0, dur) so first/last frames are real content.
          const t = est.frames === 1 ? Math.min(0.1, dur / 2) : (dur * (i + 0.5)) / est.frames;
          await seekTo(video, Math.max(0, Math.min(t, Math.max(0, dur - 0.05))));
          ctx.drawImage(video, (i % est.cols) * fw, Math.floor(i / est.cols) * fh, fw, fh);
          onProgress?.(i + 1, est.frames);
        }
      } finally {
        video.removeAttribute('src'); video.load();
      }
    }
    return canvasBlob(canvas, quality);
  };

  // Cap enforcement: quality first, then scale. Never return over hard cap.
  let blob: Blob | null = null;
  for (const [scale, quality] of [[1, 0.62], [1, 0.45], [0.75, 0.45], [0.5, 0.4]] as const) {
    blob = await drawScaled(scale, quality);
    if (blob.size <= PROXY_TARGET_BYTES) break;
  }
  if (!blob || blob.size > PROXY_HARD_CAP_BYTES) {
    throw new Error(`Thumbnail proxy over ${Math.round(PROXY_HARD_CAP_BYTES / 1024)} KB cap — not saved`);
  }
  return {
    assetId: asset.id, blob, frames: est.frames, cols: est.cols, rows: est.rows,
    width: canvas.width, height: canvas.height, bytes: blob.size, createdAt: Date.now(),
  };
}

/* Proxy blob store: its own tiny IDB so proxies never surface as media
   assets in listStoredAssets()/MediaPanel. Consolidate into the timeline
   DB if/when persistence.ts gains a proxy store (report P4). */
const PROXY_DB = 'atlas-editor-bins';
function openProxyDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(PROXY_DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('proxies', { keyPath: 'assetId' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
const idbReq = <T,>(r: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });

export async function listThumbnailProxies(): Promise<Omit<ThumbnailProxy, 'blob'>[]> {
  const db = await openProxyDB();
  try {
    const all = await idbReq(db.transaction('proxies', 'readonly').objectStore('proxies').getAll()) as ThumbnailProxy[];
    return all.map(({ blob: _blob, ...meta }) => meta).sort((a, b) => b.createdAt - a.createdAt);
  } finally { db.close(); }
}
export async function getThumbnailProxy(assetId: string): Promise<ThumbnailProxy | null> {
  const db = await openProxyDB();
  try {
    const v = await idbReq(db.transaction('proxies', 'readonly').objectStore('proxies').get(assetId)) as ThumbnailProxy | undefined;
    return v?.blob instanceof Blob ? v : null;
  } finally { db.close(); }
}
/** Save with total-budget enforcement: evict oldest proxies until it fits. */
export async function saveThumbnailProxy(proxy: ThumbnailProxy): Promise<{ evicted: string[]; totalBytes: number }> {
  if (proxy.bytes > PROXY_HARD_CAP_BYTES) throw new Error('Thumbnail proxy over per-file cap — not saved');
  const db = await openProxyDB();
  try {
    const store = () => db.transaction('proxies', 'readwrite').objectStore('proxies');
    const all = await idbReq(db.transaction('proxies', 'readonly').objectStore('proxies').getAll()) as ThumbnailProxy[];
    const others = all.filter(p => p.assetId !== proxy.assetId).sort((a, b) => a.createdAt - b.createdAt);
    let total = others.reduce((s, p) => s + (p.bytes ?? p.blob?.size ?? 0), 0) + proxy.bytes;
    const evicted: string[] = [];
    while (total > PROXY_TOTAL_CAP_BYTES && others.length) {
      const old = others.shift()!;
      total -= old.bytes ?? old.blob?.size ?? 0;
      evicted.push(old.assetId);
      await idbReq(store().delete(old.assetId));
    }
    await idbReq(store().put(proxy));
    return { evicted, totalBytes: total };
  } finally { db.close(); }
}
export async function deleteThumbnailProxy(assetId: string): Promise<void> {
  const db = await openProxyDB();
  try { await idbReq(db.transaction('proxies', 'readwrite').objectStore('proxies').delete(assetId)); }
  finally { db.close(); }
}

/* ---------------------------------------------------------------- relink */

const normName = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ');
const baseName = (name: string) => normName(name).replace(/\.[^.]+$/, '');

export interface RelinkMatch { missing: MissingAsset; file: File; score: number; reason: string }

/**
 * Auto-match picked files to missing assets, 1-to-1, best score first.
 * Name is the primary signal (exact > same basename), then exact size,
 * then duration. Kind mismatch is never matched. Pure (durations of picked
 * files are optional — pass probed values when available).
 */
export function matchRelinkCandidates(
  missing: MissingAsset[],
  files: File[],
  fileDurations: Map<File, number> = new Map(),
): { matches: RelinkMatch[]; unmatchedFiles: File[]; unmatchedMissing: MissingAsset[] } {
  const scored: RelinkMatch[] = [];
  for (const m of missing) {
    for (const file of files) {
      const kind = kindOfMime(file.type);
      if (m.kind !== 'unknown' && kind !== 'unknown' && kind !== m.kind) continue;
      let score = 0; const reasons: string[] = [];
      if (normName(file.name) === normName(m.name)) { score += 100; reasons.push('same name'); }
      else if (baseName(file.name) === baseName(m.name)) { score += 70; reasons.push('same basename'); }
      if (m.size > 0 && file.size === m.size) { score += 50; reasons.push('same size'); }
      else if (m.size > 0 && Math.abs(file.size - m.size) / m.size < 0.02) { score += 15; reasons.push('near size'); }
      const fd = fileDurations.get(file);
      if (m.duration && fd && Math.abs(fd - m.duration) < 0.5) { score += 30; reasons.push('same duration'); }
      if (score >= 70) scored.push({ missing: m, file, score, reason: reasons.join(' + ') });
    }
  }
  scored.sort((a, b) => b.score - a.score);
  const usedMissing = new Set<string>(); const usedFiles = new Set<File>();
  const matches: RelinkMatch[] = [];
  for (const s of scored) {
    if (usedMissing.has(s.missing.id) || usedFiles.has(s.file)) continue;
    usedMissing.add(s.missing.id); usedFiles.add(s.file); matches.push(s);
  }
  return {
    matches,
    unmatchedFiles: files.filter(f => !usedFiles.has(f)),
    unmatchedMissing: missing.filter(m => !usedMissing.has(m.id)),
  };
}

export interface RelinkResult {
  asset: MediaAsset;          // same id as before — clips keep working untouched
  media: TimelineMedia | null; // registry row to dispatch registerMedia with
  persisted: boolean;          // false = phone cap hit; usable this tab, relink again after reload
  warning?: string;
}

/**
 * Relink IN PLACE: validate kind/duration, overwrite the blob under the
 * existing id (relinkMediaFile), return a live asset with the SAME id.
 * Caller swaps it into its assets state; no clip edit, no orphan blob.
 */
export async function relinkInPlace(
  missing: Pick<MissingAsset, 'id' | 'name' | 'kind'>,
  file: File,
  opts: { minDurationSec?: number } = {},
): Promise<RelinkResult> {
  const kind = kindOfMime(file.type);
  if (kind === 'unknown') throw new Error('Unsupported media type: ' + file.name);
  if (missing.kind !== 'unknown' && kind !== missing.kind) {
    throw new Error(`Type mismatch: "${missing.name}" is ${missing.kind}, picked file is ${kind}`);
  }
  const url = URL.createObjectURL(file);
  let duration: number;
  try { duration = await probeMedia(url, kind); }
  catch (e) { URL.revokeObjectURL(url); throw e; }
  if (opts.minDurationSec && kind !== 'image' && duration + 0.05 < opts.minDurationSec) {
    URL.revokeObjectURL(url);
    throw new Error(`Picked file is shorter (${duration.toFixed(1)}s) than existing edits need (${opts.minDurationSec.toFixed(1)}s)`);
  }
  const asset: MediaAsset = { id: missing.id, name: file.name, url, kind, size: file.size, duration, file };
  try {
    const media = await relinkMediaFile(missing.id, file);
    return { asset, media: { ...media, durationFrames: Math.round(duration * 30) }, persisted: true };
  } catch (e) {
    // Phone 25 MB total cap etc.: keep the session asset, say so plainly.
    return {
      asset, media: null, persisted: false,
      warning: `${file.name} relinked for this tab only — not saved (${e instanceof Error ? e.message : String(e)}). Relink again after reload.`,
    };
  }
}

/** Bulk: auto-match by name/size, then relink each match in place (serial — IDB writes stay light). */
export async function relinkMany(
  missing: MissingAsset[],
  files: File[],
): Promise<{ results: RelinkResult[]; unmatchedFiles: File[]; unmatchedMissing: MissingAsset[]; errors: string[] }> {
  const { matches, unmatchedFiles, unmatchedMissing } = matchRelinkCandidates(missing, files);
  const results: RelinkResult[] = []; const errors: string[] = [];
  for (const match of matches) {
    try { results.push(await relinkInPlace(match.missing, match.file,{minDurationSec:match.missing.minDurationSec})); }
    catch (e) { errors.push(`${match.missing.name}: ${e instanceof Error ? e.message : String(e)}`); }
  }
  return { results, unmatchedFiles, unmatchedMissing, errors };
}

export const formatBytes = (bytes: number): string =>
  bytes < 1024 ? `${bytes} B`
  : bytes < 1048576 ? `${(bytes / 1024).toFixed(1)} KB`
  : `${(bytes / 1048576).toFixed(1)} MB`;
