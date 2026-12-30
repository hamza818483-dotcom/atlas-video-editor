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
 * ProgressBarPanel — playback progress bar settings for the ATLAS video
 * editor canvas, with a live 16:9 preview.
 *
 * Four bar styles:
 *  - "thick"     : classic thick orange bar (the default).
 *  - "thin"      : slim minimal line.
 *  - "segmented" : evenly split segments that fill one by one.
 *  - "chapter"   : chapter-sized sections with labels; the current
 *                  chapter is highlighted as playback advances.
 *
 * Position (top / bottom edge, edge offset, side inset) and colours
 * (fill + track) are fully configurable. The panel only edits settings —
 * render the bar over real content with the exported renderer:
 *
 *   <div className="relative overflow-hidden">
 *     <video … />
 *     <ProgressBar settings={settings} progress={percentWatched} />
 *   </div>
 *
 * The parent element must be `position: relative` (and ideally
 * `overflow: hidden`). `progress` is 0–100. Standalone: not wired into
 * App — the editor page owns the state.
 */

export type ProgressBarStyle = "thick" | "thin" | "segmented" | "chapter";
export type ProgressBarPosition = "top" | "bottom";

export interface ProgressChapter {
  label: string;
  /** Chapter start as % of total duration (0–99). First chapter is 0. */
  start: number;
}

export interface ProgressBarSettings {
  enabled: boolean;
  style: ProgressBarStyle;
  position: ProgressBarPosition;
  /** Fill colour (hex). Default is the classic thick orange. */
  color: string;
  /** Unfilled track colour (hex, rendered at reduced opacity). */
  trackColor: string;
  /** Bar height in px (2–24). Switching style resets it to that style's norm. */
  thickness: number;
  /** Distance from the chosen top/bottom edge, px (0–64). */
  offset: number;
  /** Horizontal inset from each side, % of container width (0–10). */
  inset: number;
  /** Whole-bar opacity, 0–1. */
  opacity: number;
  rounded: boolean;
  /** Small "42%" pill next to the bar. */
  showPercentage: boolean;
  /** Chapter names under/over the bar (chapter style only). */
  showChapterLabel: boolean;
  /** Segment count (segmented style only, 3–40). */
  segments: number;
  /** Chapters (chapter style only, max 12, sorted by start). */
  chapters: ProgressChapter[];
}

export const DEFAULT_PROGRESS_CHAPTERS: ProgressChapter[] = [
  { label: "Intro", start: 0 },
  { label: "Concept", start: 25 },
  { label: "Example", start: 55 },
  { label: "Summary", start: 85 },
];

export const DEFAULT_PROGRESS_BAR_SETTINGS: ProgressBarSettings = {
  enabled: true,
  style: "thick",
  position: "bottom",
  color: "#f97316",
  trackColor: "#ffffff",
  thickness: 10,
  offset: 0,
  inset: 0,
  opacity: 1,
  rounded: false,
  showPercentage: false,
  showChapterLabel: true,
  segments: 12,
  chapters: DEFAULT_PROGRESS_CHAPTERS,
};

/** Thickness each style starts with when picked in the panel. */
export const PROGRESS_BAR_STYLE_THICKNESS: Record<ProgressBarStyle, number> = {
  thick: 10,
  thin: 4,
  segmented: 8,
  chapter: 8,
};

const COLOR_SWATCHES = [
  "#f97316", // orange (default)
  "#059669", // ATLAS emerald
  "#ef4444", // red
  "#7c3aed", // violet
  "#0ea5e9", // sky
  "#eab308", // gold
  "#ec4899", // pink
  "#ffffff", // white
];

const clamp = (value: number, min: number, max: number, fallback: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

const isHexColor = (v: unknown): v is string =>
  typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v.trim());

const hexToRgba = (hex: string, alpha: number): string => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
};

