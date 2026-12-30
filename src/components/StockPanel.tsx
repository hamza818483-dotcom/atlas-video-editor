import { useMemo, useState } from 'react';
import { STOCK, STOCK_CATEGORIES, searchStock } from '../lib/stockData';
import type { StockCategory, StockItem } from '../lib/stockData';

/**
 * Stock library panel. Data: src/lib/stockData.ts (34 local Mixkit clips in
 * ~/workspace/stock-library + curated Pexels/Pixabay free-licence search cards).
 * Apply inserts the clip at the playhead via the existing onAdd prop
 * (App's add() starts the clip at the current playhead time).
 */
export default function StockPanel({ onAdd }: { onAdd: (title: string) => void }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'All' | StockCategory>('All');
  const [addedId, setAddedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const found = searchStock(query);
    return category === 'All' ? found : found.filter((item) => item.category === category);
  }, [query, category]);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of STOCK) map.set(item.category, (map.get(item.category) ?? 0) + 1);
    return map;
  }, []);

  const handleApply = (item: StockItem) => {
    onAdd(item.title);
    setAddedId(item.id);
    window.setTimeout(() => {
      setAddedId((current) => (current === item.id ? null : current));
    }, 1400);
  };

  return (
    <section className="flex h-full min-h-0 flex-col bg-white text-slate-900">
      <header className="border-b border-slate-200 px-4 pb-3 pt-4">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-sm font-semibold tracking-tight">Stock</h2>
          <span className="text-xs tabular-nums text-slate-500">
            {filtered.length} of {STOCK.length} clips
          </span>
        </div>
        <p className="mt-1 text-xs leading-5 text-slate-500">
          Free licence stock only. Apply inserts at the playhead; Source opens the
          Mixkit / Pexels / Pixabay page to download the clip.
        </p>

        <label className="mt-3 block">
          <span className="sr-only">Search stock</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search DNA, flask, revision, doctor..."
            className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm outline-none transition placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/20"
          />
        </label>

        <div className="mt-3 flex flex-wrap gap-1.5" role="tablist" aria-label="Stock categories">
          {(['All', ...STOCK_CATEGORIES] as Array<'All' | StockCategory>).map((cat) => {
            const active = category === cat;
            const count = cat === 'All' ? STOCK.length : counts.get(cat) ?? 0;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(cat)}
                className={
                  active
                    ? 'rounded-full bg-slate-900 px-2.5 py-1 text-xs font-medium text-white'
                    : 'rounded-full border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:border-slate-400 hover:text-slate-900'
                }
              >
                {cat}
                <span className={active ? 'ml-1 text-slate-300' : 'ml-1 text-slate-400'}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center">
            <p className="text-sm font-medium text-slate-700">No stock found</p>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              Try another word, or clear the search to see all free licence clips.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setCategory('All');
              }}
              className="mt-3 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
            >
              Clear search
            </button>
          </div>
        ) : (
          <ul className="grid grid-cols-2 gap-3">
            {filtered.map((item) => {
              const added = addedId === item.id;
              return (
                <li
                  key={item.id}
                  className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition hover:border-slate-300 hover:shadow-md"
                >
                  <span
                    className="relative block aspect-video w-full overflow-hidden"
                    style={{ background: `linear-gradient(135deg, ${item.thumbColor} 0%, ${item.thumbColor}99 55%, #0f172a 130%)` }}
                    aria-hidden="true"
                  >
                    <span className="absolute -right-5 -top-6 h-20 w-20 rounded-full bg-white opacity-20" />
                    <span className="absolute -bottom-8 -left-4 h-20 w-20 rounded-full border-[10px] border-white opacity-20" />
                    <span className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/35 to-transparent" />
                    <span className="absolute left-2.5 top-2.5 rounded-md bg-black/35 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                      {item.category}
                    </span>
                    {item.localFile && (
                      <span className="absolute bottom-2 left-2 rounded-md bg-emerald-600/90 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                        Local clip
                      </span>
                    )}
                    <span className="absolute inset-0 flex items-center justify-center">
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/90 shadow">
                        <span className="ml-0.5 block h-0 w-0 border-y-[6px] border-l-[9px] border-y-transparent border-l-slate-900" />
                      </span>
                    </span>
                  </span>

                  <span className="block px-2.5 py-2.5">
                    <span className="block truncate text-[13px] font-medium leading-5 text-slate-900" title={item.title}>
                      {item.title}
                    </span>
                    <span className="mt-0.5 flex items-center justify-between gap-2 text-[11px] leading-4 text-slate-500">
                      <span className="truncate">{item.source}</span>
                      <span className="shrink-0">{item.licence}</span>
                    </span>
                    <span className="mt-1 block truncate text-[11px] leading-4 text-slate-400">
                      {item.tags.join(' · ')}
                    </span>
                    <span className="mt-2 flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleApply(item)}
                        title={`Insert ${item.title} at playhead`}
                        className={
                          added
                            ? 'flex-1 rounded-md bg-emerald-600 px-2 py-1 text-center text-xs font-medium text-white'
                            : 'flex-1 rounded-md bg-slate-900 px-2 py-1 text-center text-xs font-medium text-white transition hover:bg-slate-700'
                        }
                      >
                        {added ? 'Added at playhead' : 'Apply'}
                      </button>
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noreferrer"
                        title={item.localFile ? `Source page — local file: ${item.localFile}` : 'Open free-licence source search page'}
                        className="rounded-md border border-slate-300 px-2 py-1 text-center text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                      >
                        Source
                      </a>
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <footer className="border-t border-slate-200 px-4 py-2.5">
        <p className="text-[11px] leading-4 text-slate-500">
          Local clips live in ~/workspace/stock-library (Mixkit Free License).
          Curated cards open Pexels/Pixabay free-licence search pages — download, then import.
        </p>
      </footer>
    </section>
  );
}
