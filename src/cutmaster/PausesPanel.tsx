import { useMemo, useState } from 'react';

/**
 * PausesPanel — CutMaster silence / pause tightening.
 *
 * Props: { onAdd?: (t: string) => void }
 * onAdd receives a stable settings string on Apply, e.g.
 * "pauses:normal:thresholdDb=-40:minPause=0.50:keepPause=0.18:keepWholeVideo=1"
 */

type PausePresetId = 'tight' | 'normal' | 'loose';

interface PausePreset {
  id: PausePresetId;
  name: string;
  tagline: string;
  /** Pauses at least this long (seconds) are treated as removable gaps. */
  minPause: number;
  /** Silence left behind after shortening, so speech never sounds clipped. */
  keepPause: number;
  /** Share of detected pauses this preset acts on (for the estimate). */
  affectedShare: number;
  /** Typical length of an affected pause, seconds (for the estimate). */
  avgPause: number;
}

const PRESETS: PausePreset[] = [
  {
    id: 'tight',
    name: 'Tight',
    tagline: 'Fast, punchy pacing for Shorts and reels',
    minPause: 0.25,
    keepPause: 0.08,
    affectedShare: 0.92,
    avgPause: 0.62,
  },
  {
    id: 'normal',
    name: 'Normal',
    tagline: 'Natural speech rhythm, dead air removed',
    minPause: 0.5,
    keepPause: 0.18,
    affectedShare: 0.74,
    avgPause: 0.78,
  },
  {
    id: 'loose',
    name: 'Loose',
    tagline: 'Only long gaps trimmed, breathing room kept',
    minPause: 0.9,
    keepPause: 0.35,
    affectedShare: 0.48,
    avgPause: 1.05,
  },
];

const THRESHOLD_MIN = -60;
const THRESHOLD_MAX = -20;
const THRESHOLD_DEFAULT = -40;
/** Reference length the preview counts are estimated for. */
const SAMPLE_SECONDS = 60;

function PauseIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <line x1="8" y1="5" x2="8" y2="19" />
      <line x1="16" y1="5" x2="16" y2="19" />
    </svg>
  );
}