function normalizeChapters(input: unknown): ProgressChapter[] {
  if (!Array.isArray(input) || input.length === 0) {
    return DEFAULT_PROGRESS_CHAPTERS.map((c) => ({ ...c }));
  }
  const seen = new Set<number>();
  const chapters = input
    .filter((c): c is ProgressChapter => Boolean(c) && typeof c === "object")
    .map((c) => ({
      label: typeof c.label === "string" ? c.label.slice(0, 40) : "",
      start: Math.round(clamp(c.start, 0, 99, 0)),
    }))
    .sort((a, b) => a.start - b.start)
    .filter((c) => {
      if (seen.has(c.start)) return false;
      seen.add(c.start);
      return true;
    })
    .slice(0, 12);
  if (chapters.length === 0) return DEFAULT_PROGRESS_CHAPTERS.map((c) => ({ ...c }));
  chapters[0] = { ...chapters[0], start: 0 };
  return chapters;
}

/** Merge partial input over the defaults and clamp/validate every field. */
export function normalizeProgressBarSettings(
  input?: Partial<ProgressBarSettings> | null,
): ProgressBarSettings {
  const d = DEFAULT_PROGRESS_BAR_SETTINGS;
  const s = { ...d, ...(input ?? {}) };
  const styles: ProgressBarStyle[] = ["thick", "thin", "segmented", "chapter"];
  return {
    enabled: s.enabled !== false,
    style: styles.includes(s.style) ? s.style : d.style,
    position: s.position === "top" ? "top" : "bottom",
    color: isHexColor(s.color) ? s.color.trim().toLowerCase() : d.color,
    trackColor: isHexColor(s.trackColor)
      ? s.trackColor.trim().toLowerCase()
      : d.trackColor,
    thickness: Math.round(clamp(s.thickness, 2, 24, d.thickness)),
    offset: Math.round(clamp(s.offset, 0, 64, d.offset)),
    inset: clamp(s.inset, 0, 10, d.inset),
    opacity: clamp(s.opacity, 0, 1, d.opacity),
    rounded: s.rounded === true,
    showPercentage: s.showPercentage === true,
    showChapterLabel: s.showChapterLabel !== false,
    segments: Math.round(clamp(s.segments, 3, 40, d.segments)),
    chapters: normalizeChapters(s.chapters),
  };
}

/** Chapter active at `progress` (0–100), with its index. */
export function getCurrentChapter(
  input: Partial<ProgressBarSettings> | null | undefined,
  progress: number,
): { chapter: ProgressChapter; index: number } {
  const { chapters } = normalizeProgressBarSettings(input);
  const p = clamp(progress, 0, 100, 0);
  let index = 0;
  chapters.forEach((c, i) => {
    if (p >= c.start) index = i;
  });
  return { chapter: chapters[index], index };
}

/** Absolute-position style for the bar container (parent must be relative). */
export function getProgressBarContainerStyle(
  input?: Partial<ProgressBarSettings> | null,
): CSSProperties {
  const s = normalizeProgressBarSettings(input);
  return {
    position: "absolute",
    left: `${s.inset}%`,
    right: `${s.inset}%`,
    [s.position]: s.offset,
    zIndex: 30,
    opacity: s.opacity,
    pointerEvents: "none",
    userSelect: "none",
  };
}

/* ------------------------------------------------------------------ */
/* Renderer                                                            */
/* ------------------------------------------------------------------ */

export interface ProgressBarProps {
  settings?: Partial<ProgressBarSettings> | null;
  /** Playback progress, 0–100. */
  progress: number;
  className?: string;
}

/**
 * Renders the configured progress bar over its (relative) parent.
 * Returns null when disabled in settings.
 */
