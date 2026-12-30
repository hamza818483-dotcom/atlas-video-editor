import { useEffect, useMemo, useRef, useState } from 'react';
import { drawOverlays, readStoredPreviewOverlays } from '../lib/exportBurn';

type ResolutionId = '1080x1920' | '720x1280';
type FormatId = 'MP4' | 'WebM';
type Status = 'idle' | 'recording' | 'done' | 'error';

const RESOLUTIONS: Record<ResolutionId, { width: number; height: number; label: string; hint: string }> = {
  '1080x1920': { width: 1080, height: 1920, label: '1080 x 1920', hint: 'Full HD vertical' },
  '720x1280': { width: 720, height: 1280, label: '720 x 1280', hint: 'HD vertical, smaller file' },
};

const FPS_OPTIONS = [24, 30, 60] as const;
const PREVIEW_SECONDS = 3;

function sanitizeFileName(name: string): string {
  const cleaned = name.trim().replace(/[^\w\- ]+/g, '').replace(/\s+/g, '-').replace(/-+/g, '-');
  return cleaned || 'atlas-video';
}

/** CRF is an ffmpeg/x264 setting. For the browser preview we approximate it with a bitrate. */
function estimateBitrate(resolution: ResolutionId, crf: number): number {
  const baseAtCrf17 = resolution === '1080x1920' ? 12_000_000 : 6_000_000;
  const scaled = baseAtCrf17 * Math.pow(2, (17 - crf) / 6);
  return Math.round(Math.min(24_000_000, Math.max(1_000_000, scaled)));
}

function crfLabel(crf: number): string {
  if (crf <= 16) return 'Very high quality · large file';
  if (crf <= 19) return 'High quality · ATLAS default 17';
  if (crf <= 22) return 'Balanced quality and size';
  if (crf <= 25) return 'Smaller file · may look soft';
  return 'Smallest file · lower quality';
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function pickWebmMimeType(): string {
  const candidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  for (const candidate of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(candidate)) {
      return candidate;
    }
  }
  return '';
}

