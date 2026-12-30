import type { CSSProperties } from 'react';

/**
 * Auto-mode animation variants (Module 4/22).
 *
 * One self-contained source of truth for scene motion: typed configs,
 * the CSS keyframes/classes that implement them, per-scene variant pools,
 * karaoke word timing, and deterministic "shuffle within the same style"
 * picking — consecutive scenes vary, but the visual style never drifts.
 *
 * Usage:
 *   import { ANIMATION_CSS, animationStyle, variantForScene } from './animations';
 *   <style>{ANIMATION_CSS}</style>
 *   <div style={animationStyle(variantForScene('hook', { seed, index }))}>…</div>
 *   // or class-based: className={animationClassName('card-wipe')}
 */

/* ------------------------------------------------------------------ types */

export type AnimationVariantId =
  | 'fade-rise-blur' // default entrance: fade + rise + un-blur
  | 'word-stagger' // per-word fade-rise-blur, smaller travel
  | 'karaoke' // per-word highlight as each word is spoken
  | 'card-wipe' // card revealed left → right (clip-path)
  | 'card-rise' // card rises + settles, soft shadow feel
  | 'blur-zoom' // scale down from large while un-blurring
  | 'pop-blur' // springy overshoot pop with blur
  | 'slide-blur' // slides in from the left, un-blurring
  | 'line-wipe' // underline / divider grows left → right
  | 'invert' // entrance from colour-inverted to normal
  | 'invert-flash' // mid-scene emphasis: invert, hold, restore
  | 'none';

/** Style families. Shuffling stays inside one family ("same style"). */
export type AnimationStyleId = 'soft' | 'caption' | 'card' | 'punch';

/**
 * Known auto scene kinds. The `(string & {})` arm keeps the union open so
 * scene modules can add kinds without breaking this file; unknown kinds
 * fall back to the default pool.
 */
export type AutoSceneKind =
  | 'hook'
  | 'title'
  | 'fullscreen'
  | 'caption'
  | 'subtitle'
  | 'message'
  | 'number'
  | 'stat'
  | 'steps'
  | 'list'
  | 'chart'
  | 'icon'
  | 'card'
  | 'quote'
  | 'right-wrong'
  | 'switch'
  | 'write-send'
  | 'ticket'
  | 'cta'
  | 'outro'
  | (string & {});

export interface AnimationVariantConfig {
  id: AnimationVariantId;
  name: string;
  description: string;
  /** Style families this variant belongs to (shuffle pools). */
  styles: readonly AnimationStyleId[];
  /** CSS class that runs this variant (see ANIMATION_CSS). */
  className: string;
  /** @keyframes name, or null for `none`. */
  keyframeName: string | null;
  durationMs: number;
  delayMs: number;
  /** Extra delay per item/word when staggering. */
  staggerMs: number;
  easing: string;
  fillMode: 'both' | 'forwards' | 'backwards' | 'none';
  iterationCount: number | 'infinite';
  /** Apply per word (karaoke / word-stagger) instead of to the whole block. */
  perWord: boolean;
  /** Mid-scene emphasis rather than an entrance. */
  emphasis: boolean;
  bestFor: string;
}

export interface AnimationOverrides {
  durationMs?: number;
  delayMs?: number;
  easing?: string;
  iterationCount?: number | 'infinite';
  /** Item/word position; adds `index * staggerMs` to the delay. */
  index?: number;
  staggerMs?: number;
}

export type AnimationSeed = string | number;

/* ---------------------------------------------------------------- easings */

export const ANIMATION_EASINGS = {
  /** Soft deceleration — the house entrance curve. */
  soft: 'cubic-bezier(.22,.61,.36,1)',
  /** Fast out, long settle (slides). */
  swift: 'cubic-bezier(.16,1,.3,1)',
  /** Springy overshoot (pops). */
  pop: 'cubic-bezier(.2,1.4,.3,1)',
  /** Symmetric wipe curve. */
  wipe: 'cubic-bezier(.65,0,.35,1)',
  /** Hard cut feel (invert). */
  snap: 'cubic-bezier(.9,0,.1,1)',
  linear: 'linear',
} as const;

