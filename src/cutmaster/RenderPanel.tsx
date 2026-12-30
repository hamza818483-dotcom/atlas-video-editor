import { useEffect, useMemo, useRef, useState } from 'react';

type RenderStatus = 'idle' | 'rendering' | 'paused' | 'done' | 'cancelled';
type ResolutionId = '1080x1920' | '720x1280' | '1920x1080';

const RESOLUTIONS: Record<ResolutionId, { width: number; height: number; label: string }> = {
  '1080x1920': { width: 1080, height: 1920, label: '1080 x 1920 (vertical)' },
  '720x1280': { width: 720, height: 1280, label: '720 x 1280 (vertical)' },
  '1920x1080': { width: 1920, height: 1080, label: '1920 x 1080 (landscape)' },
};

const TICK_MS = 140;

function sanitizeFileName(name: string): string {
  const cleaned = name
    .trim()
    .replace(/\.mp4$/i, '')
    .replace(/[^\w\- ]+/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || 'atlas-video';
}

function stageFor(progress: number, status: RenderStatus): string {
  if (status === 'idle') return 'Ready to start';
  if (status === 'paused') return 'Paused';
  if (status === 'cancelled') return 'Cancelled — no file was created';
  if (status === 'done') return 'Simulation complete — no file was created';
  if (progress < 8) return 'Preparing timeline (simulated)';
  if (progress < 70) return 'Encoding video (simulated)';
  if (progress < 88) return 'Encoding audio (simulated)';
  if (progress < 97) return 'Muxing MP4 container (simulated)';
  return 'Finalizing (simulated)';
}

function formatSeconds(total: number): string {
  const safe = Math.max(0, Math.round(total));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return minutes > 0 ? `${minutes}m ${seconds}s` : `${seconds}s`;
}

export default function RenderPanel({ onAdd }: { onAdd?: (t: string) => void }) {
  const [status, setStatus] = useState<RenderStatus>('idle');
  const [progress, setProgress] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [fileName, setFileName] = useState('atlas-video');
  const [resolution, setResolution] = useState<ResolutionId>('1080x1920');
  const [fps, setFps] = useState(30);
  const [crf, setCrf] = useState(17);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copyTimerRef = useRef<number | null>(null);

  const active = status === 'rendering' || status === 'paused';
  const { width, height } = RESOLUTIONS[resolution];
  const outputName = `${sanitizeFileName(fileName)}.mp4`;

  const ffmpegCommand = useMemo(
    () =>
      `ffmpeg -i input.mp4 -vf "scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2,fps=${fps}" -c:v libx264 -crf ${crf} -preset medium -pix_fmt yuv420p -c:a aac -b:a 192k -movflags +faststart "${outputName}"`,
    [width, height, fps, crf, outputName],
  );

  // Simulated progress only: this ticks a timer, it does not encode anything.
  useEffect(() => {
    if (status !== 'rendering') return;
    const timer = window.setInterval(() => {
      setElapsed((prev) => prev + TICK_MS / 1000);
      setProgress((prev) => {
        // Slower through the "encoding" stretch, faster at the ends.
        const step = prev < 8 || prev >= 88 ? 1.6 : 0.75;
        return Math.min(100, prev + step);
      });
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, [status]);

  useEffect(() => {
    if (status === 'rendering' && progress >= 100) setStatus('done');
  }, [status, progress]);

  useEffect(
    () => () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    },
    [],
  );

  function start() {
    setProgress(0);
    setElapsed(0);
    setStatus('rendering');
  }

  function cancel() {
    setStatus('cancelled');
  }

  function reset() {
    setStatus('idle');
    setProgress(0);
    setElapsed(0);
  }

  async function copyCommand() {
    let ok = false;
    try {
      await navigator.clipboard.writeText(ffmpegCommand);
      ok = true;
    } catch {
      // Clipboard API can be blocked (permissions / non-secure context): fall back.
      try {
        const textarea = document.createElement('textarea');
        textarea.value = ffmpegCommand;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        ok = document.execCommand('copy');
        textarea.remove();
      } catch {
        ok = false;
      }
    }
    setCopyState(ok ? 'copied' : 'failed');
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopyState('idle'), 2500);
  }

  const eta = progress > 0 && progress < 100 ? (elapsed * (100 - progress)) / progress : 0;
  const shownProgress = Math.floor(progress);

  return (
    <section className="card space-y-4 p-4" aria-label="MP4 render">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="section-title">Render MP4</h2>
          <p className="muted mt-0.5 text-[12px]">
            {outputName} · {width} x {height} · {fps} fps · CRF {crf}
          </p>
        </div>
        <span className="chip">Simulated preview</span>
      </div>

      <p
        className="rounded-md border border-amber-300 bg-amber-50 p-3 text-[12px] leading-relaxed text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200"
        role="note"
      >
        <strong>Honest label:</strong> the progress below is a simulation only. This panel does not
        encode video and no MP4 file is created or downloaded in the browser. Use the ffmpeg
        command below on your computer to render the real MP4.
      </p>

      <div className="grid grid-cols-2 gap-3">
        <label className="col-span-2 block sm:col-span-1">
          <span className="label mb-1 block">Output file name</span>
          <input
            className="field"
            type="text"
            value={fileName}
            disabled={active}
            onChange={(event) => setFileName(event.target.value)}
            aria-label="Output file name"
          />
        </label>
        <label className="block">
          <span className="label mb-1 block">Resolution</span>
          <select
            className="field"
            value={resolution}
            disabled={active}
            onChange={(event) => setResolution(event.target.value as ResolutionId)}
            aria-label="Resolution"
          >
            {(Object.keys(RESOLUTIONS) as ResolutionId[]).map((id) => (
              <option key={id} value={id}>
                {RESOLUTIONS[id].label}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="label mb-1 block">Frame rate</span>
          <select
            className="field"
            value={fps}
            disabled={active}
            onChange={(event) => setFps(Number(event.target.value))}
            aria-label="Frame rate"
          >
            {[24, 30, 60].map((value) => (
              <option key={value} value={value}>
                {value} fps
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="label mb-1 flex items-center justify-between">
            Quality (CRF)
            <span className="text-[12px] font-bold normal-case tracking-normal">{crf}</span>
          </span>
          <input
            type="range"
            min={12}
            max={28}
            step={1}
            value={crf}
            disabled={active}
            onChange={(event) => setCrf(Number(event.target.value))}
            aria-label="CRF quality"
            className="w-full disabled:opacity-50"
          />
          <span className="muted text-[11px]">Lower = better quality, larger file. ATLAS default 17.</span>
        </label>
      </div>

      <div aria-live="polite">
        <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-[13px] font-semibold">{stageFor(progress, status)}</p>
          <p className="text-[13px] font-bold tabular-nums">
            {shownProgress}%
            <span className="muted ml-2 text-[12px] font-medium">
              {formatSeconds(elapsed)} elapsed
              {status === 'rendering' && progress > 0 ? ` · about ${formatSeconds(eta)} left` : ''}
            </span>
          </p>
        </div>
        <div
          className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface2)]"
          role="progressbar"
          aria-label="Simulated render progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={shownProgress}
        >
          <div
            className={
              'h-full rounded-full transition-[width] duration-150 ' +
              (status === 'done'
                ? 'bg-green-600'
                : status === 'cancelled'
                  ? 'bg-red-500'
                  : status === 'paused'
                    ? 'bg-amber-500'
                    : 'bg-[var(--accent)]')
            }
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {status === 'idle' || status === 'done' || status === 'cancelled' ? (
          <button type="button" className="btn" onClick={start}>
            {status === 'idle' ? 'Start simulated render' : 'Run simulation again'}
          </button>
        ) : null}
        {status === 'rendering' ? (
          <button type="button" className="btn2" onClick={() => setStatus('paused')}>
            Pause
          </button>
        ) : null}
        {status === 'paused' ? (
          <button type="button" className="btn" onClick={() => setStatus('rendering')}>
            Resume
          </button>
        ) : null}
        {active ? (
          <button type="button" className="btn2" onClick={cancel}>
            Cancel
          </button>
        ) : null}
        {status === 'done' || status === 'cancelled' ? (
          <button type="button" className="btn2" onClick={reset}>
            Reset
          </button>
        ) : null}
        {onAdd ? (
          <button
            type="button"
            className="btn2"
            onClick={() => onAdd(`MP4 Render · ${outputName}`)}
          >
            Add render label to timeline
          </button>
        ) : null}
      </div>

      {status === 'done' ? (
        <p className="rounded-md border border-[var(--border)] bg-[var(--surface2)] p-3 text-[12px] leading-relaxed">
          Simulation finished at 100%. Nothing was downloaded. Copy the ffmpeg command below and
          run it locally to produce the real <span className="font-semibold">{outputName}</span>.
        </p>
      ) : null}

      <div className="border-t border-[var(--border)] pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[13px] font-bold">Real MP4 — ffmpeg command</h3>
          <button type="button" className="btn2" onClick={copyCommand}>
            {copyState === 'copied' ? 'Copied' : 'Copy command'}
          </button>
        </div>
        <p className="muted mt-1 text-[12px] leading-relaxed">
          Replace <span className="font-mono">input.mp4</span> with your source file. Renders{' '}
          {outputName} as H.264 + AAC, yuv420p, with faststart for web playback.
        </p>
        <pre className="mt-2 overflow-x-auto rounded-md border border-[var(--border)] bg-gray-900 p-3 font-mono text-[11px] leading-relaxed text-gray-100">
          {ffmpegCommand}
        </pre>
        {copyState === 'failed' ? (
          <p className="mt-1.5 text-[12px] text-red-600 dark:text-red-400" role="alert">
            Copy failed in this browser. Select the command text above and copy it manually.
          </p>
        ) : null}
      </div>

      <p className="muted text-[12px] leading-relaxed">
        <strong className="text-[var(--text)]">WebM note:</strong> browsers can record WebM
        (VP8/VP9) through MediaRecorder, which suits a quick in-browser preview, but they cannot
        reliably encode H.264 MP4. Some platforms also reject or re-encode WebM uploads, so keep
        WebM for previews and deliver the final video as MP4 via ffmpeg above.
      </p>
    </section>
  );
}
