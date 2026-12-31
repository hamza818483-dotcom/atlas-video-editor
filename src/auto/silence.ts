/**
 * silence.ts — CutMaster auto silence / pause cutting (no React).
 *
 * Pipeline:
 *   decodeAudioFile(file)          WebAudio decode of a video/audio file
 *   analyzeSilence(buffer, opts)   RMS windows -> silent runs -> cut plan
 *   analyzeMediaFile(file, opts)   both of the above in one call
 *
 * Pause modes (CutMaster readout):
 *   'short'  Short pauses cut, natural breath kept — only pauses of at
 *            least `minSilenceSec` are shortened down to `keepPauseSec`.
 *   'all'    All silence cut, tight pace — shorter pauses count too and
 *            almost no gap is left behind.
 *   'none'   No pause cut, full video — silence is still detected and
 *            reported, but the keep segments cover the whole source.
 *
 * The result's `segments` (alias `keepSegments`) are the source ranges to
 * keep, each carrying its position on the output timeline, so a renderer
 * can concatenate them and captions can be moved with `remapTime`.
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type PauseMode = 'short' | 'all' | 'none';

export interface SilenceOptions {
  /** Pause mode preset. Default 'short'. Explicit options override it. */
  mode?: PauseMode;
  /**
   * RMS level at or below which a window counts as silence, in dBFS.
   * Higher (less negative) = more sensitive. Default -40 ('all': -38).
   */
  thresholdDb?: number;
  /** RMS analysis window length, seconds. Default 0.02 (20 ms). */
  windowSec?: number;
  /** Step between windows, seconds. Default = windowSec (no overlap). */
  hopSec?: number;
  /**
   * Shortest silent run treated as a pause, seconds.
   * Default 0.45 ('all': 0.18).
   */
  minSilenceSec?: number;
  /**
   * Silent runs separated by speech shorter than this are merged, so a
   * click or breath spike does not split one pause in two. Default 0.05.
   */
  minSpeechSec?: number;
  /**
   * Silence left behind inside a shortened internal pause, seconds,
   * split evenly on both sides of the cut. Default 0.2 ('all': 0.04).
   */
  keepPauseSec?: number;
  /**
   * Silence kept at the very start/end of the file, seconds.
   * Default 0.08 ('all': 0.02).
   */
  edgeKeepSec?: number;
  /** Cuts shorter than this are skipped as not worth a splice. Default 0.05. */
  minCutSec?: number;
  /**
   * Auto-Editor style adaptive threshold: derive the silence level from
   * the recording's own noise floor + speech level instead of a fixed
   * dBFS, so noisy rooms and quiet recordings both cut correctly.
   * Only applies when thresholdDb is not given explicitly. Default true.
   */
  adaptiveThreshold?: boolean;
  /**
   * Kept islands shorter than this, isolated by silence, are treated as
   * clicks / bad-take blips and cut too (Auto-Editor min-clip idea).
   * Default 0.35 (pause margins shoho) ('none': 0, nothing is cut).
   */
  minKeepSec?: number;
}

export interface ResolvedSilenceOptions {
  mode: PauseMode;
  thresholdDb: number;
  windowSec: number;
  hopSec: number;
  minSilenceSec: number;
  minSpeechSec: number;
  keepPauseSec: number;
  edgeKeepSec: number;
  minCutSec: number;
  adaptiveThreshold: boolean;
  minKeepSec: number;
}

/** A detected silent run on the source timeline. */
export interface SilenceSegment {
  index: number;
  start: number;
  end: number;
  duration: number;
  /** Loudest RMS window inside the run (linear, 0..1). */
  peakRms: number;
  /** Mean RMS over the run, in dBFS. */
  meanDb: number;
}

/** A source range removed by the cut plan. */
export interface CutSegment {
  index: number;
  start: number;
  end: number;
  duration: number;
  /** Index of the SilenceSegment this cut came from, when known. */
  silenceIndex: number | null;
}

/** A source range kept in the output, with its output-timeline position. */
export interface KeepSegment {
  index: number;
  /** Source-timeline range (same values as sourceStart/sourceEnd). */
  start: number;
  end: number;
  duration: number;
  sourceStart: number;
  sourceEnd: number;
  /** Where this range lands after the cuts before it are removed. */
  outputStart: number;
  outputEnd: number;
}

