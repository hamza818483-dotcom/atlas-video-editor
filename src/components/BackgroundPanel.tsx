import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";

// Editor-local UI primitives (adapted from lms-1 shadcn/lucide imports).
const Glyph=(g:string)=>({className=''}:any)=><span aria-hidden="true" className={className}>{g}</span>;
const Droplets=Glyph('💧'),Layers=Glyph('▤'),PaintBucket=Glyph('🪣'),ImageIcon=Glyph('🖼'),ArrowDown=Glyph('↓'),ArrowUp=Glyph('↑'),Check=Glyph('✓'),Copy=Glyph('⧉'),Dices=Glyph('⚄'),Shuffle=Glyph('⇄'),Trash2=Glyph('🗑'),Upload=Glyph('⬆'),Wand2=Glyph('✦'),RotateCcw=Glyph('↺'),Plus=Glyph('+');
const cn=(...parts:any[])=>parts.filter(Boolean).join(' ');
function Button({variant:_v,size:_s,className='',...props}:any){return <button type="button" className={'btn2 '+className} {...props}/>}
function Input({className='',...props}:React.InputHTMLAttributes<HTMLInputElement>){return <input className={'field '+className} {...props}/>}
function Label({className='',...props}:any){return <label className={'text-sm font-medium '+className} {...props}/>}
function Slider({value,onValueChange,min=0,max=100,step=1,className='',...props}:{value?:number|number[];onValueChange?:(v:number[])=>void;min?:number;max?:number;step?:number;className?:string;[k:string]:any}){return <input type="range" className={'atlas-range w-full '+className} value={Array.isArray(value)?value[0]:value} min={min} max={max} step={step} onChange={e=>onValueChange?.([Number(e.target.value)])} {...props}/>}
function Switch({checked,onCheckedChange,className='',...props}:{checked?:boolean;onCheckedChange?:(v:boolean)=>void;className?:string;[k:string]:any}){return <input type="checkbox" role="switch" className={'h-4 w-4 accent-[#FF8A50] '+className} checked={!!checked} onChange={e=>onCheckedChange?.(e.target.checked)} {...props}/>}


/**
 * BackgroundPanel — background picker for the ATLAS video editor canvas.
 *
 * Four background kinds:
 *  - "blur"     : blurred copy of the source frame/image (classic
 *                 vertical-video fill), with amount / brightness /
 *                 saturation / scale controls.
 *  - "gradient" : linear or radial gradient, 2–3 stops, angle control,
 *                 preset library and a random harmonious generator.
 *  - "solid"    : flat colour with swatches + custom picker.
 *  - "image"    : uploaded or URL image, fit / position / dim controls.
 *
 * The config is a plain serialisable object. `getBackgroundStyle` /
 * `backgroundToCss` turn it into CSS, and `<BackgroundLayer>` renders it
 * as an absolutely-positioned layer behind the canvas content.
 * Standalone: not wired into App — the editor page owns the state.
 */

export type BackgroundKind = "blur" | "gradient" | "solid" | "image";
export type GradientType = "linear" | "radial";
export type ImageFit = "cover" | "contain" | "fill";

export interface BackgroundConfig {
  kind: BackgroundKind;
  /** Blur */
  blurAmount: number; // px, 0–80
  blurBrightness: number; // %, 30–130
  blurSaturation: number; // %, 0–200
  blurScale: number; // %, 100–160 (hides blurred edges)
  /** Gradient */
  gradientType: GradientType;
  gradientFrom: string;
  gradientVia: string;
  useGradientVia: boolean;
  gradientTo: string;
  gradientAngle: number; // deg, linear only
  /** Solid */
  solidColor: string;
  /** Image */
  imageUrl: string;
  imageFit: ImageFit;
  imagePositionX: number; // %, 0–100
  imagePositionY: number; // %, 0–100
  /** Shared dim overlay (image + blur), 0–80 % black */
  overlayOpacity: number;
}

export const DEFAULT_BACKGROUND: BackgroundConfig = {
  kind: "blur",
  blurAmount: 32,
  blurBrightness: 82,
  blurSaturation: 120,
  blurScale: 118,
  gradientType: "linear",
  gradientFrom: "#064e3b",
  gradientVia: "#059669",
  useGradientVia: false,
  gradientTo: "#0f172a",
  gradientAngle: 135,
  solidColor: "#0f172a",
  imageUrl: "",
  imageFit: "cover",
  imagePositionX: 50,
  imagePositionY: 50,
  overlayOpacity: 0,
};

