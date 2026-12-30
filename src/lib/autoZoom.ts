/**
 * autoZoom.ts — auto zoom for talking-head Reels / Shorts.
 *
 * Three moves, composable in one deterministic scale curve:
 *   1. Punch zoom   — quick cut-in on a keyword / caption cue, peak
 *                     1.08–1.18x, short attack, brief hold, smooth release.
 *   2. Slow push-in — gentle drift from `pushInFrom` to `pushInTo` over
 *                     several seconds (keeps a static shot alive).
 *   3. Zoom-out reveal — start tight (`revealFrom`) and ease out to the
 *                     full frame at a chosen moment (scene / hook reveal).
 *
 * Pure logic, no React, no DOM. Preview, canvas and the exporter all call
 * {@link scaleAtTime} / {@link zoomAtTime} with the same settings + cues,
 * so what plays in the editor is exactly what renders.
 *
 * Face safety: zooming about the frame centre crops the forehead/chin of
 * an upper-third talking head. The default transform origin is therefore
 * (50%, 32%) — the eye line of a centred speaker, matching Preview's pan
 * default — and {@link faceSafeOrigin} / {@link assessFaceSafety} keep a
 * detected face inside the visible window. See {@link FACE_SAFE_NOTE}.
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type ZoomTrigger = 'keyword' | 'cue' | 'both';
export type ZoomMove = 'punch' | 'push-in' | 'zoom-out-reveal' | 'none';

/** One punch trigger. `start`/`end` are seconds on the timeline. */
export interface ZoomCue {
  id?: string | number;
  start: number;
  /** Optional end; when later than start + attack, the hold stretches to it. */
  end?: number;
  /** The keyword that fired this cue, when known (for labels / debugging). */
  keyword?: string;
  /** Per-cue peak override, still clamped to 1.08–1.18. */
  strength?: number;
}

/** Structural subset of auto/captions TimedWord (no import coupling). */
export interface ZoomWord {
  word: string;
  start: number;
  end: number;
  isKeyword?: boolean;
}

/** Structural subset of auto/captions CaptionCue. */
export interface ZoomCaptionCue {
  id?: number;
  start: number;
  end: number;
  text?: string;
  words?: ZoomWord[];
}

/** Normalised face rect (0..1, origin top-left) — same shape as faceSafe. */
export interface ZoomFaceBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface AutoZoomSettings {
  enabled: boolean;
  /** Resting scale the moves multiply from. Default 1. */
  baseScale: number;
  /** Hard ceiling for the composed scale. Default 1.18 (face-safe). */
  maxScale: number;
  /** Transform origin, percent of frame. Default 50 / 32 (eye line). */
  originX: number;
  originY: number;
  /** Clamp origin toward the face and warn when the face would crop. */
  faceSafe: boolean;

  punchEnabled: boolean;
  trigger: ZoomTrigger;
  /** Punch peak, clamped to 1.08–1.18. Default 1.13. */
  punchScale: number;
  /** Seconds to reach the peak. Default 0.09 (near cut-in, no jump). */
  punchAttackSec: number;
  /** Seconds held at the peak. Default 0.45. */
  punchHoldSec: number;
  /** Seconds to ease back. Default 0.35. */
  punchReleaseSec: number;
  /** Minimum spacing between punches; closer cues merge. Default 1.2. */
  minGapSec: number;

  pushInEnabled: boolean;
  pushInFrom: number; // default 1.0
  pushInTo: number; // default 1.08
  /** Seconds for the drift; holds at `pushInTo` afterwards. Default 6. */
  pushInDurationSec: number;

  revealEnabled: boolean;
  /** Tight start scale, eases out to 1. Default 1.18. */
  revealFrom: number;
  /** When the reveal starts, seconds. Default 0. */
  revealAtSec: number;
  /** Reveal length, seconds. Default 1.2. */
  revealDurationSec: number;
}

