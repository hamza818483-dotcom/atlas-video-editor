import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';

import type { MediaAsset } from '../lib/mediaAssets';
import type { TimelineMedia } from '../timeline/schema';
import {
  VIRTUAL_BINS, assignToBin, binOf, createBin, deleteBin, deleteThumbnailProxy,
  estimateThumbnailProxy, filterAssets, findMissingAssets, formatBytes,
  generateThumbnailProxy, getThumbnailProxy, listThumbnailProxies, loadBinsState,
  relinkInPlace, relinkMany, renameBin, saveBinsState, saveThumbnailProxy,
  savedStatus, usedCounts, PROXY_TOTAL_CAP_BYTES,
  type BinSort, type BinsState, type ClipRef, type MissingAsset, type RelinkResult,
} from '../lib/bins';

export interface BinsPanelProps {
  items: MediaAsset[];
  /** Timeline clips (for used/unused + missing detection). */
  clips?: ClipRef[];
  /** Timeline media registry (state.media) — source of the missing list. */
  registry?: TimelineMedia[];
  /** Ids known persisted in IDB; enables the exact "Not saved" badge/bin. */
  storedIds?: string[];
  onAdd?: (item: MediaAsset) => void;
  onPreview?: (item: MediaAsset) => void;
  /** Relinked asset keeps its old id: swap it into assets state + dispatch registerMedia(result.media). */
  onRelinked?: (result: RelinkResult) => void;
  onStatus?: (message: string) => void;
}

type ProxyMeta = { bytes: number; frames: number; url?: string };

