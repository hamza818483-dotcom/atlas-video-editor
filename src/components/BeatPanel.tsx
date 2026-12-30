import { useEffect, useId, useMemo, useRef, useState } from 'react';

/**
 * BeatPanel — MotoCOP beat rhythm control.
 *
 * Every 2.5–4s the edit takes a micro-pause: the overlay/keyword holds for
 * 100–167ms, then resumes with a small scale pop while the background music
 * dips a few dB. It is a hold, never a freeze — the speaker/board never
 * vanishes.
 *
 * Standalone wiring: the panel reads/writes the same `atlas-beat`
 * localStorage key and `atlas-beat` CustomEvent that PresetsPanel and
 * Preview already use, so it works dropped in anywhere without App-level
 * state. `enabled` / `interval` / `holdMs` keep their existing meaning;
 * `popScale` and `musicDipDb` are additive fields older readers ignore.
 */

export interface BeatConfig {
  /** Master toggle for the MotoCOP beat. */
  enabled: boolean;
  /** Seconds between beats. Clamped to 2.5–4. */
  interval: number;
  /** Micro-pause hold on the keyword, in milliseconds. Clamped to 100–167. */
  holdMs: number;
  /** Resume scale pop (1.03 = +3%). Clamped to 1–1.1. */
  popScale: number;
  /** Background-music dip during the hold, in dB (≤ 0). Clamped to -12–0. */
  musicDipDb: number;
}

export const BEAT_LIMITS = {
  interval: { min: 2.5, max: 4, step: 0.1 },
  holdMs: { min: 100, max: 167, step: 1 },
  popScale: { min: 1, max: 1.1, step: 0.01 },
  musicDipDb: { min: -12, max: 0, step: 0.5 },
} as const;

export const BEAT_CONFIG_DEFAULT: BeatConfig = {
  enabled: true,
  interval: 3.2,
  holdMs: 140,
  popScale: 1.03,
  musicDipDb: -3,
};

const clamp = (v: number, min: number, max: number, fallback: number) =>
  Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;

/** Merge a partial/foreign config onto the defaults and clamp every field. */
export function clampBeatConfig(partial?: Partial<BeatConfig> | null): BeatConfig {
  const p = partial ?? {};
  return {
    enabled: typeof p.enabled === 'boolean' ? p.enabled : BEAT_CONFIG_DEFAULT.enabled,
    interval: clamp(Number(p.interval), BEAT_LIMITS.interval.min, BEAT_LIMITS.interval.max, BEAT_CONFIG_DEFAULT.interval),
    holdMs: Math.round(clamp(Number(p.holdMs), BEAT_LIMITS.holdMs.min, BEAT_LIMITS.holdMs.max, BEAT_CONFIG_DEFAULT.holdMs)),
    popScale: clamp(Number(p.popScale), BEAT_LIMITS.popScale.min, BEAT_LIMITS.popScale.max, BEAT_CONFIG_DEFAULT.popScale),
    musicDipDb: clamp(Number(p.musicDipDb), BEAT_LIMITS.musicDipDb.min, BEAT_LIMITS.musicDipDb.max, BEAT_CONFIG_DEFAULT.musicDipDb),
  };
}

/* ------------------------------------------------------------------ */
/* Beat-times generator (aligned to cues)                              */
/* ------------------------------------------------------------------ */

/** Minimal cue shape — CaptionCue / motionpilot Cue both satisfy this. */
export interface BeatCueLike {
  start: number;
  end?: number;
  text?: string;
  words?: Array<{ start: number; end?: number; word?: string; isKeyword?: boolean }>;
}

export interface BeatTime {
  /** 1-based beat number. */
  index: number;
  /** Beat start, seconds from timeline start. Hold begins here. */
  time: number;
  /** Hold end / resume moment (time + holdMs). Pop + music recovery start here. */
  resumeTime: number;
  /** Seconds since the previous beat (or since 0 for the first). Always 2.5–4. */
  gapBefore: number;
  /** True when snapped onto a cue start or a keyword word start. */
  aligned: boolean;
  /** Index into the caller's cues array, or null when unaligned / no cues. */
  cueIndex: number | null;
  /** Text of the aligned cue, when known. */
  cueText?: string;
}

export interface GenerateBeatTimesOptions {
  /** No beat may start inside the final `tailSec` seconds. Default 0.4. */
  tailSec?: number;
  /** Timeline offset the first gap is measured from. Default 0. */
  startAt?: number;
}

/**
 * Generate MotoCOP beat times for a timeline of `duration` seconds.
 *
 * Beats land every 2.5–4s (target: `config.interval`). When cues are given,
 * each beat snaps to the cue start — or keyword word start inside a cue —
 * closest to the target time, as long as the 2.5–4s spacing still holds.
 * With no cue inside the spacing window the beat falls back to the plain
 * interval grid (`aligned: false`), so spacing is never broken for a snap.
 *
 * Returns [] when the beat is disabled or the timeline is too short.
 */
