import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';

/**
 * CountdownPanel — countdown / timer / number-reveal animations.
 *
 * Self-contained: no deps beyond React, styles from app tokens + Tailwind
 * classes already used by the other panels, so it drops into any panel slot
 * without touching global CSS or App.
 *
 * Usage (parent wiring, not done here):
 *   <CountdownPanel onAdd={(sel) => addClip({
 *     title: sel.title, track: sel.track, duration: sel.duration,
 *     text: sel.text,
 *   })} />
 *
 * The selection carries everything a renderer needs:
 *   { kind:'countdown', presetId, category, from, to, durationMs, stepMs,
 *     label, endLabel, suffix, color, digits, format, sfx, className, css }
 * Render it deterministically at any playhead time with the exported
 * <CountdownPreview selection elapsedMs={t} /> (preview + export share the
 * same frame maths), or use countdownValueAt(sel, t) for a canvas exporter.
 * `css` holds the motion keyframes for a DOM overlay; the changing number
 * itself is value-driven, so it must be updated from countdownValueAt.
 */

export type CountdownCategory = 'Countdown' | 'Timer' | 'Number Reveal';
export type CountdownDigits = 'bn' | 'en';
export type CountdownFormat = 'number' | 'mm:ss' | 'percent' | 'score' | 'rank';
export type CountdownSfx = 'none' | 'tick' | 'tick-beep';

export type CountdownPresetId =
  | 'classic-321'
  | 'ring-countdown'
  | 'flip-countdown'
  | 'bar-countdown'
  | 'pulse-countdown'
  | 'exam-timer'
  | 'stopwatch'
  | 'timer-bar'
  | 'dots-timer'
  | 'deadline-chip'
  | 'count-up'
  | 'odometer-roll'
  | 'pop-number'
  | 'percent-ring'
  | 'rank-reveal'
  | 'score-reveal';

export interface CountdownPreset {
  id: CountdownPresetId;
  name: string;
  /** Bengali label shown under the name and included in search. */
  bn: string;
  category: CountdownCategory;
  description: string;
  keywords: string;
  format: CountdownFormat;
  /** Default start / end values and total duration for this preset. */
  from: number;
  to: number;
  durationMs: number;
  label: string;
  endLabel: string;
  suffix: string;
}

export const COUNTDOWN_PRESETS: CountdownPreset[] = [
  // ---- Countdown ----------------------------------------------------------
  { id: 'classic-321', name: 'Classic 3·2·1', bn: 'ক্লাসিক কাউন্টডাউন', category: 'Countdown', format: 'number',
    description: 'Big number zooms in each second, then the start word pops. Quiz / challenge opener.',
    keywords: '321 three two one go start quiz challenge', from: 3, to: 0, durationMs: 3000, label: 'শুরু হচ্ছে', endLabel: 'শুরু!', suffix: '' },
  { id: 'ring-countdown', name: 'Ring Countdown', bn: 'রিং কাউন্টডাউন', category: 'Countdown', format: 'number',
    description: 'Circular ring depletes around the number. Clean, premium, face-safe corner size.',
    keywords: 'circle ring progress seconds round', from: 5, to: 0, durationMs: 5000, label: 'ভাবুন', endLabel: 'সময় শেষ', suffix: '' },
  { id: 'flip-countdown', name: 'Flip Countdown', bn: 'ফ্লিপ কাউন্টডাউন', category: 'Countdown', format: 'number',
    description: 'Split-flap style digit flips over every second. Scoreboard feel.',
    keywords: 'flip flap board digit split clock', from: 5, to: 0, durationMs: 5000, label: 'উত্তর দিন', endLabel: 'শেষ!', suffix: '' },
  { id: 'bar-countdown', name: 'Bar Countdown', bn: 'বার কাউন্টডাউন', category: 'Countdown', format: 'number',
    description: 'Bar shrinks with the seconds beside it. Sits under a question without covering it.',
    keywords: 'bar shrink progress question mcq seconds', from: 10, to: 0, durationMs: 10000, label: 'সময় বাকি', endLabel: 'সময় শেষ', suffix: '' },
  { id: 'pulse-countdown', name: 'Pulse Countdown', bn: 'পালস কাউন্টডাউন', category: 'Countdown', format: 'number',
    description: 'Number pulses with an expanding ripple each second. Last seconds turn red.',
    keywords: 'pulse ripple heartbeat urgent alarm', from: 5, to: 0, durationMs: 5000, label: 'তাড়াতাড়ি', endLabel: 'শেষ!', suffix: '' },

  // ---- Timer --------------------------------------------------------------
  { id: 'exam-timer', name: 'Exam Timer', bn: 'পরীক্ষার টাইমার', category: 'Timer', format: 'mm:ss',
    description: 'mm:ss pill, colon blinks, final seconds pulse red. Model-test / live-exam corner.',
    keywords: 'exam mm ss clock pill model test live', from: 60, to: 0, durationMs: 60000, label: 'সময় বাকি', endLabel: 'সময় শেষ', suffix: '' },
  { id: 'stopwatch', name: 'Stopwatch', bn: 'স্টপওয়াচ', category: 'Timer', format: 'mm:ss',
    description: 'Counts up with tenths. "কত সেকেন্ডে পারলেন?" challenge timing.',
    keywords: 'stopwatch count up tenths challenge speed', from: 0, to: 30, durationMs: 30000, label: 'সময় লাগল', endLabel: 'হয়ে গেছে!', suffix: '' },
  { id: 'timer-bar', name: 'Timer Bar', bn: 'টাইমার বার', category: 'Timer', format: 'mm:ss',
    description: 'Thin top bar drains across the frame with the time at its end. Retention-safe.',
    keywords: 'top bar drain thin retention progress', from: 30, to: 0, durationMs: 30000, label: 'সময় বাকি', endLabel: 'সময় শেষ', suffix: '' },
  { id: 'dots-timer', name: 'Dots Timer', bn: 'ডট টাইমার', category: 'Timer', format: 'number',
    description: 'Row of dots goes out one by one. No digits — pure tension for a pause.',
    keywords: 'dots extinguish pause tension minimal', from: 5, to: 0, durationMs: 5000, label: 'ভাবুন', endLabel: 'উত্তর!', suffix: '' },
  { id: 'deadline-chip', name: 'Deadline Chip', bn: 'ডেডলাইন চিপ', category: 'Timer', format: 'mm:ss',
    description: 'Glass chip: label + time left, dot blinks faster near the end. Offer / enroll deadline.',
    keywords: 'chip glass deadline offer enroll hurry', from: 30, to: 0, durationMs: 30000, label: 'অফার শেষ হতে বাকি', endLabel: 'অফার শেষ', suffix: '' },

  // ---- Number Reveal ------------------------------------------------------
  { id: 'count-up', name: 'Count Up', bn: 'সংখ্যা গোনা', category: 'Number Reveal', format: 'number',
    description: 'Eased count from zero to the target. Students, marks, views, results.',
    keywords: 'count up total students marks views result', from: 0, to: 17419, durationMs: 2200, label: 'শিক্ষার্থী', endLabel: '', suffix: '+' },
  { id: 'odometer-roll', name: 'Odometer Roll', bn: 'অডোমিটার রোল', category: 'Number Reveal', format: 'number',
    description: 'Digit wheels roll up and lock one by one. Price / score / rank reveal.',
    keywords: 'odometer roll digits wheel lock price', from: 0, to: 950, durationMs: 2000, label: 'নম্বর', endLabel: '', suffix: '' },
  { id: 'pop-number', name: 'Pop Number', bn: 'পপ সংখ্যা', category: 'Number Reveal', format: 'number',
    description: 'One huge number pops with overshoot and an underline draws in. "মাত্র ২ মার্ক" hook.',
    keywords: 'pop big hook overshoot underline mark', from: 0, to: 2, durationMs: 1200, label: 'মাত্র', endLabel: 'মার্ক', suffix: '' },
  { id: 'percent-ring', name: 'Percent Ring', bn: 'পারসেন্ট রিং', category: 'Number Reveal', format: 'percent',
    description: 'Ring fills while the percentage counts. Accuracy / syllabus-complete stat.',
    keywords: 'percent ring accuracy stat fill circle', from: 0, to: 92, durationMs: 2000, label: 'সঠিক উত্তর', endLabel: '', suffix: '%' },
  { id: 'rank-reveal', name: 'Rank Reveal', bn: 'র‍্যাংক প্রকাশ', category: 'Number Reveal', format: 'rank',
    description: 'Rank slides in with a shine sweep. Topper / merit-position moment.',
    keywords: 'rank topper merit position shine first', from: 50, to: 1, durationMs: 1800, label: 'মেরিট পজিশন', endLabel: '', suffix: '' },
  { id: 'score-reveal', name: 'Score Reveal', bn: 'স্কোর প্রকাশ', category: 'Number Reveal', format: 'score',
    description: 'Score counts up beside "/১০০" and settles with a pop. MCQ result card.',
    keywords: 'score result mcq marks hundred card', from: 0, to: 95, durationMs: 2000, label: 'তোমার স্কোর', endLabel: '', suffix: '/১০০' },
];