export default function BinsPanel({ items, clips = [], registry = [], storedIds, onAdd, onPreview, onRelinked, onStatus }: BinsPanelProps) {
  const [state, setState] = useState<BinsState>(() => loadBinsState());
  const [binId, setBinId] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<BinSort>('name');
  const [newBinName, setNewBinName] = useState('');
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState<string | null>(null); // assetId or 'bulk'
  const [proxies, setProxies] = useState<Record<string, ProxyMeta>>({});
  const relinkTarget = useRef<MissingAsset | null>(null);
  const relinkInput = useRef<HTMLInputElement>(null);
  const bulkInput = useRef<HTMLInputElement>(null);
  const proxyUrls = useRef<string[]>([]);
  const proxyGeneration=useRef(0);

  const update = useCallback((next: BinsState) => { setState(next); saveBinsState(next); }, []);
  const say = useCallback((msg: string) => { setNotice(msg); onStatus?.(msg); }, [onStatus]);

  const counts = useMemo(() => usedCounts(clips), [clips]);
  const missing = useMemo(
    () => findMissingAssets(registry, clips, items.map(a => a.id)),
    [registry, clips, items],
  );
  const visible = useMemo(
    () => filterAssets(items, { state, binId, query, sort, clips, storedIds }),
    [items, state, binId, query, sort, clips, storedIds],
  );
  const proxyTotal = useMemo(() => Object.values(proxies).reduce((s, p) => s + p.bytes, 0), [proxies]);

  const refreshProxies = useCallback(async () => {
    const generation=++proxyGeneration.current;
    const urls:string[]=[];
    try {
      const metas = await listThumbnailProxies();
      const next: Record<string, ProxyMeta> = {};
      for (const m of metas) {
        const full = await getThumbnailProxy(m.assetId);
        const url = full ? URL.createObjectURL(full.blob) : undefined;
        if (url) urls.push(url);
        next[m.assetId] = { bytes: m.bytes, frames: m.frames, url };
      }
      if(generation!==proxyGeneration.current){urls.forEach(u=>URL.revokeObjectURL(u));return;}
      proxyUrls.current.forEach(u=>URL.revokeObjectURL(u));proxyUrls.current=urls;
      setProxies(next);
    } catch { urls.forEach(u=>URL.revokeObjectURL(u)); /* proxy store unavailable */ }
  }, []);
  useEffect(() => { void refreshProxies(); }, [refreshProxies]);
  useEffect(() => () => { ++proxyGeneration.current;proxyUrls.current.forEach(u => URL.revokeObjectURL(u));proxyUrls.current=[]; }, []);

  const addBin = () => {
    if (!newBinName.trim()) return;
    const { state: next, bin } = createBin(state, newBinName);
    update(next); setNewBinName(''); setBinId(bin.id);
  };

  const makeProxy = async (item: MediaAsset) => {
    setBusy(item.id);
    try {
      const proxy = await generateThumbnailProxy(item, (done, total) =>
        setNotice(`Thumbnail proxy ${item.name}: frame ${done}/${total}`));
      const { evicted } = await saveThumbnailProxy(proxy);
      await refreshProxies();
      say(`Thumbnail proxy saved: ${item.name} (${formatBytes(proxy.bytes)}, ${proxy.frames} frames)` +
        (evicted.length ? ` — evicted ${evicted.length} oldest to stay under cap` : ''));
    } catch (e) {
      say(e instanceof Error ? e.message : String(e));
    } finally { setBusy(null); }
  };

  const removeProxy = async (item: MediaAsset) => {
    await deleteThumbnailProxy(item.id).catch(() => undefined);
    await refreshProxies();
    say(`Thumbnail proxy deleted: ${item.name}`);
  };

  const applyRelink = (result: RelinkResult) => {
    onRelinked?.(result);
    say(result.warning ?? `Relinked in place: ${result.asset.name} (same media id, clips unchanged)`);
  };

  const onRelinkFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const target = relinkTarget.current;
    if (!file || !target) return;
    setBusy(target.id);
    try { applyRelink(await relinkInPlace(target, file, {minDurationSec:target.minDurationSec})); }
    catch (err) { say(err instanceof Error ? err.message : String(err)); }
    finally { setBusy(null); }
  };

  const onBulkFiles = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!files.length) return;
    setBusy('bulk');
    try {
      const { results, unmatchedFiles, unmatchedMissing, errors } = await relinkMany(missing, files);
      results.forEach(r => onRelinked?.(r));
      const parts = [`Relinked ${results.length}/${missing.length} by name/size`];
      if (unmatchedMissing.length) parts.push(`still missing: ${unmatchedMissing.map(m => m.name).join(', ')}`);
      if (unmatchedFiles.length) parts.push(`no match for: ${unmatchedFiles.map(f => f.name).join(', ')}`);
      if (errors.length) parts.push(errors.join('; '));
      const warn = results.find(r => r.warning)?.warning;
      if (warn) parts.push(warn);
      say(parts.join(' · '));
    } catch (err) {
      say(err instanceof Error ? err.message : String(err));
    } finally { setBusy(null); }
  };

  const chip = (id: string, label: string, count?: number, color?: string) => (
    <button
      key={id} type="button" onClick={() => setBinId(id)}
      className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
        binId === id
          ? 'border-accent bg-surface-hover text-ink-primary'
          : 'border-border-subtle bg-surface-raised text-ink-muted hover:text-ink-primary'}`}
      aria-pressed={binId === id}
    >
      {color && <span className="h-2 w-2 rounded-full" style={{ background: color }} aria-hidden="true" />}
      {label}
      {count !== undefined && <span className="tabular-nums opacity-70">{count}</span>}
    </button>
  );

  return (
    <section className="flex min-h-0 flex-col" aria-label="Bins panel">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-[13px] font-bold tracking-tight text-ink-primary">Bins</h2>
        <span className="rounded-sm bg-surface-raised px-2 py-0.5 text-[11px] font-medium tabular-nums text-ink-muted">
          {items.length} file{items.length === 1 ? '' : 's'}
          {missing.length > 0 && ` · ${missing.length} missing`}
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {VIRTUAL_BINS.map(v => chip(
          v.id, v.name,
          v.id === 'all' ? items.length
            : v.id === 'missing' ? missing.length
            : v.id === 'unused' ? items.filter(a => !(counts.get(a.id) ?? 0)).length
            : v.id === 'not-saved' ? items.filter(a => savedStatus(a, storedIds) === 'not-saved').length
            : items.filter(a => a.kind === v.id).length,
        ))}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {state.bins.map(b => chip(b.id, b.name, items.filter(a => binOf(state, a.id) === b.id).length, b.color))}
      </div>

      <div className="mt-2.5 flex gap-1.5">
        <input
          value={newBinName} onChange={e => setNewBinName(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') addBin(); }}
          placeholder="New bin name" aria-label="New bin name"
          className="min-w-0 flex-1 rounded-control border border-border-subtle bg-surface-raised px-2 py-1.5 text-xs text-ink-primary outline-none focus:border-accent"
        />
        <button type="button" className="btn2 px-2.5 text-[11px]" onClick={addBin} disabled={!newBinName.trim()}>
          Add bin
        </button>
      </div>

      {state.bins.some(b => b.id === binId) && (
        <div className="mt-2 flex items-center gap-1.5 text-[11px]">
          {renaming === binId ? (
            <>
              <input
                value={renameText} onChange={e => setRenameText(e.target.value)} autoFocus
                onKeyDown={e => {
                  if (e.key === 'Enter') { update(renameBin(state, binId, renameText)); setRenaming(null); }
                  if (e.key === 'Escape') setRenaming(null);
                }}
                aria-label="Rename bin"
                className="min-w-0 flex-1 rounded-control border border-border-subtle bg-surface-raised px-2 py-1 text-xs text-ink-primary outline-none focus:border-accent"
              />
              <button type="button" className="btn2 px-2 text-[11px]"
                onClick={() => { update(renameBin(state, binId, renameText)); setRenaming(null); }}>Save</button>
              <button type="button" className="btn2 px-2 text-[11px]" onClick={() => setRenaming(null)}>Cancel</button>
            </>
          ) : (
            <>
              <span className="min-w-0 flex-1 truncate font-semibold text-ink-primary">
                {state.bins.find(b => b.id === binId)?.name}
              </span>
              <button type="button" className="btn2 px-2 text-[11px]"
                onClick={() => { setRenameText(state.bins.find(b => b.id === binId)?.name ?? ''); setRenaming(binId); }}>
                Rename
              </button>
              <button type="button" className="btn2 px-2 text-[11px]"
                onClick={() => {
                  const bin = state.bins.find(b => b.id === binId);
                  if (!bin || !confirm(`Delete bin "${bin.name}"? Media stays, moved to Media bin.`)) return;
                  update(deleteBin(state, binId)); setBinId('all');
                }}>
                Delete bin
              </button>
            </>
          )}
        </div>
      )}

      <div className="mt-2.5 flex gap-1.5">
        <input
          value={query} onChange={e => setQuery(e.target.value)}
          placeholder="Search media" aria-label="Search media"
          className="min-w-0 flex-1 rounded-control border border-border-subtle bg-surface-raised px-2 py-1.5 text-xs text-ink-primary outline-none focus:border-accent"
        />
        <select
          value={sort} onChange={e => setSort(e.target.value as BinSort)} aria-label="Sort media"
          className="rounded-control border border-border-subtle bg-surface-raised px-1.5 py-1.5 text-xs text-ink-primary outline-none"
        >
          <option value="name">Name</option>
          <option value="size">Size</option>
          <option value="duration">Duration</option>
          <option value="kind">Type</option>
        </select>
      </div>

      {notice && (
        <p className="mt-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300" role="status">
          {notice}
        </p>
      )}

      {missing.length > 0 && (
        <div className="mt-3 rounded-control border border-red-200 bg-red-50 p-2.5 dark:border-red-500/25 dark:bg-red-500/10">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-red-800 dark:text-red-300">
              Missing media ({missing.length})
            </p>
            <button type="button" className="btn2 px-2 text-[11px]" disabled={busy !== null}
              onClick={() => bulkInput.current?.click()}>
              {busy === 'bulk' ? 'Relinking…' : 'Relink all from files…'}
            </button>
          </div>
          <p className="mt-0.5 text-[11px] text-red-700/80 dark:text-red-300/70">
            Pick the original files — matched by name/size, relinked in place (clips unchanged).
          </p>
          <ul className="mt-2 space-y-1.5">
            {missing.map(m => (
              <li key={m.id} className="flex items-center gap-2 text-xs">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-ink-primary" title={m.name}>{m.name}</span>
                  <span className="text-[11px] tabular-nums text-ink-muted">
                    {m.kind}{m.size > 0 && ` · ${formatBytes(m.size)}`} · used ×{m.usedBy}
                  </span>
                </span>
                <button type="button" className="btn2 shrink-0 px-2 text-[11px]" disabled={busy !== null}
                  onClick={() => { relinkTarget.current = m; relinkInput.current?.click(); }}>
                  {busy === m.id ? 'Relinking…' : 'Relink…'}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <input ref={relinkInput} type="file" accept="video/*,audio/*,image/*" className="hidden"
        onChange={onRelinkFile} aria-label="Pick replacement file" />
      <input ref={bulkInput} type="file" accept="video/*,audio/*,image/*" multiple className="hidden"
        onChange={onBulkFiles} aria-label="Pick files to relink missing media" />

      <div className="mt-3 min-h-0 flex-1 overflow-y-auto pr-0.5">
        {binId === 'missing' ? (
          <p className="py-6 text-center text-xs text-gray-400 dark:text-gray-500">
            {missing.length ? 'Missing media is listed above — relink it there.' : 'Nothing missing.'}
          </p>
        ) : visible.length === 0 ? (
          <p className="py-6 text-center text-xs text-gray-400 dark:text-gray-500">No media in this bin</p>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {visible.map(item => {
              const proxy = proxies[item.id];
              const est = item.kind === 'audio' ? null : estimateThumbnailProxy(item.kind === 'image' ? 0 : item.duration);
              const used = counts.get(item.id) ?? 0;
              const notSaved = savedStatus(item, storedIds) === 'not-saved';
              return (
                <article key={item.id}
                  className={`min-w-0 overflow-hidden rounded-control border border-border-subtle bg-surface-raised ${item.kind === 'audio' ? 'col-span-2' : ''}`}>
                  <div className="relative aspect-video w-full overflow-hidden bg-gray-900 dark:bg-black">
                    {proxy?.url ? (
                      <img src={proxy.url} alt={`Thumbnail proxy of ${item.name}`} loading="lazy" decoding="async"
                        className="h-full w-full object-cover" />
                    ) : item.kind === 'video' ? (
                      <video src={item.url} muted playsInline preload="metadata"
                        className="h-full w-full object-cover" aria-label={`Preview of ${item.name}`} />
                    ) : item.kind === 'image' ? (
                      <img src={item.url} alt={item.name} loading="lazy" decoding="async"
                        className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[11px] font-bold uppercase tracking-wider text-gray-400">Audio</div>
                    )}
                    <span className="absolute bottom-1.5 left-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white">
                      {item.kind}{proxy ? ' · proxy' : ''}
                    </span>
                  </div>
                  <div className="p-2">
                    <p className="truncate text-xs font-semibold text-ink-primary" title={item.name}>{item.name}</p>
                    <p className="mt-0.5 text-[11px] tabular-nums text-ink-muted">
                      {formatBytes(item.size)}
                      {item.kind !== 'image' && ` · ${item.duration.toFixed(1)}s`}
                      {used > 0 ? ` · used ×${used}` : ' · unused'}
                    </p>
                    {notSaved && (
                      <p className="mt-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                        Not saved on this device — relink after reload
                      </p>
                    )}
                    {proxy && (
                      <p className="mt-1 text-[10px] tabular-nums text-ink-muted">
                        Thumbnail proxy {formatBytes(proxy.bytes)} · {proxy.frames} frames
                      </p>
                    )}
                    <select
                      value={binOf(state, item.id)}
                      onChange={e => update(assignToBin(state, [item.id], e.target.value))}
                      aria-label={`Move ${item.name} to bin`}
                      className="mt-2 w-full rounded-control border border-border-subtle bg-surface-raised px-1.5 py-1 text-[11px] text-ink-primary outline-none"
                    >
                      {state.bins.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                    </select>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {onAdd && (
                        <button type="button" className="btn min-w-0 flex-1 px-1 text-[11px]" onClick={() => onAdd(item)}>Add</button>
                      )}
                      {onPreview && item.kind === 'video' && (
                        <button type="button" className="btn2 min-w-0 flex-1 px-1 text-[11px]" onClick={() => onPreview(item)}>Preview</button>
                      )}
                      {est && !proxy && (
                        <button type="button" className="btn2 min-w-0 flex-1 px-1 text-[11px]" disabled={busy !== null}
                          title={est.note} onClick={() => void makeProxy(item)}>
                          {busy === item.id ? 'Making…' : `Proxy ~${formatBytes(est.estimatedBytes)}`}
                        </button>
                      )}
                      {proxy && (
                        <button type="button" className="btn2 min-w-0 flex-1 px-1 text-[11px]" onClick={() => void removeProxy(item)}>
                          Delete proxy
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <p className="mt-2 text-[10px] tabular-nums text-ink-muted">
        Thumbnail proxies: {formatBytes(proxyTotal)} / {formatBytes(PROXY_TOTAL_CAP_BYTES)} cap
        (contact sheets for bins only — preview/export use originals).
      </p>
    </section>
  );
}
