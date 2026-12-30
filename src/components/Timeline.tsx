import { useEffect, useMemo, useRef, useState } from 'react';
import ClipMediaPreview from './ClipMediaPreview';
import type { Clip, TrackKind } from '../types';
import {maxDuration,offsetOf,rateOf} from '../lib/composition';
import { MIN_SPLIT_DURATION } from '../lib/clipHistory';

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
}

const TRACKS: { kind: TrackKind; label: string }[] = [
  { kind: 'video', label: 'Video' },
  { kind: 'audio', label: 'Audio' },
  { kind: 'text', label: 'Text' },
  { kind: 'stock', label: 'Stock' },
  { kind: 'graphic', label: 'Graphic' },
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
  mode: 'move' | 'trim' | 'trim-left';
  startX: number;
  origStart: number;
  origDuration: number;
  clip: Clip;
}

export default function Timeline({ clips, setClips, time, setTime, duration, selectedId, onSelect, onSplit, canSplit, onDelete, onRippleDelete, onUndo, onRedo, canUndo, canRedo }: TimelineProps) {
  const [pxPerSec, setPxPerSec] = useState(56);
  const [draft, setDraft] = useState<{id: string; start: number; duration: number; sourceOffset?:number} | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const [viewport,setViewport]=useState({left:0,width:1500});
  useEffect(()=>{const el=scrollRef.current;if(!el)return;const update=()=>setViewport({left:el.scrollLeft,width:el.clientWidth});
    const resize=new ResizeObserver(update);resize.observe(el);el.addEventListener('scroll',update,{passive:true});update();return()=>{resize.disconnect();el.removeEventListener('scroll',update)}},[]);
  const total = useMemo(() => {
    const clipEnd = clips.reduce((m, c) => Math.max(m, c.start + c.duration), 0);
    return Math.max(duration, clipEnd, 10);
  }, [clips, duration]);

  const width = Math.ceil(total * pxPerSec);
  const selected = clips.find((c) => c.id === selectedId) ?? null;

  const tickStep = pxPerSec >= 90 ? 1 : pxPerSec >= 45 ? 2 : 5;
  const beginVisible=Math.max(0,(viewport.left-300)/pxPerSec);
  const endVisible=(viewport.left+viewport.width+300)/pxPerSec;
  const ticks = useMemo(() => {
    const out: number[] = [];
    for (let t = Math.floor(beginVisible/tickStep)*tickStep; t <= Math.min(total,endVisible); t += tickStep) out.push(t);
    return out;
  }, [total, tickStep, beginVisible,endVisible]);

  function startDrag(e: React.PointerEvent, clip: Clip, mode: 'move' | 'trim' | 'trim-left') {
    if (!e.isPrimary || e.button !== 0 || dragRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    onSelect(clip.id);
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      id: clip.id, pointerId: e.pointerId, mode, startX: e.clientX,
      origStart: clip.start, origDuration: clip.duration, clip,
    };
  }

  function dragPosition(e: React.PointerEvent) {
    const d = dragRef.current;
    if (!d || e.pointerId !== d.pointerId) return null;
    const dx = e.clientX - d.startX;
    const dt = dx / pxPerSec;
    if (Math.abs(dx) < 2) return {id: d.id, start: d.origStart, duration: d.origDuration};
    if(d.mode==='move')return {id:d.id,start:clamp(snap(d.origStart+dt),0,Math.max(0,total-d.origDuration)),duration:d.origDuration};
    if(d.mode==='trim-left'){
      const hasSource=!!(d.clip.src||d.clip.mediaKey);
      const change=clamp(snap(d.origStart+dt)-d.origStart,Math.max(-d.origStart,hasSource?-offsetOf(d.clip)/rateOf(d.clip):-Infinity),d.origDuration-Math.min(MIN_CLIP,d.origDuration));
      return {id:d.id,start:d.origStart+change,duration:d.origDuration-change,...(hasSource?{sourceOffset:offsetOf(d.clip)+change*rateOf(d.clip)}:{})};
    }
    return {id:d.id,start:d.origStart,duration:clamp(snap(d.origDuration+dt),Math.min(MIN_CLIP,d.origDuration),Math.max(Math.min(MIN_CLIP,d.origDuration),Math.min(total-d.origStart,maxDuration(d.clip))))};
  }

  function updateDrag(e: React.PointerEvent) {
    const next = dragPosition(e);
    if (next) setDraft(next);
  }

  function finishDrag(e: React.PointerEvent) {
    const next = dragPosition(e);
    if (!next) return;
    dragRef.current = null;
    setDraft(null);
    // One undoable change per completed gesture, regardless of pointermove count.
    setClips(prev => prev.map(clip => clip.id !== next.id ? clip : {...clip, start: next.start, duration: next.duration,...(next.sourceOffset!==undefined?{sourceOffset:next.sourceOffset}:{})}));
  }

  function cancelDrag(e: React.PointerEvent) {
    if (dragRef.current?.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setDraft(null);
  }

  function seekFromEvent(e: React.PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    setTime(snap(clamp((e.clientX - rect.left) / pxPerSec, 0, total)));
  }

  return (
    <section className="flex h-full min-h-0 min-w-0 flex-col bg-timeline text-ink-primary">
      {/* Toolbar */}
      <div className="timeline-toolbar flex min-h-10 shrink-0 flex-wrap items-center gap-2 border-b border-border-subtle bg-toolbar px-2 py-1">
        <span className="text-[13px] font-semibold text-ink-primary">Timeline</span>
        <span className="timecode whitespace-nowrap rounded-sm bg-surface-raised px-2 py-0.5 text-ink-secondary">
          {fmt(time)} / {fmt(total)}
        </span>
        <button type="button" onClick={onUndo} disabled={!canUndo} title="Undo (Ctrl/Cmd+Z)" className="atlas-ghost h-8 whitespace-nowrap text-xs">Undo</button>
        <button type="button" onClick={onRedo} disabled={!canRedo} title="Redo (Ctrl/Cmd+Shift+Z or Ctrl+Y)" className="atlas-ghost h-8 whitespace-nowrap text-xs">Redo</button>
        <button
          type="button"
          onClick={onSplit}
          disabled={!canSplit}
          className="atlas-ghost h-8 whitespace-nowrap text-xs"
          title="Split clip(s) at the playhead"
        >
          Split at playhead
        </button>
        <button
          type="button"
          onClick={onDelete}
          disabled={!selected}
          className="atlas-ghost h-8 whitespace-nowrap text-xs"
        >
          Delete selected
        </button>
        <button type="button" onClick={onRippleDelete} disabled={!selected} className="atlas-ghost h-8 whitespace-nowrap text-xs" title="Delete and close gap on this track">Ripple delete</button>
        {selected && (
          <span className="max-w-56 truncate text-xs text-ink-secondary">
            {selected.title} · {fmt(selected.start)} · {selected.duration.toFixed(1)}s
          </span>
        )}
        <label className="ml-auto flex items-center gap-2 text-xs text-ink-secondary">
          Zoom
          <input
            type="range"
            min={16}
            max={160}
            step={4}
            value={pxPerSec}
            onChange={(e) => setPxPerSec(Number(e.target.value))}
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
          {TRACKS.map(({ kind, label }) => (
            <div key={kind} className="atlas-track-row flex" data-track={kind}>
              <div
                className="atlas-track-header sticky left-0 z-[41] flex shrink-0 items-center border-b border-r border-border-subtle bg-toolbar px-3 text-[12px] font-medium text-ink-secondary"
                style={{ width: LABEL_W }}
              >
                {label}
              </div>
              <div
                className="atlas-track-body relative shrink-0 border-b border-border-subtle"
                style={{ width }}
                onPointerDown={(e) => {
                  if (e.target === e.currentTarget) {
                    onSelect(null);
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
                  .filter((c) => c.track === kind&&(clips.length<150||c.id===selectedId||c.id===draft?.id||(c.start+c.duration>=beginVisible&&c.start<=endVisible)))
                  .map((clip) => {
                    const isSelected = clip.id === selectedId;
                    const shown = draft?.id === clip.id ? draft : clip;
                    return (
                      <div
                        key={clip.id}
                        data-clip-id={clip.id}
                        data-kind={clip.track}
                        onPointerDown={(e) => startDrag(e, clip, 'move')}
                        role="button"
                        tabIndex={0}
                        aria-label={clip.title}
                        aria-pressed={isSelected}
                        onKeyDown={e => {if(e.key === 'Enter' || e.code === 'Space'){e.preventDefault();e.stopPropagation();onSelect(clip.id)}}}
                        onPointerMove={updateDrag}
                        onPointerUp={finishDrag}
                        onPointerCancel={cancelDrag}
                        onLostPointerCapture={cancelDrag}
                        className={`atlas-timeline-clip absolute inset-y-[3px] flex cursor-grab touch-none select-none items-center gap-1 overflow-hidden rounded-clip border px-1.5 active:cursor-grabbing ${
                          isSelected
                            ? 'z-[2] border-accent ring-1 ring-inset ring-accent'
                            : 'border-transparent hover:border-white/50'
                        }`}
                        style={{
                          left: shown.start * pxPerSec,
                          width: Math.max(14, shown.duration * pxPerSec),
                        }}
                        title={`${clip.title} — drag to move, drag right edge to trim`}
                      >
                        <ClipMediaPreview clip={clip}/>
                        {clip.keyframes?.filter(k=>k.at>=(clip.sourceOffset??0)&&k.at<=(clip.sourceOffset??0)+clip.duration*rateOf(clip)).map(k=><span key={k.at} title="Transform keyframe" className="pointer-events-none absolute bottom-0 z-[1] h-2 w-2 rotate-45 bg-amber-300" style={{left:((k.at-(clip.sourceOffset??0))/rateOf(clip))*pxPerSec}}/>)}
                        <span aria-hidden="true" className="relative pointer-events-none h-2 w-2 shrink-0 rounded-[2px] ring-1 ring-white/35" style={{ backgroundColor: clip.color }} />
                        <span className="relative pointer-events-none min-w-0 truncate text-[11px] font-medium text-[#F1F3F7]">
                          {clip.title}
                        </span>
                        <span className="relative pointer-events-none shrink-0 pr-2 font-time text-[10px] text-white/85">
                          {shown.duration.toFixed(1)}s
                        </span>
                        <div onPointerDown={e=>startDrag(e,clip,'trim-left')} className="absolute inset-y-0 left-0 w-2 cursor-ew-resize touch-none border-r border-white/20 bg-black/15" title="Drag to trim left"/>
                        {/* Trim handle (right edge) */}
                        <div
                          onPointerDown={(e) => startDrag(e, clip, 'trim')}
                          className="absolute inset-y-0 right-0 w-3 cursor-ew-resize touch-none border-l border-white/20 bg-black/15 hover:bg-black/30"
                          title="Drag to trim"
                        />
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
