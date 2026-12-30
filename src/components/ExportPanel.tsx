import {useEffect,useRef,useState} from 'react';
import {TimelineRenderer,type Composition} from '../lib/timelineRenderer';
import {timelineEnd,kindOf,compositionHasSource} from '../lib/composition';

const mimeFor=(format:string)=>{
  const candidates=format==='MP4'?['video/mp4;codecs=avc1.42001f,mp4a.40.2','video/mp4']:['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'];
  return typeof MediaRecorder==='undefined'?'':candidates.find(m=>MediaRecorder.isTypeSupported(m))||'';
};

export default function ExportPanel({projectName,composition,onStart}:{projectName:string;composition:Composition;onStart:()=>void}){
  const [resolution,setResolution]=useState(720),[ratio,setRatio]=useState('9:16'),[fps,setFps]=useState(30),[format,setFormat]=useState(mimeFor('MP4')?'MP4':'WebM'),[quality,setQuality]=useState(17);
  const [status,setStatus]=useState(''),[progress,setProgress]=useState(0),[busy,setBusy]=useState(false),[result,setResult]=useState<{url:string;name:string}|null>(null);
  const canvasRef=useRef<HTMLCanvasElement>(null),abortRef=useRef<AbortController|null>(null),resultRef=useRef(''),mounted=useRef(true);
  const width=ratio==='16:9'?Math.round(resolution*16/9/2)*2:resolution;
  const height=ratio==='9:16'?Math.round(resolution*16/9/2)*2:resolution;
  const duration=Math.max(composition.duration,timelineEnd(composition.clips)),mime=mimeFor(format);
  const enabled=composition.clips.filter(c=>compositionHasSource(c,composition.tracks));
  const missing=enabled.filter(c=>(c.mediaKey||c.mediaId)&&!c.src);
  const hasContent=enabled.some(c=>c.src||c.text||c.hero||c.track==='graphic');
  // Unsupported placeholder effect tokens cannot silently become a claimed effect render.
  const placeholders=enabled.filter(c=>!c.src&&!c.mediaKey&&!c.mediaId&&!c.text&&!c.hero&&c.track!=='graphic');
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;abortRef.current?.abort();if(resultRef.current)URL.revokeObjectURL(resultRef.current)}},[]);
  const exportTimeline=async()=>{
    const canvas=canvasRef.current;if(!canvas||busy||!mime||missing.length||!hasContent||duration<=0)return;
    const controller=new AbortController();abortRef.current=controller;const signal=controller.signal;
    onStart();setStatus('Preparing timeline…');setBusy(true);setProgress(0);
    const renderer=new TimelineRenderer(canvas);
    const burnIssue=()=>renderer.lastBurnStats.skipped.length?new Error('Overlay could not be rendered: '+renderer.lastBurnStats.skipped.map(s=>s.id).join(', ')):undefined;
    let stream:MediaStream|undefined;let recorder:MediaRecorder|undefined;let raf=0;
    try{
      const snapshot=structuredClone(renderer.snapshotComposition({...composition,duration}));
      // Start AudioContext from the user's export gesture, before asynchronous preparation.
      const needsAudio=snapshot.clips.some(c=>!!c.src&&compositionHasSource(c,snapshot.tracks)&&kindOf(c)!=='image'&&c.track!=='text');
      const audio=needsAudio?await renderer.enableAudio():undefined;await renderer.prepare(snapshot,signal);
      if(signal.aborted)throw new Error('Cancelled');
      await document.fonts?.ready;renderer.render(snapshot,0,false);const firstIssue=burnIssue();if(firstIssue)throw firstIssue;
      // Request a frame explicitly after drawing, including static or text-only
      // compositions where automatic canvas capture may stop emitting frames.
      const canRequest='CanvasCaptureMediaStreamTrack' in window&&'requestFrame' in CanvasCaptureMediaStreamTrack.prototype;
      const capture=canvas.captureStream(canRequest?0:fps);
      const videoTrack=capture.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack;
      const requestFrame=()=>{if(canRequest)videoTrack.requestFrame()};
      stream=new MediaStream([...capture.getVideoTracks(),...(audio?.getAudioTracks()??[])]);
      recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:Math.round(Math.max(1_000_000,Math.min(24_000_000,(resolution===1080?12_000_000:6_000_000)*Math.pow(2,(17-quality)/6)))),audioBitsPerSecond:128000});
      const chunks:Blob[]=[];
      const blob=await new Promise<Blob>((resolve,reject)=>{
        const rec=recorder!;let failure:Error|undefined;
        const stop=(err?:Error)=>{if(err)failure=err;cancelAnimationFrame(raf);renderer.pause();if(rec.state!=='inactive')rec.stop();else if(failure)reject(failure)};
        const cancel=()=>stop(new Error('Cancelled'));
        rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
        rec.onerror=()=>stop(new Error('Recording failed'));
        rec.onstop=()=>{signal.removeEventListener('abort',cancel);failure?reject(failure):resolve(new Blob(chunks,{type:rec.mimeType}))};
        signal.addEventListener('abort',cancel,{once:true});
        rec.start(200);setStatus('Rendering timeline…');const start=performance.now();let lastFrame=0;
        const tick=(now:number)=>{const t=(now-start)/1000;if(signal.aborted){cancel();return}
          const issue=renderer.issue(snapshot,t);if(issue){stop(new Error(issue));return}
          if(document.hidden){stop(new Error('Export interrupted: keep this tab visible'));return}
          if(t>=duration){stop();return}
          const frame=Math.floor(t*fps);if(frame!==lastFrame){lastFrame=frame;renderer.render(snapshot,frame/fps,true);const failure=burnIssue();if(failure){stop(failure);return}requestFrame()}setProgress(Math.min(99,Math.floor(t/duration*100)));raf=requestAnimationFrame(tick);
        };
        renderer.render(snapshot,0,true);requestFrame();raf=requestAnimationFrame(tick);
      });
      if(signal.aborted)throw new Error('Cancelled');if(!blob.size)throw new Error('Empty export');
      const extension=blob.type.includes('mp4')?'mp4':'webm';
      const name=(projectName.trim().replace(/[^\p{L}\p{N}_-]+/gu,'-')||'atlas-video')+'.'+extension;
      if(resultRef.current)URL.revokeObjectURL(resultRef.current);
      const url=URL.createObjectURL(blob);resultRef.current=url;
      if(mounted.current){setResult({url,name});setStatus('Export complete');setProgress(100);const a=document.createElement('a');a.href=url;a.download=name;a.click()}
    }catch(e){if(mounted.current)setStatus(signal.aborted?'Export cancelled':`Export failed: ${e instanceof Error?e.message:String(e)}`)}
    finally{cancelAnimationFrame(raf);if(recorder&&recorder.state!=='inactive')recorder.stop();stream?.getTracks().forEach(t=>t.stop());renderer.dispose();if(mounted.current)setBusy(false);abortRef.current=null}
  };
  return <section className="card space-y-4 p-4 text-ink-primary" aria-label="Export">
    <div><h2 className="text-base font-bold">Export timeline</h2><p className="muted text-xs">{projectName} · {duration.toFixed(2)}s</p></div>
    <div className="grid grid-cols-2 gap-3">
      <label className="label">Resolution<select aria-label="Resolution" className="field" disabled={busy} value={resolution} onChange={e=>setResolution(+e.target.value)}><option value={720}>720p</option><option value={1080}>1080p</option></select></label>
      <label className="label">Aspect ratio<select aria-label="Aspect ratio" className="field" disabled={busy} value={ratio} onChange={e=>setRatio(e.target.value)}>{['9:16','16:9','1:1'].map(r=><option key={r}>{r}</option>)}</select></label>
      <label className="label">Frame rate<select aria-label="Frame rate" className="field" disabled={busy} value={fps} onChange={e=>setFps(+e.target.value)}>{[24,25,30,60].map(v=><option key={v} value={v}>{v} fps</option>)}</select></label>
      <label className="label">Format<select aria-label="Format" className="field" disabled={busy} value={format} onChange={e=>setFormat(e.target.value)}><option value="WebM" disabled={!mimeFor('WebM')}>WebM</option><option value="MP4" disabled={!mimeFor('MP4')}>MP4 {mimeFor('MP4')?'':'(unsupported)'}</option></select></label>
    </div>
    <label className="label block">Quality · {quality}<input type="range" aria-label="Quality" min={12} max={28} disabled={busy} value={quality} onChange={e=>setQuality(+e.target.value)} className="w-full"/></label>
    <div className="flex justify-center"><canvas ref={canvasRef} width={width} height={height} className="max-h-52 max-w-full rounded-md bg-black object-contain" aria-label="Export composition"/></div>
    <p className="muted text-xs">{width} × {height} · {fps} fps. Real-time recording of timeline media and text; keep this tab visible.</p>
    {missing.length>0&&<p role="alert" className="text-sm text-red-400">Missing media: {missing.map(c=>c.title).join(', ')}. Restore or relink before exporting.</p>}
    {!!placeholders.length&&<p className="text-xs text-amber-500">Unbacked clips ({placeholders.length}) are placeholders: advanced effects, graphics and transitions without a media source are not rendered.</p>}
    {!hasContent&&<p className="muted text-xs">Add media or text clips first.</p>}
    {busy&&<progress aria-label="Export progress" max={100} value={progress} className="w-full"/>}
    <div className="flex flex-wrap gap-2"><button type="button" className="btn" disabled={busy||!mime||!!missing.length||!hasContent||!duration} onClick={exportTimeline}>{busy?`Exporting ${progress}%`:'Export video'}</button>{busy&&<button type="button" className="btn2" onClick={()=>abortRef.current?.abort()}>Cancel</button>}</div>
    {status&&<p role="status" className="text-xs">{status}</p>}
    {result&&<a className="btn2" href={result.url} download={result.name}>Download again</a>}
    {!mimeFor('MP4')&&<p className="muted text-xs">MP4 encoding is not available in this browser. Export WebM, then convert the exported file with FFmpeg if needed.</p>}
    <details className="text-xs"><summary>Convert exported video to MP4</summary><pre className="overflow-x-auto whitespace-pre-wrap">ffmpeg -i exported.webm -c:v libx264 -pix_fmt yuv420p -c:a aac output.mp4</pre></details>
  </section>
}
