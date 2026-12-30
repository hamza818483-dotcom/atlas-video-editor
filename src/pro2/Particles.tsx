import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';

interface ParticlesProps {
  onAdd?: (t: string) => void;
}

type PresetId = 'spark' | 'confetti' | 'snow';

interface Preset {
  id: PresetId;
  name: string;
  desc: string;
  count: number;
  gravity: number;
  wind: number;
  size: number;
  speed: number;
  trail: number;
  palette: string[];
}

const PRESETS: Preset[] = [
  {
    id: 'spark',
    name: 'Spark',
    desc: 'Glowing burst from an emitter point',
    count: 160,
    gravity: 140,
    wind: 0,
    size: 3,
    speed: 100,
    trail: 72,
    palette: ['#FFD166', '#FF8A50', '#FFF3B0', '#FF5D3A'],
  },
  {
    id: 'confetti',
    name: 'Confetti',
    desc: 'Rotating pieces fluttering down',
    count: 140,
    gravity: 90,
    wind: 18,
    size: 7,
    speed: 100,
    trail: 0,
    palette: ['#FF8A50', '#4CC9F0', '#2EE6A8', '#FFD166', '#B388FF', '#FB7185'],
  },
  {
    id: 'snow',
    name: 'Snow',
    desc: 'Soft flakes drifting with the wind',
    count: 220,
    gravity: 22,
    wind: -24,
    size: 4,
    speed: 100,
    trail: 0,
    palette: ['#FFFFFF', '#E0F2FE', '#BAE6FD', '#F8FAFC'],
  },
];

const EXTRA_SWATCHES = ['#FF8A50', '#FFD166', '#2EE6A8', '#4CC9F0', '#793CD5', '#FB7185', '#FFFFFF'];

interface Particle {
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  rotation: number;
  spin: number;
  phase: number;
  sway: number;
}

interface Settings {
  preset: PresetId;
  count: number;
  gravity: number;
  wind: number;
  size: number;
  speed: number;
  trail: number;
  opacity: number;
  color: string;
  useCustomColor: boolean;
  playing: boolean;
}

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

function presetById(id: PresetId): Preset {
  return PRESETS.find((p) => p.id === id) ?? PRESETS[0];
}

function spawn(
  s: Settings,
  w: number,
  h: number,
  emitter: { x: number; y: number },
  initial: boolean,
  burstAt?: { x: number; y: number },
): Particle {
  const palette = presetById(s.preset).palette;
  const color = s.useCustomColor ? s.color : pick(palette);
  const speedScale = s.speed / 100;
  const base: Particle = {
    x: 0,
    y: 0,
    px: 0,
    py: 0,
    vx: 0,
    vy: 0,
    size: Math.max(0.6, s.size * rand(0.55, 1.45)),
    color,
    alpha: rand(0.55, 1),
    life: 0,
    maxLife: rand(1, 2),
    rotation: rand(0, Math.PI * 2),
    spin: rand(-4, 4),
    phase: rand(0, Math.PI * 2),
    sway: rand(0.6, 1.8),
  };

  if (s.preset === 'spark') {
    const origin = burstAt ?? emitter;
    const angle = burstAt ? rand(0, Math.PI * 2) : rand(-Math.PI * 0.92, -Math.PI * 0.08);
    const power = rand(60, 300) * speedScale;
    base.x = origin.x + rand(-4, 4);
    base.y = origin.y + rand(-4, 4);
    base.vx = Math.cos(angle) * power;
    base.vy = Math.sin(angle) * power;
    base.maxLife = rand(0.5, 1.9);
    base.life = initial ? rand(0, base.maxLife) : 0;
    if (initial) {
      // Pre-roll so the first frame already shows a full burst.
      const t = base.life;
      base.x += base.vx * t;
      base.y += base.vy * t + 0.5 * s.gravity * t * t;
      base.vy += s.gravity * t;
    }
  } else if (s.preset === 'confetti') {
    if (burstAt) {
      const angle = rand(0, Math.PI * 2);
      const power = rand(80, 320) * speedScale;
      base.x = burstAt.x;
      base.y = burstAt.y;
      base.vx = Math.cos(angle) * power;
      base.vy = Math.sin(angle) * power - 120;
      base.maxLife = rand(1.6, 3.2);
    } else {
      base.x = rand(-10, w + 10);
      base.y = initial ? rand(-h * 0.1, h) : rand(-40, -8);
      base.vx = rand(-24, 24);
      base.vy = rand(36, 105) * speedScale;
      base.maxLife = rand(4, 9);
      base.life = initial ? rand(0, 3) : 0;
    }
    base.spin = rand(-7, 7);
  } else {
    // snow
    if (burstAt) {
      const angle = rand(0, Math.PI * 2);
      const power = rand(20, 130) * speedScale;
      base.x = burstAt.x + rand(-14, 14);
      base.y = burstAt.y + rand(-14, 14);
      base.vx = Math.cos(angle) * power;
      base.vy = Math.sin(angle) * power;
      base.maxLife = rand(1.2, 2.6);
    } else {
      base.x = rand(-10, w + 10);
      base.y = initial ? rand(0, h) : rand(-24, -4);
      base.vx = rand(-10, 10);
      base.vy = rand(18, 58) * speedScale;
      base.maxLife = rand(6, 14);
      base.life = initial ? rand(0, 4) : 0;
    }
    base.alpha = rand(0.35, 0.95);
  }

  base.px = base.x;
  base.py = base.y;
  return base;
}

