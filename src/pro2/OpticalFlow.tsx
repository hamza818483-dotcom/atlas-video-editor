import { useEffect, useMemo, useRef, useState } from 'react';

type Method = 'blend' | 'flow' | 'nearest';

const METHODS: { id: Method; name: string; desc: string }[] = [
  {
    id: 'blend',
    name: 'Frame Blend',
    desc: 'Cross-dissolve between the two nearest source frames. Smooth, but moving edges ghost.',
  },
  {
    id: 'flow',
    name: 'Optical Flow (approx.)',
    desc: 'Simulated warp preview only. A browser tab cannot estimate real motion vectors.',
  },
  {
    id: 'nearest',
    name: 'Nearest Frame',
    desc: 'Duplicate the closest source frame. No ghosting, but motion steps and judders.',
  },
];

const SPEED_PRESETS = [0.1, 0.25, 0.5, 0.75, 1];
const SOURCE_FPS = [24, 25, 30, 60, 120];
const OUTPUT_FPS = [24, 30, 60];

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const fmt = (v: number, digits = 2) =>
  v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** One synthetic source frame: a ball travelling left to right past pillars. */
function FrameScene({ shift, label }: { shift: number; label: string }) {
  return (
    <div className="absolute inset-0 overflow-hidden bg-gradient-to-b from-sky-950 via-slate-900 to-zinc-950">
      {/* distant pillars, parallax-shifted less than the subject */}
      <div
        className="absolute inset-y-0 left-0 flex w-[130%] items-stretch gap-[9%]"
        style={{ transform: `translateX(${-shift * 5}%)` }}
        aria-hidden="true"
      >
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="w-[7%] shrink-0 bg-zinc-800/80" />
        ))}
      </div>
      {/* ground */}
      <div className="absolute inset-x-0 bottom-0 h-[22%] border-t border-zinc-700/70 bg-zinc-900/90" aria-hidden="true" />
      <div
        className="absolute bottom-[22%] h-px w-full bg-zinc-600/50"
        style={{ transform: `translateX(${-shift * 12}%)` }}
        aria-hidden="true"
      />
      {/* motion streak behind the subject */}
      <div
        className="absolute top-[38%] h-3 -translate-y-1/2 rounded-full bg-gradient-to-r from-transparent to-amber-400/50"
        style={{ left: `${8 + shift * 52}%`, width: '14%' }}
        aria-hidden="true"
      />
      {/* subject */}
      <div
        className="absolute top-[38%] h-12 w-12 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gradient-to-br from-amber-200 via-amber-400 to-orange-600 shadow-[0_10px_24px_rgba(0,0,0,0.55)]"
        style={{ left: `${22 + shift * 52}%` }}
        aria-hidden="true"
      />
      <span className="absolute left-2 top-2 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-zinc-200">
        {label}
      </span>
    </div>
  );
}

