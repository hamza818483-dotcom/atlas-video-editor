import type {Clip} from '../types';
import {normalizeTextStyle,TEXT_MOTION_IDS,type TextStyle,type TextMotionId} from '../lib/textMotion';
export function TextStyleControls({clip,onUpdate,locked}:{clip:Clip;onUpdate:(patch:Partial<Clip>)=>void;locked:boolean}){
 const style=normalizeTextStyle(clip.textStyle);
 const patch=(next:Partial<TextStyle>)=>onUpdate({textStyle:normalizeTextStyle({...style,...next})});
 const numeric=(label:string,key:'tracking'|'leading'|'strokeWidth'|'backgroundOpacity',min:number,max:number,step:number)=><label className="flex items-center justify-between gap-2 text-xs">{label}<input type="number" className="field max-w-[100px]" aria-label={label} min={min} max={max} step={step} value={style[key]} onChange={e=>{if(Number.isFinite(e.target.valueAsNumber))patch({[key]:e.target.valueAsNumber})}}/></label>;
 return <fieldset disabled={locked} className="space-y-2 border-t border-border-subtle pt-3 disabled:opacity-50" aria-label="Text typography and animation">
  <div className="flex justify-between"><h3 className="label">Typography</h3><button type="button" className="atlas-ghost text-xs" onClick={()=>onUpdate({textStyle:undefined})}>Reset typography</button></div>
  <label className="flex items-center justify-between gap-2 text-xs">Font weight<select aria-label="Text font weight" className="field max-w-[100px]" value={style.weight} onChange={e=>patch({weight:+e.target.value})}>{[300,400,500,600,700,800,900].map(w=><option key={w}>{w}</option>)}</select></label>
  {typeof CanvasRenderingContext2D!=='undefined'&&'letterSpacing' in CanvasRenderingContext2D.prototype&&numeric('Tracking (em)','tracking',-.05,.25,.01)}
  {numeric('Line height (em)','leading',.8,2,.05)}
  {numeric('Stroke width (em)','strokeWidth',0,.15,.01)}
  <label className="flex items-center justify-between gap-2 text-xs">Stroke colour<input type="color" aria-label="Text stroke colour" className="field max-w-[100px]" value={style.strokeColor} onChange={e=>patch({strokeColor:e.target.value})}/></label>
  <label className="flex items-center justify-between gap-2 text-xs">Background colour<input type="color" aria-label="Text background colour" className="field max-w-[100px]" value={style.background} onChange={e=>patch({background:e.target.value})}/></label>
  {numeric('Background opacity','backgroundOpacity',0,1,.05)}
  <label className="label block">Clip animation<select className="field" aria-label="Clip text animation" value={clip.textMotion?.id??''} onChange={e=>onUpdate({textMotion:e.target.value?{id:e.target.value as TextMotionId,duration:clip.textMotion?.duration??1,sourceOrigin:clip.textMotion?.sourceOrigin??clip.sourceOffset??0}:undefined})}>
   <option value="">None</option>{TEXT_MOTION_IDS.map(id=><option key={id} value={id}>{id.replace(/-/g,' ')}</option>)}
  </select></label>
  {clip.textMotion&&<label className="flex items-center justify-between gap-2 text-xs">Duration (s)<input className="field max-w-[100px]" aria-label="Text animation duration" type="number" min={.05} max={30} step={.05} value={clip.textMotion.duration} onChange={e=>{if(clip.textMotion&&Number.isFinite(e.target.valueAsNumber))onUpdate({textMotion:{...clip.textMotion,duration:Math.max(.05,Math.min(30,e.target.valueAsNumber))}})}}/></label>}
 </fieldset>
}
