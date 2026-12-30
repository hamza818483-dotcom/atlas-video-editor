/**
 * ATLAS Auto — house style tokens (Module 8/22).
 *
 * The five auto-edit styles — Reel / Gold / Lime / Neon / Studio — as pure
 * data: brand colours, gradients, fonts, radii and shadows. No React, no
 * imports, no side effects, so every other auto module (preview, canvas
 * export, subtitle renderer, thumbnail maker) can consume the same tokens
 * and stay pixel-identical.
 *
 * Colour values match the existing CutMaster StylePicker house styles
 * (`src/cutmaster/StylePicker.tsx`) and the app tokens in `src/index.css`
 * (accent #FF8A50, subtitle word-box purple #793CD5, Hind Siliguri Bold).
 */

/* ------------------------------------------------------------------ */
/* Brand                                                               */
/* ------------------------------------------------------------------ */

/** ATLAS brand constants shared by every style. */
export const BRAND = {
  name: 'ATLAS',
  tagline: 'Medical Preparation',
  /** Subtitle spoken-word box purple (locked subtitle standard). */
  purple: '#793CD5',
  /** App accent orange. */
  orange: '#FF8A50',
  onOrange: '#20140D',
  /** Gold pill / hero gold. */
  gold: '#D9A441',
  /** Deep red hero (thumbnail / cutmaster). */
  deepRed: '#C81E1E',
  ink: '#17181C',
  paper: '#FFFFFF',
} as const;

/* ------------------------------------------------------------------ */
/* Fonts                                                               */
/* ------------------------------------------------------------------ */

export interface FontTokens {
  /** Big hero / headline text (Bangla-first). */
  display: string;
  /** Subtitle lines — Hind Siliguri Bold is the locked standard. */
  subtitle: string;
  /** UI / captions / small labels. */
  body: string;
  /** Numbers, timecodes, counters. */
  mono: string;
  weights: {
    regular: number;
    medium: number;
    semibold: number;
    bold: number;
    extrabold: number;
  };
  /** Hero size as a fraction of frame width (1080-wide export → px). */
  heroSizeRatio: number;
  /** Subtitle size as a fraction of frame width. */
  subtitleSizeRatio: number;
  lineHeight: number;
  letterSpacing: string;
}

const HIND = `'Hind Siliguri', 'Inter', system-ui, sans-serif`;
const INTER = `'Inter', 'Hind Siliguri', system-ui, sans-serif`;
const MONO = `'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace`;

/** Shared font tokens; a style only overrides what makes it distinct. */
export const BASE_FONTS: FontTokens = {
  display: HIND,
  subtitle: HIND,
  body: INTER,
  mono: MONO,
  weights: { regular: 400, medium: 500, semibold: 600, bold: 700, extrabold: 800 },
  heroSizeRatio: 0.085,
  subtitleSizeRatio: 0.052,
  lineHeight: 1.15,
  letterSpacing: '0em',
};

/* ------------------------------------------------------------------ */
/* Gradients                                                           */
/* ------------------------------------------------------------------ */

export interface GradientStop {
  /** 0–1 position along the gradient. */
  offset: number;
  color: string;
}

export interface Gradient {
  /** CSS angle in degrees (0 = to top, 180 = to bottom). */
  angle: number;
  stops: readonly GradientStop[];
  /** Ready-to-use CSS `background` value. */
  css: string;
}

function gradient(angle: number, stops: readonly GradientStop[]): Gradient {
  const css = `linear-gradient(${angle}deg, ${stops
    .map((s) => `${s.color} ${Math.round(s.offset * 100)}%`)
    .join(', ')})`;
  return { angle, stops, css };
}

export interface GradientTokens {
  /** Full-frame background. */
  background: Gradient;
  /** Hero / keyword text fill (use with background-clip: text). */
  hero: Gradient;
  /** Pill / badge / accent bar fill. */
  pill: Gradient;
  /** Bottom scrim behind subtitles (transparent → dark). */
  scrim: Gradient;
}

/* ------------------------------------------------------------------ */
/* Colours                                                             */
/* ------------------------------------------------------------------ */

