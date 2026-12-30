// Project autosave + version snapshots in localStorage.
//
// Standalone, framework-free: the caller owns the project shape (any
// JSON-serializable value) and decides when to save. This module owns
// persistence only — snapshot storage, the restore list (metadata, newest
// first), restore, and pruning (count / age / byte budget, oldest first).
//
// Layout (per project):
//   atlas:project-autosave:v1:<projectId>:index        -> SnapshotMeta[]
//   atlas:project-autosave:v1:<projectId>:snap:<id>    -> { v, meta, data }
// Payloads live under their own keys so listing versions never has to
// parse every snapshot body. If the index is lost/corrupt it is rebuilt
// from the snapshot envelopes. All functions are best-effort: storage
// failures (quota, private mode, no localStorage) return null / empty
// instead of throwing into the editor.

export type SnapshotReason = "autosave" | "manual" | "version" | "restore-point";

export interface SnapshotMeta {
  id: string;
  projectId: string;
  /** Human label for the restore list, e.g. "Before trim". */
  label: string | null;
  reason: SnapshotReason;
  createdAt: number; // epoch ms
  /** Serialized payload size in bytes (UTF-8). */
  sizeBytes: number;
  /** FNV-1a of the serialized payload — dedupe only, not security. */
  checksum: string;
}

export interface ProjectSnapshot<T> extends SnapshotMeta {
  data: T;
}

export interface PruneOptions {
  /** Keep at most this many snapshots per project (default 20). */
  maxSnapshots?: number;
  /** Drop snapshots older than this (default 30 days). The newest
   *  snapshot is always kept, however old, so a project never loses
   *  its only restore point to age alone. */
  maxAgeMs?: number;
  /** Byte budget for one project's snapshots (default ~3.5 MB, leaving
   *  headroom in the ~5 MB localStorage quota for the rest of the app).
   *  The newest snapshot is always kept, even if it alone exceeds it. */
  maxTotalBytes?: number;
}

export interface SaveSnapshotOptions extends PruneOptions {
  label?: string | null;
  reason?: SnapshotReason;
  /** When true (default), saving a payload identical to the newest
   *  snapshot is a no-op returning that snapshot's meta. */
  dedupe?: boolean;
}

export interface PruneResult {
  kept: number;
  removedIds: string[];
  bytesFreed: number;
}

export interface AutosavedProjectSummary {
  projectId: string;
  snapshotCount: number;
  latestAt: number;
  totalBytes: number;
}

const PREFIX = "atlas:project-autosave:v1:";
const DEFAULT_MAX_SNAPSHOTS = 20;
const DEFAULT_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const DEFAULT_MAX_TOTAL_BYTES = 3_500_000;

// ---------------------------------------------------------------- storage

function storage(): Storage | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null; // access itself can throw in some privacy modes
  }
}

function indexKey(projectId: string): string {
  return `${PREFIX}${encodeURIComponent(projectId)}:index`;
}

function snapKey(projectId: string, snapshotId: string): string {
  return `${PREFIX}${encodeURIComponent(projectId)}:snap:${snapshotId}`;
}

function snapPrefix(projectId: string): string {
  return `${PREFIX}${encodeURIComponent(projectId)}:snap:`;
}

function isQuotaError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const code = (err as { code?: number }).code;
  return err.name === "QuotaExceededError" || err.name === "NS_ERROR_DOM_QUOTA_REACHED" || code === 22 || code === 1014;
}

function byteLength(s: string): number {
  try {
    return new TextEncoder().encode(s).length;
  } catch {
    return s.length * 2;
  }
}

function checksum(s: string): string {
  // FNV-1a 32-bit, hex. Collision would only skip a duplicate save.
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

let idCounter = 0;
function newSnapshotId(now: number): string {
  idCounter = (idCounter + 1) % 0xffffff;
  const rand = Math.floor(Math.random() * 0xffffff).toString(36);
  return `${now.toString(36)}-${idCounter.toString(36)}-${rand}`;
}

// ------------------------------------------------------------------- index

function isMeta(v: unknown): v is SnapshotMeta {
  if (!v || typeof v !== "object") return false;
  const m = v as Record<string, unknown>;
  return (
    typeof m.id === "string" &&
    typeof m.projectId === "string" &&
    typeof m.createdAt === "number" &&
    typeof m.sizeBytes === "number" &&
    typeof m.checksum === "string"
  );
}

function sortNewestFirst(metas: SnapshotMeta[]): SnapshotMeta[] {
  return [...metas].sort((a, b) => b.createdAt - a.createdAt || (a.id < b.id ? 1 : -1));
}

/** Rebuild the index from snapshot envelopes (index lost/corrupt). */
function rebuildIndex(store: Storage, projectId: string): SnapshotMeta[] {
  const prefix = snapPrefix(projectId);
  const metas: SnapshotMeta[] = [];
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i);
    if (!key || !key.startsWith(prefix)) continue;
    try {
      const env = JSON.parse(store.getItem(key) || "null") as { meta?: unknown } | null;
      if (env && isMeta(env.meta) && env.meta.projectId === projectId) metas.push(env.meta);
    } catch {
      /* unreadable envelope — prune will drop the orphan */
    }
  }
  return sortNewestFirst(metas);
}

