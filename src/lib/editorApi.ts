import {normalizeTextStyle,normalizeTextMotion} from './textMotion.ts';
import {normalizeAudioStyle} from './audioStyle.ts';
import {normalizeLayerStyle} from './layerStyle.ts';
import type {CaptionCue,Clip,Project,SubtitleStyle,TrackKind} from '../types';
import {normalizeTransform,normalizeKeyframes,normalizeEffects,bounded} from './clipVisuals.ts';
import {migrateTimeline} from '../timeline/schema.ts';
export const EDITOR_API_VERSION='1.0.0';
const finite=(v:unknown,fallback:number)=>Number.isFinite(Number(v))?Number(v):fallback;
const tracks:TrackKind[]=['video','audio','text','stock','graphic','effect','adjustment'];
let seq=1000; export const newClipId=()=>'c'+(++seq)+Date.now().toString(36);
export function normalizeClip(raw:any,fallbackStart=0,depth=0):Clip{
 const track=tracks.includes(raw?.track)?raw.track:'stock';
 return {id:String(raw?.id||newClipId()),track,title:String(raw?.title||'Clip'),
  start:Math.max(0,finite(raw?.start??fallbackStart,0)),duration:Math.max(.001,finite(raw?.duration??4,4)),
  color:String(raw?.color||(track==='audio'?'#3A4A66':track==='text'?'#7A4E38':track==='video'?'#3E4A5A':track==='graphic'?'#5A4A3A':'#3F5A4C')),
  ...(['hard-cut','light-leak','white-flash','blur-whip','punch-zoom','fade','wipe','wipe-up','slide','slide-up','iris','zoom-out'].includes(raw?.transitionIn?.id)?{transitionIn:{id:raw.transitionIn.id,duration:bounded(raw.transitionIn.duration,0,2,.5)}}:{}),
  ...(raw?.textStyle?{textStyle:normalizeTextStyle(raw.textStyle)}:{}),
  ...(raw?.textMotion?{textMotion:normalizeTextMotion(raw.textMotion)}:{}),
  ...(raw?.audioStyle?{audioStyle:normalizeAudioStyle(raw.audioStyle)}:{}),
  ...(raw?.transform?{transform:normalizeTransform(raw.transform)}:{}),
  ...(raw?.layerStyle?{layerStyle:normalizeLayerStyle(raw.layerStyle)}:{}),
  ...(Array.isArray(raw?.keyframes)?{keyframes:normalizeKeyframes(raw.keyframes)}:{}),
  ...(Array.isArray(raw?.effects)?{effects:normalizeEffects(raw.effects)}:{}),
  ...(raw?.fadeIn!==undefined?{fadeIn:bounded(raw.fadeIn,0,60,0)}:{}),
  ...(raw?.fadeOut!==undefined?{fadeOut:bounded(raw.fadeOut,0,60,0)}:{}),
  ...(['music','sfx'].includes(raw?.audioRole)?{audioRole:raw.audioRole}:{}),
  ...(raw?.src?{src:String(raw.src)}:{}),
  ...(['video','audio','image'].includes(raw?.mediaKind)?{mediaKind:raw.mediaKind}:{}),
  ...(raw?.mediaKey?{mediaKey:String(raw.mediaKey)}:{}),...(typeof raw?.trackId==='string'?{trackId:raw.trackId}:{}),...(Number.isInteger(raw?.startFrame)?{startFrame:raw.startFrame}:{}),...(Number.isInteger(raw?.durationFrames)?{durationFrames:raw.durationFrames}:{}),...(Number.isInteger(raw?.sourceInFrame)?{sourceInFrame:raw.sourceInFrame}:{}),...(Number.isInteger(raw?.sourceOutFrame)?{sourceOutFrame:raw.sourceOutFrame}:{}),...(Number.isInteger(raw?.sourceDurationFrames)?{sourceDurationFrames:raw.sourceDurationFrames}:{}),...(typeof raw?.mediaId==='string'?{mediaId:raw.mediaId}:{}),...(typeof raw?.captionSourceId==='string'?{captionSourceId:raw.captionSourceId}:{}),...(typeof raw?.groupId==='string'?{groupId:raw.groupId}:{}),
  ...(depth<8&&Array.isArray(raw?.compound?.children)?{compound:{children:raw.compound.children.map((c:any)=>normalizeClip(c,0,depth+1))}}:{}),
  ...(raw?.sourceOffset!==undefined?{sourceOffset:Math.max(0,finite(raw.sourceOffset,0))}:{}),
  ...(raw?.sourceDuration!==undefined?{sourceDuration:Math.max(0,finite(raw.sourceDuration,0))}:{}),
  ...(raw?.rate!==undefined?{rate:Math.max(.25,Math.min(4,finite(raw.rate,1)))}:{}),
  ...(raw?.volume!==undefined?{volume:Math.max(0,Math.min(1,finite(raw.volume,1)))}:{}),
  ...(raw?.muted!==undefined?{muted:!!raw.muted}:{}),
  ...(['Hind Siliguri','Inter'].includes(raw?.textFont)?{textFont:raw.textFont}:{}),
  ...(raw?.textSize!==undefined?{textSize:Math.max(12,Math.min(160,finite(raw.textSize,48)))}:{}),
  ...(typeof raw?.textColor==='string'&&/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(raw.textColor)?{textColor:raw.textColor}:{}),
  ...(typeof raw?.textGradient==='string'&&/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(raw.textGradient)?{textGradient:raw.textGradient}:{}),
  ...(raw?.textShadow!==undefined?{textShadow:Math.max(0,Math.min(32,finite(raw.textShadow,8)))}:{}),
  ...(['bottom','lower-third','center'].includes(raw?.textPosition)?{textPosition:raw.textPosition}:{}),...(raw?.text?{text:String(raw.text)}:{}),...(raw?.hero?{hero:String(raw.hero)}:{}),...((raw?.sfx||raw?.sfxName||raw?.kind)?{sfx:String(raw.sfx||raw.sfxName||raw.kind)}:{})};
}
/** Preserve share-link cues exactly: id,start,end,text,words[{word,start,end}]. */
export function normalizeCues(raw:any):CaptionCue[]{
 if(!Array.isArray(raw))return [];
 return raw.filter((c:any)=>c&&typeof c==='object').map((c:any,i:number)=>{
  const start=Math.max(0,finite(c.start??c.at??c.time,0));
  const end=Math.max(start+0.01,finite(c.end,start+Math.max(0.01,finite(c.duration,2))));
  const rawWords=Array.isArray(c.words)?c.words:[];
  const text=String(c.text||rawWords.map((w:any)=>String(w?.word??w??'')).filter(Boolean).join(' '));
  const words=rawWords.length?rawWords.map((w:any,j:number)=>{
    const ws=Math.max(0,finite(w?.start,start+(end-start)*j/Math.max(1,rawWords.length)));
    return {index:j,word:String(w?.word??w??''),start:ws,end:Math.max(ws+0.01,finite(w?.end,start+(end-start)*(j+1)/Math.max(1,rawWords.length)))};
   }).filter((w:any)=>w.word)
   :text.split(/\s+/).filter(Boolean).map((word:string,j:number,all:string[])=>({index:j,word,start:start+(end-start)*j/Math.max(1,all.length),end:start+(end-start)*(j+1)/Math.max(1,all.length)}));
  return {id:Number.isFinite(Number(c.id))?Number(c.id):i+1,start,end,text:text||words.map((w:any)=>w.word).join(' '),words};
 }).filter((c:CaptionCue)=>c.text||c.words.length).sort((a:CaptionCue,b:CaptionCue)=>a.start-b.start);
}
const SFX_DURATIONS:Record<string,number>={whoosh:.45,pop:.16,ding:.7,tick:.06,thud:.35,riser:.85,click:.05,buzz:.38,typing:.65,send:.28,swipe:.22,boom:.9};
/** raw.sfxMarkers -> audio sfx clips; raw.overlays -> graphic/text clips. */
export function clipsFromMarkersAndOverlays(raw:any):Clip[]{
 const out:Clip[]=[];
 if(Array.isArray(raw?.sfxMarkers))for(const m of raw.sfxMarkers){
  if(!m||typeof m!=='object')continue;
  const name=String(m.sfx||m.name||m.kind||m.type||'pop');
  out.push(normalizeClip({id:m.id,track:'audio',audioRole:'sfx',sfx:name,title:m.title||name,
   start:finite(m.start??m.at??m.time,0),duration:finite(m.duration,SFX_DURATIONS[name]??.3),
   volume:m.volume!==undefined?(Number(m.volume)>1?Number(m.volume)/100:Number(m.volume)):0.45,src:m.src,mediaKind:m.src?'audio':undefined}));
 }
 if(Array.isArray(raw?.overlays))for(const o of raw.overlays){
  if(!o||typeof o!=='object')continue;
  const start=finite(o.start??o.at??o.time,0);
  const duration=o.duration!==undefined?finite(o.duration,4):Math.max(.1,finite(o.end,start+4)-start);
  const text=o.text?String(o.text):undefined;
  out.push(normalizeClip({id:o.id,track:o.track||(text?'text':'graphic'),title:o.title||text||o.name||'Overlay',
   start,duration,text,hero:o.hero,src:o.src,mediaKind:o.mediaKind,textColor:o.textColor,textGradient:o.textGradient,
   textSize:o.textSize,textPosition:o.textPosition||'bottom'}));
 }
 return out;
}
export function normalizeProject(raw:any,current:Project):Project{
 if(!raw||typeof raw!=='object')throw new Error('Project JSON object lagbe');
 const sub={...current.subtitle,...(raw.subtitle||{})} as SubtitleStyle;
 const extra=clipsFromMarkersAndOverlays(raw);
 const baseClips=Array.isArray(raw.clips)?raw.clips.map((c:any)=>normalizeClip(c)):null;
 const timelineInput=(raw.timeline?{...raw.timeline,clips:(Array.isArray(raw.timeline.clips)?raw.timeline.clips:[]).map((c:any)=>normalizeClip(c))}:null)??(baseClips?{...(current.timeline??{}),clips:baseClips}:current.timeline??current.clips);
 const timeline=migrateTimeline(timelineInput);
 // Append marker/overlay clips the timeline does not already carry.
 const known=new Set(timeline.clips.map((c:any)=>c.id));
 const merged=[...timeline.clips,...extra.filter(c=>!known.has(c.id))];
 const finalTimeline=merged.length===timeline.clips.length?timeline:migrateTimeline({...timeline,clips:merged});
 const cues=normalizeCues(raw.cues);
 return {schemaVersion:2,timeline:finalTimeline,name:String(raw.name||current.name),
  clips:finalTimeline.clips,
  cues,
  cueSource:typeof raw.cueSource==='string'?raw.cueSource:undefined,
  compare:typeof raw.compare==='boolean'?raw.compare:undefined,
  subtitle:{small:String(sub.small||''),hero:String(sub.hero||''),heroColor:String(sub.heroColor||'#F5A623'),
   gradient:!!sub.gradient,scrimOpacity:Math.min(.85,Math.max(0,Number(sub.scrimOpacity??.42))),
   size:Number(sub.size||1),entrance:String(sub.entrance||'fade-blur-drift'),sfx:sub.sfx!==false},
  preset:String(raw.preset||current.preset),layout:String(raw.layout||current.layout),
  transition:String(raw.transition||current.transition),
  musicVolume:Number(raw.musicVolume??current.musicVolume),sfxVolume:Number(raw.sfxVolume??current.sfxVolume),duckMusic:typeof raw.duckMusic==='boolean'?raw.duckMusic:current.duckMusic};
}
export function encodeProjectParam(p:Project):string{
 const bytes=new TextEncoder().encode(JSON.stringify(p));let bin='';
 bytes.forEach(b=>bin+=String.fromCharCode(b));
 return btoa(bin).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
export function decodeProjectParam(s:string):any{
 const b64=s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4);
 const bin=atob(b64);const bytes=Uint8Array.from(bin,c=>c.charCodeAt(0));
 return JSON.parse(new TextDecoder().decode(bytes));
}
export function projectFromUrl():any|null{
 const q=new URLSearchParams(location.search);
 const h=new URLSearchParams(location.hash.replace(/^#/,''));
 const raw=h.get('project')||q.get('project');
 if(raw){try{return decodeProjectParam(raw)}catch{try{return JSON.parse(raw)}catch{return null}}}
 const patch:any={};
 if(q.get('name'))patch.name=q.get('name');
 if(q.get('preset'))patch.preset=q.get('preset');
 if(q.get('layout'))patch.layout=q.get('layout');
 if(q.get('transition'))patch.transition=q.get('transition');
 if(q.get('small')||q.get('hero'))patch.subtitle={small:q.get('small')||'',hero:q.get('hero')||''};
 return Object.keys(patch).length?patch:null;
}
export function editorUrlForProject(p:Project,base=location.origin+location.pathname):string{
 return base+'#project='+encodeProjectParam(p);
}
