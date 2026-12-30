/**
 * ATLAS auto-editor gradient presets (module 16/22).
 *
 * Background, scrim and accent/text gradient presets in the four ATLAS
 * families — gold, purple, blue and orange. Pure data + tiny helpers:
 * no React, no DOM assumptions beyond an optional canvas gradient factory,
 * so the same presets drive CSS previews and canvas/ffmpeg-style exports.
 *
 * Colour anchors match the existing editor:
 *  - gold   hero gradient #FFE873 -> #F5A623 -> #E8890C (SubtitlePanel)
 *  - purple spoken-word / hero accent #793CD5
 *  - blue   #2563EB, orange #F97316 / #FF8A50
 */

export type GradientFamily = "gold" | "purple" | "blue" | "orange";

/** What a preset is for: full-frame background, readability scrim, or accent/text fill. */
export type GradientKind = "background" | "scrim" | "gradient";

export interface GradientStop {
  /** CSS colour: hex (`#F5A623`) or rgba() for scrim stops. */
  color: string;
  /** Position along the gradient, 0 (start) to 1 (end). */
  offset: number;
}

export interface GradientPreset {
  /** Stable id, e.g. `gold-bg-deep`, `purple-scrim-bottom`, `blue-gradient`. */
  id: string;
  /** Display name for pickers. */
  name: string;
  family: GradientFamily;
  kind: GradientKind;
  /** One-line usage note. */
  description: string;
  /** CSS gradient direction: an angle (`"165deg"`) or keyword (`"to top"`). */
  direction: string;
  stops: readonly GradientStop[];
  /** Ready-to-use CSS `background-image` value. */
  css: string;
  /** Solid colour to paint under/behind the gradient (first opaque stop). */
  fallbackColor: string;
  /** Text colour that stays readable on this preset. */
  recommendedTextColor: string;
  /** Scrims only: peak (darkest-stop) opacity, 0-1. */
  peakOpacity?: number;
}

export interface GradientFamilyMeta {
  family: GradientFamily;
  name: string;
  /** Main accent colour of the family. */
  accent: string;
  /** Deep shade used for scrims and dark backgrounds. */
  deep: string;
  /** Light tint used for light backgrounds and gradient highlights. */
  light: string;
  background: readonly GradientPreset[];
  scrim: readonly GradientPreset[];
  gradient: readonly GradientPreset[];
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const clamp01 = (value: number): number =>
  Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));

/** `#RRGGBB` (or `#RGB`) + alpha -> `rgba(r, g, b, a)`. */
export function hexToRgba(hex: string, alpha: number): string {
  const raw = hex.replace(/^#/, "");
  const full =
    raw.length === 3 ? raw.split("").map((c) => c + c).join("") : raw;
  const int = Number.parseInt(full, 16);
  if (full.length !== 6 || Number.isNaN(int)) return hex;
  const r = (int >> 16) & 255;
  const g = (int >> 8) & 255;
  const b = int & 255;
  return `rgba(${r}, ${g}, ${b}, ${clamp01(alpha)})`;
}

/** Build a CSS `linear-gradient(...)` string from stops + direction. */
export function buildGradientCss(
  stops: readonly GradientStop[],
  direction = "180deg",
): string {
  const parts = stops.map(
    (stop) => `${stop.color} ${Math.round(clamp01(stop.offset) * 100)}%`,
  );
  return `linear-gradient(${direction}, ${parts.join(", ")})`;
}

/** Scale the alpha of a hex/rgba colour (used to soften a scrim). */
function scaleAlpha(color: string, scale: number): string {
  const rgba = color.match(
    /^rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)\s*\)$/,
  );
  if (rgba) {
    const [, r, g, b, a] = rgba;
    return `rgba(${r}, ${g}, ${b}, ${clamp01(Number(a) * scale)})`;
  }
  if (color.startsWith("#")) return hexToRgba(color, clamp01(scale));
  return color;
}