/** Alias: the segments a renderer concatenates. */
export type Segment = KeepSegment;

export interface TimeRange {
  start: number;
  end: number;
}

export interface DurationReadout {
  sourceDuration: number;
  outputDuration: number;
  removedDuration: number;
  /** 0..100, one decimal. */
  savedPercent: number;
  silenceCount: number;
  cutCount: number;
  segmentCount: number;
  /** e.g. "1:30.0" */
  sourceLabel: string;
  outputLabel: string;
  removedLabel: string;
  /** e.g. "1:30.0 → 1:12.5 · -17.5s (19.4% shorter) · 8 pauses cut" */
  label: string;
}

export interface SilenceAnalysis {
  mode: PauseMode;
  options: ResolvedSilenceOptions;
  /** Source duration, seconds. */
  duration: number;
  sampleRate: number;
  numberOfChannels: number;
  thresholdDb: number;
  /** Linear RMS threshold derived from thresholdDb. */
  thresholdRms: number;
  /** Every detected pause (also in 'none' mode, where nothing is cut). */
  silences: SilenceSegment[];
  /** Ranges removed by the plan. Empty in 'none' mode. */
  cuts: CutSegment[];
  /** Alias of `cuts`. */
  removedSegments: CutSegment[];
  /** Ranges kept, in order, with output positions. */
  segments: KeepSegment[];
  /** Alias of `segments`. */
  keepSegments: KeepSegment[];
  outputDuration: number;
  removedDuration: number;
  readout: DurationReadout;
  /** Estimated room-noise level (10th percentile window), dBFS. */
  noiseFloorDb: number;
  /** Estimated speech level (90th percentile window), dBFS. */
  speechDb: number;
  /** True when thresholdDb came from the adaptive estimate. */
  adaptive: boolean;
}

export interface DecodedAudio {
  buffer: AudioBuffer;
  duration: number;
  sampleRate: number;
  numberOfChannels: number;
  /** Sample frames per channel. */
  length: number;
  fileName: string | null;
  mimeType: string | null;
}

/** analyzeMediaFile result: the analysis plus the decoded buffer. */
export type FileSilenceAnalysis = SilenceAnalysis & { decoded: DecodedAudio };

export interface DecodeOptions {
  /**
   * Context to decode with. When omitted an OfflineAudioContext is used
   * (no autoplay restriction); a caller-supplied context is left open.
   */
  audioContext?: BaseAudioContext;
  /** Sample rate for the internally created context. Default 44100. */
  sampleRate?: number;
  signal?: AbortSignal;
}

/** One RMS analysis window, from computeRmsWindows. */
export interface RmsWindow {
  start: number;
  end: number;
  rms: number;
  db: number;
  silent: boolean;
}

// ---------------------------------------------------------------------------
// Presets / defaults
// ---------------------------------------------------------------------------

export const PAUSE_MODES: readonly PauseMode[] = ['short', 'all', 'none'];

export const PAUSE_MODE_PRESETS: Record<
  PauseMode,
  Omit<ResolvedSilenceOptions, 'mode' | 'hopSec'>
> = {
  short: {
    thresholdDb: -40,
    windowSec: 0.02,
    minSilenceSec: 0.45,
    minSpeechSec: 0.05,
    keepPauseSec: 0.2,
    edgeKeepSec: 0.08,
    minCutSec: 0.05,
    adaptiveThreshold: true,
    minKeepSec: 0.35,
  },
  all: {
    thresholdDb: -38,
    windowSec: 0.02,
    minSilenceSec: 0.18,
    minSpeechSec: 0.05,
    keepPauseSec: 0.04,
    edgeKeepSec: 0.02,
    minCutSec: 0.03,
    adaptiveThreshold: true,
    minKeepSec: 0.25,
  },
  none: {
    thresholdDb: -40,
    windowSec: 0.02,
    minSilenceSec: 0.45,
    minSpeechSec: 0.05,
    keepPauseSec: 0.2,
    edgeKeepSec: 0.08,
    minCutSec: 0.05,
    adaptiveThreshold: true,
    minKeepSec: 0,
  },
};

export const DEFAULT_SILENCE_OPTIONS: ResolvedSilenceOptions = {
  mode: 'short',
  ...PAUSE_MODE_PRESETS.short,
  hopSec: PAUSE_MODE_PRESETS.short.windowSec,
};

