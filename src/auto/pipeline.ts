/**
 * Auto pipeline state machine (Module 10/22).
 *
 * Runs the fixed auto-edit sequence, in order, exactly once per attempt:
 *
 *   upload -> silence -> caption -> scene -> sfx -> style -> export
 *
 * Each stage is an async handler supplied by the caller. This module owns
 * only orchestration: stage order, state transitions, cancellation,
 * pause/resume between stages, retry-from-failed-stage, and progress
 * events. It imports nothing, so it can be wired to any upload / silence
 * cutter / captioner / scene detector / SFX / style / exporter module
 * without a circular dependency.
 *
 * Usage:
 *   const pipeline = new AutoPipeline<MyContext>({
 *     handlers: {
 *       upload:  async (ctx, { report }) => { ...; report(0.5, 'Uploading'); },
 *       silence: async (ctx) => { ctx.cuts = await detectSilence(ctx.file); },
 *       // stages without a handler are reported as "skipped"
 *     },
 *     onEvent: (e) => setProgress(e.overallProgress), // 0..100
 *   });
 *   const ctx = await pipeline.run({ file });
 */

/* ------------------------------------------------------------------ */
/* Stages                                                              */
/* ------------------------------------------------------------------ */

export type PipelineStageId =
  | 'upload'
  | 'silence'
  | 'caption'
  | 'scene'
  | 'sfx'
  | 'style'
  | 'export';

export interface PipelineStageDef {
  id: PipelineStageId;
  /** 0-based position in the sequence. */
  index: number;
  labelEn: string;
  labelBn: string;
  /**
   * Share of overall progress (percent). Weights sum to 100; captioning
   * and export are the slowest stages in practice, so they weigh most.
   */
  weight: number;
}

export const PIPELINE_STAGES: readonly PipelineStageDef[] = [
  { id: 'upload', index: 0, labelEn: 'Upload', labelBn: 'আপলোড', weight: 10 },
  { id: 'silence', index: 1, labelEn: 'Silence cut', labelBn: 'নীরবতা কাটা', weight: 15 },
  { id: 'caption', index: 2, labelEn: 'Captions', labelBn: 'ক্যাপশন', weight: 25 },
  { id: 'scene', index: 3, labelEn: 'Scenes', labelBn: 'সিন', weight: 15 },
  { id: 'sfx', index: 4, labelEn: 'Sound effects', labelBn: 'সাউন্ড এফেক্ট', weight: 10 },
  { id: 'style', index: 5, labelEn: 'Style', labelBn: 'স্টাইল', weight: 10 },
  { id: 'export', index: 6, labelEn: 'Export', labelBn: 'এক্সপোর্ট', weight: 15 },
] as const;

export const PIPELINE_STAGE_IDS: readonly PipelineStageId[] =
  PIPELINE_STAGES.map((s) => s.id);

const STAGE_BY_ID = new Map<PipelineStageId, PipelineStageDef>(
  PIPELINE_STAGES.map((s) => [s.id, s]),
);

export function isPipelineStageId(value: unknown): value is PipelineStageId {
  return typeof value === 'string' && STAGE_BY_ID.has(value as PipelineStageId);
}

export function pipelineStage(id: PipelineStageId): PipelineStageDef {
  // Safe: the map is built from PIPELINE_STAGES, which covers every id.
  return STAGE_BY_ID.get(id) as PipelineStageDef;
}

/** Next stage after `id`, or null when `id` is the last stage (export). */
export function nextPipelineStage(id: PipelineStageId): PipelineStageId | null {
  const next = PIPELINE_STAGES[pipelineStage(id).index + 1];
  return next ? next.id : null;
}

/* ------------------------------------------------------------------ */
/* State                                                               */
/* ------------------------------------------------------------------ */

export type PipelineStatus =
  | 'idle'
  | 'running'
  | 'paused'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type PipelineStageStatus =
  | 'pending'
  | 'running'
  | 'completed'
  | 'skipped'
  | 'failed'
  | 'cancelled';

