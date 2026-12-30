import { useEffect, useRef, useState } from 'react';

interface ExpressionsProps {
  onAdd?: (t: string) => void;
}

type Group = 'Wiggle' | 'Loop' | 'Time' | 'Inertia';
type PreviewKind =
  | 'wiggle-pos'
  | 'wiggle-rot'
  | 'wiggle-scale'
  | 'loop-cycle'
  | 'loop-pingpong'
  | 'loop-offset'
  | 'time-spin'
  | 'time-pulse'
  | 'inertia';

interface Preset {
  id: string;
  name: string;
  group: Group;
  applyTo: string;
  desc: string;
  kind: PreviewKind;
  /** Whether the slider value appears in the generated code. */
  freqInCode: boolean;
  ampInCode: boolean;
  note?: string;
  build: (freq: number, amp: number) => string;
  summary?: (freq: number, amp: number) => string;
}

/** Trim trailing zeros: 2.50 -> "2.5", 25.00 -> "25". */
function fmt(n: number): string {
  return String(Number(n.toFixed(2)));
}

const PRESETS: Preset[] = [
  {
    id: 'wiggle-position',
    name: 'Wiggle Position',
    group: 'Wiggle',
    applyTo: 'Position',
    desc: 'Organic handheld drift on both axes',
    kind: 'wiggle-pos',
    freqInCode: true,
    ampInCode: true,
    build: (f, a) => `wiggle(${fmt(f)}, ${fmt(a)})`,
  },
  {
    id: 'wiggle-rotation',
    name: 'Wiggle Rotation',
    group: 'Wiggle',
    applyTo: 'Rotation',
    desc: 'Loose wobble, amplitude scaled to degrees',
    kind: 'wiggle-rot',
    freqInCode: true,
    ampInCode: true,
    build: (f, a) => `wiggle(${fmt(f)}, ${fmt(a / 2)})`,
  },
  {
    id: 'wiggle-scale',
    name: 'Wiggle Scale',
    group: 'Wiggle',
    applyTo: 'Scale',
    desc: 'Breathing scale, kept uniform on x and y',
    kind: 'wiggle-scale',
    freqInCode: true,
    ampInCode: true,
    build: (f, a) =>
      `s = wiggle(${fmt(f)}, ${fmt(a / 5)});\n[s[0], s[0]]`,
  },
  {
    id: 'loop-cycle',
    name: 'Loop Out Cycle',
    group: 'Loop',
    applyTo: 'Any keyframed property',
    desc: 'Repeats your keyframes forever',
    kind: 'loop-cycle',
    freqInCode: false,
    ampInCode: false,
    note: 'loopOut reads your keyframes, so the sliders only shape this preview.',
    build: () => 'loopOut("cycle")',
  },
  {
    id: 'loop-pingpong',
    name: 'Loop Out Pingpong',
    group: 'Loop',
    applyTo: 'Any keyframed property',
    desc: 'Plays keyframes forward, then in reverse',
    kind: 'loop-pingpong',
    freqInCode: false,
    ampInCode: false,
    note: 'loopOut reads your keyframes, so the sliders only shape this preview.',
    build: () => 'loopOut("pingpong")',
  },
  {
    id: 'loop-offset',
    name: 'Loop Out Offset',
    group: 'Loop',
    applyTo: 'Any keyframed property',
    desc: 'Each repeat continues from where the last ended',
    kind: 'loop-offset',
    freqInCode: false,
    ampInCode: false,
    note: 'loopOut reads your keyframes, so the sliders only shape this preview. Preview wraps to stay in frame.',
    build: () => 'loopOut("offset")',
  },
  {
    id: 'time-spin',
    name: 'Time Spin',
    group: 'Time',
    applyTo: 'Rotation',
    desc: 'Constant spin, degrees per second from amplitude',
    kind: 'time-spin',
    freqInCode: false,
    ampInCode: true,
    note: 'Spin speed comes from amplitude. Frequency is not used by this expression.',
    build: (_f, a) => `time * ${fmt(Math.round(a * 3.6))}`,
  },
  {
    id: 'time-pulse',
    name: 'Time Pulse',
    group: 'Time',
    applyTo: 'Scale',
    desc: 'Sine pulse locked to comp time',
    kind: 'time-pulse',
    freqInCode: true,
    ampInCode: true,
    build: (f, a) =>
      `s = 100 + Math.sin(time * ${fmt(f)} * 2 * Math.PI) * ${fmt(a / 2.5)};\n[s, s]`,
  },
  {
    id: 'inertia-overshoot',
    name: 'Inertia Overshoot',
    group: 'Inertia',
    applyTo: 'Position / Scale / Rotation',
    desc: 'Elastic settle after the last keyframe',
    kind: 'inertia',
    freqInCode: true,
    ampInCode: true,
    note: 'Needs at least one keyframe. Amplitude is scaled into the classic 0.05 range.',
    build: (f, a) =>
      [
        `amp = ${fmt(a / 500)};`,
        `freq = ${fmt(f)};`,
        'decay = 5.0;',
        'n = 0;',
        'if (numKeys > 0) {',
        '  n = nearestKey(time).index;',
        '  if (key(n).time > time) n--;',
        '}',
        'if (n == 0) {',
        '  value;',
        '} else {',
        '  t = time - key(n).time;',
        '  v = velocityAtTime(key(n).time - thisComp.frameDuration / 10);',
        '  value + v * amp * Math.sin(freq * t * 2 * Math.PI) / Math.exp(decay * t);',
        '}',
      ].join('\n'),
    summary: (f, a) => `inertia amp=${fmt(a / 500)} freq=${fmt(f)} decay=5`,
  },
];