const SOLID_SWATCHES = [
  "#000000", "#0f172a", "#1e293b", "#334155", "#ffffff", "#f8fafc",
  "#064e3b", "#059669", "#065f46", "#14532d", "#7c2d12", "#991b1b",
  "#831843", "#581c87", "#1e3a8a", "#0c4a6e", "#713f12", "#3f3f46",
];

interface GradientPreset {
  name: string;
  from: string;
  via?: string;
  to: string;
  angle: number;
}

export const GRADIENT_PRESETS: GradientPreset[] = [
  { name: "ATLAS Emerald", from: "#064e3b", via: "#059669", to: "#022c22", angle: 135 },
  { name: "Midnight", from: "#0f172a", to: "#1e3a8a", angle: 160 },
  { name: "Sunset", from: "#f59e0b", via: "#ef4444", to: "#7c2d12", angle: 120 },
  { name: "Ocean", from: "#0ea5e9", to: "#1e40af", angle: 180 },
  { name: "Violet Night", from: "#4c1d95", via: "#7c3aed", to: "#111827", angle: 145 },
  { name: "Rose", from: "#fda4af", via: "#f43f5e", to: "#881337", angle: 130 },
  { name: "Forest", from: "#14532d", to: "#052e16", angle: 170 },
  { name: "Gold Dark", from: "#713f12", via: "#a16207", to: "#1c1917", angle: 140 },
  { name: "Ice", from: "#e0f2fe", to: "#38bdf8", angle: 180 },
  { name: "Peach", from: "#ffedd5", via: "#fdba74", to: "#f97316", angle: 125 },
  { name: "Slate", from: "#475569", to: "#0f172a", angle: 155 },
  { name: "Crimson", from: "#991b1b", to: "#450a0a", angle: 150 },
];

/* ------------------------------------------------------------------ */
/* Colour helpers + gradient generator                                 */
/* ------------------------------------------------------------------ */

const clamp = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, v));

export const isHexColor = (v: string) => /^#[0-9a-fA-F]{6}$/.test(v.trim());

