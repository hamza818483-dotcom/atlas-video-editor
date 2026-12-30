/**
 * styleRegistry — PLUGGABLE CutMaster style engine.
 *
 * A style is pure config: colours, gradient, font, layout, animation,
 * subtitle, sound defaults and which scene-drawer variant renders it.
 * Adding a new style NEVER needs code changes in the flow or drawer:
 *
 *   1. Add one object to BUILTIN_STYLES below, or
 *   2. call registerStyle(config) from anywhere, or
 *   3. import a style JSON in the editor UI (Style tab → Import style);
 *      it is validated, saved to localStorage and appears in the picker.
 *
 * The drawer (sceneDraw.ts) reads only this config, so a config-only
 * style gets preview + MP4 render for free. `variant` picks the drawer
 * flavour: 'classic' (CutMaster free Reel look), 'premium' (ATLAS
 * navy-gold, deeper shadows/gradient ring), 'minimal' (flat, no glow).
 */
import { AUTO_STYLES } from '../auto/styles.ts';

export type StyleVariant = 'classic' | 'premium' | 'minimal';
export type VideoMode = 'full' | 'ring' | 'square-left' | 'mobile';
export type Entrance = 'pop' | 'fade-rise' | 'word-stagger' | 'none';

export interface StyleConfig {
  id: string;
  name: string;
  desc: string;
  /** CutMaster free tier vs ATLAS premium. Display only — all usable. */
  tier: 'free' | 'premium';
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

const HIND = '"Hind Siliguri",sans-serif';
const SAMPLE = { small: 'মাত্র ২ মার্ক', hero: 'নিশ্চিত' };

/** CutMaster free "Reel Edit" look + ATLAS premium navy-gold, config only. */
export const BUILTIN_STYLES: StyleConfig[] = [
  {
    id: 'reel-edit', name: 'Reel Edit', desc: 'CutMaster free style — dark stage, bold lines', tier: 'free', variant: 'classic',
    colors: { bg: '#101114', surface: '#1B1D22', fg: '#FFFFFF', muted: '#B9BDC7', accent: '#E11D48', onAccent: '#FFFFFF', hero: '#FFFFFF', border: 'rgba(255,255,255,0.14)', correct: '#22C55E', wrong: '#EF4444' },
    gradient: { from: '#1E2026', to: '#0B0C0F', angle: 165 },
    font: { display: HIND, subtitle: HIND, weight: 800, heroScale: 1 },
    layout: { videoMode: 'ring', ringSize: 59, textAlign: 'center', radius: 18 },
    animation: { entrance: 'pop', sceneMs: 320, wordPop: true, beatHoldMs: 80 },
    subtitle: { scrimOpacity: 0.55, currentColor: '#F5C542', size: 1 },
    sound: { sfxVol: 45, musicVol: 20, duck: true },
    sample: SAMPLE,
  },
  {
    id: 'atlas-navy-gold', name: 'ATLAS Navy Gold', desc: 'Premium navy stage, gold hero words', tier: 'premium', variant: 'premium',
    colors: { bg: '#071527', surface: '#0D2138', fg: '#F7F3E8', muted: '#A9BCD4', accent: '#F5C542', onAccent: '#1A1206', hero: '#F5C542', border: 'rgba(245,197,66,0.35)', correct: '#4ADE80', wrong: '#F87171' },
    gradient: { from: '#0E2A4A', via: '#071527', to: '#040D1A', angle: 170 },
    font: { display: HIND, subtitle: HIND, weight: 800, heroScale: 1.05 },
    layout: { videoMode: 'ring', ringSize: 59, textAlign: 'center', radius: 22 },
    animation: { entrance: 'word-stagger', sceneMs: 380, wordPop: true, beatHoldMs: 80 },
    subtitle: { scrimOpacity: 0.5, currentColor: '#F5C542', size: 1 },
    sound: { sfxVol: 45, musicVol: 20, duck: true },
    sample: SAMPLE,
  },
];

/** Existing auto styles join the same registry — one picker, no duplicate. */
function fromAutoStyle(s: (typeof AUTO_STYLES)[number]): StyleConfig {
  return {
    id: 'auto-' + s.id, name: s.name, desc: s.desc, tier: 'free',
    variant: s.id === 'gold' ? 'premium' : 'classic',
    colors: { bg: s.colors.bg, surface: s.colors.surface, fg: s.colors.fg, muted: s.colors.muted, accent: s.colors.accent, onAccent: s.colors.onAccent, hero: s.colors.hero, border: s.colors.border, correct: s.colors.correct, wrong: s.colors.wrong },
    gradient: { from: s.colors.surface, to: s.colors.bg, angle: 165 },
    font: { display: s.fonts.display, subtitle: s.fonts.subtitle, weight: 800, heroScale: 1 },
    layout: { videoMode: 'full', ringSize: 59, textAlign: 'center', radius: Math.min(24, s.radius) },
    animation: { entrance: 'pop', sceneMs: 320, wordPop: true, beatHoldMs: 80 },
    subtitle: { scrimOpacity: 0.55, currentColor: s.colors.accent, size: 1 },
    sound: { sfxVol: 45, musicVol: 20, duck: true },
    sample: s.sample,
  };
}

const registry = new Map<string, StyleConfig>();
for (const s of BUILTIN_STYLES) registry.set(s.id, s);
for (const s of AUTO_STYLES) { const c = fromAutoStyle(s); if (!registry.has(c.id)) registry.set(c.id, c); }

const CUSTOM_KEY = 'atlas-cutmaster-custom-styles-v1';

export function listStyles(): StyleConfig[] { return [...registry.values()]; }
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
    layout: { videoMode, ringSize: num(l.ringSize, 59, 20, 95), textAlign: l.textAlign === 'left' ? 'left' : 'center', radius: num(l.radius, 18, 0, 48) },
    animation: { entrance, sceneMs: num(a.sceneMs, 320, 0, 1200), wordPop: a.wordPop !== false, beatHoldMs: num(a.beatHoldMs, 80, 0, 200) },
    subtitle: { scrimOpacity: num(sub.scrimOpacity, 0.55, 0, 0.95), currentColor: color(sub.currentColor, base.subtitle.currentColor), size: num(sub.size, 1, 0.6, 1.6) },
    sound: { sfxVol: num(snd.sfxVol, 45, 0, 100), musicVol: num(snd.musicVol, 20, 0, 100), duck: snd.duck !== false },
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
    const builtinIds = new Set([...BUILTIN_STYLES.map((s) => s.id), ...AUTO_STYLES.map((s) => 'auto-' + s.id)]);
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
  if (BUILTIN_STYLES.some((s) => s.id === id) || id.startsWith('auto-')) return false;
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
  sound: { sfxVol: 45, musicVol: 20, duck: true },
}, null, 2);
