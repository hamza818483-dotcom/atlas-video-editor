import { useEffect, useMemo, useRef, useState } from 'react';

type PresetId = 'vertical-1080x1920' | 'landscape-1080p' | 'landscape-720p';
type JobStatus = 'queued' | 'rendering' | 'paused' | 'done';

interface Preset {
  id: PresetId;
  label: string;
  detail: string;
  width: number;
  height: number;
  /** Simulated progress points gained per tick. Smaller frames preview faster. */
  speed: number;
}

interface RenderJob {
  id: string;
  name: string;
  inputFile: string;
  outputFile: string;
  preset: Preset;
  fps: number;
  crf: number;
  status: JobStatus;
  progress: number;
  elapsedSeconds: number;
  createdAt: number;
}

const PRESETS: Preset[] = [
  {
    id: 'vertical-1080x1920',
    label: '1080 x 1920',
    detail: 'Vertical · Shorts / Reels',
    width: 1080,
    height: 1920,
    speed: 0.9,
  },
  {
    id: 'landscape-1080p',
    label: '1080p',
    detail: '1920 x 1080 · Landscape',
    width: 1920,
    height: 1080,
    speed: 0.9,
  },
  {
    id: 'landscape-720p',
    label: '720p',
    detail: '1280 x 720 · Landscape, smaller file',
    width: 1280,
    height: 720,
    speed: 1.6,
  },
];

const TICK_MS = 120;

