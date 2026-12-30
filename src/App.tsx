
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import TopBar from './components/TopBar';import Home from './components/Home';import Preview from './components/Preview';import Timeline from './components/Timeline';
import Sidebar,{type EditorTab} from './components/Sidebar';
import BottomNav,{GROUP_OF} from './components/BottomNav';
import SubtitlePanel from './components/SubtitlePanel';import TextPanel from './components/TextPanel';import StockPanel from './components/StockPanel';
import GraphicsPanel from './components/GraphicsPanel';import TransitionsPanel from './components/TransitionsPanel';import LayoutsPanel from './components/LayoutsPanel';
import AudioPanel from './components/AudioPanel';import PresetsPanel from './components/PresetsPanel';import ToolsPanel from './components/ToolsPanel';
import ExportPanel from './components/ExportPanel';import MediaPanel from './components/MediaPanel';import EffectsPanel from './components/EffectsPanel';
import ProgressPanel from './components/ProgressPanel';import Inspector from './components/Inspector';
import SkillsPanel from './components/SkillsPanel';import SystemsPanel from './components/SystemsPanel';import FineControlsPanel,{DEFAULT_FINE_CONTROLS,type FineControlsState} from './components/FineControlsPanel';import ProPanel from './components/ProPanel';import MotionPilotPanel from './components/MotionPilotPanel';import CanvasStage from './components/CanvasStage';import ThumbnailPanel from './components/ThumbnailPanel';import CutMasterPanel from './components/CutMasterPanel';import StudioProPanel from './components/StudioProPanel';
import type {Clip,Project,SubtitleStyle,TrackKind} from './types';
import {EDITOR_API_VERSION,editorUrlForProject,newClipId,normalizeClip,normalizeProject,projectFromUrl} from './lib/editorApi';
import {splitTargets} from './lib/clipHistory';
import {frameToSeconds,makeTimelineId,migrateTimeline,normalizeTimelineClip,secondsToFrame} from './timeline/schema';
import {getMediaBlob,loadTimelineProject,putMediaFile,relinkMediaFile,saveTimelineProject} from './timeline/persistence';
import {useTimelineAutosave,useTimelineEngine} from './timeline/useTimelineEngine';
import {loadVideoFile,saveVideoFile} from './lib/mediaStore';
import {cleanupOldCaches,clearAllStorage,storageUsageMB} from './lib/storageCleanup';
import {readCompositionView,type Composition,type CompositionView} from './lib/timelineRenderer';
import {restoreAsset,storeAsset,type MediaAsset} from './lib/mediaAssets';

declare global{interface Window{ATLAS_EDITOR?:any}}
const layoutForPreview=(l:string)=>l==='mobile-tab-zoom-out'||l==='mobile-tab'?'mobile-tab':l==='left-square-right-content'||l==='left-square-right-panel'?'left-square-right-panel':l==='cream-motion-cards'||l==='cream-cards'?'cream-cards':l==='speaker-stock-split'?'speaker-stock-split':l==='closing-lower-third'?'closing-lower-third':'full';