const GROUPS: Group[] = ['Wiggle', 'Loop', 'Time', 'Inertia'];
const DEFAULT_FREQ = 2;
const DEFAULT_AMP = 25;

/** Smooth pseudo-noise in [-1, 1], approximating AE wiggle. */
function noise(t: number, freq: number, seed: number): number {
  const w = t * freq * Math.PI * 2;
  return (
    Math.sin(w + seed) * 0.55 +
    Math.sin(w * 1.73 + seed * 2.1) * 0.3 +
    Math.sin(w * 2.91 + seed * 4.3) * 0.15
  );
}

function easeInOut(p: number): number {
  return p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
}

interface Transform {
  x: number;
  y: number;
  rot: number;
  scale: number;
}

function previewTransform(
  kind: PreviewKind,
  t: number,
  freq: number,
  amp: number,
): Transform {
  const base: Transform = { x: 0, y: 0, rot: 0, scale: 1 };
  switch (kind) {
    case 'wiggle-pos':
      return { ...base, x: noise(t, freq, 0) * amp, y: noise(t, freq, 7.3) * amp * 0.7 };
    case 'wiggle-rot':
      return { ...base, rot: noise(t, freq, 3.1) * (amp / 2) };
    case 'wiggle-scale':
      return { ...base, scale: 1 + noise(t, freq, 5.7) * (amp / 500) };
    case 'loop-cycle':
    case 'loop-pingpong':
    case 'loop-offset': {
      const period = Math.max(0.4, 4 / Math.max(freq, 0.1));
      const cycles = t / period;
      const phase = cycles % 1;
      if (kind === 'loop-cycle') {
        return { ...base, x: -amp + easeInOut(phase) * amp * 2 };
      }
      if (kind === 'loop-pingpong') {
        const tri = phase < 0.5 ? phase * 2 : 2 - phase * 2;
        return { ...base, x: -amp + easeInOut(tri) * amp * 2 };
      }
      const travelled = Math.floor(cycles) * amp * 2 + easeInOut(phase) * amp * 2;
      const span = Math.max(amp * 4, 1);
      return { ...base, x: (travelled % span) - amp * 2 };
    }
    case 'time-spin':
      return { ...base, rot: (t * amp * 3.6) % 360 };
    case 'time-pulse':
      return { ...base, scale: 1 + Math.sin(t * freq * 2 * Math.PI) * (amp / 250) };
    case 'inertia': {
      const cycleDur = 2.6;
      const local = t % cycleDur;
      const start = -amp * 1.4;
      const target = amp * 0.6;
      if (local < 0.3) return { ...base, x: start };
      const tt = local - 0.3;
      const settle =
        target - (target - start) * Math.exp(-3.2 * tt) * Math.cos(2 * Math.PI * freq * tt);
      return { ...base, x: settle };
    }
    default:
      return base;
  }
}

