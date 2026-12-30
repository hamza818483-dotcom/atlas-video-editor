import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { Clip, ClipTransform, SubtitleStyle } from '../types';
import {TimelineRenderer,type Composition,type CompositionView,type HitRegion} from '../lib/timelineRenderer';
import {frameAt,kindOf,sourceTime,rateOf,activeAt} from '../lib/composition';
import type { CaptionCue } from '../auto/captions';
import {startFaceTracking,panForFaceX,type FaceTrackStatus} from '../lib/faceTrack';
import ColorWheel from './ColorWheel';
import {karaokeWordStyle,isKaraokeId} from '../lib/subtitleAnim';
import {transformAt,writeKeyframe,normalizeTransform} from '../lib/clipVisuals';

export interface PreviewProps {
  playing: boolean;
  setPlaying: (playing: boolean) => void;
  time: number;
  setTime: (time: number) => void;
  duration: number;
  subtitle: SubtitleStyle;
  layout: string;
  composition?:Composition;
  onViewChange?:(view:CompositionView)=>void;
  selectedClip?:Clip|null;
  selectedLocked?:boolean;
  onSelectClip?:(id:string)=>void;
  onUpdateClip?:(id:string,patch:Partial<Clip>)=>void;
  cues?: CaptionCue[];

  onSubtitleChange?: (s: SubtitleStyle) => void;
  onCuesChange?: (cues: CaptionCue[]) => void;
}

const FONT = "'Hind Siliguri', 'Inter', system-ui, sans-serif";

function formatTime(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const minutes = Math.floor(safe / 60);
  const rest = safe - minutes * 60;
  return `${minutes}:${rest.toFixed(1).padStart(4, '0')}`;
}

