import { useMemo, useState } from 'react';

/**
 * AudioRemix — fit a source track to a target (video) duration.
 *
 * Inputs: source duration, target duration, crossfade (ms), BPM / first-beat
 * offset and a segment size (bars or seconds). Output: a segment cut plan
 * (source in/out -> timeline in/out for every segment, joins overlapped by
 * the crossfade so the net length lands exactly on target), fit statistics,
 * a time-stretch alternative, and the beat-marker list for the target span.
 *
 * onAdd receives a plain-text summary of the whole plan.
 */
export interface AudioRemixProps {
  onAdd?: (t: string) => void;
}

type SegmentMode = 'bars' | 'seconds';

interface Segment {
  index: number;
  sourceIn: number; // seconds into the source (wrapped)
  sourceOut: number; // seconds, may exceed source length when it wraps
  wraps: boolean;
  timelineIn: number; // seconds on the output timeline
  timelineOut: number;
  duration: number; // playback length of this segment
  crossfadeInMs: number; // overlap with the previous segment
  isFinal: boolean;
}

interface BeatMarker {
  time: number;
  beat: number; // 1-based beat number
  bar: number; // 1-based bar number (4/4)
  beatInBar: number; // 1..4
  downbeat: boolean;
  custom: boolean;
}

const TARGET_PRESETS = [15, 30, 45, 60, 90, 120, 180];
const MAX_SEGMENTS = 200;
const MAX_BEATS = 1000;

function clamp(n: number, lo: number, hi: number): number {
  if (!Number.isFinite(n)) return lo;
  return Math.min(hi, Math.max(lo, n));
}

function fmt(sec: number): string {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const rest = s - m * 60;
  return `${m}:${rest.toFixed(2).padStart(5, '0')}`;
}

function fmtSigned(sec: number): string {
  return `${sec > 0 ? '+' : sec < 0 ? '-' : ''}${fmt(Math.abs(sec))}`;
}

