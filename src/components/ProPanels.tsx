import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
import type { FineEasing, FineKeyframe, KeyframeProperty } from './FineControlsPanel';

/**
 * ProPanels — KeyframeGraph, MaskPanel, ColourPanel.
 *
 * Self-contained, props/callbacks only; nothing here edits App state and
 * App.tsx is untouched. Each panel is controlled (`value`/`keyframes` +
 * `onChange`) or uncontrolled (`defaultValue`/`defaultKeyframes`, still
 * reporting through `onChange`), matching FineControlsPanel's pattern.
 *
 * Coordinator wiring (preview element):
 *
 *   const [kfs, setKfs] = useState<ProKeyframe[]>([]);
 *   const [mask, setMask] = useState(DEFAULT_MASK);
 *   const [colour, setColour] = useState(DEFAULT_COLOUR);
 *
 *   <KeyframeGraph keyframes={kfs} onChange={setKfs} time={time}
 *     duration={duration} onSeek={setTime} currentValue={...} />
 *   <MaskPanel value={mask} onChange={setMask} />
 *   <ColourPanel value={colour} onChange={setColour} />
 *
 *   // mount once, anywhere (hidden SVG the colour filter references):
 *   <ColourFilterSvg state={colour} id="atlas-colour" />
 *
 *   <div style={proPreviewStyle({ keyframes: kfs, time, mask, colour })}>
 *     ...preview media...
 *   </div>
 *
 * Units match FineControlsPanel: x/y = px, scale = %, rotation = deg,
 * opacity = %. Mask geometry is % of the element box (centre + size).
 * Colour curves are 0..1 in/out; HSL sliders are hue deg / sat % / light %.
 *
 * Honest limits:
 *  - Preview-only CSS. Export/render must re-implement these values in the
 *    render pipeline; nothing here bakes pixels.
 *  - Mask feather/invert use CSS mask-image gradients (clip-path cannot
 *    feather or invert); hard-edge non-inverted masks use clip-path.
 *  - Colour "lightness" maps to CSS brightness() (CSS has no lightness
 *    filter); curves need the mounted <ColourFilterSvg> for url(#id).
 *  - One mask / one curve set per element; no mask tracking, no per-clip
 *    storage — persistence is the coordinator's job via onChange state.
 */

/* ------------------------------------------------------------------ */
/* Shared helpers                                                      */
/* ------------------------------------------------------------------ */

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round = (v: number, places = 3) => {
  const f = 10 ** places;
  return Math.round(v * f) / f;
};
const uid = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

/* ------------------------------------------------------------------ */
/* Keyframes                                                           */
/* ------------------------------------------------------------------ */

/** FineEasing plus 'hold'. 'cubic-bezier' = the custom `bezier` handles. */
export type ProEasing = FineEasing | 'hold';
export type BezierHandles = [number, number, number, number]; // x1,y1,x2,y2

export interface ProKeyframe {
  id: string;
  property: KeyframeProperty;
  /** Seconds on the timeline. */
  time: number;
  value: number;
  /** Easing of the segment FROM this keyframe TO the next one. */
  easing: ProEasing;
  /** Cubic-bezier control points for the outgoing segment (normalised). */
  bezier?: BezierHandles;
}

export const KEYFRAME_PROPERTIES: Array<{ value: KeyframeProperty; label: string; unit: string }> = [
  { value: 'x', label: 'Position X', unit: 'px' },
  { value: 'y', label: 'Position Y', unit: 'px' },
  { value: 'scale', label: 'Scale', unit: '%' },
  { value: 'rotation', label: 'Rotation', unit: '°' },
  { value: 'opacity', label: 'Opacity', unit: '%' },
];

export const KEYFRAME_DEFAULT_VALUE: Record<KeyframeProperty, number> = {
  x: 0, y: 0, scale: 100, rotation: 0, opacity: 100,
};

export const KEYFRAME_VALUE_RANGE: Record<KeyframeProperty, [number, number]> = {
  x: [-240, 240], y: [-240, 240], scale: [0, 300], rotation: [-180, 180], opacity: [0, 100],
};

export const EASING_PRESETS: Array<{ value: ProEasing; label: string; bezier: BezierHandles | null }> = [
  { value: 'linear', label: 'Linear', bezier: [0, 0, 1, 1] },
  { value: 'ease', label: 'Ease', bezier: [0.25, 0.1, 0.25, 1] },
  { value: 'ease-in', label: 'Ease in', bezier: [0.42, 0, 1, 1] },
  { value: 'ease-out', label: 'Ease out', bezier: [0, 0, 0.58, 1] },
  { value: 'ease-in-out', label: 'Ease in-out', bezier: [0.42, 0, 0.58, 1] },
  { value: 'spring-pop', label: 'Spring pop', bezier: [0.2, 1.4, 0.3, 1] },
  { value: 'hold', label: 'Hold', bezier: null },
  { value: 'cubic-bezier', label: 'Custom bezier', bezier: [0.22, 1, 0.36, 1] },
];

export function easingPresetBezier(easing: ProEasing): BezierHandles | null {
  return EASING_PRESETS.find((p) => p.value === easing)?.bezier ?? null;
}

/** Apply an easing preset to a keyframe (returns a new keyframe). */
export function applyEasingPreset(kf: ProKeyframe, easing: ProEasing): ProKeyframe {
  const bezier = easingPresetBezier(easing);
  return { ...kf, easing, bezier: bezier ? [...bezier] as BezierHandles : kf.bezier };
}

export function createKeyframe(
  property: KeyframeProperty,
  time: number,
  value: number,
  easing: ProEasing = 'ease-out',
): ProKeyframe {
  const bezier = easingPresetBezier(easing);
  return {
    id: uid('kf'), property, time: Math.max(0, time), value, easing,
    bezier: bezier ? [...bezier] as BezierHandles : undefined,
  };
}

export const sortKeyframes = (kfs: ProKeyframe[]): ProKeyframe[] =>
  [...kfs].sort((a, b) => a.time - b.time || a.property.localeCompare(b.property));

/** Lossy bridge to FineControlsPanel's shape (drops bezier; hold -> linear). */
export function toFineKeyframe(kf: ProKeyframe): FineKeyframe {
  return {
    id: kf.id, property: kf.property, time: kf.time, value: kf.value,
    easing: kf.easing === 'hold' ? 'linear' : kf.easing,
  };
}

export function fromFineKeyframe(kf: FineKeyframe): ProKeyframe {
  const bezier = easingPresetBezier(kf.easing);
  return { ...kf, bezier: bezier ? [...bezier] as BezierHandles : undefined };
}

