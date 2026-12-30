import {drawTextLines} from './drawTextMotion';
import {motionPose,textMotionProgress} from './textMotion';
import {ClipAudioGraph} from './clipAudioGraph';
import {needsPixelEffects,processPixelEffects} from './pixelEffects';
import {normalizeLayerStyle,hasLayerProcessing,processLayerPixels} from './layerStyle';
import type {Clip,SubtitleStyle} from '../types';
import type {CaptionCue} from '../auto/captions';
import type {TimelineTrack} from '../timeline/schema';
import {frameAt,kindOf,sourceTime,rateOf,activeAt,compositionHasSource,trackChannels} from './composition';
import {transformAt,audioLevel} from './clipVisuals';
import {drawBackground,drawLogo,drawOverlays,drawProgressBar,overlaysFromClips,preloadBurnAssets,readStoredPreviewOverlays,type BurnBackgroundConfig,type BurnDrawStats,type BurnLogoSettings,type BurnOverlay,type BurnProgressSettings} from './exportBurn';
import {isKaraokeId,karaokeFillProgress,KARAOKE_SPOKEN_COLOR,KARAOKE_UNSPOKEN_COLOR,KARAOKE_DIM_OPACITY} from './subtitleAnim';
import {loadExportState,type ExportChromeState} from './exportState';
export interface CompositionView {zoom:number;pan:{x:number;y:number};captionPosition:{x:number;y:number};captionFont:string;beat?:{enabled:boolean;interval:number;holdMs:number}}
export function readCompositionView():CompositionView{
 const fallback={zoom:1,pan:{x:50,y:32},captionPosition:{x:50,y:16},captionFont:'Hind Siliguri, Inter, sans-serif'};
 try{const f=JSON.parse(localStorage.getItem('atlas-preview-frame-v1')||'{}'),p=JSON.parse(localStorage.getItem('atlas-text-pos')||'null');
 return {...fallback,zoom:Number.isFinite(f.zoom)?Math.max(.5,Math.min(2.5,f.zoom)):1,pan:f.pan&&Number.isFinite(f.pan.x)&&Number.isFinite(f.pan.y)?f.pan:fallback.pan,captionPosition:p&&Number.isFinite(p.x)&&Number.isFinite(p.y)?p:fallback.captionPosition,captionFont:localStorage.getItem('atlas-text-font')||fallback.captionFont}}catch{return fallback}
}
export interface Composition {view?:CompositionView;clips:Clip[];tracks?:TimelineTrack[];subtitle:SubtitleStyle;layout:string;cues?:CaptionCue[];cueSource?:string;duration:number;musicVolume?:number;sfxVolume?:number;duckMusic?:boolean;
 // Export-burn chrome (graphic/card/icon overlays, background, logo,
 // progress bar). Undefined = fall back to saved export state
 // (exportState.ts localStorage) + graphic clips + stored preview
 // overlay, so preview and export burn the same thing today; explicit
 // null = off. App wiring: pass panel state here (see exportState.ts).
 overlays?:BurnOverlay[]|null;background?:Partial<BurnBackgroundConfig>|null;logo?:Partial<BurnLogoSettings>|null;progressBar?:Partial<BurnProgressSettings>|null;
 /** Burn the localStorage 'atlas-overlay' card/icon/stock. Default true;
  *  set false once Preview's DOM overlay is removed and overlays are
  *  passed explicitly, or to suppress it entirely. */
 burnStoredOverlay?:boolean}
export interface HitRegion {clipId:string;kind:'media'|'text'|'overlay';x:number;y:number;width:number;height:number;rotation:number}
type Element=HTMLMediaElement|HTMLImageElement;
interface Entry{source:string;el:Element;graph?:ClipAudioGraph}
const isMedia=(el:Element):el is HTMLMediaElement=>el instanceof HTMLMediaElement;

