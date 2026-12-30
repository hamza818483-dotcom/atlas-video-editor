import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

/**
 * WaveformPanel — audio waveform on canvas, from a peaks array.
 *
 * Standalone / presentational: the parent owns playback. Pass `peaks`
 * (one amplitude per bucket, normally 0–1; values above 1 are normalised
 * by the loudest peak), `duration` and `currentTime` in seconds, and
 * `onSeek` is called with the target time in seconds when the user
 * clicks (or drags / uses arrow keys) on the waveform.
 *
 *   <WaveformPanel
 *     peaks={peaks}
 *     duration={audio.duration}
 *     currentTime={audio.currentTime}
 *     onSeek={(t) => { audio.currentTime = t; }}
 *   />
 */
export interface WaveformPanelProps {
  /** Peak amplitudes, normally 0–1. Empty/omitted shows an empty state. */
  peaks?: readonly number[] | Float32Array;
  /** Total length in seconds. */
  duration: number;
  /** Playhead position in seconds. */
  currentTime: number;
  /** Called with the seek target in seconds on click / drag / arrow keys. */
  onSeek?: (timeSec: number) => void;
  title?: string;
  /** Canvas height in px. Default 96. */
  height?: number;
  className?: string;
}

const PLAYED = '#FF8A50';
const PLAYHEAD = '#FF6B2C';

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

/** Normalise to 0–1 (by loudest peak when the source is not already). */
function normalise(peaks: readonly number[] | Float32Array): number[] {
  let max = 0;
  for (let i = 0; i < peaks.length; i++) {
    const v = Math.abs(peaks[i]);
    if (Number.isFinite(v) && v > max) max = v;
  }
  if (max === 0) return Array.from(peaks, () => 0);
  const scale = max > 1 ? 1 / max : 1;
  return Array.from(peaks, (v) => clamp01(Math.abs(v) * scale));
}

/** Resample peaks to `count` bars, keeping the loudest peak per bucket. */
function resample(peaks: number[], count: number): number[] {
  if (count <= 0) return [];
  if (peaks.length === 0) return new Array(count).fill(0);
  if (peaks.length <= count) return peaks;
  const out = new Array<number>(count).fill(0);
  const per = peaks.length / count;
  for (let i = 0; i < count; i++) {
    const start = Math.floor(i * per);
    const end = Math.max(start + 1, Math.floor((i + 1) * per));
    let peak = 0;
    for (let j = start; j < end && j < peaks.length; j++) {
      if (peaks[j] > peak) peak = peaks[j];
    }
    out[i] = peak;
  }
  return out;
}