export interface ZoomSample {
  scale: number;
  originX: number;
  originY: number;
  /** Strongest move contributing at this instant. */
  move: ZoomMove;
  /** 0..1 punch envelope (1 = at peak). */
  punchEnvelope: number;
  /** Ready to spread into a style object. */
  transform: string;
  transformOrigin: string;
}

export interface FaceSafety {
  ok: boolean;
  level: 'safe' | 'tight' | 'cropped';
  message: string;
  /** Visible window of the source frame at this scale/origin, normalised. */
  visible: { x: number; y: number; width: number; height: number };
}

// ---------------------------------------------------------------------------
// Constants / defaults
// ---------------------------------------------------------------------------

export const PUNCH_SCALE_MIN = 1.08;
export const PUNCH_SCALE_MAX = 1.18;

export const FACE_SAFE_NOTE =
  'Face-safe: zoom about the eye line (origin 50% / 32%), not frame centre, ' +
  'and keep the composed scale at or under 1.18x. Above that a centred ' +
  'talking head loses forehead or chin; if the speaker sits off-centre, ' +
  'move the origin onto the face instead of raising the scale.';

/** Centred talking head; mirrors DEFAULT_FACE_BOX in auto/faceSafe.ts. */
export const DEFAULT_ZOOM_FACE: ZoomFaceBox = { x: 0.24, y: 0.09, width: 0.52, height: 0.33 };

export const DEFAULT_AUTO_ZOOM: AutoZoomSettings = {
  enabled: true,
  baseScale: 1,
  maxScale: 1.18,
  originX: 50,
  originY: 32,
  faceSafe: true,
  punchEnabled: true,
  trigger: 'keyword',
  punchScale: 1.13,
  punchAttackSec: 0.09,
  punchHoldSec: 0.45,
  punchReleaseSec: 0.35,
  minGapSec: 1.2,
  pushInEnabled: false,
  pushInFrom: 1,
  pushInTo: 1.08,
  pushInDurationSec: 6,
  revealEnabled: false,
  revealFrom: 1.18,
  revealAtSec: 0,
  revealDurationSec: 1.2,
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const finite = (v: number, fallback: number): number => (Number.isFinite(v) ? v : fallback);
export const clampZoom = (v: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, finite(v, min)));
const clamp01 = (v: number): number => clampZoom(v, 0, 1);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const round4 = (v: number): number => Math.round(v * 10000) / 10000;

const easeOutCubic = (t: number): number => 1 - Math.pow(1 - clamp01(t), 3);
const easeInOutCubic = (t: number): number => {
  const p = clamp01(t);
  return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
};
/** Slow push-in: near-linear, softened only at the very ends. */
const easePushIn = (t: number): number => {
  const p = clamp01(t);
  return p * p * (3 - 2 * p) * 0.35 + p * 0.65;
};

/** Punch peak is always inside the house range 1.08–1.18. */
export const clampPunchScale = (v: number): number =>
  clampZoom(v, PUNCH_SCALE_MIN, PUNCH_SCALE_MAX);

/** Fill gaps + clamp every field, so callers may pass partial settings. */
export function normalizeAutoZoom(
  partial: Partial<AutoZoomSettings> = {},
): AutoZoomSettings {
  const s = { ...DEFAULT_AUTO_ZOOM, ...partial };
  return {
    ...s,
    baseScale: clampZoom(s.baseScale, 0.5, 2),
    maxScale: clampZoom(s.maxScale, PUNCH_SCALE_MIN, 1.6),
    originX: clampZoom(s.originX, 0, 100),
    originY: clampZoom(s.originY, 0, 100),
    punchScale: clampPunchScale(s.punchScale),
    punchAttackSec: clampZoom(s.punchAttackSec, 0.01, 1),
    punchHoldSec: clampZoom(s.punchHoldSec, 0, 4),
    punchReleaseSec: clampZoom(s.punchReleaseSec, 0.01, 2),
    minGapSec: clampZoom(s.minGapSec, 0, 10),
    pushInFrom: clampZoom(s.pushInFrom, 0.8, 1.4),
    pushInTo: clampZoom(s.pushInTo, 0.8, 1.4),
    pushInDurationSec: clampZoom(s.pushInDurationSec, 0.5, 60),
    revealFrom: clampZoom(s.revealFrom, 1, 1.6),
    revealAtSec: clampZoom(s.revealAtSec, 0, 3600),
    revealDurationSec: clampZoom(s.revealDurationSec, 0.1, 10),
  };
}

