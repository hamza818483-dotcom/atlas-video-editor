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
