import {useState} from 'react';
import type {Clip,ClipTransform,KeyframeEasing,TransformKeyframe} from '../types';
import {DEFAULT_BEZIER,normalizeKeyframes,transformAt,normalizeTransform} from '../lib/clipVisuals';
import {sourceTime,rateOf} from '../lib/composition';

const PROPERTIES:(keyof ClipTransform)[]=['scale','opacity','x','y','rotation'];
const EASINGS:KeyframeEasing[]=['linear','hold','ease-in','ease-out','ease-in-out','cubic-bezier'];
type Mode='value'|'speed';
export function TransformGraph({clip,time,onUpdate,onSeek,locked=false}:{clip:Clip;time:number;onUpdate:(patch:Partial<Clip>)=>void;onSeek:(time:number)=>void;locked?:boolean}){
 const [property,setProperty]=useState<keyof ClipTransform>('scale');
 const [mode,setMode]=useState<Mode>('value');
 const [copied,setCopied]=useState<TransformKeyframe|null>(null);
 const keys=clip.keyframes??[];
 const sourceIn=sourceTime(clip,clip.start),sourceOut=sourceTime(clip,clip.start+clip.duration);
 const visible=keys.filter(k=>k.at>=sourceIn-.002&&k.at<=sourceOut+.002);
 const selected=visible.find(k=>Math.abs(k.at-sourceTime(clip,Math.max(clip.start,Math.min(time,clip.start+clip.duration))))<.025);
 const timelineTime=(at:number)=>clip.start+(at-sourceIn)/rateOf(clip);
 const apply=(next:TransformKeyframe[])=>onUpdate({keyframes:normalizeKeyframes(next)});
 const update=(patch:Partial<TransformKeyframe>)=>{if(selected&&!locked)apply(keys.map(k=>k.at===selected.at?{...k,...patch}:k))};
 const samples=Array.from({length:81},(_,i)=>transformAt(clip,clip.start+clip.duration*i/80)[property]);
 const step=clip.duration/80;
 const values=mode==='value'?samples:samples.map((v,i)=>i===0?0:Math.abs(v-samples[i-1])/Math.max(.001,step));
 const min=Math.min(...values),max=Math.max(...values),padding=Math.max(1,(max-min)*.1),lower=min-padding,upper=max+padding;
 const toY=(v:number)=>104-(v-lower)/(upper-lower)*96;
 const toX=(t:number)=>8+224*Math.max(0,Math.min(1,(t-clip.start)/Math.max(.001,clip.duration)));
 const path=values.map((v,i)=>`${i?'L':'M'}${8+224*i/80},${toY(v)}`).join(' ');
 const preset=(kind:string)=>{
  if(locked)return;
  const base=normalizeTransform(clip.transform);
  const middle=sourceIn+(sourceOut-sourceIn)*.5;
  const key=(at:number,patch:Partial<ClipTransform>,easing:KeyframeEasing='ease-in-out'):TransformKeyframe=>({at,...normalizeTransform({...base,...patch}),easing});
  const last=sourceIn+Math.min(sourceOut-sourceIn,.5*rateOf(clip));
  if(kind==='punch')apply([key(sourceIn,{}),key(middle,{scale:base.scale*1.12}),key(sourceOut,{})]);
  if(kind==='ken-burns')apply([key(sourceIn,{scale:base.scale,x:base.x-4}),key(sourceOut,{scale:base.scale*1.15,x:base.x+4})]);
  if(kind==='slide')apply([key(sourceIn,{x:base.x-45,opacity:0},'ease-out'),key(last,{})]);
  if(kind==='pop')apply([key(sourceIn,{scale:base.scale*.6,opacity:0},'ease-out'),key(sourceIn+(last-sourceIn)*.65,{scale:base.scale*1.12}),key(last,{})]);
  if(kind==='lower-third')apply([key(sourceIn,{y:base.y+25,opacity:0},'ease-out'),key(last,{})]);
 };
 if(!keys.length)return <div className="space-y-2"><label className="block text-xs muted">Motion preset (replaces transform animation)</label><select aria-label="Apply motion preset" className="field" value="" disabled={locked} onChange={e=>preset(e.target.value)}><option value="">Choose a preset…</option><option value="punch">Punch-in</option><option value="ken-burns">Ken Burns</option><option value="slide">Slide in</option><option value="pop">Pop</option><option value="lower-third">Lower-third entrance</option></select></div>;
 return <div className="space-y-2 rounded border border-border-subtle bg-panel p-2" data-testid="transform-graph">
  <h4 className="text-xs font-semibold">Transform graph</h4>
  <div className="grid grid-cols-2 gap-1">
   <select aria-label="Graph property" className="field" value={property} onChange={e=>setProperty(e.target.value as keyof ClipTransform)}>{PROPERTIES.map(p=><option key={p}>{p}</option>)}</select>
   <select aria-label="Graph mode" className="field" value={mode} onChange={e=>setMode(e.target.value as Mode)}><option value="value">Value</option><option value="speed">Speed / sec</option></select>
  </div>
  <svg viewBox="0 0 240 112" role="img" aria-label={property+' '+mode+' curve'} className="w-full rounded bg-surface-raised">
   {[8,40,72,104].map(y=><line key={y} x1="8" x2="232" y1={y} y2={y} stroke="currentColor" opacity=".12"/>)}
   <path d={path} fill="none" stroke="#FF8A50" strokeWidth="2" strokeLinejoin="round"/>
   <line x1={toX(time)} x2={toX(time)} y1="8" y2="104" stroke="currentColor" opacity=".7"/>
   {mode==='value'&&visible.map(k=><circle key={k.at} cx={toX(timelineTime(k.at))} cy={toY(k[property])} r="3.5" fill={selected?.at===k.at?'#FF8A50':'currentColor'}/>)}
  </svg>
  <div className="flex justify-between text-[10px] muted"><span>{min.toFixed(1)}</span><span>{max.toFixed(1)}</span></div>
  <div className="flex gap-1"><button type="button" className="btn2 flex-1" disabled={!visible.some(k=>timelineTime(k.at)<time-.025)} onClick={()=>{const prev=visible.filter(k=>timelineTime(k.at)<time-.025);const k=prev[prev.length-1];if(k)onSeek(timelineTime(k.at))}}>Previous</button><button type="button" className="btn2 flex-1" disabled={!visible.some(k=>timelineTime(k.at)>time+.025)} onClick={()=>{const k=visible.find(k=>timelineTime(k.at)>time+.025);if(k)onSeek(timelineTime(k.at))}}>Next</button></div>
  <label className="block text-xs">Outgoing interpolation<select aria-label="Keyframe interpolation" className="field mt-1" disabled={!selected||locked} value={selected?.easing??'linear'} onChange={e=>update({easing:e.target.value as KeyframeEasing})}>{EASINGS.map(e=><option key={e}>{e}</option>)}</select></label>
  {selected?.easing==='cubic-bezier'&&<div className="grid grid-cols-2 gap-1">{['X1','Y1','X2','Y2'].map((label,i)=><label key={label} className="text-[10px]">{label}<input aria-label={'Bezier '+label} className="field" type="number" min="0" max="1" step=".05" disabled={locked} value={(selected.bezier??DEFAULT_BEZIER)[i]} onChange={e=>{const bezier=[...(selected.bezier??DEFAULT_BEZIER)] as [number,number,number,number];bezier[i]=Number(e.target.value);update({bezier})}}/></label>)}</div>}
  <div className="flex gap-1"><button type="button" className="btn2 flex-1" disabled={!selected} onClick={()=>selected&&setCopied({...selected})}>Copy key</button><button type="button" className="btn2 flex-1" disabled={!copied||locked} onClick={()=>{if(!copied)return;const at=Math.round(sourceTime(clip,Math.max(clip.start,Math.min(time,clip.start+clip.duration)))*1000)/1000;apply([...keys.filter(k=>Math.abs(k.at-at)>.001),{...copied,at}])}}>Paste key</button></div>
  {!selected&&<p className="text-[10px] muted">Seek to a keyframe to change interpolation.</p>}
 </div>;
}