export interface PipelineStageState {
  id: PipelineStageId;
  status: PipelineStageStatus;
  /** 0..1 within this stage. 1 when completed or skipped. */
  progress: number;
  message?: string;
  error?: string;
  startedAt?: number;
  finishedAt?: number;
  /** finishedAt - startedAt, set when the stage settles. */
  durationMs?: number;
  /** How many times this stage has been attempted (retry increments). */
  attempts: number;
}

export interface PipelineState {
  status: PipelineStatus;
  /** Stage currently running / paused before / failed at; null when idle or done. */
  currentStage: PipelineStageId | null;
  /** 0..100 across all stages, weighted by PIPELINE_STAGES weights. */
  overallProgress: number;
  stages: PipelineStageState[];
  error?: string;
  startedAt?: number;
  finishedAt?: number;
}

/* ------------------------------------------------------------------ */
/* Events                                                              */
/* ------------------------------------------------------------------ */

export type PipelineEventType =
  | 'pipeline-start'
  | 'pipeline-paused'
  | 'pipeline-resumed'
  | 'pipeline-complete'
  | 'pipeline-failed'
  | 'pipeline-cancelled'
  | 'stage-start'
  | 'stage-progress'
  | 'stage-complete'
  | 'stage-skipped'
  | 'stage-failed';

export interface PipelineEvent {
  type: PipelineEventType;
  /** Stage the event belongs to; null for whole-pipeline events. */
  stage: PipelineStageId | null;
  /** 0-based stage index; -1 for whole-pipeline events. */
  stageIndex: number;
  /** 0..1 progress inside `stage` (1 for complete/skipped). */
  stageProgress: number;
  /** 0..100 weighted progress across the whole pipeline. */
  overallProgress: number;
  status: PipelineStatus;
  message?: string;
  error?: string;
  /** Date.now() when the event was emitted. */
  timestamp: number;
}

export type PipelineListener = (event: PipelineEvent) => void;

/* ------------------------------------------------------------------ */
/* Handlers                                                            */
/* ------------------------------------------------------------------ */

export interface PipelineStageHelpers {
  stage: PipelineStageId;
  /** Aborted when cancel() is called or the caller's signal aborts. */
  signal: AbortSignal;
  /**
   * Report progress inside this stage: `fraction` is 0..1 (clamped).
   * Emits a 'stage-progress' event with recomputed overall progress.
   */
  report: (fraction: number, message?: string) => void;
  /** True once cancellation has been requested. */
  readonly cancelled: boolean;
}

/**
 * One stage of work. Mutate `ctx` to pass data to later stages
 * (e.g. upload sets ctx.file, caption sets ctx.captions).
 * Throwing fails the pipeline at this stage; retry() re-runs from here.
 */
export type PipelineStageHandler<TContext> = (
  ctx: TContext,
  helpers: PipelineStageHelpers,
) => Promise<void> | void;

export type PipelineHandlers<TContext> = Partial<
  Record<PipelineStageId, PipelineStageHandler<TContext>>
>;

export interface AutoPipelineOptions<TContext> {
  handlers: PipelineHandlers<TContext>;
  /** Convenience listener, equivalent to subscribe() before run(). */
  onEvent?: PipelineListener;
  /**
   * When true, a stage with no handler fails the pipeline instead of
   * being skipped. Default false (skip), so partial pipelines still run.
   */
  requireAllStages?: boolean;
}

export interface PipelineRunOptions {
  /** External cancellation; aborting it cancels the pipeline. */
  signal?: AbortSignal;
}

/** Error thrown by run()/retry() when a stage fails or is cancelled. */
export class PipelineError extends Error {
  readonly stage: PipelineStageId | null;
  readonly cancelled: boolean;

  constructor(
    message: string,
    opts: { stage?: PipelineStageId | null; cancelled?: boolean; cause?: unknown } = {},
  ) {
    super(message);
    this.name = 'PipelineError';
    this.stage = opts.stage ?? null;
    this.cancelled = opts.cancelled ?? false;
    if (opts.cause !== undefined) {
      (this as { cause?: unknown }).cause = opts.cause;
    }
  }
}

/* ------------------------------------------------------------------ */
/* Pipeline                                                            */
/* ------------------------------------------------------------------ */