function Segmented<T extends string | number>(props: {
  label: string;
  value: T;
  options: { value: T; label: string; hint?: string }[];
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <div>
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">{props.label}</p>
      <div
        className={'grid gap-2 ' + (props.options.length > 2 ? 'grid-cols-3' : 'grid-cols-2')}
        role="group"
        aria-label={props.label}
      >
        {props.options.map((option) => {
          const active = option.value === props.value;
          return (
            <button
              key={String(option.value)}
              type="button"
              disabled={props.disabled}
              aria-pressed={active}
              onClick={() => props.onChange(option.value)}
              className={
                'relative rounded-md border px-3 py-2.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ' +
                (active
                  ? 'border-primary bg-primary/10 ring-1 ring-primary dark:bg-primary/15'
                  : 'border-gray-200 bg-white hover:border-gray-400 dark:border-[#26282E] dark:bg-[#181A1F]/60 dark:hover:border-gray-500')
              }
            >
              <span
                aria-hidden="true"
                className={
                  'absolute right-2.5 top-2.5 flex h-4 w-4 items-center justify-center rounded-full border text-[10px] font-bold ' +
                  (active
                    ? 'border-primary bg-primary text-white'
                    : 'border-gray-300 text-transparent dark:border-gray-600')
                }
              >
                {'✓'}
              </span>
              <span className="block pr-5 text-[13px] font-bold text-gray-900 dark:text-gray-100">{option.label}</span>
              {option.hint ? (
                <span className="mt-0.5 block text-[11px] leading-snug text-gray-500 dark:text-gray-400">{option.hint}</span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function ExportBurnPanel({ projectName }: { projectName: string }) {
  const [resolution, setResolution] = useState<ResolutionId>('1080x1920');
  const [fps, setFps] = useState<number>(30);
  const [crf, setCrf] = useState<number>(17);
  const [format, setFormat] = useState<FormatId>('MP4');
  const [status, setStatus] = useState<Status>('idle');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ url: string; fileName: string; size: number; mimeType: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const rafRef = useRef<number | null>(null);
  const cancelledRef = useRef(false);
  const resultUrlRef = useRef<string>('');

  const { width, height } = RESOLUTIONS[resolution];
  const bitrate = useMemo(() => estimateBitrate(resolution, crf), [resolution, crf]);
  const safeName = useMemo(() => sanitizeFileName(projectName), [projectName]);
  const recording = status === 'recording';

  const supported =
    typeof window !== 'undefined' &&
    typeof MediaRecorder !== 'undefined' &&
    typeof HTMLCanvasElement !== 'undefined' &&
    'captureStream' in HTMLCanvasElement.prototype;

  const ffmpegCommand =
    format === 'MP4'
      ? `ffmpeg -i input.mp4 -vf "scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2,fps=${fps}" -c:v libx264 -crf ${crf} -preset medium -pix_fmt yuv420p -c:a aac -b:a 192k "${safeName}.mp4"`
      : `ffmpeg -i input.mp4 -vf "scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2,fps=${fps}" -c:v libvpx-vp9 -b:v 0 -crf ${crf} -c:a libopus -b:a 128k "${safeName}.webm"`;

  /** Draws one placeholder frame: project title, safe-zone guide and a subtitle placeholder. */
  function drawFrame(elapsedMs: number) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const u = w / 1080; // scale unit so both resolutions look the same
    const t = Math.min(1, elapsedMs / (PREVIEW_SECONDS * 1000));

    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#1f2937');
    bg.addColorStop(1, '#111827');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Centre placeholder area (where the timeline video will sit in a full render)
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3 * u;
    ctx.setLineDash([18 * u, 14 * u]);
    ctx.strokeRect(90 * u, 430 * u, w - 180 * u, 760 * u);
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = `600 ${34 * u}px Inter, system-ui, sans-serif`;
    ctx.fillText('ATLAS VIDEO EDITOR', w / 2, 210 * u);

    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${58 * u}px Inter, system-ui, sans-serif`;
    const title = projectName.trim() || 'Untitled project';
    ctx.fillText(title.length > 28 ? `${title.slice(0, 27)}…` : title, w / 2, 300 * u, w - 160 * u);

    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = `500 ${40 * u}px Inter, system-ui, sans-serif`;
    ctx.fillText('Preview placeholder', w / 2, 800 * u);
    ctx.font = `400 ${34 * u}px Inter, system-ui, sans-serif`;
    ctx.fillText('Timeline video is not rendered here', w / 2, 860 * u);

    // Subtitle placeholder with the spoken word highlighted, ATLAS style
    const words = ['Subtitle', 'preview', 'text', 'here'];
    const activeWord = Math.min(words.length - 1, Math.floor(t * words.length));
    ctx.font = `700 ${64 * u}px "Hind Siliguri", Inter, system-ui, sans-serif`;
    const gap = 26 * u;
    const widths = words.map((word) => ctx.measureText(word).width);
    const totalWidth = widths.reduce((sum, x) => sum + x, 0) + gap * (words.length - 1);
    const pillPadX = 44 * u;
    const pillY = 1430 * u;
    const pillH = 118 * u;

    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath();
    ctx.roundRect((w - totalWidth) / 2 - pillPadX, pillY, totalWidth + pillPadX * 2, pillH, 28 * u);
    ctx.fill();

    let x = (w - totalWidth) / 2;
    words.forEach((word, i) => {
      if (i === activeWord) {
        ctx.fillStyle = '#793CD5';
        ctx.beginPath();
        ctx.roundRect(x - 14 * u, pillY + 16 * u, widths[i] + 28 * u, pillH - 32 * u, 16 * u);
        ctx.fill();
      }
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'left';
      ctx.fillText(word, x, pillY + 82 * u);
      x += widths[i] + gap;
    });

    // Footer: settings + progress bar + timecode
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = `500 ${32 * u}px Inter, system-ui, sans-serif`;
    ctx.fillText(`${width} x ${height} · ${fps} fps · CRF ${crf}`, w / 2, 1660 * u);
    ctx.fillText(`${(elapsedMs / 1000).toFixed(1)}s / ${PREVIEW_SECONDS.toFixed(1)}s`, w / 2, 1720 * u);

    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.beginPath();
    ctx.roundRect(90 * u, 1780 * u, w - 180 * u, 14 * u, 7 * u);
    ctx.fill();
    ctx.fillStyle = '#16a34a';
    ctx.beginPath();
    ctx.roundRect(90 * u, 1780 * u, (w - 180 * u) * t, 14 * u, 7 * u);
    ctx.fill();

    // Burn the graphic overlay placed in Preview (localStorage
    // 'atlas-overlay') into the recorded canvas at its timeline timing,
    // so it is actually in the WebM instead of only on screen.
    drawOverlays(ctx, readStoredPreviewOverlays(), elapsedMs / 1000);
  }

  // Keep the still preview in sync with the chosen settings
  useEffect(() => {
    if (!recording) drawFrame(0);
    // drawFrame reads current settings; re-run when they change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolution, fps, crf, projectName, recording]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') recorderRef.current.stop();
      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
    };
  }, []);

  function stopAnimation() {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }

  function handleExportPreview() {
    const canvas = canvasRef.current;
    if (!supported || !canvas) {
      setStatus('error');
      setError('This browser does not support canvas captureStream + MediaRecorder, so the WebM preview cannot be recorded here. Use the ffmpeg route below for the final file.');
      return;
    }

    setError('');
    setCopied(false);
    cancelledRef.current = false;
    setProgress(0);
    setStatus('recording');

    let stream: MediaStream;
    try {
      stream = canvas.captureStream(fps);
    } catch {
      setStatus('error');
      setError('canvas.captureStream failed in this browser. Use the ffmpeg route below for the final file.');
      return;
    }

    const mimeType = pickWebmMimeType();
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream, {
        ...(mimeType ? { mimeType } : {}),
        videoBitsPerSecond: bitrate,
      });
    } catch {
      stream.getTracks().forEach((track) => track.stop());
      setStatus('error');
      setError('MediaRecorder could not start with these settings. Use the ffmpeg route below for the final file.');
      return;
    }

    recorderRef.current = recorder;
    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    recorder.onerror = () => {
      stopAnimation();
      stream.getTracks().forEach((track) => track.stop());
      setStatus('error');
      setError('Recording failed in the browser. Nothing was downloaded. Use the ffmpeg route below for the final file.');
    };
    recorder.onstop = () => {
      stopAnimation();
      stream.getTracks().forEach((track) => track.stop());
      if (cancelledRef.current) {
        setStatus('idle');
        setProgress(0);
        drawFrame(0);
        return;
      }
      const blob = new Blob(chunks, { type: recorder.mimeType || 'video/webm' });
      if (blob.size === 0) {
        setStatus('error');
        setError('The browser produced an empty file, so nothing was downloaded. Try again or use the ffmpeg route below.');
        return;
      }
      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
      const url = URL.createObjectURL(blob);
      resultUrlRef.current = url;
      const fileName = `${safeName}-preview-${resolution}-${fps}fps.webm`;
      setResult({ url, fileName, size: blob.size, mimeType: blob.type });
      setProgress(100);
      setStatus('done');

      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
    };

    recorder.start(200);

    const startedAt = performance.now();
    const tick = (now: number) => {
      const elapsed = now - startedAt;
      drawFrame(elapsed);
      const pct = Math.min(100, Math.round((elapsed / (PREVIEW_SECONDS * 1000)) * 100));
      setProgress((prev) => (prev === pct ? prev : pct));
      if (elapsed < PREVIEW_SECONDS * 1000 && !cancelledRef.current) {
        rafRef.current = requestAnimationFrame(tick);
      } else if (recorder.state !== 'inactive') {
        recorder.stop();
      }
    };
    rafRef.current = requestAnimationFrame(tick);
  }

  function handleCancel() {
    cancelledRef.current = true;
    stopAnimation();
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    } else {
      setStatus('idle');
      setProgress(0);
    }
  }

  async function handleCopyCommand() {
    try {
      await navigator.clipboard.writeText(ffmpegCommand);
      setCopied(true);
    } catch {
      setCopied(false);
      setError('Copy failed. Select the ffmpeg command text and copy it manually.');
    }
  }

  const outputName = `${safeName}.${format === 'MP4' ? 'mp4' : 'webm'}`;
  const elapsedSeconds = ((progress / 100) * PREVIEW_SECONDS).toFixed(1);

  return (
    <section className="card space-y-5 p-5 text-gray-900 dark:text-gray-100" aria-label="Export">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-bold tracking-tight">Export</h2>
          <p className="mt-0.5 truncate text-[13px] text-gray-500 dark:text-gray-400">
            {projectName.trim() || 'Untitled project'} · vertical 9:16
          </p>
        </div>
        <span className="rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 text-[11px] font-semibold text-gray-600 dark:border-[#26282E] dark:bg-[#181A1F] dark:text-gray-300">
          Preview: WebM · Final: ffmpeg
        </span>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Segmented<ResolutionId>
          label="Resolution"
          value={resolution}
          disabled={recording}
          onChange={setResolution}
          options={[
            { value: '1080x1920', label: RESOLUTIONS['1080x1920'].label, hint: RESOLUTIONS['1080x1920'].hint },
            { value: '720x1280', label: RESOLUTIONS['720x1280'].label, hint: RESOLUTIONS['720x1280'].hint },
          ]}
        />
        <Segmented<FormatId>
          label="Final format"
          value={format}
          disabled={recording}
          onChange={setFormat}
          options={[
            { value: 'MP4', label: 'MP4', hint: 'Final render via ffmpeg' },
            { value: 'WebM', label: 'WebM', hint: 'Preview + ffmpeg render' },
          ]}
        />
        <Segmented<number>
          label="Frame rate"
          value={fps}
          disabled={recording}
          onChange={setFps}
          options={FPS_OPTIONS.map((value) => ({ value, label: `${value} fps` }))}
        />
        <div>
          <p className="mb-2 flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            Quality (CRF)
            <span className="rounded-md bg-gray-100 px-1.5 py-0.5 text-[12px] font-bold normal-case tracking-normal text-gray-900 dark:bg-[#181A1F] dark:text-gray-100">
              {crf}
            </span>
          </p>
          <input
            type="range"
            min={12}
            max={28}
            step={1}
            value={crf}
            disabled={recording}
            aria-label="CRF quality"
            onChange={(event) => setCrf(Number(event.target.value))}
            className="w-full disabled:opacity-50"
          />
          <p className="mt-1 text-[12px] text-gray-500 dark:text-gray-400">
            Lower = better quality, larger file. {crfLabel(crf)}.
          </p>
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-gray-200 bg-gray-200 text-[12px] dark:border-[#26282E] dark:bg-gray-700 sm:grid-cols-4">
        {[
          ['Output', outputName],
          ['Size', `${width} x ${height}`],
          ['Settings', `${fps} fps · CRF ${crf}`],
          ['Preview est.', `~${formatBytes((bitrate * PREVIEW_SECONDS) / 8)}`],
        ].map(([term, value]) => (
          <div key={term} className="min-w-0 bg-gray-50 px-3 py-2.5 dark:bg-[#181A1F]/60">
            <dt className="font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500">{term}</dt>
            <dd className="mt-0.5 truncate font-semibold text-gray-900 dark:text-gray-100" title={value}>
              {value}
            </dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-5 sm:grid-cols-[160px_1fr]">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
            Preview frame
          </p>
          <canvas
            ref={canvasRef}
            width={width}
            height={height}
            className="aspect-[9/16] w-full rounded-md border border-gray-200 bg-gray-900 dark:border-[#26282E]"
            aria-label={`Preview placeholder frame at ${width} by ${height}`}
          />
          <p className="mt-1.5 text-[12px] text-gray-500 dark:text-gray-400">
            Placeholder frame — timeline clips are not included; a graphic overlay placed in Preview is burned in at its timing.
          </p>
        </div>

        <div className="space-y-4">
          <div className="rounded-md border border-gray-200 bg-gray-50 p-3.5 text-[13px] leading-relaxed text-gray-700 dark:border-[#26282E] dark:bg-[#181A1F]/60 dark:text-gray-300">
            <p className="font-semibold text-gray-900 dark:text-gray-100">Browser preview (WebM)</p>
            <p className="mt-1">
              Records this placeholder for {PREVIEW_SECONDS}s at {width} x {height}, {fps} fps
              (~{(bitrate / 1_000_000).toFixed(1)} Mbps; CRF approximated as bitrate) and downloads a real WebM.
            </p>
            <p className="mt-1.5">
              {format === 'MP4'
                ? 'MP4 is not encoded in the browser — use the ffmpeg command below for the final file.'
                : 'For the full timeline in WebM, use the ffmpeg command below.'}
            </p>
          </div>

          {!supported ? (
            <p
              className="rounded-md border border-amber-200 bg-amber-50 p-3.5 text-[13px] text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
              role="alert"
            >
              This browser cannot record the WebM preview (no canvas captureStream / MediaRecorder).
              The ffmpeg command below still renders the final {format}.
            </p>
          ) : null}

          {recording || status === 'done' ? (
            <div aria-live="polite">
              <div className="mb-1.5 flex items-baseline justify-between gap-3">
                <p className="text-[13px] font-semibold text-gray-900 dark:text-gray-100">
                  {recording ? 'Recording WebM preview…' : 'Preview ready'}
                </p>
                <p className="text-[13px] font-bold tabular-nums text-gray-900 dark:text-gray-100">
                  {progress}%
                  <span className="ml-2 font-medium text-gray-500 dark:text-gray-400">
                    {elapsedSeconds}s / {PREVIEW_SECONDS.toFixed(1)}s
                  </span>
                </p>
              </div>
              <div
                className="h-2.5 w-full overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progress}
                aria-label="Recording preview"
              >
                <div
                  className={
                    'h-full rounded-full transition-[width] duration-150 ' +
                    (recording ? 'bg-primary' : 'bg-green-600 dark:bg-green-500')
                  }
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleExportPreview}
              disabled={!supported || recording}
              className="btn disabled:cursor-not-allowed disabled:opacity-50"
            >
              {recording
                ? `Recording… ${progress}%`
                : format === 'MP4'
                  ? 'Download WebM preview'
                  : 'Export WebM preview'}
            </button>
            {recording ? (
              <button type="button" onClick={handleCancel} className="btn2">
                Cancel
              </button>
            ) : null}
          </div>

          {error ? (
            <p
              className="rounded-md border border-red-200 bg-red-50 p-3.5 text-[13px] text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200"
              role="alert"
            >
              {error}
            </p>
          ) : null}

          {status === 'done' && result ? (
            <p
              className="rounded-md border border-green-200 bg-green-50 p-3.5 text-[13px] text-green-900 dark:border-green-500/30 dark:bg-green-500/10 dark:text-green-200"
              aria-live="polite"
            >
              Downloaded: <span className="font-semibold">{result.fileName}</span> ({formatBytes(result.size)},{' '}
              {result.mimeType}).{' '}
              <a href={result.url} download={result.fileName} className="font-semibold underline">
                Download again
              </a>
            </p>
          ) : null}
        </div>
      </div>

      <div className="border-t border-gray-100 pt-4 dark:border-gray-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100">
            Final {format} — ffmpeg
          </h3>
          <button type="button" onClick={handleCopyCommand} className="btn2">
            {copied ? 'Copied' : 'Copy command'}
          </button>
        </div>
        <p className="mt-1 text-[13px] leading-relaxed text-gray-500 dark:text-gray-400">
          Replace <span className="font-mono text-gray-700 dark:text-gray-300">input.mp4</span> with your source.
          Renders {outputName} at {width} x {height}, {fps} fps, CRF {crf}.
          {format === 'WebM' ? ' VP9 CRF scale is 0–63 — check quality after first render.' : ''}
        </p>
        <pre className="mt-2 overflow-x-auto rounded-md border border-gray-200 bg-gray-900 p-3.5 font-mono text-[12px] leading-relaxed text-gray-100 dark:border-[#26282E] dark:bg-black/60">
          {ffmpegCommand}
        </pre>
      </div>
    </section>
  );
}
