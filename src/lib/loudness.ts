/**
 * loudness.ts — WebAudio RMS/peak metering, loudness-normalize gain
 * suggestion and music-ducking (sidechain) parameters for the ATLAS
 * video editor.
 *
 * Target: -14 LUFS integrated with a -1 dBTP true-peak ceiling.
 * That matches YouTube / Facebook playback normalisation, so a mix
 * exported at -14 LUFS is neither turned down nor left quiet, and the
 * -1 dBTP ceiling leaves headroom for platform re-encodes (AAC/Opus)
 * which can push peaks above the sample peak. Same target the
 * AudioPanel export note already promises.
 *
 * Honesty note: the live meter reads an AnalyserNode's time-domain
 * samples and reports true RMS + sample peak in dBFS. The "LUFS"
 * figure is an ungated, unweighted estimate (mean-square - 0.691 dB,
 * no K-weighting / BS.1770 gating) — good for a live guide and for
 * the gain suggestion, not a broadcast measurement. Final export
 * should still run FFmpeg loudnorm (see buildLoudnormFilter), which
 * does the real K-weighted, gated measurement.
 */

export const TARGET_LUFS = -14;
export const TRUE_PEAK_CEILING_DBTP = -1;
export const LOUDNESS_TARGET_NOTE =
  'Target -14 LUFS integrated, -1 dBTP true-peak ceiling ' +
  '(YouTube/Facebook playback level; ceiling leaves re-encode headroom).';

/** Floor used instead of -Infinity so UI bars / maths stay finite. */
export const DB_FLOOR = -90;

// ---------------------------------------------------------------- dB utils

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/** Linear amplitude (1 = 0 dBFS) to dBFS. Silence returns DB_FLOOR. */
export function linearToDb(linear: number): number {
  if (!Number.isFinite(linear) || linear <= 0) return DB_FLOOR;
  return Math.max(DB_FLOOR, 20 * Math.log10(linear));
}

/** dB to linear amplitude multiplier. */
export function dbToLinear(db: number): number {
  if (!Number.isFinite(db)) return 0;
  return Math.pow(10, db / 20);
}

export function formatDb(db: number, unit = 'dB'): string {
  if (!Number.isFinite(db) || db <= DB_FLOOR) return `-inf ${unit}`;
  const sign = db > 0 ? '+' : '';
  return `${sign}${db.toFixed(1)} ${unit}`;
}

// ------------------------------------------------------------- sample maths

export interface LevelReading {
  /** Root-mean-square amplitude, 0..1+ linear. */
  rms: number;
  /** Largest absolute sample, 0..1+ linear. */
  peak: number;
  rmsDb: number;
  peakDb: number;
  /** peakDb - rmsDb; small crest = heavily limited / loud. */
  crestDb: number;
  /** Peak at/above the -1 dBTP ceiling (re-encode clipping risk). */
  overCeiling: boolean;
  /** Peak at/above 0 dBFS. */
  clipping: boolean;
  sampleCount: number;
}

export function measureSamples(samples: ArrayLike<number>): LevelReading {
  let sumSquares = 0;
  let peak = 0;
  const n = samples.length;
  for (let i = 0; i < n; i++) {
    const s = samples[i];
    sumSquares += s * s;
    const a = Math.abs(s);
    if (a > peak) peak = a;
  }
  const rms = n > 0 ? Math.sqrt(sumSquares / n) : 0;
  const rmsDb = linearToDb(rms);
  const peakDb = linearToDb(peak);
  return {
    rms,
    peak,
    rmsDb,
    peakDb,
    crestDb: peak > 0 && rms > 0 ? peakDb - rmsDb : 0,
    overCeiling: peakDb >= TRUE_PEAK_CEILING_DBTP,
    clipping: peak >= 1,
    sampleCount: n,
  };
}

/**
 * Ungated, unweighted integrated-loudness estimate from a mean-square
 * value. -0.691 dB is the BS.1770 channel-sum offset; without
 * K-weighting this reads low on bass-heavy material and high on
 * bright material — a guide, not a measurement (see header).
 */
export function meanSquareToLufsEstimate(meanSquare: number): number {
  if (!Number.isFinite(meanSquare) || meanSquare <= 0) return DB_FLOOR;
  return Math.max(DB_FLOOR, 10 * Math.log10(meanSquare) - 0.691);
}