function readIndex(store: Storage, projectId: string): SnapshotMeta[] {
  try {
    const raw = store.getItem(indexKey(projectId));
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        return sortNewestFirst(parsed.filter(isMeta).filter((m) => m.projectId === projectId));
      }
    }
  } catch {
    /* fall through to rebuild */
  }
  return rebuildIndex(store, projectId);
}

function writeIndex(store: Storage, projectId: string, metas: SnapshotMeta[]): void {
  try {
    if (metas.length === 0) store.removeItem(indexKey(projectId));
    else store.setItem(indexKey(projectId), JSON.stringify(sortNewestFirst(metas)));
  } catch {
    /* index is a cache of the envelopes; rebuildIndex recovers it */
  }
}

// -------------------------------------------------------------------- save

/**
 * Save a snapshot of `data` for `projectId`, then prune. Returns the
 * snapshot meta, the existing meta when deduped, or null when storage
 * is unavailable / the payload is not serializable / quota could not be
 * freed even after evicting every older snapshot.
 */
export function saveProjectSnapshot<T>(
  projectId: string,
  data: T,
  options: SaveSnapshotOptions = {},
): SnapshotMeta | null {
  const store = storage();
  if (!store || !projectId) return null;

  let payload: string;
  try {
    payload = JSON.stringify(data) ?? "null";
  } catch {
    return null; // circular structure etc. — caller's bug, don't throw
  }

  const now = Date.now();
  const sum = checksum(payload);
  const existing = readIndex(store, projectId);

  if (options.dedupe !== false && existing[0]?.checksum === sum) {
    return existing[0];
  }

  const meta: SnapshotMeta = {
    id: newSnapshotId(now),
    projectId,
    label: options.label?.trim() ? options.label.trim() : null,
    reason: options.reason ?? "autosave",
    createdAt: now,
    sizeBytes: byteLength(payload),
    checksum: sum,
  };
  const envelope = `{"v":1,"meta":${JSON.stringify(meta)},"data":${payload}}`;
  const key = snapKey(projectId, meta.id);

  try {
    store.setItem(key, envelope);
  } catch (err) {
    if (!isQuotaError(err)) return null;
    // Free space oldest-first (never the snapshot being written) and
    // retry after each eviction until it fits or nothing is left.
    const oldestFirst = [...existing].reverse();
    let freed = false;
    for (const victim of oldestFirst) {
      store.removeItem(snapKey(projectId, victim.id));
      try {
        store.setItem(key, envelope);
        freed = true;
        break;
      } catch (retryErr) {
        if (!isQuotaError(retryErr)) return null;
      }
    }
    if (!freed) return null;
  }

  writeIndex(store, projectId, [meta, ...existing.filter((m) => store.getItem(snapKey(projectId, m.id)) !== null)]);
  pruneProjectSnapshots(projectId, options);
  // Prune never removes the newest, so `meta` survives; return it as-is.
  return meta;
}

// ------------------------------------------------------- list / get / restore

/** Restore list: snapshot metadata, newest first. No payload parsing. */
export function listProjectSnapshots(projectId: string): SnapshotMeta[] {
  const store = storage();
  if (!store || !projectId) return [];
  // Hide index entries whose payload vanished (manual clear, eviction).
  return readIndex(store, projectId).filter((m) => store.getItem(snapKey(projectId, m.id)) !== null);
}

export function getProjectSnapshot<T>(projectId: string, snapshotId: string): ProjectSnapshot<T> | null {
  const store = storage();
  if (!store || !projectId || !snapshotId) return null;
  try {
    const raw = store.getItem(snapKey(projectId, snapshotId));
    if (!raw) return null;
    const env = JSON.parse(raw) as { meta?: unknown; data?: T } | null;
    if (!env || !isMeta(env.meta) || env.meta.projectId !== projectId) return null;
    return { ...env.meta, data: env.data as T };
  } catch {
    return null;
  }
}

