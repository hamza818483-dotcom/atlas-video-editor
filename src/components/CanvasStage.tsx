import { useEffect, useMemo, useRef, useState } from 'react';
import type { Clip, TrackKind } from '../types';

/**
 * CanvasStage — self-contained preview stage editor.
 *
 * Props (all optional except time):
 *   time   playhead seconds (drives keyframe interpolation + playhead lines)
 *   clips  timeline clips to show as layers / timeline blocks
 *   onAdd  called when "+ Layer" adds a layer, e.g. App's add(title, track)
 *
 * Internal only: layer transforms, z-order, keyframes, speed ramp and
 * multi-selection live in this component; nothing here edits App state.
 */

export interface CanvasStageProps {
  time: number;
  clips?: Clip[];
  onAdd?: (title: string, track?: TrackKind) => void;
}

export type CanvasEasing = 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out' | 'hold';

export interface CanvasKeyframe {
  id: string;
  layerId: string;
  time: number;
  x: number; // % of stage width
  y: number; // % of stage height
  scale: number; // 1 = 100%
  opacity: number; // 0..1
  easing: CanvasEasing; // easing into the NEXT keyframe
}

interface Layer {
  id: string;
  title: string;
  track: TrackKind;
  color: string;
  x: number;
  y: number;
  w: number;
  h: number;
  scale: number;
  opacity: number;
  visible: boolean;
}

interface Transform {
  x: number;
  y: number;
  scale: number;
  opacity: number;
}

interface SpeedPoint {
  t: number; // 0..1 across the clip
  speed: number; // 0.1..4
}

const EASINGS: CanvasEasing[] = ['linear', 'ease-in', 'ease-out', 'ease-in-out', 'hold'];
const MAX_SPEED = 4;
const uid = () => Math.random().toString(36).slice(2, 9);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round2 = (v: number) => Math.round(v * 100) / 100;

function ease(kind: CanvasEasing, t: number): number {
  switch (kind) {
    case 'ease-in':
      return t * t;
    case 'ease-out':
      return 1 - (1 - t) * (1 - t);
    case 'ease-in-out':
      return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    case 'hold':
      return 0;
    default:
      return t;
  }
}

/** Interpolated transform for a layer at `time`; falls back to its base transform. */
function transformAt(layer: Layer, keyframes: CanvasKeyframe[], time: number): Transform {
  const base: Transform = { x: layer.x, y: layer.y, scale: layer.scale, opacity: layer.opacity };
  const kfs = keyframes.filter((k) => k.layerId === layer.id).sort((a, b) => a.time - b.time);
  if (!kfs.length) return base;
  if (time <= kfs[0].time) return { ...kfs[0] };
  const last = kfs[kfs.length - 1];
  if (time >= last.time) return { ...last };
  const i = kfs.findIndex((k, idx) => time >= k.time && time < kfs[idx + 1].time);
  const a = kfs[i];
  const b = kfs[i + 1];
  const f = ease(a.easing, (time - a.time) / Math.max(0.0001, b.time - a.time));
  const mix = (u: number, v: number) => u + (v - u) * f;
  return { x: mix(a.x, b.x), y: mix(a.y, b.y), scale: mix(a.scale, b.scale), opacity: mix(a.opacity, b.opacity) };
}

function defaultLayer(clip: Clip, index: number): Layer {
  const base = { id: clip.id, title: clip.title, track: clip.track, color: clip.color || '#3f3f46', scale: 1, opacity: 1, visible: true };
  if (clip.track === 'video') return { ...base, x: 0, y: 0, w: 100, h: 100 };
  if (clip.track === 'text') return { ...base, x: 8, y: 78, w: 84, h: 14 };
  if (clip.track === 'graphic') return { ...base, x: 10, y: 56, w: 80, h: 20 };
  // stock / anything else: staggered inset card
  const off = (index % 3) * 6;
  return { ...base, x: 12 + off, y: 10 + off, w: 64, h: 36 };
}

const MOCK_CLIPS: Clip[] = [
  { id: 'mock-video', track: 'video', title: 'Speaker', start: 0, duration: 12, color: '#1f2937' },
  { id: 'mock-stock', track: 'stock', title: 'Stock', start: 4, duration: 8, color: '#16a34a' },
  { id: 'mock-graphic', track: 'graphic', title: 'Cards', start: 10, duration: 8, color: '#d97706' },
  { id: 'mock-text', track: 'text', title: 'Subtitle', start: 0, duration: 18, color: '#ea580c' },
];