const EPS = 1e-9;

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function pick(value: number | undefined, fallback: number, min: number, max: number): number {
  return value === undefined ? fallback : clamp(value, min, max);
}

/** Merge a mode preset with explicit overrides, clamped to sane ranges. */
export function resolveSilenceOptions(options: SilenceOptions = {}): ResolvedSilenceOptions {
  const mode: PauseMode = options.mode ?? 'short';
  const preset = PAUSE_MODE_PRESETS[mode];
  const windowSec = pick(options.windowSec, preset.windowSec, 0.001, 1);
  return {
    mode,
    thresholdDb: pick(options.thresholdDb, preset.thresholdDb, -90, 0),
    windowSec,
    hopSec: pick(options.hopSec, windowSec, 0.001, 1),
    minSilenceSec: pick(options.minSilenceSec, preset.minSilenceSec, 0, 60),
    minSpeechSec: pick(options.minSpeechSec, preset.minSpeechSec, 0, 10),
    keepPauseSec: pick(options.keepPauseSec, preset.keepPauseSec, 0, 10),
    edgeKeepSec: pick(options.edgeKeepSec, preset.edgeKeepSec, 0, 10),
    minCutSec: pick(options.minCutSec, preset.minCutSec, 0, 10),
    adaptiveThreshold: options.adaptiveThreshold ?? preset.adaptiveThreshold,
    minKeepSec: pick(options.minKeepSec, preset.minKeepSec, 0, 10),
  };
}

// ---------------------------------------------------------------------------
// Level helpers
// ---------------------------------------------------------------------------

/** dBFS -> linear amplitude/RMS. dbToRms(-40) === 0.01. */
export function dbToRms(db: number): number {
  return Math.pow(10, db / 20);
}

/** Linear amplitude/RMS -> dBFS. Silence (0) reads as -Infinity. */
export function rmsToDb(rms: number): number {
  return rms > 0 ? 20 * Math.log10(rms) : -Infinity;
}

// ---------------------------------------------------------------------------
// WebAudio decode
// ---------------------------------------------------------------------------

interface WebkitWindow {
  webkitAudioContext?: typeof AudioContext;
}

function createDecodeContext(sampleRate: number): BaseAudioContext {
  if (typeof OfflineAudioContext !== 'undefined') {
    // 1 frame is enough; decodeAudioData resamples to this rate.
    return new OfflineAudioContext(1, 1, sampleRate);
  }
  const Ctor =
    typeof AudioContext !== 'undefined'
      ? AudioContext
      : (globalThis as WebkitWindow).webkitAudioContext;
  if (!Ctor) throw new Error('WebAudio is not available in this browser.');
  return new Ctor({ sampleRate });
}

function throwIfAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) {
    const err = new Error('Audio decode aborted.');
    err.name = 'AbortError';
    throw err;
  }
}

/**
 * Decode the audio track of a video or audio file with WebAudio.
 * Works for containers/codecs the browser can decode (mp4/aac, webm/opus,
 * mp3, wav, m4a, ogg...). Rejects with a readable error otherwise.
 */
export async function decodeAudioFile(
  input: Blob | ArrayBuffer,
  options: DecodeOptions = {},
): Promise<DecodedAudio> {
  throwIfAborted(options.signal);
  const fileName = input instanceof Blob && 'name' in input ? String(input.name) : null;
  const mimeType = input instanceof Blob && input.type ? input.type : null;
  // decodeAudioData detaches the buffer it is given, so always hand it a copy.
  const bytes =
    input instanceof ArrayBuffer ? input.slice(0) : await input.arrayBuffer();
  throwIfAborted(options.signal);

  const ownContext = options.audioContext === undefined;
  const ctx = options.audioContext ?? createDecodeContext(options.sampleRate ?? 44100);
  try {
    const buffer = await ctx.decodeAudioData(bytes);
    throwIfAborted(options.signal);
    return {
      buffer,
      duration: buffer.duration,
      sampleRate: buffer.sampleRate,
      numberOfChannels: buffer.numberOfChannels,
      length: buffer.length,
      fileName,
      mimeType,
    };
  } catch (cause) {
    if (cause instanceof Error && cause.name === 'AbortError') throw cause;
    const where = fileName ? ` "${fileName}"` : '';
    const err = new Error(
      `Could not decode audio from${where}. The container or codec may not ` +
        'be supported by this browser (try mp4/aac, webm, mp3, wav or m4a).',
    );
    Object.assign(err, { cause });
    throw err;
  } finally {
    if (ownContext && ctx instanceof AudioContext && ctx.state !== 'closed') {
      void ctx.close().catch(() => undefined);
    }
  }
}