// ---------------------------------------------------------------------------
// Cue building (keyword / caption cue -> punch triggers)
// ---------------------------------------------------------------------------

/**
 * Sort, drop invalid cues and merge any that fall inside `minGapSec`
 * (the earlier cue wins; a stronger merged cue lends its strength).
 */
export function normalizeZoomCues(
  cues: readonly ZoomCue[] = [],
  minGapSec = DEFAULT_AUTO_ZOOM.minGapSec,
): ZoomCue[] {
  const gap = clampZoom(minGapSec, 0, 10);
  const sorted = cues
    .filter((c) => Number.isFinite(c.start) && c.start >= 0)
    .map((c) => ({
      ...c,
      start: round4(c.start),
      end: c.end !== undefined && Number.isFinite(c.end) && c.end > c.start ? round4(c.end) : undefined,
      strength: c.strength !== undefined ? clampPunchScale(c.strength) : undefined,
    }))
    .sort((a, b) => a.start - b.start);

  const out: ZoomCue[] = [];
  for (const cue of sorted) {
    const prev = out[out.length - 1];
    if (prev && cue.start - prev.start < gap) {
      if ((cue.strength ?? 0) > (prev.strength ?? 0)) prev.strength = cue.strength;
      if (cue.end !== undefined) prev.end = Math.max(prev.end ?? 0, cue.end);
      continue;
    }
    out.push({ ...cue });
  }
  return out;
}

/**
 * Build punch cues from caption cues.
 * - trigger 'keyword': one punch per keyword word (`isKeyword`, set by
 *   captions.markKeywords / auto/keyword), timed to the spoken word.
 * - trigger 'cue': one punch per caption cue start.
 * - trigger 'both': keyword punches, plus cue starts with no keyword.
 * Numbers count as keywords when the caller marked them `isKeyword`.
 */
export function buildZoomCues(
  captionCues: readonly ZoomCaptionCue[] = [],
  settings: Partial<AutoZoomSettings> = {},
): ZoomCue[] {
  const s = normalizeAutoZoom(settings);
  const raw: ZoomCue[] = [];
  for (const cue of captionCues) {
    const keywords = (cue.words ?? []).filter((w) => w.isKeyword);
    if (s.trigger !== 'cue') {
      for (const w of keywords) {
        raw.push({ id: cue.id, start: w.start, end: w.end, keyword: w.word });
      }
    }
    if (s.trigger === 'cue' || (s.trigger === 'both' && keywords.length === 0)) {
      raw.push({ id: cue.id, start: cue.start, end: cue.end, keyword: cue.text });
    }
  }
  return normalizeZoomCues(raw, s.minGapSec);
}

// ---------------------------------------------------------------------------
// Face-safe origin / assessment
// ---------------------------------------------------------------------------

/**
 * Origin (percent) that keeps the face framed while zooming.
 * With a detected `face`: horizontally the face centre, vertically the
 * eye line (~38% down the face box). Without one: the settings origin
 * (default 50% / 32%). Either way, face-safe mode clamps the result to
 * the talking-head band so a stray detection / slider cannot fling it.
 */