export default function AudioRemix({ onAdd }: AudioRemixProps) {
  const [sourceDur, setSourceDur] = useState(184); // 3:04 track
  const [targetDur, setTargetDur] = useState(60); // 60s Short
  const [crossfadeMs, setCrossfadeMs] = useState(500);
  const [bpm, setBpm] = useState(120);
  const [beatOffset, setBeatOffset] = useState(0);
  const [mode, setMode] = useState<SegmentMode>('bars');
  const [barsPerSegment, setBarsPerSegment] = useState(4);
  const [secondsPerSegment, setSecondsPerSegment] = useState(10);
  const [snapToBeat, setSnapToBeat] = useState(true);
  const [customMarkers, setCustomMarkers] = useState<number[]>([]);
  const [customInput, setCustomInput] = useState('');
  const [cutMarkers, setCutMarkers] = useState<number[]>([]); // beat times flagged as cuts
  const [showAllBeats, setShowAllBeats] = useState(false);
  const [added, setAdded] = useState(false);

  const src = clamp(sourceDur, 0.1, 86400);
  const tgt = clamp(targetDur, 0.1, 86400);
  const xfadeSec = clamp(crossfadeMs, 0, 10000) / 1000;
  const safeBpm = clamp(bpm, 20, 300);
  const beatDur = 60 / safeBpm;
  const barDur = beatDur * 4;

  const rawSegmentDur = mode === 'bars' ? barsPerSegment * barDur : secondsPerSegment;
  // Snapping only matters for free-seconds mode; bars are already on the grid.
  const segmentDur = useMemo(() => {
    const base = clamp(rawSegmentDur, 0.1, 86400);
    if (!snapToBeat || mode === 'bars') return base;
    return Math.max(beatDur, Math.round(base / beatDur) * beatDur);
  }, [rawSegmentDur, snapToBeat, mode, beatDur]);

  // A crossfade longer than a segment can never resolve; cap it for the maths
  // and warn in the UI instead of producing a broken plan.
  const effectiveXfade = Math.min(xfadeSec, segmentDur * 0.9, tgt * 0.9);
  const xfadeCapped = effectiveXfade < xfadeSec - 1e-9;

  const plan = useMemo(() => {
    const segments: Segment[] = [];
    let net = 0; // net timeline length covered so far
    let sourcePos = 0;
    while (net < tgt - 1e-9 && segments.length < MAX_SEGMENTS) {
      const remaining = tgt - net;
      const isFirst = segments.length === 0;
      // A non-first segment overlaps the previous one by the crossfade, so
      // it must play crossfade-longer than the net length it contributes.
      const overlap = isFirst ? 0 : effectiveXfade;
      const contribution = Math.min(segmentDur - overlap, remaining);
      const duration = contribution + overlap;
      const timelineIn = net - overlap;
      const sourceIn = sourcePos % src;
      const sourceOut = sourceIn + duration;
      segments.push({
        index: segments.length + 1,
        sourceIn,
        sourceOut,
        wraps: sourceOut > src + 1e-9,
        timelineIn,
        timelineOut: timelineIn + duration,
        duration,
        crossfadeInMs: Math.round(overlap * 1000),
        isFinal: contribution >= remaining - 1e-9,
      });
      sourcePos += duration;
      net += contribution;
      if (contribution <= 1e-9) break;
    }
    return segments;
  }, [tgt, src, segmentDur, effectiveXfade]);

  const stats = useMemo(() => {
    const joins = Math.max(0, plan.length - 1);
    const grossPlayed = plan.reduce((a, s) => a + s.duration, 0);
    const netLength = grossPlayed - joins * effectiveXfade;
    const loops = tgt / src;
    const diff = tgt - src;
    const stretch = src / tgt; // playback rate that would fit without cuts
    const stretchPct = (stretch - 1) * 100;
    const kind = Math.abs(diff) < 0.05 ? 'exact' : diff < 0 ? 'trim' : 'loop';
    return { joins, grossPlayed, netLength, loops, diff, stretch, stretchPct, kind };
  }, [plan, effectiveXfade, tgt, src]);

  const beats = useMemo<BeatMarker[]>(() => {
    const out: BeatMarker[] = [];
    const offset = clamp(beatOffset, 0, 60);
    for (let i = 0; i < MAX_BEATS; i++) {
      const time = offset + i * beatDur;
      if (time > tgt + 1e-9) break;
      out.push({
        time,
        beat: i + 1,
        bar: Math.floor(i / 4) + 1,
        beatInBar: (i % 4) + 1,
        downbeat: i % 4 === 0,
        custom: false,
      });
    }
    for (const t of customMarkers) {
      if (t >= 0 && t <= tgt) {
        out.push({ time: t, beat: 0, bar: 0, beatInBar: 0, downbeat: false, custom: true });
      }
    }
    return out.sort((a, b) => a.time - b.time);
  }, [beatOffset, beatDur, tgt, customMarkers]);

  const visibleBeats = showAllBeats ? beats : beats.slice(0, 64);

  const summary = useMemo(() => {
    const lines = [
      `Audio remix: source ${fmt(src)} -> target ${fmt(tgt)} (${stats.kind}, ${fmtSigned(stats.diff)})`,
      `BPM ${safeBpm}, beat ${beatDur.toFixed(3)}s, bar ${barDur.toFixed(2)}s, segment ${segmentDur.toFixed(2)}s, crossfade ${Math.round(effectiveXfade * 1000)}ms`,
      `Segments ${plan.length}, joins ${stats.joins}, net ${fmt(stats.netLength)}, loops ${stats.loops.toFixed(2)}x, stretch alternative ${stats.stretch.toFixed(3)}x (${stats.stretchPct >= 0 ? '+' : ''}${stats.stretchPct.toFixed(1)}%)`,
      ...plan.map(
        (s) =>
          `#${s.index} source ${fmt(s.sourceIn)}-${fmt(s.sourceOut % src)}${s.wraps ? ' (wraps)' : ''} -> timeline ${fmt(s.timelineIn)}-${fmt(s.timelineOut)} (${s.duration.toFixed(2)}s${s.crossfadeInMs ? `, xfade-in ${s.crossfadeInMs}ms` : ''})`,
      ),
      `Beat markers (${beats.length}): ${beats.map((b) => fmt(b.time)).join(', ')}`,
      ...(cutMarkers.length
        ? [`Flagged cut beats: ${[...cutMarkers].sort((a, b) => a - b).map(fmt).join(', ')}`]
        : []),
    ];
    return lines.join('\n');
  }, [src, tgt, stats, safeBpm, beatDur, barDur, segmentDur, effectiveXfade, plan, beats, cutMarkers]);

  const numField = (
    label: string,
    value: number,
    set: (n: number) => void,
    step: number,
    min: number,
    max: number,
    suffix: string,
  ) => (
    <label className="block">
      <span className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-zinc-400">
        {label}
      </span>
      <span className="flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1.5 focus-within:border-violet-500">
        <input
          type="number"
          value={Number.isFinite(value) ? value : ''}
          step={step}
          min={min}
          max={max}
          onChange={(e) => set(e.target.value === '' ? 0 : Number(e.target.value))}
          className="w-full min-w-0 bg-transparent text-sm text-zinc-100 outline-none"
        />
        <span className="shrink-0 text-[11px] text-zinc-500">{suffix}</span>
      </span>
    </label>
  );

  const toggleCut = (time: number) =>
    setCutMarkers((prev) =>
      prev.some((t) => Math.abs(t - time) < 1e-6)
        ? prev.filter((t) => Math.abs(t - time) >= 1e-6)
        : [...prev, time],
    );

  const addCustom = () => {
    const t = Number(customInput);
    if (!Number.isFinite(t) || t < 0 || t > tgt) return;
    setCustomMarkers((prev) => [...prev, t].sort((a, b) => a - b));
    setCustomInput('');
  };

  return (
    <div className="w-full max-w-3xl space-y-4 rounded-xl border border-zinc-800 bg-zinc-950 p-4 text-zinc-100">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold">Audio Remix — Duration Fit</h3>
        <span
          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
            stats.kind === 'exact'
              ? 'bg-emerald-500/15 text-emerald-300'
              : stats.kind === 'trim'
                ? 'bg-amber-500/15 text-amber-300'
                : 'bg-violet-500/15 text-violet-300'
          }`}
        >
          {stats.kind === 'exact'
            ? 'Exact fit'
            : stats.kind === 'trim'
              ? `Trim ${fmt(Math.abs(stats.diff))}`
              : `Loop ${stats.loops.toFixed(2)}x`}
        </span>
      </div>

      {/* Durations */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {numField('Source duration', sourceDur, setSourceDur, 1, 0.1, 86400, 'sec')}
        {numField('Target duration', targetDur, setTargetDur, 1, 0.1, 86400, 'sec')}
        {numField('Crossfade', crossfadeMs, setCrossfadeMs, 50, 0, 10000, 'ms')}
        {numField('BPM', bpm, setBpm, 1, 20, 300, 'bpm')}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] text-zinc-500">Target presets:</span>
        {TARGET_PRESETS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setTargetDur(p)}
            className={`rounded-md px-2 py-1 text-[11px] ${
              tgt === p
                ? 'bg-violet-600 text-white'
                : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
            }`}
          >
            {p}s
          </button>
        ))}
        <span className="ml-auto text-[11px] text-zinc-500">
          {fmt(src)} source to {fmt(tgt)} target ({fmtSigned(stats.diff)})
        </span>
      </div>
      <input
        type="range"
        min={0}
        max={10000}
        step={50}
        value={clamp(crossfadeMs, 0, 10000)}
        onChange={(e) => setCrossfadeMs(Number(e.target.value))}
        className="w-full accent-violet-500"
        aria-label="Crossfade milliseconds"
      />
      {xfadeCapped && (
        <p className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-1.5 text-[11px] text-amber-300">
          Crossfade capped to {Math.round(effectiveXfade * 1000)}ms — it cannot exceed the
          segment or target length.
        </p>
      )}

      {/* Segment sizing */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <label className="block">
          <span className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-zinc-400">
            Segment size by
          </span>
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as SegmentMode)}
            className="w-full rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-sm text-zinc-100 outline-none focus:border-violet-500"
          >
            <option value="bars">Bars</option>
            <option value="seconds">Seconds</option>
          </select>
        </label>
        {mode === 'bars'
          ? numField('Bars / segment', barsPerSegment, setBarsPerSegment, 1, 1, 64, 'bars')
          : numField('Seconds / segment', secondsPerSegment, setSecondsPerSegment, 0.5, 0.1, 600, 'sec')}
        {numField('First beat offset', beatOffset, setBeatOffset, 0.05, 0, 60, 'sec')}
        <label className="flex items-end gap-2 pb-2 text-xs text-zinc-300">
          <input
            type="checkbox"
            checked={snapToBeat}
            onChange={(e) => setSnapToBeat(e.target.checked)}
            className="h-4 w-4 accent-violet-500"
          />
          Snap segments to beat
        </label>
      </div>

      {/* Fit stats */}
      <div className="grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
        {[
          ['Segment', `${segmentDur.toFixed(2)}s`],
          ['Segments / joins', `${plan.length} / ${stats.joins}`],
          ['Net length', fmt(stats.netLength)],
          ['Stretch instead', `${stats.stretch.toFixed(3)}x (${stats.stretchPct >= 0 ? '+' : ''}${stats.stretchPct.toFixed(1)}%)`],
          ['Beat / bar', `${beatDur.toFixed(3)}s / ${barDur.toFixed(2)}s`],
          ['Gross played', fmt(stats.grossPlayed)],
          ['Total crossfade', `${(stats.joins * effectiveXfade).toFixed(2)}s`],
          ['Beats in target', String(beats.filter((b) => !b.custom).length)],
        ].map(([k, v]) => (
          <div key={k} className="rounded-lg bg-zinc-900 px-2 py-2">
            <div className="text-[10px] uppercase tracking-wide text-zinc-500">{k}</div>
            <div className="truncate text-sm font-medium text-zinc-100">{v}</div>
          </div>
        ))}
      </div>
      {Math.abs(stats.stretchPct) > 12 && (
        <p className="text-[11px] text-zinc-500">
          Time-stretching alone would shift tempo by {Math.abs(stats.stretchPct).toFixed(1)}% —
          the cut plan below keeps the original tempo.
        </p>
      )}

      {/* Timeline strip */}
      <div>
        <div className="mb-1 text-[11px] font-medium uppercase tracking-wide text-zinc-400">
          Cut plan timeline
        </div>
        <div className="relative flex h-10 w-full overflow-hidden rounded-lg border border-zinc-800 bg-zinc-900">
          {plan.map((s) => (
            <div
              key={s.index}
              title={`#${s.index} source ${fmt(s.sourceIn)}-${fmt(s.sourceOut % src)}`}
              className={`flex items-center justify-center overflow-hidden border-r border-zinc-950 text-[10px] font-medium ${
                s.index % 2 ? 'bg-violet-600/70 text-white' : 'bg-zinc-700 text-zinc-200'
              }`}
              style={{ width: `${Math.max(0.5, ((s.duration - s.crossfadeInMs / 1000) / tgt) * 100)}%` }}
            >
              {s.index}
            </div>
          ))}
          {beats
            .filter((b) => b.downbeat)
            .map((b) => (
              <span
                key={`tick-${b.time}`}
                className="pointer-events-none absolute top-0 h-2 w-px bg-white/50"
                style={{ left: `${(b.time / tgt) * 100}%` }}
              />
            ))}
        </div>
        <div className="mt-1 flex justify-between text-[10px] text-zinc-500">
          <span>0:00.00</span>
          <span>downbeat ticks</span>
          <span>{fmt(tgt)}</span>
        </div>
      </div>

      {/* Segment table */}
      <div className="max-h-64 overflow-auto rounded-lg border border-zinc-800">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 bg-zinc-900 text-zinc-400">
            <tr>
              <th className="px-2 py-1.5 font-medium">#</th>
              <th className="px-2 py-1.5 font-medium">Source in–out</th>
              <th className="px-2 py-1.5 font-medium">Timeline in–out</th>
              <th className="px-2 py-1.5 font-medium">Length</th>
              <th className="px-2 py-1.5 font-medium">Xfade in</th>
            </tr>
          </thead>
          <tbody>
            {plan.map((s) => (
              <tr key={s.index} className="border-t border-zinc-800/70 text-zinc-200">
                <td className="px-2 py-1.5">{s.index}</td>
                <td className="px-2 py-1.5 tabular-nums">
                  {fmt(s.sourceIn)} – {fmt(s.sourceOut % src)}
                  {s.wraps && <span className="ml-1 text-violet-300">wraps</span>}
                </td>
                <td className="px-2 py-1.5 tabular-nums">
                  {fmt(s.timelineIn)} – {fmt(s.timelineOut)}
                </td>
                <td className="px-2 py-1.5 tabular-nums">{s.duration.toFixed(2)}s</td>
                <td className="px-2 py-1.5 tabular-nums">
                  {s.crossfadeInMs ? `${s.crossfadeInMs}ms` : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {plan.length >= MAX_SEGMENTS && (
        <p className="text-[11px] text-amber-300">
          Plan truncated at {MAX_SEGMENTS} segments — increase the segment size.
        </p>
      )}

      {/* Beat markers */}
      <div>
        <div className="mb-1 flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-medium uppercase tracking-wide text-zinc-400">
            Beat markers ({beats.length})
          </span>
          <span className="text-[11px] text-zinc-500">click a beat to flag it as a cut point</span>
          {beats.length > 64 && (
            <button
              type="button"
              onClick={() => setShowAllBeats((v) => !v)}
              className="ml-auto rounded-md bg-zinc-800 px-2 py-1 text-[11px] text-zinc-200 hover:bg-zinc-700"
            >
              {showAllBeats ? 'Show first 64' : `Show all ${beats.length}`}
            </button>
          )}
        </div>
        <div className="flex max-h-44 flex-wrap gap-1 overflow-auto rounded-lg border border-zinc-800 bg-zinc-900/60 p-2">
          {visibleBeats.map((b, i) => {
            const flagged = cutMarkers.some((t) => Math.abs(t - b.time) < 1e-6);
            return (
              <span key={`${b.time}-${i}`} className="inline-flex">
                <button
                  type="button"
                  onClick={() => toggleCut(b.time)}
                  title={
                    b.custom
                      ? 'Custom marker'
                      : `Beat ${b.beat}, bar ${b.bar}.${b.beatInBar}${b.downbeat ? ' (downbeat)' : ''}`
                  }
                  className={`rounded-md px-1.5 py-1 text-[11px] tabular-nums ${
                    flagged
                      ? 'bg-violet-600 text-white'
                      : b.custom
                        ? 'bg-amber-500/20 text-amber-200'
                        : b.downbeat
                          ? 'bg-zinc-700 font-semibold text-white'
                          : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                  }`}
                >
                  {fmt(b.time)}
                  {b.custom ? ' *' : b.downbeat ? ` b${b.bar}` : ''}
                </button>
                {b.custom && (
                  <button
                    type="button"
                    aria-label={`Remove custom marker at ${fmt(b.time)}`}
                    onClick={() =>
                      setCustomMarkers((prev) => prev.filter((t) => Math.abs(t - b.time) >= 1e-6))
                    }
                    className="rounded-r-md bg-amber-500/20 px-1 text-[11px] text-amber-200 hover:bg-amber-500/40"
                  >
                    x
                  </button>
                )}
              </span>
            );
          })}
          {beats.length === 0 && (
            <span className="text-xs text-zinc-500">No beats inside the target span.</span>
          )}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input
            type="number"
            step={0.01}
            min={0}
            max={tgt}
            value={customInput}
            onChange={(e) => setCustomInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addCustom()}
            placeholder="Custom marker (sec)"
            className="w-44 rounded-md border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-sm text-zinc-100 outline-none focus:border-violet-500"
          />
          <button
            type="button"
            onClick={addCustom}
            className="rounded-md bg-zinc-800 px-3 py-1.5 text-xs text-zinc-100 hover:bg-zinc-700"
          >
            Add marker
          </button>
          {cutMarkers.length > 0 && (
            <span className="text-[11px] text-zinc-400">
              Cut points: {[...cutMarkers].sort((a, b) => a - b).map(fmt).join(', ')}
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            onAdd?.(summary);
            setAdded(true);
            window.setTimeout(() => setAdded(false), 2000);
          }}
          className="rounded-md bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-500"
        >
          {added ? 'Plan added' : 'Add remix plan'}
        </button>
        <button
          type="button"
          onClick={() => {
            setSourceDur(184);
            setTargetDur(60);
            setCrossfadeMs(500);
            setBpm(120);
            setBeatOffset(0);
            setMode('bars');
            setBarsPerSegment(4);
            setSecondsPerSegment(10);
            setSnapToBeat(true);
            setCustomMarkers([]);
            setCutMarkers([]);
          }}
          className="rounded-md bg-zinc-800 px-4 py-2 text-sm text-zinc-200 hover:bg-zinc-700"
        >
          Reset
        </button>
      </div>
    </div>
  );
}
