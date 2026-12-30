/** Refresh persist: video file IndexedDB-te, edit state localStorage-e.
 *  Refresh dile homepage na, oi step/edit-ei fire ashe. */
const DB = 'atlas-video-editor', STORE = 'project', KEY = 'current';
export const STATE_KEY = 'atlas-cutmaster-project-v1';

function openDb(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore(STORE); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
export async function saveProjectFile(file: File): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((res, rej) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(file, KEY);
      tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error);
    });
    db.close();
  } catch { /* storage na thakle session-ei cholbe */ }
}
export async function loadProjectFile(): Promise<File | null> {
  try {
    const db = await openDb();
    const f = await new Promise<any>((res, rej) => {
      const rq = db.transaction(STORE).objectStore(STORE).get(KEY);
      rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error);
    });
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
