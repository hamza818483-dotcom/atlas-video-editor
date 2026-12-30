import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type Pt = { x: number; y: number }; // percent 0-100
type PreviewMode = "result" | "mask" | "original";

export default function RotoMask({ onAdd }: { onAdd?: (t: string) => void }) {
  const [points, setPoints] = useState<Pt[]>([
    { x: 32, y: 22 },
    { x: 68, y: 22 },
    { x: 76, y: 72 },
    { x: 24, y: 72 },
  ]);
  const [feather, setFeather] = useState(8);
  const [expand, setExpand] = useState(0);
  const [invert, setInvert] = useState(false);
  const [mode, setMode] = useState<PreviewMode>("result");
  const [showPoints, setShowPoints] = useState(true);
  const [added, setAdded] = useState(false);
  const [size, setSize] = useState({ w: 640, h: 360 });
  const boxRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<number | null>(null);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      if (r.width > 0) setSize({ w: r.width, h: r.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Expand / contract: push each point away from / toward the centroid.
  const maskPoints = useMemo<Pt[]>(() => {
    if (points.length === 0 || expand === 0) return points;
    const cx = points.reduce((s, p) => s + p.x, 0) / points.length;
    const cy = points.reduce((s, p) => s + p.y, 0) / points.length;
    const amt = expand / 4; // slider px -> percent-ish offset
    return points.map((p) => {
      const dx = p.x - cx;
      const dy = p.y - cy;
      const len = Math.hypot(dx, dy) || 1;
      return {
        x: Math.min(100, Math.max(0, p.x + (dx / len) * amt)),
        y: Math.min(100, Math.max(0, p.y + (dy / len) * amt)),
      };
    });
  }, [points, expand]);

  const clipPath = useMemo<string>(() => {
    if (maskPoints.length < 3) return "inset(0 0 100% 0)";
    if (!invert) {
      return `polygon(${maskPoints.map((p) => `${p.x}% ${p.y}%`).join(", ")})`;
    }
    // Inverted mask: full frame minus polygon, via even-odd path in px.
    const { w, h } = size;
    const inner = maskPoints
      .map((p, i) => `${i === 0 ? "M" : "L"}${((p.x / 100) * w).toFixed(1)} ${((p.y / 100) * h).toFixed(1)}`)
      .join(" ");
    return `path(evenodd, "M0 0 H${w} V${h} H0 Z ${inner} Z")`;
  }, [maskPoints, invert, size]);

  const toPercent = useCallback((e: React.PointerEvent): Pt => {
    const r = boxRef.current!.getBoundingClientRect();
    return {
      x: Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100)),
      y: Math.min(100, Math.max(0, ((e.clientY - r.top) / r.height) * 100)),
    };
  }, []);

  const onPreviewClick = (e: React.PointerEvent) => {
    if (dragRef.current !== null) return;
    setPoints((ps) => [...ps, toPercent(e)]);
    setAdded(false);
  };

  const onHandleDown = (i: number) => (e: React.PointerEvent) => {
    e.stopPropagation();
    if (e.altKey || e.button === 2) {
      setPoints((ps) => ps.filter((_, j) => j !== i));
      return;
    }
    dragRef.current = i;
    const move = (ev: PointerEvent) => {
      const r = boxRef.current!.getBoundingClientRect();
      const p = {
        x: Math.min(100, Math.max(0, ((ev.clientX - r.left) / r.width) * 100)),
        y: Math.min(100, Math.max(0, ((ev.clientY - r.top) / r.height) * 100)),
      };
      setPoints((ps) => ps.map((q, j) => (j === i ? p : q)));
    };
    const up = () => {
      dragRef.current = null;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const preset = (kind: "rect" | "ellipse" | "triangle") => {
    if (kind === "rect")
      setPoints([
        { x: 25, y: 20 },
        { x: 75, y: 20 },
        { x: 75, y: 80 },
        { x: 25, y: 80 },
      ]);
    else if (kind === "triangle")
      setPoints([
        { x: 50, y: 14 },
        { x: 82, y: 84 },
        { x: 18, y: 84 },
      ]);
    else
      setPoints(
        Array.from({ length: 16 }, (_, i) => {
          const a = (i / 16) * Math.PI * 2;
          return { x: 50 + Math.cos(a) * 30, y: 50 + Math.sin(a) * 36 };
        }),
      );
    setAdded(false);
  };

  const scene = (
    <div className="absolute inset-0 bg-gradient-to-br from-violet-600 via-fuchsia-500 to-amber-400">
      <div className="absolute left-[18%] top-[16%] h-24 w-24 rounded-full bg-white/80 blur-[1px]" />
      <div className="absolute bottom-0 left-0 right-0 h-1/3 bg-gradient-to-t from-zinc-950/70 to-transparent" />
      <div className="absolute bottom-[12%] left-1/2 -translate-x-1/2 whitespace-nowrap text-lg font-bold tracking-wide text-white drop-shadow">
        ATLAS PREVIEW
      </div>
    </div>
  );

  const sliderRow = (
    label: string,
    value: number,
    set: (n: number) => void,
    min: number,
    max: number,
    unit: string,
  ) => (
    <label className="block">
      <span className="mb-1 flex items-center justify-between text-xs text-zinc-400">
        <span>{label}</span>
        <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[11px] text-zinc-200">
          {value}
          {unit}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => {
          set(Number(e.target.value));
          setAdded(false);
        }}
        className="w-full accent-violet-500"
      />
    </label>
  );

  return (
    <div className="w-full max-w-3xl rounded-2xl border border-zinc-800 bg-zinc-950 p-4 text-zinc-100 shadow-xl">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">Roto Mask</h3>
          <p className="text-xs text-zinc-500">
            Click on the preview to add points. Drag a point to move it, Alt-click to delete it.
          </p>
        </div>
        <div className="flex overflow-hidden rounded-lg border border-zinc-800 text-xs">
          {(["result", "mask", "original"] as PreviewMode[]).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`px-3 py-1.5 capitalize transition ${
                mode === m ? "bg-violet-600 text-white" : "bg-zinc-900 text-zinc-400 hover:text-zinc-100"
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {/* Preview */}
      <div
        ref={boxRef}
        onPointerDown={onPreviewClick}
        onContextMenu={(e) => e.preventDefault()}
        className="relative aspect-video w-full cursor-crosshair select-none overflow-hidden rounded-xl border border-zinc-800 bg-[repeating-conic-gradient(#27272a_0%_25%,#18181b_0%_50%)] bg-[length:24px_24px]"
      >
        {mode === "original" && scene}

        {mode === "result" && (
          <>
            <div className="absolute inset-0 opacity-25 saturate-0">{scene}</div>
            {/* Masked layer: clip-path polygon (or even-odd path when inverted) */}
            <div className="absolute inset-0" style={{ clipPath }}>
              {scene}
            </div>
          </>
        )}

        {mode === "mask" && (
          <div className="absolute inset-0 bg-black">
            <div className="absolute inset-0 bg-white" style={{ clipPath }} />
          </div>
        )}

        {/* Feather edge glow */}
        {mode !== "original" && feather > 0 && maskPoints.length >= 3 && (
          <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
            <polygon
              points={maskPoints.map((p) => `${p.x},${p.y}`).join(" ")}
              fill="none"
              stroke="rgba(255,255,255,0.55)"
              strokeWidth={feather / 6}
              style={{ filter: `blur(${Math.max(1, feather / 3)}px)` }}
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        )}

        {/* Polygon outline + handles */}
        {showPoints && points.length > 0 && (
          <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
            <polygon
              points={points.map((p) => `${p.x},${p.y}`).join(" ")}
              fill="rgba(124,58,237,0.12)"
              stroke="#a78bfa"
              strokeWidth="1.5"
              strokeDasharray="5 3"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        )}
        {showPoints &&
          points.map((p, i) => (
            <button
              key={i}
              title={`Point ${i + 1} (${p.x.toFixed(0)}%, ${p.y.toFixed(0)}%)`}
              onPointerDown={onHandleDown(i)}
              onContextMenu={(e) => {
                e.preventDefault();
                setPoints((ps) => ps.filter((_, j) => j !== i));
              }}
              className="absolute z-10 flex h-4 w-4 -translate-x-1/2 -translate-y-1/2 cursor-grab items-center justify-center rounded-full border-2 border-white bg-violet-600 text-[8px] font-bold text-white shadow active:cursor-grabbing"
              style={{ left: `${p.x}%`, top: `${p.y}%` }}
            >
              {i + 1}
            </button>
          ))}

        {points.length < 3 && (
          <div className="pointer-events-none absolute inset-x-0 top-3 text-center text-xs font-medium text-white drop-shadow">
            Add at least {3 - points.length} more point{3 - points.length === 1 ? "" : "s"} to form a mask
          </div>
        )}
        <div className="pointer-events-none absolute bottom-2 right-2 rounded bg-black/60 px-2 py-0.5 font-mono text-[10px] text-zinc-300">
          {points.length} pts · feather {feather}px · expand {expand}px{invert ? " · inverted" : ""}
        </div>
      </div>

      {/* Controls */}
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {sliderRow("Feather", feather, setFeather, 0, 50, "px")}
        {sliderRow("Expand / Contract", expand, setExpand, -50, 50, "px")}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
        <button
          onClick={() => {
            setInvert((v) => !v);
            setAdded(false);
          }}
          aria-pressed={invert}
          className={`rounded-lg border px-3 py-1.5 font-medium transition ${
            invert
              ? "border-violet-500 bg-violet-600 text-white"
              : "border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-zinc-500"
          }`}
        >
          Invert Mask
        </button>
        <button
          onClick={() => setShowPoints((v) => !v)}
          aria-pressed={showPoints}
          className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-zinc-300 transition hover:border-zinc-500"
        >
          {showPoints ? "Hide Points" : "Show Points"}
        </button>
        <span className="mx-1 hidden h-5 w-px bg-zinc-800 sm:block" />
        {(["rect", "ellipse", "triangle"] as const).map((k) => (
          <button
            key={k}
            onClick={() => preset(k)}
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 capitalize text-zinc-300 transition hover:border-zinc-500"
          >
            {k}
          </button>
        ))}
        <span className="mx-1 hidden h-5 w-px bg-zinc-800 sm:block" />
        <button
          onClick={() => setPoints((ps) => ps.slice(0, -1))}
          disabled={points.length === 0}
          className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-zinc-300 transition hover:border-zinc-500 disabled:opacity-40"
        >
          Undo Point
        </button>
        <button
          onClick={() => {
            setPoints([]);
            setAdded(false);
          }}
          disabled={points.length === 0}
          className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-zinc-300 transition hover:border-red-500 hover:text-red-300 disabled:opacity-40"
        >
          Clear
        </button>
      </div>

      <div className="mt-4 flex items-center gap-3">
        <button
          disabled={points.length < 3}
          onClick={() => {
            onAdd?.(
              `Roto Mask (${points.length} pts, feather ${feather}px, expand ${expand}px${invert ? ", inverted" : ""})`,
            );
            setAdded(true);
          }}
          className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Add Mask to Timeline
        </button>
        {added && <span className="text-xs text-emerald-400">Mask added.</span>}
        {points.length >= 3 && (
          <code className="hidden min-w-0 flex-1 truncate rounded bg-zinc-900 px-2 py-1 font-mono text-[10px] text-zinc-500 md:block">
            clip-path: {clipPath}
          </code>
        )}
      </div>
    </div>
  );
}