export function faceSafeOrigin(
  face?: ZoomFaceBox,
  settings: Partial<AutoZoomSettings> = {},
): { originX: number; originY: number } {
  const s = normalizeAutoZoom(settings);
  if (!s.faceSafe) return { originX: s.originX, originY: s.originY };
  const cx = face ? (face.x + face.width / 2) * 100 : s.originX;
  const eyeY = face ? (face.y + face.height * 0.38) * 100 : s.originY;
  return {
    originX: round4(clampZoom(cx, 35, 65)),
    originY: round4(clampZoom(eyeY, 20, 45)),
  };
}

/**
 * Will this scale/origin keep the whole face (plus a small margin) inside
 * the visible window? Visible window for scale s about origin o (0..1):
 * left = o.x * (1 - 1/s), width = 1/s (same for y).
 */
export function assessFaceSafety(
  scale: number,
  origin: { originX: number; originY: number } = { originX: 50, originY: 32 },
  face: ZoomFaceBox = DEFAULT_ZOOM_FACE,
): FaceSafety {
  const s = Math.max(1, finite(scale, 1));
  const ox = clamp01(origin.originX / 100);
  const oy = clamp01(origin.originY / 100);
  const visible = {
    x: ox * (1 - 1 / s),
    y: oy * (1 - 1 / s),
    width: 1 / s,
    height: 1 / s,
  };
  const margin = 0.02;
  const inside =
    face.x >= visible.x + margin &&
    face.y >= visible.y + margin &&
    face.x + face.width <= visible.x + visible.width - margin &&
    face.y + face.height <= visible.y + visible.height - margin;
  const anyCrop =
    face.x < visible.x || face.y < visible.y ||
    face.x + face.width > visible.x + visible.width ||
    face.y + face.height > visible.y + visible.height;

  if (anyCrop) {
    return {
      ok: false, level: 'cropped', visible,
      message: `At ${s.toFixed(2)}x the face is cropped. Lower the scale to ` +
        `${PUNCH_SCALE_MAX.toFixed(2)}x or move the origin onto the face.`,
    };
  }
  if (!inside || s > PUNCH_SCALE_MAX) {
    return {
      ok: true, level: 'tight', visible,
      message: `At ${s.toFixed(2)}x the face fits with little headroom — ` +
        'check forehead and chin before export.',
    };
  }
  return {
    ok: true, level: 'safe', visible,
    message: `At ${s.toFixed(2)}x about ${Math.round(origin.originX)}% / ` +
      `${Math.round(origin.originY)}% the face stays fully framed.`,
  };
}

// ---------------------------------------------------------------------------
// The scale curve
// ---------------------------------------------------------------------------

/** 0..1 punch envelope at `time` for one cue (attack / hold / release). */
export function punchEnvelopeAt(
  time: number,
  cue: ZoomCue,
  settings: Partial<AutoZoomSettings> = {},
): number {
  const s = normalizeAutoZoom(settings);
  const attack = s.punchAttackSec;
  const release = s.punchReleaseSec;
  // A cue with an end holds toward that end, capped so a long caption
  // cue cannot keep the frame punched in for its whole duration.
  const holdEnd = Math.max(
    cue.start + attack + s.punchHoldSec,
    Math.min(cue.end ?? 0, cue.start + attack + s.punchHoldSec + 0.8),
  );
  if (time < cue.start || time >= holdEnd + release) return 0;
  if (time < cue.start + attack) return easeOutCubic((time - cue.start) / attack);
  if (time < holdEnd) return 1;
  return 1 - easeInOutCubic((time - holdEnd) / release);
}

export interface ScaleAtTimeOptions {
  /** Segment/clip start the push-in and reveal are measured from. Default 0. */
  segmentStartSec?: number;
  /** Detected face, used for the face-safe origin. */
  face?: ZoomFaceBox;
}

/**
 * Full sample at `time` (seconds): composed scale, origin and CSS strings.
 * Moves multiply relative to baseScale, then the total is clamped to
 * [0.5, maxScale] so punch + push-in can never over-crop the face.
 */