/** Alias: the input is usually a video whose audio track we need. */
export const decodeMediaFile = decodeAudioFile;

/** Fetch a URL and decode its audio track. */
export async function decodeAudioUrl(
  url: string,
  options: DecodeOptions = {},
): Promise<DecodedAudio> {
  const res = await fetch(url, { signal: options.signal });
  if (!res.ok) throw new Error(`Could not fetch audio (${res.status}) from ${url}`);
  return decodeAudioFile(await res.blob(), options);
}

// ---------------------------------------------------------------------------
// RMS windows + silence detection (pure, testable without WebAudio)
// ---------------------------------------------------------------------------

/**
 * RMS level of every analysis window across all channels combined.
 * `channels` is one Float32Array per channel (a single array = mono).
 */
export function computeRmsWindows(
  channels: Float32Array | readonly Float32Array[],
  sampleRate: number,
  options: SilenceOptions = {},
): RmsWindow[] {
  const opts = resolveSilenceOptions(options);
  const chans: readonly Float32Array[] =
    channels instanceof Float32Array ? [channels] : channels;
  const frames = chans.reduce((max, c) => Math.max(max, c.length), 0);
  if (frames === 0 || sampleRate <= 0) return [];

  const windowFrames = Math.max(1, Math.round(opts.windowSec * sampleRate));
  const hopFrames = Math.max(1, Math.round(opts.hopSec * sampleRate));
  const thresholdRms = dbToRms(opts.thresholdDb);
  const windows: RmsWindow[] = [];

  for (let startFrame = 0; startFrame < frames; startFrame += hopFrames) {
    const endFrame = Math.min(frames, startFrame + windowFrames);
    let sumSquares = 0;
    let count = 0;
    for (const channel of chans) {
      const limit = Math.min(endFrame, channel.length);
      for (let i = startFrame; i < limit; i += 1) {
        const sample = channel[i] ?? 0;
        sumSquares += sample * sample;
        count += 1;
      }
    }
    const rms = count > 0 ? Math.sqrt(sumSquares / count) : 0;
    windows.push({
      start: startFrame / sampleRate,
      end: endFrame / sampleRate,
      rms,
      db: rmsToDb(rms),
      silent: rms <= thresholdRms,
    });
    if (endFrame >= frames) break;
  }
  return windows;
}

/**
 * Silent runs from RMS windows: merge runs split by speech shorter than
 * minSpeechSec, then drop runs shorter than minSilenceSec.
 */
export function silencesFromWindows(
  windows: readonly RmsWindow[],
  duration: number,
  options: SilenceOptions = {},
): SilenceSegment[] {
  const opts = resolveSilenceOptions(options);

  interface Run {
    start: number;
    end: number;
    peakRms: number;
    sumSquares: number;
    count: number;
  }
  const runs: Run[] = [];
  for (const win of windows) {
    if (!win.silent) continue;
    const last = runs[runs.length - 1];
    // Consecutive silent windows touch or overlap; a speech gap breaks the run.
    if (last && win.start - last.end <= opts.minSpeechSec + EPS) {
      last.end = Math.max(last.end, win.end);
      last.peakRms = Math.max(last.peakRms, win.rms);
      last.sumSquares += win.rms * win.rms;
      last.count += 1;
    } else {
      runs.push({
        start: win.start,
        end: win.end,
        peakRms: win.rms,
        sumSquares: win.rms * win.rms,
        count: 1,
      });
    }
  }

  const silences: SilenceSegment[] = [];
  for (const run of runs) {
    const start = clamp(run.start, 0, duration);
    const end = clamp(run.end, 0, duration);
    if (end - start + EPS < opts.minSilenceSec) continue;
    silences.push({
      index: silences.length,
      start,
      end,
      duration: end - start,
      peakRms: run.peakRms,
      meanDb: rmsToDb(Math.sqrt(run.sumSquares / Math.max(1, run.count))),
    });
  }
  return silences;
}

// ---------------------------------------------------------------------------
// Cut plan: silences + mode -> cuts -> keep segments
// ---------------------------------------------------------------------------