export const getCountdownPreset = (id: CountdownPresetId): CountdownPreset =>
  COUNTDOWN_PRESETS.find((p) => p.id === id) ?? COUNTDOWN_PRESETS[0];

export interface CountdownSelection {
  kind: 'countdown';
  presetId: CountdownPresetId;
  /** Same as presetId, for generic graphic-clip handlers. */
  id: CountdownPresetId;
  name: string;
  bn: string;
  category: CountdownCategory;
  /** Timeline-clip friendly title, e.g. "Classic 3·2·1 · ৩→০". */
  title: string;
  track: 'graphic';
  /** Clip duration in seconds (durationMs / 1000). */
  duration: number;
  durationMs: number;
  /** Milliseconds per whole step (countdown / dots); durationMs otherwise. */
  stepMs: number;
  from: number;
  to: number;
  label: string;
  endLabel: string;
  suffix: string;
  format: CountdownFormat;
  digits: CountdownDigits;
  color: string;
  colour: string;
  sfx: CountdownSfx;
  /** Plain-text summary for clip text / captions. */
  text: string;
  /** Class for a DOM overlay wrapper. */
  className: string;
  /** Ready-to-inject motion keyframes for this selection. */
  css: string;
}

export interface CountdownPanelProps {
  onAdd: (selection: CountdownSelection) => void;
  /** Controlled colour (any CSS colour, hex preferred). */
  color?: string;
  colour?: string;
  defaultColor?: string;
  onColorChange?: (color: string) => void;
  className?: string;
}

// ---------------------------------------------------------------------------
// Value maths (shared by panel preview, Preview overlay and export)
// ---------------------------------------------------------------------------

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
export const toBnDigits = (value: string | number): string =>
  String(value).replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]);

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const easeOutBack = (t: number) => {
  const c = 1.70158;
  const u = t - 1;
  return 1 + (c + 1) * u * u * u + c * u * u;
};

/** Whole steps in a countdown (3→0 is 3 steps; the 0 shows as endLabel). */
export function countdownSteps(from: number, to: number): number {
  return Math.max(1, Math.round(Math.abs(from - to)));
}

export interface CountdownFrame {
  /** 0..1 across the whole animation. */
  progress: number;
  /** 0..1 inside the current whole step (countdown presets). */
  stepProgress: number;
  /** Current numeric value (already eased for reveals). */
  value: number;
  /** Integer shown by step presets. */
  stepValue: number;
  /** True once elapsed >= durationMs (endLabel / settled state). */
  done: boolean;
  /** True in the last 20% (or last step) — red/urgent styling. */
  urgent: boolean;
}

type FrameConfig = Pick<CountdownSelection, 'category' | 'from' | 'to' | 'durationMs'>;