/** y of cubic-bezier(x1,y1,x2,y2) at progress u (solves x(t)=u). */
export function cubicBezierY(bezier: BezierHandles, u: number): number {
  const [x1, y1, x2, y2] = bezier;
  const x = clamp(u, 0, 1);
  if (x === 0 || x === 1) return x;
  const bx = (t: number) => 3 * (1 - t) ** 2 * t * x1 + 3 * (1 - t) * t ** 2 * x2 + t ** 3;
  const by = (t: number) => 3 * (1 - t) ** 2 * t * y1 + 3 * (1 - t) * t ** 2 * y2 + t ** 3;
  const dbx = (t: number) =>
    3 * (1 - t) ** 2 * x1 + 6 * (1 - t) * t * (x2 - x1) + 3 * t ** 2 * (1 - x2);
  let t = x;
  for (let i = 0; i < 8; i++) {
    const err = bx(t) - x;
    if (Math.abs(err) < 1e-6) return by(t);
    const d = dbx(t);
    if (Math.abs(d) < 1e-6) break;
    t = clamp(t - err / d, 0, 1);
  }
  let lo = 0, hi = 1;
  for (let i = 0; i < 32; i++) {
    t = (lo + hi) / 2;
    if (bx(t) < x) lo = t; else hi = t;
  }
  return by(t);
}

/** Eased progress 0..1 (may overshoot for spring/custom) for a segment. */
export function easingProgress(kf: ProKeyframe, u: number): number {
  if (kf.easing === 'hold') return u >= 1 ? 1 : 0;
  const bezier = kf.bezier ?? easingPresetBezier(kf.easing);
  return bezier ? cubicBezierY(bezier, u) : clamp(u, 0, 1);
}

/**
 * Value of `property` at `time`: holds the first/last keyframe value
 * outside the keyframed span, eases between keyframes inside it.
 * Returns `fallback` (default: the property's neutral value) when the
 * property has no keyframes.
 */
export function keyframeValueAtTime(
  keyframes: ProKeyframe[],
  property: KeyframeProperty,
  time: number,
  fallback: number = KEYFRAME_DEFAULT_VALUE[property],
): number {
  const kfs = keyframes.filter((k) => k.property === property).sort((a, b) => a.time - b.time);
  if (!kfs.length) return fallback;
  if (time <= kfs[0].time) return kfs[0].value;
  const last = kfs[kfs.length - 1];
  if (time >= last.time) return last.value;
  const i = kfs.findIndex((k, idx) => time >= k.time && time < kfs[idx + 1].time);
  const a = kfs[i], b = kfs[i + 1];
  const u = (time - a.time) / Math.max(1e-6, b.time - a.time);
  return a.value + (b.value - a.value) * easingProgress(a, u);
}

/** Alias matching the brief's wording. */
export const valueAtTime = keyframeValueAtTime;

export interface TransformBase { x: number; y: number; scale: number; rotation: number; opacity: number }
export const DEFAULT_TRANSFORM_BASE: TransformBase = { x: 0, y: 0, scale: 100, rotation: 0, opacity: 100 };

/** Preview style from keyframes at `time` (unkeyframed props use `base`). */
export function keyframeTransformStyle(
  keyframes: ProKeyframe[],
  time: number,
  base: Partial<TransformBase> = {},
): CSSProperties {
  const b = { ...DEFAULT_TRANSFORM_BASE, ...base };
  const v = (p: KeyframeProperty) => keyframeValueAtTime(keyframes, p, time, b[p]);
  return {
    transform:
      `translate(${round(v('x'), 2)}px, ${round(v('y'), 2)}px) ` +
      `rotate(${round(v('rotation'), 2)}deg) scale(${round(v('scale') / 100, 4)})`,
    transformOrigin: 'center',
    opacity: clamp(v('opacity') / 100, 0, 1),
  };
}
export const keyframePreviewStyle = keyframeTransformStyle;

/* ------------------------------------------------------------------ */
/* Mask                                                                */
/* ------------------------------------------------------------------ */

export type MaskShape = 'rect' | 'circle';

export interface MaskState {
  enabled: boolean;
  shape: MaskShape;
  /** Centre, % of element width/height. */
  x: number;
  y: number;
  /** Size, % of element width/height. */
  width: number;
  height: number;
  /** Feather, % points of soft edge (0 = hard edge). */
  feather: number;
  invert: boolean;
  /** Rect corner radius, % (ignored for circle). */
  cornerRadius: number;
}

export const DEFAULT_MASK: MaskState = {
  enabled: false, shape: 'rect', x: 50, y: 50, width: 70, height: 70,
  feather: 0, invert: false, cornerRadius: 0,
};

/**
 * clip-path for a hard-edge, non-inverted mask; null when clip-path
 * cannot express it (feather > 0 or invert) — use maskStyle then.
 */
export function maskClipPath(mask: MaskState): string | null {
  if (!mask.enabled || mask.feather > 0 || mask.invert) return null;
  if (mask.shape === 'circle') {
    return `ellipse(${round(mask.width / 2, 2)}% ${round(mask.height / 2, 2)}% ` +
      `at ${round(mask.x, 2)}% ${round(mask.y, 2)}%)`;
  }
  const top = clamp(mask.y - mask.height / 2, 0, 100);
  const bottom = clamp(100 - (mask.y + mask.height / 2), 0, 100);
  const left = clamp(mask.x - mask.width / 2, 0, 100);
  const right = clamp(100 - (mask.x + mask.width / 2), 0, 100);
  const roundPart = mask.cornerRadius > 0 ? ` round ${round(mask.cornerRadius, 2)}%` : '';
  return `inset(${round(top, 2)}% ${round(right, 2)}% ${round(bottom, 2)}% ${round(left, 2)}%${roundPart})`;
}

/**
 * Preview style for a mask: clip-path when possible, otherwise
 * mask-image gradients (feather + invert). Spread onto the media element.
 */
export function maskStyle(mask: MaskState): CSSProperties {
  if (!mask.enabled) return {};
  const clipPath = maskClipPath(mask);
  if (clipPath) return { clipPath, WebkitClipPath: clipPath };

  const inside = mask.invert ? 'transparent' : '#000';
  const outside = mask.invert ? '#000' : 'transparent';
  const f = clamp(mask.feather, 0, 50);
  let maskImage: string;
  let composite: string;
  let webkitComposite: string;

  if (mask.shape === 'circle') {
    const innerStop = f > 0 ? `calc(100% - ${round(f, 2)}%)` : '100%';
    maskImage =
      `radial-gradient(ellipse ${round(mask.width / 2, 2)}% ${round(mask.height / 2, 2)}% ` +
      `at ${round(mask.x, 2)}% ${round(mask.y, 2)}%, ${inside} ${innerStop}, ${outside} 100%)`;
    composite = 'add';
    webkitComposite = 'source-over';
  } else {
    const l = mask.x - mask.width / 2, r = mask.x + mask.width / 2;
    const t = mask.y - mask.height / 2, b = mask.y + mask.height / 2;
    const band = (angle: number, lo: number, hi: number) =>
      `linear-gradient(${angle}deg, ${outside} ${round(lo - f, 2)}%, ${inside} ${round(lo + f, 2)}%, ` +
      `${inside} ${round(hi - f, 2)}%, ${outside} ${round(hi + f, 2)}%)`;
    maskImage = `${band(90, l, r)}, ${band(180, t, b)}`;
    // Normal rect = horizontal band AND vertical band; inverted rect =
    // outside-x OR outside-y. Corner radius is lost in gradient mode.
    composite = mask.invert ? 'add' : 'intersect';
    webkitComposite = mask.invert ? 'source-over' : 'source-in';
  }

  return {
    maskImage,
    WebkitMaskImage: maskImage,
    maskRepeat: 'no-repeat',
    WebkitMaskRepeat: 'no-repeat',
    maskComposite: composite,
    WebkitMaskComposite: webkitComposite,
  } as CSSProperties;
}
export const maskPreviewStyle = maskStyle;

