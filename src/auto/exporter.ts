/**
 * exporter.ts — honest browser export for ATLAS auto video.
 *
 * What this module actually does, and what it does not:
 *
 * - Browser path: `canvas.captureStream()` + `MediaRecorder` -> a real WebM
 *   file (VP9/VP8 + Opus when audio is supplied). Recording is REAL TIME:
 *   a 30s timeline takes 30s of wall clock (plus any paused time). There is
 *   no faster-than-realtime encode here, and the tab must stay visible or
 *   frames can be dropped by the browser.
 * - It never produces MP4 in the browser and never labels a WebM as MP4.
 *   For MP4, `buildFfmpegMp4Command()` returns the ffmpeg command to run
 *   on the downloaded WebM (H.264 + AAC, yuv420p, faststart).
 * - Progress is measured, not faked: elapsed time is recorded (unpaused)
 *   time, bytes are the bytes MediaRecorder has actually delivered, and
 *   `percent` is `null` (indeterminate) when no target duration is known.
 * - Audio guard: if the caller says audio is required but no live audio
 *   track is supplied (or the AudioContext is suspended and cannot be
 *   resumed), export fails BEFORE recording instead of silently producing
 *   a mute file. Optional silence detection via an AnalyserNode warns (or
 *   fails, if asked) when the audio never rises above a threshold.
 *
 * Pause/resume: `pause()` pauses MediaRecorder and the progress clock, and
 * stops calling `drawFrame`. Note the honest caveat: an external audio
 * source (e.g. a playing <audio> element or timeline playback) keeps
 * playing in real time while the recorder is paused, so on resume it will
 * have jumped ahead. Use `onPause`/`onResume` to pause/resume playback in
 * step with the recorder.
 */

export type ExportState =
  | 'idle'
  | 'recording'
  | 'paused'
  | 'stopping'
  | 'done'
  | 'cancelled'
  | 'error';

export type ExportErrorCode =
  | 'unsupported'
  | 'not-webm'
  | 'audio-missing'
  | 'audio-suspended'
  | 'audio-silent'
  | 'empty-output'
  | 'recorder-error'
  | 'invalid-options'
  | 'cancelled';

export class ExporterError extends Error {
  readonly code: ExportErrorCode;
  constructor(code: ExportErrorCode, message: string) {
    super(message);
    this.name = 'ExporterError';
    this.code = code;
  }
}

export interface ExportProgress {
  state: ExportState;
  /** Recorded time so far, excluding paused time. */
  elapsedMs: number;
  /** Target duration if one was given, else null. */
  durationMs: number | null;
  /**
   * 0-100 when a target duration is known; null (indeterminate) otherwise.
   * Capped at 99 while still recording; 100 only once finished.
   */
  percent: number | null;
  /** Bytes MediaRecorder has actually delivered so far. */
  bytesRecorded: number;
  chunksRecorded: number;
}

export interface ExportResult {
  blob: Blob;
  /** Always a WebM mime type from this browser path — never MP4. */
  mimeType: string;
  extension: 'webm';
  sizeBytes: number;
  /** Recorded (unpaused) duration, measured. */
  durationMs: number;
  /** Total wall-clock time including pauses. */
  wallClockMs: number;
  pausedMs: number;
  width: number;
  height: number;
  /** Requested capture fps. Browsers treat this as a target, not a guarantee. */
  fps: number;
  hasAudio: boolean;
  audioTrackCount: number;
  /** Non-fatal problems noticed during recording (dropped visibility, audio ended, silence...). */
  warnings: string[];
}

export interface AudioGuardReport {
  ok: boolean;
  hasAudio: boolean;
  liveTrackCount: number;
  warnings: string[];
  errors: string[];
}