function freshStages(): PipelineStageState[] {
  return PIPELINE_STAGES.map((s) => ({
    id: s.id,
    status: 'pending',
    progress: 0,
    attempts: 0,
  }));
}

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.min(1, Math.max(0, n));
}

function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message || err.name;
  return String(err);
}

export class AutoPipeline<TContext> {
  private readonly handlers: PipelineHandlers<TContext>;
  private readonly requireAllStages: boolean;
  private readonly listeners = new Set<PipelineListener>();

  private status: PipelineStatus = 'idle';
  private stages: PipelineStageState[] = freshStages();
  private currentStage: PipelineStageId | null = null;
  private error: string | undefined;
  private startedAt: number | undefined;
  private finishedAt: number | undefined;

  /** Context of the current/last run, kept so retry() can resume it. */
  private ctx: TContext | undefined;
  private controller: AbortController | null = null;
  private cancelReason: string | undefined;

  /** Pause gate: while paused, the loop waits on this promise. */
  private pauseGate: { promise: Promise<void>; release: () => void } | null = null;

  constructor(options: AutoPipelineOptions<TContext>) {
    this.handlers = options.handlers ?? {};
    this.requireAllStages = options.requireAllStages ?? false;
    if (options.onEvent) this.listeners.add(options.onEvent);
  }

  /* ---------------- introspection ---------------- */

  /** Immutable-ish snapshot; safe to hand to React state. */
  getState(): PipelineState {
    return {
      status: this.status,
      currentStage: this.currentStage,
      overallProgress: this.overallProgress(),
      stages: this.stages.map((s) => ({ ...s })),
      error: this.error,
      startedAt: this.startedAt,
      finishedAt: this.finishedAt,
    };
  }

  getStatus(): PipelineStatus {
    return this.status;
  }

  isRunning(): boolean {
    return this.status === 'running' || this.status === 'paused';
  }

  stageState(id: PipelineStageId): PipelineStageState {
    return { ...this.stages[pipelineStage(id).index] };
  }

  /**
   * Weighted overall progress, 0..100. Completed/skipped stages count
   * their full weight; the running stage counts weight * its progress.
   */
  overallProgress(): number {
    let done = 0;
    for (const stage of this.stages) {
      const { weight } = pipelineStage(stage.id);
      if (stage.status === 'completed' || stage.status === 'skipped') {
        done += weight;
      } else if (
        stage.status === 'running' ||
        stage.status === 'failed' ||
        stage.status === 'cancelled'
      ) {
        done += weight * clamp01(stage.progress);
      }
    }
    return Math.min(100, Math.max(0, Math.round(done * 10) / 10));
  }

  /* ---------------- events ---------------- */

