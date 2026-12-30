import {useEffect,useRef,useState} from 'react';
import {analyzeMediaFile,formatDurationReadout,type PauseMode,type KeepSegment} from './silence';
import {generateSrt,type CaptionCue} from './captions';
import {planScenes,summarizeScenes} from './scenes';
import {playSfx,scheduleSfx,type SfxKind} from './sfx';
import {music} from './music';
import {AUTO_STYLES,getAutoStyle} from './styles';
import {buildFfmpegMp4Command} from './exporter';
import {autosaveProject} from './projectStore';
import {alignTranscript,cuesFromWords,decodeMono16k,vadSegments,whisperWords} from './speechSync';
import AutoPreview from './AutoPreview';
const SAMPLE='মাত্র ২ মার্কের জন্য সবাই ভুল করে। প্রথমে প্রশ্ন পড়ো, তারপর অপশন দেখো, শেষে উত্তর দাও। এতে ৯০ শতাংশ ভুল কমে যাবে।';
export default function AutoEditPanel({onAdd,onVideo,onCues,onDuration,initialFile,onApplyCuts,onExport}:{onAdd:(t:string)=>void;onVideo:(u:string)=>void;onCues?:(c:CaptionCue[])=>void;onDuration?:(d:number)=>void;initialFile?:File|null;onApplyCuts?:(segments:KeepSegment[],file:File)=>boolean;onExport?:()=>void}){
 const [file,setFile]=useState<File|null>(null);const [url,setUrl]=useState('');const [script,setScript]=useState('');
 const [mode,setMode]=useState<PauseMode>('short');const [style,setStyle]=useState('reel');const [busy,setBusy]=useState(false);
 const [log,setLog]=useState<string[]>([]);const [scenes,setScenes]=useState<any[]>([]);const [cues,setCuesState]=useState<CaptionCue[]>([]);
 const [dur,setDur]=useState(36);const [lang,setLang]=useState<'bn'|'en'>('bn'); const [exporting,setExporting]=useState(false);
 const [cutPlan,setCutPlan]=useState<KeepSegment[]>([]);
 const [phoneSub,setPhoneSub]=useState(false); // default OFF: model download hobe na, subtitle Muse bosabe
 const vid=useRef<HTMLVideoElement>(null);const ranFor=useRef<File|null>(null);
 useEffect(()=>()=>{if(url)URL.revokeObjectURL(url)},[url]);
 const addLog=(s:string)=>setLog(l=>l.includes(s)?l:[...l,s].slice(-8));
 useEffect(()=>{const stop=()=>{try{music.stop()}catch{};vid.current?.pause()};window.addEventListener('atlas-pause-all',stop);return()=>window.removeEventListener('atlas-pause-all',stop)},[]);
 const setCues=(c:CaptionCue[])=>{setCuesState(c);onCues?.(c)};

 async function run(f?:File){
  setBusy(true);setLog([]);setCutPlan([]);
  try{
   let d=36;let cueList:CaptionCue[]=[];let spoken=script.trim();
   if(f){
    addLog('ভিডিও আপলোড হয়েছে — অটো এডিট চলছে');
    const {samples,duration}=await decodeMono16k(f);
    d=duration;onDuration?.(duration);
    const segs=vadSegments(samples);
    const speechSec=segs.reduce((a,s)=>a+(s.end-s.start),0);
    addLog(`কথা ধরা পড়েছে: ${segs.length} অংশ, ${speechSec.toFixed(1)}s / ${duration.toFixed(1)}s`);
    const a=await analyzeMediaFile(f,{mode}).catch(()=>null);
    if(a){addLog('Silence cut: '+formatDurationReadout(a));if(a.cuts.length)setCutPlan(a.segments)}
    if(spoken){
     // User typed the words: align them onto the real speech segments.
     cueList=cuesFromWords(alignTranscript(spoken,segs,duration));
     addLog(`Subtitle: ${cueList.length} cue — আপনার লেখা কথার সময়ে বসানো`);
    }else if(!phoneSub){
     // Default: model download OFF. Silence/style/music/SFX/layout auto,
     // subtitle Muse nije bosiye dibe.
     cueList=[];
     addLog('Subtitle Muse নিজে বসিয়ে দেবে — model download হবে না');
    }else{
     // Explicit opt-in only: transcribe on phone (250MB model download).
     addLog('Subtitle তৈরি হচ্ছে…');
     let words:any=null;
     for(let attempt=0;attempt<2&&!words;attempt++){
      try{ words=await whisperWords(samples,lang,undefined,true); }
      catch(e:any){ if(attempt===0) addLog('আবার চেষ্টা করছি…'); }
     }
     if(words){
      spoken=words.map((w:any)=>w.word).join(' ');setScript(spoken);
      cueList=cuesFromWords(words);
      addLog(`Subtitle তৈরি: ${cueList.length} অংশ — ভিডিওর কথা থেকেই, সময় মিলিয়ে বসানো`);
     }else{
      cueList=[];
      addLog('এই ভিডিওর subtitle এখানে clear হয়নি — ভিডিওটা Muse-কে দিলে Muse নিজে বাংলা subtitle বসিয়ে edit করে দেবে। আপনাকে কিছু paste করতে হবে না।');
     }
    }
   }else{
    spoken=spoken||SAMPLE;
    const {captionsFromTranscript}=await import('./captions');
    const cap=captionsFromTranscript(spoken,d);cueList=(cap as any).cues||cap;
    addLog('Sample mode — video dile real কথার timing hobe');
   }
   setDur(d);setCues(cueList);
   const sc=planScenes(spoken||SAMPLE,{totalDuration:d} as any);setScenes(sc);
   addLog('Scene: '+summarizeScenes(sc as any));
   const kinds:SfxKind[]=['pop','whoosh','ding','tick'];
   addLog('SFX (70) + music duck 25 ready — play chaplei bajbe, pause-e sob bondho');
   await autosaveProject({title:f?.name||'Auto Reel',data:{script:spoken,style,mode,scenes:sc,cues:cueList}} as any);
   addLog('Autosave done · Style: '+getAutoStyle(style as any).name+' · Preview-te play kore dekho');
   if(!onApplyCuts)onAdd('Auto edit: '+sc.length+' scenes');
  }catch(e:any){addLog('Error: '+(e?.message||e))}
  setBusy(false);
 }

 // Home theke video ele ekhane auto run.
 useEffect(()=>{
  if(initialFile&&ranFor.current!==initialFile){
   ranFor.current=initialFile;setFile(initialFile);window.dispatchEvent(new CustomEvent('atlas-video-file',{detail:{file:initialFile}}));
   const u=URL.createObjectURL(initialFile);setUrl(u);
   const key='atlas-auto-ran:'+initialFile.name+':'+initialFile.size;
   if(!sessionStorage.getItem(key)){sessionStorage.setItem(key,'1');run(initialFile)}
   else addLog('Agei auto edit hoyeche — subtitle preview-te ache, abar chaile button chapun');
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[initialFile]);


 /** Real output: draw the actual video + burned subtitle to canvas, record WebM with audio. */
 async function exportWebm(){
  const v=vid.current;if(!v||!url){addLog('Age video upload korun');return}
  setExporting(true);
  try{
   const canvas=document.createElement('canvas');canvas.width=720;canvas.height=1280;
   const ctx=canvas.getContext('2d')!;
   const stream=(canvas as any).captureStream(30) as MediaStream;
   try{const vs=(v as any).captureStream?.()||(v as any).mozCaptureStream?.();vs?.getAudioTracks().forEach((t:MediaStreamTrack)=>stream.addTrack(t))}catch{}
   const rec=new MediaRecorder(stream,{mimeType:MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')?'video/webm;codecs=vp9,opus':'video/webm',videoBitsPerSecond:6_000_000});
   const chunks:Blob[]=[];rec.ondataavailable=e=>e.data.size&&chunks.push(e.data);
   const done=new Promise<void>(res=>{rec.onstop=()=>res()});
   v.currentTime=0;await v.play();rec.start(250);
   addLog('Output তৈরি হচ্ছে — ভিডিওটা play হচ্ছে, শেষ হলে download হবে');
   const draw=()=>{
    if(v.ended||v.paused){rec.stop();return}
    const t=v.currentTime;
    // cover-fit the real frame
    const scale=Math.max(720/v.videoWidth,1280/v.videoHeight);
    const w=v.videoWidth*scale,h=v.videoHeight*scale;
    ctx.fillStyle='#000';ctx.fillRect(0,0,720,1280);
    ctx.drawImage(v,(720-w)/2,(1280-h)/2,w,h);
    const grad=ctx.createLinearGradient(0,1280*0.55,0,1280);
    grad.addColorStop(0,'rgba(0,0,0,0)');grad.addColorStop(1,'rgba(0,0,0,0.72)');
    ctx.fillStyle=grad;ctx.fillRect(0,1280*0.55,720,1280*0.45);
    const cue=cues.find(c=>t>=c.start&&t<c.end+0.08);
    if(cue){
     ctx.font='800 44px "Hind Siliguri",sans-serif';ctx.textAlign='center';
     const words=cue.words;const widths=words.map(wd=>ctx.measureText(wd.word).width+14);
     const total=widths.reduce((a,b)=>a+b,0);let x=360-total/2;
     words.forEach((wd,i)=>{
      ctx.fillStyle=t>=wd.start&&t<wd.end?'#FF8A50':t>=wd.end?'#fff':'rgba(255,255,255,0.45)';
      ctx.shadowColor='rgba(0,0,0,0.85)';ctx.shadowBlur=10;
      ctx.fillText(wd.word,x+widths[i]/2,1280*0.84);x+=widths[i];
     });
    }
    ctx.shadowBlur=0;ctx.fillStyle='rgba(255,255,255,0.25)';ctx.fillRect(0,1274,720,6);
    ctx.fillStyle='#FF8A50';ctx.fillRect(0,1274,720*Math.min(1,t/(v.duration||1)),6);
    requestAnimationFrame(draw);
   };
   draw();await done;
   const blob=new Blob(chunks,{type:'video/webm'});
   const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='atlas-reel.webm';a.click();
   addLog(`Output download: atlas-reel.webm (${(blob.size/1048576).toFixed(1)} MB) — subtitle video-r sathe burn kora`);
  }catch(e:any){addLog('Export error: '+(e?.message||e))}
  setExporting(false);
 }

 return <div className="space-y-3">
  <div className="card p-4 space-y-3">
   <h3 className="font-bold text-lg">অটো এডিট — ভিডিও দিন, বাকিটা অটো</h3>
   <p className="text-sm muted">{file?file.name:'ভিডিও দেওয়া হয়নি — Home থেকে ভিডিও দিন, বাকিটা অটো হবে'}</p>
   <div className="flex gap-2">
    <button onClick={()=>setLang('bn')} className={lang==='bn'?'btn':'btn2'}>বাংলা কথা</button>
    <button onClick={()=>setLang('en')} className={lang==='en'?'btn':'btn2'}>English</button>
   </div>
   <textarea value={script} onChange={e=>setScript(e.target.value)} rows={3} className="field w-full" placeholder="কথা লিখলে আপনার লেখাই কথার সময়ে বসবে। না লিখলে subtitle Muse নিজে বসিয়ে দেবে।"/>
   <div className="flex flex-wrap gap-2">
    {(['short','all','none'] as PauseMode[]).map(m=><button key={m} onClick={()=>setMode(m)} className={mode===m?'btn':'btn2'}>Pause: {m}</button>)}
    {AUTO_STYLES.map((s:any)=><button key={s.id} onClick={()=>setStyle(s.id)} className={style===s.id?'btn':'btn2'}>{s.name}</button>)}
   </div>
   <details className="text-sm"><summary className="cursor-pointer muted">Advanced</summary>
    <label className="flex items-center gap-2 mt-2 cursor-pointer"><input type="checkbox" checked={phoneSub} onChange={e=>setPhoneSub(e.target.checked)}/> Phone-e subtitle (250MB download)</label>
    <p className="muted text-[11px] mt-1">Default off — subtitle Muse নিজে বসিয়ে দেবে, model download হবে না।</p>
   </details>
   <button disabled={busy} onClick={()=>run(file||undefined)} className="btn w-full min-h-[52px] text-base">{busy?'অটো এডিট চলছে…':'অটো এডিট শুরু করুন'}</button>
   {onApplyCuts&&cutPlan.length>0&&file&&<button className="btn2 w-full" onClick={()=>{if(onApplyCuts(cutPlan,file)){setCutPlan([]);addLog('Silence cuts applied to timeline — Undo available')}else addLog('Silence cuts need one complete, unretimed timeline clip')}}>Apply silence cuts to timeline</button>}
   <button disabled={exporting||!url} onClick={onExport??exportWebm} className="btn w-full min-h-[52px] text-base">{exporting?'Output তৈরি হচ্ছে…':'Output download'}</button>
   <div className="flex gap-2 flex-wrap">
    <button className="btn2" onClick={()=>playSfx('pop')}>SFX test</button>
    <button className="btn2" onClick={()=>{navigator.clipboard?.writeText(generateSrt(cues as any));addLog('SRT copied')}}>SRT copy</button>
    <button className="btn2" onClick={()=>{navigator.clipboard?.writeText(buildFfmpegMp4Command({input:'atlas-reel.webm',output:'atlas-reel.mp4'} as any));addLog('MP4 ffmpeg command copied')}}>MP4 command</button>
   </div>
   {log.map((l,i)=><p key={i} className="text-sm">✓ {l}</p>)}
   <p className="muted text-[11px]">Silence analysis ও scene plan তৈরি হবে। Apply silence cuts দিয়ে timeline-এ বসান। Subtitle Muse নিজে বসিয়ে দেবে — model download হবে না।</p>
  </div>
  {url&&<video ref={vid} src={url} controls playsInline className="w-full rounded-xl max-h-[420px]"/>}
  {cues.length>0&&<div className="card p-3 text-sm space-y-1"><b>Subtitle timing ({cues.length} cue)</b>
   {cues.slice(0,30).map(c=><p key={c.id} className="cursor-pointer" onClick={()=>{if(vid.current){vid.current.currentTime=c.start;void vid.current.play()}}}><span className="muted">{c.start.toFixed(2)}–{c.end.toFixed(2)}s</span> {c.text}</p>)}
  </div>}
  {scenes.length>0&&<AutoPreview scenes={scenes.map((s:any)=>({start:s.start,end:s.end,headline:s.text||s.title,hero:s.hero,accent:'#FF8A50'}))} captions={cues.map((c:any)=>({start:c.start,end:c.end,text:c.text,words:c.words}))}/>}
  {scenes.map((s:any,i:number)=><div key={i} className="card p-3 text-sm"><b>{i+1}. {s.kind}</b> {(s.start??0).toFixed(1)}s — {s.text}</div>)}
 </div>
}
