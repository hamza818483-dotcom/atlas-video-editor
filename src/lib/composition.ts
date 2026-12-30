import type { Clip } from '../types';
import type { TimelineTrack } from '../timeline/schema.ts';

export const rateOf=(clip:Clip)=>Math.max(.25,Math.min(4,clip.rate??1));
export const offsetOf=(clip:Clip)=>Math.max(0,clip.sourceOffset??0);
export const sourceTime=(clip:Clip,time:number)=>offsetOf(clip)+Math.max(0,time-clip.start)*rateOf(clip);
export const endOf=(clip:Clip)=>clip.start+clip.duration;
export const timelineEnd=(clips:Clip[])=>clips.reduce((end,c)=>Math.max(end,endOf(c)),0);
export const activeAt=(clip:Clip,time:number)=>time>=clip.start&&time<endOf(clip);
export const kindOf=(clip:Clip)=>clip.mediaKind??(clip.track==='audio'?'audio':clip.track==='graphic'?'image':'video');
export function maxDuration(clip:Clip) {
  return clip.sourceDuration!==undefined&&kindOf(clip)!=='image'
    ? Math.max(0,(clip.sourceDuration-offsetOf(clip))/rateOf(clip)) : Infinity;
}
// Track state is evaluated once per composition frame and shared by preview/export.
export function trackChannels(clip:Clip,tracks?:readonly TimelineTrack[]){
  const ids=clip.renderTrackIds??(clip.trackId?[clip.trackId]:[]);
  const matching=tracks?.filter(t=>ids.includes(t.id))??[];
  const solo=!!tracks?.some(t=>t.solo);
  const allowed=!solo||matching.some(t=>t.solo);
  const kind=kindOf(clip);
  return {visual:allowed&&!matching.some(t=>t.hidden)&&kind!=='audio',audio:allowed&&!matching.some(t=>t.muted)&&!clip.muted&&kind!=='image'&&clip.track!=='text'&&((clip.volume??1)>0||!!clip.audioStyle?.keyframes?.some(k=>k.volume>0))};
}
export function compositionHasSource(clip:Clip,tracks?:readonly TimelineTrack[]){
  const channels=trackChannels(clip,tracks);return channels.visual||channels.audio;
}
export function frameAt(clips:Clip[],time:number,tracks?:readonly TimelineTrack[]) {
  const active=clips.filter(c=>activeAt(c,time)).map(c=>({c,channels:trackChannels(c,tracks)}));
  return {
    visual: active.filter(({c,channels})=>!!c.src&&channels.visual).map(({c})=>c),
    audible: active.filter(({c,channels})=>!!c.src&&channels.audio).map(({c})=>c),
    text: active.filter(({c,channels})=>channels.visual&&c.track==='text'&&(c.text||c.hero)).map(({c})=>c),
  };
}
export function rippleDelete(clips:Clip[],id:string) {
  const target=clips.find(c=>c.id===id);
  if(!target)return clips;
  // Ripple only the selected track, leaving overlapping clips and other tracks unchanged.
  return clips.filter(c=>c.id!==id).map(c=>c.track===target.track&&c.start>=endOf(target)-1e-9
    ? {...c,start:Math.max(target.start,c.start-target.duration)}:c);
}