export interface BufferAnalysis extends LevelReading {
  durationSec: number;
  channels: number;
  /** Ungated estimate over the whole buffer (see header note). */
  integratedLufsEstimate: number;
  suggestion: NormalizeSuggestion;
}

/** Analyse a decoded AudioBuffer (all channels pooled). */
export function analyzeAudioBuffer(
  buffer: AudioBuffer,
  targetLufs: number = TARGET_LUFS,
): BufferAnalysis {
  let sumSquares = 0;
  let peak = 0;
  let count = 0;
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < data.length; i++) {
      const s = data[i];
      sumSquares += s * s;
      const a = Math.abs(s);
      if (a > peak) peak = a;
    }
    count += data.length;
  }
  const meanSquare = count > 0 ? sumSquares / count : 0;
  const rms = Math.sqrt(meanSquare);
  const rmsDb = linearToDb(rms);
  const peakDb = linearToDb(peak);
  const integratedLufsEstimate = meanSquareToLufsEstimate(meanSquare);
  return {
    rms,
    peak,
    rmsDb,
    peakDb,
    crestDb: peak > 0 && rms > 0 ? peakDb - rmsDb : 0,
    overCeiling: peakDb >= TRUE_PEAK_CEILING_DBTP,
    clipping: peak >= 1,
    sampleCount: count,
    durationSec: buffer.duration,
    channels: buffer.numberOfChannels,
    integratedLufsEstimate,
    suggestion: suggestNormalizeGain({
      measuredLufs: integratedLufsEstimate,
      peakDb,
      targetLufs,
    }),
  };
}

// ------------------------------------------------- normalize gain suggestion

export interface NormalizeInput {
  /** Measured integrated loudness (LUFS, or the estimate above). */
  measuredLufs: number;
  /** Measured peak in dBFS/dBTP; omit if unknown (no peak limiting). */
  peakDb?: number;
  targetLufs?: number;
  ceilingDb?: number;
  /** Safety cap so near-silence is never boosted into noise. */
  maxGainDb?: number;
  maxCutDb?: number;
}

export interface NormalizeSuggestion {
  gainDb: number;
  gainLinear: number;
  targetLufs: number;
  resultingLufs: number;
  resultingPeakDb: number | null;
  /** True when the peak ceiling, not the LUFS target, set the gain. */
  limitedByPeak: boolean;
  /** True when maxGainDb/maxCutDb clamped the suggestion. */
  clamped: boolean;
  note: string;
}

/**
 * Gain needed to hit the loudness target without breaching the peak
 * ceiling: gain = min(target - measured, ceiling - peak).
 * Silence / unmeasured input suggests 0 dB rather than a huge boost.
 */
export function suggestNormalizeGain(input: NormalizeInput): NormalizeSuggestion {
  const targetLufs = input.targetLufs ?? TARGET_LUFS;
  const ceilingDb = input.ceilingDb ?? TRUE_PEAK_CEILING_DBTP;
  const maxGainDb = input.maxGainDb ?? 24;
  const maxCutDb = input.maxCutDb ?? 24;
  const measured = input.measuredLufs;
  const peakDb =
    input.peakDb !== undefined && Number.isFinite(input.peakDb) && input.peakDb > DB_FLOOR
      ? input.peakDb
      : null;

  if (!Number.isFinite(measured) || measured <= DB_FLOOR) {
    return {
      gainDb: 0,
      gainLinear: 1,
      targetLufs,
      resultingLufs: measured,
      resultingPeakDb: peakDb,
      limitedByPeak: false,
      clamped: false,
      note: 'No measurable loudness yet (silence or not analysed) — play/analyse first, gain left at 0 dB.',
    };
  }

  const loudnessGainDb = targetLufs - measured;
  const peakGainDb = peakDb === null ? Infinity : ceilingDb - peakDb;
  const limitedByPeak = peakGainDb < loudnessGainDb;
  const rawGainDb = Math.min(loudnessGainDb, peakGainDb);
  const gainDb = clamp(rawGainDb, -maxCutDb, maxGainDb);
  const clamped = gainDb !== rawGainDb;
  const resultingLufs = measured + gainDb;
  const resultingPeakDb = peakDb === null ? null : peakDb + gainDb;

  let note: string;
  if (Math.abs(gainDb) < 0.05) {
    note = `Already at ${formatDb(targetLufs, 'LUFS')} — no gain change needed.`;
  } else if (limitedByPeak) {
    note =
      `Peak ceiling limits gain to ${formatDb(gainDb)}: reaches ` +
      `${formatDb(resultingLufs, 'LUFS')} at ${formatDb(ceilingDb, 'dBTP')}. ` +
      'A limiter/compressor is needed to reach the full target.';
  } else if (clamped) {
    note = `Gain clamped to ${formatDb(gainDb)} (safety limit); reaches ${formatDb(resultingLufs, 'LUFS')}.`;
  } else {
    note = `Apply ${formatDb(gainDb)} to reach ${formatDb(targetLufs, 'LUFS')}` +
      (resultingPeakDb === null ? '.' : `, peak ${formatDb(resultingPeakDb, 'dBTP')}.`);
  }

  return {
    gainDb,
    gainLinear: dbToLinear(gainDb),
    targetLufs,
    resultingLufs,
    resultingPeakDb,
    limitedByPeak,
    clamped,
    note,
  };
}

