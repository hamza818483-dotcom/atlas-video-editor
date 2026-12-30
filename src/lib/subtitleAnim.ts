import type * as React from "react";

/**
 * Subtitle entrance animations, driven by a normalized `progress` (0..1).
 *
 * Kinds:
 *  - "fade-blur-drift" (aliases: "fade", "blur", "drift", "fade-blur",
 *    "blur-drift", "fadeBlurDrift") — fades in while un-blurring and
 *    drifting up into place. This is also the default for unknown kinds.
 *  - "pop" (aliases: "scale", "pop-scale") — scales up from 0.6 with a
 *    slight overshoot (easeOutBack) while fading in quickly.
 *  - "word-stagger" (aliases: "stagger", "words") — per-word variant of
 *    fade-blur-drift with a shorter drift; feed it the per-word progress
 *    from {@link staggerProgress} over the tokens from {@link splitWords}.
 *  - "karaoke" — canonical karaoke preset/animation id. No entrance
 *    hiding: every word is visible from cue start (upcoming words dim
 *    white) and its glyphs colour-fill purple at exact word onset.
 *    Per-word state/style live in {@link karaokeWordState} /
 *    {@link karaokeWordStyle} below; rendered by KaraokeCaption.
 *  - "none" — no animation; fully visible at any progress.
 */

const clamp01 = (value: number): number =>
  Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;

/** Smooth deceleration; most of the motion happens early. */
const easeOutCubic = (t: number): number => 1 - Math.pow(1 - t, 3);

/** Deceleration with a gentle overshoot past 1, for the pop scale. */
const easeOutBack = (t: number, overshoot = 1.70158): number => {
  const u = t - 1;
  return 1 + (overshoot + 1) * u * u * u + overshoot * u * u;
};

const round = (value: number): number => Math.round(value * 1000) / 1000;

function fadeBlurDrift(progress: number, driftPx: number, blurPx: number): React.CSSProperties {
  const p = clamp01(progress);
  const eased = easeOutCubic(p);
  const remaining = 1 - eased;
  return {
    opacity: round(eased),
    filter: remaining > 0.001 ? `blur(${round(remaining * blurPx)}px)` : undefined,
    transform:
      remaining > 0.001 ? `translateY(${round(remaining * driftPx)}px)` : undefined,
    willChange: p > 0 && p < 1 ? "opacity, filter, transform" : undefined,
  };
}

function pop(progress: number): React.CSSProperties {
  const p = clamp01(progress);
  const scale = 0.6 + 0.4 * easeOutBack(p);
  return {
    display: "inline-block",
    opacity: round(clamp01(p * 2)),
    transform: p < 1 ? `scale(${round(scale)})` : undefined,
    transformOrigin: "center",
    willChange: p > 0 && p < 1 ? "opacity, transform" : undefined,
  };
}

/**
 * Inline style for a subtitle (or a single word of one) at `progress`
 * through its entrance. `progress` is clamped to 0..1, so callers may
 * pass raw elapsed/duration ratios.
 */
export function entranceStyle(kind: string, progress: number): React.CSSProperties {
  switch (kind) {
    case "karaoke":
    case "karaoke-locked":
    case "karaoke-purple":
      // Upcoming words must already be on screen (dim white) so the
      // purple fill can start exactly at onset; nothing fades in.
      return { opacity: 1 };
    case "none":
      return { opacity: 1 };
    case "pop":
    case "scale":
    case "pop-scale":
      return pop(progress);
    case "word-stagger":
    case "stagger":
    case "words":
      return {
        display: "inline-block",
        ...fadeBlurDrift(progress, 12, 6),
      };
    case "fade-blur-drift":
    case "fadeBlurDrift":
    case "fade-blur":
    case "blur-drift":
    case "fade":
    case "blur":
    case "drift":
    default:
      return fadeBlurDrift(progress, 18, 8);
  }
}

/**
 * Split subtitle text into word tokens for staggered entrances.
 * Collapses runs of whitespace and drops empty tokens, so
 * `splitWords("  hello   world ")` returns `["hello", "world"]`.
 * Render each token in its own span (with a trailing space or gap)
 * and style it with `entranceStyle("word-stagger", staggerProgress(...))`.
 */
export function splitWords(text: string): string[] {
  if (!text) return [];
  return text.split(/\s+/).filter((word) => word.length > 0);
}

/**
 * Per-word progress for a staggered entrance: word `index` of `total`
 * starts `stagger` (fraction of the whole entrance) after the previous
 * word, and every word finishes by the time overall `progress` hits 1.
 */
export function staggerProgress(
  progress: number,
  index: number,
  total: number,
  stagger = 0.08,
): number {
  const p = clamp01(progress);
  if (total <= 1) return p;
  // Cap the step so the last word still gets a usable slice of the timeline.
  const step = Math.min(Math.max(0, stagger), 0.9 / (total - 1));
  const start = Math.min(Math.max(0, index), total - 1) * step;
  const span = 1 - (total - 1) * step;
  return clamp01((p - start) / span);
}

