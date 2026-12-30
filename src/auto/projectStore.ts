/**
 * projectStore — autosave + "My videos" list for the Auto editor.
 *
 * Everything lives in localStorage (no backend, no account):
 *  - the My-videos list  (one record per saved video project)
 *  - a single autosave draft (the work currently open, recovered on reload)
 *
 * Typical use:
 *   autosaveProject({ id, title, data })   // debounced; upserts into the list
 *   const videos = listMyVideos();          // newest first
 *   const draft  = loadAutosaveDraft();     // restore unsaved work on start
 *   deleteMyVideo(id);                      // returns the record (for Undo)
 *   restoreMyVideo(record);                 // undo a delete
 *
 * Reads are defensive: corrupt JSON, private-mode storage, quota errors and
 * server-side rendering all degrade to "empty list / save failed" instead of
 * throwing. The legacy CutMaster list (`atlas-cutmaster:my-videos:v1`, items
 * shaped {id,title,createdAt,updatedAt}) is merged in read-only, so videos
 * saved there show up here too; the first write migrates them into the
 * current key.
 */

export interface StoredVideoProject<TData = unknown> {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  /** The editor project payload (scenes, script, settings, …). */
  data: TData;
  /** Optional small preview (data URL or http(s) URL). Keep it tiny. */
  thumbnail?: string;
  /** Optional rendered/exported video URL, once available. */
  videoUrl?: string;
  durationSec?: number;
  status?: 'draft' | 'rendering' | 'ready' | 'failed';
}

export type MyVideo<TData = unknown> = StoredVideoProject<TData>;

export interface SaveProjectInput<TData = unknown> {
  id?: string;
  title?: string;
  /** Alias for `title` (the main editor's Project shape uses `name`). */
  name?: string;
  data?: TData;
  thumbnail?: string;
  videoUrl?: string;
  durationSec?: number;
  status?: StoredVideoProject<TData>['status'];
  createdAt?: number;
}

export interface AutosaveResult<TData = unknown> {
  ok: boolean;
  project: StoredVideoProject<TData> | null;
  savedAt: number | null;
  error?: string;
}

export const MY_VIDEOS_KEY = 'atlas-auto:my-videos:v1';
export const AUTOSAVE_DRAFT_KEY = 'atlas-auto:autosave-draft:v1';
const LEGACY_MY_VIDEOS_KEY = 'atlas-cutmaster:my-videos:v1';
const CHANGE_EVENT = 'atlas-auto:my-videos-changed';
const MAX_PROJECTS = 100;
const DEFAULT_AUTOSAVE_DELAY_MS = 800;

/* ------------------------------------------------------------------ utils */

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function newProjectId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function asFiniteNumber(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

/** Coerce anything vaguely project-shaped into a record, or null. */
function normalizeProject<TData>(value: unknown): StoredVideoProject<TData> | null {
  if (!isRecord(value)) return null;
  const titleRaw = typeof value.title === 'string' ? value.title : value.name;
  if (typeof titleRaw !== 'string' && value.data === undefined) return null;
  const now = Date.now();
  const createdAt = asFiniteNumber(value.createdAt, now);
  const project: StoredVideoProject<TData> = {
    id: typeof value.id === 'string' && value.id ? value.id : newProjectId(),
    title: (typeof titleRaw === 'string' && titleRaw.trim()) || 'Untitled video',
    createdAt,
    updatedAt: asFiniteNumber(value.updatedAt, createdAt),
    // Legacy list items have no payload; a bare editor Project is its own data.
    data: (value.data !== undefined ? value.data : null) as TData,
  };
  if (typeof value.thumbnail === 'string') project.thumbnail = value.thumbnail;
  if (typeof value.videoUrl === 'string') project.videoUrl = value.videoUrl;
  if (typeof value.durationSec === 'number' && Number.isFinite(value.durationSec)) {
    project.durationSec = value.durationSec;
  }
  if (
    value.status === 'draft' ||
    value.status === 'rendering' ||
    value.status === 'ready' ||
    value.status === 'failed'
  ) {
    project.status = value.status;
  }
  return project;
}

function parseList<TData>(raw: string | null): StoredVideoProject<TData>[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: StoredVideoProject<TData>[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      const project = normalizeProject<TData>(item);
      if (project && !seen.has(project.id)) {
        seen.add(project.id);
        out.push(project);
      }
    }
    return out;
  } catch {
    return [];
  }
}

function sortNewestFirst<TData>(list: StoredVideoProject<TData>[]): StoredVideoProject<TData>[] {
  return [...list].sort((a, b) => b.updatedAt - a.updatedAt || b.createdAt - a.createdAt);
}

/* ------------------------------------------------------- change listeners */

type Listener = (videos: StoredVideoProject[]) => void;
const listeners = new Set<Listener>();

