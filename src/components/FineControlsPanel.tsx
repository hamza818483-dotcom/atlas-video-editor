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
  hideLabel?: boolean;
}

function NumField({ label, value, onChange, min, max, step = 1, unit, hideLabel }: NumFieldProps) {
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
      {!hideLabel && (
        <span className="label block truncate">
          {label}
          {unit ? <span className="font-medium normal-case"> ({unit})</span> : null}
        </span>
      )}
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
        className={`field px-2 py-1.5 text-[13px] tabular-nums ${hideLabel ? 'text-right' : 'mt-1'}`}
      />
    </label>
  );
}

/** Grouped row: label | slider | numeric input, always in sync. */
function SliderField(props: NumFieldProps & { min: number; max: number }) {
  const { label, value, onChange, min, max, step = 1, unit } = props;
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span className="label w-28 shrink-0 truncate" title={label}>
        {label}
        {unit ? <span className="font-medium normal-case"> ({unit})</span> : null}
      </span>
      <input
        type="range"
        value={clamp(value, min, max)}
        min={min}
        max={max}
        step={step}
        aria-label={`${label} slider${unit ? ` in ${unit}` : ''}`}
        onChange={(event) => onChange(Number(event.target.value))}
        className="min-w-0 flex-1 cursor-pointer"
      />
      <div className="w-20 shrink-0">
        <NumField {...props} hideLabel />
      </div>
    </div>
  );
}

