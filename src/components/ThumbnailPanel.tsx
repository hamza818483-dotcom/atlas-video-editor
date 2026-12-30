import {useEffect,useRef,useState} from 'react';
import {loadVideoFile} from '../lib/mediaStore';

/**
 * ThumbnailPanel — FB 1080x1080 + YT 1080x1920 thumbnail from a video frame
 * plus a Bangla headline, drawn on canvas at exact export size.
 *
 * Wiring: works with zero props (App renders <ThumbnailPanel/> today).
 * Frame source, in order: `videoSrc` prop -> the editor's current video in
 * IndexedDB (mediaStore, same store App restores from) -> own file picker.
 * Optional future wiring from App: <ThumbnailPanel videoSrc={videoSrc} time={time}/>
 * so the frame starts at the playhead. Photo upload stays as a fallback bg.
 * The centre-safe-zone guide is preview-only: downloads render to a fresh
 * offscreen canvas without it, always exactly 1080x1080 / 1080x1920 PNG.
 */
export interface ThumbnailPanelProps{
 /** Current editor video (blob: or same-origin/CORS URL). Optional. */
 videoSrc?:string|null;
 /** Playhead seconds to start frame-picking from. Optional. */
 time?:number;
}

type PlatformId='fb'|'yt';
const PLATFORMS:{id:PlatformId;name:string;size:string;ratio:string;box:string;w:number;h:number;safe:{x:number;y:number;w:number;h:number}}[]=[
 // safe = centre safe zone as fractions of W/H: headline must live inside it.
 // FB square grid crop + feed UI eat the edges; YT Shorts top title bar and
 // bottom caption/buttons eat top/bottom, so its safe band is the centre.
 {id:'fb',name:'Facebook',size:'1080 × 1080',ratio:'1:1',box:'h-7 w-7',w:1080,h:1080,safe:{x:0.12,y:0.20,w:0.76,h:0.60}},
 {id:'yt',name:'YouTube',size:'1080 × 1920',ratio:'9:16',box:'h-9 w-5',w:1080,h:1920,safe:{x:0.08,y:0.30,w:0.84,h:0.40}}];
const TEMPLATES=[
 {id:'deep-red',name:'Deep Red',bg:['#7f1d1d','#dc2626'],accent:'#facc15',text:'#ffffff'},
 {id:'orange',name:'Orange Hero',bg:['#431407','#ea580c'],accent:'#ffffff',text:'#ffffff'},
 {id:'cream',name:'Cream Clean',bg:['#fff7e0','#fde68a'],accent:'#dc2626',text:'#111827'},
 {id:'dark',name:'Dark Premium',bg:['#111827','#374151'],accent:'#facc15',text:'#ffffff'},
 {id:'green',name:'Medical Green',bg:['#052e16','#16a34a'],accent:'#facc15',text:'#ffffff'},
 {id:'blue',name:'Blue Trust',bg:['#172554','#2563eb'],accent:'#facc15',text:'#ffffff'}];
const FONT='"Hind Siliguri","Noto Sans Bengali",sans-serif';
const fmt=(s:number)=>{if(!isFinite(s)||s<0)s=0;const m=Math.floor(s/60),r=Math.floor(s%60);return `${m}:${String(r).padStart(2,'0')}`};

interface Bg{source:CanvasImageSource;w:number;h:number;label:string}

