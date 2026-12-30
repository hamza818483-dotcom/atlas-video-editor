import { useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';

export interface MediaPanelProps {
  onVideo: (url: string, name: string) => void;
  onAdd: (t: string) => void;
}

type MediaKind = 'video' | 'audio' | 'image';

interface MediaItem {
  id: string;
  name: string;
  url: string;
  kind: MediaKind;
  size: number;
}

function kindOf(file: File): MediaKind | null {
  if (file.type.startsWith('video/')) return 'video';
  if (file.type.startsWith('audio/')) return 'audio';
  if (file.type.startsWith('image/')) return 'image';
  return null;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

let seq = 0;

export default function MediaPanel({ onVideo, onAdd }: MediaPanelProps) {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const addFiles = (files: FileList | File[]) => {
    const next: MediaItem[] = [];
    let skipped = 0;
    for (const file of Array.from(files)) {
      const kind = kindOf(file);
      if (!kind) {
        skipped += 1;
        continue;
      }
      seq += 1;
      next.push({
        id: `media-${Date.now()}-${seq}`,
        name: file.name,
        url: URL.createObjectURL(file),
        kind,
        size: file.size,
      });
    }
    if (next.length > 0) setItems((prev) => [...next, ...prev]);
    setNotice(
      skipped > 0
        ? `${skipped} file${skipped === 1 ? '' : 's'} skipped. Only video, audio and image files are supported.`
        : '',
    );
    // Load the first uploaded video into the preview straight away.
    const firstVideo = next.find((item) => item.kind === 'video');
    if (firstVideo) onVideo(firstVideo.url, firstVideo.name);
  };

  const onInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) addFiles(e.target.files);
    e.target.value = '';
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files.length > 0) addFiles(e.dataTransfer.files);
  };

  const addToTimeline = (item: MediaItem) => {
    if (item.kind === 'video') {
      onVideo(item.url, item.name);
      onAdd('video');
    } else if (item.kind === 'audio') {
      onAdd('audio');
    } else {
      onAdd('graphic');
    }
  };

  const removeItem = (item: MediaItem) => {
    URL.revokeObjectURL(item.url);
    setItems((prev) => prev.filter((i) => i.id !== item.id));
  };

  return (
    <section className="card flex min-h-0 flex-col p-4" aria-label="Media panel">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold tracking-tight text-gray-900">Media</h2>
        <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-500">
          {items.length} file{items.length === 1 ? '' : 's'}
        </span>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="video/*,audio/*,image/*"
        multiple
        className="hidden"
        onChange={onInputChange}
        aria-label="Upload video, audio or image files"
      />

      <div
        role="button"
        tabIndex={0}
        aria-label="Upload media"
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`cursor-pointer rounded-2xl border-2 border-dashed px-4 py-6 text-center transition-colors ${
          dragging
            ? 'border-green-600 bg-green-50'
            : 'border-gray-300 bg-gray-50 hover:border-gray-400 hover:bg-gray-100'
        }`}
      >
        <svg
          className="mx-auto mb-2 h-8 w-8 text-gray-400"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 16V4" />
          <path d="m6 10 6-6 6 6" />
          <path d="M4 20h16" />
        </svg>
        <p className="text-sm font-semibold text-gray-900">Upload media</p>
        <p className="mt-1 text-xs leading-relaxed text-gray-500">
          Click to browse, or drag and drop
          <br />
          Video, audio and image files
        </p>
      </div>

      {notice && (
        <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800" role="status">
          {notice}
        </p>
      )}

      <div className="mt-3 min-h-0 flex-1 space-y-2 overflow-y-auto pr-0.5">
        {items.length === 0 ? (
          <p className="px-1 py-4 text-center text-xs leading-relaxed text-gray-400">
            No media yet. Upload a video to preview it here,
            <br />
            then add it to the timeline.
          </p>
        ) : (
          items.map((item) => (
            <article
              key={item.id}
              className="flex gap-3 rounded-2xl border border-gray-200 bg-white p-2.5"
            >
              <div className="relative h-16 w-24 shrink-0 overflow-hidden rounded-xl bg-gray-900">
                {item.kind === 'video' && (
                  <video
                    src={item.url}
                    muted
                    playsInline
                    preload="metadata"
                    className="h-full w-full object-cover"
                    aria-label={`Preview of ${item.name}`}
                  />
                )}
                {item.kind === 'image' && (
                  <img
                    src={item.url}
                    alt={item.name}
                    className="h-full w-full object-cover"
                  />
                )}
                {item.kind === 'audio' && (
                  <div className="flex h-full w-full items-center justify-center bg-gray-100">
                    <svg
                      className="h-7 w-7 text-gray-500"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M9 18V5l12-2v13" />
                      <circle cx="6" cy="18" r="3" />
                      <circle cx="18" cy="16" r="3" />
                    </svg>
                  </div>
                )}
                <span className="absolute bottom-1 left-1 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                  {item.kind}
                </span>
              </div>

              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold text-gray-900" title={item.name}>
                  {item.name}
                </p>
                <p className="mt-0.5 text-[11px] text-gray-500">{formatSize(item.size)}</p>
                {item.kind === 'audio' && (
                  <audio src={item.url} controls preload="metadata" className="mt-1.5 h-8 w-full" />
                )}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => addToTimeline(item)}
                    className="rounded-lg bg-gray-900 px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-gray-700"
                  >
                    Add to timeline
                  </button>
                  {item.kind === 'video' && (
                    <button
                      type="button"
                      onClick={() => onVideo(item.url, item.name)}
                      className="rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-gray-700 transition-colors hover:bg-gray-50"
                    >
                      Preview
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => removeItem(item)}
                    aria-label={`Remove ${item.name}`}
                    className="rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-red-600 transition-colors hover:bg-red-50"
                  >
                    Remove
                  </button>
                </div>
              </div>
            </article>
          ))
        )}
      </div>

      <button
        type="button"
        onClick={() => onAdd('text')}
        className="btn2 mt-3 w-full"
      >
        Add text clip
      </button>
    </section>
  );
}
