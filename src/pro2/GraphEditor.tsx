import { useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';

/**
 * GraphEditor — After Effects style value-graph easing editor.
 *
 * Drag the two cubic-bezier control handles on the SVG graph (or click the
 * graph to move the nearest handle, or focus a handle and use arrow keys),
 * pick an easing preset, watch the preview dot ride the curve, then copy the
 * result as a CSS transition or as an ffmpeg expression. "Add easing" reports
 * the curve to the parent through onAdd as a readable label.
 */

type Points = [number, number, number, number]; // x1, y1, x2, y2

interface Preset {
  name: string;
  desc: string;
  points: Points;
}

const PRESETS: Preset[] = [
  { name: 'Linear', desc: 'Constant speed, no easing', points: [0, 0, 1, 1] },
  { name: 'Ease', desc: 'Browser default ease', points: [0.25, 0.1, 0.25, 1] },
  { name: 'Ease In', desc: 'Slow start, fast finish', points: [0.42, 0, 1, 1] },
  { name: 'Ease Out', desc: 'Fast start, gentle landing', points: [0, 0, 0.58, 1] },
  { name: 'Ease In-Out', desc: 'Slow at both ends', points: [0.42, 0, 0.58, 1] },
  { name: 'Easy Ease', desc: 'AE F9 style, 33% influence both sides', points: [0.33, 0, 0.67, 1] },
  { name: 'Expo Out', desc: 'Explosive start, long settle', points: [0.16, 1, 0.3, 1] },
  { name: 'Quint Out', desc: 'Strong punch-in, soft stop', points: [0.22, 1, 0.36, 1] },
  { name: 'Snap', desc: 'Holds, then whips through', points: [0.83, 0, 0.17, 1] },
  { name: 'Back Out', desc: 'Overshoots past the target, settles back', points: [0.34, 1.56, 0.64, 1] },
  { name: 'Anticipate', desc: 'Pulls back first, then overshoots', points: [0.68, -0.5, 0.27, 1.5] },
  { name: 'Soft Land', desc: 'Slight overshoot, cushioned landing', points: [0.22, 1.2, 0.36, 1] },
];

/* ---------------- bezier math ---------------- */

/** One coordinate of the cubic bezier with endpoints 0 and 1. */
function cubicAt(t: number, a: number, b: number): number {
  const u = 1 - t;
  return 3 * u * u * t * a + 3 * u * t * t * b + t * t * t;
}

function cubicDerivativeAt(t: number, a: number, b: number): number {
  const u = 1 - t;
  return 3 * u * u * a + 6 * u * t * (b - a) + 3 * t * t * (1 - b);
}

/** Eased value y for a given time fraction x (Newton solve, bisection fallback). */
function solveY(x: number, [x1, y1, x2, y2]: Points): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  let t = x;
  for (let i = 0; i < 8; i += 1) {
    const err = cubicAt(t, x1, x2) - x;
    if (Math.abs(err) < 1e-6) break;
    const slope = cubicDerivativeAt(t, x1, x2);
    if (Math.abs(slope) < 1e-6) break;
    t = Math.min(1, Math.max(0, t - err / slope));
  }
  if (Math.abs(cubicAt(t, x1, x2) - x) > 1e-4) {
    let lo = 0;
    let hi = 1;
    t = x;
    for (let i = 0; i < 32; i += 1) {
      const cx = cubicAt(t, x1, x2);
      if (Math.abs(cx - x) < 1e-6) break;
      if (cx < x) lo = t;
      else hi = t;
      t = (lo + hi) / 2;
    }
  }
  return cubicAt(t, y1, y2);
}