function emitChange(): void {
  const videos = listMyVideos();
  listeners.forEach((fn) => {
    try {
      fn(videos);
    } catch {
      /* a broken listener must not break saving */
    }
  });
  try {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: { videos } }));
    }
  } catch {
    /* ignore */
  }
}

/**
 * Subscribe to list changes (this tab's writes and other tabs via the
 * `storage` event). Returns an unsubscribe function.
 */
export function subscribeMyVideos(listener: Listener): () => void {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === MY_VIDEOS_KEY || e.key === LEGACY_MY_VIDEOS_KEY || e.key === null) {
      try {
        listener(listMyVideos());
      } catch {
        /* ignore */
      }
    }
  };
  if (typeof window !== 'undefined') window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    if (typeof window !== 'undefined') window.removeEventListener('storage', onStorage);
  };
}

/* ------------------------------------------------------------------- read */

/** Every saved video, newest first. Legacy CutMaster items are merged in. */
export function listMyVideos<TData = unknown>(): StoredVideoProject<TData>[] {
  const store = storage();
  if (!store) return [];
  try {
    const current = parseList<TData>(store.getItem(MY_VIDEOS_KEY));
    const ids = new Set(current.map((p) => p.id));
    const legacy = parseList<TData>(store.getItem(LEGACY_MY_VIDEOS_KEY)).filter(
      (p) => !ids.has(p.id),
    );
    return sortNewestFirst([...current, ...legacy]);
  } catch {
    return [];
  }
}

export const getMyVideos = listMyVideos;
export const loadMyVideos = listMyVideos;

export function getMyVideo<TData = unknown>(id: string): StoredVideoProject<TData> | null {
  return listMyVideos<TData>().find((p) => p.id === id) ?? null;
}

export const loadProject = getMyVideo;
export const getProject = getMyVideo;

/* ------------------------------------------------------------------ write */

/**
 * Persist the whole list. On quota errors, oldest projects are dropped one
 * at a time (never `keepId`) and the write retried, so a huge thumbnail or
 * payload costs old entries instead of the save itself.
 */
function writeList<TData>(list: StoredVideoProject<TData>[], keepId?: string): boolean {
  const store = storage();
  if (!store) return false;
  let attempt = sortNewestFirst(list).slice(0, MAX_PROJECTS);
  for (;;) {
    try {
      store.setItem(MY_VIDEOS_KEY, JSON.stringify(attempt));
      return true;
    } catch {
      const dropAt = [...attempt].reverse().findIndex((p) => p.id !== keepId);
      if (dropAt === -1 || attempt.length <= 1) return false;
      attempt = attempt.filter((_, i) => i !== attempt.length - 1 - dropAt);
    }
  }
}

/**
 * Insert or update a video in the My-videos list (matched by `id`; a new id
 * is minted when omitted). Returns the stored record, or null if storage is
 * unavailable/full. This is the immediate save — see `autosaveProject` for
 * the debounced version to call on every edit.
 */
export function saveMyVideo<TData = unknown>(
  input: SaveProjectInput<TData>,
): StoredVideoProject<TData> | null {
  const list = listMyVideos<TData>();
  const id = input.id || newProjectId();
  const existing = list.find((p) => p.id === id);
  const now = Date.now();
  const title = (input.title ?? input.name ?? existing?.title ?? '').trim();
  const record: StoredVideoProject<TData> = {
    id,
    title: title || 'Untitled video',
    createdAt: existing?.createdAt ?? input.createdAt ?? now,
    updatedAt: now,
    data: (input.data !== undefined ? input.data : (existing?.data ?? null)) as TData,
  };
  const thumbnail = input.thumbnail ?? existing?.thumbnail;
  if (thumbnail) record.thumbnail = thumbnail;
  const videoUrl = input.videoUrl ?? existing?.videoUrl;
  if (videoUrl) record.videoUrl = videoUrl;
  const durationSec = input.durationSec ?? existing?.durationSec;
  if (durationSec !== undefined) record.durationSec = durationSec;
  const status = input.status ?? existing?.status;
  if (status) record.status = status;

  const next = [record, ...list.filter((p) => p.id !== id)];
  if (!writeList(next, id)) return null;
  emitChange();
  return record;
}

export const saveProject = saveMyVideo;
export const upsertMyVideo = saveMyVideo;
export const createMyVideo = saveMyVideo;

/** Rename a saved video. Returns the updated record, or null if not found. */
export function renameMyVideo<TData = unknown>(
  id: string,
  title: string,
): StoredVideoProject<TData> | null {
  const existing = getMyVideo<TData>(id);
  if (!existing || !title.trim()) return null;
  return saveMyVideo<TData>({ ...existing, title: title.trim() });
}