export interface ColorTokens {
  /** Frame background (solid fallback under the gradient). */
  bg: string;
  /** Card / inset surface on the background. */
  surface: string;
  /** Primary text. */
  fg: string;
  /** Secondary text. */
  muted: string;
  /** Style accent (bars, pills, highlights). */
  accent: string;
  /** Text/icon colour on top of `accent`. */
  onAccent: string;
  /** Hero keyword colour (solid fallback under hero gradient). */
  hero: string;
  /** Subtitle text. */
  subtitle: string;
  /** Spoken-word highlight box behind the active subtitle word. */
  wordBox: string;
  /** Text on top of `wordBox`. */
  onWordBox: string;
  /** Hairlines / inset borders. */
  border: string;
  /** Correct / wrong answer colours (MCQ moments). */
  correct: string;
  wrong: string;
}

/* ------------------------------------------------------------------ */
/* Style definition                                                    */
/* ------------------------------------------------------------------ */

export type AutoStyleId = 'reel' | 'gold' | 'lime' | 'neon' | 'studio';

export interface AutoStyle {
  id: AutoStyleId;
  name: string;
  desc: string;
  /** True for light-background styles (Studio) — flip scrims/shadows. */
  light: boolean;
  colors: ColorTokens;
  gradients: GradientTokens;
  fonts: FontTokens;
  /** Corner radius (px at 1080-wide export) for pills/cards/insets. */
  radius: number;
  /** Whether accent/hero text carries a coloured glow. */
  glow: boolean;
  /** CSS box-shadow for cards/insets. */
  shadow: string;
  /** CSS text-shadow for hero/subtitle over footage ('' = none). */
  textShadow: string;
  /** Sample lines for pickers/previews. */
  sample: { small: string; hero: string };
}

const SAMPLE = { small: 'মাত্র ২ মার্ক', hero: 'নিশ্চিত' } as const;

/* ------------------------------------------------------------------ */
/* The five styles                                                     */
/* ------------------------------------------------------------------ */