interface PresetSpec {
  id: string;
  name: string;
  family: GradientFamily;
  kind: GradientKind;
  description: string;
  direction: string;
  stops: GradientStop[];
  recommendedTextColor: string;
  peakOpacity?: number;
}

function makePreset(spec: PresetSpec): GradientPreset {
  const opaque = spec.stops.find((stop) => !stop.color.includes(", 0)"));
  return {
    ...spec,
    stops: spec.stops,
    css: buildGradientCss(spec.stops, spec.direction),
    fallbackColor: opaque?.color ?? spec.stops[0]?.color ?? "#000000",
  };
}

/** Bottom/top readability scrim: darkest at the named edge, fading out. */
function scrimStops(deepHex: string): GradientStop[] {
  return [
    { color: hexToRgba(deepHex, 0.88), offset: 0 },
    { color: hexToRgba(deepHex, 0.55), offset: 0.38 },
    { color: hexToRgba(deepHex, 0.18), offset: 0.68 },
    { color: hexToRgba(deepHex, 0), offset: 1 },
  ];
}

const WHITE = "#FFFFFF";
const INK = "#17181C";

/* ------------------------------------------------------------------ */
/* Background presets (2 per family: deep + vivid/light)               */
/* ------------------------------------------------------------------ */

export const BACKGROUND_PRESETS: readonly GradientPreset[] = [
  makePreset({
    id: "gold-bg-deep",
    name: "Gold Deep",
    family: "gold",
    kind: "background",
    description: "Near-black brown warming into antique gold; premium motivational base.",
    direction: "165deg",
    stops: [
      { color: "#120C03", offset: 0 },
      { color: "#2E1F07", offset: 0.48 },
      { color: "#6B4A0E", offset: 1 },
    ],
    recommendedTextColor: WHITE,
  }),
  makePreset({
    id: "gold-bg-cream",
    name: "Gold Cream",
    family: "gold",
    kind: "background",
    description: "Cream card background easing into soft gold (CutMaster card look).",
    direction: "160deg",
    stops: [
      { color: "#FFF8E6", offset: 0 },
      { color: "#FBE7B2", offset: 0.55 },
      { color: "#F3C969", offset: 1 },
    ],
    recommendedTextColor: "#2A1B04",
  }),
  makePreset({
    id: "purple-bg-deep",
    name: "Purple Deep",
    family: "purple",
    kind: "background",
    description: "Dark violet base for hero/stock reels with the purple highlight.",
    direction: "165deg",
    stops: [
      { color: "#120826", offset: 0 },
      { color: "#2A1454", offset: 0.52 },
      { color: "#4C1D95", offset: 1 },
    ],
    recommendedTextColor: WHITE,
  }),
  makePreset({
    id: "purple-bg-vivid",
    name: "Purple Vivid",
    family: "purple",
    kind: "background",
    description: "Saturated ATLAS purple sweep for hooks and title cards.",
    direction: "150deg",
    stops: [
      { color: "#2E1065", offset: 0 },
      { color: "#793CD5", offset: 0.55 },
      { color: "#9333EA", offset: 1 },
    ],
    recommendedTextColor: WHITE,
  }),
  makePreset({
    id: "blue-bg-deep",
    name: "Blue Deep",
    family: "blue",
    kind: "background",
    description: "Midnight blue into royal blue; calm teaching/exam base.",
    direction: "165deg",
    stops: [
      { color: "#030B1F", offset: 0 },
      { color: "#0B2452", offset: 0.52 },
      { color: "#1D4ED8", offset: 1 },
    ],
    recommendedTextColor: WHITE,
  }),
  makePreset({
    id: "blue-bg-ocean",
    name: "Blue Ocean",
    family: "blue",
    kind: "background",
    description: "Brighter ocean blue for faceless/stock full-screen scenes.",
    direction: "155deg",
    stops: [
      { color: "#082F49", offset: 0 },
      { color: "#0369A1", offset: 0.55 },
      { color: "#0284C7", offset: 1 },
    ],
    recommendedTextColor: WHITE,
  }),
  makePreset({
    id: "orange-bg-deep",
    name: "Orange Deep",
    family: "orange",
    kind: "background",
    description: "Charred brown into burnt orange; warm high-energy base.",
    direction: "165deg",
    stops: [
      { color: "#1C0A02", offset: 0 },
      { color: "#431407", offset: 0.52 },
      { color: "#9A3412", offset: 1 },
    ],
    recommendedTextColor: WHITE,
  }),
  makePreset({
    id: "orange-bg-sunset",
    name: "Orange Sunset",
    family: "orange",
    kind: "background",
    description: "Sunset orange lifting into amber for hooks and CTAs.",
    direction: "155deg",
    stops: [
      { color: "#7C2D12", offset: 0 },
      { color: "#EA580C", offset: 0.55 },
      { color: "#F59E0B", offset: 1 },
    ],
    recommendedTextColor: WHITE,
  }),
];

