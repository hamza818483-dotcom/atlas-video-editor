import { useMemo, useState } from 'react';
import { STOCK, STOCK_CATEGORIES, searchStock } from '../lib/stockData';
import type { StockCategory, StockItem } from '../lib/stockData';

/**
 * Stock library panel. Data: src/lib/stockData.ts (34 local Mixkit clips in
 * ~/workspace/stock-library + curated Pexels/Pixabay free-licence search cards).
 * Apply inserts the clip at the playhead via the existing onAdd prop
 * (App's add() starts the clip at the current playhead time).
 */
export default function StockPanel({ onAdd }: { onAdd: (t: any) => void }) {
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
    onAdd(item.r2Url ? {title:item.title,url:item.r2Url} : item.title);
    window.dispatchEvent(new CustomEvent('atlas-graphic',{detail:{title:item.title,glyph:'▶',anim:'stock-in',sfx:'whoosh',videoUrl:item.r2Url}}));
    setAddedId(item.id);
    window.setTimeout(() => {
      setAddedId((current) => (current === item.id ? null : current));
    }, 1400);
  };

  return (
    <section className="flex h-full min-h-0 flex-col bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
      <header className="shrink-0 border-b border-slate-200 px-4 pb-3 pt-4 dark:border-slate-800">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-sm font-semibold tracking-tight">Stock</h2>
          <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
            {filtered.length} of {STOCK.length} clips
          </span>
        </div>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
          Free licence · Apply inserts at the playhead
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
            placeholder="Search DNA, flask, revision, doctor..."
            className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pl-9 pr-8 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/20 dark:border-[#26282E] dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-500 dark:focus:bg-slate-800 dark:focus:ring-emerald-500/25 [&::-webkit-search-cancel-button]:hidden"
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

        <div
          className="-mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          role="tablist"
          aria-label="Stock categories"
        >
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
                    ? 'shrink-0 rounded-full bg-slate-900 px-2.5 py-1 text-xs font-medium text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50 dark:bg-slate-100 dark:text-slate-900'
                    : 'shrink-0 rounded-full border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:border-slate-400 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50 dark:border-[#26282E] dark:bg-slate-800 dark:text-slate-300 dark:hover:border-slate-500 dark:hover:text-white'
                }
              >
                {cat}
                <span
                  className={
                    active
                      ? 'ml-1 tabular-nums text-slate-400 dark:text-slate-500'
                      : 'ml-1 tabular-nums text-slate-400 dark:text-slate-500'
                  }
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 [scrollbar-width:thin]">
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 px-4 py-10 text-center dark:border-[#26282E]">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">No stock found</p>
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
            {filtered.map((item) => {
              const added = addedId === item.id;
              return (
                <li
                  key={item.id}
                  className="group overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition hover:border-slate-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-800/60 dark:shadow-none dark:hover:border-slate-600"
                >
                  <span
                    className="relative block aspect-video w-full overflow-hidden"
                    style={{ background: `linear-gradient(135deg, ${item.thumbColor} 0%, ${item.thumbColor}99 55%, #0f172a 130%)` }}
                    aria-hidden="true"
                  >
                    {item.thumb && <img src={item.thumb} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />}
                    <span className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/35 to-transparent" />
                    <span className="absolute left-2 top-2 rounded-md bg-black/40 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white backdrop-blur-sm">
                      {item.category}
                    </span>
                    {item.localFile && (
                      <span className="absolute bottom-2 left-2 rounded-md bg-emerald-600/90 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                        Local
                      </span>
                    )}
                    <span className="absolute inset-0 flex items-center justify-center">
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/90 shadow transition-transform duration-150 group-hover:scale-110">
                        <span className="ml-0.5 block h-0 w-0 border-y-[6px] border-l-[9px] border-y-transparent border-l-slate-900" />
                      </span>
                    </span>
                  </span>

                  <span className="block px-2.5 py-2.5">
                    <span
                      className="block truncate text-[13px] font-medium leading-5 text-slate-900 dark:text-slate-100"
                      title={item.title}
                    >
                      {item.title}
                    </span>
                    <span className="mt-0.5 flex items-center justify-between gap-2 text-[11px] leading-4 text-slate-500 dark:text-slate-400">
                      <span className="truncate">{item.source}</span>
                      <span className="shrink-0">{item.licence}</span>
                    </span>
                    <span className="mt-0.5 block truncate text-[11px] leading-4 text-slate-400 dark:text-slate-500">
                      {item.tags.join(' · ')}
                    </span>
                    <span className="mt-2 flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleApply(item)}
                        title={`Insert ${item.title} at playhead`}
                        className={
                          added
                            ? 'flex-1 rounded-md bg-emerald-600 px-2 py-1.5 text-center text-xs font-medium text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50'
                            : 'flex-1 rounded-md bg-slate-900 px-2 py-1.5 text-center text-xs font-medium text-white transition hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white'
                        }
                      >
                        {added ? 'Added' : 'Apply'}
                      </button>
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noreferrer"
                        title={item.localFile ? `Source page — local file: ${item.localFile}` : 'Open free-licence source search page'}
                        className="rounded-md border border-slate-300 px-2 py-1.5 text-center text-xs font-medium text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50 dark:border-[#26282E] dark:text-slate-200 dark:hover:bg-slate-800"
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

      <footer className="shrink-0 border-t border-slate-200 px-4 py-2.5 dark:border-slate-800">
        <p className="truncate text-[11px] leading-4 text-slate-500 dark:text-slate-400" title="Local clips: ~/workspace/stock-library (Mixkit Free License). Curated cards open Pexels/Pixabay search pages — download, then import.">
          R2 ready clips browser-e load hoy · Apply = playhead-e boshe
        </p>
      </footer>
    </section>
  );
}
