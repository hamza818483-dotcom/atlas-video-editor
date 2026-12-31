/**
 * styleRegistry — PLUGGABLE CutMaster style engine.
 *
 * A style is pure config: colours, gradient, font, layout, animation,
 * subtitle, sound defaults and which scene-drawer variant renders it.
 * Adding a new style NEVER needs code changes in the flow or drawer:
 *
 *   1. Add one object to BUILTIN_STYLES below, or
 *   2. call registerStyle(config) from anywhere, or
 *   3. importStyleJson(json) from code; it is validated and saved to
 *      localStorage. Pluggable config vitore thake, kintu UI picker-e
 *      shudhu CutMaster-er 5 style card: Reel Edit (FREE) +
 *      Gold/Lime/Neon/Studio (Premium). Extra style card UI-te na
 *      (user order 2026-12-30).
 *
 * The drawer (sceneDraw.ts) reads only this config, so a config-only
 * style gets preview + MP4 render for free. `variant` picks the drawer
 * flavour: 'classic' (CutMaster free Reel look), 'premium' (deeper
 * shadows/gradient ring), 'minimal' (flat, no glow).
 */
export type StyleVariant = 'classic' | 'premium' | 'minimal';
export type VideoMode = 'full' | 'ring' | 'square-left' | 'mobile';
export type Entrance = 'pop' | 'fade-rise' | 'word-stagger' | 'none';

export interface StyleConfig {
  id: string;
  name: string;
  desc: string;
  /** CutMaster free tier vs ATLAS premium. Display only — all usable. */
  tier: 'free' | 'premium';
  /** Template card UI-te dekhabe (future template add). */
  template?: boolean;
  /** Template behaviour: niche kotha onujayi subtitle box on. */
  subtitleOn?: boolean;
  /** Template behaviour: upore topic name box. */
  topicBox?: boolean;
  /** Class clip format: landscape class video majhkhane, faint/blur bg,
   *  upore topic box, niche kotha box (speaker full-screen na). */
  classClip?: boolean;
  /** Guidelines template: emotional premium, logo corner, saved bg music. */
  guidelines?: boolean;
  /** Prompt variant id (cutJson buildCutPrompt). */
  promptVariant?: string;
  skills?: string[];
  variant: StyleVariant;
  colors: {
    bg: string; surface: string; fg: string; muted: string;
    accent: string; onAccent: string; hero: string; border: string;
    correct: string; wrong: string;
  };
  gradient: { from: string; via?: string; to: string; angle: number };
  font: { display: string; subtitle: string; weight: number; heroScale: number };
  layout: { videoMode: VideoMode; ringSize: number; textAlign: 'center' | 'left'; radius: number };
  animation: { entrance: Entrance; sceneMs: number; wordPop: boolean; beatHoldMs: number };
  subtitle: { scrimOpacity: number; currentColor: string; size: number };
  sound: { sfxVol: number; musicVol: number; duck: boolean };
  sample: { small: string; hero: string };
}

const HIND = '"Baloo Da 2","Hind Siliguri",sans-serif'; // CutMaster Bengali font weight 800 ache; Hind max 700, tai true-800 Baloo Da 2
const SAMPLE = { small: 'মাত্র ২ মার্ক', hero: 'নিশ্চিত' };

