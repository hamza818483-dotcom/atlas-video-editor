/**
 * autoSfx.ts — pure auto-SFX planning (no React, no WebAudio).
 *
 * Rules (2026-12-30):
 *  - SFX are varied by moment, never the same effect twice in a row:
 *    when the mapped effect would repeat the previous one, rotate to the
 *    next alternative for that trigger.
 *  - Sparse: at most one auto SFX per `minGapSec` (default 2.5s), and a
 *    scene whoosh only on a REAL scene change, at most once per 8s.
 *  - No beat / cue SFX ever: 'beat' and 'cue' triggers map to null and
 *    planAutoSfx drops them.
 *  - 'write' plays typing, then a send pop when the writing finishes.
 *  - Default volume is 45 (percent), under the voice.
 */

export type SfxName =
  | 'whoosh' | 'pop' | 'ding' | 'tick' | 'thud' | 'riser'
  | 'click' | 'buzz' | 'typing' | 'send' | 'swipe' | 'boom';

export const DEFAULT_SFX_VOLUME = 45;

export type AutoSfxPreset = 'cutmaster' | 'sabbir' | 'mohai' | 'motocop-beat' | 'smartboard';

export type SfxTrigger =
  | 'keyword' | 'number' | 'scene' | 'card' | 'correct' | 'wrong'
  | 'steps' | 'chart' | 'message' | 'write'
  /** Explicitly silent: beat pulses and subtitle cues never get SFX. */
  | 'beat' | 'cue';

/** Moment -> effect. Same moment language for every preset. */
export const AUTO_SFX_MAP: Readonly<Record<AutoSfxPreset, Readonly<Record<SfxTrigger, SfxName | null>>>> = {
  cutmaster:      { keyword: 'pop', number: 'ding', scene: 'whoosh', card: 'swipe', correct: 'ding', wrong: 'buzz', steps: 'tick', chart: 'riser', message: 'pop', write: 'typing', beat: null, cue: null },
  sabbir:         { keyword: 'pop', number: 'ding', scene: 'whoosh', card: 'swipe', correct: 'ding', wrong: 'buzz', steps: 'tick', chart: 'riser', message: 'pop', write: 'typing', beat: null, cue: null },
  mohai:          { keyword: 'pop', number: 'ding', scene: 'whoosh', card: 'swipe', correct: 'ding', wrong: 'buzz', steps: 'tick', chart: 'riser', message: 'pop', write: 'typing', beat: null, cue: null },
  'motocop-beat': { keyword: 'pop', number: 'ding', scene: 'whoosh', card: 'swipe', correct: 'ding', wrong: 'buzz', steps: 'tick', chart: 'riser', message: 'pop', write: 'typing', beat: null, cue: null },
  smartboard:     { keyword: 'pop', number: 'ding', scene: 'whoosh', card: 'swipe', correct: 'ding', wrong: 'buzz', steps: 'tick', chart: 'riser', message: 'pop', write: 'typing', beat: null, cue: null },
} as const;

/**
 * Rotation pool per trigger. First entry is the mapped effect; when it
 * would repeat the previous SFX, planAutoSfx rotates to the next entry
 * that differs, so consecutive effects are never identical.
 */
export const AUTO_SFX_ALTERNATIVES: Readonly<Record<SfxTrigger, readonly SfxName[]>> = {
  keyword: ['pop', 'click', 'thud'],
  number: ['ding', 'pop', 'click'],
  scene: ['whoosh', 'swipe'],
  card: ['swipe', 'whoosh', 'pop'],
  correct: ['ding', 'pop'],
  wrong: ['buzz', 'thud'],
  steps: ['tick', 'click'],
  chart: ['riser', 'whoosh', 'ding'],
  message: ['pop', 'send', 'click'],
  write: ['typing'],
  beat: [],
  cue: [],
} as const;

/** Nominal lengths (s), kept in sync with SfxLibrary / atlas_edit.py. */
export const AUTO_SFX_DURATIONS: Readonly<Record<SfxName, number>> = {
  whoosh: 0.45, pop: 0.16, ding: 0.7, tick: 0.06, thud: 0.35, riser: 0.85,
  click: 0.05, buzz: 0.38, typing: 0.65, send: 0.28, swipe: 0.22, boom: 0.9,
};