export type AnimationEasingId = keyof typeof ANIMATION_EASINGS;

/* ---------------------------------------------------------------- configs */

export const DEFAULT_ANIMATION_VARIANT: AnimationVariantId = 'fade-rise-blur';
export const DEFAULT_ANIMATION_STYLE: AnimationStyleId = 'soft';

/** Locked subtitle highlight (spoken word) colour. */
export const KARAOKE_HIGHLIGHT_COLOR = '#793CD5';

export const ANIMATION_VARIANTS: Record<AnimationVariantId, AnimationVariantConfig> = {
  'fade-rise-blur': {
    id: 'fade-rise-blur',
    name: 'Fade Rise Blur',
    description: 'Default entrance: fades in, rises 26px and un-blurs into place.',
    styles: ['soft', 'caption', 'card'],
    className: 'auto-anim auto-anim--fade-rise-blur',
    keyframeName: 'auto-fade-rise-blur',
    durationMs: 560,
    delayMs: 0,
    staggerMs: 90,
    easing: ANIMATION_EASINGS.soft,
    fillMode: 'both',
    iterationCount: 1,
    perWord: false,
    emphasis: false,
    bestFor: 'Titles, hooks, body lines',
  },
  'word-stagger': {
    id: 'word-stagger',
    name: 'Word Stagger',
    description: 'Per-word fade-rise-blur with shorter travel, words cascade in.',
    styles: ['soft', 'caption'],
    className: 'auto-anim auto-anim--word-stagger',
    keyframeName: 'auto-word-stagger',
    durationMs: 420,
    delayMs: 0,
    staggerMs: 55,
    easing: ANIMATION_EASINGS.soft,
    fillMode: 'both',
    iterationCount: 1,
    perWord: true,
    emphasis: false,
    bestFor: 'Captions, short lines',
  },
  karaoke: {
    id: 'karaoke',
    name: 'Karaoke',
    description: 'Each word lights up in the highlight colour as it is spoken.',
    styles: ['caption'],
    className: 'auto-anim auto-anim--karaoke auto-karaoke-word',
    keyframeName: 'auto-karaoke',
    durationMs: 320,
    delayMs: 0,
    staggerMs: 320,
    easing: ANIMATION_EASINGS.linear,
    fillMode: 'both',
    iterationCount: 1,
    perWord: true,
    emphasis: false,
    bestFor: 'Subtitles synced to voice',
  },
  'card-wipe': {
    id: 'card-wipe',
    name: 'Card Wipe',
    description: 'Card is revealed left to right with a clip-path wipe.',
    styles: ['card'],
    className: 'auto-anim auto-anim--card-wipe',
    keyframeName: 'auto-card-wipe',
    durationMs: 640,
    delayMs: 0,
    staggerMs: 120,
    easing: ANIMATION_EASINGS.wipe,
    fillMode: 'both',
    iterationCount: 1,
    perWord: false,
    emphasis: false,
    bestFor: 'Cards, tickets, panels',
  },
  'card-rise': {
    id: 'card-rise',
    name: 'Card Rise',
    description: 'Card rises 34px, scales from .97 and settles clean.',
    styles: ['card', 'soft'],
    className: 'auto-anim auto-anim--card-rise',
    keyframeName: 'auto-card-rise',
    durationMs: 600,
    delayMs: 0,
    staggerMs: 120,
    easing: ANIMATION_EASINGS.soft,
    fillMode: 'both',
    iterationCount: 1,
    perWord: false,
    emphasis: false,
    bestFor: 'Cards, list rows, steps',
  },
  'blur-zoom': {
    id: 'blur-zoom',
    name: 'Blur Zoom',
    description: 'Scales down from 1.18 while un-blurring — focus-pull entrance.',
    styles: ['soft', 'punch'],
    className: 'auto-anim auto-anim--blur-zoom',
    keyframeName: 'auto-blur-zoom',
    durationMs: 620,
    delayMs: 0,
    staggerMs: 90,
    easing: ANIMATION_EASINGS.soft,
    fillMode: 'both',
    iterationCount: 1,
    perWord: false,
    emphasis: false,
    bestFor: 'Numbers, icons, hero words',
  },
  'pop-blur': {
    id: 'pop-blur',
    name: 'Pop Blur',
    description: 'Springy overshoot pop from .72 scale, un-blurring on the beat.',
    styles: ['punch'],
    className: 'auto-anim auto-anim--pop-blur',
    keyframeName: 'auto-pop-blur',
    durationMs: 460,
    delayMs: 0,
    staggerMs: 80,
    easing: ANIMATION_EASINGS.pop,
    fillMode: 'both',
    iterationCount: 1,
    perWord: false,
    emphasis: false,
    bestFor: 'Hooks, icons, badges',
  },
  'slide-blur': {
    id: 'slide-blur',
    name: 'Slide Blur',
    description: 'Slides in from the left edge while un-blurring.',
    styles: ['soft'],
    className: 'auto-anim auto-anim--slide-blur',
    keyframeName: 'auto-slide-blur',
    durationMs: 520,
    delayMs: 0,
    staggerMs: 90,
    easing: ANIMATION_EASINGS.swift,
    fillMode: 'both',
    iterationCount: 1,
    perWord: false,
    emphasis: false,
    bestFor: 'Labels, list rows, messages',
  },
  'line-wipe': {
    id: 'line-wipe',
    name: 'Line Wipe',
    description: 'Underline/divider grows left to right from its left origin.',
    styles: ['card', 'soft'],
    className: 'auto-anim auto-anim--line-wipe',
    keyframeName: 'auto-line-wipe',
    durationMs: 520,
    delayMs: 120,
    staggerMs: 90,
    easing: ANIMATION_EASINGS.wipe,
    fillMode: 'both',
    iterationCount: 1,
    perWord: false,
    emphasis: false,
    bestFor: 'Underlines, dividers, chart baselines',
  },
  invert: {
    id: 'invert',
    name: 'Invert',
    description: 'Enters colour-inverted, holds a beat, then snaps to normal.',
    styles: ['punch'],
    className: 'auto-anim auto-anim--invert',
    keyframeName: 'auto-invert',
    durationMs: 560,
    delayMs: 0,
    staggerMs: 0,
    easing: ANIMATION_EASINGS.snap,
    fillMode: 'both',
    iterationCount: 1,
    perWord: false,
    emphasis: false,
    bestFor: 'Hooks, right/wrong reveals, switches',
  },
  'invert-flash': {
    id: 'invert-flash',
    name: 'Invert Flash',
    description: 'Mid-scene emphasis: inverts, holds, restores. Pair with a beat.',
    styles: ['punch'],
    className: 'auto-anim auto-anim--invert-flash',
    keyframeName: 'auto-invert-flash',
    durationMs: 420,
    delayMs: 0,
    staggerMs: 0,
    easing: ANIMATION_EASINGS.snap,
    fillMode: 'both',
    iterationCount: 1,
    perWord: false,
    emphasis: true,
    bestFor: 'Keyword hits, wrong-answer moments',
  },
  none: {
    id: 'none',
    name: 'None',
    description: 'No animation; fully visible immediately.',
    styles: ['soft', 'caption', 'card', 'punch'],
    className: 'auto-anim auto-anim--none',
    keyframeName: null,
    durationMs: 0,
    delayMs: 0,
    staggerMs: 0,
    easing: ANIMATION_EASINGS.linear,
    fillMode: 'both',
    iterationCount: 1,
    perWord: false,
    emphasis: false,
    bestFor: 'Static scenes, reduced motion',
  },
};

