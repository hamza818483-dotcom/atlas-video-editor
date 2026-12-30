import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

/**
 * StockPanel2 — R2 stock catalog panel.
 *
 * Data: live catalog.json from the atlas-stock R2 bucket
 * (https://pub-b4694b65380f466b92b1406ed375dc7b.r2.dev/catalog.json).
 * Shape: { bucket, public_base, count, total_bytes, note, clips: StockClip[] }.
 *
 * Apply calls onAdd(clip) with the full clip object — the parent decides
 * where it lands (playhead insert, timeline append, preview, ...).
 * Thumbnails are lazy-loaded. If the catalog cannot be fetched, a fallback
 * message with a Retry button is shown instead of an empty panel.
 */

export interface StockClip {
  id: string;
  file: string;
  title: string;
  category: string;
  url: string;
  thumb: string;
  width: number;
  height: number;
  duration_s: number;
  bytes: number;
  licence: string;
  source_page: string;
}

interface StockCatalog {
  bucket?: string;
  public_base?: string;
  count?: number;
  total_bytes?: number;
  note?: string;
  clips: StockClip[];
}

export const STOCK_CATALOG_URL =
  'https://pub-b4694b65380f466b92b1406ed375dc7b.r2.dev/catalog.json';

type LoadState =
  | { status: 'loading' }
  | { status: 'ready'; clips: StockClip[] }
  | { status: 'error'; message: string };

function isStockClip(value: unknown): value is StockClip {
  if (typeof value !== 'object' || value === null) return false;
  const clip = value as Record<string, unknown>;
  return (
    typeof clip.id === 'string' &&
    typeof clip.title === 'string' &&
    typeof clip.url === 'string' &&
    clip.url.length > 0
  );
}

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '';
  const total = Math.round(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return mins > 0 ? `${mins}:${String(secs).padStart(2, '0')}` : `${secs}s`;
}