/* ------------------------------------------------------------------ */
/* Karaoke colour-fill (canonical id: "karaoke")                       */
/*                                                                     */
/* Locked ATLAS subtitle treatment: Hind Siliguri Bold, upcoming word  */
/* white (dimmed), spoken word glyphs fill purple #793CD5 starting     */
/* exactly at word onset, done words stay purple. Colour-fill ONLY:    */
/* no background box / pill / padding / border-radius behind the word. */
/* The fill sweeps the glyphs themselves (background-clip:text), the  */
/* same idea as the ASS \kf tag in the export pipeline.                */
/* ------------------------------------------------------------------ */

/** Canonical preset/animation id for the karaoke treatment. */
export const KARAOKE_ID = "karaoke";

/** Legacy ids that must resolve to {@link KARAOKE_ID}, never fall back. */
export const KARAOKE_ALIASES = ["karaoke-locked", "karaoke-purple"] as const;

/** Spoken/done glyph colour. */
export const KARAOKE_SPOKEN_COLOR = "#793CD5";

/** Upcoming glyph colour (rendered at {@link KARAOKE_DIM_OPACITY}). */
export const KARAOKE_UNSPOKEN_COLOR = "#FFFFFF";

/** Opacity of a word that has not been spoken yet. */
export const KARAOKE_DIM_OPACITY = 0.55;

/**
 * Seconds the purple fill takes to sweep one word, starting exactly at
 * onset. Capped at the word's own duration, so a short word still
 * finishes filling before it ends and then stays solid purple.
 */
export const KARAOKE_FILL_SECONDS = 0.12;

/** True for the canonical id and its legacy aliases. */
export function isKaraokeId(id: string | null | undefined): boolean {
  return id === KARAOKE_ID || (KARAOKE_ALIASES as readonly string[]).includes(id ?? "");
}

/** Minimal per-word timing shape (matches auto/captions TimedWord). */
export interface KaraokeTimedWord {
  word: string;
  /** Seconds from timeline start; fill starts exactly here. */
  start: number;
  /** Seconds from timeline start; always > start. */
  end: number;
}

export type KaraokeWordState = "upcoming" | "spoken" | "done";

/**
 * Word state at `time` (seconds). Onset is exact: `time >= start` is
 * already "spoken" (fill fraction 0 at the onset instant, sweeping
 * from there), `time >= end` is "done" and stays purple.
 */
export function karaokeWordState(word: KaraokeTimedWord, time: number): KaraokeWordState {
  if (!Number.isFinite(time) || time < word.start) return "upcoming";
  return time >= word.end ? "done" : "spoken";
}

/**
 * Purple fill fraction (0..1) of a word at `time`: 0 before onset,
 * sweeping to 1 over `fillSeconds` from exact onset (never longer
 * than the word itself), 1 once done. Exporters can map this onto
 * the ASS \kf sweep; the editor preview renders it directly.
 */
export function karaokeFillProgress(
  word: KaraokeTimedWord,
  time: number,
  fillSeconds: number = KARAOKE_FILL_SECONDS,
): number {
  if (!Number.isFinite(time) || time < word.start) return 0;
  if (time >= word.end) return 1;
  const span = Math.min(Math.max(fillSeconds, 0), Math.max(word.end - word.start, 0));
  if (span <= 0) return 1;
  return clamp01((time - word.start) / span);
}

export interface KaraokeStyleOptions {
  spokenColor?: string;
  unspokenColor?: string;
  dimOpacity?: number;
  fillSeconds?: number;
}

/**
 * Inline style for one karaoke word at `time`. Glyph colour only —
 * this never sets background (except the clipped fill gradient),
 * padding, or border-radius, so no box/pill can appear behind a word.
 * No CSS transition: the fill is driven by `time`, so it starts at
 * exact onset with no easing lag. Pair with a container
 * `filter: drop-shadow(...)` for the soft black shadow; text-shadow
 * would paint over the clipped gradient mid-fill.
 */
export function karaokeWordStyle(
  word: KaraokeTimedWord,
  time: number,
  options: KaraokeStyleOptions = {},
): React.CSSProperties {
  const spoken = options.spokenColor ?? KARAOKE_SPOKEN_COLOR;
  const unspoken = options.unspokenColor ?? KARAOKE_UNSPOKEN_COLOR;
  const state = karaokeWordState(word, time);
  if (state === "upcoming") {
    return {
      display: "inline-block",
      color: unspoken,
      opacity: options.dimOpacity ?? KARAOKE_DIM_OPACITY,
    };
  }
  const fill = karaokeFillProgress(word, time, options.fillSeconds);
  if (fill >= 1) {
    return { display: "inline-block", color: spoken, opacity: 1 };
  }
  // Mid-fill: purple sweeps the glyphs left-to-right. The gradient is
  // clipped to the text itself, so nothing paints behind the word.
  const pct = round(fill * 100);
  return {
    display: "inline-block",
    color: "transparent",
    opacity: 1,
    backgroundImage: `linear-gradient(90deg, ${spoken} ${pct}%, ${unspoken} ${pct}%)`,
    WebkitBackgroundClip: "text",
    backgroundClip: "text",
  };
}