export const ANIMATION_VARIANT_LIST: readonly AnimationVariantConfig[] =
  Object.values(ANIMATION_VARIANTS);

export const ANIMATION_STYLE_LIST: readonly {
  id: AnimationStyleId;
  name: string;
  description: string;
}[] = [
  { id: 'soft', name: 'Soft', description: 'Fade-rise-blur family; calm, premium entrances.' },
  { id: 'caption', name: 'Caption', description: 'Word-level motion synced to speech.' },
  { id: 'card', name: 'Card', description: 'Wipes and rises for panels, rows and tickets.' },
  { id: 'punch', name: 'Punch', description: 'Pops and inverts for hooks and emphasis hits.' },
];

/* ------------------------------------------------------- per-scene pools */

/**
 * Ordered variant pool per scene kind. Rotation/shuffle picks from the
 * pool, so a scene type always gets motion that fits it. First entry is
 * the scene's signature entrance.
 */
export const SCENE_ANIMATION_VARIANTS: Record<string, readonly AnimationVariantId[]> = {
  hook: ['pop-blur', 'blur-zoom', 'invert', 'fade-rise-blur'],
  title: ['fade-rise-blur', 'blur-zoom', 'word-stagger'],
  fullscreen: ['blur-zoom', 'fade-rise-blur', 'invert'],
  caption: ['karaoke', 'word-stagger', 'fade-rise-blur'],
  subtitle: ['karaoke', 'word-stagger', 'fade-rise-blur'],
  message: ['slide-blur', 'card-rise', 'fade-rise-blur'],
  number: ['blur-zoom', 'pop-blur', 'fade-rise-blur'],
  stat: ['blur-zoom', 'pop-blur', 'fade-rise-blur'],
  steps: ['card-rise', 'slide-blur', 'fade-rise-blur'],
  list: ['slide-blur', 'card-rise', 'fade-rise-blur'],
  chart: ['card-wipe', 'line-wipe', 'fade-rise-blur'],
  icon: ['pop-blur', 'blur-zoom', 'fade-rise-blur'],
  card: ['card-wipe', 'card-rise', 'fade-rise-blur'],
  quote: ['fade-rise-blur', 'word-stagger', 'blur-zoom'],
  'right-wrong': ['invert', 'pop-blur', 'card-wipe'],
  switch: ['invert', 'pop-blur', 'fade-rise-blur'],
  'write-send': ['word-stagger', 'slide-blur', 'fade-rise-blur'],
  ticket: ['card-wipe', 'card-rise', 'slide-blur'],
  cta: ['pop-blur', 'fade-rise-blur', 'blur-zoom'],
  outro: ['fade-rise-blur', 'blur-zoom', 'word-stagger'],
};