export default function Expressions({ onAdd }: ExpressionsProps) {
  const [selectedId, setSelectedId] = useState<string>(PRESETS[0].id);
  const [freq, setFreq] = useState<number>(DEFAULT_FREQ);
  const [amp, setAmp] = useState<number>(DEFAULT_AMP);
  const [playing, setPlaying] = useState<boolean>(
    () =>
      typeof window === 'undefined' ||
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const [status, setStatus] = useState<string>('');

  const boxRef = useRef<HTMLDivElement | null>(null);
  const timeRef = useRef<HTMLSpanElement | null>(null);
  const paramsRef = useRef({ kind: PRESETS[0].kind, freq: DEFAULT_FREQ, amp: DEFAULT_AMP });
  const playingRef = useRef(playing);
  const elapsedRef = useRef(0);
  const statusTimer = useRef<number | undefined>(undefined);

  const selected = PRESETS.find((p) => p.id === selectedId) ?? PRESETS[0];
  const code = selected.build(freq, amp);

  useEffect(() => {
    paramsRef.current = { kind: selected.kind, freq, amp };
  }, [selected.kind, freq, amp]);

  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let lastShown = -1;
    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      if (playingRef.current) elapsedRef.current += dt;
      const t = elapsedRef.current;
      const { kind, freq: f, amp: a } = paramsRef.current;
      const tr = previewTransform(kind, t, f, a);
      if (boxRef.current) {
        boxRef.current.style.transform =
          `translate(-50%, -50%) translate(${tr.x.toFixed(1)}px, ${tr.y.toFixed(1)}px) ` +
          `rotate(${tr.rot.toFixed(1)}deg) scale(${tr.scale.toFixed(3)})`;
      }
      const shown = Math.floor(t * 10);
      if (timeRef.current && shown !== lastShown) {
        lastShown = shown;
        timeRef.current.textContent = `time = ${t.toFixed(1)}s`;
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => () => window.clearTimeout(statusTimer.current), []);

  const flashStatus = (msg: string) => {
    setStatus(msg);
    window.clearTimeout(statusTimer.current);
    statusTimer.current = window.setTimeout(() => setStatus(''), 2600);
  };

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      flashStatus(`Copied ${selected.name} expression`);
      return;
    } catch {
      // Fall through to the textarea route (clipboard API needs a secure context).
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = code;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      flashStatus(
        ok ? `Copied ${selected.name} expression` : 'Copy failed — select the code and copy manually',
      );
    } catch {
      flashStatus('Copy failed — select the code and copy manually');
    }
  };

  const addToTimeline = () => {
    const summary = selected.summary ? selected.summary(freq, amp) : code.split('\n')[0];
    const label = `Expression: ${selected.name} · ${summary}`;
    onAdd?.(label);
    flashStatus(`Added to timeline: ${label}`);
  };

  const resetAll = () => {
    setFreq(DEFAULT_FREQ);
    setAmp(DEFAULT_AMP);
    setSelectedId(PRESETS[0].id);
    elapsedRef.current = 0;
    setStatus('');
  };

  const sliderRow = (
    id: string,
    label: string,
    value: number,
    min: number,
    max: number,
    step: number,
    unit: string,
    inCode: boolean,
    onChange: (v: number) => void,
  ) => (
    <div className="flex items-center gap-2.5">
      <label
        htmlFor={id}
        className="w-[92px] shrink-0 text-[11px] font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400"
      >
        {label}
        {!inCode && (
          <span className="mt-0.5 block text-[10px] font-medium normal-case tracking-normal text-gray-400 dark:text-gray-500">
            preview only
          </span>
        )}
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={label}
        className="min-w-0 flex-1 cursor-pointer"
      />
      <span className="w-16 shrink-0 rounded-md bg-gray-100 px-1.5 py-0.5 text-right font-mono text-[11px] font-bold tabular-nums text-gray-700 dark:bg-[#26282E] dark:text-gray-200">
        {fmt(value)}
        {unit}
      </span>
    </div>
  );

  return (
    <section className="card flex w-full flex-col gap-3 p-4" aria-label="Expressions">
      <header className="flex items-center justify-between gap-3">
        <div className="flex items-baseline gap-2">
          <h2 className="text-sm font-bold tracking-tight text-gray-900 dark:text-gray-100">
            Expressions
          </h2>
          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-gray-500 dark:bg-[#26282E] dark:text-gray-400">
            {PRESETS.length}
          </span>
          <span className="hidden text-[11px] font-medium text-gray-400 dark:text-gray-500 sm:inline">
            After Effects
          </span>
        </div>
        <button
          type="button"
          onClick={resetAll}
          className="shrink-0 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-gray-600 transition hover:border-gray-300 hover:text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] dark:border-[#26282E] dark:bg-[#181A1F] dark:text-gray-300 dark:hover:border-[#333b47] dark:hover:text-gray-100"
        >
          Reset
        </button>
      </header>

      {/* Live preview */}
      <div
        className="relative h-44 overflow-hidden rounded-xl bg-[#101114] ring-1 ring-black/10 dark:ring-white/10"
        role="img"
        aria-label={`Live preview of ${selected.name} at frequency ${fmt(freq)} hertz, amplitude ${fmt(amp)}`}
        style={{
          backgroundImage:
            'linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }}
      >
        <div className="absolute left-1/2 top-0 h-full w-px bg-white/10" aria-hidden="true" />
        <div className="absolute left-0 top-1/2 h-px w-full bg-white/10" aria-hidden="true" />
        <div
          ref={boxRef}
          className="absolute left-1/2 top-1/2 flex h-16 w-16 items-center justify-center rounded-lg bg-gradient-to-br from-[#FF8A50] to-[#E85D1F] shadow-lg shadow-black/40 will-change-transform"
          style={{ transform: 'translate(-50%, -50%)' }}
          aria-hidden="true"
        >
          <span className="text-[10px] font-black tracking-[0.18em] text-white">ATLAS</span>
        </div>
        <span className="absolute left-2.5 top-2.5 rounded-md bg-black/55 px-2 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
          {selected.name}
          <span className="ml-1.5 font-normal text-white/60">{selected.applyTo}</span>
        </span>
        <span
          ref={timeRef}
          className="absolute bottom-2.5 right-2.5 rounded-md bg-black/55 px-2 py-1 font-mono text-[11px] font-semibold tabular-nums text-white/85 backdrop-blur-sm"
          aria-hidden="true"
        >
          time = 0.0s
        </span>
        <div className="absolute bottom-2.5 left-2.5 flex gap-1.5">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            aria-label={playing ? 'Pause preview' : 'Play preview'}
            aria-pressed={playing}
            className="flex h-7 w-7 items-center justify-center rounded-md bg-black/55 text-white backdrop-blur-sm transition hover:bg-black/75 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50]"
          >
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true">
              {playing ? (
                <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />
              ) : (
                <path d="M8 5v14l11-7z" />
              )}
            </svg>
          </button>
          <button
            type="button"
            onClick={() => {
              elapsedRef.current = 0;
            }}
            aria-label="Restart preview"
            className="flex h-7 w-7 items-center justify-center rounded-md bg-black/55 text-white backdrop-blur-sm transition hover:bg-black/75 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50]"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-3.5 w-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              aria-hidden="true"
            >
              <path d="M4 5v6h6M4.5 11a8 8 0 1 1-1 6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
      </div>

      {/* Frequency / amplitude */}
      <div className="flex flex-col gap-2 rounded-xl border border-gray-200 bg-white p-3 dark:border-[#26282E] dark:bg-[#181A1F]">
        {sliderRow('expr-freq', 'Frequency', freq, 0.1, 8, 0.1, ' Hz', selected.freqInCode, setFreq)}
        {sliderRow('expr-amp', 'Amplitude', amp, 0, 60, 1, ' px', selected.ampInCode, setAmp)}
        {selected.note && (
          <p className="text-[11px] leading-snug text-gray-400 dark:text-gray-500">{selected.note}</p>
        )}
      </div>

      {/* Presets */}
      <div className="flex max-h-[420px] flex-col gap-4 overflow-y-auto pr-1">
        {GROUPS.map((group) => (
          <div key={group}>
            <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-500">
              {group}
            </h3>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {PRESETS.filter((p) => p.group === group).map((preset) => {
                const active = preset.id === selectedId;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setSelectedId(preset.id)}
                    aria-pressed={active}
                    className={`rounded-xl border p-2.5 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] ${
                      active
                        ? 'border-[#FF8A50] bg-orange-50 ring-1 ring-[#FF8A50]/40 dark:bg-orange-500/10'
                        : 'border-gray-200 bg-white hover:border-gray-300 dark:border-[#26282E] dark:bg-[#181A1F] dark:hover:border-[#333b47]'
                    }`}
                  >
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-[13px] font-bold text-gray-900 dark:text-gray-100">
                        {preset.name}
                      </span>
                      <span className="shrink-0 rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-semibold text-gray-500 dark:bg-[#26282E] dark:text-gray-400">
                        {preset.applyTo}
                      </span>
                    </span>
                    <span className="mt-0.5 block min-h-8 text-xs leading-snug text-gray-500 dark:text-gray-400">
                      {preset.desc}
                    </span>
                    <span className="mt-1.5 block truncate rounded-md bg-[#101114] px-2 py-1.5 font-mono text-[11px] text-orange-200">
                      {preset.summary ? preset.summary(freq, amp) : preset.build(freq, amp).split('\n')[0]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Code + actions */}
      <div className="overflow-hidden rounded-xl border border-gray-200 dark:border-[#26282E]">
        <div className="flex items-center justify-between gap-2 bg-gray-50 px-3 py-2 dark:bg-[#181A1F]">
          <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
            Expression code
          </span>
          <span className="flex shrink-0 gap-1.5">
            <button
              type="button"
              onClick={copyCode}
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-gray-700 transition hover:border-gray-300 hover:text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] dark:border-[#26282E] dark:bg-[#101114] dark:text-gray-200 dark:hover:border-[#333b47] dark:hover:text-white"
            >
              <svg
                viewBox="0 0 24 24"
                className="h-3.5 w-3.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <rect x="9" y="9" width="11" height="11" rx="2" />
                <path d="M5 15V6a2 2 0 0 1 2-2h9" strokeLinecap="round" />
              </svg>
              Copy
            </button>
            {onAdd && (
              <button
                type="button"
                onClick={addToTimeline}
                className="rounded-lg bg-[#FF8A50] px-3 py-1.5 text-xs font-bold text-[#20140D] shadow-sm transition hover:brightness-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] focus-visible:ring-offset-1 active:scale-[0.97] dark:focus-visible:ring-offset-[#181A1F]"
              >
                + Add
              </button>
            )}
          </span>
        </div>
        <pre className="max-h-56 overflow-auto bg-[#101114] px-3 py-2.5 font-mono text-xs leading-relaxed text-gray-100">
          <code>{code}</code>
        </pre>
      </div>

      {status && (
        <p
          className="flex items-center gap-2 rounded-lg bg-green-50 px-3 py-2 text-xs font-medium text-green-800 dark:bg-green-500/10 dark:text-green-300"
          role="status"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-3.5 w-3.5 shrink-0"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            aria-hidden="true"
          >
            <path d="M4 12.5l5 5L20 6.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {status}
        </p>
      )}
    </section>
  );
}