/**
 * Ranges to remove for the given silences under a pause mode.
 * 'none' removes nothing; 'short'/'all' shorten each pause to
 * keepPauseSec (edgeKeepSec at the file edges).
 */
export function buildCutSegments(
  silences: readonly SilenceSegment[],
  duration: number,
  options: SilenceOptions = {},
): CutSegment[] {
  const opts = resolveSilenceOptions(options);
  if (opts.mode === 'none' || duration <= 0) return [];

  const raw: Array<{ start: number; end: number; silenceIndex: number }> = [];
  for (const silence of silences) {
    const atStart = silence.start <= EPS;
    const atEnd = silence.end >= duration - EPS;
    let cutStart: number;
    let cutEnd: number;
    if (atStart && atEnd) {
      cutStart = 0;
      cutEnd = duration;
    } else if (atStart) {
      cutStart = 0;
      cutEnd = silence.end - opts.edgeKeepSec;
    } else if (atEnd) {
      cutStart = silence.start + opts.edgeKeepSec;
      cutEnd = duration;
    } else {
      const keepEachSide = Math.min(opts.keepPauseSec, silence.duration) / 2;
      cutStart = silence.start + keepEachSide;
      cutEnd = silence.end - keepEachSide;
    }
    cutStart = clamp(cutStart, 0, duration);
    cutEnd = clamp(cutEnd, 0, duration);
    if (cutEnd - cutStart + EPS >= opts.minCutSec && cutEnd > cutStart) {
      raw.push({ start: cutStart, end: cutEnd, silenceIndex: silence.index });
    }
  }

  // Sort and merge overlapping / touching cuts.
  raw.sort((a, b) => a.start - b.start);
  const cuts: CutSegment[] = [];
  for (const cut of raw) {
    const last = cuts[cuts.length - 1];
    if (last && cut.start <= last.end + EPS) {
      last.end = Math.max(last.end, cut.end);
      last.duration = last.end - last.start;
    } else {
      cuts.push({
        index: cuts.length,
        start: cut.start,
        end: cut.end,
        duration: cut.end - cut.start,
        silenceIndex: cut.silenceIndex,
      });
    }
  }
  return cuts;
}

/** Complement of the cuts within [0, duration], with output positions. */
export function buildKeepSegments(
  cuts: readonly CutSegment[],
  duration: number,
): KeepSegment[] {
  const segments: KeepSegment[] = [];
  let cursor = 0;
  let outputCursor = 0;
  const push = (start: number, end: number): void => {
    if (end - start <= EPS) return;
    segments.push({
      index: segments.length,
      start,
      end,
      duration: end - start,
      sourceStart: start,
      sourceEnd: end,
      outputStart: outputCursor,
      outputEnd: outputCursor + (end - start),
    });
    outputCursor += end - start;
  };
  const sorted = [...cuts].sort((a, b) => a.start - b.start);
  for (const cut of sorted) {
    push(cursor, clamp(cut.start, 0, duration));
    cursor = Math.max(cursor, clamp(cut.end, 0, duration));
  }
  push(cursor, duration);
  return segments;
}

/** Convenience: silences + mode straight to keep segments. */
export function applyPauseMode(
  silences: readonly SilenceSegment[],
  duration: number,
  options: SilenceOptions = {},
): { cuts: CutSegment[]; segments: KeepSegment[] } {
  const cuts = buildCutSegments(silences, duration, options);
  return { cuts, segments: buildKeepSegments(cuts, duration) };
}

// ---------------------------------------------------------------------------
// Duration readout
// ---------------------------------------------------------------------------

/** Seconds -> "m:ss.t" (or "h:mm:ss.t"); tenths optional. */
export function formatDuration(seconds: number, tenths = true): string {
  if (!Number.isFinite(seconds)) return '0:00.0';
  const sign = seconds < 0 ? '-' : '';
  const abs = Math.abs(seconds);
  const hours = Math.floor(abs / 3600);
  const minutes = Math.floor((abs - hours * 3600) / 60);
  const secs = abs - hours * 3600 - minutes * 60;
  const secText = tenths
    ? secs.toFixed(1).padStart(4, '0')
    : String(Math.floor(secs)).padStart(2, '0');
  return hours > 0
    ? `${sign}${hours}:${String(minutes).padStart(2, '0')}:${secText}`
    : `${sign}${minutes}:${secText}`;
}

