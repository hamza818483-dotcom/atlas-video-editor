import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';

export interface ProxyWorkflowProps {
  onAdd?: (t: string) => void;
}

type PresetId = '540p' | '720p';
type EditMode = 'proxy' | 'original';
type ItemStatus = 'reading' | 'ready' | 'queued' | 'error';

interface ProxyPreset {
  id: PresetId;
  label: string;
  targetHeight: number;
  videoMbps: number;
  audioKbps: number;
  note: string;
}

interface QueueItem {
  id: string;
  name: string;
  url: string;
  size: number;
  type: string;
  duration: number | null;
  width: number | null;
  height: number | null;
  status: ItemStatus;
  error?: string;
}

const PRESETS: Record<PresetId, ProxyPreset> = {
  '540p': {
    id: '540p',
    label: '540p proxy',
    targetHeight: 540,
    videoMbps: 1.2,
    audioKbps: 128,
    note: 'Lightest editing. Best for 4K / heavy timelines.',
  },
  '720p': {
    id: '720p',
    label: '720p proxy',
    targetHeight: 720,
    videoMbps: 2.5,
    audioKbps: 160,
    note: 'Sharper preview. Best for HD sources and detail checks.',
  },
};

let seq = 0;

function formatSize(bytes: number): string {
  if (!Number.isFinite(bytes)) return 'Unknown';
  const sign = bytes < 0 ? '-' : '';
  const abs = Math.abs(bytes);
  if (abs < 1024) return `${sign}${abs.toFixed(0)} B`;
  if (abs < 1024 * 1024) return `${sign}${(abs / 1024).toFixed(1)} KB`;
  if (abs < 1024 * 1024 * 1024) return `${sign}${(abs / (1024 * 1024)).toFixed(1)} MB`;
  return `${sign}${(abs / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return 'Unknown';
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

function even(n: number): number {
  return Math.max(2, Math.round(n / 2) * 2);
}

/** Target proxy dimensions: scale down to the preset height, never upscale. */
function proxyDimensions(item: QueueItem, preset: ProxyPreset): { w: number; h: number } | null {
  if (!item.width || !item.height) return null;
  const scale = Math.min(1, preset.targetHeight / item.height);
  return { w: even(item.width * scale), h: even(item.height * scale) };
}

/**
 * Estimated proxy size in bytes from bitrate x duration.
 * This is an estimate only: a real encoder's output varies with content,
 * frame rate, rate-control mode and container overhead.
 */
function estimateProxyBytes(
  item: QueueItem,
  videoMbps: number,
  audioKbps: number,
): number | null {
  if (item.duration === null || !Number.isFinite(item.duration) || item.duration <= 0) {
    return null;
  }
  const totalBitsPerSecond = videoMbps * 1_000_000 + audioKbps * 1_000;
  return (totalBitsPerSecond * item.duration) / 8;
}

function readMetadata(url: string): Promise<{ duration: number | null; width: number | null; height: number | null }> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error('Metadata read timed out'));
    }, 15000);
    const cleanup = () => {
      window.clearTimeout(timer);
      video.removeAttribute('src');
      video.load();
    };
    video.onloadedmetadata = () => {
      const duration =
        Number.isFinite(video.duration) && video.duration > 0 ? video.duration : null;
      const width = video.videoWidth > 0 ? video.videoWidth : null;
      const height = video.videoHeight > 0 ? video.videoHeight : null;
      cleanup();
      resolve({ duration, width, height });
    };
    video.onerror = () => {
      cleanup();
      reject(new Error('Browser could not read this video'));
    };
    video.src = url;
  });
}

export default function ProxyWorkflow({ onAdd }: ProxyWorkflowProps) {
  const [items, setItems] = useState<QueueItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [presetId, setPresetId] = useState<PresetId>('540p');
  const [videoMbps, setVideoMbps] = useState<number>(PRESETS['540p'].videoMbps);
  const [mode, setMode] = useState<EditMode>('proxy');
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const itemsRef = useRef<QueueItem[]>([]);
  itemsRef.current = items;

  const preset = PRESETS[presetId];

  // Revoke object URLs when the panel unmounts.
  useEffect(
    () => () => {
      itemsRef.current.forEach((item) => URL.revokeObjectURL(item.url));
    },
    [],
  );

  const selected = items.find((item) => item.id === selectedId) ?? items[0] ?? null;

  const totals = useMemo(() => {
    let original = 0;
    let estimated = 0;
    let counted = 0;
    for (const item of items) {
      const est = estimateProxyBytes(item, videoMbps, preset.audioKbps);
      if (est === null) continue;
      original += item.size;
      estimated += est;
      counted += 1;
    }
    const saving = original - estimated;
    const savingPct = original > 0 ? (saving / original) * 100 : 0;
    return { original, estimated, saving, savingPct, counted };
  }, [items, videoMbps, preset.audioKbps]);

  const queuedCount = items.filter((item) => item.status === 'queued').length;

  const choosePreset = (id: PresetId) => {
    setPresetId(id);
    setVideoMbps(PRESETS[id].videoMbps);
  };

  const addFiles = (files: FileList | File[]) => {
    const videos = Array.from(files).filter(
      (file) => file.type.startsWith('video/') || /\.(mp4|mov|mkv|webm|m4v|avi)$/i.test(file.name),
    );
    if (videos.length === 0) {
      setNotice('No video files found in that selection.');
      return;
    }
    setNotice('');
    const created: QueueItem[] = videos.map((file) => ({
      id: `proxy-${++seq}`,
      name: file.name,
      url: URL.createObjectURL(file),
      size: file.size,
      type: file.type || 'video',
      duration: null,
      width: null,
      height: null,
      status: 'reading',
    }));
    setItems((prev) => [...prev, ...created]);
    setSelectedId((prev) => prev ?? created[0].id);

    created.forEach((item) => {
      readMetadata(item.url)
        .then((meta) => {
          setItems((prev) =>
            prev.map((entry) =>
              entry.id === item.id ? { ...entry, ...meta, status: 'ready' as ItemStatus } : entry,
            ),
          );
        })
        .catch((err: unknown) => {
          setItems((prev) =>
            prev.map((entry) =>
              entry.id === item.id
                ? {
                    ...entry,
                    status: 'error' as ItemStatus,
                    error: err instanceof Error ? err.message : 'Metadata read failed',
                  }
                : entry,
            ),
          );
        });
    });
  };

  const onInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) addFiles(event.target.files);
    event.target.value = '';
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    addFiles(event.dataTransfer.files);
  };

  const removeItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((item) => item.id !== id);
    });
    setSelectedId((prev) => (prev === id ? null : prev));
  };

  const clearAll = () => {
    items.forEach((item) => URL.revokeObjectURL(item.url));
    setItems([]);
    setSelectedId(null);
    setNotice('');
  };

  const describeJob = (item: QueueItem): string => {
    const dims = proxyDimensions(item, preset);
    const est = estimateProxyBytes(item, videoMbps, preset.audioKbps);
    const dimsText = dims ? `${dims.w}x${dims.h}` : preset.label;
    const estText = est !== null ? `, est. ${formatSize(est)} (estimate only)` : '';
    return `Proxy job queued: ${item.name} -> ${dimsText} at ${videoMbps.toFixed(1)} Mbps video + ${preset.audioKbps} kbps audio${estText}`;
  };

  const queueItem = (item: QueueItem) => {
    if (item.status !== 'ready') return;
    setItems((prev) =>
      prev.map((entry) => (entry.id === item.id ? { ...entry, status: 'queued' as ItemStatus } : entry)),
    );
    onAdd?.(describeJob(item));
  };

  const queueAll = () => {
    const ready = items.filter((item) => item.status === 'ready');
    if (ready.length === 0) return;
    setItems((prev) =>
      prev.map((entry) =>
        entry.status === 'ready' ? { ...entry, status: 'queued' as ItemStatus } : entry,
      ),
    );
    ready.forEach((item) => onAdd?.(describeJob(item)));
  };

  const unqueueAll = () => {
    setItems((prev) =>
      prev.map((entry) =>
        entry.status === 'queued' ? { ...entry, status: 'ready' as ItemStatus } : entry,
      ),
    );
  };

  const selectedDims = selected ? proxyDimensions(selected, preset) : null;
  const selectedEst = selected
    ? estimateProxyBytes(selected, videoMbps, preset.audioKbps)
    : null;
  const selectedSaving = selected && selectedEst !== null ? selected.size - selectedEst : null;
  const selectedOriginalMbps =
    selected && selected.duration && selected.duration > 0
      ? (selected.size * 8) / selected.duration / 1_000_000
      : null;

  const statusStyle: Record<ItemStatus, string> = {
    reading: 'bg-zinc-800 text-zinc-300',
    ready: 'bg-sky-950 text-sky-300',
    queued: 'bg-emerald-950 text-emerald-300',
    error: 'bg-red-950 text-red-300',
  };
  const statusLabel: Record<ItemStatus, string> = {
    reading: 'Reading metadata',
    ready: 'Ready',
    queued: 'Queued',
    error: 'Error',
  };

  return (
    <section className="flex flex-col gap-4 bg-zinc-950 p-4 text-zinc-100">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">Proxy workflow</h2>
          <p className="mt-1 max-w-xl text-sm text-zinc-400">
            Plan lower-resolution proxies for smooth editing, then switch back to the
            originals for export.
          </p>
        </div>

        {/* Proxy / original toggle */}
        <div
          className="flex rounded-lg border border-zinc-800 bg-zinc-900 p-1"
          role="group"
          aria-label="Editing source"
        >
          {(['proxy', 'original'] as EditMode[]).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={mode === value}
              onClick={() => setMode(value)}
              className={`rounded-md px-3 py-1.5 text-sm font-medium capitalize transition-colors ${
                mode === value
                  ? 'bg-zinc-100 text-zinc-950'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {value}
            </button>
          ))}
        </div>
      </header>

      <p className="rounded-lg border border-amber-900/60 bg-amber-950/40 px-3 py-2 text-xs leading-relaxed text-amber-200">
        Estimate only: proxy sizes below are calculated from bitrate x duration. The real
        file size depends on the encoder, picture content, frame rate and container, so
        treat every number here as a planning estimate, not a guarantee. Nothing is
        uploaded or transcoded in this panel; metadata is read locally in your browser,
        and queued jobs are a plan for your encoder.
      </p>

      {/* Upload */}
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`rounded-xl border border-dashed px-4 py-6 text-center transition-colors ${
          dragging ? 'border-zinc-400 bg-zinc-900' : 'border-zinc-800 bg-zinc-900/50'
        }`}
      >
        <p className="text-sm text-zinc-300">Drop video files here to read their metadata</p>
        <p className="mt-1 text-xs text-zinc-500">
          Duration, resolution and file size are read on this device only.
        </p>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="mt-3 rounded-lg bg-zinc-100 px-4 py-2 text-sm font-medium text-zinc-950 hover:bg-white"
        >
          Choose videos
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="video/*,.mkv,.mov,.m4v,.avi"
          multiple
          className="hidden"
          onChange={onInputChange}
        />
        {notice && <p className="mt-3 text-sm text-red-300">{notice}</p>}
      </div>

      {/* Preset + bitrate */}
      <div className="grid gap-3 sm:grid-cols-2">
        {(Object.values(PRESETS) as ProxyPreset[]).map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={presetId === option.id}
            onClick={() => choosePreset(option.id)}
            className={`rounded-xl border p-3 text-left transition-colors ${
              presetId === option.id
                ? 'border-zinc-300 bg-zinc-900'
                : 'border-zinc-800 bg-zinc-900/50 hover:border-zinc-700'
            }`}
          >
            <span className="flex items-baseline justify-between gap-2">
              <span className="text-sm font-semibold">{option.label}</span>
              <span className="text-xs text-zinc-400">
                {option.videoMbps.toFixed(1)} Mbps + {option.audioKbps} kbps audio
              </span>
            </span>
            <span className="mt-1 block text-xs text-zinc-500">{option.note}</span>
          </button>
        ))}
      </div>

      <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3">
        <label htmlFor="proxy-bitrate" className="flex items-baseline justify-between gap-2">
          <span className="text-sm font-medium">Video bitrate</span>
          <span className="text-sm tabular-nums text-zinc-300">
            {videoMbps.toFixed(1)} Mbps
            <span className="text-zinc-500"> + {preset.audioKbps} kbps audio</span>
          </span>
        </label>
        <input
          id="proxy-bitrate"
          type="range"
          min={0.4}
          max={8}
          step={0.1}
          value={videoMbps}
          onChange={(event) => setVideoMbps(Number(event.target.value))}
          className="mt-2 w-full accent-zinc-100"
        />
        <p className="mt-1 flex justify-between text-xs text-zinc-500">
          <span>0.4 Mbps (smaller, softer)</span>
          <span>8.0 Mbps (larger, sharper)</span>
        </p>
        {videoMbps !== preset.videoMbps && (
          <button
            type="button"
            onClick={() => setVideoMbps(preset.videoMbps)}
            className="mt-2 text-xs text-zinc-400 underline underline-offset-2 hover:text-zinc-100"
          >
            Reset to {preset.label} default ({preset.videoMbps.toFixed(1)} Mbps)
          </button>
        )}
      </div>

      {/* Selected preview + estimate */}
      {selected && (
        <div className="grid gap-3 lg:grid-cols-2">
          <div className="overflow-hidden rounded-xl border border-zinc-800 bg-black">
            <video
              key={selected.id}
              src={selected.url}
              controls
              preload="metadata"
              className="aspect-video w-full bg-black object-contain"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 bg-zinc-900 px-3 py-2 text-xs">
              <span className="min-w-0 truncate font-medium text-zinc-200">{selected.name}</span>
              <span
                className={`rounded-full px-2 py-0.5 font-medium ${
                  mode === 'proxy'
                    ? 'bg-emerald-950 text-emerald-300'
                    : 'bg-zinc-800 text-zinc-300'
                }`}
              >
                Editing with: {mode === 'proxy' ? preset.label : 'Original'}
              </span>
            </div>
            <p className="bg-zinc-900 px-3 pb-3 text-xs leading-relaxed text-zinc-500">
              {mode === 'proxy'
                ? 'Proxy is the planned editing source. This preview still plays the original local file until an encoder creates the proxy.'
                : 'Original is the editing and export source at full resolution.'}
            </p>
          </div>

          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3">
              <dt className="text-xs text-zinc-500">Original</dt>
              <dd className="mt-1 font-semibold tabular-nums">{formatSize(selected.size)}</dd>
              <dd className="text-xs text-zinc-500">
                {selected.width && selected.height
                  ? `${selected.width}x${selected.height}`
                  : 'Resolution unknown'}{' '}
                · {formatDuration(selected.duration)}
              </dd>
              {selectedOriginalMbps !== null && (
                <dd className="text-xs text-zinc-500">
                  Avg. {selectedOriginalMbps.toFixed(1)} Mbps incl. audio/container
                </dd>
              )}
            </div>
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3">
              <dt className="text-xs text-zinc-500">{preset.label} (estimate)</dt>
              <dd className="mt-1 font-semibold tabular-nums">
                {selectedEst !== null ? formatSize(selectedEst) : 'Needs duration'}
              </dd>
              <dd className="text-xs text-zinc-500">
                {selectedDims
                  ? `${selectedDims.w}x${selectedDims.h}`
                  : 'Resolution unknown'}{' '}
                · {videoMbps.toFixed(1)} Mbps + {preset.audioKbps} kbps
              </dd>
            </div>
            <div className="col-span-2 rounded-xl border border-zinc-800 bg-zinc-900/50 p-3">
              <dt className="text-xs text-zinc-500">Estimated saving</dt>
              {selectedSaving !== null ? (
                <>
                  <dd
                    className={`mt-1 text-lg font-semibold tabular-nums ${
                      selectedSaving > 0 ? 'text-emerald-300' : 'text-amber-300'
                    }`}
                  >
                    {selectedSaving > 0
                      ? `${formatSize(selectedSaving)} smaller (${((selectedSaving / selected.size) * 100).toFixed(1)}%)`
                      : `${formatSize(-selectedSaving)} larger than the original`}
                  </dd>
                  <dd className="text-xs text-zinc-500">
                    {selectedSaving > 0
                      ? 'Estimate from bitrate x duration; actual saving will vary by encoder and content.'
                      : 'At this bitrate the proxy would not save space. Lower the bitrate or skip this file.'}
                  </dd>
                </>
              ) : (
                <dd className="mt-1 text-sm text-zinc-400">
                  Duration could not be read, so no size estimate is shown for this file.
                </dd>
              )}
              {selected.height !== null && selected.height <= preset.targetHeight && (
                <dd className="mt-1 text-xs text-amber-300">
                  Source is already at or below {preset.targetHeight}p, so the proxy keeps
                  the original resolution and only the bitrate changes.
                </dd>
              )}
            </div>
          </dl>
        </div>
      )}

      {/* Queue */}
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/50">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 px-3 py-2">
          <h3 className="text-sm font-semibold">
            Proxy queue{' '}
            <span className="font-normal text-zinc-500">
              ({items.length} file{items.length === 1 ? '' : 's'}, {queuedCount} queued)
            </span>
          </h3>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={queueAll}
              disabled={!items.some((item) => item.status === 'ready')}
              className="rounded-md bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-950 hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              Queue all ready
            </button>
            <button
              type="button"
              onClick={unqueueAll}
              disabled={queuedCount === 0}
              className="rounded-md border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Unqueue all
            </button>
            <button
              type="button"
              onClick={clearAll}
              disabled={items.length === 0}
              className="rounded-md border border-zinc-700 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Clear
            </button>
          </div>
        </div>

        {items.length === 0 ? (
          <p className="px-3 py-6 text-center text-sm text-zinc-500">
            No videos yet. Add files above to build the proxy queue.
          </p>
        ) : (
          <ul className="divide-y divide-zinc-800">
            {items.map((item) => {
              const dims = proxyDimensions(item, preset);
              const est = estimateProxyBytes(item, videoMbps, preset.audioKbps);
              const saving = est !== null ? item.size - est : null;
              const isSelected = selected?.id === item.id;
              return (
                <li
                  key={item.id}
                  className={`flex flex-wrap items-center gap-3 px-3 py-2.5 ${
                    isSelected ? 'bg-zinc-900' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedId(item.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <span className="block truncate text-sm font-medium text-zinc-100">
                      {item.name}
                    </span>
                    <span className="block text-xs tabular-nums text-zinc-500">
                      {item.width && item.height
                        ? `${item.width}x${item.height}`
                        : 'Resolution unknown'}{' '}
                      · {formatDuration(item.duration)} · {formatSize(item.size)}
                      {dims && est !== null && (
                        <>
                          {' '}
                          -&gt; {dims.w}x{dims.h} · est. {formatSize(est)}
                          {saving !== null && (
                            <span className={saving > 0 ? ' text-emerald-400' : ' text-amber-400'}>
                              {' '}
                              ({saving > 0 ? '-' : '+'}
                              {formatSize(Math.abs(saving))})
                            </span>
                          )}
                        </>
                      )}
                      {item.status === 'error' && item.error && (
                        <span className="text-red-300"> · {item.error}</span>
                      )}
                    </span>
                  </button>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusStyle[item.status]}`}
                  >
                    {statusLabel[item.status]}
                  </span>
                  <button
                    type="button"
                    onClick={() => queueItem(item)}
                    disabled={item.status !== 'ready'}
                    className="rounded-md border border-zinc-700 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:border-zinc-500 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Queue
                  </button>
                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
                    aria-label={`Remove ${item.name}`}
                    className="rounded-md border border-zinc-800 px-2.5 py-1 text-xs text-zinc-400 hover:border-zinc-600 hover:text-zinc-100"
                  >
                    Remove
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {totals.counted > 0 && (
          <div className="flex flex-wrap gap-x-5 gap-y-1 border-t border-zinc-800 px-3 py-2.5 text-xs tabular-nums text-zinc-400">
            <span>
              Originals: <span className="font-medium text-zinc-200">{formatSize(totals.original)}</span>
            </span>
            <span>
              Estimated proxies: <span className="font-medium text-zinc-200">{formatSize(totals.estimated)}</span>
            </span>
            <span>
              Estimated saving:{' '}
              <span className={`font-medium ${totals.saving > 0 ? 'text-emerald-300' : 'text-amber-300'}`}>
                {totals.saving > 0
                  ? `${formatSize(totals.saving)} (${totals.savingPct.toFixed(1)}%)`
                  : `none (${formatSize(-totals.saving)} larger)`}
              </span>
            </span>
            <span className="text-zinc-600">
              Based on {totals.counted} file{totals.counted === 1 ? '' : 's'} with readable duration. Estimate only.
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
