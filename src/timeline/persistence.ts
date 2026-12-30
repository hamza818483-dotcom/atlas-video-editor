import {stripBlobUrls} from './compound.ts';
import { migrateTimeline, type TimelineMedia, type TimelineState } from './schema.ts';

const DB_NAME = 'atlas-video-editor-timeline';
const DB_VERSION = 1;
const PROJECTS = 'projects';
const MEDIA = 'media';
let opening: Promise<IDBDatabase> | undefined;

function openDB(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('IndexedDB unavailable'));
  if (opening) return opening;
  opening = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(PROJECTS)) db.createObjectStore(PROJECTS, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(MEDIA)) db.createObjectStore(MEDIA, { keyPath: 'id' });
    };
    request.onsuccess = () => { const db = request.result; db.onversionchange = () => db.close(); resolve(db); };
    request.onerror = () => reject(request.error ?? new Error('IndexedDB open failed'));
    request.onblocked = () => reject(new Error('IndexedDB upgrade blocked by another tab'));
  }).catch(error => { opening = undefined; throw error; });
  return opening!;
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'));
  });
}
function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
  });
}
function serializable(state: TimelineState): TimelineState {
  return { ...state, clips: stripBlobUrls(state.clips) as TimelineState['clips'] };
}

export interface StoredTimeline { id: string; state: TimelineState; updatedAt: number }
export async function saveTimelineProject(id: string, state: TimelineState): Promise<void> {
  const db = await openDB(); const tx = db.transaction(PROJECTS, 'readwrite');
  tx.objectStore(PROJECTS).put({ id, state: serializable(state), updatedAt: Date.now() } satisfies StoredTimeline);
  await transactionDone(tx);
}
export async function loadTimelineProject(id: string): Promise<StoredTimeline | null> {
  const db = await openDB(); const tx = db.transaction(PROJECTS, 'readonly');
  const value = await requestResult(tx.objectStore(PROJECTS).get(id)) as StoredTimeline | undefined;
  return value ? { ...value, state: migrateTimeline(value.state) } : null;
}
export async function putMediaFile(file: File, id = 'media-' + (crypto.randomUUID?.() ?? Date.now().toString(36)), duration?:number): Promise<TimelineMedia> {
  const meta: TimelineMedia = { id, name: file.name, mime: file.type, size: file.size, lastModified: file.lastModified };
  const db = await openDB(); const tx = db.transaction(MEDIA, 'readwrite');
  if(typeof window!=='undefined'&&window.innerWidth<1024){
    const all=await requestResult(tx.objectStore(MEDIA).getAll()) as StoredMediaFile[];
    const used=all.filter(a=>a.id!==id).reduce((sum,a)=>sum+(a.blob?.size??a.size??0),0);
    if(used+file.size>25*1048576){tx.abort();throw new Error('Phone media cache limit (25 MB); file is available in this tab only. Relink after reload.')}
  }
  tx.objectStore(MEDIA).put({ ...meta, blob: file, duration, savedAt:Date.now() }); await transactionDone(tx); return meta;
}
export interface StoredMediaFile extends TimelineMedia{blob:Blob;duration?:number;savedAt?:number}
export async function listMediaFiles():Promise<StoredMediaFile[]>{
 const db=await openDB(),tx=db.transaction(MEDIA,'readonly');
 const all=await requestResult(tx.objectStore(MEDIA).getAll()) as StoredMediaFile[];
 return all.filter(v=>v.blob instanceof Blob);
}
export async function getMediaBlob(id: string): Promise<Blob | null> {
  const db = await openDB(); const tx = db.transaction(MEDIA, 'readonly');
  const value = await requestResult(tx.objectStore(MEDIA).get(id)) as { blob?: Blob } | undefined;
  return value?.blob instanceof Blob ? value.blob : null;
}
export async function relinkMediaFile(id: string, file: File): Promise<TimelineMedia> {
  if (!id.trim()) throw new Error('Media ID is required');
  return putMediaFile(file, id);
}
export async function deleteMediaFile(id: string): Promise<void> {
  const db = await openDB(); const tx = db.transaction(MEDIA, 'readwrite');
  tx.objectStore(MEDIA).delete(id); await transactionDone(tx);
}
