import {listMediaFiles} from '../timeline/persistence';
export type MediaKind='video'|'audio'|'image';
export interface MediaAsset {id:string;name:string;url:string;kind:MediaKind;size:number;duration:number;file?:File}
export function probeMedia(url:string,kind:MediaKind):Promise<number>{
  if(kind==='image')return new Promise((resolve,reject)=>{
    const image=new Image();const done=(error?:Error)=>{clearTimeout(timer);image.onload=null;image.onerror=null;error?reject(error):resolve(4)};
    const timer=setTimeout(()=>done(new Error('Image loading timed out')),10000);
    image.onload=()=>done();image.onerror=()=>done(new Error('Image could not be decoded'));image.src=url;
  });
  return new Promise((resolve,reject)=>{
    const media=document.createElement(kind);media.preload='metadata';
    const done=(error?:Error)=>{clearTimeout(timer);const duration=media.duration;media.onloadedmetadata=null;media.onerror=null;media.removeAttribute('src');media.load();error?reject(error):resolve(duration)};
    const timer=setTimeout(()=>done(new Error('Media metadata timed out')),10000);
    media.onloadedmetadata=()=>Number.isFinite(media.duration)&&media.duration>0?done():done(new Error('Unknown source duration'));
    media.onerror=()=>done(new Error('Unsupported or unreadable media'));media.src=url;
  });
}
export async function makeAsset(file:File):Promise<MediaAsset>{
  const kind=file.type.startsWith('image/')?'image':file.type.startsWith('audio/')?'audio':file.type.startsWith('video/')?'video':null;
  if(!kind)throw new Error('Unsupported media type');
  const url=URL.createObjectURL(file);
  try{return {id:crypto.randomUUID(),name:file.name,url,kind,size:file.size,duration:await probeMedia(url,kind),file}}
  catch(e){URL.revokeObjectURL(url);throw e}
}

function openMediaDB():Promise<IDBDatabase>{
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open('atlas-timeline-media',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('assets',{keyPath:'id'});
    request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
  });
}
export async function storeAsset(asset:MediaAsset){
  if(!asset.file)return;
  const db=await openMediaDB();
  try{await new Promise<void>((resolve,reject)=>{
    const tx=db.transaction('assets','readwrite');
    tx.objectStore('assets').put({id:asset.id,name:asset.name,kind:asset.kind,size:asset.size,duration:asset.duration,file:asset.file});
    tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);
  })}finally{db.close()}
}
export async function restoreAsset(id:string):Promise<MediaAsset|null>{
  const db=await openMediaDB();
  try{return await new Promise((resolve,reject)=>{
    const req=db.transaction('assets','readonly').objectStore('assets').get(id);
    req.onsuccess=()=>{const v=req.result;resolve(v?.file?{...v,url:URL.createObjectURL(v.file)}:null)};
    req.onerror=()=>reject(req.error);
  })}finally{db.close()}
}

/** Restore a browser-local library independently from timeline references. */
async function listLegacyAssets():Promise<MediaAsset[]>{
  const db=await openMediaDB();
  try{return await new Promise((resolve,reject)=>{
    const req=db.transaction('assets','readonly').objectStore('assets').getAll();
    req.onsuccess=()=>resolve(req.result.filter(v=>v?.file instanceof Blob).map(v=>({...v,url:URL.createObjectURL(v.file)})));
    req.onerror=()=>reject(req.error);
  })}finally{db.close()}
}

/** Recover canonical and old library assets, even if unused by the active timeline. */
export async function listStoredAssets():Promise<MediaAsset[]>{
 const canonical=await listMediaFiles().catch(()=>[]);
 const seen=new Set<string>(),out:MediaAsset[]=[];
 for(const row of canonical){
  try{
   const file=row.blob instanceof File?row.blob:new File([row.blob],row.name,{type:row.mime});
   const kind=file.type.startsWith('image/')?'image':file.type.startsWith('video/')?'video':file.type.startsWith('audio/')?'audio':null;if(!kind)continue;
   let asset:MediaAsset;
   if(row.duration&&Number.isFinite(row.duration))asset={id:row.id,name:row.name,url:URL.createObjectURL(file),kind,size:file.size,duration:row.duration,file};
   else asset={...await makeAsset(file),id:row.id};
   seen.add(row.id);out.push(asset);
  }catch{/* broken asset is left for relinking */}
 }
 for(const a of await listLegacyAssets().catch(()=>[])){if(seen.has(a.id))URL.revokeObjectURL(a.url);else out.push(a)}
 return out;
}
