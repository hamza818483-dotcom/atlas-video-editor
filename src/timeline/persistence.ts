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
  return { ...state, clips: state.clips.map(c => c.src?.startsWith('blob:') ? { ...c, src: undefined } : c) };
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
export async function putMediaFile(file: File, id = 'media-' + (crypto.randomUUID?.() ?? Date.now().toString(36))): Promise<TimelineMedia> {
  const meta: TimelineMedia = { id, name: file.name, mime: file.type, size: file.size, lastModified: file.lastModified };
  const db = await openDB(); const tx = db.transaction(MEDIA, 'readwrite');
  tx.objectStore(MEDIA).put({ ...meta, blob: file }); await transactionDone(tx); return meta;
}
export async function getMediaBlob(id: string): Promise<Blob | null> {
  const db = await openDB(); const tx = db.transaction(MEDIA, 'readonly');
  const value = await requestResult(tx.objectStore(MEDIA).get(id)) as { blob?: Blob } | undefined;
  return value?.blob instanceof Blob ? value.blob : null;
}
export async function relinkMediaFile(id: string, file: File): Promise<TimelineMedia> {
  const db = await openDB(); const read = db.transaction(MEDIA, 'readonly');
  const old = await requestResult(read.objectStore(MEDIA).get(id)) as TimelineMedia | undefined;
  if (!old) throw new Error('Media ID not found');
  return putMediaFile(file, id);
}
export async function deleteMediaFile(id: string): Promise<void> {
  const db = await openDB(); const tx = db.transaction(MEDIA, 'readwrite');
  tx.objectStore(MEDIA).delete(id); await transactionDone(tx);
}
