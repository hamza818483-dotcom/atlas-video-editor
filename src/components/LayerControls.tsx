import type {Clip} from '../types';
import {BLEND_MODES,DEFAULT_MASK,DEFAULT_CHROMA,DEFAULT_GRADE,DEFAULT_CROP,normalizeLayerStyle,type ColorGrade,type Crop,type Chroma,type LayerMask,type LayerStyle,type LayerBlend} from '../lib/layerStyle';

function NumberControl({label,value,min,max,step=1,onChange}:{label:string;value:number;min:number;max:number;step?:number;onChange:(v:number)=>void}){
 return <label className="grid min-w-0 grid-cols-[minmax(0,1fr)_70px] items-center gap-2 text-xs"><span>{label}</span><input type="number" className="field w-full tabular-nums" aria-label={label} min={min} max={max} step={step} value={value} onChange={e=>{if(e.target.value!==''&&Number.isFinite(+e.target.value))onChange(Math.min(max,Math.max(min,+e.target.value)))}}/></label>;
}
const grades:[keyof ColorGrade,string][]=[['exposure','Exposure (EV)'],['contrast','Contrast'],['highlights','Highlights'],['shadows','Shadows'],['whites','Whites'],['blacks','Blacks'],['temperature','Temperature'],['tint','Tint'],['saturation','Saturation'],['vibrance','Vibrance']];
const maskFields:[keyof Pick<LayerMask,'x'|'y'|'width'|'height'|'feather'|'expansion'>,string,number,number][]=[['x','Mask center X (%)',0,100],['y','Mask center Y (%)',0,100],['width','Mask width (%)',1,100],['height','Mask height (%)',1,100],['feather','Mask feather (%)',0,30],['expansion','Mask expansion (%)',-49,49]];
export function LayerControls({clip,locked,onUpdate}:{clip:Clip;locked:boolean;onUpdate:(patch:Partial<Clip>)=>void}){
 const style=normalizeLayerStyle(clip.layerStyle);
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
  </details>
 </fieldset>
}