function Section({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: string;
  children: React.ReactNode;
}) {
  return (
    <fieldset className="mt-5 border-t border-gray-100 dark:border-[#262c36] pt-4 first:mt-0 first:border-t-0 first:pt-0 dark:border-white/10">
      <legend className="float-left mb-2.5 flex w-full items-baseline justify-between gap-2">
        <span className="label">{title}</span>
        {aside ? (
          <span className="min-w-0 truncate text-[11px] text-gray-400 dark:text-gray-500 dark:text-gray-400">
            {aside}
          </span>
        ) : null}
      </legend>
      <div className="clear-both">{children}</div>
    </fieldset>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-3 rounded-[10px] border border-gray-200 dark:border-[#262c36] bg-white dark:bg-[#15181d] px-3 py-2.5 text-left transition hover:border-gray-300 dark:border-white/10 dark:bg-white dark:bg-[#15181d]/5 dark:hover:border-white/20"
    >
      <span className="text-[13px] font-semibold text-gray-900 dark:text-gray-100">{label}</span>
      <span
        aria-hidden="true"
        className={
          'relative h-6 w-11 shrink-0 rounded-full transition-colors ' +
          (checked ? 'bg-[#f05623]' : 'bg-gray-200 dark:bg-white dark:bg-[#15181d]/15')
        }
      >
        <span
          className={
            'absolute top-0.5 h-5 w-5 rounded-full bg-white dark:bg-[#15181d] shadow transition-all ' +
            (checked ? 'left-[22px]' : 'left-0.5')
          }
        />
      </span>
    </button>
  );
}

const grid2 = 'grid grid-cols-2 gap-2.5';
const sliderStack = 'flex flex-col gap-2';
const selectClass = 'field mt-1';
const stepButtonClass = 'btn2 flex-1 disabled:cursor-not-allowed disabled:opacity-40';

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
      <div className="flex items-center justify-between gap-3">
        <h2 className="section-title">Fine Controls</h2>
        <button
          type="button"
          onClick={resetAll}
          className="btn2 shrink-0 px-2.5 py-1 text-xs"
        >
          Reset all
        </button>
      </div>

      <div className="mt-4">
        <Section title="Frame step">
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
            <div className="flex items-end pb-2 text-xs tabular-nums text-gray-500 dark:text-gray-400">
              {currentTime.toFixed(3)}s · frame {frameNumber}
              {duration ? ` / ${duration.toFixed(1)}s` : ''}
            </div>
          </div>
        </Section>

        <Section title="Clip transform" aside={selected?.title}>
          <div className={grid2}>
            <NumField label="Position X" unit="px" value={state.clip.x} step={1}
              onChange={(x) => patch({ clip: { ...state.clip, x } })} />
            <NumField label="Position Y" unit="px" value={state.clip.y} step={1}
              onChange={(y) => patch({ clip: { ...state.clip, y } })} />
          </div>
          <div className={`${sliderStack} mt-2.5`}>
            <SliderField label="Scale" unit="%" value={state.clip.scale} min={1} max={400} step={1}
              onChange={(scale) => patch({ clip: { ...state.clip, scale } })} />
            <SliderField label="Rotation" unit="deg" value={state.clip.rotation} min={-180} max={180} step={0.5}
              onChange={(rotation) => patch({ clip: { ...state.clip, rotation } })} />
            <SliderField label="Opacity" unit="%" value={state.clip.opacity} min={0} max={100} step={1}
              onChange={(opacity) => patch({ clip: { ...state.clip, opacity } })} />
          </div>
          <p className="label mb-2 mt-4">Crop</p>
          <div className={sliderStack}>
            <SliderField label="Top" unit="%" value={state.clip.cropTop} min={0} max={90} step={0.5}
              onChange={(cropTop) => patch({ clip: { ...state.clip, cropTop } })} />
            <SliderField label="Right" unit="%" value={state.clip.cropRight} min={0} max={90} step={0.5}
              onChange={(cropRight) => patch({ clip: { ...state.clip, cropRight } })} />
            <SliderField label="Bottom" unit="%" value={state.clip.cropBottom} min={0} max={90} step={0.5}
              onChange={(cropBottom) => patch({ clip: { ...state.clip, cropBottom } })} />
            <SliderField label="Left" unit="%" value={state.clip.cropLeft} min={0} max={90} step={0.5}
              onChange={(cropLeft) => patch({ clip: { ...state.clip, cropLeft } })} />
          </div>
        </Section>

        <Section title="Text">
          <div className={grid2}>
            <NumField label="Position X" unit="px" value={state.text.x} step={1}
              onChange={(x) => patch({ text: { ...state.text, x } })} />
            <NumField label="Position Y" unit="px" value={state.text.y} step={1}
              onChange={(y) => patch({ text: { ...state.text, y } })} />
          </div>
          <div className={`${sliderStack} mt-2.5`}>
            <SliderField label="Size" unit="px" value={state.text.size} min={8} max={240} step={1}
              onChange={(size) => patch({ text: { ...state.text, size } })} />
            <SliderField label="Letter spacing" unit="px" value={state.text.letterSpacing} min={-5} max={40} step={0.1}
              onChange={(letterSpacing) => patch({ text: { ...state.text, letterSpacing } })} />
            <SliderField label="Line height" unit="×" value={state.text.lineHeight} min={0.8} max={2.5} step={0.05}
              onChange={(lineHeight) => patch({ text: { ...state.text, lineHeight } })} />
          </div>
        </Section>

        <Section title="Subtitle timing">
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

        <Section title="Scrim">
          <div className={sliderStack}>
            <SliderField label="Opacity" unit="%" value={state.scrim.opacity} min={0} max={85} step={1}
              onChange={setScrimOpacity} />
            <SliderField label="Height" unit="% frame" value={state.scrim.height} min={0} max={80} step={1}
              onChange={(height) => patch({ scrim: { ...state.scrim, height } })} />
            <SliderField label="Feather" unit="% scrim" value={state.scrim.feather} min={0} max={100} step={1}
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
            <span className="label block">Easing</span>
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
            label="Duration"
            unit="ms"
            value={state.transitionDurationMs}
            min={0}
            max={2000}
            step={10}
            onChange={(transitionDurationMs) => patch({ transitionDurationMs })}
          />
        </Section>

        <Section title="Audio">
          <SliderField label="Gain" unit="dB" value={state.audio.gainDb} min={-24} max={12} step={0.5}
            onChange={(gainDb) => patch({ audio: { ...state.audio, gainDb } })} />
          <div className={`${grid2} mt-2.5`}>
            <NumField label="Fade in" unit="ms" value={state.audio.fadeInMs} min={0} max={5000} step={10}
              onChange={(fadeInMs) => patch({ audio: { ...state.audio, fadeInMs } })} />
            <NumField label="Fade out" unit="ms" value={state.audio.fadeOutMs} min={0} max={5000} step={10}
              onChange={(fadeOutMs) => patch({ audio: { ...state.audio, fadeOutMs } })} />
          </div>
        </Section>

        <Section title="Colour grade">
          <div className={sliderStack}>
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

        <Section title="Keyframes">
          <div className={grid2}>
            <label className="block min-w-0">
              <span className="label block">Property</span>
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
              <span className="label block">Easing</span>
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
            <NumField label="Time" unit="s" value={kfTime} min={0}
              max={duration} step={1 / fps} onChange={setKfTime} />
            <NumField label="Value" value={kfValue} step={1} onChange={setKfValue} />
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
              Use playhead
            </button>
            <button type="button" onClick={addKeyframe} className="btn flex-1">
              Add keyframe
            </button>
          </div>
          {state.keyframes.length === 0 ? (
            <p className="mt-2.5 text-xs text-gray-400 dark:text-gray-500 dark:text-gray-400">No keyframes</p>
          ) : (
            <ul className="mt-2.5 flex flex-col gap-1.5">
              {state.keyframes.map((kf) => (
                <li
                  key={kf.id}
                  className="flex items-center justify-between gap-2 rounded-[10px] border border-gray-200 dark:border-[#262c36] bg-white dark:bg-[#15181d] px-2.5 py-1.5 text-xs tabular-nums text-gray-600 dark:border-white/10 dark:bg-white dark:bg-[#15181d]/5 dark:text-gray-300"
                >
                  <span className="min-w-0 truncate">
                    <span className="font-semibold text-gray-900 dark:text-gray-100">{kf.property}</span>
                    {' · '}
                    {kf.time.toFixed(2)}s · {kf.value} · {kf.easing}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeKeyframe(kf.id)}
                    aria-label={`Delete ${kf.property} keyframe at ${kf.time.toFixed(2)} seconds`}
                    className="shrink-0 rounded-md px-2 py-1 text-[11px] font-semibold text-gray-500 dark:text-gray-400 transition hover:bg-gray-100 dark:bg-[#1c2027] hover:text-gray-900 dark:text-gray-400 dark:hover:bg-white dark:bg-[#15181d]/10 dark:hover:text-white"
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
              checked={state.guides.safeZone}
              onChange={(safeZone) =>
                patch({ guides: { ...state.guides, safeZone } })
              }
            />
            <Toggle
              label="Grid"
              checked={state.guides.grid}
              onChange={(grid) => patch({ guides: { ...state.guides, grid } })}
            />
          </div>
          <div className={`${sliderStack} mt-2.5`}>
            <SliderField label="Safe margin" unit="% edge" value={state.guides.safeMargin} min={0} max={25} step={0.5}
              onChange={(safeMargin) => patch({ guides: { ...state.guides, safeMargin } })} />
            <SliderField label="Grid size" unit="px" value={state.guides.gridSize} min={10} max={540} step={5}
              onChange={(gridSize) => patch({ guides: { ...state.guides, gridSize } })} />
          </div>
        </Section>
      </div>
    </section>
  );
}
