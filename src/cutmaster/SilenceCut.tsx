import { useEffect, useMemo, useState } from 'react';

/**
 * SilenceCut — waveform silence detection for the ATLAS video editor.
 *
 * Renders a deterministic speech waveform (bars), lets the user set a
 * loudness threshold (dB), a minimum silence length and the padding kept
 * around each cut, detects the silent segments live, lists them with
 * per-segment include/exclude toggles, and applies the result through
 * onAdd as a readable clip title, e.g. "Silence cut (-12.4s, 8 gaps)".
 */

export interface SilenceCutProps {
  onAdd?: (t: string) => void;
}

interface Segment {
  id: string;
  start: number;
  end: number;
  /** Seconds actually removed after keeping padding on both sides. */
  removed: number;
}

const DURATION = 72; // seconds of source audio shown in the waveform
const BAR_SECONDS = 0.5;
const BAR_COUNT = Math.round(DURATION / BAR_SECONDS);

/** Speech bursts as [start, end, peakAmplitude]; gaps between them are pauses. */
const SPEECH: Array<[number, number, number]> = [
  [0.5, 6.5, 0.82],
  [8.0, 13.5, 0.74],
  [14.5, 21.0, 0.9],
  [23.5, 29.0, 0.68],
  [30.0, 35.5, 0.85],
  [38.0, 44.0, 0.78],
  [45.0, 50.5, 0.92],
  [53.0, 58.5, 0.72],
  [60.0, 66.0, 0.88],
  [67.5, 71.5, 0.8],
];

/** Deterministic pseudo-random in [0, 1) so the waveform never reshuffles. */
function noise(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** Peak amplitude (0–1) for each waveform bar. */
const AMPLITUDES: number[] = Array.from({ length: BAR_COUNT }, (_, i) => {
  const t = i * BAR_SECONDS;
  const burst = SPEECH.find(([start, end]) => t >= start && t < end);
  if (!burst) return 0.004 + noise(i + 900) * 0.012; // room tone, about -46 dB
  const [, , peak] = burst;
  const syllable = 0.45 + 0.55 * Math.abs(Math.sin(i * 1.7));
  return Math.min(1, peak * syllable * (0.65 + noise(i) * 0.5));
});

function toDb(amplitude: number): number {
  return 20 * Math.log10(Math.max(amplitude, 0.0001));
}

/** Map a dB value to a 0–100 height percent on a -60..0 dB scale. */
function dbToPercent(db: number): number {
  return Math.min(100, Math.max(3, ((db + 60) / 60) * 100));
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function formatSeconds(seconds: number): string {
  return `${seconds.toFixed(1)}s`;
}

interface Preset {
  name: string;
  thresholdDb: number;
  minSilence: number;
  padding: number;
  hint: string;
}

const PRESETS: Preset[] = [
  { name: 'Gentle', thresholdDb: -42, minSilence: 0.9, padding: 0.25, hint: 'Only long pauses' },
  { name: 'Balanced', thresholdDb: -35, minSilence: 0.6, padding: 0.15, hint: 'Natural pacing' },
  { name: 'Tight', thresholdDb: -28, minSilence: 0.3, padding: 0.05, hint: 'Fast, punchy cuts' },
];

function ScissorsIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="6" cy="6" r="3" />
      <circle cx="6" cy="18" r="3" />
      <line x1="20" y1="4" x2="8.12" y2="15.88" />
      <line x1="14.47" y1="14.48" x2="20" y2="20" />
      <line x1="8.12" y1="8.12" x2="12" y2="12" />
    </svg>
  );
}

interface SliderRowProps {
  id: string;
  label: string;
  valueLabel: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
}

function SliderRow({ id, label, valueLabel, min, max, step, value, onChange }: SliderRowProps) {
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-[13px] font-semibold" style={{ color: 'var(--text)' }}>
          {label}
        </label>
        <span
          className="min-w-[52px] rounded-md px-2 py-0.5 text-right text-[12px] font-semibold tabular-nums"
          style={{ background: 'var(--surface2)', color: 'var(--text)' }}
        >
          {valueLabel}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1.5 w-full"
        aria-label={label}
      />
    </div>
  );
}

