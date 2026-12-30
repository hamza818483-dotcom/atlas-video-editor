import { useCallback, useEffect, useMemo, useRef, useState } from "react";

/**
 * SceneDetection — Premiere-style Scene Edit Detection.
 *
 * Upload a video, then scan it by seeking through the file and drawing
 * downscaled frames to a canvas. Each frame is compared with the previous
 * sampled frame (mean absolute per-channel difference, normalised to
 * 0–100). Samples whose score clears the threshold are reported as scene
 * cuts. The threshold slider re-filters the already-collected samples
 * live, so it can be tuned without rescanning.
 *
 * "Add marker" / "Add all markers" report each cut through onAdd as a
 * human-readable string, e.g. "Scene cut @ 00:01:23.40".
 */

type Sample = {
  time: number; // seconds
  score: number; // 0–100 frame-difference score vs previous sample
  thumb: string; // small JPEG data URL of the frame
};

type Props = {
  onAdd?: (t: string) => void;
};

const SAMPLE_WIDTH = 160;
const SAMPLE_HEIGHT = 90;
const MIN_CUT_GAP = 1.0; // seconds — suppress duplicate cuts closer than this
const MAX_SAMPLES = 1200; // cap scan length; interval grows for long videos

function formatTimecode(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) seconds = 0;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const cs = Math.floor((seconds % 1) * 100);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)}.${pad(cs)}`;
}

/** Mean absolute difference between two RGBA buffers, normalised to 0–100. */
function frameDiffScore(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  let total = 0;
  const pixels = Math.min(a.length, b.length) / 4;
  for (let i = 0; i < pixels * 4; i += 4) {
    total +=
      Math.abs(a[i] - b[i]) +
      Math.abs(a[i + 1] - b[i + 1]) +
      Math.abs(a[i + 2] - b[i + 2]);
  }
  return (total / (pixels * 3 * 255)) * 100;
}

/** Seek a video element and resolve once the frame is ready to draw. */
function seekTo(video: HTMLVideoElement, time: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const onSeeked = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("Video seek failed"));
    };
    const cleanup = () => {
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onError);
    };
    video.addEventListener("seeked", onSeeked);
    video.addEventListener("error", onError);
    video.currentTime = time;
  });
}

export default function SceneDetection({ onAdd }: Props) {
  const [fileName, setFileName] = useState<string>("");
  const [videoUrl, setVideoUrl] = useState<string>("");
  const [duration, setDuration] = useState<number>(0);
  const [threshold, setThreshold] = useState<number>(18);
  const [samples, setSamples] = useState<Sample[]>([]);
  const [scanning, setScanning] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0); // 0–100
  const [status, setStatus] = useState<string>(
    "Upload a video to detect scene cuts."
  );
  const [added, setAdded] = useState<Set<number>>(new Set());

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cancelRef = useRef<boolean>(false);
  const urlRef = useRef<string>("");

  // Revoke the object URL on unmount.
  useEffect(() => {
    return () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    };
  }, []);

  const cuts = useMemo<Sample[]>(() => {
    const result: Sample[] = [];
    for (const sample of samples) {
      if (sample.score < threshold) continue;
      const last = result[result.length - 1];
      if (last && sample.time - last.time < MIN_CUT_GAP) {
        // Keep the stronger of two cuts that are too close together.
        if (sample.score > last.score) result[result.length - 1] = sample;
        continue;
      }
      result.push(sample);
    }
    return result;
  }, [samples, threshold]);

  const handleFile = useCallback((file: File | undefined) => {
    if (!file) return;
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    const url = URL.createObjectURL(file);
    urlRef.current = url;
    cancelRef.current = true;
    setScanning(false);
    setFileName(file.name);
    setVideoUrl(url);
    setDuration(0);
    setSamples([]);
    setAdded(new Set());
    setProgress(0);
    setStatus("Video loaded. Run detection to scan for scene cuts.");
  }, []);

  const runDetection = useCallback(async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !videoUrl) return;
    if (!Number.isFinite(video.duration) || video.duration <= 0) {
      setStatus("Video metadata is not ready yet. Try again in a moment.");
      return;
    }

    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) {
      setStatus("Canvas 2D context unavailable in this browser.");
      return;
    }

    const total = video.duration;
    // Sample roughly twice a second, stretching the interval so very
    // long videos still finish in a bounded number of seeks.
    const interval = Math.max(0.5, total / MAX_SAMPLES);
    const steps = Math.max(1, Math.floor(total / interval));

    cancelRef.current = false;
    setScanning(true);
    setSamples([]);
    setAdded(new Set());
    setProgress(0);
    setStatus(`Scanning ${steps} frames (every ${interval.toFixed(2)}s)…`);

    const wasPaused = video.paused;
    video.pause();

    const collected: Sample[] = [];
    let prevData: Uint8ClampedArray | null = null;

    try {
      for (let i = 0; i <= steps; i++) {
        if (cancelRef.current) {
          setStatus("Scan cancelled.");
          break;
        }
        const time = Math.min(i * interval, Math.max(0, total - 0.05));
        await seekTo(video, time);

        ctx.drawImage(video, 0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT);
        const imageData = ctx.getImageData(0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT);
        const score = prevData
          ? frameDiffScore(prevData, imageData.data)
          : 0;
        prevData = imageData.data;

        collected.push({
          time,
          score,
          thumb: canvas.toDataURL("image/jpeg", 0.6),
        });
        setProgress(Math.round(((i + 1) / (steps + 1)) * 100));
        // Publish incrementally so cuts appear while scanning.
        if (i % 10 === 0 || i === steps) setSamples([...collected]);
      }

      setSamples(collected);
      if (!cancelRef.current) {
        setStatus(
          `Scan complete: ${collected.length} frames sampled over ${formatTimecode(
            total
          )}. Adjust the threshold to refine the cut list.`
        );
      }
    } catch (err) {
      setSamples(collected);
      setStatus(
        `Scan stopped: ${err instanceof Error ? err.message : "unknown error"}. ` +
          `${collected.length} frames were sampled before the error.`
      );
    } finally {
      setScanning(false);
      if (!wasPaused) void video.play().catch(() => undefined);
    }
  }, [videoUrl]);

  const cancelScan = useCallback(() => {
    cancelRef.current = true;
  }, []);

  const addMarker = useCallback(
    (cut: Sample) => {
      onAdd?.(`Scene cut @ ${formatTimecode(cut.time)}`);
      setAdded((prev) => new Set(prev).add(cut.time));
    },
    [onAdd]
  );

  const addAllMarkers = useCallback(() => {
    for (const cut of cuts) {
      onAdd?.(`Scene cut @ ${formatTimecode(cut.time)}`);
    }
    setAdded(new Set(cuts.map((c) => c.time)));
  }, [cuts, onAdd]);

  const jumpTo = useCallback((time: number) => {
    const video = videoRef.current;
    if (video) video.currentTime = time;
  }, []);

  return (
    <div className="w-full rounded-xl border border-zinc-800 bg-zinc-950 p-4 text-zinc-100">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold tracking-wide">
          Scene Edit Detection
        </h3>
        <span className="text-xs text-zinc-400">
          {samples.length > 0
            ? `${cuts.length} cut${cuts.length === 1 ? "" : "s"} detected`
            : "No scan yet"}
        </span>
      </div>

      {/* Upload */}
      <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-dashed border-zinc-700 bg-zinc-900 px-3 py-2.5 text-sm hover:border-[#FF8A50]">
        <span className="truncate text-zinc-300">
          {fileName || "Choose a video file…"}
        </span>
        <span className="shrink-0 rounded-md bg-[#FF8A50] px-2.5 py-1 text-xs font-semibold text-zinc-950">
          Upload
        </span>
        <input
          type="file"
          accept="video/*"
          className="hidden"
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
      </label>

      {/* Preview + hidden sampling canvas */}
      {videoUrl && (
        <video
          ref={videoRef}
          src={videoUrl}
          controls
          preload="metadata"
          className="mt-3 aspect-video w-full rounded-lg bg-black"
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        />
      )}
      <canvas
        ref={canvasRef}
        width={SAMPLE_WIDTH}
        height={SAMPLE_HEIGHT}
        className="hidden"
      />

      {/* Controls */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={runDetection}
          disabled={!videoUrl || scanning}
          className="rounded-md bg-[#FF8A50] px-3 py-1.5 text-sm font-semibold text-zinc-950 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {scanning ? "Scanning…" : "Detect Scenes"}
        </button>
        {scanning && (
          <button
            type="button"
            onClick={cancelScan}
            className="rounded-md border border-zinc-700 px-3 py-1.5 text-sm text-zinc-200 hover:border-[#FF8A50]"
          >
            Cancel
          </button>
        )}
        <button
          type="button"
          onClick={addAllMarkers}
          disabled={cuts.length === 0}
          className="rounded-md border border-zinc-700 px-3 py-1.5 text-sm text-zinc-200 hover:border-[#FF8A50] disabled:cursor-not-allowed disabled:opacity-40"
        >
          Add All Markers ({cuts.length})
        </button>
        {duration > 0 && (
          <span className="ml-auto text-xs text-zinc-400">
            Duration {formatTimecode(duration)}
          </span>
        )}
      </div>

      {/* Progress */}
      {scanning && (
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
          <div
            className="h-full bg-[#FF8A50] transition-[width] duration-150"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}

      {/* Threshold */}
      <div className="mt-4">
        <div className="mb-1 flex items-center justify-between text-xs text-zinc-400">
          <label htmlFor="scene-threshold">Sensitivity threshold</label>
          <span className="font-mono text-zinc-200">{threshold}</span>
        </div>
        <input
          id="scene-threshold"
          type="range"
          min={1}
          max={60}
          step={1}
          value={threshold}
          onChange={(e) => setThreshold(Number(e.target.value))}
          className="w-full accent-[#FF8A50]"
        />
        <div className="flex justify-between text-[11px] text-zinc-500">
          <span>More cuts (low)</span>
          <span>Fewer cuts (high)</span>
        </div>
      </div>

      <p className="mt-3 text-xs leading-relaxed text-zinc-400">{status}</p>

      {/* Detected cuts */}
      {cuts.length > 0 && (
        <ul className="mt-3 max-h-72 space-y-1.5 overflow-y-auto pr-1">
          {cuts.map((cut, index) => (
            <li
              key={`${cut.time}-${index}`}
              className="flex items-center gap-3 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-2"
            >
              <img loading="lazy" decoding="async"
                src={cut.thumb}
                alt={`Frame at ${formatTimecode(cut.time)}`}
                className="h-9 w-16 shrink-0 rounded object-cover"
              />
              <button
                type="button"
                onClick={() => jumpTo(cut.time)}
                title="Jump preview to this cut"
                className="font-mono text-sm text-zinc-100 hover:text-[#FF8A50]"
              >
                {formatTimecode(cut.time)}
              </button>
              <span className="text-xs text-zinc-400">
                score {cut.score.toFixed(1)}
              </span>
              <span className="ml-auto flex items-center gap-2">
                {added.has(cut.time) && (
                  <span className="text-xs font-medium text-[#FF8A50]">
                    Marker added
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => addMarker(cut)}
                  className="rounded-md border border-zinc-700 px-2.5 py-1 text-xs text-zinc-200 hover:border-[#FF8A50] hover:text-[#FF8A50]"
                >
                  Add Marker
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}

      {samples.length > 0 && cuts.length === 0 && !scanning && (
        <p className="mt-3 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-400">
          No cuts above threshold {threshold}. Lower the threshold to reveal
          subtler scene changes.
        </p>
      )}
    </div>
  );
}