export function zoomAtTime(
  time: number,
  cues: readonly ZoomCue[] = [],
  settings: Partial<AutoZoomSettings> = {},
  opts: ScaleAtTimeOptions = {},
): ZoomSample {
  const s = normalizeAutoZoom(settings);
  const t = Math.max(0, finite(time, 0));
  const origin = faceSafeOrigin(opts.face, s);
  const done = (scale: number, move: ZoomMove, envelope: number): ZoomSample => {
    const clamped = round4(clampZoom(scale, 0.5, s.maxScale));
    return {
      scale: clamped,
      ...origin,
      move,
      punchEnvelope: round4(clamp01(envelope)),
      transform: `scale(${clamped})`,
      transformOrigin: `${origin.originX}% ${origin.originY}%`,
    };
  };
  if (!s.enabled) return done(s.baseScale, 'none', 0);

  const segStart = Math.max(0, finite(opts.segmentStartSec ?? 0, 0));
  const local = Math.max(0, t - segStart);
  let scale = s.baseScale;
  let move: ZoomMove = 'none';

  // Slow push-in (relative factor, holds at pushInTo after its duration).
  if (s.pushInEnabled) {
    const p = easePushIn(local / s.pushInDurationSec);
    scale *= lerp(s.pushInFrom, s.pushInTo, p);
    if (p > 0 && p < 1) move = 'push-in';
  }

  // Zoom-out reveal: tight until revealAtSec, then ease out to 1.
  if (s.revealEnabled) {
    const revealLocal = local - s.revealAtSec;
    if (revealLocal < 0) {
      scale *= s.revealFrom;
      move = 'zoom-out-reveal';
    } else if (revealLocal < s.revealDurationSec) {
      scale *= lerp(s.revealFrom, 1, easeOutCubic(revealLocal / s.revealDurationSec));
      move = 'zoom-out-reveal';
    }
  }

  // Punch on keyword/cue: strongest envelope wins, never stacks.
  let envelope = 0;
  let peak = s.punchScale;
  if (s.punchEnabled) {
    for (const cue of normalizeZoomCues(cues, s.minGapSec)) {
      const e = punchEnvelopeAt(t, cue, s);
      if (e > envelope) {
        envelope = e;
        peak = clampPunchScale(cue.strength ?? s.punchScale);
      }
    }
    if (envelope > 0) {
      scale *= 1 + (peak - 1) * envelope;
      move = 'punch';
    }
  }

  return done(scale, move, envelope);
}

/**
 * Scale at `time` — the one function preview/export need.
 * `scaleAtTime(t, buildZoomCues(captionCues, settings), settings)`
 */
export function scaleAtTime(
  time: number,
  cues: readonly ZoomCue[] = [],
  settings: Partial<AutoZoomSettings> = {},
  opts: ScaleAtTimeOptions = {},
): number {
  return zoomAtTime(time, cues, settings, opts).scale;
}

/** Alias matching the module name, for call sites that prefer it. */
export const autoZoomScaleAtTime = scaleAtTime;

/** Sampled keyframes for exporters (ffmpeg zoompan / Remotion / canvas). */
export function sampleZoomKeyframes(
  durationSec: number,
  cues: readonly ZoomCue[] = [],
  settings: Partial<AutoZoomSettings> = {},
  stepSec = 1 / 30,
): { time: number; scale: number; originX: number; originY: number }[] {
  const duration = Math.max(0, finite(durationSec, 0));
  const step = clampZoom(stepSec, 1 / 240, 1);
  const frames: { time: number; scale: number; originX: number; originY: number }[] = [];
  for (let t = 0; t <= duration + 1e-9; t += step) {
    const z = zoomAtTime(Math.min(t, duration), cues, settings);
    frames.push({ time: round4(Math.min(t, duration)), scale: z.scale, originX: z.originX, originY: z.originY });
  }
  return frames;
}