/* ------------------------------------------------------------------ */
/* Colour: curves + HSL                                                */
/* ------------------------------------------------------------------ */

export interface CurvePoint { x: number; y: number } // both 0..1
export type CurveChannel = 'rgb' | 'r' | 'g' | 'b';

export interface ColourState {
  curves: Record<CurveChannel, CurvePoint[]>;
  hsl: { hue: number; saturation: number; lightness: number }; // deg, %, %
}

const identityCurve = (): CurvePoint[] => [{ x: 0, y: 0 }, { x: 1, y: 1 }];

export const DEFAULT_COLOUR: ColourState = {
  curves: { rgb: identityCurve(), r: identityCurve(), g: identityCurve(), b: identityCurve() },
  hsl: { hue: 0, saturation: 0, lightness: 0 },
};

const sortedCurve = (points: CurvePoint[]): CurvePoint[] =>
  [...points]
    .map((p) => ({ x: clamp(p.x, 0, 1), y: clamp(p.y, 0, 1) }))
    .sort((a, b) => a.x - b.x);

/**
 * Monotone-cubic (Fritsch–Carlson) sample of a curve at x (0..1).
 * Passes through every point, an identity curve stays exactly identity,
 * and segments never overshoot their endpoint values.
 */
export function sampleCurve(points: CurvePoint[], x: number): number {
  const pts = sortedCurve(points);
  if (!pts.length) return clamp(x, 0, 1);
  if (pts.length === 1 || x <= pts[0].x) return pts[0].y;
  const last = pts[pts.length - 1];
  if (x >= last.x) return last.y;

  const n = pts.length;
  const dx: number[] = [], slope: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(Math.max(1e-9, pts[i + 1].x - pts[i].x));
    slope.push((pts[i + 1].y - pts[i].y) / dx[i]);
  }
  const tangent: number[] = new Array(n);
  tangent[0] = slope[0];
  tangent[n - 1] = slope[n - 2];
  for (let i = 1; i < n - 1; i++) {
    tangent[i] = slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2;
  }
  for (let i = 0; i < n - 1; i++) {
    if (slope[i] === 0) { tangent[i] = 0; tangent[i + 1] = 0; continue; }
    const alpha = tangent[i] / slope[i], beta = tangent[i + 1] / slope[i];
    const s = alpha * alpha + beta * beta;
    if (s > 9) {
      const tau = 3 / Math.sqrt(s);
      tangent[i] = tau * alpha * slope[i];
      tangent[i + 1] = tau * beta * slope[i];
    }
  }

  const i = pts.findIndex((p, idx) => x >= p.x && x < pts[idx + 1].x);
  const t = (x - pts[i].x) / dx[i];
  const t2 = t * t, t3 = t2 * t;
  const y =
    (2 * t3 - 3 * t2 + 1) * pts[i].y +
    (t3 - 2 * t2 + t) * dx[i] * tangent[i] +
    (-2 * t3 + 3 * t2) * pts[i + 1].y +
    (t3 - t2) * dx[i] * tangent[i + 1];
  return clamp(y, 0, 1);
}

export const isCurveIdentity = (points: CurvePoint[]): boolean =>
  sortedCurve(points).every((p) => Math.abs(p.x - p.y) < 0.004);

export const isColourIdentity = (state: ColourState): boolean =>
  (Object.keys(state.curves) as CurveChannel[]).every((c) => isCurveIdentity(state.curves[c])) &&
  state.hsl.hue === 0 && state.hsl.saturation === 0 && state.hsl.lightness === 0;

/** tableValues array for one curve (feFunc type="table"). */
export function curveTableValues(points: CurvePoint[], samples = 17): number[] {
  const n = Math.max(2, Math.round(samples));
  return Array.from({ length: n }, (_, i) => round(sampleCurve(points, i / (n - 1)), 4));
}

/**
 * Per-channel tables with the master RGB curve composed under each
 * channel curve: out = channelCurve(rgbCurve(in)).
 */
export function colourCurveTables(
  state: ColourState,
  samples = 17,
): Record<'r' | 'g' | 'b', number[]> {
  const n = Math.max(2, Math.round(samples));
  const table = (channel: 'r' | 'g' | 'b') =>
    Array.from({ length: n }, (_, i) => {
      const master = sampleCurve(state.curves.rgb, i / (n - 1));
      return round(sampleCurve(state.curves[channel], master), 4);
    });
  return { r: table('r'), g: table('g'), b: table('b') };
}

const safeFilterId = (id: string) => id.replace(/[^\w-]/g, '') || 'atlas-colour';

/** Standalone SVG markup string for the curves filter (export/debug). */
export function colourFilterSvgMarkup(state: ColourState, id = 'atlas-colour', samples = 17): string {
  const t = colourCurveTables(state, samples);
  const func = (tag: string, values: number[]) =>
    `<${tag} type="table" tableValues="${values.join(' ')}"/>`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" aria-hidden="true">` +
    `<defs><filter id="${safeFilterId(id)}" color-interpolation-filters="sRGB">` +
    `<feComponentTransfer>${func('feFuncR', t.r)}${func('feFuncG', t.g)}${func('feFuncB', t.b)}` +
    `</feComponentTransfer></filter></defs></svg>`
  );
}

/**
 * HSL sliders -> CSS filter functions. Saturation/lightness are offsets
 * (-100..100); lightness maps to brightness() (no CSS lightness filter).
 * Returns '' at identity so callers can compose.
 */
export function hslCssFilter(hsl: ColourState['hsl']): string {
  const parts: string[] = [];
  if (hsl.hue !== 0) parts.push(`hue-rotate(${round(hsl.hue, 1)}deg)`);
  if (hsl.saturation !== 0) parts.push(`saturate(${round(100 + hsl.saturation, 1)}%)`);
  if (hsl.lightness !== 0) parts.push(`brightness(${round(100 + hsl.lightness, 1)}%)`);
  return parts.join(' ');
}
export const hslFilter = hslCssFilter;