export default function Preview({
  playing,
  setPlaying,
  time,
  setTime,
  duration,
  subtitle,
  layout,
  composition,
  selectedClip,selectedLocked,onSelectClip,onUpdateClip,
  onViewChange,
  cues,

  onSubtitleChange,
  onCuesChange,
}: PreviewProps) {
  const canvasRef=useRef<HTMLCanvasElement|null>(null);
  const rendererRef=useRef<TimelineRenderer|null>(null);
  const [mediaIssue,setMediaIssue]=useState('');
  const [hitRegion,setHitRegion]=useState<HitRegion|null>(null);
  const [draftTransform,setDraftTransform]=useState<{id:string;value:ClipTransform}|null>(null);
  const [inlineEdit,setInlineEdit]=useState<{id:string;text:string}|null>(null);
  const clipGesture=useRef<{id:string;mode:'move'|'scale'|'rotate';x:number;y:number;cx:number;cy:number;w:number;h:number;initial:ClipTransform;value:ClipTransform}|null>(null);
  const selectedRef=useRef(selectedClip?.id);selectedRef.current=selectedClip?.id;
  useEffect(()=>{setInlineEdit(null);setDraftTransform(null);clipGesture.current=null},[selectedClip?.id]);
  const syncRegion=()=>{
    const next=selectedRef.current?rendererRef.current?.regionFor(selectedRef.current)??null:null;
    setHitRegion(old=>JSON.stringify(old)===JSON.stringify(next)?old:next);
  };

  const stageRef = useRef<HTMLDivElement | null>(null);
  // Frame resize + media zoom/pan (persisted): user/Muse dujonei frame choto-boro, zoom in/out korte parbe.
  const [frame, setFrame] = useState<'small'|'medium'|'large'|'full'>(() => { try { return (JSON.parse(localStorage.getItem('atlas-preview-frame-v1')||'{}').frame) || 'large'; } catch { return 'large'; } });
  const [zoom, setZoom] = useState<number>(() => { try { const z=Number(JSON.parse(localStorage.getItem('atlas-preview-frame-v1')||'{}').zoom); return z>=0.5&&z<=2.5?z:1; } catch { return 1; } });
  const [pan, setPan] = useState<{x:number;y:number}>(() => { try { const v=JSON.parse(localStorage.getItem('atlas-preview-frame-v1')||'{}').pan; return v&&Number.isFinite(v.x)?v:{x:50,y:32}; } catch { return {x:50,y:32}; } });
  const dragRef = useRef<{x:number;y:number;moved:boolean}|null>(null);
  const rawRef = useRef<HTMLVideoElement|null>(null);
  const [pinned,setPinned]=useState(false);
  const [beatCfg,setBeatCfg]=useState(()=>{try{return {enabled:true,interval:3.2,holdMs:140,...JSON.parse(localStorage.getItem('atlas-beat')||'{}')}}catch{return {enabled:true,interval:3.2,holdMs:140}}});
  useEffect(()=>{const f=(e:any)=>setBeatCfg((b:any)=>({...b,...e.detail}));window.addEventListener('atlas-beat',f);return()=>window.removeEventListener('atlas-beat',f)},[]);
  const [compare,setCompare]=useState(()=>{try{const saved=localStorage.getItem('atlas-preview-compare');return saved===null?window.innerWidth>=1024:saved==='1'}catch{return false}});
  useEffect(()=>{try{localStorage.setItem('atlas-preview-compare',compare?'1':'0')}catch{}},[compare]);
  const [compareSplit,setCompareSplit]=useState(()=>{try{const n=Number(localStorage.getItem('atlas-compare-split')||50);return Number.isFinite(n)?Math.max(30,Math.min(70,n)):50}catch{return 50}});
  const compareRow=useRef<HTMLDivElement|null>(null);
  useEffect(()=>{try{localStorage.setItem('atlas-compare-split',String(compareSplit))}catch{}},[compareSplit]);
  const splitAt=(clientX:number)=>{const r=compareRow.current?.getBoundingClientRect();if(r&&r.width)setCompareSplit(Math.max(30,Math.min(70,(clientX-r.left)/r.width*100)))};

  // Project share link: compare default on (applyProject dispatches this).
  useEffect(()=>{const f=(e:any)=>setCompare(e.detail!==false);window.addEventListener('atlas-compare',f);return()=>window.removeEventListener('atlas-compare',f)},[]);
  // Head tracking auto-reframe (default on): matha je dike norbe screen-o
  // sedike norbe, speaker centred, EMA+deadzone so no jitter. Samples a
  // hidden synced copy of the source; the raw compare video is untouched.
  // No FaceDetector in this browser = honest fallback, manual pan stays.
  const [headTracking,setHeadTracking]=useState(()=>{try{const s=localStorage.getItem('atlas-head-tracking');return s===null?false:s==='1'}catch{return false}});
  useEffect(()=>{try{localStorage.setItem('atlas-head-tracking',headTracking?'1':'0')}catch{}},[headTracking]);
  const sampleRef=useRef<HTMLVideoElement|null>(null);
  const [track,setTrack]=useState<{cx:number;cy:number;aspect:number}|null>(null);
  const [trackStatus,setTrackStatus]=useState<FaceTrackStatus>('idle');
  // Inline click-to-edit text (subtitle/headline/cue), drag move, resize handle.
  const [selText,setSelText]=useState<'small'|'hero'|'cue'|null>(null);
  const [editText,setEditText]=useState<string|null>(null);
  const [textPos,setTextPos]=useState<{x:number;y:number}>(()=>{try{return JSON.parse(localStorage.getItem('atlas-text-pos')||'{"x":50,"y":16}')}catch{return{x:50,y:16}}});
  const [textFont,setTextFont]=useState(()=>{try{return localStorage.getItem('atlas-text-font')||FONT}catch{return FONT}});
  const [overlay,setOverlay]=useState<{title:string;glyph?:string;anim:string;sfx:string;size:number;x:number;y:number;start?:number;end?:number;videoUrl?:string}|null>(()=>{try{return JSON.parse(localStorage.getItem('atlas-overlay')||'null')}catch{return null}});
  useEffect(()=>{const f=(e:any)=>{const d=e.detail;setOverlay({title:d.title,glyph:d.glyph,anim:d.anim,sfx:d.sfx,size:1,x:50,y:12,start:d.start,end:d.end,videoUrl:d.videoUrl})};window.addEventListener('atlas-graphic',f);return()=>window.removeEventListener('atlas-graphic',f)},[]);
  useEffect(()=>{try{localStorage.setItem('atlas-overlay',JSON.stringify(overlay))}catch{}},[overlay]);
  const textDrag=useRef<{x:number;y:number;moved:boolean;mode:'move'|'resize'}|null>(null);
  useEffect(()=>{try{localStorage.setItem('atlas-text-pos',JSON.stringify(textPos));localStorage.setItem('atlas-text-font',textFont)}catch{}},[textPos,textFont]);
  const commitText=()=>{ if(editText===null||!selText) return; const v=editText.trim();
    if(selText==='cue'&&activeCue&&onCuesChange&&cues){ const words=v.split(/\s+/).filter(Boolean); const span=Math.max(0.3,activeCue.end-activeCue.start);
      onCuesChange(cues.map(c=>c.id===activeCue.id?{...c,text:v,words:words.map((w,i)=>({index:i,word:w,start:c.start+span*i/Math.max(1,words.length),end:c.start+span*(i+1)/Math.max(1,words.length)}))}:c)); }
    else if(onSubtitleChange&&(selText==='small'||selText==='hero')) onSubtitleChange({...subtitle,[selText]:v});
    setEditText(null); };
  const openEdit=(kind:'small'|'hero'|'cue',value:string)=>{setSelText(kind);setEditText(value)};
  useEffect(()=>{ try{localStorage.setItem('atlas-preview-frame-v1',JSON.stringify({frame,zoom,pan}))}catch{} },[frame,zoom,pan]);
  const frameScale=frame==='small'?.62:frame==='medium'?.82:frame==='full'?1:.95;
  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const safeTime = Math.min(Math.max(Number.isFinite(time) ? time : 0, 0), safeDuration || 0);
  const rawClip=composition?frameAt(composition.clips,safeTime,composition.tracks).visual.filter(c=>kindOf(c)==='video').slice(-1)[0]:undefined;
  const videoSrc=rawClip?.src;
  const cueClip=composition?.cueSource?composition.clips.find(c=>activeAt(c,safeTime)&&(c.mediaKey===composition.cueSource||c.mediaId===composition.cueSource||c.captionSourceId===composition.cueSource||c.src===composition.cueSource)):undefined;
  const cueClock=composition?.cueSource?(cueClip?sourceTime(cueClip,safeTime):-1):safeTime;
  // Effective pan: head tracking (when locked on) drives x so the face
  // lands centred; y stays the manual pan so the face keeps its upper
  // band clear of subtitles. Manual pan state/persistence is untouched.
  const effectivePan=headTracking&&track&&(trackStatus==='tracking'||trackStatus==='no-face')
    ?{x:panForFaceX(track.cx,{sourceAspect:track.aspect,stageAspect:9/16,zoom}),y:pan.y}
    :pan;
  const effPanX=effectivePan.x,effPanY=effectivePan.y;
  useEffect(()=>{onViewChange?.({zoom,pan:{x:effPanX,y:effPanY},captionPosition:textPos,captionFont:textFont,beat:beatCfg})},[zoom,effPanX,effPanY,textPos,textFont,beatCfg,onViewChange]);
  // size arrives as a multiplier (1 = 100%) or px (42-64); normalize to px.
  const rawSize = Number.isFinite(subtitle.size) && subtitle.size > 0 ? subtitle.size : 64;
  const heroSize = rawSize <= 3 ? rawSize * 64 : rawSize;
  // Sabbir punch-in: jump-cut scale alternates every ~2.4s of playhead time.
  const activeCue = cues?.find((c) => cueClock >= c.start && cueClock < c.end + 0.08) || null;
  const punchSegment = activeCue ? activeCue.id : Math.floor(safeTime / 2.4);
  const punchScale = punchSegment % 2 === 0 ? 1.03 : 1.16;
  const beatPhase = beatCfg.enabled && safeTime>0.5 ? safeTime % Math.min(4,Math.max(2.5,beatCfg.interval)) : 99;
  const beatHold = Math.min(167,Math.max(100,beatCfg.holdMs))/1000;
  const beatScale = !beatCfg.enabled||beatPhase>=beatHold+0.45||beatPhase<beatHold?1:1+0.03*Math.exp(-(beatPhase-beatHold)/0.07);
  const mediaStyle: CSSProperties = {
    transform: `scale(${(punchScale*zoom*beatScale).toFixed(3)})`,
    transformOrigin: `${effectivePan.x}% ${effectivePan.y}%`,
    transition: 'transform 480ms cubic-bezier(0.22, 1, 0.36, 1), transform-origin 480ms cubic-bezier(0.22, 1, 0.36, 1)',
    // Warm grade: gentle sepia + saturation/contrast lift, skin stays natural.
    filter: 'sepia(0.22) saturate(1.22) contrast(1.06) brightness(1.03) hue-rotate(-8deg)',
  };
  // Karaoke: hero words light up one by one; upcoming words stay dim.
  const heroWords = (subtitle.hero || '').trim().split(/\s+/).filter(Boolean);
  const activeWord = heroWords.length ? Math.floor(safeTime / 0.45) % heroWords.length : 0;

  const previewComposition=useMemo(()=>{
    if(!composition||!draftTransform)return composition;
    return {...composition,clips:composition.clips.map(c=>c.id===draftTransform.id?{...c,...(c.keyframes?.length?{keyframes:writeKeyframe(c,safeTime,draftTransform.value)}:{transform:draftTransform.value})}:c)};
  },[composition,draftTransform,safeTime]);
  const latest=useRef({composition:previewComposition,time:safeTime,playing});latest.current={composition:previewComposition,time:safeTime,playing};
  const startGesture=(event:React.PointerEvent,mode:'move'|'scale'|'rotate')=>{
    const canvas=canvasRef.current;if(!canvas||!selectedClip||selectedClip.compound||selectedLocked||!hitRegion)return;
    event.preventDefault();event.stopPropagation();stageRef.current?.setPointerCapture(event.pointerId);setPlaying(false);
    const r=canvas.getBoundingClientRect(),initial=transformAt(selectedClip,safeTime);
    clipGesture.current={id:selectedClip.id,mode,x:event.clientX,y:event.clientY,cx:r.left+hitRegion.x/canvas.width*r.width,cy:r.top+hitRegion.y/canvas.height*r.height,w:r.width,h:r.height,initial,value:initial};
  };
  const updateGesture=(event:React.PointerEvent)=>{
    const g=clipGesture.current;if(!g)return;event.stopPropagation();
    const dx=event.clientX-g.x,dy=event.clientY-g.y;
    const patch=g.mode==='move'?{x:g.initial.x+dx/g.w*100,y:g.initial.y+dy/g.h*100}:g.mode==='scale'?{scale:g.initial.scale*Math.exp(dx/g.w*2)}:{rotation:((g.initial.rotation+dx/g.w*360+540)%360)-180};
    g.value=normalizeTransform({...g.initial,...patch});setDraftTransform({id:g.id,value:g.value});
  };
  const finishGesture=(event:React.PointerEvent,commit:boolean)=>{
    const g=clipGesture.current;if(!g)return;event.stopPropagation();clipGesture.current=null;dragRef.current={x:event.clientX,y:event.clientY,moved:true};setDraftTransform(null);
    if(commit&&selectedClip?.id===g.id&&JSON.stringify(g.initial)!==JSON.stringify(g.value))onUpdateClip?.(g.id,selectedClip.keyframes?.length?{keyframes:writeKeyframe(selectedClip,safeTime,g.value)}:{transform:g.value});
  };
  const hitAt=(event:React.MouseEvent<HTMLCanvasElement>)=>{
    const canvas=event.currentTarget,r=canvas.getBoundingClientRect();return rendererRef.current?.hitTest((event.clientX-r.left)/r.width*canvas.width,(event.clientY-r.top)/r.height*canvas.height);
  };
  const commitInline=()=>{if(inlineEdit){onUpdateClip?.(inlineEdit.id,{text:inlineEdit.text,title:inlineEdit.text||'Text'});setInlineEdit(null)}};

  useEffect(()=>{
    const canvas=canvasRef.current;if(!canvas||!composition)return;
    const renderer=new TimelineRenderer(canvas);rendererRef.current=renderer;
    // Resume Web Audio from a real gesture (also covers keyboard playback).
    const unlock=()=>{if(latest.current.composition?.clips.some(c=>c.src&&kindOf(c)!=='image'))void renderer.enablePreviewAudio().catch(()=>{})};
    window.addEventListener('pointerdown',unlock,{capture:true});window.addEventListener('keydown',unlock,{capture:true});
    let raf=0,last=0,lastComp:Composition|undefined;
    const tick=(now:number)=>{const state=latest.current;if(state.composition){
      if(lastComp!==state.composition){renderer.reconcile(state.composition.clips);lastComp=state.composition}
      if(state.playing||now-last>80){renderer.render(state.composition,state.time,state.playing);syncRegion();setMediaIssue(renderer.issue(state.composition,state.time));last=now}
    }raf=requestAnimationFrame(tick)};
    raf=requestAnimationFrame(tick);return()=>{cancelAnimationFrame(raf);window.removeEventListener('pointerdown',unlock,true);window.removeEventListener('keydown',unlock,true);renderer.dispose();rendererRef.current=null;setMediaIssue('')}
  },[!!composition]);
  useEffect(()=>{if(previewComposition){rendererRef.current?.render(previewComposition,safeTime,playing);syncRegion();if(!playing)rendererRef.current?.pause()}},[previewComposition,safeTime,playing,selectedClip?.id]);
  const syncRaw=()=>{
    if(!rawClip)return;const target=sourceTime(rawClip,safeTime);for(const raw of [rawRef.current,sampleRef.current]){if(!raw)continue;
    raw.muted=true;raw.playbackRate=rateOf(rawClip);
    if(raw.readyState>=1&&Math.abs(raw.currentTime-target)>(playing ? .18 : .005)&&!raw.seeking)raw.currentTime=Math.min(raw.duration||target,target);
    if(playing&&raw.paused)void raw.play().catch(()=>{});if(!playing)raw.pause()}
  };
  useEffect(syncRaw,[compare,headTracking,rawClip,safeTime,playing]);
  useEffect(()=>{
    const el=sampleRef.current;
    if(!headTracking||!videoSrc||!el){setTrackStatus('idle');return}
    const handle=startFaceTracking(el,(s)=>{
      setTrack(prev=>prev&&Math.abs(prev.cx-s.cx)<0.001&&Math.abs(prev.cy-s.cy)<0.001&&prev.aspect===s.aspect?prev:{cx:s.cx,cy:s.cy,aspect:s.aspect});
    },{onStatus:setTrackStatus});
    return ()=>handle.stop();
  },[headTracking,videoSrc]);
  const seekBoth=(t:number)=>setTime(t);
  useEffect(()=>{if(!playing){document.querySelectorAll('audio,video').forEach(el=>(el as HTMLMediaElement).pause());window.dispatchEvent(new CustomEvent('atlas-pause-all'))}},[playing]);
  const togglePlaying = () => {
    if (dragRef.current?.moved) { dragRef.current = null; return; }
    if (!playing && safeDuration > 0 && safeTime >= safeDuration) setTime(0);
    if(!playing)void rendererRef.current?.enablePreviewAudio().catch(()=>{});
    setPlaying(!playing);
  };

  const renderMedia = (label: string) => (
    <div className="relative h-full w-full overflow-hidden bg-gray-950">
      <div
        aria-label={label}
        style={mediaStyle}
        className="relative h-full w-full overflow-hidden bg-[linear-gradient(165deg,#1f2937_0%,#14532d_52%,#7c2d12_115%)]"
      >
        <div className="absolute -right-[18%] -top-[10%] h-[55%] w-[75%] rounded-full bg-emerald-300/20 blur-2xl" />
        <div className="absolute -left-[22%] top-[38%] h-[42%] w-[70%] rounded-full bg-orange-300/20 blur-2xl" />
        {/* Speaker placeholder: face stays in the upper half, clear of subtitles. */}
        <svg
          viewBox="0 0 200 220"
          className="absolute left-1/2 top-[7%] h-[52%] -translate-x-1/2 text-white/90"
          role="img"
          aria-label="Speaker area"
        >
          <circle cx="100" cy="62" r="38" fill="currentColor" opacity="0.92" />
          <path
            d="M28 220c4-52 34-78 72-78s68 26 72 78Z"
            fill="currentColor"
            opacity="0.72"
          />
          <rect x="143" y="96" width="10" height="58" rx="5" fill="#111827" opacity="0.85" />
          <circle cx="148" cy="88" r="15" fill="#111827" opacity="0.9" />
        </svg>
        <span className="absolute left-1/2 top-[4%] -translate-x-1/2 whitespace-nowrap rounded-full bg-black/35 px-3 py-1 text-[11px] font-semibold tracking-wide text-white">
          SPEAKER
        </span>
      </div>
      {/* Warm grade wash over the media only (never over subtitles). */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(249,115,22,0.14),rgba(120,53,15,0.10)_55%,rgba(0,0,0,0.12))] mix-blend-overlay"
      />
    </div>
  );

  const renderStageContent = () => {
    switch (layout) {
      case 'mobile-tab':
        return (
          <div className="absolute inset-0 bg-[linear-gradient(160deg,#e5e7eb,#cbd5e1_55%,#94a3b8)]">
            {/* Layer frame guides (reference: mobile tab zoom-out) */}
            {['left-3 top-3 border-l-[3px] border-t-[3px]','right-3 top-3 border-r-[3px] border-t-[3px]','left-3 bottom-3 border-l-[3px] border-b-[3px]','right-3 bottom-3 border-r-[3px] border-b-[3px]'].map(c=>(
              <span key={c} aria-hidden="true" className={`absolute z-10 h-7 w-7 border-[#FF8A50] ${c}`} />
            ))}
            <span className="absolute left-[6%] top-[46%] z-10 -rotate-90 text-[10px] font-extrabold tracking-[0.25em] text-gray-600">LAYER</span>
            <span className="absolute right-[6%] top-[46%] z-10 rotate-90 text-[10px] font-extrabold tracking-[0.25em] text-gray-600">FRAME</span>
            <div className="absolute left-1/2 top-[4%] h-[92%] w-[64%] -translate-x-1/2 overflow-hidden rounded-[2rem] border-[7px] border-gray-950 bg-gray-950 shadow-2xl outline-dashed outline-2 outline-offset-4 outline-[#FF8A50]/70">
              <div className="absolute inset-0">{renderMedia('Mobile video')}</div>
              <div className="absolute left-1/2 top-2 z-10 h-5 w-24 -translate-x-1/2 rounded-full bg-black" />
              <div className="absolute inset-x-0 bottom-0 z-10 flex h-[7%] items-center justify-around bg-black/55 px-[10%] backdrop-blur-sm">
                {[0, 1, 2, 3].map((item) => (
                  <span
                    key={item}
                    className={`h-2 w-2 rounded-full ${item === 0 ? 'bg-white' : 'bg-white/45'}`}
                  />
                ))}
              </div>
            </div>
          </div>
        );
      case 'left-square-right-panel':
        return (
          <div className="absolute inset-0 bg-[linear-gradient(165deg,#fff7e8,#fde68a_130%)]">
            {/* Left small square video (hero) */}
            <div className="absolute left-[5%] top-[10%] aspect-square w-[46%] overflow-hidden rounded-[1.2rem] shadow-xl ring-1 ring-black/10">
              {renderMedia('Square video')}
            </div>
            {/* Right text / icon / box */}
            <aside className="absolute right-[5%] top-[10%] flex w-[41%] flex-col" style={{fontFamily:FONT}}>
              <span className="animate-icon-pop flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FF8A50] text-white shadow-lg" aria-hidden="true">
                <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/><circle cx="12" cy="12" r="3.2"/></svg>
              </span>
              <p className="mt-3 text-[11px] font-bold uppercase tracking-[0.18em] text-emerald-700">ATLAS</p>
              <p className="mt-1 font-extrabold leading-tight text-gray-900" style={{fontSize:'clamp(16px,6.5cqw,30px)'}}>{subtitle.hero || 'মূল পয়েন্ট'}</p>
              <p className="mt-2 font-semibold leading-snug text-gray-600" style={{fontSize:'clamp(11px,3.6cqw,16px)'}}>{subtitle.small || ''}</p>
              <div className="mt-4 space-y-2">
                {['ক','খ','গ'].map((k,i)=>(
                  <div key={k} className="flex items-center gap-2 rounded-xl border border-amber-200 bg-white/90 px-2.5 py-2 shadow-sm">
                    <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold text-white ${i===0?'bg-emerald-600':'bg-gray-400'}`}>{k}</span>
                    <span className="h-2 flex-1 rounded-full bg-gray-300" />
                  </div>
                ))}
              </div>
            </aside>
          </div>
        );
      case 'cream-cards':
        return (
          <div className="absolute inset-0 bg-[#fff7e8]">
            <div className="absolute inset-x-[6%] top-[5%] h-[47%] overflow-hidden rounded-[1.6rem] shadow-lg ring-1 ring-black/5">
              {renderMedia('Cream card video')}
            </div>
            <div className="absolute inset-x-[6%] top-[56%] space-y-3">
              {[0, 1].map((item) => (
                <div
                  key={item}
                  className="rounded-2xl border border-amber-100 bg-white/95 p-3 shadow-sm"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`h-8 w-8 shrink-0 rounded-xl ${item === 0 ? 'bg-emerald-100' : 'bg-orange-100'}`}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block h-2.5 w-3/4 rounded-full bg-gray-800/75" />
                      <span className="mt-2 block h-2 w-1/2 rounded-full bg-gray-300" />
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      case 'speaker-stock-split':
        return (
          <div className="absolute inset-0 bg-gray-950">
            <div className="absolute inset-x-0 top-0 h-[46%] overflow-hidden bg-[linear-gradient(160deg,#7dd3fc,#34d399)]">
              <span className="absolute left-3 top-3 rounded bg-black/60 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white">Stock</span>
              <div className="absolute -left-6 bottom-0 h-[70%] w-[65%] bg-emerald-700/70 [clip-path:polygon(0_100%,55%_0,100%_100%)]" />
              <div className="absolute -right-4 bottom-0 h-[55%] w-[55%] bg-emerald-800/70 [clip-path:polygon(0_100%,45%_0,100%_100%)]" />
            </div>
            <div className="absolute inset-x-0 top-[46%] h-[3px] bg-[#FF8A50]" />
            <div className="absolute inset-x-0 bottom-0 top-[46%]">{renderMedia('Speaker video')}</div>
          </div>
        );
      case 'closing-lower-third':
        return (
          <div className="absolute inset-0">
            <div className="absolute inset-0">{renderMedia('Closing video')}</div>
            <div className="absolute inset-x-0 bottom-[24%] z-10 flex items-center gap-3 bg-white/95 px-4 py-3 shadow-xl" style={{fontFamily:FONT}}>
              <span className="h-10 w-1.5 shrink-0 rounded-full bg-[#FF8A50]" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-extrabold text-gray-900" style={{fontSize:'clamp(14px,5cqw,22px)'}}>{subtitle.hero || 'ATLAS'}</span>
                <span className="block truncate font-semibold text-gray-500" style={{fontSize:'clamp(11px,3.6cqw,15px)'}}>{subtitle.small || 'Medical Preparation'}</span>
              </span>
              <img src="/logo-icon.png" alt="" className="h-10 w-10 shrink-0 rounded-xl object-cover" />
            </div>
          </div>
        );
      case 'full':
      default:
        return <div className="absolute inset-0">{renderMedia('Full-screen video')}</div>;
    }
  };

  const subtitleWidth = layout === 'mobile-tab' ? 'w-[60%]' : 'w-[90%]';
  // No tight box/pill behind subtitle words: text sits directly on the
  // full-width lower gradient scrim (edge-to-edge, bottom ~35%, black
  // 0.6 at the bottom fading up to 0). White smaller top line, big
  // keyword in orange gradient #FFE873 -> #F97316, black shadow,
  // spoken word brighter. Bottom band only, face stays clear.
  const gradientOn = !!subtitle.gradient;
  const gradientText = (spoken = false): CSSProperties => gradientOn ? {
    backgroundImage: 'linear-gradient(90deg, #FFE873, #F97316)',
    WebkitBackgroundClip: 'text',
    backgroundClip: 'text',
    color: 'transparent',
    filter: spoken
      ? 'drop-shadow(0 2px 6px rgba(0,0,0,0.9)) brightness(1.18)'
      : 'drop-shadow(0 2px 6px rgba(0,0,0,0.85))',
  } : {};
  const effectiveBottom = Math.min(26, Math.max(10, textPos.y));

  return (
    <section data-pinned={pinned} className="preview-panel card flex min-h-0 flex-1 flex-col p-3" aria-label="Video preview">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-sm font-bold text-gray-900">Preview</h2>
        <div className="flex items-center gap-2 text-[11px] font-semibold text-gray-500">
          <span className="rounded-full bg-gray-100 px-2.5 py-1">9:16 · 1080×1920</span>
          <span className="max-w-36 truncate rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700">
            {layout || 'full'}
          </span>
        </div>
      </div>

      <div className="preview-controls mb-2 flex items-center gap-2 overflow-x-auto pb-1" aria-label="Frame size and zoom ফ্রেম ও জুম">
        <span className="text-[11px] font-extrabold text-gray-500">ফ্রেম</span><button type="button" className="lg:hidden btn2" aria-pressed={pinned} onClick={()=>setPinned(v=>!v)}>{pinned?"Unpin preview":"Pin preview"}</button>
        {([['small','ছোট'],['medium','মাঝারি'],['large','বড়'],['full','Full']] as const).map(([id,label])=>(
          <button key={id} type="button" onClick={()=>setFrame(id)} aria-pressed={frame===id}
            className={`min-h-[36px] rounded-full px-3 text-xs font-bold transition ${frame===id?'bg-[#FF8A50] text-[#20140D]':'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>{label}</button>
        ))}
        <span className="ml-1 text-[11px] font-extrabold text-gray-500">জুম</span>
        <button type="button" aria-label="Zoom out জুম কমান" onClick={()=>setZoom(z=>Math.max(0.5,+(z-0.1).toFixed(2)))} className="flex h-9 w-9 items-center justify-center rounded-full bg-gray-100 text-lg font-extrabold text-gray-700">−</button>
        <input type="range" aria-label="Video zoom" min={0.5} max={2.5} step={0.05} value={zoom} onChange={e=>setZoom(Number(e.target.value))} className="w-24 accent-[#FF8A50]" />
        <button type="button" aria-label="Zoom in জুম বাড়ান" onClick={()=>setZoom(z=>Math.min(2.5,+(z+0.1).toFixed(2)))} className="flex h-9 w-9 items-center justify-center rounded-full bg-gray-100 text-lg font-extrabold text-gray-700">+</button>
        <span className="w-12 text-xs font-extrabold tabular-nums text-[#FF8A50]">{Math.round(zoom*100)}%</span>
        <button type="button" onClick={()=>{setZoom(1);setPan({x:50,y:32})}} className="min-h-[36px] rounded-full bg-gray-100 px-3 text-xs font-bold text-gray-600">Fit</button>
        <button type="button" onClick={()=>{setZoom(1.35);setPan({x:50,y:32})}} className="min-h-[36px] rounded-full bg-gray-100 px-3 text-xs font-bold text-gray-600">Fill</button>
        <button type="button" onClick={()=>{setFrame('large');setZoom(1);setPan({x:50,y:32})}} className="min-h-[36px] rounded-full bg-gray-100 px-3 text-xs font-bold text-gray-600">Reset</button>
        {zoom>1 && <span className="text-[11px] font-semibold text-gray-400">drag kore pan</span>}
        <button type="button" onClick={()=>setCompare(c=>!c)} aria-pressed={compare} className={`min-h-[36px] rounded-full px-3 text-xs font-extrabold ${compare?'bg-[#FF8A50] text-[#20140D]':'bg-gray-100 text-gray-600'}`}>{compare?'Single view':'Compare · পাশাপাশি'}</button>
        <button type="button" onClick={()=>setHeadTracking(v=>!v)} aria-pressed={headTracking} title="Experimental live preview reframe; export uses a fixed current pan" className={`min-h-[36px] rounded-full px-3 text-xs font-extrabold ${headTracking?'bg-[#FF8A50] text-[#20140D]':'bg-gray-100 text-gray-600'}`}>Head tracking (preview)</button>
        {headTracking&&trackStatus==='unsupported'&&<span className="text-[11px] font-semibold text-gray-400">ei browser-e FaceDetector nai, manual pan cholbe</span>}
        {headTracking&&trackStatus==='tracking'&&<span className="text-[11px] font-semibold text-emerald-600">matha track hocche</span>}
      </div>

      <div ref={compareRow} className={`flex ${compare?'flex-row items-start justify-center gap-1':'justify-center'}`}>
        {compare && (
          <figure className="min-w-0 flex-1" style={{flex:`0 1 ${compareSplit}%`}}>
            <figcaption className="mb-1 text-center text-xs font-extrabold text-gray-600">মূল ভিডিও</figcaption>
            <div className="raw-compare-stage relative aspect-[9/16] w-full overflow-hidden rounded-[1.2rem] bg-gray-950 ring-1 ring-black/10">
              {videoSrc ? <video ref={rawRef} src={videoSrc} onLoadedMetadata={syncRaw} className="h-full w-full object-cover" playsInline preload="metadata" muted /> :
              <div className="flex h-full items-center justify-center bg-gray-800 px-3 text-center text-xs font-bold text-gray-300">ভিডিও আপলোড করলে মূল ভিডিও এখানে</div>}
            </div>
          </figure>
        )}
         {compare&&<div role="separator" aria-label="Compare divider" aria-orientation="vertical" aria-valuemin={30} aria-valuemax={70} aria-valuenow={Math.round(compareSplit)} tabIndex={0} className="mt-7 h-24 w-2 shrink-0 cursor-col-resize touch-none rounded bg-white/15 hover:bg-[#FF8A50]" onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);splitAt(e.clientX)}} onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))splitAt(e.clientX)}} onKeyDown={e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();setCompareSplit(p=>Math.max(30,Math.min(70,p+(e.key==='ArrowLeft'?-5:5))))}}}/>}
        <figure className={compare?'min-w-0 flex-1':'w-full flex flex-col items-center'} style={compare?{flex:`0 1 ${100-compareSplit}%`}:undefined}>
        {compare && <figcaption className="mb-1 text-center text-xs font-extrabold text-[#FF8A50]">এডিট করা ভিডিও</figcaption>}
        <div ref={stageRef} data-head-tracking={headTracking?trackStatus:'off'}
          className="preview-stage relative aspect-[9/16] shrink-0 cursor-pointer select-none overflow-hidden rounded-[1.4rem] bg-gray-950 shadow-xl ring-1 ring-black/10"
          style={{ width: compare?'100%':`calc(var(--preview-frame-width) * ${frameScale})`, '--preview-stage-size':`calc(var(--preview-frame-width) * ${frameScale})`, maxWidth:'100%', containerType: 'inline-size', touchAction: zoom>1?'none':'auto' } as CSSProperties}
          onPointerDown={(e)=>{dragRef.current={x:e.clientX,y:e.clientY,moved:false}}}
          onPointerMove={(e)=>{if(clipGesture.current){updateGesture(e);return}const d=dragRef.current; if(!d||zoom<=1) return; const dx=e.clientX-d.x, dy=e.clientY-d.y; if(Math.abs(dx)+Math.abs(dy)>6) d.moved=true; if(d.moved){if(headTracking)setHeadTracking(false);setPan(p=>({x:Math.min(90,Math.max(10,p.x-dx*0.15)),y:Math.min(90,Math.max(10,p.y-dy*0.15))})); d.x=e.clientX; d.y=e.clientY;}}}
          onPointerUp={e=>{if(clipGesture.current){finishGesture(e,true);return}setTimeout(()=>{if(dragRef.current&&!dragRef.current.moved)dragRef.current=null},0)}}
          onPointerCancel={e=>finishGesture(e,false)} onLostPointerCapture={e=>finishGesture(e,false)}
          onClick={togglePlaying}
          role="button"
          tabIndex={0}
          aria-label={playing ? 'Pause preview' : 'Play preview'}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();event.stopPropagation();
              togglePlaying();
            }
          }}
        >
          {headTracking&&videoSrc&&<video ref={sampleRef} src={videoSrc} aria-hidden="true" tabIndex={-1} className="pointer-events-none absolute h-px w-px opacity-0" playsInline onLoadedMetadata={syncRaw} preload="metadata" muted />}
          {composition?<><canvas ref={canvasRef} width={540} height={960} className="absolute inset-0 h-full w-full object-contain" aria-label="Timeline composition"
          onClick={e=>{const region=hitAt(e);if(region){e.stopPropagation();setPlaying(false);onSelectClip?.(region.clipId)}}}
          onDoubleClick={e=>{const region=hitAt(e);const clip=composition.clips.find(c=>c.id===region?.clipId);if(clip?.track==='text'&&!clip.id.includes('::')&&!selectedLocked){e.stopPropagation();setPlaying(false);onSelectClip?.(clip.id);setInlineEdit({id:clip.id,text:clip.text??''})}}}/>
          {hitRegion&&selectedClip&&hitRegion.clipId===selectedClip.id&&!selectedLocked&&!playing&&<>
            <div data-testid="preview-selection" className="pointer-events-none absolute z-40 border border-[#FF8A50]" style={{left:`${hitRegion.x/540*100}%`,top:`${hitRegion.y/960*100}%`,width:`${hitRegion.width/540*100}%`,height:`${hitRegion.height/960*100}%`,transform:`translate(-50%,-50%) rotate(${hitRegion.rotation}deg)`}}/>
            <div role="toolbar" aria-label="Selected clip transform" className="absolute inset-x-1 top-1 z-40 flex flex-wrap justify-center gap-1 rounded-lg bg-black/80 p-1" onPointerDown={e=>e.stopPropagation()} onClick={e=>e.stopPropagation()}>
              {(['move','scale','rotate'] as const).map(mode=><button key={mode} type="button" aria-label={mode==='move'?'Move selected clip':mode==='scale'?'Resize selected clip':'Rotate selected clip'} title={mode==='move'?'Drag to move':mode==='scale'?'Drag horizontally to resize':'Drag horizontally to rotate'} className={`h-7 w-7 shrink-0 touch-none rounded border border-[#FF8A50] bg-black/80 text-xs text-white ${mode==='move'?'cursor-move':mode==='scale'?'cursor-ew-resize':'cursor-crosshair'}`} onPointerDown={e=>startGesture(e,mode)}>{mode==='move'?'✥':mode==='scale'?'↔':'↻'}</button>)}
              {selectedClip.track==='text'&&<button type="button" className="rounded bg-black/90 px-2 py-1 text-xs text-white" onClick={()=>setInlineEdit({id:selectedClip.id,text:selectedClip.text??''})}>Edit text</button>}
            </div>
          </>}
          {inlineEdit&&selectedClip?.id===inlineEdit.id&&!selectedLocked&&<div className="absolute inset-x-2 top-1/3 z-50 space-y-2 rounded-lg border border-[#FF8A50] bg-[#181a1f] p-2 text-white" onPointerDown={e=>e.stopPropagation()} onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>
            <textarea autoFocus aria-label="Inline clip text" value={inlineEdit.text} onChange={e=>setInlineEdit({...inlineEdit,text:e.target.value})} className="field w-full" rows={3}/>
            <div className="flex justify-end gap-2"><button type="button" className="btn2" onClick={()=>setInlineEdit(null)}>Cancel</button><button type="button" className="btn" onClick={commitInline}>Apply text</button></div>
          </div>}{mediaIssue&&<div role="status" className="absolute inset-x-2 top-2 z-40 rounded bg-black/80 p-2 text-white">{mediaIssue}</div>}</>:renderStageContent()}

          {/* Full expanded lower gradient scrim: edge-to-edge across the
              bottom ~35%, black 0.6 at the bottom fading up to 0.
              No tight box/pill behind the words. Hidden with a
              composition because the canvas renderer draws the same
              scrim (timelineRenderer.ts) — never double-darken. */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-x-0 bottom-0 z-20 h-[35%] ${composition?'hidden':''}`}
            style={{
              background: 'linear-gradient(to top, rgba(0,0,0,0.6) 0%, rgba(0,0,0,0.28) 55%, rgba(0,0,0,0) 100%)',
            }}
          />

          {/* Always in the bottom band: below the face, above platform UI. */}
          <div
            className={`absolute z-30 -translate-x-1/2 text-center ${subtitleWidth} ${selText?'outline-dashed outline-2 outline-[#FF8A50] rounded-lg':''}`}
            style={{ fontFamily: textFont, pointerEvents:composition&&frameAt(composition.clips,safeTime,composition.tracks).text.length?'none':undefined, opacity: composition&&!selText?0:1, left:`${textPos.x}%`, bottom:`${effectiveBottom}%` }}
            onPointerDown={(e)=>{e.stopPropagation();textDrag.current={x:e.clientX,y:e.clientY,moved:false,mode:'move'}}}
            onPointerMove={(e)=>{const d=textDrag.current;if(!d)return;const dx=e.clientX-d.x,dy=e.clientY-d.y;if(Math.abs(dx)+Math.abs(dy)>6)d.moved=true;if(d.moved){if(d.mode==='resize'&&onSubtitleChange){onSubtitleChange({...subtitle,size:Math.min(90,Math.max(24,heroSize+dx*0.3))})}else{setTextPos(p=>({x:Math.min(85,Math.max(15,p.x+dx*0.12)),y:Math.min(26,Math.max(10,p.y-dy*0.12))}))}d.x=e.clientX;d.y=e.clientY}}}
            onPointerUp={()=>{setTimeout(()=>textDrag.current=null,0)}}
            onClick={(e)=>e.stopPropagation()}
          >
            {selText && <span aria-hidden="true" title="Resize" className="absolute -bottom-2 -right-2 z-40 flex h-6 w-6 cursor-nwse-resize items-center justify-center rounded-full bg-[#FF8A50] text-[10px] font-extrabold text-white"
              onPointerDown={(e)=>{e.stopPropagation();textDrag.current={x:e.clientX,y:e.clientY,moved:true,mode:'resize'}}}>↘</span>}
            {cues && cues.length ? (
              activeCue ? (
                <p key={activeCue.id} title="Click kore edit" onClick={(e)=>{e.stopPropagation();if(!textDrag.current?.moved)openEdit('cue',activeCue.text||activeCue.words.map(w=>w.word).join(' '))}} className={`cursor-text font-extrabold leading-[1.15] ${isKaraokeId(subtitle.entrance)?'':'animate-sabbir-pop'}`}
                  style={{ fontSize: `clamp(20px, ${(heroSize * 0.13).toFixed(2)}cqw, 46px)`, ...(isKaraokeId(subtitle.entrance)?{filter:'drop-shadow(0 2px 6px rgba(0,0,0,0.8))'}:{textShadow: '0 2px 12px rgba(0,0,0,0.8), 0 1px 3px rgba(0,0,0,0.9)'}) }}>
                  {activeCue.words.map((w, i) => {
                    const state = cueClock >= w.end ? 'done' : cueClock >= w.start ? 'now' : 'next';
                    return (
                      <span key={i} className={`inline-block ${isKaraokeId(subtitle.entrance)?'':'transition-all duration-100'}`}
                        style={{
                          ...(isKaraokeId(subtitle.entrance) ? karaokeWordStyle(w,cueClock) : {
                            ...(gradientOn ? gradientText(state === 'now') : { color: state === 'now' ? '#F97316' : '#fff' }),
                            opacity: state === 'next' ? 0.55 : 1,
                            transform: state === 'now' ? 'scale(1.14)' : 'scale(1)',
                          }),
                        }}>
                        {w.word}{i < activeCue.words.length - 1 ? '\u00A0' : ''}
                      </span>
                    );
                  })}
                </p>
              ) : null
            ) : (
            <div
              key={`${subtitle.small}-${subtitle.hero}-${subtitle.entrance}`}
              className="animate-sabbir-pop"
            >
              {subtitle.small ? (
                <p title="Click kore edit" onClick={(e)=>{e.stopPropagation();if(!textDrag.current?.moved)openEdit('small',subtitle.small)}}
                  className="cursor-text font-semibold leading-snug text-white"
                  style={{
                    fontSize: `clamp(13px, ${(heroSize * 0.07).toFixed(2)}cqw, 24px)`,
                    textShadow: '0 2px 10px rgba(0,0,0,0.7), 0 1px 3px rgba(0,0,0,0.85)',
                  }}
                >
                  {subtitle.small}
                </p>
              ) : null}
              {heroWords.length ? (
                <p title="Click kore edit" onClick={(e)=>{e.stopPropagation();if(!textDrag.current?.moved)openEdit('hero',subtitle.hero)}}
                  className="mt-1 cursor-text font-extrabold leading-[1.05] tracking-tight"
                  style={{
                    fontSize: `clamp(26px, ${(heroSize * 0.19).toFixed(2)}cqw, 68px)`,
                    ...(gradientOn?gradientText(false):{color:subtitle.heroColor||'#F97316'}),
                    textShadow: '0 3px 16px rgba(0,0,0,0.65), 0 1px 4px rgba(0,0,0,0.9)',
                  }}
                >
                  {heroWords.map((word, index) => (
                    <span key={`${word}-${index}`} className="inline-block transition-all duration-150"
                      style={{ opacity: index === activeWord ? 1 : index < activeWord ? 0.92 : 0.55, transform: index === activeWord ? 'scale(1.07)' : 'scale(1)', ...(gradientOn&&index===activeWord?{filter:'drop-shadow(0 2px 6px rgba(0,0,0,0.9)) brightness(1.25)'}:{}) }}>
                      {word}{index < heroWords.length - 1 ? '\u00A0' : ''}
                    </span>
                  ))}
                </p>
              ) : null}
            </div>
            )}
          </div>
          {overlay && (overlay.start===undefined || (safeTime>=overlay.start-0.01 && safeTime<=(overlay.end??overlay.start+4)+0.01)) && (
            <div className="animate-icon-pop absolute z-30 -translate-x-1/2 cursor-move rounded-2xl bg-white/95 px-4 py-3 text-center shadow-xl ring-1 ring-black/10"
              style={{left:`${overlay.x}%`,top:`${overlay.y}%`,transform:`translateX(-50%) scale(${overlay.size})`,fontFamily:textFont}}
              title="Click kore edit, drag kore move"
              onClick={(e)=>{e.stopPropagation();const v=prompt('লেখা এডিট করুন',overlay.title);if(v)setOverlay({...overlay,title:v})}}
              onPointerDown={(e)=>e.stopPropagation()}>
              {overlay.videoUrl && <video src={overlay.videoUrl} autoPlay muted loop playsInline className="mb-2 aspect-video w-56 max-w-[60cqw] rounded-xl object-cover" />}
              {overlay.glyph && <span className="mr-2 inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#FF8A50] text-lg font-extrabold text-white">{overlay.glyph}</span>}
              <span className="font-extrabold text-gray-900">{overlay.title}</span>
              <span className="mt-1 block text-[10px] font-bold text-gray-400">{overlay.anim} · SFX {overlay.sfx}</span>
              <span className="mt-1 flex justify-center gap-1">
                <button type="button" aria-label="Overlay smaller" onClick={(e)=>{e.stopPropagation();setOverlay({...overlay,size:Math.max(0.6,overlay.size-0.1)})}} className="h-6 w-6 rounded-full bg-gray-100 font-extrabold">−</button>
                <button type="button" aria-label="Overlay bigger" onClick={(e)=>{e.stopPropagation();setOverlay({...overlay,size:Math.min(1.8,overlay.size+0.1)})}} className="h-6 w-6 rounded-full bg-gray-100 font-extrabold">+</button>
                <button type="button" aria-label="Remove overlay" onClick={(e)=>{e.stopPropagation();setOverlay(null)}} className="h-6 w-6 rounded-full bg-gray-100 font-extrabold">×</button>
              </span>
            </div>
          )}
          {/* Auto-edit progress: fills with the real video time. */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 z-30 h-[8px] bg-black/45">
            <div className="h-full bg-[#FF8A50]" style={{ width: `${safeDuration ? Math.min(100, (safeTime / safeDuration) * 100) : 0}%` }} />
          </div>
        </div>
        </figure>
      </div>
      {selText && (
        <div className="mx-auto mt-2 flex w-full max-w-[720px] flex-wrap items-center gap-2 rounded-xl bg-[#14161A] p-2.5" aria-label="Text edit লেখা এডিট">
          <span className="text-xs font-extrabold text-[#FF8A50]">{selText==='hero'?'বড় লেখা':selText==='small'?'ছোট লেখা':'সাবটাইটেল'}</span>
          {editText!==null ? <>
            <input autoFocus value={editText} onChange={e=>setEditText(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')commitText();if(e.key==='Escape')setEditText(null)}}
              className="min-h-[40px] min-w-[160px] flex-1 rounded-lg bg-white px-3 text-sm font-bold text-gray-900" style={{fontFamily:textFont}} aria-label="Edit text" />
            <button type="button" onClick={commitText} className="min-h-[40px] rounded-full bg-[#FF8A50] px-4 text-xs font-extrabold text-[#20140D]">Save</button>
          </> : <button type="button" onClick={()=>openEdit(selText,selText==='hero'?subtitle.hero:selText==='small'?subtitle.small:(activeCue?.text||''))} className="min-h-[40px] rounded-full bg-white/10 px-3 text-xs font-bold text-white">Edit text</button>}
          <label className="flex items-center gap-1 text-[11px] font-bold text-gray-300">Size
            <input type="range" min={28} max={90} value={Math.round(heroSize)} onChange={e=>onSubtitleChange?.({...subtitle,size:Number(e.target.value)})} className="w-20 accent-[#FF8A50]" /></label>
          <ColorWheel label="Preview text" value={subtitle.heroColor||'#F97316'} onChange={(c)=>onSubtitleChange?.({...subtitle,heroColor:c})} />
          {['#F97316','#FFFFFF','#FCD46C','#793CD5','#22C55E','#C81E1E'].map(c=>(
            <button key={c} type="button" aria-label={'Colour '+c} onClick={()=>onSubtitleChange?.({...subtitle,heroColor:c})} className="h-7 w-7 rounded-full ring-2 ring-white/30" style={{background:c}} />
          ))}
          <button type="button" aria-pressed={subtitle.gradient} onClick={()=>onSubtitleChange?.({...subtitle,gradient:!subtitle.gradient})} className={`min-h-[40px] rounded-full px-3 text-xs font-extrabold ${subtitle.gradient?'bg-gradient-to-r from-violet-500 to-amber-400 text-white':'bg-white/10 text-white'}`}>Gradient</button>
          <select value={textFont} onChange={e=>setTextFont(e.target.value)} aria-label="Font" className="min-h-[40px] rounded-lg bg-white px-2 text-xs font-bold text-gray-900">
            <option value="'Hind Siliguri', sans-serif">Hind Siliguri</option>
            <option value="'Baloo Da 2', 'Hind Siliguri', sans-serif">Baloo Da</option>
            <option value="'Manrope', 'Hind Siliguri', sans-serif">Manrope</option>
          </select>
          <button type="button" onClick={()=>{setSelText(null);setEditText(null)}} className="min-h-[40px] rounded-full bg-white/10 px-3 text-xs font-bold text-white">Done</button>
        </div>
      )}
      <div className="preview-transport mx-auto mt-3 flex h-[56px] w-full shrink-0 items-center gap-2.5 rounded-md bg-[#14161A] px-3 shadow-lg ring-1 ring-white/10">
        <button
          type="button"
          onClick={togglePlaying}
          aria-label={playing ? 'Pause' : 'Play'}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#FF8A50] text-[#20140D] text-white shadow-md shadow-orange-500/30 transition hover:bg-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-400 focus:ring-offset-2 focus:ring-offset-gray-950"
        >
          {playing ? (
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
              <rect x="6" y="5" width="4" height="14" rx="1" />
              <rect x="14" y="5" width="4" height="14" rx="1" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="ml-0.5 h-5 w-5" fill="currentColor" aria-hidden="true">
              <path d="M8 5.5v13l11-6.5Z" />
            </svg>
          )}
        </button>

        <button
          type="button"
          onClick={() => seekBoth(Math.max(0, safeTime - 5))}
          aria-label="Back 5 seconds"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-gray-300 transition hover:bg-white/10 hover:text-white focus:outline-none focus:ring-2 focus:ring-orange-400"
        >
          <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M11 5 4 12l7 7M20 5l-7 7 7 7" />
          </svg>
        </button>
        <span className="w-12 shrink-0 text-right text-xs font-semibold tabular-nums text-white">
          {formatTime(safeTime)}
        </span>
        <input
          type="range"
          aria-label="Scrub preview"
          className="min-w-0 flex-1 cursor-pointer accent-[#F97316]"
          min={0}
          max={safeDuration}
          step={1/30}
          value={safeTime}
          disabled={safeDuration === 0}
          onChange={(event) => seekBoth(Number(event.target.value))}
        />
        <span className="w-12 shrink-0 text-xs font-semibold tabular-nums text-gray-400">
          {formatTime(safeDuration)}
        </span>
        <button
          type="button"
          onClick={() => seekBoth(Math.min(safeDuration, safeTime + 5))}
          aria-label="Forward 5 seconds"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-gray-300 transition hover:bg-white/10 hover:text-white focus:outline-none focus:ring-2 focus:ring-orange-400"
        >
          <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m13 5 7 7-7 7M4 5l7 7-7 7" />
          </svg>
        </button>
        <span className="w-11 shrink-0 text-center text-xs font-bold tabular-nums text-[#FF8A50]" aria-label="Progress percent">
          {safeDuration ? Math.round((safeTime / safeDuration) * 100) : 0}%
        </span>
        <button
          type="button"
          onClick={() => { const el = stageRef.current; if (!el) return; if (document.fullscreenElement) void document.exitFullscreen().catch(()=>{}); else void el.requestFullscreen?.().catch(()=>{}); }}
          aria-label="Full screen ভিডিও বড় করুন"
          title="Full screen"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-gray-200 transition hover:bg-white/10 hover:text-white focus:outline-none focus:ring-2 focus:ring-orange-400"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5" />
          </svg>
        </button>
      </div>
    </section>
  );
}