export default function PausesPanel({
  onAdd,
}: {
  onAdd?: (t: string) => void;
}) {
  const [presetId, setPresetId] = useState<PausePresetId>('normal');
  const [keepWholeVideo, setKeepWholeVideo] = useState(true);
  const [thresholdDb, setThresholdDb] = useState(THRESHOLD_DEFAULT);
  const [applied, setApplied] = useState<string | null>(null);

  const preset = PRESETS.find((p) => p.id === presetId) ?? PRESETS[1];

  const counts = useMemo(() => {
    // A higher (less negative) threshold counts quieter room tone as
    // silence, so more pauses are found; a lower one only catches true
    // dead air. Estimated for a typical 60 second talking clip.
    const detected = Math.max(
      4,
      Math.round(26 + (thresholdDb - THRESHOLD_DEFAULT) * 0.6),
    );
    const affected = Math.min(
      detected,
      Math.round(detected * preset.affectedShare),
    );
    const keptAsIs = detected - affected;
    // Keep-whole-video shortens each gap down to keepPause; turning it
    // off removes the gap entirely, saving the full pause length.
    const savedPerPause = keepWholeVideo
      ? Math.max(0, preset.avgPause - preset.keepPause)
      : preset.avgPause;
    const secondsSaved = affected * savedPerPause;
    return {
      detected,
      affected,
      keptAsIs,
      secondsSaved,
      newLength: Math.max(0, SAMPLE_SECONDS - secondsSaved),
    };
  }, [preset, thresholdDb, keepWholeVideo]);

  const thresholdHint =
    thresholdDb <= -48
      ? 'Very strict: only near-total silence counts, so soft speech endings are never cut.'
      : thresholdDb >= -30
        ? 'Very sensitive: quiet room tone counts as silence. Check soft-spoken parts after applying.'
        : 'Balanced for normal voice recordings in a quiet room.';

  const handleApply = () => {
    const payload =
      `pauses:${preset.id}` +
      `:thresholdDb=${thresholdDb}` +
      `:minPause=${preset.minPause.toFixed(2)}` +
      `:keepPause=${preset.keepPause.toFixed(2)}` +
      `:keepWholeVideo=${keepWholeVideo ? 1 : 0}`;
    onAdd?.(payload);
    setApplied(
      `${preset.name} pauses applied at ${thresholdDb} dB` +
        (keepWholeVideo ? ', whole video kept.' : ', long pauses removed.'),
    );
  };

  return (
    <section className="card w-full max-w-md p-5" aria-label="Pauses panel">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-1.5 text-[15px] font-bold text-gray-900 dark:text-gray-100">
            <PauseIcon />
            Pauses
          </h2>
          <p className="mt-0.5 text-[12px] text-gray-500 dark:text-gray-400">
            Shorten silent gaps between sentences automatically
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-orange-50 px-2.5 py-1 text-[11px] font-semibold text-orange-700 dark:bg-[#181A1F] dark:text-[#FF8A50]">
          {preset.name}
        </span>
      </header>

      {/* Tight / Normal / Loose */}
      <div
        className="mt-5 grid grid-cols-3 gap-1 rounded-md border border-gray-200 bg-gray-50 p-1 dark:border-[#26282E] dark:bg-[#181A1F]"
        role="radiogroup"
        aria-label="Pause tightening"
      >
        {PRESETS.map((p) => {
          const active = p.id === presetId;
          return (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => {
                setPresetId(p.id);
                setApplied(null);
              }}
              className={`rounded px-2 py-2 text-center transition-colors ${
                active
                  ? 'bg-[#FF8A50] font-bold text-[#20140D]'
                  : 'font-semibold text-gray-600 hover:bg-white hover:text-gray-900 dark:text-gray-400 dark:hover:bg-[#14161A] dark:hover:text-gray-100'
              }`}
            >
              <span className="block text-[13px]">{p.name}</span>
              <span
                className={`mt-0.5 block text-[10px] font-medium tabular-nums ${
                  active ? 'text-[#20140D]/80' : 'text-gray-400'
                }`}
              >
                over {p.minPause.toFixed(2)}s
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-[12px] leading-snug text-gray-600 dark:text-gray-300">
        {preset.tagline}. Pauses longer than{' '}
        <span className="font-semibold tabular-nums">
          {preset.minPause.toFixed(2)}s
        </span>{' '}
        are {keepWholeVideo ? 'shortened to' : 'removed, keeping'}{' '}
        <span className="font-semibold tabular-nums">
          {keepWholeVideo ? `${preset.keepPause.toFixed(2)}s` : 'no gap'}
        </span>{' '}
        of breathing room
        {keepWholeVideo ? ' so words never run into each other.' : '.'}
      </p>

      {/* Keep whole video toggle */}
      <div className="mt-4 flex items-start justify-between gap-3 rounded-md border border-gray-200 bg-gray-50 px-3.5 py-3 dark:border-[#26282E] dark:bg-[#181A1F]">
        <div>
          <p
            id="pauses-keep-whole-label"
            className="text-[13px] font-semibold text-gray-900 dark:text-gray-100"
          >
            Keep whole video
          </p>
          <p className="mt-0.5 text-[11px] leading-snug text-gray-500 dark:text-gray-400">
            {keepWholeVideo
              ? 'On: every word stays. Only the silent gaps shrink, so nothing from the recording is lost.'
              : 'Off: long pauses are cut out completely for the shortest possible result. Speech itself is still never removed.'}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={keepWholeVideo}
          aria-labelledby="pauses-keep-whole-label"
          onClick={() => {
            setKeepWholeVideo((value) => !value);
            setApplied(null);
          }}
          className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
            keepWholeVideo ? 'bg-[#FF8A50]' : 'bg-gray-300 dark:bg-[#26282E]'
          }`}
        >
          <span
            aria-hidden="true"
            className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
              keepWholeVideo ? 'left-[22px]' : 'left-0.5'
            }`}
          />
        </button>
      </div>

      {/* Silence threshold slider */}
      <div className="mt-5">
        <div className="flex items-center justify-between gap-3">
          <label
            htmlFor="pauses-threshold"
            className="text-[13px] font-semibold text-gray-900 dark:text-gray-100"
          >
            Silence threshold
          </label>
          <span className="min-w-[56px] rounded-md bg-gray-100 px-2 py-0.5 text-right text-[12px] font-semibold tabular-nums text-gray-700 dark:bg-[#181A1F] dark:text-gray-300">
            {thresholdDb} dB
          </span>
        </div>
        <input
          id="pauses-threshold"
          type="range"
          min={THRESHOLD_MIN}
          max={THRESHOLD_MAX}
          step={1}
          value={thresholdDb}
          onChange={(e) => {
            setThresholdDb(Number(e.target.value));
            setApplied(null);
          }}
          className="mt-2 h-2 w-full cursor-pointer"
          aria-describedby="pauses-threshold-hint"
        />
        <div className="mt-1 flex justify-between text-[10px] font-medium tabular-nums text-gray-400">
          <span>{THRESHOLD_MIN} dB strict</span>
          <span>{THRESHOLD_DEFAULT} dB default</span>
          <span>{THRESHOLD_MAX} dB sensitive</span>
        </div>
        <p
          id="pauses-threshold-hint"
          className="mt-1.5 text-[11px] leading-snug text-gray-500 dark:text-gray-400"
        >
          Audio quieter than {thresholdDb} dB counts as silence. {thresholdHint}
        </p>
      </div>

      {/* Explanation with counts */}
      <div className="mt-5 rounded-md border border-gray-200 px-3.5 py-3 dark:border-[#26282E]">
        <h3 className="text-[11px] font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          What will happen
        </h3>
        <div className="mt-2.5 grid grid-cols-4 gap-2 text-center">
          {[
            { value: String(counts.detected), label: 'pauses found' },
            {
              value: String(counts.affected),
              label: keepWholeVideo ? 'shortened' : 'removed',
            },
            { value: String(counts.keptAsIs), label: 'kept as-is' },
            {
              value: `${counts.secondsSaved.toFixed(1)}s`,
              label: 'time saved',
            },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-md bg-gray-50 px-1 py-2 dark:bg-[#181A1F]"
            >
              <span className="block text-[15px] font-bold tabular-nums text-gray-900 dark:text-gray-100">
                {item.value}
              </span>
              <span className="mt-0.5 block text-[10px] font-medium leading-tight text-gray-500 dark:text-gray-400">
                {item.label}
              </span>
            </div>
          ))}
        </div>
        <p className="mt-2.5 text-[12px] leading-relaxed text-gray-600 dark:text-gray-300">
          On a typical {SAMPLE_SECONDS}s clip, about {counts.detected} pauses
          sit below {thresholdDb} dB. {preset.name} mode{' '}
          {keepWholeVideo ? 'shortens' : 'removes'} {counts.affected} of them
          and leaves {counts.keptAsIs} natural{' '}
          {counts.keptAsIs === 1 ? 'pause' : 'pauses'} untouched, saving
          roughly {counts.secondsSaved.toFixed(1)}s — the clip ends near{' '}
          {counts.newLength.toFixed(1)}s
          {keepWholeVideo
            ? ' with all speech kept.'
            : ' with long gaps fully cut.'}{' '}
          Exact counts come from analysing your actual audio on apply.
        </p>
      </div>

      <button
        type="button"
        onClick={handleApply}
        className="btn mt-4 w-full"
      >
        Apply {preset.name} pauses
      </button>

      {applied && (
        <p
          role="status"
          className="mt-3 text-[12px] font-medium text-orange-700 dark:text-[#FF8A50]"
        >
          {applied}
        </p>
      )}
    </section>
  );
}
