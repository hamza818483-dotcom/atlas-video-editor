/**
 * sfx.ts — synthesized sound effects for the auto editor (Module 5/22).
 *
 * No audio files: every effect is generated with the Web Audio API
 * (oscillators + a deterministic generated noise buffer), so the same code
 * serves live preview (shared AudioContext, created lazily after a user
 * gesture) and export rendering (pass an OfflineAudioContext + destination).
 *
 * Gain is a percentage, 0–100, default {@link DEFAULT_SFX_GAIN} (45).
 * Each effect can be muted individually; muted effects are skipped when
 * scheduled (pass `force: true` to preview a muted effect anyway).
 *
 * @example Live preview
 *   import { playSfx, setSfxGain, setSfxMuted } from './sfx';
 *   setSfxGain(45);
 *   setSfxMuted('buzz', true);
 *   playSfx('pop');
 *
 * @example Schedule a timeline of events (times in seconds from startAt)
 *   scheduleSfx([
 *     { kind: 'riser', at: 0 },
 *     { kind: 'ding', at: 0.85 },
 *     { kind: 'typing', at: 1.2, duration: 1.8 },
 *   ]);
 *
 * @example Export render into an offline context
 *   const offline = new OfflineAudioContext(2, 44100 * 10, 44100);
 *   scheduleSfx(events, { context: offline, destination: offline.destination, startAt: 0 });
 *   const buffer = await offline.startRendering();
 */

export type SfxKind =
  | 'pop'
  | 'whoosh'
  | 'ding'
  | 'tick'
  | 'buzz'
  | 'click'
  | 'typing'
  | 'riser'
  | 'thud';

export const SFX_KINDS: readonly SfxKind[] = [
  'pop',
  'whoosh',
  'ding',
  'tick',
  'buzz',
  'click',
  'typing',
  'riser',
  'thud',
] as const;

/** Default master SFX gain, percent 0–100. */
export const DEFAULT_SFX_GAIN = 45;

/** Nominal length of each effect in seconds (typing/riser/whoosh scale with `duration`). */
export const SFX_DURATIONS: Readonly<Record<SfxKind, number>> = {
  pop: 0.16,
  whoosh: 0.45,
  ding: 0.7,
  tick: 0.06,
  buzz: 0.38,
  click: 0.05,
  typing: 0.65,
  riser: 0.85,
  thud: 0.35,
};

export interface SfxDef {
  kind: SfxKind;
  name: string;
  desc: string;
  duration: number;
}

/** UI-ready metadata, in display order. */
export const SFX_DEFS: readonly SfxDef[] = [
  { kind: 'pop', name: 'Pop', desc: 'Subtitle / card entrance hit', duration: SFX_DURATIONS.pop },
  { kind: 'whoosh', name: 'Whoosh', desc: 'Transition sweep between scenes', duration: SFX_DURATIONS.whoosh },
  { kind: 'ding', name: 'Ding', desc: 'Correct answer / key point reveal', duration: SFX_DURATIONS.ding },
  { kind: 'tick', name: 'Tick', desc: 'List item / checklist step', duration: SFX_DURATIONS.tick },
  { kind: 'buzz', name: 'Buzz', desc: 'Wrong answer / error', duration: SFX_DURATIONS.buzz },
  { kind: 'click', name: 'Click', desc: 'Button / cursor click', duration: SFX_DURATIONS.click },
  { kind: 'typing', name: 'Typing', desc: 'Keyboard typing burst', duration: SFX_DURATIONS.typing },
  { kind: 'riser', name: 'Riser', desc: 'Build-up before a reveal', duration: SFX_DURATIONS.riser },
  { kind: 'thud', name: 'Thud', desc: 'Heavy landing / emphasis drop', duration: SFX_DURATIONS.thud },
];

/** Semantic names other modules may emit, mapped to a canonical effect. */
export const SFX_ALIASES: Readonly<Record<string, SfxKind>> = {
  chime: 'ding',
  correct: 'ding',
  success: 'ding',
  wrong: 'buzz',
  error: 'buzz',
  fail: 'buzz',
  key: 'typing',
  keys: 'typing',
  keyboard: 'typing',
  type: 'typing',
  rise: 'riser',
  buildup: 'riser',
  'build-up': 'riser',
  boom: 'thud',
  drop: 'thud',
  impact: 'thud',
  swoosh: 'whoosh',
  sweep: 'whoosh',
};

