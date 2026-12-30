import { useEffect, useRef, useState } from "react";

type Layer = {
  id: string;
  name: string;
  z: number; // larger = farther from camera, negative = foreground
  visible: boolean;
  color: string;
};

type AnimMode = "none" | "dolly" | "pan" | "drift";

const INITIAL_LAYERS: Layer[] = [
  { id: "bg", name: "Background", z: 420, visible: true, color: "#38bdf8" },
  { id: "mid", name: "Midground", z: 200, visible: true, color: "#818cf8" },
  { id: "subject", name: "Subject", z: 0, visible: true, color: "#ff8a50" },
  { id: "title", name: "Title Text", z: -90, visible: true, color: "#facc15" },
  { id: "fg", name: "Foreground", z: -210, visible: true, color: "#34d399" },
];

const FOCAL = 800;

function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  unit = "",
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
        <span>{label}</span>
        <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[11px] normal-case tracking-normal text-zinc-100">
          {Math.round(value)}
          {unit}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-orange-400"
      />
    </label>
  );
}

export default function Camera3D({ onAdd }: { onAdd?: (t: string) => void }) {
  const [layers, setLayers] = useState<Layer[]>(INITIAL_LAYERS);
  const [selected, setSelected] = useState<string>("subject");
  const [camX, setCamX] = useState(0);
  const [camY, setCamY] = useState(0);
  const [camZ, setCamZ] = useState(0);
  const [lightAngle, setLightAngle] = useState(45);
  const [lightIntensity, setLightIntensity] = useState(65);
  const [anim, setAnim] = useState<AnimMode>("none");
  const [playing, setPlaying] = useState(false);
  const rafRef = useRef<number | null>(null);

  // Animated camera moves (looping, ping-pong) like AE keyframed camera.
  useEffect(() => {
    if (!playing || anim === "none") return;
    const start = performance.now();
    const tick = (now: number) => {
      const t = ((now - start) % 4800) / 4800; // 0..1
      const p = t < 0.5 ? t * 2 : 2 - t * 2; // ping-pong 0..1..0
      const ease = p * p * (3 - 2 * p);
      if (anim === "dolly") {
        setCamZ(-260 + ease * 560);
        setCamX(0);
        setCamY(0);
      } else if (anim === "pan") {
        setCamX(-170 + ease * 340);
        setCamZ(60);
        setCamY(0);
      } else {
        setCamX(Math.sin(ease * Math.PI * 2) * 120);
        setCamY(Math.cos(ease * Math.PI * 2) * 55);
        setCamZ(ease * 220);
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [playing, anim]);

  const stopAnim = () => {
    setPlaying(false);
    setAnim("none");
  };

  const startAnim = (mode: AnimMode) => {
    setAnim(mode);
    setPlaying(true);
  };

  const resetCamera = () => {
    stopAnim();
    setCamX(0);
    setCamY(0);
    setCamZ(0);
    setLightAngle(45);
    setLightIntensity(65);
  };

  const applyPreset = (name: string) => {
    stopAnim();
    if (name === "Push In") {
      setCamX(0); setCamY(0); setCamZ(320);
    } else if (name === "Wide") {
      setCamX(0); setCamY(0); setCamZ(-320);
    } else if (name === "Pan Left") {
      setCamX(-170); setCamY(0); setCamZ(80);
    } else if (name === "Low Angle") {
      setCamX(40); setCamY(130); setCamZ(140);
    }
  };

  const updateLayer = (id: string, patch: Partial<Layer>) =>
    setLayers((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)));

  // Parallax projection: nearer layers (small/negative Z) move and scale more.
  const layerTransform = (z: number) => {
    const distance = Math.max(220, FOCAL + z - camZ);
    const scale = FOCAL / distance;
    const dx = -camX * scale * 0.55;
    const dy = -camY * scale * 0.55;
    return `translate3d(${dx}px, ${dy}px, 0) scale(${scale})`;
  };

  // Light position on a circle around the frame; 0deg = right, 90deg = top.
  const rad = (lightAngle * Math.PI) / 180;
  const lightX = 50 + Math.cos(rad) * 55;
  const lightY = 50 - Math.sin(rad) * 55;
  const shadowX = -Math.cos(rad) * 26;
  const shadowY = Math.sin(rad) * 18 + 10;

  const renderLayerContent = (id: string) => {
    switch (id) {
      case "bg":
        return (
          <div className="absolute inset-0 bg-gradient-to-b from-sky-950 via-indigo-950 to-zinc-950">
            <div className="absolute right-[18%] top-[14%] h-14 w-14 rounded-full bg-amber-100/90 blur-[1px]" />
            {[
              [12, 18], [28, 10], [44, 22], [62, 12], [78, 26], [88, 14], [20, 34], [70, 36],
            ].map(([x, y], i) => (
              <span
                key={i}
                className="absolute h-1 w-1 rounded-full bg-white/80"
                style={{ left: `${x}%`, top: `${y}%` }}
              />
            ))}
          </div>
        );
      case "mid":
        return (
          <svg className="absolute inset-0 h-full w-full" viewBox="0 0 800 450" preserveAspectRatio="none">
            <path d="M0 450 L0 300 L140 190 L260 280 L400 150 L540 270 L660 180 L800 290 L800 450 Z" fill="#312e81" opacity="0.9" />
            <path d="M0 450 L0 360 L180 270 L340 350 L520 250 L680 340 L800 280 L800 450 Z" fill="#1e1b4b" />
          </svg>
        );
      case "subject":
        return (
          <div className="absolute inset-0 flex items-end justify-center pb-[16%]">
            <div
              className="flex flex-col items-center"
              style={{ filter: `drop-shadow(${shadowX}px ${shadowY}px 18px rgba(0,0,0,0.65))` }}
            >
              <div className="h-20 w-20 rounded-full bg-gradient-to-br from-orange-300 to-orange-500 ring-4 ring-white/20" />
              <div className="mt-3 h-28 w-36 rounded-t-[3rem] bg-gradient-to-b from-zinc-700 to-zinc-900 ring-1 ring-white/15" />
            </div>
          </div>
        );
      case "title":
        return (
          <div className="absolute inset-x-0 top-[9%] text-center">
            <div className="text-4xl font-black tracking-[0.22em] text-white drop-shadow-[0_4px_18px_rgba(0,0,0,0.8)]">
              ATLAS
            </div>
            <div className="mt-1 text-[11px] font-semibold uppercase tracking-[0.35em] text-orange-300">
              Medical Preparation
            </div>
          </div>
        );
      case "fg":
        return (
          <div className="absolute inset-0">
            <div className="absolute -left-10 bottom-0 h-[72%] w-24 rotate-6 rounded-full bg-black/70 blur-md" />
            <div className="absolute -right-10 bottom-0 h-[78%] w-28 -rotate-6 rounded-full bg-black/70 blur-md" />
            <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/85 to-transparent" />
          </div>
        );
      default:
        return null;
    }
  };

  // Side-view (top-down) depth map: camera on the left, far layers on the right.
  const axisPct = (worldZ: number) => Math.min(100, Math.max(0, ((worldZ + 800) / 1400) * 100));

  const addToTimeline = () => {
    const layerSummary = layers
      .filter((l) => l.visible)
      .map((l) => `${l.name} Z${l.z}`)
      .join(", ");
    onAdd?.(
      `2.5D Camera Rig — Cam X${Math.round(camX)} Y${Math.round(camY)} Z${Math.round(camZ)}, ` +
        `Light ${Math.round(lightAngle)}deg/${Math.round(lightIntensity)}%, Layers: ${layerSummary}`
    );
  };

  return (
    <div className="w-full rounded-xl border border-zinc-800 bg-zinc-950 p-4 text-zinc-100">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold">2.5D Camera</h3>
          <p className="text-[11px] text-zinc-400">Layers at Z depth with camera parallax and light</p>
        </div>
        <button
          type="button"
          onClick={resetCamera}
          className="rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-200 hover:border-zinc-500"
        >
          Reset
        </button>
      </div>

      {/* Parallax preview */}
      <div className="relative aspect-video w-full select-none overflow-hidden rounded-lg border border-zinc-800 bg-black">
        {[...layers]
          .sort((a, b) => b.z - a.z)
          .filter((l) => l.visible)
          .map((l) => (
            <div
              key={l.id}
              className="absolute -inset-[18%]"
              style={{
                transform: layerTransform(l.z),
                outline: selected === l.id ? `1.5px dashed ${l.color}` : "none",
                outlineOffset: "-6px",
              }}
            >
              {renderLayerContent(l.id)}
            </div>
          ))}

        {/* Light wash */}
        <div
          className="pointer-events-none absolute inset-0 mix-blend-screen"
          style={{
            background: `radial-gradient(circle at ${lightX}% ${lightY}%, rgba(255,214,150,${(lightIntensity / 100) * 0.55}) 0%, transparent 55%)`,
          }}
        />
        {/* Light source marker */}
        <div
          className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-300 shadow-[0_0_14px_5px_rgba(252,211,77,0.55)]"
          style={{
            left: `${Math.min(97, Math.max(3, lightX))}%`,
            top: `${Math.min(94, Math.max(6, lightY))}%`,
          }}
        />
        <div className="absolute bottom-2 left-2 rounded bg-black/60 px-2 py-0.5 font-mono text-[10px] text-zinc-200">
          CAM X{Math.round(camX)} Y{Math.round(camY)} Z{Math.round(camZ)}
        </div>
        <div className="absolute bottom-2 right-2 rounded bg-black/60 px-2 py-0.5 font-mono text-[10px] text-amber-200">
          LIGHT {Math.round(lightAngle)}deg
        </div>
      </div>

      {/* Depth map (side view) */}
      <div className="relative mt-3 h-12 rounded-lg border border-zinc-800 bg-zinc-900/70 px-3">
        <div className="absolute left-3 right-3 top-1/2 h-px -translate-y-1/2 bg-zinc-700" />
        <div
          className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
          style={{ left: `calc(12px + (100% - 24px) * ${axisPct(-800 + camZ) / 100})` }}
          title="Camera"
        >
          <svg width="18" height="14" viewBox="0 0 18 14" className="text-orange-400">
            <rect x="1" y="3" width="10" height="8" rx="1.5" fill="currentColor" />
            <path d="M11 5.5 L17 3 L17 11 L11 8.5 Z" fill="currentColor" opacity="0.75" />
          </svg>
        </div>
        {layers.map((l) => (
          <button
            key={l.id}
            type="button"
            onClick={() => setSelected(l.id)}
            title={`${l.name} Z${l.z}`}
            className="absolute top-1/2 h-6 w-1 -translate-x-1/2 -translate-y-1/2 rounded"
            style={{
              left: `calc(12px + (100% - 24px) * ${axisPct(l.z) / 100})`,
              backgroundColor: l.color,
              opacity: l.visible ? 1 : 0.25,
              outline: selected === l.id ? "1.5px solid #fff" : "none",
            }}
          />
        ))}
        <span className="absolute bottom-0.5 left-3 text-[9px] uppercase tracking-wide text-zinc-500">Camera</span>
        <span className="absolute bottom-0.5 right-3 text-[9px] uppercase tracking-wide text-zinc-500">Far</span>
      </div>

      {/* Camera + light controls */}
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-[1fr_auto]">
        <div className="space-y-3">
          <Slider label="Camera X (pan)" value={camX} min={-200} max={200} onChange={(v) => { stopAnim(); setCamX(v); }} />
          <Slider label="Camera Y (tilt)" value={camY} min={-200} max={200} onChange={(v) => { stopAnim(); setCamY(v); }} />
          <Slider label="Camera Z (dolly)" value={camZ} min={-400} max={400} onChange={(v) => { stopAnim(); setCamZ(v); }} />
          <Slider label="Light angle" value={lightAngle} min={0} max={360} unit="deg" onChange={setLightAngle} />
          <Slider label="Light intensity" value={lightIntensity} min={0} max={100} unit="%" onChange={setLightIntensity} />
        </div>

        {/* Light angle dial */}
        <div className="flex flex-col items-center gap-1.5">
          <button
            type="button"
            aria-label="Light angle dial"
            className="relative h-28 w-28 shrink-0 rounded-full border border-zinc-700 bg-zinc-900"
            onPointerDown={(e) => {
              const rect = (e.currentTarget as HTMLButtonElement).getBoundingClientRect();
              const dx = e.clientX - (rect.left + rect.width / 2);
              const dy = e.clientY - (rect.top + rect.height / 2);
              let deg = (Math.atan2(-dy, dx) * 180) / Math.PI;
              if (deg < 0) deg += 360;
              setLightAngle(Math.round(deg));
            }}
          >
            <span className="absolute left-1/2 top-1/2 h-8 w-8 -translate-x-1/2 -translate-y-1/2 rounded-md bg-zinc-700" />
            <span
              className="absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-300 shadow-[0_0_12px_4px_rgba(252,211,77,0.55)]"
              style={{
                left: `${50 + Math.cos(rad) * 40}%`,
                top: `${50 - Math.sin(rad) * 40}%`,
              }}
            />
          </button>
          <span className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
            Light {Math.round(lightAngle)}deg
          </span>
        </div>
      </div>

      {/* Presets + animated moves */}
      <div className="mt-4 flex flex-wrap gap-1.5">
        {["Push In", "Wide", "Pan Left", "Low Angle"].map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => applyPreset(p)}
            className="rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-200 hover:border-orange-400 hover:text-orange-300"
          >
            {p}
          </button>
        ))}
        <span className="mx-1 hidden h-6 w-px bg-zinc-800 sm:block" />
        {(
          [
            ["dolly", "Play Dolly"],
            ["pan", "Play Pan"],
            ["drift", "Play Drift"],
          ] as [AnimMode, string][]
        ).map(([mode, label]) => (
          <button
            key={mode}
            type="button"
            onClick={() => (playing && anim === mode ? stopAnim() : startAnim(mode))}
            className={`rounded-md border px-2.5 py-1.5 text-[11px] font-semibold ${
              playing && anim === mode
                ? "border-orange-400 bg-orange-400/15 text-orange-300"
                : "border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-orange-400 hover:text-orange-300"
            }`}
          >
            {playing && anim === mode ? "Stop" : label}
          </button>
        ))}
      </div>

      {/* Layer Z depth list */}
      <div className="mt-4 space-y-1.5">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
          Layer depth (Z)
        </div>
        {layers.map((l) => (
          <div
            key={l.id}
            className={`flex items-center gap-2.5 rounded-lg border px-2.5 py-2 ${
              selected === l.id ? "border-zinc-500 bg-zinc-900" : "border-zinc-800 bg-zinc-900/50"
            }`}
          >
            <button
              type="button"
              onClick={() => setSelected(l.id)}
              className="flex min-w-0 flex-1 items-center gap-2 text-left"
            >
              <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: l.color }} />
              <span className={`truncate text-xs font-semibold ${l.visible ? "text-zinc-100" : "text-zinc-500 line-through"}`}>
                {l.name}
              </span>
            </button>
            <input
              type="range"
              min={-300}
              max={600}
              step={10}
              value={l.z}
              aria-label={`${l.name} Z depth`}
              onChange={(e) => updateLayer(l.id, { z: Number(e.target.value) })}
              className="w-28 shrink-0 accent-orange-400 sm:w-36"
            />
            <span className="w-14 shrink-0 text-right font-mono text-[11px] text-zinc-300">
              Z {l.z}
            </span>
            <button
              type="button"
              onClick={() => updateLayer(l.id, { visible: !l.visible })}
              className={`shrink-0 rounded px-1.5 py-1 text-[10px] font-semibold ${
                l.visible ? "bg-zinc-800 text-zinc-200" : "bg-zinc-900 text-zinc-500"
              }`}
            >
              {l.visible ? "Shown" : "Hidden"}
            </button>
          </div>
        ))}
        <p className="text-[10px] text-zinc-500">
          Negative Z sits in front of the subject, positive Z falls behind it. Nearer layers shift more when the camera moves.
        </p>
      </div>

      <button
        type="button"
        onClick={addToTimeline}
        className="mt-4 w-full rounded-lg bg-orange-400 px-4 py-2.5 text-sm font-bold text-zinc-950 transition hover:bg-orange-300 active:scale-[0.99]"
      >
        Add Camera Rig to Timeline
      </button>
    </div>
  );
}