/** Deterministic frame at `elapsedMs` from the clip start. */
export function countdownValueAt(cfg: FrameConfig, elapsedMs: number): CountdownFrame {
  const durationMs = Math.max(1, cfg.durationMs);
  const progress = clamp01(elapsedMs / durationMs);
  const done = elapsedMs >= durationMs;
  const steps = countdownSteps(cfg.from, cfg.to);
  const stepFloat = progress * steps;
  const stepIndex = Math.min(steps - 1, Math.floor(stepFloat));
  const stepProgress = done ? 1 : stepFloat - stepIndex;
  const direction = cfg.to >= cfg.from ? 1 : -1;

  let value: number;
  let stepValue: number;
  if (cfg.category === 'Number Reveal') {
    // Rank counts down to the position; everything else counts up, eased.
    value = cfg.from + (cfg.to - cfg.from) * easeOutCubic(progress);
    stepValue = Math.round(value);
  } else if (cfg.category === 'Timer' && cfg.from < cfg.to) {
    value = cfg.from + (cfg.to - cfg.from) * progress; // stopwatch: linear
    stepValue = Math.floor(value);
  } else {
    // Countdown / draining timer: value holds, then ticks each step.
    const remainingSteps = steps - stepIndex;
    stepValue = done ? cfg.to : cfg.to + direction * remainingSteps;
    value = done ? cfg.to : cfg.from + (cfg.to - cfg.from) * progress;
  }
  return {
    progress,
    stepProgress,
    value,
    stepValue,
    done,
    urgent: !done && (progress >= 0.8 || (cfg.category !== 'Number Reveal' && steps - stepIndex <= 1)),
  };
}

/** Format a value for display in the chosen digit script. */
export function formatCountdownValue(
  value: number,
  format: CountdownFormat,
  digits: CountdownDigits,
  opts: { tenths?: boolean } = {},
): string {
  const num = (n: number) => {
    const grouped = Math.round(n).toLocaleString('en-US');
    return digits === 'bn' ? toBnDigits(grouped) : grouped;
  };
  switch (format) {
    case 'mm:ss': {
      const total = Math.max(0, value);
      const m = Math.floor(total / 60);
      const s = Math.floor(total % 60);
      const base = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
      const withTenths = opts.tenths ? `${base}.${Math.floor((total % 1) * 10)}` : base;
      return digits === 'bn' ? toBnDigits(withTenths) : withTenths;
    }
    case 'percent':
      return `${num(value)}%`;
    case 'rank':
      return `#${num(value)}`;
    case 'score':
    case 'number':
    default:
      return num(value);
  }
}

// ---------------------------------------------------------------------------
// CSS for a DOM overlay (motion only; number comes from countdownValueAt)
// ---------------------------------------------------------------------------

const MOTION_KEYFRAMES: Partial<Record<CountdownPresetId, string>> = {
  'classic-321': `@keyframes cd-pop{0%{opacity:0;transform:scale(1.9)}18%{opacity:1;transform:scale(1)}78%{opacity:1;transform:scale(.96)}100%{opacity:0;transform:scale(.88)}}`,
  'ring-countdown': `@keyframes cd-ring{from{stroke-dashoffset:0}to{stroke-dashoffset:var(--cd-circ,283)}}`,
  'flip-countdown': `@keyframes cd-flip{0%{transform:perspective(500px) rotateX(-88deg);opacity:.2}45%,100%{transform:perspective(500px) rotateX(0);opacity:1}}`,
  'bar-countdown': `@keyframes cd-shrink{from{transform:scaleX(1)}to{transform:scaleX(0)}}`,
  'pulse-countdown': `@keyframes cd-pulse{0%{transform:scale(1.35)}35%{transform:scale(1)}100%{transform:scale(1.06)}}@keyframes cd-ripple{0%{opacity:.55;transform:scale(.55)}100%{opacity:0;transform:scale(1.5)}}`,
  'exam-timer': `@keyframes cd-blink{0%,55%{opacity:1}56%,100%{opacity:.25}}@keyframes cd-urgent{0%,100%{transform:scale(1)}50%{transform:scale(1.07)}}`,
  stopwatch: `@keyframes cd-blink{0%,55%{opacity:1}56%,100%{opacity:.25}}`,
  'timer-bar': `@keyframes cd-shrink{from{transform:scaleX(1)}to{transform:scaleX(0)}}`,
  'dots-timer': `@keyframes cd-dot{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.35;transform:scale(.8)}}`,
  'deadline-chip': `@keyframes cd-blink{0%,55%{opacity:1}56%,100%{opacity:.2}}`,
  'count-up': `@keyframes cd-rise{0%{opacity:0;transform:translateY(16px)}100%{opacity:1;transform:translateY(0)}}`,
  'odometer-roll': `@keyframes cd-roll{from{transform:translateY(0)}to{transform:translateY(-90%)}}`,
  'pop-number': `@keyframes cd-bigpop{0%{opacity:0;transform:scale(.3)}55%{opacity:1;transform:scale(1.16)}75%{transform:scale(.96)}100%{opacity:1;transform:scale(1)}}@keyframes cd-underline{from{transform:scaleX(0)}to{transform:scaleX(1)}}`,
  'percent-ring': `@keyframes cd-ring{from{stroke-dashoffset:var(--cd-circ,283)}to{stroke-dashoffset:calc(var(--cd-circ,283)*(1 - var(--cd-fill,.9)))}}`,
  'rank-reveal': `@keyframes cd-slide{0%{opacity:0;transform:translateX(-46px)}100%{opacity:1;transform:translateX(0)}}@keyframes cd-shine{0%{transform:translateX(-130%) skewX(-18deg)}100%{transform:translateX(230%) skewX(-18deg)}}`,
  'score-reveal': `@keyframes cd-bigpop{0%{opacity:0;transform:scale(.6)}60%{opacity:1;transform:scale(1.1)}100%{opacity:1;transform:scale(1)}}`,
};

export function buildCountdownCss(
  presetId: CountdownPresetId,
  opts: { className?: string; durationMs?: number; color?: string } = {},
): string {
  const cls = (opts.className ?? 'atlas-countdown').replace(/[^a-zA-Z0-9_-]/g, '') || 'atlas-countdown';
  const color = safeColor(opts.color ?? FALLBACK_COLOR);
  const dur = Math.max(100, opts.durationMs ?? getCountdownPreset(presetId).durationMs);
  return [
    `.${cls}{--cd-color:${color};--cd-duration:${dur}ms;color:var(--cd-color);font-variant-numeric:tabular-nums}`,
    MOTION_KEYFRAMES[presetId] ?? '',
  ].join('\n');
}

// ---------------------------------------------------------------------------
// Preview renderer (deterministic: same elapsedMs => same frame)
// ---------------------------------------------------------------------------

export interface CountdownPreviewProps {
  selection: Pick<
    CountdownSelection,
    'presetId' | 'category' | 'from' | 'to' | 'durationMs' | 'label' | 'endLabel' | 'suffix' | 'format' | 'digits' | 'color'
  >;
  elapsedMs: number;
  /** Stage height in px; type scales from it. Default 148. */
  height?: number;
  className?: string;
}