export function isSfxKind(value: unknown): value is SfxKind {
  return typeof value === 'string' && (SFX_KINDS as readonly string[]).includes(value);
}

/** Resolve a kind or alias (case-insensitive) to a canonical effect, or null. */
export function normalizeSfxKind(value: unknown): SfxKind | null {
  if (typeof value !== 'string') return null;
  const key = value.trim().toLowerCase();
  if (isSfxKind(key)) return key;
  return SFX_ALIASES[key] ?? null;
}

export interface SfxPlayOptions {
  /** AudioContext to render into. Defaults to the shared live context. */
  context?: BaseAudioContext;
  /** Node to connect to. Defaults to the live master chain / context.destination. */
  destination?: AudioNode;
  /** Absolute context time to start at. Defaults to now (+ `delay`). */
  at?: number;
  /** Seconds from now (or added to `at`) before the effect starts. */
  delay?: number;
  /** Gain percent 0–100 for this play. Defaults to the master gain (45). */
  gain?: number;
  /** Alias for gain: values ≤ 1 are a fraction, values > 1 are a percent. */
  volume?: number;
  /** Pitch multiplier, clamped 0.5–2. Default 1. */
  pitch?: number;
  /** Override length in seconds (whoosh / ding / buzz / typing / riser / thud). */
  duration?: number;
  /** Typing only: number of keystrokes. Derived from `duration` when omitted. */
  count?: number;
  /** Play even if this effect (or all SFX) is muted — for UI preview buttons. */
  force?: boolean;
}

/**
 * One scheduled effect. Canonical shape is `{ kind, at }` where `at` is
 * seconds from the schedule's start; `type`/`effect`/`name` and
 * `time`/`start` are accepted as aliases for interop with other modules.
 */
export interface SfxEvent {
  id?: string;
  kind?: SfxKind | string;
  type?: SfxKind | string;
  effect?: SfxKind | string;
  name?: SfxKind | string;
  /** Seconds from the schedule start. Default 0. */
  at?: number;
  time?: number;
  start?: number;
  /** Extra seconds added to `at`. */
  delay?: number;
  gain?: number;
  volume?: number;
  pitch?: number;
  duration?: number;
  count?: number;
  /** Skip this event regardless of mute settings. */
  muted?: boolean;
}

export interface SfxScheduleOptions {
  context?: BaseAudioContext;
  destination?: AudioNode;
  /** Absolute context time the event times are relative to. Default: now. */
  startAt?: number;
  /** Default gain percent for events without their own. Default: master gain. */
  gain?: number;
  volume?: number;
  /** Set false to schedule muted effects too. Default true. */
  respectMute?: boolean;
  /** Extra effects to treat as muted for this schedule only. */
  mutedEffects?: Iterable<SfxKind | string>;
}

export interface SfxHandle {
  id?: string;
  kind: SfxKind;
  /** Absolute context time the effect starts / ends. */
  startAt: number;
  endsAt: number;
  /** Fade out and stop early. Safe to call more than once. */
  stop: () => void;
}

export interface SfxScheduleResult {
  /** Handles for every effect actually scheduled, in event order. */
  handles: SfxHandle[];
  scheduled: number;
  /** Events skipped because the effect is muted (or the event is muted). */
  skippedMuted: number;
  /** Events skipped because the kind was not recognized. */
  skippedUnknown: number;
  /** Stop every scheduled handle. */
  stop: () => void;
}

export interface SfxSettings {
  /** Master gain percent 0–100. */
  gain: number;
  globalMuted: boolean;
  muted: Record<SfxKind, boolean>;
  mutedEffects: SfxKind[];
}

/* ------------------------------------------------------------------ state */

let gainPercent = DEFAULT_SFX_GAIN;
let globalMuted = false;
const mutedEffects = new Set<SfxKind>();
const listeners = new Set<(settings: SfxSettings) => void>();

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function finiteOr(value: number | undefined, fallback: number): number {
  return value !== undefined && Number.isFinite(value) ? value : fallback;
}