/** Peak dy/dx along the curve — the fastest moment relative to linear. */
function peakSpeed([x1, y1, x2, y2]: Points): number {
  let peak = 0;
  for (let i = 1; i < 200; i += 1) {
    const t = i / 200;
    const dx = cubicDerivativeAt(t, x1, x2);
    if (dx > 1e-4) peak = Math.max(peak, Math.abs(cubicDerivativeAt(t, y1, y2) / dx));
  }
  return peak;
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const round2 = (v: number) => Math.round(v * 100) / 100;

function fmt(n: number): string {
  const s = n.toFixed(3).replace(/\.?0+$/, '');
  return s === '-0' || s === '' ? '0' : s;
}

const bezierCss = (p: Points) => `cubic-bezier(${p.map(fmt).join(', ')})`;

/**
 * ffmpeg has no cubic-bezier easing, so this expression solves the curve with
 * Newton iterations (st/ld/while) and returns eased progress for time `t` in
 * seconds. Works in filters that expose `t` (drawtext, crop, scale eval...).
 * The result may overshoot outside 0-1 for back/anticipate curves.
 */
function ffmpegExpression([x1, y1, x2, y2]: Points, durationMs: number): string {
  const seconds = fmt(durationMs / 1000);
  const xOfU = `(3*pow(1-ld(1),2)*ld(1)*${fmt(x1)}+3*(1-ld(1))*pow(ld(1),2)*${fmt(x2)}+pow(ld(1),3))`;
  const dxOfU = `(3*pow(1-ld(1),2)*${fmt(x1)}+6*(1-ld(1))*ld(1)*${fmt(x2 - x1)}+3*pow(ld(1),2)*${fmt(1 - x2)})`;
  const yOfU = `(3*pow(1-ld(1),2)*ld(1)*${fmt(y1)}+3*(1-ld(1))*pow(ld(1),2)*${fmt(y2)}+pow(ld(1),3))`;
  return (
    `0*st(0,clip(t/${seconds},0,1))+0*st(1,ld(0))+0*st(2,0)` +
    `+0*while(lt(ld(2),8),0*st(3,${xOfU}-ld(0))+0*st(4,${dxOfU})` +
    `+0*st(1,clip(ld(1)-ld(3)/max(ld(4),0.001),0,1))+0*st(2,ld(2)+1))+${yOfU}`
  );
}

/* ---------------- graph geometry ---------------- */

const W = 360;
const H = 300;
const PLOT = { left: 36, right: 16, top: 16, bottom: 32 };
const PLOT_W = W - PLOT.left - PLOT.right;
const PLOT_H = H - PLOT.top - PLOT.bottom;
const Y_MIN = -0.6;
const Y_MAX = 1.6;

const sx = (x: number) => PLOT.left + x * PLOT_W;
const sy = (y: number) => PLOT.top + ((Y_MAX - y) / (Y_MAX - Y_MIN)) * PLOT_H;

function curvePath(points: Points): string {
  const [x1, y1, x2, y2] = points;
  let d = `M ${sx(0).toFixed(1)} ${sy(0).toFixed(1)}`;
  for (let i = 1; i <= 64; i += 1) {
    const t = i / 64;
    d += ` L ${sx(cubicAt(t, x1, x2)).toFixed(1)} ${sy(cubicAt(t, y1, y2)).toFixed(1)}`;
  }
  return d;
}

/** Tiny preset thumbnail path in a 48x32 box (y domain matches the main graph). */
function miniPath([x1, y1, x2, y2]: Points): string {
  const mx = (x: number) => 3 + x * 42;
  const my = (y: number) => 2 + ((Y_MAX - y) / (Y_MAX - Y_MIN)) * 28;
  let d = `M ${mx(0).toFixed(1)} ${my(0).toFixed(1)}`;
  for (let i = 1; i <= 32; i += 1) {
    const t = i / 32;
    d += ` L ${mx(cubicAt(t, x1, x2)).toFixed(1)} ${my(cubicAt(t, y1, y2)).toFixed(1)}`;
  }
  return d;
}

/** Number field that keeps the user's raw text while focused (so "0." can be typed). */
function CoordInput({
  value,
  min,
  max,
  label,
  labelClass,
  onCommit,
}: {
  value: number;
  min: number;
  max: number;
  label: string;
  labelClass: string;
  onCommit: (value: number) => void;
}) {
  const [text, setText] = useState(fmt(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setText(fmt(value));
  }, [value, focused]);

  return (
    <label className="flex flex-col gap-1">
      <span className={`text-[10px] font-semibold uppercase tracking-wide ${labelClass}`}>{label}</span>
      <input
        type="number"
        step={0.01}
        min={min}
        max={max}
        value={text}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          setText(fmt(value));
        }}
        onChange={(e) => {
          setText(e.target.value);
          const parsed = Number.parseFloat(e.target.value);
          if (!Number.isNaN(parsed)) onCommit(parsed);
        }}
        aria-label={`Control point coordinate ${label}`}
        className="w-full rounded-md border border-[#26282E] bg-[#181A1F] px-2 py-1.5 text-xs tabular-nums text-gray-100 outline-none transition focus:border-[#FF8A50]"
      />
    </label>
  );
}