export function getLatestProjectSnapshot<T>(projectId: string): ProjectSnapshot<T> | null {
  const [latest] = listProjectSnapshots(projectId);
  return latest ? getProjectSnapshot<T>(projectId, latest.id) : null;
}

/**
 * Restore a snapshot's payload. Pass `currentData` to first stash the
 * live project as a "restore-point" snapshot, so restoring is undoable.
 * Returns null when the snapshot is missing/corrupt.
 */
export function restoreProjectSnapshot<T>(
  projectId: string,
  snapshotId: string,
  options: { currentData?: T; label?: string } = {},
): T | null {
  const snapshot = getProjectSnapshot<T>(projectId, snapshotId);
  if (!snapshot) return null;
  if (options.currentData !== undefined) {
    saveProjectSnapshot(projectId, options.currentData, {
      reason: "restore-point",
      label: options.label ?? "Before restore",
    });
  }
  return snapshot.data;
}

// ------------------------------------------------------------------ delete

export function deleteProjectSnapshot(projectId: string, snapshotId: string): boolean {
  const store = storage();
  if (!store || !projectId || !snapshotId) return false;
  const metas = readIndex(store, projectId);
  const existed = store.getItem(snapKey(projectId, snapshotId)) !== null;
  store.removeItem(snapKey(projectId, snapshotId));
  writeIndex(store, projectId, metas.filter((m) => m.id !== snapshotId));
  return existed;
}

export function clearProjectSnapshots(projectId: string): number {
  const store = storage();
  if (!store || !projectId) return 0;
  const prefix = snapPrefix(projectId);
  const keys: string[] = [];
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i);
    if (key && key.startsWith(prefix)) keys.push(key);
  }
  keys.forEach((k) => store.removeItem(k));
  store.removeItem(indexKey(projectId));
  return keys.length;
}

// ------------------------------------------------------------------- prune

/**
 * Enforce count / age / byte limits, evicting oldest first, and sweep
 * orphan payloads + dangling index entries. The newest snapshot is
 * never evicted. Safe to call on app start and after every save (save
 * already does).
 */
export function pruneProjectSnapshots(projectId: string, options: PruneOptions = {}): PruneResult {
  const store = storage();
  const result: PruneResult = { kept: 0, removedIds: [], bytesFreed: 0 };
  if (!store || !projectId) return result;

  const maxSnapshots = Math.max(1, options.maxSnapshots ?? DEFAULT_MAX_SNAPSHOTS);
  const maxAgeMs = options.maxAgeMs ?? DEFAULT_MAX_AGE_MS;
  const maxTotalBytes = options.maxTotalBytes ?? DEFAULT_MAX_TOTAL_BYTES;
  const cutoff = Date.now() - maxAgeMs;

  const metas = readIndex(store, projectId); // newest first
  const knownIds = new Set(metas.map((m) => m.id));

  // Orphan payloads (not in index) and dangling entries (no payload).
  const prefix = snapPrefix(projectId);
  for (let i = store.length - 1; i >= 0; i--) {
    const key = store.key(i);
    if (!key || !key.startsWith(prefix)) continue;
    const id = key.slice(prefix.length);
    if (!knownIds.has(id)) {
      result.bytesFreed += byteLength(store.getItem(key) || "");
      store.removeItem(key);
      result.removedIds.push(id);
    }
  }

  const live = metas.filter((m) => store.getItem(snapKey(projectId, m.id)) !== null);
  for (const m of metas) {
    if (!live.includes(m)) result.removedIds.push(m.id);
  }

  const kept: SnapshotMeta[] = [];
  let totalBytes = 0;
  live.forEach((meta, idx) => {
    const isNewest = idx === 0;
    const overCount = kept.length >= maxSnapshots;
    const overAge = meta.createdAt < cutoff;
    const overBytes = totalBytes + meta.sizeBytes > maxTotalBytes;
    if (!isNewest && (overCount || overAge || overBytes)) {
      store.removeItem(snapKey(projectId, meta.id));
      result.removedIds.push(meta.id);
      result.bytesFreed += meta.sizeBytes;
    } else {
      kept.push(meta);
      totalBytes += meta.sizeBytes;
    }
  });

  result.kept = kept.length;
  writeIndex(store, projectId, kept);
  return result;
}