export interface CanvasExportOptions {
  canvas: HTMLCanvasElement;
  /** Capture frame rate target. Default 30. */
  fps?: number;
  /** Auto-stop after this much recorded (unpaused) time. Omit = stop manually. */
  durationMs?: number;
  videoBitsPerSecond?: number;
  audioBitsPerSecond?: number;
  /**
   * Preferred mime type. Must be a WebM type this browser supports;
   * asking for MP4 here throws — use buildFfmpegMp4Command() for MP4.
   */
  mimeType?: string;
  /** Stream carrying the audio track(s) to mux into the WebM. */
  audioStream?: MediaStream | null;
  /** Or pass audio tracks directly. Combined with audioStream if both given. */
  audioTracks?: MediaStreamTrack[];
  /** If given and suspended, we try to resume it before recording. */
  audioContext?: AudioContext | null;
  /**
   * Fail before recording if there is no live audio track.
   * Default: true when audioStream/audioTracks were supplied at all
   * (supplying audio and getting a mute file should never pass silently),
   * false when no audio was supplied.
   */
  requireAudio?: boolean;
  /**
   * Optional analyser fed by the same audio source. When provided, the
   * recorded audio level is sampled; if it never exceeds the silence
   * threshold, a warning is added (or export fails if failOnSilentAudio).
   */
  analyser?: AnalyserNode | null;
  /** RMS level (0-1) below which audio counts as silent. Default 0.001. */
  silenceThreshold?: number;
  failOnSilentAudio?: boolean;
  /** MediaRecorder timeslice. Default 250ms. */
  timesliceMs?: number;
  /**
   * Called via requestAnimationFrame while recording (not while paused)
   * with the recorded elapsed time, so the caller can draw the frame for
   * exactly that timeline position.
   */
  drawFrame?: (elapsedMs: number) => void;
  onProgress?: (progress: ExportProgress) => void;
  onWarning?: (warning: string) => void;
  /** Pause your audio/timeline playback here to stay in sync. */
  onPause?: () => void;
  onResume?: () => void;
}

const WEBM_WITH_AUDIO = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
];
const WEBM_VIDEO_ONLY = [
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
];

export function isWebmExportSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof MediaRecorder !== 'undefined' &&
    typeof HTMLCanvasElement !== 'undefined' &&
    'captureStream' in HTMLCanvasElement.prototype &&
    pickWebmMimeType(true) !== null
  );
}

/** First supported WebM mime type, or null if this browser cannot record WebM. */
export function pickWebmMimeType(hasAudio: boolean, preferred?: string): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  if (preferred) {
    return MediaRecorder.isTypeSupported(preferred) ? preferred : null;
  }
  for (const candidate of hasAudio ? WEBM_WITH_AUDIO : WEBM_VIDEO_ONLY) {
    if (MediaRecorder.isTypeSupported(candidate)) return candidate;
  }
  return null;
}

function collectAudioTracks(options: CanvasExportOptions): MediaStreamTrack[] {
  const tracks: MediaStreamTrack[] = [];
  if (options.audioStream) tracks.push(...options.audioStream.getAudioTracks());
  if (options.audioTracks) tracks.push(...options.audioTracks);
  return tracks;
}

/**
 * Audio guard: checks, before any recording starts, that required audio is
 * really there — a live, enabled track, and a running AudioContext.
 * Pure check only; CanvasWebmExporter also tries to resume a suspended
 * context before giving up.
 */