function PresetIcon({ id }: { id: PresetId }) {
  const common = 'h-5 w-5 shrink-0';
  if (id === 'spark') {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className={common} aria-hidden="true">
        <path d="M12 12 12 3M12 12l6.5-6.5M12 12l8 1M12 12l-6.5-6.5M12 12l-8 1M12 12l4 7M12 12l-4 7" />
        <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
      </svg>
    );
  }
  if (id === 'confetti') {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className={common} aria-hidden="true">
        <rect x="4" y="4" width="5" height="3" rx="0.6" transform="rotate(-24 6.5 5.5)" />
        <rect x="15" y="3" width="5" height="3" rx="0.6" transform="rotate(30 17.5 4.5)" opacity="0.75" />
        <rect x="9" y="10" width="5" height="3" rx="0.6" transform="rotate(14 11.5 11.5)" opacity="0.9" />
        <rect x="3" y="16" width="5" height="3" rx="0.6" transform="rotate(38 5.5 17.5)" opacity="0.65" />
        <rect x="16" y="15" width="5" height="3" rx="0.6" transform="rotate(-18 18.5 16.5)" opacity="0.85" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className={common} aria-hidden="true">
      <path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9" />
      <path d="M12 3l-2.4 2.4M12 3l2.4 2.4M12 21l-2.4-2.4M12 21l2.4-2.4" />
    </svg>
  );
}

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (v: number) => void;
}

