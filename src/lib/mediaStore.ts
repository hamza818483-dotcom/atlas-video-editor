// mediaStore.ts — uploaded video File blob IndexedDB-te rakha, jate
// reload/refresh-e video + edit haray na. localStorage-e blob rakha jay na.
const DB='atlas-editor-media';const STORE='files';const KEY='current-video';
function openDb():Promise<IDBDatabase>{return new Promise((res,rej)=>{
 const r=indexedDB.open(DB,1);
 r.onupgradeneeded=()=>{r.result.createObjectStore(STORE)};
 r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);})}
export async function saveVideoFile(file:File):Promise<void>{
 if(file.size>25*1048576)return; // phone-minimal cap: boro video persist na
 const db=await openDb();
 await new Promise<void>((res,rej)=>{const tx=db.transaction(STORE,'readwrite');
  tx.objectStore(STORE).put({blob:file,name:file.name,type:file.type,size:file.size,savedAt:Date.now()},KEY);
  tx.oncomplete=()=>res();tx.onerror=()=>rej(tx.error);tx.onabort=()=>rej(tx.error);});
 db.close();}
export async function loadVideoFile():Promise<File|null>{
 try{const db=await openDb();
  const rec=await new Promise<any>((res,rej)=>{const rq=db.transaction(STORE).objectStore(STORE).get(KEY);
   rq.onsuccess=()=>res(rq.result);rq.onerror=()=>rej(rq.error);});
  db.close();
  if(!rec?.blob)return null;
  return new File([rec.blob],rec.name||'video.mp4',{type:rec.type||rec.blob.type||'video/mp4'});
 }catch{return null}}
export async function clearVideoFile():Promise<void>{
 try{const db=await openDb();await new Promise<void>(res=>{const tx=db.transaction(STORE,'readwrite');
  tx.objectStore(STORE).delete(KEY);tx.oncomplete=()=>res();tx.onerror=()=>res();});db.close();}catch{}}
