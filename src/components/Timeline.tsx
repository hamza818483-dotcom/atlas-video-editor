import { useEffect, useMemo, useRef, useState } from 'react';
import ClipMediaPreview from './ClipMediaPreview';
import type { Clip, TrackKind } from '../types';
import {maxDuration,offsetOf,rateOf} from '../lib/composition';
import { MIN_SPLIT_DURATION } from '../lib/clipHistory';
import {snapFrame,type TimelineCommand} from '../timeline/engine';
import {nestedTrackIds} from '../timeline/compound';
import {frameToSeconds,makeTimelineId,secondsToFrame,type TimelineState} from '../timeline/schema';

interface TimelineProps {
  clips: Clip[];
  setClips: React.Dispatch<React.SetStateAction<Clip[]>>;
  time: number;
  setTime: React.Dispatch<React.SetStateAction<number>>;
  duration: number;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onSplit: () => void;
  canSplit: boolean;
  onDelete: () => void;
  onRippleDelete: () => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  timeline?: TimelineState;
  onCommand?: (command: TimelineCommand) => void;
}

const TRACKS: { kind: TrackKind; label: string }[] = [
  { kind: 'video', label: 'Video' },
  { kind: 'audio', label: 'Audio' },
  { kind: 'text', label: 'Text' },
  { kind: 'stock', label: 'Stock' },
  { kind: 'graphic', label: 'Graphic' },
  { kind: 'effect', label: 'Effect' },
  { kind: 'adjustment', label: 'Adjustment' },
];

const LABEL_W = "var(--track-header-width)";
const MIN_CLIP = MIN_SPLIT_DURATION;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const snap = (v: number) => Math.round(v * 10) / 10;

