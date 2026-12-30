import { useEffect, useMemo, useState } from "react";

/**
 * GraphicsBrowser — lazy browser over public/graphics-index.json (5,275 items).
 *
 * The index is slim on purpose: id / name / category / type only
 * (~466 KB raw, ~38 KB gzip). Full data (SVG paths, glyph, licence, source)
 * stays in atlas-edit/graphics-catalog.json and must be resolved by id/name
 * by whoever handles onAdd — e.g. lucide items by name via lucide-react,
 * icon-path items from reels-special-skills/assets/icons.json.
 *
 * Lazy: nothing is fetched until this component mounts (mount it only when
 * the graphics panel/tab is opened). The fetch is cached at module level,
 * so closing and reopening the panel does not refetch.
 *
 * Wiring (App.tsx not edited by this change):
 *   import GraphicsBrowser, { type GraphicsIndexItem } from "./components/GraphicsBrowser";
 *   <GraphicsBrowser onAdd={(item) => addGraphic(item)} />
 */

export interface GraphicsIndexItem {
  id: string;
  name: string;
  category: string;
  type: string; // "icon" | "card" | "animation"
}

export interface GraphicsBrowserProps {
  onAdd: (item: GraphicsIndexItem) => void;
}

interface GraphicsIndex {
  version: number;
  count: number;
  counts: Record<string, number>;
  types: Record<string, number>;
  note?: string;
  items: GraphicsIndexItem[];
}

const PAGE_SIZE = 120; // hard cap on rendered rows at once
const ALL = "All";

// Module-level cache: one fetch per page load, shared across remounts.
let indexPromise: Promise<GraphicsIndex> | null = null;

function loadIndex(): Promise<GraphicsIndex> {
  if (!indexPromise) {
    // No vite-env.d.ts in this repo, so read BASE_URL without ImportMeta typing.
    const base =
      (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
    indexPromise = fetch(`${base}graphics-index.json`)
      .then((res) => {
        if (!res.ok) throw new Error(`graphics-index.json: HTTP ${res.status}`);
        return res.json() as Promise<GraphicsIndex>;
      })
      .catch((err) => {
        indexPromise = null; // allow retry after a failed load
        throw err;
      });
  }
  return indexPromise;
}

export default function GraphicsBrowser({ onAdd }: GraphicsBrowserProps) {
  const [items, setItems] = useState<GraphicsIndexItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>(ALL);
  const [page, setPage] = useState(0);

  useEffect(() => {
    let cancelled = false;
    loadIndex()
      .then((index) => {
        if (!cancelled) setItems(index.items);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const categories = useMemo(() => {
    if (!items) return [];
    const counts = new Map<string, number>();
    for (const item of items) counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
    return [...counts.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
  }, [items]);

  const filtered = useMemo(() => {
    if (!items) return [];
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return items.filter((item) => {
      if (category !== ALL && item.category !== category) return false;
      if (tokens.length === 0) return true;
      const haystack = `${item.name} ${item.id} ${item.category} ${item.type}`.toLowerCase();
      return tokens.every((token) => haystack.includes(token));
    });
  }, [items, query, category]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const visible = filtered.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  const resetPage = () => setPage(0);

  return (
    <div className="flex min-h-0 flex-col gap-3">
      <div className="flex items-center gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            resetPage();
          }}
          placeholder="Search 5,275 graphics…"
          aria-label="Search graphics"
          className="min-w-0 flex-1 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 outline-none focus:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
        />
        <select
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            resetPage();
          }}
          aria-label="Filter by category"
          className="shrink-0 rounded-lg border border-neutral-300 bg-white px-2 py-2 text-sm text-neutral-900 outline-none focus:border-neutral-500 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
        >
          <option value={ALL}>All ({items?.length ?? 0})</option>
          {categories.map(({ name, count }) => (
            <option key={name} value={name}>
              {name} ({count})
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200">
          Could not load graphics library: {error}
          <button
            type="button"
            className="ml-2 font-semibold underline"
            onClick={() => {
              setError(null);
              loadIndex()
                .then((index) => setItems(index.items))
                .catch((err: unknown) =>
                  setError(err instanceof Error ? err.message : String(err)),
                );
            }}
          >
            Retry
          </button>
        </div>
      )}

      {!items && !error && (
        <p className="py-8 text-center text-sm text-neutral-500">Loading graphics library…</p>
      )}

      {items && filtered.length === 0 && (
        <p className="py-8 text-center text-sm text-neutral-500">
          No graphics match “{query}”{category !== ALL ? ` in ${category}` : ""}.
        </p>
      )}

      {visible.length > 0 && (
        <ul className="grid min-h-0 flex-1 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
          {visible.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => onAdd(item)}
                title={`${item.name} — ${item.category} (${item.type})`}
                className="flex w-full flex-col items-start gap-0.5 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-left transition hover:border-neutral-400 hover:bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:border-neutral-600 dark:hover:bg-neutral-800"
              >
                <span className="w-full truncate text-sm font-medium text-neutral-900 dark:text-neutral-100">
                  {item.name}
                </span>
                <span className="w-full truncate text-xs text-neutral-500">
                  {item.category} · {item.type}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {items && filtered.length > 0 && (
        <div className="flex items-center justify-between gap-2 text-xs text-neutral-500">
          <span>
            {safePage * PAGE_SIZE + 1}–{Math.min(filtered.length, safePage * PAGE_SIZE + PAGE_SIZE)}{" "}
            of {filtered.length.toLocaleString()}
          </span>
          <span className="flex items-center gap-1">
            <button
              type="button"
              disabled={safePage === 0}
              onClick={() => setPage(safePage - 1)}
              className="rounded-md border border-neutral-300 px-2 py-1 font-medium text-neutral-700 disabled:opacity-40 dark:border-neutral-700 dark:text-neutral-300"
            >
              Prev
            </button>
            <span className="px-1">
              {safePage + 1} / {pageCount}
            </span>
            <button
              type="button"
              disabled={safePage >= pageCount - 1}
              onClick={() => setPage(safePage + 1)}
              className="rounded-md border border-neutral-300 px-2 py-1 font-medium text-neutral-700 disabled:opacity-40 dark:border-neutral-700 dark:text-neutral-300"
            >
              Next
            </button>
          </span>
        </div>
      )}
    </div>
  );
}
