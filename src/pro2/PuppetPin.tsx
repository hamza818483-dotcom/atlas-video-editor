import { useEffect, useMemo, useRef, useState } from "react";

type Pt = { x: number; y: number };
type Pin = { id: number; home: Pt; pos: Pt; stiffness: number; locked: boolean; phase: number };
type ShapeKind = "blob" | "leaf" | "star" | "banner";

const W = 400;
const H = 300;
const CX = 200;
const CY = 150;

function outline(kind: ShapeKind): Pt[] {
  const pts: Pt[] = [];
  if (kind === "banner") {
    for (let i = 0; i <= 24; i++) pts.push({ x: 60 + (280 * i) / 24, y: 95 + Math.sin(i / 3.2) * 7 });
    for (let i = 24; i >= 0; i--) pts.push({ x: 60 + (280 * i) / 24, y: 205 + Math.sin(i / 3.2) * 7 });
    return pts;
  }
  const n = kind === "star" ? 10 : 56;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    let rx = 105;
    let ry = 92;
    if (kind === "blob") {
      const r = 1 + Math.sin(a * 3) * 0.08 + Math.cos(a * 2) * 0.05;
      rx *= r;
      ry *= r;
    } else if (kind === "leaf") {
      const t = Math.sin(a);
      rx = 118 * (0.35 + 0.65 * Math.abs(Math.cos(a)));
      ry = 105;
      pts.push({ x: CX + Math.cos(a) * rx + t * 18, y: CY + Math.sin(a) * ry });
      continue;
    } else if (kind === "star") {
      const r = i % 2 === 0 ? 112 : 52;
      rx = r;
      ry = r;
    }
    pts.push({ x: CX + Math.cos(a) * rx, y: CY + Math.sin(a) * ry });
  }
  return pts;
}