function fmt(t: number): string {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

interface DragState {
  id: string;
  pointerId: number;
  mode: 'move' | 'trim-start' | 'trim-end';
  startX: number;
  origStart: number;
  origDuration: number;
  clip: Clip;
}

export default function Timeline({ clips, setClips, time, setTime, duration, selectedId, onSelect, onSplit, canSplit, onDelete, onRippleDelete, onUndo, onRedo, canUndo, canRedo, timeline, onCommand }: TimelineProps) {
  const [multi,setMulti]=useState(false);const [picked,setPicked]=useState<string[]>([]);
  const [localZoom, setLocalZoom] = useState(56);const [newTrackKind,setNewTrackKind]=useState<TrackKind>('video');
  const fps=timeline?.fps??30;const pxPerSec=timeline?.zoom??localZoom;
  const quant=(seconds:number)=>frameToSeconds(secondsToFrame(seconds,fps),fps);
  const snapTime=(seconds:number,id?:string)=>timeline?frameToSeconds(snapFrame(timeline,secondsToFrame(seconds,fps),id),fps):snap(seconds);
  const format=(seconds:number)=>{const f=secondsToFrame(seconds,fps);const whole=Math.floor(f/fps);return Math.floor(whole/60)+':'+String(whole%60).padStart(2,'0')+':'+String(f%fps).padStart(2,'0')};
  const tracks=timeline?.tracks??TRACKS.map(({kind,label})=>({id:kind,kind,name:label,locked:false,muted:false,hidden:false,solo:false}));
  const [draft, setDraft] = useState<{id: string; start: number; duration: number; sourceOffset?:number} | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const [viewport,setViewport]=useState({left:0,width:1500});
  useEffect(()=>{const el=scrollRef.current;if(!el)return;const update=()=>setViewport({left:el.scrollLeft,width:el.clientWidth});const resize=new ResizeObserver(update);resize.observe(el);el.addEventListener('scroll',update,{passive:true});update();return()=>{resize.disconnect();el.removeEventListener('scroll',update)}},[]);
  const total = useMemo(() => {
    const clipEnd = clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0);
    return Math.max(duration, clipEnd, 10);
  }, [clips, duration]);

  const width = Math.ceil(total * pxPerSec);
  const selected = clips.find((c) => c.id === selectedId) ?? null;
  const selection=multi?picked.filter(id=>clips.some(c=>c.id===id)):selected?clips.filter(c=>c.id===selected.id||(selected.groupId&&c.groupId===selected.groupId)).map(c=>c.id):[];
  const canEditSelection=selection.length>0&&selection.every(id=>nestedTrackIds(clips.find(c=>c.id===id)!).every(tid=>!timeline?.tracks.find(t=>t.id===tid)?.locked));
  const pick=(clip:Clip)=>{
    if(!multi){onSelect(clip.id);return}
    const group=clips.filter(c=>c.id===clip.id||(clip.groupId&&c.groupId===clip.groupId)).map(c=>c.id);
    setPicked(old=>group.every(id=>old.includes(id))?old.filter(id=>!group.includes(id)):[...new Set([...old,...group])]);
    onSelect(clip.id);
  };

  const tickStep = pxPerSec >= 90 ? 1 : pxPerSec >= 45 ? 2 : 5;
  const beginVisible=Math.max(0,(viewport.left-300)/pxPerSec),endVisible=(viewport.left+viewport.width+300)/pxPerSec;
  const ticks = useMemo(() => {
    const out: number[] = [];
    for (let t = Math.floor(beginVisible/tickStep)*tickStep; t <= Math.min(total,endVisible); t += tickStep) out.push(t);
    return out;
  }, [total, tickStep,beginVisible,endVisible]);

  function startDrag(e: React.PointerEvent, clip: Clip, mode: 'move' | 'trim-start' | 'trim-end') {
    if (!e.isPrimary || e.button !== 0 || dragRef.current) return;
    e.preventDefault();e.stopPropagation();pick(clip);
    if(multi)return;
    if(timeline?.tracks.find(t=>t.id===clip.trackId)?.locked)return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      id: clip.id, pointerId: e.pointerId, mode, startX: e.clientX,
      origStart: clip.start, origDuration: clip.duration, clip,
    };
  }

  function dragPosition(e: React.PointerEvent) {
    const d=dragRef.current;if(!d||e.pointerId!==d.pointerId)return null;
    const dx=e.clientX-d.startX;const dt=dx/pxPerSec;
    if(Math.abs(dx)<2)return{id:d.id,start:d.origStart,duration:d.origDuration};
    const clip=clips.find(c=>c.id===d.id);const rate=clip?.rate??1;
    if(d.mode==='move'){const first=d.clip.groupId?Math.min(...clips.filter(c=>c.groupId===d.clip.groupId).map(c=>c.start)):d.origStart;return{id:d.id,start:Math.max(d.origStart-first,snapTime(d.origStart+dt,d.id)),duration:d.origDuration}};
    const end=d.origStart+d.origDuration;
    if(d.mode==='trim-start'){
      const unbounded=!clip?.compound&&(clip?.mediaKind==='image'||clip?.track==='text');
      const minStart=unbounded?0:Math.max(0,d.origStart-(clip?.sourceInFrame??0)/(fps*rate));
      const start=clamp(snapTime(d.origStart+dt,d.id),minStart,end-1/fps);
      return{id:d.id,start,duration:end-start};
    }
    const maxEnd=!clip?.compound&&(clip?.mediaKind==='image'||clip?.track==='text')?Math.max(total,end+dt):clip?.sourceDurationFrames!==undefined?d.origStart+(clip.sourceDurationFrames-(clip.sourceInFrame??0))/(fps*rate):Math.max(total,end);
    const newEnd=clamp(snapTime(end+dt,d.id),d.origStart+1/fps,maxEnd);
    return{id:d.id,start:d.origStart,duration:newEnd-d.origStart};
  }
  function updateDrag(e: React.PointerEvent) {
    const next = dragPosition(e);
    if (next) setDraft(next);
  }

  function finishDrag(e: React.PointerEvent) {
    const d=dragRef.current;const next=dragPosition(e);if(!d||!next)return;
    dragRef.current=null;setDraft(null);
    if(Math.abs(e.clientX-d.startX)<2 && d.mode!=='move')return;
    if(timeline&&onCommand){
      if(d.mode==='move'){
        const targetId=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-track-id]')?.dataset.trackId;
        const target=timeline.tracks.find(t=>t.id===targetId);
        if(target&&target.kind===d.clip.track&&!target.locked && (!d.clip.groupId||target.id===d.clip.trackId) && (target.id!==d.clip.trackId||Math.abs(e.clientX-d.startX)>=2))
          onCommand({type:'moveClip',clipId:d.id,toFrame:secondsToFrame(next.start,fps),trackId:target.id,snap:false});
        else if(!target&&Math.abs(e.clientX-d.startX)>=2)
          onCommand({type:'moveClip',clipId:d.id,toFrame:secondsToFrame(next.start,fps),snap:false});
      }
      else onCommand({type:'trimClip',clipId:d.id,edge:d.mode==='trim-start'?'start':'end',toFrame:secondsToFrame(d.mode==='trim-start'?next.start:next.start+next.duration,fps),snap:false});
    }else setClips(prev=>prev.map(clip=>clip.id!==next.id?clip:{...clip,start:next.start,duration:next.duration}));
  }
  function cancelDrag(e: React.PointerEvent) {
    if (dragRef.current?.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setDraft(null);
  }

  function seekFromEvent(e: React.PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    setTime(quant(clamp((e.clientX - rect.left) / pxPerSec, 0, total)));
  }

  return (
    <section className="flex h-full min-h-0 min-w-0 flex-col bg-timeline text-ink-primary">
      {/* Toolbar */}
      <div className="timeline-toolbar flex min-h-10 shrink-0 flex-wrap items-center gap-2 border-b border-border-subtle bg-toolbar px-2 py-1">
        <span className="text-[13px] font-semibold text-ink-primary">Timeline</span>
        <span className="timecode whitespace-nowrap rounded-sm bg-surface-raised px-2 py-0.5 text-ink-secondary">
          {format(time)} / {format(total)}
        </span>
        <button type="button" onClick={onUndo} disabled={!canUndo} title="Undo (Ctrl/Cmd+Z)" className="atlas-ghost h-8 whitespace-nowrap text-xs">Undo</button>
        <button type="button" onClick={onRedo} disabled={!canRedo} title="Redo (Ctrl/Cmd+Shift+Z or Ctrl+Y)" className="atlas-ghost h-8 whitespace-nowrap text-xs">Redo</button>
        <button
          type="button"
          onClick={onSplit}
          disabled={!canSplit||multi}
          className="atlas-ghost h-8 whitespace-nowrap text-xs"
          title="Split clip(s) at the playhead"
        >
          Split at playhead
        </button>
        <button
          type="button"
          onClick={onDelete}
          disabled={!selected||multi||!canEditSelection}
          className="atlas-ghost h-8 whitespace-nowrap text-xs"
        >
          Delete selected
        </button>
        <button type="button" onClick={onRippleDelete} disabled={!selected||multi||!canEditSelection||!!selected.groupId||clips.some(c=>!!c.groupId&&c.trackId===selected.trackId&&c.start>=selected.start+selected.duration)} className="atlas-ghost h-8 whitespace-nowrap text-xs" title="Delete and close gap on this track">Ripple delete</button>
        {selected && (
          <span className="max-w-56 truncate text-xs text-ink-secondary">
            {selected.title} · {format(selected.start)} · {selected.duration.toFixed(2)}s
          </span>
        )}
        {timeline&&onCommand&&<><button type="button" className="atlas-ghost h-8 text-xs" aria-pressed={multi} onClick={()=>{setMulti(x=>!x);setPicked(multi?[]:selection)}}>Multi select</button>
        {multi&&<button type="button" className="atlas-ghost h-8 text-xs" disabled={selection.length<2||!canEditSelection} onClick={()=>{onCommand({type:'groupClips',clipIds:selection,groupId:makeTimelineId('group')});setMulti(false);setPicked([])}}>Group ({selection.length})</button>}
        {(multi||!!selected?.groupId)&&<button type="button" className="atlas-ghost h-8 text-xs" disabled={selection.length<2||!canEditSelection} onClick={()=>{const id=makeTimelineId('compound');onCommand({type:'nestClips',clipIds:selection,clipId:id,title:'Compound clip'});onSelect(id);setMulti(false);setPicked([])}}>Nest ({selection.length})</button>}
        {!multi&&selected?.compound&&!selected.groupId&&<button type="button" className="atlas-ghost h-8 text-xs" disabled={!canEditSelection} onClick={()=>onCommand({type:'unnestClip',clipId:selected.id})}>Unnest</button>}
        {!multi&&selected?.groupId&&<button type="button" className="atlas-ghost h-8 text-xs" disabled={!canEditSelection} onClick={()=>onCommand({type:'ungroupClips',clipId:selected.id})}>Ungroup</button>}</>}
        {timeline&&onCommand&&<><select aria-label="New track type" value={newTrackKind} onChange={e=>setNewTrackKind(e.target.value as TrackKind)} className="h-8 rounded bg-surface-raised px-1 text-xs">{TRACKS.map(t=><option key={t.kind} value={t.kind}>{t.label}</option>)}</select><button type="button" className="atlas-ghost h-8 text-xs" onClick={()=>onCommand({type:'addTrack',track:{id:makeTimelineId('track'),kind:newTrackKind,name:newTrackKind.charAt(0).toUpperCase()+newTrackKind.slice(1),locked:false,muted:false,hidden:false}})}>Add track</button><button type="button" className="atlas-ghost h-8 text-xs" onClick={()=>{const f=secondsToFrame(time,fps);const marker=timeline.markers.find(m=>m.frame===f);marker?onCommand({type:'deleteMarker',markerId:marker.id}):onCommand({type:'addMarker',marker:{id:makeTimelineId('marker'),frame:f,label:'Marker'}})}}>Marker</button></>}
        <label className="ml-auto flex items-center gap-2 text-xs text-ink-secondary">
          Zoom
          <input
            type="range"
            min={16}
            max={320}
            step={4}
            value={pxPerSec}
            onChange={(e) => {const zoom=Number(e.target.value);if(timeline&&onCommand)onCommand({type:'setZoom',zoom});else setLocalZoom(zoom)}}
            className="atlas-range w-24 sm:w-32"
            aria-label="Timeline zoom"
          />
        </label>
      </div>

      {/* Scrollable tracks */}
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-auto bg-timeline">
        <div className="relative" style={{ width: `calc(${LABEL_W} + ${width}px)` }}>
          {/* Ruler */}
          <div className="sticky top-0 z-[45] flex bg-toolbar">
            <div
              className="sticky left-0 z-[50] shrink-0 border-b border-r border-border-default bg-toolbar"
              style={{ width: LABEL_W }}
            />
            <div
              className="relative h-7 shrink-0 cursor-pointer select-none border-b border-border-default bg-toolbar"
              style={{ width }}
              onPointerDown={seekFromEvent}
              role="slider"
              aria-label="Seek"
              aria-valuemin={0}
              aria-valuemax={Math.round(total)}
              aria-valuenow={Math.round(time)}
            >
              <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 z-10 w-px bg-accent" style={{ left: time * pxPerSec }}>
                <div className="absolute left-[-5px] top-0 h-[10px] w-3 bg-accent [clip-path:polygon(0_0,100%_0,100%_55%,50%_100%,0_55%)]" />
              </div>
              {timeline?.markers.map(m=><button key={m.id} type="button" title={m.label||'Marker'} aria-label={m.label||'Marker'} onPointerDown={e=>{e.stopPropagation();setTime(frameToSeconds(m.frame,fps))}} className="absolute top-0 z-20 h-3 w-3 -translate-x-1/2 rotate-45 bg-amber-400" style={{left:frameToSeconds(m.frame,fps)*pxPerSec}}/>)}
              {ticks.map((t) => (
                <div
                  key={t}
                  className="absolute bottom-0 h-2 border-l border-border-strong"
                  style={{ left: t * pxPerSec }}
                >
                  <span className="absolute bottom-2 left-1 whitespace-nowrap font-time text-[10px] text-ink-muted">
                    {fmt(t)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Track rows */}
          {tracks.map(({ id,kind,name,locked,muted,hidden,solo }) => (
            <div key={id} className="atlas-track-row flex" data-track={kind} data-track-id={id}>
              <div
                className="atlas-track-header sticky left-0 z-[41] flex shrink-0 items-center border-b border-r border-border-subtle bg-toolbar px-3 text-[12px] font-medium text-ink-secondary"
                style={{ width: LABEL_W }}
              >
                <div className="flex min-w-0 flex-1 flex-col justify-center gap-0.5">
                  <span className="min-w-0 truncate" title={name}>{name}</span>
                  {timeline&&onCommand&&<div className="flex items-center gap-1">
                    <button type="button" className="atlas-track-toggle" aria-pressed={locked} aria-label={locked?'Unlock '+name:'Lock '+name} title={locked?'Unlock track':'Lock track'} onClick={()=>onCommand({type:'updateTrack',trackId:id,patch:{locked:!locked}})}>L</button>
                    {(kind==='audio'||kind==='video'||kind==='stock')&&<button type="button" className="atlas-track-toggle" aria-pressed={muted} aria-label={muted?'Unmute '+name:'Mute '+name} title="Mute track audio" onClick={()=>onCommand({type:'updateTrack',trackId:id,patch:{muted:!muted}})}>M</button>}
                    {kind!=='audio'&&<button type="button" className="atlas-track-toggle" aria-pressed={hidden} aria-label={hidden?'Show '+name:'Hide '+name} title="Hide track visuals" onClick={()=>onCommand({type:'updateTrack',trackId:id,patch:{hidden:!hidden}})}>H</button>}
                    <button type="button" className="atlas-track-toggle" aria-pressed={!!solo} aria-label={'Solo '+name} title="Solo track" onClick={()=>onCommand({type:'updateTrack',trackId:id,patch:{solo:!solo}})}>S</button>
                  </div>}
                </div>
              </div>
              <div
                className="atlas-track-body relative shrink-0 border-b border-border-subtle"
                style={{ width }}
                onPointerDown={(e) => {
                  if (e.target === e.currentTarget) {
                    onSelect(null);setPicked([]);
                    seekFromEvent(e);
                  }
                }}
              >
                {/* Second gridlines */}
                {ticks.map((t) => (
                  <div
                    key={t}
                    className="pointer-events-none absolute top-0 h-full border-l border-border-subtle"
                    style={{ left: t * pxPerSec }}
                  />
                ))}
                {clips
                  .filter((c) => (timeline?c.trackId===id:c.track===kind)&&(clips.length<150||c.id===selectedId||c.id===draft?.id||(c.start+c.duration>=beginVisible&&c.start<=endVisible)))
                  .map((clip) => {
                    const isSelected = selection.includes(clip.id);
                    const anchor=draft&&clips.find(c=>c.id===draft.id);
                    const shown = draft?.id === clip.id ? draft : draft&&anchor?.groupId&&anchor.groupId===clip.groupId&&dragRef.current?.mode==='move'?{...clip,start:clip.start+draft.start-anchor.start}:clip;
                    return (
                      <div
                        key={clip.id}
                        data-clip-id={clip.id}
                        data-kind={clip.track} data-group-id={clip.groupId||undefined} data-compound={!!clip.compound||undefined}
                        data-track-hidden={hidden||undefined} data-track-muted={muted||undefined} data-track-solo={solo||undefined}
                        onPointerDown={(e) => startDrag(e, clip, 'move')}
                        role="button"
                        tabIndex={0}
                        aria-label={clip.title}
                        aria-pressed={isSelected}
                        onKeyDown={e => {if(e.key === 'Enter' || e.code === 'Space'){e.preventDefault();e.stopPropagation();pick(clip)}}}
                        onPointerMove={updateDrag}
                        onPointerUp={finishDrag}
                        onPointerCancel={cancelDrag}
                        onLostPointerCapture={cancelDrag}
                        className={`atlas-timeline-clip absolute inset-y-[3px] flex touch-none select-none items-center gap-1 overflow-hidden rounded-clip border px-1.5 ${locked?'cursor-not-allowed opacity-60':'cursor-grab active:cursor-grabbing'} ${
                          isSelected
                            ? 'z-[2] border-accent ring-1 ring-inset ring-accent'
                            : 'border-transparent hover:border-white/50'
                        }`}
                        style={{
                          left: shown.start * pxPerSec,
                          width: Math.max(14, shown.duration * pxPerSec),
                        }}
                        title={`${clip.title} — drag to move, drag edges to trim`}
                      >
                        <ClipMediaPreview clip={clip}/>
                        {clip.keyframes?.filter(k=>k.at>=(clip.sourceOffset??0)&&k.at<=(clip.sourceOffset??0)+clip.duration*rateOf(clip)).map(k=><span key={k.at} title="Transform keyframe" className="pointer-events-none absolute bottom-0 z-[1] h-2 w-2 rotate-45 bg-amber-300" style={{left:((k.at-(clip.sourceOffset??0))/rateOf(clip))*pxPerSec}}/>)}
                        <span aria-hidden="true" className="relative pointer-events-none h-2 w-2 shrink-0 rounded-[2px] ring-1 ring-white/35" style={{ backgroundColor: clip.color }} />
                        <span className="relative pointer-events-none min-w-0 truncate text-[11px] font-medium text-[#F1F3F7]">
                          {clip.compound?'▣ ':''}{clip.title}{clip.compound?' · '+clip.compound.children.length+' clips':''}
                        </span>
                        <span className="relative pointer-events-none shrink-0 pr-2 font-time text-[10px] text-white/85">
                          {shown.duration.toFixed(1)}s
                        </span>
                        {!locked&&!multi&&<><div onPointerDown={e=>startDrag(e,clip,'trim-start')} className="absolute inset-y-0 left-0 w-2 cursor-ew-resize touch-none border-r border-white/20 bg-black/15" title="Trim source in"/><div onPointerDown={e=>startDrag(e,clip,'trim-end')} className="absolute inset-y-0 right-0 w-3 cursor-ew-resize touch-none border-l border-white/20 bg-black/15 hover:bg-black/30" title="Trim source out"/></>}
                      </div>
                    );
                  })}
              </div>
            </div>
          ))}

          {/* Playhead */}
          <div
            className="pointer-events-none absolute inset-y-0 z-40 w-px bg-accent"
            style={{ left: `calc(${LABEL_W} + ${time * pxPerSec}px)` }}
          >
          </div>
        </div>
      </div>
    </section>
  );
}