/** Duplicate a saved video under a new id ("… copy"). */
export function duplicateMyVideo<TData = unknown>(
  id: string,
): StoredVideoProject<TData> | null {
  const existing = getMyVideo<TData>(id);
  if (!existing) return null;
  const now = Date.now();
  return saveMyVideo<TData>({
    ...existing,
    id: newProjectId(),
    title: `${existing.title} copy`,
    createdAt: now,
  });
}

/* ----------------------------------------------------------------- delete */

/**
 * Delete one video from the list. Returns the deleted record (truthy) so the
 * UI can offer Undo via `restoreMyVideo`, or null when the id is unknown or
 * storage is unavailable.
 */
export function deleteMyVideo<TData = unknown>(id: string): StoredVideoProject<TData> | null {
  const list = listMyVideos<TData>();
  const target = list.find((p) => p.id === id);
  if (!target) return null;
  if (!writeList(list.filter((p) => p.id !== id))) return null;
  // Deleting the open project also drops its autosave draft, so a reload
  // does not resurrect it.
  const draft = loadAutosaveDraft<TData>();
  if (draft?.id === id) clearAutosaveDraft();
  emitChange();
  return target;
}

export const deleteProject = deleteMyVideo;
export const removeMyVideo = deleteMyVideo;
export const removeProject = deleteMyVideo;

/** Delete several videos at once. Returns the records that were removed. */
export function deleteMyVideos<TData = unknown>(ids: string[]): StoredVideoProject<TData>[] {
  const wanted = new Set(ids);
  const list = listMyVideos<TData>();
  const removed = list.filter((p) => wanted.has(p.id));
  if (removed.length === 0) return [];
  if (!writeList(list.filter((p) => !wanted.has(p.id)))) return [];
  const draft = loadAutosaveDraft<TData>();
  if (draft && wanted.has(draft.id)) clearAutosaveDraft();
  emitChange();
  return removed;
}

/** Undo a delete: put a previously deleted record back (keeps its dates). */
export function restoreMyVideo<TData = unknown>(
  record: StoredVideoProject<TData>,
): StoredVideoProject<TData> | null {
  const normalized = normalizeProject<TData>(record);
  if (!normalized) return null;
  const list = listMyVideos<TData>().filter((p) => p.id !== normalized.id);
  if (!writeList([normalized, ...list], normalized.id)) return null;
  emitChange();
  return normalized;
}

/** Remove every saved video (and the autosave draft). */
export function clearMyVideos(): boolean {
  const store = storage();
  if (!store) return false;
  try {
    store.removeItem(MY_VIDEOS_KEY);
    store.removeItem(LEGACY_MY_VIDEOS_KEY);
    store.removeItem(AUTOSAVE_DRAFT_KEY);
  } catch {
    return false;
  }
  emitChange();
  return true;
}

/* ------------------------------------------------------- autosave (draft) */

/**
 * Save the currently-open work as the autosave draft (immediate write).
 * The draft is separate from the My-videos list: it exists so a reload or
 * crash mid-edit loses nothing, even before the video is "saved".
 */
export function saveAutosaveDraft<TData = unknown>(
  input: SaveProjectInput<TData>,
): StoredVideoProject<TData> | null {
  const store = storage();
  if (!store) return null;
  const previous = loadAutosaveDraft<TData>();
  const sameProject = input.id && previous?.id === input.id;
  const now = Date.now();
  const record: StoredVideoProject<TData> = {
    id: input.id || previous?.id || newProjectId(),
    title: (input.title ?? input.name ?? previous?.title ?? '').trim() || 'Untitled video',
    createdAt: sameProject ? previous.createdAt : (input.createdAt ?? now),
    updatedAt: now,
    data: (input.data !== undefined ? input.data : (previous?.data ?? null)) as TData,
  };
  if (input.thumbnail ?? previous?.thumbnail) {
    record.thumbnail = input.thumbnail ?? previous?.thumbnail;
  }
  if (input.videoUrl ?? previous?.videoUrl) record.videoUrl = input.videoUrl ?? previous?.videoUrl;
  if (input.durationSec ?? previous?.durationSec) {
    record.durationSec = input.durationSec ?? previous?.durationSec;
  }
  if (input.status ?? previous?.status) record.status = input.status ?? previous?.status;
  try {
    store.setItem(AUTOSAVE_DRAFT_KEY, JSON.stringify(record));
    return record;
  } catch {
    return null;
  }
}

