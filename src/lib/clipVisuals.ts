import {audioAt} from './audioStyle.ts';
import type {Clip,ClipTransform,TransformKeyframe,VisualEffect,KeyframeEasing} from '../types';
import {sourceTime} from './composition.ts';

export const DEFAULT_TRANSFORM:ClipTransform={opacity:100,scale:100,x:0,y:0,rotation:0};
export const EFFECT_LIMITS={ 'punch-zoom':[130,160], 'blur-whip':[0,60], 'warm-grade':[0,100], 'light-leak':[0,100], 'white-flash':[0,100], 'background-blur':[0,40], 'blur':[0,40], 'sharpen':[0,100], 'vignette':[0,100], 'grain':[0,100], 'glow':[0,100] } as const;
export const bounded=(v:unknown,min:number,max:number,fallback:number)=>typeof v==='number'&&Number.isFinite(v)?Math.max(min,Math.min(max,v)):fallback;
export function normalizeTransform(v:any):ClipTransform{
 return {opacity:bounded(v?.opacity,0,100,100),scale:bounded(v?.scale,10,250,100),x:bounded(v?.x,-100,100,0),y:bounded(v?.y,-100,100,0),rotation:bounded(v?.rotation,-180,180,0)};
}
const EASINGS:KeyframeEasing[]=['linear','hold','ease-in','ease-out','ease-in-out','cubic-bezier'];
export const DEFAULT_BEZIER:[number,number,number,number]=[.42,0,.58,1];
export function normalizeBezier(raw:unknown):[number,number,number,number]{
 if(!Array.isArray(raw)||raw.length!==4||raw.some(v=>typeof v!=='number'||!Number.isFinite(v)))return [...DEFAULT_BEZIER];
 return raw.map(v=>Math.max(0,Math.min(1,v))) as [number,number,number,number];
}
export function easeProgress(progress:number,easing:KeyframeEasing='linear',bezier?:[number,number,number,number]):number{
 const x=Math.max(0,Math.min(1,progress));if(x===0||x===1||easing==='linear')return x;
 if(easing==='hold')return 0;
 const [x1,y1,x2,y2]=easing==='ease-in'?[.42,0,1,1]:easing==='ease-out'?[0,0,.58,1]:easing==='ease-in-out'?DEFAULT_BEZIER:normalizeBezier(bezier);
 const cubic=(a:number,b:number,t:number)=>3*(1-t)*(1-t)*t*a+3*(1-t)*t*t*b+t*t*t;
 let lo=0,hi=1;
 for(let i=0;i<24;i++){const mid=(lo+hi)/2;if(cubic(x1,x2,mid)<x)lo=mid;else hi=mid}
 return cubic(y1,y2,(lo+hi)/2);
}
export function normalizeKeyframes(raw:unknown):TransformKeyframe[]{
 if(!Array.isArray(raw))return [];
 const sorted=new Map<number,TransformKeyframe>();
 for(const k of raw.slice(0,500)){if(typeof k?.at==='number'&&Number.isFinite(k.at)&&k.at>=0)sorted.set(k.at,{at:k.at,...normalizeTransform(k),...(EASINGS.includes(k.easing)?{easing:k.easing}:{}),...(k.easing==='cubic-bezier'?{bezier:normalizeBezier(k.bezier)}:{})})}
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
 const i=keys.findIndex(k=>k.at>=at),a=keys[i-1],b=keys[i],u=easeProgress((at-a.at)/(b.at-a.at),a.easing,a.bezier);
 const lerp=(key:keyof ClipTransform)=>a[key]+(b[key]-a[key])*u;
 return {opacity:lerp('opacity'),scale:lerp('scale'),x:lerp('x'),y:lerp('y'),rotation:lerp('rotation')};
}
export function writeKeyframe(clip:Clip,time:number,patch:Partial<ClipTransform>={}):TransformKeyframe[]{
 const at=Math.round(sourceTime(clip,time)*1000)/1000;
 const previous=clip.keyframes?.find(k=>Math.abs(k.at-at)<=.001);
 return normalizeKeyframes([...(clip.keyframes||[]).filter(k=>Math.abs(k.at-at)>.001),{...previous,at,...normalizeTransform({...transformAt(clip,time),...patch})}]);
}
export function audioLevel(clip:Clip,time:number,master=1){
 const elapsed=Math.max(0,time-clip.start),remaining=Math.max(0,clip.start+clip.duration-time);
 return Math.min(1,Math.max(0,audioAt(clip,time).volume*master*(clip.fadeIn?Math.min(1,elapsed/clip.fadeIn):1)*(clip.fadeOut?Math.min(1,remaining/clip.fadeOut):1)));
}
