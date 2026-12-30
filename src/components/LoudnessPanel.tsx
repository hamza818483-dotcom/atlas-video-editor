import { useEffect, useRef, useState } from 'react';
import {
  DB_FLOOR,
  DEFAULT_DUCKING,
  DUCKING_PRESETS,
  LOUDNESS_TARGET_NOTE,
  LoudnessMeter,
  TARGET_LUFS,
  TRUE_PEAK_CEILING_DBTP,
  buildLoudnormFilter,
  buildSidechainCompressFilter,
  clampDuckingParams,
  formatDb,
  readAnalyser,
  suggestNormalizeGain,
  type DuckingParams,
  type LoudnessReading,
} from '../lib/loudness';

/**
 * LoudnessPanel — live RMS/peak meter, -14 LUFS normalize suggestion
 * and music-ducking sidechain parameters.
 *
 * Standalone by default (manual measured-LUFS input + ducking params).
 * Wire it to playback by passing ONE of:
 *   mediaElement — preview <video>/<audio> element (routed through an
 *                  AnalyserNode, playback stays audible)
 *   analyser     — an existing AnalyserNode tapped off the mix
 * Callbacks are optional; without them the panel still shows the
 * suggested gain / ducking params and the matching FFmpeg filters.
 */
export interface LoudnessPanelProps {
  mediaElement?: HTMLMediaElement | null;
  analyser?: AnalyserNode | null;
  /** Externally measured integrated loudness; seeds the manual input. */
  measuredLufs?: number;
  targetLufs?: number;
  initialDucking?: Partial<DuckingParams>;
  onApplyNormalizeGain?: (gainDb: number) => void;
  onDuckingChange?: (params: DuckingParams) => void;
}

const METER_MIN_DB = -60;
const METER_MAX_DB = 0;

function meterPct(db: number): number {
  if (!Number.isFinite(db) || db <= DB_FLOOR) return 0;
  return Math.min(100, Math.max(0, ((db - METER_MIN_DB) / (METER_MAX_DB - METER_MIN_DB)) * 100));
}

function barColor(db: number): string {
  if (db >= TRUE_PEAK_CEILING_DBTP) return '#F06A70';
  if (db >= -9) return '#F5B95C';
  return '#4CC9A0';
}

interface ParamSliderProps {
  id: string;
  label: string;
  hint: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}

function ParamSlider({ id, label, hint, value, min, max, step, display, disabled, onChange }: ParamSliderProps) {
  return (
    <div className={disabled ? 'opacity-50' : undefined}>
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-[13px] font-semibold text-gray-900 dark:text-gray-100">
          {label}
        </label>
        <span className="min-w-[64px] rounded-md bg-gray-100 dark:bg-[#181A1F] px-2 py-0.5 text-right text-[12px] font-semibold tabular-nums text-gray-700 dark:text-gray-300">
          {display}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1.5 h-2 w-full cursor-pointer disabled:cursor-not-allowed"
      />
      <p className="mt-0.5 text-[11px] leading-snug text-gray-500 dark:text-gray-400">{hint}</p>
    </div>
  );
}

