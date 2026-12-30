import type { Clip } from '../types';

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
export function frameAt(clips:Clip[],time:number) {
  const active=clips.filter(c=>activeAt(c,time));
  return {
    visual: active.filter(c=>!!c.src&&kindOf(c)!=='audio'),
    audible: active.filter(c=>!!c.src&&kindOf(c)!=='image'&&!c.muted&&(c.volume??1)>0),
    text: active.filter(c=>c.track==='text'&&(c.text||c.hero)),
  };
}
export function rippleDelete(clips:Clip[],id:string) {
  const target=clips.find(c=>c.id===id);
  if(!target)return clips;
  // Ripple only the selected track, leaving overlapping clips and other tracks unchanged.
  return clips.filter(c=>c.id!==id).map(c=>c.track===target.track&&c.start>=endOf(target)-1e-9
    ? {...c,start:Math.max(target.start,c.start-target.duration)}:c);
}
