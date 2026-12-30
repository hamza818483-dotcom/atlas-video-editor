/**
 * faceTrack.ts — head-tracking auto-reframe for the edited preview stage.
 *
 * User rule: matha je dike norbe, screen-o sedike norbe — the speaker
 * stays centred and the frame follows the head, with no jitter.
 *
 * How it works
 * ------------
 * - Frames are sampled from a <video> element via
 *   requestVideoFrameCallback when available (fires per presented frame),
 *   otherwise a throttled interval. Detection itself is throttled to
 *   ~8 samples/sec and never runs concurrently with itself.
 * - Detection uses the browser's built-in Shape Detection API
 *   (window.FaceDetector, Chromium) when present. There is NO fake
 *   fallback: if FaceDetector is missing or its constructor throws, the
 *   tracker reports status 'unsupported' and emits no positions at all,
 *   so the stage simply keeps the manual pan. Nothing is invented.
 * - The largest detected face is the speaker. Its centre (cx, cy in
 *   0..1 of the source frame) is smoothed with an EMA (alpha 0.08) plus
 *   a 0.02 deadzone: movements smaller than 2% of frame width are
 *   ignored outright, larger ones ease in — that pair is what kills
 *   jitter while still following a real head turn.
 * - When no face is found the last smoothed position is held (status
 *   'no-face'); the frame never snaps back to centre on its own.
 *
 * Consumers turn the smoothed cx into a pan with panForFaceX(), which
 * solves the cover-crop offset so the face lands at frame centre
 * (pan/object-position % semantics, same formula drawCover uses).
 * Vertical pan is deliberately left to the manual control: the face
 * belongs in the upper band, clear of the subtitle pill, not centred.
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type FaceTrackStatus = 'unsupported' | 'idle' | 'tracking' | 'no-face' | 'error';

export interface FaceTrackSample {
  /** Smoothed face centre, 0..1 of the source frame. */
  cx: number;
  cy: number;
  /** Unsmoothed centre from this detection (for diagnostics). */
  rawCx: number;
  rawCy: number;
  /** Source video aspect (width / height), for panForFaceX(). */
  aspect: number;
  status: FaceTrackStatus;
  /** performance.now() of the sample. */
  at: number;
}

export interface FaceTrackOptions {
  /** EMA weight for each new sample. Default 0.08. */
  alpha?: number;
  /** Ignore raw movement smaller than this (0..1). Default 0.02. */
  deadzone?: number;
  /** Minimum ms between detections. Default 120 (~8/sec). */
  minIntervalMs?: number;
  onStatus?: (status: FaceTrackStatus) => void;
}

export interface FaceTrackerHandle {
  /** False when window.FaceDetector is unavailable — no fake tracking. */
  supported: boolean;
  stop: () => void;
}

/** EMA smoothing weight: small on purpose, this is the no-jitter knob. */
export const HEAD_TRACK_ALPHA = 0.08;
/** Raw movement under 2% of frame size is treated as stillness. */
export const HEAD_TRACK_DEADZONE = 0.02;
export const HEAD_TRACK_MIN_INTERVAL_MS = 120;

// Minimal Shape Detection API surface (not in TS DOM lib yet).
interface DetectedFaceLike {
  boundingBox: { x: number; y: number; width: number; height: number };
}
interface FaceDetectorLike {
  detect: (source: HTMLVideoElement) => Promise<DetectedFaceLike[]>;
}
type FaceDetectorCtor = new (options?: {
  fastMode?: boolean;
  maxDetectedFaces?: number;
}) => FaceDetectorLike;

type VideoWithFrameCallback = HTMLVideoElement & {
  requestVideoFrameCallback?: (cb: () => void) => number;
  cancelVideoFrameCallback?: (handle: number) => void;
};

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

// ---------------------------------------------------------------------------
// Pure helpers (unit-testable, no DOM)
// ---------------------------------------------------------------------------

/**
 * One EMA + deadzone step for a single axis.
 * Inside the deadzone the previous value is returned untouched, so a
 * still head produces a perfectly still frame.
 */
export function smoothAxis(
  prev: number,
  raw: number,
  alpha: number = HEAD_TRACK_ALPHA,
  deadzone: number = HEAD_TRACK_DEADZONE,
): number {
  const delta = raw - prev;
  if (Math.abs(delta) < deadzone) return prev;
  return clamp01(prev + alpha * delta);
}

export function smoothFace(
  prev: { cx: number; cy: number },
  raw: { cx: number; cy: number },
  alpha: number = HEAD_TRACK_ALPHA,
  deadzone: number = HEAD_TRACK_DEADZONE,
): { cx: number; cy: number } {
  return {
    cx: smoothAxis(prev.cx, raw.cx, alpha, deadzone),
    cy: smoothAxis(prev.cy, raw.cy, alpha, deadzone),
  };
}

/**
 * Pan % (0..100, object-position / drawCover semantics) that puts the
 * face centre at the horizontal centre of a cover-cropped stage.
 *
 * Cover crop scales the source by k = max(1, sourceAspect/stageAspect)
 * times zoom, so the visible window is 1/k of the source width and the
 * offset is (1-k)*pan. Solving offset + k*cx = 0.5 gives
 * pan = (k*cx - 0.5) / (k - 1), clamped to the crop's real range.
 * With no crop headroom (k <= 1, e.g. a 9:16 source at zoom 1) there
 * is nothing to shift, so the pan simply follows cx itself.
 */
