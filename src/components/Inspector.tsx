import { useEffect, useState } from 'react';
import type { Clip } from '../types';

export interface InspectorProps {
  selected: Clip | null;
  onDelete: () => void;
  onDuplicate: () => void;
}

function formatSeconds(value: number): string {
  return `${value.toFixed(2)}s`;
}

export default function Inspector({ selected, onDelete, onDuplicate }: InspectorProps) {
  const [opacity, setOpacity] = useState<number>(100);
  const [scale, setScale] = useState<number>(100);

  useEffect(() => {
    setOpacity(100);
    setScale(100);
  }, [selected?.id]);

  if (!selected) {
    return (
      <aside className="flex h-full w-full flex-col bg-zinc-950 text-zinc-100">
        <div className="border-b border-zinc-800 px-4 py-3">
          <h2 className="text-sm font-semibold tracking-wide">Inspector</h2>
          <p className="mt-0.5 text-xs text-zinc-500">Clip properties</p>
        </div>
        <div className="flex flex-1 items-center justify-center px-6 py-10 text-center">
          <div>
            <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full border border-zinc-800 bg-zinc-900 text-zinc-500">
              <svg
                aria-hidden="true"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 6v6l4 2m6-2a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z"
                />
              </svg>
            </div>
            <p className="text-sm font-medium text-zinc-300">No clip selected</p>
            <p className="mt-1 text-xs leading-5 text-zinc-500">
              Select a clip on the timeline to view and adjust its properties.
            </p>
          </div>
        </div>
      </aside>
    );
  }

  const end = selected.start + selected.duration;

  return (
    <aside className="flex h-full w-full flex-col overflow-y-auto bg-zinc-950 text-zinc-100">
      <div className="border-b border-zinc-800 px-4 py-3">
        <h2 className="text-sm font-semibold tracking-wide">Inspector</h2>
        <p className="mt-0.5 text-xs capitalize text-zinc-500">{selected.track} clip</p>
      </div>

      <div className="space-y-5 px-4 py-4">
        <section>
          <div className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="mt-1 h-4 w-4 shrink-0 rounded border border-white/20"
              style={{ backgroundColor: selected.color }}
            />
            <div className="min-w-0 flex-1">
              <h3 className="truncate text-sm font-semibold text-zinc-50" title={selected.title}>
                {selected.title}
              </h3>
              <p className="mt-0.5 truncate text-xs text-zinc-500" title={selected.id}>
                ID: {selected.id}
              </p>
            </div>
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2">
              <dt className="text-zinc-500">Track</dt>
              <dd className="mt-0.5 font-medium capitalize text-zinc-100">{selected.track}</dd>
            </div>
            <div className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2">
              <dt className="text-zinc-500">Color</dt>
              <dd className="mt-0.5 truncate font-medium text-zinc-100" title={selected.color}>
                {selected.color}
              </dd>
            </div>
            <div className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2">
              <dt className="text-zinc-500">Start</dt>
              <dd className="mt-0.5 font-medium tabular-nums text-zinc-100">
                {formatSeconds(selected.start)}
              </dd>
            </div>
            <div className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2">
              <dt className="text-zinc-500">Duration</dt>
              <dd className="mt-0.5 font-medium tabular-nums text-zinc-100">
                {formatSeconds(selected.duration)}
              </dd>
            </div>
            <div className="col-span-2 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2">
              <dt className="text-zinc-500">End</dt>
              <dd className="mt-0.5 font-medium tabular-nums text-zinc-100">
                {formatSeconds(end)}
              </dd>
            </div>
          </dl>

          {(selected.src || selected.text || selected.hero) && (
            <dl className="mt-3 space-y-2 text-xs">
              {selected.src && (
                <div>
                  <dt className="text-zinc-500">Source</dt>
                  <dd className="mt-0.5 break-all text-zinc-300">{selected.src}</dd>
                </div>
              )}
              {selected.text && (
                <div>
                  <dt className="text-zinc-500">Text</dt>
                  <dd className="mt-0.5 whitespace-pre-wrap break-words text-zinc-300">
                    {selected.text}
                  </dd>
                </div>
              )}
              {selected.hero && (
                <div>
                  <dt className="text-zinc-500">Hero</dt>
                  <dd className="mt-0.5 whitespace-pre-wrap break-words text-zinc-300">
                    {selected.hero}
                  </dd>
                </div>
              )}
            </dl>
          )}
        </section>

        <section className="space-y-4 border-t border-zinc-800 pt-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Transform
          </h3>

          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <label htmlFor="inspector-opacity" className="font-medium text-zinc-300">
                Opacity
              </label>
              <span className="tabular-nums text-zinc-500">{opacity}%</span>
            </div>
            <input
              id="inspector-opacity"
              type="range"
              min={0}
              max={100}
              step={1}
              value={opacity}
              onChange={(event) => setOpacity(Number(event.target.value))}
              className="w-full accent-violet-500"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <label htmlFor="inspector-scale" className="font-medium text-zinc-300">
                Scale
              </label>
              <span className="tabular-nums text-zinc-500">{scale}%</span>
            </div>
            <input
              id="inspector-scale"
              type="range"
              min={10}
              max={200}
              step={1}
              value={scale}
              onChange={(event) => setScale(Number(event.target.value))}
              className="w-full accent-violet-500"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              setOpacity(100);
              setScale(100);
            }}
            className="text-xs font-medium text-zinc-400 transition hover:text-zinc-100"
          >
            Reset transform
          </button>
        </section>

        <section className="grid grid-cols-2 gap-2 border-t border-zinc-800 pt-4">
          <button
            type="button"
            onClick={onDuplicate}
            className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm font-medium text-zinc-100 transition hover:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-violet-500"
          >
            Duplicate
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="rounded-lg border border-red-900 bg-red-950 px-3 py-2 text-sm font-medium text-red-200 transition hover:bg-red-900 focus:outline-none focus:ring-2 focus:ring-red-500"
          >
            Delete
          </button>
        </section>
      </div>
    </aside>
  );
}
