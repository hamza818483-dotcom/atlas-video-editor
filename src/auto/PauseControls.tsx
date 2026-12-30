import { useMemo, useState } from 'react';

/**
 * PauseControls — auto pause handling: Shorten / Remove all / None.
 *
 * Props:
 *   onAdd?: (t: string) => void
 *     Receives a stable settings string on Apply, e.g.
 *     "auto-pause:short:minPause=0.35:keepPause=0.18:found=26:affected=19:saved=11.4"
 *   pauseCount?: number        Detected pauses in the clip (default: estimate).
 *   totalPauseSeconds?: number Total silence across those pauses, seconds.
 *   durationSeconds?: number   Clip length the readout is calculated for.
 */

export type PauseMode = 'short' | 'all' | 'none';

interface PauseModeDef {
  id: PauseMode;
  name: string;
  tagline: string;
  /** Share of detected pauses this mode acts on (for the readout). */
  affectedShare: number;
}

const MODES: PauseModeDef[] = [
  {
    id: 'short',
    name: 'Shorten',
    tagline: 'Long gaps shrink to a short breath — pacing tightens, speech stays natural',
    affectedShare: 0.74,
  },
  {
    id: 'all',
    name: 'Remove all',
    tagline: 'Every detected pause is cut out completely for the shortest result',
    affectedShare: 1,
  },
  {
    id: 'none',
    name: 'None',
    tagline: 'Pauses are left exactly as recorded — original rhythm untouched',
    affectedShare: 0,
  },
];

const MIN_PAUSE_MIN = 0.15;
const MIN_PAUSE_MAX = 1.2;
const MIN_PAUSE_DEFAULT = 0.35;
const KEEP_PAUSE_MIN = 0.05;
const KEEP_PAUSE_MAX = 0.4;
const KEEP_PAUSE_DEFAULT = 0.18;

/** Readout defaults for a typical 60s talking clip when no analysis is passed in. */
const SAMPLE_DURATION = 60;
const SAMPLE_PAUSES = 26;
const SAMPLE_PAUSE_SECONDS = 18.2;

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

function fmt(seconds: number): string {
  return `${seconds.toFixed(1)}s`;
}