/** Resolve gain/volume options to a percent, falling back to the master gain. */
function resolveGainPercent(gain?: number, volume?: number, fallback = gainPercent): number {
  if (gain !== undefined && Number.isFinite(gain)) return clamp(gain, 0, 100);
  if (volume !== undefined && Number.isFinite(volume)) {
    return clamp(volume <= 1 ? volume * 100 : volume, 0, 100);
  }
  return clamp(fallback, 0, 100);
}

export function getSfxSettings(): SfxSettings {
  const muted = {} as Record<SfxKind, boolean>;
  for (const kind of SFX_KINDS) muted[kind] = mutedEffects.has(kind);
  return {
    gain: gainPercent,
    globalMuted,
    muted,
    mutedEffects: SFX_KINDS.filter((kind) => mutedEffects.has(kind)),
  };
}

function notify(): void {
  if (listeners.size === 0) return;
  const settings = getSfxSettings();
  for (const listener of listeners) {
    try {
      listener(settings);
    } catch {
      /* a broken listener must not break playback */
    }
  }
}

/** Subscribe to gain/mute changes (for UI state). Returns an unsubscribe fn. */
export function onSfxSettingsChange(
  listener: (settings: SfxSettings) => void,
): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Master gain percent 0–100 (default 45). Applies to subsequent plays. */
export function getSfxGain(): number {
  return gainPercent;
}

export function setSfxGain(percent: number): number {
  if (Number.isFinite(percent)) {
    const next = clamp(Math.round(percent), 0, 100);
    if (next !== gainPercent) {
      gainPercent = next;
      notify();
    }
  }
  return gainPercent;
}

/** Mute/unmute a single effect. Returns the new muted state. */
export function setSfxMuted(kind: SfxKind | string, muted: boolean): boolean {
  const resolved = normalizeSfxKind(kind);
  if (!resolved) return false;
  const had = mutedEffects.has(resolved);
  if (muted) mutedEffects.add(resolved);
  else mutedEffects.delete(resolved);
  if (had !== muted) notify();
  return mutedEffects.has(resolved);
}

export function isSfxMuted(kind: SfxKind | string): boolean {
  const resolved = normalizeSfxKind(kind);
  return globalMuted || (resolved !== null && mutedEffects.has(resolved));
}

export function toggleSfxMuted(kind: SfxKind | string): boolean {
  const resolved = normalizeSfxKind(kind);
  if (!resolved) return false;
  return setSfxMuted(resolved, !mutedEffects.has(resolved));
}

/** Mute/unmute every effect at once (per-effect mutes are preserved). */
export function setAllSfxMuted(muted: boolean): boolean {
  if (globalMuted !== muted) {
    globalMuted = muted;
    notify();
  }
  return globalMuted;
}

export function isAllSfxMuted(): boolean {
  return globalMuted;
}

/** Apply a partial settings object, e.g. one restored from a saved project. */
export function setSfxSettings(
  partial: Partial<{
    gain: number;
    globalMuted: boolean;
    muted: Partial<Record<SfxKind, boolean>>;
    mutedEffects: Iterable<SfxKind | string>;
  }>,
): SfxSettings {
  if (partial.gain !== undefined) setSfxGain(partial.gain);
  if (partial.globalMuted !== undefined) setAllSfxMuted(partial.globalMuted);
  if (partial.muted) {
    for (const kind of SFX_KINDS) {
      const value = partial.muted[kind];
      if (value !== undefined) setSfxMuted(kind, value);
    }
  }
  if (partial.mutedEffects) {
    mutedEffects.clear();
    for (const kind of partial.mutedEffects) {
      const resolved = normalizeSfxKind(kind);
      if (resolved) mutedEffects.add(resolved);
    }
    notify();
  }
  return getSfxSettings();
}

/** Back to defaults: gain 45, nothing muted. */
export function resetSfxSettings(): SfxSettings {
  gainPercent = DEFAULT_SFX_GAIN;
  globalMuted = false;
  mutedEffects.clear();
  notify();
  return getSfxSettings();
}

/* ------------------------------------------------------------- live context */

let liveCtx: AudioContext | null = null;
let liveMaster: GainNode | null = null;
const activeHandles = new Set<SfxHandle>();

/**
 * Shared live AudioContext, created lazily on first use (browsers require a
 * user gesture before audio can start). Returns null where Web Audio is
 * unavailable (SSR, old browser) — every play function then no-ops.
 */