export function panForFaceX(
  cx: number,
  opts: { sourceAspect?: number; stageAspect?: number; zoom?: number } = {},
): number {
  const stageAspect = opts.stageAspect && opts.stageAspect > 0 ? opts.stageAspect : 9 / 16;
  const sourceAspect = opts.sourceAspect && opts.sourceAspect > 0 ? opts.sourceAspect : stageAspect;
  const zoom = opts.zoom && opts.zoom > 0 ? opts.zoom : 1;
  const k = Math.max(1, sourceAspect / stageAspect) * zoom;
  const c = clamp01(cx);
  if (k <= 1.02) return Math.round(c * 1000) / 10;
  const pan = ((k * c - 0.5) / (k - 1)) * 100;
  return Math.round(Math.min(100, Math.max(0, pan)) * 10) / 10;
}

export function faceDetectorCtor(): FaceDetectorCtor | null {
  if (typeof window === 'undefined') return null;
  const ctor = (window as unknown as { FaceDetector?: FaceDetectorCtor }).FaceDetector;
  return typeof ctor === 'function' ? ctor : null;
}

export function isFaceTrackingSupported(): boolean {
  return faceDetectorCtor() !== null;
}

// ---------------------------------------------------------------------------
// Tracker
// ---------------------------------------------------------------------------

/**
 * Start tracking the speaker's head in `video`. Samples are delivered
 * to `onSample` with smoothed cx/cy in 0..1. When FaceDetector is
 * unavailable this returns { supported: false } and never calls
 * onSample — the caller keeps its manual pan (honest fallback).
 */
export function startFaceTracking(
  video: HTMLVideoElement,
  onSample: (sample: FaceTrackSample) => void,
  opts: FaceTrackOptions = {},
): FaceTrackerHandle {
  const alpha = opts.alpha ?? HEAD_TRACK_ALPHA;
  const deadzone = opts.deadzone ?? HEAD_TRACK_DEADZONE;
  const minIntervalMs = Math.max(40, opts.minIntervalMs ?? HEAD_TRACK_MIN_INTERVAL_MS);
  const setStatus = (s: FaceTrackStatus) => {
    try {
      opts.onStatus?.(s);
    } catch {
      /* status listener must never break tracking */
    }
  };

  const Ctor = faceDetectorCtor();
  if (!Ctor) {
    setStatus('unsupported');
    return { supported: false, stop: () => {} };
  }

  let detector: FaceDetectorLike;
  try {
    detector = new Ctor({ fastMode: true, maxDetectedFaces: 4 });
  } catch {
    // Present but disabled (flag/policy): same honest fallback.
    setStatus('unsupported');
    return { supported: false, stop: () => {} };
  }

  let stopped = false;
  let inFlight = false;
  let lastRun = 0;
  let smoothed: { cx: number; cy: number } | null = null;
  let status: FaceTrackStatus = 'idle';
  const emitStatus = (s: FaceTrackStatus) => {
    if (s !== status) {
      status = s;
      setStatus(s);
    }
  };

  const detectOnce = async () => {
    if (stopped || inFlight) return;
    const now = performance.now();
    if (now - lastRun < minIntervalMs) return;
    if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;
    lastRun = now;
    inFlight = true;
    try {
      const faces = await detector.detect(video);
      if (stopped) return;
      const usable = (faces || []).filter(
        (f) => f && f.boundingBox && f.boundingBox.width > 0 && f.boundingBox.height > 0,
      );
      if (!usable.length) {
        emitStatus('no-face'); // hold last smoothed position, never snap
        return;
      }
      // Largest face = the speaker; smaller ones are background people.
      const face = usable.reduce((a, b) =>
        b.boundingBox.width * b.boundingBox.height > a.boundingBox.width * a.boundingBox.height
          ? b
          : a,
      );
      const raw = {
        cx: clamp01((face.boundingBox.x + face.boundingBox.width / 2) / video.videoWidth),
        cy: clamp01((face.boundingBox.y + face.boundingBox.height / 2) / video.videoHeight),
      };
      // First lock snaps to the face; after that EMA + deadzone only.
      smoothed = smoothed ? smoothFace(smoothed, raw, alpha, deadzone) : raw;
      emitStatus('tracking');
      onSample({
        cx: smoothed.cx,
        cy: smoothed.cy,
        rawCx: raw.cx,
        rawCy: raw.cy,
        aspect: video.videoWidth / video.videoHeight,
        status: 'tracking',
        at: performance.now(),
      });
    } catch {
      if (!stopped) emitStatus('error');
    } finally {
      inFlight = false;
    }
  };

  // Frame sampling: requestVideoFrameCallback tracks presented frames
  // (and fires once on seek while paused); interval is the fallback.
  const v = video as VideoWithFrameCallback;
  let frameHandle = 0;
  let timer: ReturnType<typeof setInterval> | null = null;
  if (typeof v.requestVideoFrameCallback === 'function') {
    const loop = () => {
      if (stopped) return;
      void detectOnce();
      frameHandle = v.requestVideoFrameCallback!(loop);
    };
    frameHandle = v.requestVideoFrameCallback(loop);
  } else {
    timer = setInterval(() => void detectOnce(), minIntervalMs);
  }
  // One immediate attempt so a paused first frame still locks on.
  void detectOnce();

  return {
    supported: true,
    stop: () => {
      stopped = true;
      if (timer) clearInterval(timer);
      if (frameHandle && typeof v.cancelVideoFrameCallback === 'function') {
        try {
          v.cancelVideoFrameCallback(frameHandle);
        } catch {
          /* already gone */
        }
      }
    },
  };
}