export default function SilenceCut({ onAdd }: SilenceCutProps) {
  const [thresholdDb, setThresholdDb] = useState(-35);
  const [minSilence, setMinSilence] = useState(0.6);
  const [padding, setPadding] = useState(0.15);
  const [excluded, setExcluded] = useState<ReadonlySet<string>>(new Set());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detectCount, setDetectCount] = useState(0);
  const [applied, setApplied] = useState<string | null>(null);

  const segments = useMemo<Segment[]>(() => {
    const found: Segment[] = [];
    let runStart: number | null = null;
    const closeRun = (endBar: number) => {
      if (runStart === null) return;
      const start = runStart * BAR_SECONDS;
      const end = endBar * BAR_SECONDS;
      const removed = end - start - padding * 2;
      if (end - start >= minSilence && removed > 0.05) {
        found.push({ id: `${start.toFixed(1)}-${end.toFixed(1)}`, start, end, removed });
      }
      runStart = null;
    };
    AMPLITUDES.forEach((amplitude, i) => {
      if (toDb(amplitude) < thresholdDb) {
        if (runStart === null) runStart = i;
      } else {
        closeRun(i);
      }
    });
    closeRun(BAR_COUNT);
    return found;
  }, [thresholdDb, minSilence, padding]);

  const included = segments.filter((s) => !excluded.has(s.id));
  const totalRemoved = included.reduce((sum, s) => sum + s.removed, 0);
  const newDuration = DURATION - totalRemoved;
  const savedPercent = Math.round((totalRemoved / DURATION) * 100);

  // Any parameter change invalidates the previous apply message.
  useEffect(() => {
    setApplied(null);
  }, [thresholdDb, minSilence, padding, excluded]);

  const segmentAtBar = (barIndex: number): Segment | undefined => {
    const t = barIndex * BAR_SECONDS;
    return segments.find((s) => t >= s.start && t < s.end);
  };

  const toggleSegment = (id: string) => {
    setExcluded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const applyPreset = (preset: Preset) => {
    setThresholdDb(preset.thresholdDb);
    setMinSilence(preset.minSilence);
    setPadding(preset.padding);
    setExcluded(new Set());
    setSelectedId(null);
  };

  const redetect = () => {
    setExcluded(new Set());
    setSelectedId(null);
    setDetectCount((c) => c + 1);
  };

  const apply = () => {
    if (included.length === 0) return;
    const title = `Silence cut (-${formatSeconds(totalRemoved)}, ${included.length} gap${included.length === 1 ? '' : 's'})`;
    onAdd?.(title);
    setApplied(
      `Applied: ${included.length} gap${included.length === 1 ? '' : 's'} removed, ` +
        `${formatTime(DURATION)} down to ${formatTime(newDuration)} at ${thresholdDb} dB.`,
    );
  };

  const activePreset = PRESETS.find(
    (p) => p.thresholdDb === thresholdDb && p.minSilence === minSilence && p.padding === padding,
  );

  return (
    <section className="card p-3" aria-label="Silence cut">
      <div className="flex items-center justify-between gap-3">
        <h3 className="section-title flex items-center gap-2">
          <ScissorsIcon />
          Silence Cut
        </h3>
        <span className="chip tabular-nums">
          {formatTime(DURATION)} source
        </span>
      </div>
      <p className="muted mt-1 text-[12px] leading-snug">
        Bars below the threshold line are treated as silence. Tune the threshold, review the
        detected gaps, then apply to tighten the pacing.
      </p>

      {/* Waveform */}
      <div
        className="relative mt-3 rounded-md border px-2 pb-1 pt-2"
        style={{ background: 'var(--surface2)', borderColor: 'var(--border)' }}
        role="img"
        aria-label={`Waveform with ${segments.length} silent segments detected below ${thresholdDb} decibels`}
      >
        <div className="relative flex h-24 items-end gap-[2px]">
          {AMPLITUDES.map((amplitude, i) => {
            const segment = segmentAtBar(i);
            const isSilent = segment !== undefined;
            const isExcluded = isSilent && excluded.has(segment.id);
            const isSelected = isSilent && segment.id === selectedId;
            const background = isSilent
              ? isExcluded
                ? 'var(--border)'
                : isSelected
                  ? '#E5484D'
                  : 'rgba(229, 72, 77, 0.55)'
              : 'var(--accent)';
            return (
              <button
                key={i}
                type="button"
                tabIndex={isSilent ? 0 : -1}
                aria-label={
                  isSilent
                    ? `Silent gap ${formatTime(segment.start)} to ${formatTime(segment.end)}`
                    : undefined
                }
                title={`${formatTime(i * BAR_SECONDS)} · ${Math.round(toDb(amplitude))} dB${isSilent ? ' · silence' : ''}`}
                onClick={() => {
                  if (segment) setSelectedId(segment.id === selectedId ? null : segment.id);
                }}
                className="min-w-0 flex-1 rounded-sm p-0"
                style={{
                  height: `${dbToPercent(toDb(amplitude))}%`,
                  background,
                  cursor: isSilent ? 'pointer' : 'default',
                  outline: isSelected ? '1px solid #E5484D' : undefined,
                  outlineOffset: 1,
                }}
              />
            );
          })}
          {/* Threshold line */}
          <div
            className="pointer-events-none absolute left-0 right-0 border-t border-dashed"
            style={{ bottom: `${dbToPercent(thresholdDb)}%`, borderColor: '#E5484D' }}
            aria-hidden="true"
          >
            <span
              className="absolute right-0 top-0 -translate-y-full rounded-sm px-1 text-[10px] font-semibold tabular-nums"
              style={{ background: '#E5484D', color: '#fff' }}
            >
              {thresholdDb} dB
            </span>
          </div>
        </div>
        <div className="muted mt-1 flex justify-between text-[10px] tabular-nums" aria-hidden="true">
          <span>0:00.0</span>
          <span>{formatTime(DURATION / 2)}</span>
          <span>{formatTime(DURATION)}</span>
        </div>
      </div>

      <div className="muted mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px]">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-sm" style={{ background: 'var(--accent)' }} />
          Speech kept
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-sm" style={{ background: 'rgba(229, 72, 77, 0.55)' }} />
          Silence removed
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2 w-2 rounded-sm" style={{ background: 'var(--border)' }} />
          Gap excluded
        </span>
      </div>

      {/* Presets */}
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Silence cut presets">
        {PRESETS.map((preset) => {
          const active = activePreset?.name === preset.name;
          return (
            <button
              key={preset.name}
              type="button"
              onClick={() => applyPreset(preset)}
              aria-pressed={active}
              title={preset.hint}
              className="chip"
              style={
                active
                  ? { background: 'var(--accent)', color: 'var(--on-accent)', borderColor: 'var(--accent)' }
                  : undefined
              }
            >
              {preset.name}
            </button>
          );
        })}
      </div>

      {/* Controls */}
      <div className="mt-3 space-y-3">
        <SliderRow
          id="silence-threshold"
          label="Threshold"
          valueLabel={`${thresholdDb} dB`}
          min={-50}
          max={-15}
          step={1}
          value={thresholdDb}
          onChange={setThresholdDb}
        />
        <SliderRow
          id="silence-min"
          label="Minimum silence"
          valueLabel={formatSeconds(minSilence)}
          min={0.3}
          max={2}
          step={0.1}
          value={minSilence}
          onChange={(v) => setMinSilence(Math.round(v * 10) / 10)}
        />
        <SliderRow
          id="silence-padding"
          label="Padding kept each side"
          valueLabel={formatSeconds(padding)}
          min={0}
          max={0.5}
          step={0.05}
          value={padding}
          onChange={(v) => setPadding(Math.round(v * 100) / 100)}
        />
      </div>

      {/* Summary */}
      <div
        className="mt-3 grid grid-cols-3 gap-2 rounded-md border p-2 text-center"
        style={{ background: 'var(--surface2)', borderColor: 'var(--border)' }}
        aria-live="polite"
      >
        <div>
          <div className="text-[15px] font-bold tabular-nums" style={{ color: 'var(--text)' }}>
            {included.length}
            <span className="muted text-[11px] font-semibold"> / {segments.length}</span>
          </div>
          <div className="label">Gaps cut</div>
        </div>
        <div>
          <div className="text-[15px] font-bold tabular-nums" style={{ color: '#E5484D' }}>
            -{formatSeconds(totalRemoved)}
          </div>
          <div className="label">Removed ({savedPercent}%)</div>
        </div>
        <div>
          <div className="text-[15px] font-bold tabular-nums" style={{ color: 'var(--text)' }}>
            {formatTime(newDuration)}
          </div>
          <div className="label">New length</div>
        </div>
      </div>

      {/* Segments list */}
      <div className="mt-3 flex items-center justify-between gap-3">
        <h4 className="label">Detected segments</h4>
        <button type="button" className="btn2" onClick={redetect}>
          Re-detect
        </button>
      </div>
      {segments.length === 0 ? (
        <p className="muted mt-2 rounded-md border border-dashed p-3 text-center text-[12px]" style={{ borderColor: 'var(--border)' }}>
          No silence found at {thresholdDb} dB with a {formatSeconds(minSilence)} minimum.
          Raise the threshold or lower the minimum silence.
        </p>
      ) : (
        <ul key={detectCount} className="mt-2 max-h-52 space-y-1.5 overflow-y-auto pr-1" aria-label="Detected silent segments">
          {segments.map((segment, index) => {
            const isExcluded = excluded.has(segment.id);
            const isSelected = segment.id === selectedId;
            return (
              <li key={segment.id}>
                <div
                  className="flex items-center gap-2 rounded-md border px-2 py-1.5"
                  style={{
                    background: 'var(--surface2)',
                    borderColor: isSelected ? '#E5484D' : 'var(--border)',
                    opacity: isExcluded ? 0.55 : 1,
                  }}
                >
                  <input
                    id={`silence-segment-${index}`}
                    type="checkbox"
                    checked={!isExcluded}
                    onChange={() => toggleSegment(segment.id)}
                    aria-label={`Cut gap ${index + 1}, ${formatTime(segment.start)} to ${formatTime(segment.end)}`}
                  />
                  <button
                    type="button"
                    onClick={() => setSelectedId(isSelected ? null : segment.id)}
                    aria-pressed={isSelected}
                    className="min-w-0 flex-1 text-left"
                  >
                    <span className="block truncate text-[12px] font-semibold tabular-nums" style={{ color: 'var(--text)' }}>
                      Gap {index + 1} · {formatTime(segment.start)} – {formatTime(segment.end)}
                    </span>
                    <span className="muted block text-[11px] tabular-nums">
                      {formatSeconds(segment.end - segment.start)} silence
                      {isExcluded ? ' · kept' : ` · removes ${formatSeconds(segment.removed)}`}
                    </span>
                  </button>
                  <span
                    className="shrink-0 rounded-sm px-1.5 py-0.5 text-[11px] font-bold tabular-nums"
                    style={
                      isExcluded
                        ? { background: 'var(--surface)', color: 'var(--muted)' }
                        : { background: 'rgba(229, 72, 77, 0.12)', color: '#E5484D' }
                    }
                  >
                    {isExcluded ? 'Keep' : `-${formatSeconds(segment.removed)}`}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <button
        type="button"
        className="btn mt-3 w-full"
        onClick={apply}
        disabled={included.length === 0}
        style={included.length === 0 ? { opacity: 0.45, cursor: 'not-allowed' } : undefined}
      >
        <ScissorsIcon />
        {included.length === 0
          ? 'Apply silence cut'
          : `Apply silence cut (-${formatSeconds(totalRemoved)})`}
      </button>
      {applied && (
        <p className="mt-2 text-[12px] font-semibold" style={{ color: 'var(--text)' }} role="status">
          {applied}
        </p>
      )}
    </section>
  );
}
