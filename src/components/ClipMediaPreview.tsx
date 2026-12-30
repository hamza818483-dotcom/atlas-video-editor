import {memo,useEffect,useState} from 'react';
import type {Clip} from '../types';
import {kindOf,sourceTime} from '../lib/composition';

type Wave={duration:number;peaks:number[]};
type Data=string|Wave|null;
// One decoder at a time. Cache only tiny previews, never decoded media.
const cache=new Map<string,Promise<Data>>();
let queue=Promise.resolve();
function cached(key:string,load:()=>Promise<Data>){
 const existing=cache.get(key);if(existing)return existing;
 const result=queue.then(load).catch(()=>null);queue=result.then(()=>{});
 cache.set(key,result);if(cache.size>120)cache.delete(cache.keys().next().value!);
 return result;
}
function thumbnail(url:string,kind:string,at:number):Promise<Data>{
 return new Promise(resolve=>{
  const el=kind==='image'?new Image():document.createElement('video');
  let finished=false;const done=(result:Data)=>{if(finished)return;finished=true;clearTimeout(timer);el.onerror=null;if(el instanceof HTMLVideoElement){el.onloadeddata=null;el.onseeked=null;el.removeAttribute('src');el.load()}else{el.onload=null;el.removeAttribute('src')}resolve(result)};
  const draw=()=>{try{const canvas=document.createElement('canvas');canvas.width=96;canvas.height=54;canvas.getContext('2d')!.drawImage(el,0,0,96,54);done(canvas.toDataURL('image/jpeg',.6))}catch{done(null)}};
  const timer=setTimeout(()=>done(null),5000);el.onerror=()=>done(null);
  if(el instanceof HTMLVideoElement){el.muted=true;el.playsInline=true;el.preload='auto';el.onloadeddata=()=>{const target=Math.min(Math.max(0,el.duration-.05),at);if(Math.abs(el.currentTime-target)<.02)draw();else el.currentTime=target};el.onseeked=draw}
  else el.onload=draw;
  el.src=url;
 });
}
async function waveform(url:string):Promise<Data>{
 let audio:OfflineAudioContext|undefined;
 try{
  const response=await fetch(url);if(!response.ok)return null;
  const size=Number(response.headers.get('content-length'));if(size>25*1024*1024){await response.body?.cancel();return null}
  const blob=await response.blob();if(blob.size>25*1024*1024)return null;
  // Downsample on decode; avoid retaining full-resolution channels.
  audio=new OfflineAudioContext(1,1,8000);
  const buffer=await audio.decodeAudioData(await blob.arrayBuffer());
  const samples=buffer.getChannelData(0),count=Math.min(1200,Math.max(64,Math.ceil(buffer.duration*24))),peaks:number[]=[];
  for(let i=0;i<count;i++){const a=Math.floor(i*samples.length/count),b=Math.floor((i+1)*samples.length/count);let max=0;for(let j=a;j<b;j++)max=Math.max(max,Math.abs(samples[j]));peaks.push(max)}
  return {duration:buffer.duration,peaks};
 }catch{return null}
}
function ClipMediaPreview({clip}:{clip:Clip}){
 const kind=kindOf(clip),url=clip.src||'',at=kind==='video'?Math.round(sourceTime(clip,clip.start+clip.duration*.25)*2)/2:0;
 const key=kind==='audio'?'wave:'+url:kind+':'+url+':'+at;
 const [data,setData]=useState<{key:string;value:Data}|null>(null);
 useEffect(()=>{if(!url||!url.startsWith('blob:')||(kind==='audio'&&(clip.sourceDuration??clip.duration)>600))return;let dead=false;
  void cached(key,()=>kind==='audio'?waveform(url):thumbnail(url,kind,at)).then(value=>{if(!dead)setData({key,value})});
  return()=>{dead=true};
 },[key,url,kind,at,clip.sourceDuration,clip.duration]);
 const value=data?.key===key?data.value:null;
 if(typeof value==='string')return <img aria-label="Clip thumbnail" alt="" src={value} className="pointer-events-none absolute inset-y-0 left-0 h-full max-w-full object-cover opacity-50"/>;
 if(value){const points=Array.from({length:100},(_,i)=>{const t=sourceTime(clip,clip.start+clip.duration*i/99);const peak=value.peaks[Math.min(value.peaks.length-1,Math.max(0,Math.floor(t/value.duration*value.peaks.length)))]||0;return Math.max(.5,Math.min(23,peak*32))});
  return <svg aria-label="Audio waveform" role="img" viewBox="0 0 200 50" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full opacity-60">{points.map((p,i)=><line key={i} x1={i*2+1} x2={i*2+1} y1={25-p} y2={25+p} stroke="white" strokeWidth="1.2"/>)}</svg>}
 return null;
}
export default memo(ClipMediaPreview);