export function generateBeatTimes(
  duration: number,
  config?: Partial<BeatConfig> | null,
  cues?: readonly BeatCueLike[] | null,
  options?: GenerateBeatTimesOptions,
): BeatTime[] {
  const cfg = clampBeatConfig(config);
  if (!cfg.enabled || !Number.isFinite(duration) || duration <= 0) return [];

  const tailSec = Math.max(0, options?.tailSec ?? 0.4);
  const startAt = Math.max(0, options?.startAt ?? 0);
  const lastAllowed = duration - tailSec;
  const { min: minGap, max: maxGap } = BEAT_LIMITS.interval;
  const holdSec = cfg.holdMs / 1000;

  // Snap candidates: cue starts + keyword word starts, with source cue index.
  const candidates: Array<{ time: number; cueIndex: number }> = [];
  (cues ?? []).forEach((cue, cueIndex) => {
    if (Number.isFinite(cue.start)) candidates.push({ time: cue.start, cueIndex });
    cue.words?.forEach((w) => {
      if (w.isKeyword && Number.isFinite(w.start)) candidates.push({ time: w.start, cueIndex });
    });
  });
  candidates.sort((a, b) => a.time - b.time);

  const beats: BeatTime[] = [];
  let last = startAt;
  // Each step advances ≥ minGap, so this always terminates.
  while (last + minGap <= lastAllowed) {
    const target = last + cfg.interval;
    const windowEnd = Math.min(last + maxGap, lastAllowed);
    let best: { time: number; cueIndex: number } | null = null;
    for (const c of candidates) {
      if (c.time < last + minGap) continue;
      if (c.time > windowEnd) break;
      if (!best || Math.abs(c.time - target) < Math.abs(best.time - target)) best = c;
    }
    const time = best ? best.time : Math.min(target, lastAllowed);
    if (time <= last) break; // safety: never emit a non-advancing beat
    beats.push({
      index: beats.length + 1,
      time: Number(time.toFixed(3)),
      resumeTime: Number((time + holdSec).toFixed(3)),
      gapBefore: Number((time - last).toFixed(3)),
      aligned: best !== null,
      cueIndex: best ? best.cueIndex : null,
      cueText: best ? cues?.[best.cueIndex]?.text : undefined,
    });
    last = time;
  }
  return beats;
}

/** Alias matching the "beat-times" naming used in preset descriptions. */
export const beatTimes = generateBeatTimes;

/**
 * Scale multiplier at timeline time `t` (1 = no pop). During the hold the
 * scale stays 1; on resume it pops to `popScale` and decays back, matching
 * Preview's existing envelope. Pass generated `beats` for cue-aligned
 * timing, or omit them to use the plain interval grid.
 */
export function beatScaleAt(
  t: number,
  config?: Partial<BeatConfig> | null,
  beats?: readonly BeatTime[] | null,
): number {
  const cfg = clampBeatConfig(config);
  if (!cfg.enabled || t <= 0.5 || cfg.popScale <= 1) return 1;
  const holdSec = cfg.holdMs / 1000;
  let phase: number;
  if (beats && beats.length) {
    let current: BeatTime | null = null;
    for (const b of beats) {
      if (b.time > t) break;
      current = b;
    }
    if (!current) return 1;
    phase = t - current.time;
  } else {
    phase = t % cfg.interval;
  }
  if (phase < holdSec - 1e-6 || phase >= holdSec + 0.45) return 1;
  return 1 + (cfg.popScale - 1) * Math.exp(-(phase - holdSec) / 0.07);
}

/**
 * Music level offset in dB at time `t` (0 = no dip, negative = dipped).
 * Full dip through the hold, then an exponential recovery after resume.
 * Linear gain = 10 ** (db / 20).
 */
export function beatMusicDipDbAt(
  t: number,
  config?: Partial<BeatConfig> | null,
  beats?: readonly BeatTime[] | null,
): number {
  const cfg = clampBeatConfig(config);
  if (!cfg.enabled || t <= 0.5 || cfg.musicDipDb >= 0) return 0;
  const holdSec = cfg.holdMs / 1000;
  let phase: number;
  if (beats && beats.length) {
    let current: BeatTime | null = null;
    for (const b of beats) {
      if (b.time > t) break;
      current = b;
    }
    if (!current) return 0;
    phase = t - current.time;
  } else {
    phase = t % cfg.interval;
  }
  if (phase < holdSec - 1e-6) return cfg.musicDipDb;
  const sinceResume = phase - holdSec;
  if (sinceResume >= 0.6) return 0;
  return cfg.musicDipDb * Math.exp(-sinceResume / 0.12);
}

