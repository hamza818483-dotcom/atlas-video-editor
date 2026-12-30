import {useRef,useState} from 'react';
import {analyzeMediaFile,formatDurationReadout,type PauseMode} from './silence';
import {captionsFromTranscript,generateSrt} from './captions';
import {planScenes,summarizeScenes} from './scenes';
import {playSfx,scheduleSfx,type SfxKind} from './sfx';
import {music} from './music';
import {AUTO_STYLES,getAutoStyle} from './styles';
import {buildFfmpegMp4Command} from './exporter';
import {autosaveProject} from './projectStore';
import AutoPreview from './AutoPreview';
const SAMPLE='মাত্র ২ মার্কের জন্য সবাই ভুল করে। প্রথমে প্রশ্ন পড়ো, তারপর অপশন দেখো, শেষে উত্তর দাও। এতে ৯০ শতাংশ ভুল কমে যাবে।';
export default function AutoEditPanel({onAdd,onVideo}:{onAdd:(t:string)=>void;onVideo:(u:string)=>void}){
 const [file,setFile]=useState<File|null>(null);const [url,setUrl]=useState('');const [script,setScript]=useState(SAMPLE);
 const [mode,setMode]=useState<PauseMode>('short');const [style,setStyle]=useState('reel');const [busy,setBusy]=useState(false);
 const [log,setLog]=useState<string[]>([]);const [scenes,setScenes]=useState<any[]>([]);const [cues,setCues]=useState<any[]>([]);
 const [dur,setDur]=useState(36);const vid=useRef<HTMLVideoElement>(null);
 const addLog=(s:string)=>setLog(l=>[...l,s]);
 async function run(f?:File){
  setBusy(true);setLog([]);
  try{
   let d=36;
   if(f){addLog('ভিডিও আপলোড হয়েছে');const a=await analyzeMediaFile(f,{mode});d=a.outputDuration||a.duration||36;addLog('Silence cut: '+formatDurationReadout(a));}
   else addLog('Sample mode — video dile real silence analysis hobe');
   setDur(d);
   const cap=captionsFromTranscript(script,d);const cueList=(cap as any).cues||cap;setCues(cueList);
   addLog(`Caption: ${cueList.length} cue, word timing ready`);
   const sc=planScenes(script,{totalDuration:d} as any);setScenes(sc);
   addLog('Scene: '+summarizeScenes(sc as any));
   const kinds:SfxKind[]=['pop','whoosh','ding','tick'];
   scheduleSfx(sc.map((s:any,i:number)=>({kind:kinds[i%4],at:s.start??i*3})) as any);
   addLog('SFX scheduled (70), music duck 25');
   music.setVolume(25);try{music.play()}catch{}
   await autosaveProject({title:f?.name||'Auto Reel',data:{script,style,mode,scenes:sc}} as any);
   addLog('Autosave done · Style: '+getAutoStyle(style as any).name);
   onAdd('Auto edit: '+sc.length+' scenes');
  }catch(e:any){addLog('Error: '+(e?.message||e))}
  setBusy(false);
 }
 return <div className="space-y-3">
  <div className="card p-4 space-y-3">
   <h3 className="font-bold text-lg">অটো এডিট — ভিডিও দিন, বাকিটা অটো</h3>
   <label className="block border-2 border-dashed rounded-xl p-6 text-center cursor-pointer">
    <span className="font-semibold">{file?file.name:'ভিডিও আপলোড / গ্যালারি থেকে বেছে নিন'}</span>
    <input type="file" accept="video/*,audio/*" className="hidden" onChange={e=>{const f=e.target.files?.[0];if(f){setFile(f);const u=URL.createObjectURL(f);setUrl(u);onVideo(u);run(f)}}}/>
   </label>
   <textarea value={script} onChange={e=>setScript(e.target.value)} rows={3} className="field w-full" placeholder="কথা / transcript লিখুন বা paste করুন"/>
   <div className="flex flex-wrap gap-2">
    {(['short','all','none'] as PauseMode[]).map(m=><button key={m} onClick={()=>setMode(m)} className={mode===m?'btn':'btn2'}>Pause: {m}</button>)}
    {AUTO_STYLES.map((s:any)=><button key={s.id} onClick={()=>setStyle(s.id)} className={style===s.id?'btn':'btn2'}>{s.name}</button>)}
   </div>
   <button disabled={busy} onClick={()=>run(file||undefined)} className="btn w-full min-h-[52px] text-base">{busy?'অটো এডিট চলছে…':'অটো এডিট শুরু করুন'}</button>
   <div className="flex gap-2 flex-wrap">
    <button className="btn2" onClick={()=>playSfx('pop')}>SFX test</button>
    <button className="btn2" onClick={()=>{navigator.clipboard?.writeText(generateSrt(cues as any));addLog('SRT copied')}}>SRT copy</button>
    <button className="btn2" onClick={()=>{navigator.clipboard?.writeText(buildFfmpegMp4Command({input:'reel.webm',output:'reel.mp4'} as any));addLog('MP4 ffmpeg command copied — browser export WebM, MP4 command diye')}}>MP4 command</button>
   </div>
   {log.map((l,i)=><p key={i} className="text-sm">✓ {l}</p>)}
   <p className="muted text-[11px]">Honest: browser-e silence/caption/scene/SFX real; transcript paste/AI JSON lagbe file theke auto speech na hole. Export WebM + MP4 ffmpeg command.</p>
  </div>
  {url&&<video ref={vid} src={url} controls className="w-full rounded-xl max-h-[420px]"/>}
  {scenes.length>0&&<AutoPreview scenes={scenes.map((s:any)=>({start:s.start,end:s.end,headline:s.text||s.title,hero:s.hero,accent:'#FF8A50'}))} captions={cues.map((c:any)=>({start:c.start,end:c.end,text:c.text,words:c.words}))}/>}
  {scenes.map((s:any,i:number)=><div key={i} className="card p-3 text-sm"><b>{i+1}. {s.kind}</b> {(s.start??0).toFixed(1)}s — {s.text}</div>)}
 </div>
}