export function buildDurationReadout(input: {
  sourceDuration: number;
  outputDuration: number;
  silenceCount: number;
  cutCount: number;
  segmentCount: number;
}): DurationReadout {
  const sourceDuration = Math.max(0, input.sourceDuration);
  const outputDuration = clamp(input.outputDuration, 0, sourceDuration);
  const removedDuration = sourceDuration - outputDuration;
  const savedPercent =
    sourceDuration > 0
      ? Math.round((removedDuration / sourceDuration) * 1000) / 10
      : 0;
  const sourceLabel = formatDuration(sourceDuration);
  const outputLabel = formatDuration(outputDuration);
  const removedLabel = `${removedDuration.toFixed(1)}s`;
  const label =
    input.cutCount === 0 || removedDuration <= EPS
      ? `${sourceLabel} · no pauses cut`
      : `${sourceLabel} → ${outputLabel} · -${removedLabel} ` +
        `(${savedPercent.toFixed(1)}% shorter) · ` +
        `${input.cutCount} pause${input.cutCount === 1 ? '' : 's'} cut`;
  return {
    sourceDuration,
    outputDuration,
    removedDuration,
    savedPercent,
    silenceCount: input.silenceCount,
    cutCount: input.cutCount,
    segmentCount: input.segmentCount,
    sourceLabel,
    outputLabel,
    removedLabel,
    label,
  };
}

/** Readout for a finished analysis (same object as analysis.readout). */
export function getDurationReadout(analysis: SilenceAnalysis): DurationReadout {
  return analysis.readout;
}

/** One-line readout, e.g. for a pauses panel under the mode buttons. */
export function formatDurationReadout(analysis: SilenceAnalysis): string {
  return analysis.readout.label;
}

// ---------------------------------------------------------------------------
// Full analysis
// ---------------------------------------------------------------------------

function percentile(sorted: readonly number[], q: number): number {
  if (sorted.length === 0) return -Infinity;
  const i = Math.min(sorted.length - 1, Math.max(0, Math.floor(q * sorted.length)));
  return sorted[i] ?? -Infinity;
}

/**
 * Auto-Editor style level estimate from window dB values: noise floor
 * (p10) and speech level (p90). The adaptive threshold sits 28 dB under
 * speech, but never within 7 dB of the noise floor and never above
 * -24 dBFS, so room noise counts as silence and quiet speech survives.
 * Returns null when the recording has too little dynamic range to judge
 * (all loud / all quiet) — the fixed preset threshold then stands.
 */
export function estimateLevels(windows: readonly RmsWindow[]): {
  noiseFloorDb: number; speechDb: number; adaptiveThresholdDb: number | null;
} {
  const dbs = windows.map((w) => w.db).filter((d) => Number.isFinite(d)).sort((a, b) => a - b);
  if (dbs.length < 10) return { noiseFloorDb: -Infinity, speechDb: -Infinity, adaptiveThresholdDb: null };
  const noiseFloorDb = percentile(dbs, 0.1);
  const speechDb = percentile(dbs, 0.9);
  if (speechDb - noiseFloorDb < 12) {
    return { noiseFloorDb, speechDb, adaptiveThresholdDb: null };
  }
  const adaptiveThresholdDb = clamp(speechDb - 28, noiseFloorDb + 7, -24);
  return { noiseFloorDb, speechDb, adaptiveThresholdDb };
}

/**
 * Cut kept islands shorter than minKeepSec that silence isolates on
 * both sides (or at a file edge): clicks, coughs and bad-take blips.
 * A short island touching real speech is never touched.
 */
export function pruneShortKeeps(
  cuts: readonly CutSegment[], duration: number, minKeepSec: number,
): CutSegment[] {
  if (minKeepSec <= 0 || cuts.length === 0) return [...cuts];
  const keeps = buildKeepSegments(cuts, duration);
  const extra: CutSegment[] = [];
  keeps.forEach((keep, i) => {
    if (keep.duration >= minKeepSec) return;
    const isolatedBefore = i === 0 || keeps[i - 1] !== undefined;
    const isolatedAfter = i === keeps.length - 1 || keeps[i + 1] !== undefined;
    // Every keep here is bounded by cuts or file edges by construction;
    // only prune when at least one neighbouring cut exists.
    if ((isolatedBefore || isolatedAfter) && cuts.length > 0 && keeps.length > 1) {
      extra.push({ index: -1, start: keep.start, end: keep.end, duration: keep.duration, silenceIndex: null });
    }
  });
  if (extra.length === 0) return [...cuts];
  const merged = [...cuts, ...extra].sort((a, b) => a.start - b.start);
  const out: CutSegment[] = [];
  for (const cut of merged) {
    const last = out[out.length - 1];
    if (last && cut.start <= last.end + EPS) {
      last.end = Math.max(last.end, cut.end);
      last.duration = last.end - last.start;
    } else {
      out.push({ ...cut, index: out.length });
    }
  }
  return out;
}

