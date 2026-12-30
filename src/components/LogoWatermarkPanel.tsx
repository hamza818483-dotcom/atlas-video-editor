import { useId, useMemo, useState, type CSSProperties } from "react";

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
 * Logo + text watermark settings panel with a live 16:9 preview.
 *
 * The panel only edits settings — it does not save or render the watermark
 * over real content. Apply the result anywhere (video overlay, image,
 * export) with the exported style generator:
 *
 *   const styles = getLogoWatermarkStyles(settings);
 *   <div style={styles.container}>
 *     <img src={settings.logoUrl || "/logo.png"} style={styles.logo} alt="" />
 *     <span style={styles.text}>{settings.watermarkText}</span>
 *   </div>
 *
 * The parent element must be `position: relative` (and ideally
 * `overflow: hidden`). `generateLogoWatermarkCss` returns the same rules
 * as a CSS string for non-React surfaces.
 */

export type LogoWatermarkCorner =
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right"
  | "center";

export interface LogoWatermarkSettings {
  enabled: boolean;
  logoUrl: string;
  corner: LogoWatermarkCorner;
  /** Horizontal inset from the chosen corner, % of container width (0–25). */
  offsetX: number;
  /** Vertical inset from the chosen corner, % of container height (0–25). */
  offsetY: number;
  /** Logo width, % of container width (4–40). */
  size: number;
  /** Logo + text opacity, 0–1. */
  opacity: number;
  /** Text shown under the logo. Empty string hides it. */
  watermarkText: string;
  /** Watermark text size in px (10–32). */
  textSize: number;
}

export const DEFAULT_LOGO_WATERMARK_SETTINGS: LogoWatermarkSettings = {
  enabled: true,
  logoUrl: "/logo.png",
  corner: "bottom-right",
  offsetX: 3,
  offsetY: 4,
  size: 14,
  opacity: 0.85,
  watermarkText: "ATLAS",
  textSize: 14,
};