/** Short alias matching the module brief ("bg presets"). */
export const BG_PRESETS = BACKGROUND_PRESETS;

/* ------------------------------------------------------------------ */
/* Scrim presets (bottom for subtitles, top for titles, per family)    */
/* ------------------------------------------------------------------ */

const SCRIM_DEEP: Record<GradientFamily, string> = {
  gold: "#1A1002",
  purple: "#120826",
  blue: "#030B1F",
  orange: "#1C0A02",
};

const FAMILY_NAMES: Record<GradientFamily, string> = {
  gold: "Gold",
  purple: "Purple",
  blue: "Blue",
  orange: "Orange",
};

export const SCRIM_PRESETS: readonly GradientPreset[] = (
  Object.keys(SCRIM_DEEP) as GradientFamily[]
).flatMap((family) => [
  makePreset({
    id: `${family}-scrim-bottom`,
    name: `${FAMILY_NAMES[family]} Scrim Bottom`,
    family,
    kind: "scrim",
    description: "Halka dark shadow behind bottom subtitles, fading upward.",
    direction: "to top",
    stops: scrimStops(SCRIM_DEEP[family]),
    recommendedTextColor: WHITE,
    peakOpacity: 0.88,
  }),
  makePreset({
    id: `${family}-scrim-top`,
    name: `${FAMILY_NAMES[family]} Scrim Top`,
    family,
    kind: "scrim",
    description: "Dark shadow behind top titles/hooks, fading downward.",
    direction: "to bottom",
    stops: scrimStops(SCRIM_DEEP[family]),
    recommendedTextColor: WHITE,
    peakOpacity: 0.88,
  }),
]);

/* ------------------------------------------------------------------ */
/* Gradient presets (accent / hero-text fill, 2 per family)            */
/* ------------------------------------------------------------------ */