const SPEED_PRESETS: Record<string, SpeedPoint[]> = {
  '1×': [
    { t: 0, speed: 1 },
    { t: 1, speed: 1 },
  ],
  Slow: [
    { t: 0, speed: 1 },
    { t: 0.3, speed: 0.4 },
    { t: 0.7, speed: 0.4 },
    { t: 1, speed: 1 },
  ],
  Ramp: [
    { t: 0, speed: 0.5 },
    { t: 0.5, speed: 1 },
    { t: 1, speed: 3 },
  ],
  Pulse: [
    { t: 0, speed: 2.5 },
    { t: 0.35, speed: 0.4 },
    { t: 0.65, speed: 0.4 },
    { t: 1, speed: 2.5 },
  ],
};

const SHORTCUTS: [string, string][] = [
  ['Drag', 'Move media'],
  ['Corner drag', 'Resize (Shift = keep ratio)'],
  ['Shift + click', 'Multi-select'],
  ['Drag on timeline', 'Box select'],
  ['F / Shift+F / C', 'Fit / Fill / Centre'],
  ['K', 'Add keyframe'],
  ['[ / ]', 'Send back / Bring front'],
  ['← ↑ ↓ →', 'Nudge (Shift = ×5)'],
  ['+ / −', 'Scale'],
  ['Ctrl+A', 'Select all'],
  ['Esc', 'Clear selection'],
  ['?', 'Shortcuts help'],
];

const btn =
  'rounded-md border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs font-medium text-zinc-300 shadow-sm transition-colors hover:border-zinc-600 hover:bg-zinc-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/60 active:bg-zinc-700/60 disabled:pointer-events-none disabled:opacity-40';
const label = 'text-[11px] font-semibold uppercase tracking-[0.08em] text-zinc-500';

