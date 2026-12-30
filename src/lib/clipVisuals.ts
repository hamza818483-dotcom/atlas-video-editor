import type {Clip,ClipTransform,TransformKeyframe,VisualEffect} from '../types';
import {sourceTime} from './composition.ts';

export const DEFAULT_TRANSFORM:ClipTransform={opacity:100,scale:100,x:0,y:0,rotation:0};
export const EFFECT_LIMITS={ 'punch-zoom':[130,160], 'blur-whip':[0,60], 'warm-grade':[0,100], 'light-leak':[0,100], 'white-flash':[0,100], 'background-blur':[0,40] } as const;
export const bounded=(v:unknown,min:number,max:number,fallback:number)=>typeof v==='number'&&Number.isFinite(v)?Math.max(min,Math.min(max,v)):fallback;
export function normalizeTransform(v:any):ClipTransform{
 return {opacity:bounded(v?.opacity,0,100,100),scale:bounded(v?.scale,10,250,100),x:bounded(v?.x,-100,100,0),y:bounded(v?.y,-100,100,0),rotation:bounded(v?.rotation,-180,180,0)};
}
export function normalizeKeyframes(raw:unknown):TransformKeyframe[]{
 if(!Array.isArray(raw))return [];
 const sorted=new Map<number,TransformKeyframe>();
 for(const k of raw.slice(0,500)){if(typeof k?.at==='number'&&Number.isFinite(k.at)&&k.at>=0)sorted.set(k.at,{at:k.at,...normalizeTransform(k)})}
 return [...sorted.values()].sort((a,b)=>a.at-b.at);
}
export function normalizeEffects(raw:any):VisualEffect[]{
 if(!Array.isArray(raw))return [];
 const effects=new Map<string,VisualEffect>();
 for(const v of raw.slice(0,50)){if(typeof v?.id!=='string'||!Object.prototype.hasOwnProperty.call(EFFECT_LIMITS,v.id))continue;
  const id=v.id as VisualEffect['id'],[min,max]=EFFECT_LIMITS[id];effects.set(id,{id,value:bounded(v.value,min,max,min)})}
 return [...effects.values()];
}
export function transformAt(clip:Clip,time:number):ClipTransform{
 const keys=clip.keyframes||[];
 if(!keys.length)return clip.transform||DEFAULT_TRANSFORM;
 const at=sourceTime(clip,time);
 if(at<=keys[0].at)return keys[0];
 const last=keys[keys.length-1];if(at>=last.at)return last;
 const i=keys.findIndex(k=>k.at>=at),a=keys[i-1],b=keys[i],u=(at-a.at)/(b.at-a.at);
 const lerp=(key:keyof ClipTransform)=>a[key]+(b[key]-a[key])*u;
 return {opacity:lerp('opacity'),scale:lerp('scale'),x:lerp('x'),y:lerp('y'),rotation:lerp('rotation')};
}
export function writeKeyframe(clip:Clip,time:number,patch:Partial<ClipTransform>={}):TransformKeyframe[]{
 const at=Math.round(sourceTime(clip,time)*1000)/1000;
 return normalizeKeyframes([...(clip.keyframes||[]).filter(k=>Math.abs(k.at-at)>.001),{at,...normalizeTransform({...transformAt(clip,time),...patch})}]);
}
export function audioLevel(clip:Clip,time:number,master=1){
 const elapsed=Math.max(0,time-clip.start),remaining=Math.max(0,clip.start+clip.duration-time);
 return Math.min(1,Math.max(0,(clip.volume??1)*master*(clip.fadeIn?Math.min(1,elapsed/clip.fadeIn):1)*(clip.fadeOut?Math.min(1,remaining/clip.fadeOut):1)));
}
