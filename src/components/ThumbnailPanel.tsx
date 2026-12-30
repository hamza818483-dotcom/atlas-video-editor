import {useEffect,useRef,useState} from 'react';
const TEMPLATES=[
 {id:'deep-red',name:'Deep Red',bg:['#7f1d1d','#dc2626'],accent:'#facc15',text:'#ffffff'},
 {id:'orange',name:'Orange Hero',bg:['#431407','#ea580c'],accent:'#ffffff',text:'#ffffff'},
 {id:'cream',name:'Cream Clean',bg:['#fff7e0','#fde68a'],accent:'#dc2626',text:'#111827'},
 {id:'dark',name:'Dark Premium',bg:['#111827','#374151'],accent:'#facc15',text:'#ffffff'},
 {id:'green',name:'Medical Green',bg:['#052e16','#16a34a'],accent:'#facc15',text:'#ffffff'},
 {id:'blue',name:'Blue Trust',bg:['#172554','#2563eb'],accent:'#facc15',text:'#ffffff'}];
const PLATFORMS=[
 {id:'fb' as const,name:'Facebook',size:'1080 × 1080',ratio:'1:1',box:'h-7 w-7'},
 {id:'yt' as const,name:'YouTube',size:'1080 × 1920',ratio:'9:16',box:'h-9 w-5'}];
export default function ThumbnailPanel(){
 const canvasRef=useRef<HTMLCanvasElement>(null);
 const [platform,setPlatform]=useState<'fb'|'yt'>('fb');
 const [tpl,setTpl]=useState(TEMPLATES[0]);
 const [headline,setHeadline]=useState('মাত্র ২ মার্ক');
 const [sub,setSub]=useState('কেমিস্ট্রি ২০+ মাস্ট');
 const [photo,setPhoto]=useState<HTMLImageElement|null>(null);
 const [photoName,setPhotoName]=useState('');
 const [showSafe,setShowSafe]=useState(true);
 const W=1080,H=platform==='fb'?1080:1920;
 useEffect(()=>{draw()},[platform,tpl,headline,sub,photo,showSafe]);
 function draw(){
  const c=canvasRef.current;if(!c)return;c.width=W;c.height=H;
  const x=c.getContext('2d');if(!x)return;
  const g=x.createLinearGradient(0,0,W,H);g.addColorStop(0,tpl.bg[0]);g.addColorStop(1,tpl.bg[1]);
  x.fillStyle=g;x.fillRect(0,0,W,H);
  if(photo){const s=Math.max(W/photo.width,H/photo.height);const w=photo.width*s,h=photo.height*s;
   x.globalAlpha=0.9;x.drawImage(photo,(W-w)/2,(H-h)/2,w,h);x.globalAlpha=1;
   const sh=x.createLinearGradient(0,H*0.35,0,H);sh.addColorStop(0,'rgba(0,0,0,0)');sh.addColorStop(1,'rgba(0,0,0,0.72)');
   x.fillStyle=sh;x.fillRect(0,0,W,H);}
  x.textAlign='center';
  const cy=platform==='fb'?H*0.42:H*0.40;
  x.font='800 150px "Hind Siliguri",sans-serif';
  const lines=headline.split('\n');
  lines.forEach((ln,i)=>{x.lineWidth=18;x.strokeStyle='rgba(0,0,0,0.55)';x.strokeText(ln,W/2,cy+i*165);x.fillStyle=tpl.accent;x.fillText(ln,W/2,cy+i*165)});
  x.font='700 72px "Hind Siliguri",sans-serif';
  x.lineWidth=10;x.strokeStyle='rgba(0,0,0,0.5)';x.strokeText(sub,W/2,cy+lines.length*165+40);
  x.fillStyle=tpl.text;x.fillText(sub,W/2,cy+lines.length*165+40);
  x.font='700 44px sans-serif';x.fillStyle=tpl.text;x.fillText('ATLAS',W/2,90);
  if(showSafe){x.strokeStyle='rgba(255,255,255,0.7)';x.setLineDash([18,14]);x.lineWidth=4;
   const m=W*0.12;x.strokeRect(m,H*0.22,W-2*m,H*0.56);x.setLineDash([]);}
 }
 const download=()=>{setShowSafe(false);setTimeout(()=>{const c=canvasRef.current;if(!c)return;
  const a=document.createElement('a');a.href=c.toDataURL('image/png');a.download=`thumbnail-${platform}-${W}x${H}.png`;a.click();setShowSafe(true)},80)};
 const onPhoto=(f:File)=>{const img=new Image();img.onload=()=>{setPhoto(img);setPhotoName(f.name)};img.src=URL.createObjectURL(f)};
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
   <label htmlFor="thumb-headline" className={label}>Headline</label>
   <textarea id="thumb-headline" value={headline} onChange={e=>setHeadline(e.target.value)} rows={2}
    className={`${field} resize-none text-base font-extrabold leading-snug`}/>
  </div>
  <div className="space-y-1.5">
   <label htmlFor="thumb-sub" className={label}>Sub headline</label>
   <input id="thumb-sub" value={sub} onChange={e=>setSub(e.target.value)} className={field}/>
  </div>

  <div className="space-y-1.5">
   <p className={label}>Face / photo</p>
   {photo
    ?<div className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 dark:border-[#26282E] dark:bg-[#181A1F]">
      <span className="min-w-0 flex-1 truncate text-xs font-semibold text-gray-700 dark:text-zinc-200">{photoName||'Photo added'}</span>
      <label className="cursor-pointer text-xs font-bold text-[#FF8A50] hover:underline">Replace
       <input type="file" accept="image/*" className="hidden" onChange={e=>e.target.files?.[0]&&onPhoto(e.target.files[0])}/></label>
      <button onClick={()=>{setPhoto(null);setPhotoName('')}} aria-label="Remove photo"
       className="flex h-6 w-6 items-center justify-center rounded-full bg-gray-100 text-xs font-bold text-gray-500 transition hover:bg-gray-200 hover:text-gray-800 dark:bg-[#20222A] dark:text-zinc-400 dark:hover:bg-zinc-700 dark:hover:text-zinc-100">✕</button>
     </div>
    :<label className="block cursor-pointer rounded-xl border border-dashed border-gray-300 bg-gray-50 px-3 py-3 text-center transition hover:border-[#FF8A50] hover:bg-[#FF8A50]/5 dark:border-[#26282E] dark:bg-[#181A1F] dark:hover:border-[#FF8A50]">
      <span className="block text-xs font-bold text-gray-700 dark:text-zinc-200">Add face / photo</span>
      <span className="mt-0.5 block text-[11px] font-medium text-gray-400 dark:text-zinc-500">Fills the frame, text stays on top</span>
      <input type="file" accept="image/*" className="hidden" onChange={e=>e.target.files?.[0]&&onPhoto(e.target.files[0])}/>
     </label>}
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
    <canvas ref={canvasRef} className={`block rounded-lg shadow-md ring-1 ring-black/10 dark:ring-white/10 ${platform==='yt'?'mx-auto w-3/5':'w-full'}`} style={{aspectRatio:`${W}/${H}`}}/>
   </div>
  </div>

  <button onClick={download}
   className="w-full rounded-xl bg-gradient-to-br from-[#FF8A50] to-[#FF8A50] px-3 py-2.5 text-sm font-extrabold text-white shadow-sm transition hover:brightness-105 active:scale-[0.99]">
   Download PNG · {W} × {H}
  </button>
 </div>
}
