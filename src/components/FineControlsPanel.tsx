import { useEffect, useRef, useState } from 'react';
import type { Clip, Project, SubtitleStyle } from '../types';

/**
 * FineControlsPanel — numeric, frame-accurate controls for everything
 * the coarse panels only approximate. Every value is a number input
 * (colour grade also gets sliders, always paired with a number input).
 *
 * The panel owns a `FineControlsState` and reports every change through
 * `onChange`. Pass `value` to control it from the parent, or leave it
 * uncontrolled and just listen. Where the existing app already has a
 * home for a value it is wired directly:
 *  - frame step / time  -> `time` + `setTime` (clamped to `duration`)
 *  - scrim opacity      -> `subtitle.scrimOpacity` (0–1) via `setSubtitle`
 * Everything else (clip transform, crop, grade, keyframes, guides…)
 * has no field on the current Clip/Project types yet, so it lives in
 * FineControlsState for the parent to persist / render from.
 */

export type FineEasing =
  | 'linear'
  | 'ease'
  | 'ease-in'
  | 'ease-out'
  | 'ease-in-out'
  | 'spring-pop'
  | 'cubic-bezier';

export const EASING_OPTIONS: Array<{ value: FineEasing; label: string }> = [
  { value: 'linear', label: 'Linear' },
  { value: 'ease', label: 'Ease' },
  { value: 'ease-in', label: 'Ease in' },
  { value: 'ease-out', label: 'Ease out' },
  { value: 'ease-in-out', label: 'Ease in-out' },
  { value: 'spring-pop', label: 'Spring pop (overshoot)' },
  { value: 'cubic-bezier', label: 'Cubic bezier (custom)' },
];

export type KeyframeProperty = 'x' | 'y' | 'scale' | 'rotation' | 'opacity';

export interface FineKeyframe {
  id: string;
  property: KeyframeProperty;
  /** Seconds on the timeline. */
  time: number;
  value: number;
  easing: FineEasing;
}

export interface FineControlsState {
  fps: number;
  clip: {
    x: number; // px
    y: number; // px
    scale: number; // %
    rotation: number; // deg
    opacity: number; // %
    cropTop: number; // %
    cropRight: number; // %
    cropBottom: number; // %
    cropLeft: number; // %
  };
  text: {
    x: number; // px
    y: number; // px
    size: number; // px
    letterSpacing: number; // px
    lineHeight: number; // unitless multiplier
  };
  subtitleTiming: {
    offsetMs: number; // shift whole subtitle track, + = later
    leadInMs: number; // show this long before the spoken word
    holdMs: number; // keep visible this long after the word ends
    wordStaggerMs: number; // delay between words in word-stagger entrance
  };
  scrim: {
    opacity: number; // % (synced to subtitle.scrimOpacity / 100)
    height: number; // % of frame height
    feather: number; // % of scrim height that fades out
  };
  animation: {
    durationMs: number;
    delayMs: number;
    easing: FineEasing;
    bezierX1: number;
    bezierY1: number;
    bezierX2: number;
    bezierY2: number;
  };
  transitionDurationMs: number;
  audio: {
    gainDb: number;
    fadeInMs: number;
    fadeOutMs: number;
  };
  grade: {
    brightness: number; // -100..100
    contrast: number;
    saturation: number;
    temperature: number;
    tint: number;
    highlights: number;
    shadows: number;
    vignette: number; // 0..100
    sharpness: number; // 0..100
  };
  keyframes: FineKeyframe[];
  guides: {
    safeZone: boolean;
    safeMargin: number; // % inset from each edge
    grid: boolean;
    gridSize: number; // px between grid lines
  };
}