export function getSfxContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!liveCtx) {
    const Ctor: typeof AudioContext | undefined =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return null;
    try {
      liveCtx = new Ctor();
    } catch {
      return null;
    }
    // Master chain: unity gain (per-play gain carries the percent) into a
    // gentle compressor so stacked effects do not clip the destination.
    liveMaster = liveCtx.createGain();
    liveMaster.gain.value = 1;
    if (typeof liveCtx.createDynamicsCompressor === 'function') {
      const compressor = liveCtx.createDynamicsCompressor();
      compressor.threshold.value = -18;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.18;
      liveMaster.connect(compressor);
      compressor.connect(liveCtx.destination);
    } else {
      liveMaster.connect(liveCtx.destination);
    }
  }
  if (liveCtx.state === 'suspended') {
    void liveCtx.resume().catch(() => undefined);
  }
  return liveCtx;
}

/** Call from a click/tap handler so later scheduled effects can sound. */
export function unlockSfx(): boolean {
  const ctx = getSfxContext();
  return ctx !== null && ctx.state !== 'closed';
}

/** Stop every currently sounding/scheduled live effect. */
export function stopAllSfx(): void {
  for (const handle of [...activeHandles]) handle.stop();
}

/** Stop everything and close the shared live context (next play recreates it). */
export function closeSfxContext(): void {
  stopAllSfx();
  const ctx = liveCtx;
  liveCtx = null;
  liveMaster = null;
  if (ctx && ctx.state !== 'closed') void ctx.close().catch(() => undefined);
}

/* ------------------------------------------------------------ synth helpers */

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();

/** 1s of deterministic (seeded) white noise, shared per context. */
function getNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let buffer = noiseBuffers.get(ctx);
  if (!buffer) {
    const length = Math.max(1, Math.floor(ctx.sampleRate));
    buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 0x2f6e2b1;
    for (let i = 0; i < length; i++) {
      // LCG — same noise on every render, so exports are reproducible.
      seed = (seed * 1664525 + 1013904223) >>> 0;
      data[i] = (seed / 0xffffffff) * 2 - 1;
    }
    noiseBuffers.set(ctx, buffer);
  }
  return buffer;
}

interface Voice {
  ctx: BaseAudioContext;
  out: GainNode;
  register: (source: AudioScheduledSourceNode) => void;
}

interface ToneSpec {
  type?: OscillatorType;
  from: number;
  to?: number;
  start: number;
  duration: number;
  peak: number;
  attack?: number;
  /** Hold the peak until this fraction of the duration before decaying. */
  holdRatio?: number;
}

function tone(voice: Voice, spec: ToneSpec): void {
  const { ctx, out } = voice;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const end = spec.start + spec.duration;
  const attackEnd = spec.start + Math.min(spec.attack ?? 0.008, spec.duration / 2);
  const holdEnd = spec.start + spec.duration * clamp(spec.holdRatio ?? 0, 0, 0.9);

  osc.type = spec.type ?? 'sine';
  osc.frequency.setValueAtTime(Math.max(20, spec.from), spec.start);
  if (spec.to !== undefined && spec.to !== spec.from) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, spec.to), end);
  }
  gain.gain.setValueAtTime(0.0001, spec.start);
  gain.gain.exponentialRampToValueAtTime(Math.max(spec.peak, 0.0002), attackEnd);
  if (holdEnd > attackEnd) gain.gain.setValueAtTime(Math.max(spec.peak, 0.0002), holdEnd);
  gain.gain.exponentialRampToValueAtTime(0.0001, end);

  osc.connect(gain);
  gain.connect(out);
  voice.register(osc);
  osc.start(spec.start);
  osc.stop(end + 0.02);
}

interface NoiseSpec {
  start: number;
  duration: number;
  peak: number;
  filterType?: BiquadFilterType;
  from: number;
  to?: number;
  /** Optional middle frequency the sweep passes through (whoosh/riser arc). */
  mid?: number;
  q?: number;
  attackRatio?: number;
}

