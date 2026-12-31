// Page zoom-in bondho (2026-12-30): ctrl+wheel / pinch diye page zoom hobe na,
// editor-er bhitore video frame zoom controls alada bhabe cholbe.
window.addEventListener('wheel',e=>{if(e.ctrlKey)e.preventDefault()},{passive:false});
window.addEventListener('gesturestart',e=>e.preventDefault());
window.addEventListener('gesturechange',e=>e.preventDefault());
// Android desktop-mode viewport user-scalable ignore kore, tai multi-touch
// pinch ekhane atkano — 2 angul hole browser zoom start hobe na.
window.addEventListener('touchstart',e=>{if(e.touches.length>1)e.preventDefault()},{passive:false});
window.addEventListener('touchmove',e=>{if(e.touches.length>1)e.preventDefault()},{passive:false});
window.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&['+','=','-','_'].includes(e.key))e.preventDefault()});
// APK pull-to-refresh (2026-12-31): page top-e ache kina native-ke janao,
// ar video/canvas area theke tanle refresh hobe na (frame drag) — oi rect
// touchstart-e bridge-e pathao. Baki screen jekhan theke tanlei refresh.
type PullBridge={setPageAtTop?:(t:boolean)=>void;setNoPullRect?:(l:number,t:number,r:number,b:number)=>void};
const pullBridge=()=>(window as unknown as {AtlasNative?:PullBridge}).AtlasNative;
const reportTop=()=>{try{pullBridge()?.setPageAtTop?.(window.scrollY<=1)}catch{/* browser */}};
window.addEventListener('scroll',reportTop,{passive:true});reportTop();
window.addEventListener('touchstart',e=>{
  try{
    const el=(e.target as Element|null)?.closest?.('canvas,video');
    const b=pullBridge(); if(!b?.setNoPullRect)return;
    if(el){const r=el.getBoundingClientRect();b.setNoPullRect(r.left,r.top,r.right,r.bottom)}
    else b.setNoPullRect(0,0,0,0);
  }catch{/* browser */}
},{passive:true,capture:true});
import React from 'react';import {createRoot} from 'react-dom/client';import App from './App';import './index.css';createRoot(document.getElementById('root')!).render(<React.StrictMode><App/></React.StrictMode>)