/* ---------------- component ---------------- */

export default function GraphEditor({ onAdd }: { onAdd?: (t: string) => void }) {
  const [points, setPoints] = useState<Points>(PRESETS[5].points); // Easy Ease
  const [duration, setDuration] = useState(600);
  const [dragging, setDragging] = useState<1 | 2 | null>(null);
  const [copied, setCopied] = useState<'css' | 'ffmpeg' | null>(null);
  const [added, setAdded] = useState(false);
  const [progress, setProgress] = useState(0);
  const [playing, setPlaying] = useState<boolean>(
    () => typeof window === 'undefined' || !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const [restartKey, setRestartKey] = useState(0);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<1 | 2 | null>(null);
  const progressRef = useRef(0);
  const copyTimerRef = useRef<number | null>(null);

  const activePreset = useMemo(
    () =>
      PRESETS.find((preset) => preset.points.every((v, i) => Math.abs(v - points[i]) < 0.001))?.name ??
      'Custom',
    [points],
  );

  const eased = useMemo(() => solveY(progress, points), [progress, points]);
  const peak = useMemo(() => peakSpeed(points), [points]);
  const overshoot = useMemo(() => {
    let max = 1;
    let min = 0;
    for (let i = 0; i <= 100; i += 1) {
      const y = cubicAt(i / 100, points[1], points[3]);
      max = Math.max(max, y);
      min = Math.min(min, y);
    }
    return Math.max(max - 1, -min);
  }, [points]);

  const cssText = `transition: all ${duration}ms ${bezierCss(points)};`;
  const ffmpegText = ffmpegExpression(points, duration);

  /* preview loop: play, hold briefly at the end, repeat */
  useEffect(() => {
    if (!playing) return undefined;
    const cycle = duration + 450;
    const start = performance.now() - progressRef.current * duration;
    let raf = 0;
    const tick = (now: number) => {
      const elapsed = (now - start) % cycle;
      const p = Math.min(elapsed / duration, 1);
      progressRef.current = p;
      setProgress(p);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, duration, restartKey]);

  useEffect(
    () => () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    },
    [],
  );

  const updatePoints = (next: Points) => {
    setPoints(next);
    setAdded(false);
  };

  /* ---------------- dragging ---------------- */

  const dataFromEvent = (e: ReactPointerEvent<SVGSVGElement>): { x: number; y: number } | null => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return null;
    const vx = ((e.clientX - rect.left) / rect.width) * W;
    const vy = ((e.clientY - rect.top) / rect.height) * H;
    return {
      x: (vx - PLOT.left) / PLOT_W,
      y: Y_MAX - ((vy - PLOT.top) / PLOT_H) * (Y_MAX - Y_MIN),
    };
  };

  const applyDrag = (which: 1 | 2, e: ReactPointerEvent<SVGSVGElement>) => {
    const data = dataFromEvent(e);
    if (!data) return;
    const x = round2(clamp(data.x, 0, 1));
    const y = round2(clamp(data.y, Y_MIN, Y_MAX));
    const next: Points = [...points];
    if (which === 1) {
      next[0] = x;
      next[1] = y;
    } else {
      next[2] = x;
      next[3] = y;
    }
    updatePoints(next);
  };

  const onPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    const data = dataFromEvent(e);
    if (!data) return;
    const dist = (hx: number, hy: number) => (data.x - hx) ** 2 + ((data.y - hy) / 2.2) ** 2;
    const which: 1 | 2 = dist(points[0], points[1]) <= dist(points[2], points[3]) ? 1 : 2;
    dragRef.current = which;
    setDragging(which);
    e.currentTarget.setPointerCapture(e.pointerId);
    applyDrag(which, e);
  };

  const onPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (dragRef.current !== null) applyDrag(dragRef.current, e);
  };

  const endDrag = () => {
    dragRef.current = null;
    setDragging(null);
  };

  const onHandleKey = (which: 1 | 2) => (e: ReactKeyboardEvent<SVGCircleElement>) => {
    const step = e.shiftKey ? 0.1 : 0.01;
    const next: Points = [...points];
    const xi = which === 1 ? 0 : 2;
    const yi = which === 1 ? 1 : 3;
    if (e.key === 'ArrowLeft') next[xi] = round2(clamp(next[xi] - step, 0, 1));
    else if (e.key === 'ArrowRight') next[xi] = round2(clamp(next[xi] + step, 0, 1));
    else if (e.key === 'ArrowUp') next[yi] = round2(clamp(next[yi] + step, Y_MIN, Y_MAX));
    else if (e.key === 'ArrowDown') next[yi] = round2(clamp(next[yi] - step, Y_MIN, Y_MAX));
    else return;
    e.preventDefault();
    updatePoints(next);
  };

  /* ---------------- actions ---------------- */

  const copy = async (kind: 'css' | 'ffmpeg', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(kind);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopied(null), 1600);
  };

  const add = () => {
    onAdd?.(`Graph Easing ${activePreset} ${bezierCss(points)} ${duration}ms`);
    setAdded(true);
  };

  const restart = () => {
    progressRef.current = 0;
    setProgress(0);
    setRestartKey((k) => k + 1);
    setPlaying(true);
  };

  const scrub = (value: number) => {
    setPlaying(false);
    progressRef.current = value;
    setProgress(value);
  };

  const setCoord = (index: number, value: number) => {
    const next: Points = [...points];
    next[index] = index % 2 === 0 ? clamp(value, 0, 1) : clamp(value, -1, 2);
    updatePoints(next);
  };

  const [x1, y1, x2, y2] = points;
  const gridY = [-0.5, 0, 0.5, 1, 1.5];
  const gridX = [0, 0.25, 0.5, 0.75, 1];

  const handle = (which: 1 | 2, hx: number, hy: number, color: string) => (
    <g key={which}>
      <circle cx={sx(hx)} cy={sy(hy)} r={16} fill="transparent" />
      <circle
        cx={sx(hx)}
        cy={sy(hy)}
        r={dragging === which ? 8.5 : 7}
        fill="#14161A"
        stroke={color}
        strokeWidth={2.5}
        tabIndex={0}
        role="slider"
        aria-label={`Control point ${which}, x ${fmt(hx)}, y ${fmt(hy)}. Arrow keys move it.`}
        aria-valuetext={`x ${fmt(hx)}, y ${fmt(hy)}`}
        onKeyDown={onHandleKey(which)}
        className="cursor-grab outline-none focus-visible:stroke-white active:cursor-grabbing"
        style={{ transition: 'r 120ms ease' }}
      />
      <circle cx={sx(hx)} cy={sy(hy)} r={2.2} fill={color} pointerEvents="none" />
    </g>
  );

  return (
    <section
      aria-label="Graph editor"
      className="flex w-full flex-col gap-3 rounded-lg border border-[#26282E] bg-[#14161A] p-4 text-gray-100"
    >
      <header className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-bold tracking-tight">Graph Editor</h2>
          <p className="truncate text-[11px] text-gray-500">Value graph — drag the handles to shape the ease</p>
        </div>
        <span className="shrink-0 rounded-full bg-[#26282E] px-2 py-0.5 text-[11px] font-semibold text-[#FF8A50]">
          {activePreset}
        </span>
      </header>

      {/* presets */}
      <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4" role="group" aria-label="Easing presets">
        {PRESETS.map((preset) => {
          const active = preset.name === activePreset;
          return (
            <button
              key={preset.name}
              type="button"
              title={`${preset.desc} — ${bezierCss(preset.points)}`}
              aria-pressed={active}
              onClick={() => updatePoints([...preset.points])}
              className={`flex flex-col items-center gap-0.5 rounded-md border px-1 py-1.5 transition ${
                active
                  ? 'border-[#FF8A50] bg-[#FF8A50]/10'
                  : 'border-[#26282E] bg-[#181A1F] hover:border-[#3A3D45]'
              }`}
            >
              <svg viewBox="0 0 48 32" className="h-7 w-11" aria-hidden="true">
                <line x1={3} y1={2 + ((Y_MAX - 0) / (Y_MAX - Y_MIN)) * 28} x2={45} y2={2 + ((Y_MAX - 0) / (Y_MAX - Y_MIN)) * 28} stroke="#26282E" strokeWidth={1} />
                <line x1={3} y1={2 + ((Y_MAX - 1) / (Y_MAX - Y_MIN)) * 28} x2={45} y2={2 + ((Y_MAX - 1) / (Y_MAX - Y_MIN)) * 28} stroke="#26282E" strokeWidth={1} />
                <path d={miniPath(preset.points)} fill="none" stroke={active ? '#FF8A50' : '#9BA0AA'} strokeWidth={1.8} strokeLinecap="round" />
              </svg>
              <span className={`text-[10px] font-semibold leading-none ${active ? 'text-[#FF8A50]' : 'text-gray-400'}`}>
                {preset.name}
              </span>
            </button>
          );
        })}
      </div>

      {/* graph */}
      <div className="overflow-hidden rounded-md border border-[#26282E] bg-[#101114]">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="block w-full touch-none select-none"
          role="img"
          aria-label={`Easing curve ${bezierCss(points)}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          {/* grid */}
          {gridY.map((gy) => (
            <g key={`gy-${gy}`}>
              <line
                x1={PLOT.left}
                y1={sy(gy)}
                x2={W - PLOT.right}
                y2={sy(gy)}
                stroke={gy === 0 || gy === 1 ? '#33363E' : '#1E2026'}
                strokeWidth={1}
              />
              <text x={PLOT.left - 5} y={sy(gy) + 3} textAnchor="end" fontSize={9} fill="#6B6F78">
                {fmt(gy)}
              </text>
            </g>
          ))}
          {gridX.map((gx) => (
            <g key={`gx-${gx}`}>
              <line x1={sx(gx)} y1={PLOT.top} x2={sx(gx)} y2={H - PLOT.bottom} stroke="#1E2026" strokeWidth={1} />
              <text x={sx(gx)} y={H - PLOT.bottom + 14} textAnchor="middle" fontSize={9} fill="#6B6F78">
                {fmt(gx)}
              </text>
            </g>
          ))}
          <text x={W - PLOT.right} y={H - 4} textAnchor="end" fontSize={9} fill="#6B6F78">
            time
          </text>
          <text x={6} y={PLOT.top - 4} fontSize={9} fill="#6B6F78">
            value
          </text>

          {/* linear reference */}
          <line x1={sx(0)} y1={sy(0)} x2={sx(1)} y2={sy(1)} stroke="#3A3D45" strokeWidth={1} strokeDasharray="3 4" />

          {/* fill under curve down to value 0 */}
          <path d={`${curvePath(points)} L ${sx(1)} ${sy(0)} L ${sx(0)} ${sy(0)} Z`} fill="#FF8A50" opacity={0.08} />

          {/* playhead */}
          <line x1={sx(progress)} y1={PLOT.top} x2={sx(progress)} y2={H - PLOT.bottom} stroke="#F2F3F5" strokeWidth={1} opacity={0.25} />

          {/* handle arms */}
          <line x1={sx(0)} y1={sy(0)} x2={sx(x1)} y2={sy(y1)} stroke="#FF8A50" strokeWidth={1.2} strokeDasharray="4 3" opacity={0.8} />
          <line x1={sx(1)} y1={sy(1)} x2={sx(x2)} y2={sy(y2)} stroke="#7DD3FC" strokeWidth={1.2} strokeDasharray="4 3" opacity={0.8} />

          {/* curve */}
          <path d={curvePath(points)} fill="none" stroke="#FF8A50" strokeWidth={2.5} strokeLinecap="round" />

          {/* endpoints */}
          <circle cx={sx(0)} cy={sy(0)} r={3.5} fill="#F2F3F5" />
          <circle cx={sx(1)} cy={sy(1)} r={3.5} fill="#F2F3F5" />

          {/* preview dot on the curve */}
          <circle cx={sx(progress)} cy={sy(clamp(eased, Y_MIN, Y_MAX))} r={5} fill="#FFFFFF" stroke="#FF8A50" strokeWidth={2} pointerEvents="none" />

          {handle(1, x1, y1, '#FF8A50')}
          {handle(2, x2, y2, '#7DD3FC')}
        </svg>
      </div>

      {/* preview track */}
      <div className="rounded-md border border-[#26282E] bg-[#181A1F] px-3 py-2.5">
        <div className="relative h-8" aria-hidden="true">
          <div className="absolute left-[8%] right-[8%] top-1/2 h-px -translate-y-1/2 bg-[#33363E]" />
          <div className="absolute left-[8%] top-1/2 h-2.5 w-px -translate-y-1/2 bg-[#3A3D45]" />
          <div className="absolute right-[8%] top-1/2 h-2.5 w-px -translate-y-1/2 bg-[#3A3D45]" />
          {/* linear ghost dot */}
          <div
            className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-gray-500"
            style={{ left: `${8 + progress * 84}%` }}
          />
          {/* eased dot */}
          <div
            className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#FF8A50] shadow-[0_0_10px_rgba(255,138,80,0.55)]"
            style={{ left: `${8 + clamp(eased, -0.09, 1.09) * 84}%` }}
          />
        </div>
        <div className="mt-1 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            aria-label={playing ? 'Pause preview' : 'Play preview'}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#26282E] bg-[#101114] text-gray-200 transition hover:border-[#3A3D45]"
          >
            {playing ? (
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true">
                <rect x={6} y={5} width={4} height={14} rx={1} />
                <rect x={14} y={5} width={4} height={14} rx={1} />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true">
                <path d="M8 5.5v13l11-6.5z" />
              </svg>
            )}
          </button>
          <button
            type="button"
            onClick={restart}
            aria-label="Restart preview"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#26282E] bg-[#101114] text-gray-200 transition hover:border-[#3A3D45]"
          >
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden="true">
              <path d="M3 12a9 9 0 1 0 2.6-6.3" />
              <path d="M3 4v5h5" />
            </svg>
          </button>
          <input
            type="range"
            min={0}
            max={1000}
            value={Math.round(progress * 1000)}
            onChange={(e) => scrub(Number(e.target.value) / 1000)}
            aria-label="Scrub preview time"
            className="min-w-0 flex-1 accent-[#FF8A50]"
          />
          <span className="shrink-0 text-[11px] tabular-nums text-gray-400">
            {Math.round(progress * 100)}% time · {Math.round(eased * 100)}% value
          </span>
        </div>
        <div className="mt-2 flex items-center gap-2">
          <label htmlFor="graph-editor-duration" className="shrink-0 text-[11px] font-semibold uppercase tracking-wide text-gray-500">
            Duration
          </label>
          <input
            id="graph-editor-duration"
            type="range"
            min={150}
            max={2000}
            step={50}
            value={duration}
            onChange={(e) => setDuration(Number(e.target.value))}
            className="min-w-0 flex-1 accent-[#FF8A50]"
          />
          <span className="w-14 shrink-0 text-right text-[11px] tabular-nums text-gray-300">{duration} ms</span>
        </div>
      </div>

      {/* numeric points + AE style readouts */}
      <div className="grid grid-cols-4 gap-1.5">
        {(['x1', 'y1', 'x2', 'y2'] as const).map((label, i) => (
          <CoordInput
            key={label}
            label={label}
            labelClass={i < 2 ? 'text-[#FF8A50]' : 'text-[#7DD3FC]'}
            value={points[i]}
            min={i % 2 === 0 ? 0 : -1}
            max={i % 2 === 0 ? 1 : 2}
            onCommit={(value) => setCoord(i, value)}
          />
        ))}
      </div>

      <dl className="grid grid-cols-4 gap-1.5 text-center">
        {[
          ['Out influence', `${Math.round(x1 * 100)}%`],
          ['In influence', `${Math.round((1 - x2) * 100)}%`],
          ['Peak speed', peak > 10 ? '>10x' : `${peak.toFixed(2)}x`],
          ['Overshoot', overshoot > 0.005 ? `${Math.round(overshoot * 100)}%` : 'None'],
        ].map(([label, value]) => (
          <div key={label} className="rounded-md border border-[#26282E] bg-[#181A1F] px-1 py-1.5">
            <dd className="text-xs font-bold tabular-nums text-gray-100">{value}</dd>
            <dt className="mt-0.5 text-[9px] font-semibold uppercase tracking-wide text-gray-500">{label}</dt>
          </div>
        ))}
      </dl>

      {/* copy outputs */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-stretch gap-1.5">
          <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap rounded-md border border-[#26282E] bg-[#101114] px-2.5 py-2 text-[11px] text-gray-300">
            {cssText}
          </code>
          <button
            type="button"
            onClick={() => void copy('css', cssText)}
            className="shrink-0 rounded-md border border-[#26282E] bg-[#181A1F] px-3 text-xs font-semibold text-gray-200 transition hover:border-[#FF8A50] hover:text-[#FF8A50]"
          >
            {copied === 'css' ? 'Copied' : 'Copy CSS'}
          </button>
        </div>
        <div className="flex items-stretch gap-1.5">
          <code
            title={ffmpegText}
            className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap rounded-md border border-[#26282E] bg-[#101114] px-2.5 py-2 text-[11px] text-gray-300"
          >
            {ffmpegText}
          </code>
          <button
            type="button"
            onClick={() => void copy('ffmpeg', ffmpegText)}
            className="shrink-0 rounded-md border border-[#26282E] bg-[#181A1F] px-3 text-xs font-semibold text-gray-200 transition hover:border-[#FF8A50] hover:text-[#FF8A50]"
          >
            {copied === 'ffmpeg' ? 'Copied' : 'Copy ffmpeg'}
          </button>
        </div>
        <p className="text-[10px] leading-snug text-gray-500">
          ffmpeg expression returns eased progress for time t in seconds (filters that expose t, e.g. drawtext or
          crop). Wrap it in clip(...,0,1) if the filter must stay inside 0-1.
        </p>
      </div>

      <button
        type="button"
        onClick={add}
        className="h-9 rounded-md bg-[#FF8A50] text-[13px] font-bold text-[#20140D] transition hover:brightness-110 active:scale-[0.99]"
      >
        {added ? 'Easing added' : `Add easing — ${bezierCss(points)}`}
      </button>
    </section>
  );
}