/**
 * Preview style for colour: url(#filterId) for curves (needs
 * <ColourFilterSvg> mounted with the same id) + HSL filter functions.
 * Pass filterId=null for HSL only. Returns {} at identity.
 */
export function colourStyle(state: ColourState, filterId: string | null = 'atlas-colour'): CSSProperties {
  const curvesActive = (Object.keys(state.curves) as CurveChannel[])
    .some((c) => !isCurveIdentity(state.curves[c]));
  const parts = [
    curvesActive && filterId ? `url(#${safeFilterId(filterId)})` : '',
    hslCssFilter(state.hsl),
  ].filter(Boolean);
  return parts.length ? { filter: parts.join(' ') } : {};
}
export const colourPreviewStyle = colourStyle;

/* ------------------------------------------------------------------ */
/* Combined preview style                                              */
/* ------------------------------------------------------------------ */

export interface ProPreviewInput {
  keyframes?: ProKeyframe[];
  /** Playhead seconds (default 0). */
  time?: number;
  baseTransform?: Partial<TransformBase>;
  mask?: MaskState;
  colour?: ColourState;
  /** SVG filter id for curves; null = HSL only. Default 'atlas-colour'. */
  colourFilterId?: string | null;
}

/** One style object merging keyframe transform + mask + colour. */
export function proPreviewStyle(input: ProPreviewInput): CSSProperties {
  return {
    ...(input.keyframes?.length || input.baseTransform
      ? keyframeTransformStyle(input.keyframes ?? [], input.time ?? 0, input.baseTransform)
      : {}),
    ...(input.mask ? maskStyle(input.mask) : {}),
    ...(input.colour ? colourStyle(input.colour, input.colourFilterId ?? 'atlas-colour') : {}),
  };
}

/* ------------------------------------------------------------------ */
/* Shared panel UI                                                     */
/* ------------------------------------------------------------------ */

function useElementSize<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    update();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  return { ref, size };
}

function canvasColors(el: HTMLCanvasElement) {
  const cs = getComputedStyle(el);
  const get = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
  return {
    accent: get('--accent', '#ff8a50'),
    grid: get('--border-subtle', '#e2e5ea'),
    axis: get('--border-strong', '#8993a2'),
    text: get('--text-muted', '#64748b'),
    surface: get('--surface-raised', '#f6f7f9'),
  };
}

/** Size the canvas backing store for DPR; returns ctx scaled to CSS px. */
function prepCanvas(canvas: HTMLCanvasElement, width: number, height: number) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.max(1, Math.round(width * dpr));
  canvas.height = Math.max(1, Math.round(height * dpr));
  const ctx = canvas.getContext('2d');
  if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}

function SliderRow({ label, value, min, max, step = 1, unit = '', disabled, onChange }: SliderRowProps) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between gap-2">
        <span className="label">{label}</span>
        <span className="timecode muted">{round(value, step < 1 ? 2 : 0)}{unit}</span>
      </span>
      <input
        type="range" className="atlas-range w-full" aria-label={label}
        min={min} max={max} step={step} value={value} disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}