/** FFmpeg loudnorm filter for the real (K-weighted, gated) export pass. */
export function buildLoudnormFilter(
  targetLufs: number = TARGET_LUFS,
  ceilingDb: number = TRUE_PEAK_CEILING_DBTP,
): string {
  return `loudnorm=I=${targetLufs}:TP=${ceilingDb}:LRA=11`;
}

// ------------------------------------------------------------ live metering

export interface LoudnessReading extends LevelReading {
  /** Highest peak since reset / last decay step, dBFS. */
  peakHoldDb: number;
  /** Ungated estimate accumulated since reset (see header note). */
  integratedLufsEstimate: number;
  /** Seconds of above-gate audio accumulated into the estimate. */
  integratedSeconds: number;
}

const INTEGRATION_GATE_DB = -70; // ignore digital silence / room floor
const PEAK_HOLD_MS = 1500;
const PEAK_DECAY_DB_PER_SEC = 12;

// A media element can only ever have ONE MediaElementAudioSourceNode;
// reuse it across meters and never leave the element routed nowhere.
const mediaSources = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();

export function getAudioContext(existing?: AudioContext): AudioContext | null {
  if (existing) return existing;
  if (typeof window === 'undefined') return null;
  const Ctor: typeof AudioContext | undefined =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    return new Ctor();
  } catch {
    return null;
  }
}

/** One-shot RMS/peak read from any AnalyserNode (no rerouting). */
export function readAnalyser(
  analyser: AnalyserNode,
  scratch?: Float32Array,
): LevelReading {
  const buf =
    scratch && scratch.length === analyser.fftSize
      ? scratch
      : new Float32Array(analyser.fftSize);
  analyser.getFloatTimeDomainData(buf as Float32Array<ArrayBuffer>);
  return measureSamples(buf);
}

/**
 * Live RMS/peak meter. Feed it an AudioNode via connect(), or a media
 * element via LoudnessMeter.fromMediaElement() (which routes
 * element -> analyser -> destination so playback stays audible).
 * start() runs a requestAnimationFrame loop; read() can also be
 * polled manually. Call dispose() when done.
 */
export class LoudnessMeter {
  readonly analyser: AnalyserNode;
  private readonly ctx: AudioContext;
  private readonly scratch: Float32Array;
  private raf = 0;
  private connectedSource: AudioNode | null = null;
  private routedToDestination = false;
  private mediaElement: HTMLMediaElement | null = null;

  private peakHoldDb = DB_FLOOR;
  private peakHoldAt = 0;
  private integratedSumSquares = 0;
  private integratedSamples = 0;

  constructor(ctx: AudioContext, fftSize = 2048) {
    this.ctx = ctx;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = fftSize;
    // Metering must see raw samples, not a smoothed spectrum.
    this.analyser.smoothingTimeConstant = 0;
    this.scratch = new Float32Array(this.analyser.fftSize);
  }

  static fromMediaElement(
    element: HTMLMediaElement,
    ctx?: AudioContext,
  ): LoudnessMeter | null {
    const audio = getAudioContext(ctx);
    if (!audio) return null;
    let source = mediaSources.get(element);
    if (!source) {
      try {
        source = audio.createMediaElementSource(element);
      } catch {
        return null; // already captured by another context
      }
      mediaSources.set(element, source);
    }
    const meter = new LoudnessMeter(audio);
    meter.mediaElement = element;
    meter.connect(source, true);
    return meter;
  }