/** CutMaster style card hubuhu: Reel Edit FREE + Gold/Lime/Neon/Studio Premium. */
export const BUILTIN_STYLES: StyleConfig[] = [
  {
    id: 'reel-edit', name: 'Reel Edit', desc: 'CutMaster free style — blue stage, white lines', tier: 'free', variant: 'classic',
    colors: { bg: '#1F5BFF', surface: '#1443DA', fg: '#FFFFFF', muted: '#C7D6FF', accent: '#C6F01C', onAccent: '#16240A', hero: '#FFFFFF', border: 'rgba(255,255,255,0.28)', correct: '#4ADE80', wrong: '#F87171' },
    gradient: { from: '#1F5BFF', to: '#1443DA', angle: 165 },
    font: { display: HIND, subtitle: HIND, weight: 800, heroScale: 1 },
    layout: { videoMode: 'ring', ringSize: 59, textAlign: 'center', radius: 18 },
    animation: { entrance: 'word-stagger', sceneMs: 380, wordPop: true, beatHoldMs: 80 },
    subtitle: { scrimOpacity: 0.55, currentColor: '#C6F01C', size: 1 },
    sound: { sfxVol: 100, musicVol: 50, duck: true },
    sample: SAMPLE,
  },
  // CutMaster Premium style — oder nam-ei, paywall nai, click-e apply hoy.
  {
    id: 'gold', name: 'Gold', desc: 'Purple stage, gold pill headline', tier: 'premium', variant: 'premium',
    colors: { bg: '#2B0A69', surface: '#34107C', fg: '#FFF3D6', muted: '#D9CEF2', accent: '#F9C846', onAccent: '#201806', hero: '#FFDC7A', border: 'rgba(255,220,122,0.35)', correct: '#4ADE80', wrong: '#F87171' },
    gradient: { from: '#37108A', to: '#1D0549', angle: 170 },
    font: { display: HIND, subtitle: HIND, weight: 800, heroScale: 1.05 },
    layout: { videoMode: 'ring', ringSize: 59, textAlign: 'center', radius: 24 },
    animation: { entrance: 'word-stagger', sceneMs: 360, wordPop: true, beatHoldMs: 80 },
    subtitle: { scrimOpacity: 0.55, currentColor: '#FFDC7A', size: 1 },
    sound: { sfxVol: 100, musicVol: 50, duck: true }, sample: SAMPLE,
  },
  {
    id: 'lime', name: 'Lime', desc: 'Deep green, lime accent bars', tier: 'premium', variant: 'classic',
    colors: { bg: '#0C1A12', surface: '#12241A', fg: '#F2F7EE', muted: '#A9BFA6', accent: '#C6F01C', onAccent: '#16240A', hero: '#D9F99D', border: 'rgba(163,230,53,0.28)', correct: '#A3E635', wrong: '#F87171' },
    gradient: { from: '#14301F', to: '#060F09', angle: 165 },
    font: { display: HIND, subtitle: HIND, weight: 800, heroScale: 1 },
    layout: { videoMode: 'ring', ringSize: 59, textAlign: 'center', radius: 14 },
    animation: { entrance: 'word-stagger', sceneMs: 380, wordPop: true, beatHoldMs: 80 },
    subtitle: { scrimOpacity: 0.55, currentColor: '#C6F01C', size: 1 },
    sound: { sfxVol: 100, musicVol: 50, duck: true }, sample: SAMPLE,
  },
  {
    id: 'neon', name: 'Neon', desc: 'Midnight blue, neon cyan glow', tier: 'premium', variant: 'premium',
    colors: { bg: '#070B1E', surface: '#0D1430', fg: '#EAF6FF', muted: '#93A8CC', accent: '#22D3EE', onAccent: '#04222B', hero: '#A5F3FC', border: 'rgba(34,211,238,0.35)', correct: '#34D399', wrong: '#FB7185' },
    gradient: { from: '#101B45', to: '#03050F', angle: 160 },
    font: { display: HIND, subtitle: HIND, weight: 800, heroScale: 1 },
    layout: { videoMode: 'full', ringSize: 59, textAlign: 'center', radius: 16 },
    animation: { entrance: 'fade-rise', sceneMs: 380, wordPop: true, beatHoldMs: 80 },
    subtitle: { scrimOpacity: 0.6, currentColor: '#22D3EE', size: 1 },
    sound: { sfxVol: 100, musicVol: 50, duck: true }, sample: SAMPLE,
  },
  {
    id: 'studio', name: 'Studio', desc: 'Clean light card, orange accent', tier: 'premium', variant: 'minimal',
    colors: { bg: '#F4F4F5', surface: '#FFFFFF', fg: '#17181C', muted: '#6B6F78', accent: '#F97316', onAccent: '#FFFFFF', hero: '#17181C', border: '#DEDEE2', correct: '#16A34A', wrong: '#DC2626' },
    gradient: { from: '#FFFFFF', to: '#EBEBEB', angle: 180 },
    font: { display: HIND, subtitle: HIND, weight: 800, heroScale: 0.95 },
    layout: { videoMode: 'square-left', ringSize: 59, textAlign: 'left', radius: 16 },
    animation: { entrance: 'fade-rise', sceneMs: 340, wordPop: false, beatHoldMs: 80 },
    subtitle: { scrimOpacity: 0.45, currentColor: '#F97316', size: 1 },
    sound: { sfxVol: 100, musicVol: 50, duck: true }, sample: SAMPLE,
  },
];