export function checkAudioGuard(options: CanvasExportOptions): AudioGuardReport {
  const warnings: string[] = [];
  const errors: string[] = [];
  const tracks = collectAudioTracks(options);
  const audioSupplied = Boolean(options.audioStream) || (options.audioTracks?.length ?? 0) > 0;
  const requireAudio = options.requireAudio ?? audioSupplied;

  const live = tracks.filter((t) => t.readyState === 'live');
  const usable = live.filter((t) => t.enabled && !t.muted);

  for (const track of tracks) {
    if (track.readyState === 'ended') warnings.push('An audio track has already ended.');
    else if (!track.enabled) warnings.push('An audio track is disabled (enabled=false).');
    else if (track.muted) warnings.push('An audio track is muted.');
  }

  if (requireAudio && usable.length === 0) {
    errors.push(
      tracks.length === 0
        ? 'Audio is required but no audio stream/track was supplied; refusing to export a silent file.'
        : 'Audio is required but no supplied audio track is live, enabled and unmuted; refusing to export a silent file.',
    );
  }
  if (!requireAudio && tracks.length === 0) {
    warnings.push('No audio supplied: the WebM will have no audio track.');
  }
  if (options.audioContext && options.audioContext.state === 'suspended') {
    (requireAudio ? errors : warnings).push(
      'AudioContext is suspended; audio would be silent until it is resumed (needs a user gesture).',
    );
  }
  if (options.audioContext && options.audioContext.state === 'closed') {
    (requireAudio ? errors : warnings).push('AudioContext is closed; it cannot produce audio.');
  }

  return { ok: errors.length === 0, hasAudio: usable.length > 0, liveTrackCount: usable.length, warnings, errors };
}

export class CanvasWebmExporter {
  private readonly options: CanvasExportOptions;
  private readonly fps: number;
  private readonly durationMs: number | null;

  private recorder: MediaRecorder | null = null;
  private activeMimeType = 'video/webm';
  private activeAudioTrackCount = 0;
  private captureStream: MediaStream | null = null;
  private chunks: BlobPart[] = [];
  private bytesRecorded = 0;
  private warnings: string[] = [];

  private _state: ExportState = 'idle';
  private startedAt = 0;
  private segmentStartedAt = 0; // start of current unpaused segment
  private recordedBeforeSegmentMs = 0;
  private pausedTotalMs = 0;
  private pauseStartedAt = 0;

  private rafId: number | null = null;
  private progressTimer: ReturnType<typeof setInterval> | null = null;
  private settle: { resolve: (r: ExportResult) => void; reject: (e: unknown) => void } | null = null;
  private cancelled = false;
  private audioEndedEarly = false;
  private peakAudioRms = 0;
  private analyserBuffer: Float32Array<ArrayBuffer> | null = null;
  private trackListeners: Array<{ track: MediaStreamTrack; handler: () => void }> = [];

  constructor(options: CanvasExportOptions) {
    if (!options.canvas) throw new ExporterError('invalid-options', 'A canvas is required.');
    this.options = options;
    this.fps = options.fps ?? 30;
    if (!(this.fps > 0)) throw new ExporterError('invalid-options', `fps must be > 0, got ${this.fps}.`);
    this.durationMs = options.durationMs ?? null;
    if (this.durationMs !== null && !(this.durationMs > 0)) {
      throw new ExporterError('invalid-options', `durationMs must be > 0, got ${this.durationMs}.`);
    }
  }

  get state(): ExportState {
    return this._state;
  }

  /** Recorded (unpaused) elapsed time right now. */
  private elapsedMs(now = performance.now()): number {
    if (this._state === 'recording') {
      return this.recordedBeforeSegmentMs + (now - this.segmentStartedAt);
    }
    return this.recordedBeforeSegmentMs;
  }

  getProgress(): ExportProgress {
    const elapsed = this.elapsedMs();
    let percent: number | null = null;
    if (this.durationMs !== null) {
      percent =
        this._state === 'done'
          ? 100
          : Math.min(99, Math.floor((elapsed / this.durationMs) * 100));
    }
    return {
      state: this._state,
      elapsedMs: Math.round(elapsed),
      durationMs: this.durationMs,
      percent,
      bytesRecorded: this.bytesRecorded,
      chunksRecorded: this.chunks.length,
    };
  }

  private emitProgress(): void {
    this.options.onProgress?.(this.getProgress());
  }

  private warn(message: string): void {
    if (!this.warnings.includes(message)) this.warnings.push(message);
    this.options.onWarning?.(message);
  }

