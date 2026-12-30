// storageCleanup.ts — cache bloat fix (297MB lesson).
// Ekta-i model cache thakbe: Xenova/whisper-small quantized (q8).
// Purono base model / fp32 file / onno cache load-ei delete.
import {clearVideoFile} from './mediaStore';
const KEEP=/whisper-small/i;
const DROP_FILE=/(whisper-(base|tiny|medium|large)|encoder_model\.onnx$|decoder_model(_merged)?\.onnx$)/i;
export async function cleanupOldCaches():Promise<number>{
 let removed=0;
 try{
  for(const name of await caches.keys()){
   const cache=await caches.open(name);
   for(const req of await cache.keys()){
    const url=req.url;
    if(!KEEP.test(url)||DROP_FILE.test(url)){await cache.delete(req);removed++;}
   }
   if(!(await cache.keys()).length)await caches.delete(name);
  }
 }catch{}
 return removed;
}
export async function storageUsageMB():Promise<number|null>{
 try{const e=await navigator.storage.estimate();return e.usage?Math.round(e.usage/1048576):0;}catch{return null;}
}
export async function clearAllStorage():Promise<void>{
 try{for(const name of await caches.keys())await caches.delete(name);}catch{}
 await clearVideoFile();
}