function text(ctx:CanvasRenderingContext2D,value:string,x:number,y:number,size:number,color:string,width:number,font='Hind Siliguri, Inter, sans-serif'){
  ctx.save();ctx.font=`700 ${size}px ${font}`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.shadowColor='#000';ctx.shadowBlur=size*.12;ctx.fillStyle=color;ctx.fillText(value,x,y,width);ctx.restore();
}
function drawCover(ctx:CanvasRenderingContext2D,el:Element,x:number,y:number,w:number,h:number,zoom=1,pan={x:50,y:50},contain=false){
  const iw=el instanceof HTMLVideoElement?el.videoWidth:el instanceof HTMLImageElement?el.naturalWidth:0;
  const ih=el instanceof HTMLVideoElement?el.videoHeight:el instanceof HTMLImageElement?el.naturalHeight:0;
  if(!iw||!ih||!(el instanceof HTMLVideoElement||el instanceof HTMLImageElement))return;
  const s=(contain?Math.min(w/iw,h/ih):Math.max(w/iw,h/ih))*zoom;ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
  ctx.drawImage(el,x+(w-iw*s)*pan.x/100,y+(h-ih*s)*pan.y/100,iw*s,ih*s);ctx.restore();
}

function drawClip(ctx:CanvasRenderingContext2D,el:Element,c:Clip,time:number,x:number,y:number,w:number,h:number,zoom:number,pan?:{x:number;y:number}){
 const t=transformAt(c,time),effects=c.effects||[],value=(id:string)=>effects.find(e=>e.id===id)?.value||0;
 const elapsed=time-c.start,unit=Math.min(w,h)/540;
 const entrance=c.transitionIn,duration=Math.min(c.duration,entrance?.duration??0),strength=duration>0?Math.max(0,1-elapsed/duration):0;
 ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip();
 const progress=1-strength;
 if(entrance?.id==='wipe'||entrance?.id==='wipe-up'||entrance?.id==='iris'){
  ctx.beginPath();if(entrance.id==='wipe')ctx.rect(x,y,w*progress,h);else if(entrance.id==='wipe-up')ctx.rect(x,y+h*(1-progress),w,h*progress);else ctx.arc(x+w/2,y+h/2,Math.hypot(w,h)*progress/2,0,Math.PI*2);ctx.clip();
 }
 if(entrance?.id==='slide')ctx.translate(w*strength,0);
 if(entrance?.id==='slide-up')ctx.translate(0,h*strength);
 ctx.globalAlpha=t.opacity/100*(entrance?.id==='fade'?1-strength:1);
 if(value('background-blur')){ctx.save();ctx.filter=`blur(${value('background-blur')*unit}px)`;drawCover(ctx,el,x,y,w,h,1.12);ctx.restore()}
 ctx.translate(x+w/2+t.x*w/100,y+h/2+t.y*h/100);ctx.rotate(t.rotation*Math.PI/180);ctx.scale(t.scale/100,t.scale/100);ctx.translate(-x-w/2,-y-h/2);
 const warm=value('warm-grade')/100,blur=value('blur')*unit+value('blur-whip')*unit*Math.max(0,1-elapsed/.45)+(entrance?.id==='blur-whip'?18*unit*strength:0);
 ctx.filter=`sepia(${warm*.65}) saturate(${1+warm*.35}) blur(${blur}px)`;
 drawCover(ctx,el,x,y,w,h,zoom*(1+(entrance?.id==='punch-zoom'?.25*strength:entrance?.id==='zoom-out'?.65*strength:0)+(value('punch-zoom')?value('punch-zoom')/100-1:0)*Math.max(0,1-elapsed/.5)),pan,!!value('background-blur'));
 const glow=value('glow')/100;
 if(glow>0){ctx.save();ctx.globalCompositeOperation='screen';ctx.globalAlpha*=glow*.75;ctx.filter=`brightness(1.35) blur(${(4+glow*18)*unit}px)`;drawCover(ctx,el,x,y,w,h,zoom,pan,!!value('background-blur'));ctx.restore()}
 ctx.filter='none';
 const leak=Math.max(value('light-leak'),entrance?.id==='light-leak'?70*strength:0);
 if(leak){const g=ctx.createRadialGradient(x+w,y,0,x+w,y,Math.hypot(w,h)*.72);g.addColorStop(0,`rgba(255,156,62,${leak/100*.65})`);g.addColorStop(1,'transparent');ctx.fillStyle=g;ctx.fillRect(x,y,w,h)}
 const flash=Math.max(elapsed<.3?value('white-flash')/100*.5*(1-elapsed/.3):0,entrance?.id==='white-flash'?.4*strength:0);
 if(flash){ctx.fillStyle=`rgba(255,255,255,${flash})`;ctx.fillRect(x,y,w,h)}
 ctx.restore();
}
export class TimelineRenderer {
  private entries=new Map<string,Entry>();
  private audio?:AudioContext;
  private destination?:AudioNode;
  private disposed=false;
  private regions:HitRegion[]=[];
  private layerCanvas?:HTMLCanvasElement;
  private chromeRaw:string|null|undefined;
  private chromeCache:ExportChromeState={};
  private storedRaw:string|null|undefined;
  private storedCache:BurnOverlay[]=[];
  /** What the last render() burned/skipped (ExportPanel can warn on skipped). */
  lastBurnStats:BurnDrawStats={drawn:[],skipped:[]};
  private savedChrome():ExportChromeState{
    try{const raw=localStorage.getItem('atlas-export-chrome-v1');
      if(raw!==this.chromeRaw){this.chromeRaw=raw;this.chromeCache=loadExportState()}
    }catch{/* storage unavailable: explicit Composition fields still burn */}
    return this.chromeCache;
  }
  private storedOverlays(comp:Composition):BurnOverlay[]{
    try{const raw=localStorage.getItem('atlas-overlay');
      if(raw!==this.storedRaw){this.storedRaw=raw;this.storedCache=readStoredPreviewOverlays()}
    }catch{return[]}
    // App.add() dispatches 'atlas-graphic' for every track, so the stored
    // overlay duplicates text/video/audio (and sourced stock) clips that
    // already burn in the visual/text layers. Drop those copies; keep
    // card/icon/stock-video overlays no clip renders.
    return this.storedCache.filter(o=>{
      const title=o.kind==='card'?o.title:o.kind==='icon'?o.label:undefined;
      return !comp.clips.some(c=>{
        const overlaps=c.start<o.end&&o.start<c.start+c.duration;
        if(!overlaps)return false;
        if(o.kind==='video')return !!c.src&&c.src===o.src;
        if(!title||c.title!==title)return false;
        return c.track==='text'||c.track==='video'||c.track==='audio'||c.track==='graphic'||!!c.src;
      });
    });
  }
  private burnState(comp:Composition){
    const saved=(comp.background===undefined||comp.logo===undefined||comp.progressBar===undefined||comp.overlays===undefined)?this.savedChrome():{};
    return {
      background:comp.background!==undefined?comp.background:saved.background,
      logo:comp.logo!==undefined?comp.logo:saved.logo,
      progressBar:comp.progressBar!==undefined?comp.progressBar:saved.progressBar,
      overlays:comp.overlays!==undefined?(comp.overlays??[]):[
        // Graphic/card/icon clips burn here; text + sourced stock already
        // burn in the layers below, so they are excluded (no double-draw).
        ...overlaysFromClips(comp.clips.filter(c=>trackChannels(c,comp.tracks).visual),{includeText:false,includeStock:false}),
        ...(saved.overlays??[]),
        ...(comp.burnStoredOverlay===false?[]:this.storedOverlays(comp)),
      ],
    };
  }
  /** Freeze browser-local chrome so export does not change halfway through. */
  snapshotComposition(comp:Composition):Composition{
    const burn=this.burnState(comp);
    return {...comp,background:burn.background??null,logo:burn.logo??null,progressBar:burn.progressBar??null,overlays:burn.overlays,burnStoredOverlay:false};
  }
  private styles=new WeakMap<NonNullable<Clip['layerStyle']>,ReturnType<typeof normalizeLayerStyle>>();
  regionFor(id:string){return this.regions.find(r=>r.clipId===id)}
  hitTest(x:number,y:number){
    for(const r of [...this.regions].reverse()){
      const a=-r.rotation*Math.PI/180,dx=x-r.x,dy=y-r.y,localX=dx*Math.cos(a)-dy*Math.sin(a),localY=dx*Math.sin(a)+dy*Math.cos(a);
      if(Math.abs(localX)<=r.width/2&&Math.abs(localY)<=r.height/2)return r;
    }
  }
  constructor(private canvas:HTMLCanvasElement){}
  async enableAudio(){
    this.audio=new AudioContext();const destination=this.audio.createMediaStreamDestination();this.destination=destination;
    await this.audio.resume();for(const entry of this.entries.values())this.attachAudio(entry);return destination.stream;
  }
  async enablePreviewAudio(){
    if(this.disposed)return;
    if(!this.audio){this.audio=new AudioContext();this.destination=this.audio.destination}
    if(this.audio.state!=='running')await this.audio.resume();
    if(!this.disposed)for(const entry of this.entries.values())this.attachAudio(entry);
  }
  private attachAudio(entry:Entry){
    if(!entry.graph&&isMedia(entry.el)&&this.audio?.state==='running'&&this.destination)entry.graph=new ClipAudioGraph(this.audio,entry.el,this.destination);
  }
  private entry(clip:Clip):Entry|undefined{
    if(!clip.src||this.disposed)return;
    const old=this.entries.get(clip.id);
    if(old?.source===clip.src)return old;
    if(old)this.release(old);
    const kind=kindOf(clip),el=kind==='image'?new Image():document.createElement(kind);
    // Cross-origin media must explicitly permit canvas/audio access.
    el.crossOrigin='anonymous';
    if(isMedia(el)){
      el.preload='auto';if(el instanceof HTMLVideoElement)el.playsInline=true;
    }
    el.src=clip.src;const entry:Entry={source:clip.src,el};this.attachAudio(entry);this.entries.set(clip.id,entry);return entry;
  }
  private release(entry:Entry){if(isMedia(entry.el)){entry.el.pause();entry.el.removeAttribute('src');entry.el.load()}else entry.el.removeAttribute('src');entry.graph?.dispose()}
  reconcile(clips:Clip[]){
    const ids=new Set(clips.map(c=>c.id));for(const [id,e] of this.entries)if(!ids.has(id)){this.release(e);this.entries.delete(id)}
    // Load source metadata/data ahead of playback; cap only active decode via pause.
    clips.forEach(c=>this.entry(c));
  }
  async prepare(comp:Composition,signal:AbortSignal){
    this.reconcile(comp.clips.filter(c=>compositionHasSource(c,comp.tracks)));
    // Warm card/icon/stock/logo/background images so frame 0 of the
    // recording already has them; failures surface via lastBurnStats.
    const burn=this.burnState(comp);
    const loaded=await preloadBurnAssets(burn.overlays,{background:burn.background,logo:burn.logo});
    if(loaded.failed.length)throw new Error('Cannot load '+loaded.failed.length+' overlay/background/logo asset(s). Relink or remove them before exporting.');
    const wait=(el:Element,ready:()=>boolean)=>new Promise<void>((resolve,reject)=>{
      const done=(error?:Error)=>{clearInterval(timer);clearTimeout(timeout);signal.removeEventListener('abort',abort);error?reject(error):resolve()};
      const abort=()=>done(new Error('Cancelled'));
      const timer=setInterval(()=>{if(ready())done();else if(isMedia(el)?!!el.error:el.complete&&!el.naturalWidth)done(new Error('Media failed to load'))},30);
      const timeout=setTimeout(()=>done(new Error('Media load or seek timed out')),12000);
      signal.addEventListener('abort',abort,{once:true});if(signal.aborted)abort();else if(ready())done();
    });
    await Promise.all(comp.clips.filter(c=>c.src&&compositionHasSource(c,comp.tracks)).map(async c=>{
      const e=this.entry(c)!;await wait(e.el,()=>isMedia(e.el)?e.el.readyState>=2:e.el.complete&&!!e.el.naturalWidth);
      if(isMedia(e.el)){const el=e.el;if(sourceTime(c,c.start+c.duration)>el.duration+.05)throw new Error('Clip exceeds source duration: '+c.title);el.currentTime=Math.min(Math.max(0,el.duration-.001),sourceTime(c,c.start));await wait(el,()=>!el.seeking&&el.readyState>=2)}
    }));
  }
  render(comp:Composition,time:number,playing:boolean){
    const ctx=this.canvas.getContext('2d');if(!ctx||this.disposed)return;
    this.regions=[];
    const frame=frameAt(comp.clips,time,comp.tracks);
    const audible=new Set(frame.audible.map(c=>c.id));
    const wanted=new Set([...frame.visual,...frame.audible].map(c=>c.id));
    // A single project clock drives every media element. Seek only to correct
    // material drift while playing; while paused seek to the exact source position.
    for(const c of comp.clips){
      const e=this.entries.get(c.id)??(compositionHasSource(c,comp.tracks)?this.entry(c):undefined);if(!e||!isMedia(e.el))continue;
      const el=e.el,active=wanted.has(c.id);
      const rawBus=c.audioRole==='music'?comp.musicVolume:c.audioRole==='sfx'?comp.sfxVolume:undefined;
      const unit=(comp.musicVolume??20)>1||(comp.sfxVolume??45)>1?100:1;
      const bus=rawBus===undefined?1:Math.max(0,Math.min(1,rawBus/unit));
      const voice=comp.duckMusic&&c.audioRole==='music'&&frame.audible.some(other=>other.id!==c.id&&!other.audioRole);
      const volume=audible.has(c.id)?audioLevel(c,time,bus*(voice?.25:1)):0;
      if(e.graph)e.graph.update(c,time,volume);else{el.volume=volume;el.muted=volume===0}
      if(!active){el.pause();continue}
      if(el.readyState>=1){
        const target=Math.max(0,Math.min(sourceTime(c,time),Number.isFinite(el.duration)?Math.max(0,el.duration-.001):Infinity));
        if(Math.abs(el.currentTime-target)>(playing ? .18 : .002)&&!el.seeking)el.currentTime=target;
        el.playbackRate=rateOf(c);
      }
      if(playing&&el.paused&&el.readyState>=2)void el.play().catch(()=>{});
      if(!playing&&!el.paused)el.pause();
    }
    const beat=comp.view?.beat,phase=beat?.enabled&&time>.5?time%Math.min(4,Math.max(2.5,beat.interval)):99,hold=Math.min(167,Math.max(100,beat?.holdMs??140))/1000;
    const beatScale=phase<hold||phase>=hold+.45?1:1+.03*Math.exp(-(phase-hold)/.07);
    const w=this.canvas.width,h=this.canvas.height;
    const burn=this.burnState(comp);
    // User background is the base layer (blur derives from the primary
    // visual clip); layout colours only fill when no background is set.
    if(burn.background){
      const primaryClip=frame.visual[frame.visual.length-1];
      const primaryEl=primaryClip?this.entry(primaryClip)?.el:undefined;
      drawBackground(ctx,burn.background,primaryEl instanceof HTMLVideoElement||primaryEl instanceof HTMLImageElement?primaryEl:null);
    }else{ctx.fillStyle='#090a0d';ctx.fillRect(0,0,w,h)}
    let rect=[0,0,w,h];
    if(comp.layout==='mobile-tab'){if(!burn.background){ctx.fillStyle='#cbd5e1';ctx.fillRect(0,0,w,h)}rect=[w*.18,h*.04,w*.64,h*.92]}
    if(comp.layout==='left-square-right-panel'){if(!burn.background){ctx.fillStyle='#fff7e8';ctx.fillRect(0,0,w,h)}rect=[w*.05,h*.1,w*.46,w*.46];text(ctx,'ATLAS',w*.735,h*.12,w*.035,'#ff8a50',w*.41);text(ctx,comp.subtitle.hero,w*.735,h*.17,w*.045,'#222',w*.41)}
    if(comp.layout==='cream-cards'){if(!burn.background){ctx.fillStyle='#fff7e8';ctx.fillRect(0,0,w,h)}rect=[w*.06,h*.05,w*.88,h*.47]}
    if(comp.layout==='speaker-stock-split'){if(!burn.background){ctx.fillStyle='#14532d';ctx.fillRect(0,0,w,h*.46)}rect=[0,h*.46,w,h*.54]}
    for(const c of frame.visual){
      const el=this.entry(c)?.el;
      if(!el||!(isMedia(el)?el.readyState>=2&&!el.seeking:el.complete&&el.naturalWidth))continue;
      const [x,,rw]=rect,y=comp.layout==='speaker-stock-split'&&c.track==='stock'?0:rect[1],rh=comp.layout==='speaker-stock-split'&&c.track==='stock'?h*.46:rect[3],t=transformAt(c,time);
      let style=c.layerStyle?this.styles.get(c.layerStyle):undefined;
      if(c.layerStyle&&!style){style=normalizeLayerStyle(c.layerStyle);this.styles.set(c.layerStyle,style)}
      const pixelEffects=needsPixelEffects(c.effects),glow=!!c.effects?.some(e=>e.id==='glow'&&e.value>0);
      if((style&&hasLayerProcessing(style))||pixelEffects||glow){
        const layer=this.layerCanvas??(this.layerCanvas=document.createElement('canvas'));
        if(layer.width!==w||layer.height!==h){layer.width=w;layer.height=h}
        const lc=layer.getContext('2d',{willReadFrequently:true});
        if(lc){
          lc.clearRect(0,0,w,h);drawClip(lc,el,c,time,x,y,rw,rh,(comp.view?.zoom??1)*beatScale,comp.view?.pan);
          if(pixelEffects||(style&&hasLayerProcessing({...style,blend:'source-over'}))){
            const left=Math.max(0,Math.floor(x)),top=Math.max(0,Math.floor(y)),ww=Math.min(w-left,Math.ceil(rw)),hh=Math.min(h-top,Math.ceil(rh));
            if(ww>0&&hh>0){const pixels=lc.getImageData(left,top,ww,hh);if(style)processLayerPixels(pixels.data,ww,hh,style);if(pixelEffects)processPixelEffects(pixels.data,ww,hh,c.effects??[],sourceTime(c,time));lc.putImageData(pixels,left,top)}
          }
          ctx.save();ctx.globalCompositeOperation=style?.blend??'source-over';ctx.drawImage(layer,0,0);ctx.restore();
        }
      }else drawClip(ctx,el,c,time,x,y,rw,rh,(comp.view?.zoom??1)*beatScale,comp.view?.pan);
      if(t.opacity>0)this.regions.push({clipId:c.id,kind:'media',x:x+rw/2+t.x*rw/100,y:y+rh/2+t.y*rh/100,width:rw*t.scale/100,height:rh*t.scale/100,rotation:t.rotation});
    }
    const s=comp.subtitle;
    if(comp.layout==='closing-lower-third'&&frame.visual.length){ctx.fillStyle='#fff';ctx.fillRect(0,h*.66,w,h*.1);text(ctx,s.hero||'ATLAS',w/2,h*.71,w*.045,'#222',w*.9)}

    const primary=frame.visual[frame.visual.length-1];
    const source=comp.cueSource?comp.clips.find(c=>activeAt(c,time)&&trackChannels(c,comp.tracks).visual&&(c.mediaKey===comp.cueSource||c.mediaId===comp.cueSource||c.captionSourceId===comp.cueSource||c.src===comp.cueSource)):undefined;
    const cueTime=comp.cueSource?(source?sourceTime(source,time):-1):time;
    const cue=comp.cues?.find(c=>cueTime>=c.start&&cueTime<c.end);
    // Source-timed auto captions follow a moved/trimmed/split source.
    const hasCaption=cue||(!comp.cues?.length&&primary&&(s.small||s.hero));
    const overlays=frame.text;
    if(hasCaption||overlays.length){
      // Full expanded lower gradient scrim, edge-to-edge over the bottom
      // ~35%: black 0.6 at the bottom fading up to 0. No tight box/pill
      // behind the words — white top line + orange keyword sit on this.
      const opacity=Math.max(0,Math.min(.85,s.scrimOpacity>1?s.scrimOpacity/100:s.scrimOpacity));const gradient=ctx.createLinearGradient(0,h*.65,0,h);gradient.addColorStop(0,'rgba(0,0,0,0)');gradient.addColorStop(.45,`rgba(0,0,0,${opacity*.47})`);gradient.addColorStop(1,`rgba(0,0,0,${opacity})`);ctx.fillStyle=gradient;ctx.fillRect(0,h*.65,w,h*.35);
    }
    // Face-clear bottom band: caption centre stays in the lower quarter.
    const captionX=w*(comp.view?.captionPosition.x??50)/100,captionY=Math.min(h*.88,Math.max(h*.74,h*(1-(comp.view?.captionPosition.y??16)/100)));
    const scale=Math.min(w/1080,h/1920),size=(s.size<=3?s.size*64:s.size)*scale;
    const gradientOn=!!s.gradient;
    const keywordGradient=(x0:number,x1:number)=>{const g=ctx.createLinearGradient(x0,0,x1,0);g.addColorStop(0,'#FFE873');g.addColorStop(1,'#F97316');return g};
    if(cue){
      const words=cue.words;
      if(words.length){
        ctx.save();ctx.font=`700 ${size}px ${comp.view?.captionFont||"Hind Siliguri, Inter, sans-serif"}`;
        const widths=words.map(v=>ctx.measureText(v.word+' ').width),sum=widths.reduce((a,b)=>a+b,0),shrink=Math.min(1,w*.86/Math.max(1,sum));
        const textW=sum*shrink;
        let x=captionX-textW/2;ctx.textAlign='left';ctx.textBaseline='middle';ctx.font=`700 ${size*shrink}px ${comp.view?.captionFont||"Hind Siliguri, Inter, sans-serif"}`;ctx.shadowColor='#000';ctx.shadowBlur=size*.12;ctx.shadowOffsetY=size*.03;
        words.forEach((v,i)=>{
          if(isKaraokeId(s.entrance)){
            const fill=karaokeFillProgress(v,cueTime);
            ctx.globalAlpha=cueTime<v.start?KARAOKE_DIM_OPACITY:1;
            if(fill<=0)ctx.fillStyle=KARAOKE_UNSPOKEN_COLOR;
            else if(fill>=1)ctx.fillStyle=KARAOKE_SPOKEN_COLOR;
            else{
              const wordWidth=Math.max(1,ctx.measureText(v.word).width);
              const g=ctx.createLinearGradient(x,0,x+wordWidth,0);
              g.addColorStop(0,KARAOKE_SPOKEN_COLOR);g.addColorStop(fill,KARAOKE_SPOKEN_COLOR);
              g.addColorStop(fill,KARAOKE_UNSPOKEN_COLOR);g.addColorStop(1,KARAOKE_UNSPOKEN_COLOR);
              ctx.fillStyle=g;
            }
          }else{
            const spoken=cueTime>=v.start&&cueTime<v.end;
            ctx.fillStyle=gradientOn&&spoken?keywordGradient(x,x+widths[i]*shrink):(spoken?(s.heroColor||'#F97316'):'#fff');
            ctx.globalAlpha=cueTime<v.start?.55:1;
          }
          ctx.fillText(v.word,x,captionY);x+=widths[i]*shrink
        });ctx.restore()
      }else{
        ctx.save();ctx.font=`700 ${size}px ${comp.view?.captionFont||"Hind Siliguri, Inter, sans-serif"}`;const tw=Math.min(w*.86,ctx.measureText(cue.text).width);ctx.restore();
        if(gradientOn){ctx.save();ctx.font=`700 ${size}px ${comp.view?.captionFont||"Hind Siliguri, Inter, sans-serif"}`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.shadowColor='#000';ctx.shadowBlur=size*.12;ctx.shadowOffsetY=size*.03;ctx.fillStyle=keywordGradient(captionX-tw/2,captionX+tw/2);ctx.fillText(cue.text,captionX,captionY,w*.86);ctx.restore()}
        else text(ctx,cue.text,captionX,captionY,size,'#fff',w*.86,comp.view?.captionFont);
      }
    }else if(hasCaption&&overlays.length===0){
      const heroW=s.hero?Math.min(w*.86,size*1.2*s.hero.length*.55):0;
      // White smaller top line, orange big keyword below — directly on
      // the scrim, black shadow (text()/shadowBlur), no box behind them.
      if(s.small)text(ctx,s.small,captionX,captionY-size,size*.7,'#fff',w*.86,comp.view?.captionFont);
      if(s.hero){
        if(gradientOn){ctx.save();ctx.font=`700 ${size*1.2}px ${comp.view?.captionFont||"Hind Siliguri, Inter, sans-serif"}`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.shadowColor='#000';ctx.shadowBlur=size*.14;ctx.shadowOffsetY=size*.035;ctx.fillStyle=keywordGradient(captionX-heroW/2,captionX+heroW/2);ctx.fillText(s.hero,captionX,captionY,w*.86);ctx.restore()}
        else text(ctx,s.hero,captionX,captionY,size*1.2,s.heroColor||'#F97316',w*.86,comp.view?.captionFont);
      }
    }
    // Share-link text clips duplicate the cue layer: cue wins, skip the copy.
    const cueTextNorm=cue?cue.text.replace(/\s+/g,' ').trim():'';
    const visibleOverlays=cue?overlays.filter(c=>!c.text||c.text.replace(/\s+/g,' ').trim()!==cueTextNorm):overlays;
    visibleOverlays.forEach((c,i)=>{
      const y=h*(c.textPosition==='center'?.5:c.textPosition==='lower-third'?.67:.82)-i*size*1.2;
      const t=transformAt(c,time),px=(c.textSize??64)*scale,lines=(c.text||'').split(/\r?\n/);
      const baseX=w/2,baseY=y;
      ctx.save();ctx.translate(baseX+t.x*w/100,baseY+t.y*h/100);ctx.rotate(t.rotation*Math.PI/180);ctx.scale(t.scale/100,t.scale/100);ctx.translate(-baseX,-baseY);ctx.globalAlpha=t.opacity/100;
      const {width,leading}=drawTextLines(ctx,c,time,w/2,y,px,w*.9,scale,lines);
      if(c.hero)text(ctx,c.hero,w/2,y+size,size*1.1,s.heroColor||'#ff8a50',w*.9);
      ctx.restore();
      const pose=motionPose(c.textMotion?.id,textMotionProgress(c,time)),a=t.rotation*Math.PI/180,localY=-(lines.length-1)*leading/2;
      const dx=c.hero?0:pose.x*px-localY*pose.sy*Math.sin(pose.rotation);
      const dy=c.hero?localY+size*.5:pose.y*px+localY*pose.sy*Math.cos(pose.rotation);
      if(t.opacity>0)this.regions.push({clipId:c.id,kind:'text',x:baseX+t.x*w/100+(dx*Math.cos(a)-dy*Math.sin(a))*t.scale/100,y:baseY+t.y*h/100+(dx*Math.sin(a)+dy*Math.cos(a))*t.scale/100,width:Math.max(width*pose.sx,c.hero?w*.8:0)*t.scale/100,height:(lines.length*leading*pose.sy+(c.hero?size:0))*t.scale/100,rotation:t.rotation+pose.rotation*180/Math.PI});
    });
    // Burn layer, topmost: graphic/card/icon/stock overlays, then logo,
    // then progress bar. Same render() serves Preview and ExportPanel
    // captureStream, so what preview shows is what the file contains.
    this.lastBurnStats=drawOverlays(ctx,burn.overlays,time);
    for(const o of burn.overlays){
      if(time<o.start||time>=o.end)continue;
      const scale=o.scale??1,cx=(o.x??50)/100*w,top=(o.y??12)/100*h;
      const ow=(o.kind==='icon'?(o.sizePct??14):o.kind==='card'?(o.widthPct??72):o.kind==='text'?(o.widthPct??86):(o.widthPct??56))/100*w*scale;
      const oh=o.kind==='icon'?ow:o.kind==='image'||o.kind==='video'?ow/(o.aspect??16/9):h*.12*scale;
      this.regions.push({clipId:o.id??o.kind,kind:'overlay',x:cx,y:top+oh/2,width:ow,height:oh,rotation:o.rotationDeg??0});
    }
    if(burn.logo&&!drawLogo(ctx,burn.logo))this.lastBurnStats.skipped.push({id:'logo',reason:'logo image not loaded/decoded yet'});
    if(burn.progressBar)drawProgressBar(ctx,burn.progressBar,comp.duration>0?time/comp.duration:0);
  }
  issue(comp:Composition,time:number){
    for(const c of comp.clips){if(!compositionHasSource(c,comp.tracks))continue;if(!c.src&&(c.mediaKey||c.mediaId))return `Missing media: ${c.title}`;if(!activeAt(c,time)||!c.src)continue;
      const el=this.entry(c)?.el;if(el&&(isMedia(el)?el.error:el.complete&&!el.naturalWidth))return `Cannot decode ${c.title}`;
    }return '';
  }
  pause(){for(const e of this.entries.values())if(isMedia(e.el))e.el.pause()}
  dispose(){this.disposed=true;for(const e of this.entries.values())this.release(e);this.entries.clear();void this.audio?.close().catch(()=>{});}
}