export const DEFAULT_SCENE_VARIANTS: readonly AnimationVariantId[] = [
  'fade-rise-blur',
  'blur-zoom',
  'slide-blur',
  'word-stagger',
];

/* ------------------------------------------------------------------- CSS */

export const ANIMATION_KEYFRAMES_CSS = `
@keyframes auto-fade-rise-blur{0%{opacity:0;transform:translateY(26px);filter:blur(10px)}60%{opacity:1;filter:blur(0)}100%{opacity:1;transform:translateY(0);filter:blur(0)}}
@keyframes auto-word-stagger{0%{opacity:0;transform:translateY(14px) scale(.98);filter:blur(6px)}100%{opacity:1;transform:translateY(0) scale(1);filter:blur(0)}}
@keyframes auto-karaoke{0%{background-color:transparent;color:var(--auto-karaoke-dim,rgba(255,255,255,.45))}18%,100%{background-color:var(--auto-karaoke-highlight,#793CD5);color:var(--auto-karaoke-text,#fff)}}
@keyframes auto-card-wipe{0%{opacity:0;clip-path:inset(0 100% 0 0);transform:translateX(-10px)}35%{opacity:1}100%{opacity:1;clip-path:inset(0 0 0 0);transform:translateX(0)}}
@keyframes auto-card-rise{0%{opacity:0;transform:translateY(34px) scale(.97);filter:blur(4px)}100%{opacity:1;transform:translateY(0) scale(1);filter:blur(0)}}
@keyframes auto-blur-zoom{0%{opacity:0;transform:scale(1.18);filter:blur(16px)}100%{opacity:1;transform:scale(1);filter:blur(0)}}
@keyframes auto-pop-blur{0%{opacity:0;transform:translateY(10px) scale(.72);filter:blur(6px)}60%{opacity:1;transform:translateY(0) scale(1.06);filter:blur(0)}100%{opacity:1;transform:scale(1);filter:blur(0)}}
@keyframes auto-slide-blur{0%{opacity:0;transform:translateX(-36px);filter:blur(6px)}100%{opacity:1;transform:translateX(0);filter:blur(0)}}
@keyframes auto-line-wipe{0%{opacity:0;transform:scaleX(0)}25%{opacity:1}100%{opacity:1;transform:scaleX(1)}}
@keyframes auto-invert{0%{opacity:1;filter:invert(1)}55%{filter:invert(1)}56%,100%{opacity:1;filter:invert(0)}}
@keyframes auto-invert-flash{0%,100%{filter:invert(0)}18%,72%{filter:invert(1)}73%{filter:invert(0)}}
`.trim();

