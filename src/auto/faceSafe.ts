/**
 * faceSafe.ts — face-safe zones, subtitle placement and scrim solving for
 * 9:16 vertical video (Reels / Shorts / TikTok).
 *
 * Pure logic, no React, no DOM: every function is deterministic and unit
 * testable. Renderers (canvas, Remotion, CSS overlay, ffmpeg drawtext) all
 * consume the same numbers from here so preview and export never drift.
 *
 * Coordinate system
 * -----------------
 * All rects are NORMALISED to the frame: x/y/width/height in 0..1,
 * origin at the TOP-LEFT, y growing downward (screen convention).
 * The one exception is `subtitleBottomPct`, which follows the existing
 * editor convention (see cutmaster/FaceSafe.tsx): percent of frame height
 * measured UP from the bottom edge. Default 14, scrim default 42%.
 *
 * The three things an overlay must never cover / be covered by:
 *   1. the speaker's face (expanded by padding — mouth + chin movement),
 *   2. the right-hand action rail (like / comment / share buttons),
 *   3. the platform caption + progress area along the bottom.
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Normalised rect, origin top-left, all fields 0..1. */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Size {
  width: number;
  height: number;
}

/** A detected face. `confidence` 0..1 when the detector provides one. */
export interface FaceBox extends Rect {
  confidence?: number;
}

export type Platform = 'reels' | 'shorts' | 'tiktok' | 'generic';

export type Anchor =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'center-left'
  | 'center'
  | 'center-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export type ViolationCode =
  | 'covers-face'
  | 'inside-platform-zone'
  | 'inside-action-rail'
  | 'outside-safe-margins'
  | 'scrim-too-light'
  | 'too-low'
  | 'too-high';

export interface Violation {
  code: ViolationCode;
  message: string;
  /** 0..1 share of the element's area involved, when measurable. */
  severity: number;
}

export interface SafeMargins {
  /** Normalised margins (0..1 of frame width for left/right, height for top/bottom). */
  top: number;
  bottom: number;
  left: number;
  right: number;
  /** Same margins in pixels for the given frame size. */
  px: { top: number; bottom: number; left: number; right: number };
  /** The rect that remains inside all four margins. */
  safeRect: Rect;
}

export interface ForbiddenZone {
  kind: 'face' | 'action-rail' | 'platform-bottom' | 'platform-top';
  rect: Rect;
  /** Solver penalty weight; face zones hurt the most. */
  weight: number;
}

export interface SubtitleSolution {
  ok: boolean;
  /** Percent of frame height from the bottom edge to the subtitle band's bottom. */
  subtitleBottomPct: number;
  /** Normalised rect of the subtitle band. */
  rect: Rect;
  /** Recommended black-scrim opacity, 0..1. */
  scrimOpacity: number;
  /** CSS gradient for the scrim layer behind the subtitle. */
  scrimGradient: string;
  violations: Violation[];
  /** Score of the chosen candidate; lower is better, 0 is perfect. */
  score: number;
}

export interface PlacementSolution {
  ok: boolean;
  rect: Rect;
  anchor: Anchor;
  violations: Violation[];
  score: number;
}

// ---------------------------------------------------------------------------
// Constants (kept in sync with cutmaster/FaceSafe.tsx defaults)
// ---------------------------------------------------------------------------

export const FRAME_9_16: Size = { width: 1080, height: 1920 };

export const DEFAULT_SUBTITLE_BOTTOM_PCT = 14;
export const DEFAULT_SCRIM_OPACITY = 0.42;
/** Subtitle band height as a share of frame height (two short lines). */
export const SUBTITLE_BAND_HEIGHT = 0.09;
/** Platform caption / progress area occupies roughly the bottom 10%. */
export const PLATFORM_BOTTOM_ZONE = 0.1;
/** Right action rail width as a share of frame width. */
export const ACTION_RAIL_WIDTH = 0.13;
/** Extra clearance kept around a detected face, as a share of face size. */
export const FACE_PADDING_RATIO = 0.18;
/** Minimum readable scrim over bright/unknown stock (editor rule: 30–55%). */
export const SCRIM_MIN = 0.3;
export const SCRIM_MAX = 0.85;

