import type {Clip} from '../types.ts';
import {secondsToFrame,frameToSeconds,type TimelineClip} from './schema.ts';

export function walkLeafClips(clips:readonly Clip[]):Clip[]{
  return clips.flatMap(c=>c.compound?walkLeafClips(c.compound.children):[c]);
}
export function nestedTrackIds(c:Clip):string[]{
  return [...new Set([c.trackId,...(c.compound?.children.flatMap(nestedTrackIds)??[])].filter((x):x is string=>!!x))];
}
export function stripBlobUrls(clips:readonly Clip[]):Clip[]{
  return clips.map(c=>({...c,src:c.src?.startsWith('blob:')?undefined:c.src,...(c.compound?{compound:{children:stripBlobUrls(c.compound.children)}}:{})}));
}

/** Unwrap one compound level, intersecting children with the parent's source window.
 * The parent is deliberately always 1x; children retain their own media speed and source keyframes.
 */
export function expandCompound(clip:Clip,fps:number):TimelineClip[]{
  if(!clip.compound)return [];
  const start=clip.startFrame??secondsToFrame(clip.start,fps);
  const inside=clip.sourceInFrame??secondsToFrame(clip.sourceOffset??0,fps);
  const length=clip.durationFrames??Math.max(1,secondsToFrame(clip.duration,fps));
  const out=inside+length;
  return clip.compound.children.flatMap(c=>{
    const cs=c.startFrame??secondsToFrame(c.start,fps),cd=c.durationFrames??Math.max(1,secondsToFrame(c.duration,fps));
    const a=Math.max(cs,inside),b=Math.min(cs+cd,out);
    if(b<=a)return [];
    const rate=c.rate??1,sourceInFrame=(c.sourceInFrame??secondsToFrame(c.sourceOffset??0,fps))+Math.round((a-cs)*rate);
    const durationFrames=b-a,startFrame=start+a-inside;
    const sourceOutFrame=sourceInFrame+Math.max(1,Math.round(durationFrames*rate));
    const sourceDurationFrames=Math.max(sourceOutFrame,c.sourceDurationFrames??secondsToFrame(c.sourceDuration??c.duration,fps));
    return [{...c,id:clip.id+'::'+c.id,trackId:c.trackId!,rate,startFrame,durationFrames,sourceInFrame,sourceOutFrame,sourceDurationFrames,
      start:frameToSeconds(startFrame,fps),duration:frameToSeconds(durationFrames,fps),sourceOffset:frameToSeconds(sourceInFrame,fps),sourceDuration:frameToSeconds(sourceDurationFrames,fps),
      ...(a>cs?{transitionIn:undefined}:{}),groupId:undefined}];
  });
}
/** The timeline stores one editable compound; preview and export both consume the same expanded leaves. */
export function flattenCompoundClips(clips:readonly Clip[],fps:number,ancestors:readonly string[]=[]):Clip[]{
  return clips.flatMap(c=>{
    const chain=[...ancestors,...(c.trackId?[c.trackId]:[])];
    if(c.compound)return flattenCompoundClips(expandCompound(c,fps),fps,chain);
    return [{...c,renderTrackIds:chain}];
  });
}