export default function ThumbnailPanel({videoSrc,time}:ThumbnailPanelProps={}){
 const canvasRef=useRef<HTMLCanvasElement>(null);
 const videoRef=useRef<HTMLVideoElement>(null);
 const ownUrlRef=useRef('');
 const [platform,setPlatform]=useState<PlatformId>('fb');
 const [tpl,setTpl]=useState(TEMPLATES[0]);
 const [headline,setHeadline]=useState('মাত্র ২ মার্ক');
 const [sub,setSub]=useState('কেমিস্ট্রি ২০+ মাস্ট');
 const [bg,setBg]=useState<Bg|null>(null);
 const [showSafe,setShowSafe]=useState(true);
 const [zoom,setZoom]=useState(1);
 const [panY,setPanY]=useState(0);
 const [srcUrl,setSrcUrl]=useState('');
 const [srcName,setSrcName]=useState('');
 const [vidDur,setVidDur]=useState(0);
 const [frameTime,setFrameTime]=useState(0);
 const [capturedAt,setCapturedAt]=useState<number|null>(null);
 const [status,setStatus]=useState('');
 const [fontTick,setFontTick]=useState(0);
 const P=PLATFORMS.find(p=>p.id===platform)||PLATFORMS[0];
 const W=P.w,H=P.h;

 // Bangla headline must render in Hind Siliguri (loaded in index.html);
 // redraw once the face is actually ready so canvas doesn't bake fallback.
 useEffect(()=>{let dead=false;
  document.fonts?.load('700 100px "Hind Siliguri"').then(()=>{if(!dead)setFontTick(t=>t+1)}).catch(()=>{});
  return()=>{dead=true}},[]);

 // Frame source: prop wins; otherwise the editor's saved current video.
 useEffect(()=>{
  if(videoSrc){setSrcUrl(videoSrc);setSrcName('Editor video');return}
  let dead=false;
  loadVideoFile().then(f=>{if(dead||!f)return;
   if(ownUrlRef.current)URL.revokeObjectURL(ownUrlRef.current);
   ownUrlRef.current=URL.createObjectURL(f);
   setSrcUrl(ownUrlRef.current);setSrcName(f.name||'Editor video');
  }).catch(()=>{});
  return()=>{dead=true};
 },[videoSrc]);
 useEffect(()=>()=>{if(ownUrlRef.current)URL.revokeObjectURL(ownUrlRef.current)},[]);

 function captureFrame(){
  const v=videoRef.current;if(!v||!v.videoWidth||!v.videoHeight)return;
  const scale=Math.min(1,1920/v.videoWidth);
  const c=document.createElement('canvas');
  c.width=Math.round(v.videoWidth*scale);c.height=Math.round(v.videoHeight*scale);
  const x=c.getContext('2d');if(!x)return;
  x.drawImage(v,0,0,c.width,c.height);
  setBg({source:c,w:c.width,h:c.height,label:`Frame ${fmt(v.currentTime)}`});
  setCapturedAt(v.currentTime);setStatus('');
 }
 function onLoadedMetadata(){
  const v=videoRef.current;if(!v)return;
  const d=isFinite(v.duration)?v.duration:0;setVidDur(d);
  // Start at the playhead if App passed one, else just past 0 (often black).
  const start=Math.max(0,Math.min(d||0,time!=null&&time>0?time:Math.min(0.5,(d||1)/2)));
  setFrameTime(start);
  if(Math.abs(v.currentTime-start)>0.01)v.currentTime=start;else captureFrame();
 }
 function seek(t:number){
  const v=videoRef.current;const clamped=Math.max(0,Math.min(vidDur||t,t));
  setFrameTime(clamped);if(v)v.currentTime=clamped; // 'seeked' captures
 }
 function onPickFile(f:File){
  if(f.type.startsWith('image/')){
   const img=new Image();
   img.onload=()=>{setBg({source:img,w:img.naturalWidth,h:img.naturalHeight,label:f.name});setCapturedAt(null);setStatus('')};
   img.onerror=()=>setStatus('ছবিটা পড়া যায়নি — অন্য ছবি বেছে নিন।');
   img.src=URL.createObjectURL(f);return;
  }
  if(ownUrlRef.current)URL.revokeObjectURL(ownUrlRef.current);
  ownUrlRef.current=URL.createObjectURL(f);
  setSrcUrl(ownUrlRef.current);setSrcName(f.name);setCapturedAt(null);setStatus('');
 }

 function wrapLines(x:CanvasRenderingContext2D,text:string,maxW:number):string[]{
  const out:string[]=[];
  for(const raw of text.split('\n')){
   const words=raw.trim().split(/\s+/).filter(Boolean);
   if(!words.length)continue;
   let line=words[0];
   for(const word of words.slice(1)){
    if(x.measureText(`${line} ${word}`).width<=maxW)line+=` ${word}`;
    else{out.push(line);line=word}
   }
   out.push(line);
  }
  return out.length?out:[''];
 }

 function drawTo(x:CanvasRenderingContext2D,p:typeof P,includeSafe:boolean){
  const w=p.w,h=p.h,safe={x:p.safe.x*w,y:p.safe.y*h,w:p.safe.w*w,h:p.safe.h*h};
  const g=x.createLinearGradient(0,0,w,h);g.addColorStop(0,tpl.bg[0]);g.addColorStop(1,tpl.bg[1]);
  x.fillStyle=g;x.fillRect(0,0,w,h);
  if(bg){
   const s=Math.max(w/bg.w,h/bg.h)*zoom,dw=bg.w*s,dh=bg.h*s;
   const dx=(w-dw)/2;
   let dy=(h-dh)/2+(panY/100)*h;
   if(dh>=h)dy=Math.min(0,Math.max(h-dh,dy));else dy=(h-dh)/2;
   x.drawImage(bg.source,dx,dy,dw,dh);
   const sh=x.createLinearGradient(0,h*0.30,0,h);
   sh.addColorStop(0,'rgba(0,0,0,0)');sh.addColorStop(1,'rgba(0,0,0,0.68)');
   x.fillStyle=sh;x.fillRect(0,0,w,h);
   const top=x.createLinearGradient(0,0,0,h*0.16);
   top.addColorStop(0,'rgba(0,0,0,0.45)');top.addColorStop(1,'rgba(0,0,0,0)');
   x.fillStyle=top;x.fillRect(0,0,w,h*0.16);
  }
  x.textAlign='center';x.textBaseline='middle';x.lineJoin='round';
  // ATLAS wordmark clear of platform UI (YT top bar sits higher).
  x.font=`700 44px ${FONT}`;x.fillStyle=tpl.text;
  x.lineWidth=8;x.strokeStyle='rgba(0,0,0,0.45)';
  const brandY=p.id==='yt'?150:84;
  x.strokeText('ATLAS',w/2,brandY);x.fillText('ATLAS',w/2,brandY);
  // Headline: auto-fit inside the centre safe zone, max 3 lines.
  const maxW=safe.w-32;
  let size=168,lines:string[]=[];
  for(;size>=64;size-=8){
   x.font=`700 ${size}px ${FONT}`;
   lines=wrapLines(x,headline,maxW);
   if(lines.length<=3&&lines.every(ln=>x.measureText(ln).width<=maxW))break;
  }
  x.font=`700 ${size}px ${FONT}`;
  const lineH=size*1.18,subSize=72;
  const blockH=lines.length*lineH+(sub.trim()?subSize*1.5:0);
  let cy=safe.y+safe.h/2-blockH/2+lineH/2;
  for(const ln of lines){
   x.lineWidth=Math.max(10,size*0.11);x.strokeStyle='rgba(0,0,0,0.60)';
   x.strokeText(ln,w/2,cy);x.fillStyle=tpl.accent;x.fillText(ln,w/2,cy);
   cy+=lineH;
  }
  if(sub.trim()){
   let ss=subSize;x.font=`700 ${ss}px ${FONT}`;
   while(ss>36&&x.measureText(sub).width>maxW){ss-=4;x.font=`700 ${ss}px ${FONT}`}
   const sy=cy+ss*0.55;
   x.lineWidth=10;x.strokeStyle='rgba(0,0,0,0.55)';
   x.strokeText(sub,w/2,sy);x.fillStyle=tpl.text;x.fillText(sub,w/2,sy);
  }
  if(includeSafe){
   x.setLineDash([20,14]);x.lineWidth=5;
   x.strokeStyle='rgba(0,0,0,0.65)';x.strokeRect(safe.x,safe.y,safe.w,safe.h);
   x.strokeStyle='rgba(255,255,255,0.95)';x.strokeRect(safe.x,safe.y,safe.w,safe.h);
   x.setLineDash([]);
   const label='CENTRE SAFE ZONE';
   x.font='700 30px sans-serif';const lw=x.measureText(label).width+36;
   x.fillStyle='rgba(0,0,0,0.72)';
   if(typeof x.roundRect==='function'){x.beginPath();x.roundRect(safe.x+14,safe.y+14,lw,48,10);x.fill()}
   else x.fillRect(safe.x+14,safe.y+14,lw,48);
   x.fillStyle='#ffffff';x.textAlign='left';
   x.fillText(label,safe.x+32,safe.y+39);x.textAlign='center';
  }
 }

 useEffect(()=>{
  const c=canvasRef.current;if(!c)return;
  if(c.width!==W)c.width=W;if(c.height!==H)c.height=H;
  const x=c.getContext('2d');if(x)drawTo(x,P,showSafe);
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[platform,tpl,headline,sub,bg,showSafe,zoom,panY,fontTick]);

 function downloadOne(p:typeof P){
  const c=document.createElement('canvas');c.width=p.w;c.height=p.h;
  const x=c.getContext('2d');if(!x)return;
  drawTo(x,p,false); // guide never baked into the export
  c.toBlob(blob=>{
   if(!blob){setStatus('Frame export blocked (video CORS) — ভিডিও ফাইলটা সরাসরি বেছে নিয়ে আবার চেষ্টা করুন।');return}
   const url=URL.createObjectURL(blob);
   const a=document.createElement('a');
   a.href=url;a.download=`atlas-thumbnail-${p.id}-${p.w}x${p.h}.png`;a.click();
   setTimeout(()=>URL.revokeObjectURL(url),4000);
   setStatus(`${p.name} thumbnail downloaded · ${p.w} × ${p.h} PNG`);
  },'image/png');
 }
 const downloadBoth=()=>{downloadOne(PLATFORMS[0]);setTimeout(()=>downloadOne(PLATFORMS[1]),350)};

 const label='text-[11px] font-bold uppercase tracking-wide text-gray-500 dark:text-zinc-400';
 const field='w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-[#FF8A50] focus:ring-2 focus:ring-[#FF8A50]/25 dark:border-[#26282E] dark:bg-[#181A1F] dark:text-zinc-100 dark:placeholder:text-zinc-500';
 return <div className="space-y-4">
  <div className="flex items-center justify-between">
   <h3 className="text-sm font-extrabold text-gray-900 dark:text-zinc-100">Thumbnail</h3>
   <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-bold tabular-nums text-gray-600 dark:bg-[#20222A] dark:text-zinc-300">{W} × {H} PNG</span>
  </div>

  <div className="space-y-1.5">
   <p className={label}>Platform</p>
   <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Platform">
    {PLATFORMS.map(p=>{const on=platform===p.id;return <button key={p.id} role="radio" aria-checked={on} onClick={()=>setPlatform(p.id)}
     className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition ${on?'border-[#FF8A50] bg-[#FF8A50]/10 ring-1 ring-[#FF8A50] dark:bg-[#FF8A50]/15':'border-gray-200 bg-white hover:border-gray-300 dark:border-[#26282E] dark:bg-[#181A1F] dark:hover:border-zinc-600'}`}>
     <span className={`${p.box} shrink-0 rounded-[4px] border-2 ${on?'border-[#FF8A50] bg-[#FF8A50]/20':'border-gray-300 bg-gray-100 dark:border-zinc-600 dark:bg-[#20222A]'}`}/>
     <span className="min-w-0">
      <span className="block text-xs font-extrabold text-gray-900 dark:text-zinc-100">{p.name} <span className="font-bold text-gray-400 dark:text-zinc-500">{p.ratio}</span></span>
      <span className="block text-[11px] font-semibold tabular-nums text-gray-500 dark:text-zinc-400">{p.size}</span>
     </span>
    </button>})}
   </div>
  </div>

  <div className="space-y-2">
   <div className="flex items-center justify-between gap-2">
    <p className={label}>Video frame</p>
    {bg&&<span className="min-w-0 truncate text-[11px] font-semibold text-gray-500 dark:text-zinc-400">{bg.label}</span>}
   </div>
   {srcUrl
    ?<>
      <video ref={videoRef} src={srcUrl} muted playsInline preload="auto" crossOrigin="anonymous"
       onLoadedMetadata={onLoadedMetadata} onSeeked={captureFrame}
       onError={()=>setStatus('ভিডিওটা লোড হয়নি — ফাইলটা আবার বেছে নিন।')}
       className="aspect-video w-full rounded-xl bg-black object-contain ring-1 ring-black/10 dark:ring-white/10"/>
      <div className="flex items-center gap-2">
       <button onClick={()=>seek(frameTime-1)} aria-label="Back 1 second"
        className="shrink-0 rounded-lg border border-gray-200 bg-white px-2 py-1 text-[11px] font-bold text-gray-700 transition hover:border-[#FF8A50] dark:border-[#26282E] dark:bg-[#181A1F] dark:text-zinc-200">-1s</button>
       <input type="range" min={0} max={vidDur||0} step={0.1} value={Math.min(frameTime,vidDur||0)}
        onChange={e=>seek(Number(e.target.value))} aria-label="Frame time"
        className="min-w-0 flex-1 accent-[#FF8A50]"/>
       <button onClick={()=>seek(frameTime+1)} aria-label="Forward 1 second"
        className="shrink-0 rounded-lg border border-gray-200 bg-white px-2 py-1 text-[11px] font-bold text-gray-700 transition hover:border-[#FF8A50] dark:border-[#26282E] dark:bg-[#181A1F] dark:text-zinc-200">+1s</button>
       <span className="shrink-0 text-[11px] font-bold tabular-nums text-gray-600 dark:text-zinc-300">{fmt(frameTime)} / {fmt(vidDur)}</span>
      </div>
      <p className="text-[11px] font-medium text-gray-400 dark:text-zinc-500">
       {srcName?`${srcName} · `:''}slider টানলেই ওই মুহূর্তের frame thumbnail-এ বসবে{capturedAt!=null?` · frame ${fmt(capturedAt)}`:''}
      </p>
     </>
    :<p className="rounded-xl border border-dashed border-gray-300 bg-gray-50 px-3 py-3 text-center text-[11px] font-medium text-gray-500 dark:border-[#26282E] dark:bg-[#181A1F] dark:text-zinc-400">
      Editor-এ এখনো ভিডিও নেই — নিচে ভিডিও/ছবি বেছে নিন, অথবা শুধু template দিয়েও thumbnail হবে।
     </p>}
   <div className="flex items-center gap-2">
    <label className="flex-1 cursor-pointer rounded-xl border border-dashed border-gray-300 bg-gray-50 px-3 py-2 text-center text-xs font-bold text-gray-700 transition hover:border-[#FF8A50] hover:bg-[#FF8A50]/5 dark:border-[#26282E] dark:bg-[#181A1F] dark:text-zinc-200 dark:hover:border-[#FF8A50]">
     {srcUrl?'অন্য ভিডিও / ছবি বেছে নিন':'ভিডিও / ছবি বেছে নিন'}
     <input type="file" accept="video/*,image/*" className="hidden"
      onChange={e=>{const f=e.target.files?.[0];if(f)onPickFile(f);e.target.value=''}}/>
    </label>
    {bg&&<button onClick={()=>{setBg(null);setCapturedAt(null)}}
     className="shrink-0 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-bold text-gray-600 transition hover:border-gray-300 dark:border-[#26282E] dark:bg-[#181A1F] dark:text-zinc-300">
     Frame সরান</button>}
   </div>
   {bg&&<div className="grid grid-cols-2 gap-3">
    <label className="space-y-1">
     <span className={`${label} flex justify-between`}>Frame zoom <span className="tabular-nums">{zoom.toFixed(2)}×</span></span>
     <input type="range" min={1} max={2} step={0.01} value={zoom} onChange={e=>setZoom(Number(e.target.value))}
      aria-label="Frame zoom" className="w-full accent-[#FF8A50]"/>
    </label>
    <label className="space-y-1">
     <span className={`${label} flex justify-between`}>Frame up / down <span className="tabular-nums">{panY}%</span></span>
     <input type="range" min={-30} max={30} step={1} value={panY} onChange={e=>setPanY(Number(e.target.value))}
      aria-label="Frame vertical position" className="w-full accent-[#FF8A50]"/>
    </label>
   </div>}
  </div>

  <div className="space-y-1.5">
   <p className={label}>Template</p>
   <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Template">
    {TEMPLATES.map(t=>{const on=tpl.id===t.id;return <button key={t.id} role="radio" aria-checked={on} onClick={()=>setTpl(t)} title={t.name}
     className={`group overflow-hidden rounded-xl border text-left transition ${on?'border-[#FF8A50] ring-2 ring-[#FF8A50]':'border-gray-200 hover:border-gray-300 dark:border-[#26282E] dark:hover:border-zinc-600'}`}>
     <span className="relative flex aspect-[4/3] flex-col items-center justify-center gap-1 px-2" style={{background:`linear-gradient(135deg,${t.bg[0]},${t.bg[1]})`}}>
      <span className="h-2 w-3/4 rounded-full" style={{background:t.accent}}/>
      <span className="h-1.5 w-1/2 rounded-full opacity-90" style={{background:t.text}}/>
      {on&&<span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#FF8A50] text-[10px] font-extrabold leading-none text-white">✓</span>}
     </span>
     <span className={`block truncate px-1.5 py-1 text-[10px] font-bold ${on?'bg-[#FF8A50]/10 text-gray-900 dark:bg-[#FF8A50]/15 dark:text-zinc-100':'bg-white text-gray-600 dark:bg-[#181A1F] dark:text-zinc-400'}`}>{t.name}</span>
    </button>})}
   </div>
  </div>

  <div className="space-y-1.5">
   <label htmlFor="thumb-headline" className={label}>Headline (বাংলা)</label>
   <textarea id="thumb-headline" value={headline} onChange={e=>setHeadline(e.target.value)} rows={2}
    placeholder="মাত্র ২ মার্ক" className={`${field} resize-none text-base font-extrabold leading-snug`}/>
   <p className="text-[11px] font-medium text-gray-400 dark:text-zinc-500">Centre safe zone-এর ভিতরে auto-fit হবে — লম্বা লেখা নিজে ছোট হয়ে যাবে।</p>
  </div>
  <div className="space-y-1.5">
   <label htmlFor="thumb-sub" className={label}>Sub headline</label>
   <input id="thumb-sub" value={sub} onChange={e=>setSub(e.target.value)} className={field}/>
  </div>

  <div className="space-y-2">
   <div className="flex items-center justify-between">
    <p className={label}>Preview</p>
    <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-bold text-gray-600 dark:text-zinc-300">
     <input type="checkbox" checked={showSafe} onChange={e=>setShowSafe(e.target.checked)} className="h-3.5 w-3.5 accent-[#FF8A50]"/>
     Centre safe zone
    </label>
   </div>
   <div className="rounded-2xl bg-gray-100 p-3 dark:bg-[#181A1F]">
    <canvas ref={canvasRef} width={W} height={H} aria-label={`${P.name} thumbnail preview ${W} by ${H}`}
     className={`block rounded-lg shadow-md ring-1 ring-black/10 dark:ring-white/10 ${platform==='yt'?'mx-auto w-3/5':'w-full'}`}
     style={{aspectRatio:`${W}/${H}`}}/>
   </div>
   <p className="text-[11px] font-medium text-gray-400 dark:text-zinc-500">Dashed guide শুধু preview-তে — download করা PNG-তে থাকবে না।</p>
  </div>

  {status&&<p role="status" className="rounded-xl bg-gray-100 px-3 py-2 text-[11px] font-semibold text-gray-700 dark:bg-[#20222A] dark:text-zinc-200">{status}</p>}

  <div className="space-y-2">
   <button onClick={()=>downloadOne(P)}
    className="w-full rounded-xl bg-[#FF8A50] px-3 py-2.5 text-sm font-extrabold text-white shadow-sm transition hover:brightness-105 active:scale-[0.99]">
    Download PNG · {P.name} {W} × {H}
   </button>
   <button onClick={downloadBoth}
    className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-extrabold text-gray-700 transition hover:border-[#FF8A50] dark:border-[#26282E] dark:bg-[#181A1F] dark:text-zinc-200">
    Download both · FB 1080 × 1080 + YT 1080 × 1920
   </button>
  </div>
 </div>
}