function noise(voice: Voice, spec: NoiseSpec): void {
  const { ctx, out } = voice;
  const source = ctx.createBufferSource();
  source.buffer = getNoiseBuffer(ctx);
  source.loop = true;

  const filter = ctx.createBiquadFilter();
  filter.type = spec.filterType ?? 'bandpass';
  filter.Q.setValueAtTime(spec.q ?? 1, spec.start);
  filter.frequency.setValueAtTime(clamp(spec.from, 30, 16000), spec.start);
  if (spec.mid !== undefined) {
    filter.frequency.exponentialRampToValueAtTime(
      clamp(spec.mid, 30, 16000),
      spec.start + spec.duration * 0.45,
    );
  }
  if (spec.to !== undefined) {
    filter.frequency.exponentialRampToValueAtTime(
      clamp(spec.to, 30, 16000),
      spec.start + spec.duration,
    );
  }

  const gain = ctx.createGain();
  const attackEnd = spec.start + spec.duration * clamp(spec.attackRatio ?? 0.15, 0.02, 0.9);
  gain.gain.setValueAtTime(0.0001, spec.start);
  gain.gain.exponentialRampToValueAtTime(Math.max(spec.peak, 0.0002), attackEnd);
  gain.gain.exponentialRampToValueAtTime(0.0001, spec.start + spec.duration);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(out);
  voice.register(source);
  source.start(spec.start);
  source.stop(spec.start + spec.duration + 0.02);
}

/* ----------------------------------------------------------------- effects */

function synth(
  kind: SfxKind,
  voice: Voice,
  start: number,
  pitch: number,
  duration: number,
  count: number | undefined,
): number {
  const f = (hz: number) => hz * pitch;

  switch (kind) {
    case 'pop': {
      tone(voice, { from: f(620), to: f(180), start, duration, peak: 0.7, attack: 0.01 });
      return duration;
    }
    case 'whoosh': {
      noise(voice, {
        start, duration, peak: 0.45, q: 1.1,
        from: f(400), mid: f(2400), to: f(500), attackRatio: 0.4,
      });
      return duration;
    }
    case 'ding': {
      // Struck-bell partials over a long decay.
      tone(voice, { from: f(1318.5), start, duration, peak: 0.38, attack: 0.006 });
      tone(voice, { from: f(1975.5), start, duration: duration * 0.7, peak: 0.15, attack: 0.006 });
      tone(voice, { from: f(2637), start, duration: duration * 0.45, peak: 0.06, attack: 0.004 });
      return duration;
    }
    case 'tick': {
      tone(voice, { type: 'square', from: f(1250), start, duration, peak: 0.22, attack: 0.004 });
      return duration;
    }
    case 'buzz': {
      // Detuned saw + sub square through a lowpass, chopped by a 28Hz tremolo.
      const { ctx, out } = voice;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(f(950), start);
      const envelope = ctx.createGain();
      envelope.gain.setValueAtTime(0.0001, start);
      envelope.gain.exponentialRampToValueAtTime(0.3, start + 0.015);
      envelope.gain.setValueAtTime(0.3, start + duration * 0.75);
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      const tremolo = ctx.createGain();
      tremolo.gain.value = 0.75;
      const lfo = ctx.createOscillator();
      lfo.type = 'square';
      lfo.frequency.setValueAtTime(28, start);
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = 0.25;
      lfo.connect(lfoDepth);
      lfoDepth.connect(tremolo.gain);
      filter.connect(tremolo);
      tremolo.connect(envelope);
      envelope.connect(out);
      for (const [type, hz, level] of [
        ['sawtooth', 150, 0.8],
        ['sawtooth', 153, 0.5],
        ['square', 75, 0.45],
      ] as Array<[OscillatorType, number, number]>) {
        const osc = ctx.createOscillator();
        const oscGain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(f(hz), start);
        oscGain.gain.value = level;
        osc.connect(oscGain);
        oscGain.connect(filter);
        voice.register(osc);
        osc.start(start);
        osc.stop(start + duration + 0.02);
      }
      voice.register(lfo);
      lfo.start(start);
      lfo.stop(start + duration + 0.02);
      return duration;
    }
    case 'click': {
      noise(voice, {
        start, duration: Math.min(duration, 0.04), peak: 0.3,
        filterType: 'highpass', from: f(1800), q: 0.7, attackRatio: 0.1,
      });
      tone(voice, { type: 'triangle', from: f(1700), to: f(850), start, duration, peak: 0.2, attack: 0.003 });
      return duration;
    }
    case 'typing': {
      const keys = clamp(
        Math.round(count ?? Math.max(2, duration / 0.09)),
        1,
        120,
      );
      // Irregular-but-deterministic spacing and pitch per keystroke.
      const gaps = [1, 0.72, 1.28, 0.85, 1.1, 0.66, 1.35, 0.92];
      const pitches = [1, 1.12, 0.94, 1.06, 0.88, 1.18, 1, 0.97];
      const step = keys > 1 ? duration / keys : duration;
      let cursor = start;
      for (let i = 0; i < keys; i++) {
        const keyPitch = pitch * pitches[i % pitches.length];
        noise(voice, {
          start: cursor, duration: 0.032, peak: 0.24,
          filterType: 'highpass', from: 1600 * keyPitch, q: 0.7, attackRatio: 0.12,
        });
        tone(voice, {
          type: 'triangle', from: 950 * keyPitch, to: 620 * keyPitch,
          start: cursor, duration: 0.045, peak: 0.1, attack: 0.003,
        });
        cursor += step * gaps[i % gaps.length];
        if (cursor > start + duration) break;
      }
      return duration;
    }
    case 'riser': {
      // Noise + saw sweeping up, swelling then cutting off at the top so the
      // reveal that follows lands clean.
      noise(voice, {
        start, duration, peak: 0.34, q: 1.6,
        from: f(350), to: f(3800), attackRatio: 0.92,
      });
      tone(voice, {
        type: 'sawtooth', from: f(180), to: f(880),
        start, duration, peak: 0.1, attack: duration * 0.85,
      });
      tone(voice, {
        type: 'sine', from: f(90), to: f(440),
        start, duration, peak: 0.12, attack: duration * 0.85,
      });
      return duration;
    }
    case 'thud': {
      tone(voice, { from: f(125), to: f(42), start, duration, peak: 0.85, attack: 0.006 });
      noise(voice, {
        start, duration: duration * 0.55, peak: 0.32,
        filterType: 'lowpass', from: f(240), to: f(90), q: 0.6, attackRatio: 0.08,
      });
      return duration;
    }
  }
}