export default function StockPanel2({
  onAdd,
  catalogUrl = STOCK_CATALOG_URL,
}: {
  onAdd: (clip: StockClip) => void;
  catalogUrl?: string;
}) {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('All');
  const [addedId, setAddedId] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const addedTimerRef = useRef<number | null>(null);

  const load = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setState({ status: 'loading' });
    try {
      const response = await fetch(catalogUrl, { signal: controller.signal });
      if (!response.ok) {
        throw new Error(`Catalog request failed (HTTP ${response.status})`);
      }
      const data = (await response.json()) as Partial<StockCatalog>;
      const clips = Array.isArray(data.clips) ? data.clips.filter(isStockClip) : [];
      if (clips.length === 0) {
        throw new Error('Catalog loaded but contained no usable clips');
      }
      setState({ status: 'ready', clips });
    } catch (error) {
      if (controller.signal.aborted) return;
      setState({
        status: 'error',
        message: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }, [catalogUrl]);

  useEffect(() => {
    void load();
    return () => {
      abortRef.current?.abort();
      if (addedTimerRef.current !== null) window.clearTimeout(addedTimerRef.current);
    };
  }, [load]);

  const clips = state.status === 'ready' ? state.clips : [];

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const clip of clips) {
      const name = clip.category || 'Other';
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [clips]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return clips.filter((clip) => {
      if (category !== 'All' && (clip.category || 'Other') !== category) return false;
      if (!needle) return true;
      const haystack =
        `${clip.title} ${clip.category} ${clip.id} ${clip.file}`.toLowerCase();
      return needle.split(/\s+/).every((word) => haystack.includes(word));
    });
  }, [clips, query, category]);

  const handleApply = (clip: StockClip) => {
    onAdd(clip);
    setAddedId(clip.id);
    if (addedTimerRef.current !== null) window.clearTimeout(addedTimerRef.current);
    addedTimerRef.current = window.setTimeout(() => {
      setAddedId((current) => (current === clip.id ? null : current));
    }, 1400);
  };

  return (
    <section className="flex h-full min-h-0 flex-col bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
      <header className="shrink-0 border-b border-slate-200 px-4 pb-3 pt-4 dark:border-slate-800">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-sm font-semibold tracking-tight">Stock</h2>
          <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
            {state.status === 'ready'
              ? `${filtered.length} of ${clips.length} clips`
              : state.status === 'loading'
                ? 'Loading…'
                : 'Unavailable'}
          </span>
        </div>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          R2 library · free licence · Apply adds the clip
        </p>

        <label className="relative mt-3 block">
          <span className="sr-only">Search stock</span>
          <svg
            className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search sunrise, student, doctor..."
            disabled={state.status !== 'ready'}
            className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pl-9 pr-8 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/20 disabled:opacity-50 dark:border-[#26282E] dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:focus:bg-slate-800 dark:focus:ring-emerald-500/25 [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 dark:text-slate-500 dark:hover:bg-slate-700 dark:hover:text-slate-200"
            >
              <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          )}
        </label>

        {state.status === 'ready' && (
          <div
            className="-mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            role="tablist"
            aria-label="Stock categories"
          >
            {[{ name: 'All', count: clips.length }, ...categories].map((cat) => {
              const active = category === cat.name;
              return (
                <button
                  key={cat.name}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategory(cat.name)}
                  className={
                    active
                      ? 'shrink-0 rounded-full bg-slate-900 px-2.5 py-1 text-xs font-medium text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50 dark:bg-slate-100 dark:text-slate-900'
                      : 'shrink-0 rounded-full border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:border-slate-400 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50 dark:border-[#26282E] dark:bg-slate-800 dark:text-slate-300 dark:hover:border-slate-500 dark:hover:text-white'
                  }
                >
                  {cat.name}
                  <span className="ml-1 tabular-nums text-slate-400 dark:text-slate-500">
                    {cat.count}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 [scrollbar-width:thin]">
        {state.status === 'loading' ? (
          <div aria-busy="true" aria-label="Loading stock catalog">
            <ul className="grid grid-cols-2 gap-2.5">
              {Array.from({ length: 6 }, (_, index) => (
                <li
                  key={index}
                  className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800"
                >
                  <span className="block aspect-video w-full animate-pulse bg-slate-200 dark:bg-slate-800" />
                  <span className="block px-2.5 py-2.5">
                    <span className="block h-3.5 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                    <span className="mt-2 block h-3 w-2/3 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-center text-xs text-slate-500 dark:text-slate-400">
              Loading stock catalog…
            </p>
          </div>
        ) : state.status === 'error' ? (
          <div
            role="alert"
            className="rounded-xl border border-dashed border-slate-300 px-4 py-10 text-center dark:border-[#26282E]"
          >
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              Stock library could not be loaded
            </p>
            <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
              The R2 catalog did not respond. Check your connection, then try again.
              <span className="mt-1 block break-words text-slate-400 dark:text-slate-500">
                {state.message}
              </span>
            </p>
            <button
              type="button"
              onClick={() => void load()}
              className="mt-3 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
            >
              Retry
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 px-4 py-10 text-center dark:border-[#26282E]">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              No stock found
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Try another word, or clear the search.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setCategory('All');
              }}
              className="mt-3 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50 dark:border-[#26282E] dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Clear search
            </button>
          </div>
        ) : (
          <ul className="grid grid-cols-2 gap-2.5">
            {filtered.map((clip) => {
              const added = addedId === clip.id;
              const duration = formatDuration(clip.duration_s);
              return (
                <li
                  key={clip.id}
                  className="group overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition hover:border-slate-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-800/60 dark:shadow-none dark:hover:border-slate-600"
                >
                  <span className="relative block aspect-video w-full overflow-hidden bg-slate-900">
                    {clip.thumb && (
                      <img
                        src={clip.thumb}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="absolute inset-0 h-full w-full object-cover"
                      />
                    )}
                    <span className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/35 to-transparent" />
                    {clip.category && (
                      <span className="absolute left-2 top-2 rounded-md bg-black/40 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white backdrop-blur-sm">
                        {clip.category}
                      </span>
                    )}
                    {duration && (
                      <span className="absolute bottom-2 right-2 rounded-md bg-black/55 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-white">
                        {duration}
                      </span>
                    )}
                    <span className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/90 shadow transition-transform duration-150 group-hover:scale-110">
                        <span className="ml-0.5 block h-0 w-0 border-y-[6px] border-l-[9px] border-y-transparent border-l-slate-900" />
                      </span>
                    </span>
                  </span>

                  <span className="block px-2.5 py-2.5">
                    <span
                      className="block truncate text-[13px] font-medium leading-5 text-slate-900 dark:text-slate-100"
                      title={clip.title}
                    >
                      {clip.title}
                    </span>
                    <span className="mt-0.5 flex items-center justify-between gap-2 text-[11px] leading-4 text-slate-500 dark:text-slate-400">
                      <span className="truncate">
                        {clip.width > 0 && clip.height > 0
                          ? `${clip.width}×${clip.height}`
                          : clip.file}
                      </span>
                      <span className="shrink-0">Free licence</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleApply(clip)}
                      title={`Add ${clip.title}`}
                      className={
                        added
                          ? 'mt-2 w-full rounded-md bg-emerald-600 px-2 py-1.5 text-center text-xs font-medium text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50'
                          : 'mt-2 w-full rounded-md bg-slate-900 px-2 py-1.5 text-center text-xs font-medium text-white transition hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white'
                      }
                    >
                      {added ? 'Added' : 'Apply'}
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <footer className="shrink-0 border-t border-slate-200 px-4 py-2.5 dark:border-slate-800">
        <p className="truncate text-[11px] leading-4 text-slate-500 dark:text-slate-400">
          {state.status === 'ready'
            ? `${clips.length} clips on R2 · thumbnails load as you scroll`
            : 'Stock clips are served from the ATLAS R2 library'}
        </p>
      </footer>
    </section>
  );
}
