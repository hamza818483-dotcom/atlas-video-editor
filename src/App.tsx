import {VoiceoverPanel} from './components/VoiceoverPanel';

import {Suspense,lazy,useCallback,useEffect,useMemo,useRef,useState} from 'react';
import TopBar from './components/TopBar';import Home from './components/Home';import Preview from './components/Preview';import Timeline from './components/Timeline';
import {useViewportMode} from './components/DesktopToggle';
import {isKaraokeId,KARAOKE_ID,KARAOKE_SPOKEN_COLOR} from './lib/subtitleAnim';
import Sidebar,{canonicalTab,type EditorTab} from './components/Sidebar';
import BottomNav,{GROUP_OF} from './components/BottomNav';
import SubtitlePanel from './components/SubtitlePanel';import TextPanel from './components/TextPanel';import StockPanel from './components/StockPanel';
import GraphicsPanel from './components/GraphicsPanel';import TransitionsPanel from './components/TransitionsPanel';import LayoutsPanel from './components/LayoutsPanel';
import AudioPanel from './components/AudioPanel';import PresetsPanel from './components/PresetsPanel';import ToolsPanel from './components/ToolsPanel';
import ExportPanel from './components/ExportPanel';import MediaPanel from './components/MediaPanel';import EffectsPanel from './components/EffectsPanel';
import TimelineSubtitles from './components/TimelineSubtitles';
import LiveCursor from './components/LiveCursor';
import ProgressPanel from './components/ProgressPanel';import Inspector from './components/Inspector';
import SkillsPanel from './components/SkillsPanel';import SystemsPanel from './components/SystemsPanel';import FineControlsPanel,{DEFAULT_FINE_CONTROLS,type FineControlsState} from './components/FineControlsPanel';import ProPanel from './components/ProPanel';import MotionPilotPanel from './components/MotionPilotPanel';import CanvasStage from './components/CanvasStage';import ThumbnailPanel from './components/ThumbnailPanel';import CutMasterPanel from './components/CutMasterPanel';import StudioProPanel from './components/StudioProPanel';
import type {Clip,ClipTransition,Project,SubtitleStyle,TrackKind} from './types';
import {EDITOR_API_VERSION,editorUrlForProject,normalizeClip,normalizeProject,projectFromUrl,newClipId} from './lib/editorApi';

import {timelineEnd,maxDuration,kindOf} from './lib/composition';
import {createSfxFile} from './lib/sfxAsset';
import {applySilenceCuts} from './lib/applySilenceCuts';
import type {KeepSegment} from './auto/silence';
import {loadVideoFile} from './lib/mediaStore';
import {cleanupOldCaches,clearAllStorage,storageBreakdown,formatStorageBreakdown} from './lib/storageCleanup';
import {makeAsset,probeMedia,storeAsset,restoreAsset,listStoredAssets,type MediaAsset} from './lib/mediaAssets';
import {readCompositionView,type CompositionView,type Composition} from './lib/timelineRenderer';
import {splitTargets} from './lib/clipHistory';
import {frameToSeconds,makeTimelineId,migrateTimeline,secondsToFrame} from './timeline/schema';
import {flattenCompoundClips,walkLeafClips,stripBlobUrls,nestedTrackIds} from './timeline/compound';
import {getMediaBlob,loadTimelineProject,putMediaFile,relinkMediaFile,saveTimelineProject} from './timeline/persistence';
import {useTimelineAutosave,useTimelineEngine} from './timeline/useTimelineEngine';
import {saveProjectSnapshot} from './lib/projectAutosave';
import {loadExportState,saveExportState} from './lib/exportState';
// New panels (33-agent batch) — lazy so the editor shell stays light.
const SfxLibrary=lazy(()=>import('./components/SfxLibrary'));
const GraphicsBrowser=lazy(()=>import('./components/GraphicsBrowser'));
const ProPanels=lazy(()=>import('./components/ProPanels').then(m=>({default:()=><div className="space-y-4"><m.KeyframeGraph/><m.MaskPanel/><m.ColourPanel/></div>})));
const AutoZoomPanel=lazy(()=>import('./components/AutoZoomPanel'));
const SilencePanel=lazy(()=>import('./components/SilencePanel'));
const CaptionStylePanel=lazy(()=>import('./components/CaptionStylePanel'));
const StockPanel2=lazy(()=>import('./components/StockPanel2'));
const MusicPanel2=lazy(()=>import('./components/MusicPanel2'));
const BeatPanel=lazy(()=>import('./components/BeatPanel'));
const TemplatesPanel=lazy(()=>import('./components/TemplatesPanel'));
const SafeZoneOverlay=lazy(()=>import('./components/SafeZoneOverlay'));
const LoudnessPanel=lazy(()=>import('./components/LoudnessPanel'));
const SpeedPanel=lazy(()=>import('./components/SpeedPanel'));
const FilterPanel=lazy(()=>import('./components/FilterPanel'));
const ShapesPanel=lazy(()=>import('./components/ShapesPanel'));
const StickersPanel=lazy(()=>import('./components/StickersPanel'));
const FramesPanel=lazy(()=>import('./components/FramesPanel'));
const EndScreenPanel=lazy(()=>import('./components/EndScreenPanel'));
const ChartPanel=lazy(()=>import('./components/ChartPanel'));
const CountdownPanel=lazy(()=>import('./components/CountdownPanel'));
const LowerThirdPanel=lazy(()=>import('./components/LowerThirdPanel'));
const WaveformPanel=lazy(()=>import('./components/WaveformPanel'));
const ShortcutsPanel=lazy(()=>import('./components/ShortcutsPanel'));
const TextAnimPanel=lazy(()=>import('./components/TextAnimPanel'));
const BackgroundPanel=lazy(()=>import('./components/BackgroundPanel'));
const LogoWatermarkPanel=lazy(()=>import('./components/LogoWatermarkPanel'));
const ProgressBarPanel=lazy(()=>import('./components/ProgressBarPanel'));
const BinsPanel=lazy(()=>import('./components/BinsPanel'));

declare global{interface Window{ATLAS_EDITOR?:any}}
const layoutForPreview=(l:string)=>l==='mobile-tab-zoom-out'||l==='mobile-tab'?'mobile-tab':l==='left-square-right-content'||l==='left-square-right-panel'?'left-square-right-panel':l==='cream-motion-cards'||l==='cream-cards'?'cream-cards':l==='speaker-stock-split'?'speaker-stock-split':l==='closing-lower-third'?'closing-lower-third':'full';

