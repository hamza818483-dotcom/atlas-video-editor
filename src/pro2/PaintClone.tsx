import {useCallback,useEffect,useRef,useState} from 'react';

type Mode='paint'|'clone'|'erase';
type Pt={x:number;y:number};

const MODES:{id:Mode;name:string;hint:string}[]=[
 {id:'paint',name:'Paint',hint:'Brush paints with the chosen colour.'},
 {id:'clone',name:'Clone',hint:'Alt+click to set the clone source, then paint. Offset can also be set with the sliders.'},
 {id:'erase',name:'Erase',hint:'Brush erases to transparency.'}];
const SWATCHES=['#ffffff','#000000','#FF8A50','#ef4444','#facc15','#22c55e','#3b82f6','#a855f7'];
const BLANK_W=1280,BLANK_H=720,MAX_DIM=4096,UNDO_MAX=20;

export default function PaintClone(){
 const canvasRef=useRef<HTMLCanvasElement>(null);
 const fileRef=useRef<HTMLInputElement>(null);
 const imgRef=useRef<HTMLImageElement|null>(null);
 const drawingRef=useRef(false);
 const lastRef=useRef<Pt|null>(null);
 const snapshotRef=useRef<HTMLCanvasElement|null>(null);
 const undoRef=useRef<ImageData[]>([]);
 const [mode,setMode]=useState<Mode>('paint');
 const [brush,setBrush]=useState(48);
 const [color,setColor]=useState('#FF8A50');
 const [opacity,setOpacity]=useState(100);
 const [hardness,setHardness]=useState(80);
 const [offsetX,setOffsetX]=useState(-160);
 const [offsetY,setOffsetY]=useState(0);
 const [fileName,setFileName]=useState('');
 const [size,setSize]=useState({w:BLANK_W,h:BLANK_H});
 const [hasImage,setHasImage]=useState(false);
 const [cursor,setCursor]=useState<Pt|null>(null);
 const [sourcePt,setSourcePt]=useState<Pt|null>(null);
 const [undoCount,setUndoCount]=useState(0);
 const [dragOver,setDragOver]=useState(false);
 const [status,setStatus]=useState('Upload an image, or paint on the blank canvas.');

 const ctx=()=>canvasRef.current?.getContext('2d')??null;

 const paintBase=useCallback(()=>{
  const c=canvasRef.current,x=ctx();if(!c||!x)return;
  x.save();x.globalCompositeOperation='source-over';x.globalAlpha=1;
  x.clearRect(0,0,c.width,c.height);
  if(imgRef.current)x.drawImage(imgRef.current,0,0,c.width,c.height);
  else{x.fillStyle='#ffffff';x.fillRect(0,0,c.width,c.height);}
  x.restore();
 },[]);

 useEffect(()=>{paintBase();},[paintBase,size]);

 const pushUndo=()=>{
  const c=canvasRef.current,x=ctx();if(!c||!x)return;
  undoRef.current.push(x.getImageData(0,0,c.width,c.height));
  if(undoRef.current.length>UNDO_MAX)undoRef.current.shift();
  setUndoCount(undoRef.current.length);
 };

 const undo=()=>{
  const x=ctx(),prev=undoRef.current.pop();if(!x||!prev)return;
  x.putImageData(prev,0,0);setUndoCount(undoRef.current.length);
  setStatus('Undid last stroke.');
 };

 const loadFile=(f:File)=>{
  if(!f.type.startsWith('image/')){setStatus('That file is not an image.');return;}
  const url=URL.createObjectURL(f);
  const img=new Image();
  img.onload=()=>{
   const s=Math.min(1,MAX_DIM/Math.max(img.naturalWidth,img.naturalHeight));
   imgRef.current=img;
   undoRef.current=[];setUndoCount(0);setSourcePt(null);
   setFileName(f.name);setHasImage(true);
   setSize({w:Math.max(1,Math.round(img.naturalWidth*s)),h:Math.max(1,Math.round(img.naturalHeight*s))});
   setStatus(`Loaded ${f.name}. Paint, clone, then download PNG.`);
   URL.revokeObjectURL(url);
  };
  img.onerror=()=>{setStatus('Could not load that image.');URL.revokeObjectURL(url);};
  img.src=url;
 };

 const toCanvas=(e:React.PointerEvent):Pt=>{
  const c=canvasRef.current!,r=c.getBoundingClientRect();
  return{x:(e.clientX-r.left)*c.width/r.width,y:(e.clientY-r.top)*c.height/r.height};
 };

 const stampClone=(x:CanvasRenderingContext2D,p:Pt,ox=offsetX,oy=offsetY)=>{
  const snap=snapshotRef.current;if(!snap)return;
  const d=Math.max(1,Math.round(brush)),r=d/2;
  const sx=p.x+ox,sy=p.y+oy;
  const stamp=document.createElement('canvas');stamp.width=d;stamp.height=d;
  const s=stamp.getContext('2d');if(!s)return;
  s.drawImage(snap,sx-r,sy-r,d,d,0,0,d,d);
  const inner=Math.min(0.99,hardness/100);
  const g=s.createRadialGradient(r,r,r*inner,r,r,r);
  g.addColorStop(0,'rgba(0,0,0,1)');g.addColorStop(1,'rgba(0,0,0,0)');
  s.globalCompositeOperation='destination-in';s.fillStyle=g;
  s.beginPath();s.arc(r,r,r,0,Math.PI*2);s.fill();
  x.save();x.globalAlpha=opacity/100;x.drawImage(stamp,p.x-r,p.y-r);x.restore();
 };

 const strokeTo=(p:Pt)=>{
  const x=ctx(),last=lastRef.current;if(!x||!last)return;
  if(mode==='clone'){
   const dist=Math.hypot(p.x-last.x,p.y-last.y);
   const step=Math.max(1,brush/6),n=Math.max(1,Math.ceil(dist/step));
   for(let i=1;i<=n;i++)stampClone(x,{x:last.x+(p.x-last.x)*i/n,y:last.y+(p.y-last.y)*i/n});
  }else{
   x.save();
   x.globalCompositeOperation=mode==='erase'?'destination-out':'source-over';
   x.globalAlpha=opacity/100;
   x.strokeStyle=color;x.fillStyle=color;
   x.lineWidth=brush;x.lineCap='round';x.lineJoin='round';
   x.beginPath();x.moveTo(last.x,last.y);x.lineTo(p.x,p.y);x.stroke();
   x.restore();
  }
  lastRef.current=p;
 };

 const onDown=(e:React.PointerEvent)=>{
  const p=toCanvas(e);
  if(mode==='clone'&&e.altKey){
   setSourcePt(p);
   setStatus(`Clone source set at ${Math.round(p.x)}, ${Math.round(p.y)}. Now paint where it should copy to.`);
   return;
  }
  pushUndo();
  if(mode==='clone'){
   if(sourcePt){
    setOffsetX(Math.round(sourcePt.x-p.x));setOffsetY(Math.round(sourcePt.y-p.y));
    setSourcePt(null);
   }
   const c=canvasRef.current;
   if(c){const snap=document.createElement('canvas');snap.width=c.width;snap.height=c.height;
    snap.getContext('2d')?.drawImage(c,0,0);snapshotRef.current=snap;}
  }
  drawingRef.current=true;lastRef.current=p;
  (e.target as HTMLElement).setPointerCapture(e.pointerId);
  if(mode==='clone'){
   // offset state may have just changed from a pending source point; stamp with live values
   const ox=sourcePt?Math.round(sourcePt.x-p.x):offsetX;
   const oy=sourcePt?Math.round(sourcePt.y-p.y):offsetY;
   const x=ctx();if(x)stampClone(x,p,ox,oy);
  }else strokeTo(p);
 };
 const onMove=(e:React.PointerEvent)=>{
  const p=toCanvas(e);setCursor(p);
  if(drawingRef.current)strokeTo(p);
 };
 const onUp=()=>{drawingRef.current=false;lastRef.current=null;snapshotRef.current=null;};

 const clear=()=>{
  pushUndo();paintBase();setSourcePt(null);
  setStatus(hasImage?'Cleared back to the uploaded image.':'Canvas cleared.');
 };

 const download=()=>{
  const c=canvasRef.current;if(!c)return;
  c.toBlob(b=>{
   if(!b){setStatus('Download failed. Try again.');return;}
   const a=document.createElement('a');
   a.href=URL.createObjectURL(b);
   a.download=(fileName?fileName.replace(/\.[^.]+$/,''):'paint-clone')+'-edited.png';
   a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
   setStatus(`Downloaded PNG (${c.width} x ${c.height}).`);
  },'image/png');
 };

 const label='text-[11px] font-bold uppercase tracking-wide text-gray-500 dark:text-zinc-400';
 const btn='rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-semibold text-gray-800 transition hover:border-gray-300 disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#26282E] dark:bg-[#181A1F] dark:text-zinc-100 dark:hover:border-zinc-600';
 const num='w-20 rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-sm tabular-nums text-gray-900 outline-none focus:border-[#FF8A50] dark:border-[#26282E] dark:bg-[#181A1F] dark:text-zinc-100';
 const ringPct=(v:number,total:number)=>`${v/total*100}%`;

 return <div className="space-y-4">
  <div className="flex flex-wrap items-center justify-between gap-2">
   <h3 className="text-sm font-extrabold text-gray-900 dark:text-zinc-100">Paint / Clone</h3>
   <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-bold tabular-nums text-gray-600 dark:bg-[#20222A] dark:text-zinc-300">{size.w} x {size.h} PNG</span>
  </div>

  <div className="flex flex-wrap items-center gap-2">
   <button className="rounded-lg bg-[#FF8A50] px-3 py-2 text-sm font-bold text-white transition hover:bg-[#f57a3d]" onClick={()=>fileRef.current?.click()}>Upload image</button>
   <input ref={fileRef} type="file" accept="image/*" className="hidden"
    onChange={e=>{const f=e.target.files?.[0];if(f)loadFile(f);e.target.value='';}}/>
   <button className={btn} onClick={undo} disabled={undoCount===0}>Undo</button>
   <button className={btn} onClick={clear}>Clear</button>
   <button className={btn} onClick={download}>Download PNG</button>
   {fileName&&<span className="max-w-[220px] truncate text-xs text-gray-500 dark:text-zinc-400">{fileName}</span>}
  </div>

  <div className="space-y-1.5">
   <p className={label}>Mode</p>
   <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Paint mode">
    {MODES.map(m=>{const on=mode===m.id;return <button key={m.id} role="radio" aria-checked={on} onClick={()=>setMode(m.id)}
     className={`rounded-lg border px-3 py-2 text-sm font-bold transition ${on?'border-[#FF8A50] bg-[#FF8A50]/10 text-gray-900 ring-1 ring-[#FF8A50] dark:bg-[#FF8A50]/15 dark:text-zinc-50':'border-gray-200 bg-white text-gray-700 hover:border-gray-300 dark:border-[#26282E] dark:bg-[#181A1F] dark:text-zinc-200 dark:hover:border-zinc-600'}`}>{m.name}</button>;})}
   </div>
   <p className="text-xs text-gray-500 dark:text-zinc-400">{MODES.find(m=>m.id===mode)?.hint}</p>
  </div>

  <div className="grid gap-3 sm:grid-cols-2">
   <label className="space-y-1.5">
    <span className={`${label} flex justify-between`}><span>Brush size</span><span className="tabular-nums">{brush}px</span></span>
    <input type="range" min={1} max={300} value={brush} onChange={e=>setBrush(+e.target.value)} className="w-full accent-[#FF8A50]"/>
   </label>
   <label className="space-y-1.5">
    <span className={`${label} flex justify-between`}><span>Opacity</span><span className="tabular-nums">{opacity}%</span></span>
    <input type="range" min={5} max={100} value={opacity} onChange={e=>setOpacity(+e.target.value)} className="w-full accent-[#FF8A50]"/>
   </label>
   {mode==='clone'&&<label className="space-y-1.5">
    <span className={`${label} flex justify-between`}><span>Clone hardness</span><span className="tabular-nums">{hardness}%</span></span>
    <input type="range" min={0} max={100} value={hardness} onChange={e=>setHardness(+e.target.value)} className="w-full accent-[#FF8A50]"/>
   </label>}
   {mode==='paint'&&<div className="space-y-1.5">
    <p className={label}>Colour</p>
    <div className="flex items-center gap-2">
     <input type="color" value={color} onChange={e=>setColor(e.target.value)}
      className="h-9 w-12 cursor-pointer rounded-lg border border-gray-200 bg-white p-0.5 dark:border-[#26282E] dark:bg-[#181A1F]" aria-label="Brush colour"/>
     <div className="flex flex-wrap gap-1.5">
      {SWATCHES.map(s=><button key={s} aria-label={`Colour ${s}`} onClick={()=>setColor(s)}
       className={`h-6 w-6 rounded-md border transition ${color.toLowerCase()===s.toLowerCase()?'ring-2 ring-[#FF8A50] ring-offset-1 dark:ring-offset-[#14161A]':'border-gray-300 dark:border-zinc-600'}`}
       style={{background:s}}/>)}
     </div>
    </div>
   </div>}
  </div>

  {mode==='clone'&&<div className="space-y-1.5">
   <p className={label}>Clone offset (source minus brush)</p>
   <div className="flex flex-wrap items-center gap-3">
    <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-zinc-200">X
     <input type="range" min={-1000} max={1000} value={offsetX} onChange={e=>setOffsetX(+e.target.value)} className="w-36 accent-[#FF8A50]"/>
     <input type="number" value={offsetX} onChange={e=>setOffsetX(+e.target.value||0)} className={num} aria-label="Clone offset X"/>
    </label>
    <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-zinc-200">Y
     <input type="range" min={-1000} max={1000} value={offsetY} onChange={e=>setOffsetY(+e.target.value)} className="w-36 accent-[#FF8A50]"/>
     <input type="number" value={offsetY} onChange={e=>setOffsetY(+e.target.value||0)} className={num} aria-label="Clone offset Y"/>
    </label>
    {sourcePt&&<span className="text-xs font-semibold text-[#FF8A50]">Source set: {Math.round(sourcePt.x)}, {Math.round(sourcePt.y)}</span>}
   </div>
  </div>}

  <div className={`relative overflow-hidden rounded-xl border bg-[repeating-conic-gradient(#d4d4d8_0%_25%,#f4f4f5_0%_50%)] bg-[length:16px_16px] dark:bg-[repeating-conic-gradient(#26282E_0%_25%,#181A1F_0%_50%)] ${dragOver?'border-[#FF8A50] ring-2 ring-[#FF8A50]/40':'border-gray-200 dark:border-[#26282E]'}`}
   onDragOver={e=>{e.preventDefault();setDragOver(true);}}
   onDragLeave={()=>setDragOver(false)}
   onDrop={e=>{e.preventDefault();setDragOver(false);const f=e.dataTransfer.files?.[0];if(f)loadFile(f);}}>
   <canvas ref={canvasRef} width={size.w} height={size.h}
    className="block h-auto w-full cursor-none touch-none select-none"
    onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp}
    onPointerLeave={()=>{setCursor(null);onUp();}}/>
   {cursor&&<div aria-hidden className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border border-white shadow-[0_0_0_1px_rgba(0,0,0,0.65)]"
    style={{left:ringPct(cursor.x,size.w),top:ringPct(cursor.y,size.h),
     width:`${brush/size.w*100}%`,aspectRatio:'1'}}/>}
   {cursor&&mode==='clone'&&<div aria-hidden className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
    style={{left:ringPct(sourcePt?sourcePt.x:cursor.x+offsetX,size.w),top:ringPct(sourcePt?sourcePt.y:cursor.y+offsetY,size.h)}}>
    <span className="block h-4 w-4 -translate-x-0 rounded-full border-2 border-[#FF8A50] shadow-[0_0_0_1px_rgba(0,0,0,0.65)]"/>
   </div>}
  </div>

  <p className="text-xs text-gray-500 dark:text-zinc-400" role="status">{status}</p>
 </div>;
}
