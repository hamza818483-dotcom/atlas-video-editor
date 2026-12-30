import { useMemo, useState } from 'react';

/**
 * SilencePanel — নীরবতা কাটার সেটিংস (silence-removal settings).
 *
 * Controls: silence threshold (dB), minimum pause (ms), padding kept on
 * each side of a cut (ms), and a mode:
 *   'short' — শুধু ছোট বিরতি কাটো (only short pauses, long ones stay)
 *   'all'   — সব বিরতি কাটো (every detected pause)
 *   'none'  — কাটবে না (detect/preview only, nothing is removed)
 *
 * The panel does not analyse audio itself. The parent feeds detected
 * silent ranges via `segments` (milliseconds); `mergeSilenceSegments`
 * (exported, pure) turns them into the actual cuts, and `onApply`
 * receives those cuts. Without `segments` a small demo set is shown and
 * labelled নমুনা, so the panel is previewable on its own.
 *
 * Wiring (parent, e.g. App.tsx — not done here):
 *   const [silence, setSilence] = useState(DEFAULT_SILENCE_SETTINGS);
 *   <SilencePanel value={silence} onChange={setSilence}
 *     segments={detectedSilencesMs} durationMs={clipDurationMs}
 *     onApply={(cuts) => applyCuts(keepSegmentsFromCuts(cuts, clipDurationMs))} />
 */

export type SilenceMode = 'short' | 'all' | 'none';

export interface SilenceSettings {
  /** Audio quieter than this (dBFS, negative) counts as silence. */
  thresholdDb: number;
  /** Pauses shorter than this are ignored. */
  minPauseMs: number;
  /** Silence kept on each side of a cut so speech does not clip. */
  paddingMs: number;
  mode: SilenceMode;
}

export const DEFAULT_SILENCE_SETTINGS: SilenceSettings = {
  thresholdDb: -35,
  minPauseMs: 600,
  paddingMs: 150,
  mode: 'all',
};

/** In 'short' mode, pauses longer than this are treated as intentional. */
export const SHORT_PAUSE_MAX_MS = 1200;

/** A detected silent range, in milliseconds from the clip start. */
export interface SilenceSegment {
  startMs: number;
  endMs: number;
}

/** A range that will actually be removed, after merging + padding. */
export interface SilenceCutSegment extends SilenceSegment {
  /** The merged source silence this cut came from (before padding). */
  sourceStartMs: number;
  sourceEndMs: number;
  /** endMs - startMs. */
  removedMs: number;
}

export interface MergeSilenceOptions extends Partial<SilenceSettings> {
  /** 'short' mode ceiling; defaults to SHORT_PAUSE_MAX_MS. */
  shortPauseMaxMs?: number;
  /**
   * Silences separated by a speech blip no longer than this are merged
   * into one cut. Defaults to paddingMs * 2 (the kept padding would
   * overlap anyway).
   */
  mergeGapMs?: number;
}