export default function PauseControls({
  onAdd,
  pauseCount = SAMPLE_PAUSES,
  totalPauseSeconds = SAMPLE_PAUSE_SECONDS,
  durationSeconds = SAMPLE_DURATION,
}: {
  onAdd?: (t: string) => void;
  pauseCount?: number;
  totalPauseSeconds?: number;
  durationSeconds?: number;
}) {
  const [mode, setMode] = useState<PauseMode>('short');
  const [minPause, setMinPause] = useState(MIN_PAUSE_DEFAULT);
  const [keepPause, setKeepPause] = useState(KEEP_PAUSE_DEFAULT);
  const [applied, setApplied] = useState<string | null>(null);

  const def = MODES.find((m) => m.id === mode) ?? MODES[0];
  const estimated = pauseCount === SAMPLE_PAUSES && durationSeconds === SAMPLE_DURATION;

  const readout = useMemo(() => {
    const found = Math.max(0, Math.round(pauseCount));
    const avgPause = found > 0 ? totalPauseSeconds / found : 0;
    // A higher minimum-pause bar means fewer gaps qualify for shortening;
    // Remove all ignores the bar, None acts on nothing.
    const qualifyShare =
      mode === 'short'
        ? Math.min(1, Math.max(0.15, def.affectedShare - (minPause - MIN_PAUSE_DEFAULT) * 0.45))
        : def.affectedShare;
    const affected = Math.min(found, Math.round(found * qualifyShare));
    const keptAsIs = found - affected;
    const savedPerPause =
      mode === 'short' ? Math.max(0, avgPause - keepPause) : mode === 'all' ? avgPause : 0;
    const secondsSaved = Math.min(totalPauseSeconds, affected * savedPerPause);
    const silenceLeft = Math.max(0, totalPauseSeconds - secondsSaved);
    return {
      found,
      affected,
      keptAsIs,
      avgPause,
      secondsSaved,
      silenceLeft,
      newLength: Math.max(0, durationSeconds - secondsSaved),
      savedPct: durationSeconds > 0 ? (secondsSaved / durationSeconds) * 100 : 0,
    };
  }, [mode, def, minPause, keepPause, pauseCount, totalPauseSeconds, durationSeconds]);

  const summary =
    mode === 'none'
      ? `Nothing changes: all ${readout.found} pauses (${fmt(totalPauseSeconds)} of silence) stay in, and the clip keeps its full ${fmt(durationSeconds)} length.`
      : mode === 'all'
        ? `All ${readout.found} pauses are removed, cutting ${fmt(readout.secondsSaved)} of silence. The clip goes from ${fmt(durationSeconds)} to about ${fmt(readout.newLength)} — check sentence joins, words may run together.`
        : `${readout.affected} of ${readout.found} pauses over ${minPause.toFixed(2)}s shrink to ${keepPause.toFixed(2)}s each; ${readout.keptAsIs} short ${readout.keptAsIs === 1 ? 'pause stays' : 'pauses stay'} as-is. About ${fmt(readout.secondsSaved)} saved — the clip ends near ${fmt(readout.newLength)} with every word kept.`;

  const handleApply = () => {
    const payload =
      `auto-pause:${mode}` +
      `:minPause=${minPause.toFixed(2)}` +
      `:keepPause=${mode === 'short' ? keepPause.toFixed(2) : '0.00'}` +
      `:found=${readout.found}` +
      `:affected=${readout.affected}` +
      `:saved=${readout.secondsSaved.toFixed(1)}`;
    onAdd?.(payload);
    setApplied(
      mode === 'none'
        ? 'Pauses left untouched.'
        : `${def.name} applied — about ${fmt(readout.secondsSaved)} of silence ${mode === 'all' ? 'removed' : 'trimmed'}.`,
    );
  };

  const pick = (next: PauseMode) => {
    setMode(next);
    setApplied(null);
  };

  return (
    <section className="card w-full max-w-md p-5" aria-label="Pause controls">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-1.5 text-[15px] font-bold text-gray-900 dark:text-gray-100">
            <PauseIcon />
            Pauses
          </h2>
          <p className="mt-0.5 text-[12px] text-gray-500 dark:text-gray-400">
            Shorten, remove, or keep the silent gaps automatically
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-orange-50 px-2.5 py-1 text-[11px] font-semibold text-orange-700 dark:bg-[#181A1F] dark:text-[#FF8A50]">
          {def.name}
        </span>
      </header>

      {/* Shorten / Remove all / None */}
      <div
        className="mt-5 grid grid-cols-3 gap-1 rounded-md border border-gray-200 bg-gray-50 p-1 dark:border-[#26282E] dark:bg-[#181A1F]"
        role="radiogroup"
        aria-label="Pause handling"
      >
        {MODES.map((m) => {
          const active = m.id === mode;
          return (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => pick(m.id)}
              className={`rounded px-2 py-2 text-center transition-colors ${
                active
                  ? 'bg-[#FF8A50] font-bold text-[#20140D]'
                  : 'font-semibold text-gray-600 hover:bg-white hover:text-gray-900 dark:text-gray-400 dark:hover:bg-[#14161A] dark:hover:text-gray-100'
              }`}
            >
              <span className="block text-[13px]">{m.name}</span>
              <span
                className={`mt-0.5 block text-[10px] font-medium tabular-nums ${
                  active ? 'text-[#20140D]/80' : 'text-gray-400'
                }`}
              >
                {m.id === 'short'
                  ? `keep ${keepPause.toFixed(2)}s`
                  : m.id === 'all'
                    ? 'keep 0s'
                    : 'unchanged'}
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-[12px] leading-snug text-gray-600 dark:text-gray-300">
        {def.tagline}.
      </p>

      {/* Sliders — only meaningful when shortening */}
      <div className={mode === 'short' ? 'mt-4 space-y-4' : 'mt-4 space-y-4 opacity-40'}>
        <div>
          <div className="flex items-center justify-between gap-3">
            <label
              htmlFor="pause-min"
              className="text-[13px] font-semibold text-gray-900 dark:text-gray-100"
            >
              Shorten pauses longer than
            </label>
            <span className="min-w-[56px] rounded-md bg-gray-100 px-2 py-0.5 text-right text-[12px] font-semibold tabular-nums text-gray-700 dark:bg-[#181A1F] dark:text-gray-300">
              {minPause.toFixed(2)}s
            </span>
          </div>
          <input
            id="pause-min"
            type="range"
            min={MIN_PAUSE_MIN}
            max={MIN_PAUSE_MAX}
            step={0.05}
            value={minPause}
            disabled={mode !== 'short'}
            onChange={(e) => {
              setMinPause(Number(e.target.value));
              setApplied(null);
            }}
            className="mt-2 h-2 w-full cursor-pointer disabled:cursor-not-allowed"
          />
          <div className="mt-1 flex justify-between text-[10px] font-medium tabular-nums text-gray-400">
            <span>{MIN_PAUSE_MIN.toFixed(2)}s catch more</span>
            <span>{MIN_PAUSE_MAX.toFixed(2)}s only long gaps</span>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between gap-3">
            <label
              htmlFor="pause-keep"
              className="text-[13px] font-semibold text-gray-900 dark:text-gray-100"
            >
              Silence left behind
            </label>
            <span className="min-w-[56px] rounded-md bg-gray-100 px-2 py-0.5 text-right text-[12px] font-semibold tabular-nums text-gray-700 dark:bg-[#181A1F] dark:text-gray-300">
              {keepPause.toFixed(2)}s
            </span>
          </div>
          <input
            id="pause-keep"
            type="range"
            min={KEEP_PAUSE_MIN}
            max={KEEP_PAUSE_MAX}
            step={0.01}
            value={keepPause}
            disabled={mode !== 'short'}
            onChange={(e) => {
              setKeepPause(Number(e.target.value));
              setApplied(null);
            }}
            className="mt-2 h-2 w-full cursor-pointer disabled:cursor-not-allowed"
          />
          <div className="mt-1 flex justify-between text-[10px] font-medium tabular-nums text-gray-400">
            <span>{KEEP_PAUSE_MIN.toFixed(2)}s tighter</span>
            <span>{KEEP_PAUSE_MAX.toFixed(2)}s more breathing room</span>
          </div>
        </div>
      </div>

      {/* Readout */}
      <div
        className="mt-5 rounded-md border border-gray-200 px-3.5 py-3 dark:border-[#26282E]"
        aria-live="polite"
      >
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-[11px] font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            Readout
          </h3>
          <span className="text-[10px] font-medium tabular-nums text-gray-400">
            {estimated ? `estimated · ${fmt(durationSeconds)} clip` : `${fmt(durationSeconds)} clip`}
          </span>
        </div>

        <div className="mt-2.5 grid grid-cols-4 gap-2 text-center">
          {[
            { value: String(readout.found), label: 'pauses found' },
            {
              value: String(readout.affected),
              label: mode === 'all' ? 'removed' : mode === 'none' ? 'touched' : 'shortened',
            },
            { value: String(readout.keptAsIs), label: 'kept as-is' },
            { value: fmt(readout.secondsSaved), label: 'time saved' },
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

        {/* Silence bar: kept vs saved */}
        <div
          className="mt-3 flex h-2 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-[#181A1F]"
          role="img"
          aria-label={`${fmt(readout.silenceLeft)} of silence kept, ${fmt(readout.secondsSaved)} saved`}
        >
          <div
            className="h-full bg-[#FF8A50] transition-all"
            style={{
              width: `${totalPauseSeconds > 0 ? (readout.silenceLeft / totalPauseSeconds) * 100 : 0}%`,
            }}
          />
        </div>
        <div className="mt-1 flex justify-between text-[10px] font-medium tabular-nums text-gray-400">
          <span>silence kept {fmt(readout.silenceLeft)}</span>
          <span>
            avg pause {readout.avgPause.toFixed(2)}s · saves {readout.savedPct.toFixed(0)}% of clip
          </span>
        </div>

        <p className="mt-2.5 text-[12px] leading-relaxed text-gray-600 dark:text-gray-300">
          {summary}
          {estimated ? ' Exact counts come from analysing your actual audio on apply.' : ''}
        </p>
      </div>

      <button type="button" onClick={handleApply} className="btn mt-4 w-full">
        {mode === 'none' ? 'Keep pauses as recorded' : `Apply — ${def.name.toLowerCase()} pauses`}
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