function Slider({ label, value, min, max, step = 1, unit = '', onChange }: SliderProps) {
  return (
    <label className="block">
      <span className="mb-1 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
        <span>{label}</span>
        <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[11px] normal-case tracking-normal text-zinc-200">
          {value}
          {unit}
        </span>
      </span>
      <input
        type="range"
        aria-label={label}
        className="w-full accent-[#FF8A50]"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}

export default function Particles({ onAdd }: ParticlesProps) {
  const first = PRESETS[0];
  const [preset, setPreset] = useState<PresetId>(first.id);
  const [count, setCount] = useState(first.count);
  const [gravity, setGravity] = useState(first.gravity);
  const [wind, setWind] = useState(first.wind);
  const [size, setSize] = useState(first.size);
  const [speed, setSpeed] = useState(first.speed);
  const [trail, setTrail] = useState(first.trail);
  const [opacity, setOpacity] = useState(100);
  const [color, setColor] = useState('#FF8A50');
  const [useCustomColor, setUseCustomColor] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [guides, setGuides] = useState(false);
  const [fps, setFps] = useState(0);
  const [added, setAdded] = useState(false);

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<Particle[]>([]);
  const burstRef = useRef<Particle[]>([]);
  const emitterRef = useRef({ x: 0.5, y: 0.66 }); // normalised
  const draggingRef = useRef(false);

  const settingsRef = useRef<Settings>({
    preset, count, gravity, wind, size, speed, trail, opacity, color, useCustomColor, playing,
  });
  settingsRef.current = {
    preset, count, gravity, wind, size, speed, trail, opacity, color, useCustomColor, playing,
  };

  const burstAt = useCallback((nx: number, ny: number, amount = 70) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const at = { x: nx * rect.width, y: ny * rect.height };
    const s = settingsRef.current;
    for (let i = 0; i < amount; i += 1) {
      burstRef.current.push(spawn(s, rect.width, rect.height, at, false, at));
    }
    if (burstRef.current.length > 900) {
      burstRef.current.splice(0, burstRef.current.length - 900);
    }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let w = 0;
    let h = 0;
    let last = performance.now();
    let fpsFrames = 0;
    let fpsSince = last;

    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = Math.max(50, rect.width);
      h = Math.max(50, rect.height);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // Full clear after resize so no stale trail remains.
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#171922');
      g.addColorStop(0.55, '#101114');
      g.addColorStop(1, '#0B0C0F');
      ctx.globalAlpha = 1;
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    const stepParticle = (p: Particle, s: Settings, dt: number, t: number): boolean => {
      p.px = p.x;
      p.py = p.y;
      p.life += dt;

      if (s.preset === 'spark') {
        p.vy += s.gravity * dt;
        p.vx += s.wind * dt;
        const drag = Math.exp(-1.1 * dt);
        p.vx *= drag;
        p.vy *= Math.exp(-0.25 * dt);
      } else {
        // Falling types: gravity pulls, wind is a drift target, drag caps fall speed.
        p.vy += s.gravity * dt;
        const terminal = (s.preset === 'snow' ? 74 : 150) * (s.speed / 100);
        if (p.vy > terminal) p.vy += (terminal - p.vy) * Math.min(1, dt * 2.2);
        p.vx += (s.wind - p.vx) * Math.min(1, dt * 0.9);
        p.x += Math.sin(t * p.sway + p.phase) * (s.preset === 'snow' ? 14 : 26) * dt;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rotation += p.spin * dt;

      if (s.preset === 'spark') {
        return p.life < p.maxLife && p.y < h + 24;
      }
      if (p.x < -24) p.x = w + 20;
      if (p.x > w + 24) p.x = -20;
      return p.y < h + 28 && p.life < p.maxLife + 6;
    };

    const drawParticle = (p: Particle, s: Settings, t: number) => {
      const lifeFade = s.preset === 'spark'
        ? Math.max(0, 1 - p.life / p.maxLife)
        : Math.min(1, p.life * 3) * Math.max(0, Math.min(1, (p.maxLife + 6 - p.life) / 1.5));
      const a = p.alpha * lifeFade * (s.opacity / 100);
      if (a <= 0.003) return;
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.strokeStyle = p.color;

      if (s.preset === 'spark') {
        const flicker = 0.75 + 0.25 * Math.sin(t * 34 + p.phase * 7);
        ctx.lineWidth = Math.max(0.6, p.size * 0.55 * flicker);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.px, p.py);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.5, p.size * 0.5 * flicker), 0, Math.PI * 2);
        ctx.fill();
      } else if (s.preset === 'confetti') {
        const flutter = Math.cos(t * 6 * p.sway + p.phase);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.scale(1, Math.max(0.12, Math.abs(flutter)));
        ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 1.9, 0, Math.PI * 2);
        ctx.globalAlpha = a * 0.16;
        ctx.fill();
        ctx.globalAlpha = a;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.5, p.size * 0.55), 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const s = settingsRef.current;
      const dtRaw = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!s.playing || w === 0) return;
      const dt = dtRaw;
      const t = now / 1000;

      fpsFrames += 1;
      if (now - fpsSince >= 500) {
        setFps(Math.round((fpsFrames * 1000) / (now - fpsSince)));
        fpsFrames = 0;
        fpsSince = now;
      }

      // Background with optional trail fade.
      const clearAlpha = 1 - (s.trail / 100) * 0.92;
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#171922');
      g.addColorStop(0.55, '#101114');
      g.addColorStop(1, '#0B0C0F');
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = clearAlpha;
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;

      const emitter = { x: emitterRef.current.x * w, y: emitterRef.current.y * h };

      // Keep the main pool at the requested count; respawn dead particles in place.
      const pool = particlesRef.current;
      while (pool.length < s.count) pool.push(spawn(s, w, h, emitter, true));
      if (pool.length > s.count) pool.length = s.count;
      for (let i = 0; i < pool.length; i += 1) {
        if (!stepParticle(pool[i], s, dt, t)) {
          pool[i] = spawn(s, w, h, emitter, false);
        }
      }
      burstRef.current = burstRef.current.filter((p) => stepParticle(p, s, dt, t));

      if (s.preset === 'spark') ctx.globalCompositeOperation = 'lighter';
      for (const p of pool) drawParticle(p, s, t);
      for (const p of burstRef.current) drawParticle(p, s, t);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;

      // Emitter marker for spark.
      if (s.preset === 'spark') {
        ctx.strokeStyle = 'rgba(255,138,80,0.85)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(emitter.x, emitter.y, 7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#FF8A50';
        ctx.beginPath();
        ctx.arc(emitter.x, emitter.y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  const applyPreset = (p: Preset) => {
    setPreset(p.id);
    setCount(p.count);
    setGravity(p.gravity);
    setWind(p.wind);
    setSize(p.size);
    setSpeed(p.speed);
    setTrail(p.trail);
    setUseCustomColor(false);
    particlesRef.current = [];
    burstRef.current = [];
    setAdded(false);
  };

  const reset = () => {
    applyPreset(presetById(preset));
    setOpacity(100);
    emitterRef.current = { x: 0.5, y: 0.66 };
  };

  const pointerPos = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)),
    };
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const pos = pointerPos(e);
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (preset === 'spark') emitterRef.current = pos;
    burstAt(pos.x, pos.y, preset === 'snow' ? 46 : 80);
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!draggingRef.current || preset !== 'spark') return;
    emitterRef.current = pointerPos(e);
  };

  const active = presetById(preset);
  const summary = `Particles: ${active.name} - count ${count}, gravity ${gravity}, wind ${wind}, size ${size}, speed ${speed}%, color ${useCustomColor ? color : 'preset palette'}`;

  const handleAdd = () => {
    onAdd?.(summary);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1800);
  };

  return (
    <section className="w-full rounded-md border border-zinc-800 bg-zinc-950 p-3 text-zinc-100">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h3 className="text-[13px] font-semibold leading-tight">Particles</h3>
          <p className="mt-0.5 text-xs text-zinc-400">Live canvas particle overlay for the stage.</p>
        </div>
        <span className="shrink-0 rounded bg-zinc-900 px-2 py-1 font-mono text-[11px] text-zinc-400">
          {playing ? `${fps || '--'} fps` : 'paused'}
        </span>
      </div>

      <div className="mb-3 grid grid-cols-3 gap-2" role="group" aria-label="Particle preset">
        {PRESETS.map((p) => {
          const selected = p.id === preset;
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={selected}
              onClick={() => applyPreset(p)}
              className={`rounded-md border px-2.5 py-2 text-left transition-colors ${
                selected
                  ? 'border-[#FF8A50] bg-[#FF8A50]/10 text-zinc-50'
                  : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700 hover:bg-zinc-800/70'
              }`}
            >
              <span className={selected ? 'text-[#FF8A50]' : 'text-zinc-400'}>
                <PresetIcon id={p.id} />
              </span>
              <span className="mt-1 block text-xs font-semibold">{p.name}</span>
              <span className="mt-0.5 block text-[11px] leading-snug text-zinc-500">{p.desc}</span>
              <span className="mt-1.5 flex gap-1" aria-hidden="true">
                {p.palette.slice(0, 5).map((c) => (
                  <span key={c} className="h-2.5 w-2.5 rounded-full border border-black/40" style={{ background: c }} />
                ))}
              </span>
            </button>
          );
        })}
      </div>

      <div
        ref={wrapRef}
        className="relative h-64 w-full overflow-hidden rounded-md border border-zinc-800 bg-[#101114] sm:h-72"
      >
        <canvas
          ref={canvasRef}
          className="block h-full w-full cursor-crosshair touch-none"
          aria-label={`${active.name} particle preview. Click to burst${preset === 'spark' ? ', drag to move the emitter' : ''}.`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={() => { draggingRef.current = false; }}
          onPointerCancel={() => { draggingRef.current = false; }}
        />
        {guides && (
          <div className="pointer-events-none absolute inset-0" aria-hidden="true">
            <div className="absolute inset-[7%] rounded-sm border border-dashed border-white/25" />
            <div className="absolute left-1/2 top-0 h-full w-px bg-white/15" />
            <div className="absolute left-0 top-1/2 h-px w-full bg-white/15" />
          </div>
        )}
        <span className="pointer-events-none absolute bottom-2 left-2 rounded bg-black/55 px-2 py-1 text-[11px] text-zinc-300">
          {preset === 'spark' ? 'Click to burst, drag to move emitter' : 'Click the stage to burst'}
        </span>
        <span className="pointer-events-none absolute right-2 top-2 rounded bg-black/55 px-2 py-1 font-mono text-[11px] text-zinc-300">
          {count} particles
        </span>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
        <Slider label="Count" value={count} min={10} max={400} step={5} onChange={(v) => { setCount(v); setAdded(false); }} />
        <Slider label="Size" value={size} min={1} max={14} step={1} unit="px" onChange={(v) => { setSize(v); setAdded(false); }} />
        <Slider label="Gravity" value={gravity} min={-160} max={320} step={2} onChange={(v) => { setGravity(v); setAdded(false); }} />
        <Slider label="Wind" value={wind} min={-160} max={160} step={2} onChange={(v) => { setWind(v); setAdded(false); }} />
        <Slider label="Speed" value={speed} min={20} max={240} step={5} unit="%" onChange={(v) => { setSpeed(v); setAdded(false); }} />
        <Slider label="Opacity" value={opacity} min={10} max={100} step={5} unit="%" onChange={setOpacity} />
        <Slider label="Trail" value={trail} min={0} max={92} step={2} unit="%" onChange={setTrail} />
        <label className="flex items-end justify-between gap-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
          <span>Safe guides</span>
          <input
            type="checkbox"
            aria-label="Safe guides"
            className="h-4 w-4 accent-[#FF8A50]"
            checked={guides}
            onChange={(e) => setGuides(e.target.checked)}
          />
        </label>
      </div>

      <div className="mt-3 rounded-md border border-zinc-800 bg-zinc-900/70 p-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400">Color</span>
          <button
            type="button"
            aria-pressed={!useCustomColor}
            onClick={() => { setUseCustomColor(false); particlesRef.current = []; setAdded(false); }}
            className={`rounded px-2 py-1 text-xs font-semibold ${
              !useCustomColor
                ? 'bg-[#FF8A50] text-[#20140D]'
                : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
            }`}
          >
            Preset palette
          </button>
          <span className="flex items-center gap-1.5" aria-label="Color swatches">
            {[...active.palette, ...EXTRA_SWATCHES.filter((c) => !active.palette.includes(c))]
              .slice(0, 9)
              .map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Use color ${c}`}
                  title={c}
                  onClick={() => { setColor(c); setUseCustomColor(true); particlesRef.current = []; setAdded(false); }}
                  className={`h-6 w-6 rounded-full border transition-transform hover:scale-110 ${
                    useCustomColor && color.toUpperCase() === c.toUpperCase()
                      ? 'border-[#FF8A50] ring-2 ring-[#FF8A50]/50'
                      : 'border-zinc-700'
                  }`}
                  style={{ background: c }}
                />
              ))}
          </span>
          <label className="ml-auto flex items-center gap-2 text-xs text-zinc-400">
            <input
              type="color"
              aria-label="Custom particle color"
              className="h-8 w-10 cursor-pointer rounded border border-zinc-700 bg-zinc-800 p-0.5"
              value={color}
              onChange={(e) => { setColor(e.target.value.toUpperCase()); setUseCustomColor(true); particlesRef.current = []; setAdded(false); }}
            />
            <span className="font-mono text-[11px] text-zinc-300">
              {useCustomColor ? color.toUpperCase() : 'palette'}
            </span>
          </label>
        </div>
        <p className="mt-2 text-[11px] leading-snug text-zinc-500">
          Gravity pulls particles down (negative values float up). Wind pushes them sideways.
          Color changes apply to newly spawned particles.
        </p>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => burstAt(emitterRef.current.x, emitterRef.current.y)}
          className="rounded-md bg-zinc-800 px-3 py-2 text-xs font-semibold text-zinc-100 hover:bg-zinc-700"
        >
          Burst
        </button>
        <button
          type="button"
          aria-pressed={!playing}
          onClick={() => setPlaying((v) => !v)}
          className="rounded-md bg-zinc-800 px-3 py-2 text-xs font-semibold text-zinc-100 hover:bg-zinc-700"
        >
          {playing ? 'Pause' : 'Resume'}
        </button>
        <button
          type="button"
          onClick={reset}
          className="rounded-md bg-zinc-800 px-3 py-2 text-xs font-semibold text-zinc-100 hover:bg-zinc-700"
        >
          Reset preset
        </button>
        <button
          type="button"
          onClick={handleAdd}
          className="ml-auto rounded-md bg-[#FF8A50] px-3.5 py-2 text-xs font-bold text-[#20140D] transition hover:brightness-110 active:scale-[0.98]"
        >
          {added ? 'Added to timeline' : 'Add to timeline'}
        </button>
      </div>

      <p className="mt-2 truncate font-mono text-[11px] text-zinc-500" title={summary}>
        {summary}
      </p>
    </section>
  );
}
