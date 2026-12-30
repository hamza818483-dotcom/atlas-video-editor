import {useEffect,useRef,useState} from 'react';
/* Muse live cursor INSIDE the editor — param-only, NO button anywhere.
   Activates only on ?live=SESSION (or #live=SESSION, matching App.tsx).
   Polls R2 live events, glides click-to-click on the real UI and performs
   REAL clicks: BottomNav group button -> sheet option button (el.click()),
   falling back to onTab only when no visible button exists. Ripple + step
   label show at the actual click point.
   Join-late / refresh safety: seen-count persists in sessionStorage per
   session; a first load with backlog jumps to the LAST event only (no
   minutes-long replay, no duplicate clips on refresh). Backlog >3 while
   playing also collapses to the latest event so lag stays bounded.
   Live clips get a stable id (live-SESSION-EVENT) and, unless the event
   seeks or sets keepStart, no start — App.addClip then lands them at the
   playhead, so a pause-time add is visible immediately (not at t=0). */
const R2='https://pub-b4694b65380f466b92b1406ed375dc7b.r2.dev';
/* BottomNav option labels (bn) per tab + which bottom group holds it.
   Exact-match first, then shortest containing label — so সাউন্ড (Audio)
   never matches সাউন্ড ইফেক্ট (Sfx) by substring ordering. */