/**
 * Fallback face box when detection finds nothing: a centred talking head.
 * Matches the editor preview (left/right 24%, top 9%, bottom edge at 58%
 * measured from the bottom, i.e. y + height = 0.42).
 */
export const DEFAULT_FACE_BOX: Rect = { x: 0.24, y: 0.09, width: 0.52, height: 0.33 };

/**
 * Safe margins per platform, normalised. `right` is deliberately wide:
 * it clears the action rail. `bottom` clears captions + progress bar.
 */
const PLATFORM_MARGINS: Record<Platform, { top: number; bottom: number; left: number; right: number }> = {
  generic: { top: 0.08, bottom: 0.1, left: 0.06, right: 0.16 },
  reels: { top: 0.08, bottom: 0.11, left: 0.06, right: 0.16 },
  shorts: { top: 0.07, bottom: 0.1, left: 0.06, right: 0.15 },
  tiktok: { top: 0.08, bottom: 0.12, left: 0.06, right: 0.16 },
};

// ---------------------------------------------------------------------------
// Small numeric / rect helpers
// ---------------------------------------------------------------------------

export const clamp = (v: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, v));

const clamp01 = (v: number): number => clamp(v, 0, 1);

export const rectRight = (r: Rect): number => r.x + r.width;
export const rectBottom = (r: Rect): number => r.y + r.height;
export const rectArea = (r: Rect): number => Math.max(0, r.width) * Math.max(0, r.height);
export const rectCenter = (r: Rect): { x: number; y: number } => ({
  x: r.x + r.width / 2,
  y: r.y + r.height / 2,
});

/** Intersection rect, or null when the rects do not overlap. */
export function intersectRect(a: Rect, b: Rect): Rect | null {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const width = Math.min(rectRight(a), rectRight(b)) - x;
  const height = Math.min(rectBottom(a), rectBottom(b)) - y;
  if (width <= 0 || height <= 0) return null;
  return { x, y, width, height };
}

export const overlapArea = (a: Rect, b: Rect): number => {
  const hit = intersectRect(a, b);
  return hit ? rectArea(hit) : 0;
};

/** Share of `a`'s area covered by `b`, 0..1. */
export function overlapRatio(a: Rect, b: Rect): number {
  const area = rectArea(a);
  return area <= 0 ? 0 : clamp01(overlapArea(a, b) / area);
}

export function containsRect(outer: Rect, inner: Rect, epsilon = 1e-6): boolean {
  return (
    inner.x >= outer.x - epsilon &&
    inner.y >= outer.y - epsilon &&
    rectRight(inner) <= rectRight(outer) + epsilon &&
    rectBottom(inner) <= rectBottom(outer) + epsilon
  );
}

/** Grow (or shrink, with negative padding) a rect, clamped to the frame. */
export function expandRect(r: Rect, padX: number, padY: number): Rect {
  const x = clamp01(r.x - padX);
  const y = clamp01(r.y - padY);
  return {
    x,
    y,
    width: clamp01(rectRight(r) + padX) - x,
    height: clamp01(rectBottom(r) + padY) - y,
  };
}

/** Smallest rect containing all inputs; null for an empty list. */
export function unionRects(rects: Rect[]): Rect | null {
  if (rects.length === 0) return null;
  const x = Math.min(...rects.map((r) => r.x));
  const y = Math.min(...rects.map((r) => r.y));
  const right = Math.max(...rects.map(rectRight));
  const bottom = Math.max(...rects.map(rectBottom));
  return { x, y, width: right - x, height: bottom - y };
}

export function toPixels(r: Rect, frame: Size = FRAME_9_16): Rect {
  return {
    x: Math.round(r.x * frame.width),
    y: Math.round(r.y * frame.height),
    width: Math.round(r.width * frame.width),
    height: Math.round(r.height * frame.height),
  };
}

export function fromPixels(r: Rect, frame: Size = FRAME_9_16): Rect {
  return {
    x: r.x / frame.width,
    y: r.y / frame.height,
    width: r.width / frame.width,
    height: r.height / frame.height,
  };
}

// ---------------------------------------------------------------------------
// Safe margins & forbidden zones
// ---------------------------------------------------------------------------