function ToggleChip({ label, value, disabled, onChange }: {
  label: string; value: boolean; disabled?: boolean; onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button" disabled={disabled} aria-pressed={value}
      onClick={() => onChange(!value)}
      className="chip"
      style={value ? { background: 'var(--accent)', color: 'var(--text-on-accent)', borderColor: 'transparent' } : undefined}
    >
      {label}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* KeyframeGraph                                                       */
/* ------------------------------------------------------------------ */

export interface KeyframeGraphProps {
  /** Controlled keyframes. Omit for uncontrolled. */
  keyframes?: ProKeyframe[];
  defaultKeyframes?: ProKeyframe[];
  onChange?: (keyframes: ProKeyframe[]) => void;
  /** Playhead seconds. */
  time?: number;
  /** Graph time span seconds (default: max of 10, playhead, last keyframe). */
  duration?: number;
  /** Controlled property tab. Omit for uncontrolled. */
  property?: KeyframeProperty;
  onPropertyChange?: (property: KeyframeProperty) => void;
  /** Value captured by "Add at playhead" (default: value at playhead). */
  currentValue?: number;
  /** Graph value span override (default per property, expanded to fit). */
  valueRange?: [number, number];
  /** Fired with the added (or same-time updated) keyframe. */
  onAddKeyframe?: (keyframe: ProKeyframe) => void;
  onSelectKeyframe?: (keyframe: ProKeyframe | null) => void;
  /** Clicking empty graph area seeks. */
  onSeek?: (time: number) => void;
  className?: string;
}

type DragState =
  | { kind: 'keyframe'; id: string }
  | { kind: 'handle'; id: string; which: 0 | 1 }
  | null;

const KF_PAD = { left: 34, right: 10, top: 10, bottom: 18 };

export function KeyframeGraph(props: KeyframeGraphProps) {
  const {
    time = 0, currentValue, valueRange, onChange, onAddKeyframe,
    onSelectKeyframe, onSeek, className = '',
  } = props;
  const [internalKfs, setInternalKfs] = useState<ProKeyframe[]>(props.defaultKeyframes ?? []);
  const keyframes = props.keyframes ?? internalKfs;
  const [internalProperty, setInternalProperty] = useState<KeyframeProperty>('scale');
  const property = props.property ?? internalProperty;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pendingEasing, setPendingEasing] = useState<ProEasing>('ease-out');
  const dragRef = useRef<DragState>(null);
  const { ref: canvasRef, size } = useElementSize<HTMLCanvasElement>();

  const emit = (next: ProKeyframe[]) => {
    const sorted = sortKeyframes(next);
    if (!props.keyframes) setInternalKfs(sorted);
    onChange?.(sorted);
  };

  const propKfs = useMemo(
    () => keyframes.filter((k) => k.property === property).sort((a, b) => a.time - b.time),
    [keyframes, property],
  );
  const selected = propKfs.find((k) => k.id === selectedId) ?? null;
  const selectedNext = selected
    ? propKfs[propKfs.findIndex((k) => k.id === selected.id) + 1] ?? null
    : null;
  const duration = Math.max(
    props.duration ?? 0, time, propKfs[propKfs.length - 1]?.time ?? 0, 1,
    props.duration ? 0 : 10,
  );

  const [rangeMin, rangeMax] = useMemo<[number, number]>(() => {
    let [lo, hi] = valueRange ?? KEYFRAME_VALUE_RANGE[property];
    for (const k of propKfs) { lo = Math.min(lo, k.value); hi = Math.max(hi, k.value); }
    if (currentValue !== undefined) { lo = Math.min(lo, currentValue); hi = Math.max(hi, currentValue); }
    const pad = (hi - lo) * 0.08 || 1;
    return [lo - pad, hi + pad];
  }, [valueRange, property, propKfs, currentValue]);

  const plotW = Math.max(1, size.width - KF_PAD.left - KF_PAD.right);
  const plotH = Math.max(1, size.height - KF_PAD.top - KF_PAD.bottom);
  const toX = (t: number) => KF_PAD.left + (clamp(t, 0, duration) / duration) * plotW;
  const toY = (v: number) => KF_PAD.top + (1 - (v - rangeMin) / (rangeMax - rangeMin)) * plotH;
  const fromXY = (px: number, py: number) => ({
    time: clamp(((px - KF_PAD.left) / plotW) * duration, 0, duration),
    value: rangeMin + (1 - (py - KF_PAD.top) / plotH) * (rangeMax - rangeMin),
  });

  /** Graph position of a bezier handle on the selected segment. */
  const handlePos = (which: 0 | 1) => {
    if (!selected || !selectedNext) return null;
    const bez = selected.bezier ?? easingPresetBezier(selected.easing) ?? [0, 0, 1, 1];
    const dt = selectedNext.time - selected.time;
    const dv = selectedNext.value - selected.value;
    const dvEff = dv !== 0 ? dv : (rangeMax - rangeMin) * 0.25;
    const bx = which === 0 ? bez[0] : bez[2];
    const by = which === 0 ? bez[1] : bez[3];
    return {
      x: toX(selected.time + bx * dt),
      y: toY(selected.value + by * dvEff),
      dt, dvEff,
    };
  };

  /* Draw ------------------------------------------------------------ */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || size.width < 10 || size.height < 10) return;
    const ctx = prepCanvas(canvas, size.width, size.height);
    if (!ctx) return;
    const c = canvasColors(canvas);
    ctx.clearRect(0, 0, size.width, size.height);
    ctx.fillStyle = c.surface;
    ctx.fillRect(KF_PAD.left, KF_PAD.top, plotW, plotH);

    ctx.strokeStyle = c.grid;
    ctx.lineWidth = 1;
    ctx.fillStyle = c.text;
    ctx.font = '10px system-ui, sans-serif';
    for (let i = 0; i <= 4; i++) {
      const v = rangeMin + ((rangeMax - rangeMin) * i) / 4;
      const y = toY(v);
      ctx.beginPath(); ctx.moveTo(KF_PAD.left, y); ctx.lineTo(KF_PAD.left + plotW, y); ctx.stroke();
      ctx.textAlign = 'right';
      ctx.fillText(String(Math.round(v)), KF_PAD.left - 4, y + 3);
      const t = (duration * i) / 4;
      const x = toX(t);
      ctx.beginPath(); ctx.moveTo(x, KF_PAD.top); ctx.lineTo(x, KF_PAD.top + plotH); ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillText(`${round(t, 1)}s`, x, size.height - 5);
    }
    if (rangeMin < 0 && rangeMax > 0) {
      ctx.strokeStyle = c.axis;
      ctx.beginPath(); ctx.moveTo(KF_PAD.left, toY(0)); ctx.lineTo(KF_PAD.left + plotW, toY(0)); ctx.stroke();
    }

    // Value curve (or neutral line when nothing is keyframed yet).
    ctx.strokeStyle = c.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    const samples = 160;
    for (let i = 0; i <= samples; i++) {
      const t = (duration * i) / samples;
      const v = keyframeValueAtTime(keyframes, property, t, currentValue ?? KEYFRAME_DEFAULT_VALUE[property]);
      const x = toX(t), y = toY(v);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Bezier handles for the selected segment.
    if (selected && selectedNext && selected.easing !== 'hold') {
      ctx.strokeStyle = c.axis;
      ctx.lineWidth = 1;
      for (const which of [0, 1] as const) {
        const h = handlePos(which);
        if (!h) continue;
        const anchor = which === 0 ? selected : selectedNext;
        ctx.beginPath();
        ctx.moveTo(toX(anchor.time), toY(anchor.value));
        ctx.lineTo(h.x, h.y);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(h.x, h.y, 5, 0, Math.PI * 2);
        ctx.fillStyle = c.surface;
        ctx.fill();
        ctx.strokeStyle = c.accent;
        ctx.stroke();
        ctx.strokeStyle = c.axis;
      }
    }

    // Playhead.
    ctx.strokeStyle = c.accent;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(toX(time), KF_PAD.top);
    ctx.lineTo(toX(time), KF_PAD.top + plotH);
    ctx.stroke();

    // Keyframe diamonds.
    for (const k of propKfs) {
      const x = toX(k.time), y = toY(k.value);
      const r = k.id === selectedId ? 7 : 5.5;
      ctx.beginPath();
      ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y);
      ctx.closePath();
      ctx.fillStyle = k.id === selectedId ? c.accent : c.surface;
      ctx.fill();
      ctx.strokeStyle = c.accent;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, keyframes, property, time, duration, rangeMin, rangeMax, selectedId, currentValue]);

  /* Interaction ----------------------------------------------------- */
  const pointerPos = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { px: e.clientX - rect.left, py: e.clientY - rect.top };
  };

  const select = (kf: ProKeyframe | null) => {
    setSelectedId(kf?.id ?? null);
    onSelectKeyframe?.(kf);
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const { px, py } = pointerPos(e);
    e.currentTarget.setPointerCapture(e.pointerId);
    if (selected && selectedNext && selected.easing !== 'hold') {
      for (const which of [0, 1] as const) {
        const h = handlePos(which);
        if (h && Math.hypot(px - h.x, py - h.y) <= 11) {
          dragRef.current = { kind: 'handle', id: selected.id, which };
          return;
        }
      }
    }
    const hit = propKfs.find((k) => Math.hypot(px - toX(k.time), py - toY(k.value)) <= 11);
    if (hit) {
      select(hit);
      dragRef.current = { kind: 'keyframe', id: hit.id };
      return;
    }
    onSeek?.(round(fromXY(px, py).time, 3));
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag || !e.buttons) return;
    const { px, py } = pointerPos(e);
    const { time: t, value: v } = fromXY(px, py);
    if (drag.kind === 'keyframe') {
      const idx = propKfs.findIndex((k) => k.id === drag.id);
      const prev = propKfs[idx - 1], next = propKfs[idx + 1];
      const clampedTime = clamp(t, prev ? prev.time + 0.01 : 0, next ? next.time - 0.01 : duration);
      emit(keyframes.map((k) => (k.id === drag.id
        ? { ...k, time: round(clampedTime, 3), value: round(clamp(v, rangeMin, rangeMax), 2) }
        : k)));
    } else if (selected && selectedNext) {
      const h = handlePos(drag.which);
      if (!h) return;
      const bez: BezierHandles = [...(selected.bezier ?? easingPresetBezier(selected.easing) ?? [0, 0, 1, 1])] as BezierHandles;
      const bx = clamp((t - selected.time) / Math.max(1e-6, h.dt), 0, 1);
      const by = clamp((v - selected.value) / h.dvEff, -0.5, 1.5);
      if (drag.which === 0) { bez[0] = round(bx, 3); bez[1] = round(by, 3); }
      else { bez[2] = round(bx, 3); bez[3] = round(by, 3); }
      emit(keyframes.map((k) => (k.id === drag.id
        ? { ...k, easing: 'cubic-bezier' as ProEasing, bezier: bez }
        : k)));
    }
  };

  const addAtPlayhead = () => {
    const value = currentValue ??
      keyframeValueAtTime(keyframes, property, time, KEYFRAME_DEFAULT_VALUE[property]);
    const existing = propKfs.find((k) => Math.abs(k.time - time) < 0.02);
    if (existing) {
      const updated = { ...existing, time: round(time, 3), value: round(value, 2) };
      emit(keyframes.map((k) => (k.id === existing.id ? updated : k)));
      select(updated);
      onAddKeyframe?.(updated);
      return;
    }
    const kf = createKeyframe(property, round(time, 3), round(value, 2), pendingEasing);
    emit([...keyframes, kf]);
    select(kf);
    onAddKeyframe?.(kf);
  };

  const removeKeyframe = (id: string) => {
    emit(keyframes.filter((k) => k.id !== id));
    if (selectedId === id) select(null);
  };

  const applyPreset = (easing: ProEasing) => {
    setPendingEasing(easing);
    if (selected) {
      emit(keyframes.map((k) => (k.id === selected.id ? applyEasingPreset(k, easing) : k)));
    }
  };

  const activeEasing = selected?.easing ?? pendingEasing;
  const unit = KEYFRAME_PROPERTIES.find((p) => p.value === property)?.unit ?? '';
  const valueNow = keyframeValueAtTime(keyframes, property, time, currentValue ?? KEYFRAME_DEFAULT_VALUE[property]);

  return (
    <section className={className} aria-label="Keyframe graph">
      <div className="flex flex-wrap items-center gap-1.5">
        {KEYFRAME_PROPERTIES.map((p) => (
          <button
            key={p.value} type="button" aria-pressed={property === p.value}
            className="chip"
            style={property === p.value
              ? { background: 'var(--accent)', color: 'var(--text-on-accent)', borderColor: 'transparent' }
              : undefined}
            onClick={() => {
              if (!props.property) setInternalProperty(p.value);
              props.onPropertyChange?.(p.value);
              select(null);
            }}
          >
            {p.label}
            {keyframes.some((k) => k.property === p.value) ? ' ◆' : ''}
          </button>
        ))}
      </div>

      <canvas
        ref={canvasRef}
        role="img"
        aria-label={`${property} keyframe graph. Drag diamonds to retime, drag round handles for bezier easing, click empty area to seek.`}
        className="mt-2 h-44 w-full touch-none rounded-md"
        style={{ background: 'var(--surface-raised)' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={() => { dragRef.current = null; }}
        onPointerCancel={() => { dragRef.current = null; }}
      />

      <div className="mt-2 flex items-center gap-2">
        <button type="button" className="btn flex-1" onClick={addAtPlayhead}>
          ◆ Add keyframe at {round(time, 2)}s
        </button>
        <span className="timecode muted shrink-0" title="Value at playhead">
          {round(valueNow, 1)}{unit}
        </span>
      </div>

      <div className="mt-2.5">
        <span className="label">
          Easing{selected ? ` (from ${round(selected.time, 2)}s)` : ' (next keyframe)'}
        </span>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {EASING_PRESETS.map((preset) => (
            <button
              key={preset.value} type="button" aria-pressed={activeEasing === preset.value}
              className="chip"
              style={activeEasing === preset.value
                ? { background: 'var(--accent)', color: 'var(--text-on-accent)', borderColor: 'transparent' }
                : undefined}
              onClick={() => applyPreset(preset.value)}
            >
              {preset.label}
            </button>
          ))}
        </div>
        {selected && !selectedNext && (
          <p className="muted mt-1 text-xs">
            Last keyframe: easing shapes the segment after it — add another keyframe to see handles.
          </p>
        )}
        {selected?.easing === 'cubic-bezier' && selected.bezier && (
          <p className="timecode muted mt-1">
            cubic-bezier({selected.bezier.map((n) => round(n, 2)).join(', ')})
          </p>
        )}
      </div>

      {selected && (
        <div className="mt-2.5 grid grid-cols-[1fr_1fr_auto] items-end gap-2">
          <label className="block">
            <span className="label">Time (s)</span>
            <input
              type="number" className="field" min={0} max={duration} step={0.1}
              value={round(selected.time, 2)} aria-label="Selected keyframe time"
              onChange={(e) => {
                const t = Number(e.target.value);
                if (Number.isFinite(t)) {
                  emit(keyframes.map((k) => (k.id === selected.id
                    ? { ...k, time: clamp(t, 0, duration) } : k)));
                }
              }}
            />
          </label>
          <label className="block">
            <span className="label">Value ({unit})</span>
            <input
              type="number" className="field" step={1}
              value={round(selected.value, 2)} aria-label="Selected keyframe value"
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v)) {
                  emit(keyframes.map((k) => (k.id === selected.id ? { ...k, value: v } : k)));
                }
              }}
            />
          </label>
          <button type="button" className="btn2" onClick={() => removeKeyframe(selected.id)}>
            Delete
          </button>
        </div>
      )}

      {propKfs.length > 0 && (
        <ul className="mt-2.5 space-y-1">
          {propKfs.map((k) => (
            <li key={k.id} className="flex items-center gap-2 text-xs">
              <button
                type="button" className="chip flex-1 justify-start"
                aria-pressed={k.id === selectedId}
                onClick={() => { select(k); onSeek?.(k.time); }}
              >
                ◆ {round(k.time, 2)}s · {round(k.value, 1)}{unit} · {k.easing}
              </button>
              <button
                type="button" className="btn2 atlas-icon" aria-label={`Delete keyframe at ${k.time}s`}
                onClick={() => removeKeyframe(k.id)}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* MaskPanel                                                           */
/* ------------------------------------------------------------------ */

export interface MaskPanelProps {
  /** Controlled mask. Omit for uncontrolled. */
  value?: MaskState;
  defaultValue?: Partial<MaskState>;
  /** Second arg is the ready-to-spread preview style (maskStyle). */
  onChange?: (mask: MaskState, style: CSSProperties) => void;
  className?: string;
}

export function MaskPanel(props: MaskPanelProps) {
  const [internal, setInternal] = useState<MaskState>({ ...DEFAULT_MASK, ...props.defaultValue });
  const mask = props.value ?? internal;
  const emit = (patch: Partial<MaskState>) => {
    const next = { ...mask, ...patch };
    if (!props.value) setInternal(next);
    props.onChange?.(next, maskStyle(next));
  };
  const style = maskStyle(mask);
  const clipPath = maskClipPath(mask);

  return (
    <section className={props.className ?? ''} aria-label="Mask">
      <div className="flex flex-wrap items-center gap-1.5">
        <ToggleChip label="Mask on" value={mask.enabled} onChange={(v) => emit({ enabled: v })} />
        {(['rect', 'circle'] as MaskShape[]).map((shape) => (
          <button
            key={shape} type="button" disabled={!mask.enabled}
            aria-pressed={mask.shape === shape} className="chip"
            style={mask.shape === shape
              ? { background: 'var(--accent)', color: 'var(--text-on-accent)', borderColor: 'transparent' }
              : undefined}
            onClick={() => emit({ shape })}
          >
            {shape === 'rect' ? 'Rectangle' : 'Circle'}
          </button>
        ))}
        <ToggleChip
          label="Invert" value={mask.invert} disabled={!mask.enabled}
          onChange={(v) => emit({ invert: v })}
        />
      </div>

      {/* Mini preview: gradient "media" with the real generated style. */}
      <div
        className="relative mt-2 h-28 w-full overflow-hidden rounded-md"
        style={{
          background:
            'repeating-conic-gradient(var(--border-subtle) 0% 25%, var(--surface-raised) 0% 50%) 0 0/16px 16px',
        }}
        aria-hidden="true"
      >
        <div
          className="absolute inset-0"
          style={{
            background: 'linear-gradient(135deg, #315f83, #4cc9a0 55%, #ff8a50)',
            ...style,
          }}
        />
        {mask.enabled && (
          <div
            className="pointer-events-none absolute border border-dashed"
            style={{
              left: `${mask.x - mask.width / 2}%`,
              top: `${mask.y - mask.height / 2}%`,
              width: `${mask.width}%`,
              height: `${mask.height}%`,
              borderColor: 'var(--accent)',
              borderRadius: mask.shape === 'circle' ? '50%' : `${mask.cornerRadius}%`,
            }}
          />
        )}
      </div>

      <div className="mt-2 grid grid-cols-2 gap-x-3">
        <SliderRow label="Centre X" unit="%" min={0} max={100} value={mask.x}
          disabled={!mask.enabled} onChange={(v) => emit({ x: v })} />
        <SliderRow label="Centre Y" unit="%" min={0} max={100} value={mask.y}
          disabled={!mask.enabled} onChange={(v) => emit({ y: v })} />
        <SliderRow label="Width" unit="%" min={2} max={100} value={mask.width}
          disabled={!mask.enabled} onChange={(v) => emit({ width: v })} />
        <SliderRow label="Height" unit="%" min={2} max={100} value={mask.height}
          disabled={!mask.enabled} onChange={(v) => emit({ height: v })} />
        <SliderRow label="Feather" unit="%" min={0} max={50} value={mask.feather}
          disabled={!mask.enabled} onChange={(v) => emit({ feather: v })} />
        {mask.shape === 'rect' && (
          <SliderRow label="Corner radius" unit="%" min={0} max={50} value={mask.cornerRadius}
            disabled={!mask.enabled} onChange={(v) => emit({ cornerRadius: v })} />
        )}
      </div>

      <p className="timecode muted mt-1 break-all">
        {!mask.enabled
          ? 'mask off'
          : clipPath
            ? `clip-path: ${clipPath}`
            : 'mask-image gradient (feather/invert — clip-path cannot express it)'}
      </p>
      {mask.enabled && mask.shape === 'rect' && mask.cornerRadius > 0 && !clipPath && (
        <p className="muted text-xs">Corner radius applies only in hard-edge clip-path mode.</p>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* ColourPanel + ColourFilterSvg                                       */
/* ------------------------------------------------------------------ */

export interface ColourFilterSvgProps {
  state: ColourState;
  /** Must match the id passed to colourStyle / ColourPanel. */
  id?: string;
  samples?: number;
}

/**
 * Hidden SVG filter the curves preview references via url(#id).
 * Mount once near the preview; keep it mounted while the style is used.
 */
export function ColourFilterSvg({ state, id = 'atlas-colour', samples = 17 }: ColourFilterSvgProps) {
  const tables = colourCurveTables(state, samples);
  return (
    <svg
      width="0" height="0" aria-hidden="true"
      style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }}
    >
      <defs>
        <filter id={safeFilterId(id)} colorInterpolationFilters="sRGB">
          <feComponentTransfer>
            <feFuncR type="table" tableValues={tables.r.join(' ')} />
            <feFuncG type="table" tableValues={tables.g.join(' ')} />
            <feFuncB type="table" tableValues={tables.b.join(' ')} />
          </feComponentTransfer>
        </filter>
      </defs>
    </svg>
  );
}

export interface ColourPanelProps {
  /** Controlled colour state. Omit for uncontrolled. */
  value?: ColourState;
  defaultValue?: ColourState;
  /** Second arg is the ready-to-spread preview style (colourStyle). */
  onChange?: (colour: ColourState, style: CSSProperties) => void;
  /** SVG filter id the generated style references. Default 'atlas-colour'. */
  filterId?: string;
  className?: string;
}

const CHANNEL_META: Array<{ value: CurveChannel; label: string; color: string }> = [
  { value: 'rgb', label: 'RGB', color: '#e5e7eb' },
  { value: 'r', label: 'R', color: '#f06a70' },
  { value: 'g', label: 'G', color: '#4cc9a0' },
  { value: 'b', label: 'B', color: '#6ca8f5' },
];
const CURVE_PAD = 12;

export function ColourPanel(props: ColourPanelProps) {
  const filterId = props.filterId ?? 'atlas-colour';
  const [internal, setInternal] = useState<ColourState>(props.defaultValue ?? DEFAULT_COLOUR);
  const colour = props.value ?? internal;
  const [channel, setChannel] = useState<CurveChannel>('rgb');
  const dragIndexRef = useRef<number | null>(null);
  const { ref: canvasRef, size } = useElementSize<HTMLCanvasElement>();

  const emit = (next: ColourState) => {
    if (!props.value) setInternal(next);
    props.onChange?.(next, colourStyle(next, filterId));
  };
  const emitCurve = (points: CurvePoint[]) =>
    emit({ ...colour, curves: { ...colour.curves, [channel]: sortedCurve(points) } });
  const emitHsl = (patch: Partial<ColourState['hsl']>) =>
    emit({ ...colour, hsl: { ...colour.hsl, ...patch } });

  const plotW = Math.max(1, size.width - CURVE_PAD * 2);
  const plotH = Math.max(1, size.height - CURVE_PAD * 2);
  const toX = (x: number) => CURVE_PAD + x * plotW;
  const toY = (y: number) => CURVE_PAD + (1 - y) * plotH;
  const fromXY = (px: number, py: number): CurvePoint => ({
    x: clamp((px - CURVE_PAD) / plotW, 0, 1),
    y: clamp(1 - (py - CURVE_PAD) / plotH, 0, 1),
  });

  /* Draw ------------------------------------------------------------ */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || size.width < 10 || size.height < 10) return;
    const ctx = prepCanvas(canvas, size.width, size.height);
    if (!ctx) return;
    const c = canvasColors(canvas);
    ctx.clearRect(0, 0, size.width, size.height);
    ctx.fillStyle = '#101216';
    ctx.fillRect(0, 0, size.width, size.height);

    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const gx = toX(i / 4), gy = toY(i / 4);
      ctx.beginPath(); ctx.moveTo(gx, CURVE_PAD); ctx.lineTo(gx, CURVE_PAD + plotH); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(CURVE_PAD, gy); ctx.lineTo(CURVE_PAD + plotW, gy); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(toX(0), toY(0)); ctx.lineTo(toX(1), toY(1)); ctx.stroke();
    ctx.setLineDash([]);

    const drawCurve = (ch: CurveChannel, width: number, alpha: number) => {
      const meta = CHANNEL_META.find((m) => m.value === ch);
      ctx.strokeStyle = meta?.color ?? c.accent;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (let i = 0; i <= 100; i++) {
        const x = i / 100;
        const px = toX(x), py = toY(sampleCurve(colour.curves[ch], x));
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    };
    for (const meta of CHANNEL_META) {
      if (meta.value !== channel && !isCurveIdentity(colour.curves[meta.value])) {
        drawCurve(meta.value, 1.25, 0.45);
      }
    }
    drawCurve(channel, 2.25, 1);

    const activeColor = CHANNEL_META.find((m) => m.value === channel)?.color ?? c.accent;
    for (const p of sortedCurve(colour.curves[channel])) {
      ctx.beginPath();
      ctx.arc(toX(p.x), toY(p.y), 6, 0, Math.PI * 2);
      ctx.fillStyle = '#101216';
      ctx.fill();
      ctx.strokeStyle = activeColor;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, colour, channel]);

  /* Interaction ----------------------------------------------------- */
  const pointerPos = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { px: e.clientX - rect.left, py: e.clientY - rect.top };
  };
  const points = sortedCurve(colour.curves[channel]);
  const hitIndex = (px: number, py: number) =>
    points.findIndex((p) => Math.hypot(px - toX(p.x), py - toY(p.y)) <= 13);

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const { px, py } = pointerPos(e);
    e.currentTarget.setPointerCapture(e.pointerId);
    const hit = hitIndex(px, py);
    if (hit >= 0) {
      dragIndexRef.current = hit;
      return;
    }
    // Click empty area: add a point there and start dragging it.
    const next = sortedCurve([...points, fromXY(px, py)]);
    dragIndexRef.current = next.findIndex(
      (p) => Math.abs(p.x - fromXY(px, py).x) < 1e-9 && Math.abs(p.y - fromXY(px, py).y) < 1e-9,
    );
    emitCurve(next);
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const idx = dragIndexRef.current;
    if (idx === null || !e.buttons || idx < 0 || idx >= points.length) return;
    const { px, py } = pointerPos(e);
    const pos = fromXY(px, py);
    const prev = points[idx - 1], next = points[idx + 1];
    const isEndpoint = idx === 0 || idx === points.length - 1;
    const moved: CurvePoint = {
      x: isEndpoint ? points[idx].x : clamp(pos.x, (prev?.x ?? 0) + 0.01, (next?.x ?? 1) - 0.01),
      y: pos.y,
    };
    emitCurve(points.map((p, i) => (i === idx ? moved : p)));
  };

  const deletePointAt = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const { px, py } = pointerPos(e);
    const hit = hitIndex(px, py);
    if (hit > 0 && hit < points.length - 1) {
      emitCurve(points.filter((_, i) => i !== hit));
    }
  };

  const style = colourStyle(colour, filterId);

  return (
    <section className={props.className ?? ''} aria-label="Colour curves and HSL">
      <div className="flex flex-wrap items-center gap-1.5">
        {CHANNEL_META.map((meta) => (
          <button
            key={meta.value} type="button" aria-pressed={channel === meta.value}
            className="chip"
            style={channel === meta.value
              ? { background: meta.color, color: '#111827', borderColor: 'transparent' }
              : undefined}
            onClick={() => setChannel(meta.value)}
          >
            {meta.label}{isCurveIdentity(colour.curves[meta.value]) ? '' : ' •'}
          </button>
        ))}
        <button
          type="button" className="btn2 ml-auto"
          onClick={() => emitCurve(identityCurve())}
        >
          Reset curve
        </button>
      </div>

      <canvas
        ref={canvasRef}
        role="img"
        aria-label={`${channel.toUpperCase()} tone curve. Drag points, click empty area to add a point, double-click a point to delete it.`}
        className="mt-2 h-44 w-full touch-none rounded-md"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={() => { dragIndexRef.current = null; }}
        onPointerCancel={() => { dragIndexRef.current = null; }}
        onDoubleClick={(e) => deletePointAt(e as unknown as ReactPointerEvent<HTMLCanvasElement>)}
        onContextMenu={(e) => {
          e.preventDefault();
          deletePointAt(e as unknown as ReactPointerEvent<HTMLCanvasElement>);
        }}
      />
      <p className="muted mt-1 text-xs">Drag points · click empty area adds · double-click deletes</p>

      <div className="mt-2">
        <SliderRow label="Hue shift" unit="°" min={-180} max={180} value={colour.hsl.hue}
          onChange={(v) => emitHsl({ hue: v })} />
        <SliderRow label="Saturation" unit="%" min={-100} max={100} value={colour.hsl.saturation}
          onChange={(v) => emitHsl({ saturation: v })} />
        <SliderRow label="Lightness" unit="%" min={-100} max={100} value={colour.hsl.lightness}
          onChange={(v) => emitHsl({ lightness: v })} />
      </div>

      <div className="mt-1 flex items-center gap-2">
        <p className="timecode muted min-w-0 flex-1 break-all">
          {style.filter ? `filter: ${style.filter}` : 'filter: none (identity)'}
        </p>
        <button type="button" className="btn2 shrink-0" onClick={() => emit(DEFAULT_COLOUR)}>
          Reset all
        </button>
      </div>
      <p className="muted text-xs">
        Curves render through the SVG filter — mount
        {' '}<span className="timecode">&lt;ColourFilterSvg state id=&quot;{filterId}&quot; /&gt;</span>{' '}
        once near the preview.
      </p>
    </section>
  );
}