const URGENT = '#DC2626';

export function CountdownPreview({ selection: sel, elapsedMs, height = 148, className }: CountdownPreviewProps) {
  const frame = countdownValueAt(sel, elapsedMs);
  const color = frame.urgent && sel.category !== 'Number Reveal' ? URGENT : safeColor(sel.color);
  const big = Math.round(height * 0.52);
  const labelStyle: CSSProperties = {
    fontSize: Math.max(10, height * 0.1), fontWeight: 700, letterSpacing: '.04em',
    color: 'rgba(255,255,255,.82)', textAlign: 'center', lineHeight: 1.25,
  };
  const stage: CSSProperties = {
    height, width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center',
    justifyContent: 'center', gap: height * 0.04, overflow: 'hidden', position: 'relative',
    background: 'radial-gradient(120% 140% at 50% 0%, #26282E 0%, #14161A 62%)',
    color: '#fff', fontVariantNumeric: 'tabular-nums', userSelect: 'none',
  };
  const shown = (v: number, tenths = false) => formatCountdownValue(v, sel.format, sel.digits, { tenths });
  const endText = frame.done && sel.endLabel ? sel.endLabel : null;

  const ring = (fill: number, center: string, sub?: string) => {
    const r = 42;
    const circ = 2 * Math.PI * r;
    const size = height * 0.86;
    return (
      <div style={{ position: 'relative', width: size, height: size }}>
        <svg viewBox="0 0 100 100" width={size} height={size} style={{ transform: 'rotate(-90deg)' }} aria-hidden="true">
          <circle cx="50" cy="50" r={r} fill="none" stroke="rgba(255,255,255,.14)" strokeWidth="7" />
          <circle cx="50" cy="50" r={r} fill="none" stroke={color} strokeWidth="7" strokeLinecap="round"
            strokeDasharray={circ} strokeDashoffset={circ * (1 - clamp01(fill))} />
        </svg>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
          <span style={{ fontSize: size * 0.34, fontWeight: 800, lineHeight: 1 }}>{center}</span>
          {sub ? <span style={{ ...labelStyle, fontSize: Math.max(9, size * 0.1) }}>{sub}</span> : null}
        </div>
      </div>
    );
  };

  let body: React.ReactNode;
  switch (sel.presetId) {
    case 'classic-321': {
      const t = frame.stepProgress;
      const scale = frame.done ? 1 : 1.9 - 0.9 * easeOutCubic(Math.min(1, t / 0.22));
      const opacity = frame.done ? 1 : t > 0.8 ? 1 - (t - 0.8) / 0.2 : Math.min(1, t / 0.1 + 0.15);
      body = (
        <>
          <div style={{ fontSize: endText ? big * 0.72 : big, fontWeight: 800, lineHeight: 1, color, opacity, transform: `scale(${scale})` }}>
            {endText ?? shown(frame.stepValue)}
          </div>
          {!endText && sel.label ? <div style={labelStyle}>{sel.label}</div> : null}
        </>
      );
      break;
    }
    case 'ring-countdown':
      body = ring(1 - frame.progress, endText ?? shown(frame.stepValue), endText ? undefined : sel.label);
      break;
    case 'flip-countdown': {
      const t = Math.min(1, frame.stepProgress / 0.45);
      const rot = frame.done ? 0 : -88 * (1 - easeOutCubic(t));
      body = (
        <>
          <div style={{ background: '#1E2026', border: '1px solid rgba(255,255,255,.14)', borderRadius: 10, padding: `${height * 0.05}px ${height * 0.14}px`, position: 'relative', transform: `perspective(500px) rotateX(${rot}deg)`, transformOrigin: '50% 0%' }}>
            <span style={{ fontSize: big * 0.92, fontWeight: 800, lineHeight: 1, color }}>{endText ?? shown(frame.stepValue)}</span>
            <span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, top: '50%', height: 1, background: 'rgba(0,0,0,.55)' }} />
          </div>
          {sel.label && !endText ? <div style={labelStyle}>{sel.label}</div> : null}
        </>
      );
      break;
    }
    case 'bar-countdown':
    case 'timer-bar': {
      const top = sel.presetId === 'timer-bar';
      body = (
        <div style={{ width: '86%', display: 'flex', flexDirection: 'column', gap: height * 0.07, alignItems: 'stretch' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <span style={{ ...labelStyle, textAlign: 'left' }}>{endText ?? sel.label}</span>
            <span style={{ fontSize: height * (top ? 0.2 : 0.3), fontWeight: 800, color, lineHeight: 1 }}>
              {top ? shown(frame.value) : shown(frame.stepValue)}
            </span>
          </div>
          <div style={{ height: top ? 5 : 12, borderRadius: 999, background: 'rgba(255,255,255,.14)', overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${(1 - frame.progress) * 100}%`, background: color, borderRadius: 999 }} />
          </div>
        </div>
      );
      break;
    }
    case 'pulse-countdown': {
      const t = frame.stepProgress;
      const scale = frame.done ? 1 : 1 + 0.35 * Math.exp(-4 * t) * Math.cos(t * Math.PI * 2);
      body = (
        <>
          <div style={{ position: 'relative', width: height * 0.78, height: height * 0.78, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {!frame.done ? [0, 0.35].map((off) => {
              const rt = clamp01((t - off) / (1 - off));
              return <span key={off} aria-hidden="true" style={{ position: 'absolute', inset: 0, borderRadius: '50%', border: `2px solid ${color}`, opacity: 0.55 * (1 - rt), transform: `scale(${0.55 + 0.95 * rt})` }} />;
            }) : null}
            <span style={{ fontSize: endText ? big * 0.6 : big, fontWeight: 800, lineHeight: 1, color, transform: `scale(${scale})` }}>
              {endText ?? shown(frame.stepValue)}
            </span>
          </div>
          {sel.label && !endText ? <div style={labelStyle}>{sel.label}</div> : null}
        </>
      );
      break;
    }
    case 'exam-timer':
    case 'stopwatch': {
      const up = sel.presetId === 'stopwatch';
      const text = endText ?? shown(frame.value, up);
      const blink = Math.floor(elapsedMs / 500) % 2 === 0;
      const parts = text.split(':');
      body = (
        <>
          <div style={{
            display: 'flex', alignItems: 'center', gap: height * 0.06, borderRadius: 999,
            padding: `${height * 0.07}px ${height * 0.14}px`,
            background: frame.urgent ? 'rgba(220,38,38,.18)' : 'rgba(255,255,255,.08)',
            border: `1px solid ${frame.urgent ? URGENT : 'rgba(255,255,255,.18)'}`,
            transform: frame.urgent ? `scale(${1 + 0.05 * Math.sin(elapsedMs / 140)})` : undefined,
          }}>
            <span aria-hidden="true" style={{ width: height * 0.07, height: height * 0.07, borderRadius: '50%', background: color, opacity: blink ? 1 : 0.25 }} />
            <span style={{ fontSize: height * 0.3, fontWeight: 800, lineHeight: 1, color: frame.urgent ? '#FCA5A5' : '#fff' }}>
              {parts.length === 2 ? <>{parts[0]}<span style={{ opacity: blink ? 1 : 0.3 }}>:</span>{parts[1]}</> : text}
            </span>
          </div>
          {sel.label && !endText ? <div style={labelStyle}>{sel.label}</div> : null}
        </>
      );
      break;
    }
    case 'dots-timer': {
      const total = countdownSteps(sel.from, sel.to);
      const lit = frame.done ? 0 : Math.max(0, total - Math.floor(frame.progress * total));
      body = (
        <>
          <div style={{ display: 'flex', gap: height * 0.07 }} aria-hidden="true">
            {Array.from({ length: total }, (_, i) => (
              <span key={i} style={{
                width: height * 0.11, height: height * 0.11, borderRadius: '50%',
                background: i < lit ? color : 'rgba(255,255,255,.16)',
                transform: i === lit - 1 ? `scale(${1.25 - 0.25 * frame.stepProgress})` : undefined,
                opacity: i < lit ? 1 : 0.6,
              }} />
            ))}
          </div>
          <div style={labelStyle}>{endText ?? sel.label}</div>
        </>
      );
      break;
    }
    case 'deadline-chip': {
      const blinkMs = frame.urgent ? 220 : 550;
      const blink = Math.floor(elapsedMs / blinkMs) % 2 === 0;
      body = (
        <div style={{
          display: 'flex', alignItems: 'center', gap: height * 0.07, borderRadius: 999,
          padding: `${height * 0.08}px ${height * 0.15}px`,
          background: 'rgba(255,255,255,.1)', border: '1px solid rgba(255,255,255,.22)',
          backdropFilter: 'blur(6px)',
        }}>
          <span aria-hidden="true" style={{ width: height * 0.07, height: height * 0.07, borderRadius: '50%', background: color, opacity: blink ? 1 : 0.2 }} />
          <span style={{ ...labelStyle, fontSize: Math.max(10, height * 0.11) }}>{endText ?? sel.label}</span>
          {!endText ? <span style={{ fontSize: height * 0.22, fontWeight: 800, lineHeight: 1, color }}>{shown(frame.value)}</span> : null}
        </div>
      );
      break;
    }
    case 'count-up':
      body = (
        <>
          <div style={{ fontSize: big * 0.86, fontWeight: 800, lineHeight: 1, color, opacity: Math.min(1, frame.progress * 4 + 0.1), transform: `translateY(${(1 - easeOutCubic(frame.progress)) * 14}px)` }}>
            {shown(frame.value)}{sel.suffix}
          </div>
          {sel.label ? <div style={labelStyle}>{sel.label}</div> : null}
        </>
      );
      break;
    case 'odometer-roll': {
      const target = String(Math.max(0, Math.round(sel.to)));
      const digitH = big * 0.9;
      body = (
        <>
          <div style={{ display: 'flex', gap: 3 }} aria-label={shown(sel.to)}>
            {target.split('').map((ch, i) => {
              // Each wheel locks left-to-right across the duration.
              const local = clamp01((frame.progress - i * 0.14) / 0.72);
              const pos = easeOutCubic(local) * (Number(ch) + 10); // one full extra turn
              return (
                <span key={i} aria-hidden="true" style={{ height: digitH, width: digitH * 0.62, overflow: 'hidden', borderRadius: 6, background: '#1E2026', border: '1px solid rgba(255,255,255,.14)' }}>
                  <span style={{ display: 'block', transform: `translateY(${-pos * digitH}px)` }}>
                    {Array.from({ length: 21 }, (_, n) => (
                      <span key={n} style={{ display: 'flex', height: digitH, alignItems: 'center', justifyContent: 'center', fontSize: digitH * 0.78, fontWeight: 800, color }}>
                        {sel.digits === 'bn' ? BN_DIGITS[n % 10] : n % 10}
                      </span>
                    ))}
                  </span>
                </span>
              );
            })}
            {sel.suffix ? <span style={{ fontSize: big * 0.6, fontWeight: 800, color, alignSelf: 'center' }}>{sel.suffix}</span> : null}
          </div>
          {sel.label ? <div style={labelStyle}>{sel.label}</div> : null}
        </>
      );
      break;
    }
    case 'pop-number': {
      const scale = 0.3 + 0.7 * easeOutBack(clamp01(frame.progress / 0.55));
      body = (
        <>
          {sel.label ? <div style={{ ...labelStyle, fontSize: Math.max(11, height * 0.13) }}>{sel.label}</div> : null}
          <div style={{ fontSize: big * 1.05, fontWeight: 800, lineHeight: 1, color, opacity: Math.min(1, frame.progress * 5), transform: `scale(${scale})` }}>
            {shown(sel.to)}{sel.suffix}
          </div>
          <div aria-hidden="true" style={{ height: 4, width: height * 0.62, borderRadius: 999, background: color, transformOrigin: 'left', transform: `scaleX(${easeOutCubic(clamp01((frame.progress - 0.35) / 0.5))})` }} />
          {sel.endLabel ? <div style={{ ...labelStyle, opacity: clamp01((frame.progress - 0.55) / 0.35) }}>{sel.endLabel}</div> : null}
        </>
      );
      break;
    }
    case 'percent-ring':
      body = ring(frame.value / 100, `${shown(frame.value)}`, sel.label);
      break;
    case 'rank-reveal': {
      const slide = easeOutCubic(clamp01(frame.progress / 0.45));
      const shine = clamp01((frame.progress - 0.45) / 0.5);
      body = (
        <>
          {sel.label ? <div style={labelStyle}>{sel.label}</div> : null}
          <div style={{ position: 'relative', overflow: 'hidden', borderRadius: 10, padding: `${height * 0.03}px ${height * 0.16}px`, opacity: slide, transform: `translateX(${(1 - slide) * -46}px)` }}>
            <span style={{ fontSize: big, fontWeight: 800, lineHeight: 1, color }}>{shown(frame.value)}</span>
            <span aria-hidden="true" style={{ position: 'absolute', top: 0, bottom: 0, width: '34%', background: 'linear-gradient(90deg,transparent,rgba(255,255,255,.35),transparent)', transform: `translateX(${-130 + shine * 360}%) skewX(-18deg)` }} />
          </div>
        </>
      );
      break;
    }
    case 'score-reveal': {
      const settle = frame.progress > 0.85 ? 1 + 0.08 * Math.sin(((frame.progress - 0.85) / 0.15) * Math.PI) : 1;
      body = (
        <>
          {sel.label ? <div style={labelStyle}>{sel.label}</div> : null}
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, transform: `scale(${settle})` }}>
            <span style={{ fontSize: big, fontWeight: 800, lineHeight: 1, color }}>{shown(frame.value)}</span>
            <span style={{ fontSize: big * 0.42, fontWeight: 700, color: 'rgba(255,255,255,.65)' }}>{sel.suffix}</span>
          </div>
        </>
      );
      break;
    }
    default:
      body = <div style={{ fontSize: big, fontWeight: 800, color }}>{shown(frame.stepValue)}</div>;
  }

  return (
    <div className={className} style={stage} role="img"
      aria-label={`${sel.label} ${formatCountdownValue(sel.to, sel.format, sel.digits)}`.trim()}>
      {body}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Panel
// ---------------------------------------------------------------------------

const CATEGORIES: Array<'All' | CountdownCategory> = ['All', 'Countdown', 'Timer', 'Number Reveal'];
const CATEGORY_BN: Record<'All' | CountdownCategory, string> = {
  All: 'সব', Countdown: 'কাউন্টডাউন', Timer: 'টাইমার', 'Number Reveal': 'সংখ্যা প্রকাশ',
};
const SWATCHES = ['#FF8A50', '#F97316', '#793CD5', '#2563EB', '#16A34A', '#DC2626', '#EAB308', '#FFFFFF'];
const FALLBACK_COLOR = '#FF8A50';
const HOLD_MS = 1000; // preview holds the end state, then loops

function safeColor(value: string | undefined): string {
  const v = (value ?? '').trim();
  return /^[#a-zA-Z0-9(),.%\s-]+$/.test(v) && v.length <= 32 ? v : FALLBACK_COLOR;
}
function toHex6(value: string): string {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim());
  if (!m) return FALLBACK_COLOR;
  const h = m[1];
  return `#${h.length === 3 ? h.split('').map((c) => c + c).join('') : h}`.toUpperCase();
}

export default function CountdownPanel({
  onAdd, color, colour, defaultColor, onColorChange, className,
}: CountdownPanelProps) {
  const propColor = color ?? colour;
  const [ownColor, setOwnColor] = useState(() => safeColor(propColor ?? defaultColor ?? FALLBACK_COLOR));
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'All' | CountdownCategory>('All');
  const [presetId, setPresetId] = useState<CountdownPresetId>('classic-321');
  const preset = getCountdownPreset(presetId);

  const [from, setFrom] = useState(preset.from);
  const [to, setTo] = useState(preset.to);
  const [durationSec, setDurationSec] = useState(preset.durationMs / 1000);
  const [label, setLabel] = useState(preset.label);
  const [endLabel, setEndLabel] = useState(preset.endLabel);
  const [suffix, setSuffix] = useState(preset.suffix);
  const [digits, setDigits] = useState<CountdownDigits>('bn');
  const [sfx, setSfx] = useState<CountdownSfx>('tick-beep');
  const [playing, setPlaying] = useState(true);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [lastAdded, setLastAdded] = useState<string | null>(null);
  const startRef = useRef<number | null>(null);

  const currentColor = propColor !== undefined ? safeColor(propColor) : ownColor;
  const durationMs = Math.round(Math.min(300, Math.max(0.5, durationSec || preset.durationMs / 1000)) * 1000);

  const selectPreset = (p: CountdownPreset) => {
    setPresetId(p.id);
    setFrom(p.from);
    setTo(p.to);
    setDurationSec(p.durationMs / 1000);
    setLabel(p.label);
    setEndLabel(p.endLabel);
    setSuffix(p.suffix);
    startRef.current = null;
    setElapsedMs(0);
    setPlaying(true);
  };

  // Looping preview clock; resets whenever the config changes.
  useEffect(() => { startRef.current = null; }, [presetId, from, to, durationMs, label, endLabel, suffix, digits, currentColor]);
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const tick = (now: number) => {
      if (startRef.current === null) startRef.current = now - elapsedMs;
      const cycle = durationMs + HOLD_MS;
      setElapsedMs((now - startRef.current) % cycle);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, durationMs]);

  const visible = useMemo(() => {
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return COUNTDOWN_PRESETS.filter((p) => {
      if (category !== 'All' && p.category !== category) return false;
      if (!tokens.length) return true;
      const hay = `${p.name} ${p.bn} ${p.category} ${p.description} ${p.keywords} ${p.id}`.toLowerCase();
      return tokens.every((t) => hay.includes(t));
    });
  }, [query, category]);

  const buildSelection = (p: CountdownPreset, useConfig: boolean): CountdownSelection => {
    const f = useConfig ? from : p.from;
    const t = useConfig ? to : p.to;
    const dur = useConfig ? durationMs : p.durationMs;
    const steps = countdownSteps(f, t);
    const fmt = (v: number) => formatCountdownValue(v, p.format, digits);
    const className = `atlas-countdown-${p.id}`;
    return {
      kind: 'countdown',
      presetId: p.id,
      id: p.id,
      name: p.name,
      bn: p.bn,
      category: p.category,
      title: `${p.name} · ${fmt(f)}→${fmt(t)}`,
      track: 'graphic',
      duration: dur / 1000,
      durationMs: dur,
      stepMs: p.category === 'Number Reveal' ? dur : Math.round(dur / steps),
      from: f,
      to: t,
      label: useConfig ? label : p.label,
      endLabel: useConfig ? endLabel : p.endLabel,
      suffix: useConfig ? suffix : p.suffix,
      format: p.format,
      digits,
      color: currentColor,
      colour: currentColor,
      sfx,
      text: `${(useConfig ? label : p.label)} ${fmt(f)}→${fmt(t)}${useConfig ? suffix : p.suffix}`.trim(),
      className,
      css: buildCountdownCss(p.id, { className, durationMs: dur, color: currentColor }),
    };
  };

  const add = (p: CountdownPreset, useConfig: boolean) => {
    const selection = buildSelection(p, useConfig);
    onAdd?.(selection);
    setLastAdded(`${selection.title} · ${selection.duration}s`);
  };

  const previewSelection = buildSelection(preset, true);
  const fromLabel = preset.category === 'Number Reveal' ? 'From / শুরু' : 'Start / শুরু';
  const toLabel = preset.category === 'Number Reveal' ? 'Target / লক্ষ্য' : 'End / শেষ';

  const numberField = (
    text: string, value: number, set: (n: number) => void, min: number, max: number, step = 1,
  ) => (
    <label className="flex min-w-0 flex-1 flex-col gap-1 text-[11px] font-semibold text-gray-600 dark:text-gray-300">
      {text}
      <input type="number" className="field min-h-[40px]" value={Number.isFinite(value) ? value : ''}
        min={min} max={max} step={step} aria-label={text}
        onChange={(e) => set(Math.min(max, Math.max(min, Number(e.target.value) || 0)))} />
    </label>
  );

  return (
    <section className={`card flex w-full flex-col gap-3 p-4 ${className ?? ''}`} aria-label="Countdown and timers">
      <header className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-baseline gap-2">
            <h2 className="text-sm font-bold tracking-tight text-gray-900 dark:text-gray-100">Countdown</h2>
            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-gray-500 dark:bg-[#26282E] dark:text-gray-400">
              {COUNTDOWN_PRESETS.length}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
            কাউন্টডাউন · টাইমার · সংখ্যা প্রকাশ — pick, set the numbers, add at the playhead.
          </p>
        </div>
        <span className="mt-0.5 h-7 w-7 shrink-0 rounded-md border border-gray-200 dark:border-[#26282E]"
          style={{ backgroundColor: currentColor }} title={`Current colour ${currentColor}`} aria-hidden="true" />
      </header>

      {/* Live preview */}
      <div className="overflow-hidden rounded-md border border-gray-200 dark:border-[#26282E]">
        <CountdownPreview selection={previewSelection} elapsedMs={Math.min(elapsedMs, durationMs)} height={148} />
        <div className="flex items-center gap-2 bg-white px-2.5 py-2 dark:bg-[#181A1F]">
          <button type="button" onClick={() => setPlaying((v) => !v)} aria-pressed={playing}
            className="min-h-[36px] rounded-full bg-gray-100 px-3 text-xs font-bold text-gray-700 transition hover:bg-gray-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] dark:bg-[#26282E] dark:text-gray-200 dark:hover:bg-[#33363E]">
            {playing ? 'Pause' : 'Play'}
          </button>
          <button type="button" onClick={() => { startRef.current = null; setElapsedMs(0); setPlaying(true); }}
            className="min-h-[36px] rounded-full bg-gray-100 px-3 text-xs font-bold text-gray-700 transition hover:bg-gray-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] dark:bg-[#26282E] dark:text-gray-200 dark:hover:bg-[#33363E]">
            Replay
          </button>
          <span className="min-w-0 flex-1 truncate text-[11px] font-semibold text-gray-500 dark:text-gray-400">
            {preset.name} · {preset.bn}
          </span>
          <span className="shrink-0 text-[11px] font-semibold tabular-nums text-gray-400 dark:text-gray-500">
            {(Math.min(elapsedMs, durationMs) / 1000).toFixed(1)} / {(durationMs / 1000).toFixed(1)}s
          </span>
        </div>
      </div>
      <p className="text-xs text-gray-500 dark:text-gray-400">{preset.description}</p>

      {/* Config */}
      <div className="flex flex-wrap gap-2">
        {numberField(fromLabel, from, setFrom, 0, 999999)}
        {numberField(toLabel, to, setTo, 0, 999999)}
        {numberField('Duration (s) / সময়', durationSec, setDurationSec, 0.5, 300, 0.5)}
      </div>
      <div className="flex flex-wrap gap-2">
        <label className="flex min-w-[130px] flex-1 flex-col gap-1 text-[11px] font-semibold text-gray-600 dark:text-gray-300">
          Label / লেবেল
          <input className="field min-h-[40px]" value={label} maxLength={40} aria-label="Label"
            onChange={(e) => setLabel(e.target.value)} placeholder="সময় বাকি" />
        </label>
        <label className="flex min-w-[110px] flex-1 flex-col gap-1 text-[11px] font-semibold text-gray-600 dark:text-gray-300">
          End word / শেষ কথা
          <input className="field min-h-[40px]" value={endLabel} maxLength={30} aria-label="End word"
            onChange={(e) => setEndLabel(e.target.value)} placeholder="শুরু!" />
        </label>
        <label className="flex w-20 flex-col gap-1 text-[11px] font-semibold text-gray-600 dark:text-gray-300">
          Suffix
          <input className="field min-h-[40px]" value={suffix} maxLength={8} aria-label="Suffix"
            onChange={(e) => setSuffix(e.target.value)} placeholder="+" />
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex overflow-hidden rounded-md border border-gray-200 dark:border-[#26282E]" role="group" aria-label="Digit script">
          {([['bn', 'বাংলা ১২৩'], ['en', 'English 123']] as Array<[CountdownDigits, string]>).map(([id, text]) => (
            <button key={id} type="button" onClick={() => setDigits(id)} aria-pressed={digits === id}
              className={`min-h-[36px] px-3 text-xs font-bold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#FF8A50] ${
                digits === id ? 'bg-[#FF8A50] text-[#20140D]' : 'bg-white text-gray-600 hover:bg-gray-50 dark:bg-[#181A1F] dark:text-gray-300 dark:hover:bg-[#26282E]'}`}>
              {text}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-xs font-semibold text-gray-600 dark:text-gray-300">
          Sound
          <select className="field min-h-[36px] w-auto" value={sfx} aria-label="Tick sound"
            onChange={(e) => setSfx(e.target.value as CountdownSfx)}>
            <option value="none">Off</option>
            <option value="tick">Tick each step</option>
            <option value="tick-beep">Tick + end beep</option>
          </select>
        </label>
        <div className="flex items-center gap-1.5" role="group" aria-label="Countdown colour">
          {SWATCHES.map((swatch) => {
            const active = toHex6(currentColor) === swatch;
            return (
              <button key={swatch} type="button" aria-label={`Colour ${swatch}`} aria-pressed={active} title={swatch}
                onClick={() => { setOwnColor(swatch); onColorChange?.(swatch); }}
                className={`h-7 w-7 rounded-full border transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] ${
                  active ? 'border-transparent ring-2 ring-[#FF8A50] ring-offset-2 dark:ring-offset-[#14161A]' : 'border-gray-300 hover:scale-105 dark:border-[#33363E]'}`}
                style={{ backgroundColor: swatch }} />
            );
          })}
          <label className="relative flex h-7 w-7 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-dashed border-gray-400 text-sm font-bold text-gray-500 transition hover:border-[#FF8A50] hover:text-[#FF8A50] dark:border-[#4b4f58] dark:text-gray-300" title="Pick any colour">
            +
            <input type="color" value={toHex6(currentColor)} aria-label="Pick any colour"
              onChange={(e) => { const v = e.target.value.toUpperCase(); setOwnColor(v); onColorChange?.(v); }}
              className="absolute inset-0 cursor-pointer opacity-0" />
          </label>
        </div>
      </div>

      <button type="button" onClick={() => add(preset, true)}
        className="min-h-[44px] w-full rounded-md bg-[#FF8A50] px-4 text-sm font-bold text-[#20140D] transition hover:bg-[#ff9d6b] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] focus-visible:ring-offset-2 active:scale-[0.99]">
        Add at playhead · {previewSelection.title} · {previewSelection.duration}s
      </button>
      {lastAdded ? (
        <p role="status" className="rounded-md border border-orange-200 bg-[#fff7e6] px-3 py-2 text-xs font-semibold text-orange-700 dark:border-[#4a3220] dark:bg-[#241a12] dark:text-orange-300">
          Added: {lastAdded}
        </p>
      ) : null}

      {/* Search + filter */}
      <div className="relative">
        <svg viewBox="0 0 24 24" className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
          fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="11" cy="11" r="7" /><path d="m20 20-3.8-3.8" />
        </svg>
        <input value={query} onChange={(e) => setQuery(e.target.value)}
          placeholder="Search খুঁজুন — timer, টাইমার, rank, score…"
          aria-label="Search countdown animations" className="field min-h-[40px] pl-9 pr-9" />
        {query ? (
          <button type="button" onClick={() => setQuery('')} aria-label="Clear search"
            className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-gray-400 transition hover:bg-gray-100 hover:text-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] dark:hover:bg-[#26282E] dark:hover:text-gray-200">
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by category">
        {CATEGORIES.map((c) => {
          const active = category === c;
          const count = c === 'All' ? COUNTDOWN_PRESETS.length : COUNTDOWN_PRESETS.filter((p) => p.category === c).length;
          return (
            <button key={c} type="button" onClick={() => setCategory(c)} aria-pressed={active}
              className={`min-h-[36px] rounded-full px-3 text-xs font-bold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] ${
                active ? 'bg-[#FF8A50] text-[#20140D]' : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-[#26282E] dark:text-gray-300 dark:hover:bg-[#33363E]'}`}>
              {c} · {CATEGORY_BN[c]} <span className="tabular-nums opacity-70">{count}</span>
            </button>
          );
        })}
      </div>

      {visible.length === 0 ? (
        <div className="rounded-md border border-dashed border-gray-300 px-4 py-8 text-center dark:border-[#33363E]">
          <p className="text-sm font-bold text-gray-700 dark:text-gray-200">No animations found</p>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
            “{query}” diye kichu pelam na — try timer, countdown, rank or স্কোর.
          </p>
          <button type="button" onClick={() => { setQuery(''); setCategory('All'); }}
            className="mt-3 min-h-[36px] rounded-full bg-[#FF8A50] px-4 text-xs font-bold text-[#20140D] transition hover:bg-[#ff9d6b] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] focus-visible:ring-offset-2">
            Clear search
          </button>
        </div>
      ) : (
        <>
          <p className="text-[11px] font-semibold tabular-nums text-gray-400 dark:text-gray-500" aria-live="polite">
            {visible.length} of {COUNTDOWN_PRESETS.length} animations
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {visible.map((p) => {
              const isSelected = presetId === p.id;
              const tileSelection = buildSelection(p, isSelected);
              return (
                <div key={p.id}
                  className={`relative overflow-hidden rounded-md border bg-white text-left transition dark:bg-[#181A1F] ${
                    isSelected ? 'border-[#FF8A50] ring-2 ring-[#FF8A50]/30' : 'border-gray-200 hover:border-[#FF8A50] dark:border-[#26282E] dark:hover:border-[#FF8A50]'}`}>
                  <button type="button" onClick={() => selectPreset(p)} aria-pressed={isSelected}
                    title={`${p.name} · ${p.bn}`} aria-label={`Preview ${p.name}`} className="block w-full focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#FF8A50]">
                    <CountdownPreview selection={tileSelection} elapsedMs={tileSelection.durationMs * 0.45} height={76} />
                    <span className="block px-2 pb-0.5 pt-1.5 text-[11px] font-bold leading-tight text-gray-800 dark:text-gray-100">{p.name}</span>
                    <span className="block truncate px-2 pb-2 text-[10px] leading-tight text-gray-400 dark:text-gray-500">
                      {p.bn} · {(p.durationMs / 1000)}s
                    </span>
                  </button>
                  <button type="button" onClick={() => add(p, isSelected)}
                    title={`Add ${p.name} at playhead`} aria-label={`Add ${p.name}`}
                    className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-[#FF8A50] text-base font-bold leading-none text-[#20140D] shadow transition hover:bg-[#ff9d6b] focus:outline-none focus-visible:ring-2 focus-visible:ring-white active:scale-95">
                    +
                  </button>
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
