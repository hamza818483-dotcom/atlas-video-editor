import { useEffect, useMemo, useRef, useState } from 'react';

/**
 * SpeedPanel — constant-rate presets + editable speed-ramp curve.
 *
 * Standalone panel (not wired into App): the parent owns persistence and
 * playback/export. Every edit is reported live through onChange.
 *
 * Curve model: points across the clip, `t` normalized 0..1 (0 = clip start,
 * 1 = clip end) and `rate` the playback speed at that moment (1 = normal).
 * Between points the rate is linearly interpolated — use the exported
 * rateAtTime() from the preview/exporter so what the graph shows is exactly
 * what gets rendered.
 *
 * Pitch: `preservePitch` is reported with every change. When ON the exporter
 * must time-stretch audio without shifting pitch (e.g. ffmpeg `atempo`, or
 * HTMLMediaElement.preservesPitch = true in preview); when OFF the pitch
 * follows the rate (faster = higher/"chipmunk", slower = deeper).
 */

export interface SpeedRampPoint {
  /** Position across the clip, 0..1. */
  t: number;
  /** Playback rate at that position (1 = normal speed). */
  rate: number;
}

export interface SpeedChange {
  points: SpeedRampPoint[];
  /** The constant preset rate, or null when the curve is a real ramp. */
  presetRate: number | null;
  preservePitch: boolean;
}

export interface SpeedPanelProps {
  /** Controlled curve points. Omit for uncontrolled (internal state). */
  points?: SpeedRampPoint[];
  /** Called on every edit (preset, drag, numeric input, pitch toggle). */
  onChange?: (change: SpeedChange) => void;
  /** Optional explicit apply; receives the same payload as onChange. */
  onApply?: (change: SpeedChange) => void;
  /** Clip duration in seconds — enables the output-duration estimate. */
  duration?: number;
  /** Playhead position across the clip, 0..1 — shows the live rate there. */
  playhead01?: number;
  /** Controlled pitch-preserve flag. Omit for uncontrolled. */
  preservePitch?: boolean;
  onPreservePitchChange?: (preservePitch: boolean) => void;
}

/** Constant-rate presets shown as buttons. */
export const SPEED_RATE_PRESETS: readonly number[] = [0.5, 0.75, 1, 1.25, 1.5, 2];

export const MIN_RATE = 0.1;
export const MAX_RATE = 4;