const TAB_BN:Record<string,string>={Media:'ভিডিও যোগ করুন',Subtitle:'সাবটাইটেল',Text:'বড় লেখা',Stock:'স্টক ভিডিও',Graphics:'কার্ড ও আইকন',Audio:'সাউন্ড ও মিউজিক',Sfx:'সাউন্ড ইফেক্ট',Music2:'মিউজিক লাইব্রেরি',Presets:'তৈরি স্টাইল',Silence:'নীরবতা কাট',Beat:'বিট',Export:'ভিডিও ডাউনলোড',CutMaster:'অটো এডিট',Layouts:'লেআউট',Transitions:'ট্রানজিশন',Effects:'ইফেক্ট',Canvas:'ক্যানভাস',Progress:'প্রগ্রেস বার',StudioPro:'স্টুডিও প্রো',Fine:'নিখুঁত সেটিং',Systems:'সিস্টেম',Skills:'স্কিল',MotionPilot:'মোশন টুল',Pro:'প্রো টুল',Thumbnail:'থাম্বনেইল',Tools:'সব টুল'};
const TAB_GROUP:Record<string,string>={Media:'ভিডিও',CutMaster:'ভিডিও',Stock:'ভিডিও',Layouts:'ভিডিও',Transitions:'ভিডিও',Effects:'ভিডিও',Canvas:'ভিডিও',Progress:'ভিডিও',StudioPro:'ভিডিও',Subtitle:'লেখা',Text:'লেখা',Graphics:'লেখা',Fine:'লেখা',Presets:'স্টাইল',Systems:'স্টাইল',Skills:'স্টাইল',MotionPilot:'স্টাইল',Pro:'স্টাইল',Audio:'স্টাইল',Sfx:'স্টাইল',Music2:'স্টাইল',Silence:'স্টাইল',Beat:'স্টাইল',Export:'ডাউনলোড',Thumbnail:'ডাউনলোড',Tools:'ডাউনলোড'};
const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));
const visible=(el:HTMLElement)=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&el.offsetParent!==null;};
function findButton(label:string,root:ParentNode=document):HTMLElement|null{
 const btns=([...root.querySelectorAll('button')] as HTMLElement[]).filter(visible);
 const text=(b:HTMLElement)=>(b.getAttribute('aria-label')||b.textContent||'').trim();
 return btns.find(b=>text(b)===label)
     || btns.filter(b=>text(b).includes(label)).sort((a,b)=>text(a).length-text(b).length)[0]
     || null;
}
export default function LiveCursor({onTab,onAddClip,onSubtitle,onSeek}:{onTab:(t:any)=>void;onAddClip:(c:any)=>void;onSubtitle:(t:string)=>void;onSeek:(t:number)=>void}){
 const [session]=useState(()=>{const s=new URLSearchParams(location.search).get('live')
   ||new URLSearchParams(location.hash.replace(/^#/,'')).get('live')||'';
   return /^[A-Za-z0-9._-]+$/.test(s)?s:'';});
 const [pos,setPos]=useState({x:innerWidth/2,y:innerHeight/2});
 const [label,setLabel]=useState('');const [ripple,setRipple]=useState(0);
 const seen=useRef(0);const busy=useRef(false);const queue=useRef<any[]>([]);
 const cb=useRef({onTab,onAddClip,onSubtitle,onSeek});cb.current={onTab,onAddClip,onSubtitle,onSeek};

 async function glideClick(el:HTMLElement,ev:any):Promise<void>{
  /* Scroll only when fully off-screen, nearest edge — never centre-scroll
     the compare/preview off the top on mobile. */
  const r0=el.getBoundingClientRect();
  if(r0.bottom<0||r0.top>innerHeight){el.scrollIntoView({behavior:'smooth',block:'nearest'});await sleep(300);}
  const r=el.getBoundingClientRect();
  const x=r.left+r.width*(ev?.cursor?.fx??0.5),y=r.top+r.height*(ev?.cursor?.fy??0.5);
  setPos({x,y});await sleep(600);            // glide click-to-click
  setRipple(Date.now());await sleep(200);   // ripple at the click point
  el.click();                                // REAL click on the real UI
 }
 async function clickTab(tab:string,ev:any):Promise<boolean>{
  const bn=TAB_BN[tab];if(!bn)return false;
  const sheet=document.querySelector('.nav-sheet');
  let btn=sheet?findButton(bn,sheet):null;   // sheet options only — panel buttons must not match
  if(!btn&&TAB_GROUP[tab]){                 // open the bottom sheet first
   const nav=document.querySelector('.bottom-nav');
   const group=nav?findButton(TAB_GROUP[tab],nav):null;
   if(group&&group.getAttribute('aria-expanded')!=='true'){await glideClick(group,ev);await sleep(350);}
   const sheet2=document.querySelector('.nav-sheet');
   btn=sheet2?findButton(bn,sheet2):null;
  }
  if(!btn)return false;
  await glideClick(btn,ev);await sleep(300);
  return true;
 }
 async function play(ev:any){
  const a=ev.action||{};
  setLabel(String(ev.step||'')+(ev.tool?' · '+ev.tool:''));
  let tabClicked=false;
  if(a.tab)tabClicked=await clickTab(a.tab,ev);
  if(a.tab&&!tabClicked){                   // no visible button: direct switch
   const zone=document.querySelector(`[data-live-target="${ev?.cursor?.zone||'preview'}"]`) as HTMLElement|null
     ||document.querySelector('[data-live-target="preview"]') as HTMLElement|null;
   if(zone){const r=zone.getBoundingClientRect();
    setPos({x:r.left+r.width*(ev?.cursor?.fx??0.5),y:r.top+r.height*(ev?.cursor?.fy??0.5)});
    await sleep(600);setRipple(Date.now());await sleep(200);}
   cb.current.onTab(a.tab);await sleep(300);
  }
  /* Optional explicit panel-item click (stock/card/SFX row): only when the
     event names it; a real item click replaces the synthetic clip add. */
  const itemLabel=a.itemLabel||ev?.cursor?.itemLabel;
  let itemClicked=false;
  if(itemLabel){const panel=document.getElementById('editor-panel');
   const btn=panel?findButton(String(itemLabel),panel):null;
   if(btn){await glideClick(btn,ev);itemClicked=true;await sleep(250);}}
  if(a.clip&&!itemClicked){
   const clip={...a.clip,id:a.clip.id||`live-${session}-${ev.id??ev._idx}`};
   if(typeof a.seek!=='number'&&!a.keepStart)delete clip.start; // playhead landing
   cb.current.onAddClip(clip);
  }
  if(a.subtitleText)cb.current.onSubtitle(a.subtitleText);
  if(typeof a.seek==='number')cb.current.onSeek(a.seek);
  await sleep(250);
 }
 useEffect(()=>{if(!session)return;let dead=false;let fetching=false;let firstTick=true;
  const seenKey='atlas-live-seen-'+session;
  seen.current=Number(sessionStorage.getItem(seenKey)||0)||0;
  const persist=()=>{try{sessionStorage.setItem(seenKey,String(seen.current));}catch{}};
  const tick=async()=>{if(fetching)return;fetching=true;try{
   const d=await(await fetch(`${R2}/live/${encodeURIComponent(session)}/events.json?t=${Date.now()}`)).json();
   const evs:any[]=Array.isArray(d.events)?d.events:[];
   if(evs.length<seen.current)seen.current=0;          // session restarted
   if(evs.length>seen.current){
    let fresh=evs.slice(seen.current).map((e,i)=>({...e,_idx:seen.current+i}));
    seen.current=evs.length;persist();
    /* Join-late: first load skips history except the last event; later
       big backlogs collapse to latest so lag stays bounded. */
    if((firstTick&&fresh.length>1)||fresh.length>3
       ||(queue.current.length>0&&queue.current.length+fresh.length>3))
      fresh=fresh.slice(-1);
    firstTick=false;
    queue.current.push(...fresh);
   }
   if(!busy.current){busy.current=true;
    while(queue.current.length&&!dead){
     if(queue.current.length>3)queue.current=queue.current.slice(-1);
     await play(queue.current.shift());
    }
    busy.current=false;}
  }catch{}finally{fetching=false;}};
  tick();const iv=setInterval(tick,1500);return()=>{dead=true;clearInterval(iv)};
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[session]);
 if(!session)return null;   // no ?live=SESSION -> renders nothing, no button
 const flip=pos.x>innerWidth-240;
 return <div aria-hidden="true" style={{position:'fixed',left:0,top:0,zIndex:9999,pointerEvents:'none',
    transform:`translate(${pos.x}px,${pos.y}px)`,transition:'transform .6s cubic-bezier(.4,.05,.2,1)'}}>
   {ripple>0&&<span key={ripple} style={{position:'absolute',left:-22,top:-22,width:44,height:44,borderRadius:'50%',border:'3px solid #ff8a50',animation:'atlasRipple .6s ease-out forwards'}}/>}
   <svg width="30" height="30" viewBox="0 0 24 24" style={{filter:'drop-shadow(0 2px 6px rgba(0,0,0,.7))'}}>
    <path d="M4 2 L20 12 L12.5 13.5 L16 21 L13 22.5 L9.5 15 L5.5 19 Z" fill="#fff" stroke="#ff8a50" strokeWidth="1.6"/></svg>
   {label&&<div style={{position:'absolute',...(flip?{right:26}:{left:26}),top:18,background:'#ff8a50',color:'#1a1206',fontWeight:800,fontSize:14,borderRadius:10,padding:'5px 11px',whiteSpace:'nowrap',maxWidth:'70vw',overflow:'hidden',textOverflow:'ellipsis'}}>{label}</div>}
   <style>{`@keyframes atlasRipple{from{transform:scale(.3);opacity:1}to{transform:scale(1.6);opacity:0}}`}</style>
  </div>;
}
