// storageCleanup.ts — model download OFF by default (user order 2026-12-30).
// Subtitle Muse nije bosabe; phone-e Whisper model lagbe na.
// Load-ei purono model cache (297MB lesson) delete — opt-in toggle
// session-only, tai protibar load-e default off + cache clear.
import {clearVideoFile} from './mediaStore';
const MODEL_CACHE=/(whisper|transformers|huggingface|xenova|\.onnx($|\?)|tokenizer|model)/i;
export async function cleanupOldCaches():Promise<number>{
 let removed=0;
 try{
  for(const name of await caches.keys()){
   const cache=await caches.open(name);
   for(const req of await cache.keys()){
    if(MODEL_CACHE.test(req.url)||MODEL_CACHE.test(name)){await cache.delete(req);removed++;}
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
