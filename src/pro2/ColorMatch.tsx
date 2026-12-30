import { useEffect, useMemo, useRef, useState } from "react";

type Analysis = {
  r: number;
  g: number;
  b: number;
  hex: string;
  luminance: number; // 0-255
  kelvin: number; // approx colour temperature
  tempScore: number; // -100 cool .. +100 warm
  tintScore: number; // -100 magenta .. +100 green
  saturation: number; // 0-100 %
};

type Slot = { url: string; name: string; analysis: Analysis | null } | null;
type Sliders = { exposure: number; temp: number; tint: number; saturation: number };

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round = (v: number) => Math.round(v);

function analyzeImage(url: string): Promise<Analysis> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      try {
        const size = 64;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return reject(new Error("Canvas unavailable"));
        ctx.drawImage(img, 0, 0, size, size);
        const data = ctx.getImageData(0, 0, size, size).data;
        let r = 0, g = 0, b = 0, sat = 0, n = 0;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] < 128) continue;
          const pr = data[i], pg = data[i + 1], pb = data[i + 2];
          r += pr; g += pg; b += pb;
          const mx = Math.max(pr, pg, pb), mn = Math.min(pr, pg, pb);
          sat += mx === 0 ? 0 : (mx - mn) / mx;
          n++;
        }
        if (!n) return reject(new Error("No visible pixels"));
        r /= n; g /= n; b /= n;
        const hex =
          "#" + [r, g, b].map((v) => round(v).toString(16).padStart(2, "0")).join("").toUpperCase();
        const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        // Warm images carry more red than blue; map R/B ratio to an approx Kelvin.
        const ratio = (b + 1) / (r + 1);
        const kelvin = round(clamp(6500 * Math.pow(ratio, 0.9), 2500, 10000) / 50) * 50;
        const tempScore = clamp(((r - b) / 255) * 220, -100, 100);
        const tintScore = clamp(((g - (r + b) / 2) / 255) * 300, -100, 100);
        resolve({
          r: round(r), g: round(g), b: round(b), hex,
          luminance: round(luminance), kelvin,
          tempScore: round(tempScore), tintScore: round(tintScore),
          saturation: round((sat / n) * 100),
        });
      } catch (e) {
        reject(e instanceof Error ? e : new Error("Analysis failed"));
      }
    };
    img.onerror = () => reject(new Error("Could not load image"));
    img.src = url;
  });
}

/** Approximate white-balance / tint correction with plain CSS filter functions. */
function buildFilter(s: Sliders): string {
  const brightness = Math.pow(2, s.exposure / 100); // +/-100 = +/-1 stop
  const saturate = clamp(1 + s.saturation / 100, 0, 3);
  const t = s.temp / 100; // + warm, - cool
  const sepia = t > 0 ? t * 0.45 : Math.abs(t) * 0.22;
  const tempHue = t > 0 ? -t * 10 : Math.abs(t) * 22; // warm toward amber, cool toward blue
  const tintHue = (s.tint / 100) * 14; // + green, - magenta
  const contrast = 1 + Math.abs(s.tint) / 100 * 0.04;
  return [
    `brightness(${brightness.toFixed(3)})`,
    `contrast(${contrast.toFixed(3)})`,
    `saturate(${saturate.toFixed(3)})`,
    `sepia(${sepia.toFixed(3)})`,
    `hue-rotate(${(tempHue + tintHue).toFixed(1)}deg)`,
  ].join(" ");
}

function suggestedMatch(src: Analysis, ref: Analysis): Sliders {
  return {
    exposure: round(clamp(Math.log2((ref.luminance + 1) / (src.luminance + 1)) * 100, -100, 100)),
    temp: round(clamp(ref.tempScore - src.tempScore, -100, 100)),
    tint: round(clamp(ref.tintScore - src.tintScore, -100, 100)),
    saturation: round(clamp(ref.saturation - src.saturation, -100, 100)),
  };
}

const tempLabel = (a: Analysis) =>
  a.tempScore > 12 ? "Warm" : a.tempScore < -12 ? "Cool" : "Neutral";
const tintLabel = (a: Analysis) =>
  a.tintScore > 10 ? "Green" : a.tintScore < -10 ? "Magenta" : "Neutral";

