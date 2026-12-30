import {useEffect,useRef,useState} from 'react';
/* Muse live cursor INSIDE the editor: polls R2 live events (?live=SESSION,
   or chip -> latest session), animated mouse moves click-to-click on the
   real UI, clicks the real tab button, and performs the action in the
   editor (tab switch, timeline clip appears, subtitle text, seek). */
const R2='https://pub-b4694b65380f466b92b1406ed375dc7b.r2.dev';
const TAB_BN:Record<string,string>={Media:'ভিডিও',Subtitle:'সাবটাইটেল',Text:'লেখা',Stock:'স্টক',Graphics:'কার্ড',Audio:'সাউন্ড',Sfx:'সাউন্ড ইফেক্ট',Music2:'মিউজিক',Presets:'স্টাইল',Silence:'নীরবতা',Beat:'বিট',Export:'ডাউনলোড',CutMaster:'অটো এডিট'};
const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));
export default function LiveCursor({onTab,onAddClip,onSubtitle,onSeek}:{onTab:(t:any)=>void;onAddClip:(c:any)=>void;onSubtitle:(t:string)=>void;onSeek:(t:number)=>void}){
 const [session,setSession]=useState(()=>new URLSearchParams(location.search).get('live')||'');
 const [on,setOn]=useState(!!new URLSearchParams(location.search).get('live'));
 const [pos,setPos]=useState({x:innerWidth/2,y:innerHeight/2});
 const [label,setLabel]=useState('');const [ripple,setRipple]=useState(0);
 const seen=useRef(0);const busy=useRef(false);const queue=useRef<any[]>([]);
 const cb=useRef({onTab,onAddClip,onSubtitle,onSeek});cb.current={onTab,onAddClip,onSubtitle,onSeek};
 function targetEl(ev:any):HTMLElement|null{
  const tab=ev?.action?.tab||ev?.cursor?.tab;
  if(tab&&TAB_BN[tab]){const btns=[...document.querySelectorAll('button')] as HTMLElement[];
   const b=btns.find(x=>(x.textContent||'').includes(TAB_BN[tab])&&x.offsetParent!==null);
   if(b)return b;}
  const zone=ev?.cursor?.zone||'preview';
  return document.querySelector(`[data-live-target="${zone}"]`) as HTMLElement
      ||document.querySelector('[data-live-target="preview"]') as HTMLElement;
 }
 async function play(ev:any){
  const el=targetEl(ev);if(!el)return;
  el.scrollIntoView({behavior:'smooth',block:'center'});
  await sleep(350);
  const r=el.getBoundingClientRect();
  const x=r.left+r.width*(ev?.cursor?.fx??0.5),y=r.top+r.height*(ev?.cursor?.fy??0.5);
  setLabel(ev.step+(ev.tool?' · '+ev.tool:''));
  setPos({x,y});await sleep(950);           // cursor glides click-to-click
  setRipple(Date.now());await sleep(260);    // click ripple
  const a=ev.action||{};
  if(a.tab){cb.current.onTab(a.tab);await sleep(450);}
  if(a.clip)cb.current.onAddClip(a.clip);     // timeline clip appears live
  if(a.subtitleText)cb.current.onSubtitle(a.subtitleText);
  if(typeof a.seek==='number')cb.current.onSeek(a.seek);
  await sleep(650);
 }
 useEffect(()=>{if(!on)return;let dead=false;
  const tick=async()=>{try{
   let s=session;
   if(!s){const l=await(await fetch(R2+'/live/latest.json?t='+Date.now())).json();s=l.session;if(!dead)setSession(s);}
   const d=await(await fetch(R2+'/live/'+s+'/events.json?t='+Date.now())).json();
   const evs=d.events||[];
   if(evs.length>seen.current){queue.current.push(...evs.slice(seen.current));seen.current=evs.length;}
   if(!busy.current){busy.current=true;
    while(queue.current.length&&!dead){await play(queue.current.shift());}
    busy.current=false;}
  }catch{}};
  tick();const iv=setInterval(tick,2000);return()=>{dead=true;clearInterval(iv)};
 },[on,session]);
 return <>
  <button onClick={()=>{seen.current=0;queue.current=[];setOn(o=>!o);}}
   style={{position:'fixed',right:12,bottom:86,zIndex:9998,background:on?'#ff8a50':'#181a1f',color:on?'#1a1206':'#ffb27a',border:'1px solid #ff8a50',borderRadius:999,padding:'8px 14px',fontWeight:800,fontSize:14}}>
   {on?'Muse Live চলছে':'Muse Live দেখো'}</button>
  {on&&<div style={{position:'fixed',left:0,top:0,zIndex:9999,pointerEvents:'none',
    transform:`translate(${pos.x}px,${pos.y}px)`,transition:'transform .95s cubic-bezier(.4,.05,.2,1)'}}>
   {ripple>0&&<span key={ripple} style={{position:'absolute',left:-22,top:-22,width:44,height:44,borderRadius:'50%',border:'3px solid #ff8a50',animation:'atlasRipple .6s ease-out forwards'}}/>}
   <svg width="30" height="30" viewBox="0 0 24 24" style={{filter:'drop-shadow(0 2px 6px rgba(0,0,0,.7))'}}>
    <path d="M4 2 L20 12 L12.5 13.5 L16 21 L13 22.5 L9.5 15 L5.5 19 Z" fill="#fff" stroke="#ff8a50" strokeWidth="1.6"/></svg>
   {label&&<div style={{position:'absolute',left:26,top:18,background:'#ff8a50',color:'#1a1206',fontWeight:800,fontSize:14,borderRadius:10,padding:'5px 11px',whiteSpace:'nowrap',maxWidth:'70vw',overflow:'hidden',textOverflow:'ellipsis'}}>{label}</div>}
   <style>{`@keyframes atlasRipple{from{transform:scale(.3);opacity:1}to{transform:scale(1.6);opacity:0}}`}</style>
  </div>}
 </>;
}
