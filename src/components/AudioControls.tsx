import {useEffect,useRef,useState} from 'react';
import type {Clip} from '../types';
import {audioAt,normalizeAudioStyle,writeAudioKeyframe,type AudioStyle} from '../lib/audioStyle';
import {sourceTime,rateOf} from '../lib/composition';
import {measureSource,peakGain,type AudioMeasurement} from '../lib/audioAnalysis';

interface Props {clip:Clip;time:number;onSeek:(time:number)=>void;onUpdate:(patch:Partial<Clip>)=>void;locked:boolean}
function Numeric({label,value,min,max,step=1,onChange}:{label:string;value:number;min:number;max:number;step?:number;onChange:(value:number)=>void}){
 return <label className="flex items-center justify-between gap-2 text-xs"><span>{label}</span><input className="field max-w-[100px] tabular-nums" type="number" aria-label={label} min={min} max={max} step={step} value={Number(value.toFixed(3))} onChange={e=>{if(e.target.value!==''&&Number.isFinite(e.target.valueAsNumber))onChange(Math.max(min,Math.min(max,e.target.valueAsNumber)))}}/></label>
}
export function AudioControls({clip,time,onSeek,onUpdate,locked}:Props){
 const style=normalizeAudioStyle(clip.audioStyle),point=Math.max(clip.start,Math.min(clip.start+clip.duration,time)),at=sourceTime(clip,point);
 const values=audioAt(clip,point,style),current=style.keyframes.find(k=>Math.abs(k.at-at)<.002);
 const setStyle=(patch:Partial<AudioStyle>)=>onUpdate({audioStyle:normalizeAudioStyle({...style,...patch})});
 const setPan=(pan:number)=>style.keyframes.length?onUpdate({audioStyle:writeAudioKeyframe(clip,point,{pan})}):setStyle({pan});
 const [measurement,setMeasurement]=useState<AudioMeasurement|null>(null),[status,setStatus]=useState(''),[busy,setBusy]=useState(false);
 const pending=useRef<AbortController|null>(null);
 const start=sourceTime(clip,clip.start),end=sourceTime(clip,clip.start+clip.duration);
 useEffect(()=>{setMeasurement(null);setStatus('');setBusy(false);return()=>{pending.current?.abort();pending.current=null}},[clip.id,clip.src,start,end]);
 const analyze=async()=>{
  if(!clip.src||busy)return;const controller=new AbortController();pending.current=controller;
  setStatus('Analyzing source…');setBusy(true);setMeasurement(null);
  try{const result=await measureSource(clip.src,start,end,controller.signal);if(!controller.signal.aborted){setMeasurement(result);setStatus('Source measured (before effects, fades and volume)')}}
  catch(e){if(!controller.signal.aborted)setStatus('Analysis unavailable: '+(e instanceof Error?e.message:String(e)))}
  finally{if(!controller.signal.aborted)setBusy(false)}
 };
 const visibleKeys=style.keyframes.filter(k=>k.at>=start-.002&&k.at<=end+.002);
 return <fieldset disabled={locked} className="space-y-2 border-t border-border-subtle pt-3 disabled:opacity-50" aria-label="Audio effects">
  <div className="flex items-center justify-between"><h3 className="label">Audio effects</h3><button type="button" className="atlas-ghost text-xs" onClick={()=>onUpdate({audioStyle:undefined})}>Reset audio effects</button></div>
  <Numeric label="Stereo pan" value={values.pan} min={-1} max={1} step={.05} onChange={setPan}/>
  <Numeric label="Output gain (dB)" value={style.gainDb} min={-48} max={24} step={.5} onChange={gainDb=>setStyle({gainDb})}/>
  <details open><summary className="cursor-pointer text-xs font-semibold">Three-band EQ</summary><div className="mt-2 space-y-2">
   <Numeric label="Low shelf (180 Hz)" value={style.lowDb} min={-18} max={18} step={.5} onChange={lowDb=>setStyle({lowDb})}/>
   <Numeric label="Mid bell (1.2 kHz)" value={style.midDb} min={-18} max={18} step={.5} onChange={midDb=>setStyle({midDb})}/>
   <Numeric label="High shelf (5 kHz)" value={style.highDb} min={-18} max={18} step={.5} onChange={highDb=>setStyle({highDb})}/>
   <Numeric label="High-pass (Hz, 0 = off)" value={style.highpassHz} min={0} max={500} step={5} onChange={highpassHz=>setStyle({highpassHz})}/>
  </div></details>
  <label className="flex items-center gap-2 text-xs"><input type="checkbox" aria-label="Enable compressor" checked={style.compressor} onChange={e=>setStyle({compressor:e.target.checked})}/>Compressor</label>
  {style.compressor&&<div className="space-y-2">
   <Numeric label="Threshold (dB)" value={style.thresholdDb} min={-60} max={0} onChange={thresholdDb=>setStyle({thresholdDb})}/>
   <Numeric label="Ratio" value={style.ratio} min={1} max={20} step={.5} onChange={ratio=>setStyle({ratio})}/>
   <Numeric label="Attack (ms)" value={style.attackMs} min={1} max={1000} onChange={attackMs=>setStyle({attackMs})}/>
   <Numeric label="Release (ms)" value={style.releaseMs} min={10} max={1000} onChange={releaseMs=>setStyle({releaseMs})}/>
  </div>}
  <div className="space-y-2 border-t border-border-subtle pt-2">
   <div className="flex items-center justify-between"><h4 className="label">Volume / pan keyframes</h4><button className="btn2 text-xs" type="button" onClick={()=>onUpdate({audioStyle:writeAudioKeyframe(clip,point)})}>{current?'Update audio key':'Add audio key'}</button></div>
   {style.keyframes.length>0&&<>
    <Numeric label="Animated volume (%)" value={values.volume*100} min={0} max={100} onChange={volume=>onUpdate({audioStyle:writeAudioKeyframe(clip,point,{volume:volume/100})})}/>
    {current&&<label className="block text-xs">Outgoing interpolation<select className="field" aria-label="Audio key interpolation" value={current.easing??'linear'} onChange={e=>onUpdate({audioStyle:writeAudioKeyframe(clip,point,{easing:e.target.value as 'linear'|'hold'})})}><option value="linear">Linear</option><option value="hold">Hold</option></select></label>}
    {visibleKeys.map(k=><div key={k.at} className="flex items-center gap-1"><button type="button" className="btn2 flex-1 text-xs" onClick={()=>onSeek(clip.start+(k.at-start)/rateOf(clip))}>{(clip.start+(k.at-start)/rateOf(clip)).toFixed(2)}s · {Math.round(k.volume*100)}% · {k.pan.toFixed(2)}</button><button type="button" className="atlas-ghost" aria-label={'Remove audio key '+k.at} onClick={()=>{if(style.keyframes.length===1)onUpdate({volume:k.volume,audioStyle:{...style,pan:k.pan,keyframes:[]}});else setStyle({keyframes:style.keyframes.filter(v=>v.at!==k.at)})}}>×</button></div>)}
   </>}
  </div>
  {!!clip.src&&<div className="space-y-2 border-t border-border-subtle pt-2"><h4 className="label">Source peak analysis</h4>
   <button type="button" className="btn2 text-xs" disabled={busy} onClick={()=>void analyze()}>{busy?'Analyzing…':'Measure source audio'}</button>
   {status&&<p role="status" className="text-xs text-ink-muted">{status}</p>}
   {measurement&&<><p className="text-xs tabular-nums">Peak {Number.isFinite(measurement.peakDb)?measurement.peakDb.toFixed(1):'−∞'} dBFS · RMS {Number.isFinite(measurement.rmsDb)?measurement.rmsDb.toFixed(1):'−∞'} dBFS</p>
    {Number.isFinite(measurement.peakDb)&&<button type="button" className="btn2 text-xs" onClick={()=>setStyle({gainDb:peakGain(measurement)})}>Set gain toward −1 dBFS source peak</button>}
   </>}
  </div>}
 </fieldset>
}
