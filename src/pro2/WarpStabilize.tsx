import { useEffect, useMemo, useRef, useState } from "react";

type Method = "subspace" | "position";

const W = 320;
const H = 180;
const N = 61;

function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v));
}

/** Deterministic camera shake so the preview is stable between renders. */
function shakeAt(i: number, seed: number) {
  const t = i / (N - 1);
  return (
    Math.sin(i * 1.7 + seed * 2.3) * 7 +
    Math.sin(i * 0.53 + seed) * 5 +
    Math.sin(i * 3.9 + seed * 5.1) * 2.6 +
    Math.sin(t * Math.PI * 7 + seed) * 3
  );
}

export default function WarpStabilize({
  onAdd,
}: {
  onAdd?: (t: string) => void;
}) {
  const [smoothness, setSmoothness] = useState(55);
  const [crop, setCrop] = useState(8);
  const [method, setMethod] = useState<Method>("subspace");
  const [seed, setSeed] = useState(1);
  const [playing, setPlaying] = useState(true);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState("Analyzed · ready to apply");
  const raf = useRef<number | null>(null);
  const last = useRef<number | null>(null);

  useEffect(() => {
    if (!playing) return;
    const tick = (now: number) => {
      if (last.current != null) {
        setProgress((p) => (p + (now - last.current!) / 4200) % 1);
      }
      last.current = now;
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => {
      if (raf.current != null) cancelAnimationFrame(raf.current);
      last.current = null;
    };
  }, [playing]);

  const { shaky, smoothed, reduction, residual, neededCrop } = useMemo(() => {
    const ideal = Array.from({ length: N }, (_, i) => {
      const t = i / (N - 1);
      return H / 2 + Math.sin(t * Math.PI * 1.4 - 0.4) * 22 - t * 10;
    });
    const shakyY = ideal.map((y, i) => y + shakeAt(i, seed));

    // Moving-average window grows with smoothness; blend keeps some
    // intentional camera motion at low settings.
    const half = Math.round((smoothness / 100) * 11);
    const blend = 0.25 + (smoothness / 100) * 0.75;
    const smoothedY = shakyY.map((y, i) => {
      let sum = 0;
      let count = 0;
      for (let j = Math.max(0, i - half); j <= Math.min(N - 1, i + half); j++) {
        sum += shakyY[j];
        count++;
      }
      return y + (sum / count - y) * blend;
    });

    const rms = (ys: number[]) =>
      Math.sqrt(ys.reduce((a, y, i) => a + (y - ideal[i]) ** 2, 0) / N);
    const before = rms(shakyY);
    const after = rms(smoothedY);
    const maxCorrection = Math.max(
      ...shakyY.map((y, i) => Math.abs(smoothedY[i] - y)),
    );

    const toPoints = (ys: number[]) =>
      ys.map((y, i) => ({ x: (i / (N - 1)) * W, y }));
    return {
      shaky: toPoints(shakyY),
      smoothed: toPoints(smoothedY),
      reduction: before > 0 ? clamp((1 - after / before) * 100, 0, 99) : 0,
      residual: after,
      neededCrop: clamp((maxCorrection / (H / 2)) * 100, 0, 30),
    };
  }, [smoothness, seed]);

  const path = (pts: { x: number; y: number }[]) =>
    pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

  const head = Math.round(progress * (N - 1));
  const correction = (smoothed[head].y - shaky[head].y) * 0.55;
  const cropX = (W * crop) / 200;
  const cropY = (H * crop) / 200;
  const scale = 100 / Math.max(1, 100 - crop);
  const edgesCovered = crop >= neededCrop;

  // Background grid: rigid shift for Position, locally warped for Subspace.
  const gridLines = useMemo(() => {
    const lines: string[] = [];
    const warp = (x: number, y: number) => {
      if (method === "position") return { x, y: y + correction };
      const falloff = Math.sin((x / W) * Math.PI) * Math.sin((y / H) * Math.PI);
      return {
        x: x + Math.sin(y / 26 + progress * 6) * 3.2 * falloff * (smoothness / 100),
        y: y + correction * (0.35 + 0.65 * falloff),
      };
    };
    for (let gx = 0; gx <= W; gx += 40) {
      const pts = Array.from({ length: 13 }, (_, i) => warp(gx, (i / 12) * H));
      lines.push(path(pts));
    }
    for (let gy = 0; gy <= H; gy += 36) {
      const pts = Array.from({ length: 17 }, (_, i) => warp((i / 16) * W, gy));
      lines.push(path(pts));
    }
    return lines;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [method, correction, progress, smoothness]);

  const apply = () => {
    const label =
      method === "subspace" ? "Subspace Warp" : "Position";
    onAdd?.(
      `Warp Stabilize · ${label} · smoothness ${smoothness}% · crop ${crop}% · scale ${scale.toFixed(2)}x`,
    );
    setStatus(`Applied · ${label} · shake reduced ${reduction.toFixed(0)}%`);
  };

  const analyze = () => {
    setSeed((s) => s + 1);
    setProgress(0);
    setStatus("Re-analyzed camera motion · ready to apply");
  };

  const reset = () => {
    setSmoothness(55);
    setCrop(8);
    setMethod("subspace");
    setStatus("Reset to defaults");
  };

  return (
    <section className="w-full rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-zinc-100">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[13px] font-semibold leading-tight">Warp Stabilize</h2>
          <p className="mt-0.5 text-[11px] leading-snug text-zinc-400">
            Smooth camera shake and crop the exposed edges.
          </p>
        </div>
        <span className="shrink-0 rounded border border-orange-400/40 bg-orange-400/10 px-1.5 py-0.5 text-[11px] font-semibold text-orange-300">
          -{reduction.toFixed(0)}% shake
        </span>
      </div>

      {/* Shaky vs smoothed camera path */}
      <div className="overflow-hidden rounded-md border border-zinc-800 bg-zinc-900">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="block h-auto w-full"
          role="img"
          aria-label={`Camera path chart. Shake reduced by ${reduction.toFixed(0)} percent with ${method === "subspace" ? "subspace warp" : "position"} stabilization.`}
        >
          <defs>
            <clipPath id="warp-frame">
              <rect x={cropX} y={cropY} width={W - cropX * 2} height={H - cropY * 2} />
            </clipPath>
          </defs>

          {/* Dimmed area removed by crop */}
          <rect x={0} y={0} width={W} height={H} fill="#09090b" />
          <g clipPath="url(#warp-frame)">
            <rect x={0} y={0} width={W} height={H} fill="#18181b" />
            {gridLines.map((d, i) => (
              <path key={i} d={d} fill="none" stroke="#3f3f46" strokeWidth={0.7} opacity={0.55} />
            ))}
            <path d={path(shaky)} fill="none" stroke="#fb7185" strokeWidth={1.6} opacity={0.85} />
            <path
              d={path(smoothed)}
              fill="none"
              stroke="#fb923c"
              strokeWidth={2.4}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>

          {/* Crop frame */}
          <rect
            x={cropX}
            y={cropY}
            width={W - cropX * 2}
            height={H - cropY * 2}
            fill="none"
            stroke="#e4e4e7"
            strokeWidth={1.2}
            strokeDasharray="5 4"
          />

          {/* Playhead + path markers */}
          <line
            x1={shaky[head].x}
            y1={0}
            x2={shaky[head].x}
            y2={H}
            stroke="#fafafa"
            strokeWidth={1}
            opacity={0.35}
          />
          <line
            x1={shaky[head].x}
            y1={shaky[head].y}
            x2={smoothed[head].x}
            y2={smoothed[head].y}
            stroke="#a1a1aa"
            strokeWidth={1}
            strokeDasharray="2 2"
          />
          <circle cx={shaky[head].x} cy={shaky[head].y} r={3.4} fill="#fb7185" stroke="#09090b" strokeWidth={1.2} />
          <circle cx={smoothed[head].x} cy={smoothed[head].y} r={4} fill="#fb923c" stroke="#09090b" strokeWidth={1.2} />
        </svg>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-zinc-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded bg-rose-400" /> Shaky path
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded bg-orange-400" /> Smoothed path
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-3.5 rounded-[2px] border border-dashed border-zinc-300" /> Crop frame
        </span>
        <button
          type="button"
          onClick={() => setPlaying((p) => !p)}
          aria-label={playing ? "Pause path preview" : "Play path preview"}
          className="ml-auto rounded border border-zinc-700 bg-zinc-900 px-2 py-1 font-semibold text-zinc-200 transition hover:border-zinc-500"
        >
          {playing ? "Pause" : "Play"}
        </button>
      </div>

      {/* Method */}
      <div className="mt-4">
        <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
          Method
        </div>
        <div className="grid grid-cols-2 gap-1 rounded-md border border-zinc-800 bg-zinc-900 p-1" role="group" aria-label="Stabilization method">
          {(
            [
              ["subspace", "Subspace Warp"],
              ["position", "Position"],
            ] as [Method, string][]
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={method === value}
              onClick={() => setMethod(value)}
              className={
                method === value
                  ? "rounded bg-orange-400 px-2 py-1.5 text-[12px] font-semibold text-zinc-950 transition"
                  : "rounded px-2 py-1.5 text-[12px] font-semibold text-zinc-300 transition hover:bg-zinc-800"
              }
            >
              {label}
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-[11px] leading-snug text-zinc-500">
          {method === "subspace"
            ? "Warps regions of the frame independently. Best for rolling shutter and wobble."
            : "Shifts the whole frame only. Preserves geometry, needs more crop on strong shake."}
        </p>
      </div>

      {/* Sliders */}
      <div className="mt-4 space-y-3">
        <div>
          <div className="mb-1 flex items-center justify-between text-[12px]">
            <label htmlFor="warp-smoothness" className="font-medium text-zinc-200">
              Smoothness
            </label>
            <span className="rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-[11px] text-orange-300">
              {smoothness}%
            </span>
          </div>
          <input
            id="warp-smoothness"
            type="range"
            min={0}
            max={100}
            step={1}
            value={smoothness}
            onChange={(e) => setSmoothness(Number(e.target.value))}
            className="w-full accent-orange-400"
          />
          <div className="flex justify-between text-[10px] text-zinc-500">
            <span>Natural motion</span>
            <span>Locked off</span>
          </div>
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between text-[12px]">
            <label htmlFor="warp-crop" className="font-medium text-zinc-200">
              Crop
            </label>
            <span className="rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-[11px] text-orange-300">
              {crop}% · {scale.toFixed(2)}x scale
            </span>
          </div>
          <input
            id="warp-crop"
            type="range"
            min={0}
            max={30}
            step={1}
            value={crop}
            onChange={(e) => setCrop(Number(e.target.value))}
            className="w-full accent-orange-400"
          />
          <div className="flex justify-between text-[10px] text-zinc-500">
            <span>No crop</span>
            <span>More crop, softer image</span>
          </div>
        </div>
      </div>

      {/* Readouts */}
      <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-md border border-zinc-800 bg-zinc-900 px-1 py-2">
          <dt className="text-[10px] uppercase tracking-wide text-zinc-500">Residual</dt>
          <dd className="mt-0.5 text-[13px] font-semibold text-zinc-100">
            {residual.toFixed(1)} px
          </dd>
        </div>
        <div className="rounded-md border border-zinc-800 bg-zinc-900 px-1 py-2">
          <dt className="text-[10px] uppercase tracking-wide text-zinc-500">Crop needed</dt>
          <dd className="mt-0.5 text-[13px] font-semibold text-zinc-100">
            {neededCrop.toFixed(0)}%
          </dd>
        </div>
        <div className="rounded-md border border-zinc-800 bg-zinc-900 px-1 py-2">
          <dt className="text-[10px] uppercase tracking-wide text-zinc-500">Edges</dt>
          <dd
            className={
              edgesCovered
                ? "mt-0.5 text-[13px] font-semibold text-emerald-400"
                : "mt-0.5 text-[13px] font-semibold text-rose-400"
            }
          >
            {edgesCovered ? "Covered" : "Exposed"}
          </dd>
        </div>
      </dl>
      {!edgesCovered && (
        <p className="mt-2 text-[11px] leading-snug text-rose-300">
          Crop is below the {neededCrop.toFixed(0)}% needed at this smoothness — blank
          edges may appear. Raise crop or lower smoothness.
        </p>
      )}

      <div className="mt-4 flex gap-2">
        <button
          type="button"
          onClick={apply}
          className="flex-1 rounded-md bg-orange-400 px-3 py-2 text-[13px] font-semibold text-zinc-950 transition hover:bg-orange-300 active:scale-[0.98]"
        >
          Apply stabilize
        </button>
        <button
          type="button"
          onClick={analyze}
          className="rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-[13px] font-semibold text-zinc-100 transition hover:border-zinc-500"
        >
          Analyze
        </button>
        <button
          type="button"
          onClick={reset}
          className="rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-[13px] font-semibold text-zinc-100 transition hover:border-zinc-500"
        >
          Reset
        </button>
      </div>
      <p className="mt-2 text-[11px] text-zinc-500" role="status">
        {status}
      </p>
    </section>
  );
}
