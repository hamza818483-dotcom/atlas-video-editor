import {useMemo,useState} from 'react';
import {DEFAULT_CURVES,parseCube,type CurveChannel} from '../lib/colorTools';
import type {Clip} from '../types';
import {BLEND_MODES,DEFAULT_MASK,DEFAULT_CHROMA,DEFAULT_GRADE,DEFAULT_CROP,normalizeLayerStyle,type ColorGrade,type Crop,type Chroma,type LayerMask,type LayerStyle,type LayerBlend} from '../lib/layerStyle';

function NumberControl({label,value,min,max,step=1,onChange}:{label:string;value:number;min:number;max:number;step?:number;onChange:(v:number)=>void}){
 return <label className="grid min-w-0 grid-cols-[minmax(0,1fr)_70px] items-center gap-2 text-xs"><span>{label}</span><input type="number" className="field w-full tabular-nums" aria-label={label} min={min} max={max} step={step} value={value} onChange={e=>{if(e.target.value!==''&&Number.isFinite(+e.target.value))onChange(Math.min(max,Math.max(min,+e.target.value)))}}/></label>;
}
const grades:[keyof ColorGrade,string][]=[['exposure','Exposure (EV)'],['contrast','Contrast'],['highlights','Highlights'],['shadows','Shadows'],['whites','Whites'],['blacks','Blacks'],['temperature','Temperature'],['tint','Tint'],['saturation','Saturation'],['vibrance','Vibrance']];
const maskFields:[keyof Pick<LayerMask,'x'|'y'|'width'|'height'|'feather'|'expansion'>,string,number,number][]=[['x','Mask center X (%)',0,100],['y','Mask center Y (%)',0,100],['width','Mask width (%)',1,100],['height','Mask height (%)',1,100],['feather','Mask feather (%)',0,30],['expansion','Mask expansion (%)',-49,49]];
export function LayerControls({clip,locked,onUpdate}:{clip:Clip;locked:boolean;onUpdate:(patch:Partial<Clip>)=>void}){
 const style=useMemo(()=>normalizeLayerStyle(clip.layerStyle),[clip.layerStyle]);
 const [channel,setChannel]=useState<CurveChannel>('master');const [lutError,setLutError]=useState('');
 const update=(patch:Partial<LayerStyle>)=>{if(!locked)onUpdate({layerStyle:normalizeLayerStyle({...style,...patch})})};
 const crop=(k:keyof Crop,v:number)=>update({crop:{...style.crop,[k]:v}});
 const color=(k:keyof ColorGrade,v:number)=>update({grade:{...style.grade,[k]:v}});
 const mask=(patch:Partial<LayerMask>)=>update({mask:{...(style.mask??DEFAULT_MASK),...patch}});
 const chroma=(patch:Partial<Chroma>)=>update({chroma:{...(style.chroma??DEFAULT_CHROMA),...patch}});
 return <fieldset disabled={locked} className="min-w-0 space-y-3 border-t border-border-subtle pt-3" data-testid="layer-controls">
  <details className="space-y-2">
   <summary className="cursor-pointer text-xs font-semibold">Crop and compositing</summary>
   <p className="text-[10px] muted">Crop and masks use the output frame as reference.</p>
   <label className="block text-xs">Blend mode<select aria-label="Blend mode" className="field mt-1" value={style.blend} onChange={e=>update({blend:e.target.value as LayerBlend})}>{BLEND_MODES.map(v=><option key={v} value={v}>{v==='source-over'?'Normal':v==='lighter'?'Add':v}</option>)}</select></label>
   {(Object.keys(DEFAULT_CROP) as (keyof Crop)[]).map(k=><NumberControl key={k} label={'Crop '+k+' (%)'} value={style.crop[k]} min={0} max={49} onChange={v=>crop(k,v)}/>)}
   <button type="button" className="btn2 w-full" onClick={()=>update({crop:DEFAULT_CROP,blend:'source-over'})}>Reset crop / blend</button>
   <label className="block text-xs">Mask<select aria-label="Mask shape" className="field mt-1" value={style.mask?.shape??'none'} onChange={e=>update({mask:e.target.value==='none'?undefined:{...(style.mask??DEFAULT_MASK),shape:e.target.value as LayerMask['shape']}})}><option value="none">None</option><option value="rect">Rectangle</option><option value="ellipse">Ellipse</option></select></label>
   {style.mask&&<>{maskFields.map(([key,label,min,max])=><NumberControl key={key} label={label} min={min} max={max} value={style.mask![key]} onChange={v=>mask({[key]:v})}/>)}<label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={style.mask.invert} onChange={e=>mask({invert:e.target.checked})}/>Invert mask</label></>}
  </details>
  <details className="space-y-2">
   <summary className="cursor-pointer text-xs font-semibold">Chroma key</summary>
   <label className="flex items-center gap-2 text-xs"><input aria-label="Enable chroma key" type="checkbox" checked={!!style.chroma} onChange={e=>update({chroma:e.target.checked?DEFAULT_CHROMA:undefined})}/>Enable chroma key</label>
   {style.chroma&&<><label className="flex items-center justify-between text-xs">Key colour<input aria-label="Chroma key colour" type="color" className="field w-16" value={style.chroma.color} onChange={e=>chroma({color:e.target.value})}/></label>{(['tolerance','softness','spill'] as const).map(k=><NumberControl key={k} label={'Chroma '+k+' (%)'} value={style.chroma![k]} min={0} max={100} onChange={v=>chroma({[k]:v})}/>)}</>}
  </details>
  <details className="space-y-2">
   <summary className="cursor-pointer text-xs font-semibold">Colour correction (SDR)</summary>
   {grades.map(([key,label])=><NumberControl key={key} label={label} value={style.grade[key]} min={key==='exposure'?-3:-100} max={key==='exposure'?3:100} step={key==='exposure'?.1:1} onChange={v=>color(key,v)}/>)}
   <button type="button" className="btn2 w-full" onClick={()=>update({grade:DEFAULT_GRADE})}>Reset colour correction</button>
   <div className="space-y-2 border-t border-border-subtle pt-2">
    <h4 className="text-xs font-semibold">RGB curves</h4>
    <select className="field" aria-label="Curve channel" value={channel} onChange={e=>setChannel(e.target.value as CurveChannel)}>{(['master','red','green','blue'] as const).map(c=><option key={c}>{c}</option>)}</select>
    <svg viewBox="0 0 180 110" role="img" aria-label={channel+' curve'} className="w-full rounded bg-surface-raised">
      {[0,1,2,3,4].map(i=><g key={i} stroke="currentColor" opacity=".12"><path d={`M${10+i*40},5 V105 M10,${5+i*25} H170`}/></g>)}
      <path d="M10,105 L170,5" stroke="currentColor" opacity=".3" strokeDasharray="4 4"/>
      <polyline fill="none" stroke={channel==='red'?'#ff6868':channel==='green'?'#55dc91':channel==='blue'?'#629aff':'#FF8A50'} strokeWidth="2" points={style.curves[channel].map((v,i)=>`${10+i*40},${105-v*100}`).join(' ')}/>
    </svg>
    {style.curves[channel].map((v,i)=><NumberControl key={channel+i} label={`Curve output at ${i*25}%`} value={Math.round(v*100)} min={0} max={100} onChange={n=>{const points=[...style.curves[channel]] as typeof style.curves.master;points[i]=n/100;update({curves:{...style.curves,[channel]:points}})}}/>)}
    <button type="button" className="btn2 w-full" onClick={()=>update({curves:DEFAULT_CURVES})}>Reset RGB curves</button>
   </div>
   <div className="space-y-2 border-t border-border-subtle pt-2">
    <h4 className="text-xs font-semibold">3D LUT (.cube)</h4>
    <label className="block text-xs">Import 3D LUT<input type="file" accept=".cube" aria-label="Import 3D LUT" className="mt-1 block w-full text-xs" onChange={async e=>{const f=e.target.files?.[0];e.target.value='';if(!f)return;try{setLutError('');if(f.size>4_000_000)throw new Error('LUT is too large (4 MB limit)');update({lut:parseCube(await f.text(),f.name)})}catch(err){setLutError(err instanceof Error?err.message:String(err))}}}/></label>
    {lutError&&<p role="alert" className="text-xs text-red-400">{lutError}</p>}
    {style.lut&&<div className="flex items-center justify-between gap-2"><span className="min-w-0 truncate text-xs" title={style.lut.name}>{style.lut.name} · {style.lut.size}³</span><button type="button" className="btn2 shrink-0" onClick={()=>update({lut:undefined})}>Remove LUT</button></div>}
   </div>
  </details>
 </fieldset>
}