const registry = new Map<string, StyleConfig>();
for (const s of BUILTIN_STYLES) registry.set(s.id, s);

const CUSTOM_KEY = 'atlas-cutmaster-custom-styles-v1';

export function listStyles(): StyleConfig[] { return [...registry.values()]; }

/** UI picker-e shudhu ei 5 card, ei order-e — extra/custom card UI-te na. */
export const UI_STYLE_IDS = ['reel-edit', 'gold', 'lime', 'neon', 'studio'] as const;
export function listUiStyles(): StyleConfig[] {
  const base = UI_STYLE_IDS.map((id) => registry.get(id)!).filter(Boolean);
  const templates = listStyles().filter((s) => s.template && !(UI_STYLE_IDS as readonly string[]).includes(s.id));
  return [...base, ...templates];
}
/** Template config gula register (templates/index.ts theke). */
export function registerTemplates(configs: Record<string, unknown>[]): StyleConfig[] {
  return configs.map((c) => registerStyle({ ...c, template: true } as StyleConfig));
}
export function getStyle(id: string | null | undefined): StyleConfig {
  return (id && registry.get(id)) || registry.get('reel-edit')!;
}

/** Register (or replace) a style at runtime. Config in, picker updates. */
export function registerStyle(config: StyleConfig): StyleConfig {
  const valid = validateStyleConfig(config);
  registry.set(valid.id, valid);
  return valid;
}