const clamp = (value: number, min: number, max: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;

/**
 * Merge raw detected silences into final cuts.
 *
 * Steps: drop invalid ranges, sort, merge overlapping/nearby ranges,
 * filter by mode + minimum pause, then shrink each cut by paddingMs on
 * both sides (dropping cuts the padding would swallow whole).
 * Mode 'none' always returns [].
 */
export function mergeSilenceSegments(
  segments: readonly SilenceSegment[],
  options: MergeSilenceOptions = {},
): SilenceCutSegment[] {
  const mode = options.mode ?? DEFAULT_SILENCE_SETTINGS.mode;
  if (mode === 'none') return [];

  const minPauseMs = Math.max(0, options.minPauseMs ?? DEFAULT_SILENCE_SETTINGS.minPauseMs);
  const paddingMs = Math.max(0, options.paddingMs ?? DEFAULT_SILENCE_SETTINGS.paddingMs);
  const shortPauseMaxMs = Math.max(
    minPauseMs,
    options.shortPauseMaxMs ?? SHORT_PAUSE_MAX_MS,
  );
  const mergeGapMs = Math.max(0, options.mergeGapMs ?? paddingMs * 2);

  const sorted = segments
    .filter(
      (s) =>
        Number.isFinite(s.startMs) && Number.isFinite(s.endMs) && s.endMs > s.startMs,
    )
    .map((s) => ({ startMs: Math.max(0, s.startMs), endMs: Math.max(0, s.endMs) }))
    .filter((s) => s.endMs > s.startMs)
    .sort((a, b) => a.startMs - b.startMs);

  const merged: SilenceSegment[] = [];
  for (const segment of sorted) {
    const last = merged[merged.length - 1];
    if (last && segment.startMs - last.endMs <= mergeGapMs) {
      last.endMs = Math.max(last.endMs, segment.endMs);
    } else {
      merged.push({ ...segment });
    }
  }

  const cuts: SilenceCutSegment[] = [];
  for (const segment of merged) {
    const durationMs = segment.endMs - segment.startMs;
    if (durationMs < minPauseMs) continue;
    if (mode === 'short' && durationMs > shortPauseMaxMs) continue;
    const startMs = segment.startMs + paddingMs;
    const endMs = segment.endMs - paddingMs;
    if (endMs <= startMs) continue;
    cuts.push({
      startMs,
      endMs,
      sourceStartMs: segment.startMs,
      sourceEndMs: segment.endMs,
      removedMs: endMs - startMs,
    });
  }
  return cuts;
}

/** Invert cuts into the ranges to keep, for rebuilding a timeline. */
export function keepSegmentsFromCuts(
  cuts: readonly SilenceSegment[],
  durationMs: number,
): SilenceSegment[] {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return [];
  const sorted = [...cuts]
    .filter((c) => c.endMs > c.startMs)
    .sort((a, b) => a.startMs - b.startMs);
  const keep: SilenceSegment[] = [];
  let cursor = 0;
  for (const cut of sorted) {
    const startMs = clamp(cut.startMs, 0, durationMs);
    if (startMs > cursor) keep.push({ startMs: cursor, endMs: startMs });
    cursor = Math.max(cursor, clamp(cut.endMs, 0, durationMs));
  }
  if (cursor < durationMs) keep.push({ startMs: cursor, endMs: durationMs });
  return keep;
}

export interface SilencePanelProps {
  /** Controlled settings; omit for internal state. */
  value?: SilenceSettings;
  onChange?: (settings: SilenceSettings) => void;
  /** Detected silences (ms). Omit to preview with demo data. */
  segments?: readonly SilenceSegment[];
  /** Source clip length (ms), for the new-length estimate. */
  durationMs?: number;
  /** Receives the final merged cuts when প্রয়োগ is pressed. */
  onApply?: (cuts: SilenceCutSegment[], settings: SilenceSettings) => void;
  /** Compatibility with other panels: receives a readable clip title. */
  onAdd?: (title: string) => void;
}

/** Demo silences (72s clip) used only when the parent passes none. */
const DEMO_DURATION_MS = 72_000;
const DEMO_SEGMENTS: SilenceSegment[] = [
  { startMs: 6_500, endMs: 8_000 },
  { startMs: 13_500, endMs: 14_500 },
  { startMs: 21_000, endMs: 23_500 },
  { startMs: 29_000, endMs: 30_000 },
  { startMs: 35_500, endMs: 38_000 },
  { startMs: 44_000, endMs: 45_000 },
  { startMs: 50_500, endMs: 53_000 },
  { startMs: 58_500, endMs: 60_000 },
  { startMs: 66_000, endMs: 67_500 },
];

const MODES: Array<{ id: SilenceMode; label: string; hint: string }> = [
  { id: 'short', label: 'শুধু ছোট বিরতি', hint: `১.২ সেকেন্ড পর্যন্ত বিরতি কাটবে, লম্বা বিরতি থাকবে` },
  { id: 'all', label: 'সব বিরতি', hint: 'ধরা পড়া সব বিরতিই কাটবে' },
  { id: 'none', label: 'কাটবে না', hint: 'শুধু দেখাবে, কিছু বাদ যাবে না' },
];

function formatMs(ms: number): string {
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)} সেকেন্ড` : `${Math.round(ms)} ms`;
}

function formatClock(ms: number): string {
  const totalSeconds = Math.max(0, ms) / 1000;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds - minutes * 60;
  return `${minutes}:${seconds.toFixed(1).padStart(4, '0')}`;
}

interface SliderRowProps {
  id: string;
  label: string;
  hint: string;
  min: number;
  max: number;
  step: number;
  value: number;
  unit: string;
  disabled: boolean;
  onChange: (value: number) => void;
}

function SliderRow({ id, label, hint, min, max, step, value, unit, disabled, onChange }: SliderRowProps) {
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-[13px] font-semibold" style={{ color: 'var(--text-primary)' }}>
          {label}
        </label>
        <span className="flex items-center gap-1">
          <input
            type="number"
            className="field tabular-nums"
            style={{ width: 72, textAlign: 'right' }}
            min={min}
            max={max}
            step={step}
            value={value}
            disabled={disabled}
            aria-label={`${label} (${unit})`}
            onChange={(e) => onChange(clamp(Number(e.target.value), min, max))}
          />
          <span className="muted text-[11px] font-semibold">{unit}</span>
        </span>
      </div>
      <input
        id={id}
        type="range"
        className="atlas-range mt-1 w-full"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <p className="muted text-[11px] leading-snug">{hint}</p>
    </div>
  );
}

export default function SilencePanel({
  value,
  onChange,
  segments,
  durationMs,
  onApply,
  onAdd,
}: SilencePanelProps) {
  const [internal, setInternal] = useState<SilenceSettings>(DEFAULT_SILENCE_SETTINGS);
  const [applied, setApplied] = useState<string | null>(null);
  const settings = value ?? internal;

  const update = (patch: Partial<SilenceSettings>) => {
    const next = { ...settings, ...patch };
    if (value === undefined) setInternal(next);
    onChange?.(next);
    setApplied(null);
  };

  const isDemo = segments === undefined;
  const sourceSegments = segments ?? DEMO_SEGMENTS;
  const sourceDurationMs = durationMs ?? (isDemo ? DEMO_DURATION_MS : undefined);

  const cuts = useMemo(
    () => mergeSilenceSegments(sourceSegments, settings),
    [sourceSegments, settings],
  );
  const totalRemovedMs = cuts.reduce((sum, cut) => sum + cut.removedMs, 0);
  const newDurationMs =
    sourceDurationMs !== undefined ? Math.max(0, sourceDurationMs - totalRemovedMs) : undefined;
  const off = settings.mode === 'none';

  const apply = () => {
    if (cuts.length === 0) return;
    onApply?.(cuts, settings);
    onAdd?.(
      `নীরবতা কাটা (-${(totalRemovedMs / 1000).toFixed(1)}s, ${cuts.length}টি বিরতি, ${settings.thresholdDb} dB)`,
    );
    setApplied(
      `প্রয়োগ হয়েছে: ${cuts.length}টি বিরতি থেকে ${formatMs(totalRemovedMs)} বাদ গেছে।`,
    );
  };

  return (
    <section className="card p-3" aria-label="নীরবতা কাটা">
      <div className="flex items-center justify-between gap-3">
        <h3 className="section-title">নীরবতা কাটা · Silence</h3>
        {isDemo && <span className="chip">নমুনা ডেটা</span>}
      </div>
      <p className="muted mt-1 text-[12px] leading-snug">
        কথা বলার মাঝের ফাঁকা বিরতি নিজে নিজে কেটে ভিডিও টাইট করো। সীমার চেয়ে আস্তে
        শব্দকে নীরবতা ধরা হবে।
      </p>

      {/* Mode: short / all / none */}
      <div className="mt-3 grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="কাটার ধরন">
        {MODES.map((mode) => {
          const active = settings.mode === mode.id;
          return (
            <button
              key={mode.id}
              type="button"
              role="radio"
              aria-checked={active}
              title={mode.hint}
              onClick={() => update({ mode: mode.id })}
              className="min-h-[40px] rounded-md border px-1.5 py-1.5 text-[12px] font-semibold"
              style={
                active
                  ? {
                      background: 'var(--accent)',
                      color: 'var(--text-on-accent)',
                      borderColor: 'var(--accent)',
                    }
                  : {
                      background: 'var(--surface-raised)',
                      color: 'var(--text-primary)',
                      borderColor: 'var(--border-default)',
                    }
              }
            >
              {mode.label}
            </button>
          );
        })}
      </div>
      <p className="muted mt-1.5 text-[11px] leading-snug">
        {MODES.find((mode) => mode.id === settings.mode)?.hint}
      </p>

      {/* Controls */}
      <div className="mt-3 space-y-3">
        <SliderRow
          id="silence-threshold-db"
          label="নীরবতার সীমা"
          hint="এর চেয়ে আস্তে শব্দ = নীরবতা। বেশি (যেমন −২০) দিলে বেশি কাটবে, কম (−৫০) দিলে কম।"
          min={-60}
          max={-10}
          step={1}
          value={settings.thresholdDb}
          unit="dB"
          disabled={off}
          onChange={(thresholdDb) => update({ thresholdDb })}
        />
        <SliderRow
          id="silence-min-pause-ms"
          label="সর্বনিম্ন বিরতি"
          hint="এর চেয়ে ছোট বিরতি ধরা হবে না — স্বাভাবিক শ্বাস-প্রশ্বাস বাঁচবে।"
          min={100}
          max={3000}
          step={50}
          value={settings.minPauseMs}
          unit="ms"
          disabled={off}
          onChange={(minPauseMs) => update({ minPauseMs })}
        />
        <SliderRow
          id="silence-padding-ms"
          label="দুই পাশে রাখা প্যাডিং"
          hint="কাটার দুই পাশে এতটুকু নীরবতা থেকে যাবে, যাতে কথা কেটে না যায়।"
          min={0}
          max={500}
          step={10}
          value={settings.paddingMs}
          unit="ms"
          disabled={off}
          onChange={(paddingMs) => update({ paddingMs })}
        />
      </div>

      {/* Summary */}
      <div
        className="mt-3 grid grid-cols-3 gap-2 rounded-md border p-2 text-center"
        style={{ background: 'var(--surface-raised)', borderColor: 'var(--border-subtle)' }}
        aria-live="polite"
      >
        <div>
          <div className="text-[15px] font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
            {cuts.length}
            <span className="muted text-[11px] font-semibold"> / {sourceSegments.length}</span>
          </div>
          <div className="label">বিরতি কাটবে</div>
        </div>
        <div>
          <div className="text-[15px] font-bold tabular-nums" style={{ color: 'var(--danger, #E5484D)' }}>
            −{formatMs(totalRemovedMs)}
          </div>
          <div className="label">বাদ যাবে</div>
        </div>
        <div>
          <div className="text-[15px] font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
            {newDurationMs !== undefined ? formatClock(newDurationMs) : '—'}
          </div>
          <div className="label">নতুন দৈর্ঘ্য</div>
        </div>
      </div>

      {cuts.length > 0 && (
        <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto pr-1" aria-label="কাটা বিরতির তালিকা">
          {cuts.map((cut, index) => (
            <li
              key={`${cut.sourceStartMs}-${cut.sourceEndMs}`}
              className="flex items-center justify-between gap-2 rounded-md border px-2 py-1.5 text-[12px] tabular-nums"
              style={{ background: 'var(--surface-raised)', borderColor: 'var(--border-subtle)' }}
            >
              <span style={{ color: 'var(--text-primary)' }}>
                বিরতি {index + 1} · {formatClock(cut.sourceStartMs)} – {formatClock(cut.sourceEndMs)}
              </span>
              <span className="font-bold" style={{ color: 'var(--danger, #E5484D)' }}>
                −{formatMs(cut.removedMs)}
              </span>
            </li>
          ))}
        </ul>
      )}
      {!off && cuts.length === 0 && (
        <p
          className="muted mt-2 rounded-md border border-dashed p-3 text-center text-[12px]"
          style={{ borderColor: 'var(--border-default)' }}
        >
          এই সেটিংসে কোনো বিরতি কাটবে না। সীমা বাড়াও অথবা সর্বনিম্ন বিরতি কমাও।
        </p>
      )}

      <div className="mt-3 flex gap-2">
        <button
          type="button"
          className="btn2"
          onClick={() => update({ ...DEFAULT_SILENCE_SETTINGS })}
        >
          রিসেট
        </button>
        <button
          type="button"
          className="btn flex-1"
          onClick={apply}
          disabled={cuts.length === 0}
        >
          {cuts.length === 0
            ? 'প্রয়োগ করো'
            : `প্রয়োগ করো (−${formatMs(totalRemovedMs)})`}
        </button>
      </div>
      {applied && (
        <p className="mt-2 text-[12px] font-semibold" style={{ color: 'var(--text-primary)' }} role="status">
          {applied}
        </p>
      )}
    </section>
  );
}