/**
 * Class rules. Duration/delay/easing are CSS variables so callers can tune
 * per element without new classes:
 *   style={{ '--auto-anim-duration': '700ms', '--auto-anim-delay': '90ms' }}
 */
export const ANIMATION_CLASSES_CSS = `
.auto-anim{animation-fill-mode:both;animation-delay:var(--auto-anim-delay,0ms);animation-duration:var(--auto-anim-duration,560ms);animation-timing-function:var(--auto-anim-easing,cubic-bezier(.22,.61,.36,1));animation-iteration-count:var(--auto-anim-iterations,1)}
.auto-anim--fade-rise-blur{animation-name:auto-fade-rise-blur;--auto-anim-duration:560ms;--auto-anim-easing:cubic-bezier(.22,.61,.36,1)}
.auto-anim--word-stagger{animation-name:auto-word-stagger;display:inline-block;--auto-anim-duration:420ms;--auto-anim-easing:cubic-bezier(.22,.61,.36,1)}
.auto-anim--karaoke{animation-name:auto-karaoke;--auto-anim-duration:320ms;--auto-anim-easing:linear}
.auto-karaoke-word{display:inline-block;border-radius:.28em;padding:0 .14em;background-color:transparent;color:var(--auto-karaoke-dim,rgba(255,255,255,.45))}
.auto-anim--card-wipe{animation-name:auto-card-wipe;--auto-anim-duration:640ms;--auto-anim-easing:cubic-bezier(.65,0,.35,1)}
.auto-anim--card-rise{animation-name:auto-card-rise;--auto-anim-duration:600ms;--auto-anim-easing:cubic-bezier(.22,.61,.36,1)}
.auto-anim--blur-zoom{animation-name:auto-blur-zoom;--auto-anim-duration:620ms;--auto-anim-easing:cubic-bezier(.22,.61,.36,1)}
.auto-anim--pop-blur{animation-name:auto-pop-blur;--auto-anim-duration:460ms;--auto-anim-easing:cubic-bezier(.2,1.4,.3,1)}
.auto-anim--slide-blur{animation-name:auto-slide-blur;--auto-anim-duration:520ms;--auto-anim-easing:cubic-bezier(.16,1,.3,1)}
.auto-anim--line-wipe{animation-name:auto-line-wipe;transform-origin:left center;--auto-anim-duration:520ms;--auto-anim-easing:cubic-bezier(.65,0,.35,1)}
.auto-anim--invert{animation-name:auto-invert;--auto-anim-duration:560ms;--auto-anim-easing:cubic-bezier(.9,0,.1,1)}
.auto-anim--invert-flash{animation-name:auto-invert-flash;--auto-anim-duration:420ms;--auto-anim-easing:cubic-bezier(.9,0,.1,1)}
.auto-anim--none{animation:none;opacity:1}
@media (prefers-reduced-motion:reduce){.auto-anim{animation:none!important;opacity:1!important;filter:none!important;transform:none!important;clip-path:none!important}}
`.trim();

/** Keyframes + classes. Inject once per document/frame. */
export const ANIMATION_CSS = `${ANIMATION_KEYFRAMES_CSS}\n${ANIMATION_CLASSES_CSS}`;
export const AUTO_ANIMATION_CSS = ANIMATION_CSS;