/** Named ramp curves (points across the clip, t 0..1). */
export const SPEED_RAMP_PRESETS: Record<string, SpeedRampPoint[]> = {
  Flat: [
    { t: 0, rate: 1 },
    { t: 1, rate: 1 },
  ],
  'Slow dip': [
    { t: 0, rate: 1 },
    { t: 0.3, rate: 0.5 },
    { t: 0.7, rate: 0.5 },
    { t: 1, rate: 1 },
  ],
  'Ramp up': [
    { t: 0, rate: 0.5 },
    { t: 0.5, rate: 1 },
    { t: 1, rate: 2 },
  ],
  'Ramp down': [
    { t: 0, rate: 2 },
    { t: 0.5, rate: 1 },
    { t: 1, rate: 0.5 },
  ],
  Pulse: [
    { t: 0, rate: 2 },
    { t: 0.35, rate: 0.5 },
    { t: 0.65, rate: 0.5 },
    { t: 1, rate: 2 },
  ],
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round2 = (v: number) => Math.round(v * 100) / 100;

/** Sorted, clamped copy of the points; never mutates the input. */
export function normalizeSpeedPoints(points: SpeedRampPoint[]): SpeedRampPoint[] {
  return [...points]
    .filter((p) => Number.isFinite(p.t) && Number.isFinite(p.rate))
    .map((p) => ({ t: clamp(p.t, 0, 1), rate: clamp(p.rate, MIN_RATE, MAX_RATE) }))
    .sort((a, b) => a.t - b.t);
}

/**
 * Playback rate at a normalized position `t01` (0..1 across the clip).
 * Linear interpolation between points; outside the first/last point the
 * nearest point's rate holds. Empty curve = normal speed (1).
 */
export function rateAtTime(points: SpeedRampPoint[], t01: number): number {
  const pts = normalizeSpeedPoints(points);
  if (!pts.length) return 1;
  const t = clamp(Number.isFinite(t01) ? t01 : 0, 0, 1);
  if (t <= pts[0].t) return pts[0].rate;
  const last = pts[pts.length - 1];
  if (t >= last.t) return last.rate;
  const i = pts.findIndex((p, idx) => t >= p.t && t < pts[idx + 1].t);
  const a = pts[i];
  const b = pts[i + 1];
  return a.rate + ((b.rate - a.rate) * (t - a.t)) / Math.max(0.0001, b.t - a.t);
}

/** Same as rateAtTime, but takes seconds within a clip of `durationSeconds`. */
export function rateAtTimeSeconds(
  points: SpeedRampPoint[],
  timeSeconds: number,
  durationSeconds: number,
): number {
  if (!(durationSeconds > 0)) return rateAtTime(points, 0);
  return rateAtTime(points, timeSeconds / durationSeconds);
}

/**
 * Output duration (seconds) after applying the ramp to a clip of
 * `durationSeconds`: integrates dt / rate(t) across the clip.
 */
export function rampedDuration(points: SpeedRampPoint[], durationSeconds: number): number {
  if (!(durationSeconds > 0)) return 0;
  const steps = 200;
  let total = 0;
  for (let i = 0; i < steps; i += 1) {
    total += 1 / rateAtTime(points, (i + 0.5) / steps);
  }
  return (total / steps) * durationSeconds;
}

/** The constant rate if the curve is flat, else null. */
export function flatRate(points: SpeedRampPoint[]): number | null {
  const pts = normalizeSpeedPoints(points);
  if (!pts.length) return 1;
  return pts.every((p) => Math.abs(p.rate - pts[0].rate) < 0.001) ? pts[0].rate : null;
}

const fmtRate = (rate: number) => `${round2(rate)}×`;

// SVG plot area (viewBox 0 0 300 120), same geometry style as CanvasStage.
const PX = { x0: 34, x1: 292, y0: 10, y1: 100 };
const GRID_RATES = [0.5, 1, 1.5, 2, 3, 4];

export default function SpeedPanel({
  points: controlledPoints,
  onChange,
  onApply,
  duration,
  playhead01,
  preservePitch: controlledPitch,
  onPreservePitchChange,
}: SpeedPanelProps) {
  const [internalPoints, setInternalPoints] = useState<SpeedRampPoint[]>(
    () => SPEED_RAMP_PRESETS.Flat.map((p) => ({ ...p })),
  );
  const [internalPitch, setInternalPitch] = useState(true);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const points = useMemo(
    () => normalizeSpeedPoints(controlledPoints ?? internalPoints),
    [controlledPoints, internalPoints],
  );
  const preservePitch = controlledPitch ?? internalPitch;
  const activePreset = flatRate(points);
  const liveRate = playhead01 !== undefined ? rateAtTime(points, playhead01) : null;
  const outputDuration = duration ? rampedDuration(points, duration) : null;

  const emit = (nextPoints: SpeedRampPoint[], nextPitch = preservePitch) => {
    const normalized = normalizeSpeedPoints(nextPoints);
    if (controlledPoints === undefined) setInternalPoints(normalized);
    onChange?.({ points: normalized, presetRate: flatRate(normalized), preservePitch: nextPitch });
  };

  // Keep the internal copy in step if the parent later controls the panel.
  useEffect(() => {
    if (controlledPoints !== undefined) setInternalPoints(normalizeSpeedPoints(controlledPoints));
  }, [controlledPoints]);

  const applyPresetRate = (rate: number) =>
    emit([
      { t: 0, rate },
      { t: 1, rate },
    ]);

  const applyRampPreset = (name: string) =>
    emit(SPEED_RAMP_PRESETS[name].map((p) => ({ ...p })));

  const togglePitch = () => {
    const next = !preservePitch;
    if (controlledPitch === undefined) setInternalPitch(next);
    onPreservePitchChange?.(next);
    onChange?.({ points, presetRate: activePreset, preservePitch: next });
  };

  // ---- curve editing -------------------------------------------------------
  const toSvg = (p: SpeedRampPoint) => ({
    x: PX.x0 + p.t * (PX.x1 - PX.x0),
    y: PX.y1 - (p.rate / MAX_RATE) * (PX.y1 - PX.y0),
  });

  const fromPointer = (e: React.PointerEvent): SpeedRampPoint => {
    const r = svgRef.current!.getBoundingClientRect();
    const vx = ((e.clientX - r.left) / r.width) * 300;
    const vy = ((e.clientY - r.top) / r.height) * 120;
    return {
      t: round2(clamp((vx - PX.x0) / (PX.x1 - PX.x0), 0, 1)),
      rate: round2(clamp(((PX.y1 - vy) / (PX.y1 - PX.y0)) * MAX_RATE, MIN_RATE, MAX_RATE)),
    };
  };

  const onGraphDown = (e: React.PointerEvent, index?: number) => {
    e.stopPropagation();
    let idx = index;
    if (idx === undefined) {
      const p = fromPointer(e);
      const next = normalizeSpeedPoints([...points, p]);
      idx = next.findIndex((q) => q.t === p.t && q.rate === p.rate);
      emit(next);
    }
    setDragIndex(idx);
    svgRef.current?.setPointerCapture(e.pointerId);
  };

  const onGraphMove = (e: React.PointerEvent) => {
    if (dragIndex === null || !points[dragIndex]) return;
    const p = fromPointer(e);
    const next = points.map((q, i) => {
      if (i !== dragIndex) return q;
      const isEnd = i === 0 || i === points.length - 1;
      return {
        // End points keep their t so the curve always spans the clip.
        t: isEnd ? q.t : clamp(p.t, points[i - 1].t + 0.02, points[i + 1].t - 0.02),
        rate: p.rate,
      };
    });
    emit(next);
  };

  const removePoint = (index: number) => {
    if (points.length <= 2 || index === 0 || index === points.length - 1) return;
    emit(points.filter((_, i) => i !== index));
  };

  const editPoint = (index: number, patch: Partial<SpeedRampPoint>) => {
    emit(points.map((q, i) => (i === index ? { ...q, ...patch } : q)));
  };

  const polyline = points.map((p) => { const s = toSvg(p); return `${s.x},${s.y}`; }).join(' ');
  const playheadX = playhead01 !== undefined ? PX.x0 + clamp(playhead01, 0, 1) * (PX.x1 - PX.x0) : null;

  return (
    <section className="card w-full max-w-md p-5" aria-label="Speed panel">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-bold text-gray-900 dark:text-gray-100">Speed · গতি</h2>
          <p className="mt-0.5 text-[12px] text-gray-500 dark:text-gray-400">
            Constant rate or a ramp curve across the clip
          </p>
        </div>
        <span className="rounded-full bg-orange-50 px-2.5 py-1 text-[11px] font-semibold text-[#a53e13] dark:bg-[#181A1F] dark:text-[#FF8A50]">
          {liveRate !== null
            ? `now ${fmtRate(liveRate)}`
            : activePreset !== null
              ? fmtRate(activePreset)
              : 'ramp'}
        </span>
      </header>

      {/* Constant-rate presets */}
      <div className="mt-5">
        <h3 className="text-[12px] font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          Speed presets
        </h3>
        <div className="mt-2 grid grid-cols-6 gap-1.5" role="group" aria-label="Speed presets">
          {SPEED_RATE_PRESETS.map((rate) => {
            const active = activePreset !== null && Math.abs(activePreset - rate) < 0.001;
            return (
              <button
                key={rate}
                type="button"
                onClick={() => applyPresetRate(rate)}
                aria-pressed={active}
                className={`min-h-[40px] rounded-xl border text-[13px] font-bold tabular-nums transition-colors ${
                  active
                    ? 'border-[#FF8A50] bg-[#FF8A50] text-[#20140D]'
                    : 'border-gray-200 bg-white text-gray-700 hover:border-[#FF8A50] dark:border-[#26282E] dark:bg-[#14161A] dark:text-gray-300'
                }`}
              >
                {fmtRate(rate)}
              </button>
            );
          })}
        </div>
        <p className="mt-1.5 text-[11px] text-gray-500 dark:text-gray-400">
          0.5× slow motion · 1× normal · 2× fast. Picking one flattens the curve below.
        </p>
      </div>

      {/* Ramp curve */}
      <div className="mt-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[12px] font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            Ramp curve
          </h3>
          <span className="text-[11px] text-gray-500 dark:text-gray-400">
            drag points · click graph adds · double-click removes
          </span>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Ramp presets">
          {Object.keys(SPEED_RAMP_PRESETS).map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => applyRampPreset(name)}
              className="min-h-[32px] rounded-full bg-gray-100 px-3 text-[12px] font-bold text-gray-600 transition-colors hover:bg-orange-50 hover:text-[#a53e13] dark:bg-[#181A1F] dark:text-gray-300"
            >
              {name}
            </button>
          ))}
        </div>

        <svg
          ref={svgRef}
          viewBox="0 0 300 120"
          role="img"
          aria-label={`Speed ramp graph, ${points.length} points${activePreset !== null ? `, flat at ${fmtRate(activePreset)}` : ''}`}
          className="mt-2 w-full touch-none select-none rounded-xl border border-gray-200 bg-gray-50 dark:border-[#26282E] dark:bg-[#181A1F]"
          onPointerDown={(e) => onGraphDown(e)}
          onPointerMove={onGraphMove}
          onPointerUp={() => setDragIndex(null)}
          onPointerCancel={() => setDragIndex(null)}
        >
          {GRID_RATES.map((rate) => {
            const y = PX.y1 - (rate / MAX_RATE) * (PX.y1 - PX.y0);
            return (
              <g key={rate}>
                <line
                  x1={PX.x0} x2={PX.x1} y1={y} y2={y}
                  stroke="currentColor" strokeWidth={rate === 1 ? 1 : 0.5}
                  className={rate === 1 ? 'text-gray-400 dark:text-gray-500' : 'text-gray-200 dark:text-[#26282E]'}
                />
                <text x={PX.x0 - 4} y={y + 3} textAnchor="end" fontSize="8" className="fill-gray-500 dark:fill-gray-400">
                  {rate}×
                </text>
              </g>
            );
          })}
          {playheadX !== null && (
            <line x1={playheadX} x2={playheadX} y1={PX.y0} y2={PX.y1} stroke="#FF8A50" strokeWidth="1" strokeDasharray="3 3" />
          )}
          <polyline points={polyline} fill="none" stroke="#FF8A50" strokeWidth="2" strokeLinejoin="round" />
          {points.map((p, i) => {
            const s = toSvg(p);
            return (
              <circle
                key={`${i}-${p.t}`}
                cx={s.x}
                cy={s.y}
                r={dragIndex === i ? 7 : 5.5}
                fill="#FF8A50"
                stroke="#fff"
                strokeWidth="1.5"
                className="cursor-grab active:cursor-grabbing"
                onPointerDown={(e) => onGraphDown(e, i)}
                onDoubleClick={() => removePoint(i)}
              >
                <title>{`${Math.round(p.t * 100)}% · ${fmtRate(p.rate)}`}</title>
              </circle>
            );
          })}
          <text x={PX.x0} y={PX.y1 + 14} fontSize="8" className="fill-gray-500 dark:fill-gray-400">start</text>
          <text x={PX.x1} y={PX.y1 + 14} textAnchor="end" fontSize="8" className="fill-gray-500 dark:fill-gray-400">end</text>
        </svg>

        {/* Numeric point list — precise alternative to dragging */}
        <ul className="mt-2 space-y-1.5" aria-label="Ramp points">
          {points.map((p, i) => (
            <li
              key={`${i}-${p.t}`}
              className="flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-2.5 py-1.5 dark:border-[#26282E] dark:bg-[#14161A]"
            >
              <span className="w-6 text-[11px] font-bold text-gray-400">P{i + 1}</span>
              <label className="flex items-center gap-1 text-[11px] text-gray-500 dark:text-gray-400">
                at
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={1}
                  value={Math.round(p.t * 100)}
                  disabled={i === 0 || i === points.length - 1}
                  onChange={(e) => editPoint(i, { t: clamp(Number(e.target.value) / 100, 0, 1) })}
                  aria-label={`Point ${i + 1} position percent`}
                  className="w-14 rounded-md border border-gray-200 bg-gray-50 px-1.5 py-1 text-[12px] font-semibold tabular-nums text-gray-900 disabled:opacity-50 dark:border-[#26282E] dark:bg-[#181A1F] dark:text-gray-100"
                />
                %
              </label>
              <label className="flex items-center gap-1 text-[11px] text-gray-500 dark:text-gray-400">
                rate
                <input
                  type="number"
                  min={MIN_RATE}
                  max={MAX_RATE}
                  step={0.05}
                  value={p.rate}
                  onChange={(e) => editPoint(i, { rate: clamp(Number(e.target.value) || 1, MIN_RATE, MAX_RATE) })}
                  aria-label={`Point ${i + 1} rate`}
                  className="w-16 rounded-md border border-gray-200 bg-gray-50 px-1.5 py-1 text-[12px] font-semibold tabular-nums text-gray-900 dark:border-[#26282E] dark:bg-[#181A1F] dark:text-gray-100"
                />
                ×
              </label>
              <button
                type="button"
                onClick={() => removePoint(i)}
                disabled={points.length <= 2 || i === 0 || i === points.length - 1}
                aria-label={`Remove point ${i + 1}`}
                className="ml-auto flex h-7 w-7 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-gray-400"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </li>
          ))}
        </ul>

        {duration !== undefined && outputDuration !== null && (
          <p className="mt-2 text-[12px] text-gray-600 dark:text-gray-300">
            Clip {round2(duration)}s →{' '}
            <span className="font-bold text-gray-900 dark:text-gray-100">{round2(outputDuration)}s</span>{' '}
            after speed ({outputDuration < duration ? 'shorter' : outputDuration > duration ? 'longer' : 'same length'})
          </p>
        )}
      </div>

      {/* Pitch preserve */}
      <div className="mt-5 flex items-start justify-between gap-3 rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-3 dark:border-[#26282E] dark:bg-[#181A1F]">
        <div>
          <p id="speed-pitch-label" className="text-[13px] font-semibold text-gray-900 dark:text-gray-100">
            Preserve pitch · পিচ ঠিক রাখো
          </p>
          <p className="mt-0.5 text-[11px] leading-snug text-gray-500 dark:text-gray-400">
            {preservePitch
              ? 'On: voice pitch stays natural at any speed — audio is time-stretched (atempo / preservesPitch), so 0.5× does not sound deep and 2× does not sound chipmunk.'
              : 'Off: pitch follows speed — faster sounds higher, slower sounds deeper. Turn on for speech; off can suit music/effects ramps.'}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={preservePitch}
          aria-labelledby="speed-pitch-label"
          onClick={togglePitch}
          className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${preservePitch ? 'bg-[#FF8A50]' : 'bg-gray-300 dark:bg-[#26282E]'}`}
        >
          <span
            aria-hidden="true"
            className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${preservePitch ? 'left-[22px]' : 'left-0.5'}`}
          />
        </button>
      </div>

      <p className="mt-4 rounded-xl bg-gray-900 px-3.5 py-3 text-[11px] leading-relaxed text-gray-200">
        <span className="font-semibold text-white">Export note:</span> preview and export must
        read the same curve via <span className="font-semibold text-white">rateAtTime(points, t)</span>{' '}
        and apply pitch-preserve {preservePitch ? 'on' : 'off'} to the audio, otherwise the
        rendered speed/pitch will not match this graph. Below 1×, slow motion is smoothest
        from high-fps source or optical-flow frame blending.
      </p>

      {onApply && (
        <button
          type="button"
          onClick={() => onApply({ points, presetRate: activePreset, preservePitch })}
          className="btn mt-3 w-full"
        >
          Apply {activePreset !== null ? fmtRate(activePreset) : 'speed ramp'}
        </button>
      )}
    </section>
  );
}