export const DEFAULT_FINE_CONTROLS: FineControlsState = {
  fps: 30,
  clip: {
    x: 0, y: 0, scale: 100, rotation: 0, opacity: 100,
    cropTop: 0, cropRight: 0, cropBottom: 0, cropLeft: 0,
  },
  text: { x: 0, y: 0, size: 48, letterSpacing: 0, lineHeight: 1.15 },
  subtitleTiming: { offsetMs: 0, leadInMs: 80, holdMs: 240, wordStaggerMs: 60 },
  scrim: { opacity: 42, height: 34, feather: 55 },
  animation: {
    durationMs: 380, delayMs: 0, easing: 'ease-out',
    bezierX1: 0.22, bezierY1: 1, bezierX2: 0.36, bezierY2: 1,
  },
  transitionDurationMs: 400,
  audio: { gainDb: 0, fadeInMs: 120, fadeOutMs: 240 },
  grade: {
    brightness: 0, contrast: 0, saturation: 0, temperature: 0, tint: 0,
    highlights: 0, shadows: 0, vignette: 0, sharpness: 0,
  },
  keyframes: [],
  guides: { safeZone: true, safeMargin: 6, grid: false, gridSize: 90 },
};

export interface FineControlsPanelProps {
  project?: Project;
  update?: (patch: Partial<Project>) => void;
  /** Controlled state. Omit for uncontrolled (panel keeps its own). */
  value?: FineControlsState;
  defaultValue?: Partial<FineControlsState>;
  onChange?: (state: FineControlsState) => void;
  /** Playhead, for frame stepping. */
  time?: number;
  setTime?: (time: number) => void;
  duration?: number;
  onFrameStep?: (deltaFrames: number, newTime: number) => void;
  /** Currently selected clip, used as the per-clip label. */
  selected?: Clip | null;
  /** Existing subtitle style; scrim opacity is synced into it. */
  subtitle?: SubtitleStyle;
  setSubtitle?: (
    next: SubtitleStyle | ((prev: SubtitleStyle) => SubtitleStyle),
  ) => void;
  onAddKeyframe?: (keyframe: FineKeyframe) => void;
}

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));

function mergeState(
  base: FineControlsState,
  patch?: Partial<FineControlsState>,
): FineControlsState {
  if (!patch) return base;
  return {
    ...base,
    ...patch,
    clip: { ...base.clip, ...patch.clip },
    text: { ...base.text, ...patch.text },
    subtitleTiming: { ...base.subtitleTiming, ...patch.subtitleTiming },
    scrim: { ...base.scrim, ...patch.scrim },
    animation: { ...base.animation, ...patch.animation },
    audio: { ...base.audio, ...patch.audio },
    grade: { ...base.grade, ...patch.grade },
    guides: { ...base.guides, ...patch.guides },
    keyframes: patch.keyframes ?? base.keyframes,
  };
}

/* ------------------------------------------------------------------ */
/* Numeric field: text-backed so "-", "1." etc. can be typed,          */
/* clamps on blur, reports every parseable value immediately.          */
/* ------------------------------------------------------------------ */

interface NumFieldProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
}

function NumField({ label, value, onChange, min, max, step = 1, unit }: NumFieldProps) {
  const [text, setText] = useState(String(value));
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setText(String(value));
  }, [value]);

  const commit = (raw: string, clampNow: boolean) => {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || raw.trim() === '' || raw.trim() === '-') return;
    const next =
      clampNow && (min !== undefined || max !== undefined)
        ? clamp(parsed, min ?? -Infinity, max ?? Infinity)
        : parsed;
    onChange(next);
    if (clampNow) setText(String(next));
  };

  return (
    <label className="block min-w-0">
      <span className="block truncate text-[11px] font-semibold uppercase tracking-wide text-gray-500">
        {label}
        {unit ? <span className="font-medium normal-case text-gray-400"> ({unit})</span> : null}
      </span>
      <input
        type="number"
        inputMode="decimal"
        value={text}
        min={min}
        max={max}
        step={step}
        aria-label={unit ? `${label} in ${unit}` : label}
        onFocus={() => { focused.current = true; }}
        onChange={(event) => {
          setText(event.target.value);
          commit(event.target.value, false);
        }}
        onBlur={(event) => {
          focused.current = false;
          commit(event.target.value, true);
          setText(String(value));
        }}
        className="mt-1 w-full rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-sm tabular-nums text-gray-900 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
      />
    </label>
  );
}