export default function CanvasStage({ time, clips, onAdd }: CanvasStageProps) {
  const sourceClips = clips ?? MOCK_CLIPS;
  const mediaClips = useMemo(() => sourceClips.filter((c) => c.track !== 'audio'), [sourceClips]);
  const duration = Math.max(10, time, ...sourceClips.map((c) => c.start + c.duration));

  const [layers, setLayers] = useState<Layer[]>(() => mediaClips.map(defaultLayer));
  const [selectedId, setSelectedId] = useState<string | null>(() => mediaClips[mediaClips.length - 1]?.id ?? null);
  const [multi, setMulti] = useState<Set<string>>(new Set());
  const [keyframes, setKeyframes] = useState<CanvasKeyframe[]>([]);
  const [easing, setEasing] = useState<CanvasEasing>('ease-in-out');
  const [speed, setSpeed] = useState<SpeedPoint[]>(SPEED_PRESETS.Pulse);
  const [showHelp, setShowHelp] = useState(false);
  const [box, setBox] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const timelineRef = useRef<HTMLDivElement | null>(null);
  const speedSvgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{
    mode: 'move' | 'resize' | 'box' | 'speed';
    corner?: string;
    startX: number;
    startY: number;
    orig: Map<string, Layer>;
    baseMulti?: Set<string>;
    speedIndex?: number;
  } | null>(null);

  // Keep layers in sync with the clips prop, preserving transforms/z-order by id.
  useEffect(() => {
    setLayers((prev) => {
      const ids = mediaClips.map((c) => c.id);
      if (prev.length === ids.length && prev.every((l) => ids.includes(l.id))) {
        return prev.map((l) => {
          const c = mediaClips.find((m) => m.id === l.id)!;
          return l.title === c.title && l.color === (c.color || l.color) ? l : { ...l, title: c.title, color: c.color || l.color };
        });
      }
      const kept = prev.filter((l) => ids.includes(l.id));
      const added = mediaClips.filter((c) => !prev.some((l) => l.id === c.id)).map((c, i) => defaultLayer(c, kept.length + i));
      return [...kept, ...added];
    });
  }, [mediaClips]);

  const selected = layers.find((l) => l.id === selectedId) ?? null;
  const selectedKfs = keyframes.filter((k) => k.layerId === selectedId).sort((a, b) => a.time - b.time);
  const rendered = (layer: Layer) => transformAt(layer, keyframes, time);

  /**
   * Apply a transform patch. If the layer already has keyframes, the edit is
   * written into a keyframe at the playhead (auto-key), so dragging while
   * animated does what the user sees.
   */
  const applyTransform = (id: string, patch: Partial<Layer & Transform>) => {
    setLayers((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
    setKeyframes((prev) => {
      if (!prev.some((k) => k.layerId === id)) return prev;
      const layer = layers.find((l) => l.id === id);
      if (!layer) return prev;
      const now = { ...transformAt(layer, prev, time), ...patch };
      const existing = prev.find((k) => k.layerId === id && Math.abs(k.time - time) < 0.05);
      if (existing) return prev.map((k) => (k.id === existing.id ? { ...k, ...now } : k));
      return [...prev, { id: uid(), layerId: id, time: round2(time), easing, ...now }];
    });
  };

  const select = (id: string, additive: boolean) => {
    setSelectedId(id);
    setMulti((prev) => {
      if (!additive) return new Set([id]);
      const next = new Set(prev);
      if (next.has(id) && next.size > 1) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // ---- stage drag / resize -------------------------------------------------
  const stagePct = (dxPx: number, dyPx: number) => {
    const r = stageRef.current?.getBoundingClientRect();
    if (!r) return { dx: 0, dy: 0 };
    return { dx: (dxPx / r.width) * 100, dy: (dyPx / r.height) * 100 };
  };

  const onLayerDown = (e: React.PointerEvent, layer: Layer) => {
    e.stopPropagation();
    const additive = e.shiftKey || e.metaKey || e.ctrlKey;
    const wasMulti = multi.has(layer.id) && multi.size > 1;
    if (!wasMulti) select(layer.id, additive);
    else setSelectedId(layer.id);
    const ids = wasMulti ? [...multi] : additive ? [...new Set([...multi, layer.id])] : [layer.id];
    dragRef.current = {
      mode: 'move',
      startX: e.clientX,
      startY: e.clientY,
      orig: new Map(layers.filter((l) => ids.includes(l.id)).map((l) => [l.id, { ...l, ...rendered(l) }])),
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const onHandleDown = (e: React.PointerEvent, layer: Layer, corner: string) => {
    e.stopPropagation();
    dragRef.current = {
      mode: 'resize',
      corner,
      startX: e.clientX,
      startY: e.clientY,
      orig: new Map([[layer.id, { ...layer, ...rendered(layer) }]]),
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const onStageMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag || (drag.mode !== 'move' && drag.mode !== 'resize')) return;
    const { dx, dy } = stagePct(e.clientX - drag.startX, e.clientY - drag.startY);
    for (const [id, o] of drag.orig) {
      if (drag.mode === 'move') {
        applyTransform(id, { x: round2(o.x + dx), y: round2(o.y + dy) });
      } else {
        const c = drag.corner!;
        let { x, y, w, h } = o;
        if (c.includes('e')) w = o.w + dx;
        if (c.includes('s')) h = o.h + dy;
        if (c.includes('w')) {
          w = o.w - dx;
          x = o.x + dx;
        }
        if (c.includes('n')) {
          h = o.h - dy;
          y = o.y + dy;
        }
        if (e.shiftKey && o.w > 0 && o.h > 0) {
          // keep aspect ratio: drive height from width
          const ratio = o.h / o.w;
          h = w * ratio;
          if (c.includes('n')) y = o.y + o.h - h;
        }
        w = clamp(w, 6, 400);
        h = clamp(h, 4, 400);
        applyTransform(id, { x: round2(x), y: round2(y), w: round2(w), h: round2(h) });
      }
    }
  };

  const endDrag = () => {
    dragRef.current = null;
  };

  // ---- Fit / Fill / Centre --------------------------------------------------
  const fitFillCentre = (mode: 'fit' | 'fill' | 'centre') => {
    if (!selected) return;
    const t = rendered(selected);
    if (mode === 'centre') {
      applyTransform(selected.id, { x: round2((100 - selected.w) / 2), y: round2((100 - selected.h) / 2) });
      return;
    }
    const ratio = selected.h / Math.max(1, selected.w); // h per unit w, in stage %
    let w: number;
    let h: number;
    if (mode === 'fit') {
      w = Math.min(96, 96 / ratio);
      h = w * ratio;
    } else {
      w = Math.max(100, 100 / ratio);
      h = w * ratio;
    }
    applyTransform(selected.id, {
      x: round2((100 - w) / 2),
      y: round2((100 - h) / 2),
      w: round2(w),
      h: round2(h),
      scale: 1,
      opacity: t.opacity,
    });
  };

  // ---- z-order ---------------------------------------------------------------
  const moveLayer = (id: string, dir: 1 | -1) => {
    setLayers((prev) => {
      const i = prev.findIndex((l) => l.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  };

  const addLayer = () => {
    const n = layers.length + 1;
    const title = `Layer ${n}`;
    const layer: Layer = {
      id: uid(),
      title,
      track: 'graphic',
      color: '#7c3aed',
      x: 20,
      y: 30,
      w: 60,
      h: 24,
      scale: 1,
      opacity: 1,
      visible: true,
    };
    setLayers((prev) => [...prev, layer]);
    select(layer.id, false);
    onAdd?.(title, 'graphic');
  };

  // ---- keyframes ---------------------------------------------------------------
  const addKeyframe = () => {
    if (!selected) return;
    const now = rendered(selected);
    setKeyframes((prev) => {
      const existing = prev.find((k) => k.layerId === selected.id && Math.abs(k.time - time) < 0.05);
      if (existing) return prev.map((k) => (k.id === existing.id ? { ...k, ...now, easing } : k));
      return [...prev, { id: uid(), layerId: selected.id, time: round2(time), easing, ...now }];
    });
  };

  const changeEasing = (next: CanvasEasing) => {
    setEasing(next);
    // If a keyframe sits at the playhead, retime its outgoing easing too.
    setKeyframes((prev) =>
      prev.map((k) => (k.layerId === selectedId && Math.abs(k.time - time) < 0.05 ? { ...k, easing: next } : k)),
    );
  };

  // ---- speed ramp ----------------------------------------------------------------
  const speedAt = (t01: number) => {
    const pts = [...speed].sort((a, b) => a.t - b.t);
    if (t01 <= pts[0].t) return pts[0].speed;
    if (t01 >= pts[pts.length - 1].t) return pts[pts.length - 1].speed;
    const i = pts.findIndex((p, idx) => t01 >= p.t && t01 < pts[idx + 1].t);
    const a = pts[i];
    const b = pts[i + 1];
    return a.speed + ((b.speed - a.speed) * (t01 - a.t)) / Math.max(0.0001, b.t - a.t);
  };

  // SVG plot area (viewBox 0 0 300 110)
  const PX = { x0: 30, x1: 292, y0: 8, y1: 92 };
  const toSvg = (p: SpeedPoint) => ({
    x: PX.x0 + p.t * (PX.x1 - PX.x0),
    y: PX.y1 - (p.speed / MAX_SPEED) * (PX.y1 - PX.y0),
  });
  const fromPointer = (e: React.PointerEvent): SpeedPoint => {
    const r = speedSvgRef.current!.getBoundingClientRect();
    const vx = ((e.clientX - r.left) / r.width) * 300;
    const vy = ((e.clientY - r.top) / r.height) * 110;
    return {
      t: clamp((vx - PX.x0) / (PX.x1 - PX.x0), 0, 1),
      speed: round2(clamp(((PX.y1 - vy) / (PX.y1 - PX.y0)) * MAX_SPEED, 0.1, MAX_SPEED)),
    };
  };

  const onSpeedDown = (e: React.PointerEvent, index?: number) => {
    e.stopPropagation();
    let idx = index;
    if (idx === undefined) {
      const p = fromPointer(e);
      const next = [...speed, p].sort((a, b) => a.t - b.t);
      idx = next.indexOf(p);
      setSpeed(next);
    }
    dragRef.current = { mode: 'speed', startX: e.clientX, startY: e.clientY, orig: new Map(), speedIndex: idx };
    speedSvgRef.current?.setPointerCapture(e.pointerId);
  };

  const onSpeedMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag || drag.mode !== 'speed' || drag.speedIndex === undefined) return;
    const p = fromPointer(e);
    setSpeed((prev) => {
      const sorted = [...prev].sort((a, b) => a.t - b.t);
      const i = drag.speedIndex!;
      if (!sorted[i]) return prev;
      const isEnd = i === 0 || i === sorted.length - 1;
      sorted[i] = { t: isEnd ? sorted[i].t : clamp(p.t, sorted[i - 1].t + 0.02, sorted[i + 1].t - 0.02), speed: p.speed };
      return sorted;
    });
  };

  const removeSpeedPoint = (index: number) => {
    setSpeed((prev) => {
      const sorted = [...prev].sort((a, b) => a.t - b.t);
      if (sorted.length <= 2 || index === 0 || index === sorted.length - 1) return prev;
      return sorted.filter((_, i) => i !== index);
    });
  };

  // ---- timeline drag-box multi-select (mock) --------------------------------------
  const onTimelineDown = (e: React.PointerEvent) => {
    const r = timelineRef.current!.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    dragRef.current = {
      mode: 'box',
      startX: x,
      startY: y,
      orig: new Map(),
      baseMulti: e.shiftKey ? new Set(multi) : new Set(),
    };
    setBox({ x0: x, y0: y, x1: x, y1: y });
    if (!e.shiftKey) setMulti(new Set());
    timelineRef.current?.setPointerCapture(e.pointerId);
  };

  const onTimelineMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag || drag.mode !== 'box' || !timelineRef.current) return;
    const r = timelineRef.current.getBoundingClientRect();
    const next = { x0: drag.startX, y0: drag.startY, x1: e.clientX - r.left, y1: e.clientY - r.top };
    setBox(next);
    const [bx0, bx1] = [Math.min(next.x0, next.x1), Math.max(next.x0, next.x1)];
    const [by0, by1] = [Math.min(next.y0, next.y1), Math.max(next.y0, next.y1)];
    const hit = new Set<string>(drag.baseMulti);
    timelineRef.current.querySelectorAll<HTMLElement>('[data-block-id]').forEach((el) => {
      const b = el.getBoundingClientRect();
      const left = b.left - r.left;
      const top = b.top - r.top;
      if (left < bx1 && left + b.width > bx0 && top < by1 && top + b.height > by0) hit.add(el.dataset.blockId!);
    });
    setMulti(hit);
    if (hit.size) setSelectedId([...hit][hit.size - 1]);
  };

  const onTimelineUp = () => {
    dragRef.current = null;
    setBox(null);
  };

  // ---- shortcuts (only while focus is inside this component) -----------------------
  const onKeyDown = (e: React.KeyboardEvent) => {
    const el = e.target as HTMLElement;
    if (/INPUT|TEXTAREA|SELECT/.test(el.tagName) || el.isContentEditable) return;
    const key = e.key.toLowerCase();
    const handled = () => {
      e.preventDefault();
      e.stopPropagation();
    };
    if (key === '?') {
      handled();
      setShowHelp((v) => !v);
    } else if (key === 'escape') {
      handled();
      setMulti(new Set());
      setSelectedId(null);
      setShowHelp(false);
    } else if ((e.ctrlKey || e.metaKey) && key === 'a') {
      handled();
      setMulti(new Set(layers.map((l) => l.id)));
    } else if (!selected) {
      return;
    } else if (key === 'f' && e.shiftKey) {
      handled();
      fitFillCentre('fill');
    } else if (key === 'f') {
      handled();
      fitFillCentre('fit');
    } else if (key === 'c') {
      handled();
      fitFillCentre('centre');
    } else if (key === 'k') {
      handled();
      addKeyframe();
    } else if (key === '[') {
      handled();
      moveLayer(selected.id, -1);
    } else if (key === ']') {
      handled();
      moveLayer(selected.id, 1);
    } else if (key === '+' || key === '=') {
      handled();
      applyTransform(selected.id, { scale: round2(clamp(rendered(selected).scale + 0.05, 0.1, 4)) });
    } else if (key === '-') {
      handled();
      applyTransform(selected.id, { scale: round2(clamp(rendered(selected).scale - 0.05, 0.1, 4)) });
    } else if (key.startsWith('arrow')) {
      handled();
      const step = e.shiftKey ? 5 : 1;
      const t = rendered(selected);
      const ids = multi.size > 1 ? [...multi] : [selected.id];
      for (const id of ids) {
        const layer = layers.find((l) => l.id === id);
        if (!layer) continue;
        const lt = id === selected.id ? t : rendered(layer);
        applyTransform(id, {
          x: round2(lt.x + (key === 'arrowright' ? step : key === 'arrowleft' ? -step : 0)),
          y: round2(lt.y + (key === 'arrowdown' ? step : key === 'arrowup' ? -step : 0)),
        });
      }
    }
  };

  const selT = selected ? rendered(selected) : null;
  const sortedSpeed = [...speed].sort((a, b) => a.t - b.t);
  const playhead01 = clamp(time / duration, 0, 1);

  return (
    <div
      className="select-none rounded-xl border border-zinc-800/80 bg-zinc-950 p-3 text-zinc-100 shadow-[0_8px_30px_rgba(0,0,0,0.35)] outline-none ring-1 ring-white/[0.03] transition-colors focus:border-zinc-700"
      tabIndex={0}
      onKeyDown={onKeyDown}
      aria-label="Canvas stage. Press question mark for shortcuts."
    >
      {/* header */}
      <div className="mb-3 flex items-center gap-2 border-b border-zinc-800/70 pb-2.5">
        <span className="text-sm font-semibold">Canvas</span>
        <span className="rounded-md bg-zinc-900 px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-zinc-400 ring-1 ring-zinc-800">{time.toFixed(1)}s</span>
        {multi.size > 1 && <span className="rounded bg-orange-500/20 px-1.5 py-0.5 text-[11px] text-orange-300">{multi.size} selected</span>}
        <div className="ml-auto flex gap-1.5">
          <button type="button" className={btn} onClick={addLayer}>
            + Layer
          </button>
          <button type="button" className={btn} onClick={() => setShowHelp((v) => !v)} aria-expanded={showHelp} title="Shortcuts (?)">
            ?
          </button>
        </div>
      </div>

      {showHelp && (
        <div className="mb-3 grid grid-cols-2 gap-x-4 gap-y-1 rounded-lg border border-zinc-800/80 bg-zinc-900/60 p-3 text-xs shadow-inner sm:grid-cols-3">
          {SHORTCUTS.map(([k, what]) => (
            <div key={k} className="flex items-baseline gap-2">
              <kbd className="shrink-0 rounded border border-zinc-700/80 bg-zinc-950 px-1.5 py-0.5 font-mono text-[11px] text-zinc-200 shadow-sm">{k}</kbd>
              <span className="text-zinc-400">{what}</span>
            </div>
          ))}
          <p className="col-span-full mt-1 text-zinc-500">Click the canvas first so shortcuts apply here.</p>
        </div>
      )}

      <div className="grid gap-3 md:grid-cols-[minmax(200px,300px)_1fr]">
        {/* preview stage */}
        <div
          ref={stageRef}
          className="relative mx-auto aspect-[9/16] w-full max-w-[300px] touch-none overflow-hidden rounded-lg bg-zinc-900 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06),0_10px_28px_rgba(0,0,0,0.4)] ring-1 ring-zinc-800"
          style={{
            backgroundImage:
              'linear-gradient(rgba(255,255,255,.05) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.05) 1px,transparent 1px)',
            backgroundSize: '10% 10%',
          }}
          onPointerMove={onStageMove}
          onPointerUp={endDrag}
          onPointerDown={() => {
            setSelectedId(null);
            setMulti(new Set());
          }}
        >
          {layers.map((layer, z) => {
            if (!layer.visible) return null;
            const t = rendered(layer);
            const isSel = layer.id === selectedId;
            const inMulti = multi.has(layer.id);
            return (
              <div
                key={layer.id}
                role="button"
                aria-label={`${layer.title} layer`}
                className="absolute cursor-move touch-none"
                style={{
                  left: `${t.x}%`,
                  top: `${t.y}%`,
                  width: `${layer.w}%`,
                  height: `${layer.h}%`,
                  zIndex: z + 1,
                  opacity: t.opacity,
                  transform: `scale(${t.scale})`,
                  transformOrigin: 'center',
                }}
                onPointerDown={(e) => onLayerDown(e, layer)}
                onPointerMove={onStageMove}
                onPointerUp={endDrag}
              >
                <div
                  className={`flex h-full w-full items-center justify-center overflow-hidden rounded-md px-1 text-center text-[11px] font-semibold text-white/90 ${
                    isSel ? 'outline outline-2 outline-orange-500' : inMulti ? 'outline outline-1 outline-orange-300' : ''
                  }`}
                  style={{ background: `linear-gradient(150deg, ${layer.color}, #09090b 160%)` }}
                >
                  <span className="pointer-events-none truncate">{layer.title}</span>
                </div>
                {isSel &&
                  (['nw', 'ne', 'sw', 'se'] as const).map((corner) => (
                    <div
                      key={corner}
                      aria-label={`Resize ${corner}`}
                      className="absolute z-10 h-3.5 w-3.5 touch-none rounded-sm border border-zinc-900 bg-white shadow"
                      style={{
                        left: corner.includes('w') ? -7 : undefined,
                        right: corner.includes('e') ? -7 : undefined,
                        top: corner.includes('n') ? -7 : undefined,
                        bottom: corner.includes('s') ? -7 : undefined,
                        cursor: corner === 'nw' || corner === 'se' ? 'nwse-resize' : 'nesw-resize',
                      }}
                      onPointerDown={(e) => onHandleDown(e, layer, corner)}
                      onPointerMove={onStageMove}
                      onPointerUp={endDrag}
                    />
                  ))}
              </div>
            );
          })}
          {!layers.length && <div className="absolute inset-0 flex items-center justify-center text-xs text-zinc-500">No layers — + Layer</div>}
        </div>

        {/* controls */}
        <div className="flex min-w-0 flex-col gap-3">
          <div>
            <div className={label}>Layout{selected ? ` · ${selected.title}` : ''}</div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              <button type="button" className={btn} disabled={!selected} onClick={() => fitFillCentre('fit')} title="Fit inside frame (F)">
                Fit
              </button>
              <button type="button" className={btn} disabled={!selected} onClick={() => fitFillCentre('fill')} title="Fill frame (Shift+F)">
                Fill
              </button>
              <button type="button" className={btn} disabled={!selected} onClick={() => fitFillCentre('centre')} title="Centre (C)">
                Centre
              </button>
              {selT && selected && (
                <span className="self-center text-[11px] text-zinc-500">
                  x {Math.round(selT.x)} · y {Math.round(selT.y)} · {Math.round(selected.w)}×{Math.round(selected.h)}
                </span>
              )}
            </div>
            {selected && selT && (
              <div className="mt-2 grid grid-cols-2 gap-3 text-xs text-zinc-400">
                <label>
                  Scale {Math.round(selT.scale * 100)}%
                  <input
                    type="range"
                    min={10}
                    max={300}
                    value={Math.round(selT.scale * 100)}
                    className="w-full cursor-pointer accent-orange-500"
                    onChange={(e) => applyTransform(selected.id, { scale: Number(e.target.value) / 100 })}
                  />
                </label>
                <label>
                  Opacity {Math.round(selT.opacity * 100)}%
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(selT.opacity * 100)}
                    className="w-full cursor-pointer accent-orange-500"
                    onChange={(e) => applyTransform(selected.id, { opacity: Number(e.target.value) / 100 })}
                  />
                </label>
              </div>
            )}
          </div>

          {/* layers / z-order, front first */}
          <div>
            <div className={label}>Layers · front → back</div>
            <ul className="mt-1.5 divide-y divide-zinc-800/70 overflow-hidden rounded-lg border border-zinc-800/80 bg-zinc-900/40">
              {[...layers].reverse().map((layer) => (
                <li
                  key={layer.id}
                  className={`flex items-center gap-1.5 px-2 py-1 text-xs transition-colors ${layer.id === selectedId ? 'bg-zinc-800/80 text-white' : 'text-zinc-300 hover:bg-zinc-900/80'}`}
                >
                  <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: layer.color }} />
                  <button
                    type="button"
                    className="min-w-0 flex-1 truncate text-left"
                    onClick={(e) => select(layer.id, e.shiftKey)}
                  >
                    {layer.title}
                    {multi.has(layer.id) && multi.size > 1 ? ' ✓' : ''}
                  </button>
                  <button type="button" className={btn} title="Bring front (])" onClick={() => moveLayer(layer.id, 1)}>
                    ↑
                  </button>
                  <button type="button" className={btn} title="Send back ([)" onClick={() => moveLayer(layer.id, -1)}>
                    ↓
                  </button>
                  <button
                    type="button"
                    className={btn}
                    title={layer.visible ? 'Hide' : 'Show'}
                    onClick={() => setLayers((prev) => prev.map((l) => (l.id === layer.id ? { ...l, visible: !l.visible } : l)))}
                  >
                    {layer.visible ? '◉' : '○'}
                  </button>
                </li>
              ))}
              {!layers.length && <li className="px-2 py-2 text-xs text-zinc-500">Empty</li>}
            </ul>
          </div>

          {/* keyframes */}
          <div>
            <div className={label}>Keyframes{selected ? ` · ${selected.title}` : ''}</div>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <button type="button" className={btn} disabled={!selected} onClick={addKeyframe} title="Add keyframe at playhead (K)">
                ◆ Add at {time.toFixed(1)}s
              </button>
              <select
                aria-label="Easing"
                className="rounded-md border border-zinc-800 bg-zinc-900 px-2 py-1 text-xs text-zinc-200 shadow-sm transition-colors hover:border-zinc-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/60"
                value={easing}
                onChange={(e) => changeEasing(e.target.value as CanvasEasing)}
              >
                {EASINGS.map((e) => (
                  <option key={e} value={e}>
                    {e}
                  </option>
                ))}
              </select>
              <span className="text-[11px] text-zinc-500">scale · position · opacity</span>
            </div>
            {/* keyframe lane */}
            <div className="relative mt-2 h-5 overflow-hidden rounded-md border border-zinc-800/80 bg-zinc-900/70 shadow-inner">
              <div className="absolute top-0 h-full w-px bg-orange-500" style={{ left: `${playhead01 * 100}%` }} />
              {selectedKfs.map((k) => (
                <span
                  key={k.id}
                  title={`${k.time.toFixed(1)}s · ${k.easing} · scale ${Math.round(k.scale * 100)}% · opacity ${Math.round(k.opacity * 100)}%`}
                  className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 text-[10px] text-amber-400"
                  style={{ left: `${clamp(k.time / duration, 0, 1) * 100}%` }}
                >
                  ◆
                </span>
              ))}
            </div>
            {selectedKfs.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1">
                {selectedKfs.map((k) => (
                  <span key={k.id} className="inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 text-[11px] text-zinc-300">
                    {k.time.toFixed(1)}s {k.easing}
                    <button
                      type="button"
                      aria-label={`Delete keyframe at ${k.time}s`}
                      className="text-zinc-500 hover:text-white"
                      onClick={() => setKeyframes((prev) => prev.filter((x) => x.id !== k.id))}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* speed ramp */}
          <div>
            <div className="flex items-center gap-2">
              <span className={label}>Speed ramp</span>
              <span className="text-[11px] text-zinc-500">
                now {speedAt(playhead01).toFixed(2)}× · drag points · click graph adds · double-click removes
              </span>
              <span className="ml-auto flex gap-1">
                {Object.keys(SPEED_PRESETS).map((name) => (
                  <button key={name} type="button" className={btn} onClick={() => setSpeed(SPEED_PRESETS[name])}>
                    {name}
                  </button>
                ))}
              </span>
            </div>
            <svg
              ref={speedSvgRef}
              viewBox="0 0 300 110"
              className="mt-1.5 w-full touch-none rounded-lg border border-zinc-800/80 bg-zinc-900/70 shadow-inner"
              role="img"
              aria-label="Speed ramp graph"
              onPointerDown={(e) => onSpeedDown(e)}
              onPointerMove={onSpeedMove}
              onPointerUp={endDrag}
            >
              {[0.5, 1, 2, 4].map((s) => {
                const y = PX.y1 - (s / MAX_SPEED) * (PX.y1 - PX.y0);
                return (
                  <g key={s}>
                    <line x1={PX.x0} x2={PX.x1} y1={y} y2={y} stroke={s === 1 ? '#52525b' : '#27272a'} strokeDasharray={s === 1 ? '4 3' : undefined} />
                    <text x={4} y={y + 3} fontSize={9} fill="#71717a">
                      {s}×
                    </text>
                  </g>
                );
              })}
              <polyline
                fill="none"
                stroke="#f97316"
                strokeWidth={2}
                points={sortedSpeed.map((p) => { const s = toSvg(p); return `${s.x},${s.y}`; }).join(' ')}
              />
              <line
                x1={PX.x0 + playhead01 * (PX.x1 - PX.x0)}
                x2={PX.x0 + playhead01 * (PX.x1 - PX.x0)}
                y1={PX.y0}
                y2={PX.y1}
                stroke="#f97316"
                strokeOpacity={0.45}
              />
              {sortedSpeed.map((p, i) => {
                const s = toSvg(p);
                return (
                  <g key={i}>
                    <circle
                      cx={s.x}
                      cy={s.y}
                      r={7}
                      fill="#18181b"
                      stroke="#f97316"
                      strokeWidth={2}
                      className="cursor-grab"
                      onPointerDown={(e) => onSpeedDown(e, i)}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        removeSpeedPoint(i);
                      }}
                    />
                    <text x={s.x} y={s.y - 10} fontSize={9} textAnchor="middle" fill="#d4d4d8">
                      {p.speed.toFixed(p.speed < 1 ? 2 : 1)}×
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      </div>

      {/* timeline mock with drag-box multi-select */}
      <div className="mt-3">
        <div className="flex items-center gap-2">
          <span className={label}>Timeline</span>
          <span className="text-[11px] text-zinc-500">drag empty area to box-select · Shift adds</span>
          {multi.size > 0 && <span className="text-[11px] text-orange-300">{multi.size} selected</span>}
        </div>
        <div
          ref={timelineRef}
          className="relative mt-1.5 touch-none overflow-hidden rounded-lg border border-zinc-800/80 bg-zinc-900/70 p-1.5 shadow-inner"
          onPointerDown={onTimelineDown}
          onPointerMove={onTimelineMove}
          onPointerUp={onTimelineUp}
        >
          <div className="absolute top-0 z-10 h-full w-px bg-orange-500" style={{ left: `calc(${playhead01 * 100}% )` }} />
          {mediaClips.map((clip) => (
            <div key={clip.id} className="relative mb-1 h-6 last:mb-0">
              <button
                type="button"
                data-block-id={clip.id}
                className={`absolute top-0 flex h-6 items-center truncate rounded px-1.5 text-[11px] font-medium text-white ${
                  multi.has(clip.id) ? 'outline outline-2 outline-orange-400' : clip.id === selectedId ? 'outline outline-1 outline-white/70' : ''
                }`}
                style={{
                  left: `${(clip.start / duration) * 100}%`,
                  width: `${Math.max(4, (clip.duration / duration) * 100)}%`,
                  background: clip.color || '#3f3f46',
                }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  select(clip.id, e.shiftKey || e.metaKey || e.ctrlKey);
                }}
              >
                {clip.title}
              </button>
            </div>
          ))}
          {!mediaClips.length && <div className="py-2 text-center text-xs text-zinc-500">No clips</div>}
          {box && (
            <div
              className="pointer-events-none absolute z-20 border border-orange-400 bg-orange-400/15"
              style={{
                left: Math.min(box.x0, box.x1),
                top: Math.min(box.y0, box.y1),
                width: Math.abs(box.x1 - box.x0),
                height: Math.abs(box.y1 - box.y0),
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