function inPoly(p: Pt, poly: Pt[]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

const PRESETS = [
  { name: "Gentle Sway", amp: 14, speed: 1, stiff: 55 },
  { name: "Wind Gust", amp: 30, speed: 1.8, stiff: 35 },
  { name: "Rubber Bounce", amp: 22, speed: 2.6, stiff: 18 },
  { name: "Stiff Rig", amp: 8, speed: 0.7, stiff: 88 },
];

let nextId = 5;
const seed = (): Pin[] =>
  [
    { x: 200, y: 72 },
    { x: 128, y: 150 },
    { x: 272, y: 150 },
    { x: 200, y: 228 },
  ].map((p, i) => ({ id: i + 1, home: p, pos: { ...p }, stiffness: 55, locked: i === 3, phase: i * 1.15 }));

export default function PuppetPin({ onAdd }: { onAdd?: (t: string) => void }) {
  const [shape, setShape] = useState<ShapeKind>("blob");
  const [pins, setPins] = useState<Pin[]>(seed);
  const [sel, setSel] = useState(1);
  const [addMode, setAddMode] = useState(false);
  const [showMesh, setShowMesh] = useState(true);
  const [expansion, setExpansion] = useState(4);
  const [playing, setPlaying] = useState(true);
  const [amp, setAmp] = useState(14);
  const [speed, setSpeed] = useState(1);
  const [time, setTime] = useState(0);
  const svgRef = useRef<SVGSVGElement>(null);
  const dragId = useRef<number | null>(null);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      setTime((t) => t + ((now - last) / 1000) * speed);
      last = now;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed]);

  const base = useMemo(() => outline(shape), [shape]);
  const selected = pins.find((p) => p.id === sel) ?? pins[0];
  const avgStiff = pins.length ? Math.round(pins.reduce((s, p) => s + p.stiffness, 0) / pins.length) : 0;

  const eff = (pin: Pin): Pt =>
    pin.locked || !playing
      ? pin.pos
      : {
          x: pin.pos.x + Math.sin(time * 2.2 + pin.phase) * amp,
          y: pin.pos.y + Math.cos(time * 1.7 + pin.phase) * amp * 0.35,
        };

  const deform = (p: Pt): Pt => {
    let wx = 0;
    let wy = 0;
    let sum = 0;
    for (const pin of pins) {
      const e = eff(pin);
      const d = Math.hypot(p.x - pin.home.x, p.y - pin.home.y);
      const radius = 34 + pin.stiffness * 1.35; // stiff pin = broader rigid influence
      const w = Math.exp(-((d / radius) ** 2));
      wx += w * (e.x - pin.home.x);
      wy += w * (e.y - pin.home.y);
      sum += w;
    }
    const k = 1 + expansion / 600;
    return {
      x: CX + (p.x - CX) * k + wx / (0.16 + sum),
      y: CY + (p.y - CY) * k + wy / (0.16 + sum),
    };
  };

  const path = base.map(deform).map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ") + " Z";

  const mesh = useMemo(() => {
    const cols = 11;
    const rows = 9;
    const grid: (Pt | null)[][] = [];
    for (let r = 0; r < rows; r++) {
      grid.push([]);
      for (let c = 0; c < cols; c++) {
        const p = { x: 72 + c * 25.6, y: 46 + r * 26 };
        grid[r].push(inPoly(p, base) ? p : null);
      }
    }
    const lines: [Pt, Pt][] = [];
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const p = grid[r][c];
        if (!p) continue;
        if (grid[r][c + 1]) lines.push([p, grid[r][c + 1]!]);
        if (grid[r + 1]?.[c]) lines.push([p, grid[r + 1][c]!]);
        if (grid[r + 1]?.[c + 1]) lines.push([p, grid[r + 1][c + 1]!]);
      }
    return lines;
  }, [base]);

  const toSvg = (e: React.PointerEvent): Pt => {
    const r = svgRef.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  };

  const movePin = (id: number, p: Pt) =>
    setPins((ps) => ps.map((pin) => (pin.id === id ? { ...pin, pos: { x: Math.max(8, Math.min(W - 8, p.x)), y: Math.max(8, Math.min(H - 8, p.y)) } } : pin)));

  const addPin = (p: Pt) => {
    const id = nextId++;
    setPins((ps) => [...ps, { id, home: p, pos: { ...p }, stiffness: avgStiff || 55, locked: false, phase: ps.length * 1.15 }]);
    setSel(id);
    setAddMode(false);
  };

  const applyPreset = (pr: (typeof PRESETS)[number]) => {
    setAmp(pr.amp);
    setSpeed(pr.speed);
    setPins((ps) => ps.map((p) => ({ ...p, stiffness: pr.stiff })));
    setPlaying(true);
  };

  const swayCurve = Array.from({ length: 61 }, (_, i) => {
    const x = (i / 60) * 100;
    const y = 50 - Math.sin((i / 60) * Math.PI * 4 + time * 2.2) * (amp / 40) * 42;
    return `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");

  const slider = (label: string, val: number, set: (n: number) => void, min: number, max: number, unit = "", display?: string) => (
    <label className="block">
      <span className="mb-1 flex justify-between text-[11px] text-zinc-400">
        <span>{label}</span>
        <span className="font-mono text-zinc-200">{display ?? `${val}${unit}`}</span>
      </span>
      <input type="range" min={min} max={max} value={val} onChange={(e) => set(+e.target.value)} className="w-full accent-violet-500" />
    </label>
  );

  return (
    <div className="w-full rounded-xl border border-zinc-800 bg-zinc-950 p-4 text-zinc-100">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">Puppet Pin</h3>
          <p className="text-[11px] text-zinc-500">Drag pins to deform the mesh. Locked pins act as anchors.</p>
        </div>
        <div className="flex gap-1.5">
          {(["blob", "leaf", "star", "banner"] as ShapeKind[]).map((s) => (
            <button key={s} onClick={() => setShape(s)} className={`rounded-md px-2.5 py-1 text-[11px] capitalize ${shape === s ? "bg-violet-600 text-white" : "bg-zinc-800 text-zinc-300 hover:bg-zinc-700"}`}>{s}</button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-[1fr_220px]">
        <div>
          <svg
            ref={svgRef}
            viewBox={`0 0 ${W} ${H}`}
            className={`w-full touch-none select-none rounded-lg border border-zinc-800 bg-[radial-gradient(circle_at_50%_40%,#27272a,#09090b_72%)] ${addMode ? "cursor-crosshair" : ""}`}
            onPointerMove={(e) => dragId.current !== null && movePin(dragId.current, toSvg(e))}
            onPointerUp={() => (dragId.current = null)}
            onPointerLeave={() => (dragId.current = null)}
            onPointerDown={(e) => addMode && addPin(toSvg(e))}
          >
            {Array.from({ length: 9 }, (_, i) => (
              <line key={`v${i}`} x1={i * 50} y1={0} x2={i * 50} y2={H} stroke="#27272a" strokeWidth={0.6} />
            ))}
            {Array.from({ length: 7 }, (_, i) => (
              <line key={`h${i}`} x1={0} y1={i * 50} x2={W} y2={i * 50} stroke="#27272a" strokeWidth={0.6} />
            ))}
            <path d={base.map((p, i) => `${i ? "L" : "M"}${p.x},${p.y}`).join(" ") + " Z"} fill="none" stroke="#52525b" strokeDasharray="4 4" strokeWidth={1} />
            <path d={path} fill="rgba(139,92,246,0.34)" stroke="#a78bfa" strokeWidth={2} strokeLinejoin="round" />
            {showMesh &&
              mesh.map(([a, b], i) => {
                const da = deform(a);
                const db = deform(b);
                return <line key={i} x1={da.x} y1={da.y} x2={db.x} y2={db.y} stroke="rgba(196,181,253,0.38)" strokeWidth={0.7} />;
              })}
            {pins.map((pin) => {
              const e = eff(pin);
              const moved = Math.hypot(e.x - pin.home.x, e.y - pin.home.y) > 3;
              return (
                <g key={pin.id}>
                  {moved && <line x1={pin.home.x} y1={pin.home.y} x2={e.x} y2={e.y} stroke="#fbbf24" strokeDasharray="3 3" strokeWidth={1} />}
                  {moved && <circle cx={pin.home.x} cy={pin.home.y} r={4} fill="none" stroke="#fbbf24" strokeWidth={1} />}
                  <circle cx={e.x} cy={e.y} r={pin.id === sel ? 17 : 13} fill={pin.id === sel ? "rgba(251,191,36,0.18)" : "rgba(255,255,255,0.06)"} />
                  <circle
                    cx={e.x}
                    cy={e.y}
                    r={8}
                    fill={pin.locked ? "#f59e0b" : pin.id === sel ? "#fbbf24" : "#e4e4e7"}
                    stroke="#18181b"
                    strokeWidth={2}
                    className="cursor-grab active:cursor-grabbing"
                    onPointerDown={(ev) => {
                      ev.stopPropagation();
                      setSel(pin.id);
                      if (!pin.locked) dragId.current = pin.id;
                    }}
                    onDoubleClick={() => pins.length > 1 && setPins((ps) => ps.filter((p) => p.id !== pin.id))}
                  />
                  <text x={e.x} y={e.y + 3} textAnchor="middle" fontSize={8} fontWeight={700} fill="#18181b" pointerEvents="none">{pin.id}</text>
                </g>
              );
            })}
          </svg>

          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <button onClick={() => setPlaying((v) => !v)} className="rounded-md bg-violet-600 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-violet-500">{playing ? "Pause Sway" : "Animate Sway"}</button>
            <button onClick={() => setAddMode((v) => !v)} className={`rounded-md px-3 py-1.5 text-[11px] ${addMode ? "bg-amber-500 text-zinc-950" : "bg-zinc-800 text-zinc-200 hover:bg-zinc-700"}`}>{addMode ? "Click shape to place pin" : "Add Pin"}</button>
            <button onClick={() => setPins((ps) => ps.map((p) => ({ ...p, pos: { ...p.home } })))} className="rounded-md bg-zinc-800 px-3 py-1.5 text-[11px] text-zinc-200 hover:bg-zinc-700">Reset Pose</button>
            <label className="ml-auto flex items-center gap-1.5 text-[11px] text-zinc-400">
              <input type="checkbox" checked={showMesh} onChange={(e) => setShowMesh(e.target.checked)} className="accent-violet-500" /> Mesh
            </label>
            <span className="text-[11px] text-zinc-500">{pins.length} pins · double-click pin deletes</span>
          </div>

          <div className="mt-3 rounded-lg border border-zinc-800 bg-zinc-900/60 p-2">
            <div className="mb-1 flex justify-between text-[10px] uppercase tracking-wide text-zinc-500"><span>Pin position keyframes</span><span className="font-mono normal-case">{time.toFixed(2)}s</span></div>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-12 w-full">
              <line x1={0} y1={50} x2={100} y2={50} stroke="#3f3f46" strokeWidth={0.6} />
              <path d={swayCurve} fill="none" stroke="#a78bfa" strokeWidth={1.4} vectorEffect="non-scaling-stroke" />
              {[0, 25, 50, 75, 100].map((x) => <rect key={x} x={x - 1.4} y={47} width={2.8} height={6} fill="#fbbf24" transform={`rotate(45 ${x} 50)`} />)}
            </svg>
          </div>
        </div>

        <div className="space-y-3">
          <div className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-3">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">Mesh</p>
            <div className="space-y-2.5">
              {slider("Stiffness (all pins)", avgStiff, (n) => setPins((ps) => ps.map((p) => ({ ...p, stiffness: n }))), 0, 100)}
              {slider("Expansion", expansion, setExpansion, -20, 40, "px")}
            </div>
            <p className="mt-2 text-[10px] leading-relaxed text-zinc-500">High stiffness spreads a pin's pull rigidly over a wider area; low stiffness bends locally like rubber.</p>
          </div>

          <div className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-3">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">Sway Animation</p>
            <div className="space-y-2.5">
              {slider("Amplitude", amp, setAmp, 0, 40, "px")}
              {slider("Speed", Math.round(speed * 10), (n) => setSpeed(n / 10), 2, 30, "x", `${speed.toFixed(1)}x`)}
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-1.5">
              {PRESETS.map((pr) => (
                <button key={pr.name} onClick={() => applyPreset(pr)} className="rounded-md bg-zinc-800 px-2 py-1.5 text-[11px] text-zinc-200 hover:bg-zinc-700">{pr.name}</button>
              ))}
            </div>
          </div>

          {selected && (
            <div className="rounded-lg border border-amber-500/30 bg-zinc-900/60 p-3">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-300">Pin {selected.id}</p>
                <span className="font-mono text-[10px] text-zinc-500">{Math.round(selected.pos.x)}, {Math.round(selected.pos.y)}</span>
              </div>
              {slider("Pin stiffness", selected.stiffness, (n) => setPins((ps) => ps.map((p) => (p.id === selected.id ? { ...p, stiffness: n } : p))), 0, 100)}
              <div className="mt-2.5 flex gap-1.5">
                <button onClick={() => setPins((ps) => ps.map((p) => (p.id === selected.id ? { ...p, locked: !p.locked } : p)))} className={`flex-1 rounded-md px-2 py-1.5 text-[11px] ${selected.locked ? "bg-amber-500 text-zinc-950" : "bg-zinc-800 text-zinc-200 hover:bg-zinc-700"}`}>{selected.locked ? "Anchored" : "Anchor Pin"}</button>
                <button disabled={pins.length <= 1} onClick={() => setPins((ps) => ps.filter((p) => p.id !== selected.id))} className="flex-1 rounded-md bg-zinc-800 px-2 py-1.5 text-[11px] text-red-300 hover:bg-zinc-700 disabled:opacity-40">Delete</button>
              </div>
            </div>
          )}

          <button
            onClick={() => onAdd?.(`Puppet Pin - ${shape}, ${pins.length} pins, stiffness ${avgStiff}, expansion ${expansion}px, sway ${amp}px at ${speed.toFixed(1)}x`)}
            className="w-full rounded-md bg-violet-600 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-500"
          >
            Add to Timeline
          </button>
        </div>
      </div>
    </div>
  );
}