/** Slider + numeric input pair (colour grade, transition duration). */
function SliderField(props: NumFieldProps & { min: number; max: number }) {
  const { label, value, onChange, min, max, step = 1, unit } = props;
  return (
    <div className="min-w-0">
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <NumField {...props} />
        </div>
      </div>
      <input
        type="range"
        value={clamp(value, min, max)}
        min={min}
        max={max}
        step={step}
        aria-label={`${label} slider${unit ? ` in ${unit}` : ''}`}
        onChange={(event) => onChange(Number(event.target.value))}
        className="mt-1.5 w-full cursor-pointer"
      />
    </div>
  );
}

function Section({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <fieldset className="mt-4 border-t border-gray-100 pt-3 first:mt-0 first:border-t-0 first:pt-0">
      <legend className="float-left mb-2 w-full">
        <span className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
          {title}
        </span>
        {hint ? (
          <span className="mt-0.5 block text-[11px] font-normal normal-case tracking-normal text-gray-500">
            {hint}
          </span>
        ) : null}
      </legend>
      <div className="clear-both">{children}</div>
    </fieldset>
  );
}

function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-left transition hover:border-gray-300"
    >
      <span>
        <span className="block text-[13px] font-semibold text-gray-900">{label}</span>
        <span className="block text-[11px] text-gray-500">{hint}</span>
      </span>
      <span
        aria-hidden="true"
        className={
          'relative h-6 w-11 shrink-0 rounded-full transition-colors ' +
          (checked ? 'bg-emerald-600' : 'bg-gray-200')
        }
      >
        <span
          className={
            'absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ' +
            (checked ? 'left-[22px]' : 'left-0.5')
          }
        />
      </span>
    </button>
  );
}

const grid2 = 'grid grid-cols-2 gap-2.5';
const selectClass =
  'mt-1 w-full rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-sm text-gray-900 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100';
const stepButtonClass =
  'flex-1 rounded-[10px] border border-gray-200 bg-white px-3 py-2 text-[13px] font-semibold text-gray-900 transition hover:border-gray-300 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40';