  /** Subscribe to progress events. Returns an unsubscribe function. */
  subscribe(listener: PipelineListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(
    type: PipelineEventType,
    stage: PipelineStageId | null,
    extra: { message?: string; error?: string } = {},
  ): void {
    const stageState = stage ? this.stages[pipelineStage(stage).index] : null;
    const event: PipelineEvent = {
      type,
      stage,
      stageIndex: stage ? pipelineStage(stage).index : -1,
      stageProgress: stageState ? clamp01(stageState.progress) : this.overallProgress() / 100,
      overallProgress: this.overallProgress(),
      status: this.status,
      message: extra.message,
      error: extra.error,
      timestamp: Date.now(),
    };
    for (const listener of [...this.listeners]) {
      try {
        listener(event);
      } catch {
        // A broken UI listener must never kill the pipeline.
      }
    }
  }

  /* ---------------- controls ---------------- */

  /**
   * Pause before the next stage starts. A stage already running is not
   * interrupted (handlers are not preemptible); it finishes, then the
   * pipeline waits. Returns false when not running.
   */
  pause(): boolean {
    if (this.status !== 'running') return false;
    this.status = 'paused';
    let release!: () => void;
    const promise = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.pauseGate = { promise, release };
    this.emit('pipeline-paused', this.currentStage);
    return true;
  }

  resume(): boolean {
    if (this.status !== 'paused') return false;
    this.status = 'running';
    const gate = this.pauseGate;
    this.pauseGate = null;
    this.emit('pipeline-resumed', this.currentStage);
    gate?.release();
    return true;
  }

  /**
   * Request cancellation. The running handler sees helpers.signal abort;
   * if it ignores the signal, the pipeline still stops before the next
   * stage. Also releases a pause so a paused pipeline can unwind.
   */
  cancel(reason?: string): boolean {
    if (!this.isRunning()) return false;
    this.cancelReason = reason ?? 'Cancelled';
    this.controller?.abort();
    const gate = this.pauseGate;
    this.pauseGate = null;
    gate?.release();
    return true;
  }

  /** Back to idle with all stages pending. Throws while running. */
  reset(): void {
    if (this.isRunning()) {
      throw new PipelineError('Cannot reset a running pipeline; cancel it first.');
    }
    this.status = 'idle';
    this.stages = freshStages();
    this.currentStage = null;
    this.error = undefined;
    this.startedAt = undefined;
    this.finishedAt = undefined;
    this.ctx = undefined;
    this.controller = null;
    this.cancelReason = undefined;
    this.pauseGate = null;
  }

  /* ---------------- running ---------------- */

  /**
   * Run all seven stages in order against `ctx` (mutated in place and
   * also returned). Rejects with PipelineError on stage failure or
   * cancellation; completed stages stay completed for retry().
   */
  async run(ctx: TContext, options: PipelineRunOptions = {}): Promise<TContext> {
    if (this.isRunning()) {
      throw new PipelineError('Pipeline is already running.');
    }
    this.stages = freshStages();
    this.ctx = ctx;
    return this.execute(0, options);
  }

  /**
   * Resume after failure/cancellation from the first stage that did not
   * complete, reusing the same context. Completed/skipped stages are
   * not re-run, so an uploaded file is never uploaded twice.
   */
  async retry(options: PipelineRunOptions = {}): Promise<TContext> {
    if (this.isRunning()) {
      throw new PipelineError('Pipeline is already running.');
    }
    if (this.ctx === undefined) {
      throw new PipelineError('Nothing to retry; call run() first.');
    }
    if (this.status === 'completed') {
      throw new PipelineError('Pipeline already completed; call run() to start over.');
    }
    const from = this.stages.findIndex(
      (s) => s.status !== 'completed' && s.status !== 'skipped',
    );
    return this.execute(from === -1 ? PIPELINE_STAGES.length : from, options);
  }

  private async execute(fromIndex: number, options: PipelineRunOptions): Promise<TContext> {
    const ctx = this.ctx as TContext;
    this.status = 'running';
    this.error = undefined;
    this.cancelReason = undefined;
    this.finishedAt = undefined;
    if (fromIndex === 0) this.startedAt = Date.now();
    this.controller = new AbortController();
    const { signal } = this.controller;

    const onExternalAbort = () => this.cancel('Cancelled by caller');
    if (options.signal) {
      if (options.signal.aborted) this.cancelReason = 'Cancelled by caller';
      else options.signal.addEventListener('abort', onExternalAbort, { once: true });
    }

    this.emit('pipeline-start', null, {
      message: fromIndex === 0 ? 'Pipeline started' : 'Pipeline resumed',
    });

    try {
      for (let i = fromIndex; i < PIPELINE_STAGES.length; i++) {
        const def = PIPELINE_STAGES[i];
        const stage = this.stages[i];
        this.currentStage = def.id;

        // Pause gate sits between stages; cancel() releases it too.
        if (this.pauseGate) await this.pauseGate.promise;
        this.throwIfCancelled(def.id);

        const handler = this.handlers[def.id];
        if (!handler) {
          if (this.requireAllStages) {
            stage.status = 'failed';
            stage.error = `No handler registered for stage "${def.id}".`;
            stage.finishedAt = Date.now();
            this.emit('stage-failed', def.id, { error: stage.error });
            throw new PipelineError(stage.error, { stage: def.id });
          }
          stage.status = 'skipped';
          stage.progress = 1;
          stage.message = 'Skipped (no handler)';
          stage.finishedAt = Date.now();
          this.emit('stage-skipped', def.id, { message: stage.message });
          continue;
        }

        stage.status = 'running';
        stage.progress = 0;
        stage.error = undefined;
        stage.message = undefined;
        stage.attempts += 1;
        stage.startedAt = Date.now();
        stage.finishedAt = undefined;
        stage.durationMs = undefined;
        this.emit('stage-start', def.id, { message: def.labelEn });

        const helpers: PipelineStageHelpers = {
          stage: def.id,
          signal,
          get cancelled() {
            return signal.aborted;
          },
          report: (fraction, message) => {
            if (stage.status !== 'running') return;
            stage.progress = clamp01(fraction);
            if (message !== undefined) stage.message = message;
            this.emit('stage-progress', def.id, { message });
          },
        };

        try {
          await handler(ctx, helpers);
        } catch (err) {
          // A handler rejecting because of our abort is a cancellation,
          // not a stage failure.
          if (signal.aborted) throw this.cancelledError(def.id);
          stage.status = 'failed';
          stage.error = errorMessage(err);
          stage.finishedAt = Date.now();
          stage.durationMs = stage.finishedAt - (stage.startedAt ?? stage.finishedAt);
          this.emit('stage-failed', def.id, { error: stage.error });
          throw new PipelineError(
            `Stage "${def.id}" failed: ${stage.error}`,
            { stage: def.id, cause: err },
          );
        }

        // Handler finished but ignored a cancel request: still stop here.
        if (signal.aborted) {
          stage.status = 'cancelled';
          stage.finishedAt = Date.now();
          stage.durationMs = stage.finishedAt - (stage.startedAt ?? stage.finishedAt);
          throw this.cancelledError(def.id);
        }

        stage.status = 'completed';
        stage.progress = 1;
        stage.finishedAt = Date.now();
        stage.durationMs = stage.finishedAt - (stage.startedAt ?? stage.finishedAt);
        this.emit('stage-complete', def.id, { message: stage.message });
      }

      this.status = 'completed';
      this.currentStage = null;
      this.finishedAt = Date.now();
      this.emit('pipeline-complete', null, { message: 'Pipeline complete' });
      return ctx;
    } catch (err) {
      const pipelineError =
        err instanceof PipelineError
          ? err
          : new PipelineError(errorMessage(err), { stage: this.currentStage, cause: err });

      this.finishedAt = Date.now();
      this.error = pipelineError.message;

      if (pipelineError.cancelled) {
        this.status = 'cancelled';
        // Mark the interrupted stage (if still marked running) cancelled;
        // pending stages stay pending so retry() can resume from here.
        const current = this.currentStage
          ? this.stages[pipelineStage(this.currentStage).index]
          : null;
        if (current && current.status === 'running') {
          current.status = 'cancelled';
          current.finishedAt = this.finishedAt;
          current.durationMs =
            this.finishedAt - (current.startedAt ?? this.finishedAt);
        }
        this.emit('pipeline-cancelled', this.currentStage, {
          message: this.cancelReason ?? 'Cancelled',
        });
      } else {
        this.status = 'failed';
        this.emit('pipeline-failed', pipelineError.stage, {
          error: pipelineError.message,
        });
      }
      throw pipelineError;
    } finally {
      if (options.signal) {
        options.signal.removeEventListener('abort', onExternalAbort);
      }
      this.controller = null;
      this.pauseGate = null;
      // currentStage is kept on failure/cancel so UI can show where it
      // stopped; it is cleared above on success.
    }
  }

  private throwIfCancelled(stage: PipelineStageId): void {
    if (this.controller?.signal.aborted || this.cancelReason !== undefined) {
      throw this.cancelledError(stage);
    }
  }

  private cancelledError(stage: PipelineStageId): PipelineError {
    return new PipelineError(this.cancelReason ?? 'Cancelled', {
      stage,
      cancelled: true,
    });
  }
}

/** Factory mirroring the class constructor, for callers that prefer it. */
export function createAutoPipeline<TContext>(
  options: AutoPipelineOptions<TContext>,
): AutoPipeline<TContext> {
  return new AutoPipeline<TContext>(options);
}

export default AutoPipeline;
