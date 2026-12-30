import { useId, useMemo, useState } from "react";

type MatteMode = "none" | "alpha" | "alpha-inverted" | "luma" | "luma-inverted";
type ViewMode = "result" | "matte";
type Backdrop = "dark" | "checker" | "light";

const MODES: { id: MatteMode; label: string; short: string; hint: string }[] = [
  { id: "none", label: "No Matte", short: "None", hint: "Fill layer is fully visible. No track matte applied." },
  { id: "alpha", label: "Alpha Matte", short: "Alpha", hint: "Uses the transparency (alpha channel) of the layer above. Matte colour does not matter." },
  { id: "alpha-inverted", label: "Alpha Inverted Matte", short: "Alpha Inv.", hint: "Inverts the alpha channel: the fill shows everywhere except where the matte layer is opaque." },
  { id: "luma", label: "Luma Matte", short: "Luma", hint: "Uses brightness of the layer above. White = fully visible, black = fully transparent, grey = partial." },
  { id: "luma-inverted", label: "Luma Inverted Matte", short: "Luma Inv.", hint: "Inverts brightness: bright matte areas hide the fill, dark areas reveal it." },
];

const FILLS: { id: string; label: string; stops: [string, string, string]; glow: string }[] = [
  { id: "sunset", label: "Sunset", stops: ["#f59e0b", "#ef4444", "#7c3aed"], glow: "#fbbf24" },
  { id: "ocean", label: "Ocean", stops: ["#22d3ee", "#2563eb", "#0f766e"], glow: "#67e8f9" },
  { id: "neon", label: "Neon", stops: ["#a3e635", "#06b6d4", "#d946ef"], glow: "#e879f9" },
  { id: "ember", label: "Ember", stops: ["#fde68a", "#f97316", "#991b1b"], glow: "#fdba74" },
];

function wrapText(text: string, maxChars: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return ["ATLAS"];
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (next.length > maxChars && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
    if (lines.length === 3) break;
  }
  if (line && lines.length < 3) lines.push(line);
  return lines.slice(0, 3);
}