export default function FineControlsPanel(props: FineControlsPanelProps) {
  const {
    value, defaultValue, onChange, time, setTime, duration,
    onFrameStep, selected, subtitle, setSubtitle, onAddKeyframe,
  } = props;

  const [internal, setInternal] = useState<FineControlsState>(() => {
    const seeded = mergeState(DEFAULT_FINE_CONTROLS, defaultValue);
    // Seed scrim opacity from the live subtitle style when available.
    if (subtitle && !defaultValue?.scrim?.opacity) {
      seeded.scrim = {
        ...seeded.scrim,
        opacity: Math.round(clamp(subtitle.scrimOpacity, 0, 1) * 100),
      };
    }
    return seeded;
  });
  const state = value ? mergeState(DEFAULT_FINE_CONTROLS, value) : internal;

  const [kfProperty, setKfProperty] = useState<KeyframeProperty>('scale');
  const [kfTime, setKfTime] = useState(0);
  const [kfValue, setKfValue] = useState(100);
  const [kfEasing, setKfEasing] = useState<FineEasing>('ease-out');

  const emit = (next: FineControlsState) => {
    if (!value) setInternal(next);
    onChange?.(next);
  };
  const patch = (partial: Partial<FineControlsState>) =>
    emit(mergeState(state, partial));

  const setScrimOpacity = (opacity: number) => {
    patch({ scrim: { ...state.scrim, opacity } });
    if (subtitle && setSubtitle) {
      setSubtitle((prev) => ({
        ...prev,
        scrimOpacity: clamp(opacity, 0, 100) / 100,
      }));
    }
  };

  /* Frame stepping -------------------------------------------------- */
  const fps = Math.max(1, state.fps || 30);
  const currentTime = time ?? 0;
  const maxTime = duration !== undefined && duration > 0 ? duration : Infinity;
  const frameNumber = Math.round(currentTime * fps);

  const stepFrames = (delta: number) => {
    const next = clamp(
      Math.round((currentTime + delta / fps) * fps) / fps,
      0,
      maxTime,
    );
    setTime?.(next);
    onFrameStep?.(delta, next);
  };
  const seekTo = (seconds: number) => {
    if (!Number.isFinite(seconds)) return;
    setTime?.(clamp(seconds, 0, maxTime));
  };

  /* Keyframes -------------------------------------------------------- */
  const clipValueFor = (property: KeyframeProperty): number =>
    state.clip[property];

  const addKeyframe = () => {
    const keyframe: FineKeyframe = {
      id: `kf-${Date.now()}-${state.keyframes.length}`,
      property: kfProperty,
      time: Math.max(0, kfTime),
      value: kfValue,
      easing: kfEasing,
    };
    patch({
      keyframes: [...state.keyframes, keyframe].sort((a, b) => a.time - b.time),
    });
    onAddKeyframe?.(keyframe);
  };
  const removeKeyframe = (id: string) =>
    patch({ keyframes: state.keyframes.filter((kf) => kf.id !== id) });

  const resetAll = () => {
    emit(structuredClone(DEFAULT_FINE_CONTROLS));
    if (subtitle && setSubtitle) {
      setSubtitle((prev) => ({
        ...prev,
        scrimOpacity: DEFAULT_FINE_CONTROLS.scrim.opacity / 100,
      }));
    }
  };

  return (
    <section className="card p-4" aria-label="Fine controls">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-gray-900">Fine Controls</h2>
          <p className="mt-0.5 text-xs text-gray-500">
            Exact numeric values for clip, text, timing, grade, and guides.
          </p>
        </div>
        <button
          type="button"
          onClick={resetAll}
          className="shrink-0 rounded-[10px] border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-600 transition hover:border-gray-300 hover:text-gray-900"
        >
          Reset all
        </button>
      </div>

      <div className="mt-3">
        <Section title="Frame step" hint="Move the playhead one frame at a time.">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => stepFrames(-1)}
              disabled={!setTime || currentTime <= 0}
              className={stepButtonClass}
              aria-label="Step back one frame"
            >
              −1 frame
            </button>
            <button
              type="button"
              onClick={() => stepFrames(1)}
              disabled={!setTime || currentTime >= maxTime}
              className={stepButtonClass}
              aria-label="Step forward one frame"
            >
              +1 frame
            </button>
          </div>
          <div className={`${grid2} mt-2.5`}>
            <NumField
              label="Time"
              unit="s"
              value={Number(currentTime.toFixed(3))}
              min={0}
              max={duration}
              step={1 / fps}
              onChange={seekTo}
            />
            <NumField
              label="Frame"
              value={frameNumber}
              min={0}
              max={duration ? Math.round(duration * fps) : undefined}
              step={1}
              onChange={(frame) => seekTo(frame / fps)}
            />
            <NumField
              label="Frame rate"
              unit="fps"
              value={state.fps}
              min={1}
              max={120}
              step={1}
              onChange={(next) => patch({ fps: next })}
            />
            <div className="flex items-end pb-1.5 text-xs tabular-nums text-gray-500">
              {currentTime.toFixed(3)}s · frame {frameNumber}
              {duration ? ` / ${duration.toFixed(1)}s` : ''}
            </div>
          </div>
        </Section>

        <Section
          title="Clip transform"
          hint={
            selected
              ? `Per-clip values for “${selected.title}”.`
              : 'Per-clip values for the selected clip.'
          }
        >
          <div className={grid2}>
            <NumField label="Position X" unit="px" value={state.clip.x} step={1}
              onChange={(x) => patch({ clip: { ...state.clip, x } })} />
            <NumField label="Position Y" unit="px" value={state.clip.y} step={1}
              onChange={(y) => patch({ clip: { ...state.clip, y } })} />
            <NumField label="Scale" unit="%" value={state.clip.scale} min={1} max={400} step={1}
              onChange={(scale) => patch({ clip: { ...state.clip, scale } })} />
            <NumField label="Rotation" unit="deg" value={state.clip.rotation} min={-180} max={180} step={0.5}
              onChange={(rotation) => patch({ clip: { ...state.clip, rotation } })} />
            <NumField label="Opacity" unit="%" value={state.clip.opacity} min={0} max={100} step={1}
              onChange={(opacity) => patch({ clip: { ...state.clip, opacity } })} />
          </div>
          <p className="mb-1.5 mt-3 text-[11px] font-semibold uppercase tracking-wide text-gray-500">
            Crop (% trimmed from each edge)
          </p>
          <div className={grid2}>
            <NumField label="Crop top" unit="%" value={state.clip.cropTop} min={0} max={90} step={0.5}
              onChange={(cropTop) => patch({ clip: { ...state.clip, cropTop } })} />
            <NumField label="Crop right" unit="%" value={state.clip.cropRight} min={0} max={90} step={0.5}
              onChange={(cropRight) => patch({ clip: { ...state.clip, cropRight } })} />
            <NumField label="Crop bottom" unit="%" value={state.clip.cropBottom} min={0} max={90} step={0.5}
              onChange={(cropBottom) => patch({ clip: { ...state.clip, cropBottom } })} />
            <NumField label="Crop left" unit="%" value={state.clip.cropLeft} min={0} max={90} step={0.5}
              onChange={(cropLeft) => patch({ clip: { ...state.clip, cropLeft } })} />
          </div>
        </Section>

        <Section title="Text">
          <div className={grid2}>
            <NumField label="Position X" unit="px" value={state.text.x} step={1}
              onChange={(x) => patch({ text: { ...state.text, x } })} />
            <NumField label="Position Y" unit="px" value={state.text.y} step={1}
              onChange={(y) => patch({ text: { ...state.text, y } })} />
            <NumField label="Font size" unit="px" value={state.text.size} min={8} max={240} step={1}
              onChange={(size) => patch({ text: { ...state.text, size } })} />
            <NumField label="Letter spacing" unit="px" value={state.text.letterSpacing} min={-5} max={40} step={0.1}
              onChange={(letterSpacing) => patch({ text: { ...state.text, letterSpacing } })} />
            <NumField label="Line height" unit="×" value={state.text.lineHeight} min={0.8} max={2.5} step={0.05}
              onChange={(lineHeight) => patch({ text: { ...state.text, lineHeight } })} />
          </div>
        </Section>

        <Section title="Subtitle timing" hint="All values in milliseconds, matched to the spoken word.">
          <div className={grid2}>
            <NumField label="Offset" unit="ms" value={state.subtitleTiming.offsetMs} min={-2000} max={2000} step={10}
              onChange={(offsetMs) => patch({ subtitleTiming: { ...state.subtitleTiming, offsetMs } })} />
            <NumField label="Lead-in" unit="ms" value={state.subtitleTiming.leadInMs} min={0} max={1000} step={10}
              onChange={(leadInMs) => patch({ subtitleTiming: { ...state.subtitleTiming, leadInMs } })} />
            <NumField label="Hold after word" unit="ms" value={state.subtitleTiming.holdMs} min={0} max={3000} step={10}
              onChange={(holdMs) => patch({ subtitleTiming: { ...state.subtitleTiming, holdMs } })} />
            <NumField label="Word stagger" unit="ms" value={state.subtitleTiming.wordStaggerMs} min={0} max={500} step={5}
              onChange={(wordStaggerMs) => patch({ subtitleTiming: { ...state.subtitleTiming, wordStaggerMs } })} />
          </div>
        </Section>

        <Section title="Scrim" hint="Halka black shadow behind the bottom subtitle.">
          <div className={grid2}>
            <NumField label="Scrim opacity" unit="%" value={state.scrim.opacity} min={0} max={85} step={1}
              onChange={setScrimOpacity} />
            <NumField label="Scrim height" unit="% frame" value={state.scrim.height} min={0} max={80} step={1}
              onChange={(height) => patch({ scrim: { ...state.scrim, height } })} />
            <NumField label="Feather" unit="% scrim" value={state.scrim.feather} min={0} max={100} step={1}
              onChange={(feather) => patch({ scrim: { ...state.scrim, feather } })} />
          </div>
        </Section>

        <Section title="Animation">
          <div className={grid2}>
            <NumField label="Duration" unit="ms" value={state.animation.durationMs} min={0} max={5000} step={10}
              onChange={(durationMs) => patch({ animation: { ...state.animation, durationMs } })} />
            <NumField label="Delay" unit="ms" value={state.animation.delayMs} min={0} max={5000} step={10}
              onChange={(delayMs) => patch({ animation: { ...state.animation, delayMs } })} />
          </div>
          <label className="mt-2.5 block">
            <span className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500">
              Easing
            </span>
            <select
              value={state.animation.easing}
              aria-label="Animation easing"
              onChange={(event) =>
                patch({
                  animation: {
                    ...state.animation,
                    easing: event.target.value as FineEasing,
                  },
                })
              }
              className={selectClass}
            >
              {EASING_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          {state.animation.easing === 'cubic-bezier' && (
            <div className={`${grid2} mt-2.5`}>
              <NumField label="Bezier x1" value={state.animation.bezierX1} min={0} max={1} step={0.01}
                onChange={(bezierX1) => patch({ animation: { ...state.animation, bezierX1 } })} />
              <NumField label="Bezier y1" value={state.animation.bezierY1} min={-1} max={2} step={0.01}
                onChange={(bezierY1) => patch({ animation: { ...state.animation, bezierY1 } })} />
              <NumField label="Bezier x2" value={state.animation.bezierX2} min={0} max={1} step={0.01}
                onChange={(bezierX2) => patch({ animation: { ...state.animation, bezierX2 } })} />
              <NumField label="Bezier y2" value={state.animation.bezierY2} min={-1} max={2} step={0.01}
                onChange={(bezierY2) => patch({ animation: { ...state.animation, bezierY2 } })} />
            </div>
          )}
        </Section>

        <Section title="Transition">
          <SliderField
            label="Transition duration"
            unit="ms"
            value={state.transitionDurationMs}
            min={0}
            max={2000}
            step={10}
            onChange={(transitionDurationMs) => patch({ transitionDurationMs })}
          />
        </Section>

        <Section title="Audio">
          <div className={grid2}>
            <NumField label="Gain" unit="dB" value={state.audio.gainDb} min={-24} max={12} step={0.5}
              onChange={(gainDb) => patch({ audio: { ...state.audio, gainDb } })} />
            <NumField label="Fade in" unit="ms" value={state.audio.fadeInMs} min={0} max={5000} step={10}
              onChange={(fadeInMs) => patch({ audio: { ...state.audio, fadeInMs } })} />
            <NumField label="Fade out" unit="ms" value={state.audio.fadeOutMs} min={0} max={5000} step={10}
              onChange={(fadeOutMs) => patch({ audio: { ...state.audio, fadeOutMs } })} />
          </div>
        </Section>

        <Section title="Colour grade" hint="Slider or exact number — both stay in sync.">
          <div className={grid2}>
            {(
              [
                ['brightness', 'Brightness', -100, 100],
                ['contrast', 'Contrast', -100, 100],
                ['saturation', 'Saturation', -100, 100],
                ['temperature', 'Temperature', -100, 100],
                ['tint', 'Tint', -100, 100],
                ['highlights', 'Highlights', -100, 100],
                ['shadows', 'Shadows', -100, 100],
                ['vignette', 'Vignette', 0, 100],
                ['sharpness', 'Sharpness', 0, 100],
              ] as Array<[keyof FineControlsState['grade'], string, number, number]>
            ).map(([key, label, min, max]) => (
              <SliderField
                key={key}
                label={label}
                value={state.grade[key]}
                min={min}
                max={max}
                step={1}
                onChange={(next) =>
                  patch({ grade: { ...state.grade, [key]: next } })
                }
              />
            ))}
          </div>
        </Section>

        <Section title="Keyframes" hint="Basic keyframe: property, time, value, easing.">
          <div className={grid2}>
            <label className="block min-w-0">
              <span className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                Property
              </span>
              <select
                value={kfProperty}
                aria-label="Keyframe property"
                onChange={(event) => {
                  const property = event.target.value as KeyframeProperty;
                  setKfProperty(property);
                  setKfValue(clipValueFor(property));
                }}
                className={selectClass}
              >
                <option value="x">Position X (px)</option>
                <option value="y">Position Y (px)</option>
                <option value="scale">Scale (%)</option>
                <option value="rotation">Rotation (deg)</option>
                <option value="opacity">Opacity (%)</option>
              </select>
            </label>
            <label className="block min-w-0">
              <span className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                Easing
              </span>
              <select
                value={kfEasing}
                aria-label="Keyframe easing"
                onChange={(event) => setKfEasing(event.target.value as FineEasing)}
                className={selectClass}
              >
                {EASING_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <NumField label="Keyframe time" unit="s" value={kfTime} min={0}
              max={duration} step={1 / fps} onChange={setKfTime} />
            <NumField label="Keyframe value" value={kfValue} step={1} onChange={setKfValue} />
          </div>
          <div className="mt-2.5 flex gap-2">
            <button
              type="button"
              onClick={() => {
                setKfTime(Number(currentTime.toFixed(3)));
                setKfValue(clipValueFor(kfProperty));
              }}
              className={stepButtonClass}
            >
              Use playhead + current value
            </button>
            <button
              type="button"
              onClick={addKeyframe}
              className="flex-1 rounded-[10px] bg-gray-900 px-3 py-2 text-[13px] font-semibold text-white transition hover:bg-gray-700"
            >
              Add keyframe
            </button>
          </div>
          {state.keyframes.length === 0 ? (
            <p className="mt-2.5 rounded-lg bg-gray-50 px-3 py-2 text-[11px] text-gray-500">
              No keyframes yet. Set a property, time, and value, then add one.
            </p>
          ) : (
            <ul className="mt-2.5 flex flex-col gap-1.5">
              {state.keyframes.map((kf) => (
                <li
                  key={kf.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs tabular-nums text-gray-700"
                >
                  <span className="min-w-0 truncate">
                    <span className="font-semibold text-gray-900">{kf.property}</span>
                    {' · '}
                    {kf.time.toFixed(2)}s · {kf.value} · {kf.easing}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeKeyframe(kf.id)}
                    aria-label={`Delete ${kf.property} keyframe at ${kf.time.toFixed(2)} seconds`}
                    className="shrink-0 rounded-md px-2 py-1 text-[11px] font-semibold text-gray-500 transition hover:bg-gray-100 hover:text-gray-900"
                  >
                    Delete
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Guides">
          <div className="flex flex-col gap-2">
            <Toggle
              label="Safe zone"
              hint="Keep face and subtitle inside the platform-safe area"
              checked={state.guides.safeZone}
              onChange={(safeZone) =>
                patch({ guides: { ...state.guides, safeZone } })
              }
            />
            <Toggle
              label="Grid"
              hint="Alignment grid over the preview"
              checked={state.guides.grid}
              onChange={(grid) => patch({ guides: { ...state.guides, grid } })}
            />
          </div>
          <div className={`${grid2} mt-2.5`}>
            <NumField label="Safe margin" unit="% edge" value={state.guides.safeMargin} min={0} max={25} step={0.5}
              onChange={(safeMargin) => patch({ guides: { ...state.guides, safeMargin } })} />
            <NumField label="Grid size" unit="px" value={state.guides.gridSize} min={10} max={540} step={5}
              onChange={(gridSize) => patch({ guides: { ...state.guides, gridSize } })} />
          </div>
        </Section>
      </div>
    </section>
  );
}