export default function WaveformPanel({
  peaks,
  duration,
  currentTime,
  onSeek,
  title = 'Waveform · অডিও ওয়েভফর্ম',
  height = 96,
  className,
}: WaveformPanelProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const draggingRef = useRef(false);
  const [width, setWidth] = useState(0);
  const [hoverRatio, setHoverRatio] = useState<number | null>(null);

  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const playRatio = safeDuration > 0 ? clamp01(currentTime / safeDuration) : 0;
  const normalised = useMemo(() => normalise(peaks ?? []), [peaks]);
  const hasPeaks = normalised.length > 0;

  // Track container width so the canvas fills it at any panel size.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const update = () => setWidth(el.clientWidth);
    update();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update);
      return () => window.removeEventListener('resize', update);
    }
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || width <= 0) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const dark = document.documentElement.classList.contains('dark');
    const mid = height / 2;

    // Centre line.
    ctx.fillStyle = dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, mid - 0.5, width, 1);

    // Bars: 3px bar + 1px gap, resampled from the peaks array.
    const step = 4;
    const count = Math.max(1, Math.floor(width / step));
    const bars = resample(normalised, count);
    const barW = Math.max(1, width / count - 1);
    const unplayed = dark ? 'rgba(255,255,255,0.28)' : 'rgba(0,0,0,0.25)';
    for (let i = 0; i < bars.length; i++) {
      const x = (i / count) * width;
      const h = Math.max(2, bars[i] * (height - 12));
      ctx.fillStyle = (i + 0.5) / count <= playRatio ? PLAYED : unplayed;
      ctx.beginPath();
      ctx.roundRect(x, mid - h / 2, barW, h, Math.min(1.5, barW / 2));
      ctx.fill();
    }

    // Hover guide.
    if (hoverRatio !== null && onSeek) {
      ctx.fillStyle = dark ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.35)';
      ctx.fillRect(hoverRatio * width - 0.5, 4, 1, height - 8);
    }

    // Playhead + handle.
    const px = playRatio * width;
    ctx.fillStyle = PLAYHEAD;
    ctx.fillRect(px - 1, 0, 2, height);
    ctx.beginPath();
    ctx.arc(px, 7, 4, 0, Math.PI * 2);
    ctx.fill();
  }, [width, height, normalised, playRatio, hoverRatio, onSeek]);

  useEffect(() => {
    draw();
  }, [draw]);

  const seekFromClientX = useCallback(
    (clientX: number) => {
      const el = wrapRef.current;
      if (!el || !onSeek || safeDuration <= 0) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return;
      onSeek(clamp01((clientX - rect.left) / rect.width) * safeDuration);
    },
    [onSeek, safeDuration],
  );

  const ratioFromClientX = (clientX: number): number | null => {
    const el = wrapRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 ? clamp01((clientX - rect.left) / rect.width) : null;
  };

  return (
    <section className={className} aria-label={title}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[15px] font-bold text-gray-900 dark:text-gray-100">{title}</h2>
        <span className="rounded-md bg-gray-100 px-2 py-0.5 text-[12px] font-semibold tabular-nums text-gray-700 dark:bg-[#181A1F] dark:text-gray-300">
          {formatTime(currentTime)} / {formatTime(safeDuration)}
        </span>
      </div>

      <div
        ref={wrapRef}
        role={onSeek ? 'slider' : undefined}
        aria-label={onSeek ? 'Seek' : undefined}
        aria-valuemin={onSeek ? 0 : undefined}
        aria-valuemax={onSeek ? Math.round(safeDuration) : undefined}
        aria-valuenow={onSeek ? Math.round(clamp01(playRatio) * safeDuration) : undefined}
        aria-valuetext={onSeek ? `${formatTime(currentTime)} of ${formatTime(safeDuration)}` : undefined}
        tabIndex={onSeek ? 0 : undefined}
        className={`relative mt-2 overflow-hidden rounded-xl border border-gray-200 bg-white outline-none focus-visible:ring-2 focus-visible:ring-[#FF8A50] dark:border-[#26282E] dark:bg-[#14161A] ${
          onSeek ? 'cursor-pointer touch-none' : ''
        }`}
        style={{ height }}
        onPointerDown={(e) => {
          if (!onSeek) return;
          draggingRef.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          seekFromClientX(e.clientX);
        }}
        onPointerMove={(e) => {
          setHoverRatio(ratioFromClientX(e.clientX));
          if (draggingRef.current) seekFromClientX(e.clientX);
        }}
        onPointerUp={() => {
          draggingRef.current = false;
        }}
        onPointerCancel={() => {
          draggingRef.current = false;
        }}
        onPointerLeave={() => setHoverRatio(null)}
        onKeyDown={(e) => {
          if (!onSeek || safeDuration <= 0) return;
          const stepSec = e.shiftKey ? 5 : 1;
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            onSeek(Math.min(safeDuration, currentTime + stepSec));
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            onSeek(Math.max(0, currentTime - stepSec));
          } else if (e.key === 'Home') {
            e.preventDefault();
            onSeek(0);
          } else if (e.key === 'End') {
            e.preventDefault();
            onSeek(safeDuration);
          }
        }}
      >
        <canvas ref={canvasRef} className="block h-full w-full" aria-hidden="true" />
        {!hasPeaks && (
          <p className="pointer-events-none absolute inset-0 flex items-center justify-center px-3 text-center text-[12px] text-gray-500 dark:text-gray-400">
            No audio peaks yet — load a clip to see its waveform.
          </p>
        )}
        {hoverRatio !== null && onSeek && safeDuration > 0 && (
          <span
            className="pointer-events-none absolute top-1 -translate-x-1/2 rounded bg-black/75 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-white"
            style={{ left: `${Math.min(94, Math.max(6, hoverRatio * 100))}%` }}
          >
            {formatTime(hoverRatio * safeDuration)}
          </span>
        )}
      </div>
      {onSeek && (
        <p className="mt-1 text-[11px] leading-snug text-gray-500 dark:text-gray-400">
          Click or drag on the waveform to seek. Arrow keys move 1s (Shift: 5s).
        </p>
      )}
    </section>
  );
}