export const AUTO_STYLES: readonly AutoStyle[] = [
  {
    id: 'reel',
    name: 'Reel',
    desc: 'Dark stage, purple word-box subtitle',
    light: false,
    colors: {
      bg: '#141014',
      surface: '#1E1820',
      fg: '#FFFFFF',
      muted: '#C9C2D4',
      accent: BRAND.purple,
      onAccent: '#FFFFFF',
      hero: '#FFFFFF',
      subtitle: '#FFFFFF',
      wordBox: BRAND.purple,
      onWordBox: '#FFFFFF',
      border: 'rgba(255,255,255,0.14)',
      correct: '#22C55E',
      wrong: '#EF4444',
    },
    gradients: {
      background: gradient(165, [
        { offset: 0, color: '#241A2E' },
        { offset: 0.55, color: '#141014' },
        { offset: 1, color: '#0B090C' },
      ]),
      hero: gradient(90, [
        { offset: 0, color: '#FFFFFF' },
        { offset: 1, color: '#E9DEFF' },
      ]),
      pill: gradient(90, [
        { offset: 0, color: '#793CD5' },
        { offset: 1, color: '#9D6BFF' },
      ]),
      scrim: gradient(180, [
        { offset: 0, color: 'rgba(0,0,0,0)' },
        { offset: 1, color: 'rgba(0,0,0,0.72)' },
      ]),
    },
    fonts: { ...BASE_FONTS },
    radius: 6,
    glow: false,
    shadow: '0 24px 60px rgba(0,0,0,0.45)',
    textShadow: '0 2px 14px rgba(0,0,0,0.75)',
    sample: SAMPLE,
  },
  {
    id: 'gold',
    name: 'Gold',
    desc: 'Black glass, gold pill headline',
    light: false,
    colors: {
      bg: '#0E0D0B',
      surface: '#1A1712',
      fg: '#F5E7C6',
      muted: '#B8A888',
      accent: BRAND.gold,
      onAccent: '#201806',
      hero: '#F0C75E',
      subtitle: '#FFFFFF',
      wordBox: '#2A2113',
      onWordBox: '#F5E7C6',
      border: 'rgba(217,164,65,0.35)',
      correct: '#4ADE80',
      wrong: '#F87171',
    },
    gradients: {
      background: gradient(170, [
        { offset: 0, color: '#211A10' },
        { offset: 0.5, color: '#0E0D0B' },
        { offset: 1, color: '#060504' },
      ]),
      hero: gradient(180, [
        { offset: 0, color: '#FFE873' },
        { offset: 0.55, color: '#F5A623' },
        { offset: 1, color: '#E8890C' },
      ]),
      pill: gradient(90, [
        { offset: 0, color: '#F0C75E' },
        { offset: 1, color: '#D9A441' },
      ]),
      scrim: gradient(180, [
        { offset: 0, color: 'rgba(0,0,0,0)' },
        { offset: 1, color: 'rgba(0,0,0,0.78)' },
      ]),
    },
    fonts: { ...BASE_FONTS, heroSizeRatio: 0.09, letterSpacing: '0.01em' },
    radius: 999,
    glow: false,
    shadow: '0 24px 60px rgba(0,0,0,0.55)',
    textShadow: '0 2px 14px rgba(0,0,0,0.8)',
    sample: SAMPLE,
  },
  {
    id: 'lime',
    name: 'Lime',
    desc: 'Deep green, lime accent bars',
    light: false,
    colors: {
      bg: '#0C1A12',
      surface: '#12241A',
      fg: '#F2F7EE',
      muted: '#A9BFA6',
      accent: '#A3E635',
      onAccent: '#16240A',
      hero: '#D9F99D',
      subtitle: '#FFFFFF',
      wordBox: '#A3E635',
      onWordBox: '#16240A',
      border: 'rgba(163,230,53,0.28)',
      correct: '#A3E635',
      wrong: '#F87171',
    },
    gradients: {
      background: gradient(165, [
        { offset: 0, color: '#14301F' },
        { offset: 0.55, color: '#0C1A12' },
        { offset: 1, color: '#060F09' },
      ]),
      hero: gradient(90, [
        { offset: 0, color: '#ECFCCB' },
        { offset: 1, color: '#A3E635' },
      ]),
      pill: gradient(90, [
        { offset: 0, color: '#BEF264' },
        { offset: 1, color: '#84CC16' },
      ]),
      scrim: gradient(180, [
        { offset: 0, color: 'rgba(0,0,0,0)' },
        { offset: 1, color: 'rgba(3,12,6,0.75)' },
      ]),
    },
    fonts: { ...BASE_FONTS },
    radius: 4,
    glow: false,
    shadow: '0 24px 60px rgba(0,0,0,0.45)',
    textShadow: '0 2px 14px rgba(0,0,0,0.75)',
    sample: SAMPLE,
  },
  {
    id: 'neon',
    name: 'Neon',
    desc: 'Midnight blue, neon cyan glow',
    light: false,
    colors: {
      bg: '#070B1E',
      surface: '#0D1430',
      fg: '#EAF6FF',
      muted: '#93A8CC',
      accent: '#22D3EE',
      onAccent: '#04222B',
      hero: '#A5F3FC',
      subtitle: '#FFFFFF',
      wordBox: '#0E7490',
      onWordBox: '#FFFFFF',
      border: 'rgba(34,211,238,0.35)',
      correct: '#34D399',
      wrong: '#FB7185',
    },
    gradients: {
      background: gradient(160, [
        { offset: 0, color: '#101B45' },
        { offset: 0.55, color: '#070B1E' },
        { offset: 1, color: '#03050F' },
      ]),
      hero: gradient(90, [
        { offset: 0, color: '#A5F3FC' },
        { offset: 0.55, color: '#22D3EE' },
        { offset: 1, color: '#818CF8' },
      ]),
      pill: gradient(90, [
        { offset: 0, color: '#22D3EE' },
        { offset: 1, color: '#6366F1' },
      ]),
      scrim: gradient(180, [
        { offset: 0, color: 'rgba(0,0,0,0)' },
        { offset: 1, color: 'rgba(2,4,16,0.8)' },
      ]),
    },
    fonts: { ...BASE_FONTS, letterSpacing: '0.02em' },
    radius: 8,
    glow: true,
    shadow: '0 0 32px rgba(34,211,238,0.35), 0 24px 60px rgba(0,0,0,0.5)',
    textShadow: '0 0 18px rgba(34,211,238,0.65), 0 2px 12px rgba(0,0,0,0.8)',
    sample: SAMPLE,
  },
  {
    id: 'studio',
    name: 'Studio',
    desc: 'Clean light card, orange accent',
    light: true,
    colors: {
      bg: '#F4F4F5',
      surface: '#FFFFFF',
      fg: '#17181C',
      muted: '#6B6F78',
      accent: BRAND.orange,
      onAccent: BRAND.onOrange,
      hero: '#17181C',
      subtitle: '#17181C',
      wordBox: BRAND.purple,
      onWordBox: '#FFFFFF',
      border: '#DEDEE2',
      correct: '#16A34A',
      wrong: '#DC2626',
    },
    gradients: {
      background: gradient(180, [
        { offset: 0, color: '#FFFFFF' },
        { offset: 0.55, color: '#F4F4F5' },
        { offset: 1, color: '#EBEBEB' },
      ]),
      hero: gradient(90, [
        { offset: 0, color: '#17181C' },
        { offset: 1, color: '#3A3D45' },
      ]),
      pill: gradient(90, [
        { offset: 0, color: '#FFA26B' },
        { offset: 1, color: '#FF8A50' },
      ]),
      scrim: gradient(180, [
        { offset: 0, color: 'rgba(255,255,255,0)' },
        { offset: 1, color: 'rgba(255,255,255,0.85)' },
      ]),
    },
    fonts: { ...BASE_FONTS, display: INTER, subtitle: HIND },
    radius: 6,
    glow: false,
    shadow: '0 18px 44px rgba(23,24,28,0.14)',
    textShadow: '',
    sample: SAMPLE,
  },
];