  /**
   * Starts recording. Resolves with the finished WebM when stop() is
   * called or durationMs of recorded time has elapsed. Rejects on guard
   * failure, recorder error, empty output, or cancel().
   */
  async start(): Promise<ExportResult> {
    if (this._state !== 'idle') {
      throw new ExporterError('invalid-options', `Exporter already used (state=${this._state}); create a new one per export.`);
    }
    const { canvas } = this.options;

    if (!isWebmExportSupported()) {
      this._state = 'error';
      throw new ExporterError(
        'unsupported',
        'This browser cannot record canvas WebM (no captureStream/MediaRecorder WebM support). Use the ffmpeg route for the final file.',
      );
    }
    if (this.options.mimeType && !this.options.mimeType.toLowerCase().startsWith('video/webm')) {
      this._state = 'error';
      throw new ExporterError(
        'not-webm',
        `Browser export is WebM only; "${this.options.mimeType}" cannot be recorded here. Record WebM, then convert with buildFfmpegMp4Command().`,
      );
    }

    // Audio guard, with one honest recovery attempt: resume a suspended
    // context (works when start() is called from a user gesture).
    if (this.options.audioContext?.state === 'suspended') {
      try {
        await this.options.audioContext.resume();
      } catch {
        /* guard below reports it */
      }
    }
    const guard = checkAudioGuard(this.options);
    guard.warnings.forEach((w) => this.warn(w));
    if (!guard.ok) {
      this._state = 'error';
      const suspended = guard.errors.some((e) => e.includes('suspended') || e.includes('closed'));
      throw new ExporterError(suspended ? 'audio-suspended' : 'audio-missing', guard.errors.join(' '));
    }
    const audioTracks = collectAudioTracks(this.options).filter(
      (t) => t.readyState === 'live' && t.enabled && !t.muted,
    );

    const mimeType = pickWebmMimeType(audioTracks.length > 0, this.options.mimeType);
    if (!mimeType) {
      this._state = 'error';
      throw new ExporterError(
        'unsupported',
        this.options.mimeType
          ? `Mime type "${this.options.mimeType}" is not supported by this browser's MediaRecorder.`
          : 'No supported WebM mime type in this browser.',
      );
    }
    if (audioTracks.length > 0 && !/opus/i.test(mimeType)) {
      this.warn(`Recorder mime "${mimeType}" does not name an Opus codec; the browser will pick its default audio codec.`);
    }

    let canvasStream: MediaStream;
    try {
      canvasStream = canvas.captureStream(this.fps);
    } catch (err) {
      this._state = 'error';
      throw new ExporterError('unsupported', `canvas.captureStream failed: ${String(err)}`);
    }
    // Mux canvas video + caller's audio into one stream. We stop only the
    // canvas track we created; caller audio tracks are left running.
    this.captureStream = new MediaStream([
      ...canvasStream.getVideoTracks(),
      ...audioTracks,
    ]);

    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(this.captureStream, {
        mimeType,
        ...(this.options.videoBitsPerSecond ? { videoBitsPerSecond: this.options.videoBitsPerSecond } : {}),
        ...(this.options.audioBitsPerSecond ? { audioBitsPerSecond: this.options.audioBitsPerSecond } : {}),
      });
    } catch (err) {
      this.cleanupTracks();
      this._state = 'error';
      throw new ExporterError('recorder-error', `MediaRecorder could not start: ${String(err)}`);
    }
    this.recorder = recorder;
    this.activeMimeType = mimeType;
    this.activeAudioTrackCount = audioTracks.length;

    for (const track of audioTracks) {
      const handler = () => {
        if (this._state === 'recording' || this._state === 'paused') {
          this.audioEndedEarly = true;
          this.warn('An audio track ended during recording; the rest of the file may be silent.');
        }
      };
      track.addEventListener('ended', handler);
      this.trackListeners.push({ track, handler });
    }
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    return new Promise<ExportResult>((resolve, reject) => {
      this.settle = { resolve, reject };
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          this.chunks.push(event.data);
          this.bytesRecorded += event.data.size;
        }
      };
      recorder.onerror = (event) => {
        const message = (event as { error?: Error }).error?.message ?? 'unknown recorder error';
        this.finishWithError(new ExporterError('recorder-error', `Recording failed: ${message}`));
      };
      recorder.onstop = () => this.handleRecorderStop(mimeType, audioTracks.length);