const clamp = (value: number, min: number, max: number, fallback: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

/** Merge partial input over the defaults and clamp every numeric field. */
export function normalizeLogoWatermarkSettings(
  input?: Partial<LogoWatermarkSettings> | null,
): LogoWatermarkSettings {
  const d = DEFAULT_LOGO_WATERMARK_SETTINGS;
  const s = { ...d, ...(input ?? {}) };
  const corners: LogoWatermarkCorner[] = [
    "top-left",
    "top-right",
    "bottom-left",
    "bottom-right",
    "center",
  ];
  return {
    enabled: s.enabled !== false,
    logoUrl: typeof s.logoUrl === "string" ? s.logoUrl : d.logoUrl,
    corner: corners.includes(s.corner) ? s.corner : d.corner,
    offsetX: clamp(s.offsetX, 0, 25, d.offsetX),
    offsetY: clamp(s.offsetY, 0, 25, d.offsetY),
    size: clamp(s.size, 4, 40, d.size),
    opacity: clamp(s.opacity, 0, 1, d.opacity),
    watermarkText: typeof s.watermarkText === "string" ? s.watermarkText : "",
    textSize: clamp(s.textSize, 10, 32, d.textSize),
  };
}

export interface LogoWatermarkStyles {
  container: CSSProperties;
  logo: CSSProperties;
  text: CSSProperties;
}

/**
 * Pure style generator: settings in, ready-to-apply styles out.
 * When disabled, the container is `display: none`.
 */
export function getLogoWatermarkStyles(
  input?: Partial<LogoWatermarkSettings> | null,
): LogoWatermarkStyles {
  const s = normalizeLogoWatermarkSettings(input);
  const isRight = s.corner.endsWith("right");
  const isBottom = s.corner.startsWith("bottom");
  const isCenter = s.corner === "center";

  const container: CSSProperties = {
    position: "absolute",
    zIndex: 30,
    width: `${s.size}%`,
    display: s.enabled ? "flex" : "none",
    flexDirection: "column",
    gap: 4,
    alignItems: isCenter ? "center" : isRight ? "flex-end" : "flex-start",
    opacity: s.opacity,
    pointerEvents: "none",
    userSelect: "none",
    ...(isCenter
      ? {
          left: `calc(50% + ${s.offsetX}%)`,
          top: `calc(50% + ${s.offsetY}%)`,
          transform: "translate(-50%, -50%)",
        }
      : {
          [isRight ? "right" : "left"]: `${s.offsetX}%`,
          [isBottom ? "bottom" : "top"]: `${s.offsetY}%`,
        }),
  };

  return {
    container,
    logo: {
      display: "block",
      width: "100%",
      height: "auto",
      objectFit: "contain",
      filter: "drop-shadow(0 1px 3px rgba(0,0,0,0.35))",
    },
    text: {
      display: s.watermarkText.trim() ? "block" : "none",
      maxWidth: "100%",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      fontSize: s.textSize,
      fontWeight: 600,
      letterSpacing: "0.04em",
      lineHeight: 1.2,
      color: "#ffffff",
      textAlign: isCenter ? "center" : isRight ? "right" : "left",
      textShadow: "0 1px 3px rgba(0,0,0,0.45)",
    },
  };
}

const kebab = (key: string) => key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

const toCssBlock = (selector: string, style: CSSProperties) =>
  `${selector} {\n${Object.entries(style)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `  ${kebab(k)}: ${typeof v === "number" && k !== "zIndex" && k !== "opacity" && k !== "fontWeight" && k !== "lineHeight" ? `${v}px` : v};`)
    .join("\n")}\n}`;

/** Same styles as a CSS string, for exports / non-React overlays. */
export function generateLogoWatermarkCss(
  input?: Partial<LogoWatermarkSettings> | null,
  selector = ".logo-watermark",
): string {
  const styles = getLogoWatermarkStyles(input);
  return [
    toCssBlock(selector, styles.container),
    toCssBlock(`${selector} img`, styles.logo),
    toCssBlock(`${selector} span`, styles.text),
  ].join("\n\n");
}

const CORNERS: { value: LogoWatermarkCorner; label: string; dotClass: string }[] = [
  { value: "top-left", label: "Top left", dotClass: "left-1 top-1" },
  { value: "top-right", label: "Top right", dotClass: "right-1 top-1" },
  { value: "center", label: "Center", dotClass: "left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" },
  { value: "bottom-left", label: "Bottom left", dotClass: "bottom-1 left-1" },
  { value: "bottom-right", label: "Bottom right", dotClass: "bottom-1 right-1" },
];

export interface LogoWatermarkPanelProps {
  /** Controlled settings. Omit for uncontrolled use with `defaultValue`. */
  value?: LogoWatermarkSettings;
  defaultValue?: Partial<LogoWatermarkSettings>;
  onChange?: (settings: LogoWatermarkSettings) => void;
  showPreview?: boolean;
  className?: string;
}

export function LogoWatermarkPanel({
  value,
  defaultValue,
  onChange,
  showPreview = true,
  className,
}: LogoWatermarkPanelProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [internal, setInternal] = useState<LogoWatermarkSettings>(() =>
    normalizeLogoWatermarkSettings(defaultValue),
  );
  const settings = useMemo(
    () => normalizeLogoWatermarkSettings(value ?? internal),
    [value, internal],
  );
  const styles = useMemo(() => getLogoWatermarkStyles(settings), [settings]);

  const update = (patch: Partial<LogoWatermarkSettings>) => {
    const next = normalizeLogoWatermarkSettings({ ...settings, ...patch });
    if (value === undefined) setInternal(next);
    onChange?.(next);
  };

  const sliderRow = (
    label: string,
    display: string,
    sliderProps: {
      min: number;
      max: number;
      step: number;
      value: number;
      onValue: (v: number) => void;
    },
  ) => {
    const id = `${uid}-${label.replace(/\s+/g, "-").toLowerCase()}`;
    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor={id} className="text-sm">
            {label}
          </Label>
          <span className="text-xs tabular-nums muted">{display}</span>
        </div>
        <Slider
          id={id}
          min={sliderProps.min}
          max={sliderProps.max}
          step={sliderProps.step}
          value={[sliderProps.value]}
          disabled={!settings.enabled}
          onValueChange={([v]) => sliderProps.onValue(v)}
        />
      </div>
    );
  };

  return (
    <div className={cn("space-y-4 rounded-xl border bg-surface p-4 text-ink-primary", className)}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">Logo Watermark</p>
          <p className="text-xs muted">
            Logo position, size, opacity and watermark text.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => update({ ...DEFAULT_LOGO_WATERMARK_SETTINGS, logoUrl: settings.logoUrl })}
          >
            <span aria-hidden="true">↺</span>
            Reset
          </Button>
          <Switch
            id={`${uid}-enabled`}
            checked={settings.enabled}
            onCheckedChange={(enabled) => update({ enabled })}
            aria-label="Enable logo watermark"
          />
        </div>
      </div>

      {showPreview && (
        <div
          aria-hidden="true"
          className="relative aspect-video w-full overflow-hidden rounded-lg bg-neutral-800"
        >
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.14),transparent_55%)]" />
          <span className="absolute left-3 top-3 text-xs font-medium text-white/50">
            Preview
          </span>
          <div style={styles.container}>
            <img
              src={settings.logoUrl || "/logo.png"}
              alt=""
              style={styles.logo}
              onError={(e) => {
                const img = e.currentTarget;
                if (img.dataset.fallback) img.style.display = "none";
                else {
                  img.dataset.fallback = "1";
                  img.src = "/logo.png";
                }
              }}
            />
            <span style={styles.text}>{settings.watermarkText}</span>
          </div>
          {!settings.enabled && (
            <span className="absolute inset-0 flex items-center justify-center text-sm font-medium text-white/60">
              Watermark off
            </span>
          )}
        </div>
      )}

      <div className="space-y-1.5">
        <Label className="text-sm">Corner</Label>
        <div className="grid grid-cols-5 gap-2" role="group" aria-label="Watermark corner">
          {CORNERS.map((corner) => (
            <button
              key={corner.value}
              type="button"
              disabled={!settings.enabled}
              aria-pressed={settings.corner === corner.value}
              aria-label={corner.label}
              title={corner.label}
              onClick={() => update({ corner: corner.value })}
              className={cn(
                "relative aspect-video rounded-md border bg-muted/50 transition-colors disabled:opacity-50",
                settings.corner === corner.value
                  ? "border-primary ring-1 ring-primary"
                  : "border-border hover:border-muted-foreground/50",
              )}
            >
              <span
                className={cn(
                  "absolute h-2 w-3.5 rounded-[2px]",
                  corner.dotClass,
                  settings.corner === corner.value ? "bg-primary" : "bg-muted-foreground/60",
                )}
              />
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {sliderRow("Logo size", `${Math.round(settings.size)}%`, {
          min: 4,
          max: 40,
          step: 1,
          value: settings.size,
          onValue: (size) => update({ size }),
        })}
        {sliderRow("Opacity", `${Math.round(settings.opacity * 100)}%`, {
          min: 0,
          max: 100,
          step: 1,
          value: Math.round(settings.opacity * 100),
          onValue: (v) => update({ opacity: v / 100 }),
        })}
        {sliderRow("Horizontal offset", `${settings.offsetX}%`, {
          min: 0,
          max: 25,
          step: 0.5,
          value: settings.offsetX,
          onValue: (offsetX) => update({ offsetX }),
        })}
        {sliderRow("Vertical offset", `${settings.offsetY}%`, {
          min: 0,
          max: 25,
          step: 0.5,
          value: settings.offsetY,
          onValue: (offsetY) => update({ offsetY }),
        })}
      </div>

      <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
        <div className="space-y-1.5">
          <Label htmlFor={`${uid}-text`} className="text-sm">
            Watermark text
          </Label>
          <Input
            id={`${uid}-text`}
            value={settings.watermarkText}
            disabled={!settings.enabled}
            maxLength={60}
            placeholder="e.g. ATLAS — leave empty to hide"
            onChange={(e) => update({ watermarkText: e.target.value })}
          />
        </div>
        <div className="w-full sm:w-40">
          {sliderRow("Text size", `${Math.round(settings.textSize)}px`, {
            min: 10,
            max: 32,
            step: 1,
            value: settings.textSize,
            onValue: (textSize) => update({ textSize }),
          })}
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`${uid}-logo-url`} className="text-sm">
          Logo URL
        </Label>
        <Input
          id={`${uid}-logo-url`}
          value={settings.logoUrl}
          disabled={!settings.enabled}
          placeholder="/logo.png"
          onChange={(e) => update({ logoUrl: e.target.value })}
        />
      </div>
    </div>
  );
}

export default LogoWatermarkPanel;