function sanitizeFileName(name: string, fallback: string): string {
  const cleaned = name
    .trim()
    .replace(/\.(mp4|mov|mkv|webm)$/i, '')
    .replace(/[^\w\- ]+/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || fallback;
}

function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

function ffmpegCommand(job: RenderJob): string {
  const { width, height } = job.preset;
  return [
    'ffmpeg',
    `-i ${shellQuote(job.inputFile)}`,
    `-vf "scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2,fps=${job.fps}"`,
    '-c:v libx264 -preset medium',
    `-crf ${job.crf}`,
    '-pix_fmt yuv420p',
    '-c:a aac -b:a 192k',
    '-movflags +faststart',
    shellQuote(job.outputFile),
  ].join(' ');
}

function stageFor(job: RenderJob): string {
  if (job.status === 'queued') return 'Waiting in queue';
  if (job.status === 'paused') return 'Paused (preview)';
  if (job.status === 'done') return 'Preview complete — no file was created';
  if (job.progress < 8) return 'Preparing timeline (simulated)';
  if (job.progress < 72) return 'Encoding video (simulated)';
  if (job.progress < 90) return 'Encoding audio (simulated)';
  if (job.progress < 98) return 'Muxing MP4 container (simulated)';
  return 'Finalizing (simulated)';
}

function formatSeconds(total: number): string {
  const safe = Math.max(0, Math.round(total));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return minutes > 0 ? `${minutes}m ${seconds}s` : `${seconds}s`;
}

function statusClasses(status: JobStatus): string {
  switch (status) {
    case 'rendering':
      return 'border-orange-400/40 bg-orange-400/10 text-orange-300';
    case 'paused':
      return 'border-amber-400/40 bg-amber-400/10 text-amber-300';
    case 'done':
      return 'border-emerald-400/40 bg-emerald-400/10 text-emerald-300';
    default:
      return 'border-zinc-700 bg-zinc-800 text-zinc-300';
  }
}

function statusLabel(status: JobStatus): string {
  switch (status) {
    case 'rendering':
      return 'Rendering (preview)';
    case 'paused':
      return 'Paused';
    case 'done':
      return 'Preview done';
    default:
      return 'Queued';
  }
}

export default function RenderQueue({
  defaultJobName = 'atlas-video',
  defaultInputFile = 'input.mp4',
}: {
  defaultJobName?: string;
  defaultInputFile?: string;
}) {
  const [jobs, setJobs] = useState<RenderJob[]>([]);
  const [jobName, setJobName] = useState(defaultJobName);
  const [inputFile, setInputFile] = useState(defaultInputFile);
  const [presetId, setPresetId] = useState<PresetId>('vertical-1080x1920');
  const [fps, setFps] = useState(30);
  const [crf, setCrf] = useState(17);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copyState, setCopyState] = useState<{ id: string; state: 'copied' | 'failed' } | null>(
    null,
  );
  const copyTimerRef = useRef<number | null>(null);
  const idCounterRef = useRef(0);

  const selectedPreset = PRESETS.find((preset) => preset.id === presetId) ?? PRESETS[0];
  const activeJob = jobs.find((job) => job.status === 'rendering' || job.status === 'paused');
  const counts = useMemo(
    () => ({
      queued: jobs.filter((job) => job.status === 'queued').length,
      active: jobs.filter((job) => job.status === 'rendering' || job.status === 'paused').length,
      done: jobs.filter((job) => job.status === 'done').length,
    }),
    [jobs],
  );

  // Simulated progress only: one job at a time, purely to preview queue behaviour.
  useEffect(() => {
    const timer = window.setInterval(() => {
      setJobs((previous) => {
        const runningIndex = previous.findIndex((job) => job.status === 'rendering');
        if (runningIndex === -1) return previous;

        const next = previous.map((job, index) => {
          if (index !== runningIndex) return job;
          const progress = Math.min(100, job.progress + job.preset.speed);
          return {
            ...job,
            progress,
            elapsedSeconds: job.elapsedSeconds + TICK_MS / 1000,
            status: progress >= 100 ? ('done' as JobStatus) : job.status,
          };
        });

        // Hand off to the next queued job once the current preview finishes.
        if (next[runningIndex].status === 'done') {
          const queuedIndex = next.findIndex((job) => job.status === 'queued');
          if (queuedIndex !== -1) {
            next[queuedIndex] = { ...next[queuedIndex], status: 'rendering' };
          }
        }
        return next;
      });
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(
    () => () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    },
    [],
  );

  function addJob() {
    idCounterRef.current += 1;
    const baseName = sanitizeFileName(jobName, 'atlas-video');
    const suffix = selectedPreset.id === 'vertical-1080x1920' ? '1080x1920' : selectedPreset.label;
    const job: RenderJob = {
      id: `job-${Date.now()}-${idCounterRef.current}`,
      name: jobName.trim() || 'Untitled render',
      inputFile: inputFile.trim() || 'input.mp4',
      outputFile: `${baseName}-${suffix}.mp4`,
      preset: selectedPreset,
      fps,
      crf,
      // Start immediately only when nothing else is rendering or paused.
      status: activeJob ? 'queued' : 'rendering',
      progress: 0,
      elapsedSeconds: 0,
      createdAt: Date.now(),
    };
    setJobs((previous) => [...previous, job]);
    setExpandedId(job.id);
  }

  function pauseJob(id: string) {
    setJobs((previous) =>
      previous.map((job) =>
        job.id === id && job.status === 'rendering' ? { ...job, status: 'paused' } : job,
      ),
    );
  }

  function resumeJob(id: string) {
    setJobs((previous) => {
      // Only one preview runs at a time; a queued job can jump in only if idle.
      const busy = previous.some(
        (job) => job.id !== id && (job.status === 'rendering' || job.status === 'paused'),
      );
      return previous.map((job) => {
        if (job.id !== id) return job;
        if (job.status === 'paused') return { ...job, status: 'rendering' };
        if (job.status === 'queued' && !busy) return { ...job, status: 'rendering' };
        return job;
      });
    });
  }

  function removeJob(id: string) {
    setJobs((previous) => {
      const removed = previous.find((job) => job.id === id);
      const remaining = previous.filter((job) => job.id !== id);
      // If the active job was removed, promote the next queued job.
      if (removed && (removed.status === 'rendering' || removed.status === 'paused')) {
        const queuedIndex = remaining.findIndex((job) => job.status === 'queued');
        if (queuedIndex !== -1) {
          remaining[queuedIndex] = { ...remaining[queuedIndex], status: 'rendering' };
        }
      }
      return remaining;
    });
    setExpandedId((previous) => (previous === id ? null : previous));
  }

  function clearFinished() {
    setJobs((previous) => previous.filter((job) => job.status !== 'done'));
  }

  async function copyCommand(job: RenderJob) {
    const command = ffmpegCommand(job);
    let copied = false;
    try {
      await navigator.clipboard.writeText(command);
      copied = true;
    } catch {
      // Clipboard API can be unavailable (permissions / non-secure context): fall back.
      const textarea = document.createElement('textarea');
      textarea.value = command;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        copied = document.execCommand('copy');
      } catch {
        copied = false;
      }
      document.body.removeChild(textarea);
    }
    setCopyState({ id: job.id, state: copied ? 'copied' : 'failed' });
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopyState(null), 2000);
  }

  const inputClasses =
    'w-full rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-[13px] text-zinc-100 outline-none transition-colors placeholder:text-zinc-500 focus:border-orange-400/70';
  const labelClasses = 'mb-1 block text-[11px] font-semibold uppercase tracking-wide text-zinc-400';
  const smallButtonClasses =
    'rounded-md border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-xs font-semibold text-zinc-200 transition-colors hover:border-zinc-500 hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-40';

  return (
    <section className="rounded-lg border border-zinc-800 bg-zinc-950 p-4 text-zinc-100">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">Render Queue</h2>
          <p className="mt-0.5 text-xs text-zinc-400">
            {jobs.length === 0
              ? 'No jobs yet. Add one below.'
              : `${counts.active} active · ${counts.queued} queued · ${counts.done} preview done`}
          </p>
        </div>
        <span className="rounded-full border border-amber-400/40 bg-amber-400/10 px-2.5 py-1 text-[11px] font-semibold text-amber-300">
          Preview only — simulated progress
        </span>
      </div>

      <p className="mt-3 rounded-md border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs leading-relaxed text-zinc-400">
        This queue does not render or download a real video file. Progress, stages and times are a
        browser simulation so you can check queue behaviour. To render for real, copy a job&apos;s
        FFmpeg command and run it where your source file lives.
      </p>

      {/* Add job */}
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="render-queue-name" className={labelClasses}>
            Job name
          </label>
          <input
            id="render-queue-name"
            className={inputClasses}
            value={jobName}
            onChange={(event) => setJobName(event.target.value)}
            placeholder="atlas-video"
          />
        </div>
        <div>
          <label htmlFor="render-queue-input" className={labelClasses}>
            Input file (for FFmpeg command)
          </label>
          <input
            id="render-queue-input"
            className={inputClasses}
            value={inputFile}
            onChange={(event) => setInputFile(event.target.value)}
            placeholder="input.mp4"
          />
        </div>
      </div>

      <div className="mt-3">
        <span className={labelClasses}>Preset</span>
        <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Render preset">
          {PRESETS.map((preset) => {
            const selected = preset.id === presetId;
            return (
              <button
                key={preset.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setPresetId(preset.id)}
                className={`rounded-md border px-3 py-2 text-left transition-colors ${
                  selected
                    ? 'border-orange-400/70 bg-orange-400/10'
                    : 'border-zinc-800 bg-zinc-900 hover:border-zinc-600'
                }`}
              >
                <span className={`block text-[13px] font-semibold ${selected ? 'text-orange-200' : 'text-zinc-100'}`}>
                  {preset.label}
                </span>
                <span className="mt-0.5 block text-[11px] text-zinc-400">{preset.detail}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-end gap-3">
        <div className="w-24">
          <label htmlFor="render-queue-fps" className={labelClasses}>
            FPS
          </label>
          <select
            id="render-queue-fps"
            className={inputClasses}
            value={fps}
            onChange={(event) => setFps(Number(event.target.value))}
          >
            {[24, 25, 30, 50, 60].map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </div>
        <div className="w-40">
          <label htmlFor="render-queue-crf" className={labelClasses}>
            Quality (CRF {crf})
          </label>
          <input
            id="render-queue-crf"
            type="range"
            min={14}
            max={28}
            step={1}
            value={crf}
            onChange={(event) => setCrf(Number(event.target.value))}
            className="w-full accent-orange-400"
          />
          <p className="text-[11px] text-zinc-500">Lower CRF = higher quality, larger file.</p>
        </div>
        <button
          type="button"
          onClick={addJob}
          className="rounded-md bg-orange-400 px-4 py-2 text-[13px] font-semibold text-zinc-950 transition hover:bg-orange-300 active:scale-[0.98]"
        >
          Add to queue
        </button>
        {counts.done > 0 && (
          <button type="button" onClick={clearFinished} className={smallButtonClasses}>
            Clear finished
          </button>
        )}
      </div>

      {/* Jobs */}
      {jobs.length > 0 && (
        <ul className="mt-4 space-y-2">
          {jobs.map((job, index) => {
            const expanded = expandedId === job.id;
            const etaSeconds =
              job.status === 'rendering' && job.progress > 0
                ? (job.elapsedSeconds / job.progress) * (100 - job.progress)
                : null;
            return (
              <li key={job.id} className="rounded-md border border-zinc-800 bg-zinc-900 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-zinc-500">#{index + 1}</span>
                  <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-zinc-100">
                    {job.name}
                  </span>
                  <span className="rounded border border-zinc-700 bg-zinc-800 px-1.5 py-0.5 text-[11px] font-semibold text-zinc-300">
                    {job.preset.label} · {job.fps}fps · CRF {job.crf}
                  </span>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${statusClasses(job.status)}`}
                  >
                    {statusLabel(job.status)}
                  </span>
                </div>

                <p className="mt-1 truncate text-[11px] text-zinc-500">
                  {job.inputFile} → {job.outputFile}
                </p>

                <div
                  className="mt-2 h-2 overflow-hidden rounded-full bg-zinc-800"
                  role="progressbar"
                  aria-label={`${job.name} simulated progress`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(job.progress)}
                >
                  <div
                    className={`h-full rounded-full transition-[width] duration-150 ${
                      job.status === 'done'
                        ? 'bg-emerald-400'
                        : job.status === 'paused'
                          ? 'bg-amber-400'
                          : 'bg-orange-400'
                    }`}
                    style={{ width: `${job.progress}%` }}
                  />
                </div>

                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-zinc-400">
                  <span className="font-semibold text-zinc-200">{Math.floor(job.progress)}%</span>
                  <span>{stageFor(job)}</span>
                  {job.elapsedSeconds > 0 && <span>Elapsed {formatSeconds(job.elapsedSeconds)}</span>}
                  {etaSeconds !== null && <span>ETA ~{formatSeconds(etaSeconds)} (simulated)</span>}
                </div>

                <div className="mt-2.5 flex flex-wrap gap-2">
                  {job.status === 'rendering' && (
                    <button type="button" onClick={() => pauseJob(job.id)} className={smallButtonClasses}>
                      Pause
                    </button>
                  )}
                  {(job.status === 'paused' || job.status === 'queued') && (
                    <button
                      type="button"
                      onClick={() => resumeJob(job.id)}
                      disabled={job.status === 'queued' && Boolean(activeJob)}
                      title={
                        job.status === 'queued' && activeJob
                          ? 'Another job is active; this one starts automatically after it'
                          : undefined
                      }
                      className={smallButtonClasses}
                    >
                      {job.status === 'paused' ? 'Resume' : 'Start now'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setExpandedId(expanded ? null : job.id)}
                    aria-expanded={expanded}
                    className={smallButtonClasses}
                  >
                    {expanded ? 'Hide FFmpeg command' : 'FFmpeg command'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void copyCommand(job)}
                    className={smallButtonClasses}
                  >
                    {copyState?.id === job.id
                      ? copyState.state === 'copied'
                        ? 'Copied'
                        : 'Copy failed — select it manually'
                      : 'Copy FFmpeg command'}
                  </button>
                  <button
                    type="button"
                    onClick={() => removeJob(job.id)}
                    className="rounded-md border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-xs font-semibold text-red-300 transition-colors hover:border-red-400/50 hover:bg-red-400/10"
                  >
                    Remove
                  </button>
                </div>

                {expanded && (
                  <pre className="mt-2.5 overflow-x-auto whitespace-pre-wrap break-all rounded-md border border-zinc-800 bg-zinc-950 p-2.5 font-mono text-[11px] leading-relaxed text-zinc-300">
                    {ffmpegCommand(job)}
                  </pre>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