      this.startedAt = performance.now();
      this.segmentStartedAt = this.startedAt;
      this._state = 'recording';
      recorder.start(this.options.timesliceMs ?? 250);
      this.startLoops();
      this.emitProgress();
    });
  }

  private onVisibilityChange = (): void => {
    if (document.hidden && this._state === 'recording') {
      this.warn('Tab was hidden during recording; the browser may have dropped frames. Keep the tab visible while exporting.');
    }
  };

  private startLoops(): void {
    const tick = () => {
      if (this._state !== 'recording') return;
      const elapsed = this.elapsedMs();
      this.options.drawFrame?.(elapsed);
      this.sampleAudioLevel();
      if (this.durationMs !== null && elapsed >= this.durationMs) {
        void this.stop();
        return;
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
    // Progress also ticks on a timer so bytes/elapsed update even if the
    // caller draws frames elsewhere and rAF is throttled.
    this.progressTimer = setInterval(() => {
      if (this._state === 'recording' || this._state === 'paused') this.emitProgress();
      // Auto-stop must not depend on rAF, which browsers throttle or pause
      // in a hidden tab — otherwise recording would overrun its duration.
      if (
        this._state === 'recording' &&
        this.durationMs !== null &&
        this.elapsedMs() >= this.durationMs
      ) {
        this.stop();
      }
    }, 250);
  }

  private sampleAudioLevel(): void {
    const analyser = this.options.analyser;
    if (!analyser) return;
    if (!this.analyserBuffer || this.analyserBuffer.length !== analyser.fftSize) {
      this.analyserBuffer = new Float32Array(analyser.fftSize);
    }
    analyser.getFloatTimeDomainData(this.analyserBuffer);
    let sum = 0;
    for (const sample of this.analyserBuffer) sum += sample * sample;
    const rms = Math.sqrt(sum / this.analyserBuffer.length);
    if (rms > this.peakAudioRms) this.peakAudioRms = rms;
  }

  /** Pauses recorder + progress clock. No-op unless recording. */
  pause(): void {
    if (this._state !== 'recording' || !this.recorder) return;
    const now = performance.now();
    this.recordedBeforeSegmentMs = this.elapsedMs(now);
    this.pauseStartedAt = now;
    this._state = 'paused';
    if (this.recorder.state === 'recording') this.recorder.pause();
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.rafId = null;
    if (collectAudioTracks(this.options).length > 0) {
      this.warn('Paused with audio attached: pause the audio source too (onPause), or it will jump ahead on resume.');
    }
    this.options.onPause?.();
    this.emitProgress();
  }

  /** Resumes a paused recording. No-op unless paused. */
  resume(): void {
    if (this._state !== 'paused' || !this.recorder) return;
    const now = performance.now();
    this.pausedTotalMs += now - this.pauseStartedAt;
    this.segmentStartedAt = now;
    this._state = 'recording';
    if (this.recorder.state === 'paused') this.recorder.resume();
    this.options.onResume?.();
    // Restart the frame loop (progress timer kept running through pause).
    const tick = () => {
      if (this._state !== 'recording') return;
      const elapsed = this.elapsedMs();
      this.options.drawFrame?.(elapsed);
      this.sampleAudioLevel();
      if (this.durationMs !== null && elapsed >= this.durationMs) {
        void this.stop();
        return;
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
    this.emitProgress();
  }

  /** Finishes recording; the start() promise resolves with the WebM. */
  stop(): void {
    if ((this._state !== 'recording' && this._state !== 'paused') || !this.recorder) return;
    const now = performance.now();
    if (this._state === 'paused') this.pausedTotalMs += now - this.pauseStartedAt;
    this.recordedBeforeSegmentMs = this.elapsedMs(now);
    this._state = 'stopping';
    if (this.recorder.state !== 'inactive') this.recorder.stop();
    else this.handleRecorderStop(this.activeMimeType, this.activeAudioTrackCount);
  }

  /** Aborts recording; the start() promise rejects with code 'cancelled'. */
  cancel(): void {
    if (this._state !== 'recording' && this._state !== 'paused') return;
    this.cancelled = true;
    this.stop();
  }

  private handleRecorderStop(mimeType: string, audioTrackCount: number): void {
    const settle = this.settle;
    this.settle = null;
    this.teardownLoops();
    this.cleanupTracks();
    if (!settle) return;

    if (this.cancelled) {
      this._state = 'cancelled';
      this.emitProgress();
      settle.reject(new ExporterError('cancelled', 'Export was cancelled; no file was produced.'));
      return;
    }

    const blob = new Blob(this.chunks, { type: mimeType });
    if (blob.size === 0) {
      this._state = 'error';
      settle.reject(
        new ExporterError('empty-output', 'The browser produced an empty file, so nothing was exported. Try again, or use the ffmpeg route.'),
      );
      return;
    }

    // Silence guard verdict, only when an analyser was actually supplied.
    if (this.options.analyser && audioTrackCount > 0) {
      const threshold = this.options.silenceThreshold ?? 0.001;
      if (this.peakAudioRms <= threshold) {
        const message = `Audio level never rose above the silence threshold (peak RMS ${this.peakAudioRms.toFixed(4)}); the exported audio is effectively silent.`;
        if (this.options.failOnSilentAudio) {
          this._state = 'error';
          settle.reject(new ExporterError('audio-silent', message));
          return;
        }
        this.warn(message);
      }
    }
    if (this.audioEndedEarly && audioTrackCount > 0) {
      // Already warned live; keep it in the result warnings.
    }

    this._state = 'done';
    const result: ExportResult = {
      blob,
      mimeType,
      extension: 'webm',
      sizeBytes: blob.size,
      durationMs: Math.round(this.recordedBeforeSegmentMs),
      wallClockMs: Math.round(performance.now() - this.startedAt),
      pausedMs: Math.round(this.pausedTotalMs),
      width: this.options.canvas.width,
      height: this.options.canvas.height,
      fps: this.fps,
      hasAudio: audioTrackCount > 0,
      audioTrackCount,
      warnings: [...this.warnings],
    };
    this.emitProgress();
    settle.resolve(result);
  }

  private finishWithError(error: ExporterError): void {
    const settle = this.settle;
    this.settle = null;
    this._state = 'error';
    this.teardownLoops();
    this.cleanupTracks();
    this.emitProgress();
    settle?.reject(error);
  }

  private teardownLoops(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.rafId = null;
    if (this.progressTimer !== null) clearInterval(this.progressTimer);
    this.progressTimer = null;
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    for (const { track, handler } of this.trackListeners) {
      track.removeEventListener('ended', handler);
    }
    this.trackListeners = [];
  }

  private cleanupTracks(): void {
    // Stop only the canvas capture track(s) we created. Caller-owned audio
    // tracks are left alone so playback can continue/reuse them.
    this.captureStream?.getVideoTracks().forEach((track) => track.stop());
    this.captureStream = null;
  }
}

export interface ExportHandle {
  exporter: CanvasWebmExporter;
  promise: Promise<ExportResult>;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  cancel: () => void;
  getProgress: () => ExportProgress;
}

/** Convenience: start an export and get pause/resume/stop controls with it. */
export function startCanvasExport(options: CanvasExportOptions): ExportHandle {
  const exporter = new CanvasWebmExporter(options);
  const promise = exporter.start();
  return {
    exporter,
    promise,
    pause: () => exporter.pause(),
    resume: () => exporter.resume(),
    stop: () => exporter.stop(),
    cancel: () => exporter.cancel(),
    getProgress: () => exporter.getProgress(),
  };
}

/** Trigger a browser download of an export result (or any blob). */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Revoke after the click has had a chance to start the download.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export interface FfmpegMp4Options {
  /** Input file, typically the downloaded WebM. Default 'input.webm'. */
  input?: string;
  /** Output MP4 file. Default: input name with .mp4 extension. */
  output?: string;
  /** Target size; scaled to fit and padded. Omit to keep source size. */
  width?: number;
  height?: number;
  fps?: number;
  /** x264 CRF 0-51. Default 17 (ATLAS standard). */
  crf?: number;
  preset?: 'ultrafast' | 'superfast' | 'veryfast' | 'faster' | 'fast' | 'medium' | 'slow' | 'slower' | 'veryslow';
  audioBitrateKbps?: number;
  /**
   * true: map audio and encode AAC. false: no audio (-an).
   * undefined: map audio if present (`0:a?`), so the same command works
   * for silent and sounding inputs.
   */
  hasAudio?: boolean;
}

/** POSIX shell single-quoting; safe for spaces, $, backticks and Bangla names. */
export function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

function evenDimension(value: number, name: string): number {
  if (!Number.isFinite(value) || value < 2) {
    throw new ExporterError('invalid-options', `${name} must be at least 2, got ${value}.`);
  }
  // libx264 + yuv420p requires even dimensions; round down and say so in
  // the command via the actual numbers used.
  return Math.floor(value / 2) * 2;
}

/** Argument list for the WebM -> MP4 conversion (no shell quoting applied). */
export function buildFfmpegMp4Args(options: FfmpegMp4Options = {}): string[] {
  const input = options.input ?? 'input.webm';
  const output =
    options.output ?? input.replace(/\.[^/.]+$/, '') + '.mp4';
  const crf = options.crf ?? 17;
  if (!Number.isInteger(crf) || crf < 0 || crf > 51) {
    throw new ExporterError('invalid-options', `crf must be an integer 0-51, got ${crf}.`);
  }
  const fps = options.fps ?? 30;
  if (!(fps > 0)) throw new ExporterError('invalid-options', `fps must be > 0, got ${fps}.`);

  const filters: string[] = [];
  if (options.width !== undefined || options.height !== undefined) {
    if (options.width === undefined || options.height === undefined) {
      throw new ExporterError('invalid-options', 'width and height must be given together.');
    }
    const width = evenDimension(options.width, 'width');
    const height = evenDimension(options.height, 'height');
    filters.push(
      `scale=${width}:${height}:force_original_aspect_ratio=decrease`,
      `pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2`,
    );
  } else {
    // Keep source size, but force even dimensions for yuv420p.
    filters.push('scale=trunc(iw/2)*2:trunc(ih/2)*2');
  }
  filters.push(`fps=${fps}`, 'format=yuv420p');

  const args = ['ffmpeg', '-y', '-i', input, '-map', '0:v:0'];
  if (options.hasAudio !== false) args.push('-map', '0:a?');
  args.push(
    '-vf', filters.join(','),
    '-c:v', 'libx264',
    '-preset', options.preset ?? 'medium',
    '-crf', String(crf),
    '-pix_fmt', 'yuv420p',
  );
  if (options.hasAudio === false) {
    args.push('-an');
  } else {
    args.push('-c:a', 'aac', '-b:a', `${options.audioBitrateKbps ?? 192}k`);
  }
  args.push('-movflags', '+faststart', output);
  return args;
}

/**
 * Ready-to-paste ffmpeg command converting the browser WebM to a delivery
 * MP4 (H.264, CRF 17 default, yuv420p, AAC 192k, faststart). POSIX shell
 * quoting (bash/zsh); on Windows cmd, swap the single quotes for double.
 */
export function buildFfmpegMp4Command(options: FfmpegMp4Options = {}): string {
  return buildFfmpegMp4Args(options)
    .map((arg) => (/^[A-Za-z0-9_@%+=:,./-]+$/.test(arg) ? arg : shellQuote(arg)))
    .join(' ');
}

export default CanvasWebmExporter;