export const GRADIENT_PRESETS: readonly GradientPreset[] = [
  makePreset({
    id: "gold-gradient",
    name: "Gold Hero",
    family: "gold",
    kind: "gradient",
    description: "Approved yellow-to-orange hero keyword gradient (vertical).",
    direction: "180deg",
    stops: [
      { color: "#FFE873", offset: 0 },
      { color: "#F5A623", offset: 0.55 },
      { color: "#E8890C", offset: 1 },
    ],
    recommendedTextColor: INK,
  }),
  makePreset({
    id: "gold-gradient-shine",
    name: "Gold Shine",
    family: "gold",
    kind: "gradient",
    description: "Horizontal metallic gold for badges, borders and pills.",
    direction: "90deg",
    stops: [
      { color: "#FFF3B0", offset: 0 },
      { color: "#F5C542", offset: 0.5 },
      { color: "#B8860B", offset: 1 },
    ],
    recommendedTextColor: INK,
  }),
  makePreset({
    id: "purple-gradient",
    name: "Purple Hero",
    family: "purple",
    kind: "gradient",
    description: "ATLAS purple sweep anchored on #793CD5 for hero words.",
    direction: "90deg",
    stops: [
      { color: "#C084FC", offset: 0 },
      { color: "#793CD5", offset: 0.55 },
      { color: "#5B21B6", offset: 1 },
    ],
    recommendedTextColor: WHITE,
  }),
  makePreset({
    id: "purple-gradient-neon",
    name: "Purple Neon",
    family: "purple",
    kind: "gradient",
    description: "Brighter violet for dark backgrounds and glow accents.",
    direction: "90deg",
    stops: [
      { color: "#E9D5FF", offset: 0 },
      { color: "#A855F7", offset: 0.55 },
      { color: "#6D28D9", offset: 1 },
    ],
    recommendedTextColor: WHITE,
  }),
  makePreset({
    id: "blue-gradient",
    name: "Blue Hero",
    family: "blue",
    kind: "gradient",
    description: "Sky into royal blue for teaching hero words and accents.",
    direction: "90deg",
    stops: [
      { color: "#7DD3FC", offset: 0 },
      { color: "#2563EB", offset: 0.55 },
      { color: "#1E3A8A", offset: 1 },
    ],
    recommendedTextColor: WHITE,
  }),
  makePreset({
    id: "blue-gradient-ice",
    name: "Blue Ice",
    family: "blue",
    kind: "gradient",
    description: "Pale ice blue for light cards and soft highlights.",
    direction: "90deg",
    stops: [
      { color: "#DBEAFE", offset: 0 },
      { color: "#60A5FA", offset: 0.55 },
      { color: "#2563EB", offset: 1 },
    ],
    recommendedTextColor: INK,
  }),
  makePreset({
    id: "orange-gradient",
    name: "Orange Hero",
    family: "orange",
    kind: "gradient",
    description: "Warm orange hero gradient ending on the ATLAS orange-red.",
    direction: "180deg",
    stops: [
      { color: "#FFB25E", offset: 0 },
      { color: "#F97316", offset: 0.55 },
      { color: "#F05623", offset: 1 },
    ],
    recommendedTextColor: WHITE,
  }),
  makePreset({
    id: "orange-gradient-flame",
    name: "Orange Flame",
    family: "orange",
    kind: "gradient",
    description: "Horizontal flame sweep for badges, bars and CTA pills.",
    direction: "90deg",
    stops: [
      { color: "#FFE29A", offset: 0 },
      { color: "#FF8A50", offset: 0.55 },
      { color: "#F05623", offset: 1 },
    ],
    recommendedTextColor: INK,
  }),
];

/** Alias: these are the text/accent-fill gradients. */
export const TEXT_GRADIENT_PRESETS = GRADIENT_PRESETS;

/* ------------------------------------------------------------------ */
/* Combined lookup                                                     */
/* ------------------------------------------------------------------ */

export const ALL_GRADIENT_PRESETS: readonly GradientPreset[] = [
  ...BACKGROUND_PRESETS,
  ...SCRIM_PRESETS,
  ...GRADIENT_PRESETS,
];

export const GRADIENT_PRESET_MAP: Readonly<Record<string, GradientPreset>> =
  Object.fromEntries(ALL_GRADIENT_PRESETS.map((preset) => [preset.id, preset]));

export function getGradientPreset(id: string): GradientPreset | undefined {
  return GRADIENT_PRESET_MAP[id];
}

export function gradientPresetsByFamily(
  family: GradientFamily,
): readonly GradientPreset[] {
  return ALL_GRADIENT_PRESETS.filter((preset) => preset.family === family);
}

export function gradientPresetsByKind(
  kind: GradientKind,
): readonly GradientPreset[] {
  return ALL_GRADIENT_PRESETS.filter((preset) => preset.kind === kind);
}

const FAMILY_ACCENT: Record<GradientFamily, { accent: string; light: string }> = {
  gold: { accent: "#F5A623", light: "#FFE873" },
  purple: { accent: "#793CD5", light: "#C084FC" },
  blue: { accent: "#2563EB", light: "#7DD3FC" },
  orange: { accent: "#F97316", light: "#FFB25E" },
};