export default function TrackMatte({ onAdd }: { onAdd?: (t: string) => void }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [mode, setMode] = useState<MatteMode>("alpha");
  const [view, setView] = useState<ViewMode>("result");
  const [text, setText] = useState("ATLAS");
  const [fontSize, setFontSize] = useState(118);
  const [tracking, setTracking] = useState(2);
  const [feather, setFeather] = useState(0);
  const [luminance, setLuminance] = useState(255);
  const [fillId, setFillId] = useState("sunset");
  const [backdrop, setBackdrop] = useState<Backdrop>("dark");
  const [added, setAdded] = useState(false);

  const fill = FILLS.find((f) => f.id === fillId) ?? FILLS[0];
  const activeMode = MODES.find((m) => m.id === mode) ?? MODES[0];
  const isLuma = mode === "luma" || mode === "luma-inverted";
  const isInverted = mode === "alpha-inverted" || mode === "luma-inverted";

  const lines = useMemo(
    () => wrapText(text || "ATLAS", Math.max(4, Math.floor(560 / (fontSize * 0.58)))),
    [text, fontSize],
  );
  const longest = Math.max(...lines.map((l) => l.length), 1);
  const effectiveSize = Math.min(fontSize, 580 / (longest * 0.62 + tracking * 0.04));
  const lineHeight = effectiveSize * 1.04;
  const startY = 180 - ((lines.length - 1) * lineHeight) / 2;

  // Grey value painted into the mask for the matte text.
  // Alpha: always opaque. Luma: the luminance itself. Inverted modes flip it.
  const maskTextGrey =
    mode === "alpha" ? 255 : mode === "alpha-inverted" ? 0 : mode === "luma" ? luminance : 255 - luminance;
  const maskTextFill = `rgb(${maskTextGrey},${maskTextGrey},${maskTextGrey})`;

  const matteShapes = (
    <>
      {(isInverted || view === "matte") && (
        <rect x={-40} y={-40} width={720} height={440} fill={isInverted ? "#ffffff" : "#000000"} />
      )}
      {lines.map((line, i) => (
        <text
          key={i}
          x={320}
          y={startY + i * lineHeight}
          textAnchor="middle"
          dominantBaseline="central"
          fontFamily="Arial, Helvetica, sans-serif"
          fontWeight={900}
          fontSize={effectiveSize}
          letterSpacing={tracking}
          fill={maskTextFill}
        >
          {line}
        </text>
      ))}
    </>
  );

  const handleAdd = () => {
    const summary =
      `Track Matte (${activeMode.label}): matte text "${text.trim() || "ATLAS"}", ` +
      `fill ${fill.label}, feather ${feather}px` +
      (isLuma ? `, matte luminance ${luminance}` : "") +
      `, font size ${Math.round(effectiveSize)}px, tracking ${tracking}px`;
    onAdd?.(summary);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1800);
  };

  const sliderRow = (
    label: string,
    value: number,
    setValue: (n: number) => void,
    min: number,
    max: number,
    unit: string,
    disabled = false,
  ) => (
    <label className={`block ${disabled ? "opacity-40" : ""}`}>
      <span className="mb-1 flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-zinc-400">
        <span>{label}</span>
        <span className="font-mono normal-case tracking-normal text-zinc-200">
          {value}
          {unit}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        disabled={disabled}
        onChange={(e) => setValue(Number(e.target.value))}
        className="w-full accent-violet-500"
      />
    </label>
  );

  return (
    <section className="w-full max-w-xl space-y-4 rounded-2xl border border-zinc-800 bg-zinc-950 p-4 text-zinc-100 shadow-xl">
      <style>{`
        @keyframes tm-pan-${uid} { 0% { transform: translateX(-90px); } 50% { transform: translateX(90px); } 100% { transform: translateX(-90px); } }
        @keyframes tm-drift-${uid} { 0% { transform: translate(0, 0) scale(1); } 50% { transform: translate(70px, -34px) scale(1.18); } 100% { transform: translate(0, 0) scale(1); } }
        @keyframes tm-drift2-${uid} { 0% { transform: translate(0, 0) scale(1.1); } 50% { transform: translate(-80px, 26px) scale(0.92); } 100% { transform: translate(0, 0) scale(1.1); } }
        .tm-pan-${uid} { animation: tm-pan-${uid} 9s ease-in-out infinite; }
        .tm-drift-${uid} { animation: tm-drift-${uid} 7s ease-in-out infinite; }
        .tm-drift2-${uid} { animation: tm-drift2-${uid} 11s ease-in-out infinite; }
      `}</style>

      <header className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold tracking-wide">Track Matte</h2>
          <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">
            After Effects style TrkMat: the layer above cuts a hole in the fill layer below it.
          </p>
        </div>
        <div className="flex shrink-0 overflow-hidden rounded-lg border border-zinc-800 text-[11px] font-medium">
          {(["result", "matte"] as ViewMode[]).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setView(v)}
              className={`px-2.5 py-1.5 capitalize transition-colors ${
                view === v ? "bg-violet-600 text-white" : "bg-zinc-900 text-zinc-400 hover:text-zinc-100"
              }`}
            >
              {v}
            </button>
          ))}
        </div>
      </header>

      {/* Preview */}
      <div
        className="relative overflow-hidden rounded-xl border border-zinc-800"
        style={
          backdrop === "checker"
            ? {
                backgroundImage:
                  "repeating-conic-gradient(#3f3f46 0% 25%, #27272a 0% 50%)",
                backgroundSize: "20px 20px",
              }
            : { backgroundColor: backdrop === "light" ? "#e4e4e7" : "#09090b" }
        }
      >
        <svg viewBox="0 0 640 360" className="block aspect-video w-full" role="img" aria-label="Track matte preview">
          <defs>
            <linearGradient id={`tm-grad-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={fill.stops[0]} />
              <stop offset="52%" stopColor={fill.stops[1]} />
              <stop offset="100%" stopColor={fill.stops[2]} />
            </linearGradient>
            <radialGradient id={`tm-glow-${uid}`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={fill.glow} stopOpacity="0.95" />
              <stop offset="100%" stopColor={fill.glow} stopOpacity="0" />
            </radialGradient>
            <filter id={`tm-feather-${uid}`} x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation={feather / 2} />
            </filter>
            <mask id={`tm-mask-${uid}`} maskUnits="userSpaceOnUse" x={0} y={0} width={640} height={360}>
              <g filter={feather > 0 ? `url(#tm-feather-${uid})` : undefined}>{matteShapes}</g>
            </mask>
          </defs>

          {view === "matte" && mode !== "none" ? (
            <g filter={feather > 0 ? `url(#tm-feather-${uid})` : undefined}>{matteShapes}</g>
          ) : (
            <g mask={mode === "none" ? undefined : `url(#tm-mask-${uid})`}>
              {/* Video-like animated gradient fill */}
              <g className={`tm-pan-${uid}`}>
                <rect x={-160} y={-40} width={960} height={440} fill={`url(#tm-grad-${uid})`} />
              </g>
              <circle className={`tm-drift-${uid}`} cx={180} cy={110} r={170} fill={`url(#tm-glow-${uid})`} />
              <circle className={`tm-drift2-${uid}`} cx={500} cy={270} r={200} fill={`url(#tm-glow-${uid})`} opacity={0.75} />
              <rect x={0} y={286} width={640} height={74} fill="#000000" opacity={0.18} />
              <rect x={0} y={0} width={640} height={46} fill="#ffffff" opacity={0.1} />
            </g>
          )}
        </svg>
        <span className="absolute left-2 top-2 rounded bg-black/60 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-zinc-200">
          {view === "matte" && mode !== "none" ? "Matte channel" : activeMode.label}
        </span>
        <span className="absolute bottom-2 right-2 rounded bg-black/60 px-2 py-0.5 font-mono text-[10px] text-zinc-300">
          feather {feather}px
        </span>
      </div>

      {/* AE-style layer stack */}
      <div className="overflow-hidden rounded-xl border border-zinc-800 text-xs">
        <div className="grid grid-cols-[1.4rem_1fr_auto] items-center gap-2 bg-zinc-900 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
          <span>#</span>
          <span>Layer Name</span>
          <span>TrkMat</span>
        </div>
        <div className="grid grid-cols-[1.4rem_1fr_auto] items-center gap-2 border-t border-zinc-800/70 bg-zinc-900/50 px-3 py-2">
          <span className="font-mono text-zinc-500">1</span>
          <span className="truncate">
            <span className="mr-2 inline-block h-2.5 w-2.5 rounded-sm bg-zinc-100 align-middle" />
            Matte Text — “{text.trim() || "ATLAS"}”
          </span>
          <span className="text-zinc-500">source</span>
        </div>
        <div className="grid grid-cols-[1.4rem_1fr_auto] items-center gap-2 border-t border-zinc-800/70 px-3 py-2">
          <span className="font-mono text-zinc-500">2</span>
          <span className="truncate">
            <span
              className="mr-2 inline-block h-2.5 w-2.5 rounded-sm align-middle"
              style={{ background: `linear-gradient(135deg, ${fill.stops[0]}, ${fill.stops[2]})` }}
            />
            Fill — {fill.label} video
          </span>
          <span className="rounded bg-violet-600/20 px-2 py-0.5 font-medium text-violet-300">{activeMode.short}</span>
        </div>
        <div className="grid grid-cols-[1.4rem_1fr_auto] items-center gap-2 border-t border-zinc-800/70 bg-zinc-900/50 px-3 py-2">
          <span className="font-mono text-zinc-500">3</span>
          <span className="truncate text-zinc-400">Background — {backdrop}</span>
          <span className="text-zinc-500">—</span>
        </div>
      </div>

      {/* Matte type */}
      <div>
        <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-zinc-400">Matte Type</p>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`rounded-lg border px-2 py-2 text-left text-[11px] font-medium leading-tight transition-colors ${
                mode === m.id
                  ? "border-violet-500 bg-violet-600/20 text-violet-200"
                  : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-700 hover:text-zinc-100"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-500">{activeMode.hint}</p>
      </div>

      {/* Matte text + fill */}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-400">Matte Text</span>
          <input
            type="text"
            value={text}
            maxLength={42}
            onChange={(e) => setText(e.target.value)}
            placeholder="ATLAS"
            className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm font-semibold uppercase tracking-wide text-zinc-100 outline-none placeholder:text-zinc-600 focus:border-violet-500"
          />
        </label>
        <div>
          <span className="mb-1 block text-[11px] font-medium uppercase tracking-wider text-zinc-400">Fill Video</span>
          <div className="flex gap-1.5">
            {FILLS.map((f) => (
              <button
                key={f.id}
                type="button"
                title={f.label}
                aria-label={`Fill ${f.label}`}
                onClick={() => setFillId(f.id)}
                className={`h-9 flex-1 rounded-lg border transition-transform ${
                  fillId === f.id ? "border-white scale-[1.03]" : "border-zinc-800 hover:border-zinc-600"
                }`}
                style={{ background: `linear-gradient(135deg, ${f.stops[0]}, ${f.stops[1]}, ${f.stops[2]})` }}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Sliders */}
      <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
        {sliderRow("Feather", feather, setFeather, 0, 40, "px")}
        {sliderRow("Matte Luminance", luminance, setLuminance, 0, 255, "", !isLuma)}
        {sliderRow("Font Size", fontSize, setFontSize, 40, 170, "px")}
        {sliderRow("Tracking", tracking, setTracking, 0, 24, "px")}
      </div>
      {!isLuma && mode !== "none" && (
        <p className="-mt-2 text-[11px] text-zinc-500">
          Luminance is locked in Alpha modes — alpha mattes read transparency, not brightness. Switch to a Luma mode to use it.
        </p>
      )}

      {/* Backdrop + add */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex overflow-hidden rounded-lg border border-zinc-800 text-[11px] font-medium">
          {(["dark", "checker", "light"] as Backdrop[]).map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => setBackdrop(b)}
              className={`px-2.5 py-1.5 capitalize transition-colors ${
                backdrop === b ? "bg-zinc-700 text-white" : "bg-zinc-900 text-zinc-400 hover:text-zinc-100"
              }`}
            >
              {b}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={handleAdd}
          className="ml-auto rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-violet-500 active:bg-violet-700"
        >
          {added ? "Added" : "Add Track Matte"}
        </button>
      </div>
    </section>
  );
}