export function getSafeMargins(
  platform: Platform = 'generic',
  frame: Size = FRAME_9_16,
): SafeMargins {
  const m = PLATFORM_MARGINS[platform];
  return {
    ...m,
    px: {
      top: Math.round(m.top * frame.height),
      bottom: Math.round(m.bottom * frame.height),
      left: Math.round(m.left * frame.width),
      right: Math.round(m.right * frame.width),
    },
    safeRect: {
      x: m.left,
      y: m.top,
      width: 1 - m.left - m.right,
      height: 1 - m.top - m.bottom,
    },
  };
}

/** Face rect expanded by padding so overlays clear chin/mouth movement. */
export function faceKeepOut(face: Rect, paddingRatio = FACE_PADDING_RATIO): Rect {
  // Pad more below the chin than above the hairline: speech moves down.
  const padX = face.width * paddingRatio;
  const x = clamp01(face.x - padX);
  const y = clamp01(face.y - face.height * paddingRatio * 0.6);
  return {
    x,
    y,
    width: clamp01(rectRight(face) + padX) - x,
    height: clamp01(rectBottom(face) + face.height * paddingRatio * 1.4) - y,
  };
}

/**
 * All zones an overlay should avoid: padded faces + platform UI.
 * Low-confidence faces (< 0.4) are ignored; no faces at all falls back to
 * the default talking-head box unless `useDefaultFace` is false.
 */