const HEX = /^#[0-9a-fA-F]{3,8}$/;
function str(v: unknown, fallback: string): string { return typeof v === 'string' && v.trim() ? v.trim() : fallback; }
function color(v: unknown, fallback: string): string {
  return typeof v === 'string' && (HEX.test(v) || v.startsWith('rgba(') || v.startsWith('rgb(')) ? v : fallback;
}
function num(v: unknown, fallback: number, min: number, max: number): number {
  const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

/**
 * Validate + normalise an unknown object into a StyleConfig.
 * Missing fields fall back to Reel Edit, so a partial JSON still works:
 * { "id":"my-style","name":"My Style","colors":{"accent":"#06B6D4"} }
 */
export function validateStyleConfig(raw: unknown): StyleConfig {
  if (!raw || typeof raw !== 'object') throw new Error('Style config must be a JSON object');
  const r = raw as Record<string, any>;
  const base = BUILTIN_STYLES[0];
  const id = str(r.id, '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
  if (!id) throw new Error('Style config needs an "id" (letters, numbers, dashes)');
  const c = (r.colors ?? {}) as Record<string, any>;
  const g = (r.gradient ?? {}) as Record<string, any>;
  const f = (r.font ?? {}) as Record<string, any>;
  const l = (r.layout ?? {}) as Record<string, any>;
  const a = (r.animation ?? {}) as Record<string, any>;
  const sub = (r.subtitle ?? {}) as Record<string, any>;
  const snd = (r.sound ?? {}) as Record<string, any>;
  const variant: StyleVariant = ['classic', 'premium', 'minimal'].includes(r.variant) ? r.variant : base.variant;
  const videoMode: VideoMode = ['full', 'ring', 'square-left', 'mobile'].includes(l.videoMode) ? l.videoMode : base.layout.videoMode;
  const entrance: Entrance = ['pop', 'fade-rise', 'word-stagger', 'none'].includes(a.entrance) ? a.entrance : base.animation.entrance;
  return {
    id,
    name: str(r.name, id),
    desc: str(r.desc, 'Custom style'),
    tier: r.tier === 'premium' ? 'premium' : 'free',
    template: r.template === true,
    subtitleOn: r.subtitleOn === true,
    topicBox: r.topicBox === true,
    classClip: r.classClip === true,
    promptVariant: typeof r.promptVariant === 'string' ? r.promptVariant : undefined,
    skills: Array.isArray(r.skills) ? r.skills.map(String) : undefined,
    variant,
    colors: {
      bg: color(c.bg, base.colors.bg), surface: color(c.surface, base.colors.surface),
      fg: color(c.fg, base.colors.fg), muted: color(c.muted, base.colors.muted),
      accent: color(c.accent, base.colors.accent), onAccent: color(c.onAccent, base.colors.onAccent),
      hero: color(c.hero, base.colors.hero), border: color(c.border, base.colors.border),
      correct: color(c.correct, base.colors.correct), wrong: color(c.wrong, base.colors.wrong),
    },
    gradient: { from: color(g.from, base.gradient.from), via: g.via ? color(g.via, base.gradient.from) : undefined, to: color(g.to, base.gradient.to), angle: num(g.angle, base.gradient.angle, 0, 360) },
    font: { display: str(f.display, base.font.display), subtitle: str(f.subtitle, base.font.subtitle), weight: num(f.weight, base.font.weight, 400, 900), heroScale: num(f.heroScale, 1, 0.6, 1.6) },
    layout: { videoMode, ringSize: num(l.ringSize, 59, 10, 60), textAlign: l.textAlign === 'left' ? 'left' : 'center', radius: num(l.radius, 18, 0, 48) },
    animation: { entrance, sceneMs: num(a.sceneMs, 320, 0, 1200), wordPop: a.wordPop !== false, beatHoldMs: num(a.beatHoldMs, 80, 0, 200) },
    subtitle: { scrimOpacity: num(sub.scrimOpacity, 0.55, 0, 0.95), currentColor: color(sub.currentColor, base.subtitle.currentColor), size: num(sub.size, 1, 0.6, 1.6) },
    sound: { sfxVol: num(snd.sfxVol, 100, 0, 100), musicVol: num(snd.musicVol, 50, 0, 100), duck: snd.duck !== false },
    sample: { small: str(r.sample?.small, SAMPLE.small), hero: str(r.sample?.hero, SAMPLE.hero) },
  };
}

/** Import style JSON text (one object or an array). Persists to localStorage. */
export function importStyleJson(text: string): StyleConfig[] {
  const parsed = JSON.parse(text);
  const items = Array.isArray(parsed) ? parsed : [parsed];
  const added = items.map((item) => registerStyle(item));
  saveCustomStyles();
  return added;
}

function saveCustomStyles(): void {
  try {
    const builtinIds = new Set(BUILTIN_STYLES.map((s) => s.id));
    const custom = listStyles().filter((s) => !builtinIds.has(s.id));
    localStorage.setItem(CUSTOM_KEY, JSON.stringify(custom));
  } catch { /* storage unavailable — style still works this session */ }
}

/** Load user-imported styles from localStorage into the registry. */
export function loadCustomStyles(): StyleConfig[] {
  try {
    const raw = localStorage.getItem(CUSTOM_KEY);
    if (!raw) return [];
    const items = JSON.parse(raw);
    if (!Array.isArray(items)) return [];
    return items.map((item) => { try { return registerStyle(item); } catch { return null; } }).filter(Boolean) as StyleConfig[];
  } catch { return []; }
}

export function removeCustomStyle(id: string): boolean {
  if (BUILTIN_STYLES.some((s) => s.id === id)) return false;
  const ok = registry.delete(id);
  if (ok) saveCustomStyles();
  return ok;
}

/** Template shown in the UI so a new style is copy-edit-paste, no code. */
export const STYLE_TEMPLATE = JSON.stringify({
  id: 'my-new-style', name: 'My New Style', desc: 'Config diye banano style', tier: 'free', variant: 'premium',
  colors: { bg: '#0A1428', surface: '#12233F', fg: '#FFFFFF', muted: '#A9BCD4', accent: '#06B6D4', onAccent: '#04222B', hero: '#67E8F9', border: 'rgba(103,232,249,0.35)', correct: '#4ADE80', wrong: '#F87171' },
  gradient: { from: '#12325E', to: '#050B18', angle: 170 },
  font: { display: HIND, subtitle: HIND, weight: 800, heroScale: 1 },
  layout: { videoMode: 'ring', ringSize: 59, textAlign: 'center', radius: 20 },
  animation: { entrance: 'word-stagger', sceneMs: 360, wordPop: true, beatHoldMs: 80 },
  subtitle: { scrimOpacity: 0.5, currentColor: '#67E8F9', size: 1 },
  sound: { sfxVol: 100, musicVol: 50, duck: true },
}, null, 2);