/** Every project with snapshots on this device, most recent first. */
export function listAutosavedProjects(): AutosavedProjectSummary[] {
  const store = storage();
  if (!store) return [];
  const byProject = new Map<string, AutosavedProjectSummary>();
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i);
    if (!key || !key.startsWith(PREFIX) || !key.endsWith(":index")) continue;
    let projectId: string;
    try {
      projectId = decodeURIComponent(key.slice(PREFIX.length, -":index".length));
    } catch {
      continue;
    }
    const metas = listProjectSnapshots(projectId);
    if (metas.length === 0) continue;
    byProject.set(projectId, {
      projectId,
      snapshotCount: metas.length,
      latestAt: metas[0].createdAt,
      totalBytes: metas.reduce((sum, m) => sum + m.sizeBytes, 0),
    });
  }
  return [...byProject.values()].sort((a, b) => b.latestAt - a.latestAt);
}

/** Prune every autosaved project (e.g. once on app start). */
export function pruneAllProjectSnapshots(options: PruneOptions = {}): PruneResult {
  const total: PruneResult = { kept: 0, removedIds: [], bytesFreed: 0 };
  for (const { projectId } of listAutosavedProjects()) {
    const r = pruneProjectSnapshots(projectId, options);
    total.kept += r.kept;
    total.removedIds.push(...r.removedIds);
    total.bytesFreed += r.bytesFreed;
  }
  return total;
}

// ------------------------------------------------------- debounced autosaver

export interface ProjectAutosaver<T> {
  /** Queue `data` for saving; resets the debounce timer. Latest wins. */
  schedule: (data: T, label?: string | null) => void;
  /** Save any pending data now. Returns the meta, or null if nothing
   *  was pending / the save failed. Call on unmount / beforeunload. */
  flush: () => SnapshotMeta | null;
  /** Drop pending data without saving. */
  cancel: () => void;
  hasPending: () => boolean;
  lastSavedAt: () => number | null;
  dispose: () => void;
}

export interface AutosaverOptions extends PruneOptions {
  /** Quiet period before saving (default 1500 ms). */
  debounceMs?: number;
  /** Save at least this often during continuous editing (default 30 s).
   *  Set 0/Infinity to disable. */
  maxWaitMs?: number;
  onSaved?: (meta: SnapshotMeta) => void;
  onError?: () => void;
}

export function createProjectAutosaver<T>(projectId: string, options: AutosaverOptions = {}): ProjectAutosaver<T> {
  const debounceMs = options.debounceMs ?? 1500;
  const maxWaitMs = options.maxWaitMs ?? 30_000;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending: { data: T; label: string | null } | null = null;
  let firstPendingAt: number | null = null;
  let lastSaved: number | null = null;
  let disposed = false;

  const clearTimer = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };

  const flush = (): SnapshotMeta | null => {
    clearTimer();
    if (!pending) return null;
    const { data, label } = pending;
    pending = null;
    firstPendingAt = null;
    const meta = saveProjectSnapshot(projectId, data, { ...options, label, reason: "autosave" });
    if (meta) {
      lastSaved = meta.createdAt;
      options.onSaved?.(meta);
    } else {
      options.onError?.();
    }
    return meta;
  };

  return {
    schedule(data, label = null) {
      if (disposed) return;
      pending = { data, label };
      if (firstPendingAt === null) firstPendingAt = Date.now();
      clearTimer();
      const waited = Date.now() - firstPendingAt;
      const delay =
        maxWaitMs > 0 && Number.isFinite(maxWaitMs)
          ? Math.max(0, Math.min(debounceMs, maxWaitMs - waited))
          : debounceMs;
      timer = setTimeout(flush, delay);
    },
    flush,
    cancel() {
      clearTimer();
      pending = null;
      firstPendingAt = null;
    },
    hasPending: () => pending !== null,
    lastSavedAt: () => lastSaved,
    dispose() {
      disposed = true;
      clearTimer();
      pending = null;
      firstPendingAt = null;
    },
  };
}

/**
 * Notify when another tab changes this project's snapshots (storage
 * event). Returns an unsubscribe function.
 */
export function onProjectSnapshotsChanged(projectId: string, callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const idx = indexKey(projectId);
  const prefix = snapPrefix(projectId);
  const handler = (e: StorageEvent) => {
    if (e.key === null || e.key === idx || e.key.startsWith(prefix)) callback();
  };
  window.addEventListener("storage", handler);
  return () => window.removeEventListener("storage", handler);
}