const hslToHex = (h: number, s: number, l: number): string => {
  const hue = ((h % 360) + 360) % 360;
  const sat = clamp(s, 0, 100) / 100;
  const lig = clamp(l, 0, 100) / 100;
  const c = (1 - Math.abs(2 * lig - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lig - c / 2;
  const [r, g, b] =
    hue < 60 ? [c, x, 0] :
    hue < 120 ? [x, c, 0] :
    hue < 180 ? [0, c, x] :
    hue < 240 ? [0, x, c] :
    hue < 300 ? [x, 0, c] : [c, 0, x];
  const to255 = (v: number) =>
    Math.round((v + m) * 255).toString(16).padStart(2, "0");
  return `#${to255(r)}${to255(g)}${to255(b)}`;
};

export type GradientScheme = "analogous" | "complementary" | "triadic" | "mono";

/**
 * Random harmonious gradient. Hues follow a colour scheme around a random
 * base hue; lightness goes dark → mid → darker so white text stays readable.
 */
export function generateGradient(
  scheme: GradientScheme = (["analogous", "complementary", "triadic", "mono"] as const)[
    Math.floor(Math.random() * 4)
  ],
): Pick<BackgroundConfig, "gradientFrom" | "gradientVia" | "useGradientVia" | "gradientTo" | "gradientAngle" | "gradientType"> {
  const base = Math.floor(Math.random() * 360);
  const offsets: Record<GradientScheme, [number, number, number]> = {
    analogous: [0, 32, 64],
    complementary: [0, 24, 180],
    triadic: [0, 120, 240],
    mono: [0, 0, 0],
  };
  const [o1, o2, o3] = offsets[scheme];
  const sat = 55 + Math.floor(Math.random() * 30); // 55–84
  return {
    gradientType: Math.random() < 0.22 ? "radial" : "linear",
    gradientFrom: hslToHex(base + o1, sat, 16 + Math.random() * 10),
    gradientVia: hslToHex(base + o2, sat, 34 + Math.random() * 12),
    useGradientVia: true,
    gradientTo: hslToHex(base + o3, sat, 10 + Math.random() * 10),
    gradientAngle: Math.floor(Math.random() * 24) * 15,
  };
}

/* ------------------------------------------------------------------ */
/* Config → CSS                                                        */
/* ------------------------------------------------------------------ */

export function gradientCss(cfg: BackgroundConfig): string {
  const stops = cfg.useGradientVia
    ? `${cfg.gradientFrom} 0%, ${cfg.gradientVia} 52%, ${cfg.gradientTo} 100%`
    : `${cfg.gradientFrom} 0%, ${cfg.gradientTo} 100%`;
  return cfg.gradientType === "radial"
    ? `radial-gradient(circle at 50% 38%, ${stops})`
    : `linear-gradient(${cfg.gradientAngle}deg, ${stops})`;
}

/**
 * Inline style for the background layer. `sourceUrl` is the frame/image a
 * "blur" background is derived from (falls back to the image URL, then to
 * the gradient so the canvas is never blank).
 */
export function getBackgroundStyle(
  cfg: BackgroundConfig,
  sourceUrl?: string,
): CSSProperties {
  switch (cfg.kind) {
    case "solid":
      return { backgroundColor: cfg.solidColor };
    case "gradient":
      return { backgroundImage: gradientCss(cfg) };
    case "image":
      return cfg.imageUrl
        ? {
            backgroundImage: `url("${cfg.imageUrl}")`,
            backgroundSize: cfg.imageFit === "fill" ? "100% 100%" : cfg.imageFit,
            backgroundPosition: `${cfg.imagePositionX}% ${cfg.imagePositionY}%`,
            backgroundRepeat: "no-repeat",
            backgroundColor: "#0f172a",
          }
        : { backgroundImage: gradientCss(cfg) };
    case "blur":
    default: {
      const src = sourceUrl || cfg.imageUrl;
      return src
        ? {
            backgroundImage: `url("${src}")`,
            backgroundSize: "cover",
            backgroundPosition: "center",
            filter: `blur(${cfg.blurAmount}px) brightness(${cfg.blurBrightness}%) saturate(${cfg.blurSaturation}%)`,
            transform: `scale(${cfg.blurScale / 100})`,
          }
        : { backgroundImage: gradientCss(cfg), filter: `blur(${Math.min(cfg.blurAmount, 24)}px)`, transform: "scale(1.08)" };
    }
  }
}

/** Copyable CSS declaration block for the current background. */
export function backgroundToCss(cfg: BackgroundConfig, sourceUrl?: string): string {
  const style = getBackgroundStyle(cfg, sourceUrl);
  const lines = Object.entries(style).map(([key, value]) => {
    const prop = key.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
    return `  ${prop}: ${String(value)};`;
  });
  if ((cfg.kind === "image" || cfg.kind === "blur") && cfg.overlayOpacity > 0) {
    lines.push(`  /* dim overlay: rgba(0, 0, 0, ${(cfg.overlayOpacity / 100).toFixed(2)}) */`);
  }
  return `.background {\n${lines.join("\n")}\n}`;
}

/** Renders the configured background as a fill layer. Parent must be relative + overflow-hidden. */
export function BackgroundLayer({
  config,
  sourceUrl,
  className = "",
}: {
  config: BackgroundConfig;
  sourceUrl?: string;
  className?: string;
}) {
  return (
    <div className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`} aria-hidden="true">
      <div className="absolute inset-0" style={getBackgroundStyle(config, sourceUrl)} />
      {(config.kind === "image" || config.kind === "blur") && config.overlayOpacity > 0 && (
        <div
          className="absolute inset-0 bg-black"
          style={{ opacity: config.overlayOpacity / 100 }}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Small controls                                                      */
/* ------------------------------------------------------------------ */

function SliderRow({
  label,
  value,
  min,
  max,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  unit: string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1 flex items-center justify-between text-xs font-medium muted">
        {label}
        <span className="tabular-nums text-ink-primary">
          {value}
          {unit}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-emerald-600"
        aria-label={label}
      />
    </label>
  );
}

function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <label className="block min-w-0 flex-1">
      <span className="mb-1 block text-xs font-medium muted">{label}</span>
      <span className="flex items-center gap-2 rounded-lg border border-border bg-surface p-1.5">
        <input
          type="color"
          value={isHexColor(value) ? value : "#000000"}
          onChange={(e) => onChange(e.target.value)}
          className="h-7 w-9 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0"
          aria-label={`${label} colour`}
        />
        <input
          type="text"
          value={draft}
          spellCheck={false}
          onChange={(e) => {
            setDraft(e.target.value);
            if (isHexColor(e.target.value)) onChange(e.target.value.trim().toLowerCase());
          }}
          onBlur={() => setDraft(value)}
          className="w-full min-w-0 bg-transparent font-mono text-xs uppercase outline-none"
          aria-label={`${label} hex`}
        />
      </span>
    </label>
  );
}

/* ------------------------------------------------------------------ */
/* Panel                                                               */
/* ------------------------------------------------------------------ */

export interface BackgroundPanelProps {
  value?: BackgroundConfig;
  defaultValue?: Partial<BackgroundConfig>;
  onChange?: (config: BackgroundConfig) => void;
  /** Frame/image the blur background is derived from (e.g. video poster). */
  sourceUrl?: string;
  /** Called with the raw File when the user uploads an image background. */
  onImageFile?: (file: File) => void;
  className?: string;
}

const KIND_TABS: { kind: BackgroundKind; label: string; icon: typeof Droplets }[] = [
  { kind: "blur", label: "Blur", icon: Droplets },
  { kind: "gradient", label: "Gradient", icon: Layers },
  { kind: "solid", label: "Solid", icon: PaintBucket },
  { kind: "image", label: "Image", icon: ImageIcon },
];

export function BackgroundPanel({
  value,
  defaultValue,
  onChange,
  sourceUrl,
  onImageFile,
  className = "",
}: BackgroundPanelProps) {
  const [internal, setInternal] = useState<BackgroundConfig>({
    ...DEFAULT_BACKGROUND,
    ...defaultValue,
  });
  const cfg = value ?? internal;
  const [copied, setCopied] = useState(false);
  const [scheme, setScheme] = useState<GradientScheme>("analogous");
  const fileRef = useRef<HTMLInputElement>(null);
  const blobRef = useRef<string>("");

  const update = (patch: Partial<BackgroundConfig>) => {
    const next = { ...cfg, ...patch };
    if (!value) setInternal(next);
    onChange?.(next);
  };

  // Revoke the object URL we created for an uploaded image on unmount.
  useEffect(
    () => () => {
      if (blobRef.current) URL.revokeObjectURL(blobRef.current);
    },
    [],
  );

  const cssText = useMemo(() => backgroundToCss(cfg, sourceUrl), [cfg, sourceUrl]);

  const copyCss = async () => {
    try {
      await navigator.clipboard.writeText(cssText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard unavailable — CSS stays visible below for manual copy */
    }
  };

  const handleImageFile = (file: File | undefined) => {
    if (!file) return;
    if (blobRef.current) URL.revokeObjectURL(blobRef.current);
    const url = URL.createObjectURL(file);
    blobRef.current = url;
    onImageFile?.(file);
    update({ kind: "image", imageUrl: url });
  };

  const applyPreset = (p: GradientPreset) =>
    update({
      kind: "gradient",
      gradientType: "linear",
      gradientFrom: p.from,
      gradientVia: p.via ?? p.to,
      useGradientVia: Boolean(p.via),
      gradientTo: p.to,
      gradientAngle: p.angle,
    });

  return (
    <section
      className={`w-full rounded-2xl border border-border bg-surface p-4 text-ink-primary shadow-sm ${className}`}
      aria-label="Background"
    >
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold">Background</h3>
        <span className="text-xs capitalize muted">{cfg.kind}</span>
      </div>

      {/* Live preview */}
      <div className="relative mb-3 aspect-video w-full overflow-hidden rounded-xl border border-border bg-slate-900">
        <BackgroundLayer config={cfg} sourceUrl={sourceUrl} />
        <span className="absolute inset-0 flex items-center justify-center text-xs font-semibold tracking-wide text-white/90 drop-shadow">
          Preview
        </span>
      </div>

      {/* Kind tabs */}
      <div className="mb-4 grid grid-cols-4 gap-1 rounded-xl bg-muted p-1" role="tablist" aria-label="Background type">
        {KIND_TABS.map(({ kind, label, icon: Icon }) => (
          <button
            key={kind}
            type="button"
            role="tab"
            aria-selected={cfg.kind === kind}
            onClick={() => update({ kind })}
            className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-medium transition-colors ${
              cfg.kind === kind
                ? "bg-surface text-ink-primary shadow-sm"
                : "muted hover:text-ink-primary"
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Blur */}
      {cfg.kind === "blur" && (
        <div className="space-y-3">
          {!sourceUrl && !cfg.imageUrl && (
            <p className="rounded-lg bg-muted px-3 py-2 text-xs muted">
              No source frame yet — the gradient is blurred as a stand-in.
              Add a video/image and its frame will be blurred instead.
            </p>
          )}
          <SliderRow label="Blur amount" value={cfg.blurAmount} min={0} max={80} unit="px"
            onChange={(v) => update({ blurAmount: v })} />
          <SliderRow label="Brightness" value={cfg.blurBrightness} min={30} max={130} unit="%"
            onChange={(v) => update({ blurBrightness: v })} />
          <SliderRow label="Saturation" value={cfg.blurSaturation} min={0} max={200} unit="%"
            onChange={(v) => update({ blurSaturation: v })} />
          <SliderRow label="Scale (edge cover)" value={cfg.blurScale} min={100} max={160} unit="%"
            onChange={(v) => update({ blurScale: v })} />
          <SliderRow label="Dim overlay" value={cfg.overlayOpacity} min={0} max={80} unit="%"
            onChange={(v) => update({ overlayOpacity: v })} />
        </div>
      )}

      {/* Gradient */}
      {cfg.kind === "gradient" && (
        <div className="space-y-3">
          <div className="flex gap-2">
            <ColorField label="From" value={cfg.gradientFrom}
              onChange={(v) => update({ gradientFrom: v })} />
            {cfg.useGradientVia && (
              <ColorField label="Via" value={cfg.gradientVia}
                onChange={(v) => update({ gradientVia: v })} />
            )}
            <ColorField label="To" value={cfg.gradientTo}
              onChange={(v) => update({ gradientTo: v })} />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-lg bg-muted p-0.5" role="group" aria-label="Gradient type">
              {(["linear", "radial"] as GradientType[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => update({ gradientType: t })}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize ${
                    cfg.gradientType === t
                      ? "bg-surface text-ink-primary shadow-sm"
                      : "muted"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => update({ useGradientVia: !cfg.useGradientVia })}
              aria-pressed={cfg.useGradientVia}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                cfg.useGradientVia
                  ? "border-emerald-600/50 bg-emerald-600/10 text-emerald-700 dark:text-emerald-400"
                  : "border-border muted"
              }`}
            >
              Middle stop
            </button>
            <button
              type="button"
              onClick={() =>
                update({
                  gradientFrom: cfg.gradientTo,
                  gradientTo: cfg.gradientFrom,
                })
              }
              className="flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium muted hover:text-ink-primary"
            >
              <span aria-hidden="true">⇄</span> Reverse
            </button>
          </div>

          {cfg.gradientType === "linear" && (
            <SliderRow label="Angle" value={cfg.gradientAngle} min={0} max={360} unit="°"
              onChange={(v) => update({ gradientAngle: v })} />
          )}

          {/* Generator */}
          <div className="rounded-xl border border-dashed border-border p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold">
                <span aria-hidden="true">✦</span> Gradient generator
              </span>
              <select
                value={scheme}
                onChange={(e) => setScheme(e.target.value as GradientScheme)}
                className="rounded-md border border-border bg-surface px-1.5 py-1 text-xs capitalize"
                aria-label="Colour scheme"
              >
                {(["analogous", "complementary", "triadic", "mono"] as GradientScheme[]).map((s) => (
                  <option key={s} value={s} className="capitalize">{s}</option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => update({ kind: "gradient", ...generateGradient(scheme) })}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-700"
            >
              <span aria-hidden="true">⚄</span> Generate random gradient
            </button>
          </div>

          {/* Presets */}
          <div>
            <p className="mb-1.5 text-xs font-medium muted">Presets</p>
            <div className="grid grid-cols-6 gap-1.5">
              {GRADIENT_PRESETS.map((p) => (
                <button
                  key={p.name}
                  type="button"
                  title={p.name}
                  aria-label={`Gradient preset ${p.name}`}
                  onClick={() => applyPreset(p)}
                  className="h-9 rounded-lg border border-border/60 transition-transform hover:scale-105"
                  style={{
                    backgroundImage: `linear-gradient(${p.angle}deg, ${p.from}, ${p.via ? `${p.via}, ` : ""}${p.to})`,
                  }}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Solid */}
      {cfg.kind === "solid" && (
        <div className="space-y-3">
          <ColorField label="Colour" value={cfg.solidColor}
            onChange={(v) => update({ solidColor: v })} />
          <div className="grid grid-cols-9 gap-1.5">
            {SOLID_SWATCHES.map((c) => (
              <button
                key={c}
                type="button"
                title={c}
                aria-label={`Solid colour ${c}`}
                onClick={() => update({ solidColor: c })}
                className={`flex h-8 items-center justify-center rounded-lg border transition-transform hover:scale-105 ${
                  cfg.solidColor.toLowerCase() === c
                    ? "border-emerald-600 ring-2 ring-emerald-600/40"
                    : "border-border/60"
                }`}
                style={{ backgroundColor: c }}
              >
                {cfg.solidColor.toLowerCase() === c && (
                  <span aria-hidden="true">✓</span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Image */}
      {cfg.kind === "image" && (
        <div className="space-y-3">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              handleImageFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-700"
            >
              <span aria-hidden="true">⬆</span> Upload image
            </button>
            {cfg.imageUrl && (
              <button
                type="button"
                onClick={() => update({ imageUrl: "" })}
                className="flex items-center gap-1 rounded-lg border border-border px-3 py-2 text-sm font-medium muted hover:text-destructive"
                aria-label="Remove background image"
              >
                <span aria-hidden="true">🗑</span> Remove
              </button>
            )}
          </div>
          <label className="block">
            <span className="mb-1 block text-xs font-medium muted">
              …or image URL
            </span>
            <input
              type="url"
              value={cfg.imageUrl.startsWith("blob:") ? "" : cfg.imageUrl}
              placeholder="https://…"
              spellCheck={false}
              onChange={(e) => update({ imageUrl: e.target.value.trim() })}
              className="w-full rounded-lg border border-border bg-surface px-2.5 py-2 text-xs outline-none focus:ring-2 focus:ring-emerald-600/40"
            />
          </label>
          <div className="flex rounded-lg bg-muted p-0.5" role="group" aria-label="Image fit">
            {(["cover", "contain", "fill"] as ImageFit[]).map((fit) => (
              <button
                key={fit}
                type="button"
                onClick={() => update({ imageFit: fit })}
                className={`flex-1 rounded-md px-2.5 py-1.5 text-xs font-medium capitalize ${
                  cfg.imageFit === fit
                    ? "bg-surface text-ink-primary shadow-sm"
                    : "muted"
                }`}
              >
                {fit}
              </button>
            ))}
          </div>
          <SliderRow label="Position X" value={cfg.imagePositionX} min={0} max={100} unit="%"
            onChange={(v) => update({ imagePositionX: v })} />
          <SliderRow label="Position Y" value={cfg.imagePositionY} min={0} max={100} unit="%"
            onChange={(v) => update({ imagePositionY: v })} />
          <SliderRow label="Dim overlay" value={cfg.overlayOpacity} min={0} max={80} unit="%"
            onChange={(v) => update({ overlayOpacity: v })} />
        </div>
      )}

      {/* Generated CSS */}
      <div className="mt-4 rounded-xl bg-muted/60 p-3">
        <div className="mb-1.5 flex items-center justify-between">
          <span className="text-xs font-semibold muted">Generated CSS</span>
          <button
            type="button"
            onClick={copyCss}
            className="flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium muted hover:text-ink-primary"
          >
            {copied ? <span aria-hidden="true">✓</span> : <span aria-hidden="true">⧉</span>}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
        <pre className="max-h-28 overflow-auto whitespace-pre-wrap break-all font-mono text-[11px] leading-relaxed muted">
          {cssText}
        </pre>
      </div>
    </section>
  );
}

export default BackgroundPanel;