function assembleAnalysis(
  duration: number,
  sampleRate: number,
  numberOfChannels: number,
  silences: SilenceSegment[],
  opts: ResolvedSilenceOptions,
  levels: { noiseFloorDb: number; speechDb: number; adaptive: boolean } =
    { noiseFloorDb: -Infinity, speechDb: -Infinity, adaptive: false },
): SilenceAnalysis {
  const planned = applyPauseMode(silences, duration, opts);
  const cuts = pruneShortKeeps(planned.cuts, duration, opts.minKeepSec);
  const segments = buildKeepSegments(cuts, duration);
  const outputDuration =
    segments.length > 0 ? (segments[segments.length - 1]?.outputEnd ?? 0) : 0;
  return {
    mode: opts.mode,
    options: opts,
    duration,
    sampleRate,
    numberOfChannels,
    thresholdDb: opts.thresholdDb,
    thresholdRms: dbToRms(opts.thresholdDb),
    silences,
    cuts,
    removedSegments: cuts,
    segments,
    keepSegments: segments,
    outputDuration,
    removedDuration: Math.max(0, duration - outputDuration),
    readout: buildDurationReadout({
      sourceDuration: duration,
      outputDuration,
      silenceCount: silences.length,
      cutCount: cuts.length,
      segmentCount: segments.length,
    }),
    noiseFloorDb: levels.noiseFloorDb,
    speechDb: levels.speechDb,
    adaptive: levels.adaptive,
  };
}

/**
 * Analyse raw channel samples. Pure and synchronous — usable in a worker
 * or a test without WebAudio.
 */
export function analyzeSamples(
  channels: Float32Array | readonly Float32Array[],
  sampleRate: number,
  options: SilenceOptions = {},
): SilenceAnalysis {
  const opts = resolveSilenceOptions(options);
  const chans: readonly Float32Array[] =
    channels instanceof Float32Array ? [channels] : channels;
  const frames = chans.reduce((max, c) => Math.max(max, c.length), 0);
  const duration = sampleRate > 0 ? frames / sampleRate : 0;
  let windows = computeRmsWindows(chans, sampleRate, opts);
  const levels = estimateLevels(windows);
  let effective = opts;
  let adaptive = false;
  if (opts.adaptiveThreshold && options.thresholdDb === undefined &&
      levels.adaptiveThresholdDb !== null &&
      Math.abs(levels.adaptiveThresholdDb - opts.thresholdDb) > 1) {
    effective = { ...opts, thresholdDb: levels.adaptiveThresholdDb };
    const thresholdRms = dbToRms(effective.thresholdDb);
    windows = windows.map((w) => ({ ...w, silent: w.rms <= thresholdRms }));
    adaptive = true;
  }
  const silences = silencesFromWindows(windows, duration, effective);
  return assembleAnalysis(duration, sampleRate, chans.length, silences, effective, {
    noiseFloorDb: levels.noiseFloorDb, speechDb: levels.speechDb, adaptive,
  });
}

/** Analyse a decoded AudioBuffer. */
export function analyzeSilence(
  buffer: AudioBuffer,
  options: SilenceOptions = {},
): SilenceAnalysis {
  const channels: Float32Array[] = [];
  for (let i = 0; i < buffer.numberOfChannels; i += 1) {
    channels.push(buffer.getChannelData(i));
  }
  return analyzeSamples(channels, buffer.sampleRate, options);
}

/** Alias of analyzeSilence. */
export const analyzeAudioBuffer = analyzeSilence;

/** Just the detected pauses in a decoded buffer, no cut plan. */
export function detectSilenceSegments(
  buffer: AudioBuffer,
  options: SilenceOptions = {},
): SilenceSegment[] {
  return analyzeSilence(buffer, options).silences;
}