  /**
   * Tap a source node. With toDestination the signal continues
   * source -> analyser -> destination (required when the source is a
   * media element, whose direct output WebAudio has taken over).
   */
  connect(source: AudioNode, toDestination = false): void {
    this.disconnectSource();
    source.connect(this.analyser);
    this.connectedSource = source;
    if (toDestination && !this.routedToDestination) {
      this.analyser.connect(this.ctx.destination);
      this.routedToDestination = true;
    }
  }

  private disconnectSource(): void {
    if (this.connectedSource) {
      try {
        this.connectedSource.disconnect(this.analyser);
      } catch {
        /* already disconnected */
      }
      this.connectedSource = null;
    }
  }

  read(nowMs: number = typeof performance !== 'undefined' ? performance.now() : Date.now()): LoudnessReading {
    const level = readAnalyser(this.analyser, this.scratch);

    if (level.peakDb >= this.peakHoldDb) {
      this.peakHoldDb = level.peakDb;
      this.peakHoldAt = nowMs;
    } else if (nowMs - this.peakHoldAt > PEAK_HOLD_MS) {
      const decayed =
        this.peakHoldDb -
        (PEAK_DECAY_DB_PER_SEC * (nowMs - this.peakHoldAt - PEAK_HOLD_MS)) / 1000;
      this.peakHoldDb = Math.max(level.peakDb, decayed, DB_FLOOR);
      this.peakHoldAt = nowMs - PEAK_HOLD_MS; // keep decaying next read
    }

    if (level.rmsDb > INTEGRATION_GATE_DB && level.sampleCount > 0) {
      this.integratedSumSquares += level.rms * level.rms * level.sampleCount;
      this.integratedSamples += level.sampleCount;
    }
    const meanSquare =
      this.integratedSamples > 0
        ? this.integratedSumSquares / this.integratedSamples
        : 0;

    return {
      ...level,
      peakHoldDb: this.peakHoldDb,
      integratedLufsEstimate: meanSquareToLufsEstimate(meanSquare),
      integratedSeconds:
        this.ctx.sampleRate > 0 ? this.integratedSamples / this.ctx.sampleRate : 0,
    };
  }