/* ---------------------------------------------------------------- karaoke */

export interface KaraokeConfig {
  highlightColor: string;
  textColor: string;
  dimColor: string;
  wordClassName: string;
  /** Fallback per-word duration when total duration is unknown. */
  defaultWordDurationMs: number;
}

export const KARAOKE_CONFIG: KaraokeConfig = {
  highlightColor: KARAOKE_HIGHLIGHT_COLOR,
  textColor: '#fff',
  dimColor: 'rgba(255,255,255,.45)',
  wordClassName: ANIMATION_VARIANTS.karaoke.className,
  defaultWordDurationMs: 320,
};

export interface KaraokeWordTiming {
  index: number;
  startMs: number;
  endMs: number;
  durationMs: number;
  delayMs: number;
}

/**
 * Even per-word timing across `totalDurationMs` (e.g. the voice line's
 * length). With no/zero total, each word gets the default duration.
 */
export function karaokeTiming(
  wordCount: number,
  totalDurationMs?: number,
  startDelayMs = 0,
): KaraokeWordTiming[] {
  const count = Math.max(0, Math.floor(wordCount) || 0);
  const perWord =
    totalDurationMs && totalDurationMs > 0
      ? totalDurationMs / Math.max(1, count)
      : KARAOKE_CONFIG.defaultWordDurationMs;
  return Array.from({ length: count }, (_, index) => ({
    index,
    startMs: Math.round(startDelayMs + index * perWord),
    endMs: Math.round(startDelayMs + (index + 1) * perWord),
    durationMs: Math.round(perWord),
    delayMs: Math.round(startDelayMs + index * perWord),
  }));
}

/** Inline style for one karaoke word. */
export function karaokeWordStyle(
  index: number,
  wordCount: number,
  totalDurationMs?: number,
  startDelayMs = 0,
): CSSProperties {
  const timing = karaokeTiming(wordCount, totalDurationMs, startDelayMs)[index];
  return animationStyle('karaoke', {
    durationMs: timing?.durationMs ?? KARAOKE_CONFIG.defaultWordDurationMs,
    delayMs: timing?.delayMs ?? startDelayMs,
  });
}

/* ---------------------------------------------------------------- lookup */

const VARIANT_ALIASES: Record<string, AnimationVariantId> = {
  fade: 'fade-rise-blur',
  rise: 'fade-rise-blur',
  blur: 'fade-rise-blur',
  'fade-blur': 'fade-rise-blur',
  'fade-rise': 'fade-rise-blur',
  entrance: 'fade-rise-blur',
  stagger: 'word-stagger',
  words: 'word-stagger',
  highlight: 'karaoke',
  wipe: 'card-wipe',
  card: 'card-wipe',
  zoom: 'blur-zoom',
  'zoom-blur': 'blur-zoom',
  pop: 'pop-blur',
  slide: 'slide-blur',
  line: 'line-wipe',
  underline: 'line-wipe',
  flash: 'invert-flash',
  inverted: 'invert',
  off: 'none',
};

export function isAnimationVariantId(value: string): value is AnimationVariantId {
  return value in ANIMATION_VARIANTS;
}

/** Resolve an id or alias (any case, spaces/underscores) to its config. */
export function getAnimationVariant(
  idOrAlias: string | AnimationVariantId | null | undefined,
): AnimationVariantConfig {
  if (!idOrAlias) return ANIMATION_VARIANTS[DEFAULT_ANIMATION_VARIANT];
  const key = String(idOrAlias).trim().toLowerCase().replace(/[\s_]+/g, '-');
  if (isAnimationVariantId(key)) return ANIMATION_VARIANTS[key];
  const alias = VARIANT_ALIASES[key];
  return ANIMATION_VARIANTS[alias ?? DEFAULT_ANIMATION_VARIANT];
}

export function animationClassName(
  idOrAlias: string | AnimationVariantId,
): string {
  return getAnimationVariant(idOrAlias).className;
}

