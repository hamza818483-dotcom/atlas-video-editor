/** Refresh + Saved projects persist.
 *  Current edit refresh-e fire ashe; Home-er Saved list-e ager kaj
 *  video file + JSON shoho thake, click korlei edit abar khule.
 *  Shob browser-er bhitore (IndexedDB), upload hoy na. */
const DB = 'atlas-video-editor', STORE = 'project', KEY = 'current';
const SAVED_STORE = 'saved-projects';
export const STATE_KEY = 'atlas-cutmaster-project-v1';
export const MAX_SAVED_PROJECTS = 6;
/** Site data cap: saved video total 80MB-er beshi na (152MB hoye gechilo). */
export const MAX_SAVED_BYTES = 80 * 1024 * 1024;

export interface SavedProjectMeta {
  id: string;
  title: string;
  fileName: string;
  updatedAt: number;
  sceneCount: number;
  hasJson: boolean;
  fileSize: number;
  /** Boro video cap-er karone rakha hoyni — JSON/state ache, video abar select korte hobe. */
  needsVideo: boolean;
  state: any;
}
interface SavedRecord extends SavedProjectMeta { file?: Blob }

function openDb(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 2);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      if (!db.objectStoreNames.contains(SAVED_STORE)) db.createObjectStore(SAVED_STORE, { keyPath: 'id' });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
const txDone = (tx: IDBTransaction) => new Promise<void>((res, rej) => {
  tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error);
});
const reqDone = <T,>(rq: IDBRequest<T>) => new Promise<T>((res, rej) => {
  rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error);
});

export async function saveProjectFile(file: File): Promise<void> {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(file, KEY);
    await txDone(tx); db.close();
  } catch { /* storage na thakle session-ei cholbe */ }
}
export async function loadProjectFile(): Promise<File | null> {
  try {
    const db = await openDb();
    const f = await reqDone(db.transaction(STORE).objectStore(STORE).get(KEY));
    db.close();
    return f instanceof File ? f : f instanceof Blob ? new File([f], 'video.mp4', { type: f.type }) : null;
  } catch { return null; }
}
export function saveProjectState(state: unknown): void {
  try { localStorage.setItem(STATE_KEY, JSON.stringify(state)); } catch { /* ignore */ }
}
export function loadProjectState(): any | null {
  try { const s = localStorage.getItem(STATE_KEY); return s ? JSON.parse(s) : null; } catch { return null; }
}

/** Saved list-e project rakha: video + pura edit state (JSON shoho).
 *  Max 10ta — purono gula auto bad, phone storage bhore na. */
export async function saveSavedProject(id: string, file: File, state: any): Promise<SavedProjectMeta[]> {
  try {
    const db = await openDb();
    const record: SavedRecord = {
      id,
      title: String(state?.projectTitle || file.name.replace(/\.[^.]+$/, '') || 'Untitled reel'),
      fileName: file.name,
      updatedAt: Date.now(),
      sceneCount: Array.isArray(state?.scenes) ? state.scenes.length : 0,
      hasJson: !!(state?.jsonText && String(state.jsonText).trim()),
      fileSize: file.size,
      needsVideo: file.size > MAX_SAVED_BYTES,
      state,
      file: file.size > MAX_SAVED_BYTES ? undefined : file,
    };
    const tx = db.transaction(SAVED_STORE, 'readwrite');
    tx.objectStore(SAVED_STORE).put(record);
    await txDone(tx); db.close();
    const list = await listSavedProjects();
    let total = 0;
    const keep: SavedProjectMeta[] = [];
    for (const item of list) {
      const bytes = item.needsVideo ? 0 : item.fileSize || 0;
      if (keep.length >= MAX_SAVED_PROJECTS || total + bytes > MAX_SAVED_BYTES) {
        await deleteSavedProject(item.id);
      } else { keep.push(item); total += bytes; }
    }
    return keep;
  } catch { return listSavedProjects().catch(() => []); }
}
export async function listSavedProjects(): Promise<SavedProjectMeta[]> {
  try {
    const db = await openDb();
    const all = await reqDone(db.transaction(SAVED_STORE).objectStore(SAVED_STORE).getAll()) as SavedRecord[];
    db.close();
    return (all || [])
      .map(({ file, ...meta }) => ({ ...meta, fileSize: meta.fileSize || file?.size || 0, needsVideo: meta.needsVideo || !file }))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch { return []; }
}
export async function loadSavedProject(id: string): Promise<{ meta: SavedProjectMeta; file: File | null } | null> {
  try {
    const db = await openDb();
    const rec = await reqDone(db.transaction(SAVED_STORE).objectStore(SAVED_STORE).get(id)) as SavedRecord | undefined;
    db.close();
    if (!rec) return null;
    const { file, ...meta } = rec;
    return {
      meta: { ...meta, fileSize: meta.fileSize || file?.size || 0, needsVideo: meta.needsVideo || !file },
      file: !file ? null : file instanceof File ? file : new File([file], rec.fileName || 'video.mp4', { type: file.type }),
    };
  } catch { return null; }
}
export async function deleteSavedProject(id: string): Promise<SavedProjectMeta[]> {
  try {
    const db = await openDb();
    const tx = db.transaction(SAVED_STORE, 'readwrite');
    tx.objectStore(SAVED_STORE).delete(id);
    await txDone(tx); db.close();
  } catch { /* ignore */ }
  return listSavedProjects();
}

/** Purono duplicate current-file copy muche site data komano. */
export async function clearLegacyProjectFile(): Promise<void> {
  try {
    const db = await openDb();
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(KEY);
    await txDone(tx); db.close();
  } catch { /* ignore */ }
}