/* ------------------------------------------------------------------ */
/* Lookup helpers                                                      */
/* ------------------------------------------------------------------ */

export const AUTO_STYLE_IDS: readonly AutoStyleId[] = AUTO_STYLES.map((s) => s.id);

export const AUTO_STYLES_BY_ID: Readonly<Record<AutoStyleId, AutoStyle>> =
  Object.fromEntries(AUTO_STYLES.map((s) => [s.id, s])) as Record<AutoStyleId, AutoStyle>;

/** Style applied when none is chosen — the locked Reel look. */
export const DEFAULT_AUTO_STYLE: AutoStyle = AUTO_STYLES_BY_ID.reel;

export function isAutoStyleId(value: unknown): value is AutoStyleId {
  return typeof value === 'string' && value in AUTO_STYLES_BY_ID;
}

/** Look up a style by id, falling back to {@link DEFAULT_AUTO_STYLE}. */
export function getAutoStyle(id: string | null | undefined): AutoStyle {
  return isAutoStyleId(id) ? AUTO_STYLES_BY_ID[id] : DEFAULT_AUTO_STYLE;
}

/**
 * CSS custom properties for a style, ready to spread onto an element's
 * `style` prop: `--auto-bg`, `--auto-accent`, `--auto-gradient-hero`, …
 */
export function autoStyleCssVars(style: AutoStyle): Record<string, string> {
  const c = style.colors;
  const g = style.gradients;
  return {
    '--auto-bg': c.bg,
    '--auto-surface': c.surface,
    '--auto-fg': c.fg,
    '--auto-muted': c.muted,
    '--auto-accent': c.accent,
    '--auto-on-accent': c.onAccent,
    '--auto-hero': c.hero,
    '--auto-subtitle': c.subtitle,
    '--auto-word-box': c.wordBox,
    '--auto-on-word-box': c.onWordBox,
    '--auto-border': c.border,
    '--auto-correct': c.correct,
    '--auto-wrong': c.wrong,
    '--auto-gradient-bg': g.background.css,
    '--auto-gradient-hero': g.hero.css,
    '--auto-gradient-pill': g.pill.css,
    '--auto-gradient-scrim': g.scrim.css,
    '--auto-font-display': style.fonts.display,
    '--auto-font-subtitle': style.fonts.subtitle,
    '--auto-font-body': style.fonts.body,
    '--auto-radius': `${style.radius}px`,
    '--auto-shadow': style.shadow,
  };
}