/** All variants in a style family, in catalogue order (excludes `none`). */
export function variantsForStyle(
  style: AnimationStyleId,
): AnimationVariantId[] {
  return ANIMATION_VARIANT_LIST.filter(
    (v) => v.id !== 'none' && v.styles.includes(style),
  ).map((v) => v.id);
}

/**
 * Variant pool for a scene, optionally narrowed to one style family.
 * Falls back scene pool → style pool → default pool, never empty.
 */
export function variantsForScene(
  scene: AutoSceneKind,
  style?: AnimationStyleId,
): AnimationVariantId[] {
  const pool = SCENE_ANIMATION_VARIANTS[String(scene)] ?? DEFAULT_SCENE_VARIANTS;
  if (!style) return [...pool];
  const narrowed = pool.filter((id) =>
    ANIMATION_VARIANTS[id].styles.includes(style),
  );
  if (narrowed.length > 0) return narrowed;
  const stylePool = variantsForStyle(style);
  return stylePool.length > 0 ? stylePool : [...pool];
}

/* ------------------------------------------------- shuffle (same style) */

function hashSeed(seed: AnimationSeed): number {
  const text = String(seed);
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/** Deterministic PRNG (mulberry32) so a seed always renders the same video. */
function seededRandom(seed: AnimationSeed): () => number {
  let state = hashSeed(seed) || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Seeded Fisher–Yates shuffle. Non-mutating; same seed → same order. */
export function shuffleVariants<T>(items: readonly T[], seed: AnimationSeed): T[] {
  const out = [...items];
  const random = seededRandom(seed);
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Shuffled pool restricted to one style family — variety per scene,
 * same visual style across the whole video. Optionally scene-scoped.
 */
export function shuffleSameStyle(
  style: AnimationStyleId = DEFAULT_ANIMATION_STYLE,
  seed: AnimationSeed = 0,
  scene?: AutoSceneKind,
): AnimationVariantId[] {
  const pool = scene ? variantsForScene(scene, style) : variantsForStyle(style);
  return shuffleVariants(pool, `${seed}:${style}:${scene ?? 'all'}`);
}

export interface VariantForSceneOptions {
  /** Scene position in the video; drives rotation/shuffle pick. */
  index?: number;
  seed?: AnimationSeed;
  /** Keep picks inside this style family. */
  style?: AnimationStyleId;
  /** Shuffle the pool (seeded) instead of rotating in catalogue order. */
  shuffle?: boolean;
  /** Previous scene's variant; avoided when the pool allows it. */
  previousId?: AnimationVariantId | null;
}

/**
 * Pick the animation variant for one scene. With `shuffle` + a fixed
 * `style`, a whole video gets varied-but-consistent motion, reproducibly.
 */
export function variantForScene(
  scene: AutoSceneKind,
  options: VariantForSceneOptions = {},
): AnimationVariantId {
  const { index = 0, seed = 0, style, shuffle = false, previousId } = options;
  const pool = variantsForScene(scene, style);
  const order = shuffle
    ? shuffleVariants(pool, `${seed}:${style ?? 'any'}:${String(scene)}`)
    : pool;
  const position = ((Math.floor(index) % order.length) + order.length) % order.length;
  let pick = order[position];
  if (previousId && pick === previousId && order.length > 1) {
    pick = order[(position + 1) % order.length];
  }
  return pick;
}

export interface VariantShuffler {
  /** Next variant; never repeats the previous pick when avoidable. */
  next(scene?: AutoSceneKind): AnimationVariantId;
  reset(): void;
}

/**
 * Stateful picker for a render pass: cycles a shuffled same-style pool,
 * reshuffling each cycle and avoiding a repeat across the boundary.
 * Pass a scene to `next()` to keep picks scene-appropriate.
 */
export function createVariantShuffler(
  style: AnimationStyleId = DEFAULT_ANIMATION_STYLE,
  seed: AnimationSeed = 0,
): VariantShuffler {
  let cycle = 0;
  let queue: AnimationVariantId[] = [];
  let previous: AnimationVariantId | null = null;

  const refill = () => {
    queue = shuffleSameStyle(style, `${seed}:cycle-${cycle}`);
    cycle += 1;
    if (previous && queue.length > 1 && queue[0] === previous) {
      [queue[0], queue[1]] = [queue[1], queue[0]];
    }
  };

  return {
    next(scene?: AutoSceneKind): AnimationVariantId {
      if (scene) {
        const pool = variantsForScene(scene, style);
        const queuedIndex = queue.findIndex((id) => pool.includes(id));
        if (queuedIndex >= 0) {
          const [pick] = queue.splice(queuedIndex, 1);
          previous = pick;
          return pick;
        }
        const pick =
          pool.find((id) => id !== previous) ?? pool[0] ?? DEFAULT_ANIMATION_VARIANT;
        previous = pick;
        return pick;
      }
      if (queue.length === 0) refill();
      const pick = queue.shift() ?? DEFAULT_ANIMATION_VARIANT;
      previous = pick;
      return pick;
    },
    reset(): void {
      cycle = 0;
      queue = [];
      previous = null;
    },
  };
}

/* ------------------------------------------------------------ style output */

function resolveTiming(
  config: AnimationVariantConfig,
  overrides: AnimationOverrides,
): { durationMs: number; delayMs: number; easing: string; iterations: number | 'infinite' } {
  const staggerMs = overrides.staggerMs ?? config.staggerMs;
  const index = Math.max(0, Math.floor(overrides.index ?? 0));
  return {
    durationMs: Math.max(0, overrides.durationMs ?? config.durationMs),
    delayMs: Math.max(0, (overrides.delayMs ?? config.delayMs) + index * staggerMs),
    easing: overrides.easing ?? config.easing,
    iterations: overrides.iterationCount ?? config.iterationCount,
  };
}

/**
 * Inline style that runs a variant (pair with ANIMATION_CSS keyframes,
 * or with the variant's className — inline values win over class vars).
 */
export function animationStyle(
  idOrAlias: string | AnimationVariantId,
  overrides: AnimationOverrides = {},
): CSSProperties {
  const config = getAnimationVariant(idOrAlias);
  if (!config.keyframeName) return { opacity: 1 };
  const { durationMs, delayMs, easing, iterations } = resolveTiming(config, overrides);
  return {
    animationName: config.keyframeName,
    animationDuration: `${durationMs}ms`,
    animationDelay: `${delayMs}ms`,
    animationTimingFunction: easing,
    animationFillMode: config.fillMode,
    animationIterationCount: iterations,
    ...(config.id === 'line-wipe' ? { transformOrigin: 'left center' } : null),
    ...(config.perWord ? { display: 'inline-block' } : null),
  } as CSSProperties;
}

/** `animation: …;` declaration text for HTML-string / export renderers. */
export function animationCssText(
  idOrAlias: string | AnimationVariantId,
  overrides: AnimationOverrides = {},
): string {
  const config = getAnimationVariant(idOrAlias);
  if (!config.keyframeName) return 'animation:none;opacity:1;';
  const { durationMs, delayMs, easing, iterations } = resolveTiming(config, overrides);
  const origin = config.id === 'line-wipe' ? 'transform-origin:left center;' : '';
  return (
    `animation:${config.keyframeName} ${durationMs}ms ${easing} ${delayMs}ms ` +
    `${iterations} ${config.fillMode};${origin}`
  );
}

/** CSS variables for class-based use with tuned timing. */
export function animationCssVars(
  idOrAlias: string | AnimationVariantId,
  overrides: AnimationOverrides = {},
): CSSProperties {
  const config = getAnimationVariant(idOrAlias);
  const { durationMs, delayMs, easing, iterations } = resolveTiming(config, overrides);
  return {
    '--auto-anim-duration': `${durationMs}ms`,
    '--auto-anim-delay': `${delayMs}ms`,
    '--auto-anim-easing': easing,
    '--auto-anim-iterations': String(iterations),
  } as CSSProperties;
}

export default ANIMATION_VARIANTS;
