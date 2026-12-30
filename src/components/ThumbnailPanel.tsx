import {useEffect,useRef,useState} from 'react';
const TEMPLATES=[
 {id:'deep-red',name:'Deep Red',bg:['#7f1d1d','#dc2626'],accent:'#facc15',text:'#ffffff'},
 {id:'orange',name:'Orange Hero',bg:['#431407','#ea580c'],accent:'#ffffff',text:'#ffffff'},
 {id:'cream',name:'Cream Clean',bg:['#fff7e0','#fde68a'],accent:'#dc2626',text:'#111827'},
 {id:'dark',name:'Dark Premium',bg:['#111827','#374151'],accent:'#facc15',text:'#ffffff'},
 {id:'green',name:'Medical Green',bg:['#052e16','#16a34a'],accent:'#facc15',text:'#ffffff'},
 {id:'blue',name:'Blue Trust',bg:['#172554','#2563eb'],accent:'#facc15',text:'#ffffff'}];
export default function ThumbnailPanel(){
 const canvasRef=useRef<HTMLCanvasElement>(null);
 const [platform,setPlatform]=useState<'fb'|'yt'>('fb');
 const [tpl,setTpl]=useState(TEMPLATES[0]);
 const [headline,setHeadline]=useState('মাত্র ২ মার্ক');
 const [sub,setSub]=useState('কেমিস্ট্রি ২০+ মাস্ট');
 const [photo,setPhoto]=useState<HTMLImageElement|null>(null);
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
 const onPhoto=(f:File)=>{const img=new Image();img.onload=()=>setPhoto(img);img.src=URL.createObjectURL(f)};
 return <div className="space-y-3">
  <div className="flex gap-2">{(['fb','yt'] as const).map(p=><button key={p} onClick={()=>setPlatform(p)}
   className={`flex-1 rounded-lg px-3 py-2 text-xs font-bold ${platform===p?'bg-gray-900 text-white':'bg-gray-100'}`}>{p==='fb'?'Facebook 1080×1080':'YouTube 1080×1920'}</button>)}</div>
  <div className="grid grid-cols-3 gap-2">{TEMPLATES.map(t=><button key={t.id} onClick={()=>setTpl(t)}
   className={`rounded-lg p-2 text-[11px] font-bold text-white ${tpl.id===t.id?'ring-2 ring-gray-900':''}`}
   style={{background:`linear-gradient(135deg,${t.bg[0]},${t.bg[1]})`}}>{t.name}</button>)}</div>
  <textarea value={headline} onChange={e=>setHeadline(e.target.value)} rows={2} aria-label="Headline"
   className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm font-bold"/>
  <input value={sub} onChange={e=>setSub(e.target.value)} aria-label="Sub headline"
   className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"/>
  <label className="block cursor-pointer rounded-lg bg-gray-100 px-3 py-2 text-center text-xs font-bold">Face / photo
   <input type="file" accept="image/*" className="hidden" onChange={e=>e.target.files?.[0]&&onPhoto(e.target.files[0])}/></label>
  <canvas ref={canvasRef} className="w-full rounded-xl border border-gray-200" style={{aspectRatio:`${W}/${H}`}}/>
  <label className="flex items-center gap-2 text-xs font-semibold"><input type="checkbox" checked={showSafe} onChange={e=>setShowSafe(e.target.checked)}/>Centre safe zone</label>
  <button onClick={download} className="w-full rounded-lg bg-gray-900 px-3 py-2.5 text-sm font-bold text-white">Download PNG</button>
 </div>
}