function AnalysisCard({ title, a }: { title: string; a: Analysis }) {
  const rows: [string, string][] = [
    ["Average", `${a.hex}  ·  RGB ${a.r}, ${a.g}, ${a.b}`],
    ["Luminance", `${a.luminance} / 255`],
    ["Temperature", `~${a.kelvin}K · ${tempLabel(a)} (${a.tempScore > 0 ? "+" : ""}${a.tempScore})`],
    ["Tint", `${tintLabel(a)} (${a.tintScore > 0 ? "+" : ""}${a.tintScore})`],
    ["Saturation", `${a.saturation}%`],
  ];
  return (
    <div className="rounded-md border border-zinc-800 bg-zinc-900/70 p-3">
      <div className="mb-2 flex items-center gap-2">
        <span
          className="h-8 w-8 shrink-0 rounded border border-zinc-700"
          style={{ backgroundColor: a.hex }}
          aria-label={`Average colour ${a.hex}`}
        />
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-400">{title}</p>
          <p className="truncate text-sm font-semibold text-zinc-100">{a.hex}</p>
        </div>
      </div>
      <dl className="space-y-1">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-baseline justify-between gap-3 text-xs">
            <dt className="shrink-0 text-zinc-500">{k}</dt>
            <dd className="truncate text-right font-medium text-zinc-200">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export default function ColorMatch({ onAdd }: { onAdd?: (t: string) => void }) {
  const [source, setSource] = useState<Slot>(null);
  const [reference, setReference] = useState<Slot>(null);
  const [sliders, setSliders] = useState<Sliders>({ exposure: 0, temp: 0, tint: 0, saturation: 0 });
  const [split, setSplit] = useState(50);
  const [view, setView] = useState<"split" | "before" | "after">("split");
  const [error, setError] = useState("");
  const [added, setAdded] = useState(false);
  const urls = useRef<string[]>([]);

  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const filter = useMemo(() => buildFilter(sliders), [sliders]);
  const suggestion = useMemo(
    () =>
      source?.analysis && reference?.analysis
        ? suggestedMatch(source.analysis, reference.analysis)
        : null,
    [source, reference],
  );

  async function load(file: File | undefined, set: (s: Slot) => void) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please choose an image file.");
      return;
    }
    setError("");
    setAdded(false);
    const url = URL.createObjectURL(file);
    urls.current.push(url);
    set({ url, name: file.name, analysis: null });
    try {
      const analysis = await analyzeImage(url);
      set({ url, name: file.name, analysis });
    } catch {
      setError(`Could not analyse ${file.name}. Try a JPG or PNG.`);
    }
  }

  function autoMatch() {
    if (suggestion) {
      setSliders(suggestion);
      setView("split");
      setAdded(false);
    }
  }

  function add() {
    const text =
      `Color Match — exposure ${sliders.exposure}, temp ${sliders.temp}, ` +
      `tint ${sliders.tint}, saturation ${sliders.saturation} · filter: ${filter}` +
      (source?.analysis && reference?.analysis
        ? ` · source ${source.analysis.hex} ~${source.analysis.kelvin}K -> reference ${reference.analysis.hex} ~${reference.analysis.kelvin}K`
        : "");
    onAdd?.(text);
    setAdded(true);
  }

  const uploadBox = (
    label: string,
    hint: string,
    slot: Slot,
    set: (s: Slot) => void,
  ) => (
    <label
      className="group flex min-h-[132px] cursor-pointer flex-col items-center justify-center gap-1 overflow-hidden rounded-md border border-dashed border-zinc-700 bg-zinc-900/70 p-3 text-center transition hover:border-orange-400/70"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void load(e.dataTransfer.files?.[0], set);
      }}
    >
      <input
        type="file"
        accept="image/*"
        className="sr-only"
        aria-label={label}
        onChange={(e) => void load(e.target.files?.[0], set)}
      />
      {slot ? (
        <>
          <img loading="lazy" decoding="async" src={slot.url} alt={label} className="max-h-28 w-full rounded object-contain" />
          <span className="w-full truncate text-xs font-medium text-zinc-300">{slot.name}</span>
          <span className="text-[11px] text-zinc-500">
            {slot.analysis ? "Click or drop to replace" : "Analysing..."}
          </span>
        </>
      ) : (
        <>
          <span className="text-sm font-semibold text-zinc-100">{label}</span>
          <span className="text-xs text-zinc-500">{hint}</span>
          <span className="mt-1 rounded bg-zinc-800 px-2.5 py-1 text-xs font-semibold text-zinc-200 group-hover:bg-zinc-700">
            Upload image
          </span>
        </>
      )}
    </label>
  );

  const sliderRow = (
    key: keyof Sliders,
    label: string,
    left: string,
    right: string,
  ) => (
    <div key={key}>
      <div className="mb-1 flex items-baseline justify-between">
        <label htmlFor={`cm-${key}`} className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
          {label}
        </label>
        <span className="flex items-center gap-2">
          {suggestion && (
            <span className="text-[11px] text-zinc-500">
              suggested {suggestion[key] > 0 ? "+" : ""}{suggestion[key]}
            </span>
          )}
          <span className="min-w-9 text-right text-sm font-semibold tabular-nums text-zinc-100">
            {sliders[key] > 0 ? "+" : ""}{sliders[key]}
          </span>
        </span>
      </div>
      <input
        id={`cm-${key}`}
        type="range"
        min={-100}
        max={100}
        step={1}
        value={sliders[key]}
        onChange={(e) => {
          setSliders((s) => ({ ...s, [key]: Number(e.target.value) }));
          setAdded(false);
        }}
        className="w-full accent-orange-400"
      />
      <div className="flex justify-between text-[11px] text-zinc-500">
        <span>{left}</span>
        <span>{right}</span>
      </div>
    </div>
  );

  return (
    <section className="rounded-lg border border-zinc-800 bg-zinc-950 p-4 text-zinc-100">
      <header className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">Color Match</h2>
          <p className="text-xs text-zinc-400">
            Match a source image to a reference look by average colour, temperature and tint.
          </p>
        </div>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={autoMatch}
            disabled={!suggestion}
            className="rounded bg-orange-400 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-orange-300 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Auto match
          </button>
          <button
            type="button"
            onClick={() => { setSliders({ exposure: 0, temp: 0, tint: 0, saturation: 0 }); setAdded(false); }}
            className="rounded border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-200 transition hover:border-zinc-500"
          >
            Reset
          </button>
        </div>
      </header>

      {error && (
        <p role="alert" className="mb-3 rounded border border-red-900 bg-red-950/60 px-3 py-2 text-xs text-red-200">
          {error}
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        {uploadBox("Source image", "The image to correct", source, setSource)}
        {uploadBox("Reference image", "The look to match", reference, setReference)}
      </div>

      {(source?.analysis || reference?.analysis) && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {source?.analysis && <AnalysisCard title="Source analysis" a={source.analysis} />}
          {reference?.analysis && <AnalysisCard title="Reference analysis" a={reference.analysis} />}
        </div>
      )}

      {suggestion && source?.analysis && reference?.analysis && (
        <p className="mt-3 rounded border border-zinc-800 bg-zinc-900/70 px-3 py-2 text-xs text-zinc-300">
          Difference: luminance {source.analysis.luminance} to {reference.analysis.luminance},
          temperature ~{source.analysis.kelvin}K to ~{reference.analysis.kelvin}K,
          tint {source.analysis.tintScore} to {reference.analysis.tintScore},
          saturation {source.analysis.saturation}% to {reference.analysis.saturation}%.
          Press Auto match, then fine-tune below.
        </p>
      )}

      <div className="mt-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
            Before / after preview
          </h3>
          <div className="flex overflow-hidden rounded border border-zinc-700" role="group" aria-label="Preview mode">
            {(["before", "split", "after"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setView(m)}
                aria-pressed={view === m}
                className={`px-2.5 py-1 text-xs font-semibold capitalize transition ${
                  view === m ? "bg-orange-400 text-zinc-950" : "bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        {source ? (
          <>
            <div className="relative overflow-hidden rounded-md border border-zinc-800 bg-black">
              <img loading="lazy" decoding="async"
                src={source.url}
                alt="Source before colour match"
                className="block max-h-[420px] w-full object-contain"
                draggable={false}
              />
              {view !== "before" && (
                <img loading="lazy" decoding="async"
                  src={source.url}
                  alt="Source after colour match"
                  className="absolute inset-0 h-full w-full object-contain"
                  style={{
                    filter,
                    clipPath: view === "split" ? `inset(0 0 0 ${split}%)` : undefined,
                  }}
                  draggable={false}
                />
              )}
              {view === "split" && (
                <div
                  className="pointer-events-none absolute inset-y-0 w-px bg-orange-400"
                  style={{ left: `${split}%` }}
                />
              )}
              <span className="absolute left-2 top-2 rounded bg-black/70 px-2 py-0.5 text-[11px] font-semibold text-zinc-100">
                Before
              </span>
              <span className="absolute right-2 top-2 rounded bg-black/70 px-2 py-0.5 text-[11px] font-semibold text-zinc-100">
                After
              </span>
            </div>
            {view === "split" && (
              <div className="mt-2 flex items-center gap-3">
                <label htmlFor="cm-split" className="shrink-0 text-xs text-zinc-400">
                  Compare
                </label>
                <input
                  id="cm-split"
                  type="range"
                  min={0}
                  max={100}
                  value={split}
                  onChange={(e) => setSplit(Number(e.target.value))}
                  className="w-full accent-orange-400"
                />
                <span className="min-w-9 text-right text-xs tabular-nums text-zinc-400">{split}%</span>
              </div>
            )}
          </>
        ) : (
          <div className="flex min-h-[160px] items-center justify-center rounded-md border border-zinc-800 bg-zinc-900/50 px-4 text-center text-sm text-zinc-500">
            Upload a source image to preview the match here.
          </div>
        )}
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {sliderRow("exposure", "Exposure", "Darker", "Brighter")}
        {sliderRow("temp", "Temperature", "Cool / blue", "Warm / amber")}
        {sliderRow("tint", "Tint", "Magenta", "Green")}
        {sliderRow("saturation", "Saturation", "Muted", "Vivid")}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={add}
          disabled={!source}
          className="rounded bg-orange-400 px-3.5 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-orange-300 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {added ? "Added" : "Add color match"}
        </button>
        <code className="min-w-0 flex-1 truncate rounded border border-zinc-800 bg-zinc-900 px-2.5 py-2 text-[11px] text-zinc-400" title={filter}>
          filter: {filter}
        </code>
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-zinc-500">
        Temperature and tint are approximated with CSS filter functions, so the preview is a close
        grade rather than a true white-balance transform. Kelvin values are estimates from the
        average colour.
      </p>
    </section>
  );
}