export function ProgressBar({ settings, progress, className }: ProgressBarProps) {
  const s = normalizeProgressBarSettings(settings);
  if (!s.enabled) return null;

  const p = clamp(progress, 0, 100, 0);
  const radius = s.rounded ? 999 : 2;
  const trackBg = hexToRgba(s.trackColor, 0.35);
  const fillTransition = "width 200ms linear";
  const { chapter: currentChapter, index: currentIndex } = getCurrentChapter(s, p);

  const trackStyle: CSSProperties = {
    height: s.thickness,
    backgroundColor: trackBg,
    borderRadius: radius,
    overflow: "hidden",
  };
  const fillStyle = (widthPct: number): CSSProperties => ({
    height: "100%",
    width: `${clamp(widthPct, 0, 100, 0)}%`,
    backgroundColor: s.color,
    borderRadius: radius,
    transition: fillTransition,
  });

  let bar: React.ReactNode;
  if (s.style === "segmented") {
    bar = (
      <div className="flex" style={{ gap: s.segments > 20 ? 2 : 4 }} aria-hidden="true">
        {Array.from({ length: s.segments }, (_, i) => {
          const segmentFill = clamp((p / 100) * s.segments - i, 0, 1, 0) * 100;
          return (
            <div key={i} className="min-w-0 flex-1" style={trackStyle}>
              <div style={fillStyle(segmentFill)} />
            </div>
          );
        })}
      </div>
    );
  } else if (s.style === "chapter") {
    const spans = s.chapters.map((c, i) => ({
      ...c,
      end: i + 1 < s.chapters.length ? s.chapters[i + 1].start : 100,
    }));
    const sections = (
      <div className="flex" style={{ gap: 3 }} aria-hidden="true">
        {spans.map((c) => (
          <div
            key={`${c.start}-${c.label}`}
            className="min-w-0"
            style={{ ...trackStyle, width: `${c.end - c.start}%` }}
          >
            <div
              style={fillStyle(
                c.end > c.start ? ((p - c.start) / (c.end - c.start)) * 100 : 0,
              )}
            />
          </div>
        ))}
      </div>
    );
    const labels = s.showChapterLabel ? (
      <div className="flex" style={{ gap: 3 }} aria-hidden="true">
        {spans.map((c, i) => (
          <span
            key={`${c.start}-${c.label}`}
            className="min-w-0 truncate text-[10px] leading-tight"
            style={{
              width: `${c.end - c.start}%`,
              color: i === currentIndex ? s.color : "rgba(255,255,255,0.65)",
              fontWeight: i === currentIndex ? 700 : 500,
              textShadow: "0 1px 3px rgba(0,0,0,0.6)",
            }}
          >
            {c.label || `Chapter ${i + 1}`}
          </span>
        ))}
      </div>
    ) : null;
    // Labels sit away from the edge the bar is pinned to.
    bar = (
      <div
        className={cn("flex gap-1", s.position === "bottom" ? "flex-col" : "flex-col-reverse")}
      >
        {labels}
        {sections}
      </div>
    );
  } else {
    // thick / thin — one continuous track.
    bar = (
      <div style={trackStyle} aria-hidden="true">
        <div style={fillStyle(p)} />
      </div>
    );
  }

  return (
    <div
      className={className}
      style={getProgressBarContainerStyle(s)}
      role="progressbar"
      aria-label={
        s.style === "chapter" && currentChapter.label
          ? `Progress — ${currentChapter.label}`
          : "Progress"
      }
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(p)}
    >
      {s.showPercentage && (
        <span
          className="absolute right-0 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-white"
          style={
            s.position === "bottom"
              ? { bottom: s.thickness + 14 }
              : { top: s.thickness + 14 }
          }
          aria-hidden="true"
        >
          {Math.round(p)}%
        </span>
      )}
      {bar}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Panel                                                               */
/* ------------------------------------------------------------------ */

const STYLE_OPTIONS: { style: ProgressBarStyle; label: string }[] = [
  { style: "thick", label: "Thick" },
  { style: "thin", label: "Thin" },
  { style: "segmented", label: "Segmented" },
  { style: "chapter", label: "Chapter" },
];

/** Tiny visual of each style inside its picker button. */
function StylePreview({ style, color }: { style: ProgressBarStyle; color: string }) {
  const track = "bg-neutral-300 dark:bg-neutral-600";
  if (style === "segmented") {
    return (
      <span className="flex w-full gap-1" aria-hidden="true">
        {[100, 100, 55, 0, 0].map((w, i) => (
          <span key={i} className={cn("h-2 flex-1 overflow-hidden rounded-full", track)}>
            <span className="block h-full" style={{ width: `${w}%`, backgroundColor: color }} />
          </span>
        ))}
      </span>
    );
  }
  if (style === "chapter") {
    return (
      <span className="w-full" aria-hidden="true">
        <span className="mb-1 flex gap-1">
          {["30%", "45%", "25%"].map((w, i) => (
            <span
              key={i}
              className="truncate text-left text-[8px] font-medium leading-none muted"
              style={{ width: w }}
            >
              {["Intro", "Concept", "End"][i]}
            </span>
          ))}
        </span>
        <span className="flex gap-1">
          {[
            { w: "30%", fill: 100 },
            { w: "45%", fill: 45 },
            { w: "25%", fill: 0 },
          ].map((c, i) => (
            <span
              key={i}
              className={cn("h-2 overflow-hidden rounded-full", track)}
              style={{ width: c.w }}
            >
              <span
                className="block h-full"
                style={{ width: `${c.fill}%`, backgroundColor: color }}
              />
            </span>
          ))}
        </span>
      </span>
    );
  }
  return (
    <span
      className={cn(
        "block w-full overflow-hidden rounded-full",
        track,
        style === "thick" ? "h-2.5" : "h-1",
      )}
      aria-hidden="true"
    >
      <span className="block h-full w-[55%]" style={{ backgroundColor: color }} />
    </span>
  );
}

export interface ProgressBarPanelProps {
  /** Controlled settings. Omit for uncontrolled use with `defaultValue`. */
  value?: ProgressBarSettings;
  defaultValue?: Partial<ProgressBarSettings>;
  onChange?: (settings: ProgressBarSettings) => void;
  showPreview?: boolean;
  /** Starting position of the preview scrubber, 0–100. */
  defaultPreviewProgress?: number;
  className?: string;
}

export function ProgressBarPanel({
  value,
  defaultValue,
  onChange,
  showPreview = true,
  defaultPreviewProgress = 42,
  className,
}: ProgressBarPanelProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [internal, setInternal] = useState<ProgressBarSettings>(() =>
    normalizeProgressBarSettings(defaultValue),
  );
  const settings = useMemo(
    () => normalizeProgressBarSettings(value ?? internal),
    [value, internal],
  );
  const [previewProgress, setPreviewProgress] = useState(() =>
    clamp(defaultPreviewProgress, 0, 100, 42),
  );

  const update = (patch: Partial<ProgressBarSettings>) => {
    const next = normalizeProgressBarSettings({ ...settings, ...patch });
    if (value === undefined) setInternal(next);
    onChange?.(next);
  };

  const pickStyle = (style: ProgressBarStyle) =>
    update({ style, thickness: PROGRESS_BAR_STYLE_THICKNESS[style] });

  const updateChapter = (index: number, patch: Partial<ProgressChapter>) =>
    update({
      chapters: settings.chapters.map((c, i) => (i === index ? { ...c, ...patch } : c)),
    });

  const addChapter = () => {
    if (settings.chapters.length >= 12) return;
    const last = settings.chapters[settings.chapters.length - 1];
    const start = Math.min(99, (last?.start ?? 0) + 10);
    update({
      chapters: [
        ...settings.chapters,
        { label: `Chapter ${settings.chapters.length + 1}`, start },
      ],
    });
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

  const colorField = (
    label: string,
    colorValue: string,
    onColor: (v: string) => void,
  ) => (
    <div className="min-w-0 flex-1 space-y-1.5">
      <Label className="text-sm">{label}</Label>
      <div className="flex items-center gap-2 rounded-lg border border-border bg-surface p-1.5">
        <input
          type="color"
          value={colorValue}
          disabled={!settings.enabled}
          onChange={(e) => onColor(e.target.value)}
          className="h-7 w-9 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0 disabled:opacity-50"
          aria-label={`${label} colour`}
        />
        <span className="truncate font-mono text-xs uppercase muted">
          {colorValue}
        </span>
      </div>
    </div>
  );

  const toggleRow = (
    label: string,
    checked: boolean,
    onChecked: (v: boolean) => void,
  ) => (
    <div className="flex items-center justify-between gap-3">
      <Label className="text-sm">{label}</Label>
      <Switch
        checked={checked}
        disabled={!settings.enabled}
        onCheckedChange={onChecked}
        aria-label={label}
      />
    </div>
  );

  return (
    <div className={cn("space-y-4 rounded-xl border bg-surface p-4 text-ink-primary", className)}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">Progress Bar</p>
          <p className="text-xs muted">
            Style, position and colour of the playback progress bar.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => update({ ...DEFAULT_PROGRESS_BAR_SETTINGS })}
          >
            <span aria-hidden="true">↺</span>
            Reset
          </Button>
          <Switch
            id={`${uid}-enabled`}
            checked={settings.enabled}
            onCheckedChange={(enabled) => update({ enabled })}
            aria-label="Enable progress bar"
          />
        </div>
      </div>

      {showPreview && (
        <div className="space-y-2">
          <div
            aria-hidden="true"
            className="relative aspect-video w-full overflow-hidden rounded-lg bg-neutral-800"
          >
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.14),transparent_55%)]" />
            <span className="absolute left-3 top-3 text-xs font-medium text-white/50">
              Preview
            </span>
            <ProgressBar settings={settings} progress={previewProgress} />
            {!settings.enabled && (
              <span className="absolute inset-0 flex items-center justify-center text-sm font-medium text-white/60">
                Progress bar off
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <Label htmlFor={`${uid}-scrub`} className="shrink-0 text-xs muted">
              Scrub preview
            </Label>
            <Slider
              id={`${uid}-scrub`}
              min={0}
              max={100}
              step={1}
              value={[previewProgress]}
              disabled={!settings.enabled}
              onValueChange={([v]) => setPreviewProgress(v)}
            />
            <span className="w-10 shrink-0 text-right text-xs tabular-nums muted">
              {Math.round(previewProgress)}%
            </span>
          </div>
        </div>
      )}

      {/* Style */}
      <div className="space-y-1.5">
        <Label className="text-sm">Style</Label>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Progress bar style">
          {STYLE_OPTIONS.map(({ style, label }) => (
            <button
              key={style}
              type="button"
              disabled={!settings.enabled}
              aria-pressed={settings.style === style}
              onClick={() => pickStyle(style)}
              className={cn(
                "flex min-h-[64px] flex-col items-start justify-end gap-2 rounded-md border bg-muted/50 p-2.5 text-left transition-colors disabled:opacity-50",
                settings.style === style
                  ? "border-primary ring-1 ring-primary"
                  : "border-border hover:border-muted-foreground/50",
              )}
            >
              <StylePreview style={style} color={settings.color} />
              <span className="text-xs font-medium">{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Position */}
      <div className="space-y-1.5">
        <Label className="text-sm">Position</Label>
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Progress bar position">
          {(
            [
              { position: "bottom", label: "Bottom", icon: ArrowDown },
              { position: "top", label: "Top", icon: ArrowUp },
            ] as const
          ).map(({ position, label, icon: Icon }) => (
            <button
              key={position}
              type="button"
              disabled={!settings.enabled}
              aria-pressed={settings.position === position}
              onClick={() => update({ position })}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-sm font-medium transition-colors disabled:opacity-50",
                settings.position === position
                  ? "border-primary bg-primary/10 text-ink-primary ring-1 ring-primary"
                  : "border-border muted hover:border-muted-foreground/50 hover:text-ink-primary",
              )}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Colour */}
      <div className="space-y-2">
        <div className="flex gap-3">
          {colorField("Fill colour", settings.color, (color) => update({ color }))}
          {colorField("Track colour", settings.trackColor, (trackColor) =>
            update({ trackColor }),
          )}
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Fill colour presets">
          {COLOR_SWATCHES.map((c) => (
            <button
              key={c}
              type="button"
              title={c}
              aria-label={`Fill colour ${c}`}
              aria-pressed={settings.color === c}
              disabled={!settings.enabled}
              onClick={() => update({ color: c })}
              className={cn(
                "h-7 w-7 rounded-full border transition-transform hover:scale-110 disabled:opacity-50",
                settings.color === c
                  ? "border-primary ring-2 ring-primary/40"
                  : "border-border/60",
              )}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {sliderRow("Thickness", `${settings.thickness}px`, {
          min: 2,
          max: 24,
          step: 1,
          value: settings.thickness,
          onValue: (thickness) => update({ thickness }),
        })}
        {sliderRow("Edge offset", `${settings.offset}px`, {
          min: 0,
          max: 64,
          step: 1,
          value: settings.offset,
          onValue: (offset) => update({ offset }),
        })}
        {sliderRow("Side inset", `${settings.inset}%`, {
          min: 0,
          max: 10,
          step: 0.5,
          value: settings.inset,
          onValue: (inset) => update({ inset }),
        })}
        {sliderRow("Opacity", `${Math.round(settings.opacity * 100)}%`, {
          min: 10,
          max: 100,
          step: 1,
          value: Math.round(settings.opacity * 100),
          onValue: (v) => update({ opacity: v / 100 }),
        })}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {toggleRow("Rounded ends", settings.rounded, (rounded) => update({ rounded }))}
        {toggleRow("Show percentage", settings.showPercentage, (showPercentage) =>
          update({ showPercentage }),
        )}
        {settings.style === "chapter" &&
          toggleRow("Chapter labels", settings.showChapterLabel, (showChapterLabel) =>
            update({ showChapterLabel }),
          )}
      </div>

      {/* Segmented options */}
      {settings.style === "segmented" &&
        sliderRow("Segments", `${settings.segments}`, {
          min: 3,
          max: 40,
          step: 1,
          value: settings.segments,
          onValue: (segments) => update({ segments }),
        })}

      {/* Chapter editor */}
      {settings.style === "chapter" && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label className="text-sm">Chapters</Label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!settings.enabled || settings.chapters.length >= 12}
              onClick={addChapter}
            >
              <span aria-hidden="true">+</span>
              Add chapter
            </Button>
          </div>
          {settings.chapters.map((chapter, i) => (
            <div key={i} className="flex items-center gap-2">
              <Input
                value={chapter.label}
                disabled={!settings.enabled}
                maxLength={40}
                placeholder={`Chapter ${i + 1}`}
                aria-label={`Chapter ${i + 1} label`}
                onChange={(e) => updateChapter(i, { label: e.target.value })}
              />
              <div className="flex shrink-0 items-center gap-1">
                <Input
                  type="number"
                  min={0}
                  max={99}
                  value={chapter.start}
                  disabled={!settings.enabled || i === 0}
                  aria-label={`Chapter ${i + 1} start percent`}
                  className="w-20"
                  onChange={(e) =>
                    updateChapter(i, { start: Number(e.target.value) })
                  }
                />
                <span className="text-xs muted">%</span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={!settings.enabled || settings.chapters.length <= 1}
                aria-label={`Remove chapter ${i + 1}`}
                onClick={() =>
                  update({ chapters: settings.chapters.filter((_, j) => j !== i) })
                }
              >
                <span aria-hidden="true">🗑</span>
              </Button>
            </div>
          ))}
          <p className="text-xs muted">
            Start is where the chapter begins, as % of the video. The first
            chapter always starts at 0%.
          </p>
        </div>
      )}
    </div>
  );
}

export default ProgressBarPanel;