/* ---------------------------------------------------------------- playback */

/**
 * Play one effect now (or at `at`/`delay`). Returns a handle to stop it, or
 * null when the effect is muted, unknown, or Web Audio is unavailable.
 */
export function playSfx(
  kind: SfxKind | string,
  options: SfxPlayOptions = {},
): SfxHandle | null {
  const resolved = normalizeSfxKind(kind);
  if (!resolved) return null;
  if (!options.force && isSfxMuted(resolved)) return null;

  const ctx = options.context ?? getSfxContext();
  if (!ctx || ctx.state === 'closed') return null;
  const isLive = ctx === liveCtx;
  const destination =
    options.destination ?? (isLive && liveMaster ? liveMaster : ctx.destination);

  const start = Math.max(
    ctx.currentTime,
    finiteOr(options.at, ctx.currentTime) + Math.max(0, finiteOr(options.delay, 0)),
  );
  const pitch = clamp(finiteOr(options.pitch, 1), 0.5, 2);
  const duration = clamp(
    finiteOr(options.duration, SFX_DURATIONS[resolved]),
    0.03,
    30,
  );

  const out = ctx.createGain();
  out.gain.value = resolveGainPercent(options.gain, options.volume) / 100;
  out.connect(destination);

  const sources: AudioScheduledSourceNode[] = [];
  let pending = 0;
  let stopped = false;
  const voice: Voice = {
    ctx,
    out,
    register: (source) => {
      sources.push(source);
      pending += 1;
      source.onended = () => {
        pending -= 1;
        if (pending <= 0) {
          try {
            out.disconnect();
          } catch {
            /* already disconnected */
          }
          activeHandles.delete(handle);
        }
      };
    },
  };

  const length = synth(resolved, voice, start, pitch, duration, options.count);

  const handle: SfxHandle = {
    kind: resolved,
    startAt: start,
    endsAt: start + length,
    stop: () => {
      if (stopped) return;
      stopped = true;
      const now = ctx.currentTime;
      try {
        out.gain.cancelScheduledValues(now);
        out.gain.setTargetAtTime(0.0001, now, 0.012);
      } catch {
        /* context may already be closed */
      }
      for (const source of sources) {
        try {
          source.stop(now + 0.05);
        } catch {
          /* already stopped/ended */
        }
      }
      activeHandles.delete(handle);
    },
  };
  if (isLive) activeHandles.add(handle);
  return handle;
}

