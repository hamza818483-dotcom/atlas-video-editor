import {useEffect,useRef,useState} from 'react';
import {recordingToWav} from '../lib/voiceover';
type Anchor={time:number;epoch:number};
type Job={stream?:MediaStream;recorder?:MediaRecorder;cancelled:boolean;timer?:number;started?:number;anchor:Anchor;chunks:Blob[]};
const limit=120;
export function VoiceoverPanel({getAnchor,onInsert,available}:{getAnchor:()=>Anchor;onInsert:(file:File,anchor:Anchor)=>Promise<void>;available:boolean}){
 const jobRef=useRef<Job|null>(null),[phase,setPhase]=useState<'idle'|'requesting'|'recording'|'processing'|'ready'|'inserting'>('idle'),[elapsed,setElapsed]=useState(0),[message,setMessage]=useState('');
 const [ready,setReady]=useState<{file:File;anchor:Anchor}|null>(null);
 const cleanup=(job:Job)=>{window.clearInterval(job.timer);job.stream?.getTracks().forEach(t=>t.stop())};
 const cancel=()=>{const job=jobRef.current;if(job){job.cancelled=true;if(job.recorder&&job.recorder.state!=='inactive')job.recorder.stop();cleanup(job);jobRef.current=null}setPhase('idle');setReady(null);setMessage('Recording discarded')};
 useEffect(()=>()=>{const job=jobRef.current;if(job){job.cancelled=true;if(job.recorder&&job.recorder.state!=='inactive')job.recorder.stop();cleanup(job)}jobRef.current=null},[]);
 const start=async()=>{
  if(phase!=='idle'||!available)return;
  const job:Job={cancelled:false,anchor:getAnchor(),chunks:[]};jobRef.current=job;setPhase('requesting');setElapsed(0);setMessage('');
  try{
   const stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true},video:false});
   job.stream=stream;if(job.cancelled||jobRef.current!==job){cleanup(job);return}
   const mime=['audio/webm;codecs=opus','audio/mp4','audio/webm'].find(m=>MediaRecorder.isTypeSupported(m));
   const recorder=new MediaRecorder(stream,mime?{mimeType:mime}:{});
   job.recorder=recorder;
   recorder.ondataavailable=e=>{if(e.data.size)job.chunks.push(e.data)};
   recorder.onerror=()=>{if(job.cancelled)return;job.cancelled=true;cleanup(job);if(recorder.state!=='inactive')recorder.stop();jobRef.current=null;setPhase('idle');setMessage('Microphone recording failed')};
   recorder.onstop=async()=>{cleanup(job);if(job.cancelled||jobRef.current!==job)return;
    setPhase('processing');try{const file=await recordingToWav(new Blob(job.chunks,{type:recorder.mimeType}));if(job.cancelled||jobRef.current!==job)return;setReady({file,anchor:job.anchor});setPhase('ready');setMessage('Ready to insert on the audio track')}
    catch(e){if(!job.cancelled){setPhase('idle');setMessage('Recording decode failed: '+String(e))}}
    finally{if(jobRef.current===job)jobRef.current=null}
   };
   recorder.start(250);job.started=performance.now();setPhase('recording');
   job.timer=window.setInterval(()=>{const seconds=(performance.now()-job.started!)/1000;setElapsed(seconds);if(seconds>=limit&&recorder.state==='recording')recorder.stop()},100);
  }catch(e){cleanup(job);if(!job.cancelled){jobRef.current=null;setPhase('idle');setMessage('Microphone unavailable: '+String(e))}}
 };
 const insert=async()=>{if(!ready||!available||phase!=='ready')return;setPhase('inserting');try{await onInsert(ready.file,ready.anchor);setReady(null);setPhase('idle');setMessage('Voiceover added at '+ready.anchor.time.toFixed(2)+'s')}catch(e){setPhase('ready');setMessage(String(e))}};
 if(typeof MediaRecorder==='undefined'||!navigator.mediaDevices?.getUserMedia||typeof AudioContext==='undefined')return <p className="card p-3 text-xs">Microphone recording requires a secure context and a supported browser.</p>;
 return <section className="card space-y-2 p-3" aria-label="Voiceover recorder">
  <h3 className="label">Record voiceover</h3><p className="muted text-xs">Records locally at the current playhead. Timeline is paused while recording. Maximum 2 minutes per take.</p>
  {!available&&<p className="text-xs text-amber-400">Unlock an audio track to insert a take.</p>}
  {phase==='recording'&&<p className="font-mono text-sm text-red-400" role="status">Recording {elapsed.toFixed(1)}s / {limit}s</p>}
  {phase==='requesting'&&<p role="status" className="text-xs">Waiting for microphone permission…</p>}
  {phase==='processing'&&<p role="status" className="text-xs">Preparing local WAV…</p>}
  <div className="flex flex-wrap gap-2">
   {phase==='idle'&&<button className="btn2" type="button" disabled={!available} onClick={()=>void start()}>Record voiceover</button>}
   {phase==='recording'&&<button className="btn" type="button" onClick={()=>{if(jobRef.current?.recorder?.state==='recording')jobRef.current.recorder.stop()}}>Stop recording</button>}
   {phase==='ready'&&<button className="btn" type="button" disabled={!available} onClick={()=>void insert()}>Insert voiceover</button>}
   {phase!=='idle'&&phase!=='inserting'&&<button className="btn2" type="button" onClick={cancel}>Discard take</button>}
  </div>
  {message&&<p role="status" className="text-xs">{message}</p>}
 </section>
}