  start(onReading: (reading: LoudnessReading) => void): void {
    this.stop();
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
    const tick = () => {
      onReading(this.read());
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  stop(): void {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  /** Clear peak-hold and the integrated estimate. */
  reset(): void {
    this.peakHoldDb = DB_FLOOR;
    this.peakHoldAt = 0;
    this.integratedSumSquares = 0;
    this.integratedSamples = 0;
  }

  dispose(): void {
    this.stop();
    const source = this.connectedSource;
    this.disconnectSource();
    if (this.routedToDestination) {
      try {
        this.analyser.disconnect(this.ctx.destination);
      } catch {
        /* already disconnected */
      }
      this.routedToDestination = false;
      // Never leave a captured media element silent: route it direct.
      if (this.mediaElement && source) {
        try {
          source.connect(this.ctx.destination);
        } catch {
          /* context closed */
        }
      }
    }
    this.mediaElement = null;
  }
}

// ------------------------------------------------------- music ducking

export interface DuckingParams {
  enabled: boolean;
  /** Voice level (dBFS RMS) above which ducking starts. */
  thresholdDb: number;
  /** Sidechain compression ratio, e.g. 4 = 4:1. */
  ratio: number;
  /** Cap on music reduction, dB (the familiar "duck by 12 dB"). */
  maxReductionDb: number;
  /** How fast music drops when voice starts, ms. */
  attackMs: number;
  /** How fast music returns in speech gaps, ms. */
  releaseMs: number;
  /** Hold the duck briefly after voice stops, ms (avoids pumping). */
  holdMs: number;
}

export const DEFAULT_DUCKING: DuckingParams = {
  enabled: true,
  thresholdDb: -28,
  ratio: 4,
  maxReductionDb: 12,
  attackMs: 80,
  releaseMs: 350,
  holdMs: 150,
};

export const DUCKING_PRESETS: Record<string, DuckingParams> = {
  gentle: { ...DEFAULT_DUCKING, thresholdDb: -24, ratio: 2, maxReductionDb: 6, attackMs: 120, releaseMs: 500 },
  standard: { ...DEFAULT_DUCKING },
  strong: { ...DEFAULT_DUCKING, thresholdDb: -32, ratio: 8, maxReductionDb: 18, attackMs: 40, releaseMs: 250 },
};

export function clampDuckingParams(p: Partial<DuckingParams>): DuckingParams {
  const d = { ...DEFAULT_DUCKING, ...p };
  return {
    enabled: Boolean(d.enabled),
    thresholdDb: clamp(d.thresholdDb, -60, -6),
    ratio: clamp(d.ratio, 1, 20),
    maxReductionDb: clamp(d.maxReductionDb, 0, 24),
    attackMs: clamp(d.attackMs, 1, 1000),
    releaseMs: clamp(d.releaseMs, 10, 3000),
    holdMs: clamp(d.holdMs, 0, 1000),
  };
}

/**
 * Music gain reduction (dB, >= 0) for a given voice level:
 * over-threshold amount compressed by ratio, capped at maxReductionDb.
 */
export function duckingReductionDb(voiceDb: number, params: DuckingParams): number {
  if (!params.enabled || !Number.isFinite(voiceDb) || voiceDb <= DB_FLOOR) return 0;
  const overDb = voiceDb - params.thresholdDb;
  if (overDb <= 0) return 0;
  return Math.min(params.maxReductionDb, overDb * (1 - 1 / params.ratio));
}

/** FFmpeg sidechaincompress filter matching these params (export pass). */
export function buildSidechainCompressFilter(params: DuckingParams): string {
  const p = clampDuckingParams(params);
  // FFmpeg threshold is linear amplitude; attack/release are ms there too.
  const threshold = dbToLinear(p.thresholdDb).toFixed(4);
  return (
    `sidechaincompress=threshold=${threshold}:ratio=${p.ratio}` +
    `:attack=${Math.round(p.attackMs)}:release=${Math.round(p.releaseMs)}` +
    `:makeup=1:mix=1:detection=rms`
  );
}

/**
 * Live sidechain ducker: watches a voice AnalyserNode and rides a
 * music GainNode. WebAudio's DynamicsCompressorNode has no key/sidechain
 * input, so this does the gain riding manually with attack/hold/release
 * smoothing — same audible result for voice-over-music.
 */
export class MusicDucker {
  private readonly ctx: AudioContext;
  private readonly musicGain: GainNode;
  private readonly voiceAnalyser: AnalyserNode;
  private readonly scratch: Float32Array;
  private params: DuckingParams;
  private raf = 0;
  private lastAboveAt = 0;
  /** Current applied reduction, dB (>= 0). */
  reductionDb = 0;

  constructor(
    ctx: AudioContext,
    musicGain: GainNode,
    voiceAnalyser: AnalyserNode,
    params: Partial<DuckingParams> = {},
  ) {
    this.ctx = ctx;
    this.musicGain = musicGain;
    this.voiceAnalyser = voiceAnalyser;
    this.scratch = new Float32Array(voiceAnalyser.fftSize);
    this.params = clampDuckingParams(params);
  }

  setParams(params: Partial<DuckingParams>): void {
    this.params = clampDuckingParams({ ...this.params, ...params });
    if (!this.params.enabled) this.applyReduction(0, this.params.releaseMs);
  }

  getParams(): DuckingParams {
    return { ...this.params };
  }

  private applyReduction(reductionDb: number, timeMs: number): void {
    this.reductionDb = reductionDb;
    const target = dbToLinear(-reductionDb);
    // setTargetAtTime reaches ~95% in 3 time constants.
    const tau = Math.max(0.001, timeMs / 3000);
    this.musicGain.gain.setTargetAtTime(target, this.ctx.currentTime, tau);
  }

  /** One control step; start() calls this every animation frame. */
  update(nowMs: number = typeof performance !== 'undefined' ? performance.now() : Date.now()): number {
    if (!this.params.enabled) {
      if (this.reductionDb !== 0) this.applyReduction(0, this.params.releaseMs);
      return 0;
    }
    const voice = readAnalyser(this.voiceAnalyser, this.scratch);
    let target = duckingReductionDb(voice.rmsDb, this.params);
    if (target > 0) {
      this.lastAboveAt = nowMs;
    } else if (nowMs - this.lastAboveAt < this.params.holdMs) {
      target = this.reductionDb; // hold through short speech gaps
    }
    if (Math.abs(target - this.reductionDb) > 0.05) {
      const timeMs = target > this.reductionDb ? this.params.attackMs : this.params.releaseMs;
      this.applyReduction(target, timeMs);
    }
    return this.reductionDb;
  }

  start(): void {
    this.stop();
    const tick = () => {
      this.update();
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  stop(restoreGain = true): void {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    if (restoreGain) this.applyReduction(0, this.params.releaseMs);
  }
}