export default function OpticalFlow({ onAdd }: { onAdd?: (t: string) => void }) {
  const [speed, setSpeed] = useState(0.25);
  const [method, setMethod] = useState<Method>('blend');
  const [sourceFps, setSourceFps] = useState(30);
  const [outputFps, setOutputFps] = useState(30);
  const [duration, setDuration] = useState(4); // source clip length, seconds
  const [phase, setPhase] = useState(0.35); // 0 = frame N, 1 = frame N+1
  const [playing, setPlaying] = useState(
    () =>
      typeof window === 'undefined' ||
      !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
  );
  const [applied, setApplied] = useState('');

  const phaseRef = useRef(phase);
  const directionRef = useRef(1);

  // Blend-preview animation: ping-pong the phase between the two frames.
  // The loop rate scales with speed so slower settings visibly crossfade
  // more slowly; the opacity weights themselves are exact.
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const rate = Math.max(0.08, speed * 0.8); // frame-to-frame cycles per second
      let next = phaseRef.current + directionRef.current * rate * dt;
      if (next >= 1) {
        next = 1;
        directionRef.current = -1;
      } else if (next <= 0) {
        next = 0;
        directionRef.current = 1;
      }
      phaseRef.current = next;
      setPhase(next);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed]);

  const scrub = (value: number) => {
    setPlaying(false);
    phaseRef.current = value;
    setPhase(value);
  };

  const calc = useMemo(() => {
    const outputDuration = duration / speed;
    const sourceFrames = Math.round(duration * sourceFps);
    const outputFrames = Math.round(outputDuration * outputFps);
    // Source frames advanced for each output frame.
    const step = (speed * sourceFps) / outputFps;
    // Genuinely new source frames arriving per output second.
    const uniqueFps = sourceFps * speed;
    const synthesized = Math.max(0, outputFrames - sourceFrames);
    const synthesizedShare = outputFrames > 0 ? synthesized / outputFrames : 0;
    const coverage = outputFps > 0 ? uniqueFps / outputFps : 0;
    const risk =
      method === 'nearest'
        ? coverage >= 0.9
          ? { label: 'Low judder', tone: 'text-emerald-300' }
          : coverage >= 0.5
            ? { label: 'Visible judder', tone: 'text-amber-300' }
            : { label: 'Heavy judder / stepping', tone: 'text-red-300' }
        : coverage >= 0.9
          ? { label: 'Low ghosting', tone: 'text-emerald-300' }
          : coverage >= 0.5
            ? { label: 'Moderate ghosting', tone: 'text-amber-300' }
            : { label: 'High ghosting risk', tone: 'text-red-300' };
    // First output frames mapped back onto the source timeline.
    const samples = Array.from({ length: 8 }, (_, i) => {
      const pos = i * step;
      const frame = Math.floor(pos);
      const frac = pos - frame;
      return { i, pos, frame, frac };
    });
    return {
      outputDuration,
      sourceFrames,
      outputFrames,
      step,
      uniqueFps,
      synthesized,
      synthesizedShare,
      risk,
      samples,
    };
  }, [duration, speed, sourceFps, outputFps, method]);

  const methodName = METHODS.find((m) => m.id === method)?.name ?? method;
  const label = `Slow-Mo ${fmt(speed)}x ${methodName} ${sourceFps} to ${outputFps}fps`;

  const apply = () => {
    onAdd?.(label);
    setApplied(label);
  };

  const reset = () => {
    setSpeed(0.25);
    setMethod('blend');
    setSourceFps(30);
    setOutputFps(30);
    setDuration(4);
    setApplied('');
    scrub(0.35);
  };

  // Opacity weights for the two preview frames, per method.
  const weights =
    method === 'nearest'
      ? phase < 0.5
        ? { a: 1, b: 0 }
        : { a: 0, b: 1 }
      : { a: 1 - phase, b: phase };

  const selectClass =
    'w-full rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-sm text-zinc-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400';
  const statClass = 'rounded-lg border border-zinc-800 bg-zinc-900/70 px-2.5 py-2';

  return (
    <section
      className="flex w-full flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-950 p-4 text-zinc-100"
      aria-label="Optical flow slow motion"
    >
      <header className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold tracking-tight">Optical Flow / Frame Blend</h2>
          <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">
            Slow motion from 0.10x to 1.00x, with the frame sampling worked out before you apply it.
          </p>
        </div>
        <button
          type="button"
          onClick={reset}
          className="shrink-0 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-semibold text-zinc-300 transition hover:border-zinc-500 hover:text-zinc-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
        >
          Reset
        </button>
      </header>

      {/* Blend preview: two frames crossfading by exact opacity weights */}
      <div>
        <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-zinc-800 bg-black">
          {method === 'flow' ? (
            <>
              <div className="absolute inset-0" style={{ opacity: 0.28 * weights.a }}>
                <FrameScene shift={0} label="Frame N" />
              </div>
              <div className="absolute inset-0" style={{ opacity: 0.28 * weights.b }}>
                <FrameScene shift={1} label="Frame N+1" />
              </div>
              <div className="absolute inset-0" style={{ opacity: 0.92 }}>
                <FrameScene shift={phase} label="Warped (simulated)" />
              </div>
            </>
          ) : (
            <>
              <div className="absolute inset-0" style={{ opacity: weights.a }}>
                <FrameScene shift={0} label="Frame N" />
              </div>
              <div className="absolute inset-0" style={{ opacity: weights.b }}>
                <FrameScene shift={1} label="Frame N+1" />
              </div>
            </>
          )}
          <div className="absolute bottom-2 right-2 rounded bg-black/70 px-2 py-1 text-[11px] font-semibold tabular-nums text-zinc-100">
            N {Math.round(weights.a * 100)}% / N+1 {Math.round(weights.b * 100)}%
          </div>
        </div>

        <div className="mt-2 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            aria-pressed={playing}
            className="shrink-0 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-200 transition hover:border-zinc-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            {playing ? 'Pause preview' : 'Play preview'}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={phase}
            onChange={(e) => scrub(clamp01(Number(e.target.value)))}
            aria-label="Blend phase between frame N and frame N plus 1"
            className="w-full accent-amber-400"
          />
          <span className="w-14 shrink-0 text-right text-xs tabular-nums text-zinc-400">
            t = {fmt(phase)}
          </span>
        </div>
        <p className="mt-1 text-[11px] leading-relaxed text-zinc-500">
          {method === 'blend' &&
            'Frame blend: output = (1 - t) x frame N + t x frame N+1. Both positions stay visible at once, which is the ghosting you see mid-blend.'}
          {method === 'flow' &&
            'Simulated warp: the subject is drawn at the in-between position. This shows the intent of optical flow, not a real motion-vector result.'}
          {method === 'nearest' &&
            'Nearest frame: only one source frame is shown at a time, so the subject jumps instead of gliding.'}
        </p>
      </div>

      {/* Speed */}
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <label htmlFor="optical-flow-speed" className="text-xs font-semibold text-zinc-300">
            Speed
          </label>
          <span className="text-sm font-bold tabular-nums text-amber-300">
            {fmt(speed)}x
            <span className="ml-2 text-xs font-medium text-zinc-400">
              {speed >= 1 ? 'normal speed' : `${fmt(1 / speed, 1)}x longer`}
            </span>
          </span>
        </div>
        <input
          id="optical-flow-speed"
          type="range"
          min={0.1}
          max={1}
          step={0.05}
          value={speed}
          onChange={(e) => setSpeed(Number(e.target.value))}
          className="mt-1 w-full accent-amber-400"
        />
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {SPEED_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setSpeed(preset)}
              aria-pressed={speed === preset}
              className={`rounded-full border px-2.5 py-1 text-xs font-semibold tabular-nums transition focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                speed === preset
                  ? 'border-amber-400 bg-amber-400/15 text-amber-200'
                  : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-500'
              }`}
            >
              {fmt(preset)}x
            </button>
          ))}
        </div>
      </div>

      {/* Method */}
      <fieldset>
        <legend className="text-xs font-semibold text-zinc-300">Interpolation method</legend>
        <div className="mt-1.5 grid gap-1.5 sm:grid-cols-3">
          {METHODS.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMethod(m.id)}
              aria-pressed={method === m.id}
              className={`rounded-xl border px-2.5 py-2 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                method === m.id
                  ? 'border-amber-400 bg-amber-400/10'
                  : 'border-zinc-800 bg-zinc-900/70 hover:border-zinc-600'
              }`}
            >
              <span className="block text-xs font-bold text-zinc-100">{m.name}</span>
              <span className="mt-0.5 block text-[11px] leading-relaxed text-zinc-400">{m.desc}</span>
            </button>
          ))}
        </div>
      </fieldset>

      {/* Frame-rate and duration inputs */}
      <div className="grid grid-cols-3 gap-2">
        <div>
          <label htmlFor="optical-flow-source-fps" className="mb-1 block text-xs font-semibold text-zinc-300">
            Source fps
          </label>
          <select
            id="optical-flow-source-fps"
            value={sourceFps}
            onChange={(e) => setSourceFps(Number(e.target.value))}
            className={selectClass}
          >
            {SOURCE_FPS.map((fps) => (
              <option key={fps} value={fps}>
                {fps} fps
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="optical-flow-output-fps" className="mb-1 block text-xs font-semibold text-zinc-300">
            Output fps
          </label>
          <select
            id="optical-flow-output-fps"
            value={outputFps}
            onChange={(e) => setOutputFps(Number(e.target.value))}
            className={selectClass}
          >
            {OUTPUT_FPS.map((fps) => (
              <option key={fps} value={fps}>
                {fps} fps
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="optical-flow-duration" className="mb-1 block text-xs font-semibold text-zinc-300">
            Clip length
          </label>
          <select
            id="optical-flow-duration"
            value={duration}
            onChange={(e) => setDuration(Number(e.target.value))}
            className={selectClass}
          >
            {[2, 4, 6, 10, 15, 30].map((s) => (
              <option key={s} value={s}>
                {s} s
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Frame sampling calculation */}
      <div>
        <h3 className="text-xs font-semibold text-zinc-300">Frame sampling</h3>
        <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          <div className={statClass}>
            <span className="block text-[10px] font-semibold uppercase tracking-wide text-zinc-500">Output length</span>
            <span className="text-sm font-bold tabular-nums">{fmt(calc.outputDuration, 1)} s</span>
            <span className="block text-[11px] tabular-nums text-zinc-500">from {duration} s source</span>
          </div>
          <div className={statClass}>
            <span className="block text-[10px] font-semibold uppercase tracking-wide text-zinc-500">Frames</span>
            <span className="text-sm font-bold tabular-nums">
              {calc.sourceFrames} to {calc.outputFrames}
            </span>
            <span className="block text-[11px] tabular-nums text-zinc-500">
              {calc.synthesized} to synthesize ({Math.round(calc.synthesizedShare * 100)}%)
            </span>
          </div>
          <div className={statClass}>
            <span className="block text-[10px] font-semibold uppercase tracking-wide text-zinc-500">Source step</span>
            <span className="text-sm font-bold tabular-nums">{fmt(calc.step, 3)}</span>
            <span className="block text-[11px] text-zinc-500">source frames per output frame</span>
          </div>
          <div className={statClass}>
            <span className="block text-[10px] font-semibold uppercase tracking-wide text-zinc-500">Real motion</span>
            <span className="text-sm font-bold tabular-nums">{fmt(calc.uniqueFps, 1)} fps</span>
            <span className={`block text-[11px] font-semibold ${calc.risk.tone}`}>{calc.risk.label}</span>
          </div>
        </div>

        <div className="mt-2 overflow-x-auto rounded-lg border border-zinc-800">
          <table className="w-full min-w-[420px] text-left text-[11px] tabular-nums">
            <thead>
              <tr className="bg-zinc-900 text-zinc-400">
                <th scope="col" className="px-2 py-1.5 font-semibold">Output frame</th>
                <th scope="col" className="px-2 py-1.5 font-semibold">Source position</th>
                <th scope="col" className="px-2 py-1.5 font-semibold">Between</th>
                <th scope="col" className="px-2 py-1.5 font-semibold">Blend weights</th>
              </tr>
            </thead>
            <tbody>
              {calc.samples.map((s) => (
                <tr key={s.i} className="border-t border-zinc-800/80 text-zinc-300">
                  <td className="px-2 py-1">{s.i}</td>
                  <td className="px-2 py-1">{fmt(s.pos, 3)}</td>
                  <td className="px-2 py-1">
                    {s.frame} and {s.frame + 1}
                  </td>
                  <td className="px-2 py-1">
                    {method === 'nearest'
                      ? s.frac < 0.5
                        ? `frame ${s.frame} only`
                        : `frame ${s.frame + 1} only`
                      : `${Math.round((1 - s.frac) * 100)}% / ${Math.round(s.frac * 100)}%`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-500">
          Step = speed x source fps / output fps = {fmt(speed)} x {sourceFps} / {outputFps} ={' '}
          {fmt(calc.step, 3)}. Only {fmt(calc.uniqueFps, 1)} genuinely new frames arrive each output
          second; the rest of the {outputFps} fps output has to be blended, duplicated, or invented.
          {sourceFps < 60 && speed <= 0.25
            ? ' Shooting at 60 or 120 fps would give real frames instead of synthesized ones at this speed.'
            : ''}
        </p>
      </div>

      {/* Honest browser limit */}
      <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2.5">
        <h3 className="text-xs font-bold text-amber-200">Browser limit, honestly</h3>
        <p className="mt-1 text-[11px] leading-relaxed text-amber-100/80">
          A browser tab has no true optical-flow engine: it cannot estimate motion vectors, warp
          pixels along them, or fill in areas hidden behind a moving subject the way Premiere
          Optical Flow or Twixtor do. What runs here is frame blending (a cross-dissolve) or frame
          duplication, so fast pans, crossing limbs, water, and transparent objects will ghost or
          step. Applying this panel adds the slow-mo setting to the timeline; it does not create new
          motion data. For real optical flow, render the clip with a native or server tool first
          (for example FFmpeg minterpolate, OpenCV, or an ML frame-interpolation model) and import
          the result.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={apply}
          className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-bold text-zinc-950 transition hover:bg-amber-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-200"
        >
          Apply slow-mo
        </button>
        <span className="text-xs tabular-nums text-zinc-400" aria-live="polite">
          {applied ? `Added: ${applied}` : label}
        </span>
      </div>
    </section>
  );
}