/* ------------------------------------------------------------------ */
/* Panel                                                               */
/* ------------------------------------------------------------------ */

export interface BeatPanelProps {
  /** Controlled config; omit to use the shared `atlas-beat` store. */
  value?: Partial<BeatConfig>;
  onChange?: (config: BeatConfig) => void;
  /** Subtitle cues — when given, the preview beat list snaps to them. */
  cues?: readonly BeatCueLike[];
  /** Timeline duration in seconds; enables the generated beat-time preview. */
  duration?: number;
  /** Optional timeline-add hook, same shape other panels use. */
  onAdd?: (title: string) => void;
}

const STORAGE_KEY = 'atlas-beat';
const EVENT_NAME = 'atlas-beat';

function loadStored(): BeatConfig {
  try {
    return clampBeatConfig(JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'));
  } catch {
    return { ...BEAT_CONFIG_DEFAULT };
  }
}

const fmtTime = (s: number) =>
  `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}.${Math.floor((s % 1) * 10)}`;

export default function BeatPanel({ value, onChange, cues, duration, onAdd }: BeatPanelProps) {
  const uid = useId().replace(/[:]/g, '');
  const [cfg, setCfg] = useState<BeatConfig>(() =>
    value ? clampBeatConfig({ ...loadStored(), ...value }) : loadStored(),
  );
  const lastEmitted = useRef<string>('');

  // Controlled value from the parent wins over the shared store.
  const valueJson = value ? JSON.stringify(value) : '';
  useEffect(() => {
    if (valueJson) setCfg((prev) => clampBeatConfig({ ...prev, ...JSON.parse(valueJson) }));
  }, [valueJson]);

  // Stay in sync when PresetsPanel (or another BeatPanel) changes the beat.
  useEffect(() => {
    const onBeat = (e: Event) => {
      const detail = (e as CustomEvent<Partial<BeatConfig>>).detail;
      if (!detail || JSON.stringify(detail) === lastEmitted.current) return;
      setCfg((prev) => clampBeatConfig({ ...prev, ...detail }));
    };
    window.addEventListener(EVENT_NAME, onBeat);
    return () => window.removeEventListener(EVENT_NAME, onBeat);
  }, []);

  const update = (patch: Partial<BeatConfig>) => {
    const next = clampBeatConfig({ ...cfg, ...patch });
    setCfg(next);
    lastEmitted.current = JSON.stringify(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* storage unavailable — event + onChange still carry the value */
    }
    window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: next }));
    onChange?.(next);
  };

  const beats = useMemo(
    () => (duration && duration > 0 ? generateBeatTimes(duration, cfg, cues) : []),
    [duration, cfg, cues],
  );
  const alignedCount = beats.filter((b) => b.aligned).length;
  const perMinute = Math.round(60 / cfg.interval);

  const slider = (
    key: 'interval' | 'holdMs' | 'popScale' | 'musicDipDb',
    label: string,
    display: string,
    hint: string,
  ) => {
    const lim = BEAT_LIMITS[key];
    const id = `beat-${key}-${uid}`;
    return (
      <div className={cfg.enabled ? '' : 'opacity-50'}>
        <div className="flex items-baseline justify-between gap-2">
          <label htmlFor={id} className="text-[12px] font-semibold text-gray-800 dark:text-gray-200">
            {label}
          </label>
          <span className="shrink-0 rounded-full bg-orange-100 px-2 py-0.5 text-[11px] font-bold text-orange-800 dark:bg-orange-500/15 dark:text-orange-300">
            {display}
          </span>
        </div>
        <input
          id={id}
          type="range"
          min={lim.min}
          max={lim.max}
          step={lim.step}
          value={cfg[key]}
          disabled={!cfg.enabled}
          onChange={(e) => update({ [key]: Number(e.target.value) })}
          className="w-full accent-[#FF8A50]"
          aria-label={label}
        />
        <p className="text-[11px] leading-snug text-gray-500 dark:text-gray-400">{hint}</p>
      </div>
    );
  };

  return (
    <section className="card p-4" aria-label="MotoCOP বিট">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <span
            aria-hidden="true"
            className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 12h4l2.5-6 4 12L16 12h5" />
            </svg>
          </span>
          <div>
            <h2 className="text-sm font-bold text-gray-900 dark:text-gray-100">MotoCOP বিট ছন্দ</h2>
            <p className="mt-0.5 text-xs leading-snug text-gray-500 dark:text-gray-400">
              প্রতি ২.৫–৪ সেকেন্ডে micro-pause: কীওয়ার্ডে hold, তারপর scale pop, music dip।
              Freeze না — speaker/board হারাবে না।
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={cfg.enabled}
          aria-label="MotoCOP বিট চালু বা বন্ধ"
          onClick={() => update({ enabled: !cfg.enabled })}
          className={
            'relative h-6 w-11 shrink-0 rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] ' +
            (cfg.enabled ? 'bg-[#FF8A50]' : 'bg-gray-300 dark:bg-[#26282E]')
          }
        >
          <span
            aria-hidden="true"
            className={
              'absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ' +
              (cfg.enabled ? 'left-[22px]' : 'left-0.5')
            }
          />
        </button>
      </div>

      <p className="mt-2 text-[11px] font-semibold text-gray-600 dark:text-gray-300" aria-live="polite">
        {cfg.enabled
          ? `বিট চালু আছে — মিনিটে প্রায় ${perMinute} বার hold + pop হবে।`
          : 'বিট বন্ধ আছে — কোনো hold, pop বা music dip হবে না।'}
      </p>

      <div className="mt-3 space-y-3">
        {slider(
          'interval',
          'বিটের ব্যবধান',
          `${cfg.interval.toFixed(1)} সেকেন্ড`,
          'দুই বিটের মাঝের সময়। Cue থাকলে বিট কাছের cue/কীওয়ার্ডের শুরুতে সরে বসবে, ব্যবধান ২.৫–৪ সেকেন্ডের মধ্যেই থাকবে।',
        )}
        {slider(
          'holdMs',
          'কীওয়ার্ড হোল্ড',
          `${cfg.holdMs} ms`,
          'বিটের মুহূর্তে overlay/কীওয়ার্ড যতক্ষণ স্থির থাকবে, তারপর pop দিয়ে আবার চলবে।',
        )}
        {slider(
          'popScale',
          'Resume পপ স্কেল',
          `×${cfg.popScale.toFixed(2)} (+${Math.round((cfg.popScale - 1) * 100)}%)`,
          'Hold শেষে ফ্রেম যতটা বড় হয়ে ফিরবে। ×1.00 মানে pop নেই।',
        )}
        {slider(
          'musicDipDb',
          'মিউজিক ডিপ',
          cfg.musicDipDb === 0 ? '0 dB (dip নেই)' : `${cfg.musicDipDb.toFixed(1)} dB`,
          'Hold-এর সময় background music যতটা কমবে, resume-এর পর আস্তে আস্তে আগের level-এ ফিরবে।',
        )}
      </div>

      {duration && duration > 0 ? (
        <div className="mt-3 rounded-xl border border-orange-200 bg-orange-50/60 p-3 dark:border-[#26282E] dark:bg-[#181A1F]">
          <p className="text-[12px] font-bold text-gray-800 dark:text-gray-200">
            বিটের সময় ({beats.length}টি
            {cues?.length ? `, cue-তে বসেছে ${alignedCount}টি` : ''})
          </p>
          {beats.length ? (
            <div className="mt-1.5 flex flex-wrap gap-1">
              {beats.slice(0, 24).map((b) => (
                <span
                  key={b.index}
                  title={b.cueText || (b.aligned ? 'cue-তে বসেছে' : 'grid অনুযায়ী')}
                  className={
                    'rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset ' +
                    (b.aligned
                      ? 'bg-orange-100 text-orange-800 ring-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:ring-orange-500/30'
                      : 'bg-white text-gray-600 ring-gray-200 dark:bg-[#14161A] dark:text-gray-400 dark:ring-[#26282E]')
                  }
                >
                  {fmtTime(b.time)}
                </span>
              ))}
              {beats.length > 24 ? (
                <span className="px-1 py-0.5 text-[10px] font-medium text-gray-500">
                  আরও {beats.length - 24}টি
                </span>
              ) : null}
            </div>
          ) : (
            <p className="mt-1 text-[11px] text-gray-500 dark:text-gray-400">
              {cfg.enabled
                ? 'এই duration-এ কোনো বিট বসবে না — ভিডিওটা খুব ছোট।'
                : 'বিট চালু করলে এখানে বিটের সময়গুলো দেখা যাবে।'}
            </p>
          )}
        </div>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="btn2" onClick={() => update({ ...BEAT_CONFIG_DEFAULT })}>
          ডিফল্টে ফেরত
        </button>
        {onAdd ? (
          <button
            type="button"
            className="btn"
            disabled={!cfg.enabled}
            onClick={() =>
              onAdd(
                `MotoCOP বিট · প্রতি ${cfg.interval.toFixed(1)}s · hold ${cfg.holdMs}ms · pop ×${cfg.popScale.toFixed(2)} · music ${cfg.musicDipDb.toFixed(1)}dB` +
                  (beats.length ? ` · বিট: ${beats.map((b) => fmtTime(b.time)).join(', ')}` : ''),
              )
            }
          >
            টাইমলাইনে যোগ করো
          </button>
        ) : null}
      </div>
    </section>
  );
}