const TAB_LABELS:Record<string,[string,string]>={Media:['ভিডিও যোগ করুন','Add video'],Subtitle:['সাবটাইটেল','Subtitle'],Text:['লেখা','Text'],Stock:['স্টক ভিডিও','Stock'],Graphics:['কার্ড ও আইকন','Graphics'],Layouts:['লেআউট','Layouts'],Transitions:['ট্রানজিশন','Transitions'],Effects:['ইফেক্ট','Effects'],Audio:['সাউন্ড','Audio'],Progress:['প্রগ্রেস','Progress'],Presets:['স্টাইল','Presets'],Skills:['স্কিল','Skills'],Systems:['সিস্টেম','Systems'],Fine:['নিখুঁত সেটিং','Fine controls'],Pro:['প্রো টুল','Pro'],MotionPilot:['মোশন টুল','MotionPilot'],CutMaster:['অটো এডিট','CutMaster'],StudioPro:['স্টুডিও প্রো','Studio Pro'],Canvas:['ক্যানভাস','Canvas'],Thumbnail:['থাম্বনেইল','Thumbnail'],Tools:['সব টুল','Tools'],Export:['ডাউনলোড','Export']};
// Refresh restore: current view/tab(=step)/project persist in localStorage + URL hash.
// Priority on load: explicit URL (?tab= / #tab= / #project= / #view=home) > saved session > home.
// Uploaded video File/blob URL cannot persist (browser security) — project/tab/cues restore, file re-pick lagbe.
const VALID_TABS:EditorTab[]=['Media','Subtitle','Text','Stock','Graphics','Layouts','Transitions','Effects','Audio','Progress','Presets','Tools','Skills','Systems','Fine','Pro','MotionPilot','CutMaster','StudioPro','Canvas','Thumbnail','Export'];
const SESSION_KEY='atlas-editor-session-v1';
const DEFAULT_SUBTITLE:SubtitleStyle={small:'কেমিস্ট্রিতে দক্ষতা চাই',hero:'কেমিস্ট্রি ২০+',heroColor:'#F05623',gradient:false,scrimOpacity:0.42,size:1,entrance:'fade-blur-drift',sfx:true};
function readSession():any{try{const v=JSON.parse(localStorage.getItem(SESSION_KEY)||'{}');return v&&typeof v==='object'?v:{}}catch{return{}}}
function hashParams():URLSearchParams{try{return new URLSearchParams(location.hash.replace(/^#/,''))}catch{return new URLSearchParams()}}
const savedSession=readSession();
const savedProject=(savedSession.project&&typeof savedSession.project==='object')?savedSession.project:{};
const urlTabRaw=new URLSearchParams(location.search).get('tab')||hashParams().get('tab');
const initialTab:EditorTab=VALID_TABS.includes(urlTabRaw as EditorTab)?urlTabRaw as EditorTab:VALID_TABS.includes(savedSession.tab)?savedSession.tab:'Subtitle';
const initialView:'home'|'editor'=hashParams().get('view')==='home'?'home':(urlTabRaw||location.hash.includes('project=')||savedSession.view==='editor')?'editor':'home';
const DEFAULT_CLIPS:Clip[]=[{id:'c1',track:'video',title:'Speaker main',start:0,duration:12,color:'#3E4A5A'},{id:'c2',track:'stock',title:'Chemistry stock',start:12,duration:6,color:'#3F5A4C'},{id:'c3',track:'graphic',title:'Cream cards',start:18,duration:6,color:'#5A4A3A'},{id:'c4',track:'text',title:'Subtitle bottom',start:0,duration:24,color:'#7A4E38'},{id:'c5',track:'audio',title:'Voice + music bed',start:0,duration:24,color:'#3A4A66'}];
const initialTimeline=migrateTimeline(savedProject.timeline??(Array.isArray(savedProject.clips)?savedProject.clips:DEFAULT_CLIPS));
const savedDuration=Math.max(1,Number(savedSession.duration)||30);
const savedTime=Math.max(0,Math.min(savedDuration,Number(savedSession.time)||0));
const savedCues:any[]=Array.isArray(savedSession.cues)?savedSession.cues:[];
export default function App(){
 const [name,setName]=useState<string>(typeof savedProject.name==='string'&&savedProject.name?savedProject.name:'ATLAS Reel Project');const [tab,setTab]=useState<EditorTab>(initialTab);const [sidebarOpen,setSidebarOpen]=useState(false);const [view,setView]=useState<'home'|'editor'>(initialView);const openTab=(t:EditorTab)=>{setTab(t);setView('editor')};
 const fpsRef=useRef(initialTimeline.fps);const [playing,setPlaying]=useState(false);const [time,setTimeRaw]=useState(savedTime);const setTime=useCallback((value:number|((previous:number)=>number))=>setTimeRaw(previous=>{const next=typeof value==='function'?value(previous):value;return frameToSeconds(secondsToFrame(next,fpsRef.current),fpsRef.current)}),[]);const [duration,setDuration]=useState(savedDuration);const [cues,setCues]=useState<any[]>(savedCues);const [videoFile,setVideoFile]=useState<File|null>(null);
 const [videoSrc,setVideoSrc]=useState('');const [layout,setLayout]=useState<string>(savedProject.layout||'full');const [transition,setTransition]=useState<string>(savedProject.transition||'light-leak');
 const [preset,setPreset]=useState<string>(savedProject.preset||'teaching');const [musicVolume,setMusicVolume]=useState(Number(savedProject.musicVolume??20));const [sfxVolume,setSfxVolume]=useState(Number(savedProject.sfxVolume??60));
 const [selectedId,setSelectedId]=useState<string|null>(typeof savedSession.selectedId==='string'?savedSession.selectedId:null);
 // Layout is automatic only: desktop at >=1024px viewport, mobile below. No mode buttons.
 const [wide,setWide]=useState(()=>typeof window!=='undefined'&&window.innerWidth>=1024);
 useEffect(()=>{cleanupOldCaches();},[]);
 useEffect(()=>{localStorage.removeItem('atlas-editor-mode');const mq=window.matchMedia('(min-width:1024px)');const f=()=>setWide(mq.matches);f();mq.addEventListener('change',f);return()=>mq.removeEventListener('change',f)},[]);
 const effectiveMode=wide?'desktop':'mobile';
 // Reload persistence: uploaded video IndexedDB theke auto-restore.
 useEffect(()=>{let dead=false;loadVideoFile().then(f=>{if(dead||!f)return;
   setVideoFile(prev=>prev||f);setVideoSrc(prev=>prev||URL.createObjectURL(f));
   setApiStatus('আগের ভিডিও ও এডিট ফিরে এসেছে');}).catch(()=>{});
  const onFile=(e:any)=>{const f=e.detail?.file;if(f)setVideoFile(f)};
  window.addEventListener('atlas-video-file',onFile);
  return()=>{dead=true;window.removeEventListener('atlas-video-file',onFile)}},[]);
 useEffect(()=>{if(!videoFile)return;saveVideoFile(videoFile).catch(()=>{
   setApiStatus('ভিডিওটা বড়, browser-e save হয়নি — reload করলে আবার বেছে নিতে হবে');})},[videoFile]);const [apiStatus,setApiStatus]=useState('');const [theme,setTheme]=useState<'dark'|'light'>(()=>(localStorage.getItem('atlas-editor-theme') as any)||'dark');useEffect(()=>{document.documentElement.classList.toggle('dark',theme==='dark');localStorage.setItem('atlas-editor-theme',theme)},[theme]);const [fine,setFine]=useState<FineControlsState>(()=>{try{return {...DEFAULT_FINE_CONTROLS,...JSON.parse(localStorage.getItem('atlas-editor-fine')||'{}')}}catch{return DEFAULT_FINE_CONTROLS}});useEffect(()=>{localStorage.setItem('atlas-editor-fine',JSON.stringify(fine))},[fine]);const [appliedSkills,setAppliedSkills]=useState<string[]>(Array.isArray(savedSession.appliedSkills)?savedSession.appliedSkills:[]);
 const [subtitle,setSubtitle]=useState<SubtitleStyle>({...DEFAULT_SUBTITLE,...(savedProject.subtitle||{})});
 const timelineEngine=useTimelineEngine(initialTimeline);const {state:timeline,command:timelineCommand,setClips,undo,redo,reset:resetTimeline,canUndo,canRedo}=timelineEngine;const clips=timeline.clips;fpsRef.current=timeline.fps;
 const [projectId]=useState(()=>typeof savedSession.projectId==='string'?savedSession.projectId:makeTimelineId('project'));const [timelineHydrated,setTimelineHydrated]=useState(false);
 const project:Project=useMemo(()=>({schemaVersion:2,timeline,name,clips,subtitle,preset,layout,transition,musicVolume,sfxVolume}),[timeline,name,clips,subtitle,preset,layout,transition,musicVolume,sfxVolume]);
 const [compositionView,setCompositionView]=useState<CompositionView>(()=>readCompositionView());
 const [mediaItems,setMediaItems]=useState<MediaAsset[]>([]);const mediaItemsRef=useRef(mediaItems);mediaItemsRef.current=mediaItems;const restoringMedia=useRef(new Set<string>());const [previewAsset,setPreviewAsset]=useState<MediaAsset|null>(null);
 const [mediaUrls,setMediaUrls]=useState<Record<string,string>>({});const mediaUrlsRef=useRef(mediaUrls);mediaUrlsRef.current=mediaUrls;const loadingBlobs=useRef(new Set<string>());
 useEffect(()=>{for(const c of clips){const id=c.mediaId;if(!id||c.src||mediaUrlsRef.current[id]||loadingBlobs.current.has(id))continue;loadingBlobs.current.add(id);void getMediaBlob(id).then(blob=>{if(blob){const url=URL.createObjectURL(blob);setMediaUrls(old=>old[id]?(URL.revokeObjectURL(url),old):{...old,[id]:url})}}).catch(()=>{}).finally(()=>loadingBlobs.current.delete(id))}},[clips]);
 useEffect(()=>()=>{Object.values(mediaUrlsRef.current).forEach(url=>URL.revokeObjectURL(url))},[]);
 useEffect(()=>{for(const c of clips){const id=c.mediaKey;if(!id||mediaItemsRef.current.some(a=>a.id===id)||restoringMedia.current.has(id))continue;restoringMedia.current.add(id);void restoreAsset(id).then(asset=>{if(asset)setMediaItems(old=>old.some(a=>a.id===asset.id)?old:[...old,asset])}).catch(()=>{}).finally(()=>restoringMedia.current.delete(id))}},[clips]);
 useEffect(()=>()=>{for(const asset of mediaItemsRef.current)if(asset.url.startsWith('blob:'))URL.revokeObjectURL(asset.url)},[]);
 const resolvedClips=useMemo(()=>clips.map(c=>c.src?c:{...c,src:(c.mediaId&&mediaUrls[c.mediaId])||(c.mediaKey&&mediaItems.find(a=>a.id===c.mediaKey)?.url)||undefined}),[clips,mediaUrls,mediaItems]);
 const composition:Composition=useMemo(()=>({clips:resolvedClips,subtitle,layout:layoutForPreview(layout),cues,duration,view:compositionView}),[resolvedClips,subtitle,layout,cues,duration,compositionView]);
 const stateRef=useRef({project,tab,time,playing});stateRef.current={project,tab,time,playing};const videoSrcRef=useRef(videoSrc);videoSrcRef.current=videoSrc;
 useEffect(()=>{timelineCommand({type:'seek',frame:secondsToFrame(time,timeline.fps)})},[time,timeline.fps,timelineCommand]);
 useEffect(()=>{let alive=true;void loadTimelineProject(projectId).then(stored=>{if(alive&&stored&&stored.updatedAt>Number(savedSession.savedAt||0)){resetTimeline(stored.state);fpsRef.current=stored.state.fps;setTime(frameToSeconds(stored.state.playheadFrame,stored.state.fps))}}).catch(()=>{}).finally(()=>{if(alive)setTimelineHydrated(true)});return()=>{alive=false}},[projectId,resetTimeline,setTime]);
 useTimelineAutosave(projectId,timeline,timelineHydrated,()=>setApiStatus('Timeline autosave unavailable'));

 // Persist session (debounced + pagehide) so refresh restores same view/tab/step/project.
 useEffect(()=>{const write=()=>{try{const cleanClips=project.clips.map(c=>c.src&&c.src.startsWith('blob:')?{...c,src:undefined}:c);const cleanProject={...project,clips:cleanClips,timeline:project.timeline?{...project.timeline,clips:cleanClips}:undefined};
   let cueJson='[]';try{cueJson=JSON.stringify(cues)}catch{}
   localStorage.setItem(SESSION_KEY,JSON.stringify({view,tab,projectId,project:cleanProject,time,duration,selectedId,cues:cueJson.length<400000?cues:[],appliedSkills,savedAt:Date.now()}))}catch{}};
  const t=setTimeout(write,250);window.addEventListener('pagehide',write);
  return()=>{clearTimeout(t);window.removeEventListener('pagehide',write)}},[view,tab,projectId,project,time,duration,selectedId,cues,appliedSkills]);
 // Keep hash in sync (#tab=CutMaster / #view=home), preserving #project= if present. replaceState = no reload/scroll.
 useEffect(()=>{try{const h=hashParams();if(view==='editor'){h.set('tab',tab);h.delete('view')}else{h.set('view','home');h.delete('tab')}
  const next='#'+h.toString();if(location.hash!==next)history.replaceState(null,'',location.pathname+location.search+next)}catch{}},[view,tab]);
 useEffect(()=>{const onHash=()=>{const h=hashParams();const t=h.get('tab');
   if(t&&VALID_TABS.includes(t as EditorTab)){setTab(t as EditorTab);setView('editor')}
   else if(h.get('view')==='home')setView('home')};
  window.addEventListener('hashchange',onHash);return()=>window.removeEventListener('hashchange',onHash)},[]);

 const applyProject=useCallback((raw:any)=>{
   const p=normalizeProject(raw,stateRef.current.project);
   setName(p.name);if(p.timeline){resetTimeline(p.timeline);fpsRef.current=p.timeline.fps;setTime(frameToSeconds(p.timeline.playheadFrame,p.timeline.fps))}setSelectedId(null);setVideoFile(null);setVideoSrc('');setSubtitle(p.subtitle);setPreset(p.preset);
   setLayout(p.layout);setTransition(p.transition);setMusicVolume(p.musicVolume);setSfxVolume(p.sfxVolume);
   setApiStatus('Project loaded via Muse API');return p;
 },[resetTimeline,setTime]);
 const addClip=useCallback((raw:any)=>{
   const base=stateRef.current.project.timeline!;const clip=normalizeClip(typeof raw==='string'?{title:raw}:raw,stateRef.current.time);
   const existing=base.tracks.find(t=>t.kind===clip.track&&!t.locked);const target=existing??{id:makeTimelineId('track'),kind:clip.track,name:clip.track.charAt(0).toUpperCase()+clip.track.slice(1),locked:false,muted:false,hidden:false};
   const tracks=existing?base.tracks:[...base.tracks,target];const normalized=normalizeTimelineClip({...clip,trackId:target.id,startFrame:clip.startFrame??secondsToFrame(clip.start,base.fps)},base.fps,tracks);
   timelineCommand(existing?{type:'addClip',clip:normalized,atFrame:normalized.startFrame}:{type:'batch',commands:[{type:'addTrack',track:target},{type:'addClip',clip:normalized,atFrame:normalized.startFrame}]});setSelectedId(normalized.id);return normalized;
 },[timelineCommand]);
 const lastVideoSrc=useRef('');useEffect(()=>{if(!videoSrc||lastVideoSrc.current===videoSrc)return;lastVideoSrc.current=videoSrc;if(!clips.some(c=>c.src===videoSrc)&&!clips.some(c=>c.mediaId))addClip({title:'Video source',track:'video',src:videoSrc,mediaKind:'video',start:0,duration:Math.max(1,duration)});},[videoSrc,clips,addClip,duration]);
 const persistingSources=useRef(new Set<string>());useEffect(()=>{if(!videoFile||!videoSrc)return;const target=clips.find(c=>c.src===videoSrc&&!c.mediaId);if(!target||persistingSources.current.has(target.id))return;persistingSources.current.add(target.id);const id=makeTimelineId('media');void putMediaFile(videoFile,id).then(media=>{timelineCommand({type:'registerMedia',media});setClips(old=>old.map(c=>c.id===target.id?{...c,mediaId:id}:c))}).catch(()=>setApiStatus('Media persistence failed')).finally(()=>persistingSources.current.delete(target.id))},[videoFile,videoSrc,clips,timelineCommand,setClips]);
 const add=(title:string,track:TrackKind='stock')=>{const clip=addClip({title,track,start:time,duration:4});setSelectedId(clip.id);
  window.dispatchEvent(new CustomEvent('atlas-graphic',{detail:{title,glyph:track==='text'?'T':track==='audio'?'♪':'✦',anim:'pop',sfx:'pop',start:time,end:time+4}}));return clip};

 // URL params: #project=<base64url JSON> or ?name=&preset=&layout=&small=&hero=&tab=
 useEffect(()=>{const raw=projectFromUrl();if(raw)applyProject(raw);
   const t=new URLSearchParams(location.search).get('tab');if(t&&VALID_TABS.includes(t as EditorTab)){setTab(t as EditorTab);setView('editor')}
 },[applyProject]);
 useEffect(()=>{if(!playing||videoSrc)return;const i=setInterval(()=>setTime(t=>t>=duration?0:t+1/fpsRef.current),1000/fpsRef.current);return()=>clearInterval(i)},[playing,videoSrc,duration,setTime]);

 // Muse access layer: window.ATLAS_EDITOR + postMessage + CustomEvent
 useEffect(()=>{
  const checkToken=(token?:string)=>{const saved=localStorage.getItem('atlas-editor-token');return !saved||saved===token};
  const api={
   version:EDITOR_API_VERSION,
   getProject:()=>structuredClone(stateRef.current.project),getTimeline:()=>structuredClone(stateRef.current.project.timeline),
   timelineCommand:(c:any)=>{timelineCommand(c);return true},undo:()=>{undo();return true},redo:()=>{redo();return true},
   saveTimeline:()=>saveTimelineProject(projectId,stateRef.current.project.timeline!),
   loadTimeline:async()=>{const stored=await loadTimelineProject(projectId);if(!stored)return false;resetTimeline(stored.state);fpsRef.current=stored.state.fps;setTime(frameToSeconds(stored.state.playheadFrame,stored.state.fps));return true},
   relinkMedia:async(id:string,file:File)=>{const media=await relinkMediaFile(id,file);timelineCommand({type:'registerMedia',media});setVideoFile(file);setVideoSrc(URL.createObjectURL(file));return media},
   getState:()=>({project:structuredClone(stateRef.current.project),tab:stateRef.current.tab,time:stateRef.current.time,playing:stateRef.current.playing}),
   createProject:(opts:any={})=>applyProject({name:opts.name||'ATLAS Reel Project',preset:opts.preset||'teaching',layout:opts.layout||'full',transition:opts.transition||'light-leak',clips:opts.clips||[],subtitle:opts.subtitle||stateRef.current.project.subtitle}),
   loadProject:(p:any)=>applyProject(p),setProject:(p:any)=>applyProject(p),
   addClip:(c:any)=>addClip(c),
   addSubtitle:(o:any={})=>{setSubtitle(s=>({...s,...o}));const clip=addClip({track:'text',title:o.title||'Subtitle bottom',start:o.start??stateRef.current.time,duration:o.duration??4,text:o.small,hero:o.hero});setTab('Subtitle');return clip},
   addStock:(o:any={})=>{const clip=addClip({track:'stock',title:o.title||o.query||'Stock',src:o.src,start:o.start,duration:o.duration});setTab('Stock');return clip},
   setLayout:(l:string)=>{setLayout(l);return l},setPreset:(p:string)=>{setPreset(p);return p},
   setTransition:(t:string)=>{setTransition(t);return t},setTab:(t:EditorTab)=>{setTab(t);setView('editor');return t},
   seek:(t:number)=>{const value=frameToSeconds(secondsToFrame(Math.max(0,Math.min(duration,Number(t)||0)),fpsRef.current),fpsRef.current);setTime(value);return value},
   play:()=>{setPlaying(true);return true},pause:()=>{setPlaying(false);return false},
   exportProject:()=>({project:structuredClone(stateRef.current.project),url:editorUrlForProject(stateRef.current.project)}),
   export:()=>{setTab('Export');return{ok:true,note:'Export panel opened. Browser WebM export needs a user click; project JSON + URL returned.',...api.exportProject()}},
   setToken:(t:string)=>{if(t)localStorage.setItem('atlas-editor-token',t);else localStorage.removeItem('atlas-editor-token');return true},
  };
  window.ATLAS_EDITOR=api;
  const run=(method:string,args:any)=>{const fn=(api as any)[method];if(typeof fn!=='function')throw new Error('Unknown method: '+method);return fn(args)};
  const onMessage=(e:MessageEvent)=>{const d=e.data;if(!d||d.type!=='atlas-editor'||!d.method)return;
   const reply=(payload:any)=>{try{(e.source as Window)?.postMessage({type:'atlas-editor-result',requestId:d.requestId,...payload},e.origin&&e.origin!=='null'?e.origin:'*')}catch{}};
   if(!checkToken(d.token)){reply({ok:false,error:'Invalid editor token'});return}
   Promise.resolve().then(()=>run(d.method,d.args)).then(result=>reply({ok:true,result})).catch((err:any)=>reply({ok:false,error:String(err?.message||err)}))};
  const onEvent=(e:Event)=>{const d=(e as CustomEvent).detail;if(!d?.method)return;
   Promise.resolve().then(()=>run(d.method,d.args)).then(result=>window.dispatchEvent(new CustomEvent('atlas-editor-result',{detail:{requestId:d.requestId,ok:true,result}}))).catch((err:any)=>window.dispatchEvent(new CustomEvent('atlas-editor-result',{detail:{requestId:d.requestId,ok:false,error:String(err?.message||err)}})))};
  window.addEventListener('message',onMessage);window.addEventListener('atlas-editor-command',onEvent as EventListener);
  window.dispatchEvent(new CustomEvent('atlas-editor-ready',{detail:{version:EDITOR_API_VERSION}}));
  return()=>{window.removeEventListener('message',onMessage);window.removeEventListener('atlas-editor-command',onEvent as EventListener)};
 },[applyProject,addClip,timelineCommand,undo,redo,projectId,resetTimeline,setTime]);

 useEffect(()=>{const tabs:EditorTab[]=['Media','Subtitle','Text','Stock','Graphics','Layouts','Transitions','Effects','Audio','Progress','Presets','Tools','Export'];
  const onKey=(e:KeyboardEvent)=>{const el=e.target as HTMLElement;const typing=/INPUT|TEXTAREA|SELECT/.test(el.tagName)||el.isContentEditable;
   if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();localStorage.setItem('atlas-editor-project',JSON.stringify(stateRef.current.project));void saveTimelineProject(projectId,stateRef.current.project.timeline!);setApiStatus('Saved (Ctrl+S)');return}
   if(typing)return;
   if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?redo():undo();return}
   if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='y'){e.preventDefault();redo();return}
   if(e.code==='Space'){e.preventDefault();setPlaying(p=>!p)}
   else if(e.key==='ArrowRight')setTime(t=>Math.min(duration,t+(e.shiftKey?5:1/fpsRef.current)));
   else if(e.key==='ArrowLeft')setTime(t=>Math.max(0,t-(e.shiftKey?5:1/fpsRef.current)));
   else if((e.key==='Delete'||e.key==='Backspace')&&selectedId)timelineCommand({type:'deleteClip',clipId:selectedId});
   else if(/^[1-9]$/.test(e.key))setTab(tabs[Number(e.key)-1]);
   else if(e.key==='0')setTab('Progress');else if(e.key.toLowerCase()==='e')setTab('Export');
   else if(e.key.toLowerCase()==='s'){const targets=splitTargets(stateRef.current.project.clips,stateRef.current.time,selectedId);if(targets.length)timelineCommand({type:'batch',commands:targets.map(c=>({type:'splitClip',clipId:c.id,atFrame:secondsToFrame(stateRef.current.time,fpsRef.current),newClipId:newClipId()}))})}
   else if(e.key.toLowerCase()==='k')setTab('Canvas')};
  window.addEventListener('keydown',onKey);return()=>window.removeEventListener('keydown',onKey)},[selectedId,projectId,undo,redo,timelineCommand,setTime,duration]);
 const applySkill=(s:any)=>{setAppliedSkills(a=>a.includes(s.id)?a:[...a,s.id]);const code=s.applyPreset;
  if(['cutmaster','hero-stock','faceless'].includes(code)){setPreset(code);setApiStatus(s.name)}
  else if(code==='subtitle')setTab('Subtitle');else if(code==='stock')setTab('Stock');
  else if(code==='audio')setTab('Audio');else if(code==='export')setTab('Export');
  else{add(s.name,'graphic');setApiStatus(s.name)}};
 const applySystem=(id:string)=>{const map:any={'subtitle-bottom-shadow':()=>{setSubtitle(s=>({...s,scrimOpacity:0.42}));setTab('Subtitle')},
  'face-clear':()=>setTab('Subtitle'),'cutmaster-gradient':()=>{setPreset('cutmaster');setSubtitle(s=>({...s,gradient:true}))},
  'hero-stock':()=>setPreset('hero-stock'),'mobile-tab-zoom-out':()=>setLayout('mobile-tab'),
  'left-square-right-icon-box':()=>setLayout('left-square-right-panel'),'cream-cards':()=>setLayout('cream-cards'),
  'progress-element':()=>setTab('Progress'),'stock-relevant':()=>setTab('Stock'),'motion-graphics':()=>setTab('Graphics'),
  'font-entrance-pop-sfx':()=>{setSubtitle(s=>({...s,entrance:'pop',sfx:true}));setTab('Subtitle')},
  'motivational-preset':()=>setPreset('motivational'),'teaching-preset':()=>setPreset('teaching'),'faceless':()=>setPreset('faceless'),
  'no-template-lock':()=>setApiStatus('No lock'),'sabbir':()=>{setPreset('sabbir');setSubtitle(s=>({...s,heroColor:'#F97316',gradient:false,scrimOpacity:0.48,entrance:'pop',sfx:true}));setLayout('full');setTransition('zoom-blur')}};(map[id]||(()=>{}))();setApiStatus(id)};
 const save=()=>{localStorage.setItem('atlas-editor-project',JSON.stringify(project));void saveTimelineProject(projectId,timeline).catch(()=>setApiStatus('IndexedDB save failed'));alert('Project saved')};
 const load=()=>{const s=localStorage.getItem('atlas-editor-project');if(!s){alert('No saved project');return}applyProject(JSON.parse(s))};
 const copyJson=async()=>{await navigator.clipboard.writeText(JSON.stringify(project,null,2));setApiStatus('Project JSON copied')};
 const downloadJson=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(project,null,2)],{type:'application/json'}));a.download=name.replace(/\s+/g,'-').toLowerCase()+'.atlas.json';a.click();URL.revokeObjectURL(a.href)};
 const importJson=async(f:File)=>{try{applyProject(JSON.parse(await f.text()));setApiStatus('Imported '+f.name)}catch{alert('Invalid project JSON')}};
 const selected=clips.find(c=>c.id===selectedId)||null;const splitAtPlayhead=()=>{const targets=splitTargets(clips,time,selectedId);if(targets.length)timelineCommand({type:'batch',commands:targets.map(c=>({type:'splitClip',clipId:c.id,atFrame:secondsToFrame(time,timeline.fps),newClipId:newClipId()}))})};const deleteSelected=()=>{if(selectedId)timelineCommand({type:'deleteClip',clipId:selectedId})};const rippleDeleteSelected=()=>{if(selectedId)timelineCommand({type:'rippleDelete',clipId:selectedId,scope:'track'})};const duplicateSelected=()=>{if(!selected)return;const id=newClipId();const startFrame=(selected.startFrame??secondsToFrame(selected.start,timeline.fps))+(selected.durationFrames??secondsToFrame(selected.duration,timeline.fps));timelineCommand({type:'addClip',clip:{...selected,id,startFrame},atFrame:startFrame});setSelectedId(id)};

 return <div className={"min-h-screen mode-"+effectiveMode+" view-"+view} data-mode={effectiveMode}>
  <TopBar name={name} setName={setName} onSave={save} onLoad={load} theme={theme} onToggleTheme={()=>setTheme(t=>t==='dark'?'light':'dark')} sidebarOpen={sidebarOpen} onToggleSidebar={()=>setSidebarOpen(o=>!o)} onHome={()=>setView('home')} onExport={()=>openTab('Export')} onClearStorage={async()=>{const mb=await storageUsageMB();if(confirm(`স্টোরেজ clear করবেন? এখন প্রায় ${mb??'?'} MB আছে। Model + save করা ভিডিও মুছে যাবে।`)){await clearAllStorage();setApiStatus('স্টোরেজ clear হয়েছে');}}}/>
  <Sidebar open={sidebarOpen} onClose={()=>setSidebarOpen(false)} tab={tab} setTab={openTab} onCopyJson={copyJson} onDownloadJson={downloadJson} onImportJson={importJson}/>
  {view==='home'?<Home onOpen={openTab} onAllTools={()=>setSidebarOpen(true)} onSample={()=>openTab('Presets')} onVideo={(u,n,f)=>{setVideoSrc(u);if(f)setVideoFile(f);setCues([]);setTime(0);setName(n.replace(/\.[^.]+$/,'')||'ATLAS Reel Project');const mediaId=f?makeTimelineId('media'):undefined;addClip({title:n||'Uploaded video',track:'video',start:0,duration:12,mediaId});if(f&&mediaId)void putMediaFile(f,mediaId).then(media=>timelineCommand({type:'registerMedia',media})).catch(()=>setApiStatus('Media persistence failed'));setApiStatus('Video added — kotha shune subtitle bosche');openTab('CutMaster')}}/>:<>
  <div className="editor-grid mx-auto grid max-w-[1680px] grid-cols-1 gap-3 px-3 pb-4 pt-3 sm:gap-4 sm:p-4 lg:pb-4 lg:grid-cols-[260px_minmax(0,1fr)_304px] lg:gap-0 lg:p-0">
   <section id="editor-panel" className="editor-panel card order-2 h-fit w-full min-w-0 p-4 lg:order-none lg:sticky lg:top-[52px] lg:h-[calc(100dvh-52px)] lg:max-h-[calc(100dvh-52px)] lg:overflow-y-auto" aria-label={tab+' panel'}>
    <div className="mb-3 flex items-center justify-between gap-2"><div><h2 className="text-[17px] font-bold leading-tight">{TAB_LABELS[tab]?.[0]||tab}</h2><p className="text-xs muted">{GROUP_OF[tab]?GROUP_OF[tab]+' › ':''}{TAB_LABELS[tab]?.[1]||tab}</p></div>
     {apiStatus&&<span className="truncate text-[11px] font-medium text-emerald-500">{apiStatus}</span>}</div>
    {tab==='Media'&&<MediaPanel items={mediaItems} onImport={items=>{setMediaItems(old=>[...items.filter(a=>!old.some(b=>b.id===a.id)),...old]);for(const item of items){void storeAsset(item).catch(()=>setApiStatus('Media library save failed'));if(item.file)void putMediaFile(item.file,item.id).then(media=>timelineCommand({type:'registerMedia',media})).catch(()=>setApiStatus('Media persistence failed'))}}} onAdd={item=>{const track=item.kind==='audio'?'audio':item.kind==='image'?'graphic':'video';addClip({title:item.name,track,src:item.url,mediaKind:item.kind,mediaKey:item.id,mediaId:item.id,start:time,duration:item.kind==='image'?4:item.duration,sourceDuration:item.duration});if(item.kind==='video'){setVideoSrc(item.url);if(item.file)setVideoFile(item.file)}}} onRemove={item=>{setMediaItems(old=>old.filter(a=>a.id!==item.id));if(!clips.some(c=>c.mediaKey===item.id)&&item.url.startsWith('blob:'))URL.revokeObjectURL(item.url)}} onPreview={setPreviewAsset} onAddText={()=>add('Text','text')}/>}
    {tab==='Subtitle'&&<SubtitlePanel subtitle={subtitle} setSubtitle={setSubtitle}/>}
    {tab==='Text'&&<TextPanel onAdd={(t)=>add(t,'text')}/>}
    {tab==='Stock'&&<StockPanel onAdd={(t:any)=>typeof t==='string'?add(t,'stock'):(()=>{const c=addClip({title:t.title,track:'stock',src:t.url,start:time,duration:4});setSelectedId(c.id);window.dispatchEvent(new CustomEvent('atlas-graphic',{detail:{title:t.title,glyph:'▶',anim:'pop',sfx:'whoosh',start:time,end:time+4,videoUrl:t.url}}))})()}/>}
    {tab==='Graphics'&&<GraphicsPanel onAdd={(t)=>add(t,'graphic')} setLayout={setLayout}/>}
    {tab==='Layouts'&&<LayoutsPanel layout={layout} setLayout={setLayout}/>}
    {tab==='Transitions'&&<TransitionsPanel transition={transition} setTransition={setTransition}/>}
    {tab==='Effects'&&<EffectsPanel onAdd={(t)=>add(t,'graphic')}/>}
    {tab==='Audio'&&<AudioPanel musicVolume={musicVolume} setMusicVolume={setMusicVolume} sfxVolume={sfxVolume} setSfxVolume={setSfxVolume} onAdd={(t:any)=>typeof t==='string'?add(t,'audio'):(()=>{const c=addClip({title:t.title,track:'audio',src:t.url,start:time,duration:Math.max(4,duration-time)});window.dispatchEvent(new CustomEvent('atlas-graphic',{detail:{title:'♪ '+t.title,glyph:'♪',anim:'pop',sfx:'pop',start:time,end:time+4}}));return c})()}/>}
    {tab==='Progress'&&<ProgressPanel onAdd={(t)=>add(t,'graphic')}/>}
    {tab==='Presets'&&<PresetsPanel preset={preset} setPreset={setPreset} onApply={(p:any)=>{setPreset(p.id);setLayout(p.layout);setTransition(p.transition);setSubtitle((s:any)=>({...s,...p.subtitle,small:s.small,hero:s.hero}));setMusicVolume(Math.round(p.musicVolume*100));setSfxVolume(Math.round(p.sfxVolume*100));setApiStatus(p.name+' applied')}}/>}
    {tab==='Skills'&&<SkillsPanel project={project} onApplySkill={applySkill} setPreset={setPreset} setTab={(x:string)=>setTab(x as EditorTab)}/>}
    {tab==='Systems'&&<SystemsPanel project={project} onApplySystem={applySystem} setPreset={setPreset} setLayout={setLayout} setTab={(x:string)=>setTab(x as EditorTab)}/>}
    {tab==='Fine'&&<FineControlsPanel value={fine} onChange={setFine} time={time} setTime={setTime} duration={duration} selected={selected} subtitle={subtitle} setSubtitle={setSubtitle}/>}
    {tab==='Pro'&&<ProPanel onAdd={(title:string,track?:any)=>add(title,track||'graphic')} onApply={(id:string)=>setApiStatus(id)}/>}
    {tab==='MotionPilot'&&<MotionPilotPanel onAdd={(title:string,track?:any)=>add(title,track||'graphic')} setTransition={setTransition} setSubtitle={setSubtitle} transition={transition}/>}
    {tab==='CutMaster'&&<CutMasterPanel onAdd={(t:string)=>add(t,'graphic')} onVideo={(u:string)=>{setVideoSrc(u);if(u&&!clips.some(c=>c.src===u))addClip({title:'CutMaster source',track:'video',src:u,mediaKind:'video',start:0,duration:Math.max(1,duration)})}} onCues={setCues} onDuration={setDuration} initialFile={videoFile}/>}
    {tab==='StudioPro'&&<StudioProPanel onAdd={(t:string)=>add(t,'graphic')}/>}
    {tab==='Canvas'&&<CanvasStage time={time} clips={clips} onAdd={add}/>}
    {tab==='Thumbnail'&&<ThumbnailPanel/>}
    {tab==='Tools'&&<ToolsPanel/>}
    {tab==='Export'&&<ExportPanel projectName={name} composition={composition} onStart={()=>setPlaying(false)}/>}
   </section>
   <main className="editor-main order-1 min-w-0 lg:order-none">
    <Preview playing={playing} setPlaying={setPlaying} time={time} setTime={setTime} duration={duration} subtitle={subtitle} layout={layoutForPreview(layout)} composition={composition} onViewChange={setCompositionView} cues={cues} onSubtitleChange={setSubtitle} onCuesChange={setCues}/>
   </main>
   <div className="editor-timeline card overflow-hidden p-0" onClickCapture={(e:any)=>{const el=e.target.closest('[data-clip-id]');if(el)setSelectedId(el.dataset.clipId)}}>
    <Timeline clips={clips} setClips={setClips} time={time} setTime={setTime} duration={duration} selectedId={selectedId} onSelect={setSelectedId} onSplit={splitAtPlayhead} canSplit={splitTargets(clips,time,selectedId).length>0} onDelete={deleteSelected} onRippleDelete={rippleDeleteSelected} onUndo={undo} onRedo={redo} canUndo={canUndo} canRedo={canRedo} timeline={timeline} onCommand={timelineCommand}/></div>
   <aside className="editor-inspector order-3 min-w-0 space-y-4 lg:order-none lg:col-span-1 lg:h-[calc(100dvh-52px)] lg:overflow-y-auto">
    <Inspector selected={selected} onDelete={deleteSelected} onDuplicate={duplicateSelected}/>
    <div className="card flex items-center justify-between p-3 text-xs font-semibold muted"><span>{preset} · {layout}</span><span>{appliedSkills.length} skills</span></div>
   </aside>
  </div>
  <BottomNav tab={tab} onTab={openTab} onAction={(a)=>{if(a==='home')setView('home');else if(a==='save')save();else if(a==='load')load();else if(a==='copy')copyJson();else if(a==='downloadJson')downloadJson();else if(a==='import'){const i=document.createElement('input');i.type='file';i.accept='application/json,.json';i.onchange=()=>{const f=i.files?.[0];if(f)importJson(f)};i.click()}}}/></>}
 {previewAsset&&<div role="dialog" aria-modal="true" aria-label="Media preview" className="fixed inset-0 z-[100] grid place-items-center bg-black/75 p-4" onClick={()=>setPreviewAsset(null)}><div className="relative max-h-[90vh] w-full max-w-3xl overflow-auto rounded bg-black p-3" onClick={e=>e.stopPropagation()}><button type="button" className="absolute right-2 top-2 z-10 rounded bg-black/70 px-3 py-1 text-white" onClick={()=>setPreviewAsset(null)}>Close</button>{previewAsset.kind==='image'?<img src={previewAsset.url} alt={previewAsset.name} className="max-h-[80vh] w-full object-contain"/>:previewAsset.kind==='audio'?<audio controls autoPlay src={previewAsset.url} className="mt-8 w-full"/>:<video controls autoPlay src={previewAsset.url} className="max-h-[80vh] w-full"/>}</div></div>}
 </div>
}
