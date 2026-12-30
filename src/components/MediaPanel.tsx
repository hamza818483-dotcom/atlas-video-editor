import { useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';

import {makeAsset,type MediaAsset as MediaItem} from '../lib/mediaAssets';

export interface MediaPanelProps {
  items: MediaItem[];
  onImport: (items: MediaItem[]) => void;
  onAdd: (item: MediaItem) => void;
  onRemove: (item: MediaItem) => void;
  onPreview: (item: MediaItem) => void;
  onAddText: () => void;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function MediaPanel({ items,onImport,onAdd,onRemove,onPreview,onAddText }: MediaPanelProps) {
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const addFiles = async (files: FileList | File[]) => {
    const list=Array.from(files);
    setNotice('Reading media…');
    const results=await Promise.allSettled(list.map(makeAsset));
    const next=results.flatMap(r=>r.status==='fulfilled'?[r.value]:[]);
    if(next.length)onImport(next);
    const failures=results.flatMap((r,i)=>r.status==='rejected'?[list[i].name]:[]);
    setNotice(failures.length?'Could not decode: '+failures.join(', '):'');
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

  const addToTimeline = onAdd;
  const removeItem = onRemove;

  return (
    <section className="flex min-h-0 flex-col" aria-label="Media panel">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-[13px] font-bold tracking-tight text-ink-primary">
          Media
        </h2>
        <span className="rounded-sm bg-surface-raised px-2 py-0.5 text-[11px] font-medium tabular-nums text-ink-muted">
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
        className={`group cursor-pointer rounded-control border border-dashed px-3 py-4 text-center outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary/50 ${
          dragging
            ? 'border-accent bg-surface-hover'
            : 'border-border-strong bg-surface-raised hover:border-accent hover:bg-surface-hover'
        }`}
      >
        <span
          className={`mx-auto mb-2 flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
            dragging
              ? 'bg-accent text-ink-accent'
              : 'bg-gray-200/70 text-gray-500 group-hover:bg-gray-200 dark:bg-white/[0.07] dark:text-gray-400 dark:group-hover:bg-white/10'
          }`}
        >
          <svg
            className="h-[18px] w-[18px]"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M12 16V5" />
            <path d="m7 10 5-5 5 5" />
            <path d="M4 20h16" />
          </svg>
        </span>
        <p className="text-[13px] font-semibold text-ink-primary">
          {dragging ? 'Drop to upload' : 'Drop files or browse'}
        </p>
        <p className="mt-0.5 text-[11px] text-ink-muted">
          Video · Audio · Image
        </p>
      </div>

      {notice && (
        <p
          className="mt-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300"
          role="status"
        >
          {notice}
        </p>
      )}

      <div className="mt-3 min-h-0 flex-1 overflow-y-auto pr-0.5">
        {items.length === 0 ? (
          <p className="py-6 text-center text-xs text-gray-400 dark:text-gray-500">
            No media yet
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {items.map((item) => (
              <article
                key={item.id}
                className={`min-w-0 overflow-hidden rounded-control border border-border-subtle bg-surface-raised ${
                  item.kind === 'audio' ? 'col-span-2' : ''
                }`}
              >
                <div className="relative aspect-video w-full overflow-hidden bg-gray-900 dark:bg-black">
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
                    <img loading="lazy" decoding="async"
                      src={item.url}
                      alt={item.name}
                      className="h-full w-full object-cover"
                    />
                  )}
                  {item.kind === 'audio' && (
                    <div className="flex h-full w-full items-center justify-center bg-gray-100 dark:bg-white/[0.04]">
                      <svg
                        className="h-7 w-7 text-gray-400 dark:text-gray-500"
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
                  <span className="absolute bottom-1.5 left-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white">
                    {item.kind}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeItem(item)}
                    aria-label={`Remove ${item.name}`}
                    title="Remove"
                    className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white transition-colors hover:bg-red-600"
                  >
                    <svg
                      className="h-3.5 w-3.5"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      aria-hidden="true"
                    >
                      <path d="M6 6l12 12M18 6L6 18" />
                    </svg>
                  </button>
                </div>

                <div className="p-2">
                  <p
                    className="truncate text-xs font-semibold text-ink-primary"
                    title={item.name}
                  >
                    {item.name}
                  </p>
                  <p className="mt-0.5 text-[11px] tabular-nums text-ink-muted">
                    {formatSize(item.size)}
                  </p>
                  {item.kind === 'audio' && (
                    <audio
                      src={item.url}
                      controls
                      preload="metadata"
                      className="mt-2 h-8 w-full"
                    />
                  )}
                  <div className="mt-2 flex flex-wrap gap-1">
                    <button
                      type="button"
                      onClick={() => addToTimeline(item)}
                      className="btn min-w-0 flex-1 px-1 text-[11px]"
                    >
                      Add
                    </button>
                    {item.kind === 'video' && (
                      <button
                        type="button"
                        onClick={() => onPreview(item)}
                        className="btn2 min-w-0 flex-1 px-1 text-[11px]"
                      >
                        Preview
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={() => onAddText()}
        className="btn2 mt-3 flex w-full items-center justify-center gap-1.5"
      >
        <svg
          className="h-3.5 w-3.5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M12 5v14M5 12h14" />
        </svg>
        Add text clip
      </button>
    </section>
  );
}
