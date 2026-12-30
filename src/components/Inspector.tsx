import {TextStyleControls} from './TextStyleControls';
import {AudioControls} from './AudioControls';
import {ColorScopes} from './ColorScopes';
import {LayerControls} from './LayerControls';
import {TransformGraph} from './TransformGraph';
import type { Clip,ClipTransform } from '../types';
import {transformAt,writeKeyframe,DEFAULT_TRANSFORM,EFFECT_LIMITS} from '../lib/clipVisuals';
import {sourceTime,kindOf} from '../lib/composition';

export interface InspectorProps {
  selected: Clip | null;
  locked?:boolean;
  time:number;
  onSeek:(time:number)=>void;
  onDelete: () => void;
  missingMedia?:boolean;
  audioSource?:string;
  onRelink?:(file:File)=>void;
  onUpdate?: (patch:Partial<Clip>)=>void;
  onDuplicate: () => void;
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Math.round(value)));

function Header({ subtitle }: { subtitle: string }) {
  return (
    <div className="border-b border-border-subtle px-3 py-2">
      <h2 className="text-[13px] font-semibold text-ink-primary">
        Inspector
      </h2>
      <p className="mt-0.5 text-xs capitalize text-ink-muted">{subtitle}</p>
    </div>
  );
}

function PropertyRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-8 grid-cols-[92px_minmax(0,1fr)] items-center gap-2">
      <span className="label truncate">{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function FineControl({
  id,
  label,
  value,
  min,
  max,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  const set = (raw: string) => {
    const next = Number(raw);
    if (Number.isFinite(next)) onChange(clamp(next, min, max));
  };
  return (
    <div className="grid min-h-8 grid-cols-[92px_minmax(0,1fr)] items-center gap-2">
      <div className="min-w-0">
        <label htmlFor={id} className="label block truncate">
          {label}
        </label>
        <span className="text-[11px] tabular-nums text-ink-muted">
          {min}–{max}%
        </span>
      </div>
      <div className="flex min-w-0 items-center gap-2.5">
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={1}
          value={value}
          onChange={(event) => set(event.target.value)}
          className="atlas-range min-w-0 flex-1"
        />
        <div className="relative w-[64px] shrink-0">
          <input
            type="number"
            aria-label={`${label} percent`}
            min={min}
            max={max}
            step={1}
            value={value}
            onChange={(event) => set(event.target.value)}
            className="field text-right tabular-nums"
            style={{ paddingRight: 24 }}
          />
          <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-ink-muted">
            %
          </span>
        </div>
      </div>
    </div>
  );
}

export default function Inspector({ selected, time,onSeek,onDelete, onDuplicate, onUpdate,missingMedia,audioSource,onRelink,locked=false }: InspectorProps) {
  if (!selected) {
    return (
      <aside className="flex min-h-[180px] w-full flex-col bg-panel text-ink-primary">
        <Header subtitle="Clip properties" />
        <div className="flex flex-1 items-center justify-center px-6 py-10 text-center">
          <div>
            <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full border border-border-subtle bg-surface-raised text-ink-muted">
              <svg
                aria-hidden="true"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 6v6l4 2m6-2a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z"
                />
              </svg>
            </div>
            <p className="text-sm font-medium text-ink-secondary">No clip selected</p>
            <p className="mt-1 text-xs leading-5 text-ink-muted">
              Select a clip on the timeline to view and adjust its properties.
            </p>
          </div>
        </div>
      </aside>
    );
  }

  const visual=!selected.compound&&(selected.track==='text'||!!(selected.src||selected.mediaKey||selected.mediaId)&&kindOf(selected)!=='audio');
  const point=Math.max(selected.start,Math.min(time,selected.start+selected.duration));
  const transform=transformAt(selected,point);
  const keyAt=sourceTime(selected,point);
  const hasKey=selected.keyframes?.some(k=>Math.abs(k.at-keyAt)<.002);
  const updateTransform=(patch:Partial<ClipTransform>)=>onUpdate?.(selected.keyframes?.length?{keyframes:writeKeyframe(selected,point,patch)}:{transform:{...transform,...patch}});
  const seconds = (value: number) => `${value.toFixed(2)}s`;
  const details: Array<[string, string]> = [
    ...(selected.src ? [['Source', selected.src] as [string, string]] : []),
    ...(selected.text ? [['Text', selected.text] as [string, string]] : []),
    ...(selected.hero ? [['Hero', selected.hero] as [string, string]] : []),
  ];

  return (
    <aside className="flex w-full min-w-0 flex-col bg-panel text-ink-primary">
      <Header subtitle={selected.compound?'Compound clip':`${selected.track} clip`} />

      <div className="space-y-3 px-3 py-3">
        {selected.compound&&<p className="rounded border border-border-subtle p-2 text-xs">{selected.compound.children.length} nested clips. Edit individually with Unnest on the timeline.</p>}
        {missingMedia&&<label className="block rounded border border-amber-500 p-2 text-xs">Media missing — relink original file<input aria-label="Relink media" type="file" className="mt-2 w-full" accept={selected.mediaKind==='image'?'image/*':selected.mediaKind==='audio'?'audio/*':'video/*'} onChange={e=>{const f=e.target.files?.[0];if(f)onRelink?.(f);e.target.value=''}}/></label>}

        <section>
          <div className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="mt-0.5 h-8 w-8 shrink-0 rounded-md border border-black/10 dark:border-white/15"
              style={{ backgroundColor: selected.color }}
            />
            <div className="min-w-0 flex-1">
              <h3
                className="truncate text-sm font-semibold text-ink-primary"
                title={selected.title}
              >
                {selected.title}
              </h3>
              <p
                className="mt-0.5 truncate text-xs tabular-nums text-ink-muted"
                title={selected.id}
              >
                {selected.id}
              </p>
            </div>
          </div>

          <div className="mt-4 space-y-1">
            <PropertyRow label="Start"><span className="font-time text-[12px] font-medium tabular-nums">{seconds(selected.start)}</span></PropertyRow>
            <PropertyRow label="Duration"><span className="font-time text-[12px] font-medium tabular-nums">{seconds(selected.duration)}</span></PropertyRow>
            <PropertyRow label="End"><span className="font-time text-[12px] font-medium tabular-nums">{seconds(selected.start + selected.duration)}</span></PropertyRow>
            <PropertyRow label="Track"><input className="field capitalize" value={selected.track} readOnly /></PropertyRow>
            <PropertyRow label="Color"><input className="field tabular-nums" value={selected.color} readOnly /></PropertyRow>
            {details.map(([label, value]) => (
              <PropertyRow key={label} label={label}>
                <p className="field whitespace-pre-wrap break-words leading-5">{value}</p>
              </PropertyRow>
            ))}
          </div>
        </section>

        {(selected.src||selected.mediaKey)&&selected.mediaKind!=='image'&&<section className="space-y-2 border-t border-border-subtle pt-3">
          <h3 className="label">Playback</h3>
          <PropertyRow label="Source in"><span>{seconds(selected.sourceOffset??0)}</span></PropertyRow>
          <PropertyRow label="Speed"><select aria-label="Clip speed" className="field" value={selected.rate??1} onChange={e=>onUpdate?.({rate:Number(e.target.value)})}>{[.25,.5,.75,1,1.25,1.5,2,3,4].map(v=><option key={v} value={v}>{v}×</option>)}</select></PropertyRow>
          {!selected.audioStyle?.keyframes?.length&&<PropertyRow label="Volume"><input aria-label="Clip volume" type="number" className="field" min={0} max={100} value={Math.round((selected.volume??1)*100)} onChange={e=>onUpdate?.({volume:Math.max(0,Math.min(1,Number(e.target.value)/100))})}/></PropertyRow>}
          {(['fadeIn','fadeOut'] as const).map(key=><PropertyRow key={key} label={key==='fadeIn'?'Fade in (s)':'Fade out (s)'}><input aria-label={key==='fadeIn'?'Audio fade in':'Audio fade out'} className="field" type="number" min={0} max={Math.min(60,selected.duration)} step={.1} value={selected[key]??0} onChange={e=>onUpdate?.({[key]:Math.max(0,Math.min(60,selected.duration,Number(e.target.value)))})}/></PropertyRow>)}
          <PropertyRow label="Audio bus"><select aria-label="Audio bus" className="field" value={selected.audioRole??''} onChange={e=>onUpdate?.({audioRole:e.target.value as Clip['audioRole']||undefined})}><option value="">Original</option><option value="music">Music</option><option value="sfx">SFX</option></select></PropertyRow>
          <label className="flex items-center gap-2"><input type="checkbox" checked={!!selected.muted} onChange={e=>onUpdate?.({muted:e.target.checked})}/>Mute clip</label>
        </section>}
        {!selected.compound&&kindOf(selected)!=='image'&&selected.track!=='text'&&(selected.src||selected.mediaKey||selected.mediaId)&&typeof AudioContext!=='undefined'&&<AudioControls clip={{...selected,src:audioSource??selected.src}} time={time} onSeek={onSeek} onUpdate={patch=>onUpdate?.(patch)} locked={locked}/>}
        {selected.track==='text'&&!selected.compound&&<section className="space-y-2 border-t border-border-subtle pt-3">
          <label className="label block">Text<textarea aria-label="Edit clip text" className="field" rows={3} value={selected.text??''} onChange={e=>onUpdate?.({text:e.target.value,title:e.target.value||'Text'})}/></label>
          <PropertyRow label="Text size"><input className="field" aria-label="Text clip size" type="number" min={12} max={160} value={selected.textSize??64} onChange={e=>onUpdate?.({textSize:Math.max(12,Math.min(160,+e.target.value))})}/></PropertyRow>
          <PropertyRow label="Font"><select className="field" aria-label="Text clip font" value={selected.textFont??'Hind Siliguri'} onChange={e=>onUpdate?.({textFont:e.target.value as Clip['textFont']})}><option>Hind Siliguri</option><option>Inter</option></select></PropertyRow>
          <PropertyRow label="Position"><select className="field" aria-label="Text clip position" value={selected.textPosition??'bottom'} onChange={e=>onUpdate?.({textPosition:e.target.value as Clip['textPosition']})}><option value="bottom">Bottom</option><option value="center">Center</option><option value="lower-third">Lower third</option></select></PropertyRow>
          <PropertyRow label="Color"><input className="field" aria-label="Text clip color" type="color" value={selected.textColor??'#ffffff'} onChange={e=>onUpdate?.({textColor:e.target.value})}/></PropertyRow>
        </section>}
        {selected.track==='text'&&!selected.compound&&<TextStyleControls clip={selected} onUpdate={patch=>onUpdate?.(patch)} locked={locked}/>}
        {visual&&<section className="space-y-3 border-t border-border-subtle pt-3">
          <div className="flex items-center justify-between">
            <h3 className="label">Transform</h3>
            <button type="button" onClick={()=>onUpdate?.({transform:DEFAULT_TRANSFORM,keyframes:[]})} className="atlas-ghost text-xs">Reset transform</button>
          </div>
          <FineControl id="inspector-opacity" label="Opacity" value={Math.round(transform.opacity)} min={0} max={100} onChange={opacity=>updateTransform({opacity})}/>
          <FineControl id="inspector-scale" label="Scale" value={Math.round(transform.scale)} min={10} max={250} onChange={scale=>updateTransform({scale})}/>
          {(['x','y','rotation'] as const).map(k=><PropertyRow key={k} label={k==='rotation'?'Rotation (°)':k.toUpperCase()+' (%)'}><input className="field" type="number" aria-label={k==='rotation'?'Clip rotation':'Clip position '+k} min={k==='rotation'?-180:-100} max={k==='rotation'?180:100} value={Math.round(transform[k])} onChange={e=>updateTransform({[k]:Math.max(k==='rotation'?-180:-100,Math.min(k==='rotation'?180:100,+e.target.value))})}/></PropertyRow>)}
          <div className="flex items-center justify-between">
            <h3 className="label">Keyframes</h3><button type="button" className="btn2" onClick={()=>onUpdate?.({keyframes:writeKeyframe(selected,point)})}>{hasKey?'Update keyframe':'Add keyframe'}</button>
          </div>
          <p className="text-xs muted">Adjust transform at the playhead to animate between keyframes.</p>
          {selected.keyframes?.filter(k=>k.at>=sourceTime(selected,selected.start)-.002&&k.at<=sourceTime(selected,selected.start+selected.duration)+.002).map(k=><div key={k.at} className="flex items-center gap-2"><button className="btn2 flex-1" onClick={()=>onSeek(selected.start+(k.at-(selected.sourceOffset??0))/(selected.rate??1))}>Go to {seconds(selected.start+(k.at-(selected.sourceOffset??0))/(selected.rate??1))}</button><button className="atlas-ghost" aria-label={'Remove keyframe '+k.at} onClick={()=>onUpdate?.({keyframes:selected.keyframes?.filter(v=>v.at!==k.at)})}>×</button></div>)}
          {onUpdate&&<TransformGraph clip={selected} time={time} locked={locked} onUpdate={onUpdate} onSeek={onSeek}/>}
          {!!selected.effects?.length&&<div className="space-y-2"><h3 className="label">Applied effects</h3>{selected.effects.map(effect=><div className="flex justify-between items-center" key={effect.id}><label className="min-w-0 flex-1 text-xs">{effect.id}<input type="number" aria-label={effect.id+' intensity'} className="field" min={EFFECT_LIMITS[effect.id][0]} max={EFFECT_LIMITS[effect.id][1]} disabled={locked} value={effect.value} onChange={e=>onUpdate?.({effects:selected.effects?.map(v=>v.id===effect.id?{...v,value:Math.max(EFFECT_LIMITS[effect.id][0],Math.min(EFFECT_LIMITS[effect.id][1],+e.target.value))}:v)})}/></label><button type="button" className="atlas-ghost text-xs" aria-label={'Remove '+effect.id} onClick={()=>onUpdate?.({effects:selected.effects?.filter(v=>v.id!==effect.id)})}>Remove</button></div>)}</div>}
        </section>}

        {visual&&selected.track!=='text'&&onUpdate&&<><LayerControls clip={selected} locked={locked} onUpdate={onUpdate}/><ColorScopes/></>}
        <section className="grid grid-cols-2 gap-2 border-t border-border-subtle pt-3">
          <button type="button" onClick={onDuplicate} className="btn2">
            Duplicate
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="btn2 text-red-700 dark:text-[#F06A70]"
          >
            Delete
          </button>
        </section>
      </div>
    </aside>
  );
}