export default function LoudnessPanel({
  mediaElement,
  analyser,
  measuredLufs,
  targetLufs = TARGET_LUFS,
  initialDucking,
  onApplyNormalizeGain,
  onDuckingChange,
}: LoudnessPanelProps) {
  const [running, setRunning] = useState(false);
  const [reading, setReading] = useState<LoudnessReading | null>(null);
  const [meterError, setMeterError] = useState<string | null>(null);
  const [manualLufs, setManualLufs] = useState<number>(measuredLufs ?? -20);
  const [manualPeakDb, setManualPeakDb] = useState<number>(-3);
  const [appliedGain, setAppliedGain] = useState<number | null>(null);
  const [ducking, setDuckingState] = useState<DuckingParams>(() =>
    clampDuckingParams(initialDucking ?? DEFAULT_DUCKING),
  );

  const meterRef = useRef<LoudnessMeter | null>(null);
  const rafRef = useRef(0);
  const lastUiAtRef = useRef(0);
  const integratedRef = useRef({ sumSquares: 0, samples: 0, peakHoldDb: DB_FLOOR });

  const hasSource = Boolean(mediaElement || analyser);

  const stopMeter = () => {
    cancelAnimationFrame(rafRef.current);
    rafRef.current = 0;
    meterRef.current?.dispose();
    meterRef.current = null;
    setRunning(false);
  };

  // Stop cleanly if the source goes away / component unmounts.
  useEffect(() => stopMeter, [mediaElement, analyser]);

  const pushReading = (next: LoudnessReading) => {
    // ~15 UI updates/sec is plenty for a meter and avoids re-render churn.
    const now = performance.now();
    if (now - lastUiAtRef.current < 66) return;
    lastUiAtRef.current = now;
    setReading(next);
  };

  const startMeter = () => {
    setMeterError(null);
    integratedRef.current = { sumSquares: 0, samples: 0, peakHoldDb: DB_FLOOR };

    if (analyser) {
      // External analyser: read only, never reroute someone else's graph.
      const scratch = new Float32Array(analyser.fftSize);
      const tick = () => {
        const level = readAnalyser(analyser, scratch);
        const acc = integratedRef.current;
        acc.peakHoldDb = Math.max(acc.peakHoldDb, level.peakDb);
        if (level.rmsDb > -70) {
          acc.sumSquares += level.rms * level.rms * level.sampleCount;
          acc.samples += level.sampleCount;
        }
        const meanSquare = acc.samples > 0 ? acc.sumSquares / acc.samples : 0;
        pushReading({
          ...level,
          peakHoldDb: acc.peakHoldDb,
          integratedLufsEstimate:
            meanSquare > 0 ? Math.max(DB_FLOOR, 10 * Math.log10(meanSquare) - 0.691) : DB_FLOOR,
          integratedSeconds: analyser.context.sampleRate > 0 ? acc.samples / analyser.context.sampleRate : 0,
        });
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
      setRunning(true);
      return;
    }

    if (mediaElement) {
      const meter = LoudnessMeter.fromMediaElement(mediaElement);
      if (!meter) {
        setMeterError('Could not tap this media element (WebAudio unavailable or already captured by another context).');
        return;
      }
      meterRef.current = meter;
      meter.start(pushReading);
      setRunning(true);
    }
  };

  const resetMeter = () => {
    meterRef.current?.reset();
    integratedRef.current = { sumSquares: 0, samples: 0, peakHoldDb: DB_FLOOR };
    setReading(null);
  };

  const integrated = reading?.integratedLufsEstimate ?? DB_FLOOR;
  const hasIntegrated = integrated > DB_FLOOR && (reading?.integratedSeconds ?? 0) > 0.5;
  const suggestion = suggestNormalizeGain({
    measuredLufs: manualLufs,
    peakDb: manualPeakDb,
    targetLufs,
  });

  const setDucking = (patch: Partial<DuckingParams>) => {
    setDuckingState((prev) => {
      const next = clampDuckingParams({ ...prev, ...patch });
      onDuckingChange?.(next);
      return next;
    });
  };

  const rmsDb = reading?.rmsDb ?? DB_FLOOR;
  const peakDb = reading?.peakDb ?? DB_FLOOR;
  const peakHoldDb = reading?.peakHoldDb ?? DB_FLOOR;

  return (
    <section className="card w-full max-w-md p-5" aria-label="Loudness panel">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-bold text-gray-900 dark:text-gray-100">Loudness · লাউডনেস</h2>
          <p className="mt-0.5 text-[12px] text-gray-500 dark:text-gray-400">RMS / peak meter, normalize, music ducking</p>
        </div>
        <span className="rounded-full bg-green-50 px-2.5 py-1 text-[11px] font-semibold text-green-700">
          {targetLufs} LUFS
        </span>
      </header>

      {/* Live meter */}
      <div className="mt-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[12px] font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            Live meter
          </h3>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={resetMeter}
              className="min-h-[32px] rounded-full bg-gray-100 dark:bg-[#181A1F] px-3 text-[11px] font-bold text-gray-600 dark:text-gray-300"
            >
              Reset
            </button>
            <button
              type="button"
              disabled={!hasSource}
              onClick={running ? stopMeter : startMeter}
              aria-pressed={running}
              className="min-h-[32px] rounded-full bg-[#FF8A50] px-3 text-[11px] font-extrabold text-[#20140D] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {running ? 'Stop meter' : 'Start meter'}
            </button>
          </div>
        </div>

        <div
          className="relative mt-2 h-5 overflow-hidden rounded-lg bg-gray-100 dark:bg-[#181A1F]"
          role="meter"
          aria-label="RMS level"
          aria-valuemin={METER_MIN_DB}
          aria-valuemax={METER_MAX_DB}
          aria-valuenow={Math.round(Math.max(METER_MIN_DB, rmsDb))}
          aria-valuetext={`RMS ${formatDb(rmsDb, 'dBFS')}, peak ${formatDb(peakDb, 'dBFS')}`}
        >
          <div
            className="h-full rounded-lg transition-[width] duration-75"
            style={{ width: `${meterPct(rmsDb)}%`, background: barColor(rmsDb) }}
          />
          {/* Peak marker */}
          <div
            aria-hidden="true"
            className="absolute top-0 h-full w-[3px] bg-gray-900 dark:bg-gray-100"
            style={{ left: `calc(${meterPct(peakDb)}% - 1px)` }}
          />
          {/* -1 dBTP ceiling tick */}
          <div
            aria-hidden="true"
            className="absolute top-0 h-full w-px bg-red-500"
            style={{ left: `${meterPct(TRUE_PEAK_CEILING_DBTP)}%` }}
          />
        </div>
        <div className="mt-1 flex justify-between text-[10px] font-medium tabular-nums text-gray-400">
          <span>-60</span><span>-40</span><span>-20</span><span>-9</span><span className="text-red-500">-1 dBTP</span><span>0</span>
        </div>

        <dl className="mt-2 grid grid-cols-4 gap-2 text-center">
          {[
            ['RMS', formatDb(rmsDb, 'dBFS')],
            ['Peak', formatDb(peakDb, 'dBFS')],
            ['Peak hold', formatDb(peakHoldDb, 'dBFS')],
            ['Integrated*', hasIntegrated ? formatDb(integrated, 'LUFS') : '-- LUFS'],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl border border-gray-200 dark:border-[#26282E] bg-white dark:bg-[#14161A] px-1 py-2">
              <dt className="text-[10px] font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">{label}</dt>
              <dd className={`mt-0.5 text-[12px] font-bold tabular-nums ${label !== 'Integrated*' && value !== '-inf dBFS' && parseFloat(value) >= TRUE_PEAK_CEILING_DBTP ? 'text-red-600' : 'text-gray-900 dark:text-gray-100'}`}>
                {value}
              </dd>
            </div>
          ))}
        </dl>
        {reading?.clipping && (
          <p role="alert" className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-700">
            Clipping: peak at/above 0 dBFS — lower the mix before export.
          </p>
        )}
        {!hasSource && (
          <p className="mt-2 text-[11px] leading-snug text-gray-500 dark:text-gray-400">
            No preview audio connected yet — pass a media element or analyser to enable the live
            meter. Normalize and ducking below work without it.
          </p>
        )}
        {meterError && (
          <p role="alert" className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-[11px] font-semibold text-red-700">
            {meterError}
          </p>
        )}
        <p className="mt-1.5 text-[10px] leading-snug text-gray-400">
          *Integrated is a live ungated estimate (no K-weighting); final export loudnorm does the
          real BS.1770 measurement.
        </p>
      </div>

      {/* Normalize */}
      <div className="mt-5 border-t border-gray-100 dark:border-[#26282E] pt-4">
        <h3 className="text-[12px] font-bold uppercase tracking-wide text-gray-500 dark:text-gray-400">
          Normalize to {targetLufs} LUFS
        </h3>
        <p className="mt-1.5 rounded-xl bg-gray-900 px-3.5 py-3 text-[11px] leading-relaxed text-gray-200">
          <span className="font-semibold text-white">Export loudness:</span> {LOUDNESS_TARGET_NOTE}
        </p>
        <div className="mt-3 space-y-3">
          <ParamSlider
            id="loudness-measured"
            label="Measured loudness"
            hint="Integrated loudness of the current mix."
            value={manualLufs}
            min={-40}
            max={-5}
            step={0.5}
            display={formatDb(manualLufs, 'LUFS')}
            onChange={setManualLufs}
          />
          <ParamSlider
            id="loudness-peak"
            label="Measured peak"
            hint="Highest peak; gain is capped so this never passes -1 dBTP."
            value={manualPeakDb}
            min={-20}
            max={0}
            step={0.5}
            display={formatDb(manualPeakDb, 'dBTP')}
            onChange={setManualPeakDb}
          />
        </div>
        {hasIntegrated && (
          <button
            type="button"
            onClick={() => {
              setManualLufs(Math.round(integrated * 2) / 2);
              if (peakHoldDb > DB_FLOOR) setManualPeakDb(Math.min(0, Math.round(peakHoldDb * 2) / 2));
            }}
            className="mt-2 min-h-[36px] rounded-full bg-gray-100 dark:bg-[#181A1F] px-3 text-[11px] font-bold text-gray-700 dark:text-gray-200"
          >
            Use meter values ({formatDb(integrated, 'LUFS')}, peak {formatDb(peakHoldDb, 'dBFS')})
          </button>
        )}
        <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-gray-200 dark:border-[#26282E] bg-gray-50 dark:bg-[#181A1F] px-3.5 py-3">
          <div>
            <p className="text-[13px] font-semibold text-gray-900 dark:text-gray-100">
              Suggested gain: {formatDb(suggestion.gainDb)}
            </p>
            <p className="mt-0.5 text-[11px] leading-snug text-gray-500 dark:text-gray-400">{suggestion.note}</p>
          </div>
          <button
            type="button"
            disabled={!onApplyNormalizeGain || Math.abs(suggestion.gainDb) < 0.05}
            onClick={() => {
              onApplyNormalizeGain?.(suggestion.gainDb);
              setAppliedGain(suggestion.gainDb);
            }}
            className="min-h-[40px] shrink-0 rounded-full bg-[#FF8A50] px-3 text-xs font-extrabold text-[#20140D] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Apply
          </button>
        </div>
        {appliedGain !== null && (
          <p role="status" className="mt-2 text-[12px] font-medium text-green-700">
            Applied {formatDb(appliedGain)} normalize gain.
          </p>
        )}
        <code className="mt-2 block overflow-x-auto rounded-lg bg-gray-100 dark:bg-[#181A1F] px-2.5 py-2 text-[11px] text-gray-700 dark:text-gray-300">
          {buildLoudnormFilter(targetLufs)}
        </code>
      </div>

      {/* Music ducking (sidechain) */}
      <div className="mt-5 border-t border-gray-100 dark:border-[#26282E] pt-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p id="loudness-ducking-label" className="text-[13px] font-semibold text-gray-900 dark:text-gray-100">
              Music ducking (sidechain)
            </p>
            <p className="mt-0.5 text-[11px] leading-snug text-gray-500 dark:text-gray-400">
              Voice is the sidechain key: when speech passes the threshold, the music bed drops
              by up to {ducking.maxReductionDb} dB, then returns in the gaps.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={ducking.enabled}
            aria-labelledby="loudness-ducking-label"
            onClick={() => setDucking({ enabled: !ducking.enabled })}
            className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${ducking.enabled ? 'bg-green-600' : 'bg-gray-300'}`}
          >
            <span
              aria-hidden="true"
              className={`absolute top-0.5 h-5 w-5 rounded-full bg-white dark:bg-[#14161A] shadow transition-all ${ducking.enabled ? 'left-[22px]' : 'left-0.5'}`}
            />
          </button>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Ducking presets">
          {Object.entries(DUCKING_PRESETS).map(([name, preset]) => (
            <button
              key={name}
              type="button"
              disabled={!ducking.enabled}
              onClick={() => setDucking({ ...preset, enabled: true })}
              className="min-h-[36px] rounded-full bg-gray-100 dark:bg-[#181A1F] px-3 text-xs font-bold capitalize text-gray-600 dark:text-gray-300 disabled:opacity-50"
            >
              {name}
            </button>
          ))}
        </div>

        <div className="mt-3 space-y-3">
          <ParamSlider
            id="ducking-threshold"
            label="Voice threshold"
            hint="Speech RMS above this starts ducking. Lower = ducks on quieter speech."
            value={ducking.thresholdDb}
            min={-50}
            max={-10}
            step={1}
            display={formatDb(ducking.thresholdDb, 'dBFS')}
            disabled={!ducking.enabled}
            onChange={(thresholdDb) => setDucking({ thresholdDb })}
          />
          <ParamSlider
            id="ducking-amount"
            label="Max reduction"
            hint="Most the music can drop under voice. 12 dB suits voice-over teaching."
            value={ducking.maxReductionDb}
            min={0}
            max={24}
            step={1}
            display={`-${ducking.maxReductionDb} dB`}
            disabled={!ducking.enabled}
            onChange={(maxReductionDb) => setDucking({ maxReductionDb })}
          />
          <ParamSlider
            id="ducking-ratio"
            label="Ratio"
            hint="How hard the sidechain pushes past the threshold (4:1 standard)."
            value={ducking.ratio}
            min={1}
            max={20}
            step={0.5}
            display={`${ducking.ratio}:1`}
            disabled={!ducking.enabled}
            onChange={(ratio) => setDucking({ ratio })}
          />
          <ParamSlider
            id="ducking-attack"
            label="Attack"
            hint="Music drop speed when speech starts. Fast, but not a click."
            value={ducking.attackMs}
            min={5}
            max={500}
            step={5}
            display={`${Math.round(ducking.attackMs)} ms`}
            disabled={!ducking.enabled}
            onChange={(attackMs) => setDucking({ attackMs })}
          />
          <ParamSlider
            id="ducking-release"
            label="Release"
            hint="Music return speed in speech gaps. Slower avoids pumping."
            value={ducking.releaseMs}
            min={50}
            max={2000}
            step={25}
            display={`${Math.round(ducking.releaseMs)} ms`}
            disabled={!ducking.enabled}
            onChange={(releaseMs) => setDucking({ releaseMs })}
          />
          <ParamSlider
            id="ducking-hold"
            label="Hold"
            hint="Keep music down briefly after speech stops, across short pauses."
            value={ducking.holdMs}
            min={0}
            max={1000}
            step={25}
            display={`${Math.round(ducking.holdMs)} ms`}
            disabled={!ducking.enabled}
            onChange={(holdMs) => setDucking({ holdMs })}
          />
        </div>

        <code className="mt-3 block overflow-x-auto rounded-lg bg-gray-100 dark:bg-[#181A1F] px-2.5 py-2 text-[11px] text-gray-700 dark:text-gray-300">
          {ducking.enabled ? buildSidechainCompressFilter(ducking) : 'ducking off'}
        </code>
      </div>
    </section>
  );
}