function familyMeta(family: GradientFamily): GradientFamilyMeta {
  return {
    family,
    name: FAMILY_NAMES[family],
    accent: FAMILY_ACCENT[family].accent,
    deep: SCRIM_DEEP[family],
    light: FAMILY_ACCENT[family].light,
    background: BACKGROUND_PRESETS.filter((p) => p.family === family),
    scrim: SCRIM_PRESETS.filter((p) => p.family === family),
    gradient: GRADIENT_PRESETS.filter((p) => p.family === family),
  };
}

export const GRADIENT_FAMILIES: Record<GradientFamily, GradientFamilyMeta> = {
  gold: familyMeta("gold"),
  purple: familyMeta("purple"),
  blue: familyMeta("blue"),
  orange: familyMeta("orange"),
};

/** Default look when nothing is chosen: deep gold bg + bottom scrim + gold hero. */
export const DEFAULT_GRADIENT_PRESETS = {
  background: GRADIENT_PRESET_MAP["gold-bg-deep"],
  scrim: GRADIENT_PRESET_MAP["gold-scrim-bottom"],
  gradient: GRADIENT_PRESET_MAP["gold-gradient"],
} as const;

/* ------------------------------------------------------------------ */
/* Style / canvas adapters                                             */
/* ------------------------------------------------------------------ */

/** Inline style for a background or scrim layer. */
export function gradientLayerStyle(
  preset: GradientPreset,
): Record<string, string> {
  return { backgroundColor: preset.fallbackColor, backgroundImage: preset.css };
}

/**
 * Inline style for a scrim layer with its opacity scaled
 * (`1` = as designed, `0.5` = half strength, `0` = invisible).
 */
export function scrimStyle(
  preset: GradientPreset,
  opacityScale = 1,
): Record<string, string> {
  const scale = clamp01(opacityScale);
  if (scale === 1) return { backgroundImage: preset.css };
  const stops = preset.stops.map((stop) => ({
    ...stop,
    color: scaleAlpha(stop.color, scale),
  }));
  return { backgroundImage: buildGradientCss(stops, preset.direction) };
}

/** Inline style that fills text with the gradient (hero keyword look). */
export function textGradientStyle(
  preset: GradientPreset,
): Record<string, string> {
  return {
    backgroundImage: preset.css,
    WebkitBackgroundClip: "text",
    backgroundClip: "text",
    color: "transparent",
  };
}

/** CSS angle (deg) for a preset direction; keywords map to their angle. */
function directionAngleDeg(direction: string): number {
  switch (direction) {
    case "to top":
      return 0;
    case "to right":
      return 90;
    case "to bottom":
      return 180;
    case "to left":
      return 270;
    default: {
      const parsed = Number.parseFloat(direction);
      return Number.isFinite(parsed) ? parsed : 180;
    }
  }
}

/**
 * Canvas equivalent of a preset, spanning a `width` x `height` frame.
 * Lets export/thumbnail code paint the exact preview gradient.
 */
export function createCanvasGradient(
  ctx: CanvasRenderingContext2D,
  preset: GradientPreset,
  width: number,
  height: number,
): CanvasGradient {
  const rad = (directionAngleDeg(preset.direction) * Math.PI) / 180;
  // CSS angles: 0deg points up, 90deg points right.
  const dx = Math.sin(rad);
  const dy = -Math.cos(rad);
  const half = (Math.abs(width * dx) + Math.abs(height * dy)) / 2;
  const cx = width / 2;
  const cy = height / 2;
  const gradient = ctx.createLinearGradient(
    cx - dx * half,
    cy - dy * half,
    cx + dx * half,
    cy + dy * half,
  );
  for (const stop of preset.stops) {
    gradient.addColorStop(clamp01(stop.offset), stop.color);
  }
  return gradient;
}