/**
 * Decode a video/audio file and analyse its pauses in one call.
 * The returned analysis also carries `decoded` (buffer + file info).
 */
export async function analyzeMediaFile(
  file: Blob | ArrayBuffer,
  options: SilenceOptions & DecodeOptions = {},
): Promise<FileSilenceAnalysis> {
  const decoded = await decodeAudioFile(file, options);
  const analysis = analyzeSilence(decoded.buffer, options);
  return Object.assign(analysis, { decoded });
}

/** Alias of analyzeMediaFile. */
export const analyzeFile = analyzeMediaFile;

// ---------------------------------------------------------------------------
// Time remapping (source <-> output timeline)
// ---------------------------------------------------------------------------

function segmentsOf(
  source: SilenceAnalysis | readonly KeepSegment[],
): readonly KeepSegment[] {
  return 'segments' in source ? source.segments : source;
}

function outputDurationOf(segments: readonly KeepSegment[]): number {
  return segments.length > 0 ? (segments[segments.length - 1]?.outputEnd ?? 0) : 0;
}

/** True when a source time survives the cut plan. */
export function isKeptTime(
  sourceTime: number,
  source: SilenceAnalysis | readonly KeepSegment[],
): boolean {
  return segmentsOf(source).some(
    (seg) => sourceTime >= seg.start - EPS && sourceTime < seg.end - EPS,
  );
}

/**
 * Source time -> output time. A time inside a removed pause clamps to
 * the splice point (the output time where the next kept range begins),
 * so caption times never land inside a cut. Use remapTimeOrNull when a
 * removed time should be dropped instead of clamped.
 */
export function remapTime(
  sourceTime: number,
  source: SilenceAnalysis | readonly KeepSegment[],
): number {
  const segments = segmentsOf(source);
  if (segments.length === 0) return 0;
  const t = Math.max(0, sourceTime);
  for (const seg of segments) {
    if (t < seg.start) return seg.outputStart; // inside a cut before this range
    if (t < seg.end) return seg.outputStart + (t - seg.start);
  }
  return outputDurationOf(segments);
}

/** Like remapTime, but null when the source time was cut away. */
export function remapTimeOrNull(
  sourceTime: number,
  source: SilenceAnalysis | readonly KeepSegment[],
): number | null {
  const segments = segmentsOf(source);
  const t = Math.max(0, sourceTime);
  for (const seg of segments) {
    if (t >= seg.start - EPS && t < seg.end - EPS) {
      return seg.outputStart + clamp(t - seg.start, 0, seg.duration);
    }
  }
  // The exact end of the source maps to the exact end of the output.
  const last = segments[segments.length - 1];
  if (last && Math.abs(t - last.end) <= EPS) return last.outputEnd;
  return null;
}

/**
 * Output time -> source time (inverse of remapTime). At a splice point
 * this returns the start of the kept range that begins there.
 */
export function inverseRemapTime(
  outputTime: number,
  source: SilenceAnalysis | readonly KeepSegment[],
): number {
  const segments = segmentsOf(source);
  if (segments.length === 0) return 0;
  const t = clamp(outputTime, 0, outputDurationOf(segments));
  for (const seg of segments) {
    if (t < seg.outputEnd || seg === segments[segments.length - 1]) {
      return seg.start + clamp(t - seg.outputStart, 0, seg.duration);
    }
  }
  const last = segments[segments.length - 1];
  return last ? last.end : 0;
}

/** Alias of inverseRemapTime. */
export const unmapTime = inverseRemapTime;

/**
 * Remap a source range (e.g. a caption) onto the output timeline.
 * Returns null when the whole range was cut away; a range spanning a
 * cut is compressed to the kept parts.
 */
export function remapRange(
  range: TimeRange,
  source: SilenceAnalysis | readonly KeepSegment[],
): (TimeRange & { duration: number }) | null {
  const segments = segmentsOf(source);
  const start = Math.min(range.start, range.end);
  const end = Math.max(range.start, range.end);
  const overlaps = segments.some((seg) => end > seg.start + EPS && start < seg.end - EPS);
  if (!overlaps) return null;
  const mappedStart = remapTime(start, segments);
  const mappedEnd = Math.max(mappedStart, remapTime(end, segments));
  return { start: mappedStart, end: mappedEnd, duration: mappedEnd - mappedStart };
}
