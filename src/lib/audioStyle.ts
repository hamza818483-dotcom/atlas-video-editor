import type {Clip} from '../types';
import {sourceTime} from './composition.ts';

export interface AudioKeyframe {at:number;volume:number;pan:number;easing?:'linear'|'hold'}
export interface AudioStyle {
  pan:number;gainDb:number;lowDb:number;midDb:number;highDb:number;highpassHz:number;
  compressor:boolean;thresholdDb:number;ratio:number;attackMs:number;releaseMs:number;
  keyframes:AudioKeyframe[];
}
const bounded=(v:unknown,min:number,max:number,fallback:number)=>typeof v==='number'&&Number.isFinite(v)?Math.max(min,Math.min(max,v)):fallback;
export const DEFAULT_AUDIO_STYLE:AudioStyle={pan:0,gainDb:0,lowDb:0,midDb:0,highDb:0,highpassHz:0,compressor:false,thresholdDb:-24,ratio:4,attackMs:10,releaseMs:150,keyframes:[]};
export function normalizeAudioStyle(raw:unknown):AudioStyle {
 const v=(raw&&typeof raw==='object'?raw:{}) as Partial<AudioStyle>;
 const keys=new Map<number,AudioKeyframe>();
 if(Array.isArray(v.keyframes))for(const k of v.keyframes.slice(0,1000))if(k&&Number.isFinite(k.at)&&k.at>=0)keys.set(k.at,{at:k.at,volume:bounded(k.volume,0,1,1),pan:bounded(k.pan,-1,1,0),easing:k.easing==='hold'?'hold':'linear'});
 return {pan:bounded(v.pan,-1,1,0),gainDb:bounded(v.gainDb,-48,24,0),lowDb:bounded(v.lowDb,-18,18,0),midDb:bounded(v.midDb,-18,18,0),highDb:bounded(v.highDb,-18,18,0),highpassHz:bounded(v.highpassHz,0,500,0),compressor:v.compressor===true,thresholdDb:bounded(v.thresholdDb,-60,0,-24),ratio:bounded(v.ratio,1,20,4),attackMs:bounded(v.attackMs,1,1000,10),releaseMs:bounded(v.releaseMs,10,1000,150),keyframes:[...keys.values()].sort((a,b)=>a.at-b.at)};
}
export function audioAt(c:Clip,time:number,style=c.audioStyle??DEFAULT_AUDIO_STYLE):Pick<AudioKeyframe,'volume'|'pan'>{
 const keys=style.keyframes??[],at=sourceTime(c,time);
 if(!keys.length)return {volume:c.volume??1,pan:style.pan};
 if(at<=keys[0].at)return keys[0];
 const last=keys[keys.length-1];if(at>=last.at)return last;
 const index=keys.findIndex(k=>k.at>=at),a=keys[index-1],b=keys[index];
 if(at===b.at)return b;
 const u=a.easing==='hold'?0:(at-a.at)/(b.at-a.at);
 return {volume:a.volume+(b.volume-a.volume)*u,pan:a.pan+(b.pan-a.pan)*u};
}
export function writeAudioKeyframe(c:Clip,time:number,patch:Partial<Pick<AudioKeyframe,'volume'|'pan'|'easing'>>={}):AudioStyle{
 const style=normalizeAudioStyle(c.audioStyle),at=Math.round(sourceTime(c,time)*1000)/1000;
 const prev=style.keyframes.find(k=>Math.abs(k.at-at)<=.001);
 return normalizeAudioStyle({...style,keyframes:[...style.keyframes.filter(k=>Math.abs(k.at-at)>.001),{...audioAt(c,time,style),easing:prev?.easing??'linear',...patch,at}]});
}
export function dbToGain(db:number){return 10**(db/20)}