/**
 * Schedule a list of events relative to `startAt` (default: now). Muted
 * effects are skipped and counted, never scheduled silently — so an export
 * render matches what the timeline shows. Events may be in any order.
 */
export function scheduleSfx(
  events: readonly SfxEvent[],
  options: SfxScheduleOptions = {},
): SfxScheduleResult {
  const handles: SfxHandle[] = [];
  let skippedMuted = 0;
  let skippedUnknown = 0;

  const ctx = options.context ?? getSfxContext();
  const base = ctx
    ? finiteOr(options.startAt, ctx.currentTime)
    : finiteOr(options.startAt, 0);
  const extraMuted = new Set<SfxKind>();
  if (options.mutedEffects) {
    for (const kind of options.mutedEffects) {
      const resolved = normalizeSfxKind(kind);
      if (resolved) extraMuted.add(resolved);
    }
  }
  const defaultGain = resolveGainPercent(options.gain, options.volume);

  for (const event of events ?? []) {
    const kind = normalizeSfxKind(event.kind ?? event.type ?? event.effect ?? event.name);
    if (!kind) {
      skippedUnknown += 1;
      continue;
    }
    const respectMute = options.respectMute !== false;
    if (
      event.muted ||
      (respectMute && (isSfxMuted(kind) || extraMuted.has(kind)))
    ) {
      skippedMuted += 1;
      continue;
    }
    if (!ctx) {
      skippedUnknown += 1;
      continue;
    }
    const offset =
      finiteOr(event.at ?? event.time ?? event.start, 0) +
      Math.max(0, finiteOr(event.delay, 0));
    const handle = playSfx(kind, {
      context: ctx,
      destination: options.destination,
      at: base + Math.max(0, offset),
      gain: resolveGainPercent(event.gain, event.volume, defaultGain),
      pitch: event.pitch,
      duration: event.duration,
      count: event.count,
      force: true, // mute was already decided above
    });
    if (handle) {
      handle.id = event.id;
      handles.push(handle);
    } else {
      skippedUnknown += 1;
    }
  }

  return {
    handles,
    scheduled: handles.length,
    skippedMuted,
    skippedUnknown,
    stop: () => {
      for (const handle of handles) handle.stop();
    },
  };
}

/** Alias matching the "schedule events" wording used by timeline code. */
export const scheduleSfxEvents = scheduleSfx;

/* ------------------------------------------------------- convenience plays */

export const playPop = (options?: SfxPlayOptions) => playSfx('pop', options);
export const playWhoosh = (options?: SfxPlayOptions) => playSfx('whoosh', options);
export const playDing = (options?: SfxPlayOptions) => playSfx('ding', options);
export const playTick = (options?: SfxPlayOptions) => playSfx('tick', options);
export const playBuzz = (options?: SfxPlayOptions) => playSfx('buzz', options);
export const playClick = (options?: SfxPlayOptions) => playSfx('click', options);
export const playTyping = (options?: SfxPlayOptions) => playSfx('typing', options);
export const playRiser = (options?: SfxPlayOptions) => playSfx('riser', options);
export const playThud = (options?: SfxPlayOptions) => playSfx('thud', options);

/** Namespace form for callers that prefer `sfx.play('pop')`. */
export const sfx = {
  kinds: SFX_KINDS,
  defs: SFX_DEFS,
  durations: SFX_DURATIONS,
  defaultGain: DEFAULT_SFX_GAIN,
  play: playSfx,
  schedule: scheduleSfx,
  scheduleEvents: scheduleSfxEvents,
  stopAll: stopAllSfx,
  unlock: unlockSfx,
  getGain: getSfxGain,
  setGain: setSfxGain,
  isMuted: isSfxMuted,
  setMuted: setSfxMuted,
  toggleMuted: toggleSfxMuted,
  setAllMuted: setAllSfxMuted,
  getSettings: getSfxSettings,
  setSettings: setSfxSettings,
  resetSettings: resetSfxSettings,
  onSettingsChange: onSfxSettingsChange,
} as const;

export default sfx;