/** The autosaved work-in-progress, or null when there is none. */
export function loadAutosaveDraft<TData = unknown>(): StoredVideoProject<TData> | null {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(AUTOSAVE_DRAFT_KEY);
    if (!raw) return null;
    return normalizeProject<TData>(JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

export const loadDraft = loadAutosaveDraft;

export function clearAutosaveDraft(): void {
  try {
    storage()?.removeItem(AUTOSAVE_DRAFT_KEY);
  } catch {
    /* ignore */
  }
}

/* ----------------------------------------------------- autosave (debounced) */

export interface Autosaver<TData = unknown> {
  /** Queue an autosave; rapid calls collapse into one write after `delayMs`. */
  schedule: (input: SaveProjectInput<TData>) => Promise<AutosaveResult<TData>>;
  /** Write any queued autosave right now. */
  flush: () => Promise<AutosaveResult<TData> | null>;
  /** Drop any queued autosave without writing. */
  cancel: () => void;
  readonly pending: boolean;
  readonly lastSavedAt: number | null;
}

/**
 * A debounced autosaver: writes the draft AND upserts the My-videos list,
 * so "My videos" always reflects the latest edit. `onSaved` fires after each
 * actual write (for an "Autosaved 12:03" indicator); `onError` on failure.
 */
export function createAutosaver<TData = unknown>(options?: {
  delayMs?: number;
  onSaved?: (result: AutosaveResult<TData>) => void;
  onError?: (result: AutosaveResult<TData>) => void;
}): Autosaver<TData> {
  const delayMs = options?.delayMs ?? DEFAULT_AUTOSAVE_DELAY_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let queued: SaveProjectInput<TData> | null = null;
  let waiters: Array<(r: AutosaveResult<TData>) => void> = [];
  let lastSavedAt: number | null = null;

  const run = (): AutosaveResult<TData> => {
    const input = queued;
    queued = null;
    if (!input) return { ok: true, project: null, savedAt: lastSavedAt };
    const draft = saveAutosaveDraft<TData>(input);
    const project = saveMyVideo<TData>({ ...input, id: input.id ?? draft?.id });
    const ok = project !== null;
    if (ok) lastSavedAt = Date.now();
    const result: AutosaveResult<TData> = {
      ok,
      project: project ?? draft,
      savedAt: ok ? lastSavedAt : null,
      ...(ok ? {} : { error: 'Browser storage is unavailable or full.' }),
    };
    if (ok) options?.onSaved?.(result);
    else options?.onError?.(result);
    return result;
  };

  const settle = (result: AutosaveResult<TData>) => {
    const pending = waiters;
    waiters = [];
    pending.forEach((resolve) => resolve(result));
  };

  return {
    schedule(input) {
      queued = { ...queued, ...input };
      if (timer !== undefined) clearTimeout(timer);
      const promise = new Promise<AutosaveResult<TData>>((resolve) => waiters.push(resolve));
      timer = setTimeout(() => {
        timer = undefined;
        settle(run());
      }, delayMs);
      return promise;
    },
    async flush() {
      if (timer !== undefined) {
        clearTimeout(timer);
        timer = undefined;
      }
      if (!queued) return null;
      const result = run();
      settle(result);
      return result;
    },
    cancel() {
      if (timer !== undefined) clearTimeout(timer);
      timer = undefined;
      queued = null;
      settle({ ok: false, project: null, savedAt: lastSavedAt, error: 'Autosave cancelled.' });
    },
    get pending() {
      return queued !== null;
    },
    get lastSavedAt() {
      return lastSavedAt;
    },
  };
}

/** Shared autosaver for the editor — call on every edit. */
export const projectAutosaver = createAutosaver();

/**
 * Debounced autosave (draft + My-videos list) via the shared autosaver.
 * The promise resolves after the actual write; superseded calls resolve with
 * the same result as the write that replaced them.
 */
export function autosaveProject<TData = unknown>(
  input: SaveProjectInput<TData>,
): Promise<AutosaveResult<TData>> {
  return (projectAutosaver as Autosaver<TData>).schedule(input);
}

/** Flush a pending autosave immediately (e.g. before export / page hide). */
export function flushAutosave(): Promise<AutosaveResult | null> {
  return projectAutosaver.flush();
}

if (typeof window !== 'undefined') {
  // Best-effort: don't lose the last <1s of edits when the tab closes.
  window.addEventListener('pagehide', () => {
    void projectAutosaver.flush();
  });
}

/* ------------------------------------------------------------ store object */

/** Object-style access to the same functions, for callers that prefer it. */
export const projectStore = {
  list: listMyVideos,
  get: getMyVideo,
  save: saveMyVideo,
  rename: renameMyVideo,
  duplicate: duplicateMyVideo,
  delete: deleteMyVideo,
  deleteMany: deleteMyVideos,
  restore: restoreMyVideo,
  clear: clearMyVideos,
  autosave: autosaveProject,
  flushAutosave,
  saveDraft: saveAutosaveDraft,
  loadDraft: loadAutosaveDraft,
  clearDraft: clearAutosaveDraft,
  subscribe: subscribeMyVideos,
  createAutosaver,
  newId: newProjectId,
  keys: { myVideos: MY_VIDEOS_KEY, autosaveDraft: AUTOSAVE_DRAFT_KEY },
};

export default projectStore;
