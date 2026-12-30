import { useEffect, useMemo, useRef, useState } from "react";

type ShapeKind = "circle" | "square" | "triangle" | "star" | "hexagon" | "line";

interface ShapeLayersProps {
  onAdd?: (t: string) => void;
}

const SHAPES: { id: ShapeKind; label: string }[] = [
  { id: "circle", label: "Circle" },
  { id: "square", label: "Square" },
  { id: "triangle", label: "Triangle" },
  { id: "star", label: "Star" },
  { id: "hexagon", label: "Hexagon" },
  { id: "line", label: "Line" },
];

const CENTER = 200;

function polygonPath(cx: number, cy: number, r: number, sides: number, rotation = -90): string {
  const pts: string[] = [];
  for (let i = 0; i < sides; i++) {
    const a = ((rotation + (360 / sides) * i) * Math.PI) / 180;
    pts.push(`${i === 0 ? "M" : "L"}${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return `${pts.join(" ")} Z`;
}

function shapePath(shape: ShapeKind, cx: number, cy: number, r: number): string {
  switch (shape) {
    case "circle":
      return `M${cx - r},${cy} a${r},${r} 0 1,0 ${r * 2},0 a${r},${r} 0 1,0 ${-r * 2},0`;
    case "square": {
      const h = r * 0.86;
      return `M${cx - h},${cy - h} L${cx + h},${cy - h} L${cx + h},${cy + h} L${cx - h},${cy + h} Z`;
    }
    case "triangle":
      return polygonPath(cx, cy, r, 3);
    case "hexagon":
      return polygonPath(cx, cy, r, 6, -90);
    case "star": {
      const pts: string[] = [];
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? r : r * 0.46;
        const a = ((-90 + 36 * i) * Math.PI) / 180;
        pts.push(`${i === 0 ? "M" : "L"}${(cx + rad * Math.cos(a)).toFixed(2)},${(cy + rad * Math.sin(a)).toFixed(2)}`);
      }
      return `${pts.join(" ")} Z`;
    }
    case "line":
      return `M${cx - r},${cy} L${cx + r},${cy}`;
  }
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

function Slider({ label, value, min, max, step = 1, unit = "", onChange }: SliderProps) {
  const clamp = (v: number) => Math.min(max, Math.max(min, Number.isNaN(v) ? min : v));
  return (
    <label className="block">
      <span className="mb-1 flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">{label}</span>
        <span className="flex items-center gap-0.5">
          <input
            type="number"
            aria-label={label}
            className="w-16 rounded border border-zinc-700 bg-zinc-900 px-1.5 py-0.5 text-right text-xs tabular-nums text-zinc-100 outline-none focus:border-violet-500"
            value={Math.round(value * 10) / 10}
            min={min}
            max={max}
            step={step}
            onChange={(e) => onChange(clamp(parseFloat(e.target.value)))}
          />
          {unit && <span className="w-4 text-[11px] text-zinc-500">{unit}</span>}
        </span>
      </span>
      <input
        type="range"
        aria-label={`${label} slider`}
        className="w-full accent-violet-500"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
    </label>
  );
}

export default function ShapeLayers({ onAdd }: ShapeLayersProps) {
  const [shape, setShape] = useState<ShapeKind>("circle");
  const [size, setSize] = useState(52);
  const [strokeWidth, setStrokeWidth] = useState(7);
  const [stroke, setStroke] = useState("#a78bfa");
  const [fill, setFill] = useState("#7c3aed");
  const [fillOpacity, setFillOpacity] = useState(14);

  // Trim Paths (After Effects: Start / End in %, Offset in degrees)
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(72);
  const [trimOffset, setTrimOffset] = useState(0);

  // Repeater (copies rotated / scaled around the layer anchor)
  const [copies, setCopies] = useState(8);
  const [repRotation, setRepRotation] = useState(45);
  const [repScale, setRepScale] = useState(92);
  const [orbit, setOrbit] = useState(78);

  const [animate, setAnimate] = useState(false);
  const [speed, setSpeed] = useState(90); // degrees of trim offset per second
  const [animDeg, setAnimDeg] = useState(0);
  const rafRef = useRef<number | null>(null);
  const lastRef = useRef<number | null>(null);

  useEffect(() => {
    if (!animate) {
      lastRef.current = null;
      return;
    }
    const tick = (now: number) => {
      if (lastRef.current != null) {
        const dt = (now - lastRef.current) / 1000;
        setAnimDeg((d) => (d + speed * dt) % 360);
      }
      lastRef.current = now;
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
      lastRef.current = null;
    };
  }, [animate, speed]);

  const trimLength = useMemo(() => {
    if (trimEnd > trimStart) return trimEnd - trimStart;
    if (trimEnd < trimStart) return 100 - (trimStart - trimEnd);
    return 0;
  }, [trimStart, trimEnd]);

  const d = useMemo(
    () => shapePath(shape, CENTER, CENTER - orbit, size),
    [shape, orbit, size],
  );

  // pathLength is normalised to 100, so trim % maps 1:1 onto the dash pattern.
  // Offset is in degrees (AE convention): 360deg = one full trip around the path.
  const dashOffset = -(trimStart + (trimOffset + animDeg) / 3.6);
  const groupRotation = animDeg * 0.15;

  const applyPreset = (name: string) => {
    if (name === "ring") {
      setShape("circle"); setTrimStart(0); setTrimEnd(78); setTrimOffset(0);
      setCopies(1); setRepRotation(0); setRepScale(100); setOrbit(0); setSize(120);
    } else if (name === "mandala") {
      setShape("star"); setTrimStart(0); setTrimEnd(100); setTrimOffset(0);
      setCopies(12); setRepRotation(30); setRepScale(96); setOrbit(82); setSize(46);
    } else if (name === "spiral") {
      setShape("hexagon"); setTrimStart(10); setTrimEnd(85); setTrimOffset(0);
      setCopies(14); setRepRotation(24); setRepScale(84); setOrbit(88); setSize(54);
    } else if (name === "burst") {
      setShape("line"); setTrimStart(15); setTrimEnd(100); setTrimOffset(0);
      setCopies(16); setRepRotation(22.5); setRepScale(100); setOrbit(105); setSize(58);
    }
  };

  const reset = () => {
    setShape("circle"); setSize(52); setStrokeWidth(7);
    setStroke("#a78bfa"); setFill("#7c3aed"); setFillOpacity(14);
    setTrimStart(0); setTrimEnd(72); setTrimOffset(0);
    setCopies(8); setRepRotation(45); setRepScale(92); setOrbit(78);
    setAnimate(false); setAnimDeg(0);
  };

  return (
    <section className="w-full rounded-xl border border-zinc-800 bg-zinc-950 p-4 font-sans text-zinc-100 shadow-lg">
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold tracking-wide">Shape Layers</h2>
          <p className="text-xs text-zinc-500">Trim Paths and Repeater, After Effects style</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAnimate((a) => !a)}
            aria-pressed={animate}
            className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
              animate
                ? "border-violet-500 bg-violet-600 text-white"
                : "border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-500"
            }`}
          >
            <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
              {animate ? (
                <>
                  <rect x="1" y="1" width="3" height="8" fill="currentColor" />
                  <rect x="6" y="1" width="3" height="8" fill="currentColor" />
                </>
              ) : (
                <path d="M2 1 L9 5 L2 9 Z" fill="currentColor" />
              )}
            </svg>
            Animate {animate ? "on" : "off"}
          </button>
          <button
            type="button"
            onClick={reset}
            className="rounded-full border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-zinc-500"
          >
            Reset
          </button>
        </div>
      </header>

      {/* Shape picker + presets */}
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        {SHAPES.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setShape(s.id)}
            aria-pressed={shape === s.id}
            className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
              shape === s.id
                ? "bg-violet-600 text-white"
                : "bg-zinc-900 text-zinc-400 ring-1 ring-zinc-800 hover:text-zinc-100"
            }`}
          >
            {s.label}
          </button>
        ))}
        <span className="mx-1 hidden h-5 w-px bg-zinc-800 sm:block" />
        {[
          ["ring", "Trim Ring"],
          ["mandala", "Mandala"],
          ["spiral", "Spiral"],
          ["burst", "Burst"],
        ].map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => applyPreset(id)}
            className="rounded-md bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-400 ring-1 ring-zinc-800 transition-colors hover:text-violet-300"
          >
            {label}
          </button>
        ))}
      </div>

      {/* Live SVG preview */}
      <div className="relative overflow-hidden rounded-lg border border-zinc-800 bg-zinc-900">
        <svg viewBox="0 0 400 400" className="block aspect-square w-full" role="img"
          aria-label={`${shape} shape layer preview, ${copies} repeater copies, trim ${Math.round(trimLength)} percent visible`}>
          <defs>
            <pattern id="shape-layers-grid" width="25" height="25" patternUnits="userSpaceOnUse">
              <path d="M25 0 L0 0 0 25" fill="none" stroke="#27272a" strokeWidth="1" />
            </pattern>
          </defs>
          <rect x="0" y="0" width="400" height="400" fill="url(#shape-layers-grid)" />
          <line x1={CENTER} y1="0" x2={CENTER} y2="400" stroke="#3f3f46" strokeDasharray="3 5" />
          <line x1="0" y1={CENTER} x2="400" y2={CENTER} stroke="#3f3f46" strokeDasharray="3 5" />
          {orbit > 0 && (
            <circle cx={CENTER} cy={CENTER} r={orbit} fill="none" stroke="#3f3f46" strokeDasharray="2 6" />
          )}
          <g transform={`rotate(${groupRotation.toFixed(2)} ${CENTER} ${CENTER})`}>
            {Array.from({ length: copies }, (_, i) => {
              const scale = Math.pow(repScale / 100, i);
              return (
                <g
                  key={i}
                  opacity={Math.max(0.25, 1 - i * 0.045)}
                  transform={`rotate(${(i * repRotation).toFixed(2)} ${CENTER} ${CENTER}) translate(${CENTER} ${CENTER}) scale(${scale.toFixed(4)}) translate(${-CENTER} ${-CENTER})`}
                >
                  <path
                    d={d}
                    fill={shape === "line" ? "none" : fill}
                    fillOpacity={fillOpacity / 100}
                    stroke={stroke}
                    strokeWidth={strokeWidth}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    pathLength={100}
                    strokeDasharray={`${trimLength} ${100 - trimLength}`}
                    strokeDashoffset={dashOffset}
                  />
                </g>
              );
            })}
          </g>
          {/* Anchor point the repeater rotates around */}
          <circle cx={CENTER} cy={CENTER} r="4" fill="#09090b" stroke="#a78bfa" strokeWidth="1.5" />
          <circle cx={CENTER} cy={CENTER} r="1.4" fill="#a78bfa" />
        </svg>
        <div className="pointer-events-none absolute left-2 top-2 flex gap-1.5 text-[10px] font-medium tabular-nums">
          <span className="rounded bg-zinc-950/80 px-1.5 py-0.5 text-zinc-300 ring-1 ring-zinc-800">
            Trim {Math.round(trimLength)}%
          </span>
          <span className="rounded bg-zinc-950/80 px-1.5 py-0.5 text-zinc-300 ring-1 ring-zinc-800">
            {copies} {copies === 1 ? "copy" : "copies"}
          </span>
          {animate && (
            <span className="rounded bg-violet-600/90 px-1.5 py-0.5 text-white">
              Offset {Math.round((trimOffset + animDeg) % 360)}deg
            </span>
          )}
        </div>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {/* Trim Paths */}
        <fieldset className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-3">
          <legend className="px-1 text-xs font-semibold uppercase tracking-wider text-violet-300">
            Trim Paths
          </legend>
          <div className="space-y-3">
            <Slider label="Start" value={trimStart} min={0} max={100} unit="%" onChange={setTrimStart} />
            <Slider label="End" value={trimEnd} min={0} max={100} unit="%" onChange={setTrimEnd} />
            <Slider label="Offset" value={trimOffset} min={-360} max={360} unit="deg" onChange={setTrimOffset} />
            {animate && (
              <Slider label="Animate speed" value={speed} min={10} max={360} unit="deg/s" onChange={setSpeed} />
            )}
            <p className="text-[11px] leading-relaxed text-zinc-500">
              Start and End carve the stroke; Offset rotates where the trimmed segment sits.
              Turn Animate on to sweep the offset continuously.
            </p>
          </div>
        </fieldset>

        {/* Repeater */}
        <fieldset className="rounded-lg border border-zinc-800 bg-zinc-900/60 p-3">
          <legend className="px-1 text-xs font-semibold uppercase tracking-wider text-violet-300">
            Repeater
          </legend>
          <div className="space-y-3">
            <Slider label="Copies" value={copies} min={1} max={32} onChange={(v) => setCopies(Math.round(v))} />
            <Slider label="Rotation per copy" value={repRotation} min={-180} max={180} step={0.5} unit="deg" onChange={setRepRotation} />
            <Slider label="Scale per copy" value={repScale} min={40} max={120} unit="%" onChange={setRepScale} />
            <Slider label="Orbit radius" value={orbit} min={0} max={140} unit="px" onChange={setOrbit} />
            <p className="text-[11px] leading-relaxed text-zinc-500">
              Each copy rotates and scales around the anchor point in the centre of the preview.
            </p>
          </div>
        </fieldset>
      </div>

      {/* Style */}
      <fieldset className="mt-4 rounded-lg border border-zinc-800 bg-zinc-900/60 p-3">
        <legend className="px-1 text-xs font-semibold uppercase tracking-wider text-violet-300">
          Shape Style
        </legend>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Slider label="Size" value={size} min={12} max={150} unit="px" onChange={setSize} />
          <Slider label="Stroke width" value={strokeWidth} min={1} max={24} unit="px" onChange={setStrokeWidth} />
          <Slider label="Fill opacity" value={fillOpacity} min={0} max={100} unit="%" onChange={setFillOpacity} />
          <div className="flex items-end gap-3 pb-1">
            <label className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-zinc-400">
              Stroke
              <input
                type="color"
                aria-label="Stroke colour"
                value={stroke}
                onChange={(e) => setStroke(e.target.value)}
                className="h-7 w-9 cursor-pointer rounded border border-zinc-700 bg-zinc-900 p-0.5"
              />
            </label>
            <label className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-zinc-400">
              Fill
              <input
                type="color"
                aria-label="Fill colour"
                value={fill}
                onChange={(e) => setFill(e.target.value)}
                className="h-7 w-9 cursor-pointer rounded border border-zinc-700 bg-zinc-900 p-0.5"
              />
            </label>
          </div>
        </div>
      </fieldset>

      <button
        type="button"
        onClick={() => onAdd?.(shape)}
        className="mt-4 w-full rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-400 focus:ring-offset-2 focus:ring-offset-zinc-950"
      >
        Add {shape} shape layer
      </button>
    </section>
  );
}