export interface AutoSfxEvent {
  trigger: SfxTrigger;
  /** Seconds on the timeline. `at` / `start` accepted as aliases. */
  time?: number;
  at?: number;
  start?: number;
  /** Moment length in seconds (write: typing runs this long, then send). */
  duration?: number;
  /** Scene only: set false for a non-scene-change (zoom/beat/cue) so no whoosh fires. */
  realSceneChange?: boolean;
  sceneChange?: boolean;
}

export interface PlannedSfx {
  name: SfxName;
  trigger: SfxTrigger;
  /** Seconds on the timeline. */
  time: number;
  /** Alias of time, for clip-style consumers. */
  at: number;
  duration: number;
  /** Percent 0-100. */
  volume: number;
}

export interface PlanAutoSfxOptions {
  preset?: AutoSfxPreset | string;
  /** Minimum seconds between any two auto SFX (sparse). Default 2.5. */
  minGapSec?: number;
  /** Minimum seconds between scene whooshes. Default 8. */
  sceneMinGapSec?: number;
  /** Percent 0-100. Default DEFAULT_SFX_VOLUME (45). */
  volume?: number;
}

const finite = (v: unknown, fallback: number) => (Number.isFinite(Number(v)) ? Number(v) : fallback);

/**
 * Plan a sparse, varied SFX track from moment events. Pure: same input,
 * same output, input not mutated.
 */
export function planAutoSfx(events: readonly AutoSfxEvent[], options: PlanAutoSfxOptions = {}): PlannedSfx[] {
  const preset = (options.preset && options.preset in AUTO_SFX_MAP
    ? options.preset
    : 'cutmaster') as AutoSfxPreset;
  const minGap = Math.max(0, finite(options.minGapSec, 2.5));
  const sceneMinGap = Math.max(8, finite(options.sceneMinGapSec, 8));
  const volume = Math.min(100, Math.max(0, finite(options.volume, DEFAULT_SFX_VOLUME)));

  const sorted = [...events]
    .map((e) => ({ e, time: finite(e.time ?? e.at ?? e.start, NaN) }))
    .filter(({ e, time }) => Number.isFinite(time) && time >= 0 && e.trigger in AUTO_SFX_ALTERNATIVES)
    .sort((a, b) => a.time - b.time);

  const planned: PlannedSfx[] = [];
  let lastName: SfxName | null = null;
  let lastTime = -Infinity;
  let lastSceneTime = -Infinity;
  const rotation = new Map<SfxTrigger, number>();

  const pick = (trigger: SfxTrigger): SfxName | null => {
    const mapped = AUTO_SFX_MAP[preset][trigger];
    if (!mapped) return null;
    const pool = AUTO_SFX_ALTERNATIVES[trigger];
    if (mapped !== lastName || pool.length < 2) return mapped;
    // Rotate: advance this trigger's cursor until the effect differs.
    let idx = rotation.get(trigger) ?? 0;
    for (let i = 0; i < pool.length; i++) {
      idx = (idx + 1) % pool.length;
      if (pool[idx] !== lastName) break;
    }
    rotation.set(trigger, idx);
    return pool[idx] !== lastName ? pool[idx] : mapped;
  };

  const emit = (name: SfxName, trigger: SfxTrigger, time: number, duration: number) => {
    planned.push({ name, trigger, time, at: time, duration, volume });
    lastName = name;
    lastTime = time;
  };

  for (const { e, time } of sorted) {
    const trigger = e.trigger;
    if (trigger === 'beat' || trigger === 'cue') continue; // never
    if (time - lastTime < minGap) continue; // sparse
    if (trigger === 'scene') {
      const real = e.realSceneChange ?? e.sceneChange;
      if (real === false) continue; // only a real scene change whooshes
      if (time - lastSceneTime < sceneMinGap) continue;
    }
    const name = pick(trigger);
    if (!name) continue;
    const duration = Math.max(0.03, finite(e.duration, AUTO_SFX_DURATIONS[name]));
    emit(name, trigger, time, duration);
    if (trigger === 'scene') lastSceneTime = time;
    if (trigger === 'write') {
      // typing, then send pop as the writing lands (paired: bypasses the
      // sparse gap, but still never repeats the previous effect).
      const sendAt = time + duration;
      if (lastName !== 'send') emit('send', 'write', sendAt, AUTO_SFX_DURATIONS.send);
    }
  }
  return planned;
}