const TAB_LABELS:Record<string,[string,string]>={Media:['ভিডিও যোগ করুন','Add video'],Subtitle:['সাবটাইটেল','Subtitle'],Text:['লেখা','Text'],Stock:['স্টক ভিডিও','Stock'],Graphics:['কার্ড ও আইকন','Graphics'],Layouts:['লেআউট','Layouts'],Transitions:['ট্রানজিশন','Transitions'],Effects:['ইফেক্ট','Effects'],Audio:['সাউন্ড','Audio'],Progress:['প্রগ্রেস','Progress'],Presets:['স্টাইল','Presets'],Skills:['স্কিল','Skills'],Systems:['সিস্টেম','Systems'],Fine:['নিখুঁত সেটিং','Fine controls'],Pro:['প্রো টুল','Pro'],MotionPilot:['মোশন টুল','MotionPilot'],CutMaster:['অটো এডিট','CutMaster'],StudioPro:['স্টুডিও প্রো','Studio Pro'],Canvas:['ক্যানভাস','Canvas'],Thumbnail:['থাম্বনেইল','Thumbnail'],Tools:['সব টুল','Tools'],Export:['ডাউনলোড','Export'],Sfx:['সাউন্ড ইফেক্ট','Sfx'],GraphicsBrowser:['গ্রাফিক্স ব্রাউজার','GraphicsBrowser'],ProPanels:['প্রো প্যানেল','ProPanels'],AutoZoom:['অটো জুম','AutoZoom'],Silence:['নীরবতা কাট','Silence'],CaptionStyle:['ক্যাপশন স্টাইল','CaptionStyle'],Stock2:['স্টক লাইব্রেরি','Stock2'],Music2:['মিউজিক লাইব্রেরি','Music2'],Beat:['বিট','Beat'],Templates:['টেমপ্লেট','Templates'],SafeZone:['সেফ জোন','SafeZone'],Loudness:['লাউডনেস','Loudness'],Speed:['স্পিড','Speed'],Filter:['ফিল্টার','Filter'],Shapes:['শেপ','Shapes'],Stickers:['স্টিকার','Stickers'],Frames:['ফ্রেম','Frames'],EndScreen:['এন্ড স্ক্রিন','EndScreen'],Chart:['চার্ট','Chart'],Countdown:['কাউন্টডাউন','Countdown'],LowerThird:['লোয়ার থার্ড','LowerThird'],Waveform:['ওয়েভফর্ম','Waveform'],Shortcuts:['শর্টকাট','Shortcuts'],TextAnim:['টেক্সট অ্যানিমেশন','TextAnim'],Background:['ব্যাকগ্রাউন্ড','Background'],LogoWatermark:['লোগো ওয়াটারমার্ক','LogoWatermark'],ProgressBar:['প্রগ্রেস বার','ProgressBar'],ExportBurn:['এক্সপোর্ট বার্ন','ExportBurn']};
// Refresh restore: current view/tab(=step)/project persist in localStorage + URL hash.
// Priority on load: explicit URL (?tab= / #tab= / #project= / #view=home) > saved session > home.
// Uploaded video File/blob URL cannot persist (browser security) — project/tab/cues restore, file re-pick lagbe.
const VALID_TABS:EditorTab[]=['Media','Subtitle','Text','Stock','Graphics','Layouts','Transitions','Effects','Audio','Progress','Presets','Tools','Skills','Systems','Fine','Pro','MotionPilot','CutMaster','StudioPro','Canvas','Thumbnail','Export','Sfx','GraphicsBrowser','ProPanels','AutoZoom','Silence','CaptionStyle','Stock2','Music2','Beat','Templates','SafeZone','Loudness','Speed','Filter','Shapes','Stickers','Frames','EndScreen','Chart','Countdown','LowerThird','Waveform','Shortcuts','TextAnim','Background','LogoWatermark','ProgressBar','ExportBurn'];
const SESSION_KEY='atlas-editor-session-v1';
const DEFAULT_SUBTITLE:SubtitleStyle={small:'কেমিস্ট্রিতে দক্ষতা চাই',hero:'কেমিস্ট্রি ২০+',heroColor:'#F05623',gradient:false,scrimOpacity:0.42,size:1,entrance:'fade-blur-drift',sfx:true};
function readSession():any{try{const v=JSON.parse(localStorage.getItem(SESSION_KEY)||'{}');return v&&typeof v==='object'?v:{}}catch{return{}}}
function hashParams():URLSearchParams{try{return new URLSearchParams(location.hash.replace(/^#/,''))}catch{return new URLSearchParams()}}
const savedSession=readSession();
const savedProject=(savedSession.project&&typeof savedSession.project==='object')?savedSession.project:{};
const urlTabRaw=new URLSearchParams(location.search).get('tab')||hashParams().get('tab');
const initialTab:EditorTab=canonicalTab(VALID_TABS.includes(urlTabRaw as EditorTab)?urlTabRaw as EditorTab:VALID_TABS.includes(savedSession.tab)?savedSession.tab:'Subtitle');
const liveSession=new URLSearchParams(location.search).get('live')||hashParams().get('live');const initialView:'home'|'editor'=liveSession?'editor':hashParams().get('view')==='home'?'home':(urlTabRaw||location.hash.includes('project=')||savedSession.view==='editor')?'editor':'home';
const savedClips:Clip[]=Array.isArray(savedProject.clips)?savedProject.clips.map((c:any)=>normalizeClip(c)):[];
const DEFAULT_CLIPS:Clip[]=[{id:'c1',track:'video',title:'Speaker main',start:0,duration:12,color:'#3E4A5A'},{id:'c2',track:'stock',title:'Chemistry stock',start:12,duration:6,color:'#3F5A4C'},{id:'c3',track:'graphic',title:'Cream cards',start:18,duration:6,color:'#5A4A3A'},{id:'c4',track:'text',title:'Subtitle bottom',start:0,duration:24,color:'#7A4E38'},{id:'c5',track:'audio',title:'Voice + music bed',start:0,duration:24,color:'#3A4A66'}];
const initialTimeline=migrateTimeline(savedProject.timeline??(Array.isArray(savedProject.clips)?savedClips:DEFAULT_CLIPS));
const savedDuration=Math.max(1,Number(savedSession.duration)||30);
const savedTime=Math.max(0,Math.min(savedDuration,Number(savedSession.time)||0));
const savedCues:any[]=Array.isArray(savedSession.cues)?savedSession.cues:Array.isArray(savedProject.cues)?savedProject.cues:[];
export default function App(){
 const [name,setName]=useState<string>(typeof savedProject.name==='string'&&savedProject.name?savedProject.name:'ATLAS Reel Project');const [tab,setTab]=useState<EditorTab>(initialTab);const [sidebarOpen,setSidebarOpen]=useState(false);const [view,setView]=useState<'home'|'editor'>(initialView);const openTab=(t:EditorTab)=>{setTab(canonicalTab(t));setView('editor')};
 const fpsRef=useRef(initialTimeline.fps);const [playing,setPlaying]=useState(false);const [time,setTimeRaw]=useState(savedTime);const playbackAnchor=useRef({time:savedTime,now:0});const setTime=useCallback((value:number|((old:number)=>number))=>setTimeRaw(old=>{const next=frameToSeconds(secondsToFrame(typeof value==='function'?value(old):value,fpsRef.current),fpsRef.current);playbackAnchor.current={time:next,now:performance.now()};return next}),[]);const [demoDuration,setDuration]=useState(savedDuration);const [cues,setCues]=useState<any[]>(savedCues);const [videoFile,setVideoFile]=useState<File|null>(null);
 const [compositionView,setCompositionView]=useState<CompositionView>(readCompositionView);const [assets,setAssets]=useState<MediaAsset[]>([]);const [storedIds,setStoredIds]=useState<string[]>([]);const [hiddenAssets,setHiddenAssets]=useState<string[]>(Array.isArray(savedSession.hiddenAssets)?savedSession.hiddenAssets:[]);const [cueSource,setCueSource]=useState<string>(typeof savedSession.cueSource==='string'?savedSession.cueSource:'');const ownedUrls=useRef(new Set<string>());const pendingAssets=useRef(new Set<string>());const [layout,setLayout]=useState<string>(savedProject.layout||'full');const [transition,setTransition]=useState<string>(savedProject.transition||'light-leak');
 const [preset,setPreset]=useState<string>(savedProject.preset||'teaching');const [musicVolume,setMusicVolume]=useState(Number(savedProject.musicVolume??20));const [sfxVolume,setSfxVolume]=useState(Number(savedProject.sfxVolume??45));
 const [duckMusic,setDuckMusic]=useState(savedProject.duckMusic??false);
 const [selectedId,setSelectedId]=useState<string|null>(typeof savedSession.selectedId==='string'?savedSession.selectedId:null);
 // The persisted viewport choice drives both React state and CSS.
 useEffect(()=>{void cleanupOldCaches()},[]);
 const [effectiveMode]=useViewportMode();const [apiStatus,setApiStatus]=useState('');const [theme,setTheme]=useState<'dark'|'light'>(()=>(localStorage.getItem('atlas-editor-theme') as any)||'dark');useEffect(()=>{document.documentElement.classList.toggle('dark',theme==='dark');localStorage.setItem('atlas-editor-theme',theme)},[theme]);const [fine,setFine]=useState<FineControlsState>(()=>{try{return {...DEFAULT_FINE_CONTROLS,...JSON.parse(localStorage.getItem('atlas-editor-fine')||'{}')}}catch{return DEFAULT_FINE_CONTROLS}});useEffect(()=>{localStorage.setItem('atlas-editor-fine',JSON.stringify(fine))},[fine]);const [appliedSkills,setAppliedSkills]=useState<string[]>(Array.isArray(savedSession.appliedSkills)?savedSession.appliedSkills:[]);
 const [chrome,setChrome]=useState(()=>loadExportState());const [subtitle,setSubtitle]=useState<SubtitleStyle>({...DEFAULT_SUBTITLE,...(savedProject.subtitle||{})});
 const {state:timeline,command:timelineCommand,setClips,undo,redo,reset:resetTimeline,canUndo,canRedo}=useTimelineEngine(initialTimeline);
 const clips=timeline.clips;fpsRef.current=timeline.fps;
 const [projectId]=useState(()=>typeof savedSession.projectId==='string'?savedSession.projectId:makeTimelineId('project'));
 const [hydrated,setHydrated]=useState(false);const projectLoadEpoch=useRef(0);
 useEffect(()=>{let active=true;const epoch=projectLoadEpoch.current;void loadTimelineProject(projectId).then(record=>{if(active&&epoch===projectLoadEpoch.current&&!projectFromUrl()&&record&&record.updatedAt>Number(savedSession.savedAt||0)){resetTimeline(record.state);fpsRef.current=record.state.fps;setTime(frameToSeconds(record.state.playheadFrame,record.state.fps))}}).catch(()=>{}).finally(()=>{if(active)setHydrated(true)});return()=>{active=false}},[projectId,resetTimeline,setTime]);
 useTimelineAutosave(projectId,timeline,hydrated,()=>setApiStatus('Timeline autosave unavailable'));
 useEffect(()=>timelineCommand({type:'seek',frame:secondsToFrame(time,timeline.fps)}),[time,timeline.fps,timelineCommand]);
 const realMode=clips.length===0||clips.some(c=>c.src||c.mediaKey||c.mediaId||c.compound||c.text||c.hero)||!clips.some(c=>c.id==='c1'&&c.title==='Speaker main');
 const captionEnd=cueSource?0:cues.reduce((m,c)=>Math.max(m,Number(c.end)||0),0);
 const duration=realMode?Math.max(.1,timelineEnd(clips),captionEnd):Math.max(demoDuration,timelineEnd(clips),captionEnd);
 // Project share markers carry source-independent SFX names. Resolve them to
 // deterministic PCM media without creating a hidden history operation.
 const [synthSources,setSynthSources]=useState<Record<string,string>>({});
 const pendingSynth=useRef(new Set<string>());
 const synthKey=(c:Clip)=>c.audioRole==='sfx'&&c.sfx&&!c.src&&!c.mediaKey&&!c.mediaId?`${c.sfx}:${(c.sourceDuration??c.duration).toFixed(3)}`:undefined;
 useEffect(()=>{
   for(const c of walkLeafClips(clips)){
    const key=synthKey(c);if(!key||pendingSynth.current.has(key))continue;
    pendingSynth.current.add(key);
    void import('./components/SfxLibrary').then(async lib=>{
      const definition=lib.SFX_LIBRARY.find(v=>v.name===c.sfx);if(!definition)throw new Error('Unknown SFX: '+c.sfx);
      const file=await lib.renderSfxFile(definition.name,c.sourceDuration??c.duration),url=URL.createObjectURL(file);ownedUrls.current.add(url);setSynthSources(prev=>({...prev,[key]:url}));
    }).catch(e=>setApiStatus(String(e)));
   }
 },[clips]);
 const resolveMedia=useCallback((c:Clip)=>{
  const key=synthKey(c);if(key)return {...c,mediaKind:'audio' as const,mediaKey:'synth:'+key,src:synthSources[key]};
  return c.mediaKey||c.mediaId?{...c,src:assets.find(a=>a.id===(c.mediaKey||c.mediaId))?.url||(c.src&&ownedUrls.current.has(c.src)?c.src:undefined)}:c;
 },[assets,synthSources]);
 const resolvedClips=useMemo(()=>clips.map(resolveMedia),[clips,resolveMedia]);
 const renderedClips=useMemo(()=>flattenCompoundClips(clips,timeline.fps).map(resolveMedia),[clips,timeline.fps,resolveMedia]);
 const composition:Composition=useMemo(()=>({clips:renderedClips,tracks:timeline.tracks,subtitle,layout:layoutForPreview(layout),duration,cues,cueSource,view:compositionView,musicVolume,sfxVolume,duckMusic}),[renderedClips,timeline.tracks,subtitle,layout,duration,cues,cueSource,compositionView,musicVolume,sfxVolume,duckMusic]);
 useEffect(()=>{setTime(t=>Math.min(t,duration))},[duration]);
 useEffect(()=>{let live=true;void listStoredAssets().then(list=>{
   if(live)setStoredIds(prev=>[...new Set([...prev,...list.map(a=>a.id)])]);
   for(const a of list){if(!live){URL.revokeObjectURL(a.url);continue}if(pendingAssets.current.has(a.id)){URL.revokeObjectURL(a.url);continue}pendingAssets.current.add(a.id);ownedUrls.current.add(a.url);setAssets(prev=>prev.some(x=>x.id===a.id)?prev:[...prev,a]);}
 }).catch(()=>{});return()=>{live=false}},[]);
 // Media URLs are owned by the app rather than a transient panel. Undo and tab navigation stay valid.
 useEffect(()=>{const needed=walkLeafClips(clips).map(c=>c.mediaKey||c.mediaId).filter((id):id is string=>!!id);
   for(const id of needed){if(assets.some(a=>a.id===id)||pendingAssets.current.has(id))continue;pendingAssets.current.add(id);
    void getMediaBlob(id).then(async blob=>{if(!blob)return restoreAsset(id);const file=blob instanceof File?blob:new File([blob],id,{type:blob.type});const asset=await makeAsset(file);return {...asset,id}}).then(a=>{if(a){ownedUrls.current.add(a.url);setStoredIds(prev=>[...new Set([...prev,id])]);setAssets(prev=>prev.some(x=>x.id===id)?prev:[...prev,a]);if(id===cueSource&&a.file)setVideoFile(a.file)}}).catch(()=>{});}
 },[clips,assets]);
 useEffect(()=>()=>{for(const url of ownedUrls.current)URL.revokeObjectURL(url)},[]);

 const selected=clips.find(c=>c.id===selectedId)||null;
 const activeSelectedId=selected?.id||null;
 useEffect(()=>{if(selectedId&&!activeSelectedId)setSelectedId(null)},[selectedId,activeSelectedId]);
 const deleteSelected=useCallback(()=>{if(activeSelectedId)timelineCommand({type:'deleteClip',clipId:activeSelectedId})},[activeSelectedId,timelineCommand]);
 const splitCandidates=splitTargets(clips,time,activeSelectedId).filter(c=>!timeline.tracks.find(t=>t.id===c.trackId)?.locked);
 const splitAtPlayhead=()=>{if(splitCandidates.length)timelineCommand({type:'batch',commands:splitCandidates.map(c=>({type:'splitClip',clipId:c.id,atFrame:secondsToFrame(time,timeline.fps),newClipId:newClipId()}))})};
 const canSplit=splitCandidates.length>0;
 const project:Project=useMemo(()=>({schemaVersion:2,timeline,name,clips,subtitle,preset,layout,transition,musicVolume,sfxVolume,duckMusic,cues,cueSource}),[timeline,name,clips,subtitle,preset,layout,transition,musicVolume,sfxVolume,duckMusic,cues,cueSource]);
 const stateRef=useRef({project,tab,time,playing,duration,selectedId});stateRef.current={project,tab,time,playing,duration,selectedId};
 // Persist session (debounced + pagehide) so refresh restores same view/tab/step/project.
 useEffect(()=>{const write=()=>{try{const cleanClips=stripBlobUrls(project.clips);const cleanProject={...project,clips:cleanClips,timeline:{...timeline,clips:cleanClips}};
   let cueJson='[]';try{cueJson=JSON.stringify(cues)}catch{}
   localStorage.setItem(SESSION_KEY,JSON.stringify({view,tab,projectId,project:cleanProject,time,duration,selectedId,cueSource,hiddenAssets,cues:cueJson.length<400000?cues:[],appliedSkills,savedAt:Date.now()}))}catch{}};
  const t=setTimeout(write,250);window.addEventListener('pagehide',write);
  return()=>{clearTimeout(t);window.removeEventListener('pagehide',write)}},[view,tab,project,projectId,timeline,time,duration,selectedId,cues,cueSource,hiddenAssets,appliedSkills]);
 // Keep hash in sync (#tab=CutMaster / #view=home), preserving #project= if present. replaceState = no reload/scroll.
 useEffect(()=>{try{const h=hashParams();if(view==='editor'){h.set('tab',tab);h.delete('view')}else{h.set('view','home');h.delete('tab')}
  const next='#'+h.toString();if(location.hash!==next)history.replaceState(null,'',location.pathname+location.search+next)}catch{}},[view,tab]);
 useEffect(()=>{const onHash=()=>{const h=hashParams();const t=h.get('tab');
   if(t&&VALID_TABS.includes(t as EditorTab)){setTab(canonicalTab(t as EditorTab));setView('editor')}
   else if(h.get('view')==='home')setView('home')};
  window.addEventListener('hashchange',onHash);return()=>window.removeEventListener('hashchange',onHash)},[]);

 const applyProject=useCallback((raw:any)=>{
   const p=normalizeProject(raw,stateRef.current.project);
   projectLoadEpoch.current++;setPlaying(false);fpsRef.current=p.timeline!.fps;setTime(frameToSeconds(p.timeline!.playheadFrame,p.timeline!.fps));setCues(p.cues??[]);setCueSource(typeof raw?.cueSource==='string'?raw.cueSource:'');setVideoFile(null);setName(p.name);resetTimeline(p.timeline!);setSelectedId(null);setSubtitle(p.subtitle);setPreset(p.preset);
   setLayout(p.layout);setTransition(p.transition);setMusicVolume(p.musicVolume);setSfxVolume(p.sfxVolume);setDuckMusic(p.duckMusic??false);
   const cueEnd=(p.cues??[]).reduce((m,c)=>Math.max(m,c.end),0);if(cueEnd>0)setDuration(d=>Math.max(d,cueEnd));
   if(typeof p.compare==='boolean'){try{localStorage.setItem('atlas-preview-compare',p.compare?'1':'0')}catch{}window.dispatchEvent(new CustomEvent('atlas-compare',{detail:p.compare}));}
   setApiStatus('Project loaded via Muse API');return p;
 },[resetTimeline,setTime]);
 const addClip=useCallback((raw:any)=>{
   const clip=normalizeClip(typeof raw==='string'?{title:raw}:raw,stateRef.current.time);
   const tracks=stateRef.current.project.timeline!.tracks;const active=stateRef.current.project.clips.find(c=>c.id===stateRef.current.selectedId);
   const target=clip.trackId?tracks.find(t=>t.id===clip.trackId&&t.kind===clip.track):tracks.find(t=>t.id===active?.trackId&&t.kind===clip.track&&!t.locked)??tracks.find(t=>t.kind===clip.track&&!t.locked);
   if(!target||target.locked){setApiStatus('No unlocked target track');return clip;}
   clip.trackId=target.id;setClips(c=>[...c,clip]);setSelectedId(clip.id);return clip;
 },[setClips]);
 const add=(title:string,track:TrackKind='stock')=>{const c=addClip({title,track,start:time,duration:4,...(track==='text'?{text:title}:{})});
  window.dispatchEvent(new CustomEvent('atlas-graphic',{detail:{title,glyph:track==='text'?'T':track==='audio'?'♪':'✦',anim:'pop',sfx:'pop',start:time,end:time+4}}));return c};
 const registerAssets=useCallback((next:MediaAsset[])=>{
  next.forEach(a=>{ownedUrls.current.add(a.url);pendingAssets.current.add(a.id);if(a.file)void putMediaFile(a.file,a.id,a.duration).then(media=>{setStoredIds(prev=>[...new Set([...prev,media.id])]);timelineCommand({type:'registerMedia',media})}).catch(e=>setApiStatus(String(e)+' — keep this tab open; relink after reload'));});
  setAssets(prev=>[...next.filter(a=>!prev.some(b=>b.id===a.id)),...prev]);
 },[timelineCommand]);
 useEffect(()=>{
  let cancelled=false;if(!savedClips.some(c=>c.track==='video'&&!c.mediaKey&&!c.mediaId)||projectFromUrl())return;
  void loadVideoFile().then(async f=>{if(!f||cancelled)return;
   const target=savedClips.find(c=>c.track==='video'&&!c.mediaKey&&(c.title===f.name||c.title===f.name.replace(/\.[^.]+$/,'')||c.id==='c1'));
   if(!target)return;const a=await makeAsset(f);if(cancelled){URL.revokeObjectURL(a.url);return}
   registerAssets([a]);setClips(prev=>prev.map(c=>c.id===target.id&&!c.mediaKey?{...c,src:a.url,mediaKey:a.id,mediaKind:a.kind,sourceDuration:a.duration,sourceOffset:0,duration:Math.min(c.duration,a.duration)}:c));setCueSource(a.id);setVideoFile(f);
  }).catch(()=>{});return()=>{cancelled=true};
 },[registerAssets,setClips]);
 const addAsset=useCallback((a:MediaAsset,start?:number)=>{
  const clip=normalizeClip({title:a.name,track:a.kind==='audio'?'audio':a.kind==='image'?'stock':'video',src:a.url,mediaKey:a.id,mediaKind:a.kind,sourceOffset:0,sourceDuration:a.kind==='image'?undefined:a.duration,duration:a.duration,start:start??stateRef.current.time});
  const tracks=stateRef.current.project.timeline!.tracks,active=stateRef.current.project.clips.find(c=>c.id===stateRef.current.selectedId);
  const target=tracks.find(t=>t.id===active?.trackId&&t.kind===clip.track&&!t.locked)??tracks.find(t=>t.kind===clip.track&&!t.locked);
  if(!target){setApiStatus('Unlock a target track before adding media');return clip;}
  clip.trackId=target.id;
  setClips(prev=>{
   const pristine=prev.length===5&&prev.every((c,i)=>c.id==='c'+(i+1)&&!c.src&&!c.mediaKey&&c.start===[0,12,18,0,0][i]&&c.duration===[12,6,6,24,24][i]);
   return [...(pristine?[]:prev),clip];
  });setSelectedId(clip.id);return clip;
 },[setClips]);
 const importAssets=(next:MediaAsset[])=>{registerAssets(next);if(next.length){setPlaying(false);addAsset(next[0]);setApiStatus('Media imported');}};
 const openAsset=(a:MediaAsset)=>{const existing=clips.find(c=>(c.mediaKey||c.mediaId)===a.id);if(existing){setSelectedId(existing.id);setTime(existing.start)}else addAsset(a);setPlaying(false)};
 const cutMasterUpload=useCallback(async(u:string)=>{
  try{const file=await fetch(u).then(r=>{if(!r.ok)throw new Error('Media unavailable');return r.blob()});const kind=file.type.startsWith('audio/')?'audio':'video';const a=await makeAsset(new File([file],kind==='audio'?'CutMaster audio':'CutMaster video',{type:file.type||'video/webm'}));registerAssets([a]);addAsset(a,0);setCueSource(a.id);setVideoFile(a.file??null);setCues([]);setTime(0);setPlaying(false)}catch(e){setApiStatus(String(e))}
 },[registerAssets,addAsset]);
 const homeUpload=async(u:string,n:string,f?:File)=>{try{
  const a=f?await makeAsset(f):{id:crypto.randomUUID(),url:u,name:n,kind:'video' as const,size:0,duration:await probeMedia(u,'video')};
  if(f)URL.revokeObjectURL(u);registerAssets([a]);addAsset(a,0);if(f)setVideoFile(f);setCueSource(a.id);setCues([]);setTime(0);setPlaying(false);setName(n.replace(/\.[^.]+$/,'')||'ATLAS Reel Project');setApiStatus('Video added');openTab('CutMaster')
 }catch(e){setApiStatus(String(e))}};
 const relinkSelected=async(file:File)=>{if(!selected?.mediaKey&&!selected?.mediaId)return;try{const oldKey=selected.mediaKey||selected.mediaId;const a=await makeAsset(file);if(a.kind!==selected.mediaKind){URL.revokeObjectURL(a.url);throw new Error('Select the original media type')}const current=stateRef.current.project;const related=walkLeafClips(current.clips).filter(c=>(c.mediaKey||c.mediaId)===oldKey);if(!related.length){URL.revokeObjectURL(a.url);throw new Error('The clip was removed while relinking')}
  const roots=current.clips.filter(c=>walkLeafClips([c]).some(x=>(x.mediaKey||x.mediaId)===oldKey));
  if(roots.some(c=>nestedTrackIds(c).some(id=>current.timeline?.tracks.find(t=>t.id===id)?.locked))){URL.revokeObjectURL(a.url);throw new Error('Unlock related tracks before relinking')}
  if(related.some(c=>a.kind!=='image'&&((c.sourceOffset??0)+c.duration*(c.rate??1)>a.duration+.01))){URL.revokeObjectURL(a.url);throw new Error('Source is too short for existing edits')}
  registerAssets([a]);
  const rebind=(c:Clip):Clip=>c.compound?{...c,compound:{children:c.compound.children.map(rebind)}}:(c.mediaKey||c.mediaId)===oldKey?{...c,src:a.url,mediaKey:a.id,mediaId:undefined,captionSourceId:c.captionSourceId??oldKey,sourceDurationFrames:undefined,sourceDuration:a.kind==='image'?undefined:a.duration}:c;
  setClips(prev=>prev.map(rebind));setApiStatus('Media relinked — Undo restores previous source')
 }catch(e){setApiStatus(String(e))}};
 const updateClip=(id:string,patch:Partial<Clip>)=>{setClips(prev=>prev.map(c=>{if(c.id!==id)return c;const updated={...c,...patch};if(patch.rate!==undefined&&!c.compound){updated.duration=Math.min(c.duration*(c.rate??1)/patch.rate,maxDuration(updated))}return updated}))};
 const updateSelected=(patch:Partial<Clip>)=>{if(selected)updateClip(selected.id,patch)};
 const addSoundEffect=async(id:string)=>{try{const a=await makeAsset(createSfxFile(id));registerAssets([a]);addClip({title:id,track:'audio',src:a.url,mediaKey:a.id,mediaKind:'audio',duration:a.duration,sourceDuration:a.duration,start:time,audioRole:'sfx',volume:1});setApiStatus('Sound effect added')}catch(e){setApiStatus(String(e))}};
 const applyCuts=(segments:KeepSegment[],file:File)=>{if(file!==videoFile||!cueSource)return false;
   if(clips.some(c=>c.compound&&walkLeafClips([c]).some(x=>x.mediaKey===cueSource))){setApiStatus('Unnest the source before silence cutting');return false}
   if(clips.some(c=>c.mediaKey===cueSource&&timeline.tracks.find(t=>t.id===c.trackId)?.locked)){setApiStatus('Unlock source track before cutting');return false}
   const next=applySilenceCuts(clips,cueSource,segments,newClipId);if(!next){setApiStatus('Use one intact source clip before applying silence cuts');return false}
   setPlaying(false);setClips(next);setTime(0);setApiStatus('Silence cuts applied — Undo to restore');return true};
 const ripple=()=>{if(activeSelectedId)timelineCommand({type:'rippleDelete',clipId:activeSelectedId,scope:'track'})};

 // URL params: #project=<base64url JSON> or ?name=&preset=&layout=&small=&hero=&tab=
 useEffect(()=>{const raw=projectFromUrl();if(raw)applyProject(raw);
   const t=new URLSearchParams(location.search).get('tab');if(t&&VALID_TABS.includes(t as EditorTab)){setTab(canonicalTab(t as EditorTab));setView('editor')}
 },[applyProject]);
 useEffect(()=>{
  if(!playing||view!=='editor')return;
  let raf=0;playbackAnchor.current={time:stateRef.current.time,now:performance.now()};
  const tick=(now:number)=>{const anchor=playbackAnchor.current;const next=Math.min(duration,anchor.time+Math.max(0,now-anchor.now)/1000);setTimeRaw(next>=duration?duration:frameToSeconds(secondsToFrame(next,fpsRef.current),fpsRef.current));raf=requestAnimationFrame(tick)};
  raf=requestAnimationFrame(tick);return()=>cancelAnimationFrame(raf)
 },[playing,view,duration]);
 useEffect(()=>{if(playing&&time>=duration)setPlaying(false)},[playing,time,duration]);
 useEffect(()=>{if(view==='home')setPlaying(false)},[view]);

 // Muse access layer: window.ATLAS_EDITOR + postMessage + CustomEvent
 useEffect(()=>{
  const checkToken=(token?:string)=>{const saved=localStorage.getItem('atlas-editor-token');return !saved||saved===token};
  const api={
   version:EDITOR_API_VERSION,
   getProject:()=>structuredClone({...stateRef.current.project,compare:localStorage.getItem('atlas-preview-compare')==='1'}),getTimeline:()=>structuredClone(stateRef.current.project.timeline),
   timelineCommand:(c:any)=>{timelineCommand(c);return true},undo:()=>{undo();return true},redo:()=>{redo();return true},
   saveTimeline:()=>saveTimelineProject(projectId,stateRef.current.project.timeline!),
   loadTimeline:async()=>{projectLoadEpoch.current++;const stored=await loadTimelineProject(projectId);if(!stored)return false;resetTimeline(stored.state);fpsRef.current=stored.state.fps;setTime(frameToSeconds(stored.state.playheadFrame,stored.state.fps));return true},
   relinkMedia:async(id:string,file:File)=>{const media=await relinkMediaFile(id,file);timelineCommand({type:'registerMedia',media});return media},
   getState:()=>({project:structuredClone(stateRef.current.project),tab:stateRef.current.tab,time:stateRef.current.time,playing:stateRef.current.playing}),
   createProject:(opts:any={})=>applyProject({name:opts.name||'ATLAS Reel Project',preset:opts.preset||'teaching',layout:opts.layout||'full',transition:opts.transition||'light-leak',clips:opts.clips||[],subtitle:opts.subtitle||stateRef.current.project.subtitle,cues:opts.cues||[],sfxMarkers:opts.sfxMarkers,overlays:opts.overlays,compare:opts.compare}),
   loadProject:(p:any)=>applyProject(p),setProject:(p:any)=>applyProject(p),
   addClip:(c:any)=>addClip(c),
   addSubtitle:(o:any={})=>{setSubtitle(s=>({...s,...o}));const clip=addClip({track:'text',title:o.title||'Subtitle bottom',start:o.start??stateRef.current.time,duration:o.duration??4,text:o.small,hero:o.hero});setTab('Subtitle');return clip},
   addStock:(o:any={})=>{const clip=addClip({track:'stock',title:o.title||o.query||'Stock',src:o.src,start:o.start,duration:o.duration});setTab('Stock');return clip},
   setLayout:(l:string)=>{setLayout(l);return l},setPreset:(p:string)=>{setPreset(p);return p},
   setTransition:(t:string)=>{setTransition(t);return t},setTab:(t:EditorTab)=>{setTab(canonicalTab(t));setView('editor');return t},
   seek:(t:number)=>{const next=frameToSeconds(secondsToFrame(Math.max(0,Math.min(stateRef.current.duration,Number(t)||0)),fpsRef.current),fpsRef.current);setTime(next);return next},
   play:()=>{if(stateRef.current.time>=stateRef.current.duration)setTime(0);setPlaying(true);return true},pause:()=>{setPlaying(false);return false},
   exportProject:()=>({project:structuredClone(stateRef.current.project),url:editorUrlForProject(stateRef.current.project)}),
   export:()=>{setTab('Export');return{ok:true,note:'Export panel opened. Browser export needs a user click; project JSON + URL returned.',...api.exportProject()}},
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
   if((e.ctrlKey||e.metaKey)&&['z','y'].includes(e.key.toLowerCase())){if(!typing&&view==='editor'){e.preventDefault();if(e.key.toLowerCase()==='y'||e.shiftKey)redo();else undo()}return}
   if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();localStorage.setItem('atlas-editor-project',JSON.stringify(stateRef.current.project));void saveTimelineProject(projectId,stateRef.current.project.timeline!).catch(()=>{});saveProjectSnapshot(projectId,stateRef.current.project,{reason:'manual'});setApiStatus('Saved (Ctrl+S)');return}
   if(typing||view!=='editor'||e.ctrlKey||e.metaKey||e.altKey)return;
   if(e.code==='Space'){e.preventDefault();if(stateRef.current.time>=duration)setTime(0);setPlaying(p=>!p)}
   else if(e.key==='ArrowRight')setTime(t=>Math.min(duration,t+(e.shiftKey?5:1/fpsRef.current)));
   else if(e.key==='ArrowLeft')setTime(t=>Math.max(0,t-(e.shiftKey?5:1/fpsRef.current)));
   else if((e.key==='Delete'||e.key==='Backspace')&&activeSelectedId){e.preventDefault();deleteSelected()}
   else if(/^[1-9]$/.test(e.key))setTab(tabs[Number(e.key)-1]);
   else if(e.key==='0')setTab('Progress');
   else if(e.key.toLowerCase()==='e')setTab('Export');
   else if(e.key.toLowerCase()==='s'){e.preventDefault();splitAtPlayhead()}
   else if(e.key.toLowerCase()==='k')setTab('Canvas')};
  window.addEventListener('keydown',onKey);return()=>window.removeEventListener('keydown',onKey)},[activeSelectedId,deleteSelected,splitAtPlayhead,undo,redo,view,duration,projectId,setTime]);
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
 const save=()=>{try{localStorage.setItem('atlas-editor-project',JSON.stringify(project));saveProjectSnapshot(projectId,project,{reason:'manual'});void saveTimelineProject(projectId,timeline).then(()=>setApiStatus('Project saved')).catch(()=>setApiStatus('Project JSON saved; IndexedDB save unavailable'))}catch{setApiStatus('Project save failed')}};
 const load=()=>{const s=localStorage.getItem('atlas-editor-project');if(!s){alert('No saved project');return}applyProject(JSON.parse(s))};
 const copyJson=async()=>{await navigator.clipboard.writeText(JSON.stringify(project,null,2));setApiStatus('Project JSON copied')};
 const downloadJson=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(project,null,2)],{type:'application/json'}));a.download=name.replace(/\s+/g,'-').toLowerCase()+'.atlas.json';a.click();URL.revokeObjectURL(a.href)};
 const importJson=async(f:File)=>{try{applyProject(JSON.parse(await f.text()));setApiStatus('Imported '+f.name)}catch{alert('Invalid project JSON')}};

 return <div className={"atlas-editor min-h-screen mode-"+effectiveMode+" view-"+view} data-mode={effectiveMode}>
  <TopBar name={name} setName={setName} onSave={save} onLoad={load} theme={theme} onToggleTheme={()=>setTheme(t=>t==='dark'?'light':'dark')} sidebarOpen={sidebarOpen} onToggleSidebar={()=>setSidebarOpen(o=>!o)} onHome={()=>setView('home')} onExport={()=>openTab('Export')} onClearStorage={async()=>{const b=await storageBreakdown();if(confirm(formatStorageBreakdown(b)+'\n\nClear saved media and caches? Project edits stay, but you must relink media after reload.')){await clearAllStorage();setStoredIds([]);setApiStatus('Saved media cleared — relink after reload')}}}/>
  <Sidebar open={sidebarOpen} onClose={()=>setSidebarOpen(false)} tab={tab} setTab={openTab} onCopyJson={copyJson} onDownloadJson={downloadJson} onImportJson={importJson}/>
  {view==='home'?<Home onOpen={openTab} onAllTools={()=>setSidebarOpen(true)} onSample={()=>openTab('Presets')} onVideo={homeUpload}/>:<>
  <div className="editor-grid">
   <section data-live-target="panel" id="editor-panel" className="editor-panel min-h-0 min-w-0 w-full p-3" aria-label={tab+' panel'}>
    <div className="mb-3 flex items-center justify-between gap-2"><div><h2 className="text-[17px] font-bold leading-tight">{TAB_LABELS[tab]?.[0]||tab}</h2><p className="text-xs muted">{GROUP_OF[tab]?GROUP_OF[tab]+' › ':''}{TAB_LABELS[tab]?.[1]||tab}</p></div>
     {apiStatus&&<span role="status" className="truncate text-[11px] font-medium text-emerald-500">{apiStatus}</span>}</div>
    {tab==='Media'&&<><MediaPanel items={assets.filter(a=>!hiddenAssets.includes(a.id))} onImport={importAssets} onAdd={addAsset} onPreview={openAsset} onRemove={a=>setHiddenAssets(prev=>[...prev,a.id])} onAddText={()=>openTab('Text')}/><Suspense fallback={null}><BinsPanel items={assets} clips={clips} registry={timeline.media} storedIds={storedIds} onAdd={addAsset} onPreview={openAsset} onStatus={setApiStatus} onRelinked={result=>{
      const a=result.asset;ownedUrls.current.add(a.url);pendingAssets.current.add(a.id);
      setAssets(prev=>[a,...prev.filter(old=>old.id!==a.id)]);
      if(result.media)timelineCommand({type:'registerMedia',media:result.media});
      setStoredIds(prev=>result.persisted?[...new Set([...prev,a.id])]:prev.filter(id=>id!==a.id));
      if(a.id===cueSource&&a.file)setVideoFile(a.file);
    }}/></Suspense></>}
    {tab==='Subtitle'&&<><SubtitlePanel subtitle={subtitle} setSubtitle={setSubtitle}/><TimelineSubtitles clips={clips} onImport={next=>{setClips(prev=>[...prev,...next]);setApiStatus('Subtitles imported')}}/></>}
    {tab==='Text'&&<TextPanel onAdd={(t,style)=>addClip({title:t,text:t,track:'text',start:time,duration:4,...style})}/>}
    {tab==='Stock'&&<StockPanel onAdd={(t:any)=>typeof t==='string'?add(t,'stock'):(()=>{const c=addClip({title:t.title,track:'stock',src:t.url,mediaKind:'video',start:time,duration:4});setSelectedId(c.id)})()}/>}
    {tab==='Graphics'&&<GraphicsPanel onAdd={(t)=>add(t,'graphic')} setLayout={setLayout}/>}
    {tab==='Layouts'&&<LayoutsPanel layout={layout} setLayout={setLayout}/>}
    {tab==='Transitions'&&<TransitionsPanel transition={selected?.transitionIn?.id??transition} clipSelected={!!selected&&(!!selected.src||!!selected.mediaKey)&&kindOf(selected)!=='audio'&&!nestedTrackIds(selected).some(id=>timeline.tracks.find(t=>t.id===id)?.locked)} initialDuration={selected?.transitionIn?.duration} setTransition={(id,duration)=>{setTransition(id);if(selected&&(selected.src||selected.mediaKey)&&kindOf(selected)!=='audio')updateSelected({transitionIn:{id:id as ClipTransition['id'],duration:duration??0.5}})}}/>}
    {tab==='Effects'&&<EffectsPanel canApply={!!selected&&(!!selected.src||!!selected.mediaKey)&&kindOf(selected)!=='audio'&&!nestedTrackIds(selected).some(id=>timeline.tracks.find(t=>t.id===id)?.locked)} onAdd={effect=>{if(selected)updateSelected({effects:[...(selected.effects||[]).filter(e=>e.id!==effect.id),effect]})}}/>}
    {tab==='Audio'&&<><AudioPanel ducking={duckMusic} setDucking={setDuckMusic} musicVolume={musicVolume} setMusicVolume={setMusicVolume} sfxVolume={sfxVolume} setSfxVolume={setSfxVolume} onAdd={(t:any)=>typeof t==='string'?void addSoundEffect(t):addClip({title:t.title,track:'audio',src:t.url,mediaKind:'audio',start:time,duration:Math.min(90,Math.max(4,duration-time)),volume:1,audioRole:'music'})}/><VoiceoverPanel available={timeline.tracks.some(t=>t.kind==='audio'&&!t.locked)} getAnchor={()=>{setPlaying(false);return {time:stateRef.current.time,epoch:projectLoadEpoch.current}}} onInsert={async(file,anchor)=>{
      const check=()=>{if(anchor.epoch!==projectLoadEpoch.current)throw new Error('Project changed — discard this take and record in the current project');if(!stateRef.current.project.timeline!.tracks.some(t=>t.kind==='audio'&&!t.locked))throw new Error('Unlock an audio track first')};
      check();const asset=await makeAsset(file);try{check()}catch(e){URL.revokeObjectURL(asset.url);throw e}registerAssets([asset]);addAsset(asset,anchor.time);setPlaying(false);setTime(anchor.time);
    }}/></>}
    {tab==='Progress'&&<ProgressPanel onAdd={(t)=>add(t,'graphic')}/>}
    {tab==='Presets'&&<PresetsPanel preset={preset} setPreset={setPreset} onApply={(p:any)=>{setPreset(p.id);setLayout(p.layout);setTransition(p.transition);setSubtitle((s:any)=>({...s,...p.subtitle,small:s.small,hero:s.hero}));setMusicVolume(Math.round(p.musicVolume*100));setSfxVolume(Math.round(p.sfxVolume*100));setApiStatus(p.name+' applied')}}/>}
    {(tab==='Skills'||tab==='Tools')&&<SkillsPanel project={project} onApplySkill={applySkill} setPreset={setPreset} setTab={(x:string)=>setTab(canonicalTab(x as EditorTab))}/>}
    {(tab==='Systems'||tab==='Tools')&&<SystemsPanel project={project} onApplySystem={applySystem} setPreset={setPreset} setLayout={setLayout} setTab={(x:string)=>setTab(canonicalTab(x as EditorTab))}/>}
    {tab==='Fine'&&<FineControlsPanel value={fine} onChange={setFine} time={time} setTime={setTime} duration={duration} selected={selected} subtitle={subtitle} setSubtitle={setSubtitle}/>}
    {(tab==='Pro'||tab==='StudioPro')&&<ProPanel onAdd={(title:string,track?:any)=>add(title,track||'graphic')} onApply={(id:string)=>setApiStatus(id)}/>}
    {tab==='MotionPilot'&&<MotionPilotPanel onAdd={(title:string,track?:any)=>add(title,track||'graphic')} setTransition={setTransition} setSubtitle={setSubtitle} transition={transition}/>}
    {tab==='CutMaster'&&<CutMasterPanel onAdd={(t:string)=>add(t,'graphic')} onVideo={cutMasterUpload} onCues={setCues} onDuration={setDuration} initialFile={videoFile} onApplyCuts={applyCuts} onExport={()=>openTab('Export')}/>}
    {tab==='StudioPro'&&<StudioProPanel onAdd={(t:string)=>add(t,'graphic')}/>}
    {tab==='Canvas'&&<CanvasStage time={time} clips={clips} onAdd={add}/>}
    {tab==='Thumbnail'&&<ThumbnailPanel/>}
    {tab==='Tools'&&<ToolsPanel/>}
    <Suspense fallback={<p className="muted text-sm">Loading panel…</p>}>
    {(tab==='Sfx'||tab==='Audio')&&<SfxLibrary onAdd={async(name,atTime)=>{if(!stateRef.current.project.timeline!.tracks.some(t=>t.kind==='audio'&&!t.locked))throw new Error('Unlock an audio track first');const {renderSfxFile}=await import('./components/SfxLibrary');const a=await makeAsset(await renderSfxFile(name));if(!stateRef.current.project.timeline!.tracks.some(t=>t.kind==='audio'&&!t.locked)){URL.revokeObjectURL(a.url);throw new Error('Unlock an audio track first')}registerAssets([a]);addClip({title:'SFX: '+name,track:'audio',src:a.url,mediaKey:a.id,mediaKind:'audio',start:atTime,duration:a.duration,sourceDuration:a.duration,audioRole:'sfx',volume:1});}} playheadTime={time} volume={sfxVolume} onVolumeChange={setSfxVolume}/>}
    {(tab==='GraphicsBrowser'||tab==='Graphics')&&<GraphicsBrowser onAdd={(item:any)=>add(item?.name||item?.title||'Graphic','graphic')}/>}
    {(tab==='ProPanels'||tab==='StudioPro')&&<ProPanels/>}
    {tab==='AutoZoom'&&<AutoZoomPanel onAdd={(t:string)=>add(t,'graphic')} cues={cues} currentTime={time} duration={duration}/>}
    {(tab==='Silence'||tab==='CutMaster')&&<SilencePanel onAdd={(t:string)=>add(t,'graphic')} durationMs={Math.round(duration*1000)}/>}
    {(tab==='CaptionStyle'||tab==='Subtitle')&&<CaptionStylePanel smallText={subtitle.small} heroText={subtitle.hero} onApply={(cfg:any)=>{if(cfg?.styleId==='karaoke-purple')setSubtitle(s=>({...s,entrance:KARAOKE_ID,heroColor:KARAOKE_SPOKEN_COLOR,gradient:false}));else if(cfg?.heroColor||cfg?.highlightColor)setSubtitle(s=>({...s,heroColor:cfg.heroColor??cfg.highlightColor,entrance:isKaraokeId(s.entrance)?'pop':s.entrance,gradient:!!cfg.gradient}));setApiStatus('Caption style applied')}}/>}
    {(tab==='Stock2'||tab==='Stock')&&<StockPanel2 onAdd={(t:any)=>addClip({title:t.title||t.name||'Stock',track:'stock',src:t.url||t.src,mediaKind:'video',start:time,duration:t.duration||4})}/>}
    {(tab==='Music2'||tab==='Audio')&&<MusicPanel2 onAdd={(t:any)=>addClip({title:t.title||t.name||'Music',track:'audio',src:t.url||t.src,mediaKind:'audio',start:time,duration:Math.min(90,Math.max(4,duration-time)),volume:musicVolume/100,audioRole:'music'})} volume={musicVolume} onVolumeChange={setMusicVolume} ducking={duckMusic} onDuckingChange={setDuckMusic}/>}
    {tab==='Beat'&&<BeatPanel cues={cues} duration={duration} onAdd={(t:string)=>add(t,'graphic')}/>}
    {(tab==='Templates'||tab==='Presets')&&<TemplatesPanel onApply={(t:any)=>{if(t?.preset)setPreset(t.preset);if(t?.layout)setLayout(t.layout);setApiStatus((t?.name||'Template')+' applied')}}/>}
    {tab==='SafeZone'&&<div className="relative mx-auto aspect-[9/16] max-h-[520px] w-full max-w-[300px] overflow-hidden rounded-xl bg-black"><SafeZoneOverlay/></div>}
    {tab==='Loudness'&&<LoudnessPanel onDuckingChange={setDuckMusic}/>}
    {tab==='Speed'&&<SpeedPanel duration={duration} onApply={(p:any)=>{if(selected&&typeof p?.rate==='number')updateSelected({rate:p.rate});setApiStatus('Speed applied')}}/>}
    {(tab==='Filter'||tab==='Effects')&&<FilterPanel onAdd={(t:string)=>add(t,'graphic')}/>}
    {(tab==='Shapes'||tab==='Graphics')&&<ShapesPanel onAdd={(s:any)=>add(s?.name||s?.title||'Shape','graphic')}/>}
    {(tab==='Stickers'||tab==='Graphics')&&<StickersPanel onAdd={(s:any)=>add(s?.name||s?.title||'Sticker','graphic')}/>}
    {(tab==='Frames'||tab==='Graphics')&&<FramesPanel onApply={(f:any)=>add('Frame: '+(f?.name||f?.id||'frame'),'graphic')}/>}
    {tab==='EndScreen'&&<EndScreenPanel onAdd={(t:string)=>add(t,'graphic')}/>}
    {tab==='Chart'&&<ChartPanel onAdd={(t:string)=>add(t,'graphic')}/>}
    {tab==='Countdown'&&<CountdownPanel onAdd={(s:any)=>add(s?.label||s?.name||'Countdown','graphic')}/>}
    {tab==='LowerThird'&&<LowerThirdPanel onApply={(p:any)=>add(p?.title||p?.name||'Lower third','text')}/>}
    {tab==='Waveform'&&<WaveformPanel duration={duration} currentTime={time} onSeek={setTime}/>}
    {tab==='Shortcuts'&&<ShortcutsPanel/>}
    {(tab==='TextAnim'||tab==='Subtitle')&&(selected?.track==='text'&&!selected.compound&&!nestedTrackIds(selected).some(id=>timeline.tracks.find(t=>t.id===id)?.locked)?<><p className="muted p-2 text-xs">Apply to selected text clip. Canvas preview and export use the same timeline animation; card samples are illustrative.</p><TextAnimPanel key={selected.id} initialId={selected.textMotion?.id} sampleText={selected.text??subtitle.hero} onApply={a=>{updateSelected({textMotion:{id:a.id,duration:a.durationMs/1000*(selected.rate??1),sourceOrigin:selected.sourceOffset??0}});setPlaying(false);setTime(selected.start);setApiStatus('Text clip animation applied — play to preview')}}/></>:<div className="card p-3 text-xs">Select an unlocked text clip on the timeline to apply an animation.<button className="btn2 mt-2 block" onClick={()=>openTab('Text')}>Open text tools</button></div>)}
    {tab==='Background'&&<BackgroundPanel value={chrome.background} onChange={(background:any)=>{setChrome(saveExportState({...chrome,background}));setApiStatus('Background saved')}}/>}
    {tab==='LogoWatermark'&&<LogoWatermarkPanel value={chrome.logo} onChange={(logo:any)=>{setChrome(saveExportState({...chrome,logo}));setApiStatus('Logo saved')}}/>}
    {(tab==='ProgressBar'||tab==='Progress')&&<ProgressBarPanel value={chrome.progressBar} onChange={(progressBar:any)=>{setChrome(saveExportState({...chrome,progressBar}));setApiStatus('Progress bar saved')}}/>}
    </Suspense>
    {tab==='Export'&&<ExportPanel projectName={name} composition={composition} onStart={()=>setPlaying(false)}/>}
   </section>
   <main data-live-target="preview" className="editor-main min-h-0 min-w-0">
    <Preview playing={playing} setPlaying={setPlaying} time={time} setTime={setTime} duration={duration} subtitle={subtitle} layout={layoutForPreview(layout)} composition={realMode?composition:undefined} selectedClip={selected} selectedLocked={!!selected&&nestedTrackIds(selected).some(id=>timeline.tracks.find(t=>t.id===id)?.locked)} onSelectClip={id=>{const root=clips.find(c=>c.id===id||id.startsWith(c.id+'::'));if(root)setSelectedId(root.id)}} onUpdateClip={updateClip} cues={cues} onSubtitleChange={setSubtitle} onCuesChange={setCues} onViewChange={setCompositionView}/>
   </main>
   <section data-live-target="timeline" aria-label="Timeline workspace" className="editor-timeline min-h-0 min-w-0">
     <Timeline clips={resolvedClips} setClips={setClips} time={time} setTime={setTime} duration={duration} selectedId={activeSelectedId} onSelect={setSelectedId} onSplit={splitAtPlayhead} canSplit={canSplit} onDelete={deleteSelected} onRippleDelete={ripple} onUndo={undo} onRedo={redo} canUndo={canUndo} canRedo={canRedo} timeline={timeline} onCommand={timelineCommand}/></section>
   <aside data-live-target="inspector" className="editor-inspector min-h-0 min-w-0">
    <Inspector selected={selected} audioSource={resolvedClips.find(c=>c.id===selected?.id)?.src} locked={!!selected&&nestedTrackIds(selected).some(id=>timeline.tracks.find(t=>t.id===id)?.locked)} time={time} onSeek={t=>{setPlaying(false);setTime(t)}} missingMedia={!!(selected?.mediaKey||selected?.mediaId)&&!resolvedClips.find(c=>c.id===selected.id)?.src} onRelink={relinkSelected} onUpdate={updateSelected} onDelete={deleteSelected} onDuplicate={()=>{if(selected){const copy={...selected,id:newClipId(),groupId:undefined,startFrame:undefined,start:selected.start+selected.duration};setClips(c=>[...c,copy]);setSelectedId(copy.id)}}}/>
    <div className="flex items-center justify-between gap-2 border-t border-border-subtle p-3 text-[11px] font-medium muted"><span>{preset} · {layout}</span><span>{appliedSkills.length} skills</span></div>
   </aside>
  </div>
  <LiveCursor onTab={(t)=>openTab(t)} onAddClip={(c)=>addClip(c)} onSubtitle={(t)=>setSubtitle(s=>({...s,hero:t}))} onSeek={(t)=>setTime(t)}/>
  <BottomNav tab={tab} onTab={openTab} onAction={(a)=>{if(a==='home')setView('home');else if(a==='save')save();else if(a==='load')load();else if(a==='copy')copyJson();else if(a==='downloadJson')downloadJson();else if(a==='import'){const i=document.createElement('input');i.type='file';i.accept='application/json,.json';i.onchange=()=>{const f=i.files?.[0];if(f)importJson(f)};i.click()}}}/></>}
 </div>
}
