import type {Clip} from '../types';
import {sourceTime} from './composition.ts';
export const TEXT_MOTION_IDS=['pop','fade-rise-blur','word-stagger','letter-stagger','typewriter','karaoke-highlight','gradient-sweep','bounce','shake-lite','slide-in-left','zoom-blur','flip-up','wave','glow-pulse','underline-draw','rotate-in'] as const;
export type TextMotionId=typeof TEXT_MOTION_IDS[number];
export interface TextMotion {id:TextMotionId;duration:number;sourceOrigin:number}
export interface TextStyle {weight:number;tracking:number;leading:number;strokeWidth:number;strokeColor:string;background:string;backgroundOpacity:number}
const number=(v:unknown,lo:number,hi:number,fallback:number)=>typeof v==='number'&&Number.isFinite(v)?Math.min(hi,Math.max(lo,v)):fallback;
const color=(v:unknown, fallback:string)=>typeof v==='string'&&/^#[a-f0-9]{6}$/i.test(v)?v:fallback;
export function normalizeTextStyle(raw:unknown):TextStyle{
 const v=(raw&&typeof raw==='object'?raw:{}) as Partial<TextStyle>;
 return {weight:Math.round(number(v.weight,300,900,700)/100)*100,tracking:number(v.tracking,-.05,.25,0),leading:number(v.leading,.8,2,1.15),strokeWidth:number(v.strokeWidth,0,.15,0),strokeColor:color(v.strokeColor,'#000000'),background:color(v.background,'#000000'),backgroundOpacity:number(v.backgroundOpacity,0,1,0)};
}
export function normalizeTextMotion(raw:unknown):TextMotion|undefined {
 const v=(raw&&typeof raw==='object'?raw:{}) as Partial<TextMotion>;
 if(!TEXT_MOTION_IDS.includes(v.id as TextMotionId))return;
 return {id:v.id!,duration:number(v.duration,.05,30,1),sourceOrigin:number(v.sourceOrigin,0,86400,0)};
}
export function textMotionProgress(clip:Clip,time:number){
 const m=clip.textMotion;return m?Math.max(0,(sourceTime(clip,time)-m.sourceOrigin)/m.duration):1;
}
export function graphemes(value:string):string[]{
 const Segmenter=(Intl as unknown as {Segmenter?:new(locale?:string,options?:{granularity:'grapheme'})=>{segment(input:string):Iterable<{segment:string}>}}).Segmenter;
 // On old browsers fall back to whole words, not broken Unicode code units.
 return Segmenter?Array.from(new Segmenter(undefined,{granularity:'grapheme'}).segment(value),x=>x.segment):value.match(/\S+|\s+/gu)??[];
}
export const clamp01=(v:number)=>Math.max(0,Math.min(1,v));
export function motionPose(id:TextMotionId|undefined,progress:number){
 const p=clamp01(progress),e=1-(1-p)**3,remain=1-e;
 let x=0,y=0,sx=1,sy=1,opacity=1,rotation=0,blur=0;
 switch(id){
 case 'pop':sx=sy=.25+.75*e+Math.sin(p*Math.PI)*.15;opacity=Math.min(1,p*4);break;
 case 'fade-rise-blur':y=.65*remain;opacity=e;blur=.15*remain;break;
 case 'bounce':y=-1.1*Math.abs(Math.cos(p*Math.PI*2.7))*remain;opacity=Math.min(1,p*5);break;
 case 'shake-lite':x=Math.sin(p*Math.PI*8)*.14*(1-p);rotation=Math.sin(p*Math.PI*8)*.025*(1-p);break;
 case 'slide-in-left':x=-1.5*remain;opacity=e;break;
 case 'zoom-blur':sx=sy=.4+.6*e;opacity=e;blur=.2*remain;break;
 case 'flip-up':sy=Math.max(.01,Math.sin(p*Math.PI/2));opacity=e;break;
 case 'rotate-in':rotation=-.3*remain;sx=sy=.45+.55*e;opacity=e;break;
 }
 return {x,y,sx,sy,opacity,rotation,blur};
}