export function getForbiddenZones(
  faces: FaceBox[] = [],
  opts: { platform?: Platform; useDefaultFace?: boolean; facePaddingRatio?: number } = {},
): ForbiddenZone[] {
  const platform = opts.platform ?? 'generic';
  const margins = PLATFORM_MARGINS[platform];
  const usable = faces.filter((f) => (f.confidence ?? 1) >= 0.4 && f.width > 0 && f.height > 0);
  const effective: Rect[] =
    usable.length > 0 ? usable : opts.useDefaultFace === false ? [] : [DEFAULT_FACE_BOX];

  const zones: ForbiddenZone[] = effective.map((face) => ({
    kind: 'face' as const,
    rect: faceKeepOut(face, opts.facePaddingRatio),
    weight: 100,
  }));
  zones.push(
    {
      kind: 'action-rail',
      rect: { x: 1 - ACTION_RAIL_WIDTH, y: 0.38, width: ACTION_RAIL_WIDTH, height: 1 - 0.38 - margins.bottom },
      weight: 40,
    },
    {
      kind: 'platform-bottom',
      rect: { x: 0, y: 1 - margins.bottom, width: 1, height: margins.bottom },
      weight: 60,
    },
    {
      kind: 'platform-top',
      rect: { x: 0, y: 0, width: 1, height: margins.top },
      weight: 25,
    },
  );
  return zones;
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

/**
 * Check one placed element against faces + platform UI.
 * Returns every violation found (empty array = face-safe).
 */
export function validatePlacement(
  rect: Rect,
  faces: FaceBox[] = [],
  opts: { platform?: Platform; scrimOpacity?: number; useDefaultFace?: boolean } = {},
): Violation[] {
  const platform = opts.platform ?? 'generic';
  const { safeRect } = getSafeMargins(platform);
  const violations: Violation[] = [];

  for (const zone of getForbiddenZones(faces, { platform, useDefaultFace: opts.useDefaultFace })) {
    const ratio = overlapRatio(rect, zone.rect);
    if (ratio <= 0.001) continue;
    if (zone.kind === 'face') {
      violations.push({
        code: 'covers-face',
        message: 'Overlay covers the speaker face. Move it clear of the face box.',
        severity: ratio,
      });
    } else if (zone.kind === 'action-rail') {
      violations.push({
        code: 'inside-action-rail',
        message: 'Overlay sits under the right action rail (like/comment/share).',
        severity: ratio,
      });
    } else {
      violations.push({
        code: 'inside-platform-zone',
        message:
          zone.kind === 'platform-bottom'
            ? 'Overlay sits inside the platform caption and progress area.'
            : 'Overlay sits inside the platform top bar area.',
        severity: ratio,
      });
    }
  }

  if (!containsRect(safeRect, rect)) {
    violations.push({
      code: 'outside-safe-margins',
      message: 'Overlay extends beyond the 9:16 safe margins.',
      severity: clamp01(1 - overlapRatio(rect, safeRect)),
    });
  }
  if (opts.scrimOpacity !== undefined && opts.scrimOpacity < 0.2) {
    violations.push({
      code: 'scrim-too-light',
      message: 'Scrim may wash out over bright stock. A scrim of 30-55% reads safely.',
      severity: clamp01((0.2 - opts.scrimOpacity) / 0.2),
    });
  }
  return violations;
}

export const isFaceSafe = (
  rect: Rect,
  faces: FaceBox[] = [],
  opts: Parameters<typeof validatePlacement>[2] = {},
): boolean => validatePlacement(rect, faces, opts).length === 0;

// ---------------------------------------------------------------------------
// Scrim opacity
// ---------------------------------------------------------------------------

/**
 * Recommend black-scrim opacity (0..1) for white subtitle text.
 *
 * With `backgroundLuminance` (relative luminance 0..1 sampled behind the
 * subtitle) it solves for WCAG contrast >= `targetContrast` (default 4.5):
 * a black scrim of opacity a scales background luminance to ~(1-a)·L, and
 * contrast = 1.05 / (L' + 0.05). Without a sample it returns the editor
 * default, raised when the band unavoidably overlaps the face/body so the
 * text still separates from skin and clothing.
 */
export function recommendScrimOpacity(opts: {
  backgroundLuminance?: number;
  targetContrast?: number;
  /** 0..1 share of the subtitle band overlapping a face keep-out zone. */
  faceOverlapRatio?: number;
  min?: number;
  max?: number;
} = {}): number {
  const min = opts.min ?? SCRIM_MIN;
  const max = opts.max ?? SCRIM_MAX;
  let opacity: number;

  if (opts.backgroundLuminance === undefined) {
    opacity = DEFAULT_SCRIM_OPACITY;
  } else {
    const target = opts.targetContrast ?? 4.5;
    const maxBg = 1.05 / target - 0.05; // brightest background that still passes
    const lum = clamp01(opts.backgroundLuminance);
    opacity = lum <= maxBg ? min : 1 - maxBg / lum;
  }

  const overlap = clamp01(opts.faceOverlapRatio ?? 0);
  if (overlap > 0) opacity = Math.max(opacity, DEFAULT_SCRIM_OPACITY + overlap * 0.25);

  return clamp(Math.round(opacity * 100) / 100, min, max);
}

/** Bottom-anchored scrim gradient covering the subtitle band plus feather. */
export function scrimGradient(scrimOpacity: number): string {
  const a = clamp01(scrimOpacity).toFixed(2);
  return `linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,${a}) 100%)`;
}

/** Height (share of frame) the scrim layer should span for a subtitle band. */
export function scrimHeight(subtitleBottomPct: number, bandHeight = SUBTITLE_BAND_HEIGHT): number {
  return clamp(subtitleBottomPct / 100 + bandHeight + 0.1, 0, 0.72);
}

// ---------------------------------------------------------------------------
// Subtitle solver
// ---------------------------------------------------------------------------

export interface SubtitleSolveOptions {
  faces?: FaceBox[];
  platform?: Platform;
  /** Preferred bottom position, % from bottom. Default 14. */
  preferredBottomPct?: number;
  /** Number of subtitle lines; each extra line grows the band upward. */
  lines?: 1 | 2 | 3;
  /** Explicit band height (share of frame); overrides `lines`. */
  bandHeight?: number;
  backgroundLuminance?: number;
  /** Hard bounds for the search, % from bottom. Defaults: platform zone .. 52. */
  minBottomPct?: number;
  maxBottomPct?: number;
  useDefaultFace?: boolean;
}

/** Normalised subtitle band rect for a bottom position. */
export function subtitleRect(
  subtitleBottomPct: number,
  opts: { platform?: Platform; bandHeight?: number } = {},
): Rect {
  const margins = PLATFORM_MARGINS[opts.platform ?? 'generic'];
  const height = opts.bandHeight ?? SUBTITLE_BAND_HEIGHT;
  return {
    x: margins.left,
    y: 1 - subtitleBottomPct / 100 - height,
    width: 1 - margins.left - margins.right,
    height,
  };
}

/**
 * Pick the subtitle bottom position: as close to the preferred spot as
 * possible while clearing the face and the platform zone. Searches in
 * 0.5% steps and scores every candidate, so the result is the global
 * optimum on that grid — never a guess. When no position is fully clear
 * (huge close-up face), it returns the least-bad spot with `ok: false`
 * and a stronger scrim instead of silently covering the speaker.
 */
export function solveSubtitlePosition(opts: SubtitleSolveOptions = {}): SubtitleSolution {
  const platform = opts.platform ?? 'generic';
  const margins = PLATFORM_MARGINS[platform];
  const preferred = opts.preferredBottomPct ?? DEFAULT_SUBTITLE_BOTTOM_PCT;
  const bandHeight =
    opts.bandHeight ?? SUBTITLE_BAND_HEIGHT * (opts.lines === 1 ? 0.62 : opts.lines === 3 ? 1.38 : 1);
  const minPct = opts.minBottomPct ?? margins.bottom * 100;
  const maxPct = opts.maxBottomPct ?? 52;
  const zones = getForbiddenZones(opts.faces ?? [], {
    platform,
    useDefaultFace: opts.useDefaultFace,
  });

  let best: { pct: number; rect: Rect; score: number; faceOverlap: number } | null = null;
  for (let pct = minPct; pct <= maxPct + 1e-9; pct += 0.5) {
    const rect = subtitleRect(pct, { platform, bandHeight });
    let score = Math.abs(pct - preferred) * 0.15; // stay near the house style
    let faceOverlap = 0;
    for (const zone of zones) {
      const ratio = overlapRatio(rect, zone.rect);
      if (ratio <= 0) continue;
      score += ratio * zone.weight;
      if (zone.kind === 'face') faceOverlap = Math.max(faceOverlap, ratio);
    }
    if (!best || score < best.score) best = { pct, rect, score, faceOverlap };
  }

  // best is always set: minPct <= maxPct for every platform preset.
  const chosen = best as NonNullable<typeof best>;
  const subtitleBottomPct = Math.round(chosen.pct * 10) / 10;
  const scrimOpacity = recommendScrimOpacity({
    backgroundLuminance: opts.backgroundLuminance,
    faceOverlapRatio: chosen.faceOverlap,
  });
  const violations = validatePlacement(chosen.rect, opts.faces ?? [], {
    platform,
    scrimOpacity,
    useDefaultFace: opts.useDefaultFace,
  });
  if (subtitleBottomPct < PLATFORM_BOTTOM_ZONE * 100) {
    violations.push({
      code: 'too-low',
      message: 'Subtitle sits inside the platform caption and progress area. Raise it above 10%.',
      severity: clamp01((PLATFORM_BOTTOM_ZONE * 100 - subtitleBottomPct) / 10),
    });
  }

  return {
    ok: violations.length === 0,
    subtitleBottomPct,
    rect: chosen.rect,
    scrimOpacity,
    scrimGradient: scrimGradient(scrimOpacity),
    violations,
    score: Math.round(chosen.score * 1000) / 1000,
  };
}

// ---------------------------------------------------------------------------
// Generic element solver (titles, graphics, CTA, lower-thirds, logos)
// ---------------------------------------------------------------------------

const ANCHOR_POINT: Record<Anchor, { x: number; y: number }> = {
  'top-left': { x: 0, y: 0 },
  'top-center': { x: 0.5, y: 0 },
  'top-right': { x: 1, y: 0 },
  'center-left': { x: 0, y: 0.5 },
  center: { x: 0.5, y: 0.5 },
  'center-right': { x: 1, y: 0.5 },
  'bottom-left': { x: 0, y: 1 },
  'bottom-center': { x: 0.5, y: 1 },
  'bottom-right': { x: 1, y: 1 },
};

export interface PlacementSolveOptions {
  faces?: FaceBox[];
  platform?: Platform;
  /** Preferred corner/edge. Default 'bottom-center'. */
  anchor?: Anchor;
  /** Rects already placed (earlier overlays) to also avoid. */
  avoid?: Rect[];
  useDefaultFace?: boolean;
  /** Grid step for the search, normalised. Default 0.01 (1% of frame). */
  step?: number;
}

/**
 * Place an element of the given normalised size inside the safe margins,
 * as close to `anchor` as possible without covering a face, platform UI,
 * or an already-placed element. Exhaustive grid search — deterministic,
 * and fast (<= ~80x80 candidates at the default step).
 */
export function solvePosition(size: Size, opts: PlacementSolveOptions = {}): PlacementSolution {
  const platform = opts.platform ?? 'generic';
  const anchor = opts.anchor ?? 'bottom-center';
  const step = clamp(opts.step ?? 0.01, 0.002, 0.05);
  const { safeRect } = getSafeMargins(platform);
  const zones = getForbiddenZones(opts.faces ?? [], {
    platform,
    useDefaultFace: opts.useDefaultFace,
  });
  const avoid: ForbiddenZone[] = (opts.avoid ?? []).map((rect) => ({
    kind: 'face',
    rect,
    weight: 30,
  }));

  const width = clamp(size.width, 0.01, safeRect.width);
  const height = clamp(size.height, 0.01, safeRect.height);
  const target = ANCHOR_POINT[anchor];
  const idealX = safeRect.x + target.x * (safeRect.width - width);
  const idealY = safeRect.y + target.y * (safeRect.height - height);

  let best: { rect: Rect; score: number } | null = null;
  for (let y = safeRect.y; y <= rectBottom(safeRect) - height + 1e-9; y += step) {
    for (let x = safeRect.x; x <= rectRight(safeRect) - width + 1e-9; x += step) {
      const rect: Rect = { x, y, width, height };
      // Distance to the anchor spot, weighted so overlap always dominates.
      let score = Math.hypot(x - idealX, y - idealY) * 10;
      for (const zone of [...zones, ...avoid]) {
        const ratio = overlapRatio(rect, zone.rect);
        if (ratio > 0) score += ratio * zone.weight;
      }
      if (!best || score < best.score) best = { rect, score };
    }
  }

  const chosen = best as NonNullable<typeof best>;
  const rect: Rect = {
    x: Math.round(chosen.rect.x * 1000) / 1000,
    y: Math.round(chosen.rect.y * 1000) / 1000,
    width,
    height,
  };
  const violations = validatePlacement(rect, opts.faces ?? [], {
    platform,
    useDefaultFace: opts.useDefaultFace,
  });
  return {
    ok: violations.length === 0,
    rect,
    anchor,
    violations,
    score: Math.round(chosen.score * 1000) / 1000,
  };
}

// ---------------------------------------------------------------------------
// Temporal smoothing (per-frame face tracks -> stable subtitle position)
// ---------------------------------------------------------------------------

/**
 * Smooth a series of per-frame subtitle bottom positions so the band does
 * not jitter as the face moves. Exponential smoothing plus a max step per
 * frame; a genuine large move still arrives within a few frames.
 */
export function smoothSubtitleTrack(
  bottomPcts: number[],
  opts: { alpha?: number; maxStepPct?: number } = {},
): number[] {
  const alpha = clamp(opts.alpha ?? 0.35, 0.05, 1);
  const maxStep = opts.maxStepPct ?? 1.5;
  const out: number[] = [];
  for (const target of bottomPcts) {
    if (out.length === 0) {
      out.push(target);
      continue;
    }
    const prev = out[out.length - 1];
    const delta = clamp((target - prev) * alpha, -maxStep, maxStep);
    out.push(Math.round((prev + delta) * 10) / 10);
  }
  return out;
}

// ---------------------------------------------------------------------------
// CSS helpers for overlay renderers
// ---------------------------------------------------------------------------

/** Absolute-position style (percent strings) for a normalised rect. */
export function rectToCss(r: Rect): Record<string, string> {
  const pct = (v: number): string => `${Math.round(v * 1000) / 10}%`;
  return {
    position: 'absolute',
    left: pct(r.x),
    top: pct(r.y),
    width: pct(r.width),
    height: pct(r.height),
  };
}

/** Style for the subtitle band + its scrim, ready to spread into a div. */
export function subtitleCss(solution: SubtitleSolution): {
  band: Record<string, string>;
  scrim: Record<string, string>;
} {
  return {
    band: {
      ...rectToCss(solution.rect),
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      textAlign: 'center',
    },
    scrim: {
      position: 'absolute',
      left: '0%',
      right: '0%',
      bottom: '0%',
      height: `${Math.round(scrimHeight(solution.subtitleBottomPct, solution.rect.height) * 1000) / 10}%`,
      background: solution.scrimGradient,
      pointerEvents: 'none',
    },
  };
}
